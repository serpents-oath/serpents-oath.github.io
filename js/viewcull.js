// Perf (Roy 03.11, F3 after v37: CPU-bound, the render submit ~10 ms at ~300 draws and +7 ms with 124 monsters about her): the
// main thread pays per node of every character rig whether it is seen or not (three's matrix update of ~95 nodes a monster,
// its projectObject walk, the shadow pass's walk, rigbatch's per-frame check of every part). Most of the monsters of a busy
// field are off screen. This module answers "can anything of this rig reach a pixel": the camera's view, or the sun's shadow
// box (the shadow map is fitted to what the camera sees, sky.js: a caster outside the screen can still throw its shadow in).
// viewBegin(camera, scene) once a frame (the camera and the sun's shadow camera as the last render left them), then
// viewSees(x, y, z, r): a sphere of radius r about a character (centre at its feet + r/2 is up to the caller).
import * as THREE from './three.module.min.js';

const FC = new THREE.Frustum(), FS = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere();
let hasS = false, sun = null, on = true;
export const VIEWCULL = { on: !(typeof location !== 'undefined' && /[?&]nocull\b/.test(location.search)) }; // ?nocull: draw and animate everyone as before (to compare)

export function viewBegin(camera, scene) {
  on = VIEWCULL.on && !!camera;
  if (!on) return;
  camera.updateMatrixWorld();
  PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); FC.setFromProjectionMatrix(PM);
  if (!sun || sun.parent !== scene) sun = scene?.children.find((o) => o.isDirectionalLight && o.castShadow) || null;
  hasS = false;
  const sh = sun?.castShadow && sun.visible ? sun.shadow : null;
  if (sh?.map) { const c = sh.camera; PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); FS.setFromProjectionMatrix(PM); hasS = true; }
}
export function viewSees(x, y, z, r) {
  if (!on) return true;
  SP.center.set(x, y, z); SP.radius = r;
  return FC.intersectsSphere(SP) || (hasS && FS.intersectsSphere(SP));
}
