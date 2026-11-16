// vsync169 (Roy 14.11: "let's disconnect the V-SYNC from the LAUNCHER, so there is no connection between them"): the frame
// rate is the game's alone (js/vsync.js, js/fpsopts.js, main.js loop), in headless Chromium:
//   A. the limiter's arithmetic (prefs.js frameDue) against a simulated fast requestAnimationFrame (Chromium without V-Sync:
//      a callback every 0.3-1.5 ms) and against the timer pacing (vsync.js nextFrame: wake at the due time, late 0-0.4 ms,
//      frame work 1-3.5 ms): 60 / 120 / 144 / 240 within 1%
//   B. Chromium started as launcher 1.7.7 starts it (--disable-gpu-vsync --disable-frame-rate-limit): the real pacing
//      (vsync.js nextFrame + frameDue, a small canvas drawn each frame) gives the limit within 7% at 60 / 120 / 144 / 240,
//      with at most ~2 callbacks per drawn frame (no busy wait); requestAnimationFrame alone is shown for comparison
//   C. launcher 1.7.7 (its soShell stood in: fpsCtl, displayHz 160, the same Chromium switches), home Settings > Display:
//      the V-Sync button in its place, "V-Sync: On" for a player who never chose (gpu.json default), the cap is the
//      screen's 160; a click: "Unlimited (no V-Sync)" at once (no launcher call, the FPS note follows, the loop draws
//      faster than the 20 Hz screen), the limit of her own still applies, kept after a reload; an old "Unlimited"
//      (vsyncWas false) is the default; 59 Hz reads as 59.94; the F3 line says "vsync game 160 Hz"
//   D. launcher 1.7.6 (no fpsCtl): the button asks the launcher and says "Applies after restarting the game" (as before);
//      the game adds no cap
//   E. a browser: no V-Sync button, the browser note, no cap of the game's own, requestAnimationFrame pacing
//   PORT=12869 node tests/vsync169.mjs     VSHOT=<file> one screenshot of Settings > Display in C (default: none)
import { ROOT, serve, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12869);
const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const NOVSYNC = ['--disable-gpu-vsync', '--disable-frame-rate-limit']; // (launcher 1.7.7's switches, launcher/app/main.js)
const srv = await serve(ROOT, PORT);
const shellInit = (o) => `window.__vs = []; window.soShell = { launcher: true, lang: 'en', mode: 'campaign', version: 'test', session: null, storeSession: () => {},
  setFullScreen: async () => {}, isFullScreen: async () => false, onFullScreen: () => {}, displayHz: async () => window.__hz, vsync: ${o.vsync}, setVsync: async (v) => { window.__vs.push(v); return ${o.setRet}; }${o.fpsCtl ? `, fpsCtl: Object.freeze(${o.fpsCtl})` : ''} }; window.__hz = ${o.hz};`;
async function home(browser, init, { clear = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?lang=en&still=1&hour=11`, { timeout: 300000 });
  await page.waitForSelector('[data-a=settings]', { timeout: 300000 });
  if (clear) await page.evaluate(() => localStorage.removeItem('so_prefs'));
  return { ctx, page, errors };
}
const openDisplay = async (page) => {
  await page.click('[data-a=settings]'); await page.waitForFunction(() => !!document.querySelector('#pause .ptab'), null, { timeout: 30000 });
  await page.evaluate(() => document.querySelector('#pause .ptab[data-tab="display"]').click()); await sleep(300);
};
const ui = (page) => page.evaluate(() => {
  const b = document.querySelector('#pause [data-a=vsync]'), n = document.querySelector('#pause [data-a=vsyncnote]'), f = document.querySelector('#pause [data-a=fpsnote]');
  return { btn: b ? b.textContent : null, prev: b?.previousElementSibling?.className || '', note: n && !n.hidden ? n.textContent : '', fps: f && !f.hidden ? f.textContent : '', sent: window.__vs?.slice() || [] };
});
const vs = (page, now = 0) => page.evaluate(async (now) => { const m = await import('/js/vsync.js'); return { mode: m.vsyncMode(), chrome: m.chromiumVsync(), game: m.gameVsync(), cap0: m.frameCap(0, performance.now() + now), cap90: m.frameCap(90), cap200: m.frameCap(200), word: m.vsyncWord(), stored: JSON.parse(localStorage.getItem('so_prefs') || '{}').vsync }; }, now);
// the loop's median frame interval over `ms` (it calls BENCH.begin once a drawn frame while BENCH.sec is set: perfbench.js; put
// back after). The median: on this shared machine the home screen stalls for seconds now and then, in every mode
const drawn = (page, ms) => page.evaluate(async (ms) => { const { BENCH } = await import('/js/perfbench.js'); const b0 = BENCH.begin, m0 = BENCH.mark, T = []; BENCH.begin = () => { T.push(performance.now()); }; BENCH.mark = () => {}; BENCH.sec = {}; await new Promise((r) => setTimeout(r, ms)); BENCH.sec = null; BENCH.begin = b0; BENCH.mark = m0; const d = T.slice(1).map((t, i) => t - T[i]).sort((a, b) => a - b); return d.length ? +d[d.length >> 1].toFixed(1) : 1e9; }, ms);

// ---------------------------------------------------------------- A + B: the limiter
{
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: [...GL, ...NOVSYNC] });
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/js/prefs.js`, { waitUntil: 'domcontentloaded' }); // (a page of the game's origin, nothing booted)
  const A = await page.evaluate(async () => {
    const { frameDue } = await import('/js/prefs.js');
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const fast = (cap) => { const st = { last: 0 }; let t = 0, n = 0; while (t < 20000) { t += .3 + rnd() * 1.2; if (frameDue(st, t, cap)) { n++; t += 1 + rnd() * 2.5; } } return n / 20; };
    const timer = (cap) => { const st = { last: 0 }, iv = 1000 / cap; let t = 0, n = 0; while (t < 20000) { if (frameDue(st, t, cap)) { n++; const start = t; t += 1 + rnd() * 2.5; const w = st.last + iv - 1 - start; t = Math.max(t, start + (w > 0 ? Math.ceil(w) : 0)) + rnd() * .4; } else { const w = st.last + iv - 1 - t; t += (w > 0 ? Math.ceil(w) : 0) + rnd() * .4; } } return n / 20; };
    return Object.fromEntries([60, 120, 144, 240].map((c) => [c, { fast: fast(c), timer: timer(c) }]));
  });
  for (const c of [60, 120, 144, 240]) {
    ok(`A. cap ${c} against a simulated fast rAF: ${A[c].fast.toFixed(1)} FPS`, Math.abs(A[c].fast - c) <= c * .01, A[c]);
    ok(`A. cap ${c} paced by the timer (late 0-0.4 ms, work 1-3.5 ms): ${A[c].timer.toFixed(1)} FPS`, Math.abs(A[c].timer - c) <= c * .01, A[c]);
  }
  await page.evaluate(async () => { document.body.innerHTML = '<canvas id=c width=64 height=64></canvas>'; window.__V = await import('/js/vsync.js'); window.__due = (await import('/js/prefs.js')).frameDue; });
  for (const cap of [60, 120, 144, 240]) {
    const r = await page.evaluate(async (cap) => {
      window.soShell = { fpsCtl: { v: 1, vsyncWas: true }, setVsync: async () => ({}), vsync: { on: false, want: false } }; // (game mode: Chromium unthrottled)
      const gl = document.getElementById('c').getContext('webgl2'), run = (paced) => new Promise((res) => {
        const st = { last: 0 }, iv = []; let n = 0, cb = 0, prev = 0; const t0 = performance.now();
        const loop = () => { const now = performance.now(); if (now - t0 >= 3000) { iv.sort((a, b) => a - b); return res({ fps: n / 3, perFrame: cb / Math.max(1, n), medIv: iv[iv.length >> 1], medFps: 1000 / iv[iv.length >> 1] }); } cb++;
          const due = __due(st, now, cap); if (paced) __V.nextFrame(loop, st, cap, now); else requestAnimationFrame(loop); if (!due) return;
          if (prev) iv.push(now - prev); prev = now; gl.clearColor(Math.random(), 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); n++; };
        loop();
      });
      return { paced: await run(true), rafOnly: await run(false) };
    }, cap);
    // (the median frame interval: this machine is shared and the OS stalls a process for 25-50 ms now and then, which no
    // pacing can make up; the mean is printed beside it)
    ok(`B. Chromium without V-Sync, cap ${cap}: median frame ${r.paced.medIv.toFixed(2)} ms = ${r.paced.medFps.toFixed(1)} FPS paced, mean ${r.paced.fps.toFixed(1)} (requestAnimationFrame alone: ${r.rafOnly.fps.toFixed(1)})`, Math.abs(r.paced.medFps - cap) <= cap * .07 && (cap < 100 || r.paced.fps > r.rafOnly.fps * 1.3), r); // (at 60 the mean of both is this machine's stalls)
    ok(`B. cap ${cap}: ${r.paced.perFrame.toFixed(2)} callbacks per drawn frame (no busy wait)`, r.paced.perFrame <= 2.2, r.paced);
  }
  // ---------------------------------------------------------------- C: launcher 1.7.7
  {
    const init = shellInit({ vsync: '{ on: false, want: false }', setRet: '{ on: false, want: false }', fpsCtl: '{ v: 1, vsyncWas: true }', hz: 160 });
    const { ctx: c1, page: p, errors } = await home(browser, init);
    await p.evaluate(async () => { (await import('/js/vsync.js')).screenRate(1e12); }); await sleep(200);
    let V = await vs(p);
    ok('C. 1.7.7: game mode, Chromium unsynced, the game\'s V-Sync OFF by default (Roy 15.11), also when the old launcher had it on: no cap', V.mode === 'game' && !V.chrome && !V.game && V.cap0 === 0 && V.cap90 === 90 && V.stored == null, V);
    await p.evaluate(async () => { (await import('/js/prefs.js')).setPref('vsync', true); }); V = await vs(p); // (the player turns it on)
    ok('C. turned on: cap = the screen\'s 160', V.game && V.cap0 === 160 && V.cap90 === 90 && V.cap200 === 160 && V.stored === true, V);
    ok('C. the F3 / benchmark word: "game 160 Hz"', V.word === 'game 160 Hz', V.word);
    await openDisplay(p);
    let U = await ui(p);
    ok('C. Settings > Display: "V-Sync: On" right after the FPS box, no note under it; the FPS note says V-Sync holds it to 160 Hz', U.btn === 'V-Sync: On' && /fpsbox/.test(U.prev) && !U.note && /V-Sync is on: at most your screen's refresh rate \(160 Hz\)/.test(U.fps), U);
    if (process.env.VSHOT) await p.locator('#ppane-display').screenshot({ path: process.env.VSHOT });
    await p.evaluate(() => { window.__hz = 20; }); await p.evaluate(async () => { (await import('/js/vsync.js')).screenRate(2e12); }); // (a later time: asked again) await sleep(300);
    const f20 = await drawn(p, 4000);
    await p.click('#pause [data-a=vsync]'); await sleep(100);
    U = await ui(p); V = await vs(p);
    ok('C. a click: "Unlimited (no V-Sync)" with the tearing note, the FPS note "this limit is the only cap", nothing asked of the launcher', U.btn === 'Unlimited (no V-Sync)' && /tear/.test(U.note) && /V-Sync is off: this limit is the only cap/.test(U.fps) && U.sent.length === 0, U);
    ok('C. ... at once: no cap, kept in so_prefs', !V.game && V.cap0 === 0 && V.cap90 === 90 && V.stored === false, V);
    const fU = await drawn(p, 4000);
    ok(`C. the loop's median frame: ${f20} ms with V-Sync on a 20 Hz screen, ${fU} ms Unlimited (at once, no reload)`, f20 >= 47 && f20 <= 56 && fU < 40, { f20, fU });
    await p.evaluate(() => { const b = document.querySelector('#pause [data-a=fpscustom]'); b.click(); const n = document.querySelector('#pause [data-a=fpsnum]'); n.value = '30'; n.dispatchEvent(new Event('change')); });
    const f30 = await drawn(p, 4000), cap30 = await p.evaluate(async () => (await import('/js/prefs.js')).pref('fpsCap'));
    ok(`C. her own limit of 30 still applies with V-Sync off: median frame ${f30} ms`, f30 >= 31.5 && f30 <= 40 && cap30 === 30, { f30, cap30 });
    await p.evaluate(() => document.querySelector('#pause [data-a=fpsunl]').click());
    await p.click('#pause [data-a=vsync]'); await sleep(100); U = await ui(p);
    ok('C. a second click: back to "V-Sync: On", the note gone', U.btn === 'V-Sync: On' && !U.note && U.sent.length === 0, U);
    await p.click('#pause [data-a=vsync]'); await sleep(100);
    await p.reload(); await p.waitForSelector('[data-a=settings]', { timeout: 300000 });
    V = await vs(p);
    ok('C. after a reload the choice (Unlimited) is kept', V.mode === 'game' && !V.game && V.stored === false, V);
    await openDisplay(p); U = await ui(p);
    ok('C. ... and the button says so', U.btn === 'Unlimited (no V-Sync)', U);
    ok('C. no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
    await c1.close();
    const { ctx: c2, page: p2, errors: e2 } = await home(browser, shellInit({ vsync: '{ on: false, want: false }', setRet: '{ on: false, want: false }', fpsCtl: '{ v: 1, vsyncWas: false }', hz: 59 }));
    await p2.evaluate(async () => { (await import('/js/vsync.js')).screenRate(1e12); }); await sleep(200);
    V = await vs(p2);
    ok('C. a player who had "Unlimited" in the old launcher: off as well (nothing stored)', !V.game && V.cap0 === 0 && V.stored == null, V);
    const hz = await p2.evaluate(async () => { const m = await import('/js/prefs.js'); m.setPref('vsync', true); const v = await import('/js/vsync.js'); return v.frameCap(0); });
    ok(`C. a screen Windows reports as 59 Hz is paced at 59.94: ${hz}`, Math.abs(hz - 59.94) < .01, hz);
    ok('C. (vsyncWas false) no page errors', e2.length === 0, e2.slice(0, 2).join(' | ').slice(0, 300));
    await c2.close();
  }
  await browser.close();
}

// ---------------------------------------------------------------- D + E: an older launcher, a browser (Chromium's V-Sync on)
{
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: GL });
  const { ctx, page: p, errors } = await home(browser, shellInit({ vsync: '{ on: true, want: true }', setRet: '{ on: true, want: !!v }', hz: 144 }));
  let V = await vs(p);
  ok('D. 1.7.6: legacy mode, Chromium\'s V-Sync on, no cap of the game\'s own', V.mode === 'legacy' && V.chrome && !V.game && V.cap0 === 0 && V.cap200 === 200 && V.word === 'on', V);
  await openDisplay(p);
  let U = await ui(p);
  ok('D. "V-Sync: On" after the FPS box', U.btn === 'V-Sync: On' && /fpsbox/.test(U.prev), U);
  await p.click('#pause [data-a=vsync]'); await sleep(200); U = await ui(p);
  ok('D. a click asks the launcher (as before) and says "Applies after restarting the game"', U.btn === 'Unlimited (no V-Sync)' && U.sent.join() === 'false' && /Applies after restarting the game/.test(U.note), U);
  V = await vs(p);
  ok('D. ... and changes nothing in this run (the loop keeps no cap)', V.cap0 === 0 && V.stored == null, V);
  ok('D. no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
  const { ctx: c2, page: b, errors: e2 } = await home(browser, null);
  V = await vs(b);
  ok('E. a browser: no launcher mode, the browser\'s V-Sync, no cap of the game\'s own', V.mode === '' && V.chrome && !V.game && V.cap0 === 0 && V.cap90 === 90 && V.word === 'on', V);
  await openDisplay(b);
  U = await ui(b);
  ok('E. no V-Sync button; the note says the browser\'s V-Sync always holds it', U.btn === null && /In a browser V-Sync is always on/.test(U.fps), U);
  const raf = await b.evaluate(async () => { const V = await import('/js/vsync.js'); let used = 'none'; const r0 = window.requestAnimationFrame, s0 = window.setTimeout; window.requestAnimationFrame = (f) => { used = 'raf'; return r0(f); }; window.setTimeout = (f, d) => { if (used === 'none') used = 'timer'; return s0(f, d); }; V.nextFrame(() => {}, { last: performance.now() }, 60, performance.now()); window.requestAnimationFrame = r0; window.setTimeout = s0; return used; });
  ok('E. the loop keeps requestAnimationFrame (a limit only skips refreshes, as before)', raf === 'raf', raf);
  ok('E. no page errors', e2.length === 0, e2.slice(0, 2).join(' | ').slice(0, 300));
  await c2.close();
  await browser.close();
}
srv.close();
const { pass, fail } = tally();
console.log(`VSYNC169: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
