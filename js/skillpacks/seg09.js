// Skill rework (v31), segment 9 pack (levels 206-230, ultimate IX Ragnarok Engine): the authored look, sound and icon of
// skill_049-054, the side skill skill_081 and the ultimate skill_093. Mechanics come from the data (js/skilldata/seg09.js)
// through runStd (skillstd.js); Atlas Brace's first-blow bonus and poise and Fated Reprisal's parry hook her damage()
// through SK3.guards (seg07.js), only while the cast lasts. Drawing helpers: SK3 (seg07.js).
import * as THREE from '../three.module.min.js';
import { runStd } from '../skillstd.js';
import { voxel, setOpacity } from '../skillkit.js';
import { SK3 } from './seg07.js';

const { behind, play, V3, at, off, flatD, ease, clamp01, sym, tex, spark, flat, sprite, bill, lay, yawTo, column, buffOn, guards, PI, TAU, L } = SK3;

// ------------------------------------------------------------------------------------------------ textures and masks
// Cyclone of Spears: a spectral spear laid flat (point +x), a curved wind streak
const SPEAR = ['.........WW....', 'GBBBBBBGWLLWW..', 'GDDDDDDGLLLLLLW', 'GBBBBBBGWLLWW..', '.........WW....'];
const SPEAR_PAL = { B: '#b07838', D: '#5a3410', G: '#ffcf5a', W: '#ffffff', L: '#a8c8f0' };
const tStreak = () => tex('sk3_cs_streak', 64, (d) => { d.ring(32, 32, 28, '#e8c890', -PI * .1, PI * .55, 3); d.ring(32, 32, 24, '#fff2d8', 0, PI * .45, 1); d.ring(32, 32, 20, '#c8a060', PI * .1, PI * .4, 1); });
const tSpiral = () => tex('sk3_cs_spiral', 96, (d) => { for (let k = 0; k < 3; k++) for (let i = 0; i < 120; i++) { const q = i / 120, a = q * PI * 1.6 + k * TAU / 3, r = 10 + q * 36; d.p(48 + Math.cos(a) * r, 48 + Math.sin(a) * r, q > .7 ? '#fff2d8' : '#c8a060'); if (q > .4) d.p(48 + Math.cos(a) * (r + 1), 48 + Math.sin(a) * (r + 1), '#e8c890'); } });
// Dragon Spear Dive: a dragon head seen from the front (diving), a coil segment, the scale crater, a flame wisp, the spear upright
const DHEADF = sym(['H.....', 'HH..SS', '.HSSLL', '.SLLLL', 'SLEELL', 'SLLLLL', 'SMMMMM', '.SMWMW', '..SMMM', '...SSS']);
const DHEADF_PAL = { H: '#ffcf5a', S: '#5a1010', L: '#ff6a4a', E: '#ffe06a', M: '#c8281e', W: '#ffffff' };
const DCOIL = ['.SSS.', 'SLLLS', 'SLMMS', 'SMMMS', '.SSS.'];
const DCOIL_PAL = { S: '#5a1010', L: '#ff8a5a', M: '#e0402a' };
const tScaleCrater = () => tex('sk3_sd_crater', 96, (d) => {
  d.disk(48, 48, 44, '#2a0a08');
  for (const [r, n, col, hi] of [[40, 20, '#c8281e', '#ff8a5a'], [31, 15, '#e0402a', '#ffb08a'], [22, 10, '#ff6a4a', '#ffd0a0'], [13, 6, '#ffb030', '#fff0a0']]) {
    for (let i = 0; i < n; i++) { const a = i / n * TAU + r * .1, x = 48 + Math.cos(a) * r, y = 48 + Math.sin(a) * r; d.disk(x, y, r * .2 + 1.5, '#2a0a08'); d.disk(x, y, r * .2, col); d.disk(x + Math.cos(a) * r * .07, y + Math.sin(a) * r * .07, r * .08, hi); }
  }
  d.disk(48, 48, 6, '#1a0404'); d.disk(48, 48, 3, '#ffe06a');
});
const tWispFl = () => tex('sk3_sd_wisp', 16, (d) => { d.poly([[8, 0], [12, 6], [11, 12], [8, 15], [5, 12], [4, 6]], '#ff6a4a'); d.poly([[8, 4], [10, 9], [8, 13], [6, 9]], '#ffcf5a'); });
const SPEARV = ['.W.', 'WLW', 'LLL', '.L.', '.D.', '.D.', '.D.', '.D.', '.D.', '.D.', '.D.', '.D.', 'GDG', '.D.', '.D.', '.D.'];
const SPEARV_PAL = { W: '#ffffff', L: '#d8e8ff', D: '#a05a28', G: '#ffcf5a' };
// Stasis Sigil: the geometric clock cage on the ground, its shards when it breaks, the cage's top ring
const tStasis = (broken) => tex('sk3_ss_clock' + (broken ? 'b' : ''), 128, (d) => {
  const B = '#e8c070', V = '#9a5ad8', D = '#3a1a5a';
  d.ring(64, 64, 62, D, 0, TAU, 2); d.ring(64, 64, 59, B, 0, TAU, 2); d.ring(64, 64, 50, V); d.ring(64, 64, 36, B);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, L0 = i % 3 ? 52 : 46; d.line(64 + Math.cos(a) * L0, 64 + Math.sin(a) * L0, 64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58, i % 3 ? B : '#fff0c0', i % 3 ? 1 : 3); }
  const hex = [...Array(6)].map((_, i) => [64 + Math.cos(i / 6 * TAU) * 34, 64 + Math.sin(i / 6 * TAU) * 34]);
  for (let i = 0; i < 6; i++) { d.line(hex[i][0], hex[i][1], hex[(i + 2) % 6][0], hex[(i + 2) % 6][1], V); d.line(hex[i][0], hex[i][1], hex[(i + 1) % 6][0], hex[(i + 1) % 6][1], B); }
  d.line(64, 64, 64, 24, '#fff0c0', 3); d.line(64, 64, 88, 74, B, 2); d.disk(64, 64, 5, D); d.disk(64, 64, 3, '#fff0c0');
  if (broken) { let s = 3; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); d.x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) { let a = rnd() * TAU, x = 64, y = 64; for (let k = 0; k < 64; k++) { a += (rnd() - .5) * .5; x += Math.cos(a); y += Math.sin(a); d.disk(x, y, 1.6, '#000'); } } d.x.globalCompositeOperation = 'source-over'; }
});
const tCageTop = () => tex('sk3_ss_top', 64, (d) => { d.ring(32, 32, 30, '#e8c070', 0, TAU, 2); d.ring(32, 32, 27, '#9a5ad8'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; d.disk(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30, 2, '#fff0c0'); } });
// Hellfire Column: the fissure, a fire ring at a pillar's foot, the warning edge
const tFissure = () => tex('sk3_hc_fissure', 64, (d) => {
  let x = 32;
  for (let y = 0; y < 64; y++) { x += (y % 6 === 0 ? (y % 12 ? 3 : -3) : 0); const w = 5 + Math.sin(y / 64 * PI) * 7; d.rect(x - w - 2, y, w * 2 + 4, 1, '#1a0404'); d.rect(x - w, y, w * 2, 1, '#8a1408'); d.rect(x - w * .5, y, w, 1, '#ff4a1a'); d.rect(x - 1, y, 2, 1, '#ffcf5a'); }
  for (const [y, s] of [[14, 1], [30, -1], [46, 1]]) d.line(32, y, 32 + s * 20, y + 6, '#1a0404', 2);
});
const tFireRing = () => tex('sk3_hc_ring', 32, (d) => { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, x = 16 + Math.cos(a) * 11, y = 16 + Math.sin(a) * 11; d.poly([[x - 3, y + 2], [x, y - 5], [x + 3, y + 2]], i % 2 ? '#ff4a1a' : '#ffcf5a'); } d.ring(16, 16, 10, '#8a1408', 0, TAU, 2); });
const tEdge = (col, key) => tex('sk3_edge' + key, 96, (d) => { d.ring(48, 48, 46, shade(col, .5), 0, TAU, 2); d.ring(48, 48, 44, col); for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; if (i % 2) d.line(48 + Math.cos(a) * 40, 48 + Math.sin(a) * 40, 48 + Math.cos(a) * 44, 48 + Math.sin(a) * 44, col); } });
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`; };
// Atlas Brace: a meridian ring (stood up round her, turned), the map grid on the ground, the cracked globe
const tMeridian = () => tex('sk3_ab_mer', 64, (d) => { d.ring(32, 32, 29, '#5e4a34', 0, TAU, 3); d.ring(32, 32, 29, '#bca07a'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; d.rect(32 + Math.cos(a) * 29 - 1, 32 + Math.sin(a) * 29 - 1, 3, 3, i % 3 ? '#8a7456' : '#ffcf5a'); } });
const tMap = () => tex('sk3_ab_map', 96, (d) => {
  d.disk(48, 48, 44, '#3a2c1c'); d.ring(48, 48, 44, '#bca07a', 0, TAU, 2);
  for (const r of [14, 28, 40]) d.ring(48, 48, r, '#8a7456'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; d.line(48, 48, 48 + Math.cos(a) * 44, 48 + Math.sin(a) * 44, '#8a7456'); }
  for (const [x, y, r] of [[34, 36, 8], [60, 30, 6], [58, 60, 9], [32, 62, 5], [44, 50, 4]]) { d.disk(x, y, r, '#a08860'); d.disk(x - 1, y - 1, r * .5, '#c8b088'); }
});
const tGlobe = () => tex('sk3_ab_globe', 32, (d) => {
  d.disk(16, 16, 14, '#5e4a34'); d.disk(16, 16, 12.5, '#8a7456'); for (const [x, y, r] of [[11, 11, 4], [20, 14, 3], [17, 22, 4]]) d.disk(x, y, r, '#bca07a');
  d.ring(16, 16, 12.5, '#3a2c1c'); d.line(4, 16, 28, 16, '#3a2c1c'); d.line(16, 4, 16, 28, '#3a2c1c');
  d.line(9, 5, 14, 13, '#1a1008', 2); d.line(14, 13, 12, 20, '#1a1008'); d.line(14, 13, 22, 17, '#1a1008'); d.line(10, 6, 14, 13, '#ffcf5a');
});
// Starforged Barrage: a little constellation, a star-metal bolt (point +x), a starburst with n points
const tConst = (k) => tex('sk3_sf_const' + k, 24, (d) => {
  let s = k * 31 + 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), pts = [...Array(3 + (k % 2))].map(() => [3 + rnd() * 18, 3 + rnd() * 18]);
  for (let i = 0; i < pts.length - 1; i++) d.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#8aa0d8');
  for (const [x, y] of pts) { d.disk(x, y, 1.6, '#fff2c0'); d.p(x, y, '#ffffff'); }
});
const SBOLT = ['...Y...', 'WWWYY..', 'SSSWYYY', 'WWWYY..', '...Y...'];
const SBOLT_PAL = { W: '#d8e8ff', S: '#8aa0d8', Y: '#fff2c0' };
const tBurstN = (n) => tex('sk3_sf_burst' + n, 32, (d) => {
  const pts = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU - PI / 2, r = i % 2 ? 5 : 14; pts.push([16 + Math.cos(a) * r, 16 + Math.sin(a) * r]); }
  d.poly(pts, '#fff2c0'); const inner = pts.map(([x, y]) => [16 + (x - 16) * .55, 16 + (y - 16) * .55]); d.poly(inner, '#ffffff'); d.disk(16, 16, 2, '#8aa0d8');
});
// Fated Reprisal: the ring of golden threads, the six-point star they snap into
const tThreads = () => tex('sk3_fr_threads', 96, (d) => {
  for (let k = 0; k < 3; k++) for (let i = 0; i < 260; i++) { const a = i / 260 * TAU, r = 40 + Math.sin(a * (7 + k * 2) + k) * 4 - k * 2; d.p(48 + Math.cos(a) * r, 48 + Math.sin(a) * r, k === 1 ? '#fff2c0' : '#ffcf5a'); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; d.disk(48 + Math.cos(a) * 40, 48 + Math.sin(a) * 40, 2.5, '#fff6d8'); }
});
const tHexStar = () => tex('sk3_fr_star', 96, (d) => {
  const tri = (a0) => [...Array(3)].map((_, i) => [48 + Math.cos(a0 + i * TAU / 3) * 44, 48 + Math.sin(a0 + i * TAU / 3) * 44]);
  for (const T of [tri(-PI / 2), tri(PI / 2)]) for (let i = 0; i < 3; i++) { d.line(T[i][0], T[i][1], T[(i + 1) % 3][0], T[(i + 1) % 3][1], '#ffcf5a', 3); d.line(T[i][0], T[i][1], T[(i + 1) % 3][0], T[(i + 1) % 3][1], '#fff6d8'); }
  for (let i = 0; i < 6; i++) { const a = -PI / 2 + i / 6 * TAU; d.line(48, 48, 48 + Math.cos(a) * 44, 48 + Math.sin(a) * 44, '#ffe9a0'); d.disk(48 + Math.cos(a) * 44, 48 + Math.sin(a) * 44, 3, '#ffffff'); }
  d.disk(48, 48, 5, '#ffffff');
});
// Ragnarok Engine: three meteors (a jagged rock, a ringed molten sphere, a long spike), a crater, the volcanic sigil, a crack
const MET1 = ['...DDDD...', '..DRRRDD..', '.DROORRDD.', 'DRRODRRRD.', 'DRRRRDORRD', '.DRORRRRD.', 'DDRRRORDD.', '.DRRRRDD..', '..DDDD....'];
const MET2 = ['..YYYYY..', '.YOOOOOY.', 'YYYYYYYYY', 'DRRRORRRD', 'DRORRRORD', 'YYYYYYYYY', '.YOOOOOY.', '..DRRRD..'];
const MET3 = ['.....D', '....DR', '...DRO', '..DRRD', '.DROD.', 'DRRD..', 'DRD...', 'DD....', 'D.....'];
const MET_PAL = { D: '#2a1008', R: '#7a2a10', O: '#ff8a1a', Y: '#ffcf5a' };
const tMagCrater = () => tex('sk3_rg_crater', 64, (d) => {
  d.disk(32, 32, 28, '#1a0806'); d.disk(32, 32, 20, '#3a0e06'); d.disk(32, 32, 12, '#ff4a1a'); d.disk(32, 32, 7, '#ffcf5a');
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; d.line(32 + Math.cos(a) * 12, 32 + Math.sin(a) * 12, 32 + Math.cos(a + .2) * 30, 32 + Math.sin(a + .2) * 30, i % 2 ? '#ff6a1a' : '#ffb030', 2); }
});
const tVolcSigil = () => tex('sk3_rg_sigil', 128, (d) => {
  d.ring(64, 64, 62, '#1a0806', 0, TAU, 3); d.ring(64, 64, 59, '#ff6a1a', 0, TAU, 2); d.ring(64, 64, 50, '#ffb030'); d.ring(64, 64, 30, '#ff4a1a', 0, TAU, 2);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; d.poly([[64 + Math.cos(a - .05) * 51, 64 + Math.sin(a - .05) * 51], [64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58], [64 + Math.cos(a + .05) * 51, 64 + Math.sin(a + .05) * 51]], i % 2 ? '#ffcf5a' : '#ff6a1a'); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU - PI / 2; let x = 64 + Math.cos(a) * 30, y = 64 + Math.sin(a) * 30; for (let k = 0; k < 20; k++) { const nx = x + Math.cos(a) * 1 + Math.cos(a + PI / 2) * Math.sin(k * .8) * 1.4, ny = y + Math.sin(a) * 1 + Math.sin(a + PI / 2) * Math.sin(k * .8) * 1.4; d.line(x, y, nx, ny, '#ffcf5a', 2); x = nx; y = ny; } }
  // a dragon's eye at the heart
  d.disk(64, 64, 16, '#2a0806'); d.poly([[48, 64], [64, 54], [80, 64], [64, 74]], '#ffb030'); d.poly([[61, 56], [67, 56], [66, 72], [62, 72]], '#1a0404');
});
const tLavaLine = () => tex('sk3_rg_line', 32, (d) => { let x = 16; for (let y = 0; y < 32; y++) { x += (y % 4 === 0 ? (y % 8 ? 2 : -2) : 0); d.rect(x - 3, y, 6, 1, '#1a0806'); d.rect(x - 1, y, 3, 1, '#ff6a1a'); d.p(x, y, '#ffcf5a'); } });
const RSCALE = ['.DDDD..', 'DOOORD.', 'DOYYORD', 'DOOORD.', '.DDDD..'];
const RSCALE_PAL = { D: '#2a0806', O: '#ff6a1a', Y: '#ffcf5a', R: '#c8281e' };
const RDHEAD = ['....HH.......', '..SSSHHH.....', '.SLLLSSSSS...', 'SLLELLLLLSST.', 'SLLLLLLLLLLTT', 'SMMMMMMMMMTT.', '.SMMMSSSSS...', '..SSSWW......', '....W.W......'];
const RDSEG = ['...HH...', '.SSHSS..', 'SLLLLMSS', 'SMMMMMS.', '.SSSSS..'];
const RD_PAL = { S: '#3a0806', L: '#ffb030', M: '#ff4a1a', E: '#ffffff', H: '#ffe06a', T: '#fff0a0', W: '#ffffff' };

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Cyclone of Spears: three spectral spears circle her at three heights and radii; five bronze pulses ring out, one per
  //      blow, wind streaks race round between them over a faint spiral
  skill_049: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, H = e.hits[0], END = H.at + (H.n - 1) * H.every + .25;
      play('sfx_049_spin', 1);
      flat(c, tSpiral(), p.pos, { r: R, life: END, grow: .15, g0: .3, fade: .25, op: .55, spin: -9, follow: () => p.pos });
      [[R * .58, .55, 0], [R * .78, 1.05, TAU / 3], [R * .95, 1.5, TAU * 2 / 3]].forEach(([r, y, a0], j) => lay(c, SPEAR, SPEAR_PAL, p.pos, { px: .13, depth: 1, outline: '#3a2408', opacity: .9 }, END, (en, k, dt, grp) => {
        const a = a0 - en.t * 11 * (1 + j * .08), P = { x: p.pos.x + Math.sin(a) * r, y: p.pos.y + y + (p.lift || 0), z: p.pos.z + Math.cos(a) * r };
        grp.position.set(P.x, P.y, P.z); yawTo(grp, a - PI / 2); grp.scale.setScalar(Math.min(1, en.t / .12)); setOpacity(grp, .9 * (k > .85 ? (1 - k) / .15 : 1));
        if (Math.random() < .3) spark(c, P, 1, { colors: ['#fff2d8', '#e8c890'], speed: .2, gravity: 0, life: .2, size: .07 });
      }));
      for (let w = 0; w < 2; w++) flat(c, tStreak(), p.pos, { r: R * .85, life: END, op: .75, fade: .3, lift: .1, follow: () => p.pos, upd: (en, k, dt, m) => { m.rotation.z += dt * 9; m.material.opacity = .45 + .35 * Math.abs(Math.sin(en.t * 13 + w)); } });
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          c.kit.shock(p.pos, { color: i === 4 ? '#ffffff' : '#e8c890', r0: R * .4, r1: R, life: .22, opacity: .9 });
          for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#fff2d8', r: 1, life: .12 });
          play('sfx_049_pulse', .75 + i * .06); if (i === 4) c.g.shake?.(.15);
        },
      });
    },
    icon(d) {
      d.ring(12, 12, 10, '#c8a060', 0, TAU); d.ring(12, 12, 7, '#e8c890', PI * .2, PI * 1.4);
      for (let j = 0; j < 3; j++) { const a = j / 3 * TAU - .4, x = 12 + Math.cos(a) * 8, y = 12 + Math.sin(a) * 8, b = a + PI / 2; d.line(x - Math.cos(b) * 5, y - Math.sin(b) * 5, x + Math.cos(b) * 4, y + Math.sin(b) * 4, '#a07838', 2); d.poly([[x + Math.cos(b) * 4 - Math.cos(a) * 1.5, y + Math.sin(b) * 4 - Math.sin(a) * 1.5], [x + Math.cos(b) * 8, y + Math.sin(b) * 8], [x + Math.cos(b) * 4 + Math.cos(a) * 1.5, y + Math.sin(b) * 4 + Math.sin(a) * 1.5]], '#ffffff'); }
      d.disk(12, 12, 2, '#fff2d8');
    },
    sfx: {
      sfx_049_spin: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, f: 900, a: .05, h: 1, d: .3, v: .3, am: [9, .7] }); } },
      sfx_049_pulse: { rv: .25, gap: .05, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 700], [.1, 2400]], d: .1, v: .45 }); A.metal(t + .01, 988, [1, 2.4, 3.9], [.35, .2, .1], [.25, .15, .1], .07); } },
    },
  },

  // ---- Dragon Spear Dive: a scarlet dragon coils up round her as she leaps, its head turns and dives first; she lands in a
  //      crater of dragon scales, flame wisps race outward and her spear stands in the ground for a beat
  skill_050: {
    run(c) {
      const p = c.p, e = c.e, LAND = e.hits[0].at, P = c.aimPoint(e.move);
      play('sfx_050_roar', 1);
      c.kit.telegraph(P, { r: e.radius, life: LAND, color: '#ff6a4a' });
      runStd(c, {
        dashStart(c) {
          for (let j = 0; j < 9; j++) bill(c, DCOIL, DCOIL_PAL, p.pos, { px: .12 - j * .006, depth: 2, outline: '#1a0404', opacity: .85 }, LAND - .1, (en, k, dt, grp) => {
            const t = en.t, a = t * 9 - j * .55, r = .75 + Math.sin(t * 3) * .1, up = Math.min(1, t / .35); grp.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + (p.lift || 0) + .3 + j * .2 * up, p.pos.z + Math.cos(a) * r); setOpacity(grp, .85 * (k > .8 ? (1 - k) / .2 : 1));
          });
          bill(c, DHEADF, DHEADF_PAL, p.pos, { px: .1, depth: 2, outline: '#1a0404' }, LAND - .05, (en, k, dt, grp) => {
            const t = en.t, T = LAND - .1, dive = clamp01((t - T * .55) / (T * .45)), a = t * 9 + .6;
            const P0 = { x: p.pos.x + Math.sin(a) * .8 * (1 - dive), y: p.pos.y + (p.lift || 0) + 2 - dive * 1.2, z: p.pos.z + Math.cos(a) * .8 * (1 - dive) };
            grp.position.set(P0.x, P0.y, P0.z); grp.scale.setScalar(1 + dive * .5);
            if (dive > 0 && Math.random() < .6) spark(c, P0, 1, { colors: ['#ffcf5a', '#ff6a4a'], speed: .6, gravity: -2, life: .3, size: .1 });
          });
          c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + (p.lift || 0) + .8, z: p.pos.z }), { color: '#ff6a4a', size: .14, life: .35, dur: LAND - .1, every: .025, jitter: .2 });
        },
        land(c, pos) {
          const g = c.g;
          flat(c, tScaleCrater(), pos, { r: e.radius, life: 2.2, grow: .06, g0: .25, fade: .35, rot: p.facing + PI });
          c.kit.shock(pos, { color: '#ff8a5a', r0: .4, r1: e.radius + .5, life: .35 });
          c.kit.wall(pos, { color: '#ff6a4a', r0: .5, r1: e.radius, h: .8, layers: 3, life: .4 });
          c.kit.flash({ x: pos.x, y: pos.y + 1, z: pos.z }, { color: '#ffcf5a', r: 2.4, life: .2 });
          for (let j = 0; j < 8; j++) { const a = j / 8 * TAU; sprite(c, tWispFl(), { x: pos.x, y: pos.y + .4, z: pos.z }, { size: .7, life: .5, fade: .5, upd: (en, k, dt, s) => { const r = .6 + ease(k) * (e.radius + .4); s.position.set(pos.x + Math.sin(a) * r, pos.y + .4 + k * .5, pos.z + Math.cos(a) * r); } }); }
          bill(c, SPEARV, SPEARV_PAL, { x: pos.x + Math.sin(p.facing) * .6, y: pos.y + 1, z: pos.z + Math.cos(p.facing) * .6 }, { px: .12, depth: 1, outline: '#2a0a04', rot: .12 }, .6, (en, k, dt, grp) => setOpacity(grp, k > .6 ? (1 - k) / .4 : 1));
          c.kit.debris(pos, { n: 6, colors: ['#e0402a', '#ffcf5a', '#5a1010'], size: .14, speed: 3.5, up: 4, life: .7 });
          play('sfx_050_land', 1.2); g.shake?.(.35); g.hitstop?.(.06);
        },
      });
    },
    icon(d) {
      d.ring(12, 22, 9, '#ff6a4a', PI, TAU, 2); d.line(15, 2, 11, 18, '#a05a28', 2); d.poly([[10, 16], [12, 22], [14, 16]], '#ffffff');
      d.poly([[13, 3], [20, 5], [18, 9], [13, 9]], '#e0402a'); d.p(17, 6, '#ffe06a'); d.poly([[14, 3], [15, 0], [16, 4]], '#ffcf5a');
      for (const x of [3, 21]) d.poly([[x - 1, 20], [x, 17], [x + 1, 20]], '#ffcf5a');
    },
    sfx: {
      sfx_050_roar: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 180], [.25, 260], [.6, 120]], a: .05, d: .5, v: .12, filt: ['lowpass', 900, 4], vib: [28, 70, 0] }); A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 500], [.5, 1600]], a: .1, d: .3, v: .3 }); } },
      sfx_050_land: { rv: .5, duck: [.25, .8], f(A, t) { A.tone(t, { fc: [[0, 120], [.4, 40]], a: .002, d: .4, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2500], [.4, 200]], d: .4, v: 1 }); A.nz(t + .05, { buf: 'pink', type: 'lowpass', fc: [[0, 4000], [.5, 600]], a: .03, d: .45, v: .5 }); A.crk(t, .4, [120, 10], .3, 2000, 'bandpass', 1); } },
    },
  },

  // ---- Stasis Sigil: a geometric bronze-and-violet clock unfolds on the ground, its hands slowing to a stop; a cage of light
  //      bars rises round its rim; struck foes leave short violet echoes of themselves while slowed; at its end it shatters
  skill_051: {
    run(c) {
      const e = c.e, HIT = e.hits[0].at, R = e.radius, P = c.aimPoint(e.range), SLOW = e.cc[0].dur;
      play('sfx_051_tick', 1);
      flat(c, tStasis(false), P, { r: R, life: HIT + SLOW, grow: HIT / (HIT + SLOW), g0: .05, fade: .02, op: .9, upd: (en, k, dt, m) => { if (en.t < HIT) m.rotation.z += dt * 6 * (1 - en.t / HIT); } });
      runStd(c, {
        tail: SLOW + .6,
        impact(c, h, ctr, foes) {
          const g = c.g;
          c.kit.flash({ x: P.x, y: P.y + 1, z: P.z }, { color: '#e8c070', r: 2.4, life: .2 });
          c.kit.shock(P, { color: '#9a5ad8', r0: .4, r1: R, life: .35 });
          for (let j = 0; j < 12; j++) { const a = j / 12 * TAU; column(c, off(P, a, R - .1), { color: j % 2 ? '#9a5ad8' : '#e8c070', w: .12, h: 2.2, life: SLOW, rise: .06, op: .75 }); }
          flat(c, tCageTop(), P, { r: R, life: SLOW, y: P.y + 2.2, lift: 0, op: .7, fade: .15, grow: .05, g0: .8, spin: .3 });
          play('sfx_051_bell', 1.1); g.shake?.(.12);
          // the slowed leave violet echoes of themselves
          for (const f of foes) { let n = 0; c.kit.add(null, SLOW, () => { if (f.dead) return false; if ((n += 1) % 7 === 0 && f.rig) c.kit.afterimage(f.rig, { color: '#b080ff', op: .4, life: .45 }); }); }
          c.at(c.t + SLOW, null, () => { // the sigil breaks
            flat(c, tStasis(true), P, { r: R, life: .6, fade: .7, upd: (en, k, dt, m) => { const s = R * 2 * (1 + k * .12); m.scale.set(s, s, 1); } });
            c.kit.debris(P, { n: 10, colors: ['#e8c070', '#9a5ad8', '#3a1a5a'], size: .16, speed: 3.5, up: 3, life: .7, r0: R * .6 });
            play('sfx_051_shatter', 1);
          });
        },
      });
    },
    icon(d) {
      d.ring(12, 13, 9, '#e8c070'); d.ring(12, 13, 7, '#9a5ad8'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; d.line(12 + Math.cos(a) * 7, 13 + Math.sin(a) * 7, 12 + Math.cos(a + TAU / 3) * 7, 13 + Math.sin(a + TAU / 3) * 7, '#6a3aa0'); }
      d.line(12, 13, 12, 7, '#fff0c0'); d.line(12, 13, 16, 15, '#e8c070');
      for (const x of [2, 7, 17, 22]) d.line(x, 2, x, 23, '#9a5ad8'); d.line(2, 2, 22, 2, '#e8c070');
    },
    sfx: {
      sfx_051_tick: { rv: .4, f(A, t) { let x = 0; for (let i = 0; i < 8; i++) { A.tone(t + x, { w: 'square', f: 2000, d: .015, v: .06 }); x += .03 + i * .012; } } },
      sfx_051_bell: { rv: .9, f(A, t) { A.metal(t, 311, [1, 2.76, 5.4, 8.9], [.6, .4, .25, .1], [1.8, 1.4, .9, .5], .12); A.tone(t, { w: 'sine', fc: [[0, 620], [1, 560]], d: 1, v: .05, vib: [3, 30, 0] }); } },
      sfx_051_shatter: { rv: .5, f(A, t) { A.crk(t, .35, [600, 40], .45, 4500); A.metal(t, 1244, [1, 2.4, 3.9], [.3, .2, .1], [.3, .2, .1], .07); } },
    },
  },

  // ---- Hellfire Column: the warning: a dark-red ring and a fissure splitting open across it; then three hellish pillars pulse
  //      up out of the fissure in turn, fire rings at their feet, lava drops and black smoke; the floor warning stays lit
  skill_052: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, H = e.hits[0], P = c.aimPoint(e.range), f = p.facing, END = H.at + (H.n - 1) * H.every + .5;
      play('sfx_052_rumble', 1);
      flat(c, tFissure(), P, { w: 1.8, l: R * 2, life: END, rot: f + PI / 2, fade: .1, upd: (en, k, dt, m) => { const q = ease(clamp01((en.t - .1) / (H.at - .1))); m.scale.x = 1.8 * Math.max(.1, q) * (1 + (en.pulse || 0)); en.pulse = Math.max(0, (en.pulse || 0) - dt * 2); } });
      flat(c, tEdge('#c8201a', 'hc'), P, { r: R, life: END, fade: .08, op: .85, grow: .1, g0: .7 });
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(P, { r: R, life, color: '#c8201a' }); },
        impact(c, h, ctr, foes, i) {
          const j = i % 3, B = off(P, f + PI / 2, (j - 1) * R * .55), gy = c.kit.raw.ground(B.x, B.z, P.y);
          column(c, B, { color: '#8a1408', w: 1.2, h: 2.4, life: .55, rise: .12, op: .7 });
          column(c, B, { color: '#ff4a1a', w: .75, h: 2.9, life: .5, rise: .12, op: .85 });
          column(c, B, { color: '#ffcf5a', w: .32, h: 3.2, life: .45, rise: .12, op: .95 });
          flat(c, tFireRing(), B, { r: 1.5, life: .6, grow: .3, g0: .4, fade: .4, spin: 3 });
          c.kit.shock(B, { color: '#ffcf5a', r0: .3, r1: 1.6, life: .25 });
          spark(c, { x: B.x, y: gy + 1.5, z: B.z }, 6, { colors: ['#ff4a1a', '#ffcf5a', '#ff8a1a'], speed: 2.5, gravity: 9, life: .6, size: .1 });
          spark(c, { x: B.x, y: gy + 3, z: B.z }, 4, { colors: ['#1a0a0a', '#3a2020', '#0a0404'], speed: .8, gravity: -2.5, life: .9, size: .18 });
          c.kit.shock(P, { color: '#ff4a1a', r0: R * .5, r1: R, life: .3, opacity: .7 });
          for (const fo of foes) c.kit.flash({ x: fo.pos.x, y: fo.pos.y + .9, z: fo.pos.z }, { color: '#ff6a1a', r: .9, life: .12 });
          play('sfx_052_pillar', .9);
        },
      });
    },
    icon(d) {
      d.ring(12, 18, 10, '#c8201a', PI, TAU); d.poly([[2, 19], [12, 16], [22, 19], [12, 21]], '#1a0404'); d.line(3, 19, 21, 18, '#ff4a1a');
      for (const [x, h] of [[6, 10], [12, 15], [18, 10]]) { d.rect(x - 1.5, 18 - h, 3, h, '#ff4a1a'); d.rect(x - .5, 18 - h, 1, h, '#ffcf5a'); }
    },
    sfx: {
      sfx_052_rumble: { rv: .5, f(A, t) { const r = A.nz(t, { buf: 'brown', type: 'lowpass', f: 300, a: .3, h: .4, d: .4, v: .7 }); A.wobble(r.g2, t, 1, .07, .06); A.crk(t + .3, .7, [20, 80], .25, 1200, 'bandpass', 1); A.tone(t, { w: 'sawtooth', fc: [[0, 40], [1, 55]], a: .4, d: .4, v: .08, filt: ['lowpass', 300, 2] }); } },
      sfx_052_pillar: { rv: .35, gap: .1, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 500], [.08, 3200], [.45, 600]], a: .02, d: .4, v: .8 }); A.crk(t, .4, [80, 20], .25, 2500); A.tone(t, { fc: [[0, 100], [.3, 50]], d: .3, v: .3 }); } },
    },
  },

  // ---- Atlas Brace: stone meridians wrap round her body like a globe's rings, a map grid spreads under her feet and a cracked
  //      globe hangs behind her; the first blow it takes flashes the globe and her strength rises (once per cast)
  skill_053: {
    run(c) {
      const p = c.p, b = c.e.buff, dur = b.dur, g = c.g, cam = () => c.g.skillFx?.camera;
      play('sfx_053_brace', 1);
      flat(c, tMap(), p.pos, { r: 1.5, life: 1.6, grow: .1, g0: .3, fade: .35, op: .9, follow: () => p.pos });
      let globeFlash = 0;
      const globe = (life) => sprite(c, tGlobe(), p.pos, { size: 1.2, life, fade: .3, upd: (en, k, dt, s) => { const P = behind(cam(), p.pos, .7, 2.3 + (p.lift || 0)); s.position.set(P.x, P.y, P.z); s.scale.setScalar(1.2 * Math.min(1, en.t / .15) * (1 + globeFlash)); globeFlash = Math.max(0, globeFlash - dt * 2); } });
      globe(1.6);
      // three meridians stood up round her, turning; the equator stays (faint) while the brace holds
      const mer = (i, life, op) => {
        const m = new THREE.Mesh(SK3.PLANE, new THREE.MeshBasicMaterial({ map: tMeridian(), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, opacity: op })); m.material.userData.own = true; m.renderOrder = 6;
        return c.kit.add(m, life, (en, k, dt) => {
          if (!buffOn(c) && en.t > .3) return false;
          m.position.set(p.pos.x, p.pos.y + 1 + (p.lift || 0), p.pos.z); m.rotation.set(i === 3 ? -PI / 2 : 0, i * PI / 3 + en.t * 1.6, 0);
          const s = (i === 3 ? 2.1 : 1.9) * Math.min(1, en.t / .2); m.scale.set(s, s * (i === 3 ? 1 : 1.15), 1); m.material.opacity = op * (k > .85 ? (1 - k) / .15 : 1) * (1 + globeFlash);
        });
      };
      for (let i = 0; i < 3; i++) mer(i, 1.5, .85);
      runStd(c, {
        buffAt: .12, tail: dur + .15,
        buff(c) {
          if (!buffOn(c)) return;
          mer(3, dur, .6);
          // the first blow absorbed: +10% damage for a short time, once; every blow: 20% less stagger (shove and flinch)
          let fired = false;
          guards(g).push({ id: 'brace:' + c.serial, until: g.time + dur, dead: () => !buffOn(c),
            after(res) {
              if (res !== true && res !== 'blocked') return;
              const pl = c.p; pl.knock?.multiplyScalar?.(1 - b.poise); if (pl.hitT > 0) pl.hitT *= 1 - b.poise; if (pl.hitDur) pl.hitDur *= 1 - b.poise;
              if (fired) return; fired = true; globeFlash = .6; globe(.9);
              c.core.buff(c, { power: b.onHit.power, dur: b.onHit.dur, group: 'atlas', rank: 1 }, L('אחיזת אטלס', 'Atlas Brace'));
              c.kit.flash({ x: pl.pos.x, y: pl.pos.y + 1.2, z: pl.pos.z }, { color: '#ffcf5a', r: 1.6, life: .2 });
              play('sfx_053_absorb', 1);
            },
          });
        },
      });
    },
    icon(d) {
      // (Roy 30.10, no look-alikes: Atlas bracing under the sky-globe, not a stone disc like Titan Knuckle's)
      d.disk(12, 7, 6.5, '#8a7456'); d.disk(10, 5, 2, '#bca07a'); d.ring(12, 7, 6.5, '#3a2c1c'); d.line(6, 7, 18, 7, '#ffcf5a'); d.ring(12, 7, 3, '#ffcf5a', -PI / 2, PI / 2);
      d.line(10, 17, 6, 12, '#d8b890', 2); d.line(14, 17, 18, 12, '#d8b890', 2); d.disk(12, 15.5, 1.8, '#d8b890'); d.rect(10, 17, 4, 4, '#5e4a34');
      d.line(10, 21, 6, 23, '#5e4a34', 2); d.line(14, 21, 18, 23, '#5e4a34', 2);
    },
    sfx: {
      sfx_053_brace: { rv: .5, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.4, 900]], a: .05, d: .35, v: .7 }); A.crk(t, .4, [60, 20], .3, 900, 'bandpass', 1); A.tone(t + .2, { fc: [[0, 90], [.3, 60]], d: .3, v: .4 }); A.metal(t + .25, 233, [1, 2.76], [.4, .2], [.6, .4], .08); } },
      sfx_053_absorb: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 140], [.2, 70]], d: .2, v: .5 }); A.metal(t, 466, [1, 2.4, 3.9], [.4, .25, .1], [.5, .3, .2], .09); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .2, v: .5 }); } },
    },
  },

  // ---- Starforged Barrage: seven tiny constellations light up in an arc over her; star-metal bolts leave one by one on
  //      staggered lanes with comet tails; each impact is a starburst of its own geometry (three to nine points)
  skill_054: {
    run(c) {
      const p = c.p, H = c.e.hits[0], N = H.n;
      play('sfx_054_twinkle', 1);
      for (let i = 0; i < N; i++) {
        const a = p.facing + (i - (N - 1) / 2) * .32;
        c.at(i * .035, null, () => sprite(c, tConst(i), at(p, a, 1.1, 2.1 + Math.abs(i - 3) * -.08), { size: .8, life: H.at + i * H.every + .05, fade: .2, add: true, upd: (en, k, dt, s) => { const P = at(p, a, 1.1, 2.1 - Math.abs(i - 3) * .08 + (p.lift || 0)); s.position.set(P.x, P.y, P.z); s.material.opacity = (Math.random() < .1 ? .5 : 1) * Math.min(1, en.t / .08); } }));
      }
      runStd(c, {
        launch(c, from, dir, i) {
          const inner = voxel(SBOLT, SBOLT_PAL, { px: .07, depth: 2, outline: '#141838' }), grp = new THREE.Group(); inner.rotation.y = -PI / 2; grp.add(inner); grp.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(grp, 1.2, (en, k, dt) => { inner.rotation.x += dt * 16; });
          c.kit.trail(() => (ent.dead ? null : grp.position), { color: '#d8e8ff', size: .09, life: .22, dur: .8, every: .016, rise: .2 });
          c.kit.flash(from, { color: '#fff2c0', r: .6, life: .1 });
          play('sfx_054_zip', .55 + i * .03);
          return ent;
        },
        contact(c, P, foe, wall, i) {
          const Y = foe ? foe.pos.y + 1 : P.y;
          flat(c, tBurstN(3 + (i % 7)), { x: P.x, y: P.y, z: P.z }, { r: .9, life: .4, grow: .3, g0: .3, fade: .5, rot: i, add: true });
          sprite(c, tBurstN(3 + (i % 7)), { x: P.x, y: Y, z: P.z }, { size: 1.1, life: .2, fade: .6, rot: i * .4 });
          if (foe) play('sfx_054_ping', .6);
        },
      });
    },
    icon(d) {
      for (let i = 0; i < 7; i++) { const a = -PI * .85 + i / 6 * PI * .7, x = 12 + Math.cos(a) * 10, y = 22 + Math.sin(a) * 18; d.line(x, y, x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5, '#d8e8ff'); d.p(x + Math.cos(a) * 3, y + Math.sin(a) * 3, '#fff2c0'); }
      d.line(4, 20, 8, 14, '#8aa0d8'); d.line(8, 14, 13, 16, '#8aa0d8'); d.line(13, 16, 19, 11, '#8aa0d8');
      for (const [x, y] of [[4, 20], [8, 14], [13, 16], [19, 11]]) d.disk(x, y, 1.3, '#ffffff');
    },
    sfx: {
      sfx_054_twinkle: { rv: .7, f(A, t) { [84, 88, 91, 93, 96, 98, 100].forEach((m, i) => A.metal(t + i * .035, 440 * 2 ** ((m - 69) / 12), [1, 2.4], [.3, .12], [.3, .2], .035)); } },
      sfx_054_zip: { rv: .2, gap: .03, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 1800], [.1, 900]], d: .1, v: .05 }); A.nz(t, { type: 'highpass', f: 5000, d: .06, v: .15 }); } },
      sfx_054_ping: { rv: .3, gap: .04, f(A, t) { A.metal(t, 1661, [1, 2.7, 4.1], [.35, .2, .1], [.2, .15, .1], .06); } },
    },
  },

  // ---- Fated Reprisal: a ring of golden fate threads closes round her; a blow caught in it (0.55 s) is swallowed and the
  //      threads snap outward into a six-point star that strikes all round; nothing caught: the threads loosen and fade,
  //      leaving a short 8% guard
  skill_081: {
    run(c) {
      const p = c.p, e = c.e, g = c.g, W = e.parry;
      play('sfx_081_tense', 1);
      let caught = false;
      const ring = flat(c, tThreads(), p.pos, { r: 2.6, life: W + .45, op: .95, fade: .3, follow: () => p.pos, upd: (en, k, dt, m) => {
        const t = en.t; let r;
        if (t < W) r = 2.6 - 1.6 * ease(t / W); else r = caught ? 1 : 1 + (t - W) * 2.5;
        m.scale.set(r * 2, r * 2, 1); m.rotation.z += dt * (caught ? 6 : 2); if (t >= W && caught) return false;
        m.material.opacity = (t < W ? .95 : Math.max(0, .7 - (t - W) * 1.8)) * (caught && t < W ? 1 : 1);
      } });
      // the loom under her for the whole window: a faint hexagram that brightens as the threads close
      flat(c, tHexStar(), p.pos, { r: 1.7, life: W + .1, op: .5, grow: .5, g0: .6, fade: .2, follow: () => p.pos, spin: -1.2, upd: (en, k, dt, m) => { if (caught) return false; m.material.opacity = .3 + .45 * k; } });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; sprite(c, tex('sk3_fr_thread', 8, (d) => { d.line(4, 0, 3, 3, '#ffcf5a'); d.line(3, 3, 5, 5, '#fff2c0'); d.line(5, 5, 4, 8, '#ffcf5a'); }), p.pos, { size: 1.1, life: W, fade: .2, upd: (en, k, dt, s) => { const r = 1.9 - 1.1 * ease(k), aa = a + en.t * 2; s.position.set(p.pos.x + Math.sin(aa) * r, p.pos.y + 1, p.pos.z + Math.cos(aa) * r); } }); }
      // the parry: a blow (not a tick) that would reach her inside the window is swallowed
      const until = g.time + W;
      guards(g).push({ id: 'parry:' + c.serial, until, dead: () => c.done,
        before(amount, from, o) {
          if (o?.tick || c.t > W) return null;
          if (!caught) { caught = true; c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, { color: '#fff2c0', r: 1.4, life: .16 }); play('sfx_081_catch', 1); g.hitstop?.(.05); }
          spark(c, { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, 6, { colors: ['#ffffff', '#ffcf5a'], speed: 3, gravity: 6, life: .3, size: .08 });
          return { swallow: 'blocked' };
        },
      });
      runStd(c, {
        counter: () => caught,
        impact(c, h, ctr, foes) {
          if (!caught) return;
          flat(c, tHexStar(), p.pos, { r: 1, life: .55, add: true, fade: .5, rot: p.facing, upd: (en, k, dt, m) => { const r = 1 + ease(clamp01(en.t / .14)) * (e.radius - .6); m.scale.set(r * 2, r * 2, 1); } });
          c.kit.shock(p.pos, { color: '#fff2c0', r0: .5, r1: e.radius + .2, life: .3 });
          c.kit.flash({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#ffe9a0', r: 2.2, life: .2 });
          for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ffffff', r: 1.2, life: .14 });
          play('sfx_081_snap', 1.1); g.shake?.(.2);
        },
        buff(c) {
          if (caught) return;
          c.core.buff(c, { guard: e.buff.guard, dur: e.buff.dur, group: e.buff.group, rank: e.buff.rank });
          // the threads settle round her as a thin golden guard for as long as it lasts
          flat(c, tThreads(), p.pos, { r: .95, life: e.buff.dur, op: .55, fade: .25, follow: () => p.pos, spin: .8, upd: () => { if (!buffOn(c)) return false; } });
          c.kit.shock(p.pos, { color: '#ffcf5a', r0: .3, r1: 1.1, life: .3, opacity: .6 });
          play('sfx_081_fade', .8);
        },
      });
    },
    icon(d) {
      const tri = (a0) => [...Array(3)].map((_, i) => [12 + Math.cos(a0 + i * TAU / 3) * 10, 12 + Math.sin(a0 + i * TAU / 3) * 10]);
      for (const T of [tri(-PI / 2), tri(PI / 2)]) for (let i = 0; i < 3; i++) d.line(T[i][0], T[i][1], T[(i + 1) % 3][0], T[(i + 1) % 3][1], '#ffcf5a');
      d.ring(12, 12, 5, '#fff2c0'); d.disk(12, 12, 2, '#ffffff'); for (let i = 0; i < 6; i++) { const a = -PI / 2 + i / 6 * TAU; d.p(12 + Math.cos(a) * 11, 12 + Math.sin(a) * 11, '#ffffff'); }
    },
    sfx: {
      sfx_081_tense: { rv: .5, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.55, 660]], a: .05, d: .5, v: .07, vib: [14, 25, 0] }); A.crinkle(t, .5, .1, 3500, 2); } },
      sfx_081_catch: { rv: .4, f(A, t) { A.metal(t, 1318, [1, 2.4, 3.9], [.5, .3, .15], [.4, .3, .2], .1); A.nz(t, { type: 'highpass', f: 3000, d: .05, v: .5 }); } },
      sfx_081_snap: { rv: .7, f(A, t) { A.pl(t, 76, .5); A.pl(t + .02, 81, .4); A.pl(t + .04, 88, .35); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 2000], [.2, 5000]], d: .15, v: .4 }); A.tone(t, { fc: [[0, 200], [.2, 90]], d: .2, v: .4 }); } },
      sfx_081_fade: { rv: .4, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 660], [.3, 440]], d: .3, v: .05 }); } },
    },
  },

  // ---- RAGNAROK ENGINE (ultimate IV): the arena is marked and three impact rings open in it; three huge meteors of three
  //      shapes (a jagged rock, a ringed molten sphere, a long spike) cross the sky and land in a readable cadence; a spectral
  //      fire dragon lunges from crater to crater and on to the centre, dragging glowing cracks after it into one volcanic
  //      sigil; the finale erupts in layers: rock, a ring of flame pillars, shock rings and dragon scales; the burn lingers
  skill_093: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, M = e.hits[0], RUP = e.hits[1].at, C = c.aimPoint(e.range), f = p.facing, cam = c.g.skillFx?.camera;
      const gy = c.kit.raw.ground(C.x, C.z, C.y), END = e.dur + .5;
      const cd = new THREE.Vector3(); if (cam) cam.getWorldDirection(cd); const n0 = Math.hypot(cd.x, cd.z) || 1, F = cam ? Math.atan2(cd.x / n0, cd.z / n0) : f + PI;
      const Z = [F + PI * .75, F - PI * .2, F + PI * .25].map((a, j) => { const q = off(C, a, R * (j === 1 ? .55 : .5)); q.y = c.kit.raw.ground(q.x, q.z, gy); return q; });
      p.inv = Math.max(p.inv || 0, M.at + .1);
      play('sfx_093_engine', 1.15);
      c.kit.telegraph(C, { r: R, life: M.at, color: '#ff6a1a' });
      Z.forEach((q, j) => c.kit.telegraph(q, { r: 2.6, life: M.at + j * M.every, color: '#ffb030' }));
      flat(c, tEdge('#ff6a1a', 'rg'), C, { r: R, life: END, fade: .1, op: .6, grow: .1, g0: .8 });
      // the meteors: each from high up beyond the arena, arriving on its beat
      [MET1, MET2, MET3].forEach((mask, j) => {
        const T = M.at + j * M.every, from = { x: Z[j].x + Math.sin(F) * 9 + Math.sin(F + PI / 2) * (j - 1) * 4, y: Z[j].y + 20, z: Z[j].z + Math.cos(F) * 9 + Math.cos(F + PI / 2) * (j - 1) * 4 }, FLY = .75 + j * .1;
        c.at(T - FLY, null, () => {
          play('sfx_093_whistle', .8);
          const ent = bill(c, mask, MET_PAL, from, { px: .28 + (j === 1 ? -.03 : 0), depth: 4, outline: '#0a0402' }, FLY, (en, k, dt, grp) => { const q = k * k; grp.position.set(from.x + (Z[j].x - from.x) * q, from.y + (Z[j].y + .8 - from.y) * q, from.z + (Z[j].z - from.z) * q); grp.rotateZ(en.t * (j === 2 ? 0 : 3)); });
          c.kit.trail(() => (ent.dead ? null : ent.obj.position), { color: j === 1 ? '#ffcf5a' : '#ff6a1a', size: .45, life: .45, dur: FLY, every: .02, jitter: .35 });
        });
      });
      // the dragon: from crater to crater, then to the centre; its body follows its head's track
      const track = [], dragonT0 = M.at + .05, path = [Z[0], Z[1], Z[2], C], legs = [M.every, M.every, RUP - .05 - (M.at + 2 * M.every)];
      const headAt = (t) => {
        let u = t - dragonT0; if (u < 0) return null;
        for (let i = 0; i < 3; i++) { if (u <= legs[i]) { const q = ease(u / legs[i]), A = path[i], B = path[i + 1], sw = Math.sin(q * PI) * 2.2 * (i % 2 ? -1 : 1), a = Math.atan2(B.x - A.x, B.z - A.z); return { x: A.x + (B.x - A.x) * q + Math.cos(a) * sw, y: gy + 1.4 + Math.sin(q * PI) * 1.2, z: A.z + (B.z - A.z) * q - Math.sin(a) * sw }; } u -= legs[i]; }
        return { x: C.x, y: gy + 1.4, z: C.z };
      };
      const DN = 11;
      for (let j = DN; j >= 0; j--) lay(c, j ? RDSEG : RDHEAD, RD_PAL, C, { px: j ? .15 : .19, depth: 2, outline: '#1a0402', opacity: .85 }, RUP + .3, (en, k, dt, grp) => {
        const t = c.t; if (j === 0) { const h = headAt(t); if (h) track.push(h); if (track.length > 200) track.shift(); }
        const idx = track.length - 1 - j * 3; if (idx < 1) { grp.visible = false; return; } grp.visible = true;
        const q = track[idx], q2 = track[idx - 1]; grp.position.set(q.x, q.y, q.z); yawTo(grp, Math.atan2(q.x - q2.x, q.z - q2.z));
        grp.scale.setScalar(j ? 1 - j * .035 : 1); setOpacity(grp, .85 * (t > RUP ? Math.max(0, 1 - (t - RUP) / .3) : 1));
        if (j === 0 && Math.random() < .5) spark(c, q, 1, { colors: ['#ffcf5a', '#ff6a1a'], speed: .5, gravity: -1, life: .35, size: .12 });
      });
      // the cracks it drags after it, and the volcanic sigil they close into
      for (let i = 0; i < 3; i++) {
        const A = path[i], B = path[i + 1], t0 = dragonT0 + legs.slice(0, i).reduce((a, b) => a + b, 0);
        c.at(t0 + legs[i] * .4, null, () => { const dx = B.x - A.x, dz = B.z - A.z, D = Math.hypot(dx, dz); flat(c, tLavaLine(), { x: A.x + dx / 2, y: gy, z: A.z + dz / 2 }, { w: 1.2, l: D, life: END - c.t, rot: Math.atan2(dx, dz) + PI, grow: .12, g0: .1, fade: .2 }); });
      }
      c.at(RUP - .45, null, () => { play('sfx_093_gather', 1); flat(c, tVolcSigil(), C, { r: R * .75, life: END - c.t, grow: .25, g0: .1, fade: .25, spin: .25 }); });
      runStd(c, {
        tail: 1,
        impact(c, h, ctr, foes, i) {
          const g = c.g;
          if (h.phase === 'meteor') {
            const q = Z[i];
            flat(c, tMagCrater(), q, { r: 2.8, life: END - c.t, grow: .05, g0: .3, fade: .2, rot: i });
            c.kit.flash({ x: q.x, y: q.y + 1.2, z: q.z }, { color: '#ffb030', r: 3.4, life: .24 });
            c.kit.wall(q, { color: '#ff6a1a', r0: .5, r1: 4, h: 1.2, layers: 3, life: .45 });
            c.kit.shock(C, { color: '#ff8a3a', r0: 1, r1: R, life: .45, opacity: .7 });
            c.kit.debris(q, { n: 7, slab: i === 0, colors: ['#2a1008', '#7a2a10', '#ff8a1a'], size: .3, speed: 5, up: 7, life: 1.1 });
            spark(c, { x: q.x, y: q.y + .5, z: q.z }, 10, { colors: ['#ffcf5a', '#ff6a1a', '#c8281e'], speed: 4, gravity: 6, life: .6, size: .12 });
            g.shake?.(.45 + i * .1); g.hitstop?.(.05); play('sfx_093_impact', 1.1 + i * .05);
          } else {
            g.shake?.(.95); g.hitstop?.(.14); g.flash?.(.12, '#ffd080');
            play('sfx_093_rupture', 1.35); c.at(c.t + .5, null, () => play('sfx_093_tail', 1));
            c.kit.flash({ x: C.x, y: gy + 1.6, z: C.z }, { color: '#ffcf5a', r: 5.5, life: .32 });
            c.kit.wall(C, { color: '#ff6a1a', r0: 1, r1: R, h: 1.8, layers: 4, life: .65 });
            [0, .12, .26].forEach((dt, j) => c.at(c.t + dt, null, () => c.kit.shock(C, { color: ['#fff0c0', '#ff8a3a', '#c8281e'][j], r0: .8, r1: R * (1.05 - j * .12), life: .55 })));
            for (let j = 0; j < 8; j++) { const a = f + j / 8 * TAU, B = off(C, a, 3.5 + (j % 2) * 2.5); c.at(c.t + j * .03, null, () => { column(c, B, { color: '#ff4a1a', w: .9, h: 5.5, life: .6, rise: .12, op: .8 }); column(c, B, { color: '#ffcf5a', w: .4, h: 6.2, life: .5, rise: .12, op: .95 }); }); }
            c.kit.debris(C, { n: 9, slab: true, colors: ['#2a1008', '#5a2a18', '#7a2a10'], size: .55, speed: 6.5, up: 8, life: 1.4, r0: 1 });
            for (let j = 0; j < 10; j++) { const a = j / 10 * TAU + .2, sp = 10 + (j % 3) * 2; lay(c, RSCALE, RSCALE_PAL, { x: C.x, y: gy + 1.5, z: C.z }, { px: .14, depth: 2, outline: '#0a0402', yaw: a }, .9, (en, k, dt, grp) => { const t = en.t; grp.position.set(C.x + Math.sin(a) * sp * t * (1 - t * .4), Math.max(gy + .2, gy + 1.5 + 4 * t - 10 * t * t), C.z + Math.cos(a) * sp * t * (1 - t * .4)); grp.rotation.z = t * 9; setOpacity(grp, k > .7 ? (1 - k) / .3 : 1); }); }
            c.kit.runes(C, { n: 6, r: R * .45, color: '#ffcf5a', life: .7, rise: .8, size: .55, y: .2, spin: .3 });
          }
        },
      });
    },
    icon(d) {
      d.rect(1, 19, 22, 4, '#2a1008'); d.disk(12, 20, 4, '#ff4a1a'); d.disk(12, 20, 2, '#ffcf5a');
      for (const [x, y, s] of [[4, 4, 2.5], [12, 2, 3], [19, 6, 2]]) { d.line(x - 3, y - 3, x, y, '#ff8a1a', 2); d.disk(x, y, s, '#7a2a10'); d.p(x, y, '#ffcf5a'); }
      d.poly([[5, 15], [10, 12], [16, 14], [20, 11], [18, 15], [12, 17]], '#e0402a'); d.p(19, 12, '#ffffff');
    },
    sfx: {
      sfx_093_engine: { rv: .6, duck: [.3, 1.4], f(A, t) { for (let i = 0; i < 6; i++) A.tone(t + i * .14, { fc: [[0, 60], [.1, 45]], a: .005, d: .1, v: .35 }); A.tone(t, { w: 'sawtooth', fc: [[0, 45], [1, 70]], a: .3, h: .4, d: .3, v: .14, filt: ['lowpass', 400, 2] }); A.choir(t + .2, [38, 45, 50, 57], .4, .4, .4, .13); } },
      sfx_093_whistle: { rv: .4, gap: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 6, fc: [[0, 3200], [.7, 500]], a: .1, d: .6, v: .3 }); A.tone(t, { w: 'sine', fc: [[0, 1400], [.7, 300]], a: .1, d: .6, v: .05 }); } },
      sfx_093_impact: { rv: .55, duck: [.35, 1], f(A, t) { A.tone(t, { fc: [[0, 80], [.6, 28]], a: .002, d: .6, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2600], [.6, 150]], d: .6, v: 1.1 }); A.nz(t + .04, { buf: 'pink', type: 'lowpass', fc: [[0, 4000], [.6, 500]], a: .02, d: .5, v: .5 }); A.crk(t, .5, [120, 8], .35, 2000, 'bandpass', 1); } },
      sfx_093_gather: { rv: .6, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 80], [.45, 240]], a: .4, d: .05, v: .12, filt: ['lowpass', 900, 4] }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 300], [.45, 2400]], a: .4, d: .05, v: .35 }); } },
      sfx_093_rupture: { rv: .65, duck: [.55, 2.2], f(A, t) { A.tone(t, { fc: [[0, 55], [1.3, 20]], a: .002, d: 1.4, v: 1 }); A.nz(t, { type: 'highpass', f: 1400, d: .08, v: .85 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 3000], [1.2, 100]], a: .003, d: 1.2, v: 1.4 }); A.wobble(r.g2, t, 1.2, .08, .1); A.nz(t + .05, { buf: 'pink', type: 'lowpass', fc: [[0, 5000], [1, 400]], a: .03, d: 1, v: .6 }); A.crk(t + .02, 1.2, [140, 6], .45, 2000, 'bandpass', 1); A.metal(t + .03, 146.8, [1, 2.76, 5.4], [.5, .3, .2], [2.2, 1.5, .9], .13); } },
      sfx_093_tail: { rv: .9, f(A, t) { A.choir(t, [38, 45, 50], .1, .5, 1.8, .1); A.crk(t, 1.5, [60, 10], .15, 2500); A.metal(t, 98, [1, 2, 3.01], [.5, .35, .25], [3, 2.4, 1.8], .08); } },
    },
  },
};
