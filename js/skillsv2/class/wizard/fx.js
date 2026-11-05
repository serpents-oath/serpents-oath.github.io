// SKILLS V2, package Z (the wizard): the soft effect kit every wizard look is built from (Roy 05.11: "soft and refined: glows,
// ribbons, runes, soft particles, never a cube or a square particle"). Every piece is a small timed object handed to the skill
// core's kit (skillkit.js Kit.add), so it is updated by the game's clock, capped by its budget (MAX_LIVE) and, when it belongs to
// a cast, removed with that cast (cut, cancelled, done). A lasting piece (a zone that outlives the cast's pose) goes to the kit
// unowned: it ends on its own clock.
//   motes      ONE THREE.Points per emitter (one draw call for up to the tier's particle budget), round soft points in a tiny
//              shader (a smooth falloff from the centre: never a square), each with its own colour, size, velocity and life
//   glow       a soft sprite (softfx.js texture), a pulsing light
//   ring       a smooth ring on the ground that grows and fades (a soft canvas ring, linear filtered)
//   sigil      a rune circle (canvas: rings, Greek letters, a motif per kind: hecate, asclepius, clock, sun, owl, eye, star,
//              key, hex, wave, leaf) on the ground or standing, spinning, fading
//   beam       two crossed soft quads between two points (a beam, a needle, a lance, a spear), scrolling, optional flicker
//   bolt       a jagged lightning ribbon (crossed quads per segment), re-forked as it lives
//   ribbon     a camera-facing strip that follows a moving point (comet tails, the rainbow bridge, serpents, dragons)
//   shell      a rim-lit sphere / dome (fresnel shader: bright edge, clear middle) for shields, domes, bubbles, ice tombs
//   pillar     a rim-lit open cylinder of light (pillars of fire, of judgment, of starlight)
//   decal      a soft ground picture: scorch, frost, moss, meadow, clock, crack, rift, sun, wave
//   crystals   standing shards (stretched octahedra in the rim shader): ice, obsidian
//   glyph      a small text sprite (a musical note, an eye, a clock numeral) drawn once on a canvas
// Performance (vfx_spec.particles, PERF): every emitter counts its points against the record's budget (budget(rec)); no real
// lights; at most a few overdraw layers per skill (additive, depthWrite off, drawn under the boss telegraphs: renderOrder < 20).
import * as THREE from '../../../three.module.min.js';
import { softTexture } from '../../../softfx.js';
import { fxCount, fxLow } from '../../../pxfx.js';

const TAU = Math.PI * 2;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const col = (c) => new THREE.Color(c);
// the ink: a darker, normal-blended copy under an additive piece, so light still reads on bright ground (sand, marble)
const inkOf = (c) => { const k = new THREE.Color(c); const h = {}; k.getHSL(h); k.setHSL(h.h, Math.min(1, h.s * 1.2 + .15), Math.max(.12, h.l * .42)); return '#' + k.getHexString(); };
const ease = (k) => 1 - (1 - k) * (1 - k);
const fade = (k, a = .12, b = .3) => Math.min(1, k / a) * Math.min(1, (1 - k) / b); // in over `a`, out over the last `b`
// the same with the fractions capped in seconds: a lasting aura (10 s) is there within .3 s and leaves over the last .9 s
const fadeL = (e, k, a = .12, b = .3) => { const L = Math.max(.05, e?.life || 1); return fade(k, Math.min(a, .3 / L), Math.min(b, Math.max(.9 / L, .02))); };
export { TAU, rnd, ease, fade };

// ---------------------------------------------------------------------------------------------------------- the budget
// the record's particle budget (catalog vfx_spec.particles: max, reduced on a low graphics tier), shared by its emitters
export function budget(rec) { const P = rec?.vfx_spec?.particles || {}; return fxLow() ? P.reduced || 8 : fxCount(P.max || 24); }

// ---------------------------------------------------------------------------------------------------------- textures
const TEX = new Map();
function canvasTex(key, size, draw) {
  if (TEX.has(key)) return TEX.get(key);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d');
  draw(x, size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.userData.shared = true; TEX.set(key, t); return t;
}
// a smooth ring band (ground rings, shockwaves)
const ringTex = () => canvasTex('ring', 128, (x, N) => {
  const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.62, 'rgba(255,255,255,0)'); g.addColorStop(.8, 'rgba(255,255,255,.35)');
  g.addColorStop(.9, 'rgba(255,255,255,1)'); g.addColorStop(.96, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, N, N);
});
// a soft disc (a pool of light on the ground)
const discTex = () => canvasTex('disc', 64, (x, N) => {
  const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.5, 'rgba(255,255,255,.45)'); g.addColorStop(.85, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, N, N);
});
// a beam's cross-section: bright core, soft edges (u across), a soft fade at both ends (v along)
const beamTex = () => canvasTex('beam', 64, (x, N) => {
  const img = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = Math.abs(i / (N - 1) - .5) * 2, v = j / (N - 1), core = Math.exp(-u * u * 9) + .55 * Math.exp(-u * u * 2.2), ends = Math.min(1, v * 6, (1 - v) * 6);
    const a = Math.min(1, core) * ends, k = (j * N + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * a);
  }
  x.putImageData(img, 0, 0);
});
// a flame tongue / teardrop (fire, feathers, petals)
const tongueTex = () => canvasTex('tongue', 64, (x, N) => {
  const img = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i / (N - 1) - .5) * 2, v = j / (N - 1), w = .15 + .85 * Math.sin(Math.PI * Math.pow(1 - v, .7)) * (v > .1 ? 1 : v * 10), d = Math.abs(u) / Math.max(.05, w);
    const a = Math.max(0, 1 - d * d) * Math.min(1, (1 - v) * 3), k = (j * N + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * a);
  }
  x.putImageData(img, 0, 0);
});
// a rhombus (a shard of ice, a crystal glint)
const shardTex = () => canvasTex('shard', 64, (x, N) => {
  const img = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = Math.abs(i / (N - 1) - .5) * 2, v = Math.abs(j / (N - 1) - .5) * 2, d = u * 2.4 + v;
    const a = Math.max(0, 1 - d) ** .8 + (u < .06 ? .3 * (1 - v) : 0), k = (j * N + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * Math.min(1, a));
  }
  x.putImageData(img, 0, 0);
});
// rune circles: rings, ticks, Greek letters round the band and a motif in the middle, drawn in white (tinted by the material)
const LETTERS = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ';
function sigilTex(kind) {
  return canvasTex('sigil:' + kind, 256, (x, N) => {
    const C = N / 2; x.translate(C, C); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round';
    x.shadowColor = '#fff'; x.shadowBlur = 6;
    const ring = (r, w = 2) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); };
    const poly = (n, r, rot = 0, w = 2, skip = 1) => { x.lineWidth = w; x.beginPath(); for (let i = 0; i <= n; i++) { const a = rot + (i * skip) / n * TAU; const px = Math.sin(a) * r, py = -Math.cos(a) * r; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); };
    ring(122, 3); ring(112, 1.5); ring(84, 2);
    let s = 0; for (const ch of kind) s = (s * 31 + ch.charCodeAt(0)) % 997;
    x.font = 'bold 17px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; x.save(); x.rotate(a); x.fillText(LETTERS[(s + i * 7) % LETTERS.length], 0, -98); x.restore(); }
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; x.lineWidth = i % 4 ? 1 : 2.5; x.beginPath(); x.moveTo(Math.sin(a) * 112, -Math.cos(a) * 112); x.lineTo(Math.sin(a) * (i % 4 ? 117 : 121), -Math.cos(a) * (i % 4 ? 117 : 121)); x.stroke(); }
    const m = kind;
    if (m === 'hecate') { poly(3, 80, 0, 2.5); poly(3, 80, Math.PI, 1.5); ring(26, 2.5); x.beginPath(); x.arc(-34, 0, 22, -1.2, 1.2, true); x.stroke(); x.beginPath(); x.arc(34, 0, 22, Math.PI - 1.2, Math.PI + 1.2, true); x.stroke(); }
    else if (m === 'asclepius') { x.lineWidth = 4; x.beginPath(); x.moveTo(0, -74); x.lineTo(0, 74); x.stroke(); x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 60; i++) { const v = i / 60, y = -60 + v * 120, px = Math.sin(v * TAU * 2) * 22 * (1 - v * .3); if (i) x.lineTo(px, y); else x.moveTo(px, y); } x.stroke(); x.beginPath(); x.arc(0, -64, 8, 0, TAU); x.fill(); }
    else if (m === 'clock') { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.lineWidth = 3; x.beginPath(); x.moveTo(Math.sin(a) * 66, -Math.cos(a) * 66); x.lineTo(Math.sin(a) * 78, -Math.cos(a) * 78); x.stroke(); } x.lineWidth = 4; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -58); x.moveTo(0, 0); x.lineTo(38, 18); x.stroke(); ring(8, 3); }
    else if (m === 'sun') { ring(34, 3); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r1 = i % 2 ? 58 : 74; x.lineWidth = i % 2 ? 2 : 3.5; x.beginPath(); x.moveTo(Math.sin(a) * 42, -Math.cos(a) * 42); x.lineTo(Math.sin(a) * r1, -Math.cos(a) * r1); x.stroke(); } }
    else if (m === 'owl') { ring(22, 3); x.beginPath(); x.arc(-26, -10, 16, 0, TAU); x.stroke(); x.beginPath(); x.arc(26, -10, 16, 0, TAU); x.stroke(); x.beginPath(); x.moveTo(-8, 10); x.lineTo(0, 24); x.lineTo(8, 10); x.stroke(); poly(4, 74, Math.PI / 4, 1.5); }
    else if (m === 'eye') { x.lineWidth = 3; x.beginPath(); x.moveTo(-70, 0); x.quadraticCurveTo(0, -56, 70, 0); x.quadraticCurveTo(0, 56, -70, 0); x.stroke(); ring(20, 3); x.beginPath(); x.arc(0, 0, 9, 0, TAU); x.fill(); }
    else if (m === 'key') { ring(18, 3); x.lineWidth = 4; x.beginPath(); x.moveTo(0, 18); x.lineTo(0, 74); x.moveTo(0, 50); x.lineTo(16, 50); x.moveTo(0, 64); x.lineTo(12, 64); x.stroke(); poly(3, 70, Math.PI, 1.5); }
    else if (m === 'star') { poly(5, 78, 0, 2.5, 2); ring(30, 2); }
    else if (m === 'wave') { for (let k = -1; k <= 1; k++) { x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 40; i++) { const u = i / 40, px = -64 + u * 128, py = k * 24 + Math.sin(u * TAU * 1.5) * 10; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); } }
    else if (m === 'leaf') { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; x.save(); x.rotate(a); x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, -12); x.quadraticCurveTo(18, -44, 0, -74); x.quadraticCurveTo(-18, -44, 0, -12); x.stroke(); x.restore(); } ring(12, 2.5); }
    else if (m === 'shield') { x.lineWidth = 3; x.beginPath(); x.moveTo(0, -70); x.lineTo(56, -40); x.lineTo(48, 26); x.quadraticCurveTo(24, 62, 0, 74); x.quadraticCurveTo(-24, 62, -48, 26); x.lineTo(-56, -40); x.closePath(); x.stroke(); ring(20, 2.5); }
    else if (m === 'cup') { x.lineWidth = 3.5; x.beginPath(); x.moveTo(-46, -40); x.quadraticCurveTo(-44, 22, 0, 26); x.quadraticCurveTo(44, 22, 46, -40); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(0, 26); x.lineTo(0, 54); x.moveTo(-26, 60); x.lineTo(26, 60); x.stroke(); x.beginPath(); x.ellipse(0, -40, 46, 8, 0, 0, TAU); x.stroke(); }
    else if (m === 'gear') { x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * TAU, r = 62 + ((i % 8) < 4 ? 12 : 0); if (i) x.lineTo(Math.sin(a) * r, -Math.cos(a) * r); else x.moveTo(Math.sin(a) * r, -Math.cos(a) * r); } x.stroke(); ring(28, 3); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; x.beginPath(); x.moveTo(Math.sin(a) * 28, -Math.cos(a) * 28); x.lineTo(Math.sin(a) * 60, -Math.cos(a) * 60); x.stroke(); } }
    else if (m === 'chaos') { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.sin(a) * 74, -Math.cos(a) * 74); x.stroke(); x.beginPath(); x.moveTo(Math.sin(a + .2) * 60, -Math.cos(a + .2) * 60); x.lineTo(Math.sin(a) * 74, -Math.cos(a) * 74); x.lineTo(Math.sin(a - .2) * 60, -Math.cos(a - .2) * 60); x.stroke(); } ring(16, 3); }
    else { poly(6, 78, 0, 2.5); poly(6, 78, Math.PI / 6, 1.2); ring(30, 2); } // hex (the default arcane circle)
  });
}
// ground pictures
function decalTex(kind) {
  return canvasTex('decal:' + kind, 256, (x, N) => {
    const C = N / 2; let s = kind.length * 97 + 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const rad = (r, stops) => { const g = x.createRadialGradient(C, C, 0, C, C, r); for (const [k, c] of stops) g.addColorStop(k, c); x.fillStyle = g; x.fillRect(0, 0, N, N); };
    if (kind === 'scorch') { rad(C, [[0, 'rgba(20,10,6,.85)'], [.45, 'rgba(40,20,10,.6)'], [.8, 'rgba(40,20,10,.15)'], [1, 'rgba(0,0,0,0)']]); for (let i = 0; i < 70; i++) { const a = R() * TAU, r = R() * C * .7; x.fillStyle = `rgba(255,${120 + R() * 80 | 0},40,${.25 + R() * .5})`; x.beginPath(); x.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, 1 + R() * 2.5, 0, TAU); x.fill(); } }
    else if (kind === 'frost') { rad(C, [[0, 'rgba(230,250,255,.75)'], [.6, 'rgba(160,220,255,.4)'], [1, 'rgba(160,220,255,0)']]); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + R() * .2; let px = C, py = C; x.lineWidth = 2.2; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += Math.cos(a) * 14; py += Math.sin(a) * 14; x.lineTo(px, py); } x.stroke(); for (let k = 2; k < 7; k += 2) { const bx = C + Math.cos(a) * k * 14, by = C + Math.sin(a) * k * 14; x.lineWidth = 1.2; for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(a + sd * .7) * 12, by + Math.sin(a + sd * .7) * 12); x.stroke(); } } } }
    else if (kind === 'moss' || kind === 'meadow') { rad(C, [[0, kind === 'moss' ? 'rgba(90,180,90,.7)' : 'rgba(250,230,160,.6)'], [.75, kind === 'moss' ? 'rgba(60,140,70,.35)' : 'rgba(240,220,150,.3)'], [1, 'rgba(0,0,0,0)']]); for (let i = 0; i < 90; i++) { const a = R() * TAU, r = Math.sqrt(R()) * C * .85, px = C + Math.cos(a) * r, py = C + Math.sin(a) * r; const flower = R() < .45; x.fillStyle = flower ? (kind === 'moss' ? ['#ffe8f0', '#fff6a0', '#d8c8ff'][i % 3] : ['#ffffff', '#fff2c0', '#f4e0ff'][i % 3]) : 'rgba(150,230,120,.8)'; if (flower) { for (let p = 0; p < 5; p++) { const pa = p / 5 * TAU; x.beginPath(); x.arc(px + Math.cos(pa) * 2.4, py + Math.sin(pa) * 2.4, 1.8, 0, TAU); x.fill(); } } else { x.beginPath(); x.ellipse(px, py, 1.4, 3.6, R() * 3, 0, TAU); x.fill(); } } }
    else if (kind === 'crack' || kind === 'rift') { rad(C, [[0, kind === 'rift' ? 'rgba(255,90,40,.6)' : 'rgba(255,220,150,.35)'], [.5, 'rgba(0,0,0,.15)'], [1, 'rgba(0,0,0,0)']]); x.lineCap = 'round'; for (let i = 0; i < 9; i++) { let a = i / 9 * TAU + R() * .4, px = C, py = C; x.beginPath(); x.moveTo(px, py); const len = 10 + R() * 8; for (let k = 0; k < len; k++) { a += (R() - .5) * .5; px += Math.cos(a) * 6.5; py += Math.sin(a) * 6.5; x.lineTo(px, py); } x.strokeStyle = kind === 'rift' ? 'rgba(255,170,90,.95)' : 'rgba(40,24,12,.85)'; x.lineWidth = 3.4; x.stroke(); x.strokeStyle = kind === 'rift' ? 'rgba(255,240,200,.9)' : 'rgba(255,230,180,.45)'; x.lineWidth = 1.1; x.stroke(); } }
    else if (kind === 'wave') { for (let r = 30; r < C; r += 18) { x.strokeStyle = `rgba(255,255,255,${.75 - r / C * .6})`; x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU, rr = r + Math.sin(a * 7 + r) * 4; if (i) x.lineTo(C + Math.cos(a) * rr, C + Math.sin(a) * rr); else x.moveTo(C + Math.cos(a) * rr, C + Math.sin(a) * rr); } x.stroke(); } }
    else { rad(C, [[0, 'rgba(255,255,255,.55)'], [.6, 'rgba(255,255,255,.3)'], [.84, 'rgba(255,255,255,.55)'], [.92, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]); } // (a disc with a bright rim: an area's reach)
  });
}
// a curtain of light (a wall): bright at the foot, fading up, soft vertical streaks, soft side edges
const curtainTex = () => canvasTex('curtain', 128, (x, N) => {
  const img = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / (N - 1), v = 1 - j / (N - 1), side = Math.min(1, u * 8, (1 - u) * 8), streak = .65 + .35 * Math.sin(u * 40 + Math.sin(u * 13) * 2);
    const a = side * (Math.pow(1 - v, 1.4) * streak + Math.exp(-v * 30) * .8), k = (j * N + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(255 * Math.min(1, a));
  }
  x.putImageData(img, 0, 0);
});
// a text glyph (a note, an eye, a numeral) on a soft halo
function glyphTex(ch) {
  return canvasTex('glyph:' + ch, 64, (x, N) => {
    const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N);
    x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 6; x.font = 'bold 40px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, N / 2, N / 2 + 2);
  });
}

// ---------------------------------------------------------------------------------------------------------- shaders
const DOT_V = `attribute float size; attribute vec4 tint; varying vec4 vT; uniform float uScale;
void main() { vT = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, size * uScale / max(0.1, -mv.z)); gl_Position = projectionMatrix * mv; }`;
const DOT_F = `varying vec4 vT;
void main() { vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; float a = 1.0 - r; a = a * a * (0.6 + 0.4 * (1.0 - r)); gl_FragColor = vec4(vT.rgb, vT.a * a);
#include <colorspace_fragment>
}`;
const RIM_V = `varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
// mode 0: a shell (bright rim, clear middle); 1: a pillar (bright core up the middle of the view, fading toward the top); 2: a
// scrolling band pattern (hex shimmer) on a shell
const RIM_F = `uniform vec3 uC; uniform vec3 uC2; uniform float uO; uniform float uT; uniform float uMode; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float a; vec3 c;
  if (uMode < 0.5) { a = pow(f, 2.2) * 0.95 + 0.06; c = mix(uC, uC2, pow(f, 3.0)); }
  else if (uMode < 1.5) { float core = pow(1.0 - f, 1.6); float top = smoothstep(1.0, 0.55, vUv.y) * smoothstep(0.0, 0.08, vUv.y); float flow = 0.75 + 0.25 * sin(vUv.y * 22.0 - uT * 7.0 + vUv.x * 12.566); a = (core * 0.85 + pow(f, 3.0) * 0.4) * top * flow; c = mix(uC, uC2, core); }
  else { float hex = abs(sin(vUv.x * 50.0) * sin(vUv.y * 24.0 + uT * 1.5)); a = pow(f, 2.0) * 0.8 + 0.08 + smoothstep(0.92, 1.0, hex) * 0.35; c = mix(uC, uC2, pow(f, 2.0)); }
  gl_FragColor = vec4(c, a * uO);
#include <colorspace_fragment>
}`;
function rimMat(color, color2 = '#ffffff', mode = 0, add = true) {
  const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: col(color) }, uC2: { value: col(color2) }, uO: { value: 1 }, uT: { value: 0 }, uMode: { value: mode } }, vertexShader: RIM_V, fragmentShader: RIM_F,
    transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide, fog: false });
  m.userData.own = true; return m;
}
function texMat(tex, color, add = true, opacity = 1, side = THREE.DoubleSide) {
  const m = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, fog: false, side, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.userData.own = true; return m;
}
function spriteOf(tex, color, add = true, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.userData.own = true; const s = new THREE.Sprite(m); s.renderOrder = 12; return s;
}
const GEO = new Map();
const geo = (k, make) => { if (!GEO.has(k)) { const gg = make(); gg.userData.cached = true; GEO.set(k, gg); } return GEO.get(k); };
const PLANE = () => geo('plane', () => new THREE.PlaneGeometry(1, 1));
const SPHERE = () => geo('sphere', () => new THREE.SphereGeometry(1, 24, 16));
const DOME = () => geo('dome', () => new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, Math.PI / 2));
const CYL = () => geo('cyl', () => { const gg = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true); gg.translate(0, .5, 0); return gg; });
const CONE = () => geo('cone', () => { const gg = new THREE.CylinderGeometry(.15, 1, 1, 18, 1, true); gg.translate(0, .5, 0); return gg; });
const OCTA = () => geo('octa', () => new THREE.OctahedronGeometry(1, 0));
const ICO = () => geo('ico', () => new THREE.IcosahedronGeometry(1, 1));

// ---------------------------------------------------------------------------------------------------------- the kit
// fxFor(c, rec): the pieces bound to one cast (c.kit: owned, removed with it); F.linger gives the same pieces unowned
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const P3 = (p) => (typeof p === 'function' ? p() : p);
export function fxFor(c, rec, { linger = false } = {}) {
  const raw = c.kit.raw, add0 = linger ? (o, life, upd) => raw.add(o, life, upd) : (o, life, upd) => c.kit.add(o, life, upd);
  const add = (o, life, upd) => { if (o) o.userData.wz = true; return add0(o, life, upd); }; // (tagged: the tests tell her pieces from the game's)
  const ground = (x, z, y) => raw.ground(x, z, y);
  const cam = () => c.g.skillFx?.camera || c.g.camera || null;
  let left = budget(rec); // (points left in this cast's budget)
  const take = (n) => { const k = Math.max(0, Math.min(n | 0, left)); left -= k; return k; };
  const F = {
    rec, c, g: c.g, ground, take, get left() { return left; },
    // ---- motes: one THREE.Points. o: { n, colors, at(i) -> {x,y,z} start, vel(i, p) -> {x,y,z}, life [a,b], size [a,b], grow (end
    // size factor), gravity, drag, add, spin (orbit about `center` in rad/s), center, follow() -> {x,y,z} (the emitter moves),
    // rise, op, swirl, dur (emits over), shape fn(k) for the alpha over a particle's life }
    motes(o = {}) {
      const n = take(o.n ?? 12); if (!n) return null;
      const pos = new Float32Array(n * 3), size = new Float32Array(n), tint = new Float32Array(n * 4);
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setAttribute('size', new THREE.BufferAttribute(size, 1)); gg.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); gg.userData.own = true;
      const m = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 400 } }, vertexShader: DOT_V, fragmentShader: DOT_F, transparent: true, depthWrite: false, fog: false, blending: o.add === false ? THREE.NormalBlending : THREE.AdditiveBlending });
      m.userData.own = true;
      const pts = new THREE.Points(gg, m); pts.frustumCulled = false; pts.renderOrder = o.order ?? 11;
      pts.onBeforeRender = (r, s, camera) => { const rt = r.getRenderTarget(), h = rt ? rt.height : r.domElement.height / (r.getPixelRatio?.() ? 1 : 1); m.uniforms.uScale.value = 1.8 * h / (2 * Math.tan((camera.fov || 50) * Math.PI / 360)); }; // (x1.8: a mote reads at the game's far camera)
      const cs = (o.colors || ['#ffffff']).map(col), L = o.life || [.4, .8], S = o.size || [.12, .22], dur = o.dur ?? 0;
      const P = [];
      for (let i = 0; i < n; i++) {
        const st = o.at ? o.at(i, n) : { x: 0, y: 0, z: 0 }, v = o.vel ? o.vel(i, st, n) : { x: rnd(-1, 1), y: rnd(0, 1.5), z: rnd(-1, 1) };
        P.push({ p: V(st.x, st.y, st.z), v: V(v.x, v.y, v.z), life: rnd(L[0], L[1]), s: rnd(S[0], S[1]), c: cs[i % cs.length], t: -(dur * i / n), a: st.a ?? 0, r: st.r ?? 0 });
      }
      const C0 = o.center ? P3(o.center) : null, base = V();
      const grav = o.gravity ?? 0, drag = o.drag ?? 1.2, grow = o.grow ?? .4, op = o.op ?? .95, spin = o.spin || 0;
      const T = Math.max(...P.map((q) => q.life)) + dur;
      return add(pts, o.total ?? T, (e, k, dt) => {
        if (o.follow) { const f = o.follow(); if (!f) return false; base.set(f.x, f.y, f.z); } else if (C0) base.set(C0.x, C0.y ?? 0, C0.z); else base.set(0, 0, 0);
        pts.position.copy(base);
        for (let i = 0; i < n; i++) {
          const q = P[i]; q.t += dt; const u = q.t / q.life;
          if (u < 0 || u > 1) { if (u > 1 && o.loop) { q.t = 0; const st = o.at ? o.at(i, n) : { x: 0, y: 0, z: 0 }; q.p.set(st.x, st.y, st.z); const v = o.vel ? o.vel(i, st, n) : q.v; q.v.set(v.x, v.y, v.z); } tint[i * 4 + 3] = 0; size[i] = 0; continue; }
          if (spin) { q.a += spin * dt; q.p.x = Math.cos(q.a) * q.r; q.p.z = Math.sin(q.a) * q.r; q.p.y += q.v.y * dt; }
          else { q.v.y -= grav * dt; q.v.multiplyScalar(Math.max(0, 1 - drag * dt)); q.p.addScaledVector(q.v, dt); }
          if (o.swirl) { const ca = Math.cos(o.swirl * dt), sa = Math.sin(o.swirl * dt), x = q.p.x, z = q.p.z; q.p.x = x * ca - z * sa; q.p.z = x * sa + z * ca; }
          pos[i * 3] = q.p.x; pos[i * 3 + 1] = q.p.y; pos[i * 3 + 2] = q.p.z;
          const al = o.shape ? o.shape(u) : Math.min(1, u * 8) * (1 - u) ** 1.2;
          size[i] = q.s * (1 + (grow - 1) * u * (grow < 1 ? 1 : 1)); tint[i * 4] = q.c.r; tint[i * 4 + 1] = q.c.g; tint[i * 4 + 2] = q.c.b; tint[i * 4 + 3] = al * op * (o.fadeAll ? 1 - k : 1);
        }
        gg.attributes.position.needsUpdate = true; gg.attributes.size.needsUpdate = true; gg.attributes.tint.needsUpdate = true;
      });
    },
    // ---- a burst from a point: motes flying out (fire embers, frost glints, storm sparks ...)
    burst(at, o = {}) {
      const A = P3(at); if (!A) return null; const sp = o.speed ?? 3, up = o.up ?? .5;
      return F.motes({ n: o.n ?? 12, colors: o.colors, life: o.life || [.35, .7], size: o.size || [.1, .2], gravity: o.gravity ?? 2, drag: o.drag ?? 2.2, add: o.add, grow: o.grow ?? .3, center: { x: A.x, y: A.y, z: A.z },
        at: () => ({ x: rnd(-.1, .1), y: rnd(-.1, .1), z: rnd(-.1, .1) }),
        vel: () => { const a = rnd(0, TAU), e = rnd(-.2, 1) * up, s = sp * rnd(.4, 1); return { x: Math.cos(a) * s, y: e * sp + rnd(0, up), z: Math.sin(a) * s }; } });
    },
    // ---- motes rising in a disc (a zone, a heal, an aura): r, h, rate, n, dur
    rise(at, o = {}) {
      const A = P3(at); if (!A) return null; const r = o.r ?? 1, h = o.h ?? 1.6;
      return F.motes({ n: o.n ?? 12, colors: o.colors, life: o.life || [.9, 1.6], size: o.size || [.08, .16], drag: 0, gravity: -(o.lift ?? 0), add: o.add, center: o.follow ? null : { x: A.x, y: A.y, z: A.z }, follow: o.follow, loop: o.loop, dur: o.dur ?? .6, total: o.total,
        at: () => { const a = rnd(0, TAU), rr = r * Math.sqrt(rnd(0, 1)); return { x: Math.cos(a) * rr, y: rnd(0, .3), z: Math.sin(a) * rr }; }, vel: () => ({ x: rnd(-.1, .1), y: h / 1.2 * rnd(.6, 1.2), z: rnd(-.1, .1) }), swirl: o.swirl, shape: (u) => Math.sin(Math.PI * u) });
    },
    // ---- a soft glow sprite: size, life, pulse, follow
    glow(at, o = {}) {
      if (o.add !== false && o.ink !== false && (o.size ?? 1) >= .55 && !o.tex) F.glow(at, { ...o, add: false, ink: false, color: inkOf(o.color || '#ffffff'), op: (o.op ?? .9) * .38, size: (o.size ?? 1) * 1.25 });
      const s = spriteOf(o.tex === 'tongue' ? tongueTex() : o.tex === 'shard' ? shardTex() : softTexture(), o.color || '#ffffff', o.add !== false, o.op ?? .9); s.renderOrder = o.order ?? 13;
      const A = P3(at); if (!A) return null; s.position.set(A.x, A.y, A.z); const sz = o.size ?? 1, sy = o.sy ?? 1; s.scale.set(sz, sz * sy, 1); s.material.rotation = o.rot ?? 0;
      const vel = o.vel ? V(o.vel.x, o.vel.y, o.vel.z) : null;
      return add(s, o.life ?? .5, (e, k, dt) => {
        if (o.follow) { const f = o.follow(); if (!f) return false; s.position.set(f.x, f.y, f.z); }
        else if (vel) { vel.y -= (o.gravity ?? 0) * dt; s.position.addScaledVector(vel, dt); if (o.floor != null && s.position.y < o.floor) { s.position.y = o.floor; vel.set(0, 0, 0); } }
        const pz = o.pulse ? 1 + Math.sin(e.t * o.pulse) * .12 : 1, g0 = o.grow ? 1 + (o.grow - 1) * ease(k) : 1;
        s.scale.set(sz * pz * g0, sz * sy * pz * g0, 1); s.material.opacity = (o.op ?? .9) * (o.hold ? fadeL(e, k, .08, .25) : (k < .15 ? k / .15 : 1 - (k - .15) / .85));
        if (o.spin) s.material.rotation += o.spin * .016;
      });
    },
    // ---- a ring on the ground: r0 -> r1, width (0..1 of the radius), y, vertical, life
    ring(at, o = {}) {
      if (o.add !== false && o.ink !== false && !o.vertical) F.ring(at, { ...o, add: false, ink: false, color: inkOf(o.color || '#ffffff'), op: (o.op ?? .9) * .45 });
      const A = P3(at); if (!A) return null;
      const m = new THREE.Mesh(PLANE(), texMat(ringTex(), o.color || '#ffffff', o.add !== false, o.op ?? .9)); m.renderOrder = o.order ?? 7;
      if (!o.vertical) m.rotation.x = -Math.PI / 2; else m.rotation.y = o.face ?? 0;
      const y = o.y != null ? A.y + o.y : ground(A.x, A.z, A.y) + .06; m.position.set(A.x, o.vertical ? A.y : y, A.z);
      const r0 = o.r0 ?? .3, r1 = o.r1 ?? 3;
      return add(m, o.life ?? .5, (e, k) => { const r = r0 + (r1 - r0) * (o.linear ? k : ease(k)); m.scale.set(r * 2, r * 2, 1); m.material.opacity = (o.op ?? .9) * (o.hold ? fadeL(e, k, .1, .3) : (1 - k) ** 1.3); });
    },
    // ---- a pool of light on the ground
    pool(at, o = {}) {
      const A = P3(at); if (!A) return null;
      const m = new THREE.Mesh(PLANE(), texMat(discTex(), o.color || '#ffffff', o.add !== false, o.op ?? .5)); m.rotation.x = -Math.PI / 2; m.renderOrder = 5;
      m.position.set(A.x, ground(A.x, A.z, A.y) + .05, A.z); const r = o.r ?? 2; m.scale.set(r * 2, r * 2, 1);
      return add(m, o.life ?? 1, (e, k) => { if (o.follow) { const f = o.follow(); if (!f) return false; m.position.set(f.x, ground(f.x, f.z, f.y) + .05, f.z); } m.material.opacity = (o.op ?? .5) * fadeL(e, k, o.in ?? .15, o.out ?? .35) * (o.pulse ? .8 + .2 * Math.sin(e.t * o.pulse) : 1); });
    },
    // ---- a rune circle: kind, r, y (above ground), vertical (faces `face` yaw), spin, grow, follow
    sigil(at, o = {}) {
      const A = P3(at); if (!A) return null;
      if (o.add !== false && o.ink !== false && !o.vertical) F.sigil(at, { ...o, add: false, ink: false, color: inkOf(o.color || '#c8a0ff'), op: (o.op ?? .9) * .5, order: (o.order ?? 8) - 1 }); // (its lines read on sand)
      const m = new THREE.Mesh(PLANE(), texMat(sigilTex(o.kind || 'hex'), o.color || '#c8a0ff', o.add !== false, o.op ?? .9)); m.renderOrder = o.order ?? 8;
      const piv = new THREE.Group(); piv.add(m);
      if (o.vertical) { piv.rotation.y = o.face ?? 0; } else m.rotation.x = -Math.PI / 2;
      const place = (p) => piv.position.set(p.x, o.vertical || o.y != null ? p.y + (o.y ?? 0) : ground(p.x, p.z, p.y) + .07, p.z);
      place(A); const r = o.r ?? 1.5;
      return add(piv, o.life ?? 1, (e, k) => {
        if (o.follow) { const f = o.follow(); if (!f) return false; place(f); if (o.faceFn) piv.rotation.y = o.faceFn(); }
        const g0 = o.grow === false ? 1 : .4 + .6 * ease(Math.min(1, o.growRate ? k * o.growRate : e.t / Math.min(.35, (e.life || 1) / 4))); // (a lasting rune is whole within .35 s)
        m.scale.set(r * 2 * g0, r * 2 * g0, 1); m.rotation.z = (o.spin ?? .6) * e.t + (o.rot ?? 0);
        m.material.opacity = (o.op ?? .9) * fadeL(e, k, o.in ?? .12, o.out ?? .3) * (o.flicker ? .85 + .15 * Math.sin(e.t * 30) : 1);
      });
    },
    // ---- a beam: from/to points or getters; width, core colour, flow (scroll), life, wobble
    beam(from, to, o = {}) {
      if (o.add !== false && o.ink !== false) F.beam(from, to, { ...o, add: false, ink: false, core: null, color: inkOf(o.color || '#ffffff'), op: (o.op ?? .9) * .4, width: (o.width ?? .3) * 1.35 });
      const grp = new THREE.Group(), mats = [];
      for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(PLANE(), texMat(beamTex(), o.color || '#ffffff', o.add !== false, o.op ?? .9)); m.rotation.y = i * Math.PI / 2; grp.add(m); mats.push(m.material); m.renderOrder = o.order ?? 10; }
      if (o.core) { const m = new THREE.Mesh(PLANE(), texMat(beamTex(), o.core, true, .9)); m.rotation.y = Math.PI / 4; m.scale.x = .35; grp.add(m); mats.push(m.material); m.renderOrder = (o.order ?? 10) + 1; }
      const inner = new THREE.Group(); inner.add(grp); grp.rotation.x = Math.PI / 2; // (the plane's y axis now runs along z)
      const w = o.width ?? .3, up = V(0, 1, 0), dir = V();
      return add(inner, o.life ?? .4, (e, k) => {
        const A = P3(from), B = P3(to); if (!A || !B) return false;
        dir.set(B.x - A.x, B.y - A.y, B.z - A.z); const L = dir.length(); if (L < 1e-3) return;
        inner.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); inner.lookAt(B.x, B.y, B.z);
        const ww = w * (o.wobble ? 1 + Math.sin(e.t * o.wobble) * .18 : 1) * (o.grow ? Math.min(1, k / .15) : 1);
        grp.scale.set(ww, Math.max(.01, L * (o.extend ? Math.min(1, k / o.extend) : 1)), 1); grp.position.z = o.extend ? -L / 2 * (1 - Math.min(1, k / o.extend)) : 0;
        const a = (o.op ?? .9) * (o.hold ? fadeL(e, k, .06, .3) : 1 - k);
        mats.forEach((m) => { m.opacity = a; });
        void up;
      });
    },
    // ---- a bolt of lightning between two points (jagged crossed quads), re-forked `refork` times a second
    bolt(from, to, o = {}) {
      const segs = o.segs ?? 9, grp = new THREE.Group(), parts = [];
      for (let i = 0; i < segs; i++) { const g2 = new THREE.Group(); for (let j = 0; j < 2; j++) { const m = new THREE.Mesh(PLANE(), texMat(beamTex(), o.color || '#cfe4ff', true, 1)); m.rotation.y = j * Math.PI / 2; m.renderOrder = 14; g2.add(m); } const inner = new THREE.Group(); g2.rotation.x = Math.PI / 2; inner.add(g2); grp.add(inner); parts.push({ inner, g2 }); }
      const pts = []; let acc = 1;
      const shape = () => {
        const A = P3(from), B = P3(to); if (!A || !B) return false; pts.length = 0; const jag = o.jag ?? .35;
        for (let i = 0; i <= segs; i++) { const u = i / segs, j = i && i < segs ? jag * Math.sin(Math.PI * u) : 0; pts.push(V(A.x + (B.x - A.x) * u + rnd(-j, j), A.y + (B.y - A.y) * u + rnd(-j, j) * .6, A.z + (B.z - A.z) * u + rnd(-j, j))); }
        parts.forEach((q, i) => { const a = pts[i], b = pts[i + 1], L = a.distanceTo(b); q.inner.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); q.inner.lookAt(b); q.g2.scale.set((o.width ?? .22) * rnd(.7, 1.2), L * 1.15, 1); });
        return true;
      };
      return add(grp, o.life ?? .25, (e, k, dt) => {
        acc += dt * (o.refork ?? 20); if (acc >= 1) { acc = 0; if (!shape()) return false; }
        const a = (o.op ?? 1) * (k < .1 ? 1 : (1 - k) * (.75 + .25 * Math.random()));
        grp.traverse((m) => { if (m.material) m.material.opacity = a; });
      });
    },
    // ---- a camera-facing ribbon that follows getPos (a trail of the last `len` points), width tapering to the tail
    ribbon(getPos, o = {}) {
      const N = o.len ?? 24, posA = new Float32Array(N * 2 * 3), aA = new Float32Array(N * 2), uvA = new Float32Array(N * 2 * 2), idx = [];
      for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(posA, 3)); gg.setAttribute('uv', new THREE.BufferAttribute(uvA, 2)); gg.setIndex(idx); gg.userData.own = true;
      for (let i = 0; i < N; i++) { uvA[i * 4] = 0; uvA[i * 4 + 1] = i / (N - 1); uvA[i * 4 + 2] = 1; uvA[i * 4 + 3] = i / (N - 1); }
      const m = texMat(o.tex === 'soft' ? discTex() : beamTex(), o.color || '#ffffff', o.add !== false, o.op ?? .85); m.vertexColors = false;
      const mesh = new THREE.Mesh(gg, m); mesh.frustumCulled = false; mesh.renderOrder = o.order ?? 9;
      const hist = [], tmp = V(), side = V(), view = V(); let acc = 0;
      const colors = o.colors ? o.colors.map(col) : null; void aA;
      return add(mesh, o.life ?? 1, (e, k, dt) => {
        const p = getPos(e.t, k); acc += dt;
        if (p && (acc >= (o.every ?? .016) || !hist.length)) { acc = 0; hist.unshift(V(p.x, p.y, p.z)); if (hist.length > N) hist.length = N; }
        else if (!p && hist.length) hist.pop();
        if (!hist.length) return o.keep ? undefined : false;
        const camO = cam(); const cp = camO ? camO.position : V(0, 50, 0);
        for (let i = 0; i < N; i++) {
          const L = hist.length - 1, q = hist[Math.min(i, L)], q2 = hist[Math.min(i + 1, L)], q0 = hist[Math.min(Math.max(0, i - 1), L)]; // (a young trail holds fewer than N points: every index stays inside it)
          tmp.subVectors(q0, q2); if (tmp.lengthSq() < 1e-8) tmp.set(1, 0, 0); view.subVectors(cp, q); side.crossVectors(tmp, view).normalize();
          const u = i / (N - 1), w = (o.width ?? .3) * (o.taper === false ? 1 : (1 - u) ** (o.tail ?? 1)) * (o.pulse ? 1 + .25 * Math.sin(e.t * o.pulse - i * .5) : 1);
          posA.set([q.x + side.x * w, q.y + side.y * w, q.z + side.z * w], i * 6); posA.set([q.x - side.x * w, q.y - side.y * w, q.z - side.z * w], i * 6 + 3);
        }
        gg.attributes.position.needsUpdate = true; gg.computeBoundingSphere();
        m.opacity = (o.op ?? .85) * (o.hold ? fadeL(e, k, .05, .25) : 1 - k * k);
        if (colors) m.color.copy(colors[Math.floor(e.t * 6) % colors.length]);
      });
    },
    // ---- a rim-lit shell (sphere, dome): r, sy (squash), color, color2, mode (0 rim, 2 hex shimmer), follow, op
    shell(at, o = {}) {
      if (o.add !== false && o.ink !== false) F.shell(at, { ...o, add: false, ink: false, color: inkOf(o.color || '#a080ff'), color2: inkOf(o.color || '#a080ff'), op: (o.op ?? .9) * .4, r: (o.r ?? 1) * 1.02 });
      const A = P3(at); if (!A) return null;
      const m = new THREE.Mesh(o.dome ? DOME() : o.ico ? ICO() : SPHERE(), rimMat(o.color || '#a080ff', o.color2 || '#ffffff', o.mode ?? 0, o.add !== false)); m.renderOrder = o.order ?? 9;
      const r = o.r ?? 1, sy = o.sy ?? 1;
      const place = (p) => m.position.set(p.x, (o.dome ? ground(p.x, p.z, p.y) + .02 : p.y) + (o.y ?? 0), p.z);
      place(A);
      return add(m, o.life ?? 1, (e, k) => {
        if (o.follow) { const f = o.follow(); if (!f) return false; place(f); }
        const g0 = o.grow === false ? 1 : o.burst ? .2 + .8 * ease(k) : .7 + .3 * ease(Math.min(1, k * 5)); m.scale.set(r * g0 * (o.sx ?? 1), r * sy * g0, r * g0 * (o.sx ?? 1));
        m.material.uniforms.uT.value = e.t; m.material.uniforms.uO.value = (o.op ?? .9) * (o.burst ? (1 - k) ** 1.4 : fadeL(e, k, o.in ?? .1, o.out ?? .3)) * (o.flicker ? .85 + .15 * Math.sin(e.t * 25) : 1);
        if (o.spin) m.rotation.y += o.spin * .016;
      });
    },
    // ---- a pillar of light: r, h, color (rim), core (center), life, rise (grows up), follow
    pillar(at, o = {}) {
      if (o.add !== false && o.ink !== false) F.pillar(at, { ...o, add: false, ink: false, color: inkOf(o.color || '#ffd27a'), core: inkOf(o.color || '#ffd27a'), op: (o.op ?? 1) * .35, r: (o.r ?? .6) * 1.08 });
      const A = P3(at); if (!A) return null;
      const m = new THREE.Mesh(o.cone ? CONE() : CYL(), rimMat(o.color || '#ffd27a', o.core || '#ffffff', 1, o.add !== false)); m.renderOrder = o.order ?? 10;
      m.position.set(A.x, (o.y != null ? A.y + o.y : ground(A.x, A.z, A.y)), A.z); const r = o.r ?? .6, h = o.h ?? 6;
      return add(m, o.life ?? .8, (e, k) => {
        if (o.follow) { const f = o.follow(); if (!f) return false; m.position.set(f.x, ground(f.x, f.z, f.y), f.z); }
        const up = o.rise === false ? 1 : ease(Math.min(1, k / (o.riseT ?? .2))), nar = o.narrow ? 1 - .7 * Math.max(0, k - .5) * 2 : 1;
        m.scale.set(r * nar, h * up, r * nar); m.material.uniforms.uT.value = e.t; m.material.uniforms.uO.value = (o.op ?? 1) * fadeL(e, k, .05, o.out ?? .35);
        if (o.spin) m.rotation.y += o.spin * .016;
      });
    },
    // ---- a ground picture: kind, r, life, add (else normal blending), grow, op, rot
    decal(at, o = {}) {
      const A = P3(at); if (!A) return null;
      const m = new THREE.Mesh(PLANE(), texMat(decalTex(o.kind || 'scorch'), o.color || '#ffffff', !!o.add, o.op ?? .9)); m.rotation.x = -Math.PI / 2; m.rotation.z = o.rot ?? rnd(0, TAU); m.renderOrder = 4;
      m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2;
      m.position.set(A.x, ground(A.x, A.z, A.y) + .04, A.z); const r = o.r ?? 2;
      return add(m, o.life ?? 2.5, (e, k) => { const g0 = o.grow === false ? 1 : .5 + .5 * ease(Math.min(1, k * (o.growRate ?? 6))); m.scale.set(r * 2 * g0 * (o.sx ?? 1), r * 2 * g0, 1); m.material.opacity = (o.op ?? .9) * fadeL(e, k, .04, o.out ?? .4); });
    },
    // ---- standing crystals round a point (ice, obsidian): n, r (ring radius, 0 = clustered), h, w, color, color2, life, lean
    crystals(at, o = {}) {
      const A = P3(at); if (!A) return null; const grp = new THREE.Group(), n = Math.max(1, o.n ?? 6), mats = [], R0 = o.r ?? 1;
      for (let i = 0; i < n; i++) {
        const mm = rimMat(o.color || '#9fe8ff', o.color2 || '#ffffff', 0, o.add !== false), m = new THREE.Mesh(OCTA(), mm); mats.push(mm); m.renderOrder = 9;
        const a = i / n * TAU + rnd(-.2, .2), rr = R0 * (o.ring ? 1 : Math.sqrt(rnd(.05, 1))), hh = (o.h ?? 1) * rnd(.6, 1.1), ww = (o.w ?? .22) * rnd(.7, 1.2);
        m.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); m.scale.set(ww, hh, ww); m.rotation.set((o.lean ?? .3) * Math.sin(a) * rnd(.4, 1), rnd(0, TAU), (o.lean ?? .3) * -Math.cos(a) * rnd(.4, 1)); m.userData.h = hh; grp.add(m);
      }
      grp.position.set(A.x, ground(A.x, A.z, A.y), A.z);
      return add(grp, o.life ?? 1.2, (e, k) => {
        const up = ease(Math.min(1, k / (o.riseT ?? .12))), sink = o.shatter && k > .8 ? 1 + (k - .8) * 3 : 1;
        grp.children.forEach((m) => { m.position.y = m.userData.h * (up - 1) * .9; m.scale.y = m.userData.h * up / sink; });
        const a = (o.op ?? .9) * fadeL(e, k, .05, .25); mats.forEach((mm) => { mm.uniforms.uO.value = a; });
      });
    },
    // ---- a text glyph sprite (♪, an eye, a numeral): rises and fades
    glyph(at, ch, o = {}) {
      const A = P3(at); if (!A) return null;
      const s = spriteOf(glyphTex(ch), o.color || '#ffe08a', o.add !== false, o.op ?? 1); s.renderOrder = 15; const sz = o.size ?? .45; s.scale.set(sz, sz, 1); s.position.set(A.x, A.y, A.z);
      const vx = o.vx ?? rnd(-.2, .2), vz = o.vz ?? rnd(-.2, .2);
      return add(s, o.life ?? 1.2, (e, k) => { if (o.follow) { const f = o.follow(); if (!f) return false; s.position.set(f.x + vx * e.t, f.y + (o.rise ?? .8) * e.t, f.z + vz * e.t); } else s.position.set(A.x + vx * e.t, A.y + (o.rise ?? .8) * e.t, A.z + vz * e.t); s.material.opacity = (o.op ?? 1) * fadeL(e, k, .15, .4); });
    },
    // ---- a curtain of light standing on the ground (a wall): w, h, face (yaw), color, life, follow
    curtain(at, o = {}) {
      const A = P3(at); if (!A) return null; const grp = new THREE.Group(), mats = [];
      for (const [col2, op2, sc] of [[o.color || '#ffd76a', 1, 1], [o.core || '#ffffff', .5, .55]]) { const m = new THREE.Mesh(PLANE(), texMat(curtainTex(), col2, o.add !== false, op2)); m.position.y = .5 * sc; m.scale.set(1, sc, 1); m.renderOrder = o.order ?? 10; grp.add(m); mats.push([m.material, op2]); }
      const piv = new THREE.Group(); piv.add(grp); piv.position.set(A.x, ground(A.x, A.z, A.y), A.z); piv.rotation.y = o.face ?? 0;
      const w = o.w ?? 4, h = o.h ?? 2.5;
      return add(piv, o.life ?? 1, (e, k) => {
        const up = ease(Math.min(1, k / (o.riseT ?? .1))); grp.scale.set(w, h * up, 1);
        const a = (o.op ?? .85) * fadeL(e, k, .05, o.out ?? .25) * (o.flicker ? .85 + .15 * Math.sin(e.t * 17) : 1); mats.forEach(([m, k2]) => { m.opacity = a * k2; });
      });
    },
    // ---- a moving glowing core (a projectile body): returns the kit entry (entry.obj is moved by runStd)
    orb(at, o = {}) {
      const A = P3(at); const grp = new THREE.Group();
      const halo = spriteOf(softTexture(), o.color || '#ffffff', true, .8), heart = spriteOf(softTexture(), o.core || '#ffffff', true, 1);
      halo.scale.setScalar((o.size ?? .3) * 3); heart.scale.setScalar((o.size ?? .3) * 1.1); grp.add(halo, heart);
      if (o.tongue) { const t = spriteOf(tongueTex(), o.color, true, .8); t.scale.set((o.size ?? .3) * 2, (o.size ?? .3) * 4, 1); grp.add(t); grp.userData.tongue = t; }
      if (A) grp.position.set(A.x, A.y, A.z);
      return add(grp, o.life ?? 3, (e, k) => { const w = 1 + Math.sin(e.t * (o.pulse ?? 20)) * .1; halo.scale.setScalar((o.size ?? .3) * 3 * w); o.upd?.(e, k, grp); });
    },
  };
  F.linger = linger ? F : null;
  return F;
}
// the same pieces for a lasting effect (unowned: it outlives the cast's pose and ends on its own clock)
export const lingerFor = (c, rec) => fxFor(c, rec, { linger: true });

// ---------------------------------------------------------------------------------------------------------- helpers
export const hand = (p, side = 1, up = 1.25) => ({ x: p.pos.x + Math.sin(p.facing) * .45 + Math.cos(p.facing) * .22 * side, y: p.pos.y + up, z: p.pos.z + Math.cos(p.facing) * .45 - Math.sin(p.facing) * .22 * side });
export const chest = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.7) * k, z: e.pos.z });
export const feet = (e) => ({ x: e.pos.x, y: e.pos.y, z: e.pos.z });
export const ahead = (p, d, y = 0) => ({ x: p.pos.x + Math.sin(p.facing) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(p.facing) * d });
export const over = (q, y) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });
export const live = (e, k = .6) => () => (e && !e.dead ? chest(e, k) : null);
