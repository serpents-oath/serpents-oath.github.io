// look160 (Roy 14.11: "make all the items a bit 'slimmer', less bombastic - I mean the clothes"): the armour a hero wears
// (helmet, body, footwear: every set, the named pieces, the staff's Seraph set) is drawn closer to the body. Nothing is
// re-authored: when equipGear (models.js) seats a piece on a hero's rig, every vertex of it that stands off the body is
// pulled in towards it, keeping a share (K) of how far it stood off. So a pauldron, a collar, a skirt's flare, a crest or a
// boot's cuff all lose bulk in proportion to how far they stood out, a plate that lies on the body barely moves, and
// nothing is pulled into the body: a point is never brought closer than the body's own surface (plus a hair), measured on
// the rig itself.
//   The body: per space a piece is seated in (the torso, an upper arm, a shin, the head), the surface of the hero's own rig
// at rest (her body, the battle dress worn under armour, her legs and arms at rest for the torso's skirt and shoulders),
// sampled over its triangles into a table of how far the body reaches from the space's axis (torso, arm, shin: by height and
// direction round the bone; the head: by direction from the skull's centre). A vertex further out than the body there is
// moved in along the same line to body + K x (what stood off).
//   Only heroes (rig.isV: Val, the online heroes), never townsfolk or monsters; weapons, shields, wings, capes, hair and the
// body itself are left as they are. The pulled-in geometry is a copy, cached per piece of geometry, placement and body, so a
// piece worn again (or by another hero of the same body) costs nothing.
import * as THREE from './three.module.min.js';

// the share of its stand-off each part keeps (1 = as authored)
export const SLIM = { on: !(typeof location !== 'undefined' && /[?&]slim=0\b/.test(location.search)), torso: .4, skirt: .5, collar: .35, arm: .35, shin: .38, head: .45, margin: .006 };

const NA = 32, DY = .03; // the table: NA directions round the bone, a row every DY of height
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4();
const ENV = new Map(); // body key + space -> table
const GEO = new Map(); // geometry uuid + placement + body + space -> the slimmed copy

// every mesh under `o` (outline hulls left out) with `skip(obj)` for the objects not to descend into
function meshes(o, skip, out = []) {
  if (skip(o)) return out;
  if (o.isMesh && !o.userData.outline) out.push(o);
  for (const c of o.children) meshes(c, skip, out);
  return out;
}
// the matrix of `o` relative to `base` from the local transforms (independent of the world: the rig need not be in a scene)
function rel(o, base, out) {
  out.identity();
  const chain = []; for (let p = o; p && p !== base; p = p.parent) chain.push(p);
  for (let i = chain.length - 1; i >= 0; i--) { chain[i].updateMatrix(); out.multiply(chain[i].matrix); }
  return out;
}
// a table of the body's reach: axis mode (by y and direction round the y axis, reach in xz) or sphere mode (by direction)
function table(mode) {
  return mode === 'sphere' ? { mode, n0: NA, n1: NA / 2, r: new Float32Array(NA * (NA / 2 + 1)) } : { mode, y0: -1.2, ny: Math.ceil(2.4 / DY), r: new Float32Array(Math.ceil(2.4 / DY) * NA) };
}
function put(T, p) {
  if (T.mode === 'sphere') {
    const d = p.length(); if (d < 1e-5) return;
    const i = Math.round(((Math.atan2(p.z, p.x) / (2 * Math.PI)) + 1) % 1 * T.n0) % T.n0, j = Math.round(Math.acos(Math.max(-1, Math.min(1, p.y / d))) / Math.PI * T.n1);
    const k = j * T.n0 + i; if (d > T.r[k]) T.r[k] = d; return;
  }
  const j = Math.round((p.y - T.y0) / DY); if (j < 0 || j >= T.ny) return;
  const d = Math.hypot(p.x, p.z), i = Math.round(((Math.atan2(p.z, p.x) / (2 * Math.PI)) + 1) % 1 * NA) % NA, k = j * NA + i;
  if (d > T.r[k]) T.r[k] = d;
}
// the surface of a mesh, sampled every ~1.5 cm over its triangles, into the table (m: the mesh's matrix in the table's space)
function sample(T, mesh, m) {
  const g = mesh.geometry, pa = g?.attributes?.position; if (!pa) return;
  const ix = g.index, n = ix ? ix.count : pa.count;
  for (let t = 0; t + 2 < n; t += 3) {
    const i0 = ix ? ix.getX(t) : t, i1 = ix ? ix.getX(t + 1) : t + 1, i2 = ix ? ix.getX(t + 2) : t + 2;
    _a.fromBufferAttribute(pa, i0).applyMatrix4(m); _b.fromBufferAttribute(pa, i1).applyMatrix4(m); _c.fromBufferAttribute(pa, i2).applyMatrix4(m);
    const s = Math.min(24, Math.ceil(Math.max(_a.distanceTo(_b), _b.distanceTo(_c), _c.distanceTo(_a)) / .015));
    for (let u = 0; u <= s; u++) for (let w = 0; w <= s - u; w++) {
      const a = u / s, b = w / s; _v.copy(_a).multiplyScalar(1 - a - b).addScaledVector(_b, a).addScaledVector(_c, b); put(T, _v);
    }
  }
}
// grow every cell to the most of its neighbours (a margin over the sampling: never under the body between samples)
function dilate(T) {
  const src = T.r.slice();
  if (T.mode === 'sphere') {
    for (let j = 0; j <= T.n1; j++) for (let i = 0; i < T.n0; i++) {
      let v = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const jj = j + dj; if (jj < 0 || jj > T.n1) continue; v = Math.max(v, src[jj * T.n0 + (i + di + T.n0) % T.n0]); }
      T.r[j * T.n0 + i] = v;
    }
    return T;
  }
  for (let j = 0; j < T.ny; j++) for (let i = 0; i < NA; i++) {
    let v = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const jj = j + dj; if (jj < 0 || jj >= T.ny) continue; v = Math.max(v, src[jj * NA + (i + di + NA) % NA]); }
    T.r[j * NA + i] = v;
  }
  return T;
}
// the body's reach at a point's height and direction (bilinear between the cells)
function reach(T, p) {
  if (T.mode === 'sphere') {
    const d = p.length(); if (d < 1e-5) return 0;
    const fi = ((Math.atan2(p.z, p.x) / (2 * Math.PI)) + 1) % 1 * T.n0, fj = Math.acos(Math.max(-1, Math.min(1, p.y / d))) / Math.PI * T.n1;
    const i0 = Math.floor(fi), j0 = Math.min(T.n1 - 1, Math.floor(fj)), ti = fi - i0, tj = Math.min(1, fj - j0), i1 = (i0 + 1) % T.n0;
    const at = (i, j) => T.r[j * T.n0 + (i % T.n0)];
    return (at(i0, j0) * (1 - ti) + at(i1, j0) * ti) * (1 - tj) + (at(i0, j0 + 1) * (1 - ti) + at(i1, j0 + 1) * ti) * tj;
  }
  const fj = (p.y - T.y0) / DY, fi = ((Math.atan2(p.z, p.x) / (2 * Math.PI)) + 1) % 1 * NA;
  const j0 = Math.max(0, Math.min(T.ny - 2, Math.floor(fj))), tj = Math.max(0, Math.min(1, fj - j0)), i0 = Math.floor(fi) % NA, ti = fi - Math.floor(fi), i1 = (i0 + 1) % NA;
  const at = (i, j) => T.r[j * NA + i];
  return (at(i0, j0) * (1 - ti) + at(i1, j0) * ti) * (1 - tj) + (at(i0, j0 + 1) * (1 - ti) + at(i1, j0 + 1) * ti) * tj;
}

// what of the rig is never "the body": what a hero wears or holds over it, and her hair
function notBody(rig, extra) {
  const no = new Set(extra);
  for (const k of ['weaponR', 'weaponL', 'shield', 'shieldL', 'shieldBack', 'shieldBase', 'sword', 'backSock', 'helmSocket', 'neckSocket']) if (rig[k]) no.add(rig[k]);
  for (const s of Object.values(rig.gearSocks || {})) no.add(s);
  for (const o of [...(rig.homeParts || []), ...(rig.hair || []), ...(rig.underArmour || []), ...(rig.underBoots || [])]) no.add(o);
  for (const b of rig.vbr || []) for (const m of [...(b.lobes || []), ...(b.bands || []).map((x) => x[1]), b.tie, b.tuft]) if (m) no.add(m);
  const bare = rig.bareKit; if (bare) for (const o of bare.parts || []) no.add(o);
  for (const s of rig._stowed || []) if (s.o) no.add(s.o);
  return (o) => no.has(o) || /^gearSock|^gear:/.test(o.name || '') || !!o.userData?.gear || !!o.userData?.cape || !!o.userData?.wing;
}
// a hidden mesh is no part of the body, unless it is the battle dress (worn under armour: hidden now only when another dress is on)
function shown(o, rig) { const war = new Set(rig.warParts || []); for (let p = o; p && p !== rig.root; p = p.parent) { if (war.has(p)) return true; if (p.visible === false) return false; } return true; }

// the body's tables of a rig (made once per body kind: a woman's and a man's rig are the same for every hero)
function envOf(rig, bare = false) {
  const key = (rig.male ? 'm' : 'f') + (rig.online ? 'o' : 'c') + (bare ? 'b' : 'g');
  let E = ENV.get(key); if (E) return E;
  const skip = notBody(rig, bare ? [...(rig.warParts || [])] : []), M = new THREE.Matrix4(), base = new THREE.Matrix4();
  const add = (T, root, at, not = []) => { const sk = not.length ? (o) => not.includes(o) || skip(o) : skip; for (const ms of meshes(root, sk)) { if (!shown(ms, rig)) continue; M.multiplyMatrices(at, rel(ms, root, _m)); sample(T, ms, M); } };
  const restOf = (bone, upTo) => { base.identity(); const ch = []; for (let p = bone; p && p !== upTo; p = p.parent) ch.push(p); for (let i = ch.length - 1; i >= 0; i--) base.multiply(_mi.makeTranslation(ch[i].position.x, ch[i].position.y, ch[i].position.z)); return base.clone(); };
  // the torso: itself and, at rest, the arms (the shoulders) and the legs (under the skirt)
  const torso = table('axis'), T0 = rig.torso;
  add(torso, T0, new THREE.Matrix4(), [rig.head, rig.armL, rig.armR]);
  if (rig.hip) add(torso, rig.hip, new THREE.Matrix4(), [T0, rig.legL, rig.legR]);
  for (const A of [rig.armL, rig.armR]) if (A) add(torso, A, restOf(A, T0));
  for (const L of [rig.legL, rig.legR]) if (L) { const at = restOf(L, rig.hip); add(torso, L, at); }
  // an upper arm (the right one: the rig is mirror-symmetric in x, the table is too: a left arm reads it mirrored)
  const arm = table('axis'); if (rig.armR) add(arm, rig.armR, new THREE.Matrix4());
  // a shin (the right one) and its foot, with the foot's box as the rig's doc gives it (models.js GEAR_DIMS) under any boot
  const shin = table('axis'); if (rig.kneeR) add(shin, rig.kneeR, new THREE.Matrix4());
  { const b = new THREE.Mesh(new THREE.BoxGeometry(.13, .09, .24)); b.position.set(0, -.34, .04); b.updateMatrix(); sample(shin, b, b.matrix);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.07, .065, .3, 10)); c.position.set(0, -.14, 0); c.updateMatrix(); sample(shin, c, c.matrix); }
  // the head, from the skull's centre (the helmet socket): the head itself, no hair (a helmet hides it)
  const head = table('sphere'); if (rig.head) { const at = new THREE.Matrix4().makeTranslation(0, -.19, 0); add(head, rig.head, at); }
  E = { torso: dilate(torso), arm: dilate(arm), shin: dilate(shin), head: dilate(head) };
  ENV.set(key, E); return E;
}

// the clothes a hero is made with (the battle dress worn under armour, the white / leather / dark outfits: models.js setDress)
// pulled in the same way towards her bare body, once per rig: what she wears under armour is then the body armour sits on
const BONES = ['torso', 'hip', 'armL', 'armR', 'kneeL', 'kneeR'];
export function slimDress(rig) {
  if (!SLIM.on || !rig?.isV || rig._slimDress || !rig.torso) return;
  rig._slimDress = true;
  const E = envOf(rig, true), key = (rig.male ? 'm' : 'f') + (rig.online ? 'o' : 'c') + 'd|', bone = new Map();
  for (const k of BONES) if (rig[k]) bone.set(rig[k], k);
  const done = new Set();
  const home = new Set(rig.homeParts || []);
  for (const part of [...(rig.warParts || []), ...(rig.homeParts || [])]) {
    if (!part || /^gearSock/.test(part.name || '')) continue;
    let b = null; for (let p = part.parent; p; p = p.parent) if (bone.has(p) || p === rig.head || /^elbow|^leg/.test(p.name || '') || p === rig.elbowL || p === rig.elbowR || p === rig.legL || p === rig.legR) { b = p; break; }
    const k = b && bone.get(b); if (!k) continue; // (forearms, thighs and the head: left as they are)
    const space = k === 'torso' || k === 'hip' ? 'torso' : /^arm/.test(k) ? 'arm' : 'shin';
    for (const ms of meshes(part, () => false)) { if (done.has(ms)) continue; done.add(ms); slimMesh(E, ms, space, b, /L$/.test(k), key, home.has(part)); }
  }
}
// one point of a piece, in its space, pulled in towards the body
function slimPoint(E, space, p, mirror, gown) {
  if (space === 'head') {
    const T = E.head, d = p.length(), r0 = reach(T, p) + SLIM.margin; if (d <= r0) return;
    p.multiplyScalar((r0 + (d - r0) * SLIM.head) / d); return;
  }
  const T = E[space], x = mirror ? -p.x : p.x, q = _b.set(x, p.y, p.z), d = Math.hypot(q.x, q.z), r0 = reach(T, q) + SLIM.margin;
  if (d <= r0 || d < 1e-5) return;
  let k = SLIM[space] ?? .5;
  if (space === 'torso') {
    k = p.y < .05 ? SLIM.skirt + (SLIM.torso - SLIM.skirt) * Math.max(0, Math.min(1, (p.y + .1) / .15)) : p.y > .62 ? SLIM.collar : SLIM.torso;
    if (p.y < -.28) k += (1 - k) * Math.min(1, (-.28 - p.y) / .17); // (a long skirt or robe keeps its fall below mid-thigh: the knees swing out under it in a run, a seat, a ride)
    if (gown && p.y < .05) k += (1 - k) * Math.min(1, (.05 - p.y) / .1); // (the outfits' long skirts keep their cut: her thighs fill them in a stride or a seat)
  }
  const s = (r0 + (d - r0) * k) / d; p.x *= s; p.z *= s;
}
// the slimmed copy of a mesh's geometry, where m is the mesh's matrix in the space
function slimGeo(E, space, mesh, m, mirror, key, gown) {
  const g = mesh.geometry; if (!g?.attributes?.position || g.userData?.slim) return g;
  const e = m.elements, k = key + space + (mirror ? 'L' : 'R') + (gown ? 'g' : '') + g.uuid + e.map((x) => Math.round(x * 2000)).join(',');
  let out = GEO.get(k); if (out) return out;
  if (Math.abs(m.determinant()) < 1e-12) return g;
  _mi.copy(m).invert();
  out = g.clone(); out.userData = { ...g.userData, slim: true };
  const pa = out.attributes.position;
  for (let i = 0; i < pa.count; i++) { _v.fromBufferAttribute(pa, i).applyMatrix4(m); slimPoint(E, space, _v, mirror, gown); _v.applyMatrix4(_mi); pa.setXYZ(i, _v.x, _v.y, _v.z); }
  pa.needsUpdate = true; out.computeBoundingSphere(); out.computeBoundingBox();
  GEO.set(k, out); return out;
}
function slimMesh(E, ms, space, frame, mirror, key, gown) {
  const g = slimGeo(E, space, ms, rel(ms, frame, _m), mirror, key, gown);
  if (g === ms.geometry) return;
  for (const c of ms.children) if (c.userData.outline && c.geometry === ms.geometry) c.geometry = g;
  if (ms.userData.outlineMesh?.geometry === ms.geometry) ms.userData.outlineMesh.geometry = g;
  ms.geometry = g;
}
// every mesh under `root` (a piece or a part of one) slimmed in `space`, `frame` (root by default) being that space
function slimTree(E, root, space, mirror, key, frame = root) { for (const ms of meshes(root, () => false)) slimMesh(E, ms, space, frame, mirror, key); }
// models.js equipGear calls this with a piece just made for a hero (before it is seated): body / feet pieces are authored in
// torso space with their limb parts in groups tagged userData.bone (at the bone's rest offset), a helmet in its socket's
// space (the skull's centre). The piece is marked userData.slim.
export function slimGear(rig, slot, model) {
  if (!SLIM.on || !model || !rig?.isV || model.userData.slim) return model;
  if (slot !== 'body' && slot !== 'feet' && slot !== 'head') return model;
  let keep = false; model.traverse((o) => { if (o.userData.keepHair) keep = true; }); // (a circlet over the hair, not a helmet)
  slimDress(rig);
  const E = envOf(rig), key = (rig.male ? 'm' : 'f') + (rig.online ? 'o' : 'c') + '|';
  if (slot === 'head') { if (!keep) slimTree(E, model, 'head', false, key); }
  else {
    for (const part of [...model.children]) {
      const b = part.userData.bone; if (!b) continue;
      slimTree(E, part, /^arm/.test(b) ? 'arm' : 'shin', /L$/.test(b), key);
    }
    const bones = new Set(model.children.filter((c) => c.userData.bone));
    for (const c of model.children) if (!bones.has(c)) slimTree(E, c, 'torso', false, key, model);
  }
  model.userData.slim = true;
  return model;
}
