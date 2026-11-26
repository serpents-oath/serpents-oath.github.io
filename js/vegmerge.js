// perfmd166 increment 5 (coordinator 16.11: the archer village's ~35 vegetation draws; picture exact): VEGMERGE.
// Every chunk (chunks.js, 64 m) draws its plants as one instanced mesh a kind (oaks, pines, bushes, tufts, rocks...), all
// standing at the world's origin with the same shape and material as the same kind in the next chunk: in a village the
// 3-4 chunks in view drew the same oak 3-4 times over. Here, for the main view only, the chunk meshes of one kind that
// three would draw this frame (in the camera's frustum by three's own test, shown, on layer 0) are drawn as one instanced
// mesh holding all their instances, copied as they are (the same matrices and colours in the same frame of reference).
// How: inside R.render (render.js renderHooks) the scene's onBeforeRender, which three calls after the camera's matrices
// and before it lists what to draw, hides those chunk meshes and shows the merged one; the sun's shadow pass, which
// three draws after the list is made, finds them shown again (its shadows are the chunk meshes' own, as before); after
// R.render all is as before (raycasts, the see-through's candidates, the camera's rules, other renders see the chunk
// meshes). A chunk mesh the see-through has swapped to its ghost (userData.stGhost), hidden, emptied, moved or otherwise
// different is left to draw itself; a merged mesh is copied again only when its members or their instances change (the
// camera turning brings chunks in and out). Same triangles, matrices, colours and materials: the same picture; only the
// order of opaque draws can differ. ?vegmerge=0 (or ?opt166=0).
import * as THREE from './three.module.min.js';
import { renderHooks, OPT166 } from './render.js';

export const VEGMERGE = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]vegmerge=0\b/.test(location.search)) };
export const vegStats = { sets: 0, members: 0, copies: 0 };
let MGR = null, ROOT = null, SCENE = null, inR = false, ren = null;
const SETS = new Map(); // key -> { im, sig, cap, used }
const hid = []; // the members hidden for this frame's list
let shown = [];
// the chunk manager (chunks.js ChunkManager) and the scene its chunks are added to
export function vegMergeAttach(mgr, scene) {
  MGR = mgr;
  if (!ROOT && scene) {
    SCENE = scene; ROOT = new THREE.Group(); ROOT.name = 'vegmerge'; ROOT.matrixAutoUpdate = false; scene.add(ROOT);
    const prev = scene.onBeforeRender; // (none in this game; kept if one comes)
    scene.onBeforeRender = function (r, s, cam, rt) { prev.call(this, r, s, cam, rt); if (inR && cam && !rt?.isWebGLCubeRenderTarget) swapIn(cam); };
  }
  if (!renderHooks.pre.includes(pre)) { renderHooks.pre.push(pre); renderHooks.post.push(post); }
}
const I4 = new THREE.Matrix4(), _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
const isId = (m) => { const e = m.elements, f = I4.elements; for (let i = 0; i < 16; i++) if (e[i] !== f[i]) return false; return true; };
function okMember(o) {
  if (!o.isInstancedMesh || !o.visible || o.count <= 0 || o.userData.stGhost || !o.userData.kind || o.children.length) return false;
  const m = o.material; if (!m || Array.isArray(m) || !m.visible || m.transparent || o.renderOrder !== 0 || o.layers.mask !== 1) return false;
  if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || o.geometry.morphAttributes?.position || o.morphTexture) return false;
  return isId(o.matrixWorld);
}
const keyOf = (o) => o.geometry.id + '|' + o.material.id + '|' + (o.customDepthMaterial?.id ?? '') + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + (o.instanceColor ? 'c' : '');
const groups = new Map(), pool = [];
function gather(cam, fr = null) {
  for (const L of groups.values()) { L.length = 0; pool.push(L); }
  groups.clear();
  if (!fr) { fr = _fr; fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth); }
  const sh = fr !== _fr; // (the sun's shadow pass: its casters, by the shadow camera's frustum)
  for (const ch of MGR.chunks.values()) {
    const gr = ch.group; if (!gr || !gr.visible || gr.parent !== SCENE || !gr.layers.test(cam.layers)) continue;
    const C = gr.children;
    for (let i = 0; i < C.length; i++) {
      const o = C[i]; if (!okMember(o) || (sh && !o.castShadow)) continue;
      if (o.frustumCulled && !fr.intersectsObject(o)) continue; // (three's own test: what it would draw)
      const sig = o.material.id * 4 + (o.castShadow ? 2 : 0) + (o.receiveShadow ? 1 : 0);
      if (o.userData.vmSig !== sig || o.userData.vmGeo !== o.geometry) { o.userData.vmKey = keyOf(o); o.userData.vmSig = sig; o.userData.vmGeo = o.geometry; }
      let L = groups.get(o.userData.vmKey); if (!L) { L = pool.pop() || []; groups.set(o.userData.vmKey, L); }
      L.push(o);
    }
  }
}
function sigOf(L) { let s = L.length; for (let i = 0; i < L.length; i++) { const o = L[i]; s = (s * 31 + o.id) % 1e9; s = (s * 31 + o.instanceMatrix.version) % 1e9; s = (s * 31 + (o.instanceColor?.version ?? 0)) % 1e9; s = (s * 31 + o.count) % 1e9; } return s; }
function build(S, L) {
  let n = 0; for (const o of L) n += o.count;
  const o0 = L[0];
  if (!S.im || S.cap < n || S.im.geometry !== o0.geometry || !!S.im.instanceColor !== !!o0.instanceColor) {
    if (S.im) { S.im.removeFromParent(); S.im.dispose(); }
    S.cap = Math.ceil(n * 1.5) + 16;
    const im = new THREE.InstancedMesh(o0.geometry, o0.material, S.cap); im.name = 'vegmerge'; im.userData.vmProxy = true; im.matrixAutoUpdate = false;
    if (o0.instanceColor) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(S.cap * 3), 3);
    im.visible = false; im.castShadow = false; im.frustumCulled = false; im.raycast = () => {}; ROOT.add(im); S.im = im;
  }
  const im = S.im; im.material = o0.material; im.receiveShadow = o0.receiveShadow;
  const M = im.instanceMatrix.array, Cc = im.instanceColor?.array; let j = 0;
  for (const o of L) {
    M.set(o.instanceMatrix.array.subarray(0, o.count * 16), j * 16);
    if (Cc) Cc.set(o.instanceColor.array.subarray(0, o.count * 3), j * 3);
    j += o.count;
  }
  im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  vegStats.copies++;
}
function pre(R) {
  if (!VEGMERGE.on || !MGR || !ROOT?.parent) { for (const SS of [SETS, SETS_S]) if (SS.size) { for (const S of SS.values()) { S.im?.removeFromParent(); S.im?.dispose(); } SS.clear(); } return; }
  inR = true; ren = R?.renderer || ren;
  const sm = ren?.shadowMap; if (sm && !sm.vmWrap) { // (the shadow pass finds the chunk meshes shown again)
    const draw = sm.render; sm.vmWrap = true;
    sm.render = function (lights, scene, cam) {
      restore();
      const sun = shadowSun(lights, scene);
      if (!sun) return draw.apply(this, arguments);
      swapShadow(sun);
      try { return draw.apply(this, arguments); } finally { restore(); for (let i = 0; i < shownS.length; i++) shownS[i].visible = false; shownS.length = 0; }
    };
  }
}
// VEGMERGE's shadow half (the same for the sun's pass): when the sun is the only light casting this pass, its casters among
// the chunk meshes (in the shadow camera's frustum by three's own test, which uses the matrices the pass is about to set:
// updateMatrices is called the same way first) are drawn into its map as one per kind; the depth of the same instances,
// in any order, is the same map
const SETS_S = new Map(), shownS = [];
function shadowSun(lights, scene) {
  if (!VEGMERGE.on || !inR || scene !== SCENE || !lights || lights.length !== 1) return null;
  const sm = ren.shadowMap; if (!sm.enabled || (sm.autoUpdate === false && sm.needsUpdate === false)) return null;
  const L = lights[0]; if (!L.isDirectionalLight || !L.castShadow || !L.shadow || L.shadow.autoUpdate === false && L.shadow.needsUpdate === false) return null;
  return L;
}
function swapShadow(L) {
  const sh = L.shadow; sh.updateMatrices(L);
  gather(sh.camera, sh.getFrustum());
  merge(SETS_S, shownS, true);
  if (TERRSH.on) terrMerge(TSS, sh.camera, sh.getFrustum(), shownS);
}
// TERRSH (towns2, Roy 26.11: FPS drops in the masters' towns; a town's ground was 4-6 draws in the view and 5-6 more in the
// sun's pass, one a 64 m chunk): the chunks' ground meshes that three would draw (shown, on layer 0, in the camera's frustum
// by three's own test; for the sun's pass the casting ones in the shadow camera's) are drawn as one mesh holding all their
// triangles. A chunk's ground stands at the world's origin with its vertices in world metres (chunks.js Chunk.make), so
// the joined copy holds the very same numbers (every attribute, as the chunk has it) under the same identity matrix, with
// the same material and shadow flags: the same pixels, and the same depths in the map (only the order of opaque draws
// that share no pixel changes). Copied again only when the set of chunks changes. ?terrsh=0: a draw a chunk, as before
export const TERRSH = { on: !(typeof location !== 'undefined' && /[?&]terrsh=0\b/.test(location.search)), sets: 0, members: 0, copies: 0 };
const TSV = { L: [], sig: -1, im: null, cap: 0, icap: 0, cast: false }, TSS = { L: [], sig: -1, im: null, cap: 0, icap: 0, cast: true };
const OBS = THREE.Object3D.prototype.onBeforeShadow, ORB = THREE.Object3D.prototype.onBeforeRender;
function okGround(o, cast) {
  if (!o || !o.isMesh || !o.userData.terrain || !o.visible || (cast && !o.castShadow) || o.layers.mask !== 1 || o.children.length || o.isInstancedMesh || o.renderOrder !== 0) return false;
  const m = o.material, g = o.geometry; if (!m || Array.isArray(m) || !m.visible || m.transparent || o.customDepthMaterial || o.onBeforeShadow !== OBS || o.onBeforeRender !== ORB) return false;
  if (!g.index || g.drawRange.start !== 0 || g.drawRange.count !== Infinity || g.morphAttributes?.position || !g.attributes.position || g.attributes.position.itemSize !== 3 || g.groups.length) return false;
  return isId(o.matrixWorld);
}
function terrMerge(T, cam, fr, out) {
  const L = T.L; L.length = 0; let mat = null, cs = false, rs = false;
  for (const ch of MGR.chunks.values()) {
    const gr = ch.group; if (!gr || !gr.visible || gr.parent !== SCENE || !gr.layers.test(cam.layers) || !isId(gr.matrixWorld)) continue;
    const o = ch.mesh; if (!o || o.parent !== gr || !okGround(o, T.cast)) continue;
    if (mat === null) { mat = o.material; cs = o.castShadow; rs = o.receiveShadow; } else if (o.material !== mat || o.castShadow !== cs || o.receiveShadow !== rs) continue; // (one material and the same flags: all of them, as built)
    if (o.frustumCulled && !fr.intersectsObject(o)) continue; // (three's own test: what it would draw)
    L.push(o);
  }
  if (L.length < 2) return;
  const g0 = L[0].geometry; let sig = (mat.id * 31 + L.length) % 1e9; // (no string a frame)
  for (let i = 0; i < L.length; i++) { const g = L[i].geometry; if (!sameAttrs(g, g0)) return; sig = (sig * 31 + g.id) % 1e9; sig = (sig * 31 + g.attributes.position.version) % 1e9; sig = (sig * 31 + g.index.version) % 1e9; }
  if (sig !== T.sig || !T.im) { terrBuild(T, L); T.sig = sig; }
  const im = T.im; im.material = mat; im.castShadow = T.cast; im.receiveShadow = rs;
  for (let i = 0; i < L.length; i++) { L[i].visible = false; hid.push(L[i]); }
  im.visible = true; out.push(im); TERRSH.sets++; TERRSH.members += L.length;
}
function sameAttrs(g, g0) { // (the same attributes, kinds and sizes as the first chunk's; the shadow copy needs the positions only)
  const A = g.attributes, B = g0.attributes; let n = 0;
  for (const k in B) { const a = A[k], b = B[k]; n++; if (!a || a.itemSize !== b.itemSize || a.normalized !== b.normalized || a.array.constructor !== b.array.constructor || a.isInterleavedBufferAttribute || a.count !== a.array.length / a.itemSize) return false; }
  for (const k in A) n--; return n === 0;
}
function terrBuild(T, L) {
  let nv = 0, ni = 0; for (const o of L) { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; }
  const g0 = L[0].geometry, names = T.cast ? ['position'] : Object.keys(g0.attributes); let im = T.im;
  if (!im || T.cap < nv || T.icap < ni || (!T.cast && names.some((k) => !im.geometry.attributes[k]))) {
    if (im) { im.removeFromParent(); im.geometry.dispose(); }
    T.cap = Math.ceil(nv * 1.5); T.icap = Math.ceil(ni * 1.5);
    const g = new THREE.BufferGeometry();
    for (const k of names) { const b = g0.attributes[k]; g.setAttribute(k, new THREE.BufferAttribute(new b.array.constructor(T.cap * b.itemSize), b.itemSize, b.normalized)); }
    g.setIndex(new THREE.BufferAttribute(T.cap > 65535 ? new Uint32Array(T.icap) : new Uint16Array(T.icap), 1));
    im = T.im = new THREE.Mesh(g, L[0].material); im.name = 'terrsh'; im.userData.vmProxy = true; im.matrixAutoUpdate = false; im.frustumCulled = false;
    im.visible = false; im.raycast = () => {}; ROOT.add(im);
  }
  const g = im.geometry, I = g.index.array; let v = 0, k = 0;
  for (const o of L) {
    const G = o.geometry, x = G.index.array, c = G.attributes.position.count;
    for (const n of names) { const a = G.attributes[n]; g.attributes[n].array.set(a.array.subarray(0, c * a.itemSize), v * a.itemSize); }
    for (let i = 0; i < x.length; i++) I[k + i] = x[i] + v;
    v += c; k += x.length;
  }
  for (const n of names) { g.attributes[n].needsUpdate = true; g.attributes[n].clearUpdateRanges(); g.attributes[n].addUpdateRange(0, v * g.attributes[n].itemSize); }
  g.index.needsUpdate = true; g.index.clearUpdateRanges(); g.index.addUpdateRange(0, k); g.setDrawRange(0, k);
  TERRSH.copies++;
}
function merge(SS, out, cast) {
  for (const [k, L] of groups) {
    if (L.length < 2) continue;
    let S = SS.get(k); if (!S) SS.set(k, S = { im: null, sig: -1, cap: 0, used: 0, idle: 0 });
    const sig = sigOf(L); if (sig !== S.sig || !S.im) { build(S, L); S.sig = sig; }
    S.im.castShadow = cast; S.im.customDepthMaterial = cast ? L[0].customDepthMaterial : undefined;
    S.used = 1;
    for (let i = 0; i < L.length; i++) { L[i].visible = false; hid.push(L[i]); }
    S.im.visible = true; out.push(S.im); vegStats.sets++; vegStats.members += L.length;
  }
  for (const [k, S] of SS) { if (!S.used && ++S.idle > 300) { S.im?.removeFromParent(); S.im?.dispose(); SS.delete(k); } else if (S.used) { S.used = 0; S.idle = 0; } } // (a set not drawn for ~5 s: let go)
}
function swapIn(cam) {
  gather(cam);
  vegStats.sets = 0; vegStats.members = 0;
  merge(SETS, shown, false);
  if (TERRSH.on) terrMerge(TSV, cam, _fr, shown);
}
function restore() { for (let i = 0; i < hid.length; i++) hid[i].visible = true; hid.length = 0; }
function post() {
  inR = false; restore();
  for (let i = 0; i < shown.length; i++) shown[i].visible = false; shown.length = 0;
}
