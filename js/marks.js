// Round 33 (Roy): the marks that tell V where to go and whom to talk to. Roy 06.11, MapleStory's model, exactly three marks
// over a person and the arrow for everything else:
//  HeadMarks : over a person (one mark a person; quests.js markNpc picks it: '?' > '!' > 'wait'):
//                '!'    gold, pulsing: she has a new quest for V, at V's level (Quests.available: level >= needOf(q))
//                '?'    gold, pulsing: a quest is done and she gives the reward (a hand-in, a delivery, the person a story
//                       step or a quest's talk step leads to)
//                'wait' grey, still, unlit '?': a quest of hers is under way, its requirements not all met yet
//              and 'arrow': the quest arrow (questarrow.js, the one over a marked monster: mobmarks.js) over a THING to use
//              or pick up (a story stone, a quest's lost item). There is no '!' over anything that is not a person, and no
//              dim '!' with a level any more (a quest above V shows nothing until she is there).
//  GoalMark  : "go here" (a story trigger spot, the followed quest's next spot): the quest arrow, big, pointing down at a
//              small glowing plate in a broken ring of gold blocks, a soft beam and a few sparks.
//  TalkDots  : anyone else V can talk to (townsfolk, the trades, the ferryman): the small gold diamond, holding still.
//  Starting island (BETA ONLINE, Roy 06.11: "up to level 3 the marking must be a bit more aggressive so it's seen"):
//  markBoost(g) while V stands on the island at level MARKBOOST.lvl or under: the marks grow, bob higher and faster, glow
//  brighter, and a pulsing gold ring lies on the ground under a gold mark (mobmarks.js grows the monster arrows too).
// Everything is built once and shared; the per-frame work only moves things and writes a few floats in place.
import * as THREE from './three.module.min.js';
import { outlineMat } from './render.js';
import { isOnline } from './mode.js';
import { startIsleOn, onIsle } from './startisle.js';
import { qarrowCanvas, QARROW_ART } from './questarrow.js';

// ---------------------------------------------------------------- the starting island's stronger marks (Roy 06.11)
export const MARKBOOST = { lvl: 3, scale: 1.5, bob: 2.3, speed: 1.5, glow: 2, ring: 1.15 };
export function markBoost(g) {
  if (g.markBoostForce != null) return !!g.markBoostForce; // (tests)
  const p = g.player?.pos, lv = g.hero?.level ?? 99;
  return !!p && lv <= MARKBOOST.lvl && isOnline() && startIsleOn() && !g.world?.realm && onIsle(p.x, p.z);
}

// the glyphs lean back toward the high camera (main.js sets both from the camera's pitch) so their face reads whole:
// the goal's '!' nearly faces the eye, the small marks over heads lean less
export const MARKCAM = { tilt: -.44, tiltGoal: -.8 };
const lean = (o, yaw, tilt) => { o.rotation.order = 'YXZ'; o.rotation.y = yaw; o.rotation.x = tilt; };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------- palettes (light -> violet shadow)
const GOLD = ['#fff1a0', '#ffd23e', '#f7a823', '#d9711a', '#9c3f1c', '#4e1f3e'];
const DIM = ['#f3eff6', '#d2cbd9', '#a69db4', '#7d7390', '#554b69', '#2c2640'];
const col = (c) => new THREE.Color(c);

// ---------------------------------------------------------------- the small glyphs ('#' = a filled voxel)
// Roy's blend: the voxel build and gold of the first look with the third look's slim silhouette. The '!' is a slim spike
// under a capital row, tapering to a point; its dot a round coin. The '?' is a slim hook with the same coin.
const G_BANG = ['########', '.######.', '..####..', '..####..', '..####..', '...##...', '...##...', '...##...', '........', '...##...', '..####..', '..####..', '...##...'];
const G_ASK = ['..####..', '.######.', '##....##', '......##', '.....##.', '....##..', '...##...', '...##...', '........', '...##...', '..####..', '..####..', '...##...'];
const CELL = .042;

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
// a light column: brightest at the base, fading upward in hard steps
function beamTex(bands = 6, rgb = '255,214,110') {
  const c = cnv(4, 32), x = c.getContext('2d');
  for (let j = 0; j < 32; j++) { const k = 1 - j / 31, a = Math.ceil(Math.pow(k, 1.4) * bands) / bands; x.fillStyle = `rgba(${rgb},${(a * .55).toFixed(3)})`; x.fillRect(0, j, 4, 1); }
  return pixTex(c); // row 0 = top of the canvas = the top of the cylinder (flipY): bright at the base after flip below
}

// the quest arrow (questarrow.js) as a texture, and a sprite of it whose point sits on its origin
let arrowTex = null;
const qarrowTex = () => (arrowTex ||= pixTex(qarrowCanvas()));
export const QARROW_K = QARROW_ART.length / QARROW_ART[0].length; // its height over its width
function arrowSprite(w) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: qarrowTex(), alphaTest: .5, fog: false, toneMapped: false }));
  s.center.set(.5, 0); s.scale.set(w, w * QARROW_K, 1); s.userData.qarrow = true; s.raycast = () => {}; return s;
}
// a ring of light on the ground (the starting island's boost), in hard bands
let ringT = null;
function ringTex() {
  if (ringT) return ringT;
  const S = 32, c = cnv(S, S), x = c.getContext('2d'), h = S / 2;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const d = Math.hypot(i + .5 - h, j + .5 - h) / h, k = 1 - Math.abs(d - .8) / .2; if (k <= 0) continue;
    x.fillStyle = `rgba(255,214,90,${(Math.ceil(k * 3) / 3 * .9).toFixed(3)})`; x.fillRect(i, j, 1, 1);
  }
  return (ringT = pixTex(c));
}
const groundRing = (r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), addPlaneMat(ringTex(), .8)); m.rotation.x = -Math.PI / 2; m.raycast = () => {}; m.userData.boostRing = true; return m; };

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

// a box whose top is one colour and sides another (vertex colours), for the voxel plate and ring blocks
function tintedBox(w, h, d, top, side) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), n = g.attributes.normal, C = [], a = col(top), b = col(side), u = col(GOLD[5]);
  for (let i = 0; i < n.count; i++) { const c = n.getY(i) > .5 ? a : n.getY(i) < -.5 ? u : b; C.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}

// ================================================================ the "go here" mark
// Roy: the first look, more modest: a smaller footprint, a softer beam and glow, fewer sparks. Roy 06.11: the quest arrow, not
// a '!', over the spot: a place, a thing or a monster's grounds is never marked as a person is.
function buildGoal() {
  const root = new THREE.Group(); root.userData.mark = true;
  const arrow = arrowSprite(.95);
  const halo = new THREE.Sprite(addMat(bandGlow(32, '255,190,70', 5, 2.4), .16)); halo.scale.set(1.5, 1.8, 1); halo.position.y = .5;
  const lift = new THREE.Group(); lift.add(halo, arrow); root.add(lift);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.14, .26, 1.4, 10, 1, true), addPlaneMat(beamTex(6), .32)); beam.position.y = .7;
  const plateMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const plate = new THREE.Group();
  const p1 = new THREE.Mesh(tintedBox(.46, .06, .46, GOLD[2], GOLD[4]), plateMat), p2 = new THREE.Mesh(tintedBox(.28, .05, .28, GOLD[1], GOLD[3]), plateMat);
  p1.position.y = .03; p2.position.y = .085; plate.add(p1, p2); plate.rotation.y = Math.PI / 4;
  const ring = new THREE.Group(), seg = tintedBox(.42, .06, .1, GOLD[1], GOLD[4]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, s = new THREE.Mesh(seg, plateMat); s.position.set(Math.cos(a) * .72, .035, Math.sin(a) * .72); s.rotation.y = -a + Math.PI / 2; ring.add(s); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), addPlaneMat(bandGlow(32, '255,190,70', 4, 1.4), .22)); floor.rotation.x = -Math.PI / 2; floor.position.y = .03;
  const sparks = new Sparks(7, { r: .7, h: 2.1, speed: .4, color: GOLD[1], size: 2 });
  const bring = groundRing(1.3); bring.position.y = .05; bring.visible = false;
  root.add(beam, plate, ring, floor, sparks.obj, bring);
  return { root, lift, arrow, halo, ring, sparks, beam, bring, base: 1.1 };
}
export class GoalMark {
  constructor() { this.U = null; this.boost = false; }
  // pos: {x, z} or null; y: the ground there; yaw: the camera's yaw (unused: the arrow faces the eye); boost: the starting
  // island's stronger look (markBoost)
  update(scene, pos, y, t, dt, yaw, boost = false, lift = null) {
    this.boost = !!boost && !!pos;
    if (!pos) { if (this.U) this.U.root.visible = false; return; }
    const U = (this.U ||= buildGoal()), B = boost ? MARKBOOST : null;
    if (U.root.parent !== scene) scene.add(U.root);
    U.root.visible = true; U.root.position.set(pos.x, y, pos.z);
    const sp = B ? B.speed : 1, k = B ? B.scale : 1;
    U.lift.position.y = (lift ?? U.base) + Math.sin(t * 2.1 * sp) * .09 * (B ? B.bob : 1);
    U.lift.scale.setScalar(k * (1 + Math.max(0, Math.sin(t * 3.2 * sp)) * .06));
    U.sparks.update(dt);
    U.ring.rotation.y += dt * .25 * sp; U.halo.material.opacity = (.16 + Math.sin(t * 2.4 * sp) * .05) * (B ? B.glow : 1);
    U.beam.material.opacity = (.3 + Math.sin(t * 3.1) * .06) * (B ? 1.6 : 1);
    U.bring.visible = !!B;
    if (B) { const r = 1 + ((t * .8) % 1) * .6; U.bring.scale.set(r, r, 1); U.bring.material.opacity = .85 * (1 - ((t * .8) % 1)); }
  }
  hide() { if (this.U) this.U.root.visible = false; }
}

// ================================================================ the marks over heads
// One pooled slot holds a group per kind; only the one in use is shown.
function buildHead(kind) {
  const root = new THREE.Group(), U = { root, kind };
  if (kind === 'arrow') { // a thing to use or pick up: the quest arrow, point down over it
    const lean0 = new THREE.Group(), glyph = arrowSprite(.5); lean0.add(glyph); root.add(lean0);
    Object.assign(U, { lean: lean0, glyph, sprite: true, h: .5 * QARROW_K });
    return U;
  }
  const dim = kind === 'wait', lean0 = new THREE.Group(), glyph = inked(voxelGeo(kind === '!' ? G_BANG : G_ASK, CELL, .085, dim ? DIM : GOLD, .014));
  lean0.add(glyph); root.add(lean0); Object.assign(U, { lean: lean0, glyph, h: G_BANG.length * CELL });
  if (!dim) { const halo = new THREE.Sprite(addMat(bandGlow(24, '255,196,70', 4), .2)); halo.scale.set(.8, 1, 1); halo.position.y = .28; root.add(halo); U.halo = halo; }
  return U;
}
// the mark over a head: this far above the top of the head (markHeight: the head's top -> the mark's height)
const MARK_ABOVE = .47;
export const markHeight = (top) => top + MARK_ABOVE + .05;
// one mark per spot: when several marks ask for the same spot in a frame, the higher rank wins (markers.ask)
const MARK_RANK = { '?': 4, '!': 3, wait: 2, dot: 1 };
const MARK_NEAR = { r: .5 };
export const markers = { stamp: -1, cur: [], prev: [], pool: [], ask(pos, x, z, kind, src, stamp) {
  if (stamp !== this.stamp) {
    this.stamp = stamp;
    for (let d of this.prev) this.pool.push(d);
    let f = this.prev;
    f.length = 0, this.prev = this.cur, this.cur = f;
  }
  let key = (MARK_RANK[kind] || 0) * 8 + (7 - src), ok = true, mine = null, same = (f) => pos && f.pos === pos || Math.abs(f.x - x) + Math.abs(f.z - z) < MARK_NEAR.r;
  for (let f of this.cur) same(f) && (f.src === src ? mine = f : f.key > key && (ok = false));
  for (let f of this.prev) f.src !== src && f.key > key && same(f) && (ok = false);
  let h = mine || this.pool.pop() || {};
  return h.pos = pos || null, h.x = x, h.z = z, h.key = key, h.src = src, mine || this.cur.push(h), ok;
} };
const TURN = 1.15; // how far a mark turns off the camera with her gaze (~65 deg): it never shows its mirrored back
export class HeadMarks {
  constructor(max = 10) { this.max = max; this.slots = []; this.i = 0; }
  begin() { this.i = 0; }
  // (x, y, z): the spot just over the head where the mark's foot floats; face: the way she looks (radians, as a rig's
  // rotation.y), or null to face the camera; phase: keeps neighbours from bobbing in step; o.boost: the starting island's
  // stronger look (markBoost), o.gy: the ground under her (its pulsing ring)
  put(scene, kind, x, y, z, t, yaw, _lvl = 0, phase = 0, face = null, o = null) {
    if (this.i >= this.max) return;
    if (kind === 'lock') return; // (Roy 06.11: no mark for a quest above V's level)
    let S = this.slots[this.i]; if (!S) { S = { root: new THREE.Group(), v: new Map(), cur: null, ring: null }; S.root.userData.mark = true; this.slots.push(S); }
    this.i++;
    if (S.root.parent !== scene) scene.add(S.root);
    let U = S.v.get(kind);
    if (!U) { U = buildHead(kind); S.v.set(kind, U); S.root.add(U.root); }
    if (S.cur && S.cur !== U) S.cur.root.visible = false;
    S.cur = U; U.root.visible = true; S.root.visible = true;
    const B = o?.boost ? MARKBOOST : null, still = kind === 'wait', sp = B ? B.speed : 1;
    S.boost = !!B;
    // the sprite look's motion (Roy): a plain, gentle bob; the gold marks pulse (Roy 06.11); the grey '?' holds still
    const bob = still ? 0 : Math.sin(t * 2.2 * sp + phase) * .06 * (B ? B.bob : 1);
    const k = (B ? B.scale : 1) * (still ? 1 : 1 + Math.max(0, Math.sin(t * 3.4 * sp + phase)) * .1);
    S.root.position.set(x, y + bob, z);
    U.root.scale.setScalar(k);
    if (!U.sprite) {
      // leaning back toward the camera, and turned the way she looks
      lean(U.lean, yaw, MARKCAM.tilt);
      const off = face == null ? 0 : wrapA(face - yaw);
      U.glyph.rotation.y = Math.max(-TURN, Math.min(TURN, off));
    }
    if (U.halo) U.halo.material.opacity = (.17 + Math.sin(t * 3.4 * sp + phase) * .07) * (B ? B.glow : 1);
    // the starting island: a pulsing ring of gold on the ground under a gold mark
    const ringOn = !!B && !still && o?.gy != null;
    if (ringOn && !S.ring) { S.ring = groundRing(MARKBOOST.ring); scene.add(S.ring); }
    if (S.ring) {
      if (S.ring.parent !== scene) scene.add(S.ring);
      S.ring.visible = ringOn;
      if (ringOn) { const f = (t * .9 + phase * .1) % 1, r = .8 + f * .5; S.ring.position.set(x, o.gy + .06, z); S.ring.scale.set(r, r, 1); S.ring.material.opacity = .9 * (1 - f * .8); }
    }
  }
  end() { for (let i = this.i; i < this.slots.length; i++) { this.slots[i].root.visible = false; if (this.slots[i].ring) this.slots[i].ring.visible = false; } }
  hide() { this.i = 0; this.end(); }
  // for the tests: what each slot in use shows
  shown() { return this.slots.slice(0, this.i).map((S) => ({ kind: S.cur?.kind, boost: !!S.boost, ring: !!S.ring?.visible, scale: S.cur?.root.scale.x, x: S.root.position.x, z: S.root.position.z })); }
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
// DOTRUN (towns2, Roy 26.11: FPS drops in the masters' towns; a square drew 10 talk dots = 20 draws): all of a pool's dots are
// one mesh and one ink hull (2 draws a pool, whatever the count): each dot's 60 vertices written at its place into one
// buffer, relative to an anchor near them (small numbers: the same sub-pixel accuracy as a mesh's own matrix), with the
// same two materials, turn (45 degrees) and size as the single meshes. A dot holds still, so the buffer is rewritten only
// for a dot that moved (a walking townsman's) or when the set changes; the pool that draws over roofs (depth test off) is
// written far-to-near, the order three drew the single meshes in. ?dotrun=0: a mesh and a hull per dot, as before.
export const DOTRUN = { on: !(typeof location !== 'undefined' && /[?&]dotrun=0\b/.test(location.search)), writes: 0 };
const DOTPOOLS = new Set();
// for the tests (perf166 towns, lever dotrun): the switch set while the world is held, every pool's dots put again as they stand
export function dotRunSet(on) {
  DOTRUN.on = !!on;
  for (const P of DOTPOOLS) { const L = P.shown(), sc = P.scene; P.begin(); if (sc) for (const d of L) P.put(sc, d[0], d[1], d[2], d[3]); P.end(P.cam); }
}
// A pool's one mesh is bounded by all its dots, so three would draw it while any part of that box is in view, where the
// single dots, each culled by its own bounds, drew nothing (a town's house front: +2 draws). So for each render of the scene
// (scene.onBeforeRender: the camera's matrices as three is about to cull with them) it is shown only when at least one dot's
// own bounds (the single mesh's sphere, centred on the dot, its radius grown by the centre's offset) are in that camera's view.
const _dfr = new THREE.Frustum(), _dpm = new THREE.Matrix4(), _dsp = new THREE.Sphere(), DOTSCENES = new WeakSet();
let dotRad = -1;
function dotsSeen(scene, cam) {
  if (!cam || !cam.isCamera) return;
  let fr = null;
  for (const P of DOTPOOLS) {
    const R = P.run; if (!R || !R.show || R.scene !== scene) continue;
    if (!fr) { fr = _dfr; fr.setFromProjectionMatrix(_dpm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth); }
    if (dotRad < 0) { const b = talkDotGeo().boundingSphere || (talkDotGeo().computeBoundingSphere(), talkDotGeo().boundingSphere); dotRad = b.radius + b.center.length(); }
    const W = R.want; let seen = false;
    for (let i = 0; i < R.n && !seen; i++) { const k = i * 4; _dsp.center.set(W[k], W[k + 1], W[k + 2]); _dsp.radius = dotRad * W[k + 3]; seen = fr.intersectsSphere(_dsp); }
    R.m.visible = seen;
  }
}
function dotHook(scene) {
  if (DOTSCENES.has(scene)) return; DOTSCENES.add(scene);
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, cam, rt) { prev.call(this, r, s, cam, rt); if (DOTRUN.on) dotsSeen(this, cam); };
}
const DOT_TURN = Math.PI / 4, DOT_FAR = 48; // (m from the anchor before it is moved: metres as float32 stay exact to ~4 um)
let dotSrc = null;
function dotSource() { // the dot's vertices and hull normals turned as the single mesh was (rotation.y = 45 degrees), once
  if (dotSrc) return dotSrc;
  const g = talkDotGeo(), h = hullGeo(g), p = g.attributes.position, n = h.attributes.normal, c = Math.cos(DOT_TURN), s = Math.sin(DOT_TURN), N = p.count;
  const P = new Float64Array(N * 3), H = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    P[i * 3] = x * c + z * s; P[i * 3 + 1] = y; P[i * 3 + 2] = -x * s + z * c;
    H[i * 3] = nx * c + nz * s; H[i * 3 + 1] = ny; H[i * 3 + 2] = -nx * s + nz * c;
  }
  h.dispose();
  return (dotSrc = { N, P, H, C: g.attributes.color.array });
}
export class TalkDots {
  constructor(max = 14, { onTop = false } = {}) { this.max = max; this.list = []; this.i = 0; this.onTop = onTop; this.run = null; this.scene = null; this.cam = null; this.merged = DOTRUN.on; DOTPOOLS.add(this); }
  begin() { this.i = 0; this.merged = DOTRUN.on; }
  put(scene, x, y, z, s = 1) {
    if (this.i >= this.max) return;
    this.scene = scene;
    if (this.merged) { const R = this.run || (this.run = this.build()), k = this.i++ * 4; R.want[k] = x; R.want[k + 1] = y; R.want[k + 2] = z; R.want[k + 3] = s; R.scene = scene; return; }
    let m = this.list[this.i];
    if (!m) {
      m = inked(talkDotGeo()); m.rotation.y = Math.PI / 4; m.userData.mark = true; this.list.push(m);
      if (this.onTop) { const T = onTopMats(), o = m.children[0]; m.material = T.fill; o.material = T.rim; o.renderOrder = 20; m.renderOrder = 21; }
    }
    this.i++;
    if (m.parent !== scene) scene.add(m);
    m.visible = true; m.position.set(x, y, z); m.scale.setScalar(s);
  }
  // the one mesh of the pool: `max` dots' room, the colours and hull normals (the same for every dot) written once
  build() {
    const S = dotSource(), n = this.max * S.N, pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), col = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let d = 0; d < this.max; d++) { col.set(S.C, d * S.N * 3); nor.set(S.H, d * S.N * 3); }
    pos.setUsage(THREE.DynamicDrawUsage);
    const gf = new THREE.BufferGeometry(), gh = new THREE.BufferGeometry(), sph = new THREE.Sphere();
    gf.setAttribute('position', pos); gf.setAttribute('color', new THREE.BufferAttribute(col, 3));
    gh.setAttribute('position', pos); gh.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    gf.boundingSphere = sph; gh.boundingSphere = sph; gf.setDrawRange(0, 0); gh.setDrawRange(0, 0);
    const m = new THREE.Mesh(gf, VCOL), o = new THREE.Mesh(gh, outlineMat);
    o.userData.outline = true; o.raycast = () => {}; m.raycast = () => {}; m.add(o); m.castShadow = false; m.userData.mark = true; m.visible = false;
    if (this.onTop) { const T = onTopMats(); m.material = T.fill; o.material = T.rim; o.renderOrder = 20; m.renderOrder = 21; }
    return { m, o, pos, sph, want: new Float32Array(this.max * 4), wrote: new Float32Array(this.max * 4).fill(NaN), ord: new Uint8Array(this.max), dep: new Float32Array(this.max), n: 0, scene: null, show: false };
  }
  // cam: the view's camera (only the pool drawn over roofs needs it: its dots are written far-to-near)
  end(cam) {
    if (cam) this.cam = cam;
    for (let i = this.merged ? 0 : this.i; i < this.list.length; i++) this.list[i].visible = false;
    const R = this.run; if (!R) return;
    const n = this.merged ? this.i : 0, m = R.m;
    R.show = n > 0;
    if (!n) { m.visible = false; return; }
    if (m.parent !== R.scene) { R.scene.add(m); dotHook(R.scene); }
    m.visible = true;
    const S = dotSource(), W = R.want, O = R.ord, A = R.pos.array, ap = m.position;
    for (let i = 0; i < n; i++) O[i] = i;
    if (this.onTop && cam && n > 1) { // three's order for see-through things of one render order: the far one first, then the older
      const e = cam.matrixWorldInverse.elements, D = R.dep;
      for (let i = 0; i < n; i++) D[i] = e[2] * W[i * 4] + e[6] * W[i * 4 + 1] + e[10] * W[i * 4 + 2];
      for (let i = 1; i < n; i++) { const k = O[i]; let j = i - 1; while (j >= 0 && D[O[j]] > D[k]) { O[j + 1] = O[j]; j--; } O[j + 1] = k; }
    }
    let all = R.n !== n && R.n === 0;
    if (!all) { const k = O[0] * 4; if (Math.abs(W[k] - ap.x) > DOT_FAR || Math.abs(W[k + 1] - ap.y) > DOT_FAR || Math.abs(W[k + 2] - ap.z) > DOT_FAR) all = true; }
    if (all) { const k = O[0] * 4; ap.set(Math.round(W[k]), Math.round(W[k + 1]), Math.round(W[k + 2])); m.updateMatrix(); R.wrote.fill(NaN); }
    let lo = -1, hi = -1; const X = R.wrote;
    for (let i = 0; i < n; i++) {
      const k = O[i] * 4, w = i * 4, x = W[k], y = W[k + 1], z = W[k + 2], s = W[k + 3];
      if (X[w] === x && X[w + 1] === y && X[w + 2] === z && X[w + 3] === s) continue;
      X[w] = x; X[w + 1] = y; X[w + 2] = z; X[w + 3] = s;
      const ox = x - ap.x, oy = y - ap.y, oz = z - ap.z, P = S.P; let a = i * S.N * 3;
      for (let v = 0; v < S.N * 3; v += 3, a += 3) { A[a] = ox + P[v] * s; A[a + 1] = oy + P[v + 1] * s; A[a + 2] = oz + P[v + 2] * s; }
      if (lo < 0) lo = i; hi = i;
    }
    if (lo >= 0 || R.n !== n) {
      if (lo >= 0) { R.pos.clearUpdateRanges(); R.pos.addUpdateRange(lo * S.N * 3, (hi - lo + 1) * S.N * 3); R.pos.needsUpdate = true; DOTRUN.writes++; }
      R.n = n; m.geometry.setDrawRange(0, n * S.N); R.o.geometry.setDrawRange(0, n * S.N);
      // the bounds of what is drawn (three culls the one mesh by them, as it culled each dot)
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, sm = 0;
      for (let i = 0; i < n; i++) { const w = i * 4; if (X[w] < x0) x0 = X[w]; if (X[w] > x1) x1 = X[w]; if (X[w + 1] < y0) y0 = X[w + 1]; if (X[w + 1] > y1) y1 = X[w + 1]; if (X[w + 2] < z0) z0 = X[w + 2]; if (X[w + 2] > z1) z1 = X[w + 2]; if (X[w + 3] > sm) sm = X[w + 3]; }
      R.sph.center.set((x0 + x1) / 2 - ap.x, (y0 + y1) / 2 - ap.y, (z0 + z1) / 2 - ap.z); R.sph.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + .4 * sm;
    }
  }
  hide() { this.i = 0; this.end(); }
  // for the tests: the dots shown, [x, y, z, size] each, in the order they were put
  shown() {
    const out = [];
    if (this.merged) { const W = this.run?.want; for (let i = 0; i < this.i; i++) out.push([W[i * 4], W[i * 4 + 1], W[i * 4 + 2], W[i * 4 + 3]]); }
    else for (let i = 0; i < this.i; i++) { const m = this.list[i]; out.push([m.position.x, m.position.y, m.position.z, m.scale.x]); }
    return out;
  }
}
