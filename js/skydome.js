// The sky dome (round 33, SKY; Roy: "a sun and a moon by the time of day; mostly for the boat, where you see it most,
// but for the whole game"). One sphere drawn first, behind everything, in the game's pixels:
// - a gradient from the haze at the horizon (exactly the fog's colour, so whatever fades into the haze meets the sky
//   without a seam) up to the zenith, in a few flat bands with an ordered-dither seam between them, and the dawn / dusk
//   glow banked up on the sun's side;
// - the sun: a pixel disc with a lighter core and a warm rim in a banded halo, white-gold by day, orange and red as it
//   sinks, cut by the horizon line as it sets;
// - the moon: a cool disc with its seas and craters, lit by its phase (one phase step a night), a dim earthshine side
//   and a blue banded halo;
// - stars at night, one pixel each (a few brighter ones), twinkling, gone in the haze near the horizon;
// - a layer of pixel clouds drifting on the wind, lit on the sun's (the moon's) side, rose and gold at dawn and dusk,
//   heavier and grey in rain and in the Kraken's storm (not on the low quality tier).
// The same uniforms (SKY_U) feed the water shaders (water.js, ferry.js) through SKY_PARS: the sky's colour reflected by
// the waves and a glitter path on the sea toward the sun or the moon (skyPath), so the light reads even from the high
// game camera that never sees the horizon. sky.js drives every value; nothing here allocates per frame.
import * as THREE from './three.module.min.js';

export const SKY_U = {
  uSkyHor: { value: new THREE.Color('#9ccae2') }, uSkyZen: { value: new THREE.Color('#4f94da') }, uSkyGlow: { value: new THREE.Color('#ffd0a0') }, uGlowK: { value: 0 },
  uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color('#fff6dc') }, uSunK: { value: 0 },
  uMoonV: { value: new THREE.Vector3(0, -1, 0) }, uMoonC: { value: new THREE.Color('#d6e0ff') }, uMoonK: { value: 0 }, uPhase: { value: .62 },
  uStarK: { value: 0 }, uCloudK: { value: .3 }, uCloudL: { value: new THREE.Color('#ffffff') }, uCloudB: { value: new THREE.Color('#e8eef6') }, uCloudS: { value: new THREE.Color('#a8b8d8') },
  uCloudV: { value: new THREE.Vector3(0, 1, 0) }, uWind: { value: new THREE.Vector2() }, uSkyT: { value: 0 }, uSkyQ: { value: 1 },
  uPathA: { value: new THREE.Vector2() }, uPathF: { value: 0 }, uPathS: { value: 0 }, uPathM: { value: 0 }, uPathC: { value: new THREE.Color('#fff4d0') }, uReflK: { value: .25 },
};
// give a material's uniforms the shared sky values (by reference: sky.js updates them once for everyone)
export const withSky = (u) => Object.assign(u, SKY_U);

// for the water shaders: the sky's colour in a direction (gradient and glow, no discs or clouds), and the light path
export const SKY_PARS = `
uniform float uStarK; uniform float uSkyT; // (round 58: also here, for the starlight on the water)
uniform vec3 uSkyHor; uniform vec3 uSkyZen; uniform vec3 uSkyGlow; uniform float uGlowK;
uniform vec3 uSunV; uniform vec3 uSunC; uniform float uSunK; uniform vec3 uMoonV; uniform vec3 uMoonC; uniform float uMoonK;
uniform vec2 uPathA; uniform float uPathF; uniform float uPathS; uniform float uPathM; uniform vec3 uPathC; uniform float uReflK;
float skyGlowAt(vec3 d){
  vec2 sh = normalize(uSunV.xz + vec2(1e-4)), dh = normalize(d.xz + vec2(1e-4));
  float az = dot(sh, dh) * .5 + .5, e = max(d.y, 0.);
  return uGlowK * (pow(az, 3.) * exp(-e * 4.5) + .22 * exp(-e * 2.5));
}
vec3 skyGrad(vec3 d){
  float e = max(d.y, 0.);
  vec3 c = mix(uSkyHor, uSkyZen, smoothstep(0., .6, pow(e, .75)));
  c = mix(c, uSkyGlow, clamp(skyGlowAt(d), 0., .85));
  return c;
}
// the sky mirrored by the water at wp over its painted colour c: tone 0..1 is the swell's own tone step (troughs 0, faces
// .5, crests 1), so the reflection lies on the waves in flat bands, not in smooth smears; tilt is the waves' slant.
// Near water keeps its painted values and takes the sky's hue; at a grazing look (toward the horizon) the sky itself
vec3 skyRefl(vec3 c, vec3 wp, float tone, vec2 tilt, float k){
  vec3 V = normalize(cameraPosition - wp), rd = reflect(-V, normalize(vec3(tilt.x, 1., tilt.y)));
  rd.y = abs(rd.y) * mix(.85, .4, uGlowK);
  vec3 sk = skyGrad(normalize(rd)), lw = vec3(.3, .55, .15);
  c = mix(c, sk * (dot(c, lw) / max(dot(sk, lw), .03)), uReflK * (.3 + .7 * tone) * k);
  float gz = pow(1. - max(V.y, 0.), 3.);
  c = mix(c, sk, gz * .8 * (.4 + .6 * tone) * k * uReflK / .3);
  // round 58: on a starry night the sea carries the stars: a pixel glint here and there on the wave faces, twinkling
  if (uStarK > .01) {
    // (round 59: smaller and brighter, so they read from the high game camera: a 25 cm glint, a sharp flicker, near white)
    vec2 sc = floor(wp.xz * 4.); float hs = fract(sin(dot(sc, vec2(127.1, 311.7))) * 43758.5453);
    float tw = .5 + .5 * sin(uSkyT * (1.5 + hs * 4.) + hs * 60.); tw *= tw;
    c = mix(c, vec3(.82, .9, 1.), step(.965, hs) * tw * uStarK * (.55 + .45 * tone) * min(1., k * 1.6));
  }
  return c;
}
// the glitter path: from the anchor (the camera's foot for a low camera, VAL for the high game camera) toward the light,
// narrow and long for a low sun, broad and short for a high one; under the high camera (uPathF) also a broad fan of
// glitter over the sea on the light's side of her, so the side of the ship (the coast) that faces the sun shines
float skyPath(vec2 p, vec3 L, float k){
  if (k <= .001) return 0.;
  vec2 dir = normalize(L.xz + vec2(1e-4)), q = p - uPathA;
  float along = dot(q, dir), lat = dot(q, vec2(-dir.y, dir.x)), el = clamp(L.y, 0., 1.), ql = length(q);
  float w = 1.4 + max(along, 0.) * mix(.07, .5, smoothstep(.05, .8, el));
  float core = exp(-lat * lat / (w * w)) * smoothstep(1.5, 9., along) * mix(1., exp(-along / 50.), smoothstep(.15, .7, el));
  float fan = uPathF * smoothstep(.1, .8, along / max(ql, .01)) * smoothstep(3., 9., ql) * exp(-ql / 45.) * .7;
  return k * max(core, fan);
}
`;

const VS = `varying vec3 vD;
void main(){
  vD = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
  gl_Position = vec4(p.xy, p.w * .99999, p.w); // at the far plane: behind everything, never clipped by the near one
  // (drawn after every opaque thing with the depth test on, so only the pixels where the sky really shows are shaded:
  // from the high game camera that is none, and the dome costs next to nothing)
}`;
const FS = `${SKY_PARS}
uniform float uCloudK; uniform vec3 uCloudL; uniform vec3 uCloudB; uniform vec3 uCloudS; uniform vec3 uCloudV;
uniform vec2 uWind; uniform float uSkyQ; uniform float uPhase;
varying vec3 vD;
float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * .55 + vn(p * 2.13 + 3.1) * .3 + vn(p * 4.41 - 1.7) * .15; }
float bay2(vec2 a){ a = floor(a); return fract(dot(a, vec2(.5, a.y * .75))); }
// x in n flat bands, a narrow ordered-dither seam between neighbours (like a hand-dithered sprite)
float bandq(float x, float n, float by){ float y = x * n, f = clamp((fract(y) - .5) * 6. + .5, 0., 1.); return (floor(y) + step(1. - f, by)) / n; }
void main(){
  vec3 d = normalize(vD);
  float by = bay2(gl_FragCoord.xy * .5) * .25 + bay2(gl_FragCoord.xy), e0 = d.y, up = step(0., e0);
  // just under the horizon line (between it and where the sea fades out) the sky's foot runs on down into the haze
  float e = max(e0, 0.);
  // the gradient, in bands
  float t = bandq(smoothstep(0., .6, pow(max(e, 0.), .75)), 7., by);
  vec3 c = mix(uSkyHor, uSkyZen, t);
  c = mix(c, uSkyGlow, bandq(clamp(skyGlowAt(d), 0., .85), 6., by));
  c = mix(uSkyHor, c, bandq(smoothstep(-.045, -.002, e0), 4., by));
  float occ = 0.; // what the clouds hide of the stars, the moon and the sun
  // clouds: a drifting layer seen from below, flat pixel tones (shade / body / the lit side), thinning into the haze
  float cl = 0.; vec3 cc = uCloudB;
  if (uSkyQ > .5 && e > .005 && uCloudK > .01) {
    vec2 cp = d.xz / (e + .09) * vec2(1.1, 1.9) + uWind;
    float n = fbm(cp * .55), den = (n - (.8 - uCloudK * .62)) * smoothstep(.01, .14, e);
    if (den > 0.) {
      float n2 = fbm(cp * .55 + normalize(uCloudV.xz + vec2(1e-4)) * .09);
      float lit = n - n2;
      cc = lit > .012 ? uCloudL : (lit < -.012 || den > .16 ? uCloudS : uCloudB);
      cl = step(by * .012, den); // the thinnest edge breaks up in the dither
      occ = cl;
    }
  }
  // stars: one pixel each, a few brighter, twinkling; none in the haze at the horizon
  if (uStarK > .01 && e > 0.) {
    vec3 p = d * 140., cell = floor(p);
    float hs = h3(cell);
    if (hs > .86) {
      vec3 sp = normalize(cell + .2 + .6 * vec3(h3(cell + 1.7), h3(cell + 4.3), h3(cell + 9.1))) * 140.;
      float px = length(fwidth(p)) * .75, dd = length(p - sp);
      float big = step(.975, hs), tw = .65 + .35 * sin(uSkyT * (2. + hs * 5.) + hs * 80.);
      float s = step(dd, px * (big > .5 ? 1.4 : .75)) * tw * (.55 + big * .45);
      c = mix(c, vec3(.92, .94, 1.), s * uStarK * smoothstep(.04, .22, e) * (1. - occ));
    }
  }
  // the moon: banded cool halo, the disc lit by its phase, seas and craters, the dark side in earthshine
  if (uMoonK > .01 && dot(d, uMoonV) > 0.) {
    vec3 mr = normalize(cross(uMoonV, vec3(0., 1., 0.))), mu = cross(mr, uMoonV);
    float RM = .03; // (round 58: a bigger moon)
    vec2 uv = vec2(dot(d, mr), dot(d, mu)) / RM; float md = length(uv);
    float halo = (step(md + (by - .5) * .4, 4.6) * .05 + step(md + (by - .5) * .3, 3.2) * .08 + step(md + (by - .5) * .2, 1.9) * .12) * uMoonK * up;
    c = mix(c, uMoonC, halo * (1. - occ * .7));
    if (md < 1. && e0 > 0.) {
      vec3 nrm = vec3(uv, sqrt(1. - md * md));
      float ph = uPhase * 6.2832, lit = step(0., dot(nrm, vec3(sin(ph), 0., -cos(ph))));
      float mare = max(step(length(uv - vec2(-.28, .22)), .36), max(step(length(uv - vec2(.24, -.12)), .26), step(length(uv - vec2(.06, .5)), .16)));
      float crat = max(step(length(uv - vec2(-.42, -.42)), .12), max(step(length(uv - vec2(.5, .34)), .09), step(length(uv - vec2(.1, -.6)), .1)));
      vec3 mc = mix(vec3(.93, .95, 1.), vec3(.66, .71, .84), mare);
      mc = mix(mc, vec3(.58, .62, .76), crat * .8);
      mc = mix(mc, mc * .82, step(.84, md)); // the limb a shade darker
      vec3 dark = mix(uSkyZen, vec3(.2, .24, .4), .5);
      c = mix(c, mix(dark, mc * mix(vec3(1.), uMoonC, .25), lit), uMoonK * (1. - occ * .85));
    }
  }
  // the sun: banded halo, the disc with a pale core and a hot rim, cut by the horizon as it sets
  if (uSunK > .01) {
    float sd = length(d - uSunV), R = .028, j = (by - .5) * R * .35;
    float halo = step(sd + j, R * 4.2) * .14 + step(sd + j, R * 2.7) * .2 + step(sd + j, R * 1.65) * .26;
    c = mix(c, uSunC, clamp(halo * uSunK, 0., 1.) * (1. - occ * .75) * up);
    if (sd < R && e0 > 0.) {
      vec3 core = mix(uSunC * vec3(1., .95, .85) + .12, vec3(1., .99, .94), smoothstep(.04, .4, uSunV.y));
      vec3 sc = mix(uSunC * vec3(1.02, .86, .7), core, step(sd, R * .58));
      c = mix(c, mix(sc, uSunC, step(R * .84, sd) * .6), uSunK * (1. - occ * .9));
    }
  }
  // the clouds over it all, faint sunlit veils round the sun
  c = mix(c, cc, cl);
  gl_FragColor = vec4(c, 1.);
}`;

export function makeSkyDome() {
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: SKY_U, depthWrite: false, fog: false, side: THREE.BackSide });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = 1e6; m.name = 'skyDome'; m.raycast = () => {}; m.castShadow = m.receiveShadow = false;
  return m;
}
