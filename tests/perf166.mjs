// perfmd166 (Roy 14.11: "take this MD and implement it", reports/perf/): the owner benchmark and every kept saving, headless:
//   1. the benchmark (js/perfbench.js) starts only on Ctrl+Shift+F9, runs every isolation test it lists, and writes one report
//      with the environment (GPU, buffers, targets, refresh), the baseline distribution and one row per test, no errors
//   2. it puts everything back: the same frame pixel for pixel before and after a whole run (the world held still), the same
//      sizes, MSAA, shadow maps, materials, post material, quality, flags; Esc stops it early and also puts everything back
//   3. online it skips the tests that would stop the shared world (B, D); its SPLIT lines (where a baseline frame's main-thread
//      time goes: loop phases, render's parts) are there, and every wrapper it timed with is gone after
//   4. opt166 fix 1: a master village's DPS sign texture and material are let go when the village is taken down (not with ?opt166=0)
//   6. opt166 fix 3: the field's animals (spawner.js) go through the rig batch: fewer draws, the same frame (PART=critters)
//   5. opt166 fix 2: fitRobes' pose key, made only when a rotation changed, is the same string as the old way for every rig, every frame
//   7. items 2/3 (stillgroups.js): still top-level groups unwalked and hidden when unseen: the same frame, the same matrices,
//      and a child added / stillDirty / a hand move all found (PART=still)
//   9. item 7 (shadowmerge.js POOL): a town's features' shadow casters pooled by world cell: fewer shadow draws, the same frame (PART=shadow)
//  10. increment 3, item 2 (rigbatch.js RBPOOL): a pack's merged meshes pooled by material: fewer draws, the same frame (PART=pool)
//   8. item 8 (seethru.js): the see-through rebuild spread over frames finds what a whole one does (PART=seethru)
//   PORT=9866 PW_CORE=/opt/node-tools/node_modules/playwright-core/index.mjs node tests/perf166.mjs
import { ok, tally, serve, browserUp, openGame, ROOT, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9866), PART = process.env.PART || 'all'; // (PART=fixes: only the opt166 fixes' checks)
const srv = await serve(ROOT, PORT), browser = await browserUp();
const fr = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// the frame and everything the benchmark touches, read with the world held still
const SNAP = `(async () => {
  const g = __g, R = g.R, gl = R.renderer.getContext(), RM = await import('/js/render.js'), M = await import('/js/models.js'), PB = await import('/js/perfbench.js');
  const pn = performance.now, dn = Date.now; performance.now = () => 123456.5; Date.now = () => 1.7e12; // (shaders that read the clock: the same instant both times)
  try { R.render(g.scene); R.render(g.scene); } finally { performance.now = pn; Date.now = dn; }
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let hsh = 0; for (let i = 0; i < px.length; i++) hsh = (Math.imul(hsh, 31) + px[i]) | 0;
  const sh = []; let vis = 0, nm = 0; const seen = new Set(); g.scene.traverse((o) => { if (o.isLight && o.shadow) sh.push(o.shadow.mapSize.x + 'x' + o.shadow.mapSize.y); for (const m of [].concat(o.material || [])) if (m && !seen.has(m)) { seen.add(m); nm++; if (m.visible) vis++; } });
  return { hsh, w, h, rw: R.w, rh: R.h, samples: R.samples, rtW: R.rt.width, rtSamples: R.rt.samples, sh: sh.join(','), auto: R.renderer.shadowMap.autoUpdate, quad: R.quad.material === R.post,
    load: RM.GFX.load, hold: !!R.benchHold, scale: R.benchScale ?? null, bs: R.benchSamples ?? null, noSh: !!R.benchNoShadow, anim: M.ANIM_HOLD.on, noUi: PB.BENCH.noUi, paused: g.paused,
    mats: vis + '/' + nm, render: R.render === window.__r0, smr: R.renderer.shadowMap.render === window.__smr, sec: PB.BENCH.sec === null,
    own: ['updateMatrixWorld'].filter((k) => Object.prototype.hasOwnProperty.call(g.scene, k)).concat(Object.prototype.hasOwnProperty.call(g.audio || {}, 'tick') ? ['tick'] : []).join(','), hooks: RM.renderHooks.pre.length + '/' + RM.renderHooks.post.length, enemiesOwnUpdate: (g.enemies || []).filter((e) => Object.prototype.hasOwnProperty.call(e, 'update')).length };
})()`;
try {
  // ---- campaign: the full run
  if (PART === 'all') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, w: 640, h: 360, q: '&gfx=high&god=1&benchk=.35', label: 'campaign' });
    await page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; document.querySelector('#mounthelp [data-a=go]')?.click();
      const P = g.player.pos; for (let i = 0; i < 4; i++) { const e = g.spawnEnemy(['wolf', 'boar', 'harpy', 'skeleton'][i], P.x + 6 + i * 2, P.z + 6, { level: 20 }); if (e) e.wild = true; } });
    await fr(page, 40);
    await page.evaluate(() => { __g.paused = true; window.__r0 = __g.R.render; window.__smr = __g.R.renderer.shadowMap.render; });
    await fr(page, 10);
    await page.evaluate(async () => { window.__PB = await import('/js/perfbench.js'); });
    const s0 = await page.evaluate(SNAP), s0b = await page.evaluate(SNAP);
    ok('0. the held-still world draws the same frame twice (the comparison means something)', s0.hsh === s0b.hsh, { a: s0.hsh, b: s0b.hsh });
    await page.keyboard.press('F9'); await page.keyboard.press('Shift+F9'); await page.keyboard.press('Control+F9'); await page.keyboard.press('F3'); await fr(page, 2); // (F3 alone: the overlay)
    ok('1. F9, Shift+F9, Ctrl+F9, F3 do not start it', !(await page.evaluate(() => __PB.BENCH.running)));
    // Ctrl+Shift+F3 keeps its old job (copy the F3 line: Shift+F3 with the overlay on), not the benchmark
    await page.evaluate(() => { window.__copied = null; try { navigator.clipboard.writeText = async (t) => { window.__copied = t; }; } catch { /* */ } });
    await page.keyboard.press('Control+Shift+F3'); await fr(page, 3);
    ok('1. Ctrl+Shift+F3 still copies the F3 line, starts nothing', !(await page.evaluate(() => __PB.BENCH.running)) && /^SO perf:/.test(await page.evaluate(() => window.__copied || '')), await page.evaluate(() => String(window.__copied).slice(0, 40)));
    await page.keyboard.press('F3'); // (overlay off again)
    const t0 = Date.now();
    await page.keyboard.press('Control+Shift+F9');
    await fr(page, 2);
    ok('1. Ctrl+Shift+F9 starts it (the box shows)', await page.evaluate(async () => (await import('/js/perfbench.js')).BENCH.running && !!document.getElementById('perfbench')));
    await page.waitForFunction(() => !__PB.BENCH.running && __PB.BENCH.last, null, { timeout: 900000, polling: 500 });
    const rep = await page.evaluate(async () => (await import('/js/perfbench.js')).BENCH.last);
    console.log(`      (run took ${((Date.now() - t0) / 1000).toFixed(0)} s)\n` + rep.split('\n').map((l) => '      | ' + l).join('\n'));
    for (const k of ['GPU ', 'DISPLAY ', 'drawing buffer', 'renderer pixelRatio', 'TARGETS view', 'MSAA', 'shadow ', 'BASE ', 'median', 'p95', 'p99', '1%low', '>33ms', 'VERDICT', 'refresh'])
      ok(`1. report has "${k}"`, rep.includes(k));
    for (const id of ['H75', 'H50', 'E ', 'N ', 'F1', 'F2', 'G ', 'C ', 'L ', 'I ', 'B ', 'D ', 'XS', 'XW', 'K ']) ok(`1. test ${id.trim()} ran`, new RegExp('^' + id.replace(' ', '\\s'), 'm').test(rep));
    ok('1. no test errored', !/ERROR/.test(rep), rep.match(/.*ERROR.*/g));
    ok('1. GPU column honest (SwiftShader: no timer -> NOT MEASURED)', /GPU (NOT MEASURED|n\/a|[\d.]+ ms)/.test(rep));
    ok('1. the result box: selectable text, Copy, Save, Close', await page.evaluate(() => { const el = document.getElementById('perfbench'); return !!el?.querySelector('textarea')?.value.startsWith('SO PERF BENCH') && ['copy', 'save', 'close'].every((a) => el.querySelector(`[data-a=${a}]`)); }));
    const s1 = await page.evaluate(SNAP);
    const keys = Object.keys(s0).filter((k) => k !== 'hsh');
    ok('2. everything put back (sizes, MSAA, shadow maps, post, quality, flags, materials, render, monsters)', keys.every((k) => s0[k] === s1[k]), keys.filter((k) => s0[k] !== s1[k]).map((k) => `${k}: ${s0[k]} -> ${s1[k]}`));
    ok('2. the same frame pixel for pixel after the whole run', s0.hsh === s1.hsh, { before: s0.hsh, after: s1.hsh });
    // Esc mid-run
    await page.evaluate(() => document.querySelector('#perfbench [data-a=close]').click());
    await page.keyboard.press('Control+Shift+F9');
    await page.waitForFunction(() => __PB.BENCH.running && /H50|E |N /.test(document.querySelector('#perfbench .pb-n')?.textContent || ''), null, { timeout: 300000, polling: 200 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !__PB.BENCH.running, null, { timeout: 300000, polling: 300 });
    const rep2 = await page.evaluate(async () => (await import('/js/perfbench.js')).BENCH.last), s2 = await page.evaluate(SNAP);
    ok('2. Esc stops it early (report says so)', /STOPPED EARLY/.test(rep2));
    ok('2. ... and puts everything back', keys.every((k) => s0[k] === s2[k]) && s0.hsh === s2.hsh, keys.filter((k) => s0[k] !== s2[k]));
    await page.evaluate(() => { __g.paused = false; }); await fr(page, 20);
    ok('2. the game runs on after it (frames drawn, no page errors)', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
  // ---- online: B and D are not run
  if (PART === 'all') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 30, w: 480, h: 270, q: '&gfx=high&god=1&benchk=.15', label: 'online' });
    await page.evaluate(() => { document.querySelector('#mounthelp [data-a=go]')?.click(); });
    const p0 = await page.evaluate(async () => { window.__PB = await import('/js/perfbench.js'); await new Promise((r) => setTimeout(r, 1500)); const RM = await import('/js/render.js'); window.__hk = RM.renderHooks.pre.length + '/' + RM.renderHooks.post.length; return __g.paused; });
    await page.keyboard.press('Control+Shift+F9');
    await page.waitForFunction(() => !__PB.BENCH.running && __PB.BENCH.last, null, { timeout: 900000, polling: 500 });
    const rep = await page.evaluate(async () => (await import('/js/perfbench.js')).BENCH.last);
    ok('3. online: B and D not run (shared world), the rest ran', !/^B\s/m.test(rep) && !/^D\s/m.test(rep) && /^H50/m.test(rep) && /not run online/.test(rep) && /\| online \|/.test(rep));
    ok('3. online: the world was never held still', (await page.evaluate(() => __g.paused)) === p0);
    ok('3. DRAWS / NODES / ACTORS lines (who draws, how many nodes, who is alive and in view)', /^DRAWS one frame: view \d+ \+ sun shadow \d+/m.test(rep) && /^NODES scene \d+, walked by three \(visible chain\) \d+/m.test(rep) && /^ACTORS alive \/ in view: monsters \d+\/\d+ \| animals \d+\/\d+ \| other players \d+\/\d+ \| npcs \d+\/\d+/m.test(rep), (rep.match(/^(DRAWS|NODES|ACTORS) .*/gm) || []).join('\n'));
    const sp = (rep.match(/^SPLIT .*/gm) || []).join('\n');
    ok('3. SPLIT: the loop phases and render\'s parts are reported', /^SPLIT ms\/frame over \d+ frames/m.test(rep) && /\brender [\d.]+\b/.test(sp) && /townsfolk|monsters|player/.test(sp) && /three matrices [\d.]+/.test(sp) && /walk\+cull\+sort\+draws\+post -?[\d.]+/.test(sp), sp);
    const w = await page.evaluate(async () => { const g = __g, RM = await import('/js/render.js'); return { sec: __PB.BENCH.sec, own: Object.prototype.hasOwnProperty.call(g.scene, 'updateMatrixWorld'), aud: Object.prototype.hasOwnProperty.call(g.audio || {}, 'tick'), hooks: RM.renderHooks.pre.length + '/' + RM.renderHooks.post.length, hk0: window.__hk }; });
    ok('3. SPLIT: its timers are all taken off after the run', w.sec === null && !w.own && !w.aud && w.hooks === w.hk0, w);
    ok('3. online: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
  // ---- opt166 fix 1: the master village's DPS sign (canvas texture + sprite material) is let go with the village
  if (PART === 'all' || PART === 'fixes') for (const off of [false, true]) {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 155, w: 480, h: 270, q: `&gfx=high&hires=0&god=1${off ? '&opt166=0' : ''}`, label: 'village' + (off ? ' off' : '') });
    const r = await page.evaluate(async () => {
      const g = __g; if (g.spawner) g.spawner.update = () => {}; document.querySelector('#mounthelp [data-a=go]')?.click();
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const job = Object.keys(g.masterVils || {})[0], v = g.masterVils?.[job]; if (!v) return { err: 'no village' };
      await g.teleport(v.hall.x + 3, v.hall.z + 3); await fr(90);
      const signs = []; g.scene.traverse((o) => { if (o.isSprite && o.material?.map?.isCanvasTexture && o.material.map.image?.width === 256 && o.material.map.image?.height === 64) signs.push(o); });
      const freed = { tex: 0, mat: 0 }; for (const o of signs) { o.material.map.addEventListener('dispose', () => freed.tex++); o.material.addEventListener('dispose', () => freed.mat++); }
      const { PLACES } = await import('/js/terrain.js'); await g.teleport(PLACES.athenai.x + 4, PLACES.athenai.z + 4); await fr(120);
      const still = signs.filter((o) => { let a = o; while (a.parent) a = a.parent; return a === g.scene; }).length;
      return { signs: signs.length, still, ...freed };
    });
    if (!off) {
      ok('fix 1: a master village holds its DPS sign', r.signs >= 1, r);
      ok('fix 1: leaving the village lets go of the sign\'s texture and material (taken out of the scene first)', r.still === 0 && r.tex === r.signs && r.mat === r.signs, r);
    } else ok('fix 1: ?opt166=0 keeps them as before (not freed)', r.signs >= 1 && r.tex === 0 && r.mat === 0, r);
    ok(`fix 1${off ? ' (off)' : ''}: no page errors`, errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- opt166 fix 2: fitRobes' pose key made only when a rotation changed: the same key as the old way, every rig every frame
  if (PART === 'all' || PART === 'fixes') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 480, h: 270, q: '&gfx=high&hires=0&god=1&place=athenai&hour=15', label: 'robes' });
    const r = await page.evaluate(async () => {
      const M = await import('/js/models.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      M.FIT_CHECK.on = true; M.FIT_CHECK.n = 0; M.FIT_CHECK.bad = 0;
      await new Promise((res) => { let k = 0; const f = () => (++k >= 120 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      M.FIT_CHECK.on = false; return { n: M.FIT_CHECK.n, bad: M.FIT_CHECK.bad };
    });
    ok('fix 2: robed people in Athens checked (keys compared over 120 frames)', r.n > 100, r);
    ok('fix 2: every key the same as the old way', r.bad === 0, r);
    ok('fix 2: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- opt166 fix 3: the field's animals go through the rig batch: far fewer draws, the same frame as drawn part by part
  if (PART === 'all' || PART === 'fixes' || PART === 'critters') for (const off of [false, true]) {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 480, h: 270, q: `&gfx=high&god=1${off ? '&opt166=0' : ''}`, label: 'critters' + (off ? ' off' : '') });
    const r = await page.evaluate(async () => {
      const g = __g, { Animal } = await import('/js/spawner.js'), RB = await import('/js/rigbatch.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      if (g.spawner) g.spawner.update = () => {};
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const P = g.player.pos, mine = [];
      ['sheep', 'goat', 'deer', 'dog', 'chicken', 'sheep', 'goat', 'deer'].forEach((k, i) => { const a = i * .8 - 1.6, c = new Animal(g, k, P.x + Math.sin(a) * 5, P.z + 4 + Math.cos(a) * 2); g.critters.push(c); mine.push(c); });
      await fr(20); const t0 = performance.now(); while (RB.rigBatchStats().watching && performance.now() - t0 < 120000) await fr(10);
      g.paused = true; await fr(4);
      const R = g.R, gl = R.renderer.getContext(), info = R.renderer.info;
      const pn = performance.now, dn = Date.now; const read = () => { performance.now = () => 123456.5; Date.now = () => 1.7e12; let calls = 0; try { R.render(g.scene); R.render(g.scene); calls = info.render.calls; } finally { performance.now = pn; Date.now = dn; } const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
      // draws of the main view alone: the post pass is the last render; count the view's through a hook
      let vd = 0; const { renderHooks } = await import('/js/render.js'); let c0 = 0; const pre = () => { c0 = info.render.calls; }, post = () => { vd = info.render.calls - c0; };
      renderHooks.pre.push(pre); renderHooks.post.unshift(post);
      const batched = mine.filter((c) => c.rig.root.userData.rb && typeof c.rig.root.userData.rb === 'object').length, cull = mine.filter((c) => c.rig.root.userData.rbCull > 0).length;
      const p0 = read(), d0 = vd;
      for (const c of mine) RB.releaseRig(c.rig.root);
      const p1 = read(), d1 = vd;
      renderHooks.pre.splice(renderHooks.pre.indexOf(pre), 1); renderHooks.post.splice(renderHooks.post.indexOf(post), 1);
      const cmp = (a, b) => { let n = 0, mx = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { n++; if (d > mx) mx = d; } } return [n, mx]; };
      const [diff, maxD] = cmp(p0, p1);
      // the reference: the hero's own rig (batched since perf rounds 86-164) merged vs part by part, the same way
      const h0 = read(); RB.releaseRig(g.player.rig.root); const h1 = read(); const [hDiff, hMax] = cmp(h0, h1);
      return { batched, cull, draws: d0, drawsParts: d1, diff, maxD, hDiff, hMax, px: p0.length / 4 };
    });
    if (!off) {
      ok('fix 3: every spawned animal is batched and culls (rbCull)', r.batched === 8 && r.cull === 8, r);
      ok('fix 3: far fewer draws merged than part by part', r.draws < r.drawsParts * .5, r);
      // (merging pre-transforms vertices: a few edge pixels round differently. That is the rig batch's standard for every
      // rig in the game since perf86; the hero's own merge, measured the same way here, is the reference)
      ok('fix 3: the same frame merged as drawn part by part, to the rig batch\'s own standard (edge pixels <= the hero\'s, < 0.05%)', r.diff <= Math.max(r.hDiff, 8) * 2 && r.diff < r.px * .0005, r);
    } else ok('fix 3: ?opt166=0 leaves animals unbatched (as before)', r.batched === 0 && r.cull === 0, r);
    ok(`fix 3${off ? ' (off)' : ''}: no page errors`, errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- items 2, 3 (stillgroups.js): still top-level groups are not walked for matrices and hidden when unseen; the same
  // frame, the same world matrix for every node, and anything that moves found (a child added, stillDirty, a hand move)
  if (PART === 'all' || PART === 'still') for (const off of [false, true]) {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 480, h: 270, q: `&gfx=high&hires=0&god=1&place=athenai&hour=15${off ? '&opt166=0' : ''}`, label: 'still' + (off ? ' off' : '') });
    const r = await page.evaluate(async (off) => {
      const g = __g, R = g.R, THREE = await import('/js/three.module.min.js'), SG = await import('/js/stillgroups.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      if (g.spawner) g.spawner.update = () => {};
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      await fr(30); const t0 = performance.now(); while (!off && SG.STILL.still < 30 && performance.now() - t0 < 120000) await fr(10);
      await fr(30);
      if (off) return { on: SG.STILL.on, recs: SG.STILL_RECS.size };
      g.paused = true; await fr(4);
      const gl = R.renderer.getContext(), pn = performance.now, dn = Date.now;
      const read = () => { performance.now = () => 123456.5; Date.now = () => 1.7e12; try { R.render(g.scene); R.render(g.scene); } finally { performance.now = pn; Date.now = dn; } const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
      const mats = () => { const m = new Map(); g.scene.traverse((o) => m.set(o, o.matrixWorld.elements.slice())); return m; };
      const vis = () => g.scene.children.filter((c) => c.visible).length;
      const st = { ...SG.STILL }, v0 = vis(), p0 = read(), culled = SG.STILL.culled, m0 = mats(), v1 = vis();
      SG.setStill(false); const p1 = read(), m1 = mats();
      let px = 0; for (let i = 0; i < p0.length; i++) if (p0[i] !== p1[i]) px++;
      let md = 0; for (const [o, e] of m0) { const f = m1.get(o); if (f && e.some((x, i) => x !== f[i])) md++; }
      // the checks for change: still again first
      SG.setStill(true); g.paused = false; const t1 = performance.now(); while (SG.STILL.still < 30 && performance.now() - t1 < 120000) await fr(10);
      g.paused = true; await fr(2);
      const recs = [...SG.STILL_RECS.values()].filter((x) => x.state === 'still' && x.nodes.length > 3);
      // (b, c: nodes three kept up to date itself before, which stillgroups.js froze; a node its builder set up by hand,
      // matrixAutoUpdate off from the start, never followed a moved position in three either)
      const auto = recs.filter((x) => x !== recs[0] && x.mine.some((o) => o !== x.root)), pick = (x) => x.mine.find((o) => o !== x.root);
      const exp = (o) => new THREE.Matrix4().multiplyMatrices(o.parent.matrixWorld, new THREE.Matrix4().compose(o.position, o.quaternion, o.scale));
      const eq = (a, b) => a.elements.every((x, i) => Math.abs(x - b.elements[i]) < 1e-4);
      // a. a child added to a still node: placed the same frame
      const A = recs[0], X = A.nodes[1], kid = new THREE.Object3D(); kid.position.set(1, 2, 3); X.add(kid); R.render(g.scene);
      const added = eq(kid.matrixWorld, exp(kid)) && A.state !== 'still'; X.remove(kid);
      // b. stillDirty: moved on purpose, right the same frame
      const B = auto[0], Y = pick(B); Y.position.x += .5; SG.stillDirty(Y); R.render(g.scene);
      const dirty = B.state !== 'still' && eq(Y.matrixWorld, exp(Y)); Y.position.x -= .5; SG.stillDirty(Y); R.render(g.scene);
      // c. moved by hand, nothing said: found by the round-robin check within a few frames
      // (freeze.js finds its own frozen nodes moved by hand as before: the limit is the slower of the two checks)
      const C = auto[1], Z = pick(C), total = recs.reduce((n, x) => n + x.nodes.length, 0); Z.position.y += .25;
      let k = 0; const lim = Math.max(Math.ceil(total / 400), Math.ceil((g.world.freezer?.stats().frozen || 0) / 300)) + 6; while (k < lim && !eq(Z.matrixWorld, exp(Z))) { await fr(1); k++; }
      const hand = eq(Z.matrixWorld, exp(Z)); Z.position.y -= .25; await fr(lim);
      return { on: SG.STILL.on, st, culled, px, md, nodes: m0.size, visSame: v0 === v1, added, dirty, hand, frames: k, lim, auto: auto.length };
    }, off);
    if (!off) {
      ok('items 2/3: still groups found in Athens (walked no more, some hidden when unseen)', r.st.still >= 30 && r.culled > 0 && r.st.movers > 0 && r.auto >= 2, r);
      ok('items 2/3: the same frame pixel for pixel as with it off', r.px === 0, r);
      ok('items 2/3: every node\'s world matrix the same as three\'s full walk (parts that move included)', r.md === 0, r);
      ok('items 2/3: what was hidden for the draw is shown again after it', r.visSame, r);
      ok('items 2/3: a child added to a still node is placed the same frame', r.added, r);
      ok('items 2/3: stillDirty() moves a still node the same frame', r.dirty, r);
      ok('items 2/3: a still node moved by hand, unannounced, is found within a few frames', r.hand, r);
    } else ok('items 2/3: ?opt166=0 leaves every group to three (as before)', !r.on && r.recs === 0, r);
    ok(`items 2/3${off ? ' (off)' : ''}: no page errors`, errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- item 8 (seethru.js): the see-through rebuild spread over frames finds the same candidates and props as a whole one
  if (PART === 'all' || PART === 'still' || PART === 'seethru') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 480, h: 270, q: '&gfx=high&hires=0&god=1&place=athenai&hour=15', label: 'seethru' });
    const r = await page.evaluate(async () => {
      const g = __g, R = g.R, S = await import('/js/seethru.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      await fr(60); g.paused = true; await fr(3);
      const pn = performance.now; let t = pn.call(performance) + 1000; performance.now = () => t;
      const T = [{ x: g.player.pos.x, y: g.player.pos.y + 1, z: g.player.pos.z, rx: .9, ry: 1.5, m: .6 }];
      const props = () => { const m = new Map(); for (const rec of S.seeThruCands()) m.set(rec.o, rec.grp ? rec.grp.members.length : -1); return m; };
      let steps = 0, maxW = 0, total = 0;
      try {
        S.setSeeThru(R, T, g.scene, true); const full0 = props();
        t += 600; S.setSeeThru(R, T, g.scene, false); steps = 1; let d = S.seeThruDebug(); maxW = d.walked; total = d.walked; // (500 ms on: a spread rebuild begins)
        while (S.seeThruDebug().pend && steps < 200) { t += 7; S.setSeeThru(R, T, g.scene, false); steps++; d = S.seeThruDebug(); maxW = Math.max(maxW, d.walked); total += d.walked; }
        const sliced = props(); S.setSeeThru(R, T, g.scene, true); const full = props();
        let same = sliced.size === full.size && full.size === full0.size; for (const [o, n] of full) if (sliced.get(o) !== n) same = false;
        let big = 0; for (const c of g.scene.children) { let n = 0; c.traverse(() => n++); if (n > big) big = n; }
        return { steps, maxW, total, big, n: full.size, same };
      } finally { performance.now = pn; }
    });
    ok('item 8: the see-through rebuild is spread over frames (no frame walks much more than its slice)', r.steps >= Math.ceil(r.total / (1200 + r.big)) && r.steps >= 2 && r.maxW <= 1200 + r.big, r);
    ok('item 8: the spread rebuild finds the same candidates in the same props as a whole one', r.same && r.n > 50, r);
    ok('item 8: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- item 7 (shadowmerge.js POOL): a town's many features' shadow casters pooled by world cell: fewer shadow draws,
  // the same shadow (the same frame to float rounding, as the per-feature merge)
  if (PART === 'all' || PART === 'still' || PART === 'shadow') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 480, h: 270, q: '&gfx=high&hires=0&god=1&place=elaia&hour=11', label: 'shadowpool' });
    const r = await page.evaluate(async () => {
      const g = __g, R = g.R, SM = await import('/js/shadowmerge.js'), PB = await import('/js/perfbench.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      if (g.spawner) g.spawner.update = () => {};
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const t0 = performance.now(); while (SM.POOL.pools < 1 && performance.now() - t0 < 150000) await fr(10);
      g.paused = true; await fr(4);
      const sm = R.renderer.shadowMap, gl = R.renderer.getContext(), pn = performance.now, dn = Date.now;
      const read = () => { performance.now = () => 123456.5; Date.now = () => 1.7e12; try { sm.needsUpdate = true; R.render(g.scene); sm.needsUpdate = true; R.render(g.scene); } finally { performance.now = pn; Date.now = dn; } const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
      const st = { ...SM.POOL }, c0 = PB.census(g), p0 = read();
      SM.POOL.on = false; const c1 = PB.census(g), p1 = read(), st1 = { ...SM.POOL };
      let px = 0; for (let i = 0; i < p0.length; i += 4) if (p0[i] !== p1[i] || p0[i + 1] !== p1[i + 1] || p0[i + 2] !== p1[i + 2]) px++;
      SM.POOL.on = true;
      return { st, st1, shadowOn: c0.shadow, shadowOff: c1.shadow, view: [c0.view, c1.view], px, n: p0.length / 4 };
    });
    ok('item 7: the town\'s features pooled in Elaia (pools built)', r.st.pools >= 1 && r.st.pooled >= 4, r);
    ok('item 7: fewer shadow draws pooled than not, the view\'s draws the same', r.shadowOn < r.shadowOff && r.view[0] === r.view[1], r);
    ok('item 7: the same frame to float rounding (< 0.05% pixels, as the per-feature merge)', r.px < r.n * .0005, r);
    ok('item 7: off live, every pool let go', r.st1.pools === 0, r);
    ok('item 7: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- increment 3, 1a (rigbatch.js PATCH): a merged part whose vertices change (robe and cloak cloth) is patched in place,
  // not merged again: the merged meshes' vertices the same, float for float and bone for bone, as a fresh merge; with other
  // players walking round her, far fewer rebuilds and no cloth left to draw by itself (as ?rbpatch=0 does after 6 changes)
  if (PART === 'all' || PART === 'crowd' || PART === 'patch') for (const off of [false, true]) {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 20, w: 480, h: 270, q: `&gfx=high&hires=0&god=1&place=athenai&hour=16${off ? '&rbpatch=0' : ''}`, label: 'patch' + (off ? ' off' : '') });
    const r = await page.evaluate(async (off) => {
      const g = __g, RB = await import('/js/rigbatch.js'), C = await import('/tools/crowd-probe.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      await C.crowd(g, 20, { radius: 14, moving: true, gear: true }); // (other players walking round her: the nearest drawn as full rigs, robes and cloaks)
      await fr(60); RB.REBUILDS.reset(); const p0 = RB.PATCH.n; await fr(240);
      const bs = []; g.scene.traverse((o) => { const b = o.userData.rb; if (b && typeof b === 'object' && b.ready && b.proxies.length) bs.push(b); });
      const changedParts = Object.entries(RB.REBUILDS.by).filter(([k]) => k.endsWith('|part changed') || k.endsWith('|part flips')).reduce((n, [, v]) => n + v[0], 0);
      const st = { rebuilds: RB.REBUILDS.n, changedParts, patches: RB.PATCH.n - p0, live: bs.reduce((n, b) => n + b.live.size, 0), rigs: bs.length, patchable: bs.filter((b) => b.P).length,
        by: Object.entries(RB.REBUILDS.by).sort((x, y) => y[1][0] - x[1][0]).slice(0, 6).map(([k, v]) => k + ' x' + v[0] + ' ' + v[2]) };
      if (off) return { st };
      // exactness: a merged cloth part's vertices moved by hand, patched; then the same geometry merged again from scratch
      g.paused = true; await fr(3);
      let b = null, i0 = -1; for (const x of bs) { const i = x.P ? x.P.findIndex((e) => e && e.list) : -1; if (i >= 0 && x.root.visible) { b = x; i0 = i; break; } }
      if (!b) return { st };
      const o = b.sn[i0], pos = o.geometry.attributes.position, keep = pos.array.slice();
      // (a fresh merge puts the re-merged bone's pieces last: each merged mesh's vertices compared as a multiset, by an
      // order-free sum of each vertex's exact bits: position, normal and the bone it hangs on)
      const u32 = new Uint32Array(1), f32 = new Float32Array(u32.buffer);
      const vh = (m) => { const G = m.geometry, P = G.attributes.position.array, N = G.attributes.normal?.array, SI = G.attributes.skinIndex.array, SW = G.attributes.skinWeight.array, bones = m.skeleton.bones; let s = 0, x = 0;
        for (let v = 0; v < P.length / 3; v++) { let h = 17; for (let c = 0; c < 3; c++) { f32[0] = P[v * 3 + c]; h = Math.imul(h ^ u32[0], 0x9e3779b1); if (N) { f32[0] = N[v * 3 + c]; h = Math.imul(h ^ u32[0], 0x85ebca6b); } }
          for (let c = 0; c < 2; c++) if (SW[v * 4 + c]) { h = Math.imul(h ^ bones[SI[v * 4 + c]].id, 0xc2b2ae35); f32[0] = SW[v * 4 + c]; h = Math.imul(h ^ u32[0], 0x27d4eb2f); }
          s = (s + h) | 0; x ^= h; } return s + ':' + x; };
      const arr = () => b.proxies.map((m) => m.name + '|' + m.geometry.attributes.position.count + '|' + vh(m)).sort().join();
      for (let i = 0; i < pos.count; i += 7) pos.array[i * 3] += .013; pos.needsUpdate = true;
      const pa = RB.PATCH.n, ra = b.cache.size, rn = RB.REBUILDS.n; await fr(3); const A = arr(), patched = RB.PATCH.n - pa;
      const rebA = Object.entries(RB.REBUILDS.by).length && RB.REBUILDS.n - rn; void ra;
      RB.PATCH.on = false; pos.needsUpdate = true; const rb = RB.REBUILDS.n; await fr(3); const B = arr(), rebB = RB.REBUILDS.n - rb; RB.PATCH.on = true;
      pos.array.set(keep); pos.needsUpdate = true; g.paused = false;
      return { st, patched, rebA, rebB, same: A === B, proxies: b.proxies.length, part: o.name || o.geometry.type };
    }, off);
    if (!off) {
      ok('1a: the crowd\'s merged rigs carry patchable parts, patched while they walk', r.st.patchable > 0 && r.st.patches > 0, r);
      ok('1a: a vertex change patched in place', r.patched >= 1, r);
      ok('1a: the patched merged meshes equal a fresh merge (positions, normals, bones; mesh, hull, shadow)', r.same && r.rebB >= 1, r);
      globalThis.__patchOn = r.st;
    } else {
      const a = globalThis.__patchOn;
      ok('1a: fewer rebuilds for changed parts than ?rbpatch=0, and no cloth left to draw by itself', a && a.changedParts < r.st.changedParts * .5 && a.live <= r.st.live, { on: a, off: r.st });
    }
    ok(`1a${off ? ' (off)' : ''}: no page errors`, errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- increment 3, 1c (rigbatch.js CLOTH, KIDS, DATAT): a player's merged full rig drew 35-70 calls: cloth, parts with
  // children and gear's DataTextures are merged now: far fewer draws, the same frame (merged both ways in one task, no step
  // of the game between: the frame as the rig batch merges every rig, edge pixels only), and back again the same pixels
  if (PART === 'all' || PART === 'crowd' || PART === 'kids') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 20, w: 480, h: 270, q: '&gfx=high&fullres&god=1&place=athenai&hour=16', label: 'kids' });
    const r = await page.evaluate(async () => {
      const g = __g, RB = await import('/js/rigbatch.js'), C = await import('/tools/crowd-probe.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      await C.crowd(g, 8, { radius: 7, moving: true, gear: true }); await fr(300);
      const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now;
      const rootOf = (o) => { for (let a = o; a; a = a.parent) if (a.userData.rb && typeof a.userData.rb === 'object') return a; return null; };
      const read = () => {
        let n = 0; const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function (cam, sc, geo, mat, obj) { const rt = rootOf(obj); if (rt && rt !== g.player.rig.root) n++; return rbd.apply(this, arguments); };
        performance.now = () => 123456.5; Date.now = () => 1.7e12;
        try { ren.shadowMap.needsUpdate = true; R.render(g.scene); ren.shadowMap.needsUpdate = true; R.render(g.scene); } finally { performance.now = pn; Date.now = dn; ren.renderBufferDirect = rbd; }
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, n: n / 2 };
      };
      const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      const full = []; g.scene.traverse((o) => { const b = o.userData.rb; if (b && typeof b === 'object' && b.ready && o !== g.player.rig.root && o.visible) full.push(b); });
      const set = (on) => { RB.CLOTH.on = RB.KIDS.on = RB.DATAT.on = on; RB.setRigAtlas(true); };
      // (1c alone: item 2's pool off, its rigs then each draw their own; a pool rejoins over frames, this task has none)
      RB.RBPOOL.on = false; await fr(3);
      const A = read(); set(false); const B = read(); set(true); const A2 = read(); RB.RBPOOL.on = true;
      return { rigs: full.length, on: A.n, off: B.n, diff: cmp(A.px, B.px), back: cmp(A.px, A2.px), px: A.px.length / 4 };
    });
    ok('1c: full player rigs in view', r.rigs >= 3, r);
    ok('1c: their draws (view + shadow) far fewer merged this way than before (at most 60%)', r.on <= r.off * .6, r);
    ok('1c: the same frame to the rig batch\'s standard (edge pixels, < 0.05%)', r.diff < r.px * .0005, r);
    ok('1c: merged back the same way: the same pixels exactly', r.back === 0, r);
    ok('1c: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- increment 3, 1b (js/online/avlod.js AVBATCH): every baked look of a level in one BatchedMesh (multi-draw), its outline
  // another: the players' baked figures in a handful of draws, the same frame (the same figures put both ways in one task)
  if (PART === 'all' || PART === 'crowd' || PART === 'avbatch') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 20, w: 480, h: 270, q: '&gfx=high&fullres&god=1&place=athenai&hour=16', label: 'avbatch' });
    const r = await page.evaluate(async () => {
      const g = __g, AL = await import('/js/online/avlod.js'), C = await import('/tools/crowd-probe.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      await C.crowd(g, 40, { radius: 26, moving: true, gear: true }); await fr(30);
      const L = globalThis.__rt?.layer?.avatars?.lod; if (!L) return { none: true };
      const t0 = performance.now(); while ((L.queue.size || L.looks.size < 20) && performance.now() - t0 < 240000) await fr(10);
      await fr(20);
      const multi = g.R.renderer.extensions.has('WEBGL_multi_draw');
      const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now, P = g.player.pos, cam = R.camera.position;
      const keys = [...L.looks.entries()].filter(([, x]) => x.lv[2]).map(([k, x]) => [k, !!x.lv[1]]);
      // figures in front of her, every look twice (one walking), some at the middle level: the same arguments both ways
      const fx = P.x - cam.x, fz = P.z - cam.z, fl = Math.hypot(fx, fz) || 1, dx = fx / fl, dz = fz / fl;
      const putAll = () => { L.begin(); keys.forEach(([k, mid], i) => { for (let c = 0; c < 2; c++) { const d = 4 + (i % 6) * 1.6 + c * .8, s = (Math.floor(i / 6) - 2) * 1.3; L.put(k, mid && i % 5 === 4 ? 1 : 2, P.x + dx * d - dz * s, P.y || 0, P.z + dz * d + dx * s, i * .7, c === 1, .8 + (i % 3) * .2, i * .9); } }); L.end(0); };
      const read = () => {
        let n = 0; const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function (cm, sc, geo, mat, obj) { if (obj.userData.avLod) n++; return rbd.apply(this, arguments); };
        performance.now = () => 123456.5; Date.now = () => 1.7e12;
        try { ren.shadowMap.needsUpdate = true; R.render(g.scene); ren.shadowMap.needsUpdate = true; R.render(g.scene); } finally { performance.now = pn; Date.now = dn; ren.renderBufferDirect = rbd; }
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, n: n / 2 };
      };
      const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      AL.AVBATCH.on = true; putAll(); const A = read();
      AL.AVBATCH.on = false; putAll(); const B = read();
      AL.AVBATCH.on = true; putAll(); const A2 = read();
      return { multi, looks: keys.length, figures: keys.length * 2, on: A.n, off: B.n, diff: cmp(A.px, B.px), back: cmp(A.px, A2.px), px: A.px.length / 4, stats: L.stats() };
    });
    ok('1b: baked looks to draw (20+), the multi-draw extension here', !r.none && r.looks >= 20 && r.multi, r);
    ok('1b: the baked figures in a handful of draws (<= 6, view + shadow), not ~2 per look', r.on <= 6 && r.off >= r.looks * 2, r);
    ok('1b: the same frame as one instanced mesh per look (pixel for pixel)', r.diff === 0, r);
    ok('1b: and back: the same pixels', r.back === 0, r);
    ok('1b: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- increment 3, item 2 (js/rigbatch.js RBPOOL): the merged meshes of every rig that wears the same material (a wave of
  // one kind shares its atlas) drawn as one skinned mesh: a pack of monsters in a handful of draws, the same frame
  if (PART === 'all' || PART === 'pool') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 480, h: 270, q: '&gfx=high&god=1', label: 'pool' });
    const r = await page.evaluate(async () => {
      const g = __g, RB = await import('/js/rigbatch.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      if (g.spawner) g.spawner.update = () => {};
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now, P = g.player.pos, cam = R.camera.position;
      const fx = P.x - cam.x, fz = P.z - cam.z, fl = Math.hypot(fx, fz) || 1, dx = fx / fl, dz = fz / fl, mons = [];
      ['boneHoplite', 'shade', 'lampad'].forEach((k, j) => { for (let i = 0; i < 6; i++) { const d = 6 + j * 2.2, s = (i - 2.5) * 1.6, e = g.spawnEnemy(k, P.x + dx * d - dz * s, P.z + dz * d + dx * s, { level: 20 }); if (e) { e.wild = true; e.maxHp *= 400; e.hp = e.maxHp; e.home0 = e.pos.clone(); mons.push(e); } } });
      // (each held at its own spot, so the pack does not crowd into one heap of edges round her: animated, not walking)
      let hold = true; const pin = () => { for (const e of mons) e.pos.copy(e.home0); if (hold) requestAnimationFrame(pin); }; pin();
      await fr(30); const t0 = performance.now(); while (RB.rigBatchStats().watching && performance.now() - t0 < 120000) await fr(10);
      await fr(20); g.paused = true; await fr(4); hold = false;
      const roots = new Set(mons.map((e) => e.rig?.root).filter(Boolean)), mine = (o) => { if (o.userData.rbPool) return true; for (let a = o; a; a = a.parent) if (roots.has(a)) return true; return false; };
      const read = () => {
        let n = 0, all = 0; const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function (cm, sc, geo, mat, obj) { all++; if (mine(obj)) n++; return rbd.apply(this, arguments); };
        performance.now = () => 123456.5; Date.now = () => 1.7e12;
        try { ren.shadowMap.needsUpdate = true; R.render(g.scene); ren.shadowMap.needsUpdate = true; R.render(g.scene); } finally { performance.now = pn; Date.now = dn; ren.renderBufferDirect = rbd; }
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, n: n / 2, all: all / 2 };
      };
      const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      const set = async (on) => { RB.RBPOOL.on = on; RB.setRigAtlas(true); await fr(30); };
      const batched = mons.filter((e) => typeof e.rig?.root.userData.rb === 'object').length;
      const A = read(), pool = { ...RB.RBPOOL }; await set(false); const B = read(); await set(true); const A2 = read();
      // (inc 3 (i)) six of them put behind the camera: the pools no longer draw their vertices in the view, the same frame
      // (the pools as they settle: a rig rejoins over frames after the switch; read once no rig has joined for 20 frames)
      const settle = async () => { for (let k = 0, j = -1; k < 30 && RB.RBPOOL.joins !== j; k++) { j = RB.RBPOOL.joins; await fr(20); } R.render(g.scene); };
      await settle();
      const viewOf = (ms) => { const V = RB.poolViewParts(); return ms.reduce((t, e) => { const rb = e.rig.root.userData.rb; return t + (typeof rb === 'object' ? rb.proxies.filter((m) => V.has(m)).reduce((u, m) => u + m.geometry.attributes.position.count, 0) : 0); }, 0); }; // (their vertices the view's pools draw)
      const vv0 = RB.RBPOOL.viewVerts, cx = cam.x, cz = cam.z, theirs = viewOf(mons.slice(12));
      mons.slice(12).forEach((e, i) => e.home0.set(cx - dx * 9 + (i - 2.5) * 1.6 * -dz, e.home0.y, cz - dz * 9 + (i - 2.5) * 1.6 * dx));
      g.paused = false; hold = true; pin(); await fr(40); g.paused = true; await fr(4); hold = false; await settle();
      const vv1 = RB.RBPOOL.viewVerts, theirs1 = viewOf(mons.slice(12)), kept1 = viewOf(mons.slice(0, 12)), slotted1 = mons.slice(12).filter((e) => e.rig.root.userData.rb?.proxies?.some((m) => m.userData.inPool)).length, C = read(); await set(false); const D = read(); await set(true);
      return { monsters: mons.length, batched, on: A.all, off: B.all, saved: B.all - A.all, monsOn: A.n, monsOff: B.n, diff: cmp(A.px, B.px), back: cmp(A.px, A2.px), px: A.px.length / 4, pool,
        vv0, vv1, theirs, theirs1, kept1, slotted1, behindDiff: cmp(C.px, D.px), behindDraws: [C.all, D.all] };
    });
    ok('item 2: a pack of monsters of three kinds, merged', r.monsters === 18 && r.batched === 18, r);
    ok('item 2: the frame\'s draws (view + shadow) fewer by at least 2.5 a monster (their own ~4.5: merged meshes, hull, shadow)', r.saved >= r.monsters * 2.5, r);
    // (a pooled vertex goes bone -> world -> view, a rig's own through its root's matrix and back: the same sum rounded
    // differently, so where 18 monsters' edges overlap a few single pixels land the other way, as in merging itself)
    ok('item 2: the same frame pooled as drawn rig by rig: only scattered edge pixels (< 0.1%)', r.diff < r.px * .001, r);
    ok('item 2: pooled again: the same frame as the first time, to the same standard', r.back < r.px * .0005, r);
    ok('inc 3 (i): six monsters out of view: their pooled vertices no longer drawn in the view (the twelve in view still are)', r.theirs > 0 && r.theirs1 === 0 && r.kept1 > 0, { vv0: r.vv0, vv1: r.vv1, theirs: r.theirs, theirs1: r.theirs1, kept1: r.kept1, slotted1: r.slotted1 });
    ok('inc 3 (i): and the frame still the same as each rig drawn by itself (< 0.1%)', r.behindDiff < r.px * .001, { behindDiff: r.behindDiff, draws: r.behindDraws });
    ok('item 2: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- increment 4 (shadowmerge.js REALMSH): a realm's (the grove's) still casters merged for the shadow pass (it is not watched by freeze.js):
  // fewer shadow draws, the same frame; a caster moved by 1 mm sends them back to their own draws in that very pass (opt145=0: the
  // sun's map drawn every frame, so each read draws it)
  if (PART === 'all' || PART === 'realmshadow') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 25, w: 480, h: 270, q: '&gfx=high&god=1&opt145=0', label: 'realmshadow' });
    // (the Lost Grove, as perf158 pq goes in: the lobby, its Enter, the first room)
    await page.evaluate(async () => {
      const g = __g; if (g.spawner) g.spawner.update = () => {}; document.querySelector('#mounthelp [data-a=go]')?.click();
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const d = (await import('/js/online/dungeons/data.js')).DUNGEONS.find((x) => x.id === 'rootbound'), { PLACES } = await import('/js/terrain.js'), P = PLACES[d.near];
      await g.teleport(P.x + 30, P.z + 30);
      for (let i = 0; i < 600 && !g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound')?.rig; i++) await fr(1);
      const L = g.dungeons.lobbies.list.find((x) => x.d.id === 'rootbound'), C = g.dungeons.lobbies.circleOf(L); await g.teleport(C.x, C.z); await fr(30);
      L.it.onUse();
    });
    await page.waitForSelector('#dg-info [data-a=enter]', { timeout: 60000 }); await page.click('#dg-info [data-a=enter]');
    await page.waitForFunction(() => __g.world.realm?.kind === 'dungeon' && __g.dungeons.run && !__g.cutscene, null, { timeout: 300000 });
    const r = await page.evaluate(async () => {
      const g = __g, SM = await import('/js/shadowmerge.js');
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const until = async (f, n) => { for (let i = 0; i < n; i++) { if (f()) return true; await fr(10); } return false; };
      { const s = g.dungeons.run.spotOf(1); await g.teleport(s.x, s.z - 2); } await fr(30);
      const root = g.world.realm.root;
      const built = await until(() => SM.shadowSetOf(root)?.built, 60); const S = SM.shadowSetOf(root), mergedN = S ? S.recs.filter((x) => !x.single).length : 0;
      await fr(150); g.paused = true; await fr(4); // (and the pools of the cell, WAIT later)
      const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now;
      const read = () => {
        let sh = 0, inS = false; const SMp = ren.shadowMap, smr = SMp.render; SMp.render = function () { inS = true; try { return smr.apply(this, arguments); } finally { inS = false; } };
        const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function () { if (inS) sh++; return rbd.apply(this, arguments); };
        performance.now = () => 123456.5; Date.now = () => 1.7e12;
        try { SMp.needsUpdate = true; R.render(g.scene); sh = 0; SMp.needsUpdate = true; R.render(g.scene); } finally { performance.now = pn; Date.now = dn; ren.renderBufferDirect = rbd; SMp.render = smr; }
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, sh };
      };
      const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      const merged = mergedN, pools = SM.POOL.pools;
      const A = read(); SM.REALMSH.on = false; const B = read(); SM.REALMSH.on = true;
      // on again: a new watch, merged once all held still (WAIT); then one merged caster moved by 1 mm
      g.paused = false; await until(() => SM.shadowSetOf(root)?.built, 60); await fr(150); g.paused = true; await fr(4);
      const A2 = read(), S2 = SM.shadowSetOf(root), rec = S2?.recs.find((x) => !x.single), o = rec?.o;
      let M = null, Moff = null, mv = null;
      if (o) { o.position.x += .001; o.updateMatrix(); mv = { valid: null }; M = read(); mv.valid = SM.shadowSetOf(root)?.built === true; SM.REALMSH.on = false; Moff = read(); o.position.x -= .001; o.updateMatrix(); }
      SM.REALMSH.on = false; const B2 = read(); SM.REALMSH.on = true; // (the same held moment, no merge)
      return { built, live: S?.live, merged, proxies: S?.proxies.length, singles: S?.singles.length, on: A.sh, off: B.sh, on2: A2.sh, off2: B2.sh, diff: cmp(A.px, B.px), back: cmp(A2.px, B2.px), px: A.px.length / 4,
        moved: o ? { sh: M.sh, offSh: Moff.sh, diff: cmp(M.px, Moff.px), dropped: !mv.valid } : null, pools };
    });
    ok('inc 4: a realm (the Lost Grove) has its still casters merged for the shadow pass', r.built && r.live === true && r.merged >= 4, r);
    ok('inc 4: fewer shadow draws in the realm, at two moments (and merged again after a switch off and on)', r.off - r.on >= 5 && r.off2 - r.on2 >= 5, { on: r.on, off: r.off, on2: r.on2, off2: r.off2, pools: r.pools });
    ok('inc 4: the same frame, merged as not, twice (shadow depths to float rounding: < 0.02% of pixels)', r.diff <= r.px * .0002 && r.back <= r.px * .0002, { diff: r.diff, back: r.back, px: r.px });
    ok('inc 4: a merged caster moved by 1 mm: in that very pass the casters draw themselves, the frame as with no merge', !!r.moved && r.moved.dropped && r.moved.sh === r.moved.offSh && r.moved.diff === 0, r.moved);
    ok('inc 4: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }

  // ---- increment 5 (coordinator 15.11: all four master towns and the city under 100 draws, the picture standard): each lever
  // on and off at the same held moment, twice, in the four towns and Athens by day and the rogue's den at night: the frame's
  // draws (all, and the shadow pass's), the share of pixels that differ, the largest channel difference and the largest
  // patch of touching differing pixels. Allowed: < 0.1% of pixels, scattered, each within 2/255. LEVERS=multishadow,...
  if (PART === 'all' || PART === 'towns') {
    const LV = { multishadow: { mod: '/js/shadowmerge.js', k: 'MULTISH' }, rbpage: { mod: '/js/rigbatch.js', k: 'RBPAGE', rig: true }, texarr: { mod: '/js/props.js', k: 'TEXARR', set: 'texArrSet' }, folkbatch: { mod: '/js/folk.js', k: 'FOLKBATCH', crowd: true }, vegmerge: { mod: '/js/vegmerge.js', k: 'VEGMERGE' }, fxblend: { mod: '/js/fxrun.js', k: 'FXBLEND' },
      dotrun: { mod: '/js/marks.js', k: 'DOTRUN', set: 'dotRunSet' }, dummybatch: { mod: '/js/online/mastervil.js', k: 'DUMMYBATCH', set: 'dummyBatchSet', rig: true }, cutpool: { mod: '/js/rigbatch.js', k: 'CUTPOOL', rig: true }, fxcut: { mod: '/js/rigbatch.js', k: 'FXCUT', rig: true }, terrsh: { mod: '/js/vegmerge.js', k: 'TERRSH' }, meadow0: { mod: '/js/chunks.js', k: 'MEADOW0', set: 'meadow0Set' }, facemerge: { mod: '/js/fxrun.js', k: 'FACEMERGE', optin: true } }; // (towns2: the talk dots as one mesh a pool, the dummy and cut-outs and quiver fletchings through the rig batch, the ground chunks joined, empty meadow kinds hidden; the faces' patches held as the effects are, off unless asked: LEVERS=facemerge)
    const levers = (process.env.LEVERS || Object.keys(LV).filter((k) => !LV[k].optin).join(',')).split(',').filter((k) => LV[k]);
    const SCENES = [{ id: 'warrior', vil: 'warrior' }, { id: 'archer', vil: 'archer' }, { id: 'rogue', vil: 'rogue' }, { id: 'rogue_night', vil: 'rogue', hour: 23 }, { id: 'mage', vil: 'mage' }, { id: 'city', city: true }];
    const pick = process.env.SCENES ? SCENES.filter((s) => process.env.SCENES.split(',').includes(s.id)) : SCENES;
    const rows = [];
    for (const city of [false, true]) {
      const list = pick.filter((s) => !!s.city === city); if (!list.length) continue;
      const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: city ? 20 : 155, w: 640, h: 360, q: `&gfx=high&god=1&opt145=0&place=${city ? 'athenai' : 'elaia'}&hour=${city ? 16 : 15}`, label: 'towns' });
      for (const sc of list) for (const lv of levers) {
        const r = await page.evaluate(async ({ sc, L }) => {
          const g = __g, MOD = await import(L.mod), F = MOD[L.k], setF = (on) => { F.on = on; if (L.set) MOD[L.set](on, g.scene); };
          const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
          if (g.spawner) g.spawner.update = () => {}; document.querySelector('#mounthelp [data-a=go]')?.click();
          g.paused = false;
          if (sc.vil) { const v = g.masterVils?.[sc.vil]; if (!v) return { err: 'no village ' + sc.vil }; await g.teleport(v.hall.x + 3, v.hall.z + 3); }
          else { const { PLACES } = await import('/js/terrain.js'), P = PLACES.athenai; await g.teleport(P.x + 4, P.z + 4); }
          const sky = g.world.sky; if (sky) { if (sc.hour != null) { sky.hour = sc.hour; sky.frozen = true; } else sky.frozen = false; }
          const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now;
          const read = () => {
            let sh = 0, inS = false; const SMp = ren.shadowMap, smr = SMp.render, info = ren.info; SMp.render = function () { inS = true; try { return smr.apply(this, arguments); } finally { inS = false; } };
            const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function () { if (inS) sh++; return rbd.apply(this, arguments); };
            performance.now = () => 123456.5; Date.now = () => 1.7e12; let n = 0;
            try { SMp.needsUpdate = true; R.render(g.scene); sh = 0; info.autoReset = false; info.reset(); SMp.needsUpdate = true; R.render(g.scene); n = info.render.calls; }
            finally { performance.now = pn; Date.now = dn; ren.renderBufferDirect = rbd; SMp.render = smr; info.autoReset = true; }
            const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, sh, n, w, h };
          };
          const cmp = (a, b, skip = null) => {
            const w = a.w, h = a.h, m = new Uint8Array(w * h); let n = 0, mx = 0;
            for (let i = 0, p = 0; p < w * h; p++, i += 4) { if (skip && skip[p]) continue; const d = Math.max(Math.abs(a.px[i] - b.px[i]), Math.abs(a.px[i + 1] - b.px[i + 1]), Math.abs(a.px[i + 2] - b.px[i + 2])); if (d) { m[p] = 1; n++; if (d > mx) mx = d; } }
            let big = 0; const st = []; // (the largest patch of differing pixels touching side by side)
            for (let p = 0; p < w * h; p++) if (m[p] === 1) { let k = 0; m[p] = 2; st.push(p); while (st.length) { const q = st.pop(); k++; const x = q % w; for (const t of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (t >= 0 && t < w * h && m[t] === 1) { m[t] = 2; st.push(t); } } if (k > big) big = k; }
            return { n, share: n / (w * h), mx, big };
          };
          const out = { id: sc.id };
          for (const pass of [1, 2]) {
            setF(true); g.paused = false; await fr(pass === 1 ? 260 : 210); g.paused = true; await fr(4); // (the shadow merges wait 90 shadow frames, the pools 90 more)
            // (a rig lever: every rig merged again with the switch as it now stands, the world held still, before reading)
            const RB = L.rig ? await import('/js/rigbatch.js') : null, redo = async () => { if (L.crowd) { const C = g.poiCrowds; for (const T of C?.live || []) C.place(T, 0, C.t); return; } if (!RB) return; RB.setRigAtlas(true); await fr(30); };
            // (the crowd lever (folk.js FOLKBATCH): each live town's crowd put again where it stands, no time passing, the switch read) // (merged again within a few frames; the pools take their joins over the next ones)
            // (a rig lever: the frames it waits let what animates by the clock alone move on (Athens: smoke, flags, water at the
            // top right, 90-320 pixels in 30 frames held still); so first the same waits with the switch as it is, twice: what
            // changed there (8 pixels round) is left out of the comparison and reported as its share)
            let skip = null, ctl = 0;
            if (RB || L.crowd) {
              if (L.crowd) await redo(); // (the crowd: its first put again settles what the last frame left half-done; the readings after it)
              const c0 = read(); await redo(); const c1 = read(); await redo(); const w = c0.w, h = c0.h, raw = new Uint8Array(w * h); skip = new Uint8Array(w * h);
              const c2 = read(); for (const [a, b] of [[c0, c1], [c1, c2]]) for (let p = 0, i = 0; p < w * h; p++, i += 4) if (a.px[i] !== b.px[i] || a.px[i + 1] !== b.px[i + 1] || a.px[i + 2] !== b.px[i + 2]) raw[p] = 1;
              for (let p = 0; p < w * h; p++) if (raw[p]) { const x = p % w, y = (p / w) | 0; for (let yy = Math.max(0, y - 8); yy <= Math.min(h - 1, y + 8); yy++) for (let xx = Math.max(0, x - 8); xx <= Math.min(w - 1, x + 8); xx++) skip[yy * w + xx] = 1; }
              for (let p = 0; p < w * h; p++) ctl += skip[p]; ctl /= w * h;
            }
            const A = read(); setF(false); await redo(); const B = read(); setF(true); await redo();
            out['p' + pass] = { on: A.n, off: B.n, shOn: A.sh, shOff: B.sh, ...cmp(A, B, skip), ctl: +ctl.toFixed(4) };
            // (a rig lever: also on again, merged anew; a pixel that differs between the two on readings is not the switch's)
            if (RB || L.crowd) { const A2 = read(), c2 = cmp(A2, B, skip); out['p' + pass].back = cmp(A, A2, skip).n; if (c2.n < out['p' + pass].n) Object.assign(out['p' + pass], c2, { vsA2: true }); } if (RB) { out['p' + pass].pages = RB.RBPAGE.pages; out['p' + pass].uploads = RB.RBPAGE.uploads; out['p' + pass].pd = JSON.stringify(RB.rbPageDebug()); }
          }
          g.paused = false; if (sky) sky.frozen = false; if (L.optin) setF(false); // (a lever that is off unless asked is left off)
          return out;
        }, { sc, L: LV[lv] });
        r.lever = lv; rows.push(r);
        console.log(`   ${lv} ${sc.id}: ` + (r.err || [1, 2].map((p) => { const x = r['p' + p]; return `draws ${x.off}->${x.on} (shadow ${x.shOff}->${x.shOn}) px ${x.n} (${(x.share * 100).toFixed(4)}%) max ${x.mx} patch ${x.big}` + (x.pd ? ` back ${x.back} left out ${(x.ctl * 100).toFixed(2)}% pages ${x.pd}` : x.back != null ? ` back ${x.back} left out ${(x.ctl * 100).toFixed(2)}%` : ''); }).join(' | ')));
      }
      ok('inc 5 towns: no page errors' + (city ? ' (Athens)' : ' (the towns)'), errors.length === 0, errors.slice(0, 2));
      await ctx.close();
    }
    for (const lv of levers) {
      const R = rows.filter((r) => r.lever === lv), bad = R.filter((r) => r.err || [r.p1, r.p2].some((x) => x.share >= .001 || x.mx > 2 || x.big > 4 || (x.ctl || 0) > .03));
      ok(`inc 5 ${lv}: the picture in every town and Athens, twice (< 0.1% of pixels, each within 2/255, no patch over 4 pixels)`, R.length && !bad.length, bad.map((r) => ({ id: r.id, err: r.err, p1: r.p1, p2: r.p2 })));
      ok(`inc 5 ${lv}: no more draws anywhere`, R.every((r) => !r.err && r.p1.on <= r.p1.off && r.p2.on <= r.p2.off), R.map((r) => [r.id, r.p1?.off, r.p1?.on]));
    }
    ok('inc 5 rbpage: the townsfolk pooled across their textures: fewer pool draws in the warrior town', !levers.includes('rbpage') || !pick.some((x) => x.id === 'warrior') || rows.some((r) => r.lever === 'rbpage' && r.id === 'warrior' && r.p1.off - r.p1.on >= 10 && r.p2.off - r.p2.on >= 10), rows.filter((r) => r.lever === 'rbpage').map((r) => [r.id, r.p1?.off, r.p1?.on, r.p1?.pages, r.p1?.back]));
    ok('inc 5 multishadow: the warrior town\'s statue (material arrays: a shadow draw per group) merged, fewer shadow draws', !levers.includes('multishadow') || !pick.some((x) => x.id === 'warrior') || rows.some((r) => r.lever === 'multishadow' && r.id === 'warrior' && r.p1.shOff - r.p1.shOn >= 10 && r.p2.shOff - r.p2.shOn >= 10), rows.filter((r) => r.id === 'warrior').map((r) => [r.p1?.shOff, r.p1?.shOn]));
  }

  // ---- js/fxrun.js (skills agents' report 16.11): voxel kit pieces with an ink outline (skillkit.js voxel(): the ink is the
  // same geometry, no vertex colours, drawn first) came out black when several were on screen: the atlas held one copy of a
  // geometry's vertices whichever draw wrote it first. Now the coloured and the uncoloured copies are kept apart.
  if (PART === 'all' || PART === 'fxrun' || PART === 'voxel') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 480, h: 270, q: '&gfx=high&god=1', label: 'voxel' });
    const r = await page.evaluate(async () => {
      const g = __g, FR = await import('/js/fxrun.js'), SK = await import('/js/skillkit.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      if (g.spawner) g.spawner.update = () => {};
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now, P = g.player.pos, cam = R.camera.position;
      const fx = P.x - cam.x, fz = P.z - cam.z, fl = Math.hypot(fx, fz) || 1, dx = fx / fl, dz = fz / fl;
      const rows = ['.rr.', 'rggr', 'rbbr', '.yy.'], pal = { r: '#e03a3a', g: '#3ae05a', b: '#3a6ae0', y: '#f0d040' }, pcs = [];
      for (let i = 0; i < 4; i++) { const v = SK.voxel(rows, pal, { px: .25 }); v.position.set(P.x + dx * 3 - dz * (i - 1.5) * 1.4, (g.world.ground?.(P.x, P.z) ?? 0) + 1.6, P.z + dz * 3 + dx * (i - 1.5) * 1.4); v.lookAt(cam.x, v.position.y, cam.z); g.scene.add(v); pcs.push(v); }
      await fr(20); g.paused = true; await fr(4);
      const read = () => {
        performance.now = () => 123456.5; Date.now = () => 1.7e12;
        try { R.render(g.scene); R.render(g.scene); R.render(g.scene); } finally { performance.now = pn; Date.now = dn; }
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
      };
      const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      FR.FXRUN.on = false; const B = read(); FR.FXRUN.on = true; const a0 = FR.FXRUN.atlasWrites; const A = read(); const A2 = read();
      const held = FR.fxrunStats?.() || null;
      for (const v of pcs) v.removeFromParent(); g.paused = false;
      return { diff: cmp(A, B), diff2: cmp(A2, B), writes: FR.FXRUN.atlasWrites - a0, held, px: A.length / 4 };
    });
    ok('fxrun: voxel pieces with ink outlines, several on screen: the same frame as with fxrun off (not black)', r.diff === 0 && r.diff2 === 0, r);
    ok('fxrun voxel: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }

  // ---- increment 3 (ii) (js/fxrun.js, a run of up to 8 textures): the monsters' HP plates (entities.js, each its own canvas)
  // next to each other in the draw order drawn as one, the same pixels
  if (PART === 'all' || PART === 'plates') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, w: 480, h: 270, q: '&gfx=high&god=1', label: 'plates' });
    const r = await page.evaluate(async () => {
      const g = __g, FR = await import('/js/fxrun.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      if (g.spawner) g.spawner.update = () => {};
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now, P = g.player.pos, cam = R.camera.position;
      const fx = P.x - cam.x, fz = P.z - cam.z, fl = Math.hypot(fx, fz) || 1, dx = fx / fl, dz = fz / fl, mons = [];
      const lv = [3, 9, 20, 47, 88, 100, 120, 15, 60, 33, 7, 70];
      for (let i = 0; i < 12; i++) { const d = 5 + (i % 2) * 2.5, sd = (i - 5.5) * 1.1, e = g.spawnEnemy(i % 2 ? 'shade' : 'boneHoplite', P.x + dx * d - dz * sd, P.z + dz * d + dx * sd, { level: lv[i] }); if (e) { e.wild = true; e.maxHp *= 400; e.hp = e.maxHp * (.05 + i * .08); e.home0 = e.pos.clone(); mons.push(e); } }
      let hold = true; const pin = () => { for (const e of mons) e.pos.copy(e.home0); if (hold) requestAnimationFrame(pin); }; pin();
      await fr(40); g.paused = true; await fr(4); hold = false;
      const read = () => {
        performance.now = () => 123456.5; Date.now = () => 1.7e12; let n = 0; const info = ren.info;
        try { R.render(g.scene); info.autoReset = false; info.reset(); R.render(g.scene); n = info.render.calls; } finally { performance.now = pn; Date.now = dn; info.autoReset = true; }
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, n };
      };
      const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      // the main view's transparent draws in order: P a plate (its own map), else name:renderOrder
      const bars = new Set(mons.map((e) => e.bar)), seq = []; { const rbd = ren.renderBufferDirect; ren.renderBufferDirect = function (cm, sc, geo, mat, obj) { if (cm === R.camera && mat.transparent) seq.push(bars.has(obj) ? 'P' : (obj.name || obj.type) + ':' + obj.renderOrder + (FR.fxKey(obj, mat, geo, null) ? '' : '!')); return rbd.apply(this, arguments); }; try { R.render(g.scene); R.render(g.scene); } finally { ren.renderBufferDirect = rbd; } }
      const maps = new Set(mons.map((e) => e.bar.material.map)).size, shown = mons.filter((e) => e.bar.visible).length;
      FR.FXRUN.on = true; const A = read(); FR.FXRUN.on = false; const B = read(); FR.FXRUN.on = true; const A2 = read();
      return { monsters: mons.length, maps, shown, on: A.n, off: B.n, diff: cmp(A.px, B.px), back: cmp(A.px, A2.px), px: A.px.length / 4, seq: seq.slice(seq.length / 2).join(' ') };
    });
    const groups = (r.seq.match(/(?:^|\s)P(?:\s+P)*/g) || []).map((m) => m.trim().split(/\s+/).length); // (plates next to each other; what else sorts between them by depth comes between)
    const want = groups.reduce((t, n) => t + n - Math.ceil(n / 8), 0); // (up to 8 textures a run)
    ok('inc 3 (ii) plates: twelve monsters\' plates shown, each its own texture', r.monsters === 12 && r.shown === 12 && r.maps === 12, { monsters: r.monsters, shown: r.shown, maps: r.maps });
    ok('inc 3 (ii) plates: the plates next to each other in the draw order drawn together (eight textures a draw)', want >= 6 && r.off - r.on >= want, { on: r.on, off: r.off, groups, want, seq: r.seq });
    ok('inc 3 (ii) plates: the same frame pixel for pixel', r.diff === 0 && r.back === 0, { diff: r.diff, back: r.back, px: r.px });
    ok('inc 3 (ii) plates: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }

  // ---- perfmd166 (coordinator 17.11, js/fxrun.js FXBLEND): an ultimate's hit sparks (hitfx.js) on a crowd, plain sparks and
  // additive flashes interleaved back to front, drawn in runs under one blend (colour premultiplied in the shader)
  if (PART === 'all' || PART === 'fxrun' || PART === 'fxblend') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, w: 480, h: 270, q: '&gfx=high&god=1', label: 'fxblend' });
    const r = await page.evaluate(async () => {
      const g = __g, FR = await import('/js/fxrun.js'), T = await import('/js/three.module.min.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      if (g.spawner) g.spawner.update = () => {};
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      await fr(30); g.paused = true; await fr(3);
      const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now, P = g.player.pos, cam = R.camera.position;
      const fx = P.x - cam.x, fz = P.z - cam.z, fl = Math.hypot(fx, fz) || 1, dx = fx / fl, dz = fz / fl, at = (d, s, y = 1) => new T.Vector3(P.x + dx * d - dz * s, (P.y || 0) + y, P.z + dz * d + dx * s);
      const out = {}, mr = Math.random;
      for (const [name, N, spread, dt] of [['crowd', 8, 1.3, .03], ['tight', 8, .25, .03], ['early', 6, .6, .008], ['late', 6, .6, .07]]) {
        g.hitFx.clear(); Math.random = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7); // (the same sparks each time)
        for (let i = 0; i < N; i++) g.hitFx.burst(at(2.5 + (i % 3) * .8, (i - (N - 1) / 2) * spread, .8 + (i % 2) * .5), new T.Vector3(-dx, 0, -dz), { big: i % 3 === 0 });
        g.hitFx.update(dt);
        const read = () => {
          const info = ren.info; performance.now = () => 123456.5; Date.now = () => 1.7e12; let n = 0;
          try { R.render(g.scene); info.autoReset = false; info.reset(); R.render(g.scene); n = info.render.calls; } finally { performance.now = pn; Date.now = dn; info.autoReset = true; }
          const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, n };
        };
        const cmp = (a, b) => { let n = 0, mx = 0, al = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) n++; mx = Math.max(mx, d); if (a[i + 3] !== b[i + 3]) al++; } return { n, mx, al }; };
        FR.FXRUN.on = false; const Z = read(); FR.FXRUN.on = true; FR.FXBLEND.on = false; const B = read(); FR.FXBLEND.on = true; const A = read(); const A2 = read();
        let vis = 0; g.scene.traverseVisible((o) => { if (o.userData.hitfx) vis++; });
        out[name] = { parts: vis, runOff: Z.n, blendOff: B.n, blendOn: A.n, vsOff: cmp(A.px, B.px), vsNoRun: cmp(A.px, Z.px), back: cmp(A.px, A2.px), px: A.px.length / 4 };
      }
      Math.random = mr; g.hitFx.clear(); g.paused = false; return out;
    });
    for (const k of ['crowd', 'tight', 'early', 'late']) ok(`fxblend ${k}: the same frame pixel for pixel, alpha too (as FXBLEND off, and as fxrun off)`, r[k].vsOff.n === 0 && r[k].vsOff.al === 0 && r[k].vsNoRun.n === 0 && r[k].back.n === 0, r[k]);
    ok('fxblend: the sparks of a crowd in fewer draws', r.crowd.blendOn < r.crowd.blendOff && r.tight.blendOn < r.tight.blendOff, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [v.parts, v.blendOff, v.blendOn]])));
    ok('fxblend: no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  // ---- increment 3 (ii) (js/fxrun.js FXRUN): consecutive effect draws (hit sparks and rings, telegraphs, skill effects)
  // drawn as one in the main view: fewer draws, the same frame pixel for pixel
  if (PART === 'all' || PART === 'fxrun') {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, w: 480, h: 270, q: '&gfx=high&god=1', label: 'fxrun' });
    const r = await page.evaluate(async () => {
      const g = __g, FR = await import('/js/fxrun.js'), T = await import('/js/three.module.min.js'); document.querySelector('#mounthelp [data-a=go]')?.click();
      if (g.spawner) g.spawner.update = () => {};
      const fr = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
      await fr(30);
      const R = g.R, ren = R.renderer, gl = ren.getContext(), pn = performance.now, dn = Date.now, P = g.player.pos, cam = R.camera.position;
      const fx = P.x - cam.x, fz = P.z - cam.z, fl = Math.hypot(fx, fz) || 1, dx = fx / fl, dz = fz / fl, at = (d, s) => new T.Vector3(P.x + dx * d - dz * s, (P.y || 0) + 1, P.z + dz * d + dx * s);
      // hit sparks and rings, overlapping, light and heavy; telegraphs of every shape; the hero's skills
      for (let i = 0; i < 12; i++) g.cfx.impact(at(2 + (i % 4) * .7, (i % 3 - 1) * .8), i % 2 ? ['#ffffff', '#ff4a4a'] : ['#fff6c0', '#ffd04a'], i % 3 === 0);
      for (let i = 0; i < 3; i++) { g.proj.lane(P.x + dx * 3, P.z + dz * 3, Math.atan2(dx, dz) + (i - 1) * .5, 6, .8); g.proj.circle(P.x + dx * (4 + i) - dz * (i - 1) * 2, P.z + dz * (4 + i) + dx * (i - 1) * 2, 1.2 + i * .3); }
      g.proj.cone(P.x, P.z, Math.atan2(dx, dz), 5, .5);
      // Hera's Blessing (skillbook.js): the peacock's tail, the crown, rings and a beam through SkillFx
      const SB = await import('/js/skillbook.js'); let casts = null;
      try { const f = SB.BOOK_CAST.hera(g, g.player, { dur: .5, time: 6, boost: .8, ward: .5 }); for (let i = 0; i < 3; i++) { f(.016, .6); await fr(2); } casts = 'hera'; } catch (e) { casts = String(e); }
      await fr(6);
      g.paused = true; await fr(3);
      // (sparks live ~0.15 s: made with the world held, and brought on by hand to mid-life)
      for (let i = 0; i < 12; i++) g.cfx.impact(at(1.5 + (i % 4) * .6, (i % 3 - 1) * .7), i % 2 ? ['#ffffff', '#ff4a4a'] : ['#fff6c0', '#ffd04a'], true);
      g.cfx.update(.05, R.camera);
      const read = () => {
        let n = 0; const info = ren.info;
        performance.now = () => 123456.5; Date.now = () => 1.7e12; let s0 = null;
        try { R.render(g.scene); s0 = { ...FR.FXRUN }; info.autoReset = false; info.reset(); R.render(g.scene); n = info.render.calls; } finally { performance.now = pn; Date.now = dn; info.autoReset = true; }
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return { px, n, runs: FR.FXRUN.runs - s0.runs, saved: FR.FXRUN.saved - s0.saved, late: FR.FXRUN.late - s0.late, sprites: FR.FXRUN.heldS - s0.heldS, pxh: FR.FXRUN.heldPx - s0.heldPx }; // (the second frame: what the first wrote is on the GPU)
      };
      const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      FR.FXRUN.on = true; const A = read(); FR.FXRUN.on = false; const B = read(); FR.FXRUN.on = true; const A2 = read();
      const up0 = FR.FXRUN.atlasUploads; for (let i = 0; i < 5; i++) R.render(g.scene); const steadyUploads = FR.FXRUN.atlasUploads - up0; // (nothing new: no texture written mid-frame)
      // fresh sparks and a new telegraph every frame: the atlas goes up only between frames (r.initTexture before the drawing)
      const w0 = FR.FXRUN.atlasWrites; let midUp = 0; { const gl2 = gl, o = gl2.texSubImage2D, rr = ren.render; let inFrame = false;
        ren.render = function () { inFrame = true; try { return rr.apply(this, arguments); } finally { inFrame = false; } };
        gl2.texSubImage2D = function () { if (inFrame && arguments[7] === gl2.FLOAT && arguments[4] === 1024) midUp++; return o.apply(this, arguments); }; // (an atlas row: 1,024 texels wide)
        try { for (let i = 0; i < 8; i++) { g.cfx.impact(at(2, (i % 3 - 1) * .6), ['#ffffff', '#ff4a4a'], true); g.proj.circle(P.x + dx * 4, P.z + dz * 4, 1 + i * .1); g.cfx.update(.01, R.camera); R.render(g.scene); } }
        finally { gl2.texSubImage2D = o; ren.render = rr; } }
      const freshWrites = FR.FXRUN.atlasWrites - w0;
      return { freshWrites, midUp, steadyUploads, casts, on: A.n, off: B.n, runs: A.runs, saved: A.saved, sprites: A.sprites, pxfx: A.pxh, late: A.late + A2.late, offRuns: B.runs, diff: cmp(A.px, B.px), back: cmp(A.px, A2.px), px: A.px.length / 4, stats: FR.fxrunStats() };
    });
    ok('inc 3 (ii): effects held and drawn together (runs made, nothing left to the end of the frame)', r.runs >= 2 && r.saved >= 10 && r.late === 0 && r.offRuns === 0, r);
    ok('inc 3 (ii): among them hit sparks (sprites) and stepped skill effects (pxfx.js)', r.sprites >= 6 && r.pxfx >= 6 && r.casts === 'hera', { sprites: r.sprites, pxfx: r.pxfx, casts: r.casts });
    ok('inc 3 (ii): the frame\'s draws fewer by what the runs saved', r.off - r.on === r.saved, { on: r.on, off: r.off, saved: r.saved });
    ok('inc 3 (ii): the same frame pixel for pixel', r.diff === 0, { diff: r.diff, px: r.px });
    ok('inc 3 (ii): frames of the same effects write nothing to the GPU mid-frame (the atlas holds their vertices)', r.steadyUploads === 0, { steadyUploads: r.steadyUploads });
    ok('inc 3 (ii): and back: the same pixels', r.back === 0, { back: r.back });
    ok('inc 3 (ii): new effects every frame: their vertices go to the GPU between frames, never while the frame is drawn', r.midUp === 0, { midUp: r.midUp, freshWrites: r.freshWrites, stats: r.stats });
    ok('inc 3 (ii): no page errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\nperf166: ${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
void sleep;
