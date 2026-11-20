// telegraph (Roy 20.11: "really upgrade the whole monster TELEGRAPH system; it isn't invested and detailed enough right now ...
// DO keep that they all mark the telegraph in RED, but you can play a bit with the shape and the way they do it + how it's
// marked on the ground"; reference sheet refs/telegraphs/telegraph_ref_20.png).
// Every red warning on the ground is one decal of ONE layer: one instanced mesh, one shader, ONE draw call for all of them
// (PERFORMANCE_RULES: no draw per instance, no per-frame allocation, nothing compiled during play). A decal is a slot of a fixed
// pool (MAX); its numbers live in six instanced vec4s, its ground in a row of a small float texture (NX x NZ heights over its
// box, sampled when it is laid, and again once a decal that rides with its monster has slid .35 m or turned ~3.5 deg away from
// where they were read: at most four decals a frame, in update), so it lies over a slope or a hump like the old meshes did.
// What a decal is:
//   shape   circle, ring (donut), cone, arc (a band of a ring: a cleave), crescent, lane, multi (n lanes, side by side or fanned),
//           cross, wave (a serpent's S-path), dial (a clock face whose hand sweeps), poly (a polygon prison: its border or its
//           floor), reticle (a sight that follows, then locks), steps (a trail of footprints)
//   pat     the drawing inside it: claws, chevrons, cracks, runes, spiral, rays, bolt, feathers, petals, thorns, waves, eye,
//           ticks, teeth, chain, hatch, blades, reticle, foot
//   fill    how its wind-up reads (k 0..1 from the move): radial (fills out from its origin), edgein (closes in from the rim),
//           sweep (an angle sweeps round), rise (the whole of it brightens), seq (its parts one after another)
//   appear  how it comes: grow, pop (with an overshoot), trace (the rim draws itself), sweep (wiped on round its centre), fade
// All of it in reds only (#ff3a2a body, a deeper red rim, a hotter red for the drawing and the strike), in flat tones on a
// 16.7 cm grid (the game's micro pixel art: no smooth gradients), the rim pulsing faster as the blow comes. strike() flashes
// it as the blow lands, and the slot is free again ~.28 s later. Old callers (projectiles.js circle / cone / lane) draw
// through here too; ?teleold=1 draws them as before (meshes), for comparison.
import * as THREE from './three.module.min.js';

export const SHAPE = { circle: 0, ring: 1, cone: 2, arc: 3, crescent: 4, lane: 5, multi: 6, cross: 7, wave: 8, dial: 9, poly: 10, reticle: 11, steps: 12 };
export const PAT = { none: 0, claws: 1, chevron: 2, cracks: 3, runes: 4, spiral: 5, rays: 6, bolt: 7, feathers: 8, petals: 9, thorns: 10, waves: 11, eye: 12, ticks: 13, teeth: 14, chain: 15, hatch: 16, blades: 17, reticle: 18, foot: 19 };
export const FILL = { radial: 0, edgein: 1, sweep: 2, rise: 3, seq: 4 };
export const APPEAR = { grow: 0, pop: 1, trace: 2, sweep: 3, fade: 4 };
// the looks old callers can name (projectiles.js circle / cone / lane o.look): a drawing, a fill, a way in
export const LOOKS = {
  plain: { pat: 'none', fill: 'radial', appear: 'pop' },
  slam: { pat: 'cracks', fill: 'radial', appear: 'pop' },
  claws: { pat: 'claws', fill: 'radial', appear: 'trace' },
  charge: { pat: 'chevron', fill: 'radial', appear: 'trace' },
  shot: { pat: 'feathers', fill: 'radial', appear: 'trace' },
  burst: { pat: 'rays', fill: 'edgein', appear: 'grow' },
  spin: { pat: 'blades', fill: 'radial', appear: 'sweep' },
  breath: { pat: 'waves', fill: 'radial', appear: 'sweep' },
  gaze: { pat: 'eye', fill: 'radial', appear: 'sweep' },
  quake: { pat: 'teeth', fill: 'radial', appear: 'trace' },
  hook: { pat: 'chain', fill: 'radial', appear: 'trace' },
  cloud: { pat: 'spiral', fill: 'rise', appear: 'grow' },
  rune: { pat: 'runes', fill: 'radial', appear: 'trace' },
  drop: { pat: 'reticle', fill: 'edgein', appear: 'pop' },
  thorns: { pat: 'thorns', fill: 'radial', appear: 'trace' },
};
// the design language every decal is drawn in (Roy 20.11: "give me 5 options ... I'll pick how I want to see the TELEGRAPH; it
// needs a design language, and then every monster's telegraph uses that language"): 1 meander, 2 molten, 3 bold, 4 claw ink,
// 5 sigil. Roy picked 2 (molten), 15% subtler: the default and the only shipped look. ?tele=1..5 (a dev switch, no menu)
// picks another for a run (tests, the options sheet); setStyle(n) at any time
export const STYLES = ['meander', 'molten', 'bold', 'ink', 'sigil'];
export const STYLE = { i: (() => { const m = /[?&]tele=([1-5])\b/.exec(globalThis.location?.search || ''); return m ? +m[1] - 1 : 1; })() }; // (Roy 20.11 picked 2, molten: the one shipped look)
export const STRIKE_T = .28; // s: the flash as the blow lands
const MAX = 128, NX = 8, NZ = 12, NH = NX * NZ, GRID = 16, LIFT = .1;

const VERT = `
precision highp float;
precision highp sampler2D;
uniform sampler2D uH;
attribute vec4 aT0; attribute vec4 aT1; attribute vec4 aT2; attribute vec4 aT3; attribute vec4 aT4; attribute vec4 aT5;
varying vec2 vL; varying vec4 vS; varying vec4 vP; varying vec4 vQ; varying vec4 vK;
float hT(int i, int j) { return texelFetch(uH, ivec2(i + j * ${NX}, gl_InstanceID), 0).r; }
void main() {
  vS = aT2; vP = aT3; vQ = aT5; vK = aT4;
  if (aT4.z <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } // a free slot: off the screen
  vec2 uv = position.xz;
  vec2 L = vec2(mix(aT1.x, aT1.y, uv.x), mix(aT1.z, aT1.w, uv.y)); vL = L;
  vec2 f = clamp(uv, 0.0, 1.0) * vec2(${NX - 1}.0, ${NZ - 1}.0); ivec2 i0 = clamp(ivec2(floor(f)), ivec2(0), ivec2(${NX - 2}, ${NZ - 2})); vec2 t = f - vec2(i0);
  float h = mix(mix(hT(i0.x, i0.y), hT(i0.x + 1, i0.y), t.x), mix(hT(i0.x, i0.y + 1), hT(i0.x + 1, i0.y + 1), t.x), t.y);
  float c = cos(aT0.z), s = sin(aT0.z);
  vec3 w = vec3(aT0.x + L.x * c + L.y * s, aT0.w + h + ${LIFT}, aT0.y - L.x * s + L.y * c);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;

const FRAG = `
precision highp float;
uniform float uTime; uniform float uK; uniform float uStyle;
varying vec2 vL; varying vec4 vS; varying vec4 vP; varying vec4 vQ; varying vec4 vK;
#define PI 3.14159265
#define TAU 6.2831853
#define PX 0.1667
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// a lane along +z in its own frame: q.x across, q.y along
float laneSd(vec2 q, float L, float hw) { return max(max(-q.y, q.y - L), abs(q.x) - hw); }
float footSd(vec2 p, float k) { // a footprint (heel pad and three toes), k its size
  vec2 e = p / (vec2(.26, .36) * k); float d = (length(e) - 1.0) * .26 * k;
  d = min(d, length(p - vec2(-.15, .46) * k) - .09 * k); d = min(d, length(p - vec2(0.0, .52) * k) - .1 * k); d = min(d, length(p - vec2(.15, .46) * k) - .09 * k);
  return d;
}
void main() {
  float shape = vS.x, pat = vS.y, fillM = vS.z, app = vS.w;
  float k = clamp(vK.x, 0.0, 1.0), age = uTime - vK.y, alphaK = vK.z, st = vK.w > 0.0 ? (uTime - vK.w) / ${STRIKE_T} : -1.0;
  if (st > 1.0) discard;
  vec2 q = (floor(vL / PX) + 0.5) * PX; // the pixel grid
  // the way in: grow / pop scale it out of its origin
  float ap = clamp(age / (app > 1.5 && app < 2.5 ? .34 : .2), 0.0, 1.0), sc = 1.0;
  if (app < .5) sc = 1.0 - (1.0 - ap) * (1.0 - ap); else if (app < 1.5) sc = ap + sin(ap * PI) * .18;
  q /= max(sc, .05);
  float r = length(q), a = atan(q.x, q.y), sd = 1e3, prog = 0.0, ang = a / TAU + .5, el = 0.0, R = 1.0, lane = 0.0;
  vec2 lu = vec2(0.0); // lane coordinates: across (-1..1), along (m)
  if (shape < .5) { R = vP.x; sd = r - R; prog = r / R; }
  else if (shape < 1.5) { R = vP.y; sd = max(vP.x - r, r - vP.y); prog = (r - vP.x) / max(vP.y - vP.x, .01); }
  else if (shape < 2.5) { R = vP.x; sd = max(r - vP.x, (abs(a) - vP.y) * max(r, .6)); prog = r / vP.x; ang = (a + vP.y) / (2.0 * vP.y); }
  else if (shape < 3.5) { R = vP.y; sd = max(max(vP.x - r, r - vP.y), (abs(a) - vP.z) * max(r, .6)); prog = (r - vP.x) / max(vP.y - vP.x, .01); ang = (a + vP.z) / (2.0 * vP.z); }
  else if (shape < 4.5) { R = vP.x; sd = max(length(q - vec2(0.0, vP.y)) - vP.x, vP.z - length(q - vec2(0.0, vP.y + vP.w))); prog = clamp((q.y - vP.y + vP.x) / (2.0 * vP.x), 0.0, 1.0); ang = clamp(q.x / (2.0 * vP.x) + .5, 0.0, 1.0); }
  else if (shape < 5.5) { R = vP.x; lane = 1.0; sd = laneSd(q, vP.x, vP.y * .5); prog = q.y / vP.x; lu = vec2(q.x / (vP.y * .5), q.y); }
  else if (shape < 6.5) {
    R = vP.y; lane = 1.0;
    for (int i = 0; i < 8; i++) {
      if (float(i) >= vP.x) break;
      float off = float(i) - (vP.x - 1.0) * .5, an = off * vQ.x, c = cos(an), s = sin(an);
      vec2 p2 = vec2(q.x * c - q.y * s - off * vP.w, q.x * s + q.y * c);
      float d = laneSd(p2, vP.y, vP.z * .5);
      if (d < sd) { sd = d; prog = p2.y / vP.y; el = (float(i) + .5) / vP.x; lu = vec2(p2.x / (vP.z * .5), p2.y); }
    }
  }
  else if (shape < 7.5) { R = vP.x; lane = 1.0; float d1 = max(abs(q.y) - vP.x, abs(q.x) - vP.y * .5), d2 = max(abs(q.x) - vP.x, abs(q.y) - vP.y * .5); sd = min(d1, d2); prog = max(abs(q.x), abs(q.y)) / vP.x; lu = d1 < d2 ? vec2(q.x / (vP.y * .5), abs(q.y)) : vec2(q.y / (vP.y * .5), abs(q.x)); }
  else if (shape < 8.5) {
    R = vP.x; lane = 1.0; float tp = min(1.0, max(q.y, 0.0) / 2.0), cx = vP.z * sin(TAU * q.y / vP.w) * tp, dx = vP.z * TAU / vP.w * cos(TAU * q.y / vP.w) * tp;
    float across = (q.x - cx) / sqrt(1.0 + dx * dx); sd = max(max(-q.y, q.y - vP.x), abs(across) - vP.y * .5); prog = q.y / vP.x; lu = vec2(across / (vP.y * .5), q.y);
  }
  else if (shape < 9.5) { R = vP.x; sd = r - vP.x; prog = r / vP.x; ang = fract((a - vP.w) * vP.z / TAU + 1.0); }
  else if (shape < 10.5) { R = vP.y; float sec = TAU / vP.x, aa = mod(a + sec * .5, sec) - sec * .5, d = r * cos(aa) - vP.y * cos(sec * .5); sd = vP.w > .5 ? d : abs(d) - vP.z * .5; prog = r / vP.y; lu = vec2(d, aa / sec); }
  else if (shape < 11.5) { R = vP.x; sd = r - vP.x; prog = r / vP.x; }
  else {
    R = vQ.y; lane = 1.0;
    for (int i = 0; i < 12; i++) {
      if (float(i) >= vP.x) break;
      vec2 c = vec2((mod(float(i), 2.0) < .5 ? -1.0 : 1.0) * vP.z, (float(i) + .5) * vP.y);
      float d = length(q - c) - vQ.y;
      if (d < sd) { sd = d; el = (float(i) + .5) / vP.x; lu = q - c; }
    }
    prog = el;
  }
  if (sd > 0.0) discard;
  float rn = r / max(R, .01);
  // the way in: trace draws the rim first (round its centre, or down a lane), sweep wipes it on round its centre
  float tc = lane > .5 ? clamp(prog, 0.0, 1.0) : ang;
  if (app > 2.5 && app < 3.5 && ang > ap) discard;
  // what is filled by now
  float filled = 0.0, front = 0.0;
  if (fillM < .5) { filled = step(prog, k); front = step(abs(prog - k) * R, .14) * step(.02, k) * step(k, .99); }
  else if (fillM < 1.5) { filled = step(1.0 - k, prog); front = step(abs(prog - (1.0 - k)) * R, .14) * step(.02, k) * step(k, .99); }
  else if (fillM < 2.5) { filled = step(ang, k); }
  else if (fillM < 3.5) { filled = 0.0; }
  else { filled = step(el, k + .001); }
  // the drawing inside
  float t = uTime, pm = 0.0;
  if (pat > .5 && pat < 1.5) { // claws: three tapered scratches (down each lane of a multi, else diagonal across it)
    if (lane > .5) { float tap = sin(clamp(prog, 0.0, 1.0) * PI); pm = step(abs(lu.x), .5 * tap); }
    else { vec2 d = vec2(q.x + q.y, q.y - q.x) * .7071 / R; for (int i = -1; i <= 1; i++) { float x = d.x - float(i) * .36, tap = 1.0 - d.y * d.y / .7; pm = max(pm, step(abs(x), .07 * max(tap, 0.0)) * step(abs(d.y), .8)); } }
  } else if (pat < 2.5) { // chevrons flowing toward the far end
    float v = lu.y - t * 3.0 - abs(lu.x) * .55; pm = step(fract(v / 1.1), .28) * step(abs(lu.x), .8);
  } else if (pat < 3.5) { // cracks out of the centre, and one round
    float n = 7.0, a8 = (a / TAU + .5) * n, cell = floor(a8), j = (hash(vec2(cell, floor(rn * 5.0))) - .5) * .5;
    pm = step(abs(fract(a8 + j * rn) - .5), .06 / max(rn, .25)) * step(.12, rn); pm = max(pm, step(abs(rn - .62 - (hash(vec2(floor(a8 * 3.0), 1.0)) - .5) * .08), .035));
  } else if (pat < 4.5) { // runes round the rim, turning slowly
    float band = step(.7, rn) * step(rn, .88), cell = floor((a / TAU + .5 + t * .02) * 18.0), u = fract((a / TAU + .5 + t * .02) * 18.0), v = (rn - .7) / .18;
    vec2 g = floor(vec2(u, v) * 3.0); pm = band * step(.45, hash(g + cell * 3.17)) * step(.12, u) * step(u, .88);
    pm = max(pm, step(abs(rn - .62), .02));
  } else if (pat < 5.5) { // a spiral, wound inward
    pm = step(fract(ang * 3.0 + rn * 2.2 + t * .9), .22) * step(.1, rn);
  } else if (pat < 6.5) { // sun rays and a core
    pm = step(fract(ang * 12.0 + t * .05), .28) * step(.38, rn) * step(rn, .86); pm = max(pm, step(abs(rn - .3), .04)); pm = max(pm, step(rn, .12));
  } else if (pat < 7.5) { // a bolt across it
    vec2 d = q / R; float y = d.y * 3.0, z = (fract(y) < .5 ? fract(y) : 1.0 - fract(y)) * .5 - .12, x = d.x - z * (mod(floor(y), 2.0) < .5 ? 1.0 : -1.0);
    pm = step(abs(x), .1) * step(abs(d.y), .85); pm = max(pm, step(abs(rn - .55), .03));
  } else if (pat < 8.5) { // feathers: dashes flying down the lane
    pm = step(fract((lu.y - t * 6.0) / 1.2), .45) * step(abs(lu.x), .34);
  } else if (pat < 9.5) { // a flower: five petals and a heart
    float pr = .55 + .4 * cos(a * 5.0 + t * .6); pm = step(rn, pr) * step(.22, rn) * .65; pm = max(pm, step(rn, .16));
  } else if (pat < 10.5) { // thorns along a border
    float tri = abs(fract((lu.y + .5) * 5.0) - .5) * 2.0; pm = step(abs(lu.x), .5 * vP.z * (1.0 - tri) + .04);
  } else if (pat < 11.5) { // waves rolling outward
    pm = step(fract(rn * 4.0 - t * 1.6), .22);
  } else if (pat < 12.5) { // an eye in a cone
    vec2 c = vec2(0.0, R * .55), e = (q - c) / (R * .26); float al = 1.0 - e.y * e.y; pm = step(abs(e.x), .9) * step(abs(e.y) * 1.0, (1.0 - e.x * e.x) * .48) * .55;
    pm = max(pm, step(length(e), .25)); pm *= step(0.0, al);
  } else if (pat < 13.5) { // a clock's ticks
    pm = step(fract(ang * 12.0 + .04), .08) * step(.8, rn); pm = max(pm, step(fract(ang * 4.0 + .02), .04) * step(.62, rn));
  } else if (pat < 14.5) { // teeth: spikes pointing down the lane
    float cell = fract(lu.y / 1.1); pm = step(abs(lu.x), (1.0 - cell) * .85) * step(.12, cell);
  } else if (pat < 15.5) { // a chain of links
    float cell = fract(lu.y / .7), odd = mod(floor(lu.y / .7), 2.0); vec2 e = vec2(lu.x * (odd < .5 ? 1.4 : 2.6), (cell - .5) * 2.0); float l = length(e); pm = step(.55, l) * step(l, .95);
  } else if (pat < 16.5) { // hatching
    pm = step(fract((q.x + q.y) / .6 - t * .4), .25);
  } else if (pat < 17.5) { // blades whirling round
    pm = step(fract(ang * 4.0 + rn * .6 - t * 2.0), .16) * step(.3, rn);
  } else if (pat < 18.5) { // a sight: crosshair, inner ring, centre (locked: it pulses)
    pm = (step(abs(q.x), .07) + step(abs(q.y), .07)) * step(.42, rn) * step(rn, .86); pm = max(pm, step(abs(rn - .3), .04)); pm = max(pm, step(rn, .08));
  } else if (pat < 19.5) { // a footprint in each step
    pm = step(footSd(lu, vQ.y * 1.25), 0.0);
  }
  pm = clamp(pm, 0.0, 1.0);
  // ---- the design language (uStyle, one for every decal: Roy picks it) ----
  // rin: how deep the shape is from its rim to its middle; ed: 0 at the rim .. 1 in the middle (an iris closes along it)
  float rin = shape < .5 || shape > 8.5 && shape < 9.5 || shape > 10.5 && shape < 11.5 ? R : shape < 1.5 ? (vP.y - vP.x) * .5 : shape < 2.5 ? min(R * .5, max(.8, R * sin(vP.y))) : shape < 3.5 ? min((vP.y - vP.x) * .5, 1.6) : shape < 4.5 ? R * .3 : shape < 5.5 ? vP.y * .5 : shape < 6.5 ? vP.z * .5 : shape < 7.5 ? vP.y * .5 : shape < 8.5 ? vP.y * .5 : shape < 10.5 ? (vP.w > .5 ? R * .8 : vP.z * .5) : vQ.y;
  float ed = clamp(-sd / max(rin, .05), 0.0, 1.0);
  // s: a coordinate round the rim (m), for anything drawn along it
  float sper = lane > .5 && shape < 11.5 ? lu.y + (lu.x > 0.0 ? 0.0 : 37.0) : ang * TAU * max(R, .5);
  float pulse = step(.5, fract(uTime * (2.0 + 6.0 * k)));
  vec3 c0 = vec3(1.0, .2, .14), c1 = vec3(.6, .04, .03), c2 = vec3(1.0, .4, .3), cs = vec3(.95, .08, .05);
  vec3 col = c0; float al = 0.0;
  float sty = uStyle;
  if (sty < .5) {
    // 1 MEANDER: a carved band of Greek key round the rim, the floor filling up in four stepped tiers
    float bw = clamp(R * .2, .5, .85), inBand = step(-bw, sd);
    float kq = floor(k * 4.0 + .0001) / 4.0, pr = fillM > 1.5 && fillM < 2.5 ? ang : fillM > .5 && fillM < 1.5 ? 1.0 - prog : prog;
    al = .12 + step(pr, kq) * .2 + step(pr, k) * .07; col = c0;
    if (step(pr, kq) > .5 && fract(pr * 4.0 + .0001) > .9) { al = .4; col = c1; } // (the tiers' steps)
    if (inBand > .5) {
      // five rows across the band (outer line, a running key of three rows, inner line), the key six cells long
      int row = int(clamp(-sd / bw * 5.0, 0.0, 4.99)), cc = int(mod(floor(sper / (bw / 5.0 * 1.15)), 6.0));
      bool on = row == 0 || row == 4 || (row == 1 && cc <= 3) || (row == 3 && cc >= 3) || (row == 2 && (cc == 0 || cc == 3)) || (row == 3 && cc == 0) || (row == 1 && cc == 5);
      al = on ? .72 + .2 * pulse * step(.25, k) : .2; col = on ? (row == 0 || row == 4 ? c1 : c0) : c1;
    }
    if (pm > 0.0 && inBand < .5) { al = max(al, .32 * pm); col = mix(col, c2, .6 * pm); }
  } else if (sty < 1.5) {
    // 2 MOLTEN: a scorched patch with a ragged edge; cracks across it glow from where the blow starts outward, embers wink
    float n = hash(floor(q / .5)), rag = (n - .5) * .22;
    if (sd + rag > 0.0) discard;
    vec2 cq = q / 1.25; vec2 ci = floor(cq), cf = fract(cq); float f1 = 9.0, f2 = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), pp = o + vec2(hash(ci + o), hash(ci + o + 17.0)) - cf; float d = dot(pp, pp); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
    float crack = step(sqrt(f2) - sqrt(f1), .17), pr = fillM > 1.5 && fillM < 2.5 ? ang : fillM > .5 && fillM < 1.5 ? 1.0 - prog : prog, lit = step(pr, k * 1.05);
    al = .2 + .1 * k; col = c1;
    if (crack > .5) { al = lit > .5 ? .62 + .2 * pulse * step(.5, k) : .24; col = lit > .5 ? c2 : c0; }
    float emb = step(.98, hash(floor(q / (PX * 2.0)) + floor(uTime * 5.0) * 3.1)) * lit; if (emb > .5) { al = .8; col = c2; }
    if (sd + rag > -.1) { al = max(al, .5); col = c1; }
    if (pm > 0.0 && crack < .5) { al = max(al, .28 * pm); col = mix(col, c0, pm); }
    al *= .85; // (Roy 20.11: "a bit more subtle, by 15%")
  } else if (sty < 2.5) {
    // 3 BOLD: a thick clean rim with a dark keyline inside it, a flat fill sweeping on with a bright front, the drawing in hot red
    float rimW = max(PX * 2.0, .12 + R * .02);
    al = .14 + .08 * k; al = max(al, filled * .32);
    if (pm > 0.0) { al = max(al, (.28 + .18 * filled) * pm); col = mix(c0, c2, step(.5, pm) * (.5 + .5 * filled)); }
    if (sd > -rimW) { al = .62 + .22 * pulse * step(.25, k); col = mix(c0, c2, pulse * step(.25, k)); }
    else if (sd > -rimW - PX) { al = .5; col = c1; }
    if (front > .5) { al = max(al, .55); col = c2; }
  } else if (sty < 3.5) {
    // 4 CLAW INK: a rough brush stroke for a rim, blood-ink slashes scratched across it one by one as the blow comes, drops
    float bn = hash(vec2(floor(sper / .5), 3.0)), bw = .14 + .24 * bn, gap = step(.86, hash(vec2(floor(sper / .9), 7.0)));
    vec2 d = vec2(q.x * .82 + q.y * .57, q.y * .82 - q.x * .57); float row = floor(d.y / .62), seg = floor(d.x / 1.6 + hash(vec2(row, 2.0)));
    float h = hash(vec2(row, seg)), fy = fract(d.y / .62), fx = fract(d.x / 1.6 + hash(vec2(row, 2.0))), tap = sin(fx * PI);
    float stroke = step(abs(fy - .5), .24 * tap + .05) * step(h, k * 1.15 + .05);
    al = .14 + .08 * k; col = c1;
    if (stroke > .5) { al = .56 + .14 * step(.5, h); col = mix(c1, c0, step(.5, hash(vec2(row, seg + 9.0)))); }
    float drop = step(.985, hash(floor(q / (PX * 2.0)) * 1.7)); if (drop > .5) { al = .7; col = c0; }
    if (sd > -bw && gap < .5) { al = .66 + .18 * pulse * step(.3, k); col = mix(c1, c0, .5 + .5 * pulse); }
    if (pm > 0.0) { al = max(al, .36 * pm); col = mix(col, c2, .5 * pm); }
  } else {
    // 5 SIGIL: two fine rings with ticks turning between them, an iris of eight blades closing from the rim to the middle
    float r1 = .17, r2 = clamp(R * .16, .5, .75), inRing = step(-r1, sd) + step(-r2 - .17, sd) * step(sd, -r2);
    float tk = step(fract(sper / .75 - uTime * .6), .3) * step(sd, -r1 - .1) * step(-r2 + .1, sd);
    float blade = .07 * sin(fract(ang * 8.0) * PI), iris = step(1.0 - k - blade, ed * (fillM > 1.5 && fillM < 2.5 ? 0.0 : 1.0) + (fillM > 1.5 && fillM < 2.5 ? 1.0 - ang : 0.0));
    float edges = step(abs(fract(ang * 8.0) - .5) * max(r, .5) * 6.3, .14) * iris;
    al = .1 + .06 * k; col = c0;
    if (iris > .5) { float odd = mod(floor(ang * 8.0), 2.0); al = odd < .5 ? .36 : .22; col = odd < .5 ? c0 : c1; if (edges > .5) { al = .6; col = c2; } }
    if (abs(ed - (1.0 - k)) * rin < .1 && k > .02 && k < .99) { al = .62; col = c2; }
    if (tk > .5) { al = .58; col = c2; }
    if (inRing > .5) { al = .74 + .2 * pulse * step(.25, k); col = mix(c0, c2, pulse * step(.25, k)); }
    if (rn < .1 + .17 / max(R, .5) && shape < .5) { al = .7; col = c2; }
    if (pm > 0.0) { al = max(al, (.26 + .16 * iris) * pm); col = mix(col, c2, .5 * pm); }
  }
  if (shape > 8.5 && shape < 9.5 && vQ.y > .5) { // a dial's hand: its sector bright, what it has swept dim
    float hh = vQ.x, dd = hh - ang; if (dd >= 0.0 && dd < vP.y / TAU) { al = .7; col = c2; } else if (dd >= 0.0) al = .08;
  }
  if (shape > 10.5 && shape < 11.5 && vQ.x > .5) al *= .8 + .4 * pulse; // a locked sight throbs
  if (shape > 11.5 && fillM > 3.5 && el > k + .001) al *= .55; // steps still to come are dimmer
  float rim = step(-max(PX * 1.5, .1), sd);
  if (app > 1.5 && app < 2.5 && tc > ap) { al *= rim > .5 ? 1.0 : ap * ap; if (rim > .5 && tc > ap + .02) discard; }
  if (app > 3.5 && app < 4.5) al *= ap;
  if (st >= 0.0) { float f = 1.0 - st, rimS = step(-max(.2, R * .06), sd), mot = step(.5, al); al = f > .5 ? max(.55, min(1.0, al * 1.5)) : max(.32, al); col = mot > .5 || rimS > .5 ? (f > .5 ? c2 : c0) : cs; al *= step(.1, f); } // the strike: the language's own marks blaze over a solid deep red, then a fading step
  if (vQ.w > .5 && lane > .5) al *= clamp(floor(clamp((R - lu.y) / max(R * .4, 1.0), 0.0, 1.0) * 4.0 + .999) / 4.0, 0.0, 1.0); // a shot's lane fades in steps at its far end
  al *= uK * alphaK;
  if (al < .01) discard;
  gl_FragColor = vec4(col, al);
}`;

const SHP = SHAPE, nm = (T, v, d) => (typeof v === 'number' ? v : T[v] ?? d);
// the decal's box in its own frame (x across, z forward), with a little margin
function bbox(s, P, Q, o) {
  const m = .3; let x0, x1, z0, z1;
  switch (s) {
    case SHP.ring: x0 = z0 = -P[1]; x1 = z1 = P[1]; break;
    case SHP.cone: case SHP.arc: {
      const L = s === SHP.cone ? P[0] : P[1], h = s === SHP.cone ? P[1] : P[2], sx = h >= Math.PI / 2 ? L : L * Math.sin(h);
      x0 = -sx; x1 = sx; z1 = L; z0 = h >= Math.PI / 2 ? -L * Math.min(1, -Math.cos(h) + .01) : 0; break;
    }
    case SHP.crescent: x0 = -P[0]; x1 = P[0]; z0 = P[1] - P[0]; z1 = P[1] + P[0]; break;
    case SHP.lane: x0 = -P[1] / 2; x1 = P[1] / 2; z0 = 0; z1 = P[0]; break;
    case SHP.multi: {
      x0 = z0 = Infinity; x1 = z1 = -Infinity; const n = P[0];
      for (let i = 0; i < n; i++) {
        const off = i - (n - 1) / 2, an = off * Q[0], c = Math.cos(an), sn = Math.sin(an);
        for (const [u, v] of [[-P[2] / 2, 0], [P[2] / 2, 0], [-P[2] / 2, P[1]], [P[2] / 2, P[1]]]) {
          const lx = u + off * P[3], x = lx * c + v * sn, z = -lx * sn + v * c; // (the shader's lane frame, turned back)
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        }
      }
      break;
    }
    case SHP.cross: x0 = z0 = -P[0]; x1 = z1 = P[0]; break;
    case SHP.wave: x0 = -(P[2] + P[1]); x1 = P[2] + P[1]; z0 = 0; z1 = P[0]; break;
    case SHP.poly: { const R = P[1] + P[2]; x0 = z0 = -R; x1 = z1 = R; break; }
    case SHP.steps: x0 = -(P[2] + Q[1]); x1 = P[2] + Q[1]; z0 = -Q[1] + P[1] * .5; z1 = P[0] * P[1] + Q[1]; break;
    default: x0 = z0 = -P[0]; x1 = z1 = P[0];
  }
  o[0] = x0 - m; o[1] = x1 + m; o[2] = z0 - m; o[3] = z1 + m; return o;
}
// the same shapes on the CPU: < 0 inside, in metres (the blows test these, so a blow lands exactly where its red is drawn)
export function shapeSd(s, P, Q, x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(x, z);
  const lane = (qx, qy, L, hw) => Math.max(-qy, qy - L, Math.abs(qx) - hw);
  switch (s) {
    case SHP.circle: case SHP.reticle: case SHP.dial: return r - P[0];
    case SHP.ring: return Math.max(P[0] - r, r - P[1]);
    case SHP.cone: return Math.max(r - P[0], (Math.abs(a) - P[1]) * Math.max(r, .6));
    case SHP.arc: return Math.max(P[0] - r, r - P[1], (Math.abs(a) - P[2]) * Math.max(r, .6));
    case SHP.crescent: return Math.max(Math.hypot(x, z - P[1]) - P[0], P[2] - Math.hypot(x, z - P[1] - P[3]));
    case SHP.lane: return lane(x, z, P[0], P[1] / 2);
    case SHP.multi: {
      let d = Infinity;
      for (let i = 0; i < P[0]; i++) { const off = i - (P[0] - 1) / 2, an = off * Q[0], c = Math.cos(an), sn = Math.sin(an); d = Math.min(d, lane(x * c - z * sn - off * P[3], x * sn + z * c, P[1], P[2] / 2)); }
      return d;
    }
    case SHP.cross: return Math.min(Math.max(Math.abs(z) - P[0], Math.abs(x) - P[1] / 2), Math.max(Math.abs(x) - P[0], Math.abs(z) - P[1] / 2));
    case SHP.wave: {
      const tp = Math.min(1, Math.max(z, 0) / 2), w = Math.PI * 2 / P[3], cx = P[2] * Math.sin(w * z) * tp, dx = P[2] * w * Math.cos(w * z) * tp;
      return Math.max(-z, z - P[0], Math.abs((x - cx) / Math.sqrt(1 + dx * dx)) - P[1] / 2);
    }
    case SHP.poly: {
      const sec = Math.PI * 2 / P[0], aa = ((a + sec / 2) % sec + sec) % sec - sec / 2, d = r * Math.cos(aa) - P[1] * Math.cos(sec / 2);
      return P[3] > .5 ? d : Math.abs(d) - P[2] / 2;
    }
    case SHP.steps: { // (step i only: Q[2] = its index, -1: any)
      let d = Infinity;
      for (let i = 0; i < P[0]; i++) { if (Q[2] >= 0 && i !== Q[2]) continue; d = Math.min(d, Math.hypot(x - (i % 2 ? 1 : -1) * P[2], z - (i + .5) * P[1]) - Q[1]); }
      return d;
    }
  }
  return Infinity;
}

// one decal on the ground; the layer hands these out (a stale handle, after kill, touches nothing)
class Tele {
  constructor(L, slot, gen) { this.L = L; this.slot = slot; this.gen = gen; this.x = 0; this.z = 0; this.a = 0; this.k = 0; this.s = 0; this.P = [0, 0, 0, 0]; this.Q = [0, 0, 0, 0]; }
  get alive() { return this.L.gens[this.slot] === this.gen && !this.L.dying[this.slot]; }
  set(k) { if (!this.alive) return; if (k >= 1.5) { this.strike(); return; } this.k = k; this.L.setK(this.slot, k); }
  move(x, z, a = this.a) { if (!this.alive) return; if (Math.abs(x - this.x) + Math.abs(z - this.z) < .02 && Math.abs(a - this.a) < .002) return; this.x = x; this.z = z; this.a = a; this.L.shift(this); }
  // a shape number of its own (a dial's hand, a sight's lock, a step's index): i 0..3 of P, 4..7 of Q
  param(i, v) { if (!this.alive) return; const A = i < 4 ? this.P : this.Q, j = i & 3; if (A[j] === v) return; A[j] = v; this.L.params(this, i < 4); }
  sync(ex) { if (!this.alive || !Array.isArray(ex)) return; for (let i = 0; i < 8; i++) { const v = +ex[4 + i]; if (Number.isFinite(v)) this.param(i, v); } }
  // the blow lands: it flashes, and its slot is free once the flash is done
  strike() { if (!this.alive) return; this.k = 1; this.L.strike(this.slot); }
  // gone: one whose wind-up had come (nearly) to its end flashes out as its blow lands; one broken off is simply gone
  kill() { if (!this.alive) return; if (this.k >= .8) this.L.strike(this.slot); else this.L.free(this.slot); }
}

export class TeleLayer {
  constructor(g, K = 1) {
    this.g = g; this.time = 0; this.n = 0; this.hi = 0; this.drawn = false;
    this.gens = new Int32Array(MAX); this.dying = new Uint8Array(MAX); this.until = new Float32Array(MAX); this.used = new Uint8Array(MAX);
    this.freeList = []; for (let i = MAX - 1; i >= 0; i--) this.freeList.push(i);
    this.box = [0, 0, 0, 0];
    const geo = new THREE.InstancedBufferGeometry(), pos = new Float32Array((GRID + 1) * (GRID + 1) * 3), idx = [];
    for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) { const p = (j * (GRID + 1) + i) * 3; pos[p] = i / GRID; pos[p + 2] = j / GRID; }
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + GRID + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.instanceCount = 0;
    this.A = [];
    for (let i = 0; i < 6; i++) { const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aT' + i, at); this.A.push(at); }
    this.dirty = 0; // a bit per attribute
    this.H = new Float32Array(NH * MAX); this.hDirty = false; this.stale = new Uint8Array(MAX); this.tOf = new Array(MAX).fill(null); this.rr = 0;
    this.tex = new THREE.DataTexture(this.H, NH, MAX, THREE.RedFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uH: { value: this.tex }, uTime: { value: 0 }, uK: { value: K }, uStyle: { value: STYLE.i } } });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.matrixAutoUpdate = false; this.mesh.userData.fx = true; this.mesh.name = 'telegraphs';
    this.mesh.onBeforeRender = () => { this.drawn = true; };
    this.geo = geo; g.scene.add(this.mesh);
  }
  // spec: { shape, x, z, a, P: [4 numbers], Q: [4 numbers], pat, fill, appear, alpha }
  add(o) {
    const slot = this.freeList.pop();
    if (slot === undefined) return NOOP; // (the pool is full: nothing drawn; never more than MAX on the ground)
    const T = new Tele(this, slot, ++this.gens[slot]);
    T.s = nm(SHAPE, o.shape, 0); T.x = o.x; T.z = o.z; T.a = o.a || 0;
    const P = o.P || [], Q = o.Q || [];
    for (let i = 0; i < 4; i++) { T.P[i] = +P[i] || 0; T.Q[i] = +Q[i] || 0; }
    if (T.s === SHP.steps && !(T.Q[1] > 0)) T.Q[1] = .5;
    this.used[slot] = 1; this.dying[slot] = 0; this.n++; if (slot + 1 > this.hi) this.hi = slot + 1;
    const b = slot * 4, A2 = this.A[2].array, A4 = this.A[4].array;
    A2[b] = T.s; A2[b + 1] = nm(PAT, o.pat, 0); A2[b + 2] = nm(FILL, o.fill, 0); A2[b + 3] = nm(APPEAR, o.appear, 1);
    A4[b] = 0; A4[b + 1] = this.time; A4[b + 2] = o.alpha ?? 1; A4[b + 3] = 0;
    this.dirty |= 4 | 16;
    this.params(T, true); this.params(T, false);
    this.place(T, true);
    return T;
  }
  params(T, isP) {
    const b = T.slot * 4, A = this.A[isP ? 3 : 5].array, S = isP ? T.P : T.Q;
    for (let i = 0; i < 4; i++) A[b + i] = S[i];
    this.dirty |= isP ? 8 : 32;
    if (isP || T.s === SHP.multi || T.s === SHP.steps) { // (its box may have changed: at once; the ground under it re-read in update)
      const bx = bbox(T.s, T.P, T.Q, this.box), A1 = this.A[1].array; A1[b] = bx[0]; A1[b + 1] = bx[1]; A1[b + 2] = bx[2]; A1[b + 3] = bx[3]; this.dirty |= 2; this.stale[T.slot] = 1;
    }
  }
  // where it lies: its frame, its box, and the ground under the box
  place(T) {
    const G = this.g.world, b = T.slot * 4, A0 = this.A[0].array, A1 = this.A[1].array, bx = bbox(T.s, T.P, T.Q, this.box);
    const y0 = G.ground(T.x, T.z), c = Math.cos(T.a), s = Math.sin(T.a);
    A0[b] = T.x; A0[b + 1] = T.z; A0[b + 2] = T.a; A0[b + 3] = y0;
    A1[b] = bx[0]; A1[b + 1] = bx[1]; A1[b + 2] = bx[2]; A1[b + 3] = bx[3];
    const H = this.H, o = T.slot * NH, hx = Math.min(.6, (bx[1] - bx[0]) / (NX - 1) * .5), hz = Math.min(.6, (bx[3] - bx[2]) / (NZ - 1) * .5);
    for (let j = 0; j < NZ; j++) {
      const lz = bx[2] + (bx[3] - bx[2]) * j / (NZ - 1);
      for (let i = 0; i < NX; i++) {
        const lx = bx[0] + (bx[1] - bx[0]) * i / (NX - 1), wx = T.x + lx * c + lz * s, wz = T.z - lx * s + lz * c;
        // the highest ground round the sample (a ledge or a hump between two samples never swallows the red)
        H[o + j * NX + i] = Math.max(G.ground(wx, wz), G.ground(wx + hx, wz), G.ground(wx - hx, wz), G.ground(wx, wz + hz), G.ground(wx, wz - hz)) - y0;
      }
    }
    this.dirty |= 1 | 2; this.hDirty = true; this.stale[T.slot] = 0; this.tOf[T.slot] = T; T.hx = T.x; T.hz = T.z; T.ha = T.a;
  }
  // a decal that turns or slides with its monster: its place at once, its ground heights (the costly part: NX x NZ x 5 ground
  // reads) only once it has gone .35 m or ~3.5 deg from where they were read, and then in update, a few decals a frame
  shift(T) {
    const b = T.slot * 4, A0 = this.A[0].array; A0[b] = T.x; A0[b + 1] = T.z; A0[b + 2] = T.a; this.dirty |= 1;
    if (Math.abs(T.x - T.hx) + Math.abs(T.z - T.hz) > .35 || Math.abs(T.a - T.ha) > .06) this.stale[T.slot] = 1;
  }
  setK(slot, k) { this.A[4].array[slot * 4] = k; this.dirty |= 16; }
  strike(slot) { const A4 = this.A[4].array, b = slot * 4; A4[b] = 1; A4[b + 3] = this.time + 1e-4; this.dying[slot] = 1; this.until[slot] = this.time + STRIKE_T; this.dirty |= 16; }
  free(slot) {
    if (!this.used[slot]) return;
    this.used[slot] = 0; this.dying[slot] = 0; this.stale[slot] = 0; this.tOf[slot] = null; this.gens[slot]++; this.n--; this.A[4].array[slot * 4 + 2] = 0; this.dirty |= 16; this.freeList.push(slot);
    while (this.hi > 0 && !this.used[this.hi - 1]) this.hi--;
  }
  // once a frame (Projectiles.update): the clock, the flashes that are done, what changed goes up in one upload each
  update(dt) {
    this.time += dt; this.mat.uniforms.uTime.value = this.time;
    for (let i = 0; i < this.hi; i++) if (this.dying[i] && this.time >= this.until[i]) this.free(i);
    for (let n = 0, k = 0; k < this.hi && n < 4; k++) { const i = (this.rr + k) % this.hi; if (this.stale[i] && this.used[i] && this.tOf[i]) { this.place(this.tOf[i]); n++; this.rr = i + 1; } }
    this.geo.instanceCount = this.hi;
    if (this.dirty) { for (let i = 0; i < 6; i++) if (this.dirty & (1 << i)) this.A[i].needsUpdate = true; this.dirty = 0; }
    if (this.hDirty) { this.tex.needsUpdate = true; this.hDirty = false; }
    this.mesh.visible = this.hi > 0 || !this.drawn; // (drawn once at the start so its program is built before any fight)
    if (!this.mesh.parent) this.g.scene.add(this.mesh);
  }
  setStyle(n) { STYLE.i = Math.max(0, Math.min(4, n | 0)); this.mat.uniforms.uStyle.value = STYLE.i; }
  clear() { for (let i = 0; i < MAX; i++) if (this.used[i]) this.free(i); }
  get count() { return this.n; }
}
const NOOP = { alive: false, k: 0, set() {}, move() {}, param() {}, sync() {}, strike() {}, kill() {} };
