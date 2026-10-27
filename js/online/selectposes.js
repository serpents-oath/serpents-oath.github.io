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
import { armIK, aimHand, animateRig } from '../models.js';

const _h = new THREE.Vector3(), _d = new THREE.Vector3(), _l = new THREE.Vector3();
const long = (r) => ['polearm', 'twohand', 'spear'].includes(r.style);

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
  if (r.gripZ != null) W.position.z = r.gripZ; // (where the hand holds it, as equipWeapon set it; the spear below slides it)
  if (long(r)) { // a long weapon is far too long to hold point-down: it stands on its butt beside the right foot, the hand round it at
    // the hip, the shaft leaning a little out and back, as one leans on a spear standing at ease
    armIK(r, 'R', _h.set(.3, .1 + br * .004, .09), k);
    aimHand(r, 'R', _d.set(.12, 1, -.1).normalize(), k);
    // slide it in the hand until the butt rests on the ground
    const U = W.userData, butt = U.butt ?? -.5, P0 = along(r, W, 0, new THREE.Vector3()), D = lineDir(r, W, _z);
    if (D.y > .3) W.position.z += (.01 - P0.y) / D.y - butt;
    return r;
  }
  const axe = /axe/.test(r.weaponId || W.userData?.weapon || '');
  // a sword point-down beside the right leg, a little forward and out; an axe by the end of its haft, the head down beside the knee
  armIK(r, 'R', _h.set(.315, (axe ? -.01 : .0) + br * .004, axe ? .13 : .12), k);
  // ... its point never on (or through) the ground: tipped further forward until it clears it
  const tip = W.userData.tip || 1;
  for (let f = axe ? .34 : .2, i = 0; i < 16; i++, f += .08) {
    aimHand(r, 'R', _d.set(.16, -1, f).normalize(), k);
    if (along(r, W, tip, _p).y >= CLEAR) break;
  }
  return r;
}
