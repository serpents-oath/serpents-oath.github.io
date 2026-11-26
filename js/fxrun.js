// perfmd166 increment 3 (ii) (coordinator 15.11: the Lost Grove with all five waves out drew ~40 calls for the hero's hit
// sparks and rings (fx.js impact), the red attack warnings (projectiles.js and the bosses') and the mage's skill effects
// (skills.js SkillFx.add: peacock, crown, bless aura) - each little transparent mesh or sprite one draw call of its own).
// Here, in the main view only, consecutive draws that three makes of such things are drawn as ONE: three sorts its
// transparent list as always (render order, then depth back to front); a draw of an effect is held instead of made, and
// held draws are made together, in the order they were held, as soon as the next draw is of something else (or the end of
// the list: a marker always sorted last). So nothing is drawn in another order than before: the same overlaps, the same
// blending. What three gives each draw as uniforms (the object's model-view matrix, its normal matrix, a sprite's
// matrix, rotation and centre, the material's colour, opacity, the effect steps of pxfx.js, the face it draws in a two-pass
// double-sided draw, its map's transform) goes in a uniform array instead, an entry per held draw, as the same 32-bit
// numbers, and the shader does the same sums with them (a vertex finds its draw's entry; flat varyings, never
// interpolated), so each pixel comes out as before.
// What may go in: a transparent MeshBasicMaterial (plain or pxify'd) or SpriteMaterial drawn on a plain mesh or sprite of
// at most 4,096 vertices, without maps other than its colour map, clipping, stencil, morphs, or a mirrored matrix; things
// held together share every setting but those per-draw numbers and their colour map (up to 8 textures a draw, each draw
// sampling its own). Switch: ?fxrun=0 (or ?opt166=0).
import * as THREE from './three.module.min.js';
import { renderHooks, OPT166 } from './render.js';

// perfmd166 (coordinator 17.11: an ultimate's hit sparks, hitfx.js, 13-26 draws at its peak in an 8-foe fight): a blow's
// sparks are plain-blended and its flash additive, all sorted back to front, so a run broke at every flash. FXBLEND puts
// plain (NormalBlending) and additive (AdditiveBlending) sprites under one key: the run blends with ONE, ONE_MINUS_SRC_ALPHA
// and each draw's colour leaves the shader clamped to 0..1 (as the blender clamps a source for an 8-bit target) and
// multiplied by its alpha, its alpha kept for a plain one and 0 for an additive one: src*a + dst*(1-a) and src*a + dst, the
// sums the two blend modes make; alpha a + dstA*(1-a) as before, an additive draw's dstA kept where three's gives
// min(1, a*a + dstA): the same over the opaque frame (alpha 1). The same draws in the same order. Switch: ?fxblend=0.
export const FXBLEND = { on: !(typeof location !== 'undefined' && /[?&]fxblend=0\b/.test(location.search)) };
const uniBlend = (o, m) => FXBLEND.on && o.isSprite === true && !m.premultipliedAlpha && !m.dithering && (m.blending === THREE.NormalBlending || m.blending === THREE.AdditiveBlending) && m.blendEquation === THREE.AddEquation;
export const FXRUN = { on: OPT166.on && !(typeof location !== 'undefined' && /[?&]fxrun=0\b/.test(location.search)), runs: 0, held: 0, heldS: 0, heldPx: 0, saved: 0, late: 0, frames: 0, atlasWrites: 0, atlasUploads: 0 };
// FACEMERGE (towns2, Roy 26.11: FPS drops in the masters' towns; of a square's ~110 view draws 33-44 were the townsfolk's painted
// faces: two eyes, two brows and a mouth a face, each a see-through MeshToonMaterial patch with a polygon offset and no depth
// write, which rigbatch.js never merges, and an earlier merge of them (perfmd166 increment 5 (b)) moved 1-5 pixels a frame
// because it wrote their vertices again in another space). Here they are held as the effects are: the same vertices, each
// draw's own model-view and normal matrix as the same 32-bit numbers, its own texture and colour, in three's own order, so
// the same pixels; three's lit (toon) shader as it is, the normal turned by the draw's matrix. Only a rig's face patches
// (userData.hd, models.js hdFace / pxFace) that take no shadow, never the hero's own (FACEMERGE.hero, set by main.js).
// OFF unless ?facemerge=1 (Roy decides with the numbers in the ledger).
export const FACEMERGE = { on: typeof location !== 'undefined' && /[?&]facemerge=1\b/.test(location.search), hero: null, held: 0 };
let heroSeen = null, ownCache = new WeakMap();
function heroOwns(o) { // is this patch on the hero's rig (found once a patch; found again when the hero's rig is another)
  if (FACEMERGE.hero !== heroSeen) { heroSeen = FACEMERGE.hero; ownCache = new WeakMap(); }
  let v = ownCache.get(o);
  if (v === undefined) { v = false; if (heroSeen) for (let a = o; a; a = a.parent) if (a === heroSeen) { v = true; break; } ownCache.set(o, v); }
  return v;
}
// a face patch's key (the lit material's settings that are the program's or the GL state's), kept per material while those hold
// (the defines a face patch may carry: three's own of the toon material, and render.js's pixel shading of a character's
// materials (pxTwin), which is read in three's patched chunks alone: no uniform of its own)
const onlyToon = (d) => { for (const k in d) if (k !== 'TOON' && k !== 'PXSHADE') return false; return true; };
const toonKeys = new WeakMap();
function toonKey(m, col) {
  const g = m.gradientMap ? m.gradientMap.id : -1, e = m.emissive.getHex(), t = m.map, px = m.defines && m.defines.PXSHADE !== undefined;
  let k = toonKeys.get(m);
  if (k && k.g === g && k.e === e && k.px === px && k.ei === m.emissiveIntensity && k.fs === m.flatShading && k.col === col && k.bl === m.blending && k.dt === m.depthTest && k.dw === m.depthWrite && k.df === m.depthFunc && k.cw === m.colorWrite && k.po === m.polygonOffset && k.pf === m.polygonOffsetFactor && k.pu === m.polygonOffsetUnits
    && k.at === m.alphaTest && k.tm === m.toneMapped && k.fog === m.fog && k.di === m.dithering && k.vc === m.vertexColors && k.pm === m.premultipliedAlpha && k.cs === (t ? t.colorSpace : '') && k.ch === (t ? t.channel : -1) && k.be === m.blendEquation && k.bs === m.blendSrc && k.bd === m.blendDst && k.atc === m.alphaToCoverage
    && k.bsa === m.blendSrcAlpha && k.bda === m.blendDstAlpha && k.bea === m.blendEquationAlpha) return k.key;
  k = { g, e, px, ei: m.emissiveIntensity, fs: m.flatShading, col, bl: m.blending, dt: m.depthTest, dw: m.depthWrite, df: m.depthFunc, cw: m.colorWrite, po: m.polygonOffset, pf: m.polygonOffsetFactor, pu: m.polygonOffsetUnits, at: m.alphaTest, tm: m.toneMapped, fog: m.fog, di: m.dithering, vc: m.vertexColors, pm: m.premultipliedAlpha,
    cs: t ? t.colorSpace : '', ch: t ? t.channel : -1, be: m.blendEquation, bs: m.blendSrc, bd: m.blendDst, atc: m.alphaToCoverage, bsa: m.blendSrcAlpha, bda: m.blendDstAlpha, bea: m.blendEquationAlpha, key: '' };
  k.key = 'T' + col + (px ? 'x' : '') + '|' + g + ',' + e + ',' + k.ei + ',' + k.fs + '|' + k.bl + ',' + k.bs + ',' + k.bd + ',' + k.be + ',' + k.bsa + ',' + k.bda + ',' + k.bea + ',' + k.pm + '|' + k.dt + k.dw + k.df + k.cw + '|' + k.po + ',' + k.pf + ',' + k.pu + '|' + k.at + k.atc + k.tm + k.fog + k.di + k.vc + '|' + (t ? mapKey(t) : '-');
  toonKeys.set(m, k); return k.key;
}
const MAXV = 4096;
const MBO = THREE.Material.prototype.onBeforeCompile;
let ren = null, orig = null, active = false, cam = null;
const pend = []; let pendKey = null, pendScene = null; const pendMaps = []; // (the run's textures, in the order first held)
const spares = []; // entry records, reused
const proxy = new THREE.Mesh(); proxy.matrixAutoUpdate = false; proxy.frustumCulled = false; proxy.name = 'fxrun';
proxy.modelViewMatrix.identity(); proxy.normalMatrix.identity();
// the end marker: a group sorted after everything (its render order is its children's group order), one empty mesh in it
const END = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, colorWrite: false }));
END.frustumCulled = false; END.renderOrder = 1e9; END.layers.enableAll(); END.name = 'fxrunEnd'; END.raycast = () => {};
const ENDG = new THREE.Group(); ENDG.renderOrder = 1e9; ENDG.layers.enableAll(); ENDG.name = 'fxrunEnd'; ENDG.add(END);

// the key of a draw that may be held (null: draw it as it is). Everything three bakes into the program or the GL state
// for this draw, but not the numbers that go per vertex
// (why a draw was not held, for perf158 FXWHY: the condition's start)
export const FXWHY = { r: '' }; const nope = (r) => { FXWHY.r = r; return null; };
export const fxKey = (o, m, g, grp) => keyOf(o, m, g, grp);
// a colour map: only what changes the program (its colour space, its uv channel); which texture it is goes per draw, up to
// NT textures a run (each bound to a unit of its own, the draw's index picking it: each draw samples its own texture at its
// own uv, as its own draw did). (The monsters' HP plates, entities.js: each its own canvas, a pack's plates one draw.)
const NT = 8;
const mapKey = (t) => t.colorSpace + ',' + t.channel;
function keyOf(o, m, g, grp) {
  if (!m || Array.isArray(m) || m.transparent !== true || m.visible === false) return nope('opaque/multi');
  const spr = o.isSprite === true;
  if (spr) { if (m.type !== 'SpriteMaterial') return nope('not sprite mat'); }
  const toon = !spr && m.type === 'MeshToonMaterial';
  if (toon) { if (!FACEMERGE.on || !o.isMesh || o.userData.hd !== true || o.receiveShadow || o.isSkinnedMesh || o.isInstancedMesh || o.isBatchedMesh || m.wireframe || m.normalMap || m.bumpMap || m.emissiveMap || m.displacementMap || m.userData.pxU || m.side !== THREE.FrontSide || m.onBeforeCompile !== MBO || heroOwns(o)) return nope('lit'); }
  else if (!spr) { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isBatchedMesh || m.type !== 'MeshBasicMaterial' || m.wireframe) return nope('not plain mesh/basic'); }
  if ((m.map && (m.map.isVideoTexture || m.map.isCubeTexture || m.map.isData3DTexture || m.map.isDataArrayTexture || m.map.isCompressedTexture)) || m.alphaMap || m.envMap || m.lightMap || m.aoMap || m.specularMap || m.alphaHash || m.clipping || (m.clippingPlanes && m.clippingPlanes.length) || m.stencilWrite || (m.defines && !(toon && onlyToon(m.defines)) && Object.keys(m.defines).length)) return nope('extra maps/clip/defines');
  const px = m.userData.pxU;
  if (m.onBeforeCompile !== MBO && !px) return nope('own onBeforeCompile');
  if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender && !spr) { /* (it has already run: what it set is read now) */ }
  const pos = g.attributes.position; if (!pos || pos.itemSize !== 3 || pos.count > MAXV || (g.index && g.index.count > MAXV * 3)) return nope('geometry size');
  if (g.morphAttributes.position || g.morphAttributes.normal || g.morphAttributes.color) return nope('morphs');
  if (!spr && !toon && o.matrixWorld.determinant() < 0) return nope('mirrored'); // (FACEMERGE: a mirrored face patch is held, its facing turned per draw: hold)
  const col = m.vertexColors && g.attributes.color ? g.attributes.color.itemSize : 0;
  if (col && col !== 3 && col !== 4) return nope('colour size');
  if (toon) return toonKey(m, col);
  return (spr ? 'S' + (m.sizeAttenuation ? 1 : 0) : 'M' + col + (px ? 'p' : '')) + '|' + (uniBlend(o, m) ? 'U' : m.blending + ',' + m.blendSrc + ',' + m.blendDst + ',' + m.blendEquation + ',' + m.blendSrcAlpha + ',' + m.blendDstAlpha + ',' + m.blendEquationAlpha + ',' + m.premultipliedAlpha)
    + '|' + m.depthTest + m.depthWrite + m.depthFunc + m.colorWrite + '|' + m.polygonOffset + ',' + m.polygonOffsetFactor + ',' + m.polygonOffsetUnits + '|' + m.alphaTest + m.alphaToCoverage + m.toneMapped + m.fog + m.dithering + m.vertexColors
    + '|' + (m.map ? mapKey(m.map) : '-');
}
// a held draw: what it draws (its geometry's range, as three would) and its per-draw numbers, read now
function hold(o, m, g, grp) {
  const e = spares.pop() || { mv: new Float32Array(16), nm: new Float32Array(9), co: new Float32Array(4), px: new Float32Array(4), s0: new Float32Array(3), s1: new Float32Array(3), rc: new Float32Array(3), mt: new Float32Array(6) };
  e.o = o; e.m = m; e.g = g;
  const ix = g.index, pos = g.attributes.position, d = g.drawRange;
  let f = d.start, p = d.start + d.count;
  if (grp) { f = Math.max(f, grp.start); p = Math.min(p, grp.start + grp.count); }
  if (ix) { f = Math.max(f, 0); p = Math.min(p, ix.count); } else { f = Math.max(f, 0); p = Math.min(p, pos.count); }
  e.f = f; e.n = Math.max(0, Math.floor((p - f) / 3) * 3);
  e.mv.set(o.modelViewMatrix.elements);
  e.co[0] = m.color.r; e.co[1] = m.color.g; e.co[2] = m.color.b; e.co[3] = m.opacity;
  const u = m.userData.pxU;
  e.px[0] = u ? u.mode.value : 0; e.px[1] = u ? u.inner.value : (m.blending === THREE.AdditiveBlending && uniBlend(o, m) ? 1 : 0); e.px[2] = u ? u.lift.value : 0; e.px[3] = m.side; // (the face it draws: three's two-pass draw sets Back, then Front; px[1] of a sprite under FXBLEND: 1 additive)
  if (o.isSprite) { const w = o.matrixWorld.elements; e.s0[0] = w[0]; e.s0[1] = w[1]; e.s0[2] = w[2]; e.s1[0] = w[4]; e.s1[1] = w[5]; e.s1[2] = w[6]; e.rc[0] = m.rotation; e.rc[1] = o.center.x; e.rc[2] = o.center.y; }
  else if (u || m.isMeshToonMaterial) e.nm.set(o.normalMatrix.elements);
  if (m.isMeshToonMaterial) e.px[1] = o.matrixWorld.determinant() < 0 ? 1 : 0; // (FACEMERGE: a mirrored patch: three draws it with the front face turned (clockwise); the run's shader turns gl_FrontFacing the same way)
  const t = m.map; e.mi = 0; if (t) { e.mi = pendMaps.indexOf(t); if (e.mi < 0) { e.mi = pendMaps.length; pendMaps.push(t); } if (t.matrixAutoUpdate) t.updateMatrix(); const q = t.matrix.elements; e.mt[0] = q[0]; e.mt[1] = q[1]; e.mt[2] = q[3]; e.mt[3] = q[4]; e.mt[4] = q[6]; e.mt[5] = q[7]; } // (its map's transform, as three would set it)
  pend.push(e); FXRUN.held++; if (o.isSprite) FXRUN.heldS++; else if (u) FXRUN.heldPx++; else if (m.isMeshToonMaterial) FACEMERGE.held++;
}

// A run is drawn from a fixed empty geometry by vertex number (gl_VertexID). The held draws' numbers go as uniforms (three
// sets them in the draw, as it sets its own); their vertices are read from an atlas texture that holds each geometry
// range once (as three would draw it: indexed, its draw range), written when a geometry is first seen or has changed.
// (A texture written in the middle of the frame's drawing stops the GPU's pass: on the development machine a run's
// fresh data texture cost more than all the draws it saved; geometries change rarely, a geometry that keeps changing (a
// trail) is left to draw by itself.) Each run of a frame has its own material per key (its uniform array).
const W = 1024, VT = 4, ET = 15, CAPV = 16384, AROWS = 128; // (texels a vertex; vec4s a held draw; vertices a run; atlas rows: 32,768 vertices)
let NE = 16; // (held draws a run at most: as the vertex shader's uniform vectors allow, set at install)
const DRAWG = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(CAPV * 3), 3));
const DRAWG4 = DRAWG.clone().setAttribute('color', new THREE.BufferAttribute(new Float32Array(4), 4)); // (a key with four-part vertex colours: three's define reads the geometry's colour size; the shader reads it from the atlas)
DRAWG.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); DRAWG4.boundingSphere = DRAWG.boundingSphere;
const ATL = new THREE.DataTexture(new Float32Array(W * AROWS * 4), W, AROWS, THREE.RGBAFormat, THREE.FloatType);
ATL.minFilter = ATL.magFilter = THREE.NearestFilter; ATL.generateMipmaps = false; ATL.needsUpdate = true;
const atl = { top: 0, at: new Map(), dirty0: Infinity, dirty1: -1, resets: 0, full: false, wrote: [] }; // (at: geometry range -> { base, ver, n, ch, seen, up })
const volatile = new WeakSet(); // geometries that keep changing: drawn by themselves
const gver = (g) => { let v = g.index ? g.index.version : 0; for (const k in g.attributes) { const a = g.attributes[k]; v += (a.isInterleavedBufferAttribute ? a.data.version : a.version) * 7; } return v; };
// a held draw's vertices in the atlas: their base vertex once they are on the GPU, else -1 (then it is drawn by itself this
// frame, in its place; what was written goes up before the next frame is drawn)
const ACAP = W * AROWS / VT;
function atlasOf(e, spr) {
  // (16.11, the skills agents' report: skillkit voxel()'s ink is the body's own geometry without vertex colours, drawn
  // first: under one key the body then read the ink's copy, colour 0, black. A copy with colours is kept apart)
  const g = e.g, ca = !spr && e.m.vertexColors ? g.attributes.color : null, k = g.id + ':' + e.f + ':' + e.n + (ca ? ':c' : ''), ver = gver(g); let a = atl.at.get(k);
  if (a && a.ver === ver) { a.seen = frameNoF; return a.up ? a.base : -1; }
  if (a) { a.ch++; if (a.ch > 2 && frameNoF - a.seen < 60) { volatile.add(g); return -1; } } // (changed again soon after: a trail, a sweep)
  if (!a || a.n !== e.n) {
    if (atl.top + e.n > ACAP) { atl.full = true; return -1; } // (full: started again before the next frame)
    a = { base: atl.top, ver, n: e.n, ch: a ? a.ch : 0, seen: frameNoF, up: false }; atl.top += e.n; atl.at.set(k, a);
  }
  a.ver = ver; a.seen = frameNoF; a.up = false; atl.wrote.push(a);
  const D = ATL.image.data, ix = g.index, pa = g.attributes.position, ua = g.attributes.uv, na = g.attributes.normal;
  for (let q = 0; q < e.n; q++) {
    const vi = ix ? ix.getX(e.f + q) : e.f + q, o = (a.base + q) * VT * 4;
    D[o] = pa.getX(vi); D[o + 1] = pa.getY(vi); D[o + 2] = pa.getZ(vi); D[o + 3] = 0;
    if (ua) { D[o + 4] = ua.getX(vi); D[o + 5] = ua.getY(vi); } else D[o + 4] = D[o + 5] = 0;
    if (na) { D[o + 8] = na.getX(vi); D[o + 9] = na.getY(vi); D[o + 10] = na.getZ(vi); } else D[o + 8] = D[o + 9] = D[o + 10] = 0;
    if (ca) { D[o + 12] = ca.getX(vi); D[o + 13] = ca.getY(vi); D[o + 14] = ca.getZ(vi); D[o + 15] = ca.itemSize === 4 ? ca.getW(vi) : 1; } else { D[o + 12] = D[o + 13] = D[o + 14] = 0; D[o + 15] = 1; }
  }
  atl.dirty0 = Math.min(atl.dirty0, a.base); atl.dirty1 = Math.max(atl.dirty1, a.base + e.n); FXRUN.atlasWrites++;
  return -1;
}
// before the frame is drawn: what the last frame wrote goes to the GPU now (never in the middle of the frame's drawing), as
// whole rows straight from the array (WebGL2's source offset). (Not three's update ranges: those read the GL's unpack state
// back first, and a read of GL state waits for the GPU to finish everything sent before: ~0.4-0.8 s a frame in the grove.)
function atlasUpload(r) {
  if (atl.full) { atl.full = false; atlasCompact(); }
  if (atl.dirty1 < 0) return;
  const gl = r.getContext(), p = r.properties.get(ATL);
  if (!p.__webglTexture) { r.initTexture(ATL); } // (the first time: three makes it, all of it uploaded)
  else {
    const r0 = Math.floor(atl.dirty0 * VT / W), r1 = Math.floor((atl.dirty1 * VT - 1) / W);
    r.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); // (three sets these again at each upload of its own)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, W, r1 - r0 + 1, gl.RGBA, gl.FLOAT, ATL.image.data, r0 * W * 4);
  }
  for (const a of atl.wrote) a.up = true; atl.wrote.length = 0;
  atl.dirty0 = Infinity; atl.dirty1 = -1; FXRUN.atlasUploads++;
}
// the atlas full: the ranges drawn in the last frames moved down together, the rest let go (when that frees a quarter of
// it; else it stays full and what is new is drawn by itself)
function atlasCompact() {
  const live = []; let n = 0;
  for (const [k, a] of atl.at) if (frameNoF - a.seen <= 2) { live.push([k, a]); n += a.n; }
  if (atl.top - n < ACAP / 4) return;
  live.sort((x, y) => x[1].base - y[1].base);
  const D = ATL.image.data; let top = 0; atl.at.clear();
  for (const [k, a] of live) { if (a.base !== top) D.copyWithin(top * VT * 4, a.base * VT * 4, (a.base + a.n) * VT * 4); a.base = top; top += a.n; atl.at.set(k, a); }
  atl.top = top; atl.resets++;
  if (top > 0) { atl.dirty0 = 0; atl.dirty1 = Math.max(atl.dirty1, top); }
}
let frameNoF = 0;
const slotsF = []; let slotN = 0;
function slotFor() { let S = slotsF[slotN]; if (!S) S = slotsF[slotN] = { mats: new Map() }; slotN++; return S; }
const HEAD = (col) => `uniform highp sampler2D fxA;
uniform vec4 fxD[ ${NE * ET} ];
uniform int fxN;
flat varying vec4 vFxCO;
flat varying vec4 vFxPx;
flat varying float vFxMI;
vec3 fxP; vec2 fxUv; vec3 fxN3; ${col === 4 ? 'vec4' : 'vec3'} fxC; mat4 fxM; mat3 fxNM; vec3 fxS0; vec3 fxS1; vec3 fxRC; mat3 fxMT;
vec4 fxT( int i ) { return texelFetch( fxA, ivec2( i % ${W}, i / ${W} ), 0 ); }
void fxLoad() {
  int k = 0;
  for ( int i = 1; i < ${NE}; i ++ ) { if ( i >= fxN || float( gl_VertexID ) < fxD[ i * ${ET} + 12 ].x ) break; k = i; }
  int d = k * ${ET}; vec4 hd = fxD[ d + 12 ];
  int b = ( int( hd.y ) + gl_VertexID - int( hd.x ) ) * ${VT};
  fxP = fxT( b ).xyz; fxUv = fxT( b + 1 ).xy; fxN3 = fxT( b + 2 ).xyz; fxC = fxT( b + 3 )${col === 4 ? '' : '.xyz'};
  fxM = mat4( fxD[ d ], fxD[ d + 1 ], fxD[ d + 2 ], fxD[ d + 3 ] );
  fxNM = mat3( fxD[ d + 4 ].xyz, fxD[ d + 5 ].xyz, fxD[ d + 6 ].xyz );
  vFxCO = fxD[ d + 7 ]; vFxPx = fxD[ d + 8 ];
  fxS0 = fxD[ d + 9 ].xyz; fxS1 = fxD[ d + 10 ].xyz; fxRC = fxD[ d + 11 ].xyz;
  vec4 t0 = fxD[ d + 13 ], t1 = fxD[ d + 14 ]; fxMT = mat3( t0.x, t0.y, 0.0, t0.z, t0.w, 0.0, t1.x, t1.y, 1.0 ); vFxMI = t1.z;
}
#define position fxP
#define uv fxUv
#define normal fxN3
#define color fxC
`;
function matFor(S, key, e) {
  let mm = S.mats.get(key); if (mm) return mm;
  const m = e.m, spr = e.o.isSprite, px = !spr && !!m.userData.pxU, ob = px ? m.onBeforeCompile : null, col = !spr && m.vertexColors && e.g.attributes.color ? e.g.attributes.color.itemSize : 3;
  if (spr) {
    mm = new THREE.MeshBasicMaterial({ map: m.map, transparent: true, fog: m.fog, toneMapped: m.toneMapped, alphaTest: m.alphaTest, depthTest: m.depthTest, depthWrite: m.depthWrite, colorWrite: m.colorWrite });
    for (const k of ['blending', 'blendSrc', 'blendDst', 'blendEquation', 'blendSrcAlpha', 'blendDstAlpha', 'blendEquationAlpha', 'premultipliedAlpha', 'depthFunc', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'alphaToCoverage', 'dithering']) mm[k] = m[k];
  } else { mm = m.clone(); mm.userData = {}; if (m.isMeshToonMaterial && m.defines) mm.defines = Object.assign({}, m.defines); } // (FACEMERGE: a twin's defines are its own, see onlyToon)
  mm.side = THREE.DoubleSide; mm.forceSinglePass = true; mm.name = 'fxrun';
  const uni = spr && key.includes('|U|');
  if (uni) { mm.blending = THREE.CustomBlending; mm.blendEquation = mm.blendEquationAlpha = THREE.AddEquation; mm.blendSrc = mm.blendSrcAlpha = THREE.OneFactor; mm.blendDst = mm.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; mm.premultipliedAlpha = true; }
  const sizeAtt = spr && m.sizeAttenuation, U = { fxA: { value: ATL }, fxD: { value: new Float32Array(NE * ET * 4) }, fxN: { value: 0 } }; for (let t = 1; t < NT; t++) U['fxM' + t] = { value: null };
  mm.userData.U = U;
  mm.onBeforeCompile = (sh, r) => {
    if (ob) ob.call(m, sh, r);
    sh.uniforms.fxA = U.fxA; sh.uniforms.fxD = U.fxD; sh.uniforms.fxN = U.fxN; for (let t = 1; t < NT; t++) sh.uniforms['fxM' + t] = U['fxM' + t];
    let v = HEAD(col) + sh.vertexShader;
    const proj = spr
      ? `vec4 mvPosition = fxM[ 3 ];
	vec2 scale = vec2( length( fxS0 ), length( fxS1 ) );
	${sizeAtt ? '' : 'bool isPerspective = isPerspectiveMatrix( projectionMatrix );\n\tif ( isPerspective ) scale *= - mvPosition.z;'}
	vec2 alignedPosition = ( position.xy - ( fxRC.yz - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( fxRC.x ) * alignedPosition.x - sin( fxRC.x ) * alignedPosition.y;
	rotatedPosition.y = sin( fxRC.x ) * alignedPosition.x + cos( fxRC.x ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;`
      : `vec4 mvPosition = vec4( transformed, 1.0 );
	mvPosition = fxM * mvPosition;
	gl_Position = projectionMatrix * mvPosition;`;
    if (!v.includes('#include <project_vertex>') || !v.includes('void main() {')) throw new Error('fxrun: unexpected vertex shader');
    if (m.map && !v.includes('#include <uv_vertex>')) throw new Error('fxrun: no uv_vertex');
    v = v.replace('void main() {', 'void main() {\n\tfxLoad();').replace('#include <project_vertex>', proj).replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv = ( fxMT * vec3( MAP_UV, 1 ) ).xy;\n#endif'); // (the map's transform: this draw's)
    if (px) v = v.replace('normalize(normalMatrix * normal)', 'normalize(fxNM * normal)');
    if (m.isMeshToonMaterial) { // (FACEMERGE: the lit shader's normal, turned by this draw's normal matrix)
      const DN = THREE.ShaderChunk.defaultnormal_vertex, at = 'transformedNormal = normalMatrix * transformedNormal;';
      if (!DN.includes(at) || !v.includes('#include <defaultnormal_vertex>')) throw new Error('fxrun: unexpected normal chunk');
      v = v.replace('#include <defaultnormal_vertex>', DN.replace(at, 'transformedNormal = fxNM * transformedNormal;'));
    }
    sh.vertexShader = v;
    let f = 'flat varying vec4 vFxCO;\nflat varying vec4 vFxPx;\nflat varying float vFxMI;\n' + sh.fragmentShader;
    if (m.map) { // (the draw's own texture: the same texture2D at the same uv, on the unit of its texture)
      const MF = THREE.ShaderChunk.map_fragment, at = 'texture2D( map, vMapUv )';
      if (!MF.includes(at) || !f.includes('#include <map_fragment>') || !f.includes('void main() {')) throw new Error('fxrun: unexpected map chunk');
      let fn = 'uniform sampler2D ' + Array.from({ length: NT - 1 }, (_, t) => 'fxM' + (t + 1)).join(', ') + ';\nvec4 fxTex( vec2 u ) {\n\tint i = int( vFxMI + 0.5 );\n\tif ( i == 0 ) return texture2D( map, u );\n';
      for (let t = 1; t < NT; t++) fn += '\tif ( i == ' + t + ' ) return texture2D( fxM' + t + ', u );\n';
      fn += '\treturn vec4( 0.0 );\n}\n';
      f = f.replace('void main() {', fn + 'void main() {').replace('#include <map_fragment>', MF.replace(at, 'fxTex( vMapUv )'));
    }
    if (px) f = f.replace('uniform float pxMode;\nuniform float pxInner;\nuniform float pxLift;', '#define pxMode vFxPx.x\n#define pxInner vFxPx.y\n#define pxLift vFxPx.z');
    if (!f.includes('vec4 diffuseColor = vec4( diffuse, opacity );')) throw new Error('fxrun: no diffuseColor');
    if (m.isMeshToonMaterial) { // (FACEMERGE: the facing three would see, a mirrored patch's turned (vFxPx.y); its lit normal not turned over: three's own program for a one-sided patch never turns it)
      const NB = THREE.ShaderChunk.normal_fragment_begin, at = 'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;';
      if (!NB.includes(at) || !f.includes('#include <normal_fragment_begin>')) throw new Error('fxrun: unexpected normal_fragment chunk');
      f = f.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'bool fxF = ( vFxPx.y > 0.5 ) != gl_FrontFacing;\n\tif ( ( vFxPx.w < 0.5 && ! fxF ) || ( vFxPx.w > 0.5 && vFxPx.w < 1.5 && fxF ) ) discard;\n\tvec4 diffuseColor = vFxCO;')
        .replace('#include <normal_fragment_begin>', NB.replace(at, 'float faceDirection = fxF ? 1.0 : - 1.0;'));
    } else f = f.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'if ( ( vFxPx.w < 0.5 && ! gl_FrontFacing ) || ( vFxPx.w > 0.5 && vFxPx.w < 1.5 && gl_FrontFacing ) ) discard;\n\tvec4 diffuseColor = vFxCO;');
    if (uni) { if (!f.includes('#include <premultiplied_alpha_fragment>')) throw new Error('fxrun: no premultiplied_alpha'); f = f.replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor = clamp( gl_FragColor, 0.0, 1.0 );\n\t#include <premultiplied_alpha_fragment>\n\tif ( vFxPx.y > 0.5 ) gl_FragColor.a = 0.0;'); }
    sh.fragmentShader = f;
  };
  const pk = 'fxrun4|' + NE + '|' + NT + '|' + key;
  mm.customProgramCacheKey = () => pk; // (the program: the key; the textures are uniforms)
  if (S.mats.size >= 48) { const [k0, m0] = S.mats.entries().next().value; m0.dispose(); S.mats.delete(k0); } // (a run slot keeps its 48 latest)
  S.mats.set(key, mm);
  return mm;
}
let pendV = 0;
function drawAlone(e, scene) { // drawn as three would have, its face as it was then
  const m = e.m, side = m.side; // (render.js's split turns these sides over the same way, without a program change)
  m.side = e.px[3];
  try { orig.call(ren, cam, scene, e.g, m, e.o, e.grp || null); } finally { m.side = side; }
}
function flush() {
  const n0 = pend.length; if (!n0) return;
  const key = pendKey, scene = pendScene; pendKey = null; pendV = 0;
  if (n0 === 1) { const e = pend.pop(); pendMaps.length = 0; drawAlone(e, scene); release(e); return; }
  const spr = pend[0].o.isSprite;
  // in the order held: those whose vertices are on the GPU together, one not yet there by itself in its place
  let i0 = 0;
  for (let i = 0; i < n0; i++) {
    const e = pend[i]; e.base = atlasOf(e, spr);
    if (e.base < 0) { if (i > i0) drawRun(i0, i, key, scene); drawAlone(e, scene); i0 = i + 1; }
  }
  if (n0 > i0) drawRun(i0, n0, key, scene);
  for (const e of pend) release(e); pend.length = 0; pendMaps.length = 0;
}
function drawRun(i0, i1, key, scene) {
  if (i1 - i0 === 1) { drawAlone(pend[i0], scene); return; }
  const S = slotFor(), e0 = pend[i0], mm = matFor(S, key, e0), U = mm.userData.U, D = U.fxD.value;
  let w = 0, ei = 0;
  for (let i = i0; i < i1; i++) {
    const e = pend[i], b = ei * ET * 4;
    D.set(e.mv, b); const nm = e.nm; D[b + 16] = nm[0]; D[b + 17] = nm[1]; D[b + 18] = nm[2]; D[b + 20] = nm[3]; D[b + 21] = nm[4]; D[b + 22] = nm[5]; D[b + 24] = nm[6]; D[b + 25] = nm[7]; D[b + 26] = nm[8];
    D.set(e.co, b + 28); D.set(e.px, b + 32); D[b + 36] = e.s0[0]; D[b + 37] = e.s0[1]; D[b + 38] = e.s0[2]; D[b + 40] = e.s1[0]; D[b + 41] = e.s1[1]; D[b + 42] = e.s1[2]; D[b + 44] = e.rc[0]; D[b + 45] = e.rc[1]; D[b + 46] = e.rc[2];
    D[b + 48] = w; D[b + 49] = e.base; const mt = e.mt; D[b + 52] = mt[0]; D[b + 53] = mt[1]; D[b + 54] = mt[2]; D[b + 55] = mt[3]; D[b + 56] = mt[4]; D[b + 57] = mt[5]; D[b + 58] = e.mi;
    w += e.n; ei++;
  }
  U.fxN.value = ei;
  const G = e0.o.isSprite !== true && e0.m.vertexColors && e0.g.attributes.color?.itemSize === 4 ? DRAWG4 : DRAWG; G.setDrawRange(0, w);
  if (pendMaps.length) { if (mm.map !== pendMaps[0]) mm.map = pendMaps[0]; for (let t = 1; t < NT; t++) U['fxM' + t].value = pendMaps[t] || null; }
  proxy.geometry = G; proxy.material = mm;
  orig.call(ren, cam, scene, G, mm, proxy, null);
  FXRUN.runs++; FXRUN.saved += ei - 1;
}
function release(e) { e.o = e.m = e.g = null; spares.push(e); }

function install(r) {
  if (ren === r) return;
  ren = r; orig = r.renderBufferDirect;
  { const gl = r.getContext(); NE = Math.max(4, Math.min(32, Math.floor((gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) - 96) / ET))); } // (three's own uniforms leave room)
  r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if (!active || camera !== cam) { if (pend.length) flush(); return orig.apply(this, arguments); }
    if (object === END) { flush(); return; }
    const k = keyOf(object, material, geometry, group);
    if (k === null) { if (pend.length) flush(); return orig.apply(this, arguments); }
    if (volatile.has(geometry)) { if (pend.length) flush(); return orig.apply(this, arguments); } // (a geometry that keeps changing)
    if (pend.length && (k !== pendKey || scene !== pendScene || pend.length >= NE || (material.map && pendMaps.length >= NT && !pendMaps.includes(material.map)))) flush();
    pendKey = k; pendScene = scene; hold(object, material, geometry, group); const e = pend[pend.length - 1]; e.grp = group;
    if (pendV + e.n > CAPV && pend.length > 1) { pend.pop(); const t = material.map; flush(); pend.push(e); pendKey = k; pendScene = scene; if (t) { pendMaps.push(t); e.mi = 0; } }
    pendV += e.n;
  };
}
renderHooks.pre.push((R) => {
  active = false;
  if (!FXRUN.on && ENDG.parent && !R.only && !R.fixed) ENDG.removeFromParent(); // (off: nothing of it in the scene)
  if (!FXRUN.on || R.only || R.fixed || !R.scene || !R.renderer || !R.camera) return;
  install(R.renderer); atlasUpload(R.renderer);
  if (ENDG.parent !== R.scene) R.scene.add(ENDG);
  cam = R.camera; active = true; slotN = 0; frameNoF++; FXRUN.frames++;
});
renderHooks.post.push(() => { if (active && pend.length) { FXRUN.late++; flush(); } active = false; });
// skills v4 warm-up (coordinator 17.11; js/skillsv4/warm.js): for each piece given, the run material three would draw it with in a
// batched run (its key, as keyOf reads it), made ahead so it can be compiled before the first cast; kept (never disposed), so three
// keeps the program. Returns the new ones (meshes on the run geometry, nothing in the scene); a key already made is not made again.
const WARM = new Map();
export function fxrunWarm(objs) {
  const out = [];
  for (const o of objs) {
    const m = o?.material, g = o?.geometry; if (!m || !g || Array.isArray(m)) continue;
    let k = null; try { k = keyOf(o, m, g, null); } catch { k = null; }
    if (!k || WARM.has(k)) continue;
    let mm = null; try { mm = matFor({ mats: new Map() }, k, { m, o, g }); } catch { mm = null; } if (!mm) continue;
    const G = !o.isSprite && m.vertexColors && g.attributes.color?.itemSize === 4 ? DRAWG4 : DRAWG;
    const x = new THREE.Mesh(G, mm); x.frustumCulled = false; x.matrixAutoUpdate = false; WARM.set(k, x); out.push(x);
  }
  return out;
}
export function fxrunStats() { return { ...FXRUN, slots: slotsF.length, NE, atlasTop: atl.top, atlasResets: atl.resets }; }
