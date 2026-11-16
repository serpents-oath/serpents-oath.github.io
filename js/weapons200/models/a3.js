// WEAPONS 200, batch a3 (registry.js batches(): the archer's 8 arrow grades, levels 10-260: one pool for bow and crossbow, play.js).
// The recipe of docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"): names, SPECS read from the package's look (its
// words kept beside each spec), recipes built by quiverW() below.
// An arrow grade is worn as a quiver on her back (an off hand: SHIELD_BUILD, mounted on the torso as today's arrows, jobmodels.js
// MOUNT.arrows; built in the torso's space, makeShield's pivots undone as jobmodels.js quiver() does). What tells one grade from
// another, in the quiver and in its icon: the quiver's own outline (a plain tube, a flared case, a hexagonal prism, segmented bamboo,
// an open cradle, floating rings), the fletching of the bundle standing out of it, and one arrow strapped across its face showing
// the grade's head (leaf, broad tri-head, fork, barb, needle, crescent, sun, star) at full size.
// Kit candidates: unshield() (kit.js has it, not exported), quiverW() with its HEADS / FLETCH / BODIES tables.
import { KIT } from '../../weapons.js';
import { gem, glowBall, motes } from '../../gearkit.js';
import { ACC, grade, GLOW } from '../kit.js';

const { THREE, pivot, box, tcyl, ball, cone, M, flat, seg, noOL, px, torusGeo, featherPts, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;

export const BATCH = 'a3';
export const NAMES = {
  'WPN-0114': { he: 'חיצי מעוף הקנה', es: 'Flechas de Vuelo de Junco' },
  'WPN-0115': { he: 'נוצות עלה הארד', es: 'Plumas de Hoja de Bronce' },
  'WPN-0116': { he: 'נוצות הפיצול הכפול', es: 'Emplumado Bífido' },
  'WPN-0117': { he: 'קני קוץ הצפע', es: 'Astiles de Espina de Víbora' },
  'WPN-0118': { he: 'אשפת מחטי הכפור', es: 'Carcaj de Agujas de Escarcha' },
  'WPN-0119': { he: 'נוצות פלדת הירח', es: 'Emplumado de Acero Lunar' },
  'WPN-0120': { he: 'קולמוסי פולח השמש', es: 'Plumas Perforasol' },
  'WPN-0121': { he: 'חיצי מפל הכוכבים', es: 'Flechas de Lluvia Estelar' },
};

// a pivot under F whose space is the shield model's root (identity): makeShield's S and F undone (kit.js / jobmodels.js unshield)
function unshield(F) {
  const root = F.parent?.parent; root?.updateMatrixWorld(true);
  const p = new THREE.Group(); F.add(p);
  if (root) { const inv = new THREE.Matrix4().copy(F.matrixWorld).invert().multiply(root.matrixWorld); p.applyMatrix4(inv); }
  return p;
}
const _up = new THREE.Vector3(0, 1, 0), F_ = 1; // (the face away from her back: +z of the quiver, the side the icon sees)
const aimY = (m, d) => { m.quaternion.setFromUnitVectors(_up, new THREE.Vector3(...d).normalize()); return m; };

// ------------------------------------------------------------------ the parts (quiver space: y up the quiver, x across, -z its face)
// the arrowhead, in a pivot at the shaft's end whose +y is the arrow's way; k its size
const HEADS = {
  leaf: (h, k, C) => px(flat(h, [[0, 0], [.03 * k, .035 * k], [0, .1 * k], [-.03 * k, .035 * k]], .016, C.head), 'edge'),
  tri: (h, k, C) => px(flat(h, [[0, 0], [.055 * k, .01 * k], [.012 * k, .03 * k], [0, .09 * k], [-.012 * k, .03 * k], [-.055 * k, .01 * k]], .016, C.head), 'edge'),
  fork: (h, k, C) => px(flat(h, [[-.01 * k, 0], [.01 * k, 0], [.04 * k, .06 * k], [.03 * k, .1 * k], [.008 * k, .045 * k], [-.008 * k, .045 * k], [-.03 * k, .1 * k], [-.04 * k, .06 * k]], .016, C.head), 'edge'),
  barb: (h, k, C) => px(flat(h, [[0, .0], [.02 * k, .02 * k], [.05 * k, -.02 * k], [.03 * k, .04 * k], [0, .11 * k], [-.03 * k, .04 * k], [-.05 * k, -.02 * k], [-.02 * k, .02 * k]], .016, C.head), 'edge'),
  needle: (h, k, C, acc) => { const c = cone(h, .018 * k, .14 * k, C.head, 0, .07 * k, 0, 4, GLOW); void c; },
  crescent: (h, k, C) => { px(flat(h, [[-.01 * k, 0], [.01 * k, 0], [.012 * k, .03 * k], [.06 * k, .05 * k], [.05 * k, .09 * k], [.02 * k, .06 * k], [0, .1 * k], [-.02 * k, .06 * k], [-.05 * k, .09 * k], [-.06 * k, .05 * k], [-.012 * k, .03 * k]], .016, C.head), 'edge'); },
  sun: (h, k, C, acc) => { const p = []; for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, r = (i % 2 ? .022 : .05) * k; p.push([cos(a) * r, .05 * k + sin(a) * r]); } px(flat(h, p, .016, C.head), 'plate'); glowBall(h, .016 * k, acc, 0, .05 * k, 0); },
  star: (h, k, C, acc) => { const p = []; for (let i = 0; i < 10; i++) { const a = HP + i / 10 * PI * 2, r = (i % 2 ? .022 : .058) * k; p.push([cos(a) * r, .045 * k + sin(a) * r]); } px(flat(h, p, .018, C.head, { basic: true }), 'plate'); glowBall(h, .014 * k, acc, 0, .045 * k, .012); },
};
const CRES = [[0, 0], [.05, .03], [.06, .09], [.03, .05], [0, .07], [-.03, .05], [-.06, .09], [-.05, .03]]; // (a crescent vane)
// the fletching at a shaft's nock end (pivot +y along the arrow, toward the nock): three vanes, by kind
const FLETCH = {
  feather: (f, C, one) => { for (let j = 0; j < (one ? 1 : 2); j++) { const v = flat(f, featherPts(.045, .11), .006, C.fl); v.rotation.set(PI, j * HP, 0); } },
  split: (f, C, one) => { for (let j = 0; j < (one ? 1 : 2); j++) { const v = flat(f, [[0, 0], [.03, .02], [.05, .1], [.02, .06], [0, .11], [-.02, .06], [-.05, .1], [-.03, .02]], .006, C.fl); v.rotation.set(PI, j * HP, 0); } },
  barbed: (f, C, one) => { for (let j = 0; j < (one ? 1 : 2); j++) { const v = flat(f, [[0, 0], [.04, .02], [.025, .05], [.05, .07], [.03, .1], [0, .12], [-.03, .1], [-.05, .07], [-.025, .05], [-.04, .02]], .006, C.fl); v.rotation.set(PI, j * HP, 0); } },
  crystal: (f, C, one) => { const c = cone(f, .014, .08, C.fl, 0, -.04, 0, 4, GLOW); c.rotation.x = PI; },
  crescent: (f, C, one) => { const v = flat(f, CRES, .008, C.fl); v.rotation.set(PI, 0, 0); },
  flame: (f, C, one) => { for (let j = 0; j < (one ? 1 : 2); j++) { const v = flat(f, [[0, 0], [.04, .03], [.02, .06], [.05, .1], [.01, .085], [0, .14], [-.01, .085], [-.05, .1], [-.02, .06], [-.04, .03]], .006, C.fl, { basic: true }); v.rotation.set(PI, j * HP, 0); } },
  star: (f, C, one) => { const v = flat(f, [[0, 0], [.04, .04], [.012, .05], [0, .1], [-.012, .05], [-.04, .04]], .006, C.fl, { basic: true }); v.rotation.set(PI, 0, 0); if (!one) { const w = flat(f, [[0, 0], [.04, .04], [.012, .05], [0, .1], [-.012, .05], [-.04, .04]], .006, C.fl, { basic: true }); w.rotation.set(PI, HP, 0); } },
};
// the quiver's body: y0 .. y1 along y; returns the mouth's half-width (the bundle's spread)
const BODIES = {
  tube: (q, s, C) => { px(tcyl(q, s.r0, s.r1, s.len, C.body, 0, 0, 0, 8), 'leather'); for (const y of [s.len * .44, -s.len * .46]) px(tcyl(q, s.r0 * 1.12, s.r0 * 1.12, .045, C.trim, 0, y, 0, 8), 'band'); return s.r0; },
  flared: (q, s, C) => { px(tcyl(q, s.r0, s.r1, s.len, C.body, 0, 0, 0, 8), 'leather'); px(tcyl(q, s.r0 * 1.5, s.r0, .08, C.trim, 0, s.len * .5, 0, 8), 'band'); return s.r0 * 1.3; },
  hex: (q, s, C) => { px(tcyl(q, s.r0, s.r1, s.len, C.body, 0, 0, 0, 6), 'plate'); for (const y of [s.len * .47, 0, -s.len * .47]) px(tcyl(q, s.r0 * 1.14, s.r0 * 1.14, .04, C.trim, 0, y, 0, 6), 'band'); return s.r0; },
  bamboo: (q, s, C) => { const n = 4, h = s.len / n; for (let i = 0; i < n; i++) { px(tcyl(q, s.r0, s.r0, h - .012, i % 2 ? C.body : C.body2, 0, s.len / 2 - h * (i + .5), 0, 8), 'wood'); px(tcyl(q, s.r0 * 1.1, s.r0 * 1.1, .02, C.trim, 0, s.len / 2 - h * i, 0, 8), 'band'); } return s.r0; },
  case: (q, s, C) => { px(box(q, s.r0 * 2.6, s.len, s.r1 * 1.6, C.body, 0, 0, 0), 'leather'); px(box(q, s.r0 * 2.9, .05, s.r1 * 1.8, C.trim, 0, s.len * .47, 0), 'band'); px(box(q, s.r0 * 1.6, s.len * .5, s.r1 * 1.7, C.body2, 0, -s.len * .12, 0), 'plate'); return s.r0 * 1.2; },
  cradle: (q, s, C) => { px(tcyl(q, s.r1, s.r1 * .6, .06, C.trim, 0, -s.len * .48, 0, 8), 'band'); px(tcyl(q, s.r0 * 1.15, s.r0 * 1.15, .03, C.trim, 0, s.len * .45, 0, 10), 'band');
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; seg(q, [cos(a) * s.r1 * .8, -s.len * .46, sin(a) * s.r1 * .8], [cos(a) * s.r0, s.len * .45, sin(a) * s.r0], .01, .01, i % 2 ? C.body : C.body2, 4); }
    px(tcyl(q, s.r0 * .7, s.r1 * .6, s.len * .9, C.body2, 0, 0, 0, 6), 'plate'); return s.r0; },
  rings: (q, s, C, acc) => { px(tcyl(q, s.r1 * .9, s.r1 * .5, .08, C.trim, 0, -s.len * .48, 0, 8), 'band'); for (let i = 0; i < 3; i++) i % 2 ? noOL(tcyl(q, s.r0 * 1.2, s.r0 * 1.2, .02, acc, 0, s.len * (.42 - i * .42), 0, 12, GLOW)) : px(tcyl(q, s.r0, s.r0, .03, C.trim, 0, s.len * (.42 - i * .42), 0, 12), 'band'); /* (floating rings: flanges round the core) */ px(tcyl(q, s.r0 * .55, s.r1 * .5, s.len * .9, C.body, 0, 0, 0, 6), 'plate'); return s.r0; },
};
// the package's details on the quiver (det)
const DETAILS = {
  hammer: (q, s, C) => { for (let i = 0; i < 6; i++) ball(q, .012, C.trim, (i % 2 ? .4 : -.4) * s.r0, s.len * (.25 - (i >> 1) * .18), s.r0 * .98, 0); }, // (hammered studs)
  tusk: (q, s, C) => { const p = [[0, -s.len * .5, s.r1], [0, -s.len * .62, s.r1 * 1.6], [0, -s.len * .66, s.r1 * 2.6]]; for (let i = 0; i < 2; i++) seg(q, p[i], p[i + 1], .022 - i * .008, .014 - i * .008, C.bone, 5); },
  resin: (q, s, C, acc) => { for (let i = 0; i < 3; i++) glowBall(q, .016, acc, (i - 1) * s.r0 * .5, s.len * (.15 - i * .15), s.r0 * 1.0); },
  cutouts: (q, s, C) => { for (let i = 0; i < 2; i++) { const v = noOL(flat(q, CRES, .012, '#0a0a10')); v.rotation.set(HP, 0, .6 + i * 1.4); v.position.set(s.r0 * .2 * (i ? -1 : 1), s.len * (.1 - i * .25), s.r0 * 1.02); } },
  zigzag: (q, s, C) => { const pts = []; for (let i = 0; i <= 6; i++) pts.push([(i % 2 ? .6 : -.6) * s.r0, s.len * (.35 - i * .12), s.r0 * 1.03]); for (let i = 0; i < 6; i++) seg(q, pts[i], pts[i + 1], .008, .008, C.trim, 4); },
  collar: (q, s, C) => { for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, c = cone(q, .014, .06, C.trim, cos(a) * s.r0 * 1.25, s.len * .4, sin(a) * s.r0 * 1.25, 4); aimY(c, [cos(a), .2, sin(a)]); } },
  vents: (q, s, C, acc) => { for (const k of [-1, 1]) { const v = flat(q, [[0, 0], [.03, .05], [.015, .09], [.04, .14], [0, .12], [-.02, .05]], .012, C.trim); v.rotation.y = k > 0 ? HP : -HP; v.position.set(k * s.r0 * 1.05, -s.len * .2, 0); } glowBall(q, .018, acc, 0, -s.len * .05, s.r0 * 1.05); },
  runes: (q, s, C, acc) => { for (const k of [-1, 1]) glowBall(q, .012, acc, k * .045, -s.len * .1, s.r0 * 1.08); glowBall(q, .016, acc, 0, -s.len * .1, s.r0 * 1.08); },
};
// one arrow along d from a (quiver space): shaft, head at the far end, fletching at the near end
function arrow(q, a, d, L, s, C, acc, head = true, fl = true, r = .008) {
  const b = [a[0] + d[0] * L, a[1] + d[1] * L, a[2] + d[2] * L];
  seg(q, a, b, r, r, C.shaft, 4, { noShadow: true });
  if (head) { const h = pivot(q, ...b); aimY(h, d); (HEADS[s.head] || HEADS.leaf)(h, s.hk || 1, C, acc); }
  if (fl) { const f = pivot(q, ...a); aimY(f, d.map((v) => -v)); f.rotateY(.4); (FLETCH[s.fletch] || FLETCH.feather)(f, C, !head); } // (the bundle: one vane each, seen end on; the strapped arrow two)
}

// SPEC: kind 'arrows'; body (BODIES), len, r0 (mouth), r1 (foot); n the bundle's arrows, spread, fan (their lean); head (HEADS), hk its
// size; fletch (FLETCH); det; pal { body, body2, trim, shaft, head, fl, fl2, bone }; acc. silKey (kit.js) reads body as blade, head
// as guard, fletch as pommel, len as L, r0 as w, fan as curve, spread as gw: the outline's parameters.
export function quiverW(F, s) {
  const g = unshield(F), C = s.pal, acc = s.acc || ACC.gold, gr = grade();
  const q = pivot(g, 0, 0, 0); q.rotation.z = -.42; // slanted across the back, the arrows over the right shoulder (jobmodels.js quiver)
  const mouth = (BODIES[s.body] || BODIES.tube)(q, s, C, acc), top = s.len / 2;
  // the bundle: fletching (or the needles' butts) standing out of the mouth, fanned
  const n = s.n || 6;
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2, x = cos(a) * mouth * .55, z = sin(a) * mouth * .55, lean = ((i % 3) - 1) * (s.fan || .12), len = s.stand || .16;
    const d = [sin(lean) + x * 1.2, 1, z * .6], l = Math.hypot(...d), u = d.map((v) => v / l);
    arrow(q, [x + u[0] * len, top + u[1] * len, z + u[2] * len], u.map((v) => -v), len + .02, s, C, acc, false, true);
  }
  // one arrow strapped across the face: its head shown whole (the grade's mark in the icon and on her back)
  const k = s.cross ?? .5, d = [sin(k), cos(k), 0]; // (head up and out: past the mouth, beside the fletching)
  arrow(q, [-d[0] * s.len * .6, d[1] * -s.len * .6, F_ * mouth * 1.25], d, s.len * 1.2, s, C, acc, true, true, .017);
  for (const kk of s.det || []) DETAILS[kk]?.(q, s, C, acc);
  if (gr >= 1) gem(q, 0, s.len * .3, mouth * 1.05, .016, acc, null);
  if (gr >= 2) motes(q, 5, mouth * 1.6, top - .05, top + .2, acc);
  return g;
}

const pl = (body, body2, trim, shaft, head, fl, fl2, bone = '#efe6cf') => ({ body, body2, trim, shaft, head, fl, fl2, bone });
export const SPECS = {
  // bone fletched shafts; river-forged bronze; terraced hammer marks; red (a plain leather tube, bone-white fletching, a leaf head)
  'WPN-0114': { kind: 'arrows', body: 'tube', len: .48, r0: .07, r1: .06, n: 5, fan: .1, head: 'leaf', hk: 1.8, fletch: 'feather', cross: 0.9, det: ['hammer'], pal: pl('#7a4a28', '#5a3418', '#c08436', '#c8a878', '#f4cc7c', '#efe6cf', '#a82a24'), acc: ACC.red },
  // shallow tri-head arrows; ivory-wrapped meteoric iron; carved tusk at the pommel (-> the quiver's foot); violet
  'WPN-0115': { kind: 'arrows', body: 'flared', len: .5, r0: .07, r1: .052, n: 5, fan: .16, head: 'tri', hk: 2, fletch: 'feather', cross: 1.15, det: ['tusk'], pal: pl('#e6dcc4', '#9a8a6a', '#52525e', '#8a7a5a', '#c8ccd6', '#b06aff', '#efe6cf'), acc: ACC.violet },
  // split bamboo quad-arrow; amber-caged electrum; suspended resin inclusions; gold (a bamboo quiver, forked heads, split vanes)
  'WPN-0116': { kind: 'arrows', body: 'bamboo', len: .54, r0: .062, r1: .062, n: 4, fan: .22, head: 'fork', hk: 2, fletch: 'split', cross: 0.75, det: ['resin'], pal: pl('#a89040', '#c8b060', '#d8c070', '#c8b878', '#fff0b0', '#ffe8a0', '#d8a040'), acc: ACC.amber },
  // amber barbed feather arrows; smoked moonsteel; off-axis crescent cutouts; black-gold
  'WPN-0117': { kind: 'arrows', body: 'hex', len: .5, r0: .068, r1: .058, n: 5, fan: .14, head: 'barb', hk: 2, fletch: 'barbed', cross: 1.3, det: ['cutouts'], pal: pl('#3a404c', '#262a34', '#e8b840', '#2a2a30', '#c8d4e8', '#ffb23a', '#14161c'), acc: ACC['black-gold'] },
  // cold glass needles; storm-nickel; zigzag bifurcated ridges; teal (no feathers: crystal butts, needle heads)
  'WPN-0118': { kind: 'arrows', body: 'case', len: .46, r0: .055, r1: .045, n: 6, fan: .06, stand: .22, head: 'needle', hk: 2, fletch: 'crystal', cross: 0.65, det: ['zigzag'], pal: pl('#5a6670', '#3a4450', '#a8d8e8', '#cfeff8', '#9fefff', '#9fefff', '#e8fbff'), acc: ACC.teal },
  // silver moon darts; cyclopean granite iron; hexagonal spiked collar; prismatic
  'WPN-0119': { kind: 'arrows', body: 'hex', len: .44, r0: .078, r1: .07, n: 5, fan: .2, head: 'crescent', hk: 2.1, fletch: 'crescent', cross: 1.05, det: ['collar'], pal: pl('#5a5654', '#3a3836', '#cfd6e0', '#9aa6b8', '#eef2ff', '#e8f4ff', '#cfd6e0'), acc: ACC.prismatic },
  // solar gold quills; blue phoenix alloy; flame-shaped vent ribs; amber
  'WPN-0120': { kind: 'arrows', body: 'cradle', len: .5, r0: .085, r1: .055, n: 4, fan: .26, head: 'sun', hk: 2, fletch: 'flame', cross: 0.85, det: ['vents'], pal: pl('#1e3a7a', '#2a5ab0', '#e8b840', '#ffd84a', '#ffd84a', '#ffb23a', '#ffe490'), acc: ACC.amber },
  // star-metal bolts; Aetherion star-forged glass; concentric god-runes; blue (floating rings, star heads)
  'WPN-0121': { kind: 'arrows', body: 'rings', len: .52, r0: .09, r1: .06, n: 5, fan: .3, head: 'star', hk: 2.2, fletch: 'star', cross: 1.2, det: ['runes'], pal: pl('#1a2a5a', '#3a5aa0', '#cfe4ff', '#cfe4ff', '#ffffff', '#9fc8ff', '#ffffff'), acc: ACC.blue },
};
for (const s of Object.values(SPECS)) Object.assign(s, { blade: 'q:' + s.body, guard: s.head, pommel: s.fletch, L: s.len, w: s.r0, curve: s.fan, gw: s.cross });

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (F) => quiverW(F, s)]));
