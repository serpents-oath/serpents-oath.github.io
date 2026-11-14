// perf158 (Roy 14.11: "15-20 FPS ... especially in the MASTER villages"): "does this ray hit this mesh?" without testing every
// triangle. three's Mesh.raycast tests all of a mesh's triangles once the ray passes its bounds; a village or a town baked into
// one mesh per material (props.js bake, mastervil.js) spans the whole place, so every see-through ray (seethru.js, up to six
// rays per hiding thing, ~22 times a second) walked tens of thousands of triangles: ~2/3 of a master village's main-thread
// frame. Here each such geometry gets a uniform grid of its triangles (in its own space, built once, rebuilt if its
// positions change), and the ray walks only the cells it passes (3D DDA). The answer is three's own, exactly: the same
// triangle test (Ray.intersectTriangle with the material's side culling), the same world-space distance window [near, far],
// the same layer test. Meshes it does not handle (morph targets, a material per group, few triangles) go to three as before.
//   rayHitsMesh(raycaster, mesh) -> true when raycaster.intersectObject(mesh, false) would return anything
import * as THREE from './three.module.min.js';

const MIN_TRIS = 256; // (under this, three's own loop is as quick)
const GRIDS = new WeakMap(); // geometry -> { ver, box, n: [nx, ny, nz], cs: [sx, sy, sz], start (cell -> first slot), tris (slots), tri (count) }
const _inv = new THREE.Matrix4(), _ray = new THREE.Ray(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3();
const _sph = new THREE.Sphere(), _sr = new THREE.Ray(), _sh = new THREE.Vector3();
let stampArr = new Uint32Array(1024), stamp = 0;

function triCount(geo) {
  const idx = geo.index, pos = geo.attributes.position, n = idx ? idx.count : pos.count, d = geo.drawRange;
  return Math.max(0, Math.floor((Math.min(n, d.start + d.count) - Math.max(0, d.start)) / 3));
}
function build(geo) {
  const pos = geo.attributes.position, idx = geo.index, d = geo.drawRange;
  const first = Math.max(0, d.start), T = triCount(geo);
  if (!geo.boundingBox) geo.computeBoundingBox();
  const box = geo.boundingBox.clone(), size = box.getSize(new THREE.Vector3());
  const eps = Math.max(1e-4, size.length() * 1e-5); box.min.addScalar(-eps); box.max.addScalar(eps); box.getSize(size);
  // cells of about equal sides, ~4 triangles a cell on average, at most 48 a side
  const vol = Math.max(size.x, 1e-3) * Math.max(size.y, 1e-3) * Math.max(size.z, 1e-3), cell = Math.cbrt(vol / Math.max(1, T / 4));
  const n = [size.x, size.y, size.z].map((s) => Math.max(1, Math.min(48, Math.round(s / cell))));
  const cs = [size.x / n[0], size.y / n[1], size.z / n[2]], N = n[0] * n[1] * n[2];
  const vi = (k) => (idx ? idx.getX(k) : k);
  const lo = new Int32Array(T * 3), hi = new Int32Array(T * 3), count = new Uint32Array(N + 1);
  const cl = (v, a) => Math.max(0, Math.min(n[a] - 1, Math.floor((v - box.min.getComponent(a)) / cs[a])));
  for (let t = 0; t < T; t++) {
    const k = first + t * 3; _a.fromBufferAttribute(pos, vi(k)); _b.fromBufferAttribute(pos, vi(k + 1)); _c.fromBufferAttribute(pos, vi(k + 2));
    for (let a = 0; a < 3; a++) {
      const v0 = _a.getComponent(a), v1 = _b.getComponent(a), v2 = _c.getComponent(a);
      lo[t * 3 + a] = cl(Math.min(v0, v1, v2), a); hi[t * 3 + a] = cl(Math.max(v0, v1, v2), a);
    }
    for (let z = lo[t * 3 + 2]; z <= hi[t * 3 + 2]; z++) for (let y = lo[t * 3 + 1]; y <= hi[t * 3 + 1]; y++) for (let x = lo[t * 3]; x <= hi[t * 3]; x++) count[(z * n[1] + y) * n[0] + x + 1]++;
  }
  for (let i = 0; i < N; i++) count[i + 1] += count[i];
  const start = count.slice(), fill = count.slice(0, N), tris = new Uint32Array(count[N]);
  for (let t = 0; t < T; t++) for (let z = lo[t * 3 + 2]; z <= hi[t * 3 + 2]; z++) for (let y = lo[t * 3 + 1]; y <= hi[t * 3 + 1]; y++) for (let x = lo[t * 3]; x <= hi[t * 3]; x++) tris[fill[(z * n[1] + y) * n[0] + x]++] = t;
  return { ver: pos.version, idxVer: idx ? idx.version : -1, dr: d.start + ':' + d.count, box, n, cs, start, tris, tri: T, first };
}
function gridOf(geo) {
  let G = GRIDS.get(geo); const pos = geo.attributes.position, idx = geo.index;
  if (!G || G.ver !== pos.version || G.idxVer !== (idx ? idx.version : -1) || G.dr !== geo.drawRange.start + ':' + geo.drawRange.count) { G = build(geo); GRIDS.set(geo, G); }
  return G;
}

export function rayHitsMesh(rc, mesh) {
  const geo = mesh.geometry, mat = mesh.material;
  if (!mesh.layers.test(rc.layers)) return false; // (Raycaster.intersectObject's own test)
  if (!geo?.attributes?.position || mat === undefined || Array.isArray(mat) || geo.morphAttributes?.position || mesh.isSkinnedMesh || mesh.isInstancedMesh || mesh.isPoints || mesh.isLine || mesh.isSprite || !mesh.isMesh || triCount(geo) < MIN_TRIS) {
    const out = []; mesh.raycast(rc, out); return out.length > 0;
  }
  // three's own early outs (bounding sphere in world space, within the far window)
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  _sph.copy(geo.boundingSphere).applyMatrix4(mesh.matrixWorld); _sr.copy(rc.ray).recast(rc.near);
  if (!_sph.containsPoint(_sr.origin)) { if (_sr.intersectSphere(_sph, _sh) === null) return false; if (_sr.origin.distanceToSquared(_sh) > (rc.far - rc.near) ** 2) return false; }
  const G = gridOf(geo), pos = geo.attributes.position, idx = geo.index;
  _inv.copy(mesh.matrixWorld).invert(); _ray.copy(rc.ray).applyMatrix4(_inv);
  // the local ray's span inside the grid, and the local t of the world window: a point at local t lies t * s from the origin
  // in the world (the map is affine and the local direction is unit), s = the world length of the local direction
  const e = mesh.matrixWorld.elements, d = _ray.direction;
  const s = Math.hypot(e[0] * d.x + e[4] * d.y + e[8] * d.z, e[1] * d.x + e[5] * d.y + e[9] * d.z, e[2] * d.x + e[6] * d.y + e[10] * d.z) || 1;
  const o = _ray.origin, B = G.box;
  let t0 = Math.max(0, rc.near / s * .999 - 1e-6), t1 = rc.far / s * 1.001 + 1e-6;
  for (let a = 0; a < 3; a++) { // slab clip against the grid's box
    const oa = o.getComponent(a), da = d.getComponent(a), mn = B.min.getComponent(a), mx = B.max.getComponent(a);
    if (Math.abs(da) < 1e-12) { if (oa < mn || oa > mx) return false; continue; }
    let ta = (mn - oa) / da, tb = (mx - oa) / da; if (ta > tb) { const q = ta; ta = tb; tb = q; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return false;
  }
  const n = G.n, cs = G.cs, side = mat.side;
  if (stampArr.length < G.tri) stampArr = new Uint32Array(G.tri * 2);
  if (++stamp >= 0xfffffff0) { stampArr.fill(0); stamp = 1; }
  // the starting cell and the DDA steps
  const pc = [0, 0, 0], step = [0, 0, 0], tMax = [0, 0, 0], tDelta = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    const oa = o.getComponent(a) + d.getComponent(a) * t0, mn = B.min.getComponent(a), da = d.getComponent(a);
    pc[a] = Math.max(0, Math.min(n[a] - 1, Math.floor((oa - mn) / cs[a])));
    if (da > 1e-12) { step[a] = 1; tMax[a] = t0 + (mn + (pc[a] + 1) * cs[a] - oa) / da; tDelta[a] = cs[a] / da; }
    else if (da < -1e-12) { step[a] = -1; tMax[a] = t0 + (mn + pc[a] * cs[a] - oa) / da; tDelta[a] = -cs[a] / da; }
    else { step[a] = 0; tMax[a] = Infinity; tDelta[a] = Infinity; }
  }
  const vi = idx ? (k) => idx.getX(k) : (k) => k, near = rc.near, far = rc.far, mw = mesh.matrixWorld, ro = rc.ray.origin;
  for (let guard = 0; guard < 512; guard++) {
    const c = (pc[2] * n[1] + pc[1]) * n[0] + pc[0];
    for (let i = G.start[c], e2 = G.start[c + 1]; i < e2; i++) {
      const t = G.tris[i]; if (stampArr[t] === stamp) continue; stampArr[t] = stamp;
      const k = G.first + t * 3;
      _a.fromBufferAttribute(pos, vi(k)); _b.fromBufferAttribute(pos, vi(k + 1)); _c.fromBufferAttribute(pos, vi(k + 2));
      const h = side === THREE.BackSide ? _ray.intersectTriangle(_c, _b, _a, true, _p) : _ray.intersectTriangle(_a, _b, _c, side === THREE.FrontSide, _p);
      if (h === null) continue;
      _p.applyMatrix4(mw); const dist = ro.distanceTo(_p);
      if (dist >= near && dist <= far) return true;
    }
    // the next cell along the ray
    let a = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : (tMax[1] < tMax[2] ? 1 : 2);
    if (tMax[a] > t1) return false;
    pc[a] += step[a]; if (pc[a] < 0 || pc[a] >= n[a]) return false;
    tMax[a] += tDelta[a];
  }
  // (a pathological walk: three decides)
  const out = []; mesh.raycast(rc, out); return out.length > 0;
}
