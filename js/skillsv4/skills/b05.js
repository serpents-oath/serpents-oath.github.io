// SKILLS V4, batch 5: rogue jobs 1-3. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-080 SKL-081 SKL-082 SKL-083 SKL-084 SKL-085 SKL-086 SKL-087 SKL-088 SKL-089 SKL-090 SKL-091 SKL-092 SKL-093 SKL-094 SKL-095 SKL-096 SKL-097 SKL-098 SKL-099 SKL-100 SKL-101 SKL-102 SKL-103
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11 (the master's Hebrew line is each skill's brief; "every skill its own animation, speaking the game's language,
// impressive and exact; mind the optimisation"). The three rogue jobs, each with its own colours:
//   job 1 Shadow Blade      violet shadow and steel, modest        080 Backcut, 081 Twin Prick, 084 Needle Fan, 083 Shadow Haste,
//                                                                  085 Silent Edge, 082 Venom Kiss, 086 Bleeding Thread, 087 Dagger Rain
//   job 2 Twilight Assassin dusk: ember-rose on violet, stronger   088 Shade Slip, 093 Crosscut, 089 Razor Waltz, 091 Ebon Fan,
//                                                                  090 Assassin's Focus, 094 Marked for Night, 092 Sable Trap,
//                                                                  095 Twilight Execution (ultimate II, telegraphed)
//   job 3 Blade Dancer      silver and rose, the most spectacular  097 Mirror Knives, 101 Raven Daggers, 096 Sevenfold Cut,
//                                                                  098 Blade Fever, 100 Nightglass, 102 Soul Nick, 099 Serrated Halo,
//                                                                  103 Dance of Twelve Blades (ultimate III, telegraphed)
// The near-duplicates (skills-v4-review.md 4) inside this batch, made different in behaviour AND look:
//   Silent Edge vs Assassin's Focus   +15% crit for 10 s (a hush ring closing in, a shine along the blade) / +30% crit and +10%
//                                     power for 5 s, the stronger rank of the same group (a crimson eye opening over her head)
//   Needle Fan vs Ebon Fan            five thin knives THROWN in a narrow fan to 6 m / seven ebony blades UNFOLDING as a wide
//                                     melee fan (3.6 m, 125 degrees) that snaps shut
//   Dagger Rain (job 1)               steel daggers dropping tip-down on a chosen circle in three waves, standing in the ground
//   Nightglass                        an evasion chance (40% for 6 s) and a glass silhouette left behind (Wraith Guard is b06's)
// Pose: every skill takes its own pose variant (models.js poseVar, POSE_VAR's numbering, numbers no rogue skill uses): PV below.
// Performance (Roy 14.11): every look is a kit piece (skillkit.js) owned by the cast; the voxel models come from a small pool
// (no material or geometry made per cast after the first casts; geometries are skillkit.js's cached ones); nothing allocates
// in the per-frame updates (scratch scalars only).
// No ink outlines (voxel's outline): fxrun.js keeps one vertex range per geometry, and an ink (no vertex colours) drawn in a run
// before its body leaves the body's run black (each mask carries its own dark rim instead).
// Its helpers pooled / vox, bill, slash, thrust, evadeOn (Nightglass) and weakenOn (Soul Nick) now live in the shared kit
// ../vfx.js (same names); this file imports them and re-exports them for the files that import them from here.
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { voxel, setOpacity } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { trap } from '../prims.js';
import { pooled, vox, bill, slash as vslash, thrust, evadeOn, weakenOn, EVADE, CRESCENT, lightProp, P_SHADOW, palColor } from '../vfx.js';
import { SMOOTH } from '../../skillkit.js';
// glowFollow(c, obj, col, dur): a thrown piece's line of light (Phase C: trG glow only, particles, the one shared draw)
const glowFollow = (c, obj, col, dur, size = .06) => (SMOOTH.on ? trG(c, () => (obj.parent ? obj.position : null), { glowOnly: true, gc: col, dur, size }) : null);
// slash(c, P, yaw, o): vfx.js slash, and with SMOOTH on (Phase C, the column-2 bar) its crescent in a vivid tone of the skill's
// element (the shadow palette's own is too dark to read on bright ground), thicker, and at most one live arc a cast (three for an
// ultimate, arcGate): a cut beyond that is a burst of streaks in the same colour (particles, the one shared draw)
function slash(c, P, yaw, o = {}) {
  if (!SMOOTH.on) return vslash(c, P, yaw, o);
  const pal = o.pal || P_SHADOW, col = vivid(c, palColor(pal)), n = arcGate(c, Math.max(1, Math.min(3, o.count | 0 || 1)));
  if (!n) { arcSpark(c, P, yaw, col, 1.8, (o.delay || 0) / 12); return null; }
  return vslash(c, P, yaw, { ...o, count: n, pal: { ...pal, H: col }, thick: (o.thick ?? 1) * 1.35 });
}
export { pooled, vox, bill, slash, thrust, evadeOn, weakenOn }; // (moved to ../vfx.js, the shared kit; kept here for b06)
import { t } from '../../i18n.js';
import { vs, steps, swing, burst, fx2dMotif, TWIN, mainCol, kflash, kflashR, withAura, vivid, arcGate, arcSpark, trG, glowSmoke, glowRing, groundLight } from './b03.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return Math.abs(d); };
const ease = (k) => 1 - (1 - k) * (1 - k);
const V = new THREE.Vector3(); // (a scratch point for g.fx.spawn: no allocation in a frame)
// the pose variant each skill plays its pose with (models.js poseVar; skills.js set POSE_VAR's, a pack may set its own)
const PV = { 'SKL-080': 41, 'SKL-081': 42, 'SKL-084': 43, 'SKL-083': 44, 'SKL-085': 45, 'SKL-082': 46, 'SKL-086': 47, 'SKL-087': 48,
  'SKL-088': 49, 'SKL-093': 50, 'SKL-089': 51, 'SKL-091': 53, 'SKL-090': 55, 'SKL-094': 56, 'SKL-092': 57, 'SKL-095': 58,
  'SKL-097': 59, 'SKL-101': 60, 'SKL-096': 61, 'SKL-098': 62, 'SKL-100': 63, 'SKL-102': 64, 'SKL-099': 65, 'SKL-103': 66 };
const pose = (c) => { if (c.pose && PV[c.id]) c.p.skillPV = PV[c.id]; };

// ------------------------------------------------------------------------------------------------ voxel masks (cached geometry)
// a thin throwing knife, tip to +x: a dark grip, a guard, a steel blade
const KNIFE = [
  '...G........',
  'HHHGSSSSSSWW',
  'HHHGSSSSSWW.',
  '...G........',
];
// a broad blade (Ebon Fan, Blade Fever, the twelve blades), tip to +x
const BLADE = [
  'GG..........',
  'GHSSSSSSSSW.',
  'GHSSSSSSSSSW',
  'GHSSSSSSSSW.',
  'GG..........',
];
// Shadow Haste's wisp at her heels, seen from above: a smoke streak, thin and bright at her heel (+x), wide and dark behind
const WISP = ['.....SSS..', '..DDSSHHH.', 'DDDSSHHHWW', '..DDSSHHH.', '.....SSS..'];
const WISP_PAL = { D: '#1a1030', S: '#3a2a6a', H: '#7a5ac8', W: '#d8c8ff' };
// Bleeding Thread's thread: a long thin crimson line (72 cubes), its bright tip at +x (stretched along x as it lashes out)
const THREAD = ['.' + 'R'.repeat(69) + 'WW', 'D'.repeat(70) + '..'];
const THREAD_PAL = { R: '#e0203a', D: '#5a0a14', W: '#ffd0d8' };
// an X brand (Crosscut, Bleeding Thread's stitches)
const XMARK = ['X.....X', 'XX...XX', '.XX.XX.', '..XWX..', '.XX.XX.', 'XX...XX', 'X.....X'];
// a black crescent moon (Marked for Night)
const MOON = ['...MMM...', '.MMRR....', 'MMR......', 'MR.......', 'MR.......', 'MR.......', 'MMR......', '.MMRR....', '...MMM...'];
// a crimson eye (Assassin's Focus)
const EYE = ['...KKKKK...', '.KKWWWWWKK.', 'KWWWRRRWWWK', 'KWWRRBRRWWK', 'KWWWRRRWWWK', '.KKWWWWWKK.', '...KKKKK...'];
// a raven seen from above, beak (a dagger's point) to +x, wings spread
const RAVEN = [
  '......BB.....',
  '.....BBB.....',
  '....BBBB.....',
  '..TBBBBBBBKSW',
  '.TTBBBBBBBKS.',
  '..TBBBBBBBKSW',
  '....BBBB.....',
  '.....BBB.....',
  '......BB.....',
];
// the serrated halo: a ring of 16 saw teeth, seen from above (made once, at load)
const SAW = (() => {
  const N = 37, C = 18, rows = [];
  for (let y = 0; y < N; y++) {
    let s = '';
    for (let x = 0; x < N; x++) {
      const dx = x - C, dy = y - C, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), tooth = ((a / TAU * 16) % 1 + 1) % 1, outer = 13 + 4.5 * tooth;
      s += r < 10.5 || r > outer ? '.' : r < 11.5 ? 'D' : r > outer - 1.2 ? 'W' : r < 12.8 ? 'R' : 'S';
    }
    rows.push(s);
  }
  return rows;
})();
// the sable trap's web, seen from above: eight spokes and three rings of black silk, silver knots (made once, at load)
const WEB = (() => {
  const N = 29, C = 14, rows = [];
  for (let y = 0; y < N; y++) {
    let s = '';
    for (let x = 0; x < N; x++) {
      const dx = x - C, dy = y - C, oct = Math.max(Math.abs(dx), Math.abs(dy), (Math.abs(dx) + Math.abs(dy)) / 1.414), sp = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
      const ring = [4, 8, 12.6].some((R) => Math.abs(oct - R) < .5);
      s += oct > 13.4 ? '.' : sp && ring ? 'G' : sp || ring ? 'T' : oct < 1.2 ? 'G' : '.';
    }
    rows.push(s);
  }
  return rows;
})();
// palettes (each geometry is cached per mask + palette: skillkit.js voxelGeometry)
const P_VENOM = { W: '#e8ffb0', H: '#8fe05a', E: '#1e4a10' };
const P_DUSK = { W: '#ffe6c8', H: '#ff7a5a', E: '#6a1a5a' };
const P_DUSK2 = { W: '#ffd0f0', H: '#c04ad8', E: '#3a1050' };
const P_SILVER = { W: '#ffffff', H: '#c8dcf0', E: '#4a5a7a' };
const P_ROSE = { W: '#fff0f4', H: '#ff6a9a', E: '#6a1a3a' };
const P_GLASS = { W: '#ffffff', H: '#8a7ad8', E: '#2a2a6a' };
const P_GUILL = { W: '#fff2d8', H: '#ff9a5a', E: '#4a0a3a' };
const K_STEEL = { G: '#6a4a2a', H: '#2a1a14', S: '#c8d0dc', W: '#ffffff' };
const K_NIGHT = { G: '#c04ad8', H: '#140a24', S: '#4a3a7a', W: '#d8c8ff' };
const N_DUSK = { H: '#8a2a5a', S: '#ff9a6a', W: '#fff0d0' };
const N_SHINE = { H: '#9a8ad0', S: '#e8e4ff', W: '#ffffff' };
const B_EBON = { G: '#c04ad8', H: '#3a2a4a', S: '#1a1222', W: '#ff9a7a' };
const B_ROSE = { G: '#ffd0e0', H: '#8a2a4a', S: '#ff6a9a', W: '#ffffff' };
const B_SHADE = { G: '#ff9ac0', H: '#2a1a3a', S: '#5a4a8a', W: '#f0e8ff' };
const X_DUSK = { X: '#ff7a5a', W: '#fff0d0' };
const X_BLOOD = { X: '#c8102e', W: '#ff8a9a' };
const MOON_PAL = { M: '#1a1030', R: '#c04ad8' };
const EYE_PAL = { K: '#2a0810', W: '#ffd8d0', R: '#e0203a', B: '#100408' };
const RAVEN_PAL = { B: '#140e20', T: '#2a2040', K: '#4a3a6a', S: '#c8d0dc', W: '#ffffff' };
const SAW_PAL = { D: '#3a2a4a', R: '#ff6a9a', S: '#d0dcec', W: '#ffffff' };
const WEB_PAL = { T: '#1a1026', G: '#c8c0e8' };

// ------------------------------------------------------------------------------------------------ the props, smooth (v4look B)
// Roy 17.11 ("keep the line of the skills from before v4"): every mask above has a smooth twin (b03.js vgeo builders, unit size:
// -1..1 over the mask's longer side, in the mask's own plane and colours); voxv(key, MASK, pal, o) is vox's drop-in (the same
// size at o.px, the same pooling), so every piece keeps its path and timing and only its look changes. b06.js uses it too.
const KNIFE_V = (P) => (B) => { B.seg(-1, 0, -.5, 0, .3, .3, P.H, P.H); B.seg(-.5, .3, -.5, -.3, .1, .1, P.G, P.G); B.poly([[1.02, 0], [-.45, .17], [-.45, -.17]], P.S); B.poly([[1.02, 0], [-.45, .17], [-.45, .05]], P.W); };
const BLADE_V = (P) => (B) => { B.seg(-1, .34, -1, -.34, .16, .16, P.G, P.G); B.seg(-1, 0, -.82, 0, .3, .3, P.H, P.H); B.poly([[1.02, 0], [.62, .26], [-.8, .26], [-.8, -.26], [.62, -.26]], P.S); B.poly([[1.02, 0], [.62, .26], [-.8, .26], [-.8, .12], [.62, .12]], P.W); };
const WISP_V = (P) => (B) => { B.seg(-1, 0, .2, 0, .9, .5, P.D, P.S); B.seg(-.6, 0, .7, 0, .6, .3, P.S, P.H); B.seg(-.1, 0, 1, 0, .34, .14, P.H, P.W); };
const THREAD_V = (P) => (B) => { B.seg(-1, -.012, .96, -.012, .022, .022, P.D, P.D); B.seg(-1, .008, .96, .008, .02, .02, P.R, P.R); B.seg(.94, .005, 1.02, .005, .03, .01, P.W, P.W); };
const XMARK_V = (P) => (B) => { const T = steps(P.X, 3); for (const s of [1, -1]) { B.seg(-.96, -.96 * s, .96, .96 * s, .2, .2, T[0], T[0]); B.seg(-.9, -.9 * s, .9, .9 * s, .11, .11, T[2], T[2]); } B.disc(0, 0, .17, [P.W], 10); };
// a black crescent moon, open to +x, its rim glowing (M body, R rim)
const NMOON_V = (P) => (B) => { const w = (t) => Math.pow(Math.sin(PI * t), .6); B.ring(.3, 0, .35, 1, P.M, P.M, PI / 2 + .12, 3 * PI / 2 - .12, 26, w); B.ring(.3, 0, .84, 1, P.R, '#f0c0ff', PI / 2 + .12, 3 * PI / 2 - .12, 26, w); };
const CEYE_V = (P) => (B) => { B.disc(0, 0, 1, [P.K, P.W, P.W], 28, .55); B.disc(0, 0, .44, [P.B, P.R, P.R, '#ff8a8a'], 20, .98); B.disc(0, 0, .14, [P.B], 10, 1.6); B.disc(-.13, .14, .06, ['#ffffff'], 8); };
// a raven from above, beak (a dagger's point) to +x, wings spread (B body, T tail, K eye-band, S steel, W the point)
const RAVEN_V = (P) => (B) => {
  const BB = steps('#3a2a5a', 3);
  for (const s of [1, -1]) { B.poly([[.15, .1 * s], [-.1, .55 * s], [-.45, 1 * s], [-.55, .82 * s], [-.35, .35 * s], [-.2, .1 * s]], BB[1]); B.poly([[-.1, .55 * s], [-.45, 1 * s], [-.55, .82 * s], [-.3, .5 * s]], BB[2]); }
  B.disc(0, 0, .42, [P.B, P.T, BB[0]], 16, .45); B.poly([[-.4, 0], [-.92, .2], [-.92, -.2]], P.T); B.disc(.36, 0, .14, [P.K], 10);
  B.poly([[1.02, 0], [.46, .08], [.46, -.08]], P.S); B.poly([[1.02, 0], [.62, .04], [.62, -.02]], P.W);
};
// the serrated halo: a rose band and sixteen steel saw teeth, white at their points (seen from above)
const SAW_V = (P) => (B) => { B.ring(0, 0, .56, .66, P.D, P.R, 0, TAU, 48); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = a + TAU / 16; B.tri(Math.cos(a) * .64, Math.sin(a) * .64, P.S, Math.cos(b) * 1.0, Math.sin(b) * 1.0, P.W, Math.cos(b) * .64, Math.sin(b) * .64, P.S); B.tri(Math.cos(a) * .64, Math.sin(a) * .64, P.S, Math.cos(b - .05) * .84, Math.sin(b - .05) * .84, P.S, Math.cos(b) * 1.0, Math.sin(b) * 1.0, P.W); } };
// the sable web: eight spokes and three rings of silk, silver knots (seen from above)
const WEB_V = (P) => (B) => {
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; B.seg(0, 0, Math.cos(a) * .95, Math.sin(a) * .95, .045, .03, P.T, P.T); }
  for (const R of [.3, .6, .9]) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = a + TAU / 8, m = R * .9; B.seg(Math.cos(a) * R, Math.sin(a) * R, Math.cos(a + TAU / 16) * m, Math.sin(a + TAU / 16) * m, .035, .035, P.T, P.T); B.seg(Math.cos(a + TAU / 16) * m, Math.sin(a + TAU / 16) * m, Math.cos(b) * R, Math.sin(b) * R, .035, .035, P.T, P.T); B.disc(Math.cos(a) * R, Math.sin(a) * R, .045, [P.G], 6); }
  B.disc(0, 0, .08, [P.G], 8);
};
// the dusk guillotine: a tall crescent, a "smile" (vfx.js CRESCENT's shape), bright on its outer rim (W light, H colour, E dark)
const GUILL_V = (P) => (B) => { const w = (t) => Math.pow(Math.sin(PI * t), .5); B.ring(0, .55, .55, 1, P.E, P.H, PI + .25, TAU - .25, 26, w); B.ring(0, .55, .86, 1, P.H, P.W, PI + .25, TAU - .25, 26, w); };
for (const [m, v, k] of [[KNIFE, KNIFE_V, 1.15], [BLADE, BLADE_V, 1.1], [WISP, WISP_V, 1], [THREAD, THREAD_V, 1], [XMARK, XMARK_V, 1], [MOON, NMOON_V, 1], [EYE, CEYE_V, 1], [RAVEN, RAVEN_V, 1.2], [SAW, SAW_V, 1], [WEB, WEB_V, 1], [CRESCENT, GUILL_V, 1]]) TWIN.set(m, [v, k]);
const _pk5 = new WeakMap();
export function voxv(key, rows, pal, o = {}) {
  const T = TWIN.get(rows); if (!T) return lightProp(key, rows, mainCol(rows, pal), o); // (no twin: one smooth lit shape, v4look B)
  let pk = _pk5.get(pal); if (!pk) _pk5.set(pal, (pk = Object.values(pal).join('')));
  return vs('x' + key + pk, T[0](pal), { r: Math.max(rows[0].length, rows.length) * (o.px ?? .12) / 2 * T[1], opacity: o.opacity ?? 1, order: o.order ?? 3, lift: o.lift });
}

export const B05 = { EVADE, weakenOn }; // (the test reads them)

// ------------------------------------------------------------------------------------------------ the skills
export default withAura({
  // ================================================================================== job 1: Shadow Blade (violet and steel)
  // ---- Backcut (STRIKE): a rising cut; she slips half a step aside first (a violet shadow left where she stood). From behind
  // the foe (its back to her) the cut is 50% stronger and exposes it (jobt1.js T1S.expose: its next 3 critical hits +25%)
  'SKL-080': {
    e: { tgt: 'melee', range: 2.6, arc: 1.3, cap: 1, los: true, anim: 'dash', dur: .45, el: 'shadow', tags: ['physical', 'single', 'expose'],
      hits: [{ at: .2, beu: 1.5 }], cost: 15, fx2d: 'flare',
      desc: L('חיתוך עולה וחזק באויב אחד. מכה מאחורי האויב חזקה ב-50% וחושפת אותו: 3 הפגיעות הקריטיות הבאות בו חזקות יותר.', 'A strong rising cut at one foe. Struck from behind, the blow is 50% stronger and exposes the foe: the next 3 critical hits on it are stronger.', 'Un fuerte corte ascendente a un enemigo. Por la espalda, el golpe es un 50 % más fuerte y lo expone: los 3 siguientes golpes críticos contra él son más fuertes.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      const tg = alive(c.tgt) && Math.hypot(c.tgt.pos.x - p.pos.x, c.tgt.pos.z - p.pos.z) < 3.4 ? c.tgt : c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 3.2, arc: 1.4, cap: 1 })[0];
      const behind = !!tg && angDiff(tg.facing ?? 0, Math.atan2(p.pos.x - tg.pos.x, p.pos.z - tg.pos.z)) > 1.9;
      if (behind) c.k *= 1.5;
      play('sv4_080_slip', .8);
      c.kit.afterimage(p.rig, { color: '#2a1a44', op: .6, life: .2 });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? topOf(f, .5) : at(p, p.facing, 1.5, .9);
          const bk = !!f && behind;
          const R0 = f ? Math.max(1.2, Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) + .25) : 1.7; // (v4look B: her own rising arc, smooth, through the foe)
          swing(c, { x: p.pos.x, y: P.y - .1, z: p.pos.z }, p.facing, bk ? { col: '#ff5a8a', hot: '#fff0f4', r: R0 + .35, arc: 2.5, th: .42, roll: 1.2, dir: -1, life: .3 } : { col: '#9a6aff', r: R0, arc: 2.1, th: .34, roll: 1.2, dir: -1, life: .26 });
          kflash(c, P, { color: bk ? '#ff5a8a' : '#b48aff', r: bk ? 1.4 : f ? 1 : .6, life: bk ? .22 : .16 });
          if (bk) { g.jobT1?.T1S?.expose?.(g, f); g.floatAt?.(f.pos, L('מאחור!', 'Behind!', '¡Por detrás!'), 'crit', 2.8, { word: 'BEHIND' }); /* behindfont (Roy 19.11): the yellow BEHIND word (ui.js floatText, js/dmgfont.js) */ g.hitstop?.(.05); play('sv4_080_back', .8); }
          play(f ? 'sv4_080_cut' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_080_slip: { rv: .1, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.4, fc: [[0, 500], [.15, 1300]], a: .02, d: .14, v: .22 }); A.crinkle(t, .1, .12, 2600, 1.5); } },
      sv4_080_cut: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3200], [.07, 1400]], a: .002, d: .08, v: .5 }); A.metal(t, 1650, [1, 2.6, 3.9], [.35, .2, .1], [.2, .12, .08], .08); A.nz(t + .01, { buf: 'brown', type: 'lowpass', f: 900, d: .08, v: .5 }); } },
      sv4_080_back: { rv: .2, f(A, t) { A.metal(t, 2350, [1, 2.76], [.4, .2], [.35, .2], .08); A.tone(t, { w: 'triangle', fc: [[0, 880], [.12, 1320]], a: .005, d: .14, v: .06 }); } },
    },
  },

  // ---- Twin Prick (STRIKE): two short stabs at one foe, one from each hand: two steel needles of light, two pings
  'SKL-081': {
    e: { tgt: 'melee', range: 2.4, arc: 1.1, cap: 1, los: true, anim: 'flurry', dur: .45, el: 'physical', tags: ['physical', 'single'],
      hits: [{ at: .13, beu: .8 }, { at: .29, beu: .8 }], cost: 14, fx2d: 'flare',
      desc: L('שתי דקירות מהירות וקצרות באויב אחד, אחת מכל יד.', 'Two quick, short stabs at one foe, one from each hand.', 'Dos pinchazos rápidos y cortos a un enemigo, uno con cada mano.') },
    run(c) {
      const p = c.p; pose(c);
      runStd(c, {
        impact(c, h, ctr, foes) {
          const i = h.at < .2 ? 0 : 1, side = i ? -1 : 1, f = foes[0], yaw = p.facing, sx = Math.sin(yaw + PI / 2) * .22 * side, sz = Math.cos(yaw + PI / 2) * .22 * side;
          thrust(c, { x: p.pos.x + Math.sin(yaw) * .5 + sx, y: p.pos.y + 1.15 - i * .15, z: p.pos.z + Math.cos(yaw) * .5 + sz }, yaw, { len: f ? Math.max(.4, Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) - 1.1) : .9, kind: 'bolt', width: 1.3, motif: 'spark', mn: 2 });
          if (f) { kflash(c, topOf(f, .55 - i * .1), { color: '#e8ecf2', r: .55, life: .12 }); fx2dMotif(c, 'star', topOf(f, .55 - i * .1), null, .75, 0, P_SILVER); } // (v4look B)
          play(i ? 'sv4_081_tick2' : 'sv4_081_tick1', f ? 1 : .5);
        },
      });
    },
    sfx: {
      sv4_081_tick1: { rv: .15, f(A, t) { A.metal(t, 2600, [1, 2.4], [.3, .12], [.08, .05], .07); A.nz(t, { type: 'highpass', f: 3000, d: .04, v: .25 }); } },
      sv4_081_tick2: { rv: .15, f(A, t) { A.metal(t, 3100, [1, 2.4], [.3, .12], [.09, .05], .07); A.nz(t, { type: 'highpass', f: 3400, d: .045, v: .25 }); A.nz(t + .01, { buf: 'brown', type: 'lowpass', f: 700, d: .05, v: .3 }); } },
    },
  },

  // ---- Needle Fan (STRIKE): five thin knives thrown at once in a narrow fan, standing still; up to 5 foes in a 57-degree arc
  // to 6 m. (Ebon Fan, job 2, is the opposite: seven blades unfolding as a wide melee fan)
  'SKL-084': {
    e: { tgt: 'cone', range: 6, arc: 1.0, cap: 5, los: true, anim: 'throw', dur: .5, el: 'shadow', tags: ['physical', 'aoe', 'thrown'],
      hits: [{ at: .3, beu: 1.25 }], cost: 18, fx2d: 'flare',
      desc: L('מניפה של חמש סכינים דקות נזרקת קדימה בלי לזוז, ופוגעת בעד 5 אויבים בקשת שלפניך, עד 6 מטרים.', 'A fan of five thin knives thrown ahead without moving: it strikes up to 5 foes in the arc before you, up to 6 m away.', 'Un abanico de cinco cuchillos finos lanzado al frente sin moverte: golpea a hasta 5 enemigos en el arco delante de ti, hasta 6 m.') },
    run(c) {
      const p = c.p; pose(c);
      play('sv4_084_fan', .9);
      c.at(.14, null, () => {
        const f0 = p.facing, x0 = p.pos.x, y0 = p.pos.y + 1.15, z0 = p.pos.z;
        for (let i = 0; i < 5; i++) {
          const a = f0 + (i - 2) * .22, sa = Math.sin(a), ca = Math.cos(a), k = voxv('kn.07', KNIFE, K_STEEL, { px: .07, depth: 1, outline: false }); glowFollow(c, k, '#c08aff', .3, .05);
          k.rotation.set(-PI / 2 + .25, a - PI / 2, 0);
          c.kit.add(k, .32, (e, q) => { const d = .5 + 5.8 * q; k.position.set(x0 + sa * d, y0 - .25 * q, z0 + ca * d); setOpacity(k, q < .8 ? 1 : (1 - q) / .2); });
        }
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          for (const f of foes) kflash(c, topOf(f, .6), { color: '#c8b8ff', r: .7, life: .14 });
          if (foes.length) play('sv4_084_hit', .8);
        },
      });
    },
    sfx: {
      sv4_084_fan: { rv: .1, f(A, t) { for (let i = 0; i < 5; i++) A.nz(t + .12 + i * .012, { type: 'bandpass', q: 4, fc: [[0, 2600 + i * 200], [.1, 1200]], a: .002, d: .09, v: .12 }); A.crinkle(t, .1, .1, 1800, 1.2); } },
      sv4_084_hit: { rv: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .06, v: .55 }); A.metal(t + .01, 1900, [1, 2.5], [.2, .1], [.1, .06], .06); A.nz(t + .03, { buf: 'brown', type: 'lowpass', f: 1000, d: .05, v: .35 }); } },
    },
  },

  // ---- Shadow Haste (BUFF, decisions.js PROPOSED: +20% speed, 6 s, written cd 10, cost 15): shadow gathers round her feet; for
  // 6 s she runs 20% faster, a violet wisp at her heels. No dash, no teleport (the manifest's)
  'SKL-083': {
    e: { tgt: 'self', anim: 'fog', dur: .4, el: 'shadow', tags: ['buff', 'speed'], buff: { speed: .2, dur: 6, group: 'haste', rank: 1 }, cost: 15, cd: 10,
      desc: L('הצל נאסף סביב הרגליים: מהירות התנועה עולה ב-20% למשך 6 שניות. בלי זינוק ובלי שיגור.', 'Shadow gathers round your feet: your movement speed rises by 20% for 6 s. No dash, no teleport.', 'La sombra se reúne a tus pies: tu velocidad de movimiento sube un 20 % durante 6 s. Sin embestida ni teletransporte.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_083_gather', .9);
      runStd(c, { buffAt: .15, buff(c) {
        c.kit.shock(p.pos, { color: '#7a5ac8', r0: 1.7, r1: .3, life: .3 });
        // the wisp at her heels while it lasts (not the cast's: a skill cutting in, or the cast's end, leaves it)
        const until = (g.time || 0) + 6;
        const w = voxv('wisp', WISP, WISP_PAL, { px: .09, depth: 1, outline: false });
        c.kit.raw.add(w, 6, (e, k) => {
          if (p.dead || (g.time || 0) > until) return false;
          const f = p.facing, fl = 1 + Math.sin(e.t * 23) * .12, gy = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y);
          w.position.set(p.pos.x - Math.sin(f) * .75, gy + .08, p.pos.z - Math.cos(f) * .75); w.rotation.set(-PI / 2, f - PI / 2, 0);
          w.scale.set(fl, 1, 1); setOpacity(w, (k < .03 ? k / .03 : k > .92 ? (1 - k) / .08 : 1) * .85);
        });
        play('sv4_083_go', .8);
      } });
    },
    sfx: {
      sv4_083_gather: { rv: .15, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 1800], [.2, 500]], a: .05, d: .15, v: .25 }); } },
      sv4_083_go: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 600], [.35, 2400]], a: .02, d: .35, v: .25 }); A.tone(t + .05, { w: 'triangle', fc: [[0, 660], [.3, 990]], a: .02, d: .3, v: .05 }); } },
    },
  },

  // ---- Silent Edge (BUFF): the blade falls silent: a ring of hush closes in on her, a shine runs along her blade; critical
  // chance +15% for 10 s (group 'crit', rank 1: Assassin's Focus outranks it)
  'SKL-085': {
    e: { tgt: 'self', anim: 'gaze', dur: .5, el: 'shadow', tags: ['buff', 'crit'], buff: { crit: .15, dur: 10, group: 'crit', rank: 1 }, cost: 22, cd: 20,
      desc: L('הלהב משתתק ומתחדד: הסיכוי לפגיעה קריטית עולה ב-15% למשך 10 שניות.', 'Your blade falls silent and keen: your critical chance rises by 15% for 10 s.', 'Tu hoja enmudece y se afila: tu probabilidad de crítico sube un 15 % durante 10 s.') },
    run(c) {
      const p = c.p; pose(c);
      play('sv4_085_hush', .9);
      c.kit.shock(p.pos, { color: '#c8b8ff', r0: 2.4, r1: .25, life: .4 });
      runStd(c, { buffAt: .3, buff(c) {
        const f = p.facing;
        thrust(c, at(p, f + .5, .45, 1.05), f, { pal: N_SHINE, pk: 'sh', len: .55, life: .3, tilt: -.4, kind: 'lance', width: .8, motif: 'twinkle', mn: 2 });
        kflash(c, at(p, f, .9, 1.05), { color: '#ffffff', r: .5, life: .14 });
        play('sv4_085_ting', .7);
      } });
    },
    sfx: {
      sv4_085_hush: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.35, 500]], a: .05, d: .3, v: .2 }); } },
      sv4_085_ting: { rv: .3, f(A, t) { A.metal(t, 3520, [1, 2.01], [.3, .1], [.6, .3], .05); } },
    },
  },

  // ---- Venom Kiss (DEBUFF): green venom drips from her blade, then one stab: poisoned 4 s, slowed 20% for 3 s
  'SKL-082': {
    e: { tgt: 'melee', range: 2.6, arc: 1.2, cap: 1, los: true, anim: 'sweep', dur: .5, el: 'poison', tags: ['physical', 'single', 'poison'],
      hits: [{ at: .22, beu: .9 }], dot: { kind: 'poison', n: 4, every: 1, beu: .2, rule: 'refresh' }, cc: [{ k: 'slow', amt: .2, dur: 3 }], cost: 24, fx2d: 'flare',
      desc: L('דקירה בלהב מרוח ברעל: האויב מורעל למשך 4 שניות ומואט ב-20% למשך 3 שניות.', 'A stab with a venom-coated blade: the foe is poisoned for 4 s and slowed by 20% for 3 s.', 'Una puñalada con la hoja untada de veneno: el enemigo queda envenenado 4 s y ralentizado un 20 % durante 3 s.') },
    run(c) {
      const p = c.p; pose(c);
      play('sv4_082_drip', .8);
      c.kit.debris(at(p, p.facing + .6, .45, .9), { n: 4, colors: ['#8fe05a', '#c8ff7a', '#2a6a1a'], size: .08, speed: .4, up: .4, life: .22, y0: .3 });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? topOf(f, .55) : at(p, p.facing, 1.5, 1);
          slash(c, P, p.facing, { pal: P_VENOM, pk: 'vn', roll: .35, tilt: -.9, s0: .45, s1: .95, life: .2, kind: 'flick', size: 2.6, motif: 'drop', mn: 3 });
          if (f) { c.kit.groundMark(f.pos, { kind: 'venom', r: 1, color: '#8fe05a', life: 1.4 }); kflash(c, P, { color: '#b8ff7a', r: .8, life: .15 }); }
          play(f ? 'sv4_082_kiss' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_082_drip: { rv: .2, f(A, t) { A.tone(t, { fc: [[0, 900], [.05, 1500]], a: .002, d: .05, v: .1 }); A.tone(t + .09, { fc: [[0, 800], [.05, 1400]], a: .002, d: .05, v: .08 }); } },
      sv4_082_kiss: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 2600], [.06, 1200]], a: .002, d: .07, v: .4 }); A.nz(t + .04, { type: 'highpass', fc: [[0, 4000], [.3, 2500]], a: .02, d: .3, v: .12 }); A.crinkle(t + .03, .2, .2, 1400, 2); } },
    },
  },

  // ---- Bleeding Thread (DEBUFF, signature): a crimson thread lashes out along a line and cuts up to 3 foes; each bleeds 4 s, and
  // the bleeding STACKS (up to 3 at once on one foe: the manifest's "accumulating bleed"); a red stitch on each foe it cut
  'SKL-086': {
    e: { tgt: 'line', range: 5.5, width: 1.2, cap: 3, los: true, anim: 'wave', dur: .55, el: 'physical', tags: ['physical', 'line', 'bleed'],
      hits: [{ at: .26, beu: .7 }], dot: { kind: 'bleed', n: 4, every: 1, beu: .25, rule: 'stack', max: 3 }, cost: 28,
      desc: L('חוט ארגמן נשלף לאורך קו ופוגע בעד 3 אויבים. כל אחד מהם מדמם 4 שניות; הדימום מצטבר עד 3 פעמים.', 'A crimson thread lashes along a line and cuts up to 3 foes. Each bleeds for 4 s; the bleeding stacks up to 3 times.', 'Un hilo carmesí azota a lo largo de una línea y corta a hasta 3 enemigos. Cada uno sangra 4 s; el sangrado se acumula hasta 3 veces.') },
    run(c) {
      const p = c.p, f = p.facing, x0 = p.pos.x, z0 = p.pos.z, y0 = p.pos.y; pose(c);
      play('sv4_086_whip', .9);
      c.at(.1, null, () => {
        // the thread: 72 cubes of .07 m (5 m) from her hand, lashing out to full length by the blow (.26), held, then slack and gone
        const th = voxv('thr.07', THREAD, THREAD_PAL, { px: .07, depth: 1, outline: false });
        c.kit.add(th, .5, (e, k) => {
          const out = Math.min(1, e.t / .16), sag = e.t > .26 ? (e.t - .26) / .24 : 0;
          th.rotation.set(-1.2 + sag * .5, f - PI / 2, Math.sin(e.t * 40) * .02 * (1 - out));
          const sc = Math.max(.02, ease(out)), d = .45 + 2.52 * sc; // (the model is centred: its middle moves out as it stretches)
          th.scale.set(sc, 1, 1); th.position.set(x0 + Math.sin(f) * d, y0 + 1.05 - sag * .5, z0 + Math.cos(f) * d);
          setOpacity(th, sag > .5 ? (1 - sag) / .5 : 1);
        });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          for (const e of foes) {
            const x = voxv('xb.06', XMARK, X_BLOOD, { px: .06, depth: 1, outline: false }), P = topOf(e, .55);
            c.kit.add(x, .7, (en, k, dt, cam) => { x.position.set(e.pos.x, P.y, e.pos.z); bill(x, cam); const s = k < .2 ? .4 + k * 3 : 1; x.scale.set(s, s, s); setOpacity(x, k < .6 ? 1 : (1 - k) / .4); });
          }
          play(foes.length ? 'sv4_086_snap' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_086_whip: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 6, fc: [[0, 1200], [.22, 4200]], a: .01, d: .22, v: .2 }); } },
      sv4_086_snap: { rv: .2, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 1400], [.06, 600]], a: .001, d: .07, v: .14 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 1800], [.12, 700]], a: .002, d: .12, v: .4 }); A.crinkle(t + .03, .15, .18, 1200, 2); } },
    },
  },

  // ---- Dagger Rain (AOE, the job's 8th): a small volley: she flings a fistful upward; on the circle she chose (telegraphed),
  // steel daggers drop tip-down in two waves and stand in the ground a moment; up to 6 foes, 2 blows each (Roy 19.11: a job-1
  // skill at most 2 ticks, skillsv4/ticks.js: was three waves of .45, the same 1.35 in all)
  'SKL-087': {
    e: { tgt: 'point', range: 8, radius: 2.6, cap: 6, los: true, tele: true, anim: 'prophecy', dur: .9, el: 'shadow', tags: ['physical', 'aoe', 'thrown'],
      hits: [{ at: .55, beu: .675, n: 2, every: .28 }], cost: 32, fx2d: false,
      desc: L('מטח סכינים קטן נופל מהשמיים על המעגל שנבחר, בשני גלים, על עד 6 אויבים.', 'A small volley of daggers falls from the sky onto the circle you choose, in two waves, on up to 6 foes.', 'Una pequeña lluvia de dagas cae del cielo sobre el círculo que eliges, en dos oleadas, sobre hasta 6 enemigos.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_087_toss', .9);
      c.kit.debris(at(p, p.facing, .3, 1.3), { n: 4, colors: ['#e8ecf2', '#9a8ad0'], size: .07, speed: .6, up: 9, gravity: 10, life: .45 });
      // two waves of four daggers; each wave lands on its blow (.55, .83), dropping from 4.5 m for .2 s
      const SPOT = [[.15, .3], [1.6, .55], [3.3, .7], [4.8, .4], [.9, .85], [2.4, .2], [4.1, .9], [5.6, .6], [.5, .62], [2.0, .9], [3.7, .25], [5.2, .8]];
      for (let w = 0; w < 2; w++) c.at(.35 + w * .28, null, () => {
        const P = c.point; if (!P) return;
        for (let j = 0; j < 4; j++) {
          const [a, r] = SPOT[w * 4 + j], x = P.x + Math.sin(a) * r * 2.4, z = P.z + Math.cos(a) * r * 2.4, gy = c.kit.raw.ground(x, z, P.y);
          const k = voxv('kd.08', KNIFE, K_STEEL, { px: .08, depth: 1, outline: false }); k.rotation.set(0, a, -PI / 2); glowFollow(c, k, '#b060ff', .22, .05);
          c.kit.add(k, .62, (e, q) => { const tq = e.t / .2, y = tq < 1 ? gy + .35 + 4.5 * (1 - tq * tq) : gy + .35; k.position.set(x, y, z); setOpacity(k, e.t < .45 ? 1 : Math.max(0, 1 - (e.t - .45) / .17)); });
        }
      });
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 2.6, life, color: '#b48aff' }); },
        impact(c, h, ctr, foes, i) {
          if (i === 1) { c.kit.shock(ctr, { color: '#b48aff', r0: .4, r1: 2.8, life: .3 }); g.shake?.(.1); }
          play('sv4_087_thunk', .6 + i * .3);
        },
      });
    },
    sfx: {
      sv4_087_toss: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 700], [.25, 2600]], a: .02, d: .25, v: .25 }); A.crinkle(t + .05, .15, .12, 3200, 1.5); } },
      sv4_087_thunk: { rv: .25, f(A, t) { for (let i = 0; i < 3; i++) { A.nz(t + i * .025, { buf: 'brown', type: 'lowpass', f: 1300, d: .05, v: .4 }); A.metal(t + i * .025, 1700 + i * 230, [1, 2.4], [.15, .06], [.07, .04], .06); } } },
    },
  },

  // ================================================================================== job 2: Twilight Assassin (dusk colours)
  // ---- Shade Slip (MOBILITY, pure: decisions.js PURE_MOBILITY, cd 4): she melts into shadow and steps out 6 m ahead; no blow,
  // and for a moment none lands on her (i-frames)
  'SKL-088': {
    e: { tgt: 'dash', move: 6, width: 1.2, cap: 1, anim: 'dash', dur: .45, el: 'shadow', tags: ['movement', 'mobility', 'stealth'], iframes: .35, hits: [], cost: 26, cd: 4,
      desc: L('היעלמות לתוך הצל והופעה 6 מטרים קדימה. בלי נזק; לרגע קצר שום מכה לא פוגעת.', 'You vanish into shadow and reappear 6 m ahead. No damage; for a brief moment no blow lands on you.', 'Te desvaneces en la sombra y reapareces 6 m más adelante. Sin daño; por un instante ningún golpe te alcanza.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_088_vanish', .9);
      runStd(c, {
        dashStart(c) {
          c.kit.afterimage(p.rig, { color: '#140a24', op: .75, life: .5 });
          if (SMOOTH.on) { const H = { x: 0, y: 0, z: 0 }; trG(c, () => { H.x = p.pos.x; H.y = p.pos.y + .9; H.z = p.pos.z; return H; }, { glowOnly: true, gc: '#b060ff', dur: .35, size: .09 }); glowSmoke(c, p.pos, { color: '#4a2a7a', warm: '#2a1a44', r: .8, n: 6, life: .8, force: true }); } // (Phase C: her shadow's violet line where she went)
          else c.kit.debris(p.pos, { n: 8, colors: ['#2a1a44', '#6a3a8a', '#c04ad8'], size: .16, speed: 1.4, up: 2.2, gravity: 1, life: .7, y0: .6 });
        },
        dashStep(c, pos) { if (Math.random() < .4) g.fx?.spawn?.(V.set(pos.x, pos.y + .5, pos.z), 1, { colors: ['#2a1a44', '#6a3a8a'], speed: .4, gravity: -1, life: .4, size: .12 }); },
        dashEnd(c, pos) {
          c.kit.shock(pos, { color: '#c04ad8', r0: 1.4, r1: .3, life: .25 });
          c.kit.debris(pos, { n: 6, colors: ['#2a1a44', '#ff7a5a', '#6a3a8a'], size: .14, speed: 1.8, up: 1.6, gravity: 2, life: .55, y0: .5 });
          play('sv4_088_appear', .8);
        },
      });
    },
    sfx: {
      sv4_088_vanish: { rv: .1, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 2600], [.25, 400]], a: .01, d: .25, v: .3 }); } },
      sv4_088_appear: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 400], [.12, 1800]], a: .005, d: .12, v: .25 }); A.tone(t, { w: 'triangle', fc: [[0, 330], [.1, 220]], d: .1, v: .06 }); } },
    },
  },

  // ---- Crosscut (STRIKE): two crossed dusk cuts ahead, at up to 2 foes; the X burns on what they cut for a moment
  'SKL-093': {
    e: { tgt: 'melee', range: 2.8, arc: 1.4, cap: 2, los: true, anim: 'sweep', dur: .5, el: 'shadow', tags: ['physical', 'cone'],
      hits: [{ at: .15, beu: 1.1 }, { at: .32, beu: 1.1 }], cost: 24, fx2d: 'flare',
      desc: L('שני חיתוכים מוצלבים מלפנים, על עד 2 אויבים. ה-X נצרב לרגע על הנפגעים.', 'Two crossed cuts ahead, at up to 2 foes. The X burns on them for a moment.', 'Dos cortes cruzados al frente, a hasta 2 enemigos. La X arde en ellos un instante.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      runStd(c, {
        impact(c, h, ctr, foes) {
          const second = h.at > .2, f = foes[0], P = f ? topOf(f, .55) : at(p, p.facing, 1.6, 1);
          const R0 = f ? Math.max(1.2, Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) + .2) : 1.7; // (v4look B: two smooth diagonal arcs that cross)
          swing(c, { x: p.pos.x, y: P.y, z: p.pos.z }, p.facing, { col: second ? '#c04ad8' : '#ff7a5a', hot: '#ffe6c8', r: R0, arc: 1.7, th: .36, roll: second ? -.85 : .85, dir: second ? -1 : 1, life: second ? .3 : .26 });
          if (second) for (const e of foes) {
            const x = voxv('xd.12', XMARK, X_DUSK, { px: .12, depth: 1, outline: false }), Y = topOf(e, .6).y;
            c.kit.add(x, .7, (en, k, dt, cam) => { x.position.set(e.pos.x, Y, e.pos.z); bill(x, cam); const s = .8 + k * .4; x.scale.set(s, s, s); setOpacity(x, 1 - k); });
            kflash(c, { x: e.pos.x, y: Y, z: e.pos.z }, { color: '#ff9a6a', r: 1, life: .16 });
          }
          if (second && foes.length) g.hitstop?.(.04);
          play(second ? 'sv4_093_b' : 'sv4_093_a', .9);
        },
      });
    },
    sfx: {
      sv4_093_a: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 2.2, fc: [[0, 1400], [.1, 3000]], a: .005, d: .1, v: .35 }); A.metal(t + .02, 1200, [1, 2.7], [.2, .1], [.15, .1], .06); } },
      sv4_093_b: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 2.2, fc: [[0, 3000], [.1, 1300]], a: .005, d: .1, v: .38 }); A.metal(t + .02, 1500, [1, 2.7, 4.2], [.3, .15, .08], [.3, .2, .1], .08); A.tone(t + .03, { w: 'triangle', fc: [[0, 520], [.25, 390]], d: .25, v: .05 }); } },
    },
  },

  // ---- Razor Waltz (STRIKE): four stabs where she stands, each from another side of the foe (the four steps of a waltz round
  // it: a violet-rose crescent turns on its front, its right, its back and its left, the four standing round it), then a twirl
  'SKL-089': {
    e: { tgt: 'melee', range: 2.6, arc: 1.4, cap: 1, los: true, anim: 'whirl', dur: .75, el: 'shadow', tags: ['physical', 'single'],
      hits: [{ at: .14, beu: .62, n: 4, every: .13 }], cost: 28, fx2d: 'flare',
      desc: L('ארבע דקירות במקום, כל אחת מכיוון אחר, כמו צעדי ואלס סביב אויב אחד.', 'Four stabs in place, each from another side, like waltz steps round a single foe.', 'Cuatro puñaladas sin moverte, cada una desde otro lado, como pasos de vals alrededor de un enemigo.') },
    run(c) {
      const p = c.p; pose(c);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const f = foes[0], P = f ? topOf(f, .55) : at(p, p.facing, 1.5, 1), a = p.facing + i * PI / 2, back = a + PI;
          // a violet-rose crescent on the side of this step, turning on round the foe (the waltz): four of them stand round it at once
          slash(c, { x: P.x + Math.sin(back) * .55, y: P.y + (i % 2 ? .2 : -.05), z: P.z + Math.cos(back) * .55 }, back + PI / 2, { pal: P_DUSK2, pk: 'wz', px: .075, roll: i % 2 ? .5 : -.5, tilt: -.95, s0: .55, s1: 1.05, life: .38, spin: 1.2, kind: 'flick', thick: 1.3, mirror: i % 2 === 1, motif: 'shard', mn: 1 });
          if (f) kflash(c, P, { color: '#ff9a6a', r: .55, life: .1 });
          if (i === 3) c.kit.shock(f ? f.pos : P, { color: '#ff7a5a', r0: .2, r1: 1.3, life: .3 });
          play(i === 3 ? 'sv4_089_twirl' : 'sv4_089_stab', f ? .9 : .5);
        },
      });
    },
    sfx: {
      sv4_089_stab: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2400], [.05, 1600]], a: .002, d: .05, v: .3 }); A.metal(t, 2000, [1, 2.3], [.2, .08], [.06, .04], .06); } },
      sv4_089_twirl: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 900], [.2, 2600]], a: .01, d: .2, v: .3 }); A.metal(t, 2600, [1, 2.3, 3.6], [.3, .14, .07], [.25, .15, .1], .08); } },
    },
  },

  // ---- Ebon Fan (STRIKE): seven ebony blades unfold before her in a wide fan (125 degrees, 3.6 m) and snap shut on up to 5
  // foes; a melee fan, not a throw (Needle Fan is the throw)
  'SKL-091': {
    e: { tgt: 'cone', range: 3.6, arc: 2.2, cap: 5, los: true, anim: 'fireball', dur: .55, el: 'shadow', tags: ['physical', 'cone'],
      hits: [{ at: .26, beu: 2.0 }], cost: 32, fx2d: 'flare',
      desc: L('מניפה של שבעה להבי הובנה נפתחת מלפנים בקשת רחבה ופוגעת בעד 5 אויבים קרובים.', 'A fan of seven ebony blades opens wide before you and strikes up to 5 foes near you.', 'Un abanico de siete hojas de ébano se abre ante ti y golpea a hasta 5 enemigos cercanos.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_091_unfurl', .9);
      c.at(.1, null, () => swing(c, { x: p.pos.x, y: p.pos.y + .95, z: p.pos.z }, p.facing, { col: '#6a2a8a', hot: '#ff9a7a', r: 3.3, arc: 2.2, th: .5, tilt: -.12, sweep: .4, s0: .35, life: .4 })); // (v4look B: the fan, smooth)
      c.at(.08, null, () => {
        const f0 = p.facing, x0 = p.pos.x, y0 = p.pos.y + 1, z0 = p.pos.z;
        for (let i = 0; i < 7; i++) {
          const a1 = f0 + (i - 3) * .34, b = voxv('be.09', BLADE, B_EBON, { px: .09, depth: 1, outline: false });
          c.kit.add(b, .42, (e, q) => {
            // closed (all along her facing) -> open (.18 s) -> held -> snaps shut and fades
            const o = q < .43 ? ease(q / .43) : q < .65 ? 1 : 1 - (q - .65) / .35, a = f0 + (a1 - f0) * o, d = .55 + .55 * (.4 + .6 * o) + .5;
            b.position.set(x0 + Math.sin(a) * d, y0 - .1 * o, z0 + Math.cos(a) * d); b.rotation.set(-PI / 2 + .35, a - PI / 2, 0);
            const s = .5 + .5 * o; b.scale.set(s * 1.4, s, 1); setOpacity(b, q < .7 ? 1 : (1 - q) / .3);
          });
        }
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          for (const e of foes) { kflash(c, topOf(e, .6), { color: '#ff9a7a', r: .9, life: .15 }); }
          c.kit.shock(at(p, p.facing, 1.2, 0), { color: '#c04ad8', r0: .3, r1: 2.2, life: .25 });
          if (foes.length) { g.hitstop?.(.04); play('sv4_091_bite', .9); }
        },
      });
    },
    sfx: {
      sv4_091_unfurl: { rv: .1, f(A, t) { A.crk(t + .05, .2, [60, 160], .25, 2200, 'bandpass', 2); A.nz(t + .05, { type: 'bandpass', q: 1.5, fc: [[0, 600], [.2, 1600]], a: .02, d: .2, v: .2 }); } },
      sv4_091_bite: { rv: .25, f(A, t) { A.metal(t, 740, [1, 2.2, 3.5, 5.1], [.4, .25, .15, .08], [.3, .2, .15, .1], .1); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .12, v: .6 }); } },
    },
  },

  // ---- Assassin's Focus (BUFF): a crimson eye opens over her head and narrows to a slit: critical chance +30% and power +10%
  // for 5 s. The same group as Silent Edge at a higher rank: shorter, stronger, it replaces it (Silent Edge cannot overwrite it)
  'SKL-090': {
    e: { tgt: 'self', anim: 'cast', dur: .55, el: 'shadow', tags: ['buff', 'crit'], buff: { crit: .3, power: .1, dur: 5, group: 'crit', rank: 2 }, cost: 34, cd: 26,
      desc: L('כל הקשב מתמקד בטרף: הסיכוי לפגיעה קריטית עולה ב-30% והכוח ב-10%, למשך 5 שניות. חזק מלהב שקט ומחליף אותו.', 'All your attention narrows to the prey: critical chance +30% and power +10% for 5 s. Stronger than Silent Edge, and replaces it.', 'Toda tu atención se centra en la presa: probabilidad de crítico +30 % y poder +10 % durante 5 s. Más fuerte que Filo silencioso, y lo reemplaza.') },
    run(c) {
      const p = c.p; pose(c);
      play('sv4_090_beat', .9);
      const eye = voxv('eye.1', EYE, EYE_PAL, { px: .1, depth: 1, outline: false });
      c.kit.add(eye, .85, (e, k, dt, cam) => {
        eye.position.set(p.pos.x, p.pos.y + 2.55, p.pos.z); bill(eye, cam);
        const open = k < .3 ? ease(k / .3) : k < .55 ? 1 : Math.max(.15, 1 - (k - .55) / .25 * .85);
        eye.scale.set(1 + (1 - open) * .3, open, 1); setOpacity(eye, k < .85 ? 1 : (1 - k) / .15);
      });
      runStd(c, { buffAt: .3, buff(c) {
        c.kit.groundMark(p.pos, { kind: 'sigil', r: 1.3, color: '#e0203a', life: .9, grow: .25 });
        play('sv4_090_lock', .8);
      } });
    },
    sfx: {
      sv4_090_beat: { rv: .1, f(A, t) { A.tone(t, { fc: [[0, 70], [.08, 45]], a: .003, d: .09, v: .5 }); A.tone(t + .22, { fc: [[0, 70], [.08, 45]], a: .003, d: .09, v: .45 }); } },
      sv4_090_lock: { rv: .25, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 1760], [.3, 1900]], a: .02, d: .3, v: .03, filt: ['bandpass', 2000, 4] }); A.metal(t, 2800, [1, 1.5], [.25, .1], [.3, .2], .06); } },
    },
  },

  // ---- Marked for Night (DEBUFF): a night dart thrown at one foe up to 9 m away; a black moon hangs over it: for 8 s it takes
  // more damage from every source (core 'mark': x1.25, entities.js) and stays revealed (jobt1.js reveal)
  'SKL-094': {
    e: { tgt: 'mark', range: 9, cap: 1, los: true, anim: 'throw', dur: .5, el: 'shadow', tags: ['physical', 'single', 'mark'],
      hits: [{ at: .32, beu: 1.3 }], cc: [{ k: 'mark', dur: 8 }], cost: 34,
      desc: L('חץ לילה נזרק לאויב אחד עד 9 מטרים: ירח שחור מסמן אותו, ולמשך 8 שניות הוא מקבל יותר נזק מכל מקור.', 'A night dart thrown at one foe up to 9 m away: a black moon marks it, and for 8 s it takes more damage from every source.', 'Un dardo nocturno lanzado a un enemigo a hasta 9 m: una luna negra lo marca y durante 8 s recibe más daño de toda fuente.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_094_flick', .8);
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; if (!f) return;
          kflash(c, topOf(f, .6), { color: '#c04ad8', r: 1, life: .16 });
          f.revealUntil = Math.max(f.revealUntil || 0, (g.time || 0) + 8);
          // the moon over it while the mark lasts (not the cast's: it outlives the cast; gone when the foe dies or the mark ends)
          const m = voxv('moon.1', MOON, MOON_PAL, { px: .1, depth: 2, outline: false }), until = (g.time || 0) + 8;
          c.kit.raw.add(m, 8, (e, k) => {
            if (!alive(f) || (g.time || 0) > until) return false;
            m.position.set(f.pos.x, f.pos.y + (f.T?.height || 1.8) + 1.25 + Math.sin(e.t * 3) * .07, f.pos.z); // (over its HP plate) m.rotation.y = e.t * 1.6;
            const s = e.t < .2 ? .3 + e.t * 3.5 : 1; m.scale.set(s, s, s); setOpacity(m, k > .93 ? (1 - k) / .07 : 1);
          });
          play('sv4_094_mark', .8);
        },
      });
      // the dart: from her hand to the foe it marked (or straight ahead, 9 m)
      c.at(.12, null, () => {
        const T = c.markTgt, x0 = p.pos.x, z0 = p.pos.z, y0 = p.pos.y + 1.2, f = p.facing;
        const d = voxv('kn.05n', KNIFE, K_NIGHT, { px: .05, depth: 1, outline: false });
        c.kit.add(d, .2, (e, q) => {
          const tx = alive(T) ? T.pos.x : x0 + Math.sin(f) * 9, tz = alive(T) ? T.pos.z : z0 + Math.cos(f) * 9, ty = alive(T) ? T.pos.y + (T.T?.height || 1.8) * .6 : y0;
          d.position.set(x0 + (tx - x0) * q, y0 + (ty - y0) * q + Math.sin(q * PI) * .3, z0 + (tz - z0) * q); d.rotation.set(-PI / 2 + .3, Math.atan2(tx - x0, tz - z0) - PI / 2, 0);
        });
      });
    },
    sfx: {
      sv4_094_flick: { rv: .1, f(A, t) { A.nz(t + .1, { type: 'bandpass', q: 5, fc: [[0, 3600], [.2, 1500]], a: .003, d: .2, v: .15 }); } },
      sv4_094_mark: { rv: .4, f(A, t) { A.metal(t, 330, [1, 2.76, 5.4], [.3, .15, .08], [1.2, .8, .4], .07); A.tone(t, { w: 'sine', fc: [[0, 165], [.8, 150]], a: .01, d: .8, v: .08, vib: [5, 8, .3] }); } },
    },
  },

  // ---- Sable Trap (CONTROL): a web of black silk is laid on the ground up to 6 m ahead and waits (12 s); the first foe to step
  // in springs it: every foe within 2.4 m (6 at most) is held in place 2.5 s (an elite half; a boss only slowed: the core's rule)
  'SKL-092': {
    e: { tgt: 'point', range: 6, radius: 2.4, cap: 6, los: true, anim: 'slam', dur: .5, el: 'shadow', tags: ['control', 'trap', 'root'], hits: [],
      cc: [{ k: 'root', dur: 2.5, elite: .5, boss: 0 }], cost: 36, cd: 14,
      desc: L('מלכודת חוטים שחורים נפרשת על הקרקע עד 6 מטרים קדימה ומחכה עד 12 שניות. האויב הראשון שנכנס סוגר אותה: כל האויבים בטווח 2.4 מטרים (עד 6) נתפסים במקום ל-2.5 שניות.', 'A web of black silk is laid on the ground up to 6 m ahead and waits up to 12 s. The first foe to step in springs it: every foe within 2.4 m (6 at most) is held in place for 2.5 s.', 'Una red de seda negra se tiende en el suelo hasta 6 m por delante y espera hasta 12 s. El primer enemigo que entra la cierra: todo enemigo a 2,4 m (6 como máximo) queda inmovilizado 2,5 s.') },
    run(c) {
      const g = c.g; pose(c);
      play('sv4_092_lay', .8);
      runStd(c, {});
      c.at(.3, 'launch', () => {
        const pt = c.point || c.aimPoint(6), gy = c.kit.raw.ground(pt.x, pt.z, pt.y);
        if (SMOOTH.on) { glowRing(c, { x: pt.x, y: gy, z: pt.z }, { color: '#9a5aff', r0: .4, r: 2.4, w: .2, life: .6, e: 2 }); groundLight(c, { x: pt.x, y: gy, z: pt.z }, { color: '#7a3aff', r: 2.6, life: .9, lamp: false, e: .7 }); } // (Phase C: the trap's ring of violet light as it is laid)
        let web = null;
        trap(c, { x: pt.x, y: gy, z: pt.z }, {
          life: 12, r: 2.4, arm: .4, every: .1,
          look() {
            const w = voxv('web.17', WEB, WEB_PAL, { px: .17, depth: 1, outline: false });
            w.position.set(pt.x, gy + .06, pt.z); w.rotation.set(-PI / 2, 0, 0);
            web = c.kit.add(w, 12, (e, k) => { const s = e.t < .25 ? .3 + e.t * 2.8 : 1; w.scale.set(s, s, s); setOpacity(w, k > .95 ? (1 - k) / .05 : .85 + Math.sin(e.t * 4) * .1); });
            web.launched = true; // (a skill cutting into the cast leaves the web with its trap)
            c.kit.shock({ x: pt.x, y: gy, z: pt.z }, { color: '#6a4a9a', r0: .3, r1: 2.4, life: .3 }).launched = true;
          },
          fire(foes) {
            web?.kill?.();
            for (const f of c.core.targets({ kind: 'circle', x: pt.x, z: pt.z, r: 2.4, cap: 6, los: false })) {
              c.core.cc(c, f, c.e.cc[0], pt);
              const wl = c.kit.wall(f.pos, { color: '#2a1a44', r0: .9, r1: .45, h: 1.4, layers: 3, life: .6 }); wl.launched = true;
            }
            const sp = c.kit.shock({ x: pt.x, y: gy, z: pt.z }, { color: '#c8c0e8', r0: 2.6, r1: .3, life: .3 }); sp.launched = true;
            const w2 = voxv('web.17', WEB, WEB_PAL, { px: .17, depth: 1, outline: false }); w2.rotation.set(-PI / 2, 0, 0);
            const wu = c.kit.add(w2, .45, (e, k) => { w2.position.set(pt.x, gy + .06 + k * .9, pt.z); const s = 1 - k * .7; w2.scale.set(s, s, s); setOpacity(w2, 1 - k); }); wu.launched = true;
            g.hitstop?.(.04); play('sv4_092_snap', 1); void foes;
          },
        });
      });
    },
    sfx: {
      sv4_092_lay: { rv: .15, f(A, t) { A.crinkle(t + .2, .25, .2, 900, 1.5); A.tone(t + .25, { w: 'triangle', fc: [[0, 180], [.2, 140]], d: .2, v: .06 }); } },
      sv4_092_snap: { rv: .2, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 520], [.05, 260], [.3, 240]], a: .001, d: .3, v: .1, filt: ['lowpass', 2200] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 3000], [.1, 900]], a: .001, d: .12, v: .4 }); A.crinkle(t + .05, .3, .25, 700, 1.4); } },
    },
  },

  // ---- Twilight Execution (ULTIMATE II): a dusk ring closes under one foe (the telegraph); three shadow cuts fall on it from
  // every side, stunning it, while she stands still; then a guillotine of dusk drops on it and strikes everyone round it
  // (Roy 19.11: a job-2 skill at most 4 ticks, skillsv4/ticks.js: was eight cuts of .25, the same 2.0 in the cuts)
  'SKL-095': {
    e: { tgt: 'mark', range: 6, radius: 2.6, cap: 6, los: true, tele: true, anim: 'ult', dur: 1.9, el: 'shadow', tags: ['physical', 'single', 'ultimate', 'execute'], ult: true,
      hits: [{ at: .75, beu: .6667, n: 3, every: .28 }, { at: 1.45, beu: 1.0, heavy: true, r: 2.6 }], cc: [{ k: 'stun', dur: .9, elite: .5, boss: 0 }], cost: 250, cd: 90, fx2d: false,
      desc: L('הדמדומים יורדים על אויב אחד: שלושה חיתוכי צל מכל הצדדים מהממים אותו, ואז להב גיליוטינה נופל עליו ופוגע גם בכל מי שסביבו (עד 6). בלי לזוז מהמקום.', 'Dusk falls on one foe: three shadow cuts from every side stun it, then a guillotine blade falls on it and strikes everyone round it too (6 at most). All without moving from your place.', 'El crepúsculo cae sobre un enemigo: tres cortes de sombra desde todos los lados lo aturden y luego una hoja de guillotina cae sobre él y golpea también a todos a su alrededor (6 como máximo). Sin moverte de tu sitio.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_095_dusk', 1);
      const spot = () => (alive(c.markTgt) ? c.markTgt.pos : c.aimPoint(6));
      c.at(.05, null, () => g.flash?.(.08, '#3a1050'));
      runStd(c, {
        telegraph(c, pt, life) {
          const P = spot(); c.kit.telegraph(P, { r: 2.6, life: life + .7, color: '#ff7a5a' });
          c.kit.groundMark(P, { kind: 'sigil', r: 1.8, color: '#c04ad8', life: 1.45, grow: .3 }); // (gone as the guillotine falls)
        },
        impact(c, h, ctr, foes, i) {
          const T = alive(c.markTgt) ? c.markTgt : null, P = T ? topOf(T, .55) : { x: ctr.x, y: ctr.y + 1, z: ctr.z };
          if (!h.heavy) {
            // a cut from the side i: the three go round the foe, dusk and violet in turn
            const a = i * TAU / 3 + .4;
            slash(c, { x: P.x - Math.sin(a) * .25, y: P.y + (i % 2 ? .2 : -.1), z: P.z - Math.cos(a) * .25 }, a, { pal: i % 2 ? P_DUSK2 : P_DUSK, pk: i % 2 ? 'dv' : 'dk', px: .08, roll: (i % 3 - 1) * .9, tilt: -.25, s0: .7, s1: 1.25, life: .18, kind: i % 3 ? 'cut' : 'cleave', thick: 1.2, motif: 'ember', mn: 2 });
            if (T) kflash(c, P, { color: i % 2 ? '#e080ff' : '#ffb08a', r: .7, life: .08 });
            play('sv4_095_cut', .5 + i * .15);
            return;
          }
          // the guillotine: a tall crescent drops from 3.4 m in .12 s
          const gl = voxv('gl.2', CRESCENT, P_GUILL, { px: .2, depth: 2, outline: false }), y1 = ctr.y + .9, yaw = p.facing;
          gl.rotation.set(0, yaw, PI);
          c.kit.add(gl, .55, (e, k) => { const q = Math.min(1, e.t / .12); gl.position.set(ctr.x, y1 + 3.4 * (1 - q * q), ctr.z); setOpacity(gl, e.t < .3 ? 1 : Math.max(0, 1 - (e.t - .3) / .25)); });
          c.kit.wall(ctr, { color: '#ff7a5a', r0: .5, r1: 3, h: 1, layers: 3, life: .5 });
          burst(c, { x: ctr.x, y: c.kit.raw.ground(ctr.x, ctr.z, ctr.y) + .12, z: ctr.z }, { col: '#ff7a5a', r: 3.4, life: .5, flat: true }); burst(c, { x: ctr.x, y: ctr.y + 1.6, z: ctr.z }, { col: '#e080ff', r: 2.6, life: .4 }); // (v4look B, was a crack decal)
          kflash(c, T ? topOf(T, .6) : { x: ctr.x, y: ctr.y + 1.1, z: ctr.z }, { color: '#ffd8b0', r: 1.8, life: .22 });
          g.flash?.(.14, '#ffb08a'); g.shake?.(.45); g.hitstop?.(.09); play('sv4_095_fall', 1);
        },
      });
    },
    sfx: {
      sv4_095_dusk: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 98], [.7, 147]], a: .25, d: .6, v: .1, filt: ['lowpass', 700] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 300], [.7, 1400]], a: .4, d: .4, v: .25 }); } },
      sv4_095_cut: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 3200], [.05, 1500]], a: .002, d: .05, v: .3 }); A.metal(t, 2100, [1, 2.4], [.15, .06], [.06, .04], .06); } },
      sv4_095_fall: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 5000], [.12, 1200]], a: .01, d: .12, v: .4 }); A.metal(t + .1, 420, [1, 2.1, 3.3, 4.7], [.5, .3, .2, .1], [1, .7, .5, .3], .14); A.tone(t + .1, { fc: [[0, 90], [.4, 35]], a: .002, d: .45, v: .7 }); A.nz(t + .1, { buf: 'brown', type: 'lowpass', f: 600, d: .4, v: .8 }); } },
    },
  },

  // ================================================================================== job 3: Blade Dancer (silver and rose)
  // ---- Mirror Knives (STRIKE): one silver cut; then two mirror blades of shadow repeat it from her right and her left, and a
  // glass reflection of her stands beside her for a breath
  'SKL-097': {
    e: { tgt: 'melee', range: 2.8, arc: 1.3, cap: 1, los: true, anim: 'sweep', dur: .6, el: 'shadow', tags: ['physical', 'single', 'echo'],
      hits: [{ at: .16, beu: 1.8 }, { at: .34, beu: .6, n: 2, every: .14 }], cost: 30, fx2d: 'flare',
      desc: L('חיתוך כסוף, ושני להבי מראה מצל חוזרים עליו מימין ומשמאל.', 'A silver cut, then two mirror blades of shadow repeat it from the right and the left.', 'Un corte plateado y luego dos hojas espejo de sombra lo repiten desde la derecha y la izquierda.') },
    run(c) {
      const p = c.p; pose(c);
      play('sv4_097_cut', .9);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const f = foes[0], P = f ? topOf(f, .55) : at(p, p.facing, 1.6, 1);
          if (h.n !== 2) { swing(c, { x: p.pos.x, y: P.y, z: p.pos.z }, p.facing, { col: '#a8c0e0', hot: '#ffffff', r: f ? Math.max(1.2, Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) + .2) : 1.7, arc: 2.3, th: .3, roll: .3, life: .26 }); if (f) kflash(c, P, { color: '#ffffff', r: .8, life: .12 }); return; } // (v4look B)
          const side = i ? -1 : 1, yaw = p.facing + side * .9;
          slash(c, { x: P.x + Math.sin(p.facing + side * PI / 2) * .4, y: P.y + .1, z: P.z + Math.cos(p.facing + side * PI / 2) * .4 }, yaw, { pal: P_GLASS, pk: 'gl', px: .08, roll: -.45 * side, tilt: -.6, s0: .6, s1: 1.2, life: .22, kind: 'cut', mirror: side < 0, span: 1.15, motif: 'shard', mn: 2 });
          if (f) kflash(c, P, { color: '#a89aff', r: .6, life: .1 });
          if (i === 0) { const ai = c.kit.afterimage(p.rig, { color: '#a8b8ff', op: .45, life: .4 }); if (ai?.obj) { ai.obj.position.x += Math.sin(p.facing + PI / 2) * 1.1; ai.obj.position.z += Math.cos(p.facing + PI / 2) * 1.1; } }
          play('sv4_097_echo', .7 - i * .15);
        },
      });
    },
    sfx: {
      sv4_097_cut: { rv: .1, f(A, t) { A.nz(t + .1, { type: 'bandpass', q: 2.5, fc: [[0, 2000], [.08, 4200]], a: .005, d: .09, v: .35 }); A.metal(t + .15, 2640, [1, 2.76], [.3, .15], [.3, .2], .08); } },
      sv4_097_echo: { rv: .2, f(A, t) { A.metal(t, 1980, [1, 1.5, 2.01, 3.1], [.25, .18, .12, .06], [.6, .45, .3, .2], .06); A.nz(t, { type: 'highpass', f: 5000, d: .08, v: .1 }); } },
    },
  },

  // ---- Raven Daggers (STRIKE): three ravens of shadow, a dagger's point for a beak, leave her shoulders and dive on the three
  // nearest foes within 9 m, one each
  'SKL-101': {
    e: { tgt: 'around', radius: 9, cap: 3, los: true, anim: 'summon', dur: .6, el: 'shadow', tags: ['physical', 'multi', 'thrown'],
      hits: [{ at: .5, beu: 2.2 }], cost: 32,
      desc: L('שלושה עורבי צל עם מקור של פגיון יוצאים מהכתפיים וצוללים על שלושת האויבים הקרובים (עד 9 מטרים), אחד על כל אויב.', 'Three shadow ravens, a dagger\'s point for a beak, leave your shoulders and dive on the three nearest foes within 9 m, one each.', 'Tres cuervos de sombra, con la punta de una daga por pico, salen de tus hombros y se lanzan sobre los tres enemigos más cercanos a 9 m, uno a cada uno.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_101_caw', .9);
      c.at(.12, null, () => {
        const foes = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 9, cap: 3 }), f0 = p.facing;
        for (let i = 0; i < 3; i++) {
          const T = foes[i] || null, side = i - 1, x0 = p.pos.x + Math.sin(f0 + side * 1.2) * .5, z0 = p.pos.z + Math.cos(f0 + side * 1.2) * .5, y0 = p.pos.y + 1.6;
          const ex = x0 + Math.sin(f0 + side * .5) * 7, ez = z0 + Math.cos(f0 + side * .5) * 7;
          const r = voxv('rv.06', RAVEN, RAVEN_PAL, { px: .06, depth: 1, outline: false }); glowFollow(c, r, '#9a5aff', .4, .06);
          c.kit.add(r, .4, (e, q) => {
            const tx = alive(T) ? T.pos.x : ex, tz = alive(T) ? T.pos.z : ez, ty = alive(T) ? T.pos.y + (T.T?.height || 1.8) * .6 : y0 + 1.2;
            const u = q, w = 1 - u, mx = x0 + Math.sin(f0 + side * 1.4) * 2, mz = z0 + Math.cos(f0 + side * 1.4) * 2, my = y0 + 1.6; // (a curve: out to the side and up, then down on it)
            const x = w * w * x0 + 2 * w * u * mx + u * u * tx, y = w * w * y0 + 2 * w * u * my + u * u * ty, z = w * w * z0 + 2 * w * u * mz + u * u * tz;
            const dx = 2 * w * (mx - x0) + 2 * u * (tx - mx), dz = 2 * w * (mz - z0) + 2 * u * (tz - mz), dy = 2 * w * (my - y0) + 2 * u * (ty - my);
            r.position.set(x, y, z); r.rotation.set(-PI / 2 - Math.atan2(dy, Math.hypot(dx, dz)) * .6, Math.atan2(dx, dz) - PI / 2, 0);
            r.scale.set(1, .55 + .45 * Math.abs(Math.sin(e.t * 26)), 1); if (!T && q > .75) setOpacity(r, (1 - q) / .25);
          });
        }
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          for (const f of foes) { const P = topOf(f, .6); kflash(c, P, { color: '#d8c8ff', r: .8, life: .14 }); c.kit.debris(P, { n: 3, colors: ['#140e20', '#3a2a5a'], size: .1, speed: 1.6, up: 1.5, gravity: 4, life: .6 }); }
          if (foes.length) { g.hitstop?.(.03); play('sv4_101_hit', .9); }
        },
      });
    },
    sfx: {
      sv4_101_caw: { rv: .2, f(A, t) { for (let i = 0; i < 2; i++) { A.tone(t + i * .14, { w: 'sawtooth', fc: [[0, 900], [.1, 560]], a: .005, d: .12, v: .06, filt: ['bandpass', 1300, 3] }); A.nz(t + i * .14, { type: 'bandpass', q: 3, f: 1500, d: .1, v: .08 }); } A.crinkle(t, .3, .15, 1100, 1.2); } },
      sv4_101_hit: { rv: .25, f(A, t) { for (let i = 0; i < 3; i++) { A.nz(t + i * .03, { type: 'bandpass', q: 2, fc: [[0, 2600], [.05, 1300]], a: .002, d: .05, v: .3 }); A.metal(t + i * .03, 1800 + i * 300, [1, 2.5], [.2, .08], [.08, .05], .06); } } },
    },
  },

  // ---- Sevenfold Cut (STRIKE): six blows at a changing rhythm: three fast, two short-and-sharp, one heavy to end (the
  // crescents turn from silver to rose, the last a white-rose cross); up to 2 foes (Roy 19.11: a job-3 skill at most 6 ticks,
  // skillsv4/ticks.js: was seven, six of .45 and the heavy .7; the same 3.4 in all)
  'SKL-096': {
    e: { tgt: 'melee', range: 2.8, arc: 1.6, cap: 2, los: true, anim: 'flurry', dur: .9, el: 'shadow', tags: ['physical', 'cone', 'combo'],
      hits: [{ at: .1, beu: .54 }, { at: .17, beu: .54 }, { at: .23, beu: .54 }, { at: .37, beu: .54 }, { at: .49, beu: .54 }, { at: .68, beu: .7, heavy: true }], cost: 40, fx2d: 'flare',
      desc: L('שש פגיעות בקצב משתנה: שלוש מהירות, שתיים חדות ואחת כבדה לסיום, על עד 2 אויבים.', 'Six blows at a changing rhythm: three fast, two sharp and one heavy to end, at up to 2 foes.', 'Seis golpes a ritmo cambiante: tres rápidos, dos secos y uno pesado para terminar, a hasta 2 enemigos.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      const ROLL = [.6, -.5, .2, 1.1, -1.0, 0], hs = c.e.hits;
      runStd(c, {
        impact(c, h, ctr, foes) {
          const i = hs.indexOf(h), f = foes[0], P = f ? topOf(f, .55) : at(p, p.facing, 1.6, 1);
          if (i < 5) {
            slash(c, P, p.facing + (i % 2 ? .25 : -.25), { pal: i < 3 ? P_SILVER : P_ROSE, pk: i < 3 ? 'sv' : 'ro', px: .07, roll: ROLL[i], tilt: -.6, s0: .55, s1: 1.1, life: .16, kind: 'flick', size: 2.4 + i * .25, thick: .8, motif: i === 6 ? 'star' : 'spark', mn: i === 6 ? 3 : 1 });
            if (f) kflash(c, P, { color: i < 3 ? '#ffffff' : '#ff9ac0', r: .55, life: .09 });
            play('sv4_096_cut', .55 + i * .06);
            return;
          }
          const R0 = f ? Math.max(1.3, Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) + .3) : 1.8; // (v4look B: the heavy end, two big smooth arcs crossing)
          swing(c, { x: p.pos.x, y: P.y, z: p.pos.z }, p.facing, { col: '#ff6a9a', hot: '#fff0f4', r: R0, arc: 2.3, th: .4, roll: .8, dir: 1, life: .32 });
          swing(c, { x: p.pos.x, y: P.y, z: p.pos.z }, p.facing, { col: '#a8c0e0', hot: '#ffffff', r: R0, arc: 2.3, th: .4, roll: -.8, dir: -1, life: .32 });
          c.kit.shock(f ? f.pos : P, { color: '#ff6a9a', r0: .3, r1: 1.8, life: .3 });
          if (f) { kflash(c, P, { color: '#fff0f4', r: 1.2, life: .16 }); g.hitstop?.(.06); g.shake?.(.12); }
          play('sv4_096_fin', 1);
        },
      });
    },
    sfx: {
      sv4_096_cut: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 2.5, fc: [[0, 1800], [.06, 3600]], a: .003, d: .06, v: .28 }); A.metal(t + .01, 2200, [1, 2.6], [.15, .06], [.07, .04], .05); } },
      sv4_096_fin: { rv: .35, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 1200], [.12, 3800]], a: .005, d: .12, v: .4 }); A.metal(t + .02, 880, [1, 2.2, 3.5, 4.8], [.4, .25, .15, .08], [.5, .35, .25, .15], .1); A.nz(t + .02, { buf: 'brown', type: 'lowpass', f: 900, d: .12, v: .6 }); } },
    },
  },

  // ---- Blade Fever (BUFF): six rose blades whirl round her, faster and faster, and are drawn into her hands: attack speed
  // +25% for 10 s
  'SKL-098': {
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'shadow', tags: ['buff', 'atkSpeed'], buff: { atkSpeed: .25, dur: 10, group: 'fever', rank: 1 }, cost: 36, cd: 22,
      desc: L('להבים מסתחררים סביבך ונבלעים בידיים: מהירות ההתקפה עולה ב-25% למשך 10 שניות.', 'Blades whirl round you and are drawn into your hands: your attack speed rises by 25% for 10 s.', 'Unas hojas giran a tu alrededor y vuelven a tus manos: tu velocidad de ataque sube un 25 % durante 10 s.') },
    run(c) {
      const p = c.p; pose(c);
      play('sv4_098_spin', .9);
      for (let i = 0; i < 6; i++) {
        const b = voxv('bf.06', BLADE, B_ROSE, { px: .06, depth: 1, outline: false }), a0 = i * TAU / 6; glowFollow(c, b, '#ff5a9a', .5, .05);
        c.kit.add(b, .5, (e, k) => {
          const a = a0 + 9 * k * k + 2 * k, r = k < .7 ? 1.1 : 1.1 * (1 - (k - .7) / .3), y = p.pos.y + .9 + Math.sin(a * 2) * .12 + k * .3;
          b.position.set(p.pos.x + Math.sin(a) * r, y, p.pos.z + Math.cos(a) * r); b.rotation.set(-.3, a, 0); // (the blade along the circle, edge forward)
          const s = k < .15 ? k / .15 : 1; b.scale.set(s, s, s); setOpacity(b, k < .85 ? 1 : (1 - k) / .15);
        });
      }
      runStd(c, { buffAt: .48, buff(c) {
        kflash(c, { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, { color: '#ff6a9a', r: 1.4, life: .2 });
        c.kit.debris(p.pos, { n: 6, colors: ['#ff6a9a', '#ffd0e0', '#8a2a4a'], size: .09, speed: .8, up: 3, gravity: -1, life: .8, y0: .6 });
        play('sv4_098_pulse', .9);
      } });
    },
    sfx: {
      sv4_098_spin: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 500], [.45, 2600]], a: .05, d: .4, v: .25, am: [22, .5] }); A.crk(t, .45, [20, 120], .15, 3000); } },
      sv4_098_pulse: { rv: .3, f(A, t) { A.tone(t, { fc: [[0, 80], [.1, 50]], a: .003, d: .1, v: .45 }); A.metal(t, 1760, [1, 2.01, 3.02], [.25, .12, .06], [.4, .3, .2], .07); A.nz(t, { type: 'highpass', fc: [[0, 3000], [.3, 6000]], a: .01, d: .3, v: .06 }); } },
    },
  },

  // ---- Nightglass (BUFF): a shell of night-glass forms round her and shatters, leaving a glass silhouette where she stood; for
  // 6 s 40% of the blows aimed at her miss (asked before her guard, as LUK's evasion is: never a ground attack or a sting)
  'SKL-100': {
    e: { tgt: 'self', anim: 'fate', dur: .55, el: 'shadow', tags: ['buff', 'evade'], buff: { dur: 6, group: 'evasion', rank: 1 }, cost: 42, cd: 28,
      desc: L('מעטפת של זכוכית לילה מתנפצת ומשאירה צללית מאחור: למשך 6 שניות 40% מהמכות שמכוונות אליך מחטיאות.', 'A shell of night-glass shatters and leaves a silhouette behind: for 6 s, 40% of the blows aimed at you miss.', 'Un caparazón de cristal nocturno estalla y deja una silueta atrás: durante 6 s, el 40 % de los golpes dirigidos a ti fallan.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_100_form', .8);
      c.kit.wall(p.pos, { color: '#6a7ac8', r0: 1.1, r1: .7, h: 2, layers: 3, life: .3 });
      runStd(c, { buffAt: .28, tail: 1.1, buff(c) {
        evadeOn(g, .4, 6);
        const si = c.kit.afterimage(p.rig, { color: '#6a7ac8', op: .6, life: 1.3 }); if (si) si.launched = true;
        c.kit.debris({ x: p.pos.x, y: p.pos.y + .4, z: p.pos.z }, { n: 10, colors: ['#bfd8ff', '#6a7ac8', '#ffffff', '#2a2a6a'], size: .09, speed: 3.2, up: 3, life: .7 });
        kflash(c, { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, { color: '#bfd8ff', r: 1.5, life: .18 });
        play('sv4_100_shatter', .9);
      } });
    },
    sfx: {
      sv4_100_form: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 1200], [.25, 2400]], a: .05, d: .25, v: .04, vib: [9, 15, .1] }); A.nz(t, { type: 'highpass', fc: [[0, 4000], [.25, 7000]], a: .1, d: .15, v: .05 }); } },
      sv4_100_shatter: { rv: .3, f(A, t) { A.crk(t, .25, [400, 40], .35, 4000); A.metal(t, 3100, [1, 1.37, 2.13, 2.9], [.25, .2, .15, .1], [.4, .3, .25, .2], .07); } },
      sv4_100_dodge: { rv: .3, f(A, t) { A.metal(t, 2640, [1, 1.5], [.25, .12], [.3, .2], .05); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3000], [.1, 1500]], d: .1, v: .1 }); } },
    },
  },

  // ---- Soul Nick (DEBUFF): a fine, almost silent nick; a pale wisp of the foe's soul is drawn out of it toward her: for 6 s it
  // hits 25% softer (an elite .7 of it, a boss .4: the core's tier shares). weakenOn reads the core's 'weaken' on her side
  'SKL-102': {
    e: { tgt: 'melee', range: 2.8, arc: 1.2, cap: 1, los: true, anim: 'smash', dur: .55, el: 'shadow', tags: ['physical', 'single', 'weaken'],
      hits: [{ at: .24, beu: 2.6 }], cc: [{ k: 'weaken', amt: .25, dur: 6, elite: .7, boss: .4 }], cost: 40, fx2d: 'flare',
      desc: L('שריטה דקה שמושכת החוצה חלק מהנשמה: האויב פוגע חלש יותר ב-25% למשך 6 שניות (בוס: 10%).', 'A fine nick that draws out a piece of the soul: the foe hits 25% softer for 6 s (a boss: 10%).', 'Una muesca fina que arranca un trozo del alma: el enemigo golpea un 25 % más flojo durante 6 s (un jefe: un 10 %).') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      weakenOn(g); // (her side: a weakened foe's blows on her are softened)
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? topOf(f, .6) : at(p, p.facing, 1.6, 1);
          slash(c, P, p.facing, { pal: P_SILVER, pk: 'sv6', px: .06, roll: -.2, tilt: -.8, s0: .5, s1: .9, life: .14, kind: 'flick', thick: .7, motif: 'rune', mn: 2 });
          play(f ? 'sv4_102_nick' : 'sv4_001_miss', .8);
          if (!f) return;
          c.kit.groundMark(f.pos, { kind: 'sigil', r: .9, color: '#8ad8ff', life: 1.2 });
          const x0 = P.x, y0 = P.y, z0 = P.z;
          if (SMOOTH.on) { const Q = { x: 0, y: 0, z: 0 }, t0 = c.t; trG(c, () => { const k = (c.t - t0) / .55; if (k >= 1) return null; const q = ease(k); Q.x = x0 + (p.pos.x - x0) * q * .8; Q.y = y0 + Math.sin(k * PI) * .7; Q.z = z0 + (p.pos.z - z0) * q * .8; return Q; }, { glowOnly: true, gc: '#6ad8ff', dur: .55, size: .08 }); } // (Phase C: the soul drawn home as a line of light, no core draw)
          else c.kit.core(P, { color: '#bff4ff', r: .14, life: .55, upd(e, k) { const q = ease(k), hx = p.pos.x, hz = p.pos.z; e.obj.position.set(x0 + (hx - x0) * q * .8, y0 + Math.sin(k * PI) * .7, z0 + (hz - z0) * q * .8); e.obj.scale.setScalar(1 - k * .7); } });
          play('sv4_102_soul', .8);
        },
      });
    },
    sfx: {
      sv4_102_nick: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 6000], [.04, 3500]], a: .001, d: .04, v: .3 }); A.metal(t, 4200, [1, 2.2], [.2, .08], [.15, .1], .05); } },
      sv4_102_soul: { rv: .5, f(A, t) { A.tone(t + .05, { w: 'sine', fc: [[0, 880], [.5, 440]], a: .05, d: .5, v: .06, vib: [6, 20, .1] }); A.nz(t + .05, { buf: 'pink', type: 'bandpass', q: 4, fc: [[0, 2400], [.5, 900]], a: .1, d: .4, v: .08 }); } },
    },
  },

  // ---- Serrated Halo (AOE, signature): a ring of saw teeth spins out round her at the waist and grinds five times through every
  // foe near her (3.6 m, 8 at most)
  'SKL-099': {
    e: { tgt: 'around', radius: 3.6, cap: 8, los: true, anim: 'whirl', dur: 1.1, el: 'shadow', tags: ['physical', 'aoe'],
      hits: [{ at: .25, beu: .55, n: 5, every: .16 }], cost: 50,
      desc: L('טבעת סכינים משוננת מסתחררת סביבך ופוגעת חמש פעמים בכל אויב קרוב (עד 8).', 'A serrated ring of knives spins round you and strikes every foe near you five times (8 at most).', 'Un anillo dentado de cuchillos gira a tu alrededor y golpea cinco veces a cada enemigo cercano (8 como máximo).') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_099_grind', .9);
      const halo = voxv('saw.07', SAW, SAW_PAL, { px: .07, depth: 1, outline: false });
      c.kit.add(halo, 1.15, (e, k) => {
        const r = e.t < .25 ? .7 + 1.9 * ease(e.t / .25) : 2.6 + Math.sin(e.t * 9) * .08;
        halo.position.set(p.pos.x, p.pos.y + .95, p.pos.z); halo.rotation.set(-PI / 2, 0, -e.t * 14); halo.scale.set(r, r, 1);
        setOpacity(halo, k < .82 ? 1 : (1 - k) / .18);
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          for (const f of foes) kflash(c, topOf(f, .5), { color: i % 2 ? '#ff9ac0' : '#ffffff', r: .6, life: .1 });
          if (i === 4) c.kit.shock(p.pos, { color: '#ff6a9a', r0: 1, r1: 3.8, life: .3 });
          if (foes.length) play('sv4_099_chink', .5 + i * .1);
        },
      });
    },
    sfx: {
      sv4_099_grind: { rv: .2, f(A, t) { A.tone(t + .05, { w: 'sawtooth', fc: [[0, 220], [.25, 440], [1, 400]], a: .05, d: .95, v: .05, filt: ['bandpass', 1800, 2], am: [30, .5] }); A.nz(t + .05, { type: 'bandpass', q: 3, fc: [[0, 1500], [.3, 3500]], a: .1, d: .9, v: .1 }); } },
      sv4_099_chink: { rv: .3, f(A, t) { A.metal(t, 2500, [1, 2.3], [.22, .1], [.08, .05], .06); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1100, d: .04, v: .3 }); } },
    },
  },

  // ---- Dance of Twelve Blades (ULTIMATE III): a ring of light is drawn round her (the telegraph) while twelve shadow blades
  // rise round her one by one; they whirl out to 5 m, each striking every foe in the ring in turn, then fly up and plunge into
  // the ground round her all at once: a last heavy blow that throws the light ones up (10 foes at most). Roy 19.11 (a job-3
  // skill at most 6 ticks, skillsv4/ticks.js): the whirl of the twelve strikes in 4 beats of .6 (was 12 of .2, the same 2.4)
  'SKL-103': {
    e: { tgt: 'around', radius: 5, cap: 10, los: true, tele: true, anim: 'ult', dur: 2.3, el: 'shadow', tags: ['physical', 'aoe', 'ultimate'], ult: true,
      hits: [{ at: .85, beu: .6, n: 4, every: .238 }, { at: 1.85, beu: 1.05, heavy: true }], cost: 250, cd: 100, fx2d: false,
      desc: L('תריסר להבי צל עולים סביבך אחד אחרי השני, מסתחררים ופוגעים בכל אויב ברדיוס 5 מטרים, ואז ננעצים באדמה בבת אחת ומעיפים את הקלים שבהם. עד 10 אויבים.', 'Twelve shadow blades rise round you one by one, whirl and strike every foe within 5 m, then plunge into the ground all at once and throw the light ones up. 10 foes at most.', 'Doce hojas de sombra se alzan a tu alrededor una a una, giran y golpean a todo enemigo a 5 m, y luego se clavan en el suelo a la vez y lanzan por el aire a los ligeros. 10 enemigos como máximo.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_103_draw', 1);
      const cx = p.pos.x, cz = p.pos.z, cy = p.pos.y;
      // the twelve: rise (one every .06 s), circle her low, whirl out (.85-1.6 s), fly up and converge (1.6-1.78), plunge (1.85)
      for (let i = 0; i < 12; i++) {
        const b = voxv('b12.09', BLADE, B_SHADE, { px: .09, depth: 1, outline: false }), a0 = i * TAU / 12, t0 = .06 * i;
        b.visible = false;
        c.kit.add(b, 2.15, (e) => {
          const tt = e.t; if (tt < t0) return; b.visible = true;
          let a = a0 + tt * 1.2, r = 1.3, y = cy + 1.9 + Math.sin(tt * 4 + i) * .1, tip = PI / 2, op = Math.min(1, (tt - t0) / .12);
          if (tt >= .85 && tt < 1.6) { const q = (tt - .85) / .75; a = a0 + .85 * 1.2 + q * TAU * 1.25; r = 1.3 + 3.4 * Math.sin(Math.min(1, q * 1.6) * PI / 2); y = cy + 1.1; tip = PI / 2 - 1.3 * Math.min(1, q * 3); }
          else if (tt >= 1.6) { const q = Math.min(1, (tt - 1.6) / .25); a = a0 + .85 * 1.2 + TAU * 1.25; r = 4.7 - 1.7 * q; y = cy + 1.1 + (q < .7 ? q / .7 * 2.5 : 2.5 - (q - .7) / .3 * 3.2); tip = PI / 2 + (PI) * Math.min(1, q * 1.4); if (tt > 1.95) op = Math.max(0, 1 - (tt - 1.95) / .2); }
          b.position.set(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r); b.rotation.set(0, a + PI / 2, tip); setOpacity(b, op);
        });
      }
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(p.pos, { r: 5, life, color: '#ff6a9a' }); },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) {
            play('sv4_103_whirl', .5 + i * .09);
            return;
          }
          // (the twelve blades standing in the ground are the picture; a wall of rose light and the crack under them, no more)
          c.kit.wall(p.pos, { color: '#ff6a9a', r0: 1, r1: 5.6, h: 1.3, layers: 2, life: .5 });
          burst(c, { x: p.pos.x, y: c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .12, z: p.pos.z }, { col: '#ff6a9a', r: 5.4, life: .55, flat: true }); burst(c, { x: p.pos.x, y: p.pos.y + 1.8, z: p.pos.z }, { col: '#ffd0e0', r: 3, life: .4 }); // (v4look B, was a crack decal)
          for (const f of foes) c.core.cc(c, f, { k: 'launch', elite: .5, boss: 0 }, p.pos);
          g.flash?.(.14, '#ffd0e0'); g.shake?.(.55); g.hitstop?.(.09); play('sv4_103_slam', 1);
        },
      });
    },
    sfx: {
      sv4_103_draw: { rv: .5, f(A, t) { for (let i = 0; i < 12; i++) A.metal(t + i * .06, 1100 * Math.pow(2, i / 12), [1, 2.76], [.18, .07], [.25, .12], .05); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 400], [.8, 1800]], a: .3, d: .5, v: .15 }); } },
      sv4_103_whirl: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 900], [.15, 2200]], a: .02, d: .15, v: .25 }); A.metal(t, 2400, [1, 2.4], [.15, .06], [.06, .04], .05); } },
      sv4_103_slam: { rv: .6, f(A, t) { A.metal(t, 520, [1, 2.2, 3.4, 4.9], [.5, .35, .2, .12], [1.1, .8, .5, .3], .14); A.tone(t, { fc: [[0, 100], [.4, 38]], a: .002, d: .45, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .45, v: .9 }); A.crk(t + .02, .3, [200, 20], .3, 2400); } },
    },
  },
});
