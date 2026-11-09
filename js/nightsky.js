// The night sky for the game camera (round 59, Roy: "I want to SEE the stars and the moon at night"). The high game camera
// never sees above the horizon, so the sky dome (skydome.js) is hidden in play. This is a screen layer instead: one
// full-screen quad drawn into the game's own pixel target right after the scene (render.js renderHooks.post), before the
// post pass, so its pixels get the same grid, grade and dither as everything else:
// - a pixel star field (one game pixel each, a few brighter crosses, cool and warm tints), twinkling, strongest toward the
//   top of the screen and fading out toward the middle where she stands, so it never hides play;
// - the moon: a pixel disc with its phase, seas and a dithered banded halo, near the top of the screen, crossing it slowly
//   from east to west with the hour (the sky's own moon path), rising in at dusk and fading out at dawn;
// - a faint navy veil at the very top edge, so the stars read as sky.
// Its strength is the sky's own (SKY_U.uStarK / uMoonK: the night, rain, realms without an open sky), and it fades out in
// cutscenes, in low camera shots (where the real dome shows) and off play. Twinkle is off for prefers-reduced-motion; the
// low quality tier draws fewer stars. Parallax: the field shifts a little with the camera (her walk, the Hades lean).
// One draw call while it shows, none when it doesn't; nothing allocated per frame.
import * as THREE from './three.module.min.js';
import { renderHooks, GFX } from './render.js';
import { SKY_U } from './skydome.js';

const VS = `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`;
const FS = `
uniform vec2 uRes; uniform vec2 uOff; uniform float uK; uniform float uMK; uniform float uT; uniform float uTw; uniform float uDens;
uniform vec2 uMoon; uniform float uMR; uniform float uPhase; uniform vec3 uMoonC;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bay(vec2 a){ a = floor(mod(a, 2.)); return a.x * .5 + a.y * .25 + (a.x == a.y ? 0. : .5) ; }
void main(){
  vec2 p = floor(gl_FragCoord.xy), uv = p / uRes;
  vec3 col = vec3(0.); float a = 0.;
  // where the sky may show: the top of the screen, away from the middle (her)
  vec2 cq = (uv - vec2(.5, .44)) * vec2(uRes.x / uRes.y, 1.);
  float mask = smoothstep(.38, .82, uv.y) * smoothstep(.2, .55, length(cq));
  mask = max(mask, smoothstep(.62, 1.05, length(cq)) * .55); // and a little in the far corners
  if (uK > .01 && mask > .01) {
    // the veil: two dithered bands of night navy at the top edge
    float vb = step(.94 + bay(p) * .03, uv.y) * .22 + step(.88 + bay(p) * .03, uv.y) * .12;
    col = vec3(.05, .08, .22); a = vb * uK;
    vec2 q = p + uOff, cell = floor(q / 5.); float h = h2(cell);
    if (h > uDens) {
      vec2 sp = cell * 5. + floor(vec2(h2(cell + 3.1), h2(cell + 7.7)) * 4.) + .5, d = abs(q - sp);
      float big = step(.965, h), dot1 = step(max(d.x, d.y), .5), arm = big * step(min(d.x, d.y), .5) * step(max(d.x, d.y), 1.5);
      float tw = mix(.8, .55 + .45 * sin(uT * (1.3 + h * 3.) + h * 50.), uTw);
      float s = min(1., max(dot1, arm * .6) * tw * (.8 + .2 * big + .25 * fract(h * 17.)));
      vec3 sc = mix(vec3(.82, .88, 1.), vec3(1., .93, .8), step(.6, fract(h * 31.)));
      float sa = s * mask * uK;
      col = mix(col, sc, sa / max(sa + a * (1. - sa), 1e-4)); a = sa + a * (1. - sa);
    }
  }
  if (uMK > .01) {
    vec2 m = (p + .5 - uMoon) / uMR; float md = length(m);
    // the halo: dithered bands, cool
    float j = (bay(p) - .5) * .35;
    float ha = (step(md + j, 3.6) * .09 + step(md + j, 2.4) * .12 + step(md + j, 1.55) * .16) * uMK;
    if (ha > 0.) { col = mix(col, uMoonC, ha / max(ha + a * (1. - ha), 1e-4)); a = ha + a * (1. - ha); }
    if (md < 1.) {
      vec3 nrm = vec3(m, sqrt(1. - md * md));
      float ph = uPhase * 6.2832, lit = step(0., dot(nrm, vec3(sin(ph), 0., -cos(ph))));
      float mare = max(step(length(m - vec2(-.28, .22)), .36), max(step(length(m - vec2(.24, -.12)), .26), step(length(m - vec2(.06, .5)), .16)));
      vec3 mc = mix(vec3(.86, .93, 1.), vec3(.6, .68, .86), mare);
      mc = mix(mc, mc * .84, step(.8, md));
      vec3 mcol = mix(vec3(.16, .2, .36), mc, lit);
      col = mcol; a = max(a, uMK * mix(.85, 1., lit));
    }
  }
  if (a < .003) discard;
  gl_FragColor = vec4(col, a);
}`;

export const NIGHT = { k: 0, on: false, calls: 0, off: false }; // (tests read it: the layer's strength now, whether it drew; off: a switch)
export function installNightSky(g) {
  const U = {
    uRes: { value: new THREE.Vector2(4, 4) }, uOff: { value: new THREE.Vector2() }, uK: { value: 0 }, uMK: { value: 0 }, uT: { value: 0 }, uTw: { value: 1 }, uDens: { value: .8 },
    uMoon: { value: new THREE.Vector2() }, uMR: { value: 6 }, uPhase: SKY_U.uPhase, uMoonC: SKY_U.uMoonC,
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, depthTest: false, depthWrite: false, transparent: true, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // (the target's alpha is left as the scene left it)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let fade = 0, last = performance.now();
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  renderHooks.post.push((R) => {
    NIGHT.on = false;
    if (R !== g.R || NIGHT.off) return;
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
    const sky = g.world?.sky, c = R.camera;
    const e = c.matrixWorld.elements; // (the camera looks along its -Z: how far down it looks is e[9])
    const look = ss(.5, .7, e[9]); // the high game camera (looking well down): 1; a low talk / boat shot (the dome shows): 0
    const want = sky && g.state === 'play' && !g.cutscene ? look : 0;
    fade += (want - fade) * Math.min(1, dt * 3);
    const night = sky ? sky.night : 0;
    const k = fade * SKY_U.uStarK.value, mk = fade * SKY_U.uMoonK.value * ss(.15, .7, night); // (rain and realms are in the sky's own values)
    NIGHT.k = k;
    if (k < .01 && mk < .01) return;
    U.uK.value = k; U.uMK.value = mk; U.uRes.value.set(R.w, R.h);
    U.uT.value = (U.uT.value + dt) % 628.32; U.uTw.value = still ? 0 : 1; U.uDens.value = GFX.tier === 'low' ? .88 : .8;
    // parallax: the camera's place along its own right and up axes, a quarter of a game pixel per metre (wrapped on whole cells)
    const px = c.position.x, py = c.position.y, pz = c.position.z;
    U.uOff.value.set(((px * e[0] + py * e[1] + pz * e[2]) * .25) % 500, ((px * e[4] + py * e[5] + pz * e[6]) * .25) % 500);
    // the moon: up from 19:18 to 06:18 (sky.js), crossing the top of the screen from right (east) to left, highest at mid-night
    const mp = Math.min(1, Math.max(0, (((sky?.hour ?? 0) + 24 - 19.3) % 24) / 11));
    U.uMR.value = Math.max(5, Math.round(R.h * .036));
    U.uMoon.value.set(Math.round(R.w * (.64 - .3 * mp)), Math.round(R.h * (.78 + .08 * Math.sin(mp * Math.PI))));
    const r = R.renderer, ac = r.autoClear; r.autoClear = false;
    try { r.render(scene, cam); } finally { r.autoClear = ac; }
    NIGHT.on = true; NIGHT.calls++; NIGHT.mx = U.uMoon.value.x / R.w;
  });
  return NIGHT;
}
