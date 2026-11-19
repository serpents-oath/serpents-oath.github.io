// Roy 19.11 ("a new, official level-up animation"): the Golden Groundburst, effect VFX-LEVELUP-001. Spec package:
// levelup_ref/docs/SerpentsOath_LevelUp_Implementation_Master_v1.md and config/SerpentsOath_LevelUp_VFX_v1.json (the JSON's
// numbers are the CFG below). It replaces the old level-up look (fx.js levelBurst's pillar and the 40 cube sparks of main.js
// giveExp, and the banner's "LVL UP!" title with its spinning rays, ui.js levelUp); the sound, the banner's level medal and
// its line under it, the cheer pose and every rule of levelling stay as they were.
//
// What plays (times in ms from the level-up, on the game clock g.time: a pause holds it, a slow beat slows it; every frame is
// evaluated from the elapsed time, never counted in frames):
//   L1 sigil    0.08-1.55 s  a Greek-key rune circle on the ground under her feet (one flat quad, its pattern drawn in the
//                            shader: no texture), laid on the ground's slope, opening from 0.45 H to 1.75 H, bright at the burst
//   L2 rings    0.29-1.18 s  two soft gold rings running out to 2.9 H (glow.js glowRing)
//   L3 sparks   0.555-1.5 s  the 360-degree burst: sparks thrown out almost flat along the ground on evenly spread angles
//                            (stratified, a little jitter), low arcs, most under knee height
//   L4 streaks  0.625-1.22 s long rays of light skimming the ground out to 2.6-4.25 H
//   L5 ribbons  0.41-1.38 s  two thin ribbons of light spiralling round her hips and legs (one draw for both)
//   L6 shaft    0.405-1.24 s a faint vertical shaft of light with rising light lines (one draw), and thin rising streaks
//   L7 embers   0.55-2.07 s  a few embers rising, never many above her waist
//   L8 title    0.69-1.70 s  "LEVEL UP" (no number) in a delicate gold serif with two tiny diamonds and thin lines, over her head
//                            in screen space (a DOM element: no draw), scale .91 -> 1.04 -> 1, kept inside the screen
// H is her standing height. Colours: soft ivory / champagne / light gold / warm gold, a little amber. No light, no shadow, no
// new post pass, no camera shake; she keeps moving and fighting.
// Cost: the particles (L2-L4, L7, ground light and flare) are all in glow.js's one shared draw (glowp); the sigil, the ribbons
// and the shaft are one draw each, shown only while they play: 4 extra draws at the peak (3 when glowp is already drawing a
// skill). Nothing is allocated per frame or per level-up; the three programs (and glowp's) are compiled in the background a
// moment after the game starts (warm()), so the first level-up does not stall.
// Quality: render.js GFX.tier (low / medium / high) picks the JSON's preset (sparks, streaks, embers, rings, ribbons, shaft).
// prefers-reduced-motion: the 0.95 s version (the rune's glow pulse, up to ten sparks, the title; no streaks, ribbons, shaft).
// Roy 19.11 (slow motion): while it is active (g.levelUpFx.active) main.js runs her game at x0.7 (LEVEL_SLOW), so the slow motion
// starts and ends exactly with the animation (2.35 s of game time, ~3.36 s real); her own client only.
// One at a time: a new level-up while one plays restarts it; the same level twice is ignored. A cutscene, the title screen or a
// jump of the player across the map (a travel, a load) cancels it at once. Only her own level-up plays it (as before: the
// other players online see her cheer pose, which realtime.js already sends; they never get this effect).
//   installLevelUpFx(g)   -> g.levelUpFx = { play(level), cancel(reason), active, warm(), update(), stats() }
import * as THREE from './three.module.min.js';
import { GFX } from './render.js';
import { emit, ramp, glowRing, groundLight, glowMesh } from './skillsv4/glow.js';

// ---- the spec's numbers (config/SerpentsOath_LevelUp_VFX_v1.json)
export const CFG = {
  duration: 2350,
  sigil: { t: [80, 1550], r: [.45, 1.75] },
  rings: { t: [290, 1180], r: [.8, 2.9] },
  sparks: { t: [555, 1500], v: [2.5, 7], elev: [0, 15], h: [.02, .18], peak: .55 },
  streaks: { t: [625, 1220], h: [.01, .09], reach: [2.6, 4.25] },
  ribbons: { t: [410, 1380], r: [.75, 1.22], h: [.32, 1.2], turns: 1.2, alpha: .75 },
  shaft: { t: [405, 1240], h: 2.15, w: 1.15, alpha: .3 },
  embers: { t: [550, 2070], elev: [10, 65], h: [0, .5], peak: 1.35 },
  title: { t: [690, 1680], fadeAt: 1450, scale: [.91, 1.04, 1], yH: .7 },
  burst: 635, peak: 760,
  reduced: { duration: 950, sparks: 10 },
  colors: { ivory: '#FFF5D4', champagne: '#FBE8AA', light: '#FFD778', warm: '#F5B83F', amber: '#CB8325', white: '#FFFDF1' },
};
export const PRESETS = {
  low: { sparks: 22, streaks: 8, embers: 5, rings: 1, ribbons: 0, shaft: false },
  medium: { sparks: 54, streaks: 14, embers: 12, rings: 2, ribbons: 1, shaft: true },
  high: { sparks: 100, streaks: 22, embers: 22, rings: 2, ribbons: 2, shaft: true },
};

const PI2 = Math.PI * 2, clamp01 = (x) => Math.max(0, Math.min(1, x)), rr = (a, b) => a + (b - a) * Math.random();
const span = (t, a, b) => clamp01((t - a) / (b - a)); // 0 before a, 1 after b
const easeOut = (q) => 1 - (1 - q) * (1 - q) * (1 - q);
const smooth = (q) => q * q * (3 - 2 * q);

// ---- shaders (premultiplied, like glow.js's pieces: rgb added, alpha a light cover)
const BLEND = { transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const COLS = () => ({ cD: { value: new THREE.Color() }, cM: { value: new THREE.Color() }, cH: { value: new THREE.Color() } });
const setCols = (U, hex) => { const R = ramp(hex); U.cD.value.setRGB(...R.deep); U.cM.value.setRGB(...R.mid); U.cH.value.setRGB(...R.hot); };

// L1: the rune circle. Quad -1..1 in its own plane; the pattern in polar coordinates: a Greek-key band (one key a cell, 22
// round), thin border circles, a ring of short ticks, a soft heart. uRev reveals it round the circle; uA its light.
const SIGIL_VS = `varying vec2 vUv; void main(){ vUv = position.xy; vec4 c = projectionMatrix * modelViewMatrix * vec4(position.xy, 0., 1.); c.z -= .002 * c.w; gl_Position = c; }`;
const SIGIL_FS = `uniform float uA; uniform float uRev; uniform float uRot; uniform float uHot; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying vec2 vUv;
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
float key(vec2 q){
  float d = seg(q, vec2(-.01, .1), vec2(1.01, .1));
  d = min(d, seg(q, vec2(.8, .1), vec2(.8, .9))); d = min(d, seg(q, vec2(.8, .9), vec2(.2, .9)));
  d = min(d, seg(q, vec2(.2, .9), vec2(.2, .35))); d = min(d, seg(q, vec2(.2, .35), vec2(.55, .35)));
  return min(d, seg(q, vec2(.55, .35), vec2(.55, .65)));
}
float ringL(float r, float R, float w){ float x = (r - R) / w; return exp(-x * x); }
void main(){
  float r = length(vUv); if (r > 1.) discard;
  float th = atan(vUv.y, vUv.x), a01 = fract((th + uRot) / 6.28318);
  float rin = .6, rout = .8, v = (r - rin) / (rout - rin);
  float I = 0.;
  float L = 0.; if (v > -.3 && v < 1.3) { vec2 q = vec2(fract(a01 * 22.), v); float d = key(q); L = smoothstep(.075, .03, d); I += L + exp(-d * d * 120.) * .25; }
  I += ringL(r, .565, .012) * .9 + ringL(r, .835, .012) * .9 + ringL(r, .9, .03) * .55 + ringL(r, .37, .01) * .7;
  float tk = abs(fract(a01 * 48.) - .5); I += smoothstep(.12, .04, tk) * smoothstep(.40, .43, r) * smoothstep(.52, .49, r) * .7;
  I += exp(-r * r * 9.) * .18;
  float rev = smoothstep(uRev, uRev - .06, fract((th + 3.14159) / 6.28318)); // (revealed round the circle)
  I *= rev * (1. - smoothstep(.93, 1., r));
  vec3 col = mix(cD, cM, clamp(L + I * .3, 0., 1.)) + cH * (L * .15 + uHot * .12);
  float k = min(I, 1.1) * uA * .75; if (k < .003) discard;
  gl_FragColor = vec4(col * k, k * .06);
}`;

// L5: two thin ribbons in one strip geometry (position: s along, side -1/1, id). uK: 0..1 over its life; uH: H; uSpin.
const RIB_VS = `uniform float uK; uniform float uH; uniform float uSpin; uniform vec2 uR; uniform vec2 uY; uniform float uTurns; varying float vS; varying float vSide; varying float vVis;
void main(){
  float s = position.x, sd = position.y, id = position.z;
  float a = id * 3.14159 + s * uTurns * 6.28318 * (id > .5 ? -1. : 1.) + uSpin * (id > .5 ? -1. : 1.);
  float r = mix(uR.x, uR.y, id > .5 ? s : 1. - s) * uH, y = mix(uY.x, uY.y, id > .5 ? 1. - s * .8 : s) * uH;
  vec3 up = normalize(vec3(cos(a) * .55, 1., sin(a) * .55));
  vec3 p = vec3(cos(a) * r, y, sin(a) * r) + up * sd * .04 * uH * (.6 + .4 * sin(3.14159 * s));
  float L = .55, head = uK * (1. + L); vS = (s - (head - L)) / L; vSide = sd; vVis = step(.5, id) * 0. + 1.;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const RIB_FS = `uniform float uA; uniform float uN; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying float vS; varying float vSide; varying float vVis;
void main(){
  if (vS < 0. || vS > 1.) discard;
  float w = exp(-vSide * vSide * 3.), core = exp(-vSide * vSide * 18.), along = smoothstep(0., .5, vS) * smoothstep(1., .9, vS);
  float k = (w * .55 + core) * along * uA; if (k < .003) discard;
  gl_FragColor = vec4(mix(cD, cM, w) * k + cH * core * k * .5, k * .05);
}`;

// L6: the shaft, a camera-facing (round the vertical) quad x -.5..5, y 0..1, with rising lines in it
const SHAFT_VS = `varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const SHAFT_FS = `uniform float uA; uniform float uT; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying vec2 vUv;
float h1(float x){ return fract(sin(x * 91.7) * 43758.5); }
void main(){
  float x = vUv.x, y = vUv.y;
  float body = exp(-x * x * 9.) * .55 + exp(-x * x * 40.) * .45;
  float c = floor(x * 26.), f = fract(x * 26.) - .5, sd = h1(c), line = exp(-f * f * 60.) * step(.45, sd);
  float run = fract(y * .8 - uT * (1.1 + sd) + sd * 7.), streak = smoothstep(0., .35, run) * smoothstep(1., .55, run);
  float I = body + line * streak * 1.2 * exp(-x * x * 5.);
  I *= smoothstep(0., .06, y) * (1. - smoothstep(.5, 1., y)) * (1. - smoothstep(.42, .5, abs(x)));
  float k = I * uA; if (k < .003) discard;
  gl_FragColor = vec4(mix(cD, cM, clamp(I, 0., 1.)) * k + cH * line * streak * k * .4, k * .04);
}`;

function ribbonGeo() {
  const SEG = 64, pos = [], idx = [];
  for (let id = 0; id < 2; id++) {
    const b = pos.length / 3;
    for (let i = 0; i <= SEG; i++) pos.push(i / SEG, -1, id, i / SEG, 1, id);
    for (let i = 0; i < SEG; i++) { const k = b + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

export function installLevelUpFx(g) {
  const C = CFG.colors, RC = { white: ramp(C.white), ivory: ramp(C.ivory), light: ramp(C.light), warm: ramp(C.warm), champ: ramp(C.champagne) };
  const SPARK_COLS = [RC.white, RC.ivory, RC.light, RC.warm];
  let M = null; // the three meshes, made once
  const build = () => {
    if (M) return M;
    const sU = { uA: { value: 0 }, uRev: { value: 0 }, uRot: { value: 0 }, uHot: { value: 0 }, ...COLS() }; setCols(sU, C.warm);
    const sigil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: SIGIL_VS, fragmentShader: SIGIL_FS, uniforms: sU, ...BLEND }));
    const rU = { uA: { value: 0 }, uK: { value: 0 }, uH: { value: 1.8 }, uSpin: { value: 0 }, uN: { value: 2 }, uR: { value: new THREE.Vector2(...CFG.ribbons.r) }, uY: { value: new THREE.Vector2(...CFG.ribbons.h) }, uTurns: { value: CFG.ribbons.turns }, ...COLS() }; setCols(rU, C.light);
    const rgeo = ribbonGeo(); rgeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 4);
    const ribbons = new THREE.Mesh(rgeo, new THREE.ShaderMaterial({ vertexShader: RIB_VS, fragmentShader: RIB_FS, uniforms: rU, ...BLEND }));
    const hU = { uA: { value: 0 }, uT: { value: 0 }, ...COLS() }; setCols(hU, C.light);
    const sgeo = new THREE.PlaneGeometry(1, 1); sgeo.translate(0, .5, 0);
    const shaft = new THREE.Mesh(sgeo, new THREE.ShaderMaterial({ vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, uniforms: hU, ...BLEND }));
    sigil.renderOrder = 18; ribbons.renderOrder = 20; shaft.renderOrder = 17;
    for (const m of [sigil, ribbons, shaft]) { m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = true; m.name = 'levelupfx'; }
    M = { sigil, ribbons, shaft, sU, rU, hU, list: [sigil, ribbons, shaft] };
    return M;
  };
  // the title (DOM, in the banner layer): made once
  let T = null;
  const title = () => {
    if (T) return T;
    const host = document.getElementById('banner') || document.getElementById('ui') || document.body;
    const el = document.createElement('div'); el.className = 'lvlupfx'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="lx-orn"><i></i><b></b><i></i></div><div class="lx-t">LEVEL UP</div><div class="lx-orn"><i></i><b></b><i></i></div>';
    host.appendChild(el); T = { el, w: 0, h: 0 }; return T;
  };

  const S = { on: false, t0: 0, level: 0, H: 1.8, P: new THREE.Vector3(), gy: 0, air: false, q: PRESETS.high, reduced: false, cues: 0, last: new THREE.Vector3(), dur: CFG.duration, plays: 0 };
  const _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 0, 1), _v = new THREE.Vector3(), _hp = new THREE.Vector3();
  const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const heightOf = (p) => { const s = p?.rig?.root?.scale?.y || 1; return Math.max(1.2, Math.min(2.8, 1.8 * s)); }; // (her standing height: the rig is ~1.8 m at scale 1)
  const ground = (x, z) => { const y = g.world?.ground?.(x, z); return Number.isFinite(y) ? y : NaN; };
  const ES = { p: [0, 0, 0], v: [0, 0, 0], delay: 0, life: .5, size: .1, shape: 1, gmul: 0, grow: 0, c0: null, c1: null, e: 1, solid: 0, floor: -1e4, trail: .06 }; // (one record, reused)
  const put = (o) => { ES.delay = 0; ES.gmul = 0; ES.grow = 0; ES.solid = 0; ES.floor = -1e4; ES.trail = .06; Object.assign(ES, o); emit(g, ES); };

  function cancel() {
    if (!S.on) return; S.on = false;
    if (M) for (const m of M.list) { m.visible = false; m.removeFromParent(); }
    if (T) { T.el.style.opacity = '0'; T.el.style.visibility = 'hidden'; }
  }
  function play(level) {
    const p = g.player; if (!p || !g.scene) return false;
    if (S.on && level != null && level <= S.level) return false; // (the same level-up twice: once)
    cancel(); build(); title();
    S.level = level ?? (g.hero?.level || 0); S.H = heightOf(p); S.t0 = g.time || 0; S.cues = 0; S.plays++;
    S.q = PRESETS[GFX.tier] || PRESETS.high; S.reduced = reducedMotion(); S.dur = S.reduced ? CFG.reduced.duration : CFG.duration;
    // the ground under her feet, snapshot (the burst does not follow her)
    S.gy = p.pos.y; S.P.set(p.pos.x, p.pos.y, p.pos.z); S.last.copy(S.P);
    S.air = (p.hop || 0) > .35 || !!p.flying;
    const gx0 = ground(p.pos.x - .6, p.pos.z), gx1 = ground(p.pos.x + .6, p.pos.z), gz0 = ground(p.pos.x, p.pos.z - .6), gz1 = ground(p.pos.x, p.pos.z + .6);
    _n.set(0, 1, 0);
    if ([gx0, gx1, gz0, gz1].every((y) => Number.isFinite(y) && Math.abs(y - S.gy) < 1)) { _n.set(-(gx1 - gx0) / 1.2, 1, -(gz1 - gz0) / 1.2).normalize(); if (_n.y < .94) { _n.y = 0; _n.setLength(Math.sqrt(1 - .94 * .94)); _n.y = .94; } } // (the slope, at most ~20 degrees)
    const { sigil, ribbons, shaft } = M, H = S.H;
    sigil.position.set(S.P.x, S.gy + .04, S.P.z); sigil.quaternion.setFromUnitVectors(_up, _n);
    ribbons.position.set(S.P.x, S.gy, S.P.z); M.rU.uH.value = H;
    shaft.position.set(S.P.x, S.gy, S.P.z); shaft.scale.set(CFG.shaft.w * H, CFG.shaft.h * H, 1);
    for (const m of M.list) { m.visible = false; g.scene.add(m); }
    S.on = true; update(); return true;
  }

  // the cues that throw particles, once each, as their time comes (a bit each)
  function cues(ms) {
    const H = S.H, P = S.P, gy = S.gy, q = S.q, R = S.reduced, air = S.air, k = air ? .55 : 1;
    const due = (bit, at) => { if (S.cues & bit || ms < at) return false; S.cues |= bit; return true; };
    if (due(1, 0)) { // P1 ignition: a soft warm light under her feet
      groundLight(g, { x: P.x, y: gy, z: P.z }, { color: C.light, r: .9 * H * k, life: .45, e: .55, lamp: false, tier: 'mid' });
      put({ p: [P.x, gy + .15 * H, P.z], life: .3, size: .35 * H, shape: 1, c0: RC.white.hot, c1: RC.light.mid, e: .7 });
    }
    if (R) {
      if (due(2, 150)) {
        groundLight(g, { x: P.x, y: gy, z: P.z }, { color: C.light, r: 1.3 * H, life: .7, e: .45, lamp: false, tier: 'mid' });
        for (let i = 0, n = CFG.reduced.sparks; i < n; i++) { const a = (i + rr(-.3, .3)) / n * PI2, s = rr(1.2, 2.2) * H;
          const c = SPARK_COLS[i % 4]; put({ p: [P.x, gy + .08 * H, P.z], v: [Math.sin(a) * s, .3 * H, Math.cos(a) * s], life: rr(.4, .6), size: .028 * H, shape: 2, gmul: .3, c0: c.hot, c1: c.mid, e: 1.2, floor: gy + .03, trail: .05 }); }
      }
      return;
    }
    if (!air && due(2, CFG.rings.t[0])) glowRing(g, { x: P.x, y: gy, z: P.z }, { color: C.champagne, r0: CFG.rings.r[0] * H, r: CFG.rings.r[1] * H, life: (CFG.rings.t[1] - CFG.rings.t[0]) / 1000, e: 1.15, w: .05, tier: 'mid' });
    if (!air && q.rings > 1 && due(4, 560)) glowRing(g, { x: P.x, y: gy, z: P.z }, { color: C.light, r0: .5 * H, r: .85 * CFG.rings.r[1] * H, life: .62, e: 1.3, w: .07, tier: 'mid' });
    if (q.shaft && due(8, 150)) { // P2: thin vertical lines of light rise round and behind her
      for (let i = 0, n = Math.round(q.embers * .45); i < n; i++) { const a = (i + rr(0, 1)) / n * PI2, r = rr(.35, .8) * H;
        put({ p: [P.x + Math.sin(a) * r, gy + rr(0, .25) * H, P.z + Math.cos(a) * r], v: [0, rr(2.4, 3.6) * H, 0], delay: rr(0, .45), life: rr(.35, .55), size: .022 * H, shape: 2, c0: RC.ivory.hot, c1: RC.champ.mid, e: .9, trail: .16 }); }
    }
    if (due(16, CFG.burst - 40)) { // the peak flash low at her feet and the ground lit wide (flash diameter 2.4 H)
      put({ p: [P.x, gy + .2 * H, P.z], delay: .1, life: .4, size: 1.0 * H * k, grow: .4, shape: 4, c0: RC.light.hot, c1: RC.warm.mid, e: .55 });
      groundLight(g, { x: P.x, y: gy, z: P.z }, { color: C.light, r: 1.2 * H * 1.25 * k, life: .75, delay: .02, e: .45, lamp: false, tier: 'mid' });
    }
    if (due(32, CFG.sparks.t[0])) { // L3: the 360-degree ground burst, front-loaded, stratified angles
      const n = Math.round(q.sparks * k), SP = CFG.sparks;
      for (let i = 0; i < n; i++) {
        const a = (i + rr(-.35, .35)) / n * PI2, v = rr(SP.v[0], SP.v[1]) * H * k, el = rr(SP.elev[0], SP.elev[1]) * Math.PI / 180, c = SPARK_COLS[(i * 7) % 4];
        const hi = i % 9 === 0; // (a few minor ones a little higher: up to 1.35 H)
        put({ p: [P.x + Math.sin(a) * .2 * H, gy + rr(SP.h[0], SP.h[1]) * H, P.z + Math.cos(a) * .2 * H], v: [Math.sin(a) * v * Math.cos(el), v * Math.sin(el) * (hi ? 2.6 : 1) + (hi ? .8 * H : .15 * H), Math.cos(a) * v * Math.cos(el)],
          delay: rr(0, .16) * (i % 3 === 0 ? 1 : .35), life: rr(.5, .9), size: rr(.022, .036) * H, shape: 2, gmul: hi ? .35 : .22, c0: (i * 7) % 4 < 1 ? c.hot : c.mid, c1: (i * 7) % 4 < 1 ? c.mid : RC.warm.deep, e: rr(1.2, 1.6), floor: gy + .03, trail: rr(.045, .085) });
      }
      for (let i = 0, n = Math.round(q.sparks * .25 * k); i < n; i++) { const a = rr(0, PI2), v = rr(1.5, 4) * H * k, c = SPARK_COLS[i % 4]; // little glints between them
        put({ p: [P.x, gy + .1 * H, P.z], v: [Math.sin(a) * v, rr(.1, .5) * H, Math.cos(a) * v], delay: rr(0, .2), life: rr(.4, .75), size: .09 * H, shape: 1, gmul: .2, c0: c.hot, c1: c.mid, e: .9, floor: gy + .05 }); }
    }
    if (!air && due(64, CFG.streaks.t[0])) { // L4: long rays skimming the ground
      const n = q.streaks, ST = CFG.streaks;
      for (let i = 0; i < n; i++) {
        const a = (i + .5 + rr(-.25, .25)) / n * PI2, life = rr(.42, .58), reach = rr(ST.reach[0], ST.reach[1]) * H, v = reach / ((1 - Math.exp(-.9 * life)) / .9), c = i % 3 ? RC.light : RC.ivory;
        put({ p: [P.x + Math.sin(a) * .3 * H, gy + rr(ST.h[0], ST.h[1]) * H, P.z + Math.cos(a) * .3 * H], v: [Math.sin(a) * v, 0, Math.cos(a) * v], delay: rr(0, .06), life, size: rr(.05, .075) * H, shape: 2, c0: i % 3 ? c.mid : c.hot, c1: RC.warm.mid, e: 1.2, trail: life * .45 });
      }
    }
    if (due(128, CFG.embers.t[0])) { // L7: a few embers drifting up
      const n = Math.round(q.embers * k), EM = CFG.embers;
      for (let i = 0; i < n; i++) {
        const a = rr(0, PI2), r = rr(.2, 1.4) * H, el = rr(EM.elev[0], EM.elev[1]) * Math.PI / 180, s = rr(.4, 1.1) * H, c = i % 2 ? RC.ivory : RC.light;
        put({ p: [P.x + Math.sin(a) * r, gy + rr(EM.h[0], EM.h[1]) * H, P.z + Math.cos(a) * r], v: [Math.sin(a) * s * Math.cos(el), s * Math.sin(el), Math.cos(a) * s * Math.cos(el)], delay: rr(0, .5), life: rr(.8, 1.5), size: .05 * H, shape: 1, gmul: -.02, c0: c.hot, c1: c.mid, e: .9 });
      }
    }
  }

  function update() {
    if (!S.on) return;
    const p = g.player, ms = ((g.time || 0) - S.t0) * 1000;
    if (!p || g.state !== 'play' || g.cutscene || p.pos.distanceToSquared(S.last) > 30 * 30) { cancel(); return; } // (a scene, the title, a travel)
    S.last.copy(p.pos);
    if (ms >= S.dur) { cancel(); return; }
    cues(ms);
    const { sigil, ribbons, shaft, sU, rU, hU } = M, H = S.H, R = S.reduced;
    // L1 the sigil
    if (S.air) sigil.visible = false;
    else if (R) {
      const a = span(ms, 0, 250) * (1 - span(ms, 650, 950)); sigil.visible = a > 0;
      sigil.scale.setScalar(1.2 * H / .9); sU.uA.value = .8 * a; sU.uRev.value = 1.1; sU.uHot.value = .3 * Math.sin(Math.PI * span(ms, 100, 900)); sU.uRot.value = 0;
    } else {
      const [a0, a1] = CFG.sigil.t, k = span(ms, a0, a1), grow = easeOut(span(ms, a0, 700));
      sigil.visible = k > 0 && k < 1;
      sigil.scale.setScalar((CFG.sigil.r[0] + (CFG.sigil.r[1] - CFG.sigil.r[0]) * grow) * H / .9);
      const hot = Math.max(0, 1 - Math.abs(ms - CFG.peak) / 260);
      sU.uA.value = (.5 * span(ms, a0, 240) + .3 * span(ms, 240, 640)) * (1 - smooth(span(ms, 1350, a1))) * (1 + .6 * hot);
      sU.uRev.value = 1.1 * smooth(span(ms, 120, 560)); sU.uHot.value = hot; sU.uRot.value = (ms / 1000) * .35;
    }
    // L5 the ribbons
    const rb = R ? 0 : S.q.ribbons;
    if (rb > 0 && !S.air) {
      const [a0, a1] = CFG.ribbons.t, k = span(ms, a0, a1); ribbons.visible = k > 0 && k < 1;
      rU.uK.value = smooth(k); rU.uSpin.value = k * 2.2; rU.uA.value = CFG.ribbons.alpha * span(ms, a0, a0 + 150) * (1 - span(ms, a1 - 250, a1));
      ribbons.geometry.setDrawRange(0, rb === 1 ? 64 * 6 : Infinity);
    } else ribbons.visible = false;
    // L6 the shaft (turned to the camera round the vertical)
    if (S.q.shaft && !R) {
      const [a0, a1] = CFG.shaft.t, k = span(ms, a0, a1); shaft.visible = k > 0 && k < 1;
      const cam = g.R?.camera; if (cam) shaft.rotation.set(0, Math.atan2(cam.position.x - S.P.x, cam.position.z - S.P.z), 0);
      hU.uA.value = CFG.shaft.alpha * smooth(span(ms, a0, 700)) * (1 - smooth(span(ms, 980, a1))) * (S.air ? .5 : 1) / .55; hU.uT.value = ms / 1000;
    } else shaft.visible = false;
    // L8 the title, over her head on the screen, inside the screen's safe margins
    const el = T.el, [t0, t1] = R ? [120, 950] : CFG.title.t, fadeAt = R ? 750 : CFG.title.fadeAt;
    const o = span(ms, t0, t0 + 160) * (1 - smooth(span(ms, fadeAt, t1 + 20)));
    if (o <= 0) { if (el.style.visibility !== 'hidden') { el.style.visibility = 'hidden'; el.style.opacity = '0'; } return; }
    const cam = g.R?.camera; if (!cam) return;
    _hp.set(p.pos.x, p.pos.y + (p.hop || 0) + H * (1 + CFG.title.yH), p.pos.z).project(cam);
    if (_hp.z > 1) { el.style.visibility = 'hidden'; return; }
    const W = innerWidth, Hh = innerHeight, [s0, s1, s2] = CFG.title.scale;
    const sc = R ? 1 : ms < t0 + 220 ? s0 + (s1 - s0) * easeOut(span(ms, t0, t0 + 220)) : s1 + (s2 - s1) * smooth(span(ms, t0 + 220, t0 + 420));
    if (el.style.visibility !== 'visible') { el.style.visibility = 'visible'; T.w = el.offsetWidth; T.h = el.offsetHeight; }
    const m = 16, hw = T.w * sc / 2, hh = T.h * sc / 2;
    const x = Math.max(m + hw, Math.min(W - m - hw, (_hp.x * .5 + .5) * W)), y = Math.max(m + hh + 40, Math.min(Hh - m - hh - 120, (-_hp.y * .5 + .5) * Hh));
    el.style.opacity = o.toFixed(3); el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${sc.toFixed(4)})`;
  }
  g.updaters.push({ fn: () => { update(); return true; } });

  // the programs compiled in the background a moment after the start, so the first level-up does not stall
  async function warm() {
    const R = g.R; if (!R?.renderer?.compileAsync || !g.scene) return;
    build(); title();
    const grp = new THREE.Group(); for (const m of M.list) { m.visible = true; grp.add(m); } grp.position.set(0, -1e4, 0); g.scene.add(grp);
    const gm = glowMesh(g), wasV = gm.visible; gm.visible = true;
    try { await R.renderer.compileAsync(grp, R.camera, g.scene); await R.renderer.compileAsync(gm, R.camera, g.scene); } catch (e) { console.warn('levelupfx warm', e); }
    if (!S.on) gm.visible = wasV && gm.visible;
    grp.removeFromParent(); for (const m of M.list) { m.visible = false; if (!S.on) m.removeFromParent(); else g.scene.add(m); }
  }
  const fx = g.levelUpFx = {
    play, cancel: (why) => cancel(why), warm, update, get active() { return S.on; }, // (update: the tests step it by hand)
    stats: () => ({ on: S.on, ms: S.on ? ((g.time || 0) - S.t0) * 1000 : -1, H: S.H, air: S.air, reduced: S.reduced, tier: GFX.tier, plays: S.plays, visible: M ? M.list.filter((m) => m.visible && m.parent).length : 0, title: T ? T.el.style.visibility === 'visible' : false }),
  };
  setTimeout(() => { warm(); }, 1800);
  return fx;
}
