// Roy 07.12 (CAMPAIGN ONLY, DIVINE PATHS: "the skills don't look, in animation, like the ONLINE ones ... more realistic"): what each
// of the 31 shapes (cpdata.js shape) draws, now with the ONLINE skills' own effect machinery (skillsv4/glow.js through glowfx.js:
// the crescent that sweeps with the blade, the beam, the ring wall, and sparks / embers / drops / smoke / ground light as particles
// with a velocity, gravity and a motion trail, in the one shared draw), not with the flat stepped shapes of 06.12. VISUALS ONLY:
// nothing here reads or writes damage, targets, timings of blows, cooldowns or stamina; runtime.js calls these at the moments it
// already had (the cast's start, each authored tick, a dash's start and end, a buff's and a field's start and ticks) and, new, once
// every frame of a cast (frame: the ribbon of light on her blade while choreo.js says it is striking).
// What a cast is made of, as an online warrior skill is:
//   the BODY     choreo.js: a pose sequence per shape (anticipation, strike on the blow's own tick, follow-through, recovery)
//   the BLADE    a ribbon of light on the real path of its edge while it strikes (glowfx.js blade), a glow gathering on its tip before
//   the STROKE   a crescent in the plane of the cut and in its direction (across, back, down, up), a beam along a thrust, a wall round
//                a ward: one glow.js piece each, short (.2-.5 s), sized to the blow
//   the MATTER   what the blow throws: sparks that fall and land, embers that rise, drops, dust and smoke, by element (burst)
//   the IMPACT   a soft flare and sparks on each foe struck (glowfx.js hit), light on the ground under it, a lamp flash on a heavy one
//   the AFTERMATH kept from 06.12 on merit (they sit ON the ground and read as its damage): the scorch with cooling cracks, rock
//                spikes, flying shards, the forked bolt (vfx.js pieces)
// Removed (06.12's abstract, flat pieces): the closing rune rings and turning ground stars of the gather, the flat wave / shock rings,
// the fan under a cut, the flat stepped crescents, the spiral arms, the columns, the octahedron lances, the camera-facing stars and
// rings, the box speed lines, the half-sphere domes, and fx.js's ribbon mesh on the swing (6 draws; the blade's ribbon is particles).
// Element identity: fire throws sparks and rising embers and leaves dark smoke and a scorch; water throws heavy drops, mist and
// ripples; earth is rock (spikes, shards, cracks) and dust; wind is thin fast streaks and pale drifting motes; lightning is the
// forked bolt, very fast sparks and a flash; light is flares, rising motes and warm ground light; dark is slow violet smoke and
// matter drawn INWARD. The visual tier (runtime.js tierNow, chapters 5 / 9 / 13 / 17) thickens the stroke; an ULTIMATE is larger and
// has a lamp flash. The low graphics tier (pxfx.js fxLow) halves the particles and drops the secondary layers.
import { fxLow } from '../pxfx.js';
import * as VX from './vfx.js';
import * as GL from './glowfx.js';
import * as FL from './flames.js';
const { EASE, delay, cool, order, lift, fly, sizes, variant } = VX;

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
  wind: { c: '#a8e8d8', hot: '#ffffff', deep: '#4a9a8a', scar: '#8ad0c0' },
  lightning: { c: '#8a8aff', hot: '#fff6c0', deep: '#4034b0', scar: '#1e1830' },
  light: { c: '#ffe07a', hot: '#fffbe8', deep: '#d89428', scar: '#e0a838' },
  dark: { c: '#9a5ad8', hot: '#e6c8ff', deep: '#3a1c6a', scar: '#1c0f33' },
};
const E_ = (s) => EL[s.el] || EL.neutral, ROCK = (E) => E.rock || E.c;
const gyAt = (x, z, y0) => { const y = VX.game()?.world?.ground?.(x, z); return Number.isFinite(y) ? y : y0; };

// ---------------------------------------------------------------- shared building blocks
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
// smoke / dust / mist of each element: its lit side and its shade
const SMK = {
  neutral: [[.62, .56, .46], [.3, .27, .22]], fire: [[.3, .19, .13], [.09, .06, .05]], water: [[.75, .9, .95], [.35, .55, .65]], earth: [[.6, .5, .36], [.3, .24, .16]],
  wind: [[.85, .95, .92], [.5, .65, .62]], lightning: [[.42, .42, .58], [.14, .13, .24]], light: [[.95, .9, .7], [.6, .5, .3]], dark: [[.3, .18, .45], [.1, .05, .18]],
};
function dust(el, x, y, z, n = 3, r = .7, size = .45, life = 1.1) { const S = SMK[el] || SMK.neutral; GL.smoke(x, y + .1, z, S[0], S[1], n, r, size, life, el === 'water' || el === 'wind' ? .5 : .8, 0, el === 'water' || el === 'wind' || el === 'light' ? .2 : .45); }
// what stays on the ground and fades (each element its own)
function scar(el, x, y, z, r, life = 2.2) {
  const E = EL[el] || EL.neutral, low = fxLow();
  if (el === 'fire' || el === 'lightning') {
    const d = put('disc', x, y + .09, z, life, E.scar, r * .9, r, .45); d.o.fo = .5; order(d, 0); lift(d, -.3);
    const c = put('crack', x, y + .05, z, life, el === 'fire' ? '#ff8a2a' : '#c8c8ff', r * 1.05, r * 1.1, .95); cool(c, E.scar); lift(c, .75, -.1); c.o.ry = Math.random() * 6; c.o.fo = .6; order(c, 0);
    if (el === 'fire') { GL.rise(x, y + .1, z, E.c, low ? 3 : 7, r * .9, 1.1, 1.2, .06, -.06, .1); if (!low) dust('fire', x, y, z, 2, r * .5, r * .5, 1.6); }
    else GL.sparks(x, y + .15, z, E.hot, 5, 2.5, 1.5, 0, PI * 2, .3, .022, .5, .25);
  } else if (el === 'water') {
    const d = put('disc', x, y + .09, z, life * .8, E.scar, r * .7, r * 1.05, .32); d.o.fo = .3; order(d, 0);
    for (let i = 0; i < (low ? 1 : 3); i++) GL.ring(x, y, z, E.hot, r * .2, r * 1.15, .8, .06, .6, .1 + i * .28);
  } else if (el === 'earth' || el === 'neutral') {
    const c = put('crack', x, y + .05, z, life, E.scar, r * .6, r * 1.25, .95); c.o.ease = EASE.out3; c.o.ry = Math.random() * 6; c.o.fo = .55; order(c, 0); variant(c, 1);
    dust(el, x, y, z, low ? 2 : 4, r * .8, r * .45);
  } else if (el === 'wind') {
    GL.ring(x, y, z, E.c, r * .5, r * 1.4, .6, .05, .5); GL.rise(x, y + .3, z, E.hot, low ? 3 : 6, r, .9, .9, .05, 0, 0, .7);
  } else if (el === 'light') {
    GL.light(x, y, z, E.c, r * 2, life * .7, .35); GL.ring(x, y, z, E.c, r * .8, r * 1.1, life * .5, .05, .8);
    GL.rise(x, y + .2, z, E.c, low ? 4 : 9, r, 1.3, 1.3, .06, -.05, 0, 1.1);
  } else { // dark: a pool that closes inward, slow smoke, matter drawn in
    const d = put('disc', x, y + .09, z, life, E.scar, r * 1.15, r * .25, .6); d.o.ease = EASE.in; d.o.fo = .6; order(d, 0); lift(d, -.2);
    GL.gather(x, y + .3, z, E.c, low ? 4 : 8, r * 1.4, .6, .04, 1); dust('dark', x, y, z, low ? 2 : 3, r * .6, r * .5, 1.6);
  }
}
// what a blow throws, in the element's own motion: n its amount, yaw / spread the way it is thrown (2 PI: all round), k its force
function burst(el, x, y, z, n = 10, yaw = 0, spread = PI * 2, k = 1) {
  const E = EL[el] || EL.neutral, low = fxLow();
  switch (el) {
    case 'fire': GL.sparks(x, y, z, E.c, n, 5 * k, 3, yaw, spread, .5, .032, 1, 0, 1.4); GL.rise(x, y, z, E.c, Math.ceil(n * .5), .5, 1.5, .9, .07, -.06, .05, 1.1); break;
    case 'water': GL.sparks(x, y, z, E.hot, n, 4 * k, 4.2, yaw, spread, .65, .042, 1.5, 0, 1); if (!low) dust('water', x, y, z, 2, .5, .4, .7); break;
    case 'earth': GL.sparks(x, y, z, E.hot, Math.ceil(n * .5), 4 * k, 3, yaw, spread, .5, .04, 1.6, 0, .8); debris(x, y - .4, z, low ? 1 : 3, E.deep, 3.4 * k); dust('earth', x, y - .3, z, 2, .6, .5); break;
    case 'wind': GL.sparks(x, y, z, E.hot, n, 7 * k, 1, yaw, spread, .28, .024, .1, 0, 1); GL.rise(x, y, z, E.hot, Math.ceil(n * .4), .7, .8, .8, .045, 0, 0, .7); break;
    case 'lightning': GL.sparks(x, y, z, E.hot, n, 8.5 * k, 3, yaw, spread, .24, .024, .6, 0, 1.6); GL.sparks(x, y, z, E.c, Math.ceil(n * .5), 4 * k, 2, yaw, spread, .4, .02, .4, .06, 1.3); break;
    case 'light': GL.sparks(x, y, z, E.c, Math.ceil(n * .6), 5 * k, 2.5, yaw, spread, .4, .028, .4, 0, 1.4); GL.rise(x, y, z, E.c, Math.ceil(n * .5), .6, 1.6, 1, .06, -.05, 0, 1.2); break;
    case 'dark': GL.sparks(x, y, z, E.c, Math.ceil(n * .6), 3 * k, 1.5, yaw, spread, .6, .03, -.15, 0, 1.1); GL.rise(x, y, z, E.c, Math.ceil(n * .4), .6, .7, 1.3, .1, -.02, 0, .8); if (!low) dust('dark', x, y, z, 2, .5, .5, 1.4); break;
    default: GL.sparks(x, y, z, E.c, n, 5 * k, 2.6, yaw, spread, .42, .03, 1, 0, 1.3);
  }
}
// a blow landing on the ground at a point: light under it, a ring of light running out, the flare, what it throws, dust
function impact(el, x, y, z, r, k = 1, big = false) {
  const E = EL[el] || EL.neutral;
  GL.light(x, y, z, E.c, r * 1.5, .45, .28); GL.ring(x, y, z, E.c, r * .2, r, .34, .11, .9); GL.flare(x, y + .35, z, E.c, (big ? 1.5 : 1.1) * k, .2, 1);
  burst(el, x, y + .3, z, big ? 16 : 9, 0, PI * 2, k);
  if (el !== 'water' && el !== 'wind' && el !== 'light') dust(el, x, y, z, big ? 4 : 2, r * .5, big ? .7 : .45);
  if (big) { GL.ring(x, y, z, E.hot, r * .3, r * 1.5, .5, .06, .7, .06); GL.flash(x, y + 1, z, E.c, 22, .35, 12); }
}
// the foes a blow struck: a soft flare and sparks on each (as an online skill's blow)
function hits(list, E, big = 1) { for (let i = 0, n = Math.min(list.length, fxLow() ? 3 : 6); i < n; i++) GL.hit(list[i], E.c, big); }
// a cut ACROSS: the crescent sweeping in the blade's plane at chest height round (x, z), middle toward a, out to R; dir 1 right to
// left as she sees it, -1 the backhand; what its edge throws flies on along the cut
function cut(x, y, z, a, R, E, el, dir = 1, span = 2.2, thick = 1, life = .42) {
  const A = GL.arc(x, y + 1.05, z, a, E.c, Math.max(.5, R - 4.2), R * 1.1, span, .15, life + .1, thick, .25); if (A) { A.dir = dir; A.tail = 1.5; A.hold = .05; } // (the band at most ~1 m thick, its rim on the reach, as the warrior's sweep)
  GL.light(x + Math.sin(a) * R * .6, y, z + Math.cos(a) * R * .6, E.c, R * .9, .4, .3);
  for (const k of [-.4, 0, .4]) { const b = a + k * span * dir * -1, px = x + Math.sin(b) * R * .92, pz = z + Math.cos(b) * R * .92; burst(el, px, y + 1, pz, fxLow() ? 2 : 3, b + dir * 1.2, 1.2, .8); }
  return A;
}
// a cut in the VERTICAL plane of her facing: down = 1 an overhead chop (from above her head down in front), -1 a rising cut
function chop(x, y, z, a, R, E, down = 1, thick = 1, life = .4) {
  const A = GL.arc(x, y + 1.15, z, a, E.c, Math.max(.4, R - 3.6), R * 1.1, 2.3, .13, life + .08, thick, .1); if (A) { A.roll = PI / 2; A.dir = down; A.tail = 1.4; }
  return A;
}
// a bolt from the sky onto a point: the beam's flash, the forked bolt (flickering) and its after-flicker, the ground's answer
function bolt(x, y, z, E, big = 1) {
  const h = 9 * big;
  GL.beam(x + rnd(.6), y + h, z + rnd(.6), x, y, z, E.c, .7 * big, .26, .03);
  VX.zig(x, y, z, h, 2.2 * big, E.hot, .26); const z2 = VX.zig(x + rnd(.25), y, z + rnd(.25), h, 2.6 * big, E.c, .3, .9); order(z2, 1);
  if (!fxLow()) delay(VX.zig(x + rnd(.3), y, z + rnd(.3), h * .8, 1.8 * big, E.c, .16, .7), .3); // (the after-flicker)
  impact('lightning', x, y, z, 2.2 * big, big, big >= 1); scar('lightning', x, y, z, 1.4 * big, 2.2);
}
// a column of light from the sky on a point (a ray, a falling hammer of fire)
function column(x, y, z, E, w = 1, h = 10, life = .34) { GL.beam(x, y + h, z, x, y, z, E.c, w, life, .05); }

// ---------------------------------------------------------------- ANTICIPATION
// the gather before the release: T the seconds until the cast's first blow (runtime.js passes the engine's own number). Matter of
// the element drawn in to her blade, light growing on the ground under her; an ultimate: more of it, rising, and a lamp
export function castStart(s, p, T, tier = 0) {
  if (!VX.game()?.scene || s.role === 'BUFF' || s.role === 'MOBILITY') return;
  if (s.shape === 'sun' && s.role === 'ULTIMATE' && s.el === 'fire') return lastFireRise(s, p, T, tier);
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, ult = s.role === 'ULTIMATE';
  GL.gather(x, y + 1.3, z, E.c, ult ? 26 : 9, ult ? 3.2 : 1.5, Math.max(.18, T), ult ? .045 : .032, 1.2);
  GL.light(x, y, z, E.c, ult ? 4.5 : 1.8, T + .15, ult ? .4 : .22);
  if (ult) { GL.rise(x, y + .2, z, E.c, 18, 2.6, 2.2, T + .3, .08, -.08, 0, 1.2); GL.ring(x, y, z, E.c, Math.min(6, s.range * .6), .5, T, .05, .8); GL.flash(x, y + 1.6, z, E.c, 16, T + .2, 12); VX.game().shake?.(.07); }
}
// every frame of the cast (t: its share done; cutting: choreo.js says the blade is striking; tFirst: the share of the first blow):
// the ribbon of light on the blade's real path while it strikes, and before the first blow a glow growing on its tip
const _tip = { x: 0, y: 0, z: 0 };
export function frame(s, p, t, cutting, tFirst = .4) {
  if (!VX.game()?.scene) return;
  const E = E_(s), ult = s.role === 'ULTIMATE';
  if (ult && s.el === 'fire' && s.shape === 'sun' && t < .62 && GL.tip(p, _tip)) { flame(_tip.x, _tip.y - .2, _tip.z, .16 + .3 * Math.min(1, t / tFirst), 1.5, .28); ember(_tip.x, _tip.y, _tip.z, rnd(1.5), 1 + Math.random() * 2, rnd(1.5), .6); } // (The Last Fire: the blade burns)
  if (cutting) GL.blade(p, E.c, ult ? .32 : .24, 1);
  else if (t < tFirst && s.role !== 'MOBILITY' && GL.tip(p, _tip)) GL.glow(_tip.x, _tip.y, _tip.z, E.c, (ult ? .5 : .28) * (.3 + .7 * t / tFirst), .06, .9);
}

// ---------------------------------------------------------------- MOBILITY: the dash and its end
let wakeD = 0, wakeN = 0, wakeF = 1;
export function dash(s, p, life, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing;
  wakeD = 0; wakeN = 0;
  // the push-off: dust kicked back from her heels, a ring of light on the ground, the element thrown behind her
  dust(s.el, x, y, z, 3, .4, .5, .9); GL.ring(x, y, z, E.c, .3, 1.7, .3, .1, .9); GL.light(x, y, z, E.c, 2, .35, .3);
  burst(s.el, x, y + .3, z, 7, a + PI, 1.2, .9);
  if (s.shape === 'portal') { GL.wall(x, y, z, E.c, 1.1, .3, 2.2, .3); GL.flare(x, y + 1.1, z, E.c, 1.6, .22); } // (a door she leaves through)
}
// along her way, every frame she moved (step: this frame's metres): streaks of speed off her shoulders, and every ~.55 m the
// element's own trail on the ground behind her
export function wake(s, p, step) {
  if (!VX.game()?.scene || !(step > 0)) return;
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing, fx = Math.sin(a), fz = Math.cos(a), low = fxLow();
  GL.glow(x - fx * .2, y + 1, z - fz * .2, E.c, .75, .22, .8, -.6); // (the band of light she leaves along her way)
  for (let sd = -1; sd <= 1; sd += 2) if (!low || sd === wakeF) GL.streak(x + fz * sd * .38 - fx * .3, y + .75 + Math.random() * .7, z - fx * sd * .38 - fz * .3, -fx, 0, -fz, sd < 0 ? E.hot : E.c, 1.5, .15, .05, 0, 1.1);
  wakeF = -wakeF; // (no array made per frame; the low tier: one side a frame, in turn)
  if ((wakeD += step) < .55) return; wakeD = 0; const n = wakeN++, sd = n % 2 ? 1 : -1, sx = fz * sd * .5, sz = -fx * sd * .5;
  switch (s.el) {
    case 'fire': GL.rise(x, y + .1, z, E.c, 3, .3, 1.3, .9, .07, -.06, 0, 1.2); if (!(n % 2)) { const d = put('disc', x, y + .04, z, 1.3, E.scar, .35, .6, .45); d.o.fo = .4; order(d, 0); lift(d, -.3); } break;
    case 'water': GL.sparks(x, y + .2, z, E.hot, 4, 2, 3, 0, PI * 2, .5, .04, 1.5, 0, 1); GL.ring(x, y, z, E.hot, .2, .9, .6, .07, .6); break;
    case 'earth': if (!low) spike(x + sx, y, z + sz, .6 + Math.random() * .4, .36, E.deep, .5, 0, a, .25); dust('earth', x, y, z, 1, .3, .45, .8); break;
    case 'wind': GL.rise(x, y + .6, z, E.hot, 3, .5, .5, .6, .045, 0, 0, .7); break;
    case 'lightning': VX.zig(x + sx, y, z + sz, 1.6 + Math.random(), .9, n % 2 ? E.hot : E.c, .16); GL.sparks(x + sx, y + .2, z + sz, E.hot, 3, 4, 2, 0, PI * 2, .22, .022, .5, 0, 1.5); break;
    case 'light': GL.rise(x, y + .5, z, E.c, 3, .4, 1, .8, .06, -.04, 0, 1.2); GL.light(x, y, z, E.c, 1.2, .5, .25); break;
    case 'dark': dust('dark', x, y + .2, z, 1, .3, .5, 1.1); GL.rise(x, y + .4, z, E.c, 2, .4, .4, 1, .08, -.02, 0, .8); break;
    default: dust('neutral', x, y, z, 1, .3, .4, .7);
  }
}
export function dashEnd(s, p, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, a = p.facing, fx = Math.sin(a), fz = Math.cos(a);
  // she stops into a cut: the crescent ahead of her, what it throws, her heels' dust
  cut(x, y, z, a, 2.1 + tier * .15, E, s.el, 1, 2, GL.tierK(tier), .3);
  GL.ring(x, y, z, E.c, .3, 1.8 + tier * .2, .32, .1, .8); dust(s.el, x - fx * .3, y, z - fz * .3, 2, .4, .45, .8);
  if (s.el !== 'neutral' && s.el !== 'wind') scar(s.el, x + fx * .9, y, z + fz * .9, .8, 1.4);
}

// ---------------------------------------------------------------- BUFF: what wraps her
export function buff(s, p, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = p.pos.x, y = p.pos.y, z = p.pos.z, low = fxLow();
  GL.light(x, y, z, E.c, 2.6 + tier * .3, .7, .38); GL.ring(x, y, z, E.c, .3, 2.2 + tier * .3, .4, .1, .9);
  switch (s.shape) {
    case 'shield': { // a ward: a wall of light rising round her and standing a moment (it goes with her), the element rising off it
      const w = GL.wall(x, y, z, E.c, .5, 1.25, 1.9, .5, .3); if (w) { w.hold = .7; w.fol = p.pos; }
      GL.flare(x, y + 1.2, z, E.c, 1.5, .24); burst(s.el, x, y + .4, z, 8, 0, PI * 2, .6); GL.rise(x, y + .2, z, E.c, low ? 4 : 9, 1.1, 1.4, 1.1, .06, -.05, .1, 1.1); break; }
    case 'ring': { // an echo: three rings of light leaving one after another, light rising off her
      for (let i = 0; i < 3; i++) GL.ring(x, y, z, i === 1 ? E.hot : E.c, .3, 2.6 + i * .5, .6, .08, .8, i * .16);
      GL.rise(x, y + .4, z, E.c, low ? 5 : 10, .8, 1.8, 1.1, .07, -.06, 0, 1.2); GL.flare(x, y + 1.7, z, E.c, 1.3, .3); break; }
    case 'dome': { // a boundary drawn round her: a wall of night running out to its reach, the dark rising along the line
      const r = s.range || 5; GL.wall(x, y, z, E.c, .6, r, 1.6, .6);
      GL.ring(x, y, z, E.c, r * .96, r, 1.2, .04, .8, .3);
      if (!low) for (let i = 0; i < 8; i++) { const a = i * PI / 4; GL.rise(x + Math.sin(a) * r, y + .2, z + Math.cos(a) * r, E.c, 2, .3, .9, 1.2, .1, -.03, .35, .8); }
      dust('dark', x, y, z, 3, 1, .6, 1.4); break; }
    case 'knot': { // an oath's loop: two bands of light crossing round her as her blade draws them, gold rising
      for (const sg of [-1, 1]) { const A = GL.arc(x, y + 1.1, z, p.facing, sg < 0 ? E.hot : E.c, 1, 1.35, 6.1, .3, .75, .8, .1); if (A) { A.roll = sg * .5; A.dir = sg; A.fol = p.pos; A.oy = 1.1; A.hold = .25; } }
      GL.flare(x, y + 2.2, z, E.c, 1.4, .35); GL.rise(x, y + .4, z, E.c, low ? 5 : 11, 1, 1.7, 1.2, .06, -.05, 0, 1.2); break; }
    case 'halo': { // a mantle rising off her: a slim wall of the element climbing round her, embers / sparks and small bolts
      const w = GL.wall(x, y, z, E.c, .45, .8, 2.5, .6, .5); if (w) { w.hold = .5; w.fol = p.pos; }
      GL.glow(x, y + 2.25, z, E.c, .9, .9, 1.1);
      if (s.el === 'lightning') { if (!low) for (let i = 0; i < 3; i++) delay(VX.zig(x + rnd(1.1), y, z + rnd(1.1), 2.4, 1, i % 2 ? E.hot : E.c, .16), i * .14); burst('lightning', x, y + 1, z, 10, 0, PI * 2, .6); }
      else GL.rise(x, y + .2, z, E.c, low ? 7 : 14, .9, 2, 1.2, .08, -.08, 0, 1.2);
      break; }
    case 'fountain': { // a spring: water thrown up from under her and falling back, mist, its ripples
      GL.beam(x, y, z, x, y + 4.5, z, E.c, .8, .5, .12);
      GL.sparks(x, y + .4, z, E.hot, low ? 10 : 20, 2.2, 7.5, 0, PI * 2, .9, .045, 1.5, 0, 1); dust('water', x, y, z, 3, .8, .6, 1); scar('water', x, y, z, 1.8, 1.8); break; }
    case 'wings': { // two wings of air opening behind her, pale feathers coming down
      for (const sg of [-1, 1]) { const A = GL.arc(x, y + 1.3, z, p.facing + PI + sg * .95, sg < 0 ? E.hot : E.c, .5, 1.9, 1.5, .22, .7, 1, .1); if (A) { A.roll = sg * .95; A.dir = sg; A.fol = p.pos; A.oy = 1.3; A.hold = .2; } }
      GL.rise(x, y + 2.3, z, E.hot, low ? 5 : 12, 1.6, -.5, 1.3, .06, .03, .1, .8); GL.sparks(x, y + 1, z, E.hot, 8, 6, 1, p.facing + PI, 2, .3, .024, .1, 0, 1); break; }
    default: GL.rise(x, y + .4, z, E.c, 8, 1, 1.5, 1, .06, -.05, 0, 1.1);
  }
}

// ---------------------------------------------------------------- UTILITY: fields
// Labyrinth Thread: a taut line of light along her facing where the blade scored the ground, pegs along it, the ground broken under it
export function thread(s, o, y, a, len, T) {
  if (!VX.game()?.scene) return;
  const E = E_(s), fx = Math.sin(a), fz = Math.cos(a), ex = o.x + fx * len, ez = o.z + fz * len;
  const b = GL.beam(o.x, y + .3, o.z, ex, y + .3, ez, E.hot, .16, .5, .18, true); if (b) b.hold = Math.max(.1, T - .5);
  for (let i = 0; i <= 4; i++) { const px = o.x + fx * len * i / 4, pz = o.z + fz * len * i / 4;
    spike(px, y, pz, i % 4 ? .5 : .95, i % 4 ? .22 : .34, ROCK(E), T - .2 - i * .05, i * .05); GL.ring(px, y, pz, E.c, .15, .8, .4, .1, .8, i * .05); }
  const c = put('crack', o.x + fx * len / 2, y + .05, o.z + fz * len / 2, T, E.scar, 1, 1, .8); sizes(c, 1.1, 1, len * .3, 1.3, 1, len * .56); c.o.ry = a; c.o.ease = EASE.out3; c.o.fo = .7; order(c, 0);
  for (let i = 0; i < 3; i++) dust('earth', o.x + fx * len * (.2 + i * .3), y, o.z + fz * len * (.2 + i * .3), 1, .4, .5, 1);
  GL.sparks(o.x + fx, y + .2, o.z + fz, E.hot, 8, 6, 1.5, a, .5, .35, .028, .8, 0, 1.2);
}
// a field opens at c (radius r) for T seconds
export function fieldOpen(s, c, y, r, T, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = c.x, z = c.z, low = fxLow();
  GL.ring(x, y, z, E.c, r * .2, r, .4, .09, .9); GL.light(x, y, z, E.c, r * 1.5, T, .22); GL.flare(x, y + .5, z, E.c, 1.5, .24);
  switch (s.shape) {
    case 'vortex': { // the field turns: two bands of the element wheeling round its heart for its whole life
      for (const k of low ? [0] : [0, 1]) { const A = GL.arc(x, y + .35 + k * .5, z, k * PI, k ? E.hot : E.c, r * (k ? .3 : .55), r * (k ? .62 : 1), 4.6, .35, .5, 1, .15); if (A) { A.hold = Math.max(.1, T - .6); A.spin = (s.el === 'dark' ? -2.4 : -4.4) * (k ? 1.6 : 1); A.d = k * .1; } }
      if (s.el === 'dark') { const d = put('disc', x, y + .09, z, T, E.scar, r * .3, r * .9, .4); d.o.ease = EASE.out3; d.o.fi = .06; d.o.fo = .8; order(d, 0); }
      break; }
    case 'roots': { // roots break the ground inside the ring
      const k = put('crack', x, y + .05, z, T, E.scar, r * .4, r, .85); k.o.ease = EASE.out3; k.o.fo = .8; order(k, 0);
      for (let i = 0; i < (low ? 3 : 6); i++) { const a = i * 1.05 + rnd(.3), d = r * (.35 + Math.random() * .5); spike(x + Math.sin(a) * d, y, z + Math.cos(a) * d, .9 + Math.random() * .7, .3, i % 2 ? '#6a7a3a' : E.deep, T * .5, i * .05, a, .3); }
      dust('earth', x, y, z, 4, r * .6, .6); break; }
    case 'cage': { // a cage of lightning: a wall of light standing on the ring for the field's life, a bolt to open it
      const w = GL.wall(x, y, z, E.c, r * .4, r, 2.4, .7, .4); if (w) w.hold = Math.max(.1, T - .7);
      bolt(x, y, z, E, .8); break; }
    case 'fountain': { // a chorus of light: a soft ray standing on the place for the field's life, motes rising in it
      const b = GL.beam(x, y, z, x, y + 7, z, E.c, .9, .7, .2); if (b) b.hold = Math.max(.1, T - .7);
      GL.rise(x, y + .2, z, E.c, low ? 6 : 12, r * .8, 1.6, 1.6, .07, -.05, 0, 1.2); break; }
    case 'mirror': { // a pane of light standing where the blade cut the air
      const A = GL.arc(x, y + 1.2, z, 0, E.hot, .2, 1.5, 6.1, .25, .5, 1, .05); if (A) { A.roll = PI / 2; A.hold = Math.max(.1, T - .5); A.spin = 1.2; }
      GL.flare(x, y + 1.3, z, E.c, 1.8, .3); break; }
    default: break;
  }
  burst(s.el, x, y + .4, z, 8, 0, PI * 2, .7);
}
// one tick of a field (i of n)
export function fieldTick(s, c, y, r, i, n, tier = 0) {
  if (!VX.game()?.scene) return;
  const E = E_(s), x = c.x, z = c.z, low = fxLow(), last = i === n - 1;
  if (s.shape === 'vortex') { // the pull: a ring of light closing on the middle, matter drawn in and up at its heart
    GL.ring(x, y, z, E.c, r, r * .15, .42, .08, .8); GL.gather(x, y + .6, z, E.c, low ? 6 : 12, r, .4, .04, 1.1);
    burst(s.el, x, y + .4, z, low ? 3 : 6, 0, PI * 2, .5);
  } else if (s.shape === 'roots') {
    for (let j = 0; j < (low ? 1 : 3); j++) { const a = Math.random() * 6.28, d = r * Math.random() * .85; spike(x + Math.sin(a) * d, y, z + Math.cos(a) * d, 1 + Math.random() * .8, .32, j % 2 ? '#6a7a3a' : E.deep, .7, j * .06, a, .3); }
    GL.ring(x, y, z, E.c, r * .3, r, .4, .08, .6); dust('earth', x, y, z, 3, r * .6, .55);
  } else if (s.shape === 'cage') {
    const a = Math.random() * 6.28, d = r * Math.random() * .7; VX.zig(x + Math.sin(a) * d, y, z + Math.cos(a) * d, 3.2, 1.5, E.hot, .2); if (!low) VX.zig(x - Math.sin(a) * d, y, z - Math.cos(a) * d, 3.2, 1.5, E.c, .22);
    GL.ring(x, y, z, E.c, r * .3, r, .35, .08, .7); burst('lightning', x + Math.sin(a) * d, y + .3, z + Math.cos(a) * d, 8, 0, PI * 2, .7); GL.flash(x, y + 1.5, z, E.c, 12, .2, 9);
  } else if (s.shape === 'fountain') {
    GL.ring(x, y, z, E.c, r * .3, r, .45, .08, .8); GL.rise(x, y + .2, z, E.c, low ? 5 : 10, r * .8, 1.8, 1.2, .07, -.05, 0, 1.2); GL.flare(x, y + 1.4, z, E.c, 1.3, .25);
  } else { GL.ring(x, y, z, E.c, r * .3, r, .4, .08, .7); burst(s.el, x, y + .4, z, 6, 0, PI * 2, .6); }
  if (last) scar(s.el, x, y, z, r * .6, 1.8);
}

// ---------------------------------------------------------------- AOE and ULTIMATE: one tick (i of n)
// pos: her place at the tick, a: her facing, pt: the aimed point (anvil), list: the foes this tick struck
export function aoe(s, i, n, pos, y, a, pt, list, tier, p) {
  const g = VX.game(); if (!g?.scene) return;
  const E = E_(s), fx = Math.sin(a), fz = Math.cos(a), R = s.range, last = i === n - 1, low = fxLow(), x = pos.x, z = pos.z, K = GL.tierK(tier);
  hits(list, E, last ? 1.15 : 1);
  switch (s.shape) {
    case 'arc': { // a cut across (three: across, the backhand, across again, each a little further): the crescent in the blade's plane
      const r1 = R * (n > 1 ? .8 + .2 * (i + 1) / n : 1);
      cut(x, y, z, a, r1, E, s.el, i % 2 ? -1 : 1, 2.2, K * (last ? 1.15 : 1), .4 + (last ? .08 : 0));
      if (last) scar(s.el, x + fx * R * .6, y, z + fz * R * .6, R * .28, 2);
      break; }
    case 'wave': { // a crest that runs out from her blade: the crescent, water driven ahead of it along the ground, mist, the wet ground after
      const dir = i % 2 ? -1 : 1, r1 = R * (i ? 1 : .7);
      cut(x, y - .5, z, a, r1, E, 'water', dir, 2.2, K * 1.2, .5);
      for (const k of [-.8, -.4, 0, .4, .8]) { const b = a + k; GL.streak(x + Math.sin(b) * r1 * .35, y + .25, z + Math.cos(b) * r1 * .35, Math.sin(b), 0, Math.cos(b), E.hot, r1 * .6, .26, .1, .03, 1);
        GL.sparks(x + Math.sin(b) * r1 * .85, y + .2, z + Math.cos(b) * r1 * .85, E.hot, low ? 2 : 4, 2.5, 4.5, b, 1, .6, .045, 1.5, .12, 1); }
      dust('water', x + fx * r1 * .7, y, z + fz * r1 * .7, 3, r1 * .3, .6, .8);
      if (last) { scar('water', x + fx * R * .7, y, z + fz * R * .7, R * .26, 1.8); const d = put('disc', x + fx * R * .5, y + .03, z + fz * R * .5, 1.6, E.scar, R * .2, R * .42, .26); d.o.ease = EASE.out3; d.o.fo = .3; order(d, 0); }
      break; }
    case 'triple': { // three slashes: across, back, and an overhead chop that breaks the ground ahead and leaves it burning
      const r1 = R * (.72 + .14 * i);
      if (i < 2) cut(x, y, z, a, r1, E, s.el, i ? -1 : 1, 2, K, .32);
      else { chop(x, y, z, a, R * .7, E, 1, K * 1.2, .4); impact(s.el, x + fx * R * .55, y, z + fz * R * .55, R * .4, 1, true);
        for (const k of [-.5, 0, .5]) scar(s.el, x + Math.sin(a + k) * R * .62, y, z + Math.cos(a + k) * R * .62, R * .18, 2.4); }
      break; }
    case 'prism': { // the blade splits a ray: a flare at its point and a lance of light each tick, left, middle, right
      const cx = x + fx * 1.1, cz = z + fz * 1.1, b = a + (i - (n - 1) / 2) * .55, ex = cx + Math.sin(b) * (R - 1.1), ez = cz + Math.cos(b) * (R - 1.1);
      GL.beam(cx, y + 1.15, cz, ex, y + .9, ez, E.c, .5 * K, .3, .05); GL.flare(cx, y + 1.15, cz, E.c, 1.3, .2);
      GL.light(ex, y, ez, E.c, 1.6, .4, .35); burst('light', ex, y + .9, ez, 6, b, 1.2, .8);
      if (last) scar('light', x + fx * R * .6, y, z + fz * R * .6, R * .28, 1.8);
      break; }
    case 'spikes': { // the blade is driven in and the ground breaks along the cone: a row of rock each tick, further out each time
      const d0 = R * (i + .6) / n, cnt = low ? 2 : 3 + i;
      for (let k = 0; k < cnt; k++) { const b = a + (cnt === 1 ? 0 : (k / (cnt - 1) - .5) * .95), d = d0 * (.85 + Math.random() * .3), px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d;
        spike(px, y, pz, 1.2 + i * .45 + Math.random() * .5, .5 + i * .1, k % 2 ? ROCK(E) : E.deep, .75, k * .035, b, .28); if (k % 2 === 0) dust('earth', px, y, pz, 1, .3, .5, .9); }
      const c = put('crack', x + fx * d0, y + .05, z + fz * d0, 2, E.scar, d0 * .3, d0 * .6 + .6, .85); c.o.ease = EASE.out3; c.o.ry = a; c.o.fo = .6; order(c, 0); variant(c, i % 2);
      debris(x + fx * d0, y, z + fz * d0, 3 + i, E.deep, 4 + i); GL.light(x + fx * d0, y, z + fz * d0, E.c, 2.2, .4, .3);
      GL.sparks(x + fx * d0, y + .2, z + fz * d0, E.hot, 6, 4, 4, a, 1.2, .5, .035, 1.5, 0, .9);
      if (i === 0) { GL.ring(x + fx * .8, y, z + fz * .8, E.c, .2, 1.4, .3, .1, .8); }
      break; }
    case 'bolt': { // the sky answers the raised blade: a forked bolt on the first foe struck, smaller ones on the others; with no foe, ahead
      if (!list.length) { const d = R * (.35 + Math.random() * .4), b = a + rnd(.6); bolt(x + Math.sin(b) * d, gyAt(x + Math.sin(b) * d, z + Math.cos(b) * d, y), z + Math.cos(b) * d, E, .8); }
      list.forEach((e, k) => { if (!k) bolt(e.pos.x, e.pos.y, e.pos.z, E, 1); else if (k < 4) { VX.zig(e.pos.x, e.pos.y, e.pos.z, 6, 1.6, k % 2 ? E.hot : E.c, .22); GL.ring(e.pos.x, e.pos.y, e.pos.z, E.c, .2, 1.2, .3, .1, .8); burst('lightning', e.pos.x, e.pos.y + .3, e.pos.z, 5, 0, PI * 2, .6); } });
      if (GL.tip(p, _tip)) GL.flare(_tip.x, _tip.y, _tip.z, E.c, 1.1, .18);
      break; }
    case 'spiral': { // the water turns round her with her spin: a band of it wheeling at the reach, drops thrown off it, the last tick's splash
      const A = GL.arc(x, y + .9, z, a + i * 1.6, E.c, R * .3, R * .95, 5.6, .3, .8, K * 1.2, .2); if (A) { A.fol = p.pos; A.oy = .9; A.spin = -5; }
      GL.ring(x, y, z, E.hot, R * .3, R, .5, .07, .7);
      for (let k = 0; k < 4; k++) { const b = k * PI / 2 + i; GL.sparks(x + Math.sin(b) * R * .75, y + .5, z + Math.cos(b) * R * .75, E.hot, low ? 2 : 4, 3.5, 3.5, b - 1.4, 1, .6, .045, 1.5, k * .05, 1); }
      if (last) { scar('water', x, y, z, R * .5, 2); dust('water', x, y, z, 4, R * .5, .7, 1); }
      break; }
    case 'anvil': { // a burning anvil on the ground where she aimed: each tick a hammer of fire falls on it
      if (!pt) break; const gy = gyAt(pt.x, pt.z, y), r = Math.max(3, R * .5);
      if (i === 0) { const T = (s.dur || 3) + .6; // its rim burning for the cast's whole life, the ground glowing inside it
        const w = GL.wall(pt.x, gy, pt.z, E.c, r * .3, r, .55, .6, .6); if (w) w.hold = T - .6;
        GL.light(pt.x, gy, pt.z, E.c, r * 1.5, T, .3);
        const d = put('disc', pt.x, gy + .03, pt.z, T, E.scar, r * .3, r * .9, .3); d.o.ease = EASE.out3; d.o.fo = .8; order(d, 0); }
      column(pt.x, gy, pt.z, E, 1.3 + i * .3, 9, .3); impact('fire', pt.x, gy, pt.z, r * (.8 + .1 * i), 1 + i * .15, true); debris(pt.x, gy, pt.z, 3 + i, '#5a2a1a', 5);
      if (last) scar('fire', pt.x, gy, pt.z, r * .7, 3);
      break; }
    case 'phalanx': { // the blade points and a rank of stone spears rises ahead of her, advancing with each tick
      const adv = 1.5 + i * 2, cx = x + fx * adv, cz = z + fz * adv, rx = fz, rz = -fx;
      for (let k = -2; k <= 2; k++) { if (low && k % 2) continue; const px = cx + rx * k * .95, pz = cz + rz * k * .95; spike(px, y, pz, 2.3 + (k === 0 ? .5 : 0), .3, k % 2 ? ROCK(E) : E.hot, .6, Math.abs(k) * .03, a, .55); }
      GL.ring(cx, y, cz, E.c, .5, 2.6, .36, .1, .8); GL.light(cx, y, cz, E.c, 3, .45, .3); dust('earth', cx, y, cz, 4, 1.6, .6); debris(cx, y, cz, 3, E.deep, 4);
      GL.sparks(cx, y + .3, cz, E.hot, 8, 4, 4, a, 1.6, .5, .035, 1.5, 0, .9);
      const c = put('crack', cx, y + .05, cz, 2, E.scar, 1.2, 2.6, .8); c.o.ease = EASE.out3; c.o.fo = .6; c.o.ry = a; order(c, 0); variant(c, i % 2);
      break; }
    case 'sun': if (s.role === 'ULTIMATE' && s.el === 'fire') lastFireTick(s, i, n, x, y, z, list, tier, p); else sunTick(s, i, n, x, y, z, list, tier, p, E); break;
    case 'dome': domeTick(s, i, n, x, y, z, list, tier, p, E); break;
    default: impact(s.el, x, y, z, R * .6, 1, false);
  }
}
// ULTIMATE (The Last Fire, Crown of Daybreak): the blade raised to the dawn comes down and a sun stands over her. Tick 0 lights it
// (a wall of fire running out to the full reach, the sun's glow overhead for the whole cast, a lamp); every tick a pulse of light
// along the ground and a ray on the foes struck; the last one bursts and leaves the ground glowing
function sunTick(s, i, n, x, y, z, list, tier, p, E) {
  const g = VX.game(), R = s.range, last = i === n - 1, low = fxLow(), T = (s.dur || 6) + .8, K = GL.tierK(tier);
  if (i === 0) {
    GL.wall(x, y, z, E.c, .8, R, 2.6 * K, .7, .3); GL.glow(x, y + 4.6, z, E.c, 1.3, T, .6); GL.flare(x, y + 4.6, z, E.c, 1.9, .5, 1); GL.glow(x, y + 4.6, z, E.hot, .5, T, .9);
    GL.light(x, y, z, E.c, R * 1.2, T, .3); impact(s.el, x, y, z, R * .5, 1.3, true); GL.flash(x, y + 5, z, E.c, 34, .6, 18);
    g.shake?.(.3 + tier * .03); g.slowmo?.(.14, .3); g.hitstop?.(.05);
  }
  GL.ring(x, y, z, E.c, R * .15, R * (last ? 1.05 : .6 + .08 * i), last ? .7 : .5, .08, last ? 1 : .8);
  list.forEach((e, k) => { if (k < (low ? 1 : 2)) { column(e.pos.x, e.pos.y, e.pos.z, E, .8, 9, .32); if (!low) scar(s.el, e.pos.x, e.pos.y, e.pos.z, .9, 1.6); } });
  for (let k = 0; k < (low ? 3 : 6); k++) { const b = k * PI / 3 + i * .5, d = R * (.35 + .5 * Math.random()); burst(s.el, x + Math.sin(b) * d, y + .3, z + Math.cos(b) * d, 4, 0, PI * 2, .7); }
  if (last) { // the burst and the long afterglow
    GL.wall(x, y, z, E.c, R * .3, R * 1.05, 3 * K, .7, .4); GL.flare(x, y + 4.6, z, E.c, 2.4, .5, 1); GL.flash(x, y + 5, z, E.c, 36, .6, 18);
    scar(s.el, x, y, z, R * .3, 3.6); if (!low) for (let k = 0; k < 4; k++) { const b = k * PI / 2 + .6; scar(s.el, x + Math.sin(b) * R * .6, y, z + Math.cos(b) * R * .6, R * .16, 3); }
    g.shake?.(.34 + tier * .03);
  }
}
// ---------------------------------------------------------------- THE LAST FIRE (CP-021), the showpiece
// Roy 07.12 on the first strips: "the way the ULTIMATE looks in the campaign [the 06.12 version: a spiral of fire the size of the
// field, columns, a ring of flames] it has to look like that, only the graphics need to look more real". So this one is as large and
// as long as 06.12's, and built from fire, not from flat shapes: every flame is a small noisy lit body with a bright heart that
// rises, shrinks and cools (two particles), and the big forms are MANY of them in glow.js's one shared draw (no draw each):
//   the build-up (castStart .. the first blow): she leaps with the blade overhead; fire lit across the field in a closing spiral
//                runs IN to her, rings and a wall of flame close on her, embers are drawn up to the blade, a column climbs round her
//   the blow     she comes down with it: a pillar of fire from the ground to the sky, two walls of flame running out to the reach,
//                three crescents of fire whirling out, a front of flames racing over the whole field, sparks thrown and landing
//   the dominion for the skill's own 8 s (a stream, each frame, riding her): a ring of flames standing on the reach, a turning
//                spiral of fire with three arms over the field, a column round her, small fires and rising embers everywhere,
//                the sun burning over her with rays, smoke above
//   each tick    a wall of flame and a front of flames run out again, pillars of fire fall from the sky on the foes struck (and
//                on the field), each leaving a burning patch
//   the end      the last tick is the largest; the fires die down over 1.5 s, embers, smoke and the scorched ground stay
const F = { white: [1, .92, .6], hot: [1, .7, .22], body: [1, .42, .07], edge: [.6, .07, .02], smk0: [.2, .13, .1], smk1: [.05, .04, .04], char: [.1, .05, .035], glow: [1, .35, .05], pit: [.5, .08, .02] }; // (fire's tones)
const FIRE = '#ff5a16';
const SUN_H = 6.2, LEAP_H = 1.5, SPIN = 1.7;
// one tongue of flame at a point on the ground (flames.js: a sheet of fire standing there, sz its half width, the taller the faster
// it climbs (up), blown along (vx, vz)), and now and then the glow of its heat round its foot
function flame(x, y, z, sz, up, life, dly = 0, vx = 0, vz = 0) {
  FL.put(x, y, z, sz * (1 + Math.random() * .5), sz * (1.3 + up * .5) * (.7 + Math.random() * .8), life * 1.35, dly, vx * .45, 0, vz * .45);
  if (Math.random() < .22) GL.raw(x, y + sz * .6, z, vx * .4, .6, vz * .4, dly, life * .8, sz * 1.5, 1, 0, .2, F.body, F.edge, .4, 0, -1e4, .06);
}
// the ground a fire burned: a soft dark scorch (r m, life s) and the glow of the coals in it, cooling
function scorch(x, y, z, r, life, dl = 0) {
  for (let i = 0; i < 3; i++) GL.raw(x, y, z, 0, 0, 0, dl, life * (1 + i * .15), r * (1.2 + i * .3), 7, 0, 0, F.char, F.char, 1, 1, -1e4, .06);
  GL.raw(x, y, z, 0, 0, 0, dl, life * .6, r * .7, 7, 0, 0, F.glow, F.pit, .55, 0, -1e4, .06);
}
const ember = (x, y, z, vx, vy, vz, life, dly = 0) => GL.raw(x, y, z, vx, vy, vz, dly, life, .035, 2, -.06, 0, F.hot, F.edge, 1.5, 0, -1e4, .05);
const fspark = (x, y, z, a, sp, up, life, dly, fl) => GL.raw(x, y, z, Math.sin(a) * sp, up, Math.cos(a) * sp, dly, life, .04, 2, 1, 0, F.white, F.body, 1.5, 0, fl, .07);
const fsmoke = (x, y, z, sz, life, dly, up = 1.2) => GL.raw(x, y, z, rnd(.5), up, rnd(.5), dly, life, sz, 3, -.03, 1.4, F.smk0, F.smk1, 1, .4, -1e4, .06);
// a front of n flames running out from (x, z) over the whole circle of R in T s
function front(x, y, z, R, n, T) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()), d = 1 + q * (R - 1), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    flame(px, gyAt(px, pz, y), pz, .45 + Math.random() * .4, 2.4 + Math.random() * 2.2, .5 + Math.random() * .3, q * T, Math.sin(a) * 3, Math.cos(a) * 3); }
}
// a pillar of fire from the sky onto a point (dl: s after now), and the fire it leaves burning there
function pillar(x, y, z, dl, w = 1.5, n = 12) {
  const b = GL.beam(x + rnd(1.2), y + 17, z + rnd(1.2), x, y, z, FIRE, w, .55, .07); if (b) b.d = dl;
  const fl = y + .03;
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = Math.random() * w * .6; flame(x + Math.sin(a) * d, y, z + Math.cos(a) * d, .35 + Math.random() * .3, 3 + Math.random() * 4, .5 + Math.random() * .5, dl + .06 + Math.random() * .5); }
  for (let i = 0; i < n; i++) fspark(x, y + .3, z, Math.random() * 6.283, 3 + Math.random() * 6, 2 + Math.random() * 6, .5 + Math.random() * .4, dl + .06, fl);
  GL.ring(x, y, z, FIRE, .3, w * 2.2, .4, .12, 1, dl + .05); GL.light(x, y, z, FIRE, w * 2.4, 1.5, .5, dl + .05); scorch(x, y, z, w * 1.1, 2.6, dl + .05);
}
// her leap (visual: Player.fxLift, the hop the campaign's combo finisher uses): up with the blade through the build-up, hung at
// the top, down onto the first blow (cast share .5). One record, one updater; ends itself if the cast is cut
const LEAP = { on: false, host: null, p: null, v: 0, up: null };
LEAP.up = { fn: () => {
  const p = LEAP.p, t = p ? p.skillT : -1;
  if (!p || p.dead || t < 0 || t >= .5 || (p.fxLift > 0 && p.fxLift !== LEAP.v)) { if (p && p.fxLift === LEAP.v) p.fxLift = 0; LEAP.on = false; LEAP.v = 0; return false; }
  let h = 0; if (t > .07 && t < .36) { const k = (t - .07) / .29; h = 1 - (1 - k) * (1 - k); } else if (t >= .36 && t < .44) h = 1; else if (t >= .44) { const k = (t - .44) / .06; h = 1 - k * k; }
  LEAP.v = p.fxLift = Math.max(0, h) * LEAP_H; return true;
} };
function lastFireRise(s, p, T, tier) {
  const g = VX.game(), x = p.pos.x, y = p.pos.y, z = p.pos.z, R = s.range, m = fxLow() ? .5 : 1, c = FIRE;
  GL.light(x, y, z, c, R * .8, T + .2, .35); GL.flash(x, y + 2, z, c, 18, T + .2, 14);
  for (let i = 0; i < 3; i++) GL.ring(x, y, z, c, R * (.95 - i * .25), .6, T * (.9 - i * .12), .07, .9, i * T * .12);
  GL.wall(x, y, z, c, R * .75, 1.4, 1.5, T * 1.05, .3);
  for (let i = 0, n = Math.round(170 * m); i < n; i++) { const q = i / n, a = q * 15 + Math.random() * .8, d = R * .85 * (1 - q) + 1 + Math.random(), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    flame(px, gyAt(px, pz, y), pz, .26 + .3 * q + Math.random() * .15, 1.6 + 2.5 * q, .35 + Math.random() * .25, q * T * .85, -Math.sin(a) * 3, -Math.cos(a) * 3); }
  GL.gather(x, y + 2.2 + LEAP_H, z, c, Math.round(60 * m), R * .7, Math.max(.2, T), .05, 1.3);
  for (let i = 0, n = Math.round(70 * m); i < n; i++) { const a = Math.random() * 6.283, d = 1 + Math.random() * R * .6; ember(x + Math.sin(a) * d, y + .1, z + Math.cos(a) * d, -Math.sin(a) * d * .9, 2 + Math.random() * 3, -Math.cos(a) * d * .9, .5 + Math.random() * .5, Math.random() * T * .7); }
  for (let i = 0, n = Math.round(50 * m); i < n; i++) { const a = Math.random() * 6.283, d = 1.3 + Math.random() * .6; flame(x + Math.sin(a) * d, y, z + Math.cos(a) * d, .28 + Math.random() * .2, 4 + Math.random() * 3, .4, T * (.3 + .7 * Math.random()), Math.cos(a) * 2, -Math.sin(a) * 2); }
  GL.glow(x, y + SUN_H, z, c, .4, T * .5, 1, 3, T * .55);
  g.shake?.(.1);
  LEAP.p = p; if (!LEAP.on || LEAP.host !== g.updaters) { LEAP.on = true; LEAP.host = g.updaters; g.updaters.push(LEAP.up); }
}
// the dominion's stream: one record (one Last Fire burns at a time; a second cast takes it over), one updater, nothing allocated
const LF = { on: false, host: null, scene: null, p: null, t: 0, T: 8, R: 10, spin: 0, aR: 0, aV: 0, aC: 0, aF: 0, aE: 0, aS: 0, aK: 0, aL: 0, up: null };
function lastFireStep(dt) {
  const S = LF, g = VX.game(), p = S.p; dt = Math.min(dt, .1); S.t += dt;
  if (!g?.scene || g.scene !== S.scene || !p || S.t > S.T + 1.5) { S.on = false; return false; }
  const x = p.pos.x, y = p.pos.y, z = p.pos.z, R = S.R;
  const k = Math.min(1, S.t / .3) * (S.t > S.T ? Math.max(0, 1 - (S.t - S.T) / 1.5) : 1) * (fxLow() ? .5 : 1);
  S.spin += dt * SPIN;
  for (S.aR += dt * 200 * k; S.aR >= 1; S.aR--) { // the ring of flames on the reach, drifting round it
    const a = Math.random() * 6.283, d = R * (.97 + Math.random() * .06), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    flame(px, gyAt(px, pz, y), pz, .55 + Math.random() * .4, 2.4 + Math.random() * 2.8, .6 + Math.random() * .4, 0, Math.cos(a) * 1.6, -Math.sin(a) * 1.6); }
  for (S.aV += dt * 300 * k; S.aV >= 1; S.aV--) { // the spiral: three arms turning, each a line of flames riding it (blown along, leaning)
    const q = Math.random(), d = 1.8 + q * (R * .88 - 1.8), a = S.spin + ((Math.random() * 3) | 0) * 2.094 - d * .34 + rnd(.05), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, v = SPIN * d, sz = .42 + .35 * q + Math.random() * .2;
    FL.put(px, gyAt(px, pz, y), pz, sz * (1 + Math.random() * .4), sz * (1.6 + Math.random() * 1.6), .42 + Math.random() * .2, 0, Math.cos(a) * v, 0, -Math.sin(a) * v); }
  for (S.aC += dt * 30 * k; S.aC >= 1; S.aC--) { // the column round her
    const a = Math.random() * 6.283, d = 1.6 + Math.random() * .5; flame(x + Math.sin(a) * d, y, z + Math.cos(a) * d, .26 + Math.random() * .2, 5 + Math.random() * 3, .6, 0, Math.cos(a) * 2.5, -Math.sin(a) * 2.5); }
  for (S.aF += dt * 16 * k; S.aF >= 1; S.aF--) { // small fires on the field
    const a = Math.random() * 6.283, d = R * .92 * Math.sqrt(Math.random()), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; flame(px, gyAt(px, pz, y), pz, .22 + Math.random() * .2, 1.4 + Math.random(), .45 + Math.random() * .3); }
  for (S.aE += dt * 45 * k; S.aE >= 1; S.aE--) { // embers rising
    const a = Math.random() * 6.283, d = R * Math.sqrt(Math.random()); ember(x + Math.sin(a) * d, y + Math.random() * 1.5, z + Math.cos(a) * d, rnd(.8), 1.5 + Math.random() * 2.5, rnd(.8), 1.1 + Math.random()); }
  for (S.aK += dt * 3 * k; S.aK >= 1; S.aK--) fsmoke(x + rnd(R * .6), y + 3.5 + Math.random() * 2, z + rnd(R * .6), .9 + Math.random() * .6, 2, 0, 1.4);
  for (S.aS += dt * 9; S.aS >= 1; S.aS--) { // the sun over her: a burning heart, its corona, rays thrown from it
    const e = Math.min(1, k * 2);
    GL.raw(x + rnd(.3), y + SUN_H + rnd(.3), z + rnd(.3), 0, 0, 0, 0, .45, 2.1, 3, 0, .3, F.body, F.edge, .9 * e, .5, -1e4, .06);
    GL.raw(x, y + SUN_H + .05, z, 0, 0, 0, 0, .3, .95 + Math.random() * .12, 1, 0, .1, F.white, F.hot, .9 * e, 0, -1e4, .06);
    for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, u = rnd(1), h = Math.sqrt(1 - u * u), v = 9 + Math.random() * 5; GL.raw(x, y + SUN_H, z, Math.sin(a) * h * v, u * v, Math.cos(a) * h * v, 0, .3, .07, 2, 0, 0, F.white, F.body, 1.2 * e, 0, -1e4, .16); }
  }
  for (S.aL += dt * 3; S.aL >= 1; S.aL--) { GL.raw(x, y, z, 0, 0, 0, 0, .9, R * .5, 7, 0, 0, F.char, F.char, 1, .55 * Math.min(1, S.t), -1e4, .06); GL.light(x, y, z, FIRE, R * 1.15, .8, .22 * Math.min(1, k * 2)); } // (the ground under her charring, the field lit)
  return true;
}
LF.up = { fn: lastFireStep };
function lastFireTick(s, i, n, x, y, z, list, tier, p) {
  const g = VX.game(), R = s.range, last = i === n - 1, low = fxLow(), m = low ? .5 : 1, c = FIRE, K = GL.tierK(tier), fl = y + .03;
  if (i === 0) {
    const S = LF; S.p = p; S.t = 0; S.T = s.dur || 8; S.R = R; S.spin = 0; S.scene = g.scene; S.aR = S.aV = S.aC = S.aF = S.aE = S.aS = S.aK = S.aL = 0;
    if (!S.on || S.host !== g.updaters) { S.on = true; S.host = g.updaters; g.updaters.push(S.up); }
    const hw = GL.wall(x, y, z, FIRE, R * .9, R, 1.5 * K, 1, .5); if (hw) { hw.hold = S.T; hw.fol = p.pos; }
    g.shake?.(.45 + tier * .03); g.slowmo?.(.14, .3); g.hitstop?.(.05);
  }
  if (i === 0 || last) { // the blade's blow and the last burst: the pillar from the ground to the sky, the second wall, the whirl, the sparks
    const b = GL.beam(x, y, z, x, y + 18, z, c, last ? 4 : 3.4, .9, .12); if (b) b.hold = .3;
    const w2 = GL.wall(x, y, z, c, .5, R * (last ? 1.1 : .55), 2.2 * K, 1.1, .3); if (w2) w2.d = .12;
    for (let k = 0, q = Math.round(150 * m); k < q; k++) { const u = k / q, d = 1.2 + u * (R - 1.5), a = (k % 3) * 2.094 - d * .32 + rnd(.08), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, v = 3 + d * .6; // (the whirl: three arms of flame thrown out)
      flame(px, gyAt(px, pz, y), pz, .5 + .4 * u + Math.random() * .2, 2 + Math.random() * 2, .55 + Math.random() * .3, u * .3, Math.cos(a) * v, -Math.sin(a) * v); }
    for (let k = 0, q = Math.round((last ? 160 : 130) * m); k < q; k++) fspark(x, y + .4, z, Math.random() * 6.283, 5 + Math.random() * 11, 2 + Math.random() * 8, .6 + Math.random() * .6, Math.random() * .08, fl);
    for (let k = 0, q = Math.round(60 * m); k < q; k++) { const a = Math.random() * 6.283, d = .6 + Math.random() * 1.2; flame(x + Math.sin(a) * d, y, z + Math.cos(a) * d, .4 + Math.random() * .4, 6 + Math.random() * 5, .5 + Math.random() * .4, Math.random() * .25, Math.cos(a) * 2, -Math.sin(a) * 2); }
    for (let k = 0, q = Math.round((last ? 26 : 12) * m); k < q; k++) fsmoke(x + rnd(R * .5), y + 1.5 + Math.random() * 2, z + rnd(R * .5), .8 + Math.random() * .7, last ? 2.6 : 1.8, .3 + Math.random() * .6, 1.6);
    GL.flare(x, y + SUN_H, z, c, 2.6, .5, 1); GL.flash(x, y + 5, z, c, last ? 44 : 40, .7, 20);
  }
  // every tick: a wall of flame and a front of flames run out to the reach, rings of light under them, pillars from the sky
  GL.wall(x, y, z, c, .8, R, (i === 0 || last ? 3.4 : 2.6) * K, i === 0 || last ? .85 : .7, .45);
  GL.ring(x, y, z, c, .5, R, .6, .1, 1); GL.ring(x, y, z, '#ffe27a', .3, R * .8, .5, .05, .8, .08);
  front(x, y, z, R, Math.round((last ? 210 : i === 0 ? 180 : 100) * m), .6);
  for (let k = 0, q = low ? 2 : last ? 5 : 4; k < q; k++) { const e = list[k], a = Math.random() * 6.283, d = R * (.3 + .6 * Math.random()), px = e ? e.pos.x : x + Math.sin(a) * d, pz = e ? e.pos.z : z + Math.cos(a) * d;
    pillar(px, gyAt(px, pz, y), pz, .05 + k * .09, 1.5, low ? 6 : 12); }
  if (last) { // what stays: fires dying down, embers, the scorched ground
    scorch(x, y, z, R * .55, 5); scorch(x, y, z, R * .3, 5); if (!low) for (let k = 0; k < 5; k++) { const b = k * 1.257 + .6, d = R * (.5 + .25 * Math.random()), px = x + Math.sin(b) * d, pz = z + Math.cos(b) * d; scorch(px, gyAt(px, pz, y), pz, R * (.14 + .08 * Math.random()), 3.4 + Math.random()); }
    for (let k = 0, q = Math.round(130 * m); k < q; k++) { const a = Math.random() * 6.283, d = R * Math.sqrt(Math.random()), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, u = Math.random(); flame(px, gyAt(px, pz, y), pz, .55 - .3 * u, 1.8 - u, .7, .5 + u * 3.2); }
    for (let k = 0, q = Math.round(14 * m); k < q; k++) fsmoke(x + rnd(R * .7), y + .6, z + rnd(R * .7), .9 + Math.random() * .6, 2.4, 1 + Math.random() * 2, 1.1);
    for (let k = 0, q = Math.round(80 * m); k < q; k++) { const a = Math.random() * 6.283, d = R * Math.sqrt(Math.random()); ember(x + Math.sin(a) * d, y + .2, z + Math.cos(a) * d, rnd(.6), .8 + Math.random() * 1.6, rnd(.6), 1.4 + Math.random() * 1.4, Math.random() * 1.2); }
    g.shake?.(.5 + tier * .03);
  }
}
// ULTIMATE (Eclipse Dominion): a dominion of night. Tick 0 raises it (a wall of night running out to the reach and standing there
// for the whole cast, the dark floor, an eclipsed light over her); every tick a ring closes inward on her and matter is drawn in
// (the pull), thorns of night under the foes struck; the last one collapses
function domeTick(s, i, n, x, y, z, list, tier, p, E) {
  const g = VX.game(), R = s.range, last = i === n - 1, low = fxLow(), T = (s.dur || 6) + .8, K = GL.tierK(tier);
  if (i === 0) {
    const w = GL.wall(x, y, z, E.c, .8, R, 2.4 * K, .8, .2); if (w) w.hold = T - .8;
    const d = put('disc', x, y + .06, z, T, E.scar, R * .3, R * .95, .4); d.o.ease = EASE.out3; d.o.fi = .04; d.o.fo = .85; order(d, 0); lift(d, -.2);
    GL.glow(x, y + 4.6, z, E.c, 1.9, T, .7); GL.flare(x, y + 4.6, z, E.c, 2.6, .5, 1);
    impact('dark', x, y, z, R * .5, 1.3, true); GL.flash(x, y + 4, z, E.c, 26, .6, 16);
    g.shake?.(.3 + tier * .03); g.slowmo?.(.14, .3); g.hitstop?.(.05);
  }
  GL.ring(x, y, z, E.c, R, R * .12, .6, .07, .9); GL.gather(x, y + .8, z, E.c, low ? 10 : 22, R * .9, .55, .045, 1.1); // the pull
  list.forEach((e, j) => { if (j < (low ? 2 : 4)) { const sp = spike(e.pos.x, e.pos.y, e.pos.z, 1.8, .3, j % 2 ? E.c : E.deep, .5, j * .04); sp.o.fo = .5; if (j < 2) scar('dark', e.pos.x, e.pos.y, e.pos.z, .8, 1.4); } });
  for (let j = 0; j < (low ? 2 : 4); j++) { const b = j * PI / 2 + i * .5, d = R * (.3 + .6 * Math.random()); dust('dark', x + Math.sin(b) * d, y, z + Math.cos(b) * d, 1, .5, .7, 1.5); }
  if (last) {
    GL.wall(x, y, z, E.c, R, .6, 3 * K, .6, .6); GL.flare(x, y + 1.5, z, E.c, 3.2, .45, 1.1); GL.flash(x, y + 3, z, E.c, 30, .5, 16); // the collapse
    GL.ring(x, y, z, E.hot, .5, R, .7, .07, 1, .35); scar('dark', x, y, z, R * .3, 3.6);
    g.shake?.(.34 + tier * .03);
  }
}

// ---------------------------------------------------------------- BOSS: one blow on one foe (i of n)
export function boss(s, e, i, n, tier, p) {
  const g = VX.game(); if (!g?.scene) return;
  const E = E_(s), x = e.pos.x, y = e.pos.y, z = e.pos.z, last = i === n - 1, low = fxLow(), H = e.T?.height || 1.6, my = y + Math.min(1.4, H * .6), K = GL.tierK(tier);
  const px = p.pos.x, py = p.pos.y, pz = p.pos.z, a = Math.atan2(x - px, z - pz), fx = Math.sin(a), fz = Math.cos(a), D = Math.max(1.4, Math.hypot(x - px, z - pz));
  const sx = px + fx * 1.1, sy = py + 1.15, sz = pz + fz * 1.1; // (where her blade's point is at full reach: the rig's own tip is one frame behind, still drawn back, on the tick the lunge starts)
  GL.hit(e, E.c, last ? 1.4 : 1); GL.light(x, y, z, E.c, 1.8 + (last ? .8 : 0), .4, .35);
  switch (s.shape) {
    case 'mark': { // a thrust: the line of the lunge through the foe, and the mark it leaves burning over it
      GL.beam(sx, sy, sz, x + fx * .8, my, z + fz * .8, E.c, .42 * K, .22, .04); burst(s.el, x, my, z, 8, a, .9, 1);
      GL.glow(x, y + H + .6, z, E.c, .4, 1.4, .8); GL.flare(x, y + H + .6, z, E.c, 1, .3, 1); GL.ring(x, y, z, E.c, .3, 1.4, .5, .08, .8);
      break; }
    case 'fang': { // an overhead chop, raised again, and the heavier second: two burning fangs close through the foe
      chop(px, py, pz, a, D + .5, E, 1, K * (last ? 1.3 : 1), .36);
      if (!last) burst(s.el, x, my, z, 7, a, 1.6, .9);
      else { for (const sg of [-1, 1]) { const rx = fz * sg, rz = -fx * sg; spike(x + rx * 1.1, y, z + rz * 1.1, 2.6, .6, sg < 0 ? E.c : E.hot, .55, 0, Math.atan2(-rx, -rz), .5); }
        impact(s.el, x, y, z, 2.4, 1.2, true); debris(x, y, z, 3, '#5a2a1a', 4.5); scar(s.el, x, y, z, 1.4, 2.6); g.shake?.(.16); }
      break; }
    case 'chains': { // a cut, then ribbons of wind binding the foe: each tick another band whips round it
      if (i === 0) cut(px, py, pz, a, D + .6, E, s.el, 1, 1.8, K, .34);
      const A = GL.arc(x, y + .5 + (i % 3) * .4, z, a + i * 1.6, i % 2 ? E.hot : E.c, R_(e) + .25, R_(e) + .8, 5.8, .22, .6, .8, .1); if (A) { A.fol = e.pos; A.oy = .5 + (i % 3) * .4; A.spin = 9; A.hold = .25; A.roll = (i % 2 ? -.25 : .25); }
      burst('wind', x, my, z, 8, 0, PI * 2, .8); if (last) scar('wind', x, y, z, 1.3, 1.6);
      break; }
    case 'chainbreak': { // a rising cut, then the two wing cuts; the last shatters the chain: links and splinters thrown wide
      if (i === 0) chop(px, py, pz, a, D + .5, E, -1, K, .34); else cut(px, py, pz, a, D + .6, E, s.el, i % 2 ? 1 : -1, 1.9, K, .32);
      if (last) { GL.flare(x, my, z, E.c, 2.6, .28, 1.3); debris(x, y + .6, z, low ? 3 : 6, '#8a9aa0', 5, .16); GL.sparks(x, my, z, E.hot, 16, 7, 3, 0, PI * 2, .5, .03, 1, 0, 1.4); scar('wind', x, y, z, 1.5, 1.6); g.shake?.(.14); }
      else GL.sparks(x, my, z, E.hot, 6, 5, 4, a, 1.4, .4, .028, 1, 0, 1.3);
      break; }
    case 'beam': { // a thrust that is a ray: from her blade through the foe, wider each time; what it drives out behind the foe
      GL.beam(sx, sy, sz, x + fx * 1.5, my, z + fz * 1.5, E.c, (.5 + i * .22) * K, .24 + i * .04, .04); GL.flare(x, my, z, E.c, 1.2 + i * .5, .2);
      burst(s.el, x + fx * .4, my, z + fz * .4, 7 + i * 3, a, .8, 1 + i * .15);
      if (s.el === 'lightning') { if (last) bolt(x, y, z, E, 1); else VX.zig(x, y, z, 3, 1.2, E.hot, .16); }
      else if (last) { impact(s.el, x, y, z, 1.8, 1.1, true); scar(s.el, x, y, z, 1.3, 2.4); }
      break; }
    case 'spear': { // a lance sent from the blade: it crosses the gap as a streak with its tail of light and bursts on the foe
      GL.streak(sx, sy, sz, (x - sx) / D, (my - sy) / D, (z - sz) / D, E.hot, D, .09, .2, 0, 1.5); GL.beam(sx, sy, sz, x, my, z, E.c, (.26 + i * .08) * K, .2, .06);
      burst(s.el, x, my, z, 8, a, 1.4, 1); GL.flare(x, my, z, E.c, 1 + i * .3, .2);
      if (last) { if (s.el === 'dark') { const nail = spike(x, y + 3.2, z, 3.2, .34, E.c, 1.1, 0, 0, PI); nail.o.fo = .7; } // (Thanatos' Point: the nail driven down through it)
        else if (s.el === 'water') GL.sparks(x, my, z, E.hot, 12, 3, 5, 0, PI * 2, .7, .045, 1.5, 0, 1);
        scar(s.el, x, y, z, 1.2, 2); }
      break; }
    case 'hammer': { // the blade driven into the ground: one heavy blow under the foe (the ground breaks, rock flies), then two aftershocks
      if (i === 0) { impact('earth', x, y, z, 3, 1.3, true); for (let k = 0; k < (low ? 3 : 5); k++) { const b = k * 1.257; spike(x + Math.sin(b) * 1.5, y, z + Math.cos(b) * 1.5, 1.1 + Math.random() * .6, .45, k % 2 ? ROCK(E) : E.deep, .6, k * .02, b, .4); }
        debris(x, y, z, low ? 3 : 7, E.deep, 5.5, .3); scar('earth', x, y, z, 2, 3); GL.ring(px + fx * .8, py, pz + fz * .8, E.c, .2, 1.5, .3, .1, .8); g.shake?.(.2); }
      else { GL.ring(x, y, z, E.c, .5, 2 + i * .9, .5, .09, .85); for (let k = 0; k < (low ? 2 : 4); k++) { const b = k * PI / 2 + i, d = 1 + i * .5; spike(x + Math.sin(b) * d, y, z + Math.cos(b) * d, .8 + Math.random() * .5, .4, k % 2 ? ROCK(E) : E.deep, .5, k * .03, b, .35); } dust('earth', x, y, z, 4, 1.6, .6); }
      break; }
    case 'sun': { // one ray brought to a point: the chop calls a ray from the sky on the foe, wider each tick
      if (i === 0) chop(px, py, pz, a, Math.min(D + .5, 3), E, 1, K, .36);
      column(x, y, z, E, .6 + i * .45, 12, .32 + i * .06); GL.flare(x, my, z, E.c, 1.4 + i * .6, .24); GL.ring(x, y, z, E.c, .3, 1.6 + i * .7, .4, .09, .9);
      GL.rise(x, y + .3, z, E.c, 5 + i * 3, .8, 1.8, 1, .06, -.05, 0, 1.2);
      if (last) { GL.flash(x, y + 1.5, z, E.c, 24, .4, 12); scar('light', x, y, z, 1.6, 2.4); g.shake?.(.14); }
      break; }
    case 'mirror': { // a blow, then its echoes: her cut again from each side of the foe in turn, a pane of light standing where it came from
      if (i === 0) cut(px, py, pz, a, D + .6, E, s.el, 1, 1.9, K, .34);
      else { const sg = i % 2 ? 1 : -1, rx = fz * sg, rz = -fx * sg, ex = x + rx * 1.9, ez = z + rz * 1.9, b = Math.atan2(-rx, -rz);
        const A = GL.arc(ex, y + 1.05, ez, b, E.hot, .8, 2.3, 1.9, .14, .34, K, .25); if (A) A.dir = sg;
        GL.glow(ex, y + 1.2, ez, E.c, 1.5, .4, .8); GL.flare(ex, y + 1.3, ez, E.c, 1.2, .25); burst(s.el, x, my, z, 6, b, 1.4, .8);
        if (last) scar(s.el, x, y, z, 1.3, 2); }
      break; }
    default: { if (s.el === 'lightning' && last) bolt(x, y, z, E, 1); burst(s.el, x, my, z, 6 + tier * 3, a, 1.6, 1); }
  }
}
const R_ = (e) => (e.T?.radius || .6);
