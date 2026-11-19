// Roy 19.11 ("a new, official level-up animation"): the Golden Groundburst, effect VFX-LEVELUP-001. Spec package:
// levelup_ref/docs/SerpentsOath_LevelUp_Implementation_Master_v1.md and config/SerpentsOath_LevelUp_VFX_v1.json (the JSON's
// numbers are the CFG below). It replaces the old level-up look (fx.js levelBurst's pillar and the 40 cube sparks of main.js
// giveExp, and the banner's "LVL UP!" title with its spinning rays, ui.js levelUp); the sound, the banner's level medal and
// its line under it, the cheer pose and every rule of levelling stay as they were.
//
// What plays (times in ms from the level-up, on the game clock g.time: a pause holds it, a slow beat slows it; every frame is
// evaluated from the elapsed time, never counted in frames):
//   L1 sigil    0.08-1.55 s  a Greek-key rune circle on the ground under her feet, opening from 0.45 H to 1.75 H, bright at the
//                            burst, over a warm pool of light at her feet; one flat ground quad (the pattern in the shader: no
//                            texture) laid on the ground's slope. Roy 19.11 (2): "the floor is really pretty": it stays on the floor
//   Roy 19.11 (4): "more shapeless: really light bursting out of you to the sides, with a little light wrapping around you":
//   no discrete rays, sparks, star flare or rings any more; every piece below is soft, feathered light.
//   L3 burst    0.555-1.5 s  the outburst from her WAIST: overlapping wide soft glows flying out to the sides (360 degrees, uneven
//                            reach), growing and fading as they go, so it reads as one expanding haze of light, round a soft
//                            bloom at her waist at the peak (L2's rings, L3's sparks and L4's rays are gone)
//   L5 aura     0.41-1.38 s  soft light wrapping round her body: two wide feathered bands of light curling round her (no edge,
//                            one draw for both) and a soft glow on her body
//   swirl       0.43-1.35 s  Roy 19.11 (2): a column of light 1.3 H tall circling her 1.8 times (a bright core in a soft wide glow,
//                            a light line running up it), trailing a ribbon of light round her (glowp: no draw)
//   L6 shaft    0.405-1.24 s a faint soft glow standing up the screen from her feet (one draw: it faces the camera, so the steep
//                            game camera sees it); no lines in it
//   L7 embers   0.55-2.07 s  a few soft gold motes drifting up from the circle
//   L8 title    0.69-1.70 s  "LEVEL UP" (no number) in heavy gold serif caps (gradient fill, dark outline, warm glow) with a
//                            diamond and thin lines above and below, ANCHORED IN THE WORLD over her head (Roy 19.11: "above the
//                            character, not on the screen"): it follows her, about 1.9 H wide (sized from the camera's
//                            projection each frame, like the names over the players), scale .91 -> 1.04 -> 1 (a DOM element: no draw)
// H is her standing height. Colours: saturated gold and amber that cover the ground under them (see GOLD below: added light
// alone clips to cream-grey in this renderer). No light, no shadow, no
// new post pass, no camera shake; she keeps moving and fighting.
// Cost: the particles (L3, L7, the swirl, the bloom) are all in glow.js's one shared draw (glowp); the ground quad, the ribbons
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

// L1 + the light pool: one flat quad (-1..1, its world radius RQ = 2 H) laid on the ground. In it, in polar coordinates:
//   the rune circle, radius uS of the quad: a Greek-key band (one key a cell, 22 round), border circles, ticks, revealed round
//   the circle by uRev, light uA (uHot: the burst's flare in it);
//   the light pool at her feet (uPool, radius uPR): the warm ground glow;
const SIGIL_VS = `varying vec2 vUv; void main(){ vUv = position.xy; vec4 c = projectionMatrix * modelViewMatrix * vec4(position.xy, 0., 1.); c.z -= .002 * c.w; gl_Position = c; }`;
const SIGIL_FS = `uniform float uA; uniform float uRev; uniform float uRot; uniform float uHot; uniform float uS; uniform float uPool; uniform float uPR;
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
    if (v > -.3 && v < 1.3) { float d = key(vec2(fract(a01 * 22.), v)); L = smoothstep(.13, .02, d) * .8; I += L + exp(-d * d * 35.) * .45; }
    float rg = (ringL(rho, .565, .024) + ringL(rho, .835, .024) + ringL(rho, .37, .02) * .8) * .8; L = max(L, rg); I += rg + ringL(rho, .9, .035) * .6;
    float tk = abs(fract(a01 * 48.) - .5); I += smoothstep(.12, .04, tk) * smoothstep(.40, .43, rho) * smoothstep(.52, .49, rho) * .8;
    I *= smoothstep(uRev, uRev - .06, fract((th + 3.14159) / 6.28318)) * (1. - smoothstep(.93, 1., rho));
    I = min(I, 1.2) * uA; L *= uA;
  }
  float Po = exp(-r * r / max(uPR * uPR, 1e-4) * 1.6) * uPool;
  vec3 col = cM * I + cH * L * (.35 + uHot * .2) + cD * Po;
  float k = I * .8 + Po * .45; if (k < .003) discard;
  gl_FragColor = vec4(col, min(.92, k));
}`;

// L5: the aura's two bands in one strip geometry (position: s along, side -1/1, id). uK: 0..1 over its life; uH: H; uSpin. Wide warm
// light feathered on both sides and along (Roy 19.11 (4): "a little light wrapping around you", no hard edge)
const RIB_VS = `uniform float uK; uniform float uH; uniform float uSpin; uniform vec2 uR; uniform vec2 uY; uniform float uTurns; varying float vS; varying float vSide;
void main(){
  float s = position.x, sd = position.y, id = position.z;
  float a = id * 3.14159 + s * uTurns * 6.28318 * (id > .5 ? -1. : 1.) + uSpin * (id > .5 ? -1. : 1.);
  float r = mix(uR.x, uR.y, id > .5 ? s : 1. - s) * uH, y = mix(uY.x, uY.y, id > .5 ? 1. - s * .8 : s) * uH;
  vec3 out_ = vec3(cos(a), 0., sin(a)), up = normalize(out_ * .8 + vec3(0., 1., 0.));
  vec3 p = vec3(cos(a) * r, y, sin(a) * r) + up * sd * .22 * uH * (.55 + .45 * sin(3.14159 * s));
  float L = .6, head = uK * (1. + L); vS = (s - (head - L)) / L; vSide = sd;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const RIB_FS = `uniform float uA; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying float vS; varying float vSide;
void main(){
  if (vS < 0. || vS > 1.) discard;
  float body = exp(-vSide * vSide * 3.5), along = smoothstep(0., .6, vS) * smoothstep(1., .7, vS); // (feathered across and along: no edge)
  float k = body * along * uA * .55; if (k < .003) discard;
  gl_FragColor = vec4(mix(cD, cM, body) * k * 1.1, min(.6, k * .6));
}`;

// L6: the shaft: a quad facing the camera (all round), standing up the SCREEN from her feet, so the steep game camera still
// sees a column of light rising (a vertical plane would be seen edge-on from above). x -.5..5, y 0..1; soft light only.
const SHAFT_VS = `varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const SHAFT_FS = `uniform float uA; uniform float uT; uniform vec3 cD; uniform vec3 cM; uniform vec3 cH; varying vec2 vUv;
float h1(float x){ return fract(sin(x * 91.7) * 43758.5); }
void main(){
  float x = vUv.x, y = vUv.y;
  float body = exp(-x * x * 7.) * .5;
  float ln = 0.; // (Roy 19.11 (4): no light lines, soft light only)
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
const RQ = 2.0; // the ground quad's radius in H (the rune's 1.75 H and the light pool)
export const SWIRL = { t: [430, 1350], r: .85, turns: 1.8, h: 1.3 }; // Roy 19.11 (2): the light column circling her: when (ms), radius (H), turns, height (H) (coordinator 19.11: taller, brighter, 1.8 turns)
const WAIST = .55; // the burst's height (H): her waist
export const TITLE = { foot: 1.45, w: 1.9, alpha: .9 }; // the world title: its foot over her feet and its text's width, in H, its opacity (Roy 19.11; (4): 10% less opaque)

export function installLevelUpFx(g) {
  // particle colours (glowp: c0 -> c1 over its life, x e; a streak's head is drawn up to ~2x, so the cores stay amber-gold)
  const PC = { hi: gc('hi', .85), core: gc('core', .8), amber: gc('amber', .8), deep: gc('deep') };
    let M = null; // the three meshes, made once
  const build = () => {
    if (M) return M;
    const sU = { uA: { value: 0 }, uRev: { value: 0 }, uRot: { value: 0 }, uHot: { value: 0 }, uS: { value: .1 }, uPool: { value: 0 }, uPR: { value: .25 }, ...COLS() };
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
  // the title (DOM, first in #ui, under the windows; placed in the world each frame): made once
  let T = null;
  const title = () => {
    if (T) return T;
    const ui = document.getElementById('ui'), el = document.createElement('div'); el.className = 'lvlupfx'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="lx-orn"><i></i><b></b><i></i></div><div class="lx-t" data-t="LEVEL UP">LEVEL UP</div><div class="lx-orn"><i></i><b></b><i></i></div>';
    if (ui) ui.prepend(el); else document.body.appendChild(el); T = { el, w: 0, h: 0, tw: 0 }; return T; // (under every window and HUD box, like the names over the players)
  };

  const S = { on: false, t0: 0, level: 0, H: 1.8, P: new THREE.Vector3(), gy: 0, air: false, q: PRESETS.high, reduced: false, cues: 0, last: new THREE.Vector3(), dur: CFG.duration, plays: 0 };
  const _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 0, 1), _hp = new THREE.Vector3(), _hq = new THREE.Vector3(), _r = new THREE.Vector3();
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
    cancel(); build(); title(); S.sw = 0;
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
      if (due(2, 150)) for (let i = 0, n = CFG.reduced.sparks; i < n; i++) { const a = (i + rr(0, 1)) / n * PI2, s = rr(.8, 1.3) * H; // (soft glows, a short way out)
        put({ p: [P.x, gy + WAIST * H, P.z], v: [Math.sin(a) * s, 0, Math.cos(a) * s], life: rr(.45, .6), size: .45 * H, grow: 1, shape: 1, c0: PC.core, c1: PC.amber, e: .22, solid: .2 }); }
      return;
    }
    // Roy 19.11 (4): "more shapeless, really light bursting out of you to the sides": no rings, sparks, rays or star flare; only
    // wide soft glows (shape 1) that overlap, grow and fade, so the eye sees one haze of light, never the pieces
    const wy = gy + WAIST * H; // Roy 19.11 (2): the burst at her waist
    if (due(16, CFG.burst - 40)) { // the peak: a soft bloom at her waist that swells and fades, and a warm glow wrapped round her
      put({ p: [P.x, wy, P.z], delay: .06, life: .55, size: 1.1 * H * k, grow: 1.1, shape: 1, c0: PC.hi, c1: PC.amber, e: .4, solid: .3 });
      put({ p: [P.x, wy, P.z], delay: .02, life: .75, size: .8 * H * k, grow: .6, shape: 1, c0: PC.core, c1: PC.amber, e: .3, solid: .2 });
    }
    if (due(32, CFG.sparks.t[0])) { // L3: the outburst: soft glows flying out to the sides from her waist, uneven reach, overlapping
      const n = Math.round(q.sparks * .16 * k) + 4;
      for (let w = 0; w < 2; w++) for (let i = 0; i < n; i++) { // (two waves: a quick wide one, then a slower, nearer one)
        const a = (i + rr(0, 1)) / n * PI2, life = rr(.55, .8) + w * .15, reach = rr(1.6, 2.8) * H * k * (w ? .6 : 1), v = reach / ((1 - Math.exp(-.9 * life)) / .9);
        put({ p: [P.x + Math.sin(a) * .2 * H, wy + rr(-.12, .12) * H, P.z + Math.cos(a) * .2 * H], v: [Math.sin(a) * v, rr(-.1, .15) * H, Math.cos(a) * v], delay: rr(0, .08) + w * .1,
          life, size: rr(.45, .65) * H, grow: 1.6, shape: 1, c0: i % 3 ? PC.core : PC.hi, c1: PC.amber, e: w ? .2 : .26, solid: .2 });
      }
    }
    if (due(128, CFG.embers.t[0])) { // L7: a few soft gold motes drifting up from the circle
      const n = Math.round(q.embers * .5 * k), EM = CFG.embers;
      for (let i = 0; i < n; i++) {
        const a = rr(0, PI2), r = rr(.3, 1.6) * H, el = rr(EM.elev[0], EM.elev[1]) * Math.PI / 180, s = rr(.6, 1.4) * H;
        put({ p: [P.x + Math.sin(a) * r, gy + rr(EM.h[0], EM.h[1]) * H, P.z + Math.cos(a) * r], v: [Math.sin(a) * s * Math.cos(el) * .5, s * Math.sin(el) + .5 * H, Math.cos(a) * s * Math.cos(el) * .5], delay: rr(0, .6), life: rr(.8, 1.5), size: .12 * H, shape: 1, gmul: -.03, c0: PC.core, c1: PC.amber, e: .45, solid: .3 });
      }
    }
  }

  // Roy 19.11 (2): a small column of light that circles her for a moment (the reference's swirl): a soft glow and a rising light
  // line streamed each 1/60 s of game time along a circle round her (glowp: no draw of its own), leaving a curling trail
  function swirl(ms) {
    if (S.reduced || S.air || !S.q.shaft) return;
    const [a0, a1] = SWIRL.t, H = S.H, P = S.P; if (ms < a0) { S.sw = a0; return; }
    for (; S.sw <= Math.min(ms, a1); S.sw += 1000 / 60) {
      const t = (S.sw - a0) / 1000, k = span(S.sw, a0, a0 + 150) * (1 - span(S.sw, a1 - 250, a1)), ang = t * SWIRL.turns * PI2 / ((a1 - a0) / 1000), r = SWIRL.r * H;
      const x = P.x + Math.sin(ang) * r, z = P.z + Math.cos(ang) * r, y = S.gy + .05 * H, CH = SWIRL.h * H;
      // Roy 19.11 (4): soft light, not a solid band: wide, faint, overlapping glows (no near-white core, no lines)
      for (let j = 0; j < 3; j++) put({ p: [x, y + CH * (j + .5) / 3, z], life: .22, size: .5 * H, shape: 1, c0: PC.hi, c1: PC.core, e: .32 * k, solid: .25 }); // (its light, its height in three)
      put({ p: [x, y + CH * .5, z], life: .3, size: .9 * H, shape: 1, c0: PC.core, c1: PC.amber, e: .12 * k, solid: .1 }); // (its wide haze)
      put({ p: [x, y + CH * .4, z], life: .5, size: .45 * H, shape: 1, c0: PC.core, c1: PC.amber, e: .14 * k, solid: .12 }); // (the soft trail it leaves round her)
      if (((S.sw - a0) / (1000 / 60) | 0) % 3 === 0) put({ p: [P.x, S.gy + (.3 + .25 * ((S.sw / 50 | 0) % 3)) * H, P.z], life: .35, size: .75 * H, shape: 1, c0: PC.core, c1: PC.amber, e: .16 * k, solid: .15 }); // (the aura: soft light on her body)
    }
  }
  function update() {
    if (!S.on) return;
    const p = g.player, ms = ((g.time || 0) - S.t0) * 1000;
    if (!p || g.state !== 'play' || g.cutscene || p.pos.distanceToSquared(S.last) > 30 * 30) { cancel(); return; } // (a scene, the title, a travel)
    S.last.copy(p.pos);
    if (ms >= S.dur) { cancel(); return; }
    cues(ms); swirl(ms);
    const { sigil, ribbons, shaft, sU, rU, hU } = M, H = S.H, R = S.reduced;
    // L1 the sigil, the light pool, the rays (one quad)
    if (S.air) sigil.visible = false;
    else if (R) {
      const a = span(ms, 0, 250) * (1 - span(ms, 650, 950)); sigil.visible = a > 0;
      sU.uS.value = 1.2 / .9 / RQ; sU.uA.value = .9 * a; sU.uRev.value = 1.1; sU.uHot.value = .3 * Math.sin(Math.PI * span(ms, 100, 900)); sU.uRot.value = 0;
      sU.uPool.value = .5 * a;
    } else {
      const [a0, a1] = CFG.sigil.t, k = span(ms, a0, a1), grow = easeOut(span(ms, a0, 700));
      sigil.visible = ms < a1;
      sU.uS.value = (CFG.sigil.r[0] + (CFG.sigil.r[1] - CFG.sigil.r[0]) * grow) / .9 / RQ;
      const hot = Math.max(0, 1 - Math.abs(ms - CFG.peak) / 260);
      sU.uA.value = (.7 * span(ms, a0, 240) + .3 * span(ms, 240, 640)) * (1 - smooth(span(ms, 1350, a1))) * (1 + .1 * hot) * (k > 0 ? 1 : 0);
      sU.uRev.value = 1.1 * smooth(span(ms, 120, 560)); sU.uHot.value = hot; sU.uRot.value = (ms / 1000) * .35;
      sU.uPool.value = .28 * span(ms, 0, 240) + .12 * hot - .28 * smooth(span(ms, 1000, 1500));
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
    // L8 the title (Roy 19.11: "above the character, nicely, not on the screen itself"): a label in the world over her head, like
    // the names over the players (online/overhead.js) but grand: its foot TITLE.foot H over her feet, its text TITLE.w H wide in
    // the world (about 4x her width; coordinator 19.11: 1.6x the first size), so it follows her and grows and shrinks with the camera's distance like she does
    const el = T.el, [t0, t1] = R ? [120, 950] : CFG.title.t, fadeAt = R ? 750 : CFG.title.fadeAt;
    const o = span(ms, t0, t0 + 160) * (1 - smooth(span(ms, fadeAt, t1 + 20)));
    if (o <= 0) { if (el.style.visibility !== 'hidden') { el.style.visibility = 'hidden'; el.style.opacity = '0'; } return; }
    const cam = g.R?.camera; if (!cam) return;
    const fy = p.pos.y + (p.hop || 0) + H * TITLE.foot;
    _hp.set(p.pos.x, fy, p.pos.z).project(cam); if (_hp.z > 1) { el.style.visibility = 'hidden'; return; }
    const W = innerWidth, Hh = innerHeight, fx = (_hp.x * .5 + .5) * W, fyS = (-_hp.y * .5 + .5) * Hh;
    _r.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(H * TITLE.w); _hq.set(p.pos.x + _r.x, fy + _r.y, p.pos.z + _r.z).project(cam); // (its width in the world, on the screen)
    const wantPx = Math.hypot(((_hq.x - _hp.x) * .5) * W, ((_hq.y - _hp.y) * .5) * Hh);
    if (el.style.visibility !== 'visible') { el.style.visibility = 'visible'; T.w = el.offsetWidth; T.h = el.offsetHeight; T.tw = el.querySelector('.lx-t').offsetWidth || T.w; }
    const [s0, s1, s2] = CFG.title.scale, anim = R ? 1 : ms < t0 + 220 ? s0 + (s1 - s0) * easeOut(span(ms, t0, t0 + 220)) : s1 + (s2 - s1) * smooth(span(ms, t0 + 220, t0 + 420));
    const sc = wantPx / T.tw * anim, hw = T.w * sc / 2, hh = T.h * sc / 2, m = 8;
    const x = Math.max(m + hw, Math.min(W - m - hw, fx)), y = Math.max(m + hh, fyS - hh);
    el.style.opacity = (o * TITLE.alpha).toFixed(3); el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${sc.toFixed(4)})`;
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
