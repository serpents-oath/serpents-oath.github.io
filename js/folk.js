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
import * as THREE from './three.module.min.js';
import { makeVillager, villagerLook } from './cast.js';
import { animateRig } from './models.js';
import { toonRamp, pxTwin, outlineMat, GFX } from './render.js';

export const FOLK_N = 32; // how many different looks the crowd draws from
export const folkSeed = (k) => 7001 + k * 13; // the villager seed behind look k
export const folkLook = (k) => (LOOKS[k] ||= villagerLook(folkSeed(k)));
const LOOKS = [];
export function folkIndex(id, i) { let h = 2166136261; const s = id + ':' + i; for (let j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = Math.imul(h, 16777619); } return (h >>> 0) % FOLK_N; }
// how near and how many are drawn in full, by graphics tier (scaled by the frame-time governor)
export function folkBudget() {
  const t = GFX.tier, L = GFX.load ?? 1;
  const [r, n] = t === 'low' ? [12, 8] : t === 'medium' ? [17, 14] : [26, 40]; // (a full figure is ~4-5k triangles, twice that with its outline)
  return { r: r * (.75 + .25 * L), n: Math.max(4, Math.round(n * L)), hull: t === 'high', shadow: t === 'high' };
}

// ---------------------------------------------------------------- the atlas: every look's textures on one canvas
const AW = 2048, AH = 2048; // (32 looks fill about two thirds of it)
const AT = { canvas: null, ctx: null, tex: null, rects: new Map(), x: 0, y: 0, row: 0, full: false };
function atlas() {
  if (AT.tex) return AT;
  AT.canvas = document.createElement('canvas'); AT.canvas.width = AW; AT.canvas.height = AH;
  AT.ctx = AT.canvas.getContext('2d', { willReadFrequently: false }); AT.ctx.imageSmoothingEnabled = false;
  AT.tex = new THREE.CanvasTexture(AT.canvas); AT.tex.magFilter = AT.tex.minFilter = THREE.NearestFilter; AT.tex.generateMipmaps = false;
  return AT;
}
// a material's place in the atlas: its texture (or a swatch of its colour) times its colour, with a margin of wrapped
// copies all round so the few uvs just past an edge (a sphere's seam) still read their own texture
function atlasRect(m) {
  const A = atlas(), img = m.map?.image, col = m.color ? '#' + m.color.getHexString() : '#ffffff';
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
  A.dirty = true;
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
function bakeLook(k) {
  const r = makeVillager(folkSeed(k));
  for (let i = 0; i < 24; i++) animateRig(r, 1 / 60, {}); // settled into its standing pose (hair and cloth hung)
  r.root.position.set(0, 0, 0); r.root.rotation.set(0, 0, 0); r.root.updateMatrixWorld(true);
  const P = [], N = [], U = [], Lb = [], I = [];
  let nv = 0;
  r.root.traverse((o) => {
    const dec = !!o.userData.hd; // the face's decals (eyes, brows, mouth): kept, as cut-outs a hair further off the skin
    if (!o.isMesh || (o.userData.outline || o.userData.fx) && !dec || !visibleTo(o, r.root)) return;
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
  // its colours for the light figures further out (old crowd geometry: cloth tinted, skin tinted)
  const look = folkLook(k);
  // dispose of the source figure's own geometry (its materials and textures are the kit's, shared, and stay)
  r.root.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.hd && o.geometry && !o.geometry.parameters) o.geometry.dispose(); }); // (the face's patches are shared)
  return { k, geo, piv, arm, look, tris: I.length / 3 };
}

// ---------------------------------------------------------------- the walking shader
const U_TIME = { value: 0 };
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
  const m = new THREE.MeshToonMaterial({ map: atlas().tex, gradientMap: toonRamp(), alphaTest: .5 });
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
const BAKED = [], QUEUE = new Set();
let lastBake = -1e9;
export function folkReady(k) { return BAKED[k] || (QUEUE.add(k), null); }
// call once a frame: bakes at most one waiting look, never two within a quarter second (no run of hitches)
export function folkTick(now = performance.now()) {
  if (!QUEUE.size || now - lastBake < 250) return;
  const k = QUEUE.values().next().value; QUEUE.delete(k); if (BAKED[k]) return;
  lastBake = now;
  try { const B = bakeLook(k); B.mat = lookMat(B); B.hull = lookHull(B); BAKED[k] = B; } catch (e) { console.error('folk look', k, e); BAKED[k] = null; }
  if (AT.dirty) { AT.tex.needsUpdate = true; AT.dirty = false; }
}
export function folkStats() { return { baked: BAKED.filter(Boolean).length, atlasFull: AT.full, atlasY: AT.y + AT.row, tris: BAKED.filter(Boolean).map((B) => B.tris) }; }

// ---------------------------------------------------------------- one town's crowd, in full where near
// FolkSet(g, folk, centre, r): folk are the crowd's citizens (each with .look, its look index); per frame: begin(), then
// near(f) -> true while there is room, put(f, matrix, walking) for each one drawn in full, end(time, visible)
export class FolkSet {
  constructor(g, folk, cx, cy, cz, rad) {
    this.g = g; this.cap = new Array(FOLK_N).fill(0); for (const f of folk) this.cap[f.look]++;
    this.meshes = new Array(FOLK_N).fill(null); this.n = new Array(FOLK_N).fill(0); this.sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad + 30);
    this.used = 0; this.budget = folkBudget(); this.all = [];
  }
  mesh(k) {
    let e = this.meshes[k]; if (e) return e;
    const B = BAKED[k]; if (!B) return null;
    const cap = this.cap[k], geo = new THREE.BufferGeometry();
    for (const a in B.geo.attributes) geo.setAttribute(a, B.geo.attributes[a]);
    geo.setIndex(B.geo.index); geo.boundingSphere = this.sphere;
    const walk = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); walk.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iWalk', walk);
    const im = new THREE.InstancedMesh(geo, B.mat, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.name = 'folk_' + k;
    im.castShadow = this.budget.shadow; im.receiveShadow = true; im.boundingSphere = this.sphere; im.count = 0;
    let hull = null;
    if (this.budget.hull) { hull = new THREE.InstancedMesh(geo, B.hull, cap); hull.instanceMatrix = im.instanceMatrix; hull.boundingSphere = this.sphere; hull.name = 'folk_hull_' + k; hull.count = 0; hull.raycast = () => {}; this.g.scene.add(hull); }
    this.g.scene.add(im);
    e = this.meshes[k] = { im, hull, geo, walk }; this.all.push(e);
    return e;
  }
  begin() { this.used = 0; this.n.fill(0); this.budget = folkBudget(); this.ds = (this.ds || []); this.ds.length = 0; }
  // is f (at distance d from the point of interest) drawn in full this frame? The nearest ones are: the cut-off is last
  // frame's distance of the budget's last head, within the ring (and a little give at the edge, so nobody flickers)
  near(f, d) {
    const B = this.budget, cut = Math.min(B.r, this.cut ?? B.r), r = f.full ? cut + 1.5 : cut;
    this.ds.push(d);
    if (d > r || this.used >= B.n) return (f.full = false);
    if (!folkReady(f.look)) return (f.full = false);
    this.used++; return (f.full = true);
  }
  put(f, M, walk, sp) {
    const e = this.mesh(f.look); if (!e) return;
    const j = this.n[f.look]++;
    e.im.setMatrixAt(j, M); e.walk.setXYZ(j, f.ph, 6.5 * sp, walk ? 1 : 0);
  }
  end(t, vis = true) {
    U_TIME.value = t;
    const ds = this.ds, n = this.budget.n; // the next frame's cut-off: the n-th nearest
    if (ds.length > n) { ds.sort((a, b) => a - b); this.cut = ds[n - 1] + .01; } else this.cut = this.budget.r;
    for (let k = 0; k < FOLK_N; k++) {
      const e = this.meshes[k]; if (!e) continue;
      const n = this.n[k]; e.im.count = n; e.im.visible = vis && n > 0; e.im.instanceMatrix.needsUpdate = true; e.walk.needsUpdate = true;
      if (e.hull) { e.hull.count = n; e.hull.visible = vis && n > 0; }
    }
  }
  visible(v) { for (const e of this.all) { e.im.visible = v && e.im.count > 0; if (e.hull) e.hull.visible = v && e.hull.count > 0; } }
  // (the per-town geometry shares the look's buffers with every other town: only the instances are let go)
  dispose() { for (const e of this.all) { e.im.removeFromParent(); e.hull?.removeFromParent(); e.im.dispose(); } this.all = []; this.meshes.fill(null); }
}
