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
    for (const id of ['H75', 'H50', 'E ', 'N ', 'F1', 'F2', 'G ', 'C ', 'L ', 'I ', 'B ', 'D ', 'K ']) ok(`1. test ${id.trim()} ran`, new RegExp('^' + id.replace(' ', '\\s'), 'm').test(rep));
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
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\nperf166: ${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
void sleep;
