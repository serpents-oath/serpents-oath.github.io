// Skill rework (v31), segment 5 pack (levels 106-130, ultimate II Celestial Spearfall): the authored look, sound and icon
// of skill_025-030, side skill_077 and the ultimate skill_089. Mechanics come from the data (js/skilldata/seg05.js) through
// runStd; the local helpers (ground planes, sprites, flat voxels, beams, the hero ward) live in seg04.js.
import * as THREE from '../three.module.min.js';
import { runStd } from '../skillstd.js';
import { voxel, setOpacity, pixTex as pixTexRaw } from '../skillkit.js';
import { PI, play, V3, at, ptAt, spark, tex, flat, spr, lay, bill, glowMat, segMesh, setSeg, bolt, onBone, wardHero, WARD, holds, replaceOlder, alive } from './seg04.js';

const flatD = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.userData.cached = true;

// ------------------------------------------------------------------------------------------------ masks
// Poseidon's barb: a trident head of water (pointing +x)
const BARB = [
  '.......WW...',
  '......WTTW..',
  'FFFFFFTTDTTW',
  'FWWTTTTTTTTT',
  'FFFFFFTTDTTW',
  '......WTTW..',
  '.......WW...',
];
const BARB_PAL = { W: '#e8ffff', T: '#3ad8d0', D: '#0a6a7a', F: '#8af0ff' };
// the arcane comet: a faceted gem
const GEM = [
  '....W....',
  '...WLL...',
  '..WLLMM..',
  '.WLLMMMD.',
  'WLLMMMDDD',
  '.LMMMDDD.',
  '..MMDDD..',
  '...DDD...',
  '....D....',
];
const GEM_PAL = { W: '#ffffff', L: '#e0b8ff', M: '#a060ff', D: '#5a2aa8' };
// a fragment of the comet: a triangle shard
const SHARD = ['W....', 'LL...', 'LMM..', 'MMMD.', 'MMDDD'];
// Iron Colossus: a stone pauldron plate with a rune slot
const PLATE = [
  '.DDDDDD.',
  'DSSLLSSD',
  'DSLRRLSD',
  'DSLRRLSD',
  'DSSLLSSD',
  '.DSSSSD.',
];
const PLATE_PAL = { D: '#23272e', S: '#5e6672', L: '#a8b2bf', R: '#3a3028' };
const PLATE_LIT = { D: '#23272e', S: '#5e6672', L: '#a8b2bf', R: '#ffcf5a' };
// Iron Colossus ground bulwark: an iron octagon frame, rivets, four rune slots
const T_BULWARK = () => tex('ironbulwark', 64, (q) => {
  const O = (r, a) => [32 + Math.cos(a) * r, 32 + Math.sin(a) * r];
  for (let w = 0; w < 4; w++) for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * PI * 2, b = (i + 1.5) / 8 * PI * 2, [x0, y0] = O(29 - w, a), [x1, y1] = O(29 - w, b); q.line(x0, y0, x1, y1, w === 0 ? '#1a1d22' : w === 3 ? '#2a2e36' : '#7a8490'); }
  for (let i = 0; i < 8; i++) { const [x, y] = O(26.5, (i + .5) / 8 * PI * 2); q.disk(x, y, 1.3, '#d8dee6'); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2, [x0, y0] = O(9, a), [x1, y1] = O(22, a); q.line(x0, y0, x1, y1, '#3a3f48', 3); q.line(x0, y0, x1, y1, '#ffcf5a'); }
  q.ring(32, 32, 8, '#7a8490', 2);
});
// an ice prism (front view, tall)
const PRISM = [
  '..W..',
  '.WLW.',
  '.WLB.',
  'WLLLB',
  'WLLBB',
  'WLLBB',
  'WLLBB',
  'WLBBB',
  'WLBBB',
  'DDDDD',
];
const PRISM_PAL = { W: '#ffffff', L: '#bff0ff', B: '#6ac0e8', D: '#3a7aa8' };
// an Elysian feather (pointing +x)
const FEATHER = [
  '..GG.......',
  '.GWWG......',
  'GWWWWWWWWG.',
  'QWWWWWWWWWG',
  'GWWWWWWWWG.',
  '.GWWG......',
  '..GG.......',
];
const FEATHER_PAL = { G: '#ffcf5a', W: '#fff8e8', Q: '#c89a3a' };
// a celestial spear (pointing +x): gold shaft, a long white-gold head
const SPEAR = [
  '..................WW.....',
  'GGGGDGGGGGGGGGGGHWWWWW...',
  'GYYYDYYYYYYYYYYYHWWWWWWWW',
  'GGGGDGGGGGGGGGGGHWWWWW...',
  '..................WW.....',
];
const SPEAR_PAL = { G: '#c8902a', Y: '#ffe9a0', D: '#7a5018', H: '#ffcf4a', W: '#ffffff' };

// ------------------------------------------------------------------------------------------------ textures
const T_FOAM = () => tex('foamswirl', 32, (q) => { for (let i = 0; i < 90; i++) { const t = i / 90, a = t * PI * 3.2, r = 2 + t * 13; q.p(16 + Math.cos(a) * r, 16 + Math.sin(a) * r, t < .5 ? '#ffffff' : '#8af0ff'); } q.ring(16, 16, 15, '#3ad8d0'); });
const T_HEX = () => tex('voidhex', 64, (q) => {
  const pt = (i, r) => [32 + Math.cos(i * PI / 3 + PI / 6) * r, 32 + Math.sin(i * PI / 3 + PI / 6) * r];
  for (let i = 0; i < 6; i++) { const [a, b] = pt(i, 30), [c, d] = pt(i + 1, 30); q.line(a, b, c, d, '#e0b8ff', 2); const [e, f] = pt(i, 18), [g, h] = pt(i + 2, 18); q.line(e, f, g, h, '#a060ff'); }
  q.ring(32, 32, 10, '#ffffff'); q.disk(32, 32, 4, '#a060ff');
});
const T_RUNERING = () => tex('arcanering', 48, (q) => { q.ring(24, 24, 23, '#e0b8ff'); q.ring(24, 24, 20, '#a060ff'); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; q.disk(24 + Math.cos(a) * 21.5, 24 + Math.sin(a) * 21.5, 1.5, '#ffffff'); q.line(24 + Math.cos(a + .2) * 16, 24 + Math.sin(a + .2) * 16, 24 + Math.cos(a + .2) * 19, 24 + Math.sin(a + .2) * 19, '#e0b8ff'); } });
// the cinder fissure (along x): a jagged dark crack with an orange-white core
const T_FISSURE = () => pixTexLong('cinder', 128, 16, (P) => {
  let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); let y = 8;
  for (let x = 0; x < 128; x++) { y += (r() - .5) * 1.6; y = Math.max(4, Math.min(11, y)); const w = 2 + (x % 9 < 4 ? 1 : 0); for (let k = -w - 1; k <= w + 1; k++) P(x, Math.round(y + k), Math.abs(k) > w ? '#1a0c08' : Math.abs(k) === w ? '#c8401a' : Math.abs(k) >= w - 1 ? '#ff8a2a' : '#fff2b0'); if (r() < .12) P(x, Math.round(y + (r() < .5 ? -w - 2 : w + 2)), '#ff6a1a'); }
});
function pixTexLong(key, w, h, draw) { return pixTexRaw('sk2:' + key, w, h, (x) => draw((X, Y, c) => { x.fillStyle = c; x.fillRect(X, Y, 1, 1); })); }
// the frost warning: a hexagonal frost flower
const T_FROST = () => tex('frostflower', 96, (q) => {
  q.ring(48, 48, 46, '#bff0ff', 2); q.ring(48, 48, 41, '#6ac0e8');
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2, c = Math.cos(a), s = Math.sin(a); q.line(48, 48, 48 + c * 40, 48 + s * 40, '#ffffff', 2);
    for (let k = 1; k <= 3; k++) { const d = k * 10, L = 12 - k * 2.5; for (const sg of [-1, 1]) { const b = a + sg * .9; q.line(48 + c * d, 48 + s * d, 48 + c * d + Math.cos(b) * L, 48 + s * d + Math.sin(b) * L, '#bff0ff'); } }
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6, b = a + PI / 3; q.line(48 + Math.cos(a) * 22, 48 + Math.sin(a) * 22, 48 + Math.cos(b) * 22, 48 + Math.sin(b) * 22, '#8ad8f8'); }
});
const T_ICEDISK = () => tex('icedisk', 32, (q) => { for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, b = a + PI / 3; q.line(16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14, 16 + Math.cos(b) * 14, 16 + Math.sin(b) * 14, '#ffffff', 2); q.line(16, 16, 16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14, '#8ad8f8'); } });
// the sacred spiral: a bronze arc (a quarter turn, widening), for each blow
const T_ARC = () => tex('bronzearc', 64, (q) => { for (let i = 0; i < 160; i++) { const t = i / 160, a = -PI / 2 + t * PI * .7, r = 22 + t * 8; for (let w = 0; w < 1 + t * 4; w++) q.p(32 + Math.cos(a) * (r + w), 32 + Math.sin(a) * (r + w), w < 1 ? '#fff2c8' : w < 3 ? '#e8b060' : '#a86a2a'); } });
const T_SPIRALB = () => tex('bronzespiral', 96, (q) => { for (let i = 0; i < 420; i++) { const t = i / 420, a = t * PI * 4, r = 6 + t * 40; q.p(48 + Math.cos(a) * r, 48 + Math.sin(a) * r, t > .75 ? '#fff2c8' : '#e8b060'); q.p(48 + Math.cos(a) * (r + 1), 48 + Math.sin(a) * (r + 1), '#a86a2a'); } });
// wings (a faint silhouette over her shoulders: one wing, mirrored for the other)
const WING = [
  '.........GGG',
  '.......GGWWG',
  '.....GGWWWWG',
  '...GGWWWWWG.',
  '..GWWWWWWG..',
  '.GWWWWWGG...',
  'GWWWWGG.....',
  'GWWGG.......',
  'GG..........',
];
const WING_PAL = { G: '#ffcf5a', W: '#fff8e0' };
// Elysian Mantle: a laurel wreath under her, and the wide wing-print stamped on the ground when it opens
const T_LAUREL = () => tex('laurel', 64, (q) => {
  q.ring(32, 32, 22, '#c89a3a');
  for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2, x = 32 + Math.cos(a) * 22, y = 32 + Math.sin(a) * 22, o = i % 2 ? 1 : -1;
    for (let k = 1; k <= 5; k++) { const b = a + PI / 2 * .9, lx = x + Math.cos(b) * k * .9 + Math.cos(a) * o * k * .8, ly = y + Math.sin(b) * k * .9 + Math.sin(a) * o * k * .8; q.p(lx, ly, k < 3 ? '#fff2c0' : '#b8d878'); q.p(lx + .6, ly, '#7a9a3a'); } }
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; q.disk(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22, 1.8, '#ffffff'); }
});
const T_WINGPRINT = () => tex('wingprint', 96, (q) => {
  for (const s of [-1, 1]) for (let f = 0; f < 9; f++) {
    const a = PI / 2 + s * (.25 + f * .17), L = 20 + f * 2.6 - (f > 6 ? (f - 6) * 6 : 0);
    for (let k = 0; k < L; k++) { const x = 48 + s * 4 + Math.cos(a - PI) * -k * s * 0 + s * Math.sin(a) * 0, X = 48 + s * 5 + s * Math.abs(Math.cos(a)) * k * 1.6, Y = 58 - Math.sin(a) * k * 1.1 + f * 1.2; q.p(X, Y, k > L - 4 ? '#ffffff' : f % 2 ? '#fff2c0' : '#ffcf5a'); if (k % 3 === 0) q.p(X, Y + 1, '#c89a3a'); }
  }
  q.disk(48, 58, 3, '#ffffff');
});
// the astrolabe: two rings (outer with zodiac ticks; inner with a star)
const T_ASTRO_A = () => tex('astroA', 128, (q) => {
  q.ring(64, 64, 63, '#ffe9a0', 2); q.ring(64, 64, 57, '#c8902a', 1); q.ring(64, 64, 54, '#ffe9a0', 1);
  for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, L = i % 4 ? 3 : 6; q.line(64 + Math.cos(a) * 57, 64 + Math.sin(a) * 57, 64 + Math.cos(a) * (57 + L), 64 + Math.sin(a) * (57 + L), '#ffffff'); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2 + .13; q.disk(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50, 1.6, '#bfd8ff'); }
});
const T_ASTRO_B = () => tex('astroB', 128, (q) => {
  q.ring(64, 64, 44, '#ffe9a0', 2); q.ring(64, 64, 40, '#c8902a');
  const pt = (i) => [64 + Math.cos(i * PI * 2 / 7 - PI / 2) * 38, 64 + Math.sin(i * PI * 2 / 7 - PI / 2) * 38];
  for (let i = 0; i < 7; i++) { const [a, b] = pt(i), [c, d] = pt(i + 3); q.line(a, b, c, d, '#fff2c0'); q.disk(a, b, 2.2, '#ffffff'); }
  q.ring(64, 64, 8, '#ffffff', 2); q.line(64, 22, 64, 106, '#c8902a'); q.line(22, 64, 106, 64, '#c8902a');
});
// the ground star map: a heptagram and a boundary
const T_STARMAP = () => tex('starmap', 128, (q) => {
  q.ring(64, 64, 63, '#ffe9a0', 1); q.ring(64, 64, 61, '#c8902a', 1);
  const pt = (i, r) => [64 + Math.cos(i * PI * 2 / 7 - PI / 2) * r, 64 + Math.sin(i * PI * 2 / 7 - PI / 2) * r];
  for (let i = 0; i < 7; i++) { const [a, b] = pt(i, 16), [c, d] = pt(i + 3, 16); q.line(a, b, c, d, '#fff2c0'); }
  for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2; q.p(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58, '#ffffff'); }
  for (let i = 0; i < 7; i++) { const [a, b] = pt(i, 40); q.disk(a, b, 1.5, '#bfd8ff'); }
});
// a spear's floor marker: a small ring with a cross
const T_MARK = () => tex('spearmark', 32, (q) => { q.ring(16, 16, 14, '#ffe9a0', 2); q.line(16, 3, 16, 29, '#ffffff'); q.line(3, 16, 29, 16, '#ffffff'); q.disk(16, 16, 3, '#ffcf4a'); });
// the impact star (each spear's own ground shape)
const T_STARCRACK = () => tex('starcrack', 64, (q) => { for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, L = i % 2 ? 16 : 30; q.line(32, 32, 32 + Math.cos(a) * L, 32 + Math.sin(a) * L, i % 2 ? '#ffe9a0' : '#ffffff', i % 2 ? 1 : 2); } q.disk(32, 32, 5, '#fff2c0'); q.ring(32, 32, 9, '#c8902a'); });
// the final ring of lightning veins (radial branching)
const T_VEINRING = () => tex('lightveins', 128, (q) => {
  let s = 31; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 18; i++) {
    let a = i / 18 * PI * 2, d = 14; let X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d;
    while (d < 62) { a += (r() - .5) * .45; X += Math.cos(a) * 1.4; Y += Math.sin(a) * 1.4; d = Math.hypot(X - 64, Y - 64); q.p(X, Y, d < 30 ? '#ffffff' : '#9fd8ff'); q.p(X + 1, Y, '#4a8ad8'); if (r() < .05) { let b = a + (r() < .5 ? .8 : -.8), x2 = X, y2 = Y; for (let j = 0; j < 8; j++) { b += (r() - .5) * .4; x2 += Math.cos(b); y2 += Math.sin(b); q.p(x2, y2, '#9fd8ff'); } } }
  }
  q.ring(64, 64, 63, '#9fd8ff', 1); q.ring(64, 64, 13, '#ffffff', 2);
});

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Poseidon's Hook: water swirls into a turquoise trident barb that shoots out on a curved tether of water; it
  //      splashes on the foe and drags it in, foam spirals marking the wake
  skill_025: {
    run(c) {
      const p = c.p; let barb = null, hooked = null;
      play('sfx_025_form', 1);
      spr(c, T_FOAM(), at(p, p.facing, .7, 1.25), .3, .32, (en, k) => { en.obj.material.rotation = -en.t * 14; en.obj.scale.setScalar(.3 + k * .7); const P = at(p, p.facing, .7, 1.25); en.obj.position.set(P.x, P.y, P.z); });
      // the tether: water cubes on a curve from her hand to the barb (or the hooked foe while it is dragged in)
      const N = 16, tether = new THREE.Group(), mats = [glowMat('#8af0ff', .9, false), glowMat('#3ad8d0', .9, false)];
      for (let i = 0; i < N; i++) { const m = new THREE.Mesh(BOX, mats[i % 2]); m.scale.setScalar(.11); tether.add(m); }
      let side = Math.random() < .5 ? 1 : -1, tEnd = 99;
      const te = c.kit.add(tether, 1.6, (en) => {
        const A = at(p, p.facing, .45, 1.15), B = hooked && !hooked.dead ? { x: hooked.pos.x, y: hooked.pos.y + .9, z: hooked.pos.z } : barb && !barb.dead ? barb.obj.position : null;
        if (!B || en.t > tEnd) { tether.visible = false; return en.t < tEnd + .05 || !!B; }
        tether.visible = true; const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, bow = Math.min(1.4, L * .15) * side;
        tether.children.forEach((m, i) => { const s = (i + 1) / (N + 1), w = Math.sin(s * PI) * bow; m.position.set(A.x + dx * s + nx * w, A.y + (B.y - A.y) * s + Math.sin(s * PI) * .3, A.z + dz * s + nz * w); m.rotation.y = en.t * 6 + i; });
      });
      runStd(c, {
        launch(c, from, dir) {
          play('sfx_025_shoot', 1);
          barb = lay(c, BARB, BARB_PAL, from, { px: .085, depth: 2, outline: '#06303a', yaw: Math.atan2(dir.x, dir.z) }, 2);
          c.kit.trail(() => (barb.dead ? null : barb.obj.position), { color: '#8af0ff', size: .1, life: .25, dur: 1, every: .02, jitter: .08 });
          return barb;
        },
        contact(c, P, foe) {
          c.kit.flash(P, { color: '#8af0ff', r: 1.3, life: .18 });
          c.kit.shock(P, { color: '#3ad8d0', r0: .2, r1: 1.4, life: .35 });
          c.kit.debris(P, { n: 7, colors: ['#ffffff', '#8af0ff', '#3ad8d0'], size: .1, speed: 3, up: 4, life: .6 });
          play('sfx_025_splash', 1.1);
          if (!foe) { tEnd = c.t + .05; return; }
          hooked = foe; tEnd = c.t + .55; play('sfx_025_reel', 1);
          // the wake: foam spirals left on the ground where the foe is dragged
          let last = null;
          c.kit.add(null, .6, () => { if (foe.dead) return false; const Q = foe.pos; if (!last || flatD(last, Q) > .45) { last = { x: Q.x, z: Q.z }; flat(c, T_FOAM(), { x: Q.x, y: Q.y, z: Q.z }, { r: .55, lift: .07 }, .9, (en, k) => { en.obj.rotation.z += .12; en.obj.material.opacity = (1 - k) * .9; en.obj.scale.setScalar(1.1 * (1 + k * .6)); }).launched = true; } }).launched = true;
        },
      });
      te.launched = true;
    },
    icon(d) {
      d.ring(7, 18, 6, '#3ad8d0', PI * 1.1, PI * 2.3, 2); d.line(10, 13, 18, 6, '#8af0ff', 2);
      d.line(15, 9, 22, 2, '#e8ffff', 2); d.line(14, 4, 19, 4, '#3ad8d0', 2); d.line(20, 9, 20, 4, '#3ad8d0', 2); d.poly([[19, 1], [23, 1], [23, 5]], '#ffffff');
      for (const [x, y] of [[3, 22], [6, 21], [12, 20]]) d.p(x, y, '#8af0ff');
    },
    sfx: {
      sfx_025_form: { rv: .3, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 400], [.3, 1800]], a: .05, d: .25, v: .35 }); A.tone(t, { fc: [[0, 300], [.3, 600]], a: .05, d: .25, v: .05, am: [12, .4] }); } },
      sfx_025_shoot: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 900], [.25, 3200]], a: .01, d: .25, v: .4 }); A.tone(t, { fc: [[0, 500], [.2, 1100]], d: .2, v: .05 }); } },
      sfx_025_splash: { rv: .35, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 3200], [.3, 500]], a: .002, d: .3, v: .7 }); A.crinkle(t, .25, .3, 3500, 1.5); A.tone(t, { fc: [[0, 700], [.1, 300]], d: .1, v: .1 }); } },
      sfx_025_reel: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2600], [.45, 900]], a: .02, d: .4, v: .25, am: [26, .5] }); } },
    },
  },

  // ---- Arcane Comet: three nested rune rings turn at her hand and fold into a faceted purple gem that drifts out slowly,
  //      a twin-strand rotating tail behind it; the direct hit bursts into six geometric shards on a hexagram; the foes
  //      around get small lilac sparks of their own (the splash, visibly different)
  skill_026: {
    run(c) {
      const p = c.p, e = c.e;
      play('sfx_026_runes', 1);
      for (let i = 0; i < 3; i++) spr(c, T_RUNERING(), at(p, p.facing, .7, 1.25), .5, .42, (en, k) => { const P = at(p, p.facing, .7, 1.25); en.obj.position.set(P.x, P.y, P.z); en.obj.material.rotation = (i % 2 ? -1 : 1) * en.t * (6 + i * 3); en.obj.scale.setScalar((1.4 - i * .35) * (1 - k * .75)); en.obj.material.opacity = k < .8 ? 1 : (1 - k) * 5; });
      runStd(c, {
        launch(c, from, dir) {
          play('sfx_026_fly', 1);
          const gem = voxel(GEM, GEM_PAL, { px: .075, depth: 3, outline: '#1a0838' }); gem.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(gem, 2.2, (en, k, dt, cam) => { gem.rotation.y += dt * 5; gem.rotation.x += dt * 3; });
          // the tail: two strands of cubes wound round its path
          const tail = new THREE.Group(), mats = [glowMat('#e0b8ff', .9), glowMat('#7a3ad8', .9)], hist = [];
          for (let i = 0; i < 20; i++) { const m = new THREE.Mesh(BOX, mats[i % 2]); m.scale.setScalar(.09); tail.add(m); }
          c.kit.add(tail, 2.2, (en) => {
            if (ent.dead) return false;
            hist.unshift(gem.position.clone()); if (hist.length > 24) hist.pop();
            tail.children.forEach((m, i) => { const h = hist[Math.min(hist.length - 1, (i >> 1) * 2 + 1)]; if (!h) { m.visible = false; return; } m.visible = true; const a = en.t * 14 + (i % 2) * PI + i * .3, r = .12 + i * .012; m.position.set(h.x + Math.sin(a) * r * dir.z, h.y + Math.cos(a) * r, h.z - Math.sin(a) * r * dir.x); m.scale.setScalar(.1 * (1 - i / 24)); });
          });
          return ent;
        },
        contact(c, P, foe) {
          if (!foe) { c.kit.flash(P, { color: '#a060ff', r: 1.2, life: .2 }); c.kit.debris(P, { n: 4, colors: ['#a060ff', '#e0b8ff'], size: .1, speed: 2, up: 2, life: .5 }); play('sfx_026_burst', .8); return; }
          const Q = { x: foe.pos.x, y: foe.pos.y + 1, z: foe.pos.z };
          c.kit.flash(Q, { color: '#c890ff', r: 2.4, life: .24 });
          flat(c, T_HEX(), foe.pos, { r: 1.7, lift: .07 }, 1.1, (en, k) => { en.obj.rotation.z += .03; en.obj.material.opacity = k < .5 ? 1 : (1 - k) * 2; en.obj.scale.setScalar(3.4 * (.6 + .4 * Math.min(1, en.t / .15))); });
          // six geometric shards flying out flat
          for (let i = 0; i < 6; i++) {
            const a = i / 6 * PI * 2;
            lay(c, SHARD, GEM_PAL, Q, { px: .1, depth: 1, outline: '#1a0838', yaw: a }, .6, (en, k) => { const d = .3 + k * 2.6; en.obj.position.set(Q.x + Math.sin(a) * d, Q.y - k * .7, Q.z + Math.cos(a) * d); en.obj.rotation.y = a - PI / 2 + en.t * 8; setOpacity(en.obj.userData.inner, k < .7 ? 1 : (1 - k) / .3); });
          }
          c.kit.shock(foe.pos, { color: '#a060ff', r0: .3, r1: e.radius, life: .35 });
          play('sfx_026_burst', 1.2); c.g.shake?.(.2); c.g.hitstop?.(.05);
        },
        impact(c, h, P, foes) {
          if (h.cond !== 'others') return;
          for (const f of foes) { spark(c, { x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, 6, { colors: ['#e0b8ff', '#ffffff'], speed: 2.4, gravity: 2, life: .35, size: .08 }); c.kit.shock(f.pos, { color: '#e0b8ff', r0: .1, r1: .8, life: .25 }); }
        },
      });
    },
    icon(d) {
      for (let i = 0; i < 8; i++) { const t = i / 8; d.disk(4 + t * 10, 20 - t * 10 + Math.sin(t * 9) * 1.5, 1.2 + t * .6, i % 2 ? '#7a3ad8' : '#e0b8ff'); }
      d.poly([[17, 2], [22, 7], [17, 13], [12, 7]], '#a060ff'); d.poly([[17, 2], [22, 7], [17, 7]], '#e0b8ff'); d.poly([[12, 7], [17, 13], [17, 7]], '#5a2aa8'); d.p(16, 4, '#ffffff');
    },
    sfx: {
      sfx_026_runes: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 330], [.4, 660]], a: .05, d: .35, v: .07, vib: [8, 30, .05] }); A.tone(t + .1, { f: 990, a: .05, d: .3, v: .03 }); A.crinkle(t, .4, .12, 4000, 2); } },
      sfx_026_fly: { rv: .3, f(A, t) { A.tone(t, { w: 'sawtooth', f: 110, a: .1, h: .8, d: .4, v: .05, filt: ['lowpass', 700, 3], am: [6, .4] }); A.nz(t, { type: 'bandpass', q: 4, f: 1400, a: .1, h: .6, d: .3, v: .1, am: [10, .5] }); } },
      sfx_026_burst: { rv: .5, f(A, t) { A.metal(t, 1046, [1, 2.76, 5.4], [.5, .3, .2], [.5, .35, .2], .08); A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.4, 300]], a: .002, d: .4, v: .6 }); A.tone(t, { fc: [[0, 200], [.25, 70]], d: .25, v: .5 }); A.crinkle(t + .05, .3, .2, 5000, 2); } },
    },
  },

  // ---- Cinder Path: she dashes in a wake of heat; a hot orange fissure opens exactly along her path, cinders rising; it
  //      pulses three times (each a burn tick's moment) and cools away before it clutters the ground. A foe that steps on
  //      it later than the dash catches the burn too (still one burn per foe per cast: at most three ticks)
  skill_027: {
    run(c) {
      const p = c.p, e = c.e, S = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, burned = new Set();
      let fis = null, E = null, lastImg = -1;
      runStd(c, {
        dashStart(c) {
          play('sfx_027_dash', 1);
          fis = flat(c, T_FISSURE(), S, { w: .1, h: 1.1, rot: c.origin.f - PI / 2, lift: .07 }, 4.2, (en, k) => {
            const B = E || p.pos, L = flatD(S, B); en.obj.scale.x = Math.max(.1, L + .4); en.obj.position.x = (S.x + B.x) / 2; en.obj.position.z = (S.z + B.z) / 2;
            const t = en.t - (en.t0 || 0), pulse = [1, 2, 3].reduce((a, s) => Math.max(a, Math.exp(-((t - s) ** 2) * 60)), 0);
            en.obj.material.opacity = (t > 3.1 ? Math.max(0, 1 - (t - 3.1) / .5) : 1) * (.7 + .3 * pulse);
            en.obj.scale.y = 1.1 + pulse * .5;
          });
          fis.launched = true; fis.t0 = c.t;
        },
        dashStep(c, pos) {
          if (c.t - lastImg > .06) { lastImg = c.t; c.kit.afterimage(p.rig, { color: '#ff8a3a', op: .45, life: .3 }); }
          spark(c, { x: pos.x, y: pos.y + .15, z: pos.z }, 2, { colors: ['#ffc23a', '#ff6a1a'], speed: 1, gravity: -3, life: .5, size: .08 });
        },
        dashEnd(c, pos) {
          E = { x: pos.x, y: pos.y, z: pos.z };
          const L = flatD(S, E), f = Math.atan2(E.x - S.x, E.z - S.z) || c.origin.f, W = e.width;
          // the field: three pulses; cinders on each; a foe inside the fissure that the dash did not burn catches it now
          for (let i = 1; i <= 3; i++) c.at(c.t + i * 1 - .05, null, () => {
            for (let j = 0; j < 4; j++) { const s = Math.random(); spark(c, { x: S.x + (E.x - S.x) * s, y: S.y + .2, z: S.z + (E.z - S.z) * s }, 3, { colors: ['#ffc23a', '#ff6a1a', '#fff2b0'], speed: .8, gravity: -3.5, life: .7, size: .09 }); }
            play('sfx_027_pulse', .7);
          });
          const scan = c.kit.add(null, 3, (en) => {
            if ((en.acc = (en.acc || 0) + 1) % 6) return;
            for (const fo of c.core.targets({ kind: 'line', x: S.x, z: S.z, f, len: L, w: W, cap: e.cap, los: false })) {
              if (burned.has(fo) || c.core.statusOn(fo, 'burn').some((s) => s.id === c.id)) { burned.add(fo); continue; }
              burned.add(fo); c.core.dot(c, fo, e.dot); c.kit.flash({ x: fo.pos.x, y: fo.pos.y + .5, z: fo.pos.z }, { color: '#ff8a3a', r: .8, life: .15 });
            }
          });
          scan.launched = true;
          c.finish(c.t + 3.2);
        },
        impact(c, h, P, foes) {
          for (const f of foes) { burned.add(f); c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ff8a3a', r: 1.2, life: .16 }); }
          if (foes.length) play('sfx_027_hit', 1);
        },
      });
    },
    icon(d) {
      d.line(2, 20, 20, 6, '#1a0c08', 4); d.line(2, 20, 20, 6, '#c8401a', 2); d.line(3, 19, 19, 7, '#ffc23a');
      for (const [x, y] of [[6, 13], [11, 10], [15, 4], [9, 16]]) { d.p(x, y, '#ffc23a'); d.p(x, y - 2, '#ff6a1a'); }
      d.disk(20, 6, 2.4, '#ff8a3a'); d.disk(20, 6, 1.2, '#fff2b0');
    },
    sfx: {
      sfx_027_dash: { rv: .2, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 600], [.15, 3000], [.4, 700]], a: .01, d: .35, v: .55 }); A.crk(t, .35, 60, .2, 2500); } },
      sfx_027_hit: { rv: .25, f(A, t) { A.tone(t, { fc: [[0, 180], [.12, 70]], d: .14, v: .45 }); A.nz(t, { type: 'lowpass', fc: [[0, 3000], [.2, 600]], d: .2, v: .4 }); } },
      sfx_027_pulse: { rv: .2, gap: .3, f(A, t) { A.nz(t, { type: 'lowpass', fc: [[0, 500], [.08, 1600], [.25, 400]], a: .02, d: .25, v: .35 }); A.crk(t, .25, 50, .15, 2200); } },
    },
  },

  // ---- Iron Colossus Form: stone plates fly in and lock onto her shoulders and forearms with heavy thuds; their runes light
  //      one by one; her footsteps thud with dust while it holds; at the end the plates break into dust
  skill_028: {
    run(c) {
      const p = c.p, e = c.e, DUR = e.buff.dur, r = p.rig;
      wardHero(c.g);
      play('sfx_028_form', 1);
      c.kit.groundMark(p.pos, { kind: 'crack', r: 1.6, color: '#5e6672', life: 1.2, grow: .25 });
      const spots = [[r?.armL, { x: 0, y: .02, z: 0 }, .09], [r?.armR, { x: 0, y: .02, z: 0 }, .09], [r?.handL, { x: 0, y: .12, z: 0 }, .065], [r?.handR, { x: 0, y: .12, z: 0 }, .065]];
      // the iron bulwark frame on the ground under her, slowly turning, for as long as she holds the form
      flat(c, T_BULWARK(), p.pos, { r: 1.25, opacity: 0, lift: .04 }, DUR + .2, (en) => {
        const t = en.t, m = en.obj; m.position.x = p.pos.x; m.position.z = p.pos.z; m.position.y = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .04;
        m.rotation.z = t * .25; const s = t < .3 ? .6 + t / .3 * .4 : 1; m.scale.set(2.5 * s, 2.5 * s, 1);
        m.material.opacity = Math.min(1, t / .3) * .8 * (DUR - t < .4 ? Math.max(0, (DUR - t) / .4) : 1);
        if (t > .25 && !holdsNow()) return false;
      });
      const plates = [], _tmp = new THREE.Object3D();
      let ok = true; const holdsNow = () => ok && c.core.activeBuffs().some((b) => b.id === c.id);
      spots.forEach(([bone, off, px], i) => {
        if (!bone) return;
        const lit = voxel(PLATE, PLATE_LIT, { px, depth: 2, outline: '#1a140e' }), dim = voxel(PLATE, PLATE_PAL, { px, depth: 2, outline: '#1a140e' }), grp = new THREE.Group(); grp.add(dim, lit); lit.visible = false;
        const from = ptAt(p.pos, i * 1.6, 2.2, 2), T = .22 + i * .07;
        const en = c.kit.add(grp, DUR + .2, (en, k, dt, cam) => {
          const t = en.t;
          if (t < T) { const q = t / T; grp.position.set(from.x, from.y, from.z); onBone(_tmp, bone, off); grp.position.lerp(_tmp.position, q * q); grp.quaternion.copy(cam ? cam.quaternion : grp.quaternion); grp.rotateZ((1 - q) * 6); }
          else { onBone(grp, bone, off); if (cam) grp.quaternion.copy(cam.quaternion); }
          if (!en.locked && t >= T) { en.locked = true; play('sfx_028_lock', .9); spark(c, grp.position, 3, { colors: ['#d8dee6', '#5e6672'], speed: 1.5, gravity: 6, life: .4, size: .07 }); }
          if (!en.lit && t >= .6 + i * .18) { en.lit = true; lit.visible = true; dim.visible = false; c.kit.flash(grp.position, { color: '#ffcf5a', r: .6, life: .14 }); }
          if (en.lit) setOpacity(lit, .85 + .15 * Math.sin(t * 5 + i));
          if (t > .25 && !holdsNow()) return false;
        });
        plates.push(en);
      });
      // footsteps: a thud ring of dust every stride while she walks
      let step = 0, last = { x: p.pos.x, z: p.pos.z };
      const steps = c.kit.add(null, DUR, (en) => { if (en.t > .25 && !holdsNow()) return false; const d = flatD(last, p.pos); step += d; last = { x: p.pos.x, z: p.pos.z }; if (step > 1.6) { step = 0; c.kit.shock(p.pos, { color: '#a89478', r0: .2, r1: .9, life: .3, opacity: .7 }); spark(c, { x: p.pos.x, y: p.pos.y + .1, z: p.pos.z }, 3, { colors: ['#a89478', '#c8b898'], speed: 1.2, gravity: 4, life: .4, size: .08 }); play('sfx_028_step', .6); } });
      runStd(c, {
        buffAt: .12, tail: DUR + .3,
        buff(c) {
          if (!holds(c)) { ok = false; return; }
          replaceOlder(c);
          WARD.poise.push({ k: e.buff.poise, until: c.g.time + DUR });
          WARD.poise = WARD.poise.filter((x) => x.until > c.g.time);
          // at the end: the plates break into dust
          c.at(c.t + DUR - .02, null, () => { for (const en of plates) if (!en.dead) { c.kit.debris(en.obj.position, { n: 4, colors: ['#5e6672', '#a8b2bf', '#23272e'], size: .1, speed: 2, up: 2, life: .6 }); spark(c, en.obj.position, 3, { colors: ['#c8b898'], speed: .6, gravity: -.5, life: .6, size: .1 }); } play('sfx_028_break', .9); });
        },
      });
    },
    icon(d) {
      d.disk(12, 6, 3, '#c8a888'); d.poly([[6, 22], [7, 11], [17, 11], [18, 22]], '#7a6a58');
      d.poly([[3, 9], [9, 7], [10, 12], [4, 14]], '#a89478'); d.poly([[21, 9], [15, 7], [14, 12], [20, 14]], '#a89478');
      d.rect(5, 10, 2, 2, '#ffcf5a'); d.rect(17, 10, 2, 2, '#ffcf5a'); d.rect(3, 16, 4, 4, '#a89478'); d.rect(17, 16, 4, 4, '#a89478'); d.p(4, 17, '#ffcf5a'); d.p(19, 17, '#ffcf5a');
      d.line(1, 23, 23, 23, '#5a4a3a');
    },
    sfx: {
      sfx_028_form: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.4, 700]], a: .1, d: .4, v: .6 }); A.tone(t, { w: 'triangle', fc: [[0, 55], [.5, 82]], a: .1, d: .4, v: .2 }); } },
      sfx_028_lock: { rv: .3, gap: .05, f(A, t) { A.tone(t, { fc: [[0, 140], [.08, 60]], d: .1, v: .5 }); A.nz(t, { type: 'lowpass', f: 900, d: .06, v: .5 }); A.metal(t, 600, [1, 1.7], [.4, .2], [.08, .05], .05); } },
      sfx_028_step: { rv: .2, gap: .2, f(A, t) { A.tone(t, { fc: [[0, 90], [.1, 45]], d: .12, v: .35 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 400, d: .1, v: .4 }); } },
      sfx_028_break: { rv: .4, f(A, t) { A.crk(t, .4, [120, 20], .3, 1600, 'bandpass', 1); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1200], [.4, 200]], d: .4, v: .5 }); } },
    },
  },

  // ---- Ice Tomb: a frost flower spreads on the ground (the warning); ice prisms rise and close round each foe it holds,
  //      an ice disk under them; they crack and burst into snow when the freeze ends
  skill_029: {
    run(c) {
      const e = c.e, HIT = e.hits[0].at, R = e.radius, FR = e.cc[0].dur;
      play('sfx_029_frost', 1);
      runStd(c, {
        telegraph(c, P, life) {
          c.kit.telegraph(P, { r: R, life, color: '#8ad8f8' });
          flat(c, T_FROST(), P, { r: R, lift: .07 }, life + .6, (en, k) => { const q = Math.min(1, en.t / life); en.obj.scale.setScalar(R * 2 * (.2 + .8 * q)); en.obj.rotation.z = q * .5; en.obj.material.opacity = en.t < life ? .9 : Math.max(0, .9 * (1 - (en.t - life) / .6)); });
          for (let i = 0; i < 6; i++) c.at(.05 + i * .08, null, () => spark(c, ptAt(P, i, R * Math.random(), .1), 3, { colors: ['#ffffff', '#bff0ff'], speed: .4, gravity: -1, life: .5, size: .07 }));
        },
        impact(c, h, P, foes) {
          c.kit.flash({ x: P.x, y: P.y + .5, z: P.z }, { color: '#bff0ff', r: 2.6, life: .2 });
          c.kit.shock(P, { color: '#bff0ff', r0: .3, r1: R, life: .35 });
          for (const f of foes) {
            const fr = (f.radius || .5) + .25, hold = Math.max(.35, f.stunT > 0 ? Math.min(FR, f.stunT) : .35);
            flat(c, T_ICEDISK(), f.pos, { r: fr + .35, lift: .075 }, hold + .4, (en, k) => { en.obj.material.opacity = k < .8 ? .9 : (1 - k) * 4.5; }).launched = true;
            for (let i = 0; i < 6; i++) {
              const a = i / 6 * PI * 2 + .3, B = ptAt(f.pos, a, fr + .35);
              bill(c, PRISM, PRISM_PAL, { x: B.x, y: f.pos.y, z: B.z }, { px: .12, depth: 2, outline: '#1a3a5a', opacity: .9 }, hold + .25, (en) => {
                const t = en.t, q = Math.min(1, t / .16), d = fr + .35 - q * .3, Q = ptAt(f.pos, a, d);
                en.obj.position.set(Q.x, f.pos.y - .6 + q * .6 + .55, Q.z); en.obj.rotateZ((i % 2 ? .12 : -.12) * q);
                if (t > hold && !en.burst) { en.burst = true; c.kit.debris({ x: Q.x, y: f.pos.y + .7, z: Q.z }, { n: 3, colors: ['#ffffff', '#bff0ff', '#6ac0e8'], size: .09, speed: 2, up: 3, life: .6 }); }
                setOpacity(en.obj, t > hold ? Math.max(0, .9 * (1 - (t - hold) / .25)) : .9);
              }).launched = true;
            }
            c.at(c.t + hold, null, () => { spark(c, { x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, 8, { colors: ['#ffffff', '#e8f8ff'], speed: 2, gravity: 2, life: .7, size: .09 }); play('sfx_029_shatter', .9); });
          }
          play('sfx_029_close', 1.1); c.g.shake?.(.15);
        },
      });
    },
    icon(d) {
      d.rect(2, 20, 20, 3, '#6ac0e8'); for (const [x, h] of [[5, 12], [9, 17], [13, 19], [17, 15]]) { d.poly([[x - 2, 21], [x - 2, 21 - h + 3], [x, 21 - h], [x + 2, 21 - h + 3], [x + 2, 21]], '#bff0ff'); d.line(x - 1, 21 - h + 3, x - 1, 20, '#ffffff'); }
      d.disk(11, 13, 2, '#3a7aa8'); d.p(21, 4, '#ffffff'); d.line(19, 4, 23, 4, '#bff0ff'); d.line(21, 2, 21, 6, '#bff0ff');
    },
    sfx: {
      sfx_029_frost: { rv: .4, f(A, t) { for (let i = 0; i < 6; i++) A.tone(t + i * .06, { f: 2200 + i * 300, a: .002, d: .1, v: .035 }); A.nz(t, { type: 'highpass', fc: [[0, 3000], [.5, 7000]], a: .2, d: .3, v: .12 }); } },
      sfx_029_close: { rv: .4, f(A, t) { A.metal(t, 1760, [1, 2.76, 5.4], [.5, .3, .15], [.6, .4, .2], .07); A.crk(t, .2, 200, .25, 5000); A.tone(t, { fc: [[0, 180], [.15, 90]], d: .15, v: .3 }); } },
      sfx_029_shatter: { rv: .35, gap: .1, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 6000], [.25, 2500]], d: .25, v: .45 }); A.crinkle(t, .3, .25, 6000, 2); } },
    },
  },

  // ---- Sacred Spiral: she spins (slowed, still steering); a bronze spiral traces the blade round her; each of the four
  //      blows flashes at the blade as a bronze arc sweeps by; the last throws a ring outward
  skill_030: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, H = e.hits[0];
      p.skillMove = e.move || .5; // (she keeps control, slower, while she spins)
      play('sfx_030_start', 1);
      const blade = () => { const a = c.t * 13 + c.origin.f; return { x: p.pos.x + Math.sin(a) * (R * .55), y: p.pos.y + .9, z: p.pos.z + Math.cos(a) * (R * .55), a }; };
      c.kit.trail(() => (c.t < H.at + (H.n - 1) * H.every + .05 ? blade() : null), { color: '#e8b060', size: .13, life: .22, dur: e.dur, every: .012, jitter: .03 });
      flat(c, T_SPIRALB(), p.pos, { r: R, lift: .065 }, e.dur, (en, k) => { en.obj.position.x = p.pos.x; en.obj.position.z = p.pos.z; en.obj.rotation.z = -en.t * 9; en.obj.material.opacity = (en.t < .15 ? en.t / .15 : 1) * (k > .8 ? (1 - k) * 5 : .55); });
      runStd(c, {
        impact(c, h, P, foes, i) {
          const B = blade();
          flat(c, T_ARC(), p.pos, { r: R * (.8 + i * .1), lift: .08 }, .25, (en, k) => { en.obj.position.x = p.pos.x; en.obj.position.z = p.pos.z; en.obj.rotation.z = PI / 2 - B.a + PI / 2 + k * 1.2; en.obj.material.opacity = 1 - k; });
          c.kit.flash(B, { color: i === 3 ? '#ffffff' : '#ffe0a0', r: 1.1 + i * .15, life: .14 });
          for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#e8b060', r: .9, life: .12 });
          play('sfx_030_hit', .9 + i * .1);
          if (i === H.n - 1) { c.kit.wall(p.pos, { color: '#e8b060', r0: .5, r1: R + 1.2, h: .6, layers: 3, life: .45 }); c.kit.shock(p.pos, { color: '#fff2c8', r0: .4, r1: R + 1.4, life: .45 }); play('sfx_030_ring', 1.1); c.g.shake?.(.15); }
        },
      });
    },
    icon(d) {
      d.ring(12, 12, 10, '#a86a2a'); for (let i = 0; i < 60; i++) { const t = i / 60, a = t * PI * 4, r = 2 + t * 8; d.p(12 + Math.cos(a) * r, 12 + Math.sin(a) * r, '#e8b060'); }
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .6; d.disk(12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8, 1.4, '#fff2c8'); }
      d.disk(12, 12, 1.6, '#ffffff');
    },
    sfx: {
      sfx_030_start: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 600], [.9, 1600]], a: .1, h: .5, d: .3, v: .3, am: [9, .6] }); } },
      sfx_030_hit: { gap: .08, rv: .2, f(A, t) { A.metal(t, 1174, [1, 2.1, 3.3], [.5, .3, .2], [.2, .14, .08], .09); A.nz(t, { type: 'highpass', f: 2600, d: .06, v: .45 }); } },
      sfx_030_ring: { rv: .6, f(A, t) { A.metal(t, 587, [1, 2.76, 5.4, 8.9], [.6, .4, .25, .1], [1.2, .8, .5, .3], .12); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .3, v: .5 }); } },
    },
  },

  // ---- Elysian Mantle: white-gold feather plates fan open over her shoulders and rise into a faint pair of wings that stays
  //      while it holds; feathers drift off it; at the end the wings shed and fall
  skill_077: {
    run(c) {
      const p = c.p, e = c.e, DUR = e.buff.dur, r = p.rig;
      wardHero(c.g);
      play('sfx_077_open', 1);
      c.kit.shock(p.pos, { color: '#fff2c0', r0: .3, r1: 1.8, life: .4 });
      let ok = true; const live = () => ok && c.core.activeBuffs().some((b) => b.id === c.id);
      // the wing-print: a wide pair of golden wings stamped on the ground behind her, spreading then fading
      flat(c, T_WINGPRINT(), p.pos, { r: 2.4, rot: c.origin.f, opacity: 0, add: true }, 1.3, (en) => {
        const t = en.t, q = Math.min(1, t / .25), m = en.obj; m.scale.set(4.8 * (.5 + .5 * q), 4.8, 1);
        m.material.opacity = (t < .25 ? q : Math.max(0, 1 - (t - .25) / 1.05)) * .9;
      });
      // the laurel wreath that walks with her for as long as it lasts
      flat(c, T_LAUREL(), p.pos, { r: 1, opacity: 0, lift: .05 }, DUR + .6, (en) => {
        const t = en.t, m = en.obj; m.position.x = p.pos.x; m.position.z = p.pos.z; m.position.y = c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .05; m.rotation.z = -t * .4;
        if ((t > .25 && !live()) || t > DUR) en.endT = en.endT ?? t; const end = en.endT != null ? Math.min(1, (t - en.endT) / .5) : 0;
        m.material.opacity = Math.min(1, t / .35) * .85 * (1 - end); if (end >= 1) return false;
      });
      // shoulder feathers fanning open
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        const fe = voxel(FEATHER, FEATHER_PAL, { px: .05, depth: 1, outline: '#6a4a18' }), hold = new THREE.Group(); hold.add(fe); fe.position.x = .27;
        c.kit.add(hold, .9, (en, k, dt, cam) => {
          const t = en.t, q = Math.min(1, t / .3);
          onBone(hold, r?.torso, { x: side * .2, y: .5, z: -.06 }); if (cam) hold.quaternion.copy(cam.quaternion);
          hold.rotateZ(side > 0 ? (-.3 + i * .35) * q : PI - (-.3 + i * .35) * q); setOpacity(fe, t < .6 ? 1 : Math.max(0, 1 - (t - .6) / .3));
        });
      }
      // the wings: rise from the plates, stay faint while it lasts
      for (const side of [-1, 1]) {
        const w = voxel(WING, WING_PAL, { px: .1, depth: 1, outline: false, opacity: .55 }), hold = new THREE.Group(); hold.add(w); w.position.set(side * .5, .35, 0); w.scale.x = side;
        c.kit.add(hold, DUR + .6, (en, k, dt, cam) => {
          const t = en.t; onBone(hold, r?.torso, { x: 0, y: .45, z: -.15 }); if (cam) hold.quaternion.copy(cam.quaternion);
          const rise = Math.min(1, Math.max(0, (t - .25) / .35)), end = (t > .25 && !live()) || t > DUR ? Math.min(1, (en.endT = en.endT ?? t, (t - en.endT) / .5)) : 0;
          hold.scale.setScalar(.5 + .5 * rise); w.position.y = .35 + rise * .3 - end * .6;
          setOpacity(w, (.25 + .35 * rise) * (1 - end) * (.85 + .15 * Math.sin(t * 3))); if (end >= 1) return false;
          if (Math.random() < .05 && end === 0) c.kit.debris(hold.localToWorld(new THREE.Vector3(side * .9, .6, 0)), { n: 1, colors: ['#fff8e8', '#ffcf5a'], size: .07, speed: .4, up: .4, life: 1.2, gravity: .8 });
        });
      }
      runStd(c, {
        buffAt: .12, tail: DUR + .6,
        buff(c) {
          if (!holds(c)) { ok = false; return; }
          replaceOlder(c);
          WARD.slowImmune = Math.max(WARD.slowImmune, c.g.time + e.buff.slowImmune);
          c.kit.runes(p.pos, { n: 5, r: .9, color: '#fff2c0', life: .8, rise: 1.2, size: .36, seed: 2 });
          c.at(c.t + DUR - .05, null, () => { c.kit.debris({ x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z }, { n: 8, colors: ['#fff8e8', '#ffcf5a'], size: .08, speed: 1.2, up: 1, life: 1.2, gravity: 2 }); play('sfx_077_fade', .8); });
        },
      });
    },
    icon(d) {
      d.disk(12, 8, 3, '#fff2c0'); d.poly([[8, 22], [9, 12], [15, 12], [16, 22]], '#c8a050');
      for (let i = 0; i < 5; i++) { d.line(9, 12, 1 + i, 4 + i * 3, '#fff8e8', 2); d.line(15, 12, 23 - i, 4 + i * 3, '#fff8e8', 2); }
      d.line(9, 12, 2, 4, '#ffcf5a'); d.line(15, 12, 22, 4, '#ffcf5a');
    },
    sfx: {
      sfx_077_open: { rv: .7, f(A, t) { A.choir(t, [72, 76, 79, 84], .08, .2, .6, .08); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 600], [.3, 2400]], a: .02, d: .3, v: .3, am: [18, .5] }); A.metal(t + .05, 2637, [1, 2.4], [.3, .15], [.6, .4], .03); } },
      sfx_077_fade: { rv: .6, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 2000], [.6, 500]], a: .05, d: .5, v: .2, am: [12, .5] }); A.tone(t, { f: 1046, a: .05, d: .5, v: .03 }); } },
    },
  },

  // ---- CELESTIAL SPEARFALL (ultimate II): a rotating astrolabe of two gold rings opens high over the target while a star
  //      map and the boundary spread on the floor; seven enormous gold-white spears fall one by one in heptagram order, each
  //      on a floor marker that lights a beat before; they stand where they land; the final, larger spear falls on the
  //      centre and a ring of lightning veins races out; the spears and the rings fade
  skill_089: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, SP = e.hits[0], FIN = e.hits[1].at;
      p.inv = Math.max(p.inv || 0, SP.at + .1);
      play('sfx_089_open', 1.1);
      const C = c.point || c.aimPoint(e.range), gy = c.kit.raw.ground(C.x, C.z, C.y), C0 = { x: C.x, y: gy, z: C.z }, life = FIN + 1.6, HY = 3.4, SH = 6;
      c.kit.telegraph(C0, { r: R, life: SP.at, color: '#ffcf4a' });
      flat(c, T_STARMAP(), C0, { r: R, y: gy, lift: .06, opacity: 0 }, life, (en) => { const t = en.t; en.obj.material.opacity = Math.min(.85, t / .6) * (t > FIN + .6 ? Math.max(0, 1 - (t - FIN - .6) / .8) : 1); en.obj.rotation.z = t * .15; });
      // the astrolabe overhead: two counter-turning rings, opening (growing) as it builds
      const ring = (T, sz, sp, tilt) => flat(c, T(), C0, { r: sz, y: gy + HY, lift: 0, order: 7, opacity: 0, add: true }, life, (en) => {
        const t = en.t, open = Math.min(1, t / .8), close = t > FIN + .3 ? Math.min(1, (t - FIN - .3) / .9) : 0;
        en.obj.scale.setScalar(sz * 2 * (.2 + .8 * (1 - (1 - open) ** 3)) * (1 - close * .6)); en.obj.rotation.z = t * sp; en.obj.rotation.x = -PI / 2 + tilt * Math.sin(t * 1.3);
        en.obj.position.y = gy + HY + close * 1.5; en.obj.material.opacity = .75 * open * (1 - close);
      });
      ring(T_ASTRO_A, R * .42, .7, .12); ring(T_ASTRO_B, R * .3, -1.2, -.1);
      c.kit.runes({ x: C0.x, y: gy + HY - .5, z: C0.z }, { n: 7, r: R * .45, color: '#ffe9a0', life: SP.at + .2, rise: -.5, size: .7, spin: .8 });
      // the seven landing points: a heptagram drawn in star order, inside the spears' 3.2 m strike circle
      const order = [0, 3, 6, 2, 5, 1, 4], RAD = 2.2, pts = order.map((j) => ptAt(C0, j * PI * 2 / 7 + c.origin.f, RAD));
      pts.forEach((Q, i) => {
        const tl = SP.at + i * SP.every;
        c.at(Math.max(.05, tl - .38), null, () => flat(c, T_MARK(), Q, { r: .7, lift: .08 }, .5, (en, k) => { en.obj.material.opacity = .5 + .5 * Math.abs(Math.sin(en.t * 30)); en.obj.scale.setScalar(1.4 * (1.3 - k * .4)); }));
        c.at(tl - .2, null, () => spearFall(Q, .2, 1, life - tl - .2));
      });
      c.at(FIN - .25, null, () => spearFall(C0, .25, 1.8, life - FIN - .1));
      function spearFall(Q, T, sz, stay) {
        const from = { x: Q.x + (C0.x - Q.x) * .3, y: gy + SH, z: Q.z + (C0.z - Q.z) * .3 }, yaw = Math.atan2(Q.x - from.x, Q.z - from.z), tip = 25 * .09 * sz;
        const sp = voxel(SPEAR, SPEAR_PAL, { px: .09 * sz, depth: 2, outline: '#3a2808' }), hold = new THREE.Group(); hold.add(sp); sp.position.x = -tip / 2; // (the head at the hold's origin)
        const en = c.kit.add(hold, T + stay, (en, k, dt, cam) => {
          const q = Math.min(1, en.t / T), qq = q * q, x = from.x + (Q.x - from.x) * qq, y = from.y + (gy + .2 - from.y) * qq, z = from.z + (Q.z - from.z) * qq;
          hold.position.set(x, y, z); hold.rotation.set(0, yaw - PI / 2, 0); hold.rotateZ(-PI / 2 + .35); // (head down, leaning in from the astrolabe)
          const fade = en.t > T + stay - .5 ? Math.max(0, (T + stay - en.t) / .5) : 1; setOpacity(sp, fade);
        });
        c.kit.trail(() => (en.t < T ? hold.position : null), { color: '#fff2c0', size: .16 * sz, life: .2, dur: T + .05, every: .01, jitter: .04 });
      }
      runStd(c, {
        tail: .6,
        impact(c, h, P, foes, i) {
          const g = c.g;
          if (h.phase === 'spear') {
            const Q = pts[i];
            c.kit.flash({ x: Q.x, y: gy + .8, z: Q.z }, { color: '#fff2c0', r: 1.9, life: .18 });
            flat(c, T_STARCRACK(), Q, { r: 1.3, rot: i, lift: .085 }, 2.2, (en, k) => { en.obj.material.opacity = k < .7 ? 1 : (1 - k) / .3; });
            c.kit.shock(Q, { color: '#ffe9a0', r0: .2, r1: 1.8, life: .3 });
            c.kit.debris({ x: Q.x, y: gy + .2, z: Q.z }, { n: 4, colors: ['#e8dcc0', '#bfb090', '#ffe9a0'], size: .14, speed: 3, up: 4, life: .7 });
            bolt(c, { x: Q.x, y: gy + .3, z: Q.z }, { x: Q.x + (Math.random() - .5) * 2.5, y: gy + .2, z: Q.z + (Math.random() - .5) * 2.5 }, { color: '#9fd8ff', w: .1, n: 4, jit: .4 });
            for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ffe9a0', r: .9, life: .1 });
            play('sfx_089_spear', 1); g.shake?.(.18);
          } else {
            g.shake?.(.7); g.hitstop?.(.1); g.flash?.(.1, '#e8f0ff');
            play('sfx_089_final', 1.4); c.at(c.t + .4, null, () => play('sfx_089_tail', 1));
            c.kit.flash({ x: C0.x, y: gy + 1.5, z: C0.z }, { color: '#e8f4ff', r: 5, life: .3 });
            flat(c, T_VEINRING(), C0, { r: .5, lift: .09, add: true }, 1.4, (en, k) => { const q = Math.min(1, en.t / .3); en.obj.scale.setScalar(R * 2 * (.15 + .85 * (1 - (1 - q) ** 2))); en.obj.material.opacity = k < .6 ? 1 : (1 - k) / .4; en.obj.rotation.z = Math.sin(en.t * 40) * .02; });
            c.kit.wall(C0, { color: '#bfe4ff', r0: 1, r1: R, h: 1.2, layers: 4, life: .55 });
            c.kit.shock(C0, { color: '#fff2c0', r0: .5, r1: R, life: .5 });
            for (let j = 0; j < 8; j++) { const a = j / 8 * PI * 2, A = ptAt(C0, a, 1.2, .3), B = ptAt(C0, a + .2, R * .9, .2); c.at(c.t + j * .025, null, () => bolt(c, A, B, { color: '#9fd8ff', w: .14, n: 7, jit: .7, life: .22 })); }
            c.kit.debris(C0, { n: 10, colors: ['#e8dcc0', '#bfb090', '#fff2c0'], size: .2, speed: 6, up: 6, life: 1.1, r0: .8 });
            for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#bfe4ff', r: 1.3, life: .2 });
          }
        },
      });
    },
    icon(d) {
      d.ring(12, 6, 6, '#ffe9a0', 0, PI * 2); d.ring(12, 6, 4, '#c8902a', 0, PI * 2);
      for (const [x, h] of [[4, 10], [9, 14], [15, 14], [20, 10]]) { d.line(x, 23 - h, x, 22, '#ffe9a0'); d.poly([[x - 1.5, 22 - h + 4], [x + 1.5, 22 - h + 4], [x, 22 - h + 7]], '#ffffff'); }
      d.line(12, 4, 12, 23, '#ffffff', 2); d.poly([[10, 18], [14, 18], [12, 23]], '#fff2c0');
      d.line(2, 23, 22, 23, '#9fd8ff'); d.p(6, 22, '#9fd8ff'); d.p(18, 22, '#9fd8ff');
    },
    sfx: {
      sfx_089_open: { rv: .7, duck: [.3, 1.4], f(A, t) { A.choir(t, [64, 68, 71, 76], .4, .5, .6, .14); for (let i = 0; i < 7; i++) A.metal(t + .1 + i * .12, 1318 * (1 + i * .06), [1, 2.4], [.4, .2], [.4, .3], .04); A.tone(t, { w: 'triangle', fc: [[0, 220], [1, 330]], a: .3, d: .6, v: .07 }); } },
      sfx_089_spear: { rv: .45, gap: .08, f(A, t) { A.nz(t - .12 < 0 ? t : t, { type: 'bandpass', q: 2, fc: [[0, 3000], [.12, 900]], a: .005, d: .1, v: .3 }); A.tone(t, { fc: [[0, 160], [.18, 55]], d: .2, v: .55 }); A.metal(t, 880, [1, 2.4, 3.9], [.5, .3, .15], [.35, .25, .12], .07); A.crk(t, .15, 150, .2, 4000); } },
      sfx_089_final: { rv: .7, duck: [.5, 2], f(A, t) { A.tone(t, { fc: [[0, 75], [1, 26]], a: .002, d: 1.2, v: 1 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 3000], [.9, 140]], a: .002, d: 1, v: 1.2 }); A.wobble(r.g2, t, .9, .06, .08); const z = A.tone(t, { w: 'sawtooth', f: 140, a: .002, d: .4, v: .12, filt: ['bandpass', 2400, 1] }); A.lfo(t, .4, 40, 80, z.osc.frequency, 'square'); A.crk(t, .8, [180, 10], .35, 3500); A.metal(t + .02, 220, [1, 2.76, 5.4], [.6, .35, .2], [2, 1.4, .8], .12); } },
      sfx_089_tail: { rv: .9, f(A, t) { A.choir(t, [64, 71, 76], .1, .4, 1.6, .08); A.metal(t, 659, [1, 2, 3.01], [.4, .3, .2], [2.2, 1.6, 1.1], .06); A.crk(t, 1, [60, 4], .15, 3000); } },
    },
  },
};
