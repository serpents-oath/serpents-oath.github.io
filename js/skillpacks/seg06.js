// Skill rework (v31), segment 6 pack (levels 131-150, ultimate III Kronos Sundering): the authored look, sound and icon of
// skill_031-036, side skill_078 and the ultimate skill_090. Mechanics come from the data (js/skilldata/seg06.js) through
// runStd; the local helpers (ground planes, sprites, flat voxels, beams, bolts, the hero ward) live in seg04.js.
import * as THREE from '../three.module.min.js';
import { softSprite } from '../softfx.js'; // (Roy 05.11: beads and chips are soft dots, not cubes)
import { runStd, resolveHit } from '../skillstd.js';
import { voxel, setOpacity } from '../skillkit.js';
import { PI, play, V3, at, ptAt, spark, tex, flat, spr, lay, bill, glowMat, segMesh, setSeg, bolt, onBone, wardHero, WARD, holds, replaceOlder, alive } from './seg04.js';

const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.userData.cached = true;
const chest = (f) => ({ x: f.pos.x, y: f.pos.y + (f.T?.height || 1.6) * .6, z: f.pos.z });

// ------------------------------------------------------------------------------------------------ masks
// a lightning pylon (front view): a capped obelisk with a glowing tip
const PYLON = ['.WW.', '.YY.', 'DSSD', 'DSLD', 'DSSD', 'DSLD', 'DSSD', 'DSLD', 'DDDD'];
const PYLON_PAL = { W: '#ffffff', Y: '#bfe4ff', D: '#2a3448', S: '#5a6a88', L: '#9fd8ff' };
// the minotaur's head (front view)
const BULL = [
  'H..........H',
  'HH........HH',
  '.HH......HH.',
  '..HRRRRRRH..',
  '...RRRRRR...',
  '...RYRRYR...',
  '...RRRRRR...',
  '....RRRR....',
  '....RDDR....',
  '.....RR.....',
];
const BULL_PAL = { H: '#ffe9a0', R: '#c8301a', Y: '#ffcf4a', D: '#5a0a08' };
// a chaos panel: a broken triangle (pointing +x: it snaps toward its tip)
const PANEL = ['MM.....', 'MKMM...', 'MKKKMM.', 'MKKKKKW', 'MKKKMM.', 'MKMM...', 'MM.....'];
const PANEL_PAL = { M: '#ff5ad8', K: '#2a0a24', W: '#ffffff' };
// the sun spear (pointing +x)
const SUNSPEAR = ['...............YW..', 'OOOOOOOOOOOOOOYYWWW', 'GGGGGGGGGGGGGGYYWWWW', 'OOOOOOOOOOOOOOYYWWW', '...............YW..'];
const SUNSPEAR_PAL = { O: '#c8902a', G: '#ffe9a0', Y: '#ffcf4a', W: '#ffffff' };
// a stone cuirass (front view)
const CUIRASS = [
  '.DD......DD.',
  'DSSD....DSSD',
  'DSLSDDDDSLSD',
  'DSLLSSSSLLSD',
  '.DSLLRRLLSD.',
  '.DSSLRRLSSD.',
  '.DSSSLLSSSD.',
  '..DSSSSSSD..',
  '..DDSSSSDD..',
  '...DDDDDD...',
];
const CUIRASS_PAL = { D: '#2a2218', S: '#7a6a58', L: '#a89478', R: '#ffcf5a' };
// a rune plate (whole, cracked, broken)
const RPLATE = ['DDDDDD', 'DSSSSD', 'DSRRSD', 'DSRRSD', 'DSSSSD', 'DDDDDD'];
const RPLATE_C = ['DDDDDD', 'DSSKSD', 'DSRKSD', 'DSKRSD', 'DKSSSD', 'DDDDDD'];
const RPLATE_PAL = { D: '#2a2218', S: '#8a7a68', R: '#ffcf5a', K: '#1a1410' };
// Kronos: the clock's great hand (pointing +x), the hour hand, a big bronze slash (the echoes)
const HAND = [
  '........................GG.....',
  'DDDDDGGGGGGGGGGGGGGGGGGGLLGG...',
  'DBBBDGLLLLLLLLLLLLLLLLLLLLLLLGG',
  'DDDDDGGGGGGGGGGGGGGGGGGGLLGG...',
  '........................GG.....',
];
const HOUR = ['DDDGGGGGGGGLG..', 'DBDGLLLLLLLLLLG', 'DDDGGGGGGGGLG..'];
const HAND_PAL = { D: '#5a3a18', B: '#ffcf5a', G: '#a8702a', L: '#ffe0a0' };
const ECHO = [
  '..............CW',
  '............CCW.',
  '..........CCBW..',
  '........CCBBW...',
  '......CCBBW.....',
  '....CCBBW.......',
  '..CCBBW.........',
  'CCBW............',
];
const ECHO_PAL = { C: '#5ad8e8', B: '#d89a48', W: '#fff2c8' };

// ------------------------------------------------------------------------------------------------ textures
const T_CAGE = () => tex('stormcage', 96, (q) => {
  q.ring(48, 48, 47, '#9fd8ff', 2); q.ring(48, 48, 43, '#4a7ad8');
  const sq = (r, a0, c) => { for (let i = 0; i < 4; i++) { const a = a0 + i * PI / 2, b = a + PI / 2; q.line(48 + Math.cos(a) * r, 48 + Math.sin(a) * r, 48 + Math.cos(b) * r, 48 + Math.sin(b) * r, c); } };
  sq(41, PI / 4, '#bfe4ff'); sq(29, 0, '#6a9ae8'); sq(20, PI / 4, '#bfe4ff');
  for (let x = 8; x < 88; x += 8) for (let y = 8; y < 88; y += 8) if (Math.hypot(x - 48, y - 48) < 40) q.p(x, y, '#9fd8ff');
});
// Minotaur Charge: the furrow her charge ploughs (a square texture stretched along the path: two ruts, hoof dents, turf)
const T_FURROW = () => tex('furrow', 32, (q) => {
  for (const y of [9, 22]) { q.rect(0, y - 2, 32, 5, '#5a4630'); q.rect(0, y - 1, 32, 3, '#3a2c1c'); for (let x = 0; x < 32; x += 3) { q.p(x, y - 3, '#a89070'); q.p(x + 1, y + 3, '#8a7058'); } }
  for (let x = 2; x < 32; x += 8) { q.disk(x, 15.5, 1.6, '#4a3824'); q.p(x - 1, 15, '#2a1e12'); q.p(x + 1, 15, '#2a1e12'); }
});
// Titan Guard: a round bronze aegis face on the ground under her; its rim wears away as the shield is spent
const T_AEGIS = () => tex('aegis', 64, (q) => {
  q.ring(32, 32, 29, '#3a2a18', 2); q.ring(32, 32, 27, '#c8a050', 3); q.ring(32, 32, 20, '#8a6a30', 1); q.ring(32, 32, 12, '#c8a050', 2);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; q.disk(32 + Math.cos(a) * 25.5, 32 + Math.sin(a) * 25.5, 1.2, '#fff2c0'); q.line(32 + Math.cos(a) * 13, 32 + Math.sin(a) * 13, 32 + Math.cos(a) * 19, 32 + Math.sin(a) * 19, '#a88040'); }
  q.disk(32, 32, 5, '#ffcf5a'); q.disk(32, 32, 2.5, '#fff2c0');
});
const T_HORNS = () => tex('hornring', 64, (q) => {
  // two horns curving forward (+y up in the canvas is "ahead")
  for (const s of [-1, 1]) for (let i = 0; i < 60; i++) { const t = i / 60, a = PI / 2 + s * (PI * .15 + t * PI * .55), r = 12 + t * 18, X = 32 + Math.cos(a) * r * s * -1 * -1, Y = 40 - Math.sin(a) * r; for (let w = 0; w < 4 - t * 3; w++) q.p(32 + s * (6 + t * 22) + (w - 1) * s * .5, 40 - t * t * 30 + w, t > .8 ? '#ffffff' : t > .4 ? '#ffe9a0' : '#c8902a'); }
  q.ring(32, 40, 10, '#c8301a', 2, PI, PI * 2);
});
const T_DRAIN = () => tex('soulsigil', 64, (q) => { for (let arm = 0; arm < 4; arm++) for (let i = 0; i < 90; i++) { const t = i / 90, a = arm * PI / 2 + t * PI * 1.4, r = 4 + t * 26; q.p(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, t < .4 ? '#e0b8ff' : '#7a3ad8'); } q.ring(32, 32, 30, '#5a2aa8'); q.disk(32, 32, 3, '#1a0830'); });
const T_CHAOS = () => tex('chaosrune', 64, (q) => {
  q.ring(32, 32, 30, '#ff5ad8', 2); q.ring(32, 32, 25, '#2a0a24', 3);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, b = a + .45; q.line(32 + Math.cos(a) * 27, 32 + Math.sin(a) * 27, 32 + Math.cos(b) * 20, 32 + Math.sin(b) * 20, i % 2 ? '#ffffff' : '#ff5ad8', 2); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; q.line(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14, 32 + Math.cos(a + 2.4) * 14, 32 + Math.sin(a + 2.4) * 14, '#ff9ae8'); }
});
const T_CHAOSSTAR = () => tex('chaosstar', 32, (q) => { for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; q.line(16, 16, 16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14, i % 2 ? '#ff5ad8' : '#ffffff', i % 2 ? 1 : 2); } q.disk(16, 16, 4, '#2a0a24'); q.ring(16, 16, 5, '#ff5ad8'); });
const T_SUN = () => tex('sundisk', 64, (q) => { for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; for (let r = 18; r < 31; r++) { const w = (31 - r) / 13 * 3; for (let k = -w; k <= w; k++) q.p(32 + Math.cos(a) * r - Math.sin(a) * k, 32 + Math.sin(a) * r + Math.cos(a) * k, r < 24 ? '#ffe9a0' : '#ffcf4a'); } } q.disk(32, 32, 16, '#ffcf4a'); q.disk(32, 32, 12, '#fff2b0'); q.disk(32, 32, 6, '#ffffff'); });
const T_BRAND = () => tex('sunbrand', 64, (q) => { q.ring(32, 32, 30, '#c8902a', 2); q.ring(32, 32, 22, '#ffcf4a'); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; q.line(32 + Math.cos(a) * 10, 32 + Math.sin(a) * 10, 32 + Math.cos(a) * (i % 2 ? 20 : 28), 32 + Math.sin(a) * (i % 2 ? 20 : 28), i % 2 ? '#c8902a' : '#ffe9a0', 2); } q.disk(32, 32, 7, '#2a1a08'); q.ring(32, 32, 8, '#ffcf4a'); });
const T_RETICLE = () => tex('sunreticle', 32, (q) => { q.ring(16, 16, 14, '#ffcf4a', 2); for (let i = 0; i < 4; i++) { const a = i * PI / 2; q.line(16 + Math.cos(a) * 8, 16 + Math.sin(a) * 8, 16 + Math.cos(a) * 15, 16 + Math.sin(a) * 15, '#ffffff', 2); } });
const T_EYE = () => tex('basiliskeye', 96, (q) => {
  // an almond eye along x, a slit pupil, bronze lids, green iris
  for (let x = 0; x < 96; x++) { const t = x / 95, h = Math.sin(t * PI) * 40; for (let y = 0; y < 96; y++) { const d = Math.abs(y - 48); if (d > h + 2) continue; let c = d > h - 1 ? '#c8902a' : d > h - 4 ? '#6a4a18' : '#2a5a1a'; const ir = Math.hypot((x - 48) * .9, y - 48); if (ir < 26 && d <= h - 4) c = ir < 24 ? (ir > 20 ? '#5ad040' : '#8fe05a') : '#1a3a10'; if (Math.abs(x - 48) < 3 && ir < 24) c = '#0a0a06'; q.p(x, y, c); } }
  q.line(46, 30, 46, 66, '#ffffff');
});
const T_CLOCK = () => tex('kronosface', 128, (q) => {
  q.ring(64, 64, 63, '#5a3a18', 2);
  for (let i = 0; i < 60; i++) { const a = i / 60 * PI * 2; q.rect(64 + Math.cos(a) * 59 - 1, 64 + Math.sin(a) * 59 - 1, 3, 3, i % 2 ? '#a8702a' : '#d89a48'); } // the gear teeth
  q.ring(64, 64, 56, '#ffcf5a', 2); q.ring(64, 64, 52, '#a8702a');
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2 - PI / 2; const n = (i % 3 === 0) ? 3 : 1; for (let k = 0; k < n; k++) { const b = a + (k - (n - 1) / 2) * .045; q.line(64 + Math.cos(b) * 42, 64 + Math.sin(b) * 42, 64 + Math.cos(b) * 50, 64 + Math.sin(b) * 50, '#ffe0a0', 2); } }
  for (let i = 0; i < 60; i++) { const a = i / 60 * PI * 2; q.p(64 + Math.cos(a) * 47, 64 + Math.sin(a) * 47, '#d89a48'); }
  q.ring(64, 64, 36, '#a8702a'); for (let i = 0; i < 260; i++) { const t = i / 260, a = t * PI * 5, r = 6 + t * 28; q.p(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, '#6a4a20'); }
  q.disk(64, 64, 5, '#ffcf5a');
});
const T_SLICE = () => tex('kronosslice', 128, (q) => { q.ring(64, 64, 63, '#5ad8e8', 1); q.ring(64, 64, 55, '#9ff0ff', 1); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; q.line(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44, 64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52, '#9ff0ff'); } });
const T_CUT = () => tex('kronoscut', 64, (q) => { for (let x = 0; x < 64; x++) { const w = Math.sin(x / 63 * PI) * 3; for (let k = -w; k <= w; k++) q.p(x, 32 + k, Math.abs(k) < w - 1.5 ? '#ffffff' : Math.abs(k) < w - .5 ? '#9ff0ff' : '#d89a48'); } });
const T_SHARD = () => tex('kronosshard', 32, (q) => { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { if (x < y * .9 && x > y * .1 && y < 30) q.p(x, y, x < y * .9 - 2 && x > y * .1 + 2 && y < 28 ? (y < 14 ? '#9ff0ff' : '#ffe0a0') : '#ffcf5a'); } });

// the Titan Guard bar: one canvas, redrawn when the shield's share changes (one shield runs at a time)
let BAR = null;
function barTex(k) {
  if (typeof document === 'undefined') return null;
  if (!BAR) { const cv = document.createElement('canvas'); cv.width = 32; cv.height = 8; const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; BAR = { cv, t, k: -1 }; }
  if (Math.abs(BAR.k - k) > .01) {
    BAR.k = k; const x = BAR.cv.getContext('2d'); x.clearRect(0, 0, 32, 8);
    x.fillStyle = '#1a1410'; x.fillRect(0, 0, 32, 8); x.fillStyle = '#a89478'; x.fillRect(1, 1, 30, 6); x.fillStyle = '#2a2218'; x.fillRect(2, 2, 28, 4);
    const w = Math.round(28 * Math.max(0, Math.min(1, k))); x.fillStyle = '#e8d8b8'; x.fillRect(2, 2, w, 2); x.fillStyle = '#c8a878'; x.fillRect(2, 4, w, 2);
    BAR.t.needsUpdate = true;
  }
  return BAR.t;
}

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Storm Cage: four small lightning pylons rise round the circle; filaments join their tips into a square cage with
  //      crossed diagonals over a lattice on the ground; every tick a bolt snaps from a pylon to each foe inside
  skill_031: {
    run(c) {
      const e = c.e, R = e.radius, H = e.hits[0], END = H.at + (H.n - 1) * H.every + .35;
      c.point = c.aimPoint(e.range);
      const P = c.point, gy = c.kit.raw.ground(P.x, P.z, P.y), f = c.origin.f;
      play('sfx_031_charge', 1);
      flat(c, T_CAGE(), P, { r: R, rot: f, lift: .06 }, END + .2, (en, k) => { en.obj.material.opacity = Math.min(.9, en.t / .3) * (en.t > END - .2 ? Math.max(0, (END + .2 - en.t) / .4) : 1) * (.8 + .2 * Math.sin(en.t * 20)); });
      const tips = [];
      for (let i = 0; i < 4; i++) {
        const a = f + PI / 4 + i * PI / 2, B = ptAt(P, a, R * .82); B.y = c.kit.raw.ground(B.x, B.z, gy); tips.push({ x: B.x, y: B.y + 1.15, z: B.z });
        bill(c, PYLON, PYLON_PAL, B, { px: .14, depth: 2, outline: '#0a0e18' }, END + .2, (en) => { const t = en.t, up = Math.min(1, t / .35) - (t > END - .1 ? Math.min(1, (t - END + .1) / .3) : 0); en.obj.position.y = B.y - .7 + up * 1.3; });
        c.kit.core(tips[i], { color: '#9fd8ff', r: .1, life: END, upd: (en) => { en.obj.position.y = tips[i].y + Math.sin(en.t * 9 + i) * .05; en.obj.visible = en.t > .3; } });
      }
      // the filaments: the square, both diagonals, and a ring of four from each tip down to the middle
      const mats = [glowMat('#ffffff', .9), glowMat('#9fd8ff', .7)], grp = new THREE.Group(), segs = [];
      const pairs = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
      for (const [a, b] of pairs) { const s1 = segMesh(mats[1], tips[a], tips[b], .08), s0 = segMesh(mats[0], tips[a], tips[b], .03); grp.add(s1, s0); segs.push([s1, s0, a, b]); }
      c.kit.add(grp, END, (en) => {
        grp.visible = en.t > .4; const fl = .55 + .45 * (Math.random() < .2 ? .3 : 1); mats[0].opacity = fl; mats[1].opacity = fl * .7;
        for (const [s1, s0, a, b] of segs) { const A = { ...tips[a] }, B = { ...tips[b] }, sag = Math.sin(en.t * 30 + a) * .06; A.y += sag; B.y -= sag; setSeg(s1, A, B, .08); setSeg(s0, A, B, .03); }
      });
      runStd(c, {
        impact(c, h, Q, foes, i) {
          play('sfx_031_zap', 1);
          if (!foes.length) { const a = tips[i % 4], b = tips[(i + 2) % 4]; bolt(c, a, b, { color: '#9fd8ff', n: 7, jit: .5, life: .14 }); return; }
          for (const fo of foes) {
            const best = tips.reduce((m, t) => (Math.hypot(t.x - fo.pos.x, t.z - fo.pos.z) < Math.hypot(m.x - fo.pos.x, m.z - fo.pos.z) ? t : m), tips[0]);
            bolt(c, best, chest(fo), { color: '#9fd8ff', n: 6, jit: .35, w: .14, life: .16 });
            c.kit.flash(chest(fo), { color: '#bfe4ff', r: .9, life: .1 });
          }
          c.kit.shock(P, { color: '#9fd8ff', r0: R * .3, r1: R, life: .22, opacity: .6 });
        },
      });
    },
    icon(d) {
      d.ring(12, 15, 9, '#4a7ad8', 0, PI * 2); for (const [x, y] of [[4, 8], [20, 8], [4, 21], [20, 21]]) { d.rect(x - 1, y - 5, 3, 6, '#5a6a88'); d.rect(x - 1, y - 7, 3, 2, '#ffffff'); }
      d.line(4, 3, 20, 3, '#9fd8ff'); d.line(4, 3, 20, 15, '#bfe4ff'); d.line(20, 3, 4, 15, '#bfe4ff'); d.line(4, 15, 20, 15, '#9fd8ff');
      d.line(12, 6, 10, 11, '#ffffff'); d.line(10, 11, 13, 11, '#ffffff'); d.line(13, 11, 11, 17, '#ffffff');
    },
    sfx: {
      sfx_031_charge: { rv: .3, f(A, t) { const z = A.tone(t, { w: 'sawtooth', fc: [[0, 80], [.6, 160]], a: .2, h: .3, d: .3, v: .07, filt: ['bandpass', 1200, 2] }); A.lfo(t, .8, 30, 30, z.osc.frequency, 'square'); A.crk(t, .7, [20, 90], .12, 3500); } },
      sfx_031_zap: { gap: .05, rv: .2, f(A, t) { const z = A.tone(t, { w: 'sawtooth', f: 180, a: .002, d: .12, v: .14, filt: ['bandpass', 2600, 1] }); A.lfo(t, .12, 47, 120, z.osc.frequency, 'square'); A.crk(t, .1, 220, .25, 4000); A.nz(t, { type: 'highpass', f: 5000, d: .04, v: .3 }); } },
    },
  },

  // ---- Minotaur Charge: a horned red-gold bull's head looms ahead of her and lowers; dust funnels out behind as she runs;
  //      the impact throws a horn-shaped shock on the ground, stone chips and a ring; those behind the first foe reel
  skill_032: {
    run(c) {
      const p = c.p, e = c.e;
      // (runner: a dash's 'first'/'behind' blows are struck by the dash itself; it would also schedule them as plain
      //  pulses round her: drop those, the dash alone carries them; see "for the merge")
      const pulses0 = c.pulses; c.pulses = function () { return this; };
      let head = null, lastDust = -1, ended = false, start = null;
      runStd(c, {
        dashStart(c) {
          play('sfx_032_bellow', 1); start = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          c.kit.groundMark(p.pos, { kind: 'crack', r: .9, color: '#8a7058', life: 1.2 });
          head = bill(c, BULL, BULL_PAL, at(p, p.facing, 1.2, 1.3), { px: .16, depth: 2, outline: '#2a0606', opacity: .8 }, .9, (en, k) => {
            const P = at(p, p.facing, 1.1, 1.25 - Math.min(1, en.t / .2) * .45); en.obj.position.set(P.x, P.y, P.z);
            en.obj.rotateX(Math.min(1, en.t / .2) * .5); setOpacity(en.obj, ended ? Math.max(0, .8 - (en.t - (en.endT ??= en.t)) * 4) : .8);
          });
          c.kit.trail(() => (ended ? null : { x: p.pos.x, y: p.pos.y + .2, z: p.pos.z }), { color: '#a89070', size: .28, life: .55, dur: .8, every: .02, jitter: .35, rise: .5 });
        },
        dashStep(c, pos) {
          if (c.t - lastDust > .05) {
            lastDust = c.t; const f = p.facing;
            for (const s of [-1, 1]) c.kit.debris({ x: pos.x - Math.sin(f) * .5, y: pos.y + .1, z: pos.z - Math.cos(f) * .5 }, { n: 1, colors: ['#a89070', '#c8b090'], size: .14, speed: 2.5, up: 1.5, life: .5, a0: f + PI + s * .6, spread: .3 });
            play('sfx_032_hoof', .7);
          }
        },
        dashEnd(c, pos, wall) {
          ended = true;
          if (start) { const dx = pos.x - start.x, dz = pos.z - start.z, L = Math.hypot(dx, dz);
            if (L > .4) flat(c, T_FURROW(), { x: (start.x + pos.x) / 2, y: (start.y + pos.y) / 2, z: (start.z + pos.z) / 2 }, { w: L + .6, h: 1.5, rot: Math.atan2(dx, dz) - PI / 2, lift: .045, order: 3 }, 2.6, (en, k) => { en.obj.material.opacity = k < .7 ? .95 : (1 - k) / .3 * .95; }); }
          flat(c, T_HORNS(), pos, { r: 1.9, rot: p.facing + PI, lift: .07 }, .8, (en, k) => { en.obj.scale.setScalar(3.8 * (.7 + .3 * Math.min(1, en.t / .12))); en.obj.material.opacity = k < .5 ? 1 : (1 - k) * 2; });
          c.kit.shock(at(p, p.facing, .8, 0), { color: '#ffcf4a', r0: .3, r1: 2.4, life: .35 });
          c.kit.debris(at(p, p.facing, .9, .3), { n: 7, colors: ['#8a7058', '#c8a878', '#5a4a3a'], size: .16, speed: 4, up: 4.5, life: .9, a0: p.facing - .9, spread: 1.8 });
          c.kit.groundMark(at(p, p.facing, .9, 0), { kind: 'crack', r: 1.3, color: '#e0b070', life: 1.6 });
          play('sfx_032_crash', 1.2); c.g.shake?.(.3); c.g.hitstop?.(.06);
        },
        impact(c, h, P, foes) {
          for (const f of foes) { c.kit.flash(chest(f), { color: h.cond === 'others' ? '#ffcf8a' : '#ffffff', r: h.cond === 'others' ? 1 : 1.8, life: .18 }); if (h.cond !== 'others') c.kit.wall(f.pos, { color: '#c8301a', r0: .3, r1: 1.6, h: .7, layers: 3, life: .35 }); }
        },
      });
      c.pulses = pulses0;
    },
    icon(d) {
      for (const [y, x0, x1] of [[13, 1, 5], [17, 2, 6], [21, 1, 4]]) d.line(x0, y, x1, y, '#a89070');
      d.poly([[8, 10], [20, 10], [18, 20], [14, 23], [10, 20]], '#c8301a'); d.p(11, 14, '#ffcf4a'); d.p(17, 14, '#ffcf4a'); d.rect(12, 19, 4, 2, '#5a0a08');
      d.line(8, 10, 3, 4, '#ffe9a0', 2); d.line(20, 10, 23, 3, '#ffe9a0', 2); d.p(3, 3, '#ffffff'); d.p(23, 2, '#ffffff');
    },
    sfx: {
      sfx_032_bellow: { rv: .4, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 90], [.3, 120], [.6, 70]], a: .05, d: .5, v: .1, filt: ['lowpass', 700, 3] }); A.nz(t, { buf: 'brown', type: 'bandpass', q: 2, f: 400, a: .05, d: .4, v: .4 }); } },
      sfx_032_hoof: { gap: .06, rv: .15, f(A, t) { A.tone(t, { fc: [[0, 120], [.06, 60]], d: .07, v: .35 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .06, v: .4 }); } },
      sfx_032_crash: { rv: .4, f(A, t) { A.tone(t, { fc: [[0, 140], [.3, 40]], a: .002, d: .35, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2400], [.4, 200]], d: .4, v: .9 }); A.crk(t, .35, [100, 15], .3, 1800, 'bandpass', 1); A.metal(t + .01, 330, [1, 2.4], [.4, .2], [.3, .2], .07); } },
    },
  },

  // ---- Soul Siphon: a purple thread binds the foe to her; four pulses run back along it, pale soul motes drift from the
  //      foe to her chest, a drain spiral turns under the foe; each pulse heals her with a small green-white glint
  skill_033: {
    run(c) {
      const p = c.p, e = c.e, H = e.hits[0], END = H.at + (H.n - 1) * H.every + .2;
      play('sfx_033_bind', 1);
      runStd(c, {
        tail: .3,
        end() { },
      });
      const t = c.markTgt;
      if (!t) { c.kit.flash(at(p, p.facing, 1.5, 1.2), { color: '#a060ff', r: 1, life: .2 }); return; }
      const me = () => ({ x: p.pos.x, y: p.pos.y + 1.15 + (p.lift || 0), z: p.pos.z }), foe = () => chest(t);
      flat(c, T_DRAIN(), t.pos, { r: (t.radius || .5) + 1.1, lift: .07 }, END, (en, k) => { if (t.dead) return false; en.obj.position.x = t.pos.x; en.obj.position.z = t.pos.z; en.obj.rotation.z += .08; en.obj.material.opacity = Math.min(1, en.t / .15) * (k > .85 ? (1 - k) / .15 : .9); });
      // the thread: purple cubes on a waving line
      const N = 20, grp = new THREE.Group();
      for (let i = 0; i < N; i++) { const m = softSprite(i % 2 ? '#5a2aa8' : '#c890ff', .9); m.scale.setScalar(.17); grp.add(m); }
      const pt = (s, tt) => { const A = foe(), B = me(), dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) || 1, w = Math.sin(s * PI) * Math.sin(tt * 10 + s * 7) * .18; return { x: A.x + dx * s - dz / L * w, y: A.y + (B.y - A.y) * s + Math.sin(s * PI) * .35, z: A.z + dz * s + dx / L * w }; };
      c.kit.add(grp, END, (en) => { if (t.dead) return false; grp.visible = en.t > .08; grp.children.forEach((m, i) => { const q = pt((i + .5) / N, en.t); m.position.set(q.x, q.y, q.z); }); });
      // soul motes drifting from the foe to her chest
      c.kit.add(null, END - .15, (en) => {
        if (t.dead || Math.random() > .35) return;
        const s0 = Math.random() * .2;
        spr(c, T_MOTE(), pt(s0, en.t), .28, .5, (m, k) => { const q = pt(Math.min(1, s0 + k * .9), en.t + m.t); m.obj.position.set(q.x, q.y + Math.sin(m.t * 12) * .08, q.z); m.obj.material.opacity = k < .8 ? .9 : (1 - k) * 4.5; });
      });
      // the pulses: a bright bead runs back along the thread per tick; she glints green as it reaches her
      for (let i = 0; i < H.n; i++) c.at(H.at + i * H.every, null, () => {
        if (t.dead) return;
        c.kit.flash(foe(), { color: '#c890ff', r: .9, life: .12 });
        c.kit.core(foe(), { color: '#e0b8ff', r: .12, life: .22, upd: (en, k) => { const q = pt(k, c.t); en.obj.position.set(q.x, q.y, q.z); } });
        c.at(c.t + .2, null, () => { spark(c, me(), 4, { colors: ['#b0ffb0', '#ffffff', '#e0b8ff'], speed: .8, gravity: -1.5, life: .4, size: .07 }); });
        play('sfx_033_pulse', .8 + i * .1);
      });
    },
    icon(d) {
      // (Roy 30.10, no look-alikes: a soul spiralling up out of a foe, not a diagonal of beads like the Venom Trail's)
      d.disk(6, 13, 2.6, '#4a3a5a'); d.poly([[2, 23], [10, 23], [9, 16], [3, 16]], '#4a3a5a');
      for (let i = 0; i <= 18; i++) { const t = i / 18, a = t * PI * 3.2, r = 1.5 + t * 3.5; d.disk(13 + t * 4 + Math.cos(a) * r, 19 - t * 13 + Math.sin(a) * r * .5, 1 + t * .5, i % 3 ? '#c890ff' : '#7a3ad8'); }
      d.disk(19, 4, 2.4, '#e0b8ff'); d.line(19, 1, 19, 7, '#b0ffb0'); d.line(16, 4, 22, 4, '#b0ffb0');
    },
    sfx: {
      sfx_033_bind: { rv: .5, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 220], [1, 180]], a: .1, h: .6, d: .3, v: .07, vib: [5, 30, .1] }); A.tone(t, { w: 'sawtooth', f: 55, a: .1, h: .6, d: .3, v: .05, filt: ['lowpass', 400, 2] }); } },
      sfx_033_pulse: { gap: .1, rv: .4, f(A, t) { A.tone(t, { fc: [[0, 660], [.18, 990]], a: .01, d: .2, v: .05 }); A.nz(t, { type: 'bandpass', q: 4, fc: [[0, 800], [.2, 2400]], d: .2, v: .12 }); } },
    },
  },

  // ---- Chaos Edict: a magenta-black rune clamps round the foe (a ring of angular glyphs closing in, a star over its head);
  //      her next blow sets it off, or it goes off by itself at the end: six broken panels snap inward, then a violet burst
  skill_034: {
    run(c) {
      const p = c.p, e = c.e, DET = e.hits[0];
      play('sfx_034_mark', 1);
      let ring = null, star = null, unwrap = null, done = false;
      const pieces = () => { if (ring && !ring.dead) ring.kill(); if (star && !star.dead) star.kill(); };
      runStd(c, {
        impact(c, h, P, foes) {
          if (h.phase !== 'detonate') return;
          done = true; unwrap?.(); const f = foes[0] || c.markTgt; pieces();
          if (!f) return;
          const Q = chest(f);
          for (let i = 0; i < 6; i++) {
            const a = i / 6 * PI * 2;
            lay(c, PANEL, PANEL_PAL, ptAt(Q, a, 1.6), { px: .12, depth: 1, outline: '#0a0208', yaw: a + PI }, .3, (en, k) => { const q = Math.min(1, en.t / .12), d = 1.6 - q * 1.2; const B = ptAt(Q, a, d); en.obj.position.set(B.x, Q.y, B.z); setOpacity(en.obj.userData.inner, en.t < .14 ? 1 : Math.max(0, 1 - (en.t - .14) / .12)); });
          }
          c.at(c.t + .12, null, () => {
            c.kit.flash(Q, { color: '#c86aff', r: 2.6, life: .25 });
            c.kit.shock(f.pos, { color: '#ff5ad8', r0: .3, r1: 2.6, life: .35 });
            c.kit.debris(Q, { n: 8, colors: ['#ff5ad8', '#2a0a24', '#c86aff'], size: .12, speed: 4, up: 3, life: .6 });
            flat(c, T_CHAOS(), f.pos, { r: 1.6, lift: .07 }, .7, (en, k) => { en.obj.scale.setScalar(3.2 * (1 + k * .8)); en.obj.material.opacity = 1 - k; en.obj.rotation.z -= .1; });
            play('sfx_034_boom', 1.2); c.g.shake?.(.2);
          });
          play('sfx_034_snap', 1);
          if (f.marked > c.g.time) f.marked = c.g.time; // (the rune is spent)
        },
      });
      const t = c.markTgt;
      if (!t) { c.kit.flash(at(p, p.facing, 2, 1), { color: '#ff5ad8', r: 1, life: .2 }); return; }
      const R0 = (t.radius || .5) + .55;
      ring = flat(c, T_CHAOS(), t.pos, { r: 2.4, lift: .075 }, DET.at + .1, (en) => { if (t.dead) { pieces(); return false; } const q = Math.min(1, en.t / .28), r = 2.4 + (R0 - 2.4) * (1 - (1 - q) ** 3); en.obj.position.x = t.pos.x; en.obj.position.z = t.pos.z; en.obj.scale.setScalar(r * 2); en.obj.rotation.z += .06; en.obj.material.opacity = .85 + .15 * Math.sin(en.t * 14); });
      ring.launched = true;
      star = spr(c, T_CHAOSSTAR(), chest(t), .7, DET.at + .1, (en) => { if (t.dead) return false; en.obj.position.set(t.pos.x, t.pos.y + (t.T?.height || 1.6) + .6, t.pos.z); en.obj.material.rotation -= .08; en.obj.scale.setScalar(.7 + .1 * Math.sin(en.t * 8)); });
      star.launched = true;
      // the mark lands as the rune closes; her next blow on that foe sets it off now (no luck: one detonation, always)
      c.at(.28, null, () => { if (!t.dead) { c.core.cc(c, t, e.cc[0]); c.kit.flash(chest(t), { color: '#ff5ad8', r: 1, life: .12 }); play('sfx_034_clamp', 1); } });
      const own = Object.prototype.hasOwnProperty.call(t, 'damage') ? t.damage : undefined, base = t.damage;
      const wrap = function (amount, from, o = {}) {
        const r = base.call(this, amount, from, o);
        if (!done && c.flags.full !== true && !o.dot && !o.shade && c.t > .3 && c.t < DET.at - .02 && !c.done) { done = true; c.at(c.t, 'detonate', () => { c.flags.full = true; resolveHit(c, DET, 0, null, true); c.flags.full = false; }); }
        return r;
      };
      t.damage = wrap;
      unwrap = () => { if (t.damage === wrap) { if (own) t.damage = own; else delete t.damage; } unwrap = null; };
      const off = c.core.on((ev) => { if (ev.cast === c && (ev.type === 'cleanup' || ev.type === 'cancel')) { unwrap?.(); off(); } });
    },
    icon(d) {
      d.disk(12, 12, 10, '#2a0a24'); d.ring(12, 12, 10, '#ff5ad8', 0, PI * 2, 2);
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; d.poly([[12 + Math.cos(a - .3) * 9, 12 + Math.sin(a - .3) * 9], [12 + Math.cos(a + .3) * 9, 12 + Math.sin(a + .3) * 9], [12 + Math.cos(a) * 5, 12 + Math.sin(a) * 5]], i % 2 ? '#ff5ad8' : '#c86aff'); }
      d.disk(12, 12, 2.5, '#ffffff');
    },
    sfx: {
      sfx_034_mark: { rv: .4, f(A, t) { A.tone(t, { w: 'square', f: 233, a: .02, d: .4, v: .04, filt: ['lowpass', 1200, 2] }); A.tone(t, { w: 'square', f: 247, a: .02, d: .4, v: .04, filt: ['lowpass', 1200, 2] }); A.tone(t, { f: 349, a: .02, d: .4, v: .04 }); } },
      sfx_034_clamp: { rv: .3, f(A, t) { A.metal(t, 740, [1, 1.41, 2.3], [.5, .3, .2], [.2, .15, .1], .07); A.nz(t, { type: 'bandpass', q: 3, f: 2000, d: .08, v: .3 }); } },
      sfx_034_snap: { rv: .3, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 3000], [.1, 8000]], d: .1, v: .5 }); A.crk(t, .1, 300, .3, 5000); } },
      sfx_034_boom: { rv: .55, f(A, t) { A.tone(t, { fc: [[0, 180], [.4, 45]], a: .002, d: .45, v: .7 }); A.nz(t, { type: 'lowpass', fc: [[0, 4000], [.4, 300]], d: .45, v: .7 }); A.tone(t, { w: 'square', fc: [[0, 466], [.3, 233]], a: .005, d: .3, v: .05, filt: ['lowpass', 1500, 2] }); } },
    },
  },

  // ---- Sunbrand Verdict: a rayed sun disk flares behind her, folds into a golden spear that leaps up; a sun reticle marks
  //      the foe; the spear lands as a sharp vertical beam, halo fragments fly, and a sun-brand sigil stays scorched
  skill_035: {
    run(c) {
      const p = c.p, e = c.e, HIT = e.hits[0].at;
      play('sfx_035_rise', 1);
      spr(c, T_SUN(), at(p, p.facing, -.5, 1.6), 1.6, .4, (en, k) => {
        const P = at(p, p.facing, -.5, 1.6 + (p.lift || 0)); en.obj.position.set(P.x, P.y, P.z); en.obj.material.rotation += .05;
        const q = Math.max(0, (en.t - .2) / .15); en.obj.scale.set(1.6 * (1 - q * .9) * Math.min(1, en.t / .1 + .3), 1.6 * (1 + q * .8) * Math.min(1, en.t / .1 + .3), 1); en.obj.material.opacity = q > .8 ? (1 - q) * 5 : 1;
      });
      runStd(c, {
        impact(c, h, P, foes) {
          const f = foes[0] || c.markTgt, Q = f ? { x: f.pos.x, y: f.pos.y, z: f.pos.z } : P;
          const beam = new THREE.Mesh(BOX, glowMat('#fff2b0', 1)), core = new THREE.Mesh(BOX, glowMat('#ffffff', 1));
          const grp = new THREE.Group(); grp.add(beam, core); beam.scale.set(.7, 14, .7); core.scale.set(.25, 14, .25); grp.position.set(Q.x, Q.y + 7, Q.z);
          c.kit.add(grp, .45, (en, k) => { beam.material.opacity = (1 - k) * .8; core.material.opacity = 1 - k * k; const w = 1 - k * .7; beam.scale.x = beam.scale.z = .7 * w; });
          c.kit.flash({ x: Q.x, y: Q.y + 1.2, z: Q.z }, { color: '#ffe9a0', r: 2.4, life: .22 });
          c.kit.shock(Q, { color: '#ffcf4a', r0: .3, r1: 2.2, life: .35 });
          c.kit.debris({ x: Q.x, y: Q.y + 1.6, z: Q.z }, { n: 10, colors: ['#ffcf4a', '#fff2b0', '#c8902a'], size: .12, speed: 3.5, up: 2, life: .7, gravity: 6 });
          flat(c, T_BRAND(), Q, { r: 1.3, lift: .07 }, 2.6, (en, k) => { en.obj.material.opacity = k < .7 ? .95 : .95 * (1 - k) / .3; });
          play('sfx_035_beam', 1.2); c.g.shake?.(.18); c.g.hitstop?.(.05);
        },
      });
      const t = c.markTgt;
      // the spear: up from her, then down onto the foe (or the aimed spot)
      const T0 = .3, TOP = .4;
      const spear = new THREE.Group(), sv = voxel(SUNSPEAR, SUNSPEAR_PAL, { px: .1, depth: 2, outline: '#3a2808' }); spear.add(sv); sv.position.x = -.95;
      c.kit.add(spear, HIT + .02, (en) => {
        const tt = en.t; spear.visible = tt > T0;
        const Q = t && !t.dead ? t.pos : c.aimPoint(e.range), S = at(p, p.facing, -.4, 2);
        if (tt < TOP) { const q = (tt - T0) / (TOP - T0); spear.position.set(S.x, S.y + q * 6, S.z); spear.rotation.set(0, 0, PI / 2); }
        else { const q = Math.min(1, (tt - TOP) / (HIT - TOP)); spear.position.set(Q.x, Q.y + 9 - q * 8.6, Q.z); spear.rotation.set(0, 0, -PI / 2); }
      });
      if (t) flat(c, T_RETICLE(), t.pos, { r: (t.radius || .5) + .5, lift: .08 }, HIT, (en) => { if (t.dead) return false; en.obj.position.x = t.pos.x; en.obj.position.z = t.pos.z; en.obj.rotation.z -= .1; en.obj.scale.setScalar(((t.radius || .5) + .5) * 2 * (1.6 - .6 * Math.min(1, en.t / HIT))); });
    },
    icon(d) {
      d.disk(12, 7, 5, '#ffcf4a'); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; d.line(12 + Math.cos(a) * 5, 7 + Math.sin(a) * 5, 12 + Math.cos(a) * 7.5, 7 + Math.sin(a) * 7.5, '#ffe9a0'); }
      d.rect(11, 9, 3, 13, '#fff2b0'); d.line(12, 9, 12, 22, '#ffffff'); d.ring(12, 21, 6, '#c8902a', PI, PI * 2); d.line(5, 23, 19, 23, '#ffcf4a');
    },
    sfx: {
      sfx_035_rise: { rv: .6, f(A, t) { A.choir(t, [69, 73, 76], .1, .15, .3, .08); A.tone(t, { f: 1760, a: .05, d: .3, v: .03 }); A.nz(t + .3, { type: 'bandpass', q: 3, fc: [[0, 1500], [.12, 5000]], d: .1, v: .2 }); } },
      sfx_035_beam: { rv: .6, f(A, t) { A.nz(t, { type: 'highpass', f: 2500, d: .08, v: .5 }); A.tone(t, { fc: [[0, 1760], [.4, 880]], a: .002, d: .5, v: .08 }); A.tone(t, { fc: [[0, 150], [.3, 50]], d: .35, v: .6 }); A.metal(t, 1318, [1, 2.4, 3.9], [.5, .3, .15], [.8, .5, .3], .06); } },
    },
  },

  // ---- Titan Guard: a stone cuirass locks over her chest; three rune plates circle her waist; a stone-rimmed bar over her
  //      head shows the shield; the plates crack as it is spent and the cuirass crumbles when it breaks or runs out
  skill_036: {
    run(c) {
      const p = c.p, e = c.e, B = e.buff, DUR = B.dur, r = p.rig, g = c.g;
      wardHero(g);
      play('sfx_036_form', 1);
      let S = null, broke = false, ok = true;
      const live = () => ok && !broke && (c.t < .25 || (S && WARD.shield === S && S.hp > 0 && S.until > g.time));
      const crumble = (why) => {
        if (broke) return; broke = true;
        const Q = { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z };
        c.kit.debris(Q, { n: 9, colors: ['#7a6a58', '#a89478', '#2a2218'], size: .13, speed: 2.5, up: 2.5, life: .8 });
        spark(c, Q, 5, { colors: ['#c8b898'], speed: .8, gravity: -.4, life: .7, size: .1 });
        play(why === 'broken' ? 'sfx_036_break' : 'sfx_036_fade', 1);
      };
      // the cuirass on her torso
      const cu = voxel(CUIRASS, CUIRASS_PAL, { px: .055, depth: 2, outline: '#120c08' });
      c.kit.add(cu, DUR + .3, (en, k, dt, cam) => {
        onBone(cu, r?.torso, { x: 0, y: .3, z: .12 }); if (cam) cu.quaternion.copy(cam.quaternion);
        const s = Math.min(1, en.t / .2); cu.scale.setScalar(.5 + .5 * s); setOpacity(cu, s);
        if (!live()) { crumble(S && S.hp <= 0 ? 'broken' : 'expired'); return false; }
      });
      // three rune plates round her waist, cracking as the shield is spent
      for (let i = 0; i < 3; i++) {
        const whole = voxel(RPLATE, RPLATE_PAL, { px: .09, depth: 1, outline: '#120c08' }), cracked = voxel(RPLATE_C, RPLATE_PAL, { px: .09, depth: 1, outline: '#120c08' }), grp = new THREE.Group(); grp.add(whole, cracked); cracked.visible = false;
        c.kit.add(grp, DUR + .3, (en, k, dt, cam) => {
          const a = c.t * 2.2 + i * PI * 2 / 3; grp.position.set(p.pos.x + Math.sin(a) * 1.05, p.pos.y + .75 + Math.sin(c.t * 3 + i) * .06, p.pos.z + Math.cos(a) * 1.05); if (cam) grp.quaternion.copy(cam.quaternion);
          const share = S ? S.hp / S.max : 1, gone = share < (2 - i) / 3 + 1e-6 && share < 1 - 1e-6 ? (share <= (2 - i) / 3 - 1 / 6 ? 2 : 1) : 0;
          if (gone === 1 && !cracked.visible) { cracked.visible = true; whole.visible = false; }
          if (gone === 2 || !live()) { c.kit.debris(grp.position, { n: 3, colors: ['#8a7a68', '#ffcf5a'], size: .08, speed: 1.6, up: 1.5, life: .5 }); return false; }
        });
      }
      // the aegis on the ground, following her; dims with the shield's share
      flat(c, T_AEGIS(), p.pos, { r: 1.15, opacity: 0, lift: .045 }, DUR + .3, (en) => {
        const t = en.t, m = en.obj; m.position.set(p.pos.x, c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .045, p.pos.z); m.rotation.z = -t * .3;
        const share = S ? S.hp / S.max : 1, s = Math.min(1, t / .25); m.scale.set(2.3 * (.6 + .4 * s), 2.3 * (.6 + .4 * s), 1);
        m.material.opacity = s * (.35 + .5 * share); if (!live()) return false;
      });
      // the bar over her head
      spr(c, barTex(1), p.pos, .9, DUR + .3, (en) => { en.obj.position.set(p.pos.x, p.pos.y + 2.55 + (p.lift || 0), p.pos.z); en.obj.scale.set(1.1, .28, 1); const tt = barTex(S ? S.hp / S.max : 1); if (tt) en.obj.material.map = tt; if (!live()) return false; }, { depthTest: false });
      runStd(c, {
        buffAt: .12, tail: DUR + .3,
        buff(c) {
          if (!holds(c)) { ok = false; return; }
          replaceOlder(c);
          const mx = g.hero?.maxHp || p.maxHp || 100;
          // one shield: a recast replaces it (full again), it never adds up
          S = WARD.shield = { p, hp: mx * B.shield, max: mx * B.shield, until: g.time + DUR, onHit: (take, share) => { spark(c, { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, 4, { colors: ['#c8b898', '#ffcf5a'], speed: 2, gravity: 5, life: .35, size: .08 }); play('sfx_036_hit', .9); } };
          WARD.cc = WARD.cc.filter((x) => x.until > g.time); WARD.cc.push({ k: B.cc, until: g.time + DUR });
          c.kit.shock(p.pos, { color: '#a89478', r0: .3, r1: 1.6, life: .35 });
          c.kit.runes(p.pos, { n: 3, r: .85, color: '#ffcf5a', life: .7, rise: .8, size: .34, seed: 4 });
        },
      });
    },
    icon(d) {
      d.poly([[5, 4], [9, 6], [15, 6], [19, 4], [20, 12], [17, 20], [12, 22], [7, 20], [4, 12]], '#7a6a58'); d.poly([[7, 7], [12, 8], [17, 7], [17, 12], [12, 19], [7, 12]], '#a89478');
      d.rect(11, 10, 3, 4, '#ffcf5a'); d.line(4, 12, 20, 12, '#2a2218');
      d.rect(1, 1, 22, 2, '#1a1410'); d.rect(2, 1, 14, 1, '#e8d8b8');
      for (const [x, y] of [[2, 19], [20, 18], [11, 23]]) d.rect(x, y, 2, 2, '#8a7a68');
    },
    sfx: {
      sfx_036_form: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.3, 900]], a: .05, d: .3, v: .5 }); A.tone(t + .15, { fc: [[0, 160], [.1, 70]], d: .12, v: .5 }); A.metal(t + .15, 440, [1, 2.76], [.4, .2], [.3, .2], .06); } },
      sfx_036_hit: { gap: .08, rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, f: 1400, d: .06, v: .5 }); A.crk(t, .08, 200, .2, 3000); A.tone(t, { fc: [[0, 220], [.06, 110]], d: .07, v: .3 }); } },
      sfx_036_break: { rv: .45, f(A, t) { A.crk(t, .4, [160, 20], .35, 1600, 'bandpass', 1); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1600], [.4, 200]], d: .4, v: .6 }); A.tone(t, { fc: [[0, 120], [.3, 50]], d: .3, v: .4 }); } },
      sfx_036_fade: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 900], [.4, 200]], a: .05, d: .4, v: .35 }); } },
    },
  },

  // ---- Basilisk Gaze: a long green-bronze eye opens on the ground along her line of sight, its slit pupil lit; a gaze ray
  //      flashes down it; a crust of stone creeps up each foe it struck and crumbles away (never a full petrify)
  skill_078: {
    run(c) {
      const p = c.p, e = c.e, HIT = e.hits[0].at, L = e.range, f = c.origin.f;
      play('sfx_078_open', 1);
      const mid = { x: c.origin.x + Math.sin(f) * (L / 2 + .3), y: c.origin.y, z: c.origin.z + Math.cos(f) * (L / 2 + .3) };
      flat(c, T_EYE(), mid, { w: L, h: .1, rot: f - PI / 2, lift: .07 }, HIT + .8, (en, k) => { const t = en.t, o = Math.min(1, Math.max(0, (t - .04) / (HIT - .1))), close = t > HIT + .25 ? Math.min(1, (t - HIT - .25) / .4) : 0; en.obj.scale.y = Math.max(.05, 2.6 * Math.sin(o * PI / 2) * (1 - close)); en.obj.material.opacity = .95 * (1 - close * .6); });
      runStd(c, {
        impact(c, h, P, foes) {
          const A = { x: c.origin.x + Math.sin(f) * .6, y: c.origin.y + 1.3, z: c.origin.z + Math.cos(f) * .6 }, B = { x: c.origin.x + Math.sin(f) * L, y: c.origin.y + .6, z: c.origin.z + Math.cos(f) * L };
          const m0 = glowMat('#8fe05a', .8), m1 = glowMat('#ffffff', 1), grp = new THREE.Group(); grp.add(segMesh(m0, A, B, .35), segMesh(m1, A, B, .1));
          c.kit.add(grp, .25, (en, k) => { m0.opacity = .8 * (1 - k); m1.opacity = 1 - k; });
          play('sfx_078_ray', 1.1);
          for (const fo of foes) {
            const fr = (fo.radius || .5) * .9, Hh = fo.T?.height || 1.6;
            c.kit.groundMark(fo.pos, { kind: 'crack', r: fr + .6, color: '#8a8a78', life: 1.4 });
            for (let i = 0; i < 10; i++) {
              const a = i * 2.4, y0 = (i / 10) * Hh * .85, d = fr * (1 - i / 14), sz = .16 + (i % 3) * .04, cm = softSprite(i % 3 ? '#8a8a78' : '#a8905a', 1); cm.scale.setScalar(sz * 1.6);
              c.kit.add(cm, 1.3, (en, k) => { if (fo.dead) return false; const appear = en.t > i * .04; cm.visible = appear; cm.position.set(fo.pos.x + Math.sin(a) * d, fo.pos.y + .15 + y0, fo.pos.z + Math.cos(a) * d); cm.material.opacity = k < .75 ? 1 : (1 - k) * 4; }).launched = true;
            }
            c.at(c.t + 1.2, null, () => { if (!fo.dead) c.kit.debris(chest(fo), { n: 4, colors: ['#8a8a78', '#5a5a48'], size: .1, speed: 1.6, up: 1.5, life: .5 }); });
            c.kit.flash(chest(fo), { color: '#8fe05a', r: 1, life: .14 });
          }
          if (foes.length) play('sfx_078_stone', 1);
        },
      });
    },
    icon(d) {
      d.poly([[1, 12], [8, 5], [16, 5], [23, 12], [16, 19], [8, 19]], '#c8902a'); d.poly([[3, 12], [9, 7], [15, 7], [21, 12], [15, 17], [9, 17]], '#2a5a1a');
      d.disk(12, 12, 4.5, '#8fe05a'); d.rect(11, 8, 2, 8, '#0a0a06'); d.p(10, 9, '#ffffff');
      for (const [x, y] of [[3, 21], [6, 22], [19, 21]]) d.rect(x, y, 2, 2, '#8a8a78');
    },
    sfx: {
      sfx_078_open: { rv: .3, f(A, t) { A.nz(t, { type: 'highpass', f: 3800, a: .1, d: .25, v: .2, am: [20, .6] }); A.tone(t, { w: 'triangle', fc: [[0, 180], [.35, 140]], a: .1, d: .3, v: .08, vib: [6, 25, .05] }); } },
      sfx_078_ray: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2400], [.2, 900]], d: .2, v: .4 }); A.tone(t, { w: 'sawtooth', fc: [[0, 330], [.2, 220]], d: .2, v: .05, filt: ['lowpass', 1500, 2] }); } },
      sfx_078_stone: { rv: .35, f(A, t) { A.crk(t, .5, [180, 20], .3, 1400, 'bandpass', 1); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, a: .05, d: .4, v: .4 }); } },
    },
  },

  // ---- KRONOS SUNDERING (ultimate III): a bronze clock face spreads round her while a giant clock hand sweeps the sky over
  //      it and jolts to a stop; the world fractures into overlapping time-slices (1.0 s); three delayed echoes of her heavy
  //      strike land from three angles, each cutting the face; the last blow shatters the clock into luminous shards
  skill_090: {
    run(c) {
      const p = c.p, e = c.e, R = e.radius, C0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, f0 = c.origin.f;
      const FR = e.hits[0].at, EC = e.hits[1], SH = e.hits[2].at, gy = c.kit.raw.ground(C0.x, C0.z, C0.y), life = SH + 1.2, HY = .35;
      p.inv = Math.max(p.inv || 0, FR + .1);
      play('sfx_090_tick', 1.1);
      c.kit.telegraph(C0, { r: R, life: FR, color: '#d89a48' });
      let shattered = false, stopA = null;
      const face = flat(c, T_CLOCK(), C0, { r: R, y: gy, lift: .06, opacity: 0 }, life, (en) => { const t = en.t; en.obj.material.opacity = shattered ? 0 : Math.min(.92, t / .5); en.obj.rotation.z = t < FR ? -t * .3 : -FR * .3; });
      // the hands on the face: they drop onto it, the great hand sweeps fast and slows, then stops dead mid-turn
      const hand = (rows, px, sp, len) => lay(c, rows, HAND_PAL, { x: C0.x, y: gy + HY, z: C0.z }, { px, depth: 2, outline: '#2a1808', opacity: .92 }, SH + .05, (en, k) => {
        const t = en.t; let a;
        if (t < FR - .15) a = f0 + sp * (t - t * t / (2 * (FR - .15)) * .6); else a = (stopA ??= f0 + sp * ((FR - .15) - (FR - .15) / 2 * .6));
        if (t >= FR - .15 && t < FR - .05) a += Math.sin((t - FR + .15) * 120) * .03; // (the jolt)
        en.obj.rotation.y = a - PI / 2; en.obj.userData.inner.position.x = len / 2; en.obj.position.y = gy + HY + (t < .3 ? (1 - t / .3) * 3 : 0);
        setOpacity(en.obj.userData.inner, Math.min(.92, t / .3));
      });
      hand(HAND, .26, 7, 31 * .26); hand(HOUR, .26, 2.2, 15 * .26);
      c.kit.runes(C0, { n: 12, r: R * .82, color: '#ffcf5a', life: FR + .2, rise: .2, size: .55, y: .2, spin: -.6 });
      for (let i = 0; i < 6; i++) c.at(.1 + i * .15, null, () => play('sfx_090_click', .6 + i * .06));
      // echoes come in from three angles
      const ANG = [f0 + .6, f0 + .6 + PI * 2 / 3, f0 + .6 + PI * 4 / 3];
      runStd(c, {
        tail: .6,
        impact(c, h, P, foes, i) {
          const g = c.g;
          if (h.phase === 'fracture') {
            g.shake?.(.5); g.hitstop?.(.08); g.flash?.(.08, '#e8fff8');
            play('sfx_090_fracture', 1.3);
            c.kit.flash({ x: C0.x, y: gy + 1.2, z: C0.z }, { color: '#9ff0ff', r: 4, life: .25 });
            c.kit.wall(C0, { color: '#9ff0ff', r0: .8, r1: R, h: 1, layers: 4, life: .5 });
            // the time-slices: offset ghosts of the face, jittering, until the shatter
            for (let s = 0; s < 3; s++) { const off = ptAt(C0, f0 + s * 2.1, .7); flat(c, T_SLICE(), off, { r: R * (1 - s * .04), y: gy, lift: .07 + s * .005, add: true, opacity: 0 }, SH - FR + .1, (en) => { en.obj.material.opacity = .5 + .25 * Math.sin(en.t * 13 + s); en.obj.rotation.z = (s - 1) * .09 + Math.sin(en.t * 7 + s) * .02; en.obj.position.x = off.x + Math.sin(en.t * 9 + s) * .08; }); }
            c.kit.groundMark(C0, { kind: 'crack', r: R * .8, color: '#9ff0ff', life: SH - FR + .5 });
            for (let s = 0; s < 3; s++) { const im = c.kit.afterimage(p.rig, { color: s % 2 ? '#9ff0ff' : '#ffe0a0', op: .45, life: .7 }); if (im) { const d = ptAt({ x: 0, z: 0 }, f0 + s * 2.1, .6); im.obj.position.x += d.x; im.obj.position.z += d.z; } }
          } else if (h.phase === 'echo') {
            const a = ANG[i], from = ptAt(C0, a, 3.2);
            const im = c.kit.afterimage(p.rig, { color: '#9ff0ff', op: .55, life: .5 });
            if (im) { im.obj.position.set(from.x, gy, from.z); im.obj.rotation.y = a + PI; }
            bill(c, ECHO, ECHO_PAL, { x: C0.x, y: gy + 1.4, z: C0.z }, { px: .32, depth: 1, outline: '#0a2a30', rot: a * .7 + i * 1.1 }, .32, (en, k) => { en.obj.scale.setScalar(.7 + k * .5); setOpacity(en.obj, 1 - k); });
            flat(c, T_CUT(), C0, { w: R * 2, h: 1.2, rot: a - PI / 2, lift: .09, add: true }, .9, (en, k) => { en.obj.scale.x = R * 2 * Math.min(1, en.t / .08); en.obj.material.opacity = 1 - k; });
            c.kit.shock(C0, { color: '#ffe0a0', r0: .5, r1: R * .9, life: .35 });
            c.kit.flash({ x: C0.x, y: gy + 1, z: C0.z }, { color: '#fff2c8', r: 2.2, life: .16 });
            for (const f of foes) c.kit.flash(chest(f), { color: '#9ff0ff', r: 1, life: .12 });
            play('sfx_090_echo', 1 + i * .1); g.shake?.(.25); g.hitstop?.(.04);
          } else {
            shattered = true;
            g.shake?.(.85); g.hitstop?.(.12); g.flash?.(.12, '#fff4d0');
            play('sfx_090_shatter', 1.4); c.at(c.t + .45, null, () => play('sfx_090_tail', 1));
            c.kit.flash({ x: C0.x, y: gy + 1.5, z: C0.z }, { color: '#ffe0a0', r: 5.5, life: .3 });
            c.kit.wall(C0, { color: '#ffcf5a', r0: 1, r1: R * 1.05, h: 1.5, layers: 4, life: .6 });
            c.kit.shock(C0, { color: '#9ff0ff', r0: .5, r1: R * 1.1, life: .55 });
            // the face breaks into luminous shards skidding outward
            for (let s = 0; s < 16; s++) {
              const a = s / 16 * PI * 2 + Math.random() * .3, d0 = R * (.2 + Math.random() * .6), sp = 3 + Math.random() * 5, rot0 = Math.random() * 6, sz = .8 + Math.random() * 1.1;
              flat(c, T_SHARD(), ptAt(C0, a, d0), { r: sz, rot: rot0, y: gy, lift: .1, add: true }, .95 + Math.random() * .3, (en, k) => { const Q = ptAt(C0, a, d0 + sp * en.t * (1 - k * .5)); en.obj.position.x = Q.x; en.obj.position.z = Q.z; en.obj.position.y = gy + .1 + Math.sin(k * PI) * 1.4; en.obj.rotation.z = rot0 + en.t * 6; en.obj.material.opacity = 1 - k; });
            }
            c.kit.debris({ x: C0.x, y: gy + HY, z: C0.z }, { n: 10, colors: ['#ffcf5a', '#a8702a', '#ffe0a0'], size: .25, speed: 5, up: 2, life: 1.2, gravity: 14 });
            c.kit.debris(C0, { n: 8, colors: ['#9ff0ff', '#ffe0a0'], size: .14, speed: 6, up: 5, life: .9 });
            for (const f of foes) c.kit.flash(chest(f), { color: '#ffe0a0', r: 1.4, life: .2 });
          }
        },
      });
    },
    icon(d) {
      d.disk(12, 12, 10.5, '#5a3a18'); d.disk(12, 12, 9, '#a8702a'); d.disk(12, 12, 7.5, '#2a1a0c');
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; d.p(12 + Math.cos(a) * 6.5, 12 + Math.sin(a) * 6.5, '#ffe0a0'); }
      d.line(12, 12, 12, 4, '#ffcf5a', 2); d.line(12, 12, 17, 15, '#ffe0a0');
      d.line(3, 21, 21, 3, '#9ff0ff'); d.line(2, 9, 9, 2, '#9ff0ff'); d.poly([[18, 18], [23, 19], [20, 23]], '#9ff0ff'); d.disk(12, 12, 1.5, '#ffffff');
    },
    sfx: {
      sfx_090_tick: { rv: .5, duck: [.3, 1.2], f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 55], [1, 41]], a: .2, h: .5, d: .3, v: .12 }); A.choir(t + .1, [43, 50, 55], .4, .4, .3, .08); A.nz(t, { buf: 'brown', type: 'lowpass', f: 300, a: .3, h: .4, d: .3, v: .3 }); } },
      sfx_090_click: { gap: .05, rv: .3, f(A, t) { A.crk(t, .012, 400, .3, 3000); A.tone(t, { f: 1318, a: .001, d: .08, v: .06 }); A.tone(t, { f: 659, a: .001, d: .12, v: .04 }); } },
      sfx_090_fracture: { rv: .6, duck: [.4, 1.4], f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 8000], [.4, 2000]], d: .4, v: .6 }); A.crinkle(t, .5, .35, 5000, 2); A.tone(t, { fc: [[0, 110], [.6, 35]], a: .002, d: .6, v: .8 }); A.metal(t, 523, [1, 2.76, 5.4], [.5, .3, .15], [1.2, .8, .4], .1); } },
      sfx_090_echo: { gap: .1, rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 3000], [.15, 600]], a: .03, d: .15, v: .5 }); A.tone(t + .05, { fc: [[0, 160], [.3, 45]], a: .002, d: .3, v: .6 }); A.metal(t + .05, 784, [1, 2.7], [.5, .3], [.5, .3], .07); A.tone(t + .05, { f: 1318, a: .01, d: .4, v: .03 }); } },
      sfx_090_shatter: { rv: .7, duck: [.5, 2.2], f(A, t) { A.tone(t, { fc: [[0, 70], [1.1, 24]], a: .002, d: 1.2, v: 1 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 2600], [1, 120]], a: .002, d: 1.1, v: 1.2 }); A.wobble(r.g2, t, 1, .08, .1); A.nz(t, { type: 'highpass', fc: [[0, 9000], [.6, 3000]], d: .6, v: .6 }); A.crinkle(t, .8, .4, 6000, 2); for (let i = 0; i < 6; i++) A.tone(t + i * .04, { f: 2000 + Math.random() * 2500, a: .001, d: .25, v: .04 }); A.metal(t + .02, 196, [1, 2.76, 5.4], [.6, .35, .2], [2.4, 1.6, 1], .14); } },
      sfx_090_tail: { rv: .9, f(A, t) { A.metal(t, 98, [1, 2, 3.01, 4.2], [.5, .35, .25, .15], [3.2, 2.6, 2, 1.4], .1); A.choir(t, [43, 50, 55, 62], .1, .4, 1.6, .08); } },
    },
  },
};

const T_MOTE = () => tex('soulmote', 16, (q) => { q.disk(8, 8, 4, '#e0b8ff'); q.disk(8, 8, 2.4, '#ffffff'); q.p(8, 2, '#c890ff'); q.p(8, 14, '#c890ff'); q.p(2, 8, '#c890ff'); q.p(14, 8, '#c890ff'); });
