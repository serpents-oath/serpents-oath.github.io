// combat93: the pure rules of js/combatcore.js (Roy's combat spec 7.1, 15): no browser, no server.
//   node tests/combat93_core.mjs
// Checks: an arc sweep finds a foe it passes between two far-apart samples (low FPS, no tunneling) exactly once; a whiff outside
// reach / behind / above finds nothing; the contact moment follows the foe's angle (edge early, centre at the hit frame); thrusts
// are narrow and reach-bound; the ledger dedupes per (event, target); windows never overlap; the broadphase grid finds what a
// linear scan finds; the visual hit-stop stays in the spec's 25-85 ms.
import * as C from '../js/combatcore.js';
let fail = 0; const ok = (name, c, info = '') => { console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  ' + JSON.stringify(info) : '')); if (!c) fail++; };
const P = { x: 0, z: 0, y: 0, facing: 0 };
const T = (x, z, o = {}) => ({ x, z, y: 0, r: .5, h: 1.8, fly: false, ...o });
const arc = { shape: 'arc', r1: 2.3, arc: 1.15, sgn: 1 };
// 1. low FPS: one sample at s = 0 and the next at s = 1 (the whole window in one step): the foe straight ahead is still found
{ const s = C.contactIn(P, T(0, 2), arc, 0, 1); ok('arc: one huge step still finds the foe it passed (no tunneling)', s > 0.3 && s < 0.7, s); }
// the same sweep in 60 steps: found in exactly one step
{ let n = 0, at = -1; for (let k = 0; k < 60; k++) { const a = k / 60, b = (k + 1) / 60, s = C.contactIn(P, T(0, 2), arc, a, b); if (s >= 0 && at < 0) { n++; at = s; } } ok('arc: 60 small steps: first contact once, at the middle (the hit frame)', n === 1 && Math.abs(at - .5) < .2, at); }
// 2. contact time follows the angle: a foe on the start side is touched early, on the far side late
{ const L = C.contactIn(P, T(-1.5, 1.5), arc, 0, 1), R = C.contactIn(P, T(1.5, 1.5), arc, 0, 1); ok('arc: the side the blade starts on is touched first', L >= 0 && R >= 0 && L < R, { L, R }); }
// 3. whiffs
ok('whiff: out of reach', C.contactIn(P, T(0, 3.4), arc, 0, 1) < 0);
ok('whiff: behind her', C.contactIn(P, T(0, -1.6), arc, 0, 1) < 0);
ok('whiff: far above (elevation band)', C.contactIn(P, T(0, 2, { y: 4 }), arc, 0, 1) < 0);
ok('flyer above: the old exemption (in reach in plan)', C.contactIn(P, T(0, 2, { y: 4, fly: true }), arc, 0, 1) >= 0);
ok('whiff: the window step before the blade arrives (s 0..0.2) does not touch the far side', C.contactIn(P, T(1.6, 1.2), arc, 0, .2) < 0);
// 4. thrust: narrow corridor, real reach, the tip reaches far foes later
{ const th = { shape: 'thrust', r1: 3.6, w: C.REACH.thrustW, arc: .55 };
  ok('thrust: a foe 1.5 m to the side at 3 m is NOT hit (no cone)', C.contactIn(P, T(1.5, 3), th, 0, 1) < 0);
  const near = C.contactIn(P, T(0, 1.2), th, 0, 1), far = C.contactIn(P, T(0, 3.5), th, 0, 1);
  ok('thrust: the tip reaches the near foe first, the far one by the hit frame', near >= 0 && far > near && far <= .5 + 1e-9, { near, far });
  ok('thrust: beyond reach misses', C.contactIn(P, T(0, 4.4), th, 0, 1) < 0); }
// 5. ledger
{ const L = new C.HitLedger(), e = {}, f = {}, ev = C.hitEventId(7, 0), ev2 = C.hitEventId(7, 1);
  ok('ledger: first contact accepted, the second blade / next frame refused', L.mark(ev, e) === true && L.mark(ev, e) === false && L.mark(ev, f) === true);
  ok('ledger: a declared second event of the move is its own', L.mark(ev2, e) === true && L.count(ev) === 2);
  L.prune(8); ok('ledger: pruned by instance', L.count(ev) === 0); }
// 6. windows
{ const M = { h: [[.15, .45], [.45, .45], [.75, .45]] }; const W = M.h.map((_, i) => C.windowOf(M, i));
  ok('windows: around each hit frame, never overlapping', W.every(([a, b], i) => a < M.h[i][0] && b > M.h[i][0] && (!i || a >= W[i - 1][1] - 1e-9)), W);
  const M2 = { h: [[.02, 1]] }; ok('windows: never before the move starts', C.windowOf(M2, 0)[0] >= 0, C.windowOf(M2, 0)); }
// 7. grid broadphase = linear scan
{ const G = new C.Grid(8), list = []; let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 400; i++) list.push({ pos: { x: rnd() * 200 - 100, z: rnd() * 200 - 100 }, radius: .5 + rnd() });
  G.build(list, 1); const out = []; let same = true;
  for (let q = 0; q < 50; q++) { const x = rnd() * 200 - 100, z = rnd() * 200 - 100, r = 5; G.query(x, z, r, out); const lin = list.filter((e) => Math.hypot(e.pos.x - x, e.pos.z - z) < r + e.radius); if (!lin.every((e) => out.includes(e))) same = false; }
  ok('grid: every foe a linear scan finds within reach is a candidate', same); }
// 8. visual hit-stop
ok('visual hit-stop in 25-85 ms', [[0, 0], [0, 1], [1, 1]].every(([f, h]) => { const s = C.visualStopFor(f, h); return s >= .025 && s <= .085; }));
ok('light < heavy <= finisher', C.visualStopFor(0, 0) < C.visualStopFor(0, 1) && C.visualStopFor(0, 1) <= C.visualStopFor(1, 1));
// 9. fan: lands at the hit frame only
{ const fan = { shape: 'fan', r1: 2.9, arc: 1.75, slam: 1.8 }; ok('fan: touches at the hit frame', C.contactIn(P, T(1, 2), fan, .4, .6) === .5 && C.contactIn(P, T(1, 2), fan, 0, .4) < 0); }
// 10. reactions (js/impact.js, spec 8): the 8.2 table, mass, anti-stunlock, poise
{ const I = await import('../js/impact.js');
  const d = (f, b, k, top) => I.familyKnock(f, b, 1, k, top);
  ok('8.2: dagger plain blow on a small foe within .03-.10 m', d('dagger', 'small', 1) >= .03 && d('dagger', 'small', 1) <= .10, d('dagger', 'small', 1));
  ok('8.2: claw < dagger < sword1 < sword2 (tops)', d('claw', 'small', 1, 1) < d('dagger', 'small', 1, 1) && d('dagger', 'small', 1, 1) < d('sword1', 'small', 1, 1) && d('sword1', 'small', 1, 1) < d('sword2', 'small', 1, 1));
  ok('8.2: shield bash top .55 m, arrow top .08 m', Math.abs(d('shield', 'small', 1, 1) - .55) < 1e-9 && Math.abs(d('arrow', 'small', 1, 1) - .08) < 1e-9);
  ok('mass: a heavy body moves .35 x, a boss / flyer / turret never', Math.abs(d('sword2', 'heavy', 1, 1) - .4 * .35) < 1e-9 && d('sword2', 'boss', 1, 1) === 0 && d('sword2', 'flyer', 1, 1) === 0 && d('shield', 'stationary', 1, 1) === 0);
  const st = {}; const f = [0, .1, .2, .3, .4].map((t) => I.stunFactor(st, t));
  ok('anti-stunlock: each stun in the window shorter, none after 3', f[0] === 1 && f[1] < 1 && f[2] < f[1] && f[3] === 0 && f[4] === 0, f);
  ok('anti-stunlock: the window clears', I.stunFactor(st, 3.5) === 1);
  const ps = {}; let broke = 0, n = 0; while (!broke && n < 200) { n++; broke = I.poiseHit(ps, 100, false, 30, I.FAMILY.dagger.poise, n * .1).broke; }
  const ps2 = {}; let n2 = 0, b2 = 0; while (!b2 && n2 < 200) { n2++; b2 = I.poiseHit(ps2, 100, false, 30, I.FAMILY.sword2.poise, n2 * .1).broke; }
  ok('poise: a great sword breaks the stance in fewer equal blows than a dagger', broke && b2 && n2 < n, { dagger: n, sword2: n2 });
  const pb = {}; let nb = 0, bb = 0; while (!bb && nb < 400) { nb++; bb = I.poiseHit(pb, 100, true, 30, I.FAMILY.claw.poise, nb * .1).broke; }
  ok('poise: a boss takes many more small claw blows to break (x3 pool)', nb > n * 2, { boss: nb, small: n });
  const pr = {}; I.poiseHit(pr, 100, false, 100, 1, 0); const before = pr.p; I.poiseHit(pr, 100, false, 0, 1, 5); ok('poise: regenerates after a pause', pr.p > before, { before, after: pr.p });
  ok('family of a style', I.familyOf('blade') === 'sword1' && I.familyOf('twohand') === 'sword2' && I.familyOf('polearm') === 'spear' && I.familyOf('dagger', 'dagger', 'KNUCKLE_CLAW') === 'claw' && I.familyOf('staff') === 'staff'); }
console.log(fail ? `\n${fail} FAILED` : '\nALL PASS'); process.exit(fail ? 1 : 0);
