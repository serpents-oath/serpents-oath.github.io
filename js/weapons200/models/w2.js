// WEAPONS 200, batch w2 (registry.js batches(): the warrior's axes, one- and two-handed, levels 70-220). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"). kit.js has no axe, so this file holds the warrior's axe
// builder (waxe: a kit candidate), on today's axe's measures (weaponlooks.js buildAxe: the haft along +z from -.16, the head a plate
// on +x at zc = len * .82, scaled by s; axe1 len .8, axe2 len 1.3 and s 1.45, a second grip half way up). Heads by the package's
// silhouette (bearded, hooked crescent, three-pronged, crescent double-bit, hammer-axe, moon), each with its own proportions, back
// and haft, so no two read alike at 32 px. Levels 70-140 ornate, 150-220 mythic (lit edges, haloes, wings of facets).
// The spec carries kit.js silKey()'s fields: blade = 'ax_' + head, guard = the head's back, pommel = the haft, w = s.
import { KIT } from '../../weapons.js';
import { glowBall, motes } from '../../gearkit.js';
import { ACC, GLOW, grade } from '../kit.js';
import { mp } from './w1b.js';

const { box, tcyl, ball, cone, M, flat, inset, rod, band, chain, seg, grip, plate, arc, torusGeo, mirrorX, noOL, px, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;
export const BATCH = 'w2';

// ------------------------------------------------------------------ the warrior's axe (kit candidate)
const AX = { axe1: { len: .8, s: 1 }, axe2: { len: 1.3, s: 1.45, two: 1 } };
// heads in the unit space (x out from the haft, z along it; scaled by s); v: the item's own proportions
const HEADS = {
  bearded: (v) => { const b = v.beard ?? .26; return [[.03, .1], [.12, .12], [.2, .08], [.27, -.04], [.28, -.1 - b * .55], [.24 - b * .1, -.1 - b], [.16, -.1 - b * .55], [.08, -.08], [.03, -.07]]; },
  hookcres: (v) => { const h = v.hook ?? .1; return [[.03, .08], [.1, .14], [.15, .16 + h], [.21, .2 + h], [.22, .12], [.29, .03], [.3, -.1], [.24, -.2], [.12, -.18], [.03, -.08]]; },
  trident: (v) => { const p = v.prong ?? .1; return [[.03, .09], [.16, .14], [.26 + p, .22], [.22, .07], [.26 + p * 1.3, 0], [.22, -.07], [.26 + p, -.22], [.16, -.14], [.03, -.09]]; },
  dbit: (v) => { const r = v.r ?? .34, a = v.a ?? .9; return [[.03, -.07], [.06, -.11], ...arc(-.1, 0, r, -a, a, 9), [.06, .11], [.03, .07]]; }, // a labrys bit: a convex edge, horns back to the socket
  hammer: (v) => { const t = v.flare ?? .18; return [[.03, .1], [.14, .12], [.26, t], [.31, t * .5], [.31, -t * .5], [.26, -t], [.14, -.12], [.03, -.1]]; },
  moon: (v) => { const r = v.r ?? .34; return [...arc(-.12, 0, r, -1.25, 1.25, 11), ...arc(-.2, 0, r * .8, 1.1, -1.1, 9)]; }, // a moon crescent, horns curling back
};
const BACKS = {
  none: () => {},
  spike: (g, s, zc, C) => { const c = cone(g, .028, .12 * s, C.guardL, -.08 * s, 0, zc, 4); c.rotation.z = HP; },
  hammer: (g, s, zc, C) => { box(g, .12 * s, .08, .12 * s, C.guard, -.08 * s, 0, zc); },
  bit: () => {}, bitS: () => {}, // (the head mirrored, or a smaller copy: drawn with the head)
  thorn: (g, s, zc, C) => { for (let i = 0; i < 3; i++) { const c = cone(g, .016, .08 * s, C.guardL, -(.05 + i * .02) * s, 0, zc + (.06 - i * .06) * s, 4); c.rotation.z = HP + (i - 1) * .35; } },
  mask: (g, s, zc, C) => { // a broken death-mask crest on the back
    const f = [...arc(-.09 * s, zc, .07 * s, HP, PI * 1.5, 7)]; plate(g, [[-.03, zc + .07 * s], ...f, [-.03, zc - .07 * s]], .05, C.guardL, C.guard, .01);
    for (const d of [-1, 1]) noOL(box(g, .02 * s, .06, .018 * s, '#0a0a0c', -.1 * s, 0, zc + d * .025 * s, { noShadow: true }));
  },
};
const HAFTS = {
  plain: () => {},
  ringed: (g, len, hr, C) => { for (const f of [.3, .45, .6]) band(g, hr + .008, len * f, .02, C.guardL); },
  spiral: (g, len, hr, C) => { const pts = []; for (let i = 0; i <= 9; i++) { const z = len * (.2 + i * .055), a = i * 2.1; pts.push([cos(a) * hr * 1.2, sin(a) * hr * 1.2, z]); } chain(g, pts, .007, .007, C.guardL, 3); },
  collar: (g, len, hr, C) => { band(g, hr + .01, len * .55, .03, C.guard); band(g, hr + .01, len * .3, .03, C.guard); },
};
// a flat part built once at the origin and placed (pxArms paints one texture per outline, so repeats share it)
const at = (m, x, z, ry = 0, sx = 1, sz = sx) => { m.position.x += x; m.position.z += z; m.rotation.y += ry; m.scale.x *= sx; m.scale.z *= sz; return m; };
const LEAF = [[0, 0], [.035, .03], [.05, .005]], DIAMOND = [[0, -1], [1, 0], [0, 1], [-.7, 0]];
const FLAME = [[0, -.015], [.13, .02], [0, .015]], FACET = [[0, 0], [.14, 0], [.02, .05]];
// parts beyond the head (spec.x: [name, ...args]); f(g, s, zc, C, acc, v, ...args), s the head's scale
const AXX = {
  cutouts: (g, s, zc) => { for (const [x, z] of [[.18, .03], [.2, -.11]]) noOL(plate(g, [...arc(x * s, zc + z * s, .04 * s, -HP, HP, 5), ...arc((x - .016) * s, zc + z * s, .032 * s, HP, -HP, 5)], .07 * Math.sqrt(s), '#0a0c12', null)); },
  voids: (g, s, zc) => { for (const k of [-1, 1]) for (let i = 0; i < 3; i++) at(noOL(plate(g, DIAMOND, .07 * Math.sqrt(s), '#0c0610', null)), k * .16 * s, zc + (i - 1) * .1 * s, k > 0 ? 0 : PI, .03 * s); },
  inset: (g, s, zc, C, acc) => { const x = .17 * s, d = .05 * s; noOL(plate(g, [[x - d * .5, zc + d], [x + d, zc], [x - d * .5, zc - d]], .075 * Math.sqrt(s), acc, null, .01, GLOW)); },
  ridges: (g, s, zc, C, acc) => { for (const k of [-1, 1]) { let p = [.06 * s, .035, zc + k * .02 * s]; for (let i = 1; i <= 4; i++) { const q = [(.06 + i * .055) * s, .035, zc + k * (.02 + (i % 2 ? .05 : .01)) * s]; seg(g, p, q, .005, .005, acc, 3, GLOW); p = q; } } },
  laurel: (g, s, zc, C, acc, v, lit = 0) => { for (let i = 0; i < 4; i++) at(noOL(plate(g, LEAF, .07 * Math.sqrt(s), lit ? acc : C.guardL, null, .01, lit ? GLOW : undefined)), (.06 + i * .055) * s, zc + (.05 - i * .03) * s, 0, s); },
  thornL: (g, s, zc, C) => { for (let i = 0; i < 2; i++) { const c = cone(g, .014, .07 * s, C.guardL, (.12 + i * .08) * s, 0, zc + (.1 + i * .02) * s, 4); c.rotation.x = HP; c.rotation.z = -.4 - i * .3; } },
  facets: (g, s, zc, C) => { for (let i = 0; i < 3; i++) { const a = -.5 + i * .5; at(plate(g, FACET, .035, i % 2 ? C.guardL : C.edge, null), .26 * s, zc + a * .2 * s, -a, s); } },
  eye: (g, s, zc, C, acc) => { const x = .15 * s; noOL(plate(g, [[x - .05 * s, zc], [x, zc + .03 * s], [x + .06 * s, zc - .005 * s], [x, zc - .028 * s]], .075 * Math.sqrt(s), '#1a0608', null)); glowBall(g, .018 * s, acc, x + .008 * s, .045, zc); },
  flames: (g, s, zc, C, acc) => { for (let i = 0; i < 4; i++) at(noOL(plate(g, FLAME, .075 * Math.sqrt(s), acc, null, .01, GLOW)), .1 * s, zc + (i - 1.5) * .07 * s, 0, s); },
  stepped: (g, s, zc, C, acc, v) => { const p = HEADS[v.head](v).map(([x, z]) => [x * .72 * s + .012, zc + z * .72 * s]); noOL(plate(g, p, .075 * Math.sqrt(s), C.fuller, null)); },
  collar: (g, s, zc, C) => { const c = tcyl(g, .055, .055, .06, C.guard, 0, 0, zc - .15 * s, 6); c.rotation.x = HP; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, k = cone(g, .012, .06, C.guardL, cos(a) * .065, sin(a) * .065, zc - .15 * s, 4); k.rotation.set(0, 0, a - HP); } },
  halo: (g, s, zc, C, acc, v, r = .2) => { const t = noOL(M(g, torusGeo(r * s, .009), acc, .1 * s, 0, zc, GLOW)); t.rotation.x = HP; },
  wings: (g, s, zc, C) => { for (let i = 0; i < 3; i++) { const a = .5 + i * .4, L = (.2 - i * .02) * s, f = [[0, -.03], [1, -.02], [1.05, .02], [.5, .1]]; const m = plate(g, f, .035, i % 2 ? C.guardL : C.guard, null); m.position.set(-.04 * s, 0, zc - .1 * s); m.rotation.y = -(PI - a); m.scale.set(L, 1, L); } },
  motes: (g, s, zc, C, acc, v, n = 5) => motes(g, n, .2 * s, zc - .15 * s, zc + .2 * s, acc),
};
// the axe: haft, grips, butt, socket, head (and its back), top spike, extras; the grade's gem and motes as kit.js sword()
export function waxe(g, s) {
  const K = AX[s.kind], C = s.pal, acc = s.acc || ACC.gold, sc = K.s * s.w, len = K.len * s.L, zc = len * .82, v = s.v || {}, hr = .027 * (K.two ? 1.15 : 1);
  px(rod(g, hr * 1.05, hr, -.16, len + .02, C.fuller, 7), 'rod');
  grip(g, K.two ? -.14 : -.12, K.two ? .22 : .14, hr + .007, C.grip, C.wrap, 3); if (K.two) grip(g, len * .45, len * .62, hr + .006, C.grip, C.wrap, 2);
  ball(g, .04, C.guard, 0, 0, -.18, 0); g.userData.hilt = [K.two ? -.14 : -.12, K.two ? .22 : .14];
  HAFTS[s.pommel]?.(g, len, hr, C, acc);
  band(g, hr + .008, zc - .2 * sc, .03, C.guard); box(g, .06, .07, .2 * sc, C.guard, 0, 0, zc, { noShadow: true });
  const pts = HEADS[v.head](v).map(([x, z]) => [x * sc, zc + z * sc]);
  const head = (P) => { // kit plate(); a lit edge (edgeGlow) is the accent's glow under the core
    if (!s.edgeGlow) return plate(g, P, .05 * Math.sqrt(sc), C.core, C.edge, .014);
    noOL(flat(g, P, .05 * Math.sqrt(sc), acc, GLOW)); return px(flat(g, inset(P, .016), .05 * Math.sqrt(sc) + .012, C.core), 'plate');
  };
  head(pts); if (s.guard === 'bit') head(mirrorX(pts)); else if (s.guard === 'bitS') head(mirrorX(pts.map(([x, z]) => [x * .55, zc + (z - zc) * .7]))); // (bitS: a smaller back bit)
  BACKS[s.guard]?.(g, sc, zc, C, acc);
  if (v.top !== false) cone(g, .028, (v.top || .08) * sc, C.guardL, 0, 0, len + .02 + (v.top || .08) * sc / 2, 4).rotation.x = HP;
  for (const [n, ...a] of s.x || []) AXX[n]?.(g, sc, zc, C, acc, v, ...a);
  const gr = grade();
  if (gr >= 1) glowBall(g, .014, acc, 0, .05, zc - .1 * sc);
  if (gr >= 2) motes(g, 6, .2 * sc, zc - .1, zc + .2, acc);
  return zc;
}

// ------------------------------------------------------------------ batch w2
// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0012': { he: 'גרזן הטפרים לאור הירח', es: 'Hacha Garra Lunar' },
  'WPN-0013': { he: 'צוואת התכלת', es: 'Testamento Azur' },
  'WPN-0015': { he: 'כתר הזית', es: 'Corona de Olivo' },
  'WPN-0018': { he: 'פלקס הזוהר', es: 'Falx Radiante' },
  'WPN-0020': { he: 'חוצה הקיקלופ', es: 'Divisoria del Cíclope' },
  'WPN-0022': { he: 'קוץ הנמסיס', es: 'Espina de Némesis' },
  'WPN-0024': { he: 'שבועת הכס', es: 'Juramento del Trono' },
  'WPN-0026': { he: 'עוף החול התכול', es: 'Fénix Azur' },
  'WPN-0043': { he: 'רקוויאם השיש', es: 'Réquiem de Mármol' },
  'WPN-0044': { he: 'בקיעת הסהר', es: 'Quiebre Creciente' },
  'WPN-0045': { he: 'מבקע האדמה הספירי', es: 'Partetierras de Zafiro' },
  'WPN-0048': { he: 'גזר דינו של זפירוס', es: 'Sentencia de Céfiro' },
  'WPN-0051': { he: 'מחולל הגאות התהומי', es: 'Forjamareas Abisal' },
  'WPN-0054': { he: 'בקיעת הנמסיס', es: 'Quiebre de Némesis' },
  'WPN-0058': { he: 'קץ עוף החול', es: 'Término del Fénix' },
};

const OLIVE = mp('#f0d890', '#c8a050', '#6a5a30', '#8a6a30', '#f0d890', '#4a3a1e', '#2a2010'); // olivewood and celestial brass (fuller: the haft)
export const SPECS = {
  // triangular bearded axe; smoked moonsteel; off-axis crescent cutouts; cyan (ornate)
  'WPN-0012': { kind: 'axe1', blade: 'ax_bearded', guard: 'none', pommel: 'plain', L: 1, w: 1, v: { head: 'bearded', beard: .3 },
    pal: mp('#e0e6f0', '#5a6070', '#3a3028', '#3a3c4a', '#b8bccc', '#22202a', '#1a4a50'), acc: ACC.cyan, x: [['cutouts']] },
  // hooked crescent axe; sapphire-fused alloy; floating triangular inset; green
  'WPN-0013': { kind: 'axe1', blade: 'ax_hookcres', guard: 'spike', pommel: 'ringed', L: 1.02, w: 1, v: { head: 'hookcres', hook: .12 },
    pal: mp('#e0ecff', '#2a4a9a', '#3a2a1c', '#2a3a6a', '#9ab8f0', '#14183a', '#2a4a24'), acc: ACC.green, x: [['inset']] },
  // triangular bearded axe; olivewood and celestial brass; asymmetrical laurel thorn; violet (a thorned back, a short beard)
  'WPN-0015': { kind: 'axe1', blade: 'ax_bearded', guard: 'thorn', pommel: 'plain', L: .94, w: .92, v: { head: 'bearded', beard: .14 },
    pal: { ...OLIVE, wrap: '#3a1a5a' }, acc: ACC.violet, x: [['laurel'], ['thornL']] },
  // triangular bearded axe; sun gilded titanium; radiant wing-like facets; teal (a long beard fanned with facets)
  'WPN-0018': { kind: 'axe1', blade: 'ax_bearded', guard: 'spike', pommel: 'plain', L: 1.06, w: 1.08, v: { head: 'bearded', beard: .4 },
    pal: mp('#fff6d0', '#e8c060', '#5a3a1e', '#c89a3a', '#fff0b0', '#1a3a3a', '#0e2424'), acc: ACC.teal, x: [['facets']] },
  // three-pronged war-axe; cyclopean granite iron; hexagonal spiked collar; amber (mythic)
  'WPN-0020': { kind: 'axe1', blade: 'ax_trident', guard: 'spike', pommel: 'collar', L: 1, w: 1.05, v: { head: 'trident', prong: .08 },
    pal: mp('#c8c4bc', '#6a6660', '#2a2420', '#4a4640', '#a8a49c', '#2a2420', '#1a1410'), acc: ACC.amber, x: [['collar'], ['motes', 3]] },
  // hooked crescent axe; nemesis red crystal; one asymmetric glowing eye; cyan (mythic: a deep hook, a lit edge)
  'WPN-0022': { kind: 'axe1', blade: 'ax_hookcres', guard: 'thorn', pommel: 'plain', L: 1.08, w: 1.1, edgeGlow: true, v: { head: 'hookcres', hook: .2, top: .14 },
    pal: mp('#ffc8c0', '#a01a2a', '#2a1418', '#3a1014', '#ff8a6a', '#2a0a0c', '#1a4a50'), acc: ACC.cyan, x: [['eye'], ['motes', 4]] },
  // triangular bearded axe; mythic pale-gold alloy; laurel fire micro-engraving; red (mythic: lit laurel, a halo, a double bit)
  'WPN-0024': { kind: 'axe1', blade: 'ax_bearded', guard: 'bit', pommel: 'ringed', L: 1.1, w: .96, v: { head: 'bearded', beard: .22 },
    pal: mp('#fff8e0', '#f0dca0', '#5a3a1e', '#d8b860', '#fff4c8', '#5a1a14', '#2a0c08'), acc: ACC.red, x: [['laurel', 1], ['halo', .24], ['motes', 5]] },
  // three-pronged war-axe; blue phoenix alloy; flame-shaped vent ribs; gold (mythic: long prongs, wings of feathers, a lit edge)
  'WPN-0026': { kind: 'axe1', blade: 'ax_trident', guard: 'none', pommel: 'spiral', L: 1.12, w: 1.12, edgeGlow: true, v: { head: 'trident', prong: .16, top: .16 },
    pal: mp('#c8e8ff', '#2a6ad0', '#1a2440', '#1a3a7a', '#8ad0ff', '#0a1430', '#e8b840'), acc: ACC.gold, x: [['flames'], ['wings'], ['motes', 5]] },
  // heavy hammer-axe; olivewood and celestial brass; asymmetrical laurel thorn; green (ornate)
  'WPN-0043': { kind: 'axe2', blade: 'ax_hammer', guard: 'hammer', pommel: 'plain', L: .96, w: .9, v: { head: 'hammer', flare: .18 },
    pal: { ...OLIVE, wrap: '#2a4a24' }, acc: ACC.green, x: [['laurel'], ['thornL']] },
  // spiral-haft moon axe; storm-nickel; zigzag bifurcated ridges; red
  'WPN-0044': { kind: 'axe2', blade: 'ax_moon', guard: 'spike', pommel: 'spiral', L: 1.02, w: .92, v: { head: 'moon', r: .34 },
    pal: mp('#e8f0f4', '#8a96a8', '#3a3028', '#5a6478', '#dfe6ee', '#1e2433', '#4a1a14'), acc: ACC.red, x: [['ridges']] },
  // crescent double-bit axe; orchid-black crystal; three negative-space voids; violet
  'WPN-0045': { kind: 'axe2', blade: 'ax_dbit', guard: 'bit', pommel: 'ringed', L: 1, w: .88, v: { head: 'dbit', r: .34, a: .9 },
    pal: mp('#d8b0ff', '#2a1438', '#2a2018', '#1a1020', '#b880e8', '#140a18', '#3a1a4a'), acc: ACC.violet, x: [['voids']] },
  // crescent double-bit axe; cyclopean granite iron; hexagonal spiked collar; teal (a tall front bit, a small back bit)
  'WPN-0048': { kind: 'axe2', blade: 'ax_dbit', guard: 'bitS', pommel: 'collar', L: 1.04, w: 1, v: { head: 'dbit', r: .3, a: 1.05 },
    pal: mp('#c8c4bc', '#6a6660', '#2a2420', '#4a4640', '#a8a49c', '#2a2420', '#1a3a3a'), acc: ACC.teal, x: [['collar']] },
  // crescent double-bit axe -> one deep crescent and a death-mask crest behind; underworld glass; a broken death-mask crest; blue (mythic)
  'WPN-0051': { kind: 'axe2', blade: 'ax_dbit', guard: 'mask', pommel: 'plain', L: 1.06, w: 1.02, edgeGlow: true, v: { head: 'dbit', r: .4, a: 1.05 },
    pal: mp('#b8ffd0', '#1a3a2a', '#141412', '#2a2a30', '#8aa890', '#101412', '#1a2a5a'), acc: ACC.blue, x: [['motes', 4]] },
  // crescent double-bit axe; blue phoenix alloy; flame-shaped vent ribs; red (mythic: tall bits, lit vents, a halo)
  'WPN-0054': { kind: 'axe2', blade: 'ax_dbit', guard: 'bit', pommel: 'spiral', L: 1.08, w: .96, edgeGlow: true, v: { head: 'dbit', r: .38, a: 1.1, top: .16 },
    pal: mp('#c8e8ff', '#2a6ad0', '#1a2440', '#1a3a7a', '#8ad0ff', '#0a1430', '#5a1a14'), acc: ACC.red, x: [['flames'], ['halo', .26], ['motes', 5]] },
  // heavy hammer-axe; dawn-etched adamantine; a double-layer stepped blade; teal (mythic: a flared hammer head, wings, a lit edge)
  'WPN-0058': { kind: 'axe2', blade: 'ax_hammer', guard: 'hammer', pommel: 'plain', L: 1.1, w: 1.08, edgeGlow: true, v: { head: 'hammer', flare: .26 },
    pal: mp('#fff4d8', '#ffb860', '#3a2414', '#c89040', '#fff4c0', '#1a3a3a', '#0e2424'), acc: ACC.teal, x: [['stepped'], ['wings'], ['motes', 5]] },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => waxe(g, s)]));
void ball;
