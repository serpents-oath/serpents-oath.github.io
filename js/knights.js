// The Knight Who Found Peace: a dead knight on the legs of a bull, ten times V's height, level 70. A few of them walk
// slow loops across the open land far from towns and roads, and they harm none who leave them be: no aggro, no combat
// music, no "fight" state while they walk. Strike one (any blow, skill or burn) and it turns on her: slow, red-painted
// sweeps of its greatsword and a rearing hoof stomp, each of which kills outright. Run far enough and it calms down,
// walks on, and heals. A felled knight leaves a heroic weapon, relics and a heap of drachmas, and walks again later.
// Owner's ask (round 15): "האביר שמצא נחת" - an undead knight with bull legs, 10x V, peaceful until attacked, level 70.
import * as THREE from './three.module.min.js';
import { forLevel as potionFor } from './potions.js'; // Roy 1.11: ten tiers of draughts, the one of the level
import * as T from './terrain.js';
import { Enemy, ETYPES, angTo, lerpAng } from './entities.js';
import { box, tcyl, ball, cone, pivot, finish } from './models.js';
import { bossBar } from './boss.js';
import { audio } from './audio.js';
import { TELE_K } from './projectiles.js'; // round 23: telegraphs 20% more see-through
import { L } from './text.js';
import { t } from './i18n.js';
import { dropItem, itemRoll } from './drops.js';
import { PXART, pxDress, eyeGlow } from './pxfoes.js';
import { MOB_RULES } from './online/mobs.js';
import { worldSeconds } from './online/shared.js'; // BETA ONLINE (Roy 28.10): their loops by the world clock, the same for everyone
import { dotTicks } from './dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second

const TAU = Math.PI * 2;
const sfx = (n, alt, o) => { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); };
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d); };
const cl = (k) => Math.min(1, Math.max(0, k)), sstep = (k) => { k = cl(k); return k * k * (3 - 2 * k); }, ease = (k) => 1 - Math.pow(1 - cl(k), 3);
const lerp = (a, b, k) => a + (b - a) * k;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

export const KNIGHT = {
  count: 3, level: 70, height: 18.5, // ten times V (1.85 m)
  name: L('האביר שמצא נחת', 'The Knight Who Found Peace'),
  title: L('רמה 70', 'Level 70'),
  walk: 2.6, chase: 4.4, // m/s; V walks 5.4, so she can always get away
  sweepR: 13, sweepHalf: 1.2, stompR: 9.5, stompFwd: 4.5,
  spawnR: 260, dropR: 340, seenR: 210, leash: 72, calmAfter: 7, respawn: 3 * 2880, // respawn: seconds of g.time (~2.4 real hours)
};

// ------------------------------------------------------------------ the model
// authored about 2.2 units tall facing +z (root at the hooves); the Knight scales it to KNIGHT.height
const HIDE = '#45382f', HIDEd = '#2f2722', HIDEl = '#5a4b40', BONE = '#d8cdb0', BONEd = '#a99c7c', ROT = '#1a1214', HOOF = '#161210';
const STEEL = '#6f737b', STEELd = '#4a4d55', STEELl = '#959aa3', RUST = '#7a4a2c', BLADE = '#8a9098';
const CLOTH = '#5a1f26', CLOTHd = '#3a1419', GOLD = '#a8873e', CLOAK = '#26222c', CLOAKd = '#18161d';
const HIP = .8, STRIDE = 4.2; // hip height (units), metres walked per gait cycle at full size
function rb(parent, w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0, o) { const m = box(parent, w, h, d, c, x, y, z, o); m.rotation.set(rx, ry, rz); return m; }
function bullLeg(r, parent, x, y, z, hind) {
  const hip = pivot(parent, x, y, z);
  ball(hip, hind ? .155 : .14, HIDE, 0, -.02, hind ? -.03 : .02, 1).scale.set(.9, 1.15, 1.15); // haunch / shoulder muscle
  tcyl(hip, .14, .1, .36, HIDE, 0, -.17, 0, 7);
  const knee = pivot(hip, 0, -.36, 0);
  ball(knee, .072, BONE, 0, 0, hind ? -.035 : .03, 0); // the hide has rotted off the joint
  tcyl(knee, .068, .058, .28, HIDEd, 0, -.14, 0, 6);
  tcyl(knee, .085, .068, .08, HIDEl, 0, -.25, 0, 6); // shaggy fetlock
  const foot = pivot(knee, 0, -.3, 0);
  for (const s of [-1, 1]) box(foot, .066, .07, .135, HOOF, s * .038, -.035, .022); // cloven hoof
  box(foot, .035, .03, .04, HOOF, 0, .015, -.065);
  r.legs.push({ hip, knee }); r.hooves.push(foot);
}
export function makeDeadKnight() {
  const root = new THREE.Group();
  const rear = pivot(root, 0, HIP, -.5); // it rears up around its hind hips
  const body = pivot(rear, 0, 0, .5);
  const r = { root, rear, body, t: Math.random() * 9, phase: 0, gw: 0, legs: [], hooves: [], landed: [], prevC: [1, 1, 1, 1], arms: [], anger: 0, P: null };
  // ---- the bull: a rotting barrel of a body, one flank torn open to the ribs
  ball(body, .4, HIDE, 0, .1, -.05, 1).scale.set(.95, .82, 1.5);
  ball(body, .37, HIDE, 0, .15, .36, 1).scale.set(1, 1, .85);
  ball(body, .35, HIDE, 0, .12, -.52, 1).scale.set(1, .95, .85);
  ball(body, .3, HIDEd, 0, -.08, -.02, 1).scale.set(1, .6, 1.6);
  box(body, .04, .26, .5, ROT, .345, .06, -.08);
  for (let i = 0; i < 5; i++) rb(body, .05, .3 - Math.abs(i - 2) * .03, .045, i % 2 ? BONEd : BONE, .37, .06, -.3 + i * .11, 0, 0, .14);
  for (let i = 0; i < 3; i++) cone(body, .025, .07, BONE, 0, .45, -.66 - i * .07, 4).rotation.x = -.9; // spine through the rump
  // the knight's barding: a torn caparison over the back, gold-trimmed, short and ragged over the open flank
  box(body, .6, .035, .98, CLOTH, 0, .45, -.2);
  for (const s of [-1, 1]) box(body, .03, .04, .98, GOLD, s * .3, .445, -.2);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const z = -.62 + i * .2, torn = s > 0 && (i === 2 || i === 3), len = torn ? .1 : .28 + ((i * 7 + (s > 0 ? 3 : 0)) % 4) * .045;
    const pn = pivot(body, s * .3, .44, z); pn.rotation.z = s * .55; // falls along the curve of the back
    box(pn, .03, len, .195, i % 2 ? CLOTH : CLOTHd, 0, -len / 2, 0); box(pn, .032, .03, .195, GOLD, 0, -len + .015, 0);
  }
  { const bl = pivot(body, -.3, .44, -.02); bl.rotation.z = -.55; const c = tcyl(bl, .09, .09, .02, BONE, 0, -.17, 0, 8); c.rotation.z = Math.PI / 2; c.position.x = -.02; } // a faded skull blazon
  box(body, .02, .3, .02, '#5a4030', -.3, .52, -.35).rotation.set(.5, 0, -.3); // a broken lance stuck in it
  // legs (FL FR BL BR) and the tail
  bullLeg(r, body, .2, -.06, .4, false); bullLeg(r, body, -.2, -.06, .4, false);
  bullLeg(r, body, .2, -.06, -.5, true); bullLeg(r, body, -.2, -.06, -.5, true);
  const tail = pivot(body, 0, .3, -.8); r.tail = tail;
  tcyl(tail, .022, .014, .5, HIDEd, 0, -.25, -.03, 5); cone(tail, .045, .16, '#1f1a17', 0, -.56, -.05, 5).rotation.x = Math.PI; // a ragged tuft
  // ---- the knight, rising from the bull's withers
  const waist = pivot(body, 0, .42, .42); waist.scale.setScalar(1.12); r.waist = waist;
  tcyl(waist, .25, .3, .14, STEELd, 0, .04, 0, 8).scale.z = .8;
  box(waist, .22, .36, .03, CLOTH, 0, -.02, .24); box(waist, .05, .36, .035, GOLD, 0, -.02, .245);
  tcyl(waist, .255, .255, .04, '#3a2a1e', 0, .12, 0, 8).scale.z = .78;
  tcyl(waist, .31, .25, .42, STEEL, 0, .33, 0, 8).scale.z = .74;
  box(waist, .04, .36, .04, STEELl, 0, .33, .2);
  box(waist, .08, .06, .02, STEELd, .12, .4, .2); box(waist, .1, .08, .02, RUST, -.13, .23, .19); box(waist, .07, .05, .02, RUST, .16, .2, .18);
  box(waist, .12, .14, .02, ROT, -.11, .41, .205); // a hole in the breastplate, ribs behind it
  for (let i = 0; i < 3; i++) box(waist, .1, .018, .012, BONE, -.11, .37 + i * .04, .213);
  tcyl(waist, .13, .17, .08, STEELd, 0, .58, 0, 8);
  for (const s of [-1, 1]) { ball(waist, .16, STEEL, s * .32, .52, 0, 1).scale.set(1.15, .8, 1.05); tcyl(waist, .15, .17, .05, STEELd, s * .33, .44, 0, 8); }
  for (const [x, y, a] of [[.08, .45, .4], [-.12, .3, -.3]]) { const sh = pivot(waist, x, y, -.18); sh.rotation.set(-.6, 0, a); box(sh, .018, .018, .32, '#5a4030', 0, 0, -.14); box(sh, .06, .004, .08, '#d8d0c0', 0, 0, -.28); } // old arrows in its back
  // the torn cloak, falling from the shoulders over the bull's back
  const cloak = pivot(waist, 0, .55, -.17); r.cloak = cloak;
  ball(cloak, .04, GOLD, -.2, 0, .03, 0); ball(cloak, .04, GOLD, .2, 0, .03, 0);
  for (let i = 0; i < 7; i++) { const x = -.27 + i * .09, len = .56 + ((i * 5) % 3) * .1 - (i === 4 ? .2 : 0); rb(cloak, .085, len, .02, i % 2 ? CLOAK : CLOAKd, x, -len / 2, 0, 0, 0, x * .25); }
  // the great helm: a dim ghost-light in the visor, a tarnished circlet, a crest of rags
  const head = pivot(waist, 0, .63, .02); r.head = head;
  tcyl(head, .155, .165, .3, STEEL, 0, .14, 0, 8);
  tcyl(head, .1, .155, .07, STEEL, 0, .32, 0, 8);
  box(head, .23, .26, .05, STEELd, 0, .14, .135);
  box(head, .2, .036, .02, ROT, 0, .175, .162);
  r.glowMat = new THREE.MeshBasicMaterial({ color: '#6fe8cc' }); r.glowBase = new THREE.Color('#6fe8cc'); r.glowAngry = new THREE.Color('#ff5a26');
  box(head, .17, .02, .01, '#6fe8cc', 0, .175, .172, { material: r.glowMat, noShadow: true });
  for (const s of [-1, 1]) box(head, .032, .024, .012, '#e8fff8', s * .045, .175, .175, { basic: true, noShadow: true });
  for (let i = 0; i < 4; i++) box(head, .014, .032, .012, ROT, (i - 1.5) * .035, .07, .162, { noShadow: true });
  box(head, .05, .05, .012, ROT, .085, .24, .152); // a dent split open
  tcyl(head, .167, .167, .03, GOLD, 0, .27, 0, 8);
  for (let i = 0; i < 5; i++) rb(head, .045, .1 + (i % 2) * .05, .07, i % 2 ? CLOTHd : CLOTH, 0, .4 - i * .02, .06 - i * .06, -.7 - i * .15, 0, 0);
  // arms: [0] its right (-x) holds the greatsword, [1] its left hangs open, skeletal fingers out of the gauntlet
  for (const s of [-1, 1]) {
    const A = pivot(waist, s * .36, .47, 0); A.rotation.order = 'YZX';
    tcyl(A, .09, .08, .3, STEEL, 0, -.15, 0, 7); tcyl(A, .1, .1, .04, STEELd, 0, -.05, 0, 7);
    const E = pivot(A, 0, -.31, 0);
    ball(E, .085, STEELl, 0, 0, 0, 0);
    tcyl(E, .08, .068, .26, STEEL, 0, -.14, 0, 7);
    box(E, .12, .12, .1, STEELd, 0, -.31, .01);
    if (s > 0) for (let i = 0; i < 4; i++) box(E, .022, .09, .022, BONE, (i - 1.5) * .028, -.41, .03, { noShadow: true });
    r.arms.push({ A, E, s });
  }
  const sw = pivot(r.arms[0].E, 0, -.32, .03); r.sword = sw;
  for (let i = 0; i < 3; i++) box(sw, .13, .022, .03, BONE, 0, .045, -.06 + i * .05, { noShadow: true }); // bone knuckles round the grip
  box(sw, .045, .045, .26, '#3a2a1e', 0, 0, -.02); ball(sw, .05, GOLD, 0, 0, -.17, 0);
  box(sw, .44, .055, .06, STEELd, 0, 0, .12); for (const s of [-1, 1]) ball(sw, .035, GOLD, s * .23, 0, .12, 0);
  box(sw, .1, .032, .12, STEEL, 0, 0, .21);
  box(sw, .12, .028, 1.32, BLADE, 0, 0, .91); box(sw, .03, .032, 1.05, STEELd, 0, 0, .78);
  rb(sw, .085, .028, .085, BLADE, 0, 0, 1.56, 0, Math.PI / 4, 0);
  box(sw, .035, .032, .06, ROT, .05, 0, .62); box(sw, .03, .032, .05, ROT, -.05, 0, 1.12); box(sw, .08, .031, .16, RUST, 0, 0, .45);
  r.tip = pivot(sw, 0, 0, 1.5);
  r.setNight = (on) => { r.night = !!on; };
  if (PXART) { // pixel art: matted rotting hide, bare bone, dented steel with rust and a gilt wave round the breastplate, a torn
    // gold-hemmed caparison, runes of the visor's ghost-light down the blade, a glow in each eye slit
    const bp = waist.children.find((m) => m.isMesh && m.geometry.parameters?.radiusTop === .31); if (bp) bp.userData.px = ['metal', { rust: RUST, gild: GOLD }];
    for (const m of waist.children) if (m.isMesh && Math.abs(m.position.y - .52) < .01 && Math.abs(Math.abs(m.position.x) - .32) < .01) m.userData.px = ['lames', { n: 4 }]; // pauldrons: overlapping lames
    for (const s of [-1, 1]) eyeGlow(head, '#6fe8cc', .09, s * .045, .175, .19, .55);
    pxDress(r, { [HIDE]: 'fur', [HIDEd]: 'fur', [HIDEl]: 'fur', '#1f1a17': 'fur', [BONE]: 'bone', [BONEd]: 'bone', [HOOF]: 'horn', [STEEL]: ['metal', { rust: RUST, rustK: .6 }], [STEELd]: ['metal', { rust: RUST, rustK: .6 }], [STEELl]: 'metal',
      [RUST]: ['metal', { rust: '#a85a2a' }], [BLADE]: ['metal', { runes: '#6fe8cc', rivets: false, rust: RUST }], [CLOTH]: ['rag', { rot: '#2a1214' }], [CLOTHd]: ['rag', { rot: '#1a0c10' }], [GOLD]: 'metal',
      [CLOAK]: ['rag', { rot: '#1a2a24' }], [CLOAKd]: 'rag', '#5a4030': 'wood', '#3a2a1e': 'leather', '#d8d0c0': 'bone', '#e8fff8': 'eye' }, { D: 300, max: 256 });
  }
  return finish(r);
}

// st: {moving, speed (m/s), act ('sweep'|'stomp'|null), ph ('wind'|'strike'|'rec'), k (0..1), look (yaw to her, or null), angry, flinch}
export function animateDeadKnight(r, dt, st) {
  r.t += dt;
  r.gw += ((st.moving ? 1 : 0) - r.gw) * (1 - Math.pow(.02, dt));
  r.phase += dt * TAU * (st.moving ? Math.max(.4, st.speed || 1) : 0) / STRIDE;
  r.anger += ((st.angry ? 1 : 0) - r.anger) * (1 - Math.pow(.1, dt));
  const gw = r.gw, ph = r.phase;
  // a slow lateral-sequence walk: hind, fore, hind, fore; a hoof lands as its leg finishes swinging forward
  const OFF = [.25, .75, 0, .5], P = { rX: 0, rY: 0, bZ: 0, wX: .06, wY: 0, wZ: 0, hX: .16 * (1 - r.anger), hY: 0, cloak: .32, tail: .25,
    lh: [0, 0, 0, 0], lk: [0, 0, 0, 0], rA: [-.25, -.12, .05], rE: -.55, sw: [1.5, -.12], lA: [-.05, .1, 0], lE: -.15 };
  for (let i = 0; i < 4; i++) {
    const q = ph + OFF[i] * TAU, s = Math.sin(q), c = Math.cos(q);
    P.lh[i] = s * .3 * gw; P.lk[i] = Math.max(0, -c) * .75 * gw * (i < 2 ? 1 : .85);
    if (st.moving && r.prevC[i] < 0 && c >= 0) r.landed.push(i);
    r.prevC[i] = c;
  }
  P.rY = -Math.abs(Math.sin(ph * 2)) * .022 * gw + Math.sin(r.t * 1.1) * .006 * (1 - gw);
  P.bZ = Math.sin(ph) * .025 * gw;
  P.wZ = -P.bZ * .8; P.wY = Math.sin(ph) * .06 * gw; P.wX += Math.sin(r.t * 1.1 + 1) * .01;
  P.lA[0] += Math.sin(ph) * .12 * gw; P.rA[0] += -Math.sin(ph) * .05 * gw;
  P.cloak += Math.sin(r.t * 1.3) * .05 + Math.sin(ph * 2) * .06 * gw;
  P.tail += Math.sin(r.t * 1.7) * .15;
  if (st.look != null) { P.hY = Math.max(-.7, Math.min(.7, st.look)); P.wY += P.hY * .3; }
  // ---- the two blows: wound up slowly (the red ground fills meanwhile), let go fast, recovered from heavily
  const act = st.act, k = st.k ?? 0;
  if (act === 'sweep') {
    // the blade continues the arm: raised high behind its right shoulder, then dragged down and across the front to its left
    const W = (e) => ({ wY: lerp(P.wY, -.9, e), wX: lerp(P.wX, -.04, e), rY: lerp(P.rY, -.04, e), rA: [lerp(-.25, -.1, e), lerp(-.12, -1.45, e), lerp(.05, .5, e)], rE: lerp(-.55, -.1, e), sw: [lerp(1.5, 1.57, e), lerp(-.12, 0, e), lerp(0, 1.57, e)], lA: [lerp(-.05, -1.1, e), lerp(.1, .35, e), 0], lE: lerp(-.15, -.6, e) });
    const X = { wY: 1.1, wX: .14, rY: -.07, rA: [-.15, -1.1, 1.5], rE: -.05, sw: [1.57, 0, 1.57], lA: [-.3, .7, 0], lE: -.4 };
    if (st.ph === 'wind') { const e = sstep(k); Object.assign(P, W(e)); if (k > .75) P.wY += Math.sin(r.t * 38) * .015; }
    else if (st.ph === 'strike') { const e = ease(k); blend(P, W(1), X, e); P.rA[1] += Math.sin(e * Math.PI) * .45; } // lowest as it crosses her front
    else blend(P, X, P, sstep(k));
  } else if (act === 'stomp') {
    // rears up on the hind legs, sword raised high, then brings the forehooves and the blade down together
    const up = { rX: -.52, wX: .44, hX: -.1, lh: [-.55, -.55, .52, .52], lk: [1.45, 1.35, .12, .12], rA: [-2.65, -.15, 0], rE: -.35, sw: [.25, 0], lA: [-2.4, .25, 0], lE: -.5, cloak: .7, tail: .9 };
    const down = { rX: .08, wX: .22, hX: .1, rY: -.05, lh: [.12, .12, -.08, -.08], lk: [0, 0, .1, .1], rA: [-.95, -.2, .05], rE: -.3, sw: [1.75, 0], lA: [-1.0, .2, 0], lE: -.4, cloak: .25, tail: .2 };
    if (st.ph === 'wind') { const e = sstep(k); blend(P, P, up, e); if (k > .8) P.rX += Math.sin(r.t * 30) * .01; }
    else if (st.ph === 'strike') { const S = blend({}, P, up, 1); blend(P, S, down, Math.pow(cl(k), 2.2)); }
    else blend(P, down, P, sstep(k));
  }
  if (st.flinch) { P.wX -= st.flinch * .35; P.hX -= st.flinch * .3; }
  // apply
  r.rear.position.y = HIP + P.rY; r.rear.rotation.x = P.rX; r.body.rotation.z = P.bZ;
  r.waist.rotation.set(P.wX, P.wY, P.wZ); r.head.rotation.set(P.hX, P.hY - P.wY * .3, 0);
  for (let i = 0; i < 4; i++) { r.legs[i].hip.rotation.x = P.lh[i]; r.legs[i].knee.rotation.x = P.lk[i]; }
  const [R, Lf] = r.arms;
  R.A.rotation.set(P.rA[0], P.rA[2], P.rA[1]); R.E.rotation.x = P.rE;
  Lf.A.rotation.set(P.lA[0], P.lA[2], P.lA[1]); Lf.E.rotation.x = P.lE;
  r.sword.rotation.set(P.sw[0], P.sw[1], P.sw[2] || 0); // [2] turns the flat of the blade to the sky for the sweep
  r.cloak.rotation.x = P.cloak; r.tail.rotation.x = P.tail; r.tail.rotation.z = Math.sin(r.t * 1.3) * .2;
  // the ghost-light: pale and slow while it walks in peace, burning orange once it is roused
  const pulse = .75 + .25 * Math.sin(r.t * (1.4 + r.anger * 4));
  r.glowMat.color.copy(r.glowBase).lerp(r.glowAngry, r.anger).multiplyScalar(pulse * (r.night ? 1.2 : 1));
}
// P = a blended toward b by e (numbers and arrays), written into P
function blend(P, a, b, e) {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = a[key] ?? P[key], vb = b[key] ?? va;
    if (Array.isArray(vb)) P[key] = vb.map((v, i) => lerp(va?.[i] ?? v, v, e));
    else if (typeof vb === 'number') P[key] = lerp(va ?? vb, vb, e);
  }
  return P;
}

// ------------------------------------------------------------------ red ground that lies on the terrain
// a sector of radius r and half-angle `half` (Math.PI = a full disc) along angle a; set(k) grows the inner fill
function teleDrape(g, half) {
  const SEG = 30, RING = 7, mat = (op) => new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: op * TELE_K, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const grid = (f0, f1, rings) => {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array((SEG + 1) * (rings + 1) * 3), idx = [];
    for (let j = 0; j < rings; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + SEG + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    return { geo, f0, f1, rings };
  };
  const parts = [[grid(0, 1, RING), mat(.14)], [grid(0, 1, RING), mat(.3)], [grid(.94, 1, 1), mat(.75)]];
  const grp = new THREE.Group(); grp.renderOrder = 5;
  const meshes = parts.map(([G, m]) => { const o = new THREE.Mesh(G.geo, m); o.frustumCulled = false; o.renderOrder = 5; grp.add(o); return o; });
  g.scene.add(grp);
  let k = 0, last = null;
  const lay = (G, x, z, a, r, scale) => {
    const p = G.geo.attributes.position.array; let n = 0;
    for (let j = 0; j <= G.rings; j++) for (let i = 0; i <= SEG; i++) {
      const f = (G.f0 + (G.f1 - G.f0) * j / G.rings) * scale * r, aa = a - half + (half * 2) * i / SEG;
      const px = x + Math.sin(aa) * f, pz = z + Math.cos(aa) * f;
      p[n++] = px; p[n++] = g.world.ground(px, pz) + .18 + f * .004; p[n++] = pz;
    }
    G.geo.attributes.position.needsUpdate = true;
  };
  const T = {
    place(x, z, a, r) { last = [x, z, a, r]; lay(parts[0][0], x, z, a, r, 1); lay(parts[2][0], x, z, a, r, 1); lay(parts[1][0], x, z, a, r, Math.max(.01, k)); },
    set(v) { k = v; meshes[0].material.opacity = (.12 + v * .14) * TELE_K; if (last) lay(parts[1][0], last[0], last[1], last[2], last[3], Math.max(.01, v)); },
    kill() { grp.removeFromParent(); for (const [G, m] of parts) { G.geo.dispose(); m.dispose(); } },
  };
  return T;
}

// ------------------------------------------------------------------ the knight
let KSCALE = 0;
export class Knight extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, boss: true, spawnFx: false });
    if (!KSCALE) { const b = new THREE.Box3().setFromObject(this.rig.root); KSCALE = KNIGHT.height / Math.max(.5, b.max.y - b.min.y); }
    this.baseScale = KSCALE; this.rig.root.scale.setScalar(KSCALE);
    this.mgr = opts.mgr; this.kid = opts.kid ?? 0; this.knight = true; this.giant = true; this.elite = true;
    this.state = 'idle'; this.engaged = false; this.act = null; this.calmT = 0; this.ui = null; this.cd = 0; this.look = null;
    this.facing = opts.facing ?? this.facing; this.bar.visible = false;
  }
  // a peaceful knight is no fight: state 'idle' keeps it out of every combat check (music, stowed weapons, encounters)
  updateBar() { this.bar.visible = false; }
  // nor a target: auto-aim, skill aim and chain jumps pass a calm knight by (g.nearestEnemy, skills chain); only a blow that lands wakes it
  get noAim() { return !this.engaged; }
  drawHp() { const f = this.ui?.querySelector('.bb-fill'); if (!f) return; f.style.width = (Math.max(0, this.hp / this.maxHp) * 100).toFixed(1) + '%'; const gh = this.ui.querySelector('.bb-ghost'); if (gh) gh.style.width = f.style.width; }
  hideBar() { if (!this.ui) return; const el = this.ui; this.ui = null; el.classList.add('gone'); const tok = el.tok; setTimeout(() => { if (el.tok === tok) el.hidden = true; }, 900); }
  hitSound(o, heavy) { const kind = o.snd || (o.shade ? 'spirit' : o.magic ? 'magic' : o.style) || 'blade'; sfx('hit_' + kind, o.crit ? 'crit' : 'hit', { mat: 'bone', heavy, el: o.el, vol: 1.4 }); if (o.crit) sfx('hit_crit'); }
  engage() {
    if (this.engaged || this.dead) return;
    const g = this.g;
    this.engaged = true; this.boss = true; this.state = 'chase'; this.calmT = 0; this.cd = Math.max(this.cd, 1.4); // boss: g.inCombat counts it from 45 m
    this.ui = bossBar(KNIGHT.name, KNIGHT.title); this.drawHp();
    sfx('boss_roar', 'rumble', { vol: 1 }); g.shake(.45);
    if (!this.mgr?.warned.has('angry')) { this.mgr?.warned.add('angry'); g.S?.toast?.(t(L('העירות אותו. כל מכה שלו הורגת: צאי מהאזור האדום. אם תתרחקי מספיק, הוא יירגע.', 'You woke it. Every blow it lands kills: get out of the red. Run far enough and it calms down.')), 6500); }
  }
  calm() {
    this.engaged = false; this.boss = false; this.state = 'idle'; this.calmT = 0; this.cancelAct(); this.hideBar(); this.look = null;
    this.mgr?.resync(this);
  }
  cancelAct() { if (this.act) { this.act.tele?.kill(); this.act = null; } }
  clearTele() { super.clearTele(); this.act?.tele?.kill(); if (this.act) this.act.tele = null; }
  dispose() { this.hideBar(); this.cancelAct(); super.dispose(); }
  damage(amount, from, o = {}) {
    if (this.dead) return false;
    this.engage(); this.calmT = 0;
    const st = this.state;
    const r = super.damage(amount, from, { ...o, stun: 0, stagger: 0, knock: 0 });
    if (this.act && !this.dead) this.state = st; // a blow never breaks its swing
    this.knock.set(0, 0, 0); this.drawHp();
    return r;
  }
  slowBy(k, dur) { super.slowBy(Math.min(k, .5), dur); this.engage(); }
  addDot(kind, dps, dur, stacks) { super.addDot(kind, dps, dur, stacks); this.engage(); }
  petrify(dur) { this.slowBy(.5, dur); }
  die() {
    if (this.dead) return;
    const g = this.g, lv = this.level, at = this.pos.clone();
    // round 28: two relics and a hoard of drachmas; the knight's Epic / Legendary chance is main.js bossDrops (drops.js)
    this.drop = [...(itemRoll() ? [[dropItem(lv, 0, Math.random, { heroLvl: g.hero?.level, kind: 'weapon' }), 1]] : []), ['relic', 2], // (BETA ONLINE: the weapon is rare, drops.js DROPS.online)
      ['drachma', 1500 + Math.round(Math.random() * 600)], [potionFor('hp', lv), 3], [potionFor('mp', lv), 2]];
    g.flags['knight_' + this.kid] = (g.time || 0) + KNIGHT.respawn;
    this.cancelAct(); this.hideBar();
    sfx('boss_roar', 'rumble', { vol: 1 }); sfx('quake_slam', 'rumble'); g.shake(.8); g.flash?.(.2, '#bff0ff');
    for (let i = 0; i < 6; i++) g.fx.spawn(tmp.set(at.x + (Math.random() - .5) * 8, at.y + 2 + i * 2.5, at.z + (Math.random() - .5) * 8), 18, { colors: ['#6fe8cc', '#d8cdb0', '#3b322d', '#ffffff'], speed: 6, life: 1.6, gravity: -1, size: .35, spread: 3 });
    g.skillFx?.beam?.(at, 2.4, '#6fe8cc'); g.skillFx?.ring?.(at, { r0: 1, r1: 16, color: '#d8c8a0', life: 1.1 });
    g.S?.toast?.(t(L(`${t(KNIGHT.name)} נפל. עכשיו הוא באמת מצא נחת.`, `${t(KNIGHT.name)} has fallen. Now it has truly found peace.`)), 6000);
    void lv; super.die();
  }
  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, p = g.player; if (this.dead) return;
    this.status(dt); if (this.dead) return;
    const d = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : 999;
    const anim = this.anim; anim.moving = false; anim.speed = 0; anim.flinch = this.flinch; anim.angry = this.engaged;
    anim.act = this.act?.kind || null; anim.ph = this.act?.ph; anim.k = this.act?.k;
    if (!this.engaged) {
      if (this.dots.length) this.engage();
      else {
        // it turns its great helm to watch her pass, and walks on
        this.look = p && !p.dead && d < 30 ? angDiffSigned(angTo(this.pos, p.pos), this.facing) : null; anim.look = this.look;
        this.patrol(dt); this.steps(); return;
      }
    }
    // roused: it stays roused while she is near; far away (or in a town, or fallen) it calms down after a while
    const gone = !p || p.dead || d > KNIGHT.leash || !!g.inTown || !!g.world.realm;
    this.calmT = gone ? this.calmT + dt : 0;
    if (this.calmT > (p?.dead ? 2.5 : KNIGHT.calmAfter)) { this.calm(); this.finish(dt); return; }
    if (g.cutscene || g.freeze) { this.cancelAct(); this.state = 'chase'; anim.act = null; this.finish(dt); return; }
    const slow = 1 - (this.slow || 0);
    if (this.act) this.runAct(dt * slow, p);
    else if (!gone) {
      this.cd -= dt;
      const want = angTo(this.pos, p.pos), off = angDiff(want, this.facing);
      this.facing = lerpAng(this.facing, want, 1 - Math.pow(.3, dt * slow)); // heavy: it turns slowly
      // under its belly or at its side: the stomp; out in front of it: mostly the sweep
      if (this.cd <= 0 && (d < 6.5 || (d < KNIGHT.stompR + 1.5 && off > .7))) this.startAct('stomp');
      else if (this.cd <= 0 && d < KNIGHT.sweepR - 1 && off < .7) this.startAct(Math.random() < .65 ? 'sweep' : 'stomp');
      else if (d > 6.5 && off < 1.3) { const sp = KNIGHT.chase * slow; this.stride(Math.sin(this.facing) * sp * dt, Math.cos(this.facing) * sp * dt); anim.moving = true; anim.speed = sp; }
      this.state = this.act ? 'windup' : 'chase';
    }
    anim.act = this.act?.kind || null; anim.ph = this.act?.ph; anim.k = this.act?.k; anim.look = null;
    this.finish(dt); this.steps();
  }
  // what Enemy.update would tick: the hit flash, slows and burns (a giant shrugs off knockback and stuns)
  status(dt) {
    const g = this.g;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.restoreMats(); }
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const D = this.dots[i]; D.t -= dt; // dmg155: the old stacks keep their time (who reads them); the damage comes in dotticks.js's 4 ticks
      if (D.t <= 0) this.dots.splice(i, 1);
    }
    for (const D of dotTicks(this, dt)) { const n = D.n; this.hp -= n; g.floatAt?.(this.pos, n, D.kind === 'burn' ? 'burn' : 'poison', this.T.height); this.drawHp(); if (this.hp <= 0) { this.die(); return; } }
    this.flinch = Math.max(0, this.flinch - dt * 1.4); this.knock.set(0, 0, 0); this.stunT = 0; this.petT = 0; this.hop = 0; this.vy = 0;
  }
  // a giant steps over trees and fences: only deep water, the world's edge and the towns stop it
  stride(dx, dz) {
    const g = this.g, w = g.world, nx = this.pos.x + dx, nz = this.pos.z + dz;
    if (!w.inBounds(nx, nz) || w.depthAt(nx, nz) > 3 || townAt(g, nx, nz, 30)) return false;
    this.pos.x = nx; this.pos.z = nz; this.snapGround(); return true;
  }
  patrol(dt) {
    const anim = this.anim, R = this.mgr?.routes[this.kid], st = this.mgr?.state[this.kid];
    this.state = 'idle';
    if (this.hp < this.maxHp) { this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .03 * dt); }
    if (!R || !st) { this.finish(dt); return; }
    const sp = KNIGHT.walk; st.s += sp * dt;
    const [tx, tz] = pointAt(R, st.s + 10), a = Math.atan2(tx - this.pos.x, tz - this.pos.z), dd = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    if (dd > .5) {
      this.facing = lerpAng(this.facing, a, 1 - Math.pow(.15, dt));
      // blocked (a deep river across its loop): it tries a little to either side, and out of her sight it wades on
      let ok = false;
      for (const da of [0, .6, -.6, 1.2, -1.2]) if (this.stride(Math.sin(this.facing + da) * sp * dt, Math.cos(this.facing + da) * sp * dt)) { ok = true; break; }
      const p = this.g.player;
      if (!ok && (!p || Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) > 160)) { this.pos.x += Math.sin(a) * sp * dt; this.pos.z += Math.cos(a) * sp * dt; this.snapGround(); }
      anim.moving = true; anim.speed = sp;
    }
    this.finish(dt);
  }
  // hooves landing: dust where each one comes down, and the ground shakes under her when she is close
  steps() {
    const g = this.g, r = this.rig, p = g.player; if (!r.landed.length) return;
    for (const i of r.landed) {
      const f = r.hooves[i]; if (!f) continue;
      f.getWorldPosition(tmp); tmp.y = g.world.ground(tmp.x, tmp.z) + .2;
      const d = p ? Math.hypot(p.pos.x - tmp.x, p.pos.z - tmp.z) : 999;
      if (d < 120) g.fx.spawn(tmp, 10, { colors: ['#8a7b62', '#b0a080', '#6a604e'], speed: 4, up: .5, life: .8, gravity: 3, size: .45, spread: 1.6 });
      if (d < 45) g.shake(.16 * (1 - d / 45) * (this.engaged ? 1.4 : 1));
      if (d < 50 && (i & 1) === 0) sfx('rumble', null, { vol: .5 * (1 - d / 50) });
    }
    r.landed.length = 0;
  }
  // ---------------------------------------------------------------- its two blows
  startAct(kind) {
    const g = this.g;
    const A = this.act = { kind, t: 0, ph: 'wind', k: 0, hit: false, a: this.facing, wind: kind === 'sweep' ? 1.75 : 1.6, strike: kind === 'sweep' ? .45 : .32, rec: kind === 'sweep' ? 1.1 : 1.3 };
    A.tele = teleDrape(g, kind === 'sweep' ? KNIGHT.sweepHalf : Math.PI);
    this.placeTele();
    this.state = 'windup';
    if (kind === 'stomp') { sfx('boss_roar', 'rumble', { vol: .8 }); sfx('neigh', null, { vol: .35 }); } else sfx('heavy_swing', 'swing3', { vol: .5 });
  }
  center() { const A = this.act; return A.kind === 'stomp' ? [this.pos.x + Math.sin(A.a) * KNIGHT.stompFwd, this.pos.z + Math.cos(A.a) * KNIGHT.stompFwd] : [this.pos.x, this.pos.z]; }
  placeTele() { const A = this.act, [x, z] = this.center(); A.tele?.place(x, z, A.a, A.kind === 'stomp' ? KNIGHT.stompR : KNIGHT.sweepR); }
  runAct(dt, p) {
    const g = this.g, A = this.act;
    A.t += dt;
    if (A.t < A.wind) {
      A.ph = 'wind'; A.k = A.t / A.wind; this.state = 'windup';
      // it tracks her through the first part of the wind-up, then commits: the red shows where the blow will fall
      if (A.k < .45 && p && !p.dead) { this.facing = lerpAng(this.facing, angTo(this.pos, p.pos), 1 - Math.pow(.2, dt)); A.a = this.facing; this.placeTele(); }
      A.tele?.set(A.k);
      if (A.kind === 'stomp' && Math.random() < dt * 6) { const [x, z] = this.center(); g.fx.spawn(tmp.set(x + (Math.random() - .5) * 6, g.world.ground(x, z) + .3, z + (Math.random() - .5) * 6), 2, { colors: ['#8a7b62', '#b0a080'], speed: 1.5, life: .5, gravity: 2 }); }
    } else if (A.t < A.wind + A.strike) {
      A.ph = 'strike'; A.k = (A.t - A.wind) / A.strike; this.state = 'attack';
      if (!A.swung) { A.swung = true; sfx('heavy_swing', 'swing3', { heavy: true, vol: 1 }); }
      if (!A.hit && A.k >= (A.kind === 'sweep' ? .45 : .95)) { A.hit = true; A.tele?.kill(); A.tele = null; this.land(A); }
    } else if (A.t < A.wind + A.strike + A.rec) {
      A.ph = 'rec'; A.k = (A.t - A.wind - A.strike) / A.rec; this.state = 'attack';
      if (!A.hit) { A.hit = true; A.tele?.kill(); A.tele = null; this.land(A); }
    } else { this.act = null; this.cd = 1.3 + Math.random() * 1.4; this.state = 'chase'; }
  }
  land(A) {
    const g = this.g, p = g.player, [cx, cz] = this.center(), gy = g.world.ground(cx, cz);
    const dp = p ? Math.hypot(p.pos.x - cx, p.pos.z - cz) : 999;
    if (A.kind === 'sweep') {
      g.shake(Math.max(.25, .7 * (1 - dp / 60)));
      sfx('oath_smash', 'rumble', { vol: .8 }); sfx('tail_strike', null, { vol: .8 });
      // the blade rakes the ground across the whole red arc
      for (let i = 0; i <= 12; i++) {
        const a = A.a - KNIGHT.sweepHalf + KNIGHT.sweepHalf * 2 * i / 12, rr = KNIGHT.sweepR * (.55 + Math.random() * .4), x = this.pos.x + Math.sin(a) * rr, z = this.pos.z + Math.cos(a) * rr;
        g.fx.spawn(tmp.set(x, g.world.ground(x, z) + .4, z), 6, { colors: ['#8a7b62', '#b0a080', '#d8cdb0'], speed: 6, life: .7, gravity: 8, size: .35, spread: 1.4 });
      }
      for (const v of [p, ...g.allies]) if (v && !v.dead && Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < KNIGHT.sweepR + (v.radius || .4) && angDiff(angTo(this.pos, v.pos), A.a) < KNIGHT.sweepHalf + .08) this.lethal(v, 1);
    } else {
      g.shake(Math.max(.35, 1 * (1 - dp / 70))); g.hitstop?.(.06);
      sfx('quake_slam', 'rumble', { vol: 1 }); sfx('rock_land', null, { vol: .9 }); sfx('rumble', null, { vol: .8 });
      tmp2.set(cx, gy, cz);
      g.skillFx?.ring?.(tmp2, { r0: 1, r1: KNIGHT.stompR + 1, color: '#e8d8b0', life: .55, opacity: .9 });
      g.skillFx?.ring?.(tmp2, { r0: 2, r1: KNIGHT.stompR * 1.6, color: '#c8a878', life: .9, opacity: .5 });
      g.skillFx?.smash?.(tmp2, KNIGHT.stompR);
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = cx + Math.sin(a) * KNIGHT.stompR * .8, z = cz + Math.cos(a) * KNIGHT.stompR * .8; g.fx.spawn(tmp.set(x, g.world.ground(x, z) + .3, z), 5, { colors: ['#8a7b62', '#b0a080', '#6a604e'], speed: 5, life: .9, gravity: 5, size: .4, spread: 1.2 }); }
      for (const v of [p, ...g.allies]) if (v && !v.dead && Math.hypot(v.pos.x - cx, v.pos.z - cz) < KNIGHT.stompR + (v.radius || .4)) this.lethal(v, .9);
    }
  }
  // BETA ONLINE (Roy 28.10): the copy of a knight another page runs (online/authority.js): its red drape and its hooves' dust
  // follow the blow its runner's game has under way (anim.act / ph / k come with its state)
  netPuppet() {
    const an = this.anim, kind = an.act, A = this.act;
    if (kind && an.ph === 'wind') {
      if (!A || A.kind !== kind) { this.cancelAct(); this.act = { kind, ph: 'wind', k: 0, a: this.facing, tele: teleDrape(this.g, kind === 'sweep' ? KNIGHT.sweepHalf : Math.PI) }; }
      this.act.a = this.facing; this.act.k = an.k || 0; this.placeTele(); this.act.tele?.set(this.act.k);
    } else if (A) this.cancelAct();
    this.steps();
  }
  // its blows are meant to kill a hero of any level outright: no shield holds them, only getting out of the red (or a roll)
  lethal(v, mul) {
    const g = this.g, H = g.hero;
    let amt = this.dmg * mul;
    if (v === g.player && H) amt = Math.max(amt, (H.maxHp + 40) / Math.max(.05, 1 - (H.stats.guard || 0)));
    if (!v.damage) return;
    const bl = v.block; v.block = false;
    try { v.damage(amt, this.pos.clone(), { heavy: true, boss: true, pierce: true }); } finally { v.block = bl; } // (pierce: her grace after a blow doesn't hold the red, only a roll does)
  }
}
const angDiffSigned = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// ------------------------------------------------------------------ where they walk
// towns: g.townAt(x, z, pad) (poi.js) when it is there, else the towns' circles plus a margin
function townAt(g, x, z, margin = 0) {
  if (typeof g.townAt === 'function') return g.townAt(x, z, margin);
  for (const S of g.poi?.towns || []) if (Math.hypot(x - S.cx, z - S.cz) < (S.r || 60) + margin) return S;
  return null;
}
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let q = Math.imul(seed ^ (seed >>> 15), 1 | seed); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }; }
// open, dry, gentle ground, well clear of every named place, town and road
function openGround(g, x, z, clear, road) {
  if (!T.inWorld(x, z)) return false;
  const h = T.heightAt(x, z); if (h < 2.5 || h > 70) return false;
  if (T.waterAt(x, z, h, T.coastDist(x, z)) != null) return false;
  if (Math.abs(T.heightAt(x + 25, z) - T.heightAt(x - 25, z)) > 16 || Math.abs(T.heightAt(x, z + 25) - T.heightAt(x, z - 25)) > 16) return false;
  for (const p of Object.values(T.PLACES)) if (p.x != null && Math.hypot(x - p.x, z - p.z) < (p.r || 50) + clear) return false;
  if (townAt(g, x, z, clear * .8)) return false;
  return T.roadAt(x, z) > road;
}
// a wide loop round each of `n` open centres spread over the map, the same every game
function planRoutes(g, n) {
  const R = rng(7031), cands = [], STEP = 420, M = T.HALF - 700;
  for (let x = -M; x <= M; x += STEP) for (let z = -M; z <= M; z += STEP) {
    const cx = x + (R() - .5) * STEP * .6, cz = z + (R() - .5) * STEP * .6;
    if (openGround(g, cx, cz, 420, 160)) cands.push([cx, cz, R()]);
  }
  cands.sort((a, b) => a[2] - b[2]);
  const routes = [];
  for (const [cx, cz] of cands) {
    if (routes.length >= n) break;
    if (routes.some((q) => Math.hypot(q.cx - cx, q.cz - cz) < 2400)) continue;
    const pts = [], N = 12, off = R() * TAU;
    for (let i = 0; i < N; i++) {
      const a = off + i / N * TAU;
      for (let rr = 380; rr >= 140; rr -= 40) { const x = cx + Math.cos(a) * rr * (.85 + .15 * Math.sin(i * 1.7)), z = cz + Math.sin(a) * rr; if (openGround(g, x, z, 200, 60)) { pts.push([x, z]); break; } }
    }
    if (pts.length >= 7) routes.push(measure({ pts, loop: true, cx, cz }));
  }
  return routes;
}
function measure(Rt) {
  Rt.cum = [0];
  const P = Rt.pts;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; Rt.cum.push(Rt.cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  Rt.len = Rt.cum[Rt.cum.length - 1];
  return Rt;
}
function pointAt(Rt, s) {
  const d = ((s % Rt.len) + Rt.len) % Rt.len, P = Rt.pts;
  for (let i = 0; i < Rt.cum.length - 1; i++) if (d <= Rt.cum[i + 1]) {
    const a = P[i], b = P[(i + 1) % P.length], k = (d - Rt.cum[i]) / Math.max(1e-6, Rt.cum[i + 1] - Rt.cum[i]);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  return P[0];
}

function registerKnight() {
  if (ETYPES.giant_knight) return;
  // base stats at level 1, scaled to level 70 by pacing.js (round 28): about 600,000 HP (a level-70 hero's Normal weapon needs ~100 s of clean hits) and blows that fell her in a few strokes (lethal() below sets the floor).
  // height/hy here only place the damage numbers and hit sparks (at its legs, where V reaches); the body is 18.5 m.
  ETYPES.giant_knight = { hp: 960, dmg: 100, speed: KNIGHT.chase, range: KNIGHT.sweepR, windup: 1.75, lunge: 0, radius: 3, recover: 2, color: '#3b322d', height: 7, hy: 3,
    splash: ['#ffffff', '#6fe8cc', '#d8cdb0'], make: makeDeadKnight, animate: animateDeadKnight, expMul: 50, heavy: true, noStagger: true, boss: true, aggro: 0 }; // its battle theme: audio.js themeOf makes one from the giants' family
}

// ------------------------------------------------------------------ manager: g.knights
export class Knights {
  constructor(g, n = KNIGHT.count) {
    this.g = g; this.live = []; this.warned = new Set(); this.acc = 0;
    registerKnight();
    g.enemyClass = g.enemyClass || {}; g.enemyClass.giant_knight = Knight;
    try { this.routes = planRoutes(g, n); } catch (e) { console.warn('knights', e); this.routes = []; }
    const R = rng(911); this.state = this.routes.map((Rt) => { const s = R() * Rt.len; return { s, s0: s }; });
  }
  resync(e) { // after a fight, it walks on from the nearest point of its loop
    const Rt = this.routes[e.kid], st = this.state[e.kid]; if (!Rt || !st) return;
    let best = st.s, bd = Infinity;
    for (let s = 0; s < Rt.len; s += 8) { const [x, z] = pointAt(Rt, s); const d = Math.hypot(x - e.pos.x, z - e.pos.z); if (d < bd) { bd = d; best = s; } }
    st.s = best;
  }
  update(dt) {
    const g = this.g, p = g.player;
    if (!p || g.state !== 'play') return;
    // they walk on even while nobody watches
    this.routes.forEach((Rt, i) => { if (!this.live[i]) this.state[i].s = MOB_RULES ? this.state[i].s0 + KNIGHT.walk * worldSeconds(g) : this.state[i].s + KNIGHT.walk * dt; }); // (online: where by the world clock)
    // the follow camera steps back to take in a colossus close by (main.js cameraInput reads g.camWide)
    let wide = 1;
    for (const e of this.live) if (e && !e.dead) { const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); wide = Math.max(wide, e.engaged ? (d < 60 ? 2.1 : 1) : 1 + .8 * cl(1 - (d - 25) / 45)); }
    g.camWide = g.world.realm ? 1 : wide;
    this.acc += dt; if (this.acc < .5) return; this.acc = 0;
    const realm = !!g.world.realm, early = g.story?.ch === 'prologue';
    this.routes.forEach((Rt, i) => {
      const e = this.live[i];
      if (e) {
        if (e.dead) { this.live[i] = null; return; }
        const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        if (realm || (d > KNIGHT.dropR && !e.engaged)) { e.dispose(); g.enemies = g.enemies.filter((q) => q !== e); this.live[i] = null; return; }
        if (d < KNIGHT.seenR) this.seen(i, e);
        return;
      }
      if (realm || early || g.cutscene || (g.flags['knight_' + i] || 0) > (g.time || 0)) return;
      const [x, z] = pointAt(Rt, this.state[i].s);
      if (Math.hypot(x - p.pos.x, z - p.pos.z) > KNIGHT.spawnR) return;
      const [nx, nz] = pointAt(Rt, this.state[i].s + 10);
      this.live[i] = g.spawnEnemy('giant_knight', x, z, { level: KNIGHT.level, mgr: this, kid: i, facing: Math.atan2(nx - x, nz - z) });
      if (MOB_RULES) this.live[i].netId = 'kn:' + i; // (BETA ONLINE: the same knight on every page, online/authority.js)
    });
  }
  // seen: it goes on the map (where she last saw it, for a while) and the first sighting is named
  seen(i, e) {
    const g = this.g, id = 'knight_' + i;
    g.hiddenMarks = (g.hiddenMarks || []).filter((m) => m.id !== id);
    g.hiddenMarks.push({ id, kind: 'giant', x: e.pos.x, z: e.pos.z, name: t(KNIGHT.name), until: (g.time || 0) + 240, known: true });
    const p = g.player, ui = g.ui || {}, free = !g.cutscene && !g.inCombat?.() && !g.storyFight && !ui.talking && !ui.modal && !(ui.speaker && ui.speaker !== 'none') && !e.engaged;
    if (!g.flags.knightSeen && !this.busy && free && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 140) this.reveal(e);
  }
  // the first one she ever sees: the camera pulls back to take it in as it walks, and it is named
  async reveal(e) {
    const g = this.g, S = g.S, p = g.player;
    g.flags.knightSeen = 1;
    const note = () => S?.toast?.(t(L('הוא לא נוגע במי שלא נוגע בו. אבל מי שתוקף אותו נהרג ממכה אחת.', 'It harms none who leave it be. Strike it, and a single blow from it kills you.')), 6500);
    if (!S?.camTo || !S.wait) { note(); return; }
    this.busy = true; const prev = g.cutscene; g.cutscene = true;
    try {
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      const cx = p.pos.x - ux * 16 - uz * 10, cz = p.pos.z - uz * 16 + ux * 10, cy = Math.max(g.world.ground(cx, cz), p.pos.y) + 6 + d * .08;
      S.camTo(S.V3(cx, cy, cz), S.V3(e.pos.x, e.pos.y + 10, e.pos.z), 1.2);
      sfx('rumble', null, { vol: .8 }); audio.sfxPlay('discover');
      await S.wait(1.3);
      S.card?.(L('ענק משוטט · רמה 70', 'A roaming giant · Level 70'), KNIGHT.name);
      await S.wait(3.2);
      S.camFollow(2.2);
      await S.wait(.8);
    } finally { g.cutscene = prev; this.busy = false; }
    note();
  }
}
// debug: g.knights.near() brings the nearest knight's walk to her (used by the screenshot checks)
Knights.prototype.near = function (i = 0, ahead = 40) {
  const g = this.g, p = g.player, Rt = this.routes[i]; if (!Rt || !p) return null;
  this.live[i]?.dispose(); g.enemies = g.enemies.filter((q) => q !== this.live[i]); this.live[i] = null;
  const x = p.pos.x + Math.sin(p.facing) * ahead, z = p.pos.z + Math.cos(p.facing) * ahead;
  this.live[i] = g.spawnEnemy('giant_knight', x, z, { level: KNIGHT.level, mgr: this, kid: i, facing: p.facing + Math.PI });
  if (MOB_RULES) this.live[i].netId = 'kn:' + i;
  return this.live[i];
};
