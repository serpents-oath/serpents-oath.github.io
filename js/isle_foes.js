// The Island of No Return (chapter 4, isle.js): what lives in its storm, and the boss in its cave.
// Drowned sailors of the ships the storm broke; squalls (scraps of the north wind Boreas lost here, gone feral);
// the shades of the cyclopes who forged Poseidon's trident and still guard his drowned temple; and Echo, the nymph
// Hera cursed to repeat only what others say, given a voice of her own by the Nameless King: she repeats thoughts.
// Every monster rig faces +z with its root at the feet. Ids carry an "isle" prefix so they never meet the Underworld's.
import * as THREE from './three.module.min.js';
import { Enemy, ETYPES, angTo } from './entities.js';
import { humanoid, box, tcyl, ball, cone, pivot, finish, mat } from './models.js';
import { bake, torus, strap, robe, beard } from './cast.js';
import { Boss, BOSSES } from './boss.js';
import { SHOTS, TELE_K } from './projectiles.js'; // TELE_K: round 23, telegraphs 20% more see-through
import { audio, BATTLE_OF } from './audio.js';
import { NAMES, t } from './i18n.js';
import { L } from './text.js';
import { PXART, pxDress, eyeGlow } from './pxfoes.js';
import { VFOES, tailRope, tickRopes } from './foestyle.js'; // round 33: the new V look (physical hair and tails)
import { dotTicks } from './dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second
import { paceAttack } from './campdiff.js'; // Roy 03.12: the campaign's difficulty (g.camp; null online: nothing below changes)

const TAU = Math.PI * 2, tmp = new THREE.Vector3();
const sfx = (n, alt, o) => { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const angDiff = (a, b) => { let d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
const ghost = (color, o = {}) => mat(color, { opacity: o.op ?? .8, emissive: o.em || '#123a36' });
const fxm = (m) => { m.userData.fx = true; m.userData.outline = true; m.castShadow = false; return m; }; // no outline, never flashed

Object.assign(NAMES, {
  helmsman: { n: { he: 'ניקיאס הקברניט', en: 'Nikias the Helmsman' }, c: '#9fd8e8' },
  echo: { n: { he: 'אכו', en: 'Echo' }, c: '#7ff7e8' },
  rainVoice: { n: { he: 'הקול של Roye', en: "Roye's voice" }, c: '#8fb4ff' },
});

// ================================================================== models
// a sailor the sea kept: grey-green skin, hollow eyes with a cold glint, weed and barnacles, a rotten boat hook
export function makeDrowned() {
  const r = humanoid({ skin: '#7d958a', top: '#55665f', bottom: '#3a4743', boots: '#232b29', sleeve: '#55665f', faceless: true }); // a shade lighter than the wet rock, so they read in the storm
  for (const sx of [-1, 1]) { box(r.head, .07, .05, .02, '#0b1311', sx * .072, .2, .19, { noShadow: true }); box(r.head, .028, .022, .012, '#bfffe4', sx * .072, .2, .2, { basic: true, noShadow: true }); }
  box(r.head, .09, .06, .02, '#0b1311', 0, .075, .185, { noShadow: true }); // the jaw hangs open
  const cap = ball(r.head, .215, '#6a5440', 0, .3, -.03, 1); cap.scale.set(1.03, .55, 1.05);
  box(r.head, .05, .2, .03, '#4a3a2e', .14, .2, -.12).rotation.z = .3; // a torn flap of the cap
  const WEED = ['#3f6a3a', '#2f5a34', '#55703e'];
  for (const [par, x, y, z, len, rz] of [[r.torso, -.24, .62, .06, .52, .12], [r.torso, .2, .6, -.1, .64, -.1], [r.torso, .02, .05, .16, .36, .05], [r.elbowL, .02, -.12, .05, .36, .2], [r.elbowR, -.02, -.1, -.05, .3, -.15], [r.head, .13, .32, -.06, .42, .1]]) {
    const s = box(par, .055, len, .02, WEED[Math.round(len * 10) % 3], x, y - len / 2, z, { noShadow: true }); s.rotation.z = rz;
  }
  for (const [x, y, z, s] of [[-.22, .58, .02, .045], [-.18, .64, .06, .03], [-.25, .52, -.04, .035], [.16, .1, .14, .04], [.2, .04, .1, .03]]) ball(r.torso, s, '#c8c0a8', x, y, z, 0, { noShadow: true });
  strap(r.torso, [.24, .58, .12], [-.2, .08, .17], .07, .03, '#6a3a30'); // a sash gone dark with the sea
  // the boat hook: a long shaft, an iron hook bent back from its tip
  const hook = pivot(r.handR, 0, 0, 0);
  tcyl(hook, .028, .034, 1.75, '#5a4632', 0, .3, 0, 5);
  box(hook, .045, .26, .045, '#5e6660', 0, 1.24, 0); const hb = box(hook, .045, .2, .045, '#5e6660', .06, 1.3, 0); hb.rotation.z = -.9;
  box(hook, .045, .12, .045, '#5e6660', .11, 1.24, 0).rotation.z = .4;
  r.sword = hook; r.drip = 0;
  if (PXART) { // pixel art: drowned grey-green flesh, rags the sea rotted, weed, barnacles, a cold glint in each eye
    for (const sx of [-1, 1]) eyeGlow(r.head, '#bfffe4', .13, sx * .072, .2, .21, .45);
    pxDress(r, { '#7d958a': ['skin', { vein: '#3a5a50' }], '#55665f': ['rag', { rot: '#3a6a4a' }], '#3a4743': ['rag', { rot: '#2a4a3a' }], '#232b29': 'leather', '#6a5440': 'leather', '#4a3a2e': 'leather',
      '#3f6a3a': 'weed', '#2f5a34': 'weed', '#55703e': 'weed', '#c8c0a8': 'stone', '#6a3a30': ['rag', { rot: '#2a3a30' }], '#5a4632': 'wood', '#5e6660': ['metal', { rust: '#8a4a2a' }], '#bfffe4': 'eye' });
  }
  return finish(bake(r));
}

// a squall: a knot of storm cloud with a pale howling mask, two arms of wind, a trailing tail and lightning inside
export function makeSquall() {
  const root = new THREE.Group(), body = pivot(root, 0, .95, 0), cl = pivot(body, 0, 0, 0);
  const CC = ['#66727f', '#7c8898', '#565f6c', '#8e99a8'], puffs = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, rr = .3 + (i % 3) * .09; puffs.push(ball(cl, .25 + (i % 2) * .09, CC[i % 4], Math.cos(a) * rr, (i % 3 - 1) * .13, Math.sin(a) * rr * .85, 1)); }
  ball(cl, .4, '#6e7a88', 0, .06, 0, 1);
  const face = pivot(body, 0, .1, .38), m = ball(face, .2, '#d6dde6', 0, 0, 0, 1); m.scale.set(1, 1.22, .5);
  for (const sx of [-1, 1]) box(face, .08, .045, .03, '#0a0e14', sx * .075, .06, .09, { noShadow: true }).rotation.z = sx * -.35;
  const mouth = ball(face, .06, '#0a0e14', 0, -.085, .09, 0, { noShadow: true }); mouth.scale.set(1, 1.5, .5);
  const arms = [];
  for (const sx of [-1, 1]) {
    const a = pivot(body, sx * .44, .06, .05), c1 = cone(a, .13, .62, '#8794a4', 0, -.3, 0, 5); c1.rotation.x = Math.PI;
    cone(a, .07, .3, '#a8b4c2', sx * .05, -.62, .04, 4).rotation.x = Math.PI; arms.push(a);
  }
  const tail = []; let p = pivot(body, 0, -.22, -.26);
  for (let i = 0; i < 4; i++) { ball(p, .21 - i * .04, CC[i % 4], 0, 0, 0, 0); tail.push(p); p = pivot(p, 0, -.05, -.22); }
  const bolts = [];
  for (let i = 0; i < 3; i++) {
    const b = pivot(cl, (i - 1) * .22, 0, (i % 2 ? .12 : -.1)); b.userData.fx = true;
    for (let k = 0; k < 3; k++) fxm(box(b, .035, .24, .035, '#eef6ff', (k % 2 ? .05 : -.05), .2 - k * .2, 0, { basic: true, noShadow: true })).rotation.z = k % 2 ? .6 : -.6;
    b.visible = false; bolts.push(b);
  }
  const r = { root, body, cl, face, mouth, arms, tail, bolts, puffs, t: Math.random() * 6 };
  if (PXART) { // pixel art: billowing storm cloud, a cracked pale mask, wind-streaked arms, eyes lit by the lightning inside
    for (const sx of [-1, 1]) eyeGlow(face, '#cfe8ff', .15, sx * .075, .06, .12, .55);
    pxDress(r, { '#66727f': 'cloud', '#7c8898': 'cloud', '#565f6c': 'cloud', '#8e99a8': 'cloud', '#6e7a88': 'cloud', '#d6dde6': 'stone', '#8794a4': 'ghost', '#a8b4c2': 'ghost' });
  }
  return finish(bake(r));
}
export function animateSquall(r, dt, st) {
  r.t += dt;
  const wind = st.windup >= 0 ? 1 : 0, atk = st.attackT >= 0 ? st.attackT : -1, sw = atk >= 0 ? Math.sin(atk * Math.PI) : 0;
  r.cl.rotation.y += dt * (1.2 + wind * 5);
  r.body.position.y = .95 + Math.sin(r.t * 2.3) * .08;
  r.puffs.forEach((b, i) => b.scale.setScalar(1 + Math.sin(r.t * 3 + i * 1.3) * .09 + wind * .08));
  r.arms.forEach((a, i) => { const sx = i ? 1 : -1; a.rotation.z = sx * (.45 + Math.sin(r.t * 2 + i) * .15 + wind * .8); a.rotation.x = wind ? -1.3 : -.2 - sw * 1.6; });
  r.tail.forEach((s, i) => { s.rotation.y = Math.sin(r.t * 3 - i) * .35; s.rotation.x = Math.sin(r.t * 2.4 - i * .7) * .18 + (st.moving ? .2 : 0); });
  r.face.rotation.x = st.flinch ? -st.flinch * 1.5 : wind * -.25 + sw * .3;
  r.mouth.scale.y = 1.5 + wind * 1.3 + sw * 1.6;
  const fl = wind ? .45 : .05; for (const b of r.bolts) b.visible = Math.random() < fl;
  r.body.rotation.z = st.stagger ? Math.sin(st.stagger * 30) * .2 : 0;
}

// the shade of a cyclops smith: four metres of spectral verdigris, one burning eye, a leather apron, a ship's anchor for a hammer
export function makeCyclopsShade() {
  const SK = '#86beae', BR = '#3f7a66', o = { em: '#143c34' };
  const r = humanoid({ skin: SK, top: SK, bottom: '#355a50', boots: '#26453d', sleeve: SK, faceless: true, scale: 2.05 });
  r.root.traverse((m) => { if (m.isMesh) m.material = mat('#' + m.material.color.getHexString(), { emissive: o.em }); });
  const brow = box(r.head, .3, .07, .09, '#6aa494', 0, .27, .16); brow.rotation.x = .2;
  const eye = ball(r.head, .085, '#efffff', 0, .2, .17, 1, { basic: true, noShadow: true }); eye.scale.z = .5;
  box(r.head, .03, .07, .02, '#0e3a30', 0, .2, .215, { basic: true, noShadow: true }); // the slit of the pupil
  beard(r, '#4f7f72', .3, 1.25);
  const helm = ball(r.head, .225, BR, 0, .3, -.02, 1); helm.scale.set(1.04, .62, 1.05);
  box(r.head, .05, .14, .42, '#2f5e4e', 0, .44, -.04); // a low crest
  for (const sx of [-1, 1]) { const pa = ball(r.torso, .16, BR, sx * .3, .6, 0, 1); pa.scale.set(1.2, .7, 1.15); pa.userData.px = ['lames', { n: 4 }]; } // (px: lames, in the pixel-art dress)
  // the smith's apron. Round 23 (Roy: "clipping for the clothes ... so the legs don't pass through"): it hangs from a hinge
  // at its top edge and is one of the rig's skirt flaps, which animateRig (models.js fitFlaps) swings out just far enough
  // to clear his thighs and knees in every stride; it was a board fixed to his chest that his leading thigh walked through
  const apv = pivot(r.torso, 0, .21, .2); apv.rotation.order = 'YXZ'; apv.rotation.x = -.06;
  box(apv, .4, .62, .04, '#5a3e2c', 0, -.31, 0);
  (r.flaps ||= []).push({ pv: apv, a: 0, len: .62, tilt: .06, hw: .2, th: .06 });
  box(r.torso, .46, .06, .3, '#3a2a20', 0, .16, 0);
  for (const E of [r.elbowL, r.elbowR]) tcyl(E, .075, .07, .16, BR, 0, -.18, 0, 6);
  // the anchor: shaft, stock, ring, the two arms ending in flukes
  const an = pivot(r.handR, 0, 0, 0), M = '#4a8a76', M2 = '#2f5e4e';
  tcyl(an, .05, .055, 1.25, M, 0, .32, 0, 6); box(an, .5, .07, .07, M2, 0, .82, 0); torus(an, .12, .03, M, 0, 1.02, 0);
  for (const sx of [-1, 1]) { const arm = box(an, .07, .42, .08, M, sx * .17, -.36, 0); arm.rotation.z = sx * -1.05; cone(an, .09, .2, M2, sx * .36, -.2, 0, 4).rotation.z = sx * -.5; }
  r.sword = an; r.eye = eye; r.t = Math.random() * 6;
  r.tick = (r, dt) => { r.t += dt; r.eye.scale.setScalar(1 + Math.sin(r.t * 5) * .08); };
  if (PXART) { // pixel art: spectral hide, verdigris bronze, a scorched smith's apron, the anchor pitted green, the eye burning
    eyeGlow(r.head, '#c8fff4', .26, 0, .2, .22, .38);
    pxDress(r, { [SK]: ['skin', { vein: '#2f6a5a' }], '#6aa494': 'skin', '#355a50': 'cloth', '#26453d': 'leather', '#4f7f72': 'hair', [BR]: ['metal', { rust: '#2a5a4a' }], '#2f5e4e': ['metal', { rust: '#1f4a3c' }],
      '#5a3e2c': ['hide', { scorch: 1 }], '#3a2a20': 'leather', [M]: ['metal', { rust: '#2a4a40' }], '#efffff': 'eye' }, { max: 192 });
  }
  return finish(bake(r));
}

// an echoling: a hooded wisp that is mostly mouth
export function makeEcholing() {
  const root = new THREE.Group(), body = pivot(root, 0, .85, 0), C = '#9fd2ca', o = { op: .82, em: '#0f3a36' };
  const hd = cone(body, .3, .78, C, 0, .08, 0, 7, { opacity: o.op, emissive: o.em }); hd.castShadow = false;
  const face = ball(body, .19, '#081214', 0, .02, .1, 1); face.scale.set(1, 1.15, .7);
  for (const sx of [-1, 1]) box(body, .045, .03, .02, '#c8fff4', sx * .07, .1, .24, { basic: true, noShadow: true });
  const mouth = torus(body, .065, .022, '#c8fff4', 0, -.04, .245, { basic: true, noShadow: true });
  const tail = []; let p = pivot(body, 0, -.3, 0);
  for (let i = 0; i < 4; i++) { const m = tcyl(p, .2 - i * .045, .14 - i * .035, .24, i % 2 ? '#7fbab2' : C, 0, -.1, 0, 7, { opacity: o.op, emissive: o.em }); m.castShadow = false; tail.push(p); p = pivot(p, 0, -.2, 0); }
  const arms = [];
  for (const sx of [-1, 1]) { const a = pivot(body, sx * .24, -.02, .04), c = cone(a, .06, .42, C, 0, -.2, 0, 4, { opacity: o.op, emissive: o.em }); c.rotation.x = Math.PI; c.castShadow = false; arms.push(a); }
  const r = { root, body, mouth, tail, arms, t: Math.random() * 6 };
  if (PXART) { for (const sx of [-1, 1]) eyeGlow(body, '#c8fff4', .12, sx * .07, .1, .26, .5); pxDress(r, { [C]: 'ghost', '#7fbab2': 'ghost', '#c8fff4': 'eye' }); } // pixel art: wisps and glowing eyes
  return finish(bake(r));
}
export function animateEcholing(r, dt, st) {
  r.t += dt;
  const wind = st.windup >= 0 ? 1 : 0, atk = st.attackT >= 0 ? st.attackT : -1, sw = atk >= 0 ? Math.sin(atk * Math.PI) : 0;
  r.body.position.y = .85 + Math.sin(r.t * 3.1) * .1;
  r.body.rotation.x = wind * -.45 + sw * .7 - (st.flinch || 0) * 1.4 + (st.moving ? .2 : 0);
  r.mouth.scale.setScalar(1 + wind * .8 + sw * 1.2 + Math.sin(r.t * 9) * .08);
  r.tail.forEach((s, i) => { s.rotation.x = .2 + Math.sin(r.t * 3 - i * .9) * .2 + (st.moving ? .3 : 0); s.rotation.z = Math.sin(r.t * 2.2 - i) * .15; });
  r.arms.forEach((a, i) => { const sx = i ? 1 : -1; a.rotation.z = sx * (.3 + wind * .7); a.rotation.x = -.3 - sw * 1.4 + Math.sin(r.t * 2 + i) * .1; });
}

// Nikias, the helmsman who stole the north wind: a sailor's ghost, cap and beard, a coil of rope, and the goatskin
// bag with the glowing knot (the Key of the Wind) clutched to his chest. No legs: a tail of mist like the lost souls.
export function makeHelmsman() {
  const C = '#a8dceb', C2 = '#82c0d2', o = { opacity: .78, emissive: '#1a4a58' };
  const r = humanoid({ skin: C, top: C2, bottom: C2, faceless: true });
  r.root.traverse((m) => { if (m.isMesh) { m.material = mat('#' + m.material.color.getHexString(), o); m.castShadow = false; } });
  r.legL.visible = r.legR.visible = false;
  for (const sx of [-1, 1]) { const e = ball(r.head, .04, '#0e2e3a', sx * .072, .2, .185, 0, { noShadow: true }); e.scale.set(1, 1.2, .5); }
  const g1 = (m) => { m.castShadow = false; return m; };
  g1(ball(r.head, .215, '#6aa8bc', 0, .31, -.02, 1, o)).scale.set(1.04, .55, 1.04); // the cap
  g1(ball(r.head, .15, '#c8eef8', 0, .09, .1, 1, o)).scale.set(1.05, .8, .8); // beard
  g1(tcyl(r.head, .13, .05, .24, '#c8eef8', 0, -.02, .12, 7, o)).scale.z = .7;
  const coil = g1(torus(r.torso, .2, .045, '#d8c8a0', -.08, .38, .02, o)); coil.rotation.set(.3, .2, .9);
  // the bag: a fat goatskin with the knot at its neck, glowing
  const bag = pivot(r.torso, .02, .3, .27);
  g1(ball(bag, .2, '#b89a70', 0, 0, 0, 1, o)).scale.set(1, 1.15, .85); g1(tcyl(bag, .05, .08, .12, '#b89a70', 0, .22, 0, 6, o));
  const knot = ball(bag, .07, '#eafcff', 0, .3, .02, 1, { basic: true, noShadow: true }); knot.userData.fx = true;
  const tail = []; let p = pivot(r.torso, 0, .02, 0);
  for (let i = 0; i < 5; i++) { g1(tcyl(p, .26 - i * .035, Math.max(.03, .22 - i * .045), .26, i % 2 ? C2 : C, 0, -.13, 0, 9, o)).scale.z = .85; tail.push(p); p = pivot(p, 0, -.24, 0); }
  r.tail = tail; r.knot = knot; r.bag = bag; r.t = Math.random() * 6;
  r.tick = (r, dt, st) => {
    r.t += dt; r.body.position.y = .3 + Math.sin(r.t * 1.9) * .1;
    r.tail.forEach((s, i) => { s.rotation.x = (i ? .25 : .5) + Math.sin(r.t * 2.4 - i * .8) * .12; s.rotation.z = Math.sin(r.t * 1.7 - i) * .12; });
    r.knot.scale.setScalar(r.knot.visible ? 1 + Math.sin(r.t * 4) * .15 : 1);
    if (!st.talk) { r.armL.rotation.x = -.95; r.armR.rotation.x = -.85; r.armL.rotation.z = .35; r.armR.rotation.z = -.35; r.elbowL.rotation.x = r.elbowR.rotation.x = -.9; } // hugging the bag to him
  };
  if (PXART) pxDress(r, { [C]: 'ghost', [C2]: 'cloth', '#6aa8bc': 'leather', '#c8eef8': 'hair', '#d8c8a0': 'rope', '#b89a70': 'leather' }); // pixel art: a ghost's sailor clothes, rope and goatskin
  return finish(bake(r));
}

// Echo: the nymph Hera cursed, now a spirit (v31, Roy: "much better, more detail, invest in her hair and antennae, make her
// really look like a spirit"). Pale and lit from inside, see-through at her edges: a face of pale stone still cracked
// across, eyes burning teal with light running down her cheeks like tears, a mouth open on nothing. Her hair is a mass of
// long tapering locks that drift up and round her as if under water, thinning into light at the ends; two longer ones rise
// from her crown like a moth's antennae, each tipped with a glowing bead. Her robe is layered veils over a sheer underdress,
// wide sleeves trailing ribbons of mist, a hem that frays into a long ghost-tail; the Nameless King's mark (an empty crown)
// burns on her breast, motes of light circle her, and rings of sound swell out from her
export function makeEcho() {
  const S = '#d4e2de', S2 = '#a8d2ca', S3 = '#86b9b1', V1 = '#bfe9e2', V2 = '#93d6cc', HA = '#e4f3ef', HB = '#c3e7e0', HC = '#9fdcd3', GL = '#7ff7e8', GL2 = '#d8fffa';
  const r = humanoid({ skin: S, top: S2, bottom: S2, boots: S2, sleeve: S, faceless: true, scale: 1.45 });
  r.legL.visible = r.legR.visible = false;
  const NS = { noShadow: true }, LIT = { basic: true, noShadow: true };
  const sp = (op, em = '#14423d') => ({ opacity: op, emissive: em, noShadow: true }); // spirit stuff: lit from inside, see-through
  // her own body, a little see-through and glowing from within (the face stays nearly whole, so it reads)
  r.root.traverse((m) => { if (m.isMesh && m.material?.color && !m.material.transparent) { const h = '#' + m.material.color.getHexString(); m.material = mat(h, { opacity: m.parent === r.head ? .96 : .84, emissive: '#123d38' }); m.castShadow = false; } });
  // the face: burning eyes under heavy lids, light running down from them, the open mouth, the crack
  for (const sx of [-1, 1]) {
    box(r.head, .072, .032, .02, '#5ff0d8', sx * .072, .21, .192, LIT);
    box(r.head, .03, .012, .02, GL2, sx * .082, .218, .2, LIT); // a hot glint
    box(r.head, .085, .02, .022, '#3d4b49', sx * .074, .243, .19, NS).rotation.z = -sx * .25; // the brow, drawn down in grief
    for (let k = 0; k < 3; k++) box(r.head, .014, .045, .012, k ? '#5ff0d8' : GL, sx * (.07 + k * .004), .17 - k * .045, .19 - k * .004, { basic: true, noShadow: true, opacity: .85 - k * .22 }); // tears of light
  }
  const mouth = ball(r.head, .05, '#061012', 0, .085, .176, 0, NS); mouth.scale.set(.9, 1.3, .5);
  strap(r.head, [.035, .37, .168], [-.05, .04, .186], .014, .01, '#3e4a48', NS); // the crack
  strap(r.head, [-.05, .04, .186], [-.09, -.02, .16], .01, .008, '#3e4a48', NS);
  // a circlet of drowned silver on her brow, a teal stone over the crack
  const ci = torus(r.head, .2, .014, '#c9e8e2', 0, .3, -.01, NS); ci.rotation.x = Math.PI / 2 + .18;
  ball(r.head, .03, GL, 0, .315, .19, 0, LIT);
  // the dress: a sheer underdress to the floor, layered veils over it, a high gathered neck, a girdle of light
  robe(r, S2, { top: .22, bot: .42, y0: .06, y1: -.92, folds: S3, n: 11 });
  const veil = (y, rt, rb, h, c, op, n = 12) => { const m = tcyl(r.torso, rt, rb, h, c, 0, y, 0, n, sp(op)); m.scale.z = .86; return m; };
  veil(-.32, .26, .5, .72, V1, .42); // a veil over the skirt
  for (let i = 0; i < 14; i++) { const a = (i + .5) / 14 * TAU, q = pivot(r.torso, Math.sin(a) * .47, -.66, Math.cos(a) * .4); q.rotation.set(0, a, 0); const st = box(q, .1, .36 + (i % 3) * .12, .014, i % 2 ? V2 : V1, 0, -.18 - (i % 3) * .06, 0, sp(.5)); st.rotation.x = .12; } // its hem torn into long tatters
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, c = cone(r.torso, .07, .3, i % 2 ? S3 : S2, Math.sin(a) * .38, -1.02, Math.cos(a) * .32, 4, sp(.8)); c.rotation.x = Math.PI; } // the underdress's frayed hem
  tcyl(r.torso, .2, .17, .1, V1, 0, .6, -.01, 10, sp(.75)).scale.z = .85; // the gathered neck
  const gird = torus(r.torso, .23, .02, GL, 0, .02, 0, LIT); gird.rotation.x = Math.PI / 2; gird.scale.y = .86; // a girdle of light
  // wide sleeves that trail ribbons of mist, long fingers
  const ribbons = [];
  for (const [E, sx] of [[r.elbowL, -1], [r.elbowR, 1]]) {
    tcyl(E, .07, .14, .24, S2, 0, -.15, 0, 8, sp(.78));
    for (let k = 0; k < 3; k++) cone(E, .02, .2, S, (k - 1) * .035, -.44, .02, 4, sp(.9)).rotation.x = Math.PI + .2;
    let p = pivot(E, sx * .05, -.25, -.06); const seg = [];
    for (let i = 0; i < 4; i++) { if (i) p = pivot(p, 0, -.2, 0); tcyl(p, .07 - i * .012, .055 - i * .011, .21, i % 2 ? V2 : V1, 0, -.1, 0, 5, sp(.6 - i * .1)).scale.z = .35; seg.push(p); }
    ribbons.push(seg);
  }
  // the ghost-tail she trails in place of feet, fading as it goes
  const tail = []; let p = pivot(r.torso, 0, -.95, 0);
  for (let i = 0; i < 6; i++) { const m = tcyl(p, .42 - i * .065, .34 - i * .06, .28, i % 2 ? '#9fd8d0' : '#b8e4de', 0, -.13, 0, 10, { opacity: .55 - i * .07, emissive: '#1a4a46' }); m.castShadow = false; tail.push(p); p = pivot(p, 0, -.24, 0); }
  // the hair: locks rooted round the back and crown of her head, each a chain of tapering links that thins into light
  const hair = [], LOCK = 4;
  const lock = (par, x, y, z, rad, len, cols, op0, tip) => {
    const hp = pivot(par, x, y, z), segs = [hp]; let q = hp;
    for (let j = 0; j < LOCK; j++) {
      if (j) { q = pivot(q, 0, len, 0); segs.push(q); }
      const k = j / LOCK, m = tcyl(q, rad * (1 - (k + .25) * .8), rad * (1 - k * .8), len * 1.04, cols[j % cols.length], 0, len / 2, 0, 5, sp(op0 - k * .4));
      m.scale.z = .5; // a flat ribbon of a lock, not a rod
    }
    if (tip) ball(q, rad * .9, GL, 0, len, 0, 0, LIT);
    return segs;
  };
  const cap = ball(r.head, .215, HB, 0, .27, -.035, 1, sp(.97)); cap.scale.set(1.06, .82, 1.08); // the hair close over her skull
  for (let i = 0; i < 19; i++) {
    const a = Math.PI + (i / 18 - .5) * 3.6, ring = i % 2 ? .17 : .19;
    hair.push({ segs: lock(r.head, Math.sin(a) * ring, .27 + (i % 3) * .035, Math.cos(a) * ring * .9 - .035, .085 - (i % 3) * .01, .21 + (i % 4) * .03, i % 3 === 0 ? [HA, HB, HC] : [HB, HA, HC], .95, i % 5 === 2), a });
  }
  // two locks fall forward past her cheeks, framing the face
  for (const sx of [-1, 1]) hair.push({ segs: lock(r.head, sx * .175, .25, .07, .06, .17, [HA, HB, HC], .95, false), a: 0, side: sx });
  // the antennae: two long locks up from her crown, curving out and back, a glowing bead at each tip
  const ant = [];
  for (const sx of [-1, 1]) {
    const segs = lock(r.head, sx * .06, .37, .02, .04, .2, [HA, HA, HB, HC], 1, false);
    const bead = ball(segs[LOCK - 1], .055, GL2, 0, .22, 0, 0, LIT); eyeGlow(bead, GL, .4, 0, 0, 0, .7);
    ant.push({ segs, sx, bead });
  }
  // the empty crown, burned into her breast
  const mk = pivot(r.torso, 0, .4, .19);
  box(mk, .2, .03, .02, '#c49aff', 0, -.05, 0, LIT);
  for (const x of [-.09, 0, .09]) box(mk, .03, x ? .09 : .12, .02, '#c49aff', x, x ? .0 : .015, 0, LIT);
  // rings of sound, a soft aura round her, motes of light circling
  const rings = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.Mesh(new THREE.TorusGeometry(1, .03, 4, 36), new THREE.MeshBasicMaterial({ color: '#7ff7e8', transparent: true, opacity: .35, depthWrite: false }));
    g.rotation.x = Math.PI / 2; g.position.y = 1.15; fxm(g); r.body.add(g); rings.push(g);
  }
  const motes = [];
  for (let k = 0; k < 7; k++) { const m = fxm(new THREE.Mesh(new THREE.BoxGeometry(.05, .05, .05), new THREE.MeshBasicMaterial({ color: k % 2 ? GL : GL2, transparent: true, opacity: .85, depthWrite: false }))); r.body.add(m); motes.push({ m, a: k / 7 * TAU, h: .4 + (k % 4) * .45, rr: .7 + (k % 3) * .18, sp: .5 + (k % 3) * .2 }); }
  Object.assign(r, { mouth2: mouth, tail, hair, ant, ribbons, rings, motes, mark: mk, t: 0 });
  if (VFOES) { // her locks, antennae, sleeve ribbons and ghost-tail carry their own weight: they lag and swing after her moves
    for (const h of hair) tailRope(r, h.segs, { axis: [0, 1, 0], len: .22, k: 45, damp: 3.5, g: -.05, max: .8 });
    for (const A of ant) tailRope(r, A.segs, { axis: [0, 1, 0], len: .2, k: 70, damp: 4, g: -.02, max: .5 });
    for (const R0 of ribbons) tailRope(r, R0, { axis: [0, -1, 0], len: .2, k: 40, damp: 3, g: .05, max: .9 });
    tailRope(r, tail, { axis: [0, -1, 0], len: .24, k: 70, damp: 5, g: .15, max: .6 });
  }
  if (PXART) { // pixel art: pale stone face, sheer drapery, hair in fine strands, veils of ghost-stuff, burning eyes
    for (const sx of [-1, 1]) eyeGlow(r.head, '#5ff0d8', .22, sx * .072, .21, .21, .65);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .4; box(r.torso, .09 + (i % 2) * .04, .15 + (i % 3) * .04, .05, S, Math.sin(a) * .62, -.4 + (i % 3) * .14, Math.cos(a) * .52, sp(.8)).rotation.set(i * .7, i * 1.3, .4 + i * .5); } // slabs of her broken statue, hovering round her
    pxDress(r, { [S]: ['stone', { glow: '#5ff0d8' }], [S2]: ['drape', { glow: '#5ff0d8' }], [S3]: ['drape', { glow: '#5ff0d8' }], '#3e4a48': 'stone', '#3d4b49': 'stone', [HA]: 'hair', [HB]: 'hair', [HC]: 'hair',
      [V1]: 'ghost', [V2]: 'ghost', '#9fd8d0': 'ghost', '#b8e4de': 'ghost', '#c9e8e2': 'metal', '#5ff0d8': 'eye' }, { max: 192 });
  }
  return finish(bake(r));
}
// st: {act, ph (wind/strike/recover/idle), p, moving, flinch, stun, dying}
export function animateEcho(r, dt, st) {
  r.t += dt;
  const k = 1 - Math.pow(.0015, dt), lr = (o, q, v) => { o[q] += (v - o[q]) * k };
  const act = st.act, ph = st.ph, P = st.p || 0, wind = ph === 'wind', hit = ph === 'strike' || (ph === 'recover' && P < .45), dy = st.dying ?? -1;
  let by = .5 + Math.sin(r.t * 1.4) * .1, lean = st.moving ? .2 : 0, tilt = 0, hx = 0, mo = 1;
  let aLx = -.2 + Math.sin(r.t * 1.1) * .1, aRx = -.2 + Math.sin(r.t * 1.1 + 1) * .1, aLz = -.4, aRz = .4, eL = -.35, eR = -.35;
  if (act === 'wail') { if (wind) { aLz = -1.25; aRz = 1.25; aLx = aRx = .45; hx = -.55 * P; lean = -.25 * P; mo = 1 + P * 1.5; } else if (hit) { aLx = aRx = -1.45; aLz = -.35; aRz = .35; hx = .3; lean = .35; mo = 3.2; } }
  else if (act === 'echo') { if (ph !== 'idle') { aRx = -1.65; aRz = .15; eR = 0; hx = .12; mo = 1.7 + Math.sin(r.t * 14) * .4; } }
  else if (act === 'resonance') { if (wind) { aLx = aRx = -2.85; aLz = -.25; aRz = .25; eL = eR = -.2; by += .55 * P; hx = -.35; mo = 1.6; } else if (hit) { aLx = aRx = -.9; aLz = -.6; aRz = .6; by -= .35; lean = .45; mo = 2.8; } }
  else if (act === 'stones') { if (ph !== 'idle') { aLx = aRx = -2.6; aLz = -.85; aRz = .85; hx = -.65; mo = 2.2; } }
  else if (act === 'call') { aLz = -1.6; aRz = 1.6; aLx = aRx = -.3; hx = -.6; mo = 3; by += .35; }
  else if (act === 'blink') { lean = .3; aLz = -.9; aRz = .9; }
  if (st.flinch) lean -= st.flinch * 1.3;
  if (st.stun > 0) tilt = Math.sin(r.t * 20) * .1;
  if (dy >= 0) { const d = Math.min(1, dy / .62), e = Math.max(0, dy - .62) / .38; by = .5 - d * .55 - e * 1.6; lean = .35 * d; aLx = aRx = -2.3 * d; aLz = -.45; aRz = .45; hx = -.7 * d; mo = 1.4 + d * .6; }
  r.body.position.y += (by - r.body.position.y) * k;
  lr(r.body.rotation, 'x', lean); lr(r.body.rotation, 'z', tilt);
  lr(r.armL.rotation, 'x', aLx); lr(r.armR.rotation, 'x', aRx); lr(r.armL.rotation, 'z', aLz); lr(r.armR.rotation, 'z', aRz);
  lr(r.elbowL.rotation, 'x', eL); lr(r.elbowR.rotation, 'x', eR);
  lr(r.head.rotation, 'x', hx);
  r.mouth2.scale.y += (1.3 * mo - r.mouth2.scale.y) * k;
  // hair drifts up and around her as if under water: each lock leans out from where it grows, and a slow wave runs up it
  r.hair.forEach(({ segs, a, side }, i) => {
    const [hp] = segs;
    if (side) { // the face-framing locks hang down past her cheeks, stirring
      hp.rotation.set(Math.PI - .25 + Math.sin(r.t * 1.4 + i) * .08, 0, -side * (.12 + Math.sin(r.t * 1.1 + i) * .05));
      for (let j = 1; j < segs.length; j++) { segs[j].rotation.x = -.06 + Math.sin(r.t * 1.8 - j * .8 + i) * .1; segs[j].rotation.z = side * Math.sin(r.t * 1.3 - j + i) * .08; }
      return;
    }
    hp.rotation.x = -Math.cos(a) * .95 + Math.sin(r.t * 1.3 + i) * .18 + (wind ? -.3 : 0);
    hp.rotation.z = Math.sin(a) * .9 + Math.sin(r.t * 1.1 + i * 1.7) * .15;
    // each link curls back up a little, so a lock flows out and rises like hair under water, not a spike
    for (let j = 1; j < segs.length; j++) { segs[j].rotation.x = Math.sin(r.t * 1.6 - j * .9 + i * .7) * .3 + Math.cos(a) * .2; segs[j].rotation.z = Math.sin(r.t * 1.25 - j * .8 + i) * .24 - Math.sin(a) * .2; }
  });
  // the antennae rise and curve back over her head, feeling the air; they lift and spread at a wind-up
  r.ant.forEach(({ segs, sx, bead }, i) => {
    segs[0].rotation.set(-.25 + Math.sin(r.t * 1.5 + i) * .08 - (wind ? .2 : 0), 0, -sx * (.32 + (wind ? .25 : 0)));
    for (let j = 1; j < segs.length; j++) { segs[j].rotation.x = .2 + Math.sin(r.t * 2.1 - j * .7 + i * 2) * .1; segs[j].rotation.z = -sx * (.12 + Math.sin(r.t * 1.7 - j + i) * .06); }
    bead.scale.setScalar(1 + Math.sin(r.t * 4 + i * 2) * .2);
  });
  r.ribbons.forEach((seg, i) => seg.forEach((q, j) => { q.rotation.x = .25 + Math.sin(r.t * 2.2 - j * .9 + i) * .25 + (st.moving ? .4 : 0); q.rotation.z = Math.sin(r.t * 1.6 - j + i * 2) * .2; }));
  r.motes.forEach((o) => { const a = o.a + r.t * o.sp; o.m.position.set(Math.sin(a) * o.rr, o.h + Math.sin(r.t * 1.3 + o.a * 3) * .15, Math.cos(a) * o.rr * .8); o.m.rotation.y = a; o.m.material.opacity = (.55 + Math.sin(r.t * 3 + o.a * 5) * .3) * (dy >= 0 ? Math.max(0, 1 - dy) : 1); });
  r.tail.forEach((s, i) => { s.rotation.x = .12 + Math.sin(r.t * 2 - i * .8) * .14 + (st.moving ? .3 : 0); s.rotation.z = Math.sin(r.t * 1.5 - i) * .12; });
  const fade = dy >= 0 ? Math.max(0, 1 - dy) : 1;
  r.rings.forEach((g, i) => { const f = (r.t * (wind ? 1.2 : .45) + i / 3) % 1; g.scale.setScalar(.6 + f * 2.6); g.material.opacity = (1 - f) * (wind ? .6 : .3) * fade; });
  r.mark.scale.setScalar(1 + Math.sin(r.t * 3) * .12);
  tickRopes(r, dt);
}

// ================================================================== the monsters
export const FOES = {
  isleDrowned: { hp: 52, dmg: 12, speed: 3, range: 2.3, windup: .6, lunge: 6, radius: .5, recover: .95, color: '#7d958a', height: 1.95, splash: ['#ffffff', '#9fd8e0', '#5a7a70'], make: makeDrowned, aggro: 16, combo: .25 },
  isleSquall: { hp: 30, dmg: 10, speed: 4.4, range: 1.9, windup: .5, lunge: 6, radius: .55, recover: 1, color: '#8a9ab0', height: 1.7, hy: 1, splash: ['#ffffff', '#cfe8ff', '#7a8aa0'], make: makeSquall, animate: animateSquall, flying: true, aggro: 18, ranged: { kind: 'storm', min: 4, max: 13, cd: 3.4, windup: .75, mul: .8, kite: true } },
  // v31 T7 (Roy 23.10: "the cyclopes before Echo are too strong": these two smith shades of the drowned temple, c4_temple, are the
  // only cyclopes on the way to Echo): hp 150 -> 90 (-40%), blow 24 -> 21.6 (-10%), every attack 15% longer to land (the club's
  // wind-up .95 -> 1.0925 and its swing atkK, the leap's crouch .55 -> .6325 and its flight .75 -> .8625), and coneLock: the
  // red wedge of the club is aimed once, when the wind-up starts, and no longer turns after her (entities.js windup)
  isleCyclops: { hp: 150 * .6, dmg: 24 * .9, speed: 2.8, range: 3.4, windup: .95 * 1.15, atkK: 1.15, coneLock: true, lunge: 4, radius: 1.2, recover: 1.4, color: '#5aa894', height: 4.2, hy: 2.4, splash: ['#ffffff', '#9fe8d8', '#4f8a78'], make: makeCyclopsShade, expMul: 3.5, heavy: true, noStagger: true, aggro: 18, leap: { min: 5, max: 11, cd: 6.5, h: 2.2, r: 2.8, wind: .55 * 1.15, dur: .75 * 1.15 } },
  isleEcholing: { hp: 22, dmg: 8, speed: 4.6, range: 1.7, windup: .45, lunge: 8, radius: .45, recover: .9, color: '#9fd2ca', height: 1.4, hy: .9, splash: ['#ffffff', '#7ff7e8', '#9fd2ca'], make: makeEcholing, animate: animateEcholing, flying: true, aggro: 30 },
};
// a ball of storm lobbed onto a red circle: it lands as a lightning strike
const STORM = { lob: true, flight: .9, aoe: 1.6, arc: 2.6, snd: 'proj_cast', land: 'lightning', glow: '#cfe8ff', mesh: (p) => { ball(p, .26, '#cfe8ff', 0, 0, 0, 1, { basic: true, noShadow: true }); ball(p, .14, '#ffffff', 0, 0, 0, 0, { basic: true, noShadow: true }); box(p, .05, .5, .05, '#eef6ff', 0, 0, 0, { basic: true, noShadow: true }).rotation.z = .7; } };
const SPIRIT = new Set(['isleSquall', 'isleEcholing', 'isleCyclops']);

// the island's monsters: Enemy with their own hit sound, sea water dripping off the drowned, and the cyclops' landings
// shaking the ground
export class IsleFoe extends Enemy {
  update(dt) {
    const was = this.state; super.update(dt);
    if (this.dead) return;
    const g = this.g;
    if (was === 'leap' && this.state !== 'leap' && this.type === 'isleCyclops') {
      g.shake?.(.45); sfx('quake_slam', 'rumble', { vol: .7 });
      const y = g.world.ground(this.pos.x, this.pos.z);
      g.skillFx?.ring?.({ x: this.pos.x, y: y + .1, z: this.pos.z }, { r0: .6, r1: 3.2, color: '#9fe8d8', life: .45 });
      g.fx.spawn(tmp.set(this.pos.x, y + .3, this.pos.z), 18, { colors: ['#5a6a66', '#9fe8d8', '#3a4a46'], speed: 5, life: .6, gravity: 9, spread: 1.5 });
    }
    if (this.type === 'isleDrowned' && Math.random() < dt * 2.5) g.fx.spawn(tmp.set(this.pos.x + (Math.random() - .5) * .5, this.pos.y + 1.2, this.pos.z + (Math.random() - .5) * .4), 1, { colors: ['#9fd8e0', '#cfeff2'], speed: .2, life: .5, gravity: 9, size: .06 });
    if (this.type === 'isleCyclops' && Math.random() < dt * 4) g.fx.spawn(tmp.set(this.pos.x + (Math.random() - .5) * 1.6, this.pos.y + .2, this.pos.z + (Math.random() - .5) * 1.6), 1, { colors: ['#9fe8d8', '#5aa894'], speed: .4, life: 1, gravity: -1, size: .14 });
  }
  hitSound(o, heavy) {
    const kind = o.snd || (o.shade ? 'spirit' : o.magic ? 'magic' : o.style) || 'blade';
    sfx('hit_' + kind, o.crit ? 'crit' : 'hit', { mat: this.petT > 0 ? 'stone' : SPIRIT.has(this.type) ? 'spirit' : 'flesh', heavy, el: o.el, vol: (kind === 'spirit' ? 1 : 1.4) * 1.3 });
    if (o.crit) sfx('hit_crit', null, { vol: 1.3 });
  }
}

// ================================================================== telegraphs (as boss.js draws them, plus a ring)
const TELE_MAT = () => new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: .25 * TELE_K, depthWrite: false, fog: false });
function teleCircle(g, x, z, r, lift = .08) {
  const grp = new THREE.Group();
  const edge = new THREE.Mesh(new THREE.RingGeometry(r * .93, r, 40), TELE_MAT()); edge.rotation.x = -Math.PI / 2; edge.material.opacity = .6 * TELE_K;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40), TELE_MAT()); fill.rotation.x = -Math.PI / 2;
  const grow = new THREE.Mesh(new THREE.CircleGeometry(r, 40), TELE_MAT()); grow.rotation.x = -Math.PI / 2; grow.material.opacity = .28 * TELE_K;
  grp.add(edge, fill, grow); grp.renderOrder = 5;
  grp.position.set(x, g.world.ground(x, z) + lift, z); g.scene.add(grp);
  return { grp, set(k) { grow.scale.setScalar(Math.max(.01, k)); fill.material.opacity = (.12 + k * .1) * TELE_K; }, kill() { grp.removeFromParent(); for (const m of [edge, fill, grow]) { m.geometry.dispose(); m.material.dispose(); } } };
}
function teleSector(g, x, z, facing, r, half, lift = .08) {
  const grp = new THREE.Group();
  const mk = (rr, op) => { const m = new THREE.Mesh(new THREE.CircleGeometry(rr, 32, -Math.PI / 2 - half, half * 2), TELE_MAT()); m.rotation.x = -Math.PI / 2; m.material.opacity = op * TELE_K; return m; };
  const fill = mk(r, .14), grow = mk(r, .28), edge = new THREE.Mesh(new THREE.RingGeometry(r * .94, r, 32, 1, -Math.PI / 2 - half, half * 2), TELE_MAT());
  edge.rotation.x = -Math.PI / 2; edge.material.opacity = .6 * TELE_K;
  grp.add(fill, grow, edge); grp.position.set(x, g.world.ground(x, z) + lift, z); grp.rotation.y = facing; g.scene.add(grp);
  return { grp, set(k) { grow.scale.setScalar(Math.max(.01, k)); fill.material.opacity = (.1 + k * .1) * TELE_K; }, kill() { grp.removeFromParent(); for (const m of [edge, fill, grow]) { m.geometry.dispose(); m.material.dispose(); } } };
}
// a ring from r0 out to r1: the safe hole in the middle stays clear, the band fills from its outer edge inward
function teleRing(g, x, z, r0, r1, lift = .08) {
  const grp = new THREE.Group(), w = r1 - r0;
  const mk = (a, b, op) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 56), TELE_MAT()); m.rotation.x = -Math.PI / 2; m.material.opacity = op * TELE_K; grp.add(m); return m; };
  const fill = mk(r0, r1, .12), eIn = mk(r0, r0 + .25, .6), eOut = mk(r1 - .25, r1, .6), grow = mk(r1 - .01, r1, .28);
  grp.renderOrder = 5; grp.position.set(x, g.world.ground(x, z) + lift, z); g.scene.add(grp);
  return { grp, set(k) { const a = r1 - w * Math.max(.01, k); grow.geometry.dispose(); grow.geometry = new THREE.RingGeometry(a, r1, 56); fill.material.opacity = (.1 + k * .1) * TELE_K; }, kill() { grp.removeFromParent(); for (const m of [fill, eIn, eOut, grow]) { m.geometry.dispose(); m.material.dispose(); } } };
}

// ================================================================== Echo
export const ECHO = {
  name: L('אכו', 'Echo'), title: L('הקול שבמערה', 'The Voice in the Cave'),
  // v31 T8 (Roy 23.10): 20% less health (700 -> 560), every attack 30% harder (the blow all her moves scale from, 21 -> 27.3)
  hp: 700 * .8, dmg: 21 * 1.3, speed: 3, range: 5, windup: .9, lunge: 0, radius: 1.3, recover: 1, color: '#9fc8c2', height: 4.6, hy: 2.8,
  splash: ['#ffffff', '#7ff7e8', '#c6cdc8'], make: makeEcho, animate: () => {}, expMul: 15, heavy: true, noStagger: true, boss: true, aggro: 60,
};
// She holds the middle of her arena (this.center, radius this.arenaR), drifting to about 4.5 from V, or 11 while her
// echolings are out. Attacks, each with a red shape that fills before it lands:
//   wail       a wide cone of scream in front of her
//   echo       circles laid where V stands, one every ~0.4 s, each bursting a second later: keep moving
//   resonance  a circle around her, and in phase 2 then a band outside it (run out, then back in); she's open after
//   stones     rocks fall from the cave roof onto six circles, one of them on V
//   call       at half health and at a fifth: echolings rise around the arena
//   blink      she comes apart into mist and gathers again near V when V keeps away
export class EchoBoss extends Boss {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, opts);
    this.echoes = []; this.rocks = []; this.arenaR = opts.arenaR || 13;
  }
  lift() { return .08; }
  summon() {
    const g = this.g, n = this.summons === 0 ? 3 : 4, C = this.center; this.summons++;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + Math.random() * .6, x = C.x + Math.sin(a) * this.arenaR * .8, z = C.z + Math.cos(a) * this.arenaR * .8;
      const e = g.spawnEnemy('isleEcholing', x, z, { story: true, level: Math.max(1, this.level - 2), aggroBonus: 40 });
      this.adds.push(e);
    }
    g.onBossSummon?.(this);
  }
  choose(d) {
    const ok = (k) => !(this.history.length >= 2 && this.history[this.history.length - 1] === k && this.history[this.history.length - 2] === k);
    const P2 = this.phase2;
    const opts = d > 15 ? [['blink', 3], ['echo', 2], ['stones', 1.5]]
      : this.fed() ? (d < 6 ? [['wail', 3], ['resonance', 1]] : [['echo', 3], ['stones', 2], ['wail', .7]])
        : d < 7 ? [['wail', 2.6], ['resonance', P2 ? 2 : 1.2], ['echo', 1.3], ['stones', .8]] : [['echo', 2.5], ['stones', 2], ['wail', 1.2], ['blink', .5]];
    const list = opts.filter(([k]) => ok(k)); let r = Math.random() * list.reduce((s, x) => s + x[1], 0);
    for (const [k, w] of list) { r -= w; if (r <= 0) return k; }
    return list[0]?.[0] || 'wail';
  }
  inArena(x, z, m = 1.5) { const C = this.center, dx = x - C.x, dz = z - C.z, d = Math.hypot(dx, dz), R = this.arenaR - m; return d <= R ? { x, z } : { x: C.x + dx / d * R, z: C.z + dz / d * R }; }
  begin(kind) {
    const g = this.g, p = g.player, A = { kind, t: 0, struck: false }, P2 = this.phase2;
    if (kind === 'wail') { A.wind = P2 ? .8 : 1; A.end = A.wind + .8; A.r = 9.5; A.half = .55; A.tele = teleSector(g, this.pos.x, this.pos.z, this.facing, A.r, A.half); sfx('glyph', 'magic'); }
    else if (kind === 'echo') { A.n = P2 ? 5 : 4; A.gap = P2 ? .36 : .44; A.wind = .5; A.end = A.wind + A.n * A.gap + 1.1; A.k = 0; sfx('thread', 'magic'); }
    else if (kind === 'resonance') { A.wind = P2 ? 1.15 : 1.35; A.end = A.wind + (P2 ? 2.5 : 1.5); A.r = 6.5; A.tele = teleCircle(g, this.pos.x, this.pos.z, A.r); sfx('boss_roar', 'rumble', { vol: .6 }); }
    else if (kind === 'stones') { A.wind = .6; A.end = A.wind + 2.1; sfx('rumble'); g.shake?.(.35); }
    else if (kind === 'call') { A.wind = .7; A.end = 2.4; sfx('boss_roar', 'rumble'); g.shake?.(.4); }
    else if (kind === 'blink') {
      A.wind = .55; A.end = 1.25; sfx('magic');
      const a = angTo(p.pos, this.center) + (Math.random() - .5) * 1.2; A.to = this.inArena(p.pos.x + Math.sin(a) * 6, p.pos.z + Math.cos(a) * 6, 2);
    }
    g.onBossMove?.(this, kind); // Roy 05.12 (Divine Paths): Echo's echo shows the skill she earns from her (js/divine/runtime.js bossEcho; look only)
    this.quicken(A); paceAttack(g.camp, A); // Roy 03.12 (campaign difficulty): the wind-up by the tier's attack rate (the contact frame follows it)
    this.act = A; this.history.push(kind); if (this.history.length > 3) this.history.shift();
    if (A.tele) this.teles.push(A.tele);
  }
  step(dt) {
    const g = this.g, A = this.act, p = g.player, P2 = this.phase2, st = this.st;
    A.t += dt; st.act = A.kind;
    if (A.t < A.wind) { st.ph = 'wind'; st.p = A.t / A.wind; }
    else if (A.t < A.wind + .3) { st.ph = 'strike'; st.p = (A.t - A.wind) / .3; }
    else { st.ph = 'recover'; st.p = (A.t - A.wind - .3) / Math.max(.01, A.end - A.wind - .3); }
    const k = clamp01(A.t / A.wind), gy = (x, z) => g.world.ground(x, z);
    if (A.kind === 'wail') {
      if (A.t < A.wind * .5) { this.faceTo(p.pos, 1 - Math.pow(.02, dt)); A.tele.grp.position.set(this.pos.x, gy(this.pos.x, this.pos.z) + .08, this.pos.z); A.tele.grp.rotation.y = this.facing; }
      if (!A.struck) A.tele.set(k);
      if (!A.struck && A.t >= A.wind) {
        A.struck = true; A.tele.kill(); g.shake?.(.35); sfx('boss_roar', 'rumble', { vol: .9 });
        this.hurtAll((v) => this.near(v, this.pos.x, this.pos.z, A.r) && angDiff(angTo(this.pos, v.pos), this.facing) < A.half + .08, 1.1, { heavy: true });
        const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
        for (let s = 2; s < A.r; s += 2.2) { const x = this.pos.x + fx * s, z = this.pos.z + fz * s; g.skillFx?.ring?.({ x, y: gy(x, z) + .4, z }, { r0: .3, r1: 1 + s * .38, color: '#7ff7e8', life: .35 + s * .03 }); }
      }
    } else if (A.kind === 'echo') {
      // each circle lands where V stood a beat ago: she must keep moving
      while (A.k < A.n && A.t >= A.wind + A.k * A.gap) { const q = this.inArena(p.pos.x, p.pos.z, .5); this.echoes.push({ x: q.x, z: q.z, t: 0, dur: .95, r: 1.9, tele: teleCircle(g, q.x, q.z, 1.9) }); A.k++; sfx('glyph', 'magic'); }
      this.faceTo(p.pos, 1 - Math.pow(.05, dt));
    } else if (A.kind === 'resonance') {
      if (!A.struck) A.tele.set(k);
      if (!A.struck && A.t >= A.wind) {
        A.struck = true; A.tele.kill(); g.shake?.(.6); sfx('quake_slam', 'rumble', { heavy: true });
        this.hurtAll((v) => this.near(v, this.pos.x, this.pos.z, A.r), 1.35, { heavy: true });
        const c = { x: this.pos.x, y: gy(this.pos.x, this.pos.z) + .2, z: this.pos.z }; A.c = c;
        g.skillFx?.ring?.(c, { r0: 1, r1: A.r + .3, color: '#7ff7e8', life: .6 }); g.skillFx?.ring?.(c, { r0: .5, r1: 4.5, color: '#ffffff', life: .45 });
        if (P2) { A.ring = teleRing(g, c.x, c.z, A.r, 13); A.rt = 0; this.teles.push(A.ring); }
        else { this.vuln = 1.8; g.floatAt?.(this.pos, t(L('חשופה!', 'Opening!')), 'crit', 4.4); }
      }
      if (A.ring && !A.ringDone) {
        A.rt += dt; A.ring.set(clamp01(A.rt / 1.05));
        if (A.rt >= 1.05) {
          A.ringDone = true; A.ring.kill(); g.shake?.(.5); sfx('quake_slam', 'rumble');
          this.hurtAll((v) => { const d = Math.hypot(v.pos.x - A.c.x, v.pos.z - A.c.z), r = v.radius || .4; return d > A.r - r && d < 13 + r; }, 1.1, { heavy: true, from: new THREE.Vector3(A.c.x, 0, A.c.z) });
          g.skillFx?.ring?.(A.c, { r0: A.r, r1: 13.2, color: '#7ff7e8', life: .6 });
          this.vuln = 1.8; g.floatAt?.(this.pos, t(L('חשופה!', 'Opening!')), 'crit', 4.4);
        }
      }
    } else if (A.kind === 'stones') {
      if (!A.struck && A.t >= A.wind) {
        A.struck = true;
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * TAU, d = i ? 2.5 + Math.random() * 5.5 : 0, q = this.inArena(p.pos.x + Math.sin(a) * d, p.pos.z + Math.cos(a) * d, 1);
          this.rocks.push({ x: q.x, z: q.z, t: -i * .13, dur: 1.25, tele: teleCircle(g, q.x, q.z, 2), mesh: null });
        }
      }
    } else if (A.kind === 'call') {
      if (!A.struck && A.t >= A.wind) { A.struck = true; this.summon(); g.flash?.(.25, '#9fffe8'); }
    } else if (A.kind === 'blink') {
      const gone = A.t > A.wind - .12 && A.t < A.wind + .25; this.rig.root.visible = !gone;
      if (!A.moved && A.t >= A.wind) {
        A.moved = true;
        g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 2, this.pos.z), 26, { colors: ['#9fd8d0', '#c6cdc8', '#ffffff'], speed: 4, life: .7, gravity: -1, spread: 1.5 });
        this.pos.set(A.to.x, 0, A.to.z); this.snapGround(); this.faceTo(p.pos, 1); this.sync();
        g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 2, this.pos.z), 26, { colors: ['#9fd8d0', '#c6cdc8', '#ffffff'], speed: 3, life: .6, gravity: 1, spread: 1.5 });
        sfx('magic');
      }
    }
    if (A.t >= A.end) {
      this.act = null; st.act = 'idle'; st.ph = 'idle'; this.rig.root.visible = true;
      this.recoverT = (P2 ? .6 : 1) + Math.random() * (P2 ? .45 : .6) + (this.fed() ? .5 : 0) + (A.kind === 'resonance' ? .3 : 0);
      // Roy 03.12 (campaign difficulty): the tier's recovery factor; DEMIGOD+: her echoes are followed by the voice breaking round her (resonance, its own circle);
      // TITAN, in her second phase: the falling stones are followed by the wail (its own wedge)
      const C = g.camp;
      if (C) {
        this.recoverT *= C.rec * (this.early ? .6 : 1);
        const nxt = A.chain ? null : A.kind === 'echo' && C.adv ? 'resonance' : A.kind === 'stones' && C.ext && P2 ? 'wail' : null;
        if (nxt && !this.dead) { this.begin(nxt); this.act.chain = true; }
      }
    }
  }
  updateFx(dt) {
    const g = this.g;
    for (let i = this.echoes.length - 1; i >= 0; i--) {
      const E = this.echoes[i]; E.t += dt; E.tele.set(clamp01(E.t / E.dur));
      if (E.t < E.dur) continue;
      E.tele.kill(); this.echoes.splice(i, 1); sfx('crack', 'hit', { vol: .7 });
      const y = g.world.ground(E.x, E.z);
      g.skillFx?.ring?.({ x: E.x, y: y + .15, z: E.z }, { r0: .3, r1: E.r + .3, color: '#7ff7e8', life: .35 });
      g.fx.spawn(tmp.set(E.x, y + .4, E.z), 10, { colors: ['#7ff7e8', '#ffffff'], speed: 4, life: .4, gravity: 3 });
      this.hurtAll((v) => this.near(v, E.x, E.z, E.r), .7, { from: new THREE.Vector3(E.x, 0, E.z) });
    }
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const R = this.rocks[i]; R.t += dt;
      if (R.t < 0) continue;
      const y = g.world.ground(R.x, R.z);
      if (!R.mesh) { R.mesh = ball(g.scene, .55, '#4e585a', R.x, y + 14, R.z, 0); R.mesh.scale.set(1, 1.5, 1); }
      const k = clamp01(R.t / R.dur); R.tele.set(k);
      R.mesh.position.y = y + .4 + 14 * (1 - k * k); R.mesh.rotation.x += dt * 4;
      if (k < 1) continue;
      R.tele.kill(); R.mesh.removeFromParent(); this.rocks.splice(i, 1);
      sfx('rock_land', 'rumble', { vol: .8 }); g.shake?.(.25);
      g.fx.spawn(tmp.set(R.x, y + .3, R.z), 16, { colors: ['#4e585a', '#7a8486', '#2e3436'], speed: 5, life: .55, gravity: 10 });
      this.hurtAll((v) => this.near(v, R.x, R.z, 2), 1.15, { heavy: true, from: new THREE.Vector3(R.x, 0, R.z) });
    }
  }
  update(dt) {
    const g = this.g, T = this.T, st = this.st;
    if (this.dead) return;
    this.keepOut();
    this.flashT > 0 && (this.flashT -= dt) <= 0 && this.restoreMats();
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i]; d.t -= dt; // dmg155: the old stacks keep their time (who reads them); the damage comes in dotticks.js's 4 ticks
      if (d.t <= 0) this.dots.splice(i, 1);
    }
    for (const d of dotTicks(this, dt)) { const n = d.n; this.hp -= n; g.floatAt?.(this.pos, n, d.kind === 'burn' ? 'burn' : 'poison', T.height); if (this.hp <= 0) { this.die(); return; } }
    this.vuln = Math.max(0, this.vuln - dt);
    st.flinch = Math.max(0, st.flinch - dt * 1.2); st.moving = false; st.speed = 1 - this.slow;
    if (this.knock.lengthSq() > .001) { this.moveBy(this.knock.x * dt * .3, this.knock.z * dt * .3); this.knock.multiplyScalar(Math.pow(.003, dt)); }
    this.adds = this.adds.filter((a) => !a.dead);
    this.updateFx(dt);
    const p = g.player;
    if (this.frozen || g.cutscene || !p || p.dead) { st.stun = 0; if (!this.act) { st.act = 'idle'; st.ph = 'idle'; } this.finish(dt); return; }
    if (this.stunT > 0 && !this.act) { this.stunT -= dt; st.stun = this.stunT; this.finish(dt); return; }
    st.stun = 0; this.stunT = 0;
    if (!this.act && !this.phase2 && this.hp < this.maxHp * .5) { this.phase2 = true; this.begin('call'); this.phaseCue(2, L('המקהלה', 'The Chorus'), '#7ff7e8'); g.onBossPhase?.(this, 2); }
    else if (!this.act && this.phase2 && this.summons < 2 && this.hp < this.maxHp * .22) { this.begin('call'); this.phaseCue(3, L('הד אחרון', 'Final Echo'), '#ffffff'); }
    if (this.act) { const k0 = this.act.kind; this.step(dt); if (g.camp && !this.act && (k0 === 'roar' || k0 === 'call')) { this.vuln = 2.4; g.floatAt?.(this.pos, t(L('חשופה!', 'Opening!')), 'crit', 4.4); } } // (Roy 10.12 CAMPAIGN ONLY: after the call she is left open)
    else {
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      this.faceTo(p.pos, 1 - Math.pow(.03, dt));
      // she drifts to a point `want` from V on the line between them, never out of her arena
      const want = this.fed() ? 11 : 4.5, ax = this.pos.x - p.pos.x, az = this.pos.z - p.pos.z, al = Math.hypot(ax, az) || 1;
      const goal = this.inArena(p.pos.x + ax / al * want, p.pos.z + az / al * want, 2), gd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
      const sp = T.speed * (this.early ? 1.15 : 1) * (this.phase2 ? 1.15 : 1) * (1 - this.slow) * (d > 12 ? 1.6 : 1);
      if (gd > .8) { const a = Math.atan2(goal.x - this.pos.x, goal.z - this.pos.z); this.moveBy(Math.sin(a) * sp * dt, Math.cos(a) * sp * dt); st.moving = true; st.speed = sp / 3; }
      this.recoverT -= dt;
      if (this.recoverT <= 0) this.begin(this.choose(d));
    }
    this.finish(dt);
  }
  finish(dt) { this.st.dying = this.dying; animateEcho(this.rig, dt, this.st); this.markSafe(); this.sync(); this.drawHp(); }
  clearFx() {
    super.clearFx();
    for (const E of this.echoes) E.tele.kill(); this.echoes = [];
    for (const R of this.rocks) { R.tele.kill(); R.mesh?.removeFromParent(); } this.rocks = [];
  }
  // she sinks into her own mist; holdDeath stops her low, face up, for her last words in her own voice
  die() {
    if (this.dead || this.dying >= 0) return;
    const g = this.g; this.hp = 0; this.dying = 0; this.act = null; this.clearFx(); this.flashT = 0; this.restoreMats(); this.rig.root.visible = true;
    this.st.act = 'idle'; this.st.ph = 'idle';
    for (const a of this.adds) if (!a.dead) a.die();
    g.sound?.enemyDie?.(this); sfx('boss_roar', 'rumble', { vol: .8 }); // (Roy 06.11: its own kill groan, no kill_blow string) g.shake?.(.6); g.flash?.(.4, '#dffff8');
    this.drawHp(); this.hideBar();
    this.dead = true; this.bar.removeFromParent();
    g.onEnemyKilled?.(this);
    g.updaters.push({ fn: (dt) => {
      this.dying = Math.min(this.holdDeath ? .62 : 1, this.dying + dt / 2.6);
      this.st.dying = this.dying; animateEcho(this.rig, dt, this.st); this.sync();
      if (Math.random() < .4) g.fx.spawn(tmp.set(this.pos.x + (Math.random() - .5) * 3, this.pos.y + 1 + Math.random() * 3, this.pos.z + (Math.random() - .5) * 3), 2, { colors: ['#9fd8d0', '#c6cdc8', '#ffffff'], speed: 2, life: .9, gravity: -2 });
      if (this.dying >= 1) { g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 2, this.pos.z), 40, { colors: ['#9fd8d0', '#ffffff', '#c49aff'], speed: 7, life: 1.2, gravity: -1, spread: 3 }); this.remove(); this.done = true; return false; }
      return true;
    } });
  }
}

// once, when the chapter starts: the island's monsters and Echo become enemy types the story can raise
let registered = false;
export function registerIsleFoes(g) {
  if (!registered) {
    registered = true;
    Object.assign(ETYPES, FOES); BOSSES.isleEcho = ECHO; ETYPES.isleEcho = ECHO; SHOTS.storm = STORM;
    Object.assign(BATTLE_OF, { isleDrowned: 'b_undead', isleSquall: 'b_wing', isleCyclops: 'b_giant', isleEcholing: 'b_undead' });
  }
  g.enemyClass = Object.assign(g.enemyClass || {}, { isleDrowned: IsleFoe, isleSquall: IsleFoe, isleCyclops: IsleFoe, isleEcholing: IsleFoe, isleEcho: EchoBoss });
}
