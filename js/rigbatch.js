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
import { outlineMat, renderHooks, OPT166, pxTwin } from './render.js';
import { freeUnused } from './gpufree.js';
import { thawTree } from './freeze.js';
import { viewBegin } from './viewcull.js';
import { visBegin, visSees, visStale } from './animvis.js';
import { stillDirty } from './stillgroups.js'; // perfmd166 items 2, 3: still top-level groups unwalked, and hidden when unseen

const OFF = typeof location !== 'undefined' && /[?&]nobatch\b/.test(location.search);
// first merges per frame (sync): at most this many ms of them a frame, the rest wait (?rbnobudget: no limit, to compare)
export const FIRST = { on: !(typeof location !== 'undefined' && /[?&]rbnobudget\b/.test(location.search)), ms: 3, spent: 0, waited: 0 };
export const FLASHB = { on: !(typeof location !== 'undefined' && /[?&]norbflash\b/.test(location.search)) }; // perf86: ?norbflash, a white blink drawn part by part as before (to compare)
// opt2811 (Roy 28.11: "optimize the game to the max"): her faint white glow when hit (entities.js Player.flashBody) used to swap
// every part's material for an emissive copy and back, so every hit re-merged her bones ("part changed") and after a few hits in
// a row her parts were left to draw by themselves ("part flips": ~500 draws). Now the merged parts keep their materials and the
// merged meshes draw in an emissive twin of their own material (glowOn: the same emissive white x the glow's strength, no
// emissive map, the same program); the parts not merged swap as before. ?norbglow: as before (to compare)
export const GLOWB = { on: !(typeof location !== 'undefined' && /[?&]norbglow\b/.test(location.search)) };
export const PATCH = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]rbpatch=0\b/.test(location.search)), n: 0 }; // perfmd166 1a: RigBatch.patchIndex
export const RBFAST = { on: !(typeof location !== 'undefined' && /[?&]norbfast\b/.test(location.search)) }; // (perf-online: ?norbfast, the old full check of every node every frame, to compare)
export const SCENE1 = { on: !(typeof location !== 'undefined' && /[?&]rbscene=0\b/.test(location.search)) }; // stutter2711: rigs of another scene left out of the view (see the pre hook)
const WATCH = 12; // frames a new rig is watched before it is batched
const FLIP_MAX = 6, FLIP_WIN = 90; // a part that changes more than this often in this many frames draws by itself
const batches = new Set();
export const ST = { builds: 0, full: 0, buildMs: 0, syncMs: 0, atlases: 0, atlasBuilds: 0, why: {} }; // (tools/perf-probe.js)
const why = (k) => { ST.why[k] = (ST.why[k] || 0) + 1; lastWhy = k; };
// anim168: rebuilds of merged rigs (a merge redone: parts added/removed, a pivot found moving, a part changed), per kind of rig
// (root.userData.rbKind when its maker names it, else its node count) and reason, for the owner benchmark: REBUILDS.by
// {"<kind>|<reason>": [count, ms, the last node's path]}; reset it by hand (REBUILDS.reset())
let lastWhy = '', lastNode = null;
export const REBUILDS = { n: 0, ms: 0, by: {}, reset() { this.n = 0; this.ms = 0; this.by = {}; } };
const rebuilt = (b, ms) => { const k = (b.root.userData.rbKind || 'n' + b.sn.length) + '|' + lastWhy, e = REBUILDS.by[k] ||= [0, 0, '']; e[0]++; e[1] += ms; REBUILDS.n++; REBUILDS.ms += ms; if (lastNode) e[2] = nodePath(lastNode, b.root); lastNode = null; };
const nodePath = (o, root) => { let s = ''; for (let a = o, n = 0; a && a !== root && n < 4; a = a.parent, n++) s = (a.name || a.type) + (s ? '/' + s : ''); return s; }; // (the last node a rebuild was for: REBUILDS.by[k][2])
// anim168: a rig's watch (which pivots move) counts the frames it was actually checked, not the frames since it was made: a
// rig made out of view (a monster spawned behind the camera, held unposed by animvis.js) used to come into view with its
// watch spent and nothing learned, merged as if nothing moved, then merged again the next frame as its legs moved (~9 ms
// each on the test machine: two hitches). ?opt168=0: frames since it was made, as before
const LEARN = new Map(); // (anim168: the tree's signature -> the indices of the nodes seen moving: RigBatch.learnIn)
const LEARNG = new Map(); // (perfmd166 1a: a worn gear piece's name and subtree shape -> its nodes seen moving, by index from it)
const WATCH_L = 2; // (anim168: the watch of a rig whose kind was watched in full before)
const sigOf = (sn) => { let sig = sn.length + '|'; for (let i = 0; i < sn.length; i++) { const o = sn[i]; sig += (o.isMesh ? 'm' : 'g') + o.children.length + (o.name ? o.name.length : 0) + ','; } return sig; };
export const WATCH168 = { on: !(typeof location !== 'undefined' && /[?&]opt168=0\b/.test(location.search)) };
let frameNo = 0, rafN = 0, synced = -1;
if (typeof requestAnimationFrame !== 'undefined') { const tick = () => { rafN++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); } // (one check per frame, however many renders it makes)

// the merged hulls' material: the outline's own shader and uniforms (render.js sets its width every frame), casting its
// shadow from the front faces like every other part (a back-side material would cast from its back faces)
let HULL = null;
const HULL_VS = `#include <common>
#include <skinning_pars_vertex>
uniform float px;
attribute float lift;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.);
  vec3 n = normalize(normalMatrix * objectNormal);
  mv.xyz += n * px * -mv.z;
  mv.xyz -= normalize(mv.xyz) * lift;
  gl_Position = projectionMatrix * mv;
}`;
// the shadow pass's depth material for the merged (skinned) meshes: three's own is one material for every caster, built
// skinned or not by the object it draws, so with merged characters among still props it was rebuilt (its program looked
// up again) at every switch between the two, dozens of times a frame; this one stays skinned. The same settings as three's
// (RGBA depth packing); a cut-out material (alphaTest) keeps three's own, which copies the cut-out per material
let SKIN_DEPTH = null;
// the depth-only shadow meshes' materials (never drawn in the view): only their facing matters, the face three's shadow
// pass draws for the parts they stand in for (its default: a material's back faces, or both for a two-sided one)
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const SHADOW_MATS = {};
const shadowMat = (side) => SHADOW_MATS[side] || (SHADOW_MATS[side] = Object.defineProperty(new THREE.MeshBasicMaterial({ shadowSide: side }), '__rbShared', { value: true }));
const skinDepth = () => SKIN_DEPTH || (SKIN_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
// likewise a character's own material drawn on a merged (skinned) mesh: when the same material still drew a plain mesh
// somewhere (a part left by itself, a rig not merged yet, a prop) three rebuilt its program state at every switch. The
// merged mesh gets a twin of it (Object.create, as render.js pxTwin does): it reads every setting of the material itself,
// so a change to the material shows at once (its version too, both ways), but three keeps the twin's program apart
const skinTwins = new WeakMap(); let twinIds = 2e6;
function skinTwin(m) {
  let t = skinTwins.get(m);
  if (!t) { t = Object.create(m); Object.defineProperties(t, { id: { value: twinIds++ }, uuid: { value: THREE.MathUtils.generateUUID() }, version: { get: () => m.version, set: (v) => { m.version = v; } } }); t._listeners = {}; Object.defineProperty(t, '__rbShared', { value: true }); skinTwins.set(m, t); }
  return t;
}
// (opt2811 GLOWB) a merged mesh's material with her glow on: every setting read from that material (its version too), with the
// flash copy's emissive (entities.js flashMat: white, its strength set each frame, no emissive map)
const glowTwins = new WeakMap();
function glowTwin(m) {
  let t = glowTwins.get(m);
  if (!t) {
    t = Object.create(m); Object.defineProperties(t, { id: { value: twinIds++ }, uuid: { value: THREE.MathUtils.generateUUID() }, version: { get: () => m.version, set: (v) => { m.version = v; } } });
    t._listeners = {}; t.emissive = new THREE.Color(1, 1, 1); t.emissiveIntensity = 0; t.emissiveMap = null; glowTwins.set(m, t);
  }
  return t;
}
const hullMat = () => HULL || (HULL = Object.assign(new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: outlineMat.uniforms, vertexShader: HULL_VS, fragmentShader: outlineMat.fragmentShader }), { shadowSide: THREE.BackSide, __rbShared: true }));
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();
const MAT_ORB = THREE.Material.prototype.onBeforeRender, OBJ_ORB = THREE.Object3D.prototype.onBeforeRender;

// perf164 (Roy 14.11: "15-20 FPS ... in COMBAT"): lazy world matrices for the merged parts. A merged part (in sources) is
// never drawn by itself: the GPU puts its piece where its bone is. Yet three worked out its matrix and world matrix every
// frame (with ~40 monsters about, some 6,000 such parts and outline hulls a frame). Now a merged part's world matrix is a
// LazyMat: the scene's update only marks it out of date, and it is worked out (three's own sum: its parent's world
// matrix times its own matrix, the matrix from its position, rotation and scale) the moment anything reads it: a raycast,
// a hover test, getWorldPosition, a held weapon's or an effect's place, three itself when the rig is drawn part by part.
// So every read sees what three would have given; only reads that never come cost nothing. ?opt164=0: three's own way.
const LAZY = { on: !(typeof location !== 'undefined' && /[?&]opt164=0\b/.test(location.search)), parts: 0 };
const MUL = THREE.Matrix4.prototype.multiplyMatrices, CPY = THREE.Matrix4.prototype.copy;
class LazyMat extends THREE.Matrix4 {
  constructor(node) { super(); this.stale = false; this.lazyOn = false; this.node = node; }
  get elements() { if (this.stale) this.fresh(); return this._e; }
  set elements(v) { this._e = v; }
  fresh() {
    this.stale = false; const o = this.node, p = o.parent;
    if (o.matrixAutoUpdate) o.updateMatrix();
    if (p) MUL.call(this, p.matrixWorld, o.matrix); else CPY.call(this, o.matrix);
    o.matrixWorldNeedsUpdate = false;
    const ch = o.children; for (let i = 0; i < ch.length; i++) { const m = ch[i].matrixWorld; if (m.lazyOn) m.stale = true; } // (its hulls follow it)
  }
}
// a lazy part's updateMatrixWorld: out of date, worked out when read (a part no longer lazy: three's own)
function lazyUMW(force) {
  const mw = this.matrixWorld;
  if (!mw.lazyOn || this.matrixWorldAutoUpdate !== true) return OBJ_UMW0.call(this, force);
  mw.stale = true;
  const ch = this.children; for (let i = 0; i < ch.length; i++) ch[i].updateMatrixWorld(true);
}
const OBJ_UMW0 = THREE.Object3D.prototype.updateMatrixWorld;
function lazyOn(o) {
  if (o.matrixWorldAutoUpdate !== true) return false;
  let m = o.matrixWorld;
  if (!(m instanceof LazyMat)) { const L = new LazyMat(o); L.elements = m.elements; o.matrixWorld = L; m = L; } // (the same numbers, the same array)
  if (o.updateMatrixWorld !== lazyUMW) o.updateMatrixWorld = lazyUMW;
  if (!m.lazyOn) { m.lazyOn = true; LAZY.parts++; } m.stale = true; return true;
}
function lazyOff(o) { const m = o.matrixWorld; if (!(m instanceof LazyMat) || !m.lazyOn) return; if (m.stale) m.fresh(); m.lazyOn = false; LAZY.parts--; }
const ALL168 = { on: !(typeof location !== 'undefined' && /[?&]opt168=0\b/.test(location.search)) }; // (anim168: syncLazy, every node of a merged rig)
export const setLazyAll = (on) => { ALL168.on = !!on; for (const b of batches) b.syncLazy(); }; // (tests: the same frame both ways)
export const lazyStats = () => ({ on: LAZY.on, parts: LAZY.parts }); // (tests)
export const setLazyWorld = (on) => { LAZY.on = !!on; for (const b of batches) b.syncLazy(); }; // (tests: the same frame both ways)

// FXCUT (towns2, Roy 26.11: FPS drops in the masters' towns): an effect part (userData.fx) is never merged, as effects flash and
// come and go; but a quiver's fletchings are cut-out cards made with the effects' maker (pxgods.js quad) that only hang there:
// eight draws on the archer outfitter (Teucer) in every view of the archer town. A part its maker marks userData.rbFx is
// merged like any other part (its own material, or the atlas as a cut-out: CUTPOOL). ?fxcut=0: drawn by itself, as before
export const FXCUT = { on: !(typeof location !== 'undefined' && /[?&]fxcut=0\b/.test(location.search)) };
// a part that can be merged at all (its kind, not its state)
function mergeable(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.outline || o.userData.rbProxy) return false;
  if ((o.userData.fx && !(FXCUT.on && o.userData.rbFx)) || (o.userData.cloth && !CLOTH.on) || o.userData.dynamic || o.userData.noBatch || o.onBeforeRender !== OBJ_ORB || o.customDepthMaterial) return false;
  const g = o.geometry;
  if (!g?.attributes?.position || g.morphAttributes?.position || g.attributes.tangent || g.drawRange.count !== Infinity || g.drawRange.start) return false;
  const ms = Array.isArray(o.material) ? o.material : [o.material];
  for (const m of ms) if (!m || m.transparent || m.isShaderMaterial || m.onBeforeRender !== MAT_ORB || m.wireframe) return false;
  if (Array.isArray(o.material) && !g.groups.length) return false;
  for (const c of o.children) if (c.userData.outline ? !(c.isMesh && c.material === outlineMat && c.geometry === g && !c.children.length) : !KIDS.on) return false;
  return true;
}
// perfmd166 1c (Roy 14.11, many players in one place: a player's merged full rig still drew 35-70 calls): two kinds of part
// were never merged. Cloth (models.js robes and their hems: userData.cloth), as its vertices move; they are merged now and
// patched in place when they move (RigBatch.patch). And a part with parts of its own hung on it (a mesh with children:
// ~12 a player, each a draw and its outline another), as hiding it for the draw hid its children too; it is merged now and
// hidden for the draw by its layers (it and its outline only: three still walks into its children), see show().
// ?rbcloth=0 / ?rbkids=0 (or ?opt166=0): as before
export const CLOTH = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]rbcloth=0\b/.test(location.search)) };
export const KIDS = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]rbkids=0\b/.test(location.search)) };
const hasHull = (o) => o.children.some((c) => c.userData.outline);
// plain coloured materials (no texture, no vertex colours) that differ only in their colour merge into one, the colour
// moving into the vertices: a shared copy with vertex colours and a white base stands in for all of them
const BOC = THREE.Material.prototype.onBeforeCompile;
const canTint = (m) => m.onBeforeCompile === BOC && (m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial) && !m.map && !m.vertexColors && !m.alphaMap && !m.lightMap && !m.normalMap && !m.bumpMap && !m.emissiveMap && !m.aoMap && !m.envMap;
const tintSig = (m) => [m.type, m.side, m.gradientMap?.id ?? '', m.emissive?.getHex() ?? '', m.emissiveIntensity, m.opacity, m.flatShading, m.fog, m.depthTest, m.depthWrite, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.alphaTest, m.blending, m.colorWrite, m.toneMapped, !!m.pxv, Object.keys(m.defines || {}).sort().join('+')].join(',');
// (with the atlas a plain colour joins the textured parts of its look too: it reads a white texel of the atlas)
const matKey = (m, g, atl) => (canTint(m) ? (atl && g.attributes.normal ? 'a:' : 't:') + tintSig(m) : atl && canAtlas(m, g) ? 'a:' + tintSig(m) : 'm:' + m.id);
const TINTS = new Map();
const ATLS = new Map(); // (perfmd166 item 2: the shared atlases, by their textures)
// perfmd166 increment 5 (a) (coordinator 15.11: the towns under 100 draws): rigs of different textures (a town's folk: each
// look its own textures) each had a shared atlas of their own, so their merged meshes drew one pool per atlas (the warrior
// town: 22 pool draws, every one a white-based vertex-coloured copy of the same look). Now such rigs put their textures on a
// shared page (PAGE_W x PAGE_H, shelves, filled as rigs come; a texture as it is painted is put once): every rig on the page
// wears the page's materials, so the pools are one per look (toon ramp, emissive...), not one per set of textures. The
// shader reads a texel by its integer rectangle (texelFetch: rbAtlas above), so where a texture sits on the page changes
// nothing it shows: the same texels, the same picture. A page is let go with its last rig; a set of textures that does
// not fit an empty page keeps its own atlas as before. ?rbpage=0 (or ?opt166=0).
export const RBPAGE = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]rbpage=0\b/.test(location.search)), pages: 0, puts: 0, uploads: 0 };
const PAGE_W = 1024, PAGE_H = 1024;
// gpufix (Roy 19.11, his PC only: the hero all black, monsters and townsfolk unseen): the atlases' canvases (a page, a rig's
// own atlas) are kept in memory, not on the graphics card (willReadFrequently: Chromium's software canvas). A canvas this
// big is otherwise put on the card, where a driver reset or the card's memory running short wipes it blank (and the
// characters drawn from it go black), and the game copies it card to card into WebGL. Same pixels, the same one upload
// per change. ?rbgpucanvas: as before (to compare)
const CPU2D = typeof location !== 'undefined' && /[?&]rbgpucanvas\b/.test(location.search) ? undefined : { willReadFrequently: true };
const PAGES = [];
export const rbPageDebug = () => PAGES.map((P) => ({ refs: P.refs, keys: P.byKey.size, fill: +(P.used / (P.W * P.H)).toFixed(2), top: P.cur.top, shelves: P.cur.sh.length }));
function pageItems(texs, list) { // ([index, key]) -> the strips to put, tallest first
  const out = [];
  for (const [i, k] of list) { const t = texs[i], im = t.image; let sw = 0; for (let L = 0; L <= lastMip(t); L++) sw += Math.max(1, im.width >> L); out.push({ i, k, t, w: im.width, h: im.height, sw }); }
  return out.sort((a, b) => b.h - a.h || b.sw - a.sw || a.i - b.i);
}
function pageFit(P, items) { // where each strip would go on the page's shelves (null: they don't all fit): the first shelf
  // tall enough (and not over twice as tall) with room, else a new shelf on top
  const sh = P.cur.sh.map((x) => x.slice()); let top = P.cur.top; const at = [];
  for (const e of items) {
    if (e.sw > P.W) return null;
    let f = sh.find((x) => x[1] >= e.h && x[1] <= e.h * 2 + 2 && x[2] + e.sw <= P.W);
    if (!f) { if (top + e.h > P.H) return null; f = [top, e.h, 0]; sh.push(f); top += e.h; }
    at.push([e, f[2], f[0]]); f[2] += e.sw;
  }
  return { at, cur: { sh, top } };
}
function pageNew() {
  const c = document.createElement('canvas'); c.width = PAGE_W; c.height = PAGE_H; const cx = c.getContext('2d', CPU2D); cx.imageSmoothingEnabled = false;
  const tex = new THREE.Texture(c);
  tex.generateMipmaps = false; tex.flipY = false; tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.colorSpace = THREE.NoColorSpace; tex.name = 'rbpage'; tex.needsUpdate = true;
  const P = { page: true, tex, cx, W: PAGE_W, H: PAGE_H, cur: { sh: [], top: 0 }, byKey: new Map(), used: 0, refs: 0, mats: new Map() };
  PAGES.push(P); RBPAGE.pages = PAGES.length; ST.atlases++;
  return P;
}
function pagePut(P, fit) {
  for (const [e, x, y] of fit.at) {
    P.byKey.set(e.k, [x, y, e.w, e.h, e.t.source.version]); P.used += e.w * e.h; RBPAGE.puts++;
    for (let L = 0, ox = 0; L <= lastMip(e.t); ox += Math.max(1, e.w >> L), L++) putLevel(P.cx, L ? e.t.mipmaps[L] : e.t.image, x + ox, y);
  }
  P.cur = fit.cur;
  if (fit.at.length) { P.tex.needsUpdate = true; RBPAGE.uploads++; } // (sent once at the next draw, however many rigs came this frame)
}
function tintMat(m) {
  const k = tintSig(m); let t = TINTS.get(k);
  if (!t) {
    t = m.clone(); t.color.set(1, 1, 1); t.vertexColors = true; t.defines = Object.assign({}, m.defines);
    if (m.pxv) Object.defineProperty(t, 'pxv', { value: true }); // (render.js pxRig: already the pixel-shaded twin)
    Object.defineProperty(t, '__rbShared', { value: true }); // (RBPOOL: one material for every rig)
    TINTS.set(k, t);
  }
  return t;
}
// (Perf, Roy 03.11: these run for every mesh of every rig every frame: numbers from the colour's channels, no hex strings, no arrays made)
const cnum = (c) => (c ? c.r * 7.1 + c.g * 131.3 + c.b * 1031.7 : 0);
// anim168: a material's three numbers (colour, emissive, maps) worked out once a frame for all the parts that wear it (a
// rig's few hundred parts share a few dozen materials), not once per part: the same numbers, so the same answers
const SIG1 = { on: !(typeof location !== 'undefined' && /[?&]opt168=0\b/.test(location.search)) };
function msig(m) { if (m.__rbF !== frameNo) { m.__rbF = frameNo; m.__rbC = cnum(m.color); m.__rbE = cnum(m.emissive); m.__rbT = t1(m); } return m; }
const mC = (m) => (m ? (SIG1.on ? msig(m).__rbC : cnum(m.color)) : 0), mE = (m) => (m ? (SIG1.on ? msig(m).__rbE : cnum(m.emissive)) : 0);
const colSig = (o) => { const m = o.material; if (!Array.isArray(m)) return mC(m); let h = 0; for (let i = 0; i < m.length; i++) h = h * 31 + mC(m[i]); return h; };
const emSig = (o) => { const m = o.material; if (!Array.isArray(m)) return mE(m); let h = 0; for (let i = 0; i < m.length; i++) h = h * 31 + mE(m[i]); return h; };

// The atlas (Roy 2.11, "60-100 FPS on a strong PC"). Merged, a rig still drew once per pixel-art texture: ~40 calls a
// monster, ~63 for Val, ~8 a villager. So a textured toon material is merged like a plain colour: the parts whose
// materials differ only in their map (and colour) draw as one, the rig's textures packed into one atlas (a texture of its
// own per rig). Each vertex carries its texture's place in the atlas (atlasRect: x, y, width, height in texels) and how it
// is sampled (atlasMip: its last mip level, and which ways it clamps instead of repeating); the uv keeps the texture's own
// repeat and offset baked in. The material's shader (atlasCompile) then does by hand what the GPU does for the original
// texture: the mip level from the uv's screen-space derivatives (NEAREST_MIPMAP_NEAREST: the nearest level, no blend),
// the texel by floor(uv * size) wrapped or clamped inside the texture's own rectangle, read with texelFetch. So repeats
// don't bleed into the neighbours, a seam of the repeat picks no wrong mip (the derivatives are taken before wrapping) and
// the hand-made mips (pxart.js paHalf: flat palette colours far off) are the ones shown. The atlas is one level: each
// texture is a strip of its own mips side by side (level 0, then 1, 2...), the strips packed on shelves (no padding to
// powers of two: Val's ~0.9 MB, a monster's ~0.3). Plain colours join their look's atlas group too, on a white texel.
// Same-frame renders with and without the atlas match pixel for pixel on the characters (tools/perf.mjs ABATLAS=1).
// Only nearest-filtered canvas textures with their own mip chain (or none) go in; anything else (a cut-out material,
// a DataTexture) keeps its own material as before. ?noatlas turns it off (to compare); setRigAtlas(false) does it live.
const ATLAS_OFF = typeof location !== 'undefined' && /[?&]noatlas\b/.test(location.search);
let atlasOn = !ATLAS_OFF;
const ATLAS_MAX = 2048; // a rig whose textures need more stays as it was (one draw per texture)
const drawable = (im) => !!im && im.width > 0 && im.height > 0 && ((typeof HTMLCanvasElement !== 'undefined' && im instanceof HTMLCanvasElement) || (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement && im.complete) || (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) || (typeof OffscreenCanvas !== 'undefined' && im instanceof OffscreenCanvas));
const lastMip = (t) => (t.minFilter === THREE.NearestFilter ? 0 : t.mipmaps.length - 1);
// perfmd166 1c (Roy 14.11, many players in one place): worn gear's textures are DataTextures (pixels in an array, rows
// from the bottom: flipY off), which the atlas did not take: each one stayed a draw of its own, 20-40 of a player's ~40
// merged draws. They go in now, their rows turned over so they sit in the atlas as a canvas texture does, when they are
// opaque (a canvas keeps colours premultiplied: under a see-through texel they would not come back the same), with their
// own mips of the same kind or none. ?rbdatatex=0 (or ?opt166=0): as before
export const DATAT = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]rbdatatex=0\b/.test(location.search)) };
let dataOk = true; // (the rig being merged takes DataTextures into its atlas: RigBatch.noData)
const dataIm = (im) => !!im && !!im.data && (im.data instanceof Uint8Array || im.data instanceof Uint8ClampedArray) && im.width > 0 && im.height > 0 && im.data.length >= im.width * im.height * 4;
const OPAQ = new WeakMap(); // (image data -> every texel opaque, worked out once per array and version)
const opaque = (t, im) => { const k = t.source.version, c = OPAQ.get(im.data); if (c && c[0] === k) return c[1]; const d = im.data; let ok = true; for (let i = 3; i < im.width * im.height * 4; i += 4) if (d[i] !== 255) { ok = false; break; } OPAQ.set(im.data, [k, ok]); return ok; };
function atlasData(t) {
  if (!DATAT.on || !dataOk || t.flipY || t.premultiplyAlpha || t.magFilter !== THREE.NearestFilter || t.channel !== 0 || t.colorSpace !== THREE.NoColorSpace || t.format !== THREE.RGBAFormat || t.type !== THREE.UnsignedByteType || t.unpackAlignment > 4) return false;
  if ((t.wrapS !== THREE.RepeatWrapping && t.wrapS !== THREE.ClampToEdgeWrapping) || (t.wrapT !== THREE.RepeatWrapping && t.wrapT !== THREE.ClampToEdgeWrapping)) return false;
  const im = t.image; if (!dataIm(im) || im.width > 512 || im.height > 512 || !opaque(t, im)) return false;
  if (t.minFilter === THREE.NearestFilter) return true;
  const mm = t.mipmaps; if (t.minFilter !== THREE.NearestMipmapNearestFilter || !mm?.length || t.generateMipmaps) return false;
  for (let L = 0; L < mm.length; L++) { const q = mm[L]; if (!dataIm(q) || q.width !== Math.max(1, im.width >> L) || q.height !== Math.max(1, im.height >> L) || !opaque(t, q)) return false; }
  return true;
}
// (one level of a texture onto the atlas's canvas: an image as it is, a DataTexture's rows turned over)
function putLevel(cx, im, x, y) {
  if (!dataIm(im)) { cx.drawImage(im, x, y); return; }
  const w = im.width, h = im.height, a = new Uint8ClampedArray(w * h * 4), d = im.data;
  for (let r = 0; r < h; r++) a.set(d.subarray((h - 1 - r) * w * 4, (h - r) * w * 4), r * w * 4);
  cx.putImageData(new ImageData(a, w, h), x, y);
}
function atlasTex(t) {
  if (t?.isDataTexture && !t.isRenderTargetTexture) return atlasData(t);
  if (!t?.isTexture || t.isRenderTargetTexture || t.isDataTexture || t.isCompressedTexture || t.isVideoTexture || t.isCubeTexture || t.isFramebufferTexture || t.isDepthTexture) return false;
  if (t.magFilter !== THREE.NearestFilter || t.channel !== 0 || !t.flipY || t.premultiplyAlpha || t.colorSpace !== THREE.NoColorSpace || t.format !== THREE.RGBAFormat || t.type !== THREE.UnsignedByteType) return false;
  if ((t.wrapS !== THREE.RepeatWrapping && t.wrapS !== THREE.ClampToEdgeWrapping) || (t.wrapT !== THREE.RepeatWrapping && t.wrapT !== THREE.ClampToEdgeWrapping)) return false;
  const im = t.image; if (!drawable(im) || im.width > 512 || im.height > 512) return false;
  if (t.minFilter === THREE.NearestFilter) return true;
  // its own mips, each half the one above (three's generated mips are box-filtered: not the same pixels)
  const mm = t.mipmaps; if (t.minFilter !== THREE.NearestMipmapNearestFilter || !mm?.length || t.generateMipmaps) return false;
  for (let L = 0; L < mm.length; L++) { const q = mm[L]; if (!drawable(q) || q.width !== Math.max(1, im.width >> L) || q.height !== Math.max(1, im.height >> L)) return false; }
  return true;
}
// towns2 (Roy 26.11, the job masters' towns at 100 draws): a cut-out material (alphaTest: a hem band, a ragged edge) kept
// its own material, so each one in view was a draw of its own in the view and another in the shadow map (a town square:
// 4-7 and 2-4). It joins its look's atlas group when every texel of its texture, at every mip level, is fully opaque or
// fully clear (checked once per texture as painted): a clear texel is thrown away by the cut-out whatever its colour and
// an opaque one keeps its colour through the atlas's canvas exactly, so the same pixels are drawn. Its shadow is cut the
// same way by a depth material that reads the atlas as the view does (cutDepth). ?cutpool=0: as before
export const CUTPOOL = { on: !(typeof location !== 'undefined' && /[?&]cutpool=0\b/.test(location.search)) };
const CUT_OK = new WeakMap(); // (a texture's image -> [version, every texel's alpha 0 or 255])
let cutCx = null;
function hardAlpha(im) {
  let d = null;
  try {
    const own = (typeof HTMLCanvasElement !== 'undefined' && im instanceof HTMLCanvasElement) || (typeof OffscreenCanvas !== 'undefined' && im instanceof OffscreenCanvas) ? im.getContext('2d') : null;
    if (own) d = own.getImageData(0, 0, im.width, im.height).data;
    else {
      if (!cutCx) { const c = document.createElement('canvas'); c.width = c.height = 512; cutCx = c.getContext('2d', { willReadFrequently: true }); }
      cutCx.clearRect(0, 0, im.width, im.height); cutCx.drawImage(im, 0, 0); d = cutCx.getImageData(0, 0, im.width, im.height).data;
    }
  } catch { return false; }
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 0 && d[i] !== 255) return false;
  return true;
}
function cutOk(m) {
  if (!CUTPOOL.on || m.transparent || m.alphaTest >= 1 || m.opacity !== 1) return false;
  const t = m.map, im = t.image; if (t.isDataTexture || !im) return false;
  const k = t.source.version, c = CUT_OK.get(im); if (c && c[0] === k) return c[1];
  let ok = hardAlpha(im);
  if (ok && t.minFilter !== THREE.NearestFilter) for (let L = 1; L < t.mipmaps.length && ok; L++) ok = hardAlpha(t.mipmaps[L]);
  CUT_OK.set(im, [k, ok]);
  return ok;
}
// the shadow of an atlas group of cut-outs: three copies the drawn material's map and cut-out onto the depth material,
// here the atlas, so it reads it the same way (one per atlas material: three sets these per draw, not per frame)
class CutDepth extends THREE.MeshDepthMaterial {
  constructor(p) { super(p); this.depthPacking = THREE.RGBADepthPacking; this.defines = { RB_ATLAS: '' }; this.onBeforeCompile = atlasCompile; this.customProgramCacheKey = cutKey; this.name = 'rbcutdepth'; }
}
const cutKey = () => 'rbatlasD1';
const canAtlas = (m, g) => m.onBeforeCompile === BOC && (m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial) && !!m.map && !m.vertexColors && !m.alphaMap && !m.lightMap && !m.normalMap && !m.bumpMap && !m.emissiveMap && !m.aoMap && !m.envMap && !m.specularMap && !m.displacementMap && !m.alphaToCoverage && g.attributes.uv?.itemSize === 2 && !!g.attributes.normal && atlasTex(m.map) && (!(m.alphaTest > 0) || cutOk(m));
let WHITE = null; // (the atlas's white texel, for the plain colours)
const white = () => { if (!WHITE) { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1, 1); WHITE = new THREE.Texture(c); WHITE.magFilter = WHITE.minFilter = THREE.NearestFilter; WHITE.generateMipmaps = false; } return WHITE; };
const texKey = (t) => t.source.uuid + '|' + lastMip(t);
// a part's maps as one number (the snapshot): a map swapped, repainted, moved or wrapped otherwise re-merges its bone
const t1 = (m) => { const t = m?.map; if (!t) return 0; return t.id * 1009 + (t.version + t.source.version) * 7919 + t.offset.x * 31.7 + t.offset.y * 37.3 + t.repeat.x * 41.1 + t.repeat.y * 43.9 + t.rotation * 47.3 + t.wrapS * 3 + t.wrapT * 5 + t.minFilter * 11; };
const mT = (m) => (m && SIG1.on ? msig(m).__rbT : t1(m));
function texSig(o) { const ms = o.material; if (!Array.isArray(ms)) return mT(ms); let h = 0; for (let i = 0; i < ms.length; i++) h = h * 31 + mT(ms[i]); return h; }
const ATLAS_VS = ['#include <common>', `#include <common>
attribute vec4 atlasRect;
attribute vec2 atlasMip;
flat varying vec4 vAtR;
flat varying vec2 vAtM;`, '#include <uv_vertex>', `#include <uv_vertex>
	vAtR = atlasRect; vAtM = atlasMip;`];
const ATLAS_FS = ['#include <map_pars_fragment>', `#include <map_pars_fragment>
flat varying vec4 vAtR;
flat varying vec2 vAtM;
int rbWrap( int i, int n, bool cl ) {
	if ( cl ) return clamp( i, 0, n - 1 );
	int q = i - n * int( floor( float( i ) / float( n ) ) );
	return q < 0 ? q + n : ( q >= n ? q - n : q );
}
vec4 rbAtlas( vec2 uv ) {
	ivec4 r = ivec4( vAtR + .5 );
	int maxL = int( vAtM.x + .5 ), wb = int( vAtM.y + .5 );
	vec2 dx = dFdx( uv ) * vec2( r.zw ), dy = dFdy( uv ) * vec2( r.zw );
	float rho2 = max( max( dot( dx, dx ), dot( dy, dy ) ), 1e-12 );
	int L = clamp( int( floor( .5 * log2( rho2 ) + .5 ) ), 0, maxL );
	ivec2 s = max( r.zw >> L, ivec2( 1 ) );
	ivec2 t = ivec2( floor( uv * vec2( s ) ) );
	t.x = rbWrap( t.x, s.x, ( wb & 1 ) != 0 );
	t.y = rbWrap( t.y, s.y, ( wb & 2 ) != 0 );
	int ox = 0;
	for ( int i = 0; i < 12; i ++ ) { if ( i >= L ) break; ox += max( r.z >> i, 1 ); }
	return texelFetch( map, ivec2( r.x + ox + t.x, r.y + s.y - 1 - t.y ), 0 );
}`, '#include <map_fragment>', `#ifdef USE_MAP
	vec4 sampledDiffuseColor = rbAtlas( vMapUv );
	diffuseColor *= sampledDiffuseColor;
#endif`];
function atlasCompile(sh) {
  for (let i = 0; i < ATLAS_VS.length; i += 2) sh.vertexShader = sh.vertexShader.replace(ATLAS_VS[i], ATLAS_VS[i + 1]);
  for (let i = 0; i < ATLAS_FS.length; i += 2) sh.fragmentShader = sh.fragmentShader.replace(ATLAS_FS[i], ATLAS_FS[i + 1]);
}
const atlasKey = () => 'rbatlas1';
const attrSig = (g) => Object.keys(g.attributes).sort().map((k) => `${k}:${g.attributes[k].itemSize}`).join(',');

// (anim168: the batch's own copies (rbProxy) only ever hang under a batched rig's root, userData.rb: any other node's children are
// counted without looking at each one, which read every child and its userData for every node every frame)
export const SYNC168 = { on: !(typeof location !== 'undefined' && /[?&]opt168=0\b/.test(location.search)) };
const kids = (o) => { const ch = o.children; if (SYNC168.on && (!ch.length || !o.userData.rb)) return ch.length; let n = 0; for (let i = 0; i < ch.length; i++) if (!ch[i].userData.rbProxy) n++; return n; }; // (an index loop: no iterator made, per node per frame)
// the state of a node the batch relies on, as one array; changed() compares and refreshes it
// (a snapshot is one array of a fixed length, filled in index order, so it stays one compact array kind)
// body76 (Roy 10.11: "I equipped another weapon and the one I had stayed floating in the air forever"): s[25] is the node's
// parent. A weapon swapped for one held the same way takes one child off the hand and puts one on, so no child count
// changed: the batch kept the old weapon (merged, or as a bone of its own, frozen where it was) and never watched the new
// one. A part that changed parents (or left the rig) now counts as parts added or removed: the rig is merged anew
const newSnap = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null];
function snap(o, s = newSnap()) {
  const p = o.position, q = o.quaternion, k = o.scale;
  s[0] = p.x; s[1] = p.y; s[2] = p.z; s[3] = q.x; s[4] = q.y; s[5] = q.z; s[6] = q.w; s[7] = k.x; s[8] = k.y; s[9] = k.z;
  s[10] = o.visible; s[11] = o.layers.mask; s[12] = kids(o); s[21] = o.matrixAutoUpdate; s[25] = o.parent;
  if (o.isMesh) { s[13] = o.material; s[14] = o.geometry; s[15] = o.geometry?.attributes.position?.version; s[16] = o.castShadow; s[17] = o.receiveShadow; s[18] = o.renderOrder; s[19] = o.frustumCulled; s[20] = o.customDepthMaterial; s[22] = colSig(o); s[23] = emSig(o); s[24] = texSig(o); }
  return s;
}
// 0 nothing, 1 transform, 2 anything else (visibility, material...), 3 both; 4: its children changed (parts added or taken off)
function changed(o, s) {
  const p = o.position, q = o.quaternion, k = o.scale;
  let r = 0;
  if (s[0] !== p.x || s[1] !== p.y || s[2] !== p.z || s[3] !== q.x || s[4] !== q.y || s[5] !== q.z || s[6] !== q.w || s[7] !== k.x || s[8] !== k.y || s[9] !== k.z) r |= 1;
  const kn = kids(o), k4 = s[12] !== kn || s[25] !== o.parent ? 4 : 0;
  if (s[10] !== o.visible || s[11] !== o.layers.mask || k4 || s[21] !== o.matrixAutoUpdate) r |= 2;
  else if (o.isMesh && (s[13] !== o.material || s[14] !== o.geometry || s[15] !== o.geometry?.attributes.position?.version || s[16] !== o.castShadow || s[17] !== o.receiveShadow || s[18] !== o.renderOrder || s[19] !== o.frustumCulled || s[20] !== o.customDepthMaterial || s[22] !== colSig(o) || s[23] !== emSig(o) || s[24] !== texSig(o))) r |= 2;
  if (r) snap(o, s);
  return r | k4;
}
// anim168: a still node's check (changed() with nothing changed: the commonest answer, ~300 times a frame for a hero) read
// from one flat array of numbers per rig (FN a node, in the order the check walks) and the references beside it, instead
// of each node's own snapshot array: the same values compared (true/false as 1/0), so the same answer; anything that
// differs (or a node that is itself a merged rig's root, or a part without a position attribute) goes to changed() as before
// and its flat copy is filled again. ?opt168=0: changed() every time
export const SNAP168 = { on: SYNC168.on };
// (tests/anim168.mjs: every "unchanged" also asked of changed() itself; bad counts the times it disagreed)
export const CHECK168 = { on: false, n: 0, bad: 0 };
const kidsAll = (o) => { const ch = o.children; let n = 0; for (let i = 0; i < ch.length; i++) if (!ch[i].userData.rbProxy) n++; return n; }; // (the count without the shortcut)
function check0(o, s) { CHECK168.n++; const p = o.position, q = o.quaternion, k = o.scale;
  const same = s[0] === p.x && s[1] === p.y && s[2] === p.z && s[3] === q.x && s[4] === q.y && s[5] === q.z && s[6] === q.w && s[7] === k.x && s[8] === k.y && s[9] === k.z && s[10] === o.visible && s[11] === o.layers.mask && s[12] === kidsAll(o) && s[21] === o.matrixAutoUpdate && s[25] === o.parent
    && (!o.isMesh || (s[13] === o.material && s[14] === o.geometry && s[15] === o.geometry?.attributes.position?.version && s[16] === o.castShadow && s[17] === o.receiveShadow && s[18] === o.renderOrder && s[19] === o.frustumCulled && s[20] === o.customDepthMaterial && s[22] === colSig(o) && s[23] === emSig(o) && s[24] === texSig(o)));
  if (!same) CHECK168.bad++; return !same; }
const FN = 22;
function fill0(o, F, R, i) {
  const j = i * FN, p = o.position, q = o.quaternion, k = o.scale;
  F[j] = p.x; F[j + 1] = p.y; F[j + 2] = p.z; F[j + 3] = q.x; F[j + 4] = q.y; F[j + 5] = q.z; F[j + 6] = q.w; F[j + 7] = k.x; F[j + 8] = k.y; F[j + 9] = k.z;
  F[j + 10] = o.visible ? 1 : 0; F[j + 11] = o.layers.mask; F[j + 12] = o.userData.rb ? -1 : o.children.length; F[j + 13] = o.matrixAutoUpdate ? 1 : 0; R[i * 5] = o.parent;
  if (o.isMesh) {
    const g = o.geometry, v = g?.attributes.position?.version;
    R[i * 5 + 1] = o.material; R[i * 5 + 2] = g; R[i * 5 + 3] = o.customDepthMaterial;
    F[j + 14] = v === undefined ? NaN : v; F[j + 15] = o.castShadow ? 1 : 0; F[j + 16] = o.receiveShadow ? 1 : 0; F[j + 17] = o.renderOrder; F[j + 18] = o.frustumCulled ? 1 : 0;
    F[j + 19] = colSig(o); F[j + 20] = emSig(o); F[j + 21] = texSig(o);
  }
}
function same0(o, F, R, i) {
  const j = i * FN, p = o.position, q = o.quaternion, k = o.scale;
  if (F[j] !== p.x || F[j + 1] !== p.y || F[j + 2] !== p.z || F[j + 3] !== q.x || F[j + 4] !== q.y || F[j + 5] !== q.z || F[j + 6] !== q.w || F[j + 7] !== k.x || F[j + 8] !== k.y || F[j + 9] !== k.z) return false;
  if (F[j + 10] !== (o.visible ? 1 : 0) || F[j + 11] !== o.layers.mask || F[j + 12] !== o.children.length || F[j + 13] !== (o.matrixAutoUpdate ? 1 : 0) || R[i * 5] !== o.parent) return false;
  if (!o.isMesh) return true;
  const g = o.geometry;
  return R[i * 5 + 1] === o.material && R[i * 5 + 2] === g && R[i * 5 + 3] === o.customDepthMaterial && F[j + 14] === g?.attributes.position?.version && F[j + 15] === (o.castShadow ? 1 : 0) && F[j + 16] === (o.receiveShadow ? 1 : 0)
    && F[j + 17] === o.renderOrder && F[j + 18] === (o.frustumCulled ? 1 : 0) && F[j + 19] === colSig(o) && F[j + 20] === emSig(o) && F[j + 21] === texSig(o);
}
// Perf (perf-online 05.11): the same check without the transform, for a node whose own movement the batch follows anyway
// (a bone, the root, a part left to draw by itself): their transforms change every frame, and the full check above then
// took a new snapshot of every one of them every frame (with the colour, emissive and texture sums). What the batch acts on
// for them is only this (sync: a bone shown/hidden or its material changed, parts added or taken off), so the result is the
// same; their snapshot's transform is simply not kept current (the batch never reads it for them; collect() renews all).
// kidsOnly: the root and parts left to draw by themselves, where only a change in the children counts
function changedNT(o, s, kidsOnly) {
  const kn = kids(o), k4 = s[12] !== kn || s[25] !== o.parent ? 4 : 0;
  let r = 0;
  if (kidsOnly) r = k4 ? 2 : 0;
  else if (s[10] !== o.visible || s[11] !== o.layers.mask || k4 || s[21] !== o.matrixAutoUpdate) r = 2;
  else if (o.isMesh && (s[13] !== o.material || s[14] !== o.geometry || s[15] !== o.geometry?.attributes.position?.version || s[16] !== o.castShadow || s[17] !== o.receiveShadow || s[18] !== o.renderOrder || s[19] !== o.frustumCulled || s[20] !== o.customDepthMaterial || s[22] !== colSig(o) || s[23] !== emSig(o) || s[24] !== texSig(o))) r = 2;
  if (r) snap(o, s);
  return r | k4;
}

// pieces of one source mesh in its anchor's space: [{material, geo, start, count, M, det}] (one per geometry group)
function pieces(o, M) {
  const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count, det = M.determinant();
  if (!Array.isArray(o.material)) return [{ material: o.material, g, start: 0, count: n, M, det, src: o }];
  return g.groups.map((gr) => ({ material: o.material[gr.materialIndex], g, start: gr.start, count: Math.min(gr.count, n - gr.start), M, det, src: o })).filter((p) => p.material && p.count > 0);
}
// one geometry from pieces (all with the same attribute layout), in the anchor's space, as plain triangles
// (atl: the rig's batch, for an atlas group: the uv in the texture's own transform, the colour in the vertices, and per
// vertex its texture's index in the rig's list and how it is sampled; assemble turns the index into its atlas rectangle)
function mergePieces(list, tint, bare, atl) {
  const g0 = list[0].g, names = atl ? ['position', 'normal', 'uv'] : tint || bare ? ['position', 'normal'] : Object.keys(g0.attributes).filter((k) => k !== 'bend'); // (a plain colour reads no uv; a hull, positions and normals)
  let n = 0; for (const p of list) n += p.count;
  const IS = { position: 3, normal: 3, uv: 2 }, out = {}; for (const k of names) out[k] = new Float32Array(n * (atl ? IS[k] : g0.attributes[k].itemSize));
  const cl = (tint || atl) && !bare ? new Float32Array(n * 3) : null;
  const ax = atl ? new Float32Array(n) : null, am = atl ? new Float32Array(n * 2) : null;
  const bw = list.some((p) => p.g.attributes.bend) ? new Float32Array(n) : null; // (a wrist's share of the bone above: see joinParts)
  const lf = bare && list.some((p) => p.g.attributes.lift) ? new Float32Array(n) : null; // (a hull's per-vertex push out: HULL_VS)
  let w = 0; const spans = [];
  for (const p of list) {
    const idx = p.g.index, nm = _n.getNormalMatrix(p.M), flip = p.det < 0;
    spans.push({ p, w0: w, flip }); // (perfmd166: where each piece's vertices lie, for an in-place patch: patchPiece)
    let te = null, ti = 0, tl = 0, tw = 0;
    if (atl) {
      const t = p.material.map;
      if (!t) { ti = atl.texIndex(white()); tw = 3; } // a plain colour: uv 0, the white texel
      else { if (t.matrixAutoUpdate) t.updateMatrix(); te = t.matrix.elements; ti = atl.texIndex(t); tl = lastMip(t); tw = (t.wrapS === THREE.ClampToEdgeWrapping ? 1 : 0) | (t.wrapT === THREE.ClampToEdgeWrapping ? 2 : 0); }
    }
    for (let i = 0; i < p.count; i++) {
      // with a mirroring transform the triangle's 2nd and 3rd corners swap, so it still faces out
      let j = p.start + i; if (flip) { const c = i % 3; if (c === 1) j++; else if (c === 2) j--; }
      const v = idx ? idx.getX(j) : j;
      for (const k of names) {
        const a = p.g.attributes[k], d = out[k];
        if (atl && k === 'uv') { const o = w * 2; if (te) { const u = a.getX(v), t = a.getY(v); d[o] = te[0] * u + te[3] * t + te[6]; d[o + 1] = te[1] * u + te[4] * t + te[7]; } else d[o] = d[o + 1] = 0; continue; }
        const s = a.itemSize, o = w * s;
        if (k === 'position') { _v.fromBufferAttribute(a, v).applyMatrix4(p.M); d[o] = _v.x; d[o + 1] = _v.y; d[o + 2] = _v.z; }
        else if (k === 'normal') { _v.fromBufferAttribute(a, v).applyMatrix3(nm).normalize(); d[o] = _v.x; d[o + 1] = _v.y; d[o + 2] = _v.z; }
        else { d[o] = a.getX(v); if (s > 1) d[o + 1] = a.getY(v); if (s > 2) d[o + 2] = a.getZ(v); if (s > 3) d[o + 3] = a.getW(v); }
      }
      if (cl) { const c = p.material.color; cl[w * 3] = c.r; cl[w * 3 + 1] = c.g; cl[w * 3 + 2] = c.b; }
      if (bw && p.g.attributes.bend) bw[w] = p.g.attributes.bend.getX(v);
      if (lf && p.g.attributes.lift) lf[w] = p.g.attributes.lift.getX(v);
      if (ax) { ax[w] = ti; am[w * 2] = tl; am[w * 2 + 1] = tw; }
      w++;
    }
  }
  const geo = new THREE.BufferGeometry();
  for (const k of names) geo.setAttribute(k, new THREE.BufferAttribute(out[k], g0.attributes[k].itemSize));
  if (cl) geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  if (lf) geo.setAttribute('lift', new THREE.BufferAttribute(lf, 1));
  if (ax) { geo.setAttribute('atex', new THREE.BufferAttribute(ax, 1)); geo.setAttribute('atlasMip', new THREE.BufferAttribute(am, 2)); }
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  geo.userData.rb = true; geo.userData.spans = spans; if (bw) geo.userData.bend = bw;
  return geo;
}

// a still part's anchor sign: whether the chain from the anchor up to the root mirrors (a merged piece's corners swap
// once more then, since the merged mesh hangs on the root, not on the anchor)
function chainSign(a, root) { let s = 1; for (let x = a; x && x !== root; x = x.parent) { if (x.matrixAutoUpdate) x.updateMatrix(); if (x.matrix.determinant() < 0) s = -s; } return s; }
const I4 = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _rel = new THREE.Matrix4(), _sph = new THREE.Sphere();

class RigBatch {
  constructor(root) {
    this.root = root; this.born = frameNo; this.ready = false; this.seen = frameNo; this.watchN = 0;
    this.moving = new Set([root]); // anchors (bones): the root, pivots seen moving, parts that move themselves
    this.live = new Set(); // parts left to draw by themselves (they keep changing)
    this.flips = new Map(); // part -> frames it changed in (recent)
    // (Roy 16.11, weapons200: a live part went on drawing by itself for good, so a burst of quick swaps left a hero's hands 3 draws
    // more until the rig was rebuilt.) A live part is still checked each frame, its own state only (liveCb: no allocation, a
    // Map.set on a key it holds); FLIP_WIN quiet frames after its last change it is merged again (one full rebuild)
    this.liveAt = new Map(); this.quiet = false;
    this.liveCb = (o) => {
      const s = this.snaps.get(o);
      if (s && changedNT(o, s, false)) this.liveAt.set(o, frameNo);
      else if (frameNo - (this.liveAt.get(o) ?? frameNo) >= FLIP_WIN) { this.live.delete(o); this.flips.delete(o); this.liveAt.delete(o); this.quiet = true; }
    };
    this.snaps = new Map(); // node -> snapshot (every node under the root but the batch's own)
    this.sn = []; this.ss = []; // (the same, as two lists: the per-frame check walks these, no entry arrays made for a Map's for-of)
    this.cache = new Map(); // anchor -> { groups: Map(key -> {meta, geo, src}), hulls: Map(key -> {meta, geo}), sign }
    this.proxies = []; this.shadows = []; this.sources = new Set(); this.skeleton = null; // (shadows: the depth-only meshes, also in proxies)
    this.texs = []; this.texIdx = new Map(); this.atlas = null; this.amats = new Map(); this.noAtlas = false; // (the atlas: see atlasCompile)
    this.collect();
  }
  collect() {
    this.snaps.clear(); this.sn.length = 0; this.ss.length = 0; this.sk = null; this.F = null; this.P = null; // (sk: sync's per-node kinds, made again from these)
    const gr = this.gr = []; // (perfmd166 1a: each worn gear piece's subtree: [first index, node count], see learnIn)
    const walk = (o) => { const i = this.sn.length, s = snap(o); this.snaps.set(o, s); this.sn.push(o); this.ss.push(s); for (const c of o.children) if (!c.userData.rbProxy && !c.userData.outline) walk(c); if (i && o.name.startsWith('gear:')) gr.push([i, this.sn.length - i]); };
    walk(this.root);
  }
  // the nearest anchor above a node and the transform from it, or null when a still parent is hidden on the way. A part
  // that moves itself is its own anchor.
  anchorOf(o) {
    if (!o.visible) return null;
    if (this.moving.has(o)) return [o, new THREE.Matrix4()];
    if (o.matrixAutoUpdate) o.updateMatrix();
    const M = new THREE.Matrix4().copy(o.matrix); let a;
    for (a = o.parent; a && !this.moving.has(a) && !this.live.has(a); a = a.parent) {
      if (!a.visible) return null;
      if (a.matrixAutoUpdate) a.updateMatrix();
      M.premultiply(a.matrix);
    }
    return a ? [a, M] : null;
  }
  // (re)merge the parts under some anchors (a Set), or under all of them; then put the rig's merged meshes together again
  build(only) {
    const t0 = performance.now(); ST.builds++; if (!only) ST.full++;
    try { this.build0(only); this.put(); } finally { ST.buildMs += performance.now() - t0; }
  }
  // assemble, or when the rig's textures don't fit one atlas, everything merged again the old way (one draw per texture)
  put() {
    if (this.assemble()) { this.syncLazy(); this.patchIndex(); return; }
    if (DATAT.on && !this.noData) { // (1c: too big with the gear's DataTextures: the atlas without them, as before)
      this.noData = true; why('atlas too big with data textures'); this.freeAtlas();
      for (const a of [...this.cache.keys()]) this.dropAnchor(a);
      this.build0(); if (this.assemble()) { this.syncLazy(); this.patchIndex(); return; }
    }
    this.noAtlas = true; why('atlas too big'); this.freeAtlas();
    for (const a of [...this.cache.keys()]) this.dropAnchor(a);
    this.build0(); this.assemble(); this.syncLazy(); this.patchIndex();
  }
  // perfmd166 1a (Roy 14.11, a Steam release: many players in one place): a merged part whose geometry only changes its
  // vertices (a robe pushed out by the knees, models.js robe cloth: its position version up every few frames while she walks)
  // put the whole rig together again each time (anim168's crowd: 71-97 rebuilds per 40 frames with 100 players, ~3-9 ms
  // each here). Its vertices are now worked out again in place (the same sums as the merge: patchPiece) in the per-bone
  // merged geometry and in each merged mesh, hull and shadow mesh made from it, and only those ranges uploaded. Anything
  // else that changed with it (material, visibility, a new geometry...) still merges again as before. ?rbpatch=0 or
  // ?opt166=0: merged again, as before
  patchIndex() {
    this.P = null; if (!PATCH.on) return;
    const by = new Map(); // source mesh -> { v, list: [{ geo, w0, p, flip, out: [[joined geo, first vertex]] }] }
    const ent = new Map(); // per-bone merged geometry -> its spans' entries
    for (const rec of this.cache.values()) for (const M of [rec.groups, rec.hulls]) for (const e of M.values()) {
      const L = []; ent.set(e.geo, L);
      for (const sp of e.geo.userData.spans || []) {
        const o = sp.p.src; if (!o) continue;
        let B = by.get(o); if (!B) by.set(o, B = { v: o.geometry.attributes.position.version, list: [] });
        const x = { geo: e.geo, w0: sp.w0, p: sp.p, flip: sp.flip, out: [] }; B.list.push(x); L.push(x);
      }
    }
    for (const m of this.proxies) for (const [g, at] of m.geometry.userData.links || []) for (const x of ent.get(g) || []) x.out.push([m.geometry, at + x.w0]);
    // (and a part never merged, cloth among them (userData.cloth): its vertices moving changes nothing merged, yet it merged
    // its bone again, up to six times before it was left to itself; now it is only noted)
    let P = null;
    for (let i = 0; i < this.sn.length; i++) {
      const o = this.sn[i], B = by.get(o) || (o.isMesh && o.geometry?.attributes.position && !this.sources.has(o) && !mergeable(o) ? { v: o.geometry.attributes.position.version, list: null } : null);
      if (B) (P ||= new Array(this.sn.length).fill(null))[i] = B;
    }
    this.P = P;
  }
  // a merged part's new vertices put in place (true), or false when it cannot be (then it is merged again)
  patch(B, o) {
    const g = o.geometry, pos = g.attributes.position, nrm = g.attributes.normal;
    for (const x of B.list) if (x.p.g !== g) return false;
    for (const x of B.list) {
      const p = x.p, idx = g.index, nm = _n.getNormalMatrix(p.M), G = x.geo, gp = G.attributes.position.array, gn = G.attributes.normal?.array;
      for (let i = 0, w = x.w0; i < p.count; i++, w++) {
        let j = p.start + i; if (x.flip) { const c = i % 3; if (c === 1) j++; else if (c === 2) j--; }
        const v = idx ? idx.getX(j) : j;
        _v.fromBufferAttribute(pos, v).applyMatrix4(p.M); gp[w * 3] = _v.x; gp[w * 3 + 1] = _v.y; gp[w * 3 + 2] = _v.z;
        if (gn && nrm) { _v.fromBufferAttribute(nrm, v).applyMatrix3(nm).normalize(); gn[w * 3] = _v.x; gn[w * 3 + 1] = _v.y; gn[w * 3 + 2] = _v.z; }
      }
      for (const [J, at] of x.out) for (const k of ['position', 'normal']) {
        const src = G.attributes[k], dst = J.attributes[k]; if (!src || !dst) continue;
        dst.array.set(src.array.subarray(x.w0 * 3, (x.w0 + p.count) * 3), at * 3);
        dst.addUpdateRange(at * 3, p.count * 3); dst.needsUpdate = true;
        const q = J.userData.pl, pd = q?.P.geo?.attributes[k]; // (and its copy in the pool, RBPOOL)
        if (pd) { pd.array.set(src.array.subarray(x.w0 * 3, (x.w0 + p.count) * 3), (q.v0 + at) * 3); pd.addUpdateRange((q.v0 + at) * 3, p.count * 3); pd.needsUpdate = true; }
      }
    }
    B.v = pos.version; PATCH.n++;
    return true;
  }
  build0(only) {
    dataOk = !this.noData;
    const want = new Map(); // anchor -> [source, M][]
    for (const o of this.snaps.keys()) {
      if (o === this.root || this.live.has(o) || !mergeable(o)) continue;
      const am = this.anchorOf(o); if (!am) continue;
      if (only && !only.has(am[0])) continue;
      (want.get(am[0]) || want.set(am[0], []).get(am[0])).push([o, am[1]]);
    }
    for (const a of [...this.cache.keys()]) if (!only || only.has(a)) this.dropAnchor(a);
    for (const [a, list] of want) {
      const sign = chainSign(a, this.root), groups = new Map(), hulls = new Map();
      for (const [o, M] of list) {
        for (const p of pieces(o, M)) {
          const mk = matKey(p.material, o.geometry, atlasOn && !this.noAtlas), tint = mk[0] === 't', atl = mk[0] === 'a';
          // (a part with an outline hull casts its shadow through the merged hull, see below)
          const cast = o.castShadow && !hasHull(o);
          const k = `${mk}|${cast}|${o.receiveShadow}|${o.renderOrder}|${o.frustumCulled}|${o.layers.mask}|${tint ? 'pn' : atl ? 'pnu' : attrSig(o.geometry)}`;
          if (sign < 0) p.det = -p.det;
          const e = groups.get(k) || groups.set(k, { meta: { material: tint ? tintMat(p.material) : p.material, tint, atl, cast, rs: o.receiveShadow, ro: o.renderOrder, fc: o.frustumCulled, lm: o.layers.mask }, list: [], src: new Set() }).get(k);
          e.list.push(p); e.src.add(o);
        }
        // the outline hulls: one for the rig (two when some parts cast a shadow and some don't). The hull also casts the
        // shadow of the parts it outlines: the shadow pass draws its plain geometry (the push outwards is in the outline's
        // own vertex shader, which only the view runs), so the shadow is theirs exactly
        if (hasHull(o)) {
          const k = `${o.castShadow}|${o.layers.mask}`, e = hulls.get(k) || hulls.set(k, { meta: { cast: o.castShadow, lm: o.layers.mask }, list: [] }).get(k);
          const g = o.geometry; e.list.push({ material: null, g, start: 0, count: g.index ? g.index.count : g.attributes.position.count, M, det: M.determinant() * sign, src: o });
        }
      }
      const rec = { groups: new Map(), hulls: new Map(), sources: new Set(), bend: bendOf(a, list) };
      for (const [k, e] of groups) { rec.groups.set(k, { meta: e.meta, geo: mergePieces(e.list, e.meta.tint, false, e.meta.atl ? this : null), src: e.src }); for (const s of e.src) rec.sources.add(s); }
      for (const [k, e] of hulls) rec.hulls.set(k, { meta: e.meta, geo: mergePieces(e.list, false, true) });
      if (rec.sources.size) this.cache.set(a, rec);
    }
  }
  dropAnchor(a) { const rec = this.cache.get(a); if (!rec) return; for (const e of rec.groups.values()) e.geo.dispose(); for (const e of rec.hulls.values()) e.geo.dispose(); this.cache.delete(a); }
  // an anchor whose chain up to the root is all shown
  shownChain(a) { for (let x = a; x && x !== this.root; x = x.parent) if (!x.visible) return false; return true; }
  // the rig's merged meshes: per material (and shadow flags), the pieces of every shown anchor in one skinned mesh whose
  // bones are the anchors themselves, so the GPU puts each piece where its bone is this frame
  assemble() {
    this.dropProxies();
    const bones = [], inv = [], by = new Map(), hb = new Map(), root = this.root;
    for (const [a, rec] of this.cache) {
      if (!this.shownChain(a)) continue;
      const bi = bones.push(a) - 1; inv.push(new THREE.Matrix4());
      // a bending part (a wrist): the bone above once more, its vertices taken there as they lie with the anchor unturned
      const bj = rec.bend ? (inv.push(rec.bend.rest), bones.push(rec.bend.to) - 1) : -1;
      for (const s of rec.sources) this.sources.add(s); this.srcA = null;
      for (const [k, e] of rec.groups) { const q = by.get(k) || by.set(k, { meta: e.meta, parts: [], src: [] }).get(k); q.parts.push([bi, e.geo, bj]); q.src.push(e.src); }
      for (const [k, e] of rec.hulls) (hb.get(k) || hb.set(k, { meta: e.meta, parts: [] }).get(k)).parts.push([bi, e.geo, bj]);
    }
    if (!bones.length) return true;
    // the atlas: every texture the merged parts use (shown or not, so showing a part again needs no new atlas)
    let need = null;
    for (const rec of this.cache.values()) for (const e of rec.groups.values()) if (e.meta.atl) { const a = e.geo.attributes.atex.array; need ||= new Set(); for (let i = 0; i < a.length; i++) need.add(a[i]); }
    if (need && !this.ensureAtlas(need)) return false;
    this.skeleton = new THREE.Skeleton(bones, inv);
    // the bounds, in the root's space, from where each bone stands now (with room for the limbs to swing)
    root.updateWorldMatrix(true, false); _inv.copy(root.matrixWorld).invert();
    const sphere = (parts) => { const S = new THREE.Sphere(); S.makeEmpty(); for (const [bi, g] of parts) { bones[bi].updateWorldMatrix(true, false); _rel.multiplyMatrices(_inv, bones[bi].matrixWorld); _sph.copy(g.boundingSphere).applyMatrix4(_rel); S.union(_sph); } S.radius = S.radius * 1.15 + .5; return S; };
    const make = (meta, parts, mat, hull, src = null) => {
      const geo = joinParts(parts), m = new THREE.SkinnedMesh(geo, mat);
      if (meta.atl) this.atlasRects(geo);
      m.bind(this.skeleton, I4); m.boundingSphere = sphere(parts);
      m.castShadow = meta.cast; m.receiveShadow = hull ? false : meta.rs;
      if (!(mat.alphaTest > 0) && !mat.alphaToCoverage) m.customDepthMaterial = skinDepth(); // (perf: see skinDepth)
      else if (meta.atl && mat.__rbCut) m.customDepthMaterial = mat.__rbCut; // (towns2: see CUTPOOL)
      m.renderOrder = meta.ro || 0; m.frustumCulled = meta.fc ?? true;
      m.layers.mask = meta.lm; m.visible = false; m.raycast = () => {};
      m.userData.rbProxy = true; if (hull) m.userData.outline = true; else m.userData.rbSrc = src; m.name = hull ? 'rbhull' : 'rb';
      root.add(m); this.proxies.push(m);
    };
    // the shadow: in the shadow pass only depth counts, not the material, so everything of the rig that casts (the hulls,
    // which cast for the parts they outline, and the parts without one) goes into one depth-only mesh per facing and layer
    // mask: one shadow draw for the rig, where it was one per material. It is shown only while the shadow map is drawn
    // (see shadowWrap); the merged meshes it stands in for no longer cast. Cut-out materials (alphaTest) keep casting
    // themselves, through three's own depth material that copies the cut-out.
    const sh = new Map(), toShadow = (e, side, fc) => {
      const k = `${side}|${e.meta.lm}|${fc}`;
      (sh.get(k) || sh.set(k, { side, lm: e.meta.lm, fc, parts: [] }).get(k)).parts.push(...e.parts); e.shadowed = true;
    };
    for (const e of by.values()) { const mt = e.meta.material; if (e.meta.cast && !(mt.alphaTest > 0) && !mt.alphaToCoverage) toShadow(e, mt.shadowSide ?? SHADOW_SIDE[mt.side], e.meta.fc ?? true); }
    for (const e of hb.values()) if (e.meta.cast) toShadow(e, THREE.BackSide, true);
    for (const e of by.values()) make(e.shadowed ? { ...e.meta, cast: false } : e.meta, e.parts, e.meta.tint ? e.meta.material : e.meta.atl ? this.atlasMat(e.meta.material) : skinTwin(e.meta.material), false, e.src);
    for (const e of hb.values()) make(e.shadowed ? { ...e.meta, cast: false } : e.meta, e.parts, hullMat(), true);
    for (const e of sh.values()) {
      const geo = joinParts(e.parts, ['position']), m = new THREE.SkinnedMesh(geo, shadowMat(e.side));
      m.bind(this.skeleton, I4); m.boundingSphere = sphere(e.parts);
      m.castShadow = true; m.receiveShadow = false; m.customDepthMaterial = skinDepth(); m.frustumCulled = e.fc; m.layers.mask = e.lm;
      m.visible = false; m.raycast = () => {}; m.userData.rbProxy = true; m.userData.rbShadow = true; m.name = 'rbshadow';
      root.add(m); this.proxies.push(m); this.shadows.push(m);
    }
    return true;
  }
  // a texture's index in the rig's list (one per image and mip chain: clones with their own repeat share it)
  texIndex(t) { const k = texKey(t); let i = this.texIdx.get(k); if (i === undefined) { i = this.texs.push(t) - 1; this.texIdx.set(k, i); } return i; }
  // the rig's atlas holding every texture in need (a Set of indices), as they are painted now: the one it has, or a new one
  ensureAtlas(need) {
    const A = this.atlas;
    if (A) { let ok = true; for (const i of need) { const p = A.at.get(i); if (!p || p[4] !== this.texs[i].source.version) { ok = false; break; } } if (ok) return true; }
    // perfmd166 item 2: rigs of the same textures (a wave of one kind, players in the same gear) share one atlas and its
    // materials (keyed by the textures as they are painted), so their merged meshes can be drawn as one (RBPOOL)
    const gk = RBPOOL.on ? [...need].map((i) => texKey(this.texs[i]) + '@' + this.texs[i].source.version).sort().join(';') : null;
    if (gk && RBPAGE.on && this.pageAtlas(need)) return true;
    const G = gk && ATLS.get(gk);
    if (G) {
      const at = new Map(); for (const i of need) at.set(i, G.byKey.get(texKey(this.texs[i])));
      this.relAtlas(); G.refs++; this.atlas = { tex: G.tex, at, W: G.W, H: G.H, used: G.used, g: G }; this.amats = G.mats;
      return true;
    }
    // each texture as a strip, its mips side by side at its top (level 0, then 1...), the strips on shelves, tallest first
    const items = [...need].map((i) => { const t = this.texs[i], im = t.image; let sw = 0; for (let L = 0; L <= lastMip(t); L++) sw += Math.max(1, im.width >> L); return { i, t, w: im.width, h: im.height, sw }; }).sort((a, b) => b.h - a.h || b.sw - a.sw || a.i - b.i);
    let area = 0, wide = 1; for (const e of items) { area += e.sw * e.h; wide = Math.max(wide, e.sw); }
    const W = Math.max(wide, Math.ceil(Math.sqrt(area * 1.15) / 4) * 4);
    let x = 0, y = 0, sh = 0;
    for (const e of items) { if (x + e.sw > W) { y += sh; x = 0; sh = 0; } e.x = x; e.y = y; x += e.sw; sh = Math.max(sh, e.h); }
    const H = y + sh;
    if (W > ATLAS_MAX || H > ATLAS_MAX) return false;
    const at = new Map();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const cx = c.getContext('2d', CPU2D); cx.imageSmoothingEnabled = false;
    for (const e of items) {
      at.set(e.i, [e.x, e.y, e.w, e.h, e.t.source.version]);
      for (let L = 0, ox = 0; L <= lastMip(e.t); ox += Math.max(1, e.w >> L), L++) putLevel(cx, L ? e.t.mipmaps[L] : e.t.image, e.x + ox, e.y);
    }
    const tex = new THREE.Texture(c);
    tex.generateMipmaps = false; tex.flipY = false; tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.colorSpace = THREE.NoColorSpace; tex.name = 'rbatlas'; tex.needsUpdate = true;
    ST.atlasBuilds++;
    let used = 0; for (const e of items) used += e.w * e.h;
    if (gk) { // (shared from now on: its rectangles by texture, its own materials)
      const byKey = new Map(); for (const e of items) byKey.set(texKey(e.t), at.get(e.i));
      this.relAtlas(); const g = { tex, byKey, W, H, used, refs: 1, mats: new Map(), gk }; ATLS.set(gk, g); ST.atlases++;
      this.atlas = { tex, at, W, H, used, g }; this.amats = g.mats;
      return true;
    }
    if (A?.g) { this.dropAtlas(); ST.atlases++; } else if (A) A.tex.dispose(); else ST.atlases++;
    this.atlas = { tex, at, W, H, used };
    for (const m of this.amats.values()) m.map = tex;
    return true;
  }
  // (increment 5 (a)) the rig's textures on a shared page: one that has them all, else the newest page with room for what
  // it lacks, else a new page; false: they don't fit an empty page
  pageAtlas(need) {
    const list = [...need].map((i) => [i, texKey(this.texs[i]) + '@' + this.texs[i].source.version]);
    let P = PAGES.find((q) => list.every(([, k]) => q.byKey.has(k)));
    if (!P) {
      const last = PAGES[PAGES.length - 1], fitIn = (q) => { const miss = []; const seen = new Set(); for (const x of list) if (!q.byKey.has(x[1]) && !seen.has(x[1])) { seen.add(x[1]); miss.push(x); } return pageFit(q, pageItems(this.texs, miss)); };
      let fit = last && fitIn(last);
      if (fit) P = last;
      else { const probe = { W: PAGE_W, H: PAGE_H, cur: { sh: [], top: 0 }, byKey: new Map() }; if (!fitIn(probe)) return false; P = pageNew(); fit = fitIn(P); }
      pagePut(P, fit);
    }
    const at = new Map(); for (const [i, k] of list) at.set(i, P.byKey.get(k));
    if (this.atlas?.g === P) { this.atlas.at = at; return true; }
    this.relAtlas(); P.refs++; this.atlas = { tex: P.tex, at, W: P.W, H: P.H, used: P.used, g: P }; this.amats = P.mats;
    return true;
  }
  // the atlas it had let go, shared or its own (a shared one is taken instead)
  relAtlas() { const A = this.atlas; if (!A) return; if (A.g) { this.dropAtlas(); return; } A.tex.dispose(); ST.atlases--; for (const m of this.amats.values()) m.dispose(); this.amats = new Map(); this.atlas = null; }
  // let go of a shared atlas (its last rig: the texture and the materials too)
  dropAtlas() {
    const g = this.atlas?.g; if (!g) return;
    this.atlas = null; this.amats = new Map();
    if (--g.refs <= 0) { g.tex.dispose(); for (const m of g.mats.values()) m.dispose(); if (g.page) { PAGES.splice(PAGES.indexOf(g), 1); RBPAGE.pages = PAGES.length; } else ATLS.delete(g.gk); ST.atlases--; }
  }
  // an atlas group's joined geometry: each vertex's texture index turned into its rectangle in the atlas
  atlasRects(geo) {
    const ix = geo.attributes.atex.array, r = new Float32Array(ix.length * 4), at = this.atlas.at;
    for (let i = 0; i < ix.length; i++) { const p = at.get(ix[i]); r[i * 4] = p[0]; r[i * 4 + 1] = p[1]; r[i * 4 + 2] = p[2]; r[i * 4 + 3] = p[3]; }
    geo.deleteAttribute('atex'); geo.setAttribute('atlasRect', new THREE.BufferAttribute(r, 4));
  }
  // the material of an atlas group: a copy of the parts' look with the atlas for its map, the colour in the vertices
  atlasMat(m) {
    const k = tintSig(m); let t = this.amats.get(k);
    if (!t) {
      t = m.clone(); t.color.set(1, 1, 1); t.vertexColors = true; t.defines = Object.assign({}, m.defines, { RB_ATLAS: '' });
      if (m.pxv) Object.defineProperty(t, 'pxv', { value: true }); // (render.js pxRig: already the pixel-shaded twin)
      t.onBeforeCompile = atlasCompile; t.customProgramCacheKey = atlasKey; t.name = 'rbatlas';
      if (this.atlas.g) Object.defineProperty(t, '__rbShared', { value: true }); // (an atlas's materials are shared: RBPOOL)
      if (m.alphaTest > 0) { const d = new CutDepth(); Object.defineProperty(t, '__rbCut', { value: d }); t.addEventListener('dispose', () => d.dispose()); } // (towns2: see CUTPOOL)
      this.amats.set(k, t);
    }
    t.map = this.atlas.tex;
    return t;
  }
  // the atlas and its materials let go (the rig leaves for good)
  freeAtlas() { if (this.atlas?.g) { this.dropAtlas(); return; } if (this.atlas) { this.atlas.tex.dispose(); ST.atlases--; } this.atlas = null; for (const m of this.amats.values()) m.dispose(); this.amats.clear(); }
  dropProxies() { this.pv = (this.pv || 0) + 1; this.P = null; if (this.srcL) for (const o of this.srcL) if (o.userData.rbLh) { o.layers.mask = o.userData.rbLm; o.userData.rbLh = false; } this.srcL = null; for (const m of this.proxies) { m.parent?.remove(m); m.geometry.dispose(); } this.proxies.length = 0; this.shadows.length = 0; this.sources.clear(); this.srcA = null; this.skeleton?.dispose(); this.skeleton = null; this.syncLazy(); }
  // perf164: the merged parts and their hulls get lazy world matrices (LazyMat), the rest three's own again
  // anim168 (Roy 14.11: 160 FPS; perf164's fight profile: ~6,200 rig nodes' matrices a frame, a hero's 574 worked out 2-3
  // times a frame by the poses' own updates): once the rig is merged, EVERY node under its root gets a lazy world matrix
  // (bones, still pivots, parts drawn by themselves), not only the merged parts. A matrix is worked out when it is read
  // (three: a bone for the skeleton, a part for its draw; the poses: getWorldPosition, a held weapon's place...), each at most
  // once a frame however many times the rig is updated; the update itself only marks them out of date. ?opt168=0: perf164's.
  lazySet() {
    const S = this._lzAll ||= new Set(); S.clear();
    if (!ALL168.on || !this.proxies.length) return this.sources;
    for (let i = 0; i < this.sn.length; i++) if (this.sn[i] !== this.root) S.add(this.sn[i]);
    return S;
  }
  syncLazy() {
    const L = this.lazy ||= new Set(), want = LAZY.on ? this.lazySet() : null;
    for (const o of L) if (!want || !want.has(o) && !(o.userData.outline && want.has(o.parent))) { lazyOff(o); L.delete(o); }
    if (want) for (const o of want) {
      if (!L.has(o) && lazyOn(o)) L.add(o);
      for (const c of o.children) if (c.userData.outline && !L.has(c) && lazyOn(c)) L.add(c);
    }
  }
  // anim168: which of a rig's pivots move is learnt per kind of rig (the same tree of nodes: a pack of wolves, every player
  // in the same gear): a rig merged after its watch also takes as moving every node its kind was seen moving, so a pivot
  // its watch missed (a jaw that only moves in a bite, a leg the first frames stood still) does not merge it again when it
  // moves, rig after rig (~7 ms each on the test machine). The first of a kind still learns them one by one. ?opt168=0: off
  // A rig of a kind already watched in full (L.full) is watched WATCH_L frames only: drawn part by part a dozen frames less
  // (a player's full rig: ~1,000 draws a frame while it is watched); what its kind moves is taken in at the merge, as above
  learnIn() {
    this.learnt = null; if (!WATCH168.on) return;
    const sig = sigOf(this.sn);
    let L = LEARN.get(sig); if (!L) { L = new Set(); LEARN.set(sig, L); if (LEARN.size > 400) LEARN.delete(LEARN.keys().next().value); }
    if (this.wl === WATCH) L.full = true;
    for (const i of L) { const o = this.sn[i]; if (o && o !== this.root) this.moving.add(o); }
    for (let i = 0; i < this.sn.length; i++) if (this.moving.has(this.sn[i])) L.add(i);
    this.learnt = L;
    // perfmd166 1a (Roy 14.11, many players in one place): every player wears another mix of gear, so their rigs are hardly
    // ever of one kind, and each learnt its gear's swinging pivots (a skirt's flaps, a cloak's folds) one by one: each one
    // found moving merged the rig again (the crowd's commonest rebuild after the cloth). What moves is now also learnt per
    // worn gear piece (its name and its subtree's shape) and taken in at the merge by every rig that wears it. ?rbpatch=0: off
    this.gk = null; if (!PATCH.on || !this.gr.length) return;
    this.gk = this.gr.map(([gi, n]) => {
      const key = this.sn[gi].name + '|' + sigOf(this.sn.slice(gi, gi + n)); let G = LEARNG.get(key);
      if (!G) { G = new Set(); LEARNG.set(key, G); if (LEARNG.size > 2000) LEARNG.delete(LEARNG.keys().next().value); }
      for (const r of G) { const o = this.sn[gi + r]; if (o) this.moving.add(o); }
      for (let r = 1; r < n; r++) if (this.moving.has(this.sn[gi + r])) G.add(r);
      return G;
    });
  }
  // a node found moving after the merge (index i): learnt for the innermost worn gear piece it is in
  learnGear(i) { const gr = this.gr, gk = this.gk; if (!gk) return; let best = -1; for (let j = 0; j < gr.length; j++) if (gr[j][0] < i && i < gr[j][0] + gr[j][1] && (best < 0 || gr[j][0] > gr[best][0])) best = j; if (best >= 0) gk[best].add(i - gr[best][0]); }
  dispose() { this.dropProxies(); for (const a of [...this.cache.keys()]) this.dropAnchor(a); }
  release() { this.dispose(); this.freeAtlas(); }
  // the anchor whose merged parts a change under node o touches
  ownerAnchor(o) { for (let a = o.parent; a; a = a.parent) if (this.moving.has(a) || this.live.has(a)) return a; return this.root; }
  sync() {
    if (WATCH168.on ? this.watchN++ < (this.wl ??= LEARN.get(sigOf(this.sn))?.full ? WATCH_L : WATCH) : frameNo - this.born < WATCH) { // watching: which pivots and parts move (a node set by hand, matrixAutoUpdate off, counts as moving)
      let grew = false;
      for (let i = 0, N = this.sn.length; i < N; i++) {
        const o = this.sn[i], c = changed(o, this.ss[i]); if (c & 4) grew = true;
        if (c & 1 || !o.matrixAutoUpdate) this.moving.add(o);
      }
      if (grew) this.collect();
      return;
    }
    if (!this.ready) {
      // Perf (perf-online 05.11): a rig's first merge costs a few ms (all its parts joined); a crowd that comes into view at
      // once (a horde spawning, the camera turning onto a big fight) made them all on one frame: a hitch. Past FIRST.ms of
      // first merges in a frame the rest wait a frame or more, drawn part by part meanwhile (the same picture, more draws)
      if (FIRST.on && FIRST.spent >= FIRST.ms) { FIRST.waited++; return; }
      const t0 = performance.now(); this.ready = true; this.collect(); this.learnIn(); this.build(); FIRST.spent += performance.now() - t0; return;
    }
    lastNode = null; let full = false, join = false; let touched = null; // (made on the first change: most frames nothing changes)
    if (!this.sk) this.kinds();
    const K = this.sk; // per node: 0 still (the full check), 1 a bone (no transform), 2 the root or a live part (children only)
    let F = null, FR = null;
    if (SNAP168.on && K && RBFAST.on) { if (!this.F || this.F.length !== this.sn.length * FN) { this.F = new Float64Array(this.sn.length * FN).fill(NaN); this.FR = new Array(this.sn.length * 5).fill(null); } F = this.F; FR = this.FR; } // (NaN: each node's first check is changed()'s, which fills it)
    const PP = PATCH.on ? this.P : null;
    for (let i = 0, N = this.sn.length; i < N; i++) {
      const o = this.sn[i], k = K && RBFAST.on ? K[i] : 0;
      let c;
      if (PP !== null && PP[i] !== null && PP[i].v !== o.geometry.attributes.position.version) { // (perfmd166 1a: a merged part's vertices moved)
        const v = o.geometry.attributes.position.version, s = this.ss[i], s15 = s[15]; s[15] = v; if (F) F[i * FN + 14] = v;
        c = k ? changedNT(o, s, k === 2) : changed(o, s);
        if (!c && (PP[i].list === null ? (PP[i].v = v, true) : this.patch(PP[i], o))) { if (F) fill0(o, F, FR, i); continue; }
        if (!c) { s[15] = s15; if (F) F[i * FN + 14] = NaN; c = changed(o, s); } // (could not: as before)
        else if (F) fill0(o, F, FR, i);
      } else
      if (k) c = changedNT(o, this.ss[i], k === 2);
      else if (F && same0(o, F, FR, i) && !(CHECK168.on && check0(o, this.ss[i]))) continue; // (anim168: unchanged, read from the flat copy)
      else { c = changed(o, this.ss[i]); if (F) fill0(o, F, FR, i); }
      if (!c) continue;
      if (c & 4) { full = true; why('parts added/removed'); break; }
      if (o === this.root || this.live.has(o)) continue;
      if (!o.isMesh && !o.children.length) continue; // perf86: a leaf that is not a mesh (a monster's sprite over its head, shown and hidden and moved in a fight) holds no merged part: nothing merged changes with it (its blink put the whole rig together again, ~18 buffers each time)
      if (this.moving.has(o)) { // a bone: its pieces follow it as they are; shown or hidden, the rig's meshes are put together again
        if (!(c & 2)) continue;
        if (o.isMesh) { this.flip(o, c); if (K && this.live.has(o)) K[i] = 2; (touched ||= new Set()).add(o); } else { join = true; why('bone shown/hidden'); }
        continue;
      }
      if (c & 1 || !o.matrixAutoUpdate) { this.moving.add(o); this.learnt?.add(i); this.learnGear(i); if (K && K[i] === 0) K[i] = 1; (touched ||= new Set()).add(this.ownerAnchor(o)); (touched ||= new Set()).add(o); lastNode = o; why(o.isMesh ? 'part moves' : 'pivot moves'); continue; }
      if (o.isMesh) { this.flip(o, c); if (K && this.live.has(o)) K[i] = 2; } else why('pivot shown/hidden');
      (touched ||= new Set()).add(this.ownerAnchor(o));
    }
    if (this.live.size && !full) { this.live.forEach(this.liveCb); if (this.quiet) { this.quiet = false; full = true; why('live part quiet'); } } // (a live part quiet again: merged again)
    if (full) { const t1 = performance.now(); this.dispose(); this.collect(); this.learnIn(); this.build(); rebuilt(this, performance.now() - t1); return; }
    if (touched) { const t1 = performance.now(); this.build(touched); rebuilt(this, performance.now() - t1); } else if (join) { const t0 = performance.now(); ST.builds++; this.put(); ST.buildMs += performance.now() - t0; }
  }
  // each node's kind of check (sync): after a (re)collect, from the bones and the parts left to draw by themselves
  kinds() { const N = this.sn.length; if (!this.sk || this.sk.length !== N) this.sk = new Uint8Array(N); for (let i = 0; i < N; i++) { const o = this.sn[i]; this.sk[i] = o === this.root || this.live.has(o) ? 2 : this.moving.has(o) ? 1 : 0; } }
  // a part changed (material, visibility...): one that keeps changing is left to draw by itself
  flip(o, c) {
    lastNode = o;
    const f = (this.flips.get(o) || []).filter((t) => frameNo - t < FLIP_WIN); f.push(frameNo); this.flips.set(o, f);
    if (f.length > FLIP_MAX) { this.live.add(o); this.liveAt.set(o, frameNo); why('part flips'); } else why('part changed');
  }
  attached() { return !!this.top(); }
  top() { let a = this.root; while (a.parent) a = a.parent; return a.isScene ? a : null; } // (the scene it hangs in, null: none)
  // perf86 (Roy 11.11: "when there's COMBAT the FPS really drops"): a monster's white hit blink (entities.js: every one of its
  // parts' materials set to one flash material, userData.rbPause) used to draw the rig part by part for its tenth of a second
  // (a satyr: ~147 draws instead of ~3), and in a fight many monsters blink at once. Now, when every merged part of the rig wears
  // the one same material (the blink), the merged meshes draw in that material instead (its skinned twin): the same picture,
  // as every part is that one plain colour. Anything else (a part of another material, nothing merged yet) draws as before.
  flashOn() {
    if (!this.ready || !this.proxies.length || !FLASHB.on) return false;
    let F = null;
    for (const m of this.proxies) {
      const L = m.userData.rbSrc; if (!L) continue;
      for (const set of L) for (const s of set) { const mt = s.material; if (F === null) F = mt; else if (mt !== F) return false; }
    }
    if (!F || Array.isArray(F) || F.transparent) return false;
    const tw = skinTwin(F);
    for (const m of this.proxies) if (m.userData.rbSrc) { m.userData.rbMat = m.material; m.material = tw; }
    this.flashed = true; return true;
  }
  // (opt2811 GLOWB) her glow: the merged meshes of the materials the flash copies (every one with an emissive) drawn in their
  // glow twin this frame; flashOff puts them back after the frame, and a glowing rig leaves the pool for the frame as a blink does
  glowOn(k) {
    if (!this.ready || !this.proxies.length) return;
    for (const m of this.proxies) {
      const pm = m.material; if (!m.userData.rbSrc || m.userData.rbShadow || !pm || Array.isArray(pm) || !pm.emissive || pm.transparent) continue;
      const t = glowTwin(pm); t.emissiveIntensity = k; m.userData.rbMat = pm; m.material = t;
    }
    this.flashed = true;
  }
  flashOff() { if (!this.flashed) return; this.flashed = false; for (const m of this.proxies) if (m.userData.rbMat) { m.material = m.userData.rbMat; m.userData.rbMat = null; } }
  show(on) {
    for (const m of this.proxies) m.visible = on && !m.userData.rbShadow;
    // (perf164: the merged parts as an array, made again when they change: a Set walked twice a frame per rig left ~50 KB of
    // iterator garbage a frame in a fight)
    if (!this.srcA) { this.srcA = []; this.srcL = []; for (const o of this.sources) { if (o.children.some((c) => !c.userData.outline)) { this.srcL.push(o); for (const c of o.children) if (c.userData.outline) this.srcL.push(c); } else this.srcA.push(o); } }
    const A = this.srcA; for (let i = 0; i < A.length; i++) A[i].visible = !on;
    // (1c: a merged part with children: it and its outline hidden by their layers, the children drawn as they are)
    const L = this.srcL; for (let i = 0; i < L.length; i++) { const o = L[i]; if (on) { if (!o.userData.rbLh) { o.userData.rbLm = o.layers.mask; o.userData.rbLh = true; o.layers.mask = 0; } } else if (o.userData.rbLh) { o.layers.mask = o.userData.rbLm; o.userData.rbLh = false; } }
  }
}
// a part may bend (hands.js, Roy 29.10: "a ball isn't necessary to connect the hand and the wrist"): a geometry attribute
// 'bend' (0..1 per vertex) gives each vertex's share of the pivot userData.bend (the forearm), the part's anchor's parent;
// that share goes where the vertex would be if the anchor (the hand) had not turned. Only a part hung straight on its
// anchor, the anchor on that pivot; drawn by itself (not merged) such a part is simply rigid.
// hands82: the part may also be its own anchor, turning on its own pivot (hands.js: a gripping hand turned about its handle
// to meet the forearm, on the hand bone, the hand bone on the forearm); the share then goes where the vertex would be with
// neither turned, the part's origin where it is on the forearm (rest: that place, no turn)
function bendOf(a, list) {
  for (const [o, M] of list) {
    const to = o.userData.bend; if (!to || !o.geometry.attributes.bend || !(o.parent === a || o === a) || !M.equals(I4)) continue;
    if (a.parent === to) return { to, rest: new THREE.Matrix4().compose(a.position, _q0, a.scale) };
    if (o === a && a.parent?.parent === to) { const H = a.parent; _bp.copy(a.position).multiply(H.scale).applyQuaternion(H.quaternion).add(H.position); return { to, rest: new THREE.Matrix4().compose(_bp, _q0, H.scale) }; }
  }
  return null;
}
const _bp = new THREE.Vector3();
const _q0 = new THREE.Quaternion();
// one skinned geometry from per-bone merged geometries (the same attributes): each vertex on its bone, weight 1 (or shared
// with the bone above, for a bending part)
function joinParts(parts, names = Object.keys(parts[0][1].attributes)) {
  const g0 = parts[0][1]; let n = 0;
  const links = []; for (const [, g] of parts) { links.push([g, n]); n += g.attributes.position.count; }
  const geo = new THREE.BufferGeometry(); geo.userData.links = links; // (perfmd166: each part's first vertex here, for patchPiece)
  for (const k of names) {
    if (k === 'lift') continue;
    const a0 = g0.attributes[k], out = new Float32Array(n * a0.itemSize); let w = 0;
    for (const [, g] of parts) { const arr = g.attributes[k].array; out.set(arr, w); w += arr.length; }
    geo.setAttribute(k, new THREE.BufferAttribute(out, a0.itemSize));
  }
  if (names.includes('normal') && parts.some(([, g]) => g.attributes.lift)) { // (hull parts: a missing lift is 0)
    const lift = new Float32Array(n); let o = 0;
    for (const [, g] of parts) { const a = g.attributes.lift; if (a) lift.set(a.array, o); o += g.attributes.position.count; }
    geo.setAttribute('lift', new THREE.BufferAttribute(lift, 1));
  }
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); let w = 0;
  for (const [bi, g, bj] of parts) {
    const b = bj >= 0 ? g.userData.bend : null;
    for (let i = 0, c = g.attributes.position.count; i < c; i++, w++) { const t = b ? b[i] : 0; si[w * 4] = bi; sw[w * 4] = 1 - t; if (t) { si[w * 4 + 1] = bj; sw[w * 4 + 1] = t; } }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.userData.rb = true;
  return geo;
}

// the main loop's hook (render.js renderHooks): before a renderer draws, every batch is checked and swapped in; after,
// swapped back. A rig that has left the scene for a while is let go.
let shown = [];
let enabled = true;
export function setRigBatch(on) { enabled = !!on; } // (tests: the same frame with and without)
// the atlas on or off live (tests: the same frame with and without): every merged rig merged again at once
export function setRigAtlas(on) {
  atlasOn = !!on && !ATLAS_OFF;
  for (const b of batches) { if (!b.ready) continue; b.release(); b.noAtlas = false; b.noData = false; b.collect(); b.build(); }
}
// the depth-only shadow meshes (assemble) are shown for the shadow pass alone: three gathers what the view draws before
// it draws the shadow map, so a mesh switched on just for the shadow map's own drawing is never in the view
function shadowWrap(ren) {
  const sm = ren?.shadowMap; if (!sm || sm.rbWrap) return;
  const draw = sm.render; sm.rbWrap = true;
  sm.render = function (...a) {
    for (const b of shown) for (const m of b.shadows) m.visible = !(b.poolOn && m.userData.inPool);
    poolShadow(true);
    try { return draw.apply(this, a); } finally { for (const b of shown) for (const m of b.shadows) m.visible = false; poolShadow(false); }
  };
}

// perfmd166 items 2 and 5 (Roy 14.11, 160 FPS; the Lost Grove's waves: 183 draws, ~20 monsters each a merged rig of its own):
// every merged rig still drew its merged meshes, its outline hull and its shadow as draws of its own. A skinned mesh's
// vertices are placed by its bones alone (bind matrix I4: the mesh's own matrix cancels out), so the merged meshes of all
// rigs that wear the same material (the hull's one material, the shadow's three, the shared plain colours, and an atlas
// shared by every rig of the same textures: a wave of one kind) are drawn as ONE skinned mesh: the pool. Its skeleton is
// every pooled rig's bones side by side; each rig has a slot in it (its bones' range, and its vertices' ranges in each
// pool it is in), kept while it lives: a rig joins once (its merged vertices copied in, only those ranges uploaded), and
// is let out when merged again or gone (its vertices pointed at bone 0, a zero matrix: a point, not drawn). Each frame a
// rig drawn merged as usual has its bones in its slot and its own pooled meshes hidden; one that is not (culled, blinking
// part by part, merged again since it joined, not yet joined) has zero matrices in its slot and draws its own, as before.
// The same triangles, bones and materials: the same picture. ?rbpool=0 (or ?opt166=0): each rig its own draws.
export const RBPOOL = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]rbpool=0\b/.test(location.search)), rigs: 0, pools: 0, joins: 0, joinMs: 0, verts: 0, grows: 0, idx: 0 };
const ZB = new THREE.Bone(); ZB.matrixWorld.elements.fill(0); // (never in a scene: three never writes its matrix)
const JOIN_VERTS = 90000, SLOT_IDLE = 300; // (vertices copied in per frame at most; frames a slot is kept for a rig not drawn)
const PSK = { skel: null, cap: 0, free: [] }; // the pools' one skeleton: bones[0] is always ZB
const pools = new Map(); // key -> pool
const slots = new Map(); // RigBatch -> slot
let poolOnNow = false;
function rangeAlloc(free, n) { for (let i = 0; i < free.length; i++) { const f = free[i]; if (f[1] >= n) { const s = f[0]; f[0] += n; f[1] -= n; if (!f[1]) free.splice(i, 1); return s; } } return -1; }
function rangeFree(free, s, n) {
  free.push([s, n]); free.sort((a, b) => a[0] - b[0]);
  for (let i = free.length - 1; i > 0; i--) if (free[i - 1][0] + free[i - 1][1] === free[i][0]) { free[i - 1][1] += free[i][1]; free.splice(i, 1); }
}
function skelGrow(need) {
  const cap = Math.max(1024, PSK.cap * 2, need * 2), old = PSK.skel, bones = new Array(cap).fill(ZB), inv = new Array(cap).fill(I4);
  if (old) for (let i = 0; i < PSK.cap; i++) { bones[i] = old.bones[i]; inv[i] = old.boneInverses[i]; }
  rangeFree(PSK.free, Math.max(1, PSK.cap), cap - Math.max(1, PSK.cap));
  PSK.skel = new THREE.Skeleton(bones, inv); PSK.cap = cap;
  for (const P of pools.values()) P.mesh.bind(PSK.skel, I4);
  old?.dispose(); RBPOOL.grows++;
}
function boneAlloc(n) { let s = rangeAlloc(PSK.free, n); if (s < 0) { skelGrow(PSK.cap + n); s = rangeAlloc(PSK.free, n); } return s; }
const attrSigOf = (g) => Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize + (g.attributes[k].array.constructor === Uint16Array ? 'u' : '')).join(',');
// a merged mesh's pool (null: its material is its rig's own, nothing to share)
function poolKey(m) {
  const mt = m.material; if (!mt || Array.isArray(mt) || mt.transparent || !mt.__rbShared) return null;
  return `${mt.id}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}|${m.layers.mask}|${m.customDepthMaterial?.id ?? ''}|${m.userData.outline ? 'h' : m.userData.rbShadow ? 's' : 'm'}|${attrSigOf(m.geometry)}`;
}
function poolOf(key, m, scene) {
  let P = pools.get(key); if (P) return P;
  const g0 = m.geometry, names = Object.keys(g0.attributes);
  P = { key, names, cap: 0, free: [], geo: null, geoV: null, mesh: null, shadow: !!m.userData.rbShadow, hull: !!m.userData.outline, n: 0, on: 0, lv: [], la: [], pv: [], pa: [], nV: 0, nA: 0 };
  const pm = new THREE.SkinnedMesh(new THREE.BufferGeometry(), m.material);
  pm.castShadow = m.castShadow; pm.receiveShadow = m.receiveShadow; pm.renderOrder = m.renderOrder; pm.layers.mask = m.layers.mask; pm.customDepthMaterial = m.customDepthMaterial;
  pm.frustumCulled = false; pm.matrixAutoUpdate = false; pm.visible = false; pm.raycast = () => {}; pm.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  pm.userData.rbProxy = true; pm.userData.rbPool = true; if (P.hull) pm.userData.outline = true; if (P.shadow) pm.userData.rbShadow = true; pm.name = 'rbpool' + (P.hull ? '_hull' : P.shadow ? '_shadow' : '');
  if (!PSK.skel) skelGrow(1);
  pm.bind(PSK.skel, I4); P.mesh = pm; P.g0 = g0;
  scene.add(pm); pm.updateMatrixWorld(true);
  pools.set(key, P); RBPOOL.pools = pools.size;
  return P;
}
// (inc 3 (i): a pool draws only the ranges of its rigs that are seen, through an index: geoV the rigs in the view, geo
// (the same attributes) every rig drawn this frame, for the shadow pass; rebuilt only when the set of rigs changes)
function poolGrow(P, need) {
  const cap = Math.max(4096, P.cap * 2, P.cap + need * 2), geo = new THREE.BufferGeometry(), geoV = new THREE.BufferGeometry(), old = P.geo;
  for (const k of P.names) {
    const a0 = P.g0.attributes[k], arr = new a0.array.constructor(cap * a0.itemSize);
    if (old) arr.set(old.attributes[k].array);
    const a = new THREE.BufferAttribute(arr, a0.itemSize, a0.normalized); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); geoV.setAttribute(k, a);
  }
  for (const G of [geo, geoV]) { const ix = new THREE.BufferAttribute(new Uint32Array(cap), 1); ix.setUsage(THREE.DynamicDrawUsage); G.setIndex(ix); G.setDrawRange(0, 0); }
  rangeFree(P.free, P.cap, cap - P.cap);
  P.geo = geo; P.geoV = geoV; P.cap = cap; P.pv.length = P.pa.length = 0; P.pv.push(null); P.pa.push(null); P.mesh.geometry = P.shadow ? geo : geoV; old?.dispose(); P.oldV?.dispose(); P.oldV = geoV; RBPOOL.grows++;
}
// a pool's index from its rigs' parts (slot parts [m, P, v0, n]), in the order of their vertices, when the list is not the
// one it was built from (prev, kept): returns the count, or -1 (unchanged)
const byV0 = (x, y) => x[2] - y[2];
function poolIndex(G, list, prev) {
  list.sort(byV0);
  if (list.length === prev.length) { let same = true; for (let i = 0; i < list.length; i++) if (list[i] !== prev[i]) { same = false; break; } if (same) return -1; }
  prev.length = 0; for (const x of list) prev.push(x);
  const ix = G.index, a = ix.array; let c = 0;
  for (const x of list) { const v0 = x[2], n = x[3]; for (let i = 0; i < n; i++) a[c++] = v0 + i; }
  ix.clearUpdateRanges(); if (c) { ix.addUpdateRange(0, c); ix.needsUpdate = true; } G.setDrawRange(0, c); RBPOOL.idx++;
  return c;
}
const _fr = new THREE.Frustum(), _pm4 = new THREE.Matrix4(), _bs = new THREE.Sphere();
function poolAlloc(P, n) { let s = rangeAlloc(P.free, n); if (s < 0) { poolGrow(P, n); s = rangeAlloc(P.free, n); } return s; }
// a rig's slot: its bones' range, its pooled meshes copied in (null: nothing of it pools)
function slotJoin(b, scene) {
  const t0 = performance.now(), parts = [];
  for (const m of b.proxies) { const k = poolKey(m); if (k) parts.push([m, k]); }
  if (!parts.length) return null;
  const nb = b.skeleton.bones.length, b0 = boneAlloc(nb), S = { b, pv: b.pv, b0, nb, parts: [], on: false, seen: frameNo };
  let nv = 0;
  for (const [m, k] of parts) {
    const P = poolOf(k, m, scene), G = m.geometry, n = G.attributes.position.count, v0 = poolAlloc(P, n);
    for (const nm of P.names) {
      const src = G.attributes[nm], dst = P.geo.attributes[nm], s = src.itemSize;
      if (nm === 'skinIndex') { const a = src.array, d = dst.array; for (let i = 0; i < a.length; i++) d[v0 * 4 + i] = a[i] + b0; }
      else dst.array.set(src.array, v0 * s);
      dst.addUpdateRange(v0 * s, n * s); dst.needsUpdate = true;
    }
    G.userData.pl = { P, v0 }; m.userData.inPool = true; P.n++;
    S.parts.push([m, P, v0, n]); nv += n;
  }
  RBPOOL.joins++; RBPOOL.verts += nv; RBPOOL.joinMs += performance.now() - t0;
  return S;
}
function slotOn(S, on) {
  if (S.on === on) return; S.on = on;
  const B = PSK.skel.bones, I = PSK.skel.boneInverses, sb = S.b.skeleton;
  for (let i = 0; i < S.nb; i++) { B[S.b0 + i] = on ? sb.bones[i] : ZB; I[S.b0 + i] = on ? sb.boneInverses[i] : I4; }
  for (const [, P] of S.parts) P.on += on ? 1 : -1;
}
function slotLeave(S) {
  slotOn(S, false);
  for (const [m, P, v0, n] of S.parts) {
    const si = P.geo.attributes.skinIndex; si.array.fill(0, v0 * 4, (v0 + n) * 4); si.addUpdateRange(v0 * 4, n * 4); si.needsUpdate = true; // (bone 0: a point)
    rangeFree(P.free, v0, n); P.n--; if (m.geometry.userData.pl?.P === P) m.geometry.userData.pl = null; m.userData.inPool = false;
  }
  rangeFree(PSK.free, S.b0, S.nb);
  slots.delete(S.b); S.b.poolOn = false;
}
// (tests/perf166.mjs: the merged parts the pools draw in the view this frame)
export const poolViewParts = () => { const o = new Set(); for (const P of pools.values()) for (const x of P.lv) o.add(x[0]); return o; };
export function poolDrop() { for (const S of [...slots.values()]) slotLeave(S); for (const P of pools.values()) { P.mesh.removeFromParent(); P.geo?.dispose(); P.geoV?.dispose(); } pools.clear(); RBPOOL.pools = 0; RBPOOL.rigs = 0; }
// the main view, before its draw (shown: the rigs drawn merged this frame)
function poolPre(scene, check, cam) {
  poolOnNow = false;
  if (!RBPOOL.on) { if (slots.size || pools.size) poolDrop(); return; }
  let budget = JOIN_VERTS;
  for (const b of shown) {
    if (!b.ready || !b.skeleton || !b.proxies.length || b.flashed) { const S = slots.get(b); if (S) slotOn(S, false); b.poolOn = false; continue; }
    let S = slots.get(b);
    if (S && (S.pv !== b.pv || S.skel !== b.skeleton)) { slotLeave(S); S = null; } // (merged again since it joined)
    if (!S && check && budget > 0) { S = slotJoin(b, scene); if (S) { S.skel = b.skeleton; slots.set(b, S); budget -= S.parts.reduce((n, p) => n + p[3], 0); } else b.poolOn = false; }
    if (!S) continue;
    S.seen = frameNo; slotOn(S, true); b.poolOn = true;
    for (let i = 0; i < S.parts.length; i++) S.parts[i][0].visible = false; // (drawn through the pool)
  }
  if (check) for (const S of slots.values()) {
    if (S.seen !== frameNo) { slotOn(S, false); S.b.poolOn = false; }
    if (frameNo - S.seen > SLOT_IDLE || !S.b.attached() || !S.b.skeleton) slotLeave(S);
  }
  // what each pool draws: a rig's ranges in the view where three would draw its own mesh (its bounds in the camera's
  // frustum, three's own test), and every rig drawn this frame for the shadow pass (a culled monster is not among them)
  cam.updateMatrixWorld(); _pm4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm4);
  // bugs221 (Roy 21.11: the hero black until hit, monsters gone, an NPC a faint ghost): a pool lives on after the scene it was
  // made in is replaced (the home screen's title scene, drawn while the world loads, then main.js startGame's new scene; a
  // sign-out and a new start), and a rig of the new scene that wears its material joined it: its own merged meshes hidden,
  // drawn by a pool mesh no longer in the scene drawn, so not at all (a body without its parts: only the outline hull's
  // black shell, or the face's own pieces, or nothing). A pool is drawn in the scene the main view draws now.
  for (const P of pools.values()) { P.lv.length = 0; P.la.length = 0; if (P.mesh.parent !== scene) { scene.add(P.mesh); P.mesh.updateMatrixWorld(true); } }
  for (const S of slots.values()) {
    if (!S.on) continue;
    let mw = null;
    for (const x of S.parts) {
      const m = x[0], P = x[1]; P.la.push(x);
      if (P.shadow) continue;
      if (m.frustumCulled) { mw ||= (S.b.root.updateWorldMatrix(true, false), S.b.root.matrixWorld); _bs.copy(m.boundingSphere).applyMatrix4(mw); if (!_fr.intersectsSphere(_bs)) continue; }
      P.lv.push(x);
    }
  }
  for (const P of pools.values()) {
    if (!P.geo) continue;
    let c = P.shadow || P.mesh.castShadow ? poolIndex(P.geo, P.la, P.pa) : -1; if (c >= 0) P.nA = c; // (the shadow pass's list: only a pool drawn there)
    if (!P.shadow) { c = poolIndex(P.geoV, P.lv, P.pv); if (c >= 0) P.nV = c; }
    P.mesh.visible = !P.shadow && P.nV > 0;
  }
  let nv = 0, na = 0; for (const P of pools.values()) { na += P.nA; if (!P.shadow) nv += P.nV; } RBPOOL.viewVerts = nv; RBPOOL.allVerts = na;
  poolOnNow = true; RBPOOL.rigs = slots.size;
}
function poolPost() { if (!poolOnNow) return; poolOnNow = false; for (const P of pools.values()) P.mesh.visible = false; }
// the shadow pass: the shadow pools, and a pool that casts itself (a cut-out material) with every rig drawn this frame
function poolShadow(on) {
  if (!poolOnNow) return;
  for (const P of pools.values()) {
    if (P.shadow) P.mesh.visible = on && P.nA > 0;
    else if (P.mesh.castShadow) { P.mesh.geometry = on ? P.geo : P.geoV; P.mesh.visible = on ? P.nA > 0 : P.nV > 0; }
  }
}

// (userData.rbLazy: a rig that holds still, townsfolk asleep, is checked every 16th frame, not every one)
// Perf (Roy 03.11): a rig that opted in (userData.rbCull = the radius of what hangs on it: monsters) and that neither the
// camera nor the sun's shadow box can see is left out of the frame altogether: not checked, not merged, its root hidden
// for the draw (three's projectObject and shadow pass skip a hidden subtree whole) and its subtree's matrices not worked
// out (rigMW; they are brought up to date the frame it is seen again). After the draw everything is as it was.
const OBJ_UMW = THREE.Object3D.prototype.updateMatrixWorld;
function rigMW(force) {
  if (!this.userData.rbSkip) return OBJ_UMW.call(this, force);
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) { if (this.matrixWorldAutoUpdate === true) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); } this.matrixWorldNeedsUpdate = false; }
}
let hid = []; const _wp = new THREE.Vector3(), gone = []; // (gone: rigs let go after 600 frames out of the scene, freed on the next main view)
export const CULL = { culled: 0, rigs: 0 }; // (tools/perf.mjs)
renderHooks.pre.push((R) => {
  shadowWrap(R?.renderer);
  if (!enabled) { shown = []; return; }
  const only = R?.only; // inv156: a preview drawing one lent rig (preview.js) swaps only that one in, and leaves the frame's check to the main view
  const check = !only && synced !== rafN; if (!only) synced = rafN; if (check) { frameNo++; FIRST.spent = 0; }
  const cull = check && !R.fixed && R.scene; // (the main view decides once a frame; the portraits and previews draw with what it decided)
  if (cull) { viewBegin(R.camera, R.scene); visBegin(R.camera, R.scene); } // (anim168: animvis.js, the view or a shadow that falls into it)
  if (cull && gone.length) { freeUnused(gone, R.scene); gone.length = 0; } // perf158: a rig gone for good lets go of its geometries (gpufree.js)
  shown = []; hid.length = 0; if (cull) { CULL.culled = 0; CULL.rigs = 0; }
  for (const b of batches) {
    if (only && b.root !== only) continue;
    // (rbParked: a player's full rig parked by js/online/avatars.js PARK168, which lets it go itself)
    const top = b.top();
    if (!top) { if (frameNo - b.seen > 600 && !b.root.userData.rbParked) { b.release(); batches.delete(b); b.root.userData.rb = null; gone.push(b.root); } continue; }
    b.seen = frameNo;
    if (!b.root.visible) continue;
    // stutter2711 (Roy 27.11: "in the temple where you buy the first skill there is another Val standing there"): a rig that
    // hangs in a scene of its own (the satchel's figure, pvstill.js) was swapped in and joined the pools of the view drawn now,
    // so the pool drew her in the world at that scene's origin (where a temple's interior stands), and her merge was checked
    // every frame. A rig of another scene is never drawn here; the main view only keeps its merge up (every 16th frame once
    // merged), so its own window draws it merged. ?rbscene=0: as before
    if (SCENE1.on && !only && R.scene && top !== R.scene) {
      if (check && !R.fixed && (!b.ready || !((frameNo + b.born) & 15))) { try { b.sync(); } catch (e) { console.warn('[rigbatch]', e); b.release(); batches.delete(b); b.root.userData.rb = 'off'; } }
      continue;
    }
    const root = b.root;
    if (cull && root.userData.rbCull) {
      const r = root.userData.rbCull, p = root.parent?.isScene ? root.position : root.getWorldPosition(_wp);
      const was = b.culled; b.culled = !visSees(p.x, p.y + r * .5, p.z, r); CULL.rigs++;
      if (b.culled) CULL.culled++; else { visStale(root); if (was) root.matrixWorldNeedsUpdate = true; } // (its subtree's matrices are old: all of them again)
    }
    if (b.culled && root.userData.rbCull) { if (!Object.prototype.hasOwnProperty.call(root, 'updateMatrixWorld')) root.updateMatrixWorld = rigMW; root.visible = false; root.userData.rbSkip = true; hid.push(root); continue; }
    if (root.userData.rbPause) { if (b.flashOn()) { b.show(true); shown.push(b); } continue; } // a passing look on the whole rig (entities.js: a monster's white hit blink): unchecked, and the merge carries on unchanged after it; drawn merged in the blink's material when it covers every merged part (flashOn), else part by part as before
    try { if (check && !(root.userData.rbLazy && b.ready && (frameNo + b.born) & 15)) { const t0 = performance.now(); b.sync(); ST.syncMs += performance.now() - t0; } b.show(true); shown.push(b); if (root.userData.rbGlow != null) b.glowOn(root.userData.rbGlow); } catch (e) { console.warn('[rigbatch]', e); b.show(false); b.release(); batches.delete(b); b.root.userData.rb = 'off'; }
  }
  if (!only && !R.fixed && R.scene) poolPre(R.scene, check, R.camera); // (items 2, 5: the main view only; a portrait or a preview draws each rig's own)
});
renderHooks.post.push(() => { poolPost(); for (const b of shown) { b.show(false); b.flashOff(); } shown = []; for (const r of hid) { r.visible = true; r.userData.rbSkip = false; } hid.length = 0; });

// a rig to batch (models.js animateRig: every character the game animates)
export function batchRig(r) {
  const root = r?.root; if (OFF || !root || root.userData.rb) return;
  stillDirty(root); // (perfmd166: a rig in a still group that stillgroups.js froze: that group is three's again)
  thawTree(root); // (cores: a rig in a town's subtree that freeze.js froze while it stood still is watched as it really is)
  const b = new RigBatch(root); root.userData.rb = b; batches.add(b);
}
// a rig taken out of the game for good (js/online/avatars.js remove): its merged copies let go at once
export function releaseRig(root) { const b = root?.userData.rb; if (!b || typeof b !== 'object') return; b.release(); batches.delete(b); root.userData.rb = null; }
export const rigBatchStats = () => { let p = 0, s = 0, bn = 0, w = 0, at = 0, ax = 0, big = 0; for (const b of batches) { p += b.proxies.length; s += b.sources.size; bn += b.skeleton?.bones.length || 0; if (!b.ready && b.root.visible && b.attached()) w++; if (b.atlas) { at++; ax += b.atlas.W * b.atlas.H; big = Math.max(big, b.atlas.W, b.atlas.H); } } return { rigs: batches.size, proxies: p, sources: s, bones: bn, watching: w, atlases: at, atlasMB: +(ax * 4 / 1048576).toFixed(1), atlasMax: big }; }; // (watching: shown rigs still drawn part by part, tools/perf.mjs waits them out)
// (tools/perf-probe.js) why a rig's parts are or aren't merged
export function rigBatchWhy(root) {
  const b = root?.userData.rb; if (!b || typeof b !== 'object') return null;
  let sample = null; const why = {}, detail = {}, add = (k) => { why[k] = (why[k] || 0) + 1; };
  const merged = b.sources;
  for (const o of b.snaps.keys()) {
    if (!o.isMesh) continue;
    let vis = true; for (let a = o; a; a = a.parent) if (!a.visible) vis = false;
    if (!vis) { add('hidden'); continue; }
    if (merged.has(o)) { add('merged'); continue; }
    if (b.live.has(o)) { add('live'); continue; }
    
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
      const desc = (x) => ({ name: x.name, cs: x.castShadow, rs: x.receiveShadow, ro: x.renderOrder, fc: x.frustumCulled, lm: x.layers.mask, hull: hasHull(x), merged: merged.has(x), keys: (Array.isArray(x.material) ? x.material : [x.material]).map((m) => matKey(m)), anchorIsLive: b.live.has(am[0]), anchorType: am[0].type + ':' + am[0].name, anchorRec: !!b.cache.get(am[0]) });
      sample = [desc(o), q && desc(q)];
    }
  }
  return { sample, why, detail, anchors: b.cache.size, moving: b.moving.size, live: b.live.size, proxies: b.proxies.length };
}

// opt2811 (Roy 28.11: "optimize the game to the max"): the shaders a rig's merge draws with (its parts' pixel-shaded twins drawn
// by themselves, their skinned twins and atlas looks on the merged meshes, the merged outline, the shadow's depth) were made the
// first time a merged rig was drawn, 0.5-2 s into play: a stall each. rigProbes(roots) gives tiny probes of exactly those
// materials, skinned where the merge's meshes are, casting as they do, for main.js warmWorld to draw under the loading screen
// (main pass and the sun's shadow pass) and keep (a program lives while a material using it does). Nothing of the rigs changes.
export function rigProbes(roots) {
  const grp = new THREE.Group(); grp.name = 'rbwarm'; if (OFF) return grp;
  const bone = new THREE.Bone(); grp.add(bone); const skel = new THREE.Skeleton([bone]);
  const geo = (skin) => {
    const g = new THREE.BufferGeometry(), n = 3, f = (k, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    f('position', 3); f('normal', 3); f('uv', 2);
    if (skin) { f('color', 3); f('atlasRect', 4); f('atlasMip', 2); f('lift', 1); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); f('skinWeight', 4); g.attributes.skinWeight.array.fill(.25); }
    return g;
  };
  const gP = geo(false), gS = geo(true), seen = new Set();
  const add = (mat, skin, cast, depth) => {
    const m = skin ? new THREE.SkinnedMesh(gS, mat) : new THREE.Mesh(gP, mat);
    if (skin) m.bind(skel, I4);
    m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; if (depth) m.customDepthMaterial = depth; m.raycast = () => {};
    grp.add(m);
  };
  for (const root of roots) root?.traverse((o) => {
    if (!o.isMesh || o.userData.outline || o.userData.rbProxy || Array.isArray(o.material) || o.isSkinnedMesh || o.isInstancedMesh) return;
    const m = pxTwin(o.material); if (!m || m.transparent || seen.has(m)) return; seen.add(m);
    const cut = m.alphaTest > 0 || m.alphaToCoverage;
    add(m, false, o.castShadow); // (a part drawn by itself)
    if (canAtlas(m, o.geometry)) { // (merged with an atlas: a copy as atlasMat makes it)
      const t = m.clone(); t.color.set(1, 1, 1); t.vertexColors = true; t.defines = Object.assign({}, m.defines, { RB_ATLAS: '' }); t.onBeforeCompile = atlasCompile; t.customProgramCacheKey = atlasKey; t.name = 'rbatlas';
      t.map = white(); add(t, true, o.castShadow, cut ? new CutDepth() : skinDepth());
    }
    add(skinTwin(m), true, o.castShadow, cut ? null : skinDepth()); // (merged as it is)
  });
  add(hullMat(), true, true, skinDepth()); add(shadowMat(THREE.BackSide), true, true, skinDepth()); add(shadowMat(THREE.FrontSide), true, true, skinDepth());
  return grp;
}

