// WEAPONS 200, phase 2 (Roy 16.11; the coordinator's decisions 16.11: "the category wins; redesign the silhouette to fit (a sword is a
// sword). All 200 silhouettes distinct: derive each from its own visual_identity, vary guard, blade profile, pommel, proportions,
// accent"). The MODEL RECIPE's shared kit: parametric builders on the game's own modelling kit (weapons.js KIT: the same primitives,
// cached palette materials and pixel dressing as every weapon), so a WPN model is drawn like any held weapon: merged into her rig
// (rigbatch.js), no texture of its own, no light, no per-frame work. A batch file (models/<batch>.js) describes each item as a SPEC
// (plain data) and builds it with these functions; it may add builders of its own in its own file, never here.
// Weapon space (weapons.js): grip at the origin, +z toward the tip, x across the blade, y its thickness.
//
// A SPEC (one-handed / two-handed sword, the first batch's kind; other kinds add their own keys in their batch file):
//   kind    'sword1' | 'sword2'
//   L, w    blade length (m) and base half-width; grip [z0, z1, r]
//   blade   a profile of PROFILES (the outline: the silhouette's heart); curve: the spine's bend (+x forward, -x back)
//   tip     'point' | 'split' | 'trident' | 'hook' | 'blunt' (what the last tenth of the blade does)
//   edge    'plain' | 'scallop' | 'jagged' | 'notch' | 'teeth' (the cutting edge's outline)
//   guard   a GUARDS key, gw its half-width; pommel a POMMELS key, pr its radius
//   pal     { edge, core, fuller, guard, guardL, grip, wrap } (the material, from the item's primary_material), acc (accent_color)
//   det     the item's own detail (shape_detail): DETAILS keys, e.g. ['hammer', 'knot']
// silKey(spec) is the outline signature (everything that changes the silhouette, not the colours): tests/weapons200_models.mjs holds
// every pair of items to a different key AND a different 32 px mask.
import { KIT, BUILD_CTX } from '../weapons.js';
import { gem, glowBall, motes } from '../gearkit.js';

const { THREE, pivot, box, tcyl, ball, cone, M, flat, rod, band, seg, chain, mirrorX, noOL, px, blade, plate, arc, grip, torusGeo, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;
export const GLOW = { basic: true, noShadow: true };
export const grade = () => BUILD_CTX.item?.grade | 0; // 0 NORMAL, 1 EPIC, 2 LEGENDARY (the grade being built)

// ------------------------------------------------------------------ palettes (primary_material -> colours; accent_color -> glow)
export const ACC = { blue: '#4aa8ff', cyan: '#5ff0ff', green: '#5adf6a', red: '#ff4a3a', violet: '#b06aff', gold: '#ffd84a', 'black-gold': '#e8b840',
  teal: '#3ae0c0', prismatic: '#e8f4ff', amber: '#ffb23a', white: '#f4f8ff', orange: '#ff8a2a', pink: '#ff7ab8', silver: '#dfe8f4', purple: '#9a5aff' };
// a material palette: m(edge, core, fuller, guard, guardL, grip, wrap)
const m = (edge, core, fuller, guard, guardL, grip = '#3a2618', wrap = '#24170f') => ({ edge, core, fuller, guard, guardL, grip, wrap });
export const MAT = {
  bronze: m('#f4cc7c', '#c08436', '#8a5a24', '#8a5a24', '#f4cc7c'),
  copperPatina: m('#9fe0cc', '#c87a4a', '#4a9a86', '#3e8a78', '#9fe0cc', '#2a3a3a', '#16222a'),
  wroughtIron: m('#9aa0aa', '#3a3a40', '#26262c', '#2c2a30', '#6a6a72', '#2a1a14', '#14100c'),
  meteoric: m('#c8ccd6', '#52525e', '#30303a', '#e6dcc4', '#fff6e4', '#e6dcc4', '#9a8a6a'),
  shellSteel: m('#f2eef8', '#b8b4cc', '#8a84a8', '#d8c8e8', '#fff4ff', '#4a3a5a', '#2a2036'),
  redBronze: m('#ffc890', '#c0603a', '#8a3a20', '#9a4a2a', '#ffb070', '#4a2014', '#2a100a'),
  obsidianIron: m('#8a7aa0', '#26222e', '#141018', '#1a1820', '#e8b840', '#141018', '#08060c'),
  electrum: m('#fff0b0', '#d8c070', '#a89040', '#c8a040', '#ffe8a0', '#3a2a14', '#1e140a'),
  frostQuartz: m('#f0fbff', '#9ad8f0', '#5aa8d0', '#6aa0c0', '#e8f8ff', '#2a3a4a', '#18242e'),
  verdigris: m('#bff0c8', '#4a9a6a', '#2a6a44', '#3a6a3a', '#9ad86a', '#3a2a14', '#5a8a2a'),
  marbleSilver: m('#ffffff', '#d6dce6', '#9aa6b8', '#eeeae2', '#ffffff', '#3a4a6a', '#1e2a44'),
  bloodglass: m('#ffd0d0', '#8a1a20', '#4a0a10', '#3a1418', '#c83a3a', '#2a0c0e', '#140406'),
  steel: m('#eef2f6', '#aab3c0', '#76808e', '#6a727e', '#cfd6e0', '#2e2218', '#18110c'),
  gold: m('#ffe490', '#e8b840', '#a8781e', '#a8781e', '#ffe490', '#5a1a14', '#2a0c08'),
};
export const pal = (base, over = {}) => ({ ...(MAT[base] || MAT.steel), ...over });

// ------------------------------------------------------------------ blade outlines (u: 0 base .. 1 tip)
// each returns { hw(u), hwL(u)?, c(u)? } for prof(): the right / left half-widths and the spine's sideways bend
const tp = (u, a = .8) => (u < a ? 1 : Math.max(.04, 1 - (u - a) / (1 - a)));
export const PROFILES = {
  needle: () => ({ hw: (u) => .62 * (1 - .82 * u) }), // straight, a long even taper to a needle point
  leaf: () => ({ hw: (u) => (.7 + .9 * sin(PI * Math.min(1, u * 1.08))) * tp(u, .78) }), // waisted near the hilt, swelling at two thirds
  straight: () => ({ hw: (u) => tp(u, .86) }),
  broad: () => ({ hw: (u) => 1.7 * (1 - .15 * u) * tp(u, .82) }),
  cleaver: () => ({ hw: (u) => 1.5 + .35 * u, hwL: (u) => 1.1, square: true }), // a square spine and a widening edge (tip drawn by tip())
  rapier: () => ({ hw: (u) => .45 * (1 - .5 * u) }),
  kopis: () => ({ hw: (u) => (.6 + 1.25 * u ** .8) * tp(u, .86), hwL: (u) => .5 * (.6 + 1.25 * u ** .8) * tp(u, .86), c: (u) => .16 * u * u }),
  falcata: () => ({ hw: (u) => (.55 + 1.4 * u ** 1.4) * tp(u, .84), hwL: (u) => .55 * tp(u, .84), c: (u) => .2 * u * u - .06 * u }),
  sickle: () => ({ hw: (u) => (.7 + 1.1 * sin(PI * u)) * tp(u, .8), hwL: (u) => .6 * tp(u, .8), c: (u) => (u < .4 ? 0 : .38 * (u - .4) ** 1.4) }), // forward kukri: a bent belly
  crescent: () => ({ hw: (u) => (.9 + .4 * sin(PI * u)) * tp(u, .84), c: (u) => .34 * sin(PI * u * .5) ** 2 }), // a long even arc
  khopesh: () => ({ hw: (u) => (u < .45 ? .7 : 1.1) * tp(u, .97), c: (u) => (u < .45 ? 0 : -.55 * (u - .45) ** 1.6) }), // straight, then hooked back
  gladius: () => ({ hw: (u) => 1.1 * (1 + .08 * u) * tp(u, .62) }),
};
// a closed outline of a profile (len, z0, w); n samples
export const centerOf = (spec) => { const P = PROFILES[spec.blade](spec); return (u) => (P.c ? P.c(u) : 0) + (spec.curve || 0) * u * u; };
export function bladePts(spec, z0) {
  const P = PROFILES[spec.blade](spec), w = spec.w, L = spec.L, n = spec.n || (spec.edge && spec.edge !== 'plain' ? 28 : 16);
  const c = centerOf(spec);
  const R = [], Lf = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n * .94, z = z0 + u * L, cx = c(u);
    let hr = Math.max(.004, w * P.hw(u)), hl = Math.max(.004, w * (P.hwL || P.hw)(u));
    hr *= edgeMul(spec.edge, u, i);
    R.push([cx + hr, z]); Lf.push([cx - hl, z]);
  }
  const tipPts = tipOf(spec, c(.97), z0 + L * .94, z0 + L, w, R[R.length - 1][0] - c(.94), Lf[Lf.length - 1][0] - c(.94));
  return [...R, ...tipPts, ...Lf.reverse()];
}
// the cutting edge's outline (the right side)
function edgeMul(edge, u, i) {
  if (edge === 'scallop') return u < .08 || u > .86 ? 1 : 1 - .32 * Math.abs(sin(u * PI * 6));
  if (edge === 'jagged') return u < .1 || u > .88 ? 1 : 1 + (i % 3 === 1 ? .35 : i % 3 === 2 ? -.12 : 0);
  if (edge === 'notch') return u > .3 && u < .38 ? .45 : 1;
  if (edge === 'teeth') return u < .12 || u > .9 ? 1 : 1 + (i % 2 ? .45 : 0);
  return 1;
}
// the tip: points between the right edge's end and the left edge's end
function tipOf(spec, cx, z94, zL, w, r94, l94) {
  const t = spec.tip || 'point';
  if (t === 'split') return [[cx + Math.max(r94, w * .5), zL + .03], [cx + w * .08, z94 - .05], [cx - w * .08, z94 - .05], [cx + Math.min(l94, -w * .5), zL + .03]];
  if (t === 'trident') return [[cx + w * 1.25, zL + .05], [cx + w * .45, z94], [cx, zL + .1], [cx - w * .45, z94], [cx - w * 1.25, zL + .05]];
  if (t === 'hook') return [[cx + r94 * 1.1, zL], [cx + l94 * .2, zL + .02], [cx + l94 * 1.9, z94 - .03], [cx + l94 * 1.2, z94 - .05]];
  if (t === 'blunt') return [[cx + r94, zL - .01], [cx + l94, zL]];
  if (t === 'clip') return [[cx + r94 * .3, zL], [cx + l94 * .7, z94 + (zL - z94) * .4]];
  return [[cx, zL]];
}

// ------------------------------------------------------------------ guards (gz: the guard's z; gw: its half-width)
export const GUARDS = {
  disc: (g, gw, gz, C) => { const d = tcyl(g, gw, gw, .05, C.guard, 0, 0, gz, 12); d.rotation.x = HP; },
  cross: (g, gw, gz, C) => { box(g, gw * 2, .05, .055, C.guard, 0, 0, gz); for (const s of [-1, 1]) ball(g, .03, C.guardL, s * gw, 0, gz, 0); },
  chipped: (g, gw, gz, C) => { // a scarred cross: uneven arms, a bite out of one
    plate(g, [[-gw * 1.05, gz - .028], [-gw * .2, gz - .03], [gw * .25, gz - .022], [gw * .55, gz - .03], [gw * .62, gz + .005], [gw * .82, gz - .01], [gw * .9, gz + .03], [-gw * .7, gz + .032], [-gw * 1.1, gz + .01]], .05, C.guard, C.guardL, .012);
  },
  shell: (g, gw, gz, C) => { // a scallop-shell cup over the hand
    const pts = [[0, gz - .05]]; for (let i = 0; i <= 8; i++) { const a = PI * (.08 + .84 * i / 8); pts.push([cos(a) * gw * 1.2, gz + sin(a) * gw * .55 - .02]); }
    plate(g, pts, .045, C.guard, C.guardL, .012);
    for (let i = 1; i < 6; i++) { const a = PI * (.12 + .76 * i / 6); seg(g, [0, .03, gz - .04], [cos(a) * gw * 1.1, .03, gz + sin(a) * gw * .5 - .02], .006, .004, C.guardL, 4); }
  },
  cup: (g, gw, gz, C) => { // a full cup and a knuckle bow down to the pommel
    const c = tcyl(g, gw * .95, gw * .45, .09, C.guard, 0, 0, gz - .02, 12); c.rotation.x = HP;
    chain(g, [[gw * .9, 0, gz - .03], [gw * .95, 0, gz - .14], [gw * .55, 0, -.13]], .012, .01, C.guardL, 5);
  },
  wing: (g, gw, gz, C) => { // a bird's wings swept toward the tip
    for (const s of [-1, 1]) { const f = [[.02, gz - .02], [gw * .5, gz - .04], [gw * 1.1, gz + .02], [gw * 1.35, gz + .14], [gw * 1.0, gz + .07], [gw * .8, gz + .11], [gw * .55, gz + .05], [gw * .3, gz + .07], [.02, gz + .04]]; plate(g, s > 0 ? f : mirrorX(f), .045, C.guard, C.guardL, .012); }
    ball(g, .034, C.guardL, 0, 0, gz + .01, 0);
  },
  horns: (g, gw, gz, C) => { box(g, gw * 1.1, .05, .05, C.guard, 0, 0, gz); for (const s of [-1, 1]) chain(g, [[s * gw * .5, 0, gz], [s * gw * .95, 0, gz + .04], [s * gw * 1.1, 0, gz + .19]], .026, .005, C.guardL, 4); },
  hornsBack: (g, gw, gz, C) => { box(g, gw * 1.1, .05, .05, C.guard, 0, 0, gz); for (const s of [-1, 1]) chain(g, [[s * gw * .5, 0, gz], [s * gw * 1.0, 0, gz - .03], [s * gw * 1.15, 0, gz - .17]], .026, .005, C.guardL, 4); },
  bar: (g, gw, gz, C) => { box(g, gw * 1.5, .04, .04, C.guard, 0, 0, gz); },
  scroll: (g, gw, gz, C) => { // an Ionic capital: a bar and a volute at each end
    box(g, gw * 1.7, .05, .05, C.guard, 0, 0, gz);
    for (const s of [-1, 1]) { const t = M(g, torusGeo(.032, .012), C.guardL, s * gw * .9, 0, gz - .01); t.rotation.x = HP; t.castShadow = true; }
  },
  thorn: (g, gw, gz, C) => { // a twisted bar and thorns toward the tip
    box(g, gw * 1.6, .045, .045, C.guard, 0, 0, gz);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const c = cone(g, .016, .08, C.guardL, s * gw * (.35 + i * .4), 0, gz + .045, 4); c.rotation.x = HP; c.rotation.z = -s * (.3 + i * .25); }
  },
  claw: (g, gw, gz, C) => { const h = [[0, gz - .02], [gw * .7, gz - .02], [gw * 1.15, gz - .13], [gw * .95, gz - .11], [gw * .55, gz + .035], [0, gz + .035]]; plate(g, [...h, ...mirrorX(h)], .045, C.guard, C.guardL, .012); },
  fang: (g, gw, gz, C) => { // two down-turned frost fangs
    box(g, gw * 1.2, .045, .05, C.guard, 0, 0, gz);
    for (const s of [-1, 1]) { const c = cone(g, .026, .12, C.guardL, s * gw * .8, 0, gz - .06, 4); c.rotation.x = -HP; c.rotation.z = s * .35; }
  },
};
// ------------------------------------------------------------------ pommels (pz: the pommel's z, pr its radius)
export const POMMELS = {
  ball: (g, pr, pz, C) => ball(g, pr, C.guard, 0, 0, pz, 1),
  disc: (g, pr, pz, C) => tcyl(g, pr * 1.15, pr * 1.15, pr * .75, C.guard, 0, 0, pz, 12), // (a wheel in the blade's plane)
  ring: (g, pr, pz, C) => { const t = M(g, torusGeo(pr * .8, pr * .28), C.guard, 0, 0, pz - pr * .4); t.rotation.x = HP; t.castShadow = true; },
  knot: (g, pr, pz, C) => { for (const a of [0, HP]) { const t = M(g, torusGeo(pr * .7, pr * .26), C.guardL, 0, 0, pz - pr * .3); t.rotation.set(HP, a, 0); t.castShadow = true; } },
  spike: (g, pr, pz, C) => { ball(g, pr * .9, C.guard, 0, 0, pz, 0); const c = cone(g, pr * .7, pr * 2.4, C.guardL, 0, 0, pz - pr * 1.5, 5); c.rotation.x = -HP; },
  tusk: (g, pr, pz, C) => { ball(g, pr * .8, C.guard, 0, 0, pz, 0); chain(g, [[0, 0, pz - pr * .4], [pr * .6, 0, pz - pr * 1.6], [pr * 1.8, 0, pz - pr * 2.3]], pr * .55, pr * .12, C.guardL, 5); },
  fish: (g, pr, pz, C) => { const f = [[0, pz + pr * .5], [pr * .5, pz - pr * .2], [pr * 1.5, pz - pr * 1.4], [pr * .3, pz - pr * .9], [0, pz - pr * 1.1]]; plate(g, [...f, ...mirrorX(f)], .04, C.guard, C.guardL, .01); },
  crescent: (g, pr, pz, C) => { const a = arc(0, pz + pr * .6, pr * 1.5, PI * 1.15, PI * 1.85, 7), b = arc(0, pz + pr * .9, pr * 1.0, PI * 1.85, PI * 1.15, 7); plate(g, [...a, ...b], .04, C.guard, C.guardL, .01); },
  gem: (g, pr, pz, C, acc) => { ball(g, pr * .9, C.guard, 0, 0, pz, 0); glowBall(g, pr * .62, acc, 0, 0, pz - pr * .75); },
  column: (g, pr, pz, C) => { const d = tcyl(g, pr * 1.2, pr * .9, pr * .9, C.guardL, 0, 0, pz, 8); d.rotation.x = HP; box(g, pr * 2.4, pr * 1.1, pr * .5, C.guard, 0, 0, pz - pr * .65); },
  shard: (g, pr, pz, C, acc) => { for (const s of [-1, 0, 1]) { const c = cone(g, pr * .45, pr * (s ? 1.6 : 2.4), C.edge, s * pr * .5, 0, pz - pr * .6, 4); c.rotation.x = -HP; c.rotation.z = s * .4; } },
};

// ------------------------------------------------------------------ details along the blade (shape_detail): small, never the outline
export const DETAILS = {
  hammer: (g, s, z0, C) => { for (let i = 0; i < 3; i++) px(box(g, s.w * (1.1 - i * .25), .036 + s.w * .1, .018, C.fuller, 0, 0, z0 + s.L * (.18 + i * .16), { noShadow: true }), 'fuller'); },
  knot: (g, s, z0, C) => { for (let i = 0; i < 3; i++) px(band(g, s.grip?.[2] * 1.15 || .035, (s.grip?.[0] ?? -.1) + .04 + i * .07, .016, C.guardL, { noShadow: true }), 'band'); },
  channel: (g, s, z0, C, acc) => { const c = centerOf(s), pts = []; for (let i = 0; i <= 6; i++) { const u = .08 + i * .12; pts.push([c(u), .02 + s.w * .06, z0 + u * s.L]); } chain(g, pts, Math.max(.007, s.w * .2), .005, acc, 4, GLOW); },
  inclusions: (g, s, z0, C, acc) => { for (let i = 0; i < 4; i++) glowBall(g, .013, acc, (i % 2 ? .4 : -.2) * s.w, .02, z0 + s.L * (.2 + i * .15)); },
  vine: (g, s, z0, C) => { for (let i = 0; i < 6; i++) { const a = i * 1.3, z = z0 + .02 + i * .028; ball(g, .012, C.wrap, cos(a) * s.w * .8, sin(a) * .02, z, 0); } },
  flutes: (g, s, z0, C) => { const [g0, g1, r] = s.grip || [-.1, .13, .03]; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; px(box(g, .008, .008, g1 - g0 - .02, C.guardL, cos(a) * r * 1.02, sin(a) * r * 1.02, (g0 + g1) / 2, { noShadow: true }), 'band'); } },
  fractures: (g, s, z0, C, acc) => { for (let i = 0; i < 3; i++) { const z = z0 + s.L * (.2 + i * .22); seg(g, [-s.w * .3, .022, z], [s.w * .25, .022, z + .07], .005, .004, acc, 3, GLOW); } },
  teeth: (g, s, z0, C) => { for (let i = 0; i < 3; i++) { const c = px(cone(g, .015, .06, C.edge, -s.w * 1.05, 0, z0 + s.L * (.25 + i * .18), 4), 'edge'); c.rotation.z = HP; } },
  tusk: () => {}, // (the tusk is the pommel's)
};

// the outline signature: what changes the silhouette (not the colours, not the detail marks)
export const silKey = (s) => [s.kind, s.blade, s.tip || 'point', s.edge || 'plain', s.guard, s.pommel, Math.round(s.L * 20), Math.round(s.w * 200), Math.round((s.curve || 0) * 20), Math.round((s.gw || 0) * 50)].join('|');

// ------------------------------------------------------------------ the sword (one- and two-handed)
const SWORD = { sword1: { grip: [-.1, .13, .03], gw: .1 }, sword2: { grip: [-.34, .2, .034], gw: .16, two: 1 } };
export function sword(g, s) {
  const K = SWORD[s.kind] || SWORD.sword1, C = s.pal, acc = s.acc || ACC.gold, gr = grade();
  const [g0, g1, r] = s.grip || K.grip, gz = g1 + .022, gw = s.gw ?? K.gw;
  grip(g, g0, g1, r, C.grip, C.wrap, K.two ? 5 : 3); g.userData.hilt = [g0, g1];
  const pr = s.pr ?? r * 1.5; (POMMELS[s.pommel] || POMMELS.ball)(g, pr, g0 - pr * .7, C, acc);
  (GUARDS[s.guard] || GUARDS.cross)(g, gw, gz, C);
  const z0 = gz + .03;
  if (s.ricasso) { px(rod(g, s.w * .55, s.w * .55, z0 - .01, z0 + s.ricasso, C.core, 6), 'core'); }
  const zb = z0 + (s.ricasso || 0);
  blade(g, bladePts(s, zb), C.edge, C.core, { inset: Math.min(.03, s.w * .3), t: .026 + s.w * .1, edgeGlow: !!s.edgeGlow, coreGlow: !!s.coreGlow,
    fuller: s.fuller === false ? null : [C.fuller, zb + .05, zb + s.L * (s.fl ?? .6), Math.max(.01, s.w * .24)] });
  for (const d of s.det || []) DETAILS[d]?.(g, s, zb, C, acc);
  // the grade: a gem at the guard (Epic), a bright edge line and motes (Legendary): the finish, never the outline
  if (gr >= 1) gem(g, 0, .034, gz, .014, acc, C.guard);
  if (gr >= 2) motes(g, 6, s.w * 2.5 + .05, zb, zb + s.L, acc);
  return zb;
}

// ------------------------------------------------------------------ the wizard's new off hands (rules.js NEW_CATS orb / book)
// Built in the left hand's space (jobmodels.js MOUNT.focus: online.js mounts them so), makeShield's pivots undone as jobmodels.js
// focus() does. Named nodes move in play (play.js): 'w200orb' circles the hand, each 'w200page' turns. o: { color, cover, acc }.
// Until an item has its own recipe these are its placeholder (online.js), coloured by its accent.
function unshield(F) {
  const root = F.parent?.parent; root?.updateMatrixWorld(true);
  const p = new THREE.Group(); F.add(p);
  if (root) { const inv = new THREE.Matrix4().copy(F.matrixWorld).invert().multiply(root.matrixWorld); p.applyMatrix4(inv); }
  return p;
}
export function orbOff(F, o = {}) {
  const g = unshield(F), c = pivot(g, 0, -.02, .12); c.name = 'w200orb';
  glowBall(c, .055, o.color || '#9ff0ff', 0, 0, 0);
  const r = noOL(M(c, torusGeo(.075, .007), o.ring || '#dfe8f4', 0, 0, 0)); r.rotation.x = .6;
  if (grade() >= 1) { const r2 = noOL(M(c, torusGeo(.09, .005), o.acc || '#ffd84a', 0, 0, 0)); r2.rotation.set(-.5, .8, 0); }
  if (grade() >= 2) motes(c, 4, .1, -.04, .04, o.color || '#9ff0ff');
  return g;
}
export function bookOff(F, o = {}) {
  const g = unshield(F), b = pivot(g, 0, -.04, .14);
  px(box(b, .18, .02, .22, o.cover || '#5a2a1a', 0, -.012, 0), 'leather'); // the open covers, lying flat over the hand
  px(box(b, .17, .016, .2, '#efe6cf', 0, .004, 0), 'cloth'); // the pages under the turning ones
  px(box(b, .014, .03, .22, o.acc || '#ffd84a', 0, 0, 0), 'band'); // the spine
  for (let i = 0; i < 3; i++) { const h = pivot(b, 0, .014 + i * .002, 0); h.name = 'w200page'; noOL(box(h, .08, .004, .19, '#f6efdc', .04, 0, 0, { noShadow: true })); } // (hinged at the spine: z rotation turns it)
  glowBall(b, .014, o.color || '#ffd84a', 0, .03, .1);
  if (grade() >= 1) gem(b, 0, -.02, -.11, .012, o.acc || '#ffd84a', null);
  if (grade() >= 2) motes(b, 4, .12, -.06, .06, o.color || '#ffd84a');
  return g;
}
