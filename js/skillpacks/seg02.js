// Skill rework (v31), segment 2 pack (stage B, agent SK1): the authored look, sound and icon of skill_007-012, the side skill
// skill_074 and the second ultimate skill_086 (data: js/skilldata/seg02.js). Mechanics come from the data through runStd
// (skillstd.js); every visual is a kit piece owned by its cast. Shared SK1 helpers (ground decals, flat voxels, the guard on
// her damage, armour break) live in seg01.js (SK). Built for her steep top-down camera: each skill's main shape is drawn on
// the ground (an eye, a fissure, ring fractures, a pelt, a swirl, chains pinning a foe, a frost crescent, a dragon's shadow
// and claw scars), with the tall pieces kept short and bright.
import * as THREE from '../three.module.min.js';
import { runStd, resolveHit } from '../skillstd.js';
import { tierOf } from '../skillcore.js';
import { voxel, setOpacity, shadeHex } from '../skillkit.js';
import { SK } from './seg01.js';

const PI = Math.PI;
const { play, at, fwd } = SK;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ------------------------------------------------------------------------------------------------ ground art
// Cyclops Breaker: the cyclopean eye that opens at the blow (almond lids, amber iris, a slit pupil, a flare of rays)
const EYE = () => SK.tex('eye007', 64, (d) => {
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; d.line(32 + Math.cos(a) * 24, 32 + Math.sin(a) * 18, 32 + Math.cos(a) * 31, 32 + Math.sin(a) * 26, i % 2 ? '#ffb020' : '#ffe9a0'); }
  const inside = (x, y, g) => Math.abs(y - 32) < (15 + g) * (1 - ((x - 32) / (29 + g)) ** 2);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { if (inside(x, y, 2) && !inside(x, y, 0)) d.p(x, y, '#2a1408'); else if (inside(x, y, 0)) d.p(x, y, y < 24 ? '#c8b088' : '#f4e4bc'); }
  d.disk(32, 32, 11, '#c86a10'); d.disk(32, 32, 9, '#ffb020'); d.disk(31, 31, 5, '#ffd060'); d.ell(32, 32, 2.5, 9, '#1a0c04'); d.disk(28, 27, 1.6, '#ffffff');
  for (const x of [14, 22, 32, 42, 50]) d.line(x, 32 - 15 * (1 - ((x - 32) / 29) ** 2) - 1, x + (x - 32) * .15, 32 - 15 * (1 - ((x - 32) / 29) ** 2) - 6, '#2a1408');
});
// the fissure the blow drives across the ground (one long seeded crack cut into five tiles that open one after another;
// tile 0 is nearest her, the texture's top points away from her)
let FISS = null;
const fissure = () => {
  if (FISS) return FISS;
  const rnd = SK.rng(7), pts = []; let x = 16;
  for (let y = 159; y >= 0; y--) { x += (rnd() - .5) * 2.2 + (16 - x) * .08; pts.push([x, y, 1 + (y / 159) * 3.5]); }
  const spurs = []; for (let i = 0; i < 7; i++) { const [sx, sy] = pts[Math.floor(rnd() * 150)], dir = rnd() < .5 ? -1 : 1; let X = sx, Y = sy; const s = []; for (let k = 0; k < 6 + rnd() * 6; k++) { X += dir * (.8 + rnd() * .5); Y -= rnd() * 1.2; s.push([X, Y]); } spurs.push(s); }
  FISS = Array.from({ length: 5 }, (_, i) => SK.tex('fiss007_' + i, 32, (d) => {
    const top = i * 32; // tile i from the top (far end) ... tile 4 at the bottom (near end)
    for (const [X, Y, w0] of pts) { const y = Y - top, w = w0 * 1.6 + 1; if (y < -2 || y > 34) continue; d.line(X - w - 2, y, X + w + 2, y, '#c8a878'); d.line(X - w - 1, y, X - w, y, '#ffe9c0'); d.line(X - w, y, X + w, y, '#1a120c'); if (w > 3) d.line(X - w * .3, y, X + w * .3, y, '#ff9a3a'); }
    for (const s of spurs) for (const [X, Y] of s) { const y = Y - top; if (y >= 0 && y < 32) { d.p(X, y, '#1a120c'); d.p(X, y + 1, '#5a4a3a'); } }
  }));
  return FISS;
};
// the armour-break mark over the foe: a bronze shield split by a crack
const BROKEN = () => SK.tex('broken007', 16, (d) => { d.disk(8, 8, 6.5, '#2a1408'); d.disk(8, 8, 5.5, '#c8883a'); d.disk(8, 8, 3.5, '#e8b060'); d.disk(8, 8, 1.4, '#fff2c8'); d.line(5, 1, 9, 7, '#1a0c04'); d.line(9, 7, 7, 10, '#1a0c04'); d.line(7, 10, 10, 15, '#1a0c04'); });
// Frost Shard Volley: a faceted shard (its tip at the bottom row: laid flat it points along its flight), and the frost star it leaves
const SHARD = ['..W..', '.WCW.', 'WCLCB', 'CLLCB', 'CLLCB', 'CLLBB', '.CLB.', '.CLB.', '..C..', '..B..'];
const SHARD_PAL = { W: '#ffffff', C: '#bff0ff', L: '#e8fbff', B: '#6ab8e0' };
const FROSTSTAR = () => SK.tex('frost008', 48, (d) => {
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, c = Math.cos(a), s = Math.sin(a); d.line(24, 24, 24 + c * 21, 24 + s * 21, '#bff0ff'); for (const r of [8, 14]) { for (const b of [-.6, .6]) d.line(24 + c * r, 24 + s * r, 24 + c * r + Math.cos(a + b) * 6, 24 + s * r + Math.sin(a + b) * 6, '#e8fbff'); } d.p(24 + c * 21, 24 + s * 21, '#ffffff'); }
  d.disk(24, 24, 3, '#ffffff');
});
// Quake Ring: a circular fracture band (dark ink, an amber core, spurs) and the amber shackle under a slowed foe
const RINGCRACK = (k) => SK.tex('ringcrack009_' + k, 96, (d) => {
  const rnd = SK.rng(9 + k * 5), n = 140; let r = 41;
  for (let i = 0; i <= n; i++) { const a = i / n * PI * 2; r += (rnd() - .5) * 2.4 + (41 - r) * .2; const x = 47.5 + Math.cos(a) * r, y = 47.5 + Math.sin(a) * r; d.disk(x, y, 1.6, '#1a120c'); if (i % 2) d.p(x, y, '#ffb040'); if (rnd() < .08) { let X = x, Y = y; const b = a + (rnd() - .5) * .6, dir = rnd() < .5 ? 1 : -1; for (let j = 0; j < 4 + rnd() * 5; j++) { X += Math.cos(b) * dir; Y += Math.sin(b) * dir; d.p(X, Y, '#1a120c'); } } }
});
const SHACKLE = () => SK.tex('shackle009', 32, (d) => { d.ring(15.5, 15.5, 14, '#3a2410', 2); d.ring(15.5, 15.5, 12, '#ffb040', 1); for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; d.disk(15.5 + Math.cos(a) * 13, 15.5 + Math.sin(a) * 13, 2.5, '#c8701a'); d.p(15.5 + Math.cos(a) * 13, 15.5 + Math.sin(a) * 13, '#ffe9a0'); } });
const AMBERSIGIL = () => SK.tex('sigil009', 64, (d) => { d.ring(31.5, 31.5, 30, '#ffb040', 1); d.ring(31.5, 31.5, 24, '#c8701a', 1); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; SK.glyph(d, SK.GKEYS[i], 29.5 + Math.cos(a) * 27 - 2 + 2, 29.5 + Math.sin(a) * 27 - 2 + 2, '#ffd060'); } for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; d.line(31.5, 31.5, 31.5 + Math.cos(a) * 22, 31.5 + Math.sin(a) * 22, '#c8701a'); } });
// Shadow Pelt: a ragged violet mantle seen from above (fur tufts round her), and the claw fringe at its edge
const PELT = () => SK.tex('pelt010', 64, (d) => {
  const rnd = SK.rng(10);
  for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, r1 = 22 + rnd() * 8, w = 2 + rnd() * 1.5; for (let r = 13; r < r1; r += .5) { const q = (r - 13) / (r1 - 13), col = q < .3 ? '#1a1030' : q < .7 ? '#3a2a6a' : q < .9 ? '#6a5aa8' : '#b8a8ff'; d.disk(31.5 + Math.cos(a) * r, 31.5 + Math.sin(a) * r, w * (1 - q * .7), col); } }
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + .3; for (const o of [-.08, 0, .08]) d.line(31.5 + Math.cos(a + o) * 20, 31.5 + Math.sin(a + o) * 20, 31.5 + Math.cos(a + o) * 30, 31.5 + Math.sin(a + o) * 30, '#d8d0ff'); }
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (Math.hypot(x - 31.5, y - 31.5) < 12) d.x.clearRect(x, y, 1, 1);
});
// Tempest Vault: a three-armed wind swirl, the crown of dust where she lands, the landing mark
const SWIRL = () => SK.tex('swirl011', 64, (d) => { for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 90; i++) { const q = i / 90, a = arm * PI * 2 / 3 + q * PI * 2.2, r = 4 + q * 26; d.disk(31.5 + Math.cos(a) * r, 31.5 + Math.sin(a) * r, 1.6 - q * .8, q < .3 ? '#ffffff' : q < .7 ? '#d8f4ff' : '#7ad8f0'); } });
const DUSTCROWN = () => SK.tex('dust011', 64, (d) => { const rnd = SK.rng(11); for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2 + rnd() * .2, r = 22 + rnd() * 6, s = 3 + rnd() * 3; d.disk(31.5 + Math.cos(a) * r, 31.5 + Math.sin(a) * r, s + 1, '#8a7458'); d.disk(31.5 + Math.cos(a) * r - .8, 31.5 + Math.sin(a) * r - .8, s, '#e8d8b8'); } d.ring(31.5, 31.5, 18, '#c8b090', 1); });
// Chains of Hades: the underworld crack under a foe (red glow, a black heart) and the dark-red seal it leaves
const UNDERCRACK = () => SK.tex('under012', 48, (d) => {
  const rnd = SK.rng(12); d.disk(24, 24, 9, '#3a0806'); d.disk(24, 24, 6, '#0a0204');
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + rnd() * .3; const pts = d.crack(24 + Math.cos(a) * 7, 24 + Math.sin(a) * 7, a, 10 + rnd() * 10, '#0a0204', '#ff4a3a', rnd, .7); for (const [x, y] of pts.slice(0, 4)) d.p(x, y + 1, '#ffb050'); }
});
const SEAL = () => SK.tex('seal012', 64, (d) => {
  d.ring(31.5, 31.5, 29, '#ff4a3a', 2); d.ring(31.5, 31.5, 25, '#7a1410', 1); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; d.disk(31.5 + Math.cos(a) * 21, 31.5 + Math.sin(a) * 21, 1.2, '#c8281a'); }
  d.line(31.5, 14, 31.5, 50, '#ff4a3a', 2); d.line(24, 18, 24, 28, '#ff4a3a', 2); d.line(39, 18, 39, 28, '#ff4a3a', 2); d.line(24, 28, 39, 28, '#ff4a3a', 2); d.poly([[22, 18], [24, 12], [26, 18]], '#ffb050'); d.poly([[37, 18], [39, 12], [41, 18]], '#ffb050');
});
// Ice Mirror: the faceted hexagonal mirror (silver rim), its cracked state, and the frost crescent on the ground before her
const mirrorDraw = (cracked) => (d) => {
  const hex = (r) => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * PI * 2 + PI / 6; return [31.5 + Math.cos(a) * r, 31.5 + Math.sin(a) * r * 1.12]; });
  d.poly(hex(31), '#4a5a6a'); d.poly(hex(29), '#e8eef4'); d.poly(hex(27), '#9ad8f0');
  const H = hex(27); for (let i = 0; i < 6; i++) { const [a, b] = [H[i], H[(i + 1) % 6]]; d.poly([[31.5, 31.5], a, b], ['#bff0ff', '#8ad0ec', '#d8f8ff', '#7ac0e0', '#c8f4ff', '#9ad8f0'][i]); }
  d.poly(hex(12), '#e8fbff'); d.line(18, 14, 26, 10, '#ffffff', 2); d.line(16, 20, 20, 17, '#ffffff');
  if (cracked) { const rnd = SK.rng(74); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + rnd(); d.crack(31.5 + (rnd() - .5) * 6, 31.5 + (rnd() - .5) * 6, a, 14 + rnd() * 12, '#ffffff', null, rnd, 0, .6); } d.disk(31.5, 31.5, 3, '#ffffff'); }
};
const MIRROR = (cr) => SK.tex('mirror074' + (cr ? 'x' : ''), 64, mirrorDraw(cr));
const FROSTARC = () => SK.tex('frostarc074', 64, (d) => {
  const rnd = SK.rng(75);
  for (let i = 0; i < 60; i++) { const a = -PI / 2 + (i / 59 - .5) * 2.3, r = 15 + rnd() * 3, w = 5 + Math.cos((i / 59 - .5) * PI) * 6; for (let k = 0; k < w; k += .5) d.p(31.5 + Math.cos(a) * (r + k), 44 + Math.sin(a) * (r + k), k < 1.5 ? '#ffffff' : k < w * .5 ? '#bff0ff' : '#7ac0e0'); }
  for (let i = 0; i < 18; i++) { const a = -PI / 2 + (rnd() - .5) * 2.2; let x = 31.5 + Math.cos(a) * 28, y = 44 + Math.sin(a) * 28; for (let k = 0; k < 5; k++) { const b = a + (rnd() - .5) * 1.2; x += Math.cos(b) * 1.6; y += Math.sin(b) * 1.6; d.p(x, y, '#e8fbff'); } }
});
// Dragonwake Cataclysm: the lane the dragon dives along (chevrons), its claw scars (and their glow), the dragon itself seen
// from above (body, two wings that beat), and its shadow
const LANE = () => SK.tex('lane086', 32, (d) => {
  for (let y = 0; y < 128; y += 4) { d.rect(1, y, 2, 2, '#ff6a2a'); d.rect(29, y + 2, 2, 2, '#ff6a2a'); }
  for (let y = 6; y < 128; y += 18) for (let k = 0; k < 10; k++) { d.p(16 - k, y + k, '#ffb050'); d.p(15 + k, y + k, '#ffb050'); d.p(16 - k, y + k + 1, '#c8301a'); d.p(15 + k, y + k + 1, '#c8301a'); }
}, 128);
const CLAW = (glow) => SK.tex('claw086' + (glow ? 'g' : ''), 128, (d) => {
  for (let i = 0; i < 4; i++) {
    const x0 = 34 + i * 20;
    for (let y = 8; y < 120; y++) {
      const q = (y - 8) / 112, w = Math.sin(PI * q) ** .7 * 3 + .4, x = x0 + Math.sin(q * PI) * 8 - 4 + (i - 1.5) * q * 6 + (((y * 7) % 5) - 2) * .3;
      if (!glow) { d.line(x - w - 1.5, y, x + w + 1.5, y, '#6a3418'); d.line(x - w, y, x + w, y, '#2a0c06'); d.line(x - w * .4, y, x + w * .4, y, '#5a1408'); d.p(x - w, y, '#ff6a1a'); d.p(x + w, y, '#c8301a'); }
      else { d.p(x - w, y, '#ffb050'); d.p(x + w, y, '#ff6a1a'); if (q > .2 && q < .8 && y % 3 === 0) d.p(x, y, '#ffd060'); }
    }
  }
});
const DBODY = [
  '.....O.....', '....OOO....', '...ROWOR...', '..YRWOWRY..', '.Y.RROORR.Y', '...RROORR..', '....RYR....', '....RYR....', '...RRYRR...', '..RROYORR..',
  '..ROOYOOR..', '.RROOYOORR.', '.ROOOYOOOR.', '..ROOYOOR..', '..RROYORR..', '...RRYRR...', '....RYR....', '....RYR....', '....RYR....', '.....RY....',
  '.....RY....', '.....YR....', '....RYR....', '...RY.YR...', '..R.....R..',
];
const DWING = [
  'K............', 'RK...........', 'ORK..........', 'OORK.......RR', 'OOORKK...RROR', '.OOOORRKROOOR', '..OOOOORROOOR', '...OOOOOOOOOR', '....OOYOOYOOR', '.....OY.OY.OR', '......Y..Y..R',
];
const DPAL = { K: '#3a0a06', R: '#c8301a', O: '#ff6a2a', Y: '#ffc040', W: '#fff2b0' };
const DSHADOW = { K: '#000000', R: '#000000', O: '#000000', Y: '#000000', W: '#000000' };
// a dragon seen from above: { root (yaw), wings [L, R] pivots }; laid flat (the masks' top row is its head)
function dragonModel(pal, o) {
  const root = new THREE.Group(), flat = new THREE.Group(); flat.rotation.x = -PI / 2; root.add(flat);
  const px = o.px, body = voxel(DBODY, pal, { px, depth: o.depth ?? 2, opacity: o.opacity, outline: o.outline ?? false }); flat.add(body);
  const wings = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(), rows = s < 0 ? DWING : DWING.map((r) => [...r].reverse().join('')), w = voxel(rows, pal, { px, depth: 1, opacity: o.opacity, outline: o.outline ?? false });
    w.position.x = s * rows[0].length * px / 2; piv.add(w); piv.position.set(s * 2.2 * px, 3.5 * px, .01); flat.add(piv); wings.push(piv);
  }
  root.userData.wings = wings; root.userData.mats = [body, ...wings.map((p) => p.children[0])];
  return root;
}
const dragonOpacity = (root, k) => { for (const m of root.userData.mats) setOpacity(m, k); };

// ------------------------------------------------------------------------------------------------ chains
// an iron chain of `n` links between two points (a sag that pulls taut), drawn up to `shown` of its length
function chainPiece(c, n) {
  const grp = new THREE.Group(), links = [], mats = [new THREE.MeshBasicMaterial({ color: '#2a2a32', transparent: true, fog: false }), new THREE.MeshBasicMaterial({ color: '#6a6a78', transparent: true, fog: false })];
  for (const m of mats) m.userData.own = true;
  for (let i = 0; i < n; i++) { const l = new THREE.Mesh(SK.BOX, mats[i % 2]); l.scale.set(i % 2 ? .09 : .22, i % 2 ? .22 : .09, .3); grp.add(l); links.push(l); }
  const P = new THREE.Vector3(), Q = new THREE.Vector3();
  grp.userData.set = (A, B, sag, shown, op = 1) => {
    for (let i = 0; i < n; i++) {
      const k = (i + .5) / n, k2 = Math.min(1, (i + 1.5) / n), vis = k <= shown; links[i].visible = vis; if (!vis) continue;
      P.set(A.x + (B.x - A.x) * k, A.y + (B.y - A.y) * k - Math.sin(PI * k) * sag, A.z + (B.z - A.z) * k);
      Q.set(A.x + (B.x - A.x) * k2, A.y + (B.y - A.y) * k2 - Math.sin(PI * k2) * sag + (k2 === k ? .01 : 0), A.z + (B.z - A.z) * k2 + (k2 === k ? .01 : 0));
      links[i].position.copy(P); links[i].lookAt(Q);
    }
    for (const m of mats) m.opacity = op;
  };
  return grp;
}

// ------------------------------------------------------------------------------------------------ the pack
export default {
  // ---- Cyclops Breaker: dust gathers to her feet, the weapon falls; a cyclopean eye snaps open on the ground under the blow,
  //      a thick fissure tears from her feet past the foe, and a split shield hangs over it while the armour break lasts
  skill_007: {
    run(c) {
      const p = c.p, g = c.g, vul = (c.e.cc || []).find((x) => x.k === 'vuln');
      play('sfx_007_wind', .9);
      SK.ringMove(c, p.pos, { color: '#c8a878', r0: 2.3, r1: .35, life: .36, ease: 'in', opacity: .8 });
      c.at(.22, null, () => c.kit.flash(at(p, p.facing, -.3, 2.1), { color: '#ffe9a0', r: .8, life: .16 }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          const f = p.facing, tg = foes[0], P = tg ? { x: tg.pos.x, y: tg.pos.y, z: tg.pos.z } : (() => { const q = at(p, f, 2, 0); return { x: q.x, y: c.kit.raw.ground(q.x, q.z, p.pos.y), z: q.z }; })();
          // the eye opens (its lids part: the decal's height grows from a slit)
          SK.decal(c, EYE(), P, { r: 1.25, rot: SK.rotFor(f), life: .95, order: 6, fade: .45, upd: (e, k, m) => { const q = Math.min(1, e.t / .12); m.scale.set(2.5, 2.5 * (.08 + .92 * (1 - (1 - q) ** 2)), 1); } });
          // the fissure: five tiles opening outward from her feet, past the foe
          const T = fissure(), S = at(p, f, .5, 0), Lm = Math.min(6, Math.max(3.6, flatDist(p.pos, P) + 2)), seg = Lm / 5, dir = fwd(f, 1);
          for (let i = 0; i < 5; i++) c.at(c.t + i * .03, null, () => { const C = { x: S.x + dir.x * seg * (i + .5), y: P.y, z: S.z + dir.z * seg * (i + .5) }; SK.decal(c, T[4 - i], C, { w: 1.1, h: seg + .02, rot: SK.rotFor(f), life: 1.6 - i * .03, fade: .35, order: 4 }); });
          c.kit.flash({ x: P.x, y: P.y + 1, z: P.z }, { color: '#ffd8a0', r: 1.9, life: .2 });
          c.kit.shock(P, { color: '#e0b070', r0: .3, r1: 1.8, life: .3 });
          c.kit.debris({ x: P.x, y: P.y + .3, z: P.z }, { n: 6, colors: ['#9a8468', '#cdb894', '#5a4a3a'], size: .2, speed: 3.2, up: 5, life: .9, a0: f - 1, spread: 2 });
          play('sfx_007_hit');
          if (tg) {
            g.hitstop?.(.07); g.shake?.(.22);
            if (vul) { SK.vuln(g, tg, vul.pct, vul.dur); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: BROKEN(), transparent: true, depthWrite: false, fog: false })); sp.material.userData.own = true; sp.renderOrder = 21; sp.scale.setScalar(.55);
              c.kit.add(sp, vul.dur, (e, k) => { if (tg.dead) return false; sp.position.set(tg.pos.x, tg.pos.y + (tg.T?.height || 1.8) + .5 + Math.sin(e.t * 4) * .05, tg.pos.z); sp.material.opacity = k > .85 ? (1 - k) / .15 : e.t < .15 ? e.t / .15 : .95; }); }
          }
        },
        tail: c.e.cc?.find((x) => x.k === 'vuln')?.dur ?? .5,
      });
    },
    icon(d) {
      d.poly([[2, 12], [7, 7], [17, 7], [22, 12], [17, 17], [7, 17]], '#2a1408'); d.poly([[3, 12], [8, 8], [16, 8], [21, 12], [16, 16], [8, 16]], '#f4e4bc');
      d.disk(12, 12, 4, '#c86a10'); d.disk(12, 12, 3, '#ffb020'); d.rect(11, 9, 2, 6, '#1a0c04'); d.p(10, 10, '#ffffff');
      d.line(12, 18, 10, 20, '#1a120c', 2); d.line(10, 20, 13, 23, '#1a120c', 2); for (const [x, y] of [[3, 4], [21, 4], [12, 2]]) d.p(x, y, '#ffe9a0');
    },
    sfx: {
      sfx_007_wind: { rv: .15, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 90], [.35, 160]], a: .1, d: .25, v: .12 }); A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 300], [.35, 900]], a: .2, d: .15, v: .25 }); } },
      sfx_007_hit: { rv: .35, f(A, t) { A.tone(t, { fc: [[0, 120], [.18, 38]], a: .002, d: .3, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1100, d: .25, v: 1 }); A.metal(t + .01, 659, [1, 2.3, 3.7], [.5, .3, .15], [.5, .35, .2], .1); A.crk(t + .03, .35, [80, 6], .35, 1800, 'bandpass', 1); } },
    },
  },

  // ---- Frost Shard Volley: five faceted shards of different sizes form in an arc before her and fire one after another with
  //      pale trails; each shatters where it strikes into chips and a frost star on the ground
  skill_008: {
    run(c) {
      const p = c.p, N = c.e.hits[0].n, SZ = [.075, .09, .115, .085, .07], hover = [];
      play('sfx_008_form', .9);
      for (let i = 0; i < N; i++) {
        const sh = voxel(SHARD, SHARD_PAL, { px: SZ[i], depth: 2, outline: '#1a3a5a' }); sh.rotation.x = -PI / 2;
        const holder = new THREE.Group(); holder.add(sh);
        const born = i * .04;
        hover[i] = c.kit.add(holder, 1, (e) => {
          const a = p.facing + (i - (N - 1) / 2) * .3, P = at(p, a, 1.5, 1.3 + Math.sin(e.t * 9 + i) * .04);
          holder.position.set(P.x, P.y, P.z); holder.rotation.y = a; holder.visible = e.t >= born;
          holder.scale.setScalar(Math.min(1, Math.max(.01, (e.t - born) / .12)));
        });
      }
      SK.decal(c, FROSTSTAR(), at(p, p.facing, .9, 0), { r: 1, life: .6, fin: .1, fade: .5, opacity: .5, add: true, spin: 1.5 });
      runStd(c, {
        launch(c, from, dir, i) {
          hover[i]?.kill();
          play('sfx_008_fire', .8);
          const sh = voxel(SHARD, SHARD_PAL, { px: SZ[i] * 1.1, depth: 2, outline: '#1a3a5a' }); sh.rotation.x = -PI / 2;
          const grp = new THREE.Group(); grp.add(sh); grp.position.set(from.x, from.y, from.z);
          const ent = c.kit.add(grp, 2, (e, k, dt) => { sh.rotation.y += dt * 9; });
          c.kit.trail(() => (ent.dead ? null : grp.position), { color: '#bff0ff', size: .07 + SZ[i] * .5, life: .25, dur: 1, every: .016 });
          return ent;
        },
        contact(c, P, foe, wall, i) {
          const Y = foe ? foe.pos.y + 1.1 : P.y;
          c.kit.flash({ x: P.x, y: Y, z: P.z }, { color: '#bff0ff', r: .8 + SZ[i] * 6, life: .16 });
          c.kit.debris({ x: P.x, y: Y, z: P.z }, { n: 5, colors: ['#ffffff', '#bff0ff', '#6ab8e0'], size: .07 + SZ[i] * .6, speed: 3.2, up: 2.5, life: .55 });
          SK.decal(c, FROSTSTAR(), P, { r: .45 + SZ[i] * 5, rot: Math.random() * PI, life: 1.1, fade: .5, order: 4 });
          play('sfx_008_shatter', .75);
        },
      });
    },
    icon(d) {
      for (const [x, y, s, k] of [[5, 15, 2.2, '#9ad8f0'], [9, 9, 3, '#bff0ff'], [15, 6, 3.6, '#e8fbff'], [19, 11, 2.6, '#bff0ff'], [20, 18, 2, '#9ad8f0']]) { d.poly([[x, y - s * 1.5], [x + s * .8, y], [x, y + s * 1.5], [x - s * .8, y]], k); d.line(x, y - s * 1.5, x, y + s, '#ffffff'); }
      d.line(2, 22, 8, 19, '#6ab8e0'); d.line(6, 23, 12, 20, '#6ab8e0');
    },
    sfx: {
      sfx_008_form: { rv: .4, f(A, t) { for (let i = 0; i < 5; i++) A.metal(t + i * .045, 2093 * (1 + i * .12), [1, 2.4], [.4, .15], [.25, .1], .05); A.nz(t, { type: 'highpass', f: 6000, a: .1, d: .2, v: .08 }); } },
      sfx_008_fire: { gap: .04, rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 4500], [.12, 2200]], a: .005, d: .1, v: .3 }); } },
      sfx_008_shatter: { gap: .04, rv: .3, f(A, t) { A.metal(t, 3136, [1, 1.7, 2.9, 4.1], [.3, .25, .2, .1], [.18, .12, .1, .08], .08); A.nz(t, { type: 'highpass', f: 5000, d: .08, v: .25 }); } },
    },
  },

  // ---- Quake Ring: an amber rune circle at her feet, the slam; three ring fractures open outward one after another, brown
  //      plates heave up on them and fall back, amber runes pulse; every slowed foe stands in an amber shackle while it lasts
  skill_009: {
    run(c) {
      const p = c.p, g = c.g, R = c.e.radius, slow = (c.e.cc || []).find((x) => x.k === 'slow');
      play('sfx_009_rune', .8);
      SK.decal(c, AMBERSIGIL(), p.pos, { r: 1.3, life: .6, grow: .35, s0: .2, fade: .3, add: true, spin: 2 });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const C = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          play('sfx_009_slam'); g.shake?.(.32); g.hitstop?.(.05);
          c.kit.flash({ x: C.x, y: C.y + .5, z: C.z }, { color: '#ffb040', r: 1.8, life: .18 });
          [R / 3, R * 2 / 3, R].forEach((r, i) => c.at(c.t + i * .08, null, () => {
            SK.decal(c, RINGCRACK(i), C, { r: r * 1.04, rot: Math.random() * PI * 2, life: 1.9 - i * .1, grow: .1, s0: .75, fade: .35, order: 4 });
            c.kit.wall(C, { color: '#c8a878', r0: Math.max(.3, r - 1), r1: r + .2, h: .35, layers: 2, life: .3 });
            plates(c, C, r, 5 + i * 3, i);
            c.kit.runes(C, { n: 3 + i, r: r * .92, color: '#ffb040', life: .5, rise: .35, size: .4, y: .1, seed: i * 3, a0: i });
            c.kit.debris(C, { n: 4 + i * 2, r0: r - .3, colors: ['#c8b090', '#9a8468'], size: .12, speed: 1.2, up: 2.2, life: .6 });
          }));
          if (slow) for (const f of foes) SK.decal(c, SHACKLE(), f.pos, { r: (f.radius || .5) + .45, life: slow.dur, fin: .1, fade: .2, order: 5, opacity: .9, spin: .8, upd: (e, k, m) => { if (f.dead) return false; m.position.x = f.pos.x; m.position.z = f.pos.z; } });
        },
      });
    },
    icon(d) {
      d.ring(12, 12, 10, '#1a120c', 0, PI * 2, 2); d.ring(12, 12, 10, '#ffb040'); d.ring(12, 12, 6.5, '#1a120c', 0, PI * 2, 2); d.ring(12, 12, 6.5, '#ffb040'); d.disk(12, 12, 2.5, '#ffb040');
      for (const [x, y, a] of [[3, 6, .5], [19, 4, -.4], [20, 18, .3], [5, 19, -.5]]) d.poly([[x, y], [x + 4 * Math.cos(a), y + 4 * Math.sin(a)], [x + 4 * Math.cos(a) - 1, y + 4 * Math.sin(a) + 2], [x - 1, y + 2]], '#8a6a48');
    },
    sfx: {
      sfx_009_rune: { rv: .4, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 220], [.35, 330]], a: .05, h: .1, d: .2, v: .07 }); A.metal(t + .1, 440, [1, 2.76], [.3, .15], [.4, .2], .05); } },
      sfx_009_slam: { rv: .45, f(A, t) { A.tone(t, { fc: [[0, 95], [.5, 30]], a: .002, d: .6, v: .9 }); const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1400], [.6, 150]], a: .004, d: .7, v: 1.1 }); A.wobble(r.g2, t, .6, .07, .08); for (let i = 0; i < 3; i++) A.crk(t + i * .08, .18, [60, 6], .3, 1400, 'bandpass', 1); } },
    },
  },

  // ---- Shadow Pelt: violet motes stream in from a ring and wrap her: a ragged violet mantle on the ground round her feet and
  //      a band of dark motes circling her shoulders while it lasts; a blow that reaches her ripples across it; her first
  //      dodge in it leaves a violet echo (and its evade window lasts longer)
  skill_010: {
    run(c) {
      const p = c.p, g = c.g, b = c.e.buff, dur = b.dur, on = () => c.core.activeBuffs().some((x) => x.id === c.id);
      play('sfx_010_cloak', .9);
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * PI * 2, r0 = 2.2 + Math.random() * .5, y0 = .2 + Math.random() * .6, m = SK.box(i % 3 ? '#5a4a9a' : '#b8a8ff', .1);
        c.kit.add(m, .34, (e, k) => { const q = k * k, P = { x: p.pos.x + Math.sin(a + q * 1.5) * r0 * (1 - q * .8), y: p.pos.y + y0 + q * (1.3 - y0), z: p.pos.z + Math.cos(a + q * 1.5) * r0 * (1 - q * .8) }; m.position.set(P.x, P.y, P.z); m.rotation.set(e.t * 9, e.t * 7, 0); });
      }
      c.at(.3, null, () => { c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { color: '#9a8ad0', r: 1.6, life: .2 }); SK.ringMove(c, p.pos, { color: '#9a8ad0', r0: .4, r1: 1.6, life: .3 }); });
      // the mantle on the ground, turning with her
      c.at(.12, null, () => SK.decal(c, PELT(), p.pos, { r: 1.7, life: dur, fin: .25, fade: .1, opacity: .88, order: 4, upd: (e, k, m) => { if (!on() && e.t > .3) return false; m.position.set(p.pos.x, c.kit.raw.ground(p.pos.x, p.pos.z, p.pos.y) + .05, p.pos.z); m.rotation.z = SK.rotFor(p.facing) + Math.sin(e.t * 2) * .1; } }));
      // the band of motes round her shoulders
      for (let i = 0; i < 9; i++) {
        const m = SK.box(i % 2 ? '#3a2a6a' : '#b8a8ff', .15 + (i % 3) * .04);
        c.at(.28, null, () => c.kit.add(m, dur, (e) => { if (!on()) return false; const a = c.t * 2.6 + i / 9 * PI * 2, r = .75 + Math.sin(c.t * 3 + i) * .06; m.position.set(p.pos.x + Math.cos(a) * r, p.pos.y + 1.2 + (p.lift || 0) + Math.sin(a * 2 + i) * .15, p.pos.z + Math.sin(a) * r); m.rotation.y = -a; if (Math.random() < .04) g.fx?.spawn?.(m.position.clone(), 1, { colors: ['#b8a8ff', '#3a2a6a'], speed: .2, gravity: -1, life: .35, size: .06 }); }));
      }
      // a blow that reaches her ripples across the mantle (the guard itself is the blessing's: Hero.temp.guard)
      SK.guard(c, (amount, from) => { if (!on() || !(amount > 0) || p.inv > 0) return; SK.ringMove(c, p.pos, { color: '#b8a8ff', r0: .5, r1: 1.7, life: .28 }); c.kit.flash({ x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, { color: '#9a8ad0', r: 1.1, life: .14 }); play('sfx_010_ripple', .7); });
      // her first dodge inside it: a longer evade window (+dodge share) and a violet echo where she rolled from
      let was = p.roll >= 0, used = false;
      c.kit.add(null, dur + .2, () => {
        if (!on()) return c.t < .3 ? undefined : false;
        const rolling = p.roll >= 0;
        if (rolling && !was && !used) { used = true; p.inv = Math.max(p.inv || 0, .36 * (1 + (b.dodge || 0))); c.kit.afterimage(p.rig, { color: '#9a8ad0', op: .55, life: .45 }); SK.ringMove(c, p.pos, { color: '#9a8ad0', r0: .3, r1: 1.2, life: .25 }); play('sfx_010_dodge', .8); }
        was = rolling;
      });
      runStd(c, { buffAt: .12, tail: dur + .1 });
    },
    icon(d) {
      d.disk(12, 12, 10, '#1a1030'); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; d.line(12 + Math.cos(a) * 6, 12 + Math.sin(a) * 6, 12 + Math.cos(a) * (9 + (i % 2) * 2), 12 + Math.sin(a) * (9 + (i % 2) * 2), i % 2 ? '#6a5aa8' : '#3a2a6a'); }
      d.disk(12, 8, 2.6, '#9a8ad0'); d.poly([[8, 20], [9, 12], [15, 12], [16, 20]], '#5a4a9a'); for (const [x, y] of [[4, 5], [20, 6], [19, 19], [5, 18]]) d.p(x, y, '#d8d0ff');
    },
    sfx: {
      sfx_010_cloak: { rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.2, fc: [[0, 2400], [.35, 500]], a: .05, d: .3, v: .3 }); A.choir(t + .05, [45, 52, 57], .1, .2, .5, .07); } },
      sfx_010_ripple: { gap: .15, rv: .3, f(A, t) { A.tone(t, { w: 'sine', fc: [[0, 260], [.2, 120]], d: .2, v: .2 }); A.nz(t, { type: 'bandpass', q: 2, f: 900, d: .12, v: .15 }); } },
      sfx_010_dodge: { rv: .3, f(A, t) { A.nz(t, { type: 'highpass', f: 2500, fc: [[0, 2500], [.2, 6000]], a: .01, d: .18, v: .2 }); } },
    },
  },

  // ---- Tempest Vault: a wind swirl spins open under her, cyan squares spiral up with her and a ribbon of wind curls round
  //      her flight toward the landing mark; she lands in a crisp ring of dust
  skill_011: {
    run(c) {
      const p = c.p, R = c.e.radius;
      play('sfx_011_lift', .9);
      SK.decal(c, SWIRL(), p.pos, { r: 1.4, life: .55, grow: .12, s0: .3, fade: .5, add: true, spin: 9 });
      runStd(c, {
        dashStart(c) {
          const P0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          if (c.point) SK.decal(c, SK.ringTex('#7ad8f0', .2, 'v'), c.point, { r: R * .5, life: .62, fin: .1, fade: .2, opacity: .8, order: 5, upd: (e, k, m) => { const s = R * (1 - .35 * k); m.scale.set(s, s, 1); } });
          for (let i = 0; i < 10; i++) { const m = SK.box(i % 2 ? '#7ad8f0' : '#d8f4ff', .1 + (i % 3) * .03, null, null, true); const a0 = i / 10 * PI * 2;
            c.kit.add(m, .55, (e, k) => { const a = a0 + e.t * 14, r = .5 + k * .4; m.position.set(P0.x + Math.cos(a) * r, P0.y + .2 + k * 2.6, P0.z + Math.sin(a) * r); m.material.opacity = 1 - k; m.rotation.set(e.t * 6, e.t * 8, 0); }); }
          c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + 1 + (p.lift || 0), z: p.pos.z }), { color: '#d8f4ff', size: .14, life: .3, dur: .62, every: .02 });
          c.kit.trail(() => { const a = c.t * 16; return { x: p.pos.x + Math.cos(a) * .75, y: p.pos.y + .8 + (p.lift || 0) + Math.sin(a) * .3, z: p.pos.z + Math.sin(a) * .75 }; }, { color: '#7ad8f0', size: .09, life: .35, dur: .62, every: .016 });
        },
        land(c, pos) {
          const P = { x: pos.x, y: pos.y, z: pos.z };
          play('sfx_011_land');
          SK.decal(c, DUSTCROWN(), P, { r: R * .95, life: .9, grow: .14, s0: .4, fade: .5, order: 5 });
          SK.ringMove(c, P, { color: '#e8d8b8', r0: .4, r1: R, life: .3 });
          c.kit.debris(P, { n: 12, colors: ['#e8d8b8', '#c8b090', '#a89070'], size: .16, speed: 4.5, up: 1.6, life: .55, r0: .6 });
          c.kit.flash({ x: P.x, y: P.y + .4, z: P.z }, { color: '#d8f4ff', r: 1.3, life: .14 });
          c.g.shake?.(.14);
        },
      });
    },
    icon(d) {
      for (let i = 0; i < 26; i++) { const q = i / 26, a = q * PI * 2.4, r = 2 + q * 8; d.p(12 + Math.cos(a) * r, 15 - q * 9 + Math.sin(a) * r * .35, q < .5 ? '#7ad8f0' : '#d8f4ff'); }
      d.disk(12, 5, 2, '#ffffff'); d.poly([[10, 7], [14, 7], [13, 11], [11, 11]], '#d8f4ff'); d.ring(12, 21, 8, '#c8b090', PI, PI * 2); d.line(3, 22, 21, 22, '#8a7458');
    },
    sfx: {
      sfx_011_lift: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 400], [.5, 2600]], a: .05, d: .45, v: .45, am: [14, .4] }); A.tone(t, { w: 'sine', fc: [[0, 300], [.5, 900]], a: .1, d: .4, v: .05 }); } },
      sfx_011_land: { rv: .3, f(A, t) { A.tone(t, { fc: [[0, 140], [.15, 50]], d: .2, v: .55 }); A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 2200], [.3, 300]], d: .3, v: .6 }); } },
    },
  },

  // ---- Chains of Hades: underworld cracks open under up to four nearby foes, black iron chains rise out of the ground round
  //      each and pull taut (a star of chains pinning it), hold while the root lasts, then fall to embers over a dark-red seal.
  //      On a boss they snap at once (it is only slowed)
  skill_012: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, root = (e.cc || []).find((x) => x.k === 'root'), HIT = e.hits[0].at;
      play('sfx_012_open', .9);
      SK.decal(c, SEAL(), p.pos, { r: .9, life: .5, grow: .15, s0: .3, fade: .5, add: true, spin: -2 });
      // the foes it will seize (the same shape the blow uses): cracks open under them before the chains rise
      const marks = new Map();
      c.at(.12, null, () => {
        let fs = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: e.radius, cap: e.cap, los: { x: p.pos.x, z: p.pos.z } });
        const spots = fs.length ? fs.map((f) => ({ f, x: f.pos.x, y: f.pos.y, z: f.pos.z })) : [(() => { const q = at(p, p.facing, 3, 0); return { f: null, x: q.x, y: c.kit.raw.ground(q.x, q.z, p.pos.y), z: q.z }; })()];
        for (const s of spots) {
          SK.decal(c, UNDERCRACK(), s, { r: 1.2, life: HIT - .12 + (root?.dur || 1) + .7, grow: .15, s0: .2, fade: .25, order: 4 });
          const chains = [], n = 3, a0 = Math.random() * PI;
          for (let j = 0; j < n; j++) { const a = a0 + j / n * PI * 2, A = { x: s.x + Math.sin(a) * 1.25, y: s.y + .05, z: s.z + Math.cos(a) * 1.25 }, ch = chainPiece(c, 11); chains.push({ ch, A }); }
          marks.set(s.f || 'none', { s, chains, taut: 0, end: null });
          for (const { ch, A } of chains) c.kit.add(ch, HIT - .1 + (root?.dur || 1) + .9, (en) => {
            const m = marks.get(s.f || 'none'), t = c.t, B = s.f && !s.f.dead ? { x: s.f.pos.x, y: s.f.pos.y + .75, z: s.f.pos.z } : { x: s.x, y: s.y + .8, z: s.z };
            const rise = Math.min(1, Math.max(0, (t - .24) / (HIT - .26))), tk = m.taut ? Math.min(1, (t - m.taut) / .06) : 0;
            let op = 1; if (m.end != null && t > m.end) { op = Math.max(0, 1 - (t - m.end) / .35); if (Math.random() < .3) g.fx?.spawn?.(V3(A.x + (B.x - A.x) * Math.random(), A.y + (B.y - A.y) * Math.random(), A.z + (B.z - A.z) * Math.random()), 1, { colors: ['#ff4a3a', '#ffb050', '#3a0806'], speed: .8, gravity: -2, life: .4, size: .07 }); if (op <= 0) return false; }
            ch.userData.set(A, B, (1 - tk) * .45 * (1 - rise * .3), rise, op);
          });
        }
      });
      c.at(.24, null, () => play('sfx_012_rattle', .8));
      runStd(c, {
        impact(c, h, ctr, foes) {
          play('sfx_012_taut');
          for (const f of foes.length ? foes : ['none']) {
            const m = marks.get(f); if (!m) continue;
            m.taut = c.t; const boss = f !== 'none' && tierOf(f) === 'boss', hold = f === 'none' ? .15 : boss ? .12 : (root?.dur || 1) * (tierOf(f) === 'elite' ? (root.elite ?? .5) : 1);
            m.end = c.t + hold;
            if (f !== 'none') { c.kit.flash({ x: f.pos.x, y: f.pos.y + .8, z: f.pos.z }, { color: '#ff4a3a', r: 1.1, life: .16 }); c.at(c.t + hold, null, () => { SK.decal(c, SEAL(), f.pos, { r: 1.05, life: 1, fin: .05, fade: .6, order: 5 }); play('sfx_012_break', .6); }); }
          }
          for (const [f, m] of marks) if (!m.taut) { m.taut = c.t; m.end = c.t + .1; } // (a foe that slipped away: its chains close on nothing)
          if (foes.length) g.shake?.(.12);
        },
        tail: (root?.dur || 1) + .8,
      });
    },
    icon(d) {
      d.disk(12, 18, 5, '#3a0806'); d.disk(12, 18, 3, '#0a0204'); d.line(9, 18, 6, 21, '#ff4a3a'); d.line(15, 18, 19, 21, '#ff4a3a');
      for (let i = 0; i < 5; i++) { d.ring(5 + i * 1.8, 16 - i * 2.8, 1.6, i % 2 ? '#6a6a78' : '#2a2a32'); d.ring(19 - i * 1.8, 16 - i * 2.8, 1.6, i % 2 ? '#2a2a32' : '#6a6a78'); }
      d.p(12, 3, '#ff4a3a'); d.p(11, 4, '#ffb050'); d.p(13, 4, '#ffb050');
    },
    sfx: {
      sfx_012_open: { rv: .5, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.4, 40]], a: .05, d: .4, v: .15, filt: ['lowpass', 300, 1] }); A.crk(t, .35, [30, 80], .25, 900, 'bandpass', 1); } },
      sfx_012_rattle: { rv: .3, f(A, t) { for (let i = 0; i < 6; i++) A.metal(t + i * .035 + Math.random() * .01, 900 + Math.random() * 500, [1, 2.7], [.4, .2], [.08, .05], .06); } },
      sfx_012_taut: { rv: .35, f(A, t) { A.metal(t, 220, [1, 2.4, 3.9, 5.3], [.5, .3, .2, .1], [.4, .3, .2, .12], .16); A.tone(t, { fc: [[0, 110], [.12, 60]], d: .15, v: .4 }); } },
      sfx_012_break: { gap: .1, rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 1800], [.3, 400]], d: .3, v: .2 }); A.crk(t, .3, [60, 5], .15, 2500); } },
    },
  },

  // ---- Ice Mirror (side): a faceted hexagonal ice mirror with a silver rim stands tilted before her and a frost crescent
  //      spreads on the ground; the first shot that strikes it cracks it across (the shot is weakened and swallowed), it
  //      bursts in frozen shards and a frost pulse rolls out around her; untouched, it melts away after 3 s
  skill_074: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, dur = e.buff.dur, h = e.hits[0];
      let state = 'up', hitAt = -1;
      play('sfx_074_form', .9);
      const make = (tx) => { const m = new THREE.Mesh(SK.PLANE, new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.material.userData.own = true; m.renderOrder = 7; return m; };
      const glass = make(MIRROR(false)), crack = make(MIRROR(true)), holder = new THREE.Group(), tilt = new THREE.Group(); crack.visible = false;
      tilt.add(glass, crack); holder.add(tilt); tilt.rotation.x = -1; glass.scale.set(1.8, 2, 1); crack.scale.set(1.8, 2, 1);
      const mirror = c.kit.add(holder, dur + .5, (en, k, dt) => {
        const P = at(p, p.facing, 1.25, 1.15 + (p.lift || 0)); holder.position.set(P.x, P.y, P.z); holder.rotation.y = p.facing;
        const s = Math.min(1, en.t / .14), melt = state === 'up' && en.t > dur - .4 ? (dur - en.t) / .4 : 1;
        holder.scale.set(s, s * Math.max(0, melt), s); glass.material.opacity = crack.material.opacity = Math.max(0, melt) * .92;
        if (melt < 1 && Math.random() < .3) g.fx?.spawn?.(V3(P.x + (Math.random() - .5), P.y - .4, P.z), 1, { colors: ['#bff0ff', '#e8fbff'], speed: .2, gravity: 6, life: .4, size: .06 });
        if (state === 'cracked' && c.t - hitAt > .16) { state = 'gone'; shatter(P); return false; }
        if (melt <= 0) return false;
      });
      const frost = SK.decal(c, FROSTARC(), at(p, p.facing, .6, 0), { r: 1.6, life: dur, fin: .2, fade: .15, opacity: .85, order: 4, upd: (en, k, m) => { if (state === 'gone' && c.t - hitAt > .5) return false; const P = at(p, p.facing, .6, 0); m.position.x = P.x; m.position.z = P.z; m.rotation.z = SK.rotFor(p.facing); } });
      void frost;
      const shatter = (P) => { c.kit.debris(P, { n: 10, colors: ['#ffffff', '#bff0ff', '#9ad8f0', '#c8d0d8'], size: .12, speed: 4, up: 2.5, life: .7, slab: true }); c.kit.flash(P, { color: '#e8fbff', r: 1.4, life: .16 }); play('sfx_074_shatter', .9); };
      // the catch: the first ranged blow from before her strikes the mirror (weakened by its share), and it bursts
      SK.guard(c, (amount, from, o) => {
        if (state !== 'up' || !o?.ranged || !from || p.inv > 0 || p.dead || mirror.dead) return;
        const a = Math.atan2(from.x - p.pos.x, from.z - p.pos.z); let df = Math.abs(((a - p.facing) % (2 * PI) + 3 * PI) % (2 * PI) - PI);
        if (df > 1.35) return;
        state = 'cracked'; hitAt = c.t; glass.visible = false; crack.visible = true;
        const P = at(p, p.facing, 1.05, 1.2);
        c.kit.flash(P, { color: '#ffffff', r: 1.2, life: .12 }); play('sfx_074_crack');
        c.at(c.t + .14, null, () => {
          c.flags.full = true; resolveHit(c, h, 0, null, false); // the frost pulse (the data's conditional hit, now that it holds)
          SK.ringMove(c, p.pos, { color: '#bff0ff', r0: .5, r1: e.radius, life: .35 }); c.kit.wall(p.pos, { color: '#bff0ff', r0: .5, r1: e.radius, h: .6, layers: 3, life: .4 });
          SK.decal(c, FROSTSTAR(), p.pos, { r: e.radius * .9, rot: Math.random() * PI, life: 1.2, grow: .12, s0: .3, fade: .5, order: 4 });
          play('sfx_074_pulse'); g.shake?.(.1);
        });
        return amount * (1 - (e.buff.mirror || 0));
      });
      runStd(c, { full: () => false, buffAt: .1, tail: dur + .2 });
    },
    icon(d) {
      const hex = (r) => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * PI * 2 + PI / 6; return [12 + Math.cos(a) * r, 12 + Math.sin(a) * r * 1.1]; });
      d.poly(hex(10.5), '#4a5a6a'); d.poly(hex(9.5), '#e8eef4'); d.poly(hex(8.2), '#9ad8f0'); d.poly([[12, 12], ...hex(8.2).slice(0, 2)], '#d8f8ff'); d.poly([[12, 12], ...hex(8.2).slice(3, 5)], '#7ac0e0');
      d.line(8, 6, 12, 4, '#ffffff'); d.line(3, 20, 7, 17, '#c8f4ff'); d.p(20, 3, '#ffffff'); d.p(21, 20, '#bff0ff');
    },
    sfx: {
      sfx_074_form: { rv: .5, f(A, t) { A.metal(t, 1568, [1, 2.01, 3.2], [.4, .25, .15], [.6, .4, .3], .08); A.nz(t, { type: 'highpass', f: 5000, a: .05, d: .25, v: .1 }); } },
      sfx_074_crack: { rv: .2, f(A, t) { A.crk(t, .12, [400, 50], .4, 4000); A.metal(t, 2637, [1, 1.6], [.4, .2], [.1, .06], .1); } },
      sfx_074_pulse: { rv: .5, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 3000], [.4, 700]], a: .005, d: .4, v: .4 }); A.metal(t + .02, 1318.5, [1, 2.4, 3.9], [.3, .2, .1], [.6, .4, .2], .07); } },
      sfx_074_shatter: { rv: .35, f(A, t) { for (let i = 0; i < 4; i++) A.metal(t + i * .03, 2500 + i * 400, [1, 1.7, 2.6], [.3, .2, .1], [.2, .12, .08], .06); A.nz(t, { type: 'highpass', f: 4500, d: .12, v: .3 }); } },
    },
  },

  // ---- DRAGONWAKE CATACLYSM (ultimate I, the second): the arena's ring and a marked lane of chevrons light up; a huge
  //      spectral dragon (seen from above: horned head, gold spine, beating wings; its shadow sweeping the ground) coils round
  //      the arena, hangs at the lane's far end beating its wings, dives along the lane and curls into a fireburst at its
  //      heart: claw scars tear the ground, large scales scatter as embers; three fire pulses roll out over the scars
  skill_086: {
    run(c) {
      const p = c.p, g = c.g, e = c.e, R = e.radius, DIVE = e.hits[0].at, f0 = p.facing, rot = SK.rotFor(f0), dir = fwd(f0, 1);
      const C0 = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, START = { x: C0.x - dir.x * 5.5, z: C0.z - dir.z * 5.5 }, ALT = 4.6;
      p.inv = Math.max(p.inv || 0, DIVE + .1);
      play('sfx_086_roar', 1.1);
      c.kit.telegraph(C0, { r: R, life: DIVE, color: '#ff6a4a' });
      SK.decal(c, LANE(), C0, { w: 3, h: R * 2, rot, life: DIVE + .15, fin: .4, fade: .1, opacity: .85, order: 5, upd: (en, k, m) => { m.material.opacity = (.55 + .3 * Math.sin(en.t * 10)) * Math.min(1, en.t / .4); } });
      c.kit.runes(C0, { n: 6, r: R * .82, color: '#ffb050', life: 1.3, rise: .4, size: .55, y: .1, delay: .08, spin: .4, seed: 4 });
      // the dragon: circling (0 .. 1.2), hanging at the lane's far end with beating wings (1.2 .. 1.45), the dive (1.45 .. DIVE),
      // then it curls into the burst (spins, shrinks, burns away)
      const W0 = 3.1, TH0 = f0 + PI - W0 * 1.2, path = (t) => {
        if (t < 1.2) { const th = TH0 + W0 * t, rr = 5.5; return { x: C0.x + Math.sin(th) * rr, z: C0.z + Math.cos(th) * rr, y: ALT + Math.sin(t * 3) * .4, h: th + PI / 2 }; }
        if (t < 1.45) { const q = (t - 1.2) / .25; return { x: START.x, z: START.z, y: ALT + q * .8, h: TH0 + W0 * 1.2 + PI / 2 + ((f0 - (TH0 + W0 * 1.2 + PI / 2) + PI * 3) % (PI * 2) - PI) * Math.min(1, q * 2) }; }
        const q = Math.min(1, (t - 1.45) / (DIVE - 1.45)), qq = q * q; return { x: START.x + (C0.x + dir.x * .5 - START.x) * qq, z: START.z + (C0.z + dir.z * .5 - START.z) * qq, y: ALT + .8 - (ALT - .2) * qq, h: f0 };
      };
      const beat = (t) => (t < 1.2 ? .75 + .25 * Math.sin(t * 9) : t < 1.45 ? .6 + .4 * Math.sin((t - 1.2) * 34) : .45);
      const drag = dragonModel(DPAL, { px: .21, opacity: .82, outline: '#3a0a06' }), shadow = dragonModel(DSHADOW, { px: .21, depth: 1, opacity: .32 });
      const place = (m, P, y, s, wb) => { m.position.set(P.x, y, P.z); m.rotation.y = SK.rotFor(P.h); m.scale.setScalar(s); for (const w of m.userData.wings) w.scale.x = wb; };
      c.kit.add(drag, DIVE + .45, (en, k, dt) => {
        const t = en.t;
        if (t < DIVE) { const P = path(t); place(drag, P, C0.y + P.y, Math.min(1, .3 + t / .3), beat(t)); dragonOpacity(drag, Math.min(.82, t / .3)); if (Math.random() < .5) g.fx?.spawn?.(V3(P.x, C0.y + P.y, P.z), 1, { colors: ['#ff6a2a', '#ffc040'], speed: 1.2, gravity: 3, life: .5, size: .12 }); }
        else { const q = (t - DIVE) / .45; drag.rotation.y += dt * 16; drag.scale.setScalar(Math.max(.01, 1 - q)); drag.position.y = C0.y + .8 + q * 1.5; dragonOpacity(drag, .9 * (1 - q)); }
      });
      c.kit.add(shadow, DIVE + .02, (en) => { const t = en.t, P = path(t); place(shadow, P, c.kit.raw.ground(P.x, P.z, C0.y) + .06, 1 + (P.y - 1) * .04, beat(t)); dragonOpacity(shadow, Math.min(.38, t / .5) * (t < 1.45 ? .8 : 1)); });
      // the wing beats: gusts rolling out from under it
      for (const tb of [1.24, 1.33, 1.42]) c.at(tb, null, () => { const P = path(tb); SK.ringMove(c, { x: P.x, y: C0.y, z: P.z }, { color: '#ffb050', r0: .8, r1: 3.2, life: .3, opacity: .7 }); play('sfx_086_wing', .8); });
      c.at(1.45, null, () => play('sfx_086_dive', 1.1));
      let glow = 0;
      runStd(c, {
        tail: .7,
        impact(c, h, ctr, foes, i) {
          if (h.phase === 'dive') {
            g.shake?.(.7); g.hitstop?.(.1); g.flash?.(.08, '#ffb070');
            play('sfx_086_burst', 1.3); c.at(c.t + .4, null, () => play('sfx_086_tail', 1));
            c.kit.flash({ x: C0.x, y: C0.y + 1.4, z: C0.z }, { color: '#ff8a3a', r: 4.6, life: .3 });
            c.kit.wall(C0, { color: '#ff6a2a', r0: .8, r1: R, h: 1.4, layers: 4, life: .6 });
            c.kit.shock(C0, { color: '#ffb050', r0: .5, r1: R * 1.05, life: .6 });
            SK.decal(c, CLAW(false), at({ pos: C0 }, f0, 1, 0), { w: R * 1.15, h: R * 1.3, rot, life: 3.6, grow: .12, s0: .4, fade: .3, order: 4 });
            glow = 1.2;
            SK.decal(c, CLAW(true), at({ pos: C0 }, f0, 1, 0), { w: R * 1.15, h: R * 1.3, rot, life: 3.4, grow: .12, s0: .4, fade: .3, add: true, order: 5, po: 1, upd: (en, k, m, dt) => { glow = Math.max(0, glow - dt * 1.4); m.material.opacity *= Math.min(1, .25 + glow); } });
            c.kit.groundMark(C0, { kind: 'scorch', r: 2.6, color: '#ff6a2a', life: 3.4, fade: .4 });
            c.kit.debris(C0, { n: 16, slab: true, colors: ['#c8301a', '#ff6a2a', '#ffc040', '#3a0a06'], size: .32, speed: 7.5, up: 7, life: 1.4, r0: .8 });
            for (let j = 0; j < 8; j++) c.at(c.t + j * .03, null, () => g.fx?.spawn?.(V3(C0.x + (Math.random() - .5) * 3, C0.y + .3, C0.z + (Math.random() - .5) * 3), 3, { colors: ['#fff2b0', '#ff9a3a', '#c8301a'], speed: 2, gravity: -7, life: .6, size: .2 }));
          } else {
            play('sfx_086_pulse', .9); glow = Math.max(glow, .9);
            SK.ringMove(c, C0, { color: '#ff6a2a', r0: 1.5, r1: R, life: .45, opacity: .9 });
            for (let j = 0; j < 10; j++) { const a = j / 10 * PI * 2 + i, r = 2 + Math.random() * (R - 2.5); g.fx?.spawn?.(V3(C0.x + Math.sin(a) * r, C0.y + .2, C0.z + Math.cos(a) * r), 2, { colors: ['#ffb050', '#ff6a2a', '#c8301a'], speed: 1, gravity: -5, life: .5, size: .14 }); }
            c.g.shake?.(.12);
          }
        },
      });
    },
    icon(d) {
      d.poly([[12, 2], [14, 6], [13, 13], [14, 20], [12, 23], [10, 20], [11, 13], [10, 6]], '#c8301a'); d.line(12, 5, 12, 20, '#ffc040');
      d.poly([[11, 8], [1, 4], [3, 9], [2, 14], [10, 13]], '#ff6a2a'); d.poly([[13, 8], [23, 4], [21, 9], [22, 14], [14, 13]], '#ff6a2a');
      for (const [x0, x1] of [[2, 10], [22, 14]]) { d.line(x0, 5, x1, 12, '#ffc040'); }
      d.p(11, 4, '#fff2b0'); d.p(13, 4, '#fff2b0'); d.ring(12, 13, 10, '#ff9a3a', PI * .15, PI * .85);
    },
    sfx: {
      sfx_086_roar: { rv: .6, duck: [.3, 1.2], f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 70], [.5, 110], [1.1, 60]], a: .15, h: .5, d: .4, v: .2, filt: ['lowpass', 700, 2], vib: [7, 60, .1] }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.5, fc: [[0, 500], [.6, 900], [1.1, 300]], a: .2, h: .4, d: .4, v: .35, am: [18, .5] }); A.choir(t + .3, [43, 50, 55], .4, .4, .4, .1); } },
      sfx_086_wing: { gap: .06, rv: .3, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 900], [.15, 200]], a: .02, d: .15, v: .9 }); A.tone(t, { fc: [[0, 80], [.12, 45]], d: .12, v: .3 }); } },
      sfx_086_dive: { rv: .3, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.4, fc: [[0, 500], [.25, 3200]], a: .05, d: .15, v: .9 }); A.tone(t, { w: 'sawtooth', fc: [[0, 300], [.25, 90]], a: .03, d: .2, v: .12, filt: ['lowpass', 1200, 1] }); } },
      sfx_086_burst: { rv: .55, duck: [.45, 2], f(A, t) { A.tone(t, { fc: [[0, 80], [1, 26]], a: .002, d: 1.1, v: 1 }); const r = A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 5000], [1, 200]], a: .003, d: 1, v: 1.2 }); A.wobble(r.g2, t, .9, .06, .08); A.crk(t, 1.1, [120, 10], .35, 3000); A.metal(t + .02, 164.8, [1, 2.4, 3.6], [.4, .25, .15], [1.6, 1, .6], .1); } },
      sfx_086_pulse: { rv: .4, gap: .2, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 3000], [.35, 400]], a: .01, d: .35, v: .6 }); A.tone(t, { fc: [[0, 120], [.3, 50]], d: .3, v: .4 }); A.crk(t, .3, [60, 8], .2, 2500); } },
      sfx_086_tail: { rv: .9, f(A, t) { A.choir(t, [43, 50, 55, 62], .1, .4, 1.6, .1); A.metal(t, 110, [1, 2, 3.01], [.4, .3, .2], [2.6, 2, 1.4], .07); } },
    },
  },
};

// Quake Ring's plates: brown stone plates heaved up on a fracture ring, turning, then dropped back and sinking
function plates(c, C, r, n, ring) {
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2 + ring * .4 + (Math.random() - .5) * .3, x = C.x + Math.sin(a) * r, z = C.z + Math.cos(a) * r, gy = c.kit.raw.ground(x, z, C.y);
    const s = .45 + Math.random() * .3, m = new THREE.Group(), slab = SK.box(i % 2 ? '#7a5e3e' : '#9a7a52', s, .14, s * .8), top = SK.box('#b89a70', s * .85, .03, s * .65); top.position.y = .08; m.add(slab, top);
    const spin = (Math.random() - .5) * 3, tilt = (Math.random() - .5) * 1.2, up = .35 + Math.random() * .3;
    c.kit.add(m, 1.4, (e) => {
      const t = e.t, h = t < .32 ? Math.sin(PI * t / .32) * up : 0, k = Math.min(1, t / .32);
      m.position.set(x, gy + .05 + h - (t > 1 ? (t - 1) * .25 : 0), z); m.rotation.set(tilt * Math.sin(PI * k), a + spin * k, 0);
      if (t > 1.15) m.scale.setScalar(Math.max(.01, 1 - (t - 1.15) / .25));
    });
  }
}
export { shadeHex };
