// Roy 07.12 (CAMPAIGN ONLY, DIVINE PATHS): what each of the 31 shapes (cpdata.js shape) draws. VISUALS ONLY: nothing here reads or
// writes damage, targets, timings of blows, cooldowns or stamina; runtime.js calls these at the moments it already had (the cast's
// start, each authored tick, a dash's start, its way and its end, a buff's and a field's start and ticks) and once every frame of a
// cast (frame: the ribbon of light on her blade while choreo.js says it is striking).
// Roy 08.12 on The Last Fire v2 ("it looks good, run on all the skills, this is exactly the style we want"): EVERY shape is now the
// 06.12 picture (git e734d1f6: its forms, its radii and reach, its moments; an ultimate fills the screen, a first-tier skill stays
// small as it was) with every form drawn as the real matter of the skill's element instead of a flat drawn shape. The rule, form for
// form (06.12 drawn -> now real), as The Last Fire's table below says for fire:
//   the shock (a flat band + rim)          two rings of light racing out and a FRONT of the element's matter running with them
//   the slash (a flat crescent)            the sweeping crescent of light (glow.js arc) and the element thrown up along its rim
//   the column / pillar                    a bright core (glow.js beam) with the element climbing round it, matter shot up it
//   the swirl                              flames.js vortex: arms of the element turning (water, air, night, ...), matter riding them
//   the scar (disc + crack)                flames.js scorch in the element: a burn with cooling cracks, wet ground and ripples,
//                                          scoured dust, cracked earth, gold burnt in, an ink pool with violet veins
//   the ground star (rays)                 light running out along the ground, turning
//   the dome / the cage posts / the line   a ring wall of light, bolts standing on the ring, the element standing on the line
//   motes                                  the element's own matter: embers, drops, dust and chips, gusts, sparks, motes, wisps
// The vocabulary per element (flames.js KINDS / EL_KIND; one instanced draw for all of them, one ground program for both pieces):
//   fire       flame tongues, embers, sparks, dark smoke; a burn whose cracks glow and cool
//   water      sheets of water thrown up and falling back (deep translucent body, white foam, flung drops), mist; wet ground
//   wind       twists of air (two pale ribbons winding up), fast streaks, pale motes; scoured, streaked dust
//   lightning  forked white-hot bolts with a blue glow that flicker and re-strike, ground crackles, fast sparks; a burn, blue cracks
//   earth      rock (the spikes and shards), billows of dust lit on top, chips of rock; cracked ground
//   light      tongues of radiance (white heart, gold, amber rim, rays climbing), rising motes; ground lit gold from within
//   dark       tongues of shadow (an ink heart that covers, a lilac rim that glows), slow wisps; an ink pool with violet veins
//   neutral    pale dust and warm white light
// What stands for seconds (a ring of flames on a reach, a field's turning arms, a mantle, a cage's posts, an ultimate's dominion)
// is a STREAM: one of a pool of records, one updater, nothing allocated (bottom of this file).
// The visual tier (runtime.js tierNow) thickens the stroke; an ULTIMATE is larger and has a lamp flash. The low graphics tier
// (pxfx.js fxLow) halves the matter and drops the secondary layers.
// v4 (Roy 09.12 review: "every skill reads as clearly as the water, fire and dark ones"): light is amber-gold, not pale gold, with
// a burnt-amber rim that covers (flames.js), a white heart, a bloom (haloE) and a seared ground, its motes and sparks cover a little
// and its rings are drawn in its shade (cring); the small wind buffs (wings, chains) heavier; lightning's halo back to its 06.12 size;
// night's boundary (King's Boundary) held by low ink standing on its line, not by added violet (which read pink on sand).
import { fxLow } from '../pxfx.js';
import * as VX from './vfx.js';
import * as GL from './glowfx.js';
import * as FL from './flames.js';
const { EASE, delay, fly, sizes } = VX;

const PI = Math.PI;
// a flat ground piece wider than 1.5 m is laid along the ground's slope (else the hill cuts it in half)
function slope(pc, x, z, r) {
  const W = VX.game()?.world; if (r <= 1.5 || !W?.ground || (pc.kind !== 'disc' && pc.kind !== 'crack')) return;
  const d = Math.min(r, 4), gx = (W.ground(x + d, z) - W.ground(x - d, z)) / (2 * d), gz = (W.ground(x, z + d) - W.ground(x, z - d)) / (2 * d);
  if (Math.abs(gx) + Math.abs(gz) > .01 && Math.abs(gx) < 1 && Math.abs(gz) < 1) { VX.tilt(pc, gx, gz); pc.o.y += .04; }
}
function put(kind, x, y, z, life, color, s0, s1, op) { const pc = VX.put(kind, x, y, z, life, color, s0, s1, op); slope(pc, x, z, Math.max(s0, s1)); return pc; }
const rnd = (a = 1) => (Math.random() - .5) * 2 * a;
// c the element's light (what its glow is drawn in: a brown or a pale cream does not read as light on sand, so earth glows amber
// and neutral warm white, as the online warrior's steel does), hot its heart, deep its shade, scar what it leaves on the ground,
// rock the colour of its solid matter (earth's stone)
export const EL = {
  neutral: { c: '#ffe2a0', hot: '#ffffff', deep: '#6a5640', scar: '#3a2e20' },
  fire: { c: '#ff7a2a', hot: '#ffe27a', deep: '#b8301a', scar: '#2a1612' },
  water: { c: '#3ac8c8', hot: '#e8fbff', deep: '#1a6a9a', scar: '#2a80a8' },
  earth: { c: '#ff9a2e', hot: '#f0dca0', deep: '#5a4226', scar: '#30241a', rock: '#b08a4a' },
  wind: { c: '#6cc8b2', hot: '#f0fff8', deep: '#2f7a6c', scar: '#8ad0c0' },
  lightning: { c: '#8a8aff', hot: '#fff6c0', deep: '#4034b0', scar: '#1e1830' },
  light: { c: '#ffb43a', hot: '#fffbe8', deep: '#b8600c', scar: '#e0a838' }, // (v4, Roy 09.12 review: amber, not pale gold: it reads on noon sand)
  dark: { c: '#9a5ad8', hot: '#e6c8ff', deep: '#3a1c6a', scar: '#1c0f33' },
};
const E_ = (s) => EL[s.el] || EL.neutral, ROCK = (E) => (E.rock ? STONE : E.c), STONE = '#7a6248'; // (stone darker than the sand it breaks out of: it reads at noon)
const gyAt = (x, z, y0) => { const y = VX.game()?.world?.ground?.(x, z); return Number.isFinite(y) ? y : y0; };

// ---------------------------------------------------------------- the elements' matter (v3, Roy 08.12)
const KIND = FL.EL_KIND;
// the two lights of each element's rings and cores (its body, its white-hot)
const RC = { fire: ['#ff5a16', '#ffe27a'], water: ['#2ab4e0', '#e8fbff'], wind: ['#4fae9a', '#e8fff8'], lightning: ['#8a8aff', '#f2f4ff'], earth: ['#ff9a2e', '#f0dca0'],
  light: ['#ff9e1e', '#fffbe8'], dark: ['#9a5ad8', '#e6c8ff'], neutral: ['#ffe2a0', '#ffffff'] };
const RC_ = (el) => RC[el] || RC.neutral;
// the tones of each element's particles (white its hottest, hot, body, edge its rim / shade; smk0 / smk1 its smoke, mist or dust and
// solid how much that covers)
const TN = {
  fire: { white: [1, .92, .6], hot: [1, .7, .22], body: [1, .42, .07], edge: [.6, .07, .02], smk0: [.2, .13, .1], smk1: [.05, .04, .04], solid: .4 },
  water: { white: [.92, .98, 1], hot: [.62, .9, 1], body: [.2, .6, .82], edge: [.04, .3, .52], smk0: [.84, .94, .98], smk1: [.45, .62, .72], solid: .22 },
  wind: { white: [1, 1, 1], hot: [.86, 1, .96], body: [.6, .85, .8], edge: [.3, .55, .52], smk0: [.92, .97, .95], smk1: [.62, .72, .7], solid: .14 },
  lightning: { white: [1, 1, 1], hot: [.82, .86, 1], body: [.5, .52, 1], edge: [.3, .2, .82], smk0: [.42, .42, .56], smk1: [.13, .12, .2], solid: .4 },
  earth: { white: [1, .88, .62], hot: [1, .72, .3], body: [.6, .47, .3], edge: [.3, .22, .13], smk0: [.68, .57, .42], smk1: [.32, .25, .16], solid: .7 },
  light: { white: [1, 1, .94], hot: [1, .86, .44], body: [1, .6, .1], edge: [.66, .24, .02], smk0: [.97, .88, .6], smk1: [.66, .4, .14], solid: .2 },
  dark: { white: [.92, .82, 1], hot: [.76, .52, 1], body: [.45, .2, .76], edge: [.14, .05, .28], smk0: [.32, .2, .46], smk1: [.08, .04, .14], solid: .65 },
  neutral: { white: [1, 1, 1], hot: [1, .95, .8], body: [.92, .84, .64], edge: [.56, .48, .38], smk0: [.72, .66, .56], smk1: [.36, .32, .26], solid: .5 },
};
const T_ = (el) => TN[el] || TN.neutral;
// one sheet of the element standing on the ground at (x, y, z) (flames.js): sz its half width, the taller the more up, blown along
// (vx, vz). Fire is The Last Fire's own flame (below), the others their KIND, each sized to read as that matter
function tongue(el, x, y, z, sz, up, life, dly = 0, vx = 0, vz = 0) {
  if (el === 'fire') return flame(x, y, z, sz, up, life, dly, vx, vz);
  const k = KIND[el] ?? 7, r = Math.random(), r2 = Math.random();
  if (k === 1) FL.put(x, y, z, sz * 1.35 * (1 + .5 * r), sz * (1.3 + up * .45) * (.7 + .7 * r2), life * 1.3, dly, vx * .45, 0, vz * .45, 1);
  else if (k === 2) FL.put(x, y, z, sz * 1.6 * (1 + .4 * r), sz * (2.4 + up * .7) * (.7 + .6 * r2), life * 1.3, dly, vx * .45, 0, vz * .45, 2);
  else if (k === 3) FL.put(x, y, z, sz * 1.5, sz * (1.6 + up * .6) * (.7 + .6 * r2), Math.min(.32, life * .7), dly, 0, 0, 0, 3);
  else if (k === 4 || k === 7) FL.put(x, y, z, sz * 1.7 * (1 + .4 * r), sz * (1.6 + up * .3) * (.8 + .4 * r2), life * 1.9, dly, vx * .35, 0, vz * .35, k);
  else if (k === 6) FL.put(x, y, z, sz * 1.35 * (1 + .5 * r), sz * (1.3 + up * .45) * (.7 + .8 * r2), life * 1.5, dly, vx * .45, 0, vz * .45, 6);
  else FL.put(x, y, z, sz * (1 + .5 * r), sz * (1.3 + up * .5) * (.7 + .8 * r2), life * 1.35, dly, vx * .45, 0, vz * .45, k);
  if ((k === 3 || k === 5 || k === 6) && Math.random() < .22) { const T = T_(el); GL.raw(x, y + sz * .6, z, vx * .4, .6, vz * .4, dly, life * .8, sz * 1.5, 1, 0, .2, T.body, T.edge, .4, 0, -1e4, .06); }
}
// one grain of the element's matter, thrown (vx, vy, vz): an ember, a drop, a streak of air, a spark, a chip of rock, a mote, a wisp
function moteE(el, x, y, z, vx, vy, vz, life, dly = 0) {
  const T = T_(el);
  switch (el) {
    case 'fire': return ember(x, y, z, vx, vy, vz, life, dly);
    case 'water': return GL.raw(x, y, z, vx, vy, vz, dly, life, .045, 2, 1.6, 0, T.white, T.body, 1.1, 0, gyAt(x, z, y - 1) + .03, .05);
    case 'wind': return GL.raw(x, y, z, vx * 2.2 + rnd(1.5), vy * .4, vz * 2.2 + rnd(1.5), dly, life * .6, .03, 2, 0, 0, T.white, T.hot, 1.2, 0, -1e4, .16);
    case 'lightning': return GL.raw(x, y, z, vx * 2, vy, vz * 2, dly, life * .45, .026, 2, .6, 0, T.white, T.hot, 1.7, 0, gyAt(x, z, y - 1) + .03, .06);
    case 'earth': return GL.raw(x, y, z, vx, Math.abs(vy) * .6 + 1.5, vz, dly, life, .055, 2, 1.7, 0, [.5, .38, .22], [.24, .17, .1], .55, 1, gyAt(x, z, y - 1) + .03, .03);
    case 'light': return GL.raw(x, y, z, vx * .5, Math.abs(vy) * .6 + .4, vz * .5, dly, life * 1.2, .07, 1, -.05, 0, T.white, T.body, 1.25, .45, -1e4, .06); // (v4: covers a little, cooling to amber: it reads on sand)
    case 'dark': return GL.raw(x, y, z, vx * .4, Math.abs(vy) * .35 + .2, vz * .4, dly, life * 1.4, .14, 3, -.02, 1, T.hot, T.edge, .9, .55, -1e4, .06);
    default: return GL.raw(x, y, z, vx, vy, vz, dly, life, .04, 2, .9, 0, T.white, T.hot, 1.2, 0, gyAt(x, z, y - 1) + .03, .05);
  }
}
// a spark of the element flung at angle a (sp across, up), stopping on the floor fl
function sparkE(el, x, y, z, a, sp, up, life, dly, fl) {
  if (el === 'fire') return fspark(x, y, z, a, sp, up, life, dly, fl);
  const T = T_(el), k = KIND[el] ?? 7, sx = Math.sin(a), sz = Math.cos(a);
  if (k === 4) return GL.raw(x, y, z, sx * sp * .7, up, sz * sp * .7, dly, life * 1.2, .06, 2, 1.8, 0, [.52, .4, .24], [.25, .18, .1], .5, 1, fl, .03); // (a chip of rock)
  if (k === 1) return GL.raw(x, y, z, sx * sp * .8, up * 1.1, sz * sp * .8, dly, life * 1.3, .05, 2, 1.6, 0, T.white, T.body, 1.1, 0, fl, .05); // (a drop)
  if (k === 6) return GL.raw(x, y, z, sx * sp * .6, up * .5, sz * sp * .6, dly, life * 1.2, .035, 2, -.2, 0, T.white, T.hot, 1.2, 0, -1e4, .08);
  if (k === 5) return GL.raw(x, y, z, sx * sp, up, sz * sp, dly, life, .045, 2, .2, 0, T.white, T.edge, 1.4, .5, fl, .07); // (v4: a spark of light that covers, cooling to amber)
  GL.raw(x, y, z, sx * sp, up, sz * sp, dly, life, .04, 2, k === 2 ? .05 : k === 5 ? .2 : 1, 0, T.white, k === 3 ? T.hot : T.body, 1.5, 0, fl, k === 2 ? .14 : .07);
}
// a puff of the element's smoke, mist or dust
const smokeE = (el, x, y, z, sz, life, dly = 0, up = 1) => { const T = T_(el); GL.raw(x, y, z, rnd(.5), up, rnd(.5), dly, life, sz, 3, -.03, 1.4, T.smk0, T.smk1, 1, T.solid, -1e4, .06); };
// a SHOCK running out from (x, z) to r in life s: two rings of light and a front of n pieces of the element under them (lightning:
// crackles running on the ground)
function shockE(el, x, y, z, r, life, n) {
  const C = RC_(el); ringE(el, x, y, z, C[0], r * .22, r, life, .16, 1); GL.ring(x, y, z, C[1], r * .18, r * 1.03, life * .85, .06, 1);
  if (fxLow()) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = .2 + .8 * Math.random(), d = q * r, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, dl = (1 - (1 - q) ** 3) * life * .8;
    if (el === 'lightning') FL.put(px, gyAt(px, pz, y), pz, .35 + Math.random() * .3, .6 + Math.random() * 1.1, .16, dl, 0, 0, 0, 3);
    else tongue(el, px, gyAt(px, pz, y), pz, .3 + Math.random() * .25, 1.4 + Math.random() * 1.4, .32 + Math.random() * .2, dl, Math.sin(a) * 4, Math.cos(a) * 4); }
}
// (v4, Roy 09.12 review: light vanished on noon sand, night's rings read pink) a ring on the ground that COVERS what is under it
// (the shared draw's ring, solid): gold added onto bright sand is lost and violet added onto it turns pink, so light (and night's
// boundary) draw their rings in their own shade; c0 its colour, c1 the colour it cools to
// (e its strength: premultiplied, it scales what it covers too, so a fading ring thins and does not turn black)
function cring(x, y, z, c0, c1, r0, r1, life, w = .1, e = 1, dly = 0, solid = .8) { r0 = Math.max(.05, r0); e = Math.min(1, e); GL.raw(x, gyAt(x, z, y), z, 0, 0, 0, dly, life, r0 / .72, 8, 0, (r1 - r0) / r0, c0, c1, e, solid * e, -1e4, w); }
const RG = { light: [[1, .55, .05], [.6, .2, .02], .8], dark: [[.28, .08, .52], [.05, .01, .1], .97], wind: [[.32, .66, .6], [.1, .3, .28], .8] }; // (colour, cooled, how much it covers: night's fully, else sand shows through it pink)
// a ring of the element in its light (hex): light's (or with cover) in its covering shade, the others added as before
function ringE(el, x, y, z, hex, r0, r1, life, w = .1, e = 1, dly = 0, cover = el === 'light') {
  if (!cover) return GL.ring(x, y, z, hex, r0, r1, life, w, e, dly);
  const c = RG[el] || RG.light; cring(x, y, z, c[0], c[1], r0, r1, life, w, e, dly, c[2]);
}
// light's bloom on bright ground: a soft halo standing in the air that covers a little, amber round a white heart (shared draw)
const HALO = [[1, .7, .2], [.86, .38, .04]];
function haloE(x, y, z, size, life, dly = 0) { GL.raw(x, y, z, 0, 0, 0, dly, life, size, 1, 0, .12, HALO[0], HALO[1], 1, .4, -1e4, .06); }
// a tuft of the element thrown up at a point (06.12's burst on the ground), k its size
function tuftE(el, x, y, z, dl = 0, k = 1) {
  for (let i = 0; i < 5; i++) tongue(el, x + rnd(.5 * k), y, z + rnd(.5 * k), (.3 + Math.random() * .3) * k, 2 + Math.random() * 2.5, .4 + Math.random() * .3, dl + Math.random() * .15);
  for (let i = 0; i < 6; i++) sparkE(el, x, y + .3, z, Math.random() * 6.283, 2 + Math.random() * 4, 2 + Math.random() * 5, .5 + Math.random() * .3, dl, y + .03);
  GL.light(x, y, z, RC_(el)[0], 1.6 * k, .7, .45, dl);
}
// a PILLAR standing on a point (06.12's column): its bright core, the element climbing round it, its matter shot up it
function pillarE(el, x, y, z, dl, w = 1.3, h = 9, n = 8, hold = .08) {
  if (el === 'fire') return pillar(x, y, z, dl, w, h, n, hold);
  const C = RC_(el), k = KIND[el] ?? 7, dust = k === 4 || k === 7; if (fxLow()) n = Math.ceil(n / 2);
  const b = GL.beam(x, y, z, x, y + h, z, C[0], w * 1.25, .3, .06); if (b) { b.d = dl; b.hold = hold; }
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = Math.random() * w * .22;
    FL.put(x + Math.sin(a) * d, y, z + Math.cos(a) * d, w * (.28 + Math.random() * .2) * (dust ? 1.4 : 1), h * (.45 + Math.random() * .4) * (dust ? .35 : k === 3 ? .8 : 1), (k === 3 ? .12 : .26) + hold + Math.random() * .16, dl + Math.random() * .08, 0, 0, 0, k); }
  for (let i = 0; i < n; i++) moteE(el, x + rnd(w * .4), y + Math.random() * 2, z + rnd(w * .4), rnd(1), 9 + Math.random() * 8, rnd(1), .5 + Math.random() * .4, dl + Math.random() * .25);
  for (let i = 0; i < n; i++) sparkE(el, x, y + .3, z, Math.random() * 6.283, 3 + Math.random() * 6, 2 + Math.random() * 6, .5 + Math.random() * .4, dl + .04, y + .03);
  ringE(el, x, y, z, C[0], .3, w * 2.4, .4, .12, 1, dl + .03); GL.light(x, y, z, C[0], w * 2.6, 1.2, .5, dl + .03);
  if (el === 'light') haloE(x, y + h * .3, z, w * 1.8, .5 + hold, dl); // (v4: its bloom, read on sand)
}
// a FAN of the element over the ground in a cone (06.12's cone under a cut): toward a, half-angle hw, out to R, running out in life s
function fanE(el, x, y, z, a, R, hw, n, life = .4) {
  if (fxLow()) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const q = Math.sqrt(Math.random()), b = a + rnd(hw), d = .8 + q * (R - .8), px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d;
    tongue(el, px, gyAt(px, pz, y), pz, .25 + .25 * (1 - q), 1.2 + Math.random() * 1.6, .3 + Math.random() * .2, q * life * .7, Math.sin(b) * 3, Math.cos(b) * 3); }
  GL.light(x + Math.sin(a) * R * .55, y, z + Math.cos(a) * R * .55, RC_(el)[0], R * .7, life + .2, .35);
}
// a STAR of light running out along the ground from (x, z) to about r (06.12's turning rays), n rays, turned by rot
function starE(el, x, y, z, r, n, rot = 0) {
  const T = T_(el); if (fxLow()) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const a = rot + ((Math.random() * 12) | 0) * .5236 + rnd(.05), v = r * 2.6 * (.8 + Math.random() * .4);
    GL.raw(x + Math.sin(a) * r * .12, y + .18, z + Math.cos(a) * r * .12, Math.sin(a) * v, 0, Math.cos(a) * v, Math.random() * .1, .34, .05, 2, 0, 0, T.white, T.body, 1.1, el === 'light' ? .5 : 0, -1e4, .26); }
}

// ---------------------------------------------------------------- shared building blocks
// a rock / root / fang breaking out of the ground: up with an overshoot, held, then down (lean: tilt away from the vertical toward a)
function spike(x, y, z, h, w, color, hold = .7, dly = 0, a = 0, lean = 0) {
  h *= 1.35; w *= 1.5;
  const up = put('spike', x, y - .05, z, .16, color, w, w, 1); sizes(up, w, .05, w, w, h, w); up.o.ease = EASE.back; up.o.fo = 1; up.o.ry = a; up.o.rx = lean; delay(up, dly);
  const st = put('spike', x, y - .05, z, hold, color, w, w, 1); sizes(st, w, h, w, w * .8, h * .25, w * .8); st.o.ease = EASE.in; st.o.fo = .75; st.o.ry = a; st.o.rx = lean; delay(st, dly + .16);
  return st;
}
// rock breaking out with its dust: the spike, a billow of dust at its foot, chips flung
function rock(x, y, z, h, w, color, hold = .7, dly = 0, a = 0, lean = 0) {
  const st = spike(x, y, z, h, w, color, hold, dly, a, lean);
  tongue('earth', x, y, z, w * .7, 1, .5, dly); for (let i = 0; i < 2; i++) sparkE('earth', x, y + .3, z, Math.random() * 6.283, 2 + Math.random() * 2, 3 + Math.random() * 3, .6, dly, y + .03);
  return st;
}
// chunks thrown up and out, tumbling, landing
function debris(x, y, z, n, color, power = 4, size = .22) {
  if (fxLow()) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = power * (.5 + Math.random() * .6), s = size * (.6 + Math.random() * .8);
    const c = put('shard', x + Math.sin(a) * .3, y + .3, z + Math.cos(a) * .3, .75 + Math.random() * .3, color, s, s * .7, 1); fly(c, Math.sin(a) * sp, power * (1 + Math.random() * .6), Math.cos(a) * sp, 16, 0, y + .06); c.o.spin = 8 + Math.random() * 6; c.o.rx = Math.random() * 3; c.o.fo = .7; }
}
// smoke / dust / mist of each element: its lit side and its shade
const SMK = {
  neutral: [[.62, .56, .46], [.3, .27, .22]], fire: [[.3, .19, .13], [.09, .06, .05]], water: [[.75, .9, .95], [.35, .55, .65]], earth: [[.6, .5, .36], [.3, .24, .16]],
  wind: [[.85, .95, .92], [.5, .65, .62]], lightning: [[.42, .42, .58], [.14, .13, .24]], light: [[.95, .9, .7], [.6, .5, .3]], dark: [[.3, .18, .45], [.1, .05, .18]],
};
function dust(el, x, y, z, n = 3, r = .7, size = .45, life = 1.1) { const S = SMK[el] || SMK.neutral; GL.smoke(x, y + .1, z, S[0], S[1], n, r, size, life, el === 'water' || el === 'wind' ? .5 : .8, 0, el === 'water' || el === 'wind' || el === 'light' ? .2 : .45); }
// what stays on the ground and fades (06.12's scar): the element's ground piece (flames.js scorch in that element) and what rises
// off it. Each element: how long its mark is hot, how long it cools
const SC = { fire: [.4, 2.2], lightning: [.25, 1.3], earth: [.08, .35], neutral: [.08, .35], water: [.5, 1.4], wind: [.4, 1], light: [.5, 1.6], dark: [.4, 1.6] };
function scar(el, x, y, z, r, life = 2.2) {
  const h = SC[el] || SC.neutral, low = fxLow(); y = gyAt(x, z, y);
  FL.scorch(x, y, z, r, life, h[0], h[1], KIND[el] ?? 7);
  switch (el) {
    case 'fire': for (let i = 0; i < (low ? 3 : 7); i++) { const a = Math.random() * 6.283, d = r * .8 * Math.sqrt(Math.random()); ember(x + Math.sin(a) * d, y + .1, z + Math.cos(a) * d, rnd(.4), .8 + Math.random() * 1.5, rnd(.4), 1 + Math.random(), Math.random() * .6); }
      if (!low) fsmoke(x, y + .4, z, r * .5, 1.8, .1, 1); break;
    case 'water': for (let i = 0; i < (low ? 1 : 2); i++) GL.ring(x, y, z, '#e8fbff', r * .2, r * 1.1, .8, .05, .6, .1 + i * .3); smokeE('water', x, y + .2, z, r * .5, .9, 0, .4); break;
    case 'earth': case 'neutral': smokeE(el, x, y + .2, z, r * .6, 1.4, 0, .5); if (!low) smokeE(el, x + rnd(r * .4), y + .2, z + rnd(r * .4), r * .4, 1.2, .1, .6); break;
    case 'wind': for (let i = 0; i < (low ? 3 : 6); i++) moteE('wind', x + rnd(r * .5), y + .3, z + rnd(r * .5), rnd(2), .3, rnd(2), .9, Math.random() * .3); break;
    case 'light': GL.light(x, y, z, '#ffd24a', r * 1.6, life * .6, .3); for (let i = 0; i < (low ? 4 : 9); i++) moteE('light', x + rnd(r * .7), y + .2, z + rnd(r * .7), 0, 1.2, 0, 1.2, Math.random() * .5); break;
    case 'dark': GL.gather(x, y + .3, z, '#9a5ad8', low ? 4 : 8, r * 1.4, .6, .04, 1); for (let i = 0; i < (low ? 2 : 4); i++) moteE('dark', x + rnd(r * .5), y + .2, z + rnd(r * .5), 0, .5, 0, 1.4, Math.random() * .4); break;
    case 'lightning': for (let i = 0; i < (low ? 3 : 6); i++) sparkE('lightning', x, y + .15, z, Math.random() * 6.283, 2.5, 1.5, .3, Math.random() * .4, y + .03); break;
  }
}
// what a blow throws, in the element's own matter: n its amount, yaw / spread the way it is thrown (2 PI: all round), k its force
function burst(el, x, y, z, n = 10, yaw = 0, spread = PI * 2, k = 1) {
  const low = fxLow(), m = low ? Math.ceil(n / 2) : n, fl = gyAt(x, z, y - 1) + .03;
  for (let i = 0; i < m; i++) { const a = yaw + (Math.random() - .5) * spread; sparkE(el, x, y, z, a, (2 + Math.random() * 4) * k, 1 + Math.random() * 3, .35 + Math.random() * .3, 0, fl); }
  for (let i = 0, q = Math.ceil(m * .5); i < q; i++) { const a = yaw + (Math.random() - .5) * spread, s = (.5 + Math.random()) * k; moteE(el, x, y, z, Math.sin(a) * s, .5 + Math.random() * 1.5, Math.cos(a) * s, .8 + Math.random() * .5, Math.random() * .1); }
  for (let i = 0; i < (low ? 1 : 2); i++) { const a = yaw + (Math.random() - .5) * spread; tongue(el, x + Math.sin(a) * .4, fl - .03, z + Math.cos(a) * .4, .22 * k, 1 + Math.random(), .35, Math.random() * .05, Math.sin(a) * 2, Math.cos(a) * 2); }
  if (el === 'earth' || el === 'neutral' || el === 'dark' || el === 'water') smokeE(el, x, y - .2, z, .5 * k, .9, 0, .6);
  if (el === 'earth') debris(x, y - .4, z, low ? 1 : 2, EL.earth.deep, 3.4 * k);
}
// a blow landing on the ground at a point: light under it, the shock, the flare, a tuft of the element, what it throws
function impact(el, x, y, z, r, k = 1, big = false) {
  const C = RC_(el);
  GL.light(x, y, z, C[0], r * 1.5, .45, .3); GL.flare(x, y + .35, z, C[0], (big ? 1.5 : 1.1) * k, .2, 1);
  shockE(el, x, y, z, r, .4, big ? 16 : 8); tuftE(el, x, y, z, 0, big ? 1.1 : .8);
  burst(el, x, y + .3, z, big ? 16 : 9, 0, PI * 2, k);
  if (big) { GL.ring(x, y, z, C[1], r * .3, r * 1.5, .5, .06, .7, .06); GL.flash(x, y + 1, z, C[0], 22, .35, 12); }
}
// the foes a blow struck: a soft flare and sparks on each (as an online skill's blow)
function hits(list, E, big = 1) { for (let i = 0, n = Math.min(list.length, fxLow() ? 3 : 6); i < n; i++) GL.hit(list[i], E.c, big); }
// a cut ACROSS (06.12's slash): the crescent sweeping in the blade's plane at chest height round (x, z), middle toward a, out to R;
// dir 1 right to left as she sees it, -1 the backhand; the element thrown up along its rim on the ground as the sweep passes, and
// flung on along the cut
function cut(x, y, z, a, R, E, el, dir = 1, span = 2.2, thick = 1, life = .42) {
  const A = GL.arc(x, y + 1.05, z, a, E.c, Math.max(.5, R - 4.2), R * 1.1, span, .15, life + .1, thick, .25); if (A) { A.dir = dir; A.tail = 1.5; A.hold = .05; } // (the band at most ~1 m thick, its rim on the reach, as the warrior's sweep)
  GL.light(x + Math.sin(a) * R * .6, y, z + Math.cos(a) * R * .6, E.c, R * .9, .4, .3);
  const n = Math.round((fxLow() ? 5 : 11) * Math.min(1.7, Math.max(.6, R / 4))), sz = .22 + .05 * Math.min(4, R / 2);
  for (let i = 0; i < n; i++) { const q = (i + Math.random()) / n, b = a + (.5 - q) * span * dir, d = R * (.72 + .32 * Math.random()), px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d;
    tongue(el, px, gyAt(px, pz, y), pz, sz * (.8 + Math.random() * .5), 1.6 + Math.random() * 1.8, .32 + Math.random() * .2, .03 + q * .14, Math.sin(b) * 3 - Math.cos(b) * dir * 2, Math.cos(b) * 3 + Math.sin(b) * dir * 2); }
  for (const k of [-.4, 0, .4]) { const b = a + k * span * dir * -1, px = x + Math.sin(b) * R * .92, pz = z + Math.cos(b) * R * .92; burst(el, px, y + 1, pz, fxLow() ? 2 : 3, b + dir * 1.2, 1.2, .8); }
  return A;
}
// a cut in the VERTICAL plane of her facing: down = 1 an overhead chop (from above her head down in front), -1 a rising cut
function chop(x, y, z, a, R, E, down = 1, thick = 1, life = .4) {
  const A = GL.arc(x, y + 1.15, z, a, E.c, Math.max(.4, R - 3.6), R * 1.1, 2.3, .13, life + .08, thick, .1); if (A) { A.roll = PI / 2; A.dir = down; A.tail = 1.4; }
  return A;
}
// a BOLT from the sky onto a point (06.12's forked bolt, its after-flicker, the ground's answer), drawn as lightning: two forked
// bolts that flicker and re-strike, a third a breath later, the glare, crackles running out, sparks, the burn with blue cracks
function bolt(x, y, z, E, big = 1) {
  const h = 9 * big, low = fxLow();
  FL.put(x, y, z, 1.3 * big, h, .28, 0, 0, 0, 0, 3); FL.put(x + rnd(.3), y, z + rnd(.3), 1.7 * big, h * 1.05, .32, .02, 0, 0, 0, 3);
  if (!low) FL.put(x + rnd(.3), y, z + rnd(.3), 1.2 * big, h * .8, .18, .3, 0, 0, 0, 3); // (the after-flicker)
  GL.flare(x, y + .4, z, '#c8ccff', 1.6 * big, .22, 1.2); GL.light(x, y, z, '#8a8aff', 3 * big, .5, .5); GL.flash(x, y + 2, z, '#9a9aff', 18 * big, .3, 12);
  shockE('lightning', x, y, z, 2.2 * big, .4, Math.round(10 * big));
  for (let i = 0; i < (low ? 6 : 14); i++) sparkE('lightning', x, y + .2, z, Math.random() * 6.283, 3 + Math.random() * 6, 1 + Math.random() * 4, .3 + Math.random() * .2, 0, y + .03);
  scar('lightning', x, y, z, 1.5 * big, 2.2);
}

// ---------------------------------------------------------------- ANTICIPATION
// the gather before the release: T the seconds until the cast's first blow (runtime.js passes the engine's own number). 06.12: the
// rings closing in on her (2.1 m; an ultimate .6 of its reach), a glint on the blade, light under her; an ultimate: the ground's
// star turning under her, a column climbing off the blade, the element rising round her. Now the element itself is drawn in with
// the rings, and gathers on the blade
export function castStart(s, p, T, tier = 0) {
  if (!VX.game()?.scene) return;
  if (s.role === 'BUFF' || s.role === 'MOBILITY') { if (GL.tip(p, _tip)) GL.flare(_tip.x, _tip.y, _tip.z, E_(s).c, .7, .22, 1.1); return; } // (06.12: the glint on her blade)
  if (s.shape === 'sun' && s.role === 'ULTIMATE' && s.el === 'fire') return lastFireRise(s, p, T, tier);
  const el = s.el, E = E_(s), C = RC_(el), x = p.pos.x, y = p.pos.y, z = p.pos.z, ult = s.role === 'ULTIMATE', low = fxLow();
  const R0 = ult ? Math.min(6, s.range * .6) : 2.1, nr = ult ? 3 : low ? 1 : 2;
  for (let i = 0; i < nr; i++) ringE(el, x, y, z, i % 2 ? C[1] : C[0], R0 * (1 - i * .12), .35, T * (ult ? .55 : .8), .09, 1, i * T * (ult ? .22 : .16));
  for (let i = 0, nt = ult ? (low ? 18 : 36) : low ? 5 : 10; i < nt; i++) { const a = Math.random() * 6.283, q = Math.random(), d = R0 * (1 - q * .75), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    tongue(el, px, gyAt(px, pz, y), pz, (ult ? .32 : .2) * (1 - q * .4), 1.2, .3, q * T * .7, -Math.sin(a) * 2, -Math.cos(a) * 2); }
  GL.gather(x, y + 1.3, z, E.c, ult ? 26 : 9, ult ? 3.2 : 1.5, Math.max(.18, T), ult ? .045 : .032, 1.2);
  GL.light(x, y, z, E.c, ult ? 4.5 : 1.8, T + .15, ult ? .4 : .22);
  if (ult) {
    const st = stream(el, SM.STAR, x, y, z, T + .2, 3.4 + tier * .2, 60, p.pos); if (st) st.spin = 2.2;
    const b = GL.beam(x, y + 1.5, z, x, y + 12, z, C[1], .5, .2, T * .8); if (b) b.hold = T * .3;
    for (let i = 0; i < (low ? 7 : 14); i++) moteE(el, x + rnd(2.6), y + .3, z + rnd(2.6), rnd(.5), 1 + Math.random() * 2, rnd(.5), T + .3, Math.random() * T * .5);
    GL.flash(x, y + 1.6, z, E.c, 16, T + .2, 12); VX.game().shake?.(.07);
  }
}
// every frame of the cast (t: its share done; cutting: choreo.js says the blade is striking; tFirst: the share of the first blow):
// the ribbon of light on the blade's real path while it strikes, and before the first blow a glow growing on its tip (an ultimate:
// its element on the blade)
const _tip = { x: 0, y: 0, z: 0 };
export function frame(s, p, t, cutting, tFirst = .4) {
  if (!VX.game()?.scene) return;
  const E = E_(s), ult = s.role === 'ULTIMATE';
  if (ult && s.el === 'fire' && s.shape === 'sun' && t < .62 && GL.tip(p, _tip)) { flame(_tip.x, _tip.y - .2, _tip.z, .16 + .3 * Math.min(1, t / tFirst), 1.5, .28); ember(_tip.x, _tip.y, _tip.z, rnd(1.5), 1 + Math.random() * 2, rnd(1.5), .6); } // (The Last Fire: the blade burns)
  else if (ult && t < tFirst && Math.random() < .5 && GL.tip(p, _tip)) moteE(s.el, _tip.x, _tip.y, _tip.z, rnd(1.2), 1 + Math.random() * 2, rnd(1.2), .6);
  if (cutting) GL.blade(p, E.c, ult ? .32 : .24, 1);
  else if (t < tFirst && s.role !== 'MOBILITY' && GL.tip(p, _tip)) GL.glow(_tip.x, _tip.y, _tip.z, E.c, (ult ? .5 : .28) * (.3 + .7 * t / tFirst), .06, .9);
}

// ---------------------------------------------------------------- MOBILITY: the dash and its end
// 06.12: the push-off (a shock 1.7 m, a hoop she leaves through), speed lines off her shoulders, a chevron behind her every beat and
// the element's mark every other, and at the end a shock, a cut ahead (2.2 m) and the scar
let wakeD = 0, wakeN = 0, wakeF = 1;
export function dash(s, p, life, tier = 0) {
  if (!VX.game()?.scene) return;
  const el = s.el, E = E_(s), C = RC_(el), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing;
  wakeD = 0; wakeN = 0;
  shockE(el, x, y, z, 1.7, .3, 10); GL.light(x, y, z, E.c, 2, .35, .3); dust(el, x, y, z, 3, .4, .5, .9);
  burst(el, x, y + .3, z, 7, a + PI, 1.2, .9);
  const A = GL.arc(x, y + 1, z, a + PI / 2, el === 'light' ? E.c : C[1], 1.05, 1.5, 6.2, .08, .3, 1, .05); if (A) { A.roll = PI / 2; A.hold = .04; } // (the hoop she leaves through, across her way)
  if (el === 'light') haloE(x, y + 1, z, 2, .4); // (v4: light's bloom where she leaves)
  if (s.shape === 'portal') { GL.wall(x, y, z, E.c, 1.1, .3, 2.2, .3); GL.flare(x, y + 1.1, z, E.c, 1.6, .22); // (a door of water she leaves through)
    for (let i = 0; i < 14; i++) { const b = i * .449, px = x + Math.sin(b) * 1.1, pz = z + Math.cos(b) * 1.1; tongue(el, px, gyAt(px, pz, y), pz, .3, 3, .4, i * .01, -Math.sin(b), -Math.cos(b)); } }
}
// along her way, every frame she moved (step: this frame's metres): streaks of speed off her shoulders, and every ~.55 m the
// element's own trail on the ground behind her (flames, water thrown up, rock and dust, a twist of air, a bolt, radiance, shadow)
export function wake(s, p, step) {
  if (!VX.game()?.scene || !(step > 0)) return;
  const el = s.el, E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing, fx = Math.sin(a), fz = Math.cos(a), low = fxLow();
  GL.glow(x - fx * .2, y + 1, z - fz * .2, E.c, .75, .22, .8, -.6); // (the band of light she leaves along her way)
  for (let sd = -1; sd <= 1; sd += 2) if (!low || sd === wakeF) GL.streak(x + fz * sd * .38 - fx * .3, y + .75 + Math.random() * .7, z - fx * sd * .38 - fz * .3, -fx, 0, -fz, sd < 0 ? E.hot : E.c, 1.5, .15, .05, 0, 1.1);
  wakeF = -wakeF; // (no array made per frame; the low tier: one side a frame, in turn)
  if ((wakeD += step) < .55) return; wakeD = 0; const n = wakeN++, sd = n % 2 ? 1 : -1, sx = fz * sd * .5, sz = -fx * sd * .5;
  if (el === 'earth') { if (!low) rock(x + sx, y, z + sz, .6 + Math.random() * .4, .36, E.deep, .5, 0, a, .25); else tongue('earth', x, y, z, .3, 1, .5); return; }
  if (el === 'lightning') { FL.put(x + sx, gyAt(x + sx, z + sz, y), z + sz, .8, 1.6 + Math.random(), .16, 0, 0, 0, 0, 3); sparkE(el, x + sx, y + .2, z + sz, Math.random() * 6.283, 4, 2, .22, 0, y + .03); return; }
  for (let i = 0; i < (low ? 1 : 2); i++) { const px = x + (i ? sx : -sx * .4) + rnd(.15), pz = z + (i ? sz : -sz * .4) + rnd(.15); tongue(el, px, gyAt(px, pz, y), pz, el === 'wind' ? .32 : .28, 1.8, .4, i * .03, -fx * 2, -fz * 2); }
  moteE(el, x, y + .4, z, -fx, 1, -fz, .8);
}
export function dashEnd(s, p, tier = 0) {
  if (!VX.game()?.scene) return;
  const el = s.el, E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing, fx = Math.sin(a), fz = Math.cos(a);
  shockE(el, x, y, z, 1.7 + tier * .3, .38, 10);
  cut(x, y, z, a, 2.2, E, el, 1, 2, GL.tierK(tier), .3);
  burst(el, x + fx * .8, y + .5, z + fz * .8, 8, a, 1.6, 1); dust(el, x - fx * .3, y, z - fz * .3, 2, .4, .45, .8);
  if (el !== 'neutral' && el !== 'wind') scar(el, x, y, z, .9, 1.4);
}

// ---------------------------------------------------------------- BUFF: what wraps her
// 06.12: a shock (2.2 m) and a flash under her, then the shape's own form for up to 1.4 s
export function buff(s, p, tier = 0) {
  if (!VX.game()?.scene) return;
  const el = s.el, E = E_(s), C = RC_(el), x = p.pos.x, y = p.pos.y, z = p.pos.z, low = fxLow(), T = Math.min(1.4, s.dur || 1);
  shockE(el, x, y, z, 2.2 + tier * .4, .5, 12); GL.light(x, y, z, E.c, 1.8 * 1.4, .5, .4);
  switch (s.shape) {
    case 'shield': { // a ward that pops out round her (1.35 m) and holds, standing on its ring the element, plates of it, rising off it
      const w = GL.wall(x, y, z, E.c, .5, 1.35, 1.9, .5, .3); if (w) { w.hold = T * .7; w.fol = p.pos; }
      const st = stream(el, SM.RING, x, y, z, T, 1.35, low ? 26 : 52, p.pos); if (st) { st.sz = .26; st.spin = 1.2; if (el === 'light') st.line = 1; }
      if (el === 'light') { haloE(x, y + 1.1, z, 1.9, T * .8); scar(el, x, y, z, 1.6, T + .6); } // (v4: its bloom, the ward's line held in amber, the ground seared)
      if (el === 'earth') for (let i = 0; i < 3; i++) { const b = i * 2.09 + p.facing; rock(x + Math.sin(b) * 1.3, y, z + Math.cos(b) * 1.3, 1.2, .38, i % 2 ? ROCK(E) : E.deep, T * .8, .05 + i * .06, b, -.25); }
      GL.flare(x, y + 1.2, z, E.c, 1.5, .24); burst(el, x, y + .4, z, 8, 0, PI * 2, .6); break; }
    case 'ring': { // an echo: three shocks leaving one after another (2.6 / 3.1 / 3.6 m), a soft column over her
      for (let i = 0; i < 3; i++) { ringE(el, x, y, z, i === 1 ? C[1] : C[0], .3, 2.6 + i * .5, .7, .1, .8, i * .16);
        for (let j = 0; j < (low ? 4 : 9); j++) { const b = Math.random() * 6.283, d = 2.6 + i * .5, px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d; tongue(el, px, gyAt(px, pz, y), pz, .28, 1.2, .4, i * .16 + .3, Math.sin(b) * 2, Math.cos(b) * 2); } }
      pillarE(el, x, y, z, 0, 1, 6, 8, Math.min(1.2, s.dur + .3) * .5); GL.flare(x, y + 1.7, z, E.c, 1.3, .3); break; }
    case 'dome': { // a boundary drawn round her (its reach): the dome's flash, the line on the ground held, night standing on it
      const r = s.range || 5, dk = el === 'dark'; GL.wall(x, y, z, dk ? E.deep : E.c, r * .3, r, 1.6, .55); // (v4: night's line in ink and violet that cover, not added: added violet read pink on sand)
      const st = stream(el, SM.RING, x, y, z, T + .4, r, low ? 30 : 60, null); if (st) { st.sz = .3; st.line = dk ? 2 : 1; }
      ringE(el, x, y, z, E.c, r * 1.25, r, .6, .08, .9, 0, dk || el === 'light'); dust(el, x, y, z, 3, 1, .6, 1.4); break; }
    case 'knot': { // an oath's loop: two bands crossed round her, turning; a column of light; a glint over her head; gold rising
      const lt = el === 'light';
      for (const sg of [-1, 1]) { const A = GL.arc(x, y + 1.1, z, p.facing, sg < 0 ? (lt ? E.deep : E.hot) : E.c, 1, 1.35, 6.1, .3, .75, lt ? 1.1 : .8, .1); if (A) { A.roll = sg * .5; A.dir = sg; A.fol = p.pos; A.oy = 1.1; A.hold = .25; } }
      pillarE(el, x, y, z, 0, 1.1, 6, 8, Math.min(1.5, s.dur + .3) * .4); GL.flare(x, y + 2.3, z, E.c, 1.6, .5);
      if (lt) { cring(x, y, z, RG.light[0], RG.light[1], .4, 1.35, T * .7, .12); scar(el, x, y, z, 1.4, T + .6); } // (v4: the loop's shade on the ground, the ground seared; its bloom is the pillar's)
      const st = stream(el, SM.BODY, x, y, z, T, .6, low ? 14 : 28, p.pos); if (st) st.sz = .2; break; }
    case 'halo': { // a crown over her head and a mantle rising off her (fire: flames; lightning: small bolts round her)
      const lt = el === 'lightning'; // (v4, Roy 09.12 review: lightning's back to its 06.12 size: the mantle 1.15 m wide and 2.3 m tall, bolts 2.4 m round her)
      const w = GL.wall(x, y, z, E.c, .45, lt ? 1.15 : .8, lt ? 2.3 : 2.5, .6, .5); if (w) { w.hold = .5; w.fol = p.pos; }
      const cr = stream(el, SM.RING, x, y, z, T, lt ? .75 : .55, low ? 20 : 40, p.pos); if (cr) { cr.h = 2.1; cr.sz = lt ? .17 : .12; cr.spin = 2; }
      const st = stream(el, SM.BODY, x, y, z, T * .8, lt ? 1 : .55, low ? 18 : 36, p.pos); if (st) st.sz = lt ? .5 : .24;
      if (lt) for (let i = 0, nb = low ? 2 : 5; i < nb; i++) { const b = Math.random() * 6.283, d = .5 + Math.random() * .6, bx = x + Math.sin(b) * d, bz = z + Math.cos(b) * d; FL.put(bx, gyAt(bx, bz, y), bz, 1.1, 2.3 + Math.random() * .4, .22, .05 + i * T * .16, 0, 0, 0, 3); }
      GL.glow(x, y + 2.25, z, E.c, .9, .9, 1.1); burst(el, x, y + 1, z, 8, 0, PI * 2, .6); break; }
    case 'fountain': { // a spring: a geyser under her (5.5 m) thrown up and falling back, its drops, the wet ground and its ripples
      pillarE(el, x, y, z, 0, 1.1, 5.5, low ? 6 : 12, Math.min(1.5, s.dur + .3) * .4);
      for (let i = 0; i < (low ? 10 : 20); i++) { const b = Math.random() * 6.283, sp = 1 + Math.random() * 2.2; moteE(el, x, y + .8 + Math.random() * 2, z, Math.sin(b) * sp, 3 + Math.random() * 5, Math.cos(b) * sp, 1.1, Math.random() * .4); }
      smokeE(el, x, y + .3, z, 1.2, 1.2, .1, .5); scar(el, x, y, z, 1.8, 1.8); break; }
    case 'wings': { // two wings of air opening behind her, twists of air off her shoulders, pale feathers coming down
      // (v4, Roy 09.12 review: the wings were faint on sand: each now a deep-teal and a pale feather of air, heavier, more air off them,
      // the air turning round her for the buff's first seconds and its covering ring at her feet)
      for (const sg of [-1, 1]) { const A = GL.arc(x, y + 1.3, z, p.facing + PI + sg * .95, sg < 0 ? E.deep : E.c, .4, 2, 1.6, .3, .9, 1.35, .1); if (A) { A.roll = sg * .95; A.dir = sg; A.fol = p.pos; A.oy = 1.3; A.hold = .35; }
        if (!low) { const A2 = GL.arc(x, y + 1, z, p.facing + PI + sg * 1.3, sg < 0 ? E.c : E.deep, .25, 1.35, 1.3, .3, .8, 1.1, .1); if (A2) { A2.roll = sg * 1.2; A2.dir = sg; A2.fol = p.pos; A2.oy = 1; A2.hold = .3; A2.d = .07; } }
        const b = p.facing + PI + sg * .9; for (let i = 0; i < (low ? 3 : 6); i++) { const d = .7 + i * .3, px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d; tongue(el, px, gyAt(px, pz, y), pz, .36 + i * .04, 2.8, .7, i * .05, Math.sin(b) * 2, Math.cos(b) * 2); } }
      const st = stream(el, SM.BODY, x, y, z, T * .9, .8, low ? 12 : 24, p.pos); if (st) st.sz = .3;
      cring(x, y, z, RG.wind[0], RG.wind[1], .4, 2.3, .6, .1, .9);
      GL.rise(x, y + 2.3, z, E.hot, low ? 5 : 12, 1.6, -.5, 1.3, .06, .03, .1, .8); GL.sparks(x, y + 1, z, E.hot, 8, 6, 1, p.facing + PI, 2, .3, .024, .1, 0, 1); break; }
    default: GL.rise(x, y + .4, z, E.c, 8, 1, 1.5, 1, .06, -.05, 0, 1.1);
  }
}

// ---------------------------------------------------------------- UTILITY: fields
// Labyrinth Thread: a taut line along her facing where the blade scored the ground, pegs of rock along it, the ground broken under it
// and dust rising off it
export function thread(s, o, y, a, len, T) {
  if (!VX.game()?.scene) return;
  const E = E_(s), fx = Math.sin(a), fz = Math.cos(a), ex = o.x + fx * len, ez = o.z + fz * len;
  const b = GL.beam(o.x, y + .3, o.z, ex, y + .3, ez, E.hot, .16, .5, .18, true); if (b) b.hold = Math.max(.1, T - .5);
  for (let i = 0; i <= 4; i++) { const px = o.x + fx * len * i / 4, pz = o.z + fz * len * i / 4;
    rock(px, y, pz, i % 4 ? .5 : .95, i % 4 ? .22 : .34, ROCK(E), T - .2 - i * .05, i * .05); GL.ring(px, y, pz, E.c, .15, .8, .4, .1, .8, i * .05); }
  for (const q of [.25, .75]) scar('earth', o.x + fx * len * q, y, o.z + fz * len * q, Math.min(2.2, len * .28), T + .4);
  const st = stream('earth', SM.LINE, o.x, y, o.z, T, len, fxLow() ? 6 : 12, null); if (st) { st.rot = a; st.sz = .3; }
  GL.sparks(o.x + fx, y + .2, o.z + fz, E.hot, 8, 6, 1.5, a, .5, .35, .028, .8, 0, 1.2);
}
// a field opens at c (radius r) for T seconds. 06.12: its edge ring out fast and held, a flash, and the shape's own form
export function fieldOpen(s, c, y, r, T, tier = 0) {
  if (!VX.game()?.scene) return;
  const el = s.el, E = E_(s), C = RC_(el), x = c.x, z = c.z, low = fxLow();
  GL.ring(x, y, z, C[1], r * .2, r * 1.02, .45, .09, .9); if (el === 'light') cring(x, y, z, RG.light[0], RG.light[1], r * .22, r, .5, .14);
  GL.light(x, y, z, E.c, r * 1.5, T, .22); GL.flare(x, y + .5, z, E.c, 1.5, .24);
  switch (s.shape) {
    case 'vortex': { // the field turns: the element's vortex for its whole life, matter riding its arms, the floor marked under it
      const K = FL.vortex(x, y, z, r, T, el === 'dark' ? -2.4 : -4.4, null, KIND[el] ?? 7, Math.max(.5, 1 - .6 / T));
      const st = stream(el, SM.ARMS, x, y, z, T, r, low ? 70 : 140, null); if (st) { st.K = K; st.spin = el === 'dark' ? -2.4 : -4.4; st.sz = .3; }
      const e = stream(el, SM.RING, x, y, z, T, r, low ? 14 : 28, null); if (e) { e.sz = .24; e.line = 1; }
      scar(el, x, y, z, r * .95, T + .3); break; }
    case 'roots': { // roots break the ground inside the ring
      scar('earth', x, y, z, r, T + .3);
      for (let i = 0; i < (low ? 3 : 6); i++) { const a = i * 1.05 + rnd(.3), d = r * (.35 + Math.random() * .5); rock(x + Math.sin(a) * d, y, z + Math.cos(a) * d, .9 + Math.random() * .7, .3, i % 2 ? '#6a7a3a' : E.deep, T * .5, i * .05, a, .3); }
      const e = stream('earth', SM.RING, x, y, z, T, r, low ? 8 : 16, null); if (e) { e.sz = .3; e.line = 1; } break; }
    case 'cage': { // a cage of lightning: bolts standing on six posts of the ring for the field's life, a wall of light, a bolt to open it
      const w = GL.wall(x, y, z, E.c, r * .4, r, 2.4, .7, .4); if (w) w.hold = Math.max(.1, T - .7);
      const st = stream(el, SM.POSTS, x, y, z, T, r, 0, null); if (st) st.spin = .25;
      bolt(x, y, z, E, .8); break; }
    case 'fountain': { // a chorus of light: a soft column standing on the place for the field's life, the ground's star turning, radiance
      const b = GL.beam(x, y, z, x, y + 7, z, E.c, .9, .7, .2); if (b) b.hold = Math.max(.1, T - .7);
      const st = stream(el, SM.STAR, x, y, z, T, r * 1.05, low ? 30 : 60, null); if (st) st.spin = .7;
      const d = stream(el, SM.DISC, x, y, z, T, r * .8, low ? 12 : 24, null); if (d) d.sz = .22;
      if (el === 'light') { haloE(x, y + 2.2, z, 2.6, T); scar(el, x, y, z, r * .7, T + .6); } break; } // (v4: the column's bloom, the place seared under it)
    case 'mirror': { // a pane of light standing where the blade cut the air, turning
      // (v4, Roy 09.12 review: almost nothing read at noon: 06.12's pane drawn again in front of its deeper, larger shadow (a second
      // pane in amber), radiance standing along the pane as it turns, its bloom, the ground seared under it)
      const A = GL.arc(x, y + 1.2, z, 0, E.hot, .2, 1.5, 6.1, .25, .5, 1, .05); if (A) { A.roll = PI / 2; A.hold = Math.max(.1, T - .5); A.spin = 1.2; }
      const A2 = GL.arc(x, y + 1.2, z, 0, E.deep, .3, 1.85, 6.1, .25, .5, 1.2, .05); if (A2) { A2.roll = PI / 2; A2.hold = Math.max(.1, T - .5); A2.spin = 1.2; }
      GL.flare(x, y + 1.3, z, E.c, 1.8, .3); const d = stream(el, SM.DISC, x, y, z, T, .9, low ? 6 : 12, null); if (d) d.sz = .18;
      const ln = stream(el, SM.LINE, x, y, z, T, 2.4, low ? 8 : 16, null); if (ln) { ln.rot = 0; ln.spin = 1.2; ln.sz = .36; ln.line = 1; }
      haloE(x, y + 1.3, z, 2.4, T); scar(el, x, y, z, 1.4, T + .4); break; }
    default: break;
  }
  burst(el, x, y + .4, z, 8, 0, PI * 2, .7);
}
// one tick of a field (i of n). 06.12: a shock on the field (the vortex: a ring closing on its heart), the shape's beat, the scar last
export function fieldTick(s, c, y, r, i, n, tier = 0) {
  if (!VX.game()?.scene) return;
  const el = s.el, E = E_(s), C = RC_(el), x = c.x, z = c.z, low = fxLow(), last = i === n - 1;
  if (s.shape === 'vortex') { // the pull: a ring closing on the middle, the element swept in along the ground and drawn up at its heart
    GL.ring(x, y, z, C[1], r, r * .15, .42, .08, .8); GL.gather(x, y + .6, z, E.c, low ? 6 : 12, r, .4, .04, 1.1);
    for (let j = 0; j < (low ? 6 : 12); j++) { const a = Math.random() * 6.283, px = x + Math.sin(a) * r * .95, pz = z + Math.cos(a) * r * .95; tongue(el, px, gyAt(px, pz, y), pz, .3, 1.6, .45, Math.random() * .1, -Math.sin(a) * r * 1.6, -Math.cos(a) * r * 1.6); }
    tuftE(el, x, y, z, .3, .7);
  } else if (s.shape === 'roots') {
    for (let j = 0; j < (low ? 1 : 3); j++) { const a = Math.random() * 6.28, d = r * Math.random() * .85; rock(x + Math.sin(a) * d, y, z + Math.cos(a) * d, 1 + Math.random() * .8, .32, j % 2 ? '#6a7a3a' : E.deep, .7, j * .06, a, .3); }
    shockE('earth', x, y, z, r, .4, 10);
  } else if (s.shape === 'cage') {
    const a = Math.random() * 6.28, d = r * Math.random() * .7; FL.put(x + Math.sin(a) * d, gyAt(x + Math.sin(a) * d, z + Math.cos(a) * d, y), z + Math.cos(a) * d, 1, 3.4, .24, 0, 0, 0, 0, 3);
    if (!low) FL.put(x - Math.sin(a) * d, gyAt(x - Math.sin(a) * d, z - Math.cos(a) * d, y), z - Math.cos(a) * d, 1, 3.4, .24, .03, 0, 0, 0, 3);
    shockE('lightning', x, y, z, r, .35, 12); burst('lightning', x + Math.sin(a) * d, y + .3, z + Math.cos(a) * d, 8, 0, PI * 2, .7); GL.flash(x, y + 1.5, z, E.c, 12, .2, 9);
  } else if (s.shape === 'fountain') {
    pillarE(el, x, y, z, 0, 1.3, 7, low ? 4 : 7, .12); shockE(el, x, y, z, r, .45, 10);
  } else { shockE(el, x, y, z, r, .4, 8); burst(el, x, y + .4, z, 6, 0, PI * 2, .6); }
  if (last) scar(el, x, y, z, r * .6, 1.8);
}

// ---------------------------------------------------------------- AOE and ULTIMATE: one tick (i of n)
// pos: her place at the tick, a: her facing, pt: the aimed point (anvil), list: the foes this tick struck
export function aoe(s, i, n, pos, y, a, pt, list, tier, p) {
  const g = VX.game(); if (!g?.scene) return;
  const el = s.el, E = E_(s), fx = Math.sin(a), fz = Math.cos(a), R = s.range, last = i === n - 1, low = fxLow(), x = pos.x, z = pos.z, K = GL.tierK(tier);
  hits(list, E, last ? 1.15 : 1);
  switch (s.shape) {
    case 'arc': { // 06.12: a cut across, each a little turned (.34 rad) and further: the crescent and the element along its rim; the last: the scar
      const da = n > 1 ? (i - (n - 1) / 2) * .34 : 0, r1 = R * (n > 1 ? .8 + .2 * (i + 1) / n : 1);
      cut(x, y, z, a + da, r1, E, el, i % 2 ? -1 : 1, 2.2, K * (last ? 1.15 : 1), .44 + (last ? .1 : 0));
      if (last) scar(el, x + fx * R * .6, y, z + fz * R * .6, R * .32, 2);
      break; }
    case 'wave': { // 06.12: a crest that runs out from her to the reach, the foam behind it, water thrown up along the front, wet ground
      const dir = i % 2 ? -1 : 1, L = .46, low2 = low ? .5 : 1;
      cut(x, y - .5, z, a, R, E, el, dir, 2.2, K * 1.2, L);
      for (let k = 0, q = Math.round(26 * low2); k < q; k++) { const b = a + rnd(1.05), d0 = R * .22, px = x + Math.sin(b) * d0, pz = z + Math.cos(b) * d0, v = R * .78 / L; // (the wall of water running out)
        FL.put(px, gyAt(px, pz, y), pz, .7 + Math.random() * .4, 1.2 + Math.random() * 1, L + .15, Math.random() * .05, Math.sin(b) * v, 0, Math.cos(b) * v, 1); }
      for (let k = 0, q = Math.round(14 * low2); k < q; k++) { const b = a + rnd(.9), d0 = R * .1, px = x + Math.sin(b) * d0, pz = z + Math.cos(b) * d0, v = R * .6 / L; // (the foam behind the crest)
        FL.put(px, gyAt(px, pz, y), pz, .3 + Math.random() * .2, .6 + Math.random() * .5, L + .1, .1, Math.sin(b) * v, 0, Math.cos(b) * v, 1); }
      for (const k of [-.8, -.4, 0, .4, .8]) { const b = a + k, px = x + Math.sin(b) * R * .8, pz = z + Math.cos(b) * R * .8;
        for (let j = 0; j < (low ? 2 : 4); j++) moteE('water', px, y + .4, pz, Math.sin(b) * 2 + rnd(1), 3 + Math.random() * 3, Math.cos(b) * 2 + rnd(1), .8, .25); }
      smokeE('water', x + fx * R * .7, y + .3, z + fz * R * .7, R * .3, 1, .2, .5);
      scar('water', x + fx * R * .55, y, z + fz * R * .55, R * .48, 1.8);
      break; }
    case 'triple': { // 06.12: three cuts, each wider and hotter (turned -.45 / .45 / 0); the last: a fan of fire over the cone, three scars
      const da = [-.45, .45, 0][i % 3], r1 = R * (.72 + .14 * i);
      cut(x, y, z, a + da, r1, E, el, i % 2 ? -1 : 1, i === 2 ? 2.2 : 1.7, K * (1 + i * .1), .3 + i * .05);
      if (last) { fanE(el, x, y, z, a, R, 1.05, low ? 30 : 60, .4); for (const k of [-.6, 0, .6]) scar(el, x + Math.sin(a + k) * R * .65, y, z + Math.cos(a + k) * R * .65, R * .2, 2.4); }
      break; }
    case 'prism': { // 06.12: a crystal flashing at the blade's point, three lances of light fanning out (turned each tick), the cone lit
      const cx = x + fx * 1.2, cz = z + fz * 1.2, off = (i - 1) * .16;
      GL.flare(cx, y + 1.1, cz, E.c, 1.3, .3, 1.3); GL.glow(cx, y + 1.1, cz, E.hot, .5, .4, 1.2);
      for (const k of [-.55, 0, .55]) { const b = a + k + off, ex = cx + Math.sin(b) * (R - 1.2), ez = cz + Math.cos(b) * (R - 1.2);
        GL.beam(cx, y + 1.1, cz, ex, y + .8, ez, E.c, .5 * K, .3, .05); tuftE(el, ex, gyAt(ex, ez, y), ez, .04, .6); burst(el, ex, y + .8, ez, 4, b, 1.2, .8);
        if (last && !low) ringE(el, ex, y, ez, E.c, .2, 1, 1.2, .08, .8); }
      fanE(el, x, y, z, a, R, 1.05, low ? 10 : 20, .3);
      if (last) scar(el, x + fx * R * .6, y, z + fz * R * .6, R * .3, 1.8);
      break; }
    case 'spikes': { // 06.12: the ground breaks along the cone: a row of rock each tick, further out each time, dust, chips, the cone
      const d0 = R * (i + .6) / n, cnt = low ? 2 : 3 + i;
      for (let k = 0; k < cnt; k++) { const b = a + (cnt === 1 ? 0 : (k / (cnt - 1) - .5) * .95), d = d0 * (.85 + Math.random() * .3), px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d;
        rock(px, y, pz, 1.2 + i * .45 + Math.random() * .5, .5 + i * .1, k % 2 ? ROCK(E) : E.deep, .75, k * .035, b, .28); }
      scar('earth', x + fx * d0, y, z + fz * d0, d0 * .6 + .6, 2);
      debris(x + fx * d0, y, z + fz * d0, 3 + i, E.deep, 4 + i); fanE('earth', x, y, z, a, R * (i + 1) / n, .55, low ? 5 : 10, .3);
      GL.sparks(x + fx * d0, y + .2, z + fz * d0, E.hot, 6, 4, 4, a, 1.2, .5, .035, 1.5, 0, .9);
      break; }
    case 'bolt': { // 06.12: the sky answers: a forked bolt on the first foe struck, smaller ones on the others; with no foe, ahead
      if (!list.length) { const d = R * (.35 + Math.random() * .4), b = a + rnd(.6); bolt(x + Math.sin(b) * d, gyAt(x + Math.sin(b) * d, z + Math.cos(b) * d, y), z + Math.cos(b) * d, E, .8); }
      list.forEach((e, k) => { if (!k) bolt(e.pos.x, e.pos.y, e.pos.z, E, 1); else if (k < 4) { FL.put(e.pos.x, e.pos.y, e.pos.z, 1.1, 6, .24, k * .03, 0, 0, 0, 3); shockE('lightning', e.pos.x, e.pos.y, e.pos.z, 1.2, .3, 5); burst('lightning', e.pos.x, e.pos.y + .3, e.pos.z, 5, 0, PI * 2, .6); } });
      if (GL.tip(p, _tip)) GL.flare(_tip.x, _tip.y, _tip.z, E.c, 1.1, .18);
      break; }
    case 'spiral': { // 06.12: the water turns round her (a swirl to the reach, .95 s, riding her), a shock, water thrown off; the last: a geyser
      const V = FL.vortex(x, y, z, R, .95, -5.5, p.pos, KIND[el] ?? 7);
      const st = stream(el, SM.ARMS, x, y, z, .95, R, low ? 90 : 180, p.pos); if (st) { st.K = V; st.spin = -5.5; st.sz = .34; }
      shockE(el, x, y, z, R, .5, 14);
      for (let k = 0; k < 4; k++) { const b = k * PI / 2 + i, px = x + Math.sin(b) * R * .7, pz = z + Math.cos(b) * R * .7; for (let j = 0; j < (low ? 2 : 4); j++) moteE(el, px, y + .4, pz, Math.cos(b) * 3 + rnd(1), 3 + Math.random() * 3, -Math.sin(b) * 3 + rnd(1), .8); }
      if (last) { scar(el, x, y, z, R * .5, 2); pillarE(el, x, y, z, 0, 1.2, 4, low ? 5 : 10, .15); }
      break; }
    case 'anvil': { // 06.12: a rune anvil on the ground where she aimed (its ring, its turning star, its glowing floor, for the cast); each
      // tick a hammer of fire falls on it: now the burning ground with its rim of flames, and a pillar of fire on every tick
      if (!pt) break; const gy = gyAt(pt.x, pt.z, y), r = Math.max(3, R * .5);
      if (i === 0) { const T = (s.dur || 3) + .6;
        AN.sc = FL.scorch(pt.x, gy, pt.z, r * .9, T + 1.6, .5, 1.4, KIND[el] ?? 0);
        const e = stream(el, SM.RING, pt.x, gy, pt.z, T, r, low ? 30 : 60, null); if (e) { e.sz = .3; e.line = 1; }
        const st = stream(el, SM.STAR, pt.x, gy, pt.z, T, r * .95, low ? 20 : 40, null); if (st) st.spin = .9; }
      else FL.reheat(AN.sc);
      pillarE(el, pt.x, gy, pt.z, 0, 1.5 + i * .3, 9, low ? 6 : 11, .1); GL.light(pt.x, gy, pt.z, E.hot, r, .2, .6);
      shockE(el, pt.x, gy, pt.z, r * (.8 + .1 * i), .45, 24); tuftE(el, pt.x, gy, pt.z, .05, 1.2);
      debris(pt.x, gy, pt.z, 3 + i, '#5a2a1a', 5); g.shake?.(.12 + i * .03);
      if (last) scar(el, pt.x, gy, pt.z, r * .7, 3);
      break; }
    case 'phalanx': { // 06.12: a rank of stone spears rises ahead of her and advances with each tick, a shock under it, dust, broken ground
      const adv = 1.5 + i * 2, cx = x + fx * adv, cz = z + fz * adv, rx = fz, rz = -fx;
      for (let k = -2; k <= 2; k++) { if (low && k % 2) continue; const px = cx + rx * k * .95, pz = cz + rz * k * .95; rock(px, y, pz, 2.3 + (k === 0 ? .5 : 0), .42, k % 2 ? ROCK(E) : '#8c7050', .6, Math.abs(k) * .03, a, .55); }
      shockE('earth', cx, y, cz, 2.6, .4, 14); debris(cx, y, cz, 3, E.deep, 4);
      GL.sparks(cx, y + .3, cz, E.hot, 8, 4, 4, a, 1.6, .5, .035, 1.5, 0, .9);
      scar('earth', cx, y, cz, 2.6, 2);
      break; }
    case 'sun': if (s.role === 'ULTIMATE' && s.el === 'fire') lastFireTick(s, i, n, x, y, z, list, tier, p); else sunTick(s, i, n, x, y, z, list, tier, p, E); break;
    case 'dome': domeTick(s, i, n, x, y, z, list, tier, p, E); break;
    default: shockE(el, x, y, z, R, .55, 16); burst(el, x, y + .5, z, 8, 0, PI * 2, 1);
  }
}
const AN = { sc: null }; // (the anvil's burning ground, reheated by each hammer)
// ULTIMATE (Crown of Daybreak; any sun but The Last Fire): 06.12: tick 0 lights it (the ground's star under her and the ring widening to
// the reach for the whole cast, a sun and its corona over her, the dome's flash, a column 14 m), every tick a shock wider each time and
// columns on the foes struck, the last one bursts (a column 16 m, a glint at the sun) and leaves five scars. Now the dominion is the
// element's (the light's sun burning over her, radiance standing on the ring, rays running on the ground), the columns pillars of it
function sunTick(s, i, n, x, y, z, list, tier, p, E) {
  const g = VX.game(), el = s.el, R = s.range, last = i === n - 1, low = fxLow(), T = (s.dur || 6) + .8, K = GL.tierK(tier), C = RC_(el);
  if (i === 0) {
    const d = stream(el, SM.DOM, x, y, z, T, R, 0, p.pos); if (d) d.R = R;
    SUN.sc = FL.scorch(x, y, z, R * .42, T + 2.4, .6, 1.6, KIND[el] ?? 5);
    GL.wall(x, y, z, E.c, R * .2, R, 2.6 * K, .5, .3); pillarE(el, x, y, z, 0, 2.2, 14, low ? 8 : 14, .25);
    GL.flare(x, y + 6, z, E.c, 2.4, .5, 1); GL.light(x, y, z, C[1], R * .7, .25, .8); GL.flash(x, y + 5, z, E.c, 34, .6, 18);
    g.shake?.(.3 + tier * .03); g.slowmo?.(.14, .3); g.hitstop?.(.05);
  } else FL.reheat(SUN.sc);
  shockE(el, x, y, z, R * (last ? 1.05 : .55 + .08 * i), last ? .7 : .5, Math.round((last ? 70 : 30) * (low ? .5 : 1)));
  for (let k = 0, q = Math.min(list.length, low ? 2 : 4); k < q; k++) { const e = list[k]; pillarE(el, e.pos.x, e.pos.y, e.pos.z, .03 + k * .04, .9, 9, low ? 4 : 7); if (k < 2 && !last) scar(el, e.pos.x, e.pos.y, e.pos.z, .9, 1.6); }
  for (let k = 0; k < (low ? 3 : 6); k++) { const b = k * PI / 3 + i * .5, d = R * (.35 + .5 * Math.random()), px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d; tuftE(el, px, gyAt(px, pz, y), pz, Math.random() * .2, .8); }
  if (last) {
    pillarE(el, x, y, z, 0, 3, 16, low ? 8 : 14, .3); GL.flare(x, y + 6, z, C[1], 3.4, .6, 1.2); GL.flash(x, y + 5, z, E.c, 36, .6, 18);
    if (SUN.sc && SUN.sc.busy) { SUN.sc.life = SUN.sc.t + 3.6; SUN.sc.hot = .7; SUN.sc.cool = 2.2; }
    if (!low) for (let k = 0; k < 4; k++) { const b = k * PI / 2 + .6, px = x + Math.sin(b) * R * .6, pz = z + Math.cos(b) * R * .6; scar(el, px, gyAt(px, pz, y), pz, R * .16, 3); }
    g.shake?.(.34 + tier * .03);
  }
}
const SUN = { sc: null }, DOMR = { sc: null };
// ---------------------------------------------------------------- THE LAST FIRE (CP-021), the showpiece
// Roy 07.12, first: "the way the ULTIMATE looks in the campaign [the 06.12 strip] it has to look like that, only the graphics need
// to look more real"; then, on the first showpiece (a field of fire for 8 s): "a combination of the first exaggerated version and
// the new one: it has to LOOK LIKE the exaggerated version, with the GRAPHICS of the new one. The exaggerated one is very drawn
// (cartoon-like), that is its problem." So this is the 06.12 strip's composition, form for form at its sizes and moments, each
// form drawn as fire instead of as a flat shape:
//   06.12 (drawn)                                            now (real)
//   the spiral swirl filling the screen, rings round it      flames.js vortex: three arms of fire turning, heat rings on its rim,
//                                                            flames riding the arms, white-hot streaks of air blown along them
//   the rings closing on her, the glint on the blade         rings of light closing, the blade burning, embers drawn up to it
//   the ring of big flames round her                         a dense ring of real flames at the same radius, growing to the blow
//   the thick columns (her, and one on each foe struck)      pillars of flame: a bright core (glow.js beam), tall tongues of fire
//                                                            climbing round it, embers shot up it, sparks at its foot
//   the concentric shock rings, the dome's flash             rings of heat racing out with a front of low flames, a wall of
//                                                            flame out to the reach, a flash of light on the ground
//   the sun disc and its corona over her                     a burning sun: white heart, a torn corona of fire, rays thrown from it
//   the big ring on the ground widening to the reach,        a ring of heat widening as it did, low flames and embers on it; rays
//   the turning star of rays under her                       of light running out along the ground from her, turning
//   the scars with a crack star (under her, under foes)      flames.js scorch: burnt cracked ground whose cracks glow white-hot and
//                                                            cool to black, reheated by every tick; the last tick leaves five
// Kept from the first showpiece where it does not change that picture: her leap, the pillars' fire, the dying fires at the end.
// (The 06.12 strip was shot right after Floodborn Mercy, so its spiral and outer rings were that skill's, still running; they are
// part of the picture Roy chose, and are The Last Fire's own now.)
const F = { white: [1, .92, .6], hot: [1, .7, .22], body: [1, .42, .07], edge: [.6, .07, .02], smk0: [.2, .13, .1], smk1: [.05, .04, .04] }; // (fire's tones)
const FIRE = '#ff5a16', GOLD = '#ffe27a', SUN_H = 6, LEAP_H = 1.5, VORT_R = 7.2, VORT_SPIN = -5.5, RING_R = 2.9;
// one tongue of flame at a point on the ground (flames.js: a sheet of fire standing there, sz its half width, the taller the faster
// it climbs (up), blown along (vx, vz)), and now and then the glow of its heat round its foot
function flame(x, y, z, sz, up, life, dly = 0, vx = 0, vz = 0) {
  FL.put(x, y, z, sz * (1 + Math.random() * .5), sz * (1.3 + up * .5) * (.7 + Math.random() * .8), life * 1.35, dly, vx * .45, 0, vz * .45);
  if (Math.random() < .22) GL.raw(x, y + sz * .6, z, vx * .4, .6, vz * .4, dly, life * .8, sz * 1.5, 1, 0, .2, F.body, F.edge, .4, 0, -1e4, .06);
}
const ember = (x, y, z, vx, vy, vz, life, dly = 0) => GL.raw(x, y, z, vx, vy, vz, dly, life, .035, 2, -.06, 0, F.hot, F.edge, 1.5, 0, -1e4, .05);
const fspark = (x, y, z, a, sp, up, life, dly, fl) => GL.raw(x, y, z, Math.sin(a) * sp, up, Math.cos(a) * sp, dly, life, .04, 2, 1, 0, F.white, F.body, 1.5, 0, fl, .07);
const fsmoke = (x, y, z, sz, life, dly, up = 1.2) => GL.raw(x, y, z, rnd(.5), up, rnd(.5), dly, life, sz, 3, -.03, 1.4, F.smk0, F.smk1, 1, .4, -1e4, .06);
// a ring of heat racing out from (x, z) to r in life s: two rings of light and a front of n low flames under them
function shockFire(x, y, z, r, life, n) {
  GL.ring(x, y, z, FIRE, r * .22, r, life, .16, 1); GL.ring(x, y, z, GOLD, r * .18, r * 1.03, life * .85, .06, 1);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = .2 + .8 * Math.random(), d = q * r, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    flame(px, gyAt(px, pz, y), pz, .3 + Math.random() * .25, 1.4 + Math.random() * 1.4, .32 + Math.random() * .2, (1 - (1 - q) ** 3) * life * .8, Math.sin(a) * 4, Math.cos(a) * 4); }
}
// a tuft of fire thrown up at a point (the 06.12 burst)
function tuft(x, y, z, dl = 0) {
  for (let i = 0; i < 5; i++) flame(x + rnd(.5), y, z + rnd(.5), .3 + Math.random() * .3, 2 + Math.random() * 2.5, .4 + Math.random() * .3, dl + Math.random() * .15);
  for (let i = 0; i < 6; i++) fspark(x, y + .3, z, Math.random() * 6.283, 2 + Math.random() * 4, 2 + Math.random() * 5, .5 + Math.random() * .3, dl, y + .03);
  GL.light(x, y, z, FIRE, 1.6, .7, .45, dl);
}
// a pillar of flame standing on a point (dl: s after now): its bright core, the fire climbing round it, embers shot up it
function pillar(x, y, z, dl, w = 1.3, h = 9, n = 8, hold = .08) {
  const b = GL.beam(x, y, z, x, y + h, z, FIRE, w * 1.25, .3, .06); if (b) { b.d = dl; b.hold = hold; }
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = Math.random() * w * .22; FL.put(x + Math.sin(a) * d, y, z + Math.cos(a) * d, w * (.28 + Math.random() * .2), h * (.45 + Math.random() * .4), .26 + hold + Math.random() * .16, dl + Math.random() * .08, 0, 0, 0); }
  for (let i = 0; i < n; i++) ember(x + rnd(w * .4), y + Math.random() * 2, z + rnd(w * .4), rnd(1), 9 + Math.random() * 8, rnd(1), .5 + Math.random() * .4, dl + Math.random() * .25);
  for (let i = 0; i < n; i++) fspark(x, y + .3, z, Math.random() * 6.283, 3 + Math.random() * 6, 2 + Math.random() * 6, .5 + Math.random() * .4, dl + .04, y + .03);
  GL.ring(x, y, z, FIRE, .3, w * 2.4, .4, .12, 1, dl + .03); GL.light(x, y, z, FIRE, w * 2.6, 1.2, .5, dl + .03);
}
// the build-up's stream (one record, one updater; ends itself): her leap (visual: Player.fxLift, the hop the campaign's combo
// finisher uses: up with the blade, hung at the top, down onto the first blow at cast share .5), the fire riding the vortex's arms
// and the white-hot air blown along them, the ring of flames growing round her
const RISE = { on: false, host: null, scene: null, p: null, v: 0, t: 0, T: .55, vx: null, aA: 0, aS: 0, aR: 0, up: null };
RISE.up = { fn: (dt) => {
  const S = RISE, p = S.p, g = VX.game(); dt = Math.min(dt, .1); S.t += dt;
  if (!p || !g?.scene || g.scene !== S.scene || S.t > S.T + .5) { if (p && p.fxLift === S.v) p.fxLift = 0; S.on = false; S.v = 0; return false; }
  const t = p.skillT; // (the leap, on the cast's own clock)
  if (p.dead || t < 0 || t >= .5 || (p.fxLift > 0 && p.fxLift !== S.v)) { if (p.fxLift === S.v) p.fxLift = 0; S.v = 0; }
  else { let h = 0; if (t > .07 && t < .36) { const k = (t - .07) / .29; h = 1 - (1 - k) * (1 - k); } else if (t >= .36 && t < .44) h = 1; else if (t >= .44) { const k = (t - .44) / .06; h = 1 - k * k; } S.v = p.fxLift = Math.max(0, h) * LEAP_H; }
  const x = p.pos.x, y = p.pos.y, z = p.pos.z, m = fxLow() ? .5 : 1, K = S.vx, live = K && K.busy && K.kind === 0;
  if (live) { // (the arm's spine at d m from her, as flames.js draws it: its angle from the vortex's own turn)
    const grow = Math.min(1, S.t / .3), fade = S.t > S.T + .15 ? 0 : 1;
    for (S.aA += dt * 300 * m * fade; S.aA >= 1; S.aA--) { const d = 1 + Math.random() * (VORT_R * .86 * grow - 1), a = PI / 2 - (K.rot + PI - d / VORT_R * 15) / 3 + ((Math.random() * 3) | 0) * 2.094 + rnd(.1), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, v = -VORT_SPIN * d * .8, sz = .35 + Math.random() * .3;
      FL.put(px, gyAt(px, pz, y), pz, sz, sz * (1.8 + Math.random() * 1.6), .3 + Math.random() * .15, 0, Math.cos(a) * v, 0, -Math.sin(a) * v); }
    for (S.aS += dt * 150 * m * fade; S.aS >= 1; S.aS--) { const d = 1 + Math.random() * (VORT_R * .9 * grow - 1), a = Math.random() * 6.283, v = -VORT_SPIN * d * .9;
      GL.raw(x + Math.sin(a) * d, y + .3 + Math.random() * 1.2, z + Math.cos(a) * d, Math.cos(a) * v - Math.sin(a) * 2, .5, -Math.sin(a) * v - Math.cos(a) * 2, 0, .22, .05, 2, 0, 0, F.white, F.hot, 1.3, 0, -1e4, .14); }
  }
  const rk = Math.min(1, S.t / S.T); // (the ring of flames round her: small at first, at its height on the blow, gone .45 s after)
  for (S.aR += dt * (S.t < S.T + .1 ? 40 + 80 * rk : 0) * m; S.aR >= 1; S.aR--) { const a = Math.random() * 6.283, d = RING_R + rnd(.35), sz = .3 + .3 * rk + Math.random() * .15;
    FL.put(x + Math.sin(a) * d, gyAt(x + Math.sin(a) * d, z + Math.cos(a) * d, y), z + Math.cos(a) * d, sz, sz * (2.2 + 1.6 * rk + Math.random()), .3 + Math.random() * .15, 0, 0, 0, 0);
    if (Math.random() < .3) ember(x + Math.sin(a) * d, y + .5, z + Math.cos(a) * d, rnd(.6), 2 + Math.random() * 3, rnd(.6), .7); }
  return true;
} };
function lastFireRise(s, p, T, tier) {
  const g = VX.game(), x = p.pos.x, y = p.pos.y, z = p.pos.z, m = fxLow() ? .5 : 1;
  GL.light(x, y, z, FIRE, 6, T + .2, .4); GL.flash(x, y + 2, z, FIRE, 18, T + .2, 14);
  for (let i = 0; i < 3; i++) GL.ring(x, y, z, i % 2 ? GOLD : FIRE, 6 * (1 - i * .12), .35, T * .55, .09, 1, i * T * .22); // (the rings closing on her)
  const S = RISE; S.p = p; S.t = 0; S.T = T; S.scene = g.scene; S.aA = S.aS = S.aR = 0;
  S.vx = FL.vortex(x, y, z, VORT_R, T + .4, VORT_SPIN, p.pos);
  if (!S.on || S.host !== g.updaters) { S.on = true; S.host = g.updaters; g.updaters.push(S.up); }
  GL.gather(x, y + 2.2 + LEAP_H, z, FIRE, Math.round(50 * m), 5, Math.max(.2, T), .05, 1.3); // (embers drawn up to the blade)
  const b = GL.beam(x, y + 1.5, z, x, y + 12, z, GOLD, .5, .2, T * .8); if (b) b.hold = T * .3; // (the column climbing off the blade)
  GL.glow(x, y + SUN_H, z, FIRE, .4, T * .5, 1, 3, T * .55);
  g.shake?.(.07);
}
// the dominion's stream for the skill's own seconds, riding her: the sun, the ring of heat widening to the reach, the rays turning
// on the ground, embers. One record (one Last Fire burns at a time; a second cast takes it over), one updater, nothing allocated
const LF = { on: false, host: null, scene: null, p: null, t: 0, T: 8, R: 10, spin: 0, sc: null, aR: 0, aY: 0, aE: 0, aS: 0, aK: 0, aL: 0, aG: 0, aW: 0, up: null };
const ringAt = (S) => S.R * (.3 + .7 * (1 - (1 - Math.min(1, S.t / 5)) ** 3));
function lastFireStep(dt) {
  const S = LF, g = VX.game(), p = S.p; dt = Math.min(dt, .1); S.t += dt;
  if (!g?.scene || g.scene !== S.scene || !p || S.t > S.T + 1.5) { S.on = false; return false; }
  const x = p.pos.x, y = p.pos.y, z = p.pos.z, R = S.R, Rr = ringAt(S);
  const k = Math.min(1, S.t / .3) * (S.t > S.T ? Math.max(0, 1 - (S.t - S.T) / 1.5) : 1), km = k * (fxLow() ? .5 : 1);
  S.spin += dt * .6;
  for (S.aR += dt * 40 * Rr * km; S.aR >= 1; S.aR--) { // the ring of heat: low flames standing on it, embers lifting off it
    const a = Math.random() * 6.283, d = Rr + rnd(.12), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, sz = .26 + Math.random() * .2;
    FL.put(px, gyAt(px, pz, y), pz, sz, sz * (1.7 + Math.random() * 1.5), .45 + Math.random() * .3, 0, Math.cos(a) * .8, 0, -Math.sin(a) * .8);
    if (Math.random() < .25) ember(px, y + .4, pz, rnd(.5), 1.5 + Math.random() * 2.5, rnd(.5), .9 + Math.random() * .6); }
  for (S.aW += dt * 2.8; S.aW >= 1; S.aW--) if (k > .3) GL.wall(x, y, z, FIRE, Rr, Rr + .15, .75, .5, .6); // (the ring's own body of heat, relaid as it widens)
  for (S.aG += dt * 6; S.aG >= 1; S.aG--) { GL.ring(x, y, z, GOLD, Rr * .985, Rr * 1.01, .45, .05, .9 * k); GL.ring(x, y, z, FIRE, Rr * .97, Rr * 1.02, .45, .12, .7 * k); GL.ring(x, y, z, FIRE, Rr * .5, Rr * .52, .45, .04, .35 * k); }
  for (S.aY += dt * 70 * km; S.aY >= 1; S.aY--) { // the star of rays under her: light running out along the ground, turning
    const a = S.spin + ((Math.random() * 16) | 0) * .3927, v = 9 + Math.random() * 6;
    GL.raw(x + Math.sin(a) * R * .12, y + .18, z + Math.cos(a) * R * .12, Math.sin(a) * v, 0, Math.cos(a) * v, 0, .34, .05, 2, 0, 0, F.white, F.body, 1.1, 0, -1e4, .26); }
  for (S.aE += dt * 30 * km; S.aE >= 1; S.aE--) { const a = Math.random() * 6.283, d = Rr * Math.sqrt(Math.random()); ember(x + Math.sin(a) * d, y + Math.random(), z + Math.cos(a) * d, rnd(.8), 1.5 + Math.random() * 2.5, rnd(.8), 1.1 + Math.random()); }
  for (S.aK += dt * 2 * km; S.aK >= 1; S.aK--) fsmoke(x + rnd(R * .4), y + 4 + Math.random() * 2, z + rnd(R * .4), .9 + Math.random() * .6, 2, 0, 1.4);
  for (S.aS += dt * 9; S.aS >= 1; S.aS--) { // the sun over her: its corona of fire, its white heart, rays thrown from it
    const e = Math.min(1, k * 2);
    GL.raw(x + rnd(.3), y + SUN_H + rnd(.3), z + rnd(.3), 0, 0, 0, 0, .45, 2.9, 3, 0, .3, F.body, F.edge, 1.1 * e, .8, -1e4, .06);
    GL.raw(x, y + SUN_H + .05, z, 0, 0, 0, 0, .3, 1.3 + Math.random() * .15, 1, 0, .1, F.white, F.hot, .95 * e, 0, -1e4, .06);
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, u = rnd(1), h = Math.sqrt(1 - u * u), v = 12 + Math.random() * 6; GL.raw(x, y + SUN_H, z, Math.sin(a) * h * v, u * v, Math.cos(a) * h * v, 0, .34, .08, 2, 0, 0, F.white, F.body, 1.2 * e, 0, -1e4, .2); }
  }
  for (S.aL += dt * 3; S.aL >= 1; S.aL--) GL.light(x, y, z, FIRE, Rr * 1.15, .8, .2 * k);
  return true;
}
LF.up = { fn: lastFireStep };
function lastFireTick(s, i, n, x, y, z, list, tier, p) {
  const g = VX.game(), R = s.range, last = i === n - 1, low = fxLow(), m = low ? .5 : 1, K = GL.tierK(tier), fl = y + .03, S = LF;
  if (i === 0) { // the blow: her pillar, the dome's flash, the sun lit, the ground under her burnt and cracked for the whole cast
    S.p = p; S.t = 0; S.T = s.dur || 8; S.R = R; S.spin = 0; S.scene = g.scene; S.aR = S.aY = S.aE = S.aS = S.aK = S.aL = S.aG = S.aW = 0;
    if (!S.on || S.host !== g.updaters) { S.on = true; S.host = g.updaters; g.updaters.push(S.up); }
    S.sc = FL.scorch(x, y, z, R * .42, S.T + 3.4, .7, 1.6);
    pillar(x, y, z, 0, 2.4, 11, low ? 7 : 12, .25);
    GL.wall(x, y, z, FIRE, R * .2, R, 3 * K, .5, .5); GL.light(x, y, z, GOLD, R * .8, .25, .9);
    for (let k = 0, q = Math.round(120 * m); k < q; k++) fspark(x, y + .4, z, Math.random() * 6.283, 5 + Math.random() * 11, 2 + Math.random() * 8, .6 + Math.random() * .6, Math.random() * .08, fl);
    GL.flare(x, y + SUN_H, z, FIRE, 2.6, .5, 1); GL.flash(x, y + 5, z, FIRE, 40, .7, 20);
    g.shake?.(.3 + tier * .03); g.slowmo?.(.14, .3); g.hitstop?.(.05);
  } else FL.reheat(S.sc); // (every tick the cracks under her glow again, and cool)
  // every tick: a ring of heat racing out (wider each time, the last to the full reach), pillars on the foes struck, tufts of fire
  const rs = R * (last ? 1.05 : .55 + .08 * i);
  shockFire(x, y, z, rs, last ? .7 : .5, Math.round((last ? 90 : i === 0 ? 24 : 40) * m));
  if (i === 0) { GL.ring(x, y, z, FIRE, R * .3, R * .75, .6, .1, .8, .1); GL.ring(x, y, z, GOLD, R * .2, R * .45, .6, .08, .7, .2); } // (the blow's rings, one inside the other)
  for (let k = 0, q = Math.min(list.length, low ? 2 : 4); k < q; k++) { const e = list[k], py = gyAt(e.pos.x, e.pos.z, y); pillar(e.pos.x, py, e.pos.z, .03 + k * .04, 1.3, 9, low ? 4 : 8);
    if (k < 2 && !last) FL.scorch(e.pos.x, py, e.pos.z, 1.3, 1.55, .2, .9); }
  for (let k = 0; k < (low ? 3 : 6); k++) { const b = k * PI / 3 + i * .5, d = R * (.35 + .5 * Math.random()), px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d; tuft(px, gyAt(px, pz, y), pz, Math.random() * .2); }
  if (last) { // the burst, and what stays: five burnt, cracked places cooling, fires dying down, embers, smoke
    pillar(x, y, z, 0, 3, 12, low ? 8 : 14, .3); GL.flare(x, y + SUN_H, z, GOLD, 3.4, .6, 1.2); GL.light(x, y, z, GOLD, R * .8, .25, .9); GL.flash(x, y + 5, z, FIRE, 44, .7, 20);
    GL.wall(x, y, z, FIRE, R * .2, R * 1.05, 3.2 * K, .6, .5);
    if (S.sc && S.sc.busy) { S.sc.life = S.sc.t + 4.2; S.sc.hot = .8; S.sc.cool = 2.6; }
    if (!low) for (let k = 0; k < 4; k++) { const b = k * PI / 2 + .6, px = x + Math.sin(b) * R * .6, pz = z + Math.cos(b) * R * .6; FL.scorch(px, gyAt(px, pz, y), pz, R * .2, 3.6 + Math.random() * .6, .5, 2.2); tuft(px, gyAt(px, pz, y), pz, .05); }
    for (let k = 0, q = Math.round(150 * m); k < q; k++) fspark(x, y + .4, z, Math.random() * 6.283, 5 + Math.random() * 11, 2 + Math.random() * 8, .6 + Math.random() * .6, Math.random() * .08, fl);
    for (let k = 0, q = Math.round(110 * m); k < q; k++) { const a = Math.random() * 6.283, d = R * Math.sqrt(Math.random()), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, u = Math.random(); flame(px, gyAt(px, pz, y), pz, .5 - .28 * u, 1.8 - u, .7, .4 + u * 3); }
    for (let k = 0, q = Math.round(80 * m); k < q; k++) { const a = Math.random() * 6.283, d = R * Math.sqrt(Math.random()); ember(x + Math.sin(a) * d, y + .2, z + Math.cos(a) * d, rnd(.6), .8 + Math.random() * 1.6, rnd(.6), 1.4 + Math.random() * 1.4, Math.random() * 1.2); }
    for (let k = 0, q = Math.round(20 * m); k < q; k++) fsmoke(x + rnd(R * .6), y + .8 + Math.random() * 2, z + rnd(R * .6), .9 + Math.random() * .7, 2.5, .3 + Math.random() * 2, 1.3);
    g.shake?.(.34 + tier * .03);
  }
}
// ULTIMATE (Eclipse Dominion): 06.12: tick 0 raises a dome of night (its flash out to the reach, the ring held, the dark swirl turning
// under her, an eclipsed sun with its pale corona and rays over her, for the whole cast); every tick a ring closes inward on her (the
// pull) with smoke and pale specks, thorns under the foes struck; the last one collapses (a column 14 m, a shock to the reach, the
// scar). Now: the wall of night, the night's own vortex and ink pool under her, shadow standing on the ring, the eclipse burning
// over her; every tick shadow swept inward along the ground, thorns of shadow under the foes
function domeTick(s, i, n, x, y, z, list, tier, p, E) {
  const g = VX.game(), el = s.el, R = s.range, last = i === n - 1, low = fxLow(), T = (s.dur || 6) + .8, K = GL.tierK(tier), C = RC_(el);
  if (i === 0) {
    GL.wall(x, y, z, E.c, R * .15, R, 2.4 * K, .7, .2);
    const d = stream(el, SM.DOM, x, y, z, T, R, 0, p.pos); if (d) d.R = R;
    FL.vortex(x, y, z, R * .5, T, 1.1, p.pos, KIND[el] ?? 6, Math.max(.5, 1 - .8 / T));
    DOMR.sc = FL.scorch(x, y, z, R * .45, T + 2, .5, 1.4, KIND[el] ?? 6);
    impact(el, x, y, z, R * .5, 1.3, true); GL.flare(x, y + 6, z, E.c, 2.6, .5, 1); GL.flash(x, y + 4, z, E.c, 26, .6, 16);
    g.shake?.(.3 + tier * .03); g.slowmo?.(.14, .3); g.hitstop?.(.05);
  } else FL.reheat(DOMR.sc);
  GL.ring(x, y, z, E.c, R, R * .12, .6, .08, .9); if (!low) GL.ring(x, y, z, C[1], R * 1.05, R * .1, .6, .05, .8, .08); // the pull
  for (let k = 0, q = low ? 12 : 24; k < q; k++) { const a = Math.random() * 6.283, px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R; tongue(el, px, gyAt(px, pz, y), pz, .34, 1.8, .55, Math.random() * .08, -Math.sin(a) * R * 1.4, -Math.cos(a) * R * 1.4); }
  GL.gather(x, y + .8, z, E.c, low ? 10 : 22, R * .9, .55, .045, 1.1);
  for (let j = 0, q = Math.min(list.length, low ? 2 : 4); j < q; j++) { const e = list[j]; // (thorns of night under the foe)
    for (let k = 0; k < 3; k++) { const b = Math.random() * 6.283; FL.put(e.pos.x + Math.sin(b) * .35, e.pos.y, e.pos.z + Math.cos(b) * .35, .22, 2 + Math.random() * .8, .5, j * .04 + k * .03, 0, 0, 0, 6); }
    if (j < 2) scar(el, e.pos.x, e.pos.y, e.pos.z, .8, 1.4); }
  for (let j = 0; j < (low ? 3 : 6); j++) { const b = j * PI / 3 + i * .5, d = R * (.3 + .6 * Math.random()); moteE(el, x + Math.sin(b) * d, y + .6, z + Math.cos(b) * d, 0, .5, 0, 1.5); }
  if (last) { // the collapse
    GL.wall(x, y, z, E.c, R, .6, 3 * K, .6, .6); pillarE(el, x, y, z, .3, 2.4, 14, low ? 7 : 12, .2); shockE(el, x, y, z, R, .7, low ? 30 : 60);
    GL.flare(x, y + 6, z, C[1], 3, .5, 1.1); GL.flash(x, y + 3, z, E.c, 30, .5, 16);
    if (DOMR.sc && DOMR.sc.busy) { DOMR.sc.life = DOMR.sc.t + 3.6; DOMR.sc.hot = .6; DOMR.sc.cool = 2; }
    g.shake?.(.34 + tier * .03);
  }
}

// ---------------------------------------------------------------- BOSS: one blow on one foe (i of n)
// 06.12: every blow a shock under the foe (1.3 m, the last wider), then the shape's own form
export function boss(s, e, i, n, tier, p) {
  const g = VX.game(); if (!g?.scene) return;
  const el = s.el, E = E_(s), C = RC_(el), x = e.pos.x, y = e.pos.y, z = e.pos.z, last = i === n - 1, low = fxLow(), H = e.T?.height || 1.6, my = y + Math.min(1.4, H * .6), K = GL.tierK(tier);
  const px = p.pos.x, py = p.pos.y, pz = p.pos.z, a = Math.atan2(x - px, z - pz), fx = Math.sin(a), fz = Math.cos(a), D = Math.max(1.4, Math.hypot(x - px, z - pz));
  const sx = px + fx * 1.1, sy = py + 1.15, sz = pz + fz * 1.1; // (where her blade's point is at full reach: the rig's own tip is one frame behind, still drawn back, on the tick the lunge starts)
  GL.hit(e, E.c, last ? 1.4 : 1); GL.light(x, y, z, E.c, 1.8 + (last ? .8 : 0), .4, .35);
  shockE(el, x, y, z, 1.3 + tier * .2 + (last ? .5 : 0), .32, last ? 10 : 6);
  switch (s.shape) {
    case 'mark': { // 06.12: a cut through the foe, the mark it leaves turning over it, two crossed blades; now gusts of air round the foe
      GL.beam(sx, sy, sz, x + fx * .8, my, z + fz * .8, E.c, .42 * K, .22, .04); burst(el, x, my, z, 8, a, .9, 1);
      for (const sg of [-1, 1]) { const A = GL.arc(x, my, z, a + sg * .8, sg < 0 ? E.hot : E.c, .4, 1.5, 1.2, .1, .3, .8, 0); if (A) { A.roll = PI / 2; A.dir = sg; } }
      for (let k = 0; k < (low ? 2 : 4); k++) { const b = k * 1.571 + a, qx = x + Math.sin(b) * .9, qz = z + Math.cos(b) * .9; tongue(el, qx, gyAt(qx, qz, y), qz, .3, 2.2, .5, k * .04, Math.cos(b) * 3, -Math.sin(b) * 3); }
      GL.glow(x, y + H + .6, z, E.c, .4, 1.4, .8); GL.flare(x, y + H + .6, z, E.c, 1, .3, 1); GL.ring(x, y, z, E.c, .3, 1.4, .5, .08, .8);
      break; }
    case 'fang': { // 06.12: an overhead chop; the heavier last: two burning fangs closing through the foe, the ground broken and burning
      chop(px, py, pz, a, D + .5, E, 1, K * (last ? 1.3 : 1), .36);
      if (!last) { burst(el, x, my, z, 7, a, 1.6, .9); tuftE(el, x, y, z, .03, .7); }
      else { for (const sg of [-1, 1]) { const rx = fz * sg, rz = -fx * sg; for (let k = 0; k < (low ? 3 : 6); k++) { const q = k / 6, qx = x + rx * (1.2 - q * .5), qz = z + rz * (1.2 - q * .5); tongue(el, qx, gyAt(qx, qz, y), qz, .42 - q * .15, 5 - q * 2, .55, k * .02, -rx * 3, -rz * 3); } }
        impact(el, x, y, z, 2.6, 1.2, true); debris(x, y, z, 3, '#5a2a1a', 4.5); scar(el, x, y, z, 1.4, 2.6); g.shake?.(.16); }
      break; }
    case 'chains': { // 06.12: a hoop tightening on the foe each tick (the first holding for the whole binding) and a ribbon whipping across:
      // now bands of light wound round it and twists of air circling it
      // (v4, Roy 09.12 review: faint on sand: the binding's ring held in deep teal that covers, twice the air standing on it, the hoops
      // heavier and one of them deep teal, and each tick 06.12's ring tightening from 2.2 m onto the foe)
      if (i === 0) { cut(px, py, pz, a, D + .6, E, el, 1, 1.8, K, .34); const st = stream(el, SM.RING, x, y, z, 4.4, R_(e) + .7, low ? 14 : 30, e.pos); if (st) { st.sz = .4; st.spin = 3; if (el === 'wind') st.line = 2; } }
      const A = GL.arc(x, y + .5 + (i % 3) * .4, z, a + i * 1.6, i % 2 ? E.deep : E.c, R_(e) + .25, R_(e) + .85, 5.8, .22, .6, 1.1, .1); if (A) { A.fol = e.pos; A.oy = .5 + (i % 3) * .4; A.spin = 9; A.hold = .25; A.roll = (i % 2 ? -.25 : .25); }
      ringE(el, x, y, z, E.c, 2.2, R_(e) + .5, .5, .1, 1, 0, el === 'wind');
      burst(el, x, my, z, 8, 0, PI * 2, .8); if (last) scar(el, x, y, z, 1.3, 1.6);
      break; }
    case 'chainbreak': { // 06.12: a rising cut, links flying off; the last shatters the chain: links and splinters thrown wide, a glint, the air bursting
      if (i === 0) chop(px, py, pz, a, D + .5, E, -1, K, .34); else cut(px, py, pz, a, D + .6, E, el, i % 2 ? 1 : -1, 1.9, K, .32);
      debris(x, my - .4, z, last ? (low ? 4 : 8) : 2, '#a8b4b8', last ? 5 : 3.5, .16);
      if (last) { GL.flare(x, my, z, E.c, 2.6, .28, 1.3); FL.vortex(x, y, z, 2.6, .6, -7, null, KIND[el] ?? 2); for (let k = 0; k < (low ? 3 : 6); k++) { const b = k * 1.047, qx = x + Math.sin(b) * 1.2, qz = z + Math.cos(b) * 1.2; tongue(el, qx, gyAt(qx, qz, y), qz, .34, 2.6, .5, k * .02, Math.cos(b) * 4, -Math.sin(b) * 4); }
        burst(el, x, my, z, 16, 0, PI * 2, 1.3); scar(el, x, y, z, 1.5, 1.6); g.shake?.(.14); }
      else burst(el, x, my, z, 6, a, 1.4, 1);
      break; }
    case 'beam': { // 06.12: a thrust that is a ray, the last widest, a star where it strikes; lightning: bolts on the foe; fire: a pillar last
      GL.beam(sx, sy, sz, x + fx * 1.5, my, z + fz * 1.5, E.c, (.5 + i * .22) * K, .24 + i * .04, .04); GL.flare(x, my, z, E.c, 1.2 + i * .5, .2);
      burst(el, x + fx * .4, my, z + fz * .4, 7 + i * 3, a, .8, 1 + i * .15);
      if (el === 'lightning') { if (last) bolt(x, y, z, E, 1); else { FL.put(x, y, z, .9, 3.2, .2, 0, 0, 0, 0, 3); shockE(el, x, y, z, 1.2, .25, 5); } }
      else { tuftE(el, x, y, z, .02, .6 + i * .2); if (last) { pillarE(el, x, y, z, 0, 1.2, 10, low ? 5 : 9, .1); scar(el, x, y, z, 1.3, 2.4); } }
      break; }
    case 'spear': { // 06.12: a lance let fly from the blade, rings of air where it passes (.35 / .7 of the way), a burst and a glint on the foe
      GL.streak(sx, sy, sz, (x - sx) / D, (my - sy) / D, (z - sz) / D, E.hot, D, .09, .2, 0, 1.5); GL.beam(sx, sy, sz, x, my, z, E.c, (.26 + i * .08) * K, .2, .06);
      if (!low) for (const t of [.35, .7]) { const qx = sx + (x - sx) * t, qy = sy + (my - sy) * t, qz = sz + (z - sz) * t, T = T_(el); // (a ring of the element thrown out round the lance's way)
        for (let k = 0; k < 10; k++) { const b = k * .628, ux = Math.cos(b) * fz, uy = Math.sin(b), uz = -Math.cos(b) * fx, v = 3 + t * 2; GL.raw(qx, qy, qz, ux * v, uy * v, uz * v, t * .06, .22, .045, 2, 0, 0, T.white, T.body, 1.3, 0, -1e4, .08); } }
      burst(el, x, my, z, 8, a, 1.4, 1); GL.flare(x, my, z, E.c, 1 + i * .3, .2); tuftE(el, x, y, z, .02, .6 + i * .15);
      if (last) { if (el === 'dark') { const nail = spike(x, y + 3.2, z, 3.2, .34, E.c, 1.1, 0, 0, PI); nail.o.fo = .7; for (let k = 0; k < 4; k++) FL.put(x + rnd(.4), y, z + rnd(.4), .3, 2.6, .7, .05 + k * .04, 0, 0, 0, 6); } // (Thanatos' Point: the nail driven down through it)
        else pillarE(el, x, y, z, .02, .9, el === 'water' ? 4 : 5, low ? 4 : 8, .1);
        scar(el, x, y, z, 1.2, 2); }
      break; }
    case 'hammer': { // 06.12: one heavy blow under the foe (the ground breaks, rock flies), then two aftershocks rippling out
      if (i === 0) { impact('earth', x, y, z, 3.2, 1.3, true); for (let k = 0; k < (low ? 3 : 5); k++) { const b = k * 1.257; rock(x + Math.sin(b) * 1.5, y, z + Math.cos(b) * 1.5, 1.1 + Math.random() * .6, .45, k % 2 ? ROCK(E) : E.deep, .6, k * .02, b, .4); }
        debris(x, y, z, low ? 3 : 7, E.deep, 5.5, .3); scar('earth', x, y, z, 2, 3); GL.ring(px + fx * .8, py, pz + fz * .8, E.c, .2, 1.5, .3, .1, .8); g.shake?.(.2); }
      else { shockE('earth', x, y, z, 2 + i * .9, .5, 16); for (let k = 0; k < (low ? 2 : 4); k++) { const b = k * PI / 2 + i, d = 1 + i * .5; rock(x + Math.sin(b) * d, y, z + Math.cos(b) * d, .8 + Math.random() * .5, .4, k % 2 ? ROCK(E) : E.deep, .5, k * .03, b, .35); } }
      break; }
    case 'sun': { // 06.12: one ray brought to a point: a column from the sky on the foe, wider each tick, a glint, the ground's star under it
      if (i === 0) chop(px, py, pz, a, Math.min(D + .5, 3), E, 1, K, .36);
      pillarE(el, x, y, z, 0, .7 + i * .5, 14, low ? 4 : 7 + i * 2, .04 + i * .06); GL.flare(x, my, z, E.c, 1.4 + i * .6, .24);
      starE(el, x, y, z, 1.8 + i * .7, 24 + i * 8, i * .3);
      if (last) { GL.flash(x, y + 1.5, z, E.c, 24, .4, 12); GL.light(x, y, z, C[1], 3, .25, .6); scar(el, x, y, z, 1.6, 2.4); g.shake?.(.14); }
      break; }
    case 'mirror': { // 06.12: a blow, then its echoes: a pane stands on each side of the foe in turn and cuts with her: the pane now a sheet
      // of her element standing there (radiance / shadow), its cut sweeping from it
      if (i === 0) { cut(px, py, pz, a, D + .6, E, el, 1, 1.9, K, .34); burst(el, x, my, z, 6, a, 1.4, .8); }
      else { const sg = i % 2 ? 1 : -1, rx = fz * sg, rz = -fx * sg, ex = x + rx * 1.8, ez = z + rz * 1.8, b = Math.atan2(-rx, -rz), ey = gyAt(ex, ez, y);
        for (let k = 0; k < (low ? 4 : 7); k++) { const q = (k / 6 - .5) * 1.5, qx = ex + fx * q, qz = ez + fz * q; FL.put(qx, ey, qz, .45, 2.6 + Math.random() * .6, .8, k * .015, 0, 0, 0, KIND[el] ?? 5); }
        const A = GL.arc(ex, y + 1.05, ez, b, E.c, .8, 2.3, 1.9, .18, .34, K, .25); if (A) { A.dir = sg; A.d = .1; }
        GL.glow(ex, y + 1.2, ez, E.c, 1.5, .4, .8); GL.flare(ex, y + 1.3, ez, E.c, 1.2, .25); burst(el, x, my, z, 6, b, 1.4, .8);
        if (el === 'light') { haloE(ex, y + 1.3, ez, 2, .6); cring(ex, ey, ez, RG.light[0], RG.light[1], .3, 1.5, .55, .12); } // (v4: the pane's bloom and its shade on the ground)
        if (last) scar(el, x, y, z, 1.3, 2); }
      break; }
    default: { if (el === 'lightning' && last) bolt(x, y, z, E, 1); burst(el, x, my, z, 6 + tier * 3, a, 1.6, 1); }
  }
}
const R_ = (e) => (e.T?.radius || .6);

// ---------------------------------------------------------------- STREAMS: a form that stands for seconds
// A pool of records, one updater (g.updaters), nothing allocated per frame; a record ends itself (its time, a new scene). Modes:
//   RING   the element standing on a circle (h: lifted off the ground, a crown), drifting round it (spin), a held line of light (line)
//   ARMS   the element riding a flames.js vortex's arms (K) and white streaks of air blown along them
//   BODY   the element rising round her (a mantle)
//   POSTS  bolts standing on six points of a ring, re-struck
//   DOM    an ultimate's dominion: the ring of the element widening to the reach, the sun (light) or the eclipse (dark) over her,
//          the star of rays on the ground, matter in the air, light on the ground
//   DISC   the element here and there inside a circle
//   STAR   light running out along the ground, turning
//   LINE   the element along a line (rot its direction, r its length; line: centred on its point and standing taller, a pane)
const SM = { RING: 0, ARMS: 1, BODY: 2, POSTS: 3, DOM: 4, DISC: 5, STAR: 6, LINE: 7 };
const STR = []; for (let i = 0; i < 10; i++) STR.push({ on: false, el: 'fire', mode: 0, x: 0, y: 0, z: 0, fol: null, r: 1, R: 1, h: 0, t: 0, T: 1, rate: 0, a0: 0, a1: 0, a2: 0, a3: 0, a4: 0, K: null, sz: .3, spin: 0, rot: 0, scene: null, line: 0 });
let strHost = null;
function stream(el, mode, x, y, z, T, r, rate, fol = null) {
  const g = VX.game(); if (!g?.scene) return null;
  let s = null; for (const q of STR) { if (!q.on) { s = q; break; } if (!s || q.t / q.T > s.t / s.T) s = q; } // (all busy: the one nearest its end)
  s.on = true; s.el = el; s.mode = mode; s.x = x; s.y = y; s.z = z; s.fol = fol; s.r = r; s.R = r; s.h = 0; s.t = 0; s.T = T; s.rate = rate; s.a0 = s.a1 = s.a2 = s.a3 = s.a4 = 0;
  s.K = null; s.sz = .3; s.spin = 0; s.rot = Math.random() * 6; s.scene = g.scene; s.line = 0;
  if (strHost !== g.updaters) { strHost = (g.updaters ||= []); strHost.push(STRUP); }
  return s;
}
const STRUP = { fn: (dt) => { dt = Math.min(dt, .1); const g = VX.game(); for (let i = 0; i < STR.length; i++) if (STR[i].on) sstep(STR[i], dt, g); return true; } };
function sstep(s, dt, g) {
  s.t += dt; if (!g?.scene || g.scene !== s.scene || s.t > s.T) { s.on = false; s.fol = null; s.K = null; return; }
  const o = s.fol, x = o ? o.x : s.x, y = o ? o.y : s.y, z = o ? o.z : s.z, el = s.el, m = fxLow() ? .5 : 1, C = RC_(el);
  const env = Math.min(1, s.t / .25) * Math.min(1, (s.T - s.t) / .45), rt = dt * s.rate * m * env;
  s.rot += s.spin * dt;
  switch (s.mode) {
    case SM.RING:
      for (s.a0 += rt; s.a0 >= 1; s.a0--) { const a = Math.random() * 6.283, d = s.r + rnd(.1 + s.r * .03), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, py = s.h ? y + s.h : gyAt(px, pz, y), v = s.spin * d;
        tongue(el, px, py, pz, s.sz * (.8 + Math.random() * .5), 1.6 + Math.random() * 1.6, .4 + Math.random() * .25, 0, Math.cos(a) * v, -Math.sin(a) * v);
        if (Math.random() < .2) moteE(el, px, py + .4, pz, rnd(.5), 1.5 + Math.random() * 2, rnd(.5), .9); }
      if (s.line === 2 && el === 'dark') { for (s.a2 += dt * (m < 1 ? 70 : 140) * env; s.a2 >= 1; s.a2--) { const a = Math.random() * 6.283, px = x + Math.sin(a) * s.r, pz = z + Math.cos(a) * s.r; // (night's line: low ink close-set along it, as shadow, not added light that reads pink on sand)
        FL.put(px, gyAt(px, pz, y), pz, .3 + Math.random() * .12, .45 + Math.random() * .35, .5, 0, 0, 0, 0, 6); } break; }
      if (s.line) for (s.a1 += dt * 5; s.a1 >= 1; s.a1--) { const cv = s.line === 2 || el === 'light'; // (2: the held line drawn in the element's covering shade)
        if (!cv || el === 'light') GL.ring(x, y, z, C[1], s.r * .985, s.r * 1.01, .45, .05, .9 * env); ringE(el, x, y, z, C[0], s.r * .97, s.r * 1.02, .45, .12, (cv ? 1 : .7) * env, 0, cv); }
      break;
    case SM.ARMS: { const K = s.K; if (!K || !K.busy || K.kind !== 0) break; const grow = Math.min(1, s.t / .3), T = T_(el);
      for (s.a0 += rt; s.a0 >= 1; s.a0--) { const d = .6 + Math.random() * Math.max(.1, s.r * .86 * grow - .6), a = PI / 2 - (K.rot + PI - d / s.r * 15) / 3 + ((Math.random() * 3) | 0) * 2.094 + rnd(.1), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, v = -s.spin * d * .8;
        tongue(el, px, gyAt(px, pz, y), pz, s.sz * (.8 + Math.random() * .6), 1.5 + Math.random() * 1.5, .3 + Math.random() * .15, 0, Math.cos(a) * v, -Math.sin(a) * v); }
      for (s.a1 += rt * .4; s.a1 >= 1; s.a1--) { const d = .6 + Math.random() * Math.max(.1, s.r * .9 * grow - .6), a = Math.random() * 6.283, v = -s.spin * d * .9;
        GL.raw(x + Math.sin(a) * d, y + .3 + Math.random() * 1.2, z + Math.cos(a) * d, Math.cos(a) * v - Math.sin(a) * 2, .5, -Math.sin(a) * v - Math.cos(a) * 2, 0, .22, .05, 2, 0, 0, T.white, T.hot, 1.3, 0, -1e4, .14); }
      break; }
    case SM.BODY:
      for (s.a0 += rt; s.a0 >= 1; s.a0--) { const a = Math.random() * 6.283, d = s.r * (.6 + Math.random() * .5), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
        tongue(el, px, y + Math.random() * .3, pz, s.sz * (.7 + Math.random() * .6), 2 + Math.random() * 2, .35 + Math.random() * .2);
        if (Math.random() < .3) moteE(el, px, y + .5 + Math.random() * 1.2, pz, rnd(.4), 1 + Math.random() * 1.5, rnd(.4), .8); }
      break;
    case SM.POSTS:
      for (s.a0 += dt * 4.5; s.a0 >= 1; s.a0--) for (let i = 0; i < 6; i++) { if (m < 1 && i % 2) continue; const a = i * PI / 3 + s.rot, px = x + Math.sin(a) * s.r, pz = z + Math.cos(a) * s.r; FL.put(px, gyAt(px, pz, y), pz, .7, 3.2, .24, Math.random() * .05, 0, 0, 0, 3); }
      for (s.a1 += dt * 3 * m; s.a1 >= 1; s.a1--) { const i = (Math.random() * 6) | 0, a = i * PI / 3 + s.rot, px = x + Math.sin(a) * s.r, pz = z + Math.cos(a) * s.r; GL.flare(px, gyAt(px, pz, y) + 3, pz, C[0], .8, .2, 1); sparkE(el, px, gyAt(px, pz, y) + .2, pz, Math.random() * 6.283, 3, 2, .25, 0, y + .03); }
      break;
    case SM.DISC:
      for (s.a0 += rt; s.a0 >= 1; s.a0--) { const a = Math.random() * 6.283, d = s.r * Math.sqrt(Math.random()), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
        tongue(el, px, gyAt(px, pz, y), pz, s.sz * (.6 + Math.random() * .6), 1.5 + Math.random() * 2, .4 + Math.random() * .3);
        if (Math.random() < .35) moteE(el, px, y + .3, pz, rnd(.3), 1 + Math.random() * 1.5, rnd(.3), 1.1); }
      break;
    case SM.STAR: { const T = T_(el);
      for (s.a0 += rt; s.a0 >= 1; s.a0--) { const a = s.rot + ((Math.random() * 12) | 0) * .5236, v = s.r * 2.6 * (.8 + Math.random() * .4);
        GL.raw(x + Math.sin(a) * s.r * .12, y + .18, z + Math.cos(a) * s.r * .12, Math.sin(a) * v, 0, Math.cos(a) * v, 0, .34, .05, 2, 0, 0, T.white, T.body, 1.1, el === 'light' ? .5 : 0, -1e4, .26); }
      break; }
    case SM.LINE: { const fx = Math.sin(s.rot), fz = Math.cos(s.rot);
      for (s.a0 += rt; s.a0 >= 1; s.a0--) { const q = (Math.random() - (s.line ? .5 : 0)) * s.r, px = x + fx * q + rnd(.2), pz = z + fz * q + rnd(.2); tongue(el, px, gyAt(px, pz, y), pz, s.sz * (.7 + Math.random() * .5), s.line ? 3.5 : 1, .6); } // (line: centred on its point, standing taller: a pane)
      break; }
    case SM.DOM: domStep(s, dt, x, y, z, env, m); break;
  }
}
// an ultimate's dominion over her for the skill's own seconds (one record): the ring of the element widening to the reach with the
// element standing on it, its held lines, the sun (light: a white heart, a gold corona torn by its flicker, rays thrown from it) or
// the eclipse (dark: an ink disc, a lilac corona, pale rays) 6 m over her, the star of rays on the ground, matter in the air, light
function domStep(s, dt, x, y, z, env, m) {
  const el = s.el, R = s.R, T = T_(el), C = RC_(el), dk = el === 'dark', q = Math.min(1, s.t / 4), Rr = R * (.3 + .7 * (1 - (1 - q) ** 3)), k = env;
  for (s.a0 += dt * 32 * Rr * m * k; s.a0 >= 1; s.a0--) { const a = Math.random() * 6.283, d = Rr + rnd(.12), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, sz = .26 + Math.random() * .2;
    tongue(el, px, gyAt(px, pz, y), pz, sz, 1.6 + Math.random() * 1.5, .45 + Math.random() * .3, 0, Math.cos(a) * (dk ? -1.2 : .8), -Math.sin(a) * (dk ? -1.2 : .8));
    if (Math.random() < .25) moteE(el, px, y + .4, pz, rnd(.5), 1.5 + Math.random() * 2.5, rnd(.5), 1.1); }
  for (s.a1 += dt * 6; s.a1 >= 1; s.a1--) { GL.ring(x, y, z, C[1], Rr * .985, Rr * 1.01, .45, .05, .9 * k); ringE(el, x, y, z, C[0], Rr * .97, Rr * 1.02, .45, .12, .7 * k); ringE(el, x, y, z, C[0], Rr * .5, Rr * .52, .45, .04, .35 * k); }
  for (s.a2 += dt * 9; s.a2 >= 1; s.a2--) { const e = Math.min(1, k * 2), H = y + 6;
    if (!dk) { GL.raw(x + rnd(.3), H + rnd(.3), z + rnd(.3), 0, 0, 0, 0, .45, 2.9, 3, 0, .3, T.body, T.edge, 1.1 * e, .7, -1e4, .06);
      GL.raw(x, H + .05, z, 0, 0, 0, 0, .3, 1.3 + Math.random() * .15, 1, 0, .1, T.white, T.hot, .95 * e, 0, -1e4, .06); }
    else { GL.raw(x + rnd(.25), H + rnd(.25), z + rnd(.25), 0, 0, 0, 0, .45, 2.6, 3, 0, .3, T.hot, T.body, 1.1 * e, .5, -1e4, .06);
      GL.raw(x, H + .05, z, 0, 0, 0, 0, .3, 1.35, 3, 0, 0, [.04, .01, .08], [.02, .01, .04], .3 * e, 1, -1e4, .06); }
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, u = rnd(1), h = Math.sqrt(1 - u * u), v = 12 + Math.random() * 6; GL.raw(x, H, z, Math.sin(a) * h * v, u * v, Math.cos(a) * h * v, 0, .34, .08, 2, 0, 0, T.white, T.body, 1.2 * e, 0, -1e4, .2); } }
  for (s.a3 += dt * 60 * m * k; s.a3 >= 1; s.a3--) { const a = s.t * .6 + ((Math.random() * 16) | 0) * .3927, v = (9 + Math.random() * 6) * (dk ? -.6 : 1), r0 = dk ? R * .5 : R * .12; // (the star: out from her; night's: drawn in)
    GL.raw(x + Math.sin(a) * r0, y + .18, z + Math.cos(a) * r0, Math.sin(a) * v, 0, Math.cos(a) * v, 0, dk ? .5 : .34, .05, 2, 0, 0, T.white, T.body, 1.1, dk ? 0 : .5, -1e4, .26); }
  for (s.a4 += dt * 25 * m * k; s.a4 >= 1; s.a4--) { const a = Math.random() * 6.283, d = Rr * Math.sqrt(Math.random()); moteE(el, x + Math.sin(a) * d, y + Math.random(), z + Math.cos(a) * d, rnd(.6), 1 + Math.random() * 2, rnd(.6), 1.2); }
  if ((s.t % .33) < dt) GL.light(x, y, z, C[0], Rr * 1.15, .8, .2 * k);
}
