// Roy 07.12 (CAMPAIGN ONLY, DIVINE PATHS; the showpiece The Last Fire: "it has to look like that [the big 06.12 ultimate], only the
// graphics need to look more real"): FIRE as fire. One instanced draw of flame tongues: each an upright sheet standing on the ground,
// a teardrop whose edge is eaten by noise scrolling up it (so it licks and wavers and no two are alike), hot at its foot and heart
// (white, yellow), orange in its body, dark red at its torn edge, growing fast, thinning as it dies, leaning the way it is blown.
// Its body partly COVERS what is behind it (so it reads on pale sand at noon) and its heart adds light. Hundreds make a wall, a
// ring, a spiral or a burning field, in ONE draw call, animated wholly on the GPU from a ring buffer written in place (as
// skillsv4/glow.js's particle draw is; that file is online's and is not touched: this is the campaign's own).
// Also here (v2): fire on the GROUND, two pooled flat pieces: the vortex and the scorch (see their section below).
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
const UP = { fn: (dt) => { if (!P || !G?.scene) return true; if (P.mesh.parent !== G.scene) G.scene.add(P.mesh); P.mesh.visible = now() < P.until; if (GLIVE.length) gstep(dt); return true; } };
export function installFlames(g) {
  G = g; build(); gbuild(); if (g.scene && P.mesh.parent !== g.scene) g.scene.add(P.mesh);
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
// ---------------------------------------------------------------- fire on the GROUND: the vortex and the scorch (Roy 07.12, v2)
// Two large forms the 06.12 look had as flat drawn shapes (the spiral swirl, the scar disc with its crack star), drawn as fire:
//   kind 0, the VORTEX   three arms of fire wound round a point and turning, torn by noise flowing along them: white-hot spine,
//                        orange body, red edge, rings of heat on its rim. Large and short-lived (under a second).
//   kind 1, the SCORCH   burnt ground: a char with a torn edge, cracked (cells and a few long radial cracks); the cracks GLOW
//                        (white-hot, then orange, then red) and cool to black, coals glow in the char; it can be reheated.
// A pool of GN flat pieces laid on the ground's slope (one program for both kinds, linked at install; one draw each while alive).
const GN = 8, GP = [], GLIVE = [];
const GVS = `
uniform vec2 uG; varying vec2 vUv;
void main(){
  vUv = position.xy;
  vec4 w = modelMatrix * vec4(position.x, 0., position.y, 1.);
  w.y += (position.x * uG.x + position.y * uG.y) * modelMatrix[0][0];       // (laid along the ground's slope)
  vec4 c = projectionMatrix * viewMatrix * w; c.z -= .003 * c.w; gl_Position = c; // (pulled toward the eye: rolling ground does not cut it)
}`;
const GFS = `
varying vec2 vUv; uniform float uT; uniform float uKind; uniform float uA; uniform float uI; uniform float uRot; uniform float uHeat; uniform float uSeed; uniform float uFade;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 17.3)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
vec3 fire(float h){ vec3 c = mix(vec3(.5, .03, .01), vec3(1., .3, .02), smoothstep(.05, .32, h)); c = mix(c, vec3(1., .66, .12), smoothstep(.3, .6, h)); return mix(c, vec3(1., .97, .8), smoothstep(.6, .95, h)); }
void main(){
  float r = length(vUv), th = atan(vUv.y, vUv.x);
  if (r > 1.) discard;
  if (uKind < .5) {
    float rr = r / max(uA, .02);
    float ph = (th * 3. + r * 15. - uRot) / 6.2832, a = fract(ph);
    float n = vn(vec2(r * 9. - uT * 4., a * 3. + floor(ph) * 1.7)) * .6 + vn(vec2(r * 21. - uT * 7., a * 8.)) * .4;
    float band = 1. - abs(a - .5) * 2. + (n - .5) * .8;
    float env = smoothstep(1., .7, rr) * smoothstep(.03, .16, r);
    float heat = smoothstep(.3, 1.05, band) * env * (1.2 - .45 * rr);
    float rings = exp(-pow((rr - .95) / .022, 2.)) + .7 * exp(-pow((rr - .8) / .028, 2.)) + .45 * exp(-pow((rr - .64) / .03, 2.));
    heat = max(heat, rings * (.45 + .4 * n) * step(rr, 1.05)) * uI;
    float al = smoothstep(.02, .3, heat), hot = smoothstep(.55, .95, heat);
    gl_FragColor = vec4(fire(heat) * al * (1. + .4 * hot), al * mix(.75, .3, hot));
    return;
  }
  float n = vn(vUv * 3. + uSeed * 9.) * .6 + vn(vUv * 8. + uSeed * 3.) * .4;
  float body = smoothstep(1., .5, r + (n - .5) * .4);
  vec2 q = vUv * 4.2 + uSeed * 10., ip = floor(q), fp = fract(q); float f1 = 9., f2 = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); float d = length(g + hash2(ip + g) - fp); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  float patchy = smoothstep(.35, .7, vn(vUv * 2.3 + uSeed * 31.));                       // (the crust breaks here and there, not as a net)
  float cell = (1. - smoothstep(0., .045, f2 - f1)) * patchy;
  float ray = 1. - smoothstep(0., .02, abs(sin(th * 3.5 + uSeed * 6. + (n - .5) * 1.6)) * r); // (seven long cracks from its heart)
  float crack = max(cell * .7, ray) * smoothstep(.95, .3, r + (n - .5) * .3);
  float heat = uHeat * (crack * (1.1 - .5 * r) + .22 * smoothstep(.6, 0., r) * (.4 + n));
  float cover = max(body * (.42 + .2 * n), crack * body * .85) * uFade;
  vec3 col = vec3(.1, .06, .045) * (.6 + .5 * n) * (1. - crack * .6);
  float g = smoothstep(.06, .55, heat);
  gl_FragColor = vec4(col * cover + fire(heat) * g * uFade * (1. + .4 * smoothstep(.6, 1., heat)), cover);
}`;
function gbuild() {
  if (GP.length) return;
  const geo = new THREE.PlaneGeometry(2, 2);
  for (let i = 0; i < GN; i++) {
    const mat = new THREE.ShaderMaterial({ vertexShader: GVS, fragmentShader: GFS, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide,
      uniforms: { uG: { value: new THREE.Vector2() }, uT: { value: 0 }, uKind: { value: 0 }, uA: { value: 1 }, uI: { value: 1 }, uRot: { value: 0 }, uHeat: { value: 1 }, uSeed: { value: 0 }, uFade: { value: 1 } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 17; m.name = 'cpground'; m.visible = false; m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
    GP.push({ m, U: mat.uniforms, busy: false, kind: 0, t: 0, life: 1, born: 0, spin: 0, rot: 0, heat: 1, hot: 0, cool: 2, fol: null });
  }
}
function gtake(x, y, z, r) {
  gbuild(); let best = null; for (const k of GP) { if (!k.busy) { best = k; break; } if (!best || k.born < best.born) best = k; }
  if (!best.busy) GLIVE.push(best);
  const W = G.world, m = best.m, d = Math.min(r, 4); best.busy = true; best.t = 0; best.born = now(); best.fol = null;
  let gx = 0, gz = 0; if (W?.ground) { gx = (W.ground(x + d, z) - W.ground(x - d, z)) / (2 * d); gz = (W.ground(x, z + d) - W.ground(x, z - d)) / (2 * d); if (!(Math.abs(gx) < 1 && Math.abs(gz) < 1)) gx = gz = 0; }
  best.U.uG.value.set(gx, gz); best.U.uSeed.value = Math.random(); best.U.uFade.value = 0;
  if (m.parent !== G.scene) G.scene.add(m);
  m.position.set(x, y + .22, z); m.scale.set(r, 1, r); m.updateMatrix(); m.matrixWorld.copy(m.matrix); m.visible = false;
  return best;
}
// the vortex round (x, z), R m wide at its full size, for life s, turning spin rad / s; fol: a position it rides ({ x, y, z })
export function vortex(x, y, z, R = 7, life = .8, spin = -5.5, fol = null) {
  if (!G?.scene) return null; const k = gtake(x, y, z, R); k.kind = 0; k.life = life; k.spin = spin; k.rot = Math.random() * 6; k.fol = fol; k.U.uKind.value = 0; return k;
}
// burnt, cracked ground at (x, z), r m: its cracks glow for hot s and cool over cool s; the whole fades out in the last 25% of life.
// The record's .heat may be set back to 1 later (a new blow reheats it: .t0 = its .t then)
export function scorch(x, y, z, r = 2, life = 4, hot = .4, cool = 2.2) {
  if (!G?.scene) return null; const k = gtake(x, y, z, r); k.kind = 1; k.life = life; k.hot = hot; k.cool = cool; k.t0 = 0; k.U.uKind.value = 1; return k;
}
export function reheat(k) { if (k && k.busy && k.kind === 1) k.t0 = k.t; }
function gstep(dt) {
  for (let i = GLIVE.length - 1; i >= 0; i--) {
    const k = GLIVE[i], U = k.U, m = k.m; k.t += dt; const q = k.t / k.life;
    if (q >= 1 || m.parent !== G.scene) { k.busy = false; m.visible = false; k.fol = null; GLIVE.splice(i, 1); continue; }
    m.visible = true; U.uT.value = now();
    if (k.kind === 0) {
      k.rot += k.spin * 3 * dt; U.uRot.value = k.rot; const a = Math.min(1, k.t / .32); U.uA.value = 1 - (1 - a) * (1 - a) * (1 - a);
      U.uI.value = Math.min(1, k.t / .1) * (q > .6 ? 1 - (q - .6) / .4 : 1);
      if (k.fol) { m.position.set(k.fol.x, k.fol.y + .22, k.fol.z); m.updateMatrix(); m.matrixWorld.copy(m.matrix); }
    } else {
      const h = k.t - k.t0; U.uHeat.value = h < k.hot ? 1.1 : Math.max(0, 1.1 * (1 - (h - k.hot) / k.cool) ** 1.6);
      U.uFade.value = Math.min(1, k.t / .12) * (q > .75 ? 1 - (q - .75) / .25 : 1);
    }
  }
}
// PERFORMANCE_RULES 6: the program is linked at install, so the first cast compiles nothing
export async function warm() {
  const ren = G?.R?.renderer, cam = G?.R?.camera; if (!P || !ren?.compileAsync || !cam || !G.scene) return 0;
  const v = P.mesh.visible; P.mesh.visible = true; try { await ren.compileAsync(P.mesh, cam, G.scene); } catch { /* drawn as before */ } P.mesh.visible = v && now() < P.until; 
  const gm = GP[0].m, gv = gm.visible; if (gm.parent !== G.scene) G.scene.add(gm); if (!gv) { gm.scale.setScalar(1e-4); gm.updateMatrix(); gm.matrixWorld.copy(gm.matrix); } gm.visible = true; try { await ren.compileAsync(gm, cam, G.scene); } catch { /* drawn as before */ } gm.visible = gv; return 2;
}
export const stats = () => ({ puts, cap: N, live: !!P?.mesh.visible, ground: GLIVE.length, groundCap: GN });
export function clear() { if (!P) return; const a = P.A.aP.array; for (let i = 0; i < N; i++) a[i * 4 + 3] = -1e9; P.lo = 0; P.hi = N - 1; P.until = -1; P.mesh.visible = false; for (const k of GLIVE) { k.busy = false; k.m.visible = false; k.fol = null; } GLIVE.length = 0; }
