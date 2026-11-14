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
//   few such changes it is left alone). Cut-out (alphaTest), displaced, clipped or wireframe materials, material arrays,
//   instanced, skinned and morphed meshes, and custom depth materials are never merged.
// ?noshadowmerge turns it off (to compare).
import * as THREE from './three.module.min.js';
import { isFrozen } from './freeze.js';
import { renderHooks, SHADOW_EVERY } from './render.js';

export const SHADOWMERGE = { on: !(typeof location !== 'undefined' && /[?&]noshadowmerge\b/.test(location.search)), sets: 0, merged: 0, proxies: 0, rebuilt: 0 };
const CELL = 48, WAIT = 90, GIVEUP = 4; // cell size (m); frames a changed feature must hold still before it is merged again; changes before it is left alone
const SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }; // (three's default shadow facing)
const MATS = {};
const depthOnly = (side) => MATS[side] || (MATS[side] = new THREE.MeshBasicMaterial({ shadowSide: side })); // (never drawn in the view)
const OBJ_OBS = THREE.Object3D.prototype.onBeforeShadow;
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _s = new THREE.Sphere();

let freezer = null, frame = 0;
const SETS = new Map(); // feature root -> its set
export function attachShadowMerge(fz) { freezer = fz; }

// the facing the shadow pass draws a material with, or null when the material can't be merged
function sideOf(m) {
  if (!m || Array.isArray(m) || m.visible === false || m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap || m.wireframe || (m.clipShadows && m.clippingPlanes?.length)) return null;
  return m.shadowSide ?? SIDE[m.side];
}
const sameMat = (m, base) => m === base || (!!m && m.stv === true && Object.getPrototypeOf(m) === base); // (seethru.js's ghost twin reads everything from the original)

class ShadowSet {
  constructor(root) { this.root = root; this.recs = []; this.chain = []; this.proxies = []; this.mw = new Float64Array(16); this.bad = 0; this.waitTo = 0; this.built = false; }
  build() {
    const root = this.root, recs = [], chain = new Set(), groups = new Map();
    root.updateWorldMatrix(true, false); _m.copy(root.matrixWorld).invert();
    const walk = (o, ok) => {
      if (o.visible === false || o.userData.rb || o.userData.rbProxy || o.userData.smProxy) return;
      ok = ok && !o.matrixAutoUpdate && (o === root || isFrozen(o)); // (the root may be still by its own making: its world matrix is checked every frame)
      if (ok && o.isMesh && o.castShadow && !o.isInstancedMesh && !o.isSkinnedMesh && !o.customDepthMaterial && o.onBeforeShadow === OBJ_OBS && !o.userData.fx && !o.userData.dynamic) {
        const g = o.geometry, mt = o.material, side = sideOf(mt?.stv ? Object.getPrototypeOf(mt) : mt), p = g?.attributes?.position;
        if (side != null && p && !g.morphAttributes?.position && g.drawRange.start === 0 && g.drawRange.count === Infinity && (!g.index || g.index.count % 3 === 0) && (g.index || p.count % 3 === 0)) {
          if (!g.boundingSphere) g.computeBoundingSphere();
          _s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); _v.copy(_s.center).applyMatrix4(_m);
          const key = `${Math.floor(_v.x / CELL)},${Math.floor(_v.z / CELL)}|${side}|${o.layers.mask}`;
          let e = groups.get(key); if (!e) groups.set(key, e = { side, mask: o.layers.mask, list: [] });
          const base = mt?.stv ? Object.getPrototypeOf(mt) : mt;
          e.list.push(o); recs.push({ o, parent: o.parent, mat: base, side, geo: g, pv: p.version, iv: g.index ? g.index.version : -1, mask: o.layers.mask });
          for (let a = o.parent; a && a !== root; a = a.parent) chain.add(a);
        }
      }
      for (const c of o.children) walk(c, ok);
    };
    walk(root, true);
    this.recs = recs; this.chain = [...chain]; this.mw.set(root.matrixWorld.elements);
    for (const e of groups.values()) {
      if (e.list.length < 2) { for (const o of e.list) recs.splice(recs.findIndex((r) => r.o === o), 1); continue; } // (one caster: nothing to save)
      let nv = 0, ni = 0; for (const o of e.list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      // (baked about the cell's first caster, not the feature's origin, which can be a kilometre off: small numbers keep the
      // same float precision as the casters' own)
      const org = new THREE.Vector3().setFromMatrixPosition(e.list[0].matrixWorld).applyMatrix4(_m), toOrg = new THREE.Matrix4().makeTranslation(-org.x, -org.y, -org.z).multiply(_m);
      let vo = 0, io = 0;
      for (const o of e.list) {
        const g = o.geometry, P = g.attributes.position, I = g.index;
        const M = new THREE.Matrix4().multiplyMatrices(toOrg, o.matrixWorld); // (the caster in the feature root's own space, about org)
        for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(M); pos[(vo + i) * 3] = _v.x; pos[(vo + i) * 3 + 1] = _v.y; pos[(vo + i) * 3 + 2] = _v.z; }
        // (a mirrored caster, scale -1: three flips its face culling by the sign of its matrix; baked in, the triangles turn
        // round instead, so their winding is turned back to keep the same faces drawn)
        const flip = M.determinant() < 0, at = I ? (i) => I.getX(i) : (i) => i, n = I ? I.count : P.count;
        for (let i = 0; i < n; i += 3) { idx[io + i] = at(i) + vo; idx[io + i + 1] = at(flip ? i + 2 : i + 1) + vo; idx[io + i + 2] = at(flip ? i + 1 : i + 2) + vo; }
        vo += P.count; io += I ? I.count : P.count;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
      const pm = new THREE.Mesh(geo, depthOnly(e.side));
      pm.castShadow = true; pm.receiveShadow = false; pm.visible = false; pm.layers.mask = e.mask; pm.position.copy(org); pm.updateMatrix(); pm.matrixAutoUpdate = false; pm.raycast = () => {};
      pm.userData.smProxy = true; pm.userData.fx = true; pm.userData.noBake = true; pm.name = 'shadowmerge';
      root.add(pm); pm.updateMatrixWorld(true); this.proxies.push(pm);
    }
    this.built = true; SHADOWMERGE.merged += recs.length; SHADOWMERGE.proxies += this.proxies.length;
  }
  drop() { for (const p of this.proxies) { p.removeFromParent(); p.geometry.dispose(); } SHADOWMERGE.merged -= this.recs.length; SHADOWMERGE.proxies -= this.proxies.length; this.proxies = []; this.recs = []; this.chain = []; this.built = false; }
  // is every merged caster still exactly what was merged? (before every shadow pass)
  valid() {
    const root = this.root, e = root.matrixWorld.elements, w = this.mw;
    for (let i = 0; i < 16; i++) if (e[i] !== w[i]) return false;
    for (const a of this.chain) if (a.visible === false || a.matrixAutoUpdate) return false;
    for (const r of this.recs) {
      const o = r.o, m = o.material, g = o.geometry;
      if (o.parent !== r.parent || !o.visible || !o.castShadow || o.matrixAutoUpdate || o.layers.mask !== r.mask || g !== r.geo || !sameMat(m, r.mat)) return false;
      if (g.attributes.position.version !== r.pv || (g.index ? g.index.version : -1) !== r.iv || sideOf(r.mat) !== r.side || !isFrozen(o)) return false;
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
  for (const r of freezer.recs) {
    if (!r.frozen) continue;
    let S = SETS.get(r.root); if (!S) { SETS.set(r.root, S = new ShadowSet(r.root)); S.waitTo = frame + WAIT; }
    S.seen = frame;
    if (!S.built) { if (S.bad < GIVEUP && frame >= S.waitTo && builds < 1 && r.root.parent) { S.build(); builds++; if (S.bad) SHADOWMERGE.rebuilt++; } continue; }
    if (!S.proxies.length || !r.root.parent) continue;
    if (!S.valid()) { S.drop(); S.bad++; S.waitTo = frame + WAIT; continue; } // (from this very frame its casters draw themselves)
    on.push(S);
  }
  for (const [root, S] of SETS) if (S.seen !== frame) { if (S.built) S.drop(); SETS.delete(root); } // (a feature unbuilt: freeze.js dropped it)
  SHADOWMERGE.sets = on.length;
  for (const S of on) { for (const r of S.recs) r.o.castShadow = false; for (const p of S.proxies) p.visible = true; }
}
function after() { for (const S of on) { for (const r of S.recs) r.o.castShadow = true; for (const p of S.proxies) p.visible = false; } on.length = 0; }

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
