// Weapon looks, part 2 (Roy 09.11, SUPER CRITICAL; docs/weapons/): the procedural weapon models. weaponlooks_data.js picks the PARTS of
// an item's look (style, guard, pommel, ornament, material, size) from its level, grade and a stable key; this file builds them from the
// modelling kit (weapons.js KIT), so they take the pixel-art dressing, the outline and the grade's glow like every other model.
// makeWeapon (weapons.js) asks LOOKS.pick(w) first, so the SAME builder draws the inventory / shop / tooltip icon (iconFor), the weapon
// in the hand (hero and remote players) and the dropped loot model. Weapon space: grip at the origin, +z toward the tip, x across,
// y thickness. A named item at its own level keeps its hand-made model (gearkit.js, gear_solo.js, online/jobmodels.js); a catalog id
// at any other level, and every set piece, is built here.
import { KIT, BUILD_CTX, LOOKS } from './weapons.js';
import { parseId, SET_BY } from './catalog.js';
import { gem, glowBall, motes } from './gearkit.js';
import { bow as jobBow } from './online/jobmodels.js';
import { lookOf, MAT_BY, TYPE_OF, STYLES } from './weaponlooks_data.js';

const { box, tcyl, ball, cone, pivot, M, flat, rod, band, seg, chain, sym, mirrorX, noOL, px, blade, plate, arc, P, grip, cyl0, crystal, torusGeo, featherPts, PXACC, HP, PI } = KIT;
const GLOW = { basic: true, noShadow: true };
const glowStrip = (g, pts, color, t) => { const m = flat(g, pts, t, color, GLOW); return noOL(px(m, 'edge')); };
const sin = Math.sin, cos = Math.cos;

// ------------------------------------------------------------------------------------------------- outlines
// a blade outline from half-width / curve functions of u (0 base .. 1 tip); tp: the taper over the last part
const tp = (u, a = .8) => (u < a ? 1 : Math.max(.05, 1 - (u - a) / (.94 - a)));
function prof(len, z0, { hw, hwL, c = () => 0, n = 16 }) {
  const R = [], Lf = [];
  for (let i = 0; i <= n; i++) { const u = i / n * .94, z = z0 + u * len, cx = c(u); R.push([cx + Math.max(.004, hw(u)), z]); Lf.push([cx - Math.max(.004, (hwL || hw)(u)), z]); }
  return [...R, [c(1), z0 + len], ...Lf.reverse()];
}
// the sword blades: [outline, o] (o: fuller, glow, core glow, facets)
const BLADES = {
  xiphos: (w, L, z) => prof(L, z, { hw: (u) => w * (.7 + .85 * sin(PI * Math.min(1, u * 1.06))) }),
  gladius: (w, L, z) => prof(L, z, { hw: (u) => w * 1.1 * (1 + .1 * u) * tp(u, .62) }),
  falchion: (w, L, z) => prof(L, z, { hw: (u) => w * (.8 + .9 * u) * tp(u, .8), hwL: (u) => w * .55 * (.8 + .9 * u) * tp(u, .8), c: (u) => .1 * u * u }),
  kopis: (w, L, z) => prof(L, z, { hw: (u) => w * (.6 + 1.3 * Math.pow(u, .8)) * tp(u, .86), hwL: (u) => w * .55 * (.6 + 1.3 * Math.pow(u, .8)) * tp(u, .86), c: (u) => .17 * u * u }),
  scimitar: (w, L, z) => prof(L, z, { hw: (u) => w * .95 * tp(u, .72), hwL: (u) => w * .7 * tp(u, .72), c: (u) => .25 * u * u }),
  spatha: (w, L, z) => prof(L, z, { hw: (u) => w * .85 * tp(u, .86) }),
  broad: (w, L, z) => prof(L, z, { hw: (u) => w * 1.8 * (1 - .18 * u) * tp(u, .78) }),
  flame: (w, L, z) => prof(L, z, { hw: (u) => w * (1 + .5 * sin(u * PI * 7)) * tp(u, .84), c: (u) => .028 * sin(u * PI * 7 + 1) * Math.min(1, u * 6) * (1 - u * .5), n: 22 }),
  serrated: (w, L, z) => prof(L, z, { hw: (u) => w * (1 + .5 * ((u * 9) % 1)) * tp(u, .84), hwL: (u) => w * .8 * tp(u, .84), n: 36 }),
  runed: (w, L, z) => prof(L, z, { hw: (u) => w * (u < .42 ? 1.05 : 1.55) * tp(u, .84), n: 16 }),
  crystal: (w, L, z) => prof(L, z, { hw: (u) => w * (1.25 - .55 * Math.abs(sin(u * PI * 3))) * tp(u, .8), n: 9 }),
  cleaver: (w, L, z) => [[w * 1.5, z], [w * 1.55, z + L * .86], [w * .5, z + L], [-w * 1.5, z + L * .94], [-w * 1.2, z]],
  rapier: (w, L, z) => prof(L, z, { hw: (u) => w * .5 * (1 - .45 * u) }),
  harpe: (w, L, z) => prof(L, z, { hw: (u) => w * (.6 + .8 * Math.pow(u, 1.5)) * tp(u, .84), hwL: (u) => w * .6 * tp(u, .84), c: (u) => -.2 * u * u }),
};
const CURVE = { falchion: (u) => .1 * u * u, kopis: (u) => .17 * u * u, scimitar: (u) => .25 * u * u, harpe: (u) => -.2 * u * u };
const BLADE_O = { flame: { glow: 1 }, crystal: { coreGlow: 1, nofuller: 1 }, rapier: { nofuller: 1 }, falchion: { nofuller: 1 }, kopis: { nofuller: 1 }, scimitar: { nofuller: 1 }, harpe: { nofuller: 1 }, cleaver: { fl: .6 } };

// ------------------------------------------------------------------------------------------------- guards, pommels, ornaments
function guardAt(g, kind, gw, gz, C, g0) {
  if (kind === 'disc') cyl0(g, gw, .05, C.guard, 0, 0, gz, 'z');
  else if (kind === 'wing') {
    const wg = [[.02, gz - .025], [gw * .45, gz - .035], [gw * .8, gz - .015], [gw, gz + .06], [gw * .82, gz + .05], [gw * .6, gz + .07], [gw * .35, gz + .045], [.02, gz + .055]];
    plate(g, [...wg, ...mirrorX(wg)], .05, C.guard, C.guardL, .014); ball(g, .036, C.guardL, 0, 0, gz + .01, 0);
  } else if (kind === 'horns') {
    box(g, gw * 1.3, .052, .058, C.guard, 0, 0, gz);
    for (const sx of [-1, 1]) chain(g, [[sx * gw * .6, 0, gz], [sx * gw * .95, 0, gz + .03], [sx * gw * 1.05, 0, gz + .15]], .026, .006, C.guardL, 4);
  } else if (kind === 'ring') { const t = M(g, torusGeo(gw * .55, .016), C.guard, 0, 0, gz); t.castShadow = true; box(g, gw * 1.3, .04, .04, C.guard, 0, 0, gz); }
  else if (kind === 'claw') {
    const h = [[0, gz - .02], [gw * .7, gz - .02], [gw * 1.15, gz - .13], [gw * .95, gz - .11], [gw * .55, gz + .035], [0, gz + .035]];
    plate(g, [...h, ...mirrorX(h)], .045, C.guard, C.guardL, .012);
  } else if (kind === 'crescent') {
    const a = arc(0, gz - gw * .7, gw * 1.05, PI * .22, PI * .78, 7), b = arc(0, gz - gw * .7, gw * .78, PI * .78, PI * .22, 7);
    plate(g, [...a, ...b], .05, C.guard, C.guardL, .012);
  } else if (kind === 'basket') {
    box(g, gw * 1.6, .03, .035, C.guard, 0, 0, gz);
    for (const sx of [-1, 1]) chain(g, [[sx * gw * .8, 0, gz], [sx * gw * .75, 0, gz - .07], [sx * gw * .3, 0, g0 - .02]], .014, .01, C.guardL, 4);
    const sh = M(g, torusGeo(gw * .42, .012), C.guardL, 0, 0, gz - .02); sh.castShadow = true;
  } else { box(g, gw * 1.5, .04, .04, C.guard, 0, 0, gz); for (const sx of [-1, 1]) ball(g, .026, C.guardL, sx * gw * .75, 0, gz, 0); } // bar
  if (kind !== 'ring' && kind !== 'basket') for (const sx of [-1, 1]) if (kind === 'cross') ball(g, .032, C.guardL, sx * gw, 0, gz, 0);
}
function pommelAt(g, kind, pr, pz, C, acc) {
  if (kind === 'disc') cyl0(g, pr * 1.15, pr * .75, C.guard, 0, 0, pz, 'y');
  else if (kind === 'ring') { const t = M(g, torusGeo(pr * .8, pr * .28), C.guard, 0, 0, pz - pr * .4); t.rotation.x = HP; t.castShadow = true; }
  else if (kind === 'spike') { ball(g, pr, C.guard, 0, 0, pz, 0); const c = cone(g, pr * .7, pr * 2.4, C.guardL, 0, 0, pz - pr * 1.5, 5); c.rotation.x = -HP; }
  else if (kind === 'claw') { ball(g, pr * .8, C.guard, 0, 0, pz, 0); for (const sx of [-1, 1]) chain(g, [[sx * pr * .5, 0, pz], [sx * pr * 1.4, 0, pz - pr * .8], [sx * pr * .7, 0, pz - pr * 2]], pr * .5, pr * .15, C.guardL, 4); }
  else if (kind === 'gem') { ball(g, pr * .9, C.guard, 0, 0, pz, 0); glowBall(g, pr * .7, acc, 0, 0, pz - pr * .7); }
  else if (kind === 'tassel') { ball(g, pr, C.guard, 0, 0, pz, 1); for (let i = -1; i <= 1; i++) px(box(g, .016, .01, .13, '#a82a24', i * .016, 0, pz - pr - .05, { noShadow: true }), 'cloth').rotation.y = i * .25; }
  else ball(g, pr, C.guard, 0, 0, pz, 1);
}
// extras along a blade (z0 its first z, len, w its half width at the base)
function ornAt(g, orn, z0, len, w, gw, C, acc, cv) {
  if (orn === 'runes') for (let i = 0; i < 3; i++) { const u = .25 + i * .22; noOL(px(box(g, .016, .05, .05, acc, cv ? cv(u) * .94 : 0, 0, z0 + len * u, GLOW), 'edge')).rotation.y = PI / 4; }
  else if (orn === 'fins') { const f = [[w * .8, z0], [w * 1.9, z0 + .03], [w * 1.8, z0 + .1], [w * 1, z0 + .12]]; plate(g, [...f, ...mirrorX(f)], .04, C.guard, C.guardL, .01); }
  else if (orn === 'barbs' && !cv) for (let i = 0; i < 3; i++) { const c = px(cone(g, .017, .07, C.guardL, -w * 1.2, 0, z0 + len * (.3 + i * .2), 4), 'band'); c.rotation.z = HP; }
  else if (orn === 'tassel') for (const sx of [-1, 1]) px(box(g, .018, .01, .14, '#a82a24', sx * gw * .85, 0, z0 - .13, { noShadow: true }), 'cloth').rotation.y = sx * .2;
  else if (orn === 'inlay') { for (const z of [z0 - .27, z0 - .2]) px(band(g, .036, z, .018, C.guardL), 'band'); gem(g, 0, .03, z0 - .035, .013, acc, C.guard); }
  else if (orn === 'wrap') grip(g, z0, z0 + .1, Math.max(.024, w * .5), C.grip, C.wrap, 2);
}
const gradeBits = (g, z0, len, w, C, acc, look, t = .04) => {
  if (look.grade >= 1) gem(g, 0, .036, z0 - .03, .014, acc, C.guard);
  if (look.grade >= 2 || look.halo) { glowStrip(g, sym([[w * .2, z0 + .05], [w * .13, z0 + len * .78], [0, z0 + len * .92]]), acc, t + .03); motes(g, look.grade >= 2 ? 7 : 4, w * 3 + .05, z0, z0 + len, acc); }
};

// ------------------------------------------------------------------------------------------------- sword
const SW = { sword1: { len: .82, w: .05, grip: [-.1, .13, .03], gw: .1 }, sword2: { len: 1.28, w: .07, grip: [-.34, .2, .034], gw: .16, two: 1 }, dualSword: { len: .62, w: .042, grip: [-.1, .1, .029], gw: .08 } };
function buildSword(g, look, C, acc) {
  const K = SW[look.cat], st = look.style, S = lookStyle(look), L = K.len * look.lenK * S.lm, w = K.w * look.wK * S.wm, [g0, g1, gr] = K.grip, gz = g1 + .022, gw = K.gw * (look.guard === 'wing' || look.guard === 'horns' ? 1.2 : 1);
  grip(g, g0, g1, gr, C.grip, C.wrap, K.two ? 5 : 3);
  if (K.two) { grip(g, -.14, g0 + .06, gr * .95, C.grip, C.wrap, 2); g.userData.hilt = [g0, g1]; }
  const pr = gr * 1.5; pommelAt(g, look.pommel, pr, g0 - pr * .7, C, acc);
  guardAt(g, look.guard, gw, gz, C, g0);
  const z0 = gz + .03, bo = BLADE_O[st] || {};
  blade(g, BLADES[st](w, L, z0), C.edge, C.core, { inset: Math.min(.03, w * .32), t: .026 + w * .1, edgeGlow: bo.glow || C.glow, coreGlow: bo.coreGlow,
    fuller: bo.nofuller ? null : [C.fuller, z0 + .05, z0 + L * (bo.fl ?? .66), Math.max(.01, w * .26)] });
  ornAt(g, look.orn, z0, L, w, gw, C, acc, CURVE[st]);
  if (st === 'runed' && look.orn !== 'runes') for (let i = 0; i < 3; i++) noOL(px(box(g, .014, .05, .04, acc, 0, 0, z0 + L * (.3 + i * .2), GLOW), 'edge')).rotation.y = PI / 4;
  if (st === 'harpe') { const c = px(cone(g, .03, .1, C.edge, -.2 * .75 - w * .6, 0, z0 + L * .75, 4), 'edge'); c.rotation.z = HP; }
  gradeBits(g, z0, L, w, C, acc, look);
}

// ------------------------------------------------------------------------------------------------- axe
const AX = { axe1: { len: .8, s: 1 }, axe2: { len: 1.3, s: 1.45, two: 1 }, dualAxe: { len: .58, s: .78 } };
const twoSides = (h) => [...h, ...mirrorX(h)];
const AXE_HEAD = {
  bearded: () => [[.03, .1], [.1, .12], [.17, .1], [.22, .04], [.26, -.06], [.24, -.18], [.2, -.28], [.13, -.2], [.08, -.1], [.03, -.08]],
  tomahawk: () => [[.03, .08], [.16, .1], [.28, .17], [.31, 0], [.28, -.17], [.16, -.1], [.03, -.08]],
  cleaver: () => [[.03, -.16], [.3, -.2], [.32, .2], [.03, .14]],
  labrys: () => twoSides([[.03, -.06], [.1, -.1], [.2, -.16], [.26, -.22], [.28, -.02], [.26, .2], [.2, .14], [.1, .1], [.03, .06]]),
  crescent: () => { const o = arc(-.02, 0, .28, -1.25, 1.25, 9), i = arc(.1, 0, .2, 1.25, -1.25, 9); return [...o, ...i]; },
  fan: () => [[.03, -.04], ...arc(.03, 0, .28, -1.45, 1.45, 10), [.03, .04]],
  pick: () => [[.03, .035], [.14, .04], [.36, 0], [.14, -.04], [.03, -.035]],
  spiked: () => [[.03, .1], [.1, .12], [.17, .1], [.24, .02], [.3, .0], [.24, -.04], [.2, -.16], [.12, -.2], [.06, -.1], [.03, -.08]],
  serrated: () => { const p = [[.03, .12]]; for (let i = 0; i < 6; i++) { const z = .12 - i * .045; p.push([.2 + (i % 2) * .08, z], [.14, z - .02]); } p.push([.03, -.2]); return p; },
  hook: () => [[.03, .1], [.12, .26], [.2, .24], [.16, .12], [.27, .0], [.16, -.12], [.2, -.24], [.12, -.26], [.03, -.1]],
  batwing: () => [[.03, .0], [.14, .18], [.28, .27], [.23, .1], [.3, -.02], [.23, -.1], [.28, -.27], [.14, -.18]],
  flame: () => { const p = [[.03, .02]]; for (let i = 0; i <= 12; i++) { const a = -1.5 + i / 12 * 3; p.push([.03 + cos(a) * .27 * (1 + .28 * sin(a * 6)), sin(a) * .27 * (1 + .28 * sin(a * 6))]); } return p; },
};
function buildAxe(g, look, C, acc) {
  const K = AX[look.cat], S = lookStyle(look), s = K.s * look.wK * (S.k === 'tomahawk' ? .9 : 1), len = K.len * look.lenK, zc = len * .82;
  const hr = .027 * (K.two ? 1.15 : 1);
  const woods = look.mat === 'bronze' || look.mat === 'bone' ? '#7a5634' : C.fuller;
  if (look.haft === 'curved') chain(g, [[0, 0, -.16], [.015, 0, len * .3], [-.015, 0, len * .65], [.01, 0, len + .02]], hr * 1.1, hr, woods, 7);
  else px(rod(g, hr * 1.05, hr, -.16, len + .02, woods, 7), 'rod');
  grip(g, K.two ? -.14 : -.12, K.two ? .22 : .14, hr + .007, C.grip, C.wrap, 3); if (K.two) grip(g, len * .45, len * .62, hr + .006, C.grip, C.wrap, 2);
  ball(g, .04, C.guard, 0, 0, -.18, 0);
  if (look.haft === 'wrapped') grip(g, len * .3, len * .5, hr + .005, C.grip, C.wrap, 3);
  if (look.haft === 'ringed') for (const f of [.3, .45, .6]) band(g, hr + .008, len * f, .02, C.guardL);
  band(g, hr + .008, zc - .2 * s, .03, C.guard); box(g, .06, .07, .2 * s, C.guard, 0, 0, zc, { noShadow: true });
  const pts = AXE_HEAD[S.k]().map(([x, z]) => [x * s, zc + z * s]);
  plate(g, pts, .05 * Math.sqrt(s), C.core, C.edge, .014);
  if (S.k === 'pick') { box(g, .09, .07, .1, C.guard, -.06, 0, zc); }
  if (S.k === 'spiked' || S.k === 'bearded' || S.k === 'labrys') { cone(g, .03, .1 * s, C.guardL, 0, 0, zc + .13 * s, 4).rotation.x = HP; }
  else cone(g, .028, .08, C.guard, 0, 0, len + .03, 4).rotation.x = HP;
  if (S.k === 'spiked') { const c = cone(g, .03, .14 * s, C.guardL, -.06, 0, zc, 4); c.rotation.z = HP; }
  if (S.k === 'flame' || look.orn === 'runes' || look.orn === 'inlay') for (let i = 0; i < 2; i++) noOL(px(box(g, .014, .06, .04, acc, .12 * s + i * .06 * s, 0, zc, GLOW), 'edge')).rotation.y = PI / 4;
  if (look.grade >= 1) gem(g, 0, .05, zc - .1 * s, .014, acc, C.guard);
  if (look.grade >= 2 || look.halo) { glowStrip(g, pts.slice(1, -1).map(([x, z]) => [x * .93 + .012, zc + (z - zc) * .88]), acc, .02); motes(g, 6, .2 * s, zc - .1, zc + .2, acc); }
}

// ------------------------------------------------------------------------------------------------- spear
function buildSpear(g, look, C, acc) {
  const S = lookStyle(look), len = 1.5 * look.lenK, z = len - .04, w = look.wK, hr = .026;
  const woods = look.mat === 'bronze' || look.mat === 'bone' ? '#9a7448' : C.fuller;
  if (look.haft === 'curved') chain(g, [[0, 0, -.52], [.014, 0, len * .3], [-.014, 0, len * .66], [0, 0, len]], hr * 1.1, hr, woods, 7);
  else px(rod(g, hr, hr, -.52, len, woods, 7), 'rod');
  grip(g, -.4, -.16, hr + .006, C.grip, C.wrap, 2); grip(g, .34, .58, hr + .005, C.grip, C.wrap, 2);
  if (look.haft === 'ringed') for (const f of [.45, .6, .75]) band(g, hr + .008, len * f, .02, C.guardL);
  rod(g, .034, .006, -.52, -.76, C.guard, 4); band(g, .036, -.52, .035, C.guard);
  rod(g, hr, hr + .01, len - .08, len + .04, C.guard, 7);
  { const hg = pivot(g, 0, 0, z); hg.scale.setScalar(1.35); { const g = hg, z = 0; // (the head is built about its own base and drawn a third bigger: a spear reads by its head)
  const bl = (pts, o = {}) => blade(g, pts, C.edge, C.core, { fuller: o.fuller === false ? null : [C.fuller, z + .05, z + (o.fz || .34), .014], ...o });
  const k = S.k;
  if (k === 'leaf') bl(sym([[.02, z], [.07 * w, z + .14], [.06 * w, z + .3], [0, z + .46]]));
  else if (k === 'broad') bl(sym([[.02, z], [.12 * w, z + .1], [.13 * w, z + .26], [0, z + .5]]));
  else if (k === 'lozenge') bl(sym([[.02, z], [.14 * w, z + .17], [.04, z + .36], [0, z + .52]]), { fz: .4 });
  else if (k === 'harpoon') { bl(sym([[.02, z], [.04, z + .2], [0, z + .36]]), { fuller: false }); for (const sx of [-1, 1]) cone(g, .02, .12, C.guardL, sx * .045, 0, z + .08, 4).rotation.set(0, 0, sx * -2.2); }
  else if (k === 'barbed') bl(sym([[.03, z], [.05, z + .06], [.13 * w, z + .0], [.06, z + .2], [.06, z + .28], [0, z + .42]]), { fuller: false });
  else if (k === 'cruciform') { bl(sym([[.02, z + .04], [.065, z + .18], [0, z + .46]])); box(g, .3 * w, .04, .04, C.guard, 0, 0, z + .04); for (const sx of [-1, 1]) cone(g, .02, .09, C.guardL, sx * .15 * w, 0, z + .08, 4).rotation.z = -sx * HP * .6; }
  else if (k === 'bident' || k === 'trident') {
    for (const sx of [-1, 1]) { chain(g, [[sx * .02, 0, z], [sx * .1 * w, 0, z + .04], [sx * .13 * w, 0, z + .14]], .018, .012, C.guard, 5); bl(sym([[.016, z + .12], [.034, z + .22], [0, z + .38]]).map(([x, zz]) => [x + sx * .13 * w, zz]), { fuller: false }); }
    if (k === 'trident') bl(sym([[.018, z], [.04, z + .2], [0, z + .44]]), { fuller: false });
  } else if (k === 'glaive') bl([[.04, z], [.2 * w, z + .14], [.3 * w, z + .36], [.14, z + .62], [.06, z + .44], [-.04, z + .3], [-.04, z]], { fz: .5 });
  else if (k === 'crescent') { const o = arc(0, z + .16, .2 * w, -.5, PI + .5, 10), i = arc(0, z + .15, .14 * w, PI + .5, -.5, 10); plate(g, [...o, ...i].map(([x, zz]) => [x, zz]), .04, C.core, C.edge, .01); bl(sym([[.02, z + .1], [.04, z + .3], [0, z + .52]]), { fuller: false }); }
  else if (k === 'halberd') { bl(sym([[.02, z + .1], [.03, z + .3], [0, z + .5]]), { fuller: false }); plate(g, [[.03, z], [.22 * w, z - .04], [.3 * w, z + .14], [.2 * w, z + .26], [.03, z + .22]], .045, C.core, C.edge, .012); cone(g, .03, .14, C.guardL, -.05, 0, z + .08, 4).rotation.z = HP; }
  else if (k === 'flame') bl(prof(.56, z, { hw: (u) => .045 * w * (1 + .55 * sin(u * PI * 6)) * tp(u, .8), c: (u) => .02 * sin(u * PI * 6 + 1), n: 20 }), { glow: 1, edgeGlow: true, fz: .4 });
  } }
  if (look.orn === 'tassel' || look.orn === 'inlay' || look.pommel === 'tassel') for (let i = 0; i < 3; i++) px(box(g, .02, .012, .2 - i * .04, '#a82a24', .03 + i * .01, 0, z - .08 - i * .03, { noShadow: true }), 'cloth').rotation.y = .2 + i * .15;
  if (look.orn === 'runes') for (let i = 0; i < 3; i++) noOL(px(box(g, .016, .045, .04, acc, 0, 0, len * (.35 + i * .13), GLOW), 'edge')).rotation.y = PI / 4;
  if (look.grade >= 1) gem(g, 0, .03, z - .02, .013, acc, C.guard);
  if (look.grade >= 2 || look.halo) { motes(g, 7, .14, z, z + .5, acc); glowBall(g, .02, acc, 0, 0, z + .5); }
}

// ------------------------------------------------------------------------------------------------- dagger (and the pair's blade)
const DAG = {
  stiletto: (w, L, z) => sym([[w * .5, z], [w * .55, z + L * .9], [0, z + L]]),
  dirk: (w, L, z) => sym([[w * .8, z], [w * 1.25, z + L * .55], [w * .8, z + L * .85], [0, z + L]]),
  parazonium: (w, L, z) => sym([[w * .6, z], [w, z + L * .35], [w * .7, z + L * .75], [0, z + L]]),
  tanto: (w, L, z) => [[w * .9, z], [w * .95, z + L * .8], [-w * .3, z + L], [-w * .9, z + L * .8], [-w * .9, z]],
  awl: (w, L, z) => sym([[w * .55, z], [w * .5, z + L * .6], [0, z + L]]),
  karambit: (w, L, z) => [[w * .6, z], [w * 1.3, z + L * .4], [w * 1.5, z + L * .75], [w * .3, z + L * 1.05], [-w * .1, z + L * .7], [-w * .6, z + L * .3], [-w * .6, z]],
  hook: (w, L, z) => [[w * .6, z], [w * .7, z + L * .5], [w * 2.2, z + L * .85], [w * 1.2, z + L], [-w * .3, z + L * .7], [-w * .6, z]],
  serrated: (w, L, z) => prof(L, z, { hw: (u) => w * (.9 + .5 * ((u * 7) % 1)) * tp(u, .85), hwL: (u) => w * .7 * tp(u, .85), n: 28 }),
  sai: (w, L, z) => sym([[w * .4, z], [w * .4, z + L * .9], [0, z + L]]),
  kris: (w, L, z) => prof(L, z, { hw: (u) => w * (1 + .35 * sin(u * PI * 7)) * tp(u, .85) * (1 - .3 * u), c: (u) => .03 * sin(u * PI * 7), n: 20 }),
  fang: (w, L, z) => [[w * .7, z], [w * .4, z + L * .55], [-w * .2, z + L * 1.05], [-w * .6, z + L * .5], [-w * .7, z]],
  shard: (w, L, z) => [[w * .6, z], [w * 1.3, z + L * .3], [w * .5, z + L * .62], [w * .9, z + L * .8], [0, z + L], [-w * .7, z + L * .55], [-w * 1.1, z + L * .25], [-w * .6, z]],
};
function buildDagger(g, look, C, acc, pair = false) {
  const S = lookStyle(look), L = (pair ? .5 : .3) * look.lenK * S.lm, w = (pair ? .05 : .045) * look.wK * S.wm, z0 = .08;
  grip(g, -.1, .05, .024, C.grip, C.wrap, 3);
  pommelAt(g, look.pommel, .03, -.12, C, acc);
  guardAt(g, look.guard, pair ? .075 : .065, .065, C, -.1);
  blade(g, DAG[S.k](w, L, z0), C.edge, C.core, { t: .022, inset: .011, edgeGlow: !!C.glow || S.k === 'kris', coreGlow: S.k === 'shard' });
  if (S.k === 'sai') for (const sx of [-1, 1]) { chain(g, [[sx * .06, 0, .075], [sx * .1, 0, .12], [sx * .09, 0, .22]], .012, .008, C.guardL, 4); }
  if (look.orn === 'runes') noOL(px(box(g, .012, .03, .03, acc, 0, 0, z0 + L * .5, GLOW), 'edge')).rotation.y = PI / 4;
  if (look.orn === 'inlay' || look.orn === 'fins') gem(g, 0, .022, .065, .013, acc, null);
  if (look.grade >= 1) gem(g, 0, -.022, .065, .012, acc, null);
  if (look.grade >= 2 || look.halo) { glowStrip(g, sym([[w * .22, z0 + .03], [w * .14, z0 + L * .8], [0, z0 + L * .92]]), acc, .03); motes(g, 4, .06, z0, z0 + L, acc); }
}

// ------------------------------------------------------------------------------------------------- bow (online/jobmodels.js bow(): the string and the draw work as before)
const BOWS = {
  short: { len: .46, bend: .24 }, long: { len: .9, bend: .05 }, recurve: { len: .6, bend: .1, recurve: .16 }, horn: { len: .58, bend: .2, ornament: 'horn', thick: .038 },
  composite: { len: .66, bend: .3, recurve: .12, thick: .036 }, hunter: { len: .74, bend: .1, ornament: 'silver' }, vine: { len: .64, bend: .17, ornament: 'venom' },
  gilded: { len: .68, bend: .14, ornament: 'gold', thick: .036 }, moon: { len: .7, bend: .27, ornament: 'moon' }, sun: { len: .72, bend: .12, ornament: 'sun', recurve: .06 },
  star: { len: .84, bend: .08, ornament: 'stars' }, titan: { len: .82, bend: .2, ornament: 'titan', thick: .05 },
};
const WOOD_OF = { bronze: '#8a6034', bone: '#e6dfcc' };
function buildBow(g, look, C, acc) {
  const S = lookStyle(look), B = BOWS[S.k] || BOWS.short, big = look.cat === 'greatbow' ? 1.22 : 1;
  jobBow(g, { len: B.len * look.lenK * big, bend: B.bend * look.wK, recurve: B.recurve || 0, thick: (B.thick || .03) * (big > 1 ? 1.2 : 1), wood: WOOD_OF[look.mat] || C.core, wood2: C.guardL, tips: C.edge,
    grip: C.grip, wrap: C.wrap, string: '#efe8d6', ornament: B.ornament || (look.orn === 'inlay' ? 'gold' : look.orn === 'runes' ? 'stars' : null), glow: acc });
  const L = B.len * look.lenK * big;
  if (look.orn === 'fins') for (const sx of [-1, 1]) { const f = [[0, 0], [.1, sx * .02], [.12, sx * .12], [0, sx * .1]]; const m = flat(g, f.map(([x, z]) => [x, z]), .012, C.guardL); m.position.set(.03, 0, 0); m.rotation.y = 0; }
  if (look.orn === 'barbs') for (const sx of [-1, 1]) px(cone(g, .02, .09, C.guardL, -.05, 0, sx * (L + .02), 4), 'band').rotation.x = sx * HP;
  if (look.orn === 'tassel' || look.pommel === 'tassel') for (let i = 0; i < 3; i++) px(box(g, .014, .01, .16, '#a82a24', -.03, 0, -.12 - i * .03, { noShadow: true }), 'cloth').rotation.y = i * .2 - .2;
}

// ------------------------------------------------------------------------------------------------- staff and wand
const haftOf = (g, z0, z1, r, c, r2 = r * .92) => px(rod(g, r, r2, z0, z1, c, 8), 'rod');
function buildStaff(g, look, C, acc) {
  const S = lookStyle(look), top = 1.5 * look.lenK, z = top, wood = look.mat === 'bronze' || look.mat === 'bone' ? '#6e4a2c' : C.fuller, m = C.guard;
  if (look.haft === 'curved') chain(g, [[0, 0, -.55], [.02, 0, .2], [-.02, 0, .8], [0, 0, top]], .032, .026, wood, 7); else haftOf(g, -.55, top, .03, wood, .026);
  grip(g, -.12, .14, .034, C.grip, C.wrap, 2); grip(g, .55, .78, .032, C.grip, C.wrap, 2);
  px(rod(g, .03, .012, -.62, -.55, m, 6), 'band'); px(band(g, .033, top - .04, .03, m), 'band');
  if (look.haft === 'ringed') for (const f of [.3, .45, .6]) band(g, .035, top * f, .02, C.guardL);
  { const hg = pivot(g, 0, 0, z); hg.scale.setScalar(1.3); { const g = hg, z = 0; // (heads about their own base, a little bigger)
  const k = S.k, a = acc;
  if (k === 'claw') { for (let i = 0; i < 4; i++) { const t = i / 4 * PI * 2; chain(g, [[cos(t) * .03, sin(t) * .03, z - .03], [cos(t) * .09, sin(t) * .09, z + .08], [cos(t) * .05, sin(t) * .05, z + .2]], .014, .008, m, 4); } glowBall(g, .05, a, 0, 0, z + .1); }
  else if (k === 'crook') chain(g, [[0, 0, z - .05], [.02, 0, z + .1], [.1, 0, z + .2], [.2, 0, z + .17], [.22, 0, z + .08]], .028, .02, wood, 6);
  else if (k === 'crescent') { const t = noOL(M(g, torusGeo(.11, .018, PI * 1.4), C.guardL, 0, 0, z + .13, GLOW)); t.rotation.y = HP; t.rotation.x = PI * .8; glowBall(g, .035, a, 0, 0, z + .13); }
  else if (k === 'antler') for (const sx of [-1, 1]) { chain(g, [[sx * .02, 0, z - .03], [sx * .08, 0, z + .1], [sx * .06, 0, z + .24]], .02, .01, C.guardL, 5); chain(g, [[sx * .07, 0, z + .08], [sx * .17, 0, z + .14]], .014, .008, C.guardL, 4); chain(g, [[sx * .075, 0, z + .17], [sx * .15, 0, z + .26]], .012, .007, C.guardL, 4); }
  else if (k === 'torch') { for (let i = 0; i < 6; i++) { const t = i / 6 * PI * 2; seg(g, [0, 0, z - .02], [cos(t) * .07, sin(t) * .07, z + .14], .012, .016, m, 4); } glowBall(g, .05, a, 0, 0, z + .14); cone(g, .05, .16, a, 0, 0, z + .22, 6, GLOW).rotation.x = HP; }
  else if (k === 'twin') { box(g, .22, .025, .025, m, 0, 0, z + .02); for (const sx of [-1, 1]) { glowBall(g, .045, a, sx * .11, 0, z + .08); px(cone(g, .02, .06, m, sx * .11, 0, z + .0, 4), 'band').rotation.x = PI; } }
  else if (k === 'serpent') { const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14, t = u * PI * 5; pts.push([cos(t) * .05, sin(t) * .05, z - .7 + u * .72]); } chain(g, pts, .018, .022, '#3a7a4a', 5); const hd = px(ball(g, .03, '#3a7a4a', pts[14][0], pts[14][1], z + .04, 1), 'scale'); hd.scale.set(1, .8, 1.4); glowBall(g, .008, a, pts[14][0] + .02, pts[14][1], z + .06); }
  else if (k === 'trident') { px(rod(g, .02, .02, z - .02, z + .26, m, 6), 'rod'); for (const sx of [-1, 1]) { chain(g, [[sx * .02, 0, z], [sx * .09, 0, z + .06], [sx * .1, 0, z + .2]], .014, .01, m, 4); cone(g, .02, .08, C.edge, sx * .1, 0, z + .23, 4).rotation.x = HP; } cone(g, .022, .1, C.edge, 0, 0, z + .3, 4).rotation.x = HP; glowBall(g, .02, a, 0, 0, z + .12); }
  else if (k === 'halo') { const t = noOL(M(g, torusGeo(.13, .014), C.guardL, 0, 0, z + .17, GLOW)); t.rotation.y = HP; glowBall(g, .04, a, 0, 0, z + .17); for (const s2 of [-1, 1]) seg(g, [0, 0, z - .02], [0, s2 * 0, z + .06], .012, .012, m, 4); }
  else if (k === 'cluster') for (let i = 0; i < 5; i++) { const t = i / 5 * PI * 2; crystal(g, [cos(t) * .02, sin(t) * .02, z - .02], [cos(t) * .5, sin(t) * .5, 1], .16 + (i % 2) * .08, .03, a, true); }
  else if (k === 'eye') { const e = ball(g, .065, '#f4f0e4', 0, 0, z + .12, 1); e.scale.set(1.25, .8, 1); glowBall(g, .03, a, 0, .03, z + .12); for (let i = 0; i < 6; i++) { const t = i / 6 * PI * 2; px(cone(g, .012, .06, m, cos(t) * .09, 0, z + .12 + sin(t) * .06, 4), 'band').rotation.z = -t + HP; } }
  else if (k === 'hourglass') { px(cone(g, .05, .1, C.edge, 0, 0, z + .08, 6), 'band').rotation.x = HP; px(cone(g, .05, .1, C.edge, 0, 0, z + .18, 6), 'band').rotation.x = -HP; for (const sx of [-1, 1]) px(rod(g, .01, .01, z + .01, z + .25, m, 4, undefined, sx * .06, 0), 'rod'); glowBall(g, .02, a, 0, 0, z + .13); }
  } }
  if (look.grade >= 1) gem(g, 0, .033, .62, .014, acc, m);
  if (look.grade >= 2 || look.halo) motes(g, 7, .14, z - .1, z + .3, acc);
}
function buildWand(g, look, C, acc) {
  const S = lookStyle(look), len = .42 * look.lenK, wood = look.mat === 'bronze' || look.mat === 'bone' ? '#6e4a2c' : C.fuller, a = acc, z = len + .03;
  if (look.haft === 'curved') chain(g, [[0, 0, -.1], [.012, 0, .1], [-.01, 0, .25], [0, 0, len]], .02, .013, wood, 6); else haftOf(g, -.1, len, .019, wood, .013);
  grip(g, -.1, .08, .022, C.grip, C.wrap, 2); px(band(g, .024, len - .02, .02, C.guard), 'band'); px(ball(g, .02, C.guard, 0, 0, -.11, 0), 'band');
  { const hg = pivot(g, 0, 0, len); hg.scale.setScalar(1.55); { const g = hg, len = 0, z = .03; // (the tip about its own base, half as big again)
  const k = S.k;
  if (k === 'orb') glowBall(g, .036, a, 0, 0, z + .02);
  else if (k === 'leaf') for (let i = 0; i < 5; i++) { const lf = flat(g, [[0, 0], [.025, .04], [0, .09], [-.025, .04]], .01, i % 2 ? '#6a9a44' : '#8fba5a'); lf.position.set(0, 0, len - .02); lf.rotation.set(0, i * 1.26, 0); lf.rotateX(-HP + .5); }
  else if (k === 'star') { glowBall(g, .024, a, 0, 0, z + .01); for (let i = 0; i < 5; i++) { const t = i / 5 * PI * 2; cone(g, .012, .05, a, cos(t) * .04, sin(t) * .04, z + .01, 4, GLOW).rotation.set(0, 0, t - HP); } }
  else if (k === 'crystal') crystal(g, [0, 0, z - .02], [0, 0, 1], .12, .028, a, true);
  else if (k === 'feather') { const f = flat(g, featherPts(.07, .2), .01, C.guardL); f.position.set(0, 0, len - .02); f.rotation.set(0, 0, 0); glowBall(g, .014, a, 0, 0, len + .02); }
  else if (k === 'moon') { const t = noOL(M(g, torusGeo(.045, .012, PI * 1.3), C.guardL, 0, 0, z + .02, GLOW)); t.rotation.y = HP; t.rotation.x = PI * .85; glowBall(g, .016, a, 0, 0, z + .02); }
  else if (k === 'spiral') { for (let i = 0; i < 8; i++) { const t = i * .9; glowBall(g, .01, a, cos(t) * .03, sin(t) * .03, len * .35 + i * len * .08); } glowBall(g, .028, a, 0, 0, z + .03); }
  else if (k === 'flame') { glowBall(g, .026, '#ffd04a', 0, 0, z); cone(g, .03, .09, a, 0, 0, z + .05, 6, GLOW).rotation.x = HP; }
  else if (k === 'key') { px(band(g, .035, z + .02, .018, C.guardL), 'band'); const r = M(g, torusGeo(.035, .01), C.guardL, 0, 0, z + .06); r.castShadow = true; for (const sx of [-1, 1]) px(box(g, .035, .014, .014, C.guardL, sx * .028, 0, z - .01), 'plate'); glowBall(g, .014, a, 0, 0, z + .06); }
  else if (k === 'claw') { for (let i = 0; i < 3; i++) { const t = i / 3 * PI * 2; chain(g, [[cos(t) * .015, sin(t) * .015, len - .02], [cos(t) * .045, sin(t) * .045, len + .05], [cos(t) * .02, sin(t) * .02, len + .11]], .01, .005, C.guardL, 4); } glowBall(g, .028, a, 0, 0, len + .06); }
  } }
  if (look.orn === 'inlay' || look.orn === 'runes') for (let i = 0; i < 5; i++) { const t = i * 1.1; glowBall(g, .006, a, cos(t) * .024, sin(t) * .024, .1 + i * (len - .15) / 6); }
  if (look.grade >= 1) gem(g, 0, .02, .02, .012, a, C.guard);
  if (look.grade >= 2 || look.halo) motes(g, 5, .07, z - .05, z + .12, a);
}

// ------------------------------------------------------------------------------------------------- hook into weapons.js
const lookStyle = (look) => STYLES[look.type].find((s) => s.k === look.style);

const lookCache = new Map();
// the look of a catalog id (null: not drawn here: not a catalog weapon, a signature weapon, or a named item at its own level)
export function lookForId(id) {
  if (typeof id !== 'string') return null;
  if (lookCache.has(id)) return lookCache.get(id);
  let out = null;
  const P0 = parseId(id);
  if (P0 && !P0.def.signature && TYPE_OF[P0.def.cat] && !(P0.def.kind === 'standalone' && P0.lvl === P0.def.lvl)) out = lookOf(P0.def.cat, P0.lvl, P0.g, P0.base + '@' + P0.lvl, P0.def.setId);
  lookCache.set(id, out);
  return out;
}
const BUILDERS = { sword: buildSword, axe: buildAxe, spear: buildSpear, dagger: buildDagger, bow: buildBow, staff: buildStaff, wand: buildWand };
export function buildLook(g, look, setId = null) {
  const C = { ...MAT_BY[look.mat].pal, glow: !!MAT_BY[look.mat].glow && look.lvl >= 60 }, sp = setId && SET_BY[setId]?.pal;
  const acc = sp ? sp.g : C.acc;
  BUILDERS[look.type](g, look, C, acc, look.cat === 'rogPair');
}
// makeWeapon asks for the builder of an item (weapons.js): a function, or { right } for a pair (the left blade is its mirror)
function pick(w) {
  const look = lookForId(w.id); if (!look) return null;
  const P0 = parseId(w.id), fn = (g) => { PXACC[w.base || w.id] = MAT_BY[look.mat].pal.acc; buildLook(g, look, P0.def.setId); };
  return look.cat === 'dualSword' || look.cat === 'dualAxe' || look.cat === 'rogPair' ? { right: fn } : fn;
}
LOOKS.pick = pick; LOOKS.lookFor = lookForId; LOOKS.eligible = (id) => !!lookForId(id);
