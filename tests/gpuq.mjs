// gpuq (Roy 06.12: "stuck / stuttering although the FPS is fine"; F3: GPU-bound, V-Sync off, no limit): js/gpuq.js sets a WebGL2
// fence after each frame's last draw and shows the GPU queue in F3; its limit (a frame starts only while at most one frame before
// it is unfinished on the GPU) is off unless Ctrl+Shift+F8 / ?gpuq=1 turns it on.
//   1. the limit, with a stand-in GL in node: a third frame waits while two are unfinished, goes as soon as one is done, never
//      waits past MAX_WAIT, and the F3 numbers (queue, held) count it; the default only measures; ?gpuq=0 sets no fence;
//      fences that never finish switch it off
//   2. the real game (campaign, then online): fences every frame, the F3 line carries "queue ... limit off"; Ctrl+Shift+F8
//      turns the limit on (the game keeps running) and off again; ?gpuq=0 leaves it all off; no page errors
//   PORT=12841 node tests/gpuq.mjs
import { serve, browserUp, openGame, ok, tally, sleep, ROOT } from './jobs_testkit.mjs';

// ---------------------------------------------------------------- 1. the rule (node)
async function fresh(q) {
  globalThis.location = { search: q }; globalThis.document = { hidden: false };
  return import(`../js/gpuq.js?v=${Math.random()}`);
}
function fakeGl() {
  const G = { SYNC_STATUS: 1, SIGNALED: 2, UNSIGNALED: 3, SYNC_GPU_COMMANDS_COMPLETE: 4, made: 0, done: new Set(), live: new Set(),
    isContextLost: () => false, flush: () => {},
    fenceSync() { const s = { id: ++G.made }; G.live.add(s); return s; },
    getSyncParameter(s) { return G.done.has(s.id) ? G.SIGNALED : G.UNSIGNALED; },
    deleteSync(s) { G.live.delete(s); } };
  return G;
}
{
  const m = await fresh('?play=1&gpuq=1'), gl = fakeGl(), R = { getContext: () => gl };
  let called = 0; const fn = () => { called++; };
  ok('1. no fence yet: the frame goes', m.gpuqHold(fn, 0) === false);
  m.gpuqMark(R); ok('1. a fence after the frame', gl.made === 1);
  ok('1. one frame unfinished: the next goes (CPU and GPU overlap)', m.gpuqHold(fn, 5) === false);
  m.gpuqMark(R);
  ok('1. two unfinished: the next waits', m.gpuqHold(fn, 10) === true);
  await sleep(5); ok('1. ... and is asked again from a message task', called === 1, called);
  gl.done.add(1);
  ok('1. one of them done: it goes', m.gpuqHold(fn, 12) === false);
  ok('1. the finished fence is deleted', gl.live.size === 1, gl.live.size);
  m.gpuqMark(R); // two unfinished again (2, 3)
  ok('1. waits again', m.gpuqHold(fn, 20) === true);
  ok('1. never past MAX_WAIT (200 ms): the frame goes', m.gpuqHold(fn, 221) === false);
  for (let i = 0; i < 20; i++) m.gpuqMark(R);
  ok('1. at most 8 fences kept', gl.live.size <= 8, gl.live.size);
  for (const s of gl.live) gl.done.add(s.id);
  m.gpuqHold(fn, 1300); const st = m.gpuqStats();
  ok('1. F3 numbers after a second: queue and held counted', st && st.queue > 0 && st.held > 0 && st.heldMs > 0, JSON.stringify(st));
  ok('1. mode word', m.gpuqMode() === 'hold');
}
{
  const m = await fresh('?play=1'), gl = fakeGl(), R = { getContext: () => gl };
  m.gpuqMark(R); m.gpuqMark(R); m.gpuqMark(R);
  ok('1. default: fences, but never holds', gl.made === 3 && m.gpuqHold(() => {}, 1) === false && m.gpuqMode() === 'measure');
  ok('1. toggle: limit on, then holds', m.gpuqToggle() === 'hold' && m.gpuqHold(() => {}, 2) === true);
  ok('1. toggle again: off', m.gpuqToggle() === 'measure' && m.gpuqHold(() => {}, 3) === false);
}
{
  const m = await fresh('?gpuq=1'), gl = fakeGl(), R = { getContext: () => gl };
  m.gpuqHold(() => {}, 0); m.gpuqMark(R); m.gpuqMark(R);
  m.gpuqHold(() => {}, 100); const gone = m.gpuqHold(() => {}, 3200);
  ok('1. fences that never finish: switched off after 3 s, fences deleted', gone === false && m.gpuqMode() === 'off' && gl.live.size === 0, JSON.stringify({ mode: m.gpuqMode(), live: gl.live.size }));
}
{
  const m = await fresh('?gpuq=0'), gl = fakeGl(), R = { getContext: () => gl };
  m.gpuqMark(R); m.gpuqMark(R);
  ok('1. ?gpuq=0: no fence, no hold, no numbers', gl.made === 0 && m.gpuqHold(() => {}, 1) === false && m.gpuqStats() === null && m.gpuqMode() === 'off');
}
delete globalThis.location; delete globalThis.document;

// ---------------------------------------------------------------- 2. the real game
const PORT = +(process.env.PORT || 12841);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const line = (page) => page.evaluate(async () => (await import('/js/perfhud.js')).perfLine());
for (const [mode, q] of [['campaign', ''], ['online', ''], ['campaign', '&gpuq=0']]) {
  try {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 20, q: q + '&perf', label: mode + q });
    page.setDefaultTimeout(120000);
    await page.evaluate(() => new Promise((r) => { let k = 0; const f = () => (++k > 40 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    await sleep(2500);
    const L = await line(page), st = await page.evaluate(async () => { const m = await import('/js/gpuq.js'); return { s: m.gpuqStats(), mode: m.gpuqMode() }; });
    if (q) ok(`2. ${mode}${q}: off, the F3 line says so`, st.mode === 'off' && /\| queue n\/a \(limit off\)/.test(L), L.slice(0, 300));
    else {
      ok(`2. ${mode}: fences every frame, F3 numbers, limit off`, st.mode === 'measure' && st.s && st.s.queue >= 0 && st.s.queue <= 8, JSON.stringify(st));
      ok(`2. ${mode}: the F3 line carries the queue`, /\| queue \d+\.\d\d, gpu lag (n\/a|\d+\.\d ms), limit off \| draws/.test(L), L.slice(0, 400));
      await page.keyboard.press('Control+Shift+F8');
      const on = await page.evaluate(async () => ({ mode: (await import('/js/gpuq.js')).gpuqMode(), k: localStorage.getItem('so-gpuq') }));
      ok(`2. ${mode}: Ctrl+Shift+F8 turns the limit on, kept`, on.mode === 'hold' && on.k === '1', JSON.stringify(on));
      const t0 = await page.evaluate(() => __g.time); await sleep(2000); const t1 = await page.evaluate(() => __g.time);
      ok(`2. ${mode}: the game keeps running with the limit`, t1 > t0, `${t0} -> ${t1}`);
      await page.keyboard.press('Control+Shift+F8');
      const off = await page.evaluate(async () => ({ mode: (await import('/js/gpuq.js')).gpuqMode(), k: localStorage.getItem('so-gpuq') }));
      ok(`2. ${mode}: and off again`, off.mode === 'measure' && off.k === null, JSON.stringify(off));
    }
    ok(`2. ${mode}${q}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  } catch (e) { ok(`2. ${mode}${q}: ran to the end`, false, String(e.stack || e).slice(0, 500)); }
}
await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\ngpuq: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
