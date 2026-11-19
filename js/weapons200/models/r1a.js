// WEAPONS 200, batch r1a (registry.js batches(): the rogue's daggers, levels 10-60, the first 11 of 22). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"). Each item: its he / es name, its SPEC (plain data: hilt,
// guard, blade outline, proportions, material, accent, details; the package's look kept beside it), built by dagger() below in
// weapon space (grip at the origin inside her fist, +z to the tip, x across, y thickness), on the game's kit like every weapon.
// The dagger builder (dagger, D_HILTS, D_GUARDS, D_BLADES, D_DETAILS) is this batch's own; r1b imports it (the same kind).
// Levels 10-60: plain and worn (a small glow from 40 on, as the kit's sword details); the grade adds a stone and motes.
import { KIT } from '../../weapons.js';
import { glowBall, motes } from '../../gearkit.js';
import { ACC, grade } from '../kit.js';
import { palx } from './w4a.js';

const { box, tcyl, ball, cone, pivot, M, flat, rod, band, seg, chain, sym, noOL, px, blade, arc, grip, torusGeo, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;
const GLOW = { basic: true, noShadow: true };

export const BATCH = 'r1a';

// ------------------------------------------------------------------ the dagger kit
// A SPEC (a dagger):
//   kind 'dagger'; hilt a D_HILTS key (how it is held: wrap, bone, katar, push, gauntlet, ring, sai); pommel a POMMEL key (wrap / ring)
//   guard a D_GUARDS key, gw its half-width; blade a D_BLADES key (the outline), L its length, w its half-width, curve its bend
//   pal (palx), acc the accent, det D_DETAILS keys, glow: the details may glow (40+), edgeGlow: the edge glows (160+)
// silKey (kit.js) reads kind, blade, tip, edge, guard, pommel, L, w, curve, gw: each item's set differs.
// the grade's stone: a glowing bead (the kit's glowBall: no emissive merge group, no pixel map of its own)
const stone = (g, x, y, z, r, color) => glowBall(g, r, color, x, y, z);
// a limb (horn, prong, claw) along a polyline, resampled to k segments of one length and one radius: every segment and joint shares
// one pixel map (the dressing makes a map per size: a tapered chain costs one per segment, over today's daggers' count)
export function limb(g, pts, r, color, k = 3) {
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const at = (t) => { let i = 1; while (i < d.length - 1 && d[i] < t) i++; const f = (t - d[i - 1]) / Math.max(1e-6, d[i] - d[i - 1]); return pts[i - 1].map((v, j) => v + (pts[i][j] - v) * f); };
  const q = Array.from({ length: k + 1 }, (_, i) => at(d[d.length - 1] * i / k)); chain(g, q, r, r, color, 5); return q;
}
const across = (g, r, half, z, color, role) => { const c = px(tcyl(g, r, r, half * 2, color, 0, 0, z, 7), role); c.rotation.z = HP; return c; }; // a rod along x
const POMMEL = {
  knob: (g, z, C) => ball(g, .026, C.guard, 0, 0, z, 0),
  cap: (g, z, C) => { ball(g, .03, C.guard, 0, 0, z + .01, 0).scale.set(1, 1, .6); },
  spike: (g, z, C) => { const c = cone(g, .02, .07, C.guardL, 0, 0, z - .02, 4); c.rotation.x = -HP; },
  ring: (g, z, C) => { const t = M(g, torusGeo(.036, .01), C.guard, 0, 0, z - .03); t.rotation.y = HP; t.castShadow = true; },
  gem: (g, z, C, acc) => { ball(g, .022, C.guard, 0, 0, z, 0); glowBall(g, .016, acc, 0, 0, z - .02); },
  none: () => {},
};
// a hilt builds what her fist holds and returns the z where the guard sits
export const D_HILTS = {
  wrap: (g, s, C, acc) => { grip(g, -.1, .04, .022, C.grip, C.wrap, 3); (POMMEL[s.pommel] || POMMEL.knob)(g, -.115, C, acc); return .05; },
  bone: (g, s, C, acc) => { // knuckle-bone segments on a core
    px(rod(g, .016, .016, -.1, .04, C.wrap, 6), 'grip');
    for (let i = 0; i < 4; i++) px(ball(g, .025 - (i % 2) * .004, '#e6dfcc', 0, 0, -.085 + i * .04, 0), 'bone');
    (POMMEL[s.pommel] || POMMEL.knob)(g, -.115, C, acc); return .05;
  },
  katar: (g, s, C) => { // the punching dagger: two side bars along the forearm, a cross grip in the fist
    for (const x of [-.055, .055]) px(box(g, .016, .022, .2, C.guard, x, 0, -.04), 'plate');
    across(g, .02, .055, -.02, C.grip, 'grip'); // (in the fist)
    for (const z of [-.07, .05]) across(g, .012, .055, z, C.guard, 'band');
    return .065;
  },
  push: (g, s, C) => { // the push dagger: a T handle across the fist, the blade out between the fingers
    across(g, .024, .075, -.02, s.boneGrip ? '#e6dfcc' : C.grip, s.boneGrip ? 'bone' : 'grip');
    for (const x of [-.06, .06]) px(ball(g, .026, C.guard, x, 0, -.02, 0), 'band');
    px(rod(g, .018, .026, -.01, .03, C.guard, 6), 'band'); return .03;
  },
  gauntlet: (g, s, C) => { // a knuckle plate on a cuff: the claws grow from the plate
    const c = tcyl(g, .05, .045, .12, C.grip, 0, 0, -.06, 8); c.rotation.x = HP; px(c, 'leather');
    px(box(g, .15, .05, .06, C.guard, 0, 0, .025), 'plate');
    for (const x of [-.05, 0, .05]) px(ball(g, .02, C.guardL, x, .022, .045, 0), 'band');
    return .055;
  },
  ring: (g, s, C, acc) => { grip(g, -.08, .04, .021, C.grip, C.wrap, 2); const t = M(g, torusGeo(.045, .011), C.guard, 0, 0, -.125); t.rotation.x = HP; t.castShadow = true; return .05; }, // (the karambit's finger ring, in the blade's plane)
  sai: (g, s, C, acc) => { grip(g, -.12, .04, .021, C.grip, C.wrap, 4); (POMMEL[s.pommel] || POMMEL.knob)(g, -.135, C, acc); return .05; },
};
// daggergrip (Roy 19.11: "the hero holds a DAGGER very weirdly"): the hilts that are not a plain handle along the blade sit in the
// fist as today's archetype daggers of the same kind do (models.js GEO_SEAT: the punch dagger, the knuckle claw), and the fist
// closes round the grip (gripR, m) where the hands' own measure opened it wide (a katar's side bars, a gauntlet's plate: 5.2 cm,
// the fingers spread). The seat moves only the model in the hand: the item's reach and moves are unchanged
const D_HOLD = {
  katar: { seat: 'PUNCH_DAGGER', gripR: .024 }, // (its cross grip in the fist, the bars along the wrist, the blade out of the fist)
  push: { seat: 'PUNCH_DAGGER', gripR: .028 },
  gauntlet: { seat: 'KNUCKLE_CLAW', gripR: .024 }, // (the fist in the cuff, the claws from the plate over the knuckles)
};
// a guard at gz, gw its half-width; returns the blade's base z
export const D_GUARDS = {
  none: (g, s, gz) => gz,
  bar: (g, s, gz, C) => { px(box(g, s.gw * 2, .03, .03, C.guard, 0, 0, gz), 'plate'); return gz + .02; },
  disc: (g, s, gz, C) => { const d = tcyl(g, s.gw, s.gw, .022, C.guard, 0, 0, gz, 8); d.rotation.x = HP; return gz + .015; },
  horns: (g, s, gz, C) => { for (const k of [-1, 1]) { const q = limb(g, [[0, 0, gz], [k * s.gw * .8, 0, gz + .01], [k * s.gw * 1.05, 0, gz + .05], [k * s.gw * .9, 0, gz + .09]], .013, C.guardL); const c = cone(g, .013, .04, C.guardL, q[3][0], 0, q[3][2] + .02, 4); c.rotation.x = HP; } return gz + .015; },
  fork: (g, s, gz, C) => { px(box(g, s.gw * 1.2, .03, .03, C.guard, 0, 0, gz), 'plate'); for (const k of [-1, 1]) for (const f of [0, 1]) { const c = cone(g, .012, .07, f ? C.edge : '#e8f4ff', k * (s.gw * .5 + f * .03), 0, gz + .03, 4); c.rotation.order = 'YXZ'; c.rotation.x = HP; c.rotation.y = k * (.3 + f * .4); } return gz + .02; },
  sai: (g, s, gz, C) => { const p = s.prong || .14; for (const k of [-1, 1]) limb(g, [[0, 0, gz], [k * s.gw * .8, 0, gz + .005], [k * s.gw, 0, gz + p * .35], [k * s.gw * .75, 0, gz + p]], .011, C.guardL, 4); return gz; },
  column: (g, s, gz, C) => { px(box(g, s.gw * 2, .034, .034, C.guard, 0, 0, gz), 'plate'); for (const k of [-1, 1]) { const d = tcyl(g, .02, .02, .05, C.guardL, k * s.gw, 0, gz, 6); d.rotation.x = HP; } return gz + .02; },
  wing: (g, s, gz, C) => { for (const k of [-1, 1]) { const f = [[0, gz - .015], [k * s.gw * .6, gz - .02], [k * s.gw * 1.15, gz + .03], [k * s.gw * .9, gz + .04], [k * s.gw * .5, gz + .02], [0, gz + .02]]; px(flat(g, f, .026, C.guard), 'plate'); } return gz + .02; },
  thorn: (g, s, gz, C) => { px(box(g, s.gw * 1.4, .03, .03, C.guard, 0, 0, gz), 'plate'); const c = cone(g, .014, .09, '#5a7a3a', s.gw * .8, 0, gz + .05, 4); c.rotation.order = 'YXZ'; c.rotation.x = HP; c.rotation.y = .5; for (const z of [.02, .045]) { const l = noOL(flat(g, [[0, 0], [.02, .015], [.05, 0], [.02, -.015]], .016, '#6a9a44')); l.position.set(s.gw * .7, 0, gz + z); l.rotation.y = -.6; } return gz + .02; },
};
// the blade outlines: (s, z) -> closed [x, z] points from the blade's base z
export const D_BLADES = {
  fang: ({ L, w }, z) => [[w * .9, z], [w * 1.05, z + L * .3], [w * .8, z + L * .6], [w * .25, z + L * .9], [-w * .5, z + L], [-w * .35, z + L * .72], [-w * .7, z + L * .35], [-w * .9, z]],
  leaf: ({ L, w }, z) => sym([[w * .5, z], [w, z + L * .28], [w * .98, z + L * .52], [w * .55, z + L * .82], [0, z + L]]),
  twinTooth: ({ L, w, curve = .3 }, z) => { const c = (u) => curve * L * u * u, R = [], Lf = []; for (let i = 0; i <= 7; i++) { const u = i / 7 * .88, hw = w * (1 - .35 * u); R.push([c(u) + hw, z + L * u]); Lf.push([c(u) - hw * .8, z + L * u]); }
    return [...R, [c(1) + w * .55, z + L * 1.02], [c(.93) + w * .05, z + L * .91], [c(1) - w * .2, z + L * 1.08], ...Lf.reverse()]; },
  serpent: ({ L, w }, z) => { const h = []; for (let i = 0; i <= 9; i++) { const u = i / 10; h.push([w * (.75 + .3 * sin(u * PI * 4)) * (1 - .3 * u), z + L * u * .92]); } return [...h, [w * .45, z + L * 1.05], [0, z + L * .9], [-w * .45, z + L * 1.05], ...h.reverse().map(([x, zz]) => [-x, zz])]; },
  spike: ({ L, w }, z) => sym([[w * 1.15, z], [w * .55, z + L * .45], [0, z + L]]),
  eclipse: ({ L }, z) => { const R = L * .5, cz = z + R; return [...arc(0, cz, R, PI * .12, -PI * 1.12, 14), ...arc(R * .1, cz + R * .5, R * .78, -PI * 1.02, PI * .02, 10)]; },
  kris: ({ L, w }, z) => { const c = (u) => w * .45 * sin(u * PI * 5) * (.3 + u), R = [], Lf = []; for (let i = 0; i <= 14; i++) { const u = i / 14 * .9, hw = w * (1 - .55 * u); R.push([c(u) + hw, z + L * u]); Lf.push([c(u) - hw, z + L * u]); } return [...R, [0, z + L], ...Lf.reverse()]; },
  push: ({ L, w }, z) => sym([[w * 1.25, z], [w * 1.1, z + L * .35], [w * .45, z + L * .75], [0, z + L]]),
  karambit: ({ L, w, curve = .6 }, z) => { const R = [], Lf = []; for (let i = 0; i <= 8; i++) { const u = i / 8 * .92, a = u * curve * PI * .5, cx = -L * (1 - cos(a)) / (curve * PI * .5) * 1.2, cz = z + L * sin(a) / (curve * PI * .5) * .95, hw = w * (1 - .5 * u); R.push([cx + hw * .6 * cos(a), cz - hw * .6 * sin(a) * .5]); Lf.push([cx - hw * 1.25 * cos(a), cz + hw * 1.25 * sin(a) * .5]); }
    const a = curve * PI * .5, tx = -L * (1 - cos(a)) / a * 1.25, tz = z + L * sin(a) / a; return [...R, [tx - w * .2, tz], ...Lf.reverse()]; },
  hook: ({ L, w }, z) => [[w * .6, z], [w * .9, z + L * .5], [w * 1.7, z + L * .82], [w * 2.1, z + L * .9], [w * 1.2, z + L], [-w * .25, z + L * .95], [-w * .55, z + L * .6], [-w * .55, z]],
  sai: ({ L }, z) => [[.012, z], [.012, z + L * .9], [0, z + L], [-.012, z + L * .9], [-.012, z]], // (the sai's middle tine, round in fact: see D_DETAILS.saiRod)
};
// details (shape_detail): small marks on the blade and hilt, never the outline; zb the blade's base
export const D_DETAILS = {
  fractures: (g, s, zb, C, acc) => { for (let i = 0; i < 3; i++) { const z = zb + s.L * (.15 + i * .25); seg(g, [-s.w * .4, .02, z], [s.w * .3, .02, z + .05], .004, .004, s.glow ? acc : '#3a7a4a', 3, s.glow ? GLOW : { noShadow: true }); } },
  inclusions: (g, s, zb, C, acc) => { for (let i = 0; i < 4; i++) { const x = (i % 2 ? .35 : -.25) * s.w + (s.curve || 0) * s.L * ((.15 + i * .18) ** 2), z = zb + s.L * (.15 + i * .18); if (s.glow) glowBall(g, .011, acc, x, .018, z); else noOL(ball(g, .011, '#e8901a', x, .018, z, 0)); } },
  quartz: (g, s, zb, C) => { for (let i = 0; i < 3; i++) noOL(box(g, .012, .03, .03, '#f0fbff', 0, 0, zb + s.L * (.2 + i * .2))).rotation.z = .8; },
  vine: (g, s, zb, C) => { for (let i = 0; i < 7; i++) { const a = i * 1.5, z = -.09 + i * .02; ball(g, .009, '#5a8a2a', cos(a) * .025, sin(a) * .025, z, 0); } },
  flutes: (g, s, zb, C) => { for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; noOL(box(g, .005, .005, .13, C.guardL, cos(a) * .022, sin(a) * .022, -.04, { noShadow: true })); } }, // (too thin for a pixel map)
  cutouts: (g, s, zb, C) => { for (const [x, z, r] of [[-.25, .3, .55], [.2, .55, .45]]) { const c = noOL(M(g, torusGeo(s.w * r, s.w * .12, PI * 1.2), '#0e0e14', s.w * x, .012, zb + s.L * z)); c.rotation.x = HP; } },
  triangle: (g, s, zb, C, acc) => { const t = pivot(g, 0, .03, zb + s.L * .45); noOL(flat(t, [[0, .05], [.04, -.03], [-.04, -.03]], .016, C.edge, GLOW)); glowBall(t, .012, acc, 0, .008, 0); },
  channel: (g, s, zb, C, acc) => { const pts = []; for (let i = 0; i <= 6; i++) { const u = .05 + i * .13; pts.push([s.w * .45 * sin(u * PI * 5) * (.3 + u), .016, zb + u * s.L]); } chain(g, pts, .006, .004, acc, 4, GLOW); },
  zigzag: (g, s, zb, C) => { for (let i = 0; i < 5; i++) { const u = .12 + i * .15, z = zb + s.L * u * .9; seg(g, [-s.w * .2 - s.L * .2 * u * u, .016, z], [s.w * .3 - s.L * .2 * u * u, .016, z + .03], .004, .004, C.guardL, 3, { noShadow: true }); } },
  saiRod: (g, s, zb, C) => { px(rod(g, .016, .008, zb, zb + s.L * .9, C.edge, 6), 'core'); const c = cone(g, .01, s.L * .1, C.edge, 0, 0, zb + s.L * .95, 6); c.rotation.x = HP; },
  claws: (g, s, zb, C) => { const n = s.claws || 3, b = s.clawBend ?? -.06, L = s.L; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (s.clawGap || .05), q = limb(g, [[x, 0, zb], [x + b * .15, 0, zb + L * .45], [x + b * .5, 0, zb + L * .8], [x + b, 0, zb + L]], .013, C.edge); const c = cone(g, .013, .05, C.edge, q[3][0] + b * .1, 0, q[3][2] + .022, 4); c.rotation.order = 'YXZ'; c.rotation.x = HP; c.rotation.y = b * 2; } },
  jag: (g, s, zb, C, acc) => { const n = s.claws || 3; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .05; noOL(box(g, .01, .01, .03, s.glow ? acc : '#2a5a3a', x - .01, .016, zb + s.L * .4, { noShadow: true })); } },
};

export function dagger(g, s) {
  const C = s.pal, acc = s.acc || ACC.gold, gr = grade();
  const gz = (D_HILTS[s.hilt] || D_HILTS.wrap)(g, s, C, acc); g.userData.hilt = [-.1, .04];
  if (D_HOLD[s.hilt]) g.userData.hold = D_HOLD[s.hilt]; // (daggergrip: how the fist sits on this hilt; weapons.js buildPart, models.js gripSeat)
  const zb = (D_GUARDS[s.guard] || D_GUARDS.bar)(g, s, gz, C, acc);
  if (s.blade && s.blade !== 'claws') blade(g, D_BLADES[s.blade](s, zb), C.edge, C.core, { t: .018 + s.w * .08, inset: Math.min(.011, s.w * .28), edgeGlow: !!s.edgeGlow, coreGlow: !!s.coreGlow });
  for (const d of s.det || []) D_DETAILS[d]?.(g, s, zb, C, acc);
  s.extra?.(g, s, zb, C, acc); // (an item's own ornament beyond the kit: r1b's mythic and divine ones)
  // the grade: a stone at the guard (Epic), motes along the blade (Legendary): the finish, never the outline
  if (gr >= 1) stone(g, 0, .024, gz, .012, acc);
  if (gr >= 2) motes(g, 5, s.w * 2.5 + .04, zb, zb + s.L, acc);
  return zb;
}

// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0122': { he: 'שן הנמל', es: 'Diente del Puerto' },
  'WPN-0123': { he: 'ניב האבק', es: 'Colmillo de Polvo' },
  'WPN-0124': { he: 'סהר המלח', es: 'Creciente de Sal' },
  'WPN-0125': { he: 'מחט הארד', es: 'Aguja de Bronce' },
  'WPN-0126': { he: 'אנקול הביצה', es: 'Garfio del Pantano' },
  'WPN-0127': { he: 'טופר הבז', es: 'Garra del Cernícalo' },
  'WPN-0128': { he: 'רטט האירוס', es: 'Escalofrío de Iris' },
  'WPN-0129': { he: 'נשיכת השועל', es: 'Mordida de Zorro' },
  'WPN-0130': { he: 'לחישת איתקה', es: 'Susurro de Ítaca' },
  'WPN-0131': { he: 'הנוצה השחורה', es: 'Pluma Negra' },
  'WPN-0132': { he: 'עוקץ הכסף', es: 'Aguijón de Plata' },
};

export const SPECS = {
  // fang-shaped punching dagger; red-sand bronze; twin tapering horn quillons; cyan: a katar, its fang bent back, horn quillons at its foot
  'WPN-0122': { kind: 'dagger', hilt: 'katar', guard: 'horns', gw: .07, blade: 'fang', L: .26, w: .05, pommel: 'none', pal: palx('redBronze'), acc: ACC.cyan },
  // claw gauntlet dagger; obsidian-veined iron; jagged basalt fractures; green: a knuckle plate on a cuff and three iron claws, green-veined
  'WPN-0123': { kind: 'dagger', hilt: 'gauntlet', guard: 'none', blade: 'claws', claws: 3, clawBend: -.07, L: .24, w: .02, pommel: 'none', pal: palx('obsidianIron'), acc: ACC.green, det: ['claws', 'jag'] },
  // twin-tooth crescent dirk; amber-caged electrum; suspended resin inclusions; red: a dirk curving forward, its point split in two teeth, resin beads in it
  'WPN-0124': { kind: 'dagger', hilt: 'wrap', guard: 'bar', gw: .05, blade: 'twinTooth', L: .3, w: .04, curve: .3, pommel: 'cap', pal: palx('electrum', { wrap: '#6a1a14' }), acc: ACC.red, det: ['inclusions'] },
  // flat leaf-bladed dagger; frost quartz alloy; forked crystalline teeth; violet: a broad flat leaf, forked quartz teeth for quillons
  'WPN-0125': { kind: 'dagger', hilt: 'wrap', guard: 'fork', gw: .045, blade: 'leaf', L: .28, w: .052, pommel: 'knob', pal: palx('frostQuartz', { wrap: '#4a2a6a' }), acc: ACC.violet, det: ['quartz'] },
  // split-serpent double-edge; rootbound verdigris; twisted vine-wire binding; gold: a wavy double edge forked at the point like a tongue, vine wire on the grip
  'WPN-0126': { kind: 'dagger', hilt: 'wrap', guard: 'bar', gw: .04, blade: 'serpent', L: .32, w: .036, pommel: 'spike', pal: palx('verdigris', { guard: '#b8902a' }), acc: ACC.gold, det: ['vine'] },
  // forked sai blade; marble-inlaid silver; Olympian column flute accents; black-gold: a sai, its round tine and two prongs, a fluted column grip
  'WPN-0127': { kind: 'dagger', hilt: 'sai', guard: 'sai', gw: .065, prong: .15, blade: 'sai', L: .36, w: .012, pommel: 'cap', pal: palx('marbleSilver', { guardL: '#e8e4dc', wrap: '#f2eee6', grip: '#2a2a34' }), acc: ACC['black-gold'], det: ['saiRod'] }, // (the flutes: its pale wrap bands, ridged like a column)
  // triangular shadow spike; smoked moonsteel; off-axis crescent cutouts; teal: a long wide-footed spike, two crescents cut in it off its axis, a teal glint
  'WPN-0128': { kind: 'dagger', hilt: 'wrap', guard: 'disc', gw: .035, blade: 'spike', L: .36, w: .05, pommel: 'knob', glow: true, pal: palx('moonsteel'), acc: ACC.teal, det: ['cutouts'] },
  // eclipsed crescent cutter; sapphire-fused alloy; floating triangular inset; prismatic: a crescent moon of a blade on a short grip, a triangle floating over it
  'WPN-0129': { kind: 'dagger', hilt: 'wrap', guard: 'bar', gw: .03, blade: 'eclipse', L: .26, w: .05, pommel: 'cap', glow: true, pal: palx('sapphire'), acc: ACC.prismatic, det: ['triangle'] },
  // kris-wave stiletto; bloodglass steel; red translucent channel; amber: a long narrow kris, waved to its point, a red channel down it, an amber pommel stone
  'WPN-0130': { kind: 'dagger', hilt: 'wrap', guard: 'bar', gw: .05, blade: 'kris', L: .38, w: .03, pommel: 'gem', glow: true, pal: palx('bloodglass'), acc: ACC.amber, det: ['channel'] },
  // bone grip push dagger; olivewood and celestial brass; an asymmetrical laurel thorn; blue: a T of bone across the fist, a broad short blade, a laurel thorn on one side
  'WPN-0131': { kind: 'dagger', hilt: 'push', boneGrip: true, guard: 'thorn', gw: .03, blade: 'push', L: .22, w: .05, pommel: 'none', pal: palx('oliveBrass', { edge: '#e8eef6', core: '#9aa8b8' }), acc: ACC.blue },
  // curved karambit ring knife; storm-nickel; zigzag bifurcated ridges; cyan: a claw-curved karambit with its finger ring, a forked zigzag ridge down it
  'WPN-0132': { kind: 'dagger', hilt: 'ring', guard: 'bar', gw: .03, blade: 'karambit', L: .24, w: .04, curve: .6, pommel: 'ring', pal: palx('stormNickel'), acc: ACC.cyan, det: ['zigzag'] },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => dagger(g, s)]));
