// World visual upgrade, the modular kit base (Roy 06.11, SerpentsOath_Instructions.md sections 2, 3 and 5 "Essential
// modular building kit"). Everything here is procedural: no model files, no image files. A builder returns the asset
// contract the world already uses (props.js: { root, colliders } in local space, facing +z, pivot at ground contact)
// plus { id, anchors, snaps, meta }:
//   colliders  collision proxies, separate from the render meshes (circles and boxes, props.js shapes)
//   anchors    named Object3Ds (door: the threshold, facing out along +z)
//   snaps      local points other kit pieces attach to (a column's top for a lintel, its foot on a stylobate)
//   meta       { tris, draws, footprint: [w, d], height, sourceConcept }
// Textures: painted on canvases at UNITS.TERRAIN_TEXEL_DENSITY texels per metre, in the world's five-step tone ramp
// (worldpal.js TONES: cool violet darks, warm lights), small deliberate clusters rather than noise. Every painter works
// on a torus (all coordinates wrap), so each texture tiles with no seam by construction. Sampling: nearest when magnified
// (crisp texels), trilinear mipmaps when minified (no shimmer far off), as props.js does for its city textures.
// Geometry: a GeoSet collects parts per material with UVs in metres (u along the face, v up), merged into one mesh per
// material, so a building costs a draw call per material, not per part.
import * as THREE from '../three.module.min.js';
import { toonRamp } from '../render.js';
import { TONES } from '../worldpal.js';
import { UNITS } from './flag.js';

export const TPM = UNITS.TERRAIN_TEXEL_DENSITY;
export function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// the five painted tones of a colour (0 darkest .. 4 lightest, 2 = the colour itself), as [r, g, b] 0..255
export function tones(hex) { const c = new THREE.Color(hex); return TONES.map(([r, g, b]) => [Math.min(255, c.r * r * 255), Math.min(255, c.g * g * 255), Math.min(255, c.b * b * 255)]); }
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// ------------------------------------------------------------------ painter (a wrapping pixel canvas)
export class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Float32Array(w * h * 3); }
  i(x, y) { x = ((Math.round(x) % this.w) + this.w) % this.w; y = ((Math.round(y) % this.h) + this.h) % this.h; return (y * this.w + x) * 3; }
  set(x, y, c) { const i = this.i(x, y); this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; }
  get(x, y) { const i = this.i(x, y); return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  fill(c, x0 = 0, y0 = 0, w = this.w, h = this.h) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.set(x, y, c); }
  blend(x, y, c, k) { this.set(x, y, mix3(this.get(x, y), c, k)); }
  // a soft patch of tone c: a disc of radius r with a ragged one-pixel rim (clusters, not noise)
  patch(cx, cy, r, c, R, k = 1) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y); if (d < r - .5 || (d < r + .5 && R() < .5)) this.blend(cx + x, cy + y, c, k); } }
  canvas() {
    const cv = document.createElement('canvas'); cv.width = this.w; cv.height = this.h;
    const cx = cv.getContext('2d'), im = cx.createImageData(this.w, this.h);
    for (let p = 0, q = 0; p < this.d.length; p += 3, q += 4) { im.data[q] = this.d[p]; im.data[q + 1] = this.d[p + 1]; im.data[q + 2] = this.d[p + 2]; im.data[q + 3] = 255; }
    cx.putImageData(im, 0, 0); return cv;
  }
}
const TEX = new Map();
// a cached repeating texture: name, its size in metres [mw, mh] (pixels = metres x TPM) and the painter (Pix, R) => void
export function paintedTexture(name, mw, mh, paint, seed = 1) {
  if (TEX.has(name)) return TEX.get(name);
  const P = new Pix(Math.round(mw * TPM), Math.round(mh * TPM)); paint(P, rng(seed));
  const t = new THREE.CanvasTexture(P.canvas());
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; // (raw colours, as the vertex-coloured world draws them)
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.userData.metres = [mw, mh]; t.userData.pix = P; t.name = 'wvu:' + name;
  TEX.set(name, t); return t;
}
const MATS = new Map();
// a toon material with a painted texture (the world's MeshToonMaterial with its 4-step ramp, like props.js mat())
export function kitMaterial(name, tex, o = {}) {
  if (MATS.has(name)) return MATS.get(name);
  const m = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp(), side: o.side ?? THREE.FrontSide, transparent: false, alphaTest: o.alphaTest || 0 });
  m.name = 'wvu:' + name; m.userData.keep = true; // (props.js texturize / paintWorld leave it as painted)
  MATS.set(name, m); return m;
}

// ------------------------------------------------------------------ painters shared by the kit (all wrap seamlessly)
export const PAINT = {
  // whitewashed lime plaster: three tones in soft blotches, faint trowel streaks, a few chips showing the stone under it
  plaster(base = '#efe6d3') {
    return (P, R) => {
      const C = tones(base); P.fill(C[2]);
      for (let i = 0; i < P.w * P.h / 40; i++) P.patch(R() * P.w, R() * P.h, 1 + Math.floor(R() * 3), R() < .55 ? C[3] : C[1], R, .55);
      for (let i = 0; i < P.w * P.h / 180; i++) { const x = R() * P.w, y = R() * P.h, L = 3 + R() * 6; for (let k = 0; k < L; k++) P.blend(x + k, y, C[3], .4); }
      for (let i = 0; i < P.w * P.h / 700; i++) { const x = R() * P.w, y = R() * P.h; P.set(x, y, tones('#b9a88a')[1]); P.set(x + 1, y, tones('#b9a88a')[2]); P.set(x, y - 1, C[4]); }
    };
  },
  // dressed limestone blocks in running bond: dark joint on the bottom and left, lit lip on top, shaded lower course
  ashlar(base = '#c9bb9c', rowM = .5, lenM = [.6, 1.1]) {
    return (P, R) => {
      const C = tones(base), rh = Math.max(4, Math.round(rowM * TPM)), rows = Math.round(P.h / rh);
      for (let r = 0; r < rows; r++) {
        let x = Math.floor(R() * P.w); const end = x + P.w;
        while (x < end) {
          const L = Math.max(4, Math.round((lenM[0] + R() * (lenM[1] - lenM[0])) * TPM)), w = Math.min(L, end - x), t = .85 + R() * .3, y0 = r * rh;
          for (let yy = 0; yy < rh; yy++) for (let xx = 0; xx < w; xx++) {
            let c = mix3(C[2], C[R() < .5 ? 2 : 3], .5); c = c.map((v) => v * t);
            if (yy === rh - 1 || xx === 0) c = C[0]; else if (yy === 0) c = C[4]; else if (yy === rh - 2) c = C[1]; else if (xx === w - 1) c = mix3(c, C[1], .6);
            P.set(x + xx, y0 + yy, c);
          }
          if (R() < .35) P.set(x + 2 + R() * (w - 4), r * rh + 1 + R() * (rh - 3), C[1]); // a pit
          x += w;
        }
      }
    };
  },
  // fired terracotta: courses of tile ends down the slope (v), each course lit along its top and shaded under its lip
  terracotta(base = '#c4643c', courseM = .34) {
    return (P, R) => {
      const C = tones(base), ch = Math.max(4, Math.round(courseM * TPM));
      for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
        const k = y % ch, cell = Math.floor(y / ch); let c = C[2];
        if (k === 0) c = C[4]; else if (k === 1) c = C[3]; else if (k === ch - 1) c = C[0]; else if (k === ch - 2) c = C[1];
        if (((x * 7 + cell * 13) % 23) === 0 && k > 1 && k < ch - 2) c = C[1]; // fired spots
        P.set(x, y, c);
      }
      for (let i = 0; i < P.w * P.h / 400; i++) P.patch(R() * P.w, R() * P.h, 1, tones('#7f8a5a')[2], R, .5); // a little lichen
    };
  },
  // painted planks running up (v): seams, grain lines, flaking paint showing grey wood
  planks(base = '#2f6fb3', plankM = .16) {
    return (P, R) => {
      const C = tones(base), W = tones('#8b7a62'), pw = Math.max(2, Math.round(plankM * TPM));
      for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
        const k = x % pw; let c = k === 0 ? C[0] : k === 1 ? C[3] : C[2];
        if (k > 1 && ((y * 3 + Math.floor(x / pw) * 11) % 17) === 0) c = C[1];
        P.set(x, y, c);
      }
      for (let i = 0; i < P.w * P.h / 60; i++) P.patch(R() * P.w, R() * P.h, R() < .7 ? 0 : 1, W[2 + Math.floor(R() * 2)], R, .9);
    };
  },
  // white Pentelic marble: soft cream blotches, faint grey veins on a long diagonal, a few dark pits
  marble(base = '#ece7dc') {
    return (P, R) => {
      const C = tones(base); P.fill(C[2]);
      for (let i = 0; i < P.w * P.h / 30; i++) P.patch(R() * P.w, R() * P.h, 1 + Math.floor(R() * 2), R() < .6 ? C[3] : C[1], R, .35);
      for (let v = 0; v < 3; v++) { let x = R() * P.w, y = R() * P.h; for (let k = 0; k < P.h * 1.2; k++) { P.blend(x, y, C[1], .55); x += R() < .6 ? 1 : 0; y += 1; if (R() < .15) x -= 1; } }
      for (let i = 0; i < P.w * P.h / 300; i++) P.set(R() * P.w, R() * P.h, C[0]);
    };
  },
  // the street cobbles (#M28): rounded setts on a jittered grid, measured on the torus so the tile repeats without seams;
  // each stone lit on its upper-left rim and shaded on its lower-right, dark sand joints with a pixel of moss now and then
  cobble(base = '#a99f8e', stoneM = .42) {
    return (P, R) => {
      const C = tones(base), J = tones('#857761'), M = tones('#6f8a45'), n = Math.max(2, Math.round(P.w / (stoneM * TPM))), m = Math.max(2, Math.round(P.h / (stoneM * TPM)));
      const cw = P.w / n, chh = P.h / m, pts = [];
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) pts.push({ x: (i + .5 + (j % 2) * .5 + (R() - .5) * .45) * cw, y: (j + .5 + (R() - .5) * .35) * chh, t: R(), h: R() });
      const wd = (a, L) => { a = ((a % L) + L) % L; return a > L / 2 ? a - L : a; };
      const F = new Float32Array(P.w * P.h * 2), O = new Int32Array(P.w * P.h);
      for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
        let d1 = 1e9, d2 = 1e9, o = 0;
        for (let k = 0; k < pts.length; k++) { const dx = wd(x + .5 - pts[k].x, P.w) * 1.0, dy = wd(y + .5 - pts[k].y, P.h) * 1.15, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; o = k; } else if (d < d2) d2 = d; }
        const q = y * P.w + x; F[q * 2] = Math.sqrt(d2) - Math.sqrt(d1); O[q] = o;
      }
      for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
        const q = y * P.w + x, e = F[q * 2], s = pts[O[q]];
        let c;
        if (e < 1.1) c = (s.h > .93 && e < .7) ? M[1 + (x + y) % 2] : J[(x * 3 + y) % 3 === 0 ? 2 : 1];
        else {
          const tone = s.t < .2 ? mix3(C[1], C[2], .5) : s.t > .8 ? mix3(C[2], C[3], .6) : C[2];
          const up = O[((y + 1) % P.h) * P.w + x] !== O[q] || O[y * P.w + (x + 1) % P.w] !== O[q]; // lower-right rim
          const lo = O[((y - 1 + P.h) % P.h) * P.w + x] !== O[q] || O[y * P.w + (x - 1 + P.w) % P.w] !== O[q]; // upper-left rim
          c = e < 2.1 && lo ? C[3] : e < 2.1 && up ? C[1] : tone;
          if (!lo && !up && ((x * 5 + y * 3 + O[q]) % 29) === 0) c = mix3(tone, C[1], .6); // a pit
        }
        P.set(x, y, c);
      }
    };
  },
};

// ------------------------------------------------------------------ geometry sets (parts merged per material)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
export const xform = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
export class GeoSet {
  constructor() { this.by = new Map(); }
  // add a geometry (already in metres) under material key mk; uv: 'box' (per face: u along the face, v up, metres),
  // 'keep' (the geometry's own uvs, scaled by o.us/o.vs), or 'top' (planar x/z from above)
  add(mk, geo, M = null, uv = 'box', o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (M) g.applyMatrix4(M);
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, U = new Float32Array(n * 2), us = o.us ?? 1, vs = o.vs ?? 1, u0 = o.u0 ?? 0, v0 = o.v0 ?? 0;
    if (uv === 'keep') { const src = g.attributes.uv; for (let i = 0; i < n; i++) { U[i * 2] = src.getX(i) * us + u0; U[i * 2 + 1] = src.getY(i) * vs + v0; } }
    else for (let t = 0; t < n; t += 3) {
      _a.fromBufferAttribute(P, t + 1).sub(_v.fromBufferAttribute(P, t)); _b.fromBufferAttribute(P, t + 2).sub(_v); _n.crossVectors(_a, _b).normalize();
      for (let k = 0; k < 3; k++) {
        _v.fromBufferAttribute(P, t + k); let u, v;
        if (uv === 'top' || Math.abs(_n.y) > .7) { u = _v.x; v = -_v.z; }
        else if (Math.abs(_n.x) > Math.abs(_n.z)) { u = _v.z * Math.sign(_n.x); v = _v.y; }
        else { u = -_v.x * Math.sign(_n.z); v = _v.y; }
        U[(t + k) * 2] = u * us + u0; U[(t + k) * 2 + 1] = v * vs + v0;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!this.by.has(mk)) this.by.set(mk, []);
    this.by.get(mk).push(g); return g;
  }
  box(mk, w, h, d, x, y, z, ry = 0, o = {}) { return this.add(mk, new THREE.BoxGeometry(w, h, d), xform(x, y, z, o.rx || 0, ry, o.rz || 0), 'box', o); }
  // finish: one mesh per material key (mats: key -> material); returns a Group
  build(mats, o = {}) {
    const root = new THREE.Group();
    for (const [k, list] of this.by) {
      let n = 0; for (const g of list) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let at = 0;
      for (const g of list) { pos.set(g.attributes.position.array, at * 3); nor.set(g.attributes.normal.array, at * 3); uv.set(g.attributes.uv.array, at * 2); at += g.attributes.position.count; }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      G.computeBoundingSphere(); G.computeBoundingBox();
      const m = new THREE.Mesh(G, mats[k]); m.name = 'wvu:' + k; m.castShadow = o.cast !== false; m.receiveShadow = true; root.add(m);
    }
    return root;
  }
}
export function anchor(root, name, x, y, z, ry = 0) { const a = new THREE.Object3D(); a.name = name; a.position.set(x, y, z); a.rotation.y = ry; root.add(a); return a; }
export function countTris(root) { let t = 0, d = 0; root.traverse((o) => { if (o.isMesh && o.geometry) { const g = o.geometry; t += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); d++; } }); return { tris: Math.round(t), draws: d }; }
// the asset contract: fill in meta from the built root
export function asset(id, root, o = {}) {
  root.name = 'wvu:' + id; const c = countTris(root);
  return { id, root, colliders: o.colliders || [], anchors: o.anchors || {}, snaps: o.snaps || {}, meta: { ...c, ...(o.meta || {}) } };
}
