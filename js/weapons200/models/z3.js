// WEAPONS 200, batch z3 (registry.js batches(): the wizard's staffs, levels 20-260: the shared student staff and the support path's
// eleven). The recipe of docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"). Each item: its he / es name, its SPEC
// (plain data read from the package's look; the category wins: every item here is a staff) and the staff builder below.
// THE PAIRS (the wizard's support path is staff + flying book): each support level has a FAMILY (FAM_SUP: its metals, its wood or
// stone, its glass, the book's cover and the motif) that the staff of that level and the book of the same level (models/z4.js) are
// both built from; each item keeps its own accent and outline.
// Weapon space (weapons.js): the grip at the origin, +z up the staff, x across, y the thickness; the head opens in the x-z plane.
import { KIT } from '../../weapons.js';
import { gem, glowBall, motes } from '../../gearkit.js';
import { ACC, grade, GLOW } from '../kit.js';
import { ring, pl, fan, wing, shard } from './z1.js';

const { pivot, box, tcyl, ball, cone, rod, band, seg, chain, noOL, px, grip, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;

export const BATCH = 'z3';
export const NAMES = {
  'WPN-0155': { he: 'מטה התלמיד של רוח המלח', es: 'Báculo del Aprendiz del Viento Salado' },
  'WPN-0179': { he: 'ענף הזרזיר', es: 'Rama del Estornino' },
  'WPN-0180': { he: 'קנה האורקל', es: 'Caña del Oráculo' },
  'WPN-0181': { he: 'שומר השחר', es: 'Guardián del Alba' },
  'WPN-0182': { he: 'מגן הפריחה', es: 'Égida Florecida' },
  'WPN-0183': { he: 'אור הצליין', es: 'Luz del Peregrino' },
  'WPN-0184': { he: 'קדוקאוס התקווה', es: 'Caduceo de la Esperanza' },
  'WPN-0185': { he: 'חסד דלפי', es: 'Gracia de Delfos' },
  'WPN-0186': { he: 'פנס אתנה', es: 'Linterna de Atenea' },
  'WPN-0187': { he: 'דפנת האלמוות', es: 'Laurel Inmortal' },
  'WPN-0188': { he: 'מטה האמברוסיה הנצחית', es: 'Báculo de la Ambrosía Eterna' },
  'WPN-0189': { he: 'המזמור האחרון של האולימפוס', es: 'Último Himno del Olimpo' },
};

// ------------------------------------------------------------------ the support path's families (shared with models/z4.js)
// metal / metalL / metalD: the fittings; wood: the staff (and the book's boards where it has wood); glass; cover: the book's binding
export const FAM_SUP = {
  40: { name: 'olive', metal: '#d8c070', metalL: '#fff0b0', metalD: '#a89040', wood: '#8a6a3a', glass: '#c8eefc', cover: '#6a4a28', page: '#f2e8c8', motif: 'crook' }, // olivewood and amber-caged electrum, quartz
  50: { name: 'temple', metal: '#d6dce6', metalL: '#ffffff', metalD: '#9aa6b8', wood: '#eeeae2', glass: '#cfe4ff', cover: '#e2ddd2', page: '#f6f2ea', motif: 'column' }, // marble-inlaid silver
  60: { name: 'laurel', metal: '#e8b840', metalL: '#ffe490', metalD: '#a8781e', wood: '#3a4a6a', glass: '#3a6ad8', cover: '#8a1a20', page: '#f4ead0', motif: 'laurel' }, // gold laurel, sapphire, bloodglass
  80: { name: 'brass', metal: '#d8a84a', metalL: '#ffe0a0', metalD: '#8a6a2a', wood: '#7a6a3a', glass: '#3a2a4a', cover: '#2a1a36', page: '#e8e0f0', motif: 'hourglass' }, // celestial brass, olivewood, orchid-black crystal
  100: { name: 'granite', metal: '#6a6a74', metalL: '#a8a8b4', metalD: '#3a3a42', wood: '#2a2a30', glass: '#3a2a4a', cover: '#4a4a52', page: '#e6e2da', motif: 'halo' }, // cyclopean granite iron, orchid-black crystal
  120: { name: 'pearl', metal: '#f4eef0', metalL: '#ffffff', metalD: '#c8b8c8', wood: '#d8c8d8', glass: '#4a3060', cover: '#3a2a4a', page: '#f0e8f4', motif: 'serpent' }, // tidepearl, underworld glass
  140: { name: 'orbital', metal: '#c8d0e8', metalL: '#ffffff', metalD: '#7a84a8', wood: '#2a3460', glass: '#2a5ad8', cover: '#1a2a5a', page: '#e8eef8', motif: 'rings' }, // starshard iridium, blue phoenix alloy
  160: { name: 'swan', metal: '#e8b840', metalL: '#ffe490', metalD: '#a8781e', wood: '#2a1a3a', glass: '#f6f2ff', cover: '#1e1a26', page: '#f6f2ff', motif: 'feathers' }, // underworld glass, chaos adamas, swan white
  200: { name: 'celestial', metal: '#e8eef8', metalL: '#ffffff', metalD: '#8a90a8', wood: '#d8dce8', glass: '#e8c060', cover: '#e8c060', page: '#fff8e8', motif: 'wings' }, // diamond celestial steel, Olympian throne-metal
  220: { name: 'voidamber', metal: '#ffd84a', metalL: '#fff0a0', metalD: '#a8781e', wood: '#c87a1a', glass: '#3ae0c0', cover: '#1a1814', page: '#f0e0c0', motif: 'veins' }, // void amberwood, gold veins, wrought iron
  260: { name: 'olympus', metal: '#ffd870', metalL: '#fff4c0', metalD: '#c08a30', wood: '#2a2236', glass: '#e8f4ff', cover: '#c0603a', page: '#fff4e0', motif: 'hymn' }, // chaos-veined adamas, red-sand bronze, gold
};

// ------------------------------------------------------------------ the heads: (g, s, C, z, acc) from z (the collar's top) up
const leaf = (g, x, z, a, L, C, w = .018) => { const c = cos(a), s = sin(a); pl(g, [[0, 0], [w, L * .5], [0, L], [-w, L * .5]].map(([u, v]) => [x + u * c + v * s, z + v * c - u * s]), .01, C.leaf || '#6a9a44', C.leafL || '#a8d070', .005); };
// a laurel wreath round (0, cz) of radius R, open at the top (n leaves a side)
const wreath = (g, cz, R, n, C, L = .05) => { for (const k of [-1, 1]) for (let i = 0; i < n; i++) { const t = -HP + k * (.3 + i / n * 2.6), x = cos(t) * R, z = cz + sin(t) * R; leaf(g, x, z, (k > 0 ? -t : PI - t) + k * .35, L, C); } };
// a bent band: a flat strip of half-width w along a polyline (x, z) in the x-z plane (a crook, a branch), drawn as one plate (the
// kit's chain() of a curve is many differently sized pieces, each a pixel map of its own)
const strip = (g, pts, w0, w1, color, edge, t = .03) => {
  const n = pts.length, R = [], L = [];
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, w = w0 + (w1 - w0) * i / (n - 1); R.push([pts[i][0] + dz / l * w, pts[i][1] - dx / l * w]); L.push([pts[i][0] - dz / l * w, pts[i][1] + dx / l * w]); }
  return pl(g, [...R, ...L.reverse()], t, color, edge, .006);
};
const HEADS = {
  // a student's coral crown: three short bronze branches, horn quillons at the collar, a violet bead
  coral: (g, s, C, z, acc) => {
    for (const k of [-1, 1]) chain(g, [[k * .02, 0, z - .03], [k * .09, 0, z], [k * .11, 0, z + .08]], .014, .004, C.metalL, 4);
    seg(g, [0, 0, z], [0, 0, z + .2], .018, .01, C.metal, 5);
    for (const k of [-1, 1]) chain(g, [[0, 0, z + .04], [k * .06, 0, z + .1], [k * .07, 0, z + .17]], .012, .007, C.metal, 5);
    for (const [x, zz] of [[0, .21], [-.07, .18], [.07, .18]]) px(ball(g, .014, C.metalL, x, 0, z + zz, 0), 'band');
    glowBall(g, .026, acc, 0, 0, z + .1);
  },
  // a shepherd's crook of olivewood, quartz teeth along its outer curve, a prismatic light hung from its end
  crook: (g, s, C, z, acc) => {
    const p = [[0, 0, z - .02], [0, 0, z + .18], [.04, 0, z + .29], [.12, 0, z + .32], [.19, 0, z + .26], [.18, 0, z + .16]];
    strip(g, [[0, z - .04], [0, z + .1], [.005, z + .2], [.04, z + .29], [.12, z + .32], [.19, z + .26], [.18, z + .16]], .022, .016, C.wood, C.metalD, .04);
    for (const [i, d] of [[2, [-.6, 0, .8]], [3, [0, 0, 1]], [4, [.7, 0, .6]]]) shard(g, p[i], d, .07, .014, C.glass, false);
    seg(g, [.18, 0, z + .15], [.18, 0, z + .08], .003, .003, C.metal, 3); glowBall(g, .028, acc, .18, 0, z + .06); px(band(g, .028, z + .02, .03, C.metal), 'band');
  },
  // a marble column's capital crowned with five silver prongs, the light held in the crown
  crown5: (g, s, C, z, acc) => {
    px(rod(g, .032, .06, z, z + .04, C.wood, 8), 'rod'); px(tcyl(g, .07, .07, .016, C.metal, 0, 0, z + .048, 8), 'band').rotation.x = HP;
    for (let i = 0; i < 5; i++) { const a = -.9 + i * .45, L = i === 2 ? .2 : .15; seg(g, [sin(a) * .03, 0, z + .05], [sin(a) * .12, 0, z + .05 + cos(a) * L], .01, .004, C.metalL, 4); }
    glowBall(g, .034, acc, 0, 0, z + .13);
  },
  // a laurel crest floating over a gold cup: a wreath of gold leaves, a sapphire triangle at its heart
  laurel: (g, s, C, z, acc) => {
    px(rod(g, .025, .05, z, z + .05, C.metal, 7), 'band');
    wreath(g, z + .19, .1, 5, { leaf: C.metal, leafL: C.metalL });
    pl(g, [[0, z + .24], [.04, z + .16], [-.04, z + .16]], .012, C.glass, C.metalL, .006); glowBall(g, .02, acc, 0, .01, z + .19);
    for (let i = 0; i < 3; i++) glowBall(g, .007, acc, 0, 0, z + .07 + i * .02);
  },
  // an hourglass of olivewood and brass: two plates, three posts, two cones of glass, cyan sand falling; a laurel thorn on one side
  hourglass: (g, s, C, z, acc) => {
    for (const zz of [.01, .25]) { const d = px(tcyl(g, .075, .075, .02, C.metal, 0, 0, z + zz, 8), 'band'); d.rotation.x = HP; }
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 + .5; seg(g, [cos(a) * .065, sin(a) * .065, z + .01], [cos(a) * .065, sin(a) * .065, z + .25], .007, .007, C.wood, 4); }
    for (const k of [-1, 1]) { const c = px(cone(g, .055, .11, C.glass, 0, 0, z + .13 + k * .055, 6), 'crystal'); c.rotation.x = k > 0 ? -HP : HP; }
    glowBall(g, .03, acc, 0, 0, z + .05); seg(g, [0, 0, z + .13], [0, 0, z + .06], .004, .004, acc, 3, GLOW);
    leaf(g, .07, z + .18, -.9, .09, { leaf: '#6a8a3a', leafL: '#9aba5a' }); px(ball(g, .02, C.metalL, 0, 0, z + .275, 0), 'band');
  },
  // three granite prongs twisting up round a pilgrim's lantern of green light
  prong3: (g, s, C, z, acc) => {
    for (let k = 0; k < 3; k++) { const p = []; for (let i = 0; i <= 4; i++) { const a = k / 3 * PI * 2 + i * .55, r = .025 + i * .018 + (i === 4 ? .02 : 0); p.push([cos(a) * r, sin(a) * r * .5, z + i * .065]); } chain(g, p, .016, .006, C.metal, 5); }
    glowBall(g, .045, acc, 0, 0, z + .16); glowBall(g, .022, '#ffffff', -.012, -.02, z + .17);
  },
  // a caduceus: two pearl serpents up the staff to a sunray flower, a red heart in its disc
  sunflower: (g, s, C, z, acc) => {
    for (const k of [-1, 1]) { const p = []; for (let i = 0; i <= 8; i++) { const a = k * (i / 8 * PI * 3); p.push([sin(a) * .03, cos(a) * .03 * k, z - .4 + i * .05]); } chain(g, p, .011, .013, C.metalD, 4); px(ball(g, .02, C.metalD, k * .045, 0, z + .03, 0), 'scale'); }
    fan(g, z + .02, 9, .1, .022, PI * 1.75, C.metal, C.metalD, 0); fan(g, z + .06, 7, .08, .018, PI * 1.4, C.metalL, C.metal, .012);
    const d = px(tcyl(g, .045, .045, .02, C.metalD, 0, .01, z + .11, 10), 'band'); void d; glowBall(g, .032, acc, 0, .02, z + .11);
  },
  // Delphi's two rings: a great iridium ring and a smaller one crossed through it, the violet light at their heart
  rings2: (g, s, C, z, acc) => {
    px(rod(g, .028, .04, z, z + .04, C.metal, 7), 'band');
    ring(g, .13, .012, C.metal, 0, 0, z + .17, HP, 0, 0, { n: 18 }); ring(g, .1, .01, C.metalL, 0, 0, z + .17, HP, 0, .9, { n: 16 });
    glowBall(g, .04, acc, 0, 0, z + .17); for (let i = 0; i < 3; i++) { const a = i * 2.1 + .4; glowBall(g, .012, '#ffffff', cos(a) * .13, 0, z + .17 + sin(a) * .13); }
  },
  // Athena's lantern between two swan wings, a broken gold mask under the light
  swan: (g, s, C, z, acc) => {
    for (const k of [-1, 1]) wing(g, k * .02, z - .02, k, .2, C.glass, C.metalD, 0);
    for (let i = 0; i < 4; i++) { const a = i * HP + PI / 4; seg(g, [cos(a) * .035, sin(a) * .035, z + .05], [cos(a) * .035, sin(a) * .035, z + .16], .005, .005, C.metal, 4); }
    for (const zz of [.05, .16]) px(band(g, .045, z + zz, .014, C.metal), 'band');
    glowBall(g, .032, acc, 0, 0, z + .105); const c = cone(g, .03, .05, C.metal, 0, 0, z + .19, 6); c.rotation.x = HP;
    pl(g, [[-.035, z + .01], [.03, z + .015], [.035, z + .045], [.005, z + .05], [-.03, z + .04]], .012, C.metalL, C.metal, .005);
  },
  // the immortal laurel: a great crook of diamond steel closing on itself, mirror facets on it, laurel at the collar, small wings
  crookMirror: (g, s, C, z, acc) => {
    const p = [[0, 0, z - .02], [0, 0, z + .24], [.05, 0, z + .37], [.15, 0, z + .41], [.24, 0, z + .34], [.22, 0, z + .22], [.13, 0, z + .2], [.11, 0, z + .28]];
    strip(g, [[0, z - .04], [0, z + .12], [.005, z + .25], [.05, z + .37], [.15, z + .41], [.24, z + .34], [.22, z + .22], [.13, z + .2], [.11, z + .28]], .02, .012, C.metal, C.metalD, .036);
    for (const i of [2, 3, 4]) pl(g, [[p[i][0], p[i][2] + .03], [p[i][0] + .02, p[i][2]], [p[i][0], p[i][2] - .03], [p[i][0] - .02, p[i][2]]], .014, C.metalL, C.metalD, .005);
    glowBall(g, .03, acc, .17, 0, z + .3);
    for (const k of [-1, 1]) { leaf(g, k * .02, z - .02, k * .7, .07, { leaf: '#6a9a44', leafL: '#a8d070' }); wing(g, k * .025, z + .02, k, .11, C.metalL, C.metalD, 0); }
  },
  // the eternal ambrosia: a great coral of void amberwood, gold veins up its branches, teal drops at the tips
  coralGreat: (g, s, C, z, acc) => {
    const B = [[[0, 0], [0, .16], [.02, .3]], [[0, .05], [-.08, .14], [-.12, .24]], [[0, .08], [.09, .16], [.14, .22]], [[-.08, .14], [-.04, .22]], [[.09, .16], [.07, .27]], [[-.12, .24], [-.17, .27]], [[.02, .3], [-.02, .36]]];
    for (const b of B) strip(g, b.map(([x, zz]) => [x, z + zz]), b === B[0] ? .02 : .013, .007, C.wood, C.metalD, .03);
    for (const b of B.slice(0, 3)) seg(g, [b[0][0], .012, z + b[0][1]], [b[b.length - 1][0], .012, z + b[b.length - 1][1]], .003, .003, C.metal, 3, GLOW);
    for (const [x, zz] of [[-.17, .27], [.14, .22], [.07, .27], [-.02, .36], [-.04, .22]]) glowBall(g, .016, acc, x, 0, z + zz + .01);
  },
  // the last hymn: a great laurel crest floating in a halo of rays, a prismatic star at its heart, wings at the collar
  laurelDivine: (g, s, C, z, acc) => {
    px(rod(g, .03, .055, z, z + .05, C.metal, 7), 'band');
    for (const k of [-1, 1]) wing(g, k * .03, z - .03, k, .17, C.metalL, C.metalD, 0);
    wreath(g, z + .25, .13, 6, { leaf: C.metal, leafL: C.metalL }, .06);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, L = i % 2 ? .19 : .23; seg(g, [cos(a) * .15, 0, z + .25 + sin(a) * .15], [cos(a) * L, 0, z + .25 + sin(a) * L], .005, .002, acc, 3, GLOW); }
    glowBall(g, .04, acc, 0, 0, z + .25); for (let i = 0; i < 4; i++) { const a = i * HP; shard(g, [0, 0, z + .25], [cos(a), 0, sin(a)], .08, .012, '#ffffff', true); }
  },
};

// ------------------------------------------------------------------ the staff
// SPEC: kind 'staff'; L the staff's top (m above the grip); r the haft's radius; shaft 'rod' | 'gnarled' | 'fluted' | 'helix' | 'twist';
// blade: the head (HEADS key, the silhouette key's blade); guard: 'band' | 'cup' | 'none' (the collar); pommel 'cap' | 'spike' | 'ball'
// | 'claw'; f the family (FAM_SUP level, or a palette of its own); acc the accent
const BUTTS = {
  cap: (g, s, C) => px(rod(g, s.r * 1.1, s.r * .5, -.5, -.58, C.metal, 6), 'band'),
  spike: (g, s, C) => { const c = px(cone(g, s.r * 1.1, .12, C.metal, 0, 0, -.56, 5), 'band'); c.rotation.x = -HP; },
  ball: (g, s, C) => px(ball(g, s.r * 1.4, C.metal, 0, 0, -.52, 0), 'band'),
  claw: (g, s, C) => { for (const k of [-1, 1]) chain(g, [[0, 0, -.48], [k * .03, 0, -.54], [k * .02, 0, -.6]], s.r * .8, .005, C.metal, 4); },
};
export function staff(g, s) {
  const F = typeof s.f === 'object' ? s.f : FAM_SUP[s.f], C = { ...F, ...(s.over || {}) }, acc = s.acc || ACC.gold, T = s.L, r = s.r ?? .026;
  grip(g, -.12, .14, r + .004, C.metalD, C.metal, 0); g.userData.hilt = [-.12, .14];
  const sh = s.shaft || 'rod';
  if (sh === 'rod') px(rod(g, r, r * .85, -.5, T, C.wood, 7), 'rod');
  else if (sh === 'gnarled') { chain(g, [[0, 0, -.5], [.012, 0, .3], [-.015, 0, .85], [0, 0, T]], r, r * .8, C.wood, 6); }
  else if (sh === 'fluted') { px(rod(g, r * 1.05, r * .95, -.5, T, C.wood, 8), 'rod'); for (let i = 0; i < 4; i++) px(band(g, r * 1.15, .3 + i * (T - .35) / 4, .016, C.metalD), 'band'); }
  else if (sh === 'helix' || sh === 'twist') {
    px(rod(g, r * .9, r * .8, -.5, T, C.wood, 7), 'rod');
    const n = sh === 'helix' ? 1 : 2; for (let k = 0; k < n; k++) { const p = []; for (let i = 0; i <= 12; i++) { const a = i * .9 + k * PI; p.push([cos(a) * r * 1.2, sin(a) * r * 1.2, .2 + i * (T - .25) / 12]); } for (let i = 0; i < 12; i++) seg(g, p[i], p[i + 1], .007, .007, sh === 'helix' ? C.metal : C.metalL, 4); }
  }
  if (s.bands) for (const zz of s.bands) px(band(g, r * 1.2, zz, .018, C.metal), 'band');
  (BUTTS[s.pommel] || BUTTS.cap)(g, s, C);
  const zc = T; if (s.guard === 'cup') { const c = px(tcyl(g, r * 2, r * .9, .05, C.metal, 0, 0, zc, 7), 'band'); c.rotation.x = HP; } else if (s.guard !== 'none') px(band(g, r * 1.3, zc - .01, .03, C.metal), 'band');
  const H = pivot(g, 0, 0, zc + .02); H.scale.setScalar(s.hs ?? 1.9); HEADS[s.blade](H, s, C, 0, acc); // (the head drawn large: it is what reads at the camera and in the icon)
  if (grade() >= 1) gem(g, 0, r + .004, zc - .08, .013, acc, null);
  if (grade() >= 2) motes(g, 6, .3, zc, zc + .6, acc);
  return zc;
}

export const SPECS = {
  // SHARED (both paths) ----
  // forked coral crown staff; red-sand bronze; twin tapering horn quillons; violet
  'WPN-0155': { kind: 'staff', shaft: 'rod', blade: 'coral', guard: 'band', pommel: 'cap', L: .95, hs: 1.7, r: .024, f: { metal: '#c0603a', metalL: '#ffb070', metalD: '#8a3a20', wood: '#7a5230', glass: '#ffb070' }, acc: ACC.violet },
  // SUPPORT PATH (each with the book of its level, models/z4.js) ----
  // tall olivewood shepherd staff; frost quartz alloy; forked crystalline teeth; prismatic
  'WPN-0179': { kind: 'staff', shaft: 'gnarled', blade: 'crook', guard: 'none', pommel: 'cap', L: 1.15, r: .025, f: 40, acc: ACC.prismatic },
  // forked coral crown staff; marble-inlaid silver; Olympian column flute accents; amber
  'WPN-0180': { kind: 'staff', shaft: 'fluted', blade: 'crown5', guard: 'none', pommel: 'ball', L: 1.1, r: .028, f: 50, acc: ACC.amber },
  // floating laurel-crest staff; sapphire-fused alloy; floating triangular inset; blue
  'WPN-0181': { kind: 'staff', shaft: 'rod', blade: 'laurel', guard: 'band', pommel: 'spike', L: 1.15, r: .024, f: 60, bands: [.4, .75], acc: ACC.blue },
  // hourglass topped staff; olivewood and celestial brass; an asymmetrical laurel thorn; cyan
  'WPN-0182': { kind: 'staff', shaft: 'rod', blade: 'hourglass', guard: 'cup', pommel: 'cap', L: 1.1, r: .026, f: 80, over: { wood: '#7a6a3a' }, bands: [.5], acc: ACC.cyan },
  // twisted triple-prong staff; orchid-black crystal; three negative-space blade voids; green
  'WPN-0183': { kind: 'staff', shaft: 'twist', blade: 'prong3', guard: 'band', pommel: 'spike', L: 1.15, r: .025, f: 100, acc: ACC.green },
  // sunray floral head staff; tidepearl mother-of-pearl; shell spiral and pearl pins; red
  'WPN-0184': { kind: 'staff', shaft: 'rod', blade: 'sunflower', guard: 'band', pommel: 'ball', L: 1.15, r: .024, f: 120, acc: ACC.red },
  // double-ring oracle staff; starshard iridium; three concentric orbital rings; violet
  'WPN-0185': { kind: 'staff', shaft: 'rod', blade: 'rings2', guard: 'none', pommel: 'spike', L: 1.13, r: .025, f: 140, bands: [.45, .8, 1.1], acc: ACC.violet },
  // swan wing staff; underworld glass; a broken death-mask crest; gold
  'WPN-0186': { kind: 'staff', shaft: 'helix', blade: 'swan', guard: 'cup', pommel: 'claw', L: 1.15, r: .025, f: 160, acc: ACC.gold },
  // tall olivewood shepherd staff; diamond-edged celestial steel; split mirror facets; black-gold
  'WPN-0187': { kind: 'staff', shaft: 'fluted', blade: 'crookMirror', guard: 'band', pommel: 'spike', L: 1.25, r: .026, f: 200, acc: ACC['black-gold'] },
  // forked coral crown staff; void amberwood; suspended gold veins; teal
  'WPN-0188': { kind: 'staff', shaft: 'gnarled', blade: 'coralGreat', guard: 'none', pommel: 'claw', L: 1.15, r: .027, f: 220, acc: ACC.teal },
  // floating laurel-crest staff; chaos-veined adamas; a serpentine helix spine; prismatic
  'WPN-0189': { kind: 'staff', shaft: 'helix', blade: 'laurelDivine', guard: 'band', pommel: 'spike', L: 1.25, r: .026, f: 260, acc: ACC.prismatic },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => staff(g, s)]));
