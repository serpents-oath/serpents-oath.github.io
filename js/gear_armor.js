// Round 33 (Roy's MASTER spec 5, 12.3, 13, 26): the armour of the 17 sets (helmet, full-body armour, boots) and the eight
// set wings (Helios to Chaos), each its own procedural model in the set's design language (not a recolour): the shapes,
// the motif and the finishes differ, the set's palette ties them together. Authored like weapons.js's GEAR_BUILD entries:
// helmets in head space (skull centre y .19, brow y .27, face +z), body armour in torso space (the cuirass y .13-.59,
// arm pieces on b('armL') / b('armR')), boots one per knee (bootPair), wings on wingRig (their two pivots carry
// userData.wing, so models.js beats, folds and hovers them like every other pair).
// Rarity (BUILD_CTX.item.grade, R()): NORMAL the plain piece; EPIC more ornament and a controlled glow; LEGENDARY a distinctive
// finish (glowing seams, a halo, motes). weapons.js glowTree adds the rarity's own sheen on top.
import { KIT } from './weapons.js';
import { SET_BY, BASES } from './catalog.js';
import { R, gem, glowBall, motes } from './gearkit.js';

const { THREE, box, tcyl, ball, cone, pivot, M, flat, seg, chain, noOL, px, plate, cyl0, crystal, glowPlate, featherPts, petalPts, torusGeo,
  cap, plume, cheekGuards, cuiR, cuirass, cuiBand, onCui, belt, epomides, pauldrons, pteruges, bootPair, bootFoot, shinR, shin, shinBand,
  featherWing, wingRig, GEAR_BUILD, PXFAM, PXACC, HP, PI } = KIT;
const glowB = { basic: true, noShadow: true };
const nS = { noShadow: true };
const front = (y, d = 0) => cuiR(y) * .74 + d; // the cuirass's front surface at height y

// ---- shared shapes
function helmShell(h, color, th = PI * .56, sz = 1.08) { const c = cap(h, .262, th, color, .27, -.02); c.scale.set(1, 1.02, sz); return c; }
function brim(h, y, color, r = .264, sz = 1.08, w = .032) { const b = px(tcyl(h, r, r, w, color, 0, y, -.02, 16), 'band'); b.scale.z = sz; return b; }
// round 33 (GEAR): the nasal a tapered bar with a rounded tip, the neck guard a flared plate with a scalloped edge (both
// painted to their outlines by pxShape: bevel, trim, rivets), where they were boxes
const NASAL = [[-.02, .066], [.02, .066], [.017, -.035], [.008, -.062], [-.008, -.062], [-.017, -.035]];
const NAPE = [[-.17, .09], [.17, .09], [.2, -.04], [.16, -.085], [.08, -.1], [0, -.108], [-.08, -.1], [-.16, -.085], [-.2, -.04]];
function noseGuard(h, color, y = .2) { const q = pivot(h, 0, y, .262); const m = px(flat(q, NASAL, .03, color), 'plate'); m.rotation.x = -HP; m.castShadow = true; }
function neckGuard(h, color, y = .14) { const n = pivot(h, 0, y, -.22); n.rotation.x = .25; const m = px(flat(n, NAPE, .045, color), 'plate'); m.rotation.x = -HP; m.castShadow = true; return n; }
// arm guards: a pauldron on each shoulder built by fn(pv, sx)
function shoulders(b, fn) { for (const [sx, nm] of [[-1, 'armL'], [1, 'armR']]) { const pv = pivot(b(nm), sx * .015, .01, 0); pv.rotation.z = -sx * .3; fn(pv, sx); } }
// a cloak hanging from the shoulders down the back (flaps clear of her heels: models.js fitFlaps)
function cloak(t, color, hem, len = .78, w = .4) {
  const cp = pivot(t, 0, .6, -.19); cp.rotation.x = .16; cp.userData.flap = { a: PI, len, tilt: .16, hw: w / 2, sgn: 1 };
  px(box(cp, w, len, .03, color, 0, -len / 2, -.01), 'cloth');
  if (hem) px(box(cp, w + .01, .04, .036, hem, 0, -len + .02, -.01, nS), 'band');
  return cp;
}
const ring = (p, r, t, color, x, y, z, rx = HP, opts) => { const m = M(p, torusGeo(r, t), color, x, y, z, opts); m.rotation.x = rx; return m; };
// a radial fan of flat rays in the x-y plane (crowns, suns): n rays from r0, lengths alternating
function rays(p, n, r0, l0, l1, w, color, a0 = 0, a1 = PI * 2, opts) {
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (n === 1 ? .5 : i / (a1 - a0 >= PI * 2 - .01 ? n : n - 1)), L = i % 2 ? l1 : l0, q = pivot(p, 0, 0, 0); q.rotation.z = a - HP;
    const r = flat(q, [[-w, r0], [0, r0 + L], [w, r0]], .016, color, opts); r.rotation.x = -HP; r.userData.px = 'plate';
  }
}
const ARM = {};

// ==================================================================== 1 HIDE OF THE HUNT (level 1)
// rough hide, fur and bone: a hood with a beast's ears and a tusk brow, a laced jerkin with a fur collar, wrapped fur boots
ARM.hunt = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .58, 1.1);
    for (let i = 0; i < 12; i++) { const a = PI * .55 + i / 11 * PI * .9; px(cone(h, .04, .1, i % 2 ? p.mL : p.c, Math.sin(a) * .25, .25, Math.cos(a) * .27 - .02, 5), 'fur').rotation.set(PI, 0, Math.sin(a) * .5); } // fur fringe round the back
    for (const sx of [-1, 1]) { const e = px(cone(h, .055, .13, p.m, sx * .16, .5, -.04, 4), 'leather'); e.rotation.z = -sx * .4; px(cone(h, .03, .08, p.mD, sx * .165, .5, -.02, 4), 'leather').rotation.z = -sx * .4; } // the beast's ears
    brim(h, .29, p.l, .266, 1.1, .03);
    for (const sx of [-1, 1]) px(cone(h, .018, .1, p.a, sx * .07, .3, .27, 5), 'bone').rotation.set(HP * .8, 0, sx * .9); // tusks over the brow
    for (let i = 0; i < 5; i++) noOL(box(h, .012, .03, .012, p.l, (i - 2) * .05, .29, .285)); // stitches
    if (R() >= 1) { gem(h, 0, .34, .262, .02, p.aL, p.a); for (const sx of [-1, 1]) px(cone(h, .02, .07, p.a, sx * .23, .2, .12, 4), 'bone').rotation.x = PI; }
    if (R() >= 2) { glowBall(h, .016, p.g, -.06, .27, .29); glowBall(h, .016, p.g, .06, .27, .29); }
  },
  body(t, b) {
    cuirass(t, p.m);
    for (const sx of [-1, 1]) px(box(onCui(t, .38, sx * .55, .002), .14, .36, .02, p.mD), 'leather'); // darker hide panels
    for (let i = 0; i < 5; i++) { const y = .26 + i * .065; for (const s of [-1, 1]) noOL(box(onCui(t, y, 0, .01), .07, .012, .01, p.aL)).rotation.z = s * .55; } // front lacing
    for (let i = 0; i < 4; i++) px(ball(onCui(t, .3 + i * .08, .12, .012), .014, p.a, 0, 0, 0), 'bone');
    for (let i = 0; i < 13; i++) { const a = PI * .25 + i / 12 * PI * 1.5; px(ball(t, .065, i % 2 ? p.mL : p.c, Math.sin(a) * .2, .61, Math.cos(a) * .16, 0), 'fur').scale.set(1, .7, 1); } // fur collar
    belt(t, p.l); px(box(t, .08, .07, .03, p.a, 0, .095, .205), 'bone');
    shoulders(b, (pv, sx) => { px(ball(pv, .11, p.mL, 0, 0, 0, 1), 'fur').scale.set(1, .7, 1.05); for (let i = 0; i < 4; i++) px(cone(pv, .022, .07, p.c, sx * .02, -.06, (i - 1.5) * .05, 4), 'fur').rotation.x = PI; });
    pteruges(t, 10, p.m, p.mD, p.l, { h: .26, w: .1 });
    if (R() >= 1) { for (const sx of [-1, 1]) px(cone(onCui(t, .52, sx * .3, .02), .016, .08, p.a, 0, 0, 0, 5), 'bone').rotation.z = sx * 2; }
    if (R() >= 2) glowBall(onCui(t, .45, 0, .02), .022, p.g, 0, 0, 0);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.m, p.l);
      px(shin(k, p.mD), 'leather');
      for (const y of [-.06, -.13, -.2, -.27]) px(tcyl(k, shinR(y) + .01, shinR(y) + .01, .045, p.m, 0, y, 0, 8, nS), 'wrap').rotation.z = .12; // hide wrappings
      for (const y of [-.1, -.17, -.24]) for (const s of [-1, 1]) noOL(box(k, .07, .012, .012, p.aL, 0, y, .092)).rotation.z = s * .6;
      px(tcyl(k, .108, .098, .07, p.mL, 0, -.02, 0, 9), 'fur');
      for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * PI * 2; px(cone(k, .02, .05, p.c, Math.sin(a) * .1, -.07, Math.cos(a) * .1, 4), 'fur').rotation.x = PI; }
      if (R() >= 1) px(cone(k, .016, .06, p.a, sx * .09, -.05, .04, 4), 'bone').rotation.z = -sx * 1.2;
      if (R() >= 2) glowBall(k, .014, p.g, 0, -.33, .2);
    });
  },
});

// ==================================================================== 2 CYCLOPEAN STONE (15)
// hewn slabs held in bronze bands: a domed helm with one great eye slot, slab plates on the chest, block greaves
ARM.cyclops = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .62, 1.08).scale.y = 1.08;
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; px(box(h, .1, .1, .06, i % 2 ? p.mD : p.mL, Math.sin(a) * .22, .42, Math.cos(a) * .22 - .02), 'stone').rotation.y = a; } // knobbled crown of stones
    brim(h, .3, p.a, .272, 1.08, .045);
    const vz = px(box(h, .32, .16, .06, p.mD, 0, .2, .235), 'stone'); vz.rotation.x = -.12; // the face slab
    noOL(cyl0(h, .055, .02, '#1a1410', 0, .23, .27, 'z')); noOL(cyl0(h, .03, .025, R() >= 1 ? p.g : '#7a2a1a', 0, .23, .275, 'z', R() >= 1 ? glowB : undefined)); // the one eye
    for (const sx of [-1, 1]) px(box(h, .05, .2, .16, p.m, sx * .21, .14, .06), 'stone').rotation.y = sx * .3;
    px(box(h, .05, .06, .3, p.a, 0, .55, -.06), 'band');
    if (R() >= 2) for (const sx of [-1, 1]) noOL(box(h, .008, .1, .012, p.g, sx * .1, .2, .268, glowB)).rotation.z = sx * .4;
  },
  body(t, b) {
    cuirass(t, p.mD);
    for (const [y, a, w, hh] of [[.47, -.35, .17, .16], [.47, .35, .17, .16], [.3, 0, .26, .14], [.3, PI, .3, .2], [.47, PI, .3, .16], [.3, -1.3, .14, .2], [.3, 1.3, .14, .2]]) px(box(onCui(t, y, a, .02), w, hh, .05, (w * 100 | 0) % 2 ? p.m : p.mL), 'stone');
    cuiBand(t, .2, .04, p.a); cuiBand(t, .56, .035, p.a);
    for (const sx of [-1, 1]) px(ball(onCui(t, .38, sx * .2, .03), .016, p.aL, 0, 0, 0), 'band');
    belt(t, p.a);
    shoulders(b, (pv) => { px(box(pv, .2, .08, .22, p.m, 0, .02, 0), 'stone'); px(box(pv, .17, .06, .2, p.mL, 0, .08, 0), 'stone'); px(tcyl(pv, .11, .12, .03, p.a, 0, -.03, 0, 10), 'band'); });
    pteruges(t, 8, p.m, p.mD, p.a, { h: .26, w: .14 });
    if (R() >= 1) { const e = onCui(t, .4, 0, .05); noOL(cyl0(e, .04, .02, '#efe9da', 0, 0, 0, 'z')); noOL(cyl0(e, .02, .025, p.g, 0, 0, .004, 'z', glowB)); }
    if (R() >= 2) for (const [y, a] of [[.38, .5], [.24, -.4], [.52, 2.6]]) noOL(box(onCui(t, y, a, .05), .01, .12, .01, p.g, 0, 0, 0, glowB)).rotation.z = .5;
  },
  boots(t, b) {
    bootPair(b, (k) => {
      bootFoot(k, p.mD, p.l);
      px(box(k, .2, .3, .2, p.m, 0, -.16, .01), 'stone');
      px(box(k, .17, .12, .06, p.mL, 0, -.07, .1), 'stone');
      for (const y of [-.04, -.27]) px(box(k, .21, .03, .21, p.a, 0, y, .01), 'band');
      px(box(k, .18, .06, .14, p.m, 0, -.37, .16), 'stone'); // a stone toe cap
      if (R() >= 1) { noOL(cyl0(k, .025, .02, '#efe9da', 0, -.16, .115, 'z')); noOL(cyl0(k, .012, .024, p.g, 0, -.16, .118, 'z', glowB)); }
      if (R() >= 2) noOL(box(k, .01, .2, .01, p.g, .06, -.16, .113, glowB)).rotation.z = .3;
    });
  },
});

// ==================================================================== 3 ARGIVE BRONZE (30)
// the classic hoplite: a Corinthian helm with a fore-and-aft red crest, a muscled bronze cuirass, red pteruges, key-banded greaves
ARM.argive = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .58, 1.08);
    brim(h, .27, p.mL);
    cheekGuards(h, p.mD); noseGuard(h, p.mD); neckGuard(h, p.mD);
    for (const sx of [-1, 1]) noOL(box(h, .1, .014, .02, '#1a120c', sx * .07, .22, .262)); // eye slits
    px(box(h, .05, .06, .3, p.l, 0, .515, -.08), 'leather');
    plume(h, [[0, .2], [.09, .22], [.17, .15], [.22, .03], [.22, -.1], [.18, -.24], [.1, -.36], [-.02, -.4], [-.04, -.3], [0, -.18], [.01, -.04], [0, .08]], .07, p.a, p.aL, .52);
    if (R() >= 1) for (const sx of [-1, 1]) chain(h, [[sx * .24, .3, .08], [sx * .27, .36, -.02], [sx * .24, .42, -.12]], .014, .01, p.mL, 4);
    if (R() >= 2) { ring(h, .27, .008, p.g, 0, .3, -.02, HP, glowB).scale.y = 1.08; }
  },
  body(t, b) {
    cuirass(t, p.m);
    for (const sx of [-1, 1]) px(ball(onCui(t, .47, sx * .36, -.012), .095, p.mL, 0, 0, 0, 1), 'cuirass').scale.set(1.05, .62, .4);
    for (const y of [.235, .3, .365]) for (const sx of [-1, 1]) px(box(onCui(t, y, sx * .17, -.004), .064, .05, .02, p.mL), 'cuirass');
    cuiBand(t, .148, .036, p.mD); cuiBand(t, .578, .028, p.mL);
    for (let i = 0; i < 16; i++) noOL(box(onCui(t, .148, i / 16 * PI * 2, .02), .02, .02, .008, i % 2 ? p.a : p.mL)); // a Greek key band
    belt(t, p.l); epomides(t, p.m, p.a); pauldrons(b, p.m, p.mL);
    pteruges(t, 12, p.a, p.c, p.mL);
    if (R() >= 1) { const l = onCui(t, .42, 0, .03); rays(l, 8, .02, .03, .05, .01, p.mL); px(ball(l, .02, p.a, 0, 0, .01), 'gem'); }
    if (R() >= 2) for (let i = 0; i < 16; i += 2) noOL(box(onCui(t, .148, i / 16 * PI * 2, .026), .012, .012, .006, p.g, 0, 0, 0, glowB));
  },
  boots(t, b) {
    bootPair(b, (k) => {
      bootFoot(k, p.l, '#24170f');
      const g = px(tcyl(k, .102, .088, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      px(ball(k, .085, p.m, 0, -.1, -.04, 1), 'greave').scale.set(1.12, 1.25, .95);
      shinBand(k, -.01, .024, p.mL); shinBand(k, -.3, .022, p.mL);
      for (let i = 0; i < 6; i++) noOL(box(k, .016, .016, .01, i % 2 ? p.a : p.mD, (i - 2.5) * .022, -.03, .1));
      px(ball(k, .08, p.m, 0, .02, .065, 1), 'greave').scale.set(1, .85, .7);
      if (R() >= 1) px(ball(k, .02, p.a, 0, .03, .12, 0), 'gem');
      if (R() >= 2) noOL(box(k, .012, .24, .012, p.g, 0, -.16, .102, glowB));
    });
  },
});

// ==================================================================== 4 SPARTAN IRON (45)
// austere and dark: a dark iron helm with a tall transverse crimson crest, a lambda on the brow, a crimson cloak
ARM.sparta = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .6, 1.1);
    brim(h, .27, p.mD, .266, 1.1, .036);
    cheekGuards(h, p.mD, .12); noseGuard(h, p.mD); neckGuard(h, p.mD);
    const lam = pivot(h, 0, .36, .262); for (const s of [-1, 1]) noOL(box(lam, .016, .1, .012, p.a, s * .022, 0, 0)).rotation.z = s * .4; // the lambda
    px(box(h, .34, .05, .06, p.l, 0, .52, -.02), 'leather');
    plume(h, [[0, .4], [.1, .42], [.2, .34], [.25, .18], [.26, 0], [.25, -.18], [.2, -.34], [.1, -.42], [0, -.4], [.02, -.2], [.02, .2]], .07, p.a, p.mD, .53, true);
    if (R() >= 1) for (const sx of [-1, 1]) px(ball(h, .02, p.mL, sx * .2, .3, .14), 'band');
    if (R() >= 2) noOL(box(h, .3, .012, .012, p.g, 0, .31, .265, glowB));
  },
  body(t, b) {
    cuirass(t, p.m);
    for (let i = 0; i < 5; i++) cuiBand(t, .2 + i * .075, .05, i % 2 ? p.mD : p.m); // banded iron
    const lam = onCui(t, .44, 0, .02); for (const s of [-1, 1]) noOL(box(lam, .022, .16, .012, p.a, s * .035, 0, 0)).rotation.z = s * .4;
    cloak(t, p.c, p.mD, .82, .44);
    belt(t, p.l); px(box(t, .06, .06, .03, p.mL, 0, .095, .205), 'band');
    shoulders(b, (pv) => { px(cap(pv, .118, PI * .5, p.m, 0, 0), 'pauldron'); px(tcyl(pv, .116, .122, .045, p.mD, 0, -.035, 0, 10), 'band'); px(tcyl(pv, .124, .124, .012, p.a, 0, -.06, 0, 10, nS), 'band'); });
    pteruges(t, 12, p.l, p.c, p.mD, { h: .3 });
    if (R() >= 1) for (const sx of [-1, 1]) px(ball(onCui(t, .56, sx * .25, .01), .02, p.mL, 0, 0, 0), 'band');
    if (R() >= 2) for (const s of [-1, 1]) noOL(box(lam, .008, .16, .016, p.g, s * .035, 0, .004, glowB)).rotation.z = s * .4;
  },
  boots(t, b) {
    bootPair(b, (k) => {
      bootFoot(k, p.l, '#140e0a');
      const g = px(tcyl(k, .1, .088, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      for (const y of [-.08, -.2]) { shinBand(k, y, .024, p.a); }
      px(box(k, .03, .28, .02, p.mD, 0, -.155, .1), 'greave');
      px(ball(k, .078, p.mD, 0, .02, .065, 1), 'greave').scale.set(1, .85, .7);
      if (R() >= 1) px(cone(k, .02, .06, p.mL, 0, .04, .12, 4), 'band').rotation.x = HP;
      if (R() >= 2) noOL(box(k, .1, .01, .012, p.g, 0, -.38, .2, glowB));
    });
  },
});

// ==================================================================== 5 FIRST DAWN (60)
// warm gold and a rising sun: an open helm with a half-sun of rays rising at the back, gold scale and pale cloth
ARM.dawn = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .5, 1.06);
    brim(h, .29, p.mL, .262, 1.06, .04);
    for (const sx of [-1, 1]) px(box(h, .04, .14, .12, p.mD, sx * .215, .2, .06), 'helm').rotation.y = sx * .3;
    const sun = pivot(h, 0, .44, -.12); sun.rotation.x = -.25;
    rays(sun, 9, .06, .16, .1, .022, p.mL, 0, PI); ball(sun, .07, p.m, 0, 0, 0, 1).scale.z = .5;
    if (R() >= 1) { gem(h, 0, .33, .26, .022, p.a, p.mD); rays(sun, 9, .2, .05, .03, .01, p.a, .17, PI - .17, R() >= 2 ? glowB : undefined); }
    if (R() >= 2) glowBall(sun, .04, p.g, 0, 0, .04);
  },
  body(t, b) {
    cuirass(t, p.c);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 12; i++) { const s = box(onCui(t, .52 - row * .07, (i + (row % 2) * .5) / 12 * PI * 2, .004), .06, .06, .014, (i + row) % 3 ? p.m : p.mL, 0, 0, 0, nS); s.rotation.z = PI / 4; px(s, 'scale'); }
    const sun = onCui(t, .42, 0, .03); rays(sun, 7, .05, .07, .045, .016, p.mL, 0, PI); px(ball(sun, .05, p.m, 0, 0, 0, 1), 'cuirass').scale.z = .4;
    cuiBand(t, .15, .036, p.mD); cuiBand(t, .585, .028, p.mL);
    belt(t, p.mD); epomides(t, p.c, p.m);
    shoulders(b, (pv, sx) => { px(cap(pv, .114, PI * .5, p.m, 0, 0), 'pauldron'); const r = pivot(pv, 0, .02, 0); r.rotation.y = sx * HP; rays(r, 5, .1, .06, .04, .016, p.mL, PI * .15, PI * .85); });
    pteruges(t, 12, p.c, p.a, p.m, { h: .32 });
    if (R() >= 1) glowBall(sun, .02, p.g, 0, 0, .04);
    if (R() >= 2) rays(sun, 7, .13, .04, .03, .008, p.g, 0, PI, glowB);
  },
  boots(t, b) {
    bootPair(b, (k) => {
      bootFoot(k, p.l, p.mD);
      px(shin(k, p.c), 'cloth');
      const g = px(tcyl(k, .098, .086, .2, p.m, 0, -.12, .02, 9), 'greave'); g.scale.set(1, 1, 1.1);
      const kn = pivot(k, 0, .03, .08); rays(kn, 5, .04, .06, .04, .016, p.mL, PI * .1, PI * .9); px(ball(kn, .045, p.m, 0, 0, 0, 1), 'greave').scale.z = .6;
      for (const z of [-.01, .09]) px(box(k, .162, .02, .026, p.mD, 0, -.3, z, nS), 'band');
      if (R() >= 1) gem(k, 0, .03, .11, .014, p.a, null);
      if (R() >= 2) glowBall(kn, .02, p.g, 0, 0, .03);
    });
  },
});

// ==================================================================== 6 DELPHIC SERPENTS (70)
// emerald scales and coils: a serpent helm (a snake's head over the brow, its body round the crown), scale armour with a
// serpent across the chest, coiled boots
function snake(p, pts, r, pal, head = true) {
  chain(p, pts, r, r * .55, pal.m, 6); for (let i = 1; i < pts.length - 1; i++) noOL(ball(p, r * .5, pal.mL, pts[i][0], pts[i][1] + r * .6, pts[i][2], 0));
  if (!head) return;
  const [x, y, z] = pts[0], hd = px(ball(p, r * 1.5, pal.m, x, y, z, 1), 'scale'); hd.scale.set(1, .7, 1.4);
  for (const s of [-1, 1]) noOL(ball(p, r * .35, R() >= 1 ? pal.g : pal.a, x + s * r * .8, y + r * .6, z + r * .5, 0, R() >= 1 ? glowB : undefined));
}
ARM.delphi = (p) => ({
  helmet(h) {
    helmShell(h, p.mD, PI * .56, 1.08);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 12; i++) { const a = (i + row * .5) / 12 * PI * 2, y = .34 + row * .07, r = .25 - row * .05; const s = box(h, .05, .05, .014, (i + row) % 3 ? p.m : p.mL, Math.sin(a) * r, y, Math.cos(a) * r * 1.08 - .02, nS); s.rotation.set(0, a, PI / 4); px(s, 'scale'); }
    brim(h, .28, p.a, .266, 1.08, .03);
    snake(h, [[0, .42, .27], [0, .5, .16], [.08, .56, 0], [0, .55, -.14], [-.1, .5, -.22], [-.2, .4, -.2]], .03, p, true); // the serpent over the crown, head over the brow
    for (const sx of [-1, 1]) px(box(h, .04, .16, .13, p.m, sx * .21, .16, .05), 'scale').rotation.y = sx * .35;
    if (R() >= 1) for (const sx of [-1, 1]) gem(h, sx * .12, .31, .245, .015, p.aL, p.a);
    if (R() >= 2) motes(pivot(h, 0, .5, -.02), 6, .28, -.1, .1, p.g);
  },
  body(t, b) {
    cuirass(t, p.mD);
    for (let row = 0; row < 7; row++) for (let i = 0; i < 14; i++) { const s = box(onCui(t, .54 - row * .062, (i + (row % 2) * .5) / 14 * PI * 2, .004), .055, .055, .016, (i + row) % 3 ? p.m : p.mL, 0, 0, 0, nS); s.rotation.z = PI / 4; px(s, 'scale'); }
    const fy = (y) => front(y, .03);
    snake(t, [[-.06, .52, fy(.52)], [.1, .46, fy(.46)], [.12, .36, fy(.36)], [-.08, .3, fy(.3)], [-.12, .22, fy(.22)], [.04, .16, fy(.16)]], .028, p, true);
    cuiBand(t, .145, .036, p.a); cuiBand(t, .582, .028, p.a);
    belt(t, p.l); epomides(t, p.m, p.a);
    shoulders(b, (pv, sx) => { px(cap(pv, .112, PI * .5, p.m, 0, 0), 'scale'); px(tcyl(pv, .11, .118, .03, p.a, 0, -.02, 0, 10), 'band'); const c = M(pv, torusGeo(.1, .022, PI * 1.4), p.mL, 0, -.07, 0); c.rotation.x = HP; px(c, 'scale'); });
    pteruges(t, 12, p.m, p.c, p.a, { h: .3, w: .08 });
    if (R() >= 1) gem(onCui(t, .44, 0, .03), 0, 0, 0, .02, p.aL, p.a);
    if (R() >= 2) for (const sx of [-1, 1]) noOL(box(onCui(t, .3, sx * .9, .01), .01, .2, .01, p.g, 0, 0, 0, glowB));
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.mD, p.l);
      px(shin(k, p.mD), 'scale');
      const pts = []; for (let i = 0; i < 9; i++) { const a = i * .95 * sx, y = -.28 + i * .036; pts.push([Math.sin(a) * (shinR(y) + .02), y, Math.cos(a) * (shinR(y) + .02)]); }
      snake(k, pts.reverse(), .022, p, true); // a serpent coiled up the shin, its head at the knee
      shinBand(k, -.29, .024, p.a);
      if (R() >= 1) px(ball(k, .07, p.m, 0, .02, .06, 1), 'scale').scale.set(1, .8, .7);
      if (R() >= 2) glowBall(k, .015, p.g, 0, -.36, .2);
    });
  },
});

// ==================================================================== 7 OLYMPIAN GUARD (90)
// white marble and gold: an Attic helm with a gold laurel wreath and a high gold crest, fluted marble plate, laurel knees
function laurel(p, r, y, z, color, n = 9, sz = 1.08) {
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = s * (.25 + i / n * PI * .8), q = pivot(p, Math.sin(a) * r, y + i * .006, Math.cos(a) * r * sz + z); q.rotation.set(-.3, a + s * .9, 0); const l = flat(q, petalPts(.035, .07), .01, color); px(l, 'plate'); }
}
ARM.olympian = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .55, 1.08);
    brim(h, .27, p.a, .266, 1.08, .034);
    for (const sx of [-1, 1]) { const c = px(box(h, .04, .17, .13, p.m, sx * .21, .16, .06), 'helm'); c.rotation.y = sx * .35; px(box(h, .046, .02, .13, p.a, sx * .212, .08, .06, nS), 'band').rotation.y = sx * .35; }
    laurel(h, .27, .31, -.02, p.a);
    const cr = pivot(h, 0, .52, -.06); px(box(cr, .04, .1, .32, p.a, 0, .02, 0), 'band');
    plume(h, [[0, .22], [.12, .24], [.22, .16], [.26, 0], [.24, -.16], [.16, -.3], [.04, -.38], [-.02, -.28], [0, -.1], [0, .1]], .06, p.c, p.a, .58);
    if (R() >= 1) gem(h, 0, .34, .268, .02, p.aL, p.a);
    if (R() >= 2) { const halo = ring(h, .2, .01, p.g, 0, .72, -.12, HP * .7, glowB); halo.scale.y = 1; }
  },
  body(t, b) {
    cuirass(t, p.m);
    for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; px(box(onCui(t, .36, a, .002), .012, .32, .012, p.mD, 0, 0, 0, nS), 'cuirass'); } // the fluting of a column
    cuiBand(t, .15, .04, p.a); cuiBand(t, .58, .032, p.a);
    const w = onCui(t, .45, 0, .02); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const q = pivot(w, s * (.02 + i * .022), -i * .012, 0); q.rotation.z = s * (.5 + i * .25); const l = flat(q, petalPts(.025, .05), .01, p.a); l.rotation.x = -HP; px(l, 'plate'); } // a laurel spray on the breast
    belt(t, p.a); epomides(t, p.m, p.a);
    shoulders(b, (pv) => { px(cap(pv, .12, PI * .5, p.m, 0, 0), 'pauldron'); px(tcyl(pv, .118, .124, .03, p.a, 0, -.02, 0, 10), 'band'); px(tcyl(pv, .124, .13, .04, p.mD, 0, -.055, 0, 10), 'pauldron'); });
    pteruges(t, 14, p.m, p.mD, p.a, { h: .34, w: .08 });
    if (R() >= 1) gem(w, 0, .03, .01, .02, p.aL, p.a);
    if (R() >= 2) cuiBand(t, .36, .012, p.g);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.m, p.a);
      const g = px(tcyl(k, .1, .088, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      shinBand(k, -.02, .028, p.a); shinBand(k, -.29, .028, p.a);
      const kn = pivot(k, 0, .02, .07); laurel(kn, .05, 0, 0, p.a, 4, 1);
      for (let i = 0; i < 3; i++) px(box(k, .012, .2, .012, p.mD, (i - 1) * .03, -.16, .102, nS), 'cuirass');
      if (R() >= 1) gem(k, 0, .02, .115, .016, p.aL, p.a);
      if (R() >= 2) noOL(box(k, .14, .01, .01, p.g, 0, -.3, .1, glowB));
    });
  },
});

// ==================================================================== 8 POSEIDON'S TIDE (110)
// sea-blue metal, coral and shell: a finned helm with coral horns, wave-scaled plate with scallop pauldrons, finned greaves
function scallop(p, r, color, ribC, x, y, z) { const f = pivot(p, x, y, z); const pts = []; for (let i = 0; i <= 10; i++) { const a = PI * .1 + i / 10 * PI * .8; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } pts.push([0, -r * .15]); px(flat(f, pts, .02, color), 'shell').rotation.x = -HP; for (let i = 0; i < 5; i++) { const q = pivot(f, 0, -r * .1, .012); q.rotation.z = -PI * .3 + i * PI * .15; noOL(box(q, .008, r * .9, .008, ribC, 0, r * .45, 0)); } return f; }
function coral(p, x, y, z, s, color) { chain(p, [[x, y, z], [x, y + .08 * s, z - .02 * s], [x + .03 * s, y + .14 * s, z - .05 * s]], .016 * s, .008 * s, color, 5); chain(p, [[x, y + .06 * s, z - .01 * s], [x - .04 * s, y + .11 * s, z - .02 * s]], .012 * s, .006 * s, color, 4); }
ARM.tide = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .58, 1.08);
    brim(h, .27, p.mL, .266, 1.08, .03);
    for (let i = 0; i < 3; i++) { const w = ring(h, .262, .012, p.mL, 0, .33 + i * .06, -.02, HP); w.scale.set(1 - i * .12, 1.08 - i * .1, 1); } // wave rings
    const fin = pivot(h, 0, .5, -.04); fin.rotation.set(0, HP, HP); plate(fin, [[0, .2], [.14, .1], [.22, -.12], [.12, -.3], [.02, -.36], [0, -.1]], .03, p.mL, p.m, .014); // a dorsal fin
    for (const sx of [-1, 1]) { coral(h, sx * .2, .38, .02, 1.2, p.a); const c = px(box(h, .04, .16, .14, p.m, sx * .21, .16, .06), 'helm'); c.rotation.y = sx * .35; }
    if (R() >= 1) gem(h, 0, .33, .262, .02, p.g, p.a);
    if (R() >= 2) for (const sx of [-1, 1]) glowBall(h, .014, p.g, sx * .23, .53, -.02);
  },
  body(t, b) {
    cuirass(t, p.m);
    for (let row = 0; row < 6; row++) for (let i = 0; i < 12; i++) { const q = onCui(t, .53 - row * .07, (i + (row % 2) * .5) / 12 * PI * 2, .004); const s = flat(q, [[-.035, 0], [-.03, -.03], [0, -.045], [.03, -.03], [.035, 0]], .012, (i + row) % 3 ? p.mL : p.m, nS); s.rotation.x = -HP; px(s, 'scale'); } // wave scales
    scallop(onCui(t, .42, 0, .03), .09, p.aL, p.a, 0, -.05, 0);
    cuiBand(t, .148, .036, p.mD); cuiBand(t, .582, .028, p.mL);
    belt(t, p.mD); epomides(t, p.m, p.a);
    shoulders(b, (pv, sx) => { const q = pivot(pv, 0, .04, 0); q.rotation.set(-HP, 0, 0); scallop(q, .13, p.aL, p.a, 0, -.06, 0); px(tcyl(pv, .11, .118, .03, p.mD, 0, -.03, 0, 10), 'band'); coral(pv, sx * .06, .02, -.06, .9, p.a); });
    pteruges(t, 12, p.c, p.m, p.aL, { h: .32, w: .085 });
    if (R() >= 1) glowBall(onCui(t, .42, 0, .05), .016, p.g, 0, -.02, 0);
    if (R() >= 2) cuiBand(t, .36, .01, p.g);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.mD, p.l);
      const g = px(tcyl(k, .1, .088, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      for (let i = 0; i < 3; i++) shinBand(k, -.06 - i * .09, .014, p.mL);
      const fin = pivot(k, sx * .09, -.12, -.02); fin.rotation.set(0, sx * HP, HP); plate(fin, [[0, .1], [.1, .04], [.14, -.08], [.02, -.12]], .02, p.mL, p.m, .01);
      const kn = pivot(k, 0, .03, .07); kn.rotation.x = -.3; scallop(kn, .07, p.aL, p.a, 0, -.03, 0);
      if (R() >= 1) coral(k, sx * .06, -.3, .1, .7, p.a);
      if (R() >= 2) glowBall(k, .015, p.g, 0, -.03, .12);
    });
  },
});

// ==================================================================== 9 ARTEMIS' HUNT (130)
// moonlit silver and forest leaves: a silver hood-helm under a crescent-moon diadem, a leaf-scaled vest with a quiver
// strap and green cloth, leaf-flared greaves bound in leather
function moon(p, r, color, x, y, z, opts) { const pts = []; for (let i = 0; i <= 12; i++) { const a = PI * .2 + i / 12 * PI * 1.6; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } for (let i = 12; i >= 0; i--) { const a = PI * .3 + i / 12 * PI * 1.4; pts.push([r * .38 + Math.cos(a) * r * .72, Math.sin(a) * r * .72]); } const q = pivot(p, x, y, z); const m = flat(q, pts, .018, color, opts); m.rotation.x = -HP; return q; }
function leafScale(p, color, x, y, z, rz, s = 1) { const q = pivot(p, x, y, z); q.rotation.z = rz; const l = flat(q, petalPts(.04 * s, .09 * s), .012, color, nS); l.rotation.x = -HP; return px(l, 'plate'); }
ARM.artemis = (p) => ({
  helmet(h) {
    const hood = cap(h, .27, PI * .66, p.c, .26, -.04); hood.scale.set(1, 1.05, 1.12); px(hood, 'cloth');
    helmShell(h, p.m, PI * .38, 1.06);
    brim(h, .33, p.mL, .25, 1.06, .026);
    const q = moon(h, .09, p.mL, 0, .44, .2); q.rotation.z = HP; // the crescent diadem, horns up
    for (const sx of [-1, 1]) { leafScale(h, p.a, sx * .16, .36, .2, sx * .8); leafScale(h, p.aL, sx * .2, .3, .15, sx * 1.1, .8); }
    if (R() >= 1) glowBall(h, .02, p.g, 0, .44, .215);
    if (R() >= 2) { moon(h, .05, p.g, -.24, .5, -.02, glowB).rotation.y = -HP; moon(h, .05, p.g, .24, .5, -.02, glowB).rotation.y = HP; }
  },
  body(t, b) {
    cuirass(t, p.c);
    for (let row = 0; row < 5; row++) for (let i = 0; i < 12; i++) { const q = onCui(t, .54 - row * .07, (i + (row % 2) * .5) / 12 * PI * 2, .004); leafScale(q, (i + row) % 3 ? p.m : p.mL, 0, .02, 0, PI, 1); } // silver leaf scales
    const qs = onCui(t, .38, .6, .02); px(box(qs, .04, .52, .012, p.l), 'leather').rotation.z = .75; // the quiver strap across the chest
    moon(onCui(t, .44, 0, .03), .06, p.mL, 0, 0, 0).rotation.z = HP;
    cuiBand(t, .15, .03, p.l); cuiBand(t, .585, .024, p.mL);
    belt(t, p.l);
    shoulders(b, (pv, sx) => { px(cap(pv, .11, PI * .5, p.m, 0, 0), 'pauldron'); for (let i = 0; i < 3; i++) leafScale(pv, i % 2 ? p.a : p.aL, sx * .02, -.04, (i - 1) * .05, PI, 1.2); });
    pteruges(t, 10, p.c, p.a, p.mL, { h: .34, w: .1 });
    cloak(t, p.c, p.a, .55, .3);
    if (R() >= 1) glowBall(onCui(t, .44, 0, .05), .016, p.g, 0, 0, 0);
    if (R() >= 2) motes(pivot(t, 0, .4, 0), 7, .3, -.15, .15, p.g);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.l, '#1e1810');
      px(shin(k, p.l), 'leather');
      const g = px(tcyl(k, .098, .088, .2, p.m, 0, -.12, .03, 9), 'greave'); g.scale.set(.9, 1, 1);
      for (let i = 0; i < 4; i++) leafScale(k, i % 2 ? p.a : p.aL, sx * .08, -.02 - i * .02, -.02, -sx * (1.6 + i * .3), 1.1); // a flare of leaves at the outside of the knee
      for (const y of [-.24, -.28]) shinBand(k, y, .012, p.l);
      if (R() >= 1) moon(k, .03, p.mL, 0, -.02, .1).rotation.z = HP;
      if (R() >= 2) glowBall(k, .012, p.g, 0, -.02, .12);
    });
  },
});

// ==================================================================== 10 HELIOS' FLAME (150, first winged set)
// solar gold and burning white: a crown of tall flame rays, a white-gold plate with a sun disc and flame pteruges,
// flame-cuffed greaves, wings of burning golden feathers
function flame(p, x, y, z, s, colA, colB, glow) { const q = pivot(p, x, y, z), u = pivot(q, 0, 0, 0); u.rotation.x = -HP; plate(u, [[0, 0], [.04 * s, .05 * s], [.03 * s, .11 * s], [.012 * s, .16 * s], [-.01 * s, .1 * s], [-.04 * s, .06 * s]].map(([a, c]) => [a, c]), .014, colA, colB, .008, glow ? { emissive: '#7a3000' } : undefined); return q; }
ARM.helios = (p) => ({
  helmet(h) {
    helmShell(h, p.a, PI * .52, 1.06);
    brim(h, .28, p.m, .266, 1.06, .05);
    const cr = pivot(h, 0, .3, -.02);
    for (let i = 0; i < 11; i++) { const a = (i - 5) * .26, q = pivot(cr, Math.sin(a) * .25, 0, Math.cos(a) * .26); q.rotation.set(-.15 * Math.cos(a), a, 0); const L = i % 2 ? .16 : .28; const r = flat(q, [[-.03, 0], [0, L], [.03, 0]], .02, i % 2 ? p.mL : p.m, { emissive: '#4a2a00' }); r.rotation.x = -HP; px(r, 'plate'); } // the crown of rays
    for (const sx of [-1, 1]) px(box(h, .04, .14, .12, p.m, sx * .215, .18, .07), 'helm').rotation.y = sx * .3;
    gem(h, 0, .34, .262, .026, p.c, p.m);
    if (R() >= 1) for (let i = 0; i < 5; i++) flame(cr, (i - 2) * .09, .12, -.2, .9, p.c, p.g, true);
    if (R() >= 2) { ring(h, .3, .012, p.g, 0, .62, -.06, HP * .8, glowB); motes(pivot(h, 0, .55, -.02), 7, .3, -.1, .1, p.g); }
  },
  body(t, b) {
    cuirass(t, p.a);
    cuiBand(t, .148, .04, p.m); cuiBand(t, .585, .032, p.m); cuiBand(t, .36, .02, p.mL);
    const sun = onCui(t, .44, 0, .03); rays(sun, 16, .055, .09, .05, .016, p.m, 0, PI * 2, { emissive: '#4a2a00' }); px(ball(sun, .055, p.m, 0, 0, 0, 1), 'cuirass').scale.z = .4; glowBall(sun, .028, p.g, 0, 0, .03);
    belt(t, p.m); epomides(t, p.a, p.m);
    shoulders(b, (pv, sx) => { px(cap(pv, .12, PI * .5, p.m, 0, 0), 'pauldron'); px(tcyl(pv, .118, .124, .03, p.a, 0, -.02, 0, 10), 'band'); for (let i = 0; i < 3; i++) { const f = flame(pv, sx * .03, .06, (i - 1) * .06, 1.2, p.c, p.m, true); f.rotation.set(-HP * .3, 0, -sx * (.4 + i * .1)); } });
    pteruges(t, 14, p.m, p.c, p.mL, { h: .34, w: .08 });
    if (R() >= 1) cuiBand(t, .36, .012, p.g);
    if (R() >= 2) rays(sun, 8, .15, .05, .03, .01, p.g, 0, PI * 2, glowB);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.a, p.m);
      const g = px(tcyl(k, .1, .088, .3, p.a, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      shinBand(k, -.02, .03, p.m); shinBand(k, -.29, .03, p.m);
      for (let i = 0; i < 5; i++) { const a = (i - 2) * .5, f = flame(k, Math.sin(a) * .1, .0, Math.cos(a) * .1, .9, p.c, p.m, true); f.rotation.y = a; } // a cuff of flames
      px(box(k, .014, .24, .012, p.m, 0, -.16, .1, nS), 'band');
      if (R() >= 1) gem(k, 0, -.1, .1, .016, p.c, p.m);
      if (R() >= 2) glowBall(k, .02, p.g, 0, -.1, .12);
    });
  },
  wings(t) { // burning feathers: gold quills turning to white fire at the tips, flame tongues off the leading edge
    wingRig(t, (f) => {
      featherWing(f, { n1: 9, n2: 8, rows: 2, len: .74, w: 1.3, c: { arm: p.mD, a: p.m, b: p.mL, edge: p.c, cov: p.a, tip: p.c, em: '#6a3800' } });
      for (let i = 0; i < 4; i++) { const q = flame(f, .1 + i * .15, .02, .12 + i * .12, 1.3, p.c, p.g, true); q.rotation.x = HP; }
      if (R() >= 2) motes(f, 8, .3, .2, .9, p.g);
    }, { scale: 1.15, harness: (m) => { px(box(m, .17, .3, .05, p.m, 0, -.02, 0), 'band'); glowBall(m, .035, p.g, 0, .05, -.045); } });
  },
});

// ==================================================================== 11 SHADOWS OF STYX (165)
// spectral dark metal and river mist: a hooded wraith helm with teal eyes, a dark plate under a ragged shroud with chain
// and soul-lanterns, mist-wrapped boots, wings of ragged ghost-cloth
function rag(p, x, y, z, w, l, color) { const q = pivot(p, x, y, z); q.rotation.order = 'YXZ'; const pts = [[-w / 2, 0], [w / 2, 0], [w * .4, -l * .7], [w * .2, -l * .55], [0, -l], [-w * .2, -l * .62], [-w * .45, -l * .8]]; const m = flat(q, pts, .012, color); m.rotation.x = -HP; m.rotation.z = 0; px(m, 'cloth'); return q; }
ARM.styx = (p) => ({
  helmet(h) {
    const hood = cap(h, .29, PI * .7, p.c, .26, -.05); hood.scale.set(1, 1.12, 1.15); px(hood, 'cloth');
    const pk = px(cone(h, .1, .16, p.c, 0, .58, -.14, 6), 'cloth'); pk.rotation.x = -.6; // the hood's point
    const mk = px(box(h, .3, .16, .06, p.m, 0, .21, .235), 'helm'); mk.rotation.x = -.12;
    for (const sx of [-1, 1]) noOL(box(h, .08, .018, .02, p.a, sx * .07, .22, .27, glowB));
    for (let i = 0; i < 5; i++) rag(h, (i - 2) * .1, .12, -.27 + Math.abs(i - 2) * .02, .08, .16 + (i % 2) * .06, p.mL).rotation.x = .25;
    if (R() >= 1) chain(h, [[-.2, .26, .12], [0, .3, .25], [.2, .26, .12]], .01, .01, p.mL, 4);
    if (R() >= 2) for (const [x, y, z] of [[.22, .44, -.12], [-.2, .5, -.18], [.08, .58, -.24]]) noOL(ball(h, .035, p.g, x, y, z, 0, { basic: true, opacity: .55 }));
  },
  body(t, b) {
    cuirass(t, p.m);
    for (let i = 0; i < 4; i++) cuiBand(t, .22 + i * .1, .02, p.mD);
    const sh = pivot(t, 0, .6, 0); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; const q = rag(sh, Math.sin(a) * .23, 0, Math.cos(a) * .19, .1, .22 + (i % 3) * .05, i % 2 ? p.c : p.mL); q.rotation.set(-.35, a, 0); } // a ragged shroud over the shoulders
    chain(t, [[-.2, .5, front(.5, .02)], [-.06, .36, front(.36, .03)], [.12, .26, front(.26, .03)], [.2, .2, front(.2, .02)]], .012, .012, p.mL, 4);
    const lan = pivot(t, .16, .1, .2); px(box(lan, .05, .07, .05, p.mD, 0, 0, 0), 'band'); glowBall(lan, .02, p.a, 0, 0, .02); // a soul-lantern at the hip
    belt(t, p.mD);
    shoulders(b, (pv) => { px(cap(pv, .114, PI * .5, p.m, 0, 0), 'pauldron'); px(tcyl(pv, .116, .12, .02, p.a, 0, -.02, 0, 10, glowB), 'band'); });
    pteruges(t, 12, p.c, p.mD, p.mL, { h: .38, w: .085 });
    if (R() >= 1) for (const a of [-.3, .3]) noOL(box(onCui(t, .42, a, .012), .01, .1, .01, p.a, 0, 0, 0, glowB));
    if (R() >= 2) motes(pivot(t, 0, .3, 0), 8, .32, -.1, .2, p.g);
  },
  boots(t, b) {
    bootPair(b, (k) => {
      bootFoot(k, p.m, p.mD);
      px(shin(k, p.c), 'cloth');
      for (const y of [-.05, -.13, -.21]) px(tcyl(k, shinR(y) + .01, shinR(y) + .012, .05, p.mD, 0, y, 0, 8, nS), 'wrap').rotation.z = .15;
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; const q = rag(k, Math.sin(a) * .09, -.02, Math.cos(a) * .09, .05, .1, p.mL); q.rotation.y = a; }
      if (R() >= 1) noOL(box(k, .01, .2, .01, p.a, 0, -.16, shinR(-.16) + .015, glowB));
      if (R() >= 2) for (const s of [-1, 1]) noOL(ball(k, .03, p.g, s * .08, -.4, .05, 0, { basic: true, opacity: .45 }));
    });
  },
  wings(t) { // ghost wings: long ragged strips of shroud on a thin black frame, edged in teal mist, half see-through
    wingRig(t, (f) => {
      const J = [[0, 0, 0], [.3, 0, .26], [.6, 0, .46]];
      chain(f, J, .028, .02, p.mD, 5);
      for (let i = 0; i < 9; i++) {
        const u = i / 8, x = .06 + u * .62, z = .1 + u * .38, L = .5 + .3 * Math.sin(u * PI), q = pivot(f, x, -.004 * (i % 2), z); q.rotation.y = .2 - u * .5;
        const pts = [[-.05, 0], [.05, 0], [.04, -L * .7], [.015, -L * .6], [0, -L], [-.02, -L * .66], [-.05, -L * .8]];
        px(flat(q, pts, .012, i % 2 ? p.c : p.mL), 'cloth');
        noOL(flat(pivot(q, 0, .008, 0), pts.map(([a, c]) => [a * .6, c * .9]), .004, p.a, { basic: true }));
      }
      if (R() >= 2) for (let i = 0; i < 5; i++) noOL(ball(f, .04, p.g, .2 + i * .14, 0, -.1 - i * .05, 0, { basic: true, opacity: .4 }));
    }, { scale: 1.1, harness: (m) => { px(box(m, .16, .28, .05, p.mD, 0, -.02, 0), 'band'); glowBall(m, .028, p.a, 0, .05, -.045); } });
  },
});

// ==================================================================== 12 CHAINS OF THE TITANS (180)
// massive dark primordial metal with molten cracks and chains: a horned great helm, a huge plate crossed by chains with
// shackles on the shoulders, heavy sabatons with broken shackles, wings of riveted plates hung on chains
function crack(p, pts, color) { for (let i = 0; i < pts.length - 1; i++) seg(p, pts[i], pts[i + 1], .007, .007, color, 4, glowB); }
ARM.titans = (p) => ({
  helmet(h) {
    const c = helmShell(h, p.m, PI * .7, 1.1); c.scale.set(1.08, 1.12, 1.12);
    brim(h, .26, p.mD, .29, 1.1, .06);
    const mk = px(box(h, .38, .2, .07, p.mD, 0, .19, .24), 'helm'); mk.rotation.x = -.08;
    noOL(box(h, .28, .022, .02, p.a, 0, .22, .282, glowB)); // the molten visor slit
    for (const sx of [-1, 1]) chain(h, [[sx * .22, .36, .0], [sx * .36, .42, -.02], [sx * .42, .56, -.08], [sx * .38, .66, -.14]], .065, .018, p.mL, 6); // great horns
    for (let i = 0; i < 6; i++) { const a = PI * .6 + i / 5 * PI * .8; px(M(h, torusGeo(.03, .01), p.mL, Math.sin(a) * .28, .12, Math.cos(a) * .28), 'chain').rotation.y = a; } // a chain round the neck
    crack(h, [[.08, .5, .2], [.04, .42, .24], [.1, .34, .25]], p.a);
    if (R() >= 1) crack(h, [[-.12, .48, .18], [-.06, .4, .23], [-.14, .32, .25]], p.aL);
    if (R() >= 2) for (const sx of [-1, 1]) glowBall(h, .02, p.g, sx * .38, .66, -.14);
  },
  body(t, b) {
    const c = cuirass(t, p.m); c.scale.x = 1.08;
    for (let i = 0; i < 3; i++) cuiBand(t, .2 + i * .14, .05, p.mD);
    for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 6; i++) { const y = .58 - i * .07, x = s * (.2 - i * .066); pts.push([x, y, front(y, .03)]); } for (let i = 0; i < pts.length; i++) px(M(t, torusGeo(.025, .009), p.mL, ...pts[i]), 'chain').rotation.set(0, i % 2 ? HP : 0, s * .7); } // chains crossed over the chest
    px(cyl0(onCui(t, .38, 0, .04), .05, .04, p.mD, 0, 0, 0, 'z'), 'band'); // the lock where they cross
    crack(t, [[-.12, .3, front(.3, .006)], [-.08, .22, front(.22, .006)], [-.14, .16, front(.16, .006)]], p.a);
    crack(t, [[.15, .5, front(.5, .006)], [.1, .44, front(.44, .006)], [.16, .38, front(.38, .006)]], p.a);
    belt(t, p.mD);
    shoulders(b, (pv, sx) => { px(cap(pv, .145, PI * .5, p.m, 0, .01), 'pauldron'); for (let k = 0; k < 2; k++) px(tcyl(pv, .14 - k * .006, .15 - k * .006, .05, p.mD, 0, -.04 - k * .05, 0, 10), 'band'); px(tcyl(pv, .155, .155, .04, p.mL, 0, .03, 0, 10), 'band'); chain(pv, [[sx * .08, -.02, .1], [sx * .1, -.12, .14], [sx * .07, -.22, .13]], .016, .016, p.mL, 4); });
    pteruges(t, 10, p.m, p.mD, p.a, { h: .34, w: .11 });
    if (R() >= 1) crack(t, [[0, .52, front(.52, .006)], [.03, .46, front(.46, .006)]], p.aL);
    if (R() >= 2) glowBall(onCui(t, .38, 0, .07), .02, p.g, 0, 0, 0);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.m, p.mD);
      px(box(k, .2, .08, .3, p.m, 0, -.36, .07), 'greave'); // heavy sabatons
      const g = px(tcyl(k, .115, .1, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.1;
      px(tcyl(k, .125, .125, .06, p.mL, 0, -.26, .006, 10), 'band'); // a shackle
      chain(k, [[sx * .12, -.26, .02], [sx * .16, -.32, .04], [sx * .15, -.39, .06]], .014, .014, p.mL, 4); // its broken chain
      crack(k, [[.03, -.04, .105], [-.01, -.12, .11], [.03, -.2, .11]], p.a);
      px(ball(k, .088, p.m, 0, .02, .065, 1), 'greave').scale.set(1, .85, .7);
      if (R() >= 1) crack(k, [[-.04, -.07, .105], [-.02, -.16, .11]], p.aL);
      if (R() >= 2) glowBall(k, .016, p.g, 0, .03, .12);
    });
  },
  wings(t) { // plate wings: riveted slabs of primordial metal, molten seams, each hung from the arm on a chain
    wingRig(t, (f) => {
      const J = [[0, 0, 0], [.3, 0, .26], [.62, 0, .5]];
      chain(f, J, .045, .03, p.mD, 6);
      for (let i = 0; i < 7; i++) {
        const u = i / 6, x = .1 + u * .62, z = .16 + u * .36, L = .32 + .22 * Math.sin(u * PI * .9);
        const q = pivot(f, x, -.01 * (i % 2), z); q.rotation.y = .15 - u * .45;
        plate(q, [[-.07, 0], [.07, 0], [.08, -L * .8], [0, -L], [-.08, -L * .8]], .03, i % 2 ? p.m : p.mL, p.mD, .014);
        noOL(box(q, .01, .012, L * .7, p.a, 0, .02, -L * .45, glowB)); // the molten seam
        px(M(q, torusGeo(.022, .008), p.mL, 0, 0, .02), 'chain').rotation.y = HP;
      }
      if (R() >= 2) motes(f, 7, .3, .1, .8, p.g);
    }, { scale: 1.2, harness: (m) => { px(box(m, .2, .32, .06, p.mD, 0, -.02, 0), 'band'); px(M(m, torusGeo(.05, .015), p.mL, 0, .04, -.04), 'chain'); glowBall(m, .028, p.a, 0, -.06, -.04); } });
  },
});

// ==================================================================== 13 AEGIS OF ATHENA (200)
// refined bronze and gold, owl and key: a crested Corinthian with an owl over the brow, an aegis breastplate with the
// gorgoneion and a scaled shoulder cape, owl-feather greaves, barred owl wings
function owl(p, s, pal, x, y, z) {
  const o = pivot(p, x, y, z); const bd = px(ball(o, .07 * s, pal.mL, 0, .04 * s, 0, 1), 'feather'); bd.scale.set(.9, 1.1, .8);
  px(ball(o, .058 * s, pal.m, 0, .14 * s, .01 * s, 1), 'feather');
  for (const sx of [-1, 1]) { noOL(M(o, torusGeo(.022 * s, .006 * s), pal.mD, sx * .026 * s, .15 * s, .05 * s)); noOL(box(o, .02 * s, .02 * s, .01 * s, R() >= 1 ? pal.g : '#ffd84a', sx * .026 * s, .15 * s, .056 * s, glowB)); px(cone(o, .016 * s, .05 * s, pal.m, sx * .04 * s, .2 * s, 0, 4), 'feather'); }
  noOL(cone(o, .01 * s, .025 * s, pal.a, 0, .125 * s, .06 * s, 4)).rotation.x = PI; return o;
}
ARM.athena = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .58, 1.08);
    brim(h, .27, p.mL, .266, 1.08, .03);
    for (let i = 0; i < 14; i++) noOL(box(h, .022, .022, .01, i % 2 ? p.a : p.mD, Math.sin(i / 14 * PI * 2) * .27, .27, Math.cos(i / 14 * PI * 2) * .27 * 1.08 - .02)).rotation.y = i / 14 * PI * 2; // the key band
    cheekGuards(h, p.mD); noseGuard(h, p.mD); neckGuard(h, p.mD);
    px(box(h, .05, .06, .3, p.mD, 0, .515, -.1), 'band');
    plume(h, [[0, .1], [.1, .12], [.2, .05], [.24, -.08], [.2, -.24], [.12, -.36], [0, -.4], [-.02, -.24], [0, -.06]], .06, p.c, p.aL, .54);
    owl(h, .9, p, 0, .38, .2);
    if (R() >= 2) ring(h, .3, .01, p.g, 0, .7, -.12, HP * .7, glowB);
  },
  body(t, b) {
    cuirass(t, p.m);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 16; i++) { const a = PI * .5 + (i + (row % 2) * .5) / 16 * PI; const s = box(onCui(t, .58 - row * .045, a, .004), .045, .045, .014, (i + row) % 2 ? p.mL : p.m, 0, 0, 0, nS); s.rotation.z = PI / 4; px(s, 'scale'); } // the aegis's scaled cape over the shoulders and back
    for (let i = 0; i < 12; i++) { const a = -PI * .45 + i / 11 * PI * .9; px(cone(onCui(t, .5, a, .01), .015, .06, p.a, 0, -.04, 0, 4), 'scale').rotation.x = PI; } // its serpent fringe
    const gg = onCui(t, .4, 0, .03); px(ball(gg, .06, p.mL, 0, 0, 0, 1), 'cuirass').scale.z = .4; for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; chain(gg, [[Math.cos(a) * .05, Math.sin(a) * .05, .01], [Math.cos(a + .4) * .08, Math.sin(a + .4) * .08, .01]], .01, .005, p.a, 4); } for (const sx of [-1, 1]) noOL(box(gg, .016, .01, .01, p.c, sx * .02, .01, .03)); // the gorgoneion
    cuiBand(t, .148, .036, p.mD); for (let i = 0; i < 16; i++) noOL(box(onCui(t, .148, i / 16 * PI * 2, .02), .02, .02, .008, i % 2 ? p.c : p.mL));
    belt(t, p.l); epomides(t, p.m, p.c); pauldrons(b, p.m, p.c);
    pteruges(t, 12, p.c, p.mD, p.mL, { h: .32 });
    if (R() >= 1) gem(gg, 0, 0, .025, .016, p.aL, null);
    if (R() >= 2) cuiBand(t, .148, .01, p.g);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.l, '#24170f');
      const g = px(tcyl(k, .1, .088, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      shinBand(k, -.02, .026, p.mL); shinBand(k, -.29, .026, p.c);
      for (let i = 0; i < 5; i++) { const q = pivot(k, sx * .09, -.06 - i * .04, -.02); q.rotation.set(0, sx * HP, HP + sx * .3); plate(q, featherPts(.04, .1), .012, i % 2 ? p.mL : p.m, p.mD, .006); } // owl feathers up the outside
      px(ball(k, .08, p.m, 0, .02, .065, 1), 'greave').scale.set(1, .85, .7);
      if (R() >= 1) gem(k, 0, .03, .12, .015, p.aL, p.mD);
      if (R() >= 2) glowBall(k, .015, p.g, 0, -.16, .105);
    });
  },
  wings(t) { // owl wings: broad, rounded, barred bronze and pale feathers with blue tips, soft fringed edges
    wingRig(t, (f) => {
      featherWing(f, { n1: 8, n2: 8, rows: 2, len: .64, w: 1.6, c: { arm: p.mD, a: p.m, b: p.mL, edge: p.mD, cov: '#efe2c8', tip: p.c } });
      for (let i = 0; i < 6; i++) noOL(box(f, .3, .02, .014, p.mD, .3, .02, .1 + i * .06)).rotation.y = -.5 + i * .05; // bars across the coverts
      if (R() >= 2) motes(f, 6, .25, .2, .8, p.g);
    }, { scale: 1.15, harness: (m) => { px(box(m, .17, .28, .05, p.mD, 0, -.02, 0), 'band'); owl(m, .55, p, 0, -.02, -.05).rotation.y = PI; } });
  },
});

// ==================================================================== 14 ZEUS' TEMPEST (210)
// storm silver and blue lightning: an eagle-crowned helm with a lightning crest, silver plate cut by a bolt with blue
// storm cloth, greaves with bolt fins, eagle wings with veins of lightning
function bolt(p, s, color, opts) { const q = pivot(p, 0, 0, 0); const m = flat(q, [[.02 * s, .2 * s], [-.04 * s, .02 * s], [.0, .02 * s], [-.03 * s, -.2 * s], [.05 * s, -.0], [.01 * s, -.0]], .02, color, opts); m.rotation.x = -HP; return q; }
ARM.zeus = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .56, 1.08);
    brim(h, .27, p.mL, .266, 1.08, .032);
    for (const sx of [-1, 1]) px(box(h, .04, .17, .14, p.mD, sx * .21, .15, .06), 'helm').rotation.y = sx * .35;
    noseGuard(h, p.mD);
    const cr = pivot(h, 0, .55, -.04); cr.rotation.y = HP; const b1 = bolt(cr, 1.3, p.a, { emissive: '#0a2a6a' }); b1.position.set(0, .06, 0);
    for (const sx of [-1, 1]) { const w = pivot(h, sx * .24, .36, -.02); w.rotation.y = sx * (HP + .5); for (let i = 0; i < 3; i++) { const q = pivot(w, 0, 0, 0); q.rotation.x = -.3 - i * .3; const q2 = pivot(q, 0, 0, 0); q2.rotation.z = HP; plate(q2, featherPts(.06, .2 - i * .04), .016, p.mL, p.mD, .008); } } // eagle wings at the temples
    if (R() >= 1) gem(h, 0, .34, .265, .02, p.aL, p.mD);
    if (R() >= 2) { const g2 = bolt(cr, .9, p.g, glowB); g2.position.set(0, .06, .03); }
  },
  body(t, b) {
    cuirass(t, p.m);
    cuiBand(t, .148, .036, p.mD); cuiBand(t, .585, .028, p.mL);
    for (const sx of [-1, 1]) px(ball(onCui(t, .47, sx * .36, -.012), .095, p.mL, 0, 0, 0, 1), 'cuirass').scale.set(1.05, .62, .4);
    const bt = onCui(t, .38, 0, .03); bolt(bt, 1, p.a, { emissive: '#0a2a6a' }).rotation.z = .2; // the bolt across the chest
    belt(t, p.c); epomides(t, p.m, p.a);
    shoulders(b, (pv, sx) => { px(cap(pv, .12, PI * .5, p.m, 0, 0), 'pauldron'); px(tcyl(pv, .118, .124, .03, p.a, 0, -.02, 0, 10), 'band'); const w = pivot(pv, sx * .05, .05, 0); w.rotation.set(0, 0, -sx * .9); bolt(w, .6, p.aL); });
    cloak(t, p.c, p.a, .7, .38);
    pteruges(t, 12, p.c, p.mD, p.a, { h: .3 });
    if (R() >= 1) bolt(bt, .7, p.g, glowB).position.z = .02;
    if (R() >= 2) motes(pivot(t, 0, .4, 0), 8, .3, -.15, .2, p.g);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.c, p.mD);
      const g = px(tcyl(k, .1, .088, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      shinBand(k, -.02, .026, p.mL); shinBand(k, -.29, .026, p.a);
      const fn = pivot(k, sx * .1, -.12, 0); fn.rotation.y = sx * HP; bolt(fn, .7, p.a, { emissive: '#0a2a6a' });
      px(ball(k, .078, p.mL, 0, .02, .065, 1), 'greave').scale.set(1, .85, .7);
      if (R() >= 1) gem(k, 0, .02, .12, .014, p.aL, null);
      if (R() >= 2) noOL(box(k, .012, .24, .012, p.g, 0, -.16, .1, glowB));
    });
  },
  wings(t) { // eagle wings of storm silver: long fingered primaries, blue-lit edges and a fork of lightning down each
    wingRig(t, (f) => {
      featherWing(f, { n1: 10, n2: 8, rows: 1, len: .82, w: 1.2, c: { arm: p.mD, a: p.m, b: p.mL, edge: p.a, cov: '#e8eef8', tip: p.aL, em: '#1a2a4a' } });
      crack(f, [[.05, .02, .05], [.2, .02, .22], [.15, .02, .3], [.35, .02, .45], [.3, .02, .52], [.55, .02, .7]], p.aL);
      if (R() >= 1) crack(f, [[.3, .02, .1], [.45, .02, .05], [.4, .02, -.05], [.6, .02, -.15]], p.g);
      if (R() >= 2) motes(f, 8, .3, .2, .9, p.g);
    }, { scale: 1.2, harness: (m) => { px(box(m, .17, .3, .05, p.mD, 0, -.02, 0), 'band'); glowBall(m, .03, p.a, 0, .05, -.045); } });
  },
});

// ==================================================================== 15 NEMESIS' JUDGMENT (230)
// ceremonial black and crimson: a faceless judge's helm with a crimson blindfold band and a crest of balance scales,
// black plate with a crimson sash and the scales on the breast, pointed greaves, wings of black blade-feathers
function scales(p, s, color, pan) { const q = pivot(p, 0, 0, 0); px(box(q, .012 * s, .14 * s, .012 * s, color, 0, 0, 0), 'band'); px(box(q, .16 * s, .012 * s, .012 * s, color, 0, .06 * s, 0), 'band'); for (const sx of [-1, 1]) { seg(q, [sx * .08 * s, .06 * s, 0], [sx * .08 * s, -.0, 0], .003 * s, .003 * s, color, 3); const pn = px(tcyl(q, .035 * s, .02 * s, .015 * s, pan || color, sx * .08 * s, -.01 * s, 0, 8), 'band'); pn.rotation.x = 0; } return q; }
ARM.nemesis = (p) => ({
  helmet(h) {
    const c = helmShell(h, p.m, PI * .66, 1.08); c.scale.y = 1.08;
    const fc = px(box(h, .32, .26, .06, p.mD, 0, .2, .235), 'helm'); fc.rotation.x = -.1; // the faceless mask
    px(box(h, .34, .05, .03, p.a, 0, .24, .27), 'cloth'); // the crimson blindfold band
    for (const sx of [-1, 1]) px(box(h, .03, .14, .02, p.a, sx * .16, .14, -.24), 'cloth').rotation.z = sx * .2; // its tails
    const cr = pivot(h, 0, .58, -.02); cr.scale.setScalar(1.3); scales(cr, 1, p.mL, p.a);
    for (let i = 0; i < 5; i++) px(cone(h, .02, .12 + (i % 2) * .05, p.mD, (i - 2) * .08, .5 - Math.abs(i - 2) * .02, -.06, 4), 'helm');
    if (R() >= 1) for (const sx of [-1, 1]) noOL(box(h, .05, .012, .012, p.aL, sx * .06, .245, .29, glowB));
    if (R() >= 2) ring(h, .26, .01, p.g, 0, .76, -.06, HP * .7, glowB);
  },
  body(t, b) {
    cuirass(t, p.m);
    for (const sx of [-1, 1]) px(ball(onCui(t, .47, sx * .36, -.012), .095, p.mL, 0, 0, 0, 1), 'cuirass').scale.set(1.05, .62, .4);
    cuiBand(t, .148, .036, p.mD); cuiBand(t, .585, .028, p.a);
    const sash = onCui(t, .36, -.5, .02); px(box(sash, .07, .56, .014, p.a), 'cloth').rotation.z = -.75; // the crimson sash
    const sc = onCui(t, .45, .1, .03); scales(sc, .9, p.mL, p.a);
    belt(t, p.mD); epomides(t, p.m, p.a);
    shoulders(b, (pv, sx) => { px(cap(pv, .12, PI * .5, p.m, 0, 0), 'pauldron'); for (let i = 0; i < 3; i++) { const q = pivot(pv, sx * .02, .02, (i - 1) * .05); q.rotation.set(0, 0, -sx * (1.0 + i * .15)); px(flat(q, [[-.015, 0], [0, .16 - i * .02], [.015, 0]], .012, p.mL), 'plate').rotation.x = -HP; } px(tcyl(pv, .118, .124, .02, p.a, 0, -.03, 0, 10), 'band'); });
    pteruges(t, 12, p.m, p.c, p.a, { h: .36, w: .085 });
    if (R() >= 1) glowBall(sc, .014, p.aL, 0, .07, .01);
    if (R() >= 2) cuiBand(t, .148, .01, p.g);
  },
  boots(t, b) {
    bootPair(b, (k) => {
      bootFoot(k, p.m, p.mD);
      px(cone(k, .06, .14, p.m, 0, -.35, .22, 4), 'greave').rotation.x = HP; // pointed sabatons
      const g = px(tcyl(k, .1, .086, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      px(box(k, .03, .26, .02, p.a, 0, -.15, .1), 'cloth');
      shinBand(k, -.02, .026, p.mL);
      px(cone(k, .05, .1, p.mL, 0, .06, .07, 4), 'greave').rotation.x = .5;
      if (R() >= 1) noOL(box(k, .01, .2, .01, p.aL, 0, -.15, .112, glowB));
      if (R() >= 2) glowBall(k, .014, p.g, 0, .07, .11);
    });
  },
  wings(t) { // judgment wings: black feathers cut like blades, crimson-edged, falling in straight ranks
    wingRig(t, (f) => {
      const J = [[0, 0, 0], [.3, 0, .26], [.6, 0, .46]]; chain(f, J, .034, .024, p.mD, 5);
      for (let i = 0; i < 11; i++) { const u = i / 10, x = .05 + u * .6, z = .06 + u * .42, L = .38 + .4 * u, q = pivot(f, x, -.003 * (i % 2), z); q.rotation.y = .5 - u * .9;
        plate(q, [[-.035, 0], [.035, 0], [.03, -L * .85], [0, -L], [-.02, -L * .9]], .016, i % 2 ? p.m : p.mL, p.a, .007); }
      for (let i = 0; i < 7; i++) { const u = i / 6, q = pivot(f, .05 + u * .55, .012, .1 + u * .38); q.rotation.y = .4 - u * .7; plate(q, [[-.03, 0], [.03, 0], [0, -.2]], .014, p.mD, p.a, .006); }
      if (R() >= 2) motes(f, 7, .3, .1, .8, p.g);
    }, { scale: 1.2, harness: (m) => { px(box(m, .17, .3, .05, p.mD, 0, -.02, 0), 'band'); scales(pivot(m, 0, .02, -.04), .6, p.mL, p.a).rotation.y = PI; } });
  },
});

// ==================================================================== 16 CROWN OF TARTARUS (250)
// abyssal purple and infernal fire: a horned crown-helm burning at the points, plate split by a chasm of fire, flame-
// skirted, greaves with infernal spikes, great bat-like wings of purple membrane veined with fire
ARM.tartarus = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .62, 1.08);
    const mk = px(box(h, .34, .13, .06, p.mD, 0, .22, .228), 'helm'); mk.rotation.x = -.15;
    for (const sx of [-1, 1]) noOL(box(h, .08, .02, .02, p.a, sx * .07, .215, .264, glowB));
    const cr = ring(h, .262, .028, p.mD, 0, .36, -.02); cr.scale.y = 1.08; // the crown
    for (let i = 0; i < 7; i++) { const a = (i - 3) * .42; px(cone(h, .03, .12 + (i % 2 ? 0 : .08), p.mL, Math.sin(a) * .26, .44 + (i % 2 ? 0 : .04), Math.cos(a) * .27 - .02, 4), 'helm'); if (!(i % 2)) glowBall(h, .016, p.a, Math.sin(a) * .26, .56, Math.cos(a) * .27 - .02); }
    for (const sx of [-1, 1]) chain(h, [[sx * .2, .4, -.06], [sx * .34, .44, -.12], [sx * .4, .38, -.24], [sx * .36, .3, -.3]], .05, .01, p.mL, 6); // ram's horns curling down
    if (R() >= 1) gem(h, 0, .34, .265, .022, p.g, p.mD);
    if (R() >= 2) for (let i = 0; i < 4; i++) flame(h, (i - 1.5) * .1, .56, -.06, 1, p.a, p.g, true);
  },
  body(t, b) {
    cuirass(t, p.m);
    for (let i = 0; i < 5; i++) { const y = .26 + i * .065; for (const sx of [-1, 1]) px(box(onCui(t, y, sx * .45, .012), .16, .022, .02, p.mD), 'cuirass').rotation.z = sx * .25; }
    noOL(box(onCui(t, .38, 0, .018), .04, .36, .02, '#0a0410')); crack(t, [[0, .55, front(.55, .02)], [.02, .45, front(.45, .025)], [-.015, .35, front(.35, .025)], [.01, .24, front(.24, .025)], [0, .16, front(.16, .02)]], p.a); // the chasm down the front
    cuiBand(t, .148, .036, p.mD); cuiBand(t, .585, .028, p.mL);
    belt(t, p.mD);
    shoulders(b, (pv, sx) => { px(cap(pv, .125, PI * .5, p.m, 0, 0), 'pauldron'); px(tcyl(pv, .124, .13, .04, p.mD, 0, -.03, 0, 10), 'band'); for (let i = 0; i < 3; i++) px(cone(pv, .025, .12 - i * .02, p.mL, sx * .03, .08, (i - 1) * .06, 4), 'helm').rotation.z = -sx * .5; });
    pteruges(t, 12, p.c, p.m, p.a, { h: .36, w: .09 });
    for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * PI * 2; flame(t, Math.sin(a) * .26, -.26, Math.cos(a) * .26, .8, p.a, p.mD, true).rotation.set(PI, a, 0); } // flames licking under the skirt
    if (R() >= 1) glowBall(onCui(t, .42, 0, .03), .02, p.g, 0, 0, 0);
    if (R() >= 2) motes(pivot(t, 0, .35, 0), 8, .32, -.15, .2, p.g);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, p.m, p.mD);
      const g = px(tcyl(k, .1, .088, .3, p.m, 0, -.155, .006, 9), 'greave'); g.scale.z = 1.08;
      shinBand(k, -.03, .03, p.mD); shinBand(k, -.285, .03, p.mD);
      crack(k, [[0, -.05, .105], [.02, -.13, .108], [-.01, -.21, .108], [0, -.27, .104]], p.a);
      for (let i = 0; i < 3; i++) { const c = px(cone(k, .02, .07, p.mL, sx * .1, -.08 - i * .07, -.02, 4), 'helm'); c.rotation.z = -sx * HP; }
      px(ball(k, .078, p.mD, 0, .02, .065, 1), 'greave').scale.set(1, .85, .7);
      if (R() >= 1) flame(k, 0, .03, .1, .7, p.a, p.mD, true);
      if (R() >= 2) glowBall(k, .016, p.g, 0, -.38, .2);
    });
  },
  wings(t) { // abyssal wings: a purple membrane on black bones, veined with fire, flames at the finger-tips
    wingRig(t, (f) => {
      const MEM = [[0, .02], [.3, .26], [.62, .52], [1.12, .7], [.9, .4], [1.0, .16], [.78, .06], [.8, -.2], [.6, -.1], [.52, -.42], [.34, -.2], [.14, -.34], [0, -.1]];
      plate(f, MEM, .018, p.c, p.m, .02);
      const J = [[0, 0, 0], [.32, 0, .26], [.62, 0, .52]]; chain(f, J, .036, .026, p.mD, 6);
      for (const tp of [[1.12, 0, .7], [1.0, 0, .16], [.8, 0, -.2], [.52, 0, -.42]]) { chain(f, [J[2], tp], .022, .009, p.mD, 5); crack(f, [[J[2][0] + (tp[0] - J[2][0]) * .2, .014, J[2][2] + (tp[2] - J[2][2]) * .2], [J[2][0] + (tp[0] - J[2][0]) * .7, .014, J[2][2] + (tp[2] - J[2][2]) * .7]], p.a); const fl = flame(f, tp[0], .0, tp[2], 1, p.a, p.mD, true); fl.rotation.x = HP; }
      if (R() >= 2) motes(f, 8, .35, .0, .7, p.g);
    }, { scale: 1.2, harness: (m) => { px(box(m, .18, .3, .05, p.mD, 0, -.02, 0), 'band'); glowBall(m, .03, p.a, 0, .05, -.045); } });
  },
});

// ==================================================================== 17 CHAOS (300)
// primordial distortion: plates that do not quite touch, held apart by crimson seams of light, fragments adrift at
// impossible angles, a halo of slowly orbiting polyhedra; the wings are not wings at all but a broken geometry of void
// slabs and rings
const tan = (q) => { const u = pivot(q, 0, 0, 0); u.rotation.x = -HP; return u; }; // a plate tangent to the surface a pivot faces out of
const polyGeo = (() => { let g = null; return () => g || (g = new THREE.TetrahedronGeometry(1, 0)); })();
function shard(p, x, y, z, s, color, rot = 0, glow) { const m = M(p, polyGeo(), color, x, y, z, glow ? glowB : { emissive: '#1a0a2a' }); m.scale.setScalar(s); m.rotation.set(rot, rot * 1.7, rot * .6); return m; }
ARM.chaos = (p) => ({
  helmet(h) {
    helmShell(h, p.m, PI * .62, 1.08);
    for (const [y, a, w] of [[.42, .4, .2], [.44, -.6, .18], [.36, 2.6, .22], [.48, -2.2, .16]]) { const q = pivot(h, Math.sin(a) * .29, y, Math.cos(a) * .3 - .02); q.rotation.set(.3, a, .4); glowPlate(tan(q), [[-w / 2, 0], [w / 2, -.02], [w / 2 - .02, .1], [-w / 2 + .03, .12]], .03, p.mL, p.a, .01); } // plates lifted off the shell
    const mk = px(box(h, .34, .12, .06, p.mD, 0, .22, .23), 'helm'); mk.rotation.set(-.15, 0, .06); // the visor, a little askew
    for (const sx of [-1, 1]) noOL(box(h, .08, .02, .02, p.a, sx * .07, .215 + sx * .006, .265, glowB));
    const halo = pivot(h, 0, .68, -.08); halo.rotation.x = -.5; for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; shard(halo, Math.cos(a) * .2, 0, Math.sin(a) * .2, .035 + (i % 3) * .01, i % 2 ? p.g : p.a, a, i % 2 === 0); }
    if (R() >= 1) ring(halo, .2, .006, p.g, 0, 0, 0, HP, glowB);
    if (R() >= 2) for (const [x, y, z] of [[.3, .5, .1], [-.32, .44, -.06], [.06, .82, -.2]]) shard(h, x, y, z, .03, p.a, x * 9, true);
  },
  body(t, b) { // Chaos Full-Body Armor
    cuirass(t, '#05030a');
    for (const [y, a, w, hh, off] of [[.47, -.38, .2, .16, .03], [.48, .4, .2, .15, .045], [.3, -.15, .22, .14, .035], [.28, .3, .16, .16, .05], [.46, PI, .34, .2, .03], [.26, PI, .3, .16, .04], [.38, -1.4, .14, .24, .04], [.36, 1.4, .14, .24, .055]]) {
      const q = onCui(t, y, a, off); q.rotation.z += (a * 7 % 1) * .3 - .15; glowPlate(tan(q), [[-w / 2, -hh / 2], [w / 2, -hh / 2 + .02], [w / 2 - .02, hh / 2], [-w / 2 + .02, hh / 2 - .01]], .03, (w * 100 | 0) % 2 ? p.m : p.mL, (hh * 100 | 0) % 2 ? p.a : p.g, .012); // plates held apart over a void
    }
    const core = onCui(t, .4, 0, .02); noOL(ball(core, .05, '#020104', 0, 0, 0, 1)).scale.z = .5; ring(core, .055, .008, p.a, 0, 0, .02, 0, glowB); ring(core, .075, .005, p.g, 0, 0, .02, .5, glowB);
    cuiBand(t, .148, .036, p.mD); belt(t, p.mD);
    shoulders(b, (pv, sx) => { glowPlate(pivot(pv, 0, .1, 0), [[-.12, -.1], [.12, -.1], [.1, .1], [-.08, .12]], .04, p.m, p.a, .012); const q = pivot(pv, sx * .06, .16, 0); q.rotation.z = -sx * .5; glowPlate(q, [[-.09, -.06], [.09, -.05], [.06, .07], [-.07, .06]], .03, p.mL, p.g, .01); shard(pv, sx * .12, .24, -.04, .04, p.a, sx * 2, true); });
    pteruges(t, 12, '#05030a', p.m, p.a, { h: .36, w: .09 });
    if (R() >= 1) for (const [x, y, z] of [[.3, .3, .1], [-.32, .44, .06], [.26, .52, -.14]]) shard(t, x, y, z, .025, p.g, x * 7, true);
    if (R() >= 2) motes(pivot(t, 0, .4, 0), 10, .34, -.2, .25, p.a);
  },
  boots(t, b) {
    bootPair(b, (k, sx) => {
      bootFoot(k, '#05030a', p.mD);
      px(shin(k, p.m), 'greave');
      for (const [y, a] of [[-.08, .2], [-.18, -.3], [-.26, .5]]) { const q = pivot(k, Math.sin(a) * .11, y, Math.cos(a) * .11); q.rotation.set(.2, a, a); glowPlate(tan(q), [[-.05, -.04], [.05, -.03], [.04, .04], [-.04, .05]], .02, p.mL, p.a, .008); }
      shard(k, sx * .12, -.06, -.04, .03, p.g, sx * 3, true); shard(k, sx * .1, -.2, .08, .022, p.a, sx * 5, true);
      if (R() >= 1) ring(k, .12, .005, p.g, 0, -.3, 0, HP + .2, glowB);
      if (R() >= 2) shard(k, 0, .08, .12, .03, p.a, 1.3, true);
    });
  },
  wings(t) { // not wings: a fractured geometry spread like wings: void slabs at impossible angles, linked by crimson rings, shards adrift
    wingRig(t, (f) => {
      const slabs = [[.12, .1, .18, .2, .3], [.34, .3, .2, .24, -.4], [.6, .5, .22, .2, .6], [.9, .66, .18, .16, -.2], [.56, .14, .2, .22, .9], [.82, .1, .16, .18, -.7], [.4, -.16, .18, .24, .2], [.7, -.22, .14, .18, -1.1], [.2, -.2, .14, .18, .5]];
      slabs.forEach(([x, z, w, hh, r], i) => { const q = pivot(f, x, (i % 3 - 1) * .03, z); q.rotation.set(r * .3, r, r * .2); glowPlate(q, [[-w / 2, -hh / 2], [w / 2, -hh / 2 + .03], [w / 2 - .03, hh / 2], [-w / 2 + .02, hh / 2 - .02]], .026, i % 2 ? p.m : '#05030a', i % 3 ? p.a : p.g, .012); });
      for (const [x, z, r] of [[.24, .2, .07], [.5, .32, .09], [.74, .38, .06], [.46, -.02, .08]]) ring(f, r, .007, p.a, x, .02, z, 0, glowB);
      for (let i = 0; i < 6; i++) shard(f, 1.0 + (i % 3) * .08, .02, .8 - i * .16, .03 + (i % 2) * .015, i % 2 ? p.g : p.a, i, true);
      if (R() >= 2) motes(f, 9, .4, .0, .8, p.a);
    }, { scale: 1.2, harness: (m) => { px(box(m, .17, .3, .05, '#05030a', 0, -.02, 0), 'band'); ring(m, .05, .008, p.a, 0, .03, -.045, 0, glowB); shard(m, 0, .03, -.05, .03, p.g, 1, true); } });
  },
});

// ---------------------------------------------------------------------------------------------------------- registration
// pixel-dressing hints: fur, scales, feathers, stone and cloth read as such whatever their colour
const FAM_BY_SET = { hunt: { m: 'leather', mL: 'fur', mD: 'leather', c: 'fur' }, cyclops: { m: 'stone', mL: 'stone', mD: 'stone' }, delphi: { m: 'scale', mL: 'scale' } };
for (const def of Object.values(BASES)) {
  if (def.kind !== 'set' || !['helmet', 'body', 'boots', 'wings'].includes(def.cat)) continue;
  const S = SET_BY[def.setId], A = ARM[S.id]; if (!A) continue;
  const kit = () => A(S.pal), fn = def.cat;
  GEAR_BUILD[def.id] = fn === 'helmet' ? (h) => kit().helmet(h) : fn === 'body' ? (t, b) => kit().body(t, b) : fn === 'boots' ? (t, b) => kit().boots(t, b) : (t) => kit().wings(t);
  PXACC[def.id] = S.pal.a;
  const fam = FAM_BY_SET[S.id]; if (fam) PXFAM[def.id] = Object.fromEntries(Object.entries(fam).map(([k, v]) => [S.pal[k], v]));
}
export const ARMOR_SETS = Object.keys(ARM);
KIT.ARM_KITS = ARM; // BETA ONLINE JOBS phase 7 (archer, js/online/jobs/archer.js): the set kits by id, so an online set can reuse a cut in its own palette (read only online)
