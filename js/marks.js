// Round 33 (Roy): the marks that tell V where to go and whom to talk to, in three looks to choose from (?marks=1|2|3).
//  A  GoalMark  : "go here" (a story trigger spot, the followed quest's next spot): a big golden '!' over a glowing plate,
//                 a soft light beam and a broken ring on the ground, sparks rising (the reference image's idea).
//  B  HeadMarks : "talk here": a small '!' or '?' floating over a person's head, bobbing gently, no ground part.
//                 '?' = a quest she can take, '!' = a quest ready to hand in / a story person V must talk to,
//                 'lock' = a dim '?' with the quest's level (above V for now).
// Looks: 1 voxel gold (chunky extruded pixel glyph, bevelled face, after the reference), 2 pixel sprite (flat billboard
// art with an ink rim), 3 gilded Greek (slim polished gold glyph, a meander ring with the Vergina sun, a laurel circlet).
// Everything is built once and shared; the per-frame work only moves things and writes a few floats in place.
import * as THREE from './three.module.min.js';
import { mat } from './models.js';
import { outlineMat } from './render.js';

const OPT = { n: Math.min(3, Math.max(1, +((/[?&]marks=(\d)/.exec(location.search) || [])[1] || 1))) };
export const markStyle = () => OPT.n;
export function setMarkStyle(n) { OPT.n = Math.min(3, Math.max(1, +n || 1)); }
// the 3D glyphs lean back toward the high camera (main.js sets it from the camera's pitch), so their face reads flat and
// whole like a sign, not as a stack of steps seen from above
export const MARKCAM = { tilt: -.62 };
const face = (o, yaw) => { o.rotation.order = 'YXZ'; o.rotation.y = yaw; o.rotation.x = MARKCAM.tilt; };

// ---------------------------------------------------------------- palettes (light -> violet shadow)
const GOLD = ['#fff1a0', '#ffd23e', '#f7a823', '#d9711a', '#9c3f1c', '#4e1f3e'];
const DIM = ['#f3eff6', '#d2cbd9', '#a69db4', '#7d7390', '#554b69', '#2c2640'];
const INK = '#26101f';
const col = (c) => new THREE.Color(c);

// ---------------------------------------------------------------- glyph grids
// '#' = a filled pixel. The '!' is a tapered bar with a wider cap and a separate square dot (the reference's shape).
// (A, look 1) a finer wedge: 8 -> 6 -> 4 cells, then the cube dot
const G_BANG_A = ['.########.', '.########.', '.########.', '..######..', '..######..', '..######..', '...####...', '...####...', '...####...', '..........', '...####...', '...####...', '...####...'];
// (B, look 1) small and plain, so it reads at a glance over a head
const G_BANG_B = ['.####.', '.####.', '.####.', '.####.', '..##..', '..##..', '......', '..##..', '..##..'];
const G_ASK_B = ['.####.', '##..##', '##..##', '....##', '...##.', '..##..', '......', '..##..', '..##..'];
const G_BANG = ['.######.', '.######.', '.######.', '.######.', '.######.', '..####..', '..####..', '..####..', '........', '..####..', '..####..', '..####..'];
const G_ASK = ['..####..', '.######.', '###..###', '###..###', '.....###', '....###.', '...###..', '...##...', '...##...', '........', '...##...', '...##...'];
// the sprite look's own hand-set art (one texel each), auto shaded and inked
const S_BANG = ['.######.', '########', '########', '.######.', '.######.', '.######.', '..####..', '..####..', '..####..', '...##...', '........', '........', '..####..', '..####..', '..####..'];
const S_ASK = ['..######..', '.########.', '###....###', '###....###', '.......###', '......####', '....####..', '...####...', '...###....', '...###....', '..........', '..........', '...###....', '...###....', '...###....'];

// ---------------------------------------------------------------- voxel geometry
// Each filled cell is a cube; the faces between two filled cells are left out. Inner cells (all four neighbours filled)
// stand a little proud of the rim (`bevel`), which gives the face its raised bright panel. Vertex colours carry the
// 4-6 tone shading: bright face, a highlight column, amber rim, warm top, violet underside.
function voxelGeo(rows, cell, depth, pal, bevel = 0, { from = 0, to = rows.length } = {}) {
  const H = rows.length, W = rows[0].length;
  const at = (i, j) => j >= from && j < to && j >= 0 && j < H && i >= 0 && i < W && rows[j][i] === '#';
  const inner = (i, j) => at(i, j) && at(i - 1, j) && at(i + 1, j) && at(i, j - 1) && at(i, j + 1);
  const dz = (i, j) => (!at(i, j) ? 0 : depth / 2 + (inner(i, j) ? bevel : 0));
  const P = [], N = [], C = [];
  const v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const quad = (a, b, c, d, n, color) => {
    e1.subVectors(b, a); e2.subVectors(c, a); v.crossVectors(e1, e2);
    const pts = v.dot(n) >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of pts) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(color.r, color.g, color.b); }
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tones = pal.map(col);
  let firstInnerCol = W;
  for (let j = from; j < to; j++) for (let i = 0; i < W; i++) if (inner(i, j)) firstInnerCol = Math.min(firstInnerCol, i);
  const span = to - from;
  for (let j = from; j < to; j++) for (let i = 0; i < W; i++) {
    if (!at(i, j)) continue;
    const x0 = (i - W / 2) * cell, x1 = x0 + cell, y0 = (to - 1 - j) * cell, y1 = y0 + cell, d = dz(i, j);
    const low = (j - from) / span > .62, inn = inner(i, j);
    const face = inn ? (i === firstInnerCol && !low ? tones[0] : low ? tones[2] : tones[1]) : low ? tones[3] : tones[2];
    quad(V(x0, y0, d), V(x1, y0, d), V(x1, y1, d), V(x0, y1, d), V(0, 0, 1), face);
    quad(V(x0, y0, -d), V(x1, y0, -d), V(x1, y1, -d), V(x0, y1, -d), V(0, 0, -1), face);
    // the four sides: a full side where the neighbour is empty, a thin bevel strip where it is the lower rim
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = dz(i + di, j + dj); if (n >= d) continue;
      const side = n > 0 ? tones[3] : dj === -1 ? tones[1] : dj === 1 ? tones[5] : low ? tones[4] : tones[3];
      const nn = V(di, -dj, 0);
      const strip = (za, zb) => {
        if (di === 1) quad(V(x1, y0, za), V(x1, y0, zb), V(x1, y1, zb), V(x1, y1, za), nn, side);
        else if (di === -1) quad(V(x0, y0, za), V(x0, y0, zb), V(x0, y1, zb), V(x0, y1, za), nn, side);
        else if (dj === -1) quad(V(x0, y1, za), V(x1, y1, za), V(x1, y1, zb), V(x0, y1, zb), nn, side);
        else quad(V(x0, y0, za), V(x1, y0, za), V(x1, y0, zb), V(x0, y0, zb), nn, side);
      };
      if (n === 0) strip(-d, d); else { strip(n, d); strip(-d, -n); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return geo;
}
// the ink rim (inverted hull) needs one normal per corner, or the hull splits open at every voxel edge
function hullGeo(geo) {
  const p = geo.attributes.position, acc = new Map(), key = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  const n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) { const k = key(i); const a = acc.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(k, a); }
  const out = new THREE.BufferGeometry(), N = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; N[i * 3] = a[0] / l; N[i * 3 + 1] = a[1] / l; N[i * 3 + 2] = a[2] / l; }
  out.setAttribute('position', p); out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return out;
}
const VCOL = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
function inked(geo) {
  const m = new THREE.Mesh(geo, VCOL), o = new THREE.Mesh(hullGeo(geo), outlineMat);
  o.userData.outline = true; o.raycast = () => {}; m.add(o); m.castShadow = false; return m;
}

// ---------------------------------------------------------------- canvas art
const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function pixTex(c) { const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; }
// a round glow in a few hard bands (pixel-art light), additive
const glowCache = new Map();
function bandGlow(size, rgb, bands = 5, power = 1.6) {
  const k = size + rgb + bands; if (glowCache.has(k)) return glowCache.get(k);
  const c = cnv(size, size), x = c.getContext('2d'), h = size / 2;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const d = Math.hypot(i + .5 - h, j + .5 - h) / h; if (d >= 1) continue;
    const a = Math.ceil(Math.pow(1 - d, power) * bands) / bands; x.fillStyle = `rgba(${rgb},${(a * .9).toFixed(3)})`; x.fillRect(i, j, 1, 1);
  }
  const t = pixTex(c); glowCache.set(k, t); return t;
}
const addMat = (map, opacity = 1) => new THREE.SpriteMaterial({ map, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
const addPlaneMat = (map, opacity = 1) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
// the sprite look: the mask auto shaded (light top-left edge, shaded bottom-right, bright panel), an ink rim and a soft
// one-texel glow outside it
function spriteArt(rows, pal, { glow = true, glint = true } = {}) {
  const H = rows.length, W = rows[0].length, pad = 2, c = cnv(W + pad * 2, H + pad * 2), x = c.getContext('2d');
  const at = (i, j) => j >= 0 && j < H && i >= 0 && i < W && rows[j][i] === '#';
  const near = (i, j, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (at(i + a, j + b)) return true; return false; };
  for (let j = -pad; j < H + pad; j++) for (let i = -pad; i < W + pad; i++) {
    let fill = null;
    if (at(i, j)) {
      const L = !at(i - 1, j), R = !at(i + 1, j), U = !at(i, j - 1), D = !at(i, j + 1), low = j / H > .6;
      fill = D ? pal[4] : R ? pal[3] : U || L ? pal[0] : (i + j) % 7 === 0 && !low ? pal[0] : low ? pal[2] : pal[1];
    } else if (near(i, j, 1)) fill = INK;
    else if (glow && near(i, j, 2)) fill = 'rgba(255,214,90,.35)';
    if (fill) { x.fillStyle = fill; x.fillRect(i + pad, j + pad, 1, 1); }
  }
  if (glint) { x.fillStyle = '#ffffff'; x.fillRect(pad + 1, pad + 1, 1, 2); } // one white glint on the cap
  return c;
}
// 3x5 pixel digits for the level plate under a dim '?'
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
const plateCache = new Map();
function levelPlate(lvl) {
  if (plateCache.has(lvl)) return plateCache.get(lvl);
  const s = String(lvl), w = s.length * 4 + 3, c = cnv(w, 9), x = c.getContext('2d');
  x.fillStyle = '#1c1018'; x.fillRect(0, 0, w, 9); x.fillStyle = '#3d2428'; x.fillRect(1, 1, w - 2, 7); x.fillStyle = '#efe6cf';
  [...s].forEach((d, k) => { const m = DIG[+d]; for (let b = 0; b < 15; b++) if (m[b] === '1') x.fillRect(2 + k * 4 + (b % 3), 2 + ((b / 3) | 0), 1, 1); });
  const t = pixTex(c); plateCache.set(lvl, t); return t;
}
// ground decals: the broken ring round a diamond plate (pixel look) and the meander ring round the Vergina sun (Greek look)
function ringDecal(N = 64) {
  const c = cnv(N, N), x = c.getContext('2d'), h = N / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = i + .5 - h, dy = j + .5 - h, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), m = Math.abs(dx) + Math.abs(dy);
    let f = null;
    const seg = ((a / (Math.PI * 2)) * 8 + 8.5) % 1; // eight dashes with gaps
    if (r > 24.5 && r < 29.5 && seg > .14 && seg < .86) f = r < 25.6 ? GOLD[1] : r > 28.4 ? GOLD[4] : GOLD[2];
    else if (r > 23.5 && r < 30.5 && seg > .1 && seg < .9) f = INK;
    if (m < 9) f = m < 3 ? GOLD[0] : m < 6 ? GOLD[1] : m < 8 ? GOLD[2] : GOLD[3];
    else if (m < 10) f = INK;
    if (f) { x.fillStyle = f; x.fillRect(i, j, 1, 1); }
  }
  return pixTex(c);
}
function rippleDecal(N = 64) {
  const c = cnv(N, N), x = c.getContext('2d'), h = N / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const r = Math.hypot(i + .5 - h, j + .5 - h); if (r > 29 && r < 31) { x.fillStyle = r < 30 ? GOLD[1] : GOLD[2]; x.fillRect(i, j, 1, 1); } }
  return pixTex(c);
}
const KEY = ['11111111', '10000001', '10111101', '10100101', '10100101', '10000101', '11111101', '00000000']; // a meander cell
function meanderDecal(N = 128) {
  const c = cnv(N, N), x = c.getContext('2d'), h = N / 2, r0 = 46, r1 = 60, cells = 24;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = i + .5 - h, dy = j + .5 - h, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + Math.PI;
    let f = null;
    if (r >= r0 && r < r1) {
      const u = Math.floor((a / (Math.PI * 2)) * cells * 8) % 8, v = Math.floor(((r - r0) / (r1 - r0)) * 8);
      f = KEY[7 - v][u] === '1' ? (v > 5 ? GOLD[1] : v > 2 ? GOLD[2] : GOLD[3]) : 'rgba(92,36,68,.55)';
    } else if (r >= r0 - 1.6 && r < r0 || r >= r1 && r < r1 + 1.6) f = GOLD[2];
    // the Vergina sun: sixteen rays round a disc
    const ray = Math.pow(Math.max(0, Math.cos(a * 8)), 6);
    if (r < 7) f = r < 4 ? GOLD[0] : GOLD[1];
    else if (r < 7 + ray * 15 && ray > .35) f = r < 13 ? GOLD[1] : GOLD[2];
    if (f) { x.fillStyle = f; x.fillRect(i, j, 1, 1); }
  }
  return pixTex(c);
}
// a light column: brightest at the base, fading upward in hard steps
function beamTex(bands = 6, rgb = '255,214,110') {
  const c = cnv(4, 32), x = c.getContext('2d');
  for (let j = 0; j < 32; j++) { const k = 1 - j / 31, a = Math.ceil(Math.pow(k, 1.4) * bands) / bands; x.fillStyle = `rgba(${rgb},${(a * .55).toFixed(3)})`; x.fillRect(0, j, 4, 1); }
  return pixTex(c); // row 0 = top of the canvas = the top of the cylinder (flipY): bright at the base after flip below
}

// ---------------------------------------------------------------- sparks: a few pixel squares rising round the spot
const sparkMat = (color, size) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: { color: { value: col(color) }, size: { value: size } },
  vertexShader: `attribute float life; uniform float size; varying float vA;
    void main(){ vA = sin(clamp(life, 0., 1.) * 3.14159); vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = size; }`,
  fragmentShader: `uniform vec3 color; varying float vA;
    void main(){ float a = floor(vA * 3. + .5) / 3.; if (a <= 0.) discard; gl_FragColor = vec4(color, a); }`,
});
class Sparks {
  constructor(n, { r = 1, h = 2.4, speed = .45, color = GOLD[1], size = 3, y0 = .1 } = {}) {
    this.n = n; this.r = r; this.h = h; this.speed = speed; this.y0 = y0;
    this.pos = new Float32Array(n * 3); this.life = new Float32Array(n); this.seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.life[i] = i / n; this.reseed(i); }
    const g = new THREE.BufferGeometry();
    this.pa = new THREE.BufferAttribute(this.pos, 3); this.la = new THREE.BufferAttribute(this.life, 1);
    g.setAttribute('position', this.pa); g.setAttribute('life', this.la);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, 0), h + r);
    this.obj = new THREE.Points(g, sparkMat(color, size)); this.obj.frustumCulled = false;
  }
  reseed(i) { const a = Math.random() * Math.PI * 2, r = this.r * (.3 + Math.random() * .7); this.seed[i * 3] = Math.cos(a) * r; this.seed[i * 3 + 1] = Math.sin(a) * r; this.seed[i * 3 + 2] = .7 + Math.random() * .6; }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      let l = this.life[i] + dt * this.speed * this.seed[i * 3 + 2] / this.h * 1.6;
      if (l >= 1) { l -= 1; this.reseed(i); }
      this.life[i] = l;
      const k = 1 - l * .35;
      this.pos[i * 3] = this.seed[i * 3] * k; this.pos[i * 3 + 1] = this.y0 + l * this.h; this.pos[i * 3 + 2] = this.seed[i * 3 + 1] * k;
    }
    this.pa.needsUpdate = true; this.la.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the gilded (look 3) glyphs
const deg = (d) => (d * Math.PI) / 180;
function gildShape(kind) {
  const s = new THREE.Shape();
  if (kind === '!') {
    // a slim shaft, widest under its capital, tapering to a point (a little inverted column)
    s.moveTo(-.085, .62); s.lineTo(.085, .62); s.lineTo(.04, .24); s.lineTo(0, .2); s.lineTo(-.04, .24); s.closePath();
    return [s, capital()];
  }
  const c = new THREE.Vector2(0, .47), R = .17, r = .095;
  s.moveTo(c.x + Math.cos(deg(168)) * R, c.y + Math.sin(deg(168)) * R);
  s.absarc(c.x, c.y, R, deg(168), deg(-48), true);
  s.quadraticCurveTo(.03, .3, .034, .2); s.lineTo(-.034, .2); s.quadraticCurveTo(-.04, .32, c.x + Math.cos(deg(-62)) * r, c.y + Math.sin(deg(-62)) * r);
  s.absarc(c.x, c.y, r, deg(-62), deg(160), false);
  s.closePath();
  return [s];
  function capital() { const k = new THREE.Shape(); k.moveTo(-.11, .62); k.lineTo(.11, .62); k.lineTo(.11, .665); k.lineTo(-.11, .665); k.closePath(); return k; }
}
const gildGeoCache = new Map();
function gildGeo(kind) {
  if (!gildGeoCache.has(kind)) {
    const g = new THREE.ExtrudeGeometry(gildShape(kind), { depth: .06, bevelEnabled: true, bevelThickness: .02, bevelSize: .016, bevelSegments: 1, curveSegments: 10 });
    g.translate(0, 0, -.03); gildGeoCache.set(kind, g);
  }
  return gildGeoCache.get(kind);
}
const coinGeo = new THREE.CylinderGeometry(.07, .07, .035, 14);
const leafGeo = new THREE.SphereGeometry(1, 6, 4);
// polished gold in vertex colours: the face bright at the top and deeper below, the chamfer a step darker, the walls dark
function gilt(geo, pal) {
  const p = geo.attributes.position, n = geo.attributes.normal, C = new Float32Array(p.count * 3), T = pal.map(col);
  geo.computeBoundingBox(); const y0 = geo.boundingBox.min.y, y1 = geo.boundingBox.max.y;
  for (let i = 0; i < p.count; i++) {
    const nz = Math.abs(n.getZ(i)), k = (p.getY(i) - y0) / (y1 - y0 || 1);
    const c = nz > .95 ? (k > .78 ? T[0] : k > .45 ? T[1] : T[2]) : nz > .3 ? (n.getY(i) > .2 ? T[1] : T[3]) : n.getY(i) > .5 ? T[2] : T[4];
    C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); return geo;
}
const giltCache = new Map();
const giltGeo = (kind, dim) => { const k = kind + dim; if (!giltCache.has(k)) giltCache.set(k, gilt(gildGeo(kind).clone(), dim ? DIM : GOLD)); return giltCache.get(k); };
const coinGilt = (dim) => { const k = 'coin' + dim; if (!giltCache.has(k)) { const g = coinGeo.clone(); g.rotateX(Math.PI / 2); gilt(g, dim ? DIM : GOLD); g.rotateX(-Math.PI / 2); giltCache.set(k, g); } return giltCache.get(k); };
function gildedGlyph(kind, dim) {
  const m = VCOL;
  const root = new THREE.Group(), body = new THREE.Mesh(giltGeo(kind, dim), m), ol = new THREE.Mesh(gildGeo(kind), outlineMat);
  ol.userData.outline = true; body.add(ol); root.add(body);
  const coin = new THREE.Mesh(coinGilt(dim), m), co = new THREE.Mesh(coinGeo, outlineMat); co.userData.outline = true; coin.add(co);
  coin.rotation.x = Math.PI / 2; coin.position.y = .05; root.add(coin);
  root.userData.coin = coin; return root;
}
// a little laurel circlet: leaves in pairs round a thin gold band
function laurel(r = .17, n = 12, dim = false) {
  const g = new THREE.Group(), lm = dim ? mat('#a49cb2', { emissive: '#221c30' }) : mat('#b8b03a', { emissive: '#3a3008' }), bm = dim ? mat('#cfc8d6') : mat('#f2b43a', { emissive: '#5a2c06' });
  const band = new THREE.Mesh(new THREE.TorusGeometry(r, .008, 4, 24), bm); band.rotation.x = Math.PI / 2; g.add(band);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const l = new THREE.Mesh(leafGeo, lm); l.scale.set(.012, .01, .034);
      l.position.set(Math.cos(a) * (r + side * .018), .004, Math.sin(a) * (r + side * .018));
      l.rotation.y = -a + side * .5; g.add(l);
    }
  }
  return g;
}

// ================================================================ A: the "go here" mark
function buildGoal(n) {
  const root = new THREE.Group(), U = { root, n };
  if (n === 1) {
    // voxel gold '!': bar and dot apart, a light beam, a stepped diamond plate in a ring of eight blocks, sparks
    // the reference's chunky wedge: a tapered bar with a raised bright panel on its face and a bevelled lid, a cube dot
    const bar = new THREE.Group(), body = inked(taperBox(.46, .3, .7, .24, GOLD, 3)), panel = new THREE.Mesh(taperBox(.32, .17, .58, .29, GOLD, 1), VCOL), glint = new THREE.Mesh(taperBox(.05, .035, .4, .3, GOLD, 0), VCOL);
    const lid = inked(taperBox(.54, .54, .07, .3, GOLD, 1)); body.position.y = .35; panel.position.y = .36; glint.position.set(-.1, .42, .004); lid.position.y = .735; bar.add(body, panel, glint, lid); bar.position.y = .4;
    const dot = inked(taperBox(.24, .24, .24, .24, GOLD, 2)); dot.position.y = .12;
    const glyph = new THREE.Group(), tilt = new THREE.Group(); glyph.add(bar, dot); glyph.scale.setScalar(1.25); tilt.add(glyph);
    const halo = new THREE.Sprite(addMat(bandGlow(32, '255,190,70', 5, 2.2), .3)); halo.scale.set(2.2, 2.6, 1); halo.position.y = .6;
    const lift = new THREE.Group(); lift.add(halo, tilt); root.add(lift);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.24, .42, 1.8, 10, 1, true), addPlaneMat(beamTex(6), .9)); beam.position.y = .9;
    const plateMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    const plate = new THREE.Group();
    const p1 = new THREE.Mesh(tintedBox(.66, .07, .66, GOLD[2], GOLD[4]), plateMat), p2 = new THREE.Mesh(tintedBox(.4, .06, .4, GOLD[1], GOLD[3]), plateMat);
    p1.position.y = .035; p2.position.y = .1; plate.add(p1, p2); plate.rotation.y = Math.PI / 4;
    const ring = new THREE.Group(), seg = tintedBox(.6, .08, .14, GOLD[1], GOLD[4]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, s = new THREE.Mesh(seg, plateMat); s.position.set(Math.cos(a) * 1.0, .045, Math.sin(a) * 1.0); s.rotation.y = -a + Math.PI / 2; ring.add(s); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), addPlaneMat(bandGlow(32, '255,190,70', 4, 1.2), .35)); floor.rotation.x = -Math.PI / 2; floor.position.y = .03;
    const sparks = new Sparks(14, { r: 1, h: 2.6, speed: .5, color: GOLD[1], size: 3 });
    root.add(beam, plate, ring, floor, sparks.obj);
    Object.assign(U, { lift, tilt, glyph, bar, dot, halo, ring, plate, sparks, beam, base: 1.55 });
  } else if (n === 2) {
    // flat pixel art: one billboard '!' with its ink rim, a pixel decal of plate + broken ring, a pixel ripple, a banded beam
    const tex = pixTex(spriteArt(S_BANG, GOLD)), glyph = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, transparent: true, alphaTest: .1 }));
    const k = .085; glyph.scale.set(tex.image.width * k, tex.image.height * k, 1); glyph.center.set(.5, 0);
    const halo = new THREE.Sprite(addMat(bandGlow(24, '255,206,90', 4), .5)); halo.scale.set(2, 2.4, 1); halo.position.y = .8;
    const lift = new THREE.Group(); lift.add(halo, glyph); root.add(lift);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: ringDecal(), transparent: true, alphaTest: .5, fog: false, depthWrite: false }));
    decal.rotation.x = -Math.PI / 2; decal.position.y = .05;
    const rmat = new THREE.MeshBasicMaterial({ map: rippleDecal(), transparent: true, alphaTest: .5, fog: false, depthWrite: false });
    const ripple = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), rmat); ripple.rotation.x = -Math.PI / 2; ripple.position.y = .06;
    const bm = addPlaneMat(beamTex(4), 1), beam = new THREE.Group();
    for (const r of [0, Math.PI / 2]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(.7, 1.8), bm); pl.rotation.y = r + Math.PI / 4; beam.add(pl); }
    beam.position.y = .9;
    const sparks = new Sparks(10, { r: 1, h: 2.4, speed: .45, color: GOLD[0], size: 4 });
    root.add(decal, ripple, beam, sparks.obj);
    Object.assign(U, { lift, glyph, halo, decal, ripple, rmat, sparks, beam, base: 1.5 });
  } else {
    // gilded Greek: a slim polished '!' with a coin for its dot, a slender beam, the meander ring with the Vergina sun
    const glyph = gildedGlyph('!'), tilt = new THREE.Group(); glyph.scale.setScalar(2.1); tilt.add(glyph);
    const halo = new THREE.Sprite(addMat(bandGlow(32, '255,232,170', 5, 2), .4)); halo.scale.set(1.6, 2.2, 1); halo.position.y = .7;
    const lift = new THREE.Group(); lift.add(halo, tilt); root.add(lift);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ map: meanderDecal(), transparent: true, fog: false, depthWrite: false }));
    decal.rotation.x = -Math.PI / 2; decal.position.y = .05;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.12, .2, 2, 8, 1, true), addPlaneMat(beamTex(6, '255,240,200'), .85)); beam.position.y = 1;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), addPlaneMat(bandGlow(32, '255,226,150', 4, 1.4), .35)); floor.rotation.x = -Math.PI / 2; floor.position.y = .03;
    const sparks = new Sparks(9, { r: .55, h: 2.8, speed: .3, color: '#fff4d0', size: 2 });
    root.add(floor, decal, beam, sparks.obj);
    Object.assign(U, { lift, tilt, glyph, halo, decal, sparks, beam, base: 1.45 });
  }
  return U;
}
// a box whose top is one colour and sides another (vertex colours), for the voxel plate and ring blocks
function tintedBox(w, h, d, top, side) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), n = g.attributes.normal, C = [], a = col(top), b = col(side), u = col(GOLD[5]);
  for (let i = 0; i < n.count; i++) { const c = n.getY(i) > .5 ? a : n.getY(i) < -.5 ? u : b; C.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}

// a box narrower at the bottom than the top, centred, with flat face shading in vertex colours: front/back pal[f],
// top pal[f-1] (lit), sides pal[3]/pal[4], underside pal[5]
function taperBox(wTop, wBot, h, d, pal, f = 2) {
  const g = new THREE.BoxGeometry(1, h, d).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h + .5; p.setX(i, p.getX(i) * (wBot + (wTop - wBot) * k)); }
  g.computeVertexNormals();
  const n = g.attributes.normal, C = [], T = pal.map(col);
  for (let i = 0; i < n.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const c = Math.abs(nz) > .7 ? (p.getY(i) < -h * .2 ? T[Math.min(5, f + 1)] : T[f]) : ny > .5 ? T[Math.max(0, f - 1)] : ny < -.5 ? T[5] : nx > 0 ? T[3] : T[4];
    C.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
export class GoalMark {
  constructor() { this.v = new Map(); this.cur = null; }
  // pos: {x, z} or null; y: the ground there; yaw: the camera's yaw (the glyph turns to face it)
  update(scene, pos, y, t, dt, yaw) {
    const n = OPT.n;
    if (this.cur && (this.cur.n !== n || !pos)) { this.cur.root.visible = false; }
    if (!pos) { this.cur = null; return; }
    let U = this.v.get(n); if (!U) { U = buildGoal(n); this.v.set(n, U); }
    if (U.root.parent !== scene) scene.add(U.root);
    this.cur = U; U.root.visible = true; U.root.position.set(pos.x, y, pos.z);
    U.lift.position.y = U.base + Math.sin(t * 2.1) * .1;
    U.sparks.update(dt);
    if (n === 1) {
      face(U.tilt, yaw); U.glyph.rotation.y = .5 + Math.sin(t * .9) * .15; U.dot.position.y = .12 - Math.max(0, Math.sin(t * 2.1 - .9)) * .03;
      U.ring.rotation.y += dt * .35; U.halo.material.opacity = .26 + Math.sin(t * 2.4) * .08;
      U.beam.material.opacity = .5 + Math.sin(t * 3.1) * .1;
    } else if (n === 2) {
      U.decal.rotation.z += dt * .3; const k = (t * .55) % 1; U.ripple.scale.setScalar(.45 + k * .75); U.rmat.opacity = k < .8 ? 1 : 0; U.ripple.visible = k < .8;
      U.halo.material.opacity = .4 + Math.sin(t * 2.4) * .12; U.beam.rotation.y = yaw;
    } else {
      face(U.tilt, yaw); U.glyph.rotation.y = .45 + Math.sin(t * .8) * .2; U.glyph.userData.coin.rotation.z += dt * 2.2;
      U.decal.rotation.z -= dt * .12; U.halo.material.opacity = .32 + Math.sin(t * 2) * .08;
    }
  }
  hide() { if (this.cur) this.cur.root.visible = false; this.cur = null; }
}

// ================================================================ B: the marks over heads
// One pooled slot holds a group per (look, kind); only the one in use is shown.
function buildHead(n, kind) {
  const dim = kind === 'lock', g = kind === '!' ? '!' : '?', root = new THREE.Group(), U = { root, kind };
  const pal = dim ? DIM : GOLD;
  if (n === 1) {
    const glyph = inked(voxelGeo(g === '!' ? G_BANG_B : G_ASK_B, .055, .1, pal, .018));
    glyph.position.y = 0; root.add(glyph); U.glyph = glyph; U.h = 9 * .055;
    if (!dim) { const halo = new THREE.Sprite(addMat(bandGlow(24, '255,196,70', 4), .3)); halo.scale.set(.85, 1, 1); halo.position.y = .27; root.add(halo); U.halo = halo; }
  } else if (n === 2) {
    const tex = pixTex(spriteArt(g === '!' ? S_BANG : S_ASK, pal, { glow: !dim, glint: !dim }));
    const glyph = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, transparent: true, alphaTest: .1, opacity: dim ? .9 : 1 }));
    const k = .031; glyph.scale.set(tex.image.width * k, tex.image.height * k, 1); glyph.center.set(.5, 0); glyph.position.y = -2 * k;
    root.add(glyph); U.glyph = glyph; U.h = (tex.image.height - 4) * k; U.flat = true;
  } else {
    const glyph = gildedGlyph(g, dim); glyph.scale.setScalar(.82); root.add(glyph); U.glyph = glyph; U.h = .56;
    const wreath = laurel(.15, 11, dim); wreath.position.y = -.02; root.add(wreath); U.wreath = wreath;
  }
  if (dim) {
    const plate = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, transparent: true })); plate.center.set(.5, 1); plate.position.y = n === 3 ? -.08 : -.04; root.add(plate); U.plate = plate;
  }
  return U;
}
export class HeadMarks {
  constructor(max = 10) { this.max = max; this.slots = []; this.i = 0; }
  begin() { this.i = 0; }
  // (x, y, z): the spot just over the head where the mark's foot floats; phase: keeps neighbours from bobbing in step
  put(scene, kind, x, y, z, t, yaw, lvl = 0, phase = 0) {
    if (this.i >= this.max) return;
    let S = this.slots[this.i]; if (!S) { S = { root: new THREE.Group(), v: new Map(), cur: null }; this.slots.push(S); }
    this.i++;
    if (S.root.parent !== scene) scene.add(S.root);
    const key = OPT.n + kind; let U = S.v.get(key);
    if (!U) { U = buildHead(OPT.n, kind); S.v.set(key, U); S.root.add(U.root); }
    if (S.cur && S.cur !== U) S.cur.root.visible = false;
    S.cur = U; U.root.visible = true; S.root.visible = true;
    const bob = kind === 'lock' ? 0 : Math.sin(t * 2.2 + phase) * .06; // gentle, ~2.9 s a breath
    S.root.position.set(x, y + bob + (kind === 'lock' && lvl ? .3 : 0), z); // (the level plate hangs under a dim '?')
    if (!U.flat) face(U.glyph, yaw - .15 + Math.sin(t * .8 + phase) * .15);
    if (U.glyph.userData.coin) U.glyph.userData.coin.rotation.z += .02;
    if (U.wreath) U.wreath.rotation.y = t * .5 + phase;
    if (U.halo) U.halo.material.opacity = .24 + Math.sin(t * 2.2 + phase) * .07;
    if (U.plate && lvl) {
      const tx = levelPlate(lvl); if (U.plate.material.map !== tx) { U.plate.material.map = tx; U.plate.material.needsUpdate = true; }
      const k = .034; U.plate.scale.set(tx.image.width * k, tx.image.height * k, 1);
    }
    if (U.plate) U.plate.visible = !!lvl;
  }
  end() { for (let i = this.i; i < this.slots.length; i++) this.slots[i].root.visible = false; }
  hide() { this.i = 0; this.end(); }
}

// ================================================================ the talk dot (Roy, round 33): anyone V can talk to without a
// quest (townsfolk, the trades, the ferryman...) keeps the old small diamond in the same place, in the marks' gold, and
// holds still in the air: no bob, no spin. Shared geometry (cone tip + short stem, merged) and one material.
let dotGeo = null;
function talkDotGeo() {
  if (dotGeo) return dotGeo;
  const parts = [];
  const c = new THREE.ConeGeometry(.13, .2, 4).toNonIndexed(); c.rotateX(Math.PI); parts.push(c);
  const b = new THREE.BoxGeometry(.07, .14, .07).toNonIndexed(); b.translate(0, .15, 0); parts.push(b);
  const P = [], N = [], C = [], top = col(GOLD[1]), lit = col(GOLD[2]), shade = col(GOLD[3]), under = col(GOLD[4]);
  for (const g of parts) {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i));
      const ny = n.getY(i), lx = n.getX(i) + n.getZ(i); // the camera looks from +x+z: those faces lit, the far ones shaded
      const k = ny > .6 ? top : ny < -.2 && lx > 0 ? lit : ny < -.2 ? shade : lx > .1 ? lit : lx < -.1 ? under : shade;
      C.push(k.r, k.g, k.b);
    }
  }
  dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  dotGeo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  dotGeo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return dotGeo;
}
// onTop: drawn over awnings and roofs (the trades at their stalls, as their badges were)
let topMats = null;
function onTopMats() {
  if (!topMats) {
    const fill = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false, transparent: true });
    const rim = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: outlineMat.uniforms, vertexShader: outlineMat.vertexShader, fragmentShader: outlineMat.fragmentShader, depthTest: false, depthWrite: false, transparent: true });
    topMats = { fill, rim };
  }
  return topMats;
}
export class TalkDots {
  constructor(max = 14, { onTop = false } = {}) { this.max = max; this.list = []; this.i = 0; this.onTop = onTop; }
  begin() { this.i = 0; }
  put(scene, x, y, z, s = 1) {
    if (this.i >= this.max) return;
    let m = this.list[this.i];
    if (!m) {
      m = inked(talkDotGeo()); m.rotation.y = Math.PI / 4; this.list.push(m);
      if (this.onTop) { const T = onTopMats(), o = m.children[0]; m.material = T.fill; o.material = T.rim; o.renderOrder = 20; m.renderOrder = 21; }
    }
    this.i++;
    if (m.parent !== scene) scene.add(m);
    m.visible = true; m.position.set(x, y, z); m.scale.setScalar(s);
  }
  end() { for (let i = this.i; i < this.list.length; i++) this.list[i].visible = false; }
  hide() { this.i = 0; this.end(); }
}
