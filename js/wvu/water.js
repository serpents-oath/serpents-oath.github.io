// World visual upgrade, water materials #M01 "Calm Sea Water", #M02 "Shallow Turquoise Water" and #M08 "Shore Foam Water"
// (Roy 06.11 brief, section 6: "water is an animated material SYSTEM, not a static square"). It extends the game's own
// water (water.js: one surface per chunk, depth per vertex, the foam line, the sky in the waves, day/night), it does not
// replace it: upgradeWater() derives a second material from the live one (same vertex shader, same uniform objects, so
// the time, light, fog and night keep driving it) with one block added after the old colouring, active inside a
// circle (uWvu: centre x, z, inner and outer radius; a smooth fade between them, so there is no seam at a chunk edge):
//   M01  calm open water in stepped blues by depth, and little crescent wavelets on a staggered pixel grid, each a lit
//        arc over a dark trough, that swell up and fade as they drift (animated in the shader, nothing rebuilt per frame)
//   M02  the shelf: shallow turquoise bands with a two-tone net of caustics rippling over the sand
//   M08  shore foam: a lace band (the edges of a drifting Voronoi pattern) that washes up the beach and draws back
// Rivers, the far sea plane, swimming, boats and every depth lookup are untouched. If the old shader ever changes so the
// block cannot be placed, the water simply stays as it is (missing asset falls back to the existing one).
import * as THREE from '../three.module.min.js';

const ANCHOR = 'float halo = step(d + (by - .5) * .16, .32 + river * .24 + n * .16) * (1. - foam); d = d0;';
const HELPERS = `
uniform vec4 uWvu;
// distance to the nearest and second nearest feature point of a cell grid (Voronoi), points drifting with t
vec2 wvuVor(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); vec2 h = vec2(gh(i + o), gh(i + o + 19.7));
    vec2 q = o + .5 + .38 * sin(t + 6.2831 * h) - f; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return vec2(sqrt(d1), sqrt(d2)); }
void main(){`;
const BLOCK = `
{ float wk = (1. - smoothstep(uWvu.z, uWvu.w, length(vWp.xz - uWvu.xy))) * (1. - river) * near;
  if (wk > 0.) {
    // M01 / M02: the depth ramp in five painted steps with a dithered, ragged border between them
    float dd = d * (1. + (by - .47) * .3) + (n - .5) * .3;
    vec3 w = dd < .22 ? vec3(.52, .88, .80) : dd < .6 ? vec3(.30, .79, .78) : dd < 1.4 ? vec3(.19, .66, .75) : dd < 3.2 ? vec3(.14, .50, .71) : dd < 8. ? vec3(.11, .37, .63) : vec3(.09, .26, .52);
    float deepk = smoothstep(.7, 2.4, d);
    // M01: crescent wavelets on a staggered grid of the screen's pixel axes, drifting with the swell, each living a few seconds
    vec2 wq = r * vec2(.75, 1.5) + vec2(uTime * .08, uTime * .035); wq.x += floor(wq.y) * .5;
    vec2 wc = floor(wq), wf = fract(wq); float wh = gh(wc + 3.1), life = fract(uTime * .22 + wh * 7.);
    float alive = step(.3, wh) * smoothstep(0., .25, life) * (1. - smoothstep(.55, .85, life));
    float arc = abs(length((wf - vec2(.5, .1)) * vec2(1., 1.7)) - .36);
    float crest = step(arc, .05) * step(.2, wf.y) * alive, trough = step(arc, .11) * (1. - step(arc, .05)) * step(wf.y, .55) * step(.12, wf.y) * alive;
    w *= 1. + (crest * .36 - trough * .13) * deepk;
    w *= .95 + wave * .1;
    // M02: a sun-net over the shelf, two tones
    float cs2 = causF(pfw * 1.35 + vec2(3., 1.)), net = step(abs(cs2 - .35), .13) * (1. - smoothstep(.25, 1.7, d)) * smoothstep(.04, .2, d);
    float net2 = step(abs(cs2 - .35), .05) * net;
    w = mix(w, w * 1.18 + vec3(.05, .08, .06), net * .65); w = mix(w, vec3(.86, .98, .93), net2 * .45);
    // M08: lace foam washing up and back: the band's reach breathes, its holes the cells of a drifting Voronoi
    float wash = .16 + .11 * sin(uTime * .62 + n * 5. + pw.x * .05);
    vec2 vv = wvuVor(r * vec2(2.4, 3.4) + vec2(0., -uTime * .15), uTime * .7);
    float web = step(vv.y - vv.x, .16 + .12 * (1. - smoothstep(0., wash + .3, d)));
    float lace = web * (1. - smoothstep(wash, wash + .32, d)) + (1. - smoothstep(.0, wash * .45, d));
    lace = clamp(lace, 0., 1.) * step(.015, d0 + .02);
    c = mix(c, w, wk);
    foam = mix(foam, max(lace, edge2 * .5), wk);
  } }`;

// the upgraded material, or null if the game's water shader has changed under us (then nothing is touched)
export function upgradedWaterMaterial(old, centre, r0, r1) {
  const fs = old.fragmentShader;
  if (!fs.includes(ANCHOR) || (fs.match(/void main\(\)\{/g) || []).length !== 1) return null;
  const uniforms = { ...old.uniforms, uWvu: { value: new THREE.Vector4(centre.x, centre.z, r0, r1) } }; // (the same uniform objects: water.js keeps driving them)
  const m = new THREE.ShaderMaterial({ vertexShader: old.vertexShader, fragmentShader: fs.replace('void main(){', HELPERS).replace(ANCHOR, ANCHOR + BLOCK), uniforms, transparent: old.transparent, depthWrite: old.depthWrite });
  m.name = 'wvu:water-M01-M02-M08';
  return m;
}
// swap it in: the chunks' water meshes now and the ones built later (Water.build reads water.mat)
export function upgradeWater(world, centre, r0 = 70, r1 = 150) {
  const W = world.water; if (!W?.mat) return null;
  const m = upgradedWaterMaterial(W.mat, centre, r0, r1); if (!m) { console.warn('wvu: water shader changed, the upgrade is skipped'); return null; }
  const old = W.mat; W.mat = m;
  world.scene.traverse((o) => { if (o.isMesh && o.material === old) o.material = m; });
  return m;
}
