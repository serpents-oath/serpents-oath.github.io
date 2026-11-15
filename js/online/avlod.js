// Perf (Roy 31.10: "in the city I get 70-90 FPS on a very strong computer ... when there are more people the game will
// just crash"). Another player's figure is the heroine's own rig: ~460 parts, and even merged by rigbatch.js ~130 draw
// calls (one per textured material) and its own copy of every vertex (~9 MB). Fifty players in a square were ~7,000 draw
// calls a frame and half a gigabyte. So, as a town's folk are drawn (folk.js), only the nearest few players get their full
// rig; the others are their own look baked once into one static mesh on a shared atlas, walking in the vertex shader,
// all players of one look in one instanced draw (and one for its outline). Same body, hair, colours, outfit, worn gear
// and weapon; what the baked figure does not show is a blow, a roll or a skill, only walking and standing, so whoever
// fights near me is always among the full ones (avatars.js picks them: nearest first, a fight in view counts as nearer).
//   const L = createAvLod(g)   L.figure(key, make, lvl) -> baked look or null (asked for: baked soon, one at a time)
//   per frame: L.begin(); L.put(key, lvl, x, y, z, ry, walking, pace, phase) for each; L.end(dt)
import * as THREE from '../three.module.min.js';
import { bakeFigure, folkClock, resetPool, poolFull } from '../folk.js';
import { animateRig, LOD } from '../models.js';
import { GFX, OPT166, outlineMat, pxTwin } from '../render.js';

// perfmd166 1b (Roy 14.11, a Steam release: many players in one place): each look baked was two draws of its own (its
// instanced mesh and its outline; and its shadow), so a square of a hundred players in ninety looks was ~200-280 draws. Now
// every look of a level shares one BatchedMesh (three's multi-draw: one draw call for all of them), its outline another
// that reads the same geometry, and the shadow one: four or five draws in all, however many looks. What a look's own
// material held per look (the joints its limbs swing about, an arm free to swing) is in its vertices now, and each figure's
// walk (phase, pace, walking) in a small texture read by its instance: the same sums, the same picture. Needs the
// WEBGL_multi_draw extension (Chrome and Electron have it; without it three would draw each figure alone): else, or with
// ?avbatch=0 (or ?opt166=0), one instanced mesh per look as before.
export const AVBATCH = { on: OPT166.on && !/[?&]avbatch=0\b/.test(location.search), banks: 0 };
const SWING_B = `
attribute float aLimb; attribute vec3 aPivA; attribute vec3 aPivB; attribute float aArm; uniform float uTime; uniform highp sampler2D uWalk;
vec3 fkRx(vec3 p, vec3 c, float a){ p -= c; float s = sin(a), k = cos(a); return c + vec3(p.x, k * p.y - s * p.z, s * p.y + k * p.z); }
vec3 fkNx(vec3 n, float a){ float s = sin(a), k = cos(a); return vec3(n.x, k * n.y - s * n.z, s * n.y + k * n.z); }
void fkSwing(inout vec3 p, inout vec3 n){
  int I = int(getIndirectIndex(gl_DrawID)), sz = textureSize(uWalk, 0).x; vec3 iWalk = texelFetch(uWalk, ivec2(I % sz, I / sz), 0).xyz;
  int L = int(aLimb + .5); if (L == 0 || iWalk.z < .001) return;
  float ph = uTime * iWalk.y + iWalk.x, A = iWalk.z, sw = sin(ph) * .42 * A;
  if (L <= 4) {
    bool left = L == 1 || L == 3; float hip = left ? -sw : sw;
    if (L >= 3) { float kb = max(0., left ? cos(ph) : -cos(ph)) * .75 * A; p = fkRx(p, aPivB, kb); n = fkNx(n, kb); }
    p = fkRx(p, aPivA, hip); n = fkNx(n, hip);
  } else {
    bool left = L == 5; float a = (left ? sw : -sw) * .85 * aArm; p = fkRx(p, aPivA, a); n = fkNx(n, a);
  }
}`;
// a look's geometry with its joints in its vertices: aPivA the hip (legs) or the shoulder (arms), aPivB the knee, aArm the
// arm's freedom (folk.js SWING reads the same from uPiv / uArm)
function withJoints(B) {
  const g = new THREE.BufferGeometry(), Lb = B.geo.attributes.aLimb.array, n = Lb.length, pa = new Float32Array(n * 3), pb = new Float32Array(n * 3), ar = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const L = Math.round(Lb[i]); if (!L) continue;
    let A = null, K = null, w = 0;
    if (L <= 4) { const left = L === 1 || L === 3; A = B.piv[left ? 0 : 1]; if (L >= 3) K = B.piv[left ? 2 : 3]; } else { const left = L === 5; A = B.piv[left ? 4 : 5]; w = left ? B.arm.x : B.arm.y; }
    pa[i * 3] = A.x; pa[i * 3 + 1] = A.y; pa[i * 3 + 2] = A.z; if (K) { pb[i * 3] = K.x; pb[i * 3 + 1] = K.y; pb[i * 3 + 2] = K.z; } ar[i] = w;
  }
  for (const a in B.geo.attributes) g.setAttribute(a, B.geo.attributes[a]);
  g.setAttribute('aPivA', new THREE.BufferAttribute(pa, 3)); g.setAttribute('aPivB', new THREE.BufferAttribute(pb, 3)); g.setAttribute('aArm', new THREE.BufferAttribute(ar, 1));
  g.setIndex(B.geo.index);
  return g;
}

const POOL = 'players';
// how many players are drawn as their full rig, by graphics tier (scaled down by the frame-time governor in auto), and
// how far the middle figure (fewer sides, no outline) takes over from the full bake
export function avBudget() {
  const t = GFX.tier, L = GFX.load ?? 1;
  const n = t === 'low' ? 4 : t === 'medium' ? 7 : 10;
  return { full: Math.max(3, Math.round(n * (.5 + .5 * L))), mid: t === 'low' ? 18 : t === 'medium' ? 24 : 30, shadow: t === 'high', hull: t !== 'low' };
}

export function createAvLod(g) {
  const looks = new Map(); // key -> { lv: [ , mid, full] baked, m: Map(lvl -> {im, hull, geo, walk, cap, n}), used }
  const queue = new Map(); // `${lvl}|${key}` -> make
  let lastBake = -1e9, clockSeen = NaN;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

  // a look's baked figure at this level, or null (then asked for)
  function figure(key, make, lvl = 2, ask = true) {
    let L = looks.get(key); if (!L) looks.set(key, (L = { lv: [], m: new Map(), used: performance.now() }));
    L.used = performance.now();
    if (L.lv[lvl]) return L.lv[lvl];
    if (ask && L.lv[lvl] === undefined) queue.set(lvl + '|' + key, make);
    return null;
  }
  // at most one look baked, never two within a fifth of a second (as folk.js folkTick); the middle ones first (cheap)
  function tick(now = performance.now()) {
    if (!queue.size || now - lastBake < 200) return;
    let qk = null; for (const k of queue.keys()) if (k[0] === '1') { qk = k; break; }
    qk ||= queue.keys().next().value;
    const make = queue.get(qk); queue.delete(qk);
    const lvl = +qk[0], key = qk.slice(2), L = looks.get(key); if (!L || L.lv[lvl]) return;
    lastBake = now;
    let r = null;
    try {
      LOD.cap = lvl === 1 ? 6 : 0; // the middle figure: few sides (models.js LOD), as folk.js
      try { r = make(); } finally { LOD.cap = 0; }
      r.root.userData.rb = 'off'; // (never batched by rigbatch.js: it is only posed and read)
      for (let i = 0; i < 24; i++) animateRig(r, 1 / 60, { calm: true }); // standing, hair and cloth hung
      r.root.position.set(0, 0, 0); r.root.rotation.set(0, 0, 0);
      L.lv[lvl] = bakeFigure(r, POOL, lvl);
    } catch (e) { console.warn('[avlod] bake', e); L.lv[lvl] = null; }
  }

  function mesh(L, lvl) {
    let e = L.m.get(lvl); const B = L.lv[lvl]; if (!B) return null;
    if (e && e.n < e.cap) return e;
    const cap = e ? e.cap * 2 : 4, old = e;
    const geo = new THREE.BufferGeometry();
    for (const a in B.geo.attributes) geo.setAttribute(a, B.geo.attributes[a]);
    geo.setIndex(B.geo.index);
    const walk = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); walk.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWalk', walk);
    const bud = avBudget();
    const im = new THREE.InstancedMesh(geo, B.mat, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0;
    im.frustumCulled = false; im.castShadow = bud.shadow && lvl === 2; im.receiveShadow = true; im.userData.avLod = true; im.name = 'avlod' + lvl;
    let hull = null;
    if (bud.hull && lvl === 2) { hull = new THREE.InstancedMesh(geo, B.hull, cap); hull.instanceMatrix = im.instanceMatrix; hull.frustumCulled = false; hull.count = 0; hull.raycast = () => {}; hull.userData.avLod = true; hull.name = 'avlod_hull'; g.scene.add(hull); }
    im.raycast = () => {};
    g.scene.add(im);
    const n = e ? e.n : 0;
    if (old) { im.instanceMatrix.array.set(old.im.instanceMatrix.array); walk.array.set(old.walk.array); drop(old); } // (the ones already put this frame)
    e = { im, hull, geo, walk, cap, n, lvl }; L.m.set(lvl, e);
    return e;
  }
  function drop(e) { e.im.removeFromParent(); e.hull?.removeFromParent(); e.im.dispose(); e.hull?.dispose?.(); e.walk.array = null; }

  // ---- 1b: the banks (one per level): every look's geometry in one BatchedMesh, its outline sharing it
  const banks = [];
  const multi = () => !!g.R?.renderer?.extensions?.has?.('WEBGL_multi_draw');
  function bankMat(B) {
    const m = new THREE.MeshToonMaterial({ map: B.mat.map, gradientMap: B.mat.gradientMap, alphaTest: .5 }), walk = { value: null };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = folkClock; sh.uniforms.uWalk = walk;
      sh.vertexShader = sh.vertexShader
        .replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>\n' + SWING_B)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec3 fkP = vec3(position); fkSwing(fkP, objectNormal);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = fkP;');
    };
    m.customProgramCacheKey = () => 'folkWalkB1';
    return { mat: pxTwin(m), walk };
  }
  function bankHull(walk) {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { ...outlineMat.uniforms, uTime: folkClock, uWalk: walk },
      vertexShader: `uniform float px;
#include <batching_pars_vertex>
${SWING_B}
      void main(){
#include <batching_vertex>
        vec3 p = position, n = normal; fkSwing(p, n); vec4 mv = modelViewMatrix * batchingMatrix * vec4(p, 1.);
        vec3 nn = normalize(normalMatrix * mat3(batchingMatrix) * n); mv.xyz += nn * px * -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: outlineMat.fragmentShader,
    });
  }
  function walkTex(cap) { const s = Math.max(1, Math.ceil(Math.sqrt(cap))), t = new THREE.DataTexture(new Float32Array(s * s * 4), s, s, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }
  function bank(lvl, B) {
    let K = banks[lvl];
    if (!K) {
      const bud = avBudget(), { mat, walk } = bankMat(B), cap = 64, V = 65536, I = 196608;
      const bm = new THREE.BatchedMesh(cap, V, I, mat); bm.perObjectFrustumCulled = false; bm.sortObjects = false; bm.frustumCulled = false;
      bm.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); bm.castShadow = bud.shadow && lvl === 2; /* (the sphere: only the render list's ordering reads it, nothing is culled) */ bm.receiveShadow = true; bm.userData.avLod = true; bm.name = 'avbank' + lvl; bm.raycast = () => {};
      let hull = null;
      if (bud.hull && lvl === 2) { // (the outline: its own instances, the bank's geometry and geometry list)
        hull = new THREE.BatchedMesh(cap, 1, 1, bankHull(walk)); hull.geometry.dispose(); hull.geometry = bm.geometry; hull._geometryInfo = bm._geometryInfo;
        hull.boundingSphere = bm.boundingSphere; hull.perObjectFrustumCulled = false; hull.sortObjects = false; hull.frustumCulled = false; hull.castShadow = false; hull.receiveShadow = false; hull.userData.avLod = true; hull.name = 'avbank_hull'; hull.raycast = () => {};
      }
      walk.value = walkTex(cap);
      K = banks[lvl] = { bm, hull, walk, cap, lvl }; AVBATCH.banks++;
    }
    if (K.bm.material.map !== B.mat.map) K.bm.material.map = B.mat.map; // (a pool's atlas started again: every look on it is new)
    if (!K.bm.parent) { g.scene.add(K.bm); if (K.hull) g.scene.add(K.hull); }
    return K;
  }
  // a look's geometry in its bank (made room for when full: grown, the hull pointed at the new geometry)
  function addLook(K, B) {
    const G = withJoints(B), nv = G.attributes.position.count, ni = G.index.count, bm = K.bm;
    if (bm.unusedVertexCount < nv || bm.unusedIndexCount < ni) {
      bm.setGeometrySize(Math.max(bm._maxVertexCount * 2, bm._maxVertexCount + nv * 2), Math.max(bm._maxIndexCount * 2, bm._maxIndexCount + ni * 2));
      if (K.hull) { K.hull.geometry = bm.geometry; K.hull._visibilityChanged = true; }
    }
    return bm.addGeometry(G);
  }
  function addInst(K, gid) {
    if (K.bm.instanceCount >= K.bm.maxInstanceCount) {
      const cap = K.cap * 2; K.bm.setInstanceCount(cap); if (K.hull) K.hull.setInstanceCount(cap);
      const t = walkTex(cap); t.image.data.set(K.walk.value.image.data.subarray(0, Math.min(t.image.data.length, K.walk.value.image.data.length))); K.walk.value.dispose(); K.walk.value = t; K.cap = cap;
    }
    const id = K.bm.addInstance(gid); if (K.hull) K.hull.addInstance(gid);
    return id;
  }
  function dropLook(L) { for (const lvl in L.b || {}) { const e = L.b[lvl], K = banks[lvl]; if (!K) continue; for (const id of e.ids) { if (K.hull) K.hull.deleteInstance(id); } K.bm.deleteGeometry(e.gid); } L.b = null; }
  function putB(L, lvl, x, y, z, ry, walking, pace, phase) {
    const B = L.lv[lvl], K = bank(lvl, B), e = (L.b ||= {})[lvl] ||= { gid: addLook(K, B), ids: [], n: 0, shown: 0 };
    const j = e.n++; if (j >= e.ids.length) e.ids.push(addInst(K, e.gid));
    const id = e.ids[j];
    M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, ry), S1);
    K.bm.setMatrixAt(id, M); if (K.hull) K.hull.setMatrixAt(id, M);
    const d = K.walk.value.image.data; d[id * 4] = phase; d[id * 4 + 1] = 6.5 * pace; d[id * 4 + 2] = walking ? 1 : 0; K.used = true;
    return true;
  }
  function endB() {
    for (const L of looks.values()) if (L.b) for (const lvl in L.b) {
      const e = L.b[lvl], K = banks[lvl]; if (!K) continue;
      if (e.n !== e.shown) { for (let j = Math.min(e.n, e.shown); j < Math.max(e.n, e.shown); j++) { const v = j < e.n; K.bm.setVisibleAt(e.ids[j], v); if (K.hull) K.hull.setVisibleAt(e.ids[j], v); } e.shown = e.n; }
    }
    for (const K of banks) if (K) { const on = !!K.used; K.bm.visible = on; if (K.hull) K.hull.visible = on; if (on) K.walk.value.needsUpdate = true; K.used = false; }
  }
  let batched = false, mOk = null; // (the extension asked once the renderer is up; AVBATCH.on may be switched live)

  function begin() {
    if (mOk === null && g.R?.renderer) mOk = multi();
    batched = AVBATCH.on && !!mOk;
    for (const L of looks.values()) { for (const e of L.m.values()) e.n = 0; if (L.b) for (const lvl in L.b) L.b[lvl].n = 0; }
  }
  function put(key, lvl, x, y, z, ry, walking, pace, phase) {
    const L = looks.get(key); if (!L?.lv[lvl]) return false;
    if (batched) return putB(L, lvl, x, y, z, ry, walking, pace, phase);
    const e = mesh(L, lvl); if (!e) return false;
    const j = e.n++;
    M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, ry), S1);
    e.im.setMatrixAt(j, M); e.walk.setXYZ(j, phase, 6.5 * pace, walking ? 1 : 0);
    return true;
  }
  function end(dt) {
    // the walk's clock: folk.js's own, which a town's crowd drives when there is one (then left alone here)
    if (folkClock.value === clockSeen || Number.isNaN(clockSeen)) folkClock.value += dt;
    clockSeen = folkClock.value;
    const now = performance.now();
    if (banks.length) endB();
    for (const [key, L] of looks) {
      for (const e of L.m.values()) {
        e.im.count = e.n; e.im.visible = e.n > 0; if (e.hull) { e.hull.count = e.n; e.hull.visible = e.n > 0; }
        if (e.n) { e.im.instanceMatrix.needsUpdate = true; e.walk.needsUpdate = true; }
      }
      // a look nobody has worn for half a minute: its draws let go (its baked geometry too)
      if (now - L.used > 30000) { if (L.b) dropLook(L); for (const e of L.m.values()) drop(e); for (const B of L.lv) if (B) { B.geo.dispose(); B.mat.dispose(); B.hull.dispose(); } looks.delete(key); for (const q of [...queue.keys()]) if (q.slice(2) === key) queue.delete(q); }
    }
    // the atlas full and no look left on it: started again (new looks then get their textures back)
    if (!looks.size && poolFull(POOL)) resetPool(POOL);
    tick(now);
  }
  function clear() { for (const L of looks.values()) { if (L.b) dropLook(L); for (const e of L.m.values()) drop(e); for (const B of L.lv) if (B) { B.geo.dispose(); B.mat.dispose(); B.hull.dispose(); } } looks.clear(); queue.clear(); for (const K of banks) if (K) { K.bm.removeFromParent(); K.hull?.removeFromParent(); K.bm.dispose(); if (K.hull) { K.hull.geometry = new THREE.BufferGeometry(); K.hull.dispose(); } K.walk.value.dispose(); } banks.length = 0; }
  return { figure, begin, put, end, clear, looks, queue, banks, stats: () => ({ batched: !!batched, looks: looks.size, baked: [...looks.values()].reduce((n, L) => n + L.lv.filter(Boolean).length, 0), queued: queue.size, drawn: [...looks.values()].reduce((n, L) => n + [...L.m.values()].reduce((a, e) => a + e.n, 0) + Object.values(L.b || {}).reduce((a, e) => a + e.n, 0), 0) }) };
}
