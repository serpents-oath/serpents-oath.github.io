// perf164 (Roy 14.11: "go over the whole game and see where optimisation is possible ... 15-20 FPS ... especially in the MASTER
// villages and in COMBAT"): every saving of the pass gives the same picture and the same answers, in the real game, headless:
//   1. split (render.js): a two-sided see-through plain material (telegraphs, skill effects) drawn back faces then front faces
//      without three's two program lookups: the same frame pixel for pixel with it on and off, and no program lookups left
//   2. lazy world matrices (rigbatch.js LazyMat): every node of every batched rig reads the world matrix three would have
//      worked out (parent x own, from its position / rotation / scale), raycasts into the monsters hit the same parts at the
//      same distances, the frame is the same pixel for pixel with it on and off; the parts really are lazy
//   3. pxRig (render.js): a toon part added to a rig after its list was made still gets its pixel-shaded twin the next frame
//   4. see-through (seethru.js): a rebuild that keeps the bounds of what did not move finds the same candidates as a full one
//   5. HUD: an empty skill slot, the waypoint tag and the objective arrow write nothing while nothing changes
//   6. the cursor (mouseaim.js overUI): what is under it is asked at most once a frame, and a box that comes or goes under
//      it is seen the next frame
//   PORT=9864 node tests/perf164.mjs
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9864);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const fr = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, w: 640, h: 360, q: '&gfx=high&hires=0&god=1&dx=90&dz=60', label: 'fight' });
  // a fight like tools/perf158.mjs fight15: twelve monsters round her, skills cast (their telegraphs and effects)
  await page.evaluate(() => {
    const g = __g, P = g.player; g.godmode = true; if (g.spawner) g.spawner.update = () => {}; document.querySelector('#mounthelp [data-a=go]')?.click();
    const kinds = ['wolf', 'boar', 'harpy', 'skeleton', 'satyr', 'cyclops', 'crab', 'scorpion', 'centaur', 'serpent'];
    for (let i = 0; i < 12; i++) { const a = i * 2.39996, r = 3 + (i % 8) * 1.2; const e = g.spawnEnemy(kinds[i % kinds.length], P.pos.x + Math.sin(a) * r, P.pos.z + Math.cos(a) * r, { level: 34 }); e.wild = true; e.maxHp *= 400; e.hp = e.maxHp; }
    let t = 0, k = 0;
    g.updaters.push({ fn: (dt) => { if (g.hero) { g.hero.mp = g.hero.maxMp ?? g.hero.mp; for (const c in g.hero.cds) g.hero.cds[c] = 0; g.hero.gcd = 0; } if ((t += dt) > .45) { t = 0; try { g.castFromSlot(k++ % 6); } catch { /* */ } } } });
  });
  await page.mouse.move(320, 150); await page.keyboard.down('KeyJ');
  await fr(page, 90);

  // the same frame twice (the game's loop does not run between the two renders), read back from the screen
  const SAME = `async (a, b) => { const R = __g.R, gl = R.renderer.getContext(); const read = () => { R.render(__g.scene); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    read(); a(); const p0 = read(); b(); const p1 = read(); let diff = 0; for (let i = 0; i < p0.length; i++) if (p0[i] !== p1[i]) diff++; return { diff, n: p0.length }; }`;
  // 1. split
  for (let tries = 0; tries < 3; tries++) {
    const r = await page.evaluate(`(async () => { const RM = await import('/js/render.js'); const s0 = RM.OPT164.splits; const same = ${SAME};
      const n = RM.OPT164.splits; const res = await same(() => { RM.OPT164.split = false; }, () => { RM.OPT164.split = true; }); RM.OPT164.split = true; return { ...res, splits: RM.OPT164.splits - s0 }; })()`);
    if (r.splits > 0 || tries === 2) {
      ok('1. split: two-sided see-through plain materials drawn in this frame', r.splits > 0, r);
      ok('1. split: the same frame pixel for pixel with it on and off', r.diff === 0, r);
      break;
    }
    await fr(page, 30);
  }
  const look = await page.evaluate(async () => {
    const g = __g, ren = g.R.renderer, P = ren.properties; let lookups = 0; const seen = new WeakSet(); const T = await import('/js/three.module.min.js');
    const by = {}; const hook = (m) => { if (!m || seen.has(m) || !m.isMeshBasicMaterial || !m.transparent || m.side !== T.DoubleSide || m.envMap || !Object.prototype.hasOwnProperty.call(m, 'side')) return; seen.add(m); const mp = P.get(m); let v = mp.uniformsList; Object.defineProperty(mp, 'uniformsList', { configurable: true, get() { return v; }, set(x) { if (x === null) { lookups++; const k = (m.name || m.type) + (m.onBeforeCompile !== T.Material.prototype.onBeforeCompile ? ' obc' : '') + (m.onBeforeRender !== T.Material.prototype.onBeforeRender ? ' obr' : ''); by[k] = (by[k] || 0) + 1; } v = x; } }); };
    g.scene.traverse((o) => { const ms = [].concat(o.material || []); for (const m of ms) hook(m); });
    lookups = 0; await new Promise((r) => { let k = 0; const f = () => (++k >= 10 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    return { lookups, by };
  });
  ok('1. split: no program lookups for them over 10 frames (three made two per mesh per frame)', look.lookups === 0, look);

  // 2. lazy world matrices
  const L = await page.evaluate(() => new Promise((res) => {
    (async () => {
      const g = __g, T = await import('/js/three.module.min.js'), RB = await import('/js/rigbatch.js'), { renderHooks } = await import('/js/render.js');
      const once = () => { try { once0(); } catch (e) { res({ err: String(e.stack || e).slice(0, 300) }); } };
      const once0 = () => {
        renderHooks.post.splice(renderHooks.post.indexOf(once), 1);
        const roots = [g.player.rig.root, ...g.enemies.filter((e) => !e.dead).map((e) => e.rig.root)];
        let nodes = 0, lazy = 0, worst = 0, worstEager = 0, bad = ''; const M = new T.Matrix4(), E = new Map();
        for (const root of roots) if (!root.userData.rb?.culled && root.visible) root.traverse((o) => {
          if (o === root) { E.set(o, o.matrixWorld.clone()); return; }
          if (!E.get(o.parent)) return; const pe = o.parent.matrixWorld; // (three takes the parent's world matrix as it stands)
          const own = o.matrixAutoUpdate ? M.compose(o.position, o.quaternion, o.scale) : M.copy(o.matrix);
          const want = new T.Matrix4().multiplyMatrices(pe, own); E.set(o, want);
          if (o.matrixWorldAutoUpdate !== true) return;
          nodes++; if (o.matrixWorld.lazyOn) lazy++;
          const lz = !!o.matrixWorld.lazyOn, a = o.matrixWorld.elements, b = want.elements; let w = 0; for (let i = 0; i < 16; i++) w = Math.max(w, Math.abs(a[i] - b[i]) / Math.max(1, Math.abs(b[i])));
          if (lz) { if (w > worst) { worst = w; bad = (o.name || o.type) + '<' + (o.parent?.name || o.parent?.type); } } else worstEager = Math.max(worstEager, w);
        });
        // raycasts from the camera into every monster: what they hit, lazy and three's own
        const rc = new T.Raycaster(), cam = g.R.camera; rc.camera = cam; const hitsOf = () => g.enemies.filter((e) => !e.dead).map((e) => { const c = e.rig.root.getWorldPosition(new T.Vector3()); c.y += 1; rc.set(cam.position, c.clone().sub(cam.position).normalize()); return rc.intersectObject(e.rig.root, true).map((h) => `${h.object.uuid}:${h.distance.toFixed(6)}`).join(','); });
        const h0 = hitsOf(); RB.setLazyWorld(false); const h1 = hitsOf(); RB.setLazyWorld(true);
        const hit = h0.filter((x) => x).length;
        res({ nodes, lazy, worst, worstEager, bad, roots: roots.length, sameHits: JSON.stringify(h0) === JSON.stringify(h1), hit, stats: RB.lazyStats() });
      };
      renderHooks.post.push(once);
    })();
  }));
  ok('2. lazy: most of the rigs\' nodes are lazy (merged parts and their hulls)', L.lazy > L.nodes * .3 && L.stats.on, L);
  ok('2. lazy: every lazy node of every rig shown reads three\'s own world matrix', L.worst < 1e-9, L);
  ok('2. lazy: raycasts into the monsters hit the same parts at the same distances', L.sameHits && L.hit > 0, L);
  const px = await page.evaluate(`(async () => { const RB = await import('/js/rigbatch.js'); const same = ${SAME}; return same(() => RB.setLazyWorld(false), () => RB.setLazyWorld(true)); })()`);
  ok('2. lazy: the same frame pixel for pixel with it on and off', px.diff === 0, px);
  const wp = await page.evaluate(async () => {
    const T = await import('/js/three.module.min.js'), RB = await import('/js/rigbatch.js'), r = __g.player.rig.root; const out = [];
    r.traverse((o) => { if (o.isMesh && o.matrixWorld.lazyOn) out.push(o); });
    const at = () => out.slice(0, 40).map((o) => o.getWorldPosition(new T.Vector3()).toArray().map((v) => v.toFixed(6)).join(',')).join(';');
    const a = at(); RB.setLazyWorld(false); const b = at(); RB.setLazyWorld(true); return { n: out.length, same: a === b };
  });
  ok('2. lazy: the hero\'s parts (gear, held weapon) are where three puts them (getWorldPosition)', wp.n > 0 && wp.same, wp);

  // 3. pxRig: a part added later still turns pixel-shaded
  const px3 = await page.evaluate(async () => {
    const T = await import('/js/three.module.min.js'), { LOOK } = await import('/js/render.js'), r = __g.player.rig.root;
    if (!LOOK.pixelShade) return { skip: true };
    const m = new T.Mesh(new T.BoxGeometry(.01, .01, .01), new T.MeshToonMaterial({ color: 0xff00ff })); m.name = 'perf164probe';
    (r.children.find((c) => !c.userData.rbProxy) || r).add(m);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res))));
    const twin = !!m.material.pxv; m.removeFromParent(); m.geometry.dispose(); return { twin };
  });
  ok('3. pxRig: a toon part added to a rig later wears its pixel-shaded twin', px3.skip || px3.twin, px3);

  // 4. see-through: the cached rebuild finds the same candidates
  const st = await page.evaluate(async () => {
    const S = await import('/js/seethru.js'), g = __g;
    S.seeThruFrame(g, g.R, [], true); const a = S.seeThruDebug();
    S.OPT_ST.on = false; S.seeThruFrame(g, g.R, [], true); const b = S.seeThruDebug(); S.OPT_ST.on = true;
    S.seeThruFrame(g, g.R, [], true); const c = S.seeThruDebug();
    return { a: [a.cand, a.big], b: [b.cand, b.big], c: [c.cand, c.big] };
  });
  ok('4. see-through: the same candidates (and big ones) with the kept bounds and without', st.a.join() === st.b.join() && st.b.join() === st.c.join() && st.a[0] > 0, st);
  await page.keyboard.up('KeyJ');

  // 6. what is under the cursor (mouseaim.js overUI): asked once a frame, and a window that comes or goes is seen the next frame
  const ov = await page.evaluate(async () => {
    const M = await import('/js/mouseaim.js'), S = M.overUIStats, nf = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const a0 = S.asked, k0 = S.kept; await nf(20); const asked = S.asked - a0, kept = S.kept - k0;
    // (a canvas laid over the point reads as the game's own view: no UI; taken away, what was there before is back)
    const p = [320, 180], d = document.createElement('canvas'); d.width = d.height = 40; d.style.cssText = 'position:fixed;left:300px;top:160px;width:40px;height:40px;z-index:99999';
    const before = M.overUI(...p); document.body.appendChild(d); await nf(1); const on = M.overUI(...p); d.remove(); await nf(1); const off = M.overUI(...p);
    return { asked, kept, before, on, off };
  });
  ok('6. cursor: what is under it asked at most once a frame (it was asked again for every aim)', ov.asked <= 22, ov);
  ok('6. cursor: a box that comes or goes under it is seen the next frame', ov.on === !ov.before && ov.off === ov.before, ov);

  // 5. HUD writes
  const mu = await page.evaluate(async () => {
    const by = new Map(); const mo = new MutationObserver((ms) => { for (const m of ms) { const el = m.target.nodeType === 1 ? m.target : m.target.parentElement; const k = (el?.id || el?.className || el?.tagName) + ' ' + m.type + ' ' + (m.attributeName || ''); by.set(k, (by.get(k) || 0) + 1); } });
    mo.observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true });
    await new Promise((r) => { let k = 0; const f = () => (++k >= 30 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    mo.disconnect(); return Object.fromEntries([...by].filter(([k]) => /slot|kbd|key|wp-tag|objarrow|rt-over/.test(k)));
  });
  const every = Object.entries(mu).filter(([, n]) => n >= 25);
  ok('5. HUD: no slot key, waypoint tag, objective arrow or players\' layer rewritten every frame', every.length === 0, mu);
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
} finally { await browser.close(); srv.close(); }
tally();
