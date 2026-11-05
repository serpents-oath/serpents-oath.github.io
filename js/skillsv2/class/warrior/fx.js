// SKILLS V2, package W (Documentation/skills-v2/IMPLEMENTATION_PLAN.md "W"): the warrior's VFX toolkit. Every warrior skill
// (looks.js) is built from these pieces, in the class language of IDENTITY.md: hammered bronze, blood red, bone and earth;
// grounded and heavy; shockwaves that run along the ground; dust, hot sparks and stone, never a cube or a square chip
// (Roy 05.11: every particle in the game is a soft round dot; stone is an irregular shaded shard, never a box).
// Pieces (all owned by the cast through c.kit, so a cut or finished cast leaves nothing behind, unless `keep` is asked for: a
// banner, a dome or a pinned spear that outlives the cast's pose, still on the kit's own clock and its MAX_LIVE ceiling):
//   arc / streak / helix   a swept ribbon of light (one mesh, one draw): a crescent, a thrust line, a spiral; the head is
//                          hot, the body bronze or blood, the tail fades; per-vertex alpha, no texture
//   ring / wave            a soft ground ring (a shockwave) and a low standing wall of light on it
//   dust / sparks / rocks  soft earth-coloured dust clouds, additive hot sparks, irregular stone shards (billboards)
//   decal                  a crack, a crater, a scorch or a glyph laid on the ground (canvas art, drawn once and cached)
//   glyph                  a glyph billboard (an owl, a seal, an eye, horns, a pennant, a medallion ...)
//   ghost                  a translucent copy of her posed body (one baked mesh shared by every copy of one cast)
//   meshes                 spear, aspis, tower shield, dome, banner, pillar, club, chain (instanced links)
// Budget (catalog/common.js PERF, vfx_spec.particles): every soft sprite a cast makes is counted against its record's
// particle budget (reduced on the low graphics tier); a piece asks before it makes its dots and gets what is left. No lights.
// Readability: ground pieces draw under the boss telegraphs (renderOrder 2-3 < the kit's 4-6) and every piece is dimmed near
// a boss (brief 11: "VFX never hide a boss's attack markings").
import * as THREE from '../../../three.module.min.js';
import { softSprite } from '../../../softfx.js';
import { fxLow, fxCount } from '../../../pxfx.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const easeOut = (x) => 1 - (1 - clamp(x, 0, 1)) ** 3;
const rnd = (a, b) => a + Math.random() * (b - a);
const C3 = (c) => new THREE.Color(c);

// ---- the warrior's colours by job (IDENTITY.md: tier 1 bronze; 2 Myrmidon blue-bronze; 3 bronze with gold glyphs; 4 blood red;
// 5 the finale gold and lion-tawny). hot = the head of a stroke, body = its colour, deep = its shadow side, dust = the ground
export const TIER = {
  1: { hot: '#fff0c8', body: '#e0a050', deep: '#8a4a1e', blood: '#c8323a', glow: '#ffc870', dust: '#a89070', glyph: '#f0c070' },
  2: { hot: '#f4fbff', body: '#d8a860', deep: '#3e6a8a', blood: '#c8323a', glow: '#9fd0f0', dust: '#a89478', glyph: '#bfe0ff' },
  3: { hot: '#fff6d0', body: '#e8b048', deep: '#7a4a18', blood: '#c03030', glow: '#ffd870', dust: '#a89070', glyph: '#ffd870' },
  4: { hot: '#ffe0c8', body: '#e0303a', deep: '#4a0810', blood: '#e0303a', glow: '#ff6a50', dust: '#8a6a58', glyph: '#ff8a70' },
  5: { hot: '#fffbe0', body: '#ffcc50', deep: '#9a5a18', blood: '#c8323a', glow: '#ffe08a', dust: '#b09a74', glyph: '#ffe08a' },
};
export const EARTH = ['#8a7258', '#a89070', '#6a5642', '#c0aa86'];
export const STONE = ['#8c8478', '#a8a094', '#6c665e'];

// ---- what was made (tests and the contact sheet read it): per cast id, the peak of live soft dots against the budget
export const STATS = { made: 0, peak: {}, max: {}, pieces: {} };

// ------------------------------------------------------------------------------------------------ the budget
export function budgetOf(rec) {
  const P = rec?.vfx_spec?.particles || {}, max = fxLow() ? (P.reduced || 8) : fxCount(P.max || 24);
  return { max, live: [], id: rec?.skill_id || '?', used() { this.live = this.live.filter((x) => !x.e.dead); return this.live.reduce((a, x) => a + x.n, 0); } };
}
// how many dots a piece may make now (and the peak is noted)
function take(B, n) {
  if (!B) return n;
  const k = Math.max(0, Math.min(n | 0, B.max - B.used()));
  return k;
}
function noteLive(B, e, n) {
  if (!B || !n) return;
  B.live.push({ e, n }); const u = B.used();
  STATS.peak[B.id] = Math.max(STATS.peak[B.id] || 0, u); STATS.max[B.id] = B.max;
}
function notePiece(B, kind) { if (!B) return; const m = STATS.pieces[B.id] ||= {}; m[kind] = (m[kind] || 0) + 1; STATS.made++; }

// the cast's context for every piece: { c, B (budget), dim (near a boss), keep }
export function fxCtx(c, rec) {
  const g = c.g, p = c.p;
  let dim = 1;
  for (const e of g.enemies || []) if (!e.dead && (e.boss || e.T?.boss || e.T?.bossScale) && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 22) { dim = .65; break; }
  return { c, g, B: budgetOf(rec), dim, rec };
}
const addTo = (X, obj, life, upd, keep) => (keep ? X.c.kit.raw.add(obj, life, upd) : X.c.kit.add(obj, life, upd));
const groundY = (X, x, z, y0) => X.c.kit.raw.ground(x, z, y0);
const own = (m) => { m.userData.own = true; return m; };

// ------------------------------------------------------------------------------------------------ textures (canvas, cached)
const TEX = new Map();
function canvasTex(key, w, h, draw, o = {}) {
  if (TEX.has(key)) return TEX.get(key);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  draw(x, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter; t.magFilter = o.nearest ? THREE.NearestFilter : THREE.LinearFilter;
  if (o.repeat) { t.wrapS = THREE.RepeatWrapping; if (o.repeat > 1) t.repeat.x = o.repeat; }
  t.userData.shared = true; TEX.set(key, t); return t;
}
// a soft ring band, white (tinted by the material): inner .. outer as shares of the radius
function ringTex(inner) {
  const k = Math.round(inner * 100);
  return canvasTex('wring' + k, 128, 128, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2), a = inner;
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(Math.max(0, a - .04), 'rgba(255,255,255,0)');
    g.addColorStop(a + (1 - a) * .55, 'rgba(255,255,255,.55)'); g.addColorStop(.94, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  });
}
// a vertical fade (the standing wall of light on a ring)
function wallTex() {
  return canvasTex('wwall', 4, 64, (x, w, h) => { const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
}
// stone shards: irregular shaded polygons (never a square)
function rockTex(i) {
  return canvasTex('wrock' + i, 32, 32, (x) => {
    const n = 5 + (i % 3), pts = [];
    let s = 1 + i * 7; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let j = 0; j < n; j++) { const a = j / n * TAU + R() * .5, r = 9 + R() * 6; pts.push([16 + Math.cos(a) * r, 16 + Math.sin(a) * r * (.7 + R() * .3)]); }
    x.beginPath(); pts.forEach(([X, Y], j) => (j ? x.lineTo(X, Y) : x.moveTo(X, Y))); x.closePath();
    const g = x.createLinearGradient(6, 6, 26, 26); g.addColorStop(0, '#ffffff'); g.addColorStop(.5, '#c8c8c8'); g.addColorStop(1, '#6a6a6a');
    x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(40,30,25,.7)'; x.lineWidth = 1.5; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); x.lineTo(pts[1][0], pts[1][1]); x.stroke();
  });
}
// a ground crack: jagged branches from the centre, dark with a hot seam (seam: the glow colour or null)
function crackTex(seed, seam) {
  return canvasTex('wcrack' + seed + (seam || ''), 128, 128, (x) => {
    let s = 11 + seed * 131; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const lines = [];
    const branch = (X, Y, a, len, wd, d) => {
      let px = X, py = Y; const segs = 4 + (R() * 3 | 0), pts = [[px, py]];
      for (let i = 0; i < segs; i++) { a += (R() - .5) * .9; const l = len / segs; px += Math.cos(a) * l; py += Math.sin(a) * l; pts.push([px, py]); if (d < 2 && R() < .35) branch(px, py, a + (R() < .5 ? .7 : -.7), len * .45, wd * .6, d + 1); }
      lines.push({ pts, wd });
    };
    const n = 6 + (seed % 3);
    for (let i = 0; i < n; i++) branch(64, 64, i / n * TAU + R() * .4, 30 + R() * 24, 2.8, 0);
    x.lineCap = 'round'; x.lineJoin = 'round';
    const stroke = (col, k, dx = 0, dy = 0) => { x.strokeStyle = col; for (const L of lines) { x.lineWidth = L.wd * k; x.beginPath(); L.pts.forEach(([X, Y], i) => (i ? x.lineTo(X + dx, Y + dy) : x.moveTo(X + dx, Y + dy))); x.stroke(); } };
    // a chiselled split, not an ink blot: a soft dusty shoulder, a lit lip on one side, a thin dark seam
    stroke('rgba(120,92,64,.3)', 2.1); stroke('rgba(255,236,200,.28)', .55, -.9, -.9); stroke('rgba(44,28,18,.85)', .75);
    if (seam) stroke(seam, .34);
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 18); g.addColorStop(0, 'rgba(40,26,18,.5)'); g.addColorStop(1, 'rgba(40,26,18,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    // the far ends run out into the ground
    x.globalCompositeOperation = 'destination-in';
    const m = x.createRadialGradient(64, 64, 20, 64, 64, 63); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m; x.fillRect(0, 0, 128, 128);
    x.globalCompositeOperation = 'source-over';
  });
}
// a crater: a dark dished floor and a bright broken rim
function craterTex() {
  return canvasTex('wcrater', 128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(26,18,12,.85)'); g.addColorStop(.55, 'rgba(60,44,32,.75)'); g.addColorStop(.78, 'rgba(150,124,96,.85)'); g.addColorStop(.86, 'rgba(90,70,52,.6)'); g.addColorStop(1, 'rgba(90,70,52,0)');
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(20,12,8,.8)'; x.lineWidth = 2; x.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .3; x.beginPath(); x.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); x.lineTo(64 + Math.cos(a + .12) * 58, 64 + Math.sin(a + .12) * 58); x.stroke(); }
  });
}
// a scorch: a soft dark burn with a warm edge
function scorchTex() {
  return canvasTex('wscorch', 64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(20,10,6,.8)'); g.addColorStop(.6, 'rgba(60,24,12,.5)'); g.addColorStop(.85, 'rgba(160,60,20,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
}
// a four-pointed glint (a stun star, a parry spark)
function starTex() {
  return canvasTex('wstar', 32, 32, (x) => {
    x.fillStyle = '#ffffff'; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU - Math.PI / 2, r = i % 2 ? 3 : 15; x.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); }
    x.closePath(); x.fill();
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 8); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  });
}

// ---- glyphs: thin gold line art, white (tinted), drawn once
const GLYPH = {
  seal(x) { circ(x, 64, 64, 54, 5); circ(x, 64, 64, 42, 2.5); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; x.beginPath(); x.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); x.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52); x.stroke(); } x.lineWidth = 6; x.beginPath(); x.moveTo(64, 30); x.lineTo(64, 98); x.moveTo(44, 46); x.lineTo(84, 46); x.stroke(); },
  owl(x) { circ(x, 64, 64, 56, 4); x.lineWidth = 5; circ(x, 46, 58, 15, 5); circ(x, 82, 58, 15, 5); dot(x, 46, 58, 6); dot(x, 82, 58, 6); x.beginPath(); x.moveTo(58, 74); x.lineTo(64, 86); x.lineTo(70, 74); x.stroke(); x.beginPath(); x.moveTo(30, 40); x.lineTo(46, 30); x.lineTo(56, 40); x.moveTo(98, 40); x.lineTo(82, 30); x.lineTo(72, 40); x.stroke(); x.beginPath(); x.arc(64, 64, 36, .55, Math.PI - .55); x.stroke(); },
  eye(x) { x.lineWidth = 6; x.beginPath(); x.moveTo(14, 64); x.quadraticCurveTo(64, 14, 114, 64); x.quadraticCurveTo(64, 114, 14, 64); x.stroke(); circ(x, 64, 64, 20, 6); dot(x, 64, 64, 9); },
  horns(x) { x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(52, 92); x.bezierCurveTo(20, 84, 10, 50, 22, 22); x.moveTo(76, 92); x.bezierCurveTo(108, 84, 118, 50, 106, 22); x.stroke(); x.lineWidth = 5; x.beginPath(); x.arc(64, 96, 14, Math.PI, TAU); x.stroke(); },
  pennant(x) { x.lineWidth = 5; x.beginPath(); x.moveTo(34, 10); x.lineTo(34, 118); x.stroke(); x.beginPath(); x.moveTo(36, 14); x.lineTo(108, 34); x.lineTo(36, 56); x.closePath(); x.globalAlpha = .55; x.fill(); x.globalAlpha = 1; x.stroke(); },
  gate(x) { circ(x, 64, 64, 58, 7); circ(x, 64, 64, 46, 3); circ(x, 64, 64, 18, 5); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.lineWidth = 4; x.beginPath(); x.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18); x.lineTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); x.stroke(); } for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; dot(x, 64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52, 2.2); } },
  lion(x) { x.lineWidth = 6; x.lineCap = 'round'; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(30 + i * 22, 22 + Math.abs(i - 1.5) * 6); x.quadraticCurveTo(26 + i * 22, 60, 38 + i * 20, 104); x.stroke(); } },
  mountain(x) { x.lineWidth = 5; x.lineJoin = 'round'; x.beginPath(); x.moveTo(6, 110); x.lineTo(44, 38); x.lineTo(60, 62); x.lineTo(80, 18); x.lineTo(122, 110); x.stroke(); x.globalAlpha = .35; x.fill(); x.globalAlpha = 1; x.beginPath(); x.moveTo(70, 38); x.lineTo(80, 18); x.lineTo(90, 38); x.stroke(); },
  globe(x) { circ(x, 64, 64, 56, 4); x.lineWidth = 2.5; for (const k of [.35, .7]) { x.beginPath(); x.ellipse(64, 64, 56 * k, 56, 0, 0, TAU); x.stroke(); } for (const y of [-30, 0, 30]) { const r = Math.sqrt(56 * 56 - y * y); x.beginPath(); x.ellipse(64, 64 + y, r, r * .18, 0, 0, TAU); x.stroke(); } for (let i = 0; i < 7; i++) dot(x, 30 + (i * 37) % 70, 30 + (i * 53) % 70, 2.5); },
  chevron(x) { x.lineWidth = 12; x.lineJoin = 'round'; x.beginPath(); x.moveTo(24, 84); x.lineTo(64, 44); x.lineTo(104, 84); x.stroke(); },
  threat(x) { x.beginPath(); x.moveTo(64, 10); x.lineTo(84, 74); x.lineTo(44, 74); x.closePath(); x.globalAlpha = .9; x.fill(); x.globalAlpha = 1; dot(x, 64, 100, 11); },
  shieldmark(x) { x.lineWidth = 6; x.beginPath(); x.moveTo(64, 12); x.lineTo(108, 28); x.quadraticCurveTo(106, 88, 64, 116); x.quadraticCurveTo(22, 88, 20, 28); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(52, 40); x.lineTo(70, 64); x.lineTo(58, 70); x.lineTo(76, 96); x.stroke(); },
  claw(x) { x.lineWidth = 8; x.lineCap = 'round'; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(30 + i * 26, 16); x.quadraticCurveTo(46 + i * 22, 64, 34 + i * 26, 112); x.stroke(); } },
  serpent(x) { x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(14, 96); x.bezierCurveTo(40, 120, 60, 70, 82, 58); x.stroke(); x.beginPath(); x.moveTo(74, 46); x.quadraticCurveTo(118, 34, 116, 62); x.quadraticCurveTo(100, 74, 76, 68); x.closePath(); x.globalAlpha = .7; x.fill(); x.globalAlpha = 1; x.stroke(); dot(x, 100, 52, 4); x.lineWidth = 3; x.beginPath(); x.moveTo(116, 62); x.lineTo(126, 66); x.moveTo(116, 62); x.lineTo(124, 72); x.stroke(); },
};
const GREEK = ['Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ϛ', 'Ζ', 'Η', 'Θ', 'Ι', 'ΙΑ', 'ΙΒ'];
function circ(x, X, Y, r, wd) { x.lineWidth = wd; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.stroke(); }
function dot(x, X, Y, r) { x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); }
export function glyphTex(kind) {
  return canvasTex('wglyph:' + kind, 128, 128, (x) => {
    x.strokeStyle = '#ffffff'; x.fillStyle = '#ffffff'; x.lineCap = 'round'; x.lineJoin = 'round';
    const m = /^medal(\d+)$/.exec(kind);
    if (m) { circ(x, 64, 64, 56, 6); circ(x, 64, 64, 46, 2); x.globalAlpha = .25; dot(x, 64, 64, 46); x.globalAlpha = 1; x.font = 'bold 44px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(GREEK[+m[1] % 12], 64, 66); return; }
    (GLYPH[kind] || GLYPH.seal)(x);
  });
}

// how loud the pack reads at the game's own camera (Roy 05.11, the contact sheets: on bright sand a thin, quick stroke is not
// there at all): strokes a third wider, every flash and stroke a third longer, hit flashes and sparks larger
export const READ = { w: 1.3, life: 1.3, dot: 1.35, bloom: 1.3 };
// ------------------------------------------------------------------------------------------------ the swept ribbon
// one mesh of n segments; edge(u, out) and inner(u, out) give the two edges (world or group space); per frame the head runs
// 0 -> 1 over `sweep` of its life, the tail trails it by `tail` (shares of the length), then everything fades out
function ribbonGeo(n) {
  const g = new THREE.BufferGeometry(), N = (n + 1) * 2, idx = [];
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 4), 4));
  g.setIndex(idx); g.userData.own = true; return g;
}
function ribbonMat(add) {
  return own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
}
export function ribbon(X, o) {
  const n = o.n ?? 28, geo = ribbonGeo(n), mesh = new THREE.Mesh(geo, ribbonMat(o.add !== false)), P = geo.attributes.position.array, Cl = geo.attributes.color.array;
  mesh.renderOrder = o.order ?? 8; mesh.frustumCulled = false;
  // a glow stroke carries a soft dark bed under it (the same geometry, its colours deepened, normal blending): on bright
  // ground (sand, marble, snow) an additive stroke alone washes out; with its bed it reads on any ground
  if (o.add !== false && o.under !== false) {
    const bed = new THREE.Mesh(geo, own(new THREE.MeshBasicMaterial({ vertexColors: true, color: o.underCol || X.T?.deep || '#4a1408', transparent: true, opacity: (o.underOp ?? .5) * X.dim, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    bed.renderOrder = (o.order ?? 8) - 1; bed.frustumCulled = false; mesh.add(bed);
  }
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const place = () => { for (let i = 0; i <= n; i++) { const u = i / n; o.edge(u, v); o.inner(u, w); P.set([v.x, v.y, v.z], i * 6); P.set([w.x, w.y, w.z], i * 6 + 3); } geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere(); };
  place();
  const hot = C3(o.hot || '#ffffff'), body = C3(o.body || '#e0a050'), tail = C3(o.tailCol || o.body || '#e0a050'), cc = new THREE.Color();
  const sweep = o.sweep ?? .35, tl = o.tail ?? .7, op = (o.op ?? 1) * X.dim, innerK = o.innerK ?? .12, life = (o.life ?? .45) * (o.headAt ? 1 : READ.life);
  if (o.parent) o.parent.add(mesh);
  const holder = o.parent ? null : mesh;
  if (o.pos) mesh.position.set(o.pos.x, o.pos.y, o.pos.z);
  if (o.rot) mesh.rotation.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ');
  notePiece(X.B, 'ribbon');
  const upd = (e, k) => {
    if (o.live) place();
    const head = o.headAt ? o.headAt(k) : easeOut(k / sweep), fade = o.fadeAt != null ? (k < o.fadeAt ? 1 : 1 - sm((k - o.fadeAt) / (1 - o.fadeAt))) : (k < sweep ? 1 : 1 - sm((k - sweep) / (1 - sweep)));
    for (let i = 0; i <= n; i++) {
      const u = i / n, d = head - u;
      let a = d < 0 ? 0 : tl > 0 ? 1 - clamp(d / tl, 0, 1) : 1;
      a = a * a * (o.taper ? Math.sin(Math.PI * clamp(u, 0, 1)) ** .35 : 1) * fade * op;
      const q = clamp(1 - d / Math.max(.05, tl * .35), 0, 1); cc.copy(body).lerp(tail, clamp(d / Math.max(.01, tl), 0, 1)).lerp(hot, q * .85);
      Cl.set([cc.r, cc.g, cc.b, a], i * 8); Cl.set([cc.r, cc.g, cc.b, a * innerK], i * 8 + 4);
    }
    geo.attributes.color.needsUpdate = true;
    o.upd?.(e, k, mesh);
  };
  upd(null, 0);
  const ent = holder ? addTo(X, holder, life, upd, o.keep) : addTo(X, null, life, upd, o.keep);
  if (!holder) { const kill0 = ent.kill; ent.kill = () => { mesh.removeFromParent(); geo.dispose(); mesh.material.dispose(); for (const q of mesh.children) q.material?.dispose(); kill0(); }; }
  ent.mesh = mesh; return ent;
}
// a crescent: centre, facing f, radius r, from angle a0 to a1 (radians from her front, + to her right), at height y, the
// plane rolled by `roll` (0 flat, PI/2 standing in her forward plane) and pitched by `pitch`; w its thickness at the middle
export function arc(X, o) {
  const r = o.r ?? 2, w = o.w ?? .5, a0 = o.a0 ?? -1, a1 = o.a1 ?? 1, y = o.y ?? 1;
  const at = (u, rr, out) => { const t = a0 + (a1 - a0) * u; return out.set(Math.sin(t) * rr, 0, Math.cos(t) * rr); };
  const thick = (u) => w * READ.w * Math.sin(Math.PI * u) ** .6 + (o.w0 ?? .02);
  return ribbon(X, { ...o, pos: { x: o.at.x, y: o.at.y + y, z: o.at.z }, rot: [o.pitch || 0, o.f || 0, o.roll || 0],
    edge: (u, out) => at(u, r + (o.out ?? 0) * thick(u), out), inner: (u, out) => at(u, r - thick(u), out) });
}
// a straight stroke from A to B (a thrust, a beam, a cut line): two crossed ribbons give it body from every view
export function streak(X, A, B, o = {}) {
  const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, L = Math.hypot(dx, dz) || 1, sx = -dz / L, sz = dx / L, w = (o.w ?? .18) * READ.w;
  const prof = (u) => w * (o.flat ? 1 : Math.sin(Math.PI * Math.min(1, u * 1.15)) ** .5 * (1 - u * .5)) + .01;
  const pt = (u, out) => out.set(A.x + dx * u, A.y + dy * u, A.z + dz * u);
  const mk = (vert) => ribbon(X, { ...o, n: o.n ?? 16, taper: false,
    edge: (u, out) => (pt(u, out), vert ? (out.y += prof(u)) : (out.x += sx * prof(u), out.z += sz * prof(u)), out),
    inner: (u, out) => (pt(u, out), vert ? (out.y -= prof(u)) : (out.x -= sx * prof(u), out.z -= sz * prof(u)), out), innerK: o.innerK ?? 1 });
  const a = mk(false); if (o.single) return a;
  mk(true); return a;
}
// a vertical stroke of light standing at a point (a verdict, a pillar of gold, a cleave from above)
export function pillar(X, at, o = {}) {
  const h = o.h ?? 4, w = o.w ?? .3, y0 = o.y0 ?? 0;
  return streak(X, { x: at.x, y: at.y + y0 + h, z: at.z }, { x: at.x + .001, y: at.y + y0, z: at.z + .001 }, { ...o, w, n: 12 });
}
// a helix of light round a moving point (a serpent coiling round a dive)
export function helix(X, getC, o = {}) {
  const r = o.r ?? 1, turns = o.turns ?? 2, h = o.h ?? 2.4, w = o.w ?? .14;
  const P = (u, rr, out) => { const C = getC() || { x: 0, y: 0, z: 0 }, a = u * turns * TAU + (o.a0 || 0); return out.set(C.x + Math.sin(a) * rr, C.y + .2 + u * h, C.z + Math.cos(a) * rr); };
  return ribbon(X, { ...o, n: o.n ?? 40, live: true, edge: (u, out) => P(u, r + w, out), inner: (u, out) => P(u, r - w, out), innerK: .5 });
}

// ------------------------------------------------------------------------------------------------ rings and walls
export function ring(X, at, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), own(new THREE.MeshBasicMaterial({ map: ringTex(o.inner ?? .78), color: o.color || '#ffd8a0', transparent: true, depthWrite: false, fog: false, blending: o.add === false ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide })));
  m.geometry.userData.own = true; m.rotation.x = -Math.PI / 2; m.renderOrder = o.order ?? 3;
  const y = (o.y ?? groundY(X, at.x, at.z, at.y)) + (o.lift ?? .06); m.position.set(at.x, y, at.z);
  const r0 = o.r0 ?? .3, r1 = o.r1 ?? 3, op = (o.op ?? 1) * X.dim, delay = o.delay || 0, life = (o.life ?? .5) * (o.hold || o.ease ? 1 : READ.life) + delay; // (a telegraph, timed to its blow, keeps its time)
  m.visible = delay <= 0; m.scale.set(r0 * 2, r0 * 2, 1);
  notePiece(X.B, 'ring');
  return addTo(X, m, life, (e, k) => {
    const t = e.t - delay; if (t < 0) return; m.visible = true; const q = t / (life - delay);
    const r = o.hold ? r1 : r0 + (r1 - r0) * (o.ease ? o.ease(q) : easeOut(q)); m.scale.set(r * 2, r * 2, 1);
    m.material.opacity = op * (o.hold ? (q < .1 ? q / .1 : q > .8 ? (1 - q) / .2 : 1) * (o.pulse ? .75 + .25 * Math.sin(e.t * o.pulse) : 1) : q < .08 ? q / .08 : 1 - sm((q - .2) / .8));
    if (o.follow) { const P = o.follow(); if (P) m.position.set(P.x, (o.y ?? groundY(X, P.x, P.z, P.y)) + (o.lift ?? .06), P.z); }
  }, o.keep);
}
// a standing wall of light on a ring (the front of a shockwave), height h
export function wave(X, at, o = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), own(new THREE.MeshBasicMaterial({ map: wallTex(), color: o.color || '#ffd8a0', transparent: true, depthWrite: false, fog: false, blending: o.add === false ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide })));
  m.geometry.userData.own = true; m.renderOrder = o.order ?? 7;
  const h = o.h ?? .6, y = (o.y ?? groundY(X, at.x, at.z, at.y)) + h / 2 + .02; m.position.set(at.x, y, at.z);
  const r0 = o.r0 ?? .3, r1 = o.r1 ?? 3, op = (o.op ?? .8) * X.dim, delay = o.delay || 0, life = (o.life ?? .5) + delay;
  m.visible = delay <= 0; m.scale.set(r0, h, r0);
  notePiece(X.B, 'wave');
  return addTo(X, m, life, (e, k) => {
    const t = e.t - delay; if (t < 0) return; m.visible = true; const q = t / (life - delay), r = r0 + (r1 - r0) * easeOut(q);
    m.scale.set(r, h * (1 - q * .5), r); m.position.y = y - h * q * .25; m.material.opacity = op * (1 - sm(q));
  }, o.keep);
}

// ------------------------------------------------------------------------------------------------ dots: dust, sparks, motes
function dots(X, n, mk, life, upd, keep) {
  const k = take(X.B, n); if (!k) return null;
  const grp = new THREE.Group(), parts = [];
  for (let i = 0; i < k; i++) { const p = mk(i, k); grp.add(p.s); parts.push(p); }
  const ent = addTo(X, grp, life, (e, q, dt) => upd(parts, e, q, dt, grp), keep);
  noteLive(X.B, ent, k); notePiece(X.B, 'dots');
  return ent;
}
// dust: soft earth clouds rolling out along the ground and rising slowly (normal blending: it hides, never glows)
export function dust(X, at, o = {}) {
  const cols = o.colors || EARTH, R = o.r ?? 1.2, size = o.size ?? .7, gy = groundY(X, at.x, at.z, at.y), life = o.life ?? 1.1;
  return dots(X, o.n ?? 8, (i, k) => {
    const a = (o.a0 ?? 0) + (o.spread ?? TAU) * (i + Math.random() * .6) / k - (o.spread ? o.spread / 2 : 0), sp = (o.speed ?? 2.2) * rnd(.5, 1.1), s = softSprite(cols[i % cols.length], 0, false);
    s.renderOrder = 2; s.position.set(at.x + Math.sin(a) * R * rnd(.2, .5), gy + rnd(.1, .35), at.z + Math.cos(a) * R * rnd(.2, .5));
    return { s, v: new THREE.Vector3(Math.sin(a) * sp, (o.up ?? .5) * rnd(.4, 1), Math.cos(a) * sp), z: size * rnd(.7, 1.3), op: (o.op ?? .55) * X.dim * rnd(.7, 1) };
  }, life, (ps, e, q, dt) => {
    for (const p of ps) { p.v.multiplyScalar(1 - Math.min(.95, dt * 3)); p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.z * (.6 + easeOut(q) * 1.6)); p.s.material.opacity = p.op * Math.min(1, q * 8) * (1 - sm(q)); }
  }, o.keep);
}
// sparks: hot additive dots thrown out and falling (bronze struck on bronze)
export function sparks(X, at, o = {}) {
  const cols = o.colors || ['#ffffff', '#ffe0a0', '#ffb050'], life = (o.life ?? .5) * READ.life;
  return dots(X, o.n ?? 8, (i, k) => {
    const a = (o.a0 ?? 0) + (o.spread ?? TAU) * Math.random() - (o.spread ? o.spread / 2 : 0), sp = (o.speed ?? 5) * rnd(.4, 1), s = softSprite(cols[i % cols.length], 1, true);
    s.renderOrder = 22; s.position.set(at.x, at.y, at.z);
    return { s, v: new THREE.Vector3(Math.sin(a) * sp, (o.up ?? 3) * rnd(.3, 1.2), Math.cos(a) * sp), z: (o.size ?? .16) * READ.dot * rnd(.6, 1.2) };
  }, life, (ps, e, q, dt) => {
    for (const p of ps) { p.v.y -= (o.gravity ?? 12) * dt; p.v.multiplyScalar(1 - Math.min(.9, dt * 1.5)); p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.z * (1 - q * .6)); p.s.material.opacity = X.dim * (1 - q * q); }
  }, o.keep);
}
// motes rising round a point (embers, blessings, the dead of Marathon)
export function motes(X, getAt, o = {}) {
  const cols = o.colors || ['#ffe08a', '#ffffff'], life = o.life ?? 1.2, R = o.r ?? 1;
  return dots(X, o.n ?? 10, (i) => {
    const s = softSprite(cols[i % cols.length], 0, o.add !== false); s.renderOrder = 21;
    return { s, a: Math.random() * TAU, r: R * Math.sqrt(Math.random()), ph: Math.random(), z: (o.size ?? .16) * rnd(.7, 1.3) };
  }, life, (ps, e, q) => {
    const P = getAt(); if (!P) return false;
    for (const p of ps) { const u = (p.ph + e.t * (o.rate ?? .8)) % 1; p.s.position.set(P.x + Math.sin(p.a + e.t * (o.swirl ?? .6)) * p.r, P.y + (o.y0 ?? .1) + u * (o.h ?? 1.8), P.z + Math.cos(p.a + e.t * (o.swirl ?? .6)) * p.r); p.s.scale.setScalar(p.z * (1 - u * .4)); p.s.material.opacity = (o.op ?? .85) * X.dim * Math.sin(u * Math.PI) * (q > .8 ? (1 - q) / .2 : 1) * Math.min(1, e.t * 4); }
  }, o.keep);
}
// stone shards: irregular shaded stones thrown up, falling, bouncing once (billboards; never a cube)
export function rocks(X, at, o = {}) {
  const cols = o.colors || STONE, life = o.life ?? .9, gy0 = groundY(X, at.x, at.z, at.y);
  return dots(X, o.n ?? 6, (i, k) => {
    const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: rockTex(i % 4), color: cols[i % cols.length], transparent: true, depthWrite: false, fog: false })));
    s.renderOrder = 4; const a = (o.a0 ?? 0) + (o.spread ?? TAU) * (i + Math.random() * .7) / k - (o.spread ? o.spread / 2 : 0), sp = (o.speed ?? 3.5) * rnd(.5, 1.1);
    const r0 = o.r0 ?? .2; s.position.set(at.x + Math.sin(a) * r0, gy0 + (o.y0 ?? .2), at.z + Math.cos(a) * r0); s.material.rotation = Math.random() * TAU;
    return { s, v: new THREE.Vector3(Math.sin(a) * sp, (o.up ?? 5) * rnd(.6, 1.2), Math.cos(a) * sp), z: (o.size ?? .26) * rnd(.6, 1.3), w: rnd(-8, 8), b: 0 };
  }, life, (ps, e, q, dt) => {
    for (const p of ps) {
      if (p.b < 2) { p.v.y -= (o.gravity ?? 16) * dt; p.s.position.addScaledVector(p.v, dt); p.s.material.rotation += p.w * dt; }
      const gy = groundY(X, p.s.position.x, p.s.position.z, gy0);
      if (p.s.position.y < gy + p.z * .35) { p.s.position.y = gy + p.z * .35; if (!p.b) { p.b = 1; p.v.set(p.v.x * .35, Math.abs(p.v.y) * .28, p.v.z * .35); p.w *= .4; } else p.b = 2; }
      p.s.scale.setScalar(p.z); p.s.material.opacity = X.dim * Math.min(1, q * 10) * (1 - sm((q - .6) / .4));
    }
  }, o.keep);
}
// a trail of soft dots behind a moving point (the kit's, counted against the budget: ~10 live at once)
export function trail(X, getPos, o = {}) { if (take(X.B, 10) < 10) return null; const e = X.c.kit.trail(getPos, o); noteLive(X.B, e, 10); notePiece(X.B, 'trail'); return e; }
// a soft bloom: one big additive dot that swells and fades (the heart of an impact)
export function bloom(X, at, o = {}) {
  if (!take(X.B, 1)) return null;
  const s = softSprite(o.color || '#ffe0a0', 0, true); s.renderOrder = 23; s.position.set(at.x, at.y, at.z);
  const r = (o.r ?? 1.2) * READ.bloom, life = (o.life ?? .25) * READ.life * 1.3;
  const ent = addTo(X, s, life, (e, k) => { s.scale.setScalar(r * (.5 + easeOut(k) * .8)); s.material.opacity = (o.op ?? .9) * X.dim * (k < .15 ? k / .15 : 1 - sm((k - .15) / .85)); if (o.follow) { const P = o.follow(); if (P) s.position.set(P.x, P.y, P.z); } }, o.keep);
  noteLive(X.B, ent, 1); return ent;
}
// a glint (a four-pointed star): a parry spark, a stun star
export function glint(X, at, o = {}) {
  if (!take(X.B, 1)) return null;
  const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: starTex(), color: o.color || '#ffffff', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })));
  s.renderOrder = 24; s.position.set(at.x, at.y, at.z); const r = o.r ?? .8, life = o.life ?? .25;
  const ent = addTo(X, s, life, (e, k) => { s.scale.setScalar(r * (k < .2 ? k / .2 : 1 - (k - .2) * .6)); s.material.rotation = (o.spin ?? 2) * e.t; s.material.opacity = X.dim * (1 - sm((k - .3) / .7)); if (o.follow) { const P = o.follow(e, k); if (P) s.position.set(P.x, P.y, P.z); else return false; } }, o.keep);
  noteLive(X.B, ent, 1); return ent;
}

// ------------------------------------------------------------------------------------------------ decals and glyphs
// kind: 'crack' (seam = a hot colour or null) | 'crater' | 'scorch' | a glyph name (drawn in `color`)
export function decal(X, at, o = {}) {
  const kind = o.kind || 'crack', glyph = !['crack', 'crater', 'scorch'].includes(kind);
  const map = kind === 'crack' ? crackTex(o.seed ?? (Math.random() * 4 | 0), o.seam || null) : kind === 'crater' ? craterTex() : kind === 'scorch' ? scorchTex() : glyphTex(kind);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), own(new THREE.MeshBasicMaterial({ map, color: glyph ? o.color || '#ffd870' : '#ffffff', transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, blending: glyph && o.add !== false ? THREE.AdditiveBlending : THREE.NormalBlending })));
  m.geometry.userData.own = true; m.rotation.x = -Math.PI / 2; m.rotation.z = o.rot ?? Math.random() * TAU; m.renderOrder = o.order ?? 2;
  m.position.set(at.x, groundY(X, at.x, at.z, at.y) + (o.lift ?? .04), at.z);
  const r = o.r ?? 2, life = o.life ?? 2.4, grow = o.grow ?? .08, fade = o.fade ?? .35, op = (o.op ?? (kind === 'crack' ? .85 : 1)) * X.dim;
  notePiece(X.B, 'decal');
  return addTo(X, m, life, (e, k) => {
    const g0 = easeOut(k / grow), s = r * 2 * (o.from ?? .55) + r * 2 * (1 - (o.from ?? .55)) * g0; m.scale.set(s, s, 1);
    m.material.opacity = op * Math.min(1, k / Math.max(.01, grow * .5)) * (k > 1 - fade ? (1 - k) / fade : 1) * (o.pulse ? .7 + .3 * Math.sin(e.t * o.pulse) : 1);
    if (o.spin) m.rotation.z += o.spin * .016;
    o.upd?.(e, k, m);
  }, o.keep);
}
// a glyph billboard over a point (follow: a moving point, null ends it)
export function glyph(X, kind, at, o = {}) {
  const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glyphTex(kind), color: o.color || '#ffd870', transparent: true, depthWrite: false, depthTest: o.depthTest ?? false, fog: false, blending: o.add === false ? THREE.NormalBlending : THREE.AdditiveBlending })));
  s.renderOrder = 25; s.position.set(at.x, at.y, at.z); const r = o.r ?? .6, life = o.life ?? .8;
  notePiece(X.B, 'glyph');
  return addTo(X, s, life, (e, k) => {
    if (o.follow) { const P = o.follow(e, k); if (!P) return false; s.position.set(P.x, P.y, P.z); }
    const pop = k < .12 ? easeOut(k / .12) * 1.15 : 1 + (1 - Math.min(1, (k - .12) / .1)) * .15;
    s.scale.setScalar(r * pop * (o.grow ? 1 + k * o.grow : 1)); s.material.opacity = (o.op ?? 1) * X.dim * (k > .75 ? (1 - k) / .25 : 1) * (o.flicker ? .8 + .2 * Math.sin(e.t * 30) : 1);
    o.upd?.(e, k, s);
  }, o.keep);
}

// ------------------------------------------------------------------------------------------------ ghosts (her body, baked)
// one bake of her posed rig per cast (skillFx.bakeLocal: her meshes in one geometry), shared by every copy
export function ghostGeo(X) {
  const p = X.c.p, fx = X.g.skillFx;
  if (X._ghost !== undefined) return X._ghost;
  try { X._ghost = p?.rig?.root && fx?.bakeLocal ? fx.bakeLocal(p.rig) : null; } catch { X._ghost = null; }
  if (X._ghost) X._ghost.userData.own = true;
  return X._ghost;
}
// a translucent copy at a place: o { pos, f (facing), scale, color, op, life, add, upd(e, k, mesh) }
export function ghost(X, o = {}) {
  const geo = ghostGeo(X); if (!geo) return null;
  const m = new THREE.Mesh(geo, own(new THREE.MeshBasicMaterial({ color: o.color || '#d8a860', transparent: true, opacity: 0, depthWrite: false, fog: false, blending: o.add === false ? THREE.NormalBlending : THREE.AdditiveBlending })));
  m.frustumCulled = false; m.renderOrder = o.order ?? 9;
  const p = X.c.p, P = o.pos || p.pos; m.position.set(P.x, P.y + (o.y || 0), P.z); m.rotation.y = o.f ?? p.facing ?? 0; m.scale.setScalar(o.scale ?? 1);
  const life = o.life ?? .6, op = (o.op ?? .5) * X.dim;
  notePiece(X.B, 'ghost');
  const ent = addTo(X, m, life, (e, k) => { m.material.opacity = op * (o.inK ? Math.min(1, k / o.inK) : 1) * (1 - sm((k - (o.fadeAt ?? .5)) / (1 - (o.fadeAt ?? .5)))); o.upd?.(e, k, m); }, o.keep);
  // (the shared geometry is freed by the cast's last ghost: kit.drop frees an own geometry; the next ghost re-uploads it)
  return ent;
}

// ------------------------------------------------------------------------------------------------ meshes
const basic = (color, op = 1, add = false) => own(new THREE.MeshBasicMaterial({ color, transparent: op < 1 || add, opacity: op, depthWrite: !add && op >= 1, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
const geoOwn = (g) => { g.userData.own = true; return g; };
// a bronze spear along +z (its tip at z = len / 2)
export function spearMesh(o = {}) {
  const len = o.len ?? 2.4, grp = new THREE.Group();
  const shaft = new THREE.Mesh(geoOwn(new THREE.CylinderGeometry(.035, .04, len, 6)), basic(o.shaft || '#6a4628', o.op ?? 1, o.add)); shaft.rotation.x = Math.PI / 2;
  const tip = new THREE.Mesh(geoOwn(new THREE.ConeGeometry(.085, .42, 6)), basic(o.tip || '#ffd890', o.op ?? 1, o.add)); tip.rotation.x = Math.PI / 2; tip.position.z = len / 2 + .18;
  const butt = new THREE.Mesh(geoOwn(new THREE.ConeGeometry(.05, .2, 6)), basic(o.tip || '#d8a050', o.op ?? 1, o.add)); butt.rotation.x = -Math.PI / 2; butt.position.z = -len / 2 - .08;
  grp.add(shaft, tip, butt);
  if (o.glow !== false) { const g = softSprite(o.glow || '#ffd890', .8, true); g.scale.setScalar(.7); g.position.z = len / 2 + .2; grp.add(g); grp.userData.glow = g; }
  return grp;
}
// an aspis (a round shield) facing +z, radius r: concentric bands and a rim, translucent bronze light
function aspisTex() {
  return canvasTex('waspis', 128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,240,200,.95)'); g.addColorStop(.25, 'rgba(255,220,150,.55)'); g.addColorStop(.8, 'rgba(255,200,120,.35)'); g.addColorStop(.92, 'rgba(255,240,200,1)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 63, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.7)'; circ(x, 64, 64, 40, 2); circ(x, 64, 64, 24, 2);
    x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; x.moveTo(64 + Math.cos(a) * 26, 64 + Math.sin(a) * 26); x.lineTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38); } x.stroke();
  });
}
export function aspis(o = {}) {
  const m = new THREE.Mesh(geoOwn(new THREE.CircleGeometry(o.r ?? .6, 32)), own(new THREE.MeshBasicMaterial({ map: aspisTex(), color: o.color || '#e8b060', transparent: true, opacity: o.op ?? .8, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
  m.renderOrder = 9; return m;
}
// a tower shield (Ajax's): a tall rounded slab of light, ribs and a rim
function towerTex() {
  return canvasTex('wtower', 64, 128, (x) => {
    const rr = (X, Y, W, H, R) => { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); };
    const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,220,150,.75)'); g.addColorStop(.5, 'rgba(255,200,120,.35)'); g.addColorStop(1, 'rgba(255,220,150,.75)');
    rr(4, 4, 56, 120, 14); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(255,250,230,1)'; x.lineWidth = 4; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 2; for (const y of [34, 64, 94]) { x.beginPath(); x.moveTo(12, y); x.lineTo(52, y); x.stroke(); } x.beginPath(); x.moveTo(32, 10); x.lineTo(32, 118); x.stroke();
  });
}
export function towerShield(o = {}) {
  const m = new THREE.Mesh(geoOwn(new THREE.PlaneGeometry(o.w ?? 1.2, o.h ?? 2)), own(new THREE.MeshBasicMaterial({ map: towerTex(), color: o.color || '#e8b060', transparent: true, opacity: o.op ?? .85, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
  m.renderOrder = 9; return m;
}
// the engraved band (a frieze of hoplites) that turns round a dome or a banner ring
function friezeTex() {
  return canvasTex('wfrieze', 256, 32, (x) => {
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(0, 0, 256, 32); x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(0, 0, 256, 3); x.fillRect(0, 29, 256, 3);
    for (let i = 0; i < 8; i++) { const X = 16 + i * 32; x.beginPath(); x.arc(X, 10, 3.5, 0, TAU); x.fill(); x.fillRect(X - 2, 13, 4, 9); x.fillRect(X - 6, 14, 3, 7); x.beginPath(); x.arc(X - 7, 17, 5, 0, TAU); x.globalAlpha = .55; x.fill(); x.globalAlpha = 1; x.fillRect(X - 3, 22, 2, 6); x.fillRect(X + 1, 22, 2, 6); x.fillRect(X + 3, 8, 1.5, 18); }
  }, { repeat: 4 });
}
function domeTex() {
  return canvasTex('wdome', 128, 64, (x) => {
    const g = x.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(.6, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,.4)'); x.fillStyle = g; x.fillRect(0, 0, 128, 64);
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.5; for (const y of [10, 26, 42]) { x.beginPath(); x.moveTo(0, y); x.lineTo(128, y); x.stroke(); }
    x.lineWidth = 1; for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * 8, 0); x.lineTo(i * 8, 64); x.stroke(); }
  }, { repeat: true });
}
export function dome(o = {}) {
  const grp = new THREE.Group(), r = o.r ?? 3;
  const shell = new THREE.Mesh(geoOwn(new THREE.SphereGeometry(1, 36, 14, 0, TAU, 0, Math.PI / 2)), own(new THREE.MeshBasicMaterial({ map: domeTex(), color: o.color || '#e8a850', transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
  shell.scale.setScalar(r); shell.renderOrder = 8; grp.add(shell);
  const bands = [];
  for (const [h, rr, sp] of [[.18, .99, .25], [.5, .87, -.35]]) {
    const b = new THREE.Mesh(geoOwn(new THREE.CylinderGeometry(rr * r, rr * r, r * .16, 48, 1, true)), own(new THREE.MeshBasicMaterial({ map: friezeTex(), color: o.band || '#ffd890', transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
    b.position.y = h * r; b.renderOrder = 8; grp.add(b); bands.push({ b, sp });
  }
  grp.userData.shell = shell; grp.userData.bands = bands; return grp;
}
// a war banner: a pole and a waving cloth (bronze border, a spear and helmet sign)
function bannerTex(cloth) {
  return canvasTex('wbanner' + cloth, 64, 96, (x) => {
    x.fillStyle = cloth; x.beginPath(); x.moveTo(0, 0); x.lineTo(64, 0); x.lineTo(64, 80); x.lineTo(32, 96); x.lineTo(0, 80); x.closePath(); x.fill();
    x.strokeStyle = '#e8b860'; x.lineWidth = 4; x.stroke(); x.lineWidth = 2; x.strokeStyle = 'rgba(255,220,150,.9)';
    x.beginPath(); x.arc(32, 36, 14, Math.PI, TAU); x.lineTo(46, 52); x.lineTo(18, 52); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(32, 22); x.lineTo(32, 10); x.stroke();
    for (let i = 0; i < 6; i++) { x.fillStyle = '#e8b860'; x.fillRect(4 + i * 10, 64, 6, 3); }
  });
}
export function banner(o = {}) {
  const grp = new THREE.Group(), h = o.h ?? 3.4;
  const pole = new THREE.Mesh(geoOwn(new THREE.CylinderGeometry(.04, .05, h, 6)), basic('#5a3a22')); pole.position.y = h / 2;
  const cap = new THREE.Mesh(geoOwn(new THREE.ConeGeometry(.08, .34, 6)), basic('#ffd890')); cap.position.y = h + .15;
  const geo = geoOwn(new THREE.PlaneGeometry(1, 1.5, 6, 4)), cloth = new THREE.Mesh(geo, own(new THREE.MeshBasicMaterial({ map: bannerTex(o.cloth || '#9a1c22'), transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: true, alphaTest: .4 })));
  cloth.position.set(.52, h - .85, 0); grp.add(pole, cap, cloth);
  const base = Float32Array.from(geo.attributes.position.array);
  grp.userData.wave = (t, amp = 1) => { const P = geo.attributes.position.array; for (let i = 0; i < P.length; i += 3) { const u = (base[i] + .5); P[i + 2] = Math.sin(t * 5 + u * 4 + base[i + 1] * 1.5) * .12 * u * amp; } geo.attributes.position.needsUpdate = true; };
  return grp;
}
// a fluted marble column (Pillar Toss), its base at y 0
function fluteTex() {
  return canvasTex('wflute', 64, 16, (x) => { for (let i = 0; i < 8; i++) { const g = x.createLinearGradient(i * 8, 0, i * 8 + 8, 0); g.addColorStop(0, '#d8d2c4'); g.addColorStop(.45, '#fbf6ea'); g.addColorStop(.8, '#b0a898'); g.addColorStop(1, '#9a9282'); x.fillStyle = g; x.fillRect(i * 8, 0, 8, 16); } });
}
export function column(o = {}) {
  const grp = new THREE.Group(), h = o.h ?? 3, r = o.r ?? .34;
  const shaft = new THREE.Mesh(geoOwn(new THREE.CylinderGeometry(r * .9, r, h, 16, 1, true)), own(new THREE.MeshBasicMaterial({ map: fluteTex(), fog: false }))); shaft.position.y = h / 2;
  const cap = new THREE.Mesh(geoOwn(new THREE.CylinderGeometry(r * 1.35, r * .95, .26, 16)), basic('#ece4d4')); cap.position.y = h + .1;
  const base = new THREE.Mesh(geoOwn(new THREE.CylinderGeometry(r * 1.3, r * 1.4, .22, 16)), basic('#c8c0b0')); base.position.y = .1;
  grp.add(shaft, cap, base); return grp;
}
// a club of light (Heracles' olive wood): thick head, thin grip, along +y from the hand
export function clubMesh(o = {}) {
  const grp = new THREE.Group(), L = o.len ?? 2;
  const body = new THREE.Mesh(geoOwn(new THREE.CylinderGeometry(.24, .07, L, 10)), basic(o.color || '#ffcc60', o.op ?? .55, true)); body.position.y = L / 2;
  const core = new THREE.Mesh(geoOwn(new THREE.CylinderGeometry(.13, .04, L * .96, 8)), basic('#fff4d0', .7, true)); core.position.y = L / 2;
  for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(geoOwn(new THREE.SphereGeometry(.07, 6, 4)), basic('#fff0c0', .7, true)); const a = i * 1.9; k.position.set(Math.sin(a) * .18, L * (.45 + i * .13), Math.cos(a) * .18); grp.add(k); }
  grp.add(body, core); return grp;
}
// a chain: n bronze links along a curve, one instanced draw (pts(u) -> point; links alternate their turn)
export function chain(X, n, pts, o = {}) {
  const geo = geoOwn(new THREE.TorusGeometry(o.link ?? .1, o.thick ?? .028, 5, 10)), mat = basic(o.color || '#d8a860', o.op ?? 1, !!o.add);
  const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.renderOrder = 10;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), A = new THREE.Vector3(), B = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), E = new THREE.Quaternion(), D = new THREE.Vector3();
  const place = (k) => {
    for (let i = 0; i < n; i++) {
      pts(i / Math.max(1, n - 1), A, k); pts(Math.min(1, (i + 1) / Math.max(1, n - 1)), B, k); D.subVectors(B, A); if (D.lengthSq() < 1e-6) D.set(0, 0, 1);
      Q.setFromUnitVectors(Z, D.normalize()); if (i % 2) Q.multiply(E.setFromAxisAngle(Z, Math.PI / 2));
      M.compose(A, Q, S); im.setMatrixAt(i, M);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  place(0); notePiece(X.B, 'chain');
  const ent = addTo(X, im, o.life ?? 1, (e, k) => { place(k); mat.opacity = (o.op ?? 1) * X.dim * (k > .85 ? (1 - k) / .15 : 1); mat.transparent = true; o.upd?.(e, k); }, o.keep);
  return ent;
}

// ------------------------------------------------------------------------------------------------ helpers the looks share
// (her right, facing f: (-cos f, sin f); side 1 = her right hand, -1 = her left, the shield's)
export const handOf = (p, side = 1, h = 1.15, fwd = .55) => ({ x: p.pos.x + Math.sin(p.facing) * fwd - Math.cos(p.facing) * .25 * side, y: p.pos.y + (p.lift || 0) + h, z: p.pos.z + Math.cos(p.facing) * fwd + Math.sin(p.facing) * .25 * side });
export const put = (X, obj, life, upd, keep) => { notePiece(X.B, 'mesh'); return addTo(X, obj, life, upd, keep); };
export const ahead = (p, d, h = 0, f = p.facing) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + h, z: p.pos.z + Math.cos(f) * d });
export const foeTop = (f, k = 1.15) => ({ x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * k, z: f.pos.z });
export const foeMid = (f) => ({ x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * .55, z: f.pos.z });
export { sm, easeOut, clamp, rnd, TAU };
// impact feel (her own casts only): hit-stop 60-90 ms and a shake sized to the blow (CLASS_LOOK.warrior.impact)
export function weight(X, foes, o = {}) {
  const g = X.g; if (X.c.remote || X.c.p !== g.player) return; // (her own casts only: a remote replay never stops her world)
  if (foes?.length && o.stop !== 0) g.hitstop?.(o.stop ?? .07);
  if (o.shake) g.shake?.(o.shake * (foes?.length || o.always ? 1 : .6));
}
