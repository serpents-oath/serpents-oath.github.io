// Perf audit (07.11, docs/performance/03_LOAD_TEST_RESULTS.md): the ONLINE client under a synthetic crowd, LOCALLY.
// One REAL game page (headless Chromium, software GL) on the local Realtime stand-in (tests/perf/rt_stub.mjs: real
// websocket, the vendored supabase-js, every message really signed and verified), with N synthetic players
// (tests/perf/synth_players.mjs) in its zone, each sending positions at 5 Hz as a real page does, and optionally one of them
// running K monsters ('ms' states as authority.js sends them). For each N, over SECS seconds, it measures in the page:
//   loop ms       the game loop's own main-thread time per frame (R.render stubbed out: software GL would hide everything
//                 else behind seconds of rasterising; so this is CPU update + the online layer, NOT the draw)
//   online ms     g.rtFrame per frame (realtime tick, authority, avatars, overhead, chat)
//   msg handling  ms per incoming message in realtime.js deliver() (signature check + apply), from rt.diag
//   rates         messages and KB a second in and out (page) and on the stub (whole "project": the free plan's 100 msg/s)
//   players seen  rt.players().size and figures in sight; monsters: copies made from the runner's states
//   sync          dup / out-of-order / sequence gaps / late positions (rt.diag); PING (the stub answers heartbeats)
//   heap          JS heap MB (--enable-precise-memory-info)
// Never touches the live project (the page's client is pointed at 127.0.0.1 before the game loads; every other host is blocked).
//   PORT=9931 N=0,1,5,10,25,50 SECS=15 MONS=0 node tests/perf/netaudit_load.mjs      OUT=<json file>  SCENE=elaia|wild
//   (N=1 is the brief's "baseline", 5 "small party", 10, 25, 50; 100 and 250 run too, but read the caveats in the doc)
// Prints a table and writes the JSON. Exits 0 when every size ran; this is a measurement, not a pass/fail test.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFile, mkdir } from 'node:fs/promises';
import { startRealtimeStub, PAGE_STUB } from './rt_stub.mjs';
import { spawnSynth } from './synth_players.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = +(process.env.PORT || 9931), SECS = +(process.env.SECS || 15), MONS = +(process.env.MONS || 0);
const SIZES = (process.env.N || '0,1,5,10,25').split(',').map(Number);
const OUT = process.env.OUT || `/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/na/load_${Date.now()}.json`;
const SCENE = process.env.SCENE || 'wild';
const ME = '00000000-0000-4000-8000-00000000000a';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const stub = await startRealtimeStub({ port: PORT, root: ROOT });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
await ctx.addInitScript(PAGE_STUB, { me: ME, name: 'Alkmene', port: PORT });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
const t0 = Date.now();
await page.goto(`http://127.0.0.1:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&lvl=40&mode=online&story=ch2&place=elaia&hour=11&dx=${SCENE === 'wild' ? 900 : 40}&netdiag&perf`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && window.__rt?.status === 'on' && __rt._debug().joined.some((t) => t.startsWith('zone:')), null, { timeout: 900000, polling: 500 });
console.log(`      page in the world and connected after ${Math.round((Date.now() - t0) / 1000)} s`);
// no drawing (software GL), no spawner of her own (the monsters measured are the runner's), god mode; the loop timed
await page.evaluate(() => {
  const g = __g; g.godmode = true; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies) e.dispose?.();
  g.R.render = () => {}; g.R.renderPortrait = () => {};
  const L = window.__loopT = [];
  // the game loop (main.js loop(), named 'loop') is re-scheduled through the global requestAnimationFrame; here that is a
  // 16 ms timer, because a headless compositor on a loaded shared box fires rAF a few times a second only, which would
  // measure the box and not the game. Timed: the loop's own synchronous work per frame (everything but the stubbed draw).
  window.requestAnimationFrame = (f) => setTimeout(() => { if (f.name !== 'loop') return f(performance.now()); const s = performance.now(); f(s); if (L.length < 100000) L.push(performance.now() - s); }, 16);
  const F = g.rtFrame; window.__rtT = []; g.rtFrame = (dt) => { const s = performance.now(); try { return F(dt); } finally { window.__rtT.push(performance.now() - s); } };
});
await page.waitForFunction(() => window.__loopT.length > 2, null, { timeout: 60000 }).catch(() => console.log('      (the loop did not come round to the timer driver in 60 s)'));
const where = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, zone: __rt.me().zone }));
console.log('      at', JSON.stringify(where));

async function measure(label, n) {
  await page.evaluate(() => { window.__loopT.length = 0; window.__rtT.length = 0; });
  const d0 = await page.evaluate(() => ({ ...__rt.diag, t: performance.now(), heap: performance.memory?.usedJSHeapSize }));
  stub.reset();
  await sleep(SECS * 1000);
  const d1 = await page.evaluate(() => ({ ...__rt.diag, t: performance.now(), heap: performance.memory?.usedJSHeapSize, players: __rt.players().size, shown: __rt.layer?.avatars?.shown?.().length ?? 0, mobs: __g.enemies.filter((e) => !e.dead).length, copies: __g.enemies.filter((e) => e._n && !e._n.own && !e.dead).length, ping: { ...__rt.ping }, loop: window.__loopT.slice(), rt: window.__rtT.slice(), auth: { ...(__g.netAuth?.stats || {}) } }));
  const secs = (d1.t - d0.t) / 1000, S = stub.snapshot();
  const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
  const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
  const row = {
    label, n, secs: r1(secs), frames: d1.loop.length, fpsLoop: r1(d1.loop.length / secs),
    loopMed: r1(q(d1.loop, .5)), loopP95: r1(q(d1.loop, .95)), loopMax: r1(Math.max(0, ...d1.loop)),
    rtMed: r1(q(d1.rt, .5)), rtP95: r1(q(d1.rt, .95)),
    recvPerS: r1((d1.recv - d0.recv) / secs), sentPerS: r1((d1.sent - d0.sent) / secs), kbInPerS: r1((d1.recvBytes - d0.recvBytes) / 1024 / secs), kbOutPerS: r1((d1.sentBytes - d0.sentBytes) / 1024 / secs),
    procMsPerMsg: d1.procN - d0.procN ? Math.round((d1.procMs - d0.procMs) / (d1.procN - d0.procN) * 1000) / 1000 : null,
    dup: d1.dup - d0.dup, ooo: d1.ooo - d0.ooo, gap: d1.gap - d0.gap, late: d1.late - d0.late,
    players: d1.players, shown: d1.shown, mobs: d1.mobs, copies: d1.copies, ping: d1.ping.ms, pingP95: d1.ping.p95,
    heapMB: d1.heap ? Math.round(d1.heap / 1048576) : null,
    stubInPerS: r1(S.in / secs), stubOutPerS: r1(S.out / secs), stubKbOutPerS: r1(S.outBytes / 1024 / secs), stubTopics: S.byTopic,
  };
  console.log(`N=${String(n).padStart(3)} ${label.padEnd(14)} loop med/p95/max ${row.loopMed}/${row.loopP95}/${row.loopMax} ms | online ${row.rtMed}/${row.rtP95} ms | in ${row.recvPerS}/s ${row.kbInPerS} KB/s | handle ${row.procMsPerMsg} ms/msg | project ${row.stubInPerS} in ${row.stubOutPerS} out /s | players ${row.players}/${row.shown} copies ${row.copies} | ping ${row.ping} | heap ${row.heapMB} MB | dup/ooo/gap/late ${row.dup}/${row.ooo}/${row.gap}/${row.late}`);
  return row;
}

const results = { at: new Date().toISOString(), scene: SCENE, secs: SECS, mons: MONS, host: 'headless Chromium + SwiftShader, shared box (see load average in the doc)', rows: [] };
let synth = null;
for (const n of SIZES) {
  synth?.close(); synth = null;
  if (n > 0) {
    synth = await spawnSynth(stub, { n, zone: where.zone, around: where, radius: 30, moving: true, hz: 5, acts: .05 });
    if (MONS > 0) synth.runner(MONS, { hot: Math.min(MONS, 8), x: where.x, z: where.z });
    await sleep(6000 + Math.min(20000, n * 150)); // (keys asked, figures built)
  }
  results.rows.push(await measure(MONS ? `moving+${MONS}mons` : 'moving', n));
  if (n > 0 && process.env.IDLE) { synth.setMoving(false); await sleep(4000); results.rows.push(await measure('idle', n)); synth.setMoving(true); }
}
synth?.close();
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(results, null, 1));
console.log('      written', OUT);
await browser.close(); await stub.close();
process.exit(0);
