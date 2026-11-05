// GPU pass (04.11, the client's brief: "use instancing for repeated effects"): the hit, death and skill particles
// (entities.js Particles: little pixel-shaded cubes, hundreds of them in a busy fight) were one mesh and one material
// each, so every live particle cost the CPU a draw call (a sandbox fight with ~390 live particles: 702 draw calls instead
// of ~310). Here they are drawn as ONE instanced mesh (then: the same box, the same pxify shading, pxfx.js), each particle's
// position and size in its instance matrix, its colour in the instance colour and its opacity in a per-instance attribute.
// The particles keep their own CPU motion (a few vector adds each, entities.js); only the drawing changed.
// Draw order: three sorts transparent meshes back to front by their clip-space depth (then by id); the instances are
// sorted the same way, by the same key, before every render (render.js renderHooks), so particles still overlap as before.
// Only their order against OTHER transparent things (a see-through wall, water) is now the batch's as a whole.
// ?nofxinst draws them one sprite each (to compare).
// Soft pass (Roy 05.11: "all the squares around the character ... take this out, make it into something much more subtle"):
// the instances are no longer cubes but camera-facing quads (one PlaneGeometry), each a soft round dot: the shared radial
// texture (softfx.js), tinted by the particle's colour with a little white at its heart, its opacity smooth (no dithered
// steps). Still one instanced mesh, one material, one draw call; four vertices an instance instead of 24.
import * as THREE from './three.module.min.js';
import { renderHooks } from './render.js';
import { softTexture } from './softfx.js';

export const FXINST = !(typeof location !== 'undefined' && /[?&]nofxinst\b/.test(location.search));

// the batch's material: each instance a billboard at its matrix's position, as wide as its matrix's scale (x), its colour
// the instance colour (whiter at the heart), its alpha the soft texture's times the per-instance opacity
const VERT = `attribute float instOp;
varying vec2 vUv; varying vec3 vCol; varying float vOp;
void main() {
  vUv = uv; vOp = instOp;
  #ifdef USE_INSTANCING_COLOR
    vCol = instanceColor;
  #else
    vCol = vec3(1.0);
  #endif
  float s = length(instanceMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `uniform sampler2D map;
varying vec2 vUv; varying vec3 vCol; varying float vOp;
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vOp; if (a < 0.004) discard;
  float core = 1.0 - smoothstep(0.0, 0.32, length(vUv - 0.5) * 2.0);
  gl_FragColor = vec4(mix(vCol, vec3(1.0), core * 0.35), a);
  #include <colorspace_fragment>
}`;
export function softBatchMaterial() {
  const m = new THREE.ShaderMaterial({ uniforms: { map: { value: softTexture() } }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, fog: false });
  m.name = 'fxSoft';
  return m;
}

const _e = new THREE.Matrix4(), _M = new THREE.Matrix4();
// one batch a scene (a new game makes a new Particles: the newer batch takes over, the older one leaves the scene); one hook
const BATCHES = new Map();
renderHooks.pre.push((R) => { const b = BATCHES.get(R.scene); if (b) b.pack(R.camera); });
export class ParticleBatch {
  constructor(scene, geo) {
    this.scene = scene; this.geo = geo; this.mat = softBatchMaterial(); this.cap = 0; this.mesh = null; this.order = []; this.list = null;
    this.grow(256);
    const prev = BATCHES.get(scene); if (prev && prev !== this) prev.mesh.removeFromParent();
    BATCHES.set(scene, this);
  }
  grow(n) {
    const old = this.mesh;
    this.cap = n;
    const m = new THREE.InstancedMesh(this.geo, this.mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    const op = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); op.setUsage(THREE.DynamicDrawUsage);
    this.geoI = this.geo.clone(); // (its own geometry: the per-instance opacity attribute belongs to this batch only)
    this.geoI.setAttribute('instOp', op); m.geometry = this.geoI;
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.count = 0; m.visible = false;
    m.userData.fx = true; m.userData.noBake = true; m.raycast = () => {}; m.name = 'fxParticles';
    if (old) { old.removeFromParent(); old.geometry.dispose(); old.dispose(); }
    this.mesh = m;
  }
  // the live particles (records with position, scale, material.color, material.opacity, visible, id), drawn by the next render
  set(list) { this.list = list; }
  // before a render with this camera: sort back to front as three would, then write the instances
  pack(camera) {
    const L = this.list, n = L ? L.length : 0, m0 = this.mesh;
    if (!n) { if (m0.visible) { m0.visible = false; m0.count = 0; } return; }
    if (n > this.cap) { let c = this.cap; while (c < n) c *= 2; this.grow(c); }
    const m = this.mesh;
    if (m.parent !== this.scene) this.scene.add(m);
    camera.updateMatrixWorld();
    _M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const e = _M.elements, O = this.order; O.length = 0;
    for (let i = 0; i < n; i++) { const p = L[i]; if (!p.visible) continue; const q = p.position; p.z = e[2] * q.x + e[6] * q.y + e[10] * q.z + e[14]; O.push(p); }
    O.sort((a, b) => (a.z !== b.z ? b.z - a.z : a.id - b.id));
    const M = m.instanceMatrix.array, C = m.instanceColor.array, A = this.geoI.attributes.instOp.array;
    for (let i = 0; i < O.length; i++) {
      const p = O[i], s = p.scale, q = p.position, k = i * 16;
      _e.makeScale(s.x, s.x, s.x); _e.setPosition(q.x, q.y, q.z); // (the shader reads the width from x and the place from the last column)
      for (let j = 0; j < 16; j++) M[k + j] = _e.elements[j];
      const c = p.material.color; C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b;
      A[i] = p.material.opacity;
    }
    m.count = O.length; m.visible = O.length > 0;
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, O.length * 16); m.instanceMatrix.needsUpdate = true;
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, O.length * 3); m.instanceColor.needsUpdate = true;
    const op = this.geoI.attributes.instOp; op.clearUpdateRanges(); op.addUpdateRange(0, O.length); op.needsUpdate = true;
  }
}
