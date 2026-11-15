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
import { wingFlex } from '../wingflex.js';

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
  if (bowInL(r)) { // a bow in the left hand: it hangs at the left side, the right hand empty at the right
    armIK(r, 'R', _h.set(.31 + br * .004, -.05, .06), k); aimHand(r, 'R', _d.set(.12, -1, .12).normalize(), k);
    armIK(r, 'L', _l.set(-.28 - br * .004, .1, .24), k); aimHand(r, 'L', _d.set(.03, .97, .22).normalize(), k, _u.crossVectors(_d, FWD));
    return;
  }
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
// Chosen, a hero leaves the pose for the stance (pose170: her stance at ease, CHOSEN below; was the fighting one) over TRANS seconds, never at
// once: a planted weapon is reached for, pulled out and brought up; one on the back is drawn over the shoulder; a player
// stops playing and drops into guard. No longer chosen, the same backwards (the weapon is put back where it was). Every
// pose breathes (the rig's own breath) and shifts its weight a little. The poses lie over animateRig with weights (armIK,
// aimHand, legIK with k), so any moment between two poses is a blend of both.
export const KINDS = ['lean', 'cross', 'back', 'play', 'ready'];
const TRANS = .9, GRAB = .42; // the change to and from the stance (s); the moment (s) the hand closes on a planted or slung weapon
const COMBAT = { moving: false, calm: false };
// pose170 (Roy 14.11: "on the character select she also stands very strangely, not the way she should stand"): the chosen hero
// stood in the fighting stance (a spear's or a polearm's: hips and chest side-on, the feet staggered and bent). Chosen, she now
// stands as she stands at ease in the world, still and out of a fight (models.js calmStill: upright and square, the weapon in
// her hands, carried as the game carries it at rest). ?selstand=0: the fighting stance, as before.
const CHOSEN = /[?&]selstand=0\b/.test(typeof location < 'u' ? location.search : '') ? COMBAT : { moving: false, calm: true };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const mix = (o, key, v, k) => { o[key] += (v - o[key]) * k; };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const param = (k) => { try { return new URLSearchParams(location.search).get(k); } catch { return null; } };
// a bow held in the left hand (the right hand's weapon moved there)
const bowInL = (r) => !!(r._bowL && r.weaponR?.parent === r.handL);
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
  r._hoverK = SEL_HOVER; // (models.js hoverRig: the select's fliers float a little lower than in the world)
  r._sp.base = inHands(r).map((w) => ({ W: w.W, pos: w.W.position.clone(), q: w.W.quaternion.clone() })); // (as held: play and lean move it about in the hand)
  const t = +param('selposet'); if (Number.isFinite(t) && param('selposet') != null) r._sp.t = t, r._sp.fixedT = true;
  return r._sp;
}

// ---- the weapons a pose takes out of the hands: [{ side, W, H }]
function inHands(r) {
  const out = [];
  if (r.weaponR && r.weaponR.visible !== false) out.push(bowInL(r) ? { side: 'L', W: r.weaponR, H: r.handL } : { side: 'R', W: r.weaponR, H: r.handR });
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
    if (r.weaponR && !r._stowed && bowInL(r)) { lowR(r, k, br); armIK(r, 'R', _h.set(.17, -.01 + br * .004, .16), k); aimHand(r, 'R', _d.set(-.45, -.75, .35).normalize(), k); }
    else if (r.weaponR && !r._stowed) lowR(r, k, br); else { armIK(r, 'R', _h.set(.31, -.05, .06), k); aimHand(r, 'R', _d.set(.12, -1, .12).normalize(), k); }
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
    if (bowInL(r)) { lowR(r, k, br); armIK(r, 'R', _h.set(.2, .02, .14), k); aimHand(r, 'R', _d.set(-.4, -.7, .4).normalize(), k); return; }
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
  // (Roy 2.11: "spread wings against a wall look silly") a winged hero leaning on its column stands on its plinth, the wings
  // folded down its back (models.js hoverRig: r._ground); chosen, it leaves the column and takes to the air
  r._ground = P.kind === 'lean' && s < .5;
  // the state under the pose: at rest, or (on the way to it, and chosen) the fighting stance
  for (let i = 0; i < steps; i++) animateRig(r, dt, s > 0 ? CHOSEN : P.kind === 'ready' ? COMBAT : REST);
  if (P.off && P.kind === 'cross') for (const [i, w] of (P.held || []).entries()) { w.W.position.copy(P.grab[i].p); w.W.quaternion.copy(P.grab[i].q); } // (planted: the animation may have moved it)
  const br = Math.sin((r.phase || 0) * .6), wb = 1 - ease(s), pose = POSES[P.kind];
  if (pose && wb > .001) pose(r, wb, P.t, br);
  const fly = flyLegs(r, P); selectWings(r, P, fly); // (a winged hero is in the air: no standing legs, no kneeling for a low weapon)
  if (!reach || !P.grab) return r;
  // the hands that reach: to the grip (s < GRAB: from the pose), then with it into the stance
  const u = s < GRAB ? ease(s / GRAB) : 1 - ease((s - GRAB) / (1 - GRAB));
  // a weapon planted low (an axe on its head) is out of reach standing: bend the knees and lean down to it
  let low = 0;
  for (const g of P.grab) if (g.space === 'rig') low = Math.max(low, .86 - (g.p.y + g.d.y * g.gz));
  const drop = Math.min(.36, Math.max(0, low)) * u * (1 - fly);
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
// STAFF thread (Roy 31.10, "winged characters on the select fly"): a hero wearing flight wings is lifted by the game's own
// hover (models.js hoverRig: the float, the bob and the wing beats, inside animateRig); the select's poses plant the feet,
// so here the legs are the flier's instead (one long, toe down, one bent, drifting out of step), weighted by how far up
// she is (r._hw). Returns that weight. Any winged hero, not only staff.
// Her wings on the select: raised behind her, half open, beating slowly (the idle of a hover), and never wider than her bay
// (SEL_WING.cap: a pair's drawn size, its level's growth included; the Seraph's great pair is brought down to it here
// only, the world draws it whole), so a neighbour is never covered.
// Roy 2.11 (round 4: "the wings still cover the hero beside it"): besides the cap, every pair is measured once over a whole
// stroke (its own life included) and drawn at the size whose widest moment reaches at most `half` metres either side of
// the hero's middle (sanctuary.js sets it from the bay: a bay less the half-width of the hero beside it), so no pair, at
// no point of its beat, crosses into the next bay's hero.
// (v5, Roy 2.11: "the folded wings must show on BOTH sides of her back"): leaning, the pair folds back and down along her
// back but not straight back (foldSweep a little under a right angle), so a folded wing's edge shows beside her on either side
// v5 (Roy's sheet): the Seraph (her harness marked userData.seraph) beats slower and fuller (seraphRate, seraphBeat), and
// now and then holds a revelation: the six wings spread wide and open, facing out, still, then back into the stroke (REVEAL)
export const SEL_WING = { cap: 1.45, sweep: .6, lift: .4, beat: .22, sweepBeat: .1, rate: 3.6, half: 1, foldSweep: .78, foldLift: -.46,
  seraphRate: .6, seraphBeat: 1.8, seraphLiftBeat: .5, seraphSweep: .36, seraphLift: .02, revSweep: .12, revLift: .06 };
export const SEL_HOVER = .74; // (v5, Roy 2.11: "lower the flight a bit"): the select's heroes float at this share of the game's height
export const REVEAL = { every: 15, from: 9.6, full: 10.8, hold: 13.2, end: 14.4 }; // (seconds into each cycle of the select's own time)
const revealAt = (t) => { const c = ((t + 3) % REVEAL.every + REVEAL.every) % REVEAL.every; return smooth(REVEAL.from, REVEAL.full, c) * (1 - smooth(REVEAL.hold, REVEAL.end, c)); };
const REDUCED = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
const isSeraph = (r) => !!r.wingMount?.userData.seraph;
// the pair at stroke phase ph with the revelation rev (0..1) mixed in by k (1: set outright)
function strokeAt(r, p, ph, rev, k = 1) {
  const sx = p.userData.wing, ser = isSeraph(r), bk = ser ? SEL_WING.seraphBeat : 1, b = Math.sin(ph) * (1 - rev);
  const sw = (ser ? SEL_WING.seraphSweep : SEL_WING.sweep) + b * SEL_WING.sweepBeat * bk, li = (ser ? SEL_WING.seraphLift : SEL_WING.lift) + b * SEL_WING.beat * (ser ? SEL_WING.seraphLiftBeat : 1); // (the Seraph's X spread flatter behind her, level, so it reads from the front)
  mix(p.rotation, 'y', sx * (sw + (SEL_WING.revSweep - sw) * rev), k); mix(p.rotation, 'z', sx * (li + (SEL_WING.revLift - li) * rev), k);
}
// the stroke: the wing highest at sin(phase) = 1; down it comes forward a little (sweep less), up it goes back. wingFlex
// (wingflex.js) adds the wing's own life on the same phase: the tip trailing, the feathers (the Seraph's blades) opening on
// the downstroke and closing on the upstroke. Under reduced motion the select draws them still (P.t does not run)
export const selPhase = (P, r) => (P?.t || 0) * SEL_WING.rate * (r && isSeraph(r) ? SEL_WING.seraphRate : 1);
const _wv = new THREE.Vector3(), _wi = new THREE.Matrix4();
// the widest the pair reaches from her middle (metres), the wings as they are now
function wingReach(r) {
  // (in the frame of the body the wings hang on: the pose under them, a lean or a flier's pitch, does not move the measure)
  const B = r.wingMount?.parent || r.root; r.root.updateMatrixWorld(true); _wi.copy(B.matrixWorld).invert(); let m = 0;
  for (const p of r.wings) p.traverse((o) => {
    if (!o.isMesh || o.userData.outline || !o.visible) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox;
    for (let k = 0; k < 8; k++) { _wv.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).applyMatrix4(_wi); m = Math.max(m, Math.abs(_wv.x)); }
  });
  return m;
}
export function selWingFit(r) {
  if (r._selFit) return r._selFit;
  const keep = r.wings.map((p) => [p.rotation.y, p.rotation.z]); let m = 0;
  for (let i = 0; i < (isSeraph(r) ? 14 : 12); i++) { // (the Seraph's revelation, spread wide, measured too)
    const ph = i / 12 * Math.PI * 2, rev = i >= 12 ? 1 : 0;
    for (const p of r.wings) { strokeAt(r, p, ph, rev); wingFlex(p, ph, 1 - rev * .8, rev * .3); }
    m = Math.max(m, wingReach(r));
  }
  r.wings.forEach((p, i) => { p.rotation.y = keep[i][0]; p.rotation.z = keep[i][1]; });
  return (r._selFit = { k: m > SEL_WING.half * .85 ? SEL_WING.half * .85 / m : 1, reach: m, half: SEL_WING.half });
}
function selectWings(r, P, w) {
  if (!r.wings?.length) return;
  const ph = selPhase(P, r), rev = isSeraph(r) && !REDUCED ? revealAt(P.t || 0) * w : 0;
  let fresh = false;
  for (const p of r.wings) {
    const s0 = p.userData.selS ??= p.scale.x, inner = Math.abs(p.children[0]?.scale.x || 1);
    if (!r._selFit) fresh = true;
    p.scale.setScalar(s0 * Math.min(1, SEL_WING.cap / (s0 * inner)) * (r._selFit?.k || 1));
  }
  if (fresh) { const k = selWingFit(r).k; for (const p of r.wings) p.scale.multiplyScalar(k); }
  for (const p of r.wings) {
    const sx = p.userData.wing;
    // standing (leaning on the column, r._ground): folded close down the back, swept straight back and tips low, so only
    // their edges show past her (Roy 2.11: "spread wings against a wall look silly"); the fold opens as she takes off
    if (r._ground || (r.wingFlight !== false && w < .99)) { const f = 1 - w; mix(p.rotation, 'y', sx * SEL_WING.foldSweep, f); mix(p.rotation, 'z', sx * SEL_WING.foldLift, f); }
    if (w < .01) { wingFlex(p, ph, 0, isSeraph(r) ? -.3 : 0); continue; } // (folded, the Seraph's X closes up too)
    strokeAt(r, p, ph, rev, w);
    wingFlex(p, ph, w * (1 - rev * .8), rev * .3 - (1 - w) * .3);
  }
}
export const isFlying = (r) => !!(r?.wings?.length && r.wingFlight !== false && (r._hw || 0) > .5);
function flyLegs(r, P) {
  const w = r.wings?.length && r.wingFlight !== false ? (r._hw || 0) : 0; if (w < .01) return 0;
  const d = (P.t || 0) * .9;
  mix(r.legL.rotation, 'x', .34 + Math.sin(d) * .05, w); mix(r.legR.rotation, 'x', -.24 + Math.sin(d + 1.9) * .06, w);
  if (r.kneeL) { mix(r.kneeL.rotation, 'x', .1 + Math.sin(d + 2.6) * .03, w); mix(r.kneeR.rotation, 'x', .62 + Math.sin(d + .7) * .05, w); }
  mix(r.legL.rotation, 'z', -.035, w); mix(r.legR.rotation, 'z', .05, w); mix(r.legL.rotation, 'y', 0, w); mix(r.legR.rotation, 'y', 0, w);
  return w;
}
export const poseOf = (r) => r?._sp ? { kind: r._sp.kind, s: r._sp.s, off: r._sp.off, t: r._sp.t, fly: isFlying(r) } : null;

// =====================================================================================================================
// The creator's idle (Roy 29.10: "In character creation, the hero you make shouldn't just stand there. I want her to move a
// bit, look around in all directions as if she's trying to figure out where she is, and play with the weapon she has and
// look at it, examining it"). Over the creator's rest (restPose) the hero lives through short acts, drawn one after the
// other at random with a pause of plain breathing between (never the same act twice running, so it never reads as a loop):
//   look      glances round in every direction, a little lost: far to one side, back over the other shoulder, up at the
//             columns, down at the step; the head leads, the chest follows; now and then a hand shading the eyes, a shuffle
//   shift     the weight from one leg to the other, a step in place with each foot
//   examine   the weapon lifted before the eyes and turned in the hand (the flat, then the edge), sighted along; the free hand
//             touches it (a sword's blade, an axe's bit), a spear held in both hands and sighted to its point
//   practice  a slow practice cut (a sword, an axe: from over the shoulder down across) or a thrust (a spear), then back
//   play      a sword twirled in the hand, an axe tossed end over end and caught, a spear tossed up spinning and caught
//             (the select's own play, selectposes twirl / toss)
// Roy 29.10: "keep the weapon and hand from ever passing in front of her face (hold it further out)": the weapon is examined
// out to her weapon side at chest height, the cut is raised out to the side and falls low across, the thrust stays at the chest,
// the free hand touches the blade low; no hand shades the eyes (tests/creator_idle.mjs measures the clearance, both bodies).
// Every act fades in and out of the rest, so a change of weapon or look (a new rig) goes on in the same act at the same
// moment, never a snap. calm (0..1) is lowered while the hero is turned by hand: the glances and steps fade, no new act
// starts, so it never fights the drag. soft (prefers-reduced-motion): only small glances and a gentle look at the weapon.
// The rig's root (its turn) is never touched. ?cidle=look,examine,... forces the acts in order (tests, pictures).
const ACTS = { look: [6.4, 8.2], shift: [3.2, 3.6], examine: [6.4, 7.4], practice: [3.4, 3.6], play: [3, 3.2] };
const SOFT_ACTS = ['look', 'examine'];
const smooth = (a, b, x) => ease((x - a) / (b - a));
export function idleState(seed = Math.random) {
  const f = (param('cidle') || '').split(',').filter((k) => ACTS[k]);
  return { t: 0, rnd: seed, act: null, a: 0, D: 0, wait: f.length ? .4 : .5, last: '', forced: f, fi: 0, g: { y: 0, x: 0, z: 0 }, gt: { y: 0, x: 0, z: 0 }, calm: 1, plan: null };
}
export const idleOf = (I) => I ? { act: I.act, a: +I.a.toFixed(2), t: +I.t.toFixed(2), calm: +I.calm.toFixed(2), gaze: +I.g.y.toFixed(2) } : null;
function nextAct(I, soft) {
  const f = I.forced.filter((k) => !soft || SOFT_ACTS.includes(k));
  if (f.length) return f[I.fi++ % f.length];
  // (Roy 2.11 08:10: "in character creation the hero must keep examining the weapon, all the time": examining is now most of
  // what she does, again and again (it may follow itself), broken now and then by playing with it or a practice cut; the
  // glances round and the shifts of weight are rare, short asides)
  const pool = (soft ? SOFT_ACTS : Object.keys(ACTS)).filter((k) => k === 'examine' || k !== I.last);
  const w = { look: .5, shift: .3, examine: 6, practice: 1.2, play: 1.4 }; let s = 0; for (const k of pool) s += w[k];
  let x = I.rnd() * s; for (const k of pool) { x -= w[k]; if (x <= 0) return k; } return pool[0];
}
// a plan for the act just begun: the glances of a look (each a direction and how long it is held), the side of a step
function planOf(I, kind) {
  const R = I.rnd, side = R() < .5 ? -1 : 1, P = { side };
  if (kind === 'look') {
    const far = [[1, -.05], [1.25, .06], [.55, -.32], [.4, .3], [.85, -.12], [.3, -.38]]; // (yaw, pitch: far, over the shoulder, up at the columns, down at the step)
    let sd = side; P.gl = []; // (side to side: one way, then the other; the first two far, so both sides are looked at)
    for (let t = .3, n = 0; n < 4; n++, sd = -sd) { const f = n < 2 ? far[[0, 1, 4][Math.floor(R() * 3)]] : far[Math.floor(R() * far.length)], h = 1.2 + R() * .7; P.gl.push({ t, y: f[0] * sd * (.85 + R() * .2), x: f[1], z: (R() - .5) * .22, h }); t += h; }
    P.step = R() < .5 ? 1 + Math.floor(R() * 2) : -1;
  }
  return P;
}
// the bones the idle moves besides the arms (restPose sets the arms whole each frame), as animateRig left them: put back
// before the next animateRig step, so its smoothing never feeds on the idle's own offsets
function undoIdle(r) { if (r._ciU) for (const [o, q, p] of r._ciU) { o.quaternion.copy(q); o.position.copy(p); } r._ciU = null; }
function keepIdle(r) { r._ciU = [r.head, r.torso, r.hip, r.body, r.legL, r.legR, r.kneeL, r.kneeR].filter(Boolean).map((o) => [o, o.quaternion.clone(), o.position.clone()]); }
// sample keyframes [[t, [hand], [dir]], ...] at time a: the hand (torso space) and the weapon's line, eased between keys
function keys(K, a, h, d) {
  let i = 0; while (i < K.length - 2 && a > K[i + 1][0]) i++;
  const [t0, h0, d0] = K[i], [t1, h1, d1] = K[i + 1], u = ease((a - t0) / Math.max(1e-3, t1 - t0));
  h.set(h0[0] + (h1[0] - h0[0]) * u, h0[1] + (h1[1] - h0[1]) * u, h0[2] + (h1[2] - h0[2]) * u);
  d.set(d0[0] + (d1[0] - d0[0]) * u, d0[1] + (d1[1] - d0[1]) * u, d0[2] + (d1[2] - d0[2]) * u).normalize();
}
// a point of a weapon (weapon-local z) in the torso's space
const _ti = new THREE.Matrix4();
function onWeapon(r, W, z, out) { r.root.updateWorldMatrix(true, true); _ti.copy(r.torso.matrixWorld).invert(); return out.set(0, 0, z).applyMatrix4(W.matrixWorld).applyMatrix4(_ti); }
// the free (left) hand closes on (or touches) a point of the weapon
function leftTo(r, W, z, k, dir) { if (k < .001) return; onWeapon(r, W, z, _p); armIK(r, 'L', _p, k); aimHand(r, 'L', dir || lineDir(r, W, _z), k); }
// a hand's up vector turned by roll about the line d (the weapon turned in the hand)
function rollUp(d, roll, out) { const a = _v.set(0, 1, 0).addScaledVector(d, -d.y).normalize(); if (a.lengthSq() < 1e-6) a.set(1, 0, 0); const b = _v2.crossVectors(d, a); return out.copy(a).multiplyScalar(Math.cos(roll)).addScaledVector(b, Math.sin(roll)); }
const _ih = new THREE.Vector3(), _id = new THREE.Vector3(), _iu = new THREE.Vector3();
const ACT = {
  look(r, I, a, k, P) { // the glances (the gaze itself is laid on in creatorIdle); a shuffle (no hand shading the eyes: Roy 29.10, nothing before her face)
    let gl = null; for (const g of P.gl) if (a >= g.t) gl = g;
    const end = P.gl.at(-1); if (gl && a < end.t + end.h) { I.gt.y = gl.y; I.gt.x = gl.x; I.gt.z = gl.z; } else { I.gt.y = 0; I.gt.x = 0; I.gt.z = 0; }
    if (P.step >= 0) { const g = P.gl[P.step]; step(r, I, (a - g.t - .2) / .9, g.y > 0 ? 'R' : 'L', k * I.calm); }
  },
  shift(r, I, a, k, P) {
    const s = P.side, u1 = (a - .35) / 1.1, u2 = (a - 1.75) / 1.1;
    step(r, I, u1, s > 0 ? 'R' : 'L', k * I.calm); step(r, I, u2, s > 0 ? 'L' : 'R', k * I.calm);
    I.gt.y = Math.sin(a * 1.3) * .2 * s; I.gt.x = .12;
  },
  examine(r, I, a, k, P, kind) {
    const W = r.weaponR, D = I.D; if (!W) return;
    const g0 = r.gripZ ?? 0, tip = W.userData.tip || 1;
    if (kind === 'spear') { // in both hands across the body, the point up and ahead; turned about the shaft, sighted to the point
      W.position.z += (g0 - W.position.z) * k;
      keys([[0, [.3, .1, .09], [.12, 1, -.1]], [1, [.34, .24, .26], [.16, .55, .82]], [3, [.33, .27, .27], [.1, .66, .74]], [4.2, [.35, .24, .25], [.24, .4, .88]], [D - 1, [.34, .24, .26], [.16, .55, .82]], [D, [.3, .1, .09], [.12, 1, -.1]]], a, _ih, _id);
      armIK(r, 'R', _ih, k); aimHand(r, 'R', _id, k, rollUp(_id, Math.sin(a * 1.6) * 1.1 * smooth(1, 2, a), _iu));
      leftTo(r, W, .28, k * smooth(.6, 1.3, a) * (1 - smooth(D - 1.2, D - .6, a)));
      const tp = onWeapon(r, W, tip * .9, _p); I.gt.y = Math.atan2(tp.x, tp.z) * .9; I.gt.x = -Math.atan2(tp.y - .75, Math.hypot(tp.x, tp.z)) * .8; I.gt.z = .08;
      return;
    }
    const axe = kind === 'axe';
    // before the eyes, the point up and to the left; turned in the hand (the flat, then the edge), then sighted along the edge
    keys(axe
      ? [[0, [.315, -.01, .13], [.16, -1, .34]], [1.1, [.4, .22, .32], [.1, .72, .69]], [3.2, [.39, .24, .32], [.06, .74, .67]], [4.4, [.4, .26, .3], [.08, .4, .91]], [D - 1, [.4, .22, .32], [.1, .72, .69]], [D, [.315, -.01, .13], [.16, -1, .34]]]
      : [[0, [.315, 0, .12], [.16, -1, .2]], [1.1, [.38, .22, .32], [.1, .7, .7]], [3.2, [.37, .24, .32], [.06, .72, .69]], [4.4, [.38, .26, .3], [.04, .4, .92]], [D - 1, [.38, .22, .32], [.1, .7, .7]], [D, [.315, 0, .12], [.16, -1, .2]]], a, _ih, _id);
    const roll = smooth(1, 1.8, a) * (Math.sin((a - 1) * 1.9) * 1.25) * (1 - smooth(D - 1.4, D - .8, a));
    armIK(r, 'R', _ih, k); aimHand(r, 'R', _id, k, rollUp(_id, roll + (axe ? Math.PI / 2 : 0), _iu));
    // the free hand: a fingertip along the blade, a thumb on the axe's bit
    leftTo(r, W, tip * (axe ? .62 : .4), k * smooth(2.1, 2.7, a) * (1 - smooth(3.8, 4.3, a)), _d.set(.5, .2, .8).normalize());
    const m = onWeapon(r, W, tip * .6, _p); I.gt.y = Math.atan2(m.x, m.z) * .85; I.gt.x = -Math.atan2(m.y - .78, Math.hypot(m.x, m.z)) * .85; I.gt.z = -.1 + roll * .05;
  },
  practice(r, I, a, k, P, kind) {
    const W = r.weaponR; if (!W) return;
    const g0 = r.gripZ ?? 0;
    if (kind === 'spear') { // drawn back at the hip, a thrust ahead, back
      W.position.z += (g0 - W.position.z) * k;
      keys([[0, [.3, .1, .09], [.12, 1, -.1]], [.8, [.3, .14, -.06], [.04, .02, 1]], [1.25, [.3, .14, -.08], [.04, .02, 1]], [1.55, [.2, .2, .42], [.02, 0, 1]], [2.1, [.2, .2, .42], [.02, 0, 1]], [2.6, [.3, .14, -.04], [.04, .02, 1]], [3.4, [.3, .1, .09], [.12, 1, -.1]]], a, _ih, _id);
      armIK(r, 'R', _ih, k); aimHand(r, 'R', _id, k);
      leftTo(r, W, .55, k * smooth(.4, .9, a) * (1 - smooth(2.6, 3.1, a)));
      I.tw = (smooth(.6, 1.2, a) * .3 - smooth(1.25, 1.6, a) * .45 + smooth(2.2, 2.9, a) * .15) * k; I.gt.y = -I.tw * .8; I.gt.x = .05;
      return;
    }
    const axe = kind === 'axe';
    keys(axe
      ? [[0, [.315, -.01, .13], [.16, -1, .34]], [.9, [.26, .62, -.04], [.1, .55, -.83]], [1.3, [.26, .64, -.06], [.1, .5, -.86]], [1.7, [.06, .22, .42], [-.05, -.3, .95]], [2.2, [.06, .22, .42], [-.05, -.3, .95]], [3.4, [.315, -.01, .13], [.16, -1, .34]]]
      : [[0, [.315, 0, .12], [.16, -1, .2]], [.9, [.44, .44, .1], [.5, .84, -.2]], [1.3, [.45, .46, .09], [.5, .85, -.2]], [1.75, [-.06, .04, .38], [-.5, -.6, .62]], [2.25, [-.06, .04, .38], [-.5, -.6, .62]], [3.4, [.315, 0, .12], [.16, -1, .2]]], a, _ih, _id);
    armIK(r, 'R', _ih, k); aimHand(r, 'R', _id, k, axe ? _iu.crossVectors(_id, _v.set(-1, 0, 0)).normalize() : undefined);
    armIK(r, 'L', _l.set(-.34, .1 + .12 * smooth(1.3, 1.7, a), .14), k * .8); aimHand(r, 'L', _d.set(-.3, -.8, .4).normalize(), k * .8); // the free arm out for balance
    I.tw = (smooth(.3, 1, a) * .28 - smooth(1.3, 1.75, a) * .55 + smooth(2.3, 3.2, a) * .27) * k; I.gt.y = -I.tw * .6; I.gt.x = .08;
  },
  play(r, I, a, k, P, kind) {
    if (!r.weaponR) return;
    const br = Math.sin((r.phase || 0) * .6);
    if (kind === 'sword') twirl(r, k, Math.max(0, a - .55), br, false);
    else toss(r, k, Math.min(1.9, Math.max(0, a - .3)), br, kind === 'spear');
    I.gt.y = .1; I.gt.x = 0;
  },
};
// a step in place with one foot (u: 0..1 through the step; the weight goes onto the other leg first)
function step(r, I, u, side, k) {
  if (k < .001 || u <= -.4 || u >= 1.4) return;
  const w = smooth(-.4, 0, u) * (1 - smooth(1, 1.4, u)), lift = Math.sin(Math.PI * clamp01(u)) * .07, s = side === 'R' ? 1 : -1;
  r.body.position.x -= s * .035 * w * k;
  const fy = .1 - (r.hip.position.y - .02) - r.body.position.y, hz = r.hip.position.z, dx = r.body.position.x;
  const L = side === 'L' ? lift : 0, R = side === 'R' ? lift : 0;
  legIK(r, 'L', fy + L, .02 + L * .5 - hz, -.06 - dx / .85, k); legIK(r, 'R', fy + R, -.02 + R * .5 - hz, .06 - dx / .85, k);
}
// one frame of the creator's hero: dt seconds (0: the pose as it is, a new rig put in the same moment); calm 0..1 (lowered
// while turned by hand); soft: reduced motion
export function creatorIdle(r, I, dt, { calm = 1, soft = false } = {}) {
  undoIdle(r);
  const W = r.weaponR;
  if (W) { r._ciB ||= { p: W.position.clone(), q: W.quaternion.clone() }; if (W.parent === r.handR) { W.position.copy(r._ciB.p); W.quaternion.copy(r._ciB.q); } }
  const n = Math.round(dt * 60); for (let i = 0; i < n; i++) animateRig(r, 1 / 60, REST);
  restPose(r);
  keepIdle(r);
  // the clock, the acts
  I.t += dt; I.calm += (calm - I.calm) * Math.min(1, dt * 4);
  if (I.act) { I.a += dt * (soft ? .7 : 1); if (I.a >= I.D) { I.last = I.act; I.act = null; I.wait = I.forced.length ? .6 : soft ? 2 + I.rnd() * 2 : .35 + I.rnd() * .6; } }
  else if ((I.wait -= dt) <= 0 && I.calm > .6) { const kd = nextAct(I, soft); I.act = kd; I.a = 0; const [d0, d1] = ACTS[kd]; I.D = d0 + I.rnd() * (d1 - d0); I.plan = planOf(I, kd); }
  const kind = !W ? '' : longW(r, W) ? 'spear' : isAxe(r, W) ? 'axe' : 'sword';
  I.gt.y = Math.sin(I.t * .21) * .14 + Math.sin(I.t * .53 + 1) * .06; I.gt.x = Math.sin(I.t * .3) * .04; I.gt.z = 0; I.tw = 0;
  if (I.act) {
    const k = (soft ? .55 : 1) * smooth(0, .6, I.a) * (1 - smooth(I.D - .7, I.D, I.a));
    ACT[I.act](r, I, I.a, k, I.plan, kind);
    if (I.act !== 'look' && I.act !== 'shift') { const e = smooth(0, .5, I.a) * (1 - smooth(I.D - .8, I.D, I.a)); I.gt.y *= e; I.gt.x *= e; I.gt.z *= e; } // (the eyes go with the weapon only while it is up)
  }
  // the gaze: the head leads, the chest follows; slower in soft, smaller while turned by hand
  const amp = (soft ? .45 : 1) * (.35 + .65 * I.calm), rate = Math.min(1, dt * (soft ? 1.6 : 3.2));
  for (const c of ['y', 'x', 'z']) I.g[c] += (I.gt[c] * amp - I.g[c]) * rate;
  const g = I.g;
  r.head.rotation.y += g.y * .64; r.head.rotation.x += g.x * .8; r.head.rotation.z += g.z;
  r.torso.rotation.y += g.y * .3 + (I.tw || 0); r.torso.rotation.x += Math.max(0, g.x) * .12;
  // a weight shift now and then, the feet where they are
  const sw = Math.sin(I.t * .37) * Math.sin(I.t * .13 + .6) * .022 * I.calm * (soft ? .5 : 1);
  r.body.position.x += sw; r.legL.rotation.z -= sw / .85; r.legR.rotation.z -= sw / .85; r.torso.rotation.z -= sw * 1.2;
  return r;
}
