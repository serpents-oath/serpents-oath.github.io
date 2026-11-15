// anim168 (Roy 14.11: "Don't stop until you reach a state where one should get above 160 FPS with my hardware"): the animation
// savings give the same poses and the same picture, in the real game (BETA ONLINE dev start), headless:
//   1. poses (models.js OPT168: the braids' and capes' solid bodies worked out once a frame, the braids' chain-only update):
//      two heroes built alike (the same seeded randomness), one posed with the saving and one without, frame by frame through
//      idle, calm, walk, run, every weapon style's three blows, the skills' poses, block, roll, sit, ride, kneel, drink, death,
//      for both bodies (the heroine and the online man) and a townsman: every node's world matrix the same, to the bit
//   2. lazy matrices (rigbatch.js ALL168: every node of a merged rig): every node of every rig drawn reads the world matrix
//      three would give; the same frame pixel for pixel with it on and off; raycasts hit the same parts; the hero's parts are
//      where three puts them
//   3. who is posed (animvis.js / animlod.js): in a fight, with the camera turned a quarter round again and again, no rig is
//      drawn in a frame it was not posed in (stale 0); rigs out of view and out of shadow reach are held; the same frame
//      pixel for pixel with the whole saving on and off (?opt168=0 switches); gameplay (HP, positions) does not read poses;
//      the flat copy of the still nodes (rigbatch.js SNAP168) never calls a changed node unchanged
//   4. rebuilds (rigbatch.js WATCH168 + what moves, learnt per kind of rig): a monster made behind the camera is merged once
//      when it comes into view (with the saving off: merged as if still, then again as each pivot starts to move)
//   5. other players (js/online/avatars.js PARK168): a full rig let go and made full again is the parked one, part for part
//      as a newly built one
//   PORT=9868 node tests/anim168.mjs
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9868);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const fr = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, w: 640, h: 360, q: '&gfx=medium&hires=0&god=1&dx=90&dz=60', label: 'anim168' });

  // ---- 1. poses
  // (each body is posed through the whole list twice in one go, once with the saving and once without, from the same
  // start: built with the same seeded randomness, after the same priming call, so whatever the pose code keeps between
  // calls is the same; a control run without the saving both times shows the harness itself repeats to the bit)
  const P1 = await page.evaluate(async () => {
    const M = await import('/js/models.js'), H = await import('/js/online/heroes.js'), C = await import('/js/cast.js'), W = await import('/js/weapons.js'), T = await import('/js/three.module.min.js');
    const R0 = Math.random; let seed = 1;
    const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const styles = new Map(); for (const [id, w] of Object.entries(W.WEAPONS)) if (w?.style && !styles.has(w.style)) styles.set(w.style, id);
    const anims = [...new Set(Object.values(W.SKILLS).map((s) => s?.anim).filter(Boolean))].slice(0, 24);
    const fams = [['idle', { moving: false }], ['calm', { moving: false, calm: true }], ['walk', { moving: true, speed: 1 }], ['run', { moving: true, run: true, speed: 1.8 }],
      ['block', { moving: false, block: true }], ['roll', { roll: 0 }], ['sit', { sit: true }], ['ride', { ride: true }], ['kneel', { kneel: true }], ['drink', { drink: 0 }], ['talk', { talk: true }], ['dead', { dead: true }]];
    const grp = new T.Group(); grp.position.set(__g.player.pos.x + 400, 0, __g.player.pos.z); __g.scene.add(grp); // (in the scene, far off)
    const seq = (make, opt) => { // the whole list, returns [label, world matrices of every node][] at checkpoints
      Math.random = rnd; seed = 3; const p0 = make(); grp.add(p0.root); M.OPT168.on = opt; M.animateRig(p0, 1 / 60, { moving: false }); p0.root.removeFromParent(); // (priming)
      seed = 7; const a = make(); grp.add(a.root); const rec = []; let cases = 0;
      // (a body's breath and fidgets take their phase from how many bodies were built before it (models.js BSEQ), its step
      // and blink from the randomness its build drew: all set alike; the bow's full-draw tremble reads the clock: one fixed
      // time for the whole list)
      a.phase = 1.5; a.blink = 2; a._bd = { v: 0, yaw: a.root.rotation.y, yr: 0, w: 0, wi: 0, t: 1.234, p: 0, pv: 0, b: 0, bv: 0, h: 0, hv: 0, rk: 1, ph: 2, fz: 3, fk: -1, fu: 0 };
      const PN = performance.now; performance.now = () => 12345.678;
      const snapM = (label) => { a.root.updateMatrixWorld(true); const L = []; a.root.traverse((o) => L.push(o)); const F = new Float64Array(L.length * 16); for (let i = 0; i < L.length; i++) F.set(L[i].matrixWorld.elements, i * 16); rec.push([label, F]); };
      const run = (st0, style, label) => {
        cases++; const st = { ...st0, style };
        for (let f = 0; f < 40; f++) {
          const u = f / 39; if ('roll' in st0) st.roll = u; if ('drink' in st0) st.drink = u; if (st0.attackT !== undefined) st.attackT = u; if (st0.skill) st.skill = { id: st0.skill.id, t: u };
          seed = 1000 + f; M.animateRig(a, 1 / 60, st);
          if (f % 8 === 7 || f === 39) snapM(`${label} f${f}`);
        }
      };
      try {
        for (const [n, st] of fams) run(st, undefined, n);
        if (a.isV) for (const [style, id] of styles) {
          seed = 9; M.equipWeapon(a, W.makeWeapon(id), style);
          for (let k = 0; k < 3; k++) run({ moving: false, attackT: 0, combo: k }, style, `${style} blow ${k}`);
          run({ moving: true, speed: 1 }, style, `${style} walk`);
        }
        if (a.isV) for (const id of anims) run({ moving: false, skill: { id, t: 0 } }, undefined, `skill ${id}`);
      } finally { M.OPT168.on = true; Math.random = R0; performance.now = PN; a.root.removeFromParent(); }
      return { rec, cases };
    };
    const cmp = (A, B) => { let worst = 0; const bad = []; if (A.rec.length !== B.rec.length) return { worst: 1, bad: ['checkpoints ' + A.rec.length + '/' + B.rec.length] };
      for (let i = 0; i < A.rec.length; i++) { const x = A.rec[i][1], y = B.rec[i][1]; if (x.length !== y.length) { bad.push(A.rec[i][0] + ' nodes'); continue; } let w = 0; for (let j = 0; j < x.length; j++) w = Math.max(w, Math.abs(x[j] - y[j])); worst = Math.max(worst, w); if (w > 0 && bad.length < 6) bad.push(A.rec[i][0] + ' ' + w); }
      return { worst, bad }; };
    const out = { cases: 0, checkpoints: 0, worst: 0, bad: [], control: 0 };
    const rigs = [['heroine', () => H.makeHero({ body: 'f' })], ['man', () => H.makeHero({ body: 'm' })], ['townsman', () => C.makeVillager(3)]];
    for (const [who, make] of rigs) {
      try {
        const on = seq(make, true), off = seq(make, false), off2 = seq(make, false);
        const c = cmp(on, off), k = cmp(off, off2);
        out.cases += on.cases; out.checkpoints += on.rec.length; out.worst = Math.max(out.worst, c.worst); out.control = Math.max(out.control, k.worst);
        for (const b of c.bad) out.bad.push(who + ' ' + b); for (const b of k.bad.slice(0, 2)) out.bad.push(who + ' control ' + b);
      } catch (e) { out.bad.push(who + ' threw ' + String(e.stack || e).slice(0, 200)); }
    }
    grp.removeFromParent();
    return out;
  });
  ok('1. poses: hero (both bodies) and townsman posed through every family; the harness repeats itself to the bit', P1.cases > 60 && P1.control === 0, { cases: P1.cases, checkpoints: P1.checkpoints, control: P1.control });
  ok('1. poses: every node\'s world matrix the same, to the bit, with the saving on and off', P1.worst === 0 && !P1.bad.length, P1);

  // a fight in the field: twelve monsters round her, skills cast
  await page.evaluate(() => {
    const g = __g, P = g.player; g.godmode = true; if (g.spawner) g.spawner.update = () => {}; document.querySelector('#mounthelp [data-a=go]')?.click();
    const kinds = ['wolf', 'boar', 'harpy', 'skeleton', 'satyr', 'cyclops', 'crab', 'scorpion', 'centaur', 'serpent'];
    for (let i = 0; i < 12; i++) { const a = i * 2.39996, r = 3 + (i % 8) * 1.2; const e = g.spawnEnemy(kinds[i % kinds.length], P.pos.x + Math.sin(a) * r, P.pos.z + Math.cos(a) * r, { level: 34 }); e.wild = true; e.maxHp *= 400; e.hp = e.maxHp; }
    // and some far off, all round her (behind the camera too), as a field has them
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = 28 + (i % 3) * 8; const e = g.spawnEnemy(kinds[i % kinds.length], P.pos.x + Math.sin(a) * r, P.pos.z + Math.cos(a) * r, { level: 34 }); e.wild = true; e.maxHp *= 400; e.hp = e.maxHp; e.aggro = 0; }
    let t = 0, k = 0;
    g.updaters.push({ fn: (dt) => { if (g.hero) { g.hero.mp = g.hero.maxMp ?? g.hero.mp; for (const c in g.hero.cds) g.hero.cds[c] = 0; g.hero.gcd = 0; } if ((t += dt) > .45) { t = 0; try { g.castFromSlot(k++ % 6); } catch { /* */ } } } });
  });
  await page.mouse.move(320, 150); await page.keyboard.down('KeyJ');
  await fr(page, 60);

  const SAME = `async (a, b) => { const R = __g.R, gl = R.renderer.getContext(); const read = () => { R.render(__g.scene); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    read(); a(); const p0 = read(); b(); const p1 = read(); let diff = 0; for (let i = 0; i < p0.length; i++) if (p0[i] !== p1[i]) diff++; return { diff, n: p0.length }; }`;

  // ---- 2. lazy matrices
  const L = await page.evaluate(() => new Promise((res) => {
    (async () => {
      const g = __g, T = await import('/js/three.module.min.js'), RB = await import('/js/rigbatch.js'), { renderHooks } = await import('/js/render.js');
      const once = () => { try { once0(); } catch (e) { res({ err: String(e.stack || e).slice(0, 300) }); } };
      const once0 = () => {
        renderHooks.post.splice(renderHooks.post.indexOf(once), 1);
        const roots = [g.player.rig.root, ...g.enemies.filter((e) => !e.dead).map((e) => e.rig.root)];
        let nodes = 0, lazy = 0, worst = 0, bad = ''; const M = new T.Matrix4(), E = new Map();
        for (const root of roots) if (!root.userData.rb?.culled && root.visible) root.traverse((o) => {
          if (o === root) { E.set(o, o.matrixWorld.clone()); return; }
          if (!E.get(o.parent)) return; const pe = E.get(o.parent);
          const own = o.matrixAutoUpdate ? M.compose(o.position, o.quaternion, o.scale) : M.copy(o.matrix);
          const want = new T.Matrix4().multiplyMatrices(pe, own); E.set(o, want);
          if (o.matrixWorldAutoUpdate !== true) return;
          nodes++; if (o.matrixWorld.lazyOn) lazy++;
          const a = o.matrixWorld.elements, b = want.elements; let w = 0; for (let i = 0; i < 16; i++) w = Math.max(w, Math.abs(a[i] - b[i]) / Math.max(1, Math.abs(b[i])));
          if (w > worst) { worst = w; bad = (o.name || o.type) + '<' + (o.parent?.name || o.parent?.type); }
        });
        const rc = new T.Raycaster(), cam = g.R.camera; rc.camera = cam; const hitsOf = () => g.enemies.filter((e) => !e.dead).map((e) => { const c = e.rig.root.getWorldPosition(new T.Vector3()); c.y += 1; rc.set(cam.position, c.clone().sub(cam.position).normalize()); return rc.intersectObject(e.rig.root, true).map((h) => `${h.object.uuid}:${h.distance.toFixed(6)}`).join(','); });
        const h0 = hitsOf(); RB.setLazyAll(false); const h1 = hitsOf(); RB.setLazyAll(true);
        res({ nodes, lazy, worst, bad, roots: roots.length, sameHits: JSON.stringify(h0) === JSON.stringify(h1), hit: h0.filter((x) => x).length, stats: RB.lazyStats() });
      };
      renderHooks.post.push(once);
    })();
  }));
  ok('2. lazy: nearly every node of the rigs shown is lazy (bones and pivots too)', L.lazy > L.nodes * .85, L);
  ok('2. lazy: every node of every rig shown reads three\'s own world matrix', L.worst < 1e-9 && !L.err, L);
  ok('2. lazy: raycasts into the monsters hit the same parts at the same distances', L.sameHits && L.hit > 0, L);
  const px2 = await page.evaluate(`(async () => { const RB = await import('/js/rigbatch.js'); const same = ${SAME}; return same(() => RB.setLazyAll(false), () => RB.setLazyAll(true)); })()`);
  ok('2. lazy: the same frame pixel for pixel with it on and off', px2.diff === 0, px2);
  const wp = await page.evaluate(async () => {
    const T = await import('/js/three.module.min.js'), RB = await import('/js/rigbatch.js'), r = __g.player.rig.root; const out = [];
    r.traverse((o) => { if (o.matrixWorld.lazyOn) out.push(o); });
    const at = () => out.map((o) => o.getWorldPosition(new T.Vector3()).toArray().map((v) => v.toFixed(7)).join(',')).join(';');
    const a = at(); RB.setLazyAll(false); const b = at(); RB.setLazyAll(true); return { n: out.length, same: a === b };
  });
  ok('2. lazy: the hero\'s every part (gear, held weapon, hands, braids) is where three puts it', wp.n > 100 && wp.same, wp);

  // ---- 3. who is posed
  const V = await page.evaluate(async () => {
    const g = __g, AV = await import('/js/animvis.js'), RB = await import('/js/rigbatch.js');
    const s0 = AV.ANIMVIS.stale, l0 = AV.ANIMVIS.late; let held = 0, f = 0; RB.CHECK168.on = true; RB.CHECK168.n = 0; RB.CHECK168.bad = 0;
    for (let q = 0; q < 6; q++) { g.cam.yaw += Math.PI / 2; for (let i = 0; i < 25; i++) { await new Promise((r) => requestAnimationFrame(r)); held += AV.ANIMVIS.heldNow || 0; f++; } }
    RB.CHECK168.on = false;
    return { stale: AV.ANIMVIS.stale - s0, late: AV.ANIMVIS.late - l0, heldPerFrame: +(held / f).toFixed(1), frames: f, checked: RB.CHECK168.n, disagreed: RB.CHECK168.bad };
  });
  ok('3. sync: every still node the flat copy calls unchanged is unchanged by the full check (rigbatch.js SNAP168, kids)', V.checked > 1000 && V.disagreed === 0, V);
  ok('3. vis: rigs out of view and out of shadow reach are held (not posed)', V.heldPerFrame > 0, V);
  ok('3. vis: with the camera turning, no rig is drawn in a frame it was not posed in', V.stale === 0, V);
  const px3 = await page.evaluate(`(async () => { const AV = await import('/js/animvis.js'), RB = await import('/js/rigbatch.js'), M = await import('/js/models.js'); const same = ${SAME};
    return same(() => { AV.ANIMVIS.on = false; RB.setLazyAll(false); M.OPT168.on = false; RB.SYNC168.on = false; RB.SNAP168.on = false; }, () => { AV.ANIMVIS.on = true; RB.setLazyAll(true); M.OPT168.on = true; RB.SYNC168.on = true; RB.SNAP168.on = true; }); })()`);
  ok('3. the same frame pixel for pixel with the whole saving on and off (drawn the same, culled the same)', px3.diff === 0, px3);
  // gameplay does not read poses: the monsters' state over a stretch is the same whether their poses were held or not (the
  // AI, positions and HP come from entities.js before the pose; checked as: no monster's update reads a node's matrix)
  const G = await page.evaluate(async () => {
    const g = __g, T = await import('/js/three.module.min.js'); let reads = 0; const E = await import('/js/entities.js');
    const set = new Set(); for (const e of g.enemies) e.rig.root.traverse((o) => { if (o !== e.rig.root) set.add(o); });
    const gwp = T.Object3D.prototype.getWorldPosition, lw = T.Object3D.prototype.localToWorld;
    T.Object3D.prototype.getWorldPosition = function (v) { if (set.has(this) && inUpd) reads++; return gwp.call(this, v); };
    T.Object3D.prototype.localToWorld = function (v) { if (set.has(this) && inUpd) reads++; return lw.call(this, v); };
    let inUpd = false; const up = E.Enemy.prototype.update; E.Enemy.prototype.update = function (dt) { inUpd = true; try { return up.call(this, dt); } finally { inUpd = false; } };
    const fin = E.Enemy.prototype.finish; E.Enemy.prototype.finish = function (dt) { inUpd = false; return fin.call(this, dt); };
    await new Promise((r) => { let k = 0; const f = () => (++k >= 40 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    E.Enemy.prototype.update = up; E.Enemy.prototype.finish = fin; T.Object3D.prototype.getWorldPosition = gwp; T.Object3D.prototype.localToWorld = lw;
    return { reads };
  });
  ok('3. gameplay: no monster\'s AI / combat (before its pose) reads where a part of its rig is', G.reads === 0, G);

  // ---- 4. a rig made out of view (rigbatch.js WATCH168): its watch counts the frames it was checked, so when it comes into
  // view it is merged once, knowing which pivots move (it was merged as if still, then again the next frame as its legs moved)
  const W4 = await page.evaluate(async () => {
    const g = __g, RB = await import('/js/rigbatch.js'), out = {};
    const fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    // (a first wolf in view a while: what moves on a wolf is learnt, as the field learns it from the first of a kind)
    { const c = g.R.camera, e = c.matrixWorld.elements, fx = -e[8], fz = -e[10], n = Math.hypot(fx, fz) || 1, P = g.player.pos;
      const m = g.spawnEnemy('wolf', P.x + fx / n * 8, P.z + fz / n * 8, { level: 34 }); m.wild = true; m.aggro = 0; m.maxHp *= 400; m.hp = m.maxHp;
      await fr(90); m.hp = 0; m.damage?.(1e12, P, {}); await fr(5); }
    for (const on of [true, false]) {
      RB.WATCH168.on = on;
      const c = g.R.camera, e = c.matrixWorld.elements, fx = -e[8], fz = -e[10], n = Math.hypot(fx, fz) || 1, P = g.player.pos;
      const m = g.spawnEnemy('wolf', P.x - fx / n * 34, P.z - fz / n * 34, { level: 34 }); m.wild = true; m.aggro = 0; m.maxHp *= 400; m.hp = m.maxHp;
      await fr(40);
      const b = m.rig.root.userData.rb, proto = Object.getPrototypeOf(b), B = proto.build; let builds = 0;
      proto.build = function (...a) { if (this === b) builds++; return B.apply(this, a); };
      const shownBefore = !b.culled;
      m.rig.root.userData.rbKind = 'wolf4' + on; m.pos.x = P.x + fx / n * 7; m.pos.z = P.z + fz / n * 7;
      await fr(60); proto.build = B;
      out[on ? 'on' : 'off'] = { builds, ready: b.ready, shownBefore, moving: b.moving.size, why: Object.fromEntries(Object.entries(RB.REBUILDS.by).filter(([k]) => k.startsWith('wolf4' + on))) };
      m.hp = 0; m.damage?.(1e12, P, {});
    }
    RB.WATCH168.on = true; out.rebuilds = RB.REBUILDS.n;
    return out;
  });
  ok('4. a monster made behind the camera is merged once when it comes into view (twice before)', W4.on.ready && W4.on.builds === 1 && !W4.on.shownBefore, W4);

  // ---- 5. other players (js/online/avatars.js PARK168): a full rig let go and made full again is the parked one, dressed
  // as a newly built one would be (every part shown: its name, size, colour, texture), with the saving on and off (three
  // players: no more than the fewest parked, avBudget().full >= 3)
  const P5 = await page.evaluate(async () => {
    const g = __g, C = await import('/tools/crowd-probe.js'), AVM = await import('/js/online/avatars.js'), A = globalThis.__rt.layer.avatars, AV = AVM.AV;
    const fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const until = async (f, n) => { for (let k = 0; k < n && !f(); k++) await fr(1); return f(); };
    const shown = (o) => { for (let a = o; a; a = a.parent) if (!a.visible && !a.userData.onlinePlayer) return false; return true; };
    const sig = (root) => { const s = []; root.traverse((o) => { if (o.isMesh && !o.userData.rbProxy && !o.userData.outline && shown(o)) s.push(`${o.name}|${o.geometry?.attributes.position?.count}|${o.material?.color?.getHexString?.() || ''}|${o.material?.map ? 't' : ''}`); }); return s.sort().join(';'); };
    const ids = () => [...A.avatars.keys()].filter((id) => id.startsWith('crowd-'));
    const out = {}, k0 = AV.keepFull, f0 = AV.full;
    for (const on of [true, false]) {
      await C.crowd(g, 0); await fr(2); AVM.PARK168.on = on; AV.keepFull = 0; AV.full = 99;
      await C.crowd(g, 3, { radius: 10, moving: false, gear: true });
      const full = () => ids().length === 3 && ids().every((id) => !A.get(id).rig.stub);
      const a1 = await until(full, 600);
      AV.full = 0; const a2 = await until(() => ids().every((id) => A.get(id).rig.stub), 1500);
      const before = Object.fromEntries(ids().map((id) => [id, A.get(id).rig])), r0 = AVM.AVST.reused;
      AV.full = 99; const a3 = await until(full, 600); await fr(3);
      out[on ? 'on' : 'off'] = { steps: [a1, a2, a3], reused: AVM.AVST.reused - r0, sigs: Object.fromEntries(ids().map((id) => [id, sig(A.get(id).rig.root)])), styles: Object.fromEntries(ids().map((id) => [id, A.get(id).rig.style])) };
    }
    AV.keepFull = k0; AV.full = f0; AVM.PARK168.on = true; await C.crowd(g, 0);
    const diff = Object.keys(out.on.sigs).filter((id) => out.on.sigs[id] !== out.off.sigs[id] || out.on.styles[id] !== out.off.styles[id]);
    return { on: { steps: out.on.steps, reused: out.on.reused }, off: { steps: out.off.steps, reused: out.off.reused }, n: Object.keys(out.on.sigs).length, parts: (out.on.sigs['crowd-0'] || '').split(';').length, diff };
  });
  ok('5. players: a full rig made again is the parked one (none with the saving off)', P5.on.steps.every(Boolean) && P5.off.steps.every(Boolean) && P5.on.reused === 3 && P5.off.reused === 0, P5);
  ok('5. players: dressed as a newly built one, part for part', P5.n === 3 && P5.parts > 20 && !P5.diff.length, P5);

  ok('no page errors', !errors.length, errors.slice(0, 3));
} catch (e) { ok('ran without throwing', false, String(e.stack || e).slice(0, 500)); }
finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
