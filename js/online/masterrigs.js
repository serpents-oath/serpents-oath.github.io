// BETA ONLINE JOBS: the four job masters' own bodies (Roy 06.11: "The archer NPC: make her a really good-looking young woman.
// The warrior NPC: a big, really muscular woman. The wizard NPC: a small kid-like figure with a huge white beard (and
// physically small too). The rogue NPC: a fat guy with black hair and a sword on his side, at the waist.")
//   Atalanta      the huntress: a fine young face, a long chestnut braid down her back (and two thin side braids), a short
//                 green hunting chiton, high laced boots, quiver on the back and bow in the left hand, the golden apple
//   Hippolyta     the Amazon queen: x1.24 of V's height, a broad chest and shoulders, thick arms and legs; a crested helm
//                 pushed up off her face, a bronze cuirass, shoulder guards, pteruges, bracers and greaves, a red cape, a
//                 long dark braid, the dory and a crescent pelta
//   Damnameneus   one of the Idaean Dactyls, the tiny first wizards of Mount Ida: child height (x.6, his head a little big
//                 for him), an old face under white brows, a huge white beard falling to his feet, a long star-sewn robe, a
//                 tall Phrygian cap, a staff with a glowing orb
//   Autolycus     a fat man: a wide chest and a big belly, a round face, black curls and a short black beard; a dark
//                 chiton (its colours still shift a little in every talk, jobcast.js), a belt with a short sword sheathed at
//                 his left hip, purses
// The game's own rig: humanoid() through the cast's kit (cast.js CASTKIT and its exported dressers), pixel-art textures under
// PXART, finished the cast's way (done: baked, outlined). ONLINE ONLY: jobcast.js (PEOPLE) is the one caller. r.markH: the
// height of a quest mark over this one (quests.js; the default is 2.55 x the rig's scale), set where a hat, a crest or a
// small body puts the head elsewhere.
import * as THREE from '../three.module.min.js';
import { mat, box, ball, cone, tcyl, pivot, hangChain } from '../models.js';
import { CASTKIT, kx, turn, chiton, drape, sandals, boots, hem, neckTrim, bust, curls, hairCap, beard, robe, belt, cape, lashes,
  bracer, staff, hold, strap, fillet, corinth, braids, pouch, chlamys, wrapSkirt, armband } from '../cast.js';
import * as PG from '../pxgods.js';
import { PXART } from '../pxart.js';

const PI = Math.PI, K = CASTKIT;
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
// thicker limbs: the meshes on a joint (not the joints, so lengths and poses stay the rig's)
function thick(joints, kx0, kz0 = kx0) { for (const J of joints) for (const c of J.children) if (c.isMesh) { c.scale.x *= kx0; c.scale.z *= kz0; } }
const chestOf = (r) => r.torso.children[1]; // humanoid(): [hips, chest, neck]
// a long braid down the back from the crown: lobes on hinges, swung by the rope physics (as cast.js ponytail, longer)
function backBraid(r, col, band, n = 7, s = .065) {
  const pv = pivot(r.head, 0, .24, -.19); pv.rotation.x = .25;
  const segs = []; let par = pv;
  for (let i = 0; i < n; i++) {
    const p = i ? pivot(par, 0, -.085, -.004) : pivot(pv, 0, 0, 0); segs.push(p);
    const bc = i % 2 ? shade(col, .86) : col, b = ball(p, s - i * .004, bc, 0, 0, 0, PXART ? 1 : 0, kx('braid', bc)); b.scale.set(1, 1.25, .85); par = p;
  }
  if (band) { tcyl(pv, .045, .045, .03, band, 0, .03, 0, 6, kx('trim', band, { noShadow: true })); ball(par, .03, band, 0, -.06, 0, 0, kx('gem', band, { noShadow: true })); }
  hangChain(r, segs, { end: [0, -.08, 0], k: 170, damp: 11, air: .1, rad: .045, sec: .9, lo: -.3, hi: 1.6, side: .5 });
  return pv;
}

// ------------------------------------------------------------------------------------------- Atalanta, the huntress
export function makeHuntress() {
  const SK = '#eec3a0', GR = '#4a7d3c', GR2 = '#355e2c', HAIR = '#8a4a26', LEA = '#6a4428', CREAM = '#ece2c8', SILVER = '#dfe6ee';
  const r = K.godBody({ skin: SK, top: GR, bottom: GR, eyes: '#3a7a52', brow: '#6a3a1e', browTilt: .12, liner: '#2a1a12', lips: '#c0605c', female: true, scale: .99 });
  chestOf(r).scale.x *= .96;
  hairCap(r, HAIR, { h: .84, locks: 'part' }); backBraid(r, HAIR, CREAM, 8, .066); braids(r, HAIR, CREAM, 3);
  fillet(r, CREAM, .34, '#4ae08a');
  chiton(r, GR, { y1: -.4, trim: CREAM, folds: GR2 }); bust(r, GR); neckTrim(r, CREAM);
  drape(r, CREAM, '#b8823a', .74, .1, .4); // a deer-hide band from the shoulder
  belt(r, LEA, .16, SILVER, .045); bracer(r, LEA, 'L', .17); armband(r, '#d8b04a', 'R');
  boots(r, LEA, '#8a5a34');
  const ap = ball(r.torso, .05, '#e5b43a', -.19, .1, .14, 1, { noShadow: true }); ap.name = 'golden_apple'; // the race's golden apple at her belt
  ball(r.torso, .012, '#5a8a3a', -.19, .155, .14, 0, { noShadow: true });
  if (PXART) { PG.quiver(r, '#7a4a28', CREAM, PG.AG); r.bow = PG.bow(r.handL, '#8a5a2a', PG.AG); PG.seal(r); }
  else { K.quiver(r, '#7a4a28', CREAM); r.bow = K.bow(r.handL, '#8a5a2a'); }
  // Roy 07.11: her bow was the wrong way round; the string toward her, the limbs curving away, held where she held it: the
  // bow turned half round its own long axis through the grip (the grip: the arc's middle, x 0 in PG.bow, -.25 in K.bow), and
  // .6 rad short of the half turn, so the string runs just before her body (a full half turn hides it inside her)
  { const gx = PXART ? 0 : -.25, a = Math.PI - .6; r.bow.rotation.y += a; r.bow.position.x += gx * (1 - Math.cos(a)); r.bow.position.z += gx * Math.sin(a); }
  r.markH = 2.5;
  return K.done(r);
}

// ------------------------------------------------------------------------------------------- Hippolyta, the Amazon queen
export function makeAmazon() {
  const SK = '#c48a62', BRONZE = '#c9963c', RED = '#9e1b1b', HAIR = '#2a1610', LEA = '#5a3a22';
  const S = 1.24;
  const r = K.godBody({ skin: SK, top: BRONZE, bottom: RED, eyes: '#5a3a1a', brow: '#1e120c', browTilt: .26, liner: '#2a1810', lips: '#a85a4a', female: true, jaw: 1, scale: S });
  chestOf(r).scale.x *= 1.3 / .93; chestOf(r).scale.z *= 1.12; // (godBody narrowed a woman's chest: broad here)
  r.torso.children[0].scale.x *= 1.18; // the hips
  for (const A of [r.armL, r.armR]) A.position.x *= 1.16;
  thick([r.armL, r.armR], 1.6, 1.45); thick([r.elbowL, r.elbowR], 1.42, 1.3); thick([r.legL, r.legR], 1.28); thick([r.kneeL, r.kneeR], 1.2);
  for (const L of [r.legL, r.legR]) L.position.x *= 1.15;
  r.head.scale.setScalar(.94); // a big body under a head of the usual size reads as bigger still
  hairCap(r, HAIR, { h: .8 }); backBraid(r, HAIR, '#d8a848', 7, .07);
  if (PXART) { PG.chest(r, PG.cuirass(PG.BZ), PG.BZ[3]); } else { K.pecs(r, BRONZE, 1.3); K.abs(r, '#a87a2a'); }
  corinth(r, BRONZE, RED, true); // pushed up: her face bare
  hem(r, '#f0d070', .57, .262 * 1.18, .72, .03);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, c = i % 2 ? '#e6dcc0' : RED; const st = PXART ? PG.bx(r.torso, .085, .3, .03, PG.stripMats(i % 2 ? PG.lift(PG.soft(c)) : PG.R6(c), !(i % 2)), Math.sin(a) * .3, -.1, Math.cos(a) * .24) : box(r.torso, .085, .3, .03, c, Math.sin(a) * .3, -.1, Math.cos(a) * .24); st.rotation.y = a; st.rotation.x = .15 * Math.cos(a); }
  for (const A of [r.armL, r.armR]) { const pa = PXART ? PG.bl(A, .125, PG.lamesMat(BRONZE), 0, .03, 0, 1) : ball(A, .125, BRONZE, 0, .03, 0, 1); pa.scale.set(1.15, .72, 1.1); } // shoulder guards, on the arms (they move with them)
  cape(r, RED, 1.05, .6, { flare: .14 }); belt(r, LEA, .12, BRONZE, .07, .24);
  K.greaves(r, BRONZE); sandals(r, LEA, LEA); bracer(r, BRONZE, 'LR', .18);
  for (const sx of [-1, 1]) tcyl(sx < 0 ? r.armL : r.armR, .1, .095, .04, '#d8a848', 0, -.13, 0, 8, kx('gold', '#d8a848', { noShadow: true })); // arm rings round the biceps
  if (PXART) {
    const sp = PG.shaft(r.handR, PG.WD, 2.6, .45, { rings: [[.04, PG.BZ], [.96, PG.BZ]] }); PG.spearHead(sp, PG.BZ, 1.7); r.spear = sp;
    const sh = PG.shield(r.elbowL, .42, PG.BZ, 'serpent', { boss: true, field: RED }); sh.position.set(-.14, -.12, .04); r.shield = sh;
    PG.seal(r);
  } else {
    const sp = staff(r.handR, '#6a4a2a', 2.6, .45); cone(sp, .06, .3, BRONZE, 0, 1.85, .03, 4); r.spear = sp;
    const sh = K.roundShield(r.elbowL, .42, BRONZE, '#8a5a24', { boss: '#f0d070' }); sh.position.set(-.14, -.12, .04); r.shield = sh;
  }
  r.markH = 2.55 * S + .1; // over the crest
  return K.done(r);
}

// ------------------------------------------------------------------------------------------- Damnameneus, the Dactyl
const STARS = '#e8d070';
export function makeDactyl() {
  const SK = '#e0a882', WH = '#f4f1ea', WH2 = '#d8d4cc', BLUE = '#3a3a8a', BLUE2 = '#2a2a66', CAP = '#a8282a';
  const S = .6;
  const r = K.godBody({ skin: SK, top: BLUE, bottom: BLUE, eyes: '#4a6ab0', brow: WH, browTilt: -.1, lips: '#9a5a50', old: true, scale: S });
  r.head.scale.setScalar(1.22); r.head.position.y -= .02; // a child's proportions: the head big for the body
  chestOf(r).scale.x *= 1.02;
  robe(r, BLUE, { top: .22, bot: .37, y0: .3, y1: -.86, folds: BLUE2 }); hem(r, STARS, -.84, .37, .85, .05);
  const ch = turn(tcyl(r.torso, .25, .2, .42, BLUE, 0, .38, 0, 8, kx('bodice', BLUE))); ch.scale.z = .74;
  for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + .3, y = -.65 + (i % 3) * .28; ball(r.torso, .022, STARS, Math.sin(a) * .34, y, Math.cos(a) * .31, 0, { noShadow: true, basic: true }); } // stars sewn on the robe
  for (const A of [r.armL, r.armR]) { ball(A, .095, BLUE, 0, 0, 0, 0, kx('ball', BLUE)); turn(tcyl(A, .085, .1, .32, BLUE, 0, -.17, 0, 8, kx('sleeve', BLUE))); } // wide sleeves
  belt(r, '#c8a050', .14, null, .035, .225);
  // the white hair round his head, bushy brows over the eyes
  for (const sx of [-1, 1]) { ball(r.head, .085, WH, sx * .19, .2, -.04, 1, kx('beard', WH)).scale.set(.8, 1.1, 1.1); const bw = box(r.head, .09, .035, .03, WH, sx * .075, .265, .2, kx('mous', WH, { noShadow: true })); bw.rotation.z = -sx * .2; }
  ball(r.head, .17, WH, 0, .2, -.12, 1, kx('beard', WH)).scale.set(1.15, 1, 1);
  // the beard: thick round the face, then a long fall down his front to the ground (on the torso, so it hangs straight; flat
  // white with the toon light, as the beard texture browns a white)
  r.beardCol = WH; { const h = r.head; ball(h, .16, WH, 0, .1, .1, 1).scale.set(1.05, .8, .82); const b = tcyl(h, .17, .12, .3, WH, 0, -.06, .13, 8); b.scale.z = .7; b.rotation.x = .05;
    for (const sx of [-1, 1]) { const m = box(h, .1, .04, .05, WH2, sx * .055, .125, .205, { noShadow: true }); m.rotation.z = sx * .35; } // the moustache, curling down
    if (r.mouth) { r.mouth.position.set(0, .092, .225); r.mouth.material = mat('#5a2a24'); } }
  const fall = pivot(r.torso, 0, .6, .21), BO = { noShadow: false };
  const segs = [[.12, .17, .5, 0], [.17, .21, .55, -.5], [.21, .25, .42, -1.05]]; // [top r, bottom r, length, y]
  for (const [rt, rb, h, y] of segs) { const m = tcyl(fall, rt, rb, h, WH, 0, y - h / 2, .03 - y * .1, 9, BO); m.scale.z = .5; m.rotation.x = -.08; }
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const l = tcyl(fall, .04, .025, .5 + i * .22, i % 2 ? WH2 : WH, sx * (.12 + i * .035), -.35 - i * .2, .07 - i * .02, 5, BO); l.rotation.z = sx * (.05 + i * .04); } // locks at its edges
  for (let i = 0; i < 4; i++) box(fall, .012, .9, .01, WH2, (i - 1.5) * .07, -.75, .1 + .05 * Math.abs(i - 1.5), { noShadow: true }).rotation.x = -.1; // strands
  const tip = ball(fall, .22, WH, 0, -1.47, .2, 1, BO); tip.scale.set(1.25, .3, .9); // the end curls on the ground before his feet
  // a tall pointed hat, the robe's blue sewn with stars, its tip bending forward (the Phrygian cap of Ida grown a wizard's height)
  const HAT = '#34307a', cp = pivot(r.head, 0, .33, -.03); cp.rotation.x = -.12;
  tcyl(cp, .3, .3, .035, shade(HAT, .8), 0, 0, 0, 12, kx('felt', shade(HAT, .8))); // the brim
  cone(cp, .205, .62, HAT, 0, .32, 0, 10, kx('felt', HAT));
  const tp = pivot(cp, 0, .56, 0); tp.rotation.x = .9; cone(tp, .055, .2, HAT, 0, .08, 0, 8, kx('felt', HAT)); ball(tp, .035, STARS, 0, .19, 0, 0, { noShadow: true, basic: true });
  tcyl(cp, .2, .19, .05, STARS, 0, .05, 0, 10, kx('trim', STARS, { noShadow: true })); // a gold band
  for (const [x, y, z] of [[.12, .17, .11], [-.08, .24, .12], [.02, .4, .1]]) ball(cp, .022, STARS, x, y, z, 0, { noShadow: true, basic: true });
  // the staff: taller than him, a glowing orb in a crook at the top
  sandals(r, '#5a3a22', '#7a4e2a');
  const st = staff(r.handR, '#6a4a2a', 2.2, .5);
  const crook = tcyl(st, .03, .035, .22, '#6a4a2a', .06, 1.62, .03, 5); crook.rotation.z = -.7;
  const orb = ball(st, .09, '#8ad8ff', 0, 1.72, .03, 1, { basic: true, noShadow: true });
  r.flames = [orb]; r.tick = K.flamesTick; r.staff = st;
  if (PXART) PG.seal(r);
  r.markH = 1.9; // just over the cap's tip (2.55 x .6 would sit in it)
  return K.done(r);
}

// ------------------------------------------------------------------------------------------- Autolycus, the fat rogue
export function makeFatRogue() {
  const SK = '#d8a27a', HAIR = '#141218', CL = '#5b3a5e', CL2 = '#3a2440', LEA = '#4a3020', GOLD = '#d9a83a', STEEL = '#c8ccd4';
  const r = K.godBody({ skin: SK, top: CL, bottom: CL, eyes: '#2a1a12', brow: HAIR, browTilt: .3, lips: '#8a4a42', scale: 1.02 });
  const chest = chestOf(r); chest.scale.x *= 1.32; chest.scale.z *= 1.15;
  r.torso.children[0].scale.x *= 1.35; r.torso.children[0].scale.z *= 1.2;
  for (const A of [r.armL, r.armR]) A.position.x *= 1.22;
  thick([r.armL, r.armR], 1.3); thick([r.elbowL, r.elbowR], 1.2); thick([r.legL, r.legR], 1.35); thick([r.kneeL, r.kneeR], 1.15);
  for (const L of [r.legL, r.legR]) L.position.x *= 1.2;
  r.skull.scale.x *= 1.1; ball(r.head, .16, SK, 0, .06, .04, 1).scale.set(1.15, .6, 1); // a round face, a soft double chin
  curls(r, HAIR, { n: 9, s: .062 }); beard(r, HAIR, .05, .95, { mouth: '#7a3a34' });
  // the belly, round under the chiton, and the chiton itself
  const belly = ball(r.torso, .3, CL, 0, .16, .1, 1, kx('ball', CL)); belly.scale.set(1.18, 1, .95);
  chiton(r, CL, { y1: -.46, trim: GOLD, top: .29, folds: CL2 }); neckTrim(r, GOLD);
  const bl = turn(tcyl(r.torso, .335, .335, .07, LEA, 0, .02, .05, 10, kx('belt', LEA))); bl.scale.z = .88; // the belt, round the belly's foot
  box(r.torso, .09, .08, .03, GOLD, 0, .02, .345, kx('plate', GOLD, { noShadow: true }));
  pouch(r, '#6a4428', 1); const pu = ball(r.torso, .05, '#8a5a2a', .26, -.04, .2, 0, kx('pouch', '#8a5a2a')); pu.scale.set(.9, 1.1, .7);
  // the sword, sheathed at his left hip: a hanger strap from the belt, the scabbard slanting back, the hilt forward
  const sw = pivot(r.torso, -.35, -.02, .08); sw.rotation.set(-.42, 0, .1);
  box(sw, .075, .5, .035, LEA, 0, -.26, 0, kx('belt', LEA)); // the scabbard
  box(sw, .085, .05, .045, GOLD, 0, -.02, 0, kx('plate', GOLD, { noShadow: true })); box(sw, .085, .045, .045, GOLD, 0, -.5, 0, kx('plate', GOLD, { noShadow: true })); // its throat and chape
  box(sw, .15, .03, .05, '#80858f', 0, .025, 0, kx('plate', '#80858f', { noShadow: true })); // the cross-guard
  box(sw, .04, .16, .04, '#3a2a20', 0, .12, 0, kx('belt', '#3a2a20')); ball(sw, .035, GOLD, 0, .22, 0, 0, kx('gem', GOLD, { noShadow: true })); // the grip, the pommel
  strap(r.torso, [-.3, .03, .2], [-.34, -.03, .12], .03, .02, LEA, { noShadow: true });
  sandals(r, '#4a2e1a', '#5a3a22');
  bracer(r, LEA, 'LR', .12);
  // a dagger, too (a thief keeps two blades)
  const dg = pivot(r.torso, .3, .0, -.1); dg.rotation.z = -.3; box(dg, .04, .22, .02, STEEL, 0, -.08, 0, { noShadow: true }); box(dg, .08, .02, .03, GOLD, 0, .03, 0, { noShadow: true });
  if (PXART) PG.seal(r);
  return K.done(r);
}
