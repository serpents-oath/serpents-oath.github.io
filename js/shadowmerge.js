// GPU pass (04.11, the client's brief: "reduce draw calls ... merge static geometry", "do not update static shadow work
// every frame"). The sun's shadow map is drawn again every frame (the sun moves with the hour, the box follows her), and in a
// town about half of every frame's draw calls were that pass: each house, wall, stall and statue of the town (already merged
// per material, poi.js) cast its own draw, ~55 of them in Elaia. What the shadow pass draws of a mesh is only its shape: one
// depth material for every plain caster, with the facing the caster's material gives it. So here the still casters of a
// world feature (the ones freeze.js has frozen, with all their parents up to the feature's root) are merged, for the shadow
// pass only, into a few depth-only meshes: one per 48 m cell of the feature, facing and layer mask. While the shadow map is
// drawn, those meshes are switched on and the casters they stand for are switched off; the view never sees them (three has
// gathered what the view draws before it draws the shadow map: the same trick as rigbatch.js's character shadows).
// Same triangles, same places, same facing: the shadow map holds the same depths (to float rounding: in Elaia 99.7% of
// the differing texels moved under 2 mm, and one pixel of the 480x270 frame changed). Elaia: 303 draw calls -> 262.
//   Kept exact: before every shadow pass each merged caster is checked (still frozen, still shown with every parent, still
//   casting, the same material or its see-through twin, geometry, facing, layers); if anything changed, that feature's
//   casters draw themselves again from that very frame and its merge is rebuilt once it has held still a while (after a
//   few such changes it is left alone). Cut-out (alphaTest), displaced, clipped or wireframe materials, material arrays
//   whose drawn groups differ in facing (MULTISH below), instanced, skinned and morphed meshes, and custom depth materials are never merged.
// ?noshadowmerge turns it off (to compare).
import * as THREE from './three.module.min.js';
import { isFrozen } from './freeze.js';
import { renderHooks, SHADOW_EVERY, OPT166 } from './render.js';

export const SHADOWMERGE = { on: !(typeof location !== 'undefined' && /[?&]noshadowmerge\b/.test(location.search)), sets: 0, merged: 0, proxies: 0, rebuilt: 0 };
const CELL = 48, WAIT = 90, GIVEUP = 4; // cell size (m); frames a changed feature must hold still before it is merged again; changes before it is left alone
const SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }; // (three's default shadow facing)
const MATS = {};
const depthOnly = (side) => MATS[side] || (MATS[side] = new THREE.MeshBasicMaterial({ shadowSide: side })); // (never drawn in the view)
const OBJ_OBS = THREE.Object3D.prototype.onBeforeShadow;
let _ci = null;
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _s = new THREE.Sphere();

let freezer = null, frame = 0, UID = 0;
const SETS = new Map(); // feature root -> its set
export function attachShadowMerge(fz) { freezer = fz; }
// perfmd166 increment 4 (coordinator 15.11: the Lost Grove's own props cast ~21 shadow draws every second frame): a realm
// (a cave, a temple, a dungeon's or a party quest's rooms: overworld.js enterRealm) is not watched by freeze.js, so none of
// its casters were merged. They are merged here too, without freezing anything: a caster goes in only if its world matrix
// and its geometry held the same over WAIT frames, and before every shadow pass each merged caster's world matrix is
// compared with the one it was merged at, besides valid()'s other checks: one that moved, by a hair, sends the realm's
// casters back to drawing themselves in that very pass (and its merge is made again, without what moves, once all holds
// still). The view is not touched. ?realmshadow=0 (or ?opt166=0).
export const REALMSH = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]realmshadow=0\b/.test(location.search)) };
const LIVE = new Set();
export function shadowWatchRoot(root) { if (root) LIVE.add(root); }
export function shadowUnwatchRoot(root) { LIVE.delete(root); }

// the facing the shadow pass draws a material with, or null when the material can't be merged
function sideOf(m) {
  if (!m || Array.isArray(m) || m.visible === false || m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap || m.wireframe || (m.clipShadows && m.clippingPlanes?.length)) return null;
  return m.shadowSide ?? SIDE[m.side];
}
const sameMat1 = (m, base) => m === base || (!!m && m.stv === true && Object.getPrototypeOf(m) === base); // (seethru.js's ghost twin reads everything from the original)
const sameMat = (m, base) => {
  if (!Array.isArray(base)) return sameMat1(m, base);
  if (m === base) return true; if (!Array.isArray(m) || m.length !== base.length) return false;
  for (let i = 0; i < m.length; i++) if (!sameMat1(m[i], base[i])) return false;
  return true;
};
const baseOf = (m) => Array.isArray(m) ? m.map((x) => (x?.stv ? Object.getPrototypeOf(x) : x)) : (m?.stv ? Object.getPrototypeOf(m) : m);
// perfmd166 increment 5 (c) (coordinator 15.11: the towns' shadow casters with material arrays, the warrior town's statue, cast
// one shadow draw per group: 15 of them): a caster with a material array is merged too. three's shadow pass draws such a mesh
// group by group, each group's triangles with its own material's facing, and skips a group whose material is missing or
// hidden; so here exactly those groups' triangles go in, and the caster is merged only when every group drawn has the same
// facing (and each could be merged on its own: no cut-out, displacement, wireframe or clipping). Same triangles, same
// places, same facing. ?multishadow=0 (or ?opt166=0) leaves them drawing themselves.
export const MULTISH = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]multishadow=0\b/.test(location.search)) };
// what the shadow pass draws of a caster: { side, rs: [[start, count], ...] } (in index units, or vertices when not indexed), or null
function castInfo(m, g) {
  const p = g?.attributes?.position; if (!p) return null;
  const n = g.index ? g.index.count : p.count;
  if (!Array.isArray(m)) { const side = sideOf(m); return side == null ? null : { side, rs: [[0, n]] }; }
  if (!MULTISH.on || !g.groups.length) return null;
  let side = null; const rs = [];
  for (const gr of g.groups) {
    const gm = m[gr.materialIndex]; if (!gm || !gm.visible) continue; // (three's shadow pass skips it too)
    const sd = sideOf(gm); if (sd == null || (side != null && sd !== side)) return null; side = sd;
    const a = Math.max(gr.start, 0), b = Math.min(gr.start + gr.count, n); if (b <= a) continue;
    if (a % 3 || (b - a) % 3) return null;
    rs.push([a, b - a]);
  }
  return side == null ? null : { side, rs };
}
const sameRs = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) return false; return true; };
const rsCount = (rs) => { let k = 0; for (const r of rs) k += r[1]; return k; };
// a caster's triangles into one merged buffer: positions by M (vertex offset vo), its drawn ranges' indices at io; returns the new io
function bakeInto(pos, idx, vo, io, o, rs, M) {
  const g = o.geometry, P = g.attributes.position, I = g.index;
  for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(M); pos[(vo + i) * 3] = _v.x; pos[(vo + i) * 3 + 1] = _v.y; pos[(vo + i) * 3 + 2] = _v.z; }
  // (a mirrored caster, scale -1: three flips its face culling by the sign of its matrix; baked in, the triangles turn
  // round instead, so their winding is turned back to keep the same faces drawn)
  const flip = M.determinant() < 0, at = I ? (i) => I.getX(i) : (i) => i;
  for (const [a, c] of rs) for (let i = a; i < a + c; i += 3) { idx[io] = at(i) + vo; idx[io + 1] = at(flip ? i + 2 : i + 1) + vo; idx[io + 2] = at(flip ? i + 1 : i + 2) + vo; io += 3; }
  return io;
}

class ShadowSet {
  constructor(root, live = false) { this.live = live; this.snap = null; this.uid = ++UID; this.ver = 0; this.root = root; this.recs = []; this.singles = []; this.chain = []; this.proxies = []; this.mw = new Float64Array(16); this.bad = 0; this.waitTo = 0; this.built = false; }
  build() {
    const root = this.root, recs = [], chain = new Set(), groups = new Map(), singles = [];
    root.updateWorldMatrix(true, false); _m.copy(root.matrixWorld).invert();
    const walk = (o, ok) => {
      if (o.visible === false || o.userData.rb || o.userData.rbProxy || o.userData.smProxy) return;
      ok = this.live || (ok && !o.matrixAutoUpdate && (o === root || isFrozen(o))); // (the root may be still by its own making: its world matrix is checked every frame)
      if (ok && o.isMesh && o.castShadow && (!this.live || this.still(o)) && !o.isInstancedMesh && !o.isSkinnedMesh && !o.customDepthMaterial && o.onBeforeShadow === OBJ_OBS && !o.userData.fx && !o.userData.dynamic) {
        const g = o.geometry, base = baseOf(o.material), ci = castInfo(base, g), side = ci?.side, p = g?.attributes?.position;
        if (side != null && p && !g.morphAttributes?.position && g.drawRange.start === 0 && g.drawRange.count === Infinity && (!g.index || g.index.count % 3 === 0) && (g.index || p.count % 3 === 0)) {
          if (!g.boundingSphere) g.computeBoundingSphere();
          _s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); _v.copy(_s.center).applyMatrix4(_m);
          const key = `${Math.floor(_v.x / CELL)},${Math.floor(_v.z / CELL)}|${side}|${o.layers.mask}`;
          let e = groups.get(key); if (!e) groups.set(key, e = { side, mask: o.layers.mask, list: [] });
          const r = { o, parent: o.parent, mat: base, side, rs: ci.rs, arr: Array.isArray(base), geo: g, pv: p.version, iv: g.index ? g.index.version : -1, mask: o.layers.mask, mw: this.live ? Float64Array.from(o.matrixWorld.elements) : null };
          e.list.push(r); recs.push(r);
          for (let a = o.parent; a && a !== root; a = a.parent) chain.add(a);
        }
      }
      for (const c of o.children) walk(c, ok);
    };
    walk(root, true);
    this.recs = recs; this.chain = [...chain]; this.mw.set(root.matrixWorld.elements);
    for (const e of groups.values()) {
      if (e.list.length < 2) { // (one caster: nothing to save within the feature; perfmd166: pooled with other features' lone casters, below)
        for (const r of e.list) {
          if (!POOL.on) { recs.splice(recs.indexOf(r), 1); continue; }
          r.single = true; singles.push(r);
        }
        continue;
      }
      let nv = 0, ni = 0; for (const r of e.list) { nv += r.geo.attributes.position.count; ni += rsCount(r.rs); }
      const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      // (baked about the cell's first caster, not the feature's origin, which can be a kilometre off: small numbers keep the
      // same float precision as the casters' own)
      const org = new THREE.Vector3().setFromMatrixPosition(e.list[0].o.matrixWorld).applyMatrix4(_m), toOrg = new THREE.Matrix4().makeTranslation(-org.x, -org.y, -org.z).multiply(_m);
      let vo = 0, io = 0;
      for (const r of e.list) {
        const o = r.o, M = new THREE.Matrix4().multiplyMatrices(toOrg, o.matrixWorld); // (the caster in the feature root's own space, about org)
        io = bakeInto(pos, idx, vo, io, o, r.rs, M); vo += r.geo.attributes.position.count;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
      const pm = new THREE.Mesh(geo, depthOnly(e.side));
      pm.castShadow = true; pm.receiveShadow = false; pm.visible = false; pm.layers.mask = e.mask; pm.position.copy(org); pm.updateMatrix(); pm.matrixAutoUpdate = false; pm.raycast = () => {};
      pm.userData.smProxy = true; pm.userData.fx = true; pm.userData.noBake = true; pm.name = 'shadowmerge';
      root.add(pm); pm.updateMatrixWorld(true); this.proxies.push(pm);
    }
    // (perfmd166: the world cell the casters' middle lies in, for the pools below)
    if (recs.length) { _v.set(0, 0, 0); for (const r of recs) _v.add(_s.copy(r.geo.boundingSphere).applyMatrix4(r.o.matrixWorld).center); _v.divideScalar(recs.length); this.ckey = `${Math.floor(_v.x / PCELL)},${Math.floor(_v.z / PCELL)}`; }
    this.singles = singles; this.ver++; this.built = true; SHADOWMERGE.merged += recs.length - singles.length; SHADOWMERGE.proxies += this.proxies.length;
  }
  drop() { this.ver++; for (const p of this.proxies) { p.removeFromParent(); p.geometry.dispose(); } SHADOWMERGE.merged -= this.recs.length - this.singles.length; SHADOWMERGE.proxies -= this.proxies.length; this.proxies = []; this.recs = []; this.singles = []; this.chain = []; this.built = false; }
  // (a live set) what its casters are now: world matrix and geometry versions, to merge only what holds still
  watch() {
    const snap = this.snap = new Map();
    this.root.updateWorldMatrix(true, true);
    this.root.traverse((o) => { if (o.isMesh && o.castShadow && o.geometry?.attributes?.position) snap.set(o, { mw: Float64Array.from(o.matrixWorld.elements), pv: o.geometry.attributes.position.version, iv: o.geometry.index ? o.geometry.index.version : -1, geo: o.geometry }); });
  }
  still(o) {
    const s = this.snap?.get(o); if (!s || o.geometry !== s.geo || o.geometry.attributes.position.version !== s.pv || (o.geometry.index ? o.geometry.index.version : -1) !== s.iv) return false;
    const e = o.matrixWorld.elements, w = s.mw; for (let i = 0; i < 16; i++) if (e[i] !== w[i]) return false;
    return true;
  }
  // is every merged caster still exactly what was merged? (before every shadow pass)
  valid() {
    const root = this.root, e = root.matrixWorld.elements, w = this.mw, live = this.live;
    for (let i = 0; i < 16; i++) if (e[i] !== w[i]) return false;
    for (const a of this.chain) if (a.visible === false || (!live && a.matrixAutoUpdate)) return false;
    for (const r of this.recs) {
      const o = r.o, m = o.material, g = o.geometry;
      if (o.parent !== r.parent || !o.visible || !o.castShadow || (!live && o.matrixAutoUpdate) || o.layers.mask !== r.mask || g !== r.geo || !sameMat(m, r.mat)) return false;
      if (g.attributes.position.version !== r.pv || (g.index ? g.index.version : -1) !== r.iv || (r.arr ? !((_ci = castInfo(r.mat, g)) && _ci.side === r.side && sameRs(_ci.rs, r.rs)) : sideOf(r.mat) !== r.side) || (!live && !isFrozen(o))) return false;
      if (live) { const a = o.matrixWorld.elements, b = r.mw; for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false; } // (moved: by a hair or more)
    }
    return true;
  }
}

let on = [];
// once a frame, before the shadow map is drawn: keep the sets in step with the frozen features, switch the valid ones in
function before() {
  on.length = 0;
  if (!SHADOWMERGE.on || !freezer) return;
  frame += SHADOW_EVERY; // (perf158: counted in the view's frames, so WAIT is the same time when the shadow map is drawn every 2nd frame)
  let builds = 0;
  const step = (root, live) => {
    let S = SETS.get(root); if (!S) { SETS.set(root, S = new ShadowSet(root, live)); S.waitTo = frame + WAIT; if (live) S.watch(); }
    S.seen = frame;
    if (!S.built) { if (S.bad < GIVEUP && frame >= S.waitTo && builds < 1 && root.parent) { S.build(); builds++; if (S.bad) SHADOWMERGE.rebuilt++; } return; }
    if ((!S.proxies.length && !S.singles.length) || !root.parent) return;
    if (!S.valid()) { S.drop(); S.bad++; S.waitTo = frame + WAIT; if (live) S.watch(); return; } // (from this very frame its casters draw themselves)
    on.push(S);
  };
  for (const r of freezer.recs) if (r.frozen) step(r.root, false);
  if (REALMSH.on) for (const root of LIVE) if (root.parent && root.visible !== false && SETS.get(root)?.live !== false) step(root, true); // (not one freeze.js already watches)
  for (const [root, S] of SETS) if (S.seen !== frame) { if (S.built) S.drop(); SETS.delete(root); } // (a feature unbuilt: freeze.js dropped it)
  SHADOWMERGE.sets = on.length;
  for (const S of on) { for (const r of S.recs) if (!r.single) r.o.castShadow = false; for (const p of S.proxies) p.visible = true; }
  pools(builds);
}
function after() {
  for (const S of on) { for (const r of S.recs) if (!r.single) r.o.castShadow = true; for (const p of S.proxies) p.visible = false; } on.length = 0;
  poolAfter();
}

// perfmd166 item 7 (Roy 14.11, 160 FPS): a town is built as many small features (Elaia: town_elaia_0..44, Athens ~90), each
// merged above on its own: one depth mesh or more per feature, plus its lone casters (nothing to save inside one feature),
// so a town still drew ~20-40 shadow draws. So the features that stand valid this pass are pooled by the world cell
// (PCELL m) their casters' middle lies in: one depth-only mesh per facing and layer mask for the whole cell (in the scene,
// baked about its first caster). A pool is built once its members have stayed the same WAIT frames; while it is not built
// (a feature came, went or changed: it then fails valid() above and leaves the pool) its features draw as above, their own
// merges and lone casters, so nothing waits on a pool. Same triangles, same places, same facing.
// ?noshadowpool (or ?opt166=0) leaves the features as above.
export const POOL = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]noshadowpool\b/.test(location.search)), pools: 0, pooled: 0, built: 0 };
const PCELL = 96;
const POOLS = new Map(); // cell -> { key, sig, sets, scene, proxies, waitTo, seen }
const poolOn = [];
let lastH = NaN, regroups = 0;
function pools(builds) {
  if (!POOL.on) { for (const P of POOLS.values()) dropPool(P); POOLS.clear(); lastH = NaN; POOL.pools = POOL.pooled = 0; return; }
  // which features stand valid, as a number: the pools are grouped again (and allocate) only when that changes
  let h = on.length; for (const S of on) h = (Math.imul(h, 31) + S.uid * 7 + S.ver) | 0;
  if (h !== lastH) { lastH = h; regroup(); }
  let n = 0, k = 0;
  for (const P of POOLS.values()) {
    if (!P.proxies && frame >= P.waitTo && builds < 1) { buildPool(P); builds++; }
    if (P.proxies && P.proxies[0]?.parent === P.scene) { poolOn.push(P); n++; k += P.sets.length; }
  }
  POOL.pools = n; POOL.pooled = k;
  for (const P of poolOn) { for (const S of P.sets) { for (const r of S.recs) r.o.castShadow = false; for (const p of S.proxies) p.visible = false; } for (const p of P.proxies) p.visible = true; }
}
function regroup() {
  regroups++;
  const want = new Map();
  for (const S of on) { if (!S.recs.length) continue; let L = want.get(S.ckey); if (!L) want.set(S.ckey, L = { sets: [], scene: S.root.parent }); if (L.scene === S.root.parent) L.sets.push(S); }
  for (const [key, L] of want) {
    let draws = 0; for (const S of L.sets) draws += S.proxies.length + S.singles.length;
    if (draws < 3) continue; // (two draws or fewer: nothing worth a pool)
    let sig = ''; for (const S of L.sets) sig += S.uid + ':' + S.ver + ',';
    let P = POOLS.get(key);
    if (P && (P.sig !== sig || P.scene !== L.scene)) { dropPool(P); P = null; }
    if (!P) POOLS.set(key, P = { key, sig, sets: L.sets, scene: L.scene, proxies: null, waitTo: frame + WAIT, seen: 0 });
    P.seen = regroups;
  }
  for (const [key, P] of POOLS) if (P.seen !== regroups) { dropPool(P); POOLS.delete(key); }
}
function dropPool(P) { if (P.proxies) { for (const p of P.proxies) { p.removeFromParent(); p.geometry.dispose(); } P.proxies = null; } }
function buildPool(P) {
  const scene = P.scene; if (!scene) return;
  const groups = new Map(); // facing|mask -> casters
  for (const S of P.sets) for (const r of S.recs) { const k = r.side + '|' + r.mask; let e = groups.get(k); if (!e) groups.set(k, e = { side: r.side, mask: r.mask, list: [] }); e.list.push(r); }
  P.proxies = [];
  for (const e of groups.values()) {
    const list = e.list;
    let nv = 0, ni = 0; for (const r of list) { nv += r.geo.attributes.position.count; ni += rsCount(r.rs); }
    const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const org = new THREE.Vector3().setFromMatrixPosition(list[0].o.matrixWorld), toOrg = new THREE.Matrix4().makeTranslation(-org.x, -org.y, -org.z);
    let vo = 0, io = 0;
    for (const r of list) { io = bakeInto(pos, idx, vo, io, r.o, r.rs, new THREE.Matrix4().multiplyMatrices(toOrg, r.o.matrixWorld)); vo += r.geo.attributes.position.count; } // (a mirrored caster: winding turned back, as above)
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
    const pm = new THREE.Mesh(geo, depthOnly(e.side));
    pm.castShadow = true; pm.receiveShadow = false; pm.visible = false; pm.layers.mask = e.mask; pm.position.copy(org); pm.updateMatrix(); pm.matrixAutoUpdate = false; pm.raycast = () => {};
    pm.userData.smProxy = true; pm.userData.fx = true; pm.userData.noBake = true; pm.name = 'shadowpool';
    scene.add(pm); pm.updateMatrixWorld(true); P.proxies.push(pm);
  }
  POOL.built++;
}
function poolAfter() { for (const P of poolOn) { for (const S of P.sets) for (const r of S.recs) r.o.castShadow = true; for (const p of P.proxies) p.visible = false; } poolOn.length = 0; }
// three's shadow pass, wrapped once per renderer (rigbatch.js wraps it too: the order doesn't matter)
export function shadowMergeWrap(ren) {
  const sm = ren?.shadowMap; if (!sm || sm.smWrap) return;
  const draw = sm.render; sm.smWrap = true;
  sm.render = function (...a) {
    if (!sm.enabled || (sm.autoUpdate === false && sm.needsUpdate === false)) return draw.apply(this, a);
    before();
    try { return draw.apply(this, a); } finally { after(); }
  };
}
renderHooks.pre.push((R) => shadowMergeWrap(R?.renderer));

// (tests: a root's set: its merged casters, recs)
export const shadowSetOf = (root) => SETS.get(root);
// (tests, tools: each feature's merge as it stands)
export const shadowMergeDebug = () => [...SETS.values()].map((S) => ({ root: S.root.name, built: S.built, bad: S.bad, recs: S.recs.length, singles: S.singles.length, proxies: S.proxies.length, ckey: S.ckey }));
export const shadowPoolDebug = () => ({ frame, regroups, pools: [...POOLS.values()].map((P) => ({ key: P.key, sets: P.sets.length, built: !!P.proxies, waitTo: P.waitTo })), on: on.length });
