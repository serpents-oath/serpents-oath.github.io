// Round 33 (Roy's spec §16): the 3D character preview. It draws V's own gameplay rig (g.player.rig: the same models, gear,
// wings and weapons, attached by the same code as in play) from a camera of its own, through the same pixel/outline pipeline
// as the game (render.js createRenderer), into the preview window's canvas. Nothing is copied or rebuilt: the rig's objects
// are only put on render layer 2 as well, which this camera alone sees (the speaker portrait uses layer 1, the world 0).
// Rotating the view turns the camera round her, never the rig, so viewing can't change anything in play.
// The renderer, its canvas and its two lights are made once, on the first open, and kept: hiding the window stops the
// drawing (render() is only called while it shows) and reopening it reuses them.
import * as THREE from './three.module.min.js';
import { createRenderer, LOOK } from './render.js';

const LAYER = 2;
export function createPreview(canvas) {
  const size = LOOK.native ? [264, 352] : [132, 176]; // pixel looks: half resolution, shown 2x (hard pixels like the game)
  const R = createRenderer(canvas, { fixed: size, alpha: true, shadows: false, fov: 20, outlinePx: LOOK.native ? 1.6 : 1 });
  R.camera.layers.set(LAYER); R.camera.near = 1; R.camera.far = 60; R.camera.updateProjectionMatrix(); R.post.uniforms.cNear.value = 1; R.post.uniforms.cFar.value = 60;
  let key = null, fill = null, hemi = null, scene = null, rig = null;
  const P = { yaw: 0, auto: false, zoom: 1 };
  const tgt = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), off = new THREE.Vector3(), sc = new THREE.Vector3();
  function lights(s) {
    if (scene === s) return;
    for (const l of [key, fill, hemi]) l?.parent?.remove(l);
    key = new THREE.DirectionalLight('#fff1dc', 1.5); fill = new THREE.DirectionalLight('#b8c4ff', .55); hemi = new THREE.HemisphereLight('#fff4e0', '#4a3a5a', 1.1); // warm key, cool violet fill (the r33 look)
    for (const l of [key, fill, hemi]) { l.layers.set(LAYER); s.add(l); }
    s.add(key.target, fill.target);
    scene = s;
  }
  function tag(r) { // every object of her rig on layer 2 too (new gear and weapons are added to the rig as she changes them)
    r.root.traverse((o) => { if (!o.layers.isEnabled(LAYER)) o.layers.enable(LAYER); });
  }
  return {
    canvas, state: P,
    // draw one frame of the rig `r` in scene `s`; dt only turns the camera when auto-rotate is on
    render(s, r, dt = 0) {
      if (!s || !r?.root) return false;
      lights(s);
      if (rig !== r) { if (rig) rig.root.traverse((o) => o.layers.disable(LAYER)); rig = r; }
      tag(r);
      if (P.auto) P.yaw += dt * .6;
      r.root.getWorldPosition(tgt); r.root.getWorldQuaternion(q); r.root.getWorldScale(sc);
      e.setFromQuaternion(q, 'YXZ');
      const h = 1.85 * (sc.y || 1), a = e.y + P.yaw, d = 8.4 * h / 1.85 / P.zoom;
      tgt.y += h * .5;
      off.set(Math.sin(a) * d, d * .2, Math.cos(a) * d);
      R.camera.position.copy(tgt).add(off); R.camera.lookAt(tgt.x, tgt.y - h * .02, tgt.z);
      key.position.copy(R.camera.position).add(off.set(-2.5, 4, 1.5)); key.target.position.copy(tgt);
      fill.position.copy(tgt).add(off.set(Math.sin(a + 2.4) * 4, 1, Math.cos(a + 2.4) * 4)); fill.target.position.copy(tgt);
      const bg = s.background, fog = s.fog; s.background = null; s.fog = null;
      try { R.render(s); } finally { s.background = bg; s.fog = fog; }
      return true;
    },
    // let go of the rig (its objects leave layer 2)
    release() { if (rig) rig.root.traverse((o) => o.layers.disable(LAYER)); rig = null; },
  };
}
