// Skill rework (v31), segment 12 pack (levels 276-299): Olympus Cleaver, Worldline Rift, Phoenix Rebirth, Rupture of
// Tartarus, Avatar's Momentum, Primordial Lance, the side skill Star-Eater's Compass and the tier V ultimate PRIMORDIAL
// OLYMPUS BREAKS, the last and largest skill of the Path of Ascent. Mechanics come from the data (js/skilldata/seg12.js)
// through runStd, or runSeq (seg10.js) where a blow needs a shape or a moment of its own; every visual is a kit piece owned
// by the cast. Shared helpers: js/skillpacks/seg10.js.
import * as THREE from '../three.module.min.js';
import { runStd, shapeFor } from '../skillstd.js';
import { voxel, setOpacity, runeSprite, shadeHex } from '../skillkit.js';
import { alive, losClear, tierOf } from '../skillcore.js';
import { held } from '../input.js';
import { hitR } from '../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)
import {
  PI, TAU, V3, play, at, off, gy, ease, clamp01, BOX, mat, glow, paint, flat, card, bill, flatVox, opacity, bolt, beam, sparks, cube,
  runSeq, strikeSet, heroHooks, TEX10,
} from './seg10.js';

// ------------------------------------------------------------------------------------------------ local helpers
const L = (he, en) => ({ he, en });
// the foe a lane or a mark locks onto (skillstd's own rule: the one she faced if in range and sight, else the nearest
// ahead), and her facing turned to it
function lockOn(c) {
  const e = c.e, p = c.p, o = c.origin, R = e.range || 10, t = c.tgt;
  const T0 = alive(t) && Math.hypot(t.pos.x - o.x, t.pos.z - o.z) <= R + hitR(t) && losClear(c.g, o, t.pos) ? t
    : c.core.targets({ kind: 'cone', x: o.x, z: o.z, f: o.f, r: R, arc: 1.6, cap: 1 })[0] || null;
  if (T0) { o.f = Math.atan2(T0.pos.x - p.pos.x, T0.pos.z - p.pos.z); p.facing = o.f; }
  return T0;
}
// how far a lane from (x, z) along f runs before a wall (what the eye sees: the blow's own test is the core's line of sight)
function laneLen(c, x, z, f, max) {
  const dx = Math.sin(f), dz = Math.cos(f);
  for (let s = 1; s <= max; s += .5) if (!losClear(c.g, { x, z }, { x: x + dx * s, z: z + dz * s })) return Math.max(1, s - .5);
  return max;
}
// a point in the sky that shows at (nx, ny) of her screen, `height` metres over the ground at C (seg10 skyPlace, off-centre)
function skyAt(cam, C, nx, ny, height) {
  if (!cam) return { x: C.x + nx * 8, y: C.y + height, z: C.z - 8 };
  const o = cam.getWorldPosition(V3()), d = V3(nx, ny, .5).unproject(cam).sub(o).normalize();
  let t = (C.y + height - o.y) / (Math.abs(d.y) > 1e-3 ? d.y : -1e-3); if (!(t > 0)) t = 30;
  const P = o.clone().addScaledVector(d, t); return { x: P.x, y: P.y, z: P.z };
}
// world size of something that should fill `share` of half the screen's height at P
function skySize(cam, P, share) {
  if (!cam) return 8;
  const D = cam.getWorldPosition(V3()).distanceTo(V3(P.x, P.y, P.z));
  return share * 2 * D * Math.tan(THREE.MathUtils.degToRad((cam.fov || 45) / 2));
}
const fade = (t, tin, t0, tout) => (t < tin ? t / tin : t > t0 ? Math.max(0, 1 - (t - t0) / tout) : 1);

// ------------------------------------------------------------------------------------------------ masks
// Olympus Cleaver: a monumental broad blade (hilt at the bottom, the crescent edge on its right)
const CLEAVER = [
  '...WWW...',
  '..WGGGW..',
  '.WGGGGGW.',
  '.GGGMGGGW',
  'GGGGMGGGW',
  'GGGGMGGGW',
  'GGGGMGGGW',
  'GGGGMGGGW',
  '.GGGMGGGW',
  '.GGGMGGW.',
  '.GGGMGGW.',
  '..GGMGGW.',
  '..GGMGW..',
  '..GGMGW..',
  '..GGMGW..',
  '..GGMGW..',
  '..GGMGW..',
  'BBBBBBBBB',
  '.BRDDDRB.',
  '...DHD...',
  '...DHD...',
  '...DHD...',
  '....B....',
];
const CLEAVER_PAL = { W: '#fffbe8', G: '#ffcf5a', M: '#b88a2a', B: '#8a6418', R: '#e02838', D: '#4a3010', H: '#ffcf5a' };
const CLEAVER_GHOST = { W: '#ffffff', G: '#fff2b0', M: '#ffe9a0', B: '#ffe9a0', R: '#fff2b0', D: '#ffe9a0', H: '#fff2b0' };
// a shield breaking in two (the armoured arm)
const SHIELD_L = ['..SSS', '.SBBB', 'SBBGB', 'SBGGB', 'SBBGB', 'SBBBB', '.SBBB', '..SSB', '....S'];
const SHIELD_R = SHIELD_L.map((r) => [...r].reverse().join(''));
const SHIELD_PAL = { S: '#4a3010', B: '#b8a888', G: '#ffcf5a' };
// Phoenix: wings spread, head up, a flame tail
const PHOENIX = [
  '.............YY............',
  '............YWWY...........',
  '............YWDOO..........',
  '.............RRO...........',
  'O...........RRRR..........O',
  'OR.........RRYRRR........RO',
  'ORR.......RRYYYRR.......RRO',
  '.ORR.....RRYYYYYRR.....RRO.',
  '.ORRR...RRRYYYYYRRR...RRRO.',
  '..ORRRRRRRRYYYYYRRRRRRRRO..',
  '..OORRRRRRRRYYYRRRRRRRROO..',
  '...OOORRRRRRRYRRRRRRROOO...',
  '.....OOODRRRRRRRRRDOOO.....',
  '.........DRRRRRRRD.........',
  '..........RROYORR..........',
  '.........RO.OYO.OR.........',
  '........RO..OYO..OR........',
  '.......O...O.Y.O...O.......',
  '......O....O.Y.O....O......',
];
const PHOENIX_PAL = { Y: '#ffe06a', W: '#fff4d0', R: '#e02838', O: '#ff8a3a', D: '#7a0c18' };
// Tartarus: a chained grey hand reaching up out of the fissure
const HAND = [
  '.K.K.K....',
  '.K.K.K.K..',
  '.G.G.G.K..',
  '.G.G.G.G..',
  '.GGGGGGG.K',
  '.GGGGGGGGK',
  '..GGGGGGG.',
  '..GGGGGG..',
  '..RRRRRR..',
  '..DRDDRD..',
  '...GGGG...',
  '...GGGG...',
];
const HAND_PAL = { K: '#c8c0b0', G: '#5a5260', R: '#ff4a3a', D: '#2a0a0a' };
// Primordial Lance: a long spear banded in stone, fire, ice and star (point up)
const PLANCE = ['..S..', '.SWS.', '.SWS.', 'SWWWS', '.FWF.', '..F..', '..F..', '..I..', '..I..', '..I..', '..M..', '..M..', '..M..', '..A..', '..A..', '..A..', '.AMA.', '..M..'];
const PLANCE_PAL = { S: '#fff2c0', W: '#ffffff', F: '#ff8a3a', I: '#bfe8ff', M: '#a89878', A: '#ffcf5a' };
// Star-Eater's Compass: a constellation needle (point up)
const NEEDLE = ['.W.', '.S.', 'WSW', '.S.', '.B.', '.B.', '.S.', '.B.', '.B.', 'BSB', '.B.', '.S.'];
const NEEDLE_PAL = { W: '#ffffff', S: '#fff2c0', B: '#6a8adf' };
const STARPT = ['...W...', '...W...', '..WSW..', 'WWSSSWW', '..WSW..', '...W...', '...W...'];
const STARPT_PAL = { W: '#fff6dc', S: '#ffffff' };
// the ultimate: the dragon's head (in profile, snout right), the colossal primordial blade (point up, drawn falling),
// an ice crystal and a marble column drum
const DRAKE = [
  '.HH.............',
  '..HHH...........',
  '...DRRRR........',
  '..DRRRRRRRR.....',
  '.DRRRYRRRRRRRR..',
  'DRRRRRRRRRRRRRRW',
  'DRRROOOOOOOOOO..',
  '.DRRRRWWW.W.W...',
  '..DDRRRRRRRR....',
  '....DDDDDD......',
];
const DRAKE_PAL = { H: '#fff2c0', D: '#5a1a0a', R: '#ff6a4a', Y: '#ffe06a', O: '#ffb040', W: '#ffffff' };
const PRIMBLADE = [
  '......S......',
  '.....SWS.....',
  '.....WFW.....',
  '....CWFWC....',
  '....CWFWC....',
  '....CWMWC....',
  '....CWMWC....',
  '...CMWMWMC...',
  '...CMWMWMC...',
  '...CMWMWMC...',
  '...CMWMWMC...',
  '...CMWMWMC...',
  '...CMWMWMC...',
  '...CMWMWMC...',
  '...CMWMWMC...',
  '...CMWMWMC...',
  '...CMWMWMC...',
  'IIGGGGGGGGGII',
  '.IGFFGSGFFGI.',
  '...GGRRRGG...',
  '.....DRD.....',
  '.....DRD.....',
  '.....DRD.....',
  '.....DRD.....',
  '....GSSSG....',
];
const PRIMBLADE_PAL = { S: '#fff2c0', W: '#f4f0e6', F: '#ff8a3a', C: '#9ae8ff', M: '#c8c0b0', I: '#d8f4ff', G: '#ffd24a', R: '#e02838', D: '#4a3010' };
const ICE = ['..W..', '.WIW.', '.IIW.', 'WIIIW', 'IIBII', 'IIBII', '.IBI.', '..B..'];
const ICE_PAL = { W: '#ffffff', I: '#bfe8ff', B: '#6ab8e8' };
const DRUM = ['MWMWMWMWM', 'MWMWMWMWM', 'MWMWMWMWM', 'GGGGGGGGG'];
const DRUM_PAL = { M: '#d8d2c4', W: '#f4f0e6', G: '#b8b0a0' };

// ------------------------------------------------------------------------------------------------ pictures
const T = {
  // the cleaver's crescent: a wedge of the arc in front of her (canvas top = her facing), a Greek-key rim
  crescent: () => paint('crescent', 96, 96, (d) => {
    const C = 47.5;
    for (let Y = 0; Y < 96; Y++) for (let X = 0; X < 96; X++) {
      const dx = X - C, dy = Y - C, r = Math.hypot(dx, dy), a = Math.atan2(dx, -dy);
      if (Math.abs(a) > 1.1 || r > 47 || r < 14) continue;
      const edge = Math.abs(a) > 1.03, q = (r - 14) / 33;
      if (r > 44) d.P(X, Y, r > 46 ? '#5a4010' : '#fffbe8');
      else if (r > 38 && r < 43) { const key = (Math.floor(a * 30) + Math.floor(r)) % 4 === 0; d.P(X, Y, key ? '#fff2b0' : '#b88a2a'); }
      else if (edge) d.P(X, Y, '#ffcf5a');
      else if (((X + Y) & 1) === 0 && q > .25) d.P(X, Y, q > .7 ? '#ffe9a0' : '#c8962a');
    }
  }),
  // Worldline: a tall rift (black, starred, violet rim) and the line it throws
  rift: () => paint('rift', 24, 48, (d) => {
    const rn = d.seed(31);
    for (let Y = 0; Y < 48; Y++) for (let X = 0; X < 24; X++) {
      const jag = (Math.sin(Y * 1.7) + Math.sin(Y * .6 + 1)) * .8, inX = X > 2 + jag && X < 21 - jag, inY = Y > 1 && Y < 46;
      if (!inX || !inY) continue;
      const rim = X < 4.2 + jag || X > 19.8 - jag || Y < 3 || Y > 44;
      d.P(X, Y, rim ? (rn() < .3 ? '#ffffff' : '#b08aff') : rn() < .05 ? '#fff6dc' : rn() < .08 ? '#7a4ae0' : '#0a0614');
    }
  }),
  riftGlyph: () => paint('riftGlyph', 32, 16, (d) => { for (let X = 1; X < 31; X++) { d.P(X, 1, '#b08aff'); d.P(X, 14, '#b08aff'); } for (let Y = 1; Y < 15; Y++) { d.P(1, Y, '#b08aff'); d.P(30, Y, '#b08aff'); } for (let X = 4; X < 28; X += 3) d.P(X, 7.5, '#fff6dc'); }),
  worldline: () => paint('worldline', 96, 12, (d) => {
    const rn = d.seed(41);
    for (let X = 0; X < 96; X++) { d.P(X, 4, '#b08aff'); d.P(X, 7, '#b08aff'); if (X % 6 === 0) for (let Y = 3; Y <= 8; Y++) d.P(X, Y, '#e8d4ff'); if (rn() < .2) d.P(X, 5 + (rn() < .5 ? 0 : 1), '#ffffff'); }
  }),
  // Phoenix: the ash ring with flame feathers
  ashRing: () => paint('ashRing', 64, 64, (d) => {
    const C = 31.5, rn = d.seed(51);
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; for (let r = 18; r < 29; r++) { const w = Math.sin((r - 18) / 11 * PI) * 1.6; for (let s = -w; s <= w; s += .5) d.P(C + Math.cos(a + s * .02) * r - Math.sin(a) * s, C + Math.sin(a + s * .02) * r + Math.cos(a) * s, r > 25 ? '#ffe06a' : r > 21 ? '#ff8a3a' : '#7a0c18'); } }
    d.ring(C, C, 17, '#3a0808', 0, TAU, 2); d.ring(C, C, 15, '#e02838');
    for (let i = 0; i < 40; i++) { const a = rn() * TAU, r = 6 + rn() * 9; d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, rn() < .5 ? '#5a4a40' : '#2a1a14'); }
  }),
  // Tartarus: the fissure (laid along the lane: the picture's width) and its glow
  fissure: () => paint('fissure', 128, 24, (d) => {
    const rn = d.seed(61); let Y = 12;
    for (let X = 0; X < 128; X++) {
      Y += (rn() - .5) * 1.8; Y = Math.max(7, Math.min(17, Y)); const w = 1.2 + Math.sin(X / 127 * PI) * 2.6;
      for (let k = -w - 2.5; k <= w + 2.5; k++) { const q = Math.abs(k); d.P(X, Y + k, q > w + 1 ? (rn() < .5 ? '#2a0a06' : null) : q > w * .55 ? '#0a0202' : q < w * .2 ? '#ffb08a' : '#e02838'); }
      if (rn() < .08) { let x = X, y = Y, s = rn() < .5 ? -1 : 1; for (let j = 0; j < 6; j++) { x += rn() - .3; y += s; d.P(x, y, '#5a0a0a'); } }
    }
  }),
  // Avatar: the segmented halo and five element symbols
  avHalo: () => paint('avHalo', 64, 64, (d) => {
    const C = 31.5;
    for (let i = 0; i < 5; i++) { const a0 = i / 5 * TAU + .14, a1 = (i + 1) / 5 * TAU - .14; d.ring(C, C, 28, '#5a4010', a0, a1, 5); d.ring(C, C, 28, '#fff2c0', a0, a1, 3); d.ring(C, C, 28, '#ffffff', a0, a1, 1); }
    d.ring(C, C, 22, '#ffd24a', 0, TAU, 1);
  }),
  sym: (k) => paint('avSym' + k, 16, 16, (d) => {
    d.disk(7.5, 7.5, 7, '#2a1a08'); d.disk(7.5, 7.5, 6, ['#ff6a1a', '#3a8ad8', '#2a2a5a', '#6a4a20', '#3a2a6a'][k]);
    if (k === 0) { d.disk(7.5, 9, 2.6, '#ffe06a'); d.line(7.5, 3, 7.5, 8, '#ffe06a', 2); } // fire
    if (k === 1) { d.line(7.5, 3, 7.5, 12, '#ffffff'); d.line(3.5, 5, 11.5, 10, '#ffffff'); d.line(11.5, 5, 3.5, 10, '#ffffff'); } // ice
    if (k === 2) { d.line(9, 2, 5, 8, '#9ae8ff', 2); d.line(5, 8, 10, 8, '#9ae8ff', 2); d.line(10, 8, 6, 13, '#9ae8ff', 2); } // lightning
    if (k === 3) { d.line(3, 11, 7.5, 4, '#e0b070', 2); d.line(7.5, 4, 12, 11, '#e0b070', 2); d.line(3, 11, 12, 11, '#e0b070', 2); } // earth
    if (k === 4) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - PI / 2; d.line(7.5, 7.5, 7.5 + Math.cos(a) * 5, 7.5 + Math.sin(a) * 5, '#fff2c0'); } d.disk(7.5, 7.5, 1.5, '#ffffff'); } // star
  }),
  penta: () => paint('penta', 64, 64, (d) => {
    const C = 31.5, v = (i) => [C + Math.cos(i / 5 * TAU - PI / 2) * 27, C + Math.sin(i / 5 * TAU - PI / 2) * 27];
    d.ring(C, C, 29, '#b88a2a', 0, TAU, 2); d.ring(C, C, 27, '#fff2c0');
    for (let i = 0; i < 5; i++) { const [a, b] = v(i), [x, y] = v(i + 2); d.line(a, b, x, y, '#ffd24a', 2); }
    const col = ['#ff6a1a', '#3a8ad8', '#9ae8ff', '#e0b070', '#fff2c0'];
    for (let i = 0; i < 5; i++) { const [a, b] = v(i); d.disk(a, b, 3.5, '#2a1a08'); d.disk(a, b, 2.5, col[i]); }
  }),
  // Primordial Lance: the narrow burnt lane with four coloured striations
  pierce: () => paint('pierce', 96, 10, (d) => {
    const rn = d.seed(71), col = ['#ff8a3a', '#bfe8ff', '#a89878', '#fff2c0'];
    for (let X = 0; X < 96; X++) { const q = X / 95, w = 1.5 + q * 2.2; for (let Y = -w; Y <= w; Y++) d.P(X, 5 + Y, Math.abs(Y) > w - 1 ? '#2a1a10' : Math.abs(Y) < 1 ? '#ffffff' : col[(X >> 2) % 4]); if (rn() < .15) d.P(X, 5 + (rn() - .5) * 9, '#3a2a1a'); }
  }),
  // the compass under the marked foe: a ring of stars joined by constellation lines, a needle tick at each quarter
  compass: () => paint('compass', 64, 64, (d) => {
    const C = 31.5, pts = [];
    d.ring(C, C, 29, '#2a3a7a', 0, TAU, 2); d.ring(C, C, 29, '#9ab8ff');
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; for (let r = 18; r < 31; r++) d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, r > 27 ? '#ffffff' : '#9ab8ff'); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + PI / 8, r = 22 + (i % 2) * 3; pts.push([C + Math.cos(a) * r, C + Math.sin(a) * r]); }
    for (let i = 0; i < 8; i++) { const [a, b] = pts[i], [x, y] = pts[(i + 1) % 8]; d.line(a, b, x, y, '#5a7adf'); }
    for (const [a, b] of pts) { d.disk(a, b, 1.5, '#fff2c0'); d.P(a, b, '#ffffff'); }
  }),
  starBurst: () => paint('starBurst', 64, 64, (d) => {
    const C = 31.5;
    for (let i = 0; i < 8; i++) { const a = i * PI / 4, L = i % 2 ? 16 : 30; for (let r = 2; r < L; r++) { const w = (1 - r / L) * 2.4; for (let s = -w; s <= w; s += .5) d.P(C + Math.cos(a) * r - Math.sin(a) * s, C + Math.sin(a) * r + Math.cos(a) * s, Math.abs(s) < .8 ? '#ffffff' : i % 2 ? '#9ab8ff' : '#fff2c0'); } }
    d.disk(C, C, 4, '#ffffff');
  }),
  // PRIMORDIAL OLYMPUS BREAKS: the firmament plate, its fractures, the titan, the fire sigil, the boundary, the element
  // rings, the constellation scar
  firmament: () => paint('firmament3', 192, 64, (d) => {
    const rn = d.seed(81);
    for (let Y = 0; Y < 64; Y++) for (let X = 0; X < 192; X++) {
      const ex = (X - 95.5) / 96, ey = (Y - 31.5) / 32, r = ex * ex + ey * ey; if (r > 1) continue;
      const band = Y > 46 && Y < 53, key = band && ((X >> 2) + (Y > 49 ? 1 : 0)) % 2 === 0;
      d.P(X, Y, band ? (key ? '#ffd24a' : '#6a4a10') : r > .9 ? '#3a2a5a' : Y < 20 ? '#140a2a' : Y < 40 ? '#1e1238' : '#2a1a40');
      if (!band && rn() < .025) d.P(X, Y, rn() < .3 ? '#ffffff' : '#fff2c0');
    }
    for (let X = 12; X < 180; X += 9) for (let Y = 40; Y < 46; Y++) if ((X - 95.5) ** 2 / 9216 + (Y - 31.5) ** 2 / 1024 < 1) d.P(X, Y, '#ffe9a0'); // the columns' capitals under the band
  }),
  fracture: () => paint('fracture3', 192, 64, (d) => {
    const rn = d.seed(83);
    const crack = (x, y, a, n, w) => { for (let k = 0; k < n; k++) { a += (rn() - .5) * .9; x += Math.cos(a) * 1.4; y += Math.sin(a) * 1.4; if (x < 1 || x > 190 || y < 1 || y > 62 || ((x - 95.5) ** 2 / 9216 + (y - 31.5) ** 2 / 1024) > .95) return; d.disk(x, y, w, k % 3 ? '#fff6dc' : '#ffd24a'); if (rn() < .08 && n > 8) crack(x, y, a + (rn() < .5 ? 1 : -1), n * .5, w * .7); } };
    for (let i = 0; i < 11; i++) crack(95.5, 30, i / 11 * TAU, 46, .9);
    d.disk(95.5, 30, 3, '#ffffff');
  }),
  titan: () => paint('titan', 96, 96, (d) => {
    const ink = '#ffb040', body = '#3a2418', rim = '#ff6a1a', C = 47.5;
    const fill = (x0, y0, x1, y1, w0, w1) => { const n = 40; for (let i = 0; i <= n; i++) { const q = i / n, x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q, w = w0 + (w1 - w0) * q; d.disk(x, y, w + 1, ink); } for (let i = 0; i <= n; i++) { const q = i / n, x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q, w = w0 + (w1 - w0) * q; d.disk(x, y, w, body); } };
    fill(C, 95, C, 52, 24, 20); // the chest rising from below the horizon
    for (const s of [-1, 1]) { fill(C + s * 18, 56, C + s * 34, 30, 7, 6); fill(C + s * 34, 30, C + s * 30, 6, 6, 5); d.disk(C + s * 30, 5, 7, ink); d.disk(C + s * 30, 5, 6, body); } // arms up, palms bracing
    d.disk(C, 40, 11, ink); d.disk(C, 40, 10, body); // the head, bowed under the weight
    for (const s of [-1, 1]) { d.disk(C + s * 4, 40, 1.6, '#ffe06a'); d.P(C + s * 4, 40, '#ffffff'); }
    const rn = d.seed(87); for (let i = 0; i < 6; i++) { let x = C + (rn() - .5) * 30, y = 60 + rn() * 30; for (let k = 0; k < 9; k++) { x += (rn() - .5) * 3; y -= 1.5; d.P(x, y, rim); } } // magma seams
    for (const s of [-1, 1]) for (let y = 0; y < 12; y++) d.P(C + s * 30 + s * 6, 3 + y, rim);
    for (let Y = 72; Y < 96; Y++) for (let X = 0; X < 96; X++) if (((X * 7 + Y * 3) % 24) < (Y - 72)) d.x.clearRect(X, Y, 1, 1); // the body fades out below the horizon band
  }),
  primSigil: () => paint('primSigil', 128, 128, (d) => {
    const C = 63.5, G = ['#.#', '###', '#.#', '.#.', '##.', '.##'];
    d.ring(C, C, 62, '#5a1a08', 0, TAU, 3); d.ring(C, C, 62, '#ffb040'); d.ring(C, C, 56, '#ff8a3a'); d.ring(C, C, 40, '#ffd24a', 0, TAU, 2);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; for (let r = 56; r < 62; r++) d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, '#fff2c0'); const g = G[i % G.length]; for (let k = 0; k < 3; k++) if (g[k] === '#') d.disk(C + Math.cos(a + .1) * (47 + k * 2.5), C + Math.sin(a + .1) * (47 + k * 2.5), .8, '#ffe06a'); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = (i + 5) / 12 * TAU; d.line(C + Math.cos(a) * 40, C + Math.sin(a) * 40, C + Math.cos(b) * 40, C + Math.sin(b) * 40, i % 2 ? '#ff6a1a' : '#ffd24a'); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + PI / 12; for (let r = 8; r < 22; r++) { const w = (1 - (r - 8) / 14) * 2; for (let s = -w; s <= w; s += .5) d.P(C + Math.cos(a) * r - Math.sin(a) * s, C + Math.sin(a) * r + Math.cos(a) * s, Math.abs(s) < .7 ? '#fff2c0' : '#ff8a3a'); } }
    d.disk(C, C, 7, '#ffd24a'); d.disk(C, C, 4, '#ffffff');
  }),
  primRing: () => paint('primRing', 128, 128, (d) => {
    const C = 63.5; d.ring(C, C, 62, '#3a1004', 0, TAU, 3); d.ring(C, C, 62, '#ffd24a'); d.ring(C, C, 59, '#ff6a1a');
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; for (let r = 59; r < 63.5; r++) d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, i % 4 ? '#ffb040' : '#ffffff'); }
  }),
  eleRing: (k) => paint('eleRing' + k, 96, 96, (d) => {
    const C = 47.5, rn = d.seed(91 + k);
    const col = [['#ff6a1a', '#ffe06a', '#5a1004'], ['#9ad8ff', '#ffffff', '#1a3a5a'], ['#9ae8ff', '#ffffff', '#1a1a4a'], ['#c89058', '#f0d8a8', '#3a2410']][k];
    d.ring(C, C, 44, col[2], 0, TAU, 4); d.ring(C, C, 44, col[0], 0, TAU, 2);
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * TAU + rn() * .05;
      if (k === 0) { for (let r = 40; r < 40 + 4 + rn() * 5; r++) d.P(C + Math.cos(a) * r, C + Math.sin(a) * r, r > 45 ? col[1] : col[0]); } // flame tongues
      else if (k === 1) { if (i % 2 === 0) for (let r = 38; r < 47.5; r++) { const w = (1 - Math.abs(r - 43) / 5) * 1.2; for (let s = -w; s <= w; s += .5) d.P(C + Math.cos(a) * r - Math.sin(a) * s, C + Math.sin(a) * r + Math.cos(a) * s, col[1]); } } // ice spikes
      else if (k === 2) { const b = a + TAU / 32; d.line(C + Math.cos(a) * 41, C + Math.sin(a) * 41, C + Math.cos(b) * 47, C + Math.sin(b) * 47, col[1]); } // a zigzag
      else { d.disk(C + Math.cos(a) * (44 + (rn() - .5) * 4), C + Math.sin(a) * (44 + (rn() - .5) * 4), 1.2 + rn() * 1.4, i % 3 ? col[0] : col[1]); } // rock chunks
    }
  }),
  constelScar: () => paint('constelScar', 128, 128, (d) => {
    const C = 63.5, rn = d.seed(97), pts = [];
    for (let Y = 0; Y < 128; Y++) for (let X = 0; X < 128; X++) { const r = Math.hypot(X - C, Y - C) / 63; if (r < 1 && rn() < (1 - r) * .5) d.P(X, Y, rn() < .5 ? '#2a1a10' : '#3a2410'); }
    for (let i = 0; i < 14; i++) { const a = rn() * TAU, r = 10 + rn() * 48; pts.push([C + Math.cos(a) * r, C + Math.sin(a) * r]); }
    for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i]; let best = null, bd = 1e9; for (let j = 0; j < pts.length; j++) { if (j === i) continue; const dd = Math.hypot(pts[j][0] - a, pts[j][1] - b); if (dd < bd) { bd = dd; best = pts[j]; } } d.line(a, b, best[0], best[1], '#ffd24a'); d.line(a, b, C, C, '#7a4a1a'); }
    for (const [a, b] of pts) { d.disk(a, b, 2.2, '#fff2c0'); d.P(a, b, '#ffffff'); }
    d.ring(C, C, 20, '#ffd24a'); d.disk(C, C, 6, '#fff6dc');
  }),
};

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Olympus Cleaver: a monumental golden blade sweeps the whole arc (two ghost blades smear its path), the crescent it
  //      cuts stays on the ground with a Greek-key rim; a shielded or armoured ordinary foe's guard breaks in two
  skill_067: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, R = e.range, A = e.arc, h0 = e.hits[0], TS = h0.at;
      play('sfx_067_draw', 1);
      const f0 = p.facing, a0 = f0 + A / 2 + .2, a1 = f0 - A / 2 - .2, sw0 = TS - .16, sw1 = TS + .04;
      const blade = flatVox(c, CLEAVER, CLEAVER_PAL, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { px: .2, depth: 2, outline: '#3a2808', pivot: 'base', dir: a0 }, TS + .35, (en, k, hold) => {
        const t = en.t, q = t < sw0 ? 0 : ease((t - sw0) / (sw1 - sw0)), a = a0 + (a1 - a0) * q;
        hold.position.set(p.pos.x, p.pos.y + .95 + (t < sw0 ? .2 * (t / sw0) : 0), p.pos.z); hold.rotation.y = a + PI;
        opacity(hold, t < .1 ? t / .1 : t > TS + .1 ? Math.max(0, 1 - (t - TS - .1) / .25) : 1);
        if (t < sw0 && Math.random() < .3) sparks(c, off(p.pos, a, 3.2, 1), 1, { colors: ['#fff2b0', '#ffcf5a'], speed: .8, gravity: -1, life: .3, size: .08 });
      });
      // ghost blades a beat behind the sweep (its smear)
      for (const lag of [.035, .07]) c.at(sw0 + lag, null, () => flatVox(c, CLEAVER, CLEAVER_GHOST, { x: p.pos.x, y: p.pos.y + .95, z: p.pos.z }, { px: .2, depth: 1, outline: false, pivot: 'base', dir: a0, opacity: .45 }, sw1 - sw0 + .12, (en, k, hold) => {
        const q = ease(en.t / (sw1 - sw0)), a = a0 + (a1 - a0) * q; hold.position.set(p.pos.x, p.pos.y + .95, p.pos.z); hold.rotation.y = a + PI; opacity(hold, .45 * (1 - k));
      }));
      void blade;
      c.at(sw0 - .02, null, () => play('sfx_067_cleave', 1.2));
      runStd(c, {
        impact(c, h, ctr, foes) {
          if (h.cond === 'armored') {
            for (const t of foes) {
              const P = { x: t.pos.x, y: t.pos.y + (t.T?.height || 1.6) * .7, z: t.pos.z };
              for (const [rows, sd] of [[SHIELD_L, -1], [SHIELD_R, 1]]) bill(c, rows, SHIELD_PAL, P, { px: .09, depth: 2, outline: '#1a1008' }, .6, (en, k, gr, dt, cam) => {
                if (cam) { const rt = V3(1, 0, 0).applyQuaternion(cam.quaternion); gr.position.set(P.x + rt.x * sd * (.1 + k * .6), P.y - k * k * .9, P.z + rt.z * sd * (.1 + k * .6)); gr.rotateZ(sd * k * 1.2); }
                setOpacity(gr, k > .6 ? (1 - k) / .4 : 1);
              });
              c.kit.flash(P, { color: '#fff2b0', r: 1.3, life: .16 });
            }
            if (foes.length) play('sfx_067_break', 1);
            return;
          }
          const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          flat(c, T.crescent(), P, { r: R + .4, f: f0, lift: .07 }, 1.3, (en, k, m) => { m.material.opacity = en.t < .05 ? en.t / .05 : k > .4 ? (1 - k) / .6 : 1; });
          c.kit.shock(off(P, f0, 1.6), { color: '#ffe9a0', r0: .4, r1: R * .8, life: .3 });
          c.kit.debris(off(P, f0, R * .6), { n: 7, slab: true, colors: ['#f4f0e6', '#d8d2c4', '#ffcf5a'], size: .22, speed: 4, up: 4, life: .9, a0: f0 - .9, spread: 1.8 });
          for (const t of foes) { c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#fff2b0', r: 1.2, life: .15 }); sparks(c, { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, 4, { colors: ['#ffcf5a', '#ffffff'], speed: 3, life: .35, size: .09 }); }
          if (foes.length) { g.hitstop?.(.06); g.shake?.(.3); }
        },
      });
    },
    icon(d) {
      d.ring(12, 20, 15, '#ffcf5a', PI * 1.15, PI * 1.85, 2); d.ring(12, 20, 17, '#fff6dc', PI * 1.2, PI * 1.8);
      d.poly([[5, 19], [8, 5], [13, 3], [12, 8], [9, 19]], '#ffcf5a'); d.line(8, 5, 13, 3, '#ffffff'); d.line(9, 18, 11, 6, '#b88a2a');
      d.rect(3, 19, 8, 2, '#8a6418'); d.rect(6, 21, 2, 3, '#4a3010');
      d.poly([[16, 13], [20, 12], [21, 17], [18, 20], [16, 18]], '#b8a888'); d.line(18, 12, 18, 20, '#2a1a08');
    },
    sfx: {
      sfx_067_draw: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1200], [.2, 4200]], a: .15, d: .08, v: .25 }); A.metal(t + .12, 1046.5, [1, 2.4], [.3, .15], [.3, .2], .05); } },
      sfx_067_cleave: { rv: .45, f(A, t) { A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 260], [.18, 2400]], a: .14, d: .1, v: .7 }); A.tone(t + .17, { fc: [[0, 120], [.3, 45]], a: .002, d: .3, v: .6 }); A.metal(t + .17, 392, [1, 2.76, 5.4], [.4, .25, .15], [.9, .6, .4], .08); A.nz(t + .17, { buf: 'brown', type: 'lowpass', f: 900, d: .25, v: .5 }); } },
      sfx_067_break: { gap: .1, rv: .3, f(A, t) { A.crk(t, .12, 300, .4, 3200); A.metal(t, 660, [1, 1.47, 2.3], [.3, .2, .1], [.2, .15, .1], .07); A.tone(t, { fc: [[0, 300], [.15, 80]], d: .15, v: .25 }); } },
    },
  },

  // ---- Worldline Rift: a tall black rift opens at her shoulder and another a little ahead; she throws a violet bolt into the
  //      first and it erupts from the second three times down the lane, a worldline scorched along it
  skill_068: {
    run(c) {
      const p = c.p, e = c.e, h0 = e.hits[0];
      lockOn(c);
      const O = { ...c.origin }, f = O.f, dB = 1.6, A = off(O, f + PI * .72, 1.2), B = off(O, f, dB);
      for (const P of [A, B]) P.y = gy(c, P.x, P.z, O.y);
      const LL = laneLen(c, B.x, B.z, f, e.range - dB), END = h0.at + h0.every * (h0.n - 1) + .35;
      play('sfx_068_open', 1);
      const rift = (P, t0) => {
        flat(c, T.riftGlyph(), P, { w: 1.4, h: .7, f: f + PI / 2, lift: .06 }, END + .2, (en, k, m) => { m.material.opacity = fade(en.t, .15, END - .1, .3); });
        c.at(t0, null, () => card(c, T.rift(), { x: P.x, y: P.y + 1.35, z: P.z }, { w: 1.2, h: 2.4, order: 19 }, END - t0 + .25, (en, k, m) => {
          const t = en.t, open = ease(t / .14), close = t > END - t0 ? clamp01((t - (END - t0)) / .2) : 0;
          m.scale.set(1.2 * Math.max(.04, open * (1 - close)), 2.4 * (.7 + .3 * open), 1); m.material.opacity = 1 - close * .5;
        }));
      };
      rift(A, .02); rift(B, .1);
      // the throw: a violet bolt from her hand into the first rift
      const hand = at(p, f + .4, .5, 1.3);
      c.at(.18, null, () => {
        play('sfx_068_throw', .9);
        const ent = cube(c, hand, '#d8c0ff', .22, .16, (en, k, m) => { m.position.set(hand.x + (A.x - hand.x) * k, hand.y + (A.y + 1.3 - hand.y) * k + Math.sin(k * PI) * .4, hand.z + (A.z - hand.z) * k); m.rotation.y += .3; });
        c.kit.trail(() => (ent.dead ? null : ent.obj.position), { color: '#b08aff', size: .12, life: .25, dur: .2, every: .015 });
      });
      c.at(.34, null, () => { c.kit.flash({ x: A.x, y: A.y + 1.3, z: A.z }, { color: '#b08aff', r: 1.6, life: .14 }); play('sfx_068_swallow', .9); });
      // the lane: a scorched worldline from the far rift to where a wall would stop it
      const mid = off(B, f, LL / 2);
      c.at(h0.at, null, () => flat(c, T.worldline(), mid, { w: LL, h: e.width * .8, f: f + PI / 2, lift: .07 }, 1.4, (en, k, m) => { const q = ease(en.t / .12); m.scale.x = LL * q; m.position.set(B.x + Math.sin(f) * LL * q / 2, m.position.y, B.z + Math.cos(f) * LL * q / 2); m.material.opacity = k > .5 ? (1 - k) / .5 : 1; }));
      runSeq(c, {
        tail: .5,
        impact(c, h, ctr, foes, i) {
          const head = cube(c, { x: B.x, y: B.y + 1.2, z: B.z }, i === 2 ? '#ffffff' : '#c8a8ff', .3, .14, (en, k, m) => { const d = LL * k; m.position.set(B.x + Math.sin(f) * d, B.y + 1.1 - k * .4, B.z + Math.cos(f) * d); m.rotation.y += .4; });
          c.kit.trail(() => (head.dead ? null : head.obj.position), { color: '#b08aff', size: .2, life: .3, dur: .16, every: .012, jitter: .1 });
          c.kit.flash({ x: B.x, y: B.y + 1.3, z: B.z }, { color: '#e8d4ff', r: 1.4 + i * .3, life: .12 });
          for (const t of foes) { c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#b08aff', r: 1, life: .12 }); sparks(c, { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, 3, { colors: ['#b08aff', '#ffffff', '#1a0a30'], speed: 2.5, life: .3, size: .08 }); }
          play(i === 2 ? 'sfx_068_last' : 'sfx_068_erupt', .9 + i * .1);
        },
      }, { shape: (h) => ({ kind: 'line', x: B.x, z: B.z, f, len: e.range - dB, w: e.width, cap: h.cap ?? e.cap, los: { x: B.x, z: B.z } }), from: () => B });
    },
    icon(d) {
      for (const [x, c] of [[3, '#7a4ae0'], [15, '#b08aff']]) { d.rect(x, 3, 6, 18, '#0a0614'); d.rect(x, 3, 6, 1, c); d.rect(x, 20, 6, 1, c); d.rect(x, 3, 1, 18, c); d.rect(x + 5, 3, 1, 18, c); d.p(x + 2, 8, '#fff6dc'); d.p(x + 3, 14, '#fff6dc'); }
      d.line(9, 12, 15, 12, '#e8d4ff', 2); d.poly([[21, 10], [24, 12], [21, 14]], '#ffffff'); d.line(20, 12, 23, 12, '#ffffff');
    },
    sfx: {
      sfx_068_open: { rv: .6, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 80], [.3, 160]], a: .1, d: .3, v: .06, filt: ['lowpass', 700, 2] }); A.nz(t, { type: 'bandpass', q: 6, fc: [[0, 600], [.3, 2000]], a: .15, d: .2, v: .2 }); A.tone(t + .08, { fc: [[0, 90], [.3, 180]], a: .1, d: .3, v: .05, filt: ['lowpass', 700, 2], w: 'sawtooth' }); } },
      sfx_068_throw: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 1800], [.15, 900]], a: .02, d: .1, v: .3 }); } },
      sfx_068_swallow: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 900], [.18, 120]], a: .005, d: .15, v: .18 }); A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.2, 300]], d: .2, v: .25 }); } },
      sfx_068_erupt: { gap: .05, rv: .4, f(A, t) { A.tone(t, { fc: [[0, 160], [.12, 900]], a: .003, d: .12, v: .2 }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 800], [.12, 4000]], a: .005, d: .1, v: .45 }); } },
      sfx_068_last: { rv: .6, f(A, t) { A.tone(t, { fc: [[0, 140], [.15, 1100]], a: .003, d: .2, v: .25 }); A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 600], [.15, 4500]], a: .005, d: .15, v: .55 }); A.metal(t + .05, 1568, [1, 2.4], [.25, .12], [.4, .25], .05); } },
    },
  },

  // ---- Phoenix Rebirth: crimson ash spirals up from a burnt ring into a phoenix that spreads its wings over her, flares
  //      (the heal, a slow shaken off, the blessing) and lifts away into embers; embers keep rising round her while it lasts
  skill_069: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, b = e.buff, BA = .38;
      play('sfx_069_ash', 1);
      const G0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      flat(c, T.ashRing(), G0, { r: 2.2, lift: .06 }, 2.2, (en, k, m) => { m.rotation.z += .006; m.material.opacity = en.t < .2 ? en.t / .2 : k > .5 ? (1 - k) / .5 : 1; });
      for (let i = 0; i < 16; i++) {
        const a0 = i / 16 * TAU, y0 = .1;
        cube(c, off(G0, a0, 2, y0), i % 3 ? '#e02838' : i % 2 ? '#5a4a40' : '#ffb040', .14, BA, (en, k, m) => {
          const q = ease(k), a = a0 + q * 3, r = 2 * (1 - q) + .3; m.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + y0 + q * 2.4, p.pos.z + Math.cos(a) * r); m.scale.setScalar(.14 * (1 - q * .4));
        }, i % 3 !== 0);
      }
      // the bird: forms over her, beats its wings, flares, rises and burns away
      c.at(.22, null, () => bill(c, PHOENIX, PHOENIX_PAL, { x: p.pos.x, y: p.pos.y + 2.4, z: p.pos.z }, { px: .15, depth: 2, outline: '#2a0404' }, 1.3, (en, k, gr) => {
        const t = en.t, form = ease(t / .2), rise = t > .7 ? (t - .7) * 2.2 : 0;
        gr.position.set(p.pos.x, p.pos.y + 2.6 + rise, p.pos.z); gr.scale.set(.6 + .4 * form, (.6 + .4 * form) * (1 + Math.sin(t * 14) * .12 * (t < .7 ? 1 : 0)), 1);
        setOpacity(gr, fade(t, .16, .75, .5));
        if (t > .7 && Math.random() < .6) sparks(c, { x: gr.position.x + (Math.random() - .5) * 2.4, y: gr.position.y, z: gr.position.z }, 1, { colors: ['#ff8a3a', '#ffe06a', '#e02838'], speed: 1, gravity: -2, life: .5, size: .1 });
      }));
      // the blessing's embers round her while it holds
      let live = true;
      c.kit.add(null, b.dur + .2, (en) => {
        if (en.t > .6) live = c.core.activeBuffs().some((x) => x.id === c.id); if (!live) return false;
        if (Math.random() < .35) sparks(c, { x: p.pos.x + (Math.random() - .5) * 1.2, y: p.pos.y + .3 + Math.random() * .6, z: p.pos.z + (Math.random() - .5) * 1.2 }, 1, { colors: ['#ff8a3a', '#ffe06a'], speed: .6, gravity: -2.2, life: .6, size: .08 });
      });
      runStd(c, {
        buffAt: BA,
        windup(c) { c.hp0 = p.hp; },
        buff(c) {
          const mx = g.hero?.maxHp || p.maxHp || 100, healed = Math.max(0, p.hp - (c.hp0 ?? p.hp));
          if (healed > 0) g.floatAt?.(p.pos, Math.round(healed), 'heal', 2.2);
          if (b.cleanse && p.snareT > 0) { p.snareT = 0; p.snare = 0; g.floatAt?.(p.pos, L('ההאטה נשרפה', 'Slow burnt away'), 'exp', 2.9); }
          void mx;
          const P = { x: p.pos.x, y: p.pos.y + 1.4, z: p.pos.z };
          c.kit.flash(P, { color: '#ffb040', r: 3, life: .25 }); c.kit.shock(p.pos, { color: '#ff8a3a', r0: .4, r1: 3, life: .4 }); c.kit.wall(p.pos, { color: '#e02838', r0: .5, r1: 2.6, h: 1.2, layers: 3, life: .45 });
          sparks(c, P, 12, { colors: ['#ff8a3a', '#ffe06a', '#e02838', '#ffffff'], speed: 4, gravity: -1, life: .7, size: .12 });
          play('sfx_069_flare', 1.1);
        },
        tail: 1.2,
      });
    },
    icon(d) {
      d.disk(12, 21, 6, '#3a0808'); d.ring(12, 21, 6, '#e02838');
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) d.line(12, 11, 12 + s * (5 + i * 2), 4 + i * 2.5, ['#ffe06a', '#ff8a3a', '#e02838', '#7a0c18'][i], 2);
      d.line(12, 4, 12, 18, '#ffe06a', 2); d.disk(12, 4, 1.8, '#fff4d0'); d.line(10, 18, 8, 22, '#ff8a3a'); d.line(14, 18, 16, 22, '#ff8a3a');
    },
    sfx: {
      sfx_069_ash: { rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 300], [.4, 1600]], a: .3, d: .1, v: .35 }); A.crinkle(t, .4, .2, 2600, 1.5, .006, .015); } },
      sfx_069_flare: { rv: .7, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 400], [.3, 2400]], a: .02, d: .4, v: .6 }); A.choir(t, [67, 74, 79], .05, .3, .9, .1); A.tone(t, { fc: [[0, 660], [.6, 1320]], a: .05, d: .5, v: .06, vib: [6, 20] }); A.tone(t + .1, { w: 'sawtooth', fc: [[0, 1400], [.4, 2400], [.7, 1800]], a: .05, d: .3, v: .03, filt: ['bandpass', 2000, 4] }); } },
    },
  },

  // ---- Rupture of Tartarus: a black-red fissure splits the lane from her outward and opens with a burst; five times chained
  //      grey hands reach up out of it, clutching at the foes beside it; the opening drags ordinary foes toward the seam
  skill_070: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, [hO, hH] = e.hits, [PULL, BSLOW] = e.cc;
      lockOn(c);
      const O = { ...c.origin }, f = O.f, dx = Math.sin(f), dz = Math.cos(f), LL = laneLen(c, O.x, O.z, f, e.range), END = hH.at + hH.every * (hH.n - 1) + .3;
      const onLine = (P) => { const s = Math.max(.5, Math.min(LL, (P.x - O.x) * dx + (P.z - O.z) * dz)); return { x: O.x + dx * s, y: O.y, z: O.z + dz * s }; };
      play('sfx_070_split', 1);
      // the seam, torn from her outward, then glowing until it closes
      flat(c, T.fissure(), off(O, f, LL / 2), { w: LL, h: 2.2, f: f + PI / 2, lift: .06 }, END + .5, (en, k, m) => {
        const t = en.t, q = ease(t / hO.at); m.scale.x = Math.max(.01, LL * q); m.position.x = O.x + dx * LL * q / 2; m.position.z = O.z + dz * LL * q / 2;
        m.material.opacity = t > END ? Math.max(0, 1 - (t - END) / .5) : 1;
      });
      c.kit.trail(() => (c.t < hO.at ? { x: O.x + dx * LL * ease(c.t / hO.at), y: O.y + .2, z: O.z + dz * LL * ease(c.t / hO.at) } : null), { color: '#ff4a3a', size: .2, life: .4, dur: hO.at + .05, every: .02, jitter: .3 });
      const hand = (P, lean, life = .5) => {
        const G0 = gy(c, P.x, P.z, O.y);
        bill(c, HAND, HAND_PAL, { x: P.x, y: G0 - 1, z: P.z }, { px: .15, depth: 2, outline: '#120404' }, life, (en, k, gr) => {
          const t = en.t, up = t < .15 ? ease(t / .15) : t > life - .18 ? 1 - (t - life + .18) / .18 : 1;
          gr.position.set(P.x, G0 - 1.4 + 2.3 * up, P.z); gr.rotateZ(lean * (t > .15 ? .25 + Math.sin(t * 30) * .05 : 0)); setOpacity(gr, Math.min(1, up * 1.5));
        });
        sparks(c, { x: P.x, y: G0 + .2, z: P.z }, 3, { colors: ['#ff4a3a', '#2a0a0a', '#ffb08a'], speed: 1.5, gravity: 3, life: .4, size: .09 });
      };
      runSeq(c, {
        tail: .6,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'open') {
            // the drag toward the seam (ordinary foes fully, elites less, bosses only slowed: the data's two controls)
            for (const t of foes) { const Q = onLine(t.pos); c.core.cc(c, t, PULL, Q); if (!BSLOW.bossOnly || tierOf(t) === 'boss') c.core.cc(c, t, BSLOW, Q); c.kit.trail(() => (alive(t) && c.t < hO.at + .4 ? { x: t.pos.x, y: t.pos.y + .3, z: t.pos.z } : null), { color: '#ff4a3a', size: .14, life: .3, dur: .4, every: .03 }); }
            for (let s = 1; s < LL; s += 1.6) c.kit.debris({ x: O.x + dx * s, y: O.y + .2, z: O.z + dz * s }, { n: 2, colors: ['#2a0a0a', '#5a1a14', '#ff4a3a'], size: .2, speed: 2, up: 4, life: .8 });
            flat(c, T.fissure(), off(O, f, LL / 2), { w: LL, h: 3.2, f: f + PI / 2, lift: .08, add: true }, .5, (en, k, m) => { m.material.opacity = (1 - k) * .9; });
            g.shake?.(.35); play('sfx_070_open', 1.2);
          } else {
            const pts = foes.slice(0, 2).map((t) => { const Q = onLine(t.pos), s = Math.sign((t.pos.x - Q.x) * dz - (t.pos.z - Q.z) * dx) || 1; return { x: Q.x + dz * s * .7, z: Q.z - dx * s * .7, lean: -s }; });
            while (pts.length < 3) { const s = .8 + Math.random() * (LL - 1.2), sd = Math.random() < .5 ? -1 : 1, w = (Math.random() * .6) * sd; pts.push({ x: O.x + dx * s + dz * w, z: O.z + dz * s - dx * w, lean: -sd }); }
            for (const P of pts) hand(P, P.lean);
            for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + .8, z: t.pos.z }, { color: '#ff4a3a', r: .9, life: .14 });
            play('sfx_070_hands', .9);
          }
        },
      });
    },
    icon(d) {
      d.poly([[2, 14], [7, 11], [11, 15], [15, 10], [19, 13], [23, 10], [23, 14], [19, 17], [15, 14], [11, 19], [7, 15], [2, 18]], '#140404');
      d.line(2, 16, 7, 13, '#ff4a3a'); d.line(7, 13, 11, 17, '#ff4a3a'); d.line(11, 17, 15, 12, '#ff4a3a'); d.line(15, 12, 19, 15, '#ff4a3a'); d.line(19, 15, 23, 12, '#ff4a3a');
      for (const [x, y] of [[7, 11], [16, 9]]) { d.rect(x - 1, y - 7, 4, 6, '#8a8290'); for (let i = 0; i < 4; i++) d.line(x - 1 + i, y - 7, x - 1 + i, y - 10, '#c8c0b0'); d.rect(x - 1, y - 2, 4, 1, '#ff4a3a'); }
    },
    sfx: {
      sfx_070_split: { rv: .5, f(A, t) { A.crk(t, .5, [40, 260], .4, 1400, 'bandpass', 1); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.5, 700]], a: .3, d: .2, v: .5 }); } },
      sfx_070_open: { rv: .7, duck: [.3, .8], f(A, t) { A.tone(t, { fc: [[0, 70], [.5, 30]], a: .002, d: .5, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1800], [.5, 200]], a: .003, d: .45, v: .9 }); A.crk(t, .3, 200, .35, 2400); A.choir(t + .05, [38, 45, 50], .05, .2, .5, .06); } },
      sfx_070_hands: { gap: .15, rv: .5, f(A, t) { A.crk(t, .15, 260, .35, 1800); A.metal(t + .05, 330, [1, 1.33, 2.1], [.25, .15, .1], [.3, .2, .15], .06); A.nz(t, { buf: 'brown', type: 'lowpass', f: 500, a: .02, d: .2, v: .35 }); } },
    },
  },

  // ---- Avatar's Momentum: a segmented halo turns behind her and lights five element symbols one after another; while the
  //      blessing holds the halo keeps turning, a different symbol burning brightest every two seconds
  skill_071: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, b = e.buff, S = heroHooks(g);
      play('sfx_071_rise', 1);
      const live = () => c.core.activeBuffs().some((x) => x.id === c.id);
      flat(c, T.penta(), p.pos, { r: 1.8, lift: .06 }, 1.6, (en, k, m) => { m.rotation.z -= .02; m.material.opacity = en.t < .15 ? en.t / .15 : k > .4 ? (1 - k) / .6 : 1; });
      c.kit.shock(p.pos, { color: '#fff2c0', r0: .3, r1: 2.4, life: .4 });
      const grp = new THREE.Group(), ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat('#ffffff', { map: T.avHalo(), opacity: .9 })), syms = [];
      ring.geometry.userData.own = true; ring.scale.set(2, 2, 1); ring.renderOrder = 18; grp.add(ring);
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat('#ffffff', { map: T.sym(i), opacity: 0 })); s.geometry.userData.own = true; s.renderOrder = 19; grp.add(s); syms.push(s); }
      let spin = 0, gone = 0;
      c.kit.add(grp, b.dur + 1, (en, k, dt, cam) => {
        const t = en.t; if (t > .6 && !gone && !live()) gone = t;
        const out = gone ? clamp01((t - gone) / .4) : 0; if (out >= 1) return false;
        grp.position.set(p.pos.x, p.pos.y + 1.8 + (p.lift || 0), p.pos.z);
        if (cam) { grp.quaternion.copy(cam.quaternion); const back = V3(0, 0, -1).applyQuaternion(cam.quaternion); grp.position.addScaledVector(back, .35); }
        spin += dt * .7; const grow = ease(t / .3), hot = Math.floor(t / 2) % 5;
        ring.rotation.z = spin; ring.material.opacity = .9 * grow * (1 - out); ring.scale.setScalar(2.6 * (.4 + .6 * grow));
        syms.forEach((s, i) => {
          const a = spin + i / 5 * TAU + TAU / 10, on = clamp01((t - .12 - i * .08) / .1), big = i === hot && t > .6 ? 1.35 + Math.sin(t * 8) * .08 : 1;
          s.position.set(Math.cos(a) * 1.27 * grow, Math.sin(a) * 1.27 * grow, .02); s.scale.setScalar(.5 * big); s.material.opacity = on * (1 - out);
        });
      });
      for (let i = 0; i < 5; i++) c.at(.12 + i * .08, null, () => play('sfx_071_sym', .5 + i * .05));
      runStd(c, {
        buffAt: .1,
        buff(c) {
          if (live()) S.ccRes = { gid: 'grp:' + b.group, id: c.id, amt: b.cc || 0 };
          c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.5, z: p.pos.z }, { color: '#fff2c0', r: 2.2, life: .2 });
        },
        tail: .6,
      });
    },
    icon(d) {
      d.disk(12, 12, 11, '#2a1a08');
      for (let i = 0; i < 5; i++) { const a0 = i / 5 * PI * 2 + .2, a1 = (i + 1) / 5 * PI * 2 - .2; d.ring(12, 12, 9, '#fff2c0', a0, a1, 2); }
      const col = ['#ff6a1a', '#3a8ad8', '#9ae8ff', '#e0b070', '#fff2c0'];
      for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 - PI / 2; d.disk(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, 2, col[i]); }
      d.poly([[12, 7], [14, 12], [12, 17], [10, 12]], '#ffd24a'); d.p(12, 12, '#ffffff');
    },
    sfx: {
      sfx_071_rise: { rv: .7, f(A, t) { A.choir(t, [64, 71, 76, 83], .15, .3, .8, .09); A.tone(t, { fc: [[0, 330], [.4, 660]], a: .05, d: .4, v: .06 }); A.metal(t + .3, 1318.5, [1, 2.76], [.3, .15], [.8, .5], .05); } },
      sfx_071_sym: { gap: .04, rv: .5, f(A, t) { A.metal(t, 1046.5, [1, 2.4], [.3, .12], [.3, .2], .05); } },
    },
  },

  // ---- Primordial Lance: stone, fire, ice and star fragments orbit her hand and close in while a five-segment meter fills
  //      over her head; on release the banded spear flies the lane and pierces; a full charge throws it whole, an early
  //      release a smaller one for less
  skill_072: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, CH = e.charge || .8, hFull = e.hits.find((h) => h.cond === 'full'), hAlt = e.hits.find((h) => h.cond === 'alt');
      lockOn(c);
      const keys = []; (g.hero?.slots || []).forEach((id, i) => { if (id === c.id) keys.push('skill' + i); });
      const holding = () => keys.some((k) => { try { return held(k); } catch { return false; } });
      const manual = keys.length > 0 && holding(); // a tap, a click or a touch charges in full by itself
      let q = 0, fired = false;
      play('sfx_072_charge', 1);
      // the fragments, tightening round her hand as the charge rises
      const FC = ['#a89878', '#ff8a3a', '#bfe8ff', '#fff2c0'], MC = ['#ff6a1a', '#ff9a3a', '#ffc24a', '#ffe06a', '#fff2b0'], hand = () => at(p, p.facing + .35, .45, 1.35);
      for (let i = 0; i < 12; i++) cube(c, hand(), FC[i % 4], .12, CH + .25, (en, k, m) => {
        if (fired) return false;
        const a = i / 12 * TAU + en.t * (4 + q * 10), r = 1.6 - q * 1.2, H = hand(), tilt = i % 2 ? .5 : -.5;
        m.position.set(H.x + Math.sin(a) * r, H.y + Math.cos(a) * r * tilt * .6, H.z + Math.cos(a) * r); m.rotation.y += .2; m.scale.setScalar(.17 + q * .07);
      }, i % 4 !== 0);
      // the meter: five segments over her head
      const meter = new THREE.Group(), segs = [];
      for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(BOX(), mat('#3a2a1a', { opacity: .9 })); m.scale.set(.2, .14, .04); m.position.x = (i - 2) * .24; m.renderOrder = 21; meter.add(m); segs.push(m); }
      const frame = new THREE.Mesh(BOX(), mat('#1a1008', { opacity: .75 })); frame.scale.set(1.3, .24, .02); frame.position.z = -.03; frame.renderOrder = 20; meter.add(frame);
      c.kit.add(meter, CH + .6, (en, k, dt, cam) => {
        meter.position.set(p.pos.x, p.pos.y + 2.55 + (p.lift || 0), p.pos.z); if (cam) meter.quaternion.copy(cam.quaternion);
        segs.forEach((s, i) => { const lit = q * 5 >= i + 1 - 1e-6; s.material.color.set(lit ? (q >= 1 ? '#ffffff' : MC[i]) : '#3a2a1a'); });
        if (fired) { const o = clamp01((en.t - en.ft) / .25); segs.forEach((s) => { s.material.opacity = .9 * (1 - o); }); frame.material.opacity = .75 * (1 - o); if (o >= 1) return false; } else en.ft = en.t;
      });
      const spear = flatVox(c, PLANCE, PLANCE_PAL, hand(), { px: .12, depth: 2, outline: '#1a1008', dir: c.origin.f, opacity: 0 }, CH + .3, (en, k, hold) => {
        if (fired) return false; const H = hand(); hold.position.set(H.x, H.y, H.z); hold.rotation.y = c.origin.f + PI; opacity(hold, q * .95);
      });
      void spear;
      const fire = (full) => {
        if (fired) return; fired = true;
        const h = full ? hFull : hAlt, f = c.origin.f, dx = Math.sin(f), dz = Math.cos(f), H = hand(), LL = laneLen(c, c.origin.x, c.origin.z, f, e.range), px = full ? .14 : .1;
        c.at(c.t, 'hit', () => {
          const sh = shapeFor(c, h); strikeSet(c, h, 0, sh, null, false, { from: () => H });
          const fly = flatVox(c, PLANCE, PLANCE_PAL, H, { px, depth: 2, outline: '#1a1008', dir: f }, .2, (en, k, hold) => { const d = LL * ease(k * 1.4); hold.position.set(H.x + dx * d, H.y - k * .3, H.z + dz * d); hold.rotation.y = f + PI; });
          fly.launched = true;
          c.kit.trail(() => (fly.dead ? null : fly.obj.position), { color: full ? '#fff2c0' : '#ffb040', size: full ? .22 : .15, life: .3, dur: .22, every: .01, jitter: .12 });
          const mid = { x: c.origin.x + dx * LL / 2, y: c.origin.y, z: c.origin.z + dz * LL / 2 };
          flat(c, T.pierce(), mid, { w: LL, h: full ? 1.1 : .7, f: f + PI / 2, lift: .07 }, 1.4, (en, k, m) => { const s = ease(en.t / .12); m.scale.x = LL * s; m.position.x = c.origin.x + dx * LL * s / 2; m.position.z = c.origin.z + dz * LL * s / 2; m.material.opacity = k > .5 ? (1 - k) / .5 : 1; });
          c.at(c.t + .18, null, () => { const Pz = { x: c.origin.x + dx * LL, y: gy(c, c.origin.x + dx * LL, c.origin.z + dz * LL, c.origin.y) + .8, z: c.origin.z + dz * LL }; c.kit.debris(Pz, { n: 8, colors: FC, size: .14, speed: 3, up: 3, life: .7 }); c.kit.flash(Pz, { color: '#fff2c0', r: 1.4, life: .14 }); });
          c.kit.flash(H, { color: full ? '#ffffff' : '#ffb040', r: full ? 1.8 : 1.1, life: .14 });
          play(full ? 'sfx_072_full' : 'sfx_072_early', 1.1); g.shake?.(full ? .3 : .15);
        });
      };
      runSeq(c, {
        tail: .45,
        impact(c, h, ctr, foes) { for (const t of foes) { c.kit.flash({ x: t.pos.x, y: t.pos.y + 1.1, z: t.pos.z }, { color: '#fff2c0', r: 1.1, life: .14 }); sparks(c, { x: t.pos.x, y: t.pos.y + 1.1, z: t.pos.z }, 5, { colors: FC, speed: 3, life: .35, size: .09 }); } if (foes.length) g.hitstop?.(.05); },
      }, { skip: () => true });
      // the charge: polled every frame-ish on the cast's own clock; a held key released early throws at once
      const poll = () => {
        if (fired) return;
        q = Math.min(1, c.t / CH);
        if (q >= 1 && !c.flags.ready) { c.flags.ready = true; play('sfx_072_ready', .8); c.kit.flash(at(p, p.facing + .35, .45, 1.35), { color: '#ffffff', r: 1.1, life: .12 }); }
        if (manual && !holding() && c.t < CH) { c.at(c.t + .05, null, () => fire(false)); return; }
        if (c.t >= hFull.at) { fire(true); return; }
        c.at(c.t + .02, null, poll);
      };
      c.at(.02, null, poll);
      c.finish(Math.max(e.dur, hFull.at + .3));
    },
    icon(d) {
      d.line(3, 21, 19, 5, '#a89878', 2); d.line(10, 14, 15, 9, '#ff8a3a', 2); d.line(15, 9, 18, 6, '#bfe8ff', 2); d.poly([[17, 4], [22, 2], [20, 7]], '#fff2c0'); d.p(21, 3, '#ffffff');
      for (const [x, y, c] of [[6, 8, '#ff8a3a'], [9, 4, '#bfe8ff'], [15, 17, '#a89878'], [20, 13, '#fff2c0']]) d.rect(x, y, 2, 2, c);
      for (let i = 0; i < 5; i++) d.rect(2 + i * 3, 1, 2, 1, i < 4 ? '#ffd24a' : '#5a4010');
    },
    sfx: {
      sfx_072_charge: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 220], [.8, 880]], a: .1, d: .2, v: .07, vib: [9, 30] }); A.nz(t, { type: 'bandpass', q: 5, fc: [[0, 500], [.8, 3200]], a: .6, d: .15, v: .18 }); A.crk(t, .8, [60, 260], .2, 3000); } },
      sfx_072_ready: { rv: .4, f(A, t) { A.metal(t, 1568, [1, 2.76], [.35, .15], [.4, .25], .06); } },
      sfx_072_full: { rv: .6, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 600], [.2, 5000]], a: .005, d: .18, v: .7 }); A.tone(t, { fc: [[0, 180], [.25, 60]], a: .002, d: .3, v: .6 }); A.metal(t + .02, 784, [1, 2.76, 5.4], [.4, .25, .1], [.7, .5, .3], .07); } },
      sfx_072_early: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 700], [.15, 3000]], a: .005, d: .12, v: .45 }); A.tone(t, { fc: [[0, 220], [.2, 90]], a: .002, d: .2, v: .35 }); } },
    },
  },

  // ---- Star-Eater's Compass: four constellation needles circle a compass of stars under one foe, slow, swing round to point
  //      at it, and a star-point falls from the sky on it; if it slipped behind cover the star falls where it was last seen
  skill_084: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, h0 = e.hits[0], TS = h0.at, O = { ...c.origin };
      const T0 = c.markTgt = lockOn(c);
      const last = T0 ? { x: T0.pos.x, y: T0.pos.y, z: T0.pos.z } : c.aimPoint(e.range); let valid = !!T0;
      const track = () => { if (T0 && alive(T0) && Math.hypot(T0.pos.x - O.x, T0.pos.z - O.z) <= e.range + 1.5 && losClear(g, O, T0.pos)) { last.x = T0.pos.x; last.y = T0.pos.y; last.z = T0.pos.z; valid = true; } else valid = false; return last; };
      play('sfx_084_mark', .9);
      flat(c, T.compass(), last, { r: 1.5, lift: .06 }, TS + .4, (en, k, m) => { const P = track(); m.position.set(P.x, gy(c, P.x, P.z, P.y) + .06, P.z); m.rotation.z += .015; m.material.opacity = fade(en.t, .15, TS, .3) * (valid ? 1 : .55); }).launched = true;
      // the needles: round the foe, fast then slower, swinging to point inward as they align
      for (let i = 0; i < 4; i++) {
        const nd = flatVox(c, NEEDLE, NEEDLE_PAL, last, { px: .09, depth: 1, outline: '#10183a', dir: 0 }, TS + .25, (en, k, hold, dt) => {
          const t = en.t, P = last, sp = t < TS - .15 ? 9 * (1 - t / TS) + 2 : 0, al = clamp01((t - (TS - .35)) / .2);
          en.a = (en.a ?? i * PI / 2) + sp * dt; const a = en.a, r = t > TS ? 1.3 * (1 + (t - TS) * 6) : 1.3;
          hold.position.set(P.x + Math.sin(a) * r, gy(c, P.x, P.z, P.y) + .4, P.z + Math.cos(a) * r);
          hold.rotation.y = (a + PI) * al + (a + PI / 2) * (1 - al) + PI; opacity(hold, t > TS ? Math.max(0, 1 - (t - TS) / .25) : Math.min(1, t / .15));
        });
        nd.launched = true;
      }
      c.at(TS - .35, null, () => { play('sfx_084_align', .9); c.kit.flash({ x: last.x, y: last.y + .6, z: last.z }, { color: '#9ab8ff', r: 1.2, life: .14 }); });
      // the star-point, falling on the last valid place
      c.at(TS - .18, null, () => {
        const top = { x: last.x, y: last.y + 9, z: last.z };
        const s = bill(c, STARPT, STARPT_PAL, top, { px: .14, depth: 1, outline: '#3a4a9a' }, .2, (en, k, gr) => { gr.position.set(last.x, last.y + 9 - 8 * k * k, last.z); gr.rotateZ(en.t * 20); });
        s.launched = true; c.kit.trail(() => (s.dead ? null : s.obj.position), { color: '#fff2c0', size: .2, life: .3, dur: .2, every: .012 });
        play('sfx_084_fall', 1);
      });
      runSeq(c, {
        tail: .5,
        impact(c, h, ctr, foes) {
          const P = { ...last };
          flat(c, T.starBurst(), P, { r: 1.6, lift: .08 }, .8, (en, k, m) => { m.rotation.z += .02; m.material.opacity = 1 - k; }).launched = true;
          c.kit.shock(P, { color: '#9ab8ff', r0: .2, r1: 2.2, life: .3 }); c.kit.flash({ x: P.x, y: P.y + 1, z: P.z }, { color: '#fff6dc', r: 1.8, life: .18 });
          sparks(c, { x: P.x, y: P.y + .8, z: P.z }, 8, { colors: ['#fff2c0', '#9ab8ff', '#ffffff'], speed: 3, life: .45, size: .1 });
          if (foes.length) g.hitstop?.(.05);
          play('sfx_084_hit', 1.1);
        },
      }, { shape: () => { track(); return valid && T0 ? [T0] : { kind: 'circle', x: last.x, z: last.z, r: .6, cap: 1, los: { x: O.x, z: O.z } }; }, from: () => last });
    },
    icon(d) {
      d.disk(12, 12, 10, '#0e1630'); d.ring(12, 12, 10, '#9ab8ff');
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; d.line(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, 12 + Math.cos(a) * 4, 12 + Math.sin(a) * 4, '#fff2c0'); d.p(12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, '#ffffff'); }
      d.poly([[12, 7], [13, 11], [17, 12], [13, 13], [12, 17], [11, 13], [7, 12], [11, 11]], '#ffffff');
    },
    sfx: {
      sfx_084_mark: { rv: .6, f(A, t) { for (let i = 0; i < 4; i++) A.tone(t + i * .07, { f: [1568, 1976, 2349, 2637][i], a: .003, d: .3, v: .03 }); } },
      sfx_084_align: { rv: .5, f(A, t) { A.metal(t, 1318.5, [1, 2.4, 3.9], [.3, .15, .08], [.5, .3, .2], .05); A.crk(t, .1, 400, .25, 4200); } },
      sfx_084_fall: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 3200], [.2, 800]], a: .01, d: .05, v: .07 }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 5000], [.2, 1200]], a: .05, d: .05, v: .2 }); } },
      sfx_084_hit: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 140], [.3, 50]], a: .002, d: .3, v: .5 }); A.nz(t, { type: 'highpass', f: 2400, d: .08, v: .5 }); A.metal(t, 1046.5, [1, 2.76, 5.4], [.4, .2, .1], [1, .6, .3], .06); } },
    },
  },

  // ---- PRIMORDIAL OLYMPUS BREAKS (ultimate V, level 299): the last and largest skill of the Path.
  //   telegraph  (0 - .9)   the sky fractures into a layered Greek firmament; a titan rises against the horizon, bracing it;
  //                         primordial fire traces a sigil under her and the 14 m boundary burns in
  //   titan      (.9)       the titan heaves: the whole field cracks under its weight
  //   rings      (1.6-2.65) four element rings run out from her: fire, ice, lightning, earth
  //   dragon     (1.3-3.1)  a dragon of ember scales and stars crosses the sky
  //   convergence(3.2)      meteors from every side converge on her spot; the debris they throw hangs in the air
  //   ascent     (3.3-4.45) she rises; marble, lightning, flame, ice and stars fly up into a colossal blade over her
  //   primordial (4.6)      the blade falls with her: nested rings, secondary waves, column drums and scale shards thrown,
  //                         bolts branching out, a constellation scar left burnt in the ground
  //   recovery   (4.6-5.9)  the sky closes, the titan sinks, the scar fades
  skill_096: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, R = e.radius, C0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      const [hT, hR, hC, hP] = e.hits, TT = hT.at, TR = hR.at, TC = hC.at, TP = hP.at, END = TP + 1.3;
      const cam = g.skillFx?.camera;
      p.inv = Math.max(p.inv || 0, TP + .15); c.liftOwner = true;
      play('sfx_096_tell', 1.2);
      // ---------- telegraph: the boundary, the first blow's ring, the fire sigil traced by a comet of flame
      flat(c, T.primRing(), C0, { r: R, lift: .08 }, END, (en, k, m) => { m.rotation.z -= .0015; m.material.opacity = fade(en.t, .5, TP + .2, .8); });
      c.kit.telegraph(C0, { r: R * .45, life: TT, color: '#ffd24a' });
      flat(c, T.primSigil(), C0, { r: 6.4, lift: .09 }, END, (en, k, m) => { const t = en.t; m.rotation.z += t < TP ? .004 : .02; m.material.opacity = (t < .8 ? clamp01((t - .05) / .75) : t > TP ? Math.max(0, 1 - (t - TP) / .6) : 1) * .95; m.scale.setScalar(12.8 * (t > TP ? 1 + (t - TP) * .6 : 1)); });
      const comet = cube(c, off(C0, 0, 6.2, .3), '#ffb040', .3, .8, (en, k, m) => { const a = k * TAU * 1.05; m.position.set(C0.x + Math.sin(a) * 6.2, gy(c, C0.x + Math.sin(a) * 6.2, C0.z + Math.cos(a) * 6.2, C0.y) + .3, C0.z + Math.cos(a) * 6.2); });
      c.kit.trail(() => (comet.dead ? null : comet.obj.position), { color: '#ff8a3a', size: .26, life: .45, dur: .8, every: .012, jitter: .1 });
      // ---------- the sky: a firmament plate fractures (its cracks spread), a titan rises against it, bracing it
      const SKY = skyAt(cam, C0, 0, .8, 11), SH = skySize(cam, SKY, .37), SW = SH * 3;
      card(c, T.firmament(), SKY, { w: SW, h: SH, opacity: 0, order: 1 }, END + .3, (en, k, m) => {
        const t = en.t; m.material.opacity = (t < .7 ? t / .7 : t > TP + .2 ? Math.max(0, 1 - (t - TP - .2) / .9) : 1) * .58;
        m.scale.set(SW * (t > TP + .2 ? 1 + (t - TP - .2) * .3 : 1), SH, 1);
      });
      card(c, T.fracture(), { x: SKY.x, y: SKY.y, z: SKY.z }, { w: SW, h: SH, opacity: 0, order: 3, add: true }, END + .3, (en, k, m) => {
        const t = en.t, steps = Math.min(4, Math.floor(t / .2)), spread = .25 + steps * .19 + (t > TT ? .0 : 0);
        m.scale.set(SW * Math.min(1, spread), SH * Math.min(1, spread), 1);
        m.material.opacity = (t > TP + .1 ? Math.max(0, 1 - (t - TP - .1) / .7) : 1) * (t > TP - .05 && t < TP + .15 ? .95 : .62);
      });
      for (let i = 1; i <= 4; i++) c.at(i * .2, null, () => play('sfx_096_crack', .7 + i * .08));
      const TIT = skyAt(cam, C0, 0, .76, 9.5), TW = skySize(cam, TIT, .36);
      card(c, T.titan(), TIT, { w: TW, h: TW, opacity: 0, order: 2 }, END + .4, (en, k, m) => {
        const t = en.t, rise = ease((t - .1) / .7), heave = t > TT - .15 && t < TT + .25 ? Math.sin((t - TT + .15) / .4 * PI) : 0, sink = t > TP + .3 ? (t - TP - .3) * .8 : 0;
        m.position.set(TIT.x, TIT.y - TW * (.45 * (1 - rise) + sink) - heave * TW * .06, TIT.z); m.scale.set(TW * (1 + heave * .05), TW, 1);
        m.material.opacity = (t < .1 ? 0 : t > TP + .3 ? Math.max(0, 1 - (t - TP - .3) / .8) : Math.min(1, (t - .1) / .4)) * .86;
      });
      // ---------- the dragon: a head and 26 scales riding one path across the sky, stars round it
      const DR0 = 1.25, DRT = 1.85;
      const dpos = (q) => skyAt(cam, C0, -1.35 + 2.7 * q, .62 + Math.sin(q * TAU * 1.2) * .1, 10 + Math.sin(q * PI) * 1.5);
      c.at(DR0 - .1, null, () => play('sfx_096_dragon', 1.1));
      c.at(DR0, null, () => {
        const grp = new THREE.Group(), N = 26, segs = [], sz = skySize(cam, dpos(.5), .055);
        for (let i = 0; i < N; i++) { const star = i % 5 === 4, m = new THREE.Mesh(BOX(), star ? glow('#fff2c0', 1) : mat(['#ff6a4a', '#ffb040', '#c8301a'][i % 3])); m.renderOrder = 2; grp.add(m); segs.push({ m, s: sz * (1 - i / N * .65) * (star ? .5 : 1), star }); }
        const head = voxel(DRAKE, DRAKE_PAL, { px: sz * .32, depth: 2, outline: '#2a0804' }); head.renderOrder = 3; grp.add(head);
        c.kit.add(grp, DRT + .1, (en, k, dt, cam2) => {
          const q = en.t / DRT, H = dpos(q), H2 = dpos(q + .01);
          head.position.set(H.x, H.y, H.z); if (cam2) { head.quaternion.copy(cam2.quaternion); const a = V3(H.x, H.y, H.z).project(cam2), b = V3(H2.x, H2.y, H2.z).project(cam2); head.rotateZ(Math.atan2((b.y - a.y), (b.x - a.x) * (cam2.aspect || 1.6))); }
          segs.forEach((S, i) => { const P = dpos(q - (i + 1) * .016); S.m.position.set(P.x, P.y + (S.star ? Math.sin(en.t * 9 + i) * S.s * 2 : 0), P.z); S.m.scale.setScalar(S.s); S.m.rotation.set(en.t * 3 + i, en.t * 2, 0); S.m.visible = q - (i + 1) * .016 > -.05; });
          if (Math.random() < .5) { const P = dpos(q - Math.random() * .3); sparks(c, P, 1, { colors: ['#ff8a3a', '#ffe06a', '#fff2c0'], speed: .6, gravity: 2, life: .6, size: .16 }); }
          setOpacity(grp, q > .92 ? (1 - q) / .08 : 1);
        });
      });
      // ---------- meteors converging on her spot
      c.at(TC - .7, null, () => play('sfx_096_meteor', 1.1));
      for (let i = 0; i < 7; i++) {
        const fl = .55 + (i % 3) * .1, t0 = TC - fl, a = i / 7 * TAU + .3, M0 = off(C0, a, 11 + (i % 2) * 3, 15);
        c.at(t0, null, () => {
          const m = cube(c, M0, i % 2 ? '#ffb040' : '#ff6a4a', .55, fl, (en, k, mm) => { const q = k * k; mm.position.set(M0.x + (C0.x - M0.x) * q, M0.y + (C0.y + .5 - M0.y) * q, M0.z + (C0.z - M0.z) * q); mm.rotation.x += .2; mm.rotation.y += .3; });
          c.kit.trail(() => (m.dead ? null : m.obj.position), { color: i % 2 ? '#ffd24a' : '#ff6a4a', size: .4, life: .35, dur: fl, every: .02, jitter: .2 });
        });
      }
      // ---------- the ascent: she rises, the hanging debris and the five materials fly up into the blade
      const RISE0 = TC + .1, TOP = 3.1, DIVE = TP - .14;
      c.kit.add(null, TP + .1, (en) => {
        const t = en.t; if (t < RISE0) return;
        p.lift = t < DIVE ? TOP * ease((t - RISE0) / .7) + Math.sin(t * 6) * .06 * clamp01((t - RISE0 - .7) / .2) : TOP * Math.max(0, 1 - ((t - DIVE) / (TP - DIVE)) ** 2);
        if (t >= TP) { p.lift = 0; return false; }
      });
      c.at(RISE0, null, () => play('sfx_096_rise', 1.1));
      const BL = PRIMBLADE.length * .26, bladeY = () => C0.y + TOP + 1.6 + BL / 2;
      c.at(RISE0 + .2, null, () => {
        const ent = bill(c, PRIMBLADE, PRIMBLADE_PAL, { x: C0.x, y: bladeY(), z: C0.z }, { px: .26, depth: 2, outline: '#2a1a08', rot: PI }, TP - RISE0 - .2 + .35, (en, k, gr) => {
          const t = en.t + RISE0 + .2, form = ease((t - RISE0 - .2) / (DIVE - RISE0 - .4));
          let y = bladeY() + (1 - form) * 2;
          if (t > DIVE - .2 && t < DIVE) y += (t - DIVE + .2) * 4; // the wind-up
          if (t >= DIVE) { const q = clamp01((t - DIVE) / (TP - DIVE)); y = bladeY() + .8 - (bladeY() + .8 - (C0.y + BL / 2 - .9)) * q * q; }
          gr.position.set(C0.x, y, C0.z); gr.scale.setScalar(.35 + .65 * form);
          setOpacity(gr, (t > TP + .05 ? Math.max(0, 1 - (t - TP - .05) / .3) : Math.min(1, form * 1.3)) * .96);
        });
        void ent;
      });
      // ---------- the blows (anchored on her spot)
      runSeq(c, {
        tail: 1.3,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'titan') {
            g.shake?.(.6); g.hitstop?.(.06); play('sfx_096_titan', 1.3);
            c.kit.groundMark(C0, { kind: 'crack', r: 8, color: '#e0b070', life: 4.2, fade: .3 });
            c.kit.wall(C0, { color: '#e0b070', r0: 1, r1: R, h: 1.4, layers: 3, life: .6 });
            c.kit.shock(C0, { color: '#f0d8a8', r0: .5, r1: R, life: .6 });
            c.kit.debris(C0, { n: 10, slab: true, colors: ['#f4f0e6', '#d8d2c4', '#8a7454'], size: .5, speed: 6, up: 6, life: 1.4, r0: 2, gravity: 18 });
            for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#f0d8a8', r: 1.3, life: .16 });
          } else if (h.phase === 'ring') {
            const col = ['#ff6a1a', '#bfe8ff', '#9ae8ff', '#c89058'][i];
            flat(c, T.eleRing(i), C0, { r: 1, lift: .1 + i * .005 }, .6, (en, k, m) => { const r = 1 + (R - 1) * (1 - (1 - k) ** 2); m.scale.set(r * 2, r * 2, 1); m.material.opacity = k > .7 ? (1 - k) / .3 : 1; });
            c.kit.wall(C0, { color: col, r0: 1, r1: R, h: 1, layers: 3, life: .55 });
            if (i === 0) { for (const t of foes) sparks(c, { x: t.pos.x, y: t.pos.y + .8, z: t.pos.z }, 5, { colors: ['#ff6a1a', '#ffe06a', '#5a1004'], speed: 2, gravity: -2, life: .5, size: .1 }); play('sfx_096_fire', 1); }
            if (i === 1) { for (let j = 0; j < 8; j++) { const P = off(C0, j / 8 * TAU + .2, R * .55); P.y = gy(c, P.x, P.z, C0.y); bill(c, ICE, ICE_PAL, { x: P.x, y: P.y + .4, z: P.z }, { px: .14, depth: 2, outline: '#1a3a5a' }, .8, (en, k, gr) => { gr.position.y = P.y - .6 + 1.2 * ease(en.t / .12); setOpacity(gr, k > .6 ? (1 - k) / .4 : 1); }); } play('sfx_096_ice', 1); }
            if (i === 2) { for (let j = 0; j < 6; j++) { const P = off(C0, j / 6 * TAU + Math.random() * .4, R * (.4 + Math.random() * .5)); P.y = gy(c, P.x, P.z, C0.y); bolt(c, { x: P.x, y: P.y + 12, z: P.z }, { x: P.x, y: P.y + .1, z: P.z }, { color: '#9ae8ff', n: 8, jit: .7, forks: 3, life: .2 }); } for (const t of foes.slice(0, 5)) bolt(c, { x: C0.x, y: C0.y + 1.2, z: C0.z }, { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#9ae8ff', n: 6, jit: .5, forks: 1, life: .16 }); play('sfx_096_bolt', 1); }
            if (i === 3) { for (let j = 0; j < 6; j++) c.kit.debris(off(C0, j / 6 * TAU, R * .6, .2), { n: 2, colors: ['#8a6a3a', '#c89058', '#3a2410'], size: .35, speed: 2, up: 6, life: 1 }); c.kit.groundMark(C0, { kind: 'crack', r: R * .7, color: '#c89058', life: 2, fade: .4 }); play('sfx_096_earth', 1); }
            g.shake?.(.18);
          } else if (h.phase === 'convergence') {
            g.flash?.(.18, '#ffd8a0'); g.shake?.(.7); g.hitstop?.(.08); play('sfx_096_conv', 1.3);
            c.kit.flash({ x: C0.x, y: C0.y + 1, z: C0.z }, { color: '#ffb040', r: 6, life: .3 });
            c.kit.shock(C0, { color: '#ff6a1a', r0: .5, r1: R * .8, life: .5 }); c.kit.wall(C0, { color: '#ffb040', r0: .5, r1: R * .8, h: 1.6, layers: 4, life: .5 });
            c.kit.groundMark(C0, { kind: 'scorch', r: 5, color: '#5a1a08', life: 3, fade: .4 });
            // the debris they throw up hangs in the air, turning slowly, then is drawn up into the blade
            const grp = new THREE.Group(), bits = [], COLS = ['#f4f0e6', '#d8d2c4', '#9ae8ff', '#ff8a3a', '#d8f4ff', '#fff2c0'];
            for (let j = 0; j < 22; j++) { const a = Math.random() * TAU, r = 2 + Math.random() * 6, cc = COLS[j % 6], m = new THREE.Mesh(BOX(), j % 6 >= 2 ? glow(cc, 1) : mat(cc)); const s = j % 6 < 2 ? .35 + Math.random() * .3 : .16; m.scale.set(s * (j % 6 < 2 ? 1.6 : 1), s * (j % 6 < 2 ? .6 : 1), s); m.renderOrder = 6; grp.add(m); bits.push({ m, a, r, y: 1.5 + Math.random() * 3.5, sp: (Math.random() - .5) * 2, d: Math.random() * .3 }); }
            c.kit.add(grp, TP - TC + .1, (en) => {
              const t = en.t;
              for (const B of bits) {
                const up = ease(t / .45), pull = clamp01((t - .55 - B.d) / .6), Y = bladeY() - BL * .2;
                const x = C0.x + Math.sin(B.a + t * .2) * B.r, z = C0.z + Math.cos(B.a + t * .2) * B.r, y = C0.y + B.y * up + Math.sin(t * 2 + B.a) * .1;
                B.m.position.set(x + (C0.x - x) * pull * pull, y + (Y - y) * pull * pull, z + (C0.z - z) * pull * pull); B.m.rotation.x += .02 * B.sp; B.m.rotation.y += .03 * B.sp;
                B.m.visible = pull < .98;
              }
            });
            for (const t of foes) c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#ffb040', r: 1.4, life: .18 });
          } else { // ---------- the primordial strike
            g.flash?.(.36, '#fff0d0'); g.shake?.(1); g.hitstop?.(.16);
            play('sfx_096_impact', 1.5); c.at(c.t + .5, null, () => play('sfx_096_tail', 1.1));
            beam(c, { x: C0.x, y: C0.y, z: C0.z }, { x: C0.x, y: C0.y + 16, z: C0.z }, { w: .6, color: '#ffd24a', core: '#ffffff' }, .35);
            c.kit.flash({ x: C0.x, y: C0.y + 1.4, z: C0.z }, { color: '#fff6dc', r: 7, life: .32 });
            const rings = [['#ffffff', R * 1.1, .7, 0], ['#ffd24a', R * .85, .6, .08], ['#e02838', R * .6, .55, .16], ['#9ae8ff', R * .95, .6, .24]];
            for (const [col, r1, life, d] of rings) c.at(c.t + d, null, () => c.kit.shock(C0, { color: col, r0: .4, r1, life }));
            c.kit.wall(C0, { color: '#ffd24a', r0: .5, r1: R * 1.1, h: 2.4, layers: 4, life: .7 });
            for (const [d, col, h] of [[.35, '#e02838', 1.6], [.7, '#c89058', 1.1]]) c.at(c.t + d, null, () => { c.kit.wall(C0, { color: col, r0: 1, r1: R, h, layers: 3, life: .6 }); g.shake?.(.25); });
            flat(c, T.constelScar(), C0, { r: 9, lift: .11 }, 3.6, (en, k, m) => { m.material.opacity = en.t < .1 ? en.t / .1 : k > .6 ? (1 - k) / .4 : 1; });
            c.kit.groundMark(C0, { kind: 'crack', r: R * .6, color: '#ffd24a', life: 3.4, fade: .4 });
            for (let j = 0; j < 10; j++) { const a = j / 10 * TAU + Math.random() * .3, P = off(C0, a, R * (.45 + Math.random() * .3)); P.y = gy(c, P.x, P.z, C0.y) + .2; bolt(c, { x: C0.x, y: C0.y + .6, z: C0.z }, P, { color: j % 2 ? '#9ae8ff' : '#ffd24a', n: 8, jit: .6, forks: 3, forkLen: 1.4, life: .26 }); }
            for (let j = 0; j < 6; j++) {
              const a = j / 6 * TAU + .4, sp = 5 + Math.random() * 3, rotS = (Math.random() - .5) * 8; let x = C0.x, y = C0.y + 1, z = C0.z, vy = 7 + Math.random() * 3;
              bill(c, DRUM, DRUM_PAL, { x, y, z }, { px: .14, depth: 3, outline: '#5a5040' }, 1.5, (en, k, gr, dt) => {
                const G0 = gy(c, x, z, C0.y) + .3; vy -= 18 * dt; x += Math.sin(a) * sp * dt * (y > G0 ? 1 : 0); z += Math.cos(a) * sp * dt * (y > G0 ? 1 : 0); y = Math.max(G0, y + vy * dt); if (y <= G0) vy = Math.abs(vy) > 2 ? Math.abs(vy) * .25 : 0;
                gr.position.set(x, y, z); gr.rotateZ(en.t * rotS); setOpacity(gr, k > .75 ? (1 - k) / .25 : 1);
              });
            }
            c.kit.debris(C0, { n: 14, colors: ['#ff6a4a', '#ffb040', '#c8301a', '#fff2c0'], size: .16, speed: 9, up: 7, life: 1.2, r0: .8 });
            c.kit.debris(C0, { n: 8, slab: true, colors: ['#f4f0e6', '#d8d2c4'], size: .5, speed: 6, up: 8, life: 1.5, r0: 1, gravity: 18 });
            for (const t of foes) { c.kit.flash({ x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, { color: '#ffffff', r: 1.6, life: .2 }); sparks(c, { x: t.pos.x, y: t.pos.y + 1, z: t.pos.z }, 4, { colors: ['#ffd24a', '#9ae8ff', '#ff6a1a', '#ffffff'], speed: 3, life: .4, size: .1 }); }
          }
        },
      }, { shape: () => ({ kind: 'circle', x: C0.x, z: C0.z, r: R, cap: e.cap, los: { x: C0.x, z: C0.z } }), from: () => C0 });
    },
    icon(d) {
      d.disk(12, 12, 11.5, '#140a1a');
      d.poly([[1, 13], [12, 4], [23, 13]], '#d8d2c4'); d.poly([[4, 12], [12, 6], [20, 12]], '#f4f0e6'); d.rect(2, 13, 20, 2, '#b8b0a0');
      for (const x of [4, 8, 15, 19]) d.rect(x, 15, 2, 6, '#d8d2c4');
      d.line(12, 2, 12, 22, '#ffd24a', 3); d.line(12, 3, 12, 21, '#ffffff'); d.rect(9, 6, 7, 1, '#ffd24a'); d.p(12, 23, '#ff6a1a');
      d.line(6, 9, 9, 12, '#140a1a'); d.line(17, 8, 15, 12, '#140a1a'); d.p(4, 4, '#9ae8ff'); d.p(20, 3, '#fff2c0'); d.p(21, 6, '#ff6a1a');
    },
    sfx: {
      sfx_096_tell: { rv: 1, duck: [.4, 1.6], f(A, t) { A.choir(t, [36, 43, 48, 55, 60], .6, .4, 1, .14); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 120], [.9, 500]], a: .7, d: .4, v: .7 }); A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.9, 41]], a: .5, d: .5, v: .09, filt: ['lowpass', 300, 1] }); } },
      sfx_096_crack: { gap: .08, rv: .7, f(A, t) { A.crk(t, .14, 500, .35, 4200); A.metal(t, 2093, [1, 2.76], [.15, .08], [.3, .2], .03); } },
      sfx_096_titan: { rv: .9, duck: [.4, 1.2], f(A, t) { A.tone(t, { fc: [[0, 55], [.8, 22]], a: .002, d: .9, v: 1 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1400], [.8, 120]], a: .004, d: .8, v: 1.2 }); A.wobble(r.g2, t, .8, .08, .1); A.crk(t, .6, [160, 10], .35, 1600, 'bandpass', 1); } },
      sfx_096_fire: { rv: .6, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.25, 2600]], a: .02, d: .3, v: .7 }); A.crinkle(t, .3, .25, 2200, 1.5, .006, .015); } },
      sfx_096_ice: { rv: .7, f(A, t) { A.metal(t, 2349, [1, 1.5, 2.3, 3.1], [.3, .2, .15, .1], [.6, .4, .3, .2], .07); A.crk(t, .2, 500, .3, 5200); } },
      sfx_096_bolt: { rv: .6, f(A, t) { const z = A.tone(t, { w: 'sawtooth', f: 160, a: .002, d: .25, v: .2, filt: ['bandpass', 2400, 1] }); A.lfo(t, .25, 53, 120, z.osc.frequency, 'square'); A.crk(t, .3, 220, .4, 4000); A.tone(t + .03, { fc: [[0, 110], [.3, 40]], d: .3, v: .5 }); } },
      sfx_096_earth: { rv: .6, f(A, t) { A.tone(t, { fc: [[0, 80], [.4, 32]], a: .002, d: .4, v: .7 }); A.crk(t, .4, [180, 20], .4, 1200, 'bandpass', 1); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .35, v: .6 }); } },
      sfx_096_dragon: { rv: .9, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 90], [.5, 140], [1.4, 70]], a: .2, d: .6, v: .14, filt: ['lowpass', 900, 3], vib: [23, 18] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 500], [.6, 1400], [1.4, 600]], a: .25, d: .6, v: .35, am: [27, .6] }); } },
      sfx_096_meteor: { rv: .6, f(A, t) { for (let i = 0; i < 4; i++) A.tone(t + i * .1, { fc: [[0, 2600 - i * 300], [.55, 300]], a: .05, d: .1, v: .05 }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 4000], [.65, 500]], a: .4, d: .1, v: .35 }); } },
      sfx_096_conv: { rv: .85, duck: [.45, 1.4], f(A, t) { A.tone(t, { fc: [[0, 70], [1, 26]], a: .002, d: 1, v: 1 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2600], [.9, 150]], a: .003, d: .9, v: 1.2 }); A.wobble(r.g2, t, .9, .08, .1); A.nz(t, { type: 'highpass', f: 1400, d: .08, v: .7 }); } },
      sfx_096_rise: { rv: .9, f(A, t) { A.choir(t, [48, 55, 60, 64, 67], .9, .3, .5, .12); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 200], [1.2, 3200]], a: 1.1, d: .1, v: .4 }); A.tone(t, { fc: [[0, 110], [1.2, 440]], a: 1, d: .2, v: .08, vib: [6, 12] }); } },
      sfx_096_impact: { rv: 1, duck: [.6, 3], f(A, t) { A.nz(t, { type: 'highpass', f: 1200, d: .1, v: 1 }); A.tone(t, { fc: [[0, 65], [1.8, 18]], a: .002, d: 1.9, v: 1.2 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 3600], [1.6, 110]], a: .003, d: 1.7, v: 1.5 }); A.wobble(r.g2, t, 1.6, .08, .12); A.metal(t + .02, 196, [1, 2.76, 5.4, 8.9], [.5, .35, .2, .1], [2.8, 2, 1.3, .8], .14); A.crk(t, 1.2, [140, 6], .4, 2200, 'bandpass', 1); A.choir(t + .05, [36, 43, 48, 52, 55], .02, .4, 1.6, .12); } },
      sfx_096_tail: { rv: 1, f(A, t) { A.choir(t, [48, 55, 60, 67, 72], .3, .6, 2.2, .1); for (let i = 0; i < 10; i++) A.tone(t + i * .12, { f: [1568, 2093, 1760, 2637, 1976, 2349, 1568, 3136, 2093, 2637][i], a: .003, d: .6, v: .025 }); } },
    },
  },
};
export { skyAt, skySize, lockOn, laneLen };
