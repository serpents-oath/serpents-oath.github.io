// WEAPONS 200, batch z1 (registry.js batches(): the wizard's wands, levels 10-260: the two shared beginner wands and the damage
// path's eleven). The recipe of docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"). Each item: its he / es name,
// its SPEC (plain data read from the package's look; the category wins: every item here is a wand, whatever its words name) and
// the wand builder below (the kit has none). The package's words are kept beside each spec.
// THE PAIRS (the wizard's damage path is wand + orb): each damage level has a FAMILY (FAM_DMG: its metals, its glass and its motif)
// that the wand of that level and the orb of the same level (models/z2.js) are both built from, so a pair reads as one set; each
// item keeps its own accent (the package's accent_color) and its own outline.
// Weapon space (weapons.js): the grip at the origin, +z toward the tip, x across, y the thickness; the head opens in the x-z plane
// (the plane the icon and the follow camera see).
import { KIT } from '../../weapons.js';
import { gem, glowBall, motes } from '../../gearkit.js';
import { ACC, grade, GLOW } from '../kit.js';

const { THREE, pivot, box, tcyl, ball, cone, M, flat, rod, band, seg, chain, noOL, px, arc, grip, cached, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;

export const BATCH = 'z1';
// he: gender-neutral toward the player, a mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0154': { he: 'שרביט ניצוץ האפר', es: 'Varita Chispa de Ceniza' },
  'WPN-0156': { he: 'שרביט זרע הבדולח', es: 'Varita Semilla de Cristal' },
  'WPN-0157': { he: 'ניצוץ עלי הכותרת', es: 'Chispa de Pétalo' },
  'WPN-0158': { he: 'קנה הכפור', es: 'Junco de Escarcha' },
  'WPN-0159': { he: 'נצנוץ האש', es: 'Destello de Fuego' },
  'WPN-0160': { he: 'סריג הלבה', es: 'Celosía de Lava' },
  'WPN-0161': { he: 'הילת הענבר', es: 'Halo de Ámbar' },
  'WPN-0162': { he: 'נוצת הסערה', es: 'Pluma de Tormenta' },
  'WPN-0163': { he: 'מנסרת התהום', es: 'Prisma del Vacío' },
  'WPN-0164': { he: 'מחט הליקוי', es: 'Aguja del Eclipse' },
  'WPN-0165': { he: 'ניצוץ הבריאה', es: 'Chispa del Génesis' },
  'WPN-0166': { he: 'ריבון הכוכבים', es: 'Soberano Astral' },
  'WPN-0167': { he: 'שרביט השחר הראשון', es: 'Varita del Primer Alba' },
};

// ------------------------------------------------------------------ the damage path's families (shared with models/z2.js)
// metal / metalL / metalD: the fittings; glass: the family's crystal; motif: what the wand's head and the orb's setting share
export const FAM_DMG = {
  40: { name: 'reef', metal: '#d8c8e8', metalL: '#fff4ff', metalD: '#8a84a8', glass: '#f2eef8', bone: '#efe4cc', wood: '#4a3a5a', motif: 'scallop' }, // shell-laminated steel, ivory
  50: { name: 'basalt', metal: '#2c2a30', metalL: '#8a7aa0', metalD: '#141018', glass: '#3a3446', bone: '#e8b840', wood: '#1a1820', motif: 'shards' }, // obsidian-veined iron
  60: { name: 'verdant', metal: '#4a9a6a', metalL: '#bff0c8', metalD: '#2a6a44', glass: '#9ad8f0', bone: '#f0fbff', wood: '#5a8a2a', motif: 'vine' }, // frost quartz on verdigris vine
  80: { name: 'lattice', metal: '#d6dce6', metalL: '#ffffff', metalD: '#9aa6b8', glass: '#3a6ad8', bone: '#eeeae2', wood: '#3a4a6a', motif: 'cage' }, // marble-inlaid silver, sapphire
  100: { name: 'triad', metal: '#8a96a8', metalL: '#d0dae6', metalD: '#4a5464', glass: '#3a7ae0', bone: '#d0dae6', wood: '#2a3240', motif: 'triangle' }, // storm-nickel, sapphire
  120: { name: 'spiral', metal: '#d8a84a', metalL: '#ffe0a0', metalD: '#8a6a2a', glass: '#f4eef0', bone: '#f4eef0', wood: '#7a6a3a', motif: 'spiral' }, // celestial brass, tidepearl, olivewood
  140: { name: 'void', metal: '#2a1a36', metalL: '#7a5a9a', metalD: '#140a1c', glass: '#2a1a36', bone: '#c8b8e0', wood: '#1a1022', motif: 'ring' }, // orchid-black crystal
  160: { name: 'eclipse', metal: '#e8eef8', metalL: '#ffffff', metalD: '#8a90a8', glass: '#f0eaf2', bone: '#f0eaf2', wood: '#1a1226', motif: 'eclipse' }, // celestial steel, tidepearl, the black sun
  200: { name: 'starmetal', metal: '#2a3460', metalL: '#c8d0e8', metalD: '#141a34', glass: '#c8d0e8', bone: '#fff6d0', wood: '#1a2240', motif: 'orbits' }, // nightfall starlight metal, starshard iridium
  220: { name: 'crowned', metal: '#e8b840', metalL: '#ffe490', metalD: '#a8781e', glass: '#4a3060', bone: '#f0e8f8', wood: '#2a1a3a', motif: 'crown' }, // gold over underworld glass
  260: { name: 'dawn', metal: '#f4dc90', metalL: '#fff8e0', metalD: '#c09040', glass: '#fff4e8', bone: '#4a9a86', wood: '#3a2a14', motif: 'wings' }, // white gold, diamond celestial steel, patina
};

// ------------------------------------------------------------------ helpers (kit candidates: a low-poly ring, a fan, a wing)
// a ring of n segments (the kit's torusGeo has 14 x 5; a small ring needs fewer): lies in the x-y plane, axis z
const ringGeo = (r, t, n, a) => cached(`z1r${r},${t},${n},${a}`, () => new THREE.TorusGeometry(r, t, 3, n, a));
export function ring(p, r, t, color, x, y, z, rx = 0, ry = 0, rz = 0, o = {}) {
  const m = M(p, ringGeo(r, t, o.n || 12, o.a || PI * 2), color, x, y, z, o.glow ? GLOW : undefined);
  m.rotation.set(rx, ry, rz); if (o.glow) noOL(m); else m.castShadow = true; return px(m, 'band');
}
// a flat plate with a lighter rim (the kit's plate()), dressed as one flat look per colour (role 'crystal': no per-outline painting),
// so many small plates share their pixel maps (the texture budget of today's wands)
export function pl(p, pts, t, color, edge, d = .006) {
  if (edge) px(flat(p, pts, t, edge), 'crystal'); // (no emissive of its own: it draws with her rig's plain parts, one call)
  if (!edge) return px(flat(p, pts, t, color), 'crystal');
  const m = noOL(flat(p, KIT.inset(pts, d), t + .01, color)); m.castShadow = false; // (no hull of its own: the rim's hull casts for it, so it merges with the rest)
  return px(m, 'crystal');
}
// a crystal shard: a four-sided point from base along dir (glow: lit by its own light, the accent's prism) (the kit's crystal() carries an emissive of its own, which in her
// merged rig is one more draw call; this one is plain and draws with the rest)
const _d = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);
export function shard(p, base, dir, len, r, color, glow = false) {
  _d.set(...dir).normalize();
  const a = cone(p, r, len, color, base[0] + _d.x * len * .5, base[1] + _d.y * len * .5, base[2] + _d.z * len * .5, 4, glow ? GLOW : undefined); a.quaternion.setFromUnitVectors(_y, _d);
  return px(a, 'crystal');
}
// a fan of n petals (a scallop shell, a sunburst) in the x-z plane, from (0, z0), spread over `spread` radians, each len long
export function fan(p, z0, n, len, w, spread, color, edge, y = 0) {
  for (let i = 0; i < n; i++) {
    const a = -spread / 2 + spread * i / (n - 1), c = cos(a), s = sin(a), L = len * (1 - .18 * Math.abs(a) / (spread / 2 || 1));
    const pts = [[0, 0], [w, L * .55], [0, L], [-w, L * .55]].map(([x, z]) => [x * c + z * s, z0 + z * c - x * s]);
    const f = pl(p, pts, .012, color, edge, .006); f.position.y = y;
  }
}
// a feathered wing in the x-z plane from (x0, z0), sweeping out to side s (+1 / -1), span long
export function wing(p, x0, z0, s, span, color, edge, y = 0) {
  const h = [[0, 0], [span * .35, span * .1], [span * .8, span * .42], [span, span * .7], [span * .72, span * .5], [span * .78, span * .36], [span * .5, span * .26], [span * .55, span * .14], [span * .25, span * .1], [0, span * .12]];
  const f = pl(p, h.map(([x, z]) => [x0 + s * x, z0 + z]), .014, color, edge, .007); f.position.y = y; return f;
}
// the grade's finish on a wand (the kit's sword does the same): a gem at the collar (Epic), motes round the head (Legendary)
function finish(g, z, acc, metal, rad = .06, zh = .1) {
  if (grade() >= 1) gem(g, 0, .022, z, .011, acc, null);
  if (grade() >= 2) motes(g, 4, rad, z, z + zh, acc);
}

// ------------------------------------------------------------------ the wand
// SPEC: kind 'wand'; L the shaft's length above the grip; r its radius; shaft 'rod' | 'branch' | 'fluted' | 'segmented' | 'reed';
// blade: the head (HEADS key: the outline's heart, the silhouette key's blade); guard: the collar under the head; pommel: the butt;
// w: the head's half-width (m); f: the family (FAM_DMG level, or a palette of its own); acc: the accent
const BUTTS = {
  ball: (g, s, C) => px(ball(g, s.r * 1.25, C.metal, 0, 0, -.115, 0), 'band'),
  cap: (g, s, C) => { px(rod(g, s.r * 1.1, s.r * .4, -.1, -.15, C.metal, 6), 'band'); },
  spike: (g, s, C) => { const c = px(cone(g, s.r * 1.1, .07, C.metalL, 0, 0, -.135, 5), 'band'); c.rotation.x = -HP; },
  tusk: (g, s, C) => chain(g, [[0, 0, -.1], [.012, 0, -.14], [.035, 0, -.165]], s.r * 1.05, .004, C.bone, 5),
  disc: (g, s, C) => { const d = px(tcyl(g, s.r * 1.6, s.r * 1.6, .016, C.metal, 0, 0, -.11, 8), 'band'); d.rotation.x = HP; },
  pearl: (g, s, C) => { px(ball(g, s.r * 1.3, C.glass, 0, 0, -.12, 0), 'bone'); px(band(g, s.r * 1.1, -.1, .012, C.metal), 'band'); },
  knot: (g, s, C) => { ring(g, s.r * 1.1, s.r * .4, C.metalL, 0, 0, -.11, HP, 0, 0, { n: 8 }); ring(g, s.r * 1.1, s.r * .4, C.metalL, 0, 0, -.11, HP, HP, 0, { n: 8 }); },
  shard: (g, s, C, acc) => shard(g, [0, 0, -.1], [0, 0, -1], .07, s.r * 1.2, C.glass, false),
  sunpoint: (g, s, C, acc) => { const c = px(cone(g, s.r * 1.3, .08, C.metal, 0, 0, -.14, 6), 'band'); c.rotation.x = -HP; glowBall(g, .008, acc, 0, 0, -.185); },
};
const COLLARS = {
  band: (g, s, C, z) => px(band(g, s.r * 1.35, z, .02, C.metal), 'band'),
  double: (g, s, C, z) => { px(band(g, s.r * 1.4, z - .03, .016, C.metal), 'band'); px(band(g, s.r * 1.4, z, .016, C.metalL), 'band'); },
  capital: (g, s, C, z) => { px(rod(g, s.r * 1.5, s.r * 2.4, z + .008, z + .022, C.metal, 8), 'band'); },
  cup: (g, s, C, z) => { const c = px(tcyl(g, s.r * 2.2, s.r * .9, .04, C.metal, 0, 0, z, 7), 'band'); c.rotation.x = HP; },
  crown: (g, s, C, z) => { px(band(g, s.r * 1.6, z, .018, C.metal), 'band'); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; const c = cone(g, .007, .03, C.metalL, cos(a) * s.r * 1.6, sin(a) * s.r * 1.6, z + .02, 4); c.rotation.x = HP; } },
  wings: (g, s, C, z) => { px(band(g, s.r * 1.5, z, .02, C.metal), 'band'); for (const k of [-1, 1]) wing(g, k * s.r, z - .02, k, .12, C.metalL, C.metalD, 0); },
  none: () => {},
};

// the heads: (g, s, C, z, acc) build from z (the collar's top) up; s.w their half-width
const HEADS = {
  // a short six-sided prism of glass, its point up (the beginner's ember)
  prism: (g, s, C, z, acc) => { px(rod(g, s.r * 1.4, s.r * 1.6, z, z + .02, C.metal, 6), 'band'); shard(g, [0, 0, z + .01], [0, 0, 1], .1, s.w, acc, true); },
  // two prongs forking from the collar, a seed of light held between them
  fork2: (g, s, C, z, acc) => { for (const k of [-1, 1]) shard(g, [k * .006, 0, z], [k * .45, 0, 1], .11, .012, C.glass, false); glowBall(g, .018, acc, 0, 0, z + .065); px(ball(g, .011, C.metalL, 0, 0, z + .065, 0), 'band'); },
  // a scallop shell opened as a fan, a black-gold prism standing in it
  scallop: (g, s, C, z, acc) => { fan(g, z - .005, 7, s.w * 1.25, .012, 2.3, C.metal, C.metalL, 0); shard(g, [0, .008, z + .01], [0, 0, 1], .1, .014, acc, true); },
  // three jagged basalt shards splitting from the knot, the light caught between them
  shards: (g, s, C, z, acc) => { for (const [a, l] of [[-.55, .08], [.1, .11], [.6, .065]]) shard(g, [0, 0, z - .005], [sin(a), 0, cos(a)], l, .014, C.glass, false); glowBall(g, .016, acc, .005, 0, z + .04); for (const a of [-.9, .95]) seg(g, [0, 0, z - .03], [sin(a) * .05, 0, z - .03 + cos(a) * .03], .006, .003, acc, 4, GLOW); },
  // a comet: one long crystal point and its tail of three thinning prongs flaring back to one side
  comet: (g, s, C, z, acc) => { shard(g, [0, 0, z], [.12, 0, 1], .15, .017, C.glass, true); for (let i = 0; i < 3; i++) chain(g, [[0, 0, z + .01], [-.02 - i * .012, 0, z + .05 + i * .015], [-.04 - i * .025, 0, z + .07 + i * .035 - i * i * .012]], .009 - i * .002, .002, i ? acc : C.metalL, 4, i ? GLOW : undefined); },
  // a scepter's cage: four silver bars bowed round a standing amber shard, a finial on top
  cage: (g, s, C, z, acc) => { shard(g, [0, 0, z + .01], [0, 0, 1], .1, .018, acc, true); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * HP, x = cos(a), y = sin(a); const q = [[x * .01, y * .01, z], [x * s.w, y * s.w * .8, z + .045], [x * s.w * .8, y * s.w * .6, z + .09], [0, 0, z + .125]]; for (let j = 0; j < 3; j++) seg(g, q[j], q[j + 1], .005, .005, C.metalL, 4); } px(ball(g, .012, C.metal, 0, 0, z + .13, 0), 'band'); },
  // three prongs spreading like a hand, a triangle of sapphire floating in the middle
  trident: (g, s, C, z, acc) => { seg(g, [-s.w * .9, 0, z + .005], [s.w * .9, 0, z + .005], .008, .008, C.metal, 5); for (const k of [-1, 0, 1]) { const x = k * s.w * .85; seg(g, [x, 0, z], [x * 1.15, 0, z + (k ? .075 : .1)], .007, .004, C.metalL, 5); const c = cone(g, .008, .025, C.metalL, x * 1.17, 0, z + (k ? .088 : .113), 4); c.rotation.x = HP; } const t = pl(g, [[0, z + .085], [.024, z + .042], [-.024, z + .042]], .008, acc, null); noOL(t); glowBall(g, .012, acc, 0, .006, z + .056); },
  // a brass volute curled like a quill's head, an eye of light in its curl; a laurel thorn on one side only
  spiralEye: (g, s, C, z, acc) => { const o = [], q = []; for (let i = 0; i <= 10; i++) { const a = -HP - .15 + i / 10 * PI * 1.75, r = s.w * (1 - i / 18); o.push([cos(a) * r, z + s.w + sin(a) * r]); q.push([cos(a) * (r - .013), z + s.w + sin(a) * (r - .013)]); } pl(g, [[.009, z - .012], ...o, ...q.reverse(), [-.009, z - .012]], .014, C.metal, C.metalL, .005); glowBall(g, .016, acc, 0, 0, z + s.w); pl(g, [[.006, z - .02], [.045, z - .01], [.07, z + .02], [.03, z + .008]], .01, '#6a8a3a', '#9aba5a', .005); },
  // a ring standing at the end of the black crystal rod, a green prism floating inside it; three voids cut below (dark notches)
  ring: (g, s, C, z, acc) => { ring(g, s.w, .009, C.metalL, 0, 0, z + s.w + .004, HP, 0, 0, { n: 14 }); shard(g, [0, 0, z + s.w * .45], [0, 0, 1], s.w * 1.1, .011, acc, true); for (let i = 0; i < 3; i++) px(box(g, .03, .005, .012, '#0a0610', 0, 0, z - .04 - i * .045), 'plate'); },
  // a long needle through a black sun: a dark disc with a burning rim, the needle's point out above it
  eclipse: (g, s, C, z, acc) => { const c = cone(g, .008, .15, C.metalL, 0, 0, z + .075, 5); c.rotation.x = HP; const d = tcyl(g, s.w * .8, s.w * .8, .014, '#1a1226', 0, 0, z + .05, 10); void d; ring(g, s.w * .84, .009, acc, 0, 0, z + .05, HP, 0, 0, { n: 14, glow: true }); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + .26; seg(g, [cos(a) * s.w * .95, 0, z + .05 + sin(a) * s.w * .95], [cos(a) * s.w * 1.3, 0, z + .05 + sin(a) * s.w * 1.3], .005, .002, acc, 4, GLOW); } },
  // a violet prism inside three orbits, each tilted its own way (the three concentric orbital rings)
  orbit3: (g, s, C, z, acc) => { shard(g, [0, 0, z + .01], [0, 0, 1], .08, .016, acc, true); const c = z + .05; ring(g, s.w, .0045, C.metalL, 0, 0, c, HP, 0, 0, { n: 14 }); ring(g, s.w * .78, .004, C.metal, 0, 0, c, HP + .9, .5, 0, { n: 12 }); ring(g, s.w * .58, .004, acc, 0, 0, c, HP - .8, -.6, 0, { n: 10, glow: true }); },
  // a broken death mask of underworld glass on the knot, a gold crown over it, one eye lit
  mask: (g, s, C, z, acc) => { const m = [[0, z], [s.w * .75, z + .012], [s.w, z + .05], [s.w * .82, z + .1], [s.w * .2, z + .115], [s.w * .05, z + .085], [-s.w * .25, z + .11], [-s.w * .7, z + .095], [-s.w * .62, z + .06], [-s.w * .2, z + .03], [-s.w * .5, z + .01]]; pl(g, m, .016, C.glass, C.metalL, .006); glowBall(g, .01, acc, s.w * .45, .012, z + .07); px(box(g, .014, .02, .006, '#0a0610', -s.w * .35, .006, z + .07), 'plate'); for (let i = 0; i < 4; i++) { const x = s.w * (.7 - i * .35); const c = cone(g, .008, .035 + (i % 2) * .015, C.metal, x, 0, z + .13 + (i % 2) * .008, 4); c.rotation.x = HP; } },
  // the first dawn: two mirror-faceted prongs like a lyre round a black-gold sun, rays out above
  dawnFork: (g, s, C, z, acc) => { for (const k of [-1, 1]) { const h = [[k * .006, z], [k * s.w * .75, z + .05], [k * s.w, z + .12], [k * s.w * .7, z + .15], [k * s.w * .8, z + .1], [k * s.w * .35, z + .05], [k * .004, z + .03]]; pl(g, k > 0 ? h : h.reverse(), .014, C.metalL, C.metal, .006); } glowBall(g, .022, acc, 0, 0, z + .085); for (let i = 0; i < 5; i++) { const a = -.8 + i * .4; seg(g, [sin(a) * .028, 0, z + .085 + cos(a) * .028], [sin(a) * .06, 0, z + .085 + cos(a) * .06], .004, .002, acc, 4, GLOW); } },
};

export function wand(g, s) {
  const F = typeof s.f === 'object' ? s.f : FAM_DMG[s.f], C = { ...F, ...(s.over || {}) }, acc = s.acc || ACC.gold, L = s.L, r = s.r ?? .016;
  grip(g, -.09, .05, Math.min(r + .002, .017), s.grip || C.metalD, s.wrap || C.metal, 0); g.userData.hilt = [-.09, .05];
  const sh = s.shaft || 'rod';
  if (sh === 'rod') px(rod(g, r, r * .78, -.1, L, C.wood, 7), 'rod');
  else if (sh === 'reed') { px(rod(g, r, r * .7, -.1, L, C.wood, 6), 'rod'); for (const zz of [.17, .3]) px(band(g, r * 1.05, zz, .01, C.metalD), 'band'); }
  else if (sh === 'branch') { const k = s.knot ?? .55; chain(g, [[0, 0, -.1], [-.012, 0, L * k], [0, 0, L]], r, r * .75, C.wood, 6); px(ball(g, r * 1.6, C.wood, -.012, 0, L * k, 0), 'wood').scale.set(1.2, 1, 1.4); }
  else if (sh === 'fluted') { px(rod(g, r, r * .85, -.1, L, C.bone, 8), 'rod'); for (let i = 0; i < 3; i++) px(band(g, r * 1.12, .1 + i * (L - .12) / 3, .012, C.metalD), 'band'); } // (a column: ivory drum and its rings)
  else if (sh === 'segmented') { const n = s.segs || 5, z0 = .08; px(rod(g, r * .7, r * .55, -.1, L, C.metal, 6), 'rod'); for (let i = 0; i < n; i++) px(ball(g, r * 1.25, C.glass, 0, 0, z0 + (L - z0 - .03) * (i + .5) / n, 0), 'bone').scale.set(1, 1, 1.5); }
  if (s.vine) { const pts = []; for (let i = 0; i <= 9; i++) { const a = i * 1.3; pts.push([cos(a) * r * 1.3, sin(a) * r * 1.3, .08 + i * (L - .1) / 9]); } for (let i = 0; i < pts.length - 1; i++) seg(g, pts[i], pts[i + 1], .0045, .0045, s.vine, 4); }
  (BUTTS[s.pommel] || BUTTS.ball)(g, s, C, acc);
  const zc = L + .01; (COLLARS[s.guard] || COLLARS.band)(g, s, C, zc);
  const zh = zc + .012, H = pivot(g, 0, 0, zh); H.scale.setScalar(s.hs ?? 1.8); (HEADS[s.blade])(H, s, C, 0, acc); // (the head drawn large: it is what reads at the camera and in the icon)
  finish(g, zc - .03, acc, C.metal, s.w * 1.8 + .03, (s.hz ?? .12) * 1.8);
  return zh;
}

export const SPECS = {
  // SHARED (both paths) ----
  // short prismatic rod; blue-patina copper; woven copper knotwork; red
  'WPN-0154': { kind: 'wand', shaft: 'rod', blade: 'prism', guard: 'band', pommel: 'knot', L: .3, r: .014, w: .016, f: { metal: '#c87a4a', metalL: '#9fe0cc', metalD: '#3e8a78', glass: '#9fe0cc', bone: '#9fe0cc', wood: '#4a9a86' }, acc: ACC.red },
  // forked comet wand; frost quartz alloy; forked crystalline teeth; gold
  'WPN-0156': { kind: 'wand', shaft: 'reed', blade: 'fork2', guard: 'cup', pommel: 'shard', L: .36, r: .015, w: .04, f: { metal: '#6aa0c0', metalL: '#e8f8ff', metalD: '#2a3a4a', glass: '#c8eefc', bone: '#e8f8ff', wood: '#8a6a3a' }, acc: ACC.gold },
  // DAMAGE PATH (each with the orb of its level, models/z2.js) ----
  // short prismatic rod; shell-laminated steel; scalloped reef-cut edges; black-gold
  'WPN-0157': { kind: 'wand', shaft: 'rod', blade: 'scallop', guard: 'double', pommel: 'tusk', L: .28, r: .016, w: .06, f: 40, acc: ACC['black-gold'] },
  // single-knot branch wand; obsidian-veined iron; jagged basalt fractures; teal
  'WPN-0158': { kind: 'wand', shaft: 'branch', blade: 'shards', guard: 'band', pommel: 'spike', L: .4, r: .016, w: .05, f: 50, acc: ACC.teal },
  // forked comet wand; frost quartz alloy; forked crystalline teeth; prismatic (the verdant family's vine wound up the quartz rod)
  'WPN-0159': { kind: 'wand', shaft: 'rod', blade: 'comet', guard: 'cup', pommel: 'shard', L: .38, r: .015, w: .06, f: 60, over: { wood: '#9ad8f0' }, vine: '#4a9a6a', acc: ACC.prismatic },
  // caged shard scepter; marble-inlaid silver; Olympian column flute accents; amber
  'WPN-0160': { kind: 'wand', shaft: 'fluted', blade: 'cage', guard: 'capital', pommel: 'spike', L: .36, r: .018, w: .038, f: 80, acc: ACC.amber },
  // three-prong aether rod; sapphire-fused alloy; floating triangular inset; blue
  'WPN-0161': { kind: 'wand', shaft: 'rod', blade: 'trident', guard: 'double', pommel: 'spike', L: .4, r: .017, w: .045, f: 100, acc: ACC.blue },
  // spiral eye wand; olivewood and celestial brass; an asymmetrical laurel thorn; cyan
  'WPN-0162': { kind: 'wand', shaft: 'branch', knot: .4, blade: 'spiralEye', guard: 'band', pommel: 'ball', L: .38, r: .015, w: .05, f: 120, acc: ACC.cyan },
  // ring-ended catalyst; orchid-black crystal; three negative-space blade voids; green
  'WPN-0163': { kind: 'wand', shaft: 'rod', blade: 'ring', guard: 'cup', pommel: 'shard', L: .4, r: .018, w: .045, f: 140, over: { wood: '#4a2a5a' }, acc: ACC.green },
  // segmented gaunt wand; tidepearl mother-of-pearl; shell spiral and pearl pins; red (the eclipse family's black sun on its point)
  'WPN-0164': { kind: 'wand', shaft: 'segmented', segs: 6, blade: 'eclipse', guard: 'double', pommel: 'pearl', L: .46, r: .015, w: .05, f: 160, acc: ACC.red, hz: .16 },
  // short prismatic rod; starshard iridium; three concentric orbital rings; violet
  'WPN-0165': { kind: 'wand', shaft: 'rod', blade: 'orbit3', guard: 'crown', pommel: 'sunpoint', L: .3, r: .017, w: .065, f: 200, over: { wood: '#2a3460' }, acc: ACC.violet },
  // single-knot branch wand; underworld glass; a broken death-mask crest; gold
  'WPN-0166': { kind: 'wand', shaft: 'branch', knot: .65, blade: 'mask', guard: 'crown', pommel: 'ball', L: .42, r: .017, w: .055, f: 220, over: { wood: '#4a3060' }, acc: ACC.gold, hz: .16 },
  // forked comet wand; diamond-edged celestial steel; split mirror facets; black-gold
  'WPN-0167': { kind: 'wand', shaft: 'fluted', blade: 'dawnFork', guard: 'wings', pommel: 'sunpoint', L: .42, r: .018, w: .06, f: 260, over: { bone: '#fff4e8' }, acc: ACC['black-gold'], hz: .17 },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => wand(g, s)]));
