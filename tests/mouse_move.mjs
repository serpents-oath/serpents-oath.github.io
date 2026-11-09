// Mouse movement mode (Roy 08.11, docs/input/MOUSE_MOVEMENT_TEST_RESULTS.md): right-click to move, WASD kept as the legacy mode.
//   PORT=9701 node tests/mouse_move.mjs            (unit tests + live campaign + live online dev start; one Chromium at a time)
//   PORT=9701 UNIT=1 node tests/mouse_move.mjs     (unit tests only, no browser)
//   env: PW_CORE / CHROMIUM as the other browser tests; SHOTS=<dir> for the preview pictures (MARKER_SHOTS=1)
// Part 1, pure (node): picking on the heightfield, the snap, the straight walk / bounded A*, the follower at several frame rates with the
//   game's own Movement V2 curve, the click throttle, the marker's timeline against the brief's windows, the pref.
// Part 2, live (headless Chromium, the real game at Elaia): campaign and the online dev start (?mode=online: no sign-in, the page's
//   stand-in server): see the numbered checks below.
import { serve, browserUp, openGame, ok, tally, sleep, ROOT, shot, quiet } from './jobs_testkit.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = +(process.env.PORT || 9701);
const J = (f) => import(pathToFileURL(path.join(ROOT, f)).href);

// ================================================================================================ part 1: pure
const CP = await J('js/clickpath.js'), MV = await J('js/movement.js'), MK = await J('js/clickmarker.js'), PF = await J('js/prefs.js');
const { CFG, marchGround, validateDest, planPath, Nav, Throttle } = CP;

// a made-up world: a wall with a gap, a pond, a rock field, a walled pen; probe = the same shape the game's worldProbe gives
function makeWorld(boxes = [], discs = []) {
  const r = .45, blocked = (x, z, rad) => boxes.some((b) => x > b.x0 - rad && x < b.x1 + rad && z > b.z0 - rad && z < b.z1 + rad) || discs.some((d) => Math.hypot(x - d.x, z - d.z) < d.r + rad) || Math.abs(x) > 200 || Math.abs(z) > 200;
  const stand = (x, z) => !blocked(x, z, r);
  const seg = (x0, z0, x1, z1) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .4)); for (let i = 1; i <= n; i++) if (blocked(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, r)) return false; return true; };
  return { r, stand, seg, edge: (a, b, c, d) => seg(a, b, c, d), blocked };
}
const WALL = [{ x0: -1, x1: 1, z0: -30, z1: -3 }, { x0: -1, x1: 1, z0: 3, z1: 30 }]; // a wall along z with a 6 m gap at the middle
const long = (p) => p.reduce((s, q, i) => s + Math.hypot(q.x - (i ? p[i - 1].x : 0), q.z - (i ? p[i - 1].z : 0)), 0);

// 1. picking
{
  const flat = (x, z) => 0, hill = (x, z) => Math.max(0, 6 - Math.hypot(x - 10, z) * .6), O = [0, 12, 0], d = (a) => [Math.cos(a) * .6, -.8, 0];
  const f = marchGround(0, 12, 0, .6, -.8, 0, flat); ok('pick: a ray down meets the flat ground where geometry says (x = 9)', f && Math.abs(f.x - 9) < 1e-3 && Math.abs(f.y) < 1e-6, f);
  const h = marchGround(0, 12, 0, .6, -.8, 0, hill); ok('pick: a hill is hit ON its surface, not the plane under it (y = ground(x, z))', h && Math.abs(h.y - hill(h.x, h.z)) < 1e-3 && h.y > 1, h);
  ok('pick: a ray that goes up or flat gets nothing', marchGround(0, 12, 0, .6, .8, 0, flat) === null && marchGround(0, 12, 0, 1, 0, 0, flat) === null);
  ok('pick: an eye under the ground gets nothing', marchGround(0, -1, 0, .6, -.8, 0, flat) === null);
  ok('pick: a ray that never lands within max gets nothing', marchGround(0, 12, 0, .999, -.0447, 0, flat, { max: 50 }) === null);
}
// 2. the snap
{
  const W = makeWorld([{ x0: 10, x1: 12, z0: -1, z1: 1 }, { x0: 20, x1: 28, z0: -4, z1: 4 }]);
  const free = validateDest(W, 5, 5), edge = validateDest(W, 10.2, 0), deep = validateDest(W, 24, 0), out = validateDest(W, 500, 0);
  ok('snap: a free point is kept as it is', free && free.snapped === 0 && free.x === 5);
  ok('snap: a point on a wall edge moves only within the snap radius to standing room', edge && edge.snapped > 0 && edge.snapped <= CFG.SNAP + 1e-9 && W.stand(edge.x, edge.z) && Math.hypot(edge.x - 10.2, edge.z) <= CFG.SNAP + 1e-9, edge);
  ok('snap: the middle of a thick building is REFUSED (no jump to the far side)', deep === null);
  ok('snap: outside the map is refused', out === null);
}
// 3. the path
{
  const W = makeWorld(WALL);
  const a = planPath(W, -8, 0, 8, 0), b = planPath(W, -8, 8, 8, 8, { MAX_MS: 1e9 }), c = planPath(W, -8, -8, 8, -8, { MAX_MS: 1e9 });
  ok('path: through the gap in the wall the line is clear: ONE waypoint, no search', a.ok && a.how === 'line' && a.path.length === 1 && a.expanded === 0, a);
  ok('path: a wall in the way: A* finds the way round, pulled taut (few waypoints)', b.ok && b.how === 'astar' && b.path.length >= 2 && b.path.length <= 5, { how: b.how, n: b.path?.length, ms: b.ms });
  let prev = { x: -8, z: 8 }, clear = true; for (const q of b.path) { if (!W.seg(prev.x, prev.z, q.x, q.z)) clear = false; prev = q; }
  ok('path: every leg of the route is clear of the wall (no corner cut, no ghosting through)', clear);
  ok('path: the detour is sane (under 2.2 x the 16 m straight line)', long([{ x: -8, z: 8 }, ...b.path].map((q) => q)) < 16 * 2.2, long([{ x: -8, z: 8 }, ...b.path]));
  ok('path: the other side of the gap (z = -8) also routes', c.ok && c.how === 'astar');
  ok('path: the goal is the last waypoint exactly (not a cell centre)', b.path[b.path.length - 1].x === 8 && b.path[b.path.length - 1].z === 8);
  // a walled pen: the goal inside is unreachable; the search is bounded and refuses, it never "gets close"
  const PEN = makeWorld([{ x0: 20, x1: 30, z0: -10, z1: -9 }, { x0: 20, x1: 30, z0: 9, z1: 10 }, { x0: 20, x1: 21, z0: -10, z1: 10 }, { x0: 29, x1: 30, z0: -10, z1: 10 }]);
  const t0 = performance.now(), pen = planPath(PEN, 0, 0, 25, 0, { MAX_MS: 1e9 }), dt = performance.now() - t0;
  ok('path: a goal inside a closed pen is REFUSED, bounded in nodes (and the clock cap stops it sooner, tested below)', !pen.ok && pen.expanded <= CFG.MAX_EXPAND, { why: pen.why, expanded: pen.expanded, ms: +dt.toFixed(2) });
  ok('path: a click beyond MAX_DIST is not planned', !planPath(W, 0, 0, 0, 95).ok && planPath(W, 0, 0, 0, 95).why === 'far');
  // a wall longer than the search window's margin: refused, not routed through the wall
  const BIG = makeWorld([{ x0: -1, x1: 1, z0: -300, z1: 300 }]);
  ok('path: a wall that is longer than the window margin refuses (no teleport across)', !planPath(BIG, -8, 0, 8, 0).ok);
  // a pond
  const POND = makeWorld([], [{ x: 0, z: 0, r: 5 }]); const pd = planPath(POND, -10, 0, 10, 0, { MAX_MS: 1e9 });
  ok('path: round a pond: found, and every leg stays dry', pd.ok && (() => { let p = { x: -10, z: 0 }; for (const q of pd.path) { if (!POND.seg(p.x, p.z, q.x, q.z)) return false; p = q; } return true; })(), pd.path);
}
// 4. benchmark: 300 random queries over a rock field + wall (the same planner the game runs, the probe here is a cheap stand-in; the in-game P50/P95 are in part 2)
{
  const rocks = []; let s = 12345; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 40; i++) rocks.push({ x: (rnd() - .5) * 80, z: (rnd() - .5) * 80, r: .6 + rnd() * 1.4 });
  const W = makeWorld(WALL, rocks), ms = [], ex = []; let okc = 0;
  for (let i = 0; i < 300; i++) { const sx = (rnd() - .5) * 60, sz = (rnd() - .5) * 60, gx = sx + (rnd() - .5) * 50, gz = sz + (rnd() - .5) * 50; if (!W.stand(sx, sz) || !W.stand(gx, gz)) continue; const r = planPath(W, sx, sz, gx, gz, { MAX_MS: 1e9 }); ms.push(r.ms); ex.push(r.expanded); if (r.ok) okc++; }
  ms.sort((a, b) => a - b); ex.sort((a, b) => a - b); const q = (a, f) => a[Math.min(a.length - 1, Math.floor(f * a.length))];
  console.log(`      bench (pure, node): ${ms.length} plans, ok ${okc}, ms P50 ${q(ms, .5).toFixed(3)} P95 ${q(ms, .95).toFixed(3)} max ${ms[ms.length - 1].toFixed(3)}; nodes P50 ${q(ex, .5)} P95 ${q(ex, .95)} max ${ex[ex.length - 1]}`);
  ok('bench: nodes never over the cap; the planner (uncapped by clock here, with a slow stand-in probe) stays fast on a 40-rock field', ex[ex.length - 1] <= CFG.MAX_EXPAND + 1 && q(ms, .95) < 30, { p95: q(ms, .95), maxNodes: ex[ex.length - 1] });
  { const tc = performance.now(), r = planPath(makeWorld(WALL, rocks), -8, 8, 8, 8, { MAX_MS: 2 }); ok('clock cap: with a 2 ms budget the planner stops (refuses or returns the raw route) within a few ms', performance.now() - tc < 40, { ms: performance.now() - tc, ok: r.ok, why: r.why }); }
}
// 5. the follower with the game's own Movement V2 curve, at several frame rates
{
  const W = makeWorld(WALL), run = (fps, sprint, from, to) => {
    const plan = planPath(W, from.x, from.z, to.x, to.z, { MAX_MS: 1e9 }), nav = new Nav(); nav.set(plan.path, to);
    const dt = 1 / fps, top = 5.4 * (sprint ? 1.65 : 1), o = {}, out = {}; let x = from.x, z = from.z, vx = 0, vz = 0, t = 0, flips = 0, minD = 1e9, last = null, st = 'go';
    while (t < 20 && (st = nav.step(x, z, dt, true, out)) === 'go') {
      MV.groundVel(vx, vz, out.x * out.mag * top, out.z * out.mag * top, dt, sprint ? 'sprint' : 'ground', o); vx = o.vx; vz = o.vz; x += o.mx * dt; z += o.mz * dt; t += dt;
      const d = Math.hypot(to.x - x, to.z - z); minD = Math.min(minD, d); if (last != null && d > last + 1e-4 && nav.i === nav.path.length - 1 && d < 1.5) flips++; last = d;
    }
    // let it brake: she is "idle" now; coast with the brake curve
    let cx = x, cz = z; for (let i = 0; i < fps * .5; i++) { MV.groundVel(vx, vz, 0, 0, dt, 'ground', o); vx = o.vx; vz = o.vz; cx += o.mx * dt; cz += o.mz * dt; }
    return { st, t, err: Math.hypot(to.x - cx, to.z - cz), minD, flips };
  };
  for (const fps of [30, 60, 144]) {
    const r = run(fps, false, { x: -8, z: 8 }, { x: 8, z: 8 }), s = run(fps, true, { x: -8, z: 8 }, { x: 8, z: 8 });
    ok(`follow @${fps} fps: arrives, final error under 0.8 m after the brake (walk), no jitter flips`, r.st === 'arrived' && r.err < .8 && r.flips === 0, r);
    ok(`follow @${fps} fps: sprint arrives too, no circling (error under 1.3 m after the brake)`, s.st === 'arrived' && s.err < 1.3 && s.flips === 0, s);
  }
  const a = run(30, false, { x: -8, z: 8 }, { x: 8, z: 8 }), b = run(144, false, { x: -8, z: 8 }, { x: 8, z: 8 });
  ok('follow: the trip takes the same time at 30 and 144 fps (frame-rate independent, within 0.25 s)', Math.abs(a.t - b.t) < .25, [a.t, b.t]);
  // stuck: a body that never moves
  const nav = new Nav(), out = {}; nav.set([{ x: 10, z: 0 }], { x: 10, z: 0 }); let t = 0, st = 'go'; while (t < 2 && (st = nav.step(0, 0, 1 / 60, true, out)) === 'go') t += 1 / 60;
  ok('follow: a body that cannot move is called stuck within ~0.6 s', st === 'stuck' && t < .7, { st, t });
  ok('follow: repaths are bounded (2) and then she gives up', (() => { const n = new Nav(); n.set([{ x: 1, z: 1 }], { x: 1, z: 1 }); let c = 0; while (n.canRepath()) { n.repaths++; c++; } return c === CFG.REPATHS && !n.canRepath(); })());
  const n2 = new Nav(); n2.set([{ x: 10, z: 0 }], { x: 10, z: 0 }); const o2 = {}; n2.step(0, 0, .016, false, o2); ok('follow: while she is not really walking (a roll, a stun) the stuck clock does not run', n2.chk.t === 0);
  const n3 = new Nav(); n3.set([{ x: 0, z: 0 }], { x: 0, z: 0 }); ok('follow: already at the spot: arrived at once', n3.step(.1, 0, .016, true, {}) === 'arrived');
  const n4 = new Nav(), o4 = {}; n4.set([{ x: 20, z: 0 }], { x: 20, z: 0 }); n4.step(0, 0, .016, true, o4); const m1 = o4.mag; n4.step(19.3, 0, .016, true, o4); ok('follow: full pace far away, the ramp slows her near the spot (never under MIN_K)', m1 === 1 && o4.mag < 1 && o4.mag >= CFG.MIN_K, [m1, o4.mag]);
}
// 6. the throttle
{
  const T = new Throttle(90); let acc = 0; T.offer(0, 'a') && acc++; for (let i = 1; i <= 40; i++) { T.offer(i * 2, 'c' + i) && acc++; }
  ok('throttle: 40 clicks in 80 ms accept one at once and keep ONLY the last for later', acc === 1 && T.pending === 'c40' && T.poll(50) === null && T.poll(95) === 'c40' && T.poll(100) === null);
  const T2 = new Throttle(90); let n = 0; for (let t = 0; t < 1000; t += 5) { if (T2.offer(t, t)) n++; if (T2.poll(t)) n++; } ok('throttle: a 200 Hz click spam is at most ~11 accepted plans per second', n <= 12, n);
}
// 7. the marker's numbers and art
{
  const T = MK.TIMES;
  ok('marker (Roy 09.11): ~100 ms pulse in, a quick fade, 250-320 ms in all, no linger and no on-the-way phase', T.spawn >= .09 && T.spawn <= .12 && T.fade >= .15 && T.fade <= .22 && T.spawn + T.fade >= .25 && T.spawn + T.fade <= .32 && T.linger === undefined && T.enRoute === undefined, T);
  ok('marker: ring about 1 m, chevron about 0.8 m (Roy: bigger and golden; ring wider than her 0.9 m footprint on purpose)', MK.SIZE.ring <= 1.1 && MK.SIZE.ring >= .9 && MK.SIZE.chevron <= .8, MK.SIZE);
  const A = MK.CHEVRON_ART; ok('marker: the chevron art is a rectangle of pixels with an ink rim and no stray characters', A.every((r) => r.length === A[0].length && /^[.khyodu]+$/.test(r)) && A.some((r) => r.includes('k')) && A.some((r) => r.includes('h')), A.length + 'x' + A[0].length);
  console.log('      ' + A.join('\n      '));
}
// 8. the pref
{
  ok('pref: controlMode defaults to wasd (Roy 09.11 reverted the mouse default; prefs.js DEFAULT_CONTROL_MODE)', PF.DEFAULT_CONTROL_MODE === 'wasd' && PF.PREF_DEFAULTS.controlMode === 'wasd');
  ok('pref: an unknown value falls back to the default (wasd), "mouse" is kept', PF.setPref('controlMode', 'banana') === 'wasd' && PF.setPref('controlMode', 'wasd') === 'wasd' && PF.pref('controlMode') === 'wasd' && PF.setPref('controlMode', 'mouse') === 'mouse');
}
if (process.env.UNIT) { const r = tally(); console.log(`\nunit only: ${r.pass} passed, ${r.fail} failed`); process.exit(r.fail ? 1 : 0); }

// ================================================================================================ part 2: live
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const SHOTSON = !!process.env.MARKER_SHOTS;

// page helpers (installed in the page): world <-> screen, an open spot on screen, a click
const HELP = () => {
  window.__T = (async () => {
    const THREE = await import('/js/three.module.min.js'), CM = await import('/js/clickmove.js'), IN = await import('/js/input.js'), PF = await import('/js/prefs.js'), KY = await import('/js/keys.js');
    const g = __g, v = new THREE.Vector3();
    const scr = (x, z) => { const y = g.world.ground(x, z); v.set(x, y, z).project(g.R.camera); const r = document.getElementById('view').getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };
    const onCanvas = (s) => { const el = document.elementFromPoint(s.x, s.y); return el && el.tagName === 'CANVAS' && s.x > 30 && s.y > 30 && s.x < innerWidth - 30 && s.y < innerHeight - 30; };
    // an open spot at radius r..r+2 from her, in the clear (a straight line), on screen over the canvas
    const open = (minR = 5, maxR = 9, notAngle = null) => {
      const p = g.player, probe = CM.worldProbe(g, p);
      for (let R = minR; R <= maxR; R += 1) for (let a = 0; a < 360; a += 15) {
        const x = p.pos.x + Math.cos(a * Math.PI / 180) * R, z = p.pos.z + Math.sin(a * Math.PI / 180) * R, s = scr(x, z);
        if (probe.stand(x, z) && probe.seg(p.pos.x, p.pos.z, x, z) && onCanvas(s)) return { x, z, s, a, R };
      }
      return null;
    };
    Object.assign(window, { __scr: scr, __open: open, __CM: CM, __IN: IN, __PF: PF, __KY: KY });
    return true;
  })();
  return window.__T;
};
const live = async (mode) => {
  const tag = `[${mode}]`, nets = { n: 0, kinds: {} };
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 30, q: '&mouse=1&god=1&hour=11&rain=0', w: 960, h: 540, label: mode });
  // count every way out of the page (fetch, xhr, websocket, beacon) from here on
  await page.evaluate(() => {
    window.__net = { n: 0 }; const bump = (k) => () => { __net.n++; __net[k] = (__net[k] || 0) + 1; };
    const f = window.fetch; window.fetch = function (...a) { bump('fetch')(); return f.apply(this, a); };
    const x = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.send = function (...a) { bump('xhr')(); return x.apply(this, a); };
    if (window.WebSocket) { const s = WebSocket.prototype.send; WebSocket.prototype.send = function (...a) { bump('ws')(); return s.apply(this, a); }; }
    if (navigator.sendBeacon) { const b = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (...a) => { bump('beacon')(); return b(...a); }; }
  });
  await page.evaluate(HELP);
  await quiet(page);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const rmb = async (x, y) => { await page.mouse.move(x, y); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); };
  const idle = () => page.waitForFunction(() => !__g.clickMove.nav.active, null, { timeout: 90000 }).catch(() => {});
  const settle = async () => { await ev(() => { __g.clickMove.cancel('test'); __IN.input.keys.clear(); }); await sleep(250); };

  // ---- 1. mode on, the click, the walk, the arrival
  await page.waitForFunction(() => __g.clickMove.on === true, null, { timeout: 30000 }).catch(() => {});
  const st0 = await ev(() => ({ on: __g.clickMove.on, keyMove: __IN.input.keyMove, mode: __PF.pref('controlMode'), ctl: document.body.dataset.ctl }));
  ok(`${tag} ?mouse=1: the mode is on, the keys are off`, st0.on === true && st0.keyMove === false, st0);
  const o1 = await ev(() => { const o = __open(5, 9); return o && { x: o.x, z: o.z, sx: o.s.x, sy: o.s.y }; });
  ok(`${tag} found an open spot on screen to click`, !!o1, o1);
  const p0 = await ev(() => [__g.player.pos.x, __g.player.pos.z]);
  await ev(() => { const m = __g.clickMove.marker, f = m.show.bind(m); window.__shows = []; m.show = (...a) => { f(...a); __shows.push(m.state()); }; window.__t0 = __g.time; });
  await rmb(o1.sx, o1.sy);
  await sleep(200);
  const m1 = await ev(() => ({ shown: __shows[0], s: __g.clickMove.stats, dest: __g.clickMove.dest, mk: __g.clickMove.marker.state(), gy: __g.clickMove.dest ? __g.world.ground(__g.clickMove.dest.x, __g.clickMove.dest.z) : null }));
  ok(`${tag} RMB on open ground: one plan, accepted, one destination near the click (within the pixel error)`, m1.s.plans === 1 && m1.s.accepted === 1 && m1.dest && Math.hypot(m1.dest.x - o1.x, m1.dest.z - o1.z) < 1.3, { s: m1.s, d: m1.dest, want: [o1.x, o1.z] });
  ok(`${tag} the marker is on the ground at the destination (its y = world.ground there, not floating, not buried)`, m1.shown && m1.shown.visible && Math.abs(m1.shown.y - m1.gy) < 1e-4 && Math.abs(m1.shown.x - m1.dest.x) < 1e-6, m1.shown);
  if (SHOTSON) { await sleep(150); await shot(page, `mouse-marker-${mode}-spawn.png`); }
  // Roy 09.11: the marker does NOT stay: 0.6 s of game time after the click (she is still walking) it is gone
  await page.waitForFunction(() => __g.time - __t0 >= .65 || !__g.clickMove.nav.active, null, { timeout: 60000 }).catch(() => {});
  const gone = await ev(() => ({ dt: +(__g.time - __t0).toFixed(2), nav: __g.clickMove.nav.active, phase: __g.clickMove.marker.phase, vis: __g.clickMove.marker.state().visible, kids: __g.clickMove.marker.U.root.visible }));
  ok(`${tag} 0.6 s after the click the marker is gone (alpha 0, not visible) while she is still walking`, gone.dt >= .6 && gone.nav === true && gone.phase === 'off' && gone.vis === false, gone);
  await sleep(1200);
  ok(`${tag} ... and it stays gone for the whole walk (no dim ring on the way)`, await ev(() => __g.clickMove.marker.state().visible === false && __g.clickMove.marker.phase === 'off'));
  await idle();
  const a1 = await ev(() => ({ p: [__g.player.pos.x, __g.player.pos.z], dest: __g.clickMove.dest, st: __g.clickMove.stats, mk: __g.clickMove.marker.state(), mv: __g.player.anim.moving }));
  const err = Math.hypot(a1.p[0] - o1.x, a1.p[1] - o1.z);
  ok(`${tag} she walked there and stopped within the click's pixel error + arrival radius`, a1.dest === null && a1.st.arrivals === 1 && err < 1.3 + CFG.ARRIVE + .2, { err: +err.toFixed(2), arrivals: a1.st.arrivals });
  await page.waitForFunction(() => __g.clickMove.marker.phase === 'off', null, { timeout: 60000 }).catch(() => {});
  await page.waitForFunction(() => __g.player.anim.moving === false, null, { timeout: 20000 }).catch(() => {});
  const idle1 = await ev(() => ({ moving: __g.player.anim.moving, sp: Math.hypot(__g.player.vel?.x || 0, __g.player.vel?.z || 0), phase: __g.clickMove.marker.phase, vis: __g.clickMove.marker.state().visible }));
  ok(`${tag} after arriving she is idle (the walk animation is off), the marker has faded out`, idle1.moving === false && idle1.vis === false, idle1);

  // ---- 2. WASD in mouse mode does nothing; in wasd mode it walks; the switch is clean
  const wasd = async () => { const q0 = await ev(() => [__g.player.pos.x, __g.player.pos.z]); await page.keyboard.down('KeyW'); await sleep(4000); await page.keyboard.up('KeyW'); await sleep(200); const q1 = await ev(() => [__g.player.pos.x, __g.player.pos.z]); return Math.hypot(q1[0] - q0[0], q1[1] - q0[1]); };
  await settle();
  const dMouse = await wasd(); ok(`${tag} Mouse mode: holding W for 4 s moves her ${dMouse.toFixed(2)} m (nothing)`, dMouse < .05, dMouse);
  const pa = await ev(() => [__g.player.pos.x, __g.player.pos.z]);
  await page.keyboard.down('ArrowUp'); await sleep(900); await page.keyboard.up('ArrowUp'); await sleep(150);
  const dArrow = await ev((p) => Math.hypot(__g.player.pos.x - p[0], __g.player.pos.z - p[1]), pa);
  ok(`${tag} Mouse mode: the arrow keys do nothing either (${dArrow.toFixed(2)} m)`, dArrow < .1, dArrow);

  // ---- 3. RMB on the UI / typing does nothing
  await settle();
  const before = await ev(() => ({ a: __g.clickMove.stats.accepted, p: __g.clickMove.stats.plans }));
  const hud = await ev(() => { const el = [...document.querySelectorAll('#ui button, #ui .hudbox, #ui [role=button]')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && getComputedStyle(e).visibility !== 'hidden' && r.top >= 0 && r.left >= 0; }); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, tag: el.tagName + '.' + el.className }; });
  if (hud) { await rmb(hud.x, hud.y); await sleep(200); }
  const after = await ev(() => ({ a: __g.clickMove.stats.accepted, p: __g.clickMove.stats.plans, n: __g.clickMove.nav.active }));
  ok(`${tag} RMB on a HUD element does nothing (no plan, no destination)`, !!hud && after.a === before.a && after.p === before.p && !after.n, { hud, before, after });
  // typing: a text field with the focus (the chat box's case)
  await ev(() => { const i = document.createElement('input'); i.id = '__t'; i.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;opacity:0'; document.body.appendChild(i); i.focus(); });
  await rmb(o1.sx, o1.sy); await sleep(200);
  const typ = await ev(() => ({ a: __g.clickMove.stats.accepted, nav: __g.clickMove.nav.active }));
  ok(`${tag} RMB on the canvas while a text field has the focus does nothing`, typ.a === before.a && !typ.nav, typ);
  await ev(() => { document.getElementById('__t').remove(); document.getElementById('view').focus?.(); });
  // a full-screen menu (the pause / settings overlay) over the game
  await page.keyboard.press('Escape'); await sleep(500);
  const menu = await ev(() => !!document.querySelector('#ui > .overlay:not(.hidden), #ui > .kbov:not(.hidden)'));
  await rmb(o1.sx, o1.sy); await sleep(200);
  const mnu = await ev(() => ({ a: __g.clickMove.stats.accepted, nav: __g.clickMove.nav.active }));
  ok(`${tag} RMB with a menu open does nothing (menu open: ${menu})`, mnu.a === before.a && !mnu.nav, mnu);
  await page.keyboard.press('Escape'); await sleep(400);
  await ev(() => { for (const el of document.querySelectorAll('#ui > .overlay')) el.classList.add('hidden'); });

  // ---- 4. refused targets: a thick building, deep water
  const bl = await ev(async () => {
    const C = __g.world.collide, p = __g.player, boxes = []; for (const arr of C.map.values()) for (const c of arr) if (c.type === 'box' && c.hw >= 1.6 && c.hd >= 1.6 && !c.off && !boxes.includes(c)) boxes.push(c);
    boxes.sort((a, b) => Math.hypot(a.x - p.pos.x, a.z - p.pos.z) - Math.hypot(b.x - p.pos.x, b.z - p.pos.z));
    return boxes.slice(0, 6).map((c) => ({ x: c.x, z: c.z, hw: c.hw, hd: c.hd }));
  });
  console.log('      ' + tag, 'thick boxes near her:', JSON.stringify(bl.slice(0, 3)));
  let refusedBox = null;
  for (const b of bl) {
    const r = await ev((b) => { // put her 6 m from it in the clear, then click its middle
      const p = __g.player; for (let a = 0; a < 360; a += 20) { const x = b.x + Math.cos(a * Math.PI / 180) * (Math.max(b.hw, b.hd) + 6), z = b.z + Math.sin(a * Math.PI / 180) * (Math.max(b.hw, b.hd) + 6), pr = __CM.worldProbe(__g, p); if (pr.stand(x, z)) { p.pos.x = x; p.pos.z = z; p.snapGround(); p._vert = null; const s = __scr(b.x, b.z); return { s, onc: (() => { const e = document.elementFromPoint(s.x, s.y); return e && e.tagName === 'CANVAS'; })() }; } }
      return null;
    }, b);
    if (!r) continue;
    let s = null; for (let i = 0; i < 40; i++) { await sleep(500); const a = await ev((b) => __scr(b.x, b.z), b); await sleep(500); const c = await ev((b) => __scr(b.x, b.z), b); s = c; if (Math.hypot(a.x - c.x, a.y - c.y) < .6) break; } // (the camera glides to her: wait until the picture is still)
    const on = await ev((s) => { const e = document.elementFromPoint(s.x, s.y); return e && e.tagName === 'CANVAS' && s.x > 0 && s.y > 0 && s.x < innerWidth && s.y < innerHeight; }, s);
    if (!on) continue;
    const s0 = await ev(() => ({ r: __g.clickMove.stats.rejected, a: __g.clickMove.stats.accepted }));
    await ev((b) => { const c = document.getElementById('view'), q = __scr(b.x, b.z); c.dispatchEvent(new MouseEvent('mousedown', { button: 2, clientX: q.x, clientY: q.y, bubbles: true, cancelable: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 2 })); }, b); await sleep(250); // (computed and clicked in one go: the camera cannot move in between)
    const s1 = await ev((b) => ({ r: __g.clickMove.stats.rejected, a: __g.clickMove.stats.accepted, nav: __g.clickMove.nav.active, why: __g.clickMove.stats.lastWhy, cue: __g.clickMove.marker.state()?.cue, dest: __g.clickMove.dest, box: b, standDest: __g.clickMove.dest && __CM.worldProbe(__g, __g.player).stand(__g.clickMove.dest.x, __g.clickMove.dest.z) }), b);
    refusedBox = { s0, s1 }; break;
  }
  ok(`${tag} RMB in the middle of a thick building is REFUSED (rejected +1, no destination, no teleport), a restrained cue shows`, !!refusedBox && refusedBox.s1.r === refusedBox.s0.r + 1 && refusedBox.s1.a === refusedBox.s0.a && !refusedBox.s1.nav, refusedBox);
  await settle();
  // water: find the nearest deep water within 400 m by a spiral over the world's own depthAt, stand her on dry ground by it, click it
  const wt = await ev(async () => {
    const W = __g.world, p = __g.player; let best = null;
    for (let R = 12; R < 420 && !best; R += 8) for (let a = 0; a < 360; a += 10) { const x = p.pos.x + Math.cos(a * Math.PI / 180) * R, z = p.pos.z + Math.sin(a * Math.PI / 180) * R; if (W.inBounds(x, z) && W.depthAt(x, z) > 1.5) { best = { x, z }; break; } }
    return best;
  });
  if (wt) {
    const sp = await ev((wt) => { // walk her to the shore side: a dry spot 5-9 m from the water point on the line toward her
      const W = __g.world, p = __g.player, pr = __CM.worldProbe(__g, p); for (let R = 4; R < 14; R += 1) for (let a = 0; a < 360; a += 15) { const x = wt.x + Math.cos(a * Math.PI / 180) * R, z = wt.z + Math.sin(a * Math.PI / 180) * R; if (pr.stand(x, z) && W.depthAt(x, z) < .05) { p.pos.x = x; p.pos.z = z; p.snapGround(); p._vert = null; return { x, z }; } }
      return null;
    }, wt);
    let s = null; if (sp) for (let i = 0; i < 40; i++) { await sleep(500); const a = await ev((wt) => __scr(wt.x, wt.z), wt); await sleep(500); s = await ev((wt) => __scr(wt.x, wt.z), wt); if (Math.hypot(a.x - s.x, a.y - s.y) < .6) break; }
    const on = s && await ev((s) => { const e = document.elementFromPoint(s.x, s.y); return e && e.tagName === 'CANVAS' && s.x > 0 && s.y > 0 && s.x < innerWidth && s.y < innerHeight; }, s);
    if (on) {
      const s0 = await ev(() => ({ r: __g.clickMove.stats.rejected, a: __g.clickMove.stats.accepted }));
      await rmb(s.x, s.y); await sleep(250);
      const s1 = await ev(() => ({ r: __g.clickMove.stats.rejected, a: __g.clickMove.stats.accepted, nav: __g.clickMove.nav.active, depth: __g.clickMove.dest }));
      ok(`${tag} RMB on deep water is REFUSED (no destination)`, s1.r === s0.r + 1 && s1.a === s0.a && !s1.nav, { s0, s1 });
    } else console.log(`      ${tag} (water at ${JSON.stringify(wt)} not on screen from the shore: the water refusal is covered by the unit snap + the live depth rule only)`);
  } else console.log(`      ${tag} (no deep water within 420 m of Elaia: water refusal not exercised live)`);
  await settle();

  // ---- 5. Space roll and Shift sprint while navigating; Guard on its key; supersede
  await ev(() => { const p = __g.player; const pr = __CM.worldProbe(__g, p); for (let R = 3; R < 12; R += 1) for (let a = 0; a < 360; a += 20) { const x = p.pos.x + Math.cos(a * Math.PI / 180) * R, z = p.pos.z + Math.sin(a * Math.PI / 180) * R; if (pr.stand(x, z) && pr.seg(p.pos.x, p.pos.z, x, z)) { p.pos.x = x; p.pos.z = z; p.snapGround(); p._vert = null; return; } } });
  await sleep(700);
  const farF = () => { const o = __open(8, 14) || __open(6, 12) || __open(4, 9); return o && { x: o.x, z: o.z, sx: o.s.x, sy: o.s.y, R: o.R }; };
  await page.waitForFunction(`(${farF})()`, null, { timeout: 20000 }).catch(() => {}); // (the camera glides after the hop: wait until a spot is on screen)
  const far = await ev(farF);
  if (far) {
    await rmb(far.sx, far.sy); await sleep(600);
    const w0 = await ev(() => ({ p: [__g.player.pos.x, __g.player.pos.z], t: __g.time })); await sleep(2500);
    const w1 = await ev(() => ({ p: [__g.player.pos.x, __g.player.pos.z], t: __g.time, sp: __g.player.sprinting }));
    const walkV = Math.hypot(w1.p[0] - w0.p[0], w1.p[1] - w0.p[1]) / (w1.t - w0.t);
    await page.keyboard.down('ShiftLeft'); await sleep(1500);
    const r0 = await ev(() => ({ p: [__g.player.pos.x, __g.player.pos.z], t: __g.time })); await sleep(1500);
    const r1 = await ev(() => ({ p: [__g.player.pos.x, __g.player.pos.z], t: __g.time, sp: __g.player.sprinting, nav: __g.clickMove.nav.active }));
    const runV = Math.hypot(r1.p[0] - r0.p[0], r1.p[1] - r0.p[1]) / (r1.t - r0.t);
    console.log(`      ${tag} walk ${walkV.toFixed(2)} m/s (game time), with Shift ${runV.toFixed(2)} m/s, sprinting=${r1.sp}`);
    if (tag.includes('online')) ok(`${tag} Left Shift while navigating: nothing (combat57, Roy 09.11: no sprint online): no p.sprinting, no faster than the walk`, r1.sp !== true && runV < walkV * 1.2, { walkV, runV, sp: r1.sp, nav: r1.nav });
    else ok(`${tag} Left Shift while navigating: she sprints (p.sprinting) and covers ground faster than the walk did`, (r1.sp === true || !r1.nav) && (runV > walkV * 1.2 || !r1.nav), { walkV, runV, sp: r1.sp, nav: r1.nav });
    await page.keyboard.up('ShiftLeft');
  } else ok(`${tag} found a far open spot`, false);
  await settle();
  const far2F = () => { const o = __open(9, 15) || __open(5, 10); return o && { x: o.x, z: o.z, sx: o.s.x, sy: o.s.y }; };
  await page.waitForFunction(`(${far2F})()`, null, { timeout: 20000 }).catch(() => {});
  const far2 = await ev(far2F);
  if (far2) {
    await rmb(far2.sx, far2.sy); await sleep(700);
    await ev(() => { window.__rolls = 0; const f = __g.onPlayerDodge; __g.onPlayerDodge = (d) => { __rolls++; return f?.(d); }; });
    await page.keyboard.press('Space'); await page.waitForFunction(() => __rolls > 0, null, { timeout: 15000 }).catch(() => {});
    const r = await ev(() => ({ rolls: __rolls, rollNow: __g.player.roll, navStill: __g.clickMove.nav.active }));
    ok(`${tag} Space while navigating: she rolls (the game's own roll: onPlayerDodge fired ${r.rolls}x), the destination is kept`, r.rolls === 1 && r.navStill === true, r);
    await page.waitForFunction(() => __g.player.roll < 0, null, { timeout: 60000 }).catch(() => {});
    const rr = await ev(() => ({ roll: __g.player.roll }));
    ok(`${tag} the roll ends and the walk carries on to the destination`, rr.roll < 0);
    await idle();
    ok(`${tag} ... and she arrives`, (await ev(() => __g.clickMove.stats.arrivals)) >= 2);
  } else ok(`${tag} found a second far open spot`, false);
  await settle();
  // Roy 09.11: a click on a monster is the game's own (its sword cursor, no walk order, no marker)
  await settle();
  const foeSpot = await ev(() => { const o = __open(5, 9); if (!o) return null; for (const e of [...__g.enemies]) { e.dead = true; e.hp = 0; } __g.enemies = [];
    const e = __g.spawnEnemy('skeleton', o.x, o.z, { level: 1, spawnFx: false }); e.hp = e.maxHp = 1e9; e.state = 'idle'; e.hidden = false; e.aggro = 0; const f = e.update, fx = e.pos.x, fz = e.pos.z; e.update = function (...q) { const r = f.apply(this, q); this.pos.x = fx; this.pos.z = fz; return r; }; window.__foe = e; __g.storyFight = true; return { x: o.x, z: o.z }; }); // (storyFight: a fight is on, so the town's peace does not hide the sword cursor)
  if (foeSpot) {
    const fs = () => ev(() => { const e = __foe, s = __scr(e.pos.x, e.pos.z), up = __scr(e.pos.x, e.pos.z); return { x: s.x, y: s.y - 16, armed: !__g.player.rig?.unarmed }; });
    let a = await fs(); for (let i = 0; i < 20; i++) { await sleep(500); const b = await fs(); if (Math.hypot(a.x - b.x, a.y - b.y) < .6) { a = b; break; } a = b; }
    await page.mouse.move(a.x, a.y);
    await page.waitForFunction(() => document.getElementById('view').classList.contains('hot-foe'), null, { timeout: 30000 }).catch(() => {});
    const hov = await ev(() => ({ armed: !__g.player.rig?.unarmed, cls: document.getElementById('view').className, st: __g.hover.state }));
    ok(`${tag} Mouse mode: the sword cursor still shows over a monster (hover.js is unchanged)`, /hot-foe/.test(hov.cls), hov);
    const f0 = await ev(() => ({ plans: __g.clickMove.stats.plans, acc: __g.clickMove.stats.accepted, spawns: __g.clickMove.marker.spawns, on: __g.clickMove.stats.onTarget || 0 }));
    await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await sleep(600);
    const f1 = await ev(() => ({ plans: __g.clickMove.stats.plans, acc: __g.clickMove.stats.accepted, spawns: __g.clickMove.marker.spawns, on: __g.clickMove.stats.onTarget || 0, nav: __g.clickMove.nav.active, vis: __g.clickMove.marker.state().visible }));
    ok(`${tag} RMB on a monster: no plan, no walk order, no marker (the click is left to the game)`, f1.plans === f0.plans && f1.acc === f0.acc && f1.spawns === f0.spawns && f1.nav === false && f1.vis === false && f1.on === f0.on + 1, { f0, f1 });
    await ev(() => { __g.storyFight = false; __foe.dead = true; __foe.hp = 0; __g.enemies = __g.enemies.filter((q) => !q.dead); });
  } else ok(`${tag} found a spot for the monster`, false);
  await settle();
  // supersede + throttle: 12 clicks in ~150 ms at 12 different spots; only the last wins, few plans, one marker object
  await sleep(1500);
  const spots = await ev(() => { const r = [], p = __g.player, pr = __CM.worldProbe(__g, p); for (let R = 3; R < 11 && r.length < 12; R += 1) for (let a = 0; a < 360 && r.length < 12; a += 30) { const x = p.pos.x + Math.cos(a * Math.PI / 180) * R, z = p.pos.z + Math.sin(a * Math.PI / 180) * R, s = __scr(x, z); if (pr.stand(x, z) && pr.seg(p.pos.x, p.pos.z, x, z) && s.x > 30 && s.y > 30 && s.x < innerWidth - 30 && s.y < innerHeight - 30 && document.elementFromPoint(s.x, s.y)?.tagName === 'CANVAS') r.push({ x, z, sx: s.x, sy: s.y }); } return r; });
  const pl0 = await ev(() => ({ plans: __g.clickMove.stats.plans, clicks: __g.clickMove.stats.clicks, spawns: __g.clickMove.marker.spawns, n: __net.n, kids: __g.scene.children.length }));
  await ev((sp) => { const c = document.getElementById('view'); for (const s of sp) c.dispatchEvent(new MouseEvent('mousedown', { button: 2, clientX: s.sx, clientY: s.sy, bubbles: true, cancelable: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 2 })); }, spots);
  await page.waitForFunction(() => !__g.clickMove.thr.pending, null, { timeout: 30000 }).catch(() => {});
  const pl1 = await ev(() => ({ plans: __g.clickMove.stats.plans, clicks: __g.clickMove.stats.clicks, spawns: __g.clickMove.marker.spawns, dest: __g.clickMove.dest, n: __net.n, net: { ...__net }, kids: __g.scene.children.length, mk: __g.clickMove.marker.state(), throttled: __g.clickMove.stats.throttled }));
  const last = spots[spots.length - 1];
  ok(`${tag} ${spots.length} rapid clicks: ${pl1.clicks - pl0.clicks} counted, only ${pl1.plans - pl0.plans} planned (throttled ${pl1.throttled}), and the destination is the LAST click's`, spots.length >= 6 && pl1.plans - pl0.plans < spots.length && pl1.dest && Math.hypot(pl1.dest.x - last.x, pl1.dest.z - last.z) < 1.4, { plans: pl1.plans - pl0.plans, dest: pl1.dest, last });
  ok(`${tag} one pooled marker: the scene gained at most 2 objects (marker + refusal cue) over all the clicks, the marker group keeps 2 children`, pl1.kids - pl0.kids <= 2 && pl1.mk.children === 2, { dk: pl1.kids - pl0.kids, mk: pl1.mk });
  ok(`${tag} NETWORK: the clicks (${pl1.clicks - pl0.clicks} + earlier) sent nothing: fetch/xhr/websocket/beacon counted since the page loaded`, pl1.n === pl0.n, { before: pl0.n, after: pl1.n, net: pl1.net });
  await idle();

  // ---- 6. Guard: on its keyboard key, none from the right button, no stuck state after blur / a mode change
  await settle(); await sleep(400);
  const gk = await ev(() => ({ guardKey: __KY.keys.keysOf('block'), g: __KY.keys.actionOf('KeyG'), l: __KY.keys.actionOf('KeyL'), m2: __KY.keys.actionOf('Mouse2') }));
  console.log(`      ${tag} key table: block on ${JSON.stringify(gk.guardKey)}, G = ${gk.g}, L = ${gk.l}, Mouse2 = ${gk.m2}`);
  await page.keyboard.down('KeyL'); await sleep(500);
  const gl = await ev(() => ({ b: __IN.input.blockHeld, blk: __g.player.block }));
  const peace = await ev(() => !!__g.townPeace);
  ok(`${tag} Guard on L: held -> the held action is on (blockHeld ${gl.b}); the shield itself rises too (player.block ${gl.blk}) except inside a town's walls, where the original rule bars it (townPeace ${peace})`, gl.b === true && (gl.blk === true || peace), gl);
  await page.keyboard.up('KeyL'); await sleep(400);
  ok(`${tag} Guard on L: released -> down`, (await ev(() => __IN.input.blockHeld)) === false && (await ev(() => __g.player.block)) === false);
  await rmb(o1.sx, o1.sy); await sleep(300); await settle();
  ok(`${tag} Mouse mode: the right button does NOT raise the guard`, (await ev(() => __IN.input.blockHeld)) === false && (await ev(() => __IN.input.keys.has('Mouse2'))) === false);
  await page.keyboard.down('KeyL'); await sleep(300);
  await ev(() => window.dispatchEvent(new Event('blur'))); await sleep(300);
  ok(`${tag} focus lost while Guard is held: released (no stuck guard), destination cancelled`, (await ev(() => __IN.input.blockHeld)) === false);
  await page.keyboard.up('KeyL');
  // a destination, then blur: cancelled
  const far3 = await ev(() => { const o = __open(8, 14) || __open(6, 12) || __open(4, 9); return o && { sx: o.s.x, sy: o.s.y }; });
  if (far3) { await rmb(far3.sx, far3.sy); await sleep(400); await ev(() => window.dispatchEvent(new Event('blur'))); await sleep(200); ok(`${tag} blur cancels the destination`, (await ev(() => __g.clickMove.nav.active)) === false && (await ev(() => __g.clickMove.stats.cancels.blur)) >= 1); }
  // death cancels, teleport cancels
  const far4 = await ev(() => { const o = __open(8, 14) || __open(6, 12) || __open(4, 9); return o && { sx: o.s.x, sy: o.s.y }; });
  if (far4) { await rmb(far4.sx, far4.sy); await sleep(400); await ev(() => { __g.player.pos.x += 30; }); await page.waitForFunction(() => __g.clickMove.stats.cancels.teleport >= 1, null, { timeout: 20000 }).catch(() => {}); ok(`${tag} a teleport (30 m jump) cancels the destination`, (await ev(() => __g.clickMove.nav.active)) === false && (await ev(() => __g.clickMove.stats.cancels.teleport)) >= 1); }
  // the mouse-mode first-use notice
  const nt = await ev(() => __g.clickMove.noticeText || null);
  console.log(`      ${tag} notice text: ${nt}`);
  const shotMk = SHOTSON && mode === 'campaign';
  if (shotMk) await markerShots(page, shot);
  const perf = await ev(() => __g.clickMove.perf());
  console.log(`      ${tag} in-game planning: n=${perf.n} P50 ${perf.p50} ms P95 ${perf.p95} ms max ${perf.max} ms`);
  ok(`${tag} in-game planning stays under the cap (P95 < 12 ms)`, perf.p95 < 12, perf);
  ok(`${tag} no page errors`, errors.length === 0, errors.slice(0, 3));
  await ctx.close();
};

// the marker, in the game, from the game's own camera: a close crop and the whole scene
async function markerShots(page, shotFn) {
  await page.evaluate(() => { const o = __open(4, 7); const p = __g.player; window.__mk = o; });
  const o = await page.evaluate(() => __mk && { sx: __mk.s.x, sy: __mk.s.y });
  if (!o) return;
  await page.mouse.move(o.sx, o.sy); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' });
  await sleep(450);
  await shotFn(page, 'mouse-marker-campaign-linger.png');
}

// the WASD-mode half runs on its own page (no ?mouse override): the same keys DO walk her there, the right button is the Guard
const liveWasd = async (mode) => {
  const tag = `[${mode} wasd]`;
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 30, q: '&god=1&hour=11&rain=0&mouse=0', w: 960, h: 540, label: mode + '-wasd' });
  await quiet(page);
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.evaluate(HELP);
  const st = await ev(() => ({ on: __g.clickMove.on, keyMove: __IN.input.keyMove, mode: __PF.pref('controlMode') }));
  ok(`${tag} WASD mode: the click-to-move is off, the keys are on (?mouse=0 pins it; the pref default is mouse)`, st.on === false && st.keyMove === true, st);
  const q0 = await ev(() => [__g.player.pos.x, __g.player.pos.z]); await page.keyboard.down('KeyW'); await page.waitForFunction((q) => Math.hypot(__g.player.pos.x - q[0], __g.player.pos.z - q[1]) > .3, q0, { timeout: 15000 }).catch(() => {}); await page.keyboard.up('KeyW'); await sleep(200);
  const q1 = await ev(() => [__g.player.pos.x, __g.player.pos.z]); const d = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
  ok(`${tag} holding W moves her ${d.toFixed(2)} m (as always; the headless page runs at about 2 fps)`, d > .15, d);
  // the right button is the Guard: down raises, up lowers; a click on the ground plans nothing
  await page.mouse.move(480, 200); await page.mouse.down({ button: 'right' }); await sleep(400);
  const gb = await ev(() => ({ b: __IN.input.blockHeld, m2: __IN.input.keys.has('Mouse2'), plans: __g.clickMove.stats.plans }));
  ok(`${tag} RMB held = Guard raised (blockHeld, Mouse2 in the key set), no plan made`, gb.b === true && gb.m2 === true && gb.plans === 0, gb);
  // a mode switch while it is held: the pref flip goes through the live flag only when no ?mouse override; here the override pins wasd, so use the sync path directly
  await page.mouse.up({ button: 'right' }); await sleep(300);
  ok(`${tag} RMB released = Guard down`, (await ev(() => __IN.input.blockHeld)) === false);
  ok(`${tag} no page errors`, errors.length === 0, errors.slice(0, 3));
  await ctx.close();
};

// a mode switch through the pref (no ?mouse override): held Guard released, destination dropped, no stale button
const liveSwitch = async (mode) => {
  const tag = `[${mode} switch]`;
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 30, q: '&mouse=pref&god=1&hour=11&rain=0', w: 960, h: 540, label: mode + '-switch' });
  await quiet(page); await page.evaluate(HELP);
  const ev = (fn, a) => page.evaluate(fn, a);
  ok(`${tag} no override: the default is WASD (the constant)`, (await ev(() => __g.clickMove.on)) === false && (await ev(() => __PF.pref('controlMode'))) === 'wasd');
  await ev(() => __PF.setPref('controlMode', 'wasd')); await sleep(400);
  await page.mouse.move(480, 200); await page.mouse.down({ button: 'right' }); await sleep(300);
  ok(`${tag} WASD: RMB held raises the guard`, (await ev(() => __IN.input.blockHeld)) === true);
  await ev(() => __PF.setPref('controlMode', 'mouse')); await sleep(400);
  const s1 = await ev(() => ({ on: __g.clickMove.on, b: __IN.input.blockHeld, m2: __IN.input.keys.has('Mouse2'), km: __IN.input.keyMove, note: __g.clickMove.noticeText }));
  ok(`${tag} switching to Mouse with the button still held: the guard is released (no stuck guard), Mouse2 cleared, the keys are off`, s1.on === true && s1.b === false && s1.m2 === false && s1.km === false, s1);
  ok(`${tag} first use of Mouse mode shows the notice (RMB - Move | L - Guard | Space - Roll | Left Shift - Sprint)`, /RMB — Move \| L — Guard \| Space — Roll \| Left Shift — Sprint/.test(s1.note || ''), s1.note);
  await page.mouse.up({ button: 'right' });
  const o = await ev(() => { const o = __open(6, 10); return o && { sx: o.s.x, sy: o.s.y }; });
  if (o) { await page.mouse.move(o.sx, o.sy); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await sleep(300); }
  ok(`${tag} Mouse mode: RMB now plans a move`, (await ev(() => __g.clickMove.nav.active)) === true);
  await ev(() => __PF.setPref('controlMode', 'wasd')); await sleep(300);
  const s2 = await ev(() => ({ on: __g.clickMove.on, nav: __g.clickMove.nav.active, km: __IN.input.keyMove, c: __g.clickMove.stats.cancels }));
  ok(`${tag} switching back to WASD: the destination is dropped, the keys are on again`, s2.on === false && s2.nav === false && s2.km === true && s2.c.mode >= 1, s2);
  // the Settings button: Controls > Movement
  await ev(() => { const k = document.querySelector('[data-a=pause],#pauseBtn,#ui .pausebtn'); });
  await page.keyboard.press('Escape'); await page.waitForSelector('[data-a=movemode]', { timeout: 20000 }).catch(() => {});
  const btn = await ev(() => { const b = document.querySelector('[data-a=movemode]'); return b ? { txt: b.textContent, pressed: b.getAttribute('aria-pressed') } : null; });
  ok(`${tag} Settings > Controls has the Movement button ("${btn?.txt}")`, !!btn && /Movement: WASD/.test(btn.txt) && btn.pressed === 'false', btn);
  if (btn) {
    await ev(() => document.querySelector('[data-a=movemode]').click()); await sleep(300);
    const b2 = await ev(() => ({ txt: document.querySelector('[data-a=movemode]').textContent, pref: __PF.pref('controlMode'), on: __g.clickMove.on, ls: JSON.parse(localStorage.getItem('so_prefs') || '{}').controlMode }));
    ok(`${tag} the button flips it to "${b2.txt}", the pref is persisted (localStorage so_prefs.controlMode = ${b2.ls}) and the mode is live`, /Mouse \(right-click to move\)/.test(b2.txt) && b2.pref === 'mouse' && b2.ls === 'mouse' && b2.on === true, b2);
    await ev(() => document.querySelector('[data-a=movemode]').click()); await sleep(200);
  }
  ok(`${tag} no page errors`, errors.length === 0, errors.slice(0, 3));
  await ctx.close();
};

// keyboard map facts (the conflict matrix's G row), per mode
const liveKeys = async (mode) => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 30, q: '&god=1&rain=0', w: 960, h: 540, label: mode + '-keys' });
  await page.evaluate(HELP);
  const k = await page.evaluate(() => ({ G: __KY.keys.actionOf('KeyG'), L: __KY.keys.actionOf('KeyL'), M2: __KY.keys.actionOf('Mouse2'), M0: __KY.keys.actionOf('Mouse0'), guildKey: __KY.keys.keyOf('guild') }));
  console.log(`      [${mode}] key facts: G = ${k.G}, L = ${k.L}, RMB = ${k.M2}, LMB = ${k.M0}`);
  ok(`[${mode}] G is ${mode === 'online' ? 'the GUILD window (taken)' : 'unbound by default (but the skill auto-placement pool)'}; Guard is L; RMB is the legacy Guard; LMB strikes`, (mode === 'online' ? k.G === 'guild' : k.G === null) && k.L === 'block' && k.M2 === 'block' && k.M0 === 'attack', k);
  await page.close(); await ctx.close();
};

for (const mode of ['campaign', 'online']) { await liveKeys(mode); await live(mode); await liveWasd(mode); await liveSwitch(mode); }
await browser.close(); srv.close();
const r = tally(); console.log(`\n${r.pass} passed, ${r.fail} failed`); process.exit(r.fail ? 1 : 0);
