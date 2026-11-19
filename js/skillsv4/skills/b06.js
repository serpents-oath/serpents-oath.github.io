// SKILLS V4, batch 6: rogue jobs 4-5. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-104 SKL-105 SKL-106 SKL-107 SKL-108 SKL-109 SKL-110 SKL-111 SKL-112 SKL-113 SKL-114 SKL-115 SKL-116 SKL-117 SKL-118 SKL-119
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11 (the master's Hebrew line is each skill's brief; "impressive and exact; mind the optimisation"). The top of the
// game, clearly grander than job 3: bigger single pieces (larger voxel models, not more of them), a staged build-up, and each
// job its own colours:
//   job 4 Styx Herald      Styx green-black (black water, river green, pale foam; the ferryman's amber lantern)
//                          106 Hollow Point, 109 Styx Passage, 105 Grave Spiral, 107 Wraith Guard, 110 Nightfall Oath,
//                          104 Styx Sever, 108 Obsidian Rain, 111 Ferryman's Crossing (ultimate IV, telegraphed lane)
//   job 5 Nyx Incarnate    Nyx star-violet (night black, violet, star white)
//                          112 Night Sovereign, 115 Ghostblade Choir, 116 Phantom Pursuit, 118 Last Shadow, 113 Void Thousand
//                          Cuts, 114 Nyx's Mantle, 117 Dagger Eclipse, 119 Nyx's Endless Night (ultimate V, telegraphed dome)
// The near-duplicates (skills-v4-review.md 4), made different in behaviour AND look:
//   the five "dash through and cut"
//     Styx Passage         ONE short straight dash (4.5 m) through up to 2 foes; a river wake on the ground behind her
//     Phantom Pursuit      no travel line: she BLINKS behind each of up to 4 nearby foes in turn (a cut each); violet ghosts left
//     Last Shadow          ONE foe, through and BACK (two passes); the shadow she left behind it cuts a third time (a night X)
//     Ferryman's Crossing  a telegraphed LANE crossed THREE times back and forth on Charon's spectral ferry, hitting all in it,
//                          then the oar's slam
//     Nyx's Endless Night  night falls on a 7 m dome; a star on every foe; she becomes starlight drawn from star to star (a
//                          constellation of lines that stays), then the night explodes (the whole dome)
//   Wraith Guard vs Nightglass   three SURE dodges in 8 s, one green wraith skull spent per blow it swallows / a 40% CHANCE for
//                          6 s with a glass silhouette
//   Nightfall Oath vs Silent Edge / Assassin's Focus   no crit chance at all: for 12 s every FOURTH skill blow is a sure
//                          critical (the combo's finisher); a black sun sets behind her and flares on the fourth
//   Obsidian Rain vs Dagger Rain   a LANE ahead (10 m), a rank of six tall obsidian shards planted near to far, then they burst
//                          (two blows, the shards underfoot slow) / small daggers on a chosen CIRCLE in three waves
// Pose: each skill its own pose variant (models.js poseVar): PV below (67-82, after batch 5's 41-66).
// Performance (Roy 14.11): every look is a kit piece; voxel models from batch 5's pool (b05.js vox: no material or geometry
// per cast after the first casts); nothing allocates in the per-frame updates (scratch scalars only).
// Batch 5's helpers are imported from b05.js (coordinator 16.11; they move to the kit later under the same names).
// Local helpers that could move to the kit (listed in the batch report): gen (a mask from a function), stretch (a flat strip
// laid between two points), wraithOn (sure dodges by charges), oathOn (every Nth skill blow a sure crit), mantleOn (a skill
// blow echoed), chainRun (a skill's blows each on a foe of its own, in turn).
import { runStd, resolveHit } from '../../skillstd.js';
import { setOpacity } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { t } from '../../i18n.js';
import { vox, voxv, slash, bill } from './b05.js';
import { TWIN, swing, burst, fx2dMotif, kflash, kflashR, withAura, trG, glowRing } from './b03.js';
import { SMOOTH } from '../../skillkit.js';
import { fl } from '../vfx.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const ease = (k) => 1 - (1 - k) * (1 - k);
const PV = { 'SKL-106': 67, 'SKL-109': 68, 'SKL-105': 69, 'SKL-107': 70, 'SKL-110': 71, 'SKL-104': 72, 'SKL-108': 73, 'SKL-111': 74,
  'SKL-112': 75, 'SKL-115': 76, 'SKL-116': 77, 'SKL-118': 78, 'SKL-113': 79, 'SKL-114': 80, 'SKL-117': 81, 'SKL-119': 82 };
const pose = (c) => { if (c.pose && PV[c.id]) c.p.skillPV = PV[c.id]; };

// ------------------------------------------------------------------------------------------------ voxel masks (made once, at load)
// a mask from a function of the cell (x, y), N x M cells, '.' empty
const gen = (W, H, f) => { const rows = []; for (let y = 0; y < H; y++) { let s = ''; for (let x = 0; x < W; x++) s += f(x, y) || '.'; rows.push(s); } return rows; };
const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
// Hollow Point's spear of Styx water, point to +x (28 cubes: a long thrust that comes out of the foe's back)
const SPEAR = ['...' + 'E'.repeat(21) + 'GW..', 'HHH' + 'S'.repeat(20) + 'GGWWW', '...' + 'E'.repeat(21) + 'GW..'];
// Styx Passage's wake on the ground behind her: a river streak, thin and pale at its tail (x = 0), dark and wide at her (+x)
const WAKE = gen(48, 7, (x, y) => {
  const w = 1 + 2.4 * (x / 47), d = Math.abs(y - 3) + Math.sin(x * .7) * .35;
  if (d > w) return null;
  if (d > w - .9) return hash(x, y) < .55 ? 'F' : 'G';
  return x > 42 ? 'W' : d < w * .45 ? 'D' : 'R';
});
// Grave Spiral: two arms of black knives with green edges unwinding from her, seen from above
const SPIRAL = gen(41, 41, (x, y) => {
  const dx = x - 20, dy = y - 20, r = Math.hypot(dx, dy); if (r < 3 || r > 19.5) return null;
  const a = (Math.atan2(dy, dx) + TAU) % TAU;
  for (let k = 0; k < 4; k++) {
    const rs = 3.5 + 16 * ((a + k * PI) / (3 * PI)); if (Math.abs(r - rs) > 1.25) continue;
    const seg = (a * r + k * 3) % 7; if (seg > 5.2) return null; // (the gaps between knives)
    return seg > 4.2 ? 'W' : r - rs > .45 ? 'G' : 'K';
  }
  return null;
});
// a wraith skull with its wisp (Wraith Guard)
const WRAITH = ['..WWW..', '.WWWWW.', 'WWKWKWW', 'WWKWKWW', '.WWWWW.', '..WKW..', '..GGG..', '...G...', '..G....'];
// Nightfall Oath's black sun: a black disc, a green rim, eight rays
const SUN = gen(23, 23, (x, y) => {
  const dx = x - 11, dy = y - 11, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), ray = Math.abs(((a / TAU * 8) % 1 + 1) % 1 - .5) > .4;
  if (r < 6) return 'K'; if (r < 7.2) return 'R'; if (r < 11.4 && ray) return r < 9 ? 'G' : 'D'; if (r < 8.4 && hash(x, y) < .35) return 'D'; return null;
});
// a tall obsidian shard, point down (black glass, green-grey sheen, green edges)
const SHARD = gen(7, 17, (x, y) => { const half = 3.4 * (1 - y / 17) + .2; const d = Math.abs(x - 3); if (d > half) return null; return d > half - 1 ? 'E' : x === 2 && y < 12 ? 'H' : 'K'; });
// a lane laid on the ground (Obsidian Rain, Ferryman's Crossing): its edges and chevrons toward +x
const LANE = gen(50, 11, (x, y) => (y === 0 || y === 10 ? (x % 4 < 3 ? 'E' : null) : (x % 10 === Math.abs(y - 5) + 2 ? 'C' : null)));
// Charon's ferry seen from above, bow to +x: a dark hull, a glowing green rim, planks, the amber lantern at the bow
const BOAT = gen(32, 13, (x, y) => {
  const half = 6 * Math.pow(Math.sin(PI * (x + .5) / 32), .7), d = Math.abs(y - 6);
  if (d > half) return null; if (x >= 26 && x <= 27 && d < 1.2) return 'L';
  if (d > half - 1) return 'R'; return y % 3 === 0 ? 'P' : 'H';
});
// Nyx: a ghost blade, point to +x
const GHOST = ['GG..............', 'GHPPPPPPPPPPPP..', 'GHPWWWWWWWWWWPPW', 'GHPPPPPPPPPPPP..', 'GG..............'];
// Void Thousand Cuts: a disc of void, star-strewn, a violet rim
const VOID = gen(27, 27, (x, y) => { const r = Math.hypot(x - 13, y - 13); if (r > 13.2) return null; if (r > 12.4) return 'W'; if (r > 11) return 'V'; return hash(x, y) < .05 ? 'S' : 'K'; });
// Dagger Eclipse: a black disc, a bright rim, and a corona of twelve daggers pointing in
const ECLIPSE = gen(35, 35, (x, y) => {
  const dx = x - 17, dy = y - 17, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  if (r < 7.6) return 'K'; if (r < 9) return 'W';
  if (r > 10.2 && r < 16.8) { const s = ((a / TAU * 12) % 1 + 1) % 1, off = Math.abs(s - .5) * TAU / 12 * r, w = .3 + (r - 10.2) * .22; if (off < w) return off < .55 ? 'W' : 'S'; }
  if (r < 10.2 && hash(x, y) < .4) return 'V'; return null;
});
// a star (Nyx's Endless Night's mark on each foe) and a line of starlight between two stars (2.4 m, stretched)
const STAR = ['...W...', '...V...', '..VSV..', 'WVSWSVW', '..VSV..', '...V...', '...W...'];
const CLINE = ['W'.repeat(40), 'V'.repeat(40)];
// palettes
const P_STYX = { W: '#e8fff0', H: '#2fd890', E: '#06120c' };
const SPEAR_PAL = { H: '#0a1a14', S: '#1e6a4a', E: '#2fd890', G: '#9affd0', W: '#ffffff' };
const WAKE_PAL = { D: '#06120c', R: '#0e3a2a', G: '#2fd890', F: '#c8ffe0', W: '#e8fff0' };
const SPIRAL_PAL = { K: '#081410', G: '#2fd890', W: '#c8ffe0' };
const WRAITH_PAL = { W: '#c8ffe0', K: '#06120c', G: '#2fd890' };
const SUN_PAL = { K: '#040a08', R: '#5affb0', G: '#2fd890', D: '#0e3a2a' };
const SHARD_PAL = { K: '#08100c', H: '#5a7a6a', E: '#2fd890' };
const LANE_STYX = { E: '#2fd890', C: '#c8ffe0' };
const LANE_FERRY = { E: '#ffc860', C: '#2fd890' };
const BOAT_PAL = { H: '#10160f', P: '#2a3a2a', R: '#5affb0', L: '#ffc860' };
const P_NYX = { W: '#fff6d8', H: '#8a5aff', E: '#0a0620' };
const P_NYX2 = { W: '#ffffff', H: '#e05aff', E: '#2a0a4a' };
const GHOST_PAL = { G: '#e0c8ff', H: '#2a1050', P: '#b08aff', W: '#ffffff' };
const VOID_PAL = { K: '#06040f', S: '#fff6d8', V: '#6a2aff', W: '#d8c8ff' };
const ECLIPSE_PAL = { K: '#05030c', W: '#fff6d8', S: '#b08aff', V: '#6a2aff' };
const STAR_PAL = { W: '#ffffff', V: '#b08aff', S: '#fff6d8' };
const CLINE_PAL = { W: '#fff6d8', V: '#8a5aff' };

// ------------------------------------------------------------------------------------------------ the props, smooth (v4look B)
// Roy 17.11 ("keep the line of the skills from before v4"): every mask above has a smooth twin (b03.js vgeo builders, unit size:
// -1..1 over the mask's longer side, in the mask's own plane and colours), drawn by b05.js voxv (vox's drop-in: the same size at
// o.px), so each piece keeps its path and timing; the spear, the spiral, the suns, the ferry and the void are smooth shapes now.
const SPEAR_V = (P) => (B) => { B.seg(-1, 0, .7, 0, .16, .14, P.E, P.E); B.seg(-1, 0, .7, 0, .08, .08, P.S, P.G); B.seg(-1, 0, -.78, 0, .2, .2, P.H, P.H); B.tri(.66, .12, P.G, 1.02, 0, P.W, .66, -.12, P.G); B.seg(.3, .02, .9, .01, .03, .02, P.W, P.W); };
const WAKE_V = (P) => (B) => { B.seg(-1, 0, 1, 0, .04, .3, P.F, P.G); B.seg(-1, 0, 1, 0, .02, .24, P.G, P.R); B.seg(-.9, 0, .95, 0, .01, .13, P.R, P.D); B.seg(.75, 0, 1, 0, .12, .14, P.W, P.W); };
// Grave Spiral: two arms of black knives with green edges unwinding (seen from above)
const SPIRAL_V = (P) => (B) => { for (const k of [0, PI]) for (let i = 0; i < 11; i++) { const a = .3 + i * .78, r = .2 + .76 * (a / (3 * PI)), x = Math.cos(a + k) * r, y = Math.sin(a + k) * r, t = a + k + PI / 2, L = .09 + r * .1;
  B.poly([[x + Math.cos(t) * L * 1.6, y + Math.sin(t) * L * 1.6], [x - Math.sin(t) * L * .45, y + Math.cos(t) * L * .45], [x - Math.cos(t) * L, y - Math.sin(t) * L], [x + Math.sin(t) * L * .45, y - Math.cos(t) * L * .45]], P.K);
  B.seg(x - Math.cos(t) * L * .6, y - Math.sin(t) * L * .6, x + Math.cos(t) * L * 1.5, y + Math.sin(t) * L * 1.5, .035, .01, P.G, P.W); } };
const WRAITH_V = (P) => (B) => { B.seg(0, -.2, -.25, -1, .5, .06, P.G, P.G); B.disc(0, .42, .5, [P.G, P.W, P.W], 20, 1.05); B.disc(0, .02, .26, [P.W], 12, .8); B.disc(-.2, .42, .13, [P.K], 10, 1.2); B.disc(.2, .42, .13, [P.K], 10, 1.2); B.tri(-.04, .2, P.K, .04, .2, P.K, 0, .3, P.K); };
// Nightfall Oath's black sun: a black disc, a green rim, eight rays
const BSUN_V = (P) => (B) => { for (let i = 0; i < 8; i++) B.ray(0, 0, i / 8 * TAU, .55, 1.02, .3, P.D, P.G); B.ring(0, 0, .5, .64, P.R, '#c8ffe0', 0, TAU, 36); B.disc(0, 0, .52, [P.K], 28); };
const SHARD_V = (P) => (B) => { B.poly([[0, -1], [.4, .85], [.2, 1], [-.2, 1], [-.4, .85]], P.E); B.poly([[0, -.88], [.3, .8], [-.3, .8]], P.K); B.poly([[-.06, -.5], [-.12, .7], [-.22, .72]], P.H); };
// a lane on the ground: dashed edges and chevrons toward +x
const LANE_V = (P) => (B) => { for (let i = 0; i < 12; i++) { const x0 = -1 + i / 12 * 2, x1 = x0 + 2 / 12 * .7; for (const y of [-.2, .2]) B.seg(x0, y, x1, y, .03, .03, P.E, P.E); } for (let i = 0; i < 5; i++) { const x = -.85 + i * .4; B.seg(x, .14, x + .12, 0, .04, .04, P.C, P.C); B.seg(x + .12, 0, x, -.14, .04, .04, P.C, P.C); } };
// Charon's ferry from above, bow to +x: a dark hull, a glowing green rim, planks, the amber lantern
const BOAT_V = (P) => (B) => { const hull = (k) => { const pts = [[1 * k, 0]]; for (let i = 1; i < 16; i++) { const t = i / 16, x = (1 - 2 * t) * k, y = .38 * Math.pow(Math.sin(PI * t), .7) * k; pts.push([x, y]); } pts.push([-1 * k, 0]); for (let i = 15; i > 0; i--) { const t = i / 16; pts.push([(1 - 2 * t) * k, -.38 * Math.pow(Math.sin(PI * t), .7) * k]); } return pts; };
  B.poly([[0, 0], ...hull(1), [1, 0]], P.R); B.poly([[0, 0], ...hull(.9), [.9, 0]], P.H); for (let i = 0; i < 5; i++) { const x = -.6 + i * .3; B.seg(x, .26, x, -.26, .05, .05, P.P, P.P); } B.disc(.72, 0, .09, [P.L, '#fff2c8'], 10); };
const GHOST_V = (P) => (B) => { B.seg(-1, .3, -1, -.3, .14, .14, P.G, P.G); B.seg(-1, 0, -.8, 0, .24, .24, P.H, P.H); B.poly([[1.02, 0], [.66, .22], [-.8, .22], [-.8, -.22], [.66, -.22]], P.P); B.poly([[1.02, 0], [.6, .07], [-.75, .07], [-.75, -.05], [.6, -.05]], P.W); };
// Void Thousand Cuts' disc of void, star-strewn, a violet rim (seen from above)
const VOID_V = (P) => (B) => { B.ring(0, 0, .9, 1, P.V, P.W, 0, TAU, 48); B.ring(0, 0, .8, .9, P.K, P.V, 0, TAU, 48); B.disc(0, 0, .8, [P.K], 40); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .2 + (i % 4) * .17; B.star(Math.cos(a) * r, Math.sin(a) * r, 4, .08, .025, P.S, P.S); } };
// Dagger Eclipse: a black disc, a bright rim, and a corona of twelve daggers pointing in
const DECL_V = (P) => (B) => { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; B.ray(0, 0, a + PI, -1, -.6, .17, P.S, P.W); } B.ring(0, 0, .44, .52, P.W, '#ffffff', 0, TAU, 36); B.ring(0, 0, .52, .58, P.V, P.V, 0, TAU, 36); B.disc(0, 0, .45, [P.K], 28); };
const NSTAR_V = (P) => (B) => { B.star(0, 0, 4, 1, .24, P.S, P.W); B.star(0, 0, 4, .5, .14, P.V, P.S, PI / 4); B.disc(0, 0, .18, ['#ffffff'], 8); };
const CLINE_V = (P) => (B) => { for (const pl of ['xy', 'xz']) { B.plane(pl); B.seg(-1, 0, 1, 0, .05, .05, P.V, P.V); B.seg(-1, 0, 1, 0, .022, .022, P.W, P.W); } B.plane('xy'); };
for (const [m, v] of [[SPEAR, SPEAR_V], [WAKE, WAKE_V], [SPIRAL, SPIRAL_V], [WRAITH, WRAITH_V], [SUN, BSUN_V], [SHARD, SHARD_V], [LANE, LANE_V], [BOAT, BOAT_V], [GHOST, GHOST_V], [VOID, VOID_V], [ECLIPSE, DECL_V], [STAR, NSTAR_V], [CLINE, CLINE_V]]) TWIN.set(m, [v, 1]);

// ------------------------------------------------------------------------------------------------ local helpers (kit candidates)
// a flat strip (a lane, a wake, a line of light) laid from (x0, z0) toward yaw, `len` m long; the mask's length is `base` m
function stretch(o, x0, y, z0, yaw, len, base, flat = true) {
  const k = Math.max(.02, len / base), d = len / 2;
  o.position.set(x0 + Math.sin(yaw) * d, y, z0 + Math.cos(yaw) * d); o.rotation.set(flat ? -PI / 2 : 0, yaw - PI / 2, 0); o.scale.set(k, 1, 1);
}
// Wraith Guard: three sure dodges (charges) while it lasts; g.jobs.evade (entities.js Player.damage asks it) is asked this first
const WRAITH_S = { until: -1, n: 0, on: null };
const WR_TEXT = L('רפאים', 'Wraith', 'Espectro');
function wraithOn(g) {
  const J = g.jobs; if (!J || J._b06Wr === J.evade) return;
  const ev0 = J.evade;
  J.evade = (from, o) => {
    if (WRAITH_S.until > (g.time || 0) && WRAITH_S.n > 0) { WRAITH_S.n--; play('sv4_107_pass', .7); WRAITH_S.on?.(WRAITH_S.n); return t(WR_TEXT); }
    return ev0 ? ev0(from, o) : null;
  };
  J._b06Wr = J.evade;
}
// Nightfall Oath: while it holds, every fourth blow of her skills (core.strike -> g.hitEnemy) is a sure critical
const OATH = { until: -1, n: 0, on: null };
function oathOn(g) {
  if (g._b06Oath && g._b06Oath === g.hitEnemy) return;
  const h0 = g.hitEnemy;
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => {
    if (OATH.until > (g.time || 0) && extra.sid && !extra.echo && !extra.tick2 && !extra.dot) {
      OATH.n++; const fourth = OATH.n % 4 === 0; OATH.on?.(OATH.n % 4 || 4, e);
      if (fourth) extra = { ...extra, critAdd: (extra.critAdd || 0) + 1 };
    }
    return h0(e, mul, heavy, from, extra);
  };
  g._b06Oath = g.hitEnemy;
}
// Nyx's Mantle: while it holds, each of her skill blows that lands is echoed by one of her two shadows (30%, in turn)
const MANTLE = { until: -1, n: 0, on: null };
function mantleOn(g) {
  const core = g.skillCore; if (!core || core._b06Mantle) return;
  core._b06Mantle = core.on((ev) => {
    if (ev.type !== 'strike' || ev.r !== true || MANTLE.until <= (g.time || 0) || !alive(ev.e)) return;
    const i = MANTLE.n++ % 2; MANTLE.on?.(i, ev.e);
    g.hitEnemy(ev.e, ev.mul * .3, false, ev.e.pos, { echo: true, sid: ev.id, lines: 1, knock: 0 });
  });
}
export const B06 = { WRAITH_S, OATH, MANTLE }; // (the test reads them)
// a skill whose blows each go to a foe of their own, in turn (Phantom Pursuit, Nyx's Endless Night): the cast runs with only
// its other blows (`keep`); blow i of h falls on foes[i % n] (the living ones, picked when the chain starts), each its own strike
function chainRun(c, H, h, keep, pick, onBlow) {
  c.e = Object.assign({}, c.e, { hits: keep });
  runStd(c, H);
  let foes = null;
  const n = Math.max(1, h.n | 0);
  for (let i = 0; i < n; i++) c.at(h.at + i * (h.every || 0), 'impact', () => {
    if (!foes) foes = pick();
    const live = foes.filter(alive); if (!live.length) return;
    const f = live[i % live.length]; onBlow?.(f, i);
    resolveHit(c, h, i, null, i === n - 1, [f]);
  });
  c.finish(h.at + (n - 1) * (h.every || 0) + .5);
}
// step her to a spot (as far as the world lets her); facing the foe
function stepTo(p, x, z, f) { p.moveBy(x - p.pos.x, z - p.pos.z); p.facing = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z); }

// ------------------------------------------------------------------------------------------------ the skills
export default withAura({
  // ================================================================================== job 4: Styx Herald (Styx green-black)
  // ---- Hollow Point (STRIKE): a spear of Styx water driven through one foe and out of its back; it goes through every defence:
  // a heavy blow (a guard does not turn it), and a shell or a shield wall it was hiding in is broken before it lands
  'SKL-106': {
    e: { tgt: 'melee', range: 3, arc: 1.0, cap: 1, los: true, anim: 'charge', dur: .5, el: 'shadow', tags: ['physical', 'single', 'pierce'],
      hits: [{ at: .24, beu: 3.4, heavy: true }], cost: 36, fx2d: 'flare',
      desc: L('חנית ממי הסטיקס ננעצת באויב אחד ויוצאת מגבו. היא חודרת כל הגנה: מגן לא עוצר אותה, ושריון או חומת מגנים נשברים לפני הפגיעה.', 'A spear of Styx water is driven through one foe and out of its back. It pierces every defence: a guard does not stop it, and a shell or a shield wall breaks before it lands.', 'Una lanza de agua del Estigia atraviesa a un enemigo y le sale por la espalda. Perfora toda defensa: una guardia no la detiene, y un caparazón o un muro de escudos se rompen antes del golpe.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_106_draw', .8);
      runStd(c, {
        impact(c, h, ctr, foes) { void foes; },
      });
      // the defences go just before the blow lands (resolveHit strikes the foes of the cone at .24)
      c.at(.23, null, () => {
        const f = c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 3, arc: 1.0, cap: 1 })[0];
        const yaw = p.facing, y = p.pos.y + 1.1;
        const sp = voxv('b6spear', SPEAR, SPEAR_PAL, { px: .15, depth: 1, outline: false }), x0 = p.pos.x + Math.sin(yaw) * .5, z0 = p.pos.z + Math.cos(yaw) * .5;
        c.kit.add(sp, .32, (e, k) => { const len = 1.2 + 3.4 * ease(Math.min(1, k * 2.4)); stretch(sp, x0, y, z0, yaw, len, 4.2, false); sp.rotation.x = -.9; setOpacity(sp, k < .65 ? 1 : (1 - k) / .35); });
        if (f) {
          const broke = f.shellUntil > g.time || f.wallUntil > g.time; f.shellUntil = 0; f.wallUntil = 0;
          const B = { x: f.pos.x + Math.sin(yaw) * 1.1, y: f.pos.y + 1.1, z: f.pos.z + Math.cos(yaw) * 1.1 };
          c.kit.shock(B, { color: '#2fd890', r0: .2, r1: 1.3, life: .3, y: f.pos.y + .05 });
          kflash(c, B, { color: '#c8ffe0', r: broke ? 1.6 : 1.1, life: .18 });
          if (broke) { g.floatAt?.(f.pos, L('שבור!', 'Broken!', '¡Roto!'), 'crit', 2.8); play('sv4_106_break', .9); }
          g.hitstop?.(.05); play('sv4_106_pierce', 1);
        } else play('sv4_001_miss', .6);
      });
    },
    sfx: {
      sv4_106_draw: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 500], [.2, 1600]], a: .05, d: .18, v: .2 }); } },
      sv4_106_pierce: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 3800], [.1, 900]], a: .002, d: .1, v: .45 }); A.tone(t, { w: 'sine', fc: [[0, 190], [.25, 70]], a: .002, d: .25, v: .35 }); A.nz(t + .04, { buf: 'brown', type: 'lowpass', f: 700, d: .2, v: .4 }); } },
      sv4_106_break: { rv: .3, f(A, t) { A.metal(t, 900, [1, 2.3, 3.9], [.35, .2, .1], [.4, .3, .2], .1); A.crinkle(t, .2, .25, 2200, 1.6); } },
    },
  },

  // ---- Styx Passage (STRIKE, a dash through): one short straight dash (4.5 m) through up to 2 foes; she passes as black water
  // and a river wake stays on the ground behind her a moment
  'SKL-109': {
    e: { tgt: 'dash', move: 4.5, width: 1.6, cap: 2, anim: 'dash', dur: .45, el: 'shadow', tags: ['physical', 'line', 'movement'], iframes: .25,
      hits: [{ phase: 'path', at: .12, beu: 2.6 }], cost: 34,
      desc: L('מעבר קצר וישר של 4.5 מטרים דרך עד 2 אויבים, כמו מים שחורים: כל אחד מהם נחתך. לרגע קצר שום מכה לא פוגעת.', 'A short straight pass of 4.5 m through up to 2 foes, like black water: each is cut. For a brief moment no blow lands on you.', 'Un paso corto y recto de 4,5 m a través de hasta 2 enemigos, como agua negra: cada uno recibe un corte. Por un instante ningún golpe te alcanza.') },
    run(c) {
      const p = c.p; pose(c);
      play('sv4_109_dive', .9);
      let x0 = 0, z0 = 0, yaw = 0;
      runStd(c, {
        dashStart(c) {
          x0 = p.pos.x; z0 = p.pos.z; yaw = p.facing;
          c.kit.afterimage(p.rig, { color: '#0e3a2a', op: .7, life: .3 });
          if (SMOOTH.on) { const H = { x: 0, y: 0, z: 0 }; trG(c, () => { H.x = p.pos.x; H.y = p.pos.y + .25; H.z = p.pos.z; return H; }, { glowOnly: true, gc: '#3affb0', dur: .4, size: .1 }); } // (Phase C: the Styx's wake a line of green light, no wake draw)
          else { const w = voxv('b6wake', WAKE, WAKE_PAL, { px: .1, depth: 1, outline: false }), gy = c.kit.raw.ground(x0, z0, p.pos.y) + .06;
          c.kit.add(w, .75, (e, k) => {
            const len = Math.max(.3, Math.hypot(p.pos.x - x0, p.pos.z - z0)); stretch(w, x0, gy, z0, yaw, len, 4.8);
            w.scale.z = 1 + k * .6; setOpacity(w, k < .55 ? 1 : (1 - k) / .45);
          }); }
        },
        impact(c, h, ctr, foes) {
          for (const f of foes) slash(c, topOf(f, .55), yaw + .6, { pal: P_STYX, pk: 'b6st', px: .09, roll: .9, tilt: -.7, s0: .6, s1: 1.2, life: .26, kind: 'cleave', thick: .8, span: 1.25, motif: 'drop', mn: 2 });
          if (foes.length) play('sv4_109_cut', .9);
        },
        dashEnd(c, pos) { play('sv4_109_surface', .6); void pos; },
      });
    },
    sfx: {
      sv4_109_dive: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 2400], [.2, 500]], a: .01, d: .2, v: .35 }); A.tone(t, { fc: [[0, 300], [.15, 120]], d: .15, v: .12 }); } },
      sv4_109_cut: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3000], [.07, 1300]], a: .002, d: .08, v: .45 }); A.metal(t, 1400, [1, 2.6], [.25, .1], [.15, .1], .07); } },
      sv4_109_surface: { rv: .3, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 500], [.3, 1500]], a: .02, d: .3, v: .2 }); } },
    },
  },

  // ---- Grave Spiral (STRIKE): a black spiral of knives unwinds on the ground round her and grinds three times through every foe
  // near her (3.6 m, 6 at most)
  'SKL-105': {
    e: { tgt: 'around', radius: 3.6, cap: 6, los: true, anim: 'whirl', dur: 1.0, el: 'shadow', tags: ['physical', 'aoe'],
      hits: [{ at: .3, beu: 1.1, n: 3, every: .2 }], cost: 40,
      desc: L('ספירלה שחורה של סכינים נפרשת על הקרקע סביבך ושוחקת שלוש פעמים כל אויב קרוב (עד 6).', 'A black spiral of knives unwinds on the ground round you and grinds three times through every foe near you (6 at most).', 'Una espiral negra de cuchillos se despliega en el suelo a tu alrededor y muele tres veces a cada enemigo cercano (6 como máximo).') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_105_unwind', .9);
      const sp = voxv('b6spiral', SPIRAL, SPIRAL_PAL, { px: .19, depth: 1, outline: false });
      c.kit.add(sp, 1.05, (e, k) => {
        const gy = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .1, s = e.t < .3 ? .2 + .8 * ease(e.t / .3) : 1;
        sp.position.set(p.pos.x, gy, p.pos.z); sp.rotation.set(-PI / 2, 0, -e.t * 7); sp.scale.set(s, s, 1);
        setOpacity(sp, k < .8 ? 1 : (1 - k) / .2);
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          if (i === 2) { c.kit.shock(p.pos, { color: '#2fd890', r0: 1.2, r1: 4, life: .3 }); g.shake?.(.12); }
          if (foes.length) play('sv4_105_grind', .6 + i * .15);
        },
      });
    },
    sfx: {
      sv4_105_unwind: { rv: .2, f(A, t) { A.crk(t, .3, [40, 140], .3, 1800, 'bandpass', 2); A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 400], [.3, 1400]], a: .05, d: .3, v: .2 }); } },
      sv4_105_grind: { rv: .25, f(A, t) { for (let i = 0; i < 3; i++) A.metal(t + i * .03, 1500 + i * 300, [1, 2.4], [.18, .07], [.07, .05], .06); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .07, v: .4 }); } },
    },
  },

  // ---- Wraith Guard (BUFF): three wraith skulls rise and circle her head; for 8 s each one swallows a blow that would have
  // landed on her (three sure dodges), and is spent (Nightglass, job 3, is a 40% chance)
  'SKL-107': {
    e: { tgt: 'self', anim: 'aegis', dur: .55, el: 'shadow', tags: ['buff', 'evasion'], buff: { dur: 8, group: 'wraith' }, cost: 44, cd: 30,
      desc: L('שלוש גולגולות רפאים מקיפות את הראש: במשך 8 שניות כל אחת בולעת מכה אחת שהייתה פוגעת. שלוש התחמקויות בטוחות.', 'Three wraith skulls circle your head: for 8 s each one swallows a blow that would have landed. Three sure dodges.', 'Tres calaveras espectrales rodean tu cabeza: durante 8 s cada una se traga un golpe que te habría alcanzado. Tres esquivas seguras.') },
    run(c) {
      const WS = c.remote ? { until: -1, n: 0, on: null } : WRAITH_S; // (c.remote: another player's cast replayed here, net.js: its own copy)
      const p = c.p, g = c.g; pose(c);
      play('sv4_107_rise', .9);
      wraithOn(g);
      runStd(c, { buffAt: .3, buff(c) {
        WS.until = (g.time || 0) + 8; WS.n = 3;
        c.kit.shock(p.pos, { color: '#2fd890', r0: 2.2, r1: .4, life: .35 });
        // the three skulls (not the cast's: they live with the blessing; each goes when its dodge is spent)
        for (let i = 0; i < 3; i++) {
          const s = voxv('b6wraith', WRAITH, WRAITH_PAL, { px: .11, depth: 1, outline: false }), a0 = i * TAU / 3;
          c.kit.raw.add(s, 8, (e, k, dt, cam) => {
            if (p.dead || WS.until <= (g.time || 0) || i >= WS.n) { setOpacity(s, 0); return e.t < .15; }
            const a = a0 + e.t * 2.2, rise = Math.min(1, e.t / .35);
            s.position.set(p.pos.x + Math.sin(a) * 1.05, p.pos.y + 1.2 + rise * 1.1 + Math.sin(e.t * 5 + i) * .08, p.pos.z + Math.cos(a) * 1.05); bill(s, cam);
            setOpacity(s, (k > .94 ? (1 - k) / .06 : 1) * (.65 + .35 * rise));
          });
        }
        WS.on = () => { if (!p.dead) { c.kit.raw.afterimage(p.rig, { color: '#2fd890', op: .5, life: .3 }); } };
      } });
    },
    sfx: {
      sv4_107_rise: { rv: .5, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 220], [.5, 330]], a: .1, d: .45, v: .08, vib: [7, 12, .1] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 700], [.5, 2000]], a: .2, d: .3, v: .12 }); } },
      sv4_107_pass: { rv: .4, f(A, t) { A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 1200], [.25, 4000]], a: .01, d: .25, v: .2 }); A.tone(t, { w: 'sine', fc: [[0, 660], [.25, 330]], d: .25, v: .05 }); } },
    },
  },

  // ---- Nightfall Oath (BUFF): she swears by the setting black sun: for 12 s every FOURTH blow of her skills is a sure critical
  // (the finisher of a combo). No crit chance (Silent Edge, Assassin's Focus); a black sun hangs behind her and flares on it
  'SKL-110': {
    e: { tgt: 'self', anim: 'cast', dur: .6, el: 'shadow', tags: ['buff', 'crit'], buff: { dur: 12, group: 'oath' }, cost: 48, cd: 32,
      desc: L('שבועה בשמש השחורה השוקעת: במשך 12 שניות כל מכה רביעית של מיומנויות היא פגיעה קריטית בטוחה, סיום הקומבו.', 'An oath by the setting black sun: for 12 s every fourth skill blow is a sure critical hit, the finisher of the combo.', 'Un juramento por el sol negro poniente: durante 12 s cada cuarto golpe de habilidad es un crítico seguro, el remate del combo.') },
    run(c) {
      const OS = c.remote ? { until: -1, n: 0, on: null } : OATH; // (c.remote: another player's cast replayed here, net.js: its own copy)
      const p = c.p, g = c.g; pose(c);
      play('sv4_110_swear', .9);
      oathOn(g);
      let flare = 0, step = 0;
      runStd(c, { buffAt: .35, buff(c) {
        OS.until = (g.time || 0) + 12; OS.n = 0;
        c.kit.shock(p.pos, { color: '#5affb0', r0: .3, r1: 2.4, life: .4 });
        const sun = voxv('b6sun', SUN, SUN_PAL, { px: .1, depth: 1, outline: false });
        c.kit.raw.add(sun, 12, (e, k, dt, cam) => {
          if (p.dead || OS.until <= (g.time || 0)) return false;
          const f = p.facing, set = e.t < .5 ? 1 - ease(e.t / .5) : 0; flare = Math.max(0, flare - dt * 3);
          sun.position.set(p.pos.x - Math.sin(f) * .7, p.pos.y + 2.7 + set * 1.4, p.pos.z - Math.cos(f) * .55); bill(sun, cam);
          const s = 1 + step * .08 + flare * .7; sun.scale.set(s, s, s); setOpacity(sun, Math.min(1, e.t / .3) * (k > .95 ? (1 - k) / .05 : 1));
        });
        OS.on = (n, e) => { step = n % 4; if (n === 4) { flare = 1; step = 0; kflashR(c, topOf(e, .6), { color: '#5affb0', r: 1.4, life: .2 }); g.floatAt?.(e.pos, L('שבועה!', 'Oath!', '¡Juramento!'), 'crit', 3); play('sv4_110_flare', .8); } };
      } });
    },
    sfx: {
      sv4_110_swear: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 110], [.5, 82]], a: .1, d: .5, v: .06, filt: ['lowpass', 900] }); A.metal(t + .3, 440, [1, 2.76], [.25, .1], [.8, .4], .06); } },
      sv4_110_flare: { rv: .3, f(A, t) { A.metal(t, 1320, [1, 2.4, 3.8], [.3, .15, .08], [.3, .2, .1], .07); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 1500], [.15, 4000]], a: .005, d: .15, v: .25 }); } },
    },
  },

  // ---- Styx Sever (DEBUFF): a great horizontal cut of black water across the front (4 m, a wide arc, 5 foes): each is
  // slowed 45% for 4 s, standing in a pool of the Styx
  'SKL-104': {
    e: { tgt: 'cone', range: 4, arc: 2.0, cap: 5, los: true, anim: 'sweep', dur: .55, el: 'shadow', tags: ['physical', 'cone', 'slow'],
      hits: [{ at: .26, beu: 3.0 }], cc: [{ k: 'slow', amt: .45, dur: 4 }], cost: 46, fx2d: 'flare',
      desc: L('חתך אופקי גדול של מים שחורים לרוחב החזית (4 מטרים, עד 5 אויבים): כל אחד מואט ב-45% למשך 4 שניות.', 'A great horizontal cut of black water across your front (4 m, up to 5 foes): each is slowed by 45% for 4 s.', 'Un gran corte horizontal de agua negra por delante (4 m, hasta 5 enemigos): cada uno queda ralentizado un 45 % durante 4 s.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_104_swing', .9);
      runStd(c, {
        impact(c, h, ctr, foes) {
          swing(c, { x: p.pos.x, y: p.pos.y + 1.05, z: p.pos.z }, p.facing, { col: '#1e8a5a', hot: '#e8fff0', r: 3.7, arc: 2.15, th: .42, tilt: -.1, dir: 1, life: .45 }); // (v4look B: a smooth level sweep, the river's width)
          for (let j = 0; j < 5; j++) { const a = p.facing + (j - 2) * .45; fx2dMotif(c, 'drop', at(p, a, 3.3, 1.1), { x: Math.sin(a), z: Math.cos(a) }, 1.1, j % 2, P_STYX); }
          for (const f of foes) c.kit.groundMark(f.pos, { kind: 'venom', r: 1.1, color: '#0e3a2a', life: 4 });
          if (foes.length) { g.hitstop?.(.04); play('sv4_104_sever', 1); }
        },
      });
    },
    sfx: {
      sv4_104_swing: { rv: .15, f(A, t) { A.nz(t + .1, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 500], [.18, 2400]], a: .05, d: .16, v: .3 }); } },
      sv4_104_sever: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.8, fc: [[0, 2600], [.12, 700]], a: .002, d: .12, v: .5 }); A.nz(t + .03, { buf: 'brown', type: 'lowpass', fc: [[0, 1200], [.4, 300]], a: .02, d: .4, v: .35 }); A.tone(t, { fc: [[0, 140], [.3, 60]], d: .3, v: .2 }); } },
    },
  },

  // ---- Obsidian Rain (AOE, signature): a lane ahead (10 m, 3 m wide, telegraphed); six tall obsidian shards fall in a rank,
  // near to far, and plant themselves; then they burst. Two blows on up to 8 foes, the shards underfoot slow them
  // (Dagger Rain, job 1: small daggers on a chosen circle in three waves)
  'SKL-108': {
    e: { tgt: 'line', range: 10, width: 3, cap: 8, los: true, tele: true, anim: 'thunder', dur: 1.15, el: 'shadow', tags: ['physical', 'aoe', 'line'],
      hits: [{ at: .62, beu: 2.3 }, { at: .9, beu: 2.3 }], cc: [{ k: 'slow', amt: .25, dur: 2 }], cost: 52,
      desc: L('נתיב לפניך (10 מטרים) מסומן, ושש רסיסי אובסידיאן גבוהים נופלים בשורה מהקרוב לרחוק ואז מתפוצצים: שתי מכות על עד 8 אויבים, והרסיסים מאטים.', 'A lane before you (10 m) is marked; six tall obsidian shards fall in a rank, near to far, then burst: two blows on up to 8 foes, and the shards slow them.', 'Un carril ante ti (10 m) queda marcado; seis altas esquirlas de obsidiana caen en fila, de cerca a lejos, y luego estallan: dos golpes a hasta 8 enemigos, y las esquirlas los ralentizan.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_108_call', .9);
      const x0 = p.pos.x, z0 = p.pos.z, yaw = c.markTgt ? Math.atan2(c.markTgt.pos.x - x0, c.markTgt.pos.z - z0) : p.facing;
      runStd(c, {
        telegraph(c, pt, life) {
          const ln = voxv('b6lane', LANE, LANE_STYX, { px: .1, depth: 1, outline: false }), gy = c.kit.raw.ground(x0, z0, p.pos.y) + .07;
          c.kit.add(ln, life + .45, (e, k) => { stretch(ln, x0, gy, z0, yaw, Math.min(1, e.t / .25) * 10, 5); ln.scale.z = 3 / 1.1; setOpacity(ln, (.55 + .35 * Math.sin(e.t * 16)) * (k > .8 ? (1 - k) / .2 : 1)); });
        },
        impact(c, h, ctr, foes, i) {
          if (i === 0 && h.at < .7) return play('sv4_108_plant', .9);
          c.kit.debris({ x: x0 + Math.sin(yaw) * 5, y: p.pos.y + .4, z: z0 + Math.cos(yaw) * 5 }, { n: 10, colors: ['#08100c', '#2fd890', '#5a7a6a'], size: .2, speed: 4, up: 4, life: .7, r0: 1.5, spread: TAU });
          g.shake?.(.2); play('sv4_108_burst', 1);
        },
      });
      // the rank: shard j falls on the lane at 1.6 j + 1 m, one every .05 s from .4, a .14 s drop; they burst at .9
      for (let j = 0; j < 6; j++) c.at(.4 + j * .05, null, () => {
        const d = 1.2 + j * 1.6, sx = x0 + Math.sin(yaw) * d + Math.cos(yaw) * (j % 2 ? .5 : -.5), sz = z0 + Math.cos(yaw) * d - Math.sin(yaw) * (j % 2 ? .5 : -.5);
        const gy = c.kit.raw.ground(sx, sz, p.pos.y), s = voxv('b6shard', SHARD, SHARD_PAL, { px: .13, depth: 2, outline: false });
        s.rotation.set(0, yaw + (j % 2 ? .3 : -.3), (j % 2 ? .12 : -.12));
        c.kit.add(s, .9 - j * .05, (e, k) => { const q = Math.min(1, e.t / .14), y = gy + 1.0 + 5 * (1 - q * q); s.position.set(sx, y, sz); const burst = e.t > .5 - j * .05 ? Math.min(1, (e.t - (.5 - j * .05)) / .12) : 0; s.scale.set(1 + burst * .6, 1 - burst * .5, 1 + burst * .6); setOpacity(s, 1 - burst); });
      });
    },
    sfx: {
      sv4_108_call: { rv: .4, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 98], [.5, 196]], a: .15, d: .4, v: .06, filt: ['lowpass', 800] }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 300], [.5, 1800]], a: .3, d: .25, v: .15 }); } },
      sv4_108_plant: { rv: .3, f(A, t) { for (let i = 0; i < 6; i++) { A.nz(t - .2 + i * .05, { buf: 'brown', type: 'lowpass', f: 1000, d: .06, v: .35 }); A.metal(t - .2 + i * .05, 600 + i * 90, [1, 2.2], [.15, .06], [.1, .06], .06); } } },
      sv4_108_burst: { rv: .5, f(A, t) { A.crinkle(t, .4, .35, 2400, 1.6); A.nz(t, { buf: 'brown', type: 'lowpass', f: 800, d: .3, v: .6 }); A.metal(t, 1900, [1, 2.7, 4.1], [.25, .15, .08], [.25, .2, .1], .08); } },
    },
  },

  // ---- Ferryman's Crossing (ULTIMATE IV): Charon's lane is drawn ahead (7 m, telegraphed); she rides his spectral ferry across
  // it three times, there and back and there, striking everyone in it each crossing (no blow lands on her meanwhile); then the
  // ferryman's oar slams down round her
  'SKL-111': {
    e: { tgt: 'dash', move: 7, width: 2.6, cap: 8, tele: true, anim: 'ult', dur: 3.0, el: 'shadow', tags: ['physical', 'aoe', 'ultimate', 'movement'], ult: true, iframes: 2.2,
      hits: [{ phase: 'path', at: .95, beu: .9, n: 3, every: .55 }, { at: 2.55, beu: 1.3, heavy: true, r: 4.5 }], cost: 250, cd: 110,
      desc: L('נתיב המעבורתן מסומן לפניך (7 מטרים). המעבורת הרפאית חוצה אותו שלוש פעמים, הלוך, חזור והלוך, ופוגעת בכל מי שבנתיב בכל מעבר, בלי שמכה תפגע בך בינתיים. בסוף משוט המעבורתן מוטח סביבך (עד 8 אויבים).', "The Ferryman's lane is marked before you (7 m). His spectral ferry crosses it three times, there, back and there, striking everyone in the lane each crossing, and no blow lands on you meanwhile. At the end the Ferryman's oar slams down round you (8 foes at most).", 'El carril del barquero se marca ante ti (7 m). Su barca espectral lo cruza tres veces, ida, vuelta e ida, golpeando a todos en el carril en cada cruce, y ningún golpe te alcanza mientras. Al final el remo del barquero golpea a tu alrededor (8 enemigos como máximo).') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_111_bell', 1);
      const x0 = p.pos.x, z0 = p.pos.z, yaw0 = p.facing;
      c.at(.05, null, () => g.flash?.(.1, '#06120c'));
      // the ferry rides under her from the first crossing to the slam
      c.at(.85, null, () => {
        const b = voxv('b6boat', BOAT, BOAT_PAL, { px: .13, depth: 2, outline: false });
        c.kit.add(b, 1.75, (e, k) => {
          const gy = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .35 + Math.sin(e.t * 6) * .05;
          b.position.set(p.pos.x, gy, p.pos.z); b.rotation.set(-PI / 2, p.facing - PI / 2, Math.sin(e.t * 4) * .05);
          const s = Math.min(1, e.t / .15); b.scale.set(s, s, 1); setOpacity(b, k > .88 ? (1 - k) / .12 : 1);
        });
      });
      runStd(c, {
        telegraph(c, pt, life) {
          const ln = voxv('b6laneF', LANE, LANE_FERRY, { px: .1, depth: 1, outline: false }), gy = c.kit.raw.ground(x0, z0, p.pos.y) + .07;
          c.kit.add(ln, 2.5, (e, k) => { stretch(ln, x0, gy, z0, yaw0, Math.min(1, e.t / .5) * 7, 5); ln.scale.z = 2.6 / 1.1; setOpacity(ln, (e.t < life ? .6 + .35 * Math.sin(e.t * 14) : .45) * (k > .85 ? (1 - k) / .15 : 1)); });
          c.kit.groundMark({ x: x0, y: p.pos.y, z: z0 }, { kind: 'sigil', r: 1.4, color: '#ffc860', life: life + .2, grow: .3 });
        },
        dashStart(c, r) { p.facing = yaw0 + (r % 2 ? PI : 0); play('sv4_111_row', .8); },
        impact(c, h, ctr, foes) {
          if (!h.heavy) { for (const f of foes) fl(c, topOf(f, .6), { color: '#5affb0', r: .9, life: .14 }); return; } // (under the HP plates: one draw for all, vfx.js fl)
          c.kit.wall(p.pos, { color: '#2fd890', r0: .8, r1: 4.8, h: 1.4, layers: 2, life: .55 });
          burst(c, { x: p.pos.x, y: c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .12, z: p.pos.z }, { col: '#2fd890', r: 4.8, life: .55, flat: true }); burst(c, { x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z }, { col: '#ffc860', r: 2.8, life: .4 }); // (v4look B, was a crack decal)
          kflash(c, { x: p.pos.x, y: p.pos.y + 1.4, z: p.pos.z }, { color: '#ffe0a0', r: 2.6, life: .25 });
          g.flash?.(.12, '#c8ffe0'); g.shake?.(.5); g.hitstop?.(.08); play('sv4_111_oar', 1);
        },
      });
    },
    sfx: {
      sv4_111_bell: { rv: .7, f(A, t) { A.metal(t, 330, [1, 2.76, 5.4], [.35, .2, .1], [1.6, 1.1, .6], .08); A.metal(t + .45, 330, [1, 2.76, 5.4], [.25, .14, .07], [1.4, 1, .5], .07); A.nz(t, { buf: 'pink', type: 'lowpass', f: 600, a: .4, d: .6, v: .15 }); } },
      sv4_111_row: { rv: .3, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 400], [.3, 1200]], a: .03, d: .3, v: .3 }); A.tone(t, { fc: [[0, 160], [.3, 110]], d: .3, v: .1 }); } },
      sv4_111_oar: { rv: .6, f(A, t) { A.tone(t, { fc: [[0, 95], [.45, 34]], a: .002, d: .5, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 650, d: .45, v: .9 }); A.metal(t, 260, [1, 2.2, 3.5], [.5, .3, .2], [1, .7, .4], .12); A.nz(t + .05, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 800], [.6, 300]], a: .05, d: .6, v: .3 }); } },
    },
  },

  // ================================================================================== job 5: Nyx Incarnate (star-violet)
  // ---- Night Sovereign (STRIKE): a colossal black cut, full of stars, falls on one foe from above (a heavy blow)
  'SKL-112': {
    e: { tgt: 'melee', range: 3.4, arc: 1.2, cap: 1, los: true, anim: 'smash', dur: .6, el: 'shadow', tags: ['physical', 'single'],
      hits: [{ at: .3, beu: 4.0, heavy: true }], cost: 36, fx2d: 'flare',
      desc: L('חיתוך שחור ענק, מלא כוכבים, נופל מלמעלה על אויב אחד. מכה כבדה.', 'A colossal black cut, full of stars, falls on one foe from above. A heavy blow.', 'Un corte negro colosal, lleno de estrellas, cae desde arriba sobre un enemigo. Un golpe pesado.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_112_rise', .9);
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? topOf(f, .6) : at(p, p.facing, 1.8, 1.1);
          const R0 = f ? Math.max(1.6, Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) + .4) : 2.2; // (v4look B: a colossal smooth upright cut, stars in its wake)
          swing(c, { x: p.pos.x, y: P.y - .2, z: p.pos.z }, p.facing, { col: '#6a2aff', hot: '#fff6d8', r: R0 + .4, arc: 2.5, th: .5, roll: PI / 2, dir: 1, life: .42 });
          for (let j = 0; j < 6; j++) fx2dMotif(c, 'twinkle', { x: P.x + (Math.random() - .5) * 1.6, y: P.y + Math.random() * 1.6, z: P.z + (Math.random() - .5) * 1.6 }, null, 1.1, j % 3, P_NYX);
          kflash(c, P, { color: '#b08aff', r: f ? 1.9 : 1.1, life: .22 });
          if (f) { c.kit.shock(f.pos, { color: '#6a2aff', r0: .3, r1: 2.2, life: .3 }); g.hitstop?.(.07); g.shake?.(.22); play('sv4_112_fall', 1); }
          else play('sv4_001_miss', .7);
        },
      });
    },
    sfx: {
      sv4_112_rise: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 300], [.28, 2200]], a: .1, d: .2, v: .2 }); A.tone(t, { w: 'sine', fc: [[0, 880], [.28, 1760]], a: .1, d: .2, v: .03 }); } },
      sv4_112_fall: { rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 4200], [.15, 800]], a: .002, d: .15, v: .5 }); A.tone(t, { fc: [[0, 120], [.4, 40]], a: .002, d: .4, v: .6 }); A.metal(t + .02, 2640, [1, 2.01], [.2, .08], [.6, .3], .05); } },
    },
  },

  // ---- Ghostblade Choir (STRIKE): five ghost blades rise in an arc behind her, a choir; they fly at one foe (8 m) one after
  // another, in rhythm, each with its own note
  'SKL-115': {
    e: { tgt: 'mark', range: 8, cap: 1, los: true, anim: 'wave', dur: 1.0, el: 'shadow', tags: ['physical', 'single', 'summon'],
      hits: [{ at: .4, beu: .75, n: 5, every: .13 }], cost: 34,
      desc: L('חמישה להבי רפאים עולים בקשת מאחוריך, כמו מקהלה, וטסים אל אויב אחד (עד 8 מטרים) בזה אחר זה, בקצב.', 'Five ghost blades rise in an arc behind you, like a choir, and fly at one foe (up to 8 m) one after another, in rhythm.', 'Cinco hojas fantasma se alzan en arco detrás de ti, como un coro, y vuelan hacia un enemigo (hasta 8 m) una tras otra, al compás.') },
    run(c) {
      const p = c.p; pose(c);
      play('sv4_115_hum', .8);
      const T = () => (alive(c.markTgt) ? c.markTgt : null);
      for (let i = 0; i < 5; i++) {
        const b = voxv('b6ghost', GHOST, GHOST_PAL, { px: .12, depth: 1, outline: false }), side = (i - 2) * .42, launch = .4 + i * .13 - .1;
        b.visible = false;
        let lx = 0, ly = 0, lz = 0;
        c.kit.add(b, launch + .2, (e) => {
          const tt = e.t; if (tt < .04 * i) return; b.visible = true;
          const f = p.facing, back = f + PI, hx = p.pos.x + Math.sin(back) * .7 + Math.sin(f + PI / 2) * side * 1.8, hz = p.pos.z + Math.cos(back) * .7 + Math.cos(f + PI / 2) * side * 1.8;
          const hy = p.pos.y + 2.0 + .35 * Math.cos(side * 1.6) + Math.sin(tt * 6 + i) * .05, rise = Math.min(1, (tt - .04 * i) / .2);
          const tg = T();
          if (tt < launch || !tg) { lx = hx; ly = p.pos.y + .6 + (hy - p.pos.y - .6) * ease(rise); lz = hz; b.position.set(lx, ly, lz); b.rotation.set(0, f - PI / 2, PI / 2 * (1 - rise) + .9); setOpacity(b, .8 * rise); return; }
          const q = Math.min(1, (tt - launch) / .1), tx = tg.pos.x, ty = tg.pos.y + (tg.T?.height || 1.8) * .6, tz = tg.pos.z;
          b.position.set(lx + (tx - lx) * q, ly + (ty - ly) * q, lz + (tz - lz) * q); b.rotation.set(0, Math.atan2(tx - lx, tz - lz) - PI / 2, -Math.atan2(ty - ly, Math.hypot(tx - lx, tz - lz)));
          setOpacity(b, q < 1 ? 1 : .3);
        });
      }
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const f = foes[0]; if (f) kflash(c, topOf(f, .6), { color: '#e0c8ff', r: .7, life: .1 });
          play('sv4_115_n' + i, f ? .8 : .4);
        },
      });
    },
    sfx: Object.fromEntries([523, 587, 659, 784, 1047].map((hz, i) => ['sv4_115_n' + i, { rv: .5, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, hz], [.3, hz]], a: .005, d: .3, v: .06 }); A.metal(t, hz * 2, [1, 2.01], [.12, .05], [.3, .2], .05); A.nz(t, { type: 'highpass', f: 3000, d: .04, v: .2 }); } }])
      .concat([['sv4_115_hum', { rv: .6, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 262], [.35, 392]], a: .15, d: .3, v: .05 }); A.tone(t, { w: 'triangle', fc: [[0, 330], [.35, 494]], a: .15, d: .3, v: .04 }); } }]])),
  },

  // ---- Phantom Pursuit (STRIKE, a blink chain): no travel line: she vanishes and appears behind each of up to 4 foes near her
  // (7 m) in turn, a cut each (with fewer foes, the chain goes round them again); a violet phantom stays where she left
  'SKL-116': {
    e: { tgt: 'around', radius: 7, cap: 4, los: true, anim: 'dash', dur: 1.1, el: 'shadow', tags: ['physical', 'multi', 'movement'],
      hits: [{ at: .15, beu: 1.0, n: 4, every: .2 }], cost: 40,
      desc: L('היעלמות והופעה מאחורי כל אחד מעד 4 אויבים קרובים (7 מטרים) בתורו, חיתוך לכל אחד. עם פחות אויבים הרצף חוזר עליהם.', 'You vanish and appear behind each of up to 4 nearby foes (7 m) in turn, a cut for each. With fewer foes the chain goes round them again.', 'Desapareces y apareces detrás de cada uno de hasta 4 enemigos cercanos (7 m) por turno, un corte a cada uno. Con menos enemigos la cadena vuelve sobre ellos.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_116_hunt', .8);
      const h = c.e.hits[0];
      p.inv = Math.max(p.inv || 0, .95);
      chainRun(c, {}, h, [], () => c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 7, cap: 4 }), (f, i) => {
        c.kit.afterimage(p.rig, { color: '#6a2aff', op: .75, life: .3 });
        const a = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z), d = (f.radius || .5) + .8;
        stepTo(p, f.pos.x + Math.sin(a) * d, f.pos.z + Math.cos(a) * d, f);
        slash(c, topOf(f, .55), p.facing, { pal: P_NYX2, pk: 'b6pp', px: .13, roll: i % 2 ? .8 : -.8, tilt: -.6, s0: .6, s1: 1.2, life: .2, kind: 'cut', count: 2, gap: 1, step: .8, lead: .4, motif: 'twinkle', mn: 2 });
        play('sv4_116_cut', .7 + i * .08);
        if (i === 3) g.hitstop?.(.04);
      });
    },
    sfx: {
      sv4_116_hunt: { rv: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 2000], [.15, 600]], a: .01, d: .15, v: .25 }); } },
      sv4_116_cut: { rv: .25, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 600], [.06, 2400]], a: .005, d: .06, v: .25 }); A.nz(t + .05, { type: 'bandpass', q: 2.5, fc: [[0, 3400], [.07, 1500]], a: .002, d: .07, v: .4 }); A.metal(t + .05, 2200, [1, 2.5], [.2, .08], [.12, .08], .06); } },
    },
  },

  // ---- Last Shadow (STRIKE, a dash through and back): through ONE foe and past it, then back through it; her shadow stays
  // where she turned, behind it, and cuts a third time: a night X
  'SKL-118': {
    e: { tgt: 'dash', move: 4.6, width: 1.4, cap: 1, anim: 'charge', dur: 1.2, el: 'shadow', tags: ['physical', 'single', 'movement'], iframes: .75,
      hits: [{ phase: 'path', at: .14, beu: 1.3, n: 2, every: .36 }, { at: .98, beu: 1.5, r: 3.4, cap: 1 }], cost: 44,
      desc: L('חיתוך דרך אויב אחד ומעבר לו, ואז חזרה דרכו. הצל שנשאר מאחוריו חותך פעם שלישית, X של לילה.', 'A cut through one foe and past it, then back through it. The shadow left behind it cuts a third time: a night X.', 'Un corte a través de un enemigo y más allá, y de vuelta a través de él. La sombra que queda detrás corta una tercera vez: una X de noche.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_118_go', .8);
      const yaw0 = p.facing; let sx = 0, sz = 0;
      runStd(c, {
        dashStart(c, r) {
          p.facing = yaw0 + (r ? PI : 0);
          if (r === 1) { // the shadow stays where she turned
            sx = p.pos.x; sz = p.pos.z;
            const sh = c.kit.afterimage(p.rig, { color: '#0a0620', op: .9, life: .95 }); if (sh?.obj) sh.obj.rotation.y += PI;
          } else c.kit.afterimage(p.rig, { color: '#6a2aff', op: .5, life: .25 });
          play('sv4_118_pass', .8);
        },
        impact(c, h, ctr, foes, i) {
          const f = foes[0]; if (!f) return;
          const P = topOf(f, .55);
          if (h.phase === 'path') { slash(c, P, yaw0 + (i ? PI : 0), { pal: P_NYX, pk: 'b6ls', px: .1, roll: i ? -.7 : .7, tilt: -.55, s0: .6, s1: 1.2, life: .24, kind: 'flick', ground: P.y - .9, span: 1.3 }); return; }
          // the shadow's X: two crossed crescents from her shadow's side
          const ya = Math.atan2(f.pos.x - sx, f.pos.z - sz);
          slash(c, P, ya, { pal: P_NYX2, pk: 'b6lx', px: .13, roll: .8, tilt: -.5, s0: .7, s1: 1.3, life: .32, kind: 'cleave', warm: true, size: 5.2, motif: 'ember', mn: 4 });
          slash(c, P, ya, { pal: P_NYX2, pk: 'b6lx', px: .13, roll: -.8, tilt: -.5, s0: .7, s1: 1.3, life: .32, kind: 'cleave', warm: true, size: 5.2, mirror: true });
          kflash(c, P, { color: '#e05aff', r: 1.5, life: .2 }); g.hitstop?.(.06); play('sv4_118_x', 1);
        },
      });
    },
    sfx: {
      sv4_118_go: { rv: .2, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 880], [.1, 1320]], d: .1, v: .04 }); } },
      sv4_118_pass: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 900], [.15, 3200]], a: .01, d: .15, v: .35 }); } },
      sv4_118_x: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3400], [.1, 1200]], a: .002, d: .1, v: .45 }); A.nz(t + .05, { type: 'bandpass', q: 2, fc: [[0, 3000], [.1, 1000]], a: .002, d: .1, v: .4 }); A.metal(t + .02, 1760, [1, 2.4, 3.9], [.3, .15, .08], [.4, .25, .15], .08); } },
    },
  },

  // ---- Void Thousand Cuts (STRIKE): she opens the void round her (a star-strewn disc behind her) and a thousand flashes of
  // the blade cut every foe near her in place: twelve quick blows (3.4 m, 6 at most)
  'SKL-113': {
    e: { tgt: 'around', radius: 3.4, cap: 6, los: true, anim: 'flurry', dur: 1.25, el: 'shadow', tags: ['physical', 'aoe'],
      hits: [{ at: .25, beu: .32, n: 12, every: .07 }], cost: 50,
      desc: L('הריק נפתח סביבך ואלף הבזקי להב חותכים במקום כל אויב קרוב: שתים עשרה מכות מהירות (3.4 מטרים, עד 6).', 'The void opens round you and a thousand flashes of the blade cut every foe near you in place: twelve quick blows (3.4 m, 6 at most).', 'El vacío se abre a tu alrededor y mil destellos de la hoja cortan sin moverte a cada enemigo cercano: doce golpes rápidos (3,4 m, 6 como máximo).') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_113_open', .9);
      // the void opens on the ground under her, as wide as the blows reach (3.4 m), slowly turning
      const vd = voxv('b6void', VOID, VOID_PAL, { px: .25, depth: 1, outline: false }), gy = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .05;
      c.kit.add(vd, 1.2, (e, k) => {
        const s = e.t < .2 ? .1 + .9 * ease(e.t / .2) : 1 + Math.sin(e.t * 20) * .02;
        vd.position.set(p.pos.x, gy, p.pos.z); vd.rotation.set(-PI / 2, 0, e.t * .8); vd.scale.set(s, s, s);
        setOpacity(vd, k < .82 ? .85 : (1 - k) / .18 * .85);
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          // a flash of the blade somewhere round her each blow (three crescents at once at most: each lives .18 s)
          const a = i * 2.4, P = { x: p.pos.x + Math.sin(a) * 1.6, y: p.pos.y + .7 + (i % 3) * .35, z: p.pos.z + Math.cos(a) * 1.6 };
          slash(c, P, a + PI / 2, { pal: P_NYX, pk: 'b6vc', px: .1, roll: (i * 1.7) % TAU, tilt: -.6, s0: .7, s1: 1.2, life: .13, kind: 'flick', thick: .7, size: 3, motif: i % 4 ? null : 'spark', mn: 1 });
          if (i === 11) { c.kit.shock(p.pos, { color: '#8a5aff', r0: 3.6, r1: .4, life: .3 }); g.shake?.(.15); }
          if (foes.length && i % 2 === 0) play('sv4_113_tick', .5 + i * .03);
        },
      });
    },
    sfx: {
      sv4_113_open: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 60], [.3, 45]], a: .05, d: .5, v: .5 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 3000], [.3, 600]], a: .01, d: .3, v: .2 }); } },
      sv4_113_tick: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', f: 3200, d: .04, v: .3 }); A.metal(t, 2800, [1, 2.3], [.15, .05], [.06, .04], .05); } },
    },
  },

  // ---- Nyx's Mantle (BUFF): Nyx's starry mantle falls on her and two shadows of her step out at her sides; for 10 s each blow
  // of her skills that lands is echoed by one of them (30%, in turn)
  'SKL-114': {
    e: { tgt: 'self', anim: 'summon', dur: .65, el: 'shadow', tags: ['buff', 'summon'], buff: { dur: 10, group: 'mantle' }, cost: 56, cd: 40,
      desc: L('גלימת הכוכבים של ניקס יורדת ושני צללים של הדמות יוצאים לצדדים: במשך 10 שניות כל מכה של מיומנות שפוגעת חוזרת על ידי אחד מהם (30%, לסירוגין).', "Nyx's starry mantle falls on you and two shadows of you step out at your sides: for 10 s each skill blow that lands is echoed by one of them (30%, in turn).", 'El manto estrellado de Nix cae sobre ti y dos sombras tuyas salen a tus lados: durante 10 s cada golpe de habilidad que acierta lo repite una de ellas (30 %, por turnos).') },
    run(c) {
      const MS = c.remote ? { until: -1, n: 0, on: null } : MANTLE; // (c.remote: another player's cast replayed here, net.js: its own copy)
      const p = c.p, g = c.g; pose(c);
      play('sv4_114_mantle', .9);
      mantleOn(g);
      runStd(c, { buffAt: .35, buff(c) {
        MS.until = (g.time || 0) + 10; MS.n = 0;
        (SMOOTH.on ? glowRing(c, p.pos, { color: '#b08aff', r0: 2.4, r: .4, w: .2, life: .4, e: 2 }) : c.kit.shock(p.pos, { color: '#b08aff', r0: 2.4, r1: .3, life: .35 }));
        kflash(c, { x: p.pos.x, y: p.pos.y + 1.4, z: p.pos.z }, { color: '#fff6d8', r: 1.6, life: .25 });
        // the two shadows (not the cast's: they live with the blessing), a step to her left and right, a little behind
        const sh = [];
        for (let i = 0; i < 2; i++) {
          const a = c.kit.raw.afterimage(p.rig, { color: '#1a0a3a', op: .8, life: 10 }); if (!a?.obj) continue; sh.push(a.obj);
          const side = i ? 1 : -1, o = a.obj;
          c.kit.raw.add(null, 10, (e, k) => {
            if (p.dead || MS.until <= (g.time || 0)) { a.kill(); return false; }
            const f = p.facing, s = Math.min(1, e.t / .25);
            o.position.set(p.pos.x + Math.sin(f + PI / 2) * side * 1.1 * s - Math.sin(f) * .5, p.pos.y, p.pos.z + Math.cos(f + PI / 2) * side * 1.1 * s - Math.cos(f) * .5);
            o.rotation.set(0, f, 0); void k;
          });
        }
        MS.on = (i, e) => { const o = sh[i]; if (!o) return; kflashR(c, { x: (o.position.x + e.pos.x) / 2, y: e.pos.y + 1.1, z: (o.position.z + e.pos.z) / 2 }, { color: '#b08aff', r: .7, life: .12 }); };
      } });
    },
    sfx: {
      sv4_114_mantle: { rv: .7, f(A, t) { for (let i = 0; i < 6; i++) A.tone(t + i * .05, { w: 'sine', fc: [[0, 1046 * Math.pow(2, i / 7)], [.3, 1046 * Math.pow(2, i / 7)]], a: .005, d: .3, v: .025 }); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.5, 400]], a: .1, d: .5, v: .15 }); } },
    },
  },

  // ---- Dagger Eclipse (AOE, signature): an eclipse over a chosen spot (9 m, telegraphed): a black disc with a corona of
  // daggers turns over it and cuts three times, then the corona collapses inward (a heavy blow), up to 8 foes
  'SKL-117': {
    e: { tgt: 'point', range: 9, radius: 3.2, cap: 8, los: true, tele: true, anim: 'prophecy', dur: 1.8, el: 'shadow', tags: ['physical', 'aoe'],
      hits: [{ at: .75, beu: .8, n: 3, every: .2 }, { at: 1.45, beu: 1.7, heavy: true }], cost: 58, fx2d: false,
      desc: L('ליקוי מעל נקודה שנבחרה (עד 9 מטרים): דיסק שחור עם הילת פגיונות מסתובב מעליה וחותך שלוש פעמים, ואז ההילה קורסת פנימה במכה כבדה. עד 8 אויבים.', 'An eclipse over a spot you choose (up to 9 m): a black disc with a corona of daggers turns over it and cuts three times, then the corona collapses inward in a heavy blow. Up to 8 foes.', 'Un eclipse sobre el punto que eliges (hasta 9 m): un disco negro con una corona de dagas gira sobre él y corta tres veces, y luego la corona se derrumba hacia dentro en un golpe pesado. Hasta 8 enemigos.') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_117_dark', .9);
      runStd(c, {
        telegraph(c, pt, life) {
          c.kit.telegraph(pt, { r: 3.2, life, color: '#8a5aff' });
          const ec = voxv('b6eclipse', ECLIPSE, ECLIPSE_PAL, { px: .2, depth: 1, outline: false });
          c.kit.add(ec, 1.46, (e, k) => { // (gone as the collapse lands: the flash and the ring take its place)
            const gy = c.kit.raw.ground(pt.x, pt.z, pt.y), rise = Math.min(1, e.t / .4), fall = e.t > 1.3 ? Math.min(1, (e.t - 1.3) / .15) : 0;
            ec.position.set(pt.x, gy + .5 + 1.2 * ease(rise), pt.z); ec.rotation.set(-PI / 2, 0, e.t * (1.2 + fall * 10));
            const s = (.3 + .7 * ease(rise)) * (1 - fall * .85); ec.scale.set(s, s, 1); setOpacity(ec, .95); void k;
          });
        },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) { if (foes.length) play('sv4_117_cut', .6 + i * .15); return; }
          kflash(c, { x: ctr.x, y: ctr.y + 1.5, z: ctr.z }, { color: '#fff6d8', r: 3, life: .25 });
          c.kit.shock(ctr, { color: '#b08aff', r0: .5, r1: 3.6, life: .35 }); burst(c, { x: ctr.x, y: ctr.y + 1.4, z: ctr.z }, { col: '#b08aff', r: 3.2, life: .4 }); // (v4look B)
          g.flash?.(.08, '#e0c8ff'); g.shake?.(.3); g.hitstop?.(.06); play('sv4_117_collapse', 1);
        },
      });
    },
    sfx: {
      sv4_117_dark: { rv: .6, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 196], [.7, 98]], a: .2, d: .6, v: .05, filt: ['lowpass', 900] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 2000], [.7, 400]], a: .3, d: .4, v: .12 }); } },
      sv4_117_cut: { rv: .3, f(A, t) { for (let i = 0; i < 4; i++) A.metal(t + i * .02, 2000 + i * 260, [1, 2.4], [.14, .05], [.08, .05], .05); } },
      sv4_117_collapse: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 5000], [.15, 700]], a: .002, d: .15, v: .45 }); A.tone(t + .05, { fc: [[0, 110], [.4, 40]], a: .002, d: .45, v: .6 }); A.metal(t + .05, 880, [1, 2.76, 5.4], [.3, .2, .1], [.8, .5, .3], .08); } },
    },
  },

  // ---- Nyx's Endless Night (ULTIMATE V): night falls over a 7 m dome round her (telegraphed) and a star lights on every foe in
  // it; she becomes starlight and is drawn from star to star, a cut on each, eight in all (a constellation of lines stays in the
  // air), then the night explodes over the whole dome (a heavy blow, 8 foes at most)
  'SKL-119': {
    e: { tgt: 'around', radius: 7, cap: 8, los: true, tele: true, anim: 'ult', dur: 3.0, el: 'shadow', tags: ['physical', 'aoe', 'ultimate', 'movement'], ult: true,
      hits: [{ at: 1.0, beu: .4, n: 8, every: .13 }, { at: 2.35, beu: 1.6, heavy: true, r: 7 }], cost: 250, cd: 120, fx2d: false,
      desc: L('הלילה יורד על כיפה של 7 מטרים סביבך וכוכב נדלק על כל אויב בתוכה. הדמות הופכת לאור כוכבים ונמשכת מכוכב לכוכב, חיתוך בכל אחד, שמונה בסך הכל, ואז הלילה מתפוצץ על כל הכיפה במכה כבדה (עד 8 אויבים).', 'Night falls over a 7 m dome round you and a star lights on every foe inside. You become starlight drawn from star to star, a cut on each, eight in all, then the night explodes over the whole dome in a heavy blow (8 foes at most).', 'La noche cae sobre una cúpula de 7 m a tu alrededor y una estrella se enciende sobre cada enemigo dentro. Te vuelves luz de estrellas que va de estrella en estrella, un corte en cada una, ocho en total, y luego la noche estalla sobre toda la cúpula en un golpe pesado (8 enemigos como máximo).') },
    run(c) {
      const p = c.p, g = c.g; pose(c);
      play('sv4_119_fall', 1);
      const cx = p.pos.x, cz = p.pos.z, cy = p.pos.y, hs = c.e.hits;
      c.at(.05, null, () => g.flash?.(.25, '#070414'));
      p.inv = Math.max(p.inv || 0, 2.5);
      let lx = cx, ly = cy + 1.2, lz = cz;
      chainRun(c, {
        telegraph(c, pt, life) {
          void life; c.kit.telegraph(p.pos, { r: 7, life: 1.0, color: '#6a2aff' });
          c.kit.groundMark(p.pos, { kind: 'sigil', r: 6.6, color: '#2a1060', life: 2.6, grow: .4, fade: .1 });
        },
        impact(c, h, ctr, foes) {
          if (!h.heavy) return;
          c.kit.wall({ x: cx, y: cy, z: cz }, { color: '#8a5aff', r0: 1, r1: 7.4, h: 1.8, layers: 2, life: .6 });
          burst(c, { x: cx, y: c.kit.raw.ground(cx, cz, cy) + .12, z: cz }, { col: '#8a5aff', r: 7.4, life: .6, flat: true }); burst(c, { x: cx, y: cy + 2.4, z: cz }, { col: '#fff6d8', r: 3.6, life: .45 }); // (v4look B)
          kflash(c, { x: cx, y: cy + 2, z: cz }, { color: '#fff6d8', r: 4, life: .3 });
          g.flash?.(.16, '#e0c8ff'); g.shake?.(.6); g.hitstop?.(.1); play('sv4_119_burst', 1); void foes;
        },
      }, hs[0], [hs[1]], () => {
        // the stars: one on each foe in the dome when the chain starts, till the burst
        const fs = c.core.targets({ kind: 'circle', x: cx, z: cz, r: 7, cap: 8 });
        for (const f of fs) {
          const s = voxv('b6star', STAR, STAR_PAL, { px: .14, depth: 1, outline: false });
          c.kit.add(s, 1.4, (e, k, dt, cam) => { s.position.set(f.pos.x, f.pos.y + (f.T?.height || 1.8) + .6, f.pos.z); bill(s, cam); const q = 1 + Math.sin(e.t * 12) * .15; s.scale.set(q, q, q); setOpacity(s, alive(f) ? (k > .9 ? (1 - k) / .1 : 1) : 0); });
        }
        play('sv4_119_stars', .8);
        return fs;
      }, (f, i) => {
        // she is drawn to this star: a line of starlight from where she was to it stays until the burst
        const tx = f.pos.x, ty = f.pos.y + 1.2, tz = f.pos.z, a = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z), d = (f.radius || .5) + .7;
        const ln = voxv('b6cline', CLINE, CLINE_PAL, { px: .08, depth: 1, outline: false }), x0 = lx, y0 = ly, z0 = lz, len = Math.hypot(tx - x0, tz - z0), yaw = Math.atan2(tx - x0, tz - z0), pitch = Math.atan2(ty - y0, Math.max(.01, len));
        c.kit.add(ln, 2.35 - (1.0 + i * .13), (e, k) => { stretch(ln, x0, (y0 + ty) / 2, z0, yaw, Math.min(1, e.t / .06) * len, 3.2, false); ln.rotation.x = -.9; ln.rotation.z = pitch; setOpacity(ln, k > .85 ? (1 - k) / .15 : .95); });
        lx = tx; ly = ty; lz = tz;
        c.kit.afterimage(p.rig, { color: '#b08aff', op: .55, life: .2 });
        stepTo(p, tx + Math.sin(a) * d, tz + Math.cos(a) * d, f);
        kflash(c, topOf(f, .6), { color: '#fff6d8', r: .9, life: .1 });
        play('sv4_119_star' + (i % 4), .8);
      });
    },
    sfx: Object.fromEntries([['sv4_119_fall', { rv: .8, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 82], [1, 55]], a: .3, d: .8, v: .08, filt: ['lowpass', 600] }); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 2000], [1, 200]], a: .2, d: .8, v: .25 }); } }],
      ['sv4_119_stars', { rv: .8, f(A, t) { for (let i = 0; i < 8; i++) A.tone(t + i * .04, { w: 'sine', fc: [[0, 1568 + i * 140], [.2, 1568 + i * 140]], a: .003, d: .2, v: .02 }); } }],
      ['sv4_119_burst', { rv: .9, f(A, t) { A.tone(t, { fc: [[0, 110], [.6, 30]], a: .002, d: .6, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .6, v: .9 }); A.metal(t, 660, [1, 2.76, 5.4], [.4, .25, .12], [1.2, .8, .5], .1); A.crk(t + .02, .4, [300, 30], .3, 3000); } }]]
      .concat([1175, 1319, 1568, 1760].map((hz, i) => ['sv4_119_star' + i, { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 3600], [.06, 1600]], a: .002, d: .06, v: .3 }); A.tone(t, { w: 'sine', fc: [[0, hz], [.25, hz]], a: .003, d: .25, v: .05 }); } }]))),
  },
});
