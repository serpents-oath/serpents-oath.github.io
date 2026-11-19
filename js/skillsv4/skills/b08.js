// SKILLS V4, batch 8: wizard damage jobs 4-5. This file is this batch's alone (parallel batches never touch the same file).
// To author: SKL-144 SKL-145 SKL-146 SKL-147 SKL-148 SKL-149 SKL-150 SKL-151 SKL-152 SKL-153 SKL-154 SKL-155 SKL-156 SKL-157 SKL-158 SKL-159
// The recipe and the per-skill acceptance checklist: docs/skills-rework.md "Skills v4". The pattern to copy: ./ref.js
// (an entry: SKL id -> { e, run(c), sfx }). A skill listed here is cast, sold and shown as ready in the online skill tree with
// ?skillsv4=1; one not listed yet shows as "soon".
//
// Roy 15.11: "pay attention to the small details ... impressive and precise. Remember the optimisation." Jobs 4-5 are the top of
// the wizard's damage calling, so they read grander than job 3 through bigger single pieces and staged build-ups, not more
// pieces. Fire and lightning are the job-2 / job-3 identities (b07.js): none of these burns or crackles.
//   job 4 Rune Archmage (150-199; prisms, runes, crystal, time: violet and cyan)   144 Prism Rupture  146 Reality Fracture
//         147 Runic Gravity  145 Mana Overclock  150 Timeglass Mark  148 Crystal Barrage  149 Echo Chamber  151 Codex Unbound (ult IV)
//   job 5 Lord of Creation (200-250; stars, suns, genesis: white-gold on deep space)   152 Genesis Ray  154 Olympus Fracture
//         155 Celestial Engine  153 Starfire Crown  156 Creation Ward  158 Mythic Resonance  157 Primordial Storm
//         159 Birth of a New Sun (ult V)
// Category as decisions.js fixes it: Runic Gravity a CONTROL (a pull to the centre).
// The review's pairs (skills-v4-review.md 4), made apart in what they do and how they look:
//   Celestial Engine / the job-3 orbiting orbs (Static Crown, Stormheart: lightning orbs wheeling round HER, blessings)
//                                a brass-gold ORRERY planted on the ground where she points; it stays there and turns, and its
//                                three planets each fire a thin white-gold ray in turn at the foe nearest to it (an attack, 7 rays)
//   Starfire Crown / the other crowns (Static Crown's orbs, Wisdom Crown's and Solar Covenant's group blessings)
//                                five tall white-gold star flames light one by one in a ring over her head, then sink onto it as
//                                a crown: HER power +20% and crit +10% for 15 s (no orbs, no group, no shield)
//   Runic Gravity                a CONTROL: a violet rune wheel on the ground, a heavy cyan rune falls into its middle and the
//                                foes inside are dragged to the centre and held (1 s), a light blow
//
// v4look B (Roy 17.11, "keep the line of the skills before v4"): every voxel mask below has a smooth twin (b07.js pv: stepped
// tones, pxify's dithered fade), drawn by the same calls at the same size; the ultimates' moment adds a ray starburst (b07.js burst).
// Helpers come from b03.js / b04.js (pv, fl, tr, fly, overFoe, thread, band, radial ... the kit's candidates) and vfx.js (bill).
// Performance (Roy 14.11): looks only from c.kit and pooled models (no material or geometry made per cast after the first),
// nothing allocated per frame; measured GL draws in tests/skillsv4_b08.mjs (<= 3 a skill, <= 6 an ultimate at its peak).
import { runStd } from '../../skillstd.js';
import { pull, shield } from '../prims.js';
import { bill, glowBeam, glowRing, glowDot, glowBurst, groundLight } from '../vfx.js';
import { SMOOTH } from '../../skillkit.js';
import { play, alive, at, chest, gy, now, pv as pv0, fade, fl, tr, fly, overFoe } from './b03.js';
import { radial, near, head, rnd, inCircle, CHIME, SWELL, BOOM, STAR, SUN, PILLAR } from './b04.js';
import { pv as spv, steps, burst, glowPack, column, halo } from './b07.js';

const PI = Math.PI, TAU = PI * 2;
const L = (he, en, es) => ({ he, en, es });

// ------------------------------------------------------------------------------------------------ the state
// What the core has no field for (CANDIDATES FOR THE CORE): Echo Chamber's echoes and Mythic Resonance's combo. Time-based,
// read where her blow is weighed (g.hitEnemy: her skills; g.basicHit: her wand's bolts), so a cut cast never leaves one on.
export const B08_STATE = { inst: null, echo: null, inEcho: false, echoK: .35, resUntil: 0, resN: 0, resLast: null, resPer: .06, resMax: 5 };
const ST = B08_STATE;
// the weight Mythic Resonance gives her blows now
export const b08Res = (g) => (now(g) < ST.resUntil ? 1 + ST.resPer * ST.resN : 1);
function install(g) {
  if (ST.inst === g) return; ST.inst = g;
  const wrap = (k) => { const f0 = g[k]; if (typeof f0 !== 'function') return; g[k] = (e, mul, heavy, from, extra) => {
    const m = mul * b08Res(g), r = f0(e, m, heavy, from, extra), E = ST.echo;
    // Echo Chamber: a blow of hers on a foe inside the chamber rings again, softer (echoK), a limited number of times
    if (E && !ST.inEcho && E.left > 0 && E.until > now(g) && alive(e) && Math.hypot(e.pos.x - E.x, e.pos.z - E.z) < E.r) {
      E.left--; ST.inEcho = true;
      try { f0(e, m * ST.echoK, false, from, extra); } finally { ST.inEcho = false; }
      const fe = g.skillCore?.kit.flash(chest(e), { color: '#7af0ff', r: .9, life: .14 }); if (fe?.obj) fe.obj.renderOrder = 19;
      play('sv4_149_echo', .5);
    }
    return r;
  }; };
  wrap('hitEnemy'); wrap('basicHit');
  // Mythic Resonance: each spell unlike the one before adds a step; the same spell twice starts the chain again
  g.skillCore?.on((ev) => {
    if (ev.type !== 'windup' || now(g) >= ST.resUntil || !ev.cast || ev.cast.id === 'SKL-158') return;
    ST.resN = ev.cast.id === ST.resLast ? 1 : Math.min(ST.resMax, ST.resN + 1); ST.resLast = ev.cast.id;
  });
}

// ------------------------------------------------------------------------------------------------ masks (generated once)
const ARC = { W: '#f0fcff', C: '#7af0ff', V: '#9a6aff', P: '#4a2a9a', K: '#14082e' }; // the Rune Archmage's violet and cyan
const GEN = { W: '#ffffff', Y: '#fff0b0', G: '#ffd24a', D: '#c89a3a', B: '#1a1440' };   // the Lord of Creation's white-gold
// a cut prism, upright, light from the upper left
const PRISM = ['....W....', '...WCW...', '..WCCVW..', '.WCCVVVW.', 'WCCCVVVVW', 'WCCVVVVPW', 'WCCVVVPPW', 'WCVVVPPPW', '.WCVVPPW.', '..WVPPW..', '...WPW...', '....W....'];
const SHARD = ['.W..', 'WCV.', '.VVP', '..P.'];
// a tear in space: a jagged upright slit, black-violet inside, cyan and white at its lips
const RIFT = (() => { const W = 13, H = 25, g = Array.from({ length: H }, () => Array(W).fill('.'));
  for (let y = 0; y < H; y++) { const cx = 6 + Math.round(Math.sin(y * 1.7) * 1.4), hw = Math.round(3.6 * Math.sin(PI * (y + .5) / H));
    for (let x = 0; x < W; x++) { const d = Math.abs(x - cx); g[y][x] = d < hw - 1 ? 'K' : d < hw ? 'V' : d === hw ? 'C' : d === hw + 1 && hw > 0 ? 'W' : '.'; } }
  return g.map((r) => r.join('')); })();
// a rune wheel (flat): an outer ring, a ring of rune ticks, spokes, a bright hub
const WHEEL = radial(14, (d, a) => (d >= 12.6 && d <= 13.7 ? 'C' : d > 11.2 && d < 12.6 && near(a, 12, .09) ? 'W' : d >= 10 && d <= 11.2 ? 'V' : d > 3 && d < 10 && near(a, 6, .045) ? 'V' : d <= 2.3 ? 'W' : null));
const RUNE = ['CCCCCCC', 'C..C..C', '.C.C.C.', '..CCC..', '...W...', '..CCC..', '.C.C.C.', 'C..C..C', 'CCCCCCC'];
// a clock face for Mana Overclock: a rim, twelve hour ticks, a dark face; its hand apart (turned about the face's centre)
const CLOCK = radial(9, (d, a) => (d >= 8 && d <= 9.2 ? 'C' : d >= 6.4 && d < 8 && near(a, 12, .1) ? 'W' : d < 6.4 ? 'K' : null));
const HAND = ['.......WC', 'CCCCCCCWW', '.......WC'];
const HOURGLASS = ['GGGGGGGGG', '.G.....G.', '.GSSSSSG.', '..GSSSG..', '...GSG...', '....S....', '...G.G...', '..G...G..', '.G..S..G.', '.G.SSS.G.', 'GGGGGGGGG'];
const HOURGLASS_PAL = { G: '#c8a8ff', S: '#7af0ff' };
// a crystal javelin, nose to +x
const JAVELIN = ['........VCW...', 'PPVVVVVVVCCWWW', '........VCW...'];
// Echo Chamber's dome, seen from the camera: two hexagonal rings and the facets between them
const HEX = radial(12, (d, a, x, y) => { const h = Math.max(Math.abs(y), Math.abs(x) * .866 + Math.abs(y) * .5); return h >= 10.5 && h <= 11.6 ? 'C' : h >= 6.8 && h <= 7.7 ? 'V' : h > 7.7 && h < 10.5 && near(a + PI / 6, 6, .05) ? 'W' : null; });
// the celestial codex, open: violet covers, white pages written in cyan runes
const BOOK = (() => { const W = 27, H = 15, rows = [];
  for (let y = 0; y < H; y++) { let s = ''; for (let x = 0; x < W; x++) {
    const edge = y === 0 || y === H - 1 || x === 0 || x === W - 1, lift = (y === 1 && (x < 3 || x > W - 4));
    s += lift ? '.' : edge ? 'V' : x === 13 ? 'P' : (y % 3 === 1 && x % 2 === 0 && x > 2 && x < W - 3 && Math.abs(x - 13) > 1) ? 'C' : 'W'; } rows.push(s); }
  return rows; })();
// the orrery (flat): three gold orbits, a white sun at its heart, ticks on its rim
const ORRERY = radial(12, (d, a) => (d <= 1.9 ? 'W' : Math.abs(d - 4.3) < .5 || Math.abs(d - 7.6) < .5 || Math.abs(d - 10.9) < .5 ? 'G' : d > 11.4 && d <= 12.4 && near(a, 8, .06) ? 'Y' : null));
// its turning arm (flat): three planets on the three orbits, one model (they turn together, like an orrery's arm)
const ORB_R = [4.3, 7.6, 10.9], ORB_A = [0, 2.1, 4.2], ORB_S = [1.5, 1.3, 1.1];
const ARM = radial(12, (d, a, x, y) => { for (let j = 0; j < 3; j++) { const q = Math.hypot(x - ORB_R[j] * Math.cos(ORB_A[j]), y + ORB_R[j] * Math.sin(ORB_A[j])); if (q <= ORB_S[j]) return q <= ORB_S[j] * .5 ? 'C' : 'B'; } return null; });
const ARM_PAL = { C: '#ffffff', B: '#ffd24a' };
// a star flame (Starfire Crown): gold round a pale blue heart, a white star at its tip
const FLAME = ['..S..', '.SWS.', '..W..', '.WBW.', '.WBW.', 'WBYBW', 'WBYBW', '.BYB.', '..B..'];
const FLAME_PAL = { S: '#ffffff', W: '#fff6d8', B: '#ffd24a', Y: '#9ac8ff' };
// Creation Ward's sphere, seen from the camera: a beaded rim and the stars inside it
const GLOBE = radial(10, (d, a, x, y) => (d >= 9 && d <= 10.2 ? (near(a, 24, .07) ? 'W' : 'G') : d < 8.6 && ((x * 5 + y * 11) & 15) === 0 ? 'Y' : null));
const LYRE = ['G.........G', 'GG.......GG', '.G.......G.', '.G.S.S.S.G.', '.G.S.S.S.G.', '..GS.S.SG..', '..GS.S.SG..', '..GS.S.SG..', '...GGGGG...', '....GGG....'];
const LYRE_PAL = { G: '#ffd24a', S: '#fff8e0' };
// Primordial Storm's vortex (flat): three arms of light, sea and clay round a white eye, with stones flung between them
const VORTEX = radial(20, (d, a, x, y) => { if (d > 20.3) return null; const arm = (((a - d * .3) % (TAU / 3)) + TAU / 3) % (TAU / 3); if (arm < .55 - d * .012) return d < 6 ? 'W' : d < 12.5 ? 'T' : 'O'; return ((x * 7 + y * 13) & 31) === 0 ? 'R' : null; });
const VORTEX_PAL = { W: '#f4f0e0', T: '#4ac8b8', O: '#c8904a', R: '#6a5a4a' };
const ROCK = ['.RR.', 'RRRK', '.RKK'];
const ROCK_PAL = { R: '#8a7258', K: '#4a3a2a' };
// a new sun's accretion ring (seen from the camera): streaked white and violet
const DISC = radial(12, (d, a) => (d >= 7.4 && d <= 11.8 ? ((((a + d * .35) % (TAU / 10)) + TAU / 10) % (TAU / 10) < .28 ? 'W' : 'V') : null));
const DISC_PAL = { W: '#fff4d8', V: '#7a5ad8' };
const NEWSUN_PAL = { C: '#ffffff', Y: '#fff0b0', O: '#ffd24a', R: '#fffbe8' };
const BEAMW = { Y: '#fffbe8' }, BEAMG = { Y: '#ffd24a' }, BEAMV = { Y: '#b08aff' }, BEAMC = { Y: '#7af0ff' };
const GSTAR = { W: '#fff4c0', B: '#ffd24a' };

// ------------------------------------------------------------------------------------------------ the props, smooth (v4look B)
// Roy 17.11 ("keep the line of the skills from before v4"): each voxel mask above has a smooth twin here (b07.js vgeo builders, unit
// size: -1 to 1 along the mask's longer side), drawn in stepped tones with pxify's dithered fade; pv(key, MASK, pal, o) below is
// the old call's drop-in (same o.z / o.flat / o.opacity / o.px size), so every piece keeps its flight, timing and animation and
// only its look changes. thread / band: the beams and the ground band, smooth (were b04's voxel bars).
const sq = (B, cx, cy, w, h, c0, c1 = c0) => B.quad(cx - w, cy - h, cx + w, cy - h, cx + w, cy + h, cx - w, cy + h, c0, c1);
const PRISM_V = (P) => (B) => { // a cut prism, upright, light from the upper left
  const S = .72; B.poly([[0, 1], [-S, .32], [-S, -.3], [0, -1], [S, -.3], [S, .32]], P.W);
  B.poly([[0, .9], [-S * .86, .3], [0, .1]], P.C); B.poly([[-S * .86, .3], [-S * .86, -.28], [0, .1]], P.C); B.poly([[0, .9], [0, .1], [S * .86, .3]], P.V);
  B.poly([[-S * .86, -.28], [0, -.9], [0, .1]], P.V); B.poly([[0, .1], [0, -.9], [S * .86, -.28]], P.P); B.poly([[0, .1], [S * .86, -.28], [S * .86, .3]], P.P);
  B.poly([[-.2, .55], [-.45, .2], [-.12, .3]], '#ffffff');
};
const SHARD_V = (P) => (B) => B.both(() => { B.poly([[-.1, 1], [.6, .1], [.1, -1], [-.6, .2]], P.V); B.poly([[-.1, .9], [.3, .1], [-.3, .2]], P.C); B.seg(-.1, .85, .05, -.5, .08, .02, P.W, P.C); });
const RIFT_V = (P) => (B) => { // a jagged upright tear, deep violet inside, cyan and white at its lips
  const n = 18, L = []; for (let i = 0; i <= n; i++) { const t = i / n, y = 1 - 2 * t; L.push([Math.sin(t * 9.5) * .12, y, .5 * Math.sin(PI * t) ** .8]); }
  for (const [w, col] of [[.12, P.W], [.07, P.C], [0, P.V], [-.08, P.P]]) for (let i = 0; i < n; i++) { const [x0, y0, h0] = L[i], [x1, y1, h1] = L[i + 1]; const a = Math.max(0, h0 + w), b = Math.max(0, h1 + w); if (a + b > 0) B.quad(x0 - a, y0, x0 + a, y0, x1 + b, y1, x1 - b, y1, col); }
};
const WHEEL_V = (P) => (B) => { // a rune wheel (flat): an outer ring, rune ticks, spokes, a bright hub
  B.ring(0, 0, .9, .98, P.C, P.W, 0, TAU, 48); for (let i = 0; i < 12; i++) B.ray(0, 0, i / 12 * TAU, .8, .9, .12, P.W, P.C);
  B.ring(0, 0, .71, .8, P.V, P.C, 0, TAU, 40); for (let i = 0; i < 6; i++) B.seg(0, 0, Math.cos(i / 6 * TAU) * .71, Math.sin(i / 6 * TAU) * .71, .07, .04, P.V, P.C);
  B.disc(0, 0, .17, [P.C, P.W], 14);
};
const RUNE_V = (P) => (B) => { // the falling rune: two bars, a fan of strokes between, a white heart
  const C = P.C; B.seg(-.7, .9, .7, .9, .14, .14, C); B.seg(-.7, -.9, .7, -.9, .14, .14, C);
  for (const s of [-1, 1]) { B.seg(.7 * s, .9, 0, .05, .12, .08, C); B.seg(.7 * s, -.9, 0, -.05, .12, .08, C); B.seg(.3 * s, .9, 0, .2, .08, .06, C); }
  B.seg(0, .9, 0, -.9, .1, .1, C); B.disc(0, 0, .2, [C, P.W, '#ffffff'], 14);
};
const CLOCK_V = (P) => (B) => { B.disc(0, 0, .86, [P.P, P.P, P.V], 32); B.ring(0, 0, .86, 1, P.C, P.W, 0, TAU, 44); for (let i = 0; i < 12; i++) B.ray(0, 0, i / 12 * TAU, .64, .86, i % 3 ? .08 : .14, P.C, P.W); B.disc(0, 0, .1, [P.W], 10); };
const HAND_V = (P) => (B) => { B.seg(-1, 0, .6, 0, .2, .14, P.C, P.C); B.tri(.55, .3, P.W, 1, 0, '#ffffff', .55, -.3, P.W); };
const HOURGLASS_V = (P) => (B) => {
  B.seg(-.82, 1, .82, 1, .14, .14, P.G); B.seg(-.82, -1, .82, -1, .14, .14, P.G);
  for (const s of [-1, 1]) { B.seg(-.68 * s, .9, -.08 * s, 0, .09, .07, P.G); B.seg(-.08 * s, 0, -.68 * s, -.9, .07, .09, P.G); }
  B.poly([[-.5, .62], [.5, .62], [0, .05]], P.S); B.seg(0, .05, 0, -.7, .05, .05, P.S); B.poly([[-.55, -.85], [.55, -.85], [0, -.5]], P.S); B.disc(-.25, .75, .08, ['#ffffff'], 8);
};
const JAVELIN_V = (P) => (B) => B.both(() => { B.seg(-1, 0, .42, 0, .1, .13, P.P, P.V); B.poly([[1, 0], [.42, .2], [.3, 0], [.42, -.2]], P.C); B.poly([[.96, 0], [.46, .08], [.46, -.08]], P.W); });
const HEX_V = (P) => (B) => {
  const hex = (r0, r1, c0, c1) => { for (let i = 0; i < 6; i++) { const a0 = i / 6 * TAU + PI / 6, a1 = (i + 1) / 6 * TAU + PI / 6; B.quad(Math.cos(a0) * r0, Math.sin(a0) * r0, Math.cos(a0) * r1, Math.sin(a0) * r1, Math.cos(a1) * r1, Math.sin(a1) * r1, Math.cos(a1) * r0, Math.sin(a1) * r0, c0, c1); } };
  hex(.88, .98, P.C, P.W); hex(.56, .64, P.V, P.C); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + PI / 6; B.seg(Math.cos(a) * .62, Math.sin(a) * .62, Math.cos(a) * .9, Math.sin(a) * .9, .05, .05, P.W); }
};
const BOOK_V = (P) => (B) => { // the codex, open: violet covers, pages, cyan lines of runes, its spine
  // (Phase C: no flat slab of paper: two rounded leaves of light, a deep violet rim warming to a pale glowing heart, cyan runes on them)
  for (const s of [-1, 1]) B.disc(s * .5, .02, .54, [P.K, P.P, P.V, '#b89cff', '#e4d8ff'], 30, .92);
  B.seg(0, -.5, 0, .5, .09, .09, P.C, P.W);
  for (let r = 0; r < 4; r++) for (const s of [-1, 1]) B.seg(s * .2, .27 - r * .18, s * .78, .27 - r * .18, .045, .045, r % 2 ? P.C : P.W);
};
const ORRERY_V = (P) => (B) => { for (const r of [.35, .62, .88]) B.ring(0, 0, r - .035, r + .035, P.D, P.G, 0, TAU, 48); for (let i = 0; i < 8; i++) B.ray(0, 0, i / 8 * TAU, .93, 1, .1, P.G, P.Y); B.disc(0, 0, .16, [P.Y, P.W, '#ffffff'], 14); };
const ARM_V = (P) => (B) => { for (let j = 0; j < 3; j++) { const r = ORB_R[j] / 12.5, s = ORB_S[j] / 12.5 * 1.25; B.disc(Math.cos(ORB_A[j]) * r, Math.sin(ORB_A[j]) * r, s, [P.B, P.B, P.C], 14); } };
const SFLAME_V = (P) => (B) => { // a star flame: gold round a pale blue heart, a white star at its tip
  B.disc(0, -.45, .48, [P.B], 18); B.poly([[-.48, -.45], [0, .62], [.48, -.45]], P.B); B.disc(0, -.42, .3, [P.Y], 14); B.poly([[-.3, -.42], [0, .3], [.3, -.42]], P.Y);
  B.star(0, .74, 4, .26, .07, P.W, P.S); B.disc(0, -.5, .12, [P.W], 10);
};
const GLOBE_V = (P) => (B) => { B.ring(0, 0, .86, .98, P.D, P.G, 0, TAU, 48); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; B.disc(Math.cos(a) * .92, Math.sin(a) * .92, .055, [P.W], 6); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .2 + (i * .37) % .55; B.star(Math.cos(a) * r, Math.sin(a) * r, 4, .1, .03, P.Y, P.W); } };
const LYRE_V = (P) => (B) => {
  for (const s of [-1, 1]) { B.seg(.9 * s, 1, .72 * s, .7, .14, .12, P.G); B.seg(.72 * s, .7, .62 * s, .3, .12, .11, P.G); B.seg(.62 * s, .3, .38 * s, -.55, .11, .12, P.G); }
  B.seg(-.4, -.55, .4, -.55, .14, .14, P.G); B.poly([[-.25, -.6], [.25, -.6], [.12, -.9], [-.12, -.9]], P.G); B.seg(-.68, .6, .68, .6, .06, .06, P.G);
  for (let i = -1; i <= 1; i++) B.seg(i * .2, .6, i * .2, -.55, .035, .035, P.S);
};
const VORTEX_V = (P) => (B) => { // three spiral arms (light, sea, clay) round a white eye, stones flung between
  for (let j = 0; j < 3; j++) { const N = 34; for (let i = 0; i < N; i++) { const u0 = .03 + i / N * .97, u1 = .03 + (i + 1) / N * .97, w = (.55 - u0 * 20 * .012), a0 = -(u0 * 6.15 + j * TAU / 3), a1 = -(u1 * 6.15 + j * TAU / 3);
    const col = u0 < .29 ? P.W : u0 < .61 ? P.T : P.O; B.ring(0, 0, u0, u1 + .01, col, col, a0 - w, a0, 2); void a1; } }
  for (let i = 0; i < 10; i++) { const a = i * 2.1, r = .3 + (i * .29) % .65; B.disc(Math.cos(a) * r, Math.sin(a) * r, .035, [P.R], 6); }
  B.disc(0, 0, .1, [P.W], 10);
};
const ROCK_V = (P) => (B) => ALL3(B, () => B.disc(0, 0, .8, [P.K, P.R, P.R], 10, .78));
const ACC_V = (P) => (B) => { B.ring(0, 0, .56, .8, P.V, P.W, 0, TAU, 48); B.ring(0, 0, .8, 1, P.W, P.V, 0, TAU, 48); // (Phase C: one smooth gradient ring, three tapering swirls of light on it)
  for (let i = 0; i < 3; i++) B.ring(0, 0, .7, .9, P.W, '#ffffff', i / 3 * TAU, i / 3 * TAU + 1.6, 16, (t) => Math.sin(PI * t)); };
const NSUN_V = (P) => (B) => { for (let i = 0; i < 12; i++) B.ray(0, 0, i / 12 * TAU, .6, 1, .26, P.O, P.R); B.disc(0, 0, .7, [P.O, P.Y, P.Y, P.C, P.C], 30); };
const GSTAR_V = (P) => (B) => { B.star(0, 0, 4, 1, .22, P.B, P.W); B.star(0, 0, 4, .55, .15, P.W, '#ffffff', PI / 4); };
const PILLAR_V = (P) => (B) => { sq(B, 0, 0, .25, 1, P.Y); sq(B, 0, 0, .14, 1, P.W); sq(B, 0, 0, .05, 1, '#ffffff'); };
const ALL3 = (B, f) => { for (const p of ['xy', 'xz', 'yz']) { B.plane(p); f(); } B.plane('xy'); };
// mask -> [its twin, its size over the mask's]
const TWIN = new Map([[PRISM, [PRISM_V, 1]], [SHARD, [SHARD_V, 1.2]], [RIFT, [RIFT_V, 1]], [WHEEL, [WHEEL_V, 1]], [RUNE, [RUNE_V, 1]], [CLOCK, [CLOCK_V, 1]], [HAND, [HAND_V, 1]],
  [HOURGLASS, [HOURGLASS_V, 1]], [JAVELIN, [JAVELIN_V, 1]], [HEX, [HEX_V, 1]], [BOOK, [BOOK_V, 1]], [ORRERY, [ORRERY_V, 1]], [ARM, [ARM_V, 1]], [FLAME, [SFLAME_V, 1]],
  [GLOBE, [GLOBE_V, 1]], [LYRE, [LYRE_V, 1]], [VORTEX, [VORTEX_V, 1]], [ROCK, [ROCK_V, 1]], [DISC, [ACC_V, 1]], [SUN, [NSUN_V, 1]], [STAR, [GSTAR_V, 1]], [PILLAR, [PILLAR_V, 1]]]);
const _pk = new WeakMap();
const pv = (key, rows, pal, o = {}) => {
  const T = TWIN.get(rows); if (!T) return one(pv0(key, rows, pal, o));
  let pk = _pk.get(pal); if (!pk) _pk.set(pal, (pk = Object.values(pal).join('')));
  const r = Math.max(rows[0].length, rows.length) * (o.px ?? .06) / 2 * T[1];
  return spv('b08' + key + pk, T[0](pal), { z: o.z, flat: o.flat, opacity: o.opacity ?? 1, r, order: 7 });
};
// a thread of light from a to b (a soft band round a white core, crossed planes), laid along +z and stretched to the length
const THREAD_V = (col) => (B) => B.both(() => { B.seg(-1, 0, 1, 0, .22, .22, col); B.seg(-1, 0, 1, 0, .1, .1, '#ffffff'); });
function thread(c, key, pal, px, a, b, life, o = {}) {
  if (SMOOTH.on) { // (Phase C: a soft beam of light, its ends followed when they move; one draw)
    const A0 = typeof a === 'function' ? a() : a, B0 = typeof b === 'function' ? b() : b; if (!A0 || !B0) return null;
    const mv = typeof a === 'function' || typeof b === 'function', pair = mv ? [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }] : null;
    return glowBeam(c, A0, B0, { color: pal.Y, w: Math.max(.3, px * 6), life: Math.max(.2, life), reach: .06, raw: o.raw, sparks: life > .3, follow: mv ? () => { const A = typeof a === 'function' ? a() : a, B = typeof b === 'function' ? b() : b; if (!A || !B) return null; pair[0].x = A.x; pair[0].y = A.y; pair[0].z = A.z; pair[1].x = B.x; pair[1].y = B.y; pair[1].z = B.z; return pair; } : null });
  }
  const m = spv('thr' + pal.Y, THREAD_V(pal.Y), { z: true, r: 8 * px, opacity: o.opacity ?? .9, order: 7 }), len0 = 16 * px;
  const kit = o.raw ? c.kit.raw : c.kit;
  return kit.add(m, life, (e, k) => {
    const A = typeof a === 'function' ? a() : a, B = typeof b === 'function' ? b() : b; if (!A || !B) return false;
    m.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); m.lookAt(B.x, B.y, B.z);
    m.scale.set(1, 1, Math.max(.05, Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z) / len0));
    fade(m, Math.min(1, e.t / .08) * (k > .75 ? (1 - k) / .25 : 1));
  });
}
// a flat ground band from her along f, its long side along f: a glowing strip, white-hot down its middle
const BAND_V = (col) => (B) => { sq(B, 0, 0, 1, .19, steps(col, 4)[1]); sq(B, 0, 0, 1, .11, col); sq(B, 0, 0, 1, .04, '#fff8e0'); };
function band(c, key, pal, x, z, y, f, len, w, life, o = {}) {
  if (SMOOTH.on) { const dx = Math.sin(f) * len / 2, dz = Math.cos(f) * len / 2; // (Phase C: a soft strip of light laid on the ground)
    return glowBeam(c, { x: x - dx, y: y + .1, z: z - dz }, { x: x + dx, y: y + .1, z: z + dz }, { color: pal.Y, w: w * 1.6, flat: true, life, reach: .12, sparks: false }); }
  const m = spv('bnd' + pal.Y, BAND_V(pal.Y), { flat: true, r: .8, opacity: o.opacity ?? .55, order: 4, lift: 0 });
  m.position.set(x, y + .08, z); m.rotation.y = f - PI / 2; m.scale.set(len / 1.6, 1, w / .3);
  return c.kit.add(m, life, (e, k) => { fade(m, Math.min(1, e.t / .12) * (k > .8 ? (1 - k) / .2 : 1) * (o.pulse ? .75 + .25 * Math.sin(e.t * 16) : 1)); });
}

// ------------------------------------------------------------------------------------------------ small local helpers
const staff = (p) => at(p, p.facing, .55, 1.55); // the tip of her staff, raised
// b03's pooled model drawn in ONE pass: a transparent double-sided material is drawn twice by three.js (its back faces, then its
// front), and a voxel model is a closed box shell, so one pass shows the same (measured: two draws a piece, one with it); its
// group given an order of its own so the batch's pieces sort as one block. CANDIDATE FOR THE KIT: voxel()'s forceSinglePass.
const one = (m) => { if (m) { m.renderOrder = 7; for (const mt of m.userData.mats || []) mt.forceSinglePass = true; } return m; };
// (pv, thread, band: the smooth props above)
// Olympus Fracture's crack of heaven: a jagged gold fissure laid along the line (was two dark crack decals)
const FISSURE_V = (B) => { B.plane('xz'); let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), P = [];
  for (let i = 0; i <= 14; i++) P.push([-1 + i / 7, i % 14 ? (r() - .5) * .16 : 0]); B.bolt(P, .1, '#ffb43a', '#fff8e0', [[3, .18, 1], [7, .15, -1], [10, .2, 1]]); };
function fissure(c, m, y, f, len, life) {
  const q = spv('fissure', FISSURE_V, { lift: 0, order: 4 }); q.position.set(m.x, y + .09, m.z); q.rotation.y = f - PI / 2; q.scale.set(len / 2, 1, 2.4);
  return c.kit.add(q, life, (e, k) => { q.scale.x = len / 2 * Math.min(1, e.t / .18); fade(q, k < .7 ? 1 : (1 - k) / .3); });
}
// a model held where pos() says, facing the camera, scaled by size(t) and faded by op(t) (k: its life's share)
function held(c, obj, life, pos, o = {}) {
  const kit = o.raw ? c.kit.raw : c.kit;
  return kit.add(obj, life, (e, k, dt, cam) => { const P = pos(e.t, k); obj.position.set(P.x, P.y, P.z); if (o.flat) obj.rotation.y = (o.spin || 0) * e.t; else bill(obj, cam);
    if (o.size) obj.scale.setScalar(o.size(e.t, k)); fade(obj, o.op ? o.op(e.t, k) : Math.min(1, e.t / .12) * (k > .8 ? (1 - k) / .2 : 1)); });
}
// crystal shards flung out from P (look only)
function shatter(c, P, n, o = {}) {
  for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(-.3, .3), r = o.r ?? 1.6, b = { x: P.x + Math.sin(a) * r, y: P.y + rnd(-.4, .9), z: P.z + Math.cos(a) * r };
    fly(c, pv(o.key || 'shd', SHARD, o.pal || ARC, { px: o.px ?? .07 }), P, b, o.T ?? .22, { h: .3, stick: .12, spin: 14 }); }
}

// ------------------------------------------------------------------------------------------------ shared sounds
const GLASS = (f, v = .2) => (A, t) => { A.metal(t, f, [1, 2.76, 5.4], [.5, .3, .2], [.25, .18, .1], v * .3); A.nz(t, { type: 'highpass', fc: [[0, 5000], [.2, 9000]], a: .001, d: .18, v }); };
const TICK = (v = .2) => (A, t) => { A.nz(t, { type: 'bandpass', q: 8, f: 3200, a: .001, d: .03, v }); A.tone(t, { w: 'square', f: 1800, a: .001, d: .02, v: v * .2 }); };
const HUM = (f, d, v = .06) => (A, t) => { A.tone(t, { w: 'sine', fc: [[0, f], [d, f * 1.5]], a: d * .4, d, v }); A.tone(t, { w: 'triangle', fc: [[0, f * 2], [d, f * 3]], a: d * .5, d, v: v * .4 }); };

// ------------------------------------------------------------------------------------------------ the skills
export default glowPack({
  // ================================================================ job 4 · Rune Archmage
  // ---- Prism Rupture (STRIKE, 150): a spinning violet prism cut from the air flies at the foe and bursts into shards on it
  'SKL-144': {
    e: { tgt: 'proj', range: 14, speed: 20, cap: 1, los: true, anim: 'cast', dur: .55, el: 'arcane', tags: ['magic', 'projectile', 'single', 'crystal'],
      hits: [{ at: .3, beu: 2.0, travel: true }], cost: 11, cd: 6,
      desc: L('פריזמה סגולה נחצבת מהאוויר, מסתובבת ועפה אל האויב, ומתנפצת עליו לרסיסי קריסטל.', 'A violet prism is cut from the air, spins and flies at the foe, and bursts on it into crystal shards.', 'Un prisma violeta se talla del aire, gira y vuela hacia el enemigo, y estalla sobre él en esquirlas de cristal.') },
    run(c) {
      const p = c.p;
      play('sv4_144_cut', .8);
      const pre = pv('prz', PRISM, ARC, { px: .07 });
      held(c, pre, .3, (t) => { const P = staff(p); return { x: P.x, y: P.y + .35 + t * .4, z: P.z }; }, { size: (t) => .3 + t * 2.3 });
      c.kit.trail(() => (pre.parent ? pre.position : null), { color: '#b08aff', size: .3, life: .18, dur: .3, every: .03 }); // (Phase C: the prism gathers violet light)
      runStd(c, {
        launch(c, from) { const m = pv('prz', PRISM, ARC, { px: .07 }); m.position.set(from.x, from.y + .2, from.z);
          tr(c, () => (m.parent ? m.position : null), { color: '#9a6aff', size: .24, life: .26, dur: .9, every: .012 });
          return c.kit.add(m, 1, (e) => { m.rotation.y = e.t * 16; m.rotation.z = Math.sin(e.t * 9) * .3; }); },
        contact(c, P, foe) {
          const Q = foe ? chest(foe) : { x: P.x, y: P.y + .8, z: P.z };
          fl(c, Q, { color: '#d8c8ff', r: 1.5, life: .18 }); shatter(c, Q, 6); if (SMOOTH.on) glowBurst(c, Q, { color: '#9a6aff', size: 1.3, n: 10, r: 1.5 }); // (Phase C: it bursts in violet light)
          play('sv4_144_burst'); if (foe) c.g.hitstop?.(.03);
        },
      });
    },
    sfx: {
      sv4_144_cut: { rv: .3, f(A, t) { GLASS(1760, .12)(A, t); A.tone(t, { w: 'sine', fc: [[0, 660], [.3, 1320]], a: .05, d: .3, v: .04 }); } },
      sv4_144_burst: { rv: .4, f(A, t) { GLASS(2093, .3)(A, t); GLASS(2637, .2)(A, t + .03); A.crinkle(t, .25, .25, 6000, 1.4); } },
    },
  },

  // ---- Mana Overclock (BUFF, 171): a rune clock opens over her, its hand whirls faster and faster and the clock snaps into her:
  // she casts and strikes 25% faster for 12 s
  'SKL-145': {
    e: { tgt: 'self', anim: 'rise', dur: .7, el: 'arcane', tags: ['buff', 'haste', 'time'], buff: { atkSpeed: .25, dur: 12, group: 'mag_overclock', rank: 1 }, cost: 34, cd: 30,
      desc: L('שעון רונות נפתח מעליך, המחוג שלו מסתובב מהר ומהר יותר והשעון נבלע בך: מהירות ההטלה וההתקפה עולה ב-25% למשך 12 שניות.', 'A rune clock opens over you, its hand whirls faster and faster and the clock snaps into you: your casting and attack speed rise by 25% for 12 s.', 'Un reloj de runas se abre sobre ti, su aguja gira cada vez más rápido y el reloj entra en ti: tu velocidad de lanzamiento y de ataque sube un 25 % durante 12 s.') },
    run(c) {
      const p = c.p;
      play('sv4_145_wind', .8);
      const face = pv('clk', CLOCK, ARC, { px: .1, opacity: .9 }), hand = pv('hnd', HAND, ARC, { px: .1 });
      hand.userData.inner.position.x = 3.5 * .1; // (its pivot at the face's centre)
      const P = (t) => { const b = p.facing + PI; return { x: p.pos.x + Math.sin(b) * .3, y: p.pos.y + 2.5 + Math.min(1, t / .25) * .3, z: p.pos.z + Math.cos(b) * .3 }; };
      const sz = (t) => (t < .25 ? t / .25 : t < .5 ? 1 : Math.max(.05, 1 - (t - .5) / .2));
      held(c, face, .72, P, { size: sz });
      let ang = 0;
      c.kit.add(hand, .72, (e, k, dt, cam) => { const Q = P(e.t); hand.position.set(Q.x, Q.y, Q.z + .01); bill(hand, cam); ang -= dt * (4 + e.t * 40); hand.rotateZ(ang); hand.scale.setScalar(sz(e.t)); fade(hand, Math.min(1, e.t / .1)); });
      for (let i = 0; i < 6; i++) c.at(.06 + i * .07, null, () => play('sv4_145_tick', .5 + i * .08));
      runStd(c, { buffAt: .55, buff(c) {
        fl(c, head(p, 1.4), { color: '#7af0ff', r: 1.6, life: .2 }); c.kit.shock(p.pos, { color: '#9a6aff', r0: .4, r1: 2.4, life: .4 });
        play('sv4_145_snap');
      } });
    },
    sfx: {
      sv4_145_wind: { rv: .4, f: SWELL(220, 660, .5, .04) },
      sv4_145_tick: { rv: .1, f: TICK(.22) },
      sv4_145_snap: { rv: .5, f(A, t) { GLASS(1568, .2)(A, t); CHIME(1175, .05, .4)(A, t + .02); } },
    },
  },

  // ---- Reality Fracture (STRIKE, 156): a tear opens in the air on the foe and hangs still: it cuts every foe beside it, then
  // snaps shut with a second, heavier cut
  'SKL-146': {
    e: { tgt: 'mark', range: 13, radius: 2, cap: 4, los: true, anim: 'prophecy', dur: 1.2, el: 'arcane', tags: ['magic', 'aoe', 'space'],
      hits: [{ at: .45, beu: 1.1, r: 2 }, { at: 1.05, beu: 1.4, r: 2, heavy: true }], cost: 40, cd: 8,
      desc: L('קרע נפתח באוויר על האויב ונשאר תלוי במקומו: הוא חותך כל אויב לידו (2 מטרים, עד 4), ואז נסגר בטריקה במכה שנייה וכבדה יותר.', 'A tear opens in the air on the foe and hangs still: it cuts every foe beside it (2 m, up to 4), then snaps shut with a second, heavier cut.', 'Un desgarro se abre en el aire sobre el enemigo y queda suspendido: corta a cada enemigo a su lado (2 m, hasta 4) y luego se cierra de golpe con un segundo corte más fuerte.') },
    run(c) {
      const p = c.p, g = c.g; let ctr = null;
      play('sv4_146_open', .9);
      c.at(.3, null, () => {
        const t = alive(c.markTgt) ? c.markTgt : null; ctr = t ? { x: t.pos.x, y: t.pos.y, z: t.pos.z } : at(p, p.facing, 8, 0);
        const Y = gy(c, ctr.x, ctr.z, p.pos.y), r = pv('rift', RIFT, ARC, { px: .13, opacity: .95 });
        c.kit.trail(() => (r.parent ? r.position : null), { color: '#8a5aff', size: .55, life: .2, dur: .8, every: .04, jitter: .5 }); if (SMOOTH.on) groundLight(c, { x: ctr.x, y: Y, z: ctr.z }, { color: '#8a5aff', r: 2.4, life: .9, e: .5 }); // (Phase C: the tear glows)
        held(c, r, .9, () => ({ x: ctr.x, y: Y + 1.7, z: ctr.z }), { size: (t) => (t < .15 ? .1 + t / .15 * .9 : t < .7 ? 1 + Math.sin(t * 30) * .02 : Math.max(.02, 1 - (t - .7) / .08)), op: (t) => (t < .78 ? 1 : 0) });
        thread(c, 'rft', BEAMC, .06, staff(p), { x: ctr.x, y: Y + 1.7, z: ctr.z }, .2);
      });
      runStd(c, { impact(c, h, cc, foes) {
        for (const f of foes) fl(c, chest(f), { color: h.heavy ? '#ffffff' : '#b08aff', r: h.heavy ? 1.3 : .9, life: .15 });
        if (h.heavy && ctr) { const Y = gy(c, ctr.x, ctr.z, p.pos.y); fl(c, { x: ctr.x, y: Y + 1.7, z: ctr.z }, { color: '#e8f8ff', r: 2.4, life: .2 }); shatter(c, { x: ctr.x, y: Y + 1.7, z: ctr.z }, 5, { r: 1.4 }); g.shake?.(.15); play('sv4_146_shut'); }
        else play('sv4_146_cut', .8);
      } });
    },
    sfx: {
      sv4_146_open: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 6, fc: [[0, 300], [.4, 2400]], a: .3, d: .4, v: .18 }); A.tone(t, { w: 'sine', fc: [[0, 80], [.5, 40]], a: .1, d: .6, v: .1 }); } },
      sv4_146_cut: { rv: .2, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.1, 9000]], a: .001, d: .1, v: .25 }); } },
      sv4_146_shut: { rv: .5, f(A, t) { BOOM(.5)(A, t); GLASS(1318, .25)(A, t); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 6000], [.2, 400]], a: .001, d: .22, v: .3 }); } },
    },
  },

  // ---- Runic Gravity (CONTROL, 163): a violet rune wheel turns on the ground where she points; a heavy cyan rune falls into its
  // middle, dragging every foe inside to the centre, and they are held there for a second (a light blow)
  'SKL-147': {
    e: { tgt: 'point', range: 12, radius: 4.5, cap: 8, los: true, tele: true, anim: 'slam', dur: .9, el: 'arcane', tags: ['magic', 'control', 'pull', 'aoe'],
      hits: [{ at: .7, beu: 1.2 }], cc: [{ k: 'root', dur: 1, elite: .5, boss: 0 }], cost: 36, cd: 10,
      desc: L('גלגל רונות סגול מסתובב על הקרקע במקום שבחרת. רונה כבדה נופלת למרכזו וגוררת אליו כל אויב בתוכו (4.5 מטרים, עד 8), והם מוחזקים שם לשנייה אחת. מכה קלה.', 'A violet rune wheel turns on the ground where you choose. A heavy rune falls into its middle and drags every foe inside (4.5 m, up to 8) to the centre, where they are held for a second. A light blow.', 'Una rueda de runas violeta gira en el suelo donde eliges. Una runa pesada cae en su centro y arrastra a cada enemigo dentro (4,5 m, hasta 8) hacia el centro, donde quedan sujetos un segundo. Un golpe ligero.') },
    run(c) {
      const p = c.p, g = c.g, R = c.e.radius;
      play('sv4_147_turn', .8);
      runStd(c, {
        telegraph(c, pt, life) {
          const Y = gy(c, pt.x, pt.z, p.pos.y), w = pv('whl', WHEEL, ARC, { flat: true, px: .32, opacity: .8 });
          held(c, w, 1.05, (t) => ({ x: pt.x, y: Y + .12, z: pt.z }), { flat: true, spin: 0, size: (t) => Math.min(1, .3 + t / .3 * .7), op: (t, k) => .8 * Math.min(1, t / .15) * (k > .8 ? (1 - k) / .2 : 1) });
          let spin = 0; c.kit.add(null, 1.05, (e, k, dt) => { spin += dt * (1 + e.t * 9); w.rotation.y = spin; });
          const rune = pv('rgr', RUNE, ARC, { px: .13 });
          held(c, rune, .62, (t) => ({ x: pt.x, y: Y + 6 - Math.min(1, t / .55) ** 2 * 5.4, z: pt.z }), { size: (t) => 1.2 + t * .6 });
          c.at(.55, null, () => { const fs = c.core.targets({ kind: 'circle', x: pt.x, z: pt.z, r: R, cap: c.e.cap }); pull(c, fs, pt, { amt: R });
            for (const f of fs) fl(c, chest(f), { color: '#b08aff', r: 1, life: .2 });
            c.kit.shock(pt, { color: '#7af0ff', r0: R + .5, r1: .3, life: .35 }); play('sv4_147_drag'); });
          void life;
        },
        impact(c, h, ctr, foes) {
          fl(c, { x: ctr.x, y: gy(c, ctr.x, ctr.z, p.pos.y) + .6, z: ctr.z }, { color: '#d8c8ff', r: 2.2, life: .2 });
          g.shake?.(.2); play('sv4_147_slam');
        },
      });
    },
    sfx: {
      sv4_147_turn: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 70], [.6, 140]], a: .2, d: .6, v: .05, filt: ['lowpass', 500] }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 200], [.6, 900]], a: .3, d: .5, v: .1 }); } },
      sv4_147_drag: { rv: .3, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 220], [.3, 55]], a: .01, d: .3, v: .2 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .3, v: .4 }); } },
      sv4_147_slam: { rv: .4, f(A, t) { BOOM(.7)(A, t); A.metal(t, 330, [1, 2.4, 3.9], [.3, .2, .1], [.6, .4, .3], .1); } },
    },
  },

  // ---- Timeglass Mark (DEBUFF, 180): a violet hourglass turns over above the foe: it is marked (takes more damage) while the sand
  // runs, and when the last grain falls (4 s) the glass shatters in a late blow on it and the foes beside it
  'SKL-150': {
    e: { tgt: 'mark', range: 16, cap: 1, los: true, anim: 'gaze', dur: .6, el: 'arcane', tags: ['magic', 'mark', 'delayed', 'single'],
      hits: [{ at: .4, beu: .5 }], cc: [{ k: 'mark', dur: 4 }], burst: { after: 4, beu: 2.2, r: 2.5, cap: 5 }, cost: 40, cd: 12,
      desc: L('שעון חול סגול מתהפך מעל האויב: כל עוד החול זורם הוא מסומן ומקבל יותר נזק, וכשהגרגר האחרון נופל (4 שניות) הזכוכית מתנפצת במכה מאוחרת עליו ועל האויבים לידו (2.5 מטרים, עד 5).', 'A violet hourglass turns over above the foe: while its sand runs the foe is marked and takes more damage, and when the last grain falls (4 s) the glass shatters in a late blow on it and the foes beside it (2.5 m, up to 5).', 'Un reloj de arena violeta se da la vuelta sobre el enemigo: mientras corre la arena queda marcado y recibe más daño, y cuando cae el último grano (4 s) el cristal estalla en un golpe tardío sobre él y los enemigos a su lado (2,5 m, hasta 5).') },
    run(c) {
      const p = c.p, g = c.g, B = c.e.burst;
      play('sv4_150_turn', .8);
      c.at(.2, null, () => { const t = alive(c.markTgt) ? chest(c.markTgt) : at(p, p.facing, 10, 1.2); thread(c, 'tgm', BEAMV, .05, staff(p), t, .25); });
      runStd(c, { impact(c, h, ctr, foes) {
        const f = foes[0]; if (!f) return;
        fl(c, chest(f), { color: '#b08aff', r: 1, life: .16 });
        const gl = pv('hgl', HOURGLASS, HOURGLASS_PAL, { px: SMOOTH.on ? .2 : .12 });
        halo(c, () => (gl.parent ? gl.position : null), { color: '#8a5aff', size: 1.9, dur: B.after + .1 }).launched = true; // (Phase C: the glass glows over its foe)
        overFoe(c, f, gl, B.after + .1, { y: SMOOTH.on ? 1.7 : .8 }); // (Phase C: above the foe's health bar, clear of it)
        let flipped = 0;
        c.kit.add(null, B.after, (e) => { gl.rotation.z = e.t < .3 ? PI * (1 - e.t / .3) : 0; gl.scale.set(1, 1 - Math.sin(e.t * 2) * .03, 1); if (e.t > B.after - .9 && flipped++ % 9 === 0) play('sv4_145_tick', .35); }).launched = true;
        const ent = c.kit.add(null, B.after + .1, (e) => {
          if (e.t < B.after) return; if (!alive(f)) return false;
          const set = c.set('glass');
          c.core.strike(c, f, B.beu, { set, heavy: true, from: f.pos });
          for (const x of c.core.targets({ kind: 'circle', x: f.pos.x, z: f.pos.z, r: B.r, cap: B.cap - 1, not: new Set([f]), los: { x: f.pos.x, z: f.pos.z } })) c.core.strike(c, x, B.beu, { set, from: f.pos });
          const Q = chest(f); fl(c, Q, { color: '#e8f8ff', r: 2.4, life: .24 }); shatter(c, { x: Q.x, y: Q.y + 1, z: Q.z }, 6, { r: 1.8 });
          c.kit.shock(f.pos, { color: '#9a6aff', r0: .5, r1: B.r + .4, life: .4 });
          if (SMOOTH.on) glowBurst(c, { x: Q.x, y: Q.y + 1, z: Q.z }, { color: '#8a5aff', size: 1.6, n: 12, r: 2.2 }); // (Phase C: the glass breaks in violet light)
          g.shake?.(.2); play('sv4_150_burst'); return false;
        });
        ent.launched = true; c.finish(c.t + B.after + .4);
      } });
    },
    sfx: {
      sv4_150_turn: { rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 5, fc: [[0, 4000], [.5, 2000]], a: .1, d: .5, v: .08 }); CHIME(784, .04, .5)(A, t); } },
      sv4_150_burst: { rv: .5, f(A, t) { GLASS(1760, .3)(A, t); BOOM(.5)(A, t); A.crinkle(t + .02, .3, .3, 5000, 1.2); } },
    },
  },

  // ---- Crystal Barrage (AOE, 188): crystal javelins are cut in the air behind her and hurled over her head onto the circle she
  // chooses in four quick volleys; every foe inside is struck by each volley
  'SKL-148': {
    e: { tgt: 'point', range: 14, radius: 3.5, cap: 8, los: true, tele: true, anim: 'throw', dur: 1.3, el: 'arcane', tags: ['magic', 'aoe', 'crystal', 'barrage'],
      hits: [{ at: .6, beu: .7, n: 4, every: .16 }], cost: 42, cd: 10,
      desc: L('כידוני קריסטל נחצבים באוויר מאחוריך ומושלכים מעל ראשך אל המעגל שבחרת בארבעה מטחים מהירים: כל אויב בתוכו (3.5 מטרים, עד 8) נפגע מכל מטח.', 'Crystal javelins are cut in the air behind you and hurled over your head onto the circle you choose in four quick volleys: every foe inside (3.5 m, up to 8) is struck by each volley.', 'Jabalinas de cristal se tallan en el aire tras de ti y se lanzan sobre tu cabeza al círculo que eliges en cuatro andanadas rápidas: cada enemigo dentro (3,5 m, hasta 8) recibe cada andanada.') },
    run(c) {
      const p = c.p, R = c.e.radius, h = c.e.hits[0];
      play('sv4_148_form', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: R, life: life + .5, color: '#9a6aff' }); },
        impact(c, hh, ctr, foes, i) { for (const f of foes) fl(c, chest(f), { color: '#d8c8ff', r: .8, life: .12 }); c.kit.shock(ctr, { color: '#7af0ff', r0: .5, r1: R, life: .25 }); play('sv4_148_hit', .6 + i * .1); },
      });
      for (let i = 0; i < h.n; i++) {
        const T = h.at + i * h.every - .2;
        c.at(T, null, () => {
          const ctr = c.point; if (!ctr) return;
          for (let j = 0; j < 2; j++) { const b = p.facing + PI + (j ? .5 : -.5), a = { x: p.pos.x + Math.sin(b) * 1.1, y: p.pos.y + 3 + i * .15, z: p.pos.z + Math.cos(b) * 1.1 }, q = inCircle(c, ctr, R * .8);
            fly(c, pv('jav', JAVELIN, ARC, { z: true, px: .14 }), a, { x: q.x, y: q.y + .3, z: q.z }, .2, { h: 1.2, stick: .2 }); }
          play('sv4_148_throw', .5);
        });
      }
    },
    sfx: {
      sv4_148_form: { rv: .4, f(A, t) { for (let i = 0; i < 4; i++) GLASS(1318 + i * 220, .08)(A, t + i * .1); } },
      sv4_148_throw: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 1200], [.15, 3000]], a: .01, d: .14, v: .2 }); } },
      sv4_148_hit: { rv: .3, f(A, t) { GLASS(2349, .2)(A, t); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .08, v: .3 }); } },
    },
  },

  // ---- Echo Chamber (AOE, 194): a hexagonal crystal chamber closes over the circle she chooses with a blow on everyone inside;
  // for 6 s each of her blows on a foe inside rings again at 35% (8 echoes at most)
  'SKL-149': {
    e: { tgt: 'point', range: 12, radius: 4, cap: 8, los: true, anim: 'wave', dur: .8, el: 'arcane', tags: ['magic', 'aoe', 'field', 'echo'],
      hits: [{ at: .5, beu: 1.2 }], field: 6, echoes: 8, cost: 48, cd: 18,
      desc: L('חדר קריסטל משושה נסגר מעל המעגל שבחרת במכה על כל מי שבתוכו (4 מטרים, עד 8). במשך 6 שניות כל מכה שלך על אויב בתוכו מהדהדת שוב ב-35% מכוחה (עד 8 הדים).', 'A hexagonal crystal chamber closes over the circle you choose with a blow on everyone inside (4 m, up to 8). For 6 s each of your blows on a foe inside rings again at 35% of its strength (8 echoes at most).', 'Una cámara de cristal hexagonal se cierra sobre el círculo que eliges con un golpe a todos los que están dentro (4 m, hasta 8). Durante 6 s cada golpe tuyo sobre un enemigo dentro resuena de nuevo con el 35 % de su fuerza (8 ecos como máximo).') },
    run(c) {
      const p = c.p, g = c.g, R = c.e.radius, F = c.e.field;
      play('sv4_149_rise', .8);
      runStd(c, { impact(c, h, ctr, foes) {
        for (const f of foes) fl(c, chest(f), { color: '#b0f4ff', r: .9, life: .15 });
        install(g); ST.echo = { x: ctr.x, z: ctr.z, r: R, until: now(g) + F, left: c.e.echoes };
        const Y = gy(c, ctr.x, ctr.z, p.pos.y), dome = pv('hex', HEX, ARC, { px: .34, opacity: .55 });
        held(c, dome, F, () => ({ x: ctr.x, y: Y + 2.2, z: ctr.z }), { size: (t) => (t < .2 ? .2 + t * 4 : 1 + Math.sin(t * 5) * .015), op: (t, k) => .55 * Math.min(1, t / .15) * (k > .92 ? (1 - k) / .08 : 1) * (ST.echo && ST.echo.left > 0 ? 1 : .4) }).launched = true;
        if (SMOOTH.on) { let nx = 0; c.kit.add(null, F, (e) => { if (e.t < nx) return; nx = e.t + .9; glowRing(c, ctr, { color: '#7af0ff', r0: R * .82, r: R, life: .8, e: ST.echo && ST.echo.left > 0 ? .7 : .3 }); }).launched = true; } // (Phase C: its edge breathes soft light, no decal draw)
        else { const gm = c.kit.groundMark(ctr, { kind: 'sigil', r: R, color: '#7af0ff', life: F, grow: .04, fade: .08, opacity: .5 }); gm.launched = true; }
        c.kit.wall(ctr, { color: '#9a6aff', r0: R, r1: R + .3, h: 1.4, layers: 3, life: .5 });
        c.finish(c.t + F + .1); play('sv4_149_close');
      } });
    },
    sfx: {
      sv4_149_rise: { rv: .5, f: HUM(330, .5, .05) },
      sv4_149_close: { rv: 1, f(A, t) { GLASS(1046, .25)(A, t); GLASS(1046, .12)(A, t + .18); GLASS(1046, .06)(A, t + .36); } },
      sv4_149_echo: { rv: .6, f(A, t) { GLASS(1568, .1)(A, t); GLASS(1568, .05)(A, t + .12); } },
    },
  },

  // ---- Codex Unbound (ULTIMATE IV, 199): the celestial codex of runes rises over her and opens; its pages write three rune
  // circles into the ground she chooses, which flare in turn, then the whole spell array fires as one violet column
  'SKL-151': {
    e: { tgt: 'point', range: 16, radius: 5.5, cap: 10, los: true, tele: true, anim: 'ult', dur: 2.7, el: 'arcane', tags: ['magic', 'aoe', 'ultimate', 'runes'], ult: true,
      hits: [{ at: 1.25, beu: .8, n: 3, every: .35 }, { at: 2.25, beu: 1.9, heavy: true }], cc: [{ k: 'stagger', dur: .8, elite: .5, boss: 0 }], cost: 250, cd: 110,
      desc: L('ספר הרונות השמימי עולה מעליך ונפתח. דפיו כותבים שלושה מעגלי רונות בקרקע שבחרת, שמתלקחים בזה אחר זה, ואז כל מערך הלחשים יורה כעמוד אור סגול אחד: כל אויב בתוכו (5.5 מטרים, עד 10) נפגע מכל אחד.', 'The celestial codex of runes rises over you and opens. Its pages write three rune circles into the ground you choose, which flare in turn, then the whole spell array fires as one violet column: every foe inside (5.5 m, up to 10) is struck by each.', 'El códice celeste de runas se alza sobre ti y se abre. Sus páginas escriben tres círculos de runas en el suelo que eliges, que se encienden uno tras otro, y luego toda la matriz de hechizos dispara como una sola columna violeta: cada enemigo dentro (5,5 m, hasta 10) recibe cada golpe.') },
    run(c) {
      const p = c.p, g = c.g, R = c.e.radius, spots = [];
      play('sv4_151_rise', 1);
      const book = pv('cdx', BOOK, ARC, { px: .13 });
      halo(c, () => (book.parent ? book.position : null), { color: '#8a5aff', size: 2.6, dur: 2.5, jitter: .5 }); // (Phase C: the codex haloed in violet light)
      held(c, book, 2.55, (t) => ({ x: p.pos.x, y: p.pos.y + 2.6 + Math.min(1, t / .5) * 1.1 + Math.sin(t * 3) * .06, z: p.pos.z }),
        { size: (t) => Math.min(1, .2 + t / .5 * .8), op: (t, k) => Math.min(1, t / .2) * (k > .9 ? (1 - k) / .1 : 1) });
      c.kit.add(null, .5, (e) => { book.scale.x *= Math.min(1, .08 + e.t / .5); }); // (it opens: its width from shut to full)
      c.at(.55, null, () => play('sv4_151_pages'));
      runStd(c, {
        telegraph(c, pt, life) {
          c.kit.telegraph(pt, { r: R, life: life + 1.1, color: '#9a6aff' });
          for (let i = 0; i < 3; i++) { const a = c.origin.f + i * TAU / 3, s = { x: pt.x + Math.sin(a) * R * .5, z: pt.z + Math.cos(a) * R * .5 }; s.y = gy(c, s.x, s.z, p.pos.y); spots.push(s);
            c.at(.75 + i * .12, null, () => { const w = pv('cwh', WHEEL, ARC, { flat: true, px: .15, opacity: .85 }); held(c, w, 1.44 - i * .12, () => ({ x: s.x, y: s.y + .1, z: s.z }), { flat: true, spin: 1.5 + i, size: (t) => Math.min(1, t / .25), op: (t, k) => .85 * (k > .85 ? (1 - k) / .15 : 1) });
              fl(c, { x: s.x, y: s.y + .4, z: s.z }, { color: '#7af0ff', r: 1.4, life: .18 }); play('sv4_151_write', .6); }); }
        },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) { const s = spots[i % 3]; if (s) { fl(c, { x: s.x, y: s.y + .8, z: s.z }, { color: '#d8c8ff', r: 2, life: .2 }); c.kit.shock(s, { color: '#7af0ff', r0: .4, r1: 2.4, life: .3 }); }
            for (const f of foes) fl(c, chest(f), { color: '#b08aff', r: .9, life: .14 }); play('sv4_151_flare', .7 + i * .1); return; }
          const Y = gy(c, ctr.x, ctr.z, p.pos.y);
          if (SMOOTH.on) column(c, { x: ctr.x, y: Y, z: ctr.z }, 6.4, { color: '#9a6aff', w: 1.4, life: .6, n: 12, up: 14 }); // (Phase C: a column of soft violet light)
          else { const col = pv('cpl', PILLAR, { Y: '#9a6aff', W: '#f0fcff' }, { px: .4 }); held(c, col, .6, () => ({ x: ctr.x, y: Y + 3.2, z: ctr.z }), { size: (t, k) => 1 - k * .3, op: (t, k) => (k > .4 ? (1 - k) / .6 : 1) }); }
          const big = pv('cwh2', WHEEL, ARC, { flat: true, px: .4, opacity: .9 }); held(c, big, .6, () => ({ x: ctr.x, y: Y + .12, z: ctr.z }), { flat: true, spin: 4, size: (t) => .6 + t, op: (t, k) => .9 * (1 - k) });
          c.kit.shock(ctr, { color: '#d8c8ff', r0: 1, r1: R + 1.2, life: .5 }); burst(c, { x: ctr.x, y: Y + 2.4, z: ctr.z }, { col: '#b08aff', r: 5.5, life: .5, n: 16, order: 7 });
          for (const f of foes) fl(c, chest(f), { color: '#ffffff', r: 1.3, life: .18 });
          g.flash?.(.12, '#d8c8ff'); g.shake?.(.5); g.hitstop?.(.07); play('sv4_151_fire');
        },
      });
    },
    sfx: {
      sv4_151_rise: { rv: 1, f(A, t) { HUM(110, 1, .06)(A, t); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 400], [1, 1600]], a: .6, d: .9, v: .06 }); } },
      sv4_151_pages: { rv: .3, f(A, t) { for (let i = 0; i < 5; i++) A.nz(t + i * .06, { type: 'bandpass', q: 2, f: 2600 + i * 200, a: .005, d: .05, v: .18 }); } },
      sv4_151_write: { rv: .4, f(A, t) { CHIME(1175, .04, .4)(A, t); A.nz(t, { type: 'highpass', f: 5000, a: .02, d: .2, v: .05 }); } },
      sv4_151_flare: { rv: .4, f(A, t) { GLASS(1568, .18)(A, t); A.tone(t, { w: 'sine', fc: [[0, 440], [.2, 220]], d: .2, v: .1 }); } },
      sv4_151_fire: { rv: 1, f(A, t) { BOOM(1)(A, t); A.tone(t, { w: 'sawtooth', fc: [[0, 220], [.8, 110]], a: .005, d: .8, v: .06, filt: ['lowpass', 1400] }); GLASS(1046, .3)(A, t + .02); } },
    },
  },

  // ================================================================ job 5 · Lord of Creation
  // ---- Genesis Ray (STRIKE, 200): a narrow ray of creation from her staff; light stars bloom along it as it burns (four pulses
  // on the first foes in its line)
  'SKL-152': {
    e: { tgt: 'line', range: 18, width: 1.4, cap: 4, los: true, anim: 'charge', dur: .9, el: 'light', tags: ['magic', 'beam', 'line'],
      hits: [{ at: .45, beu: .6, n: 4, every: .1 }], cost: 12, cd: 8,
      desc: L('קרן בריאה צרה יוצאת מהמטה שלך, וכוכבים קטנים פורחים לאורכה בזמן שהיא בוערת: ארבעה פעימות על האויבים הראשונים בקו (18 מטרים, עד 4).', 'A narrow ray of creation leaves your staff, and small stars bloom along it as it burns: four pulses on the first foes in its line (18 m, up to 4).', 'Un estrecho rayo de creación sale de tu bastón y pequeñas estrellas florecen a lo largo de él mientras arde: cuatro pulsos sobre los primeros enemigos de su línea (18 m, hasta 4).') },
    run(c) {
      const p = c.p, o = c.origin, h = c.e.hits[0], len = c.e.range;
      play('sv4_152_gather', .8);
      c.kit.core(staff(p), { color: '#fff0b0', r: .16, life: .42 });
      c.at(.4, null, () => {
        const A = staff(p), B = at(p, o.f, len, 1.2), life = h.n * h.every + .25;
        thread(c, 'grg', BEAMG, .24, A, B, life); if (!SMOOTH.on) thread(c, 'grw', BEAMW, .1, A, B, life); // (Phase C: one soft beam, its own white-hot core)
        for (let i = 0; i < 4; i++) { const d = 3 + i * 3.6, P = at(p, o.f, d, 1.2 + rnd(-.2, .3));
          if (SMOOTH.on) { glowDot(c, P, { color: '#ffe070', size: 1.3, life: .4, flare: true, delay: .03 + i * .07 }); continue; } // (stars of light along it)
          c.at(.43 + i * .07, null, () => held(c, pv('gst', STAR, GSTAR, { px: .15 }), .4, () => P, { size: (t) => .3 + Math.sin(Math.min(1, t / .4) * PI) * 1.2 })); }
        play('sv4_152_ray');
      });
      runStd(c, { impact(c, hh, ctr, foes) { for (const f of foes) fl(c, chest(f), { color: '#fff4c0', r: 1, life: .1 }); } });
    },
    sfx: {
      sv4_152_gather: { rv: .4, f: HUM(392, .4, .05) },
      sv4_152_ray: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 880], [.5, 1760]], a: .01, d: .5, v: .04, filt: ['lowpass', 3000] }); A.nz(t, { type: 'bandpass', q: 2, f: 4000, a: .01, d: .5, v: .1 }); for (let i = 0; i < 4; i++) CHIME(1568 + i * 196, .025, .3)(A, t + .03 + i * .07); } },
    },
  },

  // ---- Starfire Crown (BUFF, 221): five tall star flames light one by one in a ring over her head, then sink onto it as a
  // crown: her power +20% and her critical chance +10% for 15 s
  'SKL-153': {
    e: { tgt: 'self', anim: 'fate', dur: .8, el: 'light', tags: ['buff', 'power', 'crit'], buff: { power: .2, crit: .1, dur: 15, group: 'mag_starfire', rank: 1 }, cost: 40, cd: 36,
      desc: L('חמש להבות כוכב גבוהות נדלקות בזו אחר זו בטבעת מעל ראשך ושוקעות עליו ככתר: כוח ההתקפה עולה ב-20% וסיכוי המכה הקריטית ב-10% למשך 15 שניות.', 'Five tall star flames light one by one in a ring over your head, then sink onto it as a crown: your attack power rises by 20% and your critical chance by 10% for 15 s.', 'Cinco altas llamas de estrella se encienden una tras otra en un anillo sobre tu cabeza y luego se posan en ella como una corona: tu poder de ataque sube un 20 % y tu probabilidad de crítico un 10 % durante 15 s.') },
    run(c) {
      const p = c.p, N = 5;
      for (let j = 0; j < N; j++) {
        c.at(j * .07, null, () => { play('sv4_153_light', .5 + j * .1);
          const m = pv('sfl', FLAME, FLAME_PAL, { px: .12 }), t0 = j * .07;
          held(c, m, .82 - t0, (t) => { const T = t + t0, a = p.facing + j * TAU / N + T * 1.6, sink = Math.max(0, (T - .5) / .25), r = .75 - sink * .45;
            return { x: p.pos.x + Math.sin(a) * r * 1.3, y: p.pos.y + 3 - sink * .9 + Math.sin(T * 12 + j) * .04, z: p.pos.z + Math.cos(a) * r }; },
          { size: (t) => Math.min(1, t / .12) * (1 + Math.sin(t * 24 + j) * .08) * (1 - Math.max(0, (t + t0 - .6) / .22) * .5) }); });
      }
      runStd(c, { buffAt: .62, buff(c) {
        fl(c, head(p, 2.05), { color: '#fff6d8', r: 1.8, life: .22 }); c.kit.shock(p.pos, { color: '#ffd24a', r0: .4, r1: 2.6, life: .4 });
        play('sv4_153_crown');
      } });
    },
    sfx: {
      sv4_153_light: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1500], [.15, 4500]], a: .01, d: .15, v: .12 }); } },
      sv4_153_crown: { rv: .8, f(A, t) { for (const [i, f] of [523, 659, 784, 1047, 1319].entries()) CHIME(f, .035, .7)(A, t + i * .03); } },
    },
  },

  // ---- Olympus Fracture (STRIKE, 206): a crack of heaven opens along the ground from her feet, gold light under it; then the
  // light breaks up out of it in columns (two blows on every foe along it)
  'SKL-154': {
    e: { tgt: 'line', range: 13, width: 2.4, cap: 6, los: true, anim: 'smash', dur: 1, el: 'light', tags: ['magic', 'line', 'earth'],
      hits: [{ at: .45, beu: 1.0 }, { at: .85, beu: 1.6, heavy: true }], cc: [{ k: 'stagger', dur: .4, elite: .5, boss: 0 }], cost: 46, cd: 10,
      desc: L('סדק של שמיים נפתח לאורך הקרקע מרגלייך, ואור זהב מתחתיו; ואז האור פורץ ממנו בעמודים: שתי מכות על כל אויב לאורכו (13 מטרים, עד 6).', 'A crack of heaven opens along the ground from your feet, gold light beneath it; then the light breaks out of it in columns: two blows on every foe along it (13 m, up to 6).', 'Una grieta del cielo se abre a lo largo del suelo desde tus pies, con luz de oro debajo; luego la luz brota de ella en columnas: dos golpes a cada enemigo a lo largo (13 m, hasta 6).') },
    run(c) {
      const p = c.p, g = c.g, o = c.origin, len = c.e.range, Y0 = p.pos.y;
      play('sv4_154_crack', .9);
      c.at(.25, null, () => { const m = at(p, o.f, len / 2, 0); band(c, 'olf', { Y: '#ffd24a' }, m.x, m.z, gy(c, m.x, m.z, Y0), o.f, len, .5, 1.2, { opacity: .85, pulse: true });
        fissure(c, m, gy(c, m.x, m.z, Y0), o.f, len * .95, 1.3); });
      runStd(c, { impact(c, h, ctr, foes) {
        for (const f of foes) fl(c, chest(f), { color: h.heavy ? '#ffffff' : '#ffe9a0', r: h.heavy ? 1.2 : .8, life: .14 });
        if (!h.heavy) { play('sv4_154_glow', .7); return; }
        for (let i = 0; i < 4; i++) { const P = at(p, o.f, 2 + i * 3.3, 0); P.y = gy(c, P.x, P.z, Y0);
          if (SMOOTH.on) { column(c, P, 2.8, { color: '#ffd24a', w: .55, life: .4, delay: i * .04, n: 7, up: 5 }); continue; } // (Phase C: columns of gold light)
          c.at(c.t + i * .04, null, () => held(c, pv('olp', PILLAR, { Y: '#ffd24a', W: '#fffbe8' }, { px: .16 }), .4, () => ({ x: P.x, y: P.y + 1.3 + i * .02, z: P.z }), { size: (t, k) => .4 + Math.min(1, t / .06) * .8 * (1 - k * .5), op: (t, k) => (k > .5 ? (1 - k) / .5 : 1) })); }
        g.shake?.(.3); g.hitstop?.(.04); play('sv4_154_burst');
      } });
    },
    sfx: {
      sv4_154_crack: { rv: .4, f(A, t) { A.crk(t + .2, .4, [80, 20], .3, 2200); A.nz(t + .2, { buf: 'brown', type: 'lowpass', f: 500, d: .4, v: .5 }); } },
      sv4_154_glow: { rv: .3, f: HUM(523, .3, .05) },
      sv4_154_burst: { rv: .6, f(A, t) { BOOM(.7)(A, t); for (let i = 0; i < 4; i++) CHIME(784 + i * 131, .03, .4)(A, t + i * .04); } },
    },
  },

  // ---- Celestial Engine (STRIKE, 213): a brass-gold orrery is set turning on the ground where she points; it stays there, and
  // its three planets fire a thin white-gold ray each in turn at the foe nearest it (7 rays in 3 s)
  'SKL-155': {
    e: { tgt: 'point', range: 8, radius: 7, cap: 1, los: true, anim: 'summon', dur: 3.4, el: 'celestial', tags: ['magic', 'construct', 'single'],
      hits: [{ at: .7, beu: .42, n: 7, every: .42 }], cost: 44, cd: 12,
      desc: L('אורררי של פליז וזהב מוצב ומסתובב על הקרקע במקום שבחרת. הוא נשאר שם, ושלושת כוכבי הלכת שלו יורים בזה אחר זה קרן דקה של לבן וזהב אל האויב הקרוב אליו ביותר (7 מטרים): 7 קרניים ב-3 שניות.', 'A brass-gold orrery is set turning on the ground where you choose. It stays there, and its three planets fire a thin white-gold ray each in turn at the foe nearest it (7 m): 7 rays in 3 s.', 'Un planetario de latón y oro se pone a girar en el suelo donde eliges. Se queda allí, y sus tres planetas disparan por turnos un fino rayo blanco y dorado al enemigo más cercano (7 m): 7 rayos en 3 s.') },
    run(c) {
      const p = c.p, h = c.e.hits[0], life = h.at + h.n * h.every + .1, pl = [];
      play('sv4_155_set', .8);
      let C = null;
      c.at(.25, null, () => {
        const pt = c.point || at(p, p.facing, 6, 0); C = { x: pt.x, y: gy(c, pt.x, pt.z, p.pos.y) + 1.3, z: pt.z };
        c.kit.shock({ x: C.x, y: C.y - 1.3, z: C.z }, { color: '#ffd24a', r0: .3, r1: 2, life: .35 });
        const orr = pv('orr', ORRERY, GEN, { flat: true, px: .14, opacity: .95 });
        held(c, orr, life, () => C, { flat: true, spin: -.6, size: (t) => Math.min(1, t / .3), op: (t, k) => .95 * (k > .93 ? (1 - k) / .07 : 1) });
        const arm = pv('oarm', ARM, ARM_PAL, { flat: true, px: .14 }), W = 1.4; let sy = 0;
        for (let j = 0; j < 3; j++) pl[j] = { x: 0, y: 0, z: 0 };
        held(c, arm, life, () => ({ x: C.x, y: C.y + .1, z: C.z }), { flat: true, spin: W, size: (t) => Math.min(1, t / .3) });
        c.kit.add(null, life, (e) => { sy = Math.min(1, e.t / .3); const s = arm.rotation.y, cs = Math.cos(s), sn = Math.sin(s); // (where each planet is now, for its ray)
          for (let j = 0; j < 3; j++) { const r = ORB_R[j] * .14 * sy, x = r * Math.cos(ORB_A[j]), z = -r * Math.sin(ORB_A[j]); pl[j].x = C.x + x * cs + z * sn; pl[j].y = C.y + .2; pl[j].z = C.z - x * sn + z * cs; } });
      });
      runStd(c, { impact(c, hh, ctr, foes, i) {
        const f = foes[0], s = pl[i % 3]; if (!f || !s || !C) return;
        const P = { x: s.x, y: s.y, z: s.z }; thread(c, 'cer', BEAMW, .05, P, chest(f), .16);
        play('sv4_155_ray', .5 + (i % 3) * .1);
      } });
    },
    sfx: {
      sv4_155_set: { rv: .5, f(A, t) { A.metal(t, 392, [1, 2.01, 3], [.4, .2, .1], [.8, .5, .3], .12); for (let i = 0; i < 3; i++) TICK(.15)(A, t + .2 + i * .1); } },
      sv4_155_ray: { rv: .2, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 1760], [.1, 1320]], a: .002, d: .12, v: .05 }); A.nz(t, { type: 'highpass', f: 6000, a: .001, d: .08, v: .08 }); } },
    },
  },

  // ---- Creation Ward (BUFF, 230): a sphere of the first stars closes round her and a gold seal is set beneath her: a shell absorbs
  // damage worth 12% of her health and she takes 20% less damage for 10 s
  'SKL-156': {
    e: { tgt: 'self', anim: 'aegis', dur: .7, el: 'light', tags: ['buff', 'guard', 'shield'], buff: { guard: .2, dur: 10, group: 'mag_creation_ward', rank: 1 }, cost: 46, cd: 36,
      desc: L('כדור של הכוכבים הראשונים נסגר סביבך וחותם זהב נחרט מתחת לרגליים: מגן בולע נזק של 12% מהבריאות שלך, והנזק שאתה מקבל קטן ב-20% למשך 10 שניות.', 'A sphere of the first stars closes round you and a gold seal is set beneath your feet: a shell absorbs damage worth 12% of your health, and you take 20% less damage for 10 s.', 'Una esfera de las primeras estrellas se cierra a tu alrededor y un sello de oro se graba bajo tus pies: un caparazón absorbe daño por el 12 % de tu salud y recibes un 20 % menos de daño durante 10 s.') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_156_form', .8);
      const gl = pv('glb', GLOBE, GEN, { px: .19, opacity: .8 });
      held(c, gl, .75, () => ({ x: p.pos.x, y: p.pos.y + 1.05, z: p.pos.z }), { size: (t) => (t < .35 ? 1.8 - t / .35 * .8 : 1 + (t - .35) * .2), op: (t, k) => .8 * Math.min(1, t / .1) * (k > .7 ? (1 - k) / .3 : 1) });
      runStd(c, { buffAt: .38, buff(c) {
        shield(g, { pct: .12, time: 10 });
        c.kit.groundMark(p.pos, { kind: 'shield', r: 1.8, color: '#ffd24a', life: 1.1, grow: .25 });
        fl(c, head(p, 1.1), { color: '#fff6d8', r: 2, life: .2 }); play('sv4_156_seal');
      } });
    },
    sfx: {
      sv4_156_form: { rv: .6, f(A, t) { for (let i = 0; i < 6; i++) CHIME(1047 * 2 ** (i / 12 * 2), .02, .3)(A, t + i * .05); } },
      sv4_156_seal: { rv: .6, f(A, t) { A.metal(t, 523, [1, 2.01, 3.4], [.4, .25, .1], [.9, .6, .3], .1); A.tone(t, { w: 'triangle', fc: [[0, 392], [.5, 523]], a: .05, d: .5, v: .06 }); } },
    },
  },

  // ---- Mythic Resonance (BUFF, 238): a golden lyre sounds over her head and its notes ring out in circles: for 12 s each spell
  // unlike the one before it strengthens her blows a step (+6%, up to +30%); casting the same spell twice starts the chain again
  'SKL-158': {
    e: { tgt: 'self', anim: 'heal', dur: .7, el: 'light', tags: ['buff', 'combo'], buff: { dur: 12, group: 'mag_resonance', rank: 1 }, cost: 50, cd: 40,
      desc: L('נבל זהב מנגן מעל ראשך והצלילים שלו מתפשטים במעגלים: במשך 12 שניות כל לחש שונה מזה שלפניו מחזק את המכות שלך בשלב (6%+, עד 30%+). אותו לחש פעמיים ברצף מתחיל את השרשרת מחדש.', 'A golden lyre sounds over your head and its notes ring out in circles: for 12 s each spell unlike the one before it strengthens your blows a step (+6%, up to +30%). The same spell twice in a row starts the chain again.', 'Una lira de oro suena sobre tu cabeza y sus notas se expanden en círculos: durante 12 s cada hechizo distinto del anterior refuerza tus golpes un paso (+6 %, hasta +30 %). El mismo hechizo dos veces seguidas reinicia la cadena.') },
    run(c) {
      const p = c.p, g = c.g;
      play('sv4_158_strum', .9);
      const ly = pv('lyr', LYRE, LYRE_PAL, { px: .15 });
      held(c, ly, .75, (t) => ({ x: p.pos.x, y: p.pos.y + 2.5 + Math.min(1, t / .3) * .3, z: p.pos.z }), { size: (t) => Math.min(1, t / .15) * (1 + Math.sin(t * 60) * .03) });
      for (let i = 0; i < 3; i++) c.at(.15 + i * .17, null, () => c.kit.shock(p.pos, { color: i === 1 ? '#fff6d8' : '#ffd24a', r0: .5, r1: 2.6 + i * .6, life: .4 }));
      runStd(c, { buffAt: .5, buff(c) {
        install(g); ST.resUntil = now(g) + c.e.buff.dur; ST.resN = 0; ST.resLast = null;
        fl(c, head(p, 2.6), { color: '#fff6d8', r: 1.4, life: .2 }); play('sv4_158_chord');
      } });
    },
    sfx: {
      sv4_158_strum: { rv: .8, f(A, t) { for (const [i, f] of [392, 494, 587, 784].entries()) A.tone(t + i * .05, { w: 'triangle', f, a: .003, d: .8, v: .04 }); } },
      sv4_158_chord: { rv: 1, f(A, t) { for (const f of [523, 659, 784]) A.tone(t, { w: 'sine', f, a: .01, d: 1, v: .03 }); } },
    },
  },

  // ---- Primordial Storm (AOE, 244): the elements before the world, unmade: a vortex of light, sea and clay turns over the circle
  // she chooses, flinging stones; six blows on every foe inside, which is slowed while it turns
  'SKL-157': {
    e: { tgt: 'point', range: 14, radius: 5, cap: 10, los: true, tele: true, anim: 'thunder', dur: 2.4, el: 'earth', tags: ['magic', 'aoe', 'storm', 'slow'],
      hits: [{ at: .6, beu: .45, n: 6, every: .3 }], cc: [{ k: 'slow', amt: .3, dur: 2.2 }], cost: 50, cd: 12,
      desc: L('היסודות שלפני העולם, לא מעוצבים: מערבולת של אור, ים וחמר מסתובבת מעל המעגל שבחרת ומעיפה אבנים. שש מכות על כל אויב בתוכו (5 מטרים, עד 10), והוא מואט ב-30% כל עוד היא מסתובבת.', 'The elements before the world, unmade: a vortex of light, sea and clay turns over the circle you choose, flinging stones. Six blows on every foe inside (5 m, up to 10), slowed 30% while it turns.', 'Los elementos de antes del mundo, sin forma: un remolino de luz, mar y arcilla gira sobre el círculo que eliges lanzando piedras. Seis golpes a cada enemigo dentro (5 m, hasta 10), ralentizado un 30 % mientras gira.') },
    run(c) {
      const p = c.p, g = c.g, R = c.e.radius;
      play('sv4_157_wind', .9);
      runStd(c, {
        telegraph(c, pt, life) {
          c.kit.telegraph(pt, { r: R, life, color: '#c8904a' });
          const Y = gy(c, pt.x, pt.z, p.pos.y), v = pv('vtx', VORTEX, VORTEX_PAL, { flat: true, px: .25, opacity: .8 });
          let spin = 0;
          c.kit.add(v, 2.2, (e, k, dt) => { spin += dt * (2 + Math.min(1, e.t / .6) * 5); v.position.set(pt.x, Y + .25 + Math.sin(e.t * 3) * .05, pt.z); v.rotation.y = spin;
            v.scale.setScalar(.3 + Math.min(1, e.t / .5) * .7); fade(v, .8 * Math.min(1, e.t / .2) * (k > .85 ? (1 - k) / .15 : 1)); });
          for (let j = 0; j < 5; j++) { const r0 = 1 + j * .8, w = 4 - j * .4, a0 = j * 1.3, m = pv('rck', ROCK, ROCK_PAL, { px: .1 });
            c.kit.add(m, 2.1, (e, k) => { const a = a0 + e.t * w, r = r0 * Math.min(1, e.t / .4); m.position.set(pt.x + Math.sin(a) * r, Y + .6 + j * .45 + e.t * .5, pt.z + Math.cos(a) * r); m.rotation.set(e.t * 7, e.t * 5, 0); fade(m, Math.min(1, e.t / .2) * (k > .85 ? (1 - k) / .15 : 1)); }); }
        },
        impact(c, h, ctr, foes, i) {
          for (const f of foes) fl(c, chest(f), { color: i % 2 ? '#4ac8b8' : '#e8d8b0', r: .8, life: .12 });
          if (i === 5) { c.kit.shock(ctr, { color: '#e8d8b0', r0: 1, r1: R + 1, life: .4 }); g.shake?.(.25); }
          play('sv4_157_gust', .5 + i * .08);
        },
      });
    },
    sfx: {
      sv4_157_wind: { rv: .8, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 200], [.8, 900], [2, 500]], a: .4, d: 2, v: .25 }); A.tone(t, { w: 'sine', fc: [[0, 55], [2, 70]], a: .4, d: 2, v: .1 }); } },
      sv4_157_gust: { rv: .3, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1200], [.2, 300]], a: .01, d: .2, v: .4 }); A.crinkle(t, .15, .2, 2500, 1); } },
    },
  },

  // ---- Birth of a New Sun (ULTIMATE V, 250): over the circle she chooses dust and starlight gather into a ring, a new sun is
  // born at its heart and swells, flaring three times, then collapses into a point and bursts: the foes inside are stunned
  'SKL-159': {
    e: { tgt: 'point', range: 16, radius: 6, cap: 12, los: true, tele: true, anim: 'ult', dur: 3.5, el: 'celestial', tags: ['magic', 'aoe', 'ultimate', 'sun'], ult: true,
      hits: [{ at: 1.5, beu: .55, n: 3, every: .3 }, { at: 2.9, beu: 2.6, heavy: true }], stun: { k: 'stun', dur: 1, elite: .5, boss: 0 }, cost: 250, cd: 120,
      desc: L('מעל המעגל שבחרת אבק ואור כוכבים מתקבצים לטבעת, ושמש חדשה נולדת בליבה ומתנפחת, מתלקחת שלוש פעמים, ואז קורסת לנקודה אחת ומתפוצצת: כל אויב בתוכו (6 מטרים, עד 12) נפגע מכל אחד, והאחרון מהמם.', 'Over the circle you choose dust and starlight gather into a ring, and a new sun is born at its heart and swells, flaring three times, then collapses into a single point and bursts: every foe inside (6 m, up to 12) is struck by each, the last blow stunning.', 'Sobre el círculo que eliges el polvo y la luz de las estrellas se reúnen en un anillo, y un sol nuevo nace en su centro y crece, destella tres veces, luego se colapsa en un solo punto y estalla: cada enemigo dentro (6 m, hasta 12) recibe cada golpe, y el último aturde.') },
    run(c) {
      const p = c.p, g = c.g, R = c.e.radius; let S = null;
      play('sv4_159_gather', 1);
      runStd(c, {
        telegraph(c, pt, life) {
          c.kit.telegraph(pt, { r: R, life: life + 1.4, color: '#ffd24a' });
          S = { x: pt.x, y: gy(c, pt.x, pt.z, p.pos.y) + 3, z: pt.z };
          const d = pv('acc', DISC, DISC_PAL, { px: .24, opacity: .85 });
          held(c, d, 2.75, () => S, { size: (t) => Math.min(1, .15 + t / 1.2 * .85) * (t > 2.4 ? Math.max(.05, 1 - (t - 2.4) / .3) : 1), op: (t, k) => .85 * Math.min(1, t / .4) });
          c.kit.add(null, 2.75, (e) => { d.rotateZ(e.t * .9); }); // (after held's billboard: it turns in its own plane)
          const sun = pv('nsn', SUN, NEWSUN_PAL, { px: .26 });
          c.at(.6, null, () => { play('sv4_159_born');
            held(c, sun, 2.3, () => S, { size: (t) => (t < 1 ? .05 + t * .95 : t < 1.85 ? 1 + Math.sin(t * 10) * .04 : Math.max(.02, 1 - (t - 1.85) / .4)), op: (t, k) => (t < 2.27 ? 1 : 0) }); });
          void life;
        },
        impact(c, h, ctr, foes, i) {
          if (!h.heavy) { if (S) fl(c, S, { color: '#ffffff', r: 4.5, life: .2 }); c.kit.shock(ctr, { color: '#ffd24a', r0: 1, r1: R, life: .35 });
            for (const f of foes) fl(c, chest(f), { color: '#fff4c0', r: .9, life: .12 }); play('sv4_159_flare', .7 + i * .1); return; }
          const Y = gy(c, ctr.x, ctr.z, p.pos.y);
          fl(c, { x: ctr.x, y: Y + 2.2, z: ctr.z }, { color: '#ffffff', r: 7, life: .3 }); burst(c, { x: ctr.x, y: Y + 2.6, z: ctr.z }, { col: '#ffd24a', r: 7, life: .55, n: 16, order: 7 });
          c.kit.wall(ctr, { color: '#fff2c0', r0: .8, r1: R + 1.5, h: 1.6, layers: 3, life: .6 });
          c.kit.debris({ x: ctr.x, y: Y + .3, z: ctr.z }, { n: 10, colors: ['#ffd24a', '#ffffff', '#7a5ad8'], size: .18, speed: 6, up: 6, life: 1 });
          for (const f of foes) { fl(c, chest(f), { color: '#ffffff', r: 1.4, life: .2 }); c.core.cc(c, f, c.e.stun, ctr); }
          g.flash?.(.18, '#fff6d8'); g.shake?.(.6); g.hitstop?.(.09); play('sv4_159_burst');
        },
      });
    },
    sfx: {
      sv4_159_gather: { rv: 1, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 300], [1.2, 2000]], a: 1, d: 1.2, v: .1 }); HUM(65, 1.2, .07)(A, t); } },
      sv4_159_born: { rv: 1, f(A, t) { for (const [i, f] of [262, 392, 523, 784].entries()) A.tone(t + i * .08, { w: 'sine', f, a: .2, d: 1.2, v: .035 }); } },
      sv4_159_flare: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 800], [.3, 4000]], a: .01, d: .3, v: .3 }); A.tone(t, { w: 'sine', fc: [[0, 196], [.3, 392]], d: .3, v: .1 }); } },
      sv4_159_burst: { rv: 1.2, f(A, t) { BOOM(1.1)(A, t); A.tone(t - .25, { w: 'sine', fc: [[0, 880], [.25, 60]], a: .01, d: .25, v: .12 }); A.metal(t, 523, [1, 1.5, 2.25, 3], [.4, .3, .2, .1], [1.4, 1.1, .8, .5], .12); A.nz(t, { type: 'highpass', fc: [[0, 1500], [.6, 6000]], a: .002, d: .6, v: .3 }); } },
    },
  },
}, { 'SKL-145': [.45, '#9a6aff', 1.3], 'SKL-153': [.4, '#ffd24a', 1.4], 'SKL-156': [.34, '#ffd860', 1.5], 'SKL-158': [.42, '#ffe9a0', 1.6] });
