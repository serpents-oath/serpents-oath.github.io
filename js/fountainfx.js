// Flowing water for the fountains (round 33, stage 6; Roy: "every fountain needs flowing water: spouts and jets, falling
// water, ripples and splash in the basin, in the new pixel style, cheap on phones").
//
// fountainFx() collects a fountain's water while the prop is built and adds three meshes (whatever the fountain's size):
//   falls    every jet and curtain as one merged ribbon mesh; bands of light aqua, white glints and darker streaks run down
//            each one (aS, metres along the stream from the mouth), in the world palette's water tones
//   pools    the basin surfaces (discs, polygons, troughs) as one transparent overlay a hair above the still water: rings
//            spread from where each jet lands and from the middle, on a pixel grid, with white glints, fading to the rim
//   splash   (medium and high quality only) a crown of droplets thrown up where each jet lands, each on its own arc
// All three run off one shared clock in the shaders (no per-frame JavaScript but a uniform), never cast shadows, and are
// left out of the prop's bake (userData.dynamic + noBake), so a whole town of fountains costs three draw calls each.
import * as THREE from './three.module.min.js';
import { GFX } from './render.js';

const U = { uTime: { value: 0 } };
const tick = () => { U.uTime.value = (performance.now() / 1000) % 3600; };
const WC = { deep: '#3f84ad', mid: '#6cbad8', light: '#b8e6f2', foam: '#f4fbfd', dark: '#2c6690' }; // (the sea's ramp, water.js)
const col = (h) => new THREE.Color(h);

let fallMat = null, poolMat = null, dropMat = null;
function fallMaterial() {
  if (fallMat) return fallMat;
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.uniforms.uMid = { value: col(WC.mid) }; sh.uniforms.uLight = { value: col(WC.light) }; sh.uniforms.uFoam = { value: col(WC.foam) }; sh.uniforms.uDark = { value: col(WC.dark) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS; varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uMid; uniform vec3 uLight; uniform vec3 uFoam; uniform vec3 uDark; varying vec2 vS;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  { // bands running down the stream: a white glint, a light band, the body, a darker streak (vS.y: this jet's own phase)
    float s = fract(vS.x * 3.2 - uTime * 2.6 + vS.y);
    vec3 c = s < .14 ? uFoam : (s < .38 ? uLight : (s > .82 ? uDark : uMid));
    diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'fountain-fall'; m.onBeforeRender = tick; // (on the material: a town's cloned fountains share it)
  return (fallMat = m);
}
function poolMaterial() {
  if (poolMat) return poolMat;
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uLight = { value: col(WC.light) }; sh.uniforms.uFoam = { value: col(WC.foam) };
    // aP: where this pixel's nearest jet lands (x, z in the prop's space) and the pool's radius; aW: the pixel's own x, z
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP; varying vec4 vP; varying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = aP; vW = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime; uniform vec3 uLight; uniform vec3 uFoam; varying vec4 vP; varying vec2 vW;
float fh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec2 q = floor(vW * 14.) / 14.;                                         // a pixel grid of 7 cm
    float d = length(q - vP.xy), r = vP.w;
    float ring = fract(d * 2.6 - uTime * 1.1), fade = clamp(1. - d / max(r, .2), 0., 1.);
    float a = 0.; vec3 c = uLight;
    if (ring < .13) a = .6 * fade;                                            // rings spreading from the jet
    else if (ring < .2) { a = .25 * fade; }
    float g = fh(floor(vW * 9.) + floor(uTime * 4.));                         // glints that wink on and off
    if (g > .985) { a = .85; c = uFoam; }
    if (d < .16 + .05 * sin(uTime * 9. + vP.z)) { a = .9; c = uFoam; }       // the churn where it lands
    diffuseColor = vec4(c, a); }`);
  };
  m.customProgramCacheKey = () => 'fountain-pool'; m.onBeforeRender = tick; // (on the material: a town's cloned fountains share it)
  return (poolMat = m);
}
function dropMaterial() {
  if (dropMat) return dropMat;
  const m = new THREE.MeshBasicMaterial({ color: col(WC.foam) });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    // aD: the droplet's outward direction (x, z), its phase and its throw; aC: the droplet's centre (it scales round it)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec4 aD; attribute vec3 aC;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { float t = fract(uTime * 1.5 + aD.z), k = aD.w;
    vec3 o = vec3(aD.x * t * .42 * k, 4. * t * (1. - t) * .34 * k, aD.y * t * .42 * k);
    transformed = aC + (transformed - aC) * (1. - t * .6) + o - vec3(0., step(.92, t) * 2., 0.); }`);
  };
  m.customProgramCacheKey = () => 'fountain-drop'; m.onBeforeRender = tick; // (on the material: a town's cloned fountains share it)
  return (dropMat = m);
}

// merge a list of { geo (non-indexed), attrs: { name: [itemSize, perVertexFn(i) -> array] } } into one geometry
function merge(parts, names) {
  let n = 0; for (const p of parts) n += p.geo.attributes.position.count;
  const pos = new Float32Array(n * 3), out = {}; for (const [k, sz] of names) out[k] = new Float32Array(n * sz);
  let o = 0;
  for (const p of parts) {
    const P = p.geo.attributes.position, c = P.count;
    pos.set(P.array.subarray(0, c * 3), o * 3);
    for (const [k, sz] of names) for (let i = 0; i < c; i++) { const v = p[k](i); for (let j = 0; j < sz; j++) out[k][(o + i) * sz + j] = v[j]; }
    o += c; p.geo.dispose();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (const [k, sz] of names) g.setAttribute(k, new THREE.BufferAttribute(out[k], sz));
  g.computeBoundingSphere(); return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

export function fountainFx() {
  const falls = [], pools = [], drops = [], lands = [];
  let jet = 0;
  const fx = {
    // a jet or curtain along points [[x, y, z], ...]: w wide, h thick (a curtain is wide and thin)
    fall(pts, w = .08, h = w) {
      const ph = (jet++ * .37) % 1; let s = 0;
      for (let k = 0; k + 1 < pts.length; k++) {
        _a.fromArray(pts[k]); _b.fromArray(pts[k + 1]); _d.subVectors(_b, _a); const len = _d.length() || 1e-3;
        const g = new THREE.BoxGeometry(w, h, len).toNonIndexed();
        _m.lookAt(_b, _a, Math.abs(_d.y) > .98 * len ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)); _q.setFromRotationMatrix(_m);
        g.applyMatrix4(_m.compose(_a.clone().add(_b).multiplyScalar(.5), _q, _s));
        const s0 = s, P = g.attributes.position; s += len;
        falls.push({ geo: g, aS: (i) => [s0 + _a.set(P.getX(i), P.getY(i), P.getZ(i)).distanceTo(new THREE.Vector3().fromArray(pts[k])), ph] });
      }
      const e = pts[pts.length - 1]; lands.push([e[0], e[2]]);
      return fx;
    },
    // where a jet lands without a drawn stream (for a spring wall's pipe, say)
    land(x, z) { lands.push([x, z]); return fx; },
    // still water to ripple: a disc (or polygon: seg, a0) of radius r at height y, or a box (w x d) when o.w is given
    pool(x, y, z, r, o = {}) { pools.push({ x, y: y + .012, z, r, ...o }); return fx; },
    splash(x, y, z, k = 1) { drops.push([x, y, z, k]); return fx; },
    // build the meshes into the prop's root (after the bake has run or before: they are kept out of it)
    build(root) {
      const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = false; m.userData.dynamic = true; m.userData.noBake = true; m.renderOrder = 3; root.add(m); return m; };
      if (falls.length) add(merge(falls, [['aS', 2]]), fallMaterial());
      if (pools.length) {
        const parts = [];
        for (const p of pools) {
          const g = (p.w ? new THREE.PlaneGeometry(p.w, p.d) : new THREE.CircleGeometry(p.r, p.seg || 20, p.a0 || 0)).toNonIndexed();
          g.rotateX(-Math.PI / 2); g.translate(p.x, p.y, p.z);
          const P = g.attributes.position, R = p.w ? Math.max(p.w, p.d) / 2 : p.r;
          const mine = lands.filter(([lx, lz]) => p.w ? Math.abs(lx - p.x) < p.w / 2 + .3 && Math.abs(lz - p.z) < p.d / 2 + .3 : Math.hypot(lx - p.x, lz - p.z) < p.r + .3);
          parts.push({ geo: g, aP: (i) => { // the nearest landing (or the middle)
            const x = P.getX(i), z = P.getZ(i); let best = [p.x, p.z], bd = mine.length ? 1e9 : 0;
            for (const l of mine) { const d = Math.hypot(l[0] - x, l[1] - z); if (d < bd) { bd = d; best = l; } }
            return [best[0], best[1], (best[0] * 7.1 + best[1] * 3.3) % 6.28, R]; } });
        }
        const g = merge(parts, [['aP', 4]]);
        add(g, poolMaterial());
      }
      // the splash crowns: six droplets on each, three on the low quality tier's phones... none at all, they cost nothing
      // but are the first thing a weak GPU should not draw
      if (drops.length && GFX.tier !== 'low') {
        const parts = [];
        for (const [x, y, z, k] of drops) for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + x * 3.1, sz = .045 * Math.sqrt(k), g = new THREE.BoxGeometry(sz, sz * 1.4, sz).toNonIndexed();
          g.translate(x, y + .02, z); const ph = (i * .41 + x * .13 + z * .07) % 1;
          parts.push({ geo: g, aD: () => [Math.cos(a), Math.sin(a), ph, k * (.7 + (i % 3) * .2)], aC: () => [x, y + .02, z] });
        }
        add(merge(parts, [['aD', 4], ['aC', 3]]), dropMaterial());
      }
      return root;
    },
  };
  return fx;
}
