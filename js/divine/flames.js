// Roy 07.12 (CAMPAIGN ONLY, DIVINE PATHS; the showpiece The Last Fire: "it has to look like that [the big 06.12 ultimate], only the
// graphics need to look more real"): FIRE as fire. One instanced draw of flame tongues: each an upright sheet standing on the ground,
// a teardrop whose edge is eaten by noise scrolling up it (so it licks and wavers and no two are alike), hot at its foot and heart
// (white, yellow), orange in its body, dark red at its torn edge, growing fast, thinning as it dies, leaning the way it is blown.
// Its body partly COVERS what is behind it (so it reads on pale sand at noon) and its heart adds light. Hundreds make a wall, a
// ring, a spiral or a burning field, in ONE draw call, animated wholly on the GPU from a ring buffer written in place (as
// skillsv4/glow.js's particle draw is; that file is online's and is not touched: this is the campaign's own).
// VISUALS ONLY. PERFORMANCE_RULES: one draw, no allocation per flame or per frame, the program linked at install (warm), hidden
// while no flame lives; no full-screen pass. N flames at most at once (the oldest is overwritten).
import * as THREE from '../three.module.min.js';

export const N = 1536;
let G = null, P = null, puts = 0;
const now = () => G?.time || 0;
const VS = `
attribute vec4 aP; attribute vec4 aV; attribute vec4 aS; uniform float uNow;
varying vec2 vUv; varying float vA; varying float vSeed;
void main(){
  float tau = uNow - aP.w;
  if (tau < 0. || tau > aV.w) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float a = tau / aV.w, grow = smoothstep(0., .16, a); vA = a; vSeed = aS.z; vUv = position.xy;
  float w = aS.x * (.55 + .45 * grow) * (1. - .3 * a), h = aS.y * (.3 + .7 * grow) * (1. - .2 * a);
  vec3 base = aP.xyz + aV.xyz * tau;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cup = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 lean = aV.xyz * .1; lean *= min(1., .5 / max(length(lean), .001));
  vec3 up = normalize(vec3(0., 1., 0.) * .6 + cup * .4 + lean); // (it stands, tipped a little to the eye so a high camera still sees its height, and leans the way it is blown)
  vec3 p = base + right * position.x * w + up * position.y * h;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FS = `
varying vec2 vUv; varying float vA; varying float vSeed; uniform float uNow;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
void main(){
  float y = vUv.y, t = uNow * 3. + vSeed * 40.;
  float sway = (vn(vec2(vSeed * 9., y * 1.6 - t * .55)) - .5) * 1.3 * y * y;  // (the whole tongue bends, more toward its tip)
  float x = vUv.x + sway;
  float n = vn(vec2(x * 2.1 + vSeed * 13., y * 2.6 - t)) * .58 + vn(vec2(x * 5.3 - vSeed * 7., y * 6. - t * 1.9)) * .42;
  float w = .74 * pow(1. - y, .85) * sqrt(smoothstep(0., .2, y));           // (round at the foot, a point at the tip)
  float d = 1. - abs(x) / max(w, .001);
  float life = smoothstep(0., .1, vA) * (1. - smoothstep(.45, 1., vA));
  float heat = (d * (1.05 - y * .6) + (n - .5) * (.5 + 1.1 * y)) * life;      // (hot low and inside; the noise tears it into licks toward the tip)
  float al = smoothstep(.0, .3, heat) * smoothstep(0., .07, y);
  vec3 col = mix(vec3(.62, .05, .01), vec3(1., .32, .03), smoothstep(.05, .34, heat));
  col = mix(col, vec3(1., .62, .1), smoothstep(.3, .6, heat));
  col = mix(col, vec3(1., .9, .55), smoothstep(.62, .95, heat));
  float hot = smoothstep(.5, .95, heat);
  gl_FragColor = vec4(col * al * (1. + .35 * hot), al * mix(.72, .3, hot));   // (premultiplied: the body covers in part, the heart adds)
}`;
function build() {
  if (P) return P;
  const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 1); q.translate(0, .5, 0);
  geo.index = q.index; geo.setAttribute('position', q.getAttribute('position'));
  const A = {}; for (const k of ['aP', 'aV', 'aS']) { const at = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at); A[k] = at; }
  for (let i = 0; i < N; i++) A.aP.array[i * 4 + 3] = -1e9; // (all dead)
  geo.instanceCount = N;
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uNow: { value: 0 } }, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 18; mesh.name = 'cpflames'; mesh.visible = false; mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false;
  P = { mesh, A, cur: 0, lo: Infinity, hi: -1, until: -1, host: null };
  mesh.onBeforeRender = () => { // (what was lit anywhere this frame goes up now, just before the draw)
    mat.uniforms.uNow.value = now();
    if (P.hi >= 0) { for (const k in A) { const a = A[k]; a.clearUpdateRanges(); a.addUpdateRange(P.lo * 4, (P.hi - P.lo + 1) * 4); a.needsUpdate = true; } P.lo = Infinity; P.hi = -1; }
  };
  return P;
}
const UP = { fn: () => { if (!P || !G?.scene) return true; if (P.mesh.parent !== G.scene) G.scene.add(P.mesh); P.mesh.visible = now() < P.until; return true; } };
export function installFlames(g) {
  G = g; build(); if (g.scene && P.mesh.parent !== g.scene) g.scene.add(P.mesh);
  if (P.host !== g.updaters) { P.host = (g.updaters ||= []); P.host.push(UP); }
}
// one tongue of flame standing at (x, y, z): w its half width and h its height (m), life s, delay s from now, (vx, vy, vz) its
// drift (m / s; it leans that way too)
export function put(x, y, z, w = .5, h = 1.6, life = .7, delay = 0, vx = 0, vy = 0, vz = 0) {
  if (!P || !G?.scene) return;
  const i = P.cur, j = i * 4, a = P.A.aP.array, b = P.A.aV.array, c = P.A.aS.array, t = now() + delay; P.cur = (i + 1) % N;
  a[j] = x; a[j + 1] = y; a[j + 2] = z; a[j + 3] = t; b[j] = vx; b[j + 1] = vy; b[j + 2] = vz; b[j + 3] = life; c[j] = w; c[j + 1] = h; c[j + 2] = Math.random(); c[j + 3] = 0;
  if (i < P.lo) P.lo = i; if (i > P.hi) P.hi = i;
  if (t + life + .05 > P.until) P.until = t + life + .05; P.mesh.visible = true; puts++;
}
// PERFORMANCE_RULES 6: the program is linked at install, so the first cast compiles nothing
export async function warm() {
  const ren = G?.R?.renderer, cam = G?.R?.camera; if (!P || !ren?.compileAsync || !cam || !G.scene) return 0;
  const v = P.mesh.visible; P.mesh.visible = true; try { await ren.compileAsync(P.mesh, cam, G.scene); } catch { /* drawn as before */ } P.mesh.visible = v && now() < P.until; return 1;
}
export const stats = () => ({ puts, cap: N, live: !!P?.mesh.visible });
export function clear() { if (!P) return; const a = P.A.aP.array; for (let i = 0; i < N; i++) a[i * 4 + 3] = -1e9; P.lo = 0; P.hi = N - 1; P.until = -1; P.mesh.visible = false; }
