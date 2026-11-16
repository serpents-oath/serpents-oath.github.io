// WEAPONS 200, batch w1b (registry.js batches(): the warrior's one-handed swords, levels 120-280, the second 12 of 24). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"), as batch w1a. Levels 120-150 ornate, 170-220 mythic, 230-280
// divine: the higher the tier, the more the outline carries (wings, haloes, crowns, rings) and the more of the accent glows.
// This file also holds the WARRIOR family's helpers (the batches w2, w3a, w3b import them from here): blade outlines, guards and
// pommels the kit lacks (registered into kit.js's tables under 'wx_' names, so kit.js sword() and silKey() take them as their own:
// kit candidates), and EXTRAS: parts beyond the hilt and the blade (spec.x) that make a tier's silhouette.
import { KIT } from '../../weapons.js';
import { glowBall, motes } from '../../gearkit.js';
import { sword, centerOf, PROFILES, GUARDS, POMMELS, GLOW, ACC, grade } from '../kit.js';

const { box, tcyl, ball, cone, M, chain, seg, mirrorX, noOL, px, plate, arc, torusGeo, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;
export const BATCH = 'w1b';

// ------------------------------------------------------------------ the warrior family's helpers (shared by w2 / w3a / w3b)
// a palette from a material's words: edge, core, fuller, guard, guardL, grip, wrap
export const mp = (edge, core, fuller, guard, guardL, grip = '#2a1a12', wrap = '#16100a') => ({ edge, core, fuller, guard, guardL, grip, wrap });
// blade outlines the kit lacks (u: 0 base .. 1 tip; hw / hwL the half-widths in w, c the spine's bend in m)
const tp = (u, a = .8) => (u < a ? 1 : Math.max(.04, 1 - (u - a) / (1 - a)));
const W_PROFILES = {
  wx_storm: () => ({ hw: (u) => (1 + .25 * sin(u * PI * 7)) * tp(u, .84), c: (u) => .035 * (((u * 6) % 2) < 1 ? (u * 6) % 1 : 1 - (u * 6) % 1) }), // a lightning zigzag
  wx_bearded: () => ({ hw: (u) => (u < .32 ? 1 + 2.4 * sin(PI * u / .32) : 1) * tp(u, .84), hwL: (u) => tp(u, .84) }), // a beard down the edge near the hilt
  wx_tri: () => ({ hw: (u) => 2.1 * (1 - .92 * u) }), // a long triangle, widest at the hilt
  wx_hookcres: () => ({ hw: (u) => (.85 + .5 * sin(PI * u)) * tp(u, .8), hwL: (u) => (u > .72 && u < .86 ? 2.2 : .8) * tp(u, .9), c: (u) => .3 * sin(PI * u * .5) ** 2 }), // a crescent with a back hook
  wx_wave: () => ({ hw: (u) => 1.35 * tp(u, .84), c: (u) => .07 * sin(u * PI * 3) }), // a broad wave
  wx_flame: () => ({ hw: (u) => (1 + .28 * sin(u * PI * 10)) * tp(u, .88) }), // a flamberge
  wx_stepped: () => ({ hw: (u) => (u < .5 ? 1.35 : .85) * tp(u, .86), hwL: (u) => (u < .5 ? 1.35 : 1.1) * tp(u, .86) }), // two tones, a step half way
  wx_spade: () => ({ hw: (u) => (u < .55 ? .8 : 1.6 * sin(PI * Math.min(1, (u - .55) / .45 * .95 + .05))) * tp(u, .92) + (u < .55 ? 0 : .2) }), // a narrow neck, a spade head
  wx_hollow: () => ({ hw: (u) => 1.25 * tp(u, .82) }), // drawn with its open centre (extra 'hollow')
  wx_execution: () => ({ hw: (u) => 1.3 + .5 * u, hwL: (u) => 1.1 + .1 * u, square: true }), // a square end, no point (tip 'blunt')
  wx_claymore: () => ({ hw: (u) => 1.05 * tp(u, .8) }),
  wx_pole: () => ({ hw: (u) => (u < .55 ? .45 : 1.5 * sin(PI * (u - .55) / .45 * .9 + .1)) * tp(u, .94), c: (u) => (u < .55 ? 0 : .22 * ((u - .55) / .45) ** 1.5) }), // a long neck, a curved cleaver head
};
// a part built at the origin and then placed (x, z, a turn about y, a scale in its plane): one outline, one painted texture,
// however many times it is used (pxArms paints a flat part per outline)
const at = (g, mk, x, z, ry = 0, sx = 1, sz = sx) => { const n = g.children.length; mk(); for (let i = n; i < g.children.length; i++) { const m = g.children[i]; m.position.x += x; m.position.z += z; m.rotation.y += ry; m.scale.x *= sx; m.scale.z *= sz; } };
const mirror = (f) => f.map(([x, z]) => [-x, z]).reverse();
const FEATHER = [[0, -.07], [1, -.05], [1.06, .03], [.45, .19]], FEATHER_L = mirror(FEATHER); // (unit length along +x)
const LEAF = [[0, 0], [.03, .035], [.045, .005]], LEAF_L = mirror(LEAF);
// guards the kit lacks (g, gw, gz, C, acc?)
const W_GUARDS = {
  wx_mask: (g, gw, gz, C) => { // a death-mask crest over the cross: an oval face, two dark eye slots, a crack
    box(g, gw * 1.6, .045, .045, C.guard, 0, 0, gz);
    const f = arc(0, gz + .01, gw * .6, -PI * .1, PI * 1.1, 9); plate(g, [...f, [-gw * .35, gz - .07], [0, gz - .1], [gw * .35, gz - .07]], .05, C.guardL, C.guard, .01);
    for (const s of [-1, 1]) noOL(box(g, gw * .22, .06, .025, '#0a0a0c', s * gw * .22, 0, gz + .01, { noShadow: true }));
    seg(g, [gw * .1, .03, gz + .06], [-gw * .15, .03, gz - .07], .005, .004, '#0a0a0c', 3);
  },
  wx_crown: (g, gw, gz, C) => { box(g, gw * 1.7, .05, .05, C.guard, 0, 0, gz); for (let i = -2; i <= 2; i++) { const c = cone(g, .018, .06 + (2 - Math.abs(i)) * .03, C.guardL, i * gw * .38, 0, gz + .04 + (2 - Math.abs(i)) * .012, 4); c.rotation.x = HP; } },
  wx_eclipse: (g, gw, gz, C, acc) => { tcyl(g, gw * .75, gw * .75, .03, C.guard, 0, 0, gz, 14); const r = noOL(M(g, torusGeo(gw * .78, .012), acc, 0, 0, gz, GLOW)); r.rotation.x = HP; },
  wx_sun: (g, gw, gz, C) => { tcyl(g, gw * .45, gw * .45, .04, C.guard, 0, 0, gz, 10); for (let i = 0; i < 9; i++) { const a = PI * (1 + i / 8) + PI; const c = cone(g, .016, gw * .7, C.guardL, cos(a) * gw * .62, 0, gz + sin(a) * gw * .62, 4); c.rotation.set(0, 0, 0); c.lookAt(cos(a) * 9, 0, gz + sin(a) * 9); c.rotateX(HP); } },
  wx_greatwings: (g, gw, gz, C) => { // twin broad wings, five feathers each, swept up toward the tip (one feather outline, placed:
    // a shared outline keeps one painted texture for all ten)
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const a = .2 + i * .25, L = gw * (2.3 - i * .28);
      at(g, () => plate(g, s > 0 ? FEATHER : FEATHER_L, .035, i % 2 ? C.guardL : C.guard, null), s * gw * .2, gz - .01, s > 0 ? -a : a, L, L * 1.1);
    }
    ball(g, .04, C.guardL, 0, 0, gz, 0);
  },
  wx_crescentGuard: (g, gw, gz, C) => { const a = arc(0, gz - gw * .55, gw * 1.05, PI * .2, PI * .8, 8), b = arc(0, gz - gw * .55, gw * .8, PI * .8, PI * .2, 8); plate(g, [...a, ...b], .05, C.guard, C.guardL, .012); },
  wx_spikes: (g, gw, gz, C) => { // a hexagonal collar with spikes all round
    const c = tcyl(g, gw * .55, gw * .55, .07, C.guard, 0, 0, gz, 6); c.rotation.x = HP;
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, k = cone(g, .014, .07, C.guardL, cos(a) * gw * .6, sin(a) * gw * .6 * .6, gz, 4); k.rotation.set(0, 0, a - HP); }
  },
  wx_quillons: (g, gw, gz, C) => { for (const s of [-1, 1]) chain(g, [[0, 0, gz], [s * gw * .7, 0, gz + .03], [s * gw * 1.2, 0, gz + .12], [s * gw * 1.3, 0, gz + .22]], .028, .006, s > 0 ? C.guard : C.guardL, 4); ball(g, .036, C.guardL, 0, 0, gz, 0); },
  wx_flameRibs: (g, gw, gz, C, acc) => { box(g, gw * 1.3, .045, .05, C.guard, 0, 0, gz); for (let i = -2; i <= 2; i++) { const f = [[i * gw * .3 - .02, gz], [i * gw * .3 + .02, gz], [i * gw * .36, gz + .07 + (2 - Math.abs(i)) * .025]]; noOL(plate(g, f, .03, acc, null, .01, GLOW)); } },
  wx_laurel: (g, gw, gz, C) => { box(g, gw * 1.4, .04, .045, C.guard, 0, 0, gz); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) at(g, () => plate(g, s > 0 ? LEAF : LEAF_L, .025, C.guardL, null), s * gw * (.25 + i * .22), gz + .02 + i * .018); },
};
const W_POMMELS = {
  wx_prism: (g, pr, pz, C, acc) => { for (const d of [-1, 1]) { const c = cone(g, pr * .9, pr * 1.3, C.edge, 0, 0, pz - pr * .65 + d * pr * .65, 4); c.rotation.x = d > 0 ? HP : -HP; } glowBall(g, pr * .4, acc, 0, 0, pz - pr * .65); },
  wx_pearl: (g, pr, pz, C) => { ball(g, pr * .7, C.guard, 0, 0, pz + pr * .2, 0); ball(g, pr * 1.05, '#fff6fa', 0, 0, pz - pr * .8, 1); },
  wx_mace: (g, pr, pz, C) => { ball(g, pr * 1.1, C.guard, 0, 0, pz - pr * .4, 0); for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2, c = cone(g, pr * .3, pr * .9, C.guardL, cos(a) * pr * 1.1, 0, pz - pr * .4 + sin(a) * pr * 1.1, 4); c.rotation.z = -a + HP; } },
  wx_lion: (g, pr, pz, C) => { ball(g, pr * 1.1, C.guard, 0, 0, pz - pr * .3, 1); for (let i = 0; i < 7; i++) { const a = PI * (.9 + i / 6 * 1.2), c = cone(g, pr * .32, pr * .8, C.guardL, cos(a) * pr * 1.1, 0, pz - pr * .3 + sin(a) * pr * 1.1, 4); c.rotation.z = -a + HP; } },
  wx_tassel: (g, pr, pz, C, acc) => { ball(g, pr, C.guard, 0, 0, pz, 1); for (let i = -1; i <= 1; i++) px(box(g, .016, .01, .14, acc, i * .018, 0, pz - pr - .06, { noShadow: true }), 'cloth').rotation.y = i * .25; },
};
for (const [k, f] of Object.entries(W_PROFILES)) PROFILES[k] ||= f;
for (const [k, f] of Object.entries(W_GUARDS)) GUARDS[k] ||= f;
for (const [k, f] of Object.entries(W_POMMELS)) POMMELS[k] ||= f;

// EXTRAS (spec.x: [name, ...args]): parts beyond hilt and blade. f(g, s, zb, C, acc, ...args); zb the blade's first z
const along = (s, zb, u) => [centerOf(s)(u), zb + u * s.L];
export const EXTRAS = {
  // a ring in the blade's plane round the blade at u (a halo / an orbit), r its radius; glow when lit
  halo: (g, s, zb, C, acc, u = .1, r = .12, lit = 1) => { const [x, z] = along(s, zb, u), t = noOL(M(g, torusGeo(r, Math.max(.008, r * .07)), lit ? acc : C.guardL, x, 0, z, lit ? GLOW : undefined)); t.rotation.x = HP; },
  rings3: (g, s, zb, C, acc, u = .08) => { const [x, z] = along(s, zb, u); [.09, .13, .17].forEach((r, i) => { const t = noOL(M(g, torusGeo(r, .007), i === 1 ? acc : C.guardL, x, 0, z, i === 1 ? GLOW : undefined)); t.rotation.set(HP + (i - 1) * .35, 0, 0); }); },
  bolts: (g, s, zb, C, acc) => { const c = centerOf(s); let p = [c(.1), .022, zb + s.L * .1]; for (let i = 1; i <= 6; i++) { const u = .1 + i * .12, q = [c(u) + (i % 2 ? .6 : -.6) * s.w, .022, zb + s.L * u]; seg(g, p, q, .006, .006, acc, 3, GLOW); p = q; } },
  voids: (g, s, zb, C) => { const c = centerOf(s); for (let i = 0; i < 3; i++) { const u = .22 + i * .2, x = c(u), z = zb + s.L * u, d = s.w * .55; noOL(plate(g, [[x, z - d * 1.6], [x + d, z], [x, z + d * 1.6], [x - d, z]], s.w * .1 + .05, '#0c0610', null)); } },
  pearls: (g, s, zb, C) => { const c = centerOf(s); for (let i = 0; i < 5; i++) { const u = .12 + i * .17; ball(g, .012, '#fff6fa', c(u), .025, zb + s.L * u, 0); } },
  spiral: (g, s, zb, C, acc) => { const [x, z] = along(s, zb, .05); for (let i = 0; i < 3; i++) { const t = noOL(M(g, torusGeo(.03 + i * .022, .006, PI * 1.4), i ? C.guardL : acc, x, .03, z)); t.rotation.set(HP, 0, i * 1.7); } },
  pins: (g, s, zb, C, acc, n = 7) => { const c = centerOf(s); for (let i = 0; i < n; i++) { const u = .1 + ((i * .618) % 1) * .75; glowBall(g, .008, acc, c(u) + ((i * .37) % 1 - .5) * s.w * 1.2, .026, zb + s.L * u); } },
  facets: (g, s, zb, C, acc) => { const c = centerOf(s); for (let i = 0; i < 4; i++) { const u = .15 + i * .18, x = c(u), z = zb + s.L * u, d = s.w * .45; noOL(plate(g, [[x, z - d], [x + d * .8, z], [x, z + d], [x - d * .8, z]], s.w * .1 + .05, i % 2 ? acc : C.edge, null, .01, i % 2 ? GLOW : undefined)); } },
  veins: (g, s, zb, C, acc) => { const c = centerOf(s); for (let k = -1; k <= 1; k += 2) { let p = [c(.05), .024, zb + s.L * .05]; for (let i = 1; i <= 5; i++) { const u = .05 + i * .15, q = [c(u) + k * s.w * (.2 + .25 * (i % 2)), .024, zb + s.L * u]; seg(g, p, q, .004, .004, acc, 3, GLOW); p = q; } } },
  helix: (g, s, zb, C, acc) => { const c = centerOf(s), pts = []; for (let i = 0; i <= 14; i++) { const u = .04 + i * .065, a = i * 1.1; pts.push([c(u) + sin(a) * s.w * .55, cos(a) * .03, zb + s.L * u]); } chain(g, pts, .011, .006, acc, 4, GLOW); },
  stepped: (g, s, zb, C) => { const c = centerOf(s), R = [], L = []; for (let i = 0; i <= 10; i++) { const u = .08 + i * .07, x = c(u), z = zb + s.L * u, h = s.w * .45 * (1 - i / 14); R.push([x + h, z]); L.push([x - h, z]); } plate(g, [...R, ...L.reverse()], .026 + s.w * .1 + .03, C.fuller, C.guardL, .008); },
  runes: (g, s, zb, C, acc, n = 4) => { const c = centerOf(s); for (let i = 0; i < n; i++) { const u = .15 + i * .7 / n; noOL(px(box(g, .016, .05, .04, acc, c(u), 0, zb + s.L * u, GLOW), 'edge')).rotation.y = PI / 4; } },
  godrunes: (g, s, zb, C, acc) => { const [x, z] = along(s, zb, .45); for (const r of [.1, .16]) { const t = noOL(M(g, torusGeo(r, .006), acc, x, 0, z, GLOW)); t.rotation.x = HP; } EXTRAS.runes(g, s, zb, C, acc, 3); },
  crack: (g, s, zb, C, acc) => { const c = centerOf(s); for (let i = 0; i < 3; i++) { const u = .25 + i * .2; seg(g, [c(u) - s.w * .4, .024, zb + s.L * u], [c(u) + s.w * .35, .024, zb + s.L * (u + .06)], .005, .004, acc, 3, GLOW); } },
  hollow: (g, s, zb, C, acc, lit = 0) => { const c = centerOf(s), R = [], L = []; for (let i = 0; i <= 8; i++) { const u = .1 + i * .075, x = c(u), z = zb + s.L * u, h = s.w * .5 * (1 - (i / 8) ** 2 * .6); R.push([x + h, z]); L.push([x - h, z]); } noOL(plate(g, [...R, ...L.reverse()], .026 + s.w * .1 + .04, lit ? acc : '#08060a', null, .01, lit ? GLOW : undefined)); },
  crescents: (g, s, zb, C) => { const c = centerOf(s); for (let i = 0; i < 2; i++) { const u = .3 + i * .3, x = c(u) + (i ? -.3 : .3) * s.w, z = zb + s.L * u, r = s.w * .5; noOL(plate(g, [...arc(x, z, r, -HP, HP, 5), ...arc(x - r * .4, z, r * .8, HP, -HP, 5)], s.w * .1 + .05, '#0a0c12', null)); } },
  inset: (g, s, zb, C, acc) => { const [x, z] = along(s, zb, .35), d = s.w * .7; noOL(plate(g, [[x, z + d * 1.4], [x + d, z - d * .8], [x - d, z - d * .8]], s.w * .1 + .05, acc, null, .01, GLOW)); },
  wingfacets: (g, s, zb, C, acc) => { const c = centerOf(s); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const u = .12 + i * .1, x = c(u) + k * s.w * 1.05, z = zb + s.L * u, f = [[x, z], [x + k * s.w * .9, z + .05], [x, z + .07]]; plate(g, k > 0 ? f : f.slice().reverse(), .03, C.guardL, null); } },
  laurelfire: (g, s, zb, C, acc) => { const c = centerOf(s); for (let i = 0; i < 5; i++) { const u = .1 + i * .14, k = i % 2 ? 1 : -1; noOL(plate(g, [[c(u), zb + s.L * u], [c(u) + k * s.w * .5, zb + s.L * u + .03], [c(u) + k * s.w * .1, zb + s.L * u + .05]], s.w * .1 + .05, acc, null, .01, GLOW)); } },
  eye: (g, s, zb, C, acc) => { const [x, z] = along(s, zb, .3); noOL(plate(g, [[x - s.w * .7, z], [x, z + s.w * .5], [x + s.w * .9, z - .01], [x, z - s.w * .45]], s.w * .1 + .05, '#1a0608', null)); glowBall(g, s.w * .3, acc, x + s.w * .1, .03, z); },
  tusk: (g, s, zb, C) => { chain(g, [[0, 0, -.38], [.05, 0, -.46], [.11, 0, -.5], [.15, 0, -.46]], .024, .006, '#efe6cf', 5); },
  wings: (g, s, zb, C, acc, k = 1) => W_GUARDS.wx_greatwings(g, .16 * k, zb - .03, C),
  motes: (g, s, zb, C, acc, n = 5) => motes(g, n, s.w * 2.5 + .06, zb, zb + s.L, acc),
  sunhalo: (g, s, zb, C, acc) => { EXTRAS.halo(g, s, zb, C, acc, .02, .15, 1); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2, [x, z] = along(s, zb, .02); const c = cone(g, .012, .06, C.guardL, x + cos(a) * .19, 0, z + sin(a) * .19, 4); c.rotation.set(0, 0, 0); c.lookAt(x + cos(a) * 9, 0, z + sin(a) * 9); c.rotateX(HP); } },
  clouds: (g, s, zb, C) => { for (const k of [-1, 1]) for (let i = 0; i < 3; i++) ball(g, .03 + i * .006, '#eef2f6', k * (s.w * 1.4 + i * .03), 0, zb + .05 + i * .04, 0); },
};
// the warrior's builder: kit.js sword() and then the extras
export function wsword(g, s) { const zb = sword(g, s); for (const [n, ...a] of s.x || []) EXTRAS[n]?.(g, s, zb, s.pal, s.acc || ACC.gold, ...a); return zb; }

// ------------------------------------------------------------------ batch w1b
// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0016': { he: 'בוקע הסערה', es: 'Partetormentas' },
  'WPN-0017': { he: 'ניב זכוכית הדמדומים', es: 'Colmillo de Vidrio Crepuscular' },
  'WPN-0019': { he: 'נוקם הפנינה', es: 'Vindicador de Perla' },
  'WPN-0021': { he: 'משפט הכוכבים', es: 'Juicio Astral' },
  'WPN-0023': { he: 'מקונן הסטיקס', es: 'Doliente del Estigia' },
  'WPN-0025': { he: 'כתר המנסרה', es: 'Corona Prismática' },
  'WPN-0027': { he: 'גמול התהום', es: 'Desquite del Abismo' },
  'WPN-0028': { he: 'דפנה בליקוי', es: 'Laurel Eclipsado' },
  'WPN-0029': { he: 'הסליל התת־ארצי', es: 'Espiral Ctónica' },
  'WPN-0030': { he: 'תשובתו האחרונה של השחר', es: 'La Última Respuesta del Alba' },
  'WPN-0031': { he: 'ריבון האתר', es: 'Soberano del Éter' },
  'WPN-0032': { he: 'להב האולימפוס האחרון', es: 'Hoja del Olimpo Final' },
};

export const SPECS = {
  // "hooked crescent axe" -> a sword: a lightning-bent blade, split at the point; storm-nickel; zigzag bifurcated ridges; gold
  'WPN-0016': { kind: 'sword1', blade: 'wx_storm', tip: 'split', edge: 'jagged', L: .84, w: .05, guard: 'horns', gw: .1, pommel: 'spike', fuller: false,
    pal: mp('#e8f0f4', '#8a96a8', '#4a5468', '#5a6478', '#dfe6ee', '#1e2433', '#d8b040'), acc: ACC.gold, x: [['bolts']] },
  // bird-wing parrying sword; orchid-black crystal; three negative-space voids; black-gold
  'WPN-0017': { kind: 'sword1', blade: 'broad', edge: 'notch', L: .74, w: .056, guard: 'wing', gw: .15, pommel: 'crescent', fuller: false,
    pal: mp('#d8b0ff', '#2a1438', '#140820', '#1a1020', '#e8b840', '#140a18', '#e8b840'), acc: ACC['black-gold'], x: [['voids']] },
  // "triangular bearded axe" -> a sword with an axe's beard down its edge by the hilt; tidepearl mother-of-pearl; shell spiral, pearl pins; prismatic
  'WPN-0019': { kind: 'sword1', blade: 'wx_bearded', L: .76, w: .046, guard: 'shell', gw: .1, pommel: 'wx_pearl', fl: .7,
    pal: mp('#fff8f0', '#e8dcec', '#b8a8c8', '#c8b8d8', '#fff4ff', '#3a3048', '#e8e0f0'), acc: ACC.prismatic, x: [['pearls'], ['spiral']] },
  // "three-pronged war-axe" -> a sword whose point forks in three; starshard iridium; three concentric orbital rings; blue
  'WPN-0021': { kind: 'sword1', blade: 'straight', tip: 'trident', L: .86, w: .055, guard: 'cross', gw: .12, pommel: 'gem',
    pal: mp('#f0f4ff', '#4a5aa0', '#2a3270', '#8a96c8', '#e8eeff', '#141a3a', '#8aa8ff'), acc: ACC.blue, x: [['rings3'], ['pins', 5]] },
  // split-tip kopis -> clipped, a death mask for a guard; underworld glass; a broken death-mask crest; green
  'WPN-0023': { kind: 'sword1', blade: 'kopis', tip: 'clip', edge: 'scallop', L: .8, w: .054, curve: .05, guard: 'wx_mask', gw: .11, pommel: 'ring', fuller: false,
    pal: mp('#b8ffd0', '#1a3a2a', '#0a2014', '#2a2a30', '#8aa890', '#101412', '#3a6a4a'), acc: ACC.green, x: [['crack']] },
  // straight needle gladius -> a crowned needle; diamond-edged celestial steel; split mirror facets; violet
  'WPN-0025': { kind: 'sword1', blade: 'gladius', tip: 'split', L: .84, w: .07, guard: 'wx_crown', gw: .12, pommel: 'wx_prism', fuller: false,
    pal: mp('#ffffff', '#c8d0f0', '#8890d0', '#d8c8ff', '#ffffff', '#2a2050', '#b06aff'), acc: ACC.violet, x: [['facets']] },
  // broad cleaver with crescent bevel; void amberwood; suspended gold veins; black-gold
  'WPN-0027': { kind: 'sword1', blade: 'cleaver', tip: 'blunt', L: .7, w: .05, curve: -.05, guard: 'wx_crescentGuard', gw: .12, pommel: 'disc', fuller: false,
    pal: mp('#ffd890', '#8a4a20', '#3a1a0a', '#2a1a10', '#e8b840', '#2a1408', '#e8b840'), acc: ACC['black-gold'], x: [['veins'], ['crescents']] },
  // "hooked crescent axe" -> a crescent with a back hook; nightfall starlight metal; a star map of pinholes; teal (divine: an eclipse guard)
  'WPN-0028': { kind: 'sword1', blade: 'wx_hookcres', L: .86, w: .05, guard: 'wx_eclipse', gw: .13, pommel: 'crescent', fuller: false,
    pal: mp('#cfe8ff', '#141a30', '#0a0e1e', '#1a2038', '#9fe8e0', '#0a0e1a', '#3ae0c0'), acc: ACC.teal, x: [['pins', 9], ['motes', 4]] },
  // bird-wing parrying sword; chaos-veined adamas; a serpentine helix spine; prismatic (divine: great wings)
  'WPN-0029': { kind: 'sword1', blade: 'straight', L: .9, w: .045, guard: 'wx_greatwings', gw: .14, pommel: 'knot', fuller: false,
    pal: mp('#ffe8ff', '#3a1a4a', '#ff4ab0', '#2a1a3a', '#f4f0ff', '#1a0a24', '#b06aff'), acc: ACC.prismatic, x: [['helix']] },
  // reverse-curved falcata; dawn-etched adamantine; a double-layer stepped blade; amber (divine: a sunburst guard, a lit edge)
  'WPN-0030': { kind: 'sword1', blade: 'falcata', L: .84, w: .062, guard: 'wx_sun', gw: .13, pommel: 'gem', fuller: false, edgeGlow: true,
    pal: mp('#fff4d8', '#ffb860', '#e8783a', '#e8b840', '#fff4c0', '#5a2a14', '#ffd84a'), acc: ACC.amber, x: [['stepped'], ['motes', 4]] },
  // "triangular bearded axe" -> a long triangle; Aetherion star-forged glass; concentric god-runes; blue (divine: a lit core)
  'WPN-0031': { kind: 'sword1', blade: 'wx_tri', L: .8, w: .066, guard: 'scroll', gw: .12, pommel: 'shard', fuller: false, coreGlow: true,
    pal: mp('#e8f8ff', '#5aa8ff', '#2a5ad0', '#c8d8f0', '#ffffff', '#1a2a5a', '#e8f4ff'), acc: ACC.blue, x: [['godrunes'], ['clouds'], ['halo', .2, .21, 1]] },
  // forward-kukri sickle sword; Olympian throne-metal; twin broad celestial wings; cyan (divine: wings, a halo, a lit edge)
  'WPN-0032': { kind: 'sword1', blade: 'sickle', L: .9, w: .056, guard: 'wx_laurel', gw: .12, pommel: 'wx_lion', fuller: false, edgeGlow: true,
    pal: mp('#ffffff', '#e8d8a0', '#ffd84a', '#e8b840', '#fff4c0', '#3a1a5a', '#5ff0ff'), acc: ACC.cyan, x: [['wings', 1.15], ['halo', .5, .2, 1], ['motes', 5]] },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => wsword(g, s)]));
void grade; void mirrorX;
