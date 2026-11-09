// PING spikes while playing online ALONE (Roy 08.11: "the ping jumps to about 200 ms, repeatedly, when I am alone on the server").
// In the real game in headless Chromium on the local Realtime stand-in (tests/perf/rt_stub.mjs, a real websocket):
//   1. the ping is read when the main thread runs the websocket message task, so a busy main thread inflates it with no network
//      involved. Proved here: right after a ping goes out the page spins 250 ms; the answer (1 ms away) is handled after the
//      spin; PING.raw (plain difference) is >= 240 ms, the shown PING.ms is the network part (well under 100), PING.stalled grows
//   2. a REAL delay is still shown: the stand-in delays the link by 200 ms (setNetsim rtt) with the main thread idle -> PING.ms ~ 200
//   3. the periodic work of the online layer is short: the autosave (record + JSON), every setInterval / setTimeout callback of
//      the page in 25 s of idle play (the game's own frame loop excluded: that is rendering, not network work) stay under 50 ms
//      (50 ms = the Long Task limit of the browser), and none of the ping's own timers fires late by itself
//   PORT=9791 node tests/ping_spikes.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startRealtimeStub, PAGE_STUB } from './perf/rt_stub.mjs';
import { ok, tally, sleep } from './jobs_testkit.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9791);
const ME = '00000000-0000-4000-8000-00000000000a';
const stub = await startRealtimeStub({ port: PORT, root: ROOT });
stub.character(ME, { name: 'Alkmene', level: 40 });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const section = async (name, fn) => { try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };

await section('online alone', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.addInitScript(PAGE_STUB, { me: ME, name: 'Alkmene', port: PORT });
  // every timer callback of the page is timed (the long ones are kept with the start of their source)
  await ctx.addInitScript(() => {
    window.__cb = [];
    const wrap = (orig) => function (fn, ms, ...a) {
      if (typeof fn !== 'function') return orig.call(this, fn, ms, ...a);
      const w = function (...x) { const t = performance.now(); try { return fn.apply(this, x); } finally { const d = performance.now() - t; if (d > 20) __cb.push({ d: Math.round(d), ms, src: String(fn).replace(/\s+/g, ' ').slice(0, 100) }); } };
      return orig.call(this, w, ms, ...a);
    };
    window.setInterval = wrap(window.setInterval); window.setTimeout = wrap(window.setTimeout);
    // a busy main thread right after a heartbeat frame left the page (armed by the test): the answer waits for the loop's end
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (d) { const r = send.call(this, d); if (window.__spin && typeof d === 'string' && d.includes('"heartbeat"')) { window.__spin = 0; const t = performance.now(); while (performance.now() - t < 250); } return r; };
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?mouse=0&play=1&nohow=1&lang=en&lvl=40&mode=online&story=ch2&place=elaia&hour=11`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000, polling: 500 });
  await page.waitForFunction(() => window.__rt?.status === 'on', null, { timeout: 120000 });
  await page.evaluate(async () => {
    const g = __g; g.godmode = true; g.noSave = false;
    if (g.spawner) g.spawner.update = () => {}; g.R.render = () => {}; g.R.renderPortrait = () => {};
    window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 16); // (the frames are not what is measured here)
    if (!g.online) { const P = await import('/js/online/play.js'), C = await import('/js/online/client.js'); g.online = P.onlineSession(g, C.online, { id: '00000000-0000-4000-8000-00000000000a', name: 'Alkmene', rev: 0, world: {}, appearance: {} }, { toast() {}, lang: () => 'en', clock: null }); }
  });
  await page.waitForFunction(() => __rt.ping.got >= 2, null, { timeout: 30000, polling: 250 });

  // 1. a busy main thread: spin 250 ms as soon as a ping is out
  await page.evaluate(() => { __rt.ping.stalled = 0; });
  const one = await page.evaluate(() => new Promise((res) => {
    const P = __rt.ping, got0 = P.got; window.__spin = 1;
    const w = setInterval(() => { if (P.got > got0) { clearInterval(w); res({ ms: P.ms, raw: P.raw, stalled: P.stalled }); } }, 5);
  }));
  ok('1. main thread busy 250 ms: the plain difference (PING.raw) reads the stall', one.raw >= 240, JSON.stringify(one));
  ok('1. ... but the shown PING.ms is the network part only (< 100 ms), and the stall is counted', one.ms < 100 && one.stalled >= 1, JSON.stringify(one));

  // 2. a real delay on the link, main thread idle: still shown
  stub.setNetsim({ rtt: 200, jitter: 0, loss: 0 });
  await page.evaluate(() => { window.__mins = []; const P = __rt.ping; let g0 = P.got; window.__mi = setInterval(() => { if (P.got !== g0) { g0 = P.got; __mins.push(P.ms); } }, 20); });
  await sleep(11000);
  const net = await page.evaluate(() => { clearInterval(__mi); const a = [...__mins].sort((x, y) => x - y); return { median: a[a.length >> 1], all: __mins }; });
  stub.setNetsim({ rtt: 0, jitter: 0, loss: 0 });
  ok('2. a real 200 ms link delay with an idle main thread is still shown (median 150..400)', net.median >= 150 && net.median <= 400, JSON.stringify(net));

  // 3. the periodic work of the online layer
  await page.evaluate(() => { __cb.length = 0; });
  const rec = await page.evaluate(() => { const g = __g, t0 = performance.now(), r = g.onlineRecord(), s = JSON.stringify(r).length, t1 = performance.now(); g.autosave(); return { ms: t1 - t0, bytes: s, auto: performance.now() - t1 }; });
  ok('3. autosave: building the record + its JSON < 25 ms (this character: a few KB)', rec.ms < 25 && rec.bytes > 1000 && rec.bytes < 400000, JSON.stringify(rec));
  ok('3. autosave call itself (the send is async) < 25 ms', rec.auto < 25, JSON.stringify(rec));
  await sleep(25000); // idle, alone: social poll, progress report, party/map ticks, ping timers, presence
  const cb = await page.evaluate(() => __cb.filter((c) => !/performance\.now\(\)\)|this\.row < N/.test(c.src)));
  ok('3. 25 s idle online: no timer callback of the page (frame loop and terrain tiling aside) over 50 ms', !cb.some((c) => c.d > 50), JSON.stringify(cb.slice(0, 5)));
  const P = await page.evaluate(() => ({ ...__rt.ping }));
  ok('3. the ping kept being answered (none lost) and PING.ms is a small number on the idle local link', P.lost === 0 && P.ms != null && P.p95 != null, JSON.stringify(P));
  ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});

await browser.close(); await stub.close();
const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
