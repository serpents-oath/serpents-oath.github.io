// SKILLS V4, Phase C (Roy 18.11: "Option 2, unequivocally ... this is the style skills must have in the game ... no more designs
// with unclear squares"; the mock-up: branch skilloptions, ?skilllook=2). The shared toolkit of the soft glowing look: smooth
// gradients, additive bloom-like halos, warm light on the ground under the effect (a glow decal and a real point light), sparks
// with motion trails, light smoke. Style guide: docs/skills-rework.md §9. ONLINE ONLY like the packs that call it.
//
//   tierOf(c) / TIER          'low' | 'mid' | 'high' | 'ult' from the skill's manifest tier (1 / 2-3 / 4-5 / an ultimate) and what
//                             each adds (more sparks, ground light, a lamp, smoke, a longer life): every helper takes o.tier
//                             (default: the cast's own)
//   glowArc(c, P, yaw, o)     a glowing crescent that SWEEPS (head runs, tail follows, halo round it): cuts, cleaves, sweeps,
//                             fans (o.r0 0), held arcs (o.hold)
//   glowBeam(c, a, b, o)      a soft beam a -> b that shoots out and thins: lances, rays of light, breath lines
//   glowWall(c, P, o)         a ring wave: a soft wall of light/flame rising on a circle that widens (the kit's wall() wears it)
//   glowBurst(c, P, o)        an impact / nova: flare, soft core, ground ring, ray sparks with trails, smoke (by tier), light
//   glowSparks(c, P, o)       sparks with motion trails (o.dir / o.spread / o.up / o.speed)
//   glowSmoke(c, P, o)        light lit smoke puffs that rise and spread
//   groundLight(c, P, o)      warm light on the ground under an effect (a soft decal) and, by tier, a real point light
//   glowRing(c, P, o)         a soft ring of light on the ground widening (a pulse, a shockwave front)
//   glowDot(c, P, o)          one soft glow (an orb, a charge, a muzzle) that may follow getPos (o.follow)
//   glowStreak(c, P, yaw, o)  a bright streak shooting forward (a thrust, an arrow's line), o.count / o.fan
//   lamp(c, P, o)             a point light from the sky's lamp pool (sky.js fx lamps: lit by day too), faded over its life
//   hitGlow(g, e, o)          a struck foe's soft flare and sparks (fx2d.js hit for a v4 cast)
//   mote(g, x, y, z, color, size, life, shape, e, vx, vy, vz, trail) / beat(st, dt, every)   (from b01, warrior agent 19.11) one
//                             glow streamed from a moving thing each beat: no draw of its own, no allocation
// Defaults (coordinator 19.11): at tier mid / high every helper is at the mock-up's column-2 intensity with no hand tuning. A
// particle emitted at any time in a frame shows that frame (the attributes go up just before the draw, onBeforeRender), and
// lives at least one frame (MIN_LIFE). The fx lamps' light is capped in total (LAMP_CAP a frame): an ultimate's walls, bursts
// and ground lights never stack into a white-out.
// Draws: every particle-like piece (sparks, smoke, glows, flares, ground light and rings, streaks) goes into ONE shared instanced
// draw for the whole game (GLOWP, ring buffer, positions computed on the GPU from spawn data; the CPU writes a few floats when it
// emits and sets one time uniform a frame); glowArc, glowBeam and glowWall are one draw each. No per-frame allocation.
import * as THREE from '../three.module.min.js';

const PI = Math.PI;
const rnd = Math.random, rr = (a, b) => a + (b - a) * rnd();
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (q) => 1 - (1 - q) * (1 - q);
const now = (g) => g.time || 0;

// ================================================================================================ tiers and colours
export const TIER = {
  low: { n: .7, light: 0, lamp: 0, smoke: 0, life: .9, halo: .8, ring: 1 },
  mid: { n: 1, light: .8, lamp: .8, smoke: 0, life: 1, halo: 1, ring: 1.15 },
  high: { n: 1.4, light: 1, lamp: 1, smoke: .6, life: 1.15, halo: 1.15, ring: 1.3 },
  ult: { n: 2, light: 1.3, lamp: 1.6, smoke: 1, life: 1.3, halo: 1.3, ring: 1.5 },
};
export function tierOf(c) {
  const s = c?.s, r = s?.v4;
  if (s?.ult || r?.cat === 'ULTIMATE' || c?.e?.ult) return 'ult';
  const t = r?.tier ?? 1; return t >= 4 ? 'high' : t >= 2 ? 'mid' : 'low';
}
const T = (c, o) => TIER[o?.tier || tierOf(c)] || TIER.mid;
// a colour's three tones: deep (its rim), mid (itself), hot (its heart, toward warm white)
const RAMP = new Map(), _c = new THREE.Color(), _w = new THREE.Color('#fff6e0'), _r = new THREE.Color('#a02a08');
export function ramp(hex = '#ffb040') {
  let r = RAMP.get(hex); if (r) return r;
  _c.set(hex); const mid = [_c.r, _c.g, _c.b];
  const deep = _c.clone().multiplyScalar(.62).lerp(_r, .18), hot = _c.clone().lerp(_w, .62);
  r = { deep: [deep.r, deep.g, deep.b], mid, hot: [hot.r, hot.g, hot.b] }; RAMP.set(hex, r); return r;
}
// the colour of a fx2d-style palette ({ W, H, E } or any): its mid tone (H, else the brightest that is not white)
export function palColor(pal, fallback = '#ffb040') {
  if (!pal) return fallback; if (pal.H) return pal.H;
  let best = fallback, bl = -1; for (const k in pal) { _c.set(pal[k]); const l = _c.r + _c.g + _c.b; if (l > bl && l < 2.85) { bl = l; best = pal[k]; } } return best;
}

// liftCol(hex, l, s): the colour with its lightness raised to at least l and (a coloured one) its saturation to at least s, so a
// dark tone (the shadow palettes' violets) reads as light on bright sand and grass; a colour already that light is returned as is
const LIFT = new Map(), _hsl = { h: 0, s: 0, l: 0 };
export function liftCol(hex = '#ffb040', l = .5, s = .45) {
  const key = hex + l + s; let r = LIFT.get(key); if (r) return r;
  _c.set(hex).getHSL(_hsl); r = hex;
  if (_hsl.l < l || (_hsl.s > .08 && _hsl.s < s)) r = '#' + _c.setHSL(_hsl.h, _hsl.s > .08 ? Math.max(_hsl.s, s) : _hsl.s, Math.max(_hsl.l, l)).getHexString();
  LIFT.set(key, r); return r;
}

// ================================================================================================ GLOWP: the one shared particle draw
const N = 3072;
const PVS = `
attribute vec4 aP; attribute vec4 aV; attribute vec4 aS; attribute vec4 aC0; attribute vec4 aC1; attribute vec2 aF;
uniform float uNow; uniform vec2 uRes;
varying vec2 vUv; varying float vA; varying float vShape; varying vec3 vC; varying float vSolid; varying float vSeed; varying float vTh;
vec3 at(float t){ vec3 d = aV.xyz * (1. - exp(-.9 * t)) / .9; vec3 r = aP.xyz + d; r.y -= 4.5 * aS.z * t * t; if (aS.z > 0.) r.y = max(r.y, aF.x); return r; }
void main(){
  float tau = uNow - aP.w; vShape = aS.y; vTh = aF.y; vSeed = fract(aP.x * 13.71 + aP.z * 7.13 + aP.w * 31.7);
  if (tau < 0. || tau > aV.w) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float a = tau / aV.w; vA = a; vUv = position.xy; vSolid = aC1.w;
  vC = mix(aC0.rgb, aC1.rgb, smoothstep(0., 1., a)) * aC0.w;
  float size = aS.x * (1. + aS.w * a);
  mat4 PV = projectionMatrix * viewMatrix; vec3 p = at(tau);
  if (aS.y > 6.5) { // laid on the ground (a light, a ring)
    vec4 c = PV * vec4(p + vec3(position.x * size, .3, position.y * size), 1.); c.z -= .003 * c.w; gl_Position = c; return; // (lifted and pulled toward the eye: a flat quad on rolling ground is not cut by a rise)
  }
  vec4 ch = PV * vec4(p, 1.); float asp = uRes.x / uRes.y, sN = size * projectionMatrix[1][1] / ch.w;
  if (aS.y > 1.5 && aS.y < 2.5) { // a streak: from where it was aF.y s ago to where it is
    vec4 ct = PV * vec4(at(max(0., tau - aF.y)), 1.); vec2 h = ch.xy / ch.w, tl = ct.xy / ct.w; vec2 d = h - tl; d.x *= asp;
    float L = length(d); vec2 dir = L > 1e-5 ? d / L : vec2(0., 1.); vec2 nrm = vec2(-dir.y, dir.x);
    vec2 c = mix(tl, h, position.x * .5 + .5); vec2 off = dir * position.x * sN + nrm * position.y * sN; off.x /= asp;
    gl_Position = vec4((c + off) * ch.w, ch.z, ch.w); return;
  }
  float ang = aS.y > 2.5 && aS.y < 3.5 ? vSeed * 6.28 + tau * (vSeed - .5) * 2. : 0.;
  vec2 q = vec2(cos(ang) * position.x - sin(ang) * position.y, sin(ang) * position.x + cos(ang) * position.y) * sN; q.x /= asp;
  gl_Position = vec4(ch.xy + q * ch.w, ch.z, ch.w);
}`;
const PFS = `
varying vec2 vUv; varying float vA; varying float vShape; varying vec3 vC; varying float vSolid; varying float vSeed; varying float vTh;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
void main(){
  vec2 uv = vUv; float r = length(uv), al = 0., fade = 1. - vA; vec3 col = vC;
  if (vShape < 1.5) { al = exp(-r * r * 3.2) * fade; col *= 1. + .8 * exp(-r * r * 16.); }
  else if (vShape < 2.5) { float x = uv.x * .5 + .5, w = exp(-uv.y * uv.y * 5.); al = w * smoothstep(0., .8, x) * fade; col *= 1. + 1.2 * smoothstep(.75, 1., x) * w; }
  else if (vShape < 3.5) { float n = vn(uv * 2.2 + vSeed * 17.) * .6 + vn(uv * 4.7 + vSeed * 9.) * .4; al = smoothstep(1., .2, r + (n - .5) * .8) * fade * fade * .8; col *= .6 + .6 * n + .2 * uv.y; }
  else if (vShape < 4.5) { float s = exp(-abs(uv.x) * 10.) * exp(-abs(uv.y) * 1.8) + exp(-abs(uv.y) * 10.) * exp(-abs(uv.x) * 1.8) + exp(-r * r * 7.); al = min(1., s) * fade; col *= 1. + exp(-r * r * 20.); }
  else if (vShape < 7.5) { al = exp(-r * r * 2.6) * fade * smoothstep(0., .15, vA + .08); }
  else { float th = max(.03, vTh); float w = exp(-pow((r - .72) / th, 2.)) + exp(-pow((r - .72) / (th * 2.6), 2.)) * .35; al = w * fade; } // (a ring: its band th of its radius, o.w)
  al *= vShape > 3.5 && vShape < 4.5 ? 1. - smoothstep(.75, 1., max(abs(uv.x), abs(uv.y))) : vShape > 7.5 ? 1. - smoothstep(.9, 1., r) : vShape < 1.5 || vShape > 4.5 ? 1. - smoothstep(.82, 1., r) : 1.; // (nothing left at the quad's edge: no cut line on bright ground)
  if (al < .003) discard;
  gl_FragColor = vec4(col * al, al * vSolid);
}`;
let GP = null;
function glowp(g) {
  if (GP && GP.g === g && GP.mesh.parent === g.scene) return GP;
  if (GP && GP.g === g && g.scene) { g.scene.add(GP.mesh); return GP; }
  const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2);
  geo.index = q.index; geo.setAttribute('position', q.getAttribute('position'));
  const A = {}; for (const [k, n] of [['aP', 4], ['aV', 4], ['aS', 4], ['aC0', 4], ['aC1', 4], ['aF', 2]]) { const at = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at); A[k] = at; }
  A.aV.array.fill(0); for (let i = 0; i < N; i++) A.aP.array[i * 4 + 3] = -1e9; // (all dead)
  geo.instanceCount = N;
  const R = g.R, res = new THREE.Vector2(R?.w || 1280, R?.h || 720);
  const mat = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: { uNow: { value: 0 }, uRes: { value: res } }, transparent: true, depthWrite: false, depthTest: true,
    fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 19; mesh.name = 'glowp'; mesh.visible = false;
  mesh.onBeforeRender = flush; // (what was emitted anywhere in this frame goes up now, just before the draw)
  GP = { g, mesh, A, cur: 0, lo: Infinity, hi: -1, until: -1, res, lamps: [] };
  g.scene?.add(mesh);
  g.updaters?.push({ fn: () => { tick(); return true; } });
  return GP;
}
export const GLOWP = { get: () => GP, N };
const LAMP_CAP = 40; // (the fx lamps' summed peak a frame: above it every one is scaled down alike)
function flush() {
  const P = GP; if (!P) return; P.mesh.material.uniforms.uNow.value = now(P.g);
  if (P.hi >= 0) { for (const k in P.A) { const a = P.A[k]; a.clearUpdateRanges(); a.addUpdateRange(P.lo * a.itemSize, (P.hi - P.lo + 1) * a.itemSize); a.needsUpdate = true; } P.lo = Infinity; P.hi = -1; }
}
function tick() {
  const P = GP; if (!P) return; const g = P.g, t = now(g);
  if (P.mesh.parent !== g.scene && g.scene) g.scene.add(P.mesh);
  P.mesh.material.uniforms.uNow.value = t; P.mesh.visible = t < P.until;
  if (g.R) P.res.set(g.R.w, g.R.h);
  let sum = 0;
  for (const L of P.lamps) if (L.on) { const k = (t - L.t0) / L.life; if (k >= 1 || k < -5) { L.on = false; g.world?.sky?.removeLamp(L.l); continue; } L.raw = k < 0 ? 0 : L.i * (k < .12 ? k / .12 : Math.pow(1 - (k - .12) / .88, 1.6)); sum += L.raw; if (L.follow) { const p = L.follow(); if (p) { L.l.x = p.x; L.l.y = p.y + (L.dy || 0); L.l.z = p.z; } } }
  const q = sum > LAMP_CAP ? LAMP_CAP / sum : 1; for (const L of P.lamps) if (L.on) L.l.i = L.raw * q;
}
const _hex = (h) => { _c.set(h); return _c; };
// one particle: s = { p:[x,y,z] or {x,y,z}, v:[..], delay, life, size, shape (1 glow, 2 streak, 3 smoke, 4 flare, 7 ground light,
// 8 ground ring), gmul (gravity share; < 0 rises), grow (size added over its life), c0 / c1 ([r,g,b] start / end), e (brightness),
// solid (0 adds light, 1 covers: smoke), floor (y it never falls under), trail (a streak's length in s) }
export function emit(g, s) {
  const P = glowp(g), i = P.cur; P.cur = (P.cur + 1) % N; const A = P.A, t = now(g);
  const p = s.p, px = p.x ?? p[0], py = p.y ?? p[1], pz = p.z ?? p[2], v = s.v || V0, life = Math.max(MIN_LIFE, s.life || .5), d = s.delay || 0;
  const c0 = s.c0 || W1, c1 = s.c1 || c0, j = i * 4, a = A.aP.array, b = A.aV.array, q = A.aS.array, e0 = A.aC0.array, e1 = A.aC1.array; // (written in place: no array made)
  a[j] = px; a[j + 1] = py; a[j + 2] = pz; a[j + 3] = t + d; b[j] = v[0]; b[j + 1] = v[1]; b[j + 2] = v[2]; b[j + 3] = life;
  q[j] = s.size || .1; q[j + 1] = s.shape || 1; q[j + 2] = s.gmul ?? 0; q[j + 3] = s.grow || 0;
  e0[j] = c0[0]; e0[j + 1] = c0[1]; e0[j + 2] = c0[2]; e0[j + 3] = s.e ?? 1; e1[j] = c1[0]; e1[j + 1] = c1[1]; e1[j + 2] = c1[2]; e1[j + 3] = s.solid || 0;
  A.aF.array[i * 2] = s.floor ?? -1e4; A.aF.array[i * 2 + 1] = s.trail ?? .06;
  P.lo = Math.min(P.lo, i); P.hi = Math.max(P.hi, i); if (P.cur === 0) { P.lo = 0; P.hi = N - 1; }
  P.until = Math.max(P.until, t + d + life + .05); P.mesh.visible = true;
}
const MIN_LIFE = 1 / 30; // (a particle shorter than a frame still shows once)
const W1 = [1, 1, 1], V0 = [0, 0, 0];
const ground = (g, x, z, y0 = 0) => { const y = g.world?.ground?.(x, z); return Number.isFinite(y) ? y : y0; };
const V = (P) => ({ x: P.x, y: P.y, z: P.z });

// one soft glow (shape 1), streak (2: give it a velocity), smoke (3), flare (4) or ground light (7) at a point, in the colour's three
// tones: a light that rides a moving thing is a stream of these (one a beat, beat() below), into the shared draw, costing no draw.
// (moved here from b01.js, warrior agent 19.11: same signature.) It lives at least MOTE_MIN s with its light scaled down to match,
// so a stream overlaps to about the light asked for. One module scratch record: no allocation.
const MOTE_MIN = .18, MS = { p: { x: 0, y: 0, z: 0 }, v: [0, 0, 0], life: .12, size: .4, shape: 1, gmul: 0, grow: 0, c0: null, c1: null, e: 1, solid: 0, delay: 0, trail: .06 };
export function mote(g, x, y, z, color, size = .4, life = .12, shape = 1, e = 1, vx = 0, vy = 0, vz = 0, trail = .06) {
  const R = ramp(color), L = Math.max(MOTE_MIN, life); MS.p.x = x; MS.p.y = y; MS.p.z = z; MS.v[0] = vx; MS.v[1] = vy; MS.v[2] = vz; MS.life = L; MS.size = size; MS.shape = shape;
  MS.c0 = shape === 3 ? R.mid : R.hot; MS.c1 = shape === 3 ? R.deep : R.mid; MS.e = e * life / L; MS.solid = shape === 3 ? .4 : 0; MS.trail = trail; emit(g.g || g, MS);
}
// a piece's frame update on a beat: true once every `every` seconds of its life (st: its own { a } accumulator)
export const beat = (st, dt, every) => ((st.a += dt) >= every ? ((st.a -= every), true) : false);

// ================================================================================================ light
// a point light from the sky's pool (sky.js: an fx lamp is lit by day and taken first): no new light, no recompiles. o.color,
// o.i (peak), o.r (reach, m), o.life, o.delay, o.follow (() => point), o.dy (height over the point). Four at most at once.
export function lamp(c, P, o = {}) {
  const g = c.g || c, sky = g.world?.sky; if (!sky?.addLamp || (o.i ?? 30) <= 0) return null; glowp(g);
  let L = GP.lamps.find((x) => !x.on); if (!L) { if (GP.lamps.length >= 4) return null; L = { on: false, l: null }; GP.lamps.push(L); }
  L.l = sky.addLamp({ x: P.x, y: P.y + (o.dy ?? 1.2), z: P.z, color: o.color || '#ffb060', r: o.r ?? 14, i: 0, fx: true, flicker: false });
  Object.assign(L, { on: true, t0: now(g) + (o.delay || 0), life: o.life ?? .5, i: o.i ?? 30, follow: o.follow || null, dy: o.dy ?? 1.2 });
  return L;
}

// ================================================================================================ particle helpers
// sparks with motion trails: o.n (12), color, speed (5), up (2.5), dir ({x,z}: thrown that way) / spread (rad round dir, PI*2: all
// round), life (.45), size (.03), delay, trail (.06), gravity (1), floor
export function glowSparks(c, P, o = {}) {
  const g = c.g || c, t = T(c, o), R = ramp(o.color), n = Math.round((o.n ?? 12) * t.n), sp = o.speed ?? 5, fl = o.floor ?? ground(g, P.x, P.z, P.y - 1) + .03;
  const d0 = o.dir ? Math.atan2(o.dir.x, o.dir.z) : 0, spread = o.spread ?? PI * 2;
  for (let i = 0; i < n; i++) {
    const a = d0 + (rnd() - .5) * spread, s = sp * rr(.45, 1.1), up = (o.up ?? 2.5) * rr(.2, 1.2);
    emit(g, { p: [P.x + rr(-.1, .1), P.y + rr(-.1, .1), P.z + rr(-.1, .1)], v: [Math.sin(a) * s, up, Math.cos(a) * s], delay: (o.delay || 0) + rr(0, o.jitter ?? .04),
      life: (o.life ?? .45) * rr(.6, 1.2) * t.life, size: (o.size ?? .03) * rr(.7, 1.2), shape: 2, gmul: o.gravity ?? 1, c0: R.hot, c1: R.mid, e: o.e ?? 1.3, floor: fl, trail: o.trail ?? .06 });
  }
}
// light smoke: o.n (4), color ('#8a8078'), r (spread, m), size (.45), rise (.9), life (1.1), delay, solid (.45)
export function glowSmoke(c, P, o = {}) {
  const g = c.g || c, t = T(c, o), n = Math.round((o.n ?? 4) * Math.max(t.smoke, o.force ? 1 : 0)); if (!n) return;
  const c0 = _hex(o.warm || '#a08470').toArray(), c1 = _hex(o.color || '#8a8480').toArray();
  for (let i = 0; i < n; i++) { const a = rr(0, PI * 2), r = rr(0, o.r ?? .8);
    emit(g, { p: [P.x + Math.sin(a) * r, P.y + rr(0, .3), P.z + Math.cos(a) * r], v: [Math.sin(a) * rr(.2, .7), (o.rise ?? .9) * rr(.6, 1.3), Math.cos(a) * rr(.2, .7)], delay: (o.delay || 0) + rr(0, .15),
      life: (o.life ?? 1.1) * rr(.8, 1.3), size: (o.size ?? .45) * rr(.7, 1.2), shape: 3, gmul: -.04, grow: 1.6, c0, c1, solid: o.solid ?? .45 }); }
}
// one soft glow: o.color, size (.6), life (.3), delay, grow, e (1.2), flare (true: a soft four-ray flare instead), follow (a point
// getter: re-emitted along it every .05 s for o.life, a moving orb)
export function glowDot(c, P, o = {}) {
  const g = c.g || c, R = ramp(o.color);
  emit(g, { p: V(P), delay: o.delay || 0, life: o.life ?? .3, size: o.size ?? .6, shape: o.flare ? 4 : 1, grow: o.grow || 0, c0: R.hot, c1: o.flare ? R.mid : R.mid, e: o.e ?? 1.1 });
}
// warm light on the ground under an effect: a soft decal (one particle) and, from tier mid, a lamp. o.color, r (2.5), life (.5),
// delay, i (18: the lamp's peak, scaled by tier), e (.35: the decal's light; several overlapping add up, keep it low)
export function groundLight(c, P, o = {}) {
  const g = c.g || c, t = T(c, o), R = ramp(o.color), y = o.y ?? ground(g, P.x, P.z, P.y);
  emit(g, { p: [P.x, y, P.z], delay: o.delay || 0, life: (o.life ?? .5) * t.life, size: (o.r ?? 2.5), shape: 7, c0: R.mid, c1: R.deep, e: (o.e ?? .35) * (o.light ?? Math.max(.6, t.light)) });
  if (t.lamp > 0 && o.lamp !== false) lamp(c, { x: P.x, y, z: P.z }, { color: o.color, i: (o.i ?? 18) * t.lamp, life: (o.life ?? .5) * t.life, delay: o.delay, r: o.lampR ?? 14 });
}
// a soft ring of light on the ground widening to o.r (3) over o.life (.4); o.w its band (.1 of its radius, x1 / 1.15 / 1.3 / 1.5 by tier:
// it reads from the far camera), color, delay, e (1)
export function glowRing(c, P, o = {}) {
  const g = c.g || c, t = T(c, o), R = ramp(o.color), y = o.y ?? ground(g, P.x, P.z, P.y), r0 = o.r0 ?? .3, r1 = o.r ?? 3;
  emit(g, { p: [P.x, y, P.z], delay: o.delay || 0, life: o.life ?? .4, size: r0 / .72, grow: (r1 - r0) / Math.max(.05, r0), shape: 8, c0: R.hot, c1: R.mid, e: o.e ?? 1, trail: (o.w ?? .1) * (t.ring || 1) });
}
// a bright streak shooting forward from P along yaw: o.len (2: how far it flies), life (.14), size (.12: its width), color, count
// (1), fan (rad between them), delay, gap (s between them)
export function glowStreak(c, P, yaw, o = {}) {
  const g = c.g || c, R = ramp(o.color), n = Math.max(1, Math.min(5, o.count | 0 || 1)), life = o.life ?? .14, len = o.len ?? 2;
  for (let i = 0; i < n; i++) { const a = yaw + (n > 1 ? (i / (n - 1) - .5) * (o.fan ?? .35) * (n - 1) : 0), s = len / life;
    emit(g, { p: V(P), v: [Math.sin(a) * s * 1.6, 0, Math.cos(a) * s * 1.6], delay: (o.delay || 0) + i * (o.gap ?? 0), life, size: o.size ?? .12, shape: 2, c0: R.hot, c1: R.mid, e: o.e ?? 1.4, trail: life * .7 });
    emit(g, { p: V(P), delay: (o.delay || 0) + i * (o.gap ?? 0), life: life * 1.2, size: (o.size ?? .12) * 4, shape: 1, c0: R.hot, c1: R.mid, e: .8 }); }
}
// an impact / nova: a flare and a soft core at P, a ring on the ground, ray sparks with trails, smoke (high / ult), ground light
// and a lamp (mid up). o.color, size (1.6: the flare), r (ring radius, 2.2), n (sparks, 14), speed (6), delay, ring (true),
// smoke (by tier), light (by tier), rays (0: long ray streaks flung out, the reference gold burst)
export function glowBurst(c, P, o = {}) {
  const g = c.g || c, t = T(c, o), R = ramp(o.color), d = o.delay || 0, s = o.size ?? 1.6, gy = ground(g, P.x, P.z, P.y);
  emit(g, { p: V(P), delay: d, life: .28 * t.life, size: s, grow: .3, shape: 4, c0: R.hot, c1: R.mid, e: 1.15 });
  emit(g, { p: V(P), delay: d, life: .36 * t.life, size: s * .75 * t.halo, grow: .5, shape: 1, c0: R.mid, c1: R.deep, e: .9 });
  if (o.ring !== false) glowRing(c, { x: P.x, y: gy, z: P.z }, { color: o.color, r: (o.r ?? 2.2), life: .38 * t.life, delay: d, e: .9 });
  glowSparks(c, P, { color: o.color, n: o.n ?? 20, speed: o.speed ?? 6, up: o.up ?? 3, delay: d, life: .5, tier: o.tier || tierOf(c), floor: gy + .03 });
  for (let i = 0, n = o.rays | 0; i < n; i++) { const a = i / n * PI * 2 + rr(-.2, .2), sp = rr(5, 9) * (o.size ?? 1.6) / 1.6;
    emit(g, { p: V(P), v: [Math.sin(a) * sp, rr(.5, 2.5), Math.cos(a) * sp], delay: d, life: .3, size: .07, shape: 2, c0: R.hot, c1: R.mid, e: 1.4, trail: .12 }); }
  if (t.smoke > 0 && o.smoke !== false) glowSmoke(c, { x: P.x, y: gy + .2, z: P.z }, { n: 4, r: (o.r ?? 2.2) * .5, delay: d + .05, tier: o.tier || tierOf(c) });
  if (o.light !== false) groundLight(c, P, { color: o.color, r: (o.r ?? 2.2) * 1.3, life: .5, delay: d, tier: o.tier || tierOf(c), i: o.i, e: .28 });
}
// a struck foe (fx2d.js hit, for a v4 cast): a soft flare at its chest and a few sparks in the cast's colour
export function hitGlow(g, e, o = {}) {
  if (!e?.pos) return; const h = (e.T?.height || 1.8) * .6, P = { x: e.pos.x, y: e.pos.y + h, z: e.pos.z }, R = ramp(o.color || '#ffd890'), k = o.ult ? 1.3 : 1;
  emit(g, { p: P, life: .2, size: .75 * k, shape: 4, c0: R.hot, c1: R.mid, e: 1 });
  for (let i = 0; i < (o.n ?? 5); i++) { const a = rr(0, PI * 2), s = rr(2.5, 5);
    emit(g, { p: P, v: [Math.sin(a) * s, rr(.5, 3), Math.cos(a) * s], life: rr(.2, .38), size: .028, shape: 2, gmul: 1, c0: R.hot, c1: R.mid, e: 1.3, floor: e.pos.y + .03, trail: .05 }); }
}

// ================================================================================================ mesh helpers (one draw each)
const GEO = new Map();
const sectorGeo = () => { let g = GEO.get('sector'); if (g) return g; const seg = 72, rows = 14, pos = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) pos.push(i / seg, j / rows, 0);
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i; idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.cached = true; GEO.set('sector', g); return g; };
const stripGeo = () => { let g = GEO.get('strip'); if (g) return g; const seg = 48, pos = [], idx = [];
  for (let i = 0; i <= seg; i++) pos.push(i / seg, -1, 0, i / seg, 1, 0);
  for (let i = 0; i < seg; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.cached = true; GEO.set('strip', g); return g; };
const wallGeo = () => { let g = GEO.get('wall'); if (g) return g; g = new THREE.CylinderGeometry(1, 1, 1, 72, 1, true); g.translate(0, .5, 0); g.userData.cached = true; GEO.set('wall', g); return g; };
const PREMUL = { transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const COLS = () => ({ cD: { value: new THREE.Color() }, cM: { value: new THREE.Color() }, cH: { value: new THREE.Color() } });
const setCols = (U, hex) => { const R = ramp(hex); U.cD.value.setRGB(...R.deep); U.cM.value.setRGB(...R.mid); U.cH.value.setRGB(...R.hot); };
const mat = (key, vs, fs, uniforms) => { const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, ...PREMUL }); m.userData.own = true; m.userData.glow = key; return m; };

// ---- glowArc: the crescent sweeps (local plane x/z around its centre, the sweep's middle on +z)
const ARC_VS = `uniform float uR0; uniform float uR1; uniform float uSpan; uniform float uLift; varying vec2 vUv;
void main(){ vUv = position.xy; float a = (position.x - .5) * uSpan, r = mix(uR0, uR1, position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, uLift * position.y, cos(a) * r, 1.); }`;
// slashcrisp (Roy 19.11: "the slashes need to look CRISP and well animated"): a clean crescent. Its outer rim (v .86) is a sharp
// edge, anti-aliased by fwidth (no soft smear), with a thin hot line on it and a hairline glow just outside; the body thins toward
// the inside. Along the sweep (s: 0 the tail's end, 1 the head) it tapers to a point at both tips, widest a little behind the head,
// and fades from the tail while the head stays bright
const ARC_FS = `uniform float uHead; uniform float uTail; uniform float uFade; uniform float uThick; uniform float uHalo; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying vec2 vUv;
void main(){
  float u = vUv.x, v = vUv.y, s = (u - (uHead - uTail)) / max(uTail, 1e-3);
  if (s < 0. || s > 1.) discard;
  float tp = pow(s, .75) * pow(clamp((1. - s) / .16, 0., 1.), .7);
  float outer = .86, th = uThick * .24 * tp, inner = outer - th, aa = fwidth(v) * .7 + 1e-4, au = fwidth(u) + 1e-4;
  float inside = smoothstep(inner - aa, inner + aa, v) * (1. - smoothstep(outer - aa, outer, v)) * smoothstep(0., au, 1. - s);
  float w = clamp((v - inner) / max(th, 1e-3), 0., 1.);
  float line = smoothstep(outer - max(aa * 2.5, th * .16), outer - aa * .5, v);
  vec3 col = mix(mix(cM, cM * 1.1, smoothstep(.1, .7, w)), cH, smoothstep(.55, .9, w));
  col = mix(col, vec3(1., .98, .93), line * .85 * smoothstep(.2, .85, s));
  float tail = smoothstep(0., .4, s) * uFade, a = inside * mix(.62, 1., w) * tail;
  float glow = exp(-max(0., v - outer) / (.012 + aa)) * step(outer, v) * .16 * uHalo * tp * tail;
  gl_FragColor = vec4(col * a + mix(cM, cH, .6) * glow, a * .9);
}`;
// glowArc(c, P, yaw, o): P the sweep's centre (her chest, usually), yaw the middle of the sweep. o.r0 (.5; 0: a fan from P),
// r1 (3), span (2.4 rad), dir (1: sweeps right to left as she sees it; -1 the other way), roll (rad: tilts the plane round the
// facing, a diagonal cut), lift (.3: the outer rim higher, a bowl), color, head (.16 s: the sweep), tail (.8: how much of the arc
// glows behind the head), life (.45), delay, thick (1), hold (s the full arc stays lit after the sweep, for a held fan or ward),
// follow (a point getter it rides), light (true: ground light and sparks under it by tier), n (28: sparks off the head, by tier)
export function glowArc(c, P, yaw, o = {}) {
  const g = c.g || c, t = T(c, o), U = { uR0: { value: o.r0 ?? .5 }, uR1: { value: o.r1 ?? 3 }, uSpan: { value: o.span ?? 2.4 }, uLift: { value: o.lift ?? .3 }, uHead: { value: 0 }, uTail: { value: o.tail ?? .8 }, uFade: { value: 1 }, uThick: { value: o.thick ?? 1 }, uHalo: { value: t.halo }, ...COLS() };
  setCols(U, o.color || '#ffb040');
  const m = new THREE.Mesh(sectorGeo(), mat('arc', ARC_VS, ARC_FS, U)); m.frustumCulled = false; m.renderOrder = 18;
  m.rotation.order = 'YZX'; m.rotation.set(0, yaw, o.roll || 0); if (o.dir !== -1) m.scale.x = -1; const sx = m.scale.x; // (dir 1: the head runs from yaw + span/2 to yaw - span/2, as the sparks)
  m.position.set(P.x, P.y, P.z);
  const head = o.head ?? .16, life = (o.life ?? .45) * t.life + (o.hold || 0), d = o.delay || 0, tail0 = o.tail ?? .8;
  if (o.light !== false) { const mid = { x: P.x + Math.sin(yaw) * (o.r1 ?? 3) * .6, y: P.y, z: P.z + Math.cos(yaw) * (o.r1 ?? 3) * .6 };
    groundLight(c, mid, { color: o.color, r: (o.r1 ?? 3) * .55, life: life * .5, delay: d, tier: o.tier, i: 16, e: .1 }); // (slashcrisp: a lighter wash under it, so the crescent reads as an edge)
    const n = Math.round((o.n ?? 28) * t.n), a0 = yaw + (o.span ?? 2.4) / 2 * (o.dir === -1 ? -1 : 1), gy = ground(g, P.x, P.z, P.y);
    for (let i = 0; i < n; i++) { const q = rnd(), a = a0 - (a0 - (yaw - (a0 - yaw))) * ease(q), r = (o.r1 ?? 3) * rr(.65, .95), tx = -Math.cos(a) * (o.dir === -1 ? -1 : 1), tz = Math.sin(a) * (o.dir === -1 ? -1 : 1), sp = rr(3, 6);
      emit(g, { p: [P.x + Math.sin(a) * r, P.y + rr(-.1, .3), P.z + Math.cos(a) * r], v: [(Math.sin(a) * .6 + tx) * sp, rr(.5, 3), (Math.cos(a) * .6 + tz) * sp], delay: d + head * q, life: rr(.25, .45), size: rr(.02, .034), shape: 2, gmul: 1, ...sparkCol(o.color), floor: gy + .03, trail: .07 }); }
  }
  const kit = o.raw ? c.kit.raw : c.kit;
  const ent = kit.add(m, life + d, (e) => {
    const tt = e.t - d; if (tt < 0) { m.visible = false; return; } m.visible = true;
    const f = o.follow?.(); if (f) m.position.set(f.x, f.y, f.z);
    // slashcrisp: the head draws on along the arc fast, easing out (quartic); as it lands the crescent kicks out a touch and settles
    // (+4.5% radius over .09 s); then the tail runs in after the head (the lit part shortens and thins from its end) and it fades last
    const p = clamp01(tt / head), hold = o.hold || 0, q = clamp01((tt - head - hold) / Math.max(.05, life - head - hold));
    U.uHead.value = 1 - (1 - p) ** 4;
    const k = 1 + .045 * (tt > head ? Math.sin(Math.PI * clamp01((tt - head) / .09)) : 0); m.scale.set(sx * k, k, k);
    U.uTail.value = Math.max(.02, tail0 * (1 - q) ** 1.6); U.uFade.value = 1 - clamp01((q - .6) / .4);
  });
  return ent;
}
const sparkCol = (hex) => { const R = ramp(hex); return { c0: R.hot, c1: R.mid, e: 1.2 }; };

// ---- glowBeam: a -> b, facing the camera round its axis (o.flat: laid on the ground instead)
const BEAM_VS = `uniform vec3 uA; uniform vec3 uB; uniform float uW; uniform float uFlat; varying vec2 vUv; varying float vL;
void main(){ float s = position.x; vec3 P = mix(uA, uB, s); vec3 ax = normalize(uB - uA + vec3(1e-5));
  vec3 side = uFlat > .5 ? normalize(cross(ax, vec3(0., 1., 0.)) + vec3(1e-5)) : normalize(cross(ax, normalize(cameraPosition - P)) + vec3(1e-5));
  float taper = smoothstep(0., .03, s) * mix(1., .55, smoothstep(.85, 1., s));
  P += side * position.y * uW * mix(.35, 1., taper); vUv = vec2(s, position.y); vL = length(uB - uA); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`;
const BEAM_FS = `uniform float uI; uniform float uHead; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying vec2 vUv; varying float vL;
void main(){ float s = vUv.x, y = abs(vUv.y); if (s > uHead) discard; float tip = smoothstep(uHead, uHead - .04, s);
  float core = exp(-y * y * 30.), body = exp(-y * y * 6.), halo = exp(-y * y * 1.8);
  vec3 col = mix(cM, cH, body) + cH * core * .3;
  float I = (core * .6 + body * .8 + halo * .35) * uI * tip;
  gl_FragColor = vec4(col * I, body * .75 * uI * tip); }`;
// glowBeam(c, a, b, o): o.w (.9: width), color, reach (.05 s: shoots out to b), life (.35), delay, flat (laid on the ground),
// light (true: a lamp at a and ground light along it by tier), sparks (true: shed along it by tier), follow (() => [a, b] each frame)
export function glowBeam(c, a, b, o = {}) {
  const g = c.g || c, t = T(c, o), U = { uA: { value: new THREE.Vector3(a.x, a.y, a.z) }, uB: { value: new THREE.Vector3(b.x, b.y, b.z) }, uW: { value: o.w ?? 1.2 }, uFlat: { value: o.flat ? 1 : 0 }, uI: { value: 0 }, uHead: { value: 0 }, ...COLS() };
  setCols(U, o.color || '#ffd060');
  const m = new THREE.Mesh(stripGeo(), mat('beam', BEAM_VS, BEAM_FS, U)); m.frustumCulled = false; m.renderOrder = 18;
  const life = (o.life ?? .35) * t.life, d = o.delay || 0, w0 = o.w ?? 1.2, reach = o.reach ?? .05;
  if (o.light !== false) {
    const L = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / Math.max(.01, L), dz = (b.z - a.z) / Math.max(.01, L);
    for (let s = 1; s < L; s += 2.4) groundLight(c, { x: a.x + dx * s, y: a.y, z: a.z + dz * s }, { color: o.color, r: 1.4, life: life * 1.2, delay: d + reach * s / L, tier: o.tier, lamp: false, e: .3 });
    lamp(c, { x: a.x + dx * L * .4, y: a.y, z: a.z + dz * L * .4 }, { color: o.color, i: 30 * t.lamp, life: life * 1.3, delay: d, r: 16 });
    if (o.sparks !== false) { const n = Math.round(Math.min(40, L * 2.2) * t.n), gy = ground(g, a.x, a.z, a.y);
      for (let i = 0; i < n; i++) { const s = rr(.3, L), sd = rr(-1, 1);
        emit(g, { p: [a.x + dx * s, a.y + (b.y - a.y) * s / L + rr(-.12, .12), a.z + dz * s], v: [dx * rr(.5, 3) + dz * sd * 2.5, rr(.5, 3), dz * rr(.5, 3) - dx * sd * 2.5], delay: d + reach * s / L + rr(0, .1), life: rr(.25, .55), size: rr(.02, .032), shape: 2, gmul: 1, ...sparkCol(o.color), floor: gy + .03, trail: .05 }); } }
  }
  const kit = o.raw ? c.kit.raw : c.kit;
  return kit.add(m, life + d, (e) => {
    const tt = e.t - d; if (tt < 0) { m.visible = false; return; } m.visible = true;
    const f = o.follow?.(); if (f) { U.uA.value.set(f[0].x, f[0].y, f[0].z); U.uB.value.set(f[1].x, f[1].y, f[1].z); }
    U.uHead.value = clamp01(tt / reach); const k = clamp01(tt / life); U.uI.value = (1 - k) * (1 - k) * (1 + (tt < .05 ? .4 : 0)); U.uW.value = w0 * (1 - k * .55);
  });
}

// ---- glowWall: a soft ring wall rising and widening (flared outward so the high camera sees its face)
const WALL_VS = `uniform float uR; uniform float uH; varying vec2 vUv;
void main(){ vUv = uv; vec3 p = vec3(position.x * uR * (1. + .22 * position.y), position.y * uH, position.z * uR * (1. + .22 * position.y)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
const WALL_FS = `uniform float uK; uniform float uT; uniform float uHot; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying vec2 vUv;
void main(){ float u = vUv.x, v = vUv.y, t = .75 + .25 * sin(u * 6.28318 * 18. + uT * 9.);
  float I = pow(1. - v, .8) * t * (1. - uK * .7) * (1. + uHot * .5) * 1.4;
  vec3 col = mix(cD, mix(cM, cH, uHot), pow(1. - v, 2.2));
  gl_FragColor = vec4(col * I, I * .75); }`;
// glowWall(c, P, o): o.r0 (.5), r1 (3), h (1.4), color, life (.36), delay, hot (0..1: toward white), light (true: ground ring and
// light by tier). The kit's wall(pos, o) is drawn by it (same o: r0, r1, h, color, life, y)
export function glowWall(c, P, o = {}) {
  const g = c.g || c, t = T(c, o), U = { uR: { value: o.r0 ?? .5 }, uH: { value: 0 }, uK: { value: 0 }, uT: { value: 0 }, uHot: { value: o.hot ?? 0 }, ...COLS() };
  setCols(U, o.color || '#ff8a3a');
  const m = new THREE.Mesh(wallGeo(), mat('wall', WALL_VS, WALL_FS, U)); m.frustumCulled = false; m.renderOrder = 18;
  const y = o.y ?? ground(g, P.x, P.z, P.y); m.position.set(P.x, y + .02, P.z);
  const r0 = o.r0 ?? .5, r1 = o.r1 ?? 3, H = (o.h ?? 1.4), life = o.life ?? .36, d = o.delay || 0;
  if (o.light !== false) { glowRing(c, { x: P.x, y, z: P.z }, { color: o.color, r0, r: r1, life, delay: d, e: .6, tier: o.tier }); groundLight(c, { x: P.x, y, z: P.z }, { color: o.color, r: r1 * .9, life: life * 1.3, delay: d, tier: o.tier, e: .25, i: 22 });
    if (o.sparks !== false) { const n = Math.round((o.n ?? 18) * t.n); for (let i = 0; i < n; i++) { const a = rnd() * PI * 2, r = r1 * rr(.6, 1); // (sparks flung up off the front: column 2's heat waves)
      emit(g, { p: [P.x + Math.sin(a) * r, y + rr(.1, .6), P.z + Math.cos(a) * r], v: [Math.sin(a) * rr(1, 4), rr(2, 6), Math.cos(a) * rr(1, 4)], delay: d + rr(0, .18), life: rr(.4, .9), size: rr(.02, .04), shape: 2, gmul: .6, ...sparkCol(o.color), e: 1.6, floor: y + .03, trail: .06 }); } } }
  const kit = o.raw ? c.kit.raw : c.kit;
  return kit.add(m, life + d, (e) => {
    const tt = e.t - d; if (tt < 0) { m.visible = false; return; } m.visible = true;
    const k = clamp01(tt / life), q = ease(clamp01(k / .7)); U.uK.value = k; U.uT.value = e.t; U.uR.value = r0 + (r1 - r0) * q; U.uH.value = H * (k < .25 ? .4 + 2.4 * k : 1 - (k - .25) * .6);
    o.upd?.(e, k, U.uR.value);
  });
}

// ================================================================================================ warm samples (warm.js)
// one material of each program this module makes, and the shared particle draw itself, so a first cast compiles nothing
export function glowSamples(g) {
  const out = [];
  const a = { uR0: { value: 0 }, uR1: { value: 1 }, uSpan: { value: 1 }, uLift: { value: 0 }, uHead: { value: 0 }, uTail: { value: 1 }, uFade: { value: 1 }, uThick: { value: 1 }, uHalo: { value: 1 }, ...COLS() };
  out.push(new THREE.Mesh(sectorGeo(), mat('arc', ARC_VS, ARC_FS, a)));
  out.push(new THREE.Mesh(stripGeo(), mat('beam', BEAM_VS, BEAM_FS, { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(0, 0, 1) }, uW: { value: 1 }, uFlat: { value: 0 }, uI: { value: 0 }, uHead: { value: 0 }, ...COLS() })));
  out.push(new THREE.Mesh(wallGeo(), mat('wall', WALL_VS, WALL_FS, { uR: { value: 1 }, uH: { value: 1 }, uK: { value: 0 }, uT: { value: 0 }, uHot: { value: 0 }, ...COLS() })));
  return out;
}
export const glowMesh = (g) => glowp(g).mesh;
