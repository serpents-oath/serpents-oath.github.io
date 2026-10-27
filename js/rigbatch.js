// Character batching (Roy 27.10: "optimize it as best as you can"). A character rig is built from many small meshes (Val
// alone: 276 parts, 191 outline hulls), and each one costs the GPU driver a draw call in the view, another for its outline
// and another in the shadow pass: on a road Val was ~70% of every draw call in the frame, in a town the people were.
//
// Here the parts that hang still on the same moving bone are drawn as one: per bone and per material, one merged mesh
// (and one outline hull for it). Nothing about the rig changes for the game: every original part stays where it is, keeps
// its material, visibility, layers and raycasts, and code keeps changing them as before. Only while the main renderers
// draw (render.js R.render, through renderHooks) are the originals switched off and the merged copies switched on, and
// after the frame it is the other way round again, so a raycast, a traverse or any other renderer sees the rig as built.
//
// Which bones move is learned by watching: a new rig is drawn as it is for its first frames while the batch notes which
// pivots change; then the parts are merged under the nearest moving ancestor. Every frame the batch checks what it
// merged (each part's own transform, visibility, material, geometry, shadow flags and layers, and the transforms of the
// still pivots in between): a pivot that starts to move becomes a bone of its own, a part that keeps changing is left
// to draw by itself, and any other change re-merges only that bone's parts. Parts with an animated geometry, a shader
// of their own, transparency, skinning or morphs, or children other than their outline hull are never merged.
// ?nobatch turns it off (to compare).
import * as THREE from './three.module.min.js';
import { outlineMat, renderHooks } from './render.js';

const OFF = typeof location !== 'undefined' && /[?&]nobatch\b/.test(location.search);
const WATCH = 12; // frames a new rig is watched before it is batched
const FLIP_MAX = 6, FLIP_WIN = 90; // a part that changes more than this often in this many frames draws by itself
const batches = new Set();
export const ST = { builds: 0, full: 0, buildMs: 0, syncMs: 0, why: {} }; // (tools/perf-probe.js)
const why = (k) => { ST.why[k] = (ST.why[k] || 0) + 1; };
let frameNo = 0, rafN = 0, synced = -1;
if (typeof requestAnimationFrame !== 'undefined') { const tick = () => { rafN++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); } // (one check per frame, however many renders it makes)

// the merged hulls' material: the outline's own shader and uniforms (render.js sets its width every frame), casting its
// shadow from the front faces like every other part (a back-side material would cast from its back faces)
let HULL = null;
const hullMat = () => HULL || (HULL = Object.assign(new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: outlineMat.uniforms, vertexShader: outlineMat.vertexShader, fragmentShader: outlineMat.fragmentShader }), { shadowSide: THREE.BackSide }));
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();
const MAT_ORB = THREE.Material.prototype.onBeforeRender, OBJ_ORB = THREE.Object3D.prototype.onBeforeRender;

// a part that can be merged at all (its kind, not its state)
function mergeable(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.outline || o.userData.rbProxy) return false;
  if (o.userData.fx || o.userData.cloth || o.userData.dynamic || o.userData.noBatch || o.onBeforeRender !== OBJ_ORB) return false;
  const g = o.geometry;
  if (!g?.attributes?.position || g.morphAttributes?.position || g.attributes.tangent || g.drawRange.count !== Infinity || g.drawRange.start) return false;
  const ms = Array.isArray(o.material) ? o.material : [o.material];
  for (const m of ms) if (!m || m.transparent || m.isShaderMaterial || m.onBeforeRender !== MAT_ORB || m.wireframe) return false;
  if (Array.isArray(o.material) && !g.groups.length) return false;
  for (const c of o.children) if (!(c.userData.outline && c.isMesh && c.material === outlineMat && c.geometry === g && !c.children.length)) return false;
  return true;
}
const hasHull = (o) => o.children.some((c) => c.userData.outline);
// plain coloured materials (no texture, no vertex colours) that differ only in their colour merge into one, the colour
// moving into the vertices: a shared copy with vertex colours and a white base stands in for all of them
const BOC = THREE.Material.prototype.onBeforeCompile;
const canTint = (m) => m.onBeforeCompile === BOC && (m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial) && !m.map && !m.vertexColors && !m.alphaMap && !m.lightMap && !m.normalMap && !m.bumpMap && !m.emissiveMap && !m.aoMap && !m.envMap;
const tintSig = (m) => [m.type, m.side, m.gradientMap?.id ?? '', m.emissive?.getHex() ?? '', m.emissiveIntensity, m.opacity, m.flatShading, m.fog, m.depthTest, m.depthWrite, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.alphaTest, m.blending, m.colorWrite, m.toneMapped, !!m.pxv, Object.keys(m.defines || {}).sort().join('+')].join(',');
const matKey = (m) => (canTint(m) ? 't:' + tintSig(m) : 'm:' + m.id);
const TINTS = new Map();
function tintMat(m) {
  const k = tintSig(m); let t = TINTS.get(k);
  if (!t) {
    t = m.clone(); t.color.set(1, 1, 1); t.vertexColors = true; t.defines = Object.assign({}, m.defines);
    if (m.pxv) Object.defineProperty(t, 'pxv', { value: true }); // (render.js pxRig: already the pixel-shaded twin)
    TINTS.set(k, t);
  }
  return t;
}
const colSig = (o) => (Array.isArray(o.material) ? o.material.map((m) => m?.color?.getHex()).join() : o.material?.color?.getHex());
const emSig = (o) => (Array.isArray(o.material) ? o.material.map((m) => m?.emissive?.getHex()).join() : o.material?.emissive?.getHex());
const attrSig = (g) => Object.keys(g.attributes).sort().map((k) => `${k}:${g.attributes[k].itemSize}`).join(',');

const kids = (o) => { let n = 0; for (const c of o.children) if (!c.userData.rbProxy) n++; return n; };
// the state of a node the batch relies on, as one array; changed() compares and refreshes it
function snap(o, s = []) {
  const p = o.position, q = o.quaternion, k = o.scale;
  s[0] = p.x; s[1] = p.y; s[2] = p.z; s[3] = q.x; s[4] = q.y; s[5] = q.z; s[6] = q.w; s[7] = k.x; s[8] = k.y; s[9] = k.z;
  s[10] = o.visible; s[11] = o.layers.mask; s[12] = kids(o); s[21] = o.matrixAutoUpdate;
  if (o.isMesh) { s[13] = o.material; s[14] = o.geometry; s[15] = o.geometry?.attributes.position?.version; s[16] = o.castShadow; s[17] = o.receiveShadow; s[18] = o.renderOrder; s[19] = o.frustumCulled; s[20] = o.customDepthMaterial; s[22] = colSig(o); s[23] = emSig(o); }
  return s;
}
// 0 nothing, 1 transform, 2 anything else (visibility, material...), 3 both; 4: its children changed (parts added or taken off)
function changed(o, s) {
  const p = o.position, q = o.quaternion, k = o.scale;
  let r = 0;
  if (s[0] !== p.x || s[1] !== p.y || s[2] !== p.z || s[3] !== q.x || s[4] !== q.y || s[5] !== q.z || s[6] !== q.w || s[7] !== k.x || s[8] !== k.y || s[9] !== k.z) r |= 1;
  if (s[10] !== o.visible || s[11] !== o.layers.mask || s[12] !== kids(o) || s[21] !== o.matrixAutoUpdate) r |= 2;
  else if (o.isMesh && (s[13] !== o.material || s[14] !== o.geometry || s[15] !== o.geometry?.attributes.position?.version || s[16] !== o.castShadow || s[17] !== o.receiveShadow || s[18] !== o.renderOrder || s[19] !== o.frustumCulled || s[20] !== o.customDepthMaterial || s[22] !== colSig(o) || s[23] !== emSig(o))) r |= 2;
  const k4 = s[12] !== kids(o) ? 4 : 0;
  if (r) snap(o, s);
  return r | k4;
}

// pieces of one source mesh in its anchor's space: [{material, geo, start, count, M, det}] (one per geometry group)
function pieces(o, M) {
  const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count, det = M.determinant();
  if (!Array.isArray(o.material)) return [{ material: o.material, g, start: 0, count: n, M, det }];
  return g.groups.map((gr) => ({ material: o.material[gr.materialIndex], g, start: gr.start, count: Math.min(gr.count, n - gr.start), M, det })).filter((p) => p.material && p.count > 0);
}
// one geometry from pieces (all with the same attribute layout), in the anchor's space, as plain triangles
function mergePieces(list, tint, bare) {
  const g0 = list[0].g, names = tint || bare ? ['position', 'normal'] : Object.keys(g0.attributes); // (a plain colour reads no uv; a hull, positions and normals)
  let n = 0; for (const p of list) n += p.count;
  const out = {}; for (const k of names) out[k] = new Float32Array(n * g0.attributes[k].itemSize);
  const cl = tint && !bare ? new Float32Array(n * 3) : null;
  let w = 0;
  for (const p of list) {
    const idx = p.g.index, nm = _n.getNormalMatrix(p.M), flip = p.det < 0;
    for (let i = 0; i < p.count; i++) {
      // with a mirroring transform the triangle's 2nd and 3rd corners swap, so it still faces out
      let j = p.start + i; if (flip) { const c = i % 3; if (c === 1) j++; else if (c === 2) j--; }
      const v = idx ? idx.getX(j) : j;
      for (const k of names) {
        const a = p.g.attributes[k], s = a.itemSize, d = out[k], o = w * s;
        if (k === 'position') { _v.fromBufferAttribute(a, v).applyMatrix4(p.M); d[o] = _v.x; d[o + 1] = _v.y; d[o + 2] = _v.z; }
        else if (k === 'normal') { _v.fromBufferAttribute(a, v).applyMatrix3(nm).normalize(); d[o] = _v.x; d[o + 1] = _v.y; d[o + 2] = _v.z; }
        else { d[o] = a.getX(v); if (s > 1) d[o + 1] = a.getY(v); if (s > 2) d[o + 2] = a.getZ(v); if (s > 3) d[o + 3] = a.getW(v); }
      }
      if (cl) { const c = p.material.color; cl[w * 3] = c.r; cl[w * 3 + 1] = c.g; cl[w * 3 + 2] = c.b; }
      w++;
    }
  }
  const geo = new THREE.BufferGeometry();
  for (const k of names) geo.setAttribute(k, new THREE.BufferAttribute(out[k], g0.attributes[k].itemSize));
  if (cl) geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  geo.userData.rb = true;
  return geo;
}

class RigBatch {
  constructor(root) {
    this.root = root; this.born = frameNo; this.ready = false; this.seen = frameNo;
    this.moving = new Set([root]); // anchors: the root, pivots seen moving, parts that draw by themselves
    this.live = new Set(); // parts left to draw by themselves
    this.flips = new Map(); // part -> frames it changed in (recent)
    this.snaps = new Map(); // node -> snapshot (every node under the root but the batch's own)
    this.anchors = new Map(); // anchor -> { proxies: [mesh], sources: [mesh], stale }
    this.collect();
  }
  collect() {
    this.snaps.clear();
    const walk = (o) => { this.snaps.set(o, snap(o)); for (const c of o.children) if (!c.userData.rbProxy && !c.userData.outline) walk(c); };
    walk(this.root);
  }
  // the nearest anchor above a node and the transform from it, or null when a still parent is hidden on the way
  anchorOf(o) {
    if (!o.visible) return null;
    if (o.matrixAutoUpdate) o.updateMatrix();
    const M = new THREE.Matrix4().copy(o.matrix); let a;
    for (a = o.parent; a && !this.moving.has(a) && !this.live.has(a); a = a.parent) {
      if (!a.visible) return null;
      if (a.matrixAutoUpdate) a.updateMatrix();
      M.premultiply(a.matrix);
    }
    return a ? [a, M] : null;
  }
  // (re)merge the parts under one anchor, or under all of them
  build(only) {
    const t0 = performance.now(); ST.builds++; if (!only) ST.full++;
    try { this.build0(only); } finally { ST.buildMs += performance.now() - t0; }
  }
  build0(only) {
    const want = new Map(); // anchor -> [source, M][]
    for (const o of this.snaps.keys()) {
      if (o === this.root || this.live.has(o) || this.moving.has(o) || !mergeable(o)) continue;
      const am = this.anchorOf(o); if (!am) continue;
      if (only && am[0] !== only) continue;
      (want.get(am[0]) || want.set(am[0], []).get(am[0])).push([o, am[1]]);
    }
    for (const [a, rec] of this.anchors) if (!only || a === only) { this.drop(rec); this.anchors.delete(a); }
    for (const [a, list] of want) {
      const groups = new Map();
      for (const [o, M] of list) {
        for (const p of pieces(o, M)) {
          const mk = matKey(p.material), tint = mk[0] === 't';
          // (a part with an outline hull casts its shadow through the bone's merged hull, see below)
          const k = `${mk}|${o.castShadow && !hasHull(o)}|${o.receiveShadow}|${o.renderOrder}|${o.frustumCulled}|${o.layers.mask}|${o.customDepthMaterial?.id ?? ''}|${tint ? 'pn' : attrSig(o.geometry)}`;
          const e = groups.get(k) || groups.set(k, { o, material: tint ? tintMat(p.material) : p.material, tint, list: [], src: new Set() }).get(k);
          e.list.push(p); e.src.add(o);
        }
      }
      // a part is swapped out only when every piece of it is drawn by a merged copy: the groups shared by two parts or more,
      // and then every other group holding a piece of a part that is swapped out (a many-material part's odd piece)
      // every part of a bone with two parts or more (their hulls and shadows merge, if nothing else); a bone's one part when
      // two of its own pieces merge (a many-material part)
      const out = new Set(); if (list.length > 1) for (const [o] of list) out.add(o); else for (const e of groups.values()) if (e.list.length > 1) for (const o of e.src) out.add(o);
      const rec = { proxies: [], sources: new Set() };
      for (const e of groups.values()) {
        if (![...e.src].some((o) => out.has(o))) continue; // (a part whose material no other part on its bone shares stays as it is)
        const geo = mergePieces(e.list, e.tint), m = new THREE.Mesh(geo, e.material), o = e.o;
        m.castShadow = o.castShadow && !hasHull(o); m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.frustumCulled = o.frustumCulled;
        m.layers.mask = o.layers.mask; m.customDepthMaterial = o.customDepthMaterial; m.visible = false; m.raycast = () => {};
        m.userData.rbProxy = true; m.name = 'rb';
        a.add(m); rec.proxies.push(m);
        for (const s of e.src) rec.sources.add(s);
      }
      // the outline hulls of the swapped parts: one per bone (two when some of them cast a shadow and some don't). The hull
      // also casts the shadow of the parts it outlines: the shadow pass draws its plain geometry (the push outwards is in
      // the outline's own vertex shader, which only the view runs), so the shadow is theirs exactly, in one draw
      const hulls = new Map();
      for (const [o, M] of list) {
        if (!rec.sources.has(o) || !hasHull(o)) continue;
        const k = `${o.castShadow}|${o.layers.mask}`, e = hulls.get(k) || hulls.set(k, { o, list: [] }).get(k);
        const g = o.geometry; e.list.push({ material: null, g, start: 0, count: g.index ? g.index.count : g.attributes.position.count, M, det: M.determinant() });
      }
      for (const e of hulls.values()) {
        const h = new THREE.Mesh(mergePieces(e.list, false, true), hullMat()); h.userData.outline = true; h.userData.rbProxy = true; h.name = 'rbhull';
        h.castShadow = e.o.castShadow; h.receiveShadow = false; h.layers.mask = e.o.layers.mask; h.visible = false; h.raycast = () => {};
        a.add(h); rec.proxies.push(h);
      }
      if (rec.proxies.length) this.anchors.set(a, rec);
    }
  }
  drop(rec) { for (const m of rec.proxies) { m.parent?.remove(m); m.geometry.dispose(); } rec.proxies.length = 0; }
  dispose() { for (const rec of this.anchors.values()) this.drop(rec); this.anchors.clear(); }
  // the anchor whose merged parts a change under node o touches
  ownerAnchor(o) { for (let a = o.parent; a; a = a.parent) if (this.moving.has(a) || this.live.has(a)) return a; return this.root; }
  sync() {
    if (frameNo - this.born < WATCH) { // watching: which pivots move (a node set by hand, matrixAutoUpdate off, counts as moving)
      let grew = false;
      for (const [o, s] of this.snaps) {
        const c = changed(o, s); if (c & 4) grew = true;
        if (c & 1 || !o.matrixAutoUpdate) { if (o.isMesh) this.live.add(o); else this.moving.add(o); }
      }
      if (grew) this.collect();
      return;
    }
    if (!this.ready) { this.ready = true; this.collect(); this.build(); return; }
    let full = false; const touched = new Set();
    for (const [o, s] of this.snaps) {
      const c = changed(o, s); if (!c) continue;
      if (c & 4) { full = true; why('parts added/removed'); break; }
      if (o === this.root) continue;
      if (this.moving.has(o) || this.live.has(o)) continue; // (a bone, or a part drawing itself: its merged parts follow it as they are)
      if ((c & 1 || !o.matrixAutoUpdate) && !o.isMesh) { this.moving.add(o); touched.add(this.ownerAnchor(o)); touched.add(o); why('pivot moves'); continue; }
      if (o.isMesh) {
        const f = (this.flips.get(o) || []).filter((t) => frameNo - t < FLIP_WIN); f.push(frameNo); this.flips.set(o, f);
        if (c & 1 || f.length > FLIP_MAX) { this.live.add(o); why(c & 1 ? 'part moves' : 'part flips'); } else why('part changed');
        touched.add(this.ownerAnchor(o));
      } else { touched.add(this.ownerAnchor(o)); why('pivot shown/hidden'); }
    }
    if (full) { this.dispose(); this.collect(); this.build(); return; }
    for (const a of touched) this.build(a);
  }
  attached() { let a = this.root; while (a.parent) a = a.parent; return a.isScene; }
  show(on) {
    for (const rec of this.anchors.values()) {
      for (const m of rec.proxies) m.visible = on;
      for (const s of rec.sources) s.visible = !on;
    }
  }
}

// the main loop's hook (render.js renderHooks): before a renderer draws, every batch is checked and swapped in; after,
// swapped back. A rig that has left the scene for a while is let go.
let shown = [];
let enabled = true;
export function setRigBatch(on) { enabled = !!on; } // (tests: the same frame with and without)
renderHooks.pre.push(() => {
  if (!enabled) { shown = []; return; }
  const check = synced !== rafN; synced = rafN; if (check) frameNo++;
  shown = [];
  for (const b of batches) {
    if (!b.attached()) { if (frameNo - b.seen > 600) { b.dispose(); batches.delete(b); b.root.userData.rb = null; } continue; }
    b.seen = frameNo;
    if (!b.root.visible) continue;
    try { if (check) { const t0 = performance.now(); b.sync(); ST.syncMs += performance.now() - t0; } b.show(true); shown.push(b); } catch (e) { console.warn('[rigbatch]', e); b.show(false); b.dispose(); batches.delete(b); b.root.userData.rb = 'off'; }
  }
});
renderHooks.post.push(() => { for (const b of shown) b.show(false); shown = []; });

// a rig to batch (models.js animateRig: every character the game animates)
export function batchRig(r) {
  const root = r?.root; if (OFF || !root || root.userData.rb) return;
  const b = new RigBatch(root); root.userData.rb = b; batches.add(b);
}
export const rigBatchStats = () => { let p = 0, s = 0; for (const b of batches) for (const r of b.anchors.values()) { p += r.proxies.length; s += r.sources.size; } return { rigs: batches.size, proxies: p, sources: s }; };
// (tools/perf-probe.js) why a rig's parts are or aren't merged
export function rigBatchWhy(root) {
  const b = root?.userData.rb; if (!b || typeof b !== 'object') return null;
  let sample = null; const why = {}, detail = {}, add = (k) => { why[k] = (why[k] || 0) + 1; };
  const merged = new Set(); for (const r of b.anchors.values()) for (const s of r.sources) merged.add(s);
  for (const o of b.snaps.keys()) {
    if (!o.isMesh) continue;
    let vis = true; for (let a = o; a; a = a.parent) if (!a.visible) vis = false;
    if (!vis) { add('hidden'); continue; }
    if (merged.has(o)) { add('merged'); continue; }
    if (b.live.has(o)) { add('live'); continue; }
    if (b.moving.has(o)) { add('anchor'); continue; }
    if (!mergeable(o)) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      add(o.userData.fx ? 'fx' : o.userData.cloth ? 'cloth' : ms.some((m) => m?.transparent) ? 'transparent' : ms.some((m) => m?.isShaderMaterial) ? 'shader' : o.children.some((c) => !c.userData.outline) ? 'children' : o.onBeforeRender !== OBJ_ORB ? 'obr' : 'other');
      continue;
    }
    add('alone');
    const ms = Array.isArray(o.material) ? o.material : [o.material], am = b.anchorOf(o);
    let peers = 0; if (am) for (const q of b.snaps.keys()) if (q !== o && q.isMesh && mergeable(q) && !b.live.has(q) && !b.moving.has(q)) { const x = b.anchorOf(q); if (x && x[0] === am[0]) peers++; }
    const k = `${ms.map((m) => (m.map ? 'map' : canTint(m) ? 'tint' : m.onBeforeCompile !== BOC ? 'obc' : 'plain:' + m.type)).join('/')} peers${Math.min(peers, 3)}`;
    detail[k] = (detail[k] || 0) + 1;
    if (peers === 1 && !sample) {
      const q = [...b.snaps.keys()].find((x) => x !== o && x.isMesh && mergeable(x) && !b.live.has(x) && !b.moving.has(x) && b.anchorOf(x)?.[0] === am[0]);
      const desc = (x) => ({ name: x.name, cs: x.castShadow, rs: x.receiveShadow, ro: x.renderOrder, fc: x.frustumCulled, lm: x.layers.mask, hull: hasHull(x), merged: merged.has(x), keys: (Array.isArray(x.material) ? x.material : [x.material]).map(matKey), anchorIsLive: b.live.has(am[0]), anchorType: am[0].type + ':' + am[0].name, anchorRec: !!b.anchors.get(am[0]) });
      sample = [desc(o), q && desc(q)];
    }
  }
  return { sample, why, detail, anchors: b.anchors.size, moving: b.moving.size, live: b.live.size };
}
