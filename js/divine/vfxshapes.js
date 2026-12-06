// Roy 06.12 (CAMPAIGN ONLY, DIVINE PATHS: "improve how the skills actually look, really the animation ... at a high level"): what each
// of the 31 shapes (cpdata.js shape) draws, built from the pooled pieces of vfx.js and the one particle batch (g.fx). VISUALS ONLY:
// nothing here reads or writes damage, targets, timings of blows, cooldowns or stamina; runtime.js calls these at the moments it
// already had (the cast's start, each authored tick, a dash's start and end, a buff's and a field's start and ticks).
// Every cast reads in three beats:
//   ANTICIPATION (castStart)  a gather: rings closing in on her, a glint growing on her blade's tip; an ultimate: a bigger, longer one
//   RELEASE (aoe / boss / dash / buff / field)  the shape itself, layered: a deep-toned body for the silhouette, the element's colour,
//                            a hot core or leading edge, and a ground flash where it lands
//   AFTERMATH (scar)          what stays and fades: a scorch with cracks cooling from orange to ink (fire, lightning), a pool and its
//                            ripples (water), cracks and dust (earth), a fading swirl (wind), a gold ring and motes (light), a
//                            violet pool closing inward (dark)
// Element identity (EL): fire licks upward and leaves embers; water splashes, falls and ripples; earth is chunky (spikes, flying
// shards, cracks, dust); wind is thin fast ribbons and hoops; lightning is a forked flickering bolt with an after-flicker and a
// scorch; light is rays, columns and rising gold motes; dark is slow violet smoke, rings that close inward and pale specks.
// The low graphics tier (pxfx.js fxLow) drops the secondary layers (debris, afterglow, extra rings).
import * as THREE from '../three.module.min.js';
import { fxLow } from '../pxfx.js';
import * as VX from './vfx.js';
const { EASE, delay, cool, order, lift, onBlade, fly, sizes, variant } = VX;

const PI = Math.PI, _v = new THREE.Vector3();
// every piece goes through here: a flat ground piece wider than 1.5 m is laid along the ground's slope (else the hill cuts it in half)
const GROUND = { ring: 1, wave: 1, disc: 1, swirl: 1, rays: 1, crack: 1, fan: 1 };
function slope(pc, x, z, r) {
  const W = VX.game()?.world; if (!GROUND[pc.kind] || r <= 1.5 || !W?.ground) return;
  const d = Math.min(r, 4), gx = (W.ground(x + d, z) - W.ground(x - d, z)) / (2 * d), gz = (W.ground(x, z + d) - W.ground(x, z - d)) / (2 * d);
  if (Math.abs(gx) + Math.abs(gz) > .01 && Math.abs(gx) < 1 && Math.abs(gz) < 1) { VX.tilt(pc, gx, gz); pc.o.y += .04; }
}
const flatten = (pc) => { pc.m.rotation.order = 'YXZ'; pc.o.rx = pc.o.rz = 0; };
function put(kind, x, y, z, life, color, s0, s1, op) { const pc = VX.put(kind, x, y, z, life, color, s0, s1, op); slope(pc, x, z, Math.max(s0, s1)); return pc; }
const follow = (pc, pos) => { flatten(pc); VX.follow(pc, pos); slope(pc, pos.x, pos.z, Math.max(pc.o.sx0, pc.o.sx1)); return pc; };
const billboard = (pc, roll, spin) => { flatten(pc); return VX.billboard(pc, roll, spin); };
const rnd = (a = 1) => (Math.random() - .5) * 2 * a;
// c the element's colour (registry.js EL_LOOK), hot its light, deep its shade (the silhouette), scar what it leaves on the ground
export const EL = {
  neutral: { c: '#f4e6c0', hot: '#ffffff', deep: '#6a5640', scar: '#3a2e20' },
  fire: { c: '#ff7a2a', hot: '#ffe27a', deep: '#b8301a', scar: '#2a1612' },
  water: { c: '#3ac8c8', hot: '#e8fbff', deep: '#1a6a9a', scar: '#2a80a8' },
  earth: { c: '#b08a4a', hot: '#f0dca0', deep: '#5a4226', scar: '#30241a' },
  wind: { c: '#a8e8d8', hot: '#ffffff', deep: '#4a9a8a', scar: '#8ad0c0' },
  lightning: { c: '#8a8aff', hot: '#fff6c0', deep: '#4034b0', scar: '#1e1830' },
  light: { c: '#ffe07a', hot: '#fffbe8', deep: '#d89428', scar: '#e0a838' },
  dark: { c: '#9a5ad8', hot: '#e6c8ff', deep: '#3a1c6a', scar: '#1c0f33' },
};
const E_ = (s) => EL[s.el] || EL.neutral;
// the particles of each element: a the secondary motion that names it, b the quick sparks of an impact (option records made once)
const PT = {
  neutral: { a: { colors: ['#fff6dc', '#e0c890', '#ffffff'], speed: 3.2, life: .45, gravity: 7, size: .12, spread: .6 }, b: { colors: ['#d8c8a0', '#b8a888'], speed: 1.4, life: .8, gravity: -.4, size: .2, spread: 1 } },
  fire: { a: { colors: ['#ff7a2a', '#ffd27a', '#ff4a1a', '#ffe9a0'], speed: 1.8, life: 1.1, gravity: -3.2, size: .13, spread: 1, up: 1.3 }, b: { colors: ['#ffe27a', '#ffffff', '#ff9a3a'], speed: 6, life: .35, gravity: 8, size: .1, spread: .4 } },
  water: { a: { colors: ['#bfeaff', '#ffffff', '#3ac8c8', '#8adcf0'], speed: 4.6, life: .7, gravity: 13, size: .13, spread: .8, up: 1.5 }, b: { colors: ['#e8fbff', '#8adcf0'], speed: 2.2, life: .5, gravity: 6, size: .09, spread: 1.2 } },
  earth: { a: { colors: ['#c8ac78', '#e0d0a8', '#a08a60'], speed: 1.3, life: 1.1, gravity: -.5, size: .24, spread: 1.2, up: .6 }, b: { colors: ['#8a6a44', '#5a4226', '#c8ac78'], speed: 5, life: .55, gravity: 14, size: .14, spread: .6, up: 1.4 } },
  wind: { a: { colors: ['#ffffff', '#d8fff4', '#a8e8d8'], speed: 5.5, life: .4, gravity: 0, size: .09, spread: 1, up: .3 }, b: { colors: ['#ffffff', '#e8fff8'], speed: 1.2, life: 1.2, gravity: 1.2, size: .11, spread: 1.4, up: 1.6 } },
  lightning: { a: { colors: ['#fff6c0', '#ffffff', '#bfe6ff', '#8a8aff'], speed: 7.5, life: .28, gravity: 4, size: .1, spread: .5 }, b: { colors: ['#bfe6ff', '#8a8aff'], speed: 2, life: .5, gravity: -1, size: .08, spread: 1.2 } },
  light: { a: { colors: ['#ffe9a0', '#ffffff', '#ffd24a'], speed: 1.1, life: 1.3, gravity: -1.6, size: .12, spread: 1.4, up: 1 }, b: { colors: ['#ffffff', '#fff2b0'], speed: 5, life: .35, gravity: 2, size: .09, spread: .4 } },
  dark: { a: { colors: ['#6a3fb0', '#3a2060', '#9a5ad8'], speed: .9, life: 1.5, gravity: -.7, size: .26, spread: 1.3, up: .8 }, b: { colors: ['#ffffff', '#e6c8ff', '#b48cff'], speed: 1.6, life: .9, gravity: -.3, size: .07, spread: 1.6 } },
};
// n particles of an element's kind (a / b) round a point
function motes(el, kind, x, y, z, n, spread) {
  const g = VX.game(), o = (PT[el] || PT.neutral)[kind]; if (!g?.fx || n <= 0) return;
  const s0 = o.spread; if (spread) o.spread = spread; g.fx.spawn(_v.set(x, y, z), n, o); o.spread = s0;
}
// the weapon trail's look per element (fx.js trail: the band on her blade's real path)
const LOOK = {}; for (const k in EL) LOOK[k] = { wide: EL[k].c, edge: EL[k].hot, scale: 1, life: 1.5 };
const TRAIL = !(typeof location !== 'undefined' && /[?&]cptrail=0\b/.test(location.search)); // (?cptrail=0: no blade trail on a cast, to compare draws)
export function swing(p, s, combo = 0) { if (!TRAIL) return; try { VX.game()?.cfx?.trail?.(_v.set(p.pos.x, p.pos.y, p.pos.z), combo, LOOK[s.el] || LOOK.neutral, null); } catch { /* cosmetic */ } }

// ---------------------------------------------------------------- shared building blocks
// a shock on the ground: a wide band in the element's colour, its bright leading rim, a quick pale flash under it
function shock(x, y, z, r, E, life = .45, op = .9) {
  const w = put('wave', x, y + .06, z, life, E.c, r * .22, r, op * .85); w.o.ease = EASE.out3; order(w, 0);
  const h = put('ring', x, y + .09, z, life * .85, E.hot, r * .18, r * 1.03, op); h.o.ease = EASE.out3; h.o.fo = .3;
  return w;
}
function flashDisc(x, y, z, r, color, life = .16, op = .4) { const d = put('disc', x, y + .1, z, life, color, r * .5, r, op); d.o.fo = 0; order(d, 0); return d; }
// a cut's blade of light opening toward `a`: the deep body, the colour, the hot edge (grown from r0 to r1)
function slash(x, y, z, a, r0, r1, E, life = .42, geo = 'wide', op = .95) {
  if (!fxLow()) { const d = put('crescent', x, y - .04, z, life * 1.3, E.deep, r0 * .8, r1 * .9, op * .6); variant(d, geo); d.o.ry = a; d.o.ease = EASE.out; order(d, 0); delay(d, .04); } // (its follow-through, a breath behind)
  const b = put('crescent', x, y, z, life, E.c, r0, r1, op); variant(b, geo); b.o.ry = a; b.o.ease = EASE.out3; b.o.fo = .6; lift(b, .12);
  return b;
}
// a column: the coloured body thinning out, a hot core, a ground flash
function pillar(x, y, z, h, w, E, life = .4, op = .7) {
  w *= .5; h = Math.min(h, 7.5); // (kept slim and short: from the high camera a column covers what stands behind it)
  const b = put('beam', x, y, z, life, E.c, w, w * .15, op); b.o.sy0 = b.o.sy1 = h; b.o.fo = .2;
  const c = put('beam', x, y, z, life * .7, E.hot, w * .42, .03, Math.min(1, op + .25)); c.o.sy0 = c.o.sy1 = h; c.o.fo = .2; order(c, 2);
  return b;
}
// a rock / root / fang breaking out of the ground: up with an overshoot, held, then down (lean: tilt away from the vertical toward a)
function spike(x, y, z, h, w, color, hold = .7, dly = 0, a = 0, lean = 0) {
  h *= 1.35; w *= 1.5;
  const up = put('spike', x, y - .05, z, .16, color, w, w, 1); sizes(up, w, .05, w, w, h, w); up.o.ease = EASE.back; up.o.fo = 1; up.o.ry = a; up.o.rx = lean; delay(up, dly);
  const st = put('spike', x, y - .05, z, hold, color, w, w, 1); sizes(st, w, h, w, w * .8, h * .25, w * .8); st.o.ease = EASE.in; st.o.fo = .75; st.o.ry = a; st.o.rx = lean; delay(st, dly + .16);
  return st;
}
// chunks thrown up and out, tumbling, landing
function debris(x, y, z, n, color, power = 4, size = .22) {
  if (fxLow()) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = power * (.5 + Math.random() * .6), s = size * (.6 + Math.random() * .8);
    const c = put('shard', x + Math.sin(a) * .3, y + .3, z + Math.cos(a) * .3, .75 + Math.random() * .3, color, s, s * .7, 1); fly(c, Math.sin(a) * sp, power * (1 + Math.random() * .6), Math.cos(a) * sp, 16, 0, y + .06); c.o.spin = 8 + Math.random() * 6; c.o.rx = Math.random() * 3; c.o.fo = .7; }
}
// a lance of light from a to b: the body and its hot core (an octahedron stretched along the way)
function lance(ax, ay, az, bx, by, bz, w, E, life = .34, op = .95) {
  w *= 1.9;
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || .01, a = Math.atan2(dx, dz), mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
  const b = put('shard', mx, my, mz, life, E.c, w, w, op); sizes(b, w, w, L * .5, w * .35, w * .35, L * 1.12); b.o.ry = a; b.o.ease = EASE.out3; b.o.fo = .45;
  const c = put('shard', mx, my, mz, life * .8, E.hot, w, w, 1); sizes(c, w * .45, w * .45, L * .5, w * .1, w * .1, L * 1.16); c.o.ry = a; c.o.ease = EASE.out3; c.o.fo = .45; order(c, 2);
  return b;
}
// a star of light facing the camera (a glint, a lens bloom's heart): rays and a small hot disc
function glint(x, y, z, r, E, life = .3, op = .95) {
  const s = put('rays', x, y, z, life, E.hot, r * .25, r, op); billboard(s, Math.random() * 3, 2.5); s.o.ease = EASE.out3; s.o.fo = .4; order(s, 2);
  const d = put('disc', x, y, z, life * .8, E.c, r * .1, r * .32, op * .8); billboard(d); d.o.fo = .3; order(d, 1);
  return s;
}
// a forked bolt from the sky onto a point: the column's flash, the bolt (flickering), a second bolt a breath later, the ground's answer
function bolt(x, y, z, E, big = 1) {
  const h = 9 * big;
  const c = put('beam', x, y, z, .2, E.hot, .5 * big, .04, .85); c.o.sy0 = c.o.sy1 = h; c.o.fo = 0;
  VX.zig(x, y, z, h, 2.2 * big, E.hot, .26); const z2 = VX.zig(x + rnd(.25), y, z + rnd(.25), h, 2.6 * big, E.c, .3, .9); order(z2, 1);
  if (!fxLow()) delay(VX.zig(x + rnd(.3), y, z + rnd(.3), h * .8, 1.8 * big, E.c, .16, .7), .3); // (the after-flicker)
  flashDisc(x, y, z, 2.6 * big, E.hot, .14, .45); shock(x, y, z, 2.2 * big, E, .4);
  motes('lightning', 'a', x, y + .4, z, 10, .5); scar('lightning', x, y, z, 1.5 * big, 2.2);
}
// what stays on the ground and fades (each element its own)
function scar(el, x, y, z, r, life = 2.2) {
  const E = EL[el] || EL.neutral, low = fxLow();
  if (el === 'fire' || el === 'lightning') {
    const d = put('disc', x, y + .09, z, life, E.scar, r * .9, r, .45); d.o.fo = .5; order(d, 0); lift(d, -.3);
    const c = put('crack', x, y + .05, z, life, el === 'fire' ? '#ff8a2a' : '#c8c8ff', r * 1.05, r * 1.1, .95); cool(c, E.scar); lift(c, .75, -.1); c.o.ry = Math.random() * 6; c.o.fo = .6; order(c, 0);
    if (!low) motes(el, el === 'fire' ? 'a' : 'b', x, y + .2, z, el === 'fire' ? 9 : 5, r * 1.3);
  } else if (el === 'water') {
    const d = put('disc', x, y + .09, z, life * .8, E.scar, r * .7, r * 1.05, .4); d.o.fo = .3; order(d, 0);
    for (let i = 0; i < (low ? 1 : 3); i++) { const k = put('ring', x, y + .05, z, .8, E.hot, r * .2, r * 1.15, .7); k.o.fo = .2; delay(k, .12 + i * .28); order(k, 0); }
    motes('water', 'b', x, y + .3, z, 6, r * 1.2);
  } else if (el === 'earth' || el === 'neutral') {
    const d = put('disc', x, y + .09, z, life, E.scar, r * .5, r * .85, .3); d.o.ease = EASE.out3; d.o.fo = .4; order(d, 0);
    const c = put('crack', x, y + .05, z, life, E.scar, r * .6, r * 1.25, .95); c.o.ease = EASE.out3; c.o.ry = Math.random() * 6; c.o.fo = .55; order(c, 0); variant(c, 1);
    motes(el, el === 'earth' ? 'a' : 'b', x, y + .3, z, low ? 4 : 9, r * 1.4);
  } else if (el === 'wind') {
    const s = put('swirl', x, y + .08, z, life * .45, E.hot, r * .6, r * 1.3, .5); s.o.spin = 7; s.o.fo = .1; order(s, 0);
    motes('wind', 'b', x, y + .8, z, low ? 3 : 7, r * 1.4);
  } else if (el === 'light') {
    const k = put('ring', x, y + .05, z, life * .7, E.c, r, r * 1.08, .8); k.o.fo = .3; order(k, 0);
    const s = put('rays', x, y + .06, z, life * .7, E.hot, r * .9, r * 1.25, .55); s.o.spin = .8; s.o.fo = .2; order(s, 0);
    motes('light', 'a', x, y + .3, z, low ? 5 : 12, r * 1.5);
  } else { // dark: a pool that closes inward, slow smoke, pale specks
    const d = put('disc', x, y + .09, z, life, E.scar, r * 1.15, r * .25, .65); d.o.ease = EASE.in; d.o.fo = .6; order(d, 0); lift(d, -.2);
    const k = put('ring', x, y + .05, z, life * .6, E.c, r * 1.3, r * .2, .8); k.o.ease = EASE.in; k.o.fi = .3; k.o.fo = .7; order(k, 0);
    motes('dark', 'a', x, y + .4, z, low ? 4 : 9, r * 1.2); motes('dark', 'b', x, y + .9, z, low ? 3 : 7, r * 1.5);
  }
}
// an impact's secondary burst in the element's own motion
function burst(el, x, y, z, n = 10, spread = .8) {
  const low = fxLow(); motes(el, 'a', x, y, z, low ? Math.ceil(n / 2) : n, spread);
  if (el === 'earth') debris(x, y - .6, z, low ? 2 : 4, EL.earth.deep, 3.6);
  else if (el === 'fire' || el === 'light' || el === 'lightning') motes(el, 'b', x, y, z, Math.ceil(n * .5), spread * .5);
  else if (el === 'dark') motes(el, 'b', x, y + .4, z, Math.ceil(n * .5), spread * 1.4);
}

// ---------------------------------------------------------------- ANTICIPATION
// the gather before the release: T the seconds until the cast's first blow (runtime.js passes the engine's own number)
export function castStart(s, p, T, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, ult = s.role === 'ULTIMATE';
  if (s.role === 'BUFF' || s.role === 'MOBILITY') { const g = put('rays', 0, 0, 0, .22, E.hot, .1, .6, .95); onBlade(g); billboard(g, 0, 4); order(g, 2); return; }
  // rings closing in on her, a glint growing on the blade, a low glow under her feet
  const R0 = ult ? Math.min(6, s.range * .6) : 2.1, n = ult ? 3 : fxLow() ? 1 : 2;
  for (let i = 0; i < n; i++) { const k = put('ring', 0, .07, 0, T * (ult ? .55 : .8), i % 2 ? E.hot : E.c, R0 * (1 - i * .12), .35, .9); follow(k, p.pos); k.o.ease = EASE.in; k.o.fi = .35; k.o.fo = .85; delay(k, i * T * (ult ? .22 : .16)); order(k, 0); }
  const g = put('rays', 0, 0, 0, T + .1, E.hot, .12, ult ? 1.5 : .85, .95); onBlade(g); billboard(g, 0, 3.5); g.o.ease = EASE.in; g.o.fo = .8; order(g, 2);
  const d = put('disc', 0, .04, 0, T + .05, E.c, .4, ult ? 2.2 : 1.3, .3); follow(d, p.pos); d.o.fi = .5; d.o.fo = .8; order(d, 0);
  if (ult) { // the build-up of an ultimate: the ground's star turning under her, a column climbing off the blade, the element rising round her
    const st = put('rays', 0, .06, 0, T + .2, E.c, .8, 3.4 + tier * .2, .6); follow(st, p.pos); st.o.spin = 2.2; st.o.fi = .4; st.o.fo = .85; order(st, 0);
    const b = put('beam', 0, 0, 0, T + .12, E.hot, .16, .5, .6); follow(b, p.pos); sizes(b, .12, 1, .12, .5, 12, .5); b.o.ease = EASE.in; b.o.fi = .3; b.o.fo = .85;
    motes(s.el, 'a', x, y + .6, z, 14, 2.6); if (!fxLow()) motes(s.el, 'b', x, y + 1, z, 8, 2);
    VX.game().shake?.(.07);
  } else if (!fxLow()) motes(s.el, s.el === 'fire' || s.el === 'light' || s.el === 'dark' ? 'a' : 'b', x, y + .5, z, 4, 1.4);
}

// ---------------------------------------------------------------- MOBILITY: the dash and its end
let wakeS = null, wakeN = 0;
function wake(p) { // along her way (every ~.055 s while the speed lines live): a chevron behind her, and every other beat the element's mark
  const s = wakeS; if (!s) return; const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing, n = wakeN++;
  const c = put('crescent', x, y + .5, z, .4, n % 2 ? E.hot : E.c, 1.8, 1.1, .95); variant(c, 'narrow'); c.o.ry = a; c.o.fo = .4;
  if (n % 2 || fxLow()) return;
  const sd = n % 4 ? 1 : -1, sx = Math.cos(a) * sd * .55, sz = -Math.sin(a) * sd * .55;
  switch (s.el) {
    case 'fire': { const d = put('disc', x, y + .04, z, 1.3, E.scar, .35, .6, .5); d.o.fo = .4; order(d, 0); lift(d, -.3); motes('fire', 'a', x, y + .3, z, 3, .5); break; }
    case 'water': { const d = put('disc', x, y + .04, z, .9, E.scar, .4, .9, .4); d.o.fo = .2; order(d, 0); motes('water', 'a', x, y + .2, z, 3, .4); break; }
    case 'earth': spike(x + sx, y, z + sz, .7 + Math.random() * .4, .4, E.deep, .55, 0, a, .25); motes('earth', 'a', x, y + .2, z, 2, .6); break;
    case 'wind': { const h = put('ring', x, y + 1, z, .32, E.hot, .5, 1.25, .8); flatten(h); h.o.rx = PI / 2; h.o.ry = a; h.o.fo = 0; break; }
    case 'lightning': VX.zig(x + sx, y, z + sz, 1.8 + Math.random(), .9, n % 4 ? E.hot : E.c, .16); motes('lightning', 'a', x + sx, y + .3, z + sz, 3, .3); break;
    case 'light': glint(x, y + 1, z, .7, E, .26); motes('light', 'a', x, y + .5, z, 2, .5); break;
    case 'dark': { const d = put('disc', x, y + .04, z, 1.1, E.scar, .85, .3, .6); d.o.ease = EASE.in; d.o.fo = .5; order(d, 0); motes('dark', 'a', x, y + .5, z, 2, .5); break; }
    default: motes('neutral', 'b', x, y + .2, z, 2, .5);
  }
}
export function dash(s, p, life, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing;
  wakeS = s; wakeN = 0;
  // the push-off: a shock and dust at her heels, a hoop she leaves through
  shock(x, y, z, 1.7, E, .3); motes(s.el === 'neutral' ? 'neutral' : s.el, 'b', x, y + .2, z, 6, .8);
  const h = put('ring', x, y + 1, z, .3, E.hot, .4, 1.5, .85); flatten(h); h.o.rx = PI / 2; h.o.ry = a; h.o.fo = 0;
  // the speed lines off her shoulders (the first carries the wake), two longer ones in the element's colour
  VX.speedLine(p, -1, life, E.hot, 1.6, .06, wake); VX.speedLine(p, 1, life, E.hot, 1.6, .06);
  if (!fxLow()) { const l = VX.speedLine(p, -1.9, life * .9, E.c, 2.4, .05); l.o.y = -.3; const r = VX.speedLine(p, 1.9, life * .9, E.c, 2.4, .05); r.o.y = -.45; }
}
export function dashEnd(s, p, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing; wakeS = null;
  shock(x, y, z, 1.7 + tier * .3, E, .38); slash(x, y + .9, z, a, .8, 2.2, E, .26, 'wide', .9);
  burst(s.el, x + Math.sin(a) * .8, y + .5, z + Math.cos(a) * .8, 8, .7);
  if (s.el !== 'neutral' && s.el !== 'wind') scar(s.el, x, y, z, .9, 1.4);
}

// ---------------------------------------------------------------- BUFF: what wraps her
export function buff(s, p, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, T = Math.min(1.4, s.dur || 1), low = fxLow();
  shock(x, y, z, 2.2 + tier * .4, E, .5); flashDisc(x, y, z, 1.8, E.hot, .18, .35);
  switch (s.shape) {
    case 'shield': { // a ward that pops out round her and holds, its rim on the ground, the element rising off it
      const d = put('dome', 0, 0, 0, T, E.c, .3, 1.35, .55); follow(d, p.pos); d.o.ease = EASE.back; d.o.fo = .55; d.o.spin = 1.2;
      const k = put('ring', 0, .08, 0, T, E.hot, .4, 1.4, .9); follow(k, p.pos); k.o.ease = EASE.back; k.o.fo = .6; order(k, 0);
      if (!low) for (let i = 0; i < 3; i++) { const a = i * 2.09, sh = put('shard', Math.sin(a) * 1.3, 1.1, Math.cos(a) * 1.3, T * .8, E.hot, .1, .34, .95); sh.o.fol = p.pos; sizes(sh, .05, .1, .05, .26, .6, .08); sh.o.ry = a; sh.o.ease = EASE.back; sh.o.fo = .6; delay(sh, .05 + i * .06); }
      motes(s.el, 'a', x, y + .5, z, 8, 1.8); break; }
    case 'ring': { // an echo: three rings leaving one after another, a soft column
      for (let i = 0; i < 3; i++) { const k = put('wave', 0, .07 + i * .01, 0, .7, i === 1 ? E.hot : E.c, .3, 2.6 + i * .5, .7); follow(k, p.pos); k.o.ease = EASE.out; k.o.fo = .2; delay(k, i * .16); order(k, 0); }
      pillar(x, y, z, 6, 1, E, Math.min(1.2, s.dur + .3), .4); motes(s.el, 'a', x, y + 1, z, 6, 1.4); break; }
    case 'dome': { // a boundary drawn round her: the line on the ground, the dome's flash, the dark rising along it
      const r = s.range || 5, d = put('dome', x, y, z, .55, E.c, r * .3, r, .4); d.o.ease = EASE.out3; d.o.fo = .15;
      const k = put('ring', x, y + .08, z, T + .4, E.hot, r * .96, r, .9); k.o.fi = .1; k.o.fo = .6; order(k, 0);
      const k2 = put('ring', x, y + .07, z, .6, E.c, r * 1.25, r, .8); k2.o.ease = EASE.in; k2.o.fi = .3; order(k2, 0);
      if (!low) for (let i = 0; i < 8; i++) { const a = i * PI / 4; motes(s.el, i % 2 ? 'a' : 'b', x + Math.sin(a) * r, y + .4, z + Math.cos(a) * r, 2, .5); }
      break; }
    case 'knot': { // an oath's loop: two rings crossed round her, turning; a column; gold rising
      for (const sgn of [-1, 1]) { const k = put('ring', 0, 1.1, 0, T, sgn < 0 ? E.hot : E.c, .4, 1.25, .95); follow(k, p.pos); k.o.y = 1.1; k.o.rx = PI / 2 + sgn * .5; k.o.ry = sgn; k.o.spin = 3.5 * sgn; k.o.ease = EASE.back; k.o.fo = .6; }
      pillar(x, y, z, 6, 1.1, E, Math.min(1.5, s.dur + .3), .4); glint(x, y + 2.3, z, 1.1, E, .5); motes(s.el, 'a', x, y + .6, z, 10, 1.6); break; }
    case 'halo': { // a halo over her head, a mantle rising off her (fire) / sparks and small bolts round her (lightning)
      const k = put('ring', 0, 2.25, 0, T, E.hot, .15, .6, 1); follow(k, p.pos); k.o.y = 2.25; k.o.ease = EASE.back; k.o.fo = .65; order(k, 2);
      const k2 = put('wave', 0, 2.2, 0, T, E.c, .15, .78, .7); follow(k2, p.pos); k2.o.y = 2.2; k2.o.ease = EASE.back; k2.o.fo = .65;
      const d = put('dome', 0, 0, 0, T * .7, E.c, .5, 1.15, .35); follow(d, p.pos); sizes(d, .5, .4, .5, 1.1, 2.3, 1.1); d.o.ease = EASE.out3; d.o.fo = .3;
      if (s.el === 'lightning' && !low) for (let i = 0; i < 3; i++) delay(VX.zig(x + rnd(1.1), y, z + rnd(1.1), 2.4, 1, i % 2 ? E.hot : E.c, .16), i * .14);
      motes(s.el, 'a', x, y + .6, z, 12, 1.5); break; }
    case 'fountain': { // a spring: the column, the water thrown up and falling back, its ripples
      pillar(x, y, z, 5.5, 1.1, E, Math.min(1.5, s.dur + .3), .5);
      motes('water', 'a', x, y + .8, z, low ? 8 : 18, .8); scar(s.el === 'light' ? 'light' : 'water', x, y, z, 1.8, 1.8); break; }
    case 'wings': { // two wings of air opening behind her, feathers of light coming down
      for (const sgn of [-1, 1]) { const w = put('crescent', 0, 1.25, 0, T * .8, sgn < 0 ? E.hot : E.c, .3, 1.7, .9); follow(w, p.pos); w.o.y = 1.25; w.o.rx = -PI / 2 + .35; w.o.ry = p.facing + PI + sgn * 1.05; w.o.ease = EASE.back; w.o.fo = .5;
        if (!low) { const w2 = put('crescent', 0, 1.0, 0, T * .7, E.c, .2, 1.25, .7); follow(w2, p.pos); w2.o.y = 1; w2.o.rx = -PI / 2 + .7; w2.o.ry = p.facing + PI + sgn * 1.3; w2.o.ease = EASE.back; w2.o.fo = .5; delay(w2, .07); } }
      motes('wind', 'b', x, y + 2.2, z, low ? 5 : 12, 2); motes('wind', 'a', x, y + 1, z, 6, 1.2); break; }
    default: { const k = put('ring', 0, 1, 0, Math.min(1.2, s.dur || 1), E.c, .5, 1.1, .6); follow(k, p.pos); k.o.y = 1; billboard(k); motes(s.el, 'a', x, y + .6, z, 6, 1.2); }
  }
}

// ---------------------------------------------------------------- UTILITY: fields
// Labyrinth Thread: a taut line along her facing, pegs at its ends, the ground broken under it
export function thread(s, o, y, a, len, T) {
  if (!VX.game()?.scene) return;
  const E = E_(s), fx = Math.sin(a), fz = Math.cos(a), ex = o.x + fx * len, ez = o.z + fz * len;
  const l = VX.streak(o.x, y + .35, o.z, ex, y + .35, ez, E.hot, .07, T, .95); l.o.fi = .04; l.o.fo = .85; order(l, 2);
  const l2 = VX.streak(o.x, y + .35, o.z, ex, y + .35, ez, E.deep, .16, T, .6); l2.o.fi = .04; l2.o.fo = .85;
  for (let i = 0; i <= 4; i++) { const px = o.x + fx * len * i / 4, pz = o.z + fz * len * i / 4;
    spike(px, y, pz, i % 4 ? .5 : .95, i % 4 ? .22 : .34, E.c, T - .2 - i * .05, i * .05);
    const k = put('ring', px, y + .06, pz, T, E.c, .2, .7, .8); k.o.fo = .1; order(k, 0); }
  const c = put('crack', o.x + fx * len / 2, y + .05, o.z + fz * len / 2, T, E.scar, 1, 1, .8); sizes(c, 1.1, 1, len * .3, 1.3, 1, len * .56); c.o.ry = a; c.o.ease = EASE.out3; c.o.fo = .7; order(c, 0);
  motes('earth', 'a', o.x + fx * len / 2, y + .3, o.z + fz * len / 2, 8, len * .6);
}
// a field opens at c (radius r) for T seconds
export function fieldOpen(s, c, y, r, T, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = c.x, z = c.z, low = fxLow();
  const edge = put('ring', x, y + .07, z, T, E.c, r * .25, r, .75); edge.o.ease = EASE.out3; edge.o.fo = .8; order(edge, 0); edge.life = T; edge.o.sx1 = edge.o.sz1 = r; // (out fast, then held)
  const eg = put('ring', x, y + .07, z, .45, E.hot, r * .2, r * 1.02, .9); eg.o.ease = EASE.out3; order(eg, 0);
  flashDisc(x, y, z, r, E.hot, .2, .35);
  switch (s.shape) {
    case 'vortex': { // the field turns: two layers of spiral arms against each other, the floor tinted
      const d = put('disc', x, y + .09, z, T, s.el === 'dark' ? E.scar : E.deep, r * .3, r * .95, .32); d.o.ease = EASE.out3; d.o.fi = .06; d.o.fo = .8; order(d, 0);
      const a = put('swirl', x, y + .1, z, T, E.c, r * .3, r, .8); a.o.spin = s.el === 'dark' ? -2.2 : -4.2; a.o.ease = EASE.out3; a.o.fi = .05; a.o.fo = .8;
      if (!low) { const b = put('swirl', x, y + .16, z, T, E.hot, r * .2, r * .6, .7); b.o.spin = s.el === 'dark' ? -4 : -7.5; b.o.ease = EASE.out3; b.o.fi = .05; b.o.fo = .8; order(b, 2); }
      break; }
    case 'roots': { // roots break the ground inside the ring
      const k = put('crack', x, y + .05, z, T, E.scar, r * .4, r, .85); k.o.ease = EASE.out3; k.o.fo = .8; order(k, 0);
      for (let i = 0; i < (low ? 3 : 6); i++) { const a = i * 1.05 + rnd(.3), d = r * (.35 + Math.random() * .5); spike(x + Math.sin(a) * d, y, z + Math.cos(a) * d, .9 + Math.random() * .7, .3, i % 2 ? '#6a7a3a' : E.deep, T * .5, i * .05, a, .3); }
      break; }
    case 'cage': { // a cage of light: posts on the ring holding for the field's life, a bolt to open it
      for (let i = 0; i < 6; i++) { const a = i * PI / 3, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
        const b = put('streak', px, y + 1.5, pz, T, i % 2 ? E.hot : E.c, .09, .09, .9); sizes(b, .09, .1, .09, .09, 3, .09); b.o.ease = EASE.out3; b.o.fi = .03; b.o.fo = .85; b.o.flick = 1; }
      const top = put('ring', x, y + 3, z, T, E.c, r * .25, r, .6); top.o.ease = EASE.out3; top.o.fo = .8;
      bolt(x, y, z, E, .8); break; }
    case 'fountain': { // a chorus of light: a soft column and the ground's star turning for the field's life
      const b = put('beam', x, y, z, T, E.c, .9, .5, .3); b.o.sy0 = b.o.sy1 = 7; b.o.fi = .08; b.o.fo = .75;
      const st = put('rays', x, y + .06, z, T, E.hot, r * .4, r * 1.05, .5); st.o.spin = .7; st.o.ease = EASE.out3; st.o.fi = .05; st.o.fo = .8; order(st, 0);
      break; }
    case 'mirror': { // a pane of light standing where it was cut
      const m = put('shard', x, y + 1.2, z, T, E.hot, .2, 1, .7); sizes(m, .1, .2, .02, 1.5, 2.4, .05); m.o.ease = EASE.back; m.o.spin = 1.2; m.o.fi = .04; m.o.fo = .8;
      { const m2 = put('shard', x, y + 1.2, z, T, E.deep, .2, 1, .6); sizes(m2, .1, .2, .02, 1.8, 2.8, .04); m2.o.ease = EASE.back; m2.o.spin = 1.2; m2.o.fi = .04; m2.o.fo = .8; order(m2, 0); }
      glint(x, y + 1.3, z, 1.4, E, .45); break; }
    default: break;
  }
  burst(s.el, x, y + .4, z, 8, r * .6);
}
// one tick of a field (i of n)
export function fieldTick(s, c, y, r, i, n, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = c.x, z = c.z, low = fxLow(), last = i === n - 1;
  if (s.shape === 'vortex') { // the pull: a ring closing on the middle, the element drawn up at its heart
    const k = put('wave', x, y + .08, z, .42, E.hot, r, r * .15, .7); k.o.ease = EASE.in; k.o.fi = .3; k.o.fo = .8; order(k, 0);
    motes(s.el, 'a', x, y + .4, z, low ? 4 : 8, r * .7); if (s.el === 'water') motes('water', 'b', x, y + .3, z, 5, r);
  } else if (s.shape === 'roots') {
    for (let j = 0; j < (low ? 1 : 3); j++) { const a = Math.random() * 6.28, d = r * Math.random() * .85; spike(x + Math.sin(a) * d, y, z + Math.cos(a) * d, 1 + Math.random() * .8, .32, j % 2 ? '#6a7a3a' : E.deep, .7, j * .06, a, .3); }
    shock(x, y, z, r, E, .4, .6); motes('earth', 'a', x, y + .3, z, 5, r);
  } else if (s.shape === 'cage') {
    const a = Math.random() * 6.28, d = r * Math.random() * .7; VX.zig(x + Math.sin(a) * d, y, z + Math.cos(a) * d, 3.2, 1.5, E.hot, .2); if (!low) VX.zig(x - Math.sin(a) * d, y, z - Math.cos(a) * d, 3.2, 1.5, E.c, .22);
    shock(x, y, z, r, E, .35, .6); motes('lightning', 'a', x, y + .5, z, 8, r * .8);
  } else if (s.shape === 'fountain') {
    pillar(x, y, z, 7, 1.3, E, .45, .5); shock(x, y, z, r, E, .45, .7); motes('light', 'a', x, y + .5, z, low ? 5 : 10, r);
  } else { shock(x, y, z, r, E, .4, .7); motes(s.el, 'a', x, y + .4, z, 6, r * .7); }
  if (last) scar(s.el, x, y, z, r * .6, 1.8);
}

// ---------------------------------------------------------------- AOE and ULTIMATE: one tick (i of n)
// pos: her place at the tick, a: her facing, pt: the aimed point (anvil), list: the foes this tick struck
export function aoe(s, i, n, pos, y, a, pt, list, tier, p) {
  const g = VX.game(); if (!g?.scene) return;
  const E = E_(s), fx = Math.sin(a), fz = Math.cos(a), R = s.range, last = i === n - 1, low = fxLow(), x = pos.x, z = pos.z;
  switch (s.shape) {
    case 'arc': { // a cut across: the blade of light sweeping out to its reach, a faint fan under it, the element thrown off its edge
      const da = n > 1 ? (i - (n - 1) / 2) * .34 : 0, r1 = R * (n > 1 ? .8 + .2 * (i + 1) / n : 1);
      slash(x, y + .7, z, a + da, r1 * .3, r1, E, .44 + (last ? .1 : 0));
      for (const k of [-.7, 0, .7]) burst(s.el, x + Math.sin(a + da + k) * r1 * .85, y + .6, z + Math.cos(a + da + k) * r1 * .85, low ? 3 : 5, .6);
      if (last) scar(s.el, x + fx * R * .6, y, z + fz * R * .6, R * .32, 2);
      break; }
    case 'wave': { // a crest that runs out from her, a second one behind it, water thrown up along the front, the wet ground after
      const dir = i % 2 ? -1 : 1, L = .46;
      const b = slash(x + fx * .2, y + .45, z + fz * .2, a, R * .22, R, E, L); b.o.ease = EASE.out;
      const b2 = put('crescent', x, y + .3, z, L, E.hot, R * .1, R * .7, .8); b2.o.ry = a; b2.o.ease = EASE.out; delay(b2, .1); b2.o.fo = .4; // (the foam behind the crest)
      for (const k of [-.8, -.4, 0, .4, .8]) { motes('water', 'a', x + Math.sin(a + k) * R * .8, y + .4, z + Math.cos(a + k) * R * .8, low ? 2 : 4, .7); }
      const d = put('disc', x + fx * R * .55, y + .03, z + fz * R * .55, 1.6, E.scar, R * .2, R * .48, .32); d.o.ease = EASE.out3; d.o.fo = .3; order(d, 0); delay(d, .15);
      if (last) scar('water', x + fx * R * .7 + dir * fz * .5, y, z + fz * R * .7 - dir * fx * .5, R * .28, 1.8);
      break; }
    case 'triple': { // three cuts, each wider and hotter, the last one's ground burning
      const da = [-.45, .45, 0][i % 3], r1 = R * (.72 + .14 * i);
      slash(x, y + .75, z, a + da, r1 * .3, r1, E, .3 + i * .05, i === 2 ? 'wide' : 'narrow');
      if (last) { VX.cone(p, R, 2.1, E.c, .4, .4); for (const k of [-.6, 0, .6]) scar(s.el, x + Math.sin(a + k) * R * .65, y, z + Math.cos(a + k) * R * .65, R * .2, 2.4); }
      burst(s.el, x + Math.sin(a + da) * r1 * .8, y + .6, z + Math.cos(a + da) * r1 * .8, 9, 1);
      break; }
    case 'prism': { // the blade splits a ray: a crystal flashes at its point and three lances fan out, each tick turned a little
      const cx = x + fx * 1.2, cz = z + fz * 1.2, off = (i - 1) * .16;
      const c = put('shard', cx, y + 1.1, cz, .4, E.hot, .2, .7, .9); sizes(c, .2, .3, .2, .8, 1.4, .8); c.o.spin = 9; c.o.ease = EASE.back; c.o.fo = .5; order(c, 2);
      glint(cx, y + 1.1, cz, 1.3, E, .3);
      for (const k of [-.55, 0, .55]) { const b = a + k + off, ex = cx + Math.sin(b) * (R - 1.2), ez = cz + Math.cos(b) * (R - 1.2); lance(cx, y + 1, cz, ex, y + .8, ez, .34, E, .3); motes('light', 'b', ex, y + .8, ez, 3, .5);
        if (last && !low) { const k2 = put('ring', ex, y + .06, ez, 1.2, E.c, .2, 1, .8); order(k2, 0); } }
      VX.cone(p, R, 2.1, E.c, .28, .25); if (last) scar('light', x + fx * R * .6, y, z + fz * R * .6, R * .3, 1.8);
      break; }
    case 'spikes': { // the ground breaks along the cone: a row of rock each tick, further out each time
      const d0 = R * (i + .6) / n, cnt = low ? 2 : 3 + i;
      for (let k = 0; k < cnt; k++) { const b = a + (cnt === 1 ? 0 : (k / (cnt - 1) - .5) * .95), d = d0 * (.85 + Math.random() * .3), px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d;
        spike(px, y, pz, 1.2 + i * .45 + Math.random() * .5, .5 + i * .1, k % 2 ? E.c : E.deep, .75, k * .035, b, .28); if (k % 2 === 0) motes('earth', 'a', px, y + .3, pz, 3, .6); }
      const c = put('crack', x + fx * d0, y + .05, z + fz * d0, 2, E.scar, d0 * .3, d0 * .6 + .6, .85); c.o.ease = EASE.out3; c.o.ry = a; c.o.fo = .6; order(c, 0); variant(c, i % 2);
      debris(x + fx * d0, y, z + fz * d0, 3 + i, E.deep, 4 + i); VX.cone(p, R * (i + 1) / n, 1.1, E.c, .3, .3);
      break; }
    case 'bolt': { // the sky answers: a forked bolt on the first foe struck, smaller ones on the others; with no foe, on the ground ahead
      if (!list.length) { const d = R * (.35 + Math.random() * .4), b = a + rnd(.6); bolt(x + Math.sin(b) * d, y, z + Math.cos(b) * d, E, .8); }
      list.forEach((e, k) => { if (!k) bolt(e.pos.x, e.pos.y, e.pos.z, E, 1); else if (k < 4) { VX.zig(e.pos.x, e.pos.y, e.pos.z, 6, 1.6, k % 2 ? E.hot : E.c, .22); shock(e.pos.x, e.pos.y, e.pos.z, 1.2, E, .3); } });
      break; }
    case 'spiral': { // the water turns round her: arms spinning for the tick's beat, a ring running out, the last tick's splash
      const sw = put('swirl', x, y + .12, z, .95, E.c, R * .25, R, .8); sw.o.spin = -5.5; sw.o.ease = EASE.out; sw.o.fo = .45; follow(sw, p.pos); sw.o.y = .12;
      if (!low) { const s2 = put('swirl', 0, .5, 0, .8, E.hot, R * .2, R * .62, .7); follow(s2, p.pos); s2.o.y = .5; s2.o.spin = -9; s2.o.ease = EASE.out; s2.o.fo = .4; order(s2, 2); }
      shock(x, y, z, R, E, .5, .7);
      for (let k = 0; k < 4; k++) { const b = k * PI / 2 + i; motes('water', 'a', x + Math.sin(b) * R * .7, y + .4, z + Math.cos(b) * R * .7, low ? 2 : 4, .8); }
      if (last) { scar('water', x, y, z, R * .5, 2); pillar(x, y, z, 4, 1.2, E, .4, .5); }
      break; }
    case 'anvil': { // a rune anvil on the ground where she aimed: each tick a hammer of fire falls on it
      if (!pt) break; const gy = g.world?.ground ? g.world.ground(pt.x, pt.z) : y, r = Math.max(3, R * .5);
      if (i === 0) { const T = (s.dur || 3) + .6; // the rune: a ring, a turning star, a glowing floor for the cast's whole life
        const k = put('ring', pt.x, gy + .07, pt.z, T, E.hot, r * .3, r, .85); k.o.ease = EASE.out3; k.o.fo = .85; order(k, 0); k.o.sx1 = k.o.sz1 = r;
        const st = put('rays', pt.x, gy + .06, pt.z, T, E.c, r * .3, r * .95, .55); st.o.spin = .9; st.o.ease = EASE.out3; st.o.fo = .85; order(st, 0);
        const d = put('disc', pt.x, gy + .03, pt.z, T, E.deep, r * .3, r * .9, .3); d.o.ease = EASE.out3; d.o.fo = .8; order(d, 0); }
      pillar(pt.x, gy, pt.z, 9, 1.5 + i * .3, E, .3, .8); flashDisc(pt.x, gy, pt.z, r, E.hot, .16, .45); shock(pt.x, gy, pt.z, r * (.8 + .1 * i), E, .45);
      burst('fire', pt.x, gy + .5, pt.z, 12 + i * 3, 1.2); debris(pt.x, gy, pt.z, 3 + i, '#5a2a1a', 5);
      if (last) scar('fire', pt.x, gy, pt.z, r * .7, 3);
      break; }
    case 'phalanx': { // a rank of spears of stone rises ahead of her and advances with each tick
      const adv = 1.5 + i * 2, cx = x + fx * adv, cz = z + fz * adv, rx = fz, rz = -fx;
      for (let k = -2; k <= 2; k++) { if (low && k % 2) continue; const px = cx + rx * k * .95, pz = cz + rz * k * .95; spike(px, y, pz, 2.3 + (k === 0 ? .5 : 0), .3, k % 2 ? E.c : E.hot, .6, Math.abs(k) * .03, a, .55); }
      shock(cx, y, cz, 2.6, E, .4, .8); motes('earth', 'a', cx, y + .3, cz, 8, 2); debris(cx, y, cz, 3, E.deep, 4);
      const c = put('crack', cx, y + .05, cz, 2, E.scar, 1.2, 2.6, .8); c.o.ease = EASE.out3; c.o.fo = .6; c.o.ry = a; order(c, 0); variant(c, i % 2);
      break; }
    case 'sun': sunTick(s, i, n, x, y, z, list, tier, p, E); break;
    case 'dome': domeTick(s, i, n, x, y, z, list, tier, p, E); break;
    default: { shock(x, y, z, R, E, .55); burst(s.el, x, y + .5, z, 8, R * .5); }
  }
}
// ULTIMATE (The Last Fire, Crown of Daybreak): a sun over her. Tick 0 lights it (the release of the long build-up: the ground's
// star for the whole cast, a dome's flash, a shock to the full reach); every tick a pulse and columns on the foes struck; the last
// one bursts and leaves the ground glowing
function sunTick(s, i, n, x, y, z, list, tier, p, E) {
  const g = VX.game(), R = s.range, last = i === n - 1, low = fxLow(), T = (s.dur || 6) + .8;
  if (i === 0) {
    const st = put('rays', 0, .07, 0, T, E.c, R * .2, R * .5, .45); follow(st, p.pos); st.o.spin = .6; st.o.ease = EASE.out3; st.o.fi = .02; st.o.fo = .85; order(st, 0);
    const k = put('ring', 0, .08, 0, T, E.hot, R * .3, R, .8); follow(k, p.pos); k.o.ease = EASE.out3; k.o.fo = .85; order(k, 0);
    const sun = put('disc', 0, 6, 0, T, E.hot, .4, 1.5, .95); follow(sun, p.pos); sun.o.y = 6; billboard(sun); sun.o.ease = EASE.back; sun.o.fo = .85; order(sun, 2); // the sun itself, over her
    const cor = put('rays', 0, 6, 0, T, E.c, .8, 3.4, .85); follow(cor, p.pos); cor.o.y = 6; billboard(cor, 0, .9); cor.o.ease = EASE.back; cor.o.fo = .85;
    const d = put('dome', x, y, z, .5, E.hot, R * .2, R, .32); d.o.ease = EASE.out3; d.o.fo = .1;
    flashDisc(x, y, z, R * .7, E.hot, .2, .35); pillar(x, y, z, 14, 2.2, E, .5, .8);
    g.shake?.(.3 + tier * .03); g.slowmo?.(.14, .3); g.hitstop?.(.05);
  }
  shock(x, y, z, R * (last ? 1.05 : .55 + .08 * i), E, last ? .7 : .5, last ? 1 : .75);
  list.forEach((e, k) => { if (k < (low ? 2 : 4)) { pillar(e.pos.x, e.pos.y, e.pos.z, 9, .9, E, .35, .75); if (k < 2) scar(s.el, e.pos.x, e.pos.y, e.pos.z, .9, 1.6); } });
  for (let k = 0; k < (low ? 3 : 6); k++) { const b = k * PI / 3 + i * .5, d = R * (.35 + .5 * Math.random()); burst(s.el, x + Math.sin(b) * d, y + .5, z + Math.cos(b) * d, 4, 1.2); }
  if (last) { // the burst and the long afterglow
    pillar(x, y, z, 16, 3, E, .6, .85); glint(x, y + 6, z, 6, E, .6); flashDisc(x, y, z, R * .7, E.hot, .2, .4);
    scar(s.el, x, y, z, R * .3, 3.6); if (!low) for (let k = 0; k < 4; k++) { const b = k * PI / 2 + .6; scar(s.el, x + Math.sin(b) * R * .6, y, z + Math.cos(b) * R * .6, R * .16, 3); }
    g.shake?.(.34 + tier * .03);
  }
}
// ULTIMATE (Eclipse Dominion): a dome of night. Tick 0 raises it (a dome's flash out to the reach, the dark floor and the rim for
// the whole cast, an eclipsed disc over her); every tick a ring closes inward on her (the pull), smoke and pale specks; the last
// one collapses
function domeTick(s, i, n, x, y, z, list, tier, p, E) {
  const g = VX.game(), R = s.range, last = i === n - 1, low = fxLow(), T = (s.dur || 6) + .8;
  if (i === 0) {
    const d = put('dome', x, y, z, .7, E.c, R * .15, R, .38); d.o.ease = EASE.out3; d.o.fo = .25;
    const k = put('ring', 0, .08, 0, T, E.hot, R * .3, R, .85); follow(k, p.pos); k.o.ease = EASE.out3; k.o.fo = .85; order(k, 0);
    const sw = put('swirl', 0, .1, 0, T, E.c, R * .2, R * .5, .45); follow(sw, p.pos); sw.o.spin = 1.1; sw.o.ease = EASE.out3; sw.o.fo = .85; order(sw, 0);
    const moon = put('disc', 0, 6, 0, T, '#120a22', .4, 1.5, .95); follow(moon, p.pos); moon.o.y = 6; billboard(moon); moon.o.ease = EASE.back; moon.o.fo = .85; order(moon, 2); lift(moon, -.4); // the eclipsed sun
    const cor = put('ring', 0, 6, 0, T, E.hot, .45, 1.75, .95); follow(cor, p.pos); cor.o.y = 6; billboard(cor); cor.o.ease = EASE.back; cor.o.fo = .85;
    const ry = put('rays', 0, 6, 0, T, E.c, .8, 3.2, .7); follow(ry, p.pos); ry.o.y = 6; billboard(ry, 0, -.6); ry.o.ease = EASE.back; ry.o.fo = .85; order(ry, 0);
    g.shake?.(.3 + tier * .03); g.slowmo?.(.14, .3); g.hitstop?.(.05);
  }
  const k = put('wave', x, y + .09, z, .6, E.c, R, R * .12, .8); k.o.ease = EASE.in; k.o.fi = .3; k.o.fo = .8; order(k, 0); // the pull
  if (!low) { const k2 = put('ring', x, y + .1, z, .6, E.hot, R * 1.05, R * .1, .8); k2.o.ease = EASE.in; k2.o.fi = .3; k2.o.fo = .8; delay(k2, .08); }
  list.forEach((e, j) => { if (j < (low ? 2 : 4)) { const sp = spike(e.pos.x, e.pos.y, e.pos.z, 1.8, .3, j % 2 ? E.c : E.deep, .5, j * .04); sp.o.fo = .5; scar('dark', e.pos.x, e.pos.y, e.pos.z, .8, 1.4); } });
  for (let j = 0; j < (low ? 3 : 6); j++) { const b = j * PI / 3 + i * .5, d = R * (.3 + .6 * Math.random()); motes('dark', j % 2 ? 'a' : 'b', x + Math.sin(b) * d, y + .6, z + Math.cos(b) * d, 3, 1.2); }
  if (last) {
    const c = put('dome', x, y, z, .55, E.c, R, .3, .4); c.o.ease = EASE.in; c.o.fi = .2; c.o.fo = .7; // the collapse
    pillar(x, y, z, 14, 2.4, E, .55, .8); shock(x, y, z, R, E, .7, 1); scar('dark', x, y, z, R * .3, 3.6); glint(x, y + 6, z, 5, E, .5);
    g.shake?.(.34 + tier * .03);
  }
}

// ---------------------------------------------------------------- BOSS: one blow on one foe (i of n)
export function boss(s, e, i, n, tier, p) {
  const g = VX.game(); if (!g?.scene) return;
  const E = E_(s), x = e.pos.x, y = e.pos.y, z = e.pos.z, last = i === n - 1, low = fxLow(), H = e.T?.height || 1.6, my = y + Math.min(1.4, H * .6);
  const a = Math.atan2(x - p.pos.x, z - p.pos.z), fx = Math.sin(a), fz = Math.cos(a), sx = p.pos.x + fx * .9, sz = p.pos.z + fz * .9, sy = p.pos.y + 1.1;
  shock(x, y, z, 1.3 + tier * .2 + (last ? .5 : 0), E, .32, .8);
  switch (s.shape) {
    case 'mark': { // a cut, and the mark it leaves over the foe: a turning star and two crossed blades
      slash(x - fx * 1.6, my, z - fz * 1.6, a, .6, 2, E, .28, 'narrow');
      const st = put('rays', 0, H + .9, 0, 1.4, E.hot, .2, .9, .95); follow(st, e.pos); st.o.y = H + .9; billboard(st, 0, 2); st.o.ease = EASE.back; st.o.fo = .7;
      for (const sg of [-1, 1]) { const c = put('crescent', x, my, z, .3, sg < 0 ? E.hot : E.c, .4, 1.5, .9); variant(c, 'narrow'); c.o.rx = -PI / 2; c.o.rz = sg * .8; billboard(c, sg * .8 + PI / 2); c.o.ease = EASE.out3; }
      break; }
    case 'fang': { // an overhead chop, then the fangs: two burning teeth closing through the foe
      if (!last) { const c = put('crescent', x, my + .4, z, .3, E.hot, .5, 1.8, .95); variant(c, 'narrow'); billboard(c, PI); c.o.ease = EASE.out3; burst(s.el, x, my, z, 6, .6); }
      else { for (const sg of [-1, 1]) { const rx = fz * sg, rz = -fx * sg; spike(x + rx * 1.1, y, z + rz * 1.1, 2.6, .6, sg < 0 ? E.c : E.hot, .55, 0, Math.atan2(-rx, -rz), .5); }
        flashDisc(x, y, z, 2.4, E.hot); shock(x, y, z, 2.6, E, .45); burst(s.el, x, my, z, 14, 1); debris(x, y, z, 3, '#5a2a1a', 4.5); scar(s.el, x, y, z, 1.4, 2.6); g.shake?.(.16); }
      break; }
    case 'chains': { // ribbons of wind round the foe: each tick another hoop tightens on it and a ribbon whips across
      const k = put('ring', 0, .5 + i * .45, 0, i === 0 ? 4.4 : 1.4, i % 2 ? E.hot : E.c, 2.2, R_(e) + .5, .9); follow(k, e.pos); k.o.y = .5 + (i % 3) * .45; k.o.spin = 5; k.o.ease = EASE.out3; k.o.fo = .8;
      const c = put('crescent', x, my, z, .34, E.hot, .6, 1.9, .9); variant(c, 'full'); c.o.ry = a + i * 1.6; c.o.spin = 14; c.o.ease = EASE.out3;
      motes('wind', 'a', x, my, z, 8, .9); if (last) scar('wind', x, y, z, 1.3, 1.6);
      break; }
    case 'chainbreak': { // a rising cut; the last one shatters the chain: links and splinters thrown wide
      const c = put('crescent', x - fx * .4, y + .2, z - fz * .4, .3, E.hot, .6, 2.2 + i * .3, .95); variant(c, 'narrow'); c.o.rx = -PI / 2 + .2; c.o.ry = a + PI / 2; c.o.ease = EASE.out3; order(c, 2);
      const c2 = put('crescent', x - fx * .4, y + .1, z - fz * .4, .38, E.c, .5, 2.4 + i * .3, .8); variant(c2, 'narrow'); c2.o.rx = -PI / 2 + .2; c2.o.ry = a + PI / 2; c2.o.ease = EASE.out3;
      const links = last ? (low ? 4 : 8) : 2;
      for (let k = 0; k < links; k++) { const b = Math.random() * 6.28, sp = 3 + Math.random() * 3, l = put('ring', x, my, z, .7, k % 2 ? E.hot : '#c8d4d8', .22, .16, 1); fly(l, Math.sin(b) * sp, 3 + Math.random() * 4, Math.cos(b) * sp, 14, 0, y + .1); l.o.rx = Math.random() * 3; l.o.spin = 12; l.o.fo = .7; }
      if (last) { glint(x, my, z, 2.4, E, .35); debris(x, y + .6, z, 4, '#8a9aa0', 5, .16); motes('wind', 'a', x, my, z, 12, 1); scar('wind', x, y, z, 1.5, 1.6); g.shake?.(.14); }
      break; }
    case 'beam': { // a thrust that is a ray: the lance from her blade to the foe, a star where it strikes; the last one widest
      lance(sx, sy, sz, x, my, z, .3 + i * .12, E, .26 + i * .04); glint(x, my, z, 1.1 + i * .5, E, .3);
      if (s.el === 'lightning') { VX.streak(sx, sy, sz, x, my, z, E.hot, .05, .2).o.flick = 1; if (last) bolt(x, y, z, E, 1); else VX.zig(x, y, z, 3, 1.2, E.hot, .16); }
      else { burst(s.el, x, my, z, 6 + i * 3, .6); if (last) { pillar(x, y, z, 10, 1.2, E, .4, .8); scar(s.el, x, y, z, 1.3, 2.4); } }
      break; }
    case 'spear': { // a spear let fly from the blade: it crosses the gap (rings of air where it passes) and bursts on the foe
      lance(sx, sy, sz, x, my, z, .26 + i * .08, E, .24);
      if (!low) for (const t of [.35, .7]) { const h = put('ring', sx + (x - sx) * t, sy + (my - sy) * t, sz + (z - sz) * t, .3, E.hot, .15, .7 + t * .5, .85); flatten(h); h.o.rx = PI / 2; h.o.ry = a; h.o.fo = 0; delay(h, t * .06); }
      burst(s.el, x, my, z, 8, .7); glint(x, my, z, 1 + i * .3, E, .26);
      if (last) { if (s.el === 'dark') { const nail = spike(x, y + 3.2, z, 3.2, .34, E.c, 1.1, 0, 0, PI); nail.o.fo = .7; } // (Thanatos' Point: the nail driven down through it)
        else if (s.el === 'water') motes('water', 'a', x, my, z, 12, .9);
        scar(s.el, x, y, z, 1.2, 2); }
      break; }
    case 'hammer': { // one heavy blow (the ground breaks, rock flies), then two aftershocks rippling out
      if (i === 0) { flashDisc(x, y, z, 3, E.hot, .18, .5); shock(x, y, z, 3.2, E, .5); for (let k = 0; k < (low ? 3 : 5); k++) { const b = k * 1.257; spike(x + Math.sin(b) * 1.5, y, z + Math.cos(b) * 1.5, 1.1 + Math.random() * .6, .45, k % 2 ? E.c : E.deep, .6, k * .02, b, .4); } debris(x, y, z, low ? 3 : 7, E.deep, 5.5, .3); scar('earth', x, y, z, 2, 3); burst('earth', x, my, z, 10, 1); g.shake?.(.2); }
      else { shock(x, y, z, 2 + i * .9, E, .5, .85); for (let k = 0; k < (low ? 2 : 4); k++) { const b = k * PI / 2 + i, d = 1 + i * .5; spike(x + Math.sin(b) * d, y, z + Math.cos(b) * d, .8 + Math.random() * .5, .4, k % 2 ? E.c : E.deep, .5, k * .03, b, .35); } motes('earth', 'a', x, y + .3, z, 8, 2); }
      break; }
    case 'sun': { // one ray brought to a point: a column from the sky on the foe, wider each tick, the ground's star under it
      pillar(x, y, z, 14, .7 + i * .5, E, .34 + i * .06, .8); glint(x, my, z, 1.2 + i * .6, E, .3);
      const st = put('rays', x, y + .06, z, .6, E.c, .5, 1.8 + i * .7, .7); st.o.spin = 2; st.o.ease = EASE.out3; order(st, 0);
      motes('light', 'a', x, my, z, 6 + i * 3, .8); if (last) { flashDisc(x, y, z, 3, E.hot, .2, .45); scar('light', x, y, z, 1.6, 2.4); g.shake?.(.14); }
      break; }
    case 'mirror': { // a blow, then its echoes: a pane of light stands on each side of the foe in turn and cuts with her
      if (i === 0) { slash(x - fx * 1.6, my, z - fz * 1.6, a, .6, 2, E, .28, 'narrow'); burst(s.el, x, my, z, 6, .6); }
      else { const sg = i % 2 ? 1 : -1, rx = fz * sg, rz = -fx * sg, px = x + rx * 1.7, pz = z + rz * 1.7, b = Math.atan2(-rx, -rz);
        const m = put('shard', px, y + 1.2, pz, .5, E.hot, .2, 1, .75); sizes(m, .1, .3, .03, 1.5, 2.8, .08); m.o.ry = b; m.o.ease = EASE.back; m.o.fo = .5;
        const m2 = put('shard', px, y + 1.2, pz, .5, E.c, .2, 1, .5); sizes(m2, .1, .3, .03, 1.8, 3.2, .06); m2.o.ry = b; m2.o.ease = EASE.back; m2.o.fo = .5; order(m2, 0);
        delay(slash(px, my, pz, b, .5, 1.9, E, .26, 'narrow'), .1); burst(s.el, x, my, z, 6, .6); glint(px, y + 1.3, pz, 1, E, .3);
        if (last) scar(s.el, x, y, z, 1.3, 2); }
      break; }
    default: { if (s.el === 'lightning' && last) bolt(x, y, z, E, 1); burst(s.el, x, my, z, 6 + tier * 3, .6); }
  }
}
const R_ = (e) => (e.T?.radius || .6);
