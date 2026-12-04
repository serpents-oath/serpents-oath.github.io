// Round 33 (Roy's MASTER spec 2, 5, 12, 13, 26): the catalog's procedural models, in the round-33 look of the new V: rounder
// shapes, materials dressed by the pixel-art painter (weapons.js pxArms: 4-6 tone ramps, cool violet shadow, warm light),
// finishes (trims, rivets, laces, seams, accent hems) and silhouettes that read from the high camera.
// Every set has its own design language (SETK below: blade, guard, pommel, axe head, spear head, haft, shield face and a
// motif), every standalone item its own builder (gear_solo.js), the armour and wings their own builders (gear_armor.js).
// Builders register in weapons.js's tables (BUILD / SHIELD_BUILD / GEAR_BUILD) under the item's base id, so makeWeapon,
// makeShield, makeGearModel, the icons and the rig attachments all work unchanged. The rarity being built is BUILD_CTX.item.grade:
// NORMAL plain craftsmanship, EPIC more ornament and a controlled glow, LEGENDARY a distinctive finish and stronger effects.
import { KIT, BUILD_CTX } from './weapons.js';
import { SET_BY, BASES } from './catalog.js';

const { THREE, box, tcyl, ball, cone, pivot, M, flat, rod, band, seg, chain, sym, mirrorX, noOL, px, blade, plate, arc, P, grip, cyl0, crystal, glowPlate,
  featherPts, torusGeo, mixHex, BUILD, SHIELD_BUILD, PXACC, HP, PI } = KIT;
export const R = () => (BUILD_CTX.item?.grade | 0); // 0 NORMAL, 1 EPIC, 2 LEGENDARY
const glowB = { basic: true, noShadow: true };
// a small glowing gem set in a bezel
export function gem(p, x, y, z, r, color, bezel) {
  if (bezel) { const b = tcyl(p, r * 1.35, r * 1.35, r * .7, bezel, x, y, z, 10); b.rotation.x = HP; }
  const g = ball(p, r, color, x, y + (bezel ? 0 : 0), z + (bezel ? r * .35 : 0), 1, { emissive: mixHex(color, '#000000', .55) }); g.scale.z = .7; return g;
}
export const glowBall = (p, r, color, x, y, z) => noOL(ball(p, r, color, x, y, z, 0, glowB));
// floating motes around a point (legendary), static geometry (the pixel post-process makes them sparkle)
export function motes(p, n, rad, z0, z1, color) { for (let i = 0; i < n; i++) { const a = i * 2.39996, z = z0 + (z1 - z0) * ((i * .618) % 1); glowBall(p, .012 + (i % 3) * .005, color, Math.cos(a) * rad, Math.sin(a) * rad * .6, z); } }
// a straight haft along z
const haft = (g, z0, z1, r, c) => px(rod(g, r, r * .92, z0, z1, c, 8), 'rod');

// -------------------------------------------------------------------------------------- set weapon kits
// Each kit: sword(g, k) (k = {len, w, two, dual}: grip, guard, pommel and blade), axe(g, k) (k = {len, s, two, dual}: haft and
// head), spear(g, k) (haft, head, butt), shield(F) (in F space: x up the arm, z across, +y out of the face, radius ~.42).
const SETK = {};
// ---- 1 HIDE OF THE HUNT: knapped flint and bone on rawhide-bound wood, a boar tusk, fur tufts
SETK.hunt = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.l, '#24170f', 3);
    const pm = ball(g, .042 * k.gs, pal.a, 0, 0, -.15 * k.gl, 1); pm.scale.set(1, 1.2, 1); px(pm, 'bone');
    const gd = box(g, .2 * k.gs, .06, .05, pal.mD, 0, 0, .16); px(gd, 'wood');
    for (const s of [-1, 1]) px(cone(g, .022, .1 * k.gs, pal.a, s * .12 * k.gs, 0, .14, 5), 'bone').rotation.z = s * HP; // tusk quillons
    const teeth = []; const n = 7; for (let i = 0; i <= n; i++) { const z = .18 + len * i / n; teeth.push([w * (i % 2 ? 1.08 : .92) * (1 - .35 * i / n), z]); }
    teeth.push([0, .18 + len * 1.12]);
    blade(g, sym(teeth), '#c8c0b0', '#7a7468', { t: .034, inset: .014 }); // knapped flint
    for (let i = 0; i < 3; i++) px(band(g, .034, .2 + i * .03, .012, pal.l, { noShadow: true }), 'wrap'); // rawhide lashing at the root
    if (R() >= 1) { for (const s of [-1, 1]) { const f = px(cone(g, .02, .07, pal.mL, s * .05, 0, -.06, 5), 'fur'); f.rotation.x = PI; } }
    if (R() >= 2) { glowBall(g, .02, pal.g, 0, .035, .16); px(blade(g, sym([[w * .3, .25], [w * .2, .18 + len * .9], [0, .18 + len * 1.05]]), pal.g, pal.g, { edgeGlow: true, coreGlow: true, t: .012 }).e, 'edge'); }
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, pal.mD);
    grip(g, -.14, .12, .034 * k.s, pal.l, '#24170f', 2);
    const z = k.len - .12 * k.s, S = k.s;
    const head = [[.03, z - .1 * S], [.16 * S, z - .14 * S], [.26 * S, z - .06 * S], [.28 * S, z + .06 * S], [.2 * S, z + .14 * S], [.03, z + .09 * S]];
    blade(g, head, '#c8c0b0', '#7a7468', { inset: .02 }); // a flint wedge
    if (k.two) blade(g, mirrorX(head.map(([x, zz]) => [x * .7, zz])), '#bab2a2', '#6e685c', { inset: .02 });
    for (let i = 0; i < 3; i++) { const b = px(box(g, .075, .075, .02, pal.l, 0, 0, z - .05 + i * .05), 'leather'); b.rotation.z = i * .4; } // binding
    px(cone(g, .028 * S, .14 * S, pal.a, -.07 * S, 0, z, 5), 'bone').rotation.z = HP; // a tusk spike behind
    if (R() >= 1) for (const s of [-1, 1]) px(cone(g, .018, .08, pal.mL, s * .04, 0, z - .16, 5), 'fur').rotation.x = PI;
    if (R() >= 2) { glowBall(g, .024, pal.g, .2 * S, .03, z); motes(g, 5, .2 * S, z - .1, z + .15, pal.g); }
  },
  spear(g, k) {
    haft(g, -.6, 1.5, .026, pal.mD);
    grip(g, -.42, -.16, .031, pal.l, '#24170f', 2); grip(g, .34, .58, .03, pal.l, '#24170f', 2);
    px(rod(g, .034, .01, -.6, -.76, pal.a, 5), 'bone');
    blade(g, sym([[.024, 1.5], [.075, 1.66], [.05, 1.86], [0, 2.02]]), '#c8c0b0', '#7a7468', { inset: .016 });
    for (let i = 0; i < 4; i++) px(band(g, .03, 1.46 + i * .02, .012, pal.l, { noShadow: true }), 'wrap');
    for (const s of [-1, 1]) { const f = seg(g, [0, 0, 1.44], [s * .06, -.02, 1.3], .012, .02, pal.c, 4); px(f, 'feather'); }
    if (R() >= 2) motes(g, 6, .1, 1.6, 2.0, pal.g);
  },
  shield(F) { // a hide stretched over a bent-wood hoop, laced, with a bone boss and a painted boar
    px(flat(F, ellPtsF(.44, .36, 18), .05, pal.mD), 'wood').castShadow = true;
    const hide = px(flat(F, ellPtsF(.4, .32, 18), .06, pal.m), 'leather'); hide.position.y = .006;
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; noOL(box(F, .03, .012, .012, pal.l, Math.cos(a) * .38, .04, Math.sin(a) * .3)).rotation.y = -a; }
    const b = px(ball(F, .07, pal.a, 0, .03, 0, 1), 'bone'); b.scale.y = .45;
    for (const s of [-1, 1]) px(cone(F, .02, .14, pal.a, -.04, .05, s * .1, 5), 'bone').rotation.set(0, 0, HP * s * .4); // tusks round the boss
    if (R() >= 1) for (let i = 0; i < 6; i++) { const a = PI + (i - 2.5) * .25; px(cone(F, .022, .1, pal.mL, Math.cos(a) * .44, 0, Math.sin(a) * .36, 5), 'fur').rotation.z = HP + a; }
    if (R() >= 2) glowBall(F, .03, pal.g, 0, .07, 0);
  },
});
const ellPtsF = (rx, rz, n) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; o.push([Math.cos(a) * rx, Math.sin(a) * rz]); } return o; };
// ---- 2 CYCLOPEAN STONE: rough-hewn slabs, bronze bands, a single carved eye
SETK.cyclops = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.13 * k.gl, .14, .034 * k.gs, '#5a4a3a', '#3a2a20', 3);
    px(box(g, .09 * k.gs, .09 * k.gs, .08, pal.m, 0, 0, -.17 * k.gl), 'stone').rotation.z = .4;
    const gd = px(box(g, .26 * k.gs, .08, .1, pal.mD, 0, 0, .17), 'stone'); gd.rotation.y = .05;
    px(band(g, .05 * k.gs, .17, .03, pal.a), 'band');
    eye(g, 0, .05, .17, .028 * k.gs, pal);
    const slab = [[w * 1.1, .2], [w * 1.25, .2 + len * .3], [w * 1.05, .2 + len * .62], [w * 1.15, .2 + len * .82], [w * .5, .2 + len], [-w * .7, .2 + len * .95], [-w * 1.1, .2 + len * .7], [-w * 1.2, .2 + len * .35], [-w * 1.05, .2]];
    blade(g, slab, pal.mL, pal.m, { t: .05, inset: .02 });
    for (const z of [.4, .65]) if (z < len) px(box(g, w * 2.6, .07, .025, pal.a, 0, 0, .2 + (z - .2) * len), 'band');
    if (R() >= 1) eye(g, 0, .03, .2 + len * .5, .022 * k.gs, pal);
    if (R() >= 2) for (const [x, z] of [[w * .5, .3], [-w * .4, .55], [w * .3, .75]]) noOL(box(g, .012, .035, .06, pal.g, x, 0, .2 + len * z, glowB)).rotation.y = .5; // molten seams
  },
  axe(g, k) {
    haft(g, -.16, k.len, .036 * k.s, '#5a4128');
    grip(g, -.16, .12, .04 * k.s, '#5a4a3a', '#3a2a20', 3);
    const z = k.len - .1 * k.s, S = k.s;
    const blk = px(box(g, .34 * S, .14 * S, .3 * S, pal.m, .1 * S, 0, z), 'stone'); blk.rotation.y = .12;
    px(box(g, .26 * S, .16 * S, .22 * S, pal.mL, .2 * S, 0, z), 'stone').rotation.y = -.1;
    if (k.two) px(box(g, .22 * S, .13 * S, .26 * S, pal.mD, -.12 * S, 0, z), 'stone').rotation.y = .2;
    for (const dz of [-.12, .12]) px(box(g, .38 * S, .17 * S, .035, pal.a, .05 * S, 0, z + dz * S), 'band');
    eye(g, .1 * S, .09 * S, z, .035 * S, pal);
    if (R() >= 2) { for (const dz of [-.06, .05]) noOL(box(g, .2 * S, .012, .012, pal.g, .14 * S, .085 * S, z + dz * S, glowB)); }
  },
  spear(g, k) {
    haft(g, -.62, 1.46, .03, '#6a5034');
    grip(g, -.44, -.18, .035, '#5a4a3a', '#3a2a20', 2); grip(g, .32, .56, .034, '#5a4a3a', '#3a2a20', 2);
    px(box(g, .08, .08, .14, pal.m, 0, 0, -.66), 'stone');
    px(band(g, .05, 1.44, .05, pal.a), 'band');
    blade(g, [[.05, 1.48], [.11, 1.62], [.09, 1.82], [.02, 2.04], [-.07, 1.86], [-.1, 1.62], [-.05, 1.48]], pal.mL, pal.m, { t: .055, inset: .02 });
    eye(g, 0, .04, 1.62, .03, pal);
    if (R() >= 2) noOL(box(g, .012, .03, .3, pal.g, 0, .03, 1.75, glowB));
  },
  shield(F) { // a round slab of stone with a carved eye and bronze bands
    const d = px(cyl0(F, .43, .08, pal.m, 0, 0, 0, 'y'), 'stone'); d.castShadow = true;
    for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + .2; px(box(F, .14, .09, .12, i % 2 ? pal.mD : pal.mL, Math.cos(a) * .36, .02, Math.sin(a) * .36), 'stone').rotation.y = -a; }
    const rim = M(F, torusGeo(.43, .03), pal.a, 0, .03, 0); rim.rotation.x = HP;
    eye(F, 0, .06, 0, .1, pal, true);
    if (R() >= 1) for (const s of [-1, 1]) px(box(F, .7, .02, .04, pal.a, 0, .05, s * .2), 'band');
    if (R() >= 2) for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; noOL(box(F, .18, .012, .014, pal.g, Math.cos(a) * .25, .07, Math.sin(a) * .25, glowB)).rotation.y = -a; }
  },
});
// a carved cyclops eye on a surface facing +y (face) or the blade plane
function eye(p, x, y, z, r, pal, face) {
  const ax = face ? 'y' : 'y';
  noOL(cyl0(p, r * 1.3, .02, pal.a, x, y, z, ax));
  noOL(cyl0(p, r, .03, '#efe9da', x, y + .005, z, ax));
  noOL(cyl0(p, r * .5, .036, R() >= 2 ? pal.g : '#7a2a1a', x, y + .01, z, ax, R() >= 2 ? glowB : undefined));
  noOL(cyl0(p, r * .22, .04, '#140c0a', x, y + .014, z, ax));
}
// ---- 3 ARGIVE BRONZE: leaf-bladed xiphos, a disc pommel, a red horsehair tassel, a Greek key in the fuller
SETK.argive = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, '#3a2618', '#24170f', 3);
    const pm = cyl0(g, .055 * k.gs, .03, pal.m, 0, 0, -.15 * k.gl, 'z'); pm.castShadow = true;
    px(box(g, .22 * k.gs, .05, .05, pal.mD, 0, 0, .16), 'band');
    for (const s of [-1, 1]) ball(g, .026 * k.gs, pal.mL, s * .11 * k.gs, 0, .16, 0);
    blade(g, sym([[w * .8, .18], [w * .75, .18 + len * .3], [w * 1.15, .18 + len * .68], [0, .18 + len]]), pal.mL, pal.m, { fuller: [pal.mD, .24, .18 + len * .62, .016] });
    if (k.tassel !== false) for (let i = 0; i < 3; i++) px(seg(g, [0, 0, -.17 * k.gl], [(i - 1) * .03, -.03, -.3 * k.gl], .012, .02, pal.a, 4), 'cloth');
    if (R() >= 1) for (const zz of [.3, .45]) if (zz < len) noOL(box(g, .03, .046, .02, pal.a, 0, 0, .18 + len * zz));
    if (R() >= 2) { gem(g, 0, .03, .16, .025, '#ff4a3a', pal.mL); px(blade(g, sym([[w * .2, .3], [w * .15, .18 + len * .8], [0, .18 + len * .95]]), pal.g, pal.g, { edgeGlow: true, coreGlow: true, t: .052 }).e, 'edge'); }
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, '#5c3a22');
    grip(g, -.14, .12, .034 * k.s, '#3a2618', '#24170f', 3);
    const z = k.len - .14 * k.s, S = k.s;
    const beard = [[.03, z - .02 * S], [.1 * S, z - .06 * S], [.17 * S, z - .2 * S], [.26 * S, z - .22 * S], [.3 * S, z - .06 * S], [.28 * S, z + .1 * S], [.16 * S, z + .12 * S], [.03, z + .08 * S]];
    blade(g, beard, pal.mL, pal.m, { inset: .02 });
    if (k.two) blade(g, mirrorX(beard), pal.mL, pal.m, { inset: .02 });
    px(box(g, .07, .07, .2 * S, pal.mD, 0, 0, z + .02), 'band');
    for (const zz of [.3, .5]) px(band(g, .035 * S, k.len * zz, .02, pal.mL), 'band');
    if (R() >= 1) for (let i = 0; i < 3; i++) px(seg(g, [0, 0, z + .14 * S], [(i - 1) * .03, -.02, z + .02 * S], .01, .018, pal.a, 4), 'cloth');
    if (R() >= 2) gem(g, .02, .04, z + .02, .022, '#ff4a3a', pal.mL);
  },
  spear(g, k) { // the dory: a long leaf head, a red tassel, a bronze sauroter
    haft(g, -.58, 1.46, .028, '#8a6640');
    grip(g, -.42, -.16, .033, '#5a3a26', '#3a2418', 2); grip(g, .34, .58, .032, '#5a3a26', '#3a2418', 2);
    px(rod(g, .04, .006, -.58, -.86, pal.m, 4), 'rod'); px(band(g, .04, -.58, .04, pal.mD), 'band');
    px(rod(g, .03, .04, 1.4, 1.56, pal.mD, 7), 'rod');
    blade(g, sym([[.022, 1.53], [.075, 1.68], [.072, 1.82], [0, 2.04]]), pal.mL, pal.m, { fuller: [pal.mD, 1.56, 1.92, .016] });
    for (let i = 0; i < 3; i++) { const c = cone(g, .026, .16, pal.a, (i - 1) * .024, -.02, 1.36, 4); c.rotation.x = -HP + (i - 1) * .1; px(c, 'cloth'); }
    if (R() >= 2) gem(g, 0, .04, 1.5, .02, '#ff4a3a', pal.mL);
  },
  shield(F) { // the hoplite aspis: hammered bronze, a key band, a red lambda... no: a red Argive star
    const d = px(ball(F, .42, pal.m, 0, 0, 0, 2), 'shieldface'); d.scale.set(1, .2, 1);
    const rim = M(F, torusGeo(.42, .035), pal.mL, 0, 0, 0, { emissive: '#2a1a00' }); rim.rotation.x = HP; rim.castShadow = true;
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; const r = noOL(flat(F, [[0, -.03], [.2, 0], [0, .03]], .02, pal.a)); r.position.y = .08; r.rotation.y = -a; }
    noOL(ball(F, .05, pal.mL, 0, .08, 0, 0));
    if (R() >= 1) { const ring = noOL(M(F, torusGeo(.31, .014), pal.mD, 0, .06, 0)); ring.rotation.x = HP; }
    if (R() >= 2) gem(F, 0, .12, 0, .035, '#ff4a3a');
  },
});
// ---- 4 SPARTAN IRON: dark iron, crimson cloth wraps, lambdas, austere spikes
SETK.sparta = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.c, '#3a0a0a', 3);
    px(cone(g, .045 * k.gs, .07, pal.mD, 0, 0, -.16 * k.gl, 6), 'rod').rotation.x = -HP;
    const gd = [[.13 * k.gs, .13], [.15 * k.gs, .18], [-.15 * k.gs, .18], [-.13 * k.gs, .13]]; plate(g, gd, .05, pal.mD, pal.mL, .01);
    // the kopis: forward-weighted, the edge on the inside of the curve
    blade(g, [[-w * .7, .18], [-w * .95, .18 + len * .35], [-w * .8, .18 + len * .65], [-w * .1, .18 + len * .88], [w * 1.2, .18 + len], [w * 1.5, .18 + len * .82], [w * 1.4, .18 + len * .55], [w * 1.0, .18 + len * .3], [w * .7, .18]], pal.mL, pal.m, { fuller: [pal.mD, .24, .18 + len * .55, .014, false, -w * .2] });
    lambda(g, 0, .03, .155, .05 * k.gs, pal.a);
    if (R() >= 1) px(seg(g, [0, 0, .12], [.04, -.06, -.05], .012, .02, pal.c, 4), 'cloth');
    if (R() >= 2) noOL(box(g, .008, .056, len * .7, pal.g, w * 1.25, 0, .18 + len * .5, glowB)).rotation.y = -.25;
  },
  axe(g, k) {
    haft(g, -.15, k.len, .03 * k.s, pal.mD);
    grip(g, -.15, .12, .034 * k.s, pal.c, '#3a0a0a', 3);
    const z = k.len - .12 * k.s, S = k.s;
    const cres = [[.03, z - .06 * S], [.12 * S, z - .1 * S], [.26 * S, z - .22 * S], [.24 * S, z], [.26 * S, z + .22 * S], [.12 * S, z + .1 * S], [.03, z + .06 * S]];
    blade(g, cres, pal.mL, pal.m, { inset: .02 });
    if (k.two) { const sp = cone(g, .035 * S, .24 * S, pal.mD, -.12 * S, 0, z, 5); sp.rotation.z = HP; px(sp, 'rod'); }
    px(cone(g, .03 * S, .14 * S, pal.mD, 0, 0, k.len + .06 * S, 5), 'rod').rotation.x = HP;
    lambda(g, .14 * S, .035, z, .06 * S, pal.a);
    if (R() >= 1) px(band(g, .036 * S, z - .14 * S, .05, pal.c), 'cloth');
    if (R() >= 2) noOL(box(g, .008, .05, .44 * S, pal.g, .25 * S, 0, z, glowB));
  },
  spear(g, k) {
    haft(g, -.6, 1.48, .027, '#3a2a22');
    grip(g, -.42, -.16, .032, pal.c, '#3a0a0a', 2); grip(g, .34, .58, .031, pal.c, '#3a0a0a', 2);
    px(rod(g, .036, .006, -.6, -.88, pal.mD, 5), 'rod');
    blade(g, sym([[.02, 1.5], [.06, 1.62], [.055, 1.84], [0, 2.06]]), pal.mL, pal.m, { fuller: [pal.mD, 1.54, 1.94, .014] });
    for (const s of [-1, 1]) px(cone(g, .02, .12, pal.mD, s * .05, 0, 1.5, 4), 'rod').rotation.z = -s * .7 + (s > 0 ? 0 : 0);
    px(seg(g, [0, 0, 1.46], [.05, -.04, 1.28], .012, .022, pal.c, 4), 'cloth');
    if (R() >= 2) noOL(box(g, .008, .035, .4, pal.g, 0, .02, 1.78, glowB));
  },
  shield(F) { // black iron aspis with the crimson lambda and a riveted rim
    const d = px(ball(F, .43, pal.m, 0, 0, 0, 2), 'shieldface'); d.scale.set(1, .2, 1);
    const rim = M(F, torusGeo(.43, .035), pal.mL, 0, 0, 0); rim.rotation.x = HP; rim.castShadow = true;
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; noOL(ball(F, .016, pal.mL, Math.cos(a) * .38, .05, Math.sin(a) * .38, 0)); }
    for (const s of [-1, 1]) { const l = noOL(box(F, .42, .024, .07, pal.a, .0, .085, s * .085)); l.rotation.y = s * .42; }
    if (R() >= 1) { const ring = noOL(M(F, torusGeo(.28, .012), pal.a, 0, .06, 0)); ring.rotation.x = HP; }
    if (R() >= 2) for (const s of [-1, 1]) noOL(box(F, .4, .01, .012, pal.g, 0, .1, s * .085, glowB)).rotation.y = s * .42;
  },
});
function lambda(p, x, y, z, s, c) { for (const sg of [-1, 1]) { const l = noOL(box(p, s * .16, .01, s, c, x + sg * s * .22, y, z)); l.rotation.y = sg * .42; } }
// ---- 5 FIRST DAWN: warm gold, a sunrise half-disc guard with rays, a pale-gold leaf blade
SETK.dawn = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, '#7a4a1e', '#4a2a10', 3);
    gem(g, 0, 0, -.16 * k.gl, .035 * k.gs, '#ffd860', pal.m);
    sunrise(g, 0, .16, .15 * k.gs, pal, 9);
    blade(g, sym([[w * .9, .2], [w * 1.05, .2 + len * .45], [w * .8, .2 + len * .8], [0, .2 + len]]), pal.aL, pal.mL, { fuller: [pal.m, .26, .2 + len * .7, .018] });
    if (R() >= 1) for (const s of [-1, 1]) noOL(box(g, .012, .034, len * .5, pal.m, s * w * .55, 0, .2 + len * .35));
    if (R() >= 2) px(blade(g, sym([[w * .35, .3], [w * .3, .2 + len * .82], [0, .2 + len * .97]]), pal.g, pal.g, { edgeGlow: true, coreGlow: true, t: .052 }).e, 'edge');
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, '#8a5a2a');
    grip(g, -.14, .12, .034 * k.s, '#7a4a1e', '#4a2a10', 3);
    const z = k.len - .12 * k.s, S = k.s, half = [];
    for (let i = 0; i <= 10; i++) { const a = -HP + i / 10 * PI; half.push([.04 + Math.cos(a) * .24 * S, z + Math.sin(a) * .2 * S]); }
    blade(g, half, pal.aL, pal.m, { inset: .022 });
    if (k.two) blade(g, mirrorX(half), pal.aL, pal.m, { inset: .022 });
    for (let i = 0; i < 5; i++) { const a = -HP * .8 + i / 4 * PI * .8, r = noOL(flat(g, [[0, -.012], [.08 * S, 0], [0, .012]], .03, pal.mL)); r.position.set(.04 + Math.cos(a) * .25 * S, 0, z + Math.sin(a) * .21 * S); r.rotation.y = -a; }
    gem(g, .06 * S, .03, z, .03 * S, '#ffd860', pal.m);
    if (R() >= 2) motes(g, 6, .26 * S, z - .15, z + .15, pal.g);
  },
  spear(g, k) {
    haft(g, -.6, 1.48, .026, '#a07a4a');
    grip(g, -.42, -.16, .031, '#7a4a1e', '#4a2a10', 2); grip(g, .34, .58, .03, '#7a4a1e', '#4a2a10', 2);
    px(rod(g, .034, .006, -.6, -.82, pal.m, 5), 'rod');
    sunrise(g, 0, 1.5, .1, pal, 7);
    blade(g, sym([[.02, 1.54], [.07, 1.68], [.06, 1.86], [0, 2.06]]), pal.aL, pal.mL, { fuller: [pal.m, 1.58, 1.94, .016] });
    if (R() >= 2) glowBall(g, .03, pal.g, 0, 0, 1.5);
  },
  shield(F) { // a gold round with a rising sun over a band of sea
    const d = px(ball(F, .42, pal.m, 0, 0, 0, 2), 'shieldface'); d.scale.set(1, .2, 1);
    const rim = M(F, torusGeo(.42, .035), pal.mL, 0, 0, 0); rim.rotation.x = HP;
    const disc = noOL(cyl0(F, .14, .03, pal.aL, -.05, .07, 0, 'y'));
    for (let i = 0; i < 9; i++) { const a = -HP * .9 + i / 8 * PI * .9 + HP, r = noOL(flat(F, [[0, -.025], [.14, 0], [0, .025]], .02, pal.mL)); r.position.set(-.05 + Math.cos(a - HP) * .18, .075, Math.sin(a - HP) * .18); r.rotation.y = -(a - HP); }
    noOL(box(F, .1, .02, .6, '#2f7f9a', -.2, .07, 0));
    if (R() >= 2) noOL(cyl0(F, .08, .04, pal.g, -.05, .085, 0, 'y', glowB));
  },
});
function sunrise(p, x, z, r, pal, n) { // a half sun (the guard) with rays
  const pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI; pts.push([Math.cos(a) * r * .6, z - .01 + Math.sin(a) * r * .45]); }
  plate(p, pts, .05, pal.m, pal.mL, .01);
  for (let i = 0; i < n; i++) { const a = (i + .5) / n * PI, ray = noOL(flat(p, [[-.012, 0], [.012, 0], [0, r * (i % 2 ? .45 : .7)]], .03, pal.mL)); ray.position.set(x + Math.cos(a) * r * .55, 0, z + Math.sin(a) * r * .38); ray.rotation.y = HP - a; }
}
// ---- 6 DELPHIC SERPENTS: kris-waved emerald blades, coiled snake guards with fangs, gold scales
SETK.delphi = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.c, '#0e2a1c', 3);
    snakeHead(g, 0, -.16 * k.gl, .05 * k.gs, pal, PI);
    for (const s of [-1, 1]) chain(g, [[0, 0, .15], [s * .07 * k.gs, 0, .13], [s * .13 * k.gs, 0, .16], [s * .15 * k.gs, 0, .22]], .022 * k.gs, .012, pal.m, 5);
    for (const s of [-1, 1]) snakeHead(g, s * .15 * k.gs, .23, .028 * k.gs, pal, 0);
    const n = 9, pts = []; for (let i = 0; i <= n; i++) { const z = .2 + len * i / n * .92, wv = Math.sin(i / n * PI * 3) * w * .45; pts.push([w * (1 - .5 * i / n) + wv, z]); }
    const L2 = []; for (let i = n; i >= 0; i--) { const z = .2 + len * i / n * .92, wv = Math.sin(i / n * PI * 3) * w * .45; L2.push([-w * (1 - .5 * i / n) + wv, z]); }
    blade(g, [...pts, [0, .2 + len], ...L2], pal.mL, pal.m, { inset: .014 });
    if (R() >= 1) gem(g, 0, .03, .16, .024, pal.g, pal.a);
    if (R() >= 2) { for (let i = 0; i < 4; i++) glowBall(g, .012, pal.g, w * .2, .03, .3 + i * len * .2); px(blade(g, sym([[w * .2, .3], [w * .14, .2 + len * .85], [0, .2 + len * .97]]), pal.g, pal.g, { edgeGlow: true, coreGlow: true, t: .048 }).e, 'edge'); }
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, '#2a3a20');
    const coil = []; for (let i = 0; i <= 16; i++) { const z = -.1 + i / 16 * (k.len - .1), a = i * 1.3; coil.push([Math.cos(a) * .04 * k.s, Math.sin(a) * .04 * k.s, z]); }
    chain(g, coil, .014, .012, pal.m, 4); // a serpent wound up the haft
    const z = k.len - .12 * k.s, S = k.s;
    const head = [[.03, z - .05 * S], [.18 * S, z - .16 * S], [.3 * S, z - .1 * S], [.33 * S, z + .02 * S], [.26 * S, z + .14 * S], [.14 * S, z + .1 * S], [.03, z + .06 * S]];
    blade(g, head, pal.mL, pal.m, { inset: .02 });
    if (k.two) blade(g, mirrorX(head), pal.mL, pal.m, { inset: .02 });
    snakeHead(g, 0, k.len + .02, .05 * k.s, pal, 0);
    for (const s of [-1, 1]) px(cone(g, .01, .06 * S, '#f4f0e0', .3 * S, s * .015, z + .08 * S, 4), 'bone').rotation.x = PI; // fangs dripping off the beard
    if (R() >= 2) for (let i = 0; i < 3; i++) glowBall(g, .016, pal.g, .3 * S, 0, z + (.02 - i * .06) * S);
  },
  spear(g, k) { // a forked serpent's tongue
    haft(g, -.6, 1.46, .026, '#2a3a20');
    grip(g, -.42, -.16, .031, pal.c, '#0e2a1c', 2); grip(g, .34, .58, .03, pal.c, '#0e2a1c', 2);
    const coil = []; for (let i = 0; i < 18; i++) coil.push([Math.cos(i * 1.2) * .034, Math.sin(i * 1.2) * .034, .7 + i * .04]); chain(g, coil, .012, .01, pal.m, 4);
    snakeHead(g, 0, 1.48, .05, pal, 0);
    for (const s of [-1, 1]) blade(g, [[s * .02, 1.55], [s * .08, 1.7], [s * .07, 1.9], [s * .04, 2.04], [s * .02, 1.9], [s * .01, 1.7]], pal.mL, pal.m, { inset: .012 });
    if (R() >= 2) for (const s of [-1, 1]) glowBall(g, .018, pal.g, s * .04, 0, 2.02);
  },
  shield(F) { // a kite of emerald scales with two coiled serpents facing each other, gold rim
    const kite = [[.5, 0], [.34, .3], [-.12, .32], [-.56, 0], [-.12, -.32], [.34, -.3]];
    px(flat(F, kite.map(([x, z]) => [x * 1.05, z * 1.08]), .045, pal.a), 'rim').castShadow = true;
    px(flat(F, kite, .055, pal.mD), 'plate').position.y = .006;
    for (let r = 0; r < 6; r++) for (let i = -3; i <= 3; i++) { const x = .36 - r * .15, z = i * .085 + (r % 2) * .04; if (Math.abs(z) > .3 - Math.abs(x) * .3) continue; const s = noOL(flat(F, [[x - .04, z], [x, z + .04], [x + .04, z], [x, z - .04]], .012, (r + i) % 3 ? pal.m : pal.mL)); s.position.y = .036; s.userData.px = 'scale'; }
    for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([-.4 + t * .75, .06, s * (.12 + Math.sin(t * PI * 2) * .07)]); } chain(F, pts, .028, .014, pal.a, 5); snakeHead(F, .38, .06, .045, pal, 0, s); }
    if (R() >= 2) gem(F, 0, .08, 0, .05, pal.g, pal.a);
  },
});
function snakeHead(p, x, z, r, pal, rot = 0, side = 0) {
  const h = pivot(p, x, 0, z); h.rotation.y = rot; if (side) h.rotation.y = side * .3;
  const sk = ball(h, r, pal.m, 0, 0, r * .4, 1); sk.scale.set(.9, .6, 1.4); px(sk, 'scale');
  for (const s of [-1, 1]) noOL(ball(h, r * .22, R() >= 1 ? pal.g : '#e8d040', s * r * .5, r * .35, r * .8, 0, R() >= 1 ? glowB : undefined));
  return h;
}
// ---- 7 OLYMPIAN GUARD: white marble with gold, laurel guards, a labrys of state
SETK.olympian = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .031 * k.gs, '#f4f0e6', pal.a, 3);
    const pm = ball(g, .045 * k.gs, pal.a, 0, 0, -.16 * k.gl, 1); pm.scale.z = 1.3;
    laurel(g, 0, .17, .16 * k.gs, pal);
    blade(g, sym([[w * .95, .2], [w * 1.0, .2 + len * .55], [w * .75, .2 + len * .85], [0, .2 + len]]), pal.mL, pal.m, { fuller: [pal.a, .26, .2 + len * .72, .02, R() >= 2] });
    if (R() >= 1) gem(g, 0, .03, .17, .024, '#4aa3ff', pal.a);
    if (R() >= 2) for (const s of [-1, 1]) glowBall(g, .015, pal.g, s * w * .6, .02, .2 + len * .4);
  },
  axe(g, k) { // a ceremonial labrys
    haft(g, -.16, k.len, .03 * k.s, pal.mD);
    for (const zz of [.2, .5]) px(band(g, .034 * k.s, k.len * zz, .025, pal.a), 'band');
    const z = k.len - .14 * k.s, S = k.s;
    const wing = [[.035, z - .06 * S], [.1 * S, z - .09 * S], [.2 * S, z - .14 * S], [.28 * S, z - .2 * S], [.32 * S, z - .06 * S], [.33 * S, z + .06 * S], [.28 * S, z + .2 * S], [.2 * S, z + .14 * S], [.1 * S, z + .09 * S], [.035, z + .06 * S]];
    blade(g, wing, pal.mL, pal.m, { inset: .022 });
    if (k.two || k.s > .9) blade(g, mirrorX(wing), pal.mL, pal.m, { inset: .022 });
    px(box(g, .075, .075, .2 * S, pal.a, 0, 0, z), 'band');
    px(cone(g, .03, .12, pal.a, 0, 0, k.len + .05, 4), 'rod').rotation.x = HP;
    if (R() >= 1) laurel(g, 0, z - .14 * S, .12 * S, pal);
    if (R() >= 2) for (const s of [-1, 1]) glowBall(g, .022, pal.g, s * .2 * S, .03, z);
  },
  spear(g, k) {
    haft(g, -.6, 1.48, .027, pal.m);
    grip(g, -.42, -.16, .032, '#f4f0e6', pal.a, 2); grip(g, .34, .58, .031, '#f4f0e6', pal.a, 2);
    px(rod(g, .036, .006, -.6, -.84, pal.a, 5), 'rod');
    laurel(g, 0, 1.5, .1, pal);
    blade(g, sym([[.025, 1.54], [.085, 1.7], [.07, 1.88], [0, 2.08]]), pal.mL, pal.m, { fuller: [pal.a, 1.58, 1.96, .018, R() >= 2] });
    if (R() >= 1) gem(g, 0, .03, 1.5, .02, '#4aa3ff', pal.a);
  },
  shield(F) { // a marble round with a gold eagle of Zeus... a gold thunder-wreath and an inlaid star
    cyl0(F, .43, .06, pal.m, 0, 0, 0, 'y').castShadow = true;
    const rim = M(F, torusGeo(.43, .035), pal.a, 0, 0, 0); rim.rotation.x = HP;
    for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2, lf = noOL(flat(F, [[0, 0], [.035, .06], [0, .1], [-.02, .05]], .02, pal.a)); lf.position.set(Math.cos(a) * .32, .04, Math.sin(a) * .32); lf.rotation.y = -a; }
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, r = noOL(flat(F, [[0, -.03], [i % 2 ? .12 : .2, 0], [0, .03]], .02, pal.aL)); r.position.y = .05; r.rotation.y = -a; }
    noOL(ball(F, .05, pal.a, 0, .06, 0, 0));
    if (R() >= 2) gem(F, 0, .09, 0, .04, '#4aa3ff');
  },
});
function laurel(p, x, z, r, pal) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = .2 + i * .32, lf = noOL(flat(p, [[0, 0], [.022, .03], [0, .06], [-.012, .03]], .02, pal.a)); lf.position.set(x + s * Math.sin(a) * r, 0, z - Math.cos(a) * r * .3 + .01); lf.rotation.y = s * (HP - a); } }
// ---- 8 POSEIDON'S TIDE: ocean-blue metal curled into waves, coral, a shell guard, trident tines
SETK.tide = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.c, '#0e2a3a', 3);
    shellDisc(g, 0, -.17 * k.gl, .05 * k.gs, pal);
    const sh = []; for (let i = 0; i <= 8; i++) { const a = PI * i / 8; sh.push([Math.cos(a) * .14 * k.gs, .13 + Math.sin(a) * .06]); } plate(g, sh, .05, pal.m, pal.mL, .01);
    const pts = [[w, .2]]; for (let i = 1; i <= 6; i++) pts.push([w * (1 + .35 * Math.sin(i * 1.6)) * (1 - i / 9), .2 + len * i / 7]);
    pts.push([0, .2 + len]); pts.push([-w * .5, .2 + len * .8]); pts.push([-w * .9, .2 + len * .4]); pts.push([-w * .9, .2]);
    blade(g, pts, pal.mL, pal.m, { inset: .014 });
    coral(g, -w * .9, 0, .25, .08 * k.gs, pal);
    if (R() >= 2) px(blade(g, [[w * .3, .3], [w * .2, .2 + len * .85], [0, .2 + len * .97], [-w * .2, .3]], pal.g, pal.g, { edgeGlow: true, coreGlow: true, t: .048 }).e, 'edge');
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, pal.mD);
    grip(g, -.14, .12, .034 * k.s, pal.c, '#0e2a3a', 3);
    const z = k.len - .14 * k.s, S = k.s, curl = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12, a = -1.2 + t * 2.6; curl.push([.04 + (.15 + .14 * Math.sin(t * PI)) * S * Math.cos(a * .5), z + Math.sin(a) * .2 * S]); }
    curl.push([.04, z + .1 * S]); curl.push([.04, z - .1 * S]);
    blade(g, curl, pal.mL, pal.m, { inset: .02 });
    if (k.two) blade(g, mirrorX(curl), pal.mL, pal.m, { inset: .02 });
    coral(g, 0, 0, k.len - .02, .1 * S, pal);
    if (R() >= 1) shellDisc(g, .05 * S, z, .045 * S, pal);
    if (R() >= 2) motes(g, 6, .25 * S, z - .15, z + .15, pal.g);
  },
  spear(g, k) { // a trident
    haft(g, -.6, 1.5, .027, pal.mD);
    grip(g, -.42, -.16, .032, pal.c, '#0e2a3a', 2); grip(g, .34, .58, .031, pal.c, '#0e2a3a', 2);
    px(rod(g, .036, .006, -.6, -.82, pal.m, 5), 'rod');
    px(box(g, .32, .05, .05, pal.m, 0, 0, 1.52), 'band');
    for (const x of [-.14, 0, .14]) { px(rod(g, .02, .018, 1.52, x ? 1.84 : 1.92, pal.m, 6, undefined, x), 'rod'); blade(g, [[x - .035, x ? 1.82 : 1.9], [x + .035, x ? 1.82 : 1.9], [x, x ? 1.98 : 2.08]], pal.mL, pal.m, { inset: .01 }); }
    shellDisc(g, 0, 1.47, .05, pal);
    if (R() >= 2) for (const x of [-.14, 0, .14]) glowBall(g, .016, pal.g, x, 0, x ? 1.98 : 2.08);
  },
  shield(F) { // a scallop of blue metal, coral on the rim, a pearl
    const H = -.3, Rr = .62, n = 11, a0 = -1.15, a1 = 1.15;
    for (let i = 0; i < n; i++) { const aa = a0 + (a1 - a0) * i / n, ab = a0 + (a1 - a0) * (i + 1) / n, am = (aa + ab) / 2, pt = (a, r) => [H + Math.cos(a) * r, Math.sin(a) * r];
      const wv = flat(F, [[H + .02, 0], pt(aa, Rr * .96), pt(am, Rr * 1.02), pt(ab, Rr * .96)], .035, i % 2 ? pal.m : pal.mL); wv.position.y = .05 * Math.cos(am * 1.3) + (i % 2 ? 0 : .012); }
    for (const z of [-.25, .25]) coral(F, H + .1, .05, z, .1, pal, true);
    noOL(ball(F, .05, '#f4f4ff', H + .06, .07, 0, 1, { emissive: '#3a3a4a' }));
    if (R() >= 2) noOL(ball(F, .05, pal.g, H + .3, .1, 0, 0, glowB));
  },
});
function shellDisc(p, x, z, r, pal) { const s = cyl0(p, r, .03, pal.a, x, 0, z, 'y'); px(s, 'shell'); for (let i = 0; i < 5; i++) { const a = -.8 + i * .4; noOL(box(p, .006, .034, r * 1.6, pal.aL, x + Math.sin(a) * r * .4, 0, z + Math.cos(a) * r * .4)).rotation.y = a; } }
function coral(p, x, y, z, s, pal, flatOn) { const b = [[0, 0, 0], [.4, 0, .7], [-.3, 0, .9], [.1, 0, 1.2]]; for (let i = 1; i < b.length; i++) px(seg(p, [x, y, z], [x + b[i][0] * s, y + (flatOn ? .02 : 0), z + b[i][2] * s * (flatOn ? .6 : 1)], .014, .008, pal.a, 4), 'shell'); }
// ---- 9 ARTEMIS' HUNT: moonlit silver, crescent-moon blades, antler guards, leaf wraps
SETK.artemis = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .028 * k.gs, pal.c, '#14281a', 3);
    moon(g, 0, -.17 * k.gl, .05 * k.gs, pal);
    for (const s of [-1, 1]) { chain(g, [[0, 0, .15], [s * .08 * k.gs, 0, .17], [s * .13 * k.gs, 0, .23]], .014, .008, pal.mL, 4); seg(g, [s * .08 * k.gs, 0, .17], [s * .12 * k.gs, 0, .13], .01, .006, pal.mL, 4); } // antlers
    blade(g, [[-w * .6, .18], [-w * .8, .18 + len * .5], [-w * .3, .18 + len * .9], [w * .3, .18 + len], [w * .6, .18 + len * .75], [w * .9, .18 + len * .4], [w * .6, .18]], pal.mL, pal.m, { fuller: [pal.mD, .24, .18 + len * .6, .012] });
    if (R() >= 1) for (const s of [-1, 1]) leaf(g, s * .05, -.04, pal);
    if (R() >= 2) { glowBall(g, .02, pal.g, 0, .02, .18 + len * .9); motes(g, 5, w * 1.6, .3, .18 + len, pal.g); }
  },
  axe(g, k) { // a crescent moon on a slim haft
    haft(g, -.14, k.len, .026 * k.s, '#4a3a28');
    grip(g, -.14, .12, .03 * k.s, pal.c, '#14281a', 3);
    const z = k.len - .14 * k.s, S = k.s, o = [];
    for (let i = 0; i <= 12; i++) { const a = -1.3 + i / 12 * 2.6; o.push([.02 + Math.cos(a) * .27 * S, z + Math.sin(a) * .26 * S]); }
    for (let i = 12; i >= 0; i--) { const a = -1.1 + i / 12 * 2.2; o.push([.06 + Math.cos(a) * .16 * S, z + Math.sin(a) * .19 * S]); }
    blade(g, o, pal.mL, pal.m, { inset: .016 });
    if (k.two) { const o2 = o.map(([x, zz]) => [-x * .75, zz]).reverse(); blade(g, o2, pal.mL, pal.m, { inset: .016 }); }
    for (const s of [-1, 1]) chain(g, [[0, 0, k.len - .02], [s * .05, 0, k.len + .08], [s * .03, 0, k.len + .16]], .012, .006, pal.mL, 4);
    if (R() >= 1) leaf(g, .02, z - .2 * S, pal);
    if (R() >= 2) motes(g, 6, .28 * S, z - .15, z + .15, pal.g);
  },
  spear(g, k) {
    haft(g, -.62, 1.5, .025, '#5a4a30');
    grip(g, -.42, -.16, .03, pal.c, '#14281a', 2); grip(g, .34, .58, .029, pal.c, '#14281a', 2);
    px(rod(g, .03, .006, -.62, -.8, pal.m, 5), 'rod');
    moon(g, 0, 1.52, .08, pal);
    blade(g, sym([[.02, 1.58], [.05, 1.72], [.045, 1.92], [0, 2.12]]), pal.mL, pal.m, { fuller: [pal.mD, 1.62, 2.0, .012] });
    for (const s of [-1, 1]) { const f = pivot(g, s * .03, 0, 1.42); f.rotation.y = s * .4; plate(f, featherPts(.04, .14).map(([x, z]) => [x, -z]), .012, pal.mL, pal.mD, .006); }
    if (R() >= 2) glowBall(g, .025, pal.g, 0, 0, 1.52);
  },
  shield(F) { // a silver crescent (pelta) with a stag and stars
    const cr = []; for (let i = 0; i <= 16; i++) { const a = -2.4 + i / 16 * 4.8; cr.push([Math.cos(a) * .44, Math.sin(a) * .4]); } for (let i = 16; i >= 0; i--) { const a = -1.7 + i / 16 * 3.4; cr.push([.24 + Math.cos(a) * .3, Math.sin(a) * .26]); }
    plate(F, cr, .05, pal.m, pal.mL, .014).castShadow = true;
    for (const s of [-1, 1]) chain(F, [[-.1, .05, s * .04], [.06, .05, s * .1], [.16, .05, s * .2], [.22, .05, s * .16]], .012, .008, pal.mD, 4); // antlers
    for (const [x, z] of [[-.3, .12], [-.2, -.24], [-.32, -.06]]) noOL(ball(F, .022, R() >= 1 ? pal.g : pal.mL, x, .05, z, 0, R() >= 1 ? glowB : undefined));
    if (R() >= 2) motes(F, 5, .3, -.1, .1, pal.g);
  },
});
function moon(p, x, z, r, pal) { const pts = [...arc(0, 0, r, PI * .3, PI * 1.7, 10), ...arc(r * .45, 0, r * .78, PI * 1.6, PI * .4, 10)].map(([a, b]) => [x + b, z + a]); plate(p, pts, .03, pal.mL, pal.m, .008); }
function leaf(p, x, z, pal) { const l = flat(p, [[0, 0], [.02, .03], [0, .07], [-.02, .03]].map(([a, b]) => [x + a, z + b]), .012, pal.a); px(l, 'cloth'); return l; }
// ---- 10 HELIOS' FLAME: a flamberge of solar gold, a sun-wheel guard, white-hot edges
SETK.helios = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, '#7a3a10', '#4a1e08', 3);
    sunWheel(g, 0, -.17 * k.gl, .05 * k.gs, pal, 8);
    sunWheel(g, 0, .17, .12 * k.gs, pal, 12);
    const n = 10, Rt = [], Lt = []; for (let i = 0; i <= n; i++) { const z = .24 + len * .9 * i / n, wv = (i % 2 ? .25 : -.1) * w; Rt.push([w * (1 - .4 * i / n) + wv, z]); Lt.unshift([-w * (1 - .4 * i / n) - wv, z]); }
    blade(g, [...Rt, [0, .2 + len], ...Lt], pal.aL, pal.m, { inset: .016, edgeEm: '#6a3a00' });
    if (R() >= 1) noOL(box(g, .012, .05, len * .8, pal.c, 0, 0, .24 + len * .4, glowB));
    if (R() >= 2) { motes(g, 8, w * 1.8, .3, .2 + len, '#ffb040'); glowBall(g, .04, pal.g, 0, 0, .17); }
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, '#7a3a10');
    grip(g, -.14, .12, .034 * k.s, '#7a3a10', '#4a1e08', 3);
    const z = k.len - .14 * k.s, S = k.s, fl = [[.04, z - .1 * S]];
    for (let i = 0; i <= 8; i++) { const t = i / 8, a = -1.1 + t * 2.2, r = (.24 + (i % 2) * .06) * S; fl.push([.04 + Math.cos(a) * r, z + Math.sin(a) * r * .95]); }
    fl.push([.04, z + .1 * S]);
    blade(g, fl, pal.aL, pal.m, { inset: .02, edgeEm: '#6a3a00' });
    if (k.two) blade(g, mirrorX(fl), pal.aL, pal.m, { inset: .02, edgeEm: '#6a3a00' });
    sunWheel(g, .03, z, .06 * S, pal, 8);
    if (R() >= 2) { motes(g, 8, .3 * S, z - .2, z + .2, '#ffb040'); }
  },
  spear(g, k) {
    haft(g, -.6, 1.5, .027, '#7a3a10');
    grip(g, -.42, -.16, .032, '#7a3a10', '#4a1e08', 2); grip(g, .34, .58, .031, '#7a3a10', '#4a1e08', 2);
    px(rod(g, .036, .006, -.6, -.84, pal.m, 5), 'rod');
    sunWheel(g, 0, 1.5, .09, pal, 10);
    const fl = [[.025, 1.56]]; for (let i = 1; i <= 6; i++) fl.push([(.07 - i * .009) * (i % 2 ? 1.25 : .85), 1.56 + i * .09]);
    fl.push([0, 2.16]); blade(g, sym(fl), pal.aL, pal.m, { inset: .014, edgeEm: '#6a3a00' });
    if (R() >= 2) motes(g, 8, .12, 1.55, 2.1, '#ffb040');
  },
  shield(F) { // a sun of gold with flame rays, a white-hot heart
    cyl0(F, .36, .06, pal.m, 0, 0, 0, 'y').castShadow = true;
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, L = i % 2 ? .1 : .16, r = plate(F, [[-.04, 0], [.04, 0], [.01, L * .6], [0, L]], .04, i % 2 ? pal.mL : pal.c, pal.m, .008); r.position.set(Math.cos(a) * .36, 0, Math.sin(a) * .36); r.rotation.y = HP - a; }
    const rim = M(F, torusGeo(.36, .03), pal.mD, 0, 0, 0); rim.rotation.x = HP;
    const h = noOL(cyl0(F, .14, .04, pal.aL, 0, .04, 0, 'y', R() >= 1 ? glowB : undefined)); h.userData.boss = true;
    if (R() >= 2) motes(F, 7, .4, -.1, .1, '#ffb040');
  },
});
function sunWheel(p, x, z, r, pal, n) { const d = cyl0(p, r, .05, pal.m, x, 0, z, 'y'); d.castShadow = true; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, s = noOL(flat(p, [[-.01, 0], [.01, 0], [0, r * .7]], .04, pal.mL)); s.position.set(x + Math.cos(a) * r, 0, z + Math.sin(a) * r); s.rotation.y = HP - a; } noOL(ball(p, r * .45, pal.aL, x, .02, z, 0, R() >= 1 ? glowB : undefined)); }
// ---- 11 SHADOWS OF STYX: spectral dark metal, ghost-teal edges, an obol pommel, wisps
SETK.styx = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .028 * k.gs, pal.c, '#0a0a10', 3);
    const ob = cyl0(g, .045 * k.gs, .015, '#c8b070', 0, 0, -.16 * k.gl, 'x'); ob.castShadow = true; // Charon's obol
    const gd = [[.16 * k.gs, .12], [.12 * k.gs, .18], [-.12 * k.gs, .18], [-.16 * k.gs, .12], [-.06, .15], [.06, .15]]; plate(g, gd, .04, pal.m, pal.mL, .008);
    const n = 6, pts = [[w, .2]]; for (let i = 1; i < n; i++) pts.push([w * (1 - i / n * .5) - (i % 2) * w * .3, .2 + len * i / n]); pts.push([0, .2 + len * 1.05]); for (let i = n - 1; i >= 1; i--) pts.push([-w * (1 - i / n * .5), .2 + len * i / n]); pts.push([-w, .2]);
    blade(g, pts, pal.a, pal.m, { inset: .016, edgeGlow: R() >= 1 });
    if (R() >= 1) wisp(g, 0, .2 + len * .5, len * .4, pal);
    if (R() >= 2) motes(g, 7, w * 2, .3, .2 + len, pal.g);
  },
  axe(g, k) { // a ferryman's reaping curve
    haft(g, -.14, k.len, .028 * k.s, '#1e1c26');
    grip(g, -.14, .12, .032 * k.s, pal.c, '#0a0a10', 3);
    const z = k.len - .12 * k.s, S = k.s, o = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; o.push([.03 + t * .32 * S, z + .06 * S - Math.sin(t * PI * .8) * .06 * S - t * t * .25 * S]); }
    for (let i = 10; i >= 0; i--) { const t = i / 10; o.push([.03 + t * .28 * S, z - .04 * S - Math.sin(t * PI * .8) * .02 * S - t * t * .28 * S]); }
    blade(g, o, pal.a, pal.m, { inset: .014, edgeGlow: R() >= 1 });
    if (k.two) blade(g, mirrorX(o.map(([x, zz]) => [x * .6, zz])), pal.a, pal.m, { inset: .012, edgeGlow: R() >= 1 });
    const lamp = ball(g, .035, pal.g, 0, 0, k.len + .05, 0, glowB); noOL(lamp);
    if (R() >= 2) wisp(g, .1 * S, z - .1, .3, pal);
  },
  spear(g, k) {
    haft(g, -.6, 1.5, .025, '#1e1c26');
    grip(g, -.42, -.16, .03, pal.c, '#0a0a10', 2); grip(g, .34, .58, .029, pal.c, '#0a0a10', 2);
    px(rod(g, .03, .006, -.6, -.82, pal.m, 5), 'rod');
    blade(g, [[.02, 1.5], [.1, 1.62], [.04, 1.7], [.07, 1.86], [0, 2.1], [-.06, 1.86], [-.03, 1.7], [-.09, 1.62], [-.02, 1.5]], pal.a, pal.m, { inset: .012, edgeGlow: R() >= 1 });
    noOL(ball(g, .03, pal.g, 0, 0, 1.46, 0, glowB));
    if (R() >= 2) wisp(g, 0, 1.4, .5, pal);
  },
  shield(F) { // a dark round with a ferry, the river in teal and a ring of coins
    cyl0(F, .42, .05, pal.m, 0, 0, 0, 'y').castShadow = true;
    const rim = M(F, torusGeo(.42, .03), pal.mL, 0, 0, 0); rim.rotation.x = HP;
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; noOL(cyl0(F, .03, .015, '#c8b070', Math.cos(a) * .34, .04, Math.sin(a) * .34, 'y')); }
    for (let i = 0; i < 3; i++) noOL(box(F, .5 - i * .1, .02, .025, pal.a, -.12 - i * .07, .05, 0, R() >= 1 ? glowB : undefined));
    plate(F, [[.0, -.16], [.06, -.12], [.06, .12], [0, .16]], .03, '#3a2a20', '#1e140e', .006).position.y = .05; // the ferry
    noOL(box(F, .2, .01, .01, '#3a2a20', .12, .06, .05)).rotation.y = .4;
    if (R() >= 2) motes(F, 7, .3, -.1, .1, pal.g);
  },
});
function wisp(p, x, z, len, pal) { const pts = []; for (let i = 0; i < 6; i++) pts.push([x + Math.sin(i * 1.4) * .04, .03, z - len / 2 + i * len / 5]); chain(p, pts, .012, .004, pal.g, 4, glowB); }
// ---- 12 CHAINS OF THE TITANS: massive dark metal slabs, molten cracks, chain-wrapped hilts
SETK.titans = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.13 * k.gl, .14, .034 * k.gs, '#2a1e18', '#140e0a', 3);
    chainLinks(g, [[0, 0, -.14 * k.gl], [.04, 0, -.24 * k.gl], [.02, 0, -.34 * k.gl]], pal);
    px(box(g, .3 * k.gs, .1, .12, pal.mD, 0, 0, .17), 'stone');
    const slab = [[w * 1.3, .22], [w * 1.35, .22 + len * .8], [w * .4, .22 + len], [-w * 1.3, .22 + len * .9], [-w * 1.35, .22]];
    blade(g, slab, pal.mL, pal.m, { t: .06, inset: .02 });
    for (const [x, z, a] of [[w * .4, .35, .4], [-w * .3, .55, -.5], [w * .2, .75, .2]]) noOL(box(g, .012, .07, len * .18, pal.a, x, 0, .22 + len * z, R() >= 1 ? glowB : undefined)).rotation.y = a;
    for (const zz of [.25, .5]) chainLinks(g, [[-w * 1.35, 0, .22 + len * zz], [w * 1.35, 0, .22 + len * zz + .02]], pal, true);
    if (R() >= 2) motes(g, 6, w * 2, .3, .2 + len, pal.aL);
  },
  axe(g, k) {
    haft(g, -.16, k.len, .04 * k.s, pal.mD);
    grip(g, -.16, .12, .044 * k.s, '#2a1e18', '#140e0a', 3);
    const z = k.len - .14 * k.s, S = k.s;
    const cl = [[.04, z - .16 * S], [.36 * S, z - .22 * S], [.38 * S, z + .22 * S], [.04, z + .18 * S]];
    blade(g, cl, pal.mL, pal.m, { t: .06, inset: .024 });
    if (k.two) blade(g, mirrorX(cl.map(([x, zz]) => [x * .55, zz])), pal.mL, pal.m, { t: .06, inset: .02 });
    for (const [x, zz, a] of [[.2, -.05, .5], [.27, .1, -.4]]) noOL(box(g, .012, .07, .14 * S, pal.a, x * S, 0, z + zz * S, R() >= 1 ? glowB : undefined)).rotation.y = a;
    chainLinks(g, [[0, 0, z - .2 * S], [.06, 0, z - .34 * S], [.03, 0, z - .48 * S], [-.02, 0, z - .6 * S]], pal);
    if (R() >= 2) motes(g, 6, .3 * S, z - .2, z + .2, pal.aL);
  },
  spear(g, k) {
    haft(g, -.6, 1.48, .032, pal.mD);
    grip(g, -.42, -.16, .036, '#2a1e18', '#140e0a', 2); grip(g, .34, .58, .035, '#2a1e18', '#140e0a', 2);
    px(box(g, .08, .08, .16, pal.m, 0, 0, -.66), 'stone');
    blade(g, [[.06, 1.48], [.13, 1.66], [.08, 1.95], [0, 2.1], [-.08, 1.95], [-.13, 1.66], [-.06, 1.48]], pal.mL, pal.m, { t: .06, inset: .022 });
    noOL(box(g, .014, .07, .4, pal.a, 0, 0, 1.75, R() >= 1 ? glowB : undefined));
    chainLinks(g, [[0, 0, 1.44], [.05, 0, 1.3], [.02, 0, 1.16]], pal);
    if (R() >= 2) motes(g, 6, .14, 1.55, 2.05, pal.aL);
  },
  shield(F) { // a slab of black metal bound by crossed chains, molten cracks
    const sq = [[.46, .34], [.46, -.34], [-.46, -.34], [-.46, .34]];
    plate(F, sq, .08, pal.m, pal.mL, .018).castShadow = true;
    for (const s of [-1, 1]) chainLinks(F, [[-.46, .06, s * .34], [.46, .06, -s * .34]], pal, true);
    for (const [x, z, a] of [[.2, .1, .4], [-.15, -.15, -.6], [.05, .22, 1.2]]) noOL(box(F, .2, .012, .014, pal.a, x, .06, z, R() >= 1 ? glowB : undefined)).rotation.y = a;
    for (const [x, z] of [[.4, .28], [.4, -.28], [-.4, .28], [-.4, -.28]]) noOL(ball(F, .03, pal.mL, x, .06, z, 0));
    if (R() >= 2) motes(F, 6, .35, -.1, .1, pal.aL);
  },
});
function chainLinks(p, pts, pal, flatOn) { // links of chain along a polyline
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / .07));
    for (let j = 0; j < n; j++) { const t = (j + .5) / n, l = M(p, torusGeo(.028, .009), pal.mL, a[0] + (b[0] - a[0]) * t, a[1] + (flatOn ? .04 : 0), a[2] + (b[2] - a[2]) * t); l.rotation.set(j % 2 ? HP : 0, Math.atan2(b[0] - a[0], b[2] - a[2]), 0); l.userData.px = 'chain'; }
  }
}
// ---- 13 AEGIS OF ATHENA: refined bronze and gold, owl-wing guards, geometric meander, a gorgoneion
SETK.athena = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.c, '#14244a', 3);
    owlHead(g, 0, -.17 * k.gl, .045 * k.gs, pal);
    for (const s of [-1, 1]) { const wg = pivot(g, s * .03, 0, .16); wg.rotation.y = s * .3; plate(wg, [[0, 0], [s * .15 * k.gs, -.02], [s * .17 * k.gs, .04], [s * .06, .05]], .035, pal.m, pal.mL, .008); }
    blade(g, sym([[w * .85, .2], [w * 1.0, .2 + len * .2], [w * .9, .2 + len * .7], [w * .5, .2 + len * .9], [0, .2 + len]]), pal.mL, pal.m, { fuller: [pal.a, .26, .2 + len * .65, .016] });
    if (R() >= 1) for (let i = 0; i < 4; i++) noOL(box(g, w * 1.2, .044, .012, pal.mD, 0, 0, .3 + i * .05));
    if (R() >= 2) { gem(g, 0, .03, .16, .026, '#7ac8ff', pal.m); px(blade(g, sym([[w * .25, .3], [w * .2, .2 + len * .82], [0, .2 + len * .96]]), pal.g, pal.g, { edgeGlow: true, coreGlow: true, t: .05 }).e, 'edge'); }
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, '#4a3018');
    grip(g, -.14, .12, .034 * k.s, pal.c, '#14244a', 3);
    const z = k.len - .14 * k.s, S = k.s;
    const wing = [[.035, z - .08 * S], [.14 * S, z - .14 * S], [.24 * S, z - .24 * S], [.3 * S, z - .14 * S], [.32 * S, z], [.3 * S, z + .14 * S], [.24 * S, z + .24 * S], [.14 * S, z + .14 * S], [.035, z + .08 * S]];
    blade(g, wing, pal.mL, pal.m, { inset: .02 });
    for (let i = 0; i < 3; i++) noOL(box(g, .012, .05, .3 * S, pal.mD, (.12 + i * .06) * S, 0, z));
    if (k.two) blade(g, mirrorX(wing), pal.mL, pal.m, { inset: .02 });
    owlHead(g, 0, k.len + .04, .05 * S, pal);
    if (R() >= 2) gem(g, .06 * S, .035, z, .026, '#7ac8ff', pal.m);
  },
  spear(g, k) {
    haft(g, -.6, 1.5, .027, '#4a3018');
    grip(g, -.42, -.16, .032, pal.c, '#14244a', 2); grip(g, .34, .58, .031, pal.c, '#14244a', 2);
    px(rod(g, .036, .006, -.6, -.84, pal.m, 5), 'rod');
    blade(g, sym([[.03, 1.52], [.09, 1.62], [.09, 1.72], [.05, 1.9], [0, 2.1]]), pal.mL, pal.m, { fuller: [pal.a, 1.56, 1.98, .016] });
    for (const s of [-1, 1]) { const wg = pivot(g, s * .03, 0, 1.5); wg.rotation.y = s * .2; plate(wg, [[0, 0], [s * .12, -.06], [s * .13, 0], [s * .05, .03]], .03, pal.m, pal.mL, .006); }
    if (R() >= 2) owlHead(g, 0, 1.46, .035, pal);
  },
  shield(F) { // the aegis: a gorgoneion at the heart, a meander ring, owl eyes in gold
    const d = px(ball(F, .43, pal.m, 0, 0, 0, 2), 'shieldface'); d.scale.set(1, .2, 1);
    const rim = M(F, torusGeo(.43, .035), pal.mL, 0, 0, 0); rim.rotation.x = HP;
    for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2; noOL(box(F, .04, .015, .04, i % 2 ? pal.a : pal.mD, Math.cos(a) * .33, .06, Math.sin(a) * .33)).rotation.y = -a; }
    const face = ball(F, .13, '#d8c8a8', 0, .06, 0, 1); face.scale.set(1, .45, 1);
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2, s = noOL(cone(F, .018, .09, '#4a8a5a', Math.cos(a) * .15, .08, Math.sin(a) * .15, 4)); s.rotation.order = 'YXZ'; s.rotation.y = -a + HP; s.rotation.x = HP; }
    for (const s of [-1, 1]) noOL(ball(F, .024, R() >= 1 ? '#bff4ff' : '#3a2a20', .03, .12, s * .045, 0, R() >= 1 ? glowB : undefined));
    if (R() >= 2) motes(F, 6, .38, -.1, .1, pal.g);
  },
});
function owlHead(p, x, z, r, pal) { const h = ball(p, r, pal.m, x, 0, z, 1); h.scale.set(1, .8, 1); for (const s of [-1, 1]) { noOL(ball(p, r * .32, R() >= 1 ? '#ffd84a' : pal.aL, x + s * r * .4, r * .55, z + r * .1, 0, R() >= 1 ? glowB : undefined)); px(cone(p, r * .25, r * .6, pal.m, x + s * r * .55, 0, z + r * .8, 4), 'rod').rotation.x = HP; } }
// ---- 14 ZEUS' TEMPEST: storm silver, zig-zag bolt blades, blue electric cores, a thunder-eagle wing guard
SETK.zeus = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.c, '#141c34', 3);
    noOL(ball(g, .04 * k.gs, pal.a, 0, 0, -.16 * k.gl, 0, R() >= 1 ? glowB : undefined));
    for (const s of [-1, 1]) { const wg = pivot(g, 0, 0, .15); plate(wg, [[0, -.02], [s * .18 * k.gs, .04], [s * .14 * k.gs, .08], [s * .1, .03], [s * .04, .06]], .035, pal.m, pal.mL, .008); }
    const z0 = .2, L = len, pts = [[w, z0], [w * 1.1, z0 + L * .3], [w * 1.6, z0 + L * .32], [w * .9, z0 + L * .62], [w * 1.3, z0 + L * .64], [0, z0 + L], [-w * .7, z0 + L * .6], [-w * 1.2, z0 + L * .58], [-w * .9, z0 + L * .3], [-w, z0]];
    blade(g, pts, pal.mL, pal.m, { inset: .016 });
    noOL(box(g, .01, .05, L * .85, pal.a, 0, 0, z0 + L * .45, R() >= 1 ? glowB : undefined)).rotation.y = .06;
    if (R() >= 2) { for (let i = 0; i < 3; i++) noOL(box(g, .008, .06, .14, pal.aL, w * (i % 2 ? 1.1 : -1.1), 0, z0 + L * (.25 + i * .25), glowB)).rotation.y = i % 2 ? .6 : -.6; }
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, pal.mD);
    grip(g, -.14, .12, .034 * k.s, pal.c, '#141c34', 3);
    const z = k.len - .14 * k.s, S = k.s;
    const bolt = [[.04, z + .08 * S], [.16 * S, z + .18 * S], [.12 * S, z + .06 * S], [.3 * S, z + .14 * S], [.22 * S, z - .02 * S], [.34 * S, z - .2 * S], [.14 * S, z - .08 * S], [.04, z - .08 * S]];
    blade(g, bolt, pal.mL, pal.m, { inset: .018 });
    if (k.two) blade(g, mirrorX(bolt), pal.mL, pal.m, { inset: .018 });
    noOL(ball(g, .04 * S, pal.a, 0, .03, z, 0, R() >= 1 ? glowB : undefined));
    if (R() >= 2) motes(g, 7, .28 * S, z - .2, z + .2, pal.aL);
  },
  spear(g, k) { // a thunderbolt: three jags of light on a silver haft
    haft(g, -.6, 1.5, .027, pal.mD);
    grip(g, -.42, -.16, .032, pal.c, '#141c34', 2); grip(g, .34, .58, .031, pal.c, '#141c34', 2);
    px(rod(g, .036, .006, -.6, -.84, pal.m, 5), 'rod');
    blade(g, [[.03, 1.5], [.1, 1.66], [.04, 1.7], [.12, 1.88], [0, 2.14], [-.05, 1.84], [-.11, 1.8], [-.04, 1.66], [-.09, 1.62], [-.03, 1.5]], pal.mL, pal.m, { inset: .014 });
    noOL(box(g, .01, .04, .5, pal.a, 0, 0, 1.8, R() >= 1 ? glowB : undefined));
    if (R() >= 2) motes(g, 8, .14, 1.5, 2.1, pal.aL);
  },
  shield(F) { // a storm-silver round with a thunder-eagle and bolts in its talons
    cyl0(F, .42, .06, pal.m, 0, 0, 0, 'y').castShadow = true;
    const rim = M(F, torusGeo(.42, .035), pal.mL, 0, 0, 0); rim.rotation.x = HP;
    for (const s of [-1, 1]) plate(F, [[.05, 0], [.2, s * .3], [.0, s * .34], [-.08, s * .2], [-.02, s * .05]], .03, pal.mL, pal.mD, .008).position.y = .04; // spread wings
    ball(F, .07, pal.mL, .12, .05, 0, 1).scale.y = .5;
    for (const s of [-1, 1]) noOL(flat(F, [[-.1, s * .06], [-.2, s * .14], [-.16, s * .1], [-.32, s * .18]], .02, pal.a, R() >= 1 ? glowB : undefined)).position.y = .07;
    if (R() >= 2) motes(F, 8, .38, -.1, .1, pal.aL);
  },
});
// ---- 15 NEMESIS' JUDGMENT: black ceremonial steel, crimson, a balance of scales, an executioner's line
SETK.nemesis = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.a, '#2a0408', 3);
    gem(g, 0, 0, -.16 * k.gl, .03 * k.gs, pal.aL, pal.mL);
    scalesGuard(g, .16, .16 * k.gs, pal);
    blade(g, sym([[w * 1.05, .2], [w * 1.05, .2 + len * .9], [0, .2 + len]]), pal.mL, pal.m, { fuller: [pal.a, .26, .2 + len * .8, .016, R() >= 1] });
    if (R() >= 2) for (const s of [-1, 1]) noOL(box(g, .008, .05, len * .8, pal.aL, s * w * .95, 0, .2 + len * .45, glowB));
  },
  axe(g, k) { // an executioner's axe, broad and square
    haft(g, -.14, k.len, .03 * k.s, '#1a1214');
    grip(g, -.14, .12, .034 * k.s, pal.a, '#2a0408', 3);
    const z = k.len - .14 * k.s, S = k.s;
    const ex = [[.035, z - .06 * S], [.12 * S, z - .14 * S], [.34 * S, z - .2 * S], [.36 * S, z + .14 * S], [.2 * S, z + .18 * S], [.035, z + .06 * S]];
    blade(g, ex, pal.mL, pal.m, { inset: .02 });
    if (k.two) { const sp = cone(g, .03 * S, .2 * S, pal.mD, -.1 * S, 0, z, 4); sp.rotation.z = HP; }
    noOL(box(g, .012, .05, .3 * S, pal.a, .3 * S, 0, z, R() >= 1 ? glowB : undefined));
    scalesGuard(g, k.len + .02, .12 * S, pal);
    if (R() >= 2) motes(g, 6, .26 * S, z - .2, z + .2, pal.aL);
  },
  spear(g, k) {
    haft(g, -.6, 1.48, .026, '#1a1214');
    grip(g, -.42, -.16, .031, pal.a, '#2a0408', 2); grip(g, .34, .58, .03, pal.a, '#2a0408', 2);
    px(rod(g, .034, .006, -.6, -.84, pal.m, 5), 'rod');
    scalesGuard(g, 1.5, .12, pal);
    blade(g, sym([[.03, 1.54], [.05, 1.94], [0, 2.12]]), pal.mL, pal.m, { fuller: [pal.a, 1.58, 2.02, .014, R() >= 1] });
    if (R() >= 2) glowBall(g, .024, pal.aL, 0, 0, 1.54);
  },
  shield(F) { // a black kite with a crimson balance and a sword through it
    const kite = [[.52, 0], [.34, .32], [-.12, .34], [-.58, 0], [-.12, -.34], [.34, -.32]];
    px(flat(F, kite.map(([x, z]) => [x * 1.05, z * 1.08]), .045, pal.mL), 'rim').castShadow = true;
    px(flat(F, kite, .055, pal.m), 'plate').position.y = .006;
    noOL(box(F, .8, .02, .03, pal.mL, -.02, .05, 0));
    noOL(box(F, .03, .02, .4, pal.a, .22, .05, 0));
    for (const s of [-1, 1]) { const pan = noOL(cyl0(F, .07, .02, pal.a, .04, .05, s * .18, 'y')); pan.userData.boss = true; noOL(box(F, .18, .01, .008, pal.aL, .13, .055, s * .18)); }
    if (R() >= 2) gem(F, .3, .07, 0, .04, pal.aL);
  },
});
function scalesGuard(p, z, r, pal) {
  px(box(p, r * 2.1, .04, .04, pal.mL, 0, 0, z), 'band');
  for (const s of [-1, 1]) { px(seg(p, [s * r, 0, z], [s * r, 0, z - .05], .006, .006, pal.mL, 4), 'rod'); const pan = cyl0(p, r * .3, .02, pal.a, s * r, 0, z - .06, 'z'); pan.castShadow = true; }
  noOL(ball(p, r * .2, pal.a, 0, .02, z + .02, 0));
}
// ---- 16 CROWN OF TARTARUS: abyssal purple metal, hooked infernal edges, ember seams, horned crowns
SETK.tartarus = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.c, '#0e0414', 3);
    hornCrown(g, 0, -.17 * k.gl, .05 * k.gs, pal);
    for (const s of [-1, 1]) chain(g, [[0, 0, .15], [s * .1 * k.gs, 0, .15], [s * .16 * k.gs, 0, .22], [s * .14 * k.gs, 0, .28]], .022, .006, pal.mD, 4);
    const pts = [[w, .2], [w * 1.1, .2 + len * .5], [w * 1.8, .2 + len * .78], [w * 1.2, .2 + len * .8], [0, .2 + len], [-w * .8, .2 + len * .7], [-w * 1.3, .2 + len * .45], [-w * .9, .2 + len * .4], [-w, .2]];
    blade(g, pts, pal.mL, pal.m, { inset: .016 });
    noOL(box(g, .01, .05, len * .7, pal.a, 0, 0, .2 + len * .4, R() >= 1 ? glowB : undefined));
    if (R() >= 2) motes(g, 7, w * 2, .3, .2 + len, pal.g);
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, pal.mD);
    grip(g, -.14, .12, .034 * k.s, pal.c, '#0e0414', 3);
    const z = k.len - .14 * k.s, S = k.s;
    const hook = [[.035, z - .06 * S], [.2 * S, z - .1 * S], [.36 * S, z - .26 * S], [.3 * S, z - .06 * S], [.34 * S, z + .12 * S], [.22 * S, z + .22 * S], [.18 * S, z + .1 * S], [.035, z + .06 * S]];
    blade(g, hook, pal.mL, pal.m, { inset: .018 });
    if (k.two) blade(g, mirrorX(hook), pal.mL, pal.m, { inset: .018 });
    noOL(box(g, .01, .05, .3 * S, pal.a, .28 * S, 0, z, R() >= 1 ? glowB : undefined)).rotation.y = .3;
    hornCrown(g, 0, k.len + .04, .05 * S, pal);
    if (R() >= 2) motes(g, 7, .3 * S, z - .2, z + .2, pal.g);
  },
  spear(g, k) {
    haft(g, -.6, 1.5, .027, pal.mD);
    grip(g, -.42, -.16, .032, pal.c, '#0e0414', 2); grip(g, .34, .58, .031, pal.c, '#0e0414', 2);
    px(rod(g, .036, .006, -.6, -.84, pal.m, 5), 'rod');
    hornCrown(g, 0, 1.5, .06, pal);
    blade(g, [[.03, 1.54], [.08, 1.7], [.15, 1.76], [.06, 1.84], [0, 2.12], [-.07, 1.82], [-.04, 1.68], [-.03, 1.54]], pal.mL, pal.m, { inset: .014 });
    if (R() >= 2) motes(g, 7, .14, 1.55, 2.1, pal.g);
  },
  shield(F) { // a horned round of abyssal metal around an open chasm of fire
    cyl0(F, .42, .06, pal.m, 0, 0, 0, 'y').castShadow = true;
    const rim = M(F, torusGeo(.42, .035), pal.mD, 0, 0, 0); rim.rotation.x = HP;
    for (const s of [-1, 1]) chain(F, [[.2, .04, s * .3], [.36, .08, s * .4], [.5, .14, s * .3], [.52, .18, s * .18]], .04, .01, pal.mD, 5);
    const pit = noOL(cyl0(F, .15, .03, '#0a020e', 0, .04, 0, 'y')); pit.userData.boss = true;
    const ring = noOL(M(F, torusGeo(.15, .02), pal.a, 0, .06, 0, R() >= 1 ? glowB : undefined)); ring.rotation.x = HP; ring.userData.boss = true;
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; noOL(box(F, .12, .012, .014, pal.a, Math.cos(a) * .26, .05, Math.sin(a) * .26)).rotation.y = -a + .3; }
    if (R() >= 2) motes(F, 7, .35, -.1, .1, pal.g);
  },
});
function hornCrown(p, x, z, r, pal) { const c = tcyl(p, r, r * 1.1, r * 1.2, pal.mD, x, 0, z, 8); c.rotation.x = HP; for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; px(cone(p, r * .3, r * 1.2, pal.mL, x + Math.cos(a) * r, Math.sin(a) * r, z - r * .8, 4), 'bone').rotation.x = -HP; } }
// ---- 17 CHAOS: void plates with gaps of crimson light, floating shards, impossible angles
SETK.chaos = (pal) => ({
  sword(g, k) {
    const { len, w } = k;
    grip(g, -.12 * k.gl, .14, .03 * k.gs, pal.c, '#05030a', 3);
    crystal(g, [0, 0, -.14 * k.gl], [0, 0, -1], .1 * k.gs, .03, pal.g, true);
    for (const s of [-1, 1]) crystal(g, [s * .03, 0, .16], [s, 0, .3], .14 * k.gs, .025, s > 0 ? pal.a : pal.g, true);
    voidBlade(g, .2, len, w, pal);
    if (R() >= 2) motes(g, 9, w * 2.2, .3, .2 + len * 1.1, pal.a);
  },
  axe(g, k) {
    haft(g, -.14, k.len, .03 * k.s, pal.mD);
    grip(g, -.14, .12, .034 * k.s, pal.c, '#05030a', 3);
    const z = k.len - .14 * k.s, S = k.s;
    const sh = [[[.04, z - .1 * S], [.2 * S, z - .2 * S], [.16 * S, z - .02 * S], [.04, z]], [[.18 * S, z - .01 * S], [.34 * S, z - .14 * S], [.36 * S, z + .08 * S], [.2 * S, z + .06 * S]], [[.04, z + .03 * S], [.18 * S, z + .1 * S], [.26 * S, z + .22 * S], [.04, z + .12 * S]]];
    sh.forEach((s, i) => glowPlate(g, s, .04, i % 2 ? pal.m : pal.mL, i % 2 ? pal.a : pal.g, .012));
    if (k.two) sh.forEach((s, i) => glowPlate(g, mirrorX(s), .04, i % 2 ? pal.mL : pal.m, i % 2 ? pal.g : pal.a, .012));
    crystal(g, [0, 0, k.len], [0, 0, 1], .14 * S, .03, pal.a, true);
    if (R() >= 2) motes(g, 8, .32 * S, z - .2, z + .2, pal.a);
  },
  spear(g, k) {
    haft(g, -.6, 1.48, .027, pal.mD);
    grip(g, -.42, -.16, .032, pal.c, '#05030a', 2); grip(g, .34, .58, .031, pal.c, '#05030a', 2);
    crystal(g, [0, 0, -.6], [0, 0, -1], .2, .03, pal.g, true);
    const sh = [[[.03, 1.5], [.1, 1.62], [.02, 1.7]], [[-.03, 1.56], [-.11, 1.7], [-.02, 1.84]], [[.02, 1.74], [.08, 1.9], [0, 2.14], [-.04, 1.9]]];
    sh.forEach((s, i) => glowPlate(g, s, .04, i % 2 ? pal.m : pal.mL, i % 2 ? pal.a : pal.g, .01));
    if (R() >= 2) motes(g, 8, .14, 1.5, 2.15, pal.a);
  },
  shield(F) { // a shattered round: broken plates of void with open seams, a black hole at the boss
    for (let i = 0; i < 7; i++) {
      const a0 = i / 7 * PI * 2 + .05, a1 = (i + 1) / 7 * PI * 2 - .05, r0 = .14, r1 = .46 + (i % 2) * .04, pts = [];
      for (let k = 0; k <= 4; k++) { const a = a0 + (a1 - a0) * k / 4; pts.push([Math.cos(a) * r1, Math.sin(a) * r1]); }
      for (let k = 4; k >= 0; k--) { const a = a0 + (a1 - a0) * k / 4; pts.push([Math.cos(a) * r0, Math.sin(a) * r0]); }
      glowPlate(F, pts, .05, i % 2 ? pal.m : pal.c, i % 2 ? pal.a : pal.g, .016);
    }
    const hole = noOL(ball(F, .12, '#05030a', 0, .02, 0, 1)); hole.scale.set(1, .4, 1); hole.userData.boss = true;
    const rg = noOL(M(F, torusGeo(.13, .014), pal.a, 0, .04, 0, { basic: true })); rg.rotation.x = HP; rg.userData.boss = true;
    for (const [x, z] of [[.5, .2], [-.48, -.22], [.12, -.52]]) crystal(F, [x, .02, z], [x, .2, z], .1, .025, R() >= 1 ? pal.a : pal.g, true);
  },
});
// a blade in broken pieces with gaps of light between them (Chaos)
export function voidBlade(g, z0, len, w, pal, n = 4) {
  for (let i = 0; i < n; i++) {
    const a = z0 + len * i / n + .02, b = z0 + len * (i + 1) / n - .02, wa = w * (1 - .3 * i / n), wb = i === n - 1 ? 0 : w * (1 - .3 * (i + 1) / n), off = (i % 2 ? .012 : -.012);
    const pts = i === n - 1 ? [[wa + off, a], [off, b + len * .08], [-wa + off, a]] : [[wa + off, a], [wb + off, b], [-wb + off, b], [-wa + off, a]];
    glowPlate(g, pts, .035, i % 2 ? pal.m : pal.mL, i % 2 ? pal.a : pal.g, .01);
  }
}

// -------------------------------------------------------------------------------------- the category assemblies
// sizes per category: blade length / width, grip length / girth scale, haft length / head scale
const SWORD_K = { sword1: { len: .82, w: .05, gl: 1, gs: 1 }, sword2: { len: 1.28, w: .074, gl: 1.9, gs: 1.35, two: true }, dualSword: { len: .62, w: .042, gl: .9, gs: .9, dual: true } };
const AXE_K = { axe1: { len: .74, s: 1 }, axe2: { len: 1.22, s: 1.45, two: true }, dualAxe: { len: .56, s: .78, dual: true } };
function setBuilder(def) {
  const S = SET_BY[def.setId], kit = () => SETK[S.id](S.pal), c = def.cat;
  if (SWORD_K[c]) {
    const fn = (g) => { const K = { ...SWORD_K[c] }; if (c === 'sword2') { grip(g, -.34, -.12, .034, S.pal.l, '#1a1210', 2); } kit().sword(g, K); };
    return c === 'dualSword' ? { right: fn } : fn; // (no left: makeWeapon builds the left hand's blade as its mirror image)
  }
  if (AXE_K[c]) {
    const fn = (g) => kit().axe(g, { ...AXE_K[c] });
    return c === 'dualAxe' ? { right: fn } : fn;
  }
  if (c === 'spear2') return (g) => kit().spear(g, {});
  return null;
}
// pixel-dressing hints: the set's metal reads as metal, its accent as the engraving colour
for (const def of Object.values(BASES)) {
  if (def.kind !== 'set') continue;
  const S = SET_BY[def.setId];
  PXACC[def.id] = S.pal.a;
  if (def.cat === 'shield') SHIELD_BUILD[def.id] = (F) => kit0(S).shield(F);
  else if (!def.signature && setBuilder(def)) BUILD[def.id] = setBuilder(def);
}
function kit0(S) { return SETK[S.id](S.pal); }
KIT.SET_KITS = SETK; // Roy 03.12 (campaign only): js/campgear.js cuts its own weapons from these kits in its own colours

// -------------------------------------------------------------------------------------- Chaos signature weapons (spec 12)
const CHP = SET_BY.chaos.pal;
// Apeiron, Edge of Chaos: a massive impossible blade on the edge of being: a shifting violet-black core between two fractured
// outlines, fragments held apart in the air, a crimson seam, a hilt that bends where it should not
BUILD.set_chaos_apeiron = (g) => {
  grip(g, -.36, .16, .038, CHP.c, '#05030a', 4);
  crystal(g, [0, 0, -.36], [0, 0, -1], .16, .04, CHP.a, true);
  const gd = pivot(g, 0, 0, .2); gd.rotation.y = .18; // the crossguard sits at an impossible slant
  for (const s of [-1, 1]) glowPlate(gd, [[0, -.03], [s * .28, -.08], [s * .34, .04], [s * .08, .05]], .05, CHP.mL, CHP.g, .012);
  const L = 1.5, W = .11;
  glowPlate(g, [[W * .7, .26], [W * .9, .26 + L * .5], [W * .4, .26 + L * .92], [-W * .3, .26 + L * .88], [-W * .7, .26 + L * .4], [-W * .6, .26]], .05, '#05030a', CHP.g, .02); // the void core
  for (let i = 0; i < 5; i++) { // the fractured outline, in pieces held apart
    const z = .3 + i * L * .19, sx = i % 2 ? 1 : -1;
    glowPlate(g, [[sx * W * 1.1, z], [sx * W * 1.5, z + .1], [sx * W * 1.3, z + .24], [sx * W * .95, z + .16]], .04, i % 2 ? CHP.m : CHP.mL, i % 2 ? CHP.a : CHP.g, .01);
  }
  glowPlate(g, [[W * .5, .26 + L * .95], [0, .26 + L * 1.12], [-W * .5, .26 + L * .95]], .045, CHP.mL, CHP.a, .01);
  noOL(box(g, .012, .06, L * .8, CHP.a, W * .15, 0, .26 + L * .45, glowB)).rotation.y = .04; // the crimson seam
  for (const [x, y, z] of [[.22, .05, .7], [-.24, -.04, 1.1], [.18, .06, 1.45], [-.15, 0, .45], [.05, .1, 1.75]]) crystal(g, [x, y, z], [x * 2, y, .5], .1, .022, Math.abs(x) > .2 ? CHP.a : CHP.g, true);
  if (R() >= 1) motes(g, 10, .26, .4, 1.8, CHP.g);
  if (R() >= 2) motes(g, 8, .34, .4, 1.8, CHP.a);
};
// Ananke's Ruin: a monumental spear of inevitability: an asymmetrical head like a broken star, a counter-blade hooked back,
// rings of fragments orbiting the socket, a haft banded in black iron
BUILD.set_chaos_ananke = (g) => {
  haft(g, -.7, 1.62, .03, CHP.mD);
  for (let i = 0; i < 6; i++) px(band(g, .036, -.5 + i * .4, .03, CHP.mL), 'band');
  grip(g, -.44, -.16, .035, CHP.c, '#05030a', 2); grip(g, .34, .6, .034, CHP.c, '#05030a', 2);
  crystal(g, [0, 0, -.7], [0, 0, -1], .22, .04, CHP.g, true);
  glowPlate(g, [[.04, 1.62], [.26, 1.86], [.12, 1.9], [.08, 2.3], [0, 2.46], [-.05, 2.1], [-.04, 1.7]], .05, '#05030a', CHP.a, .018); // the main fang, swept to one side
  glowPlate(g, [[-.04, 1.66], [-.2, 1.7], [-.32, 1.56], [-.18, 1.62], [-.06, 1.6]], .04, CHP.mL, CHP.g, .012); // the hooked counter-blade
  for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; crystal(g, [Math.cos(a) * .12, Math.sin(a) * .12, 1.6], [Math.cos(a), Math.sin(a), .3], .07, .016, i % 2 ? CHP.a : CHP.g, true); }
  noOL(box(g, .01, .05, .6, CHP.a, .03, 0, 2.0, glowB)).rotation.y = -.1;
  if (R() >= 1) motes(g, 10, .2, 1.6, 2.4, CHP.g);
  if (R() >= 2) motes(g, 8, .3, 1.5, 2.4, CHP.a);
};
PXACC.set_chaos_apeiron = PXACC.set_chaos_ananke = CHP.a;
