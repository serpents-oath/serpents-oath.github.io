// motion_even (Roy 06.12: "feels stuck / stutters all the time" although the F3 frame times are even): does what the game puts
// on screen advance evenly from frame to frame? The page's clock (performance.now) and requestAnimationFrame are driven by this
// test, so the frame rate is exact and the machine's speed does not matter (no GPU needed; the 3D draw is skipped, the camera's
// matrices kept up to date as a draw would). Each frame records her position, the drawn camera and its look point, and where
// her figure and a fixed point of the ground fall on the screen.
//   roughness = how far a frame's sample sits off the straight line between its two neighbours (time-weighted), as a share of
//   one frame's own motion. Even motion gives ~0; a frame that moves nothing or twice as far gives ~50%.
//   1. campaign, walking (W held) at 60, 144, 187 and 240 frames a second and at 187 with +-1 ms noise: speed constant, game time
//      = real time, roughness of her, the camera, its look point and the ground on screen under the limits below, her figure
//      steady on the screen; the same at every rate
//   2. campaign, a wolf running at her at 187 frames a second: its steps even until it arrives
//   3. online (in-page stand-in server), walking at 187: the same limits
// What this cannot see: how the frames reach the screen (V-Sync, the GPU's queue, a 187 FPS game on a 144 Hz screen): js/gpuq.js
// and Roy's own screen judge that.
//   PORT=12963 node tests/motion_even.mjs
import { serve, browserUp, ok, tally, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12963);
const LIM = { mean: .02, max: .10 }; // roughness: mean and worst frame, share of one frame's step
const srv = await serve(ROOT, PORT);
const browser = await browserUp();

async function open(mode, q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  await ctx.addInitScript(() => { // the test's clock: real until start(), then only what step() advances
    const rn = performance.now.bind(performance), rr = window.requestAnimationFrame.bind(window);
    const M = window.__mclk = { on: false, t: 0, q: [] };
    performance.now = () => (M.on ? M.t : rn());
    window.requestAnimationFrame = (fn) => { if (M.on) { M.q.push(fn); return 1; } return rr(fn); };
    M.start = () => { M.t = rn(); M.on = true; };
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 300)));
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=${mode}&lvl=20&story=ch2&place=elaia&hour=11${q}`, { timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000, polling: 200 });
  await page.evaluate(() => { const R = __g.R; R.render = () => { R.camera?.updateMatrixWorld(); }; });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { __mclk.start(); window.__home = { x: __g.player.pos.x, z: __g.player.pos.z }; });
  return { page, ctx, errors };
}
// n frames at the intervals ivs (ms, cycled); one row a frame: [dt, who.x, who.z, cam x, y, z, look x, z, her screen x, y, ground screen x, y, g.time]
const run = (page, n, ivs, who) => page.evaluate(async ({ n, ivs, who }) => {
  const g = __g, M = __mclk, cam = g.R.camera, out = [], V = cam.position.constructor, v = new V(), w = new V(), fix = new V(g.player.pos.x, g.player.pos.y, g.player.pos.z);
  for (let i = 0; i < n; i++) {
    const iv = ivs[i % ivs.length]; M.t += iv; const q = M.q; M.q = []; for (const f of q) f(M.t);
    const p = g.player, o = who === 'mob' ? window.__mob : p; cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    p.rig.root.getWorldPosition(v); v.project(cam); w.copy(fix).project(cam);
    out.push([iv, o.pos.x, o.pos.z, cam.position.x, cam.position.y, cam.position.z, g.cam.look.x, g.cam.look.z, v.x * 640, v.y * 360, w.x * 640, w.y * 360, g.time]);
    if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0)); // (input events, workers, promises)
  }
  return out;
}, { n, ivs, who });
function rough(rows, ix, iy, from = 1, to = rows.length - 1) {
  let sum = 0, mx = 0, st = 0, k = 0;
  for (let i = from; i < to; i++) {
    const a = rows[i - 1], b = rows[i], c = rows[i + 1], t = b[0] / (b[0] + c[0]);
    const e = Math.hypot(b[ix] - (a[ix] + (c[ix] - a[ix]) * t), b[iy] - (a[iy] + (c[iy] - a[iy]) * t)); sum += e; mx = Math.max(mx, e); st += Math.hypot(c[ix] - a[ix], c[iy] - a[iy]) / 2; k++;
  }
  const s = st / k || 1e-9; return { mean: sum / k / s, max: mx / s, step: s };
}
const pct = (r) => `${(100 * r.mean).toFixed(2)}% / ${(100 * r.max).toFixed(1)}%`;
const smooth = (r) => r.mean < LIM.mean && r.max < LIM.max;
const ivsOf = (rate) => { const iv = 1000 / parseFloat(rate); if (!rate.endsWith('j')) return [iv]; let s = 7; return Array.from({ length: 997 }, () => { s = (s * 16807) % 2147483647; return iv + (s / 2147483647 * 2 - 1); }); };

async function walk(page, label, rate, again = true) {
  const hz = parseFloat(rate), ivs = ivsOf(rate);
  await page.evaluate(() => { const p = __g.player; p.pos.x = __home.x; p.pos.z = __home.z; }); await run(page, Math.round(.3 * hz), ivs);
  await page.keyboard.down('KeyW'); await run(page, Math.round(2 * hz), ivs); // (up to speed, the camera caught up)
  const rows = await run(page, Math.round(1.5 * hz), ivs);
  await page.keyboard.up('KeyW'); await run(page, Math.round(.8 * hz), ivs);
  let sp = [], gt = 0, rt = 0; for (let i = 1; i < rows.length; i++) { sp.push(Math.hypot(rows[i][1] - rows[i - 1][1], rows[i][2] - rows[i - 1][2]) / (rows[i][0] / 1000)); gt += rows[i][12] - rows[i - 1][12]; rt += rows[i][0] / 1000; }
  const m = sp.reduce((a, b) => a + b, 0) / sp.length, sd = Math.sqrt(sp.reduce((a, b) => a + (b - m) ** 2, 0) / sp.length);
  const R = { her: rough(rows, 1, 2), cam: rough(rows, 3, 5), look: rough(rows, 6, 7), ground: rough(rows, 10, 11) };
  let fx = 0, fy = 0; for (const r of rows) { fx += r[8]; fy += r[9]; } fx /= rows.length; fy /= rows.length; let fig = 0; for (const r of rows) fig = Math.max(fig, Math.hypot(r[8] - fx, r[9] - fy));
  if (again && (sd / m >= .01 || fig >= 3)) { console.log(`      (${label} ${rate}: her speed varied, sd ${(100 * sd / m).toFixed(1)}%: someone in town walked into her? once more)`); return walk(page, label, rate, false); }
  ok(`${label} ${rate}: she walks (${m.toFixed(2)} m/s), the same speed every frame (sd ${(100 * sd / m).toFixed(2)}%)`, m > 3 && sd / m < .01);
  ok(`${label} ${rate}: game time = real time (${(gt / rt).toFixed(4)})`, Math.abs(gt / rt - 1) < 1e-3);
  for (const k of Object.keys(R)) ok(`${label} ${rate}: ${k} roughness ${pct(R[k])} (mean < ${100 * LIM.mean}%, worst < ${100 * LIM.max}%)`, smooth(R[k]));
  ok(`${label} ${rate}: her figure holds still on the screen (moves at most ${fig.toFixed(2)} px over 1.5 s, < 3)`, fig < 3);
  return { m, ground: R.ground.step * hz };
}

{ // 1-2. campaign
  const { page, ctx, errors } = await open('campaign', '');
  const sp = [];
  for (const rate of ['60', '144', '187', '240', '187j']) sp.push(await walk(page, '1. campaign', rate));
  const ms = sp.map((s) => s.m), gs = sp.map((s) => s.ground);
  ok(`1. the same speed and the same scroll on the screen at every rate (${ms.map((x) => x.toFixed(3)).join(', ')} m/s; ${gs.map((x) => x.toFixed(0)).join(', ')} px/s)`,
    Math.max(...ms) - Math.min(...ms) < .01 * ms[0] && Math.max(...gs) - Math.min(...gs) < .02 * gs[0]);
  // 2. a wolf runs at her from 16 m (she stands)
  const info = await page.evaluate(() => { const g = __g, P = g.player.pos; P.x = __home.x + 90; P.z = __home.z + 60; for (const e of g.enemies) { e.dead = true; if (e.rig?.root) e.rig.root.visible = false; } g.enemies.length = 0; if (g.spawner) g.spawner.update = () => {}; g.townPeace = false; return 1; });
  await run(page, 200, [1000 / 187]);
  await page.evaluate(() => { const g = __g, P = g.player.pos, e = g.spawnEnemy('wolf', P.x + 16, P.z + 5, { level: 5 }); e.wild = true; e.hp = e.maxHp = 1e6; window.__mob = e; g.hero.hp = g.hero.maxHp; });
  const rows = await run(page, 600, [1000 / 187], 'mob'); // (it stands about a second first)
  const mv = (i) => Math.hypot(rows[i][1] - rows[i - 1][1], rows[i][2] - rows[i - 1][2]) > 1e-4; // (it may look round a moment first, and stops when it arrives)
  let beg = 1; while (beg < rows.length - 1 && !mv(beg)) beg++; beg += 20; // (up to speed)
  let end = beg; while (end < rows.length - 1 && mv(end + 1)) end++; end -= 2;
  const W = end > beg + 10 ? rough(rows, 1, 2, beg, end) : { mean: NaN, max: NaN }, dist = end > beg ? Math.hypot(rows[end][1] - rows[beg][1], rows[end][2] - rows[beg][2]) : 0;
  // (its path bends where it steers: a bend is not a stutter, so the steps' lengths are judged too, each against its neighbours')
  const d = []; for (let i = beg; i <= end; i++) d.push(Math.hypot(rows[i][1] - rows[i - 1][1], rows[i][2] - rows[i - 1][2]));
  const dm = d.reduce((a, b) => a + b, 0) / (d.length || 1); let dj = 0, dji = 0; for (let i = 1; i < d.length - 1; i++) { const e = Math.abs(d[i] - (d[i - 1] + d[i + 1]) / 2) / dm; if (e > dj) { dj = e; dji = i; } }
  ok(`2. a wolf runs at her (${dist.toFixed(1)} m in ${end - beg} frames at 187): its steps even (worst ${(100 * dj).toFixed(1)}% of a step off its neighbours', < 10%); path roughness ${pct(W)} (mean < ${100 * LIM.mean}%)`,
    info && dist > 3 && dj < LIM.max && W.mean < LIM.mean, dj >= LIM.max ? d.slice(Math.max(0, dji - 3), dji + 4).map((x) => x.toFixed(4)).join(' ') : '');
  ok('1-2. campaign: no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}
{ // 3. online
  const { page, ctx, errors } = await open('online', '');
  await walk(page, '3. online', '187');
  ok('3. online: no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}
await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\nmotion_even: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
