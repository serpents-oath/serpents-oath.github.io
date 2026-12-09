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
varying vec2 vUv; varying float vA; varying float vSeed; varying float vK;
void main(){
  float tau = uNow - aP.w;
  if (tau < 0. || tau > aV.w) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float a = tau / aV.w, grow = smoothstep(0., .16, a); vA = a; vSeed = aS.z; vUv = position.xy; vK = aS.w;
  float w = aS.x * (.55 + .45 * grow) * (1. - .3 * a), h = aS.y * (.3 + .7 * grow) * (1. - .2 * a);
  if (aS.w > .5) { // (the other matters: KINDS below)
    float k = aS.w;
    if (k < 1.5) { w = aS.x * (.5 + .7 * a); h = aS.y * sin(3.1416 * min(1., .15 + a * .8)); }        // water: thrown up, falls back
    else if (k < 2.5) { w = aS.x * (.6 + .6 * a); h = aS.y * (.75 + .25 * a); }                          // wind: a twist that widens
    else if (k < 3.5) { w = aS.x; h = aS.y; }                                                            // lightning: there at once
    else if (k > 3.5 && k < 4.5 || k > 6.5) { w = aS.x * (.45 + .85 * sqrt(a)); h = aS.y * (.45 + .7 * sqrt(a)); } // dust: billows out
  }
  vec3 base = aP.xyz + aV.xyz * tau;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cup = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 lean = aV.xyz * .1; lean *= min(1., .5 / max(length(lean), .001));
  vec3 up = normalize(vec3(0., 1., 0.) * .6 + cup * .4 + lean); // (it stands, tipped a little to the eye so a high camera still sees its height, and leans the way it is blown)
  vec3 p = base + right * position.x * w + up * position.y * h;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FS = `
varying vec2 vUv; varying float vA; varying float vSeed; varying float vK; uniform float uNow;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
vec3 ramp4(vec3 a, vec3 b, vec3 c, vec3 d, float h){ vec3 o = mix(a, b, smoothstep(.05, .34, h)); o = mix(o, c, smoothstep(.3, .6, h)); return mix(o, d, smoothstep(.62, .95, h)); }
void other();
void main(){
  if (vK > .5) { other(); return; }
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
}
// KINDS (v3, Roy 08.12 "run on all the skills"): the same sheet standing on the ground, drawn as each element's own matter
void other(){
  float y = vUv.y, k = vK, t = uNow * 3. + vSeed * 40.;
  float life = smoothstep(0., .1, vA) * (1. - smoothstep(.45, 1., vA));
  if (k < 1.5) { // 1 WATER: a sheet of water thrown up: a deep translucent body lighter toward its crest, white foam breaking on the
    // crest and the torn edge, drops flung off the top
    float x = vUv.x + (vn(vec2(vSeed * 9., y * 1.2 - t * .25)) - .5) * .45 * y;
    float wp = (.62 + .3 * sin(3.1416 * y) - .5 * y * y) * smoothstep(0., .08, y);
    float n = vn(vec2(x * 2. + vSeed * 13., y * 2.2 - t * .55)) * .7 + vn(vec2(x * 5. - vSeed * 7., y * 5. - t * 1.1)) * .3;
    float d = 1. - abs(x) / max(wp, .001), body = d + (n - .5) * (.35 + .8 * y);
    float drops = step(.8, vn(vec2(x * 13. + vSeed * 3., y * 13. - t * 2.))) * smoothstep(.55, .95, y) * step(-.6, d) * step(d, .1);
    float al = max(smoothstep(0., .3, body), drops) * life * smoothstep(0., .04, y);
    float foam = max(smoothstep(.5, .95, y + (n - .5) * .5) * smoothstep(.3, .65, n) + smoothstep(.16, 0., body) * .7, drops);
    vec3 col = mix(vec3(.03, .24, .5), vec3(.12, .55, .82), smoothstep(-.2, .7, y * .6 + n * .5 - d * .3));
    col = mix(col, vec3(.94, .99, 1.), clamp(foam, 0., 1.));
    gl_FragColor = vec4(col * al, al * mix(.72, .92, clamp(foam, 0., 1.))); return;
  }
  if (k < 2.5) { // 2 WIND: a twist of air: two pale ribbons winding up round each other, streaked along their run, a grey-green shade
    float s = 0.;
    for (int i = 0; i < 2; i++) { float ph = y * 7. - t * 1.7 + vSeed * 6. + float(i) * 3.1416, xc = sin(ph) * .55 * (.45 + .55 * y);
      float th = .19 + .2 * y, d = abs(vUv.x - xc) / th, front = .55 + .45 * cos(ph);
      s = max(s, (1. - smoothstep(.4, 1., d)) * (.35 + .65 * front) * (.55 + .45 * vn(vec2(vUv.x * 3. + vSeed, y * 14. - t * 4.)))); }
    float al = min(1., s * 1.35) * life * smoothstep(0., .1, y) * smoothstep(1., .82, y);
    vec3 col = mix(vec3(.16, .34, .33), vec3(.9, 1., .97), smoothstep(.5, 1., s));
    gl_FragColor = vec4(col * al, al * .92); return;
  }
  if (k < 3.5) { // 3 LIGHTNING: a forked bolt: a white-hot jagged core, a blue glow round it, a branch off it, flickering (re-struck)
    float fl = floor(uNow * 14. + vSeed * 7.), env = smoothstep(0., .04, vA) * (1. - vA * vA);
    float xp = (vn(vec2(y * 5. + vSeed * 31., fl * .37)) - .5) * .85 + (vn(vec2(y * 19. + vSeed * 7., fl * .61)) - .5) * .28;
    xp *= smoothstep(-.1, .25, y);
    float yb = .3 + .45 * hash(vec2(vSeed, 3.)), dir = hash(vec2(vSeed, 5.)) < .5 ? -1. : 1.;
    float xb0 = (vn(vec2(yb * 5. + vSeed * 31., fl * .37)) - .5) * .85 + (vn(vec2(yb * 19. + vSeed * 7., fl * .61)) - .5) * .28;
    float by = (yb - y) / .32, xb = xb0 + dir * by * .5 + (vn(vec2(y * 23. + vSeed, fl)) - .5) * .14;
    float d = abs(vUv.x - xp), db = by < 0. || by > 1. ? 9. : abs(vUv.x - xb);
    float flick = .5 + .5 * step(.3, hash(vec2(fl, vSeed))), tip = smoothstep(1., .93, y);
    float core = exp(-d * d * 300.) + .6 * exp(-db * db * 450.) * (1. - max(by, 0.)), glo = exp(-d * 5.) + .45 * exp(-db * 7.) * (1. - max(by, 0.));
    float I = (core + glo * .55) * flick * env * tip;
    vec3 col = mix(vec3(.3, .26, .95), vec3(.6, .7, 1.), smoothstep(.25, .9, I)); col = mix(col, vec3(1.), smoothstep(.95, 1.4, I));
    gl_FragColor = vec4(col * min(1.5, I), clamp(glo * .6 * flick * env * tip, 0., .7)); return;
  }
  if (k < 4.5 || k > 6.5) { // 4 EARTH / 7 NEUTRAL: a billow of dust: lit on top, shaded under, its edge torn, spreading and thinning
    vec2 q = vec2(vUv.x, (y - .42) * 1.5);
    float n = vn(q * 3. + vec2(vSeed * 13., -t * .2)) * .6 + vn(q * 7. + vec2(-vSeed * 7., -t * .45)) * .4;
    float r = length(q) + (n - .5) * .6, body = smoothstep(.85, .4, r);
    float fade = smoothstep(0., .08, vA) * (1. - smoothstep(.3, 1., vA)), lit = clamp(.5 + q.y * .7 + (n - .5) * .7, 0., 1.);
    vec3 col = k < 4.5 ? mix(vec3(.24, .17, .1), vec3(.62, .5, .34), lit) : mix(vec3(.5, .45, .38), vec3(.95, .92, .84), lit);
    float al = body * fade * .94; gl_FragColor = vec4(col * al, al); return;
  }
  // 5 LIGHT / 6 DARK: the tongue's own form (as fire), drawn as radiance (a white heart, gold, an amber rim, rays climbing it) or as
  // shadow (an ink heart that covers, violet body, a lilac rim that glows)
  float dk = step(5.5, k), tt = t * (1. - .5 * dk);
  float sway = (vn(vec2(vSeed * 9., y * 1.6 - tt * .55)) - .5) * 1.3 * y * y, x = vUv.x + sway;
  float n = vn(vec2(x * 2.1 + vSeed * 13., y * 2.6 - tt)) * .58 + vn(vec2(x * 5.3 - vSeed * 7., y * 6. - tt * 1.9)) * .42;
  float w = .74 * pow(1. - y, .85) * sqrt(smoothstep(0., .2, y)), d = 1. - abs(x) / max(w, .001);
  float heat = (d * (1.05 - y * .6) + (n - .5) * (.5 + 1.1 * y) * (1. + .5 * dk)) * life;
  float al = smoothstep(0., .3 + .15 * dk, heat) * smoothstep(0., .07, y);
  if (dk < .5) {
    float rays = vn(vec2(x * 11. + vSeed * 5., y * .7 - tt * .35));
    heat += (rays - .5) * .25 * life;
    vec3 col = ramp4(vec3(.86, .44, .03), vec3(1., .7, .14), vec3(1., .9, .52), vec3(1., 1., .95), heat * 1.12); // (gold, not fire's orange: its heart wider and white)
    float hot = smoothstep(.5, .95, heat);
    // (v4, Roy 09.12 review: gold on noon sand was lost) just outside the body a burnt-amber rim that COVERS: the shadowed edge
    // light needs on bright ground (as fire's dark red edge); the heart white-hot
    float h0 = heat / max(life, .001), rim = smoothstep(-.24, -.02, h0) * (1. - al) * life * smoothstep(0., .07, y) * smoothstep(1., .8, y);
    gl_FragColor = vec4(col * al * (1. + .5 * hot) + vec3(.5, .24, .02) * rim * .7, al * mix(.92, .4, hot) + rim * .7); return;
  }
  vec3 col = mix(vec3(.7, .48, .95), vec3(.34, .14, .58), smoothstep(.06, .4, heat)); col = mix(col, vec3(.05, .02, .1), smoothstep(.4, .85, heat));
  float rim = 1. - smoothstep(.05, .32, heat);
  gl_FragColor = vec4(col * al * (1. + .4 * rim), al * mix(.5, .88, smoothstep(.3, .75, heat)));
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
// kind: the matter (KINDS: 0 fire, 1 water, 2 wind, 3 lightning, 4 earth dust, 5 light, 6 shadow, 7 pale dust)
export function put(x, y, z, w = .5, h = 1.6, life = .7, delay = 0, vx = 0, vy = 0, vz = 0, kind = 0) {
  if (!P || !G?.scene) return;
  const i = P.cur, j = i * 4, a = P.A.aP.array, b = P.A.aV.array, c = P.A.aS.array, t = now() + delay; P.cur = (i + 1) % N;
  a[j] = x; a[j + 1] = y; a[j + 2] = z; a[j + 3] = t; b[j] = vx; b[j + 1] = vy; b[j + 2] = vz; b[j + 3] = life; c[j] = w; c[j + 1] = h; c[j + 2] = Math.random(); c[j + 3] = kind;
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
const GN = 12, GP = [], GLIVE = [];
const GVS = `
uniform vec2 uG; varying vec2 vUv;
void main(){
  vUv = position.xy;
  vec4 w = modelMatrix * vec4(position.x, 0., position.y, 1.);
  w.y += (position.x * uG.x + position.y * uG.y) * modelMatrix[0][0];       // (laid along the ground's slope)
  vec4 c = projectionMatrix * viewMatrix * w; c.z -= .003 * c.w; gl_Position = c; // (pulled toward the eye: rolling ground does not cut it)
}`;
const GFS = `
varying vec2 vUv; uniform float uT; uniform float uKind; uniform float uA; uniform float uI; uniform float uRot; uniform float uHeat; uniform float uSeed; uniform float uFade; uniform float uEl;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 17.3)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
vec3 fire(float h){ vec3 c = mix(vec3(.5, .03, .01), vec3(1., .3, .02), smoothstep(.05, .32, h)); c = mix(c, vec3(1., .66, .12), smoothstep(.3, .6, h)); return mix(c, vec3(1., .97, .8), smoothstep(.6, .95, h)); }
vec3 elr(float h){ // (each element's ramp, deep to white-hot: uEl as flames.js EL_KIND)
  vec3 a = vec3(.5, .44, .36), b = vec3(.78, .72, .6), c = vec3(.95, .92, .84), d = vec3(1.);
  if (uEl < 1.5) { a = vec3(.03, .22, .42); b = vec3(.08, .5, .72); c = vec3(.5, .86, .98); }
  else if (uEl < 2.5) { a = vec3(.36, .58, .55); b = vec3(.66, .88, .84); c = vec3(.9, 1., .97); }
  else if (uEl < 3.5) { a = vec3(.22, .12, .62); b = vec3(.42, .46, 1.); c = vec3(.76, .8, 1.); }
  else if (uEl < 4.5) { a = vec3(.3, .21, .12); b = vec3(.55, .42, .26); c = vec3(.8, .6, .32); d = vec3(1., .82, .5); }
  else if (uEl < 5.5) { a = vec3(.66, .22, .01); b = vec3(1., .54, .06); c = vec3(1., .86, .44); d = vec3(1., 1., .94); }
  else if (uEl < 6.5) { a = vec3(.1, .03, .2); b = vec3(.4, .15, .68); c = vec3(.74, .5, 1.); d = vec3(.96, .9, 1.); }
  vec3 o = mix(a, b, smoothstep(.05, .32, h)); o = mix(o, c, smoothstep(.3, .6, h)); return mix(o, d, smoothstep(.6, .95, h));
}
void other(float r, float th);
void main(){
  float r = length(vUv), th = atan(vUv.y, vUv.x);
  if (r > 1.) discard;
  if (uEl > .5) { other(r, th); return; }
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
}
// v3 (Roy 08.12): the same two ground pieces in the other elements (uEl: 1 water, 2 wind, 3 lightning, 4 earth, 5 light, 6 dark,
// 7 neutral). The vortex: arms of that matter turning; the mark it leaves: wet ground and ripples, scoured ground, a burn with
// branching blue-white cracks, cracked earth, a burnt-in glow of gold, an ink pool with violet veins, cracked pale dust
void other(float r, float th){
  float n = vn(vUv * 3. + uSeed * 9.) * .6 + vn(vUv * 8. + uSeed * 3.) * .4;
  if (uKind < .5) {
    float rr = r / max(uA, .02), ph = (th * 3. + r * 15. - uRot) / 6.2832, a = fract(ph);
    float fq = uEl > 1.5 && uEl < 2.5 ? 2.2 : 1.;
    float m = vn(vec2(r * 9. * fq - uT * 4., a * 3. * fq + floor(ph) * 1.7)) * .6 + vn(vec2(r * 21. * fq - uT * 7., a * 8. * fq)) * .4;
    float band = 1. - abs(a - .5) * 2. + (m - .5) * .8, env = smoothstep(1., .7, rr) * smoothstep(.03, .16, r);
    float heat = smoothstep(.3, 1.05, band) * env * (1.2 - .45 * rr);
    float rings = exp(-pow((rr - .95) / .022, 2.)) + .7 * exp(-pow((rr - .8) / .028, 2.)) + .45 * exp(-pow((rr - .64) / .03, 2.));
    heat = max(heat, rings * (.45 + .4 * m) * step(rr, 1.05)) * uI;
    float al = smoothstep(.02, .3, heat), hot = smoothstep(.55, .95, heat);
    float cov = uEl > 1.5 && uEl < 2.5 ? mix(.45, .2, hot) : uEl > 5.5 && uEl < 6.5 ? mix(.85, .55, hot) : mix(.78, .35, hot);
    vec3 col = elr(heat) * (1. + .25 * hot);
    if (uEl > 5.5 && uEl < 6.5) { float hole = smoothstep(.45, .05, rr) * env * uI; col = mix(col, vec3(.04, .01, .08), hole * .8); al = max(al, hole * .85); } // (night's heart)
    if (uEl > 1.5 && uEl < 2.5) al *= .75;
    gl_FragColor = vec4(col * al, al * cov); return;
  }
  vec2 q = vUv * 4.2 + uSeed * 10., ip = floor(q), fp = fract(q); float f1 = 9., f2 = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); float d = length(g + hash2(ip + g) - fp); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  float body = smoothstep(1., .5, r + (n - .5) * .4);
  float patchy = smoothstep(.35, .7, vn(vUv * 2.3 + uSeed * 31.)), cell = (1. - smoothstep(0., .045, f2 - f1)) * patchy;
  float lt = uEl > 2.5 && uEl < 3.5 ? 1. : 0.; // (lightning: more, thinner, wandering cracks, as a strike's burn)
  float ray = 1. - smoothstep(0., .02 - .008 * lt, abs(sin(th * (3.5 + 2. * lt) + uSeed * 6. + (n - .5) * (1.6 + 2.5 * lt) + lt * sin(r * 14.) * .4)) * r);
  float crack = max(cell * .7, ray) * smoothstep(.95, .3, r + (n - .5) * .3);
  float heat = uHeat * (crack * (1.1 - .5 * r) + .22 * smoothstep(.6, 0., r) * (.4 + n));
  if (uEl < 1.5) { // water: the ground darkened wet, a sheen, rings running out while it is fresh, foam at its edge
    float wet = smoothstep(1., .55, r + (n - .5) * .35) * uFade;
    float rip = pow(.5 + .5 * sin(r * 24. - uT * 7. + n * 2.), 10.) * smoothstep(1., .25, r) * min(1., uHeat * 1.2);
    float foam = smoothstep(.12, 0., abs(r + (n - .5) * .3 - .78)) * smoothstep(.45, .75, n) * min(1., uHeat * 1.5 + .2);
    float sheen = smoothstep(.55, .9, vn(vUv * 5. + uSeed * 2. + uT * .15)) * .35;
    float cover = wet * .38;
    gl_FragColor = vec4(vec3(.06, .16, .2) * cover + (vec3(.75, .93, 1.) * (rip * .55 + sheen * .4) + vec3(.95) * foam * .7) * wet, cover + foam * wet * .3); return;
  }
  if (uEl > 1.5 && uEl < 2.5) { // wind: the dust scoured off in streaks curving out from the heart, paler than the ground
    float sw = th + r * 2.2 - uT * .2, st = pow(abs(sin(sw * 13. + n * 3.)), 24.) * smoothstep(1., .25, r + (n - .5) * .3) * smoothstep(.05, .2, r);
    float cover = (st * .5 + body * .08) * uFade;
    gl_FragColor = vec4(vec3(.92, .9, .8) * cover, cover * .8); return;
  }
  if (uEl > 3.5 && uEl < 4.5 || uEl > 6.5) { // earth / neutral: the ground broken: dark cracks, the crust round them pale with dust, hot only a breath
    float cw = (1. - smoothstep(0., .09, f2 - f1)) * patchy, wide = max(cw * .8, ray) * smoothstep(.95, .3, r + (n - .5) * .3), lip = max(0., cw - cell) * smoothstep(.95, .3, r);
    float cover = max(body * (.3 + .16 * n), max(crack, wide * .6) * body * .95) * uFade;
    vec3 col = uEl < 4.5 ? mix(vec3(.36, .26, .16), vec3(.05, .035, .02), crack) : mix(vec3(.5, .45, .38), vec3(.16, .13, .1), crack);
    col += vec3(.25, .2, .12) * lip * .5;
    float g = smoothstep(.3, .9, heat) * .55;
    gl_FragColor = vec4(col * cover + elr(heat) * g * uFade, cover); return;
  }
  if (uEl > 4.5 && uEl < 5.5) { // light: the ground seared by it (v4: a burnt-amber sear with a darker rim, so it reads on noon sand),
    // lit from within, gold cracks of light that cool to amber, no char
    float glowd = smoothstep(1., .2, r + (n - .5) * .3) * (.3 + .7 * min(1., uHeat));
    float sear = smoothstep(.16, 0., abs(r + (n - .5) * .3 - .74)) * body;
    float cover = (body * (.36 + .12 * n) + crack * body * .45 + sear * .35) * uFade;
    vec3 col = mix(vec3(.72, .36, .07), vec3(.36, .12, .02), max(crack, sear * .85));
    gl_FragColor = vec4(col * cover + (elr(heat) * smoothstep(.05, .5, heat) + vec3(1., .66, .16) * glowd * .2) * uFade, cover); return;
  }
  // lightning: a burn (bluish black) with glowing blue-white cracks; dark: an ink pool, violet veins glowing and cooling
  float cover = max(body * (uEl > 5.5 ? .55 + .2 * n : .4 + .2 * n), crack * body * .85) * uFade;
  vec3 col = (uEl > 5.5 ? vec3(.06, .02, .1) : vec3(.06, .055, .09)) * (.6 + .5 * n) * (1. - crack * .6);
  float g = smoothstep(.06, .55, heat);
  gl_FragColor = vec4(col * cover + elr(heat) * g * uFade * (1. + .4 * smoothstep(.6, 1., heat)), cover);
}`;
function gbuild() {
  if (GP.length) return;
  const geo = new THREE.PlaneGeometry(2, 2);
  for (let i = 0; i < GN; i++) {
    const mat = new THREE.ShaderMaterial({ vertexShader: GVS, fragmentShader: GFS, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide,
      uniforms: { uG: { value: new THREE.Vector2() }, uT: { value: 0 }, uKind: { value: 0 }, uA: { value: 1 }, uI: { value: 1 }, uRot: { value: 0 }, uHeat: { value: 1 }, uSeed: { value: 0 }, uFade: { value: 1 }, uEl: { value: 0 } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 17; m.name = 'cpground'; m.visible = false; m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
    GP.push({ m, U: mat.uniforms, busy: false, kind: 0, t: 0, life: 1, born: 0, spin: 0, rot: 0, heat: 1, hot: 0, cool: 2, fol: null, fq: .6 });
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
// el: the element (EL_KIND; 0 fire), fq: the share of its life it is at full strength before it fades (a field holds it)
export function vortex(x, y, z, R = 7, life = .8, spin = -5.5, fol = null, el = 0, fq = .6) {
  if (!G?.scene) return null; const k = gtake(x, y, z, R); k.kind = 0; k.life = life; k.spin = spin; k.rot = Math.random() * 6; k.fol = fol; k.fq = fq; k.U.uKind.value = 0; k.U.uEl.value = el; return k;
}
// burnt, cracked ground at (x, z), r m: its cracks glow for hot s and cool over cool s; the whole fades out in the last 25% of life.
// The record's .heat may be set back to 1 later (a new blow reheats it: .t0 = its .t then)
export function scorch(x, y, z, r = 2, life = 4, hot = .4, cool = 2.2, el = 0) {
  if (!G?.scene) return null; const k = gtake(x, y, z, r); k.kind = 1; k.life = life; k.hot = hot; k.cool = cool; k.t0 = 0; k.U.uKind.value = 1; k.U.uEl.value = el; return k;
}
// the elements' numbers in both programs (the tongue's kind, the ground piece's uEl)
export const EL_KIND = { fire: 0, water: 1, wind: 2, lightning: 3, earth: 4, light: 5, dark: 6, neutral: 7 };
export function reheat(k) { if (k && k.busy && k.kind === 1) k.t0 = k.t; }
function gstep(dt) {
  for (let i = GLIVE.length - 1; i >= 0; i--) {
    const k = GLIVE[i], U = k.U, m = k.m; k.t += dt; const q = k.t / k.life;
    if (q >= 1 || m.parent !== G.scene) { k.busy = false; m.visible = false; k.fol = null; GLIVE.splice(i, 1); continue; }
    m.visible = true; U.uT.value = now();
    if (k.kind === 0) {
      k.rot += k.spin * 3 * dt; U.uRot.value = k.rot; const a = Math.min(1, k.t / .32); U.uA.value = 1 - (1 - a) * (1 - a) * (1 - a);
      U.uI.value = Math.min(1, k.t / .1) * (q > k.fq ? 1 - (q - k.fq) / (1 - k.fq) : 1);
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
