// Movement baseline / before-after measurement (docs/movement/BASELINE.json). Scripted, deterministic: the player is stepped by hand at
// a fixed 60 fps on a flat test zone, once with Movement V2 off (the old movement) and once on. Also a short real-loop run
// (frame time p50/p95 and the camera's lag), which in the headless sandbox is software-rendered: read it as a relative number.
//   PORT=9701 node tests/movement_baseline.mjs [out.json]
import { writeFile } from 'node:fs/promises';
import { serve, launch, harness } from './movement_kit.mjs';

const PORT = +(process.env.PORT || 9701), OUT = process.argv[2] || 'docs/movement/BASELINE.json';
const srv = await serve(PORT);
const { browser, page, errors } = await launch(PORT);
await harness(page);

const measure = (on) => page.evaluate((on) => {
  const M = __M, g = __g, DT = 1 / 60, out = {}, SP = g.player.speed * g.player.speedK;
  const R = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
  M.mv(on);
  const tFirst = (rec, f) => { const i = rec.findIndex(f); return i < 0 ? null : rec[i].t; };
  const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const slide = (rec, a, b) => { // foot slide: the planted foot's speed (stride) against the ground speed, over frames a..b
    const e = []; for (let i = Math.max(1, a); i < Math.min(rec.length, b); i++) { const r = rec[i], q = rec[i - 1]; if (!r.G || r.G.w < .3 || !r.mov) continue; const foot = Math.abs(r.ph - q.ph) / DT * r.G.X / (Math.PI * r.G.D), gnd = r.v; e.push(Math.abs(foot - gnd) / Math.max(gnd, 1)); }
    return e.length ? { mean: R(e.reduce((s, x) => s + x, 0) / e.length, 3), p95: R(pct(e, .95), 3), n: e.length } : { mean: null, p95: null, n: 0 };
  };
  const toggles = (rec) => { let n = 0; for (let i = 1; i < rec.length; i++) if (rec[i].mov !== rec[i - 1].mov || rec[i].run !== rec[i - 1].run) n++; return n; };
  const modes = { run: [{}, SP], sprint: [{ sprint: true }, SP * 1.65], combat: [{ block: true }, SP * .45] };
  for (const [name, [opts, top]] of Object.entries(modes)) {
    const m = {};
    // start: from rest, push forward (-z world is "up"): first displacement, 90% time
    M.place(M.Z.x, M.Z.z, 0);
    let rec = M.run(60, DT, () => [0, 1, opts]);
    const first = rec.findIndex((r) => r.v > 1e-3);
    m.firstMoveMs = first < 0 ? null : R((first + 1) * DT * 1000, 1);
    m.firstFrameDispCm = R(Math.hypot(rec[0].x - M.Z.x, rec[0].z - M.Z.z) * 100, 2);
    m.steadySpeed = R(rec[59].v, 3); m.topSpeedExpected = R(top, 3);
    m.t90Ms = R(tFirst(rec, (r) => r.v >= .9 * top) * 1000, 1);
    m.slideStart = slide(rec, 0, 30);
    // stop: release at steady speed
    const rel = M.run(60, DT, () => [0, 0, {}]); const x0 = rec[59].x, z0 = rec[59].z;
    m.stopDistM = R(Math.hypot(rel[rel.length - 1].x - x0, rel[rel.length - 1].z - z0), 3);
    const t10 = tFirst(rel, (r) => r.v <= .1 * top); m.stopTo10Ms = t10 == null ? null : R(t10 * 1000, 1);
    m.slideStop = slide(rel, 0, 30);
    // reversal: steady forward, then back
    M.place(M.Z.x, M.Z.z, 0); M.run(60, DT, () => [0, 1, opts]);
    const rv = M.run(60, DT, () => [0, -1, opts]);
    const dir = (r) => -r.vz * 1; // forward velocity is +z for input y=+1: world move y -> z
    m.reverseTo90Ms = R(tFirst(rv, (r) => -r.vz >= .9 * top) * 1000, 1);
    m.reverseZeroCrossMs = R(tFirst(rv, (r) => -r.vz >= 0) * 1000, 1);
    // turn: steady, then stick 90 deg to the side; the heading's time to 90% of the turn and its peak rate
    M.place(M.Z.x, M.Z.z, 0); M.run(45, DT, () => [0, 1, opts]);
    const f0 = g.player.facing, tr = M.run(60, DT, () => [1, 0, opts]), want = Math.atan2(1, 0);
    const d0 = Math.abs(want - f0), tf = tFirst(tr, (r) => Math.abs(want - r.f) <= .1 * d0);
    m.turn90deg90Ms = tf == null ? null : R(tf * 1000, 1);
    let pk = 0; for (let i = 1; i < tr.length; i++) pk = Math.max(pk, Math.abs(tr[i].f - tr[i - 1].f) / DT);
    m.turnPeakRadS = R(pk, 2);
    M.place(M.Z.x, M.Z.z, 0); M.run(45, DT, () => [0, 1, opts]);
    const f1 = g.player.facing, tr2 = M.run(60, DT, () => [0, -1, opts]), want2 = Math.atan2(0, -1), d1 = Math.abs(wrap(want2 - f1));
    function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
    const tf2 = tFirst(tr2, (r) => Math.abs(wrap(want2 - r.f)) <= .1 * d1);
    m.turn180deg90Ms = tf2 == null ? null : R(tf2 * 1000, 1);
    // taps: five quick presses (150 ms down, 200 ms up) and the animation flag toggles per second
    M.place(M.Z.x, M.Z.z, 0);
    rec = M.run(120, DT, (i) => [0, (i % 21) < 9 ? 1 : 0, opts]);
    m.animToggles = toggles(rec); m.animTogglesPerSec = R(toggles(rec) / 2, 2);
    // frames she travels faster than 0.5 m/s while the stride is switched off (feet gliding): a stop that skates
    m.glideNoStepFrames = rel.filter((r) => r.v > .5 && !r.mov).length;
    // the camera's follow (main.js: look += (target - look) * (1 - e^(-9 dt))) over a press 0.5 s .. release 2.1 s run at 60 fps
    { M.place(M.Z.x, M.Z.z, 0); const cr = M.run(210, DT, (i) => [0, i >= 30 && i < 126 ? 1 : 0, opts]); let lx = cr[0].x, lz = cr[0].z, pvx = 0, pvz = 0, pa = 0, jolt = 0, peakA = 0, lagMax = 0; const kk = 1 - Math.exp(-9 * DT);
      for (let i = 1; i < cr.length; i++) { const nx = lx + (cr[i].x - lx) * kk, nz = lz + (cr[i].z - lz) * kk, vx = (nx - lx) / DT, vz = (nz - lz) / DT, ax = (vx - pvx) / DT, az = (vz - pvz) / DT, a = Math.hypot(ax, az); peakA = Math.max(peakA, a); jolt = Math.max(jolt, Math.abs(a - pa) / DT); pa = a; pvx = vx; pvz = vz; lx = nx; lz = nz; lagMax = Math.max(lagMax, Math.hypot(cr[i].x - lx, cr[i].z - lz)); }
      m.cameraPeakAccel = R(peakA, 1); m.cameraJolt = R(jolt, 0); m.cameraLagMaxM = R(lagMax, 2); }
    // fps independence: a 1.5 s run + 0.5 s stop at several frame times
    const dist = {};
    for (const fps of [30, 60, 120, 144]) { M.place(M.Z.x, M.Z.z, 0); const dt = 1 / fps, n = Math.round(1.5 * fps), r1 = M.run(n, dt, () => [0, 1, opts]), r2 = M.run(Math.round(.5 * fps), dt, () => [0, 0, {}]); dist[fps] = R(Math.hypot(r2[r2.length - 1].x - M.Z.x, r2[r2.length - 1].z - M.Z.z), 3); }
    m.distAtFps = dist;
    out[name] = m;
  }
  // cost of one update call (ms)
  M.place(); const ts = []; for (let i = 0; i < 300; i++) { const t0 = performance.now(); g.player.update(DT, M.ctl(0, 1, {})); g.time += DT; ts.push(performance.now() - t0); }
  out.updateMs = { p50: R(pct(ts, .5), 3), p95: R(pct(ts, .95), 3) };
  return out;
}, on);

const result = { generated: new Date().toISOString(), note: 'scripted 60 fps steps on a flat test zone; v2off = the old movement, v2on = Movement V2', v2off: await measure(false), v2on: await measure(true) };

// real loop: frame time of the actual game loop (headless = software rendering, so it is render-bound: it says nothing about movement)
result.realLoop = {};
await page.setViewportSize({ width: 320, height: 180 });
await page.waitForTimeout(1000);
for (const on of [false, true]) {
  result.realLoop[on ? 'v2on' : 'v2off'] = await page.evaluate(async (on) => {
    const g = __g; __MV.MV.on = on; __M.place(); g.paused = false;
    const inp = (await import('./js/input.js')).input, fr = []; let last = performance.now();
    await new Promise((res) => { const f = (now) => { fr.push(now - last); last = now; inp.stick.y = fr.length > 3 ? -1 : 0; if (fr.length < 16) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    inp.stick.y = 0; g.paused = true;
    const s = fr.slice(2).sort((x, y) => x - y);
    return { frames: s.length, ftP50: Math.round(s[Math.floor(s.length * .5)]), ftP95: Math.round(s[Math.floor(s.length * .95)]) };
  }, on);
}
result.pageErrors = errors.length;
await writeFile(OUT, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 1));
await browser.close(); srv.close();
