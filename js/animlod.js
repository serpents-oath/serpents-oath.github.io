// Perf (Roy 31.10: "in the city I get 70-90 FPS on a very strong computer"): a character's animation (models.js animateRig:
// the pose, the gait, the hands, hair braids, ropes and capes) is the heaviest thing the game does per person, and the
// story people and townsfolk of a city were all animated every frame, seen or not. Here a person is animated
//   every frame       within `near` m of her, or in a scene (cutscene), or one who talks or acts (`force`)
//   every 2nd frame   further, every 3rd beyond `far` m (the time in between is given to the next step, so the
//                     gait keeps its pace; at that range a step every 30-40 ms is not seen)
//   not at all        hidden, or off screen and beyond `near` (it catches up when it comes back into view)
// animLod.begin(g) once a frame (the camera's view), then animLod.step(rig, dt, pos, force) -> the dt to animate with, or 0.
import * as THREE from './three.module.min.js';
import { batchRig } from './rigbatch.js';
import { viewSees } from './viewcull.js';
import { ANIMVIS, visNeed, visHeld } from './animvis.js';

export const ANIM_LOD = { near: 18, far: 40, on: !(typeof location !== 'undefined' && /[?&]animall\b/.test(location.search)) };
const F = new THREE.Frustum(), PM = new THREE.Matrix4(), S = new THREE.Sphere();
let frame = 0, me = null, all = false;
export const animLod = {
  begin(g) {
    frame++; me = g.player?.pos || null; all = !ANIM_LOD.on || !!g.cutscene || !g.R?.camera;
    if (!all) { const c = g.R.camera; c.updateMatrixWorld(); PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); F.setFromProjectionMatrix(PM); }
  },
  // (anim168: fn, st: how the caller poses it, fn(rig, dt, st); a rig held here that the draw finds in view after all, the
  // camera having turned onto it, is posed there with the time it missed: animvis.js visStale)
  step(rig, dt, pos, force = false, lod = ANIM_LOD, r = 0, fn = null, st = null) {
    const acc = (rig._alAcc || 0) + dt;
    if (!rig.root.userData.rbCull) rig.root.userData.rbCull = 4.5; // (rigbatch.js: out of everyone's view, left out of the frame)
    if (all || force || !me || !pos) { rig._alAcc = 0; return acc; }
    let shown = true; for (let o = rig.root; o; o = o.parent) if (!o.visible) { shown = false; break; }
    const d = Math.hypot(pos.x - me.x, pos.z - me.z);
    // (a rig skipped is still merged for drawing, as animateRig would have it: rigbatch.js; else its shadow, cast into
    // view from off screen, would go part by part)
    // anim168: a rig that cannot reach a pixel (animvis.js: the view, or its shadow falling into the view) is not posed, near or far
    if (!shown || (ANIMVIS.on ? !need(rig, pos, r) : d > lod.near && !(r ? viewSees(pos.x, (pos.y || 0) + r * .5, pos.z, r) : (S.center.set(pos.x, (pos.y || 0) + 1, pos.z), S.radius = 2, F.intersectsSphere(S))))) { rig._alAcc = Math.min(acc, .25); if (!rig.root.userData.rb) batchRig(rig); visHeld(rig, fn, st); return 0; }
    const k = d > lod.far ? 3 : d > lod.near ? 2 : 1;
    if (k > 1 && ((rig._alN = (rig._alN || 0) + 1) % k) && acc < .2) { rig._alAcc = acc; if (!rig.root.userData.rb) batchRig(rig); return 0; }
    rig._alAcc = 0; return Math.min(acc, .25);
  },
};
// (the sphere rigbatch.js culls the rig by: its rbCull radius, centred half of it above the feet)
function need(rig, pos, r) { const c = r || rig.root.userData.rbCull || 4.5; return visNeed(pos.x, (pos.y || 0) + c * .5, pos.z, c); }
