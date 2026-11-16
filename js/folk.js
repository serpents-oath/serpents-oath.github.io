// Round 33 (CHARS, Roy: "the ordinary people walking round the towns look like a box with limbs"): the town crowd built
// from the same kit as the named townsfolk (cast.js makeVillager: faces, hair, beards, builds, ages, chitons, peploi,
// himatia, cloaks, belts, hats and veils, sandals, things carried), drawn as cheaply as the old crowd.
//
// FOLK_N looks ("prototypes"), each one full villager built from its own seed, are baked once per session, when first
// needed, into a single static mesh in the villager's resting pose: every part in one geometry, all their pixel textures
// packed into one shared atlas (so the whole crowd shares one texture and one shader). Each vertex keeps which limb it
// belongs to, and the vertex shader swings the legs (bending the knees) and the arms about their joints in a walk cycle,
// per instance (its phase, pace and whether it walks at all), so the crowd walks instead of sliding. A town draws each
// look as one instanced mesh (and its outline), so a crowd of any size costs two draw calls per look in view.
//
// Level of detail: only the folk near the camera's point of interest (a ring whose size and head count follow the
// graphics tier and its load governor) are drawn in full; further out they are the old light figures, in the same
// colours as the full figure (villagerLook), so the change at the ring reads as detail coming in, not a different person.
// Every citizen keeps one look: the look is picked from the town's id and the citizen's place in its crowd, so the same
// person walks the same street in the same clothes every time (nothing of it is saved).
//
// Round 33 (NPC, Roy's NPC addendum): each land has its own pool of looks (npcs.js REGIONS: Attica keeps the 32 above;
// the isles, Crete, the north and Laconia 24 each, from the regional kit in cast.js), each pool with its own atlas, made
// when a town of that land first fills its streets and let go when no town of it has been near for a while (two kept).
// A town deals its looks out in a shuffled order, so the first 24-32 people in a crowd never share a face. Three levels
// of detail: the nearest few in full, the next few dozen as a middle figure (the same look built with few sides, its
// tiny trims dropped: ~1/4 of the triangles, same atlas, same walk), and only the far ones as the light figures.
import * as THREE from './three.module.min.js';
import { makeVillager, villagerLook } from './cast.js';
import { animateRig, LOD } from './models.js';
import { toonRamp, pxTwin, outlineMat, GFX, OPT166, LOOK } from './render.js';

export const FOLK_N = 32; // how many different looks the crowd draws from (Attica's pool; the other lands' pools: POOL_N)
const POOL_N = { attica: 32, isles: 24, crete: 24, north: 24, sparta: 24 };
const POOL_SEED = { isles: 11, crete: 23, north: 37, sparta: 53 };
export const poolSize = (pool = 'attica') => POOL_N[pool] || FOLK_N;
export const folkSeed = (k, pool) => (!pool || pool === 'attica' ? 7001 + k * 13 : 9001 + k * 17 + POOL_SEED[pool] * 1000); // the villager seed behind look k
const regionOf = (pool) => (!pool || pool === 'attica' ? undefined : pool);
const LOOKS = {};
export const folkLook = (k, pool = 'attica') => ((LOOKS[pool] ||= [])[k] ||= villagerLook(folkSeed(k, pool), regionOf(pool)));
const hash = (s) => { let h = 2166136261; for (let j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = Math.imul(h, 16777619); } return h >>> 0; };
// look of the i-th citizen of town id: the pool dealt out in a shuffled order per town (no face twice in the first N),
// the next round of the deck in another order
const DECKS = new Map();
export function folkIndex(id, i, pool = 'attica') {
  const N = poolSize(pool), round = Math.floor(i / N), key = id + '#' + round;
  let d = DECKS.get(key);
  if (!d) { d = Array.from({ length: N }, (_, j) => j); let h = hash(key) || 1; for (let j = N - 1; j > 0; j--) { h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; const k = h % (j + 1); [d[j], d[k]] = [d[k], d[j]]; } DECKS.set(key, d); }
  return d[i % N];
}
// how near and how many are drawn in full and as middle figures, by graphics tier (scaled by the frame-time governor)
// (a full figure is ~4.6k triangles, a middle one ~1.2k, each twice that with its outline)
export function folkBudget() {
  const t = GFX.tier, L = GFX.load ?? 1, k = .75 + .25 * L;
  const [r, n, rm, nm] = t === 'low' ? [9, 3, 22, 12] : t === 'medium' ? [14, 8, 32, 26] : [20, 14, 46, 46];
  return { r: r * k, n: Math.max(2, Math.round(n * L)), rm: rm * k, nm: Math.max(6, Math.round(nm * L)), hull: t === 'high', shadow: t === 'high' };
}

// ---------------------------------------------------------------- the atlas: every look's textures on one canvas (one per pool)
const AW = 2048, AH = 2048; // (32 looks fill about two thirds of it)
const ATS = {};
let AT = null; // the pool being baked
function atlas(pool = AT?.pool || 'attica') {
  const A = ATS[pool] ||= { pool, canvas: null, ctx: null, tex: null, rects: new Map(), x: 0, y: 0, row: 0, full: false, users: 0, used: 0 };
  if (A.tex) return A;
  A.canvas = document.createElement('canvas'); A.canvas.width = AW; A.canvas.height = AH;
  A.ctx = A.canvas.getContext('2d', { willReadFrequently: false }); A.ctx.imageSmoothingEnabled = false;
  A.tex = new THREE.CanvasTexture(A.canvas); A.tex.magFilter = A.tex.minFilter = THREE.NearestFilter; A.tex.generateMipmaps = false;
  return A;
}
// a material's place in the atlas: its texture (or a swatch of its colour) times its colour, with a margin of wrapped
// copies all round so the few uvs just past an edge (a sphere's seam) still read their own texture
const DATA_IMG = new WeakMap(); // a DataTexture's pixels as a canvas (weapons.js paints its blades so): rows flipped, as a canvas texture reads
function drawable(t) {
  const im = t?.image; if (!im || !im.data || typeof im.width !== 'number') return im;
  let c = DATA_IMG.get(t); if (c) return c;
  c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'), d = x.createImageData(im.width, im.height), row = im.width * 4;
  const src = im.data instanceof Uint8Array || im.data instanceof Uint8ClampedArray ? im.data : null;
  if (src) for (let y = 0; y < im.height; y++) d.data.set(src.subarray((t.flipY ? y : im.height - 1 - y) * row, (t.flipY ? y : im.height - 1 - y) * row + row), y * row);
  x.putImageData(d, 0, 0); DATA_IMG.set(t, c); return c;
}
function atlasRect(m) {
  const A = AT, img = drawable(m.map), col = m.color ? '#' + m.color.getHexString() : '#ffffff';
  const key = (img ? m.map.uuid : 'c') + col;
  let r = A.rects.get(key); if (r) return r;
  if (img && !A.cs) { A.cs = true; A.tex.colorSpace = m.map.colorSpace; }
  const w = img ? img.width : 4, h = img ? img.height : 4, gx = Math.ceil(w * .12) + 1, gy = Math.ceil(h * .12) + 1, W = w + 2 * gx, H = h + 2 * gy;
  if (A.x + W > AW) { A.x = 0; A.y += A.row; A.row = 0; }
  if (A.y + H > AH) { A.full = true; return m.map && key !== 'c' + col ? atlasRect({ color: m.color }) : { x: 0, y: 0, w: 1, h: 1, solid: true }; }
  const X = A.x, Y = A.y; A.x += W; A.row = Math.max(A.row, H);
  const c = A.ctx;
  if (img) { // tiled into a scratch canvas, tinted there (multiply, then its own alpha back), then copied in
    const t1 = tmp(0, W, H), t2 = tmp(1, W, H);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) t1.drawImage(img, gx + dx * w, gy + dy * h);
    t2.drawImage(t1.canvas, 0, 0);
    if (col !== '#ffffff') { t2.globalCompositeOperation = 'multiply'; t2.fillStyle = col; t2.fillRect(0, 0, W, H); t2.globalCompositeOperation = 'destination-in'; t2.drawImage(t1.canvas, 0, 0); t2.globalCompositeOperation = 'source-over'; }
    c.drawImage(t2.canvas, 0, 0, W, H, X, Y, W, H);
  } else { c.fillStyle = col; c.fillRect(X, Y, W, H); }
  A.dirty = true; const d = A.dr ||= { x0: X, y0: Y, x1: X + W, y1: Y + H }; // (the part of the canvas changed since the last upload)
  d.x0 = Math.min(d.x0, X); d.y0 = Math.min(d.y0, Y); d.x1 = Math.max(d.x1, X + W); d.y1 = Math.max(d.y1, Y + H);
  r = { x: X + gx, y: Y + gy, w, h }; A.rects.set(key, r);
  return r;
}

const TMP = [];
function tmp(i, W, H) { const t = TMP[i] ||= document.createElement('canvas').getContext('2d'); t.canvas.width = W; t.canvas.height = H; t.imageSmoothingEnabled = false; t.globalCompositeOperation = 'source-over'; return t; }

// ---------------------------------------------------------------- baking one look
const LIMB = { body: 0, thighL: 1, thighR: 2, shinL: 3, shinR: 4, armL: 5, armR: 6 };
function limbOf(o, r) {
  for (let p = o; p && p !== r.root; p = p.parent) {
    if (p === r.kneeL) return LIMB.shinL; if (p === r.kneeR) return LIMB.shinR;
    if (p === r.legL) return LIMB.thighL; if (p === r.legR) return LIMB.thighR;
    if (p === r.armL) return LIMB.armL; if (p === r.armR) return LIMB.armR;
  }
  return LIMB.body;
}
const visibleTo = (o, top) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === top) return true; } return true; };
const _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
function bakeLook(k, pool, lvl) {
  let r;
  LOD.cap = lvl === 1 ? 6 : 0; // the middle figure: few sides (models.js LOD)
  try { r = makeVillager(folkSeed(k, pool), regionOf(pool)); } finally { LOD.cap = 0; }
  const B = bakeRig(r, lvl);
  // dispose of the source figure's own geometry (its materials and textures are the kit's, shared, and stay)
  r.root.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.hd && o.geometry && !o.geometry.parameters) o.geometry.dispose(); }); // (the face's patches are shared)
  return { k, pool, look: folkLook(k, pool), ...B };
}
// any built character rig r (models.js humanoid) baked into one static mesh on the atlas of the pool being baked (AT),
// in its standing pose; r is left as it is otherwise (tests and js/online/avlod.js: the other players further off)
function bakeRig(r, lvl, settle = true) {
  if (settle) for (let i = 0; i < 24; i++) animateRig(r, 1 / 60, {}); // settled into its standing pose (hair and cloth hung)
  for (const E of [r.elbowL, r.elbowR]) if (Math.abs(E.rotation.x) < .1) E.rotation.x = -.16; // round 33 (NPC): a free arm hangs with the elbow eased, not locked straight
  r.root.position.set(0, 0, 0); r.root.rotation.set(0, 0, 0); r.root.updateMatrixWorld(true);
  const P = [], N = [], U = [], Lb = [], I = [];
  let nv = 0;
  r.root.traverse((o) => {
    const dec = !!o.userData.hd; // the face's decals (eyes, brows, mouth): kept, as cut-outs a hair further off the skin
    if (!o.isMesh || (o.userData.outline || o.userData.fx) && !dec || !visibleTo(o, r.root)) return;
    if (lvl === 1 && !dec) { const g0 = o.geometry; g0.boundingSphere || g0.computeBoundingSphere(); if (g0.boundingSphere.radius * Math.abs(o.getWorldScale(_w).x) < .022) return; } // the middle figure: no studs, beads or rivets
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => !m || !dec && (m.transparent || m.opacity < 1) || m.blending !== THREE.NormalBlending && !dec)) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv; if (!pos || !uv) return;
    const M = o.matrixWorld, flip = M.determinant() < 0; _n3.getNormalMatrix(M);
    const limb = limbOf(o, r), idx = g.index ? g.index.array : null, cnt = idx ? idx.length : pos.count;
    const vm = new Int16Array(pos.count).fill(-1); // each vertex's material (from the group that draws it)
    const groups = g.groups.length ? g.groups : [{ start: 0, count: cnt, materialIndex: 0 }];
    for (const gr of groups) for (let t = gr.start; t < Math.min(cnt, gr.start + gr.count); t++) { const v = idx ? idx[t] : t; if (vm[v] < 0) vm[v] = gr.materialIndex || 0; }
    const rects = mats.map(atlasRect), two = mats.some((m) => m.side === THREE.DoubleSide);
    for (let v = 0; v < pos.count; v++) {
      _v.fromBufferAttribute(pos, v).applyMatrix4(M);
      if (nor) _w.fromBufferAttribute(nor, v).applyMatrix3(_n3).normalize(); else _w.set(0, 1, 0); N.push(_w.x, _w.y, _w.z);
      if (dec) _v.addScaledVector(_w, .003); P.push(_v.x, _v.y, _v.z);
      const rc = rects[Math.max(0, vm[v])] || rects[0];
      if (rc.solid) U.push(.5 / AW, 1 - .5 / AH); else U.push((rc.x + uv.getX(v) * rc.w) / AW, 1 - (rc.y + (1 - uv.getY(v)) * rc.h) / AH);
      Lb.push(limb);
    }
    for (const gr of groups) for (let t = gr.start; t + 2 < Math.min(cnt, gr.start + gr.count); t += 3) {
      const a = (idx ? idx[t] : t) + nv, b = (idx ? idx[t + 1] : t + 1) + nv, c = (idx ? idx[t + 2] : t + 2) + nv;
      if (flip) I.push(a, c, b); else I.push(a, b, c);
      if (two) { if (flip) I.push(a, b, c); else I.push(a, c, b); }
    }
    nv += pos.count;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('aLimb', new THREE.Float32BufferAttribute(Lb, 1));
  geo.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  geo.computeBoundingSphere();
  // the joints the limbs swing about (in the figure's own space), and whether an arm is free to swing (not holding)
  const jp = (o) => o.getWorldPosition(new THREE.Vector3());
  const piv = [jp(r.legL), jp(r.legR), jp(r.kneeL), jp(r.kneeR), jp(r.armL), jp(r.armR)];
  const free = (a) => (Math.abs(a.rotation.x) + Math.abs(a.rotation.z) < .35 ? 1 : .15);
  const arm = new THREE.Vector2(free(r.armL), free(r.armR));
  return { lvl, geo, piv, arm, tris: I.length / 3 };
}
// Perf (Roy 31.10, "with more people the game will just crash"): another player's figure baked the way a town's folk
// are, for js/online/avlod.js: rig r (built for this) on pool `pool`'s own atlas, with the walking material and its
// hull. Returns { geo, mat, hull, piv, arm, tris, full } (full: the atlas had no room left, so some parts are flat colour)
export function bakeFigure(r, pool, lvl = 2) {
  const prev = AT; AT = atlas(pool); const A = AT;
  try {
    const B = bakeRig(r, lvl, false); B.pool = pool; B.mat = lookMat(B); B.hull = lookHull(B); B.full = A.full;
    if (A.dirty) atlasUpload(A);
    return B;
  } finally { AT = prev; }
}
// a pool's atlas let go and started again (js/online/avlod.js, when it fills up and none of its looks is drawn)
export function resetPool(pool) { const A = ATS[pool]; if (!A?.tex) return; A.tex.dispose(); A.canvas.width = A.canvas.height = 1; delete ATS[pool]; }
export const poolFull = (pool) => !!ATS[pool]?.full;
export const setFolkRenderer = (r) => { REND = r || REND; };

// ---------------------------------------------------------------- the walking shader
const U_TIME = { value: 0 };
export const folkClock = U_TIME; // (the walk's clock, js/online/avlod.js)
const SWING = `
attribute float aLimb; attribute vec3 iWalk; uniform float uTime; uniform vec3 uPiv[6]; uniform vec2 uArm;
vec3 fkRx(vec3 p, vec3 c, float a){ p -= c; float s = sin(a), k = cos(a); return c + vec3(p.x, k * p.y - s * p.z, s * p.y + k * p.z); }
vec3 fkNx(vec3 n, float a){ float s = sin(a), k = cos(a); return vec3(n.x, k * n.y - s * n.z, s * n.y + k * n.z); }
void fkSwing(inout vec3 p, inout vec3 n){
  int L = int(aLimb + .5); if (L == 0 || iWalk.z < .001) return;
  float ph = uTime * iWalk.y + iWalk.x, A = iWalk.z, sw = sin(ph) * .42 * A;
  if (L <= 4) {
    bool left = L == 1 || L == 3; float hip = left ? -sw : sw;
    if (L >= 3) { float kb = max(0., left ? cos(ph) : -cos(ph)) * .75 * A; vec3 kc = left ? uPiv[2] : uPiv[3]; p = fkRx(p, kc, kb); n = fkNx(n, kb); }
    vec3 hc = left ? uPiv[0] : uPiv[1]; p = fkRx(p, hc, hip); n = fkNx(n, hip);
  } else {
    bool left = L == 5; float a = (left ? sw : -sw) * .85 * (left ? uArm.x : uArm.y); vec3 sc = left ? uPiv[4] : uPiv[5]; p = fkRx(p, sc, a); n = fkNx(n, a);
  }
}`;
function lookMat(B) {
  const m = new THREE.MeshToonMaterial({ map: atlas(B.pool).tex, gradientMap: toonRamp(), alphaTest: .5 });
  const piv = { value: B.piv }, arm = { value: B.arm };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U_TIME; sh.uniforms.uPiv = piv; sh.uniforms.uArm = arm;
    sh.vertexShader = SWING + '\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec3 fkP = vec3(position); fkSwing(fkP, objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = fkP;');
  };
  m.customProgramCacheKey = () => 'folkWalk1';
  return pxTwin(m);
}
// perfmd166 increment 5 (Athens' steady state, coordinator 16.11: the city under 100 draws): FOLKBATCH. A town's crowd
// drew each look as an instanced mesh of its own and its outline another (Athens: ~13 looks in view, full and middle
// figures, ~35-45 draws with the shadow pass). Now each level of a town's crowd is one BatchedMesh (WebGL multi-draw: one
// call for all its figures, whatever their look) and its outline one more (the same buffers, see hullOf); each figure's
// walk numbers and its look's joints and arms are read from a small float texture by the figure's id (8 texels a figure)
// instead of from instanced attributes and per-look uniforms. The same triangles, atlas, shader maths and matrices (the
// figure's matrix fetched from three's batching texture where the instance matrix was read): the same picture.
// Only with WEBGL_multi_draw and the pixel shading (the see-through and camera rules then treat them as before);
// otherwise as before. ?folkbatch=0 (or ?opt166=0).
export const FOLKBATCH = { on: OPT166.on && !/[?&]folkbatch=0\b/.test(location.search) };
const FK_W = 8; // texels a figure: walk (phase, pace, amplitude), the six joints, the arms
const SWINGB = SWING.replace('attribute vec3 iWalk; uniform float uTime; uniform vec3 uPiv[6]; uniform vec2 uArm;', 'uniform float uTime; uniform highp sampler2D fkData;')
  .replace('void fkSwing(inout vec3 p, inout vec3 n){', 'void fkSwing(inout vec3 p, inout vec3 n){\n  int fkI = int(getIndirectIndex(gl_DrawID)); vec3 iWalk = texelFetch(fkData, ivec2(0, fkI), 0).xyz;')
  .replace('if (L == 0 || iWalk.z < .001) return;', 'if (L == 0 || iWalk.z < .001) return;\n  vec2 uArm = texelFetch(fkData, ivec2(7, fkI), 0).xy; vec3 uPiv[6]; for (int q = 0; q < 6; q++) uPiv[q] = texelFetch(fkData, ivec2(1 + q, fkI), 0).xyz;');
const SWINGB_OK = SWINGB.includes('fkData') && SWINGB.includes('fkI), 0).xyz;') && SWINGB.includes('vec2 uArm =') && !SWINGB.includes('attribute vec3 iWalk');
function batchMat(pool, data) {
  const m = new THREE.MeshToonMaterial({ map: atlas(pool).tex, gradientMap: toonRamp(), alphaTest: .5 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U_TIME; sh.uniforms.fkData = { value: data };
    sh.vertexShader = sh.vertexShader
      .replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>\n' + SWINGB)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec3 fkP = vec3(position); fkSwing(fkP, objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = fkP;');
  };
  m.customProgramCacheKey = () => 'folkWalkB1';
  return pxTwin(m);
}
function batchHull(data) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { ...outlineMat.uniforms, uTime: U_TIME, fkData: { value: data } },
    vertexShader: `uniform float px;
#include <batching_pars_vertex>
${SWINGB}
      void main(){ vec3 p = position, n = normal; fkSwing(p, n); mat4 fkM = getBatchingMatrix(getIndirectIndex(gl_DrawID)); vec4 mv = modelViewMatrix * fkM * vec4(p, 1.);
        vec3 nn = normalize(normalMatrix * mat3(fkM) * n); mv.xyz += nn * px * -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: outlineMat.fragmentShader,
  });
}
// the outline: drawn from the batch's own buffers, figure list and matrices (three draws an object flagged as batched
// from these fields), so the figures are not held twice
function hullOf(bm, mat) {
  const h = new THREE.Mesh(bm.geometry, mat), get = (k) => ({ get: () => bm[k], set() {} });
  Object.defineProperties(h, { geometry: get('geometry'), isBatchedMesh: { value: true }, _multiDrawStarts: get('_multiDrawStarts'), _multiDrawCounts: get('_multiDrawCounts'),
    _multiDrawCount: get('_multiDrawCount'), _multiDrawInstances: get('_multiDrawInstances'), _matricesTexture: get('_matricesTexture'), _indirectTexture: get('_indirectTexture'),
    _colorsTexture: { value: null }, colorTexture: { value: null } });
  h.onBeforeRender = (r, s, c, g, m) => bm.onBeforeRender(r, s, c, bm.geometry, m); // (the figure list, if the batch has not made it yet this frame)
  h.raycast = () => {};
  return h;
}
function lookHull(B) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { ...outlineMat.uniforms, uTime: U_TIME, uPiv: { value: B.piv }, uArm: { value: B.arm } },
    vertexShader: `uniform float px;
${SWING}
      void main(){ vec3 p = position, n = normal; fkSwing(p, n); vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.);
        vec3 nn = normalize(normalMatrix * mat3(instanceMatrix) * n); mv.xyz += nn * px * -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: outlineMat.fragmentShader,
  });
}

// ---------------------------------------------------------------- the looks, baked on demand, one at a time
const BAKED = new Map(), QUEUE = new Set(); // key pool:lvl:k
const bkey = (pool, lvl, k) => pool + ':' + lvl + ':' + k;
let lastBake = -1e9, bakeGap = 200;
export function folkReady(k, pool = 'attica', lvl = 2) { const key = bkey(pool, lvl, k), B = BAKED.get(key); if (B) return B; if (B === undefined) QUEUE.add(key); return null; }
// call once a frame: bakes at most one waiting look, never two within a fifth of a second (a tenth after a cheap middle one: no run of hitches)
export function folkTick(now = performance.now()) {
  if (!QUEUE.size || now - lastBake < bakeGap) return;
  // the near figures first: a full look is only asked for by someone within a few steps of V (a middle one stands in
  // for it meanwhile when it is baked); the cheap middle looks after, a little faster
  let key = null; for (const q of QUEUE) if (q.split(':')[1] === '2') { key = q; break; }
  key ||= QUEUE.values().next().value; QUEUE.delete(key); if (BAKED.get(key)) return;
  const [pool, lv, ks] = key.split(':'), k = +ks, lvl = +lv;
  if (!ATS[pool]?.users) return; // (asked for by a town since gone)
  lastBake = now; bakeGap = lvl === 1 ? 110 : 200; AT = atlas(pool);
  try { const B = bakeLook(k, pool, lvl); B.mat = lookMat(B); B.hull = lookHull(B); BAKED.set(key, B); } catch (e) { console.error('folk look', key, e); BAKED.set(key, null); }
  if (AT.dirty) atlasUpload(AT);
}
export function folkStats() { const all = [...BAKED.values()].filter(Boolean); return { baked: all.length, pools: Object.keys(ATS).filter((p) => ATS[p].tex), atlasFull: Object.values(ATS).some((A) => A.full), tris: all.map((B) => B.tris), mid: all.filter((B) => B.lvl === 1).map((B) => B.tris) }; }
// a pool's atlas and looks, let go: only when no town of it is near, and only beyond the two most recently used
function trimPools() {
  const live = Object.values(ATS).filter((A) => A.tex).sort((a, b) => b.used - a.used);
  for (const A of live.slice(2)) {
    if (A.users > 0) continue;
    for (const [key, B] of BAKED) if (key.startsWith(A.pool + ':')) { if (B) { B.geo.dispose(); B.mat.dispose(); B.hull.dispose(); } BAKED.delete(key); }
    for (const q of [...QUEUE]) if (q.startsWith(A.pool + ':')) QUEUE.delete(q);
    A.tex.dispose(); A.canvas.width = A.canvas.height = 1; A.tex = A.canvas = A.ctx = null; A.rects.clear(); A.x = A.y = A.row = 0; A.full = false; A.dirty = false; A.dr = null;
  }
}

// Roy 26.10 (town stutter): a new look's textures go up to the GPU alone, not the whole 2048x2048 atlas again (16 MB a
// look, 30-odd looks a pool: a hitch each time someone new came near). The changed band of the canvas is copied into a
// scratch canvas and written into the atlas texture where it sits (the texture is flipped: canvas row y is texture row
// AH - y). Straight GL, through three's texture state: three's copyTextureToTexture reads the pixel-store state back
// with getParameter, which waits for the GPU each time. Before the atlas has first been uploaded, or with no renderer,
// the whole canvas goes up as before.
let REND = null;
function atlasUpload(A) {
  const d = A.dr, P = REND?.properties.get(A.tex);
  A.dirty = false; A.dr = null;
  if (!d || !P?.__webglTexture || P.__version !== A.tex.version || A.tex.version === 0) { A.tex.needsUpdate = true; return; }
  const w = d.x1 - d.x0, h = d.y1 - d.y0, c = tmp(2, w, h), gl = REND.getContext();
  c.drawImage(A.canvas, d.x0, d.y0, w, h, 0, 0, w, h);
  try {
    REND.state.bindTexture(gl.TEXTURE_2D, P.__webglTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, d.x0, AH - d.y1, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas);
  } catch (e) { A.tex.needsUpdate = true; } finally { REND.state.unbindTexture(); }
}

// ---------------------------------------------------------------- one town's crowd, in full or as middle figures where near
// FolkSet(g, folk, centre, r, pool): folk are the crowd's citizens (each with .look, its look index in the pool); per frame:
// begin(), then near(f, d) -> 2 (full), 1 (middle) or 0 (light figure), put(f, matrix, walking, pace, level) for each one
// drawn as a figure, end(time, visible)
export class FolkSet {
  constructor(g, folk, cx, cy, cz, rad, pool = 'attica') {
    this.g = g; this.pool = pool; this.N = poolSize(pool);
    this.cap = new Array(this.N).fill(0); for (const f of folk) this.cap[f.look]++;
    this.meshes = new Map(); this.n = new Map(); this.sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad + 30);
    this.used = 0; this.usedM = 0; this.budget = folkBudget(); this.all = [];
    const A = atlas(pool); A.users++; A.used = performance.now(); trimPools(); REND = g.R?.renderer || REND;
    this.nf = folk.length; this.fb = null; // (FOLKBATCH: a batch a level, see begin)
  }
  // FOLKBATCH as it now stands (the switch is read every frame: tests turn it at a held moment)
  batchSwitch() {
    const want = FOLKBATCH.on && SWINGB_OK && !!LOOK.pixelShade && !!REND?.extensions?.has('WEBGL_multi_draw');
    if (want === !!this.fb) return;
    if (this.fb) this.dropBatches();
    this.fb = want ? [null, null, null] : null;
  }
  dropBatches() { for (const e of this.fb) if (e) { e.bm.removeFromParent(); e.hull?.removeFromParent(); e.bm.dispose(); e.data.dispose(); e.mat.dispose(); e.hull?.material.dispose(); } this.fb = null; }
  // FOLKBATCH: a level's batch, made when first needed: room for every citizen; its buffers grow with the looks put in it
  batch(lvl) {
    let e = this.fb[lvl]; if (e) return e;
    const n = Math.max(1, this.nf), data = new THREE.DataTexture(new Float32Array(FK_W * n * 4), FK_W, n, THREE.RGBAFormat, THREE.FloatType); data.needsUpdate = true;
    const mat = batchMat(this.pool, data), bm = new THREE.BatchedMesh(n, 1 << 14, 1 << 15, mat), sphere = this.sphere;
    bm.perObjectFrustumCulled = false; bm.sortObjects = false; bm.colorTexture = null; // (colorTexture: three asks for it, a batch has none: else its program is looked up again every frame)
    Object.defineProperty(bm, 'boundingSphere', { get: () => sphere, set() {} });
    bm.name = (lvl === 1 ? 'folkm_' : 'folk_') + 'b'; bm.castShadow = this.budget.shadow && lvl === 2; bm.receiveShadow = true; bm.visible = false;
    let hull = null;
    if (this.budget.hull && lvl === 2) { hull = hullOf(bm, batchHull(data)); hull.name = 'folk_hull_b'; hull.boundingSphere = sphere; hull.visible = false; this.g.scene.add(hull); }
    this.g.scene.add(bm);
    e = { bm, hull, data, mat, lvl, n: 0, cnt: 0, inst: [], gid: new Map(), lk: new Map(), vMax: 1 << 14, iMax: 1 << 15, vUse: 0, iUse: 0 };
    this.fb[lvl] = e; return e;
  }
  look(e, k) { // a look's geometry put in the batch (-1: not baked yet)
    let id = e.gid.get(k); if (id !== undefined) return id;
    const B = BAKED.get(bkey(this.pool, e.lvl, k)); if (!B) return -1;
    const nv = B.geo.attributes.position.count, ni = B.geo.index.count;
    if (e.vUse + nv > e.vMax || e.iUse + ni > e.iMax) { while (e.vUse + nv > e.vMax) e.vMax *= 2; while (e.iUse + ni > e.iMax) e.iMax *= 2; e.bm.setGeometrySize(e.vMax, e.iMax); }
    id = e.bm.addGeometry(B.geo); e.vUse += nv; e.iUse += ni;
    e.bm.geometry.boundingSphere = this.sphere; // (as the looks' own meshes had: main.js's camera rules read it)
    e.gid.set(k, id); e.lk.set(k, B); return id;
  }
  mesh(k, lvl) {
    const key = lvl * 1000 + k; let e = this.meshes.get(key); if (e) return e;
    const B = BAKED.get(bkey(this.pool, lvl, k)); if (!B) return null;
    const cap = this.cap[k], geo = new THREE.BufferGeometry();
    for (const a in B.geo.attributes) geo.setAttribute(a, B.geo.attributes[a]);
    geo.setIndex(B.geo.index); geo.boundingSphere = this.sphere;
    const walk = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); walk.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWalk', walk);
    const im = new THREE.InstancedMesh(geo, B.mat, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.name = (lvl === 1 ? 'folkm_' : 'folk_') + k;
    im.castShadow = this.budget.shadow && lvl === 2; im.receiveShadow = true; im.boundingSphere = this.sphere; im.count = 0;
    let hull = null;
    if (this.budget.hull && lvl === 2) { // round 33 (NPC): the middle figure goes without the outline hull (a pixel at that range; halves its cost)
      hull = new THREE.InstancedMesh(geo, B.hull, cap); hull.instanceMatrix = im.instanceMatrix; hull.boundingSphere = this.sphere; hull.name = (lvl === 1 ? 'folkm_hull_' : 'folk_hull_') + k; hull.count = 0; hull.raycast = () => {}; this.g.scene.add(hull); }
    this.g.scene.add(im);
    e = { im, hull, geo, walk, lvl, k }; this.meshes.set(key, e); this.all.push(e);
    return e;
  }
  begin() { this.batchSwitch(); this.used = this.usedM = 0; this.n.clear(); if (this.fb) for (const e of this.fb) if (e) e.n = 0; this.budget = folkBudget(); this.ds = (this.ds || []); this.ds.length = 0; ATS[this.pool].used = performance.now(); }
  // how f (at distance d from the point of interest) is drawn this frame: the nearest ones in full, the next as middle
  // figures; the cut-offs are last frame's distances of the budgets' last heads, within the rings (with a little give at
  // the edge, so nobody flickers between levels)
  near(f, d) {
    const B = this.budget, cut = Math.min(B.r, this.cut ?? B.r), cutM = Math.min(B.rm, this.cutM ?? B.rm);
    this.ds.push(d);
    const was = f.lvl || 0;
    if (d <= (was === 2 ? cut + 1.5 : cut) && this.used < B.n && folkReady(f.look, this.pool, 2)) { this.used++; f.full = true; return (f.lvl = 2); }
    if (d <= (was >= 1 ? cutM + 2 : cutM) && this.usedM < B.nm && folkReady(f.look, this.pool, 1)) { this.usedM++; f.full = true; return (f.lvl = 1); }
    f.full = false; return (f.lvl = 0);
  }
  put(f, M, walk, sp, lvl = 2) {
    if (this.fb) {
      const e = this.batch(lvl), gid = this.look(e, f.look); if (gid < 0) return;
      const j = e.n++; let id = e.inst[j];
      if (id === undefined) { id = e.bm.addInstance(gid); e.inst.push(id); } else { e.bm.setGeometryIdAt(id, gid); e.bm.setVisibleAt(id, true); }
      e.bm.setMatrixAt(id, M);
      const B = e.lk.get(f.look), D = e.data.image.data, o = id * FK_W * 4;
      D[o] = f.ph; D[o + 1] = 6.5 * sp; D[o + 2] = walk ? 1 : 0;
      for (let q = 0; q < 6; q++) { const P = B.piv[q], b = o + 4 + q * 4; D[b] = P.x; D[b + 1] = P.y; D[b + 2] = P.z; }
      D[o + 28] = B.arm.x; D[o + 29] = B.arm.y;
      return;
    }
    const e = this.mesh(f.look, lvl); if (!e) return;
    const key = lvl * 1000 + f.look, j = this.n.get(key) || 0; this.n.set(key, j + 1);
    e.im.setMatrixAt(j, M); e.walk.setXYZ(j, f.ph, 6.5 * sp, walk ? 1 : 0);
  }
  end(t, vis = true) {
    U_TIME.value = t;
    const ds = this.ds, B = this.budget; // the next frame's cut-offs: the n-th and (n + nm)-th nearest
    if (ds.length > B.n || ds.length > B.n + B.nm) ds.sort((a, b) => a - b);
    this.cut = ds.length > B.n ? ds[B.n - 1] + .01 : B.r;
    this.cutM = ds.length > B.n + B.nm ? ds[B.n + B.nm - 1] + .01 : B.rm;
    if (this.fb) for (const e of this.fb) if (e) {
      for (let j = e.n; j < e.inst.length; j++) e.bm.setVisibleAt(e.inst[j], false);
      e.bm._visibilityChanged = true; // (a figure's look changed in place: three's figure list made again; a few dozen entries)
      e.cnt = e.n; e.bm.visible = vis && e.n > 0; if (e.hull) e.hull.visible = e.bm.visible; e.data.needsUpdate = true;
    }
    for (const e of this.all) {
      const n = this.n.get(e.lvl * 1000 + e.k) || 0; e.im.count = n; e.im.visible = vis && n > 0; e.im.instanceMatrix.needsUpdate = true; e.walk.needsUpdate = true;
      if (e.hull) { e.hull.count = n; e.hull.visible = vis && n > 0; }
    }
  }
  visible(v) { if (this.fb) for (const e of this.fb) if (e) { e.bm.visible = v && e.cnt > 0; if (e.hull) e.hull.visible = e.bm.visible; } for (const e of this.all) { e.im.visible = v && e.im.count > 0; if (e.hull) e.hull.visible = v && e.hull.count > 0; } }
  // (the per-town geometry shares the look's buffers with every other town: only the instances are let go)
  // perf158: each figure mesh's own geometry (the baked figure's buffers, shared, and its own walk buffer) is let go too: the
  // shared buffers taken off it first, so only what is its own (the walk buffer, three's binding of it) is freed
  dispose() { if (this.fb) this.dropBatches(); for (const e of this.all) { e.im.removeFromParent(); e.hull?.removeFromParent(); e.im.dispose(); const geo = e.im.geometry; for (const a of Object.keys(geo.attributes)) if (a !== 'iWalk') geo.deleteAttribute(a); geo.setIndex(null); geo.dispose(); } this.all = []; this.meshes.clear(); const A = ATS[this.pool]; if (A) A.users = Math.max(0, A.users - 1); }
}
