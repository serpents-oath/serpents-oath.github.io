// anim168 (Roy 14.11: "Don't stop until you reach a state where one should get above 160 FPS with my hardware"; his benchmark's
// "poses held" test saved 4-6 ms a frame in the monster field by a master village): can anything of a character rig reach a
// pixel of this frame? Then it is posed and its matrices worked out; else it is left as it is (its time kept, animlod.js) and
// rigbatch.js leaves it out of the frame.
// A rig reaches a pixel when
//   it is in the camera's view, or
//   it is in the sun's shadow box AND the shadow it throws can fall in the view: the sphere swept along the sun's direction
//   down to 30 m below its feet (a capsule) meets the view. viewcull.js counted every rig in the shadow box (a box of
//   +-36 m round her, sky.js), so a monster or a villager behind the camera, whose shadow falls away from the screen, was
//   still posed, synced and drawn into the shadow map every frame.
// visBegin(camera, scene) once a frame from the main view (rigbatch.js, with viewcull.js viewBegin), then
//   visSees(x, y, z, r)   at the draw: the camera as it is drawn now (rigbatch.js: a rig left out of the frame)
//   visNeed(x, y, z, r)   in the update, before the camera moves for this frame: the same test with a margin for the camera's
//                         own motion (its last move and turn, twice over, plus a metre), so a rig the camera reaches in this
//                         frame was posed in it
// (x, y, z: the centre of the sphere; r its radius.) ?opt168=0: viewcull.js's test (view or shadow box) for both.
import * as THREE from './three.module.min.js';
import { viewSees } from './viewcull.js';
import { pxRig } from './render.js';

export const ANIMVIS = { on: !(typeof location !== 'undefined' && /[?&]opt168=0\b/.test(location.search)), frames: 0, stale: 0, held: 0, late: 0 }; // (stale: rigs drawn in a frame they were not posed in, tests/anim168.mjs; held: rigs not posed, last frame)
const FC = new THREE.Frustum(), FS = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere();
const CP = new THREE.Vector3(), CF = new THREE.Vector3(), CP0 = new THREE.Vector3(), CF0 = new THREE.Vector3(), LD = new THREE.Vector3();
let live = false, hasS = false, sun = null, margin = 1, angK = .02, fresh = false;
const DROP = 30, REACH = 120; // (a shadow is followed down to 30 m below the rig's feet, at most 120 m along the light)

export function visBegin(camera, scene) {
  live = ANIMVIS.on && !!camera; if (!live) return;
  ANIMVIS.frames++; ANIMVIS.heldNow = ANIMVIS.held; ANIMVIS.held = 0;
  camera.updateMatrixWorld();
  PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); FC.setFromProjectionMatrix(PM);
  const e = camera.matrixWorld.elements;
  CP.set(e[12], e[13], e[14]); CF.set(-e[8], -e[9], -e[10]).normalize();
  if (fresh) { // the camera's motion since the last frame: the margin of the update's test
    const mv = CP.distanceTo(CP0), turn = Math.acos(Math.min(1, Math.max(-1, CF.dot(CF0))));
    margin = 1 + 2 * mv; angK = .02 + 2 * turn;
  }
  CP0.copy(CP); CF0.copy(CF); fresh = true;
  if (!sun || sun.parent !== scene) sun = scene?.children.find((o) => o.isDirectionalLight && o.castShadow) || null;
  hasS = false;
  const sh = sun?.castShadow && sun.visible ? sun.shadow : null;
  if (sh?.map) {
    const c = sh.camera, m = c.matrixWorld.elements;
    PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); FS.setFromProjectionMatrix(PM);
    LD.set(-m[8], -m[9], -m[10]).normalize(); // (the light's way: the shadow camera looks down its -z)
    hasS = true;
  }
}
// the capsule from a to a + LD * len, radius r, outside one of the view's planes: its shadow cannot be seen
function shadowSeen(x, y, z, r) {
  if (!(LD.y < -.05)) return true; // (a sun on the horizon: shadows without end, as before)
  const len = Math.min(REACH, (r + DROP) / -LD.y), bx = x + LD.x * len, by = y + LD.y * len, bz = z + LD.z * len;
  const P = FC.planes;
  for (let i = 0; i < 6; i++) {
    const n = P[i].normal, c = P[i].constant;
    if (n.x * x + n.y * y + n.z * z + c < -r && n.x * bx + n.y * by + n.z * bz + c < -r) return false;
  }
  return true;
}
function sees(x, y, z, r, rs) {
  SP.center.set(x, y, z); SP.radius = r;
  if (FC.intersectsSphere(SP)) return true;
  if (!hasS) return false;
  SP.radius = rs; if (!FS.intersectsSphere(SP)) return false;
  return shadowSeen(x, y, z, r);
}
export function visSees(x, y, z, r) {
  if (!live) return viewSees(x, y, z, r);
  return sees(x, y, z, r, r);
}
export function visNeed(x, y, z, r) {
  if (!live) return viewSees(x, y, z, r);
  const d = Math.hypot(x - CP.x, y - CP.y, z - CP.z);
  return sees(x, y, z, r + margin + d * angK, r + margin);
}
// a rig not posed in this frame (animlod.js), and how to pose it (fn(rig, dt, st), or null); rigbatch.js, at the draw, finds
// it in view after all (the camera turned faster than the margin) and poses it then (visStale), or counts it as stale
export function visHeld(rig, fn, st) { const u = rig.root.userData; u.anHeld = ANIMVIS.frames; u.anRig = rig; u.anFn = fn; u.anSt = st; ANIMVIS.held++; }
export function visStale(root) {
  const u = root.userData; if (u.anHeld !== ANIMVIS.frames - 1) return;
  u.anHeld = -1;
  if (!u.anFn) { ANIMVIS.stale++; return; }
  const rig = u.anRig, acc = rig._alAcc || 0; rig._alAcc = 0; ANIMVIS.late++;
  pxRig(root); u.anFn(rig, acc, u.anSt);
}
