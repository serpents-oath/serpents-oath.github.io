// Roy 19.11 ("a new, official level-up animation"): the Golden Groundburst, effect VFX-LEVELUP-001. Spec package:
// levelup_ref/docs/SerpentsOath_LevelUp_Implementation_Master_v1.md and config/SerpentsOath_LevelUp_VFX_v1.json (the JSON's
// numbers are the CFG below). It replaces the old level-up look (fx.js levelBurst's pillar and the 40 cube sparks of main.js
// giveExp, and the banner's "LVL UP!" title with its spinning rays, ui.js levelUp); the sound, the banner's level medal and
// its line under it, the cheer pose and every rule of levelling stay as they were.
//
// What plays (times in ms from the level-up, on the game clock g.time: a pause holds it, a slow beat slows it; every frame is
// evaluated from the elapsed time, never counted in frames):
//   L1 sigil    0.08-1.55 s  a Greek-key rune circle on the ground under her feet, opening from 0.45 H to 1.75 H, bright at the
//                            burst, over a warm pool of light at her feet; it is drawn in one flat ground quad (the pattern in the
//                            shader: no texture) laid on the ground's slope, which also draws L4's 44 radial ground rays
//   L2 rings    0.29-1.18 s  two gold rings running out to 2.9 H (glow.js's ground ring particle)
//   L3 sparks   0.555-1.5 s  the 360-degree burst: sparks thrown out almost flat along the ground on evenly spread angles
//                            (stratified, a little jitter), low arcs, most under knee height
//   L4 streaks  0.625-1.22 s thick rays of light along the ground out to 2.6-4.25 H (in the ground quad) and streak particles
//   L5 ribbons  0.41-1.38 s  two ribbons of light with a bright edge spiralling round her hips and legs (one draw for both)
//   L6 shaft    0.405-1.24 s a faint shaft of light with rising light lines standing up the screen from her feet (one draw: it
//                            faces the camera, so the steep game camera sees it), and light lines rising from the circle
//   L7 embers   0.55-2.07 s  gold motes rising from the circle
//   L8 title    0.69-1.70 s  "LEVEL UP" (no number) in big heavy gold serif caps (gradient fill, dark outline, warm glow) with a
//                            diamond and thin lines above and below, its foot just over her head in screen space (a DOM element:
//                            no draw), scale .91 -> 1.04 -> 1, kept inside the screen and under the banner's level medal
// H is her standing height. Colours: saturated gold and amber that cover the ground under them (see GOLD below: added light
// alone clips to cream-grey in this renderer). No light, no shadow, no
// new post pass, no camera shake; she keeps moving and fighting.
// Cost: the particles (L2-L4, L7, the core and flare) are all in glow.js's one shared draw (glowp); the ground quad, the ribbons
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
import { emit, glowMesh } from './skillsv4/glow.js';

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

// ---- colour (coordinator 19.11, second pass: "rich warm gold, not pale grey"). The view is drawn into an 8-bit target and the
// post pass (render.js) bands and saturates it: light ADDED over bright ground clips toward white and reads grey-cream. So every
// piece here (a) uses saturated gold / amber with no channel near white (the toolkit's ramp() "hot" tone is cream: not used),
// and (b) covers the ground under it in proportion to its light (premultiplied alpha well above 0), so what is seen is gold
// IN PLACE OF the ground, not gold added on top of it. The post pass's saturation (sat 1.36) then deepens it, never greys it.
const GOLD = { hi: [1, .86, .46], core: [1, .7, .22], amber: [.94, .5, .1], deep: [.62, .3, .05] };
const gc = (k, s = 1) => [GOLD[k][0] * s, GOLD[k][1] * s, GOLD[k][2] * s];
const BLEND = { transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const COLS = () => ({ cD: { value: new THREE.Color(...GOLD.amber) }, cM: { value: new THREE.Color(...GOLD.core) }, cH: { value: new THREE.Color(...GOLD.hi) } });

// L1 + L4 + the light pool: one flat quad (-1..1, its world radius RQ = 4.4 H) laid on the ground. In it, in polar coordinates:
//   the rune circle, radius uS of the quad: a Greek-key band (one key a cell, 22 round), border circles, ticks, revealed round
//   the circle by uRev, light uA (uHot: the burst's flare in it);
//   the light pool at her feet (uPool, radius uPR): the warm ground glow;
//   the burst's rays: 44 radial streaks of light along the ground, their heads running out to uRay (.55-1 of the quad: 2.4-4.4 H),
//   each a hot thin core in a soft band, light uRayA.
const SIGIL_VS = `varying vec2 vUv; void main(){ vUv = position.xy; vec4 c = projectionMatrix * modelViewMatrix * vec4(position.xy, 0., 1.); c.z -= .002 * c.w; gl_Position = c; }`;
const SIGIL_FS = `uniform float uA; uniform float uRev; uniform float uRot; uniform float uHot; uniform float uS; uniform float uPool; uniform float uPR; uniform float uRay; uniform float uRayA;
uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying vec2 vUv;
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
float key(vec2 q){
  float d = seg(q, vec2(-.01, .1), vec2(1.01, .1));
  d = min(d, seg(q, vec2(.8, .1), vec2(.8, .9))); d = min(d, seg(q, vec2(.8, .9), vec2(.2, .9)));
  d = min(d, seg(q, vec2(.2, .9), vec2(.2, .35))); d = min(d, seg(q, vec2(.2, .35), vec2(.55, .35)));
  return min(d, seg(q, vec2(.55, .35), vec2(.55, .65)));
}
float ringL(float r, float R, float w){ float x = (r - R) / w; return exp(-x * x); }
float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
void main(){
  float r = length(vUv); if (r > 1.) discard;
  float th = atan(vUv.y, vUv.x);
  // the rune
  float rho = r / max(uS, 1e-3), I = 0., L = 0.;
  if (rho < 1. && uA > .002) {
    float a01 = fract((th + uRot) / 6.28318), v = (rho - .6) / .2;
    if (v > -.3 && v < 1.3) { float d = key(vec2(fract(a01 * 22.), v)); L = smoothstep(.09, .04, d); I += L + exp(-d * d * 90.) * .35; }
    float rg = ringL(rho, .565, .014) + ringL(rho, .835, .014) + ringL(rho, .37, .012) * .8; L = max(L, rg); I += rg + ringL(rho, .9, .035) * .6;
    float tk = abs(fract(a01 * 48.) - .5); I += smoothstep(.12, .04, tk) * smoothstep(.40, .43, rho) * smoothstep(.52, .49, rho) * .8;
    I *= smoothstep(uRev, uRev - .06, fract((th + 3.14159) / 6.28318)) * (1. - smoothstep(.93, 1., rho));
    I = min(I, 1.2) * uA; L *= uA;
  }
  // the rays
  float Ry = 0., Rc = 0.;
  if (uRayA > .002) {
    float n = 44., u = (th / 6.28318 + .5) * n, c = floor(u), hA = h1(c), hB = h1(c + 31.7);
    float ac = (c + .5 + (hB - .5) * .5) / n * 6.28318 - 3.14159, dth = abs(mod(th - ac + 3.14159, 6.28318) - 3.14159), d = r * dth;
    float head = uRay * (.55 + .45 * hA), len = .3 + .3 * hB, s = (r - (head - len)) / len;
    if (s > 0. && s < 1. && r > .06 && hA > .08) {
      float wd = .007 + .012 * hB, along = smoothstep(0., .75, s) * smoothstep(1., .93, s);
      Rc = exp(-d * d / (wd * wd)) * along; Ry = (Rc + exp(-d * d / (wd * wd * 9.)) * .25) * along * uRayA; Rc *= uRayA;
    }
  }
  float Po = exp(-r * r / max(uPR * uPR, 1e-4) * 1.6) * uPool;
  vec3 col = cM * I + cH * L * (.55 + uHot * .3) + mix(cD, cM, .5) * Ry + cH * Rc * .5 + cD * Po;
  float k = I * .8 + Ry * .55 + Po * .45; if (k < .003) discard;
  gl_FragColor = vec4(col, min(.92, k));
}`;

// L5: two ribbons in one strip geometry (position: s along, side -1/1, id). uK: 0..1 over its life; uH: H; uSpin. A wide warm band
// with a bright leading edge (read from the steep game camera, where it shows as gold arcs round her)
const RIB_VS = `uniform float uK; uniform float uH; uniform float uSpin; uniform vec2 uR; uniform vec2 uY; uniform float uTurns; varying float vS; varying float vSide;
void main(){
  float s = position.x, sd = position.y, id = position.z;
  float a = id * 3.14159 + s * uTurns * 6.28318 * (id > .5 ? -1. : 1.) + uSpin * (id > .5 ? -1. : 1.);
  float r = mix(uR.x, uR.y, id > .5 ? s : 1. - s) * uH, y = mix(uY.x, uY.y, id > .5 ? 1. - s * .8 : s) * uH;
  vec3 out_ = vec3(cos(a), 0., sin(a)), up = normalize(out_ * .8 + vec3(0., 1., 0.));
  vec3 p = vec3(cos(a) * r, y, sin(a) * r) + up * sd * .1 * uH * (.55 + .45 * sin(3.14159 * s));
  float L = .6, head = uK * (1. + L); vS = (s - (head - L)) / L; vSide = sd;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const RIB_FS = `uniform float uA; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying float vS; varying float vSide;
void main(){
  if (vS < 0. || vS > 1.) discard;
  float body = exp(-vSide * vSide * 2.2), edge = exp(-pow((vSide - .62) / .14, 2.)), along = smoothstep(0., .45, vS) * smoothstep(1., .88, vS);
  float k = (body * .6 + edge) * along * uA; if (k < .003) discard;
  gl_FragColor = vec4((mix(cD, cM, body) * body * .6 + cH * edge) * along * uA, min(.9, k * .7));
}`;

// L6: the shaft: a quad facing the camera (all round), standing up the SCREEN from her feet, so the steep game camera still
// sees a column of light rising (a vertical plane would be seen edge-on from above). x -.5..5, y 0..1; rising light lines in it.
const SHAFT_VS = `varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const SHAFT_FS = `uniform float uA; uniform float uT; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying vec2 vUv;
float h1(float x){ return fract(sin(x * 91.7) * 43758.5); }
void main(){
  float x = vUv.x, y = vUv.y;
  float body = exp(-x * x * 10.) * .5;
  float c = floor(x * 22.), f = fract(x * 22.) - .5, sd = h1(c), line = exp(-f * f * 40.) * step(.35, sd);
  float run = fract(y * .7 - uT * (1.2 + sd) + sd * 7.), streak = smoothstep(0., .3, run) * smoothstep(1., .5, run);
  float ln = line * streak * exp(-x * x * 4.);
  float fy = smoothstep(0., .05, y) * (1. - smoothstep(.45, 1., y)) * (1. - smoothstep(.4, .5, abs(x)));
  float k = (body + ln) * fy * uA; if (k < .003) discard;
  gl_FragColor = vec4((cD * body + mix(cM, cH, .5) * ln * 1.3) * fy * uA, min(.8, k * .6));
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
const RQ = 4.4; // the ground quad's radius in H (the rays reach 4.25 H)

export function installLevelUpFx(g) {
  // particle colours (glowp: c0 -> c1 over its life, x e; a streak's head is drawn up to ~2x, so the cores stay amber-gold)
  const PC = { hi: gc('hi', .85), core: gc('core', .8), amber: gc('amber', .8), deep: gc('deep') };
  const SPARK = [[PC.hi, PC.core], [PC.core, PC.amber], [PC.core, PC.amber], [PC.amber, PC.deep]];
  let M = null; // the three meshes, made once
  const build = () => {
    if (M) return M;
    const sU = { uA: { value: 0 }, uRev: { value: 0 }, uRot: { value: 0 }, uHot: { value: 0 }, uS: { value: .1 }, uPool: { value: 0 }, uPR: { value: .25 }, uRay: { value: 0 }, uRayA: { value: 0 }, ...COLS() };
    const sigil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: SIGIL_VS, fragmentShader: SIGIL_FS, uniforms: sU, ...BLEND }));
    const rU = { uA: { value: 0 }, uK: { value: 0 }, uH: { value: 1.8 }, uSpin: { value: 0 }, uR: { value: new THREE.Vector2(...CFG.ribbons.r) }, uY: { value: new THREE.Vector2(...CFG.ribbons.h) }, uTurns: { value: CFG.ribbons.turns }, ...COLS() };
    const rgeo = ribbonGeo(); rgeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 4);
    const ribbons = new THREE.Mesh(rgeo, new THREE.ShaderMaterial({ vertexShader: RIB_VS, fragmentShader: RIB_FS, uniforms: rU, ...BLEND }));
    const hU = { uA: { value: 0 }, uT: { value: 0 }, ...COLS() };
    const sgeo = new THREE.PlaneGeometry(1, 1); sgeo.translate(0, .5, 0);
    const shaft = new THREE.Mesh(sgeo, new THREE.ShaderMaterial({ vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, uniforms: hU, ...BLEND, depthTest: false }));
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
    el.innerHTML = '<div class="lx-orn"><i></i><b></b><i></i></div><div class="lx-t" data-t="LEVEL UP">LEVEL UP</div><div class="lx-orn"><i></i><b></b><i></i></div>';
    host.appendChild(el); T = { el, w: 0, h: 0, top: 0 }; return T;
  };

  const S = { on: false, t0: 0, level: 0, H: 1.8, P: new THREE.Vector3(), gy: 0, air: false, q: PRESETS.high, reduced: false, cues: 0, last: new THREE.Vector3(), dur: CFG.duration, plays: 0 };
  const _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 0, 1), _hp = new THREE.Vector3();
  const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
  const heightOf = (p) => { const s = p?.rig?.root?.scale?.y || 1; return Math.max(1.2, Math.min(2.8, 1.8 * s)); }; // (her standing height: the rig is ~1.8 m at scale 1)
  const ground = (x, z) => { const y = g.world?.ground?.(x, z); return Number.isFinite(y) ? y : NaN; };
  const ES = { p: [0, 0, 0], v: [0, 0, 0], delay: 0, life: .5, size: .1, shape: 1, gmul: 0, grow: 0, c0: null, c1: null, e: 1, solid: 0, floor: -1e4, trail: .06 }; // (one record, reused)
  const put = (o) => { ES.delay = 0; ES.gmul = 0; ES.grow = 0; ES.solid = .55; ES.floor = -1e4; ES.trail = .06; ES.v = V0; Object.assign(ES, o); emit(g, ES); }; // (solid: the cover, see GOLD)
  const V0 = [0, 0, 0];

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
    sigil.position.set(S.P.x, S.gy + .04, S.P.z); sigil.quaternion.setFromUnitVectors(_up, _n); sigil.scale.setScalar(RQ * H);
    M.sU.uPR.value = 1.25 / RQ;
    ribbons.position.set(S.P.x, S.gy, S.P.z); M.rU.uH.value = H;
    shaft.position.set(S.P.x, S.gy, S.P.z); shaft.scale.set(CFG.shaft.w * H, CFG.shaft.h * H, 1);
    for (const m of M.list) { m.visible = false; g.scene.add(m); }
    S.on = true; update(); return true;
  }

  // the cues that throw particles (glowp), once each, as their time comes (a bit each)
  function cues(ms) {
    const H = S.H, P = S.P, gy = S.gy, q = S.q, R = S.reduced, air = S.air, k = air ? .55 : 1;
    const due = (bit, at) => { if (S.cues & bit || ms < at) return false; S.cues |= bit; return true; };
    if (due(1, 0)) put({ p: [P.x, gy + .15 * H, P.z], life: .35, size: .45 * H, shape: 1, c0: PC.core, c1: PC.amber, e: .8 }); // P1 ignition at her feet
    if (R) {
      if (due(2, 150)) for (let i = 0, n = CFG.reduced.sparks; i < n; i++) { const a = (i + rr(-.3, .3)) / n * PI2, s = rr(1.2, 2.2) * H, [c0, c1] = SPARK[i % 4];
        put({ p: [P.x, gy + .08 * H, P.z], v: [Math.sin(a) * s, .3 * H, Math.cos(a) * s], life: rr(.4, .6), size: .035 * H, shape: 2, gmul: .3, c0, c1, e: 1, floor: gy + .03, trail: .05 }); }
      return;
    }
    // L2: the two rings (glow.js's ground ring, shape 8, as glowRing lays it, in our golds)
    const ring = (r0, r1, life, w, c0, e) => put({ p: [P.x, gy, P.z], life, size: r0 / .72, grow: (r1 - r0) / r0, shape: 8, c0, c1: PC.amber, e, trail: w, solid: .5 });
    if (!air && due(2, CFG.rings.t[0])) ring(CFG.rings.r[0] * H, CFG.rings.r[1] * H, (CFG.rings.t[1] - CFG.rings.t[0]) / 1000, .07, PC.hi, 1);
    if (!air && q.rings > 1 && due(4, 560)) ring(.5 * H, .85 * CFG.rings.r[1] * H, .62, .09, PC.core, 1.05);
    if (q.shaft && due(8, CFG.shaft.t[0] - 255)) { // P2 on: light lines rising from the circle (long trails: they read as columns from above)
      for (let i = 0, n = Math.round(q.embers * .8); i < n; i++) { const a = (i + rr(0, 1)) / n * PI2, r = rr(.55, 1.6) * H;
        put({ p: [P.x + Math.sin(a) * r, gy + rr(0, .15) * H, P.z + Math.cos(a) * r], v: [0, rr(5, 8) * H, 0], delay: rr(0, .8), life: rr(.4, .6), size: .055 * H, shape: 2, c0: PC.hi, c1: PC.amber, e: .75, trail: .22, solid: .45 }); }
    }
    if (due(16, CFG.burst - 40)) { // the peak: a hot warm core at her feet (flash diameter 2.4 H), contained near the ground
      put({ p: [P.x, gy + .25 * H, P.z], delay: .08, life: .45, size: 1.2 * H * k, grow: .35, shape: 4, c0: PC.hi, c1: PC.amber, e: .8 });
      put({ p: [P.x, gy + .2 * H, P.z], delay: .04, life: .7, size: .9 * H * k, grow: .3, shape: 1, c0: PC.core, c1: PC.deep, e: .9 });
    }
    if (due(32, CFG.sparks.t[0])) { // L3: the 360-degree ground burst, front-loaded, stratified angles
      const n = Math.round(q.sparks * k), SP = CFG.sparks;
      for (let i = 0; i < n; i++) {
        const a = (i + rr(-.35, .35)) / n * PI2, v = rr(SP.v[0], SP.v[1]) * H * k, el = rr(SP.elev[0], SP.elev[1]) * Math.PI / 180, [c0, c1] = SPARK[(i * 7) % 4];
        const hi = i % 9 === 0; // (a few minor ones a little higher: up to 1.35 H)
        put({ p: [P.x + Math.sin(a) * .2 * H, gy + rr(SP.h[0], SP.h[1]) * H, P.z + Math.cos(a) * .2 * H], v: [Math.sin(a) * v * Math.cos(el), v * Math.sin(el) * (hi ? 2.6 : 1) + (hi ? .8 * H : .15 * H), Math.cos(a) * v * Math.cos(el)],
          delay: rr(0, .16) * (i % 3 === 0 ? 1 : .35), life: rr(.5, .9), size: rr(.035, .055) * H, shape: 2, gmul: hi ? .35 : .22, c0, c1, e: rr(.9, 1.15), floor: gy + .03, trail: rr(.06, .11) });
      }
      for (let i = 0, n = Math.round(q.sparks * .2 * k); i < n; i++) { const a = rr(0, PI2), v = rr(1.5, 4) * H * k; // little glints between them
        put({ p: [P.x, gy + .1 * H, P.z], v: [Math.sin(a) * v, rr(.1, .5) * H, Math.cos(a) * v], delay: rr(0, .2), life: rr(.4, .75), size: .1 * H, shape: 1, gmul: .2, c0: PC.core, c1: PC.amber, e: .8, floor: gy + .05 }); }
    }
    if (!air && due(64, CFG.streaks.t[0])) { // L4: long thick rays skimming the ground (with the ground quad's own rays)
      const n = q.streaks, ST = CFG.streaks;
      for (let i = 0; i < n; i++) {
        const a = (i + .5 + rr(-.25, .25)) / n * PI2, life = rr(.42, .58), reach = rr(ST.reach[0], ST.reach[1]) * H, v = reach / ((1 - Math.exp(-.9 * life)) / .9);
        put({ p: [P.x + Math.sin(a) * .3 * H, gy + rr(ST.h[0], ST.h[1]) * H, P.z + Math.cos(a) * .3 * H], v: [Math.sin(a) * v, 0, Math.cos(a) * v], delay: rr(0, .06), life, size: rr(.08, .12) * H, shape: 2, c0: i % 3 ? PC.core : PC.hi, c1: PC.amber, e: 1, trail: life * .55 });
      }
    }
    if (due(128, CFG.embers.t[0])) { // L7: gold motes drifting up from the circle
      const n = Math.round(q.embers * k), EM = CFG.embers;
      for (let i = 0; i < n; i++) {
        const a = rr(0, PI2), r = rr(.3, 1.6) * H, el = rr(EM.elev[0], EM.elev[1]) * Math.PI / 180, s = rr(.6, 1.4) * H;
        put({ p: [P.x + Math.sin(a) * r, gy + rr(EM.h[0], EM.h[1]) * H, P.z + Math.cos(a) * r], v: [Math.sin(a) * s * Math.cos(el) * .5, s * Math.sin(el) + .5 * H, Math.cos(a) * s * Math.cos(el) * .5], delay: rr(0, .6), life: rr(.8, 1.5), size: .07 * H, shape: 1, gmul: -.03, c0: i % 2 ? PC.hi : PC.core, c1: PC.amber, e: .9 });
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
    // L1 the sigil, the light pool, the rays (one quad)
    if (S.air) sigil.visible = false;
    else if (R) {
      const a = span(ms, 0, 250) * (1 - span(ms, 650, 950)); sigil.visible = a > 0;
      sU.uS.value = 1.2 / .9 / RQ; sU.uA.value = .9 * a; sU.uRev.value = 1.1; sU.uHot.value = .3 * Math.sin(Math.PI * span(ms, 100, 900)); sU.uRot.value = 0;
      sU.uPool.value = .5 * a; sU.uRay.value = 0; sU.uRayA.value = 0;
    } else {
      const [a0, a1] = CFG.sigil.t, k = span(ms, a0, a1), grow = easeOut(span(ms, a0, 700));
      sigil.visible = ms < a1;
      sU.uS.value = (CFG.sigil.r[0] + (CFG.sigil.r[1] - CFG.sigil.r[0]) * grow) / .9 / RQ;
      const hot = Math.max(0, 1 - Math.abs(ms - CFG.peak) / 260);
      sU.uA.value = (.7 * span(ms, a0, 240) + .3 * span(ms, 240, 640)) * (1 - smooth(span(ms, 1350, a1))) * (1 + .3 * hot) * (k > 0 ? 1 : 0);
      sU.uRev.value = 1.1 * smooth(span(ms, 120, 560)); sU.uHot.value = hot; sU.uRot.value = (ms / 1000) * .35;
      sU.uPool.value = .5 * span(ms, 0, 240) + .3 * hot - .5 * smooth(span(ms, 1000, 1500));
      const [r0, r1] = CFG.streaks.t; sU.uRay.value = easeOut(span(ms, r0 - 30, r1 - 150)); sU.uRayA.value = span(ms, r0 - 30, CFG.peak) * (1 - smooth(span(ms, 1000, r1 + 60)));
    }
    // L5 the ribbons
    const rb = R ? 0 : S.q.ribbons;
    if (rb > 0 && !S.air) {
      const [a0, a1] = CFG.ribbons.t, k = span(ms, a0, a1); ribbons.visible = k > 0 && k < 1;
      rU.uK.value = smooth(k); rU.uSpin.value = k * 2.2; rU.uA.value = CFG.ribbons.alpha * span(ms, a0, a0 + 150) * (1 - span(ms, a1 - 250, a1)) / .75;
      ribbons.geometry.setDrawRange(0, rb === 1 ? 64 * 6 : Infinity);
    } else ribbons.visible = false;
    // L6 the shaft (facing the camera, standing up the screen from her feet)
    if (S.q.shaft && !R) {
      const [a0, a1] = CFG.shaft.t, k = span(ms, a0, a1); shaft.visible = k > 0 && k < 1;
      const cam = g.R?.camera; if (cam) shaft.quaternion.copy(cam.quaternion);
      hU.uA.value = smooth(span(ms, a0, 700)) * (1 - smooth(span(ms, 980, a1))) * (S.air ? .5 : 1) * CFG.shaft.alpha / .3; hU.uT.value = ms / 1000;
    } else shaft.visible = false;
    // L8 the title: its foot just over her head on the screen; below the banner (its medal), inside the screen's margins
    const el = T.el, [t0, t1] = R ? [120, 950] : CFG.title.t, fadeAt = R ? 750 : CFG.title.fadeAt;
    const o = span(ms, t0, t0 + 160) * (1 - smooth(span(ms, fadeAt, t1 + 20)));
    if (o <= 0) { if (el.style.visibility !== 'hidden') { el.style.visibility = 'hidden'; el.style.opacity = '0'; } return; }
    const cam = g.R?.camera; if (!cam) return;
    _hp.set(p.pos.x, p.pos.y + (p.hop || 0) + H * 1.12, p.pos.z).project(cam);
    if (_hp.z > 1) { el.style.visibility = 'hidden'; return; }
    const W = innerWidth, Hh = innerHeight, [s0, s1, s2] = CFG.title.scale;
    let sc = R ? 1 : ms < t0 + 220 ? s0 + (s1 - s0) * easeOut(span(ms, t0, t0 + 220)) : s1 + (s2 - s1) * smooth(span(ms, t0 + 220, t0 + 420));
    if (el.style.visibility !== 'visible') {
      el.style.visibility = 'visible'; T.w = el.offsetWidth; T.h = el.offsetHeight;
      const b = document.querySelector('#banner .levelup'); T.top = b ? b.getBoundingClientRect().bottom + 12 : 0; // (the banner, its medal and line: the title stays under it)
    }
    const m = 16, foot = (-_hp.y * .5 + .5) * Hh - 4, top = Math.max(m, T.top);
    if (foot - T.h * sc < top) sc *= Math.max(.75, (foot - top) / (T.h * sc)); // (too little room over her head: a little smaller)
    const hw = T.w * sc / 2, hh = T.h * sc / 2;
    const x = Math.max(m + hw, Math.min(W - m - hw, (_hp.x * .5 + .5) * W)), y = Math.max(top + hh, Math.min(Hh - m - hh - 120, foot - hh));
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
