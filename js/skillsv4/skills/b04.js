// SKILLS V4, batch 4: archer jobs 4-5. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-064 SKL-065 SKL-066 SKL-067 SKL-068 SKL-069 SKL-070 SKL-071 SKL-072 SKL-073 SKL-074 SKL-075 SKL-076 SKL-077 SKL-078 SKL-079
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11: "pay attention to the small details ... impressive and precise. Remember the optimisation." Jobs 4-5 are the top of
// the game, so they read GRANDER than job 3 (b03.js) through bigger single pieces and staged build-ups, not more pieces:
//   job 4 Star Prophet (150-199, deep blue and star-white)   068 Orbiting Bolts  065 Celestial Quiver  067 Orion's Eye
//         069 Fatepiercer  070 Eclipse Field  066 Nebula Snare  064 Constellation Lock  071 Orion's Hunt (ultimate IV)
//   job 5 Eye of Apollo (200-250, sun gold)                  072 Sunlance Arrow  073 Thousand Suns  074 Apollo's Sight
//         077 Mythic Precision  078 Sunspot Brand  075 Daybreak Trap  076 Dawnfall  079 Apollo's Last Sunrise (ultimate V)
// Categories as decisions.js fixes them: Fatepiercer a STRIKE, Constellation Lock a DEBUFF, Thousand Suns an AOE.
// The review's pairs (skills-v4-review.md 4), made apart in what they do and how they look:
//   Thousand Suns / Dawnfall     one small sun over a circle sheds dozens of light needles in six quick waves (every foe inside,
//                                every wave) / four bands of arrows march AWAY from her, near to far, each foe struck once by its
//                                band, a golden dawn line lighting each band before it falls
//   Hunter's Eye / Orion's Eye / Apollo's Sight   +15% crit always, a green eye (b03) / +35% crit on ELITES AND BOSSES only, the
//                                three belt stars aligning over her / her next FIVE skill blows crit for sure (10 s), a sun-eye
//                                and five gold pips that go out one by one
//   Orion's Eye / Mythic Precision   a crit CHANCE on every elite and boss / a sure +35% DAMAGE on ONE foe she brands, the
//                                strongest near her (a boss first), a laurel reticle over it
//
// Helpers come from b03.js (pv, fl, tr, fly, overFoe ... the kit's candidates); the state below follows b03's installer.
// Performance (Roy 14.11): looks only from c.kit and pooled models (no material or geometry made per cast), nothing allocated
// per frame; measured GL draws in tests/skillsv4_b04.mjs (<= 3 a skill, <= 6 an ultimate at its peak).
import { runStd } from '../../skillstd.js';
import { tierOf } from '../../skillcore.js';
import { trap, pull } from '../prims.js';
import { glowDot, groundLight, withAura } from './b03.js';
import { glowBeam } from '../glow.js';
import { SMOOTH } from '../../skillkit.js';
import { play, alive, at, chest, bow, gy, now, pv, fade, flG as fl, trG as tr, flyG as fly, overFoe, TWANG, THUD, ARROW, NEEDLE, BEAM, voxelTwin, vs, steps, burst, fx2dMotif, TWIN, kflashR } from './b03.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });

// ------------------------------------------------------------------------------------------------ the state (b03's pattern)
// What the core has no field for (CANDIDATES FOR THE CORE): Orion's Eye's crit on elites and bosses, Apollo's Sight's sure crits,
// Mythic Precision's branded foe, Eclipse Field's darkened foes, Sunspot Brand's count. Time-based, read where a blow is weighed
// (g.hitEnemy: her skills; g.basicHit: her arrows), so a cut or cancelled cast never leaves anything on.
export const B04_STATE = { inst: null, orionUntil: 0, orionCrit: .35, sightUntil: 0, sightLeft: 0, mythE: null, mythUntil: 0, mythAdd: .35, eclAdd: .15 };
const ST = B04_STATE;
// what a blow of hers on e gets now: { mul, crit } (consume: a sure crit of Apollo's Sight is spent)
export function b04Mods(g, e, skill, consume) {
  const t = now(g); let mul = 1, crit = 0;
  if (!e) return { mul, crit };
  if (e === ST.mythE && t < ST.mythUntil && !e.dead) mul *= 1 + ST.mythAdd;
  if ((e._b04Ecl || 0) > t) mul *= 1 + ST.eclAdd;
  if (t < ST.orionUntil && tierOf(e) !== 'normal') crit += ST.orionCrit;
  if (skill && t < ST.sightUntil && ST.sightLeft > 0) { crit += 1; if (consume) ST.sightLeft--; }
  return { mul, crit };
}
function install(g) {
  if (ST.inst === g) return; ST.inst = g;
  const wrap = (k, skill) => { const f0 = g[k]; if (typeof f0 !== 'function') return; g[k] = (e, mul, heavy, from, extra) => {
    if (e?._b04Spot && e._b04Spot.until > now(g)) e._b04Spot.n++; // (Sunspot Brand counts her blows on it)
    const m = b04Mods(g, e, skill, true);
    return f0(e, mul * m.mul, heavy, from, m.crit ? { ...(extra || {}), critAdd: ((extra && extra.critAdd) || 0) + m.crit } : extra);
  }; };
  wrap('hitEnemy', true); wrap('basicHit', false);
}

// ------------------------------------------------------------------------------------------------ masks (generated once)
// a radial mask: fn(distance, angle, x, y) -> a palette letter or null
function radial(R, fn) { const rows = []; for (let y = -R; y <= R; y++) { let s = ''; for (let x = -R; x <= R; x++) s += fn(Math.hypot(x, y), Math.atan2(y, x), x, y) || '.'; rows.push(s); } return rows; }
const near = (a, n, w) => { const s = TAU / n, d = ((a % s) + s) % s; return Math.min(d, s - d) < w; };
// stars [x, y, big] joined by faint lines (Orion)
function constellation(W, H, stars, links) {
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const put = (x, y, ch) => { if (x >= 0 && y >= 0 && x < W && y < H && (g[y][x] === '.' || ch !== 'L')) g[y][x] = ch; };
  for (const [a, b] of links) { const [x0, y0] = stars[a], [x1, y1] = stars[b], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 1; i < n; i++) put(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 'L'); }
  for (const [x, y, big] of stars) { if (big) { put(x - 1, y, 'S'); put(x + 1, y, 'S'); put(x, y - 1, 'S'); put(x, y + 1, 'S'); } put(x, y, 'C'); }
  return g.map((r) => r.join(''));
}
// her area's edge for the big sun telegraphs (v4look B: kit.telegraph's rune ring at the full radius drew its runes as big
// squares): her rune ring at half the radius and a smooth bright edge ring of ticks at the radius, closing in by the impact
const EDGE_V = (col) => (B) => { const T = steps(col, 4, '#fffbe8'); B.ring(0, 0, .97, 1, T[2], T[3], 0, Math.PI * 2, 96); B.ring(0, 0, .92, .945, T[1], T[2], 0, Math.PI * 2, 96);
  for (let i = 0; i < 24; i++) B.ray(0, 0, i / 24 * Math.PI * 2, .965, .88, .035, T[2], T[3]); };
function sunEdge(c, pt, R, col, life) {
  c.kit.runeRing(pt, { r: R * .5, life, color: col });
  const m = vs('edge' + col, EDGE_V(col), { flat: true, lift: .12, order: 5 }), mi = m.userData.inner;
  m.position.set(pt.x, gy(c, pt.x, pt.z, pt.y ?? c.p.pos.y) + .08, pt.z);
  return c.kit.add(m, life, (e, k) => { mi.scale.setScalar(R * (.75 + .25 * (1 - (1 - Math.min(1, k * 1.2)) ** 2))); mi.rotation.z = e.t * .3; fade(m, Math.min(1, e.t * 6) * (k > .9 ? (1 - k) / .1 : 1)); });
}
const STAR = ['...W...', '...W...', '..WBW..', 'WWBBBWW', '..WBW..', '...W...', '...W...'];
const STAR_PAL = { W: '#f4f8ff', B: '#8ab0ff' };
const GSTAR_PAL = { W: '#fff4c0', B: '#ffb020' };
const ASTRAL = { F: '#8ab0ff', S: '#e8f0ff', H: '#ffffff' };
const GOLD = { F: '#ff9a2a', S: '#ffd24a', H: '#fff8e0' };
// Orion the hunter, his club raised and his bow drawn
const ORION = constellation(23, 31, [[11, 3, 1], [6, 9, 1], [15, 8, 1], [9, 16, 1], [11, 15, 1], [13, 14, 1], [15, 27, 1], [6, 28, 1], [19, 6, 0], [20, 1, 1], [22, 6, 0], [20, 11, 1], [3, 6, 0], [4, 1, 1]],
  [[0, 1], [0, 2], [1, 3], [2, 5], [3, 4], [4, 5], [3, 7], [5, 6], [2, 8], [9, 10], [10, 11], [9, 11], [1, 12], [12, 13]]);
const ORION_PAL = { C: '#ffffff', S: '#bcd4ff', L: '#4a6ae8' };
const SUN = radial(7, (d, a) => (d <= 2.6 ? 'C' : d <= 4.4 ? 'Y' : d <= 5.1 ? 'O' : d <= 7.2 && near(a, 12, .16) ? 'R' : null));
const SUN_PAL = { C: '#fffbe8', Y: '#ffd24a', O: '#ff9a2a', R: '#ffe070' };
const ECLIPSE = radial(8, (d, a) => (d <= 4.6 ? 'K' : d <= 5.6 ? 'C' : d <= 8.2 && near(a, 16, .12) ? 'B' : null));
const ECLIPSE_PAL = { K: '#08061a', C: '#eef2ff', B: '#7a8aff' };
const NEBULA = radial(8, (d, a, x, y) => { if (d > 8.3) return null; if (d < 1.5) return 'W'; const arm = (((a - d * .62) % PI) + PI) % PI; if (arm < .5) return d < 5 ? 'B' : 'P'; return ((x * 7 + y * 13) & 15) === 0 ? 'S' : null; });
const NEBULA_PAL = { W: '#f0e8ff', B: '#5a7aff', P: '#9a5ae8', S: '#ffffff' };
const SPOT = radial(5, (d, a) => (d <= 1.5 ? 'K' : d <= 2.6 ? 'O' : d <= 3.5 ? 'Y' : d <= 5.2 && near(a, 8, .14) ? 'Y' : null));
const SPOT_PAL = { K: '#2a0c00', O: '#ff6a1a', Y: '#ffd24a' };
const RETICLE = radial(8, (d, a, x, y) => (d >= 5.4 && d <= 6.4 ? 'G' : (x === 0 || y === 0) && d >= 2.6 && d < 5.4 ? 'W' : d > 6.4 && d <= 7.8 && y > 1 && ((x + y) & 1) === 0 ? 'L' : null));
const RETICLE_PAL = { G: '#ffcf4a', W: '#fff8e0', L: '#c8d84a' };
const SUNEYE = ['......Y......', '.Y....Y....Y.', '..Y.GGGGG.Y..', '..GGWWWWWGG..', '.GWWWOOOWWWG.', 'GWWWOOKOOWWWG', '.GWWWOOOWWWG.', '..GGWWWWWGG..', '..Y.GGGGG.Y..', '.Y....Y....Y.', '......Y......'];
const SUNEYE_PAL = { G: '#c87a1a', W: '#fff4c0', O: '#ffb020', K: '#3a1a00', Y: '#ffe060' };
// the great sun bow, upright, its string on the left
const SUNBOW = (() => { const W = 25, H = 41, g = Array.from({ length: H }, () => Array(W).fill('.'));
  for (let y = 0; y < H; y++) { const x = Math.round(17 - .032 * (y - 20) ** 2); for (const dx of [-1, 0, 1]) { const xx = x + dx; if (xx >= 0 && xx < W) g[y][xx] = dx === 1 ? 'O' : 'G'; } if (y > 0 && y < H - 1) g[y][3] = 'W'; }
  for (let y = 17; y <= 23; y++) for (let x = 16; x <= 19; x++) g[y][x] = 'D';
  return g.map((r) => r.join('')); })();
const SUNBOW_PAL = { G: '#ffd24a', O: '#ffb020', W: '#fff8e0', D: '#c87a1a' };
const LANCE = ['.........................HH...', 'FF.......................HHH..', 'FFFSSSSSSSSSSSSSSSSSSSSSSHHHHW', 'FF.......................HHH..', '.........................HH...'];
const LANCE_PAL = { H: '#fff4c0', S: '#ffcf4a', F: '#ff8a2a', W: '#ffffff' };
const PILLAR = Array(16).fill('YWWY');
const PILLAR_PAL = { Y: '#ffd24a', W: '#fffbe8' };
const BAND = ['YYYYYYYYYYYYYYYY', 'YYYYYYYYYYYYYYYY', 'YYYYYYYYYYYYYYYY'];

// ------------------------------------------------------------------------------------------------ the props, smooth (v4look B)
// Roy 17.11 ("keep the line of the skills from before v4"): every mask above has a smooth twin (b03.js vgeo builders, unit size:
// -1..1 over the mask's longer side), drawn by voxelTwin (b03.js: pv's drop-in, same size and flags), so the casts keep their flight
// and timing and only their look changes: the suns, the eclipse, the nebula, Orion, the bow are round stepped shapes now.
const STAR_V = (P) => (B) => { B.star(0, 0, 4, 1, .26, P.B, P.W); B.star(0, 0, 4, .5, .16, P.W, P.B, PI / 4); B.disc(0, 0, .2, ['#ffffff'], 10); };
const SUN_V = (P) => (B) => { for (let i = 0; i < 12; i++) B.ray(0, 0, i / 12 * TAU, .6, i % 2 ? .86 : 1.02, .3, P.O, P.R); B.disc(0, 0, .72, [P.O, P.Y, P.Y, P.C, P.C], 32); };
const ECLIPSE_V = (P) => (B) => { for (let i = 0; i < 16; i++) B.ray(0, 0, i / 16 * TAU, .6, .9, .12, P.B, P.C); B.ring(0, 0, .56, .7, P.C, '#ffffff', 0, TAU, 40); B.ring(0, 0, .7, .76, P.B, P.B, 0, TAU, 40); B.disc(0, 0, .57, [P.K], 32); };
const NEBULA_V = (P) => (B) => {
  for (const s of [0, PI]) for (let i = 0; i < 16; i++) { const t = i / 15, a = s + t * 3.4, r = .14 + t * .84; B.disc(Math.cos(a) * r, Math.sin(a) * r, .2 * (1 - t * .55), [t < .5 ? P.B : P.P, t < .45 ? '#9ab0ff' : '#c08aff'], 10); }
  for (let i = 0; i < 7; i++) { const a = i * 2.4, r = .35 + (i % 3) * .22; B.star(Math.cos(a) * r, Math.sin(a) * r, 4, .09, .03, P.S, P.S); }
  B.disc(0, 0, .2, [P.B, P.W, '#ffffff'], 14);
};
const SPOT_V = (P) => (B) => { for (let i = 0; i < 8; i++) B.ray(0, 0, i / 8 * TAU + PI / 8, .55, 1.02, .24, P.O, P.Y); B.disc(0, 0, .7, [P.Y, P.O, P.O, P.K, P.K], 28); };
const LAUREL_V = (P) => (B) => {
  B.ring(0, 0, .66, .8, P.G, '#fff2b0', 0, TAU, 40); for (let i = 0; i < 4; i++) B.ray(0, 0, i * PI / 2, .64, .3, .14, P.G, P.W);
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const a = -PI / 2 + s * (.35 + i * .3), x = Math.cos(a) * .9, y = Math.sin(a) * .9; B.ray(x, y, a + s * 1.9, 0, .26, .13, P.L, '#e8f08a'); }
};
const SUNEYE_V = (P) => (B) => { for (let i = 0; i < 8; i++) B.ray(0, 0, i / 8 * TAU, .78, 1.02, .16, P.Y, '#fff8d8'); B.disc(0, 0, .74, [P.G, P.W, P.W], 28, .52); B.disc(0, 0, .3, [P.G, P.O, P.O, '#ffe090'], 20, .98); B.disc(0, 0, .11, [P.K], 10, 1.25); B.disc(-.08, .1, .05, ['#ffffff'], 8); };
// Apollo's great bow, upright, its string on the left (G limb, O its edge, W string, D grip)
const SUNBOW_V = (P) => (B) => { const w = (t) => .55 + .45 * Math.sin(PI * t); B.ring(-.5, 0, .9, 1.06, P.O, P.G, -1.22, 1.22, 28, w); B.ring(-.5, 0, .96, 1.0, '#fff8e0', '#fff8e0', -1.15, 1.15, 28); B.seg(-.16, .94, -.16, -.94, .03, .03, P.W, P.W); B.disc(.5, 0, .1, [P.D, P.O], 10, 1.8); };
const LANCE_V = (P) => (B) => { for (const pl of ['xy', 'xz']) { B.plane(pl); B.seg(-1, 0, .62, 0, .1, .1, P.F, P.S); B.seg(-.95, 0, .6, 0, .05, .05, P.H, P.H); B.tri(.55, .2, P.S, 1.02, 0, P.W, .55, -.2, P.S); B.tri(.58, .1, P.H, 1.02, 0, P.W, .58, -.1, P.H); B.poly([[-.8, 0], [-1, .16], [-1.04, .12], [-.92, 0]], P.F); B.poly([[-.8, 0], [-.92, 0], [-1.04, -.12], [-1, -.16]], P.F); } B.plane('xy'); };
const PILLAR_V = (P) => (B) => { B.seg(0, -1, 0, 1, .5, .5, P.Y, P.Y); B.seg(0, -1, 0, 1, .32, .32, P.W, P.W); B.seg(0, -1, 0, 1, .14, .14, '#ffffff', '#ffffff'); };
const BAND_V = (P) => (B) => { const T = steps(P.Y, 3); B.seg(-1, 0, 1, 0, .375, .375, T[0], T[0]); B.seg(-1, 0, 1, 0, .22, .22, T[1], T[1]); B.seg(-1, 0, 1, 0, .08, .08, T[2], T[2]); };
// Orion: his stars (four-pointed, the big ones larger) joined by thin lines of starlight, on the mask's own grid
const ORION_STARS = [[11, 3, 1], [6, 9, 1], [15, 8, 1], [9, 16, 1], [11, 15, 1], [13, 14, 1], [15, 27, 1], [6, 28, 1], [19, 6, 0], [20, 1, 1], [22, 6, 0], [20, 11, 1], [3, 6, 0], [4, 1, 1]];
const ORION_LINKS = [[0, 1], [0, 2], [1, 3], [2, 5], [3, 4], [4, 5], [3, 7], [5, 6], [2, 8], [9, 10], [10, 11], [9, 11], [1, 12], [12, 13]];
const ORION_V = (P) => (B) => {
  const xy = ([x, y]) => [(x - 11) / 15.5, (15 - y) / 15.5];
  for (const [a, b] of ORION_LINKS) { const [x0, y0] = xy(ORION_STARS[a]), [x1, y1] = xy(ORION_STARS[b]); B.seg(x0, y0, x1, y1, .035, .035, P.L, P.L); }
  for (const s of ORION_STARS) { const [x, y] = xy(s), r = s[2] ? .16 : .1; B.star(x, y, 4, r, r * .3, P.S, P.C); B.disc(x, y, r * .35, ['#ffffff'], 8); }
};
for (const [m, v] of [[STAR, STAR_V], [SUN, SUN_V], [ECLIPSE, ECLIPSE_V], [NEBULA, NEBULA_V], [SPOT, SPOT_V], [RETICLE, LAUREL_V], [SUNEYE, SUNEYE_V], [SUNBOW, SUNBOW_V], [LANCE, LANCE_V], [PILLAR, PILLAR_V], [BAND, BAND_V], [ORION, ORION_V]]) TWIN.set(m, [v, 1]);

// ------------------------------------------------------------------------------------------------ small local helpers
// a pooled thin bar from a to b (a thread of light): BEAM laid along +z, stretched to the length
function thread(c, key, pal, px, a, b, life, o = {}, mk = voxelTwin) {
  const m = mk(key, BEAM, pal, { z: true, px, opacity: o.opacity ?? .9 }), len0 = 16 * px;
  const kit = o.raw ? c.kit.raw : c.kit;
  return kit.add(m, life, (e, k) => {
    const A = typeof a === 'function' ? a() : a, B = typeof b === 'function' ? b() : b; if (!A || !B) return false;
    m.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); m.lookAt(B.x, B.y, B.z);
    m.scale.set(1, 1, Math.max(.05, Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) / len0));
    fade(m, Math.min(1, e.t / .08) * (k > .75 ? (1 - k) / .25 : 1));
  });
}
// a flat ground band from her along f (a line's telegraph, Dawnfall's dawn line): BAND laid flat, its long side along f
function band(c, key, pal, x, z, y, f, len, w, life, o = {}, mk = voxelTwin) {
  if (SMOOTH.on && mk === voxelTwin) { const dx = Math.sin(f) * len / 2, dz = Math.cos(f) * len / 2; // (Phase C: a flat band of soft light, was a stepped strip)
    glowBeam(c, { x: x - dx, y: y + .08, z: z - dz }, { x: x + dx, y: y + .08, z: z + dz }, { flat: true, w, color: pal.Y, life, light: false, sparks: false }); return null; }
  const px = .1, m = mk(key, BAND, pal, { flat: true, px, opacity: o.opacity ?? .55 });
  m.position.set(x, y + .08, z); m.rotation.y = f - PI / 2; m.scale.set(len / (16 * px), 1, w / (3 * px));
  return c.kit.add(m, life, (e, k) => { fade(m, (o.opacity ?? .55) * Math.min(1, e.t / .12) * (k > .8 ? (1 - k) / .2 : 1) * (o.pulse ? .75 + .25 * Math.sin(e.t * 16) : 1)); });
}
// (the voxel thread and band as they were before v4look B, for batch 8, which imports them: b08.js)
const threadVox = (c, key, pal, px, a, b, life, o = {}) => thread(c, key, pal, px, a, b, life, o, pv);
const bandVox = (c, key, pal, x, z, y, f, len, w, life, o = {}) => band(c, key, pal, x, z, y, f, len, w, life, o, pv);
// a model that faces the camera, held at a point
const face = (obj, cam) => { if (cam) obj.quaternion.copy(cam.quaternion); };
const head = (p, y = 2.4) => ({ x: p.pos.x, y: p.pos.y + y, z: p.pos.z });
const rnd = (a, b) => a + Math.random() * (b - a);
// a point inside a circle (r) round ctr, on the ground
const inCircle = (c, ctr, R) => { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * R, x = ctr.x + Math.sin(a) * r, z = ctr.z + Math.cos(a) * r; return { x, y: gy(c, x, z, ctr.y), z }; };

// ------------------------------------------------------------------------------------------------ shared sounds
const CHIME = (f, v = .05, d = .5) => (A, t) => { A.tone(t, { w: 'triangle', f, a: .004, d, v }); A.tone(t + .01, { w: 'sine', f: f * 2, a: .004, d: d * .7, v: v * .5 }); };
const SWELL = (f0, f1, d, v = .06) => (A, t) => { A.tone(t, { w: 'sawtooth', fc: [[0, f0], [d, f1]], a: d * .6, d, v, filt: ['lowpass', 1600] }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 500], [d, 2400]], a: d * .5, d, v: v * 1.2 }); };
const BOOM = (v = .8) => (A, t) => { A.tone(t, { fc: [[0, 120], [.35, 40]], a: .002, d: .4, v }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .4, v }); };

// ------------------------------------------------------------------------------------------------ the skills
export default withAura({
  // ================================================================ job 4 · Star Prophet
  // ---- Orbiting Bolts (STRIKE, 150): three star bolts wheel round her twice, then each flies at one of the three nearest foes
  'SKL-068': {
    e: { tgt: 'around', radius: 10, cap: 3, los: true, anim: 'summon', dur: .9, el: 'celestial', tags: ['physical', 'arrow', 'orbit', 'multi'],
      hits: [{ at: .82, beu: 2.21 }], cost: 26, cd: 4,
      desc: L('שלושה בריחי כוכבים מסתובבים סביבך פעמיים, ואז כל אחד עף אל אחד משלושת האויבים הקרובים ב-10 מטרים.', 'Three star bolts wheel round you twice, then each flies at one of the three nearest foes within 10 m.', 'Tres saetas de estrella giran dos veces a tu alrededor y luego cada una vuela hacia uno de los tres enemigos más cercanos a 10 m.') },
    run(c) {
      const p = c.p, N = 3, bolts = [];
      play('sv4_068_spin', .8);
      c.kit.shock(p.pos, { color: '#6a8aff', r0: .4, r1: 1.8, life: .4 });
      for (let j = 0; j < N; j++) {
        const m = voxelTwin('b068', ARROW, ASTRAL, { z: true, px: .12 }); bolts[j] = m;
        c.kit.add(m, .62, (e) => { const a = e.t * 11 + j * TAU / N, r = 1.15 - e.t * .25, y = p.pos.y + 1.2 + Math.sin(e.t * 9 + j) * .15;
          m.position.set(p.pos.x + Math.sin(a) * r, y, p.pos.z + Math.cos(a) * r); m.lookAt(p.pos.x + Math.sin(a + .3) * r, y, p.pos.z + Math.cos(a + .3) * r); });
      }
      c.at(.63, null, () => {
        const fs = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: c.e.radius, cap: N }); play('sv4_068_loose');
        for (let j = 0; j < N; j++) {
          const f = fs.length ? fs[j % fs.length] : null, a = { x: p.pos.x + Math.sin(j * TAU / N) * .9, y: p.pos.y + 1.3, z: p.pos.z + Math.cos(j * TAU / N) * .9 };
          const b = f ? chest(f) : at(p, p.facing + (j - 1) * .3, 9, 1.2), m = voxelTwin('b068', ARROW, ASTRAL, { z: true, px: .12 });
          fly(c, m, a, b, .18, { h: .5, gc: '#6a7aff', gs: .45 }); tr(c, () => (m.parent ? m.position : null), { color: '#bcd4ff', size: .07, life: .22, dur: .2, every: .01, gc: '#8a7aff', gs: .6 });
        }
      });
      runStd(c, { impact(c, h, ctr, foes) { for (const f of foes) fl(c, chest(f), { color: '#d8e4ff', r: 1, life: .15 }); if (foes.length) play('sv4_068_hit'); } });
    },
    sfx: {
      sv4_068_spin: { rv: .3, f(A, t) { for (let i = 0; i < 4; i++) A.nz(t + i * .14, { type: 'bandpass', q: 6, fc: [[0, 1800], [.12, 3200]], a: .02, d: .12, v: .08 }); CHIME(880, .03)(A, t); } },
      sv4_068_loose: { rv: .2, f(A, t) { TWANG(560, .25)(A, t); TWANG(620, .2)(A, t + .02); TWANG(700, .18)(A, t + .04); } },
      sv4_068_hit: { rv: .2, f(A, t) { THUD(.4)(A, t); CHIME(1320, .03, .25)(A, t); } },
    },
  },

  // ---- Celestial Quiver (BUFF, 156): seven astral arrows fan out behind her like a peacock's crown, then sweep into her quiver:
  // her attack speed +20% for 15 s
  'SKL-065': {
    e: { tgt: 'self', anim: 'summon', dur: .8, el: 'celestial', tags: ['buff', 'haste'], buff: { atkSpeed: .2, dur: 15, group: 'arc_quiver', rank: 1 }, cost: 30, cd: 30,
      desc: L('שבעה חצים אסטרליים נפרשים מאחוריך כמו כתר ונאספים לאשפה: מהירות ההתקפה עולה ב-20% למשך 15 שניות.', 'Seven astral arrows fan out behind you like a crown and sweep into your quiver: your attack speed rises by 20% for 15 s.', 'Siete flechas astrales se despliegan tras de ti como una corona y entran en tu carcaj: tu velocidad de ataque sube un 20 % durante 15 s.') },
    run(c) {
      const p = c.p, N = 7;
      play('sv4_065_fan', .8);
      for (let j = 0; j < N; j++) {
        const m = voxelTwin('q065', ARROW, ASTRAL, { z: true, px: .1 }), s = (j - (N - 1) / 2) * .32;
        c.kit.add(m, .85, (e) => {
          const back = p.facing + PI, up = Math.min(1, e.t / .3), sweep = Math.max(0, (e.t - .55) / .25), r = (1.25 - sweep * 1.0) * (.6 + .4 * up);
          const a = back + s * (1 - sweep), y = p.pos.y + 1.1 + (1.2 + Math.cos(s * 2) * .4) * up * (1 - sweep * .6);
          const x = p.pos.x + Math.sin(a) * r * .55, z = p.pos.z + Math.cos(a) * r * .55;
          m.position.set(x, y - .9 * (1 - up), z); m.lookAt(x + Math.sin(a) * .3, y + 1.6, z + Math.cos(a) * .3); // (points up and out, fanned)
          fade(m, Math.min(1, e.t / .12) * (1 - sweep * .8));
        });
      }
      runStd(c, { buffAt: .55, buff(c) {
        (SMOOTH.on ? glowRing(c, p.pos, { color: '#8ab0ff', r0: .4, r: 2.4, w: .2, life: .45, e: 2 }) : c.kit.shock(p.pos, { color: '#8ab0ff', r0: .4, r1: 2.2, life: .4 }));
        fl(c, head(p, 1.5), { color: '#e8f0ff', r: 1.4, life: .22, glowOnly: true }); play('sv4_065_seal');
      } });
    },
    sfx: {
      sv4_065_fan: { rv: .35, f(A, t) { for (let i = 0; i < 7; i++) CHIME(660 * 2 ** (i / 7), .025, .35)(A, t + i * .04); A.nz(t, { type: 'highpass', f: 4000, a: .2, d: .4, v: .05 }); } },
      sv4_065_seal: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 3000], [.2, 900]], a: .005, d: .22, v: .25 }); CHIME(990, .04)(A, t); } },
    },
  },

  // ---- Orion's Eye (BUFF, 163): the three stars of Orion's belt drift into line over her head and flare: for 15 s her critical
  // chance is +35% against ELITES AND BOSSES (no other foe)
  'SKL-067': {
    e: { tgt: 'self', anim: 'gaze', dur: .7, el: 'celestial', tags: ['buff', 'crit', 'boss'], buff: { dur: 15, group: 'arc_orion', rank: 1 }, cost: 34, cd: 30,
      desc: L('שלושת כוכבי החגורה של אוריון מסתדרים בשורה מעל הראש: למשך 15 שניות סיכוי הפגיעה הקריטית עולה ב-35% מול עילית ובוסים בלבד.', 'The three stars of Orion\'s belt drift into line over your head: for 15 s your critical chance is 35% higher against elites and bosses only.', 'Las tres estrellas del cinturón de Orión se alinean sobre tu cabeza: durante 15 s tu probabilidad de crítico sube un 35 % solo contra élites y jefes.') },
    run(c) {
      const p = c.p, g = c.g, from = [[-1.3, .3, .9], [.2, 1.1, -1.2], [1.4, -.2, .4]], to = [-.55, 0, .55], st = [];
      play('sv4_067_align', .8);
      for (let j = 0; j < 3; j++) {
        const m = voxelTwin('belt', STAR, STAR_PAL, { px: .16 }); st[j] = m;
        c.kit.add(m, 1.25, (e, k, dt, cam) => {
          const q = Math.min(1, e.t / .45), s = q * q * (3 - 2 * q), f = from[j], fx = Math.sin(p.facing + PI / 2), fz = Math.cos(p.facing + PI / 2);
          const lx = f[0] + (to[j] - f[0]) * s, ly = 2.9 + f[1] * (1 - s) + to[j] * .35 * s, lz = f[2] * (1 - s);
          m.position.set(p.pos.x + fx * lx + Math.sin(p.facing) * lz, p.pos.y + ly, p.pos.z + fz * lx + Math.cos(p.facing) * lz); face(m, cam);
          const flare = e.t > .45 && e.t < .7 ? 1 + Math.sin((e.t - .45) / .25 * PI) * .9 : 1; m.scale.setScalar(flare);
          fade(m, Math.min(1, e.t / .15) * (k > .75 ? (1 - k) / .25 : 1));
        });
      }
      c.at(.46, null, () => thread(c, 'tbelt', { Y: '#9ab8ff' }, .03, () => (st[0].parent ? st[0].position : null), () => (st[2].parent ? st[2].position : null), .75));
      runStd(c, { buffAt: .5, buff() {
        if (!c.remote) { install(g); ST.orionUntil = now(g) + c.e.buff.dur; } // (c.remote: another player's cast replayed here, net.js)
        fl(c, head(p, 2.95), { color: '#ffffff', r: 1.8, life: .25 }); play('sv4_067_flare');
      } });
    },
    sfx: {
      sv4_067_align: { rv: .5, f(A, t) { CHIME(587, .04, .5)(A, t); CHIME(740, .04, .5)(A, t + .14); CHIME(880, .04, .5)(A, t + .28); } },
      sv4_067_flare: { rv: .5, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 6000], [.3, 2500]], a: .005, d: .35, v: .14 }); CHIME(1760, .05, .7)(A, t); } },
    },
  },

  // ---- Fatepiercer (STRIKE, 171): a thread of fate is drawn to the foe, then one deep-blue arrow runs along it and through:
  // it pierces into a second foe, and an armoured, shelled or walled foe takes half again (its guard does not stop it)
  'SKL-069': {
    e: { tgt: 'line', range: 22, width: 1.3, cap: 2, los: true, anim: 'bowshot', dur: .8, el: 'celestial', tags: ['physical', 'arrow', 'pierce', 'armor-break'],
      hits: [{ at: .6, beu: 3.12, heavy: true }, { at: .6, beu: 1.56, cond: 'armored' }], cost: 34, cd: 6,
      desc: L('חוט גורל נמתח אל האויב, וחץ כחול עמוק רץ לאורכו ועובר דרכו אל אויב שני. אויב משוריין, בשריון או מאחורי חומה מקבל עוד חצי מהמכה.', 'A thread of fate is drawn to the foe, and a deep-blue arrow runs along it and through into a second foe. An armoured, shelled or walled foe takes half again.', 'Un hilo del destino se tiende hasta el enemigo y una flecha azul profundo corre por él y lo atraviesa hasta un segundo enemigo. Un enemigo acorazado, con caparazón o tras un muro recibe la mitad más.') },
    run(c) {
      const p = c.p, pal = { F: '#3a5ad8', S: '#e8f0ff', H: '#ffffff' };
      play('sv4_069_draw', .9);
      const end = () => { const o = c.origin, t = alive(c.markTgt) ? c.markTgt : null; return t ? chest(t) : { x: o.x + Math.sin(o.f) * 22, y: p.pos.y + 1.2, z: o.z + Math.cos(o.f) * 22 }; };
      c.at(.12, null, () => thread(c, 'tfate', { Y: '#c8d8ff' }, .035, () => bow(p), end, .46));
      c.at(.55, null, () => {
        const a = bow(p), t = end(), o = c.origin, b = { x: t.x + Math.sin(o.f) * 6, y: t.y, z: t.z + Math.cos(o.f) * 6 }, m = voxelTwin('fate', ARROW, pal, { z: true, px: .11 });
        fly(c, m, a, b, .14, {}); tr(c, () => (m.parent ? m.position : null), { color: '#9ab8ff', size: .1, life: .3, dur: .16, every: .008, glowOnly: true });
        play('sv4_069_loose');
      });
      runStd(c, { impact(c, h, ctr, foes) {
        for (const f of foes) fl(c, chest(f), { color: h.cond ? '#ffffff' : '#bcd4ff', r: h.cond ? 1.6 : 1.1, life: .18, glowOnly: true });
        if (h.cond && foes.length) { if (!SMOOTH.on) for (const f of foes) c.kit.debris(chest(f), { n: 6, colors: ['#bcd4ff', '#ffffff'], size: .06, speed: 3.2, up: 2.5, life: .5 }); play('sv4_069_crack'); }
        else if (foes.length) { play('sv4_069_hit'); c.g.hitstop?.(.04); }
      } });
    },
    sfx: {
      sv4_069_draw: { rv: .3, f(A, t) { A.crinkle(t, .4, .2, 900, 1.1); A.tone(t + .1, { w: 'sine', fc: [[0, 220], [.4, 330]], a: .2, d: .4, v: .03 }); } },
      sv4_069_loose: { rv: .2, f(A, t) { TWANG(300, .4)(A, t); A.nz(t, { type: 'highpass', fc: [[0, 3000], [.15, 7000]], a: .002, d: .15, v: .15 }); } },
      sv4_069_hit: { rv: .25, f: THUD(.6) },
      sv4_069_crack: { rv: .3, f(A, t) { THUD(.6)(A, t); A.metal(t, 740, [1, 2.4, 3.9], [.4, .25, .15], [.6, .4, .3], .1); A.crinkle(t, .2, .3, 4200, 1.3); } },
    },
  },

  // ---- Eclipse Field (DEBUFF, 180): a black sun rimmed with a white corona comes down over the ground she chose; for 6 s every
  // foe under it is slowed 35%, weakened, and takes 15% more from her blows
  'SKL-070': {
    e: { tgt: 'point', range: 14, radius: 4, cap: 8, los: true, tele: true, anim: 'prophecy', dur: .8, el: 'shadow', tags: ['debuff', 'slow', 'aoe', 'field'],
      cc: [{ k: 'slow', amt: .35, dur: .8 }, { k: 'weaken', amt: .2, dur: .8 }], field: 6, cost: 52, cd: 20, fx2d: false,
      desc: L('שמש שחורה בהילה לבנה יורדת מעל המקום שבחרת. למשך 6 שניות כל אויב מתחתיה מואט ב-35%, נחלש ומקבל ממך 15% יותר נזק (עד 8).', 'A black sun with a white corona comes down over the ground you choose. For 6 s every foe under it is slowed 35%, weakened, and takes 15% more from you (up to 8).', 'Un sol negro con corona blanca desciende sobre el suelo que eliges. Durante 6 s cada enemigo bajo él queda ralentizado un 35 %, debilitado y recibe un 15 % más de tu daño (hasta 8).') },
    run(c) {
      const g = c.g, R = c.e.radius, F = c.e.field;
      play('sv4_070_dim', .9);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: R, life, color: '#9a7aff' }); },
        end() {},
      });
      c.at(.55, null, () => {
        const ctr = c.point, Y = gy(c, ctr.x, ctr.z, c.p.pos.y), disc = voxelTwin('ecl', ECLIPSE, ECLIPSE_PAL, { px: .2, opacity: .95 });
        const gm = c.kit.groundMark(ctr, { kind: 'sigil', r: R, color: '#6a4ac8', life: F, grow: .06, fade: .1, opacity: .6, upd: (e) => { e.obj.rotation.z -= .003; } }); gm.launched = true;
        c.kit.shock(ctr, { color: '#b08aff', r0: 1, r1: R + .6, life: .45 });
        let acc = .4;
        const ent = c.kit.add(disc, F, (e, k, dt, cam) => {
          const q = Math.min(1, e.t / .4); disc.position.set(ctr.x, Y + 4.4 - q * 1.6 + Math.sin(e.t * 1.5) * .08, ctr.z); face(disc, cam);
          disc.scale.setScalar((.6 + .4 * q) * (1 + Math.sin(e.t * 4) * .03)); fade(disc, .95 * q * (k > .9 ? (1 - k) / .1 : 1));
          if ((acc += dt) < .4) return; acc = 0;
          if (q >= 1 && k < .9) { glowDot(c, disc.position, { color: '#6a4ac8', size: 2.4, life: .75, e: .35 }); groundLight(c, ctr, { color: '#6a4ac8', r: R * .9, life: .75, y: Y + .05, lamp: false }); } // (Phase C: the soft violet corona and its light on the ground)
          const fs = c.core.targets({ kind: 'circle', x: ctr.x, z: ctr.z, r: R, cap: c.e.cap, los: false });
          for (const f of fs) { f._b04Ecl = now(g) + .8; for (const s of c.e.cc) c.core.cc(c, f, s, ctr); }
        });
        ent.launched = true; c.finish(c.t + F + .1); install(g); play('sv4_070_fall');
      });
    },
    sfx: {
      sv4_070_dim: { rv: .6, f: SWELL(160, 90, .6, .07) },
      sv4_070_fall: { rv: .8, f(A, t) { BOOM(.5)(A, t); A.tone(t, { w: 'sine', fc: [[0, 110], [1.2, 70]], a: .05, d: 1.2, v: .08 }); A.nz(t, { type: 'bandpass', q: 4, f: 300, a: .3, d: 1, v: .1 }); } },
    },
  },

  // ---- Nebula Snare (CONTROL, 188): a seed of nebula is thrown to the ground and waits (12 s); when a foe comes near it opens into
  // a spiral of violet star-dust 3.5 m wide that drags every foe inside 2 m toward its eye and slows them 60% for 4 s
  'SKL-066': {
    e: { tgt: 'point', range: 12, radius: 3.5, cap: 6, anim: 'throw', dur: .6, el: 'celestial', tags: ['control', 'trap', 'slow', 'pull', 'aoe'],
      cc: [{ k: 'slow', amt: .6, dur: 4 }], cost: 44, cd: 16,
      desc: L('זרע של ערפילית נזרק לקרקע ומחכה (12 שניות). כשאויב מתקרב הוא נפתח לספירלה סגולה ברוחב 3.5 מטרים, מושך כל אויב בתוכה 2 מטרים אל מרכזה ומאט אותם ב-60% למשך 4 שניות.', 'A seed of nebula is thrown to the ground and waits (12 s). When a foe comes near it opens into a violet spiral 3.5 m wide that drags every foe inside 2 m toward its eye and slows them 60% for 4 s.', 'Lanzas al suelo una semilla de nebulosa que espera (12 s). Cuando se acerca un enemigo se abre en una espiral violeta de 3,5 m que arrastra 2 m hacia su ojo a cada enemigo dentro y lo ralentiza un 60 % durante 4 s.') },
    run(c) {
      const g = c.g, p = c.p, R = c.e.radius;
      play('sv4_046_plant', .7);
      const pt = c.aimPoint(c.e.range); pt.y = gy(c, pt.x, pt.z, p.pos.y);
      c.at(.3, null, () => {
        const seed = voxelTwin('nebs', NEBULA, NEBULA_PAL, { flat: true, px: .05 });
        fly(c, seed, at(p, p.facing, .5, 1.1), { x: pt.x, y: pt.y + .15, z: pt.z }, .24, { h: .8, stick: 11.8, launched: true, step: () => { seed.rotation.y += .2; } });
        trap(c, pt, { life: 12, r: 2, arm: .4, look(q, life) { const m = c.kit.groundMark(q, { kind: 'sigil', r: 2, color: '#7a5ad8', life, grow: .05, fade: .05, opacity: .45 }); m.launched = true; }, fire() {
          const fs = c.core.targets({ kind: 'circle', x: pt.x, z: pt.z, r: R, cap: c.e.cap });
          pull(c, fs, pt, { amt: 2 }); for (const f of fs) c.core.cc(c, f, c.e.cc[0], pt);
          seed.visible = false; // (v4look B: the seed opens into the nebula below: one piece less, in budget in a crowd)
          const neb = voxelTwin('neb', NEBULA, NEBULA_PAL, { flat: true, px: .22, opacity: .85 });
          c.kit.raw.add(neb, 4, (e, k) => { const q = Math.min(1, e.t / .3); neb.position.set(pt.x, pt.y + .25, pt.z); neb.rotation.y -= .04; neb.scale.setScalar(.3 + .7 * q); fade(neb, .85 * (k > .8 ? (1 - k) / .2 : 1)); });
          c.kit.raw.shock(pt, { color: '#b08aff', r0: R + 1, r1: .5, life: .45 });
          for (const f of fs) { const e = kflashR(c, chest(f), { color: '#c8b0ff', r: .9, life: .16 }); if (e?.obj) e.obj.renderOrder = 19; }
          play('sv4_066_open'); g.shake?.(.12);
        } });
      });
    },
    sfx: {
      sv4_066_open: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 2400], [.6, 400]], a: .01, d: .6, v: .3 }); A.tone(t, { w: 'sine', fc: [[0, 660], [.6, 220]], a: .01, d: .6, v: .06 }); CHIME(1175, .03)(A, t + .05); } },
    },
  },

  // ---- Constellation Lock (DEBUFF, 194): stars light over the foe she aims at and over up to four more within 6 m, and lines of
  // starlight lock them together: all of them held 1.6 s and MARKED for 10 s (25% more damage taken from every source)
  'SKL-064': {
    e: { tgt: 'mark', range: 18, radius: 6, cap: 5, los: true, anim: 'prophecy', dur: .9, el: 'celestial', tags: ['control', 'mark', 'root', 'aoe'],
      cc: [{ k: 'mark', dur: 10 }, { k: 'root', dur: 1.6, elite: .5, boss: 0 }], cost: 46, cd: 16,
      desc: L('כוכבים נדלקים מעל האויב שמולך ומעל עד ארבעה נוספים ב-6 מטרים, וקווי אור כוכבים כובלים אותם יחד: כולם נעצרים ל-1.6 שניות ומסומנים ל-10 שניות (מקבלים 25% יותר נזק מכל מקור).', 'Stars light over the foe you aim at and up to four more within 6 m, and lines of starlight lock them together: all of them held 1.6 s and marked for 10 s (25% more damage taken from every source).', 'Se encienden estrellas sobre el enemigo al que apuntas y hasta cuatro más a 6 m, y líneas de luz estelar los encadenan: todos quedan sujetos 1,6 s y marcados 10 s (reciben un 25 % más de daño de toda fuente).') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_064_weave', .9);
      runStd(c, {});
      c.at(.2, null, () => { for (let j = 0; j < 3; j++) { const m = voxelTwin('cst', STAR, STAR_PAL, { px: .085 }); c.kit.add(m, .45, (e, k, dt, cam) => { const a = p.facing + (j - 1) * .7; m.position.set(p.pos.x + Math.sin(a) * .7, p.pos.y + 1.4 + e.t * 2.5, p.pos.z + Math.cos(a) * .7); face(m, cam); fade(m, 1 - k); }); } });
      c.at(.55, null, () => {
        const t = alive(c.markTgt) ? c.markTgt : null;
        if (!t) { fl(c, at(p, p.facing, 6, 1.4), { color: '#bcd4ff', r: 1, life: .2 }); return; }
        const fs = [t, ...c.core.targets({ kind: 'circle', x: t.pos.x, z: t.pos.z, r: c.e.radius, cap: c.e.cap - 1, not: new Set([t]), los: { x: t.pos.x, z: t.pos.z } })];
        const top = (f) => () => (alive(f) ? { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) + .7, z: f.pos.z } : null);
        fs.forEach((f, i) => {
          for (const s of c.e.cc) c.core.cc(c, f, s, t.pos);
          overFoe(c, f, voxelTwin('cst', STAR, STAR_PAL, { px: .1 }), c.e.cc[0].dur, { still: () => f.marked > now(g) });
          fl(c, chest(f), { color: '#d8e4ff', r: 1.1, life: .2 });
          if (i) thread(c, 'tcst', { Y: '#8ab0ff' }, .035, top(fs[i - 1]), top(f), 1.7, { raw: true });
        });
        if (fs.length > 2) thread(c, 'tcst', { Y: '#8ab0ff' }, .035, top(fs[fs.length - 1]), top(fs[0]), 1.7, { raw: true });
        play('sv4_064_lock'); g.hitstop?.(.03);
      });
    },
    sfx: {
      sv4_064_weave: { rv: .5, f(A, t) { for (let i = 0; i < 5; i++) CHIME([523, 659, 784, 988, 1175][i], .03, .4)(A, t + i * .08); } },
      sv4_064_lock: { rv: .6, f(A, t) { A.metal(t, 392, [1, 1.5, 2.01, 3], [.35, .25, .2, .1], [.9, .7, .5, .3], .12); A.nz(t, { type: 'highpass', f: 5000, a: .002, d: .2, v: .1 }); } },
    },
  },

  // ---- Orion's Hunt (ULTIMATE IV, 199): Orion himself rises behind her out of the stars, draws his bow and looses one giant star
  // arrow down a 24 m line: every foe on it (up to 8) struck hard and staggered, a marked one 40% harder
  'SKL-071': {
    e: { tgt: 'line', range: 24, width: 2.6, cap: 8, los: true, tele: true, anim: 'ult', dur: 2.4, el: 'celestial', tags: ['physical', 'arrow', 'line', 'pierce', 'ultimate', 'summon'], ult: true,
      hits: [{ at: 1.65, beu: 3.6, heavy: true, bonusDebuffed: .4 }], cc: [{ k: 'stagger', dur: .8, elite: .5, boss: 0 }], cost: 250, cd: 110,
      desc: L('אוריון הצייד עצמו עולה מאחוריך מתוך הכוכבים, מותח את קשתו ויורה חץ כוכב ענק לאורך קו של 24 מטרים: כל אויב בקו (עד 8) נפגע בכוח ומטולטל, ואויב מסומן נפגע ב-40% יותר.', 'Orion the hunter himself rises behind you out of the stars, draws his bow and looses one giant star arrow down a 24 m line: every foe on it (up to 8) is struck hard and sent reeling, a marked one 40% harder.', 'El propio Orión el cazador surge de las estrellas detrás de ti, tensa su arco y suelta una flecha estelar gigante a lo largo de una línea de 24 m: cada enemigo en ella (hasta 8) recibe un golpe fuerte y se tambalea; uno marcado, un 40 % más.') },
    run(c) {
      const p = c.p, g = c.g; let fig = null, back = null;
      play('sv4_071_rise', 1);
      runStd(c, {
        telegraph(c, pt, life) { const o = c.origin; band(c, 'oband', { Y: '#5a7aff' }, o.x + Math.sin(o.f) * 12, o.z + Math.cos(o.f) * 12, gy(c, o.x, o.z, p.pos.y), o.f, 24, 2.6, life - .05, { opacity: .5, pulse: true }); },
        impact(c, h, ctr, foes) {
          for (const f of foes) fl(c, chest(f), { color: '#ffffff', r: 1.5, life: .2 });
          const mid = foes[0] ? foes[0].pos : at(p, c.origin.f, 10, 0);
          c.kit.shock(mid, { color: '#8ab0ff', r0: 1, r1: 5, life: .5 });
          burst(c, { x: mid.x, y: (mid.y ?? p.pos.y) + 1.4, z: mid.z }, { col: '#bcd4ff', r: 4, life: .5 }); burst(c, { x: mid.x, y: gy(c, mid.x, mid.z, p.pos.y) + .15, z: mid.z }, { col: '#6a8aff', r: 5, life: .5, flat: true, spin: -.5 }); // (v4look B)
          g.flash?.(.1, '#d8e4ff'); g.shake?.(.5); g.hitstop?.(.08); play('sv4_071_hit');
        },
      });
      c.at(.15, null, () => {
        const o = c.origin; back = { x: o.x - Math.sin(o.f) * 2.6, z: o.z - Math.cos(o.f) * 2.6 }; back.y = gy(c, back.x, back.z, p.pos.y);
        fig = voxelTwin('orion', ORION, ORION_PAL, { px: .17, opacity: .9 });
        c.kit.add(fig, 2.2, (e, k, dt, cam) => {
          const q = Math.min(1, e.t / .9), s = q * q * (3 - 2 * q), draw = e.t > 1.0 && e.t < 1.35 ? (e.t - 1.0) / .35 : 0, snap = e.t >= 1.35 && e.t < 1.5 ? 1 - (e.t - 1.35) / .15 : 0;
          fig.position.set(back.x, back.y - 2.5 + s * 4.9, back.z); face(fig, cam);
          fig.scale.set(1 - (draw + snap) * .05, 1 + (draw + snap) * .03, 1); fade(fig, .9 * Math.min(1, e.t / .5) * (k > .8 ? (1 - k) / .2 : 1));
        });
        c.kit.shock(back, { color: '#6a8aff', r0: .5, r1: 3.2, life: .6 });
      });
      c.at(1.5, null, () => {
        if (!fig?.parent) return;
        const o = c.origin, a = { x: fig.position.x, y: fig.position.y + 2.2, z: fig.position.z }, b = { x: o.x + Math.sin(o.f) * 24, y: p.pos.y + 1, z: o.z + Math.cos(o.f) * 24 };
        const m = voxelTwin('sarrow', ARROW, { F: '#5a7aff', S: '#e8f0ff', H: '#ffffff' }, { z: true, px: .24 });
        fly(c, m, a, b, .3, { gc: '#5a7aff', gs: .5 }); tr(c, () => (m.parent ? m.position : null), { color: '#bcd4ff', size: .22, life: .35, dur: .32, every: .012, gc: '#5a7aff', gs: .35 });
        play('sv4_071_loose');
      });
    },
    sfx: {
      sv4_071_rise: { rv: 1, f(A, t) { SWELL(110, 220, 1.2, .06)(A, t); for (let i = 0; i < 7; i++) CHIME([392, 494, 587, 740, 880, 988, 1175][i], .025, .6)(A, t + .2 + i * .12); A.crinkle(t + 1.0, .4, .2, 700, 1.1); } },
      sv4_071_loose: { rv: .6, f(A, t) { TWANG(160, .6)(A, t); A.nz(t, { type: 'highpass', fc: [[0, 2000], [.3, 8000]], a: .005, d: .3, v: .25 }); } },
      sv4_071_hit: { rv: .8, f(A, t) { BOOM(.9)(A, t); A.metal(t, 523, [1, 1.5, 2, 3], [.4, .3, .2, .1], [1.2, .9, .6, .4], .14); } },
    },
  },

  // ================================================================ job 5 · Eye of Apollo
  // ---- Sunlance Arrow (STRIKE, 200): a lance of sunfire, not an arrow, leaves the bow and runs 24 m through every foe on its line
  // (up to 6), leaving a burning streak on the ground
  'SKL-072': {
    e: { tgt: 'line', range: 24, width: 1.4, cap: 6, los: true, anim: 'bowshot', dur: .7, el: 'light', tags: ['physical', 'arrow', 'pierce', 'line'],
      hits: [{ at: .5, beu: 3 }], cost: 32, cd: 5,
      desc: L('רומח של אש שמש יוצא מהקשת ורץ 24 מטרים דרך כל אויב בקו (עד 6), ומשאיר פס בוער על הקרקע.', 'A lance of sunfire leaves the bow and runs 24 m through every foe on its line (up to 6), leaving a burning streak on the ground.', 'Una lanza de fuego solar sale del arco y recorre 24 m atravesando a cada enemigo en su línea (hasta 6), dejando una franja ardiente en el suelo.') },
    run(c) {
      const p = c.p;
      play('sv4_072_charge', .9);
      c.at(.2, null, () => fl(c, bow(p), { color: '#ffe070', r: .9, life: .22 }));
      c.at(.42, null, () => {
        const o = c.origin, a = bow(p), b = { x: o.x + Math.sin(o.f) * 24, y: a.y, z: o.z + Math.cos(o.f) * 24 }, m = voxelTwin('lance', LANCE, LANCE_PAL, { z: true, px: .12 });
        fly(c, m, a, b, .2, {}); tr(c, () => (m.parent ? m.position : null), { color: '#ffb84a', size: .14, life: .3, dur: .22, every: .007 });
        play('sv4_072_loose');
      });
      c.at(.62, null, () => { const o = c.origin; band(c, 'sstreak', { Y: '#ff9a2a' }, o.x + Math.sin(o.f) * 12, o.z + Math.cos(o.f) * 12, gy(c, o.x, o.z, p.pos.y), o.f, 24, .7, .7, { opacity: .7 }); });
      runStd(c, { impact(c, h, ctr, foes) { for (const f of foes) fl(c, chest(f), { color: '#fff0b0', r: 1.2, life: .14 }); if (foes.length) play('sv4_072_hit'); } });
    },
    sfx: {
      sv4_072_charge: { rv: .3, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 220], [.4, 660]], a: .3, d: .4, v: .04, filt: ['lowpass', 2000] }); A.crinkle(t, .35, .15, 1200, 1.2); } },
      sv4_072_loose: { rv: .3, f(A, t) { TWANG(380, .45)(A, t); A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 1500], [.25, 5000]], a: .002, d: .25, v: .3 }); } },
      sv4_072_hit: { rv: .25, f(A, t) { THUD(.5)(A, t); A.nz(t, { type: 'highpass', f: 3000, d: .15, v: .12 }); } },
    },
  },

  // ---- Thousand Suns (AOE, 206): a small sun kindles over the circle she chose and sheds dozens of needles of light on it in six
  // quick waves: each wave strikes every foe inside (up to 10)
  'SKL-073': {
    e: { tgt: 'point', range: 16, radius: 4, cap: 10, los: true, tele: true, anim: 'thunder', dur: 1.3, el: 'light', tags: ['physical', 'arrow', 'aoe', 'rain'],
      hits: [{ at: .75, beu: .6, n: 6, every: .12 }], cost: 36, cd: 8, fx2d: false,
      desc: L('שמש קטנה נדלקת מעל המעגל שבחרת ומשירה עליו עשרות מחטי אור בשישה גלים מהירים. כל גל פוגע בכל אויב בתוכו (עד 10).', 'A small sun kindles over the circle you choose and sheds dozens of needles of light on it in six quick waves. Each wave strikes every foe inside (up to 10).', 'Un pequeño sol se enciende sobre el círculo que eliges y derrama sobre él decenas de agujas de luz en seis oleadas rápidas. Cada oleada golpea a cada enemigo dentro (hasta 10).') },
    run(c) {
      const g = c.g, R = c.e.radius, pal = { S: '#ffd24a', W: '#fffbe8' }; let sun = null, S0 = null;
      play('sv4_073_kindle', .8);
      runStd(c, {
        telegraph(c, pt, life) {
          sunEdge(c, pt, R, '#ffc040', life);
          S0 = { x: pt.x, y: gy(c, pt.x, pt.z, c.p.pos.y) + 4.6, z: pt.z };
          c.at(.25, null, () => { sun = voxelTwin('tsun', SUN, SUN_PAL, { px: .13 }); c.kit.add(sun, 1.1, (e, k, dt, cam) => { const q = Math.min(1, e.t / .45); sun.position.set(S0.x, S0.y, S0.z); face(sun, cam); sun.scale.setScalar((.3 + .7 * q) * (1 + Math.sin(e.t * 20) * .04) * (k > .85 ? 1 + (k - .85) * 4 : 1)); fade(sun, k > .85 ? (1 - k) / .15 : 1); }); });
        },
        impact(c, h, ctr, foes, i) {
          for (let j = 0; j < 4; j++) { const q = inCircle(c, ctr, R); fly(c, voxelTwin('lneedle', NEEDLE, pal, { z: true, px: .075 }), { x: S0.x + rnd(-.4, .4), y: S0.y - .3, z: S0.z + rnd(-.4, .4) }, { x: q.x, y: q.y + .15, z: q.z }, .1, { stick: .22, gc: '#ffa020', gs: .3 }); }
          for (const f of foes) fl(c, chest(f), { color: '#fff4c0', r: .7, life: .1 });
          play('sv4_073_rain', .5 + i * .08);
          if (i === 5) { fl(c, S0, { color: '#fffbe8', r: 2.6, life: .25 }); burst(c, S0, { col: '#ffd24a', r: 2.4, life: .3 }); g.shake?.(.15); }
        },
      });
    },
    sfx: {
      sv4_073_kindle: { rv: .5, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 330], [.6, 990]], a: .4, d: .6, v: .05 }); A.nz(t, { type: 'highpass', fc: [[0, 2000], [.6, 6000]], a: .4, d: .6, v: .06 }); } },
      sv4_073_rain: { rv: .15, f(A, t) { for (let i = 0; i < 3; i++) A.nz(t + i * .025, { type: 'highpass', f: 5000 + i * 800, a: .001, d: .05, v: .12 }); A.tone(t, { w: 'triangle', f: 1600 + Math.random() * 600, a: .001, d: .06, v: .02 }); } },
    },
  },

  // ---- Apollo's Sight (BUFF, 213): a sun-eye opens before her face and five gold sparks wheel round her head: her next five skill
  // blows within 10 s are certain critical hits (a spark goes out with each)
  'SKL-074': {
    e: { tgt: 'self', anim: 'gaze', dur: .6, el: 'light', tags: ['buff', 'crit', 'charges'], buff: { dur: 10, group: 'arc_sight', rank: 1 }, charges: 5, cost: 40, cd: 36,
      desc: L('עין שמש נפתחת מול הפנים וחמישה ניצוצות זהב מסתובבים סביב הראש: חמש המכות הבאות של סקילים בתוך 10 שניות הן פגיעות קריטיות בוודאות (ניצוץ כבה עם כל אחת).', 'A sun-eye opens before your face and five gold sparks wheel round your head: your next five skill blows within 10 s are certain critical hits (a spark goes out with each).', 'Un ojo solar se abre ante tu rostro y cinco chispas de oro giran alrededor de tu cabeza: tus próximos cinco golpes de habilidad en 10 s son críticos seguros (se apaga una chispa con cada uno).') },
    run(c) {
      const p = c.p, g = c.g, eye = voxelTwin('seye', SUNEYE, SUNEYE_PAL, { px: .16 });
      play('sv4_074_open', .9);
      c.kit.add(eye, 1.0, (e, k, dt, cam) => {
        const o = Math.min(1, e.t / .2); eye.position.set(p.pos.x + Math.sin(p.facing) * .7, p.pos.y + 1.75, p.pos.z + Math.cos(p.facing) * .7); face(eye, cam);
        eye.scale.set(1 + (1 - o) * .4, Math.max(.05, o), 1); fade(eye, k > .7 ? (1 - k) / .3 : 1);
      });
      runStd(c, { buffAt: .35, buff() {
        const S = c.remote ? {} : ST; if (!c.remote) install(g); // (c.remote: net.js; the look reads its own copy)
        S.sightUntil = now(g) + c.e.buff.dur; S.sightLeft = c.e.charges; const until = S.sightUntil;
        fl(c, { x: p.pos.x + Math.sin(p.facing) * .7, y: p.pos.y + 1.75, z: p.pos.z + Math.cos(p.facing) * .7 }, { color: '#ffe070', r: 1.6, life: .22 });
        for (let j = 0; j < c.e.charges; j++) {
          const m = voxelTwin('pip', STAR, GSTAR_PAL, { px: .065 });
          c.kit.raw.add(m, c.e.buff.dur, (e, k, dt, cam) => {
            if (S.sightUntil !== until || now(g) > until || S.sightLeft <= j) return false;
            const a = e.t * 2.4 + j * TAU / c.e.charges; m.position.set(p.pos.x + Math.sin(a) * .6, p.pos.y + 2.35 + Math.sin(e.t * 3 + j) * .05, p.pos.z + Math.cos(a) * .6); face(m, cam);
            fade(m, Math.min(1, e.t / .2));
          });
        }
        play('sv4_074_gleam');
      } });
    },
    sfx: {
      sv4_074_open: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 440], [.3, 660]], a: .05, d: .35, v: .06 }); A.nz(t + .15, { type: 'highpass', f: 5000, a: .002, d: .1, v: .1 }); } },
      sv4_074_gleam: { rv: .5, f(A, t) { for (let i = 0; i < 5; i++) CHIME(1047 * 2 ** (i / 12 * 2), .025, .3)(A, t + i * .05); } },
    },
  },

  // ---- Mythic Precision (BUFF, 221): a laurel reticle of gold settles on the strongest foe near her (a boss first, then an elite,
  // then the nearest) and a golden thread ties her to it: for 15 s her blows on THAT foe deal 35% more
  'SKL-077': {
    e: { tgt: 'self', range: 22, anim: 'fate', dur: .75, el: 'light', tags: ['buff', 'boss', 'mark'], buff: { dur: 15, group: 'arc_myth', rank: 1 }, myth: .35, cost: 44, cd: 40,
      desc: L('כוונת זהב עם זר דפנה נחה על האויב החזק ביותר ב-22 מטרים (בוס קודם, אחריו עילית, אחריו הקרוב), וחוט זהב קושר אותך אליו: למשך 15 שניות המכות שלך עליו חזקות ב-35%.', 'A golden laurel reticle settles on the strongest foe within 22 m (a boss first, then an elite, then the nearest) and a golden thread ties you to it: for 15 s your blows on it deal 35% more.', 'Una retícula de laurel dorado se posa sobre el enemigo más fuerte a 22 m (primero un jefe, luego una élite, luego el más cercano) y un hilo de oro te une a él: durante 15 s tus golpes sobre él hacen un 35 % más.') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_077_aim', .9);
      c.kit.shock(p.pos, { color: '#ffcf4a', r0: .3, r1: 1.6, life: .35 });
      runStd(c, { buffAt: .5, buff() {
        const fs = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: c.e.range, cap: 12 }), rank = { boss: 2, elite: 1, normal: 0 };
        const f = fs.reduce((best, x) => (!best || rank[tierOf(x)] > rank[tierOf(best)] ? x : best), null);
        const S = c.remote ? {} : ST; if (!c.remote) install(g); // (c.remote: net.js; the look reads its own copy)
        if (!f) { fl(c, head(p, 2.6), { color: '#ffe070', r: 1, life: .2 }); return; }
        S.mythE = f; S.mythUntil = now(g) + c.e.buff.dur; S.mythAdd = c.e.myth; const until = S.mythUntil;
        const rt = voxelTwin('myth', RETICLE, RETICLE_PAL, { px: .11 });
        overFoe(c, f, rt, c.e.buff.dur, { y: .2, still: () => S.mythE === f && S.mythUntil === until && now(g) < until });
        thread(c, 'tmyth', { Y: '#ffd24a' }, .035, () => bow(p), () => (alive(f) ? chest(f) : null), .55);
        fl(c, chest(f), { color: '#fff4c0', r: 1.3, life: .22 }); play('sv4_077_lock');
      } });
    },
    sfx: {
      sv4_077_aim: { rv: .3, f(A, t) { A.crinkle(t, .3, .15, 1000, 1.2); A.tone(t, { w: 'sine', fc: [[0, 330], [.4, 495]], a: .2, d: .4, v: .03 }); } },
      sv4_077_lock: { rv: .5, f(A, t) { A.metal(t, 659, [1, 2, 3.01], [.3, .2, .1], [.7, .5, .3], .1); CHIME(1319, .04, .5)(A, t + .03); } },
    },
  },

  // ---- Sunspot Brand (DEBUFF, 230): a gold arrow sets a burning sunspot on the foe; every blow of hers on it feeds the spot, and
  // after 6 s (or 8 blows) it bursts: a blow on it and every foe within 3 m, bigger for each blow it took
  'SKL-078': {
    e: { tgt: 'mark', range: 20, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'light', tags: ['physical', 'arrow', 'mark', 'burst', 'single'],
      hits: [{ at: .45, beu: .6 }], burst: { after: 6, beu: 1.2, per: .25, max: 8, r: 3, cap: 6 }, cost: 46, cd: 12,
      desc: L('חץ זהב מצית כתם שמש בוער על האויב. כל מכה שלך עליו מזינה את הכתם, ואחרי 6 שניות (או 8 מכות) הוא מתפוצץ: מכה עליו ועל כל אויב ב-3 מטרים, גדולה יותר על כל מכה שספג.', 'A gold arrow sets a burning sunspot on the foe. Every blow of yours on it feeds the spot, and after 6 s (or 8 blows) it bursts: a blow on it and every foe within 3 m, bigger for each blow it took.', 'Una flecha de oro enciende una mancha solar en el enemigo. Cada golpe tuyo sobre él la alimenta, y a los 6 s (u 8 golpes) estalla: un golpe sobre él y cada enemigo a 3 m, mayor por cada golpe recibido.') },
    run(c) {
      const p = c.p, g = c.g, B = c.e.burst;
      play('sv4_040_draw', 1);
      c.at(.3, null, () => { const t = alive(c.markTgt) ? chest(c.markTgt) : at(p, p.facing, 12, 1.2), m = voxelTwin('spa', ARROW, GOLD, { z: true, px: .08 }); fly(c, m, bow(p), t, .15, {}); tr(c, () => (m.parent ? m.position : null), { color: '#ffb84a', size: .07, life: .25, dur: .16, every: .01 }); play('sv4_072_loose', .6); });
      runStd(c, { impact(c, h, ctr, foes) {
        const f = foes[0]; if (!f) return;
        fl(c, chest(f), { color: '#ffb040', r: 1, life: .16 }); install(g);
        const S = f._b04Spot = { n: 0, until: now(g) + B.after + 1 }, spot = voxelTwin('spot', SPOT, SPOT_PAL, { px: .11 });
        overFoe(c, f, spot, B.after + .2, { y: .3, still: () => f._b04Spot === S });
        const ent = c.kit.add(null, B.after + .3, (e) => {
          spot.scale.setScalar(1 + Math.min(B.max, S.n) * .1 + Math.sin(e.t * (6 + S.n)) * .05);
          if (e.t < B.after && S.n < B.max && alive(f)) return;
          f._b04Spot = null; if (!alive(f)) return false;
          const beu = B.beu + B.per * Math.min(B.max, S.n), set = c.set('spot');
          c.core.strike(c, f, beu, { set, heavy: true, from: f.pos });
          for (const x of c.core.targets({ kind: 'circle', x: f.pos.x, z: f.pos.z, r: B.r, cap: B.cap, not: new Set([f]), los: { x: f.pos.x, z: f.pos.z } })) c.core.strike(c, x, beu, { set, from: f.pos });
          fl(c, chest(f), { color: '#fff4c0', r: 2.6, life: .26 }); burst(c, chest(f), { col: '#ff9a2a', r: 2.2, life: .3 }); c.kit.shock(f.pos, { color: '#ff9a2a', r0: .5, r1: B.r + .4, life: .4 });
          g.shake?.(.2); play('sv4_078_burst'); return false;
        });
        ent.launched = true; c.finish(c.t + B.after + .5);
      } });
    },
    sfx: {
      sv4_078_burst: { rv: .5, f(A, t) { BOOM(.7)(A, t); A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 3000], [.3, 600]], a: .002, d: .35, v: .4 }); CHIME(1568, .03, .4)(A, t + .02); } },
    },
  },

  // ---- Daybreak Trap (CONTROL, 238): a small sun disc is thrown to the ground and waits (12 s); when a foe comes near, the sun
  // rises out of the ground in a blinding burst: a blow on every foe within 3.6 m (up to 8), stunned 1.5 s
  'SKL-075': {
    e: { tgt: 'point', range: 10, radius: 3.6, cap: 8, anim: 'slam', dur: .6, el: 'light', tags: ['physical', 'trap', 'aoe', 'stun'],
      hits: [{ at: .4, beu: 2.2 }], cc: [{ k: 'stun', dur: 1.5, elite: .5, boss: 0 }], cost: 48, cd: 14,
      desc: L('דיסקת שמש קטנה נזרקת לקרקע ומחכה (12 שניות). כשאויב מתקרב השמש עולה מן האדמה בפרץ מסנוור: מכה בכל אויב ב-3.6 מטרים (עד 8), והם המומים ל-1.5 שניות.', 'A small sun disc is thrown to the ground and waits (12 s). When a foe comes near, the sun rises out of the ground in a blinding burst: a blow on every foe within 3.6 m (up to 8), stunned for 1.5 s.', 'Lanzas al suelo un pequeño disco solar que espera (12 s). Cuando se acerca un enemigo, el sol surge de la tierra en un estallido cegador: un golpe a cada enemigo a 3,6 m (hasta 8), aturdidos 1,5 s.') },
    run(c) {
      const g = c.g, p = c.p, R = c.e.radius, h = c.e.hits[0];
      play('sv4_046_plant', .8);
      const pt = c.aimPoint(c.e.range); pt.y = gy(c, pt.x, pt.z, p.pos.y);
      c.at(.3, null, () => {
        const disc = voxelTwin('dsuns', SUN, SUN_PAL, { flat: true, px: .05 });
        fly(c, disc, at(p, p.facing, .5, 1.1), { x: pt.x, y: pt.y + .1, z: pt.z }, .22, { h: .7, stick: 11.8, launched: true });
        trap(c, pt, { life: 12, r: 1.9, arm: .4, look(q, life) { const m = c.kit.groundMark(q, { kind: 'sigil', r: 1.9, color: '#ffb040', life, grow: .05, fade: .05, opacity: .45 }); m.launched = true; }, fire() {
          const fs = c.core.targets({ kind: 'circle', x: pt.x, z: pt.z, r: R, cap: c.e.cap }), set = c.set('dawn');
          for (const f of fs) { if (c.core.strike(c, f, h.beu, { set, from: pt })) c.core.cc(c, f, c.e.cc[0], pt); }
          disc.visible = false; // (v4look B: the little sun rises out of the ground below: one piece less, in budget in a crowd)
          const sun = voxelTwin('dsun', SUN, SUN_PAL, { px: .2 });
          c.kit.raw.add(sun, .8, (e, k, dt, cam) => { const q = Math.min(1, e.t / .25); sun.position.set(pt.x, pt.y - 1.2 + q * 2.4, pt.z); face(sun, cam); sun.scale.setScalar(.5 + .5 * q + k * .3); fade(sun, k > .5 ? (1 - k) / .5 : 1); });
          c.kit.raw.shock(pt, { color: '#ffcf4a', r0: .5, r1: R + .5, life: .45 }); burst({ g, kit: c.kit.raw }, { x: pt.x, y: pt.y + .12, z: pt.z }, { col: '#ffcf4a', r: R, life: .4, flat: true }); // (v4look B)
          for (const f of fs) { const e = kflashR(c, chest(f), { color: '#fff8d0', r: 1, life: .16 }); if (e?.obj) e.obj.renderOrder = 19; }
          g.flash?.(.06, '#fff4c0'); g.shake?.(.18); play('sv4_075_burst');
        } });
      });
    },
    sfx: {
      sv4_075_burst: { rv: .6, f(A, t) { BOOM(.6)(A, t); A.tone(t, { w: 'triangle', fc: [[0, 440], [.4, 880]], a: .01, d: .45, v: .07 }); A.nz(t, { type: 'highpass', fc: [[0, 1500], [.3, 7000]], a: .002, d: .35, v: .2 }); } },
    },
  },

  // ---- Dawnfall (AOE, 244): four bands of arrows march AWAY from her, near to far, a golden dawn line lighting each band just
  // before it falls: every foe in the 16 m by 5 m field struck once, by its own band (up to 10)
  'SKL-076': {
    e: { tgt: 'line', range: 16, width: 5, cap: 10, los: true, anim: 'thunder', dur: 1.6, el: 'light', tags: ['physical', 'arrow', 'aoe', 'barrage'],
      hits: [{ at: .6, beu: 3.22 }], bands: 4, cost: 40, cd: 10,
      desc: L('ארבע רצועות של חצים צועדות הרחק ממך, מהקרובה אל הרחוקה, וקו שחר זהוב מאיר כל רצועה רגע לפני שהיא נופלת: כל אויב בשטח של 16 על 5 מטרים נפגע פעם אחת, מהרצועה שלו (עד 10).', 'Four bands of arrows march away from you, near to far, a golden dawn line lighting each band just before it falls: every foe in the 16 by 5 m field is struck once, by its own band (up to 10).', 'Cuatro franjas de flechas avanzan alejándose de ti, de la cercana a la lejana, y una línea de alba dorada ilumina cada franja justo antes de caer: cada enemigo en el campo de 16 por 5 m recibe un golpe, de su propia franja (hasta 10).') },
    run(c) {
      const g = c.g, p = c.p, o = c.origin, f = o.f, N = c.e.bands, len = c.e.range / N, W = c.e.width, beu = c.e.hits[0].beu, set = c.set('dawnfall');
      const pal = GOLD, sx = Math.sin(f), cz = Math.cos(f), Y0 = p.pos.y;
      play('sv4_076_call', .9);
      for (let i = 0; i < N; i++) {
        const d0 = i * len, mid = d0 + len / 2, T = .6 + i * .28, cx = o.x + sx * mid, cz2 = o.z + cz * mid;
        c.at(T - .3, null, () => { const X = o.x + sx * (d0 + .2), Z = o.z + cz * (d0 + .2), Yl = gy(c, cx, cz2, Y0);
          if (!SMOOTH.on) { band(c, 'dline', { Y: '#ffd88a' }, X, Z, Yl, f + PI / 2, W, .5, .42, { opacity: .8 }); return; }
          const ux = Math.sin(f + PI / 2), uz = Math.cos(f + PI / 2); // (Phase C: the line it lands on lit on the ground, particles: no band draw)
          for (let j = -2; j <= 2; j++) groundLight(c, { x: X + ux * W * j / 5, y: Yl, z: Z + uz * W * j / 5 }, { color: '#ffc040', r: W / 4, life: .6, lamp: false, e: .7 }); });
        c.at(T - .16, null, () => {
          for (let j = 0; j < 6; j++) {
            const side = (j / 5 - .5) * (W - .6), along = d0 + rnd(.4, len - .4), x = o.x + sx * along + cz * side, z = o.z + cz * along - sx * side, y = gy(c, x, z, Y0);
            fly(c, voxelTwin('dawnarrow', ARROW, pal, { z: true, px: .1 }), { x: x - sx * 3, y: y + 7, z: z - cz * 3 }, { x, y: y + .3, z }, .16, { stick: .35, gc: '#ffa020', gs: .3 });
          }
          play('sv4_076_band', .6 + i * .12);
        });
        c.at(T, 'hit', () => {
          const fs = c.core.targets({ kind: 'line', x: o.x + sx * d0, z: o.z + cz * d0, f, len, w: W, cap: c.e.cap, los: { x: o.x, z: o.z } });
          for (const x of fs) if (c.core.strike(c, x, beu, { set, heavy: i === N - 1, from: o })) fl(c, chest(x), { color: '#fff0b0', r: 1, life: .14, glowOnly: true });
          if (i === N - 1) { g.shake?.(.3); g.hitstop?.(.05); } else g.shake?.(.08);
        });
      }
      c.finish(c.e.dur);
    },
    sfx: {
      sv4_076_call: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 196], [.5, 294]], a: .2, d: .5, v: .05, filt: ['lowpass', 1400] }); TWANG(330, .3)(A, t + .3); TWANG(392, .3)(A, t + .33); } },
      sv4_076_band: { rv: .2, f(A, t) { for (let i = 0; i < 4; i++) A.nz(t + i * .02, { type: 'bandpass', q: 3, f: 2500 + i * 500, a: .001, d: .06, v: .14 }); THUD(.5)(A, t + .14); } },
    },
  },

  // ---- Apollo's Last Sunrise (ULTIMATE V, 250): Apollo's own bow, gold and taller than a temple, rises over the horizon behind the
  // ground she chose; the sun swells on its string, sheds five waves of rays on the circle, then falls on it as one column of
  // light: every foe inside (up to 12) struck by each, the last blow stunning
  'SKL-079': {
    e: { tgt: 'point', range: 18, radius: 5, cap: 12, los: true, tele: true, anim: 'ult', dur: 3.1, el: 'light', tags: ['physical', 'aoe', 'ultimate', 'sun'], ult: true,
      hits: [{ at: 1.9, beu: .5, n: 5, every: .14 }, { at: 2.7, beu: 1.8, heavy: true }], stun: { k: 'stun', dur: .8, elite: .5, boss: 0 }, cost: 250, cd: 120, fx2d: false,
      desc: L('קשתו של אפולו, זהובה וגבוהה ממקדש, עולה מעבר לאופק מאחורי המקום שבחרת. השמש מתנפחת על מיתרה, משירה חמישה גלי קרניים על המעגל ואז נופלת עליו כעמוד אור אחד: כל אויב בתוכו (עד 12) נפגע מכל אחד, והמכה האחרונה מהממת.', 'Apollo\'s own bow, gold and taller than a temple, rises over the horizon behind the ground you choose. The sun swells on its string, sheds five waves of rays on the circle, then falls on it as one column of light: every foe inside (up to 12) is struck by each, the last blow stunning.', 'El arco de Apolo, dorado y más alto que un templo, se alza sobre el horizonte detrás del suelo que eliges. El sol se hincha en su cuerda, derrama cinco oleadas de rayos sobre el círculo y luego cae sobre él como una sola columna de luz: cada enemigo dentro (hasta 12) recibe cada golpe, y el último aturde.') },
    run(c) {
      const g = c.g, p = c.p, R = c.e.radius; let B = null, sun = null, S = null;
      play('sv4_079_horizon', 1);
      runStd(c, {
        telegraph(c, pt, life) {
          sunEdge(c, pt, R, '#ffb020', life);
          const f = c.origin.f; B = { x: pt.x + Math.sin(f) * 7, z: pt.z + Math.cos(f) * 7 }; B.y = gy(c, B.x, B.z, pt.y ?? p.pos.y);
          const bw = voxelTwin('sbow', SUNBOW, SUNBOW_PAL, { px: .2, opacity: .95 });
          c.kit.add(bw, 3.0, (e, k, dt, cam) => { const q = Math.min(1, e.t / 1.1), s = q * q * (3 - 2 * q); bw.position.set(B.x, B.y - 6 + s * 10, B.z); face(bw, cam); fade(bw, .95 * Math.min(1, e.t / .4) * (k > .85 ? (1 - k) / .15 : 1)); });
          c.at(1.0, null, () => {
            S = { x: B.x, y: B.y + 4, z: B.z }; sun = voxelTwin('bsun', SUN, SUN_PAL, { px: .22 });
            c.kit.add(sun, 2.05, (e, k, dt, cam) => { const q = Math.min(1, e.t / .8), shrink = e.t > 1.55 ? Math.min(1, (e.t - 1.55) / .15) : 0; sun.position.set(S.x, S.y, S.z); face(sun, cam); sun.scale.setScalar((.3 + .7 * q) * (1 - shrink * .45) * (1 + Math.sin(e.t * 14) * .03)); fade(sun, k > .9 ? (1 - k) / .1 : 1); });
            play('sv4_079_swell');
          });
        },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) {
            for (let j = 0; j < 5; j++) { const q = inCircle(c, ctr, R); fly(c, voxelTwin('ray', NEEDLE, { S: '#ffd24a', W: '#fffbe8' }, { z: true, px: .11 }), { x: S.x + rnd(-.6, .6), y: S.y + rnd(-.6, .6), z: S.z }, { x: q.x, y: q.y + .2, z: q.z }, .12, { stick: .08, gc: '#ffa020', gs: .3 }); }
            for (const f of foes) fl(c, chest(f), { color: '#fff4c0', r: .8, life: .1 });
            play('sv4_079_ray', .5 + i * .1); return;
          }
          const Y = gy(c, ctr.x, ctr.z, p.pos.y);
          if (SMOOTH.on) glowBeam(c, { x: ctr.x, y: Y, z: ctr.z }, { x: ctr.x, y: Y + 6.5, z: ctr.z }, { color: '#ffd24a', w: 2.4, life: .55, sparks: false }); // (Phase C: a column of soft light, was a pillar slab)
          else { const col = voxelTwin('pillar', PILLAR, PILLAR_PAL, { px: .36 });
          c.kit.add(col, .55, (e, k, dt, cam) => { col.position.set(ctr.x, Y + 2.9, ctr.z); face(col, cam); col.scale.set(.4 + Math.min(1, e.t / .08) * 2.2 * (1 - k * .5), 1, 1); fade(col, k > .5 ? (1 - k) / .5 : 1); }); }
          c.kit.shock(ctr, { color: '#ffcf4a', r0: 1, r1: R + 1, life: .5 });
          burst(c, { x: ctr.x, y: Y + .15, z: ctr.z }, { col: '#ffcf4a', r: R + 1.5, life: .6, flat: true }); burst(c, { x: ctr.x, y: Y + 2.4, z: ctr.z }, { col: '#fff0a0', r: 4.2, life: .45, spin: -.6 }); // (v4look B)
          for (let j = 0; j < 8; j++) { const a = j / 8 * TAU; fx2dMotif(c, 'ember', { x: ctr.x, y: Y + 1, z: ctr.z }, { x: Math.sin(a), z: Math.cos(a) }, 1.6, j % 2, { W: '#fffbe8', H: '#ffcf4a', E: '#7a3a08' }); }
          for (const f of foes) { fl(c, chest(f), { color: '#ffffff', r: 1.4, life: .18 }); c.core.cc(c, f, c.e.stun, ctr); }
          g.flash?.(.15, '#fff0c0'); g.shake?.(.55); g.hitstop?.(.08); play('sv4_079_fall');
        },
      });
    },
    sfx: {
      sv4_079_horizon: { rv: 1, f(A, t) { SWELL(98, 196, 1.2, .07)(A, t); A.tone(t + .3, { w: 'triangle', fc: [[0, 196], [.9, 392]], a: .5, d: .9, v: .04 }); } },
      sv4_079_swell: { rv: .8, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 220], [.9, 880]], a: .6, d: .9, v: .06 }); A.nz(t, { type: 'highpass', fc: [[0, 1200], [.9, 6000]], a: .6, d: .9, v: .08 }); } },
      sv4_079_ray: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', f: 4500, a: .001, d: .07, v: .16 }); A.tone(t, { w: 'triangle', f: 1400 + Math.random() * 500, a: .001, d: .08, v: .025 }); } },
      sv4_079_fall: { rv: 1, f(A, t) { BOOM(1)(A, t); A.metal(t, 523, [1, 1.26, 1.5, 2, 3], [.4, .3, .3, .2, .1], [1.4, 1.1, .9, .6, .4], .14); A.nz(t, { type: 'highpass', fc: [[0, 1500], [.5, 6000]], a: .002, d: .5, v: .25 }); } },
    },
  },
});

// the helpers and masks above, for the wizard's batch 8 (b08.js imports them; CANDIDATES FOR THE KIT, to move there keeping these names)
export { radial, near, constellation, threadVox as thread, bandVox as band, face, head, rnd, inCircle, CHIME, SWELL, BOOM, STAR, SUN, PILLAR, BAND };
