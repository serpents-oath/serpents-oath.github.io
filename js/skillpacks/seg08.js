// Skill rework (v31), segment 8 pack (levels 181-205, ultimate VIII Hydra's Black Sun): the authored look, sound and icon of
// skill_043-048, the side skill skill_080 and the ultimate skill_092. Mechanics come from the data (js/skilldata/seg08.js)
// through runStd (skillstd.js), except Moonfall Mine (skill_080), whose trigger (a foe stepping on the armed glyph, or the
// fuse) is scheduled here with the runner's own resolveHit. Drawing helpers: SK3 (seg07.js).
import * as THREE from '../three.module.min.js';
import { runStd, resolveHit } from '../skillstd.js';
import { voxel, setOpacity } from '../skillkit.js';
import { SKILLS } from '../weapons.js';
import { SK3 } from './seg07.js';

const { behind, play, V3, at, off, flatD, ease, clamp01, sym, tex, spark, flat, sprite, bill, lay, yawTo, column, buffOn, statusOf, guards, PI, TAU, L } = SK3;

// ------------------------------------------------------------------------------------------------ textures and masks
// Earthshaker Cleave: the tight crater, one jagged crack segment (laid along a ray of the fan)
const tCrater = () => tex('sk3_ec_crater', 64, (d) => {
  d.disk(32, 32, 22, '#3a2a1a'); d.disk(32, 32, 17, '#1a120c'); d.disk(30, 30, 8, '#0a0604');
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = 22 + (i % 3) * 3; d.rect(32 + Math.cos(a) * r - 2, 32 + Math.sin(a) * r - 2, 4 + (i % 2) * 2, 3 + (i % 2), i % 2 ? '#a08868' : '#d8c09a'); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; d.line(32 + Math.cos(a) * 17, 32 + Math.sin(a) * 17, 32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30, '#1a120c'); }
});
const tCrackSeg = () => tex('sk3_ec_seg', 32, (d) => {
  let x = 16; for (let y = 0; y < 32; y++) { x += (y % 4 === 0 ? (y % 8 ? 2 : -2) : 0); const w = 2 + (y % 6 < 3 ? 1 : 0); d.rect(x - w, y, w * 2, 1, '#1a120c'); d.rect(x - w + 1, y, 1, 1, y % 5 ? '#e0b070' : '#fff0c0'); }
  for (const [y, s] of [[8, 1], [20, -1]]) { d.line(16, y, 16 + s * 9, y + 5, '#1a120c'); }
});
// Rift Shot: the tear (a ragged black rectangle rimmed violet, with specks of stars), the bolt, a seam, the ripple
const tTear = () => tex('sk3_rs_tear', 32, (d) => {
  d.rect(8, 1, 16, 30, '#d8c0ff'); d.rect(9, 2, 14, 28, '#7a4ad8'); d.rect(11, 3, 10, 26, '#0a0414');
  for (let y = 2; y < 30; y += 3) { d.p(8 + (y % 2), y, '#ffffff'); d.p(23 - (y % 2), y + 1, '#b08aff'); }
  for (const [x, y] of [[14, 8], [18, 15], [13, 22], [17, 26]]) d.p(x, y, '#ffffff');
});
const RBOLT = ['...VV.......', '..VKKVV.....', '.VKKKKKVVW..', 'VKKKKKKKKKWW', '.VKKKKKVVW..', '..VKKVV.....', '...VV.......'];
const RBOLT_PAL = { V: '#b08aff', K: '#160a28', W: '#ffffff' };
const tSeam = () => tex('sk3_rs_seam', 16, (d) => { let x = 8; for (let y = 0; y < 16; y++) { x += (y % 3 === 0 ? (y % 6 ? 1 : -1) : 0); d.rect(x - 1, y, 3, 1, '#160a28'); d.p(x + 2, y, '#b08aff'); d.p(x - 2, y, '#5a2a9a'); } });
// a rift lying on the ground: a jagged violet lens, black inside, white sparks on its lips (long axis = texture y)
const tGRift = () => tex('sk3_rs_grift', 32, (d) => {
  for (let y = 1; y < 31; y++) { const k = 1 - Math.abs(y - 15.5) / 15, w = Math.max(1, Math.round(k * 9 + ((y * 5) % 3) - 1)); d.rect(16 - w - 2, y, w * 2 + 4, 1, '#d8c0ff'); d.rect(16 - w - 1, y, w * 2 + 2, 1, '#7a4ad8'); d.rect(16 - w, y, w * 2, 1, '#0a0414'); }
  for (const [x, y] of [[15, 6], [17, 12], [14, 19], [17, 25]]) d.p(x, y, '#ffffff');
});
const tRipple = () => tex('sk3_rs_ripple', 64, (d) => {
  for (const [r, col] of [[30, '#b08aff'], [22, '#7a4ad8'], [14, '#d8c0ff']]) { d.rect(32 - r, 32 - r, r * 2, 2, col); d.rect(32 - r, 32 + r - 2, r * 2, 2, col); d.rect(32 - r, 32 - r, 2, r * 2, col); d.rect(32 + r - 2, 32 - r, 2, r * 2, col); }
});
// Time Dilation: the bronze clock face, its hands, the halo over her head
const tClock = () => tex('sk3_td_clock', 96, (d) => {
  d.ring(48, 48, 46, '#6a4a20', 0, TAU, 3); d.ring(48, 48, 42, '#e8c070'); d.ring(48, 48, 34, '#a07838');
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, L0 = i % 3 ? 37 : 32; d.line(48 + Math.cos(a) * L0, 48 + Math.sin(a) * L0, 48 + Math.cos(a) * 41, 48 + Math.sin(a) * 41, i % 3 ? '#e8c070' : '#fff0c0', i % 3 ? 1 : 3); }
  for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; d.p(48 + Math.cos(a) * 44, 48 + Math.sin(a) * 44, '#fff0c0'); }
  d.ring(48, 48, 12, '#6a4a20');
});
const tHands = () => tex('sk3_td_hands', 64, (d) => { d.line(32, 32, 32, 6, '#fff0c0', 3); d.line(32, 32, 50, 40, '#e8c070', 2); d.disk(32, 32, 3.5, '#6a4a20'); d.disk(32, 32, 2, '#fff0c0'); });
const tHalo = () => tex('sk3_td_halo', 32, (d) => { d.ring(16, 16, 13, '#e8c070', 0, TAU, 2); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; d.line(16 + Math.cos(a) * 9, 16 + Math.sin(a) * 9, 16 + Math.cos(a) * 12, 16 + Math.sin(a) * 12, '#fff0c0'); } d.line(16, 16, 16, 8, '#fff0c0'); d.line(16, 16, 21, 18, '#e8c070'); });
// Wraith Dash: a raven seen from above (beak up the texture), its ragged tear, the crescent slash
const tRaven = () => tex('sk3_wd_raven', 64, (d) => {
  const K = '#0e0a18', E = '#5a4a8a', H = '#9a8ad0';
  for (const s of [-1, 1]) {
    d.poly([[32, 22], [32 + s * 30, 16], [32 + s * 28, 22], [32 + s * 31, 26], [32 + s * 25, 29], [32 + s * 27, 34], [32 + s * 18, 34], [32 + s * 6, 34]], K);
    for (const [x, y] of [[30, 16], [31, 26], [27, 34]]) d.line(32 + s * 8, 26, 32 + s * x, y, E);
  }
  d.poly([[28, 20], [32, 12], [36, 20], [36, 40], [32, 44], [28, 40]], K); d.poly([[31, 12], [32, 6], [33, 12]], '#2a2440');
  d.poly([[28, 40], [24, 54], [32, 50], [40, 54], [36, 40]], K); d.line(32, 42, 32, 52, E); d.p(30, 14, H); d.p(34, 14, H);
});
const tTearStreak = () => tex('sk3_wd_tear', 16, (d) => { for (let y = 0; y < 16; y++) { const w = 3 + (y * 7 % 3); d.rect(8 - w, y, w * 2, 1, '#0e0a18'); d.p(8 - w, y, '#5a4a8a'); d.p(8 + w - 1, y, '#5a4a8a'); if (y % 4 === 0) d.p(8, y, '#9a8ad0'); } });
const CRESC = ['......WW', '....WWVV', '..WWVV..', '.WVV....', 'WVV.....', 'WV......', 'WV......', 'WVV.....', '.WVV....', '..WWVV..', '....WWVV', '......WW'];
const CRESC_PAL = { W: '#f0e8ff', V: '#9a8ad0' };
// Chimera's Venom: the three heads (lion, goat, serpent), the snapping jaws, the three-colour splash, a droplet ripple
const tLion = () => tex('sk3_cv_lion', 24, (d) => { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; d.disk(12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8, 3, i % 2 ? '#c88a20' : '#e0a838'); } d.disk(12, 12, 6.5, '#ffcf5a'); d.p(9, 10, '#1a0a00'); d.p(15, 10, '#1a0a00'); d.rect(10, 15, 5, 2, '#5a2a0a'); d.p(11, 17, '#ffffff'); d.p(13, 17, '#ffffff'); });
const tGoat = () => tex('sk3_cv_goat', 24, (d) => { d.ring(6, 7, 4, '#d8c0ff', PI * .9, PI * 2.1, 2); d.ring(18, 7, 4, '#d8c0ff', -PI * .1, PI * 1.1, 2); d.poly([[7, 9], [17, 9], [15, 20], [12, 23], [9, 20]], '#6a3a9a'); d.p(9, 12, '#ffe06a'); d.p(15, 12, '#ffe06a'); d.line(12, 21, 12, 23, '#d8c0ff'); });
const tSerp = () => tex('sk3_cv_serp', 24, (d) => { d.poly([[12, 2], [20, 10], [16, 18], [8, 18], [4, 10]], '#2aa0a0'); d.poly([[12, 5], [17, 10], [12, 14], [7, 10]], '#5ad8c8'); d.p(9, 9, '#ffe06a'); d.p(15, 9, '#ffe06a'); d.line(10, 18, 10, 22, '#ffffff'); d.line(14, 18, 14, 22, '#ffffff'); d.line(12, 18, 12, 23, '#c8203a'); });
const JAW = ['TTTTTTTTTTT', '.GGGGGGGGG.', '..W.W.W.W..', '..W.W.W.W..', '...........'];
const JAW_PAL = { T: '#2aa0a0', G: '#ffcf5a', W: '#ffffff' };
const tSplash3 = () => tex('sk3_cv_splash', 64, (d) => {
  const C3 = [['#2ad8c0', '#a8fff0'], ['#e0c020', '#fff0a0'], ['#7a2ab0', '#d0a0ff']];
  C3.forEach(([a, b], i) => { const ang = i / 3 * TAU - PI / 2, cx = 32 + Math.cos(ang) * 10, cy = 32 + Math.sin(ang) * 10; d.disk(cx, cy, 11, a); d.disk(cx - 3, cy - 3, 3, b); for (let j = 0; j < 4; j++) { const q = ang + (j - 1.5) * .4; d.disk(32 + Math.cos(q) * 26, 32 + Math.sin(q) * 26, 2 + (j % 2), a); } });
  d.disk(32, 32, 4, '#1a0a20');
});
const tDrop = (col) => tex('sk3_cv_drop' + col, 32, (d) => { d.ring(16, 16, 13, col, 0, TAU, 2); d.ring(16, 16, 7, col); });
// Solar Bulwark: the sun disc (spun flat), the shield it settles into, the rays on the ground
const tSun = () => tex('sk3_sb_sun', 64, (d) => {
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, a1 = a - .13, a2 = a + .13, r = i % 2 ? 26 : 31; d.poly([[32 + Math.cos(a1) * 17, 32 + Math.sin(a1) * 17], [32 + Math.cos(a) * r, 32 + Math.sin(a) * r], [32 + Math.cos(a2) * 17, 32 + Math.sin(a2) * 17]], i % 2 ? '#ffb030' : '#ffe9a0'); }
  d.disk(32, 32, 18, '#ffcf5a'); d.ring(32, 32, 18, '#a86a1a', 0, TAU, 2); d.disk(32, 32, 11, '#fff6c8'); d.ring(32, 32, 7, '#ffcf5a'); d.disk(32, 32, 3, '#ffffff');
});
const SUNSHIELD = [
  '....OOOOO....', '..OOYYYYYOO..', '.OYYWWWWWYYO.', '.OYWWYYYWWYO.', 'OYWWYOOOYWWYO', 'OYWYOWWWOYWYO', 'OYWYOWKWOYWYO', 'OYWYOWWWOYWYO', 'OYWWYOOOYWWYO', '.OYWWYYYWWYO.', '.OYYWWWWWYYO.', '..OOYYYYYOO..', '....OOOOO....',
];
const SUNSHIELD_PAL = { O: '#a86a1a', Y: '#ffcf5a', W: '#fff6c8', K: '#ffffff' };
const tRays = () => tex('sk3_sb_rays', 64, (d) => { d.ring(32, 32, 30, '#ffcf5a'); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; d.line(32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20, 32 + Math.cos(a) * 29, 32 + Math.sin(a) * 29, i % 2 ? '#ffb030' : '#ffe9a0'); } });
// Moonfall Mine: the crescent glyph, its arming ring, a moonstone shard (laid flat, pointing +x)
const tGlyph = () => tex('sk3_mm_glyph', 64, (d) => {
  d.ring(32, 32, 30, '#8a98b8'); d.ring(32, 32, 28, '#e8f0ff');
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; d.disk(32 + Math.cos(a) * 29, 32 + Math.sin(a) * 29, 2, '#ffffff'); }
  d.disk(32, 32, 19, '#e8f0ff'); d.x.globalCompositeOperation = 'destination-out'; d.disk(38, 27, 16, '#000'); d.x.globalCompositeOperation = 'source-over';
  d.disk(25, 36, 2, '#a8b8d8'); d.disk(21, 28, 1.5, '#a8b8d8');
});
const tArmRing = () => tex('sk3_mm_arm', 64, (d) => { d.ring(32, 32, 30, '#c8d8ff', 0, TAU, 2); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; d.p(32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26, '#ffffff'); } });
const MSHARD = ['..WW.....', '.WLLLW...', 'WLLLLLLWB', '.BLLLB...', '..BB.....'];
const MSHARD_PAL = { W: '#ffffff', L: '#c8d8f0', B: '#6a7aa0' };
// Hydra's Black Sun: the eclipse, its shadow on the ground, the hydra's silhouette, a head (three palettes), the three
// breaths (an ember fan, a venom wave, a void beam), the core, a scale shard, the scale ring
const tEclipse = () => tex('sk3_hb_sun', 96, (d) => {
  for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, r = i % 2 ? 40 : 46, a1 = a - .07, a2 = a + .07; d.poly([[48 + Math.cos(a1) * 30, 48 + Math.sin(a1) * 30], [48 + Math.cos(a) * r, 48 + Math.sin(a) * r], [48 + Math.cos(a2) * 30, 48 + Math.sin(a2) * 30]], i % 2 ? '#ffb030' : '#ffe9a0'); }
  d.disk(48, 48, 32, '#ffcf5a'); d.disk(48, 48, 30, '#c040ff'); d.disk(48, 48, 28, '#06020a'); d.ring(48, 48, 24, '#1e0a2a');
});
const tShadow = () => tex('sk3_hb_shadow', 96, (d) => {
  d.disk(48, 48, 40, '#0a0412'); d.ring(48, 48, 41, '#c040ff', 0, TAU, 2); d.ring(48, 48, 44, '#ffcf5a');
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; d.line(48 + Math.cos(a) * 45, 48 + Math.sin(a) * 45, 48 + Math.cos(a) * (i % 2 ? 47 : 48), 48 + Math.sin(a) * (i % 2 ? 47 : 48), '#ffb030'); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; d.disk(48 + Math.cos(a) * 30, 48 + Math.sin(a) * 30, 2, '#5a1a7a'); }
});
const tHydra = () => tex('sk3_hb_body', 96, (d) => {
  const K = '#1a0826', E = '#6a2a8a';
  d.disk(48, 86, 22, K); d.rect(20, 86, 56, 10, K);
  for (let i = 0; i < 7; i++) {
    const x0 = 30 + i * 6, tx = 8 + i * 13, ty = 16 + Math.abs(i - 3) * 9; let px = x0, py = 76;
    for (let k = 1; k <= 12; k++) { const q = k / 12, x = x0 + (tx - x0) * q + Math.sin(q * PI * 2 + i) * 4, y = 76 + (ty - 76) * q; d.line(px, py, x, y, K, 5); px = x; py = y; }
    d.poly([[px - 5, py + 1], [px, py - 6], [px + 6, py - 1], [px + 3, py + 4]], K); d.p(px + 1, py - 2, i % 3 === 0 ? '#ff8a3a' : i % 3 === 1 ? '#8fe05a' : '#c040ff');
  }
  for (let y = 70; y < 96; y += 4) d.p(28 + (y % 8), y, E);
});
const HHEAD = ['..SSSSS..', '.SLLLLLS.', 'SLELLLELS', 'SLLLLLLLS', '.SLLLLLS.', '.SMWMWMS.', '..SMMMS..', '...SNS...', '...SNNS..', '....SNS..', '...SNNS..', '...SNS...', '..SNNS...', '..SNS....'];
const HPAL = [
  { S: '#3a0806', L: '#ff8a3a', E: '#ffe06a', M: '#c8201a', W: '#ffffff', N: '#7a1a10' },
  { S: '#0a2a0a', L: '#8fe05a', E: '#ffe06a', M: '#2a8a2a', W: '#ffffff', N: '#1a5a1a' },
  { S: '#1a0626', L: '#c080ff', E: '#ffe06a', M: '#6a2ab0', W: '#ffffff', N: '#3a1460' },
];
const tFan = () => tex('sk3_hb_fan', 96, (d) => {
  d.poly([[48, 95], [4, 6], [92, 6]], '#c8401a'); d.poly([[48, 92], [16, 14], [80, 14]], '#ff8a3a'); d.poly([[48, 88], [30, 26], [66, 26]], '#ffd24a');
  for (let i = 0; i < 9; i++) { const x = 8 + i * 10; d.poly([[x - 4, 8], [x, 0], [x + 4, 8]], i % 2 ? '#ffd24a' : '#ff8a3a'); }
  for (let i = 0; i < 14; i++) d.p(24 + (i * 37) % 48, 20 + (i * 23) % 60, '#fff6c0');
});
const tWave = () => tex('sk3_hb_wave', 64, (d) => {
  let px = 32, py = 64;
  for (let y = 63; y >= 0; y--) { const x = 32 + Math.sin(y / 64 * PI * 3) * 18; d.line(px, py, x, y, '#2a8a2a', 9); px = x; py = y; }
  px = 32; py = 64; for (let y = 63; y >= 0; y--) { const x = 32 + Math.sin(y / 64 * PI * 3) * 18; d.line(px, py, x, y, '#8fe05a', 4); px = x; py = y; }
  for (let y = 4; y < 64; y += 8) { const x = 32 + Math.sin(y / 64 * PI * 3) * 18; d.disk(x + 7, y, 1.5, '#d8ffb0'); d.disk(x - 7, y + 3, 1.2, '#5ac040'); }
});
const tBeam = () => tex('sk3_hb_beam', 64, (d) => {
  d.rect(22, 0, 20, 64, '#3a1460'); d.rect(27, 0, 10, 64, '#c080ff'); d.rect(30, 0, 4, 64, '#ffffff');
  for (let y = 4; y < 64; y += 12) { d.rect(14, y, 36, 2, '#c080ff'); d.rect(14, y + 4, 36, 2, '#6a2ab0'); d.rect(16 + (y % 24 ? 0 : 24), y + 7, 6, 6, '#1a0626'); }
});
const tCore = () => tex('sk3_hb_core', 32, (d) => { d.disk(16, 16, 15, '#ffcf5a'); d.disk(16, 16, 13, '#06020a'); d.ring(16, 16, 9, '#5a1a7a'); d.disk(16, 16, 3, '#ffe9a0'); });
const SCALE = ['.GGGG..', 'GYYYOG.', 'GYOOOYG', 'GYYYOG.', '.GGGG..'];
const SCALE_PAL = { G: '#1a0a06', Y: '#e0a020', O: '#fff0a0' };
const tScales = () => tex('sk3_hb_scales', 96, (d) => {
  for (const [r, n] of [[44, 22], [36, 18], [28, 14]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + r, x = 48 + Math.cos(a) * r, y = 48 + Math.sin(a) * r; d.disk(x, y, 3.5, r === 44 ? '#e0a020' : r === 36 ? '#c040ff' : '#1a0a06'); d.disk(x - Math.cos(a), y - Math.sin(a), 1.5, '#fff0a0'); }
});

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Earthshaker Cleave: the slam punches a tight crater and a close ring; then a broad fan of jagged fractures surges
  //      out across the cone, slab after slab popping out of the ground along each crack
  skill_043: {
    run(c) {
      const p = c.p;
      play('sfx_043_lift', .8);
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = p.facing;
          if (h.phase === 'shock') {
            const P = at(p, f, 1.1, 0);
            flat(c, tCrater(), P, { r: 1.2, life: 1.8, grow: .05, g0: .3, fade: .35 });
            c.kit.shock(p.pos, { color: '#e0b070', r0: .4, r1: h.r, life: .3 });
            c.kit.flash({ x: P.x, y: P.y + .5, z: P.z }, { color: '#ffd890', r: 1.4, life: .14 });
            c.kit.debris(P, { n: 5, colors: ['#a08868', '#d8c09a', '#5a4632'], size: .14, speed: 2.4, up: 4, life: .7 });
            spark(c, { x: P.x, y: P.y + .2, z: P.z }, 8, { colors: ['#c8a878', '#8a7058'], speed: 2, gravity: 3, life: .5, size: .1 });
            play('sfx_043_slam'); c.g.shake?.(.2);
          } else {
            const R = c.e.range, A = c.e.arc;
            for (let r = 0; r < 5; r++) {
              const a = f + (r - 2) / 2 * A * .45;
              for (let s = 0; s < 5; s++) {
                const d0 = 1.3 + s * (R - 1.3) / 4.4, P = { x: p.pos.x + Math.sin(a) * d0, y: p.pos.y, z: p.pos.z + Math.cos(a) * d0 };
                c.at(c.t + d0 * .035, null, () => {
                  flat(c, tCrackSeg(), P, { w: .9 + s * .12, l: 1.5 + s * .1, life: 1.7 - s * .05, rot: a + PI, grow: .1, g0: .2, fade: .35 });
                  if ((r + s) % 2 === 0) c.kit.debris(P, { n: 1, slab: true, colors: [s % 2 ? '#a08868' : '#c8b088'], size: .45, speed: .6, up: 4.5, life: .7, gravity: 20 });
                  else spark(c, { x: P.x, y: P.y + .2, z: P.z }, 3, { colors: ['#c8a878', '#8a7058'], speed: 1.2, gravity: 5, life: .4, size: .1 });
                });
              }
            }
            for (const fo of foes) c.kit.flash({ x: fo.pos.x, y: fo.pos.y + .9, z: fo.pos.z }, { color: '#ffd890', r: 1.1, life: .14 });
            play('sfx_043_fracture'); c.g.shake?.(.3);
          }
        },
      });
    },
    icon(d) {
      d.poly([[12, 23], [1, 6], [23, 6]], '#3a2a1a'); for (const x of [3, 8, 12, 16, 21]) d.line(12, 22, x, 6, '#e0b070');
      d.disk(12, 20, 3, '#1a120c'); d.ring(12, 20, 3.5, '#d8c09a');
      d.rect(4, 3, 3, 2, '#a08868'); d.rect(17, 2, 3, 2, '#c8b088'); d.rect(11, 1, 2, 2, '#a08868');
    },
    sfx: {
      sfx_043_lift: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 300], [.4, 900]], a: .25, d: .15, v: .3 }); } },
      sfx_043_slam: { rv: .35, f(A, t) { A.tone(t, { fc: [[0, 110], [.2, 42]], a: .002, d: .22, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1800], [.25, 250]], d: .25, v: .9 }); } },
      sfx_043_fracture: { rv: .45, f(A, t) { A.crk(t, .6, [160, 20], .4, 1600, 'bandpass', 1); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1400], [.6, 150]], a: .01, d: .6, v: 1 }); A.wobble(r.g2, t, .6, .06, .05); A.tone(t, { fc: [[0, 70], [.5, 35]], d: .5, v: .5 }); } },
    },
  },

  // ---- Rift Shot: a ragged rectangular tear opens beside her; a void-edged bolt leaves through it and passes two micro-rifts
  //      that flare and snap shut, black-violet seams closing behind it; on a slowed or rooted foe a square ripple spreads
  skill_044: {
    run(c) {
      const p = c.p, side = p.facing - PI / 2;
      play('sfx_044_tear', 1);
      sprite(c, tTear(), at(p, side, .9, 1.35), { size: 1.3, life: .6, fade: .3, upd: (e, k, dt, s) => { const P = at(p, side, .9, 1.35); s.position.set(P.x, P.y, P.z); const o = e.t < .2 ? e.t / .2 : e.t > .4 ? Math.max(0, 1 - (e.t - .4) / .15) : 1; s.scale.set(1.3 * .55 * Math.max(.05, o), 1.3, 1); } });
      runStd(c, {
        launch(c, from, dir) {
          play('sfx_044_fly', 1);
          const inner = voxel(RBOLT, RBOLT_PAL, { px: .1, depth: 2, outline: '#06020a' }), grp = new THREE.Group(); inner.rotation.y = -PI / 2; grp.add(inner); grp.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(grp, 2, (e, k, dt) => { inner.rotation.x += dt * 10; });
          c.kit.trail(() => (ent.dead ? null : grp.position), { color: '#b08aff', size: .16, life: .3, dur: 1, every: .015 });
          // two micro-rifts on its line, and the seams it leaves on the ground between
          const R = c.e.range, f = Math.atan2(dir.x, dir.z);
          c.rifts = [R * .3, R * .62].map((d0, j) => {
            const P = { x: from.x + dir.x * d0, y: from.y, z: from.z + dir.z * d0 }, rec = { P, d0, hit: false };
            rec.gr = flat(c, tGRift(), P, { w: 1.1, l: 1.8, life: 1.4, rot: f + PI + (j ? .5 : -.5), fade: .1, upd: (e, k, dt, m) => { const o = rec.hit ? Math.max(0, 1 - (c.t - rec.hit) / .2) : Math.min(1, e.t / .25); m.scale.x = 1.1 * Math.max(.03, o * (rec.hit && c.t - rec.hit < .06 ? 1.6 : 1)); if (rec.hit && o <= 0) return false; } });
            rec.ent = sprite(c, tTear(), P, { size: .9, life: 1.4, fade: .15, rot: j ? .4 : -.4, upd: (e, k, dt, s) => { const o = rec.hit ? Math.max(0, 1 - (c.t - rec.hit) / .18) : Math.min(.45, e.t / .25); s.scale.set(.9 * .55 * Math.max(.04, o * (rec.hit && c.t - rec.hit < .06 ? 2 : 1)), .9, 1); if (rec.hit && o <= 0) return false; } });
            return rec;
          });
          c.seamFrom = { ...from }; c.seamDir = dir; c.seamF = f;
          // the wound it cuts in the air shows on the ground as one violet seam running behind the bolt
          let len = .1;
          flat(c, tSeam(), from, { w: .7, l: .1, life: 1.1, rot: f + PI, fade: .45, upd: (e, k, dt, m) => { if (!ent.dead) len = Math.max(.1, flatD(grp.position, from)); m.scale.set(.7 * (1 - k * .6), len, 1); m.position.x = from.x + dir.x * len / 2; m.position.z = from.z + dir.z * len / 2; } });
          return ent;
        },
        fly(c, pos) {
          for (const rec of c.rifts || []) if (!rec.hit && flatD(pos, c.seamFrom) >= rec.d0) {
            rec.hit = c.t; play('sfx_044_pass', .8);
            spark(c, rec.P, 5, { colors: ['#ffffff', '#b08aff', '#160a28'], speed: 2, gravity: 0, life: .25, size: .07 });
            const S = c.seamFrom, D = rec.d0, mid = { x: S.x + c.seamDir.x * D * .5, y: S.y, z: S.z + c.seamDir.z * D * .5 };
            flat(c, tSeam(), mid, { w: .9, l: D, life: .7, rot: c.seamF + PI, fade: .5, upd: (e, k, dt, m) => { m.scale.x = .9 * (1 - k * .8); } });
            c.kit.shock(rec.P, { color: '#d8c0ff', r0: .2, r1: 1.1, life: .22 });
          }
        },
        contact(c, P, foe) {
          const Y = foe ? foe.pos.y + 1.1 : P.y;
          c.kit.flash({ x: P.x, y: Y, z: P.z }, { color: '#b08aff', r: 1.4, life: .2 });
          sprite(c, tTear(), { x: P.x, y: Y, z: P.z }, { size: 1.1, life: .25, rot: .3, fade: .6, upd: (e, k, dt, s) => { s.scale.set(1.1 * .55 * (1 - k), 1.1, 1); } });
          spark(c, { x: P.x, y: Y, z: P.z }, 6, { colors: ['#b08aff', '#160a28', '#ffffff'], speed: 2.6, gravity: 2, life: .35, size: .08 });
          play('sfx_044_hit');
        },
        impact(c, h, ctr, foes) {
          if (h.cond === 'others') { for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#d8c0ff', r: 1, life: .14 }); return; }
          // the ripple only answers a foe that was already slowed or rooted (Rift Shot's combo)
          const f = foes[0];
          if (!f || !(f.slowT > 0)) { c.primary = null; return; }
          flat(c, tRipple(), f.pos, { r: c.e.radius, life: .5, grow: .7, g0: .15, fade: .4, rot: c.seamF });
          c.kit.shock(f.pos, { color: '#b08aff', r0: .3, r1: c.e.radius, life: .35 });
          play('sfx_044_ripple', 1);
        },
      });
    },
    icon(d) {
      d.rect(1, 6, 6, 13, '#d8c0ff'); d.rect(2, 7, 4, 11, '#0a0414'); d.rect(13, 8, 4, 9, '#b08aff'); d.rect(14, 9, 2, 7, '#0a0414');
      d.line(3, 12, 22, 12, '#7a4ad8', 3); d.line(4, 12, 22, 12, '#ffffff'); d.poly([[19, 9], [23, 12], [19, 15]], '#ffffff');
      d.p(3, 9, '#ffffff'); d.p(4, 15, '#b08aff');
    },
    sfx: {
      sfx_044_tear: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 600], [.25, 2400]], a: .02, d: .25, v: .45, am: [40, .6] }); A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.3, 45]], a: .05, d: .3, v: .1, filt: ['lowpass', 400, 2] }); } },
      sfx_044_fly: { rv: .25, f(A, t) { A.tone(t, { w: 'square', fc: [[0, 220], [.4, 330]], d: .35, v: .05, filt: ['bandpass', 900, 3] }); A.nz(t, { type: 'bandpass', q: 3, f: 1600, d: .3, v: .2 }); } },
      sfx_044_pass: { rv: .3, gap: .05, f(A, t) { A.tone(t, { fc: [[0, 1400], [.08, 500]], d: .08, v: .1 }); A.nz(t, { type: 'highpass', f: 4000, d: .04, v: .2 }); } },
      sfx_044_hit: { rv: .3, f(A, t) { A.tone(t, { fc: [[0, 300], [.2, 80]], d: .2, v: .4 }); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 3000], [.2, 500]], d: .2, v: .4 }); } },
      sfx_044_ripple: { rv: .5, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 180], [.4, 360]], d: .4, v: .15, vib: [9, 60, 0] }); A.nz(t, { type: 'bandpass', q: 5, fc: [[0, 500], [.4, 2000]], d: .4, v: .2 }); } },
    },
  },

  // ---- Time Dilation: a bronze clock face opens under her with its hands racing, a clock halo over her head splits into
  //      offset echoes; while it lasts bronze echoes of her trail her steps and her cooldowns run 12% faster; at the end
  //      everything stops on one sharp tick
  skill_045: {
    run(c) {
      const p = c.p, b = c.e.buff, dur = b.dur, cam = () => c.g.skillFx?.camera;
      play('sfx_045_wind', 1);
      flat(c, tClock(), p.pos, { r: 1.6, life: 1.3, grow: .12, g0: .3, fade: .35, op: .9, follow: () => p.pos, spin: .4 });
      flat(c, tHands(), p.pos, { r: 1.1, life: 1.3, grow: .12, g0: .3, fade: .35, lift: .08, follow: () => p.pos, upd: (e, k, dt, m) => { m.rotation.z -= dt * (k < .6 ? 14 : 2); } });
      for (let j = -1; j <= 1; j++) sprite(c, tHalo(), p.pos, { size: .9, life: 1.1, op: j ? .55 : .95, fade: .4, upd: (e, k, dt, s) => {
        const C = cam(), P = behind(C, p.pos, .25, 2.35 + (p.lift || 0)); let rx = 1, rz = 0; if (C) { const v = new THREE.Vector3(); C.getWorldDirection(v); const n = Math.hypot(v.x, v.z) || 1; rx = v.z / n; rz = -v.x / n; }
        const spread = j * Math.min(1, e.t / .35) * .55; s.position.set(P.x + rx * spread, P.y, P.z + rz * spread); s.material.rotation = -e.t * (3 + j);
      } });
      runStd(c, {
        buffAt: .12, tail: dur + .15,
        buff(c) {
          if (!buffOn(c)) return;
          let echo = 0, done = false;
          c.kit.add(null, dur + .1, (e, k, dt) => {
            const on = buffOn(c);
            if (!on) { if (!done) { done = true; c.kit.shock(p.pos, { color: '#fff0c0', r0: .2, r1: 1.2, life: .18 }); play('sfx_045_stop', .9); } return false; }
            // +12% cooldown recovery: every running cooldown but this one's and an ultimate's ticks a further 12% (never below 0)
            const H = c.g.hero; for (const id in H.cds) if (id !== c.id && H.cds[id] > 0 && !SKILLS[id]?.ult) H.cds[id] = Math.max(0, H.cds[id] - dt * b.cdr);
            if ((echo -= dt) <= 0) { echo = .22; c.kit.afterimage(p.rig, { color: '#e8c070', op: .28, life: .32 }); }
          });
        },
      });
    },
    icon(d) {
      for (const [x, op] of [[6, '#6a4a20'], [9, '#a07838']]) d.ring(x, 12, 7, op);
      d.disk(14, 12, 8, '#e8c070'); d.disk(14, 12, 6.5, '#241a0c'); for (let i = 0; i < 4; i++) { const a = i * PI / 2; d.p(14 + Math.cos(a) * 5.5, 12 + Math.sin(a) * 5.5, '#fff0c0'); }
      d.line(14, 12, 14, 7, '#fff0c0'); d.line(14, 12, 18, 14, '#e8c070'); d.line(2, 21, 8, 21, '#e8c070'); d.line(4, 23, 12, 23, '#a07838');
    },
    sfx: {
      sfx_045_wind: { rv: .5, f(A, t) { for (let i = 0; i < 10; i++) A.tone(t + i * .045, { w: 'square', f: 2400 - i * 90, d: .02, v: .04 }); A.metal(t + .45, 1568, [1, 2.4, 3.9], [.4, .2, .1], [.9, .6, .4], .06); A.tone(t, { w: 'sine', fc: [[0, 300], [.5, 600]], a: .1, d: .4, v: .06, vib: [6, 30, 0] }); } },
      sfx_045_stop: { rv: .3, f(A, t) { A.tone(t, { w: 'square', f: 1800, d: .03, v: .08 }); A.metal(t, 784, [1, 2.4], [.3, .15], [.3, .2], .06); } },
    },
  },

  // ---- Wraith Dash: a raven-shaped shadow spreads its wings over her path and tears along it with her; each foe pierced sheds
  //      black feathers; she reappears with a violet crescent slash
  skill_046: {
    run(c) {
      const p = c.p; let start = null, raven = null, end = null;
      runStd(c, {
        dashStart(c) {
          start = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; const f = p.facing;
          play('sfx_046_wing', 1);
          raven = flat(c, tRaven(), p.pos, { r: 1.9, life: .75, rot: f + PI, op: .9, fade: .45, lift: .12, upd: (e, k, dt, m) => { const P = end || at(p, f, .9, 0); m.position.x = P.x; m.position.z = P.z; m.scale.x = 3.8 * (1 + .18 * Math.sin(e.t * 32)); if (end) m.scale.y = 3.8 * (1 - k * .3); } });
          flat(c, tTearStreak(), start, { w: 1.1, l: .2, life: .8, rot: f + PI, fade: .5, upd: (e, k, dt, m) => { const P = end || p.pos, dx = P.x - start.x, dz = P.z - start.z, D = Math.hypot(dx, dz); m.position.x = start.x + dx / 2; m.position.z = start.z + dz / 2; m.scale.y = Math.max(.2, D); m.scale.x = 1.1 * (1 - k * .6); } });
          c.kit.trail(() => (end ? null : { x: p.pos.x, y: p.pos.y + .7, z: p.pos.z }), { color: '#5a4a8a', size: .16, life: .4, dur: .6, every: .02, jitter: .3, rise: .4 });
        },
        dashEnd(c, pos) {
          end = { x: pos.x, y: pos.y, z: pos.z };
          bill(c, CRESC, CRESC_PAL, at(p, p.facing, .9, 1.1), { px: .14, depth: 1, outline: '#1a1030', rot: -.5 }, .3, (e, k, dt, grp) => { grp.scale.setScalar(.7 + k * .6); setOpacity(grp, 1 - k * k); });
          c.kit.shock(pos, { color: '#9a8ad0', r0: .3, r1: 1.8, life: .3 });
          spark(c, { x: pos.x, y: pos.y + .8, z: pos.z }, 10, { colors: ['#0e0a18', '#5a4a8a', '#2a2440'], speed: 2.5, gravity: 2, life: .6, size: .1 });
          play('sfx_046_slash', 1);
        },
        impact(c, h, ctr, foes) {
          for (const f of foes) {
            const P = { x: f.pos.x, y: f.pos.y + 1, z: f.pos.z };
            c.kit.flash(P, { color: '#9a8ad0', r: 1.2, life: .15 });
            c.kit.debris(P, { n: 5, colors: ['#0e0a18', '#2a2440', '#5a4a8a'], size: .11, speed: 2.2, up: 2.5, life: .9, gravity: 4 });
          }
          if (foes.length) { play('sfx_046_hit', .9); c.g.hitstop?.(.04); }
        },
      });
    },
    icon(d) {
      for (const s of [-1, 1]) d.poly([[12, 9], [12 + s * 11, 5], [12 + s * 10, 9], [12 + s * 11, 12], [12 + s * 4, 13]], '#0e0a18');
      d.poly([[10, 7], [12, 3], [14, 7], [14, 15], [12, 17], [10, 15]], '#0e0a18'); d.poly([[10, 15], [8, 21], [12, 19], [16, 21], [14, 15]], '#0e0a18');
      for (const s of [-1, 1]) d.line(12 + s * 3, 9, 12 + s * 10, 6, '#5a4a8a'); d.p(11, 5, '#9a8ad0');
      d.ring(18, 17, 6, '#f0e8ff', -PI * .4, PI * .5, 2);
    },
    sfx: {
      sfx_046_wing: { rv: .3, f(A, t) { for (let i = 0; i < 3; i++) A.nz(t + i * .09, { type: 'bandpass', q: 1, fc: [[0, 500], [.08, 1400]], a: .02, d: .07, v: .5 }); A.tone(t + .05, { w: 'sawtooth', fc: [[0, 1100], [.25, 700]], a: .02, d: .22, v: .05, filt: ['bandpass', 1400, 4], vib: [30, 80, 0] }); } },
      sfx_046_hit: { rv: .2, gap: .05, f(A, t) { A.nz(t, { type: 'highpass', f: 2200, d: .06, v: .45 }); A.tone(t, { fc: [[0, 400], [.08, 150]], d: .08, v: .25 }); } },
      sfx_046_slash: { rv: .35, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 4000], [.18, 900]], d: .18, v: .55 }); A.metal(t + .02, 622, [1, 2.7, 4.1], [.4, .3, .15], [.4, .3, .2], .09); } },
    },
  },

  // ---- Chimera's Venom: the chimera's three heads (lion, goat, serpent) rear over the foe, jaws snap shut on it; three venom
  //      coils (teal, acid gold, dark violet) wind down round it and a three-lobed splash marks the ground; each poison tick
  //      shows a different droplet pattern in turn (a teal ring, a gold triangle, a violet stream)
  skill_047: {
    run(c) {
      const p = c.p, COL = [['#2ad8c0', '#a8fff0'], ['#e0c020', '#fff0a0'], ['#9a3ad8', '#d0a0ff']];
      play('sfx_047_snarl', .9);
      const tgtPos = () => { const t = c.markTgt || c.tgt; return t && !t.dead ? t.pos : at(p, p.facing, 2, 0); };
      [tLion, tGoat, tSerp].forEach((tf, i) => sprite(c, tf(), at(p, p.facing, 1.5, 2.2), { size: .9, life: .55, fade: .3, upd: (e, k, dt, s) => {
        const T = tgtPos(), a = p.facing + (i - 1) * .9, lunge = e.t < .25 ? e.t / .25 : 1 - (e.t - .25) * 2, P = off(T, a + PI, .8 * (1 - lunge * .6)); s.position.set(P.x, T.y + 2.1 - lunge * .5, P.z); s.scale.setScalar(.6 + lunge * .4);
      } }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          const tg = foes[0], T = tg ? tg.pos : at(p, p.facing, 2, 0), hh = tg?.T?.height || 1.6;
          for (const s of [1, -1]) bill(c, JAW, JAW_PAL, { x: T.x, y: T.y + hh * .6 + s * .45, z: T.z }, { px: .1, depth: 2, outline: '#06201e', rot: s > 0 ? 0 : PI }, .28, (e, k, dt, grp) => { grp.position.y = T.y + hh * .6 + s * .45 * (1 - Math.min(1, e.t / .08)); setOpacity(grp, 1 - k * k); });
          c.kit.flash({ x: T.x, y: T.y + hh * .6, z: T.z }, { color: '#8fe05a', r: 1.3, life: .16 });
          flat(c, tSplash3(), T, { r: 1.2, life: 3, grow: .05, g0: .3, fade: .3, rot: p.facing });
          play('sfx_047_bite', 1.1); c.g.hitstop?.(.04);
          if (!tg) return;
          // three coils winding down round it
          COL.forEach(([col], i) => { const pt = { x: T.x, y: T.y + 2, z: T.z }; c.kit.add(null, .6, (e, k) => { const a = k * TAU * 1.5 + i * TAU / 3, r = .6 - k * .2; pt.x = tg.pos.x + Math.sin(a) * r; pt.z = tg.pos.z + Math.cos(a) * r; pt.y = tg.pos.y + 2.1 - k * 1.8; }); c.kit.trail(() => pt, { color: col, size: .1, life: .3, dur: .6, every: .015 }); });
          // the slow (only on a foe that already carried poison): a violet ring for its two seconds
          if (tg.slowT > 0 && c.core.statusOn(tg, 'poison').some((s) => s.id !== c.id || s.at < c.g.time - .05)) flat(c, tDrop('#9a3ad8'), tg.pos, { r: .9, life: 2, raw: true, op: .8, follow: () => (tg.dead ? null : tg.pos), spin: 1 });
          let left = -1, n = 0;
          c.kit.raw.add(null, 8, () => {
            const st = statusOf(c, tg, 'poison'); if (!st || tg.dead) return false;
            if (left >= 0 && st.left < left) {
              const [col, hi] = COL[n % 3], P0 = tg.pos, y = P0.y + hh * .9;
              if (n % 3 === 0) for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; spark(c, { x: P0.x + Math.sin(a) * .5, y, z: P0.z + Math.cos(a) * .5 }, 1, { colors: [col, hi], speed: .3, gravity: 6, life: .45, size: .1 }); }
              else if (n % 3 === 1) for (let j = 0; j < 3; j++) { const a = j / 3 * TAU + .5; spark(c, { x: P0.x + Math.sin(a) * .35, y: y + .3, z: P0.z + Math.cos(a) * .35 }, 2, { colors: [col, hi], speed: .2, gravity: 7, life: .5, size: .13 }); }
              else for (let j = 0; j < 4; j++) spark(c, { x: P0.x, y: y + .5 - j * .25, z: P0.z }, 1, { colors: [col, hi], speed: .1, gravity: 4, life: .4, size: .09 });
              flat(c, tDrop(col), P0, { r: .5, life: .4, raw: true, grow: .8, g0: .3, fade: .5 });
              n++;
            }
            left = st.left;
          });
        },
      });
    },
    icon(d) {
      d.poly([[2, 4], [22, 4], [20, 9], [4, 9]], '#2aa0a0'); d.poly([[4, 15], [20, 15], [22, 20], [2, 20]], '#2aa0a0');
      for (const x of [5, 9, 13, 17]) { d.poly([[x, 9], [x + 2, 9], [x + 1, 13]], '#ffffff'); d.poly([[x + 1, 15], [x + 3, 15], [x + 2, 11]], '#ffffff'); }
      d.disk(6, 22, 1.5, '#2ad8c0'); d.disk(12, 23, 1.5, '#e0c020'); d.disk(18, 22, 1.5, '#9a3ad8'); d.line(3, 5, 21, 5, '#ffcf5a');
    },
    sfx: {
      sfx_047_snarl: { rv: .25, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 140], [.3, 110]], a: .03, d: .25, v: .09, filt: ['lowpass', 700, 4], vib: [22, 60, 0] }); A.nz(t + .1, { type: 'highpass', f: 3800, a: .03, d: .2, v: .2, am: [26, .5] }); } },
      sfx_047_bite: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, f: 1800, d: .05, v: .7 }); A.tone(t, { fc: [[0, 260], [.1, 90]], d: .1, v: .45 }); A.nz(t + .06, { buf: 'pink', type: 'lowpass', fc: [[0, 1200], [.3, 400]], a: .02, d: .3, v: .3, am: [14, .7] }); } },
    },
  },

  // ---- Solar Bulwark: a miniature sun spins flat round her waist, settles as a radiant shield before her and a bright wave
  //      rolls off it (the cleanse); the shield holds while the barrier lasts, flashes as it drinks a blow, shatters when spent
  skill_048: {
    run(c) {
      const p = c.p, b = c.e.buff, dur = b.dur, g = c.g;
      play('sfx_048_spin', 1);
      flat(c, tSun(), p.pos, { r: 1.5, life: .42, y: p.pos.y + 1.05, lift: 0, fade: .25, upd: (e, k, dt, m) => { m.position.set(p.pos.x, p.pos.y + 1.05, p.pos.z); m.rotation.z += dt * 14; const r = 1.5 - k * .9; m.scale.set(r * 2, r * 2, 1); } });
      runStd(c, {
        buffAt: .3, tail: dur + .15,
        buff(c) {
          c.kit.shock(p.pos, { color: '#fff6c8', r0: .3, r1: 3, life: .35 }); c.kit.wall(p.pos, { color: '#ffe9a0', r0: .4, r1: 2.6, h: .6, layers: 3, life: .35 });
          play('sfx_048_set', 1.1);
          if (!buffOn(c)) return; // a stronger shield still holds (group 'shield': Titan Guard never stacks with it)
          // the cleanse: one minor slow off her (a snare of 50% or less; a boss's heavier hold stays)
          if (p.snareT > 0 && p.snare <= .5) { p.snareT = 0; p.snare = 0; c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#ffffff', r: 1.8, life: .2 }); g.floatAt?.(p.pos, L('טוהרה', 'Cleansed'), 'miss', 2.8); }
          // the barrier: 12% of her health, one at a time (a new one replaces the old), gone when spent or out of time
          const list = guards(g); for (let i = list.length - 1; i >= 0; i--) if (list[i].id === 'barrier') list.splice(i, 1);
          const H = g.hero, bar = { hp: H.maxHp * b.shield, max: H.maxHp * b.shield, broke: false };
          c.barrier = bar; g.floatAt?.(p.pos, L(`מחסום ${Math.round(bar.hp)}`, `Barrier ${Math.round(bar.hp)}`), 'miss', 2.6);
          let flashT = 0;
          list.push({ id: 'barrier', cast: c, until: g.time + dur, dead: () => bar.hp <= 0 || !buffOn(c),
            before(amount) {
              const eff = amount * (1 - (H.stats.guard || 0)) * (1 - Math.min(.9, H.temp?.ward || 0)); if (eff <= 0) return null;
              const take = Math.min(bar.hp, eff); bar.hp -= take; flashT = .15;
              if (bar.hp <= 0 && !bar.broke) { bar.broke = true; c.kit.debris({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { n: 6, colors: ['#ffcf5a', '#fff6c8', '#a86a1a'], size: .12, speed: 3, up: 3, life: .6 }); play('sfx_048_break', 1); }
              g.floatAt?.(p.pos, L(`נבלע ${Math.round(take)}`, `Absorbed ${Math.round(take)}`), 'miss', 2.3);
              if (take >= eff - 1e-6) return { swallow: 'blocked' };
              return { amount: amount * (1 - take / eff) };
            },
          });
          bill(c, SUNSHIELD, SUNSHIELD_PAL, at(p, p.facing, .7, 1.15), { px: .08, depth: 2, outline: '#3a2008', opacity: .85 }, dur, (e, k, dt, grp) => {
            if (bar.hp <= 0 || !buffOn(c)) return false;
            const P = at(p, p.facing, .7, 1.15 + (p.lift || 0)); grp.position.set(P.x, P.y, P.z);
            flashT = Math.max(0, flashT - dt); grp.scale.setScalar(Math.min(1, e.t / .12) * (1 + flashT * 2 + Math.sin(e.t * 5) * .03)); setOpacity(grp, .55 + .3 * (bar.hp / bar.max) + flashT * 2);
          });
          flat(c, tRays(), p.pos, { r: 1.1, life: dur, op: .55, follow: () => p.pos, spin: .8, fade: .05, upd: () => { if (bar.hp <= 0 || !buffOn(c)) return false; } });
        },
      });
    },
    icon(d) {
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; d.line(12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8, 12 + Math.cos(a) * 11, 12 + Math.sin(a) * 11, i % 2 ? '#ffb030' : '#ffe9a0'); }
      d.disk(12, 12, 7.5, '#a86a1a'); d.disk(12, 12, 6.5, '#ffcf5a'); d.disk(12, 12, 4.5, '#fff6c8'); d.ring(12, 12, 3, '#ffcf5a'); d.disk(12, 12, 1.2, '#ffffff');
    },
    sfx: {
      sfx_048_spin: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 800], [.4, 2400]], a: .05, d: .3, v: .3, am: [22, .6] }); A.tone(t, { w: 'triangle', fc: [[0, 440], [.4, 880]], a: .05, d: .3, v: .06 }); } },
      sfx_048_set: { rv: .8, f(A, t) { A.metal(t, 523, [1, 2.76, 5.4, 8.9], [.6, .4, .25, .1], [1.2, .9, .6, .4], .12); A.choir(t, [72, 76, 79], .02, .2, .6, .06); } },
      sfx_048_break: { rv: .5, f(A, t) { A.crk(t, .3, [500, 40], .4, 4000); A.metal(t, 1046, [1, 2.4, 3.9], [.4, .2, .1], [.3, .2, .1], .08); } },
    },
  },

  // ---- Moonfall Mine: a silver crescent glyph sinks out of the air to just over the ground, moonstone shards orbit it; once
  //      armed (0.8 s) the shards turn to point at the nearest foe; a foe stepping on it, or the 5-second fuse, collapses
  //      the light inward and it bursts
  skill_080: {
    run(c) {
      const e = c.e, h = e.hits[0], P = c.aimPoint(e.range), PLACE = h.at - e.arm, TRIG = Math.max(1.4, e.radius * .55);
      c.point = P; c.hooks = {};
      let armed = false, burst = false, fuseEv = null;
      const gy = c.kit.raw.ground(P.x, P.z, P.y);
      play('sfx_080_sink', .9);
      const glyph = flat(c, tGlyph(), P, { r: 1.3, life: PLACE + e.fuse + .4, y: gy + 1.8, lift: 0, fade: .02, op: .95, upd: (en, k, dt, m) => {
        const t = en.t; m.position.y = t < PLACE ? gy + 1.8 - 1.55 * ease(t / PLACE) : gy + .25 + Math.sin(t * 3) * .03;
        m.rotation.z += dt * (armed ? .4 : 1.2); if (burst) return false;
        m.material.opacity = armed ? .8 + .2 * Math.sin(t * 6) : .75;
      } });
      flat(c, tArmRing(), P, { r: e.radius, life: PLACE + e.fuse + .4, fade: .02, op: .7, upd: (en, k, dt, m) => {
        if (burst) return false; const q = clamp01((en.t - PLACE) / e.arm), r = e.radius * (en.t < PLACE ? .2 : .2 + .8 * ease(q)); m.scale.set(r * 2, r * 2, 1); m.rotation.z -= dt * .3; m.material.opacity = armed ? .45 : .7;
      } });
      // four moonstone shards orbit the glyph; armed, they point at the nearest foe
      const shards = [];
      for (let j = 0; j < 4; j++) shards.push(lay(c, MSHARD, MSHARD_PAL, P, { px: .07, depth: 2, outline: '#20283a' }, PLACE + e.fuse + .4, (en, k, dt, grp) => {
        if (burst) return false; const t = en.t, a = t * 1.6 + j * PI / 2, r = 1.15, y = (t < PLACE ? gy + 1.8 - 1.4 * ease(t / PLACE) : gy + .45) + Math.sin(t * 4 + j) * .05;
        grp.position.set(P.x + Math.sin(a) * r, y, P.z + Math.cos(a) * r);
        const foe = armed ? c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: 8, cap: 1, los: false })[0] : null;
        yawTo(grp, foe ? Math.atan2(foe.pos.x - grp.position.x, foe.pos.z - grp.position.z) : a);
      }));
      const doBurst = () => {
        if (burst) return; burst = true;
        if (fuseEv) { const i = c.events.indexOf(fuseEv); if (i >= 0) c.events.splice(i, 1); }
        play('sfx_080_collapse', 1);
        flat(c, tArmRing(), P, { r: e.radius, life: .14, op: 1, add: true, upd: (en, k, dt, m) => { const r = e.radius * (1 - k * .9); m.scale.set(r * 2, r * 2, 1); } });
        for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; spark(c, { x: P.x + Math.sin(a) * e.radius, y: gy + .4, z: P.z + Math.cos(a) * e.radius }, 2, { colors: ['#ffffff', '#c8d8f0'], speed: .3, gravity: 0, life: .2, size: .08 }); }
        c.at(c.t + .12, 'hit', () => {
          resolveHit(c, h, 0, null, true);
          c.kit.flash({ x: P.x, y: gy + .8, z: P.z }, { color: '#e8f0ff', r: 3, life: .26 });
          c.kit.shock(P, { color: '#e8f0ff', r0: .3, r1: e.radius + .3, life: .4 });
          c.kit.wall(P, { color: '#c8d8ff', r0: .3, r1: e.radius, h: .8, layers: 3, life: .4 });
          flat(c, tGlyph(), P, { r: 1.3, life: .6, add: true, upd: (en, k, dt, m) => { const r = 1.3 + k * 2.2; m.scale.set(r * 2, r * 2, 1); } });
          c.kit.debris({ x: P.x, y: gy + .4, z: P.z }, { n: 8, colors: ['#ffffff', '#c8d8f0', '#6a7aa0'], size: .13, speed: 4.5, up: 3.5, life: .7 });
          play('sfx_080_burst', 1.2); c.g.shake?.(.25);
          c.end = c.t + .7; // (it went off before its fuse: the cast ends with the burst)
        });
      };
      c.at(PLACE, 'launch', () => { c.kit.shock(P, { color: '#c8d8ff', r0: .2, r1: 1.4, life: .3 }); play('sfx_080_place', .8); });
      c.at(h.at, null, () => { armed = true; play('sfx_080_arm', .8); c.kit.shock(P, { color: '#ffffff', r0: .3, r1: TRIG, life: .25 }); });
      const fuseFn = () => doBurst(); c.at(PLACE + e.fuse, null, fuseFn); fuseEv = c.events.find((x) => x.fn === fuseFn);
      c.kit.add(null, PLACE + e.fuse + .2, () => { if (burst) return false; if (armed && c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: TRIG, cap: 1, los: { x: P.x, z: P.z } }).length) doBurst(); });
      c.finish(PLACE + e.fuse + .9);
    },
    icon(d) {
      d.ring(12, 18, 9, '#8a98b8'); d.ring(12, 18, 6, '#c8d8ff'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; d.p(12 + Math.cos(a) * 9, 18 + Math.sin(a) * 4.5, '#ffffff'); }
      d.disk(12, 8, 6.5, '#e8f0ff'); d.disk(15, 6, 5.5, '#160c2a'); d.p(9, 10, '#a8b8d8');
      d.poly([[3, 14], [5, 12], [6, 15]], '#c8d8f0'); d.poly([[21, 14], [19, 12], [18, 15]], '#c8d8f0');
    },
    sfx: {
      sfx_080_sink: { rv: .6, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 1200], [.5, 600]], a: .05, d: .45, v: .08, vib: [5, 20, 0] }); A.metal(t, 2093, [1, 2.4, 3.9], [.3, .15, .1], [.6, .4, .3], .04); } },
      sfx_080_place: { rv: .4, f(A, t) { A.tone(t, { fc: [[0, 300], [.15, 160]], d: .15, v: .2 }); A.nz(t, { type: 'bandpass', q: 3, f: 2000, d: .08, v: .15 }); } },
      sfx_080_arm: { rv: .5, f(A, t) { A.metal(t, 1568, [1, 2.4], [.4, .2], [.5, .3], .06); A.metal(t + .08, 2093, [1, 2.4], [.3, .15], [.4, .3], .05); } },
      sfx_080_collapse: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 400], [.12, 3000]], a: .1, d: .03, v: .4 }); A.tone(t, { w: 'triangle', fc: [[0, 200], [.12, 900]], d: .12, v: .12 }); } },
      sfx_080_burst: { rv: .7, duck: [.3, .8], f(A, t) { A.tone(t, { fc: [[0, 160], [.4, 50]], a: .002, d: .4, v: .7 }); A.nz(t, { type: 'highpass', f: 2500, d: .25, v: .5 }); A.metal(t, 1046, [1, 2.76, 5.4], [.5, .3, .2], [1, .7, .4], .1); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 5000], [.5, 400]], d: .5, v: .5 }); } },
    },
  },

  // ---- HYDRA'S BLACK SUN (ultimate III): the arena is marked and a black sun's shadow spreads on it; an eclipse blooms over
  //      the far side behind a many-headed hydra; three heads rise and breathe in turn, each its own shape: an ember fan, a
  //      winding venom river, a straight void beam ringed with squares; the heads draw together into a black-gold core over
  //      the centre, which bursts into scale-shaped shards; chaos smoulders on what it struck (capped)
  skill_092: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, HE = e.hits[0], CORE = e.hits[1].at, C = c.aimPoint(e.range), cam = c.g.skillFx?.camera;
      const cd = new THREE.Vector3(); if (cam) cam.getWorldDirection(cd); const n0 = Math.hypot(cd.x, cd.z) || 1, F = cam ? Math.atan2(cd.x / n0, cd.z / n0) : p.facing + PI;
      const gy = c.kit.raw.ground(C.x, C.z, C.y), END = e.dur + .4;
      p.inv = Math.max(p.inv || 0, HE.at + .1);
      play('sfx_092_omen', 1.15);
      c.kit.telegraph(C, { r: R, life: HE.at, color: '#ff5ad8' });
      flat(c, tShadow(), C, { r: R * .62, life: END, grow: .2, g0: .1, fade: .2, op: .85, spin: .05 });
      // the eclipse and the hydra behind it (beyond the centre as her camera looks, so they never cover her)
      const E = behind(cam, C, R * .75, 0);
      sprite(c, tEclipse(), { x: E.x, y: gy + 8, z: E.z }, { size: 7.5, life: END, fade: .15, order: 18, upd: (en, k, dt, s) => { const q = ease(clamp01(en.t / .9)); s.scale.setScalar(7.5 * (.3 + .7 * q) * (en.t > CORE && en.t < CORE + .25 ? 1.15 : 1)); s.material.rotation = en.t * .1; } });
      sprite(c, tHydra(), { x: E.x, y: gy + 4.2, z: E.z }, { size: 8.5, life: END, op: .92, fade: .2, order: 19, upd: (en, k, dt, s) => { const q = clamp01((en.t - .25) / .6); s.material.opacity = .92 * q * (k > .8 ? (1 - k) / .2 : 1); s.position.y = gy + 2.4 + 1.8 * ease(q); } });
      // the three attacking heads: at the far edge, left, centre and right
      const heads = [-.95, 0, .95].map((da, i) => {
        const H0 = off(C, F, R * (i === 1 ? .5 : .4)), base = off(H0, F + PI / 2, Math.tan(da) * R * .4 || 0);
        const rec = { base, i, pos: { ...base, y: gy } };
        rec.ent = bill(c, HHEAD, HPAL[i], { x: base.x, y: gy, z: base.z }, { px: .24, depth: 3, outline: '#06020a' }, CORE + .05, (en, k, dt, grp) => {
          const t = en.t, tb = HE.at + i * HE.every; let y = gy - 2 + 4.6 * ease(clamp01((t - .35 - i * .12) / .5)), P = base, sc = 1;
          if (t > tb - .15 && t < tb + .3) { const q = t < tb ? (t - tb + .15) / .15 : 1 - (t - tb) / .3; P = off(base, F + PI, q * 1.2); y += q * .4; }
          if (t > CORE - .6) { const q = ease(clamp01((t - (CORE - .6)) / .55)); P = { x: P.x + (C.x - P.x) * q, z: P.z + (C.z - P.z) * q }; y = y + (gy + 3.2 - y) * q; sc = 1 - q * .65; }
          grp.position.set(P.x, y, P.z); grp.scale.setScalar(sc); rec.pos = { x: P.x, y, z: P.z };
        });
        return rec;
      });
      // the core gathers over the centre as the heads converge
      c.at(CORE - .6, null, () => {
        play('sfx_092_gather', 1);
        c.kit.core({ x: C.x, y: gy + 3, z: C.z }, { color: '#ffcf5a', r: .2, life: .62, upd: (en, k) => en.obj.scale.setScalar(1 + k * 3) });
        sprite(c, tCore(), { x: C.x, y: gy + 3, z: C.z }, { size: .5, life: .62, fade: .05, upd: (en, k, dt, s) => s.scale.setScalar(.5 + k * 2.6) });
      });
      runStd(c, {
        tail: .9,
        impact(c, h, ctr, foes, i) {
          const g = c.g;
          if (h.phase === 'heads') {
            const hd = heads[i], B = hd.base, dx = C.x - B.x, dz = C.z - B.z, a = Math.atan2(dx, dz), Lg = R * 1.7;
            const mid = (len) => ({ x: B.x + Math.sin(a) * len / 2, y: gy, z: B.z + Math.cos(a) * len / 2 });
            c.kit.flash({ x: hd.pos.x, y: hd.pos.y, z: hd.pos.z }, { color: ['#ff8a3a', '#8fe05a', '#c080ff'][i], r: 2, life: .2 });
            if (i === 0) { // ember: a wide fan of flame tongues sweeping across
              flat(c, tFan(), mid(Lg), { w: Lg * .85, l: Lg, life: .75, rot: a + PI, fade: .45, op: .95, upd: (en, k, dt, m) => { const q = ease(clamp01(en.t / .2)), M = mid(Lg * q); m.scale.set(Lg * .85 * q, Lg * q, 1); m.position.x = M.x; m.position.z = M.z; m.rotation.z = a + PI + Math.sin(en.t * 6) * .12; } });
              for (let j = 0; j < 8; j++) spark(c, off(B, a + (j - 3.5) * .1, 3 + j * 1.6, 1), 3, { colors: ['#ffd24a', '#ff8a3a', '#c8401a'], speed: 2, gravity: -2, life: .5, size: .12 });
              c.kit.groundMark(C, { kind: 'scorch', r: 4, color: '#ff8a3a', life: 2.4, fade: .4 });
            } else if (i === 1) { // venom: a winding river
              flat(c, tWave(), mid(Lg), { w: 3.4, l: Lg, life: .8, rot: a + PI, fade: .45, upd: (en, k, dt, m) => { const q = ease(clamp01(en.t / .3)), M = mid(Lg * q); m.scale.set(3.4, Lg * q, 1); m.position.x = M.x; m.position.z = M.z; } });
              for (let j = 0; j < 7; j++) spark(c, off(B, a, 2 + j * 2.2, .4), 3, { colors: ['#8fe05a', '#d8ffb0', '#2a8a2a'], speed: 1.2, gravity: 4, life: .6, size: .12 });
              c.kit.groundMark(C, { kind: 'venom', r: 3.6, color: '#5ac040', life: 2.2, fade: .4 });
            } else { // void: a straight beam ringed with squares
              flat(c, tBeam(), mid(Lg), { w: 2.4, l: Lg, life: .7, rot: a + PI, fade: .4, add: true, upd: (en, k, dt, m) => { const q = ease(clamp01(en.t / .12)), M = mid(Lg * q); m.scale.set(2.4 * (1 + Math.sin(en.t * 40) * .08), Lg * q, 1); m.position.x = M.x; m.position.z = M.z; } });
              for (let j = 0; j < 5; j++) c.at(c.t + j * .05, null, () => c.kit.shock(off(B, a, 3 + j * 3), { color: '#c080ff', r0: .2, r1: 1.4, life: .3 }));
            }
            c.kit.shock(C, { color: ['#ff8a3a', '#8fe05a', '#c080ff'][i], r0: 1, r1: R, life: .45, opacity: .7 });
            g.shake?.(.3); play('sfx_092_breath' + i, 1.15);
          } else {
            g.shake?.(.85); g.hitstop?.(.12); g.flash?.(.1, '#ffe9a0');
            play('sfx_092_burst', 1.3); c.at(c.t + .45, null, () => play('sfx_092_tail', 1));
            c.kit.flash({ x: C.x, y: gy + 2.4, z: C.z }, { color: '#ffcf5a', r: 5, life: .3 });
            sprite(c, tCore(), { x: C.x, y: gy + 2.4, z: C.z }, { size: 2, life: .5, fade: .6, upd: (en, k, dt, s) => s.scale.setScalar(2 + k * 9) });
            c.kit.wall(C, { color: '#ff5ad8', r0: 1, r1: R, h: 1.5, layers: 4, life: .6 });
            c.kit.shock(C, { color: '#ffcf5a', r0: .6, r1: R * 1.05, life: .6 });
            c.at(c.t + .15, null, () => c.kit.shock(C, { color: '#c040ff', r0: .6, r1: R * .8, life: .5 }));
            flat(c, tScales(), C, { r: 2, life: 1.4, fade: .45, upd: (en, k, dt, m) => { const r = 2 + ease(clamp01(en.t / .5)) * (R - 3); m.scale.set(r * 2, r * 2, 1); m.rotation.z += dt * .5; } });
            for (let j = 0; j < 10; j++) { const a = j / 10 * TAU, sp = 9 + (j % 3) * 2; lay(c, SCALE, SCALE_PAL, { x: C.x, y: gy + 2, z: C.z }, { px: .12, depth: 2, outline: '#06020a', yaw: a }, .9, (en, k, dt, grp) => { const t = en.t; grp.position.set(C.x + Math.sin(a) * sp * t * (1 - t * .4), gy + 2 + 3 * t - 9 * t * t, C.z + Math.cos(a) * sp * t * (1 - t * .4)); if (grp.position.y < gy + .2) grp.position.y = gy + .2; grp.rotation.z = t * 8; setOpacity(grp, k > .7 ? (1 - k) / .3 : 1); }); }
            c.kit.debris({ x: C.x, y: gy + 1.5, z: C.z }, { n: 8, colors: ['#1a0a06', '#e0a020', '#c040ff'], size: .2, speed: 6, up: 5, life: 1.1 });
          }
        },
      });
    },
    icon(d) {
      d.disk(12, 9, 8, '#ffcf5a'); d.disk(12, 9, 6.5, '#06020a'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; d.p(12 + Math.cos(a) * 9.5, 9 + Math.sin(a) * 9.5, '#ffb030'); }
      [['#ff8a3a', 4], ['#8fe05a', 12], ['#c080ff', 20]].forEach(([col, x]) => { d.line(x, 23, x + (12 - x) * .2, 14, '#1a0826', 3); d.disk(x + (12 - x) * .25, 13, 2, col); });
    },
    sfx: {
      sfx_092_omen: { rv: .7, duck: [.3, 1.4], f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.9, 41]], a: .3, h: .4, d: .4, v: .15, filt: ['lowpass', 500, 2] }); A.choir(t + .1, [41, 48, 53, 56], .4, .5, .5, .14); A.nz(t + .3, { type: 'highpass', f: 3500, a: .2, h: .2, d: .3, v: .15, am: [20, .6] }); } },
      sfx_092_breath0: { rv: .5, gap: .1, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 600], [.15, 4000], [.6, 800]], a: .05, d: .5, v: .9 }); A.crk(t, .6, [60, 160], .3, 3000); A.tone(t, { w: 'sawtooth', fc: [[0, 120], [.5, 80]], a: .05, d: .4, v: .1, filt: ['lowpass', 600, 3] }); } },
      sfx_092_breath1: { rv: .5, gap: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 900], [.5, 500]], a: .04, d: .5, v: .5, am: [16, .7] }); A.tone(t, { w: 'sine', fc: [[0, 400], [.5, 260]], d: .5, v: .1, vib: [11, 120, 0] }); } },
      sfx_092_breath2: { rv: .6, gap: .1, f(A, t) { A.tone(t, { w: 'square', fc: [[0, 110], [.5, 55]], a: .02, d: .5, v: .1, filt: ['lowpass', 900, 5] }); A.nz(t, { type: 'bandpass', q: 6, fc: [[0, 3000], [.5, 700]], d: .5, v: .3 }); A.tone(t, { w: 'sine', fc: [[0, 1600], [.4, 1900]], d: .4, v: .04 }); } },
      sfx_092_gather: { rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 300], [.6, 2500]], a: .5, d: .1, v: .4 }); A.tone(t, { w: 'triangle', fc: [[0, 110], [.6, 440]], a: .5, d: .1, v: .1 }); } },
      sfx_092_burst: { rv: .6, duck: [.5, 2], f(A, t) { A.tone(t, { fc: [[0, 65], [1.1, 24]], a: .002, d: 1.2, v: 1 }); A.nz(t, { type: 'highpass', f: 1500, d: .07, v: .8 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 3000], [1, 120]], a: .003, d: 1, v: 1.3 }); A.wobble(r.g2, t, 1, .08, .1); A.crk(t + .02, .8, [120, 8], .4, 2500, 'bandpass', 1); A.metal(t + .03, 174.6, [1, 2.76, 5.4], [.5, .3, .2], [1.8, 1.2, .8], .12); } },
      sfx_092_tail: { rv: .9, f(A, t) { A.choir(t, [41, 48, 53], .1, .4, 1.6, .09); A.metal(t, 116.5, [1, 2.4, 3.9], [.4, .3, .2], [2.6, 2, 1.4], .08); } },
    },
  },
};
