// SKILLS V4, batch 10: wizard support jobs 4-5. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-176 SKL-177 SKL-178 SKL-179 SKL-180 SKL-181 SKL-182 SKL-183 SKL-184 SKL-185 SKL-186 SKL-187 SKL-188 SKL-189 SKL-190 SKL-191
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11 (the master's Hebrew line is each skill's brief; "every skill its own animation, speaking the game's language,
// impressive and exact; mind the optimisation"). The top of the healer's calling (Asclepius' path), grander than its jobs 2-3
// (b09: nectar and petals, the Delphi prophecy): bigger single pieces, staged build-ups, within the draw budget.
//   job 4 Aegis Bearer        Athena: the silver-blue aegis with the owl on its face, the owl itself, olive, cool silver light
//                             177 Sanctified Strike, 182 Owl's Verdict, 176 Aegis of Wisdom, 179 Judgment Bell, 181 Wisdom Crown,
//                             178 Healing Constellation, 180 Blessed Geometry, 183 Athena's Sanctuary (ultimate IV, telegraphed)
//   job 5 Light of Immortality the dawn star, ambrosia and the halo: white-gold, warm gold, a dawn rose
//                             184 Dawnstar Lance, 185 Solar Covenant, 187 Halo of Ages, 188 Judgment of Dawn, 190 Starborn
//                             Benediction, 186 Ambrosia Rain, 189 Sanctify All, 191 Ambrosia Ascendant (ultimate V, telegraphed)
// The near-duplicates (skills-v4-review.md 4) inside this batch, made different in behaviour AND look:
//   shields   Aegis of Wisdom   ONE strong shell on the whole party at once (15%, 10 s) and guard: a wall of six upright aegis
//                               shields planted round her, owl faces out, then sinking into the ground
//             Solar Covenant    a RENEWING shell: every 3 s for 12 s the party's shell is topped up (8% a pulse, up to 16%): a great
//                               sun disc with twelve rays lies on the ground round her, turning, and a ring of gold rises from its rim
//                               at each pulse
//             Halo of Ages      HERSELF only: the biggest shell (25%, 12 s) and a ward against death (the blow that would fell her
//                               leaves her at 1 HP): a halo over her head and two gold rings wheeling round her body like an
//                               armillary; they go out the moment the shell is spent
//   crowns    Wisdom Crown      a silver diadem with an owl's-eye gem and olive sprigs comes down from high above onto her head
//                               (power and guard for the party); Solar Covenant is no crown at all (a disc on the ground)
//   heals     Healing Constellation  follows PEOPLE: five stars are hung in the sky above her and threaded together, then each
//                               flies down to an ally and circles them while it heals (10% at once, 15% over 5 s, wherever they go)
//             Ambrosia Rain     a PLACE: a golden cloud over a spot rains golden drops for 6 s; whoever stands under it heals
//                               2.5% every half second (the first drop also washes a debuff off)
//   Sanctify All (BUFF, decisions.js): the group cleanse: a ring of white light rises from the ground through everyone near her,
//                               every debuff off and none can take hold for 3 s
// v4look B (Roy 17.11, "keep the line of the skills before v4"): every voxel mask below has a smooth twin (b07.js pv: stepped
// tones, pxify's dithered fade), drawn by the same calls at the same size; the ultimates' moment adds a ray starburst (b07.js burst).
// Pose: each skill its own variant of its pose (e.pv 50-65: posevar.js, the registry sets POSE_VAR).
// Performance (Roy 14.11): every look is a kit piece owned by the cast; the voxel models come from the shared pool (../vfx.js:
// no material or geometry made per cast after the first casts; generated masks are made once at load); a big look is one big
// model with large voxels (few vertices, one draw), the many small ones (spears, drops, stars) are pooled copies of one mask,
// which fxrun.js draws together; nothing allocates in the per-frame updates (scratch scalars and the pieces' own positions).
// Local helpers that could move to the shared kit: ray (a straight thread of light between two moving points), beam (a straight
// column of light facing the camera), rainOf (a pooled rain of one mask over a disc, no allocation).
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { setOpacity, SMOOTH } from '../../skillkit.js';
import { audio } from '../../audio.js';
import { shield } from '../prims.js';
import { vox as vox0, bill, burn, glowBeam, groundLight, palColor, glowDot } from '../vfx.js';
import { disc, voxZ, lasting, pv as spv, burst, glowPack, sparks as gsparks, halo } from './b07.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const ease = (k) => 1 - (1 - k) * (1 - k);
const camYaw = (cam, x, z) => (cam ? Math.atan2(cam.position.x - x, cam.position.z - z) : 0);
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const V = new THREE.Vector3(); // (a scratch point for g.fx.spawn: no allocation in a frame)
const sparks = gsparks; // (b07.js: soft glow sparks while SMOOTH is on)
const allies = (g, o) => (g.mageAllies ? g.mageAllies.list(o) : []);
const yOf = (h, p) => (h.pos.y ?? p.pos.y);

// ------------------------------------------------------------------------------------------------ masks
// the aegis, face on: a silver rim, a navy band, a blue field and Athena's owl on it (amber eyes, a gold beak)
const AEGIS = disc(17, (r, a, dx, dy) => {
  if (r > 8.3) return '.';
  if (r > 7.3) return 'S';
  if (r > 6.4) return 'N';
  for (const ex of [-2.4, 2.4]) { const d = Math.hypot(dx - ex, dy + .8); if (d < .7) return 'K'; if (d < 1.5) return 'A'; if (d < 2.2) return 'W'; }
  if (Math.abs(dx) < .8 && dy > .6 && dy < 2.6) return 'Y';
  if (dy > 2.6 && dy < 4.6 && Math.abs(dx) < 4.2 - (dy - 2.6) * 1.4) return 'W';
  return r > 5.6 ? 'b' : 'B';
});
const AEGIS_PAL = { S: '#eef4ff', N: '#24345a', B: '#5a86c8', b: '#46699e', W: '#dfe8f6', A: '#ffc84a', K: '#1a1420', Y: '#ffd24a' };
// Athena's owl, wings spread, face on (a heraldic owl of light)
const OWL = [
  '.......S.....S.......',
  '.......SW...WS.......',
  'B......WWWWWWW......B',
  'BS....WAAWWWAAW....SB',
  'BSS...WAKWWWKAW...SSB',
  'BSSS..WWWWYWWWW..SSSB',
  '.BSSS.WWWWYWWWW.SSSB.',
  '.BBSSSSWWWWWWWSSSSBB.',
  '..BBSSSSWWWWWSSSSBB..',
  '...BBSSSSWWWSSSSBB...',
  '.....BBSSWWWSSBB.....',
  '.......BSWWWSB.......',
  '........S.Y.S........',
  '.......Y.....Y.......',
];
const OWL_PAL = { S: '#dfe8f6', W: '#ffffff', B: '#7aa0d8', A: '#ffc84a', K: '#1a1420', Y: '#ffd24a' };
// Judgment Bell: a temple bell of silver, a blue band, a gold clapper
const BELL = [
  '......KK......',
  '.....K..K.....',
  '.....KSSK.....',
  '....SSWSSS....',
  '...SWWSSSSS...',
  '...SWSSSSSS...',
  '...SWSSSSSS...',
  '...SWSSSSSS...',
  '..SWSSSSSSSS..',
  '..SWSBBBBSSS..',
  '.SWSSSSSSSSSS.',
  'SWWSSSSSSSSSDS',
  'DDDDDDDDDDDDDD',
  '......YY......',
];
const BELL_PAL = { S: '#c8d4e4', W: '#ffffff', D: '#6a7a9a', K: '#4a5a7a', B: '#5a86c8', Y: '#ffd24a' };
// Blessed Geometry's triangle of light (an outline, apex up), a bright rim round a soft glow
const TRI = (() => {
  const W = 19, Hh = 17, rows = [];
  for (let y = 0; y < Hh; y++) {
    let s = ''; const half = (y + .5) / Hh * (W / 2);
    for (let x = 0; x < W; x++) { const dx = Math.abs(x + .5 - W / 2), edge = half - dx; s += dx > half ? '.' : (edge < 1.3 || y > Hh - 2.5) ? 'W' : edge < 2.3 || y > Hh - 3.5 ? 'G' : '.'; }
    rows.push(s);
  }
  return rows;
})();
const TRI_SILVER = { W: '#ffffff', G: '#9ac8ff', D: '#2a6aff' };
const TRI_GOLD = { W: '#fffbe8', G: '#ffd24a', D: '#e07800' };
// Wisdom Crown: a silver diadem, the owl's-eye gem at its front, olive sprigs at its sides, a navy-and-blue band
const DIADEM = [
  '........WWW........',
  '..O....SWAWS....O..',
  '.OOO..SSWWWSS..OOO.',
  'OOoOOSSSSSSSSSOOoOO',
  'SSSSSSSSSSSSSSSSSSS',
  'NBNBNBNBNBNBNBNBNBN',
];
const DIADEM_PAL = { W: '#ffffff', A: '#ffc84a', S: '#dfe8f6', O: '#8a9a3a', o: '#566a22', N: '#24345a', B: '#5a86c8' };
// a small star (the constellation's)
const STARLET = ['..W..', '.CWC.', 'WWWWW', '.CWC.', '..W..'];
const STARLET_PAL = { W: '#ffffff', C: '#9ac8ff' };
// a straight thread of light (stretched between two points)
const RAYM = ['LLLLLLLLLLLLLLLLLLLLLLLL'];
const RAY_SILVER = { L: '#cfe4ff' };
const RAY_GOLD = { L: '#ffe08a' };
// Athena's spear of light, point down
const LSPEAR = ['.B.', '.S.', '.S.', '.S.', '.S.', '.S.', '.S.', '.S.', '.S.', '.S.', '.S.', 'YSY', '.S.', 'SWS', 'SWS', 'WWW', '.W.', '.W.'];
const LSPEAR_PAL = { B: '#5a86c8', S: '#dfe8f6', W: '#ffffff', Y: '#ffd24a' };
// the dawn star: four long rays and four short, a white heart, cream, gold, an amber edge
const STAR8 = disc(19, (r, a, dx, dy) => {
  const ax = Math.min(Math.abs(dx), Math.abs(dy)), dg = Math.min(Math.abs(dx - dy), Math.abs(dx + dy)) / Math.SQRT2;
  const on = r < 2.6 || (r < 9.3 && ax < (1 - r / 9.5) * 2.6 + .3) || (r < 6.6 && dg < (1 - r / 7) * 2 + .3);
  if (!on) return '.';
  return r < 1.6 ? 'W' : r < 3.4 ? 'C' : r < 6.4 ? 'Y' : 'O';
});
const STAR_PAL = { W: '#ffffff', C: '#fff2c0', Y: '#ffd24a', O: '#ffa040' };
// Dawnstar Lance: a long lance of white-gold light, nose to +x, a rose tail, a gold guard
const LANCE = [
  '..R......................Y...C.....',
  'RRYYCCCCCCCCCCCCCCCCCCCCCYYYWWCC...',
  'RYWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'RRYYCCCCCCCCCCCCCCCCCCCCCYYYWWCC...',
  '..R......................Y...C.....',
];
const LANCE_PAL = { R: '#ff9a8a', Y: '#ffd24a', C: '#fff2c0', W: '#ffffff' };
// a straight column of light (Judgment of Dawn, the goblet's pour, Sanctify All's touch), top to bottom
const BEAM = (() => {
  const rows = [];
  for (let y = 0; y < 26; y++) rows.push(y % 5 === 2 ? 'Y.CWC.Y' : y % 3 === 0 ? '.YCWCY.' : '..CWC..');
  return rows;
})();
const BEAM_DAWN = { W: '#ffffff', C: '#fff2c0', Y: '#ffc88a' };
const BEAM_GOLD = { W: '#fffbe8', C: '#ffe08a', Y: '#ffb43a' };
// Solar Covenant's sun disc, from above: twelve rays round a gold band, a thin inner ring, open in the middle (the party shows)
const SUNDISC = disc(31, (r, a) => {
  const ray = ((a / TAU * 12 + .5) % 1 + 1) % 1, w = Math.abs(ray - .5) * 2; // (0 at a ray's middle, 1 between rays; a ray on each axis)
  if (r > 10.6 && r < 15.2 && w < (1 - (r - 10.6) / 4.8) * .75) return r < 12.4 ? 'Y' : 'O';
  if (r > 9.2 && r <= 10.6) return 'W';
  if (r > 8.2 && r <= 9.2) return 'Y';
  if (r > 5.6 && r < 6.5 && ((a / TAU * 24) % 1 + 1) % 1 < .6) return 'C';
  return '.';
});
const SUN_PAL = { W: '#fffbe8', Y: '#ffd24a', O: '#ffa040', C: '#fff2c0' };
// a halo / ring of gold, from above: lit on its near half
const HALO = disc(21, (r, a, dx, dy) => (r > 10.2 || r < 8.5 ? '.' : r > 9.6 ? 'O' : dy < 0 ? 'W' : 'Y'));
const HALO_PAL = { W: '#fffbe8', Y: '#ffd24a', O: '#c8902a' };
const HALO_WHITE = { W: '#ffffff', Y: '#fff6e0', O: '#ffe08a' };
// Ambrosia Rain's golden cloud, from above: soft lumps, a lit rim
const GCLOUD = disc(21, (r, a) => {
  const R = 9.4 + Math.sin(a * 5) * .9 + Math.sin(a * 9 + 1) * .5;
  if (r > R) return '.';
  return r > R - 1.2 ? 'W' : r > R - 3.2 ? 'C' : 'Y';
});
const GCLOUD_PAL = { W: '#fffbe8', C: '#ffe8a8', Y: '#f0c860' };
// a drop of ambrosia
const DROP = ['.C.', 'CWC', 'YWY', 'YYO', '.O.'];
const DROP_PAL = { C: '#fff2c0', W: '#ffffff', Y: '#ffd24a', O: '#e0a030' };
// the goblet of the gods (a kylix: a wide bowl, two handles, a stem, a foot), side view, ambrosia at its brim
const GOBLET = [
  'H.WWWWWWWWWWWWWWWWW.H',
  'HGYCCCCCCCCCCCCCCCYGH',
  '.HGYYYYYYYYYYYYYYYGH.',
  '..GGYYYYYYYYYYYYYGG..',
  '....GGYYYYYYYYYGG....',
  '......GGGYYYGGG......',
  '.........GYG.........',
  '.........GYG.........',
  '........GGYGG........',
  '......GGGGGGGGG......',
];
const GOBLET_PAL = { H: '#ffb43a', G: '#c8902a', Y: '#ffd24a', C: '#fff2c0', W: '#ffffff' };

// ------------------------------------------------------------------------------------------------ the props, smooth (v4look B)
// Roy 17.11 ("keep the line of the skills from before v4"): each voxel mask above has a smooth twin (b07.js vgeo builders, unit size
// -1 to 1 along the mask's longer side, the same centre and facing), in stepped tones with pxify's dithered fade; vox() below is
// the old call's drop-in (same size by o.px), so every piece keeps its placement, timing and animation and only its look changes.
const AEGIS_V = (P) => (B) => { // the aegis: a silver rim, a navy band, a blue field, Athena's owl face on it
  B.disc(0, 0, 1, [P.S, P.N, P.b, P.B, P.B], 40);
  for (const s of [-1, 1]) { B.disc(s * .29, .1, .26, [P.W, P.A, P.A], 16); B.disc(s * .29, .1, .09, [P.K], 10); B.disc(s * .26, .14, .035, ['#ffffff'], 6); }
  B.poly([[-.09, -.08], [.09, -.08], [0, -.3]], P.Y); B.poly([[-.5, -.34], [.5, -.34], [.18, -.56], [-.18, -.56]], P.W);
};
const OWL_V = (P) => (B) => { // a heraldic owl of light, wings spread
  for (const s of [-1, 1]) { B.poly([[.12 * s, .42], [1 * s, .62], [.95 * s, .2], [.6 * s, -.25], [.15 * s, -.5]], P.B); B.poly([[.15 * s, .35], [.82 * s, .48], [.72 * s, .12], [.45 * s, -.22], [.15 * s, -.4]], P.S);
    for (let i = 0; i < 3; i++) B.ray(.45 * s + i * .14 * s, .1 - i * .12, -PI / 2 + s * .5, 0, .3, .1, P.S, P.B); }
  B.disc(0, 0, .42, [P.S, P.W, P.W], 20, 1.25); for (const s of [-1, 1]) { B.disc(s * .16, .22, .12, [P.A, P.A], 12); B.disc(s * .16, .22, .05, [P.K], 8); B.tri(s * .1, .58, P.S, s * .2, .78, P.W, s * .28, .5, P.S); }
  B.poly([[-.05, .12], [.05, .12], [0, -.02]], P.Y); B.seg(-.1, -.62, -.16, -.82, .05, .04, P.Y); B.seg(.1, -.62, .16, -.82, .05, .04, P.Y);
};
const BELL_V = (P) => (B) => { // a silver temple bell, a blue band, a gold clapper
  const S = 1 / 7; B.ring(0, 6 * S, .7 * S, 1.2 * S, P.K, P.K, 0, TAU, 14);
  B.poly([[-1.6 * S, 4.6 * S], [1.6 * S, 4.6 * S], [2.8 * S, 2 * S], [3.6 * S, -2 * S], [6.4 * S, -4.6 * S], [-6.4 * S, -4.6 * S], [-3.6 * S, -2 * S], [-2.8 * S, 2 * S]], P.S);
  B.poly([[-1 * S, 4 * S], [-.2 * S, 4 * S], [-2.2 * S, -2 * S], [-4.8 * S, -4.3 * S], [-3.2 * S, -1.8 * S]], P.W);
  B.seg(-3.2 * S, -1.6 * S, 3.2 * S, -1.6 * S, .8 * S, .8 * S, P.B); B.seg(-6.6 * S, -4.9 * S, 6.6 * S, -4.9 * S, .9 * S, .9 * S, P.D); B.disc(0, -6 * S, .8 * S, [P.Y], 10);
};
// a bar of light: white-hot along its middle line, fading across its width to the colour at its edges (no hard flat band)
const lightBar = (B, x0, y0, x1, y1, w, hc, he) => { const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * w / 2, ny = (x1 - x0) / L * w / 2;
  for (const s of [-1, 1]) { B.tri(x0, y0, hc, x0 + nx * s, y0 + ny * s, he, x1 + nx * s, y1 + ny * s, he); B.tri(x0, y0, hc, x1 + nx * s, y1 + ny * s, he, x1, y1, hc); } };
const TRI_V = (P) => (B) => { const t = [[0, .94], [-1, -.94], [1, -.94]]; // (Phase C: its sides bars of light, round glowing corners)
  for (let i = 0; i < 3; i++) { const [x0, y0] = t[i], [x1, y1] = t[(i + 1) % 3]; lightBar(B, x0, y0, x1, y1, .36, P.G, P.D || P.G); lightBar(B, x0, y0, x1, y1, .1, P.W, P.G); }
  for (const [x, y] of t) B.disc(x, y, .2, [P.D || P.G, P.G, P.W], 16); };
const DIADEM_V = (P) => (B) => { // a silver diadem: the owl's-eye gem, olive sprigs, a navy-and-blue band
  B.quad(-1, -.62, 1, -.62, 1, -.38, -1, -.38, P.N, P.B); B.poly([[-1, -.38], [1, -.38], [.6, -.08], [.2, .3], [0, .5], [-.2, .3], [-.6, -.08]], P.S);
  B.poly([[-.5, -.3], [.5, -.3], [.15, .2], [0, .36], [-.15, .2]], P.W); B.disc(0, .12, .12, [P.A, P.A, '#ffffff'], 12); B.disc(0, .5, .07, [P.W], 8);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (.72 + i * .1), y = -.28 + i * .12; B.disc(x, y, .1, [P.o, P.O], 8, .6); }
};
const STARLET_V = (P) => (B) => { B.star(0, 0, 4, 1, .25, P.C, P.W); B.disc(0, 0, .22, [P.W], 10); };
const RAYM_V = (P) => (B) => B.both(() => { B.seg(-1, 0, 1, 0, .1, .1, P.L); B.seg(-1, 0, 1, 0, .04, .04, '#ffffff'); });
const LSPEAR_V = (P) => (B) => CROSS(B, () => { // Athena's spear of light, point down
  B.seg(0, 1, 0, -.4, .1, .1, P.S); B.disc(0, .96, .07, [P.B], 8); B.seg(-.18, -.22, .18, -.22, .07, .07, P.Y);
  B.poly([[0, -1], [-.17, -.45], [0, -.38], [.17, -.45]], P.S); B.poly([[0, -.96], [-.08, -.5], [.08, -.5]], P.W);
});
const STAR8_V = (P) => (B) => { B.star(0, 0, 4, 1, .2, P.Y, P.O); B.star(0, 0, 4, .7, .16, P.Y, P.O, PI / 4); B.disc(0, 0, .34, [P.Y, P.C, P.C, P.W], 18); };
const LANCE_V = (P) => (B) => B.both(() => { // a lance of white-gold light, nose to +x, a rose tail, a gold guard
  B.seg(-1, 0, .6, 0, .2, .2, P.C); B.seg(-.95, 0, 1, 0, .08, .05, P.W, '#ffffff'); B.poly([[1, 0], [.6, .14], [.6, -.14]], P.C);
  B.seg(.42, -.28, .42, .28, .07, .07, P.Y); B.poly([[-1, 0], [-1.06, .28], [-.82, .08]], P.R); B.poly([[-1, 0], [-.82, -.08], [-1.06, -.28]], P.R);
});
const BEAM_V = (P) => (B) => { B.quad(-.27, -1, .27, -1, .27, 1, -.27, 1, P.Y); B.quad(-.17, -1, .17, -1, .17, 1, -.17, 1, P.C); B.quad(-.06, -1, .06, -1, .06, 1, -.06, 1, P.W); };
const SUNDISC_V = (P) => (B) => { // twelve rays round a gold band, an inner ring of marks, open in the middle
  for (let i = 0; i < 12; i++) B.ray(0, 0, i / 12 * TAU, .66, .98, .26, P.Y, P.O);
  B.ring(0, 0, .58, .68, P.W, P.W, 0, TAU, 48); B.ring(0, 0, .52, .58, P.Y, P.Y, 0, TAU, 48);
  for (let i = 0; i < 24; i++) B.ring(0, 0, .36, .42, P.C, P.C, i / 24 * TAU, (i + .6) / 24 * TAU, 2);
};
const HALO_V = (P) => (B) => { B.ring(0, 0, .81, .93, P.Y, P.W, 0, PI, 30); B.ring(0, 0, .81, .93, P.Y, P.Y, PI, TAU, 30); B.ring(0, 0, .93, 1, P.O, P.O, 0, TAU, 48); };
const GCLOUD_V = (P) => (B) => { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; B.disc(Math.cos(a) * .66, Math.sin(a) * .66, .32, [P.W, P.C, P.Y], 14); } B.disc(0, 0, .74, [P.C, P.Y, P.Y], 28); };
const DROP_V = (P) => (B) => B.both(() => { B.disc(0, -.3, .55, [P.O, P.Y, P.W], 14); B.poly([[-.5, -.15], [0, 1], [.5, -.15]], P.C); });
const GOBLET_V = (P) => (B) => { // a kylix: a wide bowl, two handles, a stem, a foot, ambrosia at its brim
  const S = 1 / 10.5, Y = (y) => (5 - y) * S;
  // (Phase C: no flat trapezoids: a round bowl of light, its deep gold rim warming to a white-gold heart, a glowing brim, round foot)
  for (const s of [-1, 1]) B.ring(s * 9.2 * S, Y(1.2), .8 * S, 1.8 * S, P.Y, P.G, 0, TAU, 16);
  const cy = Y(.6), sy = 4.6 / 9.6, T = [P.G, P.H, P.Y, P.C, P.W];
  for (let j = 0; j < 4; j++) B.ring(0, cy, 0, 9.6 * S * (1 - j * .2), T[j + 1], T[j], PI, TAU, 28, null, sy);
  lightBar(B, -9.4 * S, cy, 9.4 * S, cy, 1.6 * S, P.W, P.Y); for (const s of [-1, 1]) B.disc(s * 9.4 * S, cy, .8 * S, [P.Y, P.W], 10);
  lightBar(B, 0, Y(4.6), 0, Y(8.6), 1.8 * S, P.Y, P.G);
  B.ring(0, Y(9.5), 0, 4.6 * S, P.Y, P.G, 0, PI, 20, null, .32);
};
const CROSS = (B, f) => { for (const p of ['xy', 'yz']) { B.plane(p); f(); } B.plane('xy'); };
const TWIN = new Map([[AEGIS, AEGIS_V], [OWL, OWL_V], [BELL, BELL_V], [TRI, TRI_V], [DIADEM, DIADEM_V], [STARLET, STARLET_V], [RAYM, RAYM_V], [LSPEAR, LSPEAR_V], [STAR8, STAR8_V],
  [LANCE, LANCE_V], [BEAM, BEAM_V], [SUNDISC, SUNDISC_V], [HALO, HALO_V], [GCLOUD, GCLOUD_V], [DROP, DROP_V], [GOBLET, GOBLET_V]]);
const _pk = new WeakMap();
const vox = (key, rows, pal, o = {}) => {
  const T = TWIN.get(rows); if (!T) return vox0(key, rows, pal, o);
  let pk = _pk.get(pal); if (!pk) _pk.set(pal, (pk = Object.values(pal).join('')));
  return spv('b10' + key + pk, T(pal), { r: Math.max(rows[0].length, rows.length) * (o.px ?? .12) / 2, z: o.z });
};

// ------------------------------------------------------------------------------------------------ local helpers
// a straight thread of light from A() to B() (both read each frame: pass the pieces' own positions, no allocation); o.draw: it
// is drawn from A to B over that time
function ray(c, getA, getB, o = {}) {
  const px = o.px ?? .05, life = o.life ?? 1, n = RAYM[0].length;
  const m = vox('ray' + (o.pk || 's') + px, RAYM, o.pal || RAY_SILVER, { px, depth: 1, outline: false }); m.rotation.order = 'YZX';
  return c.kit.add(m, life, (e, k) => {
    const A = getA(), B = getB(); if (!A || !B) return false;
    const q = o.draw ? Math.min(1, e.t / o.draw) : 1, dx = (B.x - A.x) * q, dy = (B.y - A.y) * q, dz = (B.z - A.z) * q, h = Math.hypot(dx, dz), d = Math.max(.02, Math.hypot(h, dy));
    m.position.set(A.x + dx / 2, A.y + dy / 2, A.z + dz / 2); m.rotation.set(-.5, Math.atan2(dx, dz) - PI / 2, Math.atan2(dy, h)); m.scale.set(d / (n * px), o.w ?? 1, 1);
    setOpacity(m, (k > .75 ? (1 - k) / .25 : 1) * (o.op ?? 1));
  });
}
// a straight column of light standing at P, hgt tall, facing the camera; o.drop: it comes down from its top over that time
function beam(c, P, hgt, o = {}) {
  const px = o.px ?? .14, rows = BEAM, w = o.w ?? 1, life = o.life ?? .3, y0 = P.y, sy = hgt / (rows.length * px);
  if (SMOOTH.on) { const col = palColor(o.pal || BEAM_DAWN, '#ffd24a'); // (Phase C: a soft beam of light down from the sky, its foot lit)
    groundLight(c, P, { color: col, r: 1.6 * w, life: life * 1.4, e: .45 }); return glowBeam(c, { x: P.x, y: y0 + hgt, z: P.z }, { x: P.x, y: y0, z: P.z }, { color: col, w: px * 3 * w * 1.6, life: life * 1.2, reach: o.drop ?? .06, sparks: true }); }
  const m = vox('beam' + (o.pk || 'd') + px, rows, o.pal || BEAM_DAWN, { px, depth: 1, outline: false });
  m.position.set(P.x, y0 + hgt / 2, P.z); m.scale.set(w, sy, 1);
  return c.kit.add(m, life, (e, k, dt, cam) => {
    m.rotation.y = camYaw(cam, m.position.x, m.position.z);
    const q = o.drop ? Math.min(1, e.t / o.drop) : 1; m.scale.y = sy * q; m.position.y = y0 + hgt - hgt * q / 2;
    m.scale.x = w * (k < .5 ? 1 : 1 - (k - .5) * 1.2); setOpacity(m, k < .55 ? 1 : (1 - k) / .45);
  });
}
// a rain of n pooled copies of one mask falling over a disc (centre P, radius r) from height top for dur s: each copy falls,
// lands and starts again at a fresh spot (a hash of its number and its round: no allocation)
function rainOf(c, P, o) {
  const n = o.n ?? 12, r = o.r ?? 3, top = o.top ?? 4, speed = o.speed ?? 7, gy = c.kit.raw.ground(P.x, P.z, P.y), per = top / speed, out = [];
  for (let j = 0; j < n; j++) {
    const m = vox(o.key, o.rows, o.pal, { px: o.px ?? .09, depth: 2, outline: false });
    out.push(c.kit.add(m, o.dur, (e, k, dt, cam) => {
      const u = e.t / per + j / n, round = Math.floor(u), q = u - round, h = hash(j + 1, round + (o.seed || 0)), a = h * TAU, d = Math.sqrt(hash(round + 3, j + 7)) * r;
      if (e.t < j / n * per * .9) { m.visible = false; return; } m.visible = true;
      m.position.set(P.x + Math.sin(a) * d, gy + top * (1 - q), P.z + Math.cos(a) * d); m.rotation.y = camYaw(cam, m.position.x, m.position.z);
      setOpacity(m, k > .9 ? (1 - k) / .1 : 1);
    }));
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the skills
export default glowPack({
  // ================================================================================== job 4: Aegis Bearer (Athena)
  // ---- Sanctified Strike (STRIKE): Athena's aegis appears high over one foe, face up, turning, and comes down on it like a
  // seal: a burst of holy silver light where it lands
  'SKL-177': {
    e: { tgt: 'mark', range: 10, cap: 1, los: true, anim: 'thunder', pv: 51, dur: .75, el: 'light', tags: ['magic', 'holy', 'single'],
      hits: [{ at: .46, beu: 3.2, heavy: true }], cost: 40,
      desc: L('האגיס של אתנה מופיע גבוה מעל אויב אחד, עד 10 מטרים, ונוחת עליו כמו חותם: פיצוץ של אור קדוש כסוף.', 'Athena\'s aegis appears high over one foe, up to 10 m away, and comes down on it like a seal: a burst of silver holy light.', 'La égida de Atenea aparece muy alto sobre un enemigo, a hasta 10 m, y cae sobre él como un sello: un estallido de luz sagrada plateada.') },
    run(c) {
      const g = c.g;
      play('sv4_177_call', .85);
      c.at(.06, null, () => {
        const T = c.markTgt, A0 = T ? null : c.aimPoint(10), m = vox('aegis.16', AEGIS, AEGIS_PAL, { px: .16, depth: 2, outline: false });
        c.kit.add(m, .62, (e, k) => {
          const x = T ? T.pos.x : A0.x, z = T ? T.pos.z : A0.z, y = T ? T.pos.y : A0.y, t = e.t;
          const drop = t < .3 ? 0 : Math.min(1, (t - .3) / .1), h = 4.6 - 4.3 * drop * drop;
          m.position.set(x, y + h + (t < .3 ? Math.sin(t * 9) * .08 : 0), z); m.rotation.set(-PI / 2, t * (t < .3 ? 6 : 2), 0);
          const s = t < .18 ? .3 + ease(t / .18) * .7 : 1; m.scale.set(s, s, s); setOpacity(m, t < .08 ? t / .08 : k > .78 ? (1 - k) / .22 : 1);
        });
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0], P = f ? f.pos : ctr;
          c.kit.shock(P, { color: '#cfe4ff', r0: .4, r1: 2.8, life: .4 });
          c.kit.flash({ x: P.x, y: P.y + 1, z: P.z }, { color: '#dfe8ff', r: 2, life: .22 });
          sparks(g, { x: P.x, y: P.y + .6, z: P.z }, 10, { colors: ['#ffffff', '#cfe4ff', '#ffd24a'], speed: 3.2, gravity: 4, life: .55, size: .09 });
          if (f) { g.hitstop?.(.05); g.shake?.(.18); }
          play('sv4_177_seal', 1);
        },
      });
    },
    sfx: {
      sv4_177_call: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 660], [.35, 990]], a: .05, d: .35, v: .05 }); A.nz(t, { type: 'highpass', fc: [[0, 3000], [.4, 6000]], a: .1, d: .3, v: .06 }); } },
      sv4_177_seal: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 160], [.3, 55]], a: .002, d: .3, v: .7 }); A.metal(t, 520, [1, 2.1, 3.3, 4.6], [.5, .3, .2, .1], [.9, .6, .4, .3], .12); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 4000], [.3, 700]], a: .002, d: .3, v: .5 }); } },
    },
  },

  // ---- Owl's Verdict (STRIKE): Athena's owl of light swoops from behind her onto one foe and strikes it with its talons; it
  // leaves the foe marked by its gaze (5 s), and on a foe that is already marked it strikes twice
  'SKL-182': {
    e: { tgt: 'mark', range: 11, cap: 1, los: true, anim: 'gaze', pv: 56, dur: .85, el: 'light', tags: ['magic', 'holy', 'single', 'mark', 'summon-look'],
      hits: [{ at: .55, beu: 2.6 }], cc: [{ k: 'mark', dur: 5 }], cost: 38,
      desc: L('ינשוף של אור צולל מאחוריך אל אויב אחד, עד 11 מטרים, ומכה בטפריו. המבט שלו מסמן את האויב ל-5 שניות, ואויב שכבר מסומן נפגע פעמיים.', 'An owl of light swoops from behind you onto one foe, up to 11 m away, and strikes with its talons. Its gaze marks the foe for 5 s, and a foe already marked is struck twice.', 'Un búho de luz se lanza desde detrás de ti sobre un enemigo, a hasta 11 m, y lo golpea con sus garras. Su mirada lo marca 5 s, y un enemigo ya marcado recibe dos golpes.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core; let twice = false;
      play('sv4_182_hoot', .8);
      c.at(.08, null, () => {
        const f = p.facing, s0 = at(p, f + PI - .5, 1.3, 2.7), T = c.markTgt, A0 = T ? null : c.aimPoint(11);
        const m = vox('owl.13', OWL, OWL_PAL, { px: .13, depth: 2, outline: false }); let gone = 0;
        c.kit.add(m, .8, (e, k, dt, cam) => {
          const t = e.t, tx = T ? T.pos.x : A0.x, tz = T ? T.pos.z : A0.z, ty = (T ? T.pos.y : A0.y) + 1.3;
          if (t < .47) { // the swoop: a high arc from behind her shoulder down onto the foe
            const q = t / .47, qq = q * q, mx = (s0.x + tx) / 2, mz = (s0.z + tz) / 2, my = Math.max(s0.y, ty) + 2.2;
            const x = (1 - q) * (1 - q) * s0.x + 2 * (1 - q) * q * mx + qq * tx, y = (1 - q) * (1 - q) * s0.y + 2 * (1 - q) * q * my + qq * ty, z = (1 - q) * (1 - q) * s0.z + 2 * (1 - q) * q * mz + qq * tz;
            m.position.set(x, y, z);
          } else { gone += dt; m.position.set(tx, ty + gone * 5, tz); } // (after the strike: up and away)
          bill(m, cam);
          const flap = t < .47 ? .75 + Math.abs(Math.sin(t * 16)) * .35 : 1.1, s = t < .1 ? .4 + t * 6 : 1; m.scale.set(s, s * flap, s);
          setOpacity(m, k > .7 ? (1 - k) / .3 : 1);
        });
        c.kit.trail(() => (c.t < .62 ? m.position : null), { color: '#cfe4ff', size: .3, life: .4, dur: .62, every: .03, jitter: .35 });
      });
      // the gaze already on it: a second strike of the talons
      c.at(.5, null, () => { const T = c.markTgt; twice = alive(T) && (T.marked || 0) > (g.time || 0); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = foes[0]; if (!f) { play('sv4_182_miss', .6); return; }
          c.kit.flash(topOf(f, .6), { color: '#cfe4ff', r: 1.5, life: .2 });
          sparks(g, topOf(f, .6), 8, { colors: ['#ffffff', '#cfe4ff', '#ffc84a'], speed: 2.6, gravity: 3, life: .45, size: .08 });
          play('sv4_182_talon', .9);
          if (twice) c.at(c.t + .14, null, () => { if (core.strike(c, f, 1.2, { from: p.pos })) { c.kit.flash(topOf(f, .45), { color: '#ffc84a', r: 1.2, life: .18 }); play('sv4_182_talon', .7); } });
        },
      });
    },
    sfx: {
      sv4_182_hoot: { rv: .5, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 420], [.12, 380]], a: .03, d: .14, v: .07 }); A.tone(t + .2, { w: 'sine', fc: [[0, 400], [.25, 330]], a: .04, d: .28, v: .07 }); A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 800], [.5, 2400]], a: .1, d: .4, v: .08 }); } },
      sv4_182_talon: { rv: .3, f(A, t) { A.crk(t, .1, 300, .3, 4200); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3200], [.12, 1400]], a: .002, d: .12, v: .35 }); A.tone(t, { fc: [[0, 220], [.12, 90]], a: .002, d: .12, v: .3 }); } },
      sv4_182_miss: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 2600], [.2, 1200]], d: .2, v: .12 }); } },
    },
  },

  // ---- Aegis of Wisdom (BUFF, group shield): a great aegis rises before her, then splits into six shields planted upright round
  // her, owl faces out: a shell worth 15% of health on her and her party within 10 m for 10 s, and she takes 12% less meanwhile
  'SKL-176': {
    e: { tgt: 'self', anim: 'aegis', pv: 50, dur: .8, el: 'light', tags: ['buff', 'shield', 'party', 'magic'], buff: { guard: .12, dur: 10, group: 'aegisw', rank: 1 }, cost: 44, cd: 32,
      desc: L('אגיס גדול עולה מולך ומתפצל לשישה מגינים סביבך: מגן בולע נזק של 15% מהבריאות, עליך ועל החברים בחבורה עד 10 מטרים, למשך 10 שניות. בזמן הזה הנזק שנספג קטן ב-12%.', 'A great aegis rises before you and splits into six shields round you: a shell absorbing damage worth 15% of health, on you and your party within 10 m, for 10 s. Meanwhile you take 12% less damage.', 'Una gran égida se alza ante ti y se divide en seis escudos a tu alrededor: un escudo que absorbe daño por el 15 % de la salud, en ti y en tu grupo a 10 m, durante 10 s. Mientras, recibes un 12 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_176_rise', .85);
      const big = vox('aegis.2', AEGIS, AEGIS_PAL, { px: .2, depth: 2, outline: false });
      c.kit.add(big, .5, (e, k) => { // the great aegis: up out of the ground before her, turning to face out
        const P = at(p, p.facing, 1.3, -1.2 + ease(Math.min(1, e.t / .3)) * 2.7); big.position.set(P.x, P.y, P.z); big.rotation.set(0, p.facing + (1 - Math.min(1, e.t / .3)) * 2.4, 0);
        const s = k > .8 ? 1 + (k - .8) * 2 : 1; big.scale.set(s, s, s); setOpacity(big, k > .8 ? (1 - k) / .2 : 1);
      });
      runStd(c, { buffAt: .4, buff(c) {
        shield(g, { pct: .15, time: 10, party: true, r: 10 });
        for (let i = 0; i < 6; i++) { // six shields fly out to a ring round her, upright, owl faces out, then sink
          const a = p.facing + i / 6 * TAU, m = vox('aegis.09', AEGIS, AEGIS_PAL, { px: .09, depth: 2, outline: false }), cx = p.pos.x, cz = p.pos.z, y0 = p.pos.y;
          c.kit.add(m, 1.5, (e, k) => {
            const q = ease(Math.min(1, e.t / .22)), r = .5 + q * 1.9, sink = e.t > 1.1 ? (e.t - 1.1) / .4 : 0;
            m.position.set(cx + Math.sin(a) * r, y0 + 2.3 - q * 1.5 - sink * 1.6, cz + Math.cos(a) * r); m.rotation.set(0, a, 0); setOpacity(m, 1 - sink);
          });
        }
        for (const h of allies(g, { r: 10, self: false })) c.kit.flash({ x: h.pos.x, y: yOf(h, p) + 1.2, z: h.pos.z }, { color: '#cfe4ff', r: 1.2, life: .3 });
        play('sv4_176_plant', .9); g.shake?.(.08);
      } });
    },
    sfx: {
      sv4_176_rise: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.35, 900]], a: .1, d: .25, v: .35 }); A.tone(t, { w: 'triangle', fc: [[0, 330], [.35, 660]], a: .05, d: .3, v: .05 }); } },
      sv4_176_plant: { rv: .55, f(A, t) { for (let i = 0; i < 6; i++) A.metal(t + i * .025, 700 + i * 40, [1, 2.4, 3.9], [.3, .2, .1], [.4, .3, .2], .05); A.tone(t, { fc: [[0, 130], [.2, 60]], a: .002, d: .22, v: .45 }); } },
    },
  },

  // ---- Judgment Bell (STRIKE, all round): a temple bell of silver appears over her and tolls twice: each toll sends a ring of
  // holy sound through every foe within 5 m (8 at most); the second toll makes them reel
  'SKL-179': {
    e: { tgt: 'around', radius: 5, cap: 8, los: true, anim: 'summon', pv: 53, dur: 1.25, el: 'light', tags: ['magic', 'holy', 'aoe', 'sound'],
      hits: [{ at: .45, beu: 1.5, n: 2, every: .45 }], cc: [{ k: 'stagger', dur: .45, every: 2, elite: .5, boss: 0 }], cost: 46,
      desc: L('פעמון מקדש מכסף מופיע מעליך ומצלצל פעמיים: כל צלצול שולח גל של קול קדוש דרך כל אויב עד 5 מטרים (עד 8), והצלצול השני מטלטל אותם.', 'A silver temple bell appears over you and tolls twice: each toll sends a wave of holy sound through every foe within 5 m (8 at most), and the second makes them reel.', 'Una campana de templo de plata aparece sobre ti y tañe dos veces: cada tañido envía una ola de sonido sagrado a cada enemigo a 5 m (8 como máximo), y el segundo los hace tambalear.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_179_appear', .8);
      const m = vox('bell.19', BELL, BELL_PAL, { px: .19, depth: 3, outline: false }), T1 = .45, T2 = .9;
      c.kit.add(m, 1.25, (e, k, dt, cam) => { // it swings back, strikes (a toll), swings back, strikes again
        const t = e.t, y = p.pos.y + 3.6 + (t < .2 ? (1 - ease(t / .2)) * 1.2 : 0);
        m.position.set(p.pos.x, y, p.pos.z); m.rotation.y = camYaw(cam, p.pos.x, p.pos.z);
        const sw = t < T1 ? Math.sin(t / T1 * PI) * .55 : t < T2 ? -Math.sin((t - T1) / (T2 - T1) * PI) * .6 : Math.sin((t - T2) * 9) * .15 * Math.max(0, 1 - (t - T2) * 2);
        m.rotation.x = -.75; m.rotation.z = sw; let hit = 0; // (leant back toward the camera, which looks down) for (const b of [T1, T2]) if (t >= b && t < b + .12) hit = 1 - (t - b) / .12;
        m.scale.set(1 + hit * .12, 1 - hit * .08, 1); setOpacity(m, t < .12 ? t / .12 : k > .85 ? (1 - k) / .15 : 1);
      });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          c.kit.wall(p.pos, { color: i ? '#ffd24a' : '#cfe4ff', r0: .8, r1: 5.4, h: .9, layers: 1, life: .45 });
          c.kit.shock(p.pos, { color: '#cfe4ff', r0: .5, r1: 5.2, life: .5 });
          g.shake?.(.06 + i * .08); play('sv4_179_toll', .8 + i * .2);
        },
      });
    },
    sfx: {
      sv4_179_appear: { rv: .4, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 2000], [.4, 6000]], a: .2, d: .2, v: .05 }); A.tone(t, { w: 'sine', f: 1320, a: .2, d: .2, v: .02 }); } },
      sv4_179_toll: { rv: .9, f(A, t) { A.metal(t, 262, [1, 2.0, 2.76, 5.4, 8.9], [.7, .45, .35, .18, .08], [2.4, 1.8, 1.2, .6, .3], .3); A.tone(t, { fc: [[0, 131], [1, 128]], a: .003, d: 1.4, v: .25 }); } },
    },
  },

  // ---- Wisdom Crown (BUFF, party): a silver diadem with the owl's eye at its front and olive at its sides comes down from high
  // above onto her head, and its light runs out to the party near her: spell power +15% and 8% less damage taken, 12 s
  'SKL-181': {
    e: { tgt: 'self', anim: 'rise', pv: 55, dur: .8, el: 'light', tags: ['buff', 'party', 'power', 'defense', 'magic'], buff: { power: .15, guard: .08, dur: 12, group: 'wcrown', rank: 1 }, cost: 48, cd: 34,
      desc: L('נזר כסוף עם עין הינשוף וענפי זית יורד מלמעלה אל הראש, והאור שלו עובר לחבורה הקרובה (עד 10 מטרים): עוצמת הכישופים עולה ב-15% והנזק שנספג קטן ב-8%, למשך 12 שניות.', 'A silver diadem with the owl\'s eye and olive sprigs comes down onto your head, and its light passes to your party near you (within 10 m): spell power +15% and 8% less damage taken, for 12 s.', 'Una diadema de plata con el ojo del búho y ramas de olivo desciende sobre tu cabeza, y su luz pasa a tu grupo cercano (a 10 m): poder de hechizos +15 % y un 8 % menos de daño recibido, durante 12 s.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_181_descend', .85);
      const m = vox('diadem.2', DIADEM, DIADEM_PAL, { px: .2, depth: 3, outline: false });
      c.kit.add(m, .9, (e, k, dt, cam) => { // high above her, large; it comes down, shrinking, onto her head and settles
        const q0 = Math.min(1, e.t / .5), q = q0 * q0, s = 1 - q * .65, y = p.pos.y + 5 - q * 2.9; // (slow from high up, quick onto her head)
        m.position.set(p.pos.x, y + (e.t > .5 ? Math.sin((e.t - .5) * 20) * .03 : 0), p.pos.z); bill(m, cam); // (always face on to the camera, which looks down)
        m.scale.set(s, s, s); setOpacity(m, e.t < .1 ? e.t / .1 : k > .8 ? (1 - k) / .2 : 1);
      });
      runStd(c, { buffAt: .52, buff(c) {
        const others = allies(g, { r: 10, self: false });
        g.mageAllies?.many(others, { k: 'buff', id: 'sv4_wcrown', power: .15, guard: .08, time: 12, color: '#cfe4ff', label: L('כתר החוכמה', 'Wisdom Crown') });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 2.1, z: p.pos.z }, { color: '#ffc84a', r: 1.3, life: .22 });
        c.kit.wall(p.pos, { color: '#cfe4ff', r0: .4, r1: 10, h: .25, layers: 1, life: .55 });
        for (const h of others) c.kit.flash({ x: h.pos.x, y: yOf(h, p) + 2, z: h.pos.z }, { color: '#cfe4ff', r: 1, life: .3 });
        play('sv4_181_crown', .9);
      } });
    },
    sfx: {
      sv4_181_descend: { rv: .5, f(A, t) { for (const [i, f] of [1568, 1319, 1175, 988].entries()) A.tone(t + i * .1, { w: 'triangle', f, a: .01, d: .3, v: .035 }); } },
      sv4_181_crown: { rv: .6, f(A, t) { A.metal(t, 880, [1, 2.7, 4.2], [.4, .25, .12], [1, .7, .4], .08); A.tone(t, { w: 'sine', f: 440, a: .02, d: .8, v: .06 }); A.tone(t, { w: 'sine', f: 660, a: .04, d: .8, v: .04 }); } },
    },
  },

  // ---- Healing Constellation (HEAL, party): five stars are hung in the sky above her one after another and threaded together;
  // then each flies down to an ally near her (12 m) and circles them: 10% of health at once and 15% more over 5 s, wherever
  // they go
  'SKL-178': {
    e: { tgt: 'self', anim: 'heal', pv: 52, dur: .95, el: 'light', tags: ['heal', 'party', 'magic'], heal: { party: true }, cost: 52, cd: 22,
      desc: L('חמישה כוכבים נתלים בשמיים מעליך ומשתזרים לקבוצת כוכבים, ואז כל אחד יורד אל חבר קרוב (עד 12 מטרים) ומקיף אותו: ריפוי של 10% מהבריאות מיד ועוד 15% במשך 5 שניות, לכל מקום שאליו הוא הולך.', 'Five stars are hung in the sky above you and threaded into a constellation, then each comes down to an ally near you (within 12 m) and circles them: 10% of health at once and 15% more over 5 s, wherever they go.', 'Cinco estrellas se cuelgan en el cielo sobre ti y se enhebran en una constelación; luego cada una baja a un aliado cercano (a 12 m) y lo rodea: un 10 % de la salud al instante y un 15 % más en 5 s, vaya donde vaya.') },
    run(c) {
      const g = c.g, p = c.p, N = 5, stars = [], whom = [], slot = [], tot = [], ARR = .78;
      play('sv4_178_hang', .85);
      runStd(c, {});
      for (let i = 0; i < N; i++) {
        const a = p.facing + i / N * TAU, m = vox('starlet.17', STARLET, STARLET_PAL, { px: .17, depth: 2, outline: false }); stars.push(m);
        const sx = Math.sin(a) * 1.7, sz = Math.cos(a) * 1.7, born = .05 + i * .07; let fx = 0, fy = 0, fz = 0;
        lasting(c, c.kit.add(m, 5.8, (e, k, dt, cam) => {
          const t = e.t;
          if (t < born) { m.visible = false; return; } m.visible = true;
          const hx = p.pos.x + sx, hy = p.pos.y + 3.3 + Math.sin(t * 3 + i) * .08, hz = p.pos.z + sz; // (its place in the sky over her)
          if (t < .5) { const q = ease(Math.min(1, (t - born) / .16)); m.position.set(p.pos.x + sx * q, p.pos.y + 1.6 + (hy - p.pos.y - 1.6) * q, p.pos.z + sz * q); fx = m.position.x; fy = m.position.y; fz = m.position.z; }
          else {
            const h = whom[i]; if (!h || h.dead) return false;
            const oa = t * 2.6 + slot[i] / tot[i] * TAU, R = .75, tx = h.pos.x + Math.sin(oa) * R, ty = yOf(h, p) + 1.45 + Math.sin(t * 4 + i) * .1, tz = h.pos.z + Math.cos(oa) * R;
            const q = Math.min(1, (t - .5) / (ARR - .5)), qq = q * q;
            m.position.set(fx + (tx - fx) * qq, fy + (ty - fy) * qq + Math.sin(q * PI) * .6, fz + (tz - fz) * qq);
          }
          bill(m, cam); const s = t - born < .1 ? (t - born) * 10 : 1 + Math.sin(t * 7 + i) * .1; m.scale.set(s, s, s);
          setOpacity(m, k > .95 ? (1 - k) / .05 : 1);
        }), 5.8);
        if (i) ray(c, () => stars[i - 1].position, () => m.position, { life: .5 + .07 * (N - i), draw: .1, w: 1.4 });
        c.at(born, null, () => play('sv4_178_star', .4 + i * .08));
      }
      c.at(.45, null, () => ray(c, () => stars[N - 1].position, () => stars[0].position, { life: .2, draw: .06, w: 1.4 })); // (the figure closed)
      c.at(.5, 'launch', () => { // who each star goes to: everyone near her, the nearest first; extra stars go round her
        const hs = allies(g, { r: 12 }).sort((a, b) => (a.kind === 'self') - (b.kind === 'self'));
        const self = hs.find((h) => h.kind === 'self') || hs[0];
        for (let i = 0; i < N; i++) { whom[i] = hs[i] && hs[i].kind !== 'self' ? hs[i] : self; }
        for (let i = 0; i < N; i++) { slot[i] = 0; tot[i] = 0; for (let j = 0; j < N; j++) { if (whom[j] !== whom[i]) continue; tot[i]++; if (j < i) slot[i]++; } }
      });
      c.at(ARR, null, () => {
        const A = g.mageAllies; if (!A) return;
        for (const h of allies(g, { r: 12 })) { A.apply(h, { k: 'heal', pct: .1 }); A.apply(h, { k: 'hot', pct: .15, time: 5, every: 1 }); }
        play('sv4_178_heal', .9);
      });
    },
    sfx: {
      sv4_178_hang: { rv: .6, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 2000], [.5, 5000]], a: .1, d: .4, v: .05 }); } },
      sv4_178_star: { rv: .6, f(A, t) { A.tone(t, { w: 'triangle', f: 1760, a: .003, d: .3, v: .04 }); A.tone(t, { w: 'sine', f: 2637, a: .003, d: .2, v: .02 }); } },
      sv4_178_heal: { rv: .7, f(A, t) { for (const [i, f] of [784, 988, 1175, 1568].entries()) A.tone(t + i * .05, { w: 'sine', f, a: .02, d: .7, v: .045 }); } },
    },
  },

  // ---- Blessed Geometry (AOE, signature): over a circle she chooses (4 m), three great triangles of light appear, turning; one
  // after another each comes down on the circle and strikes every foe inside (8 at most); together on the ground they leave a
  // nine-pointed star; the last makes them reel
  'SKL-180': {
    e: { tgt: 'point', range: 10, radius: 4, cap: 8, los: true, tele: true, anim: 'prophecy', pv: 54, dur: 1.5, el: 'light', tags: ['magic', 'holy', 'aoe'],
      hits: [{ at: .7, beu: 1.2, n: 3, every: .22 }], cc: [{ k: 'stagger', dur: .45, every: 3, elite: .5, boss: 0 }], cost: 56,
      desc: L('שלושה משולשי אור גדולים מופיעים מעל מעגל שנבחר (4 מטרים, עד 10 מטרים ממך) ומסתובבים, ואחד אחרי השני נוחתים עליו: כל משולש פוגע בכל אויב בתוכו (עד 8), והאחרון מטלטל אותם.', 'Three great triangles of light appear over a circle you choose (4 m, up to 10 m away) and turn, then one after another come down on it: each strikes every foe inside (8 at most), and the last makes them reel.', 'Tres grandes triángulos de luz aparecen sobre un círculo que eliges (4 m, a hasta 10 m) y giran; uno tras otro caen sobre él: cada uno golpea a cada enemigo dentro (8 como máximo), y el último los hace tambalear.') },
    run(c) {
      const g = c.g;
      play('sv4_180_form', .85);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 4, life, color: '#cfe4ff' }); },
        impact(c, h, ctr, foes, i) {
          c.kit.shock(ctr, { color: i === 2 ? '#ffd24a' : '#cfe4ff', r0: 1, r1: 4.4, life: .3 });
          if (i === 2) { c.kit.flash({ x: ctr.x, y: ctr.y + 1, z: ctr.z }, { color: '#fff6d8', r: 2.4, life: .25 }); g.shake?.(.2); }
          play('sv4_180_slam', .8 + i * .1);
        },
      });
      c.at(.05, null, () => {
        const P = c.point; if (!P) return; const gy = c.kit.raw.ground(P.x, P.z, P.y);
        for (let i = 0; i < 3; i++) {
          const m = vox(i === 2 ? 'tri.g.21' : 'tri.s.21', TRI, i === 2 ? TRI_GOLD : TRI_SILVER, { px: .21, depth: 1, outline: false }), a0 = i * TAU / 9, hitAt = .7 + i * .22 - .05;
          halo(c, () => (m.visible && m.parent ? m.position : null), { color: i === 2 ? '#ffb020' : '#4a8aff', size: 2, dur: 1.4 }); // (Phase C: each triangle haloed in its light)
          c.kit.add(m, 1.45, (e, k) => {
            const t = e.t, born = i * .1, q = ease(Math.min(1, Math.max(0, t - born) / .25)), down = t < hitAt - .12 ? 0 : Math.min(1, (t - hitAt + .12) / .12);
            m.visible = t >= born; m.position.set(P.x, gy + .12 + (1 - down * down) * (1.6 + i * .7) * q, P.z);
            m.rotation.set(-PI / 2, a0 + (down ? 0 : (1 - q) * 2 + t * (i % 2 ? -1.2 : 1.2)) + (down ? (hitAt - .12) * (i % 2 ? -1.2 : 1.2) : 0), 0);
            const s = .4 + q * .6 + (down >= 1 && t < hitAt + .1 ? .1 : 0); m.scale.set(s, s, s); setOpacity(m, k > .82 ? (1 - k) / .18 : 1);
          });
        }
      });
    },
    sfx: {
      sv4_180_form: { rv: .5, f(A, t) { for (let i = 0; i < 3; i++) A.tone(t + i * .1, { w: 'triangle', fc: [[0, 523 * (1 + i * .25)], [.3, 1047 * (1 + i * .25)]], a: .02, d: .3, v: .03 }); } },
      sv4_180_slam: { rv: .45, f(A, t) { A.tone(t, { fc: [[0, 180], [.2, 70]], a: .002, d: .22, v: .55 }); A.metal(t, 1100, [1, 1.5, 2.2], [.3, .2, .1], [.4, .3, .2], .06); A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 4000], [.2, 1500]], a: .002, d: .2, v: .25 }); } },
    },
  },

  // ---- Athena's Sanctuary (ULTIMATE IV): a ring of silver warns of it round her (6 m); the aegis rises enormous behind her and
  // tips over to roof a dome of light: the allies inside are shielded (20% of health) and take 15% less for 8 s; from its rim
  // six spears of light rain down on the foes inside (10 at most), and the seventh, the greatest, strikes the centre (Roy 19.11: a
  // job-4 skill at most 8 ticks, skillsv4/ticks.js: was eight spears of .45, the same 3.6 in the spears)
  'SKL-183': {
    e: { tgt: 'around', radius: 6, cap: 10, los: true, tele: true, anim: 'ult', pv: 57, dur: 2.9, el: 'light', tags: ['magic', 'holy', 'aoe', 'shield', 'party', 'ultimate'], ult: true,
      hits: [{ at: 1.2, beu: .6, n: 6, every: .21 }, { at: 2.5, beu: 1.8, heavy: true }], cc: [{ k: 'stagger', dur: .6, every: 9, elite: .5, boss: 0 }], cost: 250, cd: 100,
      desc: L('האגיס עולה ענק מאחוריך ונהפך לכיפת אור (6 מטרים): החברים בתוכה מקבלים מגן של 20% מהבריאות וסופגים 15% פחות נזק למשך 8 שניות, ומשפת הכיפה נופלות שש חניתות אור על האויבים בתוכה (עד 10), והשביעית, הגדולה מכולן, במרכז.', 'The aegis rises enormous behind you and becomes a dome of light (6 m): the allies inside get a shell worth 20% of health and take 15% less damage for 8 s, and from its rim six spears of light fall on the foes inside (10 at most), the seventh and greatest at its centre.', 'La égida se alza enorme detrás de ti y se convierte en una cúpula de luz (6 m): los aliados dentro reciben un escudo del 20 % de la salud y un 15 % menos de daño durante 8 s, y desde su borde caen seis lanzas de luz sobre los enemigos dentro (10 como máximo), y la séptima, la mayor, en el centro.') },
    run(c) {
      const g = c.g, p = c.p, cx = p.pos.x, cz = p.pos.z, cy = p.pos.y;
      play('sv4_183_call', 1);
      // the aegis: up behind her (.1-.6), then over onto its back as the dome's roof (.6-1), held, gone after the last spear
      const big = vox('aegis.3', AEGIS, AEGIS_PAL, { px: .3, depth: 2, outline: false }), f0 = p.facing;
      c.kit.add(big, 2.85, (e, k) => {
        const t = e.t, up = ease(Math.min(1, t / .5)), tip = t < .6 ? 0 : ease(Math.min(1, (t - .6) / .4));
        const bx = cx - Math.sin(f0) * 2.4 * (1 - tip), bz = cz - Math.cos(f0) * 2.4 * (1 - tip);
        big.position.set(bx, cy - 2.5 + up * 5.2 + tip * 1.3, bz); big.rotation.set(-PI / 2 * tip, f0, 0);
        if (tip >= 1) big.rotation.set(-PI / 2, f0 + (t - 1) * .25, 0);
        setOpacity(big, (t < .15 ? t / .15 : k > .9 ? (1 - k) / .1 : 1) * (1 - tip * .5)); // (as the roof, half seen through: the spears and the foes under it show)
      });
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 6, life, color: '#9ac8ff' }); },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) { // a spear of light from the rim onto a foe inside (or onto the ground inside)
            const f = foes.length ? foes[i % foes.length] : null, a = f0 + i * 2.4, r = 1.5 + (i % 3) * 1.4;
            const x = f ? f.pos.x : cx + Math.sin(a) * r, z = f ? f.pos.z : cz + Math.cos(a) * r, y = f ? f.pos.y : c.kit.raw.ground(x, z, cy);
            const s = vox('lspear.13', LSPEAR, LSPEAR_PAL, { px: .13, depth: 2, outline: false }), top = cy + 5;
            c.kit.add(s, .45, (e, k, dt, cam) => { const q = Math.min(1, e.t / .1); s.position.set(x, top - (top - y - 1.1) * q, z); s.rotation.y = camYaw(cam, x, z); setOpacity(s, k > .6 ? (1 - k) / .4 : 1); });
            if (f) sparks(g, topOf(f, .5), 5, { colors: ['#ffffff', '#cfe4ff'], speed: 2, gravity: 4, life: .35, size: .08 });
            play('sv4_183_spear', .55);
            return;
          }
          const s = vox('lspear.3', LSPEAR, LSPEAR_PAL, { px: .3, depth: 2, outline: false }), top = cy + 9, y = c.kit.raw.ground(cx, cz, cy);
          c.kit.add(s, .7, (e, k, dt, cam) => { const q = Math.min(1, e.t / .1); s.position.set(cx, top - (top - y - 2.2) * q, cz); s.rotation.y = camYaw(cam, cx, cz); setOpacity(s, k > .6 ? (1 - k) / .4 : 1); });
          c.kit.wall({ x: cx, y: cy, z: cz }, { color: '#cfe4ff', r0: 1, r1: 6.6, h: 1.4, layers: 2, life: .5 });
          burst(c, { x: cx, y: cy + 3, z: cz }, { col: '#cfe4ff', r: 4.4, life: .5, n: 16, opacity: .8 }); burst(c, { x: cx, y: c.kit.raw.ground(cx, cz, cy) + .1, z: cz }, { col: '#9ac8ff', r: 3.6, life: 1.4, n: 12, flat: true, spin: .2, order: 4 });
          g.flash?.(.12, '#e8f0ff'); g.shake?.(.55); g.hitstop?.(.08); play('sv4_183_final', 1);
        },
      });
      // the dome closes: the allies inside are shielded and guarded
      c.at(1, 'launch', () => {
        shield(g, { pct: .2, time: 8, party: true, r: 6 });
        g.mageAllies?.many(allies(g, { r: 6 }), { k: 'buff', id: 'sv4_sanct', guard: .15, time: 8, color: '#9ac8ff', label: L('מקדש אתנה', 'Athena\'s Sanctuary') });
        c.kit.wall({ x: cx, y: cy, z: cz }, { color: '#9ac8ff', r0: 6, r1: 6.2, h: 3.2, layers: 2, life: 1.9 });
        c.kit.groundMark({ x: cx, y: cy, z: cz }, { kind: 'shield', r: 6, color: '#9ac8ff', life: 1.9, grow: .1, rot: f0 });
        play('sv4_183_dome', .9);
      });
    },
    sfx: {
      sv4_183_call: { rv: .7, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 150], [.9, 900]], a: .5, d: .5, v: .5 }); A.tone(t, { w: 'triangle', fc: [[0, 220], [.9, 440]], a: .4, d: .6, v: .06 }); } },
      sv4_183_dome: { rv: .8, f(A, t) { A.metal(t, 392, [1, 2.0, 3.0, 4.2], [.5, .35, .2, .1], [1.8, 1.2, .8, .5], .14); for (const [i, f] of [523, 659, 784].entries()) A.tone(t + i * .05, { w: 'sine', f, a: .05, d: 1.2, v: .04 }); } },
      sv4_183_spear: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 5000], [.1, 1800]], a: .002, d: .1, v: .25 }); A.crk(t + .08, .1, 200, .25, 3500); } },
      sv4_183_final: { rv: .9, f(A, t) { A.tone(t, { fc: [[0, 110], [.6, 34]], a: .002, d: .65, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .6, v: 1 }); A.metal(t, 330, [1, 2.2, 3.6], [.5, .3, .2], [1.4, 1, .6], .14); } },
    },
  },

  // ================================================================================== job 5: Light of Immortality (the dawn)
  // ---- Dawnstar Lance (STRIKE): a great lance of dawn light forms over her shoulder, a star at its point, and flies along a
  // line (12 m): it pierces up to 4 foes and bursts into a dawn star at its end
  'SKL-184': {
    e: { tgt: 'line', range: 12, width: 1.6, cap: 4, los: true, anim: 'throw', pv: 58, dur: .75, el: 'light', tags: ['magic', 'holy', 'pierce', 'line'],
      hits: [{ at: .52, beu: 3.6, heavy: true }], cost: 50,
      desc: L('חנית ענקית של אור שחר נוצרת מעל הכתף, כוכב בקצה שלה, ועפה בקו של 12 מטרים: היא חודרת עד 4 אויבים ומתפוצצת לכוכב שחר בסוף הדרך.', 'A great lance of dawn light forms over your shoulder, a star at its point, and flies along a 12 m line: it pierces up to 4 foes and bursts into a dawn star at its end.', 'Una gran lanza de luz del alba se forma sobre tu hombro, con una estrella en la punta, y vuela en una línea de 12 m: atraviesa a hasta 4 enemigos y estalla en una estrella del alba al final.') },
    run(c) {
      const g = c.g, p = c.p, LEN = 12;
      play('sv4_184_form', .9);
      c.at(.04, null, () => {
        const f = c.origin.f, sx = Math.sin(f), sz = Math.cos(f), m = vox('lance.13z', LANCE, LANCE_PAL, { px: .13, z: true });
        const star = vox('star8.07', STAR8, STAR_PAL, { px: .07, depth: 1, outline: false }); let x = 0, y = 0, z = 0;
        c.kit.add(m, .75, (e, k) => {
          const t = e.t, grow = ease(Math.min(1, t / .3)), fly = t < .44 ? 0 : Math.min(1, (t - .44) / .12);
          const sh = at(p, f - .95, .55, 2.25), d = fly * LEN; x = sh.x + sx * d; y = sh.y - fly * .9; z = sh.z + sz * d;
          m.position.set(x, y, z); m.rotation.set(-.12 * (1 - fly), f, 0); m.scale.set(.3 + grow * .7, .3 + grow * .7, grow); setOpacity(m, fly >= 1 ? Math.max(0, 1 - (t - .56) / .12) : 1);
        });
        c.kit.add(star, .75, (e, k, dt, cam) => { // the star at its point, then the dawn star bursting at its end
          const t = e.t, tip = .13 * LANCE[0].length / 2 + .1;
          if (t < .56) { star.position.set(x + sx * tip, y, z + sz * tip); const s = .5 + Math.min(1, t / .3) * .7 + Math.sin(t * 30) * .08; star.scale.set(s, s, s); }
          else { const q = Math.min(1, (t - .56) / .19); star.scale.set(1.2 + q * 3, 1.2 + q * 3, 1); setOpacity(star, 1 - q); }
          bill(star, cam); star.rotateZ(t * 2);
        });
        c.kit.trail(() => (c.t > .48 && c.t < .62 ? m.position : null), { color: '#ffc8a0', size: .55, life: .45, dur: .7, every: .012, jitter: .25 });
        c.at(.46, null, () => play('sv4_184_fly', .9));
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          for (const f of foes) sparks(g, topOf(f, .55), 6, { colors: ['#ffffff', '#ffe08a', '#ffb0a0'], speed: 2.4, gravity: 3, life: .45, size: .09 });
          if (foes.length) { g.hitstop?.(.05); play('sv4_184_pierce', .9); }
        },
      });
      c.at(.58, null, () => { g.shake?.(.1); play('sv4_184_burst', .8); });
    },
    sfx: {
      sv4_184_form: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 220], [.45, 660]], a: .1, d: .35, v: .03, filt: ['lowpass', 1800] }); A.tone(t, { w: 'sine', fc: [[0, 880], [.45, 1760]], a: .1, d: .35, v: .04 }); } },
      sv4_184_fly: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2.5, fc: [[0, 1500], [.15, 5000]], a: .005, d: .15, v: .3 }); } },
      sv4_184_pierce: { rv: .3, f(A, t) { A.crk(t, .15, 250, .3, 4500); A.tone(t, { fc: [[0, 200], [.15, 80]], a: .002, d: .16, v: .4 }); } },
      sv4_184_burst: { rv: .7, f(A, t) { for (const [i, f] of [1047, 1319, 1568, 2093].entries()) A.tone(t + i * .02, { w: 'triangle', f, a: .003, d: .6, v: .04 }); A.nz(t, { type: 'highpass', fc: [[0, 6000], [.5, 2500]], a: .005, d: .5, v: .1 }); } },
    },
  },

  // ---- Solar Covenant (BUFF, a renewing party shield): a great sun disc with twelve rays lies on the ground round her for 12 s,
  // turning; at once and every 3 s a ring of gold rises from its rim and renews the shell on her and her party within 10 m
  // (8% of health a time, 16% at most); she takes 10% less meanwhile
  'SKL-185': {
    e: { tgt: 'self', anim: 'fate', pv: 59, dur: .7, el: 'light', tags: ['buff', 'shield', 'party', 'magic'], buff: { guard: .1, dur: 12, group: 'solarc', rank: 1 }, cost: 54, cd: 38,
      desc: L('דיסקת שמש גדולה עם שתים-עשרה קרניים נפרשת על הקרקע סביבך ל-12 שניות. מיד וכל 3 שניות טבעת זהב עולה ממנה ומחדשת מגן עליך ועל החבורה עד 10 מטרים (8% מהבריאות בכל פעם, עד 16%). בזמן הזה הנזק שנספג קטן ב-10%.', 'A great sun disc with twelve rays spreads on the ground round you for 12 s. At once and every 3 s a ring of gold rises from it and renews a shell on you and your party within 10 m (8% of health each time, 16% at most). Meanwhile you take 10% less damage.', 'Un gran disco solar de doce rayos se extiende en el suelo a tu alrededor durante 12 s. Al instante y cada 3 s un anillo de oro se alza de él y renueva un escudo en ti y tu grupo a 10 m (8 % de la salud cada vez, 16 % como máximo). Mientras, recibes un 10 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_185_spread', .85);
      runStd(c, { buffAt: .35, buff(c) {
        const m = vox('sundisc.2', SUNDISC, SUN_PAL, { px: .2, depth: 1, outline: false }); let acc = 3, n = 0;
        lasting(c, c.kit.add(m, 12, (e, k, dt) => {
          const s = e.t < .3 ? .2 + ease(e.t / .3) * .8 : 1; m.position.set(p.pos.x, p.pos.y + .1, p.pos.z); m.rotation.set(-PI / 2, e.t * .4, 0); m.scale.set(s, s, s);
          setOpacity(m, (k > .96 ? (1 - k) / .04 : 1) * .9);
          if ((acc += dt) < 3 || n >= 4 || e.t > 11.5) return; acc = 0; n++;
          shield(g, { pct: .08, cap: .16, time: 4, party: true, r: 10 });
          c.kit.raw.wall(p.pos, { color: '#ffd24a', r0: 3.2, r1: 3.4, h: 1.8, layers: 2, life: .6 });
          play('sv4_185_pulse', .7);
        }), 12);
      } });
    },
    sfx: {
      sv4_185_spread: { rv: .6, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 800], [.5, 3000]], a: .15, d: .4, v: .12 }); A.tone(t, { w: 'triangle', fc: [[0, 392], [.4, 587]], a: .1, d: .5, v: .05 }); } },
      sv4_185_pulse: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 523], [.4, 784]], a: .02, d: .5, v: .06 }); A.tone(t + .03, { w: 'triangle', f: 1568, a: .01, d: .4, v: .025 }); } },
    },
  },

  // ---- Halo of Ages (BUFF, herself): a halo settles over her head and two gold rings wheel round her body like an armillary:
  // the strongest shell, 25% of her health for 12 s, and a ward against death: the blow that would fell her leaves her at 1 HP
  // (once). The rings go out the moment the shell is spent
  'SKL-187': {
    e: { tgt: 'self', anim: 'aegis', pv: 61, dur: .7, el: 'light', tags: ['buff', 'shield', 'defense', 'magic'], buff: { guard: .08, dur: 12, group: 'haloages', rank: 1 }, cost: 58, cd: 45,
      desc: L('הילה יורדת מעל הראש ושתי טבעות זהב מסתובבות סביב הגוף: המגן החזק ביותר, 25% מהבריאות למשך 12 שניות, ושמירה מפני מוות: המכה שהייתה מפילה משאירה פעם אחת עם נקודת חיים אחת. הנזק שנספג קטן ב-8%.', 'A halo settles over your head and two gold rings wheel round your body: the strongest shell, 25% of your health for 12 s, and a ward against death: the blow that would fell you leaves you at 1 HP, once. You take 8% less damage.', 'Un halo se posa sobre tu cabeza y dos anillos de oro giran alrededor de tu cuerpo: el escudo más fuerte, el 25 % de tu salud durante 12 s, y una guarda contra la muerte: el golpe que te derribaría te deja con 1 PV, una vez. Recibes un 8 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_187_ring', .85);
      runStd(c, { buffAt: .4, buff(c) {
        shield(g, { pct: .25, time: 12 });
        const A = g.mageAllies; if (A) A.apply(A.list({ r: .01, peer: false, npc: false })[0] || null, { k: 'save', kind: 'guard', time: 12 });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#fff2c0', r: 1.6, life: .25 });
        play('sv4_187_seal', .9);
      } });
      for (let j = 0; j < 3; j++) { // (each taken from the pool and added before the next is taken)
        const m = j ? vox('halo.13', HALO, HALO_PAL, { px: .13, depth: 1, outline: false }) : vox('halo.07', HALO, HALO_PAL, { px: .07, depth: 2, outline: false });
        lasting(c, c.kit.add(m, 12.4, (e, k) => {
          const t = e.t, A = g.mageAllies;
          if (t > .8 && A && !(A.shieldLeft() > 0)) return false; // (the shell spent: the rings go out)
          const q = ease(Math.min(1, t / .4)), s = j ? .4 + q * .6 : 1;
          if (!j) { m.position.set(p.pos.x, p.pos.y + 2.25 + (1 - q) * 1.5 + Math.sin(t * 2) * .04, p.pos.z); m.rotation.set(-PI / 2, t * .8, 0); }
          else { m.position.set(p.pos.x, p.pos.y + 1.05, p.pos.z); m.rotation.set(-PI / 2 + (j === 1 ? .95 : -.95), (j === 1 ? 1 : -1.3) * t * 1.6, 0); }
          m.scale.set(s, s, s); setOpacity(m, (t < .2 ? t / .2 : k > .97 ? (1 - k) / .03 : 1) * (j ? .85 : 1));
        }), 12.4);
      }
    },
    sfx: {
      sv4_187_ring: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 660], [.4, 990]], a: .1, d: .4, v: .05, vib: [6, 10, .1] }); A.nz(t, { type: 'highpass', fc: [[0, 4000], [.4, 7000]], a: .1, d: .35, v: .04 }); } },
      sv4_187_seal: { rv: .8, f(A, t) { A.metal(t, 1047, [1, 2.0, 3.0], [.35, .25, .12], [1.4, 1, .6], .07); A.tone(t, { w: 'sine', f: 523, a: .02, d: 1, v: .06 }); } },
    },
  },

  // ---- Judgment of Dawn (STRIKE): columns of dawn light come down one after another on one foe, following it wherever it
  // goes (4, on everything within 1.6 m of it); the last makes it reel
  'SKL-188': {
    e: { tgt: 'mark', range: 11, cap: 3, los: true, anim: 'thunder', pv: 62, dur: 1.2, el: 'light', tags: ['magic', 'holy', 'single'],
      hits: [{ at: .4, beu: .9, n: 4, every: .22, r: 1.6 }], cc: [{ k: 'stagger', dur: .5, every: 4, elite: .5, boss: 0 }], cost: 56,
      desc: L('עמודים של אור שחר יורדים אחד אחרי השני על אויב אחד, עד 11 מטרים, ורודפים אחריו לכל מקום (4 עמודים, על כל מה שעד 1.6 מטרים ממנו). האחרון מטלטל אותו.', 'Columns of dawn light come down one after another on one foe up to 11 m away, chasing it wherever it goes (4 columns, on everything within 1.6 m of it). The last makes it reel.', 'Columnas de luz del alba caen una tras otra sobre un enemigo a hasta 11 m, persiguiéndolo vaya donde vaya (4 columnas, sobre todo lo que esté a 1,6 m). La última lo hace tambalear.') },
    run(c) {
      const g = c.g, p = c.p; let lx = 0, lz = 0, ly = 0, have = false;
      play('sv4_188_gather', .85);
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const T = c.markTgt, P = alive(T) ? T.pos : ctr, gy = c.kit.raw.ground(P.x, P.z, P.y);
          beam(c, { x: P.x, y: gy, z: P.z }, 9, { px: .2, life: .34, drop: .06, w: i === 3 ? 1.5 : 1.1 });
          if (SMOOTH.on) glowDot(c, { x: P.x, y: gy + 9, z: P.z }, { color: '#ffe08a', size: 1.6, life: .34, flare: true }); // (Phase C: the star a soft flare)
          const st = SMOOTH.on ? null : vox('star8.09', STAR8, STAR_PAL, { px: .09, depth: 1, outline: false }), sx = P.x, sz = P.z;
          if (st) c.kit.add(st, .34, (e, k, dt, cam) => { st.position.set(sx, gy + 9, sz); bill(st, cam); st.rotateZ(e.t * 4); const s = 1 + k; st.scale.set(s, s, s); setOpacity(st, 1 - k); });
          c.kit.shock({ x: P.x, y: gy, z: P.z }, { color: '#ffc8a0', r0: .3, r1: 1.9, life: .3 });
          if (have && SMOOTH.on) { for (let q = 0; q <= 1.001; q += .1) glowDot(c, { x: lx + (P.x - lx) * q, y: ly + .2, z: lz + (P.z - lz) * q }, { color: '#ffd24a', size: .7, life: .32, delay: q * .05 }); } // (Phase C: the dawn's line runs on the ground in soft light)
          else if (have) { const A0 = { x: lx, y: ly, z: lz }, B0 = { x: P.x, y: gy + .1, z: P.z }; ray(c, () => A0, () => B0, { life: .3, pal: RAY_GOLD, pk: 'g', w: 2.5, draw: .05 }); }
          lx = P.x; lz = P.z; ly = gy + .1; have = true;
          if (foes.length) g.hitstop?.(.03);
          play('sv4_188_column', .7 + i * .1);
        },
      });
    },
    sfx: {
      sv4_188_gather: { rv: .5, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 440], [.4, 880]], a: .2, d: .2, v: .05 }); A.nz(t, { type: 'highpass', fc: [[0, 3000], [.4, 7000]], a: .3, d: .1, v: .05 }); } },
      sv4_188_column: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 300], [.2, 110]], a: .002, d: .22, v: .4 }); A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 6000], [.3, 2000]], a: .003, d: .3, v: .25 }); A.tone(t, { w: 'triangle', f: 1568, a: .003, d: .3, v: .03 }); } },
    },
  },

  // ---- Starborn Benediction (BUFF, party): a dawn star rises from her raised hand, grows and turns high over her, then bursts
  // into falling stars, one onto her and one onto each ally near her (12 m): power +20% and critical chance +8% for 12 s
  'SKL-190': {
    e: { tgt: 'self', anim: 'rise', pv: 64, dur: .95, el: 'light', tags: ['buff', 'party', 'power', 'crit', 'magic'], buff: { power: .2, crit: .08, dur: 12, group: 'starborn', rank: 1 }, cost: 60, cd: 40,
      desc: L('כוכב שחר עולה מהיד המורמת, גדל ומסתובב גבוה מעליך, ואז מתפרק לכוכבים נופלים, אחד עליך ואחד על כל חבר קרוב (עד 12 מטרים): עוצמה +20% וסיכוי פגיעה קריטית +8% למשך 12 שניות.', 'A dawn star rises from your raised hand, grows and turns high above you, then bursts into falling stars, one onto you and one onto each ally near you (within 12 m): power +20% and critical chance +8% for 12 s.', 'Una estrella del alba se alza de tu mano levantada, crece y gira muy por encima de ti, y luego estalla en estrellas fugaces, una sobre ti y una sobre cada aliado cercano (a 12 m): poder +20 % y probabilidad de crítico +8 % durante 12 s.') },
    run(c) {
      const g = c.g, p = c.p, BURST = .62, LAND = .86;
      play('sv4_190_rise', .9);
      const big = vox('star8.2', STAR8, STAR_PAL, { px: .2, depth: 2, outline: false });
      c.kit.add(big, .8, (e, k, dt, cam) => {
        const t = e.t, q = ease(Math.min(1, t / .5)), s = .15 + q * .85 + (t > BURST - .08 ? (t - BURST + .08) * 3 : 0);
        big.position.set(p.pos.x + Math.sin(p.facing + .4) * .5 * (1 - q), p.pos.y + 1.9 + q * 3.6, p.pos.z + Math.cos(p.facing + .4) * .5 * (1 - q));
        bill(big, cam); big.rotateZ(t * 3); big.scale.set(s, s, s); setOpacity(big, t < BURST ? 1 : Math.max(0, 1 - (t - BURST) / .15));
      });
      runStd(c, { buffAt: LAND, buff(c) {
        const others = allies(g, { r: 12, self: false });
        g.mageAllies?.many(others, { k: 'buff', id: 'sv4_starborn', power: .2, crit: .08, time: 12, color: '#ffd24a', label: L('ברכת בן הכוכבים', 'Starborn Benediction') });
        c.kit.flash({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#ffe08a', r: 1.6, life: .25 });
        for (const h of others) c.kit.flash({ x: h.pos.x, y: yOf(h, p) + 1, z: h.pos.z }, { color: '#ffe08a', r: 1.3, life: .25 });
        play('sv4_190_land', .9);
      } });
      c.at(BURST, null, () => { // the falling stars: one onto her, one onto each ally (up to 5)
        const hs = allies(g, { r: 12 }).slice(0, 6), sx = p.pos.x, sy = p.pos.y + 5.5, sz = p.pos.z;
        for (const h of hs) {
          const m = vox('star8.1', STAR8, STAR_PAL, { px: .1, depth: 1, outline: false });
          c.kit.add(m, LAND - BURST + .1, (e, k, dt, cam) => {
            const q = Math.min(1, e.t / (LAND - BURST)), qq = q * q, tx = h.pos.x, ty = yOf(h, p) + 1, tz = h.pos.z;
            m.position.set(sx + (tx - sx) * q, sy + (ty - sy) * qq, sz + (tz - sz) * q); bill(m, cam); m.rotateZ(e.t * 8); setOpacity(m, q >= 1 ? 0 : 1);
          });
        }
        sparks(g, { x: sx, y: sy, z: sz }, 14, { colors: ['#ffffff', '#ffe08a', '#ffb0a0'], speed: 3, gravity: 2, life: .6, size: .1 });
        play('sv4_190_burst', .8);
      });
    },
    sfx: {
      sv4_190_rise: { rv: .6, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.6, 990]], a: .2, d: .4, v: .05 }); A.tone(t, { w: 'sine', fc: [[0, 495], [.6, 1485]], a: .2, d: .4, v: .03 }); } },
      sv4_190_burst: { rv: .7, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.4, 8000]], a: .003, d: .4, v: .12 }); for (let i = 0; i < 5; i++) A.tone(t + i * .04, { w: 'triangle', f: 1568 + i * 220, a: .003, d: .25, v: .025 }); } },
      sv4_190_land: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', f: 523, a: .02, d: .6, v: .06 }); A.tone(t, { w: 'sine', f: 784, a: .02, d: .6, v: .05 }); A.tone(t, { w: 'sine', f: 1047, a: .02, d: .6, v: .04 }); } },
    },
  },

  // ---- Ambrosia Rain (HEAL, a place): a golden cloud gathers over a spot (on her, or where she aims, up to 10 m) and rains
  // ambrosia for 6 s: whoever of her party stands under it (4 m) heals 2.5% of health every half second (30% in all), and the
  // first drops wash one debuff off them
  'SKL-186': {
    e: { tgt: 'point', range: 10, radius: 4, cap: 0, anim: 'cast', pv: 60, dur: .7, el: 'light', tags: ['heal', 'party', 'zone', 'magic'], heal: { party: true }, cost: 60, cd: 26,
      desc: L('ענן זהב מתקבץ מעל מקום (מעליך, או היכן שמכוונים, עד 10 מטרים) ומוריד אמברוזיה במשך 6 שניות: כל חבר בחבורה שעומד מתחתיו (4 מטרים) מתרפא ב-2.5% מהבריאות כל חצי שנייה (30% בסך הכול), והטיפות הראשונות שוטפות ממנו דיבאף אחד.', 'A golden cloud gathers over a spot (over you, or where you aim, up to 10 m) and rains ambrosia for 6 s: each party member standing under it (4 m) heals 2.5% of health every half second (30% in all), and the first drops wash one debuff off them.', 'Una nube dorada se reúne sobre un lugar (sobre ti, o donde apuntes, a hasta 10 m) y llueve ambrosía durante 6 s: cada miembro del grupo bajo ella (4 m) cura un 2,5 % de la salud cada medio segundo (30 % en total), y las primeras gotas le quitan un perjuicio.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_186_gather', .85);
      runStd(c, {});
      c.at(.3, 'launch', () => {
        const Q = c.aim && c.point ? c.point : p.pos, P = { x: Q.x, y: c.kit.raw.ground(Q.x, Q.z, Q.y), z: Q.z }, LIFE = 6.2;
        const cl = vox('gcloud.21', GCLOUD, GCLOUD_PAL, { px: .21, depth: 2, outline: false });
        lasting(c, c.kit.add(cl, LIFE, (e, k) => {
          const s = e.t < .35 ? .3 + ease(e.t / .35) * .7 : 1; cl.position.set(P.x, P.y + 4.4 + Math.sin(e.t * 1.5) * .08, P.z); cl.rotation.set(-PI / 2, e.t * .25, 0); cl.scale.set(s, s, s);
          setOpacity(cl, (e.t < .2 ? e.t / .2 : k > .94 ? (1 - k) / .06 : 1) * .62); // (seen through: she and the rain show under it)
        }), LIFE);
        for (const d of rainOf(c, P, { key: 'drop.1', rows: DROP, pal: DROP_PAL, px: .1, n: 14, r: 3.6, top: 4.1, speed: 6.5, dur: LIFE - .2 })) d.launched = true;
        const pool = c.kit.groundMark(P, { kind: 'sigil', r: 4, color: '#ffd24a', life: LIFE, grow: .1, fade: .08, opacity: .7 }); pool.launched = true;
        let acc = 0, n = 0; const A = g.mageAllies;
        const tick = c.kit.add(null, LIFE, (e, k, dt) => {
          if ((acc += dt) < .5 || n >= 12 || !A) return; acc -= .5; n++;
          const hs = A.list({ r: 4, at: P });
          if (n === 1) A.many(hs, { k: 'cleanse', n: 1 });
          A.many(hs, { k: 'heal', pct: .025 });
        });
        tick.launched = true;
        play('sv4_186_rain', .8);
      });
    },
    sfx: {
      sv4_186_gather: { rv: .5, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 400], [.4, 1500]], a: .2, d: .3, v: .15 }); A.tone(t, { w: 'sine', fc: [[0, 392], [.4, 523]], a: .1, d: .4, v: .04 }); } },
      sv4_186_rain: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: .8, f: 4000, a: .4, d: 2.5, v: .05, am: [9, .5] }); for (let i = 0; i < 6; i++) A.tone(t + .2 + i * .17, { w: 'sine', f: 1568 + ((i * 5) % 4) * 196, a: .003, d: .15, v: .02 }); } },
    },
  },

  // ---- Sanctify All (BUFF, the group cleanse: decisions.js): light gathers at her feet, then a great ring of white light rises
  // from the ground through everyone near her (12 m): every debuff on her and her party is washed off, and for 3 s none can
  // take hold; a touch of light comes down on each one cleansed
  'SKL-189': {
    e: { tgt: 'self', anim: 'heal', pv: 63, dur: .85, el: 'light', tags: ['buff', 'cleanse', 'party', 'magic'], cost: 62, cd: 28,
      desc: L('אור מתקבץ סביב הרגליים, ואז טבעת גדולה של אור לבן עולה מהקרקע דרך כל מי שקרוב (עד 12 מטרים): כל הדיבאפים עליך ועל החבורה נשטפים, ולמשך 3 שניות שום דיבאף לא נתפס.', 'Light gathers round your feet, then a great ring of white light rises from the ground through everyone near you (within 12 m): every debuff on you and your party is washed off, and for 3 s none can take hold.', 'La luz se reúne a tus pies y luego un gran anillo de luz blanca se alza del suelo a través de todos los cercanos (a 12 m): todos los perjuicios sobre ti y tu grupo se lavan, y durante 3 s ninguno puede afectar.') },
    run(c) {
      const g = c.g, p = c.p, RISE = .38;
      play('sv4_189_gather', .85);
      runStd(c, {});
      c.kit.shock(p.pos, { color: '#ffffff', r0: 4, r1: .3, life: RISE });
      c.at(RISE, 'launch', () => {
        const A = g.mageAllies, hs = allies(g, { r: 12 });
        if (A) { A.many(hs, { k: 'cleanse', n: Infinity }); A.many(hs, { k: 'shelter', time: 3 }); }
        const m = vox('halo.w.32', HALO, HALO_WHITE, { px: .32, depth: 2, outline: false }), cx = p.pos.x, cz = p.pos.z, y0 = p.pos.y;
        c.kit.add(m, .7, (e, k) => { const q = ease(k); m.position.set(cx, y0 + .1 + q * 3.4, cz); m.rotation.set(-PI / 2, e.t * 1.5, 0); const s = .55 + q * .55; m.scale.set(s, s, s); setOpacity(m, k > .55 ? (1 - k) / .45 : 1); });
        for (const h of hs) beam(c, { x: h.pos.x, y: yOf(h, p), z: h.pos.z }, 4.5, { px: .09, pal: BEAM_GOLD, pk: 'g', life: .45, drop: .08, w: 1 });
        play('sv4_189_wash', .9);
      });
    },
    sfx: {
      sv4_189_gather: { rv: .5, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 7000], [.38, 2500]], a: .3, d: .1, v: .06 }); A.tone(t, { w: 'sine', fc: [[0, 1320], [.38, 660]], a: .3, d: .1, v: .03 }); } },
      sv4_189_wash: { rv: .8, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 1200], [.6, 6000]], a: .02, d: .6, v: .14 }); for (const [i, f] of [1047, 1319, 1568].entries()) A.tone(t + i * .06, { w: 'triangle', f, a: .01, d: .7, v: .035 }); } },
    },
  },

  // ---- Ambrosia Ascendant (ULTIMATE V): a circle of gold warns of it where she aims (6 m); the goblet of the gods rises there,
  // enormous, and tips: ambrosia pours down in a column of gold and heals her and every ally near it (7 m) by 25% of health
  // (what overflows becomes a shell); then stars rain from it onto the foes inside (10 at most), and the goblet bursts into a
  // dawn star over the centre: a last great blow that throws the light ones up
  'SKL-191': {
    e: { tgt: 'point', range: 10, radius: 6, cap: 10, los: true, tele: true, anim: 'ult', pv: 65, dur: 3.1, el: 'light', tags: ['magic', 'holy', 'aoe', 'heal', 'party', 'ultimate'], ult: true,
      hits: [{ at: 1.55, beu: .4, n: 8, every: .12 }, { at: 2.65, beu: 2.2, heavy: true }], cc: [{ k: 'launch', every: 9, elite: .5, boss: 0 }], cost: 250, cd: 120,
      desc: L('גביע האלים עולה ענק במקום שבחרת ונוטה: אמברוזיה נשפכת בעמוד של זהב ומרפאת אותך ואת כל חבר קרוב אליו (7 מטרים) ב-25% מהבריאות (העודף נהיה מגן). אחר כך כוכבים יורדים ממנו על האויבים במעגל (6 מטרים, עד 10), והגביע מתפוצץ לכוכב שחר מעל המרכז: מכה גדולה אחרונה שמעיפה את הקלים באוויר.', 'The goblet of the gods rises enormous where you aim and tips: ambrosia pours in a column of gold and heals you and every ally near it (7 m) by 25% of health (the overflow becomes a shell). Then stars rain from it on the foes in the circle (6 m, 10 at most), and the goblet bursts into a dawn star over the centre: a last great blow that throws the light ones up.', 'La copa de los dioses se alza enorme donde apuntas y se inclina: la ambrosía cae en una columna de oro y te cura a ti y a cada aliado cercano (7 m) un 25 % de la salud (lo que sobra se vuelve escudo). Luego llueven estrellas sobre los enemigos del círculo (6 m, 10 como máximo), y la copa estalla en una estrella del alba sobre el centro: un último gran golpe que lanza a los ligeros por los aires.') },
    run(c) {
      const g = c.g, p = c.p; let P = null, gy = 0;
      play('sv4_191_rise', 1);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 6, life, color: '#ffd24a' }); },
        impact(c, h, ctr, foes, i) {
          if (!P) return;
          if (!h.heavy) { // a star from the goblet onto a foe inside
            const f = foes.length ? foes[i % foes.length] : null, a = i * 2.39, r = 1 + (i % 4) * 1.2;
            const x = f ? f.pos.x : P.x + Math.sin(a) * r, z = f ? f.pos.z : P.z + Math.cos(a) * r, y = (f ? f.pos.y : gy) + 1, sx = P.x, sy = gy + 6, sz = P.z;
            const s = vox('star8.08', STAR8, STAR_PAL, { px: .08, depth: 1, outline: false });
            c.kit.add(s, .3, (e, k, dt, cam) => { const q = Math.min(1, e.t / .12); s.position.set(sx + (x - sx) * q, sy + (y - sy) * q, sz + (z - sz) * q); bill(s, cam); s.rotateZ(e.t * 9); setOpacity(s, q >= 1 ? 1 - (e.t - .12) / .18 : 1); });
            play('sv4_191_star', .5);
            return;
          }
          const s = vox('star8.3', STAR8, STAR_PAL, { px: .3, depth: 2, outline: false });
          c.kit.add(s, .6, (e, k, dt, cam) => { s.position.set(P.x, gy + 4.2 - k * 2, P.z); bill(s, cam); s.rotateZ(e.t * 2); const q = .6 + ease(k) * 1.6; s.scale.set(q, q, q); setOpacity(s, k < .4 ? 1 : (1 - k) / .6); });
          c.kit.wall(P, { color: '#ffd24a', r0: 1, r1: 7, h: 1.6, layers: 2, life: .55 });
          burn(c, P, { r: 4.6, life: 2, color: '#ffc040' }); burst(c, { x: P.x, y: gy + 3.2, z: P.z }, { col: '#ffd24a', r: 4.6, life: .5, n: 16, opacity: .8 });
          g.flash?.(.15, '#fff6d8'); g.shake?.(.6); g.hitstop?.(.09); play('sv4_191_burst', 1);
        },
      });
      c.at(.1, null, () => {
        P = c.point; if (!P) return; gy = c.kit.raw.ground(P.x, P.z, P.y);
        const gob = vox('goblet.23', GOBLET, GOBLET_PAL, { px: .23, depth: 4, outline: false });
        halo(c, () => (gob.parent ? gob.position : null), { color: '#ff9a10', size: 2.2, dur: 2.5 }); // (Phase C: the goblet a vessel of light, its halo round it)
        c.kit.add(gob, 2.6, (e, k, dt, cam) => { // up out of the circle (.1-.9), tips to pour (1.05-1.3), held, gone into the star at 2.55
          const t = e.t, up = ease(Math.min(1, t / .8)), tip = t < .95 ? 0 : ease(Math.min(1, (t - .95) / .25)) * (t < 1.7 ? 1 : Math.max(0, 1 - (t - 1.7) / .3));
          gob.position.set(P.x, gy - 1.5 + up * 6, P.z); gob.rotation.set(-.7, camYaw(cam, P.x, P.z), tip * .55); // (leant back toward the camera, which looks down: its side shows)
          const s = .4 + up * .6; gob.scale.set(s, s, s); setOpacity(gob, t < .15 ? t / .15 : t > 2.35 ? Math.max(0, 1 - (t - 2.35) / .2) : 1);
        });
      });
      c.at(1.2, 'launch', () => { // the pour: a column of gold, and the heal
        if (!P) return;
        beam(c, { x: P.x, y: gy, z: P.z }, 5.6, { px: .2, pal: BEAM_GOLD, pk: 'g', life: .7, drop: .12, w: 1.3 });
        const A = g.mageAllies;
        if (A) { const hs = A.list({ r: 7, at: P }); if (!hs.some((h) => h.kind === 'self')) { const me = A.list({ r: .01, peer: false, npc: false })[0]; if (me) hs.push(me); } A.many(hs, { k: 'heal', pct: .25, over: .3 }); }
        play('sv4_191_pour', .9);
      });
    },
    sfx: {
      sv4_191_rise: { rv: .8, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 150], [1, 900]], a: .6, d: .5, v: .45 }); for (const [i, f] of [262, 330, 392, 523].entries()) A.tone(t + i * .2, { w: 'sine', f, a: .1, d: .8, v: .04 }); } },
      sv4_191_pour: { rv: .8, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 800], [.8, 2500]], a: .05, d: .8, v: .3 }); for (const [i, f] of [784, 988, 1175, 1568].entries()) A.tone(t + i * .05, { w: 'sine', f, a: .02, d: .9, v: .045 }); } },
      sv4_191_star: { rv: .3, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 2600], [.1, 1400]], a: .002, d: .12, v: .04 }); A.crk(t + .1, .08, 150, .2, 4000); } },
      sv4_191_burst: { rv: .9, f(A, t) { A.tone(t, { fc: [[0, 120], [.6, 36]], a: .002, d: .6, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1000, d: .6, v: .9 }); for (const [i, f] of [1047, 1319, 1568, 2093].entries()) A.tone(t + i * .03, { w: 'triangle', f, a: .003, d: .9, v: .05 }); } },
    },
  },
}, { 'SKL-176': [.36, '#cfe4ff', 1.4], 'SKL-181': [.46, '#ffd24a', 1.4], 'SKL-185': [.32, '#ffc040', 1.6], 'SKL-187': [.36, '#ffe08a', 1.4], 'SKL-190': [.45, '#d8e8ff', 1.6] });
