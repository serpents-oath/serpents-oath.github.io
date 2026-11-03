// Round 33 (Roy): the marks that tell V where to go and whom to talk to. One look, Roy's pick from three (round 33 sheets):
//  GoalMark  : "go here" (a story trigger spot, the followed quest's next spot): a gold voxel '!' that leans toward the
//              player's eye, over a small glowing plate in a broken ring of gold blocks, a soft beam and a few sparks.
//  HeadMarks : "talk here": a small voxel '!' or '?' over a person's head, slim, with a round coin for its dot, bobbing
//              gently and turned the way she looks. MapleStory's way (Roy, 3.11: "a question mark is when you completed the
//              quest"): '!' = a quest she can take / a story person V must talk to, '?' = a quest ready to hand in (or a
//              delivery to make here), 'wait' = a dim '?' that holds still (her quest is under way, not done yet),
//              'lock' = a dim '!' with the quest's level (above V for now).
//  TalkDots  : anyone else V can talk to (townsfolk, the trades, the ferryman): the small gold diamond, holding still.
// Everything is built once and shared; the per-frame work only moves things and writes a few floats in place.
import * as THREE from './three.module.min.js';
import { outlineMat } from './render.js';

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
// 3x5 pixel digits for the level plate under a dim '!'
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
const plateCache = new Map();
function levelPlate(lvl) {
  if (plateCache.has(lvl)) return plateCache.get(lvl);
  const s = String(lvl), w = s.length * 4 + 3, c = cnv(w, 9), x = c.getContext('2d');
  x.fillStyle = '#1c1018'; x.fillRect(0, 0, w, 9); x.fillStyle = '#3d2428'; x.fillRect(1, 1, w - 2, 7); x.fillStyle = '#efe6cf';
  [...s].forEach((d, k) => { const m = DIG[+d]; for (let b = 0; b < 15; b++) if (m[b] === '1') x.fillRect(2 + k * 4 + (b % 3), 2 + ((b / 3) | 0), 1, 1); });
  const t = pixTex(c); plateCache.set(lvl, t); return t;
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

// ================================================================ the "go here" mark
// Roy: the first look, more modest: a smaller footprint, a softer beam and glow, fewer sparks, the '!' turned to the eye
function buildGoal() {
  const root = new THREE.Group(); root.userData.mark = true;
  // the reference's chunky wedge: a tapered bar with a raised bright panel on its face and a bevelled lid, a cube dot
  const bar = new THREE.Group(), body = inked(taperBox(.46, .3, .7, .24, GOLD, 3)), panel = new THREE.Mesh(taperBox(.32, .17, .58, .29, GOLD, 1), VCOL), glint = new THREE.Mesh(taperBox(.05, .035, .4, .3, GOLD, 0), VCOL);
  const lid = inked(taperBox(.54, .54, .07, .3, GOLD, 1)); body.position.y = .35; panel.position.y = .36; glint.position.set(-.1, .42, .004); lid.position.y = .735; bar.add(body, panel, glint, lid); bar.position.y = .4;
  const dot = inked(taperBox(.24, .24, .24, .24, GOLD, 2)); dot.position.y = .12;
  const glyph = new THREE.Group(), tilt = new THREE.Group(); glyph.add(bar, dot); tilt.add(glyph);
  const halo = new THREE.Sprite(addMat(bandGlow(32, '255,190,70', 5, 2.4), .16)); halo.scale.set(1.5, 1.8, 1); halo.position.y = .5;
  const lift = new THREE.Group(); lift.add(halo, tilt); root.add(lift);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.14, .26, 1.4, 10, 1, true), addPlaneMat(beamTex(6), .32)); beam.position.y = .7;
  const plateMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const plate = new THREE.Group();
  const p1 = new THREE.Mesh(tintedBox(.46, .06, .46, GOLD[2], GOLD[4]), plateMat), p2 = new THREE.Mesh(tintedBox(.28, .05, .28, GOLD[1], GOLD[3]), plateMat);
  p1.position.y = .03; p2.position.y = .085; plate.add(p1, p2); plate.rotation.y = Math.PI / 4;
  const ring = new THREE.Group(), seg = tintedBox(.42, .06, .1, GOLD[1], GOLD[4]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, s = new THREE.Mesh(seg, plateMat); s.position.set(Math.cos(a) * .72, .035, Math.sin(a) * .72); s.rotation.y = -a + Math.PI / 2; ring.add(s); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), addPlaneMat(bandGlow(32, '255,190,70', 4, 1.4), .22)); floor.rotation.x = -Math.PI / 2; floor.position.y = .03;
  const sparks = new Sparks(7, { r: .7, h: 2.1, speed: .4, color: GOLD[1], size: 2 });
  root.add(beam, plate, ring, floor, sparks.obj);
  return { root, lift, tilt, glyph, dot, halo, ring, sparks, beam, base: 1.3 };
}
export class GoalMark {
  constructor() { this.U = null; }
  // pos: {x, z} or null; y: the ground there; yaw: the camera's yaw (the '!' turns to face it)
  update(scene, pos, y, t, dt, yaw) {
    if (!pos) { if (this.U) this.U.root.visible = false; return; }
    const U = (this.U ||= buildGoal());
    if (U.root.parent !== scene) scene.add(U.root);
    U.root.visible = true; U.root.position.set(pos.x, y, pos.z);
    U.lift.position.y = U.base + Math.sin(t * 2.1) * .07;
    U.sparks.update(dt);
    lean(U.tilt, yaw, MARKCAM.tiltGoal); U.glyph.rotation.y = .12; // just off square, so its gold depth shows
    U.dot.position.y = .12 - Math.max(0, Math.sin(t * 2.1 - .9)) * .025;
    U.ring.rotation.y += dt * .25; U.halo.material.opacity = .16 + Math.sin(t * 2.4) * .05;
    U.beam.material.opacity = .3 + Math.sin(t * 3.1) * .06;
  }
  hide() { if (this.U) this.U.root.visible = false; }
}

// ================================================================ the marks over heads
// One pooled slot holds a group per kind; only the one in use is shown.
function buildHead(kind) {
  const dim = kind === 'lock' || kind === 'wait', root = new THREE.Group(), U = { root, kind };
  const lean0 = new THREE.Group(), glyph = inked(voxelGeo(kind === '!' || kind === 'lock' ? G_BANG : G_ASK, CELL, .085, dim ? DIM : GOLD, .014));
  lean0.add(glyph); root.add(lean0); Object.assign(U, { lean: lean0, glyph, h: G_BANG.length * CELL });
  if (kind === 'wait') { /* a quiet grey '?': no glow, no level */ }
  else if (!dim) { const halo = new THREE.Sprite(addMat(bandGlow(24, '255,196,70', 4), .2)); halo.scale.set(.8, 1, 1); halo.position.y = .28; root.add(halo); U.halo = halo; }
  else { const plate = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, transparent: true })); plate.center.set(.5, 1); plate.position.y = -.04; root.add(plate); U.plate = plate; }
  return U;
}
const TURN = 1.15; // how far a mark turns off the camera with her gaze (~65 deg): it never shows its mirrored back
export class HeadMarks {
  constructor(max = 10) { this.max = max; this.slots = []; this.i = 0; }
  begin() { this.i = 0; }
  // (x, y, z): the spot just over the head where the mark's foot floats; face: the way she looks (radians, as a rig's
  // rotation.y), or null to face the camera; phase: keeps neighbours from bobbing in step
  put(scene, kind, x, y, z, t, yaw, lvl = 0, phase = 0, face = null) {
    if (this.i >= this.max) return;
    let S = this.slots[this.i]; if (!S) { S = { root: new THREE.Group(), v: new Map(), cur: null }; S.root.userData.mark = true; this.slots.push(S); }
    this.i++;
    if (S.root.parent !== scene) scene.add(S.root);
    let U = S.v.get(kind);
    if (!U) { U = buildHead(kind); S.v.set(kind, U); S.root.add(U.root); }
    if (S.cur && S.cur !== U) S.cur.root.visible = false;
    S.cur = U; U.root.visible = true; S.root.visible = true;
    const bob = kind === 'lock' || kind === 'wait' ? 0 : Math.sin(t * 2.2 + phase) * .06; // the sprite look's motion (Roy): a plain, gentle bob
    S.root.position.set(x, y + bob + (kind === 'lock' && lvl ? .3 : 0), z); // (the level plate hangs under a dim '!')
    // leaning back toward the camera, and turned the way she looks
    lean(U.lean, yaw, MARKCAM.tilt);
    const off = face == null ? 0 : wrapA(face - yaw);
    U.glyph.rotation.y = Math.max(-TURN, Math.min(TURN, off));
    if (U.halo) U.halo.material.opacity = .17 + Math.sin(t * 2.2 + phase) * .05;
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
      m = inked(talkDotGeo()); m.rotation.y = Math.PI / 4; m.userData.mark = true; this.list.push(m);
      if (this.onTop) { const T = onTopMats(), o = m.children[0]; m.material = T.fill; o.material = T.rim; o.renderOrder = 20; m.renderOrder = 21; }
    }
    this.i++;
    if (m.parent !== scene) scene.add(m);
    m.visible = true; m.position.set(x, y, z); m.scale.setScalar(s);
  }
  end() { for (let i = this.i; i < this.list.length; i++) this.list[i].visible = false; }
  hide() { this.i = 0; this.end(); }
}
