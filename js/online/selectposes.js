// BETA ONLINE (Roy 27.10 09:19): how the online heroes stand when they are only being looked at, not played: the creator's
// hero, and (stage 2) the heroes in the temple of the character select. Online only, opt-in: these lie over a rig after
// animateRig has posed it (heroes.js settle), with the game's own arm IK (models.js armIK / aimHand), and change nothing
// in models.js, so the hero in the world and the campaign's V are untouched (the next animateRig frame puts every arm back).
//
// The creator (stage 1): the hero faces the one making it (creator.js: yaw 0) and holds the weapon low, at rest, the way one
// stands for a while: a sword or an axe hangs point-down in the right hand beside the leg, a little forward and out from it;
// a spear (or any long weapon) is held low at the right side, its point lowered toward the ground ahead and a little out,
// the butt behind the hip. The other hand hangs loose at the side. Both breathe with the body (r.phase).
import * as THREE from '../three.module.min.js';
import { armIK, aimHand, animateRig, legIK, stowWeapons } from '../models.js';

const _h = new THREE.Vector3(), _d = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, 1);
const long = (r) => ['polearm', 'twohand', 'spear'].includes(r.style);
const longW = (r, W) => ['polearm', 'spear'].includes(W?.userData?.style || r.style); // (a spear or polearm: stands on its butt)

// standing at rest whatever the weapon: the rig is animated as if it held a one-handed weapon (st.style 'blade': the
// hero's own standing bearing, models.js poiseV, weight on one leg), not the spear's fighting stance (hips and chest turned
// side-on, the head turned back to the front), so it stands square to the one looking at it
const REST = { moving: false, calm: true, style: 'blade' };
export function rest(r, frames = 1, dt = 1 / 60) {
  for (let i = 0; i < frames; i++) animateRig(r, dt, REST);
  return restPose(r);
}
// a point of the weapon (weapon-local z) and its line, in the rig's own space (root-local: the ground is y = 0, the hero
// faces +z), from the pose as it is now
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _z = new THREE.Vector3();
function along(r, W, z, out) {
  r.root.updateWorldMatrix(true, true); _m.copy(r.root.matrixWorld).invert();
  return out.set(0, 0, z).applyMatrix4(W.matrixWorld).applyMatrix4(_m);
}
function lineDir(r, W, out) { along(r, W, 0, _p); return along(r, W, 1, out).sub(_p).normalize(); }
const CLEAR = .1; // how far a lowered point stays off the ground (m)

// the creator's rest: the weapon lowered (k blends, 1 = all the way)
export function restPose(r, k = 1) {
  const W = r.weaponR, br = Math.sin((r.phase || 0) * .6);
  // the free (left) hand: loose at the side, a little forward, breathing
  armIK(r, 'L', _l.set(-.31 - br * .004, -.05, .06), k);
  aimHand(r, 'L', _d.set(-.12, -1, .12).normalize(), k);
  if (!W || W.visible === false) { armIK(r, 'R', _h.set(.31 + br * .004, -.05, .06), k); aimHand(r, 'R', _d.set(.12, -1, .12).normalize(), k); return r; }
  lowR(r, k, br);
  return r;
}
// the right hand holding its weapon low (restPose; the select's leaning hero): k blends, the spear's slide in the hand with it
function lowR(r, k = 1, br = 0) {
  const W = r.weaponR; if (!W) return;
  const g0 = r.gripZ ?? W.position.z; W.position.z = g0; // (where the hand holds it, as equipWeapon set it; the spear below slides it)
  if (long(r)) { // a long weapon is far too long to hold point-down: it stands on its butt beside the right foot, the hand round it at
    // the hip, the shaft leaning a little out and back, as one leans on a spear standing at ease
    armIK(r, 'R', _h.set(.3, .1 + br * .004, .09), k);
    aimHand(r, 'R', _d.set(.12, 1, -.1).normalize(), k);
    // slide it in the hand until the butt rests on the ground
    const U = W.userData, butt = U.butt ?? -.5, P0 = along(r, W, 0, new THREE.Vector3()), D = lineDir(r, W, _z);
    if (D.y > .3) W.position.z += ((.01 - P0.y) / D.y - butt) * k;
    return;
  }
  const axe = isAxe(r, W);
  // a sword point-down beside the right leg, a little forward and out; an axe by the end of its haft, the head down beside the knee
  armIK(r, 'R', _h.set(.315, (axe ? -.01 : .0) + br * .004, axe ? .13 : .12), k);
  // ... its point never on (or through) the ground: tipped further forward until it clears it
  const tip = W.userData.tip || 1;
  for (let f = axe ? .34 : .2, i = 0; i < 16; i++, f += .08) {
    // (Roy 27.10: "if you choose the axe, it mirrors its look on its own": with no roll given, aimHand picks the hand's roll
    // by how steep the line is (models.js: past .92 straight down it switches to another up), and the breathing and this
    // search for a clear point tipped the axe across that line now and then, so the head flipped from one side to the
    // other. The roll is fixed instead: the weapon's +x (an axe's bit) turned forward, toward the one looking at it.)
    _d.set(.16, -1, f).normalize();
    aimHand(r, 'R', _d, k, _u.crossVectors(_d, FWD));
    if (along(r, W, tip, _p).y >= CLEAR * k) break;
  }
}
const isAxe = (r, W) => /axe|labrys|sagaris|hammer|maul|club/.test((W === r.weaponR ? r.weaponId : '') || W?.userData?.weapon || '');

// =====================================================================================================================
// The character select (stage 2, Roy 27.10 09:19): the heroes in the temple do not stand holding their weapons up. Each
// takes one pose of five, drawn at random each time the screen opens (Roy 27.10: something else every visit, whoever the
// hero; neighbours never the same; ?selpose=lean,cross,back,play,ready forces them by place, for tests and pictures):
//   lean   a shoulder against the column on its left, the legs crossed at the ankle, a thumb in the belt, the weapon hanging
//          loose in the other hand (a spear standing on its butt);
//   cross  the arms crossed, the weapon planted in the ground beside it (a blade point-down in the floor, an axe or a
//          hammer on its head, a spear on its butt; a pair of blades one on each side);
//   back   the hands clasped behind the back, the weapon slung on the back (models.js stowWeapons, as in town);
//   play   playing with it: a sword (or a pair) twirled round in the hand, then rested on the shoulder; an axe or a hammer
//          tossed up end over end and caught; a spear or any long weapon tossed up and caught standing;
//   ready  already in the fighting stance (the game's own), weapon up.
// Chosen, a hero leaves the pose for the fighting stance (the game's own, animateRig out of calm) over TRANS seconds, never at
// once: a planted weapon is reached for, pulled out and brought up; one on the back is drawn over the shoulder; a player
// stops playing and drops into guard. No longer chosen, the same backwards (the weapon is put back where it was). Every
// pose breathes (the rig's own breath) and shifts its weight a little. The poses lie over animateRig with weights (armIK,
// aimHand, legIK with k), so any moment between two poses is a blend of both.
export const KINDS = ['lean', 'cross', 'back', 'play', 'ready'];
const TRANS = .9, GRAB = .42; // the change to and from the stance (s); the moment (s) the hand closes on a planted or slung weapon
const COMBAT = { moving: false, calm: false };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const mix = (o, key, v, k) => { o[key] += (v - o[key]) * k; };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const param = (k) => { try { return new URLSearchParams(location.search).get(k); } catch { return null; } };
// the poses of the n places for one visit to the select (Roy 27.10: something else every time the screen opens, whoever the
// hero is): each drawn at random, never the same as the place beside it; ?selpose=... forces them by place
export function visitKinds(n, rnd = Math.random) {
  const f = (param('selpose') || '').split(',').filter((k) => KINDS.includes(k));
  if (f.length) return Array.from({ length: n }, (_, i) => f[i % f.length]);
  const out = [];
  for (let i = 0; i < n; i++) { const pool = KINDS.filter((k) => k !== out[i - 1]); out.push(pool[Math.floor(rnd() * pool.length) % pool.length]); }
  return out;
}
// give a rig its pose (once, when it is made)
export function initSelectPose(r, { id = '', slot = 0, kind } = {}) {
  const h = hash(id + ':t');
  r._sp = { kind: kind || visitKinds(slot + 1)[slot], s: null, want: 0, t: (h % 1000) / 1000 * 7, held: null, grab: null, off: false };
  r._sp.base = inHands(r).map((w) => ({ W: w.W, pos: w.W.position.clone(), q: w.W.quaternion.clone() })); // (as held: play and lean move it about in the hand)
  const t = +param('selposet'); if (Number.isFinite(t) && param('selposet') != null) r._sp.t = t, r._sp.fixedT = true;
  return r._sp;
}

// ---- the weapons a pose takes out of the hands: [{ side, W, H }]
function inHands(r) {
  const out = [];
  if (r.weaponR && r.weaponR.visible !== false) out.push({ side: 'R', W: r.weaponR, H: r.handR });
  if (r.style === 'dual' && r.weaponL && r.weaponL.visible !== false) out.push({ side: 'L', W: r.weaponL, H: r.handL });
  return out;
}
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _mm = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
// a quaternion turning +z onto d the way aimHand turns a hand (so a hand reaching for it closes round it as it lies)
function quatAlong(d, out) {
  const z = _v.copy(d).normalize(), u = Math.abs(z.y) > .92 ? _v2.set(0, 0, -1) : _v2.set(0, 1, 0);
  const x = _v3.crossVectors(u, z).normalize(), y = u.crossVectors(z, x);
  return out.setFromRotationMatrix(_mm.makeBasis(x, y, z));
}
// where a weapon stands planted (cross): in the rig's own frame (r.body's parent: the ground y = 0, the right side +x, as in
// the torso's space), beside the right foot (a pair: one each side); gz: the weapon-local point the hand closes on
function plant(r, w) {
  const U = w.W.userData, sx = w.side === 'L' ? -1 : 1, tip = U.tip || 1, butt = U.butt ?? -.3;
  const at = new THREE.Vector3(sx * .45, 0, .12), d = new THREE.Vector3(), p = new THREE.Vector3();
  if (longW(r, w.W)) { // on its butt, upright, leaning a little out
    d.set(sx * .06, 1, -.04).normalize(); p.copy(at).addScaledVector(d, -butt);
    return { p, q: quatAlong(d, new THREE.Quaternion()), d, gz: (1.05 - p.y) / d.y };
  }
  const heavy = isAxe(r, w.W);
  if (heavy) at.x = sx * .38; // (an axe's haft leans out, clear of the body, so it reads)
  d.set(sx * (heavy ? -.32 : .08), -1, heavy ? .12 : .06).normalize(); // point (or head) down, in the floor
  at.y = heavy ? .03 : -.02; p.copy(at).addScaledVector(d, -tip);
  const g = w === null ? 0 : (w.side === 'R' ? r.gripZ || 0 : 0);
  return { p, q: quatAlong(d, new THREE.Quaternion()), d, gz: -g };
}
// take the weapons out of the hands (cross: planted; back: slung) or give them back
function release(r, P) {
  if (P.off) return; P.off = true;
  const ws = inHands(r);
  P.held = ws.map((w) => ({ ...w, pos: w.W.position.clone(), q: w.W.quaternion.clone() }));
  if (P.kind === 'back') {
    stowWeapons(r, true);
    // where each hand will reach for it: its grip, in the torso's space (the slung weapon rides on the torso)
    r.root.updateWorldMatrix(true, true); _mm.copy(r.torso.matrixWorld).invert();
    P.grab = P.held.map((w) => ({ side: w.side, space: 'torso', gz: -w.pos.z,
      p: new THREE.Vector3(0, 0, -w.pos.z).applyMatrix4(w.W.matrixWorld).applyMatrix4(_mm),
      d: new THREE.Vector3(0, 0, 1).transformDirection(w.W.matrixWorld).transformDirection(_mm) }));
  } else {
    const F = r.body.parent;
    P.grab = P.held.map((w) => { const pl = plant(r, w); F.add(w.W); w.W.position.copy(pl.p); w.W.quaternion.copy(pl.q); return { side: w.side, space: 'rig', ...pl }; });
  }
}
function take(r, P) {
  if (!P.off) return; P.off = false;
  if (P.kind === 'back') stowWeapons(r, false);
  else for (const w of P.held || []) { w.H.add(w.W); w.W.quaternion.copy(w.q); }
  // the hand closes where it reached (the grip point), then the weapon slides to where it is held (spears: lower down the shaft)
  for (const w of P.held || []) { const g = P.grab?.find((x) => x.side === w.side); w.W.position.set(w.pos.x, w.pos.y, g ? -g.gz : w.pos.z); }
}
// a grab point in the torso's space now
function grabNow(r, g, p, d) {
  if (g.space === 'torso') { p.copy(g.p); d.copy(g.d); return; }
  r.root.updateWorldMatrix(true, true); _mm.copy(r.torso.matrixWorld).invert();
  const F = r.body.parent.matrixWorld;
  p.copy(g.p).addScaledVector(g.d, g.gz).applyMatrix4(F).applyMatrix4(_mm);
  d.copy(g.d).transformDirection(F).transformDirection(_mm);
}

// ---- the poses (k: how much of the pose lies over the stance under it; t: the pose's own clock, s)
function standLegs(r, k, L, R, hipY = .89) {
  mix(r.hip.position, 'y', hipY, k);
  const fy = .1 - (r.hip.position.y - .02) - r.body.position.y, hz = r.hip.position.z;
  legIK(r, 'L', fy, L[0] - hz, L[1], k); legIK(r, 'R', fy, R[0] - hz, R[1], k);
}
function square(r, k, tx = 0) { // hips and chest square to the front (the spear's stance turns them side-on)
  mix(r.hip.rotation, 'y', 0, k); mix(r.torso.rotation, 'y', 0, k); mix(r.torso.rotation, 'x', tx, k); mix(r.head.rotation, 'y', 0, k);
}
const POSES = {
  lean(r, k, t, br) { // against the column on its left
    const a = .2, sw = Math.sin(t * .5) * .006;
    square(r, k, -.02);
    mix(r.body.position, 'x', -.02, k); mix(r.body.rotation, 'z', a + sw, k);
    mix(r.torso.rotation, 'z', -.07, k); mix(r.head.rotation, 'z', -.1, k); mix(r.head.rotation, 'y', -.18 + Math.sin(t * .23) * .12, k);
    standLegs(r, k, [0, -.04], [.1, -.2]); // the right leg crossed over in front of the left
    armIK(r, 'L', _l.set(-.17, -.01 + br * .004, .16), k); aimHand(r, 'L', _d.set(.45, -.75, .35).normalize(), k); // a thumb in the belt
    if (r.weaponR && !r._stowed) lowR(r, k, br); else { armIK(r, 'R', _h.set(.31, -.05, .06), k); aimHand(r, 'R', _d.set(.12, -1, .12).normalize(), k); }
    if (r.style === 'dual' && r.weaponL) { armIK(r, 'L', _l.set(-.3, -.02, .12), k); aimHand(r, 'L', _d.set(-.16, -1, .22).normalize(), k); }
  },
  cross(r, k, t, br) { // the arms crossed, feet apart
    const sw = Math.sin(t * .45) * .012;
    square(r, k, -.06);
    mix(r.body.position, 'x', sw, k); mix(r.body.rotation, 'z', 0, k); mix(r.head.rotation, 'x', -.07, k); mix(r.head.rotation, 'z', .05, k);
    standLegs(r, k, [.02, -.13], [-.01, .12]);
    armIK(r, 'R', _h.set(-.14, .3 + br * .006, .21), k, _v.set(1, -.5, .35)); aimHand(r, 'R', _d.set(-1, .15, -.25).normalize(), k);
    armIK(r, 'L', _l.set(.13, .26 + br * .006, .19), k, _v.set(-1, -.5, .35)); aimHand(r, 'L', _d.set(1, .1, -.2).normalize(), k);
  },
  back(r, k, t, br) { // the hands clasped behind the back, the chest out, looking round now and then
    square(r, k, -.09);
    mix(r.body.position, 'x', 0, k); mix(r.body.rotation, 'z', Math.sin(t * .4) * .01, k);
    const look = Math.sin(t * .31) * Math.sin(t * .17); mix(r.head.rotation, 'y', look * .35, k); mix(r.head.rotation, 'x', -.04, k);
    standLegs(r, k, [.0, -.06], [.0, .06]);
    armIK(r, 'R', _h.set(.07, -.03 + br * .004, -.21), k); aimHand(r, 'R', _d.set(-.6, -.6, -.3).normalize(), k);
    armIK(r, 'L', _l.set(-.06, -.01 + br * .004, -.22), k); aimHand(r, 'L', _d.set(.6, -.6, -.3).normalize(), k);
  },
  play(r, k, t, br) {
    square(r, k, -.03);
    mix(r.body.position, 'x', 0, k); mix(r.body.rotation, 'z', 0, k);
    standLegs(r, k, [.06, -.1], [-.02, .1]);
    const ws = inHands(r);
    if (!ws.length) return POSES.cross(r, k, t, br);
    const style = r.style, W = r.weaponR;
    if (style === 'blade' && !isAxe(r, W) || style === 'dual') return twirl(r, k, t, br, style === 'dual');
    return toss(r, k, t, br, longW(r, W));
  },
};
// a sword (or a pair) twirled in the hand, two turns, in a plane beside the body tipped a little out; between, resting on the
// shoulder
function twirl(r, k, t, br, dual) {
  const C = 3.6, f = (t % C) / 1.5, on = f < 1 ? Math.min(1, f * 6, (1 - f) * 6) : 0, th = -.6 + (f < 1 ? ease(f) * Math.PI * 4 : 0);
  mix(r.head.rotation, 'x', .12 * on, k); mix(r.head.rotation, 'y', -.15 * on, k);
  for (const [side, sx] of dual ? [['R', 1], ['L', -1]] : [['R', 1]]) {
    const a = th + (sx < 0 ? Math.PI : 0) * on;
    const hx = sx * (.27 + .04 * on), hy = .26 - .06 * on + br * .004, hz = .16 + .12 * on;
    armIK(r, side, (sx > 0 ? _h : _l).set(hx, hy, hz), k);
    aimHand(r, side, _d.set(sx * (.12 + .2 * on), Math.cos(a), Math.sin(a)).normalize(), k);
  }
  if (!dual) { armIK(r, 'L', _l.set(-.2, .02, .14), k); aimHand(r, 'L', _d.set(.4, -.7, .4).normalize(), k); } // the other hand on the hip
}
// tossed up and caught: an axe or a hammer end over end, a long weapon standing (a spear spun about its shaft as it goes up)
function toss(r, k, t, br, tall) {
  const W = r.weaponR, U = W.userData, C = 3.8, c = t % C;
  const fl = clamp01((c - .45) / .75), up = c > .45 && c < 1.2 ? 4 * fl * (1 - fl) : 0, ready = ease(Math.min(1, c / .35)) * (1 - ease((c - 1.3) / .4));
  armIK(r, 'L', _l.set(-.2, .02, .14), k); aimHand(r, 'L', _d.set(.4, -.7, .4).normalize(), k); // the other hand on the hip
  mix(r.head.rotation, 'x', -.28 * up - .05 * ready, k);
  if (tall) { // the spear stands at rest (lowR); lifted, tossed up a hand's breadth or two and caught
    lowR(r, k, br);
    mix(r.elbowR.rotation, 'x', r.elbowR.rotation.x - .35 * ready, k);
    if (up > 0) { lift(r, W, .5 * up * k, 0); W.rotateZ(fl * Math.PI * 4 * k); W.rotateX(Math.sin(fl * Math.PI * 2) * .06 * k); }
    return;
  }
  // an axe: resting on the shoulder; brought forward, tossed, a whole turn end over end about its middle, caught
  const sh = 1 - ready;
  armIK(r, 'R', _h.set(.27 + .03 * ready, .26 - .05 * ready + .06 * up, .12 + .14 * ready), k);
  aimHand(r, 'R', _d.set(.05 + .1 * ready, .55 + .3 * ready, -.85 * sh + .45 * ready).normalize(), k);
  if (up > 0) lift(r, W, .6 * up * k, fl * Math.PI * 2 * k, (U.tip || 1) * .5);
}
// a weapon in the hand moved up (rig space) by h and turned end over end by a about its point at weapon-local z = m
function lift(r, W, h, a, m = 0) {
  const H = W.parent; H.updateWorldMatrix(true, false); _mm.copy(H.matrixWorld).invert();
  r.root.updateWorldMatrix(true, false);
  const up = _v.set(0, 1, 0).transformDirection(r.root.matrixWorld).transformDirection(_mm); // the world's up, in the hand's space
  if (a) { const c0 = _v2.set(0, 0, m).applyQuaternion(W.quaternion); W.rotateX(a); const c1 = _v3.set(0, 0, m).applyQuaternion(W.quaternion); W.position.add(c0).sub(c1); }
  W.position.addScaledVector(up, h);
}

// one step of a hero on the select: dt seconds; chosen: whether it is the chosen one; still: no motion (the pose at its
// clock as it is, a change of choice taken at once)
export function selectPose(r, dt, chosen, { still = false } = {}) {
  const P = r._sp; if (!P) return r;
  P.want = chosen ? 1 : 0;
  if (still || P.s == null) P.s = P.want; else P.s = clamp01(P.s + Math.sign(P.want - P.s) * dt / TRANS);
  if (!still && !P.fixedT) P.t += dt;
  return poseAt(r, P.s, still ? 40 : Math.max(1, Math.round(dt * 30)), still ? 1 / 60 : dt / Math.max(1, Math.round(dt * 30)));
}
// the hero at s (0 the pose, 1 the stance), after `steps` steps of the game's animation
export function poseAt(r, s, steps = 1, dt = 1 / 60) {
  const P = r._sp; P.s = s;
  const reach = P.kind === 'cross' || P.kind === 'back';
  if (reach) { if (s < GRAB) release(r, P); else take(r, P); }
  if (P.kind !== 'cross' && P.kind !== 'back' && P.off) take(r, P);
  if (!P.off && (P.kind === 'play' || P.kind === 'lean')) for (const b of P.base || []) if (b.W.parent) { b.W.position.copy(b.pos); b.W.quaternion.copy(b.q); } // (last frame's toss or slide off)
  // the state under the pose: at rest, or (on the way to it, and chosen) the fighting stance
  for (let i = 0; i < steps; i++) animateRig(r, dt, s > 0 || P.kind === 'ready' ? COMBAT : REST);
  if (P.off && P.kind === 'cross') for (const [i, w] of (P.held || []).entries()) { w.W.position.copy(P.grab[i].p); w.W.quaternion.copy(P.grab[i].q); } // (planted: the animation may have moved it)
  const br = Math.sin((r.phase || 0) * .6), wb = 1 - ease(s), pose = POSES[P.kind];
  if (pose && wb > .001) pose(r, wb, P.t, br);
  if (!reach || !P.grab) return r;
  // the hands that reach: to the grip (s < GRAB: from the pose), then with it into the stance
  const u = s < GRAB ? ease(s / GRAB) : 1 - ease((s - GRAB) / (1 - GRAB));
  // a weapon planted low (an axe on its head) is out of reach standing: bend the knees and lean down to it
  let low = 0;
  for (const g of P.grab) if (g.space === 'rig') low = Math.max(low, .86 - (g.p.y + g.d.y * g.gz));
  const drop = Math.min(.36, Math.max(0, low)) * u;
  if (drop > .001) {
    r.hip.position.y -= drop; r.torso.rotation.x += drop * 1.1;
    const fy = .1 - (r.hip.position.y - .02) - r.body.position.y, hz = r.hip.position.z;
    legIK(r, 'L', fy, .02 - hz, r.legL.rotation.z, 1); legIK(r, 'R', fy, -.01 - hz + drop * .3, r.legR.rotation.z, 1);
  }
  for (const g of P.grab) {
    if (u <= .001) continue;
    grabNow(r, g, _p, _z);
    armIK(r, g.side, _p.clone().addScaledVector(_z, 0), u); aimHand(r, g.side, _z, u);
  }
  if (s >= GRAB) for (const w of P.held || []) { const g = P.grab.find((x) => x.side === w.side); if (g) w.W.position.z = -g.gz + (w.pos.z + g.gz) * ease((s - GRAB) / (1 - GRAB)); }
  return r;
}
export const poseOf = (r) => r?._sp ? { kind: r._sp.kind, s: r._sp.s, off: r._sp.off, t: r._sp.t } : null;
