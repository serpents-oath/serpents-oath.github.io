// Perf audit (07.11, docs/performance/03_LOAD_TEST_RESULTS.md § latency, 04_BOTTLENECK_REPORT.md): what the network's
// delay does to what a player SEES of another player and of a shared monster, measured with two REAL game pages (A and B,
// one headless Chromium, software GL) on the local Realtime stand-in (tests/perf/rt_stub.mjs) under a simulated network:
// round trips of 0 / 30 / 60 / 100 / 150 / 200 ms, jitter of 20 and 50 ms, "loss" of 1 % and 3 % (TCP-style stalls; see
// rt_stub.mjs). Both pages run on this machine, so their clocks are one clock, and the stand-in's server clock is the same
// one: times from the two pages may be subtracted here (the brief: never do that across real machines).
//   seen-behind   how far in the past B's figure of A is: for each sample of A's figure on B (its shown x, z every 50 ms),
//                 the moment A really stood there (A's own trail, every 50 ms) -> median / p95 ms. This is the whole
//                 pipeline: A's send interval (5 Hz) + the network + B's interpolation delay (avatars.js AV.delay 260 ms)
//   pos error     at the same instant, metres between where A is and where B draws A (median / p95)
//   monster       the same two numbers for a monster A runs and B shows (authority.js: a copy drawn 1.3 x its state
//                 interval behind, 140..1100 ms)
//   late / gaps   rt.diag on B: positions that arrived older than the interpolation delay, sequence gaps
//   saves         A's world record: JSON bytes and the main-thread ms to build + stringify it (save_character_world's body)
//   PORT=9941 SECS=12 node tests/perf/netaudit_latency.mjs        NETS="0,60,150" (rtt list)  JIT=0 LOSS=0 to leave those out
//   HZ=2 (A sends this many positions a second, as in a crowded zone)
// Writes a JSON (OUT) and prints a table. A measurement, not a pass/fail test. Never touches the live project.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFile, mkdir } from 'node:fs/promises';
import { startRealtimeStub, PAGE_STUB } from './rt_stub.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = +(process.env.PORT || 9941), SECS = +(process.env.SECS || 12);
const NETS = (process.env.NETS || '0,30,60,100,150,200').split(',').map(Number);
const OUT = process.env.OUT || `/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/na/latency_${Date.now()}.json`;
const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

const stub = await startRealtimeStub({ port: PORT, root: ROOT });
stub.character(ID.A, { name: 'Alkmene', level: 40 }); stub.character(ID.B, { name: 'Bias', level: 40 });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
async function open(name, dx, dz) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.addInitScript(PAGE_STUB, { me: ID[name], name: name === 'A' ? 'Alkmene' : 'Bias', port: PORT });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', name, String(e).slice(0, 300)));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&lvl=40&mode=online&story=ch2&place=elaia&hour=11&dx=${dx}&dz=${dz}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && window.__rt?.status === 'on' && __rt._debug().joined.some((t) => t.startsWith('zone:')), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => { const g = __g; g.godmode = true; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies) e.dispose?.(); g.R.render = () => {}; g.R.renderPortrait = () => {};
    g.paused = true; /* (no world update and no draw: the realtime layer, authority and avatars still run every frame (main.js loop); the hero and the monster are moved by hand below. Two software-GL pages on a loaded box otherwise run the loop 1-2 times a second) */ window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 16); /* (headless rAF on a loaded box runs at a few Hz; the loop, and with it the interpolation, must run at ~60) */ });
  return page;
}
const HZ = process.env.HZ ? +process.env.HZ : null;
const t0 = Date.now();
const [A, B] = await Promise.all([open('A', 900, 10), open('B', 904, 13)]);
console.log(`      both pages in the world after ${Math.round((Date.now() - t0) / 1000)} s`);
await B.waitForFunction((id) => !!__rt.players().get(id), ID.A, { timeout: 120000 }).catch(() => console.log('      B does not list A yet'));
if (HZ) await A.evaluate((hz) => { __rt.RT.hz = hz; }, HZ); // (a crowded zone's rate, realtime.js RT.budget, set by hand: two pages only)
console.log(`      sender rate ${HZ || 5}/s`);
// the save record (A): size and the main-thread cost of making it
const save = await A.evaluate(() => { const t0 = performance.now(), rec = __g.onlineRecord(); const t1 = performance.now(), s = JSON.stringify(rec); const t2 = performance.now(); return { bytes: s.length, buildMs: Math.round((t1 - t0) * 100) / 100, stringifyMs: Math.round((t2 - t1) * 100) / 100, parts: Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, JSON.stringify(v)?.length || 0]).sort((a, b) => b[1] - a[1]).slice(0, 6)) }; });
console.log('      save record', JSON.stringify(save));
// a monster A runs, near both (A's page names it and sends its states; B makes the copy from them)
const mon = await A.evaluate(() => { const P = __g.player.pos; const e = __g.spawnEnemy('boar', P.x + 6, P.z + 4, { level: 40, spawnFx: false }); if (!e) return null; __g.netAuth?.spawned?.(e); e.state = 'patrol'; return e.netId; });
console.log('      monster', mon);

// A walks a circle; both pages keep a trail: A of its own hero (and its monster), B of what it shows of A (and of the copy)
async function scenario(label, net) {
  stub.setNetsim(net); stub.reset();
  await sleep(1500);
  await A.evaluate((mon) => {
    const g = __g, P = g.player; window.__trail = []; window.__mtrail = []; let k = 0;
    clearInterval(window.__walkT); window.__walkT = setInterval(() => { k++; P.pos.x += .12 * Math.cos(k / 40); P.pos.z += .12 * Math.sin(k / 40); P.anim.moving = true; P.anim.run = true; P.facing = k / 40 + Math.PI / 2; }, 16);
    clearInterval(window.__recT); window.__recT = setInterval(() => { const t = __rt.serverNow(); window.__trail.push([t, P.pos.x, P.pos.z]); const e = g.enemies.find((x) => x.netId === mon); if (e && !e.dead) { e.state = 'chase'; e.pos.x += .08 * Math.cos(k / 30); e.pos.z += .08 * Math.sin(k / 30); e.anim.moving = true; window.__mtrail.push([t, e.pos.x, e.pos.z]); } }, 50);
  }, mon);
  await B.evaluate(({ a, mon }) => {
    window.__seen = []; window.__mseen = []; window.__miv = [];
    clearInterval(window.__recT); window.__recT = setInterval(() => { const t = __rt.serverNow(), av = __rt.layer?.avatars?.get(a); if (av?.shown) window.__seen.push([t, av.x, av.z]); const e = __g.enemies.find((x) => x.netId === mon); if (e && !e.dead && e._n && !e._n.own) { window.__mseen.push([t, e.pos.x, e.pos.z]); window.__miv.push(e._n.iv); } }, 50);
  }, { a: ID.A, mon });
  const d0 = await B.evaluate(() => ({ ...__rt.diag }));
  await sleep(SECS * 1000);
  const [trail, mtrail] = await A.evaluate(() => { clearInterval(window.__walkT); const P = __g.player; P.anim.moving = false; return [window.__trail, window.__mtrail]; });
  const { seen, mseen, miv, d1, ping } = await B.evaluate(() => ({ seen: window.__seen, mseen: window.__mseen, miv: window.__miv, d1: { ...__rt.diag }, ping: { ...__rt.ping } }));
  const behind = (truth, shown) => { // for each shown point: when was the truth nearest to it (within 1.5 s before)? -> ms behind; and the error at equal time
    const lag = [], err = [];
    for (const [t, x, z] of shown) {
      let best = null, bd = Infinity, at = null;
      for (let i = truth.length - 1; i >= 0; i--) { const [tt, tx, tz] = truth[i]; if (tt > t) continue; if (t - tt > 2500) break; const d = Math.hypot(tx - x, tz - z); if (d < bd) { bd = d; best = t - tt; } if (at == null && Math.abs(tt - t) <= 25) at = d; }
      if (best != null) lag.push(best); if (at != null) err.push(at);
    }
    return { n: shown.length, behindMed: r1(q(lag, .5)), behindP95: r1(q(lag, .95)), errMed: r1(q(err, .5)), errP95: r1(q(err, .95)) };
  };
  // the lag that fits best: the one delay L (ms) at which the shown path is nearest the truth's path, over the whole run (a circle
  // comes round again, so "the nearest earlier point" of each sample alone can pick a lap-old one; this picks one lag for all)
  const fit = (truth, shown) => {
    if (truth.length < 4 || shown.length < 4) return { fitLag: null, fitErr: null };
    const at = (T) => { let i = truth.length - 1; while (i > 0 && truth[i][0] > T) i--; const a = truth[i], b = truth[Math.min(i + 1, truth.length - 1)]; const k = b[0] > a[0] ? Math.min(1, Math.max(0, (T - a[0]) / (b[0] - a[0]))) : 0; return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
    let best = Infinity, bl = null;
    for (let L = 0; L <= 1500; L += 25) { let sum = 0, n = 0; for (const [t, x, z] of shown) { if (t - L < truth[0][0]) continue; const [tx, tz] = at(t - L); sum += Math.hypot(tx - x, tz - z); n++; } if (n > 10 && sum / n < best) { best = sum / n; bl = L; } }
    return { fitLag: bl, fitErr: r1(best) };
  };
  const row = { label, net, player: { ...behind(trail, seen), ...fit(trail, seen) }, monster: { ...behind(mtrail, mseen), ...fit(mtrail, mseen) }, msPerS: r1((stub.stats.byTopic['zone:ms'] || 0) / SECS), copyIvMed: r1(q(miv, .5)), lateB: d1.late - d0.late, gapB: d1.gap - d0.gap, oooB: d1.ooo - d0.ooo, dupB: d1.dup - d0.dup, recvB: d1.recv - d0.recv, pingB: ping.ms, pingP95B: ping.p95, stub: { in: stub.stats.in, out: stub.stats.out, tracks: stub.stats.tracks, dropped: stub.stats.dropped } };
  console.log(`${label.padEnd(22)} player behind ${row.player.behindMed}/${row.player.behindP95} ms (fit ${row.player.fitLag} ms, ${row.player.fitErr} m) err ${row.player.errMed}/${row.player.errP95} m (${row.player.n}) | monster behind ${row.monster.behindMed}/${row.monster.behindP95} ms (fit ${row.monster.fitLag} ms, ${row.monster.fitErr} m) err ${row.monster.errMed}/${row.monster.errP95} m (${row.monster.n}) | ms/s ${row.msPerS} copy iv ${row.copyIvMed} ms | B late/gap/ooo ${row.lateB}/${row.gapB}/${row.oooB} recv ${row.recvB} | ping ${row.pingB} (p95 ${row.pingP95B}) | tracks ${row.stub.tracks}`);
  return row;
}
const results = { at: new Date().toISOString(), secs: SECS, save, rows: [] };
for (const rtt of NETS) results.rows.push(await scenario(`rtt ${rtt}`, { rtt, jitter: 0, loss: 0 }));
if (process.env.JIT !== '0') for (const jitter of [20, 50]) results.rows.push(await scenario(`rtt 60 jitter ${jitter}`, { rtt: 60, jitter, loss: 0 }));
if (process.env.LOSS !== '0') for (const loss of [.01, .03]) results.rows.push(await scenario(`rtt 60 loss ${loss * 100}%`, { rtt: 60, jitter: 0, loss }));
await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(results, null, 1));
console.log('      written', OUT);
await browser.close(); await stub.close();
process.exit(0);
