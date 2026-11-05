// SKILLS V2, package A (the archer): the effects engine every archer skill draws with (Roy 05.11: "soft and refined, no cube
// or square particles"; IDENTITY.md: "precise, airy, silver and sky, feathered trails"). Everything here is cheap to draw:
//   motes     ONE instanced mesh per blend mode (additive light, normal-blended feathers / dust / haze), so the whole archer
//             pack is two draw calls of particles however many skills are flying. Each mote is a camera-facing soft disc
//             (smooth falloff, an optional white-hot heart), optionally STRETCHED along its velocity into a streak: wind lines,
//             string snaps, beams and constellation lines are motes too. Never a cube, never a square sprite.
//   rings     a soft annulus on a plane (ground rings, shock fronts, reticles with ticks, moon discs, telegraph fills):
//             one draw each, a handful per cast at most
//   arrows    the game's own arrow (online/jobmodels.js arrowMesh, the bow's nocked arrow) merged into ONE mesh per look
//             (vertex colours), cloned per shot: one draw an arrow, userData.kind 'arrow' (tests find them as for the jobs)
//   flights   an arrow along a path (straight, arced, curving, homing) with its feathered trail: a bright streak core and
//             small fluttering feather flakes shed behind it
// Budgets (brief 11; catalog vfx_spec.particles): each cast owns a Budget, its max = the record's particles.max (reduced on a
// low graphics tier); a spawn past it is refused, never queued. No real lights (PERF.maxLights 0): light is additive colour.
import * as THREE from '../../../three.module.min.js';
import { arrowMesh } from '../../../online/jobmodels.js';
import { fxLow } from '../../../pxfx.js';

const TAU = Math.PI * 2;
export const STATS = { spawned: 0, refused: 0, peak: 0, arrows: 0, rings: 0, ents: 0, ribbons: 0 };
const COL = new Map();
export function rgb(hex) { let c = COL.get(hex); if (!c) { const t = new THREE.Color(hex); c = [t.r, t.g, t.b]; COL.set(hex, c); } return c; }
export const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------------------------------------ motes (instanced soft discs)
const VS = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSz; attribute vec3 iVel;
uniform float uPx; // (the size of one screen pixel at 1 m: a mote is never drawn under 4 pixels, its light spread thinner instead)
varying vec4 vC; varying vec2 vU; varying float vH;
void main() {
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float s = max(iSz.x, 4.0 * uPx * max(.1, -mv.z));
  vec2 d = (modelViewMatrix * vec4(iVel, 0.0)).xy; float L = length(d);
  vec2 ax = L > 1e-5 ? d / L : vec2(1.0, 0.0); vec2 ay = vec2(-ax.y, ax.x);
  mv.xy += ax * position.x * (s + 2.0 * L) + ay * position.y * s; // (iVel: half the streak, centre to end)
  gl_Position = projectionMatrix * mv; vC = iCol; vC.a *= clamp(sqrt(iSz.x / s), .45, 1.0); vU = position.xy * 2.0; vH = iSz.y;
}`;
const FS = `
uniform float uGlow;
varying vec4 vC; varying vec2 vU; varying float vH;
void main() {
  float r = length(vU); if (r >= 1.0) discard;
  float a = 1.0 - r; a = a * a * (3.0 - 2.0 * a);
  vec3 c = mix(vC.rgb, vec3(1.0), vH * smoothstep(0.6, 0.0, r));
  float A = vC.a * a;
  gl_FragColor = uGlow > .5 ? vec4(c * A, A * .86) : vec4(c, A); // (light: premultiplied, over a background dimmed under it)
}`;
// light that reads on the bright daylight ground as well as at night: premultiplied colour added over the background, which is
// dimmed a little under it (an additive blend alone washes out to white on the sand)
const GLOW = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const PX = { value: .004 }; // (uPx, shared by both pools: ArcherFx.update)
class Pool {
  constructor(n, additive) {
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.getAttribute('position'));
    this.P = new Float32Array(n * 3); this.C = new Float32Array(n * 4); this.S = new Float32Array(n * 2); this.V = new Float32Array(n * 3);
    const at = (a, k) => { const x = new THREE.InstancedBufferAttribute(a, k); x.setUsage(THREE.DynamicDrawUsage); return x; };
    geo.setAttribute('iPos', (this.aP = at(this.P, 3))); geo.setAttribute('iCol', (this.aC = at(this.C, 4))); geo.setAttribute('iSz', (this.aS = at(this.S, 2))); geo.setAttribute('iVel', (this.aV = at(this.V, 3)));
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ uniforms: { uPx: PX, uGlow: { value: additive ? 1 : 0 } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest: true, fog: false,
      ...(additive ? GLOW : { blending: THREE.NormalBlending }) });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 24 : 23;
    this.mesh.userData.arc = 'motes'; this.mesh.userData.noOutline = true; this.mesh.name = additive ? 'archerMotesAdd' : 'archerMotes';
    this.n = n; this.list = [];
  }
}
// one mote: o = { v: [vx, vy, vz], life, size, size1, color, color1, alpha, drag, grav, stretch (s of velocity), hot, fn(p, dt, k) }
// the game's own look (render.js post: few colour levels, dithered, bright daylight ground) eats pale light: an additive mote
// is drawn larger than its spec (SIZE_ADD) and its colour pushed away from white (SAT_ADD), its white kept for the hot core
export const shade = (hex, k) => { const c = sat(rgb(hex), SAT_ADD); return '#' + c.map((x) => Math.round(x * k * 255).toString(16).padStart(2, '0')).join(''); };
const SIZE_ADD = 1.85, SIZE_NORM = 1.3, SAT_ADD = 1.7;
// (a pale tint keeps its hue but gets depth: saturation up to .75 at most .7 lightness; the white comes back in the hot core)
const _h = new THREE.Color(), _hsl = {}, SATC = new Map();
const sat = (c, k) => {
  const key = c.join() + k; let o = SATC.get(key); if (o) return o;
  _h.setRGB(c[0], c[1], c[2]); _h.getHSL(_hsl);
  if (_hsl.s > .04) _h.setHSL(_hsl.h, Math.min(1, Math.max(_hsl.s, .88) * (k / SAT_ADD)), Math.min(_hsl.l, .58)); // (pass 2b: deeper still, so the class gold never sinks into sunlit sand)
  o = [_h.r, _h.g, _h.b]; SATC.set(key, o); return o;
};
function makeMote(pos, o) {
  const add = o.add !== false, K = add ? SIZE_ADD : SIZE_NORM;
  const c = add ? sat(rgb(o.color || '#ffffff'), SAT_ADD) : rgb(o.color || '#ffffff'), c1 = o.color1 ? (add ? sat(rgb(o.color1), SAT_ADD) : rgb(o.color1)) : null, v = o.v || [0, 0, 0];
  return { x: pos.x, y: pos.y, z: pos.z, vx: v[0], vy: v[1], vz: v[2], t: 0, life: o.life ?? .5, s0: (o.size ?? .2) * K, s1: (o.size1 ?? (o.size ?? .2) * .4) * K,
    r: c[0], g: c[1], b: c[2], c1, a: o.alpha ?? 1, drag: o.drag ?? 1.5, grav: o.grav ?? 0, str: o.stretch ?? 0, hot: o.hot ?? .5, fn: o.fn || null,
    sx: o.sv ? o.sv[0] : 0, sy: o.sv ? o.sv[1] : 0, sz: o.sv ? o.sv[2] : 0, fin: o.fadeIn ?? .08, hold: o.hold || 0, flut: o.flutter || 0, ph: Math.random() * TAU, owner: null };
}

// ------------------------------------------------------------------------------------------------ rings (soft annulus)
const RING_FS = `
uniform vec3 uC; uniform float uGlow; uniform float uA, uIn, uSoft, uFill, uDash, uRot, uDuty; varying vec2 vU;
void main() {
  float r = length(vU); if (r >= 1.0) discard;
  float band = smoothstep(uIn - uSoft, uIn, r) * (1.0 - smoothstep(1.0 - uSoft, 1.0, r));
  float fill = uFill * smoothstep(1.0, 0.0, r) * 0.6;
  float a = max(band, fill);
  if (uDash > 0.5) { float ang = atan(vU.y, vU.x) + uRot; float f = fract(ang / 6.2831853 * uDash); a *= smoothstep(0.0, 0.06, f) * (1.0 - smoothstep(uDuty - 0.06, uDuty, f)); }
  gl_FragColor = uGlow > .5 ? vec4(mix(uC, vec3(1.0), band * 0.35) * a * uA, a * uA * .82) : vec4(mix(uC, vec3(1.0), band * 0.35), a * uA);
}`;
const RING_VS = 'varying vec2 vU; void main() { vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
let RING_GEO = null;
const ringGeo = () => RING_GEO || (RING_GEO = new THREE.PlaneGeometry(2, 2));

// ------------------------------------------------------------------------------------------------ ribbons (a trail of light)
// one camera-facing strip through a moving point's recent path: soft across, fading toward the tail, a white-hot spine at the
// head. One mesh and one draw per trail, no particles: the bold readable line every arrow and every move leaves (pass 2)
const RIB_VS = 'attribute float aS; attribute float aU; varying float vS; varying float vU; void main() { vS = aS; vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const RIB_FS = `uniform vec3 uC; uniform float uA, uHot; varying float vS; varying float vU;
void main() {
  float d = abs(vS) / .7; if (d > 1.0) discard;
  float e = 1.0 - smoothstep(.55, 1.0, d);
  float a = e * pow(vU, 1.15) * uA;
  vec3 c = mix(uC, vec3(1.0), (1.0 - smoothstep(.12, .42, d)) * vU * uHot);
  gl_FragColor = vec4(c * a, a * .94);
}`; // (pass 2b: a solid coloured band with a white-hot spine, inside the dark outline below)
const RIB_DARK = `uniform vec3 uC; uniform float uA; varying float vS; varying float vU;
void main() { float e = 1.0 - smoothstep(.72, 1.0, abs(vS)); gl_FragColor = vec4(uC, e * pow(vU, .9) * uA); }`; // (its outline: a dark band a little wider than the light, so it reads on bright sand and at night)
const RIB_N = 28;
let RIB_IDX = null, RIB_S = null;
function ribIndex() {
  if (RIB_IDX) return RIB_IDX;
  const I = []; for (let i = 0; i < RIB_N - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  RIB_IDX = I; RIB_S = new Float32Array(RIB_N * 2); for (let i = 0; i < RIB_N; i++) { RIB_S[i * 2] = -1; RIB_S[i * 2 + 1] = 1; }
  return I;
}

// ------------------------------------------------------------------------------------------------ arrows (one mesh each)
export const LOOKS = {
  plain: { shaft: '#c8a878', head: '#e8e8f0', fl: '#f4f0e6' },
  gold: { shaft: '#e8c070', head: '#fff6d8', fl: '#fff2c8', glow: '#ffe6a0' },
  silver: { shaft: '#dfe8ff', head: '#ffffff', fl: '#c8d8ff', glow: '#e8f0ff' },
  sky: { shaft: '#cfe6ff', head: '#ffffff', fl: '#9fd0ff', glow: '#d8ecff' },
  ochre: { shaft: '#d8a860', head: '#f0e0c0', fl: '#f6ead0' },
  iron: { shaft: '#8a7a68', head: '#5a5a66', fl: '#e8e0d0' },
  ember: { shaft: '#c87840', head: '#ffd090', fl: '#ffb070', glow: '#ff9a50' },
  blood: { shaft: '#b8a078', head: '#d8d8e0', fl: '#c84848' },
  moon: { shaft: '#e8f0ff', head: '#ffffff', fl: '#b8ccff', glow: '#dfe8ff' },
  sun: { shaft: '#ffd860', head: '#ffffff', fl: '#ffe8a0', glow: '#fff0b0' },
  bolt: { shaft: '#b87a50', head: '#e0f0ff', fl: '#9fc8ff', glow: '#cfe8ff' },
  rift: { shaft: '#5a3a7a', head: '#e8d8ff', fl: '#a080d8', glow: '#c8a0ff' },
  plague: { shaft: '#8a8a40', head: '#e0e890', fl: '#c8d870', glow: '#e8f090' },
  star: { shaft: '#e8f0ff', head: '#ffffff', fl: '#9fc8ff', glow: '#e0ecff' },
  brass: { shaft: '#c89a48', head: '#ffe0a0', fl: '#f0d8a0', glow: '#ffd890' },
  glass: { shaft: '#e0c890', head: '#fff4c0', fl: '#f8ecc8', glow: '#ffe8b0' },
  laurel: { shaft: '#c8e070', head: '#fff2c0', fl: '#7aaa48', glow: '#e8ff9a' },
};
// each arrow's trail colour (pass 2b): saturated and distinct per look, so two skills never leave the same line
export const TRAIL = { plain: '#f0f0ff', gold: '#ffa818', silver: '#8fb4ff', sky: '#2ab0ff', ochre: '#ff7a28', iron: '#7a92c0', ember: '#ff4a10', blood: '#e8203a',
  moon: '#5a8cff', sun: '#ffbe00', bolt: '#30d8ff', rift: '#d040ff', plague: '#7ad020', star: '#8a6cff', brass: '#e09820', glass: '#20d8c8', laurel: '#3cc040' };
const ARROWS = new Map();
const _m = new THREE.Matrix4();
function bakeArrow(key) {
  if (ARROWS.has(key)) return ARROWS.get(key);
  const src = arrowMesh(LOOKS[key] || LOOKS.plain); src.updateMatrixWorld(true);
  const pos = [], col = [];
  src.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    let gg = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    _m.copy(o.matrixWorld); gg.applyMatrix4(_m);
    const P = gg.attributes.position, mc = o.material?.color || new THREE.Color('#ffffff'), em = o.material?.emissive;
    const c = mc.clone(); if (em && (em.r + em.g + em.b) > .05) c.add(em);
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); col.push(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b)); }
    gg.dispose();
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.userData.cached = true;
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }); mat.userData.shared = true;
  const out = { geo, mat }; ARROWS.set(key, out); return out;
}
// the arrow's own frame: +z the head, the nock 0.59 behind its origin (jobmodels.js arrowMesh)
export function makeArrow(look = 'plain', scale = 1) {
  const A = bakeArrow(LOOKS[look] ? look : 'plain'), m = new THREE.Mesh(A.geo, A.mat);
  m.userData.kind = 'arrow'; m.userData.arc = 'arrow'; m.scale.setScalar(scale); m.castShadow = false;
  STATS.arrows++; return m;
}

// ------------------------------------------------------------------------------------------------ the world
// one per game (per scene): updated after the skill core every frame (index.js wraps skillFx.update)
export class ArcherFx {
  constructor(g) { this.g = g; this.ents = []; this.scene = null; this.add = new Pool(1200, true); this.norm = new Pool(520, false); this.bind(); }
  bind() {
    const S = this.g.scene; if (!S || S === this.scene) return;
    this.scene = S; S.add(this.add.mesh); S.add(this.norm.mesh);
  }
  // a cast's budget: its live motes may never pass max (catalog vfx_spec.particles; reduced on a low tier)
  budget(rec, mul = 1) {
    const P = rec?.vfx_spec?.particles || {}, max = Math.max(4, Math.round((fxLow() ? P.reduced || 10 : P.max || 24) * mul));
    return { max, live: 0, peak: 0, made: 0, refused: 0 };
  }
  // ---------------------------------------------------------------- motes
  mote(B, pos, o = {}) {
    if (B && B.live >= B.max) { B.refused++; STATS.refused++; return null; }
    const pool = o.add === false ? this.norm : this.add;
    if (pool.list.length >= pool.n) { STATS.refused++; return null; }
    const p = makeMote(pos, o); p.owner = B; pool.list.push(p);
    if (B) { B.live++; B.made++; B.peak = Math.max(B.peak, B.live); }
    STATS.spawned++; return p;
  }
  // a burst of n motes round pos: o = { speed, up, spread, dir:[x,y,z] (a cone about it), colors, size, life, grav, drag, stretch, hot, add }
  burst(B, pos, n, o = {}) {
    const cols = o.colors || [o.color || '#ffffff'], out = [];
    for (let i = 0; i < n; i++) {
      let vx, vy, vz; const sp = (o.speed ?? 3) * (.45 + Math.random() * .8);
      if (o.dir) { const d = o.dir, s = o.spread ?? .6; vx = d[0] + (Math.random() - .5) * s * 2; vy = d[1] + (Math.random() - .5) * s * 2; vz = d[2] + (Math.random() - .5) * s * 2; const l = Math.hypot(vx, vy, vz) || 1; vx *= sp / l; vy *= sp / l; vz *= sp / l; }
      else { const a = Math.random() * TAU, e = (Math.random() - .5) * Math.PI * (o.flat ? .25 : .9); vx = Math.cos(e) * Math.sin(a) * sp; vz = Math.cos(e) * Math.cos(a) * sp; vy = Math.sin(e) * sp + (o.up ?? 0) * sp; }
      const p = this.mote(B, pos, { v: [vx, vy, vz], life: (o.life ?? .45) * (.7 + Math.random() * .6), size: (o.size ?? .14) * (.7 + Math.random() * .6), size1: o.size1, color: cols[i % cols.length], color1: o.color1,
        alpha: o.alpha ?? 1, drag: o.drag ?? 2.4, grav: o.grav ?? 0, stretch: o.stretch ?? 0, hot: o.hot ?? .5, add: o.add, flutter: o.flutter, hold: o.hold });
      if (p) out.push(p); else break;
    }
    return out;
  }
  // a soft light at a point (an impact's bloom, a muzzle flash at the bow)
  glow(B, pos, color, size = .8, life = .22, hot = .8) {
    if (size >= .5) this.mote(B, pos, { add: false, color: shade(color, .3), size: size * .95, size1: size * 1.15, life: life * 1.1, hot: 0, alpha: .32, drag: 0, fadeIn: .02 }); // (a dark halo under a big flash: it reads on bright sand as well as at night)
    return this.mote(B, pos, { color, size, size1: size * 1.25, life, hot, alpha: .95, drag: 0, fadeIn: .02 });
  }
  // feather flakes: small pale streaks that flutter and drift down (the archer's signature trail and impact)
  feathers(B, pos, n, o = {}) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = (o.speed ?? 1.2) * (.4 + Math.random());
      const p = this.mote(B, pos, { add: false, color: (o.colors || ['#f6f2ea', '#dfe8ff'])[i % (o.colors?.length || 2)], v: [Math.sin(a) * sp + (o.dir?.[0] || 0), (o.up ?? .8) * sp, Math.cos(a) * sp + (o.dir?.[2] || 0)],
        life: (o.life ?? 1) * (.7 + Math.random() * .5), size: (o.size ?? .07) * (.8 + Math.random() * .5), size1: (o.size ?? .07) * .8, drag: 2.2, grav: -(o.fall ?? 1.1), alpha: o.alpha ?? .9, hot: 0, flutter: 1, fadeIn: .05 });
      if (p) out.push(p); else break;
    }
    return out;
  }
  // a line of stretched motes from a to b (a beam's body, a constellation's line, a wind line, a cord): live for `life`
  streak(B, a, b, o = {}) {
    const n = o.n ?? Math.max(2, Math.min(18, Math.round(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / (o.step ?? .6)))), out = [];
    const dx = (b.x - a.x) / n, dy = (b.y - a.y) / n, dz = (b.z - a.z) / n, L = o.len ?? 1;
    for (let i = 0; i < n; i++) {
      const u = (i + .5) / n, p = this.mote(B, { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u }, { color: o.color || '#ffffff', size: o.size ?? .06, size1: o.size1 ?? o.size ?? .06, life: (o.life ?? .3) * (o.jitter ? .7 + Math.random() * .5 : 1),
        sv: [dx * .5 * L, dy * .5 * L, dz * .5 * L], stretch: 0, drag: 0, alpha: o.alpha ?? .9, hot: o.hot ?? .4, fadeIn: o.fadeIn ?? .05, hold: o.hold, add: o.add, fn: o.fn ? (q, dt, k) => o.fn(q, dt, k, u, i) : null });
      if (p) out.push(p); else break;
    }
    return out;
  }
  // ---------------------------------------------------------------- rings
  // o = { color, r0, r1, life, thick (0..1 of the radius), soft, fill, dash (count), duty, spin, y, up:[x,y,z] (its normal), at: fn -> pos (follow), alpha, grow 'out'|'in'|fn(k) }
  ring(pos, o = {}) {
    const c = o.normal ? rgb(o.color || '#ffffff') : sat(rgb(o.color || '#ffffff'), SAT_ADD);
    const mat = new THREE.ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      ...(o.normal ? { blending: THREE.NormalBlending } : GLOW),
      uniforms: { uGlow: { value: o.normal ? 0 : 1 }, uC: { value: new THREE.Vector3(c[0], c[1], c[2]) }, uA: { value: 0 }, uIn: { value: 1 - Math.max(o.thick ?? .12, Math.min(.7, .09 / Math.max(.1, o.r1 ?? 2))) }, uSoft: { value: o.soft ?? .06 }, uFill: { value: o.fill ?? 0 }, uDash: { value: o.dash || 0 }, uRot: { value: 0 }, uDuty: { value: o.duty ?? .55 } } });
    const m = new THREE.Mesh(ringGeo(), mat); m.userData.arc = 'ring'; m.userData.noOutline = true; m.renderOrder = o.order ?? 7; m.frustumCulled = false;
    const up = o.up || [0, 1, 0];
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(up[0], up[1], up[2]).normalize());
    const place = (P) => { const g = this.g, y = o.y != null ? (o.abs ? o.y : (P.y ?? 0) + o.y) : (g.world?.ground?.(P.x, P.z) ?? P.y ?? 0) + .06; m.position.set(P.x, y, P.z); };
    place(pos); this.scene?.add(m); STATS.rings++;
    const r0 = o.r0 ?? .3, r1 = o.r1 ?? 2, life = o.life ?? .5;
    return this.ent(life, (e, k, dt) => {
      if (o.at) { const P = o.at(); if (!P) return false; place(P); }
      const q = typeof o.grow === 'function' ? o.grow(k) : o.grow === 'in' ? 1 - ease(k) : o.grow === 'hold' ? ease(Math.min(1, k * 5)) : 1 - (1 - k) ** 2.2;
      const r = r0 + (r1 - r0) * q; m.scale.set(r, r, 1);
      const fi = o.fadeIn ?? .08, fo = o.fadeOut ?? .35;
      mat.uniforms.uA.value = (o.alpha ?? .9) * Math.min(1, k / fi) * (k > 1 - fo ? (1 - k) / fo : 1) * (o.pulse ? .75 + .25 * Math.sin(e.t * o.pulse) : 1);
      mat.uniforms.uRot.value += (o.spin || 0) * dt;
      o.upd?.(m, k, e);
    }, () => { m.removeFromParent(); mat.dispose(); }, m, o.cast);
  }
  // ---------------------------------------------------------------- entities (anything with its own clock)
  ent(life, upd, dispose, obj = null, cast = null) {
    const e = { t: 0, life, upd, dispose, obj, cast, dead: false, kill: () => { if (!e.dead) { e.dead = true; try { dispose?.(); } catch { /* gone */ } } } };
    this.ents.push(e); STATS.ents++; return e;
  }
  // an arrow placed in the world for `life` s, moved by upd(m, k, e) (return false to end)
  arrowEnt(look, life, upd, o = {}) {
    const m = makeArrow(look, o.scale ?? 1); if (o.pos) m.position.set(o.pos.x, o.pos.y, o.pos.z);
    this.scene?.add(m);
    return this.ent(life, (e, k, dt) => upd(m, k, e, dt), () => m.removeFromParent(), m, o.cast);
  }
  // a ribbon of light behind getPos() (null: the source is gone, the ribbon runs out): o = { color, width (m), len (s of path it
  // keeps), hot (white spine), alpha, taper, dur (s at most), cast }
  ribbon(getPos, o = {}) {
    ribIndex();
    const c = sat(rgb(o.color || '#e8f0ff'), SAT_ADD), geo = new THREE.BufferGeometry(), P = new Float32Array(RIB_N * 6), U = new Float32Array(RIB_N * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aU', new THREE.BufferAttribute(U, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aS', new THREE.BufferAttribute(RIB_S, 1)); geo.setIndex(RIB_IDX); geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({ vertexShader: RIB_VS, fragmentShader: RIB_FS, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, ...GLOW,
      uniforms: { uC: { value: new THREE.Vector3(c[0], c[1], c[2]) }, uA: { value: o.alpha ?? .95 }, uHot: { value: o.hot ?? .4 } } });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 22; m.userData.arc = 'ribbon'; m.userData.noOutline = true; this.scene?.add(m); STATS.ribbons = (STATS.ribbons || 0) + 1;
    const dmat = new THREE.ShaderMaterial({ vertexShader: RIB_VS, fragmentShader: RIB_DARK, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Vector3(c[0] * .22, c[1] * .22, c[2] * .26) }, uA: { value: (o.alpha ?? .95) * (o.under ?? .8) } } });
    const dm = new THREE.Mesh(geo, dmat); dm.frustumCulled = false; dm.renderOrder = 21; dm.userData.noOutline = true; this.scene?.add(dm); // (its shadow: a dark band under the light, so it reads on any ground)
    const pts = [], len = o.len ?? .3, W = o.width ?? .3, tp = o.taper ?? .75; let gone = false, T = 0;
    const cam = () => this.g.R?.camera?.position;
    return this.ent(o.dur ?? 8, (e, k, dt) => {
      T += dt;
      if (!gone) { const Q = getPos(); if (!Q) { if (pts.length || T > .8) gone = true; } else { const h = pts[0], h1 = pts[1]; if (!h1 || Math.hypot(Q.x - h1.x, Q.y - h1.y, Q.z - h1.z) > .06) pts.unshift({ x: Q.x, y: Q.y, z: Q.z, t: T }); else { h.x = Q.x; h.y = Q.y; h.z = Q.z; h.t = T; } } }
      while (pts.length && (T - pts[pts.length - 1].t > len || pts.length > RIB_N)) pts.pop();
      if (gone && pts.length < 2) return false;
      const n = pts.length, C = cam(); if (n < 2 || !C) { geo.setDrawRange(0, 0); return; }
      for (let i = 0; i < n; i++) {
        const q = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; const vx = C.x - q.x, vy = C.y - q.y, vz = C.z - q.z;
        let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx; const L = Math.hypot(sx, sy, sz) || 1;
        const u = Math.max(0, 1 - (T - q.t) / len), w = W * .5 * (1 - tp + tp * u) / L; sx *= w; sy *= w; sz *= w;
        const j = i * 6; P[j] = q.x - sx; P[j + 1] = q.y - sy; P[j + 2] = q.z - sz; P[j + 3] = q.x + sx; P[j + 4] = q.y + sy; P[j + 5] = q.z + sz;
        U[i * 2] = U[i * 2 + 1] = u;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.aU.needsUpdate = true; geo.setDrawRange(0, (n - 1) * 6);
    }, () => { m.removeFromParent(); dm.removeFromParent(); geo.dispose(); mat.dispose(); dmat.dispose(); }, m, o.cast);
  }
  // a feathered trail behind a moving point: o = { color, core (streak colour), feathers (flakes a second), size, every }
  trail(B, getPos, life, o = {}) {
    let acc = 0, accF = 0, last = null;
    const rib = o.ribbon === false ? null : this.ribbon(getPos, { color: o.color, width: o.width ?? Math.max(.34, (o.size ?? .05) * 7), len: o.len ?? Math.max(.16, (o.life ?? .22) * 1.1), dur: life + 1, cast: o.cast, hot: o.hot });
    return this.ent(life, (e, k, dt) => {
      const P = getPos(); if (!P) return o.keep || (!last && e.t < .8) ? true : false; // (an arrow not shown yet, a delayed one: wait for it)
      if (last) {
        const vx = (P.x - last.x) / Math.max(dt, 1e-3), vy = (P.y - last.y) / Math.max(dt, 1e-3), vz = (P.z - last.z) / Math.max(dt, 1e-3), sp = Math.hypot(vx, vy, vz);
        acc += dt; accF += dt;
        const every = o.every ?? .022;
        while (!rib && acc >= every) { // (no ribbon: the old streak of motes)
          acc -= every; const u = acc / Math.max(dt, 1e-3);
          const at = { x: P.x - vx * acc, y: P.y - vy * acc, z: P.z - vz * acc };
          this.mote(B, at, { color: o.color || '#e8f0ff', size: (o.size ?? .05) * 1.5, size1: .015, life: (o.life ?? .22) * 1.2, hold: .5, sv: sp > .1 ? [-vx * every * .62, -vy * every * .62, -vz * every * .62] : null, drag: 0, alpha: o.alpha ?? .9, hot: .55, fadeIn: .01 }); // (each streak reaches the next: one unbroken line of light)
          void u;
        }
        if (o.head !== 0 && sp > 2) this.mote(B, P, { color: o.color || '#e8f0ff', size: o.head ?? .34, size1: (o.head ?? .34) * .6, life: .05, hot: .85, alpha: .9, drag: 0, fadeIn: .01 }); // (a soft light riding the arrowhead)
        if (o.feathers && accF >= 1 / o.feathers && sp > 1) {
          accF = 0; const s = (Math.random() - .5) * .5;
          this.mote(B, { x: P.x - vx * .02, y: P.y - vy * .02, z: P.z - vz * .02 }, { add: false, color: o.flake || '#f4f0e8', size: o.fsize ?? .055, size1: .04, life: o.flife ?? .7,
            v: [vz * s * .06 + (Math.random() - .5) * .6, .3 + Math.random() * .4, -vx * s * .06 + (Math.random() - .5) * .6], drag: 2.6, grav: -.9, alpha: .85, hot: 0, flutter: 1 });
        }
      }
      last = { x: P.x, y: P.y, z: P.z };
    }, null, null, o.cast);
  }
  // an arrow flying along path(k) -> {x,y,z} (k 0..1) in T s, its head along the path, a feathered trail behind it;
  // o = { look, scale, trail: {...trail o}, onLand(pos), stay (s stuck where it ended), sink (m it sinks while stuck), delay, cast }
  flight(B, path, T, o = {}) {
    const m = makeArrow(o.look, o.scale ?? 1); m.visible = false; this.scene?.add(m);
    const D = o.delay || 0, stay = o.stay ?? .35; let landed = null, tr = null;
    const nxt = new THREE.Vector3();
    const e = this.ent(D + T + stay, (en, k, dt) => {
      const tt = en.t - D; if (tt < 0) return;
      if (!m.visible) { m.visible = true; if (o.trail !== false) tr = this.trail(B, () => (landed || en.dead ? null : m.position), T + .1, { ...(o.trail || {}), cast: o.cast }); o.onLaunch?.(m); }
      if (!landed) {
        const q = Math.min(1, tt / T), P = path(q), P2 = path(Math.min(1, q + .02));
        m.position.set(P.x, P.y, P.z);
        if (q < 1) { nxt.set(P2.x, P2.y, P2.z); if (nxt.distanceToSquared(m.position) > 1e-8) { m.updateWorldMatrix(true, false); m.lookAt(nxt); } }
        if (q >= 1) { landed = { x: P.x, y: P.y, z: P.z }; o.onLand?.(landed, m); }
      } else {
        const s = Math.min(1, (tt - T) / Math.max(.01, stay));
        if (o.sink) m.translateZ(o.sink * dt / Math.max(.01, stay));
        m.scale.setScalar((o.scale ?? 1) * (s > .6 ? 1 - (s - .6) / .4 * .6 : 1));
        if (s > .85) m.visible = false;
      }
    }, () => { m.removeFromParent(); tr?.kill(); }, m, o.cast);
    return e;
  }
  // ---------------------------------------------------------------- the frame
  update(dt) {
    if (!(dt > 0)) return;
    this.bind();
    const R = this.g.R, cam = R?.camera; if (cam?.isPerspectiveCamera) PX.value = 2 * Math.tan((cam.fov * Math.PI) / 360) / Math.max(120, R.rt?.height || R.h || 360);
    for (let i = this.ents.length - 1; i >= 0; i--) {
      const e = this.ents[i];
      if (!e.dead && e.cast?.cancelled) e.kill();
      if (e.dead) { this.ents.splice(i, 1); continue; }
      e.t += dt; const k = Math.min(1, e.t / e.life);
      let keep = k < 1;
      try { if (e.upd && e.upd(e, k, dt) === false) keep = false; } catch (err) { console.warn('archer fx', err); keep = false; }
      if (!keep) { e.kill(); this.ents.splice(i, 1); }
    }
    let live = 0;
    for (const pool of [this.add, this.norm]) live += this.step(pool, dt);
    STATS.peak = Math.max(STATS.peak, live); STATS.live = live;
  }
  step(pool, dt) {
    const L = pool.list, P = pool.P, C = pool.C, S = pool.S, V = pool.V;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.t += dt; const k = p.t / p.life;
      let alive = k < 1;
      if (alive) {
        if (p.fn) { if (p.fn(p, dt, k) === false) alive = false; }
        else {
          const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.grav * dt; p.vz *= d;
          if (p.flut) { p.vx += Math.sin(p.t * 9 + p.ph) * 2.2 * dt; p.vz += Math.cos(p.t * 7 + p.ph) * 2.2 * dt; }
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        }
      }
      if (!alive) { if (p.owner) p.owner.live--; continue; }
      L[n] = p;
      const j3 = n * 3, j4 = n * 4, j2 = n * 2, kk = Math.min(1, k);
      P[j3] = p.x; P[j3 + 1] = p.y; P[j3 + 2] = p.z;
      let r = p.r, g = p.g, b = p.b; if (p.c1) { r = lerp(r, p.c1[0], kk); g = lerp(g, p.c1[1], kk); b = lerp(b, p.c1[2], kk); }
      const fade = Math.min(1, kk / Math.max(.001, p.fin)) * (p.hold ? (kk > 1 - p.hold ? (1 - kk) / p.hold : 1) : (1 - kk) ** 1.4);
      C[j4] = r; C[j4 + 1] = g; C[j4 + 2] = b; C[j4 + 3] = p.a * fade;
      S[j2] = p.s0 + (p.s1 - p.s0) * kk; S[j2 + 1] = p.hot;
      if (p.flut) { const w = Math.sin(p.t * 11 + p.ph); V[j3] = w * p.s0 * .7; V[j3 + 1] = p.s0 * .3; V[j3 + 2] = Math.cos(p.t * 11 + p.ph) * p.s0 * .7; }
      else if (p.str) { V[j3] = p.vx * p.str * .5; V[j3 + 1] = p.vy * p.str * .5; V[j3 + 2] = p.vz * p.str * .5; }
      else { V[j3] = p.sx; V[j3 + 1] = p.sy; V[j3 + 2] = p.sz; }
      n++;
    }
    L.length = n;
    const geo = pool.mesh.geometry; geo.instanceCount = n;
    if (n) { pool.aP.needsUpdate = true; pool.aC.needsUpdate = true; pool.aS.needsUpdate = true; pool.aV.needsUpdate = true; }
    return n;
  }
  clear() { for (const e of this.ents) e.kill(); this.ents.length = 0; for (const pool of [this.add, this.norm]) { for (const p of pool.list) if (p.owner) p.owner.live--; pool.list.length = 0; pool.mesh.geometry.instanceCount = 0; } }
}
