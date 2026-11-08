// Movement V2 tests (docs/movement/TEST_REPORT.md): deterministic, headless. The player is stepped by hand at fixed frame times on a
// flat, empty test zone (tests/movement_kit.mjs). Everything is checked with V2 on and, where it matters, against the old
// movement (?mv2=0, the flag's rollback) so "nothing but the feel changed" is a measurement.
//   PORT=9751 node tests/movement_v2.mjs
import { serve, launch, harness, ok, tally } from './movement_kit.mjs';

const PORT = +(process.env.PORT || 9751);
const srv = await serve(PORT);
const { browser, page, errors } = await launch(PORT);
const near = (a, b, e) => Math.abs(a - b) <= e;

// ---- 1. the pure math (in the page: the same module the game imports)
const pure = await page.evaluate(async () => {
  const { turnStep, wrapPi, groundVel, MV, kOf } = await import('./js/movement.js');
  const out = {};
  // shortest way round at +-PI: from 3.1 toward -3.1 (6.2 rad the long way, 0.083 the short way) must go UP through PI
  let a = 3.1; const seq = []; for (let i = 0; i < 6; i++) { a = turnStep(a, -3.1, 1 / 60, 20, 30); seq.push(a); }
  out.piUp = seq.every((x, i) => x > (i ? seq[i - 1] : 3.1)); out.piEnd = Math.abs(wrapPi(a - (-3.1))) < .083;
  let b = -3.1; for (let i = 0; i < 6; i++) b = turnStep(b, 3.1, 1 / 60, 20, 30); out.piDown = b < -3.1;
  out.wrap = [wrapPi(7), wrapPi(-7), wrapPi(Math.PI * 3), wrapPi(0.5)].map((x) => +x.toFixed(4));
  let c = 0, mx = 0; for (let i = 0; i < 30; i++) { const n = turnStep(c, Math.PI, 1 / 60, kOf(130), 18); mx = Math.max(mx, Math.abs(n - c) * 60); c = n; } out.capRespected = mx <= 18.0001;
  out.bigAngle = Math.abs(wrapPi(turnStep(0, 1000, 1 / 60, 20, 30) - 0)) < 1; // (any magnitude: 1000 rad is 1000 mod 2pi, a finite step)
  // frame-rate independence of the velocity law: 1.5 s push then 0.6 s release, each fps, distance covered
  const dist = {};
  for (const fps of [24, 30, 60, 90, 120, 144, 240]) {
    const dt = 1 / fps, o = {}; let vx = 0, vz = 0, x = 0, z = 0;
    for (let i = 0; i < Math.round(1.5 * fps); i++) { groundVel(vx, vz, 0, 5.4, dt, 'ground', o); x += o.mx * dt; z += o.mz * dt; vx = o.vx; vz = o.vz; }
    for (let i = 0; i < Math.round(.6 * fps); i++) { groundVel(vx, vz, 0, 0, dt, 'ground', o); x += o.mx * dt; z += o.mz * dt; vx = o.vx; vz = o.vz; }
    dist[fps] = z;
  }
  out.dist = dist;
  // 90% and 10% times of the curves against the brief's windows
  const t = (prof, tgt, from) => { const o = {}; let vx = 0, vz = from, tt = 0; const dt = .001; while (tt < 2) { groundVel(vx, vz, 0, tgt, dt, prof, o); vx = o.vx; vz = o.vz; tt += dt; if (tgt > 0 && vz >= .9 * tgt) return tt * 1000; if (tgt === 0 && Math.abs(vz) <= .1 * from) return tt * 1000; if (tgt < 0 && vz <= .9 * tgt) return tt * 1000; } return null; };
  out.run90 = t('ground', 5.4, 0); out.sprint90 = t('sprint', 8.9, 0); out.stop = t('ground', 0, 5.4); out.stopSprint = t('sprint', 0, 8.9); out.rev = t('ground', -5.4, 5.4); out.revSprint = t('sprint', -8.9, 8.9);
  out.cfgKeys = Object.keys(MV.cfg).sort().join();
  return out;
});
ok('yaw wrap: 3.1 -> -3.1 takes the short way up through PI', pure.piUp && pure.piEnd, pure);
ok('yaw wrap: -3.1 -> 3.1 takes the short way down', pure.piDown);
ok('wrapPi folds any angle into (-PI, PI]', JSON.stringify(pure.wrap) === JSON.stringify([0.7168, -0.7168, 3.1416, 0.5]), pure.wrap);
ok('turn cap respected and any angle magnitude is safe', pure.capRespected && pure.bigAngle);
const ds = Object.values(pure.dist);
ok('velocity law: same distance at 24/30/60/90/120/144/240 fps (analytic integration)', Math.max(...ds) - Math.min(...ds) < 1e-5, pure.dist);
ok('curve: run reaches 90% in the brief window 80-160 ms', pure.run90 >= 80 && pure.run90 <= 160, pure.run90);
ok('curve: sprint reaches 90% in 100-200 ms', pure.sprint90 >= 100 && pure.sprint90 <= 200, pure.sprint90);
ok('curve: stop to 10% in 80-170 ms (run and sprint)', pure.stop >= 80 && pure.stop <= 170 && pure.stopSprint >= 80 && pure.stopSprint <= 170, [pure.stop, pure.stopSprint]);
ok('curve: reversal to 90% in 120-240 ms (run and sprint)', pure.rev >= 120 && pure.rev <= 240 && pure.revSprint >= 120 && pure.revSprint <= 240, [pure.rev, pure.revSprint]);

// ---- 2. the real player on the test zone
await harness(page);
const R = await page.evaluate(async () => {
  const M = __M, g = __g, p = g.player, DT = 1 / 60, out = {}, SP = p.speed * p.speedK;
  const inp = await import('./js/input.js'), keys = (await import('./js/keys.js')).keys;
  out.default = __MV.MV.on;
  // input normalisation: W+D together is a unit vector, not 1.41; a stick past 1 is cut to 1; a half stick stays half
  const press = (acts) => { inp.input.keys.clear(); for (const a of acts) for (const c of keys.keysOf(a)) inp.input.keys.add(c); inp.input.stick.x = inp.input.stick.y = 0; };
  press(['up']); const m1 = inp.moveVector(); press(['up', 'right']); const m2 = inp.moveVector(); press([]); inp.input.stick.x = 1; inp.input.stick.y = 1; const m3 = inp.moveVector(); inp.input.stick.x = .5; inp.input.stick.y = 0; const m4 = inp.moveVector();
  press([]); out.norm = [Math.hypot(m1.x, m1.y), Math.hypot(m2.x, m2.y), Math.hypot(m3.x, m3.y), Math.hypot(m4.x, m4.y)].map((x) => +x.toFixed(4));
  const steady = (on, opts, dir) => { M.mv(on); M.place(); const r = M.run(90, DT, () => [dir[0], dir[1], opts]); return r[89].v; };
  // steady speeds: V2 equals the old, in a straight line, on the diagonal, at sprint and under a raised guard
  out.steady = {};
  for (const [name, opts, top] of [['run', {}, 1], ['sprint', { sprint: true }, 1.65], ['guard', { block: true }, .45]]) {
    const s = 1 / Math.SQRT2;
    out.steady[name] = { top: SP * top, off: steady(false, opts, [0, 1]), on: steady(true, opts, [0, 1]), offDiag: steady(false, opts, [s, s]), onDiag: steady(true, opts, [s, s]) };
  }
  // fps independence on the real player (V2 on and off)
  out.fps = {};
  for (const on of [true, false]) {
    const d = {};
    for (const fps of [30, 60, 120, 144]) { M.mv(on); M.place(); const dt = 1 / fps; M.run(Math.round(1.5 * fps), dt, () => [0, 1, {}]); const r = M.run(Math.round(.5 * fps), dt, () => [0, 0, {}]); d[fps] = Math.hypot(r[r.length - 1].x - M.Z.x, r[r.length - 1].z - M.Z.z); }
    out.fps[on ? 'on' : 'off'] = d;
  }
  // flag fallback = the old movement: the first frame is the full speed step, and a release stops dead
  M.mv(false); M.place(); let r = M.run(3, DT, () => [0, 1, {}]); out.offFirst = r[0].v; r = M.run(3, DT, () => [0, 0, {}]); out.offStop = r[0].v;
  M.mv(true); M.place(); r = M.run(3, DT, () => [0, 1, {}]); out.onFirst = r[0].v; out.onFirstMoved = r[0].v > 0; r = M.run(60, DT, () => [0, 1, {}]); r = M.run(3, DT, () => [0, 0, {}]); out.onStop1 = r[0].v;
  // responsiveness: displacement already in the very next frame
  // roll (a dash) and knockback are the same with V2 on or off, also out of a run
  out.roll = {}; out.knock = {};
  for (const on of [true, false]) {
    M.mv(on); M.place(); M.run(60, DT, () => [0, 1, {}]); const x0 = p.pos.x, z0 = p.pos.z;
    M.run(30, DT, (i) => i === 0 ? [0, 1, { dodge: true }] : [0, 0, {}]); out.roll[on ? 'on' : 'off'] = [p.pos.x - x0, p.pos.z - z0];
    M.place(); p.knock.set(6, 0, 3); const k0 = [p.pos.x, p.pos.z]; M.run(40, DT, () => [0, 0, {}]); out.knock[on ? 'on' : 'off'] = [p.pos.x - k0[0], p.pos.z - k0[1]];
  }
  // a roll taken from a full run must not hand its walking speed on: after the roll with no stick, she is still
  M.mv(true); M.place(); M.run(60, DT, () => [0, 1, {}]); M.run(40, DT, (i) => [0, 0, i === 0 ? { dodge: true } : {}]); r = M.run(10, DT, () => [0, 0, {}]); out.afterRoll = r.map((x) => x.v);
  // teleport / respawn: set down far away, then stick released: no glide; stick held: a start from rest (1.4 cm, not 9 cm)
  M.mv(true); M.place(); M.run(60, DT, () => [0, 1, {}]); await g.teleport(M.Z.x + 20, M.Z.z); r = M.run(3, DT, () => [0, 0, {}]); out.tpStill = r.map((x) => x.v);
  M.place(); M.run(60, DT, () => [0, 1, {}]); p.pos.x += 30; r = M.run(2, DT, () => [0, 1, {}]); out.tpHeld = r[0].v;
  M.place(M.Z.x, M.Z.z); r = M.run(2, DT, () => [0, 1, {}]); out.fresh = r[0].v;
  // a wall keeps no momentum: push into one for half a second, then free: the first free frame is a start, not a burst
  M.place(); const mb = p.moveBy; p.moveBy = () => false; M.run(30, DT, () => [0, 1, {}]); p.moveBy = mb; r = M.run(2, DT, () => [0, 1, {}]); out.wall = r[0].v;
  // a wall seam: a half-blocked step takes speed with it
  M.place(); M.run(60, DT, () => [0, 1, {}]); const mb2 = p.moveBy; p.moveBy = (dx, dz) => { mb2.call(p, dx * .2, dz * .2); return true; }; r = M.run(4, DT, () => [0, 1, {}]); p.moveBy = mb2; out.seam = r.map((x) => x.v);
  // animation: braking keeps the stride up (no frame at speed > 0.5 m/s with the legs switched off); taps do not flash idle
  M.mv(true); M.place(); M.run(60, DT, () => [0, 1, {}]); r = M.run(40, DT, () => [0, 0, {}]); out.glideNoStep = r.filter((x) => x.v > .5 && !x.mov).length; out.brakeFrames = r.filter((x) => x.mov).length;
  // lean is cosmetic: bounded, zero at rest, never moves the collider (radius, position are the walk's alone)
  M.place(); r = M.run(40, DT, () => [0, 1, {}]); const leanMax = Math.max(...r.map((x) => Math.abs(x.lean.x))); r = M.run(40, DT, () => [0, 0, {}]);
  out.lean = { max: leanMax, restX: r[39].lean.x, restZ: r[39].lean.z, radius: p.radius };
  // combat walking: attack out of a walk; the step per frame never passes the walking speed
  M.mv(true); M.place(); M.run(40, DT, () => [0, 1, {}]); r = M.run(40, DT, (i) => [0, 1, i === 0 ? { attack: true } : {}]); out.atkMax = Math.max(...r.map((x) => x.v)); out.atkTop = SP * 1.0 * 1.0;
  out.errors = 0; return out;
});
ok('stick: W+D is a unit vector (diagonal not faster), stick past 1 is cut, half stays half', R.norm[0] === 1 && R.norm[1] === 1 && R.norm[2] === 1 && R.norm[3] === .5, R.norm);
for (const [n, s] of Object.entries(R.steady)) {
  ok(`steady speed ${n}: V2 = old = the game's number`, near(s.on, s.top, s.top * .002) && near(s.off, s.top, s.top * .002), s);
  ok(`steady speed ${n}: the diagonal is as fast as straight (V2 and old)`, near(s.onDiag, s.top, s.top * .002) && near(s.offDiag, s.top, s.top * .002), [s.onDiag, s.offDiag]);
}
const spread = (d) => { const v = Object.values(d); return Math.max(...v) - Math.min(...v); };
ok('player: same distance at 30/60/120/144 fps with V2 (push 1.5 s, release 0.5 s)', spread(R.fps.on) < .01, R.fps.on);
ok('player: same distance at 30/60/120/144 fps with the old movement', spread(R.fps.off) < .01, R.fps.off);
ok('flag off restores the old movement: full step in frame one, dead stop on release', near(R.offFirst, 5.4, .05) && R.offStop === 0, [R.offFirst, R.offStop]);
ok('flag on: moves in the very next frame, and brakes smoothly instead of stopping dead', R.onFirstMoved && R.onFirst < R.offFirst && R.onStop1 > 0, [R.onFirst, R.onStop1]);
ok('roll (dash): identical distance with V2 on and off, also out of a run', near(R.roll.on[0], R.roll.off[0], .01) && near(R.roll.on[1], R.roll.off[1], .01), R.roll);
ok('knockback: identical with V2 on and off', near(R.knock.on[0], R.knock.off[0], .01) && near(R.knock.on[1], R.knock.off[1], .01), R.knock);
ok('after a roll no walking speed rides on', R.afterRoll.every((v) => v < .01), R.afterRoll);
ok('teleport: a released stick leaves her still; a held one is a start from rest', R.tpStill.every((v) => v < .01) && R.tpHeld < 1.2 && R.fresh < 1.2, [R.tpStill, R.tpHeld, R.fresh]);
ok('a wall holds no momentum', R.wall < 1.2, R.wall);
ok('a half-blocked step takes speed with it', R.seam[3] < R.seam[0] * .5 + 1, R.seam);
ok('braking keeps the stride up (no skating without steps)', R.glideNoStep === 0 && R.brakeFrames >= 4, [R.glideNoStep, R.brakeFrames]);
ok('lean is bounded, zero at rest, the collider untouched', R.lean.max > .005 && R.lean.max <= .07 + 1e-9 && Math.abs(R.lean.restX) < 1e-3 && Math.abs(R.lean.restZ) < 1e-3 && near(R.lean.radius, .45, 1e-9), R.lean);
ok('combat walk: a swing out of a walk never passes the walking speed', R.atkMax <= R.atkTop * 1.01, [R.atkMax, R.atkTop]);

// ---- 3. defaults, the query override and the dev-only lab (separate pages)
ok('V2 is on by default', R.default === true, R.default);
{
  const b = await launch(PORT, '&mv2=0&movementlab=1');
  const r = await b.page.evaluate(async () => ({ on: (await import('./js/movement.js')).MV.on, lab: !!document.getElementById('movementlab') }));
  ok('?mv2=0 turns V2 off for the page (rollback)', r.on === false, r);
  ok('?movementlab=1 opens the Movement Lab', r.lab === true);
  await b.page.evaluate(() => { document.querySelector('#movementlab [data-a=on]').click(); });
  ok('the lab\'s V2 switch flips the flag', await b.page.evaluate(async () => (await import('./js/movement.js')).MV.on === true));
  ok('lab page: no page errors', b.errors.length === 0, b.errors.slice(0, 2));
  await b.browser.close();
}
ok('a normal page has no Movement Lab', await page.evaluate(() => !document.getElementById('movementlab')));
ok('no page errors', errors.length === 0, errors.slice(0, 3));
const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`);
await browser.close(); srv.close();
process.exit(t.fail ? 1 : 0);
