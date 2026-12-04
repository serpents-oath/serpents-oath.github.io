// See-through (Roy 03.11: "it must be impossible for the character to be hidden by objects: buildings, trees... the same for
// the cave signs; if something is in the way it should turn transparent so you can see the character through it"; then, of
// the first, dithered-hole version: "make the buildings slightly transparent, to where you can see the character; right now
// it doesn't look good"). So: no hole. Whatever stands between the camera and the hero (or a cave sign) turns TRANSLUCENT,
// as a whole, smoothly, and is opaque again when it no longer hides anyone.
//
//  * Plain meshes (houses, walls, temples, props, as merged per material): a few rays from the camera to the target
//    (chest, head, feet, both sides) against the meshes whose bounds lie near that line; a mesh that is hit makes its whole
//    prop (the group under the world feature: all of a house's materials) a "ghost": its meshes swap their material for a
//    twin (the same trick as render.js pxTwin: it inherits everything from the original through the prototype) that is
//    transparent, with an opacity eased down to GHOST over FADE_IN seconds, and back up over FADE_OUT, then the original is put
//    back. The ghost keeps its depth write, so it still sorts against itself (no see-into-the-back-wall mess) and the post
//    pass keeps its silhouette lines. Nothing is cut: the hero shows through at (1 - GHOST).
//  * Instanced meshes (the chunks' trees, rocks): one draw holds hundreds of trees, so the fade is per instance and on the
//    GPU: the twin's vertex shader weighs each instance by how closely the line camera-target passes its (ellipsoid) bounds
//    and fades that whole tree by it, continuously: walking behind a tree fades it in as she goes, the others stay solid.
//  * Shadows keep the full geometry (the depth and distance materials are other programs and the twin never touches them);
//    characters (the PXSHADE define: the hero, monsters, NPCs) are never faded; skinned, transparent, shader-made and tiny
//    things (water, grass, effects, pebbles) are not occluders; the rays are not used by anything else (picking and targeting
//    raycast on their own and see geometry, not material opacity).
//  * Cost: no per-frame traversal (the candidate list is rebuilt twice a second), a sphere test per candidate per frame, the
//    rays only for the few meshes the line passes, material swaps only on those; the draw calls are the same ones moved from
//    the opaque to the transparent pass. A twin's program is compiled in the background (compileAsync) before it is first
//    used, so fading in never hitches.
//  * (GPU pass, 04.11: the far land (farland.js, one 80k-triangle mesh of the whole map, sunk under the ground and never drawn
//    where a chunk stands) was a candidate: its bounds hold every line, so every ray tested all its triangles, ~90-130 ms of
//    main thread every 45 ms in software GL. It and anything a kilometre wide are no occluders now.)
//  * (fade77, Roy 10.11: "in the masters' area everything suddenly turns transparent, for no reason". The Sanctuary of the Four
//    Paths is baked into one mesh per material, each spanning the whole sanctuary (~26 m), all under one prop node: a ray that
//    clipped any column or step faded the whole sanctuary, floors and all. Now a prop node is wide by its meshes' bounds, not
//    their centres (a wide node fades mesh by mesh, so a floor that is never the thing in the way never fades), and a plain
//    mesh of a wide node more than LOCAL m in radius fades only round the line of sight: its twin (define ST_FRAG) weighs each fragment by its
//    distance to the lines camera -> target, in front of the target and not below its feet, like the instanced trees.)
import * as THREE from './three.module.min.js';
import { rayHitsMesh } from './rayfast.js';
import { OPT166 } from './render.js';

const N = 4; // targets at once: the hero and three signs
const NS = 6; // sample points the weight tests: three on the hero (feet, chest, head), one on each sign
const GHOST = .3; // the opacity a faded thing settles at (the hero reads through it)
const HERO_K = 6, HERO_NEED = 5; // Roy 04.12: 5 of 6 even heights from her feet up (over 70% of her) must be covered before plain things fade
const LOCAL = 6; // metres (bounding radius): a plain mesh this big in a wide prop (a baked sanctuary's material) fades locally
const FADE_IN = .28, FADE_OUT = .42, HOLD = .35; // seconds: to ghost, back to solid, and how long a hit keeps counting (no flicker)
const P = new Float32Array(NS * 4), W = new Float32Array(4);
const U = { uSTp: { value: P }, uSTw: { value: W } }; // targets (world xyz, radius); x: how many, y: GHOST, z: margin before the target

// the instanced twin's vertex weight (a define ST_INST on that twin only): every instance is tested in its own space, an
// ellipsoid (ST_C, ST_E: the geometry's bounds) against the segment camera -> target, which stops a margin short of the target
const VDECL = `#ifdef ST_INST
uniform vec4 uSTp[${NS}]; uniform vec4 uSTw; varying float vSTf;
#endif
#ifdef ST_FRAG
varying vec3 vSTv;
#endif
`;
const VCALL = `#include <project_vertex>
#if defined( ST_INST ) && defined( USE_INSTANCING )
{
  mat4 stM = modelMatrix * instanceMatrix; mat3 stI = inverse( mat3( stM ) );
  float stS = pow( abs( determinant( mat3( stM ) ) ), 0.3333 ), stW = 0.0;
  vec3 stO = stI * ( cameraPosition - stM[ 3 ].xyz );
  for ( int i = 0; i < ${NS}; i ++ ) {
    if ( float( i ) >= uSTw.x ) break;
    vec3 stD = stI * ( uSTp[ i ].xyz - stM[ 3 ].xyz ) - stO;
    vec3 stE = ST_E + uSTp[ i ].w / stS;
    vec3 o2 = ( stO - ST_C ) / stE, d2 = stD / stE;
    float tm = max( 0.0, 1.0 - uSTw.z / max( length( uSTp[ i ].xyz - cameraPosition ), 0.1 ) );
    float t = clamp( - dot( o2, d2 ) / max( dot( d2, d2 ), 1e-6 ), 0.0, tm );
    stW = max( stW, 1.0 - smoothstep( 0.7, 1.2, length( o2 + d2 * t ) ) );
  }
  vSTf = mix( 1.0, uSTw.y, stW );
}
#endif
#ifdef ST_FRAG
vSTv = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
#endif`;
// the local twin's fragment weight (ST_FRAG): near a line camera -> target (a disc round it), in front of the target's stop
// margin and not below the target's lowest point (no floor under her); `opacity` is the eased fade, reached on the line only
const FDECL = `#ifdef ST_INST
varying float vSTf;
#endif
#ifdef ST_FRAG
uniform vec4 uSTp[${NS}]; uniform vec4 uSTw; varying vec3 vSTv;
#endif
`;
const FCALL = `#ifdef ST_INST
diffuseColor.a *= vSTf;
#endif
#ifdef ST_FRAG
{
  float stW = 0.0;
  for ( int i = 0; i < ${NS}; i ++ ) {
    if ( float( i ) >= uSTw.x ) break;
    vec3 stD = uSTp[ i ].xyz - cameraPosition; float stL = length( stD ); stD /= max( stL, 0.1 );
    vec3 stQ = vSTv - cameraPosition; float t = dot( stQ, stD ), tm = stL - uSTw.z;
    if ( t <= 0.0 || t >= tm || vSTv.y < uSTp[ i ].y - uSTp[ i ].w ) continue;
    float r0 = uSTp[ i ].w + 0.9;
    stW = max( stW, ( 1.0 - smoothstep( r0, r0 + 1.4, length( stQ - stD * t ) ) ) * ( 1.0 - smoothstep( tm - 0.5, tm, t ) ) );
  }
  diffuseColor.a *= mix( 1.0, opacity, stW ) / max( opacity, 1e-3 );
}
#endif
#include <alphatest_fragment>`;

let installed = false;
export function installSeeThru() {
  if (installed) return; installed = true;
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'toon']) {
    const S = THREE.ShaderLib[k]; if (!S || S.fragmentShader.includes('vSTf')) continue;
    S.uniforms = Object.assign(S.uniforms, U);
    S.vertexShader = S.vertexShader.replace('#include <common>', '#include <common>\n' + VDECL).replace('#include <project_vertex>', VCALL);
    S.fragmentShader = FDECL + S.fragmentShader.replace('#include <alphatest_fragment>', FCALL);
  }
}

// ------------------------------------------------------------------------------------------------ the twins
const MATS = ['isMeshToonMaterial', 'isMeshBasicMaterial', 'isMeshLambertMaterial', 'isMeshPhongMaterial', 'isMeshStandardMaterial'];
let twinIds = 2e6;
function mkTwin(m, inst, geo, local) {
  const t = Object.create(m);
  Object.defineProperties(t, { id: { value: twinIds++ }, uuid: { value: THREE.MathUtils.generateUUID() }, stv: { value: true } });
  t._listeners = {}; t.transparent = true; t.depthWrite = true; t.forceSinglePass = true; t.opacity = 1;
  t.defines = Object.assign({}, m.defines);
  if (local) t.defines.ST_FRAG = '';
  if (inst) {
    if (!geo.boundingBox) geo.computeBoundingBox();
    const b = geo.boundingBox, f = (v) => v.toFixed(3), c = b.getCenter(new THREE.Vector3()), e = b.getSize(new THREE.Vector3()).multiplyScalar(.5);
    t.defines.ST_INST = ''; t.defines.ST_C = `vec3(${f(c.x)},${f(c.y)},${f(c.z)})`; t.defines.ST_E = `vec3(${f(e.x)},${f(e.y)},${f(e.z)})`;
  }
  return t;
}
const okKind = (m) => { for (let i = 0; i < MATS.length; i++) if (m[MATS[i]]) return true; return false; }; // (no closure a call: rebuild runs it on every mesh in view)
const okMat = (m) => !!m && !m.stv && (!m.pxv || m.defines?.TALL) && m.defines?.PXSHADE === undefined && !m.transparent && m.depthWrite !== false && m.colorWrite !== false && m.blending === THREE.NormalBlending
  && !m.wireframe && okKind(m);
// (fade77, Roy 10.11: "in the big trees it makes a circle you see her through, instead of making the tree transparent like the
// other things": the tall trees (chunks.js tallMaterial, TALL; pxv only keeps the rig pass off them) are instanced occluders
// like the others now, each tree faded as a whole; their round window is gone, only the lens clip inside a crown is left)
// (a vertex shader that replaces project_vertex, like the meadow's, never carries the weight: those are never instanced occluders)
const WEIGH = new WeakMap(); // onBeforeCompile -> weighable (it used to be turned into a string on every instanced mesh at every rebuild)
const weighable = (m) => { const f = m.onBeforeCompile; let v = WEIGH.get(f); if (v === undefined) { v = !/<project_vertex>/.test(String(f)); WEIGH.set(f, v); } return v; };

// ------------------------------------------------------------------------------------------------ candidates
// rec: a candidate mesh { o, inst, grp, c (world centre), r, orig, twin, ready, on (swapped in), seen, stamp }
// grp: a prop { node, k (0..1 fade), members, stamp, r }
const RECS = new WeakMap(), GRPS = new WeakMap();
let cand = [], swapped = new Set(), castT = -1e9, castC = new THREE.Vector3(), castScene = null, seenId = 0;
const warmQ = [];
let warmR = null, warmScene = null;
const _s = new THREE.Sphere(), _b = new THREE.Box3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4();
const NOCUT = /[?&]noseethru\b/.test(location.search); // (debug and the perf comparison: nothing fades)

export const OPT_ST = { on: !/[?&]opt164=0\b/.test(location.search) }; // (perf164 off: every bound measured again at every rebuild; tests turn it off live)
const sameM = (a, b) => { if (!a) return false; for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false; return true; };
const putB = (a, g) => { const S = g.boundingSphere, B = g.boundingBox; a[0] = S.center.x; a[1] = S.center.y; a[2] = S.center.z; a[3] = S.radius; a[4] = B.min.x; a[5] = B.min.y; a[6] = B.min.z; a[7] = B.max.x; a[8] = B.max.y; a[9] = B.max.z; };
const sameB = (a, g) => { const S = g.boundingSphere, B = g.boundingBox; return !!B && a[0] === S.center.x && a[1] === S.center.y && a[2] === S.center.z && a[3] === S.radius && a[4] === B.min.x && a[5] === B.min.y && a[6] === B.min.z && a[7] === B.max.x && a[8] === B.max.y && a[9] === B.max.z; };
// (perf164 FAR: mesh -> { g (geometry), s (its sphere), mw (world matrix), c, r (world sphere of its own geometry; its children are
// walked on their own) } as taken at the last rebuild that measured it)
const FAR = new WeakMap();
const sameS = (a, S) => a[0] === S.center.x && a[1] === S.center.y && a[2] === S.center.z && a[3] === S.radius;
function keepFar(o, geo) {
  let F = FAR.get(o); if (!F) FAR.set(o, F = { g: null, s: new Float64Array(4), mw: new Float64Array(16), c: new THREE.Vector3(), r: 0 });
  const S = geo.boundingSphere; F.g = geo; F.s[0] = S.center.x; F.s[1] = S.center.y; F.s[2] = S.center.z; F.s[3] = S.radius;
  F.mw.set(o.matrixWorld.elements); F.c.copy(_s.center); F.r = _s.radius;
}
function groupNode(o, scene) { let a = o; while (a.parent && a.parent.parent && a.parent.parent !== scene) a = a.parent; return a; }
// (a cave sign is a target, not an occluder; a rig that rigbatch.js merges is a character, whose parts must keep their own
// materials: walk() carries that down as "owned")

// one node of the rebuild: a candidate occluder or not (owned: inside a cave sign or a character rig)
function consider(o, owned, scene, hero, nodes) {
  if (!o.isMesh || o.isSkinnedMesh || o.userData.outline || o.userData.fx || o.userData.terrain || o.userData.farland) return;
  if (owned && !o.isInstancedMesh) return;
  // perf164: a still plain mesh last seen too far (its world matrix and its geometry's sphere as they were) is too far again,
  // without its materials looked at or its bounds taken again (the far ones are most of a rebuild's meshes)
  const F = OPT_ST.on && !o.isInstancedMesh ? FAR.get(o) : null, g0 = o.geometry;
  if (F && F.g === g0 && g0.boundingSphere && sameS(F.s, g0.boundingSphere) && sameM(F.mw, o.matrixWorld.elements) && F.c.distanceTo(hero) - F.r > 55) return;
  let rec = RECS.get(o); const mt = rec?.on ? rec.orig : o.material, arr = Array.isArray(mt); // (a faded mesh is judged by its own material)
  if (arr ? !mt.length || !mt.every(okMat) : !okMat(mt)) return;
  const inst = !!o.isInstancedMesh, geo = o.geometry; if (!geo?.attributes?.position) return;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  // perf164: a plain mesh that has not moved and kept its geometry (a town's houses, walls, trees: nearly every candidate)
  // keeps the bounds and the size test of the last rebuild; three's own sums only when its world matrix or its bounds change
  const fresh = !inst && rec && rec.mg === geo && OPT_ST.on && !o.children.length && sameM(rec.mw, o.matrixWorld.elements) && sameB(rec.gb, geo);
  if (fresh) { _s.center.copy(rec.c); _s.radius = rec.r; }
  else {
    if (inst) { if (!o.count || (arr ? !mt.every(weighable) : !weighable(mt))) return; if (!o.boundingSphere) o.computeBoundingSphere(); _s.copy(o.boundingSphere); }
    else _s.copy(geo.boundingSphere);
    _s.applyMatrix4(o.matrixWorld);
  }
  if (!inst && OPT_ST.on && !fresh) keepFar(o, geo);
  if (_s.center.distanceTo(hero) - _s.radius > 55 || _s.radius >= 1000) return; // (no prop is a kilometre wide: the far land, the far sea)
  if (!rec) { rec = { o, inst, grp: null, c: new THREE.Vector3(), r: 0, orig: null, twin: null, twinOf: null, ready: false, queued: false, sig: '', on: false, seen: 0, stamp: -1e9, big: true, local: false, mw: null, mg: null, gb: null, bb: null }; RECS.set(o, rec); }
  rec.c.copy(_s.center); rec.r = _s.radius; rec.seen = seenId;
  if (inst) {
    // (bushes, tufts, pebbles: only a tree or a boulder, about a metre across or more, can hide anyone)
    _m.fromArray(o.instanceMatrix.array, 0); rec.big = _m.getMaxScaleOnAxis() * geo.boundingSphere.radius >= .9;
  } else {
    // (a floor, a step, a paving stone: flat and low, never the thing in the way; they still fade with their prop)
    if (!fresh) {
      if (!rec.mw) { rec.mw = new Float64Array(16); rec.gb = new Float64Array(10); }
      rec.mw.set(o.matrixWorld.elements); // (the matrix the sphere above was taken with)
      _b.setFromObject(o); rec.big = _s.radius >= .45 && !(_b.max.y - _b.min.y < .45 && Math.max(_b.max.x - _b.min.x, _b.max.z - _b.min.z) > 2);
      (rec.bb ||= new THREE.Box3()); _s.getBoundingBox(rec.bb);
      // kept only for a mesh with no children (setFromObject measures them too) whose world matrix setFromObject did not
      // bring up to date (then the sphere and the box were taken with the same matrix), with its geometry's bounds as they are
      rec.mg = !o.children.length && sameM(rec.mw, o.matrixWorld.elements) && geo.boundingBox ? geo : null; if (rec.mg) putB(rec.gb, geo);
    }
    const nd = groupNode(o, scene); let L = nodes.get(nd); if (!L) nodes.set(nd, L = { list: [], box: new THREE.Box3() });
    L.list.push(rec); L.box.union(rec.bb); // (by bounds: a sanctuary baked per material has all its centres in the middle)
  }
  building.push(rec);
}
function walk(o, owned, scene, hero, nodes) {
  walked++;
  if (o.visible === false) return;
  if (!owned && o.userData.rb) {
    // Perf (perf3 07.11, F3 "1%" 24-96 ms with 300-450 monsters): a batched character's ~90 nodes are never candidates
    // unless one is an instanced mesh (consider: owned), and no rig holds one. The rebuild walked every one of them twice a
    // second (31k nodes with 350 monsters: ~20 ms of one frame). A rig's subtree is now walked only when it has an instanced
    // mesh inside, re-checked for one every 20th rebuild (staggered by id, so each rebuild looks inside a twentieth of the rigs).
    const u = o.userData;
    if (u.stInst === undefined || (seenId + o.id) % 20 === 0) u.stInst = hasInst(o);
    if (!u.stInst) { consider(o, true, scene, hero, nodes); return; }
  }
  owned = owned || !!(o.userData.seeThru || o.userData.rb);
  consider(o, owned, scene, hero, nodes);
  const ch = o.children; for (let i = 0; i < ch.length; i++) walk(ch[i], owned, scene, hero, nodes);
}
function hasInst(o) { if (o.isInstancedMesh) return true; const ch = o.children; for (let i = 0; i < ch.length; i++) if (hasInst(ch[i])) return true; return false; }
// perfmd166 item 8 (Roy 14.11, 160 FPS): the twice-a-second rebuild walked the whole scene in one frame (a ~2 ms spike on
// his PC every 500 ms, 40-60 ms here). It is spread now: begun (rebuildStart), the scene's top-level children are walked a
// slice a frame (rebuildStep, about SLICE nodes), and the new candidates take over when the last slice is done
// (rebuildEnd); until then the last rebuild's serve, as they did for the 500 ms before. A forced rebuild, a new scene or the
// hero 5 m on from where the last one began still rebuilds all at once, as before. ?opt166=0: all at once always.
const SLICE = 1200;
let building = [], walked = 0, pend = null;
function rebuildStart(scene, hero) {
  castT = performance.now(); castC.copy(hero); castScene = scene; seenId++;
  building = [];
  pend = { scene, kids: scene.children.slice(), i: 0, nodes: new Map(), hero: castC.clone() }; // prop node -> its plain meshes
}
// (GPU pass, 04.11: a walk of its own, not traverseVisible with a closure: inside a character rig (rigbatch) or a cave sign
// only an instanced mesh can be a candidate, so the ~100 nodes of each monster cost one property check, not the full test.
// With 120 monsters about her this rebuild was ~13% of the main thread's busy time.)
function rebuildStep(budget) {
  const P = pend; walked = 0;
  if (P.scene.visible === false) P.i = P.kids.length;
  while (P.i < P.kids.length && walked < budget) { const c = P.kids[P.i++]; if (c.parent === P.scene) walk(c, false, P.scene, P.hero, P.nodes); }
  if (P.i >= P.kids.length) rebuildEnd();
}
function rebuild(scene, hero) { rebuildStart(scene, hero); rebuildStep(Infinity); }
function rebuildEnd() {
  const { nodes, hero } = pend; pend = null;
  cand = building; building = [];
  // a prop is the group below the world feature (all of a house's materials); one too wide to be a thing (a whole town built
  // as one root, a baked sanctuary) fades mesh by mesh, and a mesh too big to fade as a whole fades alone (locally)
  for (const [nd, L] of nodes) {
    const wide = L.box.getSize(_v).length() > 60;
    for (const rec of L.list) {
      rec.local = wide && rec.r > LOCAL; const key = wide ? rec.o : nd; let G = GRPS.get(key); if (!G) GRPS.set(key, G = { k: 0, members: [], stamp: -1e9, seen: 0 });
      if (G.seen !== seenId) { G.seen = seenId; G.members = []; }
      G.members.push(rec); rec.grp = G;
    }
  }
  // swapped meshes that left (an unloaded chunk) go back to their own material
  for (const rec of [...swapped]) if (rec.seen !== seenId) restore(rec);
  // the twins of what is near are compiled in the background before they are first needed
  for (const rec of cand) if (!rec.ready && !rec.queued && rec.big && rec.c.distanceTo(hero) - rec.r < 32) queueWarm(rec);
}

// what decides a twin's program (so what has to be compiled once): material kind and switches, the geometry kind of an instanced one
const sigOf = (m, rec) => [m.type, m.vertexColors ? 1 : 0, m.map ? 1 : 0, m.alphaMap ? 1 : 0, m.normalMap ? 1 : 0, m.emissiveMap ? 1 : 0, m.gradientMap ? 1 : 0, m.side, m.flatShading ? 1 : 0, m.fog ? 1 : 0,
  m.defines ? JSON.stringify(m.defines) : '', m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ? '' : String(m.onBeforeCompile).length, m.customProgramCacheKey?.() || '',
  rec.inst ? rec.o.geometry.uuid + (rec.o.instanceColor ? 'c' : '') : (rec.o.geometry.attributes.color ? 'c' : '') + (rec.o.geometry.attributes.uv ? 'u' : ''), rec.o.receiveShadow ? 's' : '', rec.local ? 'L' : ''].join('|');
const sigs = (rec, orig) => Array.isArray(orig) ? orig.map((m) => sigOf(m, rec)).join('&') : sigOf(orig, rec);
function twinsFor(rec) {
  const o = rec.o, orig = rec.on ? rec.orig : o.material; if (rec.twin && rec.twinOf === orig && rec.twinL === rec.local) return rec.twin;
  if (rec.on && rec.twin && rec.twinL !== rec.local) restore(rec); // (its kind changed while faded: the old twin goes first)
  rec.twinOf = orig; rec.orig = orig; rec.twinL = rec.local;
  rec.twin = Array.isArray(orig) ? orig.map((m) => mkTwin(m, rec.inst, o.geometry, rec.local)) : mkTwin(orig, rec.inst, o.geometry, rec.local);
  const sg = sigs(rec, orig); if (sg !== rec.sig) { rec.sig = sg; rec.ready = false; rec.queued = false; }
  return rec.twin;
}
// a twin's program is compiled in the background before its first use (compileAsync on a stand-in of the same kind); one
// compile serves every twin of the same signature; what is wanted now goes to the front
const WARM = new Map(); // signature -> { done, waiters }
function queueWarm(rec, urgent) {
  const orig = rec.on ? rec.orig : rec.o.material; twinsFor(rec);
  const E = WARM.get(rec.sig);
  if (E?.done) { rec.ready = true; rec.queued = false; return; }
  if (E) { if (!E.waiters.includes(rec)) E.waiters.push(rec); rec.queued = true; if (urgent) { const i = warmQ.findIndex((q) => q.sig === rec.sig); if (i > 0) warmQ.unshift(...warmQ.splice(i, 1)); } return; }
  void orig; WARM.set(rec.sig, { done: false, waiters: [rec] }); rec.queued = true; urgent ? warmQ.unshift(rec) : warmQ.push(rec);
}
function pumpWarm() {
  if (!warmR) return;
  for (let k = 0; k < 2 && warmQ.length; k++) {
    const rec = warmQ.shift(), o = rec.o, E = WARM.get(rec.sig);
    if (!o.parent || !E || E.done) { if (E && !E.done) { WARM.delete(rec.sig); for (const w of E.waiters) w.queued = false; } continue; }
    const tw = twinsFor(rec);
    let proxy;
    if (rec.inst) { proxy = new THREE.InstancedMesh(o.geometry, tw, 1); proxy.setMatrixAt(0, _m.identity()); if (o.instanceColor) proxy.setColorAt(0, new THREE.Color()); }
    else proxy = new THREE.Mesh(o.geometry, tw);
    proxy.receiveShadow = o.receiveShadow; proxy.castShadow = o.castShadow;
    const holder = new THREE.Group(); holder.add(proxy);
    const done = () => { E.done = true; for (const w of E.waiters) { w.ready = true; w.queued = false; } E.waiters.length = 0; };
    try { warmR.renderer.compileAsync(holder, warmR.camera, warmScene).then(done, done); } catch (e) { done(); }
  }
}
function swap(rec) {
  const o = rec.o, tw = twinsFor(rec); if (!rec.ready) { queueWarm(rec, true); return false; }
  if (!rec.on) { rec.on = true; o.material = tw; swapped.add(rec); o.userData.stGhost = true; }
  return true;
}
function restore(rec) {
  if (rec.on) { rec.on = false; if (rec.o.material === rec.twin) rec.o.material = rec.orig; rec.o.userData.stGhost = false; }
  swapped.delete(rec);
}
const setOp = (rec, op) => { const t = rec.twin; if (Array.isArray(t)) for (const m of t) m.opacity = op; else t.opacity = op; };

// ------------------------------------------------------------------------------------------------ per frame
const rc = new THREE.Raycaster(), _hit = [], _dir = new THREE.Vector3(), _a = new THREE.Vector3(), _cp = new THREE.Vector3(), _rt = new THREE.Vector3();
let frameNo = 0, exactT = 0, lastNow = 0, count = 0, ghosts = 0, tcount = 0;
const activeG = new Set();
function segDist2(a, b, c) { // squared distance from point c to the segment a-b
  _a.subVectors(b, a); const l = _a.lengthSq(); let t = l > 0 ? _w.subVectors(c, a).dot(_a) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return _w.copy(a).addScaledVector(_a, t).sub(c).lengthSq();
}

// the frame's targets: [{ x, y, z (world, the point to keep in view), rx, ry (metres: how wide and tall it is), m (metres in
// front of the point that may be faded) }]; called once a frame after the camera is final, before the render
export function setSeeThru(R, targets, scene, force) {
  installed || installSeeThru();
  warmR = R; warmScene = scene;
  const now = performance.now(), dt = Math.min(.1, Math.max(0, (now - (lastNow || now)) / 1000)); lastNow = now;
  const cam = R.camera.position;
  let n = 0, ns = 0;
  for (const T of NOCUT ? [] : targets) {
    if (n >= N) break; n++;
    const rad = Math.max(.3, Math.min(T.rx, 1.2) * .5), dys = n === 1 ? [-.6, 0, .7] : [0];
    for (const dy of dys) { if (ns >= NS) break; P[ns * 4] = T.x; P[ns * 4 + 1] = T.y + dy; P[ns * 4 + 2] = T.z; P[ns * 4 + 3] = rad; ns++; }
  }
  W[0] = ns; W[1] = GHOST; W[2] = .25; tcount = n;
  if (!n) { release(); return; }
  _hero(targets[0]);
  if (force || scene !== castScene || castC.distanceToSquared(_cp) > 25 || (!OPT166.on && now - castT > 500)) rebuild(scene, _cp);
  else if (pend) rebuildStep(SLICE);
  else if (now - castT > 500) { rebuildStart(scene, _cp); rebuildStep(SLICE); }
  frameNo++;
  const exact = force || now - exactT >= 45, S = now / 1000; if (exact) exactT = now; // (the rays at most every 45 ms)
  _rt.set(1, 0, 0).applyQuaternion(R.camera.quaternion); _rt.y = 0; _rt.normalize();
  for (const rec of cand) {
    if (!rec.big) continue;
    let near = false;
    for (let i = 0; i < n; i++) { // the line camera -> a target passes within the candidate's bounds (and its far end is not before it)
      const T = targets[i]; _v.set(T.x, T.y, T.z);
      const reach = rec.r + 1.5; if (segDist2(cam, _v, rec.c) < reach * reach && rec.c.distanceToSquared(cam) < _v.distanceToSquared(cam) + rec.r * rec.r) { near = true; break; }
    }
    if (!near) continue;
    if (rec.inst) { rec.stamp = S; continue; }
    if (!exact) continue;
    for (let i = 0; i < n && rec.stamp !== S; i++) if (hits(rec, targets[i], i, cam)) { rec.stamp = S; if (rec.grp) rec.grp.stamp = S; }
  }
  // the fades
  for (const rec of cand) if (rec.grp && rec.grp.stamp > S - HOLD) activeG.add(rec.grp);
  ghosts = 0;
  for (const G of activeG) {
    const want = G.stamp > S - HOLD ? 1 : 0;
    G.k = Math.min(1, Math.max(0, G.k + (want ? dt / FADE_IN : -dt / FADE_OUT)));
    if (G.k <= 0 && !want) { activeG.delete(G); for (const rec of G.members) restore(rec); continue; }
    const e = G.k * G.k * (3 - 2 * G.k), op = 1 - e * (1 - GHOST);
    for (const rec of G.members) { if (!rec.o.parent) continue; if (swap(rec)) setOp(rec, op); }
    ghosts++;
  }
  for (const rec of cand) {
    if (!rec.inst) continue;
    const want = rec.stamp > S - HOLD * 1.7;
    if (want) { if (swap(rec)) { setOp(rec, 1); ghosts++; } } else if (rec.on) restore(rec);
  }
  pumpWarm();
}
function _hero(T) { _cp.set(T.x, T.y, T.z); }
function hits(rec, T, i, cam) {
  const o = rec.o, ry = T.ry;
  if (i === 0) { // Roy 04.12: the hero hides her cover only when it hides at least 70% of her, counted from her feet up (a boat under her,
    // a low fence she stands at: no fade). HERO_K rays at even heights feet -> head; the cover must hold the lower HERO_NEED of them in a row
    for (let j = 0; j < HERO_K; j++) {
      _v.set(T.x, T.y - ry * .5 + ry * (j + .5) / HERO_K, T.z);
      _dir.subVectors(_v, cam); const L = _dir.length(); if (L < 1) return false; _dir.divideScalar(L);
      rc.set(cam, _dir); rc.near = 0; rc.far = L - .12;
      if (!rayHitsMesh(rc, o)) return false; // (the lower part is open: she shows)
      if (j + 1 >= HERO_NEED) return true;
    }
    return true;
  }
  const lat = Math.max(.25, T.rx * .5);
  for (let j = 0; j < 6; j++) {
    _v.set(T.x, T.y + (j === 1 ? ry * .45 : j === 2 ? -ry * .3 : j === 5 ? -ry * .5 : 0), T.z);
    if (j === 3 || j === 4) _v.addScaledVector(_rt, j === 3 ? lat : -lat);
    _dir.subVectors(_v, cam); const L = _dir.length(); if (L < 1) continue; _dir.divideScalar(L);
    rc.set(cam, _dir); rc.near = 0; rc.far = L - .12;
    if (rayHitsMesh(rc, o)) return true; // (perf158: three's answer through a grid of the mesh's triangles, rayfast.js)
  }
  return false;
}
function release() { for (const G of [...activeG]) { activeG.delete(G); G.k = 0; } for (const rec of [...swapped]) restore(rec); ghosts = 0; }
export const seeThruCount = () => tcount;
export const seeThruGhosts = () => ghosts;
// (tests and the perf comparison: jump every fade to its end)
export function seeThruSettle() { for (const G of activeG) G.k = G.stamp > performance.now() / 1000 - HOLD ? 1 : 0; }

// the game's targets: the hero, and the cave signs near her (sign groups carry userData.seeThru = { y, rx, ry } in their own
// units, scaled by the group's scale; signs: species/signs.js, online/bosscaves.js)
const TL = [], POOL = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, rx: 1, ry: 1, m: .6 }));
export function seeThruFrame(g, R, signGroups, force) {
  const p = g.player; TL.length = 0;
  if (p?.pos && !p.dead) { const T = POOL[0]; T.x = p.pos.x; T.y = p.pos.y + 1; T.z = p.pos.z; T.rx = .9; T.ry = 1.5; T.m = .6; TL.push(T); }
  if (p?.pos && signGroups) {
    for (const gr of signGroups) {
      const u = gr.userData.seeThru; if (!u || !gr.visible || TL.length >= N) continue;
      const dx = gr.position.x - p.pos.x, dz = gr.position.z - p.pos.z; if (dx * dx + dz * dz > 1600) continue;
      const k = gr.scale.x, T = POOL[TL.length]; T.x = gr.position.x; T.y = gr.position.y + u.y * k; T.z = gr.position.z; T.rx = u.rx * k; T.ry = u.ry * k; T.m = .5 * k; TL.push(T);
    }
  }
  setSeeThru(R, TL, g.scene, force);
}

installSeeThru();
// (tests and debugging: what is faded now)
export const seeThruList = () => [...swapped].map((r) => ({ inst: r.inst, o: r.o, k: r.grp?.k ?? 1, op: Array.isArray(r.twin) ? r.twin[0].opacity : r.twin.opacity }));
export const seeThruCands = () => cand; // (perf166: a spread rebuild finds what a whole one does)
export const seeThruDebug = () => ({ pend: !!pend, walked, cand: cand.length, big: cand.filter((r) => r.big).length, ready: cand.filter((r) => r.ready).length, warmQ: warmQ.length, active: activeG.size, cast: castT, tcount, hits: cand.filter((r) => r.stamp > performance.now() / 1000 - .5).length });
