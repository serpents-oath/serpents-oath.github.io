// SKILLS V2, package G (the rogue): the rogue's own VFX language (Documentation/skills-v2/IDENTITY.md "Rogue": violet-black
// smoke, venom drops, silver glints; quick, snapping, afterimages, odd angles). Every piece is soft (Roy 05.11: no cubes, no
// square particles): smooth canvas gradients on sprites, ribbons and thin meshes, tinted by the skill's palette.
//   arc       the signature: a clean blade arc (a ring-sector ribbon whose bright head sweeps along it, its tail fading), any
//             tilt, so a slash reads as a crescent of light that is drawn and gone in a breath
//   glint     a four-point star glint (silver on a cut, gold on a theft), puff (violet-black smoke), drops (venom with weight),
//             sparks (soft additive dots), ring / disc (smooth ground decals), glyph (painted marks over a foe: fangs, Expose,
//             the serpent brand's coils, Nyx's seal, an hourglass ...), ribbon (a camera-facing line: a stab, a beam, silk),
//             ghost (a baked afterimage of a rig), motes, orbit (things circling a point), dome (a soft hemisphere), blade (a
//             small flat dagger, thrown or orbiting)
// Ownership: c.kit.* pieces belong to the cast (gone when it ends or is cut); the same calls with o.linger go to the kit
// unowned (statuses, zones and traps that outlive the cast), still capped by the kit's MAX_LIVE and cleared on a realm change.
// Budget: each cast draws at most its vfx_spec.particles (reduced on a low graphics tier): budget(c).take(n). No lights.
import * as THREE from '../../../three.module.min.js';
import { softTexture } from '../../../softfx.js';
import { fxCount, fxLow } from '../../../pxfx.js';

export const COL = {
  violet: '#7a4ab0', night: '#2a1838', venom: '#7fe08a', silver: '#d8d8f0', white: '#ffffff', ichor: '#1f3a24', ichorHi: '#5ad070',
  star: '#c8d4ff', moon: '#eef0ff', erebus: '#8a9ab8', erebusDk: '#3a4458', gold: '#ffd870', goldHi: '#fff2c0', blood: '#c8303a', ash: '#4a4258',
};
const TAU = Math.PI * 2;
// read at the game's own camera (about 9 m off, bright sand): every small piece drawn bigger, bolder and a little longer than
// its numbers say (size, width, life), so a cut, a glint or a mark is a shape at a glance, not a speck (still within the budget)
export const BOLD = { size: 1.7, w: 1.7, life: 1.35, r: 1.2 };
let CAM = null; // the last camera the kit handed an update (ribbons face it)
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();
const col = (h) => new THREE.Color(h);

// ------------------------------------------------------------------------------------------------ textures (painted once)
const TEX = new Map();
function canvasTex(key, w, h, draw, nearest = false) {
  if (TEX.has(key)) return TEX.get(key);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  draw(x, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false;
  t.minFilter = t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter; t.userData.shared = true;
  TEX.set(key, t); return t;
}
// across a blade arc (v 0 inner .. 1 outer): a soft body that sharpens to a thin bright edge
const arcProfile = () => canvasTex('rog.arc', 4, 64, (x, w, h) => {
  for (let i = 0; i < h; i++) {
    const v = i / (h - 1), body = Math.pow(v, 1.8) * .55, rim = Math.exp(-Math.pow((v - .84) * 9, 2)), out = v > .93 ? 1 - (v - .93) / .07 : 1;
    const a = Math.min(1, (body + rim) * out); x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; x.fillRect(0, h - 1 - i, w, 1);
  }
});
// across a ribbon (a line): bright core, soft sides
const lineProfile = () => canvasTex('rog.line', 4, 32, (x, w, h) => {
  for (let i = 0; i < h; i++) { const v = Math.abs(i / (h - 1) - .5) * 2, a = Math.exp(-v * v * 5.5) * .75 + Math.exp(-v * v * 60) * .5; x.fillStyle = `rgba(255,255,255,${Math.min(1, a).toFixed(3)})`; x.fillRect(0, i, w, 1); }
});
// a four-point star glint with a soft heart
const starTex = () => canvasTex('rog.star', 64, 64, (x, w) => {
  const c = w / 2, g = x.createRadialGradient(c, c, 0, c, c, c * .42); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
  for (const [dx, dy, L] of [[1, 0, 1], [0, 1, 1], [.7, .7, .45], [.7, -.7, .45]]) {
    const n = 40; for (let i = -n; i <= n; i++) { const u = i / n, a = Math.pow(1 - Math.abs(u), 2.4) * (L > .5 ? 1 : .6), r = (1 - Math.abs(u)) * 1.6 + .5; x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; x.beginPath(); x.arc(c + dx * u * c * L, c + dy * u * c * L, r, 0, TAU); x.fill(); }
  }
});
// a smooth ring (ground): a bright band with soft edges
const ringTex = () => canvasTex('rog.ring', 128, 128, (x, w) => {
  const c = w / 2, g = x.createRadialGradient(c, c, c * .55, c, c, c); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.62, 'rgba(255,255,255,.12)');
  g.addColorStop(.82, 'rgba(255,255,255,.9)'); g.addColorStop(.9, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w);
});
// a soft filled disc (a pool, a shade on the ground)
const discTex = () => canvasTex('rog.disc', 64, 64, (x, w) => {
  const c = w / 2, g = x.createRadialGradient(c, c, 0, c, c, c); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.55, 'rgba(255,255,255,.7)'); g.addColorStop(.85, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, w);
});
// a puff of smoke: a soft blob with a broken, cloudy edge (several offset gradients)
const smokeTex = () => canvasTex('rog.smoke', 64, 64, (x, w) => {
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, r = rnd() * 12, cx = 32 + Math.cos(a) * r, cy = 32 + Math.sin(a) * r, R = 12 + rnd() * 9;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(.6, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  }
});
// a hemisphere's skin: denser toward the ground rim, thin at the top
const domeTex = () => canvasTex('rog.dome', 4, 64, (x, w, h) => {
  for (let i = 0; i < h; i++) { const v = i / (h - 1), a = .1 + Math.pow(1 - v, 3) * .75; x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; x.fillRect(0, i, w, 1); }
});
// a small dagger seen flat (blade up the texture), silver blade, dark grip, a bright edge line
const daggerTex = (blade = '#e8eaf8', grip = '#2a1838', guard = '#9a7ac8') => canvasTex('rog.dagger' + blade + grip + guard, 16, 64, (x) => {
  x.fillStyle = grip; x.fillRect(6, 46, 4, 14); x.fillStyle = guard; x.fillRect(2, 43, 12, 3); x.beginPath(); x.arc(8, 61, 2.4, 0, TAU); x.fill();
  const g = x.createLinearGradient(0, 0, 16, 0); g.addColorStop(0, 'rgba(160,165,200,1)'); g.addColorStop(.5, blade); g.addColorStop(1, 'rgba(120,120,160,1)');
  x.fillStyle = g; x.beginPath(); x.moveTo(8, 1); x.lineTo(12, 14); x.lineTo(11, 43); x.lineTo(5, 43); x.lineTo(4, 14); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 1; x.beginPath(); x.moveTo(8, 2); x.lineTo(8, 42); x.stroke();
});

// the painted marks (64 px, smooth strokes; the game's low-res target lands them on its pixel grid)
const GLYPH = {
  fang(x) { x.lineCap = 'round'; for (const s of [-1, 1]) { x.strokeStyle = '#eef0ff'; x.lineWidth = 5; x.beginPath(); x.moveTo(32 + s * 13, 10); x.quadraticCurveTo(32 + s * 16, 34, 32 + s * 5, 50); x.stroke(); x.fillStyle = '#7fe08a'; x.beginPath(); x.arc(32 + s * 5, 55, 4, 0, TAU); x.fill(); } },
  expose(x, n = 3) { x.strokeStyle = '#ff5a8a'; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); x.moveTo(20, 8); x.lineTo(34, 24); x.lineTo(26, 32); x.lineTo(42, 50); x.stroke(); x.fillStyle = '#ffd0e0'; for (let i = 0; i < n; i++) { x.beginPath(); x.arc(18 + i * 14, 58, 3.4, 0, TAU); x.fill(); } },
  brand(x, n = 1) { // a serpent S, one coil drawn for each Venom stack
    x.lineCap = 'round'; x.strokeStyle = '#7fe08a'; x.lineWidth = 4.5; x.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40, yy = 8 + u * 46, xx = 32 + Math.sin(u * Math.PI * 2) * 13; if (!i) x.moveTo(xx, yy); else x.lineTo(xx, yy); } x.stroke();
    x.fillStyle = '#c8ffd0'; x.beginPath(); x.arc(32, 7, 4.5, 0, TAU); x.fill();
    x.strokeStyle = '#1f3a24'; x.lineWidth = 2; for (let i = 0; i < n; i++) { const yy = 16 + i * 8.5; x.beginPath(); x.ellipse(32, yy, 17, 3, 0, 0, TAU); x.stroke(); x.strokeStyle = '#5ad070'; }
  },
  seal(x, f = 0) { // a black crescent that fills with starlight
    x.fillStyle = 'rgba(14,10,24,.9)'; x.beginPath(); x.arc(32, 32, 24, 0, TAU); x.fill();
    x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(42, 26, 21, 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over';
    x.strokeStyle = '#c8d4ff'; x.lineWidth = 2.4; x.beginPath(); x.arc(32, 32, 24, .9, 4.6); x.stroke();
    const n = Math.round(f * 7); x.fillStyle = '#eef0ff'; for (let i = 0; i < n; i++) { const a = 1.2 + i * .45; x.beginPath(); x.arc(32 + Math.cos(a) * 16, 32 + Math.sin(a) * 16, 2.2, 0, TAU); x.fill(); }
  },
  mark(x) { x.strokeStyle = '#c8d4ff'; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 20, 0, TAU); x.stroke(); x.beginPath(); for (const [a, b, c2, d] of [[32, 6, 32, 20], [32, 44, 32, 58], [6, 32, 20, 32], [44, 32, 58, 32]]) { x.moveTo(a, b); x.lineTo(c2, d); } x.stroke(); },
  question(x) { x.fillStyle = '#c8b0ff'; x.font = 'bold 44px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 32, 34); },
  weak(x) { x.fillStyle = '#ff8a6a'; x.beginPath(); x.moveTo(32, 58); x.lineTo(14, 34); x.lineTo(26, 34); x.lineTo(26, 8); x.lineTo(38, 8); x.lineTo(38, 34); x.lineTo(50, 34); x.closePath(); x.fill(); },
  coin(x) { const g = x.createRadialGradient(28, 26, 2, 32, 32, 22); g.addColorStop(0, '#fff6d0'); g.addColorStop(.6, '#ffd870'); g.addColorStop(1, '#a87a20'); x.fillStyle = g; x.beginPath(); x.arc(32, 32, 20, 0, TAU); x.fill(); x.strokeStyle = '#7a5410'; x.lineWidth = 2; x.beginPath(); x.arc(32, 32, 13, 0, TAU); x.stroke(); },
  hourglass(x) { x.strokeStyle = '#ffd870'; x.lineWidth = 3.5; x.lineJoin = 'round'; x.beginPath(); x.moveTo(16, 8); x.lineTo(48, 8); x.lineTo(34, 32); x.lineTo(48, 56); x.lineTo(16, 56); x.lineTo(30, 32); x.closePath(); x.stroke(); x.fillStyle = '#fff2c0'; x.beginPath(); x.moveTo(22, 52); x.lineTo(42, 52); x.lineTo(32, 40); x.fill(); x.beginPath(); x.moveTo(24, 14); x.lineTo(40, 14); x.lineTo(32, 24); x.fill(); },
  caduceus(x) { x.strokeStyle = '#ffd870'; x.lineWidth = 3; x.beginPath(); x.moveTo(32, 6); x.lineTo(32, 58); x.stroke(); x.lineWidth = 3; for (const s of [-1, 1]) { x.strokeStyle = s < 0 ? '#fff2c0' : '#ffd870'; x.beginPath(); for (let i = 0; i <= 30; i++) { const u = i / 30, yy = 16 + u * 38, xx = 32 + Math.sin(u * Math.PI * 3) * 10 * s; if (!i) x.moveTo(xx, yy); else x.lineTo(xx, yy); } x.stroke(); } x.fillStyle = '#fff2c0'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(32 + s * 11, 12, 10, 4, s * .4, 0, TAU); x.fill(); } },
  feather(x) { x.strokeStyle = '#1a1028'; x.lineWidth = 2; x.beginPath(); x.moveTo(32, 6); x.lineTo(32, 58); x.stroke(); x.fillStyle = 'rgba(30,20,48,.95)'; x.beginPath(); x.moveTo(32, 6); x.quadraticCurveTo(50, 26, 33, 54); x.quadraticCurveTo(14, 26, 32, 6); x.fill(); x.strokeStyle = '#7a4ab0'; x.lineWidth = 1; x.stroke(); },
  flower(x) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; x.fillStyle = i % 2 ? '#3a1e58' : '#52307a'; x.beginPath(); x.ellipse(32 + Math.cos(a) * 12, 32 + Math.sin(a) * 12, 12, 7, a, 0, TAU); x.fill(); } x.fillStyle = '#7fe08a'; x.beginPath(); x.arc(32, 32, 6, 0, TAU); x.fill(); x.fillStyle = '#d8ffd8'; x.beginPath(); x.arc(30, 30, 2, 0, TAU); x.fill(); },
  lion(x) { x.fillStyle = '#ff8a3a'; x.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 2 ? 22 : 28; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill(); x.fillStyle = '#ffd870'; x.beginPath(); x.arc(32, 33, 13, 0, TAU); x.fill(); x.fillStyle = '#5a2a10'; x.fillRect(25, 29, 4, 3); x.fillRect(35, 29, 4, 3); },
  goat(x) { x.strokeStyle = '#d8d0c0'; x.lineWidth = 5; x.lineCap = 'round'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(32 + s * 6, 24); x.quadraticCurveTo(32 + s * 26, 4, 32 + s * 18, 28); x.stroke(); } x.fillStyle = '#e8e2d4'; x.beginPath(); x.ellipse(32, 38, 11, 15, 0, 0, TAU); x.fill(); x.fillStyle = '#3a3040'; x.fillRect(26, 33, 4, 3); x.fillRect(34, 33, 4, 3); },
  serpent(x) { x.fillStyle = '#5ad070'; x.beginPath(); x.ellipse(32, 30, 15, 19, 0, 0, TAU); x.fill(); x.fillStyle = '#c8ffd0'; x.beginPath(); x.moveTo(26, 48); x.lineTo(32, 60); x.lineTo(38, 48); x.fill(); x.fillStyle = '#1f3a24'; x.fillRect(24, 24, 5, 4); x.fillRect(35, 24, 5, 4); },
  web(x) { x.strokeStyle = 'rgba(232,236,255,.9)'; x.lineWidth = 1.4; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(a) * 28, 32 + Math.sin(a) * 28); x.stroke(); } for (const r of [8, 15, 22]) { x.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * TAU; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.stroke(); } },
  stone(x) { x.fillStyle = '#9a9aa4'; x.beginPath(); x.arc(32, 32, 22, 0, TAU); x.fill(); x.strokeStyle = '#5a5a66'; x.lineWidth = 2; x.beginPath(); x.moveTo(18, 22); x.lineTo(30, 32); x.lineTo(24, 46); x.moveTo(30, 32); x.lineTo(46, 30); x.stroke(); },
  wing(x) { x.fillStyle = '#fff2c0'; for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(24 + i * 6, 34 - i * 5, 16 - i * 2.4, 4.5, -.6, 0, TAU); x.fill(); x.fillStyle = i % 2 ? '#fff2c0' : '#ffd870'; } },
  face(x) { x.fillStyle = 'rgba(200,210,235,.85)'; x.beginPath(); x.ellipse(32, 32, 15, 20, 0, 0, TAU); x.fill(); x.fillStyle = '#1a1830'; x.beginPath(); x.ellipse(26, 28, 3.5, 5, 0, 0, TAU); x.ellipse(38, 28, 3.5, 5, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(32, 42, 4, 6, 0, 0, TAU); x.fill(); },
  vial(x) { x.fillStyle = 'rgba(127,224,138,.85)'; x.beginPath(); x.ellipse(32, 40, 13, 15, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(200,240,210,.9)'; x.fillRect(28, 12, 8, 16); x.fillStyle = '#6a4a2a'; x.fillRect(27, 8, 10, 6); x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.ellipse(27, 36, 3, 6, .3, 0, TAU); x.fill(); },
  shuttle(x) { const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, '#9aa0c8'); g.addColorStop(.5, '#ffffff'); g.addColorStop(1, '#9aa0c8'); x.fillStyle = g; x.beginPath(); x.ellipse(32, 32, 26, 7, 0, 0, TAU); x.fill(); x.fillStyle = '#2a1838'; x.fillRect(26, 29, 12, 6); },
  pellet(x) { const g = x.createRadialGradient(28, 28, 1, 32, 32, 14); g.addColorStop(0, '#8a7aa8'); g.addColorStop(1, '#140c20'); x.fillStyle = g; x.beginPath(); x.arc(32, 32, 13, 0, TAU); x.fill(); },
  slit(x) { x.fillStyle = '#05030a'; x.beginPath(); x.ellipse(32, 32, 5, 28, 0, 0, TAU); x.fill(); x.strokeStyle = '#c8d4ff'; x.lineWidth = 1.5; x.stroke(); },
};
export function glyphTex(kind, arg = 0) {
  return canvasTex(`rog.g.${kind}.${arg}`, 64, 64, (x) => { x.clearRect(0, 0, 64, 64); (GLYPH[kind] || GLYPH.mark)(x, arg); });
}
export const GLYPHS = Object.keys(GLYPH);

// ------------------------------------------------------------------------------------------------ the budget
// a cast's particle allowance (vfx_spec.particles; reduced on a low tier); every dot a piece makes is taken from it
export function budget(c) {
  if (c._rogB) return c._rogB;
  const P = c.rec?.vfx_spec?.particles || {}, max = fxLow() ? P.reduced || 10 : fxCount(P.max || 24);
  const B = c._rogB = { max, used: 0, take(n) { const k = Math.max(0, Math.min(n | 0, max - B.used)); B.used += k; return k; } };
  return B;
}
export const camOf = () => CAM;
const kitOf = (c, o) => (o?.linger ? c.kit.raw : c.kit);
// ground height under a point
const gy = (c, x, z, y0) => c.kit.raw.ground(x, z, y0);
// the materials of a piece
const spriteMat = (map, color, op = 1, add = true) => { const m = new THREE.SpriteMaterial({ map, color, transparent: true, opacity: op, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }); m.userData.own = true; return m; };
const meshMat = (map, color, op = 1, add = true, o = {}) => { const m = new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: op, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, ...o }); m.userData.own = true; return m; };
const PLANE = new THREE.PlaneGeometry(1, 1); PLANE.userData.cached = true;
const at = (p, y = 0) => ({ x: p.x, y: (p.y ?? 0) + y, z: p.z });
const posOf = (q) => (typeof q === 'function' ? q() : q);

// ------------------------------------------------------------------------------------------------ the blade arc
// o: { at: {x,y,z} | fn, yaw (her facing), a0, a1 (the arc's ends, radians about her, 0 = straight ahead, + to her right),
//      r (outer radius), w (width), tilt (roll about the forward axis: 0 a flat sweep, ±1.2 a diagonal cut, PI/2 vertical),
//      pitch, col, hot (the head's colour), life, sweep (share of life the head takes to cross), len (the tail, share of arc),
//      op, y (lift), linger }
export function arc(c, o = {}) {
  const segs = 22, a0 = o.a0 ?? -1.1, a1 = o.a1 ?? 1.1, r1 = (o.r ?? 1.3) * BOLD.r, r0 = Math.max(.05, r1 - (o.w ?? .38) * BOLD.w);
  const g = new THREE.BufferGeometry(), pos = new Float32Array((segs + 1) * 2 * 3), uv = new Float32Array((segs + 1) * 2 * 2), cl = new Float32Array((segs + 1) * 2 * 4), idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, a = a0 + (a1 - a0) * u, wob = 1 + Math.sin(u * Math.PI) * .06;
    pos.set([Math.sin(a) * r0, 0, Math.cos(a) * r0, Math.sin(a) * r1 * wob, 0, Math.cos(a) * r1 * wob], i * 6);
    uv.set([u, 0, u, 1], i * 4);
    if (i < segs) { const q = i * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const ca = new THREE.BufferAttribute(cl, 4); ca.setUsage(THREE.DynamicDrawUsage); g.setAttribute('color', ca); g.setIndex(idx); g.userData.own = true;
  const m = meshMat(arcProfile(), '#ffffff', 1, true, { vertexColors: true }), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 12;
  const grp = new THREE.Group(); grp.add(mesh); grp.rotation.order = 'YXZ';
  // a soft dark backing under the light (the same strip, drawn normally): the crescent reads on a bright sunlit ground too
  if (o.under !== false) { const u = new THREE.Mesh(g, meshMat(arcProfile(), o.under || '#1a1028', .55, false, { vertexColors: true })); u.frustumCulled = false; u.renderOrder = 11; u.scale.setScalar(1.03); u.position.y = -.015; grp.add(u); }
  const C0 = col(o.col || COL.silver), C1 = col(o.hot || COL.white), tmp = new THREE.Color(), life = (o.life ?? .26) * BOLD.life, sweep = o.sweep ?? .55, len = o.len ?? .55, op = o.op ?? 1;
  const place = () => { const P = posOf(o.at); if (!P) return false; grp.position.set(P.x, P.y + (o.y ?? 1.05), P.z); grp.rotation.set(o.pitch ?? 0, o.yaw ?? 0, o.tilt ?? 0); return true; };
  place(); budget(c).take(4);
  return kitOf(c, o).add(grp, life, (e, k) => {
    if (o.follow && !place()) return false;
    const head = Math.min(1 + len, (k / sweep) * (1 + len * .2)), fade = k > sweep ? 1 - (k - sweep) / (1 - sweep) : 1;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, d = head - u, a = d < 0 ? 0 : Math.max(0, 1 - d / len) * fade * op, hot = d < 0 ? 0 : Math.max(0, 1 - d / (len * .35));
      tmp.copy(C0).lerp(C1, hot); cl.set([tmp.r, tmp.g, tmp.b, Math.min(1, a * .9), tmp.r, tmp.g, tmp.b, Math.min(1, a * 1.15)], i * 8);
    }
    ca.needsUpdate = true;
  });
}

// ------------------------------------------------------------------------------------------------ glints, sparks, smoke, drops
export function glint(c, p, o = {}) {
  const s = new THREE.Sprite(spriteMat(starTex(), o.col || COL.white, 1)); s.renderOrder = 14; const P = posOf(p); if (!P) { s.material.dispose(); return null; } s.position.set(P.x, P.y + (o.y ?? 0), P.z);
  const size = (o.size ?? .9) * BOLD.size, life = (o.life ?? .28) * BOLD.life, r0 = o.rot ?? Math.random() * .6; budget(c).take(1);
  return kitOf(c, o).add(s, life, (e, k) => { const q = k < .2 ? k / .2 : 1 - (k - .2) / .8; s.scale.setScalar(size * (.35 + .65 * Math.min(1, k * 5)) * (1 - k * .25)); s.material.opacity = Math.max(0, q); s.material.rotation = r0 + k * (o.spin ?? .5); if (o.follow) { const Q = posOf(p); if (Q) s.position.set(Q.x, Q.y + (o.y ?? 0), Q.z); } });
}
// soft dots thrown from a point (additive light: sparks, motes of a burst)
export function sparks(c, p, o = {}) {
  const P = posOf(p); if (!P) return null;
  const n = budget(c).take(o.n ?? 8); if (!n) return null;
  const grp = new THREE.Group(), parts = [], cols = [].concat(o.col || [COL.silver, COL.white]), mat = cols.map((h) => spriteMat(softTexture(), h, .95, o.add !== false));
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(mat[i % mat.length]); const a = (o.a0 ?? 0) + (o.spread ?? TAU) * (i + Math.random() * .8) / n - (o.spread != null ? o.spread / 2 : 0), up = (o.up ?? .5) * (.5 + Math.random()), sp = (o.speed ?? 3) * (.55 + Math.random() * .6);
    s.scale.setScalar((o.size ?? .16) * BOLD.size * (.7 + Math.random() * .6)); s.renderOrder = 13; grp.add(s);
    parts.push({ s, v: new THREE.Vector3(Math.sin(a) * sp, up * sp, Math.cos(a) * sp), z: s.scale.x });
  }
  grp.position.set(P.x, P.y + (o.y ?? 0), P.z);
  grp.userData.mats = mat; // (freed with it)
  const life = (o.life ?? .45) * BOLD.life;
  const ent = kitOf(c, o).add(grp, life, (e, k, dt) => {
    for (const q of parts) { q.v.y -= (o.gravity ?? 3) * dt; q.v.multiplyScalar(1 - Math.min(.9, dt * (o.drag ?? 2.4))); q.s.position.addScaledVector(q.v, dt); q.s.scale.setScalar(q.z * (1 - k * (o.shrink ?? .6))); }
    for (const m of mat) m.opacity = .95 * (1 - k) * Math.min(1, k * 12 + .3);
  });
  return ent;
}
// violet-black smoke: soft cloudy puffs drawn normally (they darken), swelling and drifting up as they thin out
export function puff(c, p, o = {}) {
  const P = posOf(p); if (!P) return null;
  const n = budget(c).take(o.n ?? 6); if (!n) return null;
  const grp = new THREE.Group(), parts = [], cols = [].concat(o.col || [COL.night, COL.violet, '#3a2a52']);
  for (let i = 0; i < n; i++) {
    const m = spriteMat(smokeTex(), cols[i % cols.length], 0, !!o.add), s = new THREE.Sprite(m); s.renderOrder = 9;
    const a = Math.random() * TAU, r = (o.r ?? .35) * Math.sqrt(Math.random()); s.position.set(Math.sin(a) * r, (o.h ?? .9) * Math.random(), Math.cos(a) * r);
    const sp = (o.speed ?? .8) * (.4 + Math.random() * .6); parts.push({ s, m, v: new THREE.Vector3(Math.sin(a) * sp, (o.rise ?? .6) * (.5 + Math.random()), Math.cos(a) * sp), z: (o.size ?? .9) * (.7 + Math.random() * .6), rot: (Math.random() - .5) * 2 });
    grp.add(s);
  }
  grp.position.set(P.x, P.y + (o.y ?? .2), P.z);
  const life = (o.life ?? .8) * BOLD.life, op = Math.min(.92, (o.op ?? .55) * 1.35);
  return kitOf(c, o).add(grp, life, (e, k, dt) => {
    for (const q of parts) { q.v.multiplyScalar(1 - Math.min(.9, dt * 1.6)); q.s.position.addScaledVector(q.v, dt); q.s.scale.setScalar(q.z * (.55 + k * (o.grow ?? .9))); q.m.rotation += q.rot * dt; q.m.opacity = op * Math.min(1, k * 8) * (1 - k) ** 1.2; }
  });
}
// venom drops: small heavy beads that fall and splash softly (a fresh highlight on each)
export function drops(c, p, o = {}) {
  return sparks(c, p, { n: o.n ?? 5, col: o.col || [COL.venom, '#b8f0a8', COL.ichorHi], speed: o.speed ?? 1.4, up: o.up ?? .9, gravity: o.gravity ?? 9, drag: .6, size: o.size ?? .13, life: o.life ?? .6, shrink: .3, y: o.y, linger: o.linger, add: o.add });
}
// rising motes round a moving point for a while (a zone, a buff, a mark)
export function motes(c, p, o = {}) {
  const n = budget(c).take(o.n ?? 8); if (!n) return null;
  const grp = new THREE.Group(), dots = [], cols = [].concat(o.col || [COL.violet, COL.silver]);
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(spriteMat(softTexture(), cols[i % cols.length], .8, o.add !== false)); s.scale.setScalar((o.size ?? .14) * BOLD.size); s.renderOrder = 11; grp.add(s); dots.push({ s, a: Math.random() * TAU, r: (o.r ?? .8) * Math.sqrt(Math.random()), ph: Math.random() }); }
  const life = o.life ?? 1;
  return kitOf(c, o).add(grp, life, (e, k) => {
    const P = posOf(p); if (!P) return false; grp.position.set(P.x, P.y + (o.y ?? 0), P.z);
    for (const d of dots) { const u = (d.ph + e.t * (o.rate ?? .7)) % 1, a = d.a + e.t * (o.swirl ?? .6); d.s.position.set(Math.sin(a) * d.r * (o.inward ? 1 - u : 1), (o.fall ? 1 - u : u) * (o.h ?? 1.4), Math.cos(a) * d.r * (o.inward ? 1 - u : 1)); d.s.material.opacity = (o.op ?? .75) * Math.sin(u * Math.PI) * (k > .8 ? (1 - k) / .2 : 1) * Math.min(1, e.t * 6); }
  });
}
// things circling a point (venom orbs, daggers of a storm, wisps)
export function orbit(c, p, o = {}) {
  const n = budget(c).take(o.n ?? 4); if (!n) return null;
  const grp = new THREE.Group(), items = [];
  for (let i = 0; i < n; i++) {
    let it;
    if (o.blade) { it = new THREE.Mesh(PLANE, meshMat(daggerTex(...(o.blade.length ? o.blade : [])), '#ffffff', 1, false, { alphaTest: .05 })); it.scale.set(.18 * BOLD.r, .66 * BOLD.r, 1); }
    else { it = new THREE.Sprite(spriteMat(softTexture(), [].concat(o.col || COL.venom)[i % [].concat(o.col || COL.venom).length], .95, o.add !== false)); it.scale.setScalar((o.size ?? .2) * BOLD.size); }
    it.renderOrder = 12; grp.add(it); items.push(it);
  }
  const life = o.life ?? 1;
  const ent = kitOf(c, o).add(grp, life, (e, k) => {
    const P = posOf(p); if (!P) return false; grp.position.set(P.x, P.y + (o.y ?? 1), P.z);
    const R = (o.r ?? .7) * (o.grow ? Math.min(1, e.t / o.grow) : 1), fade = k > .85 ? (1 - k) / .15 : Math.min(1, e.t * 5);
    items.forEach((it, i) => {
      if (ent.gone?.has(i)) { it.visible = false; return; }
      const a = (o.a0 ?? 0) + i / n * TAU + e.t * (o.speed ?? 4), bob = Math.sin(e.t * 5 + i) * (o.bob ?? .05);
      it.position.set(Math.sin(a) * R, bob + (o.tiltY ? Math.sin(a) * o.tiltY : 0), Math.cos(a) * R);
      if (o.blade) { it.rotation.set(-Math.PI / 2, 0, -a); it.material.opacity = fade; } else it.material.opacity = .95 * fade;
    });
  });
  ent.gone = new Set();
  return ent;
}

// ------------------------------------------------------------------------------------------------ ground decals
export function ring(c, p, o = {}) {
  if (!posOf(p)) return null;
  const m = new THREE.Mesh(PLANE, meshMat(ringTex(), o.col || COL.violet, o.op ?? .9, !!o.add)); m.rotation.x = -Math.PI / 2; m.renderOrder = 6; // (drawn normally: additive light vanishes on sunlit sand)
  const P = posOf(p); m.position.set(P.x, (o.gy ?? gy(c, P.x, P.z, P.y)) + (o.y ?? .06), P.z);
  const r0 = o.r0 ?? .3, r1 = o.r1 ?? 2, life = o.life ?? .45, op = o.op ?? .9; budget(c).take(1);
  return kitOf(c, o).add(m, life, (e, k) => { const q = o.hold ? Math.min(1, k / (o.hold)) : 1 - (1 - k) ** 2.4, r = r0 + (r1 - r0) * q; m.scale.set(r * 2, r * 2, 1); m.material.opacity = op * (o.hold ? (k > .8 ? (1 - k) / .2 : Math.min(1, e.t * 6)) : (1 - k) ** 1.4); if (o.follow) { const Q = posOf(p); if (Q) m.position.set(Q.x, gy(c, Q.x, Q.z, Q.y) + (o.y ?? .06), Q.z); } });
}
export function disc(c, p, o = {}) {
  if (!posOf(p)) return null;
  const m = new THREE.Mesh(PLANE, meshMat(discTex(), o.col || COL.night, 0, !!o.add)); m.rotation.x = -Math.PI / 2; m.renderOrder = 5;
  const P = posOf(p); m.position.set(P.x, gy(c, P.x, P.z, P.y) + (o.y ?? .04), P.z);
  const r = o.r ?? 1.5, life = o.life ?? 1, op = o.op ?? .55, grow = o.grow ?? .15; budget(c).take(1);
  return kitOf(c, o).add(m, life, (e, k) => { const g0 = Math.min(1, e.t / Math.max(.01, grow * life)), s = r * 2 * (.4 + .6 * (1 - (1 - g0) ** 2)) * (o.pulse ? 1 + Math.sin(e.t * o.pulse) * .03 : 1); m.scale.set(s, s, 1); m.material.opacity = op * Math.min(1, g0 * 1.5) * (k > (o.fadeAt ?? .75) ? (1 - k) / (1 - (o.fadeAt ?? .75)) : 1); if (o.follow) { const Q = posOf(p); if (Q) m.position.set(Q.x, gy(c, Q.x, Q.z, Q.y) + (o.y ?? .04), Q.z); } });
}

// ------------------------------------------------------------------------------------------------ marks over foes
// a painted mark that follows a point (a foe's head) for its life; o.upd(e, k, sprite) may change it (a seal filling)
export function glyph(c, p, kind, o = {}) {
  const s = new THREE.Sprite(spriteMat(glyphTex(kind, o.arg ?? 0), o.col || '#ffffff', 1, !!o.add)); s.renderOrder = 22;
  const size = (o.size ?? .55) * BOLD.size, life = o.life ?? 1; budget(c).take(1);
  const place = () => { const P = posOf(p); if (!P) return false; s.position.set(P.x, P.y + (o.y ?? 0), P.z); return true; };
  place();
  return kitOf(c, o).add(s, life, (e, k) => {
    if (!place()) return false;
    const pop = Math.min(1, e.t / .12), q = o.pop === false ? 1 : 1 + (1 - pop) * .5;
    s.scale.setScalar(size * q * (o.grow ? 1 + k * o.grow : 1)); s.position.y += (o.rise ?? 0) * k;
    s.material.opacity = (o.op ?? 1) * Math.min(1, e.t * 8) * (k > (o.fadeAt ?? .8) ? (1 - k) / (1 - (o.fadeAt ?? .8)) : 1);
    s.material.rotation = (o.rot ?? 0) + (o.spin ?? 0) * e.t;
    if (o.upd && o.upd(e, k, s) === false) return false;
  });
}
// a foe's head (where marks sit)
export const headOf = (f, add = .35) => () => (f && !f.dead ? { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) + add, z: f.pos.z } : null);
export const chestOf = (f, k = .6) => () => (f && !f.dead ? { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * k, z: f.pos.z } : null);

// ------------------------------------------------------------------------------------------------ ribbons (lines)
// a camera-facing strip from A to B (functions or points): a stab line, a beam, a silk thread, a dash streak
export function ribbon(c, A, B, o = {}) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(12), uv = new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]);
  const pa = new THREE.BufferAttribute(pos, 3); pa.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex([0, 1, 3, 0, 3, 2]); g.userData.own = true;
  // (the profile runs across the strip: u along it, v across; the texture's rows are v, so the map is turned with a rotation)
  const m = meshMat(lineProfile(), o.col || COL.silver, 1, o.add !== false); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 13;
  const w = (o.w ?? .12) * BOLD.w, life = (o.life ?? .3) * (o.hold ? 1 : BOLD.life), op = o.op ?? 1; budget(c).take(2);
  const grow = o.grow ?? 0;
  return kitOf(c, o).add(mesh, life, (e, k, dt, cam) => {
    if (cam) CAM = cam;
    const a = posOf(A), b0 = posOf(B); if (!a || !b0) return false;
    const gk = grow > 0 ? Math.min(1, e.t / grow) : 1, b = { x: a.x + (b0.x - a.x) * gk, y: a.y + (b0.y - a.y) * gk, z: a.z + (b0.z - a.z) * gk };
    V.set(b.x - a.x, b.y - a.y, b.z - a.z); const L = V.length() || 1; V.multiplyScalar(1 / L);
    const C = cam || CAM; if (C) { V2.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); V3.copy(C.position).sub(V2).normalize(); } else V3.set(0, 1, 0);
    V2.crossVectors(V, V3); if (V2.lengthSq() < 1e-6) V2.set(1, 0, 0); V2.normalize().multiplyScalar(w * (o.taper ? 1 - k * .7 : 1) / 2);
    pos.set([a.x - V2.x, a.y - V2.y, a.z - V2.z, a.x + V2.x, a.y + V2.y, a.z + V2.z, b.x - V2.x, b.y - V2.y, b.z - V2.z, b.x + V2.x, b.y + V2.y, b.z + V2.z]); pa.needsUpdate = true;
    m.opacity = op * (o.hold ? (k > .75 ? (1 - k) / .25 : Math.min(1, e.t * 10)) : (1 - k) ** 1.3) * (o.flicker ? .75 + Math.sin(e.t * 40) * .25 : 1);
  });
}

// ------------------------------------------------------------------------------------------------ bodies
// a baked copy of a rig (an afterimage, a shade, a statue): kit.afterimage, tinted; o.hold keeps it solid until the end
export function ghost(c, rig, o = {}) {
  if (!rig?.root) return null;
  const ent = kitOf(c, o).afterimage(rig, { color: o.col || COL.violet, op: Math.min(.85, (o.op ?? .5) * 1.25), life: (o.life ?? .35) * (o.hold ? 1 : BOLD.life) });
  if (ent && o.blend === 'normal' && ent.obj?.material) { ent.obj.material.blending = THREE.NormalBlending; }
  else if (ent?.obj?.material && o.add) ent.obj.material.blending = THREE.AdditiveBlending;
  if (ent && (o.hold || o.at || o.scale || o.yaw != null)) {
    const m = ent.obj.material, op = o.op ?? .5, u0 = ent.upd;
    if (o.at) { const P = posOf(o.at); ent.obj.position.set(P.x, P.y, P.z); }
    if (o.yaw != null) ent.obj.rotation.y = o.yaw;
    if (o.scale) ent.obj.scale.multiplyScalar(o.scale);
    ent.upd = (e, k, dt, cam) => { if (o.hold) { m.opacity = op * (k > (o.fadeAt ?? .85) ? (1 - k) / (1 - (o.fadeAt ?? .85)) : Math.min(1, e.t * (o.fadeIn ?? 12))) * (o.flicker ? .8 + Math.sin(e.t * o.flicker) * .2 : 1); } else u0?.(e, k, dt, cam); if (o.upd) return o.upd(e, k, ent.obj); };
  }
  return ent;
}

// a soft hemisphere (a dome of fog, of night, a void sphere when full)
export function dome(c, p, o = {}) {
  if (!posOf(p)) return null;
  const full = !!o.sphere, g = new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, full ? Math.PI : Math.PI / 2); g.userData.own = true;
  const m = meshMat(domeTex(), o.col || COL.night, 0, !!o.add, { side: o.side ?? THREE.DoubleSide }); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = o.order ?? 8;
  const P = posOf(p); mesh.position.set(P.x, (full ? P.y : gy(c, P.x, P.z, P.y)) + (o.y ?? 0), P.z);
  const r = o.r ?? 4, life = o.life ?? 2, op = o.op ?? .6, grow = o.grow ?? .3; budget(c).take(2);
  return kitOf(c, o).add(mesh, life, (e, k) => {
    const g0 = Math.min(1, e.t / grow), s = r * (1 - (1 - g0) ** 3) * (o.breathe ? 1 + Math.sin(e.t * 2.2) * .015 : 1); mesh.scale.set(s, s * (o.flat ?? 1), s);
    m.opacity = op * Math.min(1, g0 * 1.4) * (k > (o.fadeAt ?? .8) ? (1 - k) / (1 - (o.fadeAt ?? .8)) : 1); mesh.rotation.y += (o.spin ?? .1) * .016;
    if (o.upd) return o.upd(e, k, mesh);
  });
}

// a small flat dagger (a thrown blade, a winged dagger): a mesh plane that faces along its way
export function blade(c, p, o = {}) {
  if (!posOf(p)) return null;
  const mesh = new THREE.Mesh(PLANE, meshMat(daggerTex(o.blade, o.grip, o.guard), '#ffffff', 1, false, { alphaTest: .05 })); mesh.scale.set((o.w ?? .16) * BOLD.r * 1.15, (o.h ?? .6) * BOLD.r * 1.15, 1); mesh.renderOrder = 12;
  const P = posOf(p); mesh.position.set(P.x, P.y, P.z); budget(c).take(1);
  const grp = new THREE.Group(); grp.add(mesh);
  if (o.flat) { mesh.rotation.x = Math.PI / 2; } // (lying along +z: Object3D.lookAt turns the group's +z to its way)
  if (o.wings) for (const sd of [-1, 1]) { // two small gold wings at the grip (Hermes' winged daggers)
    const w = new THREE.Mesh(PLANE, meshMat(glyphTex('wing'), o.wings === true ? COL.gold : o.wings, .95, true)); w.scale.set(.34 * sd, .26, 1);
    w.rotation.x = -Math.PI / 2; w.position.set(sd * .16, 0, -.16); w.renderOrder = 12; grp.add(w);
  }
  return kitOf(c, o).add(grp, o.life ?? 1, (e, k, dt) => { o.upd?.(e, k, dt, grp, mesh); });
}
// turn a group so its +Y (a blade's point) lies along dir (unit)
export function pointAlong(obj, dir) { V.set(dir.x, dir.y || 0, dir.z).normalize(); obj.quaternion.setFromUnitVectors(V2.set(0, 1, 0), V); }

// an object that runs fn when it is removed (a cast's end or cut): used to put her body back after a vanish
export function onEnd(c, life, fn, upd) {
  const o = new THREE.Object3D(); const r0 = o.removeFromParent.bind(o); let done = false;
  o.removeFromParent = () => { if (!done) { done = true; try { fn(); } catch { /* */ } } return r0(); };
  return c.kit.add(o, life, upd);
}

// ------------------------------------------------------------------------------------------------ a painted ground decal
// a flat plane on the ground wearing a glyph (the caduceus sigil, the nightshade flower, a seal ring): o.size, life, op, spin,
// col, add, fadeAt, hold (no pop), y, follow
export function decal(c, p, kind, o = {}) {
  if (!posOf(p)) return null;
  const m = new THREE.Mesh(PLANE, meshMat(glyphTex(kind, o.arg ?? 0), o.col || '#ffffff', 0, !!o.add)); m.rotation.x = -Math.PI / 2; m.renderOrder = 7;
  const P = posOf(p); m.position.set(P.x, gy(c, P.x, P.z, P.y) + (o.y ?? .05), P.z); m.rotation.z = o.rot ?? 0;
  const size = o.size ?? 1.2, life = o.life ?? 1, op = o.op ?? 1; budget(c).take(1);
  return kitOf(c, o).add(m, life, (e, k) => {
    const g0 = Math.min(1, e.t / (o.grow ?? .18)), s = size * (o.pop === false ? 1 : .6 + .4 * (1 - (1 - g0) ** 3)) * (o.pulse ? 1 + Math.sin(e.t * o.pulse) * .04 : 1);
    m.scale.set(s, s, 1); m.rotation.z += (o.spin ?? 0) * .016;
    m.material.opacity = op * g0 * (k > (o.fadeAt ?? .85) ? (1 - k) / (1 - (o.fadeAt ?? .85)) : 1);
    if (o.follow) { const Q = posOf(p); if (Q) m.position.set(Q.x, gy(c, Q.x, Q.z, Q.y) + (o.y ?? .05), Q.z); }
    if (o.upd && o.upd(e, k, m) === false) return false;
  });
}
// ------------------------------------------------------------------------------------------------ a standing cloud
// soft smoke sprites that hold for the cloud's life (fog, a venom cloud, a smoke wall): filled disc, or o.ring on its rim;
// each one breathes and turns slowly, the whole thinning out at the end. o: n, r, h, col, op, life, size, ring, add
export function cloud(c, p, o = {}) {
  const P = posOf(p); if (!P) return null;
  const n = budget(c).take(o.n ?? 10); if (!n) return null;
  const grp = new THREE.Group(), parts = [], cols = [].concat(o.col || [COL.night, COL.violet]), R = o.r ?? 3;
  for (let i = 0; i < n; i++) {
    const m = spriteMat(smokeTex(), cols[i % cols.length], 0, !!o.add), s = new THREE.Sprite(m); s.renderOrder = 9;
    const a = (i / n) * TAU + Math.random() * .4, r = o.ring ? R * (.92 + Math.random() * .12) : R * Math.sqrt((i + .5) / n) * .85;
    s.position.set(Math.sin(a) * r, (o.h ?? .6) * (.35 + Math.random() * .65), Math.cos(a) * r);
    parts.push({ s, m, z: (o.size ?? 2) * (.75 + Math.random() * .5), ph: Math.random() * TAU, y0: s.position.y, rot: (Math.random() - .5) * .5 }); grp.add(s);
  }
  grp.position.set(P.x, gy(c, P.x, P.z, P.y), P.z);
  const life = o.life ?? 3, op = Math.min(.9, (o.op ?? .5) * 1.3), fin = o.fadeAt ?? .8;
  return kitOf(c, o).add(grp, life, (e, k, dt) => {
    const g0 = Math.min(1, e.t / (o.grow ?? .5)), f = k > fin ? (1 - k) / (1 - fin) : 1;
    for (const q of parts) { q.s.scale.setScalar(q.z * (.45 + .55 * g0) * (1 + Math.sin(e.t * .9 + q.ph) * .06)); q.s.position.y = q.y0 + Math.sin(e.t * .7 + q.ph) * .08; q.m.rotation += q.rot * dt; q.m.opacity = op * g0 * f * (.8 + Math.sin(e.t * 1.3 + q.ph) * .2); }
    if (o.spin) grp.rotation.y += o.spin * dt;
    if (o.upd && o.upd(e, k, grp) === false) return false;
  });
}
// a point travelling from A to B over life (a stolen glint, a heal mote coming home): a glint that follows the lerp
export function travel(c, A, B, o = {}) {
  let t = 0; const life = o.life ?? .4, ease = (u) => 1 - (1 - u) ** 2;
  const pt = () => { const a = posOf(A), b = posOf(B); if (!a || !b) return null; const u = ease(Math.min(1, t / life)), arcY = Math.sin(u * Math.PI) * (o.arc ?? .5); return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u + arcY, z: a.z + (b.z - a.z) * u }; };
  const s = new THREE.Sprite(spriteMat(o.kind ? glyphTex(o.kind) : starTex(), o.col || COL.gold, 1, o.add !== false)); s.renderOrder = 15; budget(c).take(1);
  const P0 = pt(); if (P0) s.position.set(P0.x, P0.y, P0.z);
  return kitOf(c, o).add(s, life, (e, k, dt) => { t += dt; const Q = pt(); if (!Q) return false; s.position.set(Q.x, Q.y, Q.z); s.scale.setScalar((o.size ?? .45) * (1 - k * .4)); s.material.opacity = Math.min(1, e.t * 10) * (k > .85 ? (1 - k) / .15 : 1); s.material.rotation += dt * (o.spin ?? 4); });
}
export { at, TAU };
