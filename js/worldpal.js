// The world's shared palette and its painted surfaces (round 33, stages 5 and 6; Roy: "the whole game in the new V's
// pixel-art style: rounder shapes, 4 to 6 painted tones per material with a cool violet shade and a warm light,
// finishes, one palette shared by the whole world").
//
// WORLD is the palette the land, the water and the buildings draw from: each material has a five-step ramp, dark to
// light, whose dark steps lean cool violet and whose light steps lean warm (like the new V's sprite ramp). TONE_GLSL is
// the same ramp as a shader function, so the ground (chunks.js), the trees and rocks, the water and the props all step
// their tones the same way.
//
// paintWorld(material) gives a vertex-coloured toon material (props.js bake: every house, temple, dock, stall, cave,
// realm and piece of furniture in the game ends up in one of those) a painted pixel texture, chosen per pixel from the
// colour the surface was given:
//   stone   dressed blocks with dark joints and a lit lip (walls, wells, steps), rough grain and cracks on rocks
//   marble / plaster / bone   soft mottled patches in three tones and a few chips
//   wood    planks along the piece's long axis (the bake tells each part's long axis), grain lines, seams and knots
//   terracotta   rows of round-ended tiles on sloping faces, fired-clay grain elsewhere
//   gold / bronze   bright glints and a dark seam band; straw: stroked fibres
//   leaves  clusters of leaves, each lit along its top and shaded under
//   cloth / paint   broad folds and a fine weave
// and, on the hard pieces, worn edges: a one-pixel lit lip along each upper edge, a dark one along each lower edge,
// pale chips on the upright corners (the bake tells each part's box, so this costs no geometry). Everything fades to the
// flat colour where its cells would be smaller than a screen pixel or two, so nothing shimmers in the distance.
// Purely a look: geometry, colliders and every lookup are untouched.
import * as THREE from './three.module.min.js';
import { GFX, onGfx } from './render.js';

// ------------------------------------------------------------------ the palette
// ramp(base): five tones round a base colour, the same steps as the shader's wpTone
export const TONES = [[.62, .58, .70], [.82, .79, .88], [1, 1, 1], [1.08, 1.05, .97], [1.16, 1.11, 1.0]];
export function ramp(hex) { const c = new THREE.Color(hex); return TONES.map(([r, g, b]) => new THREE.Color(Math.min(1, c.r * r), Math.min(1, c.g * g), Math.min(1, c.b * b)).getStyle()); }
// the shared world palette: base colours (sRGB) per material family; ramps come from ramp()
export const WORLD = {
  // the land
  grass: '#5f8644', grass2: '#6d9450', grassDry: '#a29a5e', grassLush: '#4e6f3c', soil: '#5c4630', sand: '#e2d1a0', sandWet: '#bfa97c',
  path: '#b9a072', rock: '#958d7f', rock2: '#7f786c', cliff: '#8a8072', snow: '#eef2f6', snowShade: '#c8d2e6',
  // leaves and bark
  leaf: '#3f6a34', leafDark: '#24402a', leafLight: '#7e9f4e', leafSun: '#a8b866', olive: '#6a7a5a', pine: '#2a4a36', bark: '#5a4330', barkPale: '#8c8270',
  // water
  shallow: '#78c2b2', water: '#2f8fb0', deep: '#1c4d78', foam: '#f2f6f2',
  // the buildings
  marble: '#eee8d8', limestone: '#d8ccb0', plaster: '#f3efe6', terra: '#bc5a33', wood: '#7a5230', woodDark: '#4a3020', bronze: '#b0702f', gold: '#e2ab38',
  // the shade and the light every ramp leans to
  shade: '#5a4a78', light: '#fff0c8', outline: '#1c1426',
};

// ------------------------------------------------------------------ the tone ramp, in GLSL
export const TONE_GLSL = `
vec3 wpTone(vec3 base, float f){ // five painted tones round a base colour: f = 0 darkest .. 1 lightest, .5 = the base
  float s = floor(clamp(f, 0., .999) * 5.);
  return base * (s < .5 ? vec3(.62, .58, .70) : s < 1.5 ? vec3(.82, .79, .88) : s < 2.5 ? vec3(1.) : s < 3.5 ? vec3(1.08, 1.05, .97) : vec3(1.16, 1.11, 1.));
}
vec3 wpToneW(vec3 base, float f){ // the same steps with warm darks (sandstone, sand-coloured paving): umber, not lavender
  float s = floor(clamp(f, 0., .999) * 5.);
  return base * (s < .5 ? vec3(.65, .58, .5) : s < 1.5 ? vec3(.85, .8, .74) : s < 2.5 ? vec3(1.) : s < 3.5 ? vec3(1.07, 1.04, .96) : vec3(1.14, 1.09, .98));
}`;

// leaves, the same everywhere (trees and bushes of the wild, chunks.js; hedges, vines and potted plants of the props):
// overlapping scales of leaf clusters laid out on the screen's own axes (the game camera's fixed yaw and pitch), so each
// cluster reads as a round clump with a lit cap and a shaded lip, the way a hand-painted crown does, whatever the
// facet under it. wp = world position, up = the surface normal's height (lit tops get the brighter caps).
export const LEAF_GLSL = `
float wpLeafH(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wpLeaf(vec3 wp, float up, float sc){
  vec2 q = vec2(dot(wp, vec3(.7071, 0., -.7071)), dot(wp, vec3(-.587, .557, -.587))) * vec2(2.7, 3.2) * sc;
  vec2 iq = floor(q), fq = fract(q), v1 = vec2(0.); float d1 = 9., d2 = 9., h1 = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { // the nearest clump centres (a jittered grid)
    vec2 c = iq + vec2(float(i), float(j)); float h = wpLeafH(c);
    vec2 o = vec2(float(i), float(j)) + vec2(h, fract(h * 7.31)) * .76 + .12 - fq;
    vec2 e = o * vec2(1., 1.2); float d = dot(e, e);
    if (d < d1) { d2 = d1; d1 = d; v1 = o; h1 = h; } else if (d < d2) d2 = d;
  }
  float lit = clamp(up * .7 + .55, 0., 1.), s = dot(-v1, vec2(-.45, .9)), r = sqrt(d1);
  float f = .44 + (h1 - .5) * .18;
  if (s > .14 && r < .5) f = .6 + .2 * lit * step(.24, s);   // the clump's sunlit upper left, its brightest rim
  else if (s < -.2) f = .3;                                   // its shaded lower right
  if (s < -.12 && sqrt(d2) - r < .05 && h1 > .45) f = .24;   // here and there a shadow tucked under it, where the next clump overlaps
  return f;
}`;

// ------------------------------------------------------------------ the painted surfaces
const HEAD = `
varying vec3 vWpP; varying vec3 vWpN; varying vec3 vWpG; varying vec3 vWpB; varying vec3 vWpS; varying vec3 vWpW;
${LEAF_GLSL}
float wh3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float wh2(vec2 p){ return wh3(vec3(p, 17.31)); }
float wvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh2(i), wh2(i + vec2(1., 0.)), f.x), mix(wh2(i + vec2(0., 1.)), wh2(i + vec2(1., 1.)), f.x), f.y); }
vec3 wHsv(vec3 c){ vec4 K = vec4(0., -1. / 3., 2. / 3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); return vec3(abs(q.z + (q.w - q.y) / (6. * d + 1e-6)), d / (q.x + 1e-6), q.x); }
${TONE_GLSL}
vec3 wpPaint(vec3 base, vec3 vc, vec3 p, vec3 n, vec3 grain, vec3 bx, vec3 hs){
  vec3 h = wHsv(max(vc, vec3(0.)));    // classify by the colour it was given (the game keeps colours as authored: main.js turns ColorManagement off)
  float hue = h.x, sat = h.y, val = h.z;
  float fw = max(length(dFdx(p)), length(dFdy(p))) + 1e-5; // metres per screen pixel here
  float fine = clamp(.075 / fw - 1.2, 0., 1.), coarse = clamp((.4 / fw - 5.) / 4., 0., 1.);
  vec3 an = abs(n); bool top = an.y > .7071;
  vec2 uv = top ? p.xz : (an.x > an.z ? p.zy : p.xy);
  bool aligned = max(an.x, max(an.y, an.z)) > .985;
  float f = .5; float edges = 1.; float warm = 0.; float rim = 0.;
#ifdef WP_LOW
  // the low quality tier (render.js GFX, weak phones): one cheap speckle, no families, no finishes
  float s0 = wh3(floor(p * 12.)); return wpTone(base, .5 + (s0 > .85 ? .14 : (s0 < .12 ? -.12 : 0.)) * fine);
#endif
  // the family: 0 near-black, 1 marble/plaster, 2 dressed stone, 3 rough stone, 4 leaves, 5 terracotta, 6 wood,
  // 7 gold/bronze, 8 straw, 9 cloth/paint (WP_FORCE: a material that says what it is)
  int cls = 9;
  float mnh = min(hs.x, min(hs.y, hs.z)), mxw = max(hs.x, hs.z); // (declared for both branches: with WP_FORCE the finishes below still read them, and the shader did not compile: a realm's painted ground was not drawn)
#ifdef WP_FORCE
  cls = WP_FORCE;
#else
  // worldlook2 (Roy 19.11: the halls as finely painted as the character): a roof (a broad sloped plane of a thick part: a
  // hipped roof, a porch roof) is tiled in whatever colour it was given: the warriors' red, the archers' green, the
  // rogues' dusk, not a red cloth or a green leaf
  if (hs.x > 0. && mnh > .06 && mxw > 1.8 && hs.y < mxw * .9 && n.y > .25 && an.y < .985 && length(fwidth(n)) / fw < .5 && val > .06 && !(sat < .2 && val > .74)
    && (bx.y > .97 || abs(bx.y - 1. + 2. * max(abs(bx.x), abs(bx.z))) < .2 || abs(bx.y - 1. + 2. * (abs(bx.x) + abs(bx.z))) < .2)) cls = hue >= .075 && hue < .17 && sat > .4 && val > .4 ? 11 : 10; // (a slab's top, or the faces of a pyramid: not a faceted boulder)
  else if (hs.x > 0. && mxw > .7 && abs(hs.x - hs.z) < mxw * .15 && hs.y < mxw * 1.3 && n.y > .2 && length(fwidth(n)) / fw > .5 && sat > .2 && !(hue > .16 && hue < .5) && !(hue > .015 && hue < .09) && val > .15) cls = 12; // worldlook2: a dome (the mages' blue cupola), tiled in rings (not a jar: no clay or ochre)
  else if (val < .15) cls = 0;
  else if (sat < .2 || (sat < .32 && val > .7 && hue > .05 && hue < .17)) cls = (hs.x > 0. && min(hs.x, min(hs.y, hs.z)) < .04) || val > .74 ? 1 : (aligned ? 2 : 3); // (pale sandstone and limestone too; worldlook: a thin pale sheet keeps the warm mottle of pale cloth and plaster, not masonry: an awning's stripes in a shaded village drew as bricks)
  else if (hue > .16 && hue < .5 && (length(fwidth(n)) / fw > .25 || (!aligned && min(hs.x, min(hs.y, hs.z)) > .08))) cls = 4; // (rounded greens, or faceted green lumps: not thin boards and awnings)
  else if (hue >= .025 && hue < .075 && sat > .42 && val > .45) cls = 5; // (reds below .025 are paint and cloth)
  else if (hue >= .02 && hue < .17 && val < .66) cls = 6;
  else if (hue >= .075 && hue < .17 && sat > .4) cls = sat > .62 && val > .6 ? 7 : 8;
  else if (aligned && hs.x > 0. && mnh > .06 && hs.x + hs.y + hs.z - mnh - max(hs.x, max(hs.y, hs.z)) > .6) cls = 2; // worldlook2: a broad coloured block (a hall's green podium, a painted wall) is dressed stone in its colour, not a cloth
#endif
  if (cls == 10) { // roof tiles: barrel tiles in courses down the slope, each course's lower lip lit, a shadow under the
    // course above, a tile here and there darker or paler (the character's painted ramp: a cool shade, a warm light)
    vec2 dh = normalize(n.xz + vec2(1e-5));
    float a = dot(p.xz, vec2(-dh.y, dh.x)) * 2.5, r = dot(p.xz, dh) / max(n.y, .3) * 2.8;
    a += floor(r) * .5;
    float fa = fract(a), fr = fract(r), t = wh2(floor(vec2(a, r)) + 11.), cr = 1. - abs(fa - .5) * 2.;
    float k = .42 + t * .14 + (cr > .62 ? .1 : (cr < .22 ? -.1 : 0.));
    if (t > .93) k -= .14; else if (t < .05) k += .12;
    if (fr < .1 + (1. - cr) * (1. - cr) * .26) k = .1; else if (fr > .86) k = .8; else if (fa < .05) k = .2;
    f = mix(.5, k, clamp((.4 / fw - 5.) / 3., 0., 1.)); edges = 0.;
  } else if (cls == 11) { // thatch on a roof: courses of straw down the slope, every strand its own tone, a lit top to each
    // course and a ragged shaded lip where it laps the next (props.js cityTex 'thatch', painted here)
    vec2 dh = normalize(n.xz + vec2(1e-5));
    float a = dot(p.xz, vec2(-dh.y, dh.x)), r = dot(p.xz, dh) / max(n.y, .3) * 2.6, fr = fract(r);
    float st = wh2(vec2(floor(a * 16.), floor(r))), lip = .78 + wh2(vec2(floor(a * 8.), floor(r) + 3.)) * .14;
    float k = .42 + st * .18;
    if (fr < .08) k = .7; else if (fr > lip) k = .14; else if (fr > lip - .07) k = .3; else if (st > .9) k = .76;
    f = mix(.5, k, clamp((.3 / fw - 4.) / 3., 0., 1.)); edges = 0.; warm = 1.;
  } else if (cls == 12) { // a dome's tiles: rings of scales from the eave to the crown, fewer round the top, each lit above
    float lat = (1. - n.y) * 7.5, rw = sqrt(max(1. - n.y * n.y, .02)), lo = atan(bx.z, bx.x) * 1.6 * max(1., floor(rw * 8.) / 2.);
    lo += floor(lat) * .5;
    float fa = fract(lo), fr = fract(lat), t = wh2(floor(vec2(lo, lat)) + 5.), cr = 1. - abs(fa - .5) * 2.;
    float k = .44 + t * .12 + (cr > .6 ? .1 : 0.);
    if (fr > .82 - (1. - cr) * (1. - cr) * .3) k = .14; else if (fr < .14) k = .78;
    f = mix(.5, k, clamp((hs.x * .5 / fw - 5.) / 4., 0., 1.)); edges = 0.;
  } else if (cls == 0) { // near-black: iron, soot, dark wood: grain only
    float s = wh3(floor(p * 18.)); f = .5 + (s > .9 ? .3 : (s < .1 ? -.2 : 0.)) * fine;
  } else if (cls == 1) { // marble, plaster, bone: soft mottled patches, a few chips
    // (whites stay warm: the mottling steps up into the warm light, the cool shade only in rare small chips)
    float m = wvn(uv * 1.4 + 3.) * .6 + wvn(uv * 4.2) * .4;
    f = mix(.5, m > .6 ? .7 : (m < .2 ? .34 : .5), fine);
    float s = wh3(floor(p * 20.)); if (s > .975) f = mix(f, .3, fine);
    warm = 1.; // (pale stone stains umber, never lavender: Roy on the stage-1 paving)
    if (top && hs.x > 0. && mnh > .08 && min(hs.x, hs.z) <= 1.2 && mxw > .7) { // worldlook2: the top of a beam, a wall's coping, a
      // step: seen from the game's camera most of all, laid in blocks across its length, a lit lip by each joint, a chip now and then
      vec3 gd = dot(grain, grain) > .25 ? normalize(grain) : vec3(1., 0., 0.);
      float al = dot(p, gd) * .9, fa = fract(al), t = wh2(vec2(floor(al), 13.));
      float k = .46 + t * .14 + (m > .6 ? .08 : (m < .2 ? -.1 : 0.));
      if (fa < .03) k = .24; else if (fa < .07) k = .7; else if (t > .85 && fa > .8 && fa < .9 && wh3(floor(p * 6.)) > .5) k = .3;
      f = mix(f, k, coarse);
    }
    if (!top && an.y < .3 && hs.x > 0. && mnh > .1 && hs.y > .3 && mxw > .9) { // worldlook2: the upright face of a solid pale block (a
      // cella's wall, a podium, a pier) laid in long even courses with fine joints, each block lit along its top: as the kit's 'iso'
      vec2 q = vec2(uv.x * 1.1, uv.y * 2.4); q.x += floor(q.y) * .5 + wh2(vec2(floor(q.y), 2.)) * .3;
      vec2 fr = fract(q); float t = wh2(floor(q) + 6.);
      float k = .46 + t * .12 + (m > .6 ? .08 : (m < .2 ? -.1 : 0.));
      if (fr.y < .045 || fr.x < .022) k = .24; else if (fr.y > .9) k = .7; else if (fr.y < .1) k = .38;
      if (t > .9 && fr.y > .1 && abs(fr.x - .3 - fr.y * .3) < .015) k = .26; // a hairline crack
      f = mix(f, k, coarse);
    }
    if (top && hs.x > 0. && min(hs.x, hs.z) > 1.2 && hs.y > .06) { // a broad pale floor (a stylobate, a court): big flags, fine joints (worldlook: not a thin cloth, an awning's pale stripes)
      vec2 q = uv * vec2(.8, 1.1); q.x += floor(q.y) * .5;
      vec2 fr = fract(q); float t = wh2(floor(q) + 4.);
      float k = .44 + t * .14;
      if (fr.x < .025 || fr.y < .035) k = .2; else if (fr.x < .05 || fr.y < .07) k = .68;
      f = mix(f, k, coarse);
    }
  } else if (cls == 2) { // dressed stone: blocks or flags with dark joints, a lit lip and a shaded foot
    vec2 q = top ? uv * vec2(2.3, 2.9) : vec2(uv.x * 1.9, uv.y * 3.3);
    q.x += floor(q.y) * .5 + wh2(vec2(floor(q.y), 5.)) * .35;
    vec2 c = floor(q), fr = fract(q); float t = wh2(c);
    f = .3 + t * .42; if (t > .82 && fr.y < .5) f -= .12; // (worldlook3: three or four shades from block to block, a weathered foot on some, not a flat grid)
    float jx = .055, jy = .075;
    if (fr.x < jx || fr.y < jy) f = mix(f, .05, coarse);
    else if (fr.y > .84 || fr.x < jx * 2.) f = mix(f, .8, coarse);
    else if (fr.y < jy * 2.2 || fr.x > 1. - jx * 1.6) f = mix(f, .28, coarse); // (worldlook3: each block pillow-shaded: lit top and left, shaded foot and right)
    float s = wh3(floor(p * 22.)); f += (s > .94 ? -.16 : (s < .05 ? .14 : 0.)) * fine;
    // worldlook (Roy 18.11: the buildings as finely painted as the character): a block now and then with a hairline crack
    // down it, others with a lit chip on the upper corner (as the kit's tiles, props.js cityTex)
    float u2 = wh2(c + 7.);
    if (u2 > .91 && fr.y > jy * 2.2 && abs(fr.x - .5 - (fr.y - .5) * .35 + sin(fr.y * 19. + t * 6.) * .035) < .022) f = mix(f, .14, coarse);
    else if (u2 < .4 && fr.x > jx * 2. && fr.x < jx * 3.6 && fr.y > .72 && fr.y < .84) f = mix(f, .92, coarse);
    warm = step(.08, h.y) * step(h.x, .2); // sand-coloured stone keeps warm darks
  } else if (cls == 3) { // rough stone: grain, strata and cracks
    float g = wh3(floor(p * vec3(7., 9., 7.))), cr = wh3(floor(vec3((p.x - p.z) * 3., p.y * 9., p.x + p.z)));
    float st = fract(p.y * 1.3 + wvn(p.xz * .4) * 1.2);
    f = .5 + ((g - .5) * .3 - step(.88, cr) * (top ? .08 : .3) + step(.86, g) * step(.2, n.y) * .16 + (st < .1 ? -.18 : (st < .2 ? .12 : 0.)) * (1. - an.y)) * fine;
    if (top) { // a rock floor (a realm's ground, a cave floor): soft worn patches and a few pebbles, not grain noise
      float m = wvn(p.xz * .7 + 9.) * .65 + wvn(p.xz * 2.1) * .35;
      f = .5 + ((m > .62 ? .12 : (m < .3 ? -.1 : 0.)) + (g > .93 ? .14 : (g < .04 ? -.14 : 0.))) * fine;
    }
    edges = 0.;
  } else if (cls == 4) { // leaves (rounded greens): clusters of leaves
    f = mix(.5, wpLeaf(vWpW, n.y, 1.25), clamp(.06 / fw - 1., 0., 1.)); edges = 0.;
  } else if (cls == 5) { // terracotta: tiles on slopes, fired clay elsewhere
    if (!top && n.y > .2) {
      vec2 q = vec2(uv.x * 4.6, p.y * 6.2); q.x += floor(q.y) * .5;
      vec2 fr = fract(q); float arc = abs(fr.x - .5) * 2.;
      float k = .54 + (wh2(floor(q)) - .5) * .2;
      if (fr.y < .14 + arc * arc * .3) k = .1; else if (fr.y > .8) k = .8; else if (arc > .88) k = .3;
      f = mix(.5, k, coarse); edges = 0.;
    } else { float s = wh3(floor(p * 16.)); f = .5 + ((s - .5) * .22 + (fract(p.y * 7.) < .12 ? -.12 : 0.)) * fine; }
  } else if (cls == 6) { // wood: planks along the part's long axis, grain, seams and knots
    vec3 gd = dot(grain, grain) > .25 ? normalize(grain) : vec3(0., 1., 0.);
    vec3 ac = cross(n, gd); if (dot(ac, ac) < .04) ac = cross(n, vec3(.6, 0., .8)); ac = normalize(ac);
    float along = dot(p, gd), across = dot(p, ac);
    float pl = across * 5.2, fp = fract(pl), t = wh2(vec2(floor(pl), 3.));
    float k = .34 + t * .32; // (worldlook3: board to board three shades, as the character's leather straps)
    float gl = wh2(vec2(floor(across * 14.), floor(along * 1.7 + t * 7.)));
    k += gl > .74 ? -.15 : (gl < .1 ? .12 : 0.);
    if (wh2(vec2(floor(along * 2.6), floor(pl)) + 9.) > .96 && abs(fract(along * 2.6) - .5) < .14 && abs(fp - .5) < .22) k = .12; // a knot
    f = mix(.5, k, fine);
    if (fp < .07) f = mix(f, .07, coarse); else if (fp < .13) f = mix(f, .74, coarse);
    warm = 1.;
  } else if (cls == 7) { // gold and bronze: glints and a dark seam band
    float s = wh3(floor(p * 12.)); f = .5 + ((s > .9 ? .38 : (s < .2 ? -.14 : 0.)) + (fract(p.y * 3.) < .08 ? -.2 : 0.)) * fine; warm = 1.;
  } else if (cls == 8) { // straw and rope: stroked fibres along the part
    vec3 gd = dot(grain, grain) > .25 ? normalize(grain) : vec3(0., 1., 0.);
    float s = wh2(vec2(floor(dot(p, normalize(cross(n, gd) + 1e-4)) * 16.), floor(dot(p, gd) * 4.)));
    f = .5 + (s > .7 ? -.18 : (s < .2 ? .16 : 0.)) * fine; edges = .5; warm = 1.;
  } else if (hs.x > 0. && mnh > .06) { // worldlook2: paint on a thick part (a painted beam, a board, a coloured wall):
    // brush strokes along it and the paint worn off in patches, the darker undercoat showing; worn edges as the stone
    float b = wh2(floor(vec2(uv.x * 9., uv.y * 2.4)) + 21.), w0 = wvn(uv * 2.6 + 5.);
    f = .5 + (b > .78 ? .1 : (b < .2 ? -.08 : 0.)) * fine;
    if (w0 > .8) f = mix(f, .26, coarse); else if (w0 > .77) f = mix(f, .7, coarse);
  } else if (hs.x > 0. && hs.y > .3 && an.y < .5) { // worldlook3: a hanging cloth (a banner, a curtain) as the character's cloak is
    // painted: folds hanging down it (a lit ridge, a shaded hollow), a hem band at the top and the foot with a dark seam, darker selvedges
    float wd = hs.x > hs.z ? bx.x : bx.z, nf = max(2., floor(max(hs.x, hs.z) * 2.6)), c = cos(wd * nf * 3.1416 + bx.y * .6);
    float k = c > .55 ? .68 : (c < -.55 ? .28 : .5);
    if (bx.y > .88) k = .8; else if (bx.y > .8) k = .18; else if (bx.y < -.88) k = .74; else if (bx.y < -.8) k = .2; else if (abs(wd) > .9) k = .32;
    f = mix(.5, k, clamp(min(hs.x, hs.y) * .4 / fw - 1., 0., 1.));
    f += (mod(floor(uv.x * 14.) + floor(uv.y * 14.), 2.) < .5 ? .04 : -.02) * fine;
    edges = 0.;
  } else { // cloth and paint: broad folds, a fine weave
    float fo = wvn(vec2(uv.x * 2.6 + 7., uv.y * .7));
    f = mix(.5, fo < .34 ? .3 : (fo > .7 ? .68 : .5), fine);
    f += (mod(floor(uv.x * 14.) + floor(uv.y * 14.), 2.) < .5 ? .05 : -.02) * fine;
    edges = .4;
  }
  float curv = length(fwidth(n)) / fw;
  // carved finishes on pale stone parts (the bake's part box): flutes down a round column, a fascia and a row of
  // dentils along a beam (an entablature, a lintel, a cornice)
  if ((cls == 1 || cls == 2) && hs.x > 0.) {
    float r = max(hs.x, hs.z);
    if (hs.y > 2.4 * r && r > .1 && (curv > .5 || abs(hs.x - hs.z) < r * .2) && an.y < .5) { // (worldlook2: a faceted shaft too)
      float u = atan(bx.z, bx.x) * 1.91 + .5, fu = fract(u);    // 12 flutes
      float k = fu < .16 ? .24 : (fu < .42 ? .64 : .5);
      f = mix(f, k, clamp(r * .8 / fw / 2.5 - 1., 0., 1.)); edges = 0.; // (worldlook2: they show from the game's camera)
    } else if (hs.y < .5 && hs.y > .08 && r > 3. * hs.y && an.y < .3 && curv < .5) {
      vec3 gd = dot(grain, grain) > .25 ? normalize(grain) : vec3(1., 0., 0.);
      float v = bx.y, al = dot(p, gd), k = f;
      if (v > .7) k = .68; else if (v > .55) k = .2;
      else if (v > -.15) k = fract(al * 3.2) < .56 ? .6 : .22;
      f = mix(f, k, clamp(hs.y * .3 / fw - 1., 0., 1.));
    }
  }
  // worn edges on the hard pieces (the bake's part box): a lit lip along upper edges, a dark one under, chips at corners
  if (edges > 0. && hs.x > 0.) {
    vec3 d = (1. - abs(bx)) * hs;
    float mn = min(d.x, min(d.y, d.z)), mx = max(d.x, max(d.y, d.z)), mid = d.x + d.y + d.z - mn - mx;
    if (curv < 4. && mx > fw * 5. && mid < fw * 2.6) { // (worldlook3: two pixels wide, brighter, as the character's rims)
      bool yEdge = abs(d.y - mid) < 1e-4 && d.y > mn + 1e-5;
      float k = yEdge ? (bx.y > 0. ? .92 : .06) : (wh3(floor(p * 9.)) > .55 ? .78 : .5);
      f = mix(f, k, edges); if (yEdge && bx.y > 0.) rim = edges;
    } else if (an.y < .3 && hs.y > .5 && curv < 4.) { // worldlook3: shade where light does not reach, in steps: the foot of a
      // wall or a pier where it meets the ground, and a band under its top (under the eaves, a cornice's shadow)
      float fromB = (bx.y + 1.) * hs.y, fromT = (1. - bx.y) * hs.y;
      if (fromB < .14) f -= .2 * edges; else if (fromB < .36) f -= .1 * edges;
      else if (fromT > fw * 2.6 && fromT < .3) f -= .12 * edges;
    }
  }
  vec3 col = warm > .5 ? wpToneW(base, f) : wpTone(base, f);
  return col + (rim * vec3(.1, .09, .08) + max(f - .55, 0.) * vec3(.26, .23, .2)) * (1. - val) * (1. - val); // (and its lit steps lifted a little: a tile's crown, a chip, a block's lip) // (worldlook3: a dark building's lit rims read even in a dim village)
}`;
const VS_DECL = 'attribute vec3 aGr; attribute vec3 aBx; attribute vec3 aHs;\nvarying vec3 vWpP; varying vec3 vWpN; varying vec3 vWpG; varying vec3 vWpB; varying vec3 vWpS; varying vec3 vWpW;';
const VS_BODY = 'vWpP = position; vWpN = normal; vWpG = aGr; vWpB = aBx; vWpS = aHs; vWpW = (modelMatrix * vec4(transformed, 1.)).xyz;';
// the low tier paints cheaply; a change of tier (the pause menu) recompiles the painted materials
const PAINTED = new Set();
function lowDefine(m) {
  const low = GFX.tier === 'low', has = !!(m.defines && m.defines.WP_LOW);
  if (low === has) return false;
  m.defines = { ...(m.defines || {}) }; if (low) m.defines.WP_LOW = 1; else delete m.defines.WP_LOW;
  m.needsUpdate = true; return true;
}
onGfx(() => { for (const r of PAINTED) { const m = r.deref(); if (m) lowDefine(m); else PAINTED.delete(r); } });
const KINDS = { dark: 0, marble: 1, plaster: 1, masonry: 2, rock: 3, leaf: 4, terra: 5, wood: 6, metal: 7, straw: 8, cloth: 9 };
// o.kind: force one family for the whole material (a cave's rock, a realm's ground), else each pixel picks by colour
export function paintWorld(m, o = {}) {
  if (m.userData.painted) return m;
  m.userData.painted = true;
  if (o.kind != null) m.defines = { ...(m.defines || {}), WP_FORCE: KINDS[o.kind] ?? 9 };
  lowDefine(m); PAINTED.add(new WeakRef(m));
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VS_DECL).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VS_BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef USE_COLOR\ndiffuseColor.rgb = wpPaint(diffuseColor.rgb, vColor.rgb, vWpP, normalize(vWpN), vWpG, vWpB, vWpS);\n#endif');
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + '|wpaint' + (o.kind ?? '') + (GFX.tier === 'low' ? 'L' : '');
  m.needsUpdate = true;
  return m;
}

// per-part attributes for the bake (props.js): the part's long axis in the baked space (grain), where each vertex sits in
// the part's own box (-1..1 per axis) and the box's half size in metres. M = part -> baked space.
const _bb = new THREE.Box3(), _c = new THREE.Vector3(), _h = new THREE.Vector3(), _ax = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
export function partFrame(geo, M) {
  if (!geo.boundingBox) geo.computeBoundingBox();
  _bb.copy(geo.boundingBox); _bb.getCenter(_c); _bb.getSize(_h).multiplyScalar(.5);
  M.extractBasis(_ax[0], _ax[1], _ax[2]);
  const s = _ax.map((a) => a.length()), hs = [_h.x * s[0], _h.y * s[1], _h.z * s[2]];
  let li = 0; if (hs[1] > hs[li]) li = 1; if (hs[2] > hs[li]) li = 2;
  const g = _ax[li].clone().normalize();
  return { cx: _c.x, cy: _c.y, cz: _c.z, hx: Math.max(_h.x, 1e-4), hy: Math.max(_h.y, 1e-4), hz: Math.max(_h.z, 1e-4), hs, g };
}
