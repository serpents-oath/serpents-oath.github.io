// Water: one surface per terrain chunk (sea, lakes and sloping rivers alike) plus a far plane for the open sea.
// Depth below the surface drives the colour (turquoise shelf -> deep blue) and the foam that rolls onto beaches.
import * as THREE from './three.module.min.js';
import { CS, RES, STEP } from './chunks.js';
import { GLSL_SCREEN, GLSL_UNSCREEN } from './view.js';
import { RIVERS_LIST } from './terrain.js';
import { SKY_PARS, withSky } from './skydome.js';

const V = RES + 1;
// metres along each river course to the start of each of its segments
const ARC = new WeakMap();
const arcLen = (r) => {
  let a = ARC.get(r);
  if (!a) { a = [0]; for (let i = 1; i < r.pts.length; i++) a.push(a[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1])); ARC.set(r, a); }
  return a;
};
const GLINT_DAY = new THREE.Color('#fff8e0'), GLINT_NIGHT = new THREE.Color('#c4d4ff');
const VS = `
attribute float depth; attribute vec2 flow; attribute vec2 rq;
uniform float uTime;
varying float vDepth; varying vec3 vWp; varying vec2 vFlow; varying vec2 vRq; varying float vFogD;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.);
  float open = smoothstep(1., 5., depth) * (1. - step(.001, length(flow)));
  wp.y += (sin(wp.x * .21 + uTime * 1.3) + sin(wp.z * .17 - uTime * 1.1)) * .045 * open;
  vDepth = depth; vWp = wp.xyz; vFlow = flow; vRq = rq;
  vec4 mv = viewMatrix * wp; vFogD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = `${SKY_PARS}
uniform float uTime; uniform vec3 uLight; uniform vec3 uFog; uniform float uFogN; uniform float uFogF; uniform vec3 uGlint; uniform float uFar; uniform float uNight;
varying float vDepth; varying vec3 vWp; varying vec2 vFlow; varying vec2 vRq; varying float vFogD;
float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(.5, a.y * .75))); }
// the painted palette by depth: foam-green shelf, turquoise, teal, blue, deep blue, navy
float causF(vec2 cp){ return sin(cp.x * 1.3 + sin(cp.y * 1.6 + uTime * 1.2) * 1.2 + uTime * .5) + sin(cp.y * 1.15 + sin(cp.x * 1.45 - uTime * .9) * 1.2 - uTime * .45); }
vec2 wavesF(vec2 p, float o){ return vec2(vn((p - vec2(o, 0.)) * .32 + vec2(uTime * .13, uTime * .06)), vn((p - vec2(o * 1.3, 0.)) * .85 - vec2(uTime * .19, -uTime * .1))); }
// (round 33: the world palette's ramp, worldpal.js: the deep steps lean violet like every shade in the world)
vec3 band(float x){ return x < .35 ? vec3(.5, .85, .76) : (x < 1.1 ? vec3(.3, .73, .76) : (x < 2.6 ? vec3(.18, .57, .71) : (x < 7. ? vec3(.12, .41, .62) : (x < 16. ? vec3(.1, .28, .54) : vec3(.09, .19, .44))))); }
void main(){
  float d = max(vDepth, 0.);
  vec2 r = ${GLSL_SCREEN('vWp.x', 'vWp.z')};            // pixel grid aligned with the camera (view.js)
  vec2 pr = floor(r * vec2(2.4, 3.4)) / vec2(2.4, 3.4);
  vec2 pw = ${GLSL_UNSCREEN('pr.x', 'pr.y')};
  vec2 cell = floor(r * vec2(3., 4.2));
  vec2 pf = floor(r * vec2(6., 7.)) / vec2(6., 7.);              // a finer grid, about one screen pixel, for thin lines
  vec2 pfw = ${GLSL_UNSCREEN('pf.x', 'pf.y')};
  float fs = length(vFlow), river = step(.001, fs), near = 1. - uFar;
  // rivers draw in river space (down the river, across it) taken from the vertices and snapped to the same pixel grids.
  // Patterns there bend with the river; a world-space offset of flow * time sheared apart wherever the flow turned
  // (at every bend of the course) and broke into speckle that grew worse the longer the game ran.
  vec2 dir = river > .5 ? vFlow / fs : vec2(1., 0.), nd = vec2(-dir.y, dir.x);
  vec2 dc = pw - vWp.xz, df = pfw - vWp.xz;
  vec2 qc = vRq + vec2(dot(dc, dir), dot(dc, nd)), q = vRq + vec2(dot(df, dir), dot(df, nd));
  // the drift runs in two staggered phases that cross-fade, so the offset never grows past a few metres
  float ph = fract(uTime * .25), wa = 1. - abs(ph * 2. - 1.), oa = fs * ph * 4., ob = fs * fract(ph + .5) * 4.;
  float n = vn(pw * .28 + uTime * .05);
  // depth bands with ragged pixel borders, blended into each other by an ordered dither like a hand-dithered sprite
  float by = bayer2(cell * .5) * .25 + bayer2(cell);
  float dq = d * (1. + (by - .47) * .2) + (n - .5) * .5 + (gh(cell) - .5) * .1;
  vec3 c = band(dq);
  vec2 ww = river > .5 ? mix(wavesF(qc, ob), wavesF(qc, oa), wa) : wavesF(pw, 0.);
  float w1 = ww.x, w2 = ww.y;
  float wave = w1 * .62 + w2 * .38;
  c *= .9 + wave * .2;
  c *= 1. - step(wave, .3) * .07;
  // wavelets: one-pixel crest lines across open water, broken into runs, each with a dark trough line just under it
  float open = smoothstep(.5, 2.4, d) * (1. - river);
  if (open > 0.) {
    float wv = pf.y * .5 + w1 * 1.5 + sin(pf.x * .5 + uTime * .7) * .25 - uTime * .14;
    float wf = fract(wv), wr = floor(wv);
    float run = step(.5, vn(vec2(pf.x * .45 + wr * 3.1 - uTime * .25, wr * 1.7)));
    c = mix(c, c * 1.3 + .07, step(.93, wf) * run * open);
    c *= 1. - step(.86, wf) * step(wf, .93) * run * open * .13;
  }
  // caustics: a bright net of light rippling over the sandy shelf and the river shallows
  if (d < 2.2 + river) {
    float cs = river > .5 ? mix(causF(q * 1.15 - vec2(ob * .7, 0.)), causF(q * 1.15 - vec2(oa * .7, 0.)), wa) : causF(pfw * 1.15);
    float caus = step(abs(cs - .5 + (n - .5) * .8), .17) * (1. - smoothstep(.3, 2.2 + river, d)) * smoothstep(.05, .25, d);
    c = mix(c, c * 1.25 + vec3(.07, .1, .08), caus * .8);
  }
  // rivers: lanes of light streaks dragged downstream (faster and whiter where the river runs fast), white flecks in the rapids
  float streak = 0., bankGap = 1.;
  if (river > .5) {
    // one speed for every lane pattern (a speed that varied from vertex to vertex would shear them too); fast water shows as more and whiter streaks
    float fast = smoothstep(.7, 1.4, fs), sp = 3.3;
    float lane = floor(q.y * 2.4), hl = gh(vec2(lane, 7.));
    float along = q.x * .15 - uTime * sp * (.12 + hl * .08) + hl * 9.;
    float dash = step(.68 - fast * .14, fract(along)) * step(.3, gh(vec2(lane, floor(along)))) * step(fract(q.y * 2.4), .5);
    c = mix(c, c * 1.32 + .09, dash * .75 * smoothstep(.15, .6, d));
    float a2 = vn(vec2(q.x * .55 - uTime * 3.4 + 9., q.y * 3.8 + 4.));
    streak = step(.86 - fast * .1, a2) * (.5 + fast * .45) + dash * fast * step(.7, hl) * .7;
    // the bank foam drifts downstream in broken pieces
    bankGap = .55 + .45 * step(.3, fract(q.x * .21 - uTime * sp * .2 + n * 1.5));
  }
  // foam: a thick ragged white line at every waterline (wider on rivers), a pale aqua fringe beyond it,
  // a broken second line, surf rolling in from the shelf and stray bubbles
  float wpx = gh(cell + floor(uTime * 1.5));
  // round 33: the foam measures depth as if the shore shelved at least 1 in 20, so a wide sheet of very shallow water
  // over a flat bank (a river's pool spilling onto the meadow) reads as clear shallows with a foam line at its rim,
  // not as one white sheet
  float dslope = length(vec2(dFdx(vDepth), dFdy(vDepth))) / (length(vec2(length(dFdx(vWp.xz)), length(dFdy(vWp.xz)))) + 1e-4);
  float d0 = d; d *= clamp(.05 / max(dslope, 1e-3), 1., 5.);
  float edge = (1. - smoothstep(.02, (.2 + river * .26) + n * .22, d)) * bankGap;
  // round 33 (SKY): on the sea the offshore line and the rolling surf are drawn one or two pixels thin (their width taken
  // from how fast depth changes on screen), so over a flat shelf they stay lines instead of spreading into white blotches
  float x2 = d - (.42 + river * .3) - n * .25;
  float edge2 = step(abs(x2), river > .5 ? .07 + river * .04 : clamp(fwidth(x2) * 1.3, .012, .07)) * step(.42, wpx);
  float xs = d * 2.2 - uTime * .3 + n * .45, band2 = fract(xs);
  float roll = step(1. - clamp(fwidth(xs) * 1.7, .04, .16), band2) * (1. - smoothstep(.12, .85, d)) * step(.4, vn(pw * .5 + vec2(floor(xs) * 3.7, 0.))) * (1. - river);
  float bub = step(.965, wpx) * (1. - smoothstep(.25, 1.1, d)) * smoothstep(.1, .3, d);
  float foam = clamp(edge + edge2 * .85 + roll + streak + bub * .8, 0., 1.);
  float halo = step(d + (by - .5) * .16, .32 + river * .24 + n * .16) * (1. - foam); d = d0;
  // night: the colours drain toward a cool moonlit navy, matching the sky; the foam stays pale under the moon
  float lum = dot(c, vec3(.3, .55, .15));
  c = mix(c, vec3(lum * .5, lum * .78, lum * 1.2), uNight * .5) * (1. - uNight * .2);
  c = mix(c, mix(vec3(.64, .91, .86), vec3(.42, .55, .7), uNight), halo * .35 * near);
  c = mix(c, mix(vec3(.95, .98, .97), vec3(.8, .88, 1.), uNight), foam * near);
  c *= uLight;
  // round 33 (SKY): the sky in the waves: its hue by the hour (dawn gold, the noon blue, dusk rose, the night's navy)
  // with the painted tones' own values kept, more of it at a glancing look (a low camera, toward the horizon)
  c = skyRefl(c, vWp, step(.45, wave) * .5 + step(.64, wave) * .5, vec2(w1 - .5, w2 - .5) * .5, (1. - foam) * (.35 + .65 * smoothstep(.05, .6, d)));
  // the glitter path toward the sun (or the moon): sheen on the crests and a thick scatter of glints
  float ps = skyPath(vWp.xz, uSunV, uPathS), pm = skyPath(vWp.xz, uMoonV, uPathM), pth = min(1., ps + pm) * (1. - foam) * smoothstep(.02, .2, d);
  vec3 pc = mix(uMoonC, uPathC, ps / max(ps + pm, 1e-3));
  c = mix(c, mix(c, pc, .45), step(.62 - pth * .12, wave) * step(.25, pth) * pth);
  // glints: short dashes that flicker on the crests, warm under the sun, silver (and fewer) under the moon
  vec2 gc = floor(r * vec2(1.6, 7.)); float g = gh(gc + floor(uTime * 2. + gh(gc) * 9.));
  float glint = step(.68 - pth * .3, wave) * step(.86 + uNight * .05 - pth * .32, g) * (1. - foam) * max(smoothstep(.2, .8, d), step(.02, d) * pth);
  c = mix(c, mix(uGlint, pc * 1.15, pth), glint * (.55 - uNight * .1 + pth * .4));
  float a = mix(.62, .95, smoothstep(0., 2.6, d));
  a = max(a, foam * .95);
  a *= 1. - .4 * (1. - smoothstep(.15, .45, d)) * (1. - smoothstep(.03, .07, dslope)) * (1. - foam); // flat shallows: clear
  float fogK = smoothstep(uFogN, uFogF, vFogD);
  c = mix(c, uFog, fogK);
  gl_FragColor = vec4(c, uFar > .5 ? 1. : a);
}`;

export class Water {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = withSky({ uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) }, uFog: { value: new THREE.Color('#9cc8e0') }, uFogN: { value: 60 }, uFogF: { value: 160 }, uGlint: { value: new THREE.Color('#fff8e0') }, uFar: { value: 0 }, uNight: { value: 0 } });
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.uniforms, transparent: true, depthWrite: false });
    const farU = Object.assign({}, this.uniforms, { uFar: { value: 1 } });
    this.farMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: farU });
    // far plane: open sea beyond the streamed chunks, sunk so loaded sea floor always covers it
    const fg = new THREE.PlaneGeometry(4000, 4000, 1, 1).rotateX(-Math.PI / 2);
    fg.setAttribute('depth', new THREE.BufferAttribute(new Float32Array(4).fill(30), 1));
    fg.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(8), 2));
    fg.setAttribute('rq', new THREE.BufferAttribute(new Float32Array(8), 2));
    this.far = new THREE.Mesh(fg, this.farMat); this.far.position.y = -9; this.far.frustumCulled = false; this.far.renderOrder = -1;
    scene.add(this.far);
  }
  // build the water surface for a chunk from its sampled heights (H) and water levels (W)
  build(ch) {
    const H = ch.H, W = ch.W, L = new Float32Array(V * V), ok = new Uint8Array(V * V);
    let any = false;
    for (let k = 0; k < V * V; k++) if (W[k] > -999) { L[k] = W[k]; ok[k] = 2; any = true; }
    if (!any) return null;
    // extend one vertex past the shore so the surface meets the bank under the terrain
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const k = j * V + i; if (ok[k]) continue;
      let lv = -Infinity;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= V || jj >= V) continue;
        const kk = jj * V + ii; if (ok[kk] === 2 && W[kk] > lv) lv = W[kk];
      }
      if (lv > -Infinity) { L[k] = lv; ok[k] = 1; }
    }
    // river reaches crossing this chunk: their centre lines run from source to mouth, so they give the downstream direction
    // even on the flat pools between the river's steps, where the surface itself has no slope to follow
    const segs = [];
    for (const r of RIVERS_LIST) for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1], hw = r.w * .5 + 6;
      if (Math.max(a[0], b[0]) < ch.x0 - hw || Math.min(a[0], b[0]) > ch.x0 + CS + hw || Math.max(a[1], b[1]) < ch.z0 - hw || Math.min(a[1], b[1]) > ch.z0 + CS + hw) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2);
      segs.push({ ax: a[0], az: a[1], dx, dz, l2, l, tx: dx / l, tz: dz / l, hw, s0: arcLen(r)[i] });
    }
    const pos = [], dep = [], flw = [], rqs = [], map = new Int32Array(V * V).fill(-1);
    const vert = (k) => {
      if (map[k] >= 0) return map[k];
      const i = k % V, j = (k - i) / V, x = ch.x0 + i * STEP, z = ch.z0 + j * STEP;
      map[k] = pos.length / 3; pos.push(x, L[k], z); dep.push(L[k] - H[k]);
      // rivers flow downhill along the surface (faster down the steps), pools along the river's course
      const l = (ii, jj) => { ii = Math.max(0, Math.min(V - 1, ii)); jj = Math.max(0, Math.min(V - 1, jj)); const kk = jj * V + ii; return ok[kk] ? L[kk] : L[k]; };
      let fx = l(i - 1, j) - l(i + 1, j), fz = l(i, j - 1) - l(i, j + 1);
      const m = Math.hypot(fx, fz);
      // river space for the shader: metres down the nearest course and the signed offset across it
      let bd = Infinity, tx = 0, tz = 0, na = Infinity, rs = x, rt = z;
      for (const sg of segs) {
        const t = Math.max(0, Math.min(1, ((x - sg.ax) * sg.dx + (z - sg.az) * sg.dz) / sg.l2));
        const d = Math.hypot(x - sg.ax - sg.dx * t, z - sg.az - sg.dz * t);
        if (d < na) { na = d; rs = sg.s0 + t * sg.l; rt = (z - sg.az) * sg.tx - (x - sg.ax) * sg.tz; }
        if (L[k] > .05 && d < sg.hw && d < bd) { bd = d; tx = sg.tx; tz = sg.tz; }
      }
      rqs.push(rs, rt);
      const sp = Math.min(1.4, .6 + m * 6);
      if (bd < Infinity) { fx = tx * sp; fz = tz * sp; } else if (L[k] > .05 && m > 1e-4) { fx *= sp / m; fz *= sp / m; } else fx = fz = 0;
      flw.push(fx, fz);
      return map[k];
    };
    const idx = [];
    const tri = (a, b, c) => { if (ok[a] && ok[b] && ok[c] && (ok[a] === 2 || ok[b] === 2 || ok[c] === 2)) idx.push(vert(a), vert(b), vert(c)); };
    for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
      const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
      if ((i + j) % 2) { tri(a, c, b); tri(b, c, d); } else { tri(a, c, d); tri(a, d, b); }
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('depth', new THREE.Float32BufferAttribute(dep, 1));
    g.setAttribute('flow', new THREE.Float32BufferAttribute(flw, 2));
    g.setAttribute('rq', new THREE.Float32BufferAttribute(rqs, 2));
    g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.renderOrder = 2; m.userData.water = true;
    ch.group.add(m); ch.water = m;
    return m;
  }
  dispose(ch) { if (ch.water) { ch.water.geometry.dispose(); ch.water = null; } }
  update(dt, camera, fog, light) {
    this.uniforms.uTime.value += dt;
    if (fog) {
      const u = this.uniforms, f = fog.color; u.uFog.value.copy(f); u.uFogN.value = fog.near; u.uFogF.value = fog.far;
      // night from the sky's own fog colour (it follows the same keyframes as sky.night): dark navy fog = night
      const lum = f.r * .3 + f.g * .55 + f.b * .15, k = Math.min(1, Math.max(0, (.55 - lum) / .4));
      u.uNight.value = k * k * (3 - 2 * k);
      u.uGlint.value.copy(GLINT_DAY).lerp(GLINT_NIGHT, u.uNight.value);
    }
    if (light) this.uniforms.uLight.value.copy(light);
    this.far.position.x = camera.position.x; this.far.position.z = camera.position.z;
  }
}
