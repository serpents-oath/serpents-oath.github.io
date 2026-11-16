// WEAPONS 200, batch z2 (registry.js batches(): the wizard's energy orbs, the damage path's off hand, levels 40-260). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"). Each item: its he / es name, its SPEC (plain data read from
// the package's look; every item is an orb, whatever its words name) and the orb builder below (the kit has only the placeholder).
// THE PAIRS: each orb is built from the FAMILY of its level (models/z1.js FAM_DMG), the same metals, glass and motif as the wand of
// that level, so wand + orb read as one set; each keeps its own accent and outline.
// Built like kit.js orbOff: in the left hand's space (online.js mounts it as today's focus), makeShield's pivots undone, the whole orb
// under ONE node named 'w200orb' that play.js circles round her hand (moved in place; nothing else here moves). The orb's broad
// features lie in the hand space's y-z plane (the plane the item icon sees face on).
import { KIT } from '../../weapons.js';
import { glowBall, motes } from '../../gearkit.js';
import { ACC, grade, GLOW } from '../kit.js';
import { FAM_DMG, ring, pl, fan, wing, shard } from './z1.js';

const { THREE, pivot, ball, cone, seg, chain, noOL, px, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;

export const BATCH = 'z2';
export const NAMES = {
  'WPN-0168': { he: 'גרעין הגחלת', es: 'Núcleo de Brasa' },
  'WPN-0169': { he: 'הפנינה הטבועה', es: 'Perla Hundida' },
  'WPN-0170': { he: 'לב הכבשן', es: 'Corazón de la Fragua' },
  'WPN-0171': { he: 'עין הסערה', es: 'Ojo de la Tormenta' },
  'WPN-0172': { he: 'ליבת הקשת', es: 'Núcleo Prismático' },
  'WPN-0173': { he: 'כור כוכב הרעם', es: 'Reactor Estrella del Trueno' },
  'WPN-0174': { he: 'גלימת האין-כוכבים', es: 'Manto sin Estrellas' },
  'WPN-0175': { he: 'מנוע האתר', es: 'Motor del Éter' },
  'WPN-0176': { he: 'כדור מאה השמשות', es: 'Orbe de las Cien Soles' },
  'WPN-0177': { he: 'בריאת השמיים', es: 'Génesis Celestial' },
  'WPN-0178': { he: 'כדור השמש שלא נולדה', es: 'Orbe del Sol no Nacido' },
};

// makeShield's S and F undone (kit.js orbOff does the same): a pivot whose space is the model root's, i.e. the hand's
function unshield(F) {
  const root = F.parent?.parent; root?.updateMatrixWorld(true);
  const p = new THREE.Group(); F.add(p);
  if (root) { const inv = new THREE.Matrix4().copy(F.matrixWorld).invert().multiply(root.matrixWorld); p.applyMatrix4(inv); }
  return p;
}
// the face plane: a pivot whose x-z plane (where the kit's plates and fans lie) is the orb's y-z plane, its x across (the hand's z)
// and its z up (the hand's y); its y (a plate's depth) the hand's x
const FACE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
const face = (c) => { const q = pivot(c, 0, 0, 0); q.quaternion.copy(FACE); return q; };
// a point of the face plane (u: across the icon, v: up it) at depth d
const P = (u, v, d = 0) => [d, v, u];

// the forms: (c, s, C, acc) build round the orb's centre (c's origin); s.w the orb's radius
const FORMS = {
  // a faceted pearl cradled by two ivory tusks, a scallop shell fanned under it
  cradle: (c, s, C, acc) => {
    px(ball(c, s.w * .75, C.glass, 0, 0, 0, 0), 'bone'); glowBall(c, s.w * .4, acc, -s.w * .55, 0, 0);
    for (const k of [-1, 1]) chain(c, [P(k * s.w * .2, -s.w * 1.2), P(k * s.w * 1.0, -s.w * .9), P(k * s.w * 1.25, -s.w * .1), P(k * s.w * 1.05, s.w * .7)], .013, .003, C.bone, 5);
    fan(face(c), -s.w * 1.5, 7, s.w * 2.9, .02, 2.0, C.metal, C.metalD, .035);
  },
  // a basalt heart in three tilted sheets of plasma, three jagged shards breaking out of it
  gyre: (c, s, C, acc) => {
    px(ball(c, s.w * .75, C.metal, 0, 0, 0, 0), 'stone'); glowBall(c, s.w * .35, acc, -s.w * .55, s.w * .1, s.w * .1);
    ring(c, s.w * 1.25, .006, acc, 0, 0, 0, .25, HP, 0, { n: 14, glow: true }); ring(c, s.w * 1.02, .006, '#3ae0c0', 0, 0, 0, .25, HP + .7, .5, { n: 12, glow: true }); ring(c, s.w * .9, .005, C.metalL, 0, 0, 0, .25, HP - .7, -.5, { n: 10, glow: true });
    for (const [u, v, l] of [[.8, .5, .075], [-.9, .25, .06], [.1, -1, .065], [-.3, .95, .05]]) shard(c, P(u * s.w * .5, v * s.w * .5), P(u, v, -.2), l, .016, C.glass, false);
  },
  // a hollow armillary sphere of verdigris, an amber furnace inside, a vine wound over it with quartz buds
  hollow: (c, s, C, acc) => {
    glowBall(c, s.w * .55, acc, 0, 0, 0); glowBall(c, s.w * .3, '#fff4d0', -s.w * .3, 0, 0);
    ring(c, s.w, .008, C.metal, 0, 0, 0, 0, HP, 0, { n: 14 }); ring(c, s.w, .007, C.metalL, 0, 0, 0, HP, 0, 0, { n: 14 });
    const pts = []; for (let i = 0; i <= 6; i++) { const a = -.6 + i * .5; pts.push(P(cos(a) * s.w * 1.08, sin(a) * s.w * 1.08 + (i % 2 ? .006 : -.006), -.01)); } for (let i = 0; i < 6; i++) seg(c, pts[i], pts[i + 1], .005, .005, C.wood, 4);
    for (const i of [1, 3, 5]) shard(c, pts[i], P(pts[i][2], pts[i][1], 0), .04, .01, C.glass, false);
  },
  // a sapphire storm eye with four crystal wings (a butterfly), a silver triangle floating before it
  butterfly: (c, s, C, acc) => {
    glowBall(c, s.w * .7, acc, 0, 0, 0); glowBall(c, s.w * .35, '#ffffff', -s.w * .5, 0, 0);
    const q = face(c);
    for (const [k, up, L] of [[-1, 1, 1.9], [1, 1, 1.9], [-1, -1, 1.3], [1, -1, 1.3]]) { const w = [[0, 0], [k * s.w * L * .45, up * s.w * L * .25], [k * s.w * L, up * s.w * L * .8], [k * s.w * L * .55, up * s.w * L * 1.05], [k * s.w * .15, up * s.w * .45]]; pl(q, up * k > 0 ? w : w.reverse(), .01, C.glass, C.metalL, .007); }
    pl(q, [[0, -s.w * .5], [s.w * .4, s.w * .2], [-s.w * .4, s.w * .2]].map(([x, z]) => [x, z - s.w * .05]), .008, C.metalL, null).position.y = -s.w * .8;
  },
  // an inverted astral tetrahedron of storm-nickel, the cyan core set in its wide top, zigzag ridges down its faces
  tetra: (c, s, C, acc) => {
    const t = px(cone(c, s.w * 1.25, s.w * 2, C.metal, 0, -s.w * .35, 0, 3), 'band'); t.rotation.set(PI, .3, 0);
    glowBall(c, s.w * .55, acc, 0, s.w * .7, 0); glowBall(c, s.w * .25, '#ffffff', -s.w * .3, s.w * .75, 0);
    for (const k of [-1, 1]) { const z = []; for (let i = 0; i <= 4; i++) z.push(P(k * s.w * (.85 - i * .2) + (i % 2 ? k * .012 : 0), s.w * (.55 - i * .45), -s.w * .55)); for (let i = 0; i < 4; i++) seg(c, z[i], z[i + 1], .004, .004, acc, 3, GLOW); }
    for (const k of [-1, 1]) { const p = cone(c, .008, s.w * .5, C.metalL, 0, s.w * .7, k * s.w * 1.15, 4); p.rotation.x = k * HP; }
  },
  // a nautilus of tidepearl curled round the green ion core, pearl pins along its rim
  nautilus: (c, s, C, acc) => {
    glowBall(c, s.w * .55, acc, 0, 0, 0); glowBall(c, s.w * .25, '#ffffff', -s.w * .35, 0, s.w * .05);
    const o = [], i2 = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI * 1.8, r = s.w * (1.45 - i * .06); o.push([cos(a) * r, sin(a) * r]); i2.push([cos(a) * (r - .016), sin(a) * (r - .016)]); }
    pl(face(c), [...o, [s.w * .2, -s.w * .1], ...i2.reverse()], .016, C.glass, C.metal, .006);
    for (const i of [2, 6, 10]) px(ball(c, .011, C.bone, 0, o[i][0], o[i][1], 0), 'shell');
    const tail = cone(c, .01, s.w * .9, C.metal, 0, -s.w * .2, s.w * 1.6, 4); tail.rotation.x = HP;
  },
  // the red heart torn open: shards of dark crystal flung round it, one eye glowing off its centre
  shards: (c, s, C, acc) => {
    glowBall(c, s.w * .45, acc, 0, 0, 0);
    for (const [a, L, d] of [[.3, 1.5, 1], [1.4, 1.1, .9], [2.3, 1.7, 1.1], [3.3, 1.0, .85], [4.2, 1.4, 1], [5.3, 1.2, .95]]) shard(c, P(cos(a) * s.w * .7 * d, sin(a) * s.w * .7 * d), P(cos(a), sin(a), .1), s.w * L * .7, s.w * .2, C.glass, false);
    const e = P(s.w * .55, s.w * .35, -s.w * .5); glowBall(c, s.w * .22, '#ff3a3a', ...e); ring(c, s.w * .3, .006, C.metalL, ...e, 0, HP, 0, { n: 10 });
  },
  // a black sun in a violet corona: a dark sphere, its burning rim, short rays and two mirror facets
  blacksun: (c, s, C, acc) => {
    px(ball(c, s.w * .8, '#1a1226', 0, 0, 0, 0), 'stone'); ring(c, s.w * .88, .01, acc, 0, 0, 0, 0, HP, 0, { n: 16, glow: true }); ring(c, s.w * 1.05, .004, '#ffffff', 0, 0, 0, 0, HP, 0, { n: 16, glow: true });
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2, L = i % 2 ? 1.45 : 1.75; seg(c, P(cos(a) * s.w * 1.1, sin(a) * s.w * 1.1), P(cos(a) * s.w * L, sin(a) * s.w * L), .006, .002, acc, 3, GLOW); }
    for (const k of [-1, 1]) { const q = face(c); q.position.set(-s.w * .2, k * s.w * .4, s.w * .95 * k); pl(q, [[0, 0], [s.w * .25, s.w * .2], [0, s.w * .5], [-s.w * .2, s.w * .2]], .008, C.metalL, C.metal, .004).rotation.y = k * .6; }
  },
  // a faceted pearl of starlight in a cage of four nightfall ribs, a crown above, a pendant point below, pinhole stars
  starcage: (c, s, C, acc) => {
    px(ball(c, s.w * .8, C.metal, 0, 0, 0, 0), 'gem'); glowBall(c, s.w * .45, acc, -s.w * .5, 0, 0);
    for (let i = 0; i < 4; i++) { const a = i * HP + PI / 4, pts = []; for (let j = 0; j <= 4; j++) { const b = -HP + j / 4 * PI; pts.push([sin(a) * cos(b) * s.w * 1.05, sin(b) * s.w * 1.35, cos(a) * cos(b) * s.w * 1.05]); } for (let j = 0; j < 4; j++) seg(c, pts[j], pts[j + 1], .006, .006, C.metalL, 4); }
    for (let i = 0; i < 3; i++) { const k = cone(c, .01, s.w * (i === 1 ? .7 : .45), C.metalL, 0, s.w * 1.45, (i - 1) * s.w * .35, 4); k.rotation.x = (i - 1) * .4; }
    const p = cone(c, s.w * .2, s.w * .7, C.metalL, 0, -s.w * 1.6, 0, 4); p.rotation.x = PI;
    for (let i = 0; i < 6; i++) { const a = i * 2.4; glowBall(c, .006, '#fff6d0', -s.w * .82, sin(a) * s.w * .5, cos(a) * s.w * .5); }
  },
  // a gyroscope of gold: two great rings round a core of underworld glass, god-runes lit on the rings, a broken crown on top
  gyroscope: (c, s, C, acc) => {
    px(ball(c, s.w * .6, C.glass, 0, 0, 0, 0), 'gem'); glowBall(c, s.w * .35, acc, -s.w * .45, 0, 0);
    ring(c, s.w * 1.3, .011, C.metal, 0, 0, 0, 0, HP, 0, { n: 16 }); ring(c, s.w * 1.0, .009, C.metalL, 0, 0, 0, .5, HP, .9, { n: 14 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + .3; glowBall(c, .008, acc, -.01, sin(a) * s.w * 1.3, cos(a) * s.w * 1.3); }
    for (let i = 0; i < 4; i++) { const k = cone(c, .011, s.w * (.5 + (i % 2) * .25), C.metal, 0, s.w * 1.45, (i - 1.5) * s.w * .3, 4); k.rotation.x = (i - 1.5) * .25; }
    const sw = [[0, 0], [s.w * .6, s.w * .2], [s.w * 1.1, s.w * .05], [s.w * .7, -s.w * .25]]; for (const k of [-1, 1]) { const q = face(c); q.position.z = k * s.w * 1.3; pl(q, k > 0 ? sw : sw.map(([x, z]) => [-x, z]).reverse(), .01, C.metalL, C.metal, .005).position.x = 0; }
  },
  // the unborn sun: a hollow knot of patina copper round a teal sun, long rays, two white-gold wings spread
  winged: (c, s, C, acc) => {
    glowBall(c, s.w * .6, acc, 0, 0, 0); glowBall(c, s.w * .32, '#ffffff', -s.w * .4, 0, 0);
    ring(c, s.w * .95, .008, C.bone, 0, 0, 0, 0, HP, 0, { n: 14 }); ring(c, s.w * .95, .008, C.bone, 0, 0, 0, HP, .5, 0, { n: 14 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8, L = i % 2 ? 1.5 : 2.0; seg(c, P(cos(a) * s.w, sin(a) * s.w), P(cos(a) * s.w * L, sin(a) * s.w * L), .007, .002, acc, 3, GLOW); }
    for (const k of [-1, 1]) wing(face(c), k * s.w * .7, -s.w * .5, k, s.w * 2.8, C.metalL, C.metal, .01); ring(c, s.w * 1.35, .005, C.metal, 0, 0, 0, 0, HP, 0, { n: 16 });
  },
};

// SPEC: kind 'orb'; blade the form (FORMS key: the silhouette key's blade); w the orb's radius; f the family (FAM_DMG level); acc
export function orb(F, s) {
  const g = unshield(F), c = pivot(g, 0, -.02, .12); c.name = 'w200orb';
  const C = { ...FAM_DMG[s.f], ...(s.over || {}) }, acc = s.acc || ACC.gold;
  FORMS[s.blade](c, s, C, acc);
  if (grade() >= 1) { const r = ring(c, s.w * 1.6, .004, acc, 0, 0, 0, -.5, .8, 0, { n: 14, glow: true }); void r; } // (Epic: an orbit of its accent)
  if (grade() >= 2) motes(c, 4, s.w * 1.7, -s.w, s.w, acc);
  return g;
}

export const SPECS = {
  // faceted suspended pearl; ivory-wrapped meteoric iron; carved tusk at the pommel; teal
  'WPN-0168': { kind: 'orb', blade: 'cradle', w: .05, f: 40, acc: ACC.teal },
  // three-layer plasma gyre; obsidian-veined iron; jagged basalt fractures; prismatic
  'WPN-0169': { kind: 'orb', blade: 'gyre', w: .055, f: 50, acc: ACC.prismatic },
  // hollow celestial sphere; rootbound verdigris; twisted vine-wire binding; amber
  'WPN-0170': { kind: 'orb', blade: 'hollow', w: .06, f: 60, acc: ACC.amber },
  // crystal butterfly energy orb; sapphire-fused alloy; floating triangular inset; blue (the lattice family's silver frames)
  'WPN-0171': { kind: 'orb', blade: 'butterfly', w: .045, f: 80, acc: ACC.blue },
  // inverted astral tetrahedron; storm-nickel; zigzag bifurcated ridges; cyan
  'WPN-0172': { kind: 'orb', blade: 'tetra', w: .055, f: 100, acc: ACC.cyan },
  // spiraling ionic vortex; tidepearl mother-of-pearl; shell spiral and pearl pins; green
  'WPN-0173': { kind: 'orb', blade: 'nautilus', w: .05, f: 120, acc: ACC.green },
  // separated orbital shards; nemesis red crystal; one asymmetric glowing eye; red
  'WPN-0174': { kind: 'orb', blade: 'shards', w: .055, f: 140, over: { glass: '#3a1020' }, acc: ACC.red },
  // black-sun halo; diamond-edged celestial steel; split mirror facets; violet
  'WPN-0175': { kind: 'orb', blade: 'blacksun', w: .055, f: 160, acc: ACC.violet },
  // faceted suspended pearl; nightfall starlight metal; a star map of tiny pinholes; gold
  'WPN-0176': { kind: 'orb', blade: 'starcage', w: .05, f: 200, acc: ACC.gold },
  // three-layer plasma gyre; Aetherion star-forged glass; concentric god-runes; black-gold (the crowned family's gold)
  'WPN-0177': { kind: 'orb', blade: 'gyroscope', w: .05, f: 220, acc: ACC['black-gold'] },
  // hollow celestial sphere; blue-patina copper; woven copper knotwork; teal (the dawn family's wings)
  'WPN-0178': { kind: 'orb', blade: 'winged', w: .05, f: 260, acc: ACC.teal },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (F) => orb(F, s)]));
