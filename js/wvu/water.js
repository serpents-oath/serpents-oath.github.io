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
import * as T from '../terrain.js';
import { STEP, RES } from '../chunks.js';
import { groundArray, GROUND_LAYERS as GL } from './materials.js';

const ANCHOR = 'float halo = step(d + (by - .5) * .16, .32 + river * .24 + n * .16) * (1. - foam); d = d0;';
const HELPERS = `
uniform vec4 uWvu; uniform highp sampler2DArray uWvuG;
varying vec2 vWvS;
float wvIce = 0.;
// distance to the nearest and second nearest feature point of a cell grid (Voronoi), points drifting with t
vec2 wvuVor(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); vec2 h = vec2(gh(i + o), gh(i + o + 19.7));
    vec2 q = o + .5 + .38 * sin(t + 6.2831 * h) - f; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return vec2(sqrt(d1), sqrt(d2)); }
void main(){`;
// the water family, after the game's own colouring (c, foam): each kind of water from what the surface already knows
// (river: it flows; lake: its level is above the sea's; swamp / ice: the biome under it, aWvS)
const BLOCK = `
{ float wk = (1. - smoothstep(uWvu.z, uWvu.w, length(vWp.xz - uWvu.xy))) * near;
  if (wk > 0.) {
    float ds = d * clamp(.05 / max(dslope, 1e-3), 1., 5.);
    float lake = (1. - river) * step(.35, abs(vWp.y)), swamp = vWvS.x, ice = vWvS.y, sea = (1. - river) * (1. - lake);
    float dd = d * (1. + (by - .47) * .3) + (n - .5) * .3;
    vec3 w; float fo = 0.;
    if (river > .5) {
      // M04 river: clear teal over a pebbled bed, the game's downstream streaks kept; M05 rapids: white water racing down
      float fast = smoothstep(1.1, 1.4, fs);
      w = dd < .25 ? vec3(.47, .80, .70) : dd < .7 ? vec3(.30, .70, .68) : dd < 1.5 ? vec3(.20, .56, .62) : vec3(.15, .44, .56);
      vec2 bq = q * vec2(1.6, 2.2); vec2 bc = floor(bq), bf = fract(bq); float bh = gh(bc + 5.);
      float peb = step(.55, bh) * step(length((bf - .5) * vec2(1., 1.3)), .32) * (1. - smoothstep(.2, 1.1, d));
      w = mix(w, w * vec3(1.16, 1.08, .94) + vec3(.05, .04, .02), peb * .5) * (.95 + wave * .1);
      w = mix(w, c, .5);
      float chn = vn(vec2(q.x * .45 - uTime * 3.2, q.y * 1.6)) * .6 + vn(vec2(q.x * 1.3 - uTime * 4.5, q.y * 3.1 + 7.)) * .4;
      fo = step(.66 - fast * .1, chn) * fast * step(.4, gh(floor(q * vec2(1.2, 3.)) + floor(uTime * 3.)));
      fo = max(fo, (1. - smoothstep(.0, .06 + n * .04, ds)) * .9);
    } else {
      // M01 / M02 / M03 the sea in stepped blues by depth, M06 lakes in green-blue, a dithered ragged border between steps
      w = dd < .22 ? vec3(.52, .88, .80) : dd < .6 ? vec3(.30, .79, .78) : dd < 1.4 ? vec3(.19, .66, .75) : dd < 3.2 ? vec3(.14, .50, .71) : dd < 8. ? vec3(.11, .37, .63) : dd < 16. ? vec3(.09, .27, .53) : vec3(.07, .2, .45);
      vec3 lk = dd < .3 ? vec3(.40, .70, .58) : dd < 1. ? vec3(.24, .55, .55) : dd < 2.5 ? vec3(.16, .42, .50) : vec3(.11, .32, .44);
      w = mix(w, lk, lake);
      float deepk = smoothstep(.7, 2.4, d) * (1. - lake * .5);
      // M01: crescent wavelets on a staggered grid of the screen's pixel axes, drifting with the swell, each living a few seconds
      vec2 wq = r * vec2(.75, 1.5) + vec2(uTime * .08, uTime * .035); wq.x += floor(wq.y) * .5;
      vec2 wc = floor(wq), wf = fract(wq); float wh = gh(wc + 3.1), life = fract(uTime * .22 + wh * 7.);
      float alive = step(.3, wh) * smoothstep(0., .25, life) * (1. - smoothstep(.55, .85, life));
      float arc = abs(length((wf - vec2(.5, .1)) * vec2(1., 1.7)) - .36);
      float crest = step(arc, .05) * step(.2, wf.y) * alive, trough = step(arc, .11) * (1. - step(arc, .05)) * step(wf.y, .55) * step(.12, wf.y) * alive;
      w *= 1. + (crest * .36 - trough * .13) * deepk;
      w *= .95 + wave * .1;
      // M03: the deep: long swell lines, crest lit, trough shaded, in broken runs
      float deep = smoothstep(7., 12., d) * sea;
      if (deep > 0.) { float sw = pf.y * .22 + vn(pw * .05 + uTime * .03) * 2.5 - uTime * .06, sf = fract(sw), run = step(.45, vn(vec2(pf.x * .12 + floor(sw) * 5.1, floor(sw))));
        w = mix(w, w * 1.3 + .03, step(.94, sf) * run * deep); w *= 1. - step(.85, sf) * step(sf, .94) * run * deep * .14; }
      // M02: a sun-net over the shelf, two tones
      float cs2 = causF(pfw * 1.35 + vec2(3., 1.)), net = step(abs(cs2 - .35), .13) * (1. - smoothstep(.25, 1.7, d)) * smoothstep(.04, .2, d) * (1. - lake * .5);
      float net2 = step(abs(cs2 - .35), .05) * net;
      w = mix(w, w * 1.18 + vec3(.05, .08, .06), net * .6); w = mix(w, vec3(.86, .98, .93), net2 * .4);
      // M06: lily pads and a few flowers on the lake shallows
      if (lake > .5) {
        vec2 lq = r * vec2(.9, 1.2), lc = floor(lq), lf = fract(lq) - .5; float lh = gh(lc + 9.), la = atan(lf.y, lf.x);
        float pad = step(.74, lh) * step(length(lf * vec2(1., 1.25)), .26 + lh * .08) * step(.35, abs(sin((la - lh * 6.) * .5))) * (1. - smoothstep(.5, 1.6, d)) * smoothstep(.06, .2, d);
        w = mix(w, vec3(.30, .56, .26) * (lf.y < -.04 ? 1.18 : .9), pad);
        w = mix(w, vec3(.96, .74, .84), pad * step(.95, lh) * step(length(lf - vec2(.04, -.04)), .09));
      }
      // M07: swamp water, murky and still, with drifts of duckweed
      if (swamp > .01) { vec3 sw = mix(vec3(.31, .37, .23), vec3(.21, .27, .2), smoothstep(.3, 1.2, d)); float dw = step(.55, vn(r * 1.7)) * step(.45, vn(r * .3 + 3.)); sw = mix(sw, vec3(.46, .6, .26) * (gh(floor(r * 6.)) > .5 ? 1.12 : .92), dw * .85); w = mix(w, sw, swamp); }
      // M08: the shore foam, a lace band at the waterline that washes up and back, and a thin broken second line beyond it
      float wash = .08 + .05 * sin(uTime * .62 + n * 5. + pw.x * .05);
      vec2 vv = wvuVor(r * vec2(3.2, 4.4) + vec2(0., -uTime * .15), uTime * .7);
      float web = step(vv.y - vv.x, .075) * (1. - smoothstep(wash * .55, wash, ds));
      float line = 1. - smoothstep(0., wash * .3, ds);
      float x2 = ds - wash - .1 - n * .06, second = step(abs(x2), clamp(fwidth(x2) * .7, .005, .025)) * step(.5, vn(pw * .6 + uTime * .1));
      fo = clamp(web + line + second * .75, 0., 1.) * step(.015, d0 + .02) * (1. - swamp * .8) * (1. - lake * .4);
    }
    // M35 / M36: water in the snow lands is frozen: blue ice, plates cracked where it is thin
    if (ice > .01) { vec2 iu = r / 8.; vec3 iz = textureGrad(uWvuG, vec3(iu, d < .8 ? ICE_THIN : ICE_THICK), dFdx(iu), dFdy(iu)).rgb; w = mix(w, iz, ice); fo *= 1. - ice; wvIce = ice * wk; }
    c = mix(c, w, wk);
    foam = mix(foam, fo, wk);
    halo *= 1. - wk * .65;
  } }`;
const A_ALPHA = 'float a = mix(.62, .95, smoothstep(0., 2.6, d));';

// the upgraded material, or null if the game's water shader has changed under us (then nothing is touched)
export function upgradedWaterMaterial(old, centre, r0, r1) {
  const fs = old.fragmentShader;
  if (!fs.includes(ANCHOR) || (fs.match(/void main\(\)\{/g) || []).length !== 1) return null;
  const uniforms = { ...old.uniforms, uWvu: { value: new THREE.Vector4(centre.x, centre.z, r0, r1) } }; // (the same uniform objects: water.js keeps driving them)
    const vs = old.vertexShader.replace('uniform float uTime;', 'uniform float uTime;\nattribute vec2 aWvS; varying vec2 vWvS;').replace('vDepth = depth;', 'vDepth = depth; vWvS = aWvS;');
  if (!vs.includes('vWvS = aWvS') || !fs.includes(A_ALPHA)) return null;
  const block = BLOCK.replace('ICE_THIN', GL.M36.toFixed(1)).replace('ICE_THICK', GL.M35.toFixed(1));
  uniforms.uWvuG = { value: groundArray() };
  const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs.replace('void main(){', HELPERS).replace(ANCHOR, ANCHOR + block).replace(A_ALPHA, 'float a = mix(mix(.62, .95, smoothstep(0., 2.6, d)), 1., wvIce);'), uniforms, transparent: old.transparent, depthWrite: old.depthWrite });
  m.name = 'wvu:water-M01-M08';
  return m;
}
// per water vertex: (swamp, ice) from the biome grid of its chunk (Chunk.Bm), averaged over the 3 x 3 vertices round it
const V = RES + 1;
export function waterKinds(ch, mesh) {
  const P = mesh.geometry.attributes.position, n = P.count, S = new Float32Array(n * 2), Bm = ch.Bm; if (!Bm) return;
  for (let k = 0; k < n; k++) {
    const i = Math.round((P.getX(k) - ch.x0) / STEP), j = Math.round((P.getZ(k) - ch.z0) / STEP); let sw = 0, ic = 0, c = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= V || jj >= V) continue; const b = Bm[jj * V + ii]; c++; if (b === T.B.MARSH) sw++; else if (b === T.B.SNOW) ic++; }
    S[k * 2] = c ? sw / c : 0; S[k * 2 + 1] = c ? ic / c : 0;
  }
  mesh.geometry.setAttribute('aWvS', new THREE.BufferAttribute(S, 2));
}
// swap it in: the chunks' water meshes now and the ones built later (Water.build reads water.mat); r0, r1: the circle it
// covers (fading out between them; the whole world when r0 is huge)
export function upgradeWater(world, centre, r0 = 70, r1 = 150) {
  const W = world.water; if (!W?.mat) return null;
  if (W.mat.name?.startsWith('wvu:')) { W.mat.uniforms.uWvu.value.set(centre.x, centre.z, Math.max(r0, W.mat.uniforms.uWvu.value.z), Math.max(r1, W.mat.uniforms.uWvu.value.w)); return W.mat; }
  const m = upgradedWaterMaterial(W.mat, centre, r0, r1); if (!m) { console.warn('wvu: water shader changed, the upgrade is skipped'); return null; }
  const old = W.mat; W.mat = m;
  world.scene.traverse((o) => { if (o.isMesh && o.material === old) o.material = m; });
  for (const ch of world.chunks.chunks.values()) if (ch.water) waterKinds(ch, ch.water);
  const build = W.build.bind(W);
  W.build = (ch) => { const mesh = build(ch); if (mesh) waterKinds(ch, mesh); return mesh; };
  return m;
}
