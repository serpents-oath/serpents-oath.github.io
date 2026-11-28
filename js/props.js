// World props, landmarks and animated set pieces (Props agent). Contract: DESIGN.md "js/props.js".
// Every builder returns { root, colliders, ... } with colliders in the prop's local space:
//   {type:'circle', x, z, r} | {type:'box', x, z, hw, hd, rot}   (rot follows collide.js: rot = -rotation.y)
// Builders return already-baked props (few meshes); anything that moves is a child flagged userData.dynamic
// and referenced on the returned object. Props that animate expose update(dt, t).
import * as THREE from './three.module.min.js';
import { box, cyl, tcyl, ball, cone, pivot, mat, makeStatue, sword } from './models.js';
import { toonRamp } from './render.js';
import { paTex } from './pxart.js';
import { paintWorld, partFrame } from './worldpal.js';
import { fountainFx } from './fountainfx.js';

const TAU = Math.PI * 2, HP = Math.PI / 2;
const RECEIVE_SHADOWS = true;

export const PAL = {
  marble: '#eee8d8', marble2: '#dcd3c0', marble3: '#c7bca5', gold: '#e2ab38', gold2: '#f7d67e', bronze: '#b0702f', bronze2: '#7f4c22',
  wood: '#7a5230', wood2: '#5e3d22', wood3: '#9a6c40', woodD: '#3e2816', plaster: '#f3efe6', plaster2: '#e2dccf', blue: '#2f6fb3', blue2: '#22558f',
  terra: '#bc5a33', terra2: '#9a4426', stone: '#9d9686', stone2: '#7f796c', stone3: '#b9b19f', basalt: '#2f2d37', basalt2: '#403c49', basalt3: '#23212a',
  straw: '#d2b062', straw2: '#a98a43', leaf: '#5e8a46', leaf2: '#476e36', leaf3: '#7fa356', ivy: '#3f7a3a', ivy2: '#2d5f2e', teal: '#33cbbd', teal2: '#1f9a90',
  cloth: '#ece0c4', red: '#b8382c', rope: '#c9ab6e', iron: '#45454e', parchment: '#e7ddc4', bone: '#d8cfb8', dark: '#120e0c',
};
export const RARITY = { common: '#c8c2b0', rare: '#4aa3ff', epic: '#b46cff', legendary: '#ffb22e' };
const FIRE = ['#ff6a1a', '#ffb02e', '#fff2a8'], GREENFIRE = ['#18a85c', '#68ff9c', '#e2ffd8'], HOLYFIRE = ['#ffbf3a', '#fff0b0', '#ffffff'];

// ------------------------------------------------------------------ small utils
export function rng(seed = 1) {
  let s = (Math.imul((seed * 1000) | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _mt = new THREE.Matrix4();
const _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);

function newProp(name) { const root = new THREE.Group(); root.name = name; return { name, root, colliders: [] }; }
const circ = (p, x, z, r) => { p.colliders.push({ type: 'circle', x, z, r }); };
const rect = (p, x, z, hw, hd, rot = 0) => { p.colliders.push({ type: 'box', x, z, hw, hd, rot }); };
function anchor(parent, x, y, z, ry = 0) { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.y = ry; o.userData.anchor = true; parent.add(o); return o; }
function dyn(o, noBake) { o.userData.dynamic = true; if (noBake) o.userData.noBake = true; return o; }
function uniq(color, basic, opts = {}) {
  const m = basic ? new THREE.MeshBasicMaterial({ color, ...opts }) : new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...opts });
  m.userData.keep = true; return m;
}
function done(p) { bakeDeep(p.root); return p; }

// Transform a prop's local colliders into world space (uses root position, rotation.y and uniform scale.x).
export function collidersToWorld(p, root = p.root) {
  const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y), k = root.scale.x, X = root.position.x, Z = root.position.z;
  return p.colliders.map((q) => {
    const x = X + (q.x * c + q.z * s) * k, z = Z + (-q.x * s + q.z * c) * k;
    return q.type === 'box' ? { type: 'box', x, z, hw: q.hw * k, hd: q.hd * k, rot: (q.rot || 0) - root.rotation.y } : { type: 'circle', x, z, r: q.r * k };
  });
}

// ------------------------------------------------------------------ bake
// Merge every static mesh under `group` (skipping subtrees flagged userData.dynamic) into a few meshes.
// Plain cached toon / basic colours collapse into one vertex-coloured material per kind; materials that carry
// a map, transparency, a shader or userData.keep merge per material. Anchors, lights and dynamic parts stay.
const VCM = new Map();
function vcMat(kind, side, fog) {
  const k = kind + side + fog;
  if (!VCM.has(k)) {
    const m = kind === 'toon' ? new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp(), side })
      : new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side, fog });
    m.userData.sharedVC = true; VCM.set(k, m);
    if (kind === 'toon') paintWorld(m); // round 33: painted pixel surfaces and worn edges (worldpal.js)
  }
  return VCM.get(k);
}
function classify(m) {
  if (m.userData.keep || m.map || m.transparent || m.alphaTest > 0 || m.isShaderMaterial || m.wireframe) return null;
  if (m.isMeshToonMaterial && (!m.emissive || m.emissive.getHex() === 0)) return ['toon', m.side, true];
  if (m.isMeshBasicMaterial) return ['basic', m.side, m.fog];
  return null;
}
const WHITE = new THREE.Color(1, 1, 1);
// perfmd166 increment 5 (a) (coordinator 15.11: the towns under 100 draws): the kit's tiled parts (cmat: stone, wood, tile,
// thatch... each its own 64x64 tile and so its own material) baked into one mesh per tile: a town's stat group drew 10-20
// of them. Now the tiles are the layers of one texture array (the same texels, the same sRGB, repeat, mip and anisotropic
// filtering, each layer's mips made from that layer alone), each vertex carries its tile's layer, and the parts of every
// tile (and the plain 'flat' ones, on an all-white layer: x 1.0) bake into one mesh per shadow facing. The same texels
// sampled with the same coordinates: the same picture. ?texarr=0 (or ?opt166=0).
export const TEXARR = { on: !(typeof location !== 'undefined' && /[?&](texarr|opt166)=0\b/.test(location.search)), layers: 0, builds: 0 };
const CT_N = 64, CT_LAYER = new Map(), CT_PX = [], CT_U = { value: null };
function ctLayer(kind) {
  let L = CT_LAYER.get(kind); if (L !== undefined) return L;
  const px = new Uint8Array(CT_N * CT_N * 4);
  if (kind === 'flat') px.fill(255);
  else {
    const cv = cityTex(kind).image, d = cv.getContext('2d').getImageData(0, 0, CT_N, CT_N).data, row = CT_N * 4;
    for (let y = 0; y < CT_N; y++) px.set(d.subarray((CT_N - 1 - y) * row, (CT_N - y) * row), y * row); // (a canvas texture is turned over on upload: flipY)
  }
  L = CT_PX.push(px) - 1; CT_LAYER.set(kind, L);
  const all = new Uint8Array(CT_PX.length * px.length); CT_PX.forEach((a, i) => all.set(a, i * px.length));
  const t = new THREE.DataArrayTexture(all, CT_N, CT_N, CT_PX.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.generateMipmaps = true; t.flipY = false; t.unpackAlignment = 4; t.needsUpdate = true;
  CT_U.value?.dispose(); CT_U.value = t; TEXARR.layers = CT_PX.length; TEXARR.builds++;
  return L;
}
const CTA_VS = ['#include <common>', '#include <common>\nattribute float aCt;\nflat varying float vCt;', '#include <uv_vertex>', '#include <uv_vertex>\n\tvCt = aCt;'];
const CTA_FS = ['#include <common>', '#include <common>\nuniform highp sampler2DArray ctArr;\nflat varying float vCt;', '#include <map_fragment>', '#ifdef USE_MAP\n\tvec4 sampledDiffuseColor = texture( ctArr, vec3( vMapUv, vCt ) );\n\tdiffuseColor *= sampledDiffuseColor;\n#endif'];
function ctaCompile(sh) {
  for (let i = 0; i < CTA_VS.length; i += 2) sh.vertexShader = sh.vertexShader.replace(CTA_VS[i], CTA_VS[i + 1]);
  for (let i = 0; i < CTA_FS.length; i += 2) sh.fragmentShader = sh.fragmentShader.replace(CTA_FS[i], CTA_FS[i + 1]);
  sh.uniforms.ctArr = CT_U;
}
const CTAM = new Map();
function ctaMat(shadowSide, src) { // (the kit's material with the array; its map only switches the uv on: its matrix is every tile's, the identity)
  const c = src.color, k = shadowSide + '|' + c.r + ',' + c.g + ',' + c.b; let m = CTAM.get(k);
  if (!m) {
    m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), map: cityTex('iso') }); // (color: a village's shade(), mastervil.js, tints its copies)
    m.color.copy(c); if (shadowSide != null) m.shadowSide = shadowSide; // (the very same numbers)
    m.userData.keep = true; m.userData.ctArr = true; m.onBeforeCompile = ctaCompile; m.customProgramCacheKey = () => 'ctarr1'; m.name = 'ctarr';
    CTAM.set(k, m);
  }
  return m;
}
// (tests: the kit's baked meshes drawn with the array, or tile by tile with their own materials as before)
// stutter2711: a baked mesh's two looks are kept by its geometry (shared by its clones), not in userData: three's clone copies
// userData through JSON, and a material there was written out whole, its textures as PNGs (toDataURL), at every clone of a
// town's prop (poi.js instance): 3-300 ms a prop on the main thread while a town was built
const CTSET = new WeakMap();
export function texArrSet(on, root) { root.traverse((o) => { const c = o.geometry && CTSET.get(o.geometry); if (c) o.material = on ? c.on : c.off; }); }
const BOC0 = THREE.Material.prototype.onBeforeCompile;
const ctOk = (m, g) => TEXARR.on && m.userData.ctKind && m.isMeshToonMaterial && m.vertexColors && m.onBeforeCompile === BOC0 && !m.transparent && m.opacity === 1 && !m.alphaTest && m.side === THREE.FrontSide && m.gradientMap === toonRamp() && m.fog && !m.emissive.getHex() && Object.keys(m.defines || {}).join() === 'TOON' && !m.flatShading && !m.wireframe && m.depthTest && m.depthWrite && !m.polygonOffset && m.toneMapped && g.attributes.color && (m.map ? m.map === cityTex(m.userData.ctKind) && g.attributes.uv : m.userData.ctKind === 'flat') && m.map?.matrixAutoUpdate !== false && (!m.map || (m.map.repeat.x === 1 && m.map.repeat.y === 1 && !m.map.offset.x && !m.map.offset.y && !m.map.rotation));
export function bake(group, opts = {}) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const found = [];
  (function walk(o) {
    for (const c of o.children) {
      if (c.userData.dynamic || c.isLight || c.isCamera || c.userData.outline) continue;
      if (c.isMesh && !c.isInstancedMesh && !c.isSkinnedMesh && !Array.isArray(c.material) && c.geometry?.attributes?.position) found.push(c);
      walk(c);
    }
  })(group);
  if (!found.length) return group;
  const buckets = new Map();
  for (const m of found) {
    const cls = classify(m.material), cs = m.castShadow ? 1 : 0, ga = m.geometry.attributes, ct = !cls && ctOk(m.material, m.geometry);
    const key = cls ? `${cls.join('|')}|${cs}` : ct ? `ct|${m.material.shadowSide}|${m.material.color.r},${m.material.color.g},${m.material.color.b}|${cs}` : `u${m.material.uuid}|${cs}|${ga.color && m.material.vertexColors ? 1 : 0}|${m.material.map && ga.uv ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { cls, ct, material: cls ? vcMat(...cls) : ct ? ctaMat(m.material.shadowSide, m.material) : m.material, cs, items: [], useColor: cls || ct ? true : !!(ga.color && m.material.vertexColors), useUv: ct || (!cls && !!(m.material.map && ga.uv)) }));
    b.items.push(m);
  }
  const M = new THREE.Matrix4(), NM = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const b of buckets.values()) {
    if (b.ct) b.items.sort((x, y) => ctLayer(x.material.userData.ctKind) - ctLayer(y.material.userData.ctKind)); // (each tile's parts together: a group each, for texArrSet)
    let nv = 0, ni = 0;
    for (const m of b.items) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = b.useColor ? new Float32Array(nv * 3) : null, uv = b.useUv ? new Float32Array(nv * 2) : null, reCt = !b.ct && b.material.userData.ctArr, lay = b.ct || reCt ? new Float32Array(nv) : null;
    // (worldlook: a second bake, a town's pooled statics, keeps each vertex's tile; it stays on the array with ?texarr toggled, as before)
    // round 33 (worldpal.js): each part's long axis, box position and half size, for the painted grain and worn edges
    const paint = b.cls && b.cls[0] === 'toon', gr = paint ? new Float32Array(nv * 3) : null, bxa = paint ? new Float32Array(nv * 3) : null, hsa = paint ? new Float32Array(nv * 3) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const m of b.items) {
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, U = g.attributes.uv;
      M.multiplyMatrices(inv, m.matrixWorld); NM.getNormalMatrix(M);
      const flip = M.determinant() < 0, mc = m.material.color || WHITE, useVC = !!(m.material.vertexColors && C);
      const pre = paint && g.attributes.aBx ? g.attributes : null; // a part baked before (a prop's clone in a town): keep its frames
      if (pre) {
        const sc = Math.cbrt(Math.abs(M.determinant())) || 1;
        for (let i = 0; i < P.count; i++) {
          const k = (vo + i) * 3;
          v.fromBufferAttribute(pre.aGr, i).transformDirection(M); gr[k] = v.x; gr[k + 1] = v.y; gr[k + 2] = v.z;
          bxa[k] = pre.aBx.getX(i); bxa[k + 1] = pre.aBx.getY(i); bxa[k + 2] = pre.aBx.getZ(i);
          hsa[k] = pre.aHs.getX(i) * sc; hsa[k + 1] = pre.aHs.getY(i) * sc; hsa[k + 2] = pre.aHs.getZ(i) * sc;
        }
      }
      const pf = paint && !pre ? partFrame(g, M) : null;
      if (pf) for (let i = 0; i < P.count; i++) {
        const k = (vo + i) * 3;
        gr[k] = pf.g.x; gr[k + 1] = pf.g.y; gr[k + 2] = pf.g.z;
        bxa[k] = (P.getX(i) - pf.cx) / pf.hx; bxa[k + 1] = (P.getY(i) - pf.cy) / pf.hy; bxa[k + 2] = (P.getZ(i) - pf.cz) / pf.hz;
        hsa[k] = pf.hs[0]; hsa[k + 1] = pf.hs[1]; hsa[k + 2] = pf.hs[2];
      }
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(M); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        if (N) v.fromBufferAttribute(N, i).applyMatrix3(NM).normalize(); else v.set(0, 1, 0);
        nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z;
        if (col) {
          const k = (vo + i) * 3;
          if (b.cls) { col[k] = mc.r * (useVC ? C.getX(i) : 1); col[k + 1] = mc.g * (useVC ? C.getY(i) : 1); col[k + 2] = mc.b * (useVC ? C.getZ(i) : 1); }
          else { col[k] = C.getX(i); col[k + 1] = C.getY(i); col[k + 2] = C.getZ(i); }
        }
        if (uv && U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
      }
      const n = g.index ? g.index.count : P.count;
      for (let i = 0; i + 2 < n; i += 3) {
        const a = g.index ? g.index.getX(i) : i, b1 = g.index ? g.index.getX(i + 1) : i + 1, c1 = g.index ? g.index.getX(i + 2) : i + 2;
        idx[io++] = vo + a; idx[io++] = vo + (flip ? c1 : b1); idx[io++] = vo + (flip ? b1 : c1);
      }
      if (lay && b.ct) lay.fill(ctLayer(m.material.userData.ctKind), vo, vo + P.count);
      else if (lay) { // worldlook (Roy 18.11): the array's baked parts baked again (poi.js buildLots pools a town's statics) lost their
        // tile index (aCt) and drew every tile as layer 0, the timber grain: the town's walls and roofs streaked like wood
        const A = g.attributes.aCt; if (A) lay.set(A.array.subarray(0, P.count), vo);
      }
      vo += P.count;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (lay) geo.setAttribute('aCt', new THREE.BufferAttribute(lay, 1));
    if (gr) { geo.setAttribute('aGr', new THREE.BufferAttribute(gr, 3)); geo.setAttribute('aBx', new THREE.BufferAttribute(bxa, 3)); geo.setAttribute('aHs', new THREE.BufferAttribute(hsa, 3)); }
    geo.setIndex(new THREE.BufferAttribute(idx.subarray(0, io), 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, b.material);
    if (b.ct) { // (its tiles as groups with their own materials, as before the array: texArrSet(false), tests)
      const off = []; let i0 = 0, cur = null, n0 = 0;
      for (const m of b.items) { const n = m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; if (m.material !== cur) { if (cur) { geo.addGroup(i0, n0 - i0, off.length); off.push(cur); } cur = m.material; i0 = n0; } n0 += n - n % 3; }
      if (cur) { geo.addGroup(i0, n0 - i0, off.length); off.push(cur); }
      CTSET.set(geo, { on: b.material, off });
    }
    mesh.castShadow = !!b.cs; mesh.receiveShadow = RECEIVE_SHADOWS; mesh.userData.baked = true;
    group.add(mesh);
  }
  for (const m of found) {
    const keepKids = m.children.filter((c) => !c.userData.outline && !(c.isMesh && found.includes(c)));
    if (keepKids.length) { // a mesh that carries anchors or dynamic children becomes a plain group
      const g = new THREE.Group(); g.position.copy(m.position); g.quaternion.copy(m.quaternion); g.scale.copy(m.scale);
      for (const k of keepKids) g.add(k);
      m.parent.add(g);
    }
    if (m.userData.baked && !opts.keepGeo) m.geometry.dispose();
    m.parent?.remove(m);
  }
  (function prune(o) {
    for (const c of [...o.children]) {
      if (c.userData.dynamic || c.userData.anchor || c.isLight) continue;
      prune(c);
      if (!c.isMesh && !c.children.length && (c.type === 'Group' || c.type === 'Object3D')) o.remove(c);
    }
  })(group);
  return group;
}
// bake a prop and, separately, each dynamic group inside it (unless flagged noBake)
export function bakeDeep(root) {
  const dynamics = [];
  (function f(o) { for (const c of o.children) { if (c.userData.dynamic && !c.isMesh && !c.userData.noBake) dynamics.push(c); f(c); } })(root);
  for (const d of dynamics.reverse()) bake(d);
  return bake(root);
}
export function triCount(o) {
  let n = 0;
  o.traverse((m) => { if (m.isMesh && m.visible !== false) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return Math.round(n);
}

// ------------------------------------------------------------------ geometry helpers
const GC = new Map();
const gc = (k, f) => { let g = GC.get(k); if (!g) { g = f(); GC.set(k, g); } return g; };
function mk(parent, geo, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(geo, opts && opts.material ? opts.material : mat(color, opts));
  m.position.set(x, y, z); m.castShadow = !(opts && opts.noShadow); parent.add(m); return m;
}
function triGeo(arr) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g; }
// unit gable prism: base -0.5..0.5 on x at y=0, apex at (0,1), z -0.5..0.5
const prismGeo = () => gc('prism', () => {
  const A = [-.5, 0], B = [.5, 0], T = [0, 1], v = (p, z) => [p[0], p[1], z], f = .5, b = -.5;
  return triGeo([...v(A, f), ...v(B, f), ...v(T, f), ...v(A, b), ...v(T, b), ...v(B, b),
    ...v(A, f), ...v(A, b), ...v(B, b), ...v(A, f), ...v(B, b), ...v(B, f),
    ...v(A, f), ...v(T, f), ...v(T, b), ...v(A, f), ...v(T, b), ...v(A, b),
    ...v(B, f), ...v(B, b), ...v(T, b), ...v(B, f), ...v(T, b), ...v(T, f)]);
});
function prism(parent, w, h, d, color, x = 0, y = 0, z = 0, opts) { const m = mk(parent, prismGeo(), color, x, y, z, opts); m.scale.set(w, h, d); return m; }
// prism from a 2D triangle (xy) extruded along z by d, flat shaded
function triPrism(parent, pts, d, color, x = 0, y = 0, z = 0, opts) {
  let [a, b, c] = pts; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [b, c] = [c, b];
  const f = d / 2, P = (q, zz) => [q[0], q[1], zz], arr = [...P(a, f), ...P(b, f), ...P(c, f), ...P(a, -f), ...P(c, -f), ...P(b, -f)];
  for (const [i, j] of [[a, b], [b, c], [c, a]]) arr.push(...P(i, f), ...P(i, -f), ...P(j, -f), ...P(i, f), ...P(j, -f), ...P(j, f));
  return mk(parent, triGeo(arr), color, x, y, z, opts);
}
// flat-shaded square pyramid: half-width hw, height h, base at y
const pyrGeo = () => gc('pyr', () => { const g = new THREE.ConeGeometry(Math.SQRT2, 1, 4, 1); g.rotateY(Math.PI / 4); g.translate(0, .5, 0); const n = g.toNonIndexed(); n.computeVertexNormals(); return n; });
function pyramid(parent, hw, h, color, x = 0, y = 0, z = 0, opts) { const m = mk(parent, pyrGeo(), color, x, y, z, opts); m.scale.set(hw, h, hw); return m; }
function hipRidges(parent, hw, h, y, color, t = .14) { for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) beam(parent, [sx * hw, y + .02, sz * hw], [0, y + h + .02, 0], t, t * .8, color); }
const hemiGeo = () => gc('hemi', () => new THREE.SphereGeometry(1, 12, 5, 0, TAU, 0, HP));
function dome(parent, r, color, x, y, z, opts) { const m = mk(parent, hemiGeo(), color, x, y, z, opts); m.scale.setScalar(r); return m; }
// half cylinder, radius 1, length 1 along x, bulging to +y (flat side down)
const halfCylXGeo = () => gc('hcx', () => { const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false, -HP, Math.PI); g.rotateX(-HP); g.rotateY(HP); return g; });
// same along z
const halfCylZGeo = () => gc('hcz', () => { const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false, -HP, Math.PI); g.rotateX(-HP); return g; });
const torusGeo = (r, t, rs = 4, ts = 10) => gc(`t${r},${t},${rs},${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts));
const octGeo = () => gc('oct', () => new THREE.OctahedronGeometry(1, 0));
const sectorGeo = (r, t, a0, a1, s = 6) => gc(`sec${r},${t},${a0},${a1}`, () => { const g = new THREE.CylinderGeometry(r, r, t, s, 1, false, a0, a1 - a0); g.rotateX(HP); return g; });

function rbox(parent, w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0, opts) { const m = box(parent, w, h, d, color, x, y, z, opts); m.rotation.set(rx, ry, rz); return m; }
// a box stretched between two points (w across, h up)
function beam(parent, a, b, w, h, color, opts) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-3;
  const m = box(parent, w, h, len, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, opts);
  _mt.lookAt(_v1.set(b[0], b[1], b[2]), _v2.set(a[0], a[1], a[2]), Math.abs(dy) > .98 * len ? _Z : _Y);
  m.quaternion.setFromRotationMatrix(_mt); return m;
}
// a cylinder between two points
function rod(parent, a, b, r, color, seg = 6, opts) {
  const d = _v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length() || 1e-3;
  const m = cyl(parent, r, len, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, seg, opts);
  m.quaternion.setFromUnitVectors(_Y, d.normalize()); return m;
}
function rock(parent, r, color, x, y, z, R, sy = .7) {
  const b = ball(parent, r, color, x, y, z, 0); b.scale.set(1 + R() * .4, sy + R() * .3, 1 + R() * .3); b.rotation.set(R(), R() * 6, R()); return b;
}

// ------------------------------------------------------------------ shared small builders
function flame(parent, x, y, z, s = 1, pal = FIRE) {
  const g = dyn(pivot(parent, x, y, z), true);
  const o = { basic: true, noShadow: true };
  const a = cone(g, .22 * s, .7 * s, pal[0], 0, .35 * s, 0, 5, o);
  const b = cone(g, .14 * s, .52 * s, pal[1], .02 * s, .26 * s, .02 * s, 4, o);
  const c = cone(g, .07 * s, .3 * s, pal[2], 0, .15 * s, 0, 4, o);
  g.userData.flame = { a, b, c, s, seed: Math.random() * 10 };
  return g;
}
function flick(g, t) {
  const f = g.userData.flame, k = t * 9 + f.seed;
  const n = Math.sin(k) * .5 + Math.sin(k * 2.3 + 1) * .3 + Math.sin(k * 5.1) * .2;
  const sa = 1 + n * .22, sb = 1 + Math.sin(k * 1.7 + 2) * .25, sc = 1 + Math.sin(k * 3.1) * .3;
  f.a.scale.set(1 - n * .08, sa, 1 - n * .08); f.a.position.y = .35 * f.s * sa; f.a.rotation.y = t * 2 + f.seed;
  f.b.scale.y = sb; f.b.position.y = .26 * f.s * sb; f.b.rotation.y = -t * 3;
  f.c.scale.y = sc; f.c.position.y = .15 * f.s * sc;
  return .85 + n * .15;
}
// Greek-letter rune strokes in a unit cell
const GLYPHS = {
  D: [[-.4, -.45, .4, -.45], [-.4, -.45, 0, .45], [.4, -.45, 0, .45]],
  Y: [[0, -.5, 0, .5], [-.35, .45, -.35, .05], [.35, .45, .35, .05], [-.35, .05, .35, .05]],
  X: [[-.35, .45, .35, .45], [-.2, 0, .2, 0], [-.35, -.45, .35, -.45]],
  S: [[.35, .45, -.35, .45], [-.35, .45, .05, 0], [.05, 0, -.35, -.45], [-.35, -.45, .35, -.45]],
  F: [[0, -.5, 0, .5], [-.3, .25, .3, .25], [-.3, -.25, .3, -.25], [-.3, .25, -.3, -.25], [.3, .25, .3, -.25]],
  O: [[-.45, -.45, -.15, -.45], [.15, -.45, .45, -.45], [-.15, -.45, -.35, .05], [.15, -.45, .35, .05], [-.35, .05, 0, .45], [.35, .05, 0, .45]],
  L: [[-.4, -.45, 0, .45], [0, .45, .4, -.45]],
  P: [[-.35, -.45, -.35, .45], [.35, -.45, .35, .45], [-.42, .45, .42, .45]],
  H: [[-.3, .45, .3, .45], [-.3, -.45, .3, -.45], [-.3, .45, -.3, -.45], [.3, .45, .3, -.45], [-.15, 0, .15, 0]],
};
const GKEYS = Object.keys(GLYPHS);
function glyph(parent, ch, size, thick, material, x = 0, y = 0, z = 0, rz = 0) {
  const g = pivot(parent, x, y, z); g.rotation.z = rz;
  for (const [x1, y1, x2, y2] of GLYPHS[ch] || GLYPHS.D) {
    const len = Math.hypot(x2 - x1, y2 - y1) * size + thick;
    const s = box(g, len, thick, thick * .6, null, (x1 + x2) / 2 * size, (y1 + y2) / 2 * size, 0, { material, noShadow: true });
    s.rotation.z = Math.atan2(y2 - y1, x2 - x1);
  }
  return g;
}
// small robed statue (no outlines, bakeable)
function statuette(parent, x, y, z, s = 1, color = PAL.marble, ry = 0, pose = 0) {
  const g = pivot(parent, x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
  tcyl(g, .17, .27, .92, color, 0, .46, 0, 7);
  tcyl(g, .19, .16, .36, color, 0, 1.08, 0, 7);
  ball(g, .13, color, 0, 1.38, 0, 1);
  rbox(g, .1, .44, .1, color, -.22, 1.0, .02, 0, 0, .15);
  if (pose === 0) rbox(g, .09, .44, .09, color, .2, 1.2, .12, -1.0, 0, 0);
  else { rbox(g, .09, .44, .09, color, .24, 1.38, 0, 0, 0, -.5); }
  return g;
}
function chain(parent, a, b, linkLen, color, opts = {}) {
  const g = pivot(parent, a[0], a[1], a[2]);
  const d = _v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  g.quaternion.setFromUnitVectors(_X, d.clone().normalize());
  const n = Math.max(2, Math.round(len / linkLen));
  for (let i = 0; i < n; i++) {
    const l = box(g, len / n * 1.25, .1, .045, color, (i + .5) * len / n, 0, 0, opts);
    l.rotation.x = i % 2 ? HP : 0;
  }
  return g;
}
function amphora(parent, x, y, z, s = 1, color = PAL.terra, ry = 0) {
  const g = pivot(parent, x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
  tcyl(g, .07, .12, .12, color, 0, .06, 0, 6);
  ball(g, .24, color, 0, .36, 0, 1).scale.set(1, 1.25, 1);
  tcyl(g, .07, .12, .22, color, 0, .7, 0, 6);
  tcyl(g, .1, .08, .05, color, 0, .82, 0, 6);
  box(g, .04, .2, .04, PAL.terra2, .13, .66, 0); box(g, .04, .2, .04, PAL.terra2, -.13, .66, 0);
  tcyl(g, .245, .245, .07, '#2a1a12', 0, .42, 0, 8, { noShadow: true });
  return g;
}
function crate(parent, x, y, z, s = 1, ry = 0, color = PAL.wood3) {
  const g = pivot(parent, x, y, z); g.rotation.y = ry;
  box(g, s, s, s, color, 0, s / 2, 0);
  const e = s * 1.02, t = s * .1, dk = PAL.wood2;
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) box(g, e, t, t, dk, 0, s / 2 + sy * (s / 2 - t / 2), sz * (s / 2 - t / 2));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, t, e, t, dk, sx * (s / 2 - t / 2), s / 2, sz * (s / 2 - t / 2));
  beam(g, [-s / 2, t, s / 2 + .01], [s / 2, s - t, s / 2 + .01], t * .9, t * .4, dk);
  if (WORLDLOOK.on) { // worldlook6 (Roy 19.11): the lid's boards and a batten across them, a painted merchant's mark on the front
    for (const u of [-1, 1]) box(g, s * .8, s * .012, s * .03, '#3a2616', 0, s + s * .003, u * s / 6);
    box(g, s * .14, s * .05, s * .8, dk, 0, s + s * .02, 0);
    box(g, s * .3, s * .3, s * .012, '#7a2a1a', s * .18, s * .45, s / 2 + s * .045);
  }
  return g;
}
// the kit's small dressing as builders on any group (js/online/mastervil.js, Roy 06.11: the masters' villages): each takes
// (parent, x, y, z, ...) like the props' own; olive and cypress take a group as the props' p does
export const DRESS = { amphora: (...a) => amphora(...a), crate: (...a) => crate(...a), barrel: (...a) => barrel(...a), rope: (...a) => ropeCoil(...a), bale: (...a) => hayBale(...a), bush: (...a) => bush(...a), flowers: (...a) => flowers(...a), pot: (...a) => pot(...a), olive: (q, ...a) => gOlive({ root: q }, ...a), cypress: (q, ...a) => gCypress({ root: q }, ...a) };
// a loose crate on its own (Charon shuttles one along his landing, round 19): origin at the middle of its bottom
export function makeCrate(s = .45) { const g = new THREE.Group(); crate(g, 0, 0, 0, s); return g; }
function barrel(parent, x, y, z, s = 1) {
  const g = pivot(parent, x, y, z); g.scale.setScalar(s);
  tcyl(g, .3, .3, .8, PAL.wood3, 0, .4, 0, 8);
  tcyl(g, .34, .34, .4, PAL.wood3, 0, .4, 0, 8);
  for (const y2 of [.12, .4, .68]) tcyl(g, .345, .345, .05, PAL.iron, 0, y2, 0, 8, { noShadow: true });
  if (WORLDLOOK.on) { // worldlook6: the head sunk in its chime, its boards and bung; dark staves down the belly
    tcyl(g, .31, .31, .04, '#9a7448', 0, .81, 0, 8); tcyl(g, .25, .25, .02, PAL.wood3, 0, .825, 0, 8);
    for (const u of [-.09, .09]) box(g, .48, .012, .02, '#3a2616', 0, .838, u);
    tcyl(g, .045, .045, .02, '#2a1a10', .12, .84, .17, 5);
    for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * TAU; box(g, .025, .62, .02, '#4a3020', Math.cos(a) * .35, .4, Math.sin(a) * .35).rotation.y = -a; }
  }
  return g;
}
function ropeCoil(parent, x, y, z, s = 1) {
  const g = pivot(parent, x, y, z); g.scale.setScalar(s);
  for (let i = 0; i < 3; i++) { const t = mk(g, torusGeo(.28 - i * .05, .06, 4, 10), PAL.rope, 0, .06 + i * .1, 0); t.rotation.x = HP; }
  return g;
}
function hayBale(parent, x, y, z, w = 1.1, ry = 0) {
  const g = pivot(parent, x, y, z); g.rotation.y = ry;
  box(g, w, .5, .6, PAL.straw, 0, .25, 0);
  for (const sx of [-.28, .28]) box(g, .04, .52, .62, PAL.straw2, sx * w, .25, 0, { noShadow: true });
  return g;
}
// round 23 (Roy: nature props looked too plain): a bush is layered like the wild ones in chunks.js, a shaded skirt
// low down, the leafy masses, a sunlit cap on top (same random draws as before, so every placed bush keeps its shape)
const _shadeC = new Map();
const leafTone = (c, k) => { const key = c + k; let v = _shadeC.get(key); if (!v) { const t = new THREE.Color(c); v = '#' + (k < 1 ? t.multiplyScalar(k) : t.lerp(new THREE.Color('#e4ee9a'), k - 1)).getHexString(); _shadeC.set(key, v); } return v; };
function bush(parent, x, y, z, s, R, cols = [PAL.leaf, PAL.leaf2, PAL.leaf3]) {
  ball(parent, s * .62, leafTone(cols[1 % cols.length], .62), x, y + s * .22, z, 0).scale.set(1.35, .5, 1.35);
  let top = null;
  for (let i = 0; i < 3; i++) { const bx = x + (R() - .5) * s, bz = z + (R() - .5) * s, m = ball(parent, s * (.6 + R() * .4), cols[i % cols.length], bx, y + s * .4, bz, 0); m.scale.y = .75; if (!top) top = [bx, bz]; }
  ball(parent, s * .3, leafTone(cols[2 % cols.length], 1.22), top[0] * .7 + x * .3, y + s * .82, top[1] * .7 + z * .3, 0).scale.y = .6;
}
function flowers(parent, x, z, n, R, cols = ['#e04848', '#f2e6c4', '#e8a33a', '#c25ad8']) {
  for (let i = 0; i < n; i++) { const fx = x + (R() - .5) * 1.2, fz = z + (R() - .5) * 1.2; ball(parent, .07, cols[i % cols.length], fx, .14, fz, 0, { basic: true, noShadow: true }); ball(parent, .1, '#4a7a36', fx, .05, fz, 0, { noShadow: true }).scale.y = .45; } // a leafy rosette under each
}

// ------------------------------------------------------------------ swirl shader (portals, whirlpool)
const SWIRL_VS = `
varying vec2 vP;
#include <fog_pars_vertex>
void main(){
  vP = position.xy;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SWIRL_FS = `
uniform float time; uniform float power; uniform float arms; uniform float twist; uniform float pix; uniform float radius;
uniform float stars; uniform float fade; uniform float core; uniform float hole; uniform float sharp; uniform vec2 center;
uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; uniform vec3 c4;
varying vec2 vP;
#include <fog_pars_fragment>
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bay2(vec2 a){ a = floor(a); return fract(dot(a, vec2(.5, a.y * .75))); }
float bay4(vec2 a){ return bay2(.5 * a) * .25 + bay2(a); }
void main(){
  vec2 q = (floor(vP * pix) + .5) / pix;
  vec2 p = (q - center) / radius;
  float r = length(p), a = atan(p.y, p.x);
  float s = a / 6.2831853 * arms + log(max(r, .04)) * twist + time;
  float arm = abs(fract(s) * 2. - 1.);
  float v = pow(1. - arm, sharp) * mix(.95, .3, r) + (1. - r) * core - .1;
  if (hole > 0.) { v = max(v, .21); v *= smoothstep(hole * .35, hole, r); }
  v += (h21(floor(q * pix * .5)) - .5) * .1;
  v *= power;
  vec3 c = v < .2 ? c0 : v < .4 ? c1 : v < .58 ? c2 : v < .78 ? c3 : c4;
  float st = step(1. - stars, h21(floor(q * pix) + floor(time * 2.)));
  c = mix(c, c4, st * step(.25, r) * power);
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .35 + .65 * power);
  if (fade > 0.) { float f = smoothstep(1. - fade, 1., r); if (bay4(gl_FragCoord.xy) < f) discard; }
  gl_FragColor = vec4(c, 1.);
  #include <fog_fragment>
}`;
function swirlMaterial(o) {
  const col = (c) => new THREE.Color(c);
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, power: { value: 1 }, arms: { value: o.arms ?? 3 }, twist: { value: o.twist ?? 2 }, pix: { value: o.pix ?? 6 },
      radius: { value: o.radius ?? 2 }, stars: { value: o.stars ?? 0 }, fade: { value: o.fade ?? 0 }, core: { value: o.core ?? .5 }, hole: { value: o.hole ?? 0 }, sharp: { value: o.sharp ?? 1 },
      center: { value: new THREE.Vector2(...(o.center || [0, 0])) },
      c0: { value: col(o.pal[0]) }, c1: { value: col(o.pal[1]) }, c2: { value: col(o.pal[2]) }, c3: { value: col(o.pal[3]) }, c4: { value: col(o.pal[4]) },
    }]),
    vertexShader: SWIRL_VS, fragmentShader: SWIRL_FS,
  });
  m.userData.keep = true;
  return m;
}

// ================================================================== BOAT
let sailTex = null;
function sailTexture() {
  if (sailTex) return sailTex;
  const W = 32, H = 24, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const px = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px(x, y, x % 8 === 0 ? '#e0d2ae' : (x * 7 + y * 3) % 11 === 0 ? '#e9dcbc' : '#efe4c8');
  for (let x = 0; x < W; x++) { px(x, H - 2, '#1f9a90'); px(x, H - 1, '#167a72'); px(x, 0, '#1f9a90'); }
  const cx = 15.5, cy = 11.5, rx = 10.5, ry = 6.2;
  const inside = (x, y, ex) => { const dx = (x - cx) / (rx + ex); return Math.abs(dx) < 1 && Math.abs(y - cy) < (ry + ex) * (1 - dx * dx); };
  for (let y = 0; y < H - 2; y++) for (let x = 0; x < W; x++) {
    if (inside(x + .5, y + .5, 0)) px(x, y, '#fbf6ea');
    else if (inside(x + .5, y + .5, 1.9)) px(x, y, (x + y) % 3 === 0 ? '#1d8f86' : '#33cbbd');
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x + .5 - cx, y + .5 - cy);
    if (d < 3.6 && inside(x + .5, y + .5, 0)) px(x, y, d < 1.9 ? '#141414' : d < 2.6 ? '#1f6f6a' : '#2aa59a');
  }
  px(14, 10, '#ffffff'); px(15, 10, '#ffffff');
  // serpent head at the right tip, tail curling at the left
  for (const [x, y] of [[26, 9], [27, 9], [28, 9], [26, 10], [27, 10], [28, 10], [29, 10], [27, 11], [28, 11]]) px(x, y, '#167a72');
  px(28, 9, '#f2d24a'); px(30, 10, '#c0392b'); px(31, 9, '#c0392b');
  for (const [x, y] of [[4, 12], [3, 13], [3, 14], [4, 15], [5, 15]]) px(x, y, '#33cbbd');
  sailTex = new THREE.CanvasTexture(cv);
  sailTex.magFilter = sailTex.minFilter = THREE.NearestFilter; sailTex.generateMipmaps = false;
  return sailTex;
}

function hullGeo(S, nU, nV, inner, colorOf) {
  const pos = [], idx = [];
  for (let i = 0; i <= nU; i++) {
    const u = i / nU, w = S.w(u) * (inner ? .9 : 1), t = S.top(u) - (inner ? .02 : 0), b = S.bot(u) + (inner ? .09 : 0);
    for (let j = 0; j <= nV; j++) { const th = -HP + Math.PI * j / nV; pos.push(w * Math.sin(th), b + (t - b) * (1 - Math.cos(th)), S.z(u)); }
  }
  for (let i = 0; i < nU; i++) for (let j = 0; j < nV; j++) {
    const a = i * (nV + 1) + j, b = a + 1, c = a + nV + 1, d = c + 1;
    if (inner) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const uv = []; for (let i = 0; i <= nU; i++) for (let j = 0; j <= nV; j++) uv.push(i / nU, j / nV); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); // (round 33: for the painted planking)
  const ng = g.toNonIndexed(), cols = new Float32Array(ng.attributes.position.count * 3), c = new THREE.Color();
  let q = 0;
  for (let i = 0; i < nU; i++) for (let j = 0; j < nV; j++, q++) { c.set(colorOf(i, j)); for (let k = 0; k < 6; k++) cols.set([c.r, c.g, c.b], (q * 6 + k) * 3); }
  ng.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return ng;
}

// v31: the rowing: thwart and tholes (as fractions of her length), the loom inboard of the pin and the oar outboard of it (m)
export const ROW = { seatU: .52, lockU: .45, inb: .62, out: 2.05 };
const BW = ['#2a1a2e', '#4a2c2e', '#6b4426', '#8a5a34', '#a8744a', '#c8945e']; // V's wood: violet shadow .. honey light
const boatMat = (key, paint) => { const m = new THREE.MeshToonMaterial({ map: paTex(key, 48, 36, paint), gradientMap: toonRamp() }); m.map.wrapS = m.map.wrapT = THREE.ClampToEdgeWrapping; return m; };
// the outside (x along her length, y round the hull: the sheer at both edges, the keel in the middle)
function paintBoatHull(c) {
  const W = c.W, H = c.H, T = ['#0e3c3a', '#14605a', '#1d827a', '#2aa59a', '#5cc8b8'];
  for (let y = 0; y < H; y++) {
    const dv = Math.min(y + .5, H - y - .5) / H; // 0 at the sheer .. .5 at the keel
    for (let x = 0; x < W; x++) {
      const d = (x + y) & 1;
      if (dv < .09) c.P(x, y, dv < .03 ? T[4 - d] : T[2 + d * (x % 3 === 0 ? 1 : 0)]);
      else if (dv < .13) c.P(x, y, x % 4 === 1 ? '#f6d27a' : dv < .11 ? '#e2ab38' : '#a8742a');
      else { const k = Math.floor((dv - .13) / .074), seam = (dv - .13) % .074 < .02, butt = (x + k * 7) % 16 === 0; c.P(x, y, seam || butt ? BW[0] : BW[Math.max(1, Math.min(4, 3 - Math.floor(dv * 5) - (k % 2) + d))]); if (!seam && (x + k * 3) % 8 === 4 && (dv - .13) % .074 < .04) c.P(x, y, '#d8a858'); }
    }
  }
  // the gold wave along the teal band
  for (let x = 0; x < W; x++) { const yy = Math.round(1.6 + Math.sin(x * .8) * .9); c.P(x, yy, '#f6d27a'); c.P(x, H - 1 - yy, '#f6d27a'); }
}
// the inside: lighter planking, ribs across it
function paintBoatInner(c) {
  for (let y = 0; y < c.H; y++) for (let x = 0; x < c.W; x++) { const k = Math.floor(y / 3), seam = y % 3 === 0; c.P(x, y, x % 6 === 0 ? BW[1] : seam ? BW[2] : BW[3 + ((k + (x >> 3)) & 1)]); }
}
export function makeBoat() {
  const p = newProp('boat'), root = p.root;
  const body = dyn(pivot(root, 0, 0, 0)); p.body = body;
  const L = 5, HW = .95;
  const S = {
    w: (u) => HW * Math.pow(Math.sin(Math.PI * clamp01(u)), .6) * (1 - .22 * u),
    top: (u) => .5 + .55 * Math.pow(1 - u, 4) + .35 * Math.pow(u, 5),
    bot: (u) => -.36 * Math.pow(Math.sin(Math.PI * clamp01(u)), .45) + .05,
    z: (u) => -L / 2 + u * L,
  };
  p.shape = S;
  // round 33 stage 10 (SHIP): rounder (more sections), and painted in V's style: planked strakes in a six-tone wood ramp
  // (violet in the seams, honey in the light) with brass nails, a gilt rubbing strake, a teal sheer band with a gold wave
  const nU = 22, nV = 12;
  const outer = new THREE.Mesh(hullGeo(S, nU, nV, false, () => '#ffffff'), boatMat('boatHull3', paintBoatHull));
  const inner = new THREE.Mesh(hullGeo(S, nU, nV, true, () => '#ffffff'), boatMat('boatIn3', paintBoatInner));
  outer.castShadow = true; body.add(outer, inner);
  // gunwale rails (bronze)
  for (const sx of [-1, 1]) for (let i = 0; i < nU; i++) {
    const u0 = i / nU, u1 = (i + 1) / nU;
    beam(body, [sx * S.w(u0) * .97, S.top(u0) + .03, S.z(u0)], [sx * S.w(u1) * .97, S.top(u1) + .03, S.z(u1)], .12, .09, '#c08a3a');
  }
  // round 30 (Roy: the sea showed through the floor): a deck from side to side, wherever the inner hull reaches its height,
  // in planks; it stands above the waterline (and the boat rides p.lift higher), so the water under it never shows
  {
    const DY = .08, NC = 6, NU = 24, pos = [], col = [], c = new THREE.Color();
    const half = (u) => { const w = S.w(u) * .9, t = S.top(u) - .02, b = S.bot(u) + .09; if (DY <= b) return 0; const k = 1 - (DY - b) / (t - b); return w * Math.sqrt(Math.max(0, 1 - k * k)) + .03; };
    for (let i = 0; i < NU; i++) for (let j = 0; j < NC; j++) {
      const u0 = i / NU, u1 = (i + 1) / NU, h0 = half(u0), h1 = half(u1), x = (h, jj) => h * (-1 + 2 * jj / NC), z0 = S.z(u0), z1 = S.z(u1);
      const A = [x(h0, j), DY, z0], B = [x(h0, j + 1), DY, z0], C = [x(h1, j), DY, z1], D = [x(h1, j + 1), DY, z1];
      pos.push(...A, ...C, ...B, ...B, ...C, ...D); c.set(j % 2 ? '#7a5232' : '#8a5e38'); for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); dg.computeVertexNormals();
    const deck = new THREE.Mesh(dg, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), side: THREE.DoubleSide })); deck.receiveShadow = true; body.add(deck);
  }
  p.lift = .14;
  const bench = (u, wd) => { const z = S.z(u), y = S.top(u) - .2; box(body, S.w(u) * 1.8 * wd, .08, .34, '#9a6c40', 0, y, z); return [z, y]; };
  // v31 (Roy: "VAL in the middle, rowing"): the rowing thwart amidships, where she sits facing the stern as a rower does;
  // a bench aft of her feet and the mast thwart forward of her back
  bench(.27, .92); bench(.69, .9);
  const [seatZ, seatY] = bench(ROW.seatU, .97);
  p.seat = anchor(body, 0, seatY + .05, seatZ);
  p.stern = anchor(body, 0, seatY - .05, -1.85);
  // mast, yard (v31: stepped further forward, through the forward thwart, to leave the rower room to swing back)
  const MZ = S.z(.69);
  cyl(body, .08, 4.7, '#6b4a2c', 0, 2.2, MZ, 6);
  box(body, .3, .12, .3, '#5a3a22', 0, .14, MZ);
  rod(body, [-1.55, 4.25, MZ + .08], [1.55, 4.25, MZ + .08], .055, '#6b4a2c', 5);
  cone(body, .1, .3, '#e2ab38', 0, 4.68, MZ, 5, { noShadow: true });
  for (const sx of [-1, 1]) { rod(body, [0, 4.45, MZ], [sx * S.w(.66) * .95, S.top(.66), MZ - .25], .015, PAL.rope, 3, { noShadow: true }); }
  rod(body, [0, 4.45, MZ], [0, S.top(1) + .3, L / 2 - .05], .015, PAL.rope, 3, { noShadow: true });
  rod(body, [0, 4.45, MZ], [0, S.top(0) + .2, -L / 2 + .3], .015, PAL.rope, 3, { noShadow: true });
  // bow: stem post, bronze ram, painted eyes
  beam(body, [0, S.top(1) - .1, L / 2 - .05], [0, S.top(1) + .45, L / 2 + .18], .14, .14, '#3a2a1e');
  ball(body, .09, '#e2ab38', 0, S.top(1) + .5, L / 2 + .2, 0, { noShadow: true });
  const ram = cone(body, .17, .75, '#b0702f', 0, -.02, L / 2 + .2, 6); ram.rotation.x = HP;
  for (const sx of [-1, 1]) {
    const u = .86, du = .01, w0 = S.w(u), dw = (S.w(u + du) - S.w(u - du)) / (2 * du * L);
    const ry = Math.atan2(sx, -dw), y = S.top(u) - .2, z = S.z(u);
    const e = pivot(body, sx * (w0 + .01), y, z); e.rotation.y = ry;
    box(e, .36, .17, .03, '#f4efe2', 0, 0, 0, { noShadow: true });
    box(e, .13, .13, .03, '#151515', .02, 0, .012, { noShadow: true });
    box(e, .05, .05, .02, '#33cbbd', .03, .02, .022, { noShadow: true });
  }
  // stern curl (aphlaston)
  {
    const zs = -L / 2 + .05, ys = S.top(0) - .15; let prev = [0, ys, zs];
    for (let k = 1; k <= 8; k++) {
      const a = -HP + k * .5, R = .62 - k * .045;
      const pt = [0, ys + .62 + R * Math.sin(a) + (k > 0 ? 0 : 0), zs - R * Math.cos(a)];
      beam(body, prev, pt, .16 - k * .01, .16 - k * .01, k > 6 ? '#e2ab38' : '#3a2a1e'); prev = pt;
    }
  }
  // steering oar
  beam(body, [.62, .95, -1.75], [.95, -.35, -2.55], .08, .08, '#7a5230');
  rbox(body, .06, .5, .22, '#7a5230', .97, -.45, -2.6, -.55, 0, -.25);
  // round shields on the rail, cargo
  for (const sx of [-1, 1]) for (const u of [.72, .82]) {
    const z = S.z(u), x = sx * (S.w(u) + .02), y = S.top(u) - .12;
    const s1 = cyl(body, .2, .04, u > .8 ? '#239e94' : '#c08a3a', x, y, z, 10, { noShadow: true }); s1.rotation.z = HP;
    const s2 = cyl(body, .08, .05, '#e8e0cc', x + sx * .01, y, z, 6, { noShadow: true }); s2.rotation.z = HP;
  }
  amphora(body, .35, .08, 1.62, .8, PAL.terra, .3); // (on the deck)
  ropeCoil(body, -.3, .08, 1.7, .9);
  box(body, .5, .3, .4, '#8a6a46', -.25, .23, -1.55);
  // v31: one pair of oars, worked by the rower: each turns on a bronze thole pin on the rail just aft of her thwart; the
  // loom runs ROW.inb inboard to the grip in her hand, the blade ROW.out outboard (animateBoat: the stroke)
  p.oars = [];
  for (const sx of [-1, 1]) {
    const u = ROW.lockU, x = sx * S.w(u) * .98, y = S.top(u) + .06, z = S.z(u);
    cyl(body, .025, .2, '#c08a3a', x, y + .02, z - .07, 5, { noShadow: true }); cyl(body, .025, .2, '#c08a3a', x, y + .02, z + .07, 5, { noShadow: true }); // the pins
    const o = dyn(pivot(body, x, y, z));
    o.rotation.order = 'YZX';
    const lo = -ROW.inb, hi = ROW.out - .45;
    box(o, hi - lo, .055, .055, '#9a6c40', sx * (lo + hi) / 2, 0, 0);
    box(o, .2, .07, .07, '#4a2c2e', sx * (lo + .1), 0, 0); // the grip, worn dark
    box(o, .06, .075, .075, '#c08a3a', sx * .06, 0, 0); // a leather-and-bronze collar at the pin
    const bl = pivot(o, sx * (ROW.out - .25), 0, 0); box(bl, .52, .2, .03, '#8a5e38', 0, 0, 0); box(bl, .52, .04, .035, '#f6d27a', 0, -.08, 0, { noShadow: true }); // the blade (square to the water: its face on y), a gilt tip
    o.userData.side = sx; o.userData.grip = new THREE.Vector3(sx * (lo + .08), 0, 0); o.userData.blade = new THREE.Vector3(sx * (ROW.out - .2), 0, 0); p.oars.push(o);
  }
  // sail (billowing plane) on the yard
  const sail = dyn(pivot(body, 0, 4.2, MZ + .12), true); p.sail = sail;
  const sg = new THREE.PlaneGeometry(2.9, 1.75, 6, 4); sg.translate(0, -.875, 0);
  const sm = new THREE.MeshToonMaterial({ map: sailTexture(), side: THREE.DoubleSide, gradientMap: toonRamp() });
  const sailMesh = new THREE.Mesh(sg, sm); sailMesh.castShadow = true; sail.add(sailMesh);
  p.sailMesh = sailMesh; p.sailBase = Float32Array.from(sg.attributes.position.array);
  // v31: she rows, so the sail is furled: brailed up in a roll along the yard, lashed at three points (animateBoat hides
  // the spread sail; a wreck or a story scene may still show it)
  const furl = p.furl = pivot(body, 0, 4.12, MZ + .14);
  { const f = cyl(furl, .13, 2.7, '#e8dcc0', 0, 0, 0, 7); f.rotation.z = HP; const f2 = cyl(furl, .09, 2.9, '#d8c8a4', 0, -.07, .05, 6, { noShadow: true }); f2.rotation.z = HP;
    for (const x of [-1, 0, 1]) { const l = cyl(furl, .145, .07, PAL.rope, x * 1.05, 0, 0, 7, { noShadow: true }); l.rotation.z = HP; }
    const st = cyl(furl, .135, .5, '#2aa59a', .45, 0, 0, 7, { noShadow: true }); st.rotation.z = HP; } // (a strip of the sail's teal border showing)
  // (v31, Roy: "not just white squares round it": the box foam is gone; the boat's wake, bow wave and the oars' splashes are
  // painted on the water by boatwake.js)
  p.bow = anchor(root, 0, 0, L / 2 + .3); p.sternW = anchor(root, 0, 0, -L / 2 - .1);
  p.t = Math.random() * 10; p.spd = 0; p.turn = 0; p.oarPh = ROW_REST; // (the oars at rest)
  rect(p, 0, 0, .95, 2.65);
  done(p);
  animateBoat(p, 0, { speed: 0 });
  return p;
}

// v31 (Roy): the stroke of a pair of oars, by its phase u (0..1): the drive (u < ROW_DRIVE), blades buried and swept from
// bow to stern so the boat goes forward; then the recovery, blades lifted clear and feathered flat, carried back to the bow.
// sweep: the blade's angle toward the bow (rad); dip: how far the loom tips down at the pin (rad: the blade in the water at
// DIP_WET); wet 0..1 how buried the blade is; feather 0 square .. 1 flat; lean: the rower's body (+ toward the stern at
// the catch, - laid back at the finish); surge: the hull's push, + through the drive, - as she glides (averages 0)
export const ROW_DRIVE = .42, ROW_REST = .7; // (the rest: mid-recovery, blades clear and level)
const SW_C = .5, SW_F = .45, DIP_WET = .43, DIP_DRY = .2, DIP_REST = .3;
const ez = (x) => .5 - .5 * Math.cos(Math.PI * clamp01(x));
export function strokeAt(u, o = {}) {
  u = ((u % 1) + 1) % 1;
  const D = ROW_DRIVE, drive = u < D, k = drive ? u / D : (u - D) / (1 - D);
  o.sweep = drive ? lerp(SW_C, -SW_F, ez(k)) : lerp(-SW_F, SW_C, ez(k));
  o.wet = u < D - .03 ? 1 : u < D + .06 ? 1 - smooth(D - .03, D + .06, u) : smooth(.93, 1, u);
  o.dip = lerp(DIP_DRY, DIP_WET, o.wet);
  o.feather = drive ? 1 - smooth(D - .02, D + .1, u) : smooth(.86, .97, u); // flat through the recovery, squared just before the catch
  o.feather = 1 - o.feather;
  o.lean = drive ? lerp(.36, -.24, ez(k * 1.1)) : lerp(-.24, .36, ez((k - .12) / .8)); // the body swings back last on the drive, forward first on the recovery
  o.surge = drive ? Math.sin(Math.PI * k) : -Math.sin(Math.PI * k) * D / (1 - D);
  return o;
}
const _st = {};
// speed 0 (moored) .. 1 (full speed), turn -1..1 (left..right) (the heel in a turn); rowing (v31): o.rate strokes a second
// (0: the oars come to rest, level, once the stroke under way has carried them out of the water), o.steer -1..1 (the
// inside oar pulls shorter in a turn); o.heave / o.pitch / o.roll: the sea's own swell under her (vehicles.js)
export function animateBoat(b, dt, o = {}) {
  const speed = clamp01(o.speed ?? 0), turn = Math.max(-1, Math.min(1, o.turn ?? 0));
  b.t += dt; b.spd += (speed - b.spd) * Math.min(1, dt * 3); b.turn += (turn - b.turn) * Math.min(1, dt * 3);
  const t = b.t, s = b.spd;
  // the stroke: the phase only ever runs forward (Roy: "not the oars going backwards"), faster with the rate (Shift)
  const rate = Math.max(0, o.rate || 0);
  b.rate = (b.rate || 0) + (rate - (b.rate || 0)) * Math.min(1, dt * 3);
  b.oarPh = b.oarPh || 0;
  const resting = rate < .05, toRest = (((ROW_REST - b.oarPh) % 1) + 1) % 1;
  if (b.holdPh != null) b.oarPh = b.holdPh; // (tests and shots: the stroke held at one phase)
  else if (!resting) b.oarPh += dt * Math.max(.35, b.rate);
  else if (toRest > .002) b.oarPh += Math.min(toRest, dt * Math.max(.6, b.rate)); // carry the stroke on to the rest, never back
  const rowing = b.holdPh != null || !resting || toRest > .002;
  b.rowK = (b.rowK || 0) + ((rowing ? 1 : 0) - (b.rowK || 0)) * Math.min(1, dt * (rowing ? 4 : 1.5));
  const S = strokeAt(b.oarPh, _st), K = b.rowK;
  b.stroke = S; b.drive = S.surge * K;
  // afloat: the swell lifts and rolls her (stronger than before, and with the sea's own waves); each drive lifts the bow
  b.body.position.y = (b.lift || 0) + Math.sin(t * 1.7) * .06 + Math.sin(t * 2.9 + 1) * .03 + (o.heave || 0);
  b.body.rotation.z = Math.sin(t * 1.15) * .05 + Math.sin(t * 2.3 + 2) * .015 + b.turn * s * .14 + (o.roll || 0);
  b.body.rotation.x = Math.sin(t * 1.45 + .5) * .03 - s * .03 - Math.max(0, S.surge) * .03 * K + (o.pitch || 0);
  // she rows: the sail stays furled on its yard (makeBoat), the spread one hidden
  b.sail.visible = false; if (b.furl) b.furl.visible = true;
  // the oars: at rest level and square to the hull, blades just clear of the water; rowing, the stroke (the inside oar
  // shorter in a turn)
  const steer = Math.max(-1, Math.min(1, o.steer || 0));
  for (const oar of b.oars) {
    const sx = oar.userData.side, amp = 1 - .55 * Math.max(0, sx * steer);
    const sw = S.sweep * amp * K, dip = lerp(DIP_REST, S.dip, K), fe = S.feather * K;
    oar.rotation.y = -sx * sw;
    oar.rotation.z = -sx * dip;
    oar.rotation.x = sx * fe * 1.45; // feathered: the blade turned flat through the recovery
  }
}

// ================================================================== DOCK
// Pier along +z from the shore (z=0) out over the water; y=0 is the water surface, deck top at y=.5.
// round 33 (SHIP agent, Roy: "make the pier twice as wide"): W is its width (2.4 the old one; poi.js planDock lays the town
// docks out at 4.8 now, ferry.js puts the rope railings along their edges)
export function makeDock(len = 12, W = 2.4) {
  const p = newProp('dock'), r = p.root, Y = .5, R = rng(len * 3 + 1), e = W / 2 - 1.2; // e: how much further out the edges are
  for (let z = .5; z <= len - .2; z += 2.3) for (const sx of [-1, 1]) tcyl(r, .15, .18, 2.8, PAL.woodD, sx * (W / 2 + .02), Y - 1.35, Math.min(z, len - .25), 6);
  for (const sx of [-1, 1]) box(r, .16, .24, len, PAL.wood2, sx * (W / 2 - .12), Y - .22, len / 2);
  const n = Math.round(len / .42);
  for (let i = 0; i < n; i++) {
    const pl = box(r, W + (R() - .5) * .25, .1, len / n - .05, R() < .5 ? '#8a6038' : PAL.wood3, (R() - .5) * .1, Y - .05, (i + .5) * len / n);
    pl.rotation.y = (R() - .5) * .05;
    if (R() < .25) box(r, .04, .02, .04, PAL.iron, (R() - .5) * 1.8, Y + .005, (i + .5) * len / n, { noShadow: true });
  }
  // bollards with rope, coils, crates, barrel, net
  for (const sx of [-1, 1]) {
    tcyl(r, .14, .17, .55, PAL.wood2, sx * (W / 2 - .2), Y + .27, len - .35, 6);
    mk(r, torusGeo(.17, .05, 4, 8), PAL.rope, sx * (W / 2 - .2), Y + .32, len - .35).rotation.x = HP;
  }
  tcyl(r, .14, .17, .5, PAL.wood2, W / 2 - .2, Y + .25, len - 3.4, 6);
  ropeCoil(r, -.6 - e, Y, len - 1.4, 1);
  ropeCoil(r, .65 + e, Y, 2.0, .8);
  crate(r, -.6 - e, Y, 1.0, .75, .2); crate(r, -.62 - e, Y + .75, 1.05, .55, -.3); crate(r, .55 + e, Y, .7, .6, .5);
  barrel(r, -.7 - e, Y, 2.4, .9);
  const net = ball(r, .45, '#4a5a3a', -.5 - e, Y + .05, len - 2.6, 0); net.scale.set(1.2, .25, .9);
  amphora(r, .7 + e, Y, len - 1.1, .7, PAL.terra, 1);
  // ladder down to the water by the mooring spot
  for (const dz of [-.25, .25]) box(r, .06, 1.2, .06, PAL.wood2, W / 2 + .05, Y - .45, len - 3 + dz);
  for (let i = 0; i < 4; i++) box(r, .06, .05, .55, PAL.wood2, W / 2 + .05, Y - .1 - i * .28, len - 3);
  // lantern post at the end
  const lx = -W / 2 + .2, lz = len - .25;
  tcyl(r, .07, .09, 2.2, PAL.woodD, lx, Y + 1.1, lz, 5);
  box(r, .5, .06, .06, PAL.woodD, lx + .2, Y + 2.1, lz);
  box(r, .26, .05, .26, PAL.iron, lx + .42, Y + 1.98, lz);
  box(r, .26, .05, .26, PAL.iron, lx + .42, Y + 1.62, lz);
  for (const [dx, dz] of [[-.1, -.1], [.1, -.1], [-.1, .1], [.1, .1]]) box(r, .03, .36, .03, PAL.iron, lx + .42 + dx, Y + 1.8, lz + dz, { noShadow: true });
  const glow = dyn(box(r, .16, .26, .16, '#ffcf6a', lx + .42, Y + 1.8, lz, { basic: true, noShadow: true }));
  p.lamp = glow; p.light = anchor(r, lx + .42, Y + 1.8, lz); p.lightColor = '#ffb860';
  if (WORLDLOOK.on) { // worldlook6 (Roy 19.11, detail the camera sees): a timber kerb along both edges with a lit top, the piles
    // standing up through it as short posts, a row of iron nails over each stringer on every plank, and a hawser lashed round the outermost piles (no dice)
    for (const sx of [-1, 1]) {
      box(r, .22, .18, len - .1, PAL.woodD, sx * (W / 2 - .06), Y + .09, len / 2 + .05); box(r, .2, .03, len - .14, '#8a6a46', sx * (W / 2 - .06), Y + .19, len / 2 + .05, { noShadow: true });
      for (let z = .5; z <= len - .2; z += 2.3) { tcyl(r, .16, .17, .42, '#4a3424', sx * (W / 2 + .02), Y + .21, Math.min(z, len - .25), 6); tcyl(r, .12, .12, .03, '#9a7a52', sx * (W / 2 + .02), Y + .43, Math.min(z, len - .25), 6, { noShadow: true }); }
      for (let i = 0; i < n; i++) box(r, .05, .02, .05, PAL.iron, sx * (W / 2 - .12), Y + .01, (i + .5) * len / n, { noShadow: true });
      mk(r, torusGeo(.2, .045, 4, 8), PAL.rope, sx * (W / 2 + .02), Y - .1, len - .25).rotation.x = HP;
    }
    for (let i = 0; i < n; i += 3) box(r, W - .3, .015, .03, '#4a3020', 0, Y + .004, i * len / n + .02, { noShadow: true }); // the darker gaps between some boards
  }
  p.moor = anchor(r, W / 2 + 1.25, 0, len - 3);
  p.deck = { x: 0, z: len / 2, hw: W / 2, hd: len / 2, y: Y };
  circ(p, -.6 - e, 1.0, .5); circ(p, .55 + e, .7, .42); circ(p, -.7 - e, 2.4, .32); circ(p, lx + .1, lz, .2);
  for (const sx of [-1, 1]) circ(p, sx * (W / 2 - .2), len - .35, .2);
  p.update = (dt, t) => { const k = .85 + Math.sin(t * 7.3) * .08 + Math.sin(t * 13.1) * .05; glow.scale.set(.16 * k, .26 * k, .16 * k); p.flicker = k; };
  return done(p);
}

// ================================================================== PORTALS
const PORTAL_KINDS = {
  underworld: { pal: ['#050d0b', '#0e3326', '#1d7a4e', '#5fd38a', '#d8ffb8'], rune: '#7dffa8', runeDim: '#26302b', arms: 3, twist: 1.6, speed: .9, stars: 0, core: .45 },
  sea: { pal: ['#04173a', '#0b3d7a', '#1c6fb8', '#58b4e8', '#f0fbff'], rune: '#8ff0ff', runeDim: '#3a4e5a', arms: 4, twist: 2.2, speed: .7, stars: 0, core: .4 },
  origin: { pal: ['#0c0616', '#3a1550', '#1f6f8a', '#e8782a', '#ffe8a8'], rune: '#ffb34a', runeDim: '#3a2e3a', arms: 2, twist: 2.6, speed: .35, stars: .025, core: .65 },
  olympus: { pal: ['#a07a30', '#dcae48', '#f4d77e', '#fff3cc', '#ffffff'], rune: '#fff0a0', runeDim: '#8a8170', arms: 5, twist: 1.2, speed: .6, stars: .01, core: .7 },
  realm: { pal: ['#052a2a', '#0d5a55', '#1f9a90', '#5fe0cf', '#e0fff8'], rune: '#7ff7e8', runeDim: '#34403e', arms: 3, twist: 2.0, speed: .8, stars: 0, core: .5 },
};

export function makePortal(kind = 'realm') {
  if (!PORTAL_KINDS[kind]) kind = 'realm';
  const K = PORTAL_KINDS[kind], p = newProp('portal_' + kind), r = p.root, R = rng(kind.length * 17);
  p.kind = kind; p.K = K;
  const runeMat = uniq(K.runeDim, true); p.runeMat = runeMat; p.runeOn = new THREE.Color(K.rune); p.runeDim = new THREE.Color(K.runeDim);
  const runes = dyn(pivot(r, 0, 0, 0)); p.runes = runes;
  const seal = dyn(pivot(r, 0, 0, 0)); p.seal = seal;
  const ground = { underworld: PAL.basalt2, sea: '#d9c7a4', origin: '#2a2433', olympus: PAL.marble2, realm: '#8d9690' }[kind];
  tcyl(r, 3.0, 3.15, .1, ground, 0, .05, 0, 16);
  tcyl(r, 2.2, 2.2, .02, kind === 'olympus' ? PAL.gold : PAL.basalt3, 0, .11, 0, 16, { noShadow: true });
  tcyl(r, 2.05, 2.05, .03, ground, 0, .12, 0, 16, { noShadow: true });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; const g = glyph(runes, GKEYS[i % GKEYS.length], .28, .05, runeMat, Math.cos(a) * 2.6, .12, Math.sin(a) * 2.6); g.rotation.set(-HP, 0, Math.atan2(-Math.cos(a), -Math.sin(a))); }
  let swirlGeo, cy, rad, center = [0, 0];
  const ringKind = kind === 'realm' || kind === 'sea' || kind === 'origin';
  if (ringKind) {
    const n = 16, R0 = 1.8, R1 = 2.5, rm = (R0 + R1) / 2, dep = .8; cy = R1 + .12;
    const cols = { realm: ['#7f8f88', '#6f7e78', '#8a9a92'], sea: ['#e8a08a', '#efdcc0', '#d98872'], origin: ['#2a2238', '#1d1828', '#352b45'] }[kind];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + (kind === 'origin' ? .08 : 0), key = Math.abs(a - HP) < .2;
      const gap = kind === 'origin' ? .78 : .95;
      const w = TAU * rm / n * gap, x = Math.cos(a) * rm, y = cy + Math.sin(a) * rm;
      const b = box(r, key ? w * 1.25 : w, key ? (R1 - R0) * 1.35 : R1 - R0, key ? dep * 1.2 : dep, cols[i % cols.length], x, y, 0);
      b.rotation.z = a + HP;
      if (kind === 'origin') { b.rotation.x = (R() - .5) * .3; b.rotation.y = (R() - .5) * .3; }
      if (i % 2 === 0 && !key) glyph(runes, GKEYS[(i / 2) % GKEYS.length], .3, .06, runeMat, x, y, dep / 2 + .02, a - HP);
    }
    // feet
    for (const sx of [-1, 1]) rbox(r, 1.0, .9, 1.1, cols[0], sx * 1.45, .5, 0, 0, 0, sx * .25);
    rad = R0; swirlGeo = new THREE.CircleGeometry(R0 + .08, 40);
    if (kind === 'realm') {
      for (let i = 0; i < 7; i++) { const a = R() * Math.PI; box(r, .3 + R() * .3, .08, .5, '#5c7a46', Math.cos(a) * R1, cy + Math.sin(a) * R1 + .02, (R() - .5) * .3, { noShadow: true }).rotation.z = a + HP; }
      box(r, .4, .4, .2, '#1f9a90', 0, cy + rm, dep / 2 + .12, { basic: true, noShadow: true }).rotation.z = Math.PI / 4;
    } else if (kind === 'sea') {
      // scallop keystone, barnacles, coral at the feet, starfish
      const fan = mk(r, sectorGeo(.75, .12, -1.2, 1.2, 7), '#f6e6cc', 0, cy + R1 + .1, dep / 2 + .05); fan.rotation.z = 0;
      for (let k = 0; k < 6; k++) { const a = -1 + k * .4; rbox(r, .04, .7, .02, '#d9b48c', Math.sin(a) * .35, cy + R1 + .1 + Math.cos(a) * .35, dep / 2 + .13, 0, 0, -a, { noShadow: true }); }
      for (let i = 0; i < 14; i++) { const a = R() * TAU; ball(r, .07 + R() * .06, '#f4efe4', Math.cos(a) * (rm + (R() - .5) * .5), cy + Math.sin(a) * (rm + (R() - .5) * .5), dep / 2 + .02, 0, { noShadow: true }); }
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) {
        const bx = sx * (2.1 + R() * .5), bz = (R() - .5) * 1.2, h = .6 + R() * .7, c = k % 2 ? '#e8583a' : '#f08a4a';
        tcyl(r, .05, .09, h, c, bx, h / 2, bz, 5); rbox(r, .06, h * .5, .06, c, bx + .15, h * .6, bz, 0, 0, -.6); rbox(r, .06, h * .45, .06, c, bx - .12, h * .55, bz, 0, 0, .7);
      }
      const sf = pivot(r, -1.2, cy - 1.05, dep / 2 + .02); sf.rotation.z = .4;
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; rbox(sf, .07, .28, .04, '#e86a3a', Math.cos(a + HP) * .13, Math.sin(a + HP) * .13, 0, 0, 0, a, { noShadow: true }); }
    } else {
      // origin: violet crystals around, orbiting rubble
      for (let i = 0; i < 9; i++) { const a = R() * TAU, d = 2.2 + R() * .7, h = .5 + R() * 1.1; const c = cone(r, .14 + R() * .1, h, i % 3 ? '#7a48c8' : '#c08aff', Math.cos(a) * d, h / 2, Math.sin(a) * d, 4); c.rotation.set((R() - .5) * .6, R() * 3, (R() - .5) * .6); }
      const orb = dyn(pivot(r, 0, cy, 0)); p.orbit = orb;
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; rock(orb, .16 + R() * .12, '#2a2238', Math.cos(a) * 2.95, Math.sin(a) * 2.95, (R() - .5) * .5, R); }
      for (let i = 0; i < 3; i++) box(r, .14, .14, .14, '#ffe8a8', (R() - .5) * 5, 3 + R() * 2, (R() - .5) * 1.5, { basic: true, noShadow: true }).rotation.set(.6, .6, 0);
    }
    // seal: crossed chains and a stone medallion
    const c45 = (R0 - .05) * .72;
    chain(seal, [-c45, cy + c45, .48], [c45, cy - c45, .48], .3, PAL.iron);
    chain(seal, [c45, cy + c45, .5], [-c45, cy - c45, .5], .3, PAL.iron);
  } else if (kind === 'underworld') {
    // Mycenaean trapezoid gate in black basalt, a skull between two serpents above the lintel
    const bw = 1.4, tw = 1.05, H = 3.7, lean = Math.atan((bw - tw) / H);
    for (const sx of [-1, 1]) {
      const j = pivot(r, sx * (bw + .55), 0, 0); j.rotation.z = -sx * lean;
      for (let k = 0; k < 3; k++) box(j, 1.1 - k * .05, H / 3 - .04, .95, k % 2 ? PAL.basalt2 : PAL.basalt, 0, H / 6 + k * H / 3, 0);
      for (let k = 0; k < 3; k++) glyph(runes, GKEYS[(k + (sx > 0 ? 3 : 0)) % GKEYS.length], .32, .06, runeMat, sx * (bw + .5 - k * .08), .8 + k * 1.05, .5);
      rbox(r, 1.4, .5, 1.2, PAL.basalt3, sx * (bw + .55), .25, 0);
      cone(r, .2, 1.0, PAL.basalt2, sx * 2.3, H + 1.2, 0, 4).rotation.z = -sx * .35;
    }
    box(r, 4.8, .8, 1.0, PAL.basalt, 0, H + .4, 0);
    box(r, 5.0, .16, 1.1, PAL.basalt3, 0, H + .86, 0);
    prism(r, 3.0, 1.25, .6, PAL.basalt2, 0, H + .94, -.15);
    const sk = pivot(r, 0, H + 1.38, .28);
    ball(sk, .32, PAL.bone, 0, .05, 0, 1).scale.set(1, .95, .7);
    box(sk, .3, .16, .2, PAL.bone, 0, -.25, 0);
    for (const sx of [-1, 1]) { box(sk, .12, .1, .05, '#0a0a0a', sx * .12, .06, .21, { noShadow: true }); box(runes, .06, .05, .04, null, sx * .12, H + 1.44, .52, { material: runeMat, noShadow: true }); }
    for (const sx of [-1, 1]) { // serpents rising toward the skull
      let prev = [sx * 1.45, H + .95, .2];
      for (let k = 1; k <= 6; k++) { const pt = [sx * (1.45 - k * .14), H + .95 + Math.sin(k * .9) * .14 + k * .05, .2]; beam(r, prev, pt, .1, .1, '#2f6a52'); prev = pt; }
      box(r, .16, .12, .12, '#2f6a52', prev[0] - sx * .06, prev[1] + .03, .2);
    }
    for (let i = 0; i < 5; i++) { const a = R() * TAU, d = 2.4 + R() * .5; ball(r, .12, PAL.bone, Math.cos(a) * d, .2, Math.sin(a) * d, 0).scale.set(1, .9, 1.1); beam(r, [Math.cos(a) * d + .2, .14, Math.sin(a) * d], [Math.cos(a) * d + .7, .14, Math.sin(a) * d + .2], .06, .06, PAL.bone); }
    const sh = new THREE.Shape(); sh.moveTo(-bw, 0); sh.lineTo(bw, 0); sh.lineTo(tw, H); sh.lineTo(-tw, H); sh.closePath();
    swirlGeo = new THREE.ShapeGeometry(sh); cy = 0; center = [0, H * .5]; rad = 2.1;
    chain(seal, [-bw + .1, .3, .5], [tw - .05, H - .2, .52], .3, PAL.iron);
    chain(seal, [bw - .1, .3, .5], [-tw + .05, H - .2, .54], .3, PAL.iron);
    p.sealY = H * .5;
  } else {
    // olympus: Ionic marble gate with gold, pediment with a sun disc, clouds at the feet
    const H = 3.6, hw = 1.45;
    for (const sx of [-1, 1]) {
      const x = sx * 1.85;
      box(r, .95, .3, .95, PAL.marble2, x, .25, 0);
      tcyl(r, .42, .46, .18, PAL.gold, x, .49, 0, 10);
      tcyl(r, .3, .34, H - .55, PAL.marble, x, .58 + (H - .55) / 2, 0, 10);
      box(r, .95, .2, .62, PAL.marble, x, H + .1, 0);
      for (const vx of [-1, 1]) { const v = cyl(r, .15, .64, PAL.gold, x + vx * .4, H + .02, 0, 8); v.rotation.x = HP; }
      glyph(runes, GKEYS[sx > 0 ? 4 : 1], .3, .06, runeMat, x, 2.0, .38);
    }
    box(r, 4.7, .45, .95, PAL.marble, 0, H + .42, 0);
    box(r, 4.72, .1, .97, PAL.gold, 0, H + .68, 0);
    box(r, 4.7, .42, .9, PAL.marble2, 0, H + .94, 0);
    for (let i = 0; i < 5; i++) glyph(runes, GKEYS[i], .26, .05, runeMat, -1.6 + i * .8, H + .94, .47);
    box(r, 5.0, .14, 1.05, PAL.marble, 0, H + 1.22, 0);
    prism(r, 5.0, 1.1, 1.0, PAL.marble, 0, H + 1.29, 0);
    prism(r, 4.0, .78, .1, '#4a6aa8', 0, H + 1.38, .48);
    const sun = cyl(r, .3, .06, PAL.gold, 0, H + 1.68, .55, 10, { noShadow: true }); sun.rotation.x = HP;
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; rbox(r, .05, .22, .03, PAL.gold, Math.cos(a) * .42, H + 1.68 + Math.sin(a) * .42 * .7, .55, 0, 0, a - HP, { noShadow: true }); }
    for (const [x, y] of [[0, H + 2.42], [-2.45, H + 1.36], [2.45, H + 1.36]]) cone(r, .14, .4, PAL.gold, x, y + .15, 0, 5);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + .3, cx = Math.cos(a) * 2.7, cz = Math.sin(a) * 1.7; for (let k = 0; k < 3; k++) { const b = ball(r, .28 + R() * .18, k === 1 ? '#f4f6fb' : '#ffffff', cx + (k - 1) * .38, .16 + (k === 1 ? .1 : 0), cz + (R() - .5) * .3, 0); b.scale.set(1.3, .5, 1); } }
    swirlGeo = new THREE.PlaneGeometry(hw * 2, H - .5); swirlGeo.translate(0, .5 + (H - .5) / 2, 0); cy = 0; center = [0, .5 + (H - .5) / 2]; rad = 1.85;
    chain(seal, [-hw + .05, .7, .5], [hw - .05, H - .15, .52], .3, '#8a7a5a');
    chain(seal, [hw - .05, .7, .5], [-hw + .05, H - .15, .54], .3, '#8a7a5a');
    p.sealY = .5 + (H - .5) / 2;
  }
  // stone seal medallion with a lock
  const my = ringKind ? cy : p.sealY;
  const med = cyl(seal, .5, .2, kind === 'olympus' ? PAL.marble2 : PAL.stone2, 0, my, .6, 12); med.rotation.x = HP;
  mk(seal, torusGeo(.5, .06, 4, 14), PAL.bronze, 0, my, .66);
  glyph(seal, 'F', .45, .08, mat('#7a2a22'), 0, my, .72);
  box(seal, .26, .22, .1, PAL.bronze, 0, my - .62, .62);
  mk(seal, torusGeo(.09, .03, 4, 8), PAL.iron, 0, my - .46, .62);
  // swirl surface
  const sw = new THREE.Mesh(swirlGeo, swirlMaterial({ pal: K.pal, arms: K.arms, twist: K.twist, radius: rad, center, stars: K.stars, core: K.core, pix: 7 }));
  sw.position.set(0, cy, 0); dyn(sw); r.add(sw); p.swirl = sw;
  // motes drifting around the swirl
  const motes = dyn(pivot(r, 0, ringKind ? cy : p.sealY, .3), true); p.motes = motes;
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, d = .7 + (i % 3) * .35; box(motes, .09, .09, .09, null, Math.cos(a) * d, Math.sin(a) * d, (i % 2) * .2, { material: runeMat, noShadow: true }); }
  p.center = anchor(r, 0, ringKind ? cy : p.sealY, 0);
  p.trigger = { x: 0, z: 0, r: 1.3 };
  if (ringKind) { circ(p, -1.75, 0, .6); circ(p, 1.75, 0, .6); }
  else if (kind === 'underworld') { rect(p, -2.05, 0, .7, .75); rect(p, 2.05, 0, .7, .75); }
  else { circ(p, -1.85, 0, .55); circ(p, 1.85, 0, .55); }
  p.time = R() * 10; p.power = 1; p.spin = 1; p.target = 1; p.state = 'open';
  p.update = (dt, t) => updatePortal(p, dt, t);
  done(p);
  setPortalState(p, 'open', true);
  return p;
}
export function setPortalState(p, state, snap) {
  p.state = state === 'sealed' ? 'sealed' : 'open';
  p.target = p.state === 'open' ? 1 : .34;
  p.seal.visible = p.state === 'sealed'; p.motes.visible = p.state === 'open';
  if (snap) { p.power = p.target; p.spin = p.state === 'open' ? 1 : 0; updatePortal(p, 0, 0); }
}
export function updatePortal(p, dt, t = 0) {
  const k = Math.min(1, dt * 2.5);
  p.power += (p.target - p.power) * k;
  p.spin += ((p.state === 'open' ? 1 : 0) - p.spin) * Math.min(1, dt * 1.5);
  p.time += dt * p.spin * p.K.speed;
  const u = p.swirl.material.uniforms; u.time.value = p.time; u.power.value = p.power;
  const on = clamp01((p.power - .34) / .66);
  p.runeMat.color.copy(p.runeDim).lerp(p.runeOn, on * (.82 + .18 * Math.sin(t * 3.1)));
  p.motes.rotation.z = -p.time * 1.3; p.motes.position.z = .3 + Math.sin(t * 2) * .05;
  if (p.orbit) p.orbit.rotation.z = t * .15;
}

// ================================================================== WHIRLPOOL
function funnelGeo(R, rings, seg, depth) {
  const pos = [0, 0, -depth], idx = [];
  for (let i = 1; i <= rings; i++) {
    const r = R * Math.pow(i / rings, 1.25), d = -depth * Math.pow(1 - r / R, 2.2);
    for (let j = 0; j < seg; j++) { const a = j / seg * TAU; pos.push(Math.cos(a) * r, Math.sin(a) * r, d); }
  }
  for (let j = 0; j < seg; j++) idx.push(0, 1 + j, 1 + (j + 1) % seg);
  for (let i = 1; i < rings; i++) {
    const o0 = 1 + (i - 1) * seg, o1 = 1 + i * seg;
    for (let j = 0; j < seg; j++) { const a = o0 + j, b = o0 + (j + 1) % seg, c = o1 + j, d = o1 + (j + 1) % seg; idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// ~16 units across, sits on the water surface (y=0); `radius` pull zone, `coreRadius` the drain
export function makeWhirlpool() {
  const p = newProp('whirlpool'), r = p.root, RAD = 8, DEPTH = 0; // flat: the depth is painted, so a sea plane never hides it
  const m = swirlMaterial({ pal: ['#06182e', '#1a5585', '#2a7ab0', '#7cc4e8', '#f2fbff'], arms: 5, twist: 2.4, radius: RAD, pix: 3, fade: .3, core: .35, hole: .32, sharp: 2.2 });
  const sw = new THREE.Mesh(funnelGeo(RAD, 12, 48, DEPTH), m); sw.rotation.x = -HP; sw.position.y = .06; dyn(sw); r.add(sw); p.swirl = sw;
  const deb = dyn(pivot(r, 0, 0, 0), true); p.debris = [];
  const mkDeb = (f) => { const g = pivot(deb, 0, 0, 0); f(g); p.debris.push(g); };
  mkDeb((g) => box(g, 1.3, .1, .3, PAL.wood3, 0, 0, 0));
  mkDeb((g) => barrel(g, 0, -.3, 0, .8));
  mkDeb((g) => box(g, .6, .5, .6, PAL.wood3, 0, 0, 0));
  mkDeb((g) => { box(g, 2.0, .12, .12, PAL.wood2, 0, 0, 0); box(g, .5, .1, .4, PAL.cloth, .5, 0, .2); });
  p.debris.forEach((d, i) => { d.userData.ph = i / p.debris.length; d.userData.a0 = i * 1.7; });
  p.radius = RAD; p.coreRadius = 1.6; p.time = 0;
  p.update = (dt, t) => updateWhirlpool(p, dt, t);
  done(p); updateWhirlpool(p, 0, 0);
  return p;
}
export function updateWhirlpool(p, dt, t = 0) {
  p.time += dt; p.swirl.material.uniforms.time.value = p.time * .9;
  for (const d of p.debris) {
    const f = (p.time * .035 + d.userData.ph) % 1, rr = p.radius * .88 * (1 - f) + .3;
    const a = d.userData.a0 - p.time * .35 - Math.log(rr) * 2.4;
    d.position.set(Math.cos(a) * rr, .1 - smooth(3, .4, rr) * .3, Math.sin(a) * rr);
    d.rotation.set(Math.sin(p.time + a) * .25, -a, Math.cos(p.time * 1.3) * .25);
    d.scale.setScalar(smooth(.4, 3, rr)); d.visible = rr > .45;
  }
}

// ================================================================== WAYSTONE
export function makeWaystone() {
  const p = newProp('waystone'), r = p.root;
  const S = '#bdb7a8', S2 = '#9e998b';
  tcyl(r, 1.35, 1.45, .22, PAL.stone2, 0, .11, 0, 8);
  tcyl(r, 1.0, 1.08, .2, PAL.stone, 0, .32, 0, 8);
  box(r, 1.15, .22, .5, S2, 0, .53, 0);
  box(r, 1.0, 1.9, .36, S, 0, 1.59, 0);
  mk(r, halfCylZGeo(), S, 0, 2.54, 0).scale.set(.5, .5, .36);
  for (const sx of [-1, 1]) box(r, .1, 1.9, .4, S2, sx * .5, 1.59, 0);
  const runeMat = uniq('#4a525a', true); p.runeMat = runeMat;
  const runes = dyn(pivot(r, 0, 0, 0)); p.runes = runes;
  for (const sz of [-1, 1]) {
    const f = pivot(r, 0, 0, sz * .19); f.rotation.y = sz > 0 ? 0 : Math.PI;
    const fr = pivot(runes, 0, 0, sz * .19); fr.rotation.y = f.rotation.y;
    // gilded laurel wreath
    for (let k = 0; k < 14; k++) {
      const a = -HP + .35 + k / 13 * (TAU - .7), cx = Math.cos(a) * .4, cy = 1.72 + Math.sin(a) * .4;
      rbox(f, .13, .06, .03, k % 2 ? '#c9a24a' : '#a88a3a', cx, cy, .01, 0, 0, a + HP + (k % 2 ? .5 : -.5), { noShadow: true });
    }
    // serpent rune
    let prev = [.16, 1.38, .03];
    for (let k = 1; k <= 7; k++) { const pt = [Math.sin(k * 1.1) * .17, 1.38 + k * .095, .03]; beam(fr, prev, pt, .1, .06, null, { material: runeMat, noShadow: true }); prev = pt; }
    box(fr, .18, .12, .06, null, prev[0] + .04, prev[1] + .07, .03, { material: runeMat, noShadow: true });
    glyph(fr, 'O', .2, .04, runeMat, 0, 1.0, .02);
  }
  ball(r, .1, PAL.gold, 0, 3.08, 0, 0);
  const glow = dyn(pivot(r, 0, 0, 0), true); p.glow = glow;
  mk(glow, torusGeo(1.18, .05, 3, 24), null, 0, .44, 0, { material: runeMat, noShadow: true }).rotation.x = HP;
  const bm = new THREE.MeshBasicMaterial({ color: '#7ff7e8', transparent: true, opacity: .09, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const beamMesh = new THREE.Mesh(gc('wsbeam', () => new THREE.CylinderGeometry(.22, .4, 7, 8, 1, true)), bm); beamMesh.position.y = 6.9; glow.add(beamMesh);
  const crystal = dyn(mk(r, octGeo(), null, 0, 3.55, 0, { material: uniq('#8ff9ec', true), noShadow: true })); crystal.scale.set(.2, .32, .2); p.crystal = crystal;
  p.active = false;
  p.update = (dt, t) => {
    crystal.rotation.y += dt * 1.6; crystal.position.y = 3.55 + Math.sin(t * 2) * .08;
    if (p.active) runeMat.color.set('#7ff7e8').multiplyScalar(.85 + .15 * Math.sin(t * 3));
  };
  rect(p, 0, 0, .7, .45); circ(p, 0, 0, .75);
  done(p);
  setWaystoneActive(p, false);
  return p;
}
export function setWaystoneActive(w, on) {
  w.active = !!on;
  w.runeMat.color.set(on ? '#7ff7e8' : '#4a525a');
  w.crystal.visible = w.active; w.glow.visible = w.active;
}

// ================================================================== CHEST
export function makeChest(rarity = 'common') {
  if (!RARITY[rarity]) rarity = 'common';
  const T = { common: ['#7a4a28', '#a8692e'], rare: ['#6a4026', '#7fa8d8'], epic: ['#4a2e36', '#a77ad8'], legendary: ['#5a2e1e', '#f2b630'] }[rarity];
  const [wood, band] = T, glowC = RARITY[rarity];
  const p = newProp('chest_' + rarity), r = p.root, W = 1.1, H = .6, D = .72;
  p.rarity = rarity;
  const body = dyn(pivot(r, 0, 0, 0)); p.body = body;
  box(body, W, H, D, wood, 0, H / 2, 0);
  for (const y of [.2, .4]) box(body, W + .01, .025, D + .01, PAL.woodD, 0, y, 0, { noShadow: true });
  for (const sx of [-.33, .33]) box(body, .1, H + .02, D + .04, band, sx, H / 2, 0);
  box(body, W + .06, .08, D + .06, band, 0, .04, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(body, .07, H, .07, band, sx * W / 2, H / 2, sz * D / 2);
  box(body, .22, .26, .04, band, 0, H - .1, D / 2 + .02);
  box(body, .05, .09, .02, PAL.dark, 0, H - .13, D / 2 + .045, { noShadow: true });
  ball(body, .3, '#f2c14e', 0, H - .02, 0, 1, { basic: true, noShadow: true }).scale.set(1.6, .35, .95);
  if (rarity !== 'common') for (const sx of [-1, 1]) ball(body, .05, glowC, sx * .33, H * .5, D / 2 + .04, 0, { basic: true, noShadow: true });
  const lid = dyn(pivot(body, 0, H, -D / 2)); p.lid = lid;
  mk(lid, halfCylXGeo(), wood, 0, 0, D / 2).scale.set(W, .22, D / 2);
  for (const sx of [-.33, .33]) mk(lid, halfCylXGeo(), band, sx, 0, D / 2).scale.set(.1, .24, D / 2 + .02);
  box(lid, W + .04, .05, .06, band, 0, .02, D + .01);
  box(lid, .15, .18, .04, band, 0, -.04, D + .03);
  if (rarity !== 'common') { const gm = mk(lid, octGeo(), glowC, 0, .25, D / 2, { basic: true, noShadow: true }); gm.scale.set(.09, .11, .09); }
  // rarity glow: ground ring, sparkles, and a light shaft when opened
  if (rarity !== 'common') {
    const rm = new THREE.MeshBasicMaterial({ color: glowC, transparent: true, opacity: .32, depthWrite: false, fog: true });
    const ring = new THREE.Mesh(gc('chestring', () => { const g = new THREE.RingGeometry(.75, 1.05, 20); g.rotateX(-HP); return g; }), rm);
    ring.position.y = .03; dyn(ring); r.add(ring); p.ring = ring;
    const sp = dyn(pivot(r, 0, 0, 0), true); p.sparkles = sp;
    for (let i = 0; i < (rarity === 'legendary' ? 5 : 3); i++) { const s = mk(sp, octGeo(), glowC, 0, 0, 0, { basic: true, noShadow: true }); s.scale.setScalar(.06); s.userData.ph = i * 2.1; }
  }
  const bmat = new THREE.MeshBasicMaterial({ color: rarity === 'common' ? '#ffe6a0' : glowC, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const shaft = new THREE.Mesh(gc('chestshaft', () => new THREE.CylinderGeometry(.62, .4, 2.6, 8, 1, true)), bmat);
  shaft.position.y = H + 1.3; shaft.visible = false; dyn(shaft); r.add(shaft); p.shaft = shaft;
  p.openAngle = -1.95; p.opened = false;
  p.update = (dt, t) => {
    if (p.sparkles) for (const s of p.sparkles.children) { const a = t * .9 + s.userData.ph; s.position.set(Math.cos(a) * .7, .35 + ((t * .4 + s.userData.ph) % 1.2), Math.sin(a) * .55); s.rotation.y = t * 3; }
    if (p.ring) p.ring.material.opacity = .24 + .1 * Math.sin(t * 3);
  };
  rect(p, 0, 0, W / 2 + .04, D / 2 + .04);
  done(p);
  return p;
}
// Plays the lid animation (self-driven); resolves once the lid is open.
export function openChest(c) {
  if (c.opened) return Promise.resolve(c);
  c.opened = true;
  return new Promise((res) => {
    let t = 0, last = performance.now(), resolved = false;
    c.shaft.visible = true;
    const step = (now) => {
      const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
      const sq = t < .1 ? 1 - t / .1 * .1 : t < .26 ? .9 + (t - .1) / .16 * .16 : 1.06 - Math.min(1, (t - .26) / .2) * .06;
      c.body.scale.set(1 + (1 - sq) * .5, sq, 1 + (1 - sq) * .5);
      const k = Math.max(0, t - .08);
      c.lid.rotation.x = c.openAngle * (1 - Math.abs(Math.exp(-4.5 * k) * Math.cos(TAU * 1.6 * k)));
      c.shaft.material.opacity = .4 * smooth(.05, .3, t) * (1 - smooth(1.2, 2.6, t));
      c.shaft.scale.y = .6 + smooth(0, .5, t) * .6;
      if (!resolved && t > .7) { resolved = true; res(c); }
      if (t < 2.7) requestAnimationFrame(step); else { c.lid.rotation.x = c.openAngle; c.body.scale.set(1, 1, 1); c.shaft.visible = false; }
    };
    requestAnimationFrame(step);
  });
}
export function resetChest(c) { c.opened = false; c.lid.rotation.x = 0; c.body.scale.set(1, 1, 1); c.shaft.visible = false; }

// ================================================================== LANDMARKS
function tripod(parent, x, z, h = 1.2, bowl = PAL.bronze, pal = FIRE, fs = 1) {
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; beam(parent, [x + Math.cos(a) * .42, 0, z + Math.sin(a) * .42], [x + Math.cos(a) * .2, h, z + Math.sin(a) * .2], .07, .07, bowl); }
  tcyl(parent, .5, .26, .3, bowl, x, h + .1, z, 8);
  return flame(parent, x, h + .2, z, fs, pal);
}
const flicker = (list) => (dt, t) => { for (const f of list) flick(f, t); };

// Parthenon-like summit temple, front (stairs) facing +z, ~16 x 33 footprint.
export function makeOlympusTemple() {
  const p = newProp('olympus_temple'), r = p.root;
  const W = 14, L = 30, M = PAL.marble, M2 = PAL.marble2, M3 = PAL.marble3, G = PAL.gold;
  for (let i = 0; i < 3; i++) { const e = (2 - i) * .7; box(r, W + e * 2, .45, L + e * 2, i === 1 ? M2 : M3, 0, .225 + i * .45, 0); }
  const top = 1.35;
  for (let i = 0; i < 5; i++) box(r, 7.2, top * (5 - i) / 5, .55, i % 2 ? M2 : M, 0, top * (5 - i) / 10, L / 2 + .2 + (i + .5) * .55);
  for (const sx of [-1, 1]) box(r, .5, top + .3, 3.0, M3, sx * 3.85, (top + .3) / 2, L / 2 + 1.5);
  const colR = .55, colH = 6.4, nx = 6, nz = 13;
  const xs = [...Array(nx)].map((_, i) => -W / 2 + 1 + i * (W - 2) / (nx - 1));
  const zs = [...Array(nz)].map((_, i) => -L / 2 + 1 + i * (L - 2) / (nz - 1));
  const column = (x, z) => gcol(p, DORIC, x, z, top, colH + .58, colR, { ord: 'doric', c: M, k: M, paint: [M2, G, G], fl: 12 }); // gilt annulets
  for (const x of xs) for (const z of [zs[0], zs[nz - 1]]) column(x, z);
  for (const z of zs.slice(1, -1)) for (const x of [xs[0], xs[nx - 1]]) column(x, z);
  // cella (open to the sky in the middle) with a glowing door, two columns in antis, Zeus inside
  const cz0 = -L / 2 + 3.2, cz1 = L / 2 - 4.2, cw = W - 4.6, cl = cz1 - cz0, ccz = (cz0 + cz1) / 2;
  box(r, cw, colH, .8, M2, 0, top + colH / 2, cz1 - .4); box(r, cw, colH, .8, M2, 0, top + colH / 2, cz0 + .4);
  for (const sx of [-1, 1]) box(r, .8, colH, cl, M2, sx * (cw / 2 - .4), top + colH / 2, ccz);
  box(r, cw - 1.5, .06, cl - 1.5, '#f2e9d4', 0, top + .03, ccz, { noShadow: true });
  for (const sx of [-1, 1]) { box(r, .14, .07, cl - 2.4, G, sx * (cw / 2 - 1.3), top + .05, ccz, { noShadow: true }); box(r, cw - 2.6, .07, .14, G, 0, top + .05, ccz + sx * (cl / 2 - 1.2), { noShadow: true }); }
  box(r, 2.6, 4.3, .1, '#f2c45a', 0, top + 2.15, cz1 + .03, { basic: true });
  box(r, .9, 3.0, .12, '#7a5a2a', 0, top + 1.5, cz1 + .05);
  for (const sx of [-1, 1]) { box(r, .25, 4.6, .3, G, sx * 1.42, top + 2.3, cz1 + .1); rbox(r, 1.25, 4.2, .1, PAL.bronze, sx * 1.9, top + 2.1, cz1 + .55, 0, sx * -1.1, 0); }
  box(r, 3.1, .3, .3, G, 0, top + 4.6, cz1 + .1);
  for (const sx of [-1, 1]) column(sx * 1.9, cz1 + 1.6);
  box(r, 2.4, 1.1, 2.4, M, 0, top + .55, -5.6); box(r, 2.6, .12, 2.6, G, 0, top + 1.12, -5.6);
  statuette(r, 0, top + 1.15, -5.6, 2.7, G, 0, 1);
  { let prev = [.97, top + 1.15 + 3.75, -5.6]; for (const [dx, dy] of [[.3, .55], [-.3, .4], [.3, .55]]) { const pt = [prev[0] + dx, prev[1] + dy, prev[2]]; beam(r, prev, pt, .16, .16, '#fff2a8', { basic: true }); prev = pt; } }
  box(r, 3.4, .06, 4.6, '#3a5f9a', 0, top + .08, -.6, { noShadow: true });
  for (const sx of [-1, 1]) { box(r, .16, .14, 4.9, G, sx * 1.78, top + .1, -.6, { noShadow: true }); box(r, 3.7, .14, .16, G, 0, top + .1, -.6 + sx * 2.38, { noShadow: true }); }
  // entablature as a hollow ring so the open cella shows from above
  const y0 = top + colH + .58, EW = 1.75;
  const ring = (y, h, w, l, color, o) => {
    for (const sz of [-1, 1]) box(r, w, h, EW, color, 0, y, sz * (l / 2 - EW / 2), o);
    for (const sx of [-1, 1]) box(r, EW, h, l - 2 * EW + .02, color, sx * (w / 2 - EW / 2), y, 0, o);
  };
  ring(y0 + .425, .85, W - .4, L - .4, M);
  ring(y0 + .9, .12, W - .34, L - .34, G);
  ring(y0 + 1.43, .95, W - .5, L - .5, M2);
  const TG = '#4d5f86', fz = (L - .5) / 2 + .03, fx = (W - .5) / 2 + .03;
  const mid = (a) => a.flatMap((v, i) => (i ? [(a[i - 1] + v) / 2, v] : [v]));
  for (const x of mid(xs)) for (const sz of [-1, 1]) box(r, .42, .9, .08, TG, x, y0 + 1.43, sz * fz, { noShadow: true });
  for (const z of mid(zs)) for (const sx of [-1, 1]) box(r, .08, .9, .42, TG, sx * fx, y0 + 1.43, z, { noShadow: true });
  for (let i = 0; i < nx - 1; i++) for (const k of [.25, .75]) box(r, .3, .3, .06, G, xs[i] + (xs[i + 1] - xs[i]) * k, y0 + 1.43, fz, { noShadow: true });
  ring(y0 + 2.06, .32, W + .5, L + .5, M);
  // roof over the front and back thirds: tiles, gold ridge and antefixes; pediments with a blue tympanum
  const y1 = y0 + 2.22, RW = W + .5, RH = 2.5, RL = L + .5, slope = Math.atan(RH / (RW / 2)), SD = 7.75;
  for (const sz of [-1, 1]) {
    const zc = sz * (RL / 2 - SD / 2), zi = zc - sz * SD / 2, zf = sz * RL / 2;
    prism(r, RW, RH, SD, '#e6decd', 0, y1, zc);
    for (let k = 1; k <= 6; k++) for (const sx of [-1, 1]) { const f = k / 7; rbox(r, .14, .1, SD, '#d0c6b0', sx * RW / 2 * (1 - f), y1 + RH * f + .05, zc, 0, 0, -sx * slope, { noShadow: true }); }
    box(r, .26, .2, SD + .1, G, 0, y1 + RH + .02, zc);
    for (let z = zc - SD / 2 + .5; z < zc + SD / 2; z += 1.55) for (const sx of [-1, 1]) box(r, .16, .22, .16, G, sx * (RW / 2 + .02), y1 + .12, z, { noShadow: true });
    for (const sx of [-1, 1]) beam(r, [sx * (RW / 2 + .05), y1 + .05, zi], [0, y1 + RH + .1, zi], .22, .2, G, { noShadow: true });
    prism(r, RW - 1.2, RH - .55, .14, '#4a6aa8', 0, y1 + .2, zf);
    for (const sx of [-1, 1]) beam(r, [sx * (RW / 2 + .1), y1 + .05, zf + sz * .08], [0, y1 + RH + .14, zf + sz * .08], .3, .26, M);
    cone(r, .3, .8, G, 0, y1 + RH + .45, zf, 5); for (const sx of [-1, 1]) cone(r, .22, .55, G, sx * RW / 2, y1 + .3, zf, 5);
    if (sz > 0) {
      const sun = cyl(r, .5, .1, G, 0, y1 + 1.0, zf + .1, 12, { noShadow: true }); sun.rotation.x = HP;
      for (const [x, s2] of [[-1.5, .85], [1.5, .85], [-3.4, .58], [3.4, .58]]) statuette(r, x, y1 + .2, zf + .05, s2, G, 0, x > 0 ? 1 : 0);
      for (const sx of [-1, 1]) rbox(r, 1.4, .3, .18, G, sx * 5.1, y1 + .35, zf + .05, 0, 0, sx * -.12);
    }
  }
  // holy braziers and statues before the stairs
  const flames = [];
  for (const sx of [-1, 1]) {
    flames.push(tripod(r, sx * 4.6, L / 2 + 2.3, 1.25, G, HOLYFIRE, 1.3));
    box(r, 1.5, 1.3, 1.5, M2, sx * 7.3, .65, L / 2 + 2.5);
    box(r, 1.7, .2, 1.7, M, sx * 7.3, 1.4, L / 2 + 2.5);
    statuette(r, sx * 7.3, 1.5, L / 2 + 2.5, 1.5, M, sx * -.3, 1);
    let prev = [sx * 7.3 + .36 * Math.cos(sx * .3) * 1.5, 1.5 + 2.4, L / 2 + 2.5];
    for (const [dx, dy] of [[.12, .35], [-.12, .25], [.12, .35]]) { const pt = [prev[0] + dx, prev[1] + dy, prev[2]]; beam(r, prev, pt, .1, .1, G, { basic: true }); prev = pt; }
  }
  const floor = pivot(r, 0, top, 0);
  for (const sx of [-1, 1]) flames.push(tripod(floor, sx * 2.5, -4.3, 1.3, G, HOLYFIRE, 1.2));
  p.update = flicker(flames); p.flames = flames;
  p.light = anchor(r, 0, 2.5, L / 2 + 2.3); p.lightColor = '#ffe2a0'; p.altar = anchor(r, 0, top, -3.4, 0);
  p.entrance = anchor(r, 0, 0, L / 2 + 4.4, 0); p.door = anchor(r, 0, top, cz1 + 1.0, 0);
  rect(p, 0, 0, W / 2 + 1.45, L / 2 + 1.45); rect(p, 0, L / 2 + 1.55, 4.1, 1.5);
  for (const sx of [-1, 1]) { circ(p, sx * 4.6, L / 2 + 2.3, .6); rect(p, sx * 7.3, L / 2 + 2.5, .85, .85); }
  texturize(p, { [M]: 'iso', [M2]: 'iso', [M3]: 'ash' }, { min: 1 }); // (the marble roof keeps its ribs: tile texture speckles on white)
  return cdone(p);
}

// Gate of the Underworld: dark columns, green-flamed torches, carved iron doors under a skull crown. Faces +z.
export function makeUnderworldGate() {
  const p = newProp('underworld_gate'), r = p.root, R = rng(66);
  const B = PAL.basalt, B2 = PAL.basalt2, B3 = PAL.basalt3, BONE = '#a69c88';
  // the rock the gate is cut into, heaped either side of a passage through it (|x| < 1.6 stays clear up to the lintel)
  for (const [x, y, z, s] of [[-6.8, 2.6, -3.6, 3.0], [-5.9, 3.6, -4.4, 2.9], [5.9, 3.8, -4.6, 3.0], [6.6, 2.8, -3.6, 3.1], [0, 8.8, -3.6, 2.6], [-8.4, 1.4, -2.0, 2.2], [8.4, 1.5, -1.8, 2.3], [-4.8, 7.2, -3.4, 2.4], [5, 7.2, -3.5, 2.5]]) {
    const b = ball(r, s, R() < .5 ? '#2c2932' : '#36323e', x, y, z, 1); b.scale.set(1.2, .85 + R() * .3, 1); b.rotation.set(R(), R() * 6, R());
  }
  // the facade, with a real doorway through it, and a short tunnel behind the doors into the hall
  for (const sx of [-1, 1]) { box(r, 4.6, 7.2, 1.4, B3, sx * 3.9, 3.6, -1.6); box(r, .5, 5.6, 3.4, B3, sx * 1.85, 2.8, -3.5); }
  box(r, 3.2, 1.6, 1.4, B3, 0, 6.4, -1.6); box(r, 4.2, 1.2, 3.4, B3, 0, 6.2, -3.5);
  box(r, 3.2, .5, 2.6, B2, 0, .25, -3.6);
  box(r, 13, .5, 3.4, B2, 0, .25, -1.2);
  box(r, 5.4, .33, .6, B2, 0, .165, .8); box(r, 5.8, .17, .6, B2, 0, .085, 1.4);
  for (const x of [-5.2, -2.6, 2.6, 5.2]) {
    box(r, 1.35, .4, 1.35, B, x, .7, -.3);
    tcyl(r, .5, .58, 5.5, x % 5 === 0 ? B2 : B2, x, 3.65, -.3, 8);
    box(r, 1.4, .45, 1.4, B, x, 6.5, -.3);
  }
  box(r, 12.8, 1.0, 2.3, B, 0, 7.2, -.9);
  for (let i = 0; i < 7; i++) { const x = -4.5 + i * 1.5; ball(r, .22, '#8f887a', x, 7.22, .27, 0).scale.set(1, .9, .6); box(r, .14, .07, .05, '#0a0a0a', x, 7.24, .4, { noShadow: true }); }
  prism(r, 12.8, 2.4, 1.8, B2, 0, 7.7, -1.1);
  // crowning skull with horns and green eyes
  const sk = pivot(r, 0, 8.6, -.1);
  ball(sk, .72, BONE, 0, 0, 0, 1).scale.set(1, .92, .62);
  box(sk, .7, .32, .4, BONE, 0, -.6, .08);
  for (const sx of [-1, 1]) {
    box(sk, .26, .22, .1, '#080808', sx * .26, .02, .42, { noShadow: true });
    box(sk, .1, .08, .06, '#7dffa8', sx * .26, .02, .47, { basic: true, noShadow: true });
    let prev = [sx * .6, .25, 0];
    for (let k = 1; k <= 4; k++) { const pt = [sx * (.6 + k * .32), .25 + k * .3 - k * k * .03, -.05]; beam(sk, prev, pt, .24 - k * .04, .24 - k * .04, '#cfc4ae'); prev = pt; }
  }
  box(sk, .14, .2, .08, '#080808', 0, -.22, .42, { noShadow: true });
  for (const sx of [-1, 1]) cone(r, .3, 1.4, B, sx * 6.2, 8.3, -1.1, 4).rotation.z = -sx * .3;
  // door frame, iron doors, darkness beyond
  for (const sx of [-1, 1]) box(r, .7, 5.4, 1.1, B, sx * 1.95, 3.2, -.55);
  box(r, 4.6, .9, 1.2, B, 0, 6.05, -.55);
  // the dark behind the shut doors (hidden once they open, see openGate)
  p.dark = [dyn(box(r, 3.2, 5.1, .2, '#040305', 0, 3.05, -1.05, { basic: true })), dyn(box(r, 2.2, 3.0, .1, '#0c2a1a', 0, 2.2, -.93, { basic: true }))];
  for (const sx of [-1, 1]) box(r, .08, 5.1, .08, '#3fd17a', sx * 1.64, 3.05, .02, { basic: true, noShadow: true });
  box(r, 3.36, .08, .08, '#3fd17a', 0, 5.62, .02, { basic: true, noShadow: true });
  for (let k = 0; k < 4; k++) for (const sx of [-1, 1]) glyph(r, GKEYS[k + (sx > 0 ? 4 : 0)], .26, .05, mat('#5fe39a', { basic: true }), sx * 1.95, 1.4 + k * 1.1, .02);
  box(r, 3.0, .02, .7, '#1f7a4e', 0, .52, .1, { basic: true, noShadow: true });
  p.doors = [];
  for (const sx of [-1, 1]) {
    const d = dyn(pivot(r, sx * 1.6, .5, -.55)); p.doors.push(d);
    box(d, 1.6, 5.1, .2, '#2b2a30', -sx * .8, 2.55, 0);
    for (let k = 0; k < 3; k++) box(d, 1.15, 1.25, .08, '#38363e', -sx * .8, .9 + k * 1.6, .12);
    for (let k = 0; k < 4; k++) for (let q = 0; q < 2; q++) box(d, .09, .09, .06, PAL.bronze, -sx * (.35 + q * .9), .45 + k * 1.45, .14, { noShadow: true });
    ball(d, .16, BONE, -sx * 1.35, 2.7, .2, 0);
    mk(d, torusGeo(.14, .035, 4, 8), PAL.bronze, -sx * 1.35, 2.48, .24);
  }
  // torches on the inner columns and braziers by the steps
  const flames = [];
  for (const sx of [-1, 1]) {
    beam(r, [sx * 2.6, 3.4, .2], [sx * 2.6, 3.85, .72], .1, .1, PAL.iron);
    tcyl(r, .22, .12, .26, PAL.iron, sx * 2.6, 3.95, .76, 6);
    flames.push(flame(r, sx * 2.6, 4.05, .76, 1.0, GREENFIRE));
    flames.push(tripod(r, sx * 3.7, 1.6, 1.1, PAL.iron, GREENFIRE, 1.25));
  }
  // cracked plaza, bones, dead trees, pale asphodels
  for (let i = 0; i < 18; i++) {
    const x = -5 + (i % 6) * 2 + (R() - .5) * .4, z = 2.4 + Math.floor(i / 6) * 1.6 + (R() - .5) * .3;
    rbox(r, 1.7 + R() * .2, .08, 1.35 + R() * .2, R() < .5 ? '#3a3740' : '#2f2d35', x, .04, z, 0, (R() - .5) * .15, 0, { noShadow: true });
  }
  for (let i = 0; i < 6; i++) { const x = (R() - .5) * 11, z = 1.5 + R() * 4.5; if (Math.abs(x) < 2.4) continue; ball(r, .14, BONE, x, .14, z, 0).scale.set(1, .9, 1.15); beam(r, [x + .2, .08, z + .1], [x + .7, .08, z - .2], .07, .07, BONE); }
  for (const sx of [-1, 1]) {
    const x = sx * 7.6, z = 2.2;
    tcyl(r, .12, .24, 3.2, '#2a2624', x, 1.6, z, 5);
    for (const [dx, dy, dz] of [[.9, 3.6, .2], [-.7, 3.9, -.3], [.3, 4.2, .6], [-.2, 2.6, .9]]) rod(r, [x, 2.4 + dy * .1, z], [x + dx, dy, z + dz], .06, '#2a2624', 4);
    for (let k = 0; k < 5; k++) { const ax = x - sx * (1.5 + R() * 2), az = 1 + R() * 4; tcyl(r, .02, .02, .5, '#5a6a50', ax, .25, az, 3, { noShadow: true }); ball(r, .09, '#e8e6dc', ax, .52, az, 0, { basic: true, noShadow: true }); }
  }
  p.flames = flames; p.update = flicker(flames);
  p.light = anchor(r, 0, 3.5, 1.2); p.lightColor = '#6dff9e';
  p.entrance = anchor(r, 0, 0, 2.6); p.door = anchor(r, 0, .5, -.3);
  rect(p, 0, -1.4, 6.6, 1.6); rect(p, 0, .95, 2.9, .65); rect(p, 0, -4.8, 9.5, 2.2);
  for (const sx of [-1, 1]) { circ(p, sx * 3.7, 1.6, .55); circ(p, sx * 7.6, 2.2, .35); circ(p, sx * 8.4, -1.9, 2.2); rect(p, sx * 1.85, -3.5, .25, 1.7); circ(p, sx * 6.3, -4.2, 3.2); }
  p.open = false;
  return done(p);
}
// swing the gate's doors open (self-driven); resolves when done
export function openGate(g, open = true) {
  g.open = open;
  if (open) g.dark?.forEach((d) => { d.visible = false; });
  return new Promise((res) => {
    let t = 0, last = performance.now();
    const from = g.doors.map((d) => d.rotation.y), to = g.doors.map((d, i) => (open ? (i ? -1 : 1) * 1.35 : 0));
    const step = (now) => {
      const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
      const k = smooth(0, 1, t / 2.2);
      g.doors.forEach((d, i) => { d.rotation.y = lerp(from[i], to[i], k); });
      if (t < 2.2) requestAnimationFrame(step); else { if (!open) g.dark?.forEach((d) => { d.visible = true; }); res(g); }
    };
    requestAnimationFrame(step);
  });
}

// Half-ruined library hall with scroll shelves, ivy and a reading desk. Opening faces +z.
export function makeLibrary() {
  const p = newProp('library'), r = p.root, R = rng(31);
  const S = '#c8bba0', S2 = '#b3a68a', WD = '#5a3a22', WD2 = '#6e4a2c', T = .7;
  box(r, 14.6, .14, 10.6, '#b8ab90', 0, .07, 0);
  for (let i = 0; i < 16; i++) box(r, 1.0, .02, 1.0, R() < .5 ? '#a99c80' : '#c9bea4', -6 + R() * 12, .15, -4 + R() * 8.5, { noShadow: true });
  const wallRun = (horiz, fixed, from, to, heights) => {
    const n = heights.length, seg = (to - from) / n;
    heights.forEach((h, i) => {
      if (h <= 0) return;
      const c = from + (i + .5) * seg, col = i % 2 ? S : S2;
      if (horiz) box(r, seg + .02, h, T, col, c, h / 2, fixed); else box(r, T, h, seg + .02, col, fixed, h / 2, c);
      if (h > 2) for (let k = 0; k < 2; k++) { const y = .6 + R() * (h - 1); if (horiz) box(r, .5, .3, T + .06, S2, c + (R() - .5) * seg * .6, y, fixed, { noShadow: true }); else box(r, T + .06, .3, .5, S2, fixed, y, c + (R() - .5) * seg * .6, { noShadow: true }); }
    });
  };
  wallRun(true, -5, -7.35, 7.35, [5.2, 5.4, 5.2, 5.4, 4.6, 3.8, 3.0]);
  wallRun(false, -7, -5, 5, [5.2, 5.0, 4.2, 2.6, 1.5]);
  wallRun(false, 7, -5, 5, [5.2, 4.6, 0, 0, 1.2]);
  // front colonnade (one column broken) and a surviving piece of entablature
  for (const x of [-5.5, -2.5, 2.5, 5.5]) {
    const broken = x === 5.5, h = broken ? 1.5 : 4.5;
    box(r, 1.1, .25, 1.1, S2, x, .27, 4.7);
    tcyl(r, .38, .44, h, S, x, .4 + h / 2, 4.7, 10);
    if (!broken) box(r, 1.1, .3, 1.1, S2, x, 5.05, 4.7);
  }
  box(r, 6.0, .7, 1.0, S, -4.0, 5.55, 4.7);
  for (let k = 0; k < 3; k++) { const d = cyl(r, .42, .7, S, 5.0 + k * .9, .42, 6.4 + k * .3, 10); d.rotation.set(0, .3 * k, HP); }
  // roof remains: rafters, a fallen beam, a tiled patch over the north-west corner
  for (const x of [-6.2, -4.6, -3.0]) box(r, .25, .3, 9.6, WD, x, 5.75, -.2);
  beam(r, [-1.4, 5.6, -4.7], [-.9, .4, .6], .26, .3, WD);
  rbox(r, 4.8, .25, 4.6, PAL.terra, -4.6, 6.05, -2.6, .06, 0, 0);
  for (let k = 0; k < 5; k++) rbox(r, .14, .12, 4.6, PAL.terra2, -6.6 + k * 1.0, 6.2, -2.6, .06, 0, 0, { noShadow: true });
  // scroll shelves
  const SC = ['#efe2c0', '#e6d4a8', '#f3e8cc'];
  const shelf = (x, z, ry, nCol = 3) => {
    const g = pivot(r, x, 0, z); g.rotation.y = ry; const w = nCol * 1.0;
    box(g, w + .2, 3.6, .1, '#3e2816', 0, 1.95, -.32);
    for (const sx of [-1, 1]) box(g, .14, 3.7, .7, WD, sx * (w / 2 + .05), 1.95, 0);
    for (let k = 1; k < nCol; k++) box(g, .08, 3.6, .66, WD2, -w / 2 + k, 1.95, 0);
    for (let row = 0; row < 4; row++) {
      box(g, w + .2, .1, .7, WD, 0, .2 + row * .92, 0);
      for (let c = 0; c < nCol; c++) for (let s = 0; s < 3; s++) {
        if (R() < .15) continue;
        const sc = cyl(g, .13, .62, SC[(row + c + s) % 3], -w / 2 + .5 + c + (s - 1) * .29, .38 + row * .92 + (s === 1 && R() < .5 ? .22 : 0), .02, 5, { noShadow: true });
        sc.rotation.x = HP;
        if (R() < .3) box(g, .05, .05, .02, R() < .5 ? '#b8382c' : '#2f6fb3', sc.position.x, sc.position.y, .34, { noShadow: true });
      }
    }
    box(g, w + .3, .14, .8, WD, 0, 3.85, 0);
    return g;
  };
  shelf(-4.4, -4.3, 0); shelf(-1.0, -4.3, 0); shelf(2.4, -4.3, 0, 2);
  shelf(-6.3, -1.9, HP);
  const fallen = shelf(3.6, -1.2, 0, 2); fallen.rotation.set(-1.35, .5, 0); fallen.position.y = .55;
  for (let i = 0; i < 9; i++) { const sc = cyl(r, .12, .6, SC[i % 3], 2.6 + R() * 3, .26, -.4 + R() * 2.2, 5); sc.rotation.set(HP, R() * 3, 0); sc.rotation.order = 'YXZ'; }
  // reading desk with an open scroll and a candle
  const tx = -2.4, tz = .4;
  box(r, 2.4, .12, 1.2, WD2, tx, .9, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(r, .12, .84, .12, WD, tx + sx * 1.05, .48, tz + sz * .48);
  box(r, 1.0, .02, .55, PAL.parchment, tx - .2, .97, tz);
  for (const sx of [-1, 1]) { const e = cyl(r, .06, .58, PAL.parchment, tx - .2 + sx * .5, 1.0, tz, 5, { noShadow: true }); e.rotation.x = HP; }
  cyl(r, .06, .24, '#f4ead2', tx + .75, 1.08, tz - .25, 5);
  tcyl(r, .07, .09, .1, '#2a2a40', tx + .5, 1.01, tz + .3, 6);
  const candle = flame(r, tx + .75, 1.2, tz - .25, .28, FIRE);
  for (const sx of [-1, 1]) tcyl(r, .25, .22, .5, WD, tx + sx * .7, .4, tz + 1.05, 6);
  // Athena on a plinth with her owl, an owl on the wall too
  box(r, 1.1, 1.0, 1.1, S2, 5.3, .6, -3.4);
  statuette(r, 5.3, 1.1, -3.4, 1.4, PAL.marble, -.5, 1);
  const owl = (x, y, z, s) => { ball(r, .2 * s, '#8a7a62', x, y + .2 * s, z, 0).scale.y = 1.2; ball(r, .15 * s, '#8a7a62', x, y + .48 * s, z, 0); for (const sx of [-1, 1]) box(r, .07 * s, .07 * s, .04, '#f2c14e', x + sx * .07 * s, y + .5 * s, z + .13 * s, { basic: true, noShadow: true }); };
  owl(-6.2, 5.2, -5, 1.4); owl(5.55, 3.3, -3.2, .8);
  // rubble at the collapsed east wall, a sapling, ivy everywhere
  for (let i = 0; i < 12; i++) { const s = .3 + R() * .45; const b = box(r, s * 1.4, s, s, R() < .5 ? S : S2, 7.2 + (R() - .5) * 2.2, s * .4 + (i > 7 ? .4 : 0), .4 + (R() - .5) * 3.4); b.rotation.set(R(), R() * 3, R()); }
  tcyl(r, .06, .09, 2.2, '#5a4430', 6.4, 1.1, 1.2, 5); bush(r, 6.4, 2.2, 1.2, .8, R);
  bush(r, -6.0, 0, 3.6, .7, R); bush(r, 6.2, 0, 4.2, .6, R);
  const ivy = (x, y, z, nx, nz, len) => {
    for (let k = 0; k < 3; k++) ball(r, .42 + R() * .25, k % 2 ? PAL.ivy : PAL.ivy2, x + (R() - .5) * .8 * (1 - Math.abs(nx)), y + (R() - .5) * .3, z + (R() - .5) * .8 * (1 - Math.abs(nz)), 0).scale.y = .6;
    for (let k = 0; k < 3; k++) { const h = len * (.5 + R() * .5); box(r, .22 + (1 - Math.abs(nx)) * .2, h, .22 + (1 - Math.abs(nz)) * .2, k % 2 ? PAL.ivy : PAL.ivy2, x + nx * .38 + (R() - .5) * .9 * (1 - Math.abs(nx)), y - h / 2, z + nz * .38 + (R() - .5) * .9 * (1 - Math.abs(nz)), { noShadow: true }); }
  };
  ivy(-5.5, 5.4, -4.6, 0, 1, 2.6); ivy(-1, 5.6, -4.6, 0, 1, 1.4); ivy(3.0, 4.8, -4.6, 0, 1, 1.8);
  ivy(-6.6, 5.1, -3.6, 1, 0, 2.6); ivy(-6.6, 2.7, 1.2, 1, 0, 1.6); ivy(-7.4, 4.3, -.5, -1, 0, 3);
  ivy(6.6, 5.0, -3.8, -1, 0, 2.2); ivy(-4.0, 5.9, 4.7, 0, 1, 2.2); ivy(-7.0, 1.6, 3.8, 0, 1, 1.0);
  p.flames = [candle]; p.update = flicker(p.flames);
  p.light = anchor(r, tx + .75, 1.5, tz - .25); p.lightColor = '#ffb860';
  p.entrance = anchor(r, 0, 0, 6.6); p.desk = anchor(r, tx, 0, tz + 1.4, Math.PI);
  rect(p, 0, -5, 7.35, .38); rect(p, -7, 0, .38, 5.35); rect(p, 7, -3.0, .38, 2.2); rect(p, 7, 4.5, .38, .8); circ(p, 7.2, .4, 1.5);
  for (const x of [-5.5, -2.5, 2.5, 5.5]) circ(p, x, 4.7, .55);
  rect(p, 5.0 + .9, 6.7, 1.4, .5);
  for (const x of [-4.4, -1.0]) rect(p, x, -4.3, 1.6, .4); rect(p, 2.4, -4.3, 1.1, .4); rect(p, -6.3, -1.9, .4, 1.6);
  rect(p, 3.6, -1.6, 1.3, 1.2, -.5); rect(p, tx, tz, 1.2, .6); rect(p, 5.3, -3.4, .55, .55);
  texturize(p, { [S]: ['ash', 1, 'flute'], [S2]: 'ash', '#b8ab90': 'ash', [WD]: 'grain', [WD2]: 'grain', '#3e2816': 'plank', [PAL.terra]: 'tile' }, { min: .9 });
  return done(p);
}

// Minoan labyrinth entrance: ochre walls, red tapering columns, horns of consecration, double axes, a walkable maze behind.
export function makeLabyrinthEntrance(seed = 7) {
  const p = newProp('labyrinth'), r = p.root, R = rng(seed);
  const OCH = '#ddbf84', OCH2 = '#c9ab72', RED = '#a8322a', BLK = '#1f1a19', BLU = '#2f5f9a', CREAM = '#efe6d0', STONE = '#cdbf9e', STONE2 = '#b8a984';
  const H = 5.6, T = 2.2;
  const horns = (x, y, z, s = 1, c = CREAM) => { box(r, .9 * s, .25 * s, .5 * s, c, x, y + .12 * s, z); for (const sx of [-1, 1]) cone(r, .14 * s, .6 * s, c, x + sx * .3 * s, y + .5 * s, z, 5).rotation.z = -sx * .28; };
  const labrys = (x, y, z, s, c, opts) => {
    box(r, .09 * s, 1.5 * s, .07 * s, c === RED ? '#6a1a14' : PAL.bronze2, x, y, z, opts);
    for (const a of [HP, 3 * HP]) mk(r, sectorGeo(.6, .08, a - .62, a + .62, 6), c, x, y + .35 * s, z, opts).scale.set(s, s, s);
  };
  const wall = (x0, x1) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    box(r, w, H, T, OCH, cx, H / 2, -T / 2);
    box(r, w + .02, 1.1, T + .04, RED, cx, .55, -T / 2);
    box(r, w + .02, .5, T + .04, BLU, cx, H - 1.0, -T / 2);
    box(r, w + .04, .32, T + .08, BLK, cx, H - .55, -T / 2);
    box(r, w + .1, .3, T + .14, CREAM, cx, H - .2, -T / 2);
    for (let x = x0 + .5; x < x1 - .3; x += 1.1) ball(r, .13, '#f4efe2', x, H - 1.0, .04, 0, { noShadow: true });
    for (let x = x0 + 1.2; x < x1 - .6; x += 2.4) horns(x, H, -.5);
  };
  wall(-12, -1.6); wall(1.6, 12);
  box(r, 3.3, H - 4.2, T, OCH, 0, 4.2 + (H - 4.2) / 2, -T / 2);
  box(r, 3.32, .3, T + .04, RED, 0, 4.35, -T / 2);
  for (const sx of [-1, 1]) for (const k of [0, 1]) labrys(sx * (4.5 + k * 4), 2.6, .05, 1.1, RED, { noShadow: true });
  // passage into the dark, with torches
  box(r, 3.2, .05, T + .2, '#2a201a', 0, .03, -T / 2);
  box(r, 3.2, 4.2, .2, '#0d0907', 0, 2.1, -T + .05, { basic: true });
  const flames = [];
  for (const sx of [-1, 1]) { box(r, .14, .3, .14, PAL.iron, sx * 1.48, 2.5, -.7); flames.push(flame(r, sx * 1.45, 2.66, -.7, .55, FIRE)); }
  // corner towers of ashlar
  for (const sx of [-1, 1]) {
    const x = sx * 13.6;
    box(r, 3.4, 7.2, 4.6, STONE, x, 3.6, -2.0);
    for (let k = 1; k < 8; k++) box(r, 3.46, .08, 4.66, STONE2, x, k * .9, -2.0, { noShadow: true });
    box(r, 3.7, .35, 4.9, CREAM, x, 7.3, -2.0);
    horns(x, 7.45, -.5, 1.2);
  }
  // portico: red downward-tapering columns with black cushion capitals, labrys between great horns
  for (const sx of [-1, 1]) for (const z of [3.0]) {
    const x = sx * 2.0;
    tcyl(r, .44, .46, .12, BLK, x, .06, z, 10);
    tcyl(r, .44, .3, 3.3, RED, x, 1.77, z, 10);
    tcyl(r, .58, .46, .32, BLK, x, 3.58, z, 10);
    box(r, 1.2, .26, 1.2, BLK, x, 3.86, z);
  }
  box(r, 5.6, .55, 3.9, OCH, 0, 4.27, 1.75);
  box(r, 5.64, .22, 3.94, RED, 0, 4.12, 1.75);
  for (let i = 0; i < 9; i++) { const d = cyl(r, .12, .05, i % 2 ? RED : BLK, -2.4 + i * .6, 4.32, 3.72, 8, { noShadow: true }); d.rotation.x = HP; }
  horns(0, 4.55, 2.4, 2.2);
  labrys(0, 6.0, 2.4, 1.6, PAL.gold);
  // the maze: 7 x 5 cells of 3 units behind the facade, carved by a seeded depth-first search
  const NX = 7, NZ = 5, CW = 3, X0 = -NX * CW / 2, Z0 = -T;
  const cellX = (i) => X0 + (i + .5) * CW, cellZ = (j) => Z0 - (j + .5) * CW;
  const vis = new Set(), open = new Set(), stack = [[3, 0]]; vis.add('3,0');
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const nb = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && a < NX && b >= 0 && b < NZ && !vis.has(a + ',' + b));
    if (!nb.length) { stack.pop(); continue; }
    const [a, b] = nb[Math.floor(R() * nb.length)];
    open.add([Math.min(i, a), Math.min(j, b), a !== i ? 'v' : 'h'].join(',')); vis.add(a + ',' + b); stack.push([a, b]);
  }
  for (const [a, b] of [[3, 2], [2, 2], [3, 1]]) open.add(`${a},${b},v`), open.add(`${a},${b},h`); // a small central court
  const WH = 3.0, WT = .7;
  const wallBox = (x, z, w, d, h) => { box(r, w, h, d, OCH2, x, h / 2, z); box(r, w + .06, .22, d + .06, CREAM, x, h + .05, z, { noShadow: true }); box(r, w + .02, .5, d + .02, RED, x, .25, z, { noShadow: true }); rect(p, x, z, w / 2, d / 2); };
  for (let i = 0; i < NX - 1; i++) { // walls between i and i+1 run along z
    let run = null;
    for (let j = 0; j <= NZ; j++) {
      const has = j < NZ && !open.has(`${i},${j},v`);
      if (has && !run) run = j; else if (!has && run !== null) { const z0 = cellZ(run) + CW / 2, z1 = cellZ(j - 1) - CW / 2; wallBox(X0 + (i + 1) * CW, (z0 + z1) / 2, WT, z0 - z1 + WT, WH); run = null; }
    }
  }
  for (let j = 0; j < NZ - 1; j++) { // walls between j and j+1 run along x
    let run = null;
    for (let i = 0; i <= NX; i++) {
      const has = i < NX && !open.has(`${i},${j},h`);
      if (has && run === null) run = i; else if (!has && run !== null) { const x0 = cellX(run) - CW / 2, x1 = cellX(i - 1) + CW / 2; wallBox((x0 + x1) / 2, Z0 - (j + 1) * CW, x1 - x0 + WT, WT, WH); run = null; }
    }
  }
  const ZB = Z0 - NZ * CW;
  for (const sx of [-1, 1]) wallBox(sx * (NX * CW / 2 + .5), (Z0 + ZB) / 2, 1.0, Z0 - ZB + 1, 4.2);
  wallBox(0, ZB - .5, NX * CW + 2, 1.0, 4.2);
  box(r, NX * CW, .04, NZ * CW, '#a89a7a', 0, .02, (Z0 + ZB) / 2, { noShadow: true });
  const hx = cellX(3);
  box(r, 1.6, .9, 1.0, CREAM, hx - 1.5, .45, cellZ(2)); horns(hx - 1.5, .9, cellZ(2), .8, RED);
  p.flames = flames; p.update = flicker(flames);
  p.entrance = anchor(r, 0, 0, 4.6, 0); p.heart = anchor(r, hx - 1.5, 0, cellZ(2) + 1.2, 0);
  rect(p, -6.8, -T / 2, 5.2, T / 2); rect(p, 6.8, -T / 2, 5.2, T / 2);
  for (const sx of [-1, 1]) { rect(p, sx * 13.6, -2.0, 1.7, 2.3); circ(p, sx * 2.0, 3.0, .5); }
  rect(p, hx - 1.5, cellZ(2), .8, .5);
  texturize(p, { [OCH]: 'plas', [OCH2]: 'plas', [RED]: 'plas', [BLU]: 'plas', [STONE]: 'iso', [STONE2]: 'iso', [CREAM]: 'ash', '#a89a7a': 'ash' }, { min: .9 });
  return done(p);
}

// Garden of the Hesperides: a great tree with glowing golden apples, the serpent Ladon coiled on its trunk.
export function makeGoldenTree() {
  const p = newProp('golden_tree'), r = p.root, R = rng(5);
  const BARK = '#6a4a30', BARK2 = '#5a3d26';
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; beam(r, [0, 1.0, 0], [Math.cos(a) * 1.9, .05, Math.sin(a) * 1.9], .55, .4, BARK2); }
  tcyl(r, .72, 1.05, 4.8, BARK, 0, 2.4, 0, 9);
  for (const b of [[-2.4, 6.3, .4], [2.4, 6.1, -.3], [.3, 7.0, 1.8], [-.4, 6.9, -2.0], [1.4, 5.7, 2.0], [-1.5, 5.8, 1.8]]) rod(r, [0, 4.3, 0], b, .3, BARK, 6);
  const LC = ['#3f7a34', '#4f8a3c', '#5e9a46', '#356a2e'];
  const blobs = [[0, 7.7, 0, 2.7], [-2.6, 6.8, .4, 2.0], [2.6, 6.7, -.2, 2.1], [.4, 7.0, 2.4, 1.9], [-.5, 7.2, -2.4, 1.9], [1.7, 8.4, 1.0, 1.6], [-1.7, 8.5, -.8, 1.6], [2.1, 6.2, 2.0, 1.4], [-2.3, 6.2, -1.9, 1.4], [-2.4, 6.4, 2.1, 1.3], [2.4, 6.4, -2.0, 1.3]];
  blobs.forEach(([x, y, z, s], i) => { ball(r, s, LC[i % 4], x, y, z, 1).scale.y = .78; });
  const appleMat = uniq('#ffc22e', true); p.appleMat = appleMat;
  const apples = dyn(pivot(r, 0, 0, 0)); p.apples = apples;
  // apples sit mostly on the upper/outer surface of the canopy so they read from the game camera
  for (const [x, y, z, s] of blobs) for (let k = 0; k < 5; k++) {
    const a = (k / 5 + R() * .15) * TAU, e = .05 + R() * .95, d = s * .98;
    const ax = x + Math.cos(a) * Math.cos(e) * d, ay = y + Math.sin(e) * d * .78, az = z + Math.sin(a) * Math.cos(e) * d;
    ball(apples, .3, null, ax, ay, az, 0, { material: appleMat, noShadow: true });
    box(apples, .12, .08, .05, '#2f6a2a', ax + .1, ay + .29, az, { noShadow: true });
  }
  for (let k = 0; k < 5; k++) { const a = R() * TAU, d = 2.2 + R() * 2.5; ball(r, .19, '#ffc22e', Math.cos(a) * d, .17, Math.sin(a) * d, 0, { basic: true }); }
  // Ladon, coiled up the trunk
  const tr = (y) => 1.05 - y / 4.8 * .33;
  for (let k = 0; k <= 22; k++) {
    const y = .35 + k * .17, a = k * .62 + 1, rr = tr(y) + .15;
    ball(r, .21 - k * .003, k % 2 ? '#2f8a6a' : '#3fa07a', Math.cos(a) * rr, y, Math.sin(a) * rr, 0).scale.set(1.2, .8, 1.2);
    if (k % 3 === 0) box(r, .12, .05, .12, '#e2c45a', Math.cos(a) * (rr + .17), y + .02, Math.sin(a) * (rr + .17), { noShadow: true });
  }
  { const a = 22 * .62 + 1, rr = tr(4.1) + .2, hx = Math.cos(a) * rr * 1.25, hz = Math.sin(a) * rr * 1.25, hy = 4.35;
    const hd = pivot(r, hx, hy, hz); hd.rotation.y = -a;
    box(hd, .5, .24, .34, '#2f8a6a', .12, 0, 0); box(hd, .22, .1, .28, '#3fa07a', .38, -.06, 0);
    for (const sz of [-1, 1]) box(hd, .07, .07, .04, '#ff4a2a', .2, .08, sz * .17, { basic: true, noShadow: true });
    box(hd, .3, .02, .04, '#c0392b', .62, -.06, 0, { noShadow: true });
    for (let k = 0; k < 7; k++) { const ta = k * .55, tr2 = 1.4 + k * .28; ball(r, .2 - k * .02, '#2f8a6a', Math.cos(ta) * tr2, .16, Math.sin(ta) * tr2 - .3, 0).scale.set(1.2, .7, 1.2); }
  }
  // low stone ring wall, open to the south
  const RW = 6.6;
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * TAU; if (Math.abs(((a - HP + Math.PI) % TAU) - Math.PI) < .42) continue;
    const x = Math.cos(a) * RW, z = Math.sin(a) * RW, ry = -a - HP, len = TAU * RW / 22 + .05;
    rbox(r, len, .6, .7, i % 2 ? PAL.stone3 : PAL.stone, x, .3, z, 0, ry, 0);
    rbox(r, len + .05, .12, .8, PAL.marble2, x, .66, z, 0, ry, 0, { noShadow: true });
    rect(p, x, z, len / 2, .35, -ry);
  }
  for (let i = 0; i < 6; i++) { const a = R() * TAU, d = 3 + R() * 2.8; flowers(r, Math.cos(a) * d, Math.sin(a) * d, 4, R, ['#f2e6c4', '#e8a33a', '#f07ab0', '#ffffff']); }
  p.light = anchor(r, 0, 6.5, 0); p.lightColor = '#ffd36a';
  p.front = anchor(r, 0, 0, 3.2, Math.PI);
  p.update = (dt, t) => { appleMat.color.set('#ffc22e').lerp(_c1.set('#fff0a0'), .5 + .5 * Math.sin(t * 2.2)); };
  circ(p, 0, 0, 1.3);
  return done(p);
}
const _c1 = new THREE.Color();

let netTex = null;
function netTexture() {
  if (netTex) return netTex;
  const N = 32, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = (x + y) % 8 === 0, b = (x - y + 64) % 8 === 0;
    g.fillStyle = a && b ? '#5f5442' : a || b ? '#8f8266' : (x * 5 + y * 3) % 7 === 0 ? '#cbbfa2' : '#d8cdb2';
    g.fillRect(x, y, 1, 1);
  }
  for (let y = 0; y < N; y += 8) for (let x = 0; x < N; x += 8) { g.fillStyle = '#4f4536'; g.fillRect(x - 1, y - 1, 2, 2); g.fillRect(x + 3, y + 3, 2, 2); }
  netTex = new THREE.CanvasTexture(cv); netTex.magFilter = netTex.minFilter = THREE.NearestFilter; netTex.generateMipmaps = false;
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping; netTex.repeat.set(4, 2);
  return netTex;
}
// The omphalos of Delphi: a carved egg stone in its knotted net, on a stepped platform with tripods.
export function makeOmphalos() {
  const p = newProp('omphalos'), r = p.root, R = rng(8);
  box(r, 5.4, .3, 5.4, PAL.stone3, 0, .15, 0);
  box(r, 4.2, .3, 4.2, PAL.marble2, 0, .45, 0);
  box(r, 2.6, .5, 2.6, PAL.marble, 0, .85, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(r, .3, .52, .3, PAL.gold, sx * 1.3, .86, sz * 1.3, { noShadow: true });
  const m = new THREE.MeshToonMaterial({ map: netTexture(), gradientMap: toonRamp() });
  const egg = new THREE.Mesh(gc('omph', () => new THREE.SphereGeometry(1, 16, 12, 0, TAU, 0, Math.PI * .62)), m);
  egg.position.set(0, 1.62, 0); egg.scale.set(.92, 1.42, .92); egg.castShadow = true; r.add(egg);
  tcyl(r, .98, 1.02, .14, PAL.gold, 0, 1.15, 0, 16);
  ball(r, .16, PAL.gold, 0, 3.05, 0, 0);
  const flames = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) flames.push(tripod(r, sx * 1.75, sz * 1.75, .9, PAL.bronze, FIRE, .8));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * 2.4, z = sz * 2.4; bush(r, x + sx * .6, 0, z + sz * .6, .6, R, ['#4f7a3a', '#5e8a46', '#3f6a30']); }
  for (const p2 of [[0, 2.4], [-1.1, 2.75]]) { const l = box(r, .5, .03, .25, '#5e8a46', p2[0], .62, p2[1], { noShadow: true }); l.rotation.y = R(); }
  p.flames = flames; p.update = flicker(flames);
  p.light = anchor(r, 0, 2, 0); p.lightColor = '#ffb860';
  rect(p, 0, 0, 2.7, 2.7);
  return done(p);
}

// ================================================================== VILLAGE & WORLD PROPS
const BLUES = ['#2f6fb3', '#2a62a8', '#3478c0'];
// door / window on a wall facing +z (face 'z', at depth z) or +x (face 'x', at x)
function door(r, a, wallPos, face, color, w = .9, h = 1.75) {
  const [x, z] = face === 'z' ? [a, wallPos + .04] : [wallPos + .04, a];
  box(r, face === 'z' ? w : .08, h, face === 'z' ? .08 : w, color, x, h / 2 + .02, z);
  box(r, face === 'z' ? w * .5 : .1, .3, face === 'z' ? .1 : w * .5, '#1d2a3a', x, h + .3, z, { noShadow: true });
  box(r, face === 'z' ? w + .2 : .12, .1, face === 'z' ? .12 : w + .2, color, x, h + .5, z, { noShadow: true });
}
function win(r, a, y, wallPos, face, color, open = true) {
  const along = (v) => (face === 'z' ? [a + v, y, wallPos + .05] : [wallPos + .05, y, a + v]);
  const sz = (w, h, d) => (face === 'z' ? [w, h, d] : [d, h, w]);
  box(r, ...sz(.5, .6, .06), '#1e2633', ...along(0), { noShadow: true });
  for (const v of [-1, 1]) { const s = box(r, ...sz(.26, .64, .06), color, ...along(v * (open ? .44 : .13)), { noShadow: true }); if (open) s.rotation.y = (face === 'z' ? v * .5 : -v * .5); }
  box(r, ...sz(.7, .07, .14), PAL.plaster2, ...along(0).map((c, i) => (i === 1 ? y - .34 : c)), { noShadow: true });
}
function pot(r, x, y, z, s = 1, flower = PAL.leaf) { tcyl(r, .17 * s, .12 * s, .3 * s, PAL.terra, x, y + .15 * s, z, 6); ball(r, .2 * s, flower, x, y + .38 * s, z, 0); }
function bougain(r, x, y, z, R, n = 5) { for (let i = 0; i < n; i++) ball(r, .22 + R() * .15, i % 3 === 2 ? PAL.leaf2 : i % 2 ? '#c8327a' : '#e04a8a', x + (R() - .5) * 1.2, y + (R() - .5) * .4, z + (R() - .5) * .3, 0).scale.y = .7; }
function cyBlock(r, w, h, d, x, z, y0 = 0, parapet = true) {
  box(r, w, h, d, PAL.plaster, x, y0 + h / 2, z);
  if (y0 === 0) box(r, w + .08, .26, d + .08, '#cfc9bc', x, .13, z);
  box(r, w - .1, .04, d - .1, '#e2ddd0', x, y0 + h + .01, z, { noShadow: true });
  if (parapet) for (const s of [-1, 1]) { box(r, w + .1, .3, .14, PAL.plaster, x, y0 + h + .15, z + s * (d / 2 - .02)); box(r, .14, .3, d + .1, PAL.plaster, x + s * (w / 2 - .02), y0 + h + .15, z); }
}

// Cycladic house, variant 0..3: 0 stair house, 1 two storeys with a blue dome, 2 long house with a pergola, 3 chapel with bell gable
export function makeCycladicHouse(variant = 0, seed = 1) {
  variant = ((variant | 0) % 4 + 4) % 4;
  const p = newProp('cycladic_house_' + variant), r = p.root, R = rng(seed * 13 + variant), B = BLUES[seed % 3];
  if (variant === 0) {
    cyBlock(r, 4.6, 3.2, 4.0, 0, 0);
    door(r, -.8, 2.0, 'z', B); win(r, 1.2, 1.8, 2.0, 'z', B); win(r, -.6, 1.8, 2.3, 'x', B);
    for (let i = 0; i < 7; i++) box(r, .85, .45 * (i + 1), .46, PAL.plaster, 2.72, .225 * (i + 1), 1.75 - i * .46);
    beam(r, [3.1, .75, 2.0], [3.1, 3.55, -1.45], .14, .3, PAL.plaster);
    cyBlock(r, .7, .9, .7, -1.6, -1.3, 3.2, false); box(r, .9, .1, .9, '#cfc9bc', -1.6, 4.15, -1.3);
    pot(r, 1.2, 3.2, -1.2); pot(r, .5, 3.2, -1.4, .8, '#c8327a'); pot(r, 1.5, 0, 2.35, .9); pot(r, -2.0, 0, 2.35, .9, '#e04848');
    box(r, .8, .06, .8, B, .8, 3.9, .4); box(r, .08, .7, .08, '#ffffff', .8, 3.5, .4);
    bougain(r, -.8, 2.45, 2.15, R, 6);
    rect(p, 0, 0, 2.35, 2.05); rect(p, 2.72, .2, .45, 1.65);
  } else if (variant === 1) {
    cyBlock(r, 5.0, 3.0, 4.6, 0, 0);
    cyBlock(r, 3.0, 2.4, 2.9, -.9, -.8, 3.0);
    tcyl(r, 1.05, 1.05, .35, PAL.plaster, -.9, 5.6, -.8, 12);
    dome(r, 1.1, B, -.9, 5.75, -.8);
    ball(r, .1, PAL.gold, -.9, 6.92, -.8, 0, { noShadow: true });
    door(r, .9, 2.3, 'z', B); win(r, -1.3, 1.7, 2.3, 'z', B); win(r, -.5, 1.7, 2.5, 'x', B);
    door(r, -.9, .65, 'z', B, .8, 1.6);
    for (let i = 0; i < 6; i++) box(r, .06, .55, .06, B, .9 + i * .3, 3.25, 2.25, { noShadow: true });
    box(r, 1.7, .06, .06, B, 1.65, 3.52, 2.25, { noShadow: true });
    pot(r, 2.0, 3.0, 1.3, .9, '#c8327a'); pot(r, 1.2, 3.0, 1.6, .8);
    bougain(r, 1.9, 1.9, 2.4, R, 5);
    rect(p, 0, 0, 2.55, 2.35);
  } else if (variant === 2) {
    cyBlock(r, 6.0, 2.8, 4.0, 0, -.5);
    door(r, 0, 1.5, 'z', B); win(r, -1.8, 1.6, 1.5, 'z', B); win(r, 1.8, 1.6, 1.5, 'z', B, false);
    cyBlock(r, .7, 1.2, .7, 2.1, -1.6, 2.8, false); box(r, .9, .1, .9, '#cfc9bc', 2.1, 4.05, -1.6);
    for (const x of [-2.7, -.9, .9, 2.7]) box(r, .3, 2.4, .3, PAL.plaster, x, 1.2, 3.3);
    box(r, 5.8, .14, .18, PAL.wood2, 0, 2.45, 3.3);
    for (let i = 0; i < 9; i++) box(r, .1, .1, 2.0, PAL.wood2, -2.8 + i * .7, 2.55, 2.4);
    for (let i = 0; i < 7; i++) ball(r, .45 + R() * .3, i % 2 ? PAL.leaf : PAL.leaf2, -2.6 + R() * 5.2, 2.7, 1.7 + R() * 1.6, 0).scale.y = .45;
    for (let i = 0; i < 4; i++) ball(r, .1, '#6a3a7a', -2 + R() * 4, 2.25, 1.8 + R() * 1.4, 0, { noShadow: true });
    box(r, 2.0, .45, .5, PAL.plaster, -1.6, .23, 1.85); box(r, 1.0, .06, .9, B, 1.3, .8, 2.4); box(r, .12, .75, .12, PAL.wood2, 1.3, .4, 2.4);
    pot(r, 2.5, 0, 1.9, 1, '#e04848'); pot(r, -2.7, 0, 1.9);
    rect(p, 0, -.5, 3.05, 2.05); for (const x of [-2.7, -.9, .9, 2.7]) circ(p, x, 3.3, .22);
  } else {
    cyBlock(r, 3.6, 3.4, 5.0, 0, 0, 0, false);
    box(r, 3.7, .2, 5.1, PAL.plaster, 0, 3.45, 0);
    tcyl(r, 1.25, 1.3, .6, PAL.plaster, 0, 3.85, -1.0, 12);
    dome(r, 1.32, B, 0, 4.12, -1.0);
    ball(r, .12, PAL.gold, 0, 5.5, -1.0, 0, { noShadow: true }); cone(r, .06, .3, PAL.gold, 0, 5.7, -1.0, 4, { noShadow: true });
    for (const sx of [-1, 1]) box(r, .4, 1.3, .32, PAL.plaster, sx * .75, 4.2, 2.35);
    box(r, 2.0, .35, .32, PAL.plaster, 0, 5.0, 2.35);
    prism(r, 2.1, .5, .34, PAL.plaster, 0, 5.17, 2.35);
    tcyl(r, .14, .26, .4, PAL.bronze, 0, 4.25, 2.35, 8); ball(r, .06, PAL.bronze2, 0, 4.0, 2.35, 0, { noShadow: true });
    door(r, 0, 2.5, 'z', B, 1.0, 1.9);
    mk(r, torusGeo(.28, .07, 4, 12), B, 0, 2.85, 2.55); cyl(r, .22, .05, '#1e2633', 0, 2.85, 2.53, 10).rotation.x = HP;
    win(r, -.5, 1.8, 1.8, 'x', B, false); win(r, 1.4, 1.8, 1.8, 'x', B, false);
    pot(r, -1.3, 0, 2.85, .9); pot(r, 1.3, 0, 2.85, .9, '#f2e6c4');
    rect(p, 0, 0, 1.85, 2.55);
  }
  texturize(p, { [PAL.plaster]: 'wash', '#cfc9bc': 'wash', '#e2ddd0': 'wash' }, { min: .6 });
  return done(p);
}

// Stone farmhouse with a terracotta tile roof, woodshed and yard clutter. Door faces +z.
export function makeFarmhouse(seed = 1) {
  const p = newProp('farmhouse'), r = p.root, R = rng(seed + 40);
  const W = 7, D = 4.8, H = 3.0, ST = '#a8997c', ST2 = '#8f8268', Q = '#c4b698', SH = ['#4f7a6a', '#6a8a4a', '#3f6a8a'][seed % 3];
  box(r, W, H, D, ST, 0, H / 2, 0);
  box(r, W + .1, .4, D + .1, ST2, 0, .2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 5; k++) { const a = k % 2; box(r, a ? .8 : .5, .48, a ? .5 : .8, Q, sx * (W / 2 - (a ? .36 : .22)), .5 + k * .52, sz * (D / 2 - (a ? .22 : .36))); }
  for (let i = 0; i < 18; i++) { const f = i % 2, w = .35 + R() * .3, y = .7 + R() * 2; if (f) box(r, w, .22, .08, i % 3 ? ST2 : Q, -W / 2 + .8 + R() * (W - 1.6), y, D / 2 + .02, { noShadow: true }); else box(r, .08, .22, w, i % 3 ? ST2 : Q, W / 2 + .02, y, -D / 2 + .8 + R() * (D - 1.6), { noShadow: true }); }
  // tile roof as two slabs with channel rows, stone gables
  const RH = 1.9, half = (D + .7) / 2, sl = Math.atan2(RH, half), sLen = Math.hypot(half, RH);
  for (const sz of [-1, 1]) {
    rbox(r, W + .8, .16, sLen, PAL.terra, 0, H + RH / 2 + .05, sz * half / 2, sz * sl, 0, 0);
    for (let x = -W / 2; x <= W / 2 + .01; x += .5) beam(r, [x, H + RH + .12, 0], [x, H + .12, sz * half], .13, .08, PAL.terra2, { noShadow: true });
  }
  box(r, W + .9, .22, .3, PAL.terra2, 0, H + RH + .1, 0);
  for (const sx of [-1, 1]) { const g = prism(r, D + .02, RH - .05, .4, ST, sx * (W / 2 - .2), H, 0); g.rotation.y = HP; }
  box(r, .7, 1.9, .7, ST2, W / 2 - 1.3, H + 1.6, -.9); box(r, .9, .14, .9, Q, W / 2 - 1.3, H + 2.6, -.9);
  // door, windows with shutters
  box(r, 1.0, 1.95, .1, '#6a4428', -1.2, 1.0, D / 2 + .04); box(r, 1.4, .26, .22, Q, -1.2, 2.1, D / 2 + .05);
  box(r, .1, .1, .04, PAL.iron, -.85, 1.0, D / 2 + .1, { noShadow: true });
  win(r, 1.3, 1.8, D / 2, 'z', SH); win(r, 2.8, 1.8, D / 2, 'z', SH); win(r, 0, 1.8, W / 2, 'x', SH);
  // woodshed lean-to on the east side
  const sx0 = W / 2 + 1.1;
  for (const z of [-1.6, 1.0]) box(r, .16, 2.0, .16, PAL.wood2, sx0 + .9, 1.0, z);
  rbox(r, 2.3, .12, 3.3, PAL.wood, sx0, 2.25, -.3, 0, 0, -.3);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 6 - k; i++) { const l = cyl(r, .14, 2.4, i % 2 ? '#8a6a46' : '#7a5a3a', sx0 - .3, .15 + k * .26, -1.3 + i * .29 + k * .14, 6); l.rotation.x = HP; }
  // yard
  amphora(r, -3.0, 0, D / 2 + .7, 1.3, PAL.terra, .4);
  box(r, 1.6, .45, .4, PAL.wood3, .6, .23, D / 2 + .55);
  hayBale(r, -4.3, 0, 1.2, 1.1, .4); hayBale(r, -4.3, .5, 1.25, 1.0, .5);
  rect(p, 0, 0, W / 2 + .05, D / 2 + .05); rect(p, sx0, -.3, 1.0, 1.5); circ(p, -3.0, D / 2 + .7, .45); rect(p, -4.3, 1.2, .65, .45, -.4);
  texturize(p, { [ST]: 'fld', [ST2]: 'rub', [Q]: 'ash', [PAL.terra]: 'tile', [PAL.wood]: 'plank', [PAL.wood2]: 'grain', [PAL.wood3]: 'grain', '#6a4428': 'plank', '#8a6a46': 'grain', '#7a5a3a': 'grain' });
  return done(p);
}

// Small wooden hut with a thatched pyramid roof. Door faces +z.
export function makeHut(seed = 1) {
  const p = newProp('hut'), r = p.root, R = rng(seed + 70);
  const W = 3.6, D = 3.2, H = 2.1;
  box(r, W, H, D, '#7a5634', 0, H / 2, 0);
  for (let k = 0; k < 6; k++) {
    const y = .18 + k * .36, c = k % 2 ? '#6a4628' : '#8a643c';
    for (const sz of [-1, 1]) box(r, W + .2, .16, .12, c, 0, y, sz * (D / 2 + .03), { noShadow: true });
    for (const sx of [-1, 1]) box(r, .12, .16, D + .2, c, sx * (W / 2 + .03), y, 0, { noShadow: true });
  }
  const RH = 2.6, RR = 2.85;
  pyramid(r, RR * .707, RH, PAL.straw, 0, H, 0); hipRidges(r, RR * .707, RH, H, PAL.straw2, .16);
  for (let k = 1; k <= 3; k++) { const f = k / 4, e = RR * .707 * (1 - f) + .02; for (const [a, b] of [[[-e, e], [e, e]], [[e, e], [e, -e]], [[e, -e], [-e, -e]], [[-e, -e], [-e, e]]]) beam(r, [a[0], H + RH * f + .03, a[1]], [b[0], H + RH * f + .03, b[1]], .06, .06, '#b8954c', { noShadow: true }); }
  cone(r, .4, .55, PAL.straw2, 0, H + RH + .1, 0, 5);
  box(r, .95, 1.65, .06, '#24180f', -.6, .85, D / 2 + .1);
  box(r, .5, 1.4, .05, '#9a6a3a', -.82, .95, D / 2 + .14).rotation.z = .08;
  box(r, .5, .45, .06, '#24180f', 1.0, 1.3, D / 2 + .1, { noShadow: true });
  for (const v of [-1, 1]) rbox(r, .62, .05, .04, '#6a4628', 1.0, 1.3, D / 2 + .15, 0, 0, v * .62, { noShadow: true });
  // drying rack with fish, firewood, a pot
  for (const x of [2.4, 3.8]) rod(r, [x, 0, 1.4], [x, 1.7, 1.4], .05, PAL.wood2, 4);
  rod(r, [2.3, 1.62, 1.4], [3.9, 1.62, 1.4], .04, PAL.wood2, 4);
  for (let i = 0; i < 4; i++) { box(r, .07, .4, .14, '#9ab0bc', 2.65 + i * .32, 1.32, 1.4, { noShadow: true }); box(r, .05, .1, .18, '#7a909c', 2.65 + i * .32, 1.07, 1.4, { noShadow: true }); }
  for (let i = 0; i < 4; i++) { const l = cyl(r, .1, 1.2, '#7a5a3a', -2.15, .1 + (i > 2 ? .18 : 0), -.6 + (i % 3) * .22, 5); l.rotation.x = HP; }
  tcyl(r, .25, .2, .35, '#4a4a52', 1.4, .18, 2.1, 7);
  rect(p, 0, 0, W / 2 + .12, D / 2 + .12); rect(p, 3.1, 1.4, .8, .15);
  texturize(p, { '#7a5634': 'plank', '#6a4628': 'grain', '#8a643c': 'grain', [PAL.straw]: 'thatch', [PAL.straw2]: 'thatch', '#9a6a3a': 'plank', '#7a5a3a': 'grain', [PAL.wood2]: 'grain' });
  return done(p);
}

// Cycladic windmill: round white tower, thatched cone, eight triangular sails (dynamic `sails`, turns in update).
export function makeWindmill() {
  const p = newProp('windmill'), r = p.root;
  tcyl(r, 2.5, 2.65, .5, PAL.stone, 0, .25, 0, 14);
  tcyl(r, 2.05, 2.3, 6.2, PAL.plaster, 0, 3.6, 0, 14);
  tcyl(r, 2.14, 2.14, .22, '#cfc9bc', 0, 6.7, 0, 14);
  cone(r, 2.5, 2.5, PAL.straw, 0, 8.05, 0, 14);
  cone(r, 1.2, 1.1, PAL.straw2, 0, 9.0, 0, 10);
  door(r, 0, 2.18, 'z', PAL.blue, 1.0, 1.9);
  for (const [a, y] of [[.5, 3.9], [-.4, 5.2], [1.4, 4.6]]) { const g = pivot(r, Math.sin(a) * 2.15, y, Math.cos(a) * 2.15); g.rotation.y = a; box(g, .45, .55, .1, '#1e2633', 0, 0, 0, { noShadow: true }); box(g, .6, .1, .12, PAL.blue, 0, -.32, .02, { noShadow: true }); }
  rod(r, [0, 7.55, 1.2], [0, 7.6, 3.0], .13, PAL.woodD, 6);
  beam(r, [0, 7.3, -1.9], [0, .3, -5.6], .14, .14, PAL.wood2);
  const sails = dyn(pivot(r, 0, 7.6, 3.05)); p.sails = sails;
  ball(sails, .3, PAL.woodD, 0, 0, 0, 0);
  const tris = [], N = 8, L = 4.3;
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU;
    rod(sails, [0, 0, 0], [Math.cos(a) * L, Math.sin(a) * L, 0], .05, PAL.wood2, 4);
    const P1 = [Math.cos(a) * .9, Math.sin(a) * .9, .03], P2 = [Math.cos(a) * L, Math.sin(a) * L, .03], P3 = [Math.cos(a + .33) * 2.9, Math.sin(a + .33) * 2.9, .03];
    tris.push(...P1, ...P3, ...P2, ...P1, ...P2, ...P3);
    const b = (i + 1) / N * TAU;
    rod(sails, P2, [Math.cos(b) * L, Math.sin(b) * L, 0], .012, PAL.rope, 3, { noShadow: true });
  }
  const sg = triGeo(tris); const sm = new THREE.Mesh(sg, mat('#f2ead6')); sm.castShadow = true; sails.add(sm);
  p.update = (dt) => { sails.rotation.z -= dt * 1.1; };
  circ(p, 0, 0, 2.55); rect(p, 0, -4.0, .15, 1.6);
  texturize(p, { [PAL.stone]: 'rub', [PAL.plaster]: 'plas', '#cfc9bc': 'plas', [PAL.straw]: 'thatch', [PAL.straw2]: 'thatch', [PAL.wood2]: 'grain', [PAL.woodD]: 'grain' });
  return done(p);
}

export function makeWell() {
  const p = newProp('well'), r = p.root;
  tcyl(r, 1.02, 1.1, .9, PAL.stone, 0, .45, 0, 12);
  tcyl(r, 1.12, 1.12, .14, PAL.stone3, 0, .95, 0, 12);
  cyl(r, .82, .03, '#173040', 0, 1.03, 0, 12, { noShadow: true });
  for (const sx of [-1, 1]) box(r, .18, 1.9, .18, PAL.wood2, sx * 1.0, 1.85, 0);
  const ax = cyl(r, .1, 2.2, PAL.wood, 0, 2.25, 0, 6); ax.rotation.z = HP;
  box(r, .08, .5, .08, PAL.wood2, 1.2, 2.05, 0); box(r, .3, .08, .08, PAL.wood2, 1.3, 1.83, 0);
  box(r, .03, .8, .03, PAL.rope, 0, 1.85, 0, { noShadow: true });
  tcyl(r, .17, .13, .28, PAL.wood3, 0, 1.38, 0, 7);
  const roof = prism(r, 1.7, .8, 2.7, PAL.terra, 0, 2.78, 0); roof.rotation.y = HP;
  box(r, 2.75, .12, .14, PAL.terra2, 0, 3.6, 0);
  tcyl(r, .2, .15, .3, PAL.wood3, .8, 1.17, .45, 7);
  rect(p, 0, 0, 1.15, 1.15);
  texturize(p, { [PAL.stone]: 'rub', [PAL.stone3]: 'ash', [PAL.wood2]: 'grain', [PAL.wood]: 'grain', [PAL.terra]: 'tile', [PAL.terra2]: 'tile' });
  return done(p);
}

// Market stall: striped awning; seed picks colours and goods (0 pottery, 1 fruit, 2 fish, 3 cloth)
export function makeMarketStall(seed = 0) {
  const p = newProp('market_stall'), r = p.root, R = rng(seed + 5), kind = ((seed | 0) % 4 + 4) % 4;
  const AW = [['#b8382c', '#efe4cc'], ['#2f6fb3', '#f3efe6'], ['#4f8a3c', '#efe4cc'], ['#d9a536', '#7a3a28']][kind];
  const W = 3.2, D = 1.9;
  for (const sx of [-1, 1]) { box(r, .12, 2.35, .12, PAL.wood2, sx * W / 2, 1.175, D / 2); box(r, .12, 2.8, .12, PAL.wood2, sx * W / 2, 1.4, -D / 2); }
  box(r, W - .1, .85, .9, PAL.wood3, 0, .425, 1.3);
  box(r, W + .1, .08, 1.0, PAL.wood, 0, .89, 1.3);
  box(r, W - .05, .45, .04, AW[0], 0, .6, 1.77, { noShadow: true });
  box(r, W, .1, .6, PAL.wood, 0, 1.25, -.7); for (const sx of [-1, 1]) box(r, .08, 1.25, .5, PAL.wood2, sx * (W / 2 - .2), .63, -.7);
  const n = 8, sw = (W + .3) / n;
  for (let i = 0; i < n; i++) { const x = -W / 2 - .15 + (i + .5) * sw; beam(r, [x, 2.85, -D / 2 - .15], [x, 2.38, D / 2 + .2], sw + .01, .06, AW[i % 2]); box(r, sw * .9, .24, .03, AW[i % 2], x, 2.23, D / 2 + .22, { noShadow: true }); }
  const top = .93;
  if (kind === 0) {
    amphora(r, -1.0, top, 1.3, .55, PAL.terra, .3); amphora(r, -.45, top, 1.4, .48, '#c8743a', 1); amphora(r, 1.1, top, 1.25, .6, '#8a4a2a', 2);
    for (let i = 0; i < 3; i++) tcyl(r, .22, .12, .14, i % 2 ? '#d88a4a' : '#e0e0d0', .1 + i * .35, top + .07, 1.4, 8);
    for (let i = 0; i < 3; i++) amphora(r, -1.0 + i * .9, 1.3, -.7, .4, i % 2 ? PAL.terra : '#2a2a2a', i);
  } else if (kind === 1) {
    const F = ['#f08a2a', '#c8382c', '#6a3a7a', '#9ac04a'];
    for (let i = 0; i < 4; i++) { const x = -1.15 + i * .76; tcyl(r, .3, .22, .22, '#a8804a', x, top + .11, 1.3, 8); for (let k = 0; k < 5; k++) ball(r, .1, F[i], x + (R() - .5) * .3, top + .26 + (k > 3 ? .1 : 0), 1.3 + (R() - .5) * .3, 0, { noShadow: true }); }
    for (let i = 0; i < 2; i++) ball(r, .25, '#5a8a3a', -.8 + i * 1.6, 1.55, -.7, 1).scale.set(1.2, .9, 1);
  } else if (kind === 2) {
    box(r, 2.6, .06, .8, '#cfe0e8', 0, top + .03, 1.3);
    for (let i = 0; i < 7; i++) { const f = rbox(r, .5, .08, .14, i % 2 ? '#9ab0c0' : '#b8c4cc', -1.1 + i * .36, top + .1, 1.3 + (R() - .5) * .3, 0, (R() - .5) * .5, 0, { noShadow: true }); box(r, .1, .1, .16, '#7a909c', f.position.x - .27, top + .1, f.position.z, { noShadow: true }); }
    barrel(r, 1.9, 0, .2, .75); barrel(r, -1.95, 0, -.2, .7);
    ball(r, .2, '#b85a6a', .9, 1.45, -.7, 0).scale.set(1.2, .8, 1);
  } else {
    const C = ['#b8382c', '#2f6fb3', '#d9a536', '#6a3a7a', '#3f8a5a', '#efe4cc'];
    for (let i = 0; i < 6; i++) { const c = cyl(r, .13, 1.0, C[i], -.9 + (i % 3) * .6 + (i > 2 ? .3 : 0), top + .13 + (i > 2 ? .24 : 0), 1.3, 7); c.rotation.x = HP; }
    for (let i = 0; i < 3; i++) box(r, .55, 1.1, .03, C[i + 2], -1.0 + i * .7, 1.75, D / 2 + .05, { noShadow: true });
    for (let i = 0; i < 4; i++) box(r, .5, .2, .45, C[(i + 1) % 6], -1.1 + i * .72, 1.4, -.7);
  }
  crate(r, W / 2 + .5, 0, -.5, .55, .3); crate(r, -W / 2 - .45, 0, .2, .5, -.2);
  rect(p, 0, .4, W / 2 + .12, D / 2 + .5); circ(p, W / 2 + .5, -.5, .4); circ(p, -W / 2 - .45, .2, .38);
  texturize(p, { [PAL.wood2]: 'grain', [PAL.wood3]: 'plank', [PAL.wood]: 'plank' });
  return done(p);
}

// Rustic fence along x, centred on the origin.
export function makeFence(len = 4, seed = 1) {
  const p = newProp('fence'), r = p.root, R = rng(seed + 9);
  const n = Math.max(1, Math.round(len / 2)), step = len / n, tops = [];
  for (let i = 0; i <= n; i++) { const x = -len / 2 + i * step, h = 1.1 + (R() - .5) * .15; const po = box(r, .14, h, .14, PAL.wood2, x, h / 2, 0); po.rotation.z = (R() - .5) * .08; tops.push([x, h]); }
  for (const y of [.45, .85]) for (let i = 0; i < n; i++) beam(r, [tops[i][0], y + (R() - .5) * .06, 0], [tops[i + 1][0], y + (R() - .5) * .06, 0], .08, .1, R() < .5 ? PAL.wood : PAL.wood3);
  if (WORLDLOOK.on) for (const [x, h] of tops) { // worldlook6: each post sharpened to a lit point, a dark peg through it at each rail
    cone(r, .1, .22, '#8a6a46', x, h + .1, 0, 4);
    for (const [dx, dz, s2] of [[-.12, .08, 1], [.1, -.1, .8]]) cone(r, .14 * s2, .34 * s2, '#5a8a3a', x + dx, .15 * s2, dz, 4); // a tuft of grass at its foot
    for (const y of [.45, .85]) box(r, .05, .05, .2, '#2e1e12', x, y, 0);
  }
  rect(p, 0, 0, len / 2 + .08, .12);
  return done(p);
}

// Two-wheeled cart; seed picks the load (hay, amphorae, sacks). Shafts point +z.
export function makeCart(seed = 0) {
  const p = newProp('cart'), r = p.root, R = rng(seed + 3), kind = ((seed | 0) % 3 + 3) % 3;
  box(r, 1.6, .12, 2.5, PAL.wood3, 0, .9, -.2);
  for (const sx of [-1, 1]) box(r, .08, .4, 2.5, PAL.wood, sx * .78, 1.15, -.2);
  box(r, 1.6, .4, .08, PAL.wood, 0, 1.15, -1.45);
  for (const sx of [-1, 1]) {
    const w = cyl(r, .62, .12, PAL.wood, sx * 1.0, .62, -.2, 12); w.rotation.z = HP;
    const rim = mk(r, torusGeo(.6, .05, 3, 14), PAL.iron, sx * 1.0, .62, -.2); rim.rotation.y = HP;
    for (const a of [0, HP]) rbox(r, .04, 1.1, .08, PAL.wood2, sx * 1.07, .62, -.2, a, 0, 0, { noShadow: true });
    cyl(r, .1, .3, PAL.iron, sx * 1.05, .62, -.2, 6).rotation.z = HP;
    beam(r, [sx * .5, .85, .9], [sx * .45, .12, 2.7], .1, .1, PAL.wood2);
  }
  if (WORLDLOOK.on) { // worldlook6 (Roy 19.11): the bed's floor boards, a lit cap on the side boards, stakes at the corners, an iron
    // strap round the tailboard
    for (let i = 1; i < 6; i++) box(r, .02, .01, 2.4, '#3a2616', -.8 + i * 1.6 / 6, .965, -.2, { noShadow: true });
    for (const sx of [-1, 1]) { box(r, .14, .05, 2.54, '#c8a070', sx * .78, 1.37, -.2, { noShadow: true }); for (const z of [-1.4, 1.0]) box(r, .1, .7, .1, PAL.wood2, sx * .82, 1.25, z);
      box(r, .02, .16, 2.4, '#2a5a8a', sx * .83, 1.16, -.2, { noShadow: true }); for (let i = 0; i < 6; i++) box(r, .03, .07, .07, '#e8b83a', sx * .84, 1.16, -1.25 + i * .42, { noShadow: true }); } // a painted blue band with ochre dots down each side
    box(r, 1.64, .06, .1, PAL.iron, 0, 1.2, -1.47, { noShadow: true }); box(r, 1.4, .16, .02, '#2a5a8a', 0, 1.06, -1.5, { noShadow: true });
  }
  if (kind === 0) { ball(r, .95, PAL.straw, 0, 1.25, -.2, 1).scale.set(.85, .55, 1.35); for (let i = 0; i < 4; i++) box(r, .5, .04, .04, PAL.straw2, (R() - .5) * 1, 1.6, -.9 + i * .5, { noShadow: true }); }
  else if (kind === 1) { for (let i = 0; i < 5; i++) amphora(r, -.45 + (i % 2) * .9, .96, -1.1 + Math.floor(i / 2) * .75, .6, i % 2 ? PAL.terra : '#c8743a', i); }
  else { for (let i = 0; i < 5; i++) ball(r, .35, i % 2 ? '#d8c8a0' : '#c8b88e', -.35 + (i % 2) * .7, 1.2 + (i > 3 ? .35 : 0), -1 + Math.floor(i / 2) * .7, 0).scale.set(1, .75, 1.2); }
  rect(p, 0, .3, 1.1, 1.75); rect(p, 0, 2.2, .55, .6);
  return done(p);
}

// Campfire with dynamic flames; `light` anchor + `flicker` (0.7..1) to drive a point light.
export function makeCampfire() {
  const p = newProp('campfire'), r = p.root, R = rng(21);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; rock(r, .17, i % 2 ? '#6a6872' : '#7c7a82', Math.cos(a) * .62, .08, Math.sin(a) * .62, R, .6); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3; rod(r, [Math.cos(a) * .5, .02, Math.sin(a) * .5], [Math.cos(a) * .08, .45, Math.sin(a) * .08], .07, '#4a3020', 5); }
  for (let i = 0; i < 6; i++) box(r, .1, .05, .1, i % 2 ? '#ff7a2a' : '#ffb03a', (R() - .5) * .5, .05, (R() - .5) * .5, { basic: true, noShadow: true });
  const f1 = flame(r, 0, .05, 0, 1.15, FIRE), f2 = flame(r, .12, .05, -.08, .7, FIRE);
  for (const sz of [-1, 1]) { const l = cyl(r, .18, 1.6, '#6a4a30', 0, .18, sz * 1.65, 6); l.rotation.z = HP; }
  for (const sx of [-1, 1]) { rod(r, [sx * .85, 0, 0], [sx * .8, 1.0, 0], .035, PAL.wood2, 4); }
  rod(r, [-.9, .95, 0], [.9, .95, 0], .025, PAL.wood2, 4);
  tcyl(r, .16, .12, .2, '#3a3a40', .35, .78, 0, 7);
  p.flames = [f1, f2]; p.light = anchor(r, 0, .9, 0); p.lightColor = '#ff9a4a'; p.flicker = 1;
  p.update = (dt, t) => { p.flicker = flick(f1, t); flick(f2, t + 1.3); };
  circ(p, 0, 0, .85); for (const sz of [-1, 1]) rect(p, 0, sz * 1.65, .8, .2);
  return done(p);
}

// A-frame canvas tent, entrance +z.
export function makeTent(seed = 0) {
  const p = newProp('tent'), r = p.root, R = rng(seed + 2);
  const C = [['#d8c9a4', '#b8a47a'], ['#c9b48a', '#a8382c'], ['#e2d6b8', '#2f6fb3']][((seed | 0) % 3 + 3) % 3];
  prism(r, 3.0, 2.2, 3.6, C[0], 0, 0, 0);
  for (const sx of [-1, 1]) rbox(r, .06, .32, 3.62, C[1], sx * (1.32 + .05), .26 + .03, 0, 0, 0, sx * .6, { noShadow: true });
  prism(r, 1.2, 1.45, .06, '#2e251a', 0, 0, 1.79);
  for (const sx of [-1, 1]) { const f = prism(r, .7, 1.4, .04, C[0], sx * .75, 0, 1.86); f.rotation.y = sx * .5; }
  for (const sz of [-1, 1]) { rod(r, [0, 0, sz * 1.85], [0, 2.55, sz * 1.85], .05, PAL.wood2, 4); beam(r, [0, 2.45, sz * 1.85], [0, .0, sz * 3.0], .02, .02, PAL.rope, { noShadow: true }); box(r, .06, .2, .06, PAL.wood2, 0, .1, sz * 3.0); }
  box(r, .5, .3, .03, PAL.teal, .27, 2.4, 1.85, { noShadow: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { beam(r, [sx * 1.3, .3, sz * 1.2], [sx * 2.1, 0, sz * 1.6], .02, .02, PAL.rope, { noShadow: true }); box(r, .05, .18, .05, PAL.wood2, sx * 2.1, .09, sz * 1.6); }
  const roll = cyl(r, .2, 1.2, '#8a3a2a', 1.6, .2, 2.4, 7); roll.rotation.z = HP;
  tcyl(r, .2, .16, .3, '#3a3a40', -1.4, .15, 2.5, 7); crate(r, -2.0, 0, .2, .55, .4);
  rect(p, 0, 0, 1.55, 1.85); circ(p, -2.0, .2, .4);
  return done(p);
}

// Cluster of ruined Doric columns, fallen drums and a lintel.
export function makeRuinedColumns(seed = 1) {
  const p = newProp('ruined_columns'), r = p.root, R = rng(seed + 50);
  const M = PAL.marble2, M2 = PAL.marble3;
  const hs = [3.8, 3.8, 2.0, 1.1, 2.7].sort(() => R() - .5);
  if (R() < .6) { hs[0] = 3.8; hs[1] = 3.8; }
  box(r, 10.5, .25, 2.0, M2, 0, .125, 0);
  for (let i = 0; i < 4; i++) box(r, 1.6 + R(), .1, 1.2, M, -4 + i * 2.6 + R(), .3, (R() - .5) * .4, { noShadow: true });
  hs.slice(0, 4).forEach((h, i) => {
    const x = -3.9 + i * 2.6;
    box(r, 1.1, .2, 1.1, M, x, .35, 0);
    if (h >= 3.8) gcol(p, DORIC, x, 0, .45, h + .48, .46, { ord: 'doric', c: M, k: M, paint: [M2, '#b0a690', M] }); // paint long weathered off
    else { gcol(p, DORIC, x, 0, .45, h, .46, { ord: 'doric', c: M, cap: false }); const c = cyl(r, .41, .3, M2, x + .05, .45 + h + .05, 0, 10); c.rotation.z = .25 * (R() - .5) + .15; }
    circ(p, x, 0, .55);
  });
  if (hs[0] >= 3.8 && hs[1] >= 3.8) box(r, 3.6, .7, .9, M, -2.6, .45 + 3.8 + .83, 0);
  for (let k = 0; k < 3; k++) { const x = -1 + R() * 4, z = 1.6 + R() * 1.4; const d = cyl(r, .43, .75, M, x, .43, z, 10); d.rotation.set(0, R() * 3, HP); rect(p, x, z, .5, .5); }
  rbox(r, 3.0, .6, .8, M, 1.5, .3, -1.9, 0, .25, .06); rect(p, 1.5, -1.9, 1.55, .45, -.25);
  for (let i = 0; i < 8; i++) { const s = .15 + R() * .25; rbox(r, s * 1.5, s, s, M2, (R() - .5) * 9, s / 2, (R() - .5) * 4, R(), R(), R(), { noShadow: true }); }
  bush(r, 3.5, 0, 1.5, .5, R); bush(r, -4.2, 0, -1.4, .45, R);
  texturize(p, { [M]: ['iso', 1, 'flute'], [M2]: 'ash' });
  return cdone(p);
}

// Ruined stone arch, partly collapsed on its right side.
export function makeBrokenArch(seed = 1) {
  const p = newProp('broken_arch'), r = p.root, R = rng(seed + 61);
  const S = '#bfb29a', S2 = '#a89b82';
  for (const sx of [-1, 1]) { box(r, 1.3, .4, 1.3, S2, sx * 2.55, .2, 0); box(r, 1.15, 3.0, 1.15, S, sx * 2.55, 1.9, 0); box(r, 1.35, .3, 1.3, S2, sx * 2.55, 3.55, 0); }
  const n = 11, ri = 2.0, ro = 2.95, rm = (ri + ro) / 2, cy = 3.7;
  for (let i = 0; i < n; i++) {
    if (i >= 6 && i <= 8) continue;
    const a = Math.PI - (i + .5) / n * Math.PI, w = Math.PI * rm / n * .96;
    const b = box(r, w, ro - ri, 1.05, i % 2 ? S : S2, Math.cos(a) * rm, cy + Math.sin(a) * rm, 0); b.rotation.z = a + HP;
  }
  for (let i = 0; i < 4; i++) { const b = box(r, .8, .9, 1.0, i % 2 ? S : S2, 2.0 + R() * 2.5, .4, 1.0 + R() * 1.8); b.rotation.set(R() * .5, R() * 3, R() * .8); }
  for (let k = 0; k < 3; k++) ball(r, .4 + R() * .2, k % 2 ? PAL.ivy : PAL.ivy2, -2.55 + (R() - .5) * .6, 3.4 + R() * 1.5, .5, 0).scale.set(1, .7, .6);
  box(r, .25, 2.2, .1, PAL.ivy2, -2.3, 2.4, .62, { noShadow: true });
  for (const sx of [-1, 1]) rect(p, sx * 2.55, 0, .68, .68);
  circ(p, 3.2, 1.9, 1.1);
  texturize(p, { [S]: 'ash', [S2]: 'ash' });
  return done(p);
}

// Ring of weathered standing stones around a low altar.
export function makeStandingStones(seed = 1) {
  const p = newProp('standing_stones'), r = p.root, R = rng(seed + 33);
  const C = ['#8a8f86', '#7a7f76', '#959a90'], N = 7, RAD = 4.2;
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU + R() * .2, x = Math.cos(a) * RAD, z = Math.sin(a) * RAD;
    if (i === 3) { const s = tcyl(r, .4, .55, 2.6, C[0], x, .35, z, 4); s.rotation.set(HP, a, 0, 'YXZ'); rect(p, x, z, .5, 1.3, a); continue; }
    const h = 2.2 + R() * 1.6, s = tcyl(r, .36 + R() * .1, .55, h, C[i % 3], x, h / 2, z, 4);
    s.rotation.set((R() - .5) * .12, Math.PI / 4 + a, (R() - .5) * .12);
    for (let k = 0; k < 3; k++) box(r, .16, .1, .04, '#b8b85a', x + Math.cos(a) * .0 + (R() - .5) * .3, .5 + R() * (h - 1), z + .42, { noShadow: true });
    circ(p, x, z, .55);
  }
  box(r, 2.0, .3, 1.2, C[1], 0, .7, 0); for (const sx of [-1, 1]) box(r, .5, .55, .9, C[0], sx * .65, .28, 0);
  glyph(r, 'O', .5, .07, mat('#4a4e48'), 0, .86, 0).rotation.x = -HP;
  rect(p, 0, 0, 1.0, .6);
  return done(p);
}

// Stone watchtower with a timber platform, ladder, signal brazier and a teal pennant.
export function makeWatchtower() {
  const p = newProp('watchtower'), r = p.root;
  box(r, 3.4, .5, 3.4, PAL.stone2, 0, .25, 0);
  box(r, 3.1, 4.2, 3.1, PAL.stone, 0, 2.4, 0);
  for (let k = 1; k < 5; k++) box(r, 3.14, .07, 3.14, PAL.stone2, 0, .5 + k * .85, 0, { noShadow: true });
  for (const [x, z] of [[.6, 1.56], [1.56, -.4]]) box(r, x === 1.56 ? .06 : .14, .7, x === 1.56 ? .14 : .06, '#1e1a18', x, 3.0, z, { noShadow: true });
  box(r, 4.2, .25, 4.2, PAL.wood, 0, 4.62, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(r, .2, 2.3, .2, PAL.wood2, sx * 1.9, 5.9, sz * 1.9);
  for (const sz of [-1, 1]) { box(r, 4.0, .1, .1, PAL.wood2, 0, 5.55, sz * 1.95); box(r, .1, .1, 4.0, PAL.wood2, sz * 1.95, 5.55, 0); }
  for (let i = 0; i < 6; i++) for (const sz of [-1, 1]) { box(r, .06, .8, .06, PAL.wood2, -1.6 + i * .64, 5.15, sz * 1.95, { noShadow: true }); box(r, .06, .8, .06, PAL.wood2, sz * 1.95, 5.15, -1.6 + i * .64, { noShadow: true }); }
  pyramid(r, 2.45, 1.7, PAL.terra, 0, 7.0, 0); hipRidges(r, 2.45, 1.7, 7.0, PAL.terra2, .16);
  for (const sz of [-1, 1]) { box(r, 4.95, .14, .14, PAL.terra2, 0, 7.02, sz * 2.45, { noShadow: true }); box(r, .14, .14, 4.95, PAL.terra2, sz * 2.45, 7.02, 0, { noShadow: true }); }
  for (const sx of [-1, 1]) box(r, .08, 4.6, .08, PAL.wood2, sx * .35, 2.3, 1.7);
  for (let k = 0; k < 11; k++) box(r, .7, .06, .06, PAL.wood2, 0, .35 + k * .4, 1.7, { noShadow: true });
  const brazier = tripod(r, 1.1, -1.1, 4.75 + .45, PAL.iron, FIRE, .8);
  const pen = dyn(pivot(r, 0, 8.6, 0), true); p.pennant = pen;
  cyl(r, .04, 1.2, PAL.wood2, 0, 8.6, 0, 4);
  box(pen, .9, .35, .03, PAL.teal, .45, .4, 0, { noShadow: true }); box(pen, .3, .2, .03, PAL.teal2, .95, .4, 0, { noShadow: true });
  p.flames = [brazier]; p.light = anchor(r, 1.1, 5.8, -1.1); p.lightColor = '#ff9a4a';
  p.top = anchor(r, 0, 4.75, 0);
  p.update = (dt, t) => { flick(brazier, t); pen.rotation.y = Math.sin(t * 1.7) * .35 - .3; };
  rect(p, 0, 0, 1.72, 1.72); rect(p, 0, 1.75, .4, .1);
  texturize(p, { [PAL.stone]: 'rub', [PAL.stone2]: 'rub', [PAL.wood]: 'plank', [PAL.wood2]: 'grain', [PAL.terra]: 'tile', [PAL.terra2]: 'tile' });
  return done(p);
}

// Roadside shrine: a small aedicule with a statue and offerings.
export function makeShrine(seed = 1) {
  const p = newProp('shrine'), r = p.root, R = rng(seed + 8);
  box(r, 1.7, .3, 1.5, PAL.stone, 0, .15, 0);
  box(r, 1.25, .95, 1.05, PAL.marble2, 0, .77, 0);
  box(r, 1.35, .1, 1.15, PAL.marble, 0, 1.28, 0);
  box(r, 1.15, 1.25, .12, PAL.marble, 0, 1.95, -.44);
  for (const sx of [-1, 1]) tcyl(r, .07, .08, 1.15, PAL.marble, sx * .45, 1.9, .38, 7);
  box(r, 1.3, .16, 1.05, PAL.marble, 0, 2.55, -.02);
  prism(r, 1.35, .45, 1.08, PAL.terra, 0, 2.63, -.02);
  statuette(r, 0, 1.33, -.15, .6, '#f2ecdc', 0, R() < .5 ? 0 : 1);
  for (let i = 0; i < 5; i++) ball(r, .07, i % 2 ? '#e04848' : '#f2e6c4', -.4 + i * .18, 1.4, .42, 0, { basic: true, noShadow: true });
  ball(r, .1, '#b8323a', .45, 1.4, .1, 0); ball(r, .09, '#c8423a', .35, 1.38, .25, 0);
  tcyl(r, .08, .06, .06, PAL.terra, -.4, 1.36, .15, 6);
  const f = flame(r, -.4, 1.4, .15, .2, FIRE);
  mk(r, torusGeo(.2, .04, 3, 10), '#5e8a46', .45, 1.7, .38).rotation.y = HP;
  bush(r, -1.1, 0, .4, .35, R); flowers(r, .9, .7, 3, R);
  p.flames = [f]; p.update = flicker(p.flames); p.offering = anchor(r, 0, 1.33, .5);
  rect(p, 0, 0, .85, .75);
  texturize(p, { [PAL.stone]: 'rub', [PAL.marble2]: 'iso', [PAL.marble]: ['iso', 1, 'flute'], [PAL.terra]: 'tile' });
  return done(p);
}

// Timber stable with three stalls, open to +z.
export function makeStable() {
  const p = newProp('stable'), r = p.root, R = rng(12);
  const W = 8, D = 4.6, HB = 2.4, HF = 3.3; // lean-to: low at the back, high over the open front
  box(r, W, HB, .2, PAL.wood, 0, HB / 2, -D / 2);
  for (let i = 0; i < 16; i++) box(r, .05, HB, .03, PAL.wood2, -W / 2 + .25 + i * .5, HB / 2, -D / 2 + .12, { noShadow: true });
  for (const sx of [-1, 1]) { box(r, .2, HB, D, PAL.wood, sx * W / 2, HB / 2, 0); triPrism(r, [[-D / 2, HB], [D / 2, HB], [D / 2, HF]], .2, PAL.wood, sx * W / 2, 0, 0).rotation.y = -HP; }
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) box(r, .22, HF, .22, PAL.woodD, x, HF / 2, D / 2 - .1);
  box(r, W + .2, .25, .25, PAL.woodD, 0, HF, D / 2 - .1);
  const sl = Math.atan2(HF - HB, D), len = Math.hypot(D + .8, (HF - HB) * (D + .8) / D);
  rbox(r, W + .7, .16, len, '#8a6a46', 0, (HB + HF) / 2 + .2, 0, -sl, 0, 0);
  for (let x = -W / 2; x <= W / 2 + .01; x += .6) rbox(r, .1, .06, len, '#6a4a30', x, (HB + HF) / 2 + .3, 0, -sl, 0, 0, { noShadow: true });
  for (const x of [-W / 6, W / 6]) { box(r, .12, 1.3, D - .7, PAL.wood3, x, .65, -.25); box(r, .14, .14, D - .6, PAL.wood2, x, 1.35, -.25); }
  for (const x of [-W / 3, 0, W / 3]) { box(r, 1.8, .2, 2.4, PAL.straw, x + (R() - .5) * .3, .1, -.6, { noShadow: true }); box(r, 1.0, .4, .45, PAL.wood2, x, .45, -D / 2 + .4); box(r, .9, .1, .35, '#3a6a8a', x, .62, -D / 2 + .4, { noShadow: true }); }
  hayBale(r, W / 2 + .9, 0, 1.2, 1.1, .1); hayBale(r, W / 2 + .9, 0, 2.0, 1.1, -.1); hayBale(r, W / 2 + .9, .5, 1.6, 1.0, .2);
  box(r, .6, .35, .5, '#6a3a24', -W / 6, 1.55, D / 2 - .4);
  mk(r, torusGeo(.18, .04, 3, 8), PAL.iron, 0, HF - .45, D / 2 + .05);
  rect(p, 0, -D / 2, W / 2 + .1, .15); for (const sx of [-1, 1]) rect(p, sx * W / 2, 0, .12, D / 2);
  for (const x of [-W / 6, W / 6]) rect(p, x, -.25, .08, (D - .7) / 2); rect(p, W / 2 + .9, 1.6, .6, .8);
  p.stalls = [-W / 3, 0, W / 3].map((x) => anchor(r, x, 0, -.4, Math.PI));
  texturize(p, { [PAL.wood]: 'plank', [PAL.woodD]: 'grain', '#8a6a46': 'plank', [PAL.wood3]: 'plank', [PAL.wood2]: 'grain', [PAL.straw]: 'thatch' });
  return done(p);
}

// Arched timber bridge along z, centred on the origin; deck height deckY(z), rails as colliders.
export function makeBridge(len = 10) {
  const p = newProp('bridge'), r = p.root, R = rng(len * 5);
  const HW = 1.5, y = (z) => .35 + .55 * (1 - Math.pow(2 * z / len, 2));
  const n = Math.max(6, Math.round(len / .42)), step = len / n;
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + (i + .5) * step;
    const pl = box(r, HW * 2 + (R() - .5) * .2, .12, step - .04, R() < .5 ? '#8a6038' : PAL.wood3, (R() - .5) * .08, y(z), z);
    pl.rotation.x = -Math.atan(-4.4 * z / (len * len));
  }
  const seg = 8;
  for (const sx of [-1, 1]) for (let k = 0; k < seg; k++) {
    const z0 = -len / 2 + k * len / seg, z1 = z0 + len / seg;
    beam(r, [sx * (HW - .15), y(z0) - .2, z0], [sx * (HW - .15), y(z1) - .2, z1], .16, .26, PAL.wood2);
    beam(r, [sx * HW, y(z0) + 1.0, z0], [sx * HW, y(z1) + 1.0, z1], .1, .1, PAL.wood);
    beam(r, [sx * HW, y(z0) + .55, z0], [sx * HW, y(z1) + .55, z1], .06, .06, PAL.wood, { noShadow: true });
  }
  const nPost = Math.max(2, Math.round(len / 1.7));
  for (let i = 0; i <= nPost; i++) { const z = -len / 2 + i * len / nPost; for (const sx of [-1, 1]) box(r, .14, 1.1, .14, PAL.wood2, sx * HW, y(z) + .5, z); }
  const piles = len >= 8 ? [-len / 2 + .4, -len / 4, len / 4, len / 2 - .4] : [-len / 2 + .4, len / 2 - .4];
  for (const z of piles) { for (const sx of [-1, 1]) tcyl(r, .15, .18, y(z) + 2.2, PAL.woodD, sx * 1.25, (y(z) - 2.2) / 2, z, 6); box(r, HW * 2 + .2, .18, .2, PAL.woodD, 0, y(z) - .3, z); }
  for (const sz of [-1, 1]) box(r, HW * 2 + .8, .5, 1.2, PAL.stone, 0, .05, sz * (len / 2 + .3));
  for (const sx of [-1, 1]) rect(p, sx * (HW + .02), 0, .1, len / 2);
  p.deck = { x: 0, z: 0, hw: HW - .1, hd: len / 2, y: y(0) }; p.deckY = (z) => (Math.abs(z) <= len / 2 ? y(z) + .06 : 0);
  return done(p);
}

// Notice board with pinned quest papers; `notice` anchor for a marker above it. Faces +z.
export function makeQuestBoard(seed = 1) {
  const p = newProp('quest_board'), r = p.root, R = rng(seed + 14);
  for (const sx of [-1, 1]) tcyl(r, .08, .1, 2.7, PAL.wood2, sx * 1.1, 1.35, 0, 6);
  box(r, 2.2, 1.4, .1, '#8a6038', 0, 1.65, 0);
  box(r, 2.36, .12, .16, PAL.wood2, 0, 2.4, 0); box(r, 2.36, .12, .16, PAL.wood2, 0, .9, 0);
  const roof = prism(r, .8, .45, 2.8, PAL.terra, 0, 2.62, 0); roof.rotation.y = HP;
  const PC = ['#efe4c8', '#e2d4b0', '#f4ead4'];
  for (let i = 0; i < 6; i++) {
    const x = -.75 + (i % 3) * .72 + (R() - .5) * .1, y0 = 2.0 - Math.floor(i / 3) * .62 + (R() - .5) * .08, w = .4 + R() * .15, h = .42 + R() * .12;
    rbox(r, w, h, .02, PC[i % 3], x, y0, .07, 0, 0, (R() - .5) * .25, { noShadow: true });
    ball(r, .035, i % 2 ? '#b8382c' : '#2f6fb3', x, y0 + h / 2 - .06, .09, 0, { noShadow: true, basic: true });
    for (let k = 0; k < 3; k++) box(r, w * .65, .02, .01, '#6a5a48', x, y0 + .08 - k * .09, .085, { noShadow: true });
  }
  ball(r, .06, '#b8382c', .5, 1.2, .09, 0, { noShadow: true });
  p.notice = anchor(r, 0, 3.4, 0);
  rect(p, 0, 0, 1.22, .22);
  return done(p);
}

// Wooden signpost; `angles` are the arrow headings (radians, rotation.y) top to bottom.
export function makeSignpost(angles = [.4, 2.4, -1.2]) {
  const p = newProp('signpost'), r = p.root, R = rng(17);
  for (let i = 0; i < 5; i++) rock(r, .2, i % 2 ? '#8e877c' : '#a29a8c', (R() - .5) * .5, .08, (R() - .5) * .5, R, .6);
  tcyl(r, .08, .1, 2.7, PAL.wood2, 0, 1.35, 0, 6);
  cone(r, .14, .2, PAL.wood2, 0, 2.8, 0, 4);
  angles.forEach((a, i) => {
    const g = pivot(r, 0, 2.35 - i * .38, 0); g.rotation.y = a;
    box(g, 1.0, .24, .05, i % 2 ? PAL.wood3 : '#a8804a', .55, 0, 0);
    rbox(g, .17, .17, .05, i % 2 ? PAL.wood3 : '#a8804a', 1.05, 0, 0, 0, 0, Math.PI / 4);
    box(g, .6, .03, .01, '#4a3420', .5, 0, .03, { noShadow: true });
  });
  circ(p, 0, 0, .3);
  return done(p);
}

// ------------------------------------------------------------------ index: name -> builder(arg)
// ================================================================== TOWN FURNITURE, RUINS, STATUES (for poi.js)
// Street lamp: 0 timber post with a hanging lantern, 1 marble pillar with a bronze fire bowl (cities).
export function makeLampPost(kind = 0) {
  const p = newProp('lamp_post'), r = p.root;
  if (kind === 1) {
    box(r, .6, .25, .6, PAL.marble2, 0, .125, 0);
    tcyl(r, .17, .21, 2.0, PAL.marble, 0, 1.25, 0, 8);
    tcyl(r, .3, .18, .2, PAL.marble, 0, 2.3, 0, 8);
    tcyl(r, .42, .22, .26, PAL.bronze, 0, 2.53, 0, 8);
    const f = flame(r, 0, 2.62, 0, .45, FIRE); p.flames = [f]; p.update = flicker(p.flames);
    p.light = anchor(r, 0, 3.0, 0); p.lightColor = '#ffb04a';
  } else {
    box(r, .34, .2, .34, PAL.stone, 0, .1, 0);
    box(r, .16, 2.6, .16, PAL.wood2, 0, 1.4, 0);
    box(r, .9, .12, .12, PAL.wood2, .38, 2.62, 0);
    beam(r, [0, 2.2, 0], [.36, 2.58, 0], .08, .08, PAL.wood2);
    box(r, .03, .2, .03, PAL.iron, .72, 2.48, 0, { noShadow: true });
    box(r, .3, .06, .3, PAL.iron, .72, 2.36, 0);
    box(r, .3, .05, .3, PAL.iron, .72, 1.96, 0);
    for (const [dx, dz] of [[-.12, -.12], [.12, -.12], [-.12, .12], [.12, .12]]) box(r, .03, .36, .03, PAL.iron, .72 + dx, 2.16, dz, { noShadow: true });
    box(r, .2, .3, .2, '#ffcf6a', .72, 2.16, 0, { basic: true, noShadow: true });
    p.light = anchor(r, .72, 2.16, 0); p.lightColor = '#ffb860';
  }
  circ(p, 0, 0, .25);
  return done(p);
}
// Stone bench (seat top at y .45) with sitting anchors facing +z.
export function makeBench(seed = 1) {
  const p = newProp('bench'), r = p.root, R = rng(seed + 31);
  const c = R() < .5 ? PAL.stone3 : PAL.marble2;
  for (const sx of [-1, 1]) box(r, .3, .37, .42, PAL.stone, sx * .62, .185, 0);
  rbox(r, 1.75, .1, .52, c, 0, .4, 0, 0, (R() - .5) * .04, 0);
  p.seats = [anchor(r, -.38, .45, -.02), anchor(r, .38, .45, -.02)];
  rect(p, 0, 0, .88, .26);
  return done(p);
}

// A marble column (base, fluted-looking shaft, Doric capital); h = shaft height.
// (the Doric order from the city kit's gcol, merged into p._gb: props using it end with cdone). Total height h + .58 with
// the capital, h + .18 broken off without it.
const DORIC = { id: 'doric', col: 'doric', cpaint: ['#c8bfae', '#a8322a', '#d9a63a'] };
function column(p, x, z, h, rad = .42, M = PAL.marble, M2 = PAL.marble2, y0 = 0, cap = true, paint = [M2, M2, M2]) {
  gcol(p, DORIC, x, z, y0, h + (cap ? .58 : .18), rad, { ord: 'doric', c: M, k: M2, cap, paint });
}
// Small acropolis for Athens: a Doric temple of Athena on a stepped crepis, a gate, a bronze Athena and olive trees.
// Faces +z; about 22 x 34 m.
export function makeAcropolis() {
  const p = newProp('acropolis'), r = p.root, R = rng(77);
  const M = PAL.marble, M2 = PAL.marble2, M3 = PAL.marble3;
  const TW = 11, TL = 21, H = 4.6, Y = 1.05, ZC = -4;
  for (let s = 0; s < 3; s++) box(r, TW + 2.2 - s * .7, .35, TL + 2.2 - s * .7, s % 2 ? M2 : M3, 0, .175 + s * .35, ZC);
  const nx = 6, nz = 11, cols = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
    const x = -TW / 2 + .6 + i * (TW - 1.2) / (nx - 1), z = ZC - TL / 2 + .6 + j * (TL - 1.2) / (nz - 1);
    column(p, x, z, H, .42, M, M2, Y, true, DORIC.cpaint); cols.push([x, z]);
  }
  // entablature: architrave with its regulae, a painted triglyph frieze with relief metopes, cornice; a low terracotta roof
  // with pediments (marble figures on a blue tympanum) and gilt acroteria
  const ty = Y + .18 + H + .4, RY = ty + 1.38, RH = 1.9, TC = '#a0583e';
  sbox(p, 'flat', TW, .6, TL, M2, 0, ty + .3, ZC, { skip: 'ny' });
  sbox(p, 'flat', TW + .02, .56, TL + .02, M, 0, ty + .88, ZC, { skip: 'ny' });
  for (const [nx, nz, L] of [[0, 1, TW], [0, -1, TW], [1, 0, TL], [-1, 0, TL]]) doricEnt(p, { x: nx * (TW / 2 + .01), z: ZC + nz * (TL / 2 + .01), nx, nz }, L, ty + .88, .56, M);
  sbox(p, 'flat', TW + .5, .22, TL + .5, M, 0, ty + 1.27, ZC);
  sgable(p, 'tile', TL + .5, TW + .5, RH, TC, 0, RY, ZC, { ry: HP, edge: M2, ridge: '#7a3a26' });
  for (const e of [-1, 1]) {
    const z = ZC + e * (TL / 2 + .12), F = { x: 0, z: z + e * .03, nx: 0, nz: e }, FG = '#efe8da';
    poly(p, 'flat', [[-TW / 2 + .1, RY + .02, z], [TW / 2 - .1, RY + .02, z], [0, RY + RH - .2, z]], '#3a5888', { n: [0, 0, e] });
    ff(p, 'flat', F, 0, RY + .72, 0, .36, 1.1, FG); vdisc(p, 0, RY + 1.4, z + e * .04, 0, e, .17, FG, 6); // Athena at the centre
    const b = RY + .12; // standing, then kneeling figures, a reclining one in each corner
    for (const s of [-1, 1]) {
      for (let k = 1; k < 4; k++) { const u = s * (.45 + k * 1.05), hh = ((RH - .3) * (1 - Math.abs(u) / (TW / 2 - .6)) - .2) * .82; fpoly(p, 'flat', F, [[u - .22, b], [u + .22, b], [u + .12 + s * .05, b + hh], [u - .1 + s * .05, b + hh]], .01, FG); vdisc(p, u + s * .05, b + hh + .1, z + e * .045, 0, e, .11, FG, 5); }
      fpoly(p, 'flat', F, [[s * 3.95, b], [s * 4.9, b], [s * 4.85, b + .14], [s * 4.1, b + .3]], .01, FG); vdisc(p, s * 3.98, b + .36, z + e * .045, 0, e, .1, FG, 5);
    }
    poly(p, 'flat', [[-TW / 2 - .25, RY - .02, z + e * .1], [TW / 2 + .25, RY - .02, z + e * .1], [TW / 2 + .25, RY + .12, z + e * .1], [-TW / 2 - .25, RY + .12, z + e * .1]], M, { n: [0, 0, e] });
    for (const [x, y, sc] of [[0, RY + RH + .05, 1], [-TW / 2 - .1, RY + .1, .6], [TW / 2 + .1, RY + .1, .6]]) { const P = [[x, y, z + e * .02]]; for (let k = 0; k <= 4; k++) { const a = Math.PI * (.15 + .7 * k / 4); P.push([x + Math.cos(a) * .55 * sc, y + Math.sin(a) * .7 * sc, z + e * .02]); } poly(p, 'flat', P, PAL.gold, { n: [0, 0, e] }); }
  }
  // cella walls visible between the columns, with a bronze door at the front
  box(r, TW - 3.4, H, .5, M2, 0, Y + H / 2, ZC - TL / 2 + 2.4);
  for (const sx of [-1, 1]) box(r, .5, H, TL - 4.4, M2, sx * (TW / 2 - 1.95), Y + H / 2, ZC);
  box(r, (TW - 3.4) / 2 - .9, H, .5, M2, -((TW - 3.4) / 4 + .45), Y + H / 2, ZC + TL / 2 - 2.4);
  box(r, (TW - 3.4) / 2 - .9, H, .5, M2, (TW - 3.4) / 4 + .45, Y + H / 2, ZC + TL / 2 - 2.4);
  box(r, 1.8, H, .2, PAL.bronze, 0, Y + H / 2, ZC + TL / 2 - 2.5);
  box(r, 1.8, H - 3, .5, M2, 0, Y + H - (H - 3) / 2, ZC + TL / 2 - 2.4);
  // front stairs
  for (let s = 0; s < 4; s++) box(r, 4, .27, .5, s % 2 ? M2 : M, 0, .135 + s * .26, ZC + TL / 2 + 1.1 + (3 - s) * .5 + .35);
  // bronze Athena Promachos in front of the temple
  box(r, 1.6, 1.0, 1.6, M3, -4.2, .5, 9.2); box(r, 1.8, .2, 1.8, M2, -4.2, 1.1, 9.2);
  statuette(r, -4.2, 1.2, 9.2, 2.2, '#9a6a34', .5, 1);
  rod(r, [-3.55, 1.3, 9.0], [-3.55, 5.8, 9.0], .06, '#7f4c22', 5); cone(r, .12, .4, PAL.gold, -3.55, 6.0, 9.0, 4);
  // propylon gate at the front edge
  const GZ = 14.5;
  box(r, 9.5, .3, 3.2, M3, 0, .15, GZ);
  for (const x of [-3.6, -1.5, 1.5, 3.6]) column(p, x, GZ, 3.2, .34, M, M2, .3, true, DORIC.cpaint);
  { // its entablature (painted triglyphs both ways), a tiled roof with small pediments; bronze statues on the flanking bases
    const t = .3 + 3.2 + .58, GD = 1.1;
    sbox(p, 'flat', 8.8, .45, GD, M2, 0, t + .225, GZ); sbox(p, 'flat', 8.82, .42, GD + .02, M, 0, t + .66, GZ);
    for (const e of [-1, 1]) doricEnt(p, { x: 0, z: GZ + e * (GD / 2 + .01), nx: 0, nz: e }, 8.8, t + .66, .42, M);
    sbox(p, 'flat', 9.2, .18, GD + .5, M, 0, t + .96, GZ);
    const RY = t + 1.05, RH = 1.35; sgable(p, 'tile', GD + .5, 9.3, RH, '#a0583e', 0, RY, GZ, { ry: HP, edge: M2, ridge: '#7a3a26' });
    for (const e of [-1, 1]) pediment(p, GZ + e * (GD / 2 + .27), e, 8.8, RY, RH, M);
  }
  for (const sx of [-1, 1]) { box(r, 2.6, 2.6, 2.6, M3, sx * 6.6, 1.3, GZ); box(r, 2.9, .22, 2.9, M2, sx * 6.6, 2.7, GZ); statuette(r, sx * 6.6, 2.8, GZ, 1.5, PAL.bronze, 0, sx > 0 ? 1 : 0); }
  // olive trees and a few fallen drums
  for (const [x, z] of [[7.5, 6], [-8, -14], [8.5, -16], [-8.8, 2]]) {
    // gnarled trunk with a knot, a loose silvery crown with a sunlit top
    const lx = x + (R() - .5) * .5, lz = z + (R() - .5) * .5, OL = ['#7d9168', '#6c8060', '#8fa178', '#71865e', '#9db088', '#879b72'];
    rod(r, [x, 0, z], [x + .25, .8, z + .1], .2, '#6a5a44', 6); rod(r, [x + .25, .8, z + .1], [lx, 1.6, lz], .14, '#6a5a44', 6); ball(r, .24, '#5e4f3c', x + .25, .8, z + .1, 0);
    for (let k = 0; k < 6; k++) { const a = k * 1.1 + R() * .5, d = k ? .55 + R() * .35 : 0; ball(r, k ? .5 + R() * .15 : .75, OL[k], lx + Math.cos(a) * d, 1.95 + R() * .35, lz + Math.sin(a) * d, 0).scale.y = .6; }
    ball(r, .3, '#c2cba6', lx + .15, 2.35, lz - .1, 0).scale.y = .6;
    circ(p, x, z, .35);
  }
  for (let k = 0; k < 3; k++) { const x = 4 + k * 1.3, z = 9 + R() * 2; const d = cyl(r, .42, .7, M, x, .42, z, 8); d.rotation.set(0, R() * 3, HP); circ(p, x, z, .45); }
  // colliders: crepis is walkable, columns block; the cella is solid
  for (const [x, z] of cols) circ(p, x, z, .5);
  rect(p, 0, ZC, TW / 2 - 1.7, TL / 2 - 2.2);
  for (const x of [-3.6, -1.5, 1.5, 3.6]) circ(p, x, GZ, .42);
  for (const sx of [-1, 1]) rect(p, sx * 6.6, GZ, 1.3, 1.3);
  rect(p, -4.2, 9.2, .85, .85);
  p.entrance = anchor(r, 0, 0, GZ + 3); p.door = anchor(r, 0, Y, ZC + TL / 2 - 1.2);
  p.light = anchor(r, 0, 2.5, ZC + TL / 2 + 1.5); p.lightColor = '#ffd08a';
  return cdone(p);
}

// Ruined temple: a crepis with a ring of columns, many broken, fallen drums and a cracked pediment on the ground.
// w x l footprint (default 9 x 15), faces +z. `dark` uses the grey stone of the cursed islands.
export function makeRuinedTemple(seed = 1, dark = false) {
  const p = newProp('ruined_temple'), r = p.root, R = rng(seed + 400);
  const M = dark ? '#b8b4ac' : PAL.marble2, M2 = dark ? '#9a968e' : PAL.marble3, M3 = dark ? '#7f7b74' : PAL.stone3;
  const TW = 9, TL = 15;
  box(r, TW + 1.6, .3, TL + 1.6, M3, 0, .15, 0); box(r, TW + .8, .3, TL + .8, M2, 0, .45, 0);
  const nx = 5, nz = 8;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
    const x = -TW / 2 + .5 + i * (TW - 1) / (nx - 1), z = -TL / 2 + .5 + j * (TL - 1) / (nz - 1);
    const roll = R();
    if (roll < .18) continue; // gone entirely
    const h = roll < .5 ? 3.9 : roll < .75 ? .6 + R() * 1.6 : 2.2 + R() * 1.2;
    column(p, x, z, h, .38, M, M2, .6, h > 3.8);
    circ(p, x, z, .45);
  }
  // a surviving stretch of architrave
  box(r, TW - .2, .55, .6, M2, 0, .6 + .18 + 3.9 + .55, -TL / 2 + .5);
  // cella wall stubs
  for (const sx of [-1, 1]) { const h = .8 + R() * 1.6; box(r, .45, h, TL - 5, M2, sx * (TW / 2 - 1.6), .6 + h / 2, -.5); rect(p, sx * (TW / 2 - 1.6), -.5, .25, (TL - 5) / 2); }
  // fallen drums, the broken pediment and rubble
  for (let k = 0; k < 5; k++) { const a = R() * TAU, d = TW / 2 + 1.2 + R() * 2.5, x = Math.cos(a) * d, z = Math.sin(a) * d * 1.4; const c = cyl(r, .4, .75, M, x, .4, z, 8); c.rotation.set(0, R() * 3, HP); circ(p, x, z, .45); }
  { const pd = pivot(r, TW / 2 + 2.4, .1, 2); pd.rotation.set(0, .6 + R(), -.12); triPrism(pd, [[-3, 0], [3, 0], [0, 1.25]], .6, M2, 0, 0, 0); rect(p, TW / 2 + 2.4, 2, 2.6, .9, -(.6)); }
  for (let i = 0; i < 12; i++) { const s = .15 + R() * .3; rbox(r, s * 1.6, s, s, M3, (R() - .5) * (TW + 4), s / 2 + (R() < .5 ? .6 : 0), (R() - .5) * (TL + 3), R(), R(), R(), { noShadow: true }); }
  if (!dark) for (let i = 0; i < 3; i++) bush(r, (R() - .5) * TW, .6, (R() - .5) * TL, .4 + R() * .3, R);
  else for (let i = 0; i < 4; i++) rock(r, .5 + R() * .4, '#5a5652', (R() - .5) * (TW + 6), .2, (R() - .5) * (TL + 6), R);
  p.center = anchor(r, 0, .6, 0);
  texturize(p, { [M]: ['iso', 1, 'flute'], [M2]: 'iso', [M3]: 'ash' });
  return cdone(p);
}

// Petrified victim of the Gorgon: a stone person frozen mid-gesture. pose 0..7; broken: lose an arm or the head.
const POSES = ['shield', 'shade', 'flee', 'kneel', 'spear', 'fallen', 'crouch', 'archer'];
export function makePetrified(seed = 1, pose = null, broken = null) {
  const p = newProp('petrified'), R = rng(seed + 900);
  const stone = ['#b9b4aa', '#a8a39a', '#c4bfb4', '#9d998f'][Math.floor(R() * 4)];
  const rig = makeStatue(stone, R() < .5);
  const P = pose == null ? POSES[Math.floor(R() * POSES.length)] : typeof pose === 'number' ? POSES[pose % POSES.length] : pose;
  const S = (o, x, y, z) => o.rotation.set(x, y, z);
  if (P === 'shield' || P === 'spear' || P === 'crouch') {
    const sh = new THREE.Group(); rig.elbowL.add(sh); sh.position.set(.08, -.18, .04);
    const c = cyl(sh, .34, .06, stone, 0, 0, 0, 10); c.rotation.z = HP;
  }
  if (P === 'shield') { S(rig.armL, -1.3, 0, .4); S(rig.elbowL, -.6, 0, 0); S(rig.armR, -2.6, 0, -.2); S(rig.legL, -.45, 0, 0); S(rig.legR, .35, 0, 0); S(rig.torso, .1, .35, 0); sword(rig.handR, stone, .7); }
  else if (P === 'shade') { S(rig.armR, -2.0, 0, -.55); S(rig.elbowR, -1.9, 0, 0); S(rig.armL, -.6, 0, .5); S(rig.torso, -.25, -.3, 0); S(rig.head, .3, -.2, 0); S(rig.legR, .35, 0, 0); S(rig.legL, -.2, 0, 0); }
  else if (P === 'flee') { S(rig.legL, -.8, 0, 0); S(rig.kneeL, .5, 0, 0); S(rig.legR, .65, 0, 0); S(rig.kneeR, .9, 0, 0); S(rig.armL, .9, 0, .2); S(rig.armR, -1.1, 0, -.2); S(rig.torso, .3, 0, 0); S(rig.head, -.5, .9, 0); rig.hip.position.y = .86; }
  else if (P === 'kneel') { rig.hip.position.y = .55; S(rig.legL, -1.5, 0, 0); S(rig.kneeL, 1.5, 0, 0); S(rig.legR, .3, 0, 0); S(rig.kneeR, 1.6, 0, 0); S(rig.armL, -2.2, 0, .3); S(rig.armR, -2.2, 0, -.3); S(rig.torso, -.15, 0, 0); S(rig.head, -.35, 0, 0); }
  else if (P === 'spear') { S(rig.armR, -1.6, 0, .1); S(rig.elbowR, -.2, 0, 0); S(rig.armL, -1.1, 0, .3); S(rig.legL, -.5, 0, 0); S(rig.legR, .45, 0, 0); S(rig.torso, .15, -.2, 0); const s = new THREE.Group(); rig.handR.add(s); s.rotation.x = HP; tcyl(s, .03, .03, 2.4, stone, 0, .3, 0, 5); cone(s, .07, .25, stone, 0, 1.6, 0, 4); }
  else if (P === 'fallen') { rig.root.rotation.x = -HP; rig.root.position.set(0, .22, .9); S(rig.armL, -2.6, 0, .3); S(rig.armR, -.3, 0, -.6); S(rig.legL, .2, 0, .1); S(rig.head, 0, .6, 0); }
  else if (P === 'crouch') { rig.hip.position.y = .66; S(rig.legL, -1.1, 0, -.15); S(rig.kneeL, 1.3, 0, 0); S(rig.legR, -.3, 0, .2); S(rig.kneeR, 1.5, 0, 0); S(rig.armL, -1.4, 0, .5); S(rig.elbowL, -.5, 0, 0); S(rig.torso, .45, 0, 0); S(rig.armR, -.9, 0, -.3); sword(rig.handR, stone, .6); }
  else if (P === 'archer') { S(rig.armL, -1.55, 0, -.05); S(rig.armR, -1.5, 0, .3); S(rig.elbowR, -1.9, 0, 0); S(rig.torso, 0, -.6, 0); S(rig.head, 0, .7, 0); S(rig.legL, -.3, 0, -.12); S(rig.legR, .25, 0, .12); const b = new THREE.Group(); rig.handL.add(b); b.rotation.x = HP; for (let k = -3; k <= 3; k++) box(b, .04, .04, .2, stone, 0, Math.cos(k * .3) * -.1, k * .17); }
  const brk = broken ?? (R() < .3 ? (R() < .5 ? 'arm' : 'head') : null);
  if (brk === 'arm') { rig.armR.removeFromParent(); ball(p.root, .12, stone, .5, .1, .4, 0); box(p.root, .14, .14, .5, stone, .7, .07, .2).rotation.y = R() * 3; }
  if (brk === 'head') { rig.head.removeFromParent(); ball(p.root, .2, stone, -.45, .18, .45, 1).scale.set(1, 1.05, .98); }
  rig.root.rotation.y += (R() - .5) * .3;
  p.root.add(rig.root);
  // moss and cracks at the feet
  for (let i = 0; i < 3; i++) box(p.root, .25 + R() * .3, .04, .2 + R() * .2, R() < .5 ? '#5a7a4a' : '#6a8a52', (R() - .5) * .7, .02, (R() - .5) * .6, { noShadow: true });
  // stone recolour: every surface shares one stone material family, weapons a shade darker
  const dark = new THREE.Color(stone).multiplyScalar(.82).getStyle();
  rig.root.traverse((o) => { if (o.isMesh && !o.userData.outline) o.material = mat((o.material.userData?.hex ?? (o.material.color && o.material.color.getHexString())) === new THREE.Color(stone).getHexString() ? stone : dark); });
  p.pose = P;
  circ(p, 0, 0, P === 'fallen' ? .7 : .38);
  return done(p);
}

// A wrecked ship heeled over on a beach or reef, with spilled cargo and broken oars.
export function makeWreck(seed = 1) {
  const p = newProp('wreck'), r = p.root, R = rng(seed + 600);
  const b = makeBoat();
  b.sail.visible = false;
  for (const o of b.oars) o.visible = false;
  b.root.rotation.set(.08, 0, .55); b.root.position.set(0, -.55, 0);
  r.add(b.root);
  for (let i = 0; i < 7; i++) rbox(r, 1.4 + R() * 1.2, .08, .22, i % 2 ? '#6a4a2c' : '#5a3d22', (R() - .5) * 6, .05, (R() - .5) * 7, 0, R() * 3, (R() - .5) * .2, { noShadow: true });
  for (let i = 0; i < 3; i++) beam(r, [2 + R(), .05, -1 + i * 1.3], [3.5 + R() * 1.5, .05, -2 + i * 1.6], .07, .07, '#9a6c40');
  amphora(r, -2.2, .02, 1.6, .9, PAL.terra, 1.2); const a2 = pivot(r, -2.8, .25, 2.4); a2.rotation.z = HP; amphora(a2, 0, 0, 0, .8, PAL.terra2, 0);
  crate(r, 2.4, 0, 2.2, .7, .5); barrel(r, -1.8, 0, -2.6, .8);
  ropeCoil(r, 1.4, .02, -2.8, .9);
  const bones = '#d8cfb8'; ball(r, .13, bones, -3, .1, -.6, 0); box(r, .5, .06, .06, bones, -2.6, .04, -.4, { noShadow: true }).rotation.y = .7;
  rect(p, 0, 0, 1.3, 2.8);
  circ(p, 2.4, 2.2, .5); circ(p, -1.8, -2.6, .4);
  return done(p);
}

// Village forge: stone hearth with live coals and a chimney, an anvil on a stump, quench barrel and tool rack.
// Faces +z; `anvil` is where the smith stands (facing the anvil).
export function makeForge() {
  const p = newProp('forge'), r = p.root;
  box(r, 1.7, .9, 1.3, PAL.stone2, -1.1, .45, -.45);
  box(r, 1.3, .08, 1.0, '#2a2420', -1.1, .92, -.4);
  for (let i = 0; i < 6; i++) box(r, .16, .06, .16, i % 2 ? '#ff7a2a' : '#ffb84a', -1.5 + (i % 3) * .4, .97, -.6 + Math.floor(i / 3) * .4, { basic: true, noShadow: true });
  const f = flame(r, -1.1, .98, -.45, .45, FIRE);
  box(r, 1.7, 1.5, .35, PAL.stone, -1.1, 1.65, -.95);
  box(r, .7, 1.4, .6, PAL.stone2, -1.1, 3.0, -.85);
  box(r, .8, .12, .7, PAL.stone, -1.1, 3.75, -.85);
  tcyl(r, .27, .32, .55, PAL.wood2, .75, .275, .25, 7);
  box(r, .64, .15, .26, PAL.iron, .75, .63, .25); box(r, .3, .14, .2, PAL.iron, .75, .49, .25);
  cone(r, .1, .3, PAL.iron, 1.2, .64, .25, 4).rotation.z = -HP;
  barrel(r, 1.7, 0, -.65, .7);
  box(r, 1.3, .1, .1, PAL.wood2, .55, 1.5, -1.05); for (const x of [0, 1.1]) box(r, .1, 1.5, .1, PAL.wood2, x, .75, -1.05);
  for (let i = 0; i < 4; i++) { box(r, .04, .55, .04, PAL.wood3, .15 + i * .27, 1.18, -.98, { noShadow: true }); box(r, .16, .1, .08, PAL.iron, .15 + i * .27, .9, -.98, { noShadow: true }); }
  rbox(r, .5, .08, .14, PAL.iron, -.1, .02, .5, 0, .4, 0, { noShadow: true });
  p.flames = [f]; p.update = flicker(p.flames);
  p.light = anchor(r, -1.1, 1.5, .1); p.lightColor = '#ff8a3a';
  p.anvil = anchor(r, .75, 0, .95, Math.PI);
  rect(p, -1.1, -.5, .9, .75); circ(p, .75, .25, .35); circ(p, 1.7, -.65, .35);
  texturize(p, { [PAL.stone2]: 'rub', [PAL.stone]: 'rub', [PAL.wood2]: 'grain' });
  return done(p);
}

// ------------------------------------------------------------------ roadside wonders (wander.js)
// An old inscribed stele on a stepped base: something to read on the road.
export function makeStele(seed = 1) {
  const p = newProp('stele'), r = p.root, R = rng(seed + 70);
  box(r, 1.6, .25, 1.0, PAL.stone2, 0, .12, 0); box(r, 1.3, .2, .75, PAL.stone, 0, .35, 0);
  const tilt = pivot(r, 0, .45, 0); tilt.rotation.z = (R() - .5) * .12;
  box(tilt, 1.0, 1.9, .24, PAL.marble2, 0, .95, 0);
  prism(tilt, 1.12, .32, .3, PAL.marble, 0, 1.9, 0);
  const ink = mat('#6a6252');
  for (let row = 0; row < 5; row++) for (let k = 0; k < 4; k++) glyph(tilt, GKEYS[Math.floor(R() * GKEYS.length)], .14, .025, ink, -.3 + k * .2, 1.55 - row * .24, .125);
  box(tilt, .6, .5, .03, '#8a8270', 0, .3, .125, { noShadow: true });
  if (R() < .6) { box(r, .5, .2, .4, PAL.marble3, .9, .1, .4).rotation.y = .6; }
  for (let i = 0; i < 4; i++) box(r, .2 + R() * .2, .04, .16, R() < .5 ? PAL.ivy : PAL.ivy2, (R() - .5) * 1.2, .48, .4 + R() * .1, { noShadow: true });
  tcyl(r, .14, .1, .1, PAL.terra, -.5, .5, .35, 6);
  flowers(r, .7, -.5, 2, R);
  rect(p, 0, 0, .8, .5);
  return done(p);
}
// Athena's bronze owl on a little column, glowing so it can be spotted off the road; `owl` hides once taken.
export function makeOwlIdol() {
  const p = newProp('owlIdol'), r = p.root;
  box(r, .7, .18, .7, PAL.stone2, 0, .09, 0);
  tcyl(r, .2, .24, .9, PAL.marble2, 0, .63, 0, 7); box(r, .52, .1, .52, PAL.marble, 0, 1.12, 0);
  const owl = dyn(pivot(r, 0, 1.17, 0), true);
  const B = '#c08436', B2 = '#8a5a26';
  ball(owl, .2, B, 0, .2, 0, 1).scale.set(1, 1.25, .95);
  ball(owl, .15, B, 0, .48, .01, 1);
  for (const sx of [-1, 1]) {
    cone(owl, .05, .12, B2, sx * .09, .62, 0, 4).rotation.z = -sx * .3;
    ball(owl, .05, '#ffd24a', sx * .06, .5, .13, 0, { basic: true, noShadow: true });
    box(owl, .06, .26, .18, B2, sx * .19, .2, -.01).rotation.z = sx * .15;
  }
  cone(owl, .03, .07, '#5a3a18', 0, .44, .15, 4).rotation.x = HP + .4;
  const glow = dyn(pivot(r, 0, 1.45, 0), true);
  const ring = mk(glow, torusGeo(.55, .03, 3, 16), '#7ff0e2', 0, 0, 0, { basic: true, noShadow: true }); ring.rotation.x = HP;
  for (let i = 0; i < 4; i++) ball(glow, .05, '#c9fff6', Math.sin(i * HP) * .55, 0, Math.cos(i * HP) * .55, 0, { basic: true, noShadow: true });
  p.owl = owl; p.glow = glow;
  p.update = (dt, t) => { glow.rotation.y = t * 1.3; glow.position.y = 1.45 + Math.sin(t * 2.2) * .12; owl.rotation.y = Math.sin(t * .7) * .4; };
  p.take = () => { owl.visible = false; glow.visible = false; };
  circ(p, 0, 0, .4);
  return done(p);
}
// A toppled colossus: a great helmeted head on its cheek, a hand reaching from the grass, and the feet still on
// their plinth, snapped off at the shins.
export function makeColossus(seed = 1) {
  const p = newProp('colossus'), r = p.root, R = rng(seed + 120);
  const S = ['#d6cfbf', '#c9c1ae', '#e0d9c8'], s = (i) => S[i % 3];
  // plinth and feet
  box(r, 5.2, 1.4, 3.4, PAL.stone, 0, .7, -5); box(r, 5.6, .3, 3.8, PAL.stone2, 0, 1.5, -5);
  for (const sx of [-1, 1]) {
    box(r, 1.1, .6, 2.0, s(0), sx * 1.2, 1.95, -4.8);
    tcyl(r, .55, .62, 2.6 + (sx > 0 ? 1.2 : 0), s(1), sx * 1.2, 2.25 + (sx > 0 ? 1.9 : 1.3), -5.2, 7);
    for (let k = 0; k < 4; k++) box(r, .16, .14, .22, s(2), sx * 1.2 - .36 + k * .24, 1.85, -3.7);
  }
  rect(p, 0, -5, 2.6, 1.7);
  // the head, fallen on its cheek
  const head = pivot(r, -2.4, 1.5, 3.5); head.rotation.set(0, .7, HP * .9);
  ball(head, 1.6, s(0), 0, 0, 0, 1).scale.set(1, 1.15, 1.05);
  box(head, .32, .9, .6, s(1), 0, -.1, 1.55); box(head, 1.4, .14, .3, s(2), 0, .32, 1.5);
  for (const sx of [-1, 1]) box(head, .4, .14, .1, '#7a7466', sx * .5, .12, 1.62, { noShadow: true });
  box(head, .9, .1, .1, '#8a8474', 0, -.68, 1.55, { noShadow: true });
  tcyl(head, 1.7, 1.75, 1.1, '#b0703a', 0, .75, 0, 9);
  box(head, .5, 1.3, 3.0, PAL.red, 0, 1.9, -.2);
  circ(p, -2.4, 3.5, 1.9);
  // a hand rising from the grass
  const hand = pivot(r, 4.2, 0, 2.2); hand.rotation.set(-.25, -.8, .1);
  box(hand, 1.1, 1.5, .5, s(1), 0, .55, 0);
  for (let i = 0; i < 4; i++) { const f = box(hand, .24, 1.1 - Math.abs(i - 1.5) * .15, .26, s(i), -.39 + i * .26, 1.75, 0); f.rotation.x = i === 3 ? .5 : .2 + i * .08; }
  rbox(hand, .26, .8, .3, s(2), .66, .85, .15, 0, 0, -.8);
  circ(p, 4.2, 2.2, .9);
  // shards, moss and flowers
  for (let i = 0; i < 9; i++) rock(r, .3 + R() * .5, s(i), (R() - .5) * 11, .15, (R() - .5) * 11, R(), .55);
  for (let i = 0; i < 2; i++) { const c = tcyl(r, .5, .5, 2.2, s(i), 3 - i * 5.5, .5, -1.4 + i * 5, 8); c.rotation.set(HP, R() * 3, 0, 'YXZ'); rect(p, 3 - i * 5.5, -1.4 + i * 5, .6, 1.1, c.rotation.y); }
  for (let i = 0; i < 6; i++) box(r, .4 + R() * .5, .05, .3 + R() * .3, i % 2 ? PAL.ivy : PAL.ivy2, (R() - .5) * 8, .03, (R() - .5) * 8, { noShadow: true });
  flowers(r, -4, -1, 4, R); flowers(r, 1, 4.5, 3, R);
  return done(p);
}
// The bones of something enormous: a skull with a horned brow, a ribcage arched over the grass and a spine
// trailing off into the weeds.
export function makeTitanBones(seed = 1) {
  const p = newProp('titanBones'), r = p.root, R = rng(seed + 140);
  const BN = ['#e2d9c2', '#d5cbb2', '#c8bea4'], bn = (i) => BN[i % 3];
  for (let i = 0; i < 9; i++) { const v = box(r, .7, .55, .8, bn(i), 0, .25, -3.6 + i * .95); v.rotation.y = (R() - .5) * .3; }
  for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) {
    const z = -2.6 + i * 1.05, h = 3.2 - Math.abs(i - 2.3) * .45, w = 2.3 - Math.abs(i - 2.3) * .2;
    rod(r, [0, .35, z], [sx * w, h * .65, z + .15], .14, bn(i));
    rod(r, [sx * w, h * .65, z + .15], [sx * (w * .75), h, z + .3], .12, bn(i + 1));
    if (i === 4 && sx > 0) continue;
    rod(r, [sx * (w * .75), h, z + .3], [sx * .5, h * .8 + .3, z + .35], .1, bn(i + 2));
  }
  rect(p, -1.9, -.4, .3, 3.4); rect(p, 1.9, -.4, .3, 3.4);
  const sk = pivot(r, .4, 0, 6.2); sk.rotation.set(0, -.35, .18);
  ball(sk, 1.3, bn(0), 0, 1.1, 0, 1).scale.set(1, .85, 1.3);
  for (const sx of [-1, 1]) { box(sk, .45, .42, .3, '#2a241c', sx * .48, 1.25, 1.4, { noShadow: true }); const h = cone(sk, .28, 1.6, bn(1), sx * .9, 1.9, -.2, 6); h.rotation.set(-.6, 0, -sx * .7); }
  box(sk, 1.3, .3, 1.2, bn(2), 0, .25, 1.0); for (let k = 0; k < 6; k++) cone(sk, .07, .26, '#f2ead6', -.5 + k * .2, .5, 1.55, 4).rotation.x = Math.PI;
  circ(p, .4, 6.4, 1.5);
  const fem = rod(r, [2.8, .3, -4.5], [5.2, .35, -1.0], .26, bn(1)); fem.userData.f = 1;
  ball(r, .45, bn(2), 2.8, .35, -4.5, 0); ball(r, .45, bn(0), 5.2, .35, -1.0, 0);
  for (let i = 0; i < 7; i++) rock(r, .3 + R() * .4, i % 2 ? PAL.stone : PAL.stone2, (R() - .5) * 10, .1, (R() - .5) * 13, R(), .5);
  for (let i = 0; i < 5; i++) box(r, .5 + R() * .4, .04, .3, i % 2 ? '#7a8a4a' : '#6a7a3c', (R() - .5) * 6, .02, (R() - .5) * 9, { noShadow: true });
  return done(p);
}
// A lookout cairn on a high point: stacked flat stones, a pole with a teal pennant, and a flat stone to stand on.
export function makeCairn(seed = 1) {
  const p = newProp('cairn'), r = p.root, R = rng(seed + 160);
  box(r, 2.6, .25, 2.0, PAL.stone2, 0, .12, 1.4);
  let y = 0;
  for (let i = 0; i < 7; i++) { const w = 1.3 - i * .14, h = .26 + R() * .1; const s = box(r, w, h, w * .9, i % 2 ? PAL.stone : PAL.stone3, (R() - .5) * .1, y + h / 2, (R() - .5) * .1); s.rotation.y = R() * 3; y += h; }
  cyl(r, .04, 1.6, PAL.wood2, 0, y + .8, 0, 4);
  const pen = dyn(pivot(r, 0, y + 1.45, 0), true);
  box(pen, .8, .3, .03, PAL.teal, .4, 0, 0, { noShadow: true }); box(pen, .25, .18, .03, PAL.teal2, .85, 0, 0, { noShadow: true });
  p.update = (dt, t) => { pen.rotation.y = Math.sin(t * 2.1) * .4 - .3; };
  circ(p, 0, 0, .75);
  return done(p);
}

// A wayside sign that a cave lies off the road (poi.js planCaves): a waist-high cairn crowned with a ram's skull, a torch
// burning on a stake beside it and bones in the grass. Faces +z (the road); the cave lies behind it. Collider r .65.
export function makeCaveMarker(seed = 1) {
  const p = newProp('caveMarker'), r = p.root, R = rng(seed + 410);
  let y = 0;
  for (let i = 0; i < 4; i++) { const w = .95 - i * .17, h = .22 + R() * .08; rock(r, w * .62, i % 2 ? PAL.stone : PAL.stone3, (R() - .5) * .08, y + h * .5, (R() - .5) * .08, R, .55); y += h; }
  const sk = ball(r, .19, PAL.bone, 0, y + .14, .04, 1); sk.scale.set(.85, .8, 1.25);
  box(r, .13, .1, .16, PAL.bone, 0, y + .07, .22);
  for (const sx of [-1, 1]) {
    box(r, .06, .05, .02, '#1a1410', sx * .08, y + .18, .24, { noShadow: true });
    rod(r, [sx * .14, y + .22, 0], [sx * .3, y + .3, -.14], .045, '#c8bea4', 5); rod(r, [sx * .3, y + .3, -.14], [sx * .32, y + .08, -.2], .035, '#c8bea4', 5); // curled horns
  }
  rod(r, [.6, 0, .12], [.66, 2.0, .16], .05, PAL.wood2, 5);
  tcyl(r, .1, .07, .18, PAL.iron, .66, 2.04, .16, 6);
  const f = flame(r, .66, 2.12, .16, .62, FIRE);
  for (let i = 0; i < 4; i++) { const a = R() * TAU, d = .9 + R() * .7, x = Math.cos(a) * d, z = Math.sin(a) * d + .3; rod(r, [x, .05, z], [x + (R() - .5) * .8, .05, z + (R() - .5) * .8], .045, i % 2 ? PAL.bone : '#c8bea4', 4, { noShadow: true }); }
  ball(r, .15, PAL.bone, -.75, .12, .7, 1).scale.set(1, .85, 1.2);
  p.flames = [f]; p.flicker = 1; p.light = anchor(r, .66, 2.4, .25); p.lightColor = '#ffa050';
  p.update = (dt, t) => { p.flicker = flick(f, t); };
  circ(p, 0, 0, .65); circ(p, .64, .14, .14);
  return done(p);
}

// ------------------------------------------------------------------ caves
// A cave mouth in a mound of boulders (~8.5 wide, ~4.8 tall), facing +z. variant: 0 ordinary (two wall torches),
// 1 hidden (bushes, creepers and a fallen rock across the mouth), 2 ancient (dressed jambs, a meander lintel, worn
// steps), 3 menacing (dark jagged rock, fangs, bones, a red glow inside). The passage is open to the doorway and
// solid behind it; root.userData.mouth / the `mouth` anchor is the spot just outside, facing in, for an "enter" prompt.
const ROCKG = [() => gc('ico0', () => new THREE.IcosahedronGeometry(1, 0)), () => gc('dod0', () => new THREE.DodecahedronGeometry(1, 0))];
const SPIKEG = [octGeo, () => gc('tet0', () => new THREE.TetrahedronGeometry(1, 0))];
const BLOODFIRE = ['#8a0e0a', '#ff3a1a', '#ffb070'];
export function makeCave(variant = 0, seed = 1) {
  variant = ((variant | 0) % 4 + 4) % 4;
  const p = newProp('cave' + variant), r = p.root, R = rng(seed + 300 + variant * 17);
  const HID = variant === 1, ANC = variant === 2, MEN = variant === 3;
  // greys dark -> light (ground rocks darkest), the crevice core, and the passage front -> back
  const S = MEN ? ['#2e2b33', '#3a3640', '#47424e', '#57515e'] : ANC ? ['#6e6b64', '#7f7b73', '#918c83', '#a39e94']
    : HID ? ['#62665d', '#73776d', '#85897e', '#979b8f'] : ['#636664', '#747775', '#878a87', '#9a9d99'];
  const CORE = MEN ? '#1c1a20' : '#3e3f42', IN = MEN ? ['#3a1410', '#200a08', '#0c0303'] : ['#2e2c2a', '#1c1a18', '#080706'];
  const MOSS = [PAL.ivy, PAL.ivy2, PAL.leaf2], GEO = MEN ? SPIKEG : ROCKG;
  const RX = 3.6, RY = 4.4, RZ = 3.1, C0 = -1.2; // mound ellipsoid, centre z C0
  const ZM = 1.5, HW = 1.3, WH = ANC ? 2.7 : 1.9, TOP = ANC ? 2.6 : WH + HW; // doorway plane, half width, wall height, crown
  const crown = (x) => ANC ? TOP : WH + Math.sqrt(Math.max(0, HW * HW - x * x));
  const rk = (g, c, x, y, z, sx, sy, sz, ry = R() * TAU) => { const m = mk(r, GEO[g](), c, x, y, z); m.scale.set(sx, sy, sz); m.rotation.set((R() - .5) * .3, ry, (R() - .5) * .3); return m; };
  // a boulder that keeps out of the passage (pushed aside or above the crown); `skip` drops it instead
  const boulder = (x, y, z, s, c, sy = .8, skip = false) => {
    z = Math.min(z, ZM - s * .7); // a flat-ish face around the doorway
    const sx = 1 + R() * .35, sz = .85 + R() * .3, rad = s * Math.max(sx, sy, sz) * .75;
    if (z + rad > 0 && Math.abs(x) - rad < HW - .05 && y - rad < TOP + .05) {
      if (skip) return null;
      if (Math.abs(x) > .9) x = Math.sign(x) * (HW - .05 + rad); else y = TOP + .05 + rad;
    }
    const m = rk((R() * 2) | 0, c, x, y, z, s * sx, s * sy, s * sz); m.rotation.x *= MEN ? 1 : 2; m.rotation.z *= MEN ? 1 : 2;
    return m;
  };
  // the mound: a dark core (so the cracks between boulders read as shade) cut around the passage, then rings of
  // boulders on an ellipsoid, darker at the foot, with moss caps up top
  dome(r, 1, CORE, 0, 0, C0).scale.set(RX * .85, RY * .85, 1.15);
  for (const sx of [-1, 1]) dome(r, 1, CORE, sx * (HW + 1.35), 0, -.4).scale.set(1.3, RY * .65, 2.3);
  ball(r, 1, CORE, 0, TOP + .5, -.4, 0).scale.set(1.8, .6, 1.2);
  for (let L = 0; L < 5; L++) {
    const e = .12 + L / 5 * HP * .95, c = Math.cos(e), n = Math.max(4, Math.round(15 * c));
    for (let i = 0; i < n; i++) {
      const th = (i + R() * .6 + L * .5) / n * TAU, s = (1.15 - L * .1) * (.8 + R() * .35);
      const x = RX * c * Math.cos(th), y = RY * Math.sin(e) * .95, z = C0 + RZ * c * Math.sin(th);
      const m = boulder(x, y, z, s, S[Math.min(3, (L >> 1) + (i % 2))], .75, true);
      if (m && !MEN && L >= 2 && R() < (HID ? .75 : .4)) ball(r, s * .55, MOSS[i % 3], m.position.x, m.position.y + s * .55, m.position.z, 0).scale.set(1.3, .3, 1.1);
    }
  }
  boulder(.2, RY * .95, C0, .95, S[3], .6);
  // the doorway: jamb boulders, cheeks that make an alcove, shoulders and a brow over the crown
  for (const sx of [-1, 1]) {
    if (!ANC) rk(0, S[1], sx * (HW + .7), 1.0, ZM - .45, .75, 1.3, .75);
    rk(1, S[0], sx * (HW + 1.6), .5, ZM - .1, .85, .65, .8);
    rk(0, S[2], sx * (HW + .85), 2.5, ZM - .6, .85, .8, .75);
    if (!ANC) rk(1, S[1], sx * (HW + .45), TOP + .1, ZM - 1.0, .7, .6, .7);
  }
  if (!ANC) { rk(0, S[2], .1, TOP + .35, ZM - .75, HW + .2, .5, .72, (R() - .5) * .3); rk(1, S[1], -.5, TOP + .95, ZM - 1.2, 1.1, .55, .8); }
  // trodden dark earth spilling out of the mouth, so the way in reads from above
  if (!HID) for (let k = 0; k < 5; k++) rbox(r, .4 + R() * .4, .02, .3 + R() * .25, (MEN ? ['#2a201e', '#33282a'] : ['#4d4638', '#574f3f'])[k % 2], (R() - .5) * HW * 1.6, .012 + k * .002, ZM + .15 + R() * .9, 0, R() * 3, 0, { noShadow: true });
  // the passage: dark walls and vault getting blacker toward a black back wall
  for (const [k, z0, z1] of [[0, ZM - .55, ZM - .05], [1, .05, ZM - .55]]) {
    const d = z1 - z0, zc = (z0 + z1) / 2, c = IN[k];
    for (const sx of [-1, 1]) box(r, .4, WH + .02, d, c, sx * (HW + .2), WH / 2, zc);
    box(r, HW * 2 + .8, .05, d, IN[k + 1], 0, .025, zc, { noShadow: true });
    if (ANC) box(r, HW * 2 + .8, .4, d, c, 0, TOP + .2, zc);
    else for (let i = 0; i < 7; i++) {
      const a = Math.PI - (i + .5) / 7 * Math.PI, rm = HW + .2;
      rbox(r, Math.PI * rm / 7 * 1.08, .4, d, c, Math.cos(a) * rm, WH + Math.sin(a) * rm, zc, 0, 0, a + HP);
    }
  }
  box(r, HW * 2 + .5, TOP + .15, .2, IN[2], 0, (TOP + .15) / 2, -.05, { basic: true });
  // a few dim shapes in the dark: a crate corner, a pale stone, a glint (embers when menacing)
  const hint = (x, y, z, w, h, c) => box(r, w, h, .04, c, x, y, z, { basic: true, noShadow: true });
  if (MEN) { for (let i = 0; i < 5; i++) hint(-.8 + i * .4 + R() * .15, .05 + R() * .08, .15 + R() * .4, .14, .08, i % 2 ? '#ff4a1a' : '#a8200e'); hint(.6, 1.0, .08, .2, .14, '#4a2a22'); }
  else { hint(-.55, .2, .08, .34, .3, '#3a2a1c'); hint(-.55, .36, .09, .34, .04, '#4e3a28'); hint(.5, .1, .1, .22, .12, '#4a4846'); hint(.15, 1.3, .08, .06, .06, '#6a6862'); }
  const flames = [];
  const torch = (sx, pal) => {
    const x = sx * (HW + .3), z = ZM + .15;
    rod(r, [x + sx * .1, 1.45, z - .2], [x, 1.9, z + .25], .045, ANC ? PAL.bronze2 : PAL.wood2, 4);
    tcyl(r, .1, .06, .16, ANC ? PAL.bronze : PAL.iron, x, 1.95, z + .28, 6);
    flames.push(flame(r, x, 2.0, z + .28, .5, pal));
  };
  // creepers over the mouth: a few at the edges, a full curtain when hidden
  const vines = HID ? 12 : MEN ? 0 : 4;
  for (let i = 0; i < vines; i++) {
    const x = HID ? (i / (vines - 1) * 2 - 1) * (HW - .05) : (i < 2 ? -1 : 1) * (HW - .12 - (i % 2) * .3), len = HID ? .8 + R() * 1.3 : .35 + R() * .45;
    box(r, .12, len, .06, MOSS[i % 2], x, crown(x) - len / 2 + .1, ZM, { noShadow: true });
    if (HID && i % 2) ball(r, .1, MOSS[2], x, crown(x) - len + .1, ZM + .02, 0, { noShadow: true });
  }
  // scattered stones in front, bushes to sit it in the forest
  for (let i = 0; i < 10; i++) {
    const a = (R() - .1) * Math.PI * 1.2, d = 4.4 + R() * 1.6, x = Math.cos(a) * d * 1.05, z = C0 + Math.sin(a) * d;
    if (Math.abs(x) < HW + .4 && z > ZM) continue;
    const s = .15 + R() * .3, m = mk(r, ROCKG[i % 2](), S[i % 4], x, s * .35, z); m.scale.set(s * 1.3, s * .75, s); m.rotation.set(R(), R() * 3, R());
  }
  if (!MEN) for (const [x, z, s] of [[-3.7, 1.0, .7], [3.5, 1.5, .6], [-3.0, -3.4, .8], [3.3, -2.8, .7]]) bush(r, x, 0, z, s * (HID ? 1.3 : 1), R);
  if (variant === 0) {
    for (const [x, z, ry, l] of [[2.7, ZM + 2.0, .5, 1.7], [3.1, ZM + 2.4, .25, 1.4], [-2.9, ZM + 1.8, -.7, 1.6]]) { const lg = cyl(r, .17, l, '#6a4a30', x, .17, z, 6); lg.rotation.set(0, ry, HP, 'YXZ'); }
    torch(-1, FIRE); torch(1, FIRE);
  }
  if (HID) { // a fallen boulder and big bushes half across the mouth
    rk(0, S[2], .8, .5, ZM + .45, .9, .7, .7);
    bush(r, -.75, 0, ZM + .65, .7, R); bush(r, 1.7, 0, ZM + .6, .8, R); bush(r, -1.9, 0, ZM + .5, .7, R);
    circ(p, .8, ZM + .45, .7);
  }
  if (ANC) { // dressed jambs, a lintel carved with a meander, worn steps up to the door
    const D = '#66625a', D2 = '#57534c', K = '#36332e', o = { noShadow: true };
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) box(r, .5 + (k % 2) * .08, .64, .6, k % 2 ? D : D2, sx * (HW + .25), .32 + k * .65, ZM);
    box(r, HW * 2 + 1.1, .55, .62, D, 0, TOP + .28, ZM);
    box(r, HW * 2 + 1.35, .12, .72, D2, 0, TOP + .61, ZM - .02);
    const u = .3, n = Math.floor((HW * 2 + .9) / u), x0 = -n * u / 2, zf = ZM + .32, yb = TOP + .07, h = .42;
    beam(r, [x0, yb, zf], [x0 + n * u, yb, zf], .045, .03, K, o); beam(r, [x0, yb + h, zf], [x0 + n * u, yb + h, zf], .045, .03, K, o);
    for (let i = 0; i < n; i++) {
      const X = (f) => x0 + (i + f) * u, Y = (f) => yb + .07 + f * (h - .14);
      const pts = [[X(.1), Y(0)], [X(.1), Y(1)], [X(.85), Y(1)], [X(.85), Y(.3)], [X(.4), Y(.3)], [X(.4), Y(.7)]];
      for (let k = 1; k < pts.length; k++) beam(r, [...pts[k - 1], zf], [...pts[k], zf], .04, .03, K, o);
    }
    for (const sx of [-1, 1]) glyph(r, GKEYS[(R() * GKEYS.length) | 0], .28, .04, mat(K), sx * (HW + .25), 1.6, ZM + .31);
    for (let k = 0; k < 3; k++) { const st = box(r, HW * 2 + .5 - k * .25, .08, .45, k % 2 ? D : D2, (R() - .5) * .1, .04 + (2 - k) * .05, ZM + 1.25 - k * .42); st.rotation.y = (R() - .5) * .08; }
    rbox(r, .5, .1, .35, D2, 1.9, .05, ZM + 1.5, 0, .5, 0); rbox(r, .3, .1, .3, D, -1.8, .05, ZM + 1.3, 0, -.4, 0);
    torch(-1, FIRE); torch(1, FIRE);
  }
  if (MEN) { // fangs round the crown and jaw, spikes on the ridge, bones at the door, a red fire deep inside
    for (let i = 0; i < 7; i++) { const x = (i / 6 * 2 - 1) * (HW - .2); cone(r, .1 + R() * .05, .35 + R() * .35, '#d8cfb8', x, crown(x) - .2, ZM - .05, 4).rotation.x = Math.PI; }
    for (const sx of [-1, 1]) cone(r, .14, .65, '#c8bea4', sx * (HW - .2), .33, ZM - .05, 4);
    for (let i = 0; i < 7; i++) { const a = (i + .5) / 7 * Math.PI, s = .55 + R() * .45; cone(r, .3 * s, 1.5 * s + .4, S[i % 4], Math.cos(a) * 2.4, 3.1 + Math.sin(a) * .9, C0 - .2 + Math.sin(a) * .5, 4).rotation.set((R() - .5) * .4, R(), Math.cos(a) * -.5); }
    ball(r, .2, PAL.bone, .7, .18, ZM + .9, 1).scale.set(1, .85, 1.2); box(r, .22, .07, .12, PAL.bone, .7, .07, ZM + 1.08);
    for (let i = 0; i < 6; i++) { const x = (R() - .5) * 4, z = ZM + .4 + R() * 2; rod(r, [x, .05, z], [x + (R() - .5) * .9, .05, z + (R() - .5) * .9], .045, i % 2 ? PAL.bone : '#c8bea4', 4, { noShadow: true }); }
    for (const sx of [-1, 1]) {
      rod(r, [sx * 2.4, 0, ZM + 1.4], [sx * 2.4, 1.6, ZM + 1.4], .05, PAL.woodD, 4); ball(r, .2, PAL.bone, sx * 2.4, 1.75, ZM + 1.4, 1).scale.set(1, .9, 1.15);
      for (const ex of [-.07, .07]) box(r, .08, .07, .02, '#1a1410', sx * 2.4 + ex, 1.78, ZM + 1.62, { noShadow: true });
    }
    flames.push(flame(r, -.15, .05, .5, .8, BLOODFIRE), flame(r, .3, .05, .4, .5, BLOODFIRE));
  }
  if (flames.length) {
    p.flames = flames; p.flicker = 1; p.light = anchor(r, 0, MEN ? 1.2 : 2.0, MEN ? ZM - .5 : ZM + .6); p.lightColor = MEN ? '#ff3020' : '#ffa050';
    p.update = (dt, t) => { p.flicker = flick(flames[0], t); for (let i = 1; i < flames.length; i++) flick(flames[i], t + i * 1.3); };
  }
  // just outside the doorway, facing in
  p.mouth = anchor(r, 0, 0, ZM + .8, Math.PI);
  r.userData.mouth = { x: 0, z: ZM + .8, ry: Math.PI, w: HW * 2, h: TOP };
  // solid mound around a doorway open to the back wall (z 0)
  rect(p, 0, -1.9, 3.9, 1.9); circ(p, 0, -3.6, 1.5);
  for (const sx of [-1, 1]) { rect(p, sx * (HW + 1.45), .6, 1.45, 1.6); circ(p, sx * 3.0, -2.6, 1.4); circ(p, sx * 1.9, -4.4, 1.1); } // (the back boulders too: round 19)
  return done(p);
}

// ================================================================== WALLED CITY KIT
// Big walled-city pieces in a "refined" pixel-art look: layered masonry, tile and slate roofs, timber and plaster.
// Masonry, tiles, slate, cobbles, planks and plaster use small canvas textures (greyscale patterns tinted by vertex
// colour) with world-scaled UVs, so blocks keep one size on every piece and adjoining pieces line up. Textured and
// flat parts are collected per kind in p._gb by the builders below (sbox, srad, sann, poly, sgable, ...) and turned
// into one mesh per kind by cdone(p) before the usual bake, so a whole city costs a handful of draw calls.
// City style switch: five Greek looks for the whole kit (Roy picks one; see GREEK CITY STYLES below) and the older medieval
// look as 5. Set it before the world is built (setCityStyle(n) or ?citystyle=n): poi.js caches built props by type + args.
export const CITY_STYLES = [
  { en: 'Classical Athens', he: 'אתונה הקלאסית' }, { en: 'Cycladic island', he: 'אי קיקלדי' }, { en: 'Mycenaean', he: 'מיקני' },
  { en: 'Hellenistic painted', he: 'הלניסטי צבעוני' }, { en: 'Rustic Peloponnese', he: 'כפרי פלופונסי' }, { en: 'Medieval (old)', he: 'ימי הביניים (הישן)' },
];
export let CITY_STYLE = 3; // Roy picked option 4, Hellenistic painted (round 13)
export function setCityStyle(n) { CITY_STYLE = ((n | 0) % 6 + 6) % 6; return CITY_STYLE; }
try { const q = new URLSearchParams(location.search).get('citystyle'); if (q !== null && q !== '') setCityStyle(+q); } catch (e) { /* no location */ }
const CTS = { iso: 4, ash: 4, rub: 3, tile: 3, slate: 2.4, cob: 2.2, plank: 2, plas: 4, flat: 1, glow: 1, cyc: 5, wash: 4, fld: 3, thatch: 2.4, grain: 1.6, flute: 1, marb: 3 };
const CC = {
  wall: '#c3baa5', wall2: '#afa691', cap: '#ded6c0', walk: '#cec5ad', rub: '#8d8574', lime: '#ddd0b0', lime2: '#cbbd9a', grey: '#aaa496',
  tile: '#c86a40', tile2: '#b85a3a', tileD: '#7a3822', slate: '#647a9e', slateD: '#36425c', wood: '#6e4629', woodD: '#45301f', wood2: '#8a5c34',
  plas: '#f2ece0', ivy: '#4f7c3c', ivy2: '#3b6530', moss: '#73904c', glass: '#1c212d', iron: '#3a3a42', gold: '#e2ab38', bronze: '#a8692e',
};
const CTEX = {}, CMAT = {};
// worldlook (Roy 18.11: "I don't know what you did to the character that it looks so good now, but it needs to be done to the
// whole game ... all the buildings need to look much better"): the kit's tiles painted the way the starting clothes are
// (startwear.js, pxart.js): six tones per tile instead of five, the shades leaning cool violet and the lights warm and yellow as
// in pxart.js ramp(), and the small hand-placed details a sprite artist adds (a lit chip on a block's corner, hairline cracks,
// a darker weathered block now and then, trowel strokes and spalled patches in plaster, a glint on each roof tile, nail heads on
// planks). The same 64 x 64 layers of the same texture array: no draw, program or texture is added. ?wl=0: the tiles as before.
export const WORLDLOOK = { on: !(typeof location !== 'undefined' && /[?&]wl=0\b/.test(location.search)) };
function cityTex(kind) {
  if (CTEX[kind]) return CTEX[kind];
  const N = 64, V = new Float32Array(N * N).fill(236), Hu = new Float32Array(N * N), R = rng(17 + kind.length * 31 + kind.charCodeAt(1));
  const I = (x, y) => (((y % N) + N) % N) * N + (((x % N) + N) % N), WL = WORLDLOOK.on;
  const rowsOf = (lo, hi) => { const r = []; let s = 0; while (s < N) { let h = lo + Math.floor(R() * (hi - lo + 1)); if (N - s - h < lo) h = N - s; r.push(h); s += h; } return r; };
  // running-bond blocks: mortar on the bottom row and left column of every block, lit top edge, shaded lower edge
  const blocks = (rowHs, wMin, wMax, tLo, tHi, mortar, bev, slate) => {
    let y0 = 0;
    for (const rh of rowHs) {
      const st = Math.floor(R() * N); let x = st; const cuts = [];
      while (x < st + N - wMin) { cuts.push(x); x += wMin + Math.floor(R() * (wMax - wMin + 1)); }
      cuts.push(st + N);
      for (let k = 0; k + 1 < cuts.length; k++) {
        const a = cuts[k], b = cuts[k + 1], tone = tLo + R() * (tHi - tLo), hue = (R() - .5) * .05;
        for (let yy = 0; yy < rh; yy++) for (let xx = a; xx < b; xx++) {
          let v = tone + (R() - .5) * 6;
          if (slate) { if (yy === 0) v = mortar; else if (xx === a) v -= 34; else if (yy === 1) v *= .86; else if (yy === rh - 1) v += bev; else if (xx === a + 1) v += 6; }
          else if (yy === rh - 1 || xx === a) v = mortar;
          else if (yy === 0) v += bev; else if (yy === rh - 2) v -= bev * 1.3; else if (xx === a + 1) v += bev * .5; else if (xx === b - 1) v -= bev * .8;
          V[I(xx, y0 + yy)] = v; Hu[I(xx, y0 + yy)] = hue;
        }
        if (WL && b - a > 4 && rh > 3) { // worldlook: the painter's touches on a block (slate: its own lit lip already)
          const m0 = slate ? 1 : 0, top = y0 + (slate ? rh - 1 : 0), u = R();
          if (u < .55) { V[I(a + 1 + m0, top)] = tone + bev * 2.4; if (u < .3) V[I(a + 2 + m0, top)] = tone + bev * 1.6; } // a lit chip on its upper corner
          if (u > .86) { let cx = a + 2 + Math.floor(R() * (b - a - 4)), cy = y0 + 1; for (let k = 0; k < rh - 2; k++) { V[I(cx, cy + k)] = mortar + 18; if (R() < .45) cx += R() < .5 ? 1 : -1; cx = Math.max(a + 1, Math.min(b - 2, cx)); } } // a hairline crack
          else if (u > .76) for (let yy = (rh >> 1); yy < rh - 1; yy++) for (let xx = a + 1; xx < b; xx++) if (!slate || yy > 1) V[I(xx, y0 + yy)] -= 14; // weathered: darker towards its foot
        }
      }
      y0 += rh;
    }
  };
  // worldlook: plaster the way a sprite is painted: trowel strokes in two tones, a patch here and there where it has spalled
  // off (the darker stone under it, lit along its lower lip, shaded along its upper one) and a branching hairline crack
  const plaster = (k) => {
    for (let i = 0; i < 34 * k; i++) { const y = Math.floor(R() * N), x0 = Math.floor(R() * N), l = 3 + Math.floor(R() * 7), d = R() < .5 ? 7 : -6; for (let x = 0; x < l; x++) V[I(x0 + x, y)] += d; }
    for (let i = 0; i < Math.round(3 * k); i++) {
      const cx = Math.floor(R() * N), cy = Math.floor(R() * N), w = 3 + Math.floor(R() * 4), h = 2 + Math.floor(R() * 3);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if ((x === 0 || x === w - 1) && (y === 0 || y === h - 1)) continue; V[I(cx + x, cy + y)] = y === 0 ? 150 : y === h - 1 ? 262 : 196; }
    }
    for (let i = 0; i < Math.round(2 * k); i++) { let x = R() * N, y = R() * N; const dx = R() < .5 ? 1 : -1; for (let j = 0; j < 7; j++) { V[I(Math.floor(x), Math.floor(y))] = 150; if (j === 3) { V[I(Math.floor(x) + dx, Math.floor(y) + 1)] = 160; } x += dx * (R() < .5 ? 1 : 0); y += 1; } }
  };
  if (kind === 'ash') blocks(Array(8).fill(8), 10, 20, 212, 242, 132, 13);
  else if (kind === 'iso') blocks(Array(8).fill(8), 14, 26, 222, 246, 178, 9); // Hellenistic isodomic ashlar: long even blocks, fine pale joints
  else if (kind === 'rub') blocks(rowsOf(4, 7), 5, 11, 168, 234, 92, 15);
  else if (kind === 'fld') blocks(rowsOf(4, 7), 4, 10, 198, 248, 172, 9); // fieldstone in pale lime mortar
  else if (kind === 'slate') blocks(Array(8).fill(8), 6, 10, 196, 240, 108, 12, true);
  else if (kind === 'tile') {
    const tone = Array.from({ length: 64 }, () => (R() - .5) * 34), hue = Array.from({ length: 64 }, () => (R() - .5) * .12);
    const prof = [150, 194, 224, 244, 250, 238, 214, 182];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const row = y >> 3, yy = y & 7, off = (row & 1) * 4, cx = (x + off) & 7, t = row * 8 + (((x + off) >> 3) & 7);
      let v = prof[cx] + tone[t];
      if (yy === 0) v *= .56; else if (yy === 1) v *= .82; else if (yy === 7) v *= 1.07;
      if (WL && yy === 5 && (cx === 3 || cx === 4) && tone[t] > -8) v = 268; // worldlook: each tile's glaze catches the light
      if (WL && yy === 2 && cx === 7) v *= .8; // and the shadow it throws on the next one down
      V[I(x, y)] = v; Hu[I(x, y)] = hue[t];
    }
  } else if (kind === 'cob') {
    const G = 8, pts = [];
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) pts.push([i * 8 + 1.5 + R() * 5, j * 8 + 1.5 + R() * 5, 196 + R() * 46, (R() - .5) * .07]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let d1 = 1e9, d2 = 1e9, best = null;
      const ci = x >> 3, cj = y >> 3;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const ii = ci + a, jj = cj + b, q = pts[((jj + G) % G) * G + ((ii + G) % G)], ox = ii < 0 ? -N : ii >= G ? N : 0, oy = jj < 0 ? -N : jj >= G ? N : 0;
        const d = Math.hypot(x + .5 - q[0] - ox, y + .5 - q[1] - oy);
        if (d < d1) { d2 = d1; d1 = d; best = [q, oy]; } else if (d < d2) d2 = d;
      }
      const e = d2 - d1, q = best[0];
      let v = q[2] - (y + .5 - q[1] - best[1]) * 4 + (R() - .5) * 8;
      if (e < 1.2) v = 128; else if (e < 2.3) v -= 16;
      V[I(x, y)] = v; Hu[I(x, y)] = q[3];
    }
    if (WL) { // worldlook2: straw chopped into the mud, bright flecks, and a pebble here and there, lit above and shaded below
      for (let k = 0; k < 46; k++) { const x = Math.floor(R() * N), y = Math.floor(R() * N), d = R() < .5 ? 1 : -1; V[I(x, y)] = 262; V[I(x + d, y + 1)] = 250; Hu[I(x, y)] = Hu[I(x + d, y + 1)] = .06; }
      for (let k = 0; k < 10; k++) { const x = Math.floor(R() * N), y = Math.floor(R() * N); V[I(x, y)] = V[I(x + 1, y)] = 252; V[I(x, y + 1)] = V[I(x + 1, y + 1)] = 150; }
    }
  } else if (kind === 'wash') {
    // fresh whitewash: nearly even, faint brush strokes and a few soft patches
    for (let i = 0; i < N * N; i++) V[i] = 246 + (R() - .5) * 5;
    for (let k = 0; k < 40; k++) { const y = Math.floor(R() * N), x0 = Math.floor(R() * N), l = 6 + R() * 18, d = 3 + R() * 4; for (let x = 0; x < l; x++) V[I(x0 + x, y)] -= d; }
    for (let k = 0; k < 8; k++) { const cx = R() * N, cy = R() * N, r = 4 + R() * 6; for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) if (x * x + y * y < r * r) V[I(Math.floor(cx + x), Math.floor(cy + y))] -= 4 * (1 - Math.hypot(x, y) / r); }
    if (WL) plaster(.6);
  } else if (kind === 'cyc') {
    // cyclopean masonry: big irregular blocks (Voronoi cells) with deep dark joints, each block lit from above
    const G = 4, C = N / G, pts = [];
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) pts.push([i * C + 3 + R() * (C - 6), j * C + 3 + R() * (C - 6), 200 + R() * 42, (R() - .5) * .06]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let d1 = 1e9, d2 = 1e9, best = null;
      const ci = Math.floor(x / C), cj = Math.floor(y / C);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const ii = ci + a, jj = cj + b, q = pts[((jj + G) % G) * G + ((ii + G) % G)], ox = ii < 0 ? -N : ii >= G ? N : 0, oy = jj < 0 ? -N : jj >= G ? N : 0;
        const d = Math.hypot(x + .5 - q[0] - ox, y + .5 - q[1] - oy);
        if (d < d1) { d2 = d1; d1 = d; best = [q, oy]; } else if (d < d2) d2 = d;
      }
      const e = d2 - d1, q = best[0];
      let v = q[2] - (y + .5 - q[1] - best[1]) * 1.2 + (R() - .5) * 8;
      if (e < 1.3) v = 132; else if (e < 2.6) v -= 14;
      V[I(x, y)] = v; Hu[I(x, y)] = q[3];
    }
  } else if (kind === 'plank') {
    for (let x = 0; x < N; x++) {
      const pl = x >> 3, xx = x & 7, tone = 205 + ((pl * 37) % 5) * 9;
      for (let y = 0; y < N; y++) V[I(x, y)] = xx === 0 ? 92 : xx === 1 ? tone + 12 : xx === 7 ? tone - 16 : tone + (R() - .5) * 8;
    }
    for (let k = 0; k < 40; k++) { const x = Math.floor(R() * N), y0 = Math.floor(R() * N), l = 4 + R() * 14; if ((x & 7) > 1) for (let y = 0; y < l; y++) V[I(x, y0 + y)] -= 20; }
    for (let k = 0; k < 4; k++) { const x = Math.floor(R() * 8) * 8, y = Math.floor(R() * N); for (let i = 1; i < 8; i++) V[I(x + i, y)] = 100; }
    if (WL) for (let x = 0; x < N; x += 8) for (const y of [4, 36]) { V[I(x + 3, y)] = 84; V[I(x + 3, y - 1)] = 250; V[I(x + 4, y)] = 120; } // worldlook: nail heads
  } else if (kind === 'plas') {
    for (let i = 0; i < N * N; i++) V[i] = 242 + (R() - .5) * 7;
    for (let k = 0; k < 26; k++) { const cx = R() * N, cy = R() * N, r = 3 + R() * 8, d = 2 + R() * 4.5; /* (round 33: softer, they read as grey-blue stains under the pixel shading) */ for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) if (x * x + y * y < r * r) V[I(Math.floor(cx + x), Math.floor(cy + y))] -= d * (1 - Math.hypot(x, y) / r); }
    for (let k = 0; k < 3; k++) { let x = R() * N, y = R() * N; for (let i = 0; i < 9; i++) { V[I(Math.floor(x), Math.floor(y))] -= 42; x += (R() - .5) * 2; y += 1; } }
    if (WL) plaster(1);
  } else if (kind === 'thatch') {
    // thatch (round 20): four courses of straw bundles, every strand a streak down the slope in its own tone, a lit top and a
    // ragged shaded lower lip to each course, and stray strands sticking out
    for (let c = 0; c < 4; c++) for (let x = 0; x < N; x++) {
      const tone = 200 + R() * 44, hue = (R() - .5) * .08, y0 = c * 16, lip = 13 + Math.floor(R() * 3);
      for (let yy = 0; yy < 16; yy++) { let v = tone + (R() - .5) * 10; if (yy === 0) v += 12; else if (yy >= lip) v -= 46 + (yy - lip) * 10; else if (yy === lip - 1) v -= 18; V[I(x, y0 + yy)] = v; Hu[I(x, y0 + yy)] = hue; }
    }
    for (let k = 0; k < 70; k++) { const x = Math.floor(R() * N), y0 = Math.floor(R() * N), l = 3 + R() * 7, d = R() < .5 ? -30 : 20; for (let y = 0; y < l; y++) V[I(x, y0 + y)] += d; }
    if (WL) for (let c = 0; c < 4; c++) for (let x = 0; x < N; x += 2 + Math.floor(R() * 3)) { // worldlook2: the sunlit ends of the strands along each course's lip, a tuft hanging past it now and then
      const y = c * 16 + 12 + Math.floor(R() * 2); V[I(x, y)] = 268; if (R() < .3) { V[I(x, y + 1)] = 250; V[I(x, y + 2)] = 196; }
    }
  } else if (kind === 'grain') {
    // timber along v (beams, posts, logs): each column a little different, wavy dark grain lines, checks along the grain and knots
    for (let x = 0; x < N; x++) { const t = 210 + Math.sin(x * .9) * 6 + (R() - .5) * 10; for (let y = 0; y < N; y++) V[I(x, y)] = t + (R() - .5) * 5; }
    for (let k = 0; k < 16; k++) {
      const x0 = Math.floor(R() * N), ph = R() * 6.283, a = 1 + R() * 1.5, d = 20 + R() * 24;
      for (let y = 0; y < N; y++) { const x = x0 + Math.round(Math.sin(y / N * 6.283 * 2 + ph) * a); V[I(x, y)] -= d; if (R() < .3) V[I(x + 1, y)] -= d * .4; if (WL && k % 3 === 0) V[I(x - 1, y)] += 16; } // (worldlook2: a sheen beside every third line, as the character's leather)
    }
    for (let k = 0; k < 10; k++) { const x = Math.floor(R() * N), y0 = Math.floor(R() * N), l = 4 + R() * 12; for (let y = 0; y < l; y++) V[I(x, y0 + y)] = 96; }
    for (let k = 0; k < 3; k++) {
      const cx = Math.floor(R() * N), cy = Math.floor(R() * N);
      for (let y = -4; y <= 4; y++) for (let x = -3; x <= 3; x++) { const q = x * x / 7 + y * y / 16; if (q < 1) V[I(cx + x, cy + y)] = q < .3 ? 104 : q < .55 ? 150 : V[I(cx + x, cy + y)] - 24; }
    }
  } else if (kind === 'flute') {
    // a fluted shaft (u round the column): eight flutes to a tile, each a shaded hollow between two lit arrises, faint weathering
    const prof = [252, 242, 226, 208, 196, 194, 206, 230];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) V[I(x, y)] = prof[x & 7] + (R() - .5) * 6;
    for (let k = 0; k < 18; k++) { const cx = R() * N, cy = R() * N, r = 2 + R() * 6, d = 5 + R() * 10; for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) if (x * x + y * y < r * r) V[I(Math.floor(cx + x), Math.floor(cy + y))] -= d * (1 - Math.hypot(x, y) / r); }
    for (let k = 0; k < 4; k++) { let x = R() * N, y = R() * N; for (let i = 0; i < 7; i++) { V[I(Math.floor(x), Math.floor(y))] -= 36; x += (R() - .5) * 1.4; y += 1; } }
  } else if (kind === 'marb') {
    // weathered marble for the column shafts (round 20): nearly even, soft grey patches, streaks washed down by rain, hairline cracks
    for (let i = 0; i < N * N; i++) V[i] = 250 + (R() - .5) * 5;
    for (let k = 0; k < 16; k++) { const cx = R() * N, cy = R() * N, r = 3 + R() * 9, d = 5 + R() * 9; for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) if (x * x + y * y < r * r) V[I(Math.floor(cx + x), Math.floor(cy + y))] -= d * (1 - Math.hypot(x, y) / r); }
    for (let k = 0; k < 10; k++) { const x = Math.floor(R() * N), y0 = Math.floor(R() * N), l = 6 + R() * 20, d = 6 + R() * 8; for (let y = 0; y < l; y++) V[I(x, y0 + y)] -= d * (1 - y / l); }
    for (let k = 0; k < 4; k++) { let x = R() * N, y = R() * N; for (let i = 0; i < 8; i++) { V[I(Math.floor(x), Math.floor(y))] -= 30; x += (R() - .5) * 1.6; y += 1; } }
  }
  // round 33 (Roy: painted pixel textures for stone, roof tiles and wood, in the new V's language): the grey tile is
  // posterized into five painted tones round its mean, the dark steps (mortar, joints, grooves) cool violet, the light
  // steps (bevels, lit edges) warm, so a wall or a roof reads as hand-shaded pixel art under the vertex tint
  const TONE = [.6, .8, .94, 1.03, 1.12], TH = [.7, .87, .985, 1.075], TS = [[.92, .88, 1.04], [.96, .94, 1.02], [1, 1, 1], [1.02, 1.01, .97], [1.04, 1.02, .94]];
  if (WL) { // worldlook: six tones, hue-shifted as pxart.js ramp() shades a sprite: the darks cooler and more violet, the lights warmer
    TONE.splice(0, 5, .5, .7, .86, .97, 1.06, 1.15); TH.splice(0, 4, .62, .8, .93, 1.02, 1.1);
    // (pale stone and plaster keep warm umber darks, never lavender: Roy on the paving, worldpal.js wpToneW)
    TS.splice(0, 5, ...(/^(plas|wash|marb|flute|iso|ash|fld)$/.test(kind) ? [[.9, .8, .7], [.95, .89, .82], [.99, .96, .93], [1, 1, 1], [1.03, 1.01, .95], [1.05, 1.03, .9]]
      : [[.84, .78, 1.08], [.92, .87, 1.05], [.98, .96, 1.01], [1, 1, 1], [1.03, 1.01, .95], [1.06, 1.03, .88]]));
  }
  let mu = 0; for (let i = 0; i < N * N; i++) mu += V[i]; mu /= N * N;
  const ST = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) { const q = V[i] / mu; let k = 0; while (k < TH.length && q > TH[k]) k++; V[i] = Math.min(255, mu * TONE[k]); ST[i] = k; }
  let lin = 0; for (let i = 0; i < N * N; i++) { const s = Math.min(1, Math.max(0, V[i] / 255)); lin += s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; }
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), im = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const v = V[i], h = Hu[i], ts = TS[ST[i]]; im.data[i * 4] = v * (1 + h) * ts[0]; im.data[i * 4 + 1] = v * ts[1]; im.data[i * 4 + 2] = v * (1 - h) * ts[2]; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.userData.mean = lin / (N * N); // the tile's mean brightness (linear): texturize() lifts its tints by it
  return (CTEX[kind] = t);
}
function cmat(kind, solid) {
  const key = solid ? kind + '|s' : kind;
  if (CMAT[key]) return CMAT[key];
  const m = kind === 'glow' ? new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true })
    : new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: toonRamp(), ...(kind === 'flat' ? {} : { map: cityTex(kind) }) });
  // the kit has open shells (roof slopes, plates), so shadows render both sides; 'flat' keeps its own bucket for that.
  // solid: the older props' closed parts dressed by texturize() keep the default (back faces only), as they had before:
  // both sides on a closed round tower shades its own lit face
  if (!solid) m.shadowSide = THREE.DoubleSide;
  m.userData.keep = true; if (kind !== 'glow') m.userData.ctKind = kind; // (TEXARR: one of the kit's tiles, or flat)
  return (CMAT[key] = m);
}
// ---- geometry builder
const _tcol = new Map();
const tcol = (hex) => { let c = _tcol.get(hex); if (!c) { c = new THREE.Color(hex); _tcol.set(hex, c); } return c; };
const hsh = (x, y, z) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return h - Math.floor(h); };
const XF0 = [1, 0, 0, 0, 0];
function gbuf(p, kind) { const m = p._gb || (p._gb = {}); return m[kind] || (m[kind] = { P: [], N: [], U: [], C: [] }); }
// local frame for the builders (and a matching group for ordinary meshes): rotation ry about y, then translate
function frame(p, x = 0, z = 0, ry = 0, y = 0) { p._xf = [Math.cos(ry), Math.sin(ry), x, y, z]; const g = pivot(p.root, x, y, z); g.rotation.y = ry; return g; }
function unframe(p) { p._xf = null; return p.root; }
function newell(P) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}
function projUV(q, n, S, uo) {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]); let u, v;
  if (ay > .75) { u = q[0]; v = -q[2]; } else if (ax > az) { u = -Math.sign(n[0]) * q[2]; v = q[1]; } else { u = Math.sign(n[2]) * q[0]; v = q[1]; }
  return [u / S + (uo ? uo[0] : 0), v / S + (uo ? uo[1] : 0)];
}
// convex polygon (fan). o: n (wanted facing, fixes winding), ns (per-vertex normals), uv (per-vertex), uo (uv offset),
// k (brightness), ao [y0, y1, k0] (darker toward y0), jit (vertex colour noise), tints (per-vertex colours)
function poly(p, kind, P, tint, o = {}) {
  let n = newell(P), ns = o.ns, uv = o.uv, tints = o.tints;
  if (o.n && n[0] * o.n[0] + n[1] * o.n[1] + n[2] * o.n[2] < 0) { P = P.slice().reverse(); n = [-n[0], -n[1], -n[2]]; if (ns) ns = ns.slice().reverse(); if (uv) uv = uv.slice().reverse(); if (tints) tints = tints.slice().reverse(); }
  const S = CTS[kind] || 4, b = gbuf(p, kind), f = p._xf || XF0, [cs, sn, tx, ty, tz] = f;
  const vx = P.map((q, i) => {
    const c = tcol(tints ? tints[i] : tint); let k = o.k ?? 1;
    if (o.ao) k *= lerp(o.ao[2], 1, clamp01((q[1] - o.ao[0]) / (o.ao[1] - o.ao[0])));
    if (o.jit) k *= 1 + (hsh(q[0] * cs + q[2] * sn + tx, q[1] + ty, -q[0] * sn + q[2] * cs + tz) - .5) * o.jit;
    const nn = ns ? ns[i] : n, t = uv ? uv[i] : projUV(q, n, S, o.uo);
    return [q[0] * cs + q[2] * sn + tx, q[1] + ty, -q[0] * sn + q[2] * cs + tz, nn[0] * cs + nn[2] * sn, nn[1], -nn[0] * sn + nn[2] * cs, t[0], t[1], c.r * k, c.g * k, c.b * k];
  });
  for (let i = 1; i + 1 < vx.length; i++) for (const j of [0, i, i + 1]) {
    const v = vx[j]; b.P.push(v[0], v[1], v[2]); b.N.push(v[3], v[4], v[5]); b.U.push(v[6], v[7]); b.C.push(v[8], v[9], v[10]);
  }
}
// planar grid of quads: A origin, B = A + eu, D = A + ev
function grid(p, kind, A, B, D, nu, nv, tint, o) {
  const eu = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], ev = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
  const at = (i, j) => [A[0] + eu[0] * i / nu + ev[0] * j / nv, A[1] + eu[1] * i / nu + ev[1] * j / nv, A[2] + eu[2] * i / nu + ev[2] * j / nv];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) poly(p, kind, [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], tint, o);
}
const BOXF = {
  pz: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], nz: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  px: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], nx: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
  py: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], ny: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
};
// box centred at (x, y, z); o.skip lists faces to leave out (default the bottom), o.ry turns it, o.top tints the top,
// o.div / o.divV split the side faces (for smooth vertex-colour weathering), o.f {pz: tint, ...} per-face tints
function sbox(p, kind, w, h, d, tint, x, y, z, o = {}) {
  const skip = o.skip ?? 'ny', ry = o.ry || 0, cr = Math.cos(ry), sr = Math.sin(ry), hx = w / 2, hy = h / 2, hz = d / 2;
  const P = (q) => { const lx = q[0] * hx, lz = q[2] * hz; return [x + lx * cr + lz * sr, y + q[1] * hy, z - lx * sr + lz * cr]; };
  for (const k in BOXF) {
    if (skip.includes(k)) continue;
    const [A, B, , D] = BOXF[k].map(P), side = k[1] !== 'y';
    const t = (o.f && o.f[k]) || (k === 'py' && o.top) || tint;
    const nu = side && o.div ? Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[2] - A[2]) / o.div)) : 1, nv = side ? o.divV || 1 : 1;
    grid(p, kind, A, B, D, nu, nv, t, o);
  }
}
// vertical rectangle facing (nx, nz) centred at (x, y, z)
function frect(p, kind, x, y, z, nx, nz, w, h, tint, o) {
  const tx = nz * w / 2, tz = -nx * w / 2;
  poly(p, kind, [[x - tx, y - h / 2, z - tz], [x + tx, y - h / 2, z + tz], [x + tx, y + h / 2, z + tz], [x - tx, y + h / 2, z - tz]], tint, { n: [nx, 0, nz], ...o });
}
// radial band (cylinder / frustum / cone side) around (x, z) from y0 (radius r0) to y1 (radius r1); o.seg, o.a0/a1, o.flat
function srad(p, kind, x, z, y0, y1, r0, r1, tint, o = {}) {
  const seg = o.seg || 16, a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, S = CTS[kind] || 4, full = Math.abs(a1 - a0 - TAU) < 1e-6;
  const rep = full ? Math.max(1, Math.round(TAU * (r0 + r1) / 2 / S)) : (a1 - a0) / TAU * TAU * (r0 + r1) / 2 / S;
  const sl = Math.hypot(y1 - y0, r0 - r1), ny = (r0 - r1) / sl, nh = (y1 - y0) / sl, v0 = (o.v0 ?? y0) / S, v1 = v0 + sl / S;
  for (let i = 0; i < seg; i++) {
    const t0 = a0 + (a1 - a0) * i / seg, t1 = a0 + (a1 - a0) * (i + 1) / seg, tm = (t0 + t1) / 2;
    const u0 = i / seg * rep, u1 = (i + 1) / seg * rep;
    const sg = o.inner ? -1 : 1, N = (t) => (o.flat ? [Math.cos(tm) * nh * sg, ny * sg, Math.sin(tm) * nh * sg] : [Math.cos(t) * nh * sg, ny * sg, Math.sin(t) * nh * sg]);
    const pt = (t, r, y) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
    if (r1 < 1e-4) poly(p, kind, [pt(t1, r0, y0), pt(t0, r0, y0), [x, y1, z]], tint, { ...o, n: N(tm), ns: [N(t1), N(t0), N(tm)], uv: [[-u1, v0], [-u0, v0], [-(u0 + u1) / 2, v1]] });
    else poly(p, kind, [pt(t1, r0, y0), pt(t0, r0, y0), pt(t0, r1, y1), pt(t1, r1, y1)], tint, { ...o, n: N(tm), ns: [N(t1), N(t0), N(t0), N(t1)], uv: [[-u1, v0], [-u0, v0], [-u0, v1], [-u1, v1]] });
  }
}
// flat annulus (or disc when rIn = 0) at height y, facing up (o.down: facing down)
function sann(p, kind, x, z, y, rIn, rOut, tint, o = {}) {
  const seg = o.seg || 16, a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, up = o.down ? [0, -1, 0] : [0, 1, 0];
  for (let i = 0; i < seg; i++) {
    const t0 = a0 + (a1 - a0) * i / seg, t1 = a0 + (a1 - a0) * (i + 1) / seg, pt = (t, r) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
    poly(p, kind, rIn > 0 ? [pt(t0, rIn), pt(t1, rIn), pt(t1, rOut), pt(t0, rOut)] : [[x, y, z], pt(t1, rOut), pt(t0, rOut)], tint, { ...o, n: up });
  }
}
// gable roof: ridge along local x (length L), eaves at z = ±D/2 at height y, ridge at y + RH; o.ry turns it about (x, z);
// o.half draws one slope only (the +z one); o.edge colours the eave and verge edges; o.ridge colours the ridge cap
function sgable(p, kind, L, D, RH, tint, x, y, z, o = {}) {
  const ry = o.ry || 0, cr = Math.cos(ry), sr = Math.sin(ry), th = o.th ?? .2, hl = L / 2, hd = D / 2, sl = Math.hypot(hd, RH), S = CTS[kind];
  const P = (lx, ly, lz) => [x + lx * cr + lz * sr, y + ly, z - lx * sr + lz * cr], Nv = (nx, ny, nz) => [nx * cr + nz * sr, ny, -nx * sr + nz * cr];
  const edge = o.edge || CC.tileD, uo = o.uo || [0, 0];
  for (const s of o.half ? [1] : [-1, 1]) {
    const A = P(-hl * s, 0, s * hd), B = P(hl * s, 0, s * hd), C = P(hl * s, RH, 0), Dd = P(-hl * s, RH, 0);
    poly(p, kind, [A, B, C, Dd], tint, { n: Nv(0, hd, s * RH), uv: [[-hl / S + uo[0], uo[1]], [hl / S + uo[0], uo[1]], [hl / S + uo[0], sl / S + uo[1]], [-hl / S + uo[0], sl / S + uo[1]]], ao: o.ao });
    poly(p, 'flat', [P(-hl, -th, s * hd), P(hl, -th, s * hd), P(hl, 0, s * hd), P(-hl, 0, s * hd)], edge, { n: Nv(0, 0, s) });
    for (const e of [-1, 1]) poly(p, 'flat', [P(e * hl, -th, s * hd), P(e * hl, 0, s * hd), P(e * hl, RH, 0), P(e * hl, RH - th, 0)], edge, { n: Nv(e, 0, 0) });
    if (WORLDLOOK.on && kind === 'tile' && hd >= 1 && o.ribs !== false) { // worldlook5 (Roy 19.11, architectural detail): modelled cover
      // tiles down the slope over the pan tiles' joints, one every .75 m, plain (they catch the light and the outline), each one's dark
      // round mouth at the eave
      const n = Math.max(2, Math.round(L / .75)), w = .09, hh = .085, oy = hh * hd / sl, oz = hh * s * RH / sl;
      for (let i = 0; i < n; i++) {
        const u = -hl + (i + .5) * L / n, E = [u, 0, s * hd], T = [u, RH, 0];
        for (const e of [-1, 1]) poly(p, 'flat', [P(E[0] + e * w, .01, E[2]), P(T[0] + e * w, RH + .01, 0), P(T[0], RH + oy, oz), P(E[0], oy, E[2] + oz)], tint, { n: Nv(e * .7, hd / sl, s * RH / sl), k: e > 0 ? .8 : 1.14 });
        poly(p, 'flat', [P(E[0] - w, .01, E[2]), P(E[0] + w, .01, E[2]), P(E[0], oy, E[2] + oz)], '#3a1c10', { n: Nv(0, 0, s) });
      }
    }
  }
  if (o.ridge !== false) sbox(p, 'flat', L + .06, .2, .36, o.ridge || edge, ...P(0, RH + .02, 0), { ry, skip: 'ny' });
  if (WORLDLOOK.on && o.ridge !== false && kind === 'tile' && hd >= 1) for (let i = 0, n = Math.max(1, Math.round(L / .9)); i <= n; i++) sbox(p, 'flat', .14, .26, .44, o.ridge || edge, ...P(-hl + i * L / n, RH + .01, 0), { ry, skip: 'ny' }); // worldlook5: the ridge tiles' collars
}
// hipped roof: like sgable but the ends slope too (L >= D); o.ry turns it
function ship(p, kind, L, D, RH, tint, x, y, z, o = {}) {
  const ry = o.ry || 0, cr = Math.cos(ry), sr = Math.sin(ry), th = o.th ?? .2, hl = L / 2, hd = D / 2, rl = Math.max(0, hl - hd), S = CTS[kind];
  const P = (lx, ly, lz) => [x + lx * cr + lz * sr, y + ly, z - lx * sr + lz * cr], Nv = (nx, ny, nz) => [nx * cr + nz * sr, ny, -nx * sr + nz * cr];
  const sl = Math.hypot(hd, RH), edge = o.edge || CC.tileD;
  for (const s of [-1, 1]) {
    poly(p, kind, [P(-hl * s, 0, s * hd), P(hl * s, 0, s * hd), P(rl * s, RH, 0), P(-rl * s, RH, 0)], tint, { n: Nv(0, hd, s * RH), uv: [[-hl / S, 0], [hl / S, 0], [rl / S, sl / S], [-rl / S, sl / S]] });
    poly(p, kind, [P(s * hl, 0, s * hd), P(s * hl, 0, -s * hd), P(s * rl, RH, 0)], tint, { n: Nv(s * hd, hl - rl, 0), uv: [[-hd / S, 0], [hd / S, 0], [0, Math.hypot(hl - rl, RH) / S]] });
    poly(p, 'flat', [P(-hl, -th, s * hd), P(hl, -th, s * hd), P(hl, 0, s * hd), P(-hl, 0, s * hd)], edge, { n: Nv(0, 0, s) });
    poly(p, 'flat', [P(s * hl, -th, -hd), P(s * hl, -th, hd), P(s * hl, 0, hd), P(s * hl, 0, -hd)], edge, { n: Nv(s, 0, 0) });
  }
  if (rl > 0) sbox(p, 'flat', rl * 2 + .1, .2, .34, o.ridge || edge, ...P(0, RH + .02, 0), { ry, skip: 'ny' });
  if (WORLDLOOK.on) for (const s of [-1, 1]) for (const t of [-1, 1]) { // worldlook4 (Roy 19.11, architectural detail): a cap of ridge tiles down each hip
    const dx = s * (rl - hl), dz = -t * hd, l = Math.hypot(dx, dz), qx = -dz / l * .1, qz = dx / l * .1;
    poly(p, 'flat', [P(s * hl + qx, .05, t * hd + qz), P(s * hl - qx, .05, t * hd - qz), P(s * rl - qx, RH + .06, -qz), P(s * rl + qx, RH + .06, qz)], o.ridge || edge, { n: Nv(s * hl, 2, t * hd) });
  }
}
// square pyramid roof (half-width hw, height h) with eave edges
function spyr(p, kind, hw, h, tint, x, y, z, o = {}) {
  const S = CTS[kind], sl = Math.hypot(hw, h), edge = o.edge || CC.slateD, th = o.th ?? .18;
  const C = [[-hw, hw], [hw, hw], [hw, -hw], [-hw, -hw]];
  for (let i = 0; i < 4; i++) {
    const a = C[i], b = C[(i + 1) % 4], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    poly(p, kind, [[x + a[0], y, z + a[1]], [x + b[0], y, z + b[1]], [x, y + h, z]], tint, { n: [mx * h, hw * hw / hw, mz * h], uv: [[-hw / S, 0], [hw / S, 0], [0, sl / S]] });
    poly(p, 'flat', [[x + a[0], y - th, z + a[1]], [x + b[0], y - th, z + b[1]], [x + b[0], y, z + b[1]], [x + a[0], y, z + a[1]]], edge, { n: [mx, 0, mz] });
    const l = Math.hypot(a[0], a[1]), px = -a[1] / l * .08, pz = a[0] / l * .08;
    poly(p, 'flat', [[x + a[0] + px, y + .05, z + a[1] + pz], [x + a[0] - px, y + .05, z + a[1] - pz], [x - px, y + h + .05, z - pz], [x + px, y + h + .05, z + pz]], edge, { n: [a[0], 2, a[1]] });
  }
}
// wall face with a round-headed opening: face plane z = zf (facing dir = ±1 along z), spanning x0..x1, y0..y1; opening
// of radius r centred on x = cx with its springing at ys. Returns nothing; the opening itself stays empty.
function archFace(p, kind, x0, x1, y0, y1, zf, cx, r, ys, tint, dir = 1, o = {}) {
  const n = [0, 0, dir], seg = o.seg || 10;
  poly(p, kind, [[x0, y0, zf], [cx - r, y0, zf], [cx - r, y1, zf], [x0, y1, zf]], tint, { ...o, n });
  poly(p, kind, [[cx + r, y0, zf], [x1, y0, zf], [x1, y1, zf], [cx + r, y1, zf]], tint, { ...o, n });
  for (let i = 0; i < seg; i++) {
    const t0 = Math.PI * (1 - i / seg), t1 = Math.PI * (1 - (i + 1) / seg);
    const a = [cx + Math.cos(t0) * r, ys + Math.sin(t0) * r, zf], b = [cx + Math.cos(t1) * r, ys + Math.sin(t1) * r, zf];
    poly(p, kind, [a, b, [b[0], y1, zf], [a[0], y1, zf]], tint, { ...o, n });
  }
}
// barrel vault under a round arch (from z0 to z1) plus the two jambs down to y0
function archVault(p, kind, cx, r, ys, y0, z0, z1, tint, o = {}) {
  const seg = o.seg || 10;
  for (let i = 0; i < seg; i++) {
    const t0 = Math.PI * i / seg, t1 = Math.PI * (i + 1) / seg, tm = (t0 + t1) / 2;
    const a = (t, z) => [cx + Math.cos(t) * r, ys + Math.sin(t) * r, z];
    poly(p, kind, [a(t0, z0), a(t1, z0), a(t1, z1), a(t0, z1)], tint, { ...o, n: [-Math.cos(tm), -Math.sin(tm), 0] });
  }
  for (const s of [-1, 1]) poly(p, kind, [[cx + s * r, y0, z0], [cx + s * r, ys, z0], [cx + s * r, ys, z1], [cx + s * r, y0, z1]], tint, { ...o, n: [-s, 0, 0] });
}
// voussoir ring around an arch on a face, alternating tints, with a keystone
function voussoirs(p, cx, r, ys, zf, dir, w, tints, seg = 9) {
  for (let i = 0; i < seg; i++) {
    const t0 = Math.PI * i / seg, t1 = Math.PI * (i + 1) / seg, z = zf + dir * .03;
    const pt = (t, rr) => [cx + Math.cos(t) * rr, ys + Math.sin(t) * rr, z];
    poly(p, 'ash', [pt(t0, r), pt(t1, r), pt(t1, r + w), pt(t0, r + w)], tints[i % tints.length], { n: [0, 0, dir] });
  }
  sbox(p, 'ash', .5, w + .25, .24, tints[0], cx, ys + r + w / 2, zf + dir * .1, { k: 1.06 });
}
function flushGB(p) {
  for (const [kind, b] of Object.entries(p._gb || {})) {
    if (!b.P.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.C, 3));
    const m = new THREE.Mesh(g, cmat(kind)); m.castShadow = kind !== 'glow'; m.receiveShadow = true; p.root.add(m);
  }
  p._gb = null; p._xf = null;
  return p;
}
function cdone(p) { flushGB(p); return done(p); }

// ---- the older props in the kit's textures (round 20)
// Roy: some buildings look good and some are completely smooth. texturize(p, map, o) dresses the plain parts of an older prop
// in the textures above before it bakes: every static toon mesh under p.root in a flat colour that map names ({ '#rrggbb':
// kind } or { '#rrggbb': [kind, k, round] }: k a brightness, round the kind for its cylinders) and at least o.min metres
// across (default .45) gets that kind's tile, tinted with its colour (lifted by the tile's mean, so the building keeps its
// tone), with the kit's light colour noise (o.jit) and a little shade toward the ground (o.ao [y0, y1, k0]). UVs are in
// metres (CTS), so a block, a board or a tile keeps one size on every prop: boxes map along their own axes (courses level, timber grain along a beam, roof courses
// along the eaves), cylinders and cones round their axis, other shapes by their face's facing (roofs down the slope). The
// parts then bake per kind into shared materials, so a whole cluster of houses adds a draw call per kind.
const ROOFK = new Set(['tile', 'slate', 'thatch']);
const _tw = new THREE.Vector3(), _tl = new THREE.Vector3(), _tc = new THREE.Color();
export function texturize(p, map, o = {}) {
  const root = p.root; root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4(), want = new Map();
  for (const [h, v] of Object.entries(map)) want.set(tcol(h).getHex(), Array.isArray(v) ? v : [v, 1]);
  const ao = o.ao || [0, 1.6, .84], jit = o.jit ?? .14, min = o.min ?? .45, list = [];
  (function walk(g) { for (const c of g.children) { if (c.userData.dynamic || c.userData.outline || c.isLight) continue; if (c.isMesh && !c.isInstancedMesh && !c.isSkinnedMesh) list.push(c); walk(c); } })(root);
  const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  for (const m of list) {
    const mt = m.material;
    if (Array.isArray(mt) || !mt.isMeshToonMaterial || mt.map || mt.transparent || mt.vertexColors || mt.userData.keep || (mt.emissive && mt.emissive.getHex())) continue;
    const e = want.get(mt.color.getHex()); if (!e) continue;
    const src = m.geometry, ty = src.type, pr = src.parameters || {}, cylish = /Cylinder|Cone/.test(ty) && (pr.radialSegments || 0) >= 6, isBox = ty === 'BoxGeometry';
    const kind = (cylish && e[2]) || e[0], kk = e[1] ?? 1, S = CTS[kind] || 3, roofK = ROOFK.has(kind);
    M.multiplyMatrices(inv, m.matrixWorld);
    const A = [0, 1, 2].map((i) => new THREE.Vector3().setFromMatrixColumn(M, i)), L = A.map((a) => a.length() || 1e-6); A.forEach((a) => a.normalize());
    src.boundingBox || src.computeBoundingBox();
    const bb = src.boundingBox, dims = [(bb.max.x - bb.min.x) * L[0], (bb.max.y - bb.min.y) * L[1], (bb.max.z - bb.min.z) * L[2]];
    if (Math.max(...dims) < min) continue;
    const g = src.index ? src.toNonIndexed() : src.clone(), P = g.attributes.position, n = P.count - P.count % 3;
    const uv = new Float32Array(P.count * 2), col = new Float32Array(P.count * 3);
    const nRep = cylish ? Math.max(1, Math.round(2 * Math.PI * Math.max(pr.radiusTop ?? pr.radius ?? 0, pr.radiusBottom ?? 0) * (L[0] + L[2]) / 2 / S)) : 1;
    const base = kk * Math.min(1.18, Math.max(1, .94 / (cityTex(kind).userData.mean || .9)));
    _tc.copy(mt.color);
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) q[k].fromBufferAttribute(P, t + k).applyMatrix4(M);
      fn.crossVectors(e1.subVectors(q[1], q[0]), e2.subVectors(q[2], q[0])); if (fn.lengthSq() < 1e-12) continue; fn.normalize();
      const U = [0, 0, 0], W = [0, 0, 0];
      if (isBox) { // along the box's own axes: v the more upright one (the longer one for timber), never mirrored
        let a = 0; for (let i = 1; i < 3; i++) if (Math.abs(fn.dot(A[i])) > Math.abs(fn.dot(A[a]))) a = i;
        let [i, j] = [0, 1, 2].filter((x) => x !== a);
        const up = Math.abs(A[i].y) - Math.abs(A[j].y);
        if (kind === 'grain' ? dims[i] > dims[j] : Math.abs(up) > .05 ? up > 0 : dims[i] > dims[j]) [i, j] = [j, i]; // j is v
        const av = _tw.copy(A[j]); if (av.y < -1e-3) av.negate();
        const au = _tl.crossVectors(av, fn); if (au.dot(A[i]) < 0) au.copy(A[i]).negate(); else au.copy(A[i]);
        for (let k = 0; k < 3; k++) { U[k] = q[k].dot(au) / S; W[k] = q[k].dot(av) / S; }
      } else if (cylish && Math.abs(fn.dot(A[1])) < .8) { // round the axis, whole repeats so no seam shows
        for (let k = 0; k < 3; k++) { _tl.fromBufferAttribute(P, t + k); U[k] = (Math.atan2(_tl.x, _tl.z) / (2 * Math.PI) + .5) * nRep; W[k] = q[k].dot(A[1]) / S; }
        const tip = [0, 1, 2].map((k) => Math.hypot(P.getX(t + k), P.getZ(t + k)) < 1e-4), U2 = U.filter((u, k) => !tip[k]);
        const hi = Math.max(...U2); for (let k = 0; k < 3; k++) if (hi - U[k] > nRep / 2) U[k] += nRep;
        for (let k = 0; k < 3; k++) if (tip[k] && U2.length) U[k] = U2.reduce((s, u) => s + (hi - u > nRep / 2 ? u + nRep : u), 0) / U2.length; // a cone's tip: between its neighbours
      } else if (roofK && fn.y > .15 && fn.y < .985) { // a roof face: courses along the eaves, v up the slope
        const h = Math.hypot(fn.x, fn.z), hx = fn.x / h, hz = fn.z / h;
        for (let k = 0; k < 3; k++) { U[k] = (q[k].x * -hz + q[k].z * hx) / S; W[k] = -(q[k].x * hx + q[k].z * hz) / fn.y / S; }
      } else for (let k = 0; k < 3; k++) { const r = projUV([q[k].x, q[k].y, q[k].z], [fn.x, fn.y, fn.z], S); U[k] = r[0]; W[k] = r[1]; }
      for (let k = 0; k < 3; k++) {
        const v = q[k], kv = base * lerp(ao[2], 1, clamp01((v.y - ao[0]) / (ao[1] - ao[0]))) * (1 + (hsh(v.x * .9, v.y * .9, v.z * .9) - .5) * jit);
        uv[(t + k) * 2] = U[k]; uv[(t + k) * 2 + 1] = W[k];
        col[(t + k) * 3] = _tc.r * kv; col[(t + k) * 3 + 1] = _tc.g * kv; col[(t + k) * 3 + 2] = _tc.b * kv;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    m.geometry = g; m.material = cmat(kind, true);
  }
  return p;
}

// ---- shared city details
// climbing ivy patch on a face that looks along (nx, nz)
function ivy(p, cx, y0, cz, nx, nz, h, R, w = 1) {
  const tx = nz, tz = -nx, n = Math.round(5 + h * 3.2), G = [CC.ivy, CC.ivy2, '#62944a', CC.ivy];
  let u = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n, y = y0 + t * h + R() * .2, du = u + (R() - .5) * w * (1.1 - t * .7), s = .2 + R() * .2 * (1.2 - t), d = .03 + i * .002;
    const x = cx + tx * du + nx * d, z = cz + tz * du + nz * d;
    poly(p, 'flat', [[x - tx * s, y, z - tz * s], [x, y - s * .9, z], [x + tx * s, y, z + tz * s], [x, y + s * .9, z]], G[Math.floor(R() * 4)], { n: [nx, 0, nz] });
    u += (R() - .5) * .2;
  }
}
// arrow slit with a dressed-stone surround on a face looking along (nx, nz)
function slit(p, x, y, z, nx, nz, h = 1.0) {
  frect(p, 'ash', x + nx * .02, y, z + nz * .02, nx, nz, .5, h + .3, CC.cap, { k: 1.02 });
  frect(p, 'flat', x + nx * .04, y, z + nz * .04, nx, nz, .14, h, CC.glass);
}
// small triangular pennant at (x, y, z) flying toward local +x of angle ry, static, both sides
function pennant(p, x, y, z, color, len = 1.5, ry = -.6) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (lx, ly) => [x + lx * c, y + ly, z - lx * s];
  for (const d of [1, -1]) {
    poly(p, 'flat', [P(0, -.32), P(len, -.05), P(0, .32)], color, { n: [s * d, 0, c * d] });
    poly(p, 'flat', [P(.02, .05), P(len * .55, -.02), P(.02, .2)], CC.gold, { n: [s * d, 0, c * d], k: 1 });
  }
}
// finial on a roof apex: bronze knob, spike and a pennant
function finial(p, par, x, y, z, color) {
  tcyl(par, .05, .12, .4, CC.bronze, x, y + .15, z, 5);
  ball(par, .14, CC.gold, x, y + .42, z, 0);
  cyl(par, .035, 1.7, CC.iron, x, y + 1.2, z, 4);
  if (color) pennant(p, x, y + 1.75, z, color, 1.5);
}
// a vertical octagon / disc in a plane looking along (nx, nz)
function vdisc(p, x, y, z, nx, nz, rad, tint, n = 8, o = {}) {
  const tx = nz, tz = -nx, P = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU; P.push([x + tx * Math.cos(a) * rad, y + Math.sin(a) * rad, z + tz * Math.cos(a) * rad]); }
  poly(p, 'flat', P, tint, { n: [nx, 0, nz], ...o });
}
// emblem in gold on a plane looking along (nx, nz): 0 sun, 1 owl eyes, 2 trident, 3 star
function emblem(p, x, y, z, nx, nz, s, kind = 0, col = CC.gold) {
  const tx = nz, tz = -nx, P = (u, v) => [x + tx * u * s, y + v * s, z + tz * u * s], o = { n: [nx, 0, nz] };
  if (kind === 0) {
    vdisc(p, x, y, z, nx, nz, .26 * s, col, 8);
    for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * TAU, c = Math.cos(a), sn = Math.sin(a), q = Math.cos(a + HP) * .07, w = Math.sin(a + HP) * .07; poly(p, 'flat', [P(c * .3 + q, sn * .3 + w), P(c * .52, sn * .52), P(c * .3 - q, sn * .3 - w)], col, o); }
  } else if (kind === 1) {
    for (const u of [-.2, .2]) { vdisc(p, x + tx * u * s, y + .05 * s, z + tz * u * s, nx, nz, .17 * s, col, 8); vdisc(p, x + tx * u * s + nx * .005, y + .05 * s, z + tz * u * s + nz * .005, nx, nz, .07 * s, CC.dark || '#120e0c', 6); }
    poly(p, 'flat', [P(-.08, -.12), P(.08, -.12), P(0, -.3)], col, o);
    poly(p, 'flat', [P(-.38, .3), P(-.2, .22), P(-.36, .5)], col, o); poly(p, 'flat', [P(.2, .22), P(.38, .3), P(.36, .5)], col, o);
  } else if (kind === 2) {
    poly(p, 'flat', [P(-.04, -.5), P(.04, -.5), P(.04, .3), P(-.04, .3)], col, o);
    poly(p, 'flat', [P(-.3, .05), P(.3, .05), P(.3, .13), P(-.3, .13)], col, o);
    for (const u of [-.27, 0, .27]) poly(p, 'flat', [P(u - .045, .1), P(u + .045, .1), P(u, .5)], col, o);
  } else {
    for (let i = 0; i < 5; i++) { const a = HP + i / 5 * TAU, b = a + TAU / 10, c2 = a - TAU / 10; poly(p, 'flat', [P(Math.cos(c2) * .17, Math.sin(c2) * .17), P(Math.cos(a) * .48, Math.sin(a) * .48), P(Math.cos(b) * .17, Math.sin(b) * .17)], col, o); }
    vdisc(p, x, y, z, nx, nz, .18 * s, col, 5, { k: 1 });
  }
}
// heraldic shield (top at y + .55 s) on a plane looking along (nx, nz)
function shield(p, x, y, z, nx, nz, s, color, em = 0) {
  const tx = nz, tz = -nx, P = (u, v, d) => [x + tx * u * s + nx * d, y + v * s, z + tz * u * s + nz * d], o = { n: [nx, 0, nz] };
  poly(p, 'flat', [P(-.62, .62, 0), P(.62, .62, 0), P(.62, -.12, 0), P(0, -.74, 0), P(-.62, -.12, 0)], CC.gold, o);
  poly(p, 'flat', [P(-.52, .52, .02), P(.52, .52, .02), P(.52, -.1, .02), P(0, -.6, .02), P(-.52, -.1, .02)], color, o);
  emblem(p, x + nx * .04, y + .02 * s, z + nz * .04, nx, nz, s * .85, em);
}
// long hanging banner: rod at yTop, cloth h long with a swallow tail, gold band and emblem; looks along (nx, nz)
function banner(p, x, yTop, z, nx, nz, w, h, color, em = 0, back = false) {
  const tx = nz, tz = -nx, P = (u, v, d = 0) => [x + tx * u + nx * d, yTop + v, z + tz * u + nz * d], o = { n: [nx, 0, nz] };
  const shape = [P(-w / 2, 0), P(w / 2, 0), P(w / 2, -h), P(0, -h + Math.min(.6, w * .45)), P(-w / 2, -h)];
  poly(p, 'flat', shape, color, { ...o, tints: [color, color, color, color, color], ao: [yTop - h, yTop - h * .3, .8] });
  if (back) poly(p, 'flat', shape, color, { n: [-nx, 0, -nz], k: .8 });
  poly(p, 'flat', [P(-w / 2, -.28, .01), P(w / 2, -.28, .01), P(w / 2, -.4, .01), P(-w / 2, -.4, .01)], CC.gold, o);
  poly(p, 'flat', [P(-w / 2, -h + .55, .01), P(w / 2, -h + .55, .01), P(w / 2, -h + .45, .01), P(-w / 2, -h + .45, .01)], CC.gold, o);
  emblem(p, x + nx * .02, yTop - h * .42, z + nz * .02, nx, nz, w * .7, em);
  sbox(p, 'flat', w + .35, .09, .09, CC.bronze, x + nx * .02, yTop + .03, z + nz * .02, { ry: Math.atan2(nx, nz), skip: '' });
}

// ---- curtain wall run along local x (-L/2..L/2), outer face +z, walkway at h
function curtain(p, L, o = {}) {
  const H = o.h ?? 6.5, T = (o.t ?? 2.4) / 2, foot = o.foot ?? 4, R = o.R || rng(1), hl = L / 2, W = o.tint || CC.wall, BT = T + .55, BH = 1.7;
  // footing and battered plinth (talus) on the outside, a low ledge on the inside
  sbox(p, 'rub', L, foot, BT + T + .15, CC.rub, 0, -foot / 2, (BT - T - .15) / 2, { skip: 'ny py', k: .9 });
  poly(p, 'ash', [[-hl, 0, BT], [hl, 0, BT], [hl, BH, T], [-hl, BH, T]], W, { n: [0, .3, 1], k: .86, ao: [0, BH, .82], jit: .1 });
  for (const s of [-1, 1]) poly(p, 'ash', [[s * hl, 0, T], [s * hl, 0, BT], [s * hl, BH, T]], W, { n: [s, 0, 0], k: .8 });
  sbox(p, 'rub', L, .5, .3, CC.rub, 0, .25, -T - .15, { k: .95 });
  // the wall itself, weathered toward the ground; walkway on top
  sbox(p, 'ash', L, H, T * 2, W, 0, H / 2, 0, { div: 2.4, divV: 2, jit: .16, ao: [0, 4.5, .76], top: CC.walk });
  // corbel table carrying the overhanging outer parapet, merlons with arrow slits
  const nc = Math.max(2, Math.round(L / (o.cstep || 1.15)));
  for (let i = 0; i < nc; i++) sbox(p, 'ash', .34, .5, .24, CC.wall2, -hl + (i + .5) * L / nc, H - .6, T + .12, { skip: 'ny nz', top: CC.cap });
  const PZ0 = T - .45, PZ1 = T + .24, PH0 = H - .35, PH1 = H + .95;
  sbox(p, 'ash', L, PH1 - PH0, PZ1 - PZ0, W, 0, (PH0 + PH1) / 2, (PZ0 + PZ1) / 2, { top: CC.cap, jit: .1, div: 3 });
  const nm = Math.max(2, Math.round(L / 1.85)), mw = Math.min(1.0, L / nm * .55);
  for (let i = 0; i < nm; i++) {
    const mx = -hl + (i + .5) * L / nm;
    sbox(p, 'ash', mw, .95, PZ1 - PZ0 - .04, W, mx, PH1 + .475, (PZ0 + PZ1) / 2, { top: CC.cap });
    if (i % 2 === 0) frect(p, 'flat', mx, PH1 + .45, PZ1 - .01, 0, 1, .13, .55, CC.glass);
  }
  sbox(p, 'ash', L, .45, .28, W, 0, H + .225, -T + .14, { top: CC.cap });
  for (let x = -hl + 1.2; x < hl - .6; x += 2.4) frect(p, 'flat', x, H - 2.3, -T - .01, 0, -1, .2, .2, '#4a443c');
  if (o.extras === false) return;
  // a buttress or a drain spout with its stain, ivy and moss low on the outside
  if (L >= 8 && R() < .55) {
    const bx = (R() - .5) * (L - 6);
    sbox(p, 'ash', 1.3, 3.4, 1.05, W, bx, 1.7, T + .52, { skip: 'ny nz', top: CC.cap, ao: [0, 3, .8], k: .97 });
    sbox(p, 'ash', 1.05, 1.9, .55, W, bx, 4.35, T + .27, { skip: 'ny nz', top: CC.cap, k: .97 });
  } else if (L >= 5) {
    const dx = (R() - .5) * (L - 4);
    sbox(p, 'flat', .3, .26, .75, CC.cap, dx, H - 1.4, T + .37);
    frect(p, 'ash', dx, (H - 1.55 + BH) / 2, T + .015, 0, 1, .46, H - 1.55 - BH, W, { k: .7, tints: [W, W, CC.wall2, CC.wall2] });
  }
  const ni = 1 + Math.floor(R() * 2.4);
  for (let i = 0; i < ni; i++) ivy(p, (R() - .5) * (L - 2), BH - .15, T, 0, 1, 1.2 + R() * 2.8, R, .8 + R() * .7);
  for (let k = 0; k < 3; k++) {
    const mx = (R() - .5) * (L - 1.5), w = .6 + R() * 1.1, y0 = R() * .5, y1 = y0 + .4 + R() * .7, zA = BT - .55 * y0 / BH + .02, zB = BT - .55 * y1 / BH + .02;
    poly(p, 'flat', [[mx - w / 2, y0, zA], [mx + w / 2, y0, zA], [mx + w * .3, y1, zB], [mx - w * .35, y1, zB]], k % 2 ? CC.moss : CC.ivy, { n: [0, .3, 1] });
  }
}

// ---- round tower around the local origin: footing, talus, string course, corbelled parapet and either a bell-cast
// cone roof (o.roof 'tile' | 'slate') or a crenellated top. Ordinary meshes go into `par`.
function roundTower(p, par, o = {}) {
  const r = o.r ?? 3.2, seg = o.seg ?? 16, foot = o.foot ?? 4, top = o.top ?? 9.0, W = o.tint || CC.wall, R = o.R || rng(1);
  const A = { seg, a0: Math.PI / seg, a1: Math.PI / seg + TAU }, rf = r * Math.cos(Math.PI / seg);
  srad(p, 'rub', 0, 0, -foot, 0, r + .55, r + .55, CC.rub, { ...A, k: .9 });
  srad(p, 'ash', 0, 0, 0, 1.7, r + .55, r, W, { ...A, k: .86, ao: [0, 1.7, .82], jit: .1 });
  srad(p, 'ash', 0, 0, 1.7, top, r, r, W, { ...A, jit: .14, ao: [1.7, 5.5, .8] });
  const sc = o.sc ?? Math.round(top * .55 * 2) / 2;
  srad(p, 'ash', 0, 0, sc, sc + .24, r + .13, r + .13, CC.cap, A); sann(p, 'ash', 0, 0, sc + .24, r - .05, r + .13, CC.cap, A);
  for (let i = 0; i < seg; i++) { const a = i / seg * TAU; sbox(p, 'ash', .38, .55, .3, CC.wall2, Math.cos(a) * (rf + .12), top - .27, Math.sin(a) * (rf + .12), { ry: Math.atan2(Math.cos(a), Math.sin(a)), skip: 'ny nz', top: CC.cap }); }
  const pr = r + .3, ph = o.ph ?? 1.2;
  srad(p, 'ash', 0, 0, top, top + ph, pr, pr, W, { ...A, jit: .1 });
  sann(p, 'ash', 0, 0, top + ph, pr - .55, pr, CC.cap, A);
  // arrow slits (o.slits: list of [angle index, y]), door on the city side
  for (const [i, y] of o.slits || [[1, 3.2], [3, 5.6], [5, 3.6], [7, 6.4], [9, 3.0], [11, 5.8], [13, 3.4], [15, 6.6]]) {
    const a = i / seg * TAU; if (y < top - 1) slit(p, Math.cos(a) * rf, y, Math.sin(a) * rf, Math.cos(a), Math.sin(a));
  }
  if (o.door !== false) {
    const dz = -rf; frect(p, 'ash', 0, 1.35, dz - .02, 0, -1, 1.6, 2.7, CC.cap); frect(p, 'plank', 0, 1.15, dz - .05, 0, -1, 1.1, 2.2, CC.wood);
    sbox(p, 'ash', 1.9, .3, .3, CC.cap, 0, 2.6, dz - .1, { k: 1.04 }); sbox(p, 'rub', 1.6, .2, .6, CC.rub, 0, .1, dz - .3);
  }
  if (o.ivy !== false) for (let k = 0; k < 2; k++) { const a = (k ? .35 : .1) * TAU + R() * .3; ivy(p, Math.cos(a) * (rf + .01), 1.6, Math.sin(a) * (rf + .01), Math.cos(a), Math.sin(a), 1.5 + R() * 2.5, R, .9); }
  if (o.roof) {
    const kind = o.roof, tint = o.roofTint || (kind === 'slate' ? CC.slate : CC.tile), edge = kind === 'slate' ? CC.slateD : CC.tileD;
    const y0 = top + ph - .15, er = pr + .42, ch = o.coneH ?? r * 1.9, sk = .95, sl1 = Math.hypot(sk, er - r - .05);
    srad(p, 'flat', 0, 0, y0 - .2, y0, er, er, edge, A);
    srad(p, kind, 0, 0, y0, y0 + sk, er, r + .05, tint, { ...A, ao: [y0, y0 + 1.2, .85] });
    srad(p, kind, 0, 0, y0 + sk, y0 + sk + ch, r + .05, 0, tint, { ...A, v0: y0 + sl1 });
    if (o.dormer) {
      const a = o.dormerA ?? Math.PI / 4, ry = Math.atan2(Math.cos(a), Math.sin(a)), yd = y0 + sk + .35, rc = (r + .05) * (1 - (yd + .9 - y0 - sk) / ch);
      sbox(p, 'ash', .95, 1.0, 1.4, W, Math.cos(a) * (rc - .2), yd + .5, Math.sin(a) * (rc - .2), { ry });
      frect(p, 'flat', Math.cos(a) * (rc + .52), yd + .5, Math.sin(a) * (rc + .52), Math.cos(a), Math.sin(a), .42, .6, CC.glass);
      sgable(p, kind, 1.45, 1.25, .6, tint, Math.cos(a) * (rc - .15), yd + 1.0, Math.sin(a) * (rc - .15), { ry: ry + HP, edge, ridge: edge });
    }
    finial(p, par, 0, y0 + sk + ch - .05, 0, o.color);
  } else {
    // crenellated top: merlons around the parapet, inner face and the floor
    const nm = o.merlons ?? Math.max(8, Math.round(seg * .6));
    for (let i = 0; i < nm; i++) { const a = (i + .5) / nm * TAU; sbox(p, 'ash', Math.min(.85, TAU * pr / nm * .5), .85, .5, W, Math.cos(a) * (pr - .27), top + ph + .42, Math.sin(a) * (pr - .27), { ry: Math.atan2(Math.cos(a), Math.sin(a)), top: CC.cap }); }
    srad(p, 'ash', 0, 0, top + ph, top - .1, pr - .55, pr - .55, CC.wall2, { ...A, k: .8 });
    sann(p, 'ash', 0, 0, top - .1, 0, pr - .55, CC.walk, A);
    if (o.color) { cyl(par, .06, 4.2, CC.woodD, -1.2, top + 2, -1.2, 5); pennant(p, -1.2, top + 3.6, -1.2, o.color, 2.2, -.4); }
  }
}

// ---- square tower around the local origin (half-width hw) with quoins, corbelled crenellations and a slate-roofed turret
function squareTower(p, par, o = {}) {
  const hw = o.hw ?? 3.2, foot = o.foot ?? 4, top = o.top ?? 9.4, W = o.tint || CC.wall, R = o.R || rng(1), bh = 1.7, bw = hw + .5;
  sbox(p, 'rub', bw * 2, foot, bw * 2, CC.rub, 0, -foot / 2, 0, { skip: 'ny py', k: .9 });
  const C = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i < 4; i++) {
    const a = C[i], b = C[(i + 1) % 4];
    poly(p, 'ash', [[a[0] * bw, 0, a[1] * bw], [b[0] * bw, 0, b[1] * bw], [b[0] * hw, bh, b[1] * hw], [a[0] * hw, bh, a[1] * hw]], W, { k: .86, ao: [0, bh, .82], jit: .1 });
  }
  sbox(p, 'ash', hw * 2, top, hw * 2, W, 0, top / 2, 0, { div: 2.2, divV: 2, jit: .15, ao: [0, 5, .78], top: CC.walk });
  // quoins
  for (let k = 0; bh + k * .5 + .5 < top - .7; k++) {
    const y = bh + k * .5 + .25, alt = k % 2;
    for (const [sx, sz] of C) { const a = alt ? 1.0 : .55, b = alt ? .55 : 1.0; sbox(p, 'flat', a, .46, b, CC.cap, sx * (hw + .04 - a / 2), y, sz * (hw + .04 - b / 2), { skip: 'ny ' + (sx > 0 ? 'nx' : 'px') + ' ' + (sz > 0 ? 'nz' : 'pz'), k: .96 + (k * 7 % 5) * .02 }); }
  }
  const sc = Math.round(top * .55 * 2) / 2;
  sbox(p, 'ash', hw * 2 + .28, .24, hw * 2 + .28, CC.cap, 0, sc + .12, 0);
  // corbels, overhanging parapet and merlons
  const ow = hw + .3, ph = 1.15;
  for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const ry = Math.atan2(sx, sz);
    for (let i = 0; i < 5; i++) { const u = -hw + (i + .5) * hw * 2 / 5; sbox(p, 'ash', .38, .55, .3, CC.wall2, sx * (hw + .12) + sz * u, top - .27, sz * (hw + .12) - sx * u, { ry, skip: 'ny nz', top: CC.cap }); }
    sbox(p, 'ash', ow * 2, ph, .55, W, sx * (ow - .275), top + ph / 2, sz * (ow - .275), { ry, top: CC.cap, jit: .1 });
    for (let i = 0; i < 4; i++) { const u = -ow + .4 + (i + .5) * (ow * 2 - .8) / 4; sbox(p, 'ash', .8, .85, .5, W, sx * (ow - .27) + sz * u, top + ph + .42, sz * (ow - .27) - sx * u, { ry, top: CC.cap }); }
    for (const [u, y] of [[-1.3, 3.4], [1.1, 6.6]]) slit(p, sz * u + sx * (hw + .005), y, -sx * u + sz * (hw + .005), sx, sz);
  }
  // turret with a slate pyramid roof
  const tw = 1.35, th = 3.0;
  sbox(p, 'ash', tw * 2, th, tw * 2, W, -.4, top + th / 2, -.4, { jit: .1 });
  sbox(p, 'ash', tw * 2 + .2, .2, tw * 2 + .2, CC.cap, -.4, top + th - .1, -.4);
  frect(p, 'flat', -.4, top + 1.6, -.4 + tw + .01, 0, 1, .45, .8, CC.glass); frect(p, 'flat', -.4 + tw + .01, top + 1.6, -.4, 1, 0, .45, .8, CC.glass);
  frect(p, 'plank', -.4, top + .95, -.4 - tw - .01, 0, -1, .8, 1.9, CC.wood);
  spyr(p, 'slate', tw + .45, 2.9, CC.slate, -.4, top + th, -.4);
  finial(p, par, -.4, top + th + 2.85, -.4, o.color);
  // ground door on the city side, ivy
  frect(p, 'ash', 0, 1.4, -hw - .02, 0, -1, 1.6, 2.8, CC.cap); frect(p, 'plank', 0, 1.15, -hw - .05, 0, -1, 1.1, 2.2, CC.wood);
  sbox(p, 'ash', 1.9, .3, .3, CC.cap, 0, 2.6, -hw - .1); sbox(p, 'rub', 1.6, .2, .6, CC.rub, 0, .1, -hw - .3);
  ivy(p, hw * .3, bh - .1, hw + .01, 0, 1, 2 + R() * 2, R, 1); ivy(p, hw + .01, bh - .1, -hw * .4, 1, 0, 1.5 + R() * 2, R, .9);
}

// Straight curtain wall along local x from -len/2 to len/2, ~2.4 thick, walkway at 6.5, crenellations on the outer
// (+z) side; the footing goes down to y = -foot so it can sit on a slope. Ends are meant to sit inside towers.
export function makeCityWall(len = 12, seed = 1, foot = 4) {
  if (CITY_STYLE < 5) return gWall(len, seed, foot);
  const p = newProp('city_wall'), R = rng(seed * 3 + len);
  curtain(p, len, { R, foot });
  rect(p, 0, .15, len / 2, 1.45);
  return cdone(p);
}
// Wall tower: kind 0 round with a bell-cast terracotta cone and pennant in `color`; kind 1 square with crenellations
// and a slate-roofed turret. Footing to y = -4.
export function makeWallTower(seed = 1, kind = 0, color = '#b42a2a') {
  if (CITY_STYLE < 5) return gWallTower(seed, kind, color);
  const p = newProp('wall_tower_' + kind), R = rng(seed * 5 + 11);
  if (kind === 1) { squareTower(p, p.root, { R, color }); rect(p, 0, 0, 3.25, 3.25); }
  else { roundTower(p, p.root, { R, color, roof: 'tile' }); circ(p, 0, 0, 3.2); }
  return cdone(p);
}

// City gatehouse: the road runs along local z through a round-arched passage (|x| < 2.8); towers at x = ±6, wall runs
// join at x = ±8. Doors stand open toward -z, the portcullis is raised, banners in `color` hang on both faces.
export function makeCityGate(seed = 1, color = '#b42a2a', water = 0, drop = 1, back, shut) {
  if (water === 3) return gWaterGate(seed, color, drop, back, shut); // (3: a water gate the canal runs through, gWaterGate)
  if (CITY_STYLE < 5) return gGate(seed, color, water);
  const p = newProp('city_gate'), r = p.root, R = rng(seed * 7 + 3), W = CC.wall;
  const PW = 2.8, D = 3, HB = 8.2, YS = 3.0, TX = 6, TZ = 1.8, TR = 2.35;
  sbox(p, 'rub', 16, 4, D * 2 + .7, CC.rub, 0, -2, 0, { skip: 'ny py', k: .9 });
  for (const s of [-1, 1]) {
    sbox(p, 'ash', 8 - PW, HB, D * 2, W, s * (PW + 8) / 2, HB / 2, 0, { div: 2.4, divV: 2, jit: .15, ao: [0, 4.5, .78], top: CC.walk, skip: 'ny ' + (s < 0 ? 'px' : 'nx') });
    sbox(p, 'rub', 8 - PW, .5, .3, CC.rub, s * (PW + 8) / 2, .25, -D - .15);
  }
  // the arch: faces, vault, voussoirs, passage paving
  for (const dir of [1, -1]) {
    archFace(p, 'ash', -PW, PW, 0, HB, dir * D, 0, PW, YS, W, dir, { jit: .12 });
    voussoirs(p, 0, PW, YS, dir * D, dir, .62, [CC.cap, '#cdc3aa', '#d4cab2'], 9);
  }
  poly(p, 'ash', [[-PW, HB, D], [PW, HB, D], [PW, HB, -D], [-PW, HB, -D]], CC.walk, { n: [0, 1, 0] });
  archVault(p, 'ash', 0, PW, YS, 0, D, -D, W, { k: .62 });
  if (water) waterGrate(p, PW, D, YS + PW * .95); // (a water gate: gPortal)
  else poly(p, 'cob', [[-PW, .04, D + .4], [PW, .04, D + .4], [PW, .04, -D - .4], [-PW, .04, -D - .4]], '#b3aa98', { n: [0, 1, 0] });
  // flanking round towers, crenellated
  for (const s of [-1, 1]) { const g = frame(p, s * TX, TZ, 0); roundTower(p, g, { r: TR, seg: 14, top: 9.4, R, door: false, ivy: s > 0, color, slits: [[2, 3.4], [4, 6.2], [5, 3.0], [0, 5.4]], merlons: 9 }); }
  unframe(p);
  // machicolated parapet over the arch (front) and a crenellated parapet along the back
  for (let i = 0; i < 6; i++) sbox(p, 'ash', .36, .55, .3, CC.wall2, -3.1 + (i + .5) * 6.2 / 6, HB - .6, D + .14, { skip: 'ny nz', top: CC.cap });
  sbox(p, 'ash', 7.2, 1.3, .7, W, 0, HB + .3, D - .1, { top: CC.cap, jit: .1 });
  for (let i = 0; i < 4; i++) sbox(p, 'ash', .85, .9, .62, W, -2.7 + i * 1.8, HB + 1.4, D - .1, { top: CC.cap });
  sbox(p, 'ash', 16, .95, .5, W, 0, HB + .47, -D + .25, { top: CC.cap, jit: .1 });
  for (let i = 0; i < 8; i++) sbox(p, 'ash', .85, .85, .46, W, -7.5 + (i + .5) * 15 / 8, HB + 1.37, -D + .25, { top: CC.cap });
  // doors swung open against the passage walls, iron bands
  for (const s of water ? [] : [-1, 1]) {
    const x = s * (PW - .2);
    sbox(p, 'plank', .16, 3.7, 2.6, CC.wood, x, 1.85, -.3, { skip: 'ny', f: { px: CC.wood2, nx: CC.wood2 } });
    for (const y of [.6, 1.85, 3.1]) sbox(p, 'flat', .05, .14, 2.5, CC.iron, x - s * .1, y, -.3);
    sbox(p, 'flat', .06, .3, .3, CC.iron, x - s * .1, 1.8, -1.2);
  }
  // raised portcullis teeth in the crown of the arch
  for (let i = 0; i < (water ? 0 : 7); i++) { const x = -1.5 + i * .5; sbox(p, 'flat', .1, 1.4, .1, CC.iron, x, 5.6, D - .45); cone(r, .07, .28, CC.iron, x, 4.82, D - .45, 4).rotation.x = Math.PI; }
  for (const y of [5.3, 6.0]) sbox(p, 'flat', 3.3, .09, .09, CC.iron, 0, y, D - .45);
  // coat of arms over the arch, banners on both faces
  sbox(p, 'ash', 1.5, 1.9, .2, CC.cap, 0, 6.95, D + .12, { k: 1.03 }); shield(p, 0, 7.0, D + .3, 0, 1, 1.15, color, seed % 4);
  for (const s of [-1, 1]) {
    banner(p, s * TX, 8.75, TZ + TR + .09, 0, 1, 1.25, 4.4, color, seed % 4);
    banner(p, s * 5.2, HB - .35, -D - .06, 0, -1, 1.3, 4.6, color, seed % 4);
  }
  // torches either side of the arch
  const flames = [];
  for (const s of [-1, 1]) {
    const x = s * 3.75, z = D + .02;
    sbox(p, 'flat', .14, .5, .1, CC.iron, x, 2.95, z + .05); sbox(p, 'flat', .1, .1, .45, CC.iron, x, 3.05, z + .22);
    tcyl(r, .07, .05, .7, CC.woodD, x, 3.35, z + .42, 5); tcyl(r, .11, .08, .16, CC.iron, x, 3.68, z + .42, 6);
    flames.push(flame(r, x, 3.72, z + .42, .55));
  }
  ivy(p, -6.6, .5, -D - .01, 0, -1, 3.8, R, 1.0);
  p.flames = flames; p.flicker = 1;
  p.update = (dt, t) => { p.flicker = flick(flames[0], t); flick(flames[1], t + 1.3); };
  p.light = anchor(r, 0, 3.4, D + .9); p.lightColor = '#ffb35a';
  p.passage = { hw: PW, hd: D };
  for (const s of [-1, 1]) { rect(p, s * (PW + 8) / 2, 0, (8 - PW) / 2, D); circ(p, s * TX, TZ, TR + .35); }
  return cdone(p);
}

// ---- face-local helpers: F = {x, z, nx, nz} is a wall plane through (x, z) looking along (nx, nz); u runs to the right
// as seen from outside, d outward
const fq = (F, u, d) => [F.x + F.nz * u + F.nx * d, F.z - F.nx * u + F.nz * d];
function ff(p, kind, F, u, y, d, w, h, tint, o) { const [x, z] = fq(F, u, d); frect(p, kind, x, y, z, F.nx, F.nz, w, h, tint, o); }
function fbx(p, kind, F, u, y, d, w, h, dep, tint, o = {}) { const [x, z] = fq(F, u, d); sbox(p, kind, w, h, dep, tint, x, y, z, { ...o, ry: Math.atan2(F.nx, F.nz) + (o.ry || 0) }); }
function fpoly(p, kind, F, pts, d, tint, o = {}) { poly(p, kind, pts.map(([u, y]) => { const [x, z] = fq(F, u, d); return [x, y, z]; }), tint, { n: [F.nx, 0, F.nz], ...o }); }
// round-headed window or door opening (dark), with a dressed surround
function archWin(p, F, u, y, w, h, surround = CC.cap, glass = CC.glass) {
  ff(p, 'ash', F, u, y + .1, .02, w + .3, h + .4, surround, { k: 1.03 });
  const hw = w / 2, ys = y + h / 2 - hw, P = [[u - hw, y - h / 2], [u + hw, y - h / 2]];
  for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI; P.push([u + Math.cos(a) * hw, ys + Math.sin(a) * hw]); }
  fpoly(p, 'flat', F, P, .04, glass);
}
// shuttered window with sill and an optional flower box
function hwin(p, F, u, y, o = {}) {
  const w = o.w ?? .72, h = o.h ?? .95, R = o.R || Math.random;
  ff(p, o.fk || 'ash', F, u, y, .02, w + .26, h + .26, o.frame || CC.cap);
  ff(p, 'flat', F, u, y, .04, w, h, CC.glass);
  ff(p, 'flat', F, u - w * .2, y + h * .22, .045, w * .18, h * .16, '#56677f');
  ff(p, 'flat', F, u, y, .05, .06, h, o.mull || CC.wood2); ff(p, 'flat', F, u, y + h * .12, .05, w, .06, o.mull || CC.wood2);
  if (o.sh) for (const s of [-1, 1]) ff(p, 'plank', F, u + s * (w / 2 + .14 + w * .25), y, .03, w * .5, h + .06, o.sh);
  fbx(p, 'ash', F, u, y - h / 2 - .14, .1, w + .42, .1, .24, CC.cap);
  if (o.fb) {
    fbx(p, 'plank', F, u, y - h / 2 + .02, .24, w + .2, .22, .26, o.fbc || CC.wood2);
    fbx(p, 'flat', F, u, y - h / 2 + .18, .24, w + .12, .14, .22, CC.ivy);
    const fl = o.fl || ['#e04848', '#f2e6c4'];
    for (let i = 0; i < 4; i++) fbx(p, 'flat', F, u - w / 2 + .08 + (i + R() * .5) * (w - .05) / 4, y - h / 2 + .3 + R() * .06, .24 + (R() - .5) * .1, .13, .13, .13, fl[i % fl.length], { skip: 'ny' });
  }
}
// plank door with stone surround, lintel and step
function hdoor(p, F, u, o = {}) {
  const w = o.w ?? 1.0, h = o.h ?? 2.1;
  ff(p, 'ash', F, u, (h + .3) / 2, .02, w + .5, h + .3, o.frame || CC.cap);
  ff(p, 'flat', F, u, h / 2, .03, w + .1, h + .05, '#2a2018');
  ff(p, 'plank', F, u, h / 2 - .02, .05, w, h - .04, o.col || CC.wood);
  ff(p, 'flat', F, u, h * .62, .06, w * .9, .08, CC.iron); ff(p, 'flat', F, u, h * .22, .06, w * .9, .08, CC.iron);
  fbx(p, 'flat', F, u + w * .32, h * .48, .1, .08, .16, .08, CC.iron);
  fbx(p, 'ash', F, u, h + .22, .12, w + .7, .26, .26, CC.cap);
  if (o.step !== false) fbx(p, 'ash', F, u, .09, .32, w + .6, .18, .56, CC.cap, { k: .95 });
}
// timber framing on a plaster face: rails at y0 / y1, posts (o.posts u list) and braces ([[uBottom, uTop], ...])
function timber(p, F, u0, u1, y0, y1, o = {}) {
  const c = o.c || CC.woodD, t = .15, d = .035, tx = F.nz, tz = -F.nx;
  for (const y of [y0 + t / 2, y1 - t / 2]) ff(p, 'flat', F, (u0 + u1) / 2, y, d, u1 - u0, t, c);
  for (const u of o.posts || [u0 + t / 2, u1 - t / 2]) ff(p, 'flat', F, u, (y0 + y1) / 2, d + .002, t, y1 - y0, c);
  for (const [a, b] of o.braces || []) {
    const A = fq(F, a, d + .004), B = fq(F, b, d + .004);
    poly(p, 'flat', [[A[0] - tx * t / 2, y0 + t, A[1] - tz * t / 2], [A[0] + tx * t / 2, y0 + t, A[1] + tz * t / 2], [B[0] + tx * t / 2, y1 - t, B[1] + tz * t / 2], [B[0] - tx * t / 2, y1 - t, B[1] - tz * t / 2]], c, { n: [F.nx, 0, F.nz] });
  }
}
// gable roof over a block of walls: walls W along the ridge (local x) and 2 wd across, wall top Hw; overhang ov at the
// eaves and gov at the gables, pitch k; o.ry turns it; o.gk / o.gt texture and tint the gable triangles
function roofOver(p, kind, W, wd, ov, k, Hw, tint, x, z, o = {}) {
  const th = .2, ry = o.ry || 0, cr = Math.cos(ry), sr = Math.sin(ry), gov = o.gov ?? .35;
  sgable(p, kind, W + gov * 2, (wd + ov) * 2, (wd + ov) * k, tint, x, Hw + th - ov * k, z, { ry, edge: o.edge, ridge: o.ridge, uo: o.uo });
  if (o.gk) for (const e of [-1, 1]) {
    const P = (lx, ly, lz) => [x + lx * cr + lz * sr, ly, z - lx * sr + lz * cr];
    poly(p, o.gk, [P(e * W / 2, Hw - .01, -wd), P(e * W / 2, Hw - .01, wd), P(e * W / 2, Hw + wd * k, 0)], o.gt || CC.plas, { n: [e * cr, 0, -e * sr], jit: o.jit });
  }
  return Hw + th + wd * k;
}
function chimney(p, x, z, y0, y1, tint = CC.lime2) {
  sbox(p, 'rub', .72, y1 - y0, .72, tint, x, (y0 + y1) / 2, z, { skip: 'ny' });
  sbox(p, 'ash', .92, .16, .92, CC.cap, x, y1 + .08, z);
  poly(p, 'flat', [[x - .22, y1 + .17, z + .22], [x + .22, y1 + .17, z + .22], [x + .22, y1 + .17, z - .22], [x - .22, y1 + .17, z - .22]], '#201a16', { n: [0, 1, 0] });
  srad(p, 'flat', x + .14, z - .1, y1 + .16, y1 + .45, .12, .1, CC.tile2, { seg: 5 });
}
// low-poly city goods
function jar(p, x, z, s = 1, tint = CC.tile, y = 0) {
  const prof = [[.07, 0], [.2, .14], [.25, .36], [.19, .6], [.08, .74], [.11, .8]];
  for (let i = 0; i + 1 < prof.length; i++) srad(p, 'flat', x, z, y + prof[i][1] * s, y + prof[i + 1][1] * s, prof[i][0] * s, prof[i + 1][0] * s, tint, { seg: 6, k: i === 2 ? 1 : .94 });
  sann(p, 'flat', x, z, y + .8 * s, 0, .11 * s, '#2a1a12', { seg: 6 });
}
function cask(p, x, z, s = 1, y = 0) {
  srad(p, 'plank', x, z, y, y + .42 * s, .3 * s, .36 * s, CC.wood2, { seg: 8 }); srad(p, 'plank', x, z, y + .42 * s, y + .84 * s, .36 * s, .3 * s, CC.wood2, { seg: 8 });
  sann(p, 'plank', x, z, y + .84 * s, 0, .3 * s, CC.wood, { seg: 8 });
  for (const yy of [.14, .7]) srad(p, 'flat', x, z, y + yy * s, y + (yy + .06) * s, .345 * s, .345 * s, CC.iron, { seg: 8 });
}
function crateC(p, x, z, s = 1, ry = 0, y = 0) {
  sbox(p, 'plank', s, s, s, '#b08050', x, y + s / 2, z, { ry });
  sbox(p, 'flat', s * 1.02, s * .12, s * 1.02, CC.wood, x, y + s * .88, z, { ry, skip: 'ny py' }); sbox(p, 'flat', s * 1.02, s * .12, s * 1.02, CC.wood, x, y + s * .1, z, { ry, skip: 'ny py' });
}
function potC(p, x, z, R, s = 1, y = 0) {
  srad(p, 'flat', x, z, y, y + .32 * s, .14 * s, .2 * s, CC.tile, { seg: 6 });
  const g = R() < .5 ? ['#e04848', '#f2e6c4'] : ['#e8a33a', '#c25ad8'];
  ball(p._par || p.root, .26 * s, CC.ivy, x, y + .45 * s, z, 0).scale.y = .8;
  for (let i = 0; i < 3; i++) sbox(p, 'flat', .1, .1, .1, g[i % 2], x + (R() - .5) * .3 * s, y + .62 * s, z + (R() - .5) * .3 * s);
}
function lanternC(p, F, u, y) {
  fbx(p, 'flat', F, u, y + .32, .2, .07, .07, .4, CC.iron);
  fbx(p, 'flat', F, u, y + .2, .38, .26, .05, .26, CC.iron, { skip: '' });
  fbx(p, 'glow', F, u, y, .38, .16, .3, .16, '#ffd27a', { skip: '' });
}

// Fortified keep compound (~28 x 24, gate on +z): curtain walls with four round corner towers, a tall great keep with
// corner bartizans and slate roofs, a great hall with a long tiled gable roof, banners in `color`. Not enterable.
export function makeCitadel(seed = 1, color = '#b42a2a') {
  if (CITY_STYLE < 5) return gCitadel(seed, color);
  const p = newProp('citadel'), r = p.root, R = rng(seed * 13 + 5), W = CC.wall;
  const X = 11, Z = 9, H = 6.0;
  poly(p, 'cob', [[-X, .04, Z], [X, .04, Z], [X, .04, -Z], [-X, .04, -Z]], '#cfc6b2', { n: [0, 1, 0] });
  // curtain walls, outer faces outward; the front is split by the gatehouse
  const run = (x, z, ry, L, ex = true) => { frame(p, x, z, ry); curtain(p, L, { R, h: H, t: 1.8, foot: 3, cstep: 1.6, extras: ex }); };
  run(0, -Z, Math.PI, X * 2, false); run(X, 0, HP, Z * 2); run(-X, 0, -HP, Z * 2, false);
  for (const s of [-1, 1]) run(s * 7.4, Z, 0, 7.6);
  // corner towers
  for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
    const g = frame(p, sx * X, sz * Z, 0);
    roundTower(p, g, { r: 2.9, seg: 12, top: 8.4, foot: 3, R, door: false, ivy: sz > 0, roof: sz < 0 ? 'slate' : 'tile', color, coneH: 5.2, slits: [[1, 3.2], [3, 5.2], [10, 4.0]] });
  }
  unframe(p);
  // gatehouse on the front wall
  const GZ = Z, GD = 1.7, GH = 8.0, GR = 1.6, GY = 2.6;
  sbox(p, 'rub', 7.6, 3, GD * 2 + .6, CC.rub, 0, -1.5, GZ, { skip: 'ny py', k: .9 });
  for (const dir of [1, -1]) { archFace(p, 'ash', -3.6, 3.6, 0, GH, GZ + dir * GD, 0, GR, GY, W, dir, { jit: .12 }); voussoirs(p, 0, GR, GY, GZ + dir * GD, dir, .5, [CC.cap, '#cdc3aa'], 7); }
  for (const s of [-1, 1]) poly(p, 'ash', [[s * 3.6, 0, GZ - GD], [s * 3.6, 0, GZ + GD], [s * 3.6, GH, GZ + GD], [s * 3.6, GH, GZ - GD]], W, { n: [s, 0, 0] });
  poly(p, 'ash', [[-3.6, GH, GZ + GD], [3.6, GH, GZ + GD], [3.6, GH, GZ - GD], [-3.6, GH, GZ - GD]], CC.walk, { n: [0, 1, 0] });
  archVault(p, 'ash', 0, GR, GY, 0, GZ + GD, GZ - GD, W, { k: .6, seg: 7 });
  const dz = GZ + .5, DP = [[-GR, 0], [GR, 0]];
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; DP.push([Math.cos(a) * GR, GY + Math.sin(a) * GR]); }
  poly(p, 'plank', DP.map(([u, y]) => [u, y, dz]), CC.wood, { n: [0, 0, 1] });
  for (const y of [.7, 2.0, 3.2]) sbox(p, 'flat', GR * 2 - (y > 3 ? .8 : .1), .14, .06, CC.iron, 0, y, dz + .03);
  sbox(p, 'flat', .06, GY + GR - .1, .06, CC.woodD, 0, (GY + GR) / 2, dz + .03);
  for (let i = 0; i < 5; i++) sbox(p, 'ash', .36, .5, .3, CC.wall2, -2.8 + i * 1.4, GH - .55, GZ + GD + .14, { skip: 'ny nz', top: CC.cap });
  sbox(p, 'ash', 7.4, 1.2, .62, W, 0, GH + .25, GZ + GD - .1, { top: CC.cap });
  for (let i = 0; i < 4; i++) sbox(p, 'ash', .85, .85, .56, W, -2.7 + i * 1.8, GH + 1.27, GZ + GD - .1, { top: CC.cap });
  sbox(p, 'ash', 7.2, .8, .45, W, 0, GH + .4, GZ - GD + .22, { top: CC.cap });
  shield(p, 0, 5.4, GZ + GD + .05, 0, 1, 1.0, color, seed % 4);
  for (const s of [-1, 1]) {
    banner(p, s * 2.75, GH - .5, GZ + GD + .05, 0, 1, 1.0, 3.8, color, seed % 4);
    const F = { x: 0, z: GZ + GD, nx: 0, nz: 1 }; lanternC(p, F, s * 2.0, 2.6);
  }
  // great keep with corner bartizans and a slate pyramid roof
  const KX = -5, KZ = -3.2, KW = 4.4, KH = 14.2;
  frame(p, KX, KZ, 0);
  sbox(p, 'rub', KW * 2 + 1, 3, KW * 2 + 1, CC.rub, 0, -1.5, 0, { skip: 'ny py' });
  const C = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], bw = KW + .5; poly(p, 'ash', [[a[0] * bw, 0, a[1] * bw], [b[0] * bw, 0, b[1] * bw], [b[0] * KW, 1.6, b[1] * KW], [a[0] * KW, 1.6, a[1] * KW]], W, { k: .86, ao: [0, 1.6, .82] }); }
  sbox(p, 'ash', KW * 2, KH, KW * 2, W, 0, KH / 2, 0, { div: 2.4, divV: 3, jit: .16, ao: [0, 6, .76], top: CC.walk });
  for (const [sx, sz] of C) sbox(p, 'ash', .8, KH - 1.6, .8, W, sx * (KW - .2), (KH + 1.6) / 2, sz * (KW - .2), { skip: 'ny ' + (sx > 0 ? 'nx' : 'px') + ' ' + (sz > 0 ? 'nz' : 'pz'), top: CC.cap, k: 1.04 });
  for (const y of [5.0, 10.0]) sbox(p, 'ash', KW * 2 + .26, .22, KW * 2 + .26, CC.cap, 0, y, 0);
  for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const F = { x: nx * KW, z: nz * KW, nx, nz }, ry = Math.atan2(nx, nz);
    for (const u of [-1.7, 1.7]) { archWin(p, F, u, 7.4, .62, 1.3); archWin(p, F, u, 11.8, .62, 1.3); }
    if (nz < 1) slit(p, ...(([x, z]) => [x, 3.0, z])(fq(F, 0, 0)), nx, nz);
    for (let i = 0; i < 5; i++) { const u = -KW + .6 + (i + .5) * (KW * 2 - 1.2) / 5; fbx(p, 'ash', F, u, KH - .27, .12, .38, .55, .3, CC.wall2, { skip: 'ny nz', top: CC.cap }); }
    fbx(p, 'ash', F, 0, KH + .5, .03, KW * 2 + .3, 1.1, .5, W, { top: CC.cap });
    for (const u of [-1.6, 0, 1.6]) fbx(p, 'ash', F, u, KH + 1.45, .03, .8, .8, .46, W, { top: CC.cap });
    void ry;
  }
  for (const [sx, sz] of C) {
    const bx = sx * (KW + .05), bz = sz * (KW + .05), A = { seg: 8 };
    srad(p, 'ash', bx, bz, KH - 3.2, KH - 2.2, .12, 1.0, W, { ...A, k: .8 });
    srad(p, 'ash', bx, bz, KH - 2.2, KH + 1.5, 1.0, 1.0, W, { ...A, jit: .1 });
    srad(p, 'flat', bx, bz, KH + 1.35, KH + 1.5, 1.25, 1.25, CC.slateD, A);
    srad(p, 'slate', bx, bz, KH + 1.5, KH + 4.1, 1.25, 0, CC.slate, A);
    frect(p, 'flat', bx + sx * .7, KH, bz + sz * .7, sx * .707, sz * .707, .14, .7, CC.glass);
    ball(r, .1, CC.gold, KX + bx, KH + 4.15, KZ + bz, 0);
  }
  spyr(p, 'slate', KW - .45, 4.8, CC.slate, 0, KH + .05, 0);
  ff(p, 'ash', { x: 0, z: KW, nx: 0, nz: 1 }, 0, 1.45, .02, 1.7, 2.9, CC.cap); ff(p, 'plank', { x: 0, z: KW, nx: 0, nz: 1 }, 0, 1.2, .04, 1.15, 2.3, CC.wood);
  for (let i = 0; i < 3; i++) sbox(p, 'ash', 2.2 - i * .3, .22, .45, CC.cap, 0, .11 + i * .22, KW + 1.15 - i * .42);
  banner(p, 0, KH - .65, KW + .06, 0, 1, 1.6, 5.4, color, seed % 4);
  unframe(p);
  finial(p, r, KX, KH + 4.8, KZ, color);
  cyl(r, .05, 3.2, CC.iron, KX, KH + 6.2, KZ, 4);
  pennant(p, KX, KH + 7.4, KZ, color, 2.6, -.5);
  // great hall: buttressed, tall arched windows, long tile roof, chimney
  const HX = 4.6, HZ = -4.4, HL = 10, HD = 3, HH = 5.6;
  sbox(p, 'rub', HL + .4, 1.5, HD * 2 + .4, CC.rub, HX, -.6, HZ, { skip: 'ny py' });
  sbox(p, 'ash', HL, HH, HD * 2, CC.lime2, HX, HH / 2, HZ, { div: 2.5, jit: .14, ao: [0, 3, .8], skip: 'ny py' });
  roofOver(p, 'tile', HL, HD, .5, .85, HH, CC.tile, HX, HZ, { gk: 'ash', gt: CC.lime2, gov: .4 });
  const HF = { x: HX, z: HZ + HD, nx: 0, nz: 1 };
  for (const u of [-4.2, -1.4, 1.4, 4.2]) fbx(p, 'ash', HF, u, 2.2, .3, .55, 4.4, .6, CC.lime2, { skip: 'ny nz', top: CC.cap });
  for (const u of [-2.8, 2.8]) archWin(p, HF, u, 3.1, .7, 2.0);
  hdoor(p, HF, 0, { w: 1.3, h: 2.5, col: CC.wood });
  vdisc(p, HX + HL / 2 + .03, HH + 1.2, HZ, 1, 0, .55, CC.cap, 8); vdisc(p, HX + HL / 2 + .05, HH + 1.2, HZ, 1, 0, .38, CC.glass, 8);
  chimney(p, HX + 2.5, HZ - 1.6, HH, HH + 3.6, CC.lime2);
  // courtyard: a well, stores, a tree, stairs up the east wall
  srad(p, 'ash', 3.4, 2.4, 0, .8, .85, .85, CC.cap, { seg: 8 }); sann(p, 'ash', 3.4, 2.4, .8, .55, .9, CC.cap, { seg: 8 }); sann(p, 'flat', 3.4, 2.4, .6, 0, .56, '#1e3040', { seg: 8 });
  for (const s of [-1, 1]) sbox(p, 'flat', .14, 1.5, .14, CC.wood, 3.4 + s * .75, 1.55, 2.4);
  sbox(p, 'flat', 1.9, .14, .14, CC.wood, 3.4, 2.3, 2.4);
  crateC(p, -8.6, 5.6, .9, .3); crateC(p, -8.4, 4.6, .8, -.2); cask(p, -7.5, 6.2, 1.1); cask(p, 7.9, 1.6, 1.1);
  tcyl(r, .16, .24, 1.6, '#6a5a44', 7.6, .8, 4.6, 6);
  for (let k = 0; k < 3; k++) ball(r, 1.1 - k * .2, k % 2 ? '#6f8a4e' : '#5d7a40', 7.6 + (R() - .5) * 1.2, 2.2 + k * .35, 4.6 + (R() - .5) * 1.2, 0).scale.y = .75;
  for (let i = 0; i < 9; i++) sbox(p, 'ash', 1.2, .4 * (i + 1), .6, CC.walk, X - 1.55, .2 * (i + 1), -1.2 + i * .62, { skip: 'ny px' });
  p.light = anchor(r, 0, 3.0, GZ + GD + 1.0); p.lightColor = '#ffb35a';
  p.gate = anchor(r, 0, 0, GZ + GD + 1.4);
  rect(p, 0, 0, X + .4, Z + .4); rect(p, 0, GZ + GD / 2, 3.6, GD / 2 + .3);
  for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) circ(p, sx * X, sz * Z, 3.0);
  return cdone(p);
}

// Town house, door on +z with a step. Variants: 0 two-storey gable house (~6 x 5), 1 narrow three-storey house with its
// gable to the street, 2 L-shaped house with a walled yard and a tree, 3 shop-house with a striped awning in `color` and
// goods out front, 4 corner house with a stair turret (odd seeds) or a wooden balcony. Fits a circle of radius 5.
const HOUSE = {
  plas: ['#f3ede1', '#f0e4c9', '#f4e8d4', '#ebdfc6', '#f6f1e8', '#efe0c0'], stone: ['#cfc2a2', '#bfb6a3', '#d4c8ab', '#c7b994'],
  shut: ['#2f6fb3', '#3f7a5a', '#8a3a2a', '#2f8a8a', '#5d6f3a', '#3a5a8a'], door: ['#6e4629', '#5a3a26', '#2f5f8a', '#7a3a2a', '#3f6a4a'],
  roof: ['#c86a40', '#bf6038', '#cf7446', '#b85a3a'], fl: [['#e04848', '#f2e6c4'], ['#e05a9a', '#f2e6c4'], ['#e8a33a', '#c25ad8'], ['#e04848', '#e8a33a']],
};
export function makeTownhouse(variant = 0, seed = 1, color = '#b42a2a', o = {}) {
  if (CITY_STYLE < 5) return gHouse(variant, seed, color, o);
  variant = ((variant | 0) % 5 + 5) % 5;
  const p = newProp('townhouse_' + variant), r = p.root, R = rng(seed * 17 + variant * 3 + 1);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const PL = pick(HOUSE.plas), ST = pick(HOUSE.stone), SH = pick(HOUSE.shut), DC = pick(HOUSE.door), RF = pick(HOUSE.roof), FL = pick(HOUSE.fl);
  const tim = R() < .55, flip = R() < .5 ? 1 : -1;
  const ground = (W, D, G, x = 0, z = 0) => { sbox(p, R() < .5 ? 'rub' : 'ash', W, G + 1.2, D, ST, x, (G - 1.2) / 2, z, { skip: 'ny py', jit: .1, ao: [0, 1.6, .85] }); };
  const band = (W, D, y, x = 0, z = 0) => sbox(p, 'flat', W + .14, .2, D + .14, CC.woodD, x, y, z, { skip: 'ny' });
  const upper = (W, D, y0, h, x = 0, z = 0) => sbox(p, 'plas', W, h, D, PL, x, y0 + h / 2, z, { skip: 'ny py', jit: .06 });
  const joists = (W, y, z, x = 0) => { for (let i = 0; i < 6; i++) sbox(p, 'flat', .15, .15, .32, CC.wood, x - W / 2 + .45 + i * (W - .9) / 5, y, z, { skip: 'ny nz' }); };
  let doorU = 0, D2 = 0;
  if (variant === 0) {
    const W = 6, D = 5, G = 2.6, U = 2.4, J = .3; D2 = D / 2;
    ground(W, D, G); band(W, D + J, G + .02, 0, J / 2); upper(W, D + J, G + .12, U, 0, J / 2); joists(W, G - .06, D / 2 + .12);
    const F0 = { x: 0, z: D / 2, nx: 0, nz: 1 }, F1 = { x: 0, z: D / 2 + J, nx: 0, nz: 1 }, FS = { x: W / 2, z: J / 2, nx: 1, nz: 0 };
    doorU = -1.3 * flip; hdoor(p, F0, doorU, { col: DC });
    hwin(p, F0, 1.3 * flip, 1.45, { sh: SH, R }); hwin(p, FS, 0, 1.45, { sh: SH, R, w: .6 });
    for (const u of [-1.8, 0, 1.8]) hwin(p, F1, u, G + 1.35, { sh: SH, fb: u !== 0, fl: FL, R });
    hwin(p, FS, -.6, G + 1.35, { sh: SH, R }); hwin(p, { x: -W / 2, z: J / 2, nx: -1, nz: 0 }, .4, G + 1.35, { sh: SH, R });
    const FB = { x: 0, z: -D / 2, nx: 0, nz: -1 }; hwin(p, FB, -1.2, 1.45, { sh: SH, R }); hwin(p, FB, 1.1, G + 1.35, { sh: SH, R }); hwin(p, FB, -1.1, G + 1.35, { sh: SH, fb: true, fl: FL, R });
    if (tim) { timber(p, F1, -W / 2, W / 2, G + .12, G + .12 + U, { posts: [-W / 2 + .08, -.9, .9, W / 2 - .08], braces: [[-W / 2 + .2, -W / 2 + .9], [W / 2 - .2, W / 2 - .9]] }); timber(p, FS, -(D + J) / 2, (D + J) / 2, G + .12, G + .12 + U, { posts: [-(D + J) / 2 + .08, (D + J) / 2 - .08], braces: [[1.1, 1.9]] }); }
    const top = roofOver(p, 'tile', W, (D + J) / 2, .45, .72, G + .12 + U, RF, 0, J / 2, { gk: 'plas', gt: PL });
    chimney(p, (W / 2 - 1.1) * -flip, -.7, top - 1.4, top + .7);
    if (R() < .7) { // dormer on the front slope
      const dz = 1.0, wy = G + .12 + U + .2 + ((D + J) / 2 - dz) * .72 - .5;
      sbox(p, 'plas', 1.1, 1.0, 1.3, PL, .4 * flip, wy + .5, dz + J / 2 + .2, {}); hwin(p, { x: .4 * flip, z: dz + J / 2 + .85, nx: 0, nz: 1 }, 0, wy + .5, { w: .5, h: .6, R });
      sgable(p, 'tile', 1.5, 1.4, .55, RF, .4 * flip, wy + 1.0, dz + J / 2 + .2, { ry: HP });
    }
    potC(p, doorU + .95 * flip, D / 2 + .35, R); potC(p, doorU - .9 * flip, D / 2 + .3, R, .8);
    lanternC(p, F0, doorU - .85 * flip, 2.25);
    rect(p, 0, 0, W / 2, D / 2);
  } else if (variant === 1) {
    const W = 4.5, D = 5, G = 2.5, U1 = 2.3, U2 = 2.2, J = .25; D2 = D / 2;
    ground(W, D, G); band(W, D + J, G + .02, 0, J / 2); upper(W, D + J, G + .12, U1, 0, J / 2);
    band(W, D + J * 2, G + U1 + .14, 0, J); upper(W, D + J * 2, G + U1 + .24, U2, 0, J);
    joists(W, G - .06, D / 2 + .12); joists(W, G + U1 + .06, D / 2 + J + .12);
    const F0 = { x: 0, z: D / 2, nx: 0, nz: 1 }, F1 = { x: 0, z: D / 2 + J, nx: 0, nz: 1 }, F2 = { x: 0, z: D / 2 + J * 2, nx: 0, nz: 1 }, FS = { x: W / 2, z: 0, nx: 1, nz: 0 };
    doorU = -.9 * flip; hdoor(p, F0, doorU, { col: DC, w: .95 });
    hwin(p, F0, 1.15 * flip, 1.45, { sh: SH, R, w: .6 });
    for (const u of [-1.05, 1.05]) { hwin(p, F1, u, G + 1.3, { sh: SH, fb: true, fl: FL, R, w: .62 }); hwin(p, F2, u, G + U1 + 1.35, { sh: SH, R, w: .6, h: .85 }); }
    for (const [u, y] of [[-.9, 1.5], [.6, G + 1.3], [-.4, G + U1 + 1.3]]) hwin(p, FS, u, y, { sh: SH, R, w: .55 });
    const FB = { x: 0, z: -D / 2, nx: 0, nz: -1 }; hwin(p, FB, .8, 1.5, { sh: SH, R, w: .6 }); hwin(p, FB, -.8, G + 1.3, { sh: SH, fb: true, fl: FL, R, w: .6 }); hwin(p, FB, .8, G + U1 + 1.3, { sh: SH, R, w: .6 });
    hwin(p, { x: -W / 2, z: 0, nx: -1, nz: 0 }, .5, G + 1.3, { sh: SH, R, w: .55 });
    const Hw = G + U1 + .24 + U2;
    if (tim) { timber(p, F1, -W / 2, W / 2, G + .12, G + .12 + U1, { posts: [-W / 2 + .08, 0, W / 2 - .08] }); timber(p, F2, -W / 2, W / 2, G + U1 + .24, Hw, { posts: [-W / 2 + .08, 0, W / 2 - .08], braces: [[-W / 2 + .2, -.25], [W / 2 - .2, .25]] }); }
    const top = roofOver(p, 'tile', D + J * 2, W / 2, .4, 1.0, Hw, RF, 0, J, { ry: HP, gk: 'plas', gt: PL, gov: .3 });
    // gable to the street: king post, attic window, hoist beam
    const FG = { x: 0, z: D / 2 + J * 2, nx: 0, nz: 1 };
    ff(p, 'flat', FG, 0, Hw + 1.15, .035, .15, 2.1, CC.woodD); hwin(p, FG, -.75, Hw + .75, { w: .45, h: .55, R });
    fbx(p, 'flat', FG, .55, top - .55, .55, .2, .2, 1.1, CC.wood, { skip: 'ny nz' }); srad(p, 'flat', ...fq(FG, .55, 1.0), top - .82, top - .62, .13, .13, CC.woodD, { seg: 6 });
    ff(p, 'flat', FG, .55, top - 1.8, 1.02, .03, 1.9, CC.rope || '#c9ab6e');
    chimney(p, -W / 2 + .5, -1.4, top - 1.6, top + .5);
    potC(p, doorU - .7 * flip, D / 2 + .3, R); potC(p, 1.9 * flip, D / 2 + .35, R, .8);
    lanternC(p, F0, doorU + .8 * flip, 2.2);
    rect(p, 0, 0, W / 2, D / 2);
  } else if (variant === 2) {
    // main block across the back, a wing on the right front, a walled yard with a tree on the left front
    const MW = 6, MD = 3.0, MZ = -1.5, G = 2.5, U = 2.2, WX = 1.8, WW = 2.4, WD = 3.0;
    ground(MW, MD, G, 0, MZ); band(MW, MD, G + .02, 0, MZ); upper(MW, MD, G + .12, U, 0, MZ);
    ground(WW, WD, G, WX * flip, WD / 2); band(WW, WD, G + .02, WX * flip, WD / 2); upper(WW, WD, G + .12, U - .4, WX * flip, WD / 2);
    const top = roofOver(p, 'tile', MW, MD / 2, .4, .8, G + .12 + U, RF, 0, MZ, { gk: 'plas', gt: PL, gov: .3 });
    roofOver(p, 'tile', WD + .4, WW / 2, .35, .9, G + U - .28, RF, WX * flip, WD / 2 + .2, { ry: HP, gk: 'plas', gt: PL, gov: .25 });
    const FW = { x: WX * flip, z: WD, nx: 0, nz: 1 }, FM = { x: 0, z: 0, nx: 0, nz: 1 }, FS = { x: WX * flip + flip * WW / 2, z: WD / 2, nx: flip, nz: 0 };
    doorU = WX * flip; hdoor(p, FW, 0, { col: DC, w: .95 }); hwin(p, FW, 0, G + .95, { sh: SH, fb: true, fl: FL, R, w: .6, h: .8 });
    hdoor(p, FM, -1.6 * flip, { col: DC, w: .85, h: 1.95, step: false }); hwin(p, FM, -.1 * flip, 1.45, { sh: SH, R, w: .6 });
    for (const u of [-2.0, -.4]) hwin(p, FM, u * flip, G + 1.25, { sh: SH, fb: true, fl: FL, R, w: .62, h: .85 });
    hwin(p, FS, .3 * flip, 1.45, { sh: SH, R, w: .6 }); hwin(p, { x: flip * MW / 2, z: MZ, nx: flip, nz: 0 }, 0, G + 1.25, { sh: SH, R, w: .6 });
    if (tim) timber(p, FM, -MW / 2, MW / 2, G + .12, G + .12 + U, { posts: [-MW / 2 + .08, 1.2 * flip, MW / 2 - .08] });
    const FB = { x: 0, z: MZ - MD / 2, nx: 0, nz: -1 }; hwin(p, FB, -1.4, 1.45, { sh: SH, R, w: .6 }); hwin(p, FB, 1.2, G + 1.25, { sh: SH, R, w: .6 }); hwin(p, FB, -1.2, G + 1.25, { sh: SH, fb: true, fl: FL, R, w: .6 });
    chimney(p, -2.2 * flip, MZ - .4, top - 1.2, top + .7);
    // yard: low wall with coping and a gate, flagstones, a lemon tree, a bench and pots
    const ax = (a) => a * flip, yE = WX - WW / 2;
    poly(p, 'cob', [[ax(-3), .03, 2.95], [ax(yE), .03, 2.95], [ax(yE), .03, 0], [ax(-3), .03, 0]], '#d2c9b4', { n: [0, flip, 0].map((v, i) => (i === 1 ? 1 : v)) });
    sbox(p, 'rub', 1.1, 1.1, .34, ST, ax(-2.45), .55, 2.83, { top: CC.cap }); sbox(p, 'rub', yE + .9, 1.1, .34, ST, ax((yE - .9) / 2), .55, 2.83, { top: CC.cap });
    sbox(p, 'rub', .34, 1.1, 2.6, ST, ax(-2.83), .55, 1.47, { top: CC.cap });
    sbox(p, 'plank', 1.0, .95, .08, CC.wood2, ax(-1.4), .55, 2.83, { skip: '' });
    const tx = ax(-1.9), tz = 1.2;
    tcyl(r, .13, .2, 1.8, '#6a5440', tx, .9, tz, 6);
    // a dark shaded skirt, glossy mid clumps, one sunlit top
    for (let k = 0; k < 6; k++) { const a = k * 1.2 + R() * .4, d = k < 5 ? .45 + R() * .2 : 0; ball(r, k < 5 ? .5 + R() * .12 : .62, ['#3d6630', '#4d7a3a', '#5f8a44', '#467334', '#56823e', '#6e9a4c'][k], tx + Math.cos(a) * d, (k < 2 ? 1.85 : 2.15) + (k === 5 ? .35 : R() * .2), tz + Math.sin(a) * d, 0).scale.y = .8; }
    for (let k = 0; k < 6; k++) sbox(p, 'flat', .12, .12, .12, '#f2cf3a', tx + (R() - .5) * 1.4, 1.8 + R() * .7, tz + (R() - .5) * 1.4);
    sbox(p, 'ash', 1.3, .42, .45, CC.cap, ax(-.3), .21, .55); cask(p, ax(-2.4), .5, .9);
    potC(p, ax(-.4), 2.4, R); potC(p, ax(1.0), WD + .35, R, .85);
    lanternC(p, FW, .75 * (flip > 0 ? -1 : 1), 2.2);
    D2 = WD; rect(p, 0, MZ, MW / 2, MD / 2); rect(p, WX * flip, WD / 2, WW / 2, WD / 2);
  } else if (variant === 3) {
    const W = 6, D = 5, G = 2.7, U = 2.4; D2 = D / 2;
    const OX0 = -2.55 * flip, OX1 = .75 * flip, ox0 = Math.min(OX0, OX1), ox1 = Math.max(OX0, OX1), OH = 2.2, ZD = D / 2;
    sbox(p, 'ash', W, G + 1.2, D, ST, 0, (G - 1.2) / 2, 0, { skip: 'ny py pz', jit: .1, ao: [0, 1.6, .85] });
    // shop front: piers, lintel, dark interior with shelves of jars, counter
    for (const [a, b] of [[-W / 2, ox0], [ox1, W / 2]]) poly(p, 'ash', [[a, -1.2, ZD], [b, -1.2, ZD], [b, G, ZD], [a, G, ZD]], ST, { n: [0, 0, 1], jit: .1, ao: [0, 1.6, .85] });
    poly(p, 'ash', [[ox0, OH, ZD], [ox1, OH, ZD], [ox1, G, ZD], [ox0, G, ZD]], ST, { n: [0, 0, 1] });
    poly(p, 'ash', [[ox0, -1.2, ZD], [ox1, -1.2, ZD], [ox1, 0, ZD], [ox0, 0, ZD]], ST, { n: [0, 0, 1] });
    sbox(p, 'ash', ox1 - ox0 + .4, .26, .3, CC.cap, (ox0 + ox1) / 2, OH + .13, ZD + .1);
    frect(p, 'flat', (ox0 + ox1) / 2, OH / 2, ZD - .7, 0, 1, ox1 - ox0, OH, '#2b2119');
    for (const x of [ox0, ox1]) poly(p, 'flat', [[x, 0, ZD], [x, 0, ZD - .7], [x, OH, ZD - .7], [x, OH, ZD]], '#3a2c20', { n: [x === ox0 ? 1 : -1, 0, 0] });
    poly(p, 'flat', [[ox0, OH, ZD], [ox1, OH, ZD], [ox1, OH, ZD - .7], [ox0, OH, ZD - .7]], '#2a2018', { n: [0, -1, 0] });
    for (const y of [.9, 1.55]) { sbox(p, 'flat', ox1 - ox0 - .1, .06, .3, CC.wood2, (ox0 + ox1) / 2, y, ZD - .55); for (let i = 0; i < 5; i++) srad(p, 'flat', ox0 + .35 + i * (ox1 - ox0 - .7) / 4, ZD - .55, y + .03, y + .33, .1 + (i % 2) * .03, .13, i % 2 ? CC.tile : '#d8c6a0', { seg: 5 }); }
    sbox(p, 'plank', ox1 - ox0 - .3, .95, .5, CC.wood2, (ox0 + ox1) / 2, .475, ZD + .05, { top: CC.wood });
    sbox(p, 'flat', ox1 - ox0 - .2, .12, .3, color, (ox0 + ox1) / 2, .88, ZD + .32, { skip: 'ny' });
    // striped awning in `color`
    const ax0 = ox0 - .25, ax1 = ox1 + .25, n = 8, sw = (ax1 - ax0) / n, yA = 2.85, yB = 2.2, zB = ZD + 1.75;
    for (let i = 0; i < n; i++) {
      const x0 = ax0 + i * sw, x1 = x0 + sw, c = i % 2 ? '#f1e6cc' : color;
      poly(p, 'flat', [[x0, yB, zB], [x1, yB, zB], [x1, yA, ZD + .02], [x0, yA, ZD + .02]], c, { n: [0, 1, .4] });
      poly(p, 'flat', [[x0, yB, zB], [x1, yB, zB], [x1, yA, ZD + .02], [x0, yA, ZD + .02]], c, { n: [0, -1, -.4], k: .7 });
      poly(p, 'flat', [[x0, yB - .3, zB], [x1, yB - .3, zB], [x1, yB, zB], [x0, yB, zB]], c, { n: [0, 0, 1] });
      poly(p, 'flat', [[x0, yB - .3, zB], [x1, yB - .3, zB], [(x0 + x1) / 2, yB - .48, zB]], c, { n: [0, 0, 1] });
    }
    for (const x of [ax0 + .1, ax1 - .1]) rod(r, [x, yA + .1, ZD], [x, yB - .02, zB - .05], .03, CC.iron, 4);
    // goods out front
    jar(p, ax1 + .45 * flip * 0 + (flip > 0 ? .45 : -.2), ZD + .55, 1.1); jar(p, (flip > 0 ? ax1 + 1.05 : ax0 - 1.05), ZD + .7, .9, '#a8562e');
    crateC(p, (flip > 0 ? ax0 + .1 : ax1 - .1), ZD + 1.1, .7, .2); crateC(p, (flip > 0 ? ax0 + .15 : ax1 - .15), ZD + 1.1, .5, -.3, .7);
    cask(p, (flip > 0 ? ax0 + .95 : ax1 - .95), ZD + 1.45, .95);
    for (let i = 0; i < 2; i++) { const b = ball(r, .3, '#c9b48a', (ox0 + ox1) / 2 + (i - .5) * .8, .25, ZD + 1.15, 0); b.scale.set(1, .8, 1); }
    srad(p, 'plank', (ox0 + ox1) / 2 + .1 * flip, ZD + 1.7, 0, .3, .32, .38, '#b89060', { seg: 7 });
    for (let i = 0; i < 5; i++) sbox(p, 'flat', .13, .13, .13, ['#f08a2a', '#c8382c', '#9ac04a'][i % 3], (ox0 + ox1) / 2 + .1 * flip + (R() - .5) * .4, .36, ZD + 1.7 + (R() - .5) * .4);
    // the residence: door on the other side, upper floor, hanging sign, hip roof
    const F0 = { x: 0, z: ZD, nx: 0, nz: 1 }, F1 = { x: 0, z: ZD, nx: 0, nz: 1 };
    doorU = 1.95 * flip; hdoor(p, F0, doorU, { col: DC, w: .95 });
    band(W, D, G + .02); upper(W, D, G + .12, U);
    for (const u of [-1.9, 0, 1.9]) hwin(p, F1, u, G + 1.35, { sh: SH, fb: u !== 0, fl: FL, R });
    hwin(p, { x: W / 2, z: 0, nx: 1, nz: 0 }, 0, G + 1.35, { sh: SH, R }); hwin(p, { x: W / 2, z: 0, nx: 1, nz: 0 }, -.8, 1.5, { sh: SH, R, w: .6 });
    const FB = { x: 0, z: -D / 2, nx: 0, nz: -1 }; hwin(p, FB, 1.5, 1.5, { sh: SH, R, w: .6 }); hwin(p, FB, -1.2, G + 1.35, { sh: SH, R }); hwin(p, FB, 1.2, G + 1.35, { sh: SH, fb: true, fl: FL, R });
    hwin(p, { x: -W / 2, z: 0, nx: -1, nz: 0 }, .6, G + 1.35, { sh: SH, R });
    if (tim) timber(p, F1, -W / 2, W / 2, G + .12, G + .12 + U, { posts: [-W / 2 + .08, -.95, .95, W / 2 - .08] });
    const sx = (flip > 0 ? ax0 - .35 : ax1 + .35);
    sbox(p, 'flat', .08, .08, 1.0, CC.iron, sx, G + .5, ZD + .5); sbox(p, 'plank', .08, .62, .82, color, sx, G + .05, ZD + .6, { skip: '' });
    emblem(p, sx + .05, G + .05, ZD + .6, 1, 0, .55, seed % 4); emblem(p, sx - .05, G + .05, ZD + .6, -1, 0, .55, seed % 4);
    ship(p, 'tile', W + .9, D + .9, 1.9, RF, 0, G + .12 + U + .02, 0, {});
    chimney(p, -1.4 * flip, -1.0, G + U + .8, G + U + 2.6);
    rect(p, 0, 0, W / 2, D / 2);
  } else {
    const W = 5.2, D = 5.0, G = 2.6, U = 2.4; D2 = D / 2;
    ground(W, D, G); band(W, D, G + .02); upper(W, D, G + .12, U);
    const F0 = { x: 0, z: D / 2, nx: 0, nz: 1 }, FS = { x: W / 2 * flip, z: 0, nx: flip, nz: 0 }, Hw = G + .12 + U;
    const tower = seed % 2 === 1;
    doorU = -1.1 * flip; hdoor(p, F0, doorU, { col: DC });
    hwin(p, F0, .5 * flip, 1.45, { sh: SH, R, w: .6 }); hwin(p, FS, -.6, 1.45, { sh: SH, R, w: .6 });
    hwin(p, FS, -1.0, G + 1.3, { sh: SH, fb: true, fl: FL, R }); hwin(p, FS, .9, G + 1.3, { sh: SH, R });
    const FB = { x: 0, z: -D / 2, nx: 0, nz: -1 }; hwin(p, FB, -1.2 * flip, 1.45, { sh: SH, R, w: .6 }); hwin(p, FB, 0, G + 1.3, { sh: SH, fb: true, fl: FL, R }); hwin(p, { x: -W / 2 * flip, z: 0, nx: -flip, nz: 0 }, .4, G + 1.3, { sh: SH, R });
    // corner shrine niche with a little statue
    archWin(p, FS, 1.4 * (tower ? -1 : 1) - .0, 1.5, .5, .8, CC.cap, '#5a4a3a');
    if (tim) timber(p, FS, -D / 2, D / 2, G + .12, Hw, { posts: [-D / 2 + .08, 0, D / 2 - .08], braces: [[-D / 2 + .2, -.8]] });
    if (tower) {
      const tx = (W / 2 - .15) * flip, tz = D / 2 - .15, tr = 1.2, th = Hw + 2.4, A = { seg: 10 };
      srad(p, 'ash', tx, tz, -1.2, th, tr, tr, ST, { ...A, jit: .1, ao: [0, 2, .85] });
      srad(p, 'ash', tx, tz, th, th + .2, tr + .1, tr + .1, CC.cap, A);
      srad(p, 'flat', tx, tz, th + .2, th + .38, tr + .32, tr + .32, CC.slateD, A);
      srad(p, 'slate', tx, tz, th + .38, th + 3.0, tr + .32, 0, CC.slate, A);
      ball(r, .1, CC.gold, tx, th + 3.05, tz, 0);
      for (const [a, y] of [[.9, 1.6], [.2, 3.6], [-.5, 5.4], [.6, th - .7]]) slit(p, tx + Math.sin(a) * tr * .96, y, tz + Math.cos(a) * tr * .96, Math.sin(a), Math.cos(a), .7);
      hwin(p, F0, -.1 * flip, G + 1.3, { sh: SH, fb: true, fl: FL, R, w: .62 });
    } else {
      // wooden balcony on the upper floor
      const bx = .3 * flip, bw = 3.0, bz = D / 2 + .55, by = G + .14;
      hwin(p, F0, bx - .7, G + 1.3, { sh: SH, R, w: .6 }); hdoor(p, { x: bx + .55, z: D / 2, nx: 0, nz: 1 }, 0, { col: DC, w: .8, h: 1.9, step: false, frame: CC.wood2 });
      sbox(p, 'plank', bw, .14, 1.1, CC.wood2, bx, by, bz, { skip: '' });
      for (const u of [-1.2, 0, 1.2]) beam(r, [bx + u, G - .9, D / 2 + .02], [bx + u, by - .07, bz + .4], .12, .12, CC.woodD);
      for (let i = 0; i <= 6; i++) sbox(p, 'flat', .06, .82, .06, CC.wood, bx - bw / 2 + .08 + i * (bw - .16) / 6, by + .48, bz + .5, { skip: 'ny' });
      for (const s of [-1, 1]) sbox(p, 'flat', .06, .82, 1.0, CC.wood, bx + s * (bw / 2 - .05), by + .48, bz, { skip: 'ny' });
      sbox(p, 'flat', bw + .08, .08, .12, CC.woodD, bx, by + .92, bz + .5); sbox(p, 'flat', bw, .06, .06, CC.wood, bx, by + .45, bz + .5);
      potC(p, bx - 1.1, bz + .2, R, .8, by + .07); potC(p, bx + 1.15, bz + .1, R, .7, by + .07);
      bougain(r, bx - 1.3, by + 1.2, D / 2 + .1, R, 4);
    }
    const top = roofOver(p, 'tile', W, D / 2, .45, .75, Hw, RF, 0, 0, { gk: 'plas', gt: PL });
    chimney(p, -1.5 * flip, -1.0, top - 1.0, top + .8);
    potC(p, doorU - .8 * flip, D / 2 + .3, R); lanternC(p, F0, doorU + .8 * flip, 2.25);
    rect(p, 0, 0, W / 2, D / 2);
    if (tower) circ(p, (W / 2 - .15) * flip, D / 2 - .15, 1.2);
  }
  p.door = anchor(r, doorU, 0, D2 + .9);
  return cdone(p);
}

// Deck height of makeStoneBridge at local z (ends at hA / hB, arched up by `rise` in the middle).
// stuck87: the paved apron on from each end of a stone bridge (makeStoneBridge, poi.js addBridge): its length, its fall per
// metre (well under the climb rule, World.walkable 1.35), and its top d metres out from an end of height y0
export const BRIDGE_APRON = { len: 3, k: .5, side: 2 }; // (side: a canal bridge's shoulders past its parapets, makeStoneBridge pl)
export function bridgeApronY(y0, d) { return y0 - BRIDGE_APRON.k * d; }
// (pl: where the parapets end, stuck87: the arch rises between them only; poi.js deckY is the same curve)
export function bridgeDeckY(len, hA, hB, rise, z, pl = len / 2) { const t = Math.max(-.5, Math.min(.5, z / len)), u = Math.max(-.5, Math.min(.5, z / (2 * pl))); return hA + (hB - hA) * (t + .5) + rise * (1 - 4 * u * u); }
// Arched stone bridge along local z, centred on the origin: paved deck of walkable width w whose top is exactly
// bridgeDeckY(len, hA, hB, rise, z), parapets outside it, one arch per ~8 m on piers with cutwaters, spandrels down to
// min(hA, hB) - depth, flared ends with newel posts. p.deckY(z) gives the deck height (null off the deck).
// stuck87: pl (a canal bridge's, poi.js addBridge) ends the parapets that far from the middle, over the canal's banks: the deck runs on
// open-sided (its paving out to the parapets' outer faces) to its ends, so a street along the quay crosses the bridge's end and no
// parapet stands across it
export function makeStoneBridge(len = 14, w = 5, hA = 0, hB = 0, rise = 1.2, depth = 5, pl = len / 2, apron = BRIDGE_APRON.len) {
  const p = newProp('stone_bridge'), r = p.root, hl = len / 2, hw = w / 2, PT = .5, PH = 1.0, base = Math.min(hA, hB) - depth;
  pl = Math.min(hl, pl); const open = (z) => Math.abs(z) > pl + 1e-4; // (past the parapets' ends)
  const G = CITY_STYLE < 5 ? gs() : null, BK = G ? (G.mk === 'wash' ? 'ash' : G.mk) : 'ash', PK = G ? G.mk : 'ash', CP = G ? G.cap : CC.cap, corbel = G?.id === 'myc';
  const ST = G ? (G.id === 'cyc' ? '#cfc9bd' : G.W) : '#c9bfa8', PS = G ? G.W : '#c9bfa8', DK = G ? G.W2 : '#9a917e', dy = (z) => bridgeDeckY(len, hA, hB, rise, z, Math.min(len / 2, pl));
  const FLL = Math.min(1.8, len * .15), fl = (z) => .75 * smooth(pl - FLL, pl, Math.abs(z)), xi = (z) => hw + fl(z), xo = (z) => hw + PT + fl(z);
  // arches
  const nA = Math.max(1, Math.round(len / 8)), ab = Math.min(1.4, len * .1), pw = 1.6, span = (len - ab * 2 - (nA - 1) * pw) / nA, arches = [];
  for (let i = 0; i < nA; i++) {
    const zc = -hl + ab + span / 2 + i * (span + pw), c = span / 2, crown = dy(zc) - .8, s = Math.max(.6, Math.min(c, crown - base - .5));
    const Rc = (c * c + s * s) / (2 * s);
    // Mycenaean look: corbelled (triangular) openings as at Arkadiko
    arches.push({ zc, c, crown, s, Rc, yc: crown - Rc, ys: crown - s, y: corbel ? (z) => crown - s * Math.min(1, Math.abs(z - zc) / c) : (z) => crown - Rc + Math.sqrt(Math.max(0, Rc * Rc - (z - zc) * (z - zc))) });
  }
  const archAt = (z) => arches.find((a) => Math.abs(z - a.zc) < a.c - 1e-6);
  const zs = new Set();
  const N = Math.max(12, Math.min(22, Math.ceil(len / .8)));
  for (let i = 0; i <= N; i++) zs.add(+(-hl + i * len / N).toFixed(4));
  for (const a of arches) for (let i = 0; i <= 10; i++) zs.add(+(a.zc - a.c + i * a.c / 5).toFixed(4));
  if (pl < hl) { zs.add(+(-pl).toFixed(4)); zs.add(+pl.toFixed(4)); }
  const Z = [...zs].sort((a, b) => a - b);
  const bot = (z, a) => (a ? a.y(z) : base);
  for (let i = 0; i + 1 < Z.length; i++) {
    const z0 = Z[i], z1 = Z[i + 1], a = archAt((z0 + z1) / 2), y0 = dy(z0), y1 = dy(z1);
    // deck (cobbles), inner parapet faces, coping
    if (open((z0 + z1) / 2)) { // (past the parapets: the paving out to the outer faces, the faces up to it)
      poly(p, 'cob', [[-xo(z0), y0, z0], [xo(z0), y0, z0], [xo(z1), y1, z1], [-xo(z1), y1, z1]], G ? G.cob : '#c4baa4', { n: [0, 1, 0] });
      // and a sloping shoulder each side (BRIDGE_APRON.side m at the apron's fall): a street along the quay meets the deck's side on a
      // ramp, not a ledge
      const SD = BRIDGE_APRON.side, dk = SD * BRIDGE_APRON.k;
      for (const sx of [-1, 1]) {
        const X0 = sx * xo(z0), X1 = sx * xo(z1), O0 = sx * (xo(z0) + SD), O1 = sx * (xo(z1) + SD);
        poly(p, BK, [[X0, bot(z0, a), z0], [X1, bot(z1, a), z1], [X1, y1, z1], [X0, y0, z0]], ST, { n: [sx, 0, 0], ao: [base, base + depth * .7, .66], jit: .12 });
        poly(p, 'cob', [[X0, y0, z0], [X1, y1, z1], [O1, y1 - dk, z1], [O0, y0 - dk, z0]], G ? G.cob : '#c4baa4', { n: [0, 1, 0], k: .94 });
        poly(p, BK, [[O0, y0 - dk - 1.4, z0], [O1, y1 - dk - 1.4, z1], [O1, y1 - dk, z1], [O0, y0 - dk, z0]], ST, { n: [sx, 0, 0], ao: [y0 - dk - 1.4, y0 - dk, .7], jit: .1 });
      }
      continue;
    }
    poly(p, 'cob', [[-xi(z0), y0, z0], [xi(z0), y0, z0], [xi(z1), y1, z1], [-xi(z1), y1, z1]], G ? G.cob : '#c4baa4', { n: [0, 1, 0] });
    for (const sx of [-1, 1]) {
      const X0 = sx * xo(z0), X1 = sx * xo(z1), I0 = sx * xi(z0), I1 = sx * xi(z1), n = [sx, 0, 0];
      if (G && PK !== BK) { poly(p, BK, [[X0, bot(z0, a), z0], [X1, bot(z1, a), z1], [X1, y1, z1], [X0, y0, z0]], ST, { n, ao: [base, base + depth * .7, .66], jit: .12 }); poly(p, PK, [[X0, y0, z0], [X1, y1, z1], [X1, y1 + PH, z1], [X0, y0 + PH, z0]], PS, { n }); }
      else poly(p, BK, [[X0, bot(z0, a), z0], [X1, bot(z1, a), z1], [X1, y1 + PH, z1], [X0, y0 + PH, z0]], ST, { n, ao: [base, base + depth * .7, .66], jit: .12 });
      poly(p, PK, [[I0, y0, z0], [I1, y1, z1], [I1, y1 + PH, z1], [I0, y0 + PH, z0]], PS, { n: [-sx, 0, 0], k: .92 });
      const e = .07, T0 = y0 + PH + .14, T1 = y1 + PH + .14;
      poly(p, G ? G.ck : 'ash', [[I0 - sx * e, T0, z0], [X0 + sx * e, T0, z0], [X1 + sx * e, T1, z1], [I1 - sx * e, T1, z1]], CP, { n: [0, 1, 0] });
      poly(p, 'flat', [[X0 + sx * e, y0 + PH, z0], [X1 + sx * e, y1 + PH, z1], [X1 + sx * e, T1, z1], [X0 + sx * e, T0, z0]], G ? CP : '#cfc6ae', { n, k: .95 });
      poly(p, 'flat', [[I0 - sx * e, y0 + PH, z0], [I1 - sx * e, y1 + PH, z1], [I1 - sx * e, T1, z1], [I0 - sx * e, T0, z0]], G ? CP : '#bdb39c', { n: [-sx, 0, 0], k: .85 });
    }
    if (a) { // vault soffit
      const b0 = a.y(z0), b1 = a.y(z1), X = xo((z0 + z1) / 2);
      poly(p, BK, [[-X, b0, z0], [X, b0, z0], [X, b1, z1], [-X, b1, z1]], ST, { n: [0, -1, 0], k: .62 });
    }
  }
  for (const a of arches) {
    // pier faces under the springings, voussoir rings on both faces
    for (const e of [-1, 1]) { const z = a.zc + e * a.c, X = xo(z); poly(p, BK, [[-X, base, z], [X, base, z], [X, a.ys, z], [-X, a.ys, z]], ST, { n: [0, 0, -e], k: .7, ao: [base, base + depth * .7, .6] }); }
    if (corbel) continue;
    const K = 10, t0 = Math.asin(Math.min(1, a.c / a.Rc));
    for (const sx of [-1, 1]) for (let k = 0; k < K; k++) {
      const ta = -t0 + 2 * t0 * k / K, tb = -t0 + 2 * t0 * (k + 1) / K, X = sx * (xo(a.zc) + .03), Q = (t, rr) => [X, a.yc + Math.cos(t) * rr, a.zc + Math.sin(t) * rr];
      poly(p, BK, [Q(ta, a.Rc), Q(tb, a.Rc), Q(tb, a.Rc + .55), Q(ta, a.Rc + .55)], G ? (k % 2 ? CP : G.id === 'cyc' ? '#3478c0' : DK) : k % 2 ? CC.cap : '#d3c9b0', { n: [sx, 0, 0] });
    }
  }
  // cutwaters on the piers, upstream and downstream
  for (let i = 0; i + 1 < arches.length; i++) {
    const zp = arches[i].zc + arches[i].c + pw / 2, yt = Math.min(arches[i].ys, arches[i + 1].ys) + .5;
    for (const sx of [-1, 1]) {
      const X = sx * xo(zp), tip = [X + sx * pw * .8, 0, zp], A = [X, 0, zp - pw / 2], B = [X, 0, zp + pw / 2], at = (q, y) => [q[0], y, q[2]];
      poly(p, BK, [at(A, base), at(tip, base), at(tip, yt), at(A, yt)], ST, { n: [sx, 0, -1], ao: [base, base + depth * .7, .62], jit: .1 });
      poly(p, BK, [at(tip, base), at(B, base), at(B, yt), at(tip, yt)], ST, { n: [sx, 0, 1], ao: [base, base + depth * .7, .62], jit: .1 });
      const apex = [X, yt + 1.0, zp];
      poly(p, BK, [at(A, yt), at(tip, yt), apex], CP, { n: [sx, 1, -1] }); poly(p, BK, [at(tip, yt), at(B, yt), apex], CP, { n: [sx, 1, 1] });
    }
  }
  // ends: abutment faces, newel posts with caps
  for (const e of [-1, 1]) {
    const z = e * hl, X = xo(z), y0 = dy(z);
    poly(p, BK, [[-X, base, z], [X, base, z], [X, y0 - .02, z], [-X, y0 - .02, z]], DK, { n: [0, 0, e], k: .9 });
    const zp = e * pl, y = dy(zp); // (the newels end the parapets)
    for (const sx of [-1, 1]) {
      const nx = sx * (xi(zp) + PT / 2), nz = zp - e * .4, ny = y + PH + .66;
      sbox(p, PK, PT + .3, PH + .5, .8, PS, nx, y + (PH + .5) / 2, nz, { top: CP });
      sbox(p, G ? G.ck : 'ash', PT + .45, .16, .95, CP, nx, y + PH + .58, nz);
      // newel tops in the style: owl-less pyramid caps, pots, horns, small bronze statues
      if (!G || G.id === 'ath') srad(p, 'flat', nx, nz, ny, ny + .39, .26, 0, CP, { seg: 4, a0: Math.PI / 4, a1: Math.PI / 4 + TAU, flat: true });
      else if (G.id === 'myc') hornsC(p, nx, ny, nz, .45, HP, G.tr[2]);
      else if (G.id === 'hel') statuette(r, nx, ny, nz, .5, CC.bronze, e > 0 ? 0 : Math.PI, 1);
      else pot(r, nx, ny, nz, .9, G.id === 'cyc' ? '#c8327a' : PAL.leaf);
    }
  }
  // a little moss on the spandrels
  const R = rng(len * 3 + w);
  for (let k = 0; k < (G && (G.id === 'cyc' || G.id === 'hel') ? 0 : 4); k++) {
    const sx = k % 2 ? 1 : -1, z = (R() - .5) * (len - 3), a = archAt(z), yb = a ? a.y(z) + .3 : base + depth * .5;
    frect(p, 'flat', sx * (xo(z) + .02), yb + .35, z, sx, 0, .6 + R() * .8, .5 + R() * .5, k % 3 ? CC.moss : CC.ivy);
  }
  // stuck87 (Roy 11.11: "areas near bridges make the character get stuck ... you can't pass"): a paved apron runs on from each end,
  // as wide as the flared end, sloping down BRIDGE_APRON.k per metre for BRIDGE_APRON.len m with masonry wing faces under it, so a
  // bank that falls away beside the road (a canal crossed at a slant, a cut river bank) meets the deck on a ramp and not a ledge
  // she cannot step up; where the ground is higher it sinks into it. poi.js addBridge walks the same shape (bridgeApronY)
  for (const e of apron > 0 ? [-1, 1] : []) {
    const z0 = e * hl, z1 = e * (hl + apron), y0 = dy(z0), y1 = bridgeApronY(y0, apron), X = pl < hl ? xo(z0) : xi(z0), yb = y1 - 1.4;
    poly(p, 'cob', [[-X, y0, z0], [X, y0, z0], [X, y1, z1], [-X, y1, z1]], G ? G.cob : '#c4baa4', { n: [0, 1, 0] });
    for (const sx of [-1, 1]) poly(p, BK, [[sx * X, yb, z0], [sx * X, yb, z1], [sx * X, y1, z1], [sx * X, y0, z0]], ST, { n: [sx, 0, 0], ao: [yb, y0, .7], jit: .1 });
    poly(p, BK, [[-X, yb, z1], [X, yb, z1], [X, y1, z1], [-X, y1, z1]], DK, { n: [0, 0, e], k: .9 });
  }
  p.deckY = (z) => (Math.abs(z) <= hl ? dy(z) : null);
  p.deck = { x: 0, z: 0, hw, hd: hl };
  // the parapets' colliders follow their flare at the ends (stuck87, Roy 11.11 "near bridges ... the character gets stuck": one
  // straight box the whole length stood up to .75 m inside the flared parapet there, an unseen post at each corner of the mouth)
  const F0 = pl - FLL, mid = (q) => hw + PT / 2 + fl(q);
  for (const sx of [-1, 1]) {
    if (F0 > 0) rect(p, sx * (hw + PT / 2), 0, PT / 2 + .05, F0);
    for (const e of [-1, 1]) for (const [za, zb] of [[F0, (F0 + pl) / 2], [(F0 + pl) / 2, pl]]) {
      const x0 = sx * mid(za), x1 = sx * mid(zb), z0 = e * za, z1 = e * zb, dx = x1 - x0, dz = z1 - z0;
      rect(p, (x0 + x1) / 2, (z0 + z1) / 2, PT / 2 + .05, Math.hypot(dx, dz) / 2 + .05, Math.atan2(-dx, dz));
    }
  }
  return cdone(p);
}

// Stone canal embankment along local x: coping at y = 0 overhanging toward the water (+z), face down to -depth,
// a bollard or mooring ring now and then. No collider.
export function makeQuay(len = 10, depth = 3) {
  const p = newProp('quay'), r = p.root, hl = len / 2, G = CITY_STYLE < 5 ? gs() : null, QW = G ? (G.id === 'cyc' ? '#cfc9bd' : G.W) : CC.wall, QC = G ? G.cap : CC.cap;
  poly(p, G ? (G.mk === 'wash' ? 'ash' : G.mk) : 'ash', [[-hl, -depth, 0], [hl, -depth, 0], [hl, -.3, 0], [-hl, -.3, 0]], QW, { n: [0, 0, 1], tints: ['#7f8a70', '#7f8a70', QW, QW], ao: [-depth, -depth + 1.4, .7] });
  sbox(p, G ? G.ck : 'ash', len, .32, .95, QC, 0, -.16, -.32, { skip: 'ny nz', f: { pz: G ? QC : '#cfc6ae' } });
  const n = Math.max(1, Math.floor(len / 5));
  for (let k = 0; k < n; k++) {
    const x = -hl + (k + .5) * len / n;
    if (k % 2 === 0) {
      srad(p, 'flat', x, -.35, 0, .5, .2, .17, '#5a5650', { seg: 6 }); srad(p, 'flat', x, -.35, .5, .62, .17, .24, '#5a5650', { seg: 6 });
      sann(p, 'flat', x, -.35, .62, 0, .24, '#6a665e', { seg: 6 });
    } else {
      sbox(p, 'flat', .14, .14, .12, CC.iron, x, -.62, .04);
      const t = mk(r, torusGeo(.17, .035, 3, 8), CC.iron, x, -.82, .07); t.castShadow = false;
    }
  }
  frect(p, 'flat', (n > 1 ? .4 : -.3) * hl, -depth + .9, .015, 0, 1, .7, 1.2, '#6f7a5e');
  return cdone(p);
}

// Tall pole with a crossbar banner in `color` and an emblem (seed picks it). Collider r .25.
export function makeBanner(color = '#b42a2a', seed = 1) {
  if (CITY_STYLE < 5) return gBanner(color, seed);
  const p = newProp('banner'), r = p.root;
  sbox(p, 'ash', .7, .35, .7, CC.cap, 0, .175, 0);
  cyl(r, .07, 5.0, CC.woodD, 0, 2.6, 0, 6);
  srad(p, 'flat', 0, 0, 5.1, 5.45, .11, 0, CC.gold, { seg: 4 });
  banner(p, 0, 4.75, .1, 0, 1, 1.25, 2.7, color, ((seed | 0) % 4 + 4) % 4, true);
  for (const s of [-1, 1]) sbox(p, 'flat', .12, .12, .12, CC.gold, s * .8, 4.78, .12);
  circ(p, 0, 0, .25);
  return cdone(p);
}

// City-square fountain: stepped round (even seeds) or octagonal basin with water, a column carrying a bowl and a small
// statue, water falling from the bowl and spouting from lion-head masks. Collider r 2.7.
export function makeFountain(seed = 1) {
  if (CITY_STYLE < 5) return gFountain(seed);
  const p = newProp('fountain'), r = p.root, R = rng(seed * 9 + 21), oct = seed % 2 === 1, seg = oct ? 8 : 12;
  const A = { seg, a0: oct ? Math.PI / 8 : 0, a1: (oct ? Math.PI / 8 : 0) + TAU, flat: oct }, RB = 2.55, RH = .78, RI = RB - .38, WY = .55;
  const ST = R() < .5 ? CC.cap : '#d9d2c2', WT = '#3f84ad', WL = '#c4e9f5';
  srad(p, 'ash', 0, 0, -.5, .2, RB + .5, RB + .5, CC.wall, A); sann(p, 'ash', 0, 0, .2, RB, RB + .5, CC.walk, A);
  srad(p, 'ash', 0, 0, .2, RH - .14, RB, RB, ST, { ...A, ao: [.2, RH, .82] });
  srad(p, 'ash', 0, 0, RH - .14, RH, RB + .07, RB + .07, CC.cap, A);
  sann(p, 'ash', 0, 0, RH, RI, RB + .07, CC.cap, A);
  srad(p, 'ash', 0, 0, WY - .05, RH, RI, RI, ST, { ...A, inner: true, k: .78 });
  sann(p, 'flat', 0, 0, WY, 0, RI, WT, A);
  for (const rr of [.95, 1.55]) sann(p, 'flat', 0, 0, WY + .01, rr, rr + .07, WL, { seg: 10 });
  // pedestal with lion masks, column, bowl, statue
  const PA = { seg: 8, a0: Math.PI / 8, a1: Math.PI / 8 + TAU, flat: true };
  srad(p, 'ash', 0, 0, WY - .1, 1.25, .75, .75, ST, PA); sann(p, 'ash', 0, 0, 1.25, 0, .82, CC.cap, PA);
  srad(p, 'flat', 0, 0, 1.25, 2.3, .3, .26, '#e6dfcf', { seg: 8 });
  srad(p, 'ash', 0, 0, 2.3, 2.6, .3, 1.05, ST, { seg: 12, k: .9 }); srad(p, 'ash', 0, 0, 2.6, 2.7, 1.05, 1.05, CC.cap, { seg: 12 });
  sann(p, 'flat', 0, 0, 2.66, 0, .98, WT, { seg: 12 });
  srad(p, 'flat', 0, 0, 2.66, 3.05, .2, .16, '#e6dfcf', { seg: 6 });
  const bronze = seed % 3 === 0;
  if (seed % 3 === 2) { srad(p, 'flat', 0, 0, 3.05, 3.7, .22, 0, CC.bronze, { seg: 6 }); ball(r, .2, CC.bronze, 0, 3.1, 0, 0); }
  else statuette(r, 0, 3.05, 0, .85, bronze ? '#9a6a34' : PAL.marble, .6, 1);
  const flow = { basic: true, noShadow: true };
  for (let i = 0; i < 4; i++) {
    const a = (i + .5) / 4 * TAU, c = Math.cos(a), s = Math.sin(a);
    // water curtain falling from the bowl lip
    const P = [[1.02, 2.66], [1.22, 2.3], [1.33, 1.5], [1.38, WY]];
    for (let k = 0; k + 1 < P.length; k++) beam(r, [c * P[k][0], P[k][1], s * P[k][0]], [c * P[k + 1][0], P[k + 1][1], s * P[k + 1][0]], .26, .05, WL, flow);
    sann(p, 'flat', c * 1.38, s * 1.38, WY + .02, .12, .3, '#dff4fb', { seg: 6 });
    // lion mask on the pedestal and its spout arcing into the basin
    const b = (i / 4) * TAU, bc = Math.cos(b), bs = Math.sin(b), m = .75 * Math.cos(Math.PI / 8);
    sbox(p, 'flat', .3, .3, .12, CC.bronze, bc * (m + .04), 1.0, bs * (m + .04), { ry: Math.atan2(bc, bs) });
    const Q = [[m + .12, .98], [1.25, 1.05], [1.75, .85], [2.0, WY]];
    for (let k = 0; k + 1 < Q.length; k++) beam(r, [bc * Q[k][0], Q[k][1], bs * Q[k][0]], [bc * Q[k + 1][0], Q[k + 1][1], bs * Q[k + 1][0]], .07, .07, WL, flow);
    sann(p, 'flat', bc * 2.0, bs * 2.0, WY + .02, .08, .22, '#dff4fb', { seg: 6 });
  }
  circ(p, 0, 0, 2.7);
  return cdone(p);
}

// A town's Doric temple, entered through the dark doorway of its cella (the interior is a separate map). ~10 x 15,
// front (+z) on a three-step stylobate, 6 x 7 columns, pediment relief, tiled roof with acroteria, bronze braziers
// flanking the steps (p.light on one), offerings, ribbons in `color`. p.door is just outside the steps, facing in.
export function makeTownTemple(seed = 1, color = '#b42a2a') {
  if (CITY_STYLE < 5) return gTemple(seed, color);
  const p = newProp('town_temple'), r = p.root, R = rng(seed * 11 + 2);
  const M = '#e6decb', M2 = '#d6cdb6', M3 = '#cbc1a8', SW = 10, SL = 15, Y = 1.05, PW = SW - 1.8, PL = SL - 1.8;
  for (let s = 0; s < 3; s++) sbox(p, 'ash', SW - s * .6, s ? .35 : 1.35, SL - s * .6, s % 2 ? M2 : M3, 0, s ? .175 + s * .35 : -.325, 0, { top: s === 2 ? M : (s % 2 ? M2 : M3), jit: .06 });
  // columns: 6 across the ends, 7 along the sides
  const CH = 5.0, cols = [], cx = (i) => -PW / 2 + .6 + i * (PW - 1.2) / 5, cz = (j) => -PL / 2 + .6 + j * (PL - 1.2) / 6;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) if (i === 0 || i === 5 || j === 0 || j === 6) cols.push([cx(i), cz(j)]);
  for (const [x, z] of cols) {
    sbox(p, 'flat', .95, .14, .95, M2, x, Y + .07, z);
    srad(p, 'flat', x, z, Y + .14, Y + .14 + CH, .4, .33, M, { seg: 8, ao: [Y, Y + 1.6, .86] });
    srad(p, 'flat', x, z, Y + .14 + CH, Y + .34 + CH, .33, .5, M, { seg: 8 });
    sbox(p, 'flat', 1.1, .2, 1.1, M2, x, Y + .44 + CH, z);
  }
  // cella with its doorway: dark, a warm glow deep inside, bronze leaves folded back
  const EY = Y + .54 + CH, CW = 2.9, CZ0 = -PL / 2 + 2.0, CZ1 = PL / 2 - 2.6, DW = 2.4, DH = 3.6;
  sbox(p, 'ash', CW * 2, EY - Y, CZ1 - CZ0, M2, 0, (EY + Y) / 2, (CZ0 + CZ1) / 2, { skip: 'ny py pz', jit: .08 });
  for (const s of [-1, 1]) poly(p, 'ash', s < 0 ? [[-CW, Y, CZ1], [-DW / 2, Y, CZ1], [-DW / 2, EY, CZ1], [-CW, EY, CZ1]] : [[DW / 2, Y, CZ1], [CW, Y, CZ1], [CW, EY, CZ1], [DW / 2, EY, CZ1]], M2, { n: [0, 0, 1], jit: .08 });
  poly(p, 'ash', [[-DW / 2, Y + DH, CZ1], [DW / 2, Y + DH, CZ1], [DW / 2, EY, CZ1], [-DW / 2, EY, CZ1]], M2, { n: [0, 0, 1] });
  for (const s of [-1, 1]) { sbox(p, 'flat', .5, EY - Y, .5, M, s * (CW - .2), (EY + Y) / 2, CZ1 + .05, { skip: 'ny' }); poly(p, 'flat', [[s * DW / 2, Y, CZ1], [s * DW / 2, Y, CZ1 - .9], [s * DW / 2, Y + DH, CZ1 - .9], [s * DW / 2, Y + DH, CZ1]], '#3a2a1c', { n: [-s, 0, 0] }); }
  poly(p, 'flat', [[-DW / 2, Y + DH, CZ1], [DW / 2, Y + DH, CZ1], [DW / 2, Y + DH, CZ1 - .9], [-DW / 2, Y + DH, CZ1 - .9]], '#22180f', { n: [0, -1, 0] });
  frect(p, 'glow', 0, Y + DH / 2, CZ1 - .9, 0, 1, DW, DH, '#2a170b', { tints: ['#7a4416', '#7a4416', '#1e1209', '#1e1209'] });
  frect(p, 'glow', 0, Y + 1.2, CZ1 - .88, 0, 1, .9, 1.6, '#b8742c', { tints: ['#c8843a', '#c8843a', '#5a3214', '#5a3214'] });
  for (const s of [-1, 1]) poly(p, 'flat', [[s * DW / 2, Y + .02, CZ1 - .02], [s * (DW / 2 - .55), Y + .02, CZ1 - .85], [s * (DW / 2 - .55), Y + DH - .1, CZ1 - .85], [s * DW / 2, Y + DH - .1, CZ1 - .02]], CC.bronze, { n: [-s, 0, 1], k: .75 });
  sbox(p, 'flat', DW + .7, .4, .25, M, 0, Y + DH + .2, CZ1 + .13); for (const s of [-1, 1]) sbox(p, 'flat', .3, DH, .2, M, s * (DW / 2 + .15), Y + DH / 2, CZ1 + .1, { skip: 'ny' });
  sbox(p, 'flat', DW + 1.0, .14, .4, M2, 0, Y + DH + .47, CZ1 + .2);
  // entablature: architrave, triglyph frieze, cornice
  sbox(p, 'flat', PW, .6, PL, M2, 0, EY + .3, 0, { skip: 'ny' });
  sbox(p, 'flat', PW + .02, .55, PL + .02, M, 0, EY + .875, 0, { skip: 'ny' });
  for (const [nx, nz, L] of [[0, 1, PW], [0, -1, PW], [1, 0, PL], [-1, 0, PL]]) {
    const F = { x: nx * (PW / 2 + .02), z: nz * (PL / 2 + .02), nx, nz }, n = Math.round(L / .7);
    for (let i = 0; i <= n; i++) { const u = -L / 2 + .2 + i * (L - .4) / n; ff(p, 'flat', F, u, EY + .875, .005, .26, .5, '#3a5a86'); if (i < n) ff(p, 'flat', F, u + (L - .4) / n / 2, EY + .875, .004, .3, .36, i % 3 === 1 ? '#efe8d6' : M); }
  }
  sbox(p, 'flat', PW + .45, .22, PL + .45, M2, 0, EY + 1.26, 0);
  // roof, pediments with a relief, acroteria
  const RY = EY + 1.37, RH = 2.1;
  sgable(p, 'tile', PL + .5, PW + .5, RH, CC.tile, 0, RY, 0, { ry: HP, edge: M2, ridge: CC.tileD });
  for (const e of [-1, 1]) {
    const z = e * (PL / 2 + .1), n = [0, 0, e];
    poly(p, 'flat', [[-PW / 2 + .1, RY + .02, z], [PW / 2 - .1, RY + .02, z], [0, RY + RH - .2, z]], '#3d6390', { n });
    poly(p, 'flat', [[-PW / 2 - .25, RY - .02, z + e * .1], [PW / 2 + .25, RY - .02, z + e * .1], [PW / 2 + .25, RY + .12, z + e * .1], [-PW / 2 - .25, RY + .12, z + e * .1]], M, { n });
    const F = { x: 0, z: z + e * .03, nx: 0, nz: e }, W2 = '#efe8d6', G2 = CC.gold;
    ff(p, 'flat', F, 0, RY + .78, 0, .34, 1.1, W2); vdisc(p, 0, RY + 1.45, z + e * .04, 0, e, .17, W2, 6);
    fpoly(p, 'flat', F, [[-.6, RY + .15], [-.25, RY + .15], [-.32, RY + 1.0], [-.5, RY + 1.0]], 0, W2); fpoly(p, 'flat', F, [[.25, RY + .15], [.6, RY + .15], [.5, RY + 1.0], [.32, RY + 1.0]], 0, W2);
    for (const s of [-1, 1]) { fpoly(p, 'flat', F, [[s * 1.0, RY + .15], [s * 2.6, RY + .15], [s * 2.4, RY + .45], [s * 1.15, RY + .6]], 0, W2); vdisc(p, s * 1.0, RY + .7, z + e * .04, 0, e, .15, W2, 6); fpoly(p, 'flat', F, [[s * 3.2, RY + .12], [s * 3.6, RY + .12], [s * 3.4, RY + .35]], 0, G2); }
    // acroteria: a palmette at the apex, small ones at the corners (both faces)
    for (const d of [1, -1]) {
      const az = z + e * .02, pal = (x, y, s2) => { const P = [[x, y, az]]; for (let k = 0; k <= 4; k++) { const a = Math.PI * (.15 + .7 * k / 4); P.push([x + Math.cos(a) * .55 * s2, y + Math.sin(a) * .7 * s2, az]); } poly(p, 'flat', P, CC.tile2, { n: [0, 0, d] }); };
      pal(0, RY + RH + .05, 1); pal(-PW / 2 - .1, RY + .1, .6); pal(PW / 2 + .1, RY + .1, .6);
    }
    vdisc(p, 0, RY + RH + .35, z + e * .05, 0, e, .14, CC.gold, 6);
  }
  // front steps up the stylobate face, braziers, offerings, ribbons in `color`
  const FZ = SL / 2, BZ = FZ + .75;
  const flames = [], bg = pivot(r, 0, .3, 0);
  for (const s of [-1, 1]) { sbox(p, 'ash', .8, .3, .8, M2, s * 3.1, .15, BZ); flames.push(tripod(bg, s * 3.1, BZ, 1.25, PAL.bronze, FIRE, .9)); }
  jar(p, -2.05, FZ + .45, 1.0, CC.tile); jar(p, -1.55, FZ + .75, .8, '#2e2a26'); jar(p, 1.85, FZ + .5, .95, CC.tile);
  srad(p, 'plank', 2.2, FZ + 1.1, 0, .25, .3, .36, '#b89060', { seg: 7 });
  for (let i = 0; i < 5; i++) sbox(p, 'flat', .14, .14, .14, ['#c8382c', '#e8a33a', '#9ac04a', '#6a3a7a'][i % 4], 2.2 + (R() - .5) * .4, .32, FZ + 1.1 + (R() - .5) * .4);
  for (let i = 0; i < 6; i++) sbox(p, 'flat', .12, .1, .12, ['#e04848', '#f2e6c4', '#e8a33a'][i % 3], -.9 + R() * 1.8, Y + .05, FZ - .55 - R() * .3);
  for (const i of [2, 3]) {
    const x = cx(i), z = cz(6);
    srad(p, 'flat', x, z, Y + 3.0, Y + 3.3, .42, .41, color, { seg: 8 });
    for (const s of [-1, 1]) poly(p, 'flat', [[x + s * .05, Y + 3.1, z + .42], [x + s * .2, Y + 3.1, z + .42], [x + s * .28, Y + 1.7, z + .44], [x + s * .1, Y + 1.75, z + .44]], color, { n: [0, 0, 1] });
  }
  p.flames = flames; p.flicker = 1;
  p.update = (dt, t) => { p.flicker = flick(flames[0], t); flick(flames[1], t + 1.7); };
  p.light = anchor(r, 3.1, 2.2, BZ); p.lightColor = '#ffb35a';
  const DZ = FZ + 1.0;
  p.door = anchor(r, 0, 0, DZ, Math.PI); r.userData.door = { x: 0, z: DZ };
  rect(p, 0, 0, SW / 2, SL / 2 + .1);
  for (const s of [-1, 1]) circ(p, s * 3.1, BZ, .55);
  return cdone(p);
}

// ================================================================== GREEK CITY STYLES
// The walled-city makers above hand over to the g* builders here unless CITY_STYLE is 5 (the older medieval look). Each
// style is a palette plus a few shape choices: masonry (mk), house walls (hk) and socle (sk), roof ('hip' low terracotta
// with antefixes, 'gable', 'flat' whitewashed with a parapet, 'flatH' Minoan flat roof with horns of consecration),
// column order, painted band, merlon shape, tower crowns [round, square], gate and temple type, greenery.
const GS = [
  { id: 'ath', mk: 'ash', ck: 'ash', W: '#efe7d4', W2: '#d8cfb9', cap: '#fbf8ef', walk: '#e6dece', rub: '#a39983', bat: false, sh: .8,
    hk: 'plas', hw: ['#f1e9d8', '#ede3cd', '#f4eee2', '#e9dfc8'], sk: 'ash', soc: ['#d2c8b2', '#cbc0a8'],
    roof: 'hip', gab: .75, pitch: .36, rf: ['#c4643c', '#bb5a36', '#cc6e44'], rfE: '#8a4426', anti: '#efe9da',
    door: ['#5a3a26', '#6e4629', '#4a3020', '#7a3a2a'], shut: ['#6e4629'], win: 'grille',
    col: 'doric', cT: '#efe9dc', cC: '#e4dcc8', tr: ['#a8322a', '#1f2633', '#efe9da'], band: 'meander', merl: 'rect', mcap: 'slab',
    tow: ['cren', 'roof'], gtow: [true, 'roof'], gate: 'lintel', temple: 'peri', tcol: 'doric', tm: ['#ece6d6', '#ddd5c2', '#cfc6b0'],
    ped: '#3d6390', fri: '#2a3550', green: 'olive', cob: '#cfc6b0', gold: '#d9a63a', cpaint: ['#2c3d5c', '#a8322a', '#d9a63a'] },
  { id: 'cyc', mk: 'wash', ck: 'wash', W: '#f2f0ea', W2: '#e0ddd4', cap: '#fbfaf7', walk: '#e9e6de', rub: '#8f8c84', bat: true, sh: .3,
    hk: 'wash', hw: ['#f7f5ef', '#f3f1ea', '#fbf9f4'], sk: 'wash', soc: ['#c9ccd0', '#d3d1ca'],
    roof: 'flat', rf: ['#efede6'], rfE: '#d8d5cc',
    door: ['#2f6fb3', '#2a62a8', '#3478c0', '#2f8fae', '#3a8a5a'], shut: ['#2f6fb3', '#2a62a8', '#3478c0', '#2f8fae'], win: 'shutter',
    col: 'pier', cT: '#f7f5ef', cC: '#ffffff', tr: ['#2f6fb3', '#f7f5ef', '#2f6fb3'], band: 'blue', merl: 'smooth',
    tow: ['dome', 'cren'], gtow: [false, 'dome'], gate: 'arch', temple: 'dome', tcol: 'ionic', tm: ['#f8f6f0', '#ecead2', '#dedcd4'],
    ped: '#2f6fb3', fri: '#2f6fb3', dome: '#2f6fb3', green: 'bougain', cob: '#dcdad4', gold: '#d9a63a' },
  { id: 'myc', mk: 'cyc', ck: 'ash', wk: 'rub', W: '#b4a78c', W2: '#9e9178', cap: '#cbbfa2', walk: '#bcaf94', rub: '#867b67', bat: true, sh: .9,
    hk: 'plas', hw: ['#e0b46a', '#d8a050', '#e8c890', '#c88a48', '#c46a42', '#ead2a4'], sk: 'cyc', soc: ['#b2a589', '#a89a7e'],
    roof: 'flatH', rf: ['#e4d0a4'], rfE: '#8a2a1e',
    door: ['#6a2a1e', '#4e3420'], shut: ['#a8322a'], win: 'red',
    col: 'minoan', cT: '#a8322a', cC: '#221c1a', tr: ['#a8322a', '#24346a', '#ecdcb4'], band: 'spiral', merl: 'none',
    tow: ['cyclo', 'cyclo'], gtow: [true, 'cyclo'], gate: 'lion', temple: 'megaron', tcol: 'minoan', tm: ['#e3c48c', '#cbbfa2', '#b4a78c'],
    ped: '#a8322a', fri: '#24346a', green: 'cypress', cob: '#bfb196', gold: '#d9a63a' },
  { id: 'hel', mk: 'iso', ck: 'iso', W: '#d6ccb6', W2: '#bdb29c', cap: '#ece5d4', walk: '#cdc4af', rub: '#968c78', bat: false, sh: 1.0,
    hk: 'plas', hw: ['#ece4d2', '#e7dcc5', '#f0e9da', '#e2d6bf'], sk: 'plas', soc: ['#8a3e30', '#4e5c74', '#9a5a3c', '#7a4a3c'],
    roof: 'hip', pitch: .4, rf: ['#b25c3e', '#ba6646', '#a8543a'], rfE: '#5e3022', anti: '#ece4d0',
    door: ['#8a5a32', '#7a4e2c', '#94643a'], shut: ['#4e5c74', '#7a3a30'], win: 'grille', bronzeDoor: true, sqTow: true,
    col: 'ionic', cT: '#f2ece0', cC: '#d9a63a', tr: ['#943a2c', '#34508a', '#d9a63a'], band: 'hell', merl: 'greek', mcap: 'slab',
    tow: ['roof', 'roof'], gtow: [true, 'roof'], gate: 'propylon', temple: 'peri', tcol: 'ionic', tm: ['#f2ece0', '#e2dacb', '#cfc6b4'],
    ped: '#34508a', fri: '#34508a', green: 'cypress', statues: true, cob: '#d3cab6', gold: '#d9a63a', cpaint: ['#34508a', '#943a2c', '#d9a63a'] },
  { id: 'rus', mk: 'fld', ck: 'ash', W: '#e2bc82', W2: '#ccaa74', cap: '#f0daae', walk: '#dcc39a', rub: '#a88c68', bat: true, sh: 0,
    hk: 'fld', hw: ['#e2bc82', '#d8b47a', '#e6c48e', '#d2ac70'], sk: 'fld', soc: ['#c8a676'],
    roof: 'gable', pitch: .5, rf: ['#b8643a', '#a85a36', '#c0703e', '#9e5232'], rfE: '#6e3a22',
    door: ['#5a3a26', '#3f5a3a', '#6e4629', '#4a5a6a'], shut: ['#4a6a3a', '#5a3a26', '#3f6a5a', '#6a4a2a'], win: 'shutter',
    col: 'post', cT: '#e4cc9c', cC: '#e4cc9c', tr: ['#8a4a2a', '#e4cc9c', '#e4cc9c'], band: 'none', merl: 'tile', mcap: 'none',
    tow: ['cren', 'roof'], gtow: [true, 'cren'], gate: 'rustic', temple: 'pro', tcol: 'doric', tm: ['#e8d2a4', '#d8bc8c', '#c8a878'],
    ped: '#e0c896', fri: '#6a4428', green: 'vine', cob: '#c9b48e', gold: '#d9a63a' },
];
const gs = () => GS[CITY_STYLE] || GS[0];
const gpick = (R, a) => a[Math.floor(R() * a.length) % a.length];

// ---- style details
// a column of the style's order standing on (x, z) from y0, total height H (capital included), lower radius rad
const CAPH = { doric: .34, ionic: .3, minoan: .5, pier: .16, post: .16 };
// fluted shaft: n flutes cut as shallow V grooves (arris at r, floor at r * .88), each flute a lit and a shaded wall, so
// the silhouette and the facets both read as fluting at game pixel size. Entasis: holds its radius for the lower third,
// then tapers to r1 (o.one: a single taper, for small columns). o.ao darkens toward the foot.
function gshaft(p, x, z, y0, y1, r0, r1, n, c, o = {}) {
  const ys = o.one ? [y0, y1] : [y0, y0 + (y1 - y0) * .34, y1], rs = o.one ? [r0, r1] : [r0, r0 * .985, r1], m = n * 2, g = o.g ?? .88;
  for (let s = 0; s + 1 < ys.length; s++) for (let i = 0; i < m; i++) {
    const a0 = i / m * TAU, a1 = (i + 1) / m * TAU, am = (a0 + a1) / 2, f0 = i % 2 ? g : 1, f1 = i % 2 ? 1 : g;
    const P = (a, r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    poly(p, 'marb', [P(a0, rs[s] * f0, ys[s]), P(a1, rs[s] * f1, ys[s]), P(a1, rs[s + 1] * f1, ys[s + 1]), P(a0, rs[s + 1] * f0, ys[s + 1])], c, { n: [Math.cos(am), 0, Math.sin(am)], k: (i % 2 ? .84 : 1.03) * 1.05, ao: o.ao }); // weathered marble (round 20; was flat)
  }
}
// band of alternating tints around a column (egg-and-dart, painted annulets): ring of seg parts from y0 (r0) to y1 (r1)
function gring(p, x, z, y0, y1, r0, r1, tints, seg = 8) { for (let i = 0; i < seg; i++) srad(p, 'flat', x, z, y0, y1, r0, r1, tints[i % tints.length], { seg: 1, a0: i / seg * TAU, a1: (i + 1) / seg * TAU }); }
// Ionic volute on a face looking along (0, d): marble roll, painted channel spiralling in (an offset inner disc), gilt eye
// (s: which end, outward along the capital's width; tn: a capital turned a quarter, its volutes facing along x)
function volute(p, x, y, z, d, s, vr, c, ch, eye, lo, tn = false) {
  const nx = tn ? d : 0, nz = tn ? 0 : d, wx = tn ? 0 : s, wz = tn ? s : 0, V = (w, dy, e, r, t, n) => vdisc(p, x + wx * w + nx * e, y + dy, z + wz * w + nz * e, nx, nz, r, t, n);
  V(0, 0, .01, vr, c, 8);
  V(-vr * .05, -vr * .06, .02, vr * .82, ch, lo ? 6 : 8);
  V(vr * .02, vr * .02, .03, vr * .68, c, lo ? 6 : 8);
  if (lo) return;
  V(-vr * .04, -vr * .04, .04, vr * .46, ch, 6);
  V(vr * .02, vr * .02, .05, vr * .32, c, 6);
  V(0, 0, .06, vr * .16, eye, 4);
}
// The Greek orders in merged geometry. Ionic: Attic base (plinth, torus, scotia, torus), fluted shaft with entasis, capital
// with an astragal, a painted egg-and-dart echinus, a cushion with volutes on its front and back and a painted abacus.
// Doric: no base, fluted shaft, red annulet band, cushion echinus, square abacus. Small columns (rad < .25, porches) get
// fewer flutes and parts. o.paint [channel, egg ground, gold] overrides the style's painted accents; o.cap false: broken.
function gcol(p, S, x, z, y0, H, rad, o = {}) {
  const ord = o.ord || S.col, c = o.c || S.cT, k = o.k || S.cC, A = { seg: o.seg || 8 }, lo = rad < .25;
  if (ord === 'ionic' || ord === 'doric') {
    const [PB, PR, PG] = o.paint || S.cpaint || [k, k, k], ao = [y0, y0 + 1.6, .82], n = o.fl || (lo ? 6 : ord === 'doric' ? 10 : 9);
    if (ord === 'ionic') {
      const cH = rad * 1.45, t = y0 + H - cH, b = rad * (lo ? .55 : .8), r1 = rad * .84;
      const pl = b * .32; sbox(p, 'flat', rad * 2.75, pl, rad * 2.75, c, x, y0 + pl / 2, z, { k: .93 });
      if (lo) { srad(p, 'flat', x, z, y0 + pl, y0 + b * .7, rad * 1.32, rad * 1.3, c, A); srad(p, 'flat', x, z, y0 + b * .7, y0 + b, rad * 1.3, rad * 1.05, c, A); }
      else {
        const T = (a, e) => y0 + pl + (b - pl) * a; // torus, scotia (shaded hollow), upper torus
        srad(p, 'flat', x, z, T(0), T(.25), rad * 1.32, rad * 1.36, c, A); srad(p, 'flat', x, z, T(.25), T(.45), rad * 1.36, rad * 1.18, c, A);
        srad(p, 'flat', x, z, T(.45), T(.62), rad * 1.08, rad * 1.1, c, { ...A, k: .72 });
        srad(p, 'flat', x, z, T(.62), T(.8), rad * 1.2, rad * 1.2, c, A); srad(p, 'flat', x, z, T(.8), T(1), rad * 1.2, rad * 1.02, c, A);
      }
      if (o.cap === false) { gshaft(p, x, z, y0 + b, y0 + H, rad, rad * (1 - .16 * H / 6), n, c, { ao, one: lo }); sann(p, 'flat', x, z, y0 + H, 0, rad * .95, c, { seg: 7, k: .8 }); return; }
      gshaft(p, x, z, y0 + b, t, rad, r1, n, c, { ao, one: lo });
      if (!lo) srad(p, 'flat', x, z, t - rad * .1, t, r1 * 1.07, r1 * 1.07, PG, { seg: 8 }); // astragal (bead) under the echinus
      gring(p, x, z, t, t + cH * .32, r1 * 1.05, r1 * 1.3, [c, PR], 8); // egg-and-dart
      const cy0 = t + cH * .26, cy1 = t + cH * .82, cw = rad * 1.6, cd = rad * 1.02;
      const tn = !!o.turn, ry = tn ? HP : 0, ax = tn ? 0 : 1, az = tn ? 1 : 0; // o.turn: volutes face along x (a temple's flanks)
      sbox(p, 'flat', cw * 2, cy1 - cy0, cd * 2, c, x, (cy0 + cy1) / 2, z, { ry, f: { px: '#d8ccb4', nx: '#d8ccb4' } }); // cushion; its rolled ends shaded
      for (const s of [-1, 1]) {
        sbox(p, 'flat', .02, (cy1 - cy0) * .7, cd * .55, PG, x + ax * s * (cw + .005), (cy0 + cy1) / 2, z + az * s * (cw + .005), { ry, skip: 'ny py' }); // balteus on the bolster
        for (const d of [-1, 1]) volute(p, x + ax * s * rad * 1.08 + az * d * cd, cy0 + cH * .06, z + az * s * rad * 1.08 + ax * d * cd, d, s, rad * .6, c, PB, PG, lo, tn);
      }
      const ab = cH * .18; sbox(p, 'flat', rad * 2.5, ab, rad * 2.5, PR, x, y0 + H - ab / 2, z, { top: c, k: .95 });
      return;
    }
    // doric
    const cH = rad * 1.05, t = y0 + H - cH, r1 = rad * .78;
    if (o.cap === false) { gshaft(p, x, z, y0, y0 + H, rad, rad * (1 - .2 * H / 6), n, c, { ao, one: lo, g: .9 }); sann(p, 'flat', x, z, y0 + H, 0, rad * .95, c, { seg: 7, k: .8 }); return; }
    gshaft(p, x, z, y0, t, rad, r1, n, c, { ao, one: lo, g: .9 });
    srad(p, 'flat', x, z, t - cH * .2, t - cH * .08, r1 * 1.01, r1 * 1.01, PR, { seg: 8 }); // painted annulets at the neck
    srad(p, 'flat', x, z, t, t + cH * .38, r1 * 1.0, r1 * 1.42, c, A); srad(p, 'flat', x, z, t + cH * .38, t + cH * .6, r1 * 1.42, r1 * 1.46, c, A); // cushion echinus
    sbox(p, 'flat', r1 * 3.0, cH * .4, r1 * 3.0, k, x, y0 + H - cH * .2, z);
    return;
  }
  const h = H - CAPH[ord], t = y0 + h;
  if (ord === 'minoan') { // tapering downward, black cushion capital
    srad(p, 'flat', x, z, y0, y0 + .1, rad * 1.15, rad * 1.15, k, A);
    srad(p, 'flat', x, z, y0 + .1, t, rad * .78, rad * 1.12, c, { ...A, ao: [y0, y0 + 1.5, .82] });
    srad(p, 'flat', x, z, t, t + .2, rad * 1.12, rad * 1.5, k, A); srad(p, 'flat', x, z, t + .2, t + .32, rad * 1.5, rad * 1.35, k, A);
    sbox(p, 'flat', rad * 3, .18, rad * 3, k, x, t + .41, z);
  } else if (ord === 'pier') {
    sbox(p, S.ck, rad * 2, h, rad * 2, c, x, y0 + h / 2, z, { skip: 'ny py' }); sbox(p, S.ck, rad * 2.5, .16, rad * 2.5, k, x, t + .08, z);
  } else if (ord === 'post') {
    sbox(p, S.ck, rad * 2.3, .3, rad * 2.3, S.cap, x, y0 + .15, z, { skip: 'ny' });
    sbox(p, 'plank', rad * 1.4, h - .3, rad * 1.4, CC.wood, x, y0 + .3 + (h - .3) / 2, z, { skip: 'ny py' });
    sbox(p, 'flat', rad * 3.2, .16, rad * 1.6, CC.woodD, x, t + .08, z);
  }
}
// Ionic entablature dressing on face F (length L) of an architrave EY..EY + .6 and a frieze EY + .6..EY + 1.15 (the caller's
// boxes): three stepped fasciae under a gilt moulding, a marble procession on the painted frieze, a dentil course and a
// red sima on the cornice (which overhangs the face by about .22)
function ionicEnt(p, S, F, L, EY, M) {
  for (const [y, h, k] of [[.1, .2, .84], [.3, .2, .95], [.49, .18, 1.06]]) ff(p, 'flat', F, 0, EY + y, .006, L, h, M, { k });
  ff(p, 'flat', F, 0, EY + .605, .012, L, .05, S.gold);
  const n = Math.max(3, Math.round(L / .5)), P = L / n, fy = EY + .67, FC = '#ece4d0';
  for (let i = 0; i < n; i++) {
    const u = -L / 2 + (i + .5) * P, s = 1; // all walking one way
    if (i % 4 === 3) { fpoly(p, 'flat', F, [[u - .2, fy + .1], [u + .2, fy + .1], [u + .24 * s, fy + .3], [u - .14 * s, fy + .26]], .012, FC); fpoly(p, 'flat', F, [[u + .16 * s, fy + .26], [u + .3 * s, fy + .4], [u + .22 * s, fy + .22]], .012, FC); continue; } // a horse
    fpoly(p, 'flat', F, [[u - .12, fy], [u + .12, fy], [u + .06 + s * .04, fy + .3], [u - .06 + s * .04, fy + .3]], .012, FC);
    const [hx, hz] = fq(F, u + s * .04, .012); vdisc(p, hx, fy + .37, hz, F.nx, F.nz, .065, FC, 5);
  }
  const nd = Math.round(L / .22); ff(p, 'flat', F, 0, EY + 1.1, .008, L, .09, '#7a7262');
  for (let i = 0; i < nd; i++) ff(p, 'flat', F, -L / 2 + (i + .5) * L / nd, EY + 1.1, .012, .12, .09, M, { k: 1.05 });
  ff(p, 'flat', F, 0, EY + 1.31, .225, L + .44, .1, S.tr[0]);
}
// Doric frieze dressing on face F (length L) of a frieze box centred at height y, h high, over an architrave: painted
// triglyphs (with their grooves and the regulae below) between metopes, every other one a red-ground relief, and mutules
function doricEnt(p, F, L, y, h, M, TG = '#2f4a72') {
  const n = Math.max(2, Math.round(L / (h * 1.8))), tw = h * .6, P = (L - tw) / n;
  for (let i = 0; i <= n; i++) {
    const u = -L / 2 + tw / 2 + i * P;
    ff(p, 'flat', F, u, y, .012, tw, h, TG); for (const g of [-1, 1]) ff(p, 'flat', F, u + g * tw * .17, y - h * .05, .018, tw * .1, h * .8, '#1a2840');
    ff(p, 'flat', F, u, y - h / 2 - .07, .012, tw, .06, TG); ff(p, 'flat', F, u, y + h / 2 + .19, .2, tw, .05, TG); // regula, mutule
    if (i < n && i % 2 === 0) { const um = u + P / 2, mw = P - tw - .06; ff(p, 'flat', F, um, y, .008, mw, h * .86, '#9a3a2c'); fpoly(p, 'flat', F, [[um - mw * .3, y - h * .4], [um + mw * .05, y - h * .4], [um + mw * .1, y + h * .25], [um - mw * .2, y + h * .3]], .014, M); fpoly(p, 'flat', F, [[um + mw * .05, y - h * .4], [um + mw * .35, y - h * .4], [um + mw * .3, y], [um + mw * .1, y + h * .1]], .014, M); }
  }
  ff(p, 'flat', F, 0, y - h / 2 - .02, .014, L, .04, '#9a3a2c'); // taenia
}
// white palmette antefixes along all four eaves of a roof whose eaves enclose LX x LZ round (x, z) at height y
function antefixes(p, x, z, LX, LZ, y, col, step = .62) {
  for (const [ax, L, W] of [[0, LX, LZ], [1, LZ, LX]]) for (const e of [-1, 1]) {
    const n = Math.max(2, Math.round(L / step));
    for (let i = 0; i <= n; i++) {
      const u = -L / 2 + i * L / n, nx = ax ? e : 0, nz = ax ? 0 : e, px = x + (ax ? e * W / 2 : u), pz = z + (ax ? u : e * W / 2), tx = nz * .13, tz = -nx * .13;
      poly(p, 'flat', [[px - tx, y - .05, pz - tz], [px + tx, y - .05, pz + tz], [px, y + .24, pz]], col, { n: [nx, 0, nz] });
    }
  }
}
// painted Greek key on face F from u0 to u1, centred at height y, band height h: ground bg, key fg
function meander(p, F, u0, u1, y, h, bg, fg, d = .03) {
  ff(p, 'flat', F, (u0 + u1) / 2, y, d, u1 - u0, h, bg);
  const P = h * 1.2, n = Math.max(1, Math.floor((u1 - u0 - h * .3) / P)), t = h * .16, y0 = y - h / 2 + h * .12, H = h * .76, o0 = u0 + (u1 - u0 - n * P) / 2;
  const q = (a, b, c, e) => ff(p, 'flat', F, o0 + (a + b) / 2, y0 + (c + e) / 2, d + .006, b - a, e - c, fg);
  for (let i = 0; i < n; i++) {
    const u = i * P;
    q(u, u + P, 0, t); q(u, u + t, 0, H); q(u, u + P * .74, H - t, H); q(u + P * .74 - t, u + P * .74, H * .4, H); q(u + P * .38, u + P * .74, H * .4, H * .4 + t);
  }
}
// running spirals (Mycenaean): discs with a ground-coloured eye on a band
function spirals(p, F, u0, u1, y, h, bg, fg) {
  ff(p, 'flat', F, (u0 + u1) / 2, y, .02, u1 - u0, h, bg);
  const P = h * 1.25, n = Math.max(1, Math.floor((u1 - u0) / P)), o0 = u0 + (u1 - u0 - n * P) / 2 + P / 2;
  for (let i = 0; i < n; i++) {
    const [x, z] = fq(F, o0 + i * P, .03), [x2, z2] = fq(F, o0 + i * P, .036);
    vdisc(p, x, y, z, F.nx, F.nz, h * .36, fg, 6); vdisc(p, x2, y, z2, F.nx, F.nz, h * .14, bg, 5);
  }
}
// the style's painted band on a face (nothing for the rustic look)
function gband(p, S, F, u0, u1, y, h) {
  if (S.band === 'meander') meander(p, F, u0, u1, y, h, S.tr[0], S.tr[1]);
  else if (S.band === 'hell') { meander(p, F, u0, u1, y, h, S.tr[1], S.gold); ff(p, 'flat', F, (u0 + u1) / 2, y - h / 2 - .06, .03, u1 - u0, .12, S.tr[0]); }
  else if (S.band === 'blue') ff(p, 'flat', F, (u0 + u1) / 2, y, .02, u1 - u0, h * .4, S.tr[0]);
  else if (S.band === 'spiral') spirals(p, F, u0, u1, y, h, S.tr[0], S.tr[2]);
}
// small window high in a wall: frame, dark opening, then grille bars, shutters, a red frame or a painted lintel band
function gwin(p, S, F, u, y, SH, o = {}) {
  const w = o.w ?? .55, h = o.h ?? .7, red = S.win === 'red', fr = red ? S.tr[0] : S.win === 'painted' ? S.tr[1] : S.cap;
  ff(p, 'flat', F, u, y, .02, w + .22, h + .22, fr);
  ff(p, 'flat', F, u, y, .035, w, h, CC.glass);
  if (S.win === 'grille' || red) for (const k of [-1, 1]) ff(p, 'flat', F, u + k * w / 6, y, .045, .06, h, red ? '#221c1a' : CC.woodD);
  if (S.win === 'shutter') for (const s of [-1, 1]) ff(p, 'plank', F, u + s * (w * .75 + .13), y, .03, w * .5, h + .04, SH);
  if (S.win === 'painted') ff(p, 'flat', F, u, y + h / 2 + .2, .025, w + .4, .1, S.gold);
  fbx(p, S.ck, F, u, y - h / 2 - .12, .07, w + .32, .09, .16, red ? CC.woodD : S.cap);
}
// door with a frame, a projecting lintel (with a small pediment in the Athenian and Hellenistic looks) and a step; o.y lifts it
function gdoor(p, S, F, u, DC, o = {}) {
  const w = o.w ?? 1.0, h = o.h ?? 2.1, y = o.y ?? 0, fr = o.fr || (S.win === 'red' ? S.tr[0] : S.cap), bz = S.bronzeDoor && !o.wood;
  ff(p, 'flat', F, u, y + (h + .22) / 2, .02, w + .36, h + .22, fr);
  ff(p, 'flat', F, u, y + h / 2, .03, w + .04, h, '#241a12');
  ff(p, bz ? 'flat' : 'plank', F, u, y + h / 2 - .02, .045, w, h - .06, bz ? CC.bronze : DC);
  if (bz) { for (const yy of [.3, .68]) for (const uu of [-.24, .24]) ff(p, 'flat', F, u + uu * w, y + h * yy, .052, w * .36, h * .26, '#8a5424'); }
  else ff(p, 'flat', F, u, y + h * .55, .052, w * .92, .07, S.id === 'cyc' ? '#1e4a80' : CC.woodD);
  fbx(p, 'flat', F, u + w * .3, y + h * .5, .08, .07, .07, .07, S.gold);
  fbx(p, S.ck, F, u, y + h + .2, .1, w + .6, .2, .2, S.id === 'myc' ? CC.woodD : S.cap);
  if (o.ped !== false && (S.id === 'ath' || S.id === 'hel')) fpoly(p, 'flat', F, [[u - w / 2 - .3, y + h + .3], [u + w / 2 + .3, y + h + .3], [u, y + h + .7]], .12, S.id === 'hel' ? S.tr[0] : S.cap);
  if (o.step !== false && y === 0) fbx(p, S.ck, F, u, .08, .32, w + .5, .16, .52, S.cap, { k: .95 });
}
// horns of consecration (Minoan / Mycenaean roof and altar ornament), turned by ry
function hornsC(p, x, y, z, s, ry = 0, c = '#efe6d0') {
  const cr = Math.cos(ry), sr = Math.sin(ry), P = (u, v, d) => [x + u * s * cr + d * sr, y + v * s, z - u * s * sr + d * cr];
  sbox(p, 'flat', 1.0 * s, .22 * s, .34 * s, c, x, y + .11 * s, z, { ry });
  for (const d of [.17 * s, -.17 * s]) for (const k of [-1, 1]) poly(p, 'flat', [P(k * .5, .22, d), P(k * .24, .22, d), P(k * .44, .82, d)], c, { n: [Math.sign(d) * sr, 0, Math.sign(d) * cr] });
}
// round Greek shield (aspis) on a plane looking along (nx, nz)
function aspis(p, x, y, z, nx, nz, s, col, em = 0, emc = CC.gold) {
  vdisc(p, x, y, z, nx, nz, s, CC.bronze, 10); vdisc(p, x + nx * .02, y, z + nz * .02, nx, nz, s * .8, col, 10);
  emblem(p, x + nx * .04, y, z + nz * .04, nx, nz, s * 1.15, em, emc);
}
// hanging cloth banner (rectangular, border bands, tassels, emblem) looking along (nx, nz)
function gcloth(p, S, x, yTop, z, nx, nz, w, h, color, em = 0, back = false) {
  const tx = nz, tz = -nx, P = (u, v, d = 0) => [x + tx * u + nx * d, yTop + v, z + tz * u + nz * d], o = { n: [nx, 0, nz] };
  const shape = [P(-w / 2, 0), P(w / 2, 0), P(w / 2, -h), P(-w / 2, -h)], bc = S.id === 'cyc' ? '#f7f5ef' : S.id === 'myc' ? S.tr[2] : S.gold;
  poly(p, 'flat', shape, color, { ...o, ao: [yTop - h, yTop - h * .3, .82] });
  if (back) poly(p, 'flat', shape, color, { n: [-nx, 0, -nz], k: .8 });
  for (const [a, b] of [[-.16, -.27], [-h + .3, -h + .19]]) poly(p, 'flat', [P(-w / 2, a, .01), P(w / 2, a, .01), P(w / 2, b, .01), P(-w / 2, b, .01)], bc, o);
  for (let i = 0; i < 5; i++) { const u = -w / 2 + (i + .5) * w / 5; poly(p, 'flat', [P(u - .06, -h, .005), P(u + .06, -h, .005), P(u, -h - .24, .005)], bc, o); }
  emblem(p, x + nx * .02, yTop - h * .52, z + nz * .02, nx, nz, w * .62, em, bc);
  sbox(p, 'flat', w + .3, .09, .09, S.id === 'myc' ? CC.woodD : CC.bronze, x + nx * .02, yTop + .03, z + nz * .02, { ry: Math.atan2(nx, nz), skip: '' });
}
function gOlive(p, x, z, s, R, y = 0) {
  const r = p.root; tcyl(r, .1 * s, .18 * s, 1.3 * s, '#6e604c', x, y + .65 * s, z, 5).rotation.z = (R() - .5) * .35;
  for (let k = 0; k < 4; k++) ball(r, (.62 - k * .07) * s, k % 2 ? '#8c9c6c' : '#74865a', x + (R() - .5) * 1.1 * s, y + (1.4 + R() * .45) * s, z + (R() - .5) * 1.1 * s, 0).scale.y = .7;
}
function gCypress(p, x, z, s, y = 0) {
  const r = p.root; tcyl(r, .09 * s, .13 * s, .7 * s, '#5a4a3a', x, y + .35 * s, z, 5);
  cone(r, .58 * s, 4.0 * s, '#3b5a36', x, y + 2.5 * s, z, 6); cone(r, .4 * s, 1.4 * s, '#466a3e', x, y + 4.0 * s, z, 6);
}
// pergola over x0..x1, z0..z1 at height h: posts on the z1 side, beams, slats, a vine with grapes
function gPergola(p, S, x0, x1, z0, z1, h, R) {
  const wc = S.id === 'cyc' ? '#f4f2ec' : CC.wood;
  for (const x of [x0, x1]) sbox(p, S.id === 'cyc' ? 'wash' : 'plank', .2, h, .2, wc, x, h / 2, z1, { skip: 'ny' });
  sbox(p, 'flat', x1 - x0 + .3, .14, .14, CC.woodD, (x0 + x1) / 2, h + .07, z1);
  const n = Math.max(3, Math.round((x1 - x0) / .6));
  for (let i = 0; i <= n; i++) sbox(p, 'flat', .09, .09, z1 - z0 + .3, CC.wood2, x0 + i * (x1 - x0) / n, h + .18, (z0 + z1) / 2);
  for (let i = 0; i < 6; i++) ball(p.root, .45 + R() * .25, i % 2 ? '#5f8a3e' : '#4d7a36', lerp(x0, x1, R()), h + .3, lerp(z0, z1, R()), 0).scale.y = .45;
  for (let i = 0; i < 4; i++) sbox(p, 'flat', .14, .2, .14, '#5a2a5a', lerp(x0 + .2, x1 - .2, R()), h - .05, lerp(z0 + .2, z1 - .2, R()));
  sbox(p, 'flat', .12, h, .12, '#5a4a32', x0 + .15, h / 2, z1 - .15);
}
// the style's greenery for a yard or a corner: olive, cypress, bougainvillea or a vine pergola
function ggreen(p, S, x, z, R, s = 1) {
  if (S.green === 'cypress') gCypress(p, x, z, s * .9);
  else if (S.green === 'bougain') { pot(p.root, x, 0, z, 1.2 * s, '#c8327a'); bougain(p.root, x, 1.0 * s, z, R, 4); }
  else gOlive(p, x, z, s, R);
}

// ---- walls, towers, gates
// parapet of length L along local x (turned by ry about (x, z)) from y up: breastwork and the style's merlons
function crenel(p, S, L, x, y, z, ry, R, o = {}) {
  const t = o.t ?? .5, PH = o.ph ?? 1.0, c = Math.cos(ry), s = Math.sin(ry), at = (u) => [x + u * c, z - u * s], mk = S.mk, W = S.W;
  if (S.merl === 'none') { // Mycenaean: an uneven breastwork of big blocks
    let u = -L / 2;
    while (u < L / 2 - .2) { const w = Math.min(L / 2 - u, 1.2 + R() * 1.5), h = .7 + R() * .8, [bx, bz] = at(u + w / 2); sbox(p, mk, w - .05, h, t + .3, W, bx, y + h / 2, bz, { ry, top: S.cap, k: .92 + R() * .12 }); u += w; }
    return;
  }
  if (S.merl === 'greek') { // Hellenistic breastwork: a solid parapet under a moulded coping, pierced by narrow loopholes
    sbox(p, mk, L, PH + .3, t, W, x, y + (PH + .3) / 2, z, { ry, jit: .06 }); sbox(p, S.ck, L + .04, .16, t + .2, S.cap, x, y + PH + .38, z, { ry });
    const n = Math.floor(L / 2.4);
    for (let i = 0; i < n; i++) { const [mx, mz] = at(-L / 2 + (i + .5) * L / n); frect(p, 'flat', mx + s * (t / 2 + .01), y + PH * .62, mz + c * (t / 2 + .01), s, c, .16, .62, '#2a2420'); }
    return;
  }
  sbox(p, mk, L, PH, t, W, x, y + PH / 2, z, { ry, top: S.cap, jit: .1, div: 3 });
  if (S.merl === 'smooth') { sbox(p, mk, L, .2, t - .22, S.cap, x, y + PH + .1, z, { ry, skip: 'ny' }); return; }
  if (S.merl === 'tile') { sgable(p, 'tile', L + .1, t + .3, .22, S.rf[0], x, y + PH, z, { ry, edge: S.rfE, th: .1 }); return; }
  const nm = Math.max(2, Math.round(L / (o.step || 1.9))), mw = Math.min(1.0, L / nm * .55);
  for (let i = 0; i < nm; i++) {
    const [mx, mz] = at(-L / 2 + (i + .5) * L / nm);
    sbox(p, mk, mw, .9, t, W, mx, y + PH + .45, mz, { ry, top: S.cap });
    if (S.mcap === 'slab') sbox(p, S.ck, mw + .14, .12, t + .12, S.cap, mx, y + PH + .96, mz, { ry });
    else if (S.mcap === 'gable') sgable(p, S.ck, mw + .1, t + .12, .32, S.cap, mx, y + PH + .9, mz, { ry, ridge: false, edge: S.cap, th: .08 });
  }
}
// curtain wall along local x (-L/2..L/2), outer face +z, walkway at h; o: h, t, foot, R
function gCurtain(p, S, L, o = {}) {
  const H = o.h ?? 6.5, T = (o.t ?? 2.4) / 2, foot = o.foot ?? 4, R = o.R || rng(1), hl = L / 2, W = S.W, mk = S.mk, BH = 1.5, BT = T + .55;
  sbox(p, 'rub', L, foot, BT + T + .15, S.rub, 0, -foot / 2, (BT - T - .15) / 2, { skip: 'ny py', k: .9 });
  if (S.bat) {
    poly(p, mk, [[-hl, 0, BT], [hl, 0, BT], [hl, BH, T], [-hl, BH, T]], W, { n: [0, .3, 1], k: .86, ao: [0, BH, .82], jit: .1 });
    for (const s of [-1, 1]) poly(p, mk, [[s * hl, 0, T], [s * hl, 0, BT], [s * hl, BH, T]], W, { n: [s, 0, 0], k: .8 });
  } else sbox(p, S.ck, L, .55, T * 2 + .3, S.cap, 0, .275, 0, { k: .94 });
  if (S.id === 'cyc') frect(p, 'flat', 0, .5, BT - .3, 0, 1, L, .9, '#b9bec4', { k: .95 });
  sbox(p, mk, L, H, T * 2, W, 0, H / 2, 0, { div: 2.4, divV: 2, jit: .14, ao: [0, 4.5, .8], skip: 'ny py' });
  poly(p, S.wk || mk, [[-hl, H, T], [hl, H, T], [hl, H, -T], [-hl, H, -T]], S.walk, { n: [0, 1, 0] });
  if (S.merl !== 'none') sbox(p, S.ck, L, .22, T * 2 + .16, S.cap, 0, H - .45, 0, { skip: 'ny py' });
  if (S.id === 'myc') sbox(p, 'flat', L, .3, T * 2 + .1, CC.woodD, 0, H - .5, 0, { skip: 'ny py' });
  crenel(p, S, L, 0, H, T - .25, 0, R);
  sbox(p, mk, L, .45, .28, W, 0, H + .225, -T + .14, { top: S.cap });
  if (WORLDLOOK.on) { // worldlook6 (Roy 19.11, architectural detail on what the camera sees): the wall walk laid in slabs (two staggered
    // courses of joints), a moulded string course along both faces, and every ~3 m a stone spout through the breastwork with the
    // dark streak the rain left down the outer face; no dice used, so the wall's own extras stay as they were
    const wy = H + .006, half = T - .5, nj = Math.max(2, Math.round(L / 1.3));
    for (let i = 0; i <= nj; i++) for (const [z0, z1, o2] of [[-T + .28, -.05, 0], [.05, half, .5]]) { const u = -hl + Math.min(nj, i + o2) * L / nj; if (u <= -hl + .05 || u >= hl - .05) continue; poly(p, 'flat', [[u - .04, wy, z1], [u + .04, wy, z1], [u + .04, wy, z0], [u - .04, wy, z0]], '#8a7e6a', { n: [0, 1, 0] }); }
    poly(p, 'flat', [[-hl, wy, .05], [hl, wy, .05], [hl, wy, -.05], [-hl, wy, -.05]], '#8a7e6a', { n: [0, 1, 0] });
    sbox(p, S.ck, L, .2, T * 2 + .18, S.cap, 0, H * .52, 0, { skip: 'ny py' });
    const ns = Math.max(1, Math.round(L / 3));
    for (let i = 0; i < ns; i++) { const u = -hl + (i + .5) * L / ns;
      sbox(p, S.ck, .22, .16, .55, S.cap, u, H + .12, T + .02);
      frect(p, 'flat', u, H - 1.1, T + .006, 0, 1, .3, 1.9, W, { tints: ['#9a907c', '#9a907c', '#5e5648', '#5e5648'] }); }
  }
  if (o.extras === false) return;
  if (S.id === 'rus' || S.id === 'ath') { const ni = S.id === 'rus' ? 2 + Math.floor(R() * 2) : Math.floor(R() * 1.6); for (let i = 0; i < ni; i++) ivy(p, (R() - .5) * (L - 2), BH - .15, T, 0, 1, 1.0 + R() * 2.4, R, .8 + R() * .7); }
  if (S.id === 'rus') for (let k = 0; k < 3; k++) { const mx = (R() - .5) * (L - 1.5), w = .7 + R() * 1.1; poly(p, 'flat', [[mx - w / 2, .05, BT + .05], [mx + w / 2, .05, BT + .05], [mx + w * .2, .5 + R() * .4, BT - .15], [mx - w * .3, .45, BT - .12]], k % 2 ? CC.moss : '#9aa25a', { n: [0, .3, 1] }); }
}
// wall tower around the local origin: o.sq square (half-width hw) or round (radius r), body to `top`, then a crown:
// 'cren' crenellated walk, 'roof' an upper chamber with windows under a low tile hip roof (as at Messene), 'dome' a white
// parapet round a blue-domed kiosk, 'cyclo' a rough Mycenaean top with horns of consecration
function gTower(p, par, S, o = {}) {
  const sq = !!o.sq, r = o.r ?? 3.2, hw = o.hw ?? 3.0, seg = o.seg ?? 16, foot = o.foot ?? 4, top = o.top ?? 9.0, W = S.W, mk = S.mk, R = o.R || rng(1);
  const crown = o.crown || S.tow[sq ? 1 : 0], A = { seg, a0: Math.PI / seg, a1: Math.PI / seg + TAU }, rf = r * Math.cos(Math.PI / seg), C = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const y0 = S.bat ? 1.7 : .6;
  if (sq) {
    sbox(p, 'rub', hw * 2 + 1, foot, hw * 2 + 1, S.rub, 0, -foot / 2, 0, { skip: 'ny py', k: .9 });
    if (S.bat) for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], bw = hw + .5; poly(p, mk, [[a[0] * bw, 0, a[1] * bw], [b[0] * bw, 0, b[1] * bw], [b[0] * hw, y0, b[1] * hw], [a[0] * hw, y0, a[1] * hw]], W, { k: .86, ao: [0, y0, .82], jit: .1 }); }
    else sbox(p, S.ck, hw * 2 + .4, y0, hw * 2 + .4, S.cap, 0, y0 / 2, 0, { k: .94 });
    sbox(p, mk, hw * 2, top - y0, hw * 2, W, 0, (top + y0) / 2, 0, { div: 2.2, divV: 2, jit: .14, ao: [y0, 5, .8], skip: 'ny py' });
    poly(p, S.wk || mk, [[-hw, top, hw], [hw, top, hw], [hw, top, -hw], [-hw, top, -hw]], S.walk, { n: [0, 1, 0] });
  } else {
    srad(p, 'rub', 0, 0, -foot, 0, r + .5, r + .5, S.rub, { ...A, k: .9 });
    if (S.bat) srad(p, mk, 0, 0, 0, y0, r + .5, r, W, { ...A, k: .86, ao: [0, y0, .82], jit: .1 });
    else { srad(p, S.ck, 0, 0, 0, y0, r + .2, r + .2, S.cap, { ...A, k: .94 }); sann(p, S.ck, 0, 0, y0, r - .05, r + .2, S.cap, A); }
    srad(p, mk, 0, 0, y0, top, r, r, W, { ...A, jit: .12, ao: [0, 5.5, .8] });
    sann(p, S.wk || mk, 0, 0, top, 0, r, S.walk, A);
  }
  const band = (y, h, c, k = S.ck) => (sq ? sbox(p, k, hw * 2 + .2, h, hw * 2 + .2, c, 0, y, 0, { skip: 'ny py' }) : srad(p, k, 0, 0, y - h / 2, y + h / 2, r + .1, r + .1, c, A));
  if (S.merl !== 'none' && crown !== 'roof') band(top - .1, .22, S.cap);
  if (S.id === 'myc') band(top - .5, .3, CC.woodD, 'flat');
  if (S.id === 'cyc') band(.45, .9, '#b9bec4', 'flat');
  // slits on the outer faces, a door on the city side (-z)
  const gslit = (x, y, z, nx, nz) => { frect(p, S.ck, x + nx * .02, y, z + nz * .02, nx, nz, .55, 1.3, S.cap); frect(p, 'flat', x + nx * .04, y, z + nz * .04, nx, nz, .16, 1.0, CC.glass); };
  if (sq) for (const [nx, nz] of [[0, 1], [1, 0], [-1, 0]]) for (const [u, y] of [[-1.0, 3.4], [.9, 6.2]]) gslit(nz * u + nx * hw, y, -nx * u + nz * hw, nx, nz);
  else for (const [i, y] of o.slits || [[1, 3.4], [3, 6.0], [5, 3.6], [7, 6.2], [9, 3.2], [11, 5.8], [13, 3.4]]) { const a = i / seg * TAU; if (y < top - 1.2) gslit(Math.cos(a) * rf, y, Math.sin(a) * rf, Math.cos(a), Math.sin(a)); }
  if (o.door !== false) {
    const dz = sq ? -hw : -rf, F = { x: 0, z: dz, nx: 0, nz: -1 };
    gdoor(p, S, F, 0, S.door[0], { w: 1.1, h: 2.3, ped: false, wood: true });
  }
  if (S.id === 'rus' && o.ivy !== false) ivy(p, sq ? hw * .3 : rf * .7, 1.6, sq ? hw + .01 : rf * .7, 0, 1, 2 + R() * 2, R, 1);
  // crown
  if (crown === 'roof' && sq) {
    const CH = 2.6, tw = hw - .1;
    sbox(p, mk, tw * 2, CH, tw * 2, W, 0, top + CH / 2, 0, { skip: 'ny py', jit: .1 });
    band(top + .05, .25, S.cap);
    for (const [nx, nz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const F = { x: nx * tw, z: nz * tw, nx, nz };
      for (const u of [-tw * .45, tw * .45]) {
        { ff(p, S.ck, F, u, top + 1.3, .02, .85, 1.2, S.cap); ff(p, 'flat', F, u, top + 1.3, .04, .55, .9, CC.glass); ff(p, 'flat', F, u, top + 1.3, .05, .06, .9, CC.woodD); }
      }
    }
    sbox(p, S.ck, tw * 2 + .5, .26, tw * 2 + .5, S.cap, 0, top + CH + .13, 0);
    if (S.id === 'hel') { for (const [nx, nz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) ff(p, 'flat', { x: nx * (tw + .01), z: nz * (tw + .01), nx, nz }, 0, top + CH - .3, 0, tw * 2, .14, S.tr[0]); }
    else if (S.id !== 'ath') { const F = { x: 0, z: tw + .26, nx: 0, nz: 1 }; gband(p, S, F, -tw, tw, top + CH - .35, .38); }
    else for (const [nx, nz] of [[0, 1], [1, 0]]) gband(p, S, { x: nx * (tw + .26), z: nz * (tw + .26), nx, nz }, -tw, tw, top + CH - .3, .4);
    const RF = S.rf[0], y1 = top + CH + .26;
    if (S.id === 'rus') { const rh = (tw + .65) * S.pitch; spyr(p, 'tile', tw + .65, rh, RF, 0, y1, 0, { edge: S.rfE }); }
    else if (S.id === 'hel') { const hw2 = tw + .6, rh = hw2 * .38; ship(p, 'tile', hw2 * 2, hw2 * 2, rh, RF, 0, y1 - .1, 0, { edge: S.rfE }); antefixes(p, 0, 0, hw2 * 2, hw2 * 2, y1 - .1, S.anti); } // a low hipped roof, as at Messene
    else {
      const hw2 = tw + .55, rh = hw2 * .5;
      sgable(p, 'tile', hw2 * 2, hw2 * 2, rh, RF, 0, y1, 0, { ry: HP, edge: S.cap, ridge: S.rfE });
      for (const e of [-1, 1]) { const z = e * (hw2 - .05); poly(p, 'flat', [[-hw2 + .25, y1 + .04, z], [hw2 - .25, y1 + .04, z], [0, y1 + rh - .2, z]], S.ped, { n: [0, 0, e] }); if (e > 0) aspis(p, 0, y1 + rh * .38, z + .03, 0, 1, .32, S.tr[0], 1); poly(p, 'flat', [[0, y1 + rh, z + e * .02], [-.3, y1 + rh + .5, z + e * .02], [.3, y1 + rh + .5, z + e * .02]], S.anti || S.cap, { n: [0, 0, e] }); }
    }
    if (S.anti && S.id !== 'hel') for (const [sx, sz] of C) { const x = sx * (tw + .55), z = sz * (tw + .55); poly(p, 'flat', [[x - sz * .0 - .18 * sx, top + CH + .2, z], [x + .18 * sx, top + CH + .2, z], [x, top + CH + .62, z]], S.anti, { n: [sx, 0, sz] }); }
  } else if (crown === 'cyclo') {
    if (sq) for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) crenel(p, S, hw * 2, sx * (hw - .3), top, sz * (hw - .3), Math.atan2(sx, sz), R, { t: .6 });
    else { let a = 0; while (a < TAU - .1) { const da = Math.min(TAU - a, (1.1 + R() * 1.1) / r), h = .7 + R() * .8; srad(p, mk, 0, 0, top, top + h, r, r, W, { seg: 2, a0: a, a1: a + da, flat: true }); sann(p, mk, 0, 0, top + h, r - .6, r, S.cap, { seg: 2, a0: a, a1: a + da }); srad(p, mk, 0, 0, top, top + h, r - .6, r - .6, S.W2, { seg: 2, a0: a, a1: a + da, inner: true, k: .8 }); a += da; } }
    hornsC(p, 0, top + .02, sq ? hw - .9 : r - 1.0, .9, 0, S.tr[2]);
  } else {
    if (sq) for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) crenel(p, S, hw * 2 + (sz ? 0 : -1), sx * (hw - .25), top, sz * (hw - .25), Math.atan2(sx, sz), R);
    else {
      const ph = 1.0;
      srad(p, mk, 0, 0, top, top + ph, r, r, W, { ...A, jit: .1 }); srad(p, mk, 0, 0, top + ph, top, r - .5, r - .5, S.W2, { ...A, k: .8 }); sann(p, mk, 0, 0, top + ph, r - .5, r, S.cap, A);
      if (S.merl === 'smooth') srad(p, mk, 0, 0, top + ph, top + ph + .2, r - .05, r - .3, S.cap, A);
      else if (S.merl === 'tile') { srad(p, 'flat', 0, 0, top + ph - .1, top + ph, r + .15, r + .15, S.rfE, A); srad(p, 'tile', 0, 0, top + ph, top + ph + .3, r + .15, r - .7, S.rf[0], A); }
      else { const nm = o.merlons ?? Math.max(8, Math.round(TAU * r / 1.9)); for (let i = 0; i < nm; i++) { const a = (i + .5) / nm * TAU, ry = Math.atan2(Math.cos(a), Math.sin(a)); crenelMerlon(p, S, Math.cos(a) * (r - .25), top + ph, Math.sin(a) * (r - .25), ry, Math.min(.85, TAU * r / nm * .5)); } }
    }
    if (crown === 'dome') {
      const dr = Math.min(sq ? hw : r, 3) * .5;
      srad(p, 'wash', 0, 0, top, top + 1.5, dr, dr, S.W, { seg: 12 }); srad(p, 'wash', 0, 0, top + 1.5, top + 1.7, dr + .12, dr + .12, S.cap, { seg: 12 });
      dome(par, dr + .1, S.dome, 0, top + 1.7, 0); ball(par, .12, S.gold, 0, top + 1.8 + dr, 0, 0);
      frect(p, 'flat', 0, top + .8, dr + .01, 0, 1, .55, 1.0, S.dome);
    }
  }
  if (o.color && crown !== 'roof' && crown !== 'dome') { const px = sq ? -hw + .7 : -r * .5, pz = sq ? -hw + .7 : -r * .5; cyl(par, .06, 4.2, CC.woodD, px, top + 2, pz, 5); pennant(p, px, top + 3.6, pz, o.color, 2.0, -.4); }
}
// one merlon (with the style's cap) centred at (x, y0 + .45, z), its face turned by ry
function crenelMerlon(p, S, x, y0, z, ry, w) {
  sbox(p, S.mk, w, .9, .5, S.W, x, y0 + .45, z, { ry, top: S.cap });
  if (S.mcap === 'slab') sbox(p, S.ck, w + .14, .12, .62, S.cap, x, y0 + .96, z, { ry });
  else if (S.mcap === 'gable') sgable(p, S.ck, w + .1, .62, .32, S.cap, x, y0 + .9, z, { ry, ridge: false, edge: S.cap, th: .08 });
}
// the water gate's measures (gWaterGate; poi.js lays the canal, the quays and the bridge by the same numbers)
export const WATER_GATE = { hw: 7.6, D: 3, wa: 3, pin: 4.4, pout: 6.9, quay: 2, run: 13, bank: 12.5, bridge: 8.5, bridgeW: 3.6, rise: 1.3, curb: .08 };
// gate block between x = ±X (depth ±D, height HB) with the style's passage (half-width PW) through it along z, open doors,
// the parapets and the outer-face (+z) decoration. Used by the city gate and the citadel's gatehouse.
// a portcullis let down into a canal across a gate's passage (half width PW, the gate D deep), its top at y top: iron
// bars from under the water up into the arch, a few cross bars, and a collider across the passage
function waterGrate(p, PW, D, top) {
  const z = D - .55, n = Math.round(PW * 2 / .5);
  for (let i = 0; i <= n; i++) sbox(p, 'flat', .12, top + 2.4, .12, CC.iron, -PW + .1 + i * (PW * 2 - .2) / n, (top - 2.4) / 2, z);
  for (const y of [-.2, 1.1, 2.4, 3.7].filter((y) => y < top - .3)) sbox(p, 'flat', PW * 2 - .1, .1, .1, CC.iron, 0, y, z);
  rect(p, 0, z, PW, .35);
}
function gPortal(p, S, o) {
  const { PW, D, HB, X, R, color, seed } = o, W = S.W, mk = S.mk, kind = S.gate, r = o.par || p.root, k = PW / 2.8;
  const arch = kind === 'arch' || kind === 'triumph' || kind === 'rustic', YS = HB * .37, YL = HB * (kind === 'lion' ? .55 : .6);
  sbox(p, 'rub', X * 2, 4, D * 2 + .7, S.rub, 0, -2, 0, { skip: 'ny py', k: .9 });
  for (const s of [-1, 1]) sbox(p, mk, X - PW, HB, D * 2, W, s * (PW + X) / 2, HB / 2, 0, { div: 2.4, divV: 2, jit: .14, ao: [0, 4.5, .8], skip: 'ny py ' + (s < 0 ? 'px' : 'nx') });
  poly(p, S.wk || mk, [[-X, HB, D], [X, HB, D], [X, HB, -D], [-X, HB, -D]], S.walk, { n: [0, 1, 0] });
  if (arch) {
    for (const dir of [1, -1]) archFace(p, mk, -PW, PW, 0, HB, dir * D, 0, PW, YS, W, dir, { jit: .12 });
    archVault(p, mk, 0, PW, YS, 0, D, -D, W, { k: .62 });
    const vt = kind === 'arch' ? [S.dome, '#3a7ac8'] : kind === 'triumph' ? [S.cap, S.tr[0]] : [S.cap, '#d2b888', '#c4a878'];
    for (const dir of [1, -1]) voussoirs(p, 0, PW, YS, dir * D, dir, .55 * k, vt, 9);
  } else {
    for (const dir of [1, -1]) poly(p, mk, [[-PW, YL, dir * D], [PW, YL, dir * D], [PW, HB, dir * D], [-PW, HB, dir * D]], W, { n: [0, 0, dir], jit: .12 });
    poly(p, mk, [[-PW, YL, D], [PW, YL, D], [PW, YL, -D], [-PW, YL, -D]], W, { n: [0, -1, 0], k: .6 });
    for (const s of [-1, 1]) poly(p, mk, [[s * PW, 0, D], [s * PW, 0, -D], [s * PW, YL, -D], [s * PW, YL, D]], W, { n: [-s, 0, 0], k: .75 });
  }
  // a water gate (o.water: where the wall crosses a canal, poi.js) has no paved floor over the water and no doors: its
  // portcullis is down into the water (Roy 28.10: an open arch with a floor looked like a way out, and she fell into the
  // canal and swam out under the floor)
  if (o.water) waterGrate(p, PW, D, arch ? YS + PW * .95 : YL);
  else poly(p, 'cob', [[-PW, .04, D + .4], [PW, .04, D + .4], [PW, .04, -D - .4], [-PW, .04, -D - .4]], S.cob, { n: [0, 1, 0] });
  // doors swung open against the passage walls
  const DH = arch ? YS + PW * .75 : YL - .15, DC = S.bronzeDoor ? CC.bronze : S.door[0];
  for (const s of o.water ? [] : [-1, 1]) {
    const x = s * (PW - .2);
    sbox(p, S.bronzeDoor ? 'flat' : 'plank', .16, DH, Math.min(2.6, D * .85), DC, x, DH / 2, -.3, { skip: 'ny', f: { px: S.bronzeDoor ? '#8a5424' : CC.wood2, nx: S.bronzeDoor ? '#8a5424' : CC.wood2 } });
    for (const y of [DH * .2, DH * .55, DH * .85]) sbox(p, 'flat', .05, .14, Math.min(2.5, D * .8), S.bronzeDoor ? S.gold : CC.iron, x - s * .1, y, -.3);
  }
  // parapets along the top, front and back
  crenel(p, S, X * 2, 0, HB, D - .25, 0, R); crenel(p, S, X * 2, 0, HB, -D + .25, 0, R);
  if (WORLDLOOK.on) { // worldlook6 (Roy 19.11): the gate's top laid in slabs like the wall walk; cart ruts worn down the passage
    const wy = HB + .006, nj = Math.max(2, Math.round(X * 2 / 1.3)), J = '#8a7e6a';
    for (let i = 1; i < nj; i++) for (const [z0, z1, o2] of [[-D + .5, 0, 0], [0, D - .5, .5]]) { const u = -X + (i + o2) * X * 2 / nj; if (u >= X - .05) continue; poly(p, 'flat', [[u - .04, wy, z1], [u + .04, wy, z1], [u + .04, wy, z0], [u - .04, wy, z0]], J, { n: [0, 1, 0] }); }
    poly(p, 'flat', [[-X, wy, .05], [X, wy, .05], [X, wy, -.05], [-X, wy, -.05]], J, { n: [0, 1, 0] });
    if (!o.water) for (const s of [-1, 1]) poly(p, 'flat', [[s * PW * .32 - .14, .05, D + .4], [s * PW * .32 + .14, .05, D + .4], [s * PW * .32 + .14, .05, -D - .4], [s * PW * .32 - .14, .05, -D - .4]], '#7a6e5c', { n: [0, 1, 0], k: .9 });
  }
  // the outer face
  const F = { x: 0, z: D, nx: 0, nz: 1 };
  if (kind === 'lintel') { // Doric antae, a great lintel with a meander, a triglyph frieze and a pediment with an owl shield
    for (const dir of [1, -1]) {
      for (const s of [-1, 1]) { sbox(p, S.ck, .8 * k, YL, .3, S.cap, s * (PW + .4 * k), YL / 2, dir * (D + .15), { skip: 'ny' }); }
      sbox(p, S.ck, PW * 2 + 1.8 * k, .85 * k, .4, S.cap, 0, YL + .42 * k, dir * (D + .2));
    }
    meander(p, { x: 0, z: D + .4, nx: 0, nz: 1 }, -PW - .6 * k, PW + .6 * k, YL + .42 * k, .5 * k, S.tr[0], S.tr[1]);
    const fy = YL + .85 * k + .4 * k, FF = { x: 0, z: D + .35, nx: 0, nz: 1 }, fw = PW + .9 * k;
    fbx(p, S.ck, F, 0, fy, .2, fw * 2, .8 * k, .3, S.cap);
    const nt = Math.round(fw * 2 / (.9 * k));
    for (let i = 0; i <= nt; i++) { const u = -fw + .15 + i * (fw * 2 - .3) / nt; ff(p, 'flat', FF, u, fy, .01, .3 * k, .62 * k, S.fri); if (i < nt) ff(p, 'flat', FF, u + (fw * 2 - .3) / nt / 2, fy, .008, .4 * k, .5 * k, i % 2 ? S.tr[0] : S.cap); }
    const cy = fy + .4 * k + .1;
    fbx(p, S.ck, F, 0, cy, .25, fw * 2 + .4, .2, .5, S.cap);
    const ph = 1.1 * k, pw = fw + .1;
    fpoly(p, 'flat', F, [[-pw + .2, cy + .1], [pw - .2, cy + .1], [0, cy + ph - .1]], .32, S.ped);
    for (const s of [-1, 1]) fpoly(p, 'flat', F, [[s * pw, cy + .1], [s * (pw - .3), cy + .1], [0, cy + ph - .15], [0, cy + ph + .12]], .36, S.cap);
    aspis(p, 0, cy + .5 * k, D + .42, 0, 1, .38 * k, S.tr[0], 1);
  } else if (kind === 'lion') { // monolithic jambs, a great lintel and the relieving triangle with two lions at a column
    for (const s of [-1, 1]) sbox(p, 'flat', 1.1 * k, YL, .5, S.cap, s * (PW + .5 * k), YL / 2, D + .25, { skip: 'ny', jit: .06 });
    sbox(p, 'flat', PW * 2 + 2.4 * k, 1.15 * k, .9, S.cap, 0, YL + .57 * k, D + .3, { jit: .05, k: 1.02 });
    const ty = YL + 1.15 * k, TW = PW - .1, TH = 2.7 * k, FT = { x: 0, z: D + .3, nx: 0, nz: 1 }, LC = '#e2d6b8', q = (pts, d) => fpoly(p, 'flat', FT, pts.map(([u, v]) => [u * k, ty + v * k]), d, LC);
    fpoly(p, 'flat', FT, [[-TW, ty], [TW, ty], [0, ty + TH]], .02, '#77715f');
    q([[-.75, .1], [.75, .1], [.7, .5], [-.7, .5]], .05); // the altar the lions stand on
    q([[-.16, .5], [.16, .5], [.22, 1.55], [-.22, 1.55]], .05); q([[-.34, 1.55], [.34, 1.55], [.3, 1.8], [-.3, 1.8]], .05);
    for (const s of [-1, 1]) {
      q([[s * .4, .1], [s * 2.0, .1], [s * 1.85, .55], [s * .75, 1.2], [s * .5, .95]].map(([u, v]) => [s < 0 ? u : u, v]), .06); // hindquarters and body
      q([[s * .45, .9], [s * .78, 1.15], [s * .62, 1.95], [s * .3, 1.75]], .07); // chest rising to the column
      q([[s * .28, 1.75], [s * .7, 1.9], [s * .66, 2.3], [s * .3, 2.25]], .08); // head
      q([[s * .3, .5], [s * .55, .5], [s * .4, .95]], .07); // forepaws on the altar
      q([[s * 1.9, .5], [s * 2.15, .9], [s * 2.0, .95], [s * 1.82, .55]], .06); // tail
    }
    hornsC(p, 0, HB + .02, D - .4, 1.0 * k, 0, S.tr[2]);
  } else if (kind === 'triumph') { // engaged Ionic columns on pedestals, a painted entablature, gilt roundels and statues on top
    const cx = PW + 1.05 * k, ch = YS + PW + .1, ey = 1.0 * k + ch;
    for (const s of [-1, 1]) {
      sbox(p, S.ck, 1.2 * k, 1.0 * k, 1.0 * k, S.cap, s * cx, .5 * k, D + .45 * k, { top: S.cap });
      gcol(p, S, s * cx, D + .45 * k, 1.0 * k, ch, .38 * k);
      vdisc(p, s * PW * .78, YS + PW * .8, D + .04, 0, 1, .42 * k, S.gold, 10); emblem(p, s * PW * .78, YS + PW * .8, D + .07, 0, 1, .55 * k, 0, '#fff0b0');
    }
    fbx(p, S.ck, F, 0, ey + .25 * k, .5 * k, (cx + .6 * k) * 2, .5 * k, 1.0 * k, S.cap);
    meander(p, { x: 0, z: D + 1.0 * k, nx: 0, nz: 1 }, -cx - .5 * k, cx + .5 * k, ey + .8 * k, .55 * k, S.tr[1], S.gold);
    fbx(p, S.ck, F, 0, ey + .8 * k, .45 * k, (cx + .6 * k) * 2, .6 * k, .9 * k, S.tr[1]);
    fbx(p, S.ck, F, 0, ey + 1.2 * k, .55 * k, (cx + .8 * k) * 2, .22 * k, 1.1 * k, S.cap);
    for (const [s, c] of [[-1, CC.bronze], [0, S.gold], [1, CC.bronze]]) { sbox(p, S.ck, .8 * k, .5 * k, .8 * k, S.cap, s * PW * .9, HB + 1.15, D - .5, { top: S.cap }); statuette(r, s * PW * .9, HB + 1.4, D - .5, 1.25 * k, c, 0, s ? 1 : 0); }
  } else if (kind === 'propylon') { // a temple front on the gate: two Ionic columns before the lintel, a painted Ionic
    // entablature, a pediment under a short tiled roof, statues on the breastwork above
    const cx = PW + .45 * k, cz = D + .5 * k, ch = YL + .1, ED = .95 * k + .2, EW = (cx + .75 * k) * 2, M = S.tm[0], ez = D + ED;
    sbox(p, S.ck, EW + .2, .2, ED + .3, S.tm[1], 0, .1, D + (ED + .3) / 2 - .05, { top: S.tm[2] }); // the step the columns stand on
    for (const s of [-1, 1]) { gcol(p, S, s * cx, cz, .2, ch - .2, .36 * k, { ord: 'ionic', c: M, k: S.gold }); circ(p, s * cx, cz, .42 * k); sbox(p, S.ck, .7 * k, ch, .3, M, s * (PW + .2), ch / 2, D + .15, { skip: 'ny' }); }
    sbox(p, 'flat', EW, .6, ED, S.tm[1], 0, ch + .3, D + ED / 2, { skip: 'ny' }); sbox(p, 'flat', EW + .02, .55, ED + .02, S.fri, 0, ch + .875, D + ED / 2, { skip: 'ny' });
    ionicEnt(p, S, { x: 0, z: ez + .02, nx: 0, nz: 1 }, EW, ch, M);
    sbox(p, 'flat', EW + .45, .22, ED + .45, S.tm[1], 0, ch + 1.26, D + ED / 2);
    const RY = ch + 1.37, RH = Math.min(1.5, HB - RY - .3);
    sgable(p, 'tile', ED + .5, EW + .5, RH, S.rf[0], 0, RY, D + ED / 2, { ry: HP, edge: S.tm[1], ridge: S.rfE });
    pediment(p, ez + .12, 1, EW, RY, RH, M, S.ped, '#efe8da', S.gold);
    for (const [s, c] of [[-1, CC.bronze], [0, S.gold], [1, CC.bronze]]) { sbox(p, S.ck, .7 * k, .4, .7 * k, S.cap, s * PW * .95, HB + 1.66, D - .25, { top: S.cap }); statuette(r, s * PW * .95, HB + 1.86, D - .25, 1.2 * k, c, 0, s ? 1 : 0); }
  } else if (kind === 'arch') { // whitewashed arch with a blue keystone, bougainvillea, pots
    sbox(p, 'flat', .55 * k, .7 * k, .2, S.dome, 0, YS + PW + .3 * k, D + .1);
    frect(p, 'flat', 0, .45, D + .01, 0, 1, PW * 2 + 2 * k, .9, '#b9bec4');
    bougain(r, -PW - .4, YS + PW * .9, D + .25, R, 6); bougain(r, PW + .6, YS + PW * .6, D + .25, R, 4);
    for (const s of [-1, 1]) { pot(r, s * (PW + .7), 0, D + .5, 1.3, s < 0 ? '#c8327a' : PAL.leaf); pot(r, s * (PW + 1.3), 0, D + .45, 1.0, '#e04848'); }
  } else { // rustic: a tiled canopy over the arch on brackets, a niche with a herm, vines
    const ey = YS + PW + .75 * k;
    sgable(p, 'tile', PW * 2 + 1.4 * k, 1.6 * k, .45 * k, S.rf[0], 0, ey, D, { half: true, edge: S.rfE });
    for (const s of [-1, 1]) beam(r, [s * (PW + .4 * k), ey - 1.0 * k, D + .02], [s * (PW + .4 * k), ey - .05, D + .75 * k], .14, .14, CC.woodD);
    const ny = ey + 1.25 * k; archWin(p, F, 0, ny, .7 * k, 1.1 * k, S.cap, '#4a3a2a'); statuette(r, 0, ny - .5 * k, D - .1, .6 * k, '#e8dcc0', 0, 1);
    ivy(p, -PW - .6, 1.0, D, 0, 1, 3.5, R, 1.0); ivy(p, PW + .9, 1.4, D, 0, 1, 2.6, R, .9);
    jar(p, -PW - 1.0 * k, D + .6, 1.4, CC.tile); jar(p, PW + 1.0 * k, D + .7, 1.2, '#a8562e');
  }
  if (S.band === 'blue' || S.id === 'ath') gband(p, S, { x: 0, z: -D, nx: 0, nz: -1 }, -PW - .4, PW + .4, (arch ? YS + PW + .7 : YL + .5), .45);
  void color; void seed;
}
export function gWall(len = 12, seed = 1, foot = 4) {
  const S = gs(), p = newProp('city_wall'), R = rng(seed * 3 + len);
  gCurtain(p, S, len, { R, foot });
  rect(p, 0, .15, len / 2, 1.45);
  return cdone(p);
}
export function gWallTower(seed = 1, kind = 0, color = '#b42a2a') {
  const S = gs(), p = newProp('wall_tower_' + kind), R = rng(seed * 5 + 11);
  if (kind === 1 || S.sqTow) { gTower(p, p.root, S, { sq: true, hw: 3.2, R, color, top: 9.4 }); rect(p, 0, 0, 3.25, 3.25); } // Hellenistic: square towers with a roofed fighting storey
  else { gTower(p, p.root, S, { r: 3.2, R, color, top: S.tow[0] === 'dome' ? 8.6 : 9.0 }); circ(p, 0, 0, 3.2); }
  return cdone(p);
}
export function gGate(seed = 1, color = '#b42a2a', water = 0) {
  const S = gs(), p = newProp('city_gate'), r = p.root, R = rng(seed * 7 + 3), em = seed % 4;
  const PW = 2.8, D = 3, HB = 8.2, TX = 6, TZ = 1.8, TR = 2.35, [tsq, tcr] = S.gtow, kind = S.gate;
  gPortal(p, S, { PW, D, HB, X: 8, R, color, seed, water });
  for (const s of [-1, 1]) { const g = frame(p, s * TX, TZ, 0); gTower(p, g, S, { sq: tsq, r: TR, hw: 2.1, seg: 14, top: 9.6, R, door: false, ivy: s > 0, crown: tcr, color: tcr === 'roof' ? null : color, slits: [[2, 3.4], [4, 6.2], [5, 3.0], [0, 5.4]], merlons: 9 }); }
  unframe(p);
  const fz = TZ + (tsq ? 2.1 : TR) + .06;
  for (const s of [-1, 1]) { gcloth(p, S, s * TX, 8.6, fz, 0, 1, 1.25, 3.8, color, em); gcloth(p, S, s * 5.2, HB - .4, -D - .06, 0, -1, 1.3, 3.8, color, em); }
  // torches on bronze brackets either side of the passage
  const flames = [], pro = kind === 'propylon', tx = pro ? PW + .45 : kind === 'triumph' ? 3.35 : kind === 'lion' || kind === 'lintel' ? 3.4 : 3.75, tz = D + (pro ? .78 : kind === 'lion' ? .52 : kind === 'lintel' ? .32 : kind === 'triumph' ? .02 : .02), ty = kind === 'triumph' ? 4.2 : pro ? 2.4 : 3.0; // propylon: on the columns
  for (const s of [-1, 1]) {
    const x = s * tx;
    sbox(p, 'flat', .14, .5, .1, CC.bronze, x, ty - .05, tz + .05); sbox(p, 'flat', .1, .1, .45, CC.bronze, x, ty + .05, tz + .22);
    tcyl(r, .07, .05, .7, CC.woodD, x, ty + .35, tz + .42, 5); tcyl(r, .13, .08, .16, CC.bronze, x, ty + .68, tz + .42, 6);
    flames.push(flame(r, x, ty + .72, tz + .42, .55));
  }
  p.flames = flames; p.flicker = 1;
  p.update = (dt, t) => { p.flicker = flick(flames[0], t); flick(flames[1], t + 1.3); };
  p.light = anchor(r, 0, ty + .4, D + .9); p.lightColor = '#ffb35a';
  p.passage = { hw: PW, hd: D };
  for (const s of [-1, 1]) { rect(p, s * (PW + 8) / 2, 0, (8 - PW) / 2, D); circ(p, s * TX, TZ, TR + .35); }
  return cdone(p);
}
// a water gate: the canal runs through the middle arch (half width wa, the water `drop` below the passage's sill); the people
// go through two side arches over quays either side, steps down to the water, mooring rings; `shut` (bits 1, 2) closes a side
// arch with a wooden door; `back` is how far the quays run on behind (WATER_GATE.bank in front)
export function gWaterGate(seed = 1, color = "#b42a2a", drop = 1, back = WATER_GATE.bank, shut = 3) {
  let S = gs(), p = newProp("city_gate"), r = p.root, R = rng(seed * 7 + 3), em = seed % 4, { hw: hw, D: D, wa: wa, pin: pin, pout: pout, bank: bank, curb: curb } = WATER_GATE, W = S.W, K = S.mk, HB = 8.2, YS = Math.max(0.9, 1.7 - drop * 0.3), YS2 = 2.15, SX = (pin + pout) / 2, SR = (pout - pin) / 2, PX = (wa + pin) / 2, YB = -drop - 1.9, BK = S.mk === "wash" ? "ash" : K, ST = S.id === "cyc" ? "#cfc9bd" : W, CP = S.cap;
  for (let s of [-1, 1]) sbox(p, "rub", hw - pout + 0.3, 3, D * 2 + 0.6, S.rub, s * (hw + pout) / 2, -1.5, 0, { skip: "ny py", k: 0.9 });
  for (let s of [1, -1]) {
    archFace(p, K, -pin, pin, YB, HB, s * D, 0, wa, YS, W, s, { jit: 0.12 });
    for (let q of [-1, 1]) archFace(p, K, q < 0 ? -hw : pin, q < 0 ? -pin : hw, -0.6, HB, s * D, q * SX, SR, YS2, W, s, { jit: 0.12 });
  }
  archVault(p, K, 0, wa, YS, YB, D, -D, W, { k: 0.62 });
  for (let s of [-1, 1]) archVault(p, K, s * SX, SR, YS2, -0.2, D, -D, W, { k: 0.66 }), poly(p, "cob", [[s * pin, 0.05, D + 0.3], [s * pout, 0.05, D + 0.3], [s * pout, 0.05, -D - 0.3], [s * pin, 0.05, -D - 0.3]], S.cob, { n: [0, 1, 0] });
  for (let s of [-1, 1]) poly(p, K, [[s * hw, -0.6, D], [s * hw, -0.6, -D], [s * hw, HB, -D], [s * hw, HB, D]], W, { n: [s, 0, 0], k: 0.82 });
  poly(p, S.wk || K, [[-hw, HB, D], [hw, HB, D], [hw, HB, -D], [-hw, HB, -D]], S.walk, { n: [0, 1, 0] }), crenel(p, S, hw * 2, 0, HB, D - 0.25, 0, R), crenel(p, S, hw * 2, 0, HB, -D + 0.25, 0, R);
  let VC = S.id === "cyc" ? [S.dome, "#3a7ac8"] : S.id === "myc" ? [S.cap, S.W2] : [S.cap, S.W2, S.cap];
  for (let s of [1, -1]) {
    voussoirs(p, 0, wa, YS, s * D, s, 0.62, VC, 11);
    for (let c of [-1, 1]) voussoirs(p, c * SX, SR, YS2, s * D, s, 0.4, VC, 7);
    let q = YS + wa + 1.05;
    sbox(p, S.ck, hw * 2 + 0.1, 0.3, 0.36, CP, 0, q, s * (D + 0.1), { k: 1.02 }), (s > 0 || S.band === "blue" || S.id === "ath") && gband(p, S, { x: 0, z: s * (D + 0.28), nx: 0, nz: s }, -wa - 0.5, wa + 0.5, q + 0.52, 0.45);
    for (let c of [-1, 1]) sbox(p, S.ck, pin - wa + 0.1, 0.22, 0.3, CP, c * PX, -0.11, s * (D + 0.1), { skip: "ny" });
  }
  let PZ = D - 0.5, PY = YS + Math.sqrt(wa * wa - 2.3 * 2.3) - 0.05;
  for (let s = 0; s <= 10; s++) {
    let q = -2.3 + s * 0.46;
    sbox(p, "flat", 0.1, 1.5, 0.1, CC.iron, q, PY + 0.75, PZ), cone(r, 0.06, 0.26, CC.iron, q, PY - 0.1, PZ, 4).rotation.x = Math.PI;
  }
  for (let s of [PY + 0.25, PY + 0.9]) sbox(p, "flat", 4.7, 0.09, 0.09, CC.iron, 0, s, PZ);
  shield(p, 0, YS + wa + 0.25, D + 0.32, 0, 1, 0.7, color, em);
  for (let s of [-1, 1]) gcloth(p, S, s * SX, HB - 0.45, D + 0.06, 0, 1, 1.2, 3.2, color, em), gcloth(p, S, s * SX, HB - 0.45, -D - 0.06, 0, -1, 1.2, 3.2, color, em, true);
  let flames = [];
  for (let s of [-1, 1]) {
    let q = s * PX, c = D + 0.02, b = 2.6;
    sbox(p, "flat", 0.14, 0.5, 0.1, CC.bronze, q, b - 0.05, c + 0.05), sbox(p, "flat", 0.1, 0.1, 0.45, CC.bronze, q, b + 0.05, c + 0.22), tcyl(r, 0.07, 0.05, 0.7, CC.woodD, q, b + 0.35, c + 0.42, 5), tcyl(r, 0.13, 0.08, 0.16, CC.bronze, q, b + 0.68, c + 0.42, 6), flames.push(flame(r, q, b + 0.72, c + 0.42, 0.55));
  }
  for (let s of [-1, 1]) for (let q of [-1, 1]) {
    if (s < 0 && back < D + 0.5) continue;
    let c = s * D, b = s * (s < 0 ? back : bank), u = (c + b) / 2, v = Math.abs(b - c);
    poly(p, BK, [[q * wa, YB, c], [q * wa, YB, b], [q * wa, -0.25, b], [q * wa, -0.25, c]], ST, { n: [-q, 0, 0], tints: ["#7f8a70", "#7f8a70", ST, ST], ao: [YB, YB + 1.6, 0.7], jit: 0.1 }), sbox(p, S.ck, WATER_GATE.quay + 0.15, 0.34, v, CP, q * (wa - 0.15 + (WATER_GATE.quay + 0.15) / 2), curb - 0.17, u, { skip: "ny" });
    for (let w of [0.3, 0.75]) {
      let j = s * (D + ((s < 0 ? back : bank) - D) * w);
      sbox(p, "flat", 0.12, 0.14, 0.14, CC.iron, q * (wa - 0.04), -0.55, j);
      let ring = mk(r, torusGeo(0.17, 0.035, 3, 8), CC.iron, q * (wa - 0.08), -0.75, j);
      ring.rotation.y = HP, ring.castShadow = false;
    }
  }
  for (let s of [-1, 1]) {
    let q = bank - 0.6, c = Math.max(3, Math.round(drop / 0.3));
    for (let b = 0; b < c; b++) {
      let u = -(b + 1) * drop / c, v = q - b * 0.42;
      sbox(p, S.ck, 0.9, 0.16, 0.44, CP, s * (wa - 0.45), u + 0.08, v, { k: 0.95 - b * 0.02 }), sbox(p, BK, 0.9, Math.max(0.05, u - YB), 0.44, ST, s * (wa - 0.45), (u + YB) / 2, v, { skip: "py ny", k: 0.85 });
    }
  }
  let open = [-1, 1].filter((s) => !(shut & (s < 0 ? 1 : 2)));
  for (let s of open) {
    let q = -D + 0.35, c = s * SX, b = [];
    for (let u = 0; u <= 8; u++) {
      let v = Math.PI * u / 8;
      b.push([c + Math.cos(v) * SR, YS2 + Math.sin(v) * SR, q]);
    }
    for (let u of [1, -1]) {
      let v = q + u * 0.07, w = b.map(([j, ring]) => [j, ring, v]);
      poly(p, "flat", [[c - SR, 0.05, v], [c + SR, 0.05, v], [c + SR, YS2, v], [c - SR, YS2, v]], CC.woodD, { n: [0, 0, u] });
      for (let j = 0; j < 8; j++) poly(p, "flat", [[c, YS2, v], w[j], w[j + 1]], CC.woodD, { n: [0, 0, u] });
    }
    for (let u of [0.6, 1.6]) sbox(p, "flat", SR * 2 - 0.1, 0.1, 0.2, CC.iron, c, u, q);
    sbox(p, "flat", SR * 2 + 0.3, 0.14, 0.16, CC.woodD, c, 1.1, q - 0.2);
  }
  ivy(p, -hw + 0.6, 0.4, -D - 0.01, 0, -1, 3.2, R, 0.9), p.flames = flames, p.flicker = 1, p.update = (s, q) => {
    p.flicker = flick(flames[0], q), flick(flames[1], q + 1.3);
  }, p.light = anchor(r, 0, 3, D + 0.9), p.lightColor = "#ffb35a", p.passage = { hw: SR, hd: D, x: [-SX, SX].filter((s) => !open.includes(Math.sign(s))) };
  for (let s of [-1, 1]) rect(p, s * PX, 0, (pin - wa) / 2, D), rect(p, s * (pout + hw) / 2, 0, (hw - pout) / 2, D);
  for (let s of open) rect(p, s * SX, -D + 0.35, SR, 0.2);
  return cdone(p);
}

// ---- houses
// Greek town house, door on +z. Variants: 0 courtyard house (rooms on two sides of a walled court with a porch, an altar
// and a tree), 1 narrow two-storey house with a balcony, 2 L-shaped house with a walled yard, a tree and a vine pergola,
// 3 shop-house behind a columned porch with goods and a cloth valance in `color`, 4 house with a corner tower (odd seeds)
// or a roof feature (even). Fits a circle of radius 5; colliders and p.door as the older kit.
// ---- Hellenistic town houses ('hel'): rooms round a small open court that shows from above, low hipped terracotta roofs
// edged with white antefixes, whitish plaster over a low painted socle, few small windows, plain wooden doors, a pastas
// (porch) or an upper loggia on the court, a well, a tree, jars. Same five footprints, door anchors and colliders as
// gHouse (the prologue home in Elaia is variant 0: its door and court stay where they were), so layouts need no change.
function hHouse(variant, seed, color, o = {}) {
  const S = gs(), p = newProp('townhouse_' + variant), r = p.root, R = rng(seed * 17 + variant * 3 + 1);
  const PL = gpick(R, S.hw), SC = gpick(R, S.soc), DC = gpick(R, S.door), RF = gpick(R, S.rf), flip = R() < .5 ? 1 : -1, ax = (a) => a * flip;
  const green = R(), SOC = .62, PIT = .3, OV = .36, EARTH = '#cdbb98', DARK = '#2c241e';
  const hroof = (W, D, H, x, z) => { // low hipped roof over a W x D block whose walls stop at H; antefixes on every eave
    const LX = W + OV * 2, LZ = D + OV * 2, long = LX >= LZ, RH = Math.min(LX, LZ) / 2 * PIT, ey = H + .04 - OV * PIT;
    ship(p, 'tile', long ? LX : LZ, long ? LZ : LX, RH, RF, x, ey, z, { ry: long ? 0 : HP, edge: S.rfE, th: .15 });
    antefixes(p, x, z, LX, LZ, ey, S.anti);
    return ey + RH;
  };
  // a block of rooms W x D centred on (x, z), walls to H: footing, painted socle, plaster, an ochre stripe under the eaves,
  // a floor line at o.storey, the roof (unless o.noRoof)
  const room = (W, D, H, x, z, o = {}) => {
    sbox(p, 'rub', W, 1.2, D, '#a8a296', x, -.6, z, { skip: 'ny py' });
    sbox(p, 'plas', W + .06, SOC, D + .06, SC, x, SOC / 2, z, { skip: 'ny py', k: .95 });
    sbox(p, 'plas', W, H - SOC, D, PL, x, SOC + (H - SOC) / 2, z, { skip: 'ny py', jit: .04, ao: [SOC, SOC + 1.4, .92] });
    sbox(p, 'flat', W + .02, .1, D + .02, S.tr[0], x, H - .3, z, { skip: 'ny py' });
    if (o.storey) sbox(p, 'flat', W + .08, .1, D + .08, S.cap, x, o.storey, z, { skip: 'ny py' });
    if (WORLDLOOK.on) { sbox(p, 'iso', W + .2, .14, D + .2, S.cap, x, H - .07, z, { skip: 'ny' }); sbox(p, 'iso', W + .1, .08, D + .1, S.cap, x, SOC + .04, z, { skip: 'ny py' }); } // worldlook4: a stone cornice under the eaves, a string course over the socle
    // worldlook: dressed-stone antae up the four corners, a pale lit edge on every corner of the block as a sprite's lit rim
    if (WORLDLOOK.on) for (const sx of [-1, 1]) for (const sz of [-1, 1]) sbox(p, 'iso', .22, H - SOC - .36, .22, S.cap, x + sx * (W / 2 - .07), SOC + (H - SOC - .36) / 2, z + sz * (D / 2 - .07), { skip: 'ny py' });
    return o.noRoof ? H : hroof(W, D, H, x, z);
  };
  // a court wall of length L along x (o.ry turns it) with its socle, a stone coping and a ridge of cover tiles
  const cwall = (L, x, z, o = {}) => {
    const ry = o.ry || 0, h = o.h ?? 2.1;
    sbox(p, 'plas', L, h, .3, PL, x, h / 2, z, { ry, skip: 'ny', top: S.cap, jit: .04 });
    sbox(p, 'plas', L + .02, SOC * .8, .34, SC, x, SOC * .4, z, { ry, skip: 'ny py', k: .95 });
    sgable(p, 'tile', L, .5, .14, RF, x, h, z, { ry, ridge: false, edge: S.rfE, th: .08 });
  };
  const court = (xa, xb, za, zb, k = 'cob') => poly(p, k, [[xa, .03, za], [xb, .03, za], [xb, .03, zb], [xa, .03, zb]], k === 'cob' ? S.cob : EARTH, { n: [0, 1, 0] });
  const win = (F, u, y, w = .42, h = .5) => { ff(p, 'flat', F, u, y, .012, w + .18, h + .18, S.cap); ff(p, 'flat', F, u, y, .024, w, h, DARK); ff(p, 'flat', F, u, y, .03, .05, h, CC.woodD);
    if (WORLDLOOK.on) { // worldlook4 (Roy 19.11, architectural detail): a projecting stone sill and lintel, and on most windows a pair of
      // painted plank shutters folded back (picked by a hash of the window's place, not the house's dice: the layout stays as it was)
      fbx(p, 'iso', F, u, y - h / 2 - .13, .07, w + .36, .08, .16, S.cap); fbx(p, 'iso', F, u, y + h / 2 + .15, .05, w + .32, .11, .1, S.cap);
      const hh = Math.abs(Math.sin(u * 12.9898 + y * 78.233 + F.x * 3.1 + F.z * 1.7 + seed) * 43758.5453) % 1;
      if (hh < .75) { const sc = S.shut[Math.floor(hh / .75 * S.shut.length)]; for (const sd of [-1, 1]) { ff(p, 'plank', F, u + sd * (w / 2 + .2), y, .035, w / 2 + .02, h + .1, sc); ff(p, 'flat', F, u + sd * (w / 2 + .2), y, .04, w / 2 - .04, .05, CC.woodD); } }
    } };
  const door = (F, u, o = {}) => { // plain plank door in stone jambs under a lintel block, a threshold step
    const w = o.w ?? .95, h = o.h ?? 2.0;
    ff(p, 'flat', F, u, h / 2 + .05, .012, w + .3, h + .1, S.cap);
    ff(p, 'plank', F, u, h / 2, .03, w, h, o.dc || DC);
    for (const y of [.3, .75]) ff(p, 'flat', F, u, h * y, .04, w * .9, .08, CC.woodD);
    fbx(p, 'iso', F, u, h + .16, .07, w + .55, .22, .18, S.cap);
    if (o.step !== false) fbx(p, 'iso', F, u, .07, .24, w + .4, .14, .4, S.cap, { k: .95 });
  };
  const well = (x, z) => { // round curb, dark water, a beam on two posts for the rope
    srad(p, 'iso', x, z, 0, .62, .38, .38, S.cap, { seg: 9 }); sann(p, 'iso', x, z, .62, .24, .42, S.cap, { seg: 9 });
    srad(p, 'flat', x, z, .4, .62, .24, .24, '#8a8070', { seg: 7, inner: true }); sann(p, 'flat', x, z, .4, 0, .25, '#1e2c34', { seg: 7 });
    for (const s of [-1, 1]) sbox(p, 'flat', .08, .9, .08, CC.woodD, x + s * .36, 1.0, z); sbox(p, 'flat', .86, .08, .08, CC.woodD, x, 1.44, z);
  };
  const tree = (x, z, s = 1) => { if (green < .5) gOlive(p, x, z, s, R); else if (green < .8) gCypress(p, x, z, s * .7); else gPergola(p, S, x - .8, x + .8, z - .7, z + .7, 2.3, R); };
  // pastas: n small Doric columns at z = pz from xa to xb under a lean-to roof down from the wall at zw (court on +z)
  const pastas = (xa, xb, zw, pz, H, n) => {
    for (let i = 0; i < n; i++) gcol(p, S, xa + (xb - xa) * i / (n - 1), pz, 0, H, .15, { ord: 'doric', c: S.cap, k: S.cap, fl: 6 });
    const x = (xa + xb) / 2, L = Math.abs(xb - xa) + .7, d = pz - zw + .3;
    sbox(p, 'flat', L - .2, .16, .24, S.cap, x, H + .08, pz);
    sgable(p, 'tile', L, d * 2, d * PIT * 1.4, RF, x, H + .16, zw, { half: true, edge: S.rfE, ridge: false, th: .1 });
    antefixes(p, x, pz + .3, L, .01, H + .16, S.anti, .6);
  };
  // an open gallery on an upper floor: a shaded recess, small posts, a low plastered parapet between them
  const loggia = (F, ua, ub, y0, h) => {
    const u0 = Math.min(ua, ub), u1 = Math.max(ua, ub), w = u1 - u0, um = (u0 + u1) / 2, n = Math.max(2, Math.round(w / 1.1));
    ff(p, 'flat', F, um, y0 + h / 2, .012, w, h, '#4a3c30'); ff(p, 'flat', F, um, y0 + h - .1, .016, w, .2, '#2a2018');
    for (let i = 0; i <= n; i++) { const [x, z] = fq(F, u0 + i * w / n, .1); gcol(p, S, x, z, y0, h, .09, { ord: 'doric', c: S.cap, k: S.cap, fl: 5 }); }
    fbx(p, 'plas', F, um, y0 + .3, .1, w, .6, .1, PL, { top: S.cap });
  };
  const jars = (x, z, n = 2) => { for (let i = 0; i < n; i++) jar(p, x + (i - (n - 1) / 2) * .5, z + (i % 2) * .2, .8 + R() * .35, i % 2 ? '#a8562e' : CC.tile); };
  const chimneyH = (x, z, h) => { sbox(p, 'plas', .55, h, .55, PL, x, h / 2 + 1.2, z, { top: S.cap }); sbox(p, 'flat', .65, .1, .65, S.cap, x, h + 1.25, z); }; // the hearth's flue through the roof
  let doorU = 0, D2 = 2.5;
  if (variant === 0 && o.roofed) { // round 22 (Roy: "V and Rain's house still has no proper roof"): the prologue home, the
    // courtyard house's footprint closed under one hipped terracotta roof (no open court showing from above), the back
    // range's upper storey kept on seeds that have one; the same door, windows, door anchor and colliders
    const hw = 3.2, hd = 2.6, G = 3.0, BD = 2.2, SW = 2.2, z0 = -hd + BD, two = R() < .5, cx0 = -hw, cx1 = hw - SW, zr = -hd + BD / 2;
    room(hw * 2, hd * 2, G, 0, 0);
    if (two) { const UW = 3.8; room(UW, BD, 5.6, ax(-hw + UW / 2), zr, { storey: G }); for (const s of [-1, 1]) win({ x: ax(s < 0 ? -hw : -hw + UW), z: zr, nx: s * flip, nz: 0 }, 0, 4.3); win({ x: 0, z: zr + BD / 2, nx: 0, nz: 1 }, ax(-hw + UW / 2), 4.3); }
    chimneyH(ax(hw - 1.1), -hd + .9, G + .3);
    const F0 = { x: 0, z: hd, nx: 0, nz: 1 }, FS = { x: ax(hw), z: (z0 + hd) / 2, nx: flip, nz: 0 }, FO = { x: ax(-hw), z: 0, nx: -flip, nz: 0 }, FB = { x: 0, z: -hd, nx: 0, nz: -1 };
    doorU = ax((cx0 + cx1) / 2 - .5); door(F0, doorU);
    win(F0, ax(hw - SW / 2), 1.8); win(F0, ax(cx0 + .7), 1.8); win(FS, .3, 1.8); win(FO, .5, 1.8); win(FB, -1.2, 1.8); if (two) win(FB, ax(1.3), 4.3);
    D2 = hd;
    rect(p, 0, 0, hw, hd);
  } else if (variant === 0) { // the courtyard house: a back range (one or two storeys), a side range, a walled court with the door
    const hw = 3.2, hd = 2.6, G = 3.0, BD = 2.2, SW = 2.2, z0 = -hd + BD, two = R() < .5, cx0 = -hw, cx1 = hw - SW, zr = -hd + BD / 2;
    if (two) { // stepped massing: the upper storey only over the far end of the back range, so the court still shows from behind
      const UW = 3.8; room(UW, BD, 5.6, ax(-hw + UW / 2), zr, { storey: G }); room(hw * 2 - UW, BD, G, ax(hw - (hw * 2 - UW) / 2), zr);
      for (const s of [-1, 1]) win({ x: ax(s < 0 ? -hw : -hw + UW), z: zr, nx: s * flip, nz: 0 }, 0, 4.3);
    } else room(hw * 2, BD, G, 0, zr);
    room(SW, hd - z0, G - .2, ax(hw - SW / 2), (z0 + hd) / 2);
    cwall(cx1 - cx0, ax((cx0 + cx1) / 2), hd - .15); cwall(hd - .3 - z0, ax(-hw + .15), (z0 + hd - .3) / 2, { ry: HP });
    court(ax(cx0 + .3), ax(cx1), z0, hd - .3);
    const F0 = { x: 0, z: hd, nx: 0, nz: 1 }, FC = { x: 0, z: z0, nx: 0, nz: 1 }, FS = { x: ax(hw), z: (z0 + hd) / 2, nx: flip, nz: 0 }, FB = { x: 0, z: -hd, nx: 0, nz: -1 };
    doorU = ax((cx0 + cx1) / 2 - .5); door(F0, doorU);
    pastas(ax(-2.6), ax(-.6), z0, z0 + .95, G - .35, 2);
    door(FC, ax(-1.6), { w: .85, h: 1.9, step: false, dc: '#5e4630' });
    if (two) loggia(FC, ax(-3.0), ax(.4), G + .25, 1.75);
    well(ax(-2.55), 1.2); tree(ax(.25), 1.55, .85); jars(ax(-1.3), z0 + .4);
    win(F0, ax(hw - SW / 2), 1.8); win(FS, .3, 1.8); win(FB, -1.2, 1.8); if (two) win(FB, ax(1.3), 4.3);
    D2 = hd;
    rect(p, 0, -hd + BD / 2, hw, BD / 2); rect(p, ax(hw - SW / 2), (z0 + hd) / 2, SW / 2, (hd - z0) / 2);
    rect(p, ax((cx0 + cx1) / 2), hd - .16, (cx1 - cx0) / 2, .16); rect(p, ax(-hw + .16), (z0 + hd) / 2, .16, (hd - z0) / 2);
  } else if (variant === 1) { // the narrow house: two storeys at the back with a loggia over a small court, a front room
    const W = 4.6, D = 5, hw = W / 2, hd = D / 2, BD = 3.0, zb = -hd + BD, FW = 1.9, G = 2.8; D2 = hd;
    room(W, BD, 5.5, 0, -hd + BD / 2, { storey: G });
    room(FW, hd - zb, 2.7, ax(hw - FW / 2), (zb + hd) / 2);
    const cx0 = -hw, cx1 = hw - FW;
    cwall(cx1 - cx0, ax((cx0 + cx1) / 2), hd - .15); cwall(hd - .3 - zb, ax(-hw + .15), (zb + hd - .3) / 2, { ry: HP });
    court(ax(cx0 + .3), ax(cx1), zb, hd - .3);
    const F0 = { x: 0, z: hd, nx: 0, nz: 1 }, FC = { x: 0, z: zb, nx: 0, nz: 1 }, FS = { x: ax(hw), z: 0, nx: flip, nz: 0 }, FB = { x: 0, z: -hd, nx: 0, nz: -1 };
    doorU = ax(-1.0); door(F0, doorU, { w: .9 });
    door(FC, ax(-1.4), { w: .8, h: 1.9, step: false, dc: '#5e4630' });
    loggia(FC, ax(-2.1), ax(.2), G + .2, 1.75);
    if (green < .5) jars(ax(-.2), zb + .45, 3); else gCypress(p, ax(-.15), zb + .6, .55);
    win(F0, ax(hw - FW / 2), 1.8); win(FS, -.6, 4.2); win(FS, 1.2, 1.7); win(FB, .6, 4.2);
    rect(p, 0, 0, hw, hd);
  } else if (variant === 2) { // the L-shaped house: main range, a wing with the door, a walled yard with a well or a vine
    const MW = 6, MD = 3.0, MZ = -1.5, WX = 1.8, WW = 2.4, WD = 3.0, two = R() < .6, Hm = two ? 5.4 : 3.2, yE = WX - WW / 2;
    room(MW, MD, Hm, 0, MZ, { storey: two ? 2.9 : 0 });
    room(WW, WD, 3.0, ax(WX), WD / 2);
    const FW = { x: ax(WX), z: WD, nx: 0, nz: 1 }, FM = { x: 0, z: 0, nx: 0, nz: 1 }, FS = { x: ax(WX + WW / 2), z: WD / 2, nx: flip, nz: 0 }, FB = { x: 0, z: MZ - MD / 2, nx: 0, nz: -1 };
    doorU = ax(WX); door(FW, 0, { w: .95 });
    door(FM, ax(-1.7), { w: .85, h: 1.9, step: false, dc: '#5e4630' });
    cwall(yE + 3, ax((yE - 3) / 2), 2.8, { h: 1.8 }); cwall(2.6, ax(-2.85), 1.45, { ry: HP, h: 1.8 });
    court(ax(-2.7), ax(yE), 0, 2.65, 'cob');
    sbox(p, 'plank', .9, 1.2, .06, CC.wood2, ax(-1.3), .7, 2.97, { skip: '' }); // the yard gate
    if (two) loggia(FM, ax(-2.8), ax(.3), 3.1, 1.7);
    if (green < .8) { well(ax(-.6), 1.1); tree(ax(-2.1), 1.9, .8); } else gPergola(p, S, ax(-.7) - .8, ax(-.7) + .8, .1, 1.6, 2.3, R);
    jars(ax(-2.2), .45); if (!two) win(FM, ax(.0), 2.0);
    win(FS, .2, 1.8); win(FB, -1.3, 1.8); if (two) win(FB, 1.2, 4.0);
    // (the yard behind its shut gate is solid too: Roy, round 19, walked through its walls)
    D2 = WD; rect(p, 0, MZ, MW / 2, MD / 2); rect(p, ax(WX), WD / 2, WW / 2, WD / 2); rect(p, ax((yE - 3) / 2), 1.5, (yE + 3) / 2, 1.5);
  } else if (variant === 3) { // the shop-house: a two-storey house behind an Ionic porch, the shop open under it
    const W = 6, D = 4.2, Z = -.4, Hw = 5.2, ZF = Z + D / 2, PC = 2.75, cz = ZF + 1.15, D1 = 2.5, Zb = ZF - D1 / 2, zy = ZF - D1, zk = Z - D / 2;
    room(W, D1, Hw, 0, Zb, { storey: 3.0 });
    // a small walled yard behind the house (inside the same collider): paving, a back door, a well or a tree, jars
    cwall(W, 0, zk + .15); for (const s of [-1, 1]) cwall(zy - zk - .3, s * (W / 2 - .15), (zy + zk + .3) / 2, { ry: HP });
    court(-W / 2 + .3, W / 2 - .3, zk + .3, zy);
    door({ x: 0, z: zy, nx: 0, nz: -1 }, ax(-.3), { w: .8, h: 1.9, step: false, dc: '#5e4630' }); // on a back face u runs along -x
    if (green < .5) well(ax(1.7), (zy + zk) / 2 + .05); else tree(ax(1.9), (zy + zk) / 2, .6);
    jars(ax(-1.9), (zy + zk) / 2, 3);
    const F0 = { x: 0, z: ZF, nx: 0, nz: 1 };
    const ox = ax(-1.0), OW = 2.8, OH = 2.3;
    ff(p, 'flat', F0, ox, OH / 2 + .02, .012, OW + .3, OH + .2, S.cap); ff(p, 'flat', F0, ox, OH / 2, .024, OW, OH, '#2b2119');
    for (const y of [.95, 1.6]) { fbx(p, 'flat', F0, ox, y, .1, OW - .2, .06, .2, CC.wood2); for (let i = 0; i < 5; i++) { const [x, z] = fq(F0, ox - OW / 2 + .35 + i * (OW - .7) / 4, .1); srad(p, 'flat', x, z, y + .03, y + .33, .1 + (i % 2) * .03, .13, i % 2 ? CC.tile : '#d8c6a0', { seg: 5 }); } }
    fbx(p, 'plank', F0, ox, .45, .3, OW - .3, .9, .5, CC.wood2, { top: S.cap });
    doorU = ax(1.75); door(F0, doorU, { step: false });
    for (const u of [-2.55, -.85, .85, 2.55]) { gcol(p, S, u, cz, 0, PC, .19); circ(p, u, cz, .25); }
    sbox(p, 'flat', W + .2, .3, .34, S.cap, 0, PC + .15, cz); ff(p, 'flat', { x: 0, z: cz + .17, nx: 0, nz: 1 }, 0, PC + .15, .005, W + .2, .1, S.tr[0]);
    const d = cz - ZF + .3; sgable(p, 'tile', W + .5, d * 2, d * PIT * 1.4, RF, 0, PC + .3, ZF, { half: true, edge: S.rfE, ridge: false, th: .1 });
    antefixes(p, 0, ZF + d, W + .5, .01, PC + .3, S.anti, .6);
    for (const [a, b] of [[-2.55, -.85], [-.85, .85], [.85, 2.55]]) {
      const n = 4, w = (b - a - .4) / n;
      for (let i = 0; i < n; i++) { const x0 = a + .2 + i * w; poly(p, 'flat', [[x0, PC - .45, cz + .2], [x0 + w, PC - .45, cz + .2], [x0 + w, PC, cz + .2], [x0, PC, cz + .2]], i % 2 ? '#f1e6cc' : color, { n: [0, 0, 1] }); poly(p, 'flat', [[x0, PC - .58, cz + .2], [x0 + w, PC - .45, cz + .2], [x0, PC - .45, cz + .2]], color, { n: [0, 0, 1] }); }
    }
    jar(p, ax(-2.9), ZF + .6, 1.2, CC.tile); jar(p, ax(-2.3), ZF + .5, .95, '#a8562e'); jar(p, ax(-2.6), ZF + .95, .8, CC.tile);
    for (let i = 0; i < 2; i++) { srad(p, 'plank', ax(-1.6 + i * 1.1), cz + .8, 0, .3, .3, .36, '#b89060', { seg: 7 }); for (let k = 0; k < 4; k++) sbox(p, 'flat', .13, .13, .13, [['#f08a2a', '#c8382c', '#9ac04a'], ['#6a3a7a', '#9ac04a', '#e8c040']][i][k % 3], ax(-1.6 + i * 1.1) + (R() - .5) * .35, .36, cz + .8 + (R() - .5) * .35); }
    crateC(p, ax(.2), cz + .9, .6, .3);
    for (const u of [-1.6, 1.6]) win(F0, u, 4.1, .45, .55);
    const FS = { x: ax(W / 2), z: Zb, nx: flip, nz: 0 }, FB = { x: 0, z: zy, nx: 0, nz: -1 };
    win(FS, 0, 4.1); win(FB, ax(1.3), 4.1); win(FB, ax(-1.2), 4.1); win(FB, ax(.9), 1.8);
    D2 = ZF; rect(p, 0, Z, W / 2, D / 2);
  } else { // the house round a court: a back range (two storeys with a loggia, or a pyrgos tower on odd seeds), court walls
    const W = 5.2, D = 5.0, hw = W / 2, hd = D / 2, BD = 2.3, zb = -hd + BD, tower = seed % 2 === 1, G = 3.0;
    const F0 = { x: 0, z: hd, nx: 0, nz: 1 }, FC = { x: 0, z: zb, nx: 0, nz: 1 }, FB = { x: 0, z: -hd, nx: 0, nz: -1 };
    if (tower) { // a pyrgos at the back corner, the rest of the back range low
      const TW = 2.3, tx = ax(hw - TW / 2), TH = 7.2;
      room(TW, BD, TH, tx, -hd + BD / 2, { storey: G });
      room(W - TW, BD, G, ax(-TW / 2), -hd + BD / 2);
      const FT = { x: tx, z: zb, nx: 0, nz: 1 }, FT2 = { x: tx + ax(TW / 2), z: -hd + BD / 2, nx: flip, nz: 0 };
      win(FT, 0, TH - 1.1); win(FT2, 0, TH - 1.1); win(FT2, 0, 4.2, .36, .44); win(FB, ax(-.8), 1.8);
      door(FC, ax(-1.2), { w: .85, h: 1.9, step: false, dc: '#5e4630' });
      pastas(ax(-2.2), ax(-.2), zb, zb + .9, G - .35, 2);
    } else {
      const two = R() < .6;
      room(W, BD, two ? 5.6 : G, 0, -hd + BD / 2, { storey: two ? G : 0 });
      door(FC, ax(-.6), { w: .85, h: 1.9, step: false, dc: '#5e4630' });
      if (two) loggia(FC, ax(-2.3), ax(2.3), G + .25, 1.75);
      pastas(ax(-2.0), ax(2.0), zb, zb + .9, G - .35, 3);
      win(FB, -1.0, 1.8); if (two) win(FB, 1.0, 4.3);
    }
    cwall(W, 0, hd - .15); for (const s of [-1, 1]) cwall(hd - .3 - zb, s * (hw - .15), (zb + hd - .3) / 2, { ry: HP });
    court(-hw + .3, hw - .3, zb, hd - .3);
    doorU = ax(-1.0); door(F0, doorU);
    well(ax(1.35), 1.55); if (tower) tree(ax(-1.9), 1.7, .7); else jars(ax(-1.8), 1.9);
    D2 = hd; rect(p, 0, 0, hw, hd);
  }
  p.door = anchor(r, doorU, 0, D2 + .9);
  return cdone(p);
}
export function gHouse(variant = 0, seed = 1, color = '#b42a2a', o = {}) {
  variant = ((variant | 0) % 5 + 5) % 5;
  if (gs().id === 'hel') return hHouse(variant, seed, color, o);
  const S = gs(), p = newProp('townhouse_' + variant), r = p.root, R = rng(seed * 17 + variant * 3 + 1);
  const PL = gpick(R, S.hw), SC = gpick(R, S.soc), DC = gpick(R, S.door), SH = gpick(R, S.shut), RF = gpick(R, S.rf), flip = R() < .5 ? 1 : -1, ax = (a) => a * flip;
  const flatR = S.roof === 'flat' || S.roof === 'flatH', gab = R() < (S.gab || 0);
  // roof over a W x D block whose walls stop at Hw; returns the top
  const roof = (W, D, Hw, x, z, o = {}) => {
    if (S.roof === 'flatH') {
      sbox(p, 'flat', W + .5, .26, D + .5, S.rfE, x, Hw + .13, z, { skip: 'ny py' }); sbox(p, 'plas', W + .5, .02, D + .5, S.rf[0], x, Hw + .25, z, { skip: 'ny' });
      if (o.life !== false && W > 3) { // roof life: a pithos, a cloth awning on poles
        if (R() < .7) jar(p, x + (R() - .5) * (W - 1.5), z - D / 2 + .7, 1.1, CC.tile, Hw + .26);
        if (R() < .55) { const ax0 = x - W / 2 + .5, az = z + (R() - .5) * (D - 2.4); for (const [u, v] of [[0, 0], [1.6, 0], [0, 1.4], [1.6, 1.4]]) sbox(p, 'flat', .07, 1.5, .07, CC.woodD, ax0 + u, Hw + 1.0, az + v); poly(p, 'flat', [[ax0, Hw + 1.75, az], [ax0 + 1.6, Hw + 1.75, az], [ax0 + 1.6, Hw + 1.75, az + 1.4], [ax0, Hw + 1.75, az + 1.4]], gpick(R, ['#e8dcc0', S.tr[0], '#3a5a9a']), { n: [0, 1, 0] }); }
      }
      const n = Math.max(2, Math.round(W / .7)); for (let i = 0; i < n; i++) vdisc(p, x - W / 2 + (i + .5) * W / n, Hw - .12, z + D / 2 + .01, 0, 1, .1, '#2a1c14', 6);
      if (o.horns !== false) for (const s of [-1, 1]) hornsC(p, x + s * (W / 2 - .45), Hw + .26, z + D / 2 - .15, .75, 0, S.tr[2]);
      return Hw + .26;
    }
    if (S.roof === 'flat') {
      sbox(p, 'wash', W, .1, D, S.rf[0], x, Hw + .05, z, { skip: 'ny' });
      for (const s of [-1, 1]) { sbox(p, 'wash', W + .04, .34, .16, PL, x, Hw + .17, z + s * (D / 2 - .06), { top: S.cap }); sbox(p, 'wash', .16, .34, D - .2, PL, x + s * (W / 2 - .06), Hw + .17, z, { top: S.cap }); }
      fbx(p, 'flat', { x, z: z + D / 2, nx: 0, nz: 1 }, (W / 2 - .5) * (o.sp || 1), Hw - .1, .25, .14, .12, .5, '#b8b2a6');
      return Hw + .34;
    }
    const long = W >= D, L = long ? W : D, Dd = long ? D : W;
    if (S.roof === 'gable' || (o.gab ?? gab)) {
      const top = roofOver(p, 'tile', L, Dd / 2, .4, S.pitch, Hw, RF, x, z, { ry: long ? 0 : HP, gk: S.hk, gt: PL, edge: S.rfE, gov: .3 });
      if (S.anti && long && o.anti !== false) { const zf = z + Dd / 2 + .4, ey = Hw + .2 - .4 * S.pitch, n = Math.round((L + .6) / .6); for (let i = 0; i <= n; i++) { const u = x - L / 2 - .3 + i * (L + .6) / n; poly(p, 'flat', [[u - .13, ey - .05, zf + .01], [u + .13, ey - .05, zf + .01], [u, ey + .26, zf + .01]], S.anti, { n: [0, 0, 1] }); } }
      if (S.anti && !long) for (const e of [-1, 1]) { const zg = z + e * (L / 2 + .3); poly(p, 'flat', [[x, top - .05, zg], [x - .3, top + .45, zg], [x + .3, top + .45, zg]], S.anti, { n: [0, 0, e] }); }
      return top;
    }
    const ov = .42, LL = L + ov * 2, DD = Dd + ov * 2, RH = DD / 2 * S.pitch, ey = Hw + .06 - ov * S.pitch;
    ship(p, 'tile', LL, DD, RH, RF, x, ey, z, { ry: long ? 0 : HP, edge: S.rfE });
    if (S.anti && o.anti !== false) { // antefixes along the front eave
      const zf = z + (long ? DD : LL) / 2, w = long ? LL : DD, n = Math.round(w / .6);
      for (let i = 0; i <= n; i++) { const u = x - w / 2 + i * w / n; poly(p, 'flat', [[u - .13, ey - .05, zf + .01], [u + .13, ey - .05, zf + .01], [u, ey + .26, zf + .01]], S.anti, { n: [0, 0, 1] }); }
    }
    return ey + RH;
  };
  // a block of rooms W x D centred on (x, z), walls to Hw: footing, socle (a painted dado in the Hellenistic look), walls,
  // timber courses in the Mycenaean look, a painted band under the eaves of the street face, the roof
  const block = (W, D, Hw, x, z, o = {}) => {
    sbox(p, S.sk === 'plas' || S.sk === 'wash' ? 'rub' : S.sk, W, 1.2, D, S.sk === 'plas' || S.sk === 'wash' ? '#a8a296' : SC, x, -.6, z, { skip: 'ny py' });
    const sh = S.sh;
    if (sh > 0) sbox(p, S.sk, W + .08, sh, D + .08, SC, x, sh / 2, z, { skip: 'ny py', jit: .06 });
    sbox(p, S.hk, W, Hw - sh, D, PL, x, sh + (Hw - sh) / 2, z, { skip: 'ny py', jit: .05, ao: [sh, sh + 1.5, .9], div: S.hk === 'fld' ? 2.5 : 0 });
    if (S.id === 'hel') sbox(p, 'flat', W + .1, .07, D + .1, S.gold, x, sh + .03, z, { skip: 'ny py' });
    if (S.id === 'myc') for (const y of Hw > 4 ? [1.55, 2.9, Hw - .42] : [1.55, Hw - .42]) sbox(p, 'flat', W + .1, .16, D + .1, CC.woodD, x, y, z, { skip: 'ny py' });
    if (S.id === 'rus') for (const [sx, sz] of [[-1, 1], [1, 1]]) for (let y = .3; y < Hw - .3; y += .55) sbox(p, 'ash', .42 + (Math.round(y / .55) % 2) * .3, .48, .1, S.cap, x + sx * (W / 2 - .2 - (Math.round(y / .55) % 2) * .15), y, z + sz * (D / 2 + .03), { skip: 'ny nz' });
    if (o.band !== false && S.band !== 'blue' && S.band !== 'none') gband(p, S, { x, z: z + D / 2, nx: 0, nz: 1 }, x - W / 2 + .15, x + W / 2 - .15, Hw - .32, .34);
    return o.noRoof ? Hw : roof(W, D, Hw, x, z, o);
  };
  const fpot = (x, z, s = 1) => { if (S.id === 'cyc' || S.id === 'rus') potC(p, x, z, R, s); else jar(p, x, z, s * .9, CC.tile); };
  let doorU = 0, D2 = 2.5;
  if (variant === 0) {
    const W = 6.4, D = 5.2, hw = 3.2, hd = 2.6, G = 3.0, two = R() < .5, BD = 2.2, SW = 2.2, z0 = -hd + BD;
    const Hb = two ? 5.4 : G;
    block(W, BD, Hb, 0, -hd + BD / 2, { band: false });
    block(SW, D - BD, G - .2, ax(hw - SW / 2), (z0 + hd) / 2);
    // the court: front and side walls with coping, paving, the street door
    const CWH = 2.4, cx0 = -hw, cx1 = hw - SW;
    sbox(p, S.hk, cx1 - cx0, CWH, .32, PL, ax((cx0 + cx1) / 2), CWH / 2, hd - .16, { top: S.cap, skip: 'ny', jit: .05 });
    sbox(p, S.hk, .32, CWH, hd - .32 - z0, PL, ax(-hw + .16), CWH / 2, (z0 + hd - .32) / 2, { top: S.cap, skip: 'ny', jit: .05 });
    if (!flatR) for (const [L, x, z, ry] of [[cx1 - cx0, ax((cx0 + cx1) / 2), hd - .16, 0], [hd - z0, ax(-hw + .16), (z0 + hd) / 2, HP]]) sgable(p, 'tile', L, .6, .16, RF, x, CWH, z, { ry, ridge: false, edge: S.rfE, th: .1 });
    poly(p, 'cob', [[ax(cx0 + .3), .03, z0], [ax(cx1), .03, z0], [ax(cx1), .03, hd - .32], [ax(cx0 + .3), .03, hd - .32]], S.cob, { n: [0, 1, 0] });
    const F0 = { x: 0, z: hd, nx: 0, nz: 1 };
    doorU = ax((cx0 + cx1) / 2 - .5); gdoor(p, S, F0, doorU, DC, { h: 2.0, w: .95 });
    if (S.id === 'ath' || S.id === 'hel') gband(p, S, F0, Math.min(ax(cx0 + .2), ax(cx1 - .2)), Math.max(ax(cx0 + .2), ax(cx1 - .2)), CWH - .3, .3);
    // porch (pastas) along the back range: two columns and a pent roof
    const pz = z0 + 1.1, pc = [-2.5, -1.0];
    for (const u of pc) gcol(p, S, ax(u), pz, 0, G - .15, .16);
    sbox(p, 'flat', 2.4, .2, .3, S.id === 'myc' ? CC.woodD : S.cap, ax(-1.75), G - .05, pz);
    if (flatR) sbox(p, S.roof === 'flatH' ? 'flat' : 'wash', 3.0, .16, 1.3, S.roof === 'flatH' ? S.rfE : PL, ax(-1.75), G + .13, z0 + .55, { top: S.rf[0] });
    else sgable(p, 'tile', 3.0, 2.6, .5, RF, ax(-1.75), G - .05, z0, { half: true, edge: S.rfE, ridge: false });
    // court life: an altar, a pithos, a tree or a vine
    sbox(p, S.ck, .6, .75, .6, S.cap, ax(-2.5), .375, hd - 1.0); sbox(p, 'flat', .5, .06, .5, '#5a3a2a', ax(-2.5), .78, hd - 1.0);
    if (S.id === 'myc') hornsC(p, ax(-2.5), .78, hd - 1.0, .4, 0, S.tr[2]);
    jar(p, ax(-1.0), hd - .75, 1.0, CC.tile);
    if (S.green === 'vine') gPergola(p, S, ax(-.2) - .9, ax(-.2) + .9, z0 + .1, hd - .6, 2.3, R); else ggreen(p, S, ax(.1), hd - 1.25, R, .75);
    const FS = { x: ax(hw), z: (z0 + hd) / 2, nx: flip, nz: 0 }, FB = { x: 0, z: -hd, nx: 0, nz: -1 }, FC = { x: 0, z: z0, nx: 0, nz: 1 };
    gwin(p, S, F0, ax(hw - SW / 2), 1.9, SH, { w: .5, h: .55 }); gwin(p, S, FS, .4, 1.8, SH);
    gwin(p, S, FB, -1.4, 1.8, SH); if (two) { gwin(p, S, FB, 1.2, 4.2, SH); for (const u of [-2.3, .3]) gwin(p, S, FC, ax(u), 4.2, SH); }
    gdoor(p, S, FC, ax(-1.75), DC, { w: .9, h: 2.0, step: false, ped: false });
    if (S.id === 'cyc') { bougain(r, ax(-hw + 1.2), CWH + .1, hd - .1, R, 5); fpot(ax(cx1 - .4), hd + .35); }
    D2 = hd;
    rect(p, 0, -hd + BD / 2, hw, BD / 2); rect(p, ax(hw - SW / 2), (z0 + hd) / 2, SW / 2, (hd - z0) / 2);
    rect(p, ax((cx0 + cx1) / 2), hd - .16, (cx1 - cx0) / 2, .16); rect(p, ax(-hw + .16), (z0 + hd) / 2, .16, (hd - z0) / 2);
  } else if (variant === 1) {
    const W = 4.6, D = 5, G = 2.8, Hw = 5.5; D2 = D / 2;
    block(W, D, Hw, 0, 0);
    if (S.id !== 'myc' && S.id !== 'cyc') sbox(p, S.ck, W + .14, .16, D + .14, S.cap, 0, G, 0, { skip: 'ny py' });
    const F0 = { x: 0, z: D / 2, nx: 0, nz: 1 }, FS = { x: ax(W / 2), z: 0, nx: flip, nz: 0 }, FO = { x: ax(-W / 2), z: 0, nx: -flip, nz: 0 }, FB = { x: 0, z: -D / 2, nx: 0, nz: -1 };
    doorU = ax(-1.0); gdoor(p, S, F0, doorU, DC);
    gwin(p, S, F0, ax(1.2), 1.95, SH, { w: .45, h: .5 });
    // balcony on the upper floor: slab on beams, a door out to it, a rail with small posts
    const bx = ax(.5), bw = 2.6, by = G + .1, bz = D / 2 + .5;
    gdoor(p, S, F0, bx, DC, { y: by, w: .85, h: 1.95, step: false, ped: false, wood: true });
    gwin(p, S, F0, ax(-1.45), G + 1.3, SH, { w: .5 });
    sbox(p, S.id === 'cyc' ? 'wash' : 'plank', bw, .14, 1.0, S.id === 'cyc' ? PL : CC.wood2, bx, by, bz, { skip: '' });
    for (const u of [-1.0, 1.0]) beam(r, [bx + u, G - .8, D / 2 + .02], [bx + u, by - .07, bz + .35], .12, .12, S.id === 'cyc' ? PL : CC.woodD);
    const rc = S.id === 'cyc' ? S.dome : S.id === 'myc' ? S.tr[0] : S.id === 'hel' ? S.tr[1] : CC.wood;
    for (let i = 0; i <= 6; i++) sbox(p, 'flat', .06, .8, .06, rc, bx - bw / 2 + .08 + i * (bw - .16) / 6, by + .47, bz + .45, { skip: 'ny' });
    for (const s of [-1, 1]) sbox(p, 'flat', .06, .8, .9, rc, bx + s * (bw / 2 - .05), by + .47, bz, { skip: 'ny' });
    sbox(p, 'flat', bw + .08, .08, .12, rc, bx, by + .9, bz + .45);
    fpot(bx - .9, bz + .1, .7); if (S.id === 'cyc' || S.id === 'rus') bougain(r, bx + .8, by + 1.1, D / 2 + .1, R, 3);
    if (S.roof === 'hip') { const yb = Hw - .62; sgable(p, 'tile', bw + .5, 2.2, .3, RF, bx, yb, D / 2, { half: true, edge: S.rfE, ridge: false }); for (const s of [-1, 1]) sbox(p, 'flat', .1, yb - by, .1, rc, bx + s * (bw / 2 - .05), (yb + by) / 2, bz + .45, { skip: '' }); }
    gwin(p, S, FS, -.8, 1.9, SH); gwin(p, S, FS, .6, G + 1.4, SH); gwin(p, S, FO, .3, G + 1.4, SH); gwin(p, S, FB, .7, G + 1.4, SH); gwin(p, S, FB, -.9, 1.9, SH, { w: .45, h: .5 });
    if (S.id === 'cyc') { // an outside stair up the side to the roof
      for (let i = 0; i < 9; i++) sbox(p, 'wash', .8, .6 * (i + 1), .5, PL, ax(W / 2 + .4), .3 * (i + 1), 1.9 - i * .5, { top: S.cap });
      beam(r, [ax(W / 2 + .8), 1.0, 2.2], [ax(W / 2 + .8), Hw + .7, -2.4], .12, .26, PL);
      rect(p, ax(W / 2 + .4), -.3, .42, 2.3);
    }
    rect(p, 0, 0, W / 2, D / 2);
  } else if (variant === 2) {
    const MW = 6, MD = 3.0, MZ = -1.5, WX = 1.8, WW = 2.4, WD = 3.0, Hm = R() < .6 ? 5.2 : 3.2;
    block(MW, MD, Hm, 0, MZ, { band: Hm < 4 });
    block(WW, WD, 3.0, ax(WX), WD / 2, { horns: false });
    const FW = { x: ax(WX), z: WD, nx: 0, nz: 1 }, FM = { x: 0, z: 0, nx: 0, nz: 1 }, FS = { x: ax(WX + WW / 2), z: WD / 2, nx: flip, nz: 0 }, FB = { x: 0, z: MZ - MD / 2, nx: 0, nz: -1 };
    doorU = ax(WX); gdoor(p, S, FW, 0, DC, { w: .95 });
    gdoor(p, S, FM, ax(-1.7), DC, { w: .85, h: 1.95, step: false, ped: false });
    gwin(p, S, FM, ax(-.4), 1.8, SH); if (Hm > 4) for (const u of [-2.0, -.2]) gwin(p, S, FM, ax(u), 4.0, SH);
    gwin(p, S, FS, .2, 1.8, SH); gwin(p, S, FB, -1.3, 1.8, SH); if (Hm > 4) gwin(p, S, FB, 1.2, 4.0, SH);
    // the yard: low wall with a gate, paving, a tree, a vine on a pergola, jars
    const yE = WX - WW / 2;
    poly(p, 'cob', [[ax(-3), .03, 2.95], [ax(yE), .03, 2.95], [ax(yE), .03, 0], [ax(-3), .03, 0]], S.cob, { n: [0, 1, 0] });
    const YK = S.id === 'cyc' ? 'wash' : S.id === 'myc' ? 'cyc' : S.id === 'rus' ? 'fld' : 'rub', YT = S.id === 'cyc' ? PL : S.id === 'myc' ? S.W : S.id === 'rus' ? PL : S.cap;
    sbox(p, YK, 1.1, 1.2, .34, YT, ax(-2.45), .6, 2.83, { top: S.cap }); sbox(p, YK, yE + .9, 1.2, .34, YT, ax((yE - .9) / 2), .6, 2.83, { top: S.cap });
    sbox(p, YK, .34, 1.2, 2.6, YT, ax(-2.83), .6, 1.47, { top: S.cap });
    sbox(p, 'plank', 1.0, 1.0, .08, S.id === 'cyc' ? S.dome : CC.wood2, ax(-1.4), .6, 2.83, { skip: '' });
    if (S.green === 'cypress') gCypress(p, ax(-2.2), .7, .8); else if (S.green === 'bougain') { gOlive(p, ax(-2.0), 1.2, .8, R); bougain(r, ax(-2.4), 1.4, 2.7, R, 5); } else gOlive(p, ax(-2.0), 1.3, .9, R);
    if (S.id !== 'myc') gPergola(p, S, ax(-.7) - .75, ax(-.7) + .75, .1, 1.6, 2.3, R);
    else { gcol(p, S, ax(-.6), 1.6, 0, 2.6, .17); sbox(p, 'flat', .4, .2, 1.8, S.rfE, ax(-.6), 2.7, .8); }
    jar(p, ax(-2.5), .45, 1.1, CC.tile); jar(p, ax(-1.9), .35, .8, '#a8562e'); fpot(ax(1.0), WD + .35, .85);
    D2 = WD; rect(p, 0, MZ, MW / 2, MD / 2); rect(p, ax(WX), WD / 2, WW / 2, WD / 2); rect(p, ax((yE - 3) / 2), 1.5, (yE + 3) / 2, 1.5); // (the yard too: round 19)
  } else if (variant === 3) {
    const W = 6, D = 4.2, Z = -.4, Hw = 5.2, ZF = Z + D / 2, PC = 2.75, cz = ZF + 1.15;
    block(W, D, Hw, 0, Z, { band: false });
    const F0 = { x: 0, z: ZF, nx: 0, nz: 1 };
    // the shop: a wide dark opening with shelves of jars and a counter
    const ox = ax(-1.0), OW = 2.8, OH = 2.3;
    ff(p, 'flat', F0, ox, OH / 2 + .02, .02, OW + .3, OH + .25, S.cap); ff(p, 'flat', F0, ox, OH / 2, .03, OW, OH, '#2b2119');
    for (const y of [.95, 1.6]) { fbx(p, 'flat', F0, ox, y, .1, OW - .2, .06, .2, CC.wood2); for (let i = 0; i < 5; i++) { const [x, z] = fq(F0, ox - OW / 2 + .35 + i * (OW - .7) / 4, .1); srad(p, 'flat', x, z, y + .03, y + .33, .1 + (i % 2) * .03, .13, i % 2 ? CC.tile : '#d8c6a0', { seg: 5 }); } }
    fbx(p, 'plank', F0, ox, .45, .3, OW - .3, .9, .5, CC.wood2, { top: S.cap });
    doorU = ax(1.75); gdoor(p, S, F0, doorU, DC, { w: .95, ped: false });
    // the porch: four columns, an architrave, a pent roof (or a flat one), cloth valances in `color`
    for (const u of [-2.55, -.85, .85, 2.55]) { gcol(p, S, u, cz, 0, PC, .19); circ(p, u, cz, .25); }
    sbox(p, 'flat', W + .2, .3, .34, S.id === 'myc' ? CC.woodD : S.cap, 0, PC + .15, cz);
    if (S.id === 'ath' || S.id === 'hel') gband(p, S, { x: 0, z: cz + .18, nx: 0, nz: 1 }, -W / 2, W / 2, PC + .15, .28);
    if (flatR) { sbox(p, S.roof === 'flatH' ? 'flat' : 'wash', W + .3, .18, cz - ZF + .45, S.roof === 'flatH' ? S.rfE : PL, 0, PC + .39, (ZF + cz) / 2 + .1, { top: S.rf[0] }); if (S.roof === 'flatH') hornsC(p, 0, PC + .48, cz, .55, 0, S.tr[2]); }
    else sgable(p, 'tile', W + .5, (cz - ZF + .3) * 2, .5, RF, 0, PC + .3, ZF, { half: true, edge: S.rfE, ridge: false });
    for (const [a, b] of [[-2.55, -.85], [-.85, .85], [.85, 2.55]]) {
      const n = 4, w = (b - a - .4) / n;
      for (let i = 0; i < n; i++) { const x0 = a + .2 + i * w; poly(p, 'flat', [[x0, PC - .45, cz + .2], [x0 + w, PC - .45, cz + .2], [x0 + w, PC, cz + .2], [x0, PC, cz + .2]], i % 2 && S.id !== 'cyc' ? '#f1e6cc' : color, { n: [0, 0, 1] }); poly(p, 'flat', [[x0, PC - .58, cz + .2], [x0 + w, PC - .45, cz + .2], [x0, PC - .45, cz + .2]], color, { n: [0, 0, 1] }); }
    }
    // goods out front
    jar(p, ax(-2.9), ZF + .6, 1.2, CC.tile); jar(p, ax(-2.3), ZF + .5, .95, '#a8562e'); jar(p, ax(-2.6), ZF + .95, .8, CC.tile);
    for (let i = 0; i < 2; i++) { srad(p, 'plank', ax(-1.6 + i * 1.1), cz + .8, 0, .3, .3, .36, '#b89060', { seg: 7 }); for (let k = 0; k < 4; k++) sbox(p, 'flat', .13, .13, .13, [['#f08a2a', '#c8382c', '#9ac04a'], ['#6a3a7a', '#9ac04a', '#e8c040']][i][k % 3], ax(-1.6 + i * 1.1) + (R() - .5) * .35, .36, cz + .8 + (R() - .5) * .35); }
    crateC(p, ax(.2), cz + .9, .6, .3);
    // the residence above
    for (const u of [-1.9, 0, 1.9]) gwin(p, S, F0, u, PC + 1.45, SH, { w: .5, h: .6 });
    const FS = { x: ax(W / 2), z: Z, nx: flip, nz: 0 }, FB = { x: 0, z: Z - D / 2, nx: 0, nz: -1 };
    gwin(p, S, FS, 0, 3.9, SH); gwin(p, S, FB, -1.2, 3.9, SH); gwin(p, S, FB, 1.3, 1.8, SH);
    if (S.id === 'ath' || S.id === 'hel') gband(p, S, F0, -W / 2 + .15, W / 2 - .15, Hw - .32, .34);
    if (S.id === 'cyc') fpot(ax(2.4), cz + .5);
    D2 = ZF; rect(p, 0, Z, W / 2, D / 2);
  } else {
    const W = 5.2, D = 5.0, tower = seed % 2 === 1, Hw = tower ? 3.2 : 5.2;
    const F0 = { x: 0, z: D / 2, nx: 0, nz: 1 }, FS = { x: ax(W / 2), z: 0, nx: flip, nz: 0 }, FB = { x: 0, z: -D / 2, nx: 0, nz: -1 };
    if (tower) {
      // a pyrgos at the back corner: rooms below it, a look-out under its own roof
      const TW = 2.4, tx = ax(W / 2 - TW / 2), tz = -D / 2 + TW / 2, TH = 7.4;
      block(W, D - TW, Hw, 0, TW / 2, { anti: true });
      block(W - TW, TW, Hw, ax(-TW / 2), tz, { band: false, horns: false });
      block(TW, TW, TH, tx, tz, { band: false, anti: false });
      const FT = { x: tx, z: tz + TW / 2, nx: 0, nz: 1 }, FT2 = { x: tx + ax(TW / 2), z: tz, nx: flip, nz: 0 };
      gwin(p, S, FT, 0, TH - 1.1, SH, { w: .5, h: .6 }); gwin(p, S, FT2, 0, TH - 1.1, SH, { w: .5, h: .6 }); gwin(p, S, FT2, 0, 4.5, SH, { w: .4, h: .5 });
      if (S.id === 'cyc') { const t = TH + .34; srad(p, 'wash', tx, tz, t - .1, t + .7, .9, .9, PL, { seg: 10 }); dome(r, 1.0, S.dome, tx, t + .7, tz); ball(r, .1, S.gold, tx, t + 1.72, tz, 0); }
      if (S.id === 'hel') aspis(p, tx, TH - 2.4, tz + TW / 2 + .03, 0, 1, .45, S.tr[1], 3);
      gwin(p, S, FS, 1.2, 1.9, SH);
    } else {
      block(W, D, Hw, 0, 0, { sp: -1 });
      if (S.id !== 'myc' && S.id !== 'cyc') sbox(p, S.ck, W + .14, .16, D + .14, S.cap, 0, 2.8, 0, { skip: 'ny py' });
      for (const u of [-1.4, .1, 1.6]) gwin(p, S, F0, ax(u), 4.0, SH, { w: .5, h: .62 });
      gwin(p, S, FS, -1.0, 4.0, SH); gwin(p, S, FS, .9, 1.9, SH); gwin(p, S, FB, 0, 4.0, SH);
      if (S.id === 'cyc') { srad(p, 'wash', ax(-.9), -.8, Hw + .3, Hw + 1.0, 1.05, 1.05, PL, { seg: 12 }); dome(r, 1.1, S.dome, ax(-.9), Hw + 1.0, -.8); ball(r, .1, S.gold, ax(-.9), Hw + 2.15, -.8, 0); }
      else if (S.id === 'myc') { const x = ax(-1.0); for (const s of [-1, 1]) gcol(p, S, x + s * .9, -.6, Hw + .26, 2.0, .15); sbox(p, 'flat', 2.6, .22, 1.8, S.rfE, x, Hw + 2.37, -.9, { top: S.rf[0] }); sbox(p, 'plas', 2.4, 2.0, .2, PL, x, Hw + 1.26, -1.7); }
      else if (S.id === 'rus') gPergola(p, S, ax(-1.6) - .8, ax(-1.6) + .8, D / 2 - .1, D / 2 + 1.5, 2.4, R);
      else { // a roof garden corner: a pot, a statue in a niche on the side
        archWin(p, FS, -.1, 2.0, .55, .95, S.cap, '#5a4a3a'); statuette(r, ax(W / 2 - .05), 1.55, -.1, .45, S.id === 'hel' ? S.gold : PAL.marble, flip * HP, 1);
      }
    }
    doorU = ax(-1.0); gdoor(p, S, F0, doorU, DC);
    gwin(p, S, F0, ax(1.0), 1.95, SH, { w: .5, h: .55 });
    fpot(doorU + ax(.9), D / 2 + .35); if (S.id === 'cyc') bougain(r, doorU - ax(.3), 2.6, D / 2 + .1, R, 4);
    D2 = D / 2; rect(p, 0, 0, W / 2, D / 2);
  }
  p.door = anchor(r, doorU, 0, D2 + .9);
  return cdone(p);
}

// ---- temple, fountain, banner
// Town temple in the style, entered through the dark doorway of its cella; same footprint, anchors and lights as the older
// kit. 'peri' Doric / Ionic peripteral (6 x 7), 'pro' prostyle porch of four, 'dome' whitewashed prostyle temple with a
// blue dome over the cella, 'megaron' a Mycenaean hall with two columns in antis, a flat roof and horns of consecration.
export function gTemple(seed = 1, color = '#b42a2a') {
  const S = gs(), p = newProp('town_temple'), r = p.root, R = rng(seed * 11 + 2), T = S.temple, [M, M2, M3] = S.tm, ord = S.tcol;
  const SW = 10, SL = 15, Y = 1.05, PW = SW - 1.8, PL = SL - 1.8, WK = S.id === 'cyc' ? 'wash' : S.id === 'myc' ? 'plas' : S.id === 'hel' ? 'iso' : 'ash';
  for (let s = 0; s < 3; s++) sbox(p, S.id === 'myc' && !s ? 'cyc' : S.ck, SW - s * .6, s ? .35 : 1.35, SL - s * .6, s % 2 ? M2 : M3, 0, s ? .175 + s * .35 : -.325, 0, { top: s === 2 ? M : (s % 2 ? M2 : M3), jit: .06 });
  if (S.id === 'cyc') for (let s = 1; s < 3; s++) frect(p, 'flat', 0, .02 + s * .35, (SL - s * .6) / 2 + .01, 0, 1, SW - s * .6, .08, S.dome);
  const CHt = T === 'megaron' ? 4.6 : 5.4, EY = Y + .14 + CHt, cols = [];
  const cx = (i, n = 6) => -PW / 2 + .6 + i * (PW - 1.2) / (n - 1), cz = (j) => -PL / 2 + .6 + j * (PL - 1.2) / 6;
  let CW, CZ0, CZ1;
  if (T === 'peri') { for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) if (i === 0 || i === 5 || j === 0 || j === 6) cols.push([cx(i), cz(j)]); CW = 2.9; CZ0 = -PL / 2 + 2.0; CZ1 = PL / 2 - 2.6; }
  else if (T === 'megaron') { for (const x of [-1.3, 1.3]) cols.push([x, PL / 2 - .9]); CW = 3.7; CZ0 = -PL / 2 + .6; CZ1 = PL / 2 - 3.0; }
  else { for (let i = 0; i < 4; i++) cols.push([cx(i, 4), PL / 2 - .6]); CW = PW / 2 - .3; CZ0 = -PL / 2 + .3; CZ1 = PL / 2 - 3.0; }
  for (const [x, z] of cols) { sbox(p, 'flat', .95, .14, .95, M2, x, Y + .07, z); gcol(p, S, x, z, Y + .14, CHt, T === 'megaron' ? .48 : .4, { ord, turn: Math.abs(x) > PW / 2 - .7 && Math.abs(z) < PL / 2 - .7, c: ord === 'minoan' ? S.cT : M, k: ord === 'ionic' ? (S.id === 'cyc' ? S.dome : S.gold) : ord === 'minoan' ? S.cC : M2 }); }
  // cella walls (antae forward for the megaron), the doorway: dark, warm glow inside, bronze leaves folded back
  const DW = 2.4, DH = 3.6, CT = T === 'megaron' ? PL / 2 - .5 : CZ1;
  sbox(p, WK, CW * 2, EY - Y, CZ1 - CZ0, S.id === 'myc' ? S.hw[0] : M2, 0, (EY + Y) / 2, (CZ0 + CZ1) / 2, { skip: 'ny py pz', jit: .06 });
  if (T === 'megaron') { for (const s of [-1, 1]) sbox(p, 'ash', .8, EY - Y, CT - CZ1, S.cap, s * (CW - .4), (EY + Y) / 2, (CZ1 + CT) / 2, { skip: 'ny py' }); for (const y of [Y + 1.4, EY - .5]) sbox(p, 'flat', CW * 2 + .1, .18, CZ1 - CZ0 + .1, CC.woodD, 0, y, (CZ0 + CZ1) / 2, { skip: 'ny py pz' }); }
  const WC = S.id === 'myc' ? S.hw[0] : M2;
  for (const s of [-1, 1]) poly(p, WK, s < 0 ? [[-CW, Y, CZ1], [-DW / 2, Y, CZ1], [-DW / 2, EY, CZ1], [-CW, EY, CZ1]] : [[DW / 2, Y, CZ1], [CW, Y, CZ1], [CW, EY, CZ1], [DW / 2, EY, CZ1]], WC, { n: [0, 0, 1], jit: .06 });
  poly(p, WK, [[-DW / 2, Y + DH, CZ1], [DW / 2, Y + DH, CZ1], [DW / 2, EY, CZ1], [-DW / 2, EY, CZ1]], WC, { n: [0, 0, 1] });
  if (T !== 'megaron') for (const s of [-1, 1]) sbox(p, 'flat', .5, EY - Y, .5, M, s * (CW - .2), (EY + Y) / 2, CZ1 + .05, { skip: 'ny' });
  for (const s of [-1, 1]) poly(p, 'flat', [[s * DW / 2, Y, CZ1], [s * DW / 2, Y, CZ1 - .9], [s * DW / 2, Y + DH, CZ1 - .9], [s * DW / 2, Y + DH, CZ1]], '#3a2a1c', { n: [-s, 0, 0] });
  poly(p, 'flat', [[-DW / 2, Y + DH, CZ1], [DW / 2, Y + DH, CZ1], [DW / 2, Y + DH, CZ1 - .9], [-DW / 2, Y + DH, CZ1 - .9]], '#22180f', { n: [0, -1, 0] });
  frect(p, 'glow', 0, Y + DH / 2, CZ1 - .9, 0, 1, DW, DH, '#2a170b', { tints: ['#7a4416', '#7a4416', '#1e1209', '#1e1209'] });
  frect(p, 'glow', 0, Y + 1.2, CZ1 - .88, 0, 1, .9, 1.6, '#b8742c', { tints: ['#c8843a', '#c8843a', '#5a3214', '#5a3214'] });
  for (const s of [-1, 1]) poly(p, 'flat', [[s * DW / 2, Y + .02, CZ1 - .02], [s * (DW / 2 - .55), Y + .02, CZ1 - .85], [s * (DW / 2 - .55), Y + DH - .1, CZ1 - .85], [s * DW / 2, Y + DH - .1, CZ1 - .02]], S.id === 'cyc' ? S.dome : CC.bronze, { n: [-s, 0, 1], k: .75 });
  const DF = S.id === 'myc' ? S.tr[0] : M;
  sbox(p, 'flat', DW + .7, .4, .25, DF, 0, Y + DH + .2, CZ1 + .13); for (const s of [-1, 1]) sbox(p, 'flat', .3, DH, .2, DF, s * (DW / 2 + .15), Y + DH / 2, CZ1 + .1, { skip: 'ny' });
  if (S.id === 'myc') { const FC = { x: 0, z: CZ1, nx: 0, nz: 1 }; spirals(p, FC, -CW + .3, -DW / 2 - .4, Y + 2.2, .55, S.tr[1], S.tr[2]); spirals(p, FC, DW / 2 + .4, CW - .3, Y + 2.2, .55, S.tr[1], S.tr[2]); }
  // entablature over the colonnade or porch: architrave, the style's frieze, cornice
  if (T === 'megaron') {
    const zf = PL / 2 - .1, zb = CZ0 - .2;
    sbox(p, 'flat', CW * 2 + .5, .5, zf - zb, S.tr[0], 0, EY + .25, (zf + zb) / 2, { skip: 'ny' });
    spirals(p, { x: 0, z: zf, nx: 0, nz: 1 }, -CW, CW, EY + .25, .44, S.tr[1], S.tr[2]);
  } else {
    sbox(p, 'flat', PW, .6, PL, M2, 0, EY + .3, 0, { skip: 'ny' });
    sbox(p, 'flat', PW + .02, .55, PL + .02, S.id === 'hel' ? S.fri : M, 0, EY + .875, 0, { skip: 'ny' });
    for (const [nx, nz, L] of [[0, 1, PW], [0, -1, PW], [1, 0, PL], [-1, 0, PL]]) {
      const F = { x: nx * (PW / 2 + .02), z: nz * (PL / 2 + .02), nx, nz }, n = Math.round(L / .7);
      if (S.id === 'hel') { ionicEnt(p, S, F, L, EY, M); continue; }
      if (S.id === 'cyc') { ff(p, 'flat', F, 0, EY + .875, .005, L, .2, S.dome); continue; }
      for (let i = 0; i <= n; i++) { const u = -L / 2 + .2 + i * (L - .4) / n; ff(p, 'flat', F, u, EY + .875, .005, .26, .5, S.fri); if (i < n) ff(p, 'flat', F, u + (L - .4) / n / 2, EY + .875, .004, .3, .36, S.id === 'ath' && i % 3 === 1 ? S.tr[0] : i % 3 === 1 ? '#efe8d6' : M, {}); }
      if (S.id === 'ath' && nz) meander(p, { x: 0, z: nz * (PL / 2 + .015), nx, nz }, -L / 2 + .1, L / 2 - .1, EY + .3, .36, S.tr[0], S.tr[1]);
    }
    sbox(p, 'flat', PW + .45, .22, PL + .45, M2, 0, EY + 1.26, 0);
  }
  // roof
  const RY = EY + 1.37, RH = 2.1, W2 = '#efe8d6';
  if (T === 'peri' || T === 'pro') {
    sgable(p, 'tile', PL + .5, PW + .5, RH, S.rf[0], 0, RY, 0, { ry: HP, edge: M2, ridge: S.rfE });
    for (const e of [-1, 1]) {
      const z = e * (PL / 2 + .1), n = [0, 0, e], F = { x: 0, z: z + e * .03, nx: 0, nz: e }, FG = S.id === 'hel' ? '#ece4d0' : W2;
      poly(p, 'flat', [[-PW / 2 + .1, RY + .02, z], [PW / 2 - .1, RY + .02, z], [0, RY + RH - .2, z]], S.ped, { n });
      poly(p, 'flat', [[-PW / 2 - .25, RY - .02, z + e * .1], [PW / 2 + .25, RY - .02, z + e * .1], [PW / 2 + .25, RY + .12, z + e * .1], [-PW / 2 - .25, RY + .12, z + e * .1]], M, { n });
      if (S.id === 'rus') vdisc(p, 0, RY + .85, z + e * .04, 0, e, .35, '#c8a878', 8);
      else {
        ff(p, 'flat', F, 0, RY + .78, 0, .34, 1.1, FG); vdisc(p, 0, RY + 1.45, z + e * .04, 0, e, .17, FG, 6);
        fpoly(p, 'flat', F, [[-.6, RY + .15], [-.25, RY + .15], [-.32, RY + 1.0], [-.5, RY + 1.0]], 0, FG); fpoly(p, 'flat', F, [[.25, RY + .15], [.6, RY + .15], [.5, RY + 1.0], [.32, RY + 1.0]], 0, FG);
        for (const s of [-1, 1]) { fpoly(p, 'flat', F, [[s * 1.0, RY + .15], [s * 2.6, RY + .15], [s * 2.4, RY + .45], [s * 1.15, RY + .6]], 0, FG); vdisc(p, s * 1.0, RY + .7, z + e * .04, 0, e, .15, FG, 6); }
      }
      const AC = S.id === 'hel' ? S.gold : S.id === 'rus' ? CC.tile2 : CC.tile2;
      for (const d of [1, -1]) {
        const az = z + e * .02, pal = (x, y, s2) => { const P = [[x, y, az]]; for (let k = 0; k <= 4; k++) { const a = Math.PI * (.15 + .7 * k / 4); P.push([x + Math.cos(a) * .55 * s2, y + Math.sin(a) * .7 * s2, az]); } poly(p, 'flat', P, AC, { n: [0, 0, d] }); };
        pal(0, RY + RH + .05, 1); pal(-PW / 2 - .1, RY + .1, .6); pal(PW / 2 + .1, RY + .1, .6);
      }
      if (S.statues) for (const s of [-1, 1]) statuette(r, s * (PW / 2 - .2), RY + .12, z - e * .25, .55, S.gold, e > 0 ? 0 : Math.PI, 1);
    }
  } else if (T === 'dome') {
    sbox(p, 'wash', PW + .45, .3, PL + .45, M, 0, RY - .0, 0, { skip: 'ny' });
    for (const s of [-1, 1]) { sbox(p, 'wash', PW + .45, .35, .2, M, 0, RY + .3, s * (PL / 2 + .12)); sbox(p, 'wash', .2, .35, PL + .45, M, s * (PW / 2 + .12), RY + .3, 0); }
    const dz = (CZ0 + CZ1) / 2;
    srad(p, 'wash', 0, dz, RY + .15, RY + 1.6, 2.9, 2.9, M, { seg: 16 }); srad(p, 'wash', 0, dz, RY + 1.6, RY + 1.85, 3.05, 3.05, S.cap, { seg: 16 });
    for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * TAU; frect(p, 'flat', Math.cos(a) * 2.91, RY + .9, dz + Math.sin(a) * 2.91, Math.cos(a), Math.sin(a), .35, .8, CC.glass); }
    dome(r, 3.0, S.dome, 0, RY + 1.85, dz); srad(p, 'wash', 0, dz, RY + 4.75, RY + 5.35, .35, .35, M, { seg: 8 }); dome(r, .4, S.dome, 0, RY + 5.35, dz); ball(r, .14, S.gold, 0, RY + 5.85, dz, 0);
    const FP = { x: 0, z: PL / 2 + .25, nx: 0, nz: 1 }; fpoly(p, 'wash', FP, [[-PW / 2, RY + .45], [PW / 2, RY + .45], [0, RY + 1.6]], 0, M); fpoly(p, 'flat', FP, [[-PW / 2 + .5, RY + .5], [PW / 2 - .5, RY + .5], [0, RY + 1.4]], .02, S.dome);
  } else {
    const z1 = PL / 2 - .3;
    sbox(p, 'flat', CW * 2 + .9, .32, z1 - CZ0 + .8, S.rfE, 0, EY + .66, (z1 + CZ0) / 2, { top: S.rf[0] });
    for (let i = 0; i < 5; i++) hornsC(p, -CW + i * CW / 2, EY + .82, z1 + .1, .7, 0, S.tr[2]);
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) hornsC(p, s * (CW + .2), EY + .82, CZ0 + 1 + j * 3, .7, HP, S.tr[2]);
    sbox(p, 'plas', 1.4, 1.0, 1.4, S.hw[0], 0, EY + 1.3, (CZ0 + CZ1) / 2, {}); sbox(p, 'flat', 1.8, .16, 1.8, S.rfE, 0, EY + 1.88, (CZ0 + CZ1) / 2);
  }
  // front: braziers, offerings, ribbons in `color` on the front columns, the style's extras
  const FZ = SL / 2, BZ = FZ + .75, flames = [], bg = pivot(r, 0, .3, 0);
  for (const s of [-1, 1]) { sbox(p, S.ck, .8, .3, .8, M2, s * 3.1, .15, BZ); flames.push(tripod(bg, s * 3.1, BZ, 1.25, PAL.bronze, FIRE, .9)); }
  jar(p, -2.05, FZ + .45, 1.0, CC.tile); jar(p, -1.55, FZ + .75, .8, '#2e2a26'); jar(p, 1.85, FZ + .5, .95, CC.tile);
  srad(p, 'plank', 2.2, FZ + 1.1, 0, .25, .3, .36, '#b89060', { seg: 7 });
  for (let i = 0; i < 5; i++) sbox(p, 'flat', .14, .14, .14, ['#c8382c', '#e8a33a', '#9ac04a', '#6a3a7a'][i % 4], 2.2 + (R() - .5) * .4, .32, FZ + 1.1 + (R() - .5) * .4);
  for (let i = 0; i < 6; i++) sbox(p, 'flat', .12, .1, .12, ['#e04848', '#f2e6c4', '#e8a33a'][i % 3], -.9 + R() * 1.8, Y + .05, FZ - .55 - R() * .3);
  const front = cols.filter(([, z]) => z > PL / 2 - 1.2).sort((a, b) => a[0] - b[0]), fm = front.length >> 1;
  for (const [x, z] of front.slice(fm - 1, fm + 1)) {
    srad(p, 'flat', x, z, Y + 3.0, Y + 3.3, .43, .42, color, { seg: 8 });
    for (const s of [-1, 1]) poly(p, 'flat', [[x + s * .05, Y + 3.1, z + .43], [x + s * .2, Y + 3.1, z + .43], [x + s * .28, Y + 1.7, z + .45], [x + s * .1, Y + 1.75, z + .45]], color, { n: [0, 0, 1] });
  }
  if (S.id === 'rus' || S.id === 'ath') for (const s of [-1, 1]) { gOlive(p, s * 6.3, FZ - 2.5, 1.1, R); circ(p, s * 6.3, FZ - 2.5, .4); }
  if (S.id === 'hel' || S.id === 'myc') for (const s of [-1, 1]) { gCypress(p, s * 6.0, -FZ + 3, 1.2); circ(p, s * 6.0, -FZ + 3, .5); }
  if (S.id === 'cyc') for (const s of [-1, 1]) { pot(r, s * 4.4, .34, FZ - .3, 1.4, '#c8327a'); bougain(r, s * 4.6, 1.3, FZ - .2, R, 4); }
  if (S.id === 'myc') hornsC(p, 0, 0, FZ + 2.1, .9, 0, S.tr[2]);
  p.flames = flames; p.flicker = 1;
  p.update = (dt, t) => { p.flicker = flick(flames[0], t); flick(flames[1], t + 1.7); };
  p.light = anchor(r, 3.1, 2.2, BZ); p.lightColor = '#ffb35a';
  const DZ = FZ + 1.0;
  p.door = anchor(r, 0, 0, DZ, Math.PI); r.userData.door = { x: 0, z: DZ };
  rect(p, 0, 0, SW / 2, SL / 2 + .1);
  for (const s of [-1, 1]) circ(p, s * 3.1, BZ, .55);
  return cdone(p);
}

// City-square fountain in the style (collider r 2.7): 'ath' a fountain house (krene) with a Doric porch and lion spouts,
// 'cyc' a whitewashed round basin with a blue-tiled pillar, 'myc' a stone basin with a red Minoan column and bull-head
// spouts, 'hel' an octagonal painted basin with a gilt statue, 'rus' a spring wall with a trough under a plane tree.
export function gFountain(seed = 1) {
  const S = gs(), p = newProp('fountain'), r = p.root, R = rng(seed * 9 + 21), WT = '#3f84ad';
  // round 33 (Roy): the water runs. Every jet and curtain, the ripples in each basin and bowl and the splash where the jets
  // land are fountainfx.js meshes (animated in their shaders, kept out of the bake); the still water stays as it was under them
  const fx = fountainFx();
  const spout = (a, b, c, d, w = .08) => {
    const P = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + Math.sin(t * Math.PI) * c - t * t * d, lerp(a[2], b[2], t)];
    fx.fall([0, 1, 2, 3, 4, 5].map((k) => P(k / 5)), w).splash(b[0], b[1], b[2], w / .08);
    sann(p, 'flat', b[0], b[2], b[1] + .02, .06, .2, '#dff4fb', { seg: 6 });
  };
  const basin = (seg, RB, RH, WY, ST, a0 = 0) => { // round / polygonal basin: plinth, rim, water
    const A = { seg, a0, a1: a0 + TAU, flat: seg < 10 }, RI = RB - .36;
    srad(p, S.ck, 0, 0, -.5, .2, RB + .45, RB + .45, S.W2, A); sann(p, S.ck, 0, 0, .2, RB, RB + .45, S.walk, A);
    srad(p, S.ck, 0, 0, .2, RH - .14, RB, RB, ST, { ...A, ao: [.2, RH, .82] }); srad(p, S.ck, 0, 0, RH - .14, RH, RB + .07, RB + .07, S.cap, A);
    sann(p, S.ck, 0, 0, RH, RI, RB + .07, S.cap, A); srad(p, S.ck, 0, 0, WY - .05, RH, RI, RI, ST, { ...A, inner: true, k: .78 });
    sann(p, 'flat', 0, 0, WY, 0, RI, WT, A); fx.pool(0, WY, 0, RI, { seg, a0 });
  };
  if (S.id === 'ath') {
    sbox(p, S.ck, 4.6, .3, 4.2, S.walk, 0, .15, 0, { skip: 'ny' });
    sbox(p, S.mk, 4.2, 3.4, .5, S.W, 0, 1.85, -1.55, { skip: 'ny' });
    for (const [w, d, x, z] of [[4.2, .34, 0, 1.33], [.34, 2.6, -1.93, -.2], [.34, 2.6, 1.93, -.2]]) sbox(p, S.ck, w, .55, d, S.cap, x, .575, z, { skip: 'ny' });
    poly(p, 'flat', [[-1.8, .7, 1.2], [1.8, .7, 1.2], [1.8, .7, -1.3], [-1.8, .7, -1.3]], WT, { n: [0, 1, 0] }); fx.pool(0, .7, -.05, 0, { w: 3.6, d: 2.5 });
    for (const s of [-1, 1]) gcol(p, S, s * 1.85, 1.65, .3, 3.0, .2);
    const F = { x: 0, z: 1.65, nx: 0, nz: 1 };
    sbox(p, 'flat', 4.4, .3, 3.9, S.cap, 0, 3.45, -.05, { skip: 'ny' });
    meander(p, { x: 0, z: 1.91, nx: 0, nz: 1 }, -2.2, 2.2, 3.45, .3, S.tr[0], S.tr[1]);
    sgable(p, 'tile', 4.0, 4.6, .9, S.rf[0], 0, 3.6, -.05, { ry: HP, edge: S.cap, ridge: S.rfE });
    fpoly(p, 'flat', { x: 0, z: 1.97, nx: 0, nz: 1 }, [[-2.0, 3.65], [2.0, 3.65], [0, 4.4]], 0, S.ped);
    void F;
    for (const x of [-1.1, 0, 1.1]) { sbox(p, 'flat', .32, .32, .14, CC.bronze, x, 1.7, -1.24); spout([x, 1.65, -1.15], [x, .72, -.35], .1, .3, .07); }
    statuette(r, 0, 2.35, -1.25, .5, PAL.marble, 0, 1);
  } else if (S.id === 'cyc') {
    basin(12, 2.5, .8, .58, S.W);
    srad(p, 'flat', 0, 0, .55, .7, 2.52, 2.52, S.dome, { seg: 12 });
    sbox(p, 'wash', 1.0, 2.2, 1.0, S.W, 0, 1.1, 0, { skip: 'ny' }); for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { ff(p, 'flat', { x: nx * .5, z: nz * .5, nx, nz }, 0, 1.5, .01, .7, .7, S.dome); ff(p, 'flat', { x: nx * .5, z: nz * .5, nx, nz }, 0, 1.5, .015, .4, .4, '#f7f5ef'); spout([nx * .55, 1.0, nz * .55], [nx * 1.7, .6, nz * 1.7], .15, .35); }
    sbox(p, 'wash', 1.25, .2, 1.25, S.cap, 0, 2.3, 0); srad(p, 'flat', 0, 0, 2.4, 2.9, .25, .38, CC.tile, { seg: 7 }); srad(p, 'flat', 0, 0, 2.9, 3.15, .38, .14, CC.tile, { seg: 7 });
    for (const a of [.6, 2.4, 4.1]) pot(r, Math.cos(a) * 2.65, .2, Math.sin(a) * 2.65, 1.1, a > 3 ? '#e04848' : '#c8327a');
  } else if (S.id === 'myc') {
    basin(4, 2.6, .85, .6, S.W, Math.PI / 4);
    srad(p, 'flat', 0, 0, .65, .82, 2.68, 2.68, S.tr[0], { seg: 4, a0: Math.PI / 4, a1: Math.PI / 4 + TAU, flat: true });
    sbox(p, 'ash', 1.0, .8, 1.0, S.cap, 0, .6, 0);
    gcol(p, S, 0, 0, 1.0, 2.0, .3);
    srad(p, 'flat', 0, 0, 3.0, 3.3, .3, 1.0, CC.bronze, { seg: 10 }); srad(p, 'flat', 0, 0, 3.3, 3.38, 1.0, 1.0, CC.bronze, { seg: 10 }); sann(p, 'flat', 0, 0, 3.36, 0, .94, WT, { seg: 10 }); fx.pool(0, 3.36, 0, .94, { seg: 10 });
    for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * TAU, c = Math.cos(a), s = Math.sin(a); spout([c * 1.0, 3.3, s * 1.0], [c * 1.5, .6, s * 1.5], .1, 1.0, .07); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU, c = Math.cos(a), s = Math.sin(a), ry = Math.atan2(c, s); sbox(p, 'flat', .34, .3, .2, CC.bronze, c * .6, .75, s * .6, { ry }); hornsC(p, c * .62, .9, s * .62, .38, ry + HP, CC.bronze); spout([c * .72, .7, s * .72], [c * 1.9, .6, s * 1.9], .12, .2); }
    hornsC(p, 0, .2, 3.05, .5, 0, S.tr[2]);
  } else if (S.id === 'hel') {
    basin(8, 2.55, .8, .56, S.cap, Math.PI / 8);
    srad(p, 'flat', 0, 0, .3, .55, 2.56, 2.56, S.tr[0], { seg: 8, a0: Math.PI / 8, a1: Math.PI / 8 + TAU, flat: true }); srad(p, 'flat', 0, 0, .55, .6, 2.57, 2.57, S.gold, { seg: 8, a0: Math.PI / 8, a1: Math.PI / 8 + TAU, flat: true });
    const PA = { seg: 8, a0: Math.PI / 8, a1: Math.PI / 8 + TAU, flat: true };
    srad(p, S.ck, 0, 0, .5, 1.6, .8, .8, S.tr[1], PA); sann(p, S.ck, 0, 0, 1.6, 0, .9, S.cap, PA);
    srad(p, 'flat', 0, 0, 1.6, 2.6, .34, .3, S.cT, { seg: 8 }); srad(p, 'flat', 0, 0, 2.6, 2.8, .3, 1.0, S.cap, { seg: 12 }); sann(p, 'flat', 0, 0, 2.78, 0, .95, WT, { seg: 12 }); fx.pool(0, 2.78, 0, .95, { seg: 12 });
    statuette(r, 0, 2.8, 0, 1.0, S.gold, .6, 1);
    for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * TAU, c = Math.cos(a), s = Math.sin(a); fx.fall([[c * 1.0, 2.75, s * 1.0], [c * 1.22, 1.6, s * 1.22], [c * 1.3, .56, s * 1.3]], .26, .05).splash(c * 1.3, .56, s * 1.3, 1.6); const b = i / 4 * TAU, bc = Math.cos(b), bs = Math.sin(b); sbox(p, 'flat', .3, .3, .12, S.gold, bc * .8, 1.1, bs * .8, { ry: Math.atan2(bc, bs) }); spout([bc * .9, 1.05, bs * .9], [bc * 2.0, .56, bs * 2.0], .15, .3); }
  } else {
    sbox(p, 'rub', 4.0, .2, 3.6, S.walk, 0, .1, 0, { skip: 'ny' });
    sbox(p, S.mk, 3.6, 2.4, .6, S.W, -.3, 1.2, -1.3, { skip: 'ny', top: S.cap });
    sgable(p, 'tile', 3.9, 1.0, .3, S.rf[0], -.3, 2.4, -1.3, { edge: S.rfE });
    const F = { x: -.3, z: -1.0, nx: 0, nz: 1 }; archWin(p, F, 0, 1.6, .6, .8, S.cap, '#4a3a2a'); ff(p, 'flat', F, 0, 1.6, .06, .2, .2, CC.bronze);
    sbox(p, S.ck, 3.0, .7, 1.1, S.cap, -.3, .35, -.35, { skip: 'ny' }); sbox(p, 'flat', 2.7, .02, .8, WT, -.3, .62, -.35); fx.pool(-.3, .63, -.35, 0, { w: 2.7, d: .8 });
    spout([-.3, 1.55, -.9], [-.3, .64, -.4], .05, .25, .09);
    tcyl(r, .28, .4, 3.0, '#8a7a62', 1.7, 1.5, 1.2, 6);
    for (let k = 0; k < 4; k++) ball(r, 1.25 - k * .15, k % 2 ? '#6f9a4e' : '#5d8a40', 1.6 + (R() - .5) * 1.4, 3.5 + k * .35, 1.0 + (R() - .5) * 1.4, 0).scale.y = .7;
    potC(p, -2.0, .9, R, 1.1); potC(p, -1.6, 1.4, R, .8); jar(p, .6, 1.2, 1.1, CC.tile);
    sbox(p, 'ash', 1.4, .42, .45, S.cap, -1.0, .21, 1.5);
  }
  circ(p, 0, 0, 2.7);
  fx.build(r);
  return cdone(p);
}

// Banner on a pole in the style: Athens a marble base and a bronze owl, Cycladic a whitewashed pier, Mycenaean a red post
// with a gold double axe, Hellenistic a gilt pole with a winged Nike, rustic a wooden pole with an olive wreath. r .25.
export function gBanner(color = '#b42a2a', seed = 1) {
  const S = gs(), p = newProp('banner'), r = p.root, em = ((seed | 0) % 4 + 4) % 4, id = S.id;
  const PC = id === 'myc' ? S.tr[0] : id === 'hel' ? S.gold : id === 'cyc' ? '#f4f2ec' : CC.woodD;
  if (id === 'cyc') sbox(p, 'wash', .6, 1.2, .6, S.W, 0, .6, 0, { top: S.dome }); else sbox(p, S.ck, .7, .35, .7, S.cap, 0, .175, 0);
  if (id === 'ath') sbox(p, S.ck, .5, .3, .5, S.cap, 0, .5, 0);
  cyl(r, .07, 5.0, PC, 0, 2.6, 0, 6);
  if (id === 'ath') { ball(r, .17, CC.bronze, 0, 5.3, 0, 0).scale.y = 1.2; ball(r, .12, CC.bronze, 0, 5.55, 0, 0); for (const s of [-1, 1]) sbox(p, 'flat', .05, .05, .02, S.gold, s * .05, 5.57, .11); }
  else if (id === 'myc') { const P = (u, v) => [u, 5.35 + v, 0]; for (const d of [1, -1]) for (const s of [-1, 1]) poly(p, 'flat', [P(s * .06, -.05), P(s * .42, -.3), P(s * .34, .05), P(s * .42, .38), P(s * .06, .12)], S.gold, { n: [0, 0, d] }); sbox(p, 'flat', .12, .6, .12, PC, 0, 5.3, 0); }
  else if (id === 'hel') { statuette(r, 0, 5.1, 0, .4, S.gold, 0, 1); for (const s of [-1, 1]) poly(p, 'flat', [[s * .06, 5.55, -.05], [s * .45, 5.85, -.1], [s * .3, 5.4, -.08]], S.gold, { n: [0, 0, -1] }); }
  else if (id === 'rus') { const t = mk(r, torusGeo(.3, .07, 3, 10), '#5f8a3e', 0, 5.0, .02); t.castShadow = false; }
  else srad(p, 'flat', 0, 0, 5.1, 5.45, .11, 0, S.gold, { seg: 4 });
  gcloth(p, S, 0, 4.75, .1, 0, 1, 1.25, 2.6, color, em, true);
  if (id === 'cyc') { const w = 1.25; for (const y of [3.4, 2.9]) poly(p, 'flat', [[-w / 2, y, .115], [w / 2, y, .115], [w / 2, y - .14, .115], [-w / 2, y - .14, .115]], '#f7f5ef', { n: [0, 0, 1] }); }
  circ(p, 0, 0, .25);
  return cdone(p);
}

// ---- citadel
// Fortified acropolis (~28 x 24, gate on +z) in the style: curtain walls with four corner towers, a propylon gatehouse, a
// tall square pyrgos, a palace hall with a columned porch, an altar, trees. Same colliders and anchors as the older kit.
export function gCitadel(seed = 1, color = '#b42a2a') {
  const S = gs(), p = newProp('citadel'), r = p.root, R = rng(seed * 13 + 5), em = seed % 4;
  const X = 11, Z = 9, H = 6.0;
  poly(p, 'cob', [[-X, .04, Z], [X, .04, Z], [X, .04, -Z], [-X, .04, -Z]], S.cob, { n: [0, 1, 0] });
  const run = (x, z, ry, L, ex = true) => { frame(p, x, z, ry); gCurtain(p, S, L, { R, h: H, t: 1.8, foot: 3, extras: ex }); };
  run(0, -Z, Math.PI, X * 2, false); run(X, 0, HP, Z * 2); run(-X, 0, -HP, Z * 2, false);
  for (const s of [-1, 1]) run(s * 7.4, Z, 0, 7.6);
  for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
    const back = sz < 0, g = frame(p, sx * X, sz * Z, 0);
    gTower(p, g, S, { sq: back || S.id === 'myc' || S.id === 'rus' || S.sqTow, r: 2.9, hw: 2.7, seg: 12, top: 8.4, foot: 3, R, door: false, ivy: sz > 0, crown: back ? S.tow[1] : S.tow[0], color, slits: [[1, 3.2], [3, 5.2], [10, 4.0]] });
  }
  unframe(p);
  // propylon gatehouse
  const GZ = Z, GD = 1.7, GH = 8.0;
  const g = frame(p, 0, GZ, 0);
  gPortal(p, S, { PW: 1.6, D: GD, HB: GH, X: 3.6, R, color, seed, par: g });
  for (const s of [-1, 1]) { gcloth(p, S, s * 2.75, GH - .4, GD + .08, 0, 1, 1.0, 3.2, color, em); }
  unframe(p);
  // the pyrgos (door toward the court)
  const KX = -5.4, KZ = -3.6, KW = 3.3, KH = 12.5;
  const gk = frame(p, KX, KZ, Math.PI);
  gTower(p, gk, S, { sq: true, hw: KW, top: KH, foot: 3, R, crown: S.id === 'cyc' ? 'dome' : S.tow[1], color });
  unframe(p);
  gcloth(p, S, KX, KH - 1.0, KZ + KW + .06, 0, 1, 1.5, 4.6, color, em);
  // the palace hall: walls, a porch of four columns toward the court, the style's roof and frieze
  const HX = 4.6, HZ = -4.6, HL = 10, HD = 2.6, HH = 5.4, PZ = HZ + HD + 1.5, PL = gpick(R, S.hw);
  sbox(p, 'rub', HL + .4, 1.5, HD * 2 + .4, S.rub, HX, -.6, HZ, { skip: 'ny py' });
  sbox(p, S.hk, HL, HH, HD * 2, S.id === 'rus' ? PL : S.id === 'myc' ? S.hw[0] : PL, HX, HH / 2, HZ, { skip: 'ny py', jit: .06, div: 2.5, ao: [0, 2, .88] });
  if (S.sh) sbox(p, S.sk, HL + .08, S.sh, HD * 2 + .08, S.soc[0], HX, S.sh / 2, HZ, { skip: 'ny py' });
  if (S.id === 'myc') for (const y of [1.6, HH - .45]) sbox(p, 'flat', HL + .1, .18, HD * 2 + .1, CC.woodD, HX, y, HZ, { skip: 'ny py' });
  for (let i = 0; i < 4; i++) gcol(p, S, HX - 3.9 + i * 2.6, PZ, 0, HH, .3);
  const FH = { x: HX, z: HZ + HD, nx: 0, nz: 1 };
  gdoor(p, S, FH, 0, S.door[0], { w: 1.4, h: 2.7 }); for (const u of [-3, 3]) gwin(p, S, FH, u, 3.2, S.shut[0], { w: .7, h: 1.1 });
  const RW = HL + .6, RD = PZ - (HZ - HD) + .5, RZ = (PZ + .25 + HZ - HD) / 2;
  sbox(p, 'flat', HL + .3, .4, .4, S.id === 'myc' ? S.tr[0] : S.cap, HX, HH + .2, PZ);
  if (S.band !== 'none') gband(p, S, { x: HX, z: PZ + .21, nx: 0, nz: 1 }, -HL / 2 + .1, HL / 2 - .1, HH + .2, .36);
  if (S.roof === 'flat' || S.roof === 'flatH') {
    sbox(p, S.roof === 'flatH' ? 'flat' : 'wash', RW, .3, RD, S.roof === 'flatH' ? S.rfE : PL, HX, HH + .55, RZ, { top: S.rf[0] });
    if (S.roof === 'flatH') for (let i = 0; i < 5; i++) hornsC(p, HX - 4 + i * 2, HH + .7, PZ + .1, .6, 0, S.tr[2]);
    else { srad(p, 'wash', HX, HZ, HH + .7, HH + 1.6, 1.8, 1.8, PL, { seg: 12 }); dome(r, 1.9, S.dome, HX, HH + 1.6, HZ); }
  } else if (S.roof === 'gable') roofOver(p, 'tile', RW - .6, RD / 2 - .2, .3, S.pitch, HH + .4, gpick(R, S.rf), HX, RZ, { gk: S.hk, gt: PL, edge: S.rfE });
  else { const ey = HH + .45; ship(p, 'tile', RW, RD, RD / 2 * S.pitch, gpick(R, S.rf), HX, ey, RZ, { edge: S.rfE }); }
  // the court: altar, statue, trees, a well, stairs up the east wall
  sbox(p, S.ck, 1.6, .9, 1.0, S.cap, 1.6, .45, 3.2); sbox(p, 'flat', 1.4, .08, .8, '#4a2a1a', 1.6, .92, 3.2);
  if (S.id === 'myc') hornsC(p, 1.6, .9, 3.2, .7, 0, S.tr[2]); else { sbox(p, S.ck, .9, 1.2, .9, S.cap, -1.4, .6, 1.8); statuette(r, -1.4, 1.2, 1.8, 1.4, S.statues ? S.gold : S.id === 'cyc' ? '#f4f2ec' : CC.bronze, 0, 1); }
  ggreen(p, S, 7.6, 4.6, R, 1.1); if (S.green !== 'cypress') gCypress(p, -8.4, 5.4, 1.0); else gOlive(p, -8.2, 5.4, 1.0, R);
  srad(p, S.ck, 3.4, -.2, 0, .8, .8, .8, S.cap, { seg: 8 }); sann(p, 'flat', 3.4, -.2, .7, 0, .62, '#1e3040', { seg: 8 }); sann(p, S.ck, 3.4, -.2, .8, .6, .85, S.cap, { seg: 8 });
  jar(p, -8.6, 2.6, 1.3, CC.tile); jar(p, -8.0, 2.2, 1.0, '#a8562e'); jar(p, 8.0, 1.6, 1.2, CC.tile);
  for (let i = 0; i < 9; i++) sbox(p, S.ck, 1.2, .4 * (i + 1), .6, S.walk, X - 1.55, .2 * (i + 1), -1.2 + i * .62, { skip: 'ny px' });
  p.light = anchor(r, 0, 3.0, GZ + GD + 1.0); p.lightColor = '#ffb35a';
  p.gate = anchor(r, 0, 0, GZ + GD + 1.4);
  rect(p, 0, 0, X + .4, Z + .4); rect(p, 0, GZ + GD / 2, 3.6, GD / 2 + .3);
  for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) circ(p, sx * X, sz * Z, 3.0);
  return cdone(p);
}

// ================================================================== CIVIC BUILDINGS (agora, sanctuary, theatre)
// Larger civic pieces in the current Greek style (the medieval look falls back to the Athenian palette), built from the
// merged-geometry kit (a few draw calls each). Marble or limestone with small painted accents, terracotta roofs.
const civic = () => { const S = gs(); return { S, WK: S.mk === 'iso' ? 'iso' : 'ash', M: S.tm[0], M2: S.tm[1], M3: S.tm[2], paint: S.cpaint || DORIC.cpaint, RF: S.rf[0], RE: S.rfE }; };
// pediment on the end of a gable roof at z (e = facing ±1), eaves width W at height RY, rise RH: blue tympanum with marble
// figures (a central god, standing then kneeling figures, reclining ones in the corners), raking cornice, gilt acroteria
function pediment(p, z, e, W, RY, RH, M, TY = '#3a5888', FG = '#efe8da', AC = '#d9a63a') {
  const F = { x: 0, z: z + e * .03, nx: 0, nz: e }, b = RY + .12, hw = W / 2;
  poly(p, 'flat', [[-hw + .1, RY + .02, z], [hw - .1, RY + .02, z], [0, RY + RH - .2, z]], TY, { n: [0, 0, e] });
  const h0 = RH - .45; ff(p, 'flat', F, 0, b + h0 * .4, 0, h0 * .22, h0 * .8, FG); vdisc(p, 0, b + h0 * .88, z + e * .04, 0, e, h0 * .1, FG, 6);
  for (const s of [-1, 1]) {
    for (let k = 1; k < 4; k++) { const u = s * hw * (.12 + k * .19), hh = ((RH - .3) * (1 - Math.abs(u) / (hw - .5)) - .2) * .82; if (hh < .25) continue; fpoly(p, 'flat', F, [[u - hh * .2, b], [u + hh * .2, b], [u + hh * .1 + s * .05, b + hh], [u - hh * .1 + s * .05, b + hh]], .01, FG); vdisc(p, u + s * .05, b + hh + hh * .1, z + e * .045, 0, e, hh * .11, FG, 5); }
    const u0 = s * hw * .72, u1 = s * hw * .9; fpoly(p, 'flat', F, [[u0, b], [u1, b], [u1 - s * .05, b + .12], [u0 + s * .1, b + .28]], .01, FG); vdisc(p, u0 + s * .03, b + .33, z + e * .045, 0, e, .09, FG, 5);
  }
  poly(p, 'flat', [[-hw - .25, RY - .02, z + e * .1], [hw + .25, RY - .02, z + e * .1], [hw + .25, RY + .12, z + e * .1], [-hw - .25, RY + .12, z + e * .1]], M, { n: [0, 0, e] });
  for (const [x, y, sc] of [[0, RY + RH + .05, 1], [-hw - .1, RY + .1, .6], [hw + .1, RY + .1, .6]]) { const P = [[x, y, z + e * .02]]; for (let k = 0; k <= 4; k++) { const a = Math.PI * (.15 + .7 * k / 4); P.push([x + Math.cos(a) * .55 * sc, y + Math.sin(a) * .7 * sc, z + e * .02]); } poly(p, 'flat', P, AC, { n: [0, 0, e] }); }
}

// Stoa: a long colonnaded hall, len m long (12..40) by 8 deep, facing +z. A Doric colonnade on a two-step stylobate, an
// Ionic inner row, shop doorways in the painted back wall, a triglyph frieze and a low tiled gable roof whose front eave
// stops at the cornice so the frieze shows from the game camera. Colliders: the back and end walls and every column.
export function makeStoa(len = 24, seed = 1) {
  const { S, WK, M, M2, M3, paint, RF, RE } = civic(), p = newProp('stoa'), R = rng(seed * 13 + len);
  len = Math.max(12, Math.min(40, len));
  const hl = len / 2, D = 8, Y = .6, CH = 4.4, zf = D / 2 - .55, top = Y + CH, WH = CH + 1.1;
  sbox(p, WK, len + 1.2, .3, D + 1.2, M3, 0, .15, 0, { top: M2, jit: .05 }); sbox(p, WK, len + .6, .3, D + .6, M2, 0, .45, 0, { top: M, jit: .05 });
  sbox(p, WK, len, WH, .5, M2, 0, Y + WH / 2, -D / 2 + .25, { jit: .06, ao: [Y, Y + 3, .85] });
  for (const s of [-1, 1]) sbox(p, WK, .5, WH, D - .3, M2, s * (hl - .25), Y + WH / 2, -.15, { jit: .06, ao: [Y, Y + 3, .85] });
  // the back wall inside: a red dado, shop doorways with lintels, jars and bales at some of them
  const FB = { x: 0, z: -D / 2 + .5, nx: 0, nz: 1 }, nb = Math.max(2, Math.round((len - 1) / 4.6));
  ff(p, 'flat', FB, 0, Y + .55, .01, len - 1, 1.1, S.tr ? S.tr[0] : '#9a3a2c', { k: .9 }); ff(p, 'flat', FB, 0, Y + 1.12, .015, len - 1, .06, S.gold || '#d9a63a');
  for (let i = 0; i < nb; i++) {
    const u = -hl + .5 + (i + .5) * (len - 1) / nb;
    ff(p, 'flat', FB, u, Y + 1.25, .02, 1.6, 2.6, M); ff(p, 'flat', FB, u, Y + 1.15, .03, 1.2, 2.3, '#2a2018'); fbx(p, WK, FB, u, Y + 2.45, .08, 1.7, .18, .16, M);
    if (R() < .6) jar(p, u + .9, -D / 2 + 1.0, .9 + R() * .3, R() < .5 ? CC.tile : '#a8562e', Y); else if (R() < .5) sbox(p, 'plank', .7, .6, .6, CC.wood2, u - .9, Y + .3, -D / 2 + 1.0, { ry: R() });
  }
  // colonnades
  const n = Math.max(4, Math.round((len - 1.2) / 2.3)), cols = [];
  for (let i = 0; i <= n; i++) { const x = -hl + .6 + i * (len - 1.2) / n; gcol(p, S, x, zf, Y, CH, .34, { ord: 'doric', c: M, k: M, paint }); cols.push([x, zf, .42]); }
  for (let i = 1; i < n; i += 2) { const x = -hl + .6 + i * (len - 1.2) / n; gcol(p, S, x, 0, Y, CH, .27, { ord: 'ionic', c: M, k: M, paint }); cols.push([x, 0, .34]); }
  // entablature on the front: architrave, painted triglyph frieze, cornice
  sbox(p, 'flat', len, .55, .72, M2, 0, top + .275, zf, { skip: 'ny' });
  sbox(p, 'flat', len + .02, .5, .74, M, 0, top + .8, zf, { skip: 'ny' });
  doricEnt(p, { x: 0, z: zf + .38, nx: 0, nz: 1 }, len, top + .8, .5, M);
  sbox(p, 'flat', len + .5, .22, 1.0, M, 0, top + 1.16, zf + .1);
  ff(p, 'flat', { x: 0, z: zf + .6, nx: 0, nz: 1 }, 0, top + 1.2, .01, len + .5, .08, S.tr ? S.tr[0] : '#9a3a2c');
  // the roof: ridge along x from the back wall to the cornice, closed gable ends, antefixes along the front eave
  const z0 = -D / 2 - .3, z1 = zf + .42, RD = z1 - z0, RZ = (z0 + z1) / 2, RY = top + 1.27, RH = 1.5;
  sgable(p, 'tile', len + .6, RD, RH, RF, 0, RY, RZ, { edge: M2, ridge: RE });
  for (const s of [-1, 1]) poly(p, WK, [[s * (hl + .28), RY, z0], [s * (hl + .28), RY, z1], [s * (hl + .28), RY + RH, RZ]], M2, { n: [s, 0, 0] });
  if (S.anti) for (let x = -hl; x <= hl + .01; x += len / Math.round(len / 1.2)) poly(p, 'flat', [[x - .14, RY - .02, z1 + .02], [x + .14, RY - .02, z1 + .02], [x, RY + .3, z1 + .02]], S.anti, { n: [0, 0, 1] });
  rect(p, 0, -D / 2 + .25, hl, .3); for (const s of [-1, 1]) rect(p, s * (hl - .25), -.15, .3, (D - .3) / 2);
  for (const [x, z, rr] of cols) circ(p, x, z, rr);
  p.center = anchor(p.root, 0, Y, 0);
  return cdone(p);
}

// Theatre: rows stepped seat rows of limestone (6..18; a little more than a half circle) round a paved orchestra with an
// altar, open side passages (parodoi) and the skene, a stage building with an Ionic proskenion. Orchestra centre at the
// origin; the cavea rises toward -z, the skene stands toward +z (put the cavea against a slope). Outer radius
// 7.7 + rows * .85. The seats are solid (colliders along the arc); the orchestra and the parodoi are walkable.
export function makeTheatre(rows = 12, seed = 1) {
  const { S, WK, M, M2, M3, paint, RF, RE } = civic(), p = newProp('theatre'), R = rng(seed * 7 + rows);
  rows = Math.max(6, Math.min(18, rows | 0));
  const OR = 6.5, R0 = OR + 1.2, RW = .85, RT = .42, a0 = Math.PI - .3, a1 = TAU + .3, seg = 24, A = { seg, a0, a1 }, Ro = R0 + rows * RW, Ht = rows * RT + .3;
  const ST = ['#d6cdb8', '#cfc5ae', '#dcd3bf'];
  for (let k = 0; k < rows; k++) {
    const ri = R0 + k * RW, hk = .3 + (k + 1) * RT, t = k % 6 === 5 ? M : ST[k % 3];
    sann(p, WK, 0, 0, hk, ri, ri + RW, t, A);
    srad(p, WK, 0, 0, hk - RT, hk, ri, ri, t, { ...A, inner: true, k: .78 });
  }
  srad(p, WK, 0, 0, 0, .3 + RT, R0 - .02, R0 - .02, M3, { ...A, inner: true, k: .8 });
  // the outer retaining wall and the walls closing the two ends (analemmata)
  srad(p, WK, 0, 0, 0, Ht, Ro, Ro, S.W, { ...A, jit: .08, ao: [0, 3, .85] }); sann(p, WK, 0, 0, Ht, Ro - .02, Ro + .5, M2, A);
  srad(p, WK, 0, 0, Ht - .3, Ht, Ro + .5, Ro + .5, M2, A);
  for (const a of [a0, a1]) {
    const c = Math.cos(a), s = Math.sin(a), d = a === a0 ? 1 : -1, P = (r, y) => [c * r, y, s * r];
    poly(p, WK, [P(R0, 0), P(Ro + .5, 0), P(Ro + .5, Ht), P(R0, .3 + RT)], S.W, { n: [s * d, 0, -c * d], jit: .08 });
    for (let k = 0; k < rows; k++) { const ri = R0 + k * RW, hk = .3 + (k + 1) * RT; poly(p, WK, [P(ri, 0), P(ri + RW, 0), P(ri + RW, hk), P(ri, hk)], S.W, { n: [s * d, 0, -c * d], k: .9 }); }
  }
  // stairways (klimakes) radiating up the cavea, every row a step darker
  const na = 7;
  for (let i = 0; i < na; i++) {
    const am = a0 + .25 + i * (a1 - a0 - .5) / (na - 1);
    for (let k = 0; k < rows; k++) { const ri = R0 + k * RW, hk = .3 + (k + 1) * RT + .012, w = .45 / ri, P = (a, r) => [Math.cos(a) * r, hk, Math.sin(a) * r]; poly(p, 'flat', [P(am - w, ri), P(am + w, ri), P(am + w, ri + RW), P(am - w, ri + RW)], '#a89e8a', { n: [0, 1, 0] }); }
  }
  // the orchestra: beaten earth in a stone ring, the thymele altar at its centre
  sann(p, 'flat', 0, 0, .03, 0, OR, '#cdb994', { seg: 20 }); sann(p, WK, 0, 0, .05, OR, OR + .5, M2, { seg: 24 });
  sbox(p, WK, .9, .7, .9, M, 0, .35, 0, { top: M2 }); sbox(p, 'flat', 1.1, .12, 1.1, S.tr ? S.tr[0] : '#9a3a2c', 0, .76, 0);
  // the skene (facing -z, toward the seats): a stage on an Ionic proskenion with painted panels, three doors above
  const SW = OR * 2 + 6, z0 = OR + .5, PH = 2.6, PD = 2.0, SZ = z0 + PD, SD = 3.4, SH = 6.2;
  sbox(p, WK, SW - 3, PH, PD, M2, 0, PH / 2, z0 + PD / 2, { skip: 'ny', top: '#b8a888' });
  const FP = { x: 0, z: z0, nx: 0, nz: -1 }, np = 8;
  for (let i = 0; i <= np; i++) { const u = -(SW - 3) / 2 + .3 + i * (SW - 3.6) / np; gcol(p, S, u, z0 - .05, 0, PH - .2, .19, { ord: 'ionic', c: M, k: M, paint }); if (i < np) ff(p, 'flat', FP, -(u + (SW - 3.6) / np / 2), PH / 2 - .1, .02, (SW - 3.6) / np - .5, PH - .9, i % 2 ? '#34508a' : '#8e3a2e', { k: .9 }); }
  sbox(p, 'flat', SW - 2.8, .2, .4, M, 0, PH - .1, z0 - .05);
  sbox(p, WK, SW, SH, SD, S.W, 0, SH / 2, SZ + SD / 2, { skip: 'ny', jit: .08, ao: [0, 3, .85] });
  const FS = { x: 0, z: SZ, nx: 0, nz: -1 };
  for (const u of [-4, 0, 4]) { ff(p, 'flat', FS, u, PH + 1.15, .02, u ? 1.4 : 1.8, 2.3, M); ff(p, 'flat', FS, u, PH + 1.1, .03, u ? 1.0 : 1.4, 2.1, '#2a2018'); }
  meander(p, FS, -SW / 2 + .4, SW / 2 - .4, SH - .5, .4, S.tr ? S.tr[1] : '#34508a', S.gold || '#d9a63a');
  for (const s of [-1, 1]) sbox(p, WK, 2.4, SH - 1, 2.4, S.W, s * (SW / 2 - 1.2), (SH - 1) / 2, z0 + 1.0, { skip: 'ny', jit: .08 }); // paraskenia
  sgable(p, 'tile', SW + .4, SD + .6, 1.1, RF, 0, SH, SZ + SD / 2, { edge: M2, ridge: RE });
  for (const s of [-1, 1]) poly(p, WK, [[s * (SW / 2 + .2), SH, SZ - .3], [s * (SW / 2 + .2), SH, SZ + SD + .3], [s * (SW / 2 + .2), SH + 1.1, SZ + SD / 2]], M2, { n: [s, 0, 0] });
  if (S.green === 'cypress') for (const s of [-1, 1]) gCypress(p, s * (Ro + 1.5), -2, 1.2); else for (const s of [-1, 1]) gOlive(p, s * (Ro + 1.5), -2, 1.0, R);
  // colliders: boxes along the cavea arc, the skene, the stage, the paraskenia
  const nc = 12;
  // (each box reaches the outer wall's arc, so no wedge between two lets her into the seats; the two trees are solid: round 19)
  for (let i = 0; i < nc; i++) { const am = a0 + (i + .5) * (a1 - a0) / nc, rm = (R0 + Ro + .5) / 2; rect(p, Math.cos(am) * rm, Math.sin(am) * rm, (Ro + .5) * Math.tan((a1 - a0) / nc / 2) + .05, (Ro + .5 - R0) / 2, am + HP); }
  for (const s of [-1, 1]) circ(p, s * (Ro + 1.5), -2, .45);
  rect(p, 0, SZ + SD / 2, SW / 2, SD / 2); rect(p, 0, z0 + PD / 2, (SW - 3) / 2, PD / 2 + .1); for (const s of [-1, 1]) rect(p, s * (SW / 2 - 1.2), z0 + 1.0, 1.2, 1.2);
  circ(p, 0, 0, .6);
  p.center = anchor(p.root, 0, 0, 0); p.stage = anchor(p.root, 0, PH, z0 + PD / 2);
  return cdone(p);
}

// Propylaea: a monumental gateway on a three-step base facing +z (the approach); the passage runs along z through the
// middle bay. A centre hall with six Doric columns front and back (wider middle bay), a gate wall with five doorways, a
// pediment and tiled roof; two lower wings with three columns in antis. About 25 x 11 m; the middle bay stays walkable.
export function makePropylaea(seed = 1) {
  const { S, WK, M, M2, M3, paint, RF, RE } = civic(), p = newProp('propylaea'), R = rng(seed * 5 + 3);
  const W = 11, D = 10, Y = 1.0, CH = 5.2, top = Y + CH, xs = [-4.7, -3.0, -1.35, 1.35, 3.0, 4.7], cols = [];
  for (let s = 0; s < 3; s++) sbox(p, WK, 25 - s * .5, .34, D + 1.6 - s * .5, s % 2 ? M2 : M3, 0, .17 + s * .33, 0, { top: s === 2 ? M : s % 2 ? M2 : M3, jit: .05 });
  sbox(p, 'flat', 2.6, .02, D + 1.6, '#b8ad96', 0, Y + .01, 0); // the worn ramp up the middle
  for (const z of [D / 2 - .55, -D / 2 + .55]) for (const x of xs) { gcol(p, S, x, z, Y, CH, .42, { ord: 'doric', c: M, k: M, paint }); cols.push([x, z]); }
  for (const s of [-1, 1]) sbox(p, WK, .55, CH, D - 1.6, M2, s * (W / 2 - .25), Y + CH / 2, 0, { jit: .05 });
  // the gate wall with five doorways (the middle one for processions)
  const GZ = -1.2, ops = [[-4.0, .8, 2.6], [-2.45, 1.2, 3.4], [0, 2.4, 4.4], [2.45, 1.2, 3.4], [4.0, .8, 2.6]];
  let x0 = -W / 2 + .5;
  for (const [cx, w, h] of ops) {
    if (cx - w / 2 > x0) sbox(p, WK, cx - w / 2 - x0, CH, .7, M2, (x0 + cx - w / 2) / 2, Y + CH / 2, GZ, { jit: .05 });
    sbox(p, WK, w + .02, CH - h, .7, M2, cx, Y + h + (CH - h) / 2, GZ); sbox(p, 'flat', w + .5, .25, .8, M, cx, Y + h + .12, GZ);
    if (cx) for (const s of [-1, 1]) sbox(p, 'flat', .12, h * .9, Math.min(1.1, w * .8), CC.bronze, cx + s * (w / 2 - .06), Y + h * .45, GZ - .4); // bronze leaves folded back
    x0 = cx + w / 2;
  }
  sbox(p, WK, W / 2 - .5 - x0, CH, .7, M2, (x0 + W / 2 - .5) / 2, Y + CH / 2, GZ);
  // entablature and roof with pediments front and back
  sbox(p, 'flat', W, .6, D, M2, 0, top + .3, 0, { skip: 'ny' }); sbox(p, 'flat', W + .02, .56, D + .02, M, 0, top + .88, 0, { skip: 'ny' });
  for (const [nx, nz, L] of [[0, 1, W], [0, -1, W], [1, 0, D], [-1, 0, D]]) doricEnt(p, { x: nx * (W / 2 + .01), z: nz * (D / 2 + .01), nx, nz }, L, top + .88, .56, M);
  sbox(p, 'flat', W + .5, .22, D + .5, M, 0, top + 1.27, 0);
  const RY = top + 1.38, RH = 1.9;
  sgable(p, 'tile', D + .5, W + .5, RH, RF, 0, RY, 0, { ry: HP, edge: M2, ridge: RE });
  for (const e of [-1, 1]) pediment(p, e * (D / 2 + .12), e, W, RY, RH, M, S.ped && S.id !== 'myc' ? S.ped : '#3a5888', '#efe8da', S.gold || '#d9a63a');
  // the wings: three Doric columns in antis on the front, closed walls, a low hipped roof
  for (const s of [-1, 1]) {
    const wx = s * (W / 2 + 3.4), WW = 6.2, WD = 7, wz = .6, wh = 3.8, wt = Y + wh;
    sbox(p, WK, WW, wh + .9, .5, M2, wx, Y + (wh + .9) / 2, wz - WD / 2 + .25, { jit: .06 });
    sbox(p, WK, .5, wh + .9, WD - .4, M2, wx + s * (WW / 2 - .25), Y + (wh + .9) / 2, wz - .2, { jit: .06 });
    for (const u of [-1.5, 0, 1.5]) { gcol(p, S, wx + u, wz + WD / 2 - .5, Y, wh, .3, { ord: 'doric', c: M, k: M, paint }); cols.push([wx + u, wz + WD / 2 - .5]); }
    sbox(p, 'flat', WW, .45, .6, M2, wx, wt + .22, wz + WD / 2 - .5); sbox(p, 'flat', WW, .45, .62, M, wx, wt + .67, wz + WD / 2 - .5);
    doricEnt(p, { x: wx, z: wz + WD / 2 - .19, nx: 0, nz: 1 }, WW, wt + .67, .45, M);
    ship(p, 'tile', WW + .6, WD + .3, 1.1, RF, wx, wt + .9, wz - .05, { edge: M2, ridge: RE });
    rect(p, wx, wz - .4, WW / 2, WD / 2 - .6);
  }
  for (const [x, z] of cols) circ(p, x, z, .5);
  for (const s of [-1, 1]) rect(p, s * (W / 2 - .25), 0, .3, (D - 1.6) / 2);
  for (const [cx, w] of [[-4.0, .8], [-2.45, 1.2], [2.45, 1.2], [4.0, .8]]) rect(p, cx, GZ, w / 2 + .3, .4);
  for (const s of [-1, 1]) rect(p, s * 3.25, GZ, .4, .4);
  p.entrance = anchor(p.root, 0, 0, D / 2 + 3); p.passage = { hw: 1.2, hd: D / 2 };
  void R;
  return cdone(p);
}

// Monumental altar (about 6.4 x 4.4, faces +z): a two-step platform, the altar table between Ionic volute ends, a painted
// meander frieze, offerings and a fire on top (p.flames, p.update); the platform is walkable, the table solid.
export function makeAltar(seed = 1) {
  const { S, WK, M, M2, M3, paint } = civic(), p = newProp('altar'), r = p.root, R = rng(seed * 3 + 41);
  sbox(p, WK, 6.4, .25, 4.4, M3, 0, .125, 0, { top: M2 }); sbox(p, WK, 5.8, .25, 3.8, M2, 0, .375, 0, { top: M });
  const y0 = .5, TH = 1.15, TL = 4.4, TD = 1.6;
  sbox(p, 'flat', TL + .3, .2, TD + .3, M2, 0, y0 + .1, 0); sbox(p, WK, TL, TH, TD, M, 0, y0 + .2 + TH / 2, 0, { jit: .04 });
  for (const e of [-1, 1]) { const F = { x: 0, z: e * (TD / 2 + .005), nx: 0, nz: e }; meander(p, F, -TL / 2 + .55, TL / 2 - .55, y0 + .2 + TH * .62, .38, paint[1], S.gold || '#d9a63a'); ff(p, 'flat', F, 0, y0 + .2 + TH * .22, .02, TL - 1.1, .06, paint[2]); }
  const ty = y0 + .2 + TH; sbox(p, 'flat', TL + .2, .16, TD + .2, M, 0, ty + .08, 0);
  for (const s of [-1, 1]) { // volute bolsters at the ends
    sbox(p, 'flat', .55, .5, TD + .2, M, s * (TL / 2 - .1), ty + .41, 0, { f: { px: '#d8ccb4', nx: '#d8ccb4' } });
    for (const d of [-1, 1]) volute(p, s * (TL / 2 - .1), ty + .4, d * (TD / 2 + .1), d, s, .3, M, paint[0], paint[2], false);
  }
  sbox(p, 'flat', 1.6, .12, .9, '#3a2a20', 0, ty + .22, 0); // the hearth with its ash
  const flames = [flame(r, -.3, ty + .26, 0, .8), flame(r, .35, ty + .26, .1, .65)];
  for (let i = 0; i < 4; i++) jar(p, -2.6 + i * 1.7 + (R() - .5) * .3, 1.75 + (R() - .5) * .3, .7 + R() * .3, i % 2 ? CC.tile : '#2e2a26', .5);
  for (let i = 0; i < 6; i++) sbox(p, 'flat', .14, .12, .14, ['#c8382c', '#e8a33a', '#9ac04a', '#f2e6c4'][i % 4], -1.2 + R() * 2.4, .56, 1.25 + R() * .3);
  sbox(p, WK, 2.2, .25, .6, M2, 0, .125, 2.45, { top: M });
  p.flames = flames; p.flicker = 1;
  p.update = (dt, t) => { p.flicker = flick(flames[0], t); flick(flames[1], t + 1.1); };
  p.light = anchor(r, 0, ty + 1, 0); p.lightColor = '#ffb35a';
  rect(p, 0, 0, TL / 2 + .1, TD / 2 + .1);
  return cdone(p);
}

// A statue on a moulded pedestal with an inscription (about 1.7 m square, 4.5 m tall), facing +z. kind 0 bronze hero
// with spear and shield, 1 marble goddess, 2 gilded god, 3 marble youth.
export function makeStatueBase(kind = 0, seed = 1) {
  const { S, WK, M, M2, M3 } = civic(), p = newProp('statue_base'), r = p.root, R = rng(seed * 19 + kind);
  kind = ((kind | 0) % 4 + 4) % 4;
  sbox(p, WK, 1.7, .3, 1.7, M3, 0, .15, 0, { top: M2 }); sbox(p, 'flat', 1.45, .14, 1.45, M, 0, .37, 0);
  sbox(p, WK, 1.2, 1.5, 1.2, M2, 0, 1.19, 0, { jit: .04 }); sbox(p, 'flat', 1.45, .16, 1.45, M, 0, 2.02, 0); sbox(p, 'flat', 1.3, .1, 1.3, M2, 0, 2.15, 0);
  const F = { x: 0, z: .6, nx: 0, nz: 1 }; for (let i = 0; i < 3; i++) ff(p, 'flat', F, (R() - .5) * .1, 1.55 - i * .2, .01, .8 - i * .12, .05, '#6a6050');
  ff(p, 'flat', F, 0, 1.85, .012, 1.0, .07, S.gold || '#d9a63a');
  if (WORLDLOOK.on) { // worldlook6 (Roy 19.11): a laurel wreath hung on the front with its ribbon, offerings on the step
    // (all in the prop's own baked buffers: no meshes of their own)
    const FW = { x: 0, z: .6, nx: 0, nz: 1 };
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ff(p, 'flat', FW, Math.cos(a) * .24, 1.22 + Math.sin(a) * .24, .02, .13, .11, i % 2 ? '#4f7a34' : '#6a9a44'); }
    for (const s2 of [-1, 1]) ff(p, 'flat', FW, s2 * .07, .88, .025, .07, .36, '#b8302a');
    for (const [x, c] of [[-.55, '#e8b83a'], [.5, '#d8344a']]) { sbox(p, 'flat', .16, .12, .16, c, x, .5, .72); sbox(p, 'flat', .12, .08, .12, '#4f7a34', x + .12, .48, .7); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sbox(p, 'flat', .22, .14, .22, M, sx * .56, 2.27, sz * .56);
  }
  const col = [CC.bronze, '#ece6d8', '#d9a63a', '#e2dccb'][kind], rig = makeStatue(col, kind !== 1), P = (o, x, y, z) => o.rotation.set(x, y, z);
  if (kind === 0) { P(rig.armR, -2.7, 0, -.15); P(rig.elbowR, -.3, 0, 0); P(rig.armL, -.5, 0, .35); P(rig.legL, -.3, 0, 0); P(rig.legR, .2, 0, 0); const sh = new THREE.Group(); rig.elbowL.add(sh); sh.position.set(.1, -.2, .06); cyl(sh, .32, .06, col, 0, 0, 0, 10).rotation.z = HP; rod(rig.handR, [0, -1.2, 0], [0, 1.4, 0], .03, col, 4); }
  else if (kind === 1) { P(rig.armR, -1.2, 0, -.2); P(rig.elbowR, -.6, 0, 0); P(rig.armL, -.2, 0, .15); }
  else if (kind === 2) { P(rig.armR, -2.9, 0, -.25); P(rig.armL, -.4, 0, .4); P(rig.legL, -.25, 0, 0); P(rig.legR, .15, 0, 0); }
  else { P(rig.legL, -.25, 0, 0); P(rig.legR, .1, 0, 0); }
  rig.root.position.set(0, 2.2, 0); rig.root.scale.setScalar(1.3); r.add(rig.root);
  rect(p, 0, 0, .85, .85);
  return cdone(p);
}

export const PROPS = {
  boat: makeBoat, dock: makeDock, portal: makePortal, whirlpool: makeWhirlpool, waystone: makeWaystone, chest: makeChest,
  olympusTemple: makeOlympusTemple, underworldGate: makeUnderworldGate, library: makeLibrary, labyrinthEntrance: makeLabyrinthEntrance,
  goldenTree: makeGoldenTree, omphalos: makeOmphalos,
  cycladicHouse: makeCycladicHouse, farmhouse: makeFarmhouse, hut: makeHut, windmill: makeWindmill, well: makeWell,
  marketStall: makeMarketStall, fence: makeFence, cart: makeCart, campfire: makeCampfire, tent: makeTent,
  ruinedColumns: makeRuinedColumns, brokenArch: makeBrokenArch, standingStones: makeStandingStones, watchtower: makeWatchtower,
  shrine: makeShrine, stable: makeStable, bridge: makeBridge, questBoard: makeQuestBoard, signpost: makeSignpost,
  lampPost: makeLampPost, bench: makeBench, acropolis: makeAcropolis, ruinedTemple: makeRuinedTemple, petrified: makePetrified, wreck: makeWreck,
  forge: makeForge, stele: makeStele, owlIdol: makeOwlIdol, colossus: makeColossus, titanBones: makeTitanBones, cairn: makeCairn,
  cave: makeCave, caveMarker: makeCaveMarker,
  // city kit
  cityWall: makeCityWall,
  wallTower: makeWallTower,
  cityGate: makeCityGate,
  citadel: makeCitadel,
  townhouse: makeTownhouse,
  stoneBridge: makeStoneBridge,
  quay: makeQuay,
  banner: makeBanner,
  fountain: makeFountain,
  townTemple: makeTownTemple,
  // civic buildings (stoa, theatre, propylaea, altar, statue on a pedestal)
  stoa: makeStoa, theatre: makeTheatre, propylaea: makePropylaea, altar: makeAltar, statueBase: makeStatueBase,
};
