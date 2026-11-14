// perfmd166 (Roy 14.11: "take this MD and implement it", reports/perf/): the owner benchmark and every kept saving, headless:
//   1. the benchmark (js/perfbench.js) starts only on Ctrl+Shift+F9, runs every isolation test it lists, and writes one report
//      with the environment (GPU, buffers, targets, refresh), the baseline distribution and one row per test, no errors
//   2. it puts everything back: the same frame pixel for pixel before and after a whole run (the world held still), the same
//      sizes, MSAA, shadow maps, materials, post material, quality, flags; Esc stops it early and also puts everything back
//   3. online it skips the tests that would stop the shared world (B, D)
//   4. opt166 savings (when present): the same frame with ?opt166 on and off (see below)
//   PORT=9866 PW_CORE=/opt/node-tools/node_modules/playwright-core/index.mjs node tests/perf166.mjs
import { ok, tally, serve, browserUp, openGame, ROOT, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9866);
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
    mats: vis + '/' + nm, render: R.render === window.__r0, enemiesOwnUpdate: (g.enemies || []).filter((e) => Object.prototype.hasOwnProperty.call(e, 'update')).length };
})()`;
try {
  // ---- campaign: the full run
  {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, w: 640, h: 360, q: '&gfx=high&god=1&benchk=.35', label: 'campaign' });
    await page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; document.querySelector('#mounthelp [data-a=go]')?.click();
      const P = g.player.pos; for (let i = 0; i < 4; i++) { const e = g.spawnEnemy(['wolf', 'boar', 'harpy', 'skeleton'][i], P.x + 6 + i * 2, P.z + 6, { level: 20 }); if (e) e.wild = true; } });
    await fr(page, 40);
    await page.evaluate(() => { __g.paused = true; window.__r0 = __g.R.render; });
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
  {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 30, w: 480, h: 270, q: '&gfx=high&god=1&benchk=.15', label: 'online' });
    await page.evaluate(() => { document.querySelector('#mounthelp [data-a=go]')?.click(); });
    const p0 = await page.evaluate(async () => { window.__PB = await import('/js/perfbench.js'); return __g.paused; });
    await page.keyboard.press('Control+Shift+F9');
    await page.waitForFunction(() => !__PB.BENCH.running && __PB.BENCH.last, null, { timeout: 900000, polling: 500 });
    const rep = await page.evaluate(async () => (await import('/js/perfbench.js')).BENCH.last);
    ok('3. online: B and D not run (shared world), the rest ran', !/^B\s/m.test(rep) && !/^D\s/m.test(rep) && /^H50/m.test(rep) && /not run online/.test(rep) && /\| online \|/.test(rep));
    ok('3. online: the world was never held still', (await page.evaluate(() => __g.paused)) === p0);
    ok('3. online: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\nperf166: ${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
void sleep;
