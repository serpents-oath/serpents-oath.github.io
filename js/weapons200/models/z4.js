// WEAPONS 200, batch z4 (registry.js batches(): the wizard's flying books, the support path's off hand, levels 40-260). The recipe
// of docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"). Each item: its he / es name, its SPEC (plain data read
// from the package's look; every item is a book, whatever its words name: a "tablet" or a "star map" is drawn as a book that carries
// it) and the book builder below (the kit has only the placeholder).
// THE PAIRS: each book is built from the FAMILY of its level (models/z3.js FAM_SUP), the same metals, wood or stone, glass and motif
// as the staff of that level, so staff + book read as one set; each keeps its own accent and outline.
// Built like kit.js bookOff: in the left hand's space (online.js mounts it as today's focus), makeShield's pivots undone; THREE pages
// named 'w200page', each hinged at the spine (play.js turns them by their z rotation: from one half of the spread over to the other).
// The book's own frame: the spine along its z, the open spread across its y, the open face toward its +x (the side a turning page
// lifts to); the frame is turned in the hand so that face looks up and toward the item icon's camera.
import { KIT } from '../../weapons.js';
import { glowBall, motes } from '../../gearkit.js';
import { ACC, grade, GLOW } from '../kit.js';
import { ring, pl, fan, wing } from './z1.js';
import { FAM_SUP } from './z3.js';

const { THREE, pivot, cone, rod, seg, px, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;

export const BATCH = 'z4';
export const NAMES = {
  'WPN-0190': { he: 'קודקס עלי הכותרת', es: 'Códice de Pétalos' },
  'WPN-0191': { he: 'ספר הרעם העדין', es: 'Libro del Trueno Apacible' },
  'WPN-0192': { he: 'כתב היד של הכרכום', es: 'Manuscrito de Azafrán' },
  'WPN-0193': { he: 'פוליו אור הירח', es: 'Folio de la Luz de Luna' },
  'WPN-0194': { he: 'תהלים המגן', es: 'Salterio de la Égida' },
  'WPN-0195': { he: 'אטלס האורקל', es: 'Atlas Oracular' },
  'WPN-0196': { he: 'כתבי שלוש האחיות', es: 'Escritura de las Tres Hermanas' },
  'WPN-0197': { he: 'כנפי אתנה', es: 'Alas de Atenea' },
  'WPN-0198': { he: 'ספר תשעת השחרים', es: 'Libro de los Nueve Amaneceres' },
  'WPN-0199': { he: 'ספר המזמורים האלמותי', es: 'Himnario Inmortal' },
  'WPN-0200': { he: 'הספר האינסופי', es: 'El Tomo Infinito' },
};

function unshield(F) { // (kit.js bookOff's: makeShield's S and F undone)
  const root = F.parent?.parent; root?.updateMatrixWorld(true);
  const p = new THREE.Group(); F.add(p);
  if (root) { const inv = new THREE.Matrix4().copy(F.matrixWorld).invert().multiply(root.matrixWorld); p.applyMatrix4(inv); }
  return p;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// the book frame in the hand: its +x (the open face) up and toward the icon's camera, its z (the spine) as near the hand's y as that allows
const BOOK_Q = (() => { const n = V(-.8, .45, .3).normalize(), up = V(0, 1, 0), z = up.clone().addScaledVector(n, -up.dot(n)).normalize(), y = z.clone().cross(n); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(n, y, z)); })();
// the face plane inside the book frame: a plate's x across the spread (the frame's y), its z up the spine, its depth behind the book
const FACE_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(-1, 0, 0), V(0, 0, 1)));
const face = (b, d = 0) => { const q = pivot(b, -d, 0, 0); q.quaternion.copy(FACE_Q); return q; };
// a half of the spread (k -1 / +1) at angle a from the face: a pivot whose +x runs out from the spine across that half
const half = (b, k, a) => { const h = pivot(b, 0, 0, 0); h.rotation.z = k * a; return h; };
const rect = (W, H, x0 = 0) => [[x0, -H], [W, -H], [W, H], [x0, H]];

// the forms: extras round the open book (b: the book frame; s.W the half-spread's width, s.H the spine's half-length)
const FORMS = {
  // an open codex of olive boards on an electrum chain, scroll rolls at its edges, amber resin set in the boards, a crook clasp
  chained: (b, s, C, acc) => {
    for (const k of [-1, 1]) { const h = half(b, k, 1.2); px(rod(h, .016, .016, -s.H * 1.05, s.H * 1.05, C.page, 6), 'band').position.x = s.W + .01; glowBall(h, .012, acc, s.W * .55, -k * .012, s.H * .55); }
    for (let i = 0; i < 4; i++) seg(b, [-.01, 0, -s.H - i * .025], [-.01, 0, -s.H - (i + 1) * .025], .004, .004, C.metal, 3);
    glowBall(b, .012, C.metalL, -.01, 0, -s.H - .11);
    if (s.wings) for (const k of [-1, 1]) wing(face(b, .02), k * s.W * .8, -s.H * .2, k, s.W * 2.1, C.glass, C.metalD, 0);
  },
  // a grimoire bound in marble, a small column at each end of its spine, the stitches dark along its edges
  columns: (b, s, C, acc) => {
    const q = face(b, .012), X = s.W + .075, T = s.H + .04;
    for (const k of [-1, 1]) { pl(q, rect(.014, T, -.014).map(([x, z]) => [k * X + x, z]), .02, C.metal, C.metalD, .005); pl(q, rect(.026, .012, -.026).map(([x, z]) => [k * X + x + .006, z + T]), .024, C.metalL, C.metalD, .004); pl(q, rect(.026, .012, -.026).map(([x, z]) => [k * X + x + .006, z - T]), .024, C.metalL, C.metalD, .004); }
    pl(q, [[-X - .03, T + .012], [X + .03, T + .012], [0, T + .07]], .024, C.metalL, C.metalD, .006); // (the pediment over its temple)
    glowBall(b, .016, acc, .03, 0, 0);
  },

  // a manuscript in bloodglass with one great golden wing and one small, a red channel down its spine
  wingsAsym: (b, s, C, acc) => {
    const q = face(b, .015); wing(q, s.W * .9, -s.H * .4, 1, s.W * (s.big || 2.2), C.metal, C.metalD, 0); wing(q, -s.W * .9, -s.H * .1, -1, s.W * 1.1, C.metal, C.metalD, 0);
    seg(b, [.008, 0, -s.H], [.008, 0, s.H], .005, .005, '#ff4a3a', 4, GLOW); glowBall(b, .016, acc, .03, 0, s.H * .3);
    if (s.horns) for (const k of [-1, 1]) seg(b, [-.01, k * s.W * .35, s.H + .005], [-.01, k * s.W * .8, s.H + .1], .014, .003, C.metalL, 5);
    if (s.halo) { ring(b, s.H * 1.25, .007, acc, -.03, 0, 0, 0, HP, 0, { n: 14, glow: true }); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + .2; seg(b, [-.03, sin(a) * s.H * 1.35, cos(a) * s.H * 1.35], [-.03, sin(a) * s.H * 1.65, cos(a) * s.H * 1.65], .005, .002, acc, 3, GLOW); } }
  },
  // a folio of orchid-black crystal: a fan of crystal pages rising over its head, brass hourglass clasp, green light
  crystalFan: (b, s, C, acc) => {
    fan(face(b, .012), 0, 7, s.H * 2.5, .034, 2.4, C.glass, C.metal, 0);
    px(cone(b, .02, .03, C.metal, -.01, 0, -s.H - .02, 5), 'band'); const c2 = px(cone(b, .02, .03, C.metal, -.01, 0, -s.H - .05, 5), 'band'); c2.rotation.x = PI;
    glowBall(b, .018, acc, .03, 0, -s.H * .2);
  },
  // a psalter of granite iron before a great halo ring, a collar of six hexagon spikes round the ring
  halo: (b, s, C, acc) => {
    const R = Math.max(s.W, s.H) * 1.55; ring(b, R, .013, C.metal, -.025, 0, 0, 0, HP, 0, { n: 18 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6, c = cone(b, .016, .06, C.metalL, -.025, sin(a) * (R + .025), cos(a) * (R + .025), 6); c.rotation.x = a; }
    glowBall(b, .018, acc, .03, 0, s.H * .2);
  },
  // an oracle's tablet-book hung on two chains from a pearl bar, serpent heads on the bar's ends, a broken mask on its brow
  hanging: (b, s, C, acc) => {
    const q = face(b, .006), top = s.H + .1, X = s.W * 1.6;
    pl(q, rect(X, .012, -X).map(([x, z]) => [x, z + top]), .022, C.metal, C.metalD, .005);
    for (const k of [-1, 1]) { pl(q, [[k * X, top - .02], [k * (X + .045), top], [k * X, top + .022]], .02, C.metalD, null); seg(b, [-.006, k * s.W * .9, top], [-.006, k * s.W * .9, s.H + .02], .003, .003, C.metalD, 3); }
    pl(face(b, -.012), [[-.03, s.H * .55], [.03, s.H * .55], [.035, s.H * .8], [0, s.H * .9], [-.025, s.H * .82]], .01, C.metalL, C.metal, .004);
    glowBall(b, .016, acc, .03, 0, s.H * .1);
  },

  // a star map spread wide: arcs of its orbits over the pages, star points, flame ribs flaring at its edges
  starmap: (b, s, C, acc) => {
    for (const k of [-1, 1]) { const h = half(b, k, 1.12); for (let i = 0; i < 4; i++) glowBall(h, .007, '#fff6d0', s.W * (.3 + (i % 2) * .4), -k * .012, -s.H * .6 + i * s.H * .4); for (let i = 0; i < 3; i++) { const c = cone(h, .012, .05, acc, s.W + .02, 0, -s.H * .6 + i * s.H * .6, 4, GLOW); c.rotation.z = -HP; } }
    ring(b, s.W * .9, .005, C.metalL, .02, 0, 0, 0, HP, 0, { n: 16, a: PI }); ring(b, s.W * .6, .005, C.metal, .02, 0, 0, 0, HP, 0, { n: 12, a: PI });
    glowBall(b, .014, acc, .04, 0, 0);
  },
  // a codex of the sun's feathers: white feathers rayed out behind it, a serpent helix of gold down its spine
  feathers: (b, s, C, acc) => {
    const q = face(b, .015); for (let i = 0; i < 11; i++) { const a = -1.75 + i * .35, c = cos(a), sn = sin(a), L = s.H * (i % 2 ? 2.2 : 2.9); pl(q, [[0, 0], [.03, L * .5], [0, L], [-.03, L * .5]].map(([x, z]) => [x * c + z * sn, -s.H * .3 + z * c - x * sn]), .008, C.glass, C.metalD, .004); }
    for (let i = 0; i < 6; i++) seg(b, [.006 + .006 * sin(i * 1.4), .006 * cos(i * 1.4), -s.H + i * s.H * .34], [.006 + .006 * sin(i * 1.4 + 1.4), .006 * cos(i * 1.4 + 1.4), -s.H + (i + 1) * s.H * .34], .004, .004, C.metal, 3);
    glowBall(b, .016, acc, .03, 0, s.H * .3);
  },
  // an iron-bound hymnal: a chipped crossguard bar across its spine, iron spikes at its corners, amber panels veined with gold
  ironbound: (b, s, C, acc) => {
    const q = face(b, -.02), X = s.W * 1.75; pl(q, [[-X, -.014], [-s.W * .4, -.018], [s.W * .3, -.012], [X * .8, -.018], [X * .9, .006], [X * .96, .002], [X, .018], [-X * .9, .018], [-X * 1.04, .004]], .022, C.metalD, '#5a5a62', .006); // (the chipped crossguard)
    const r = face(b, .012); for (const k of [-1, 1]) for (const z of [-1, 1]) { const x = k * (s.W + .045), y = z * (s.H + .04); pl(r, [[x - k * .035, y - z * .01], [x + k * .035, y + z * .035], [x - k * .01, y - z * .035]], .016, '#5a5a62', null); }
    seg(b, [.03, -s.W * .3, -s.H * .5], [.03, s.W * .3, s.H * .4], .003, .003, C.metal, 3, GLOW);
    glowBall(b, .016, acc, .03, 0, s.H * .45);
  },

};

// SPEC: kind 'book'; blade the form (FORMS key: the silhouette key's blade); W the half-spread's width, H the spine's half-length (m);
// f the family (FAM_SUP level); acc the accent; the form's own flags (wings, big, horns, halo)
export function book(F, s) {
  const g = unshield(F), b = pivot(g, 0, -.03, .14); b.quaternion.copy(BOOK_Q);
  const C = { ...FAM_SUP[s.f], ...(s.over || {}) }, acc = s.acc || ACC.gold, W = s.W, H = s.H;
  for (const k of [-1, 1]) {
    const h = half(b, k, 1.2); pl(h, rect(W + .034, H + .03), .012, C.cover, C.metal, .01).position.y = k * .01; // (a cover, its rim in the family's metal, behind its leaves: a half's local +y is its back for k +1, its front for k -1)
    const p = half(b, k, 1.12); pl(p, rect(W - .004, H - .006), .016, C.page, null); // (the leaves lying on it, the spread opened in a V)
    for (let i = 0; i < 3; i++) pl(p, rect(W * (i === 2 ? .55 : .75), .007, W * .18).map(([x, z]) => [x, z + H * (.45 - i * .32)]), .004, C.ink || '#5a4a3a', null).position.y = -k * .009; // (lines of its script)
  }
  seg(b, [.014, 0, -H], [.014, 0, H], .009, .009, C.cover, 4); // (the gutter between the two halves)
  px(rod(b, .012, .012, -H - .012, H + .012, C.metal, 6), 'band').position.x = -.006; // (the spine)
  for (let i = 0; i < 3; i++) { const t = pivot(b, .002 + i * .001, 0, 0); t.name = 'w200page'; t.rotation.z = 1.4; pl(t, rect(W - .012, H - .014), .003, C.page, null); } // (hinged at the spine)
  FORMS[s.blade](b, s, C, acc);
  if (grade() >= 1) glowBall(b, .012, acc, .02, 0, -H * .6);
  if (grade() >= 2) motes(b, 4, W * 1.4, -H, H, acc);
  return g;
}

export const SPECS = {
  // open chained scroll codex; amber-caged electrum; suspended resin inclusions; amber
  'WPN-0190': { kind: 'book', blade: 'chained', W: 0.105, H: 0.1, f: 40, acc: ACC.amber },
  // floating stitched grimoire; marble-inlaid silver; Olympian column flute accents; blue
  'WPN-0191': { kind: 'book', blade: 'columns', W: 0.126, H: 0.12, f: 50, acc: ACC.blue },
  // book with asymmetric golden wings; bloodglass steel; red translucent channel; cyan
  'WPN-0192': { kind: 'book', blade: 'wingsAsym', W: 0.1, H: 0.095, f: 60, acc: ACC.cyan },
  // book with crystal-page fan; orchid-black crystal; three negative-space blade voids; green
  'WPN-0193': { kind: 'book', blade: 'crystalFan', W: 0.095, H: 0.09, f: 80, acc: ACC.green },
  // halo-ring manuscript; cyclopean granite iron; hexagonal spiked collar; red
  'WPN-0194': { kind: 'book', blade: 'halo', W: 0.095, H: 0.09, f: 100, acc: ACC.red },
  // hanging oracle tablet; underworld glass; a broken death-mask crest; violet (an oracle's tablet as a book hung on chains)
  'WPN-0195': { kind: 'book', blade: 'hanging', W: 0.126, H: 0.12, f: 120, acc: ACC.violet },
  // animated bifold star map; blue phoenix alloy; flame-shaped vent ribs; gold (a star map as the book's spread)
  'WPN-0196': { kind: 'book', blade: 'starmap', W: 0.14, H: 0.07, f: 140, acc: ACC.gold },
  // sun feather codex; chaos-veined adamas; a serpentine helix spine; black-gold
  'WPN-0197': { kind: 'book', blade: 'feathers', W: 0.095, H: 0.09, f: 160, acc: ACC['black-gold'] },
  // open chained scroll codex; Olympian throne-metal; twin broad celestial wings; teal
  'WPN-0198': { kind: 'book', blade: 'chained', W: 0.11, H: 0.105, f: 200, wings: true, guard: 'wings', acc: ACC.teal },
  // floating stitched grimoire; blackened wrought iron; scarred chipped crossguard; prismatic
  'WPN-0199': { kind: 'book', blade: 'ironbound', W: 0.116, H: 0.11, f: 220, acc: ACC.prismatic },
  // book with asymmetric golden wings; red-sand bronze; twin tapering horn quillons; amber (the divine: a halo of rays behind it)
  'WPN-0200': { kind: 'book', blade: 'wingsAsym', W: 0.105, H: 0.1, f: 260, big: 2.8, horns: true, halo: true, guard: 'halo', acc: ACC.amber },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (F) => book(F, s)]));
