// SKILLS V2, package Z: the wizard's elements, each with a language of its own so they never read as one recoloured burst
// (Roy 05.11: "each element must read distinctly"):
//   fire    orange-gold, embers that RISE and curl, flame tongues, scorch on the ground, a warm bloom
//   frost   cyan-white, glints that FALL like snow, rhombus shards, standing crystals, a frost-flower decal
//   storm   white-blue, jagged bolts that re-fork, sparks that snap outward fast and die fast, no smoke
//   earth   ochre, dust that rolls low and settles (normal blending: matter, not light), pebbles with weight, cracks
//   arcane  Hecate's violet, rune circles and Greek letters, motes that spiral inward
//   light   Apollo's / Helios' gold, vertical rays and pillars, a halo bloom, motes that hang and twinkle
//   life    Asclepius' gold-green, motes that drift upward slowly, leaves and serpent coils, a moss / meadow ground
//   water   silver-blue, droplets thrown up in arcs that fall, ripple rings
//   time    clock-gold, clock faces, ticking motes on a circle, gears
//   chaos   all three elements in turn, a torn violet void
//   shadow  black-violet (normal-blended dark motes under a violet rim), wisps that are pulled
import { rnd, TAU } from './fx.js';

export const PAL = {
  fire: ['#ff7a2a', '#ffc860', '#ff4a1a', '#fff0c0'], frost: ['#8fe8ff', '#e8fbff', '#4ab8ff', '#ffffff'], storm: ['#cfe4ff', '#ffffff', '#7fa8ff', '#b8d0ff'],
  earth: ['#d8a860', '#8a6a40', '#f0d8a0', '#5a4630'], arcane: ['#b07aff', '#e6d0ff', '#7a4aff', '#ffffff'], light: ['#ffd76a', '#fff6d8', '#f0b040', '#ffffff'],
  life: ['#8ef0a0', '#e8ffd8', '#3ac87a', '#ffe08a'], water: ['#7fe0ff', '#d8f8ff', '#2a9ad8', '#ffffff'], time: ['#f0d080', '#fff2c8', '#b08a40', '#ffffff'],
  chaos: ['#ff6a3a', '#8fe8ff', '#cfe4ff', '#b07aff'], shadow: ['#a060ff', '#3a1060', '#e0c0ff', '#160a24'], sun: ['#ffcf4a', '#fff2b0', '#ff9a2a', '#ffffff'],
  peacock: ['#3ad8c0', '#ffe08a', '#2a8aff', '#a0ffd8'], blood: ['#ff4a3a', '#ffc070', '#a01a2a', '#fff0d0'], star: ['#e8e0ff', '#ffffff', '#9ab0ff', '#ffe8a0'],
};
// the hit of an element on a point (pos at chest height), s = scale
export function hit(F, el, pos, s0 = 1) {
  const P = PAL[el] || PAL.arcane, s = s0 * 1.5; // (x1.5: a hit reads at the game's camera, Roy 05.11 sheets)
  switch (el) {
    case 'fire':
      F.glow(pos, { color: P[0], size: 1.6 * s, life: .35 });
      F.burst(pos, { n: 10 * s, colors: [P[0], P[1], P[2]], speed: 2.2 * s, up: 1.2, gravity: -2.5, drag: 2.5, life: [.4, .8], size: [.08, .16] });
      F.glow({ x: pos.x, y: pos.y + .2, z: pos.z }, { tex: 'tongue', color: P[1], size: .7 * s, sy: 1.6, life: .3 });
      break;
    case 'frost':
      F.glow(pos, { color: P[0], size: 1.3 * s, life: .3 });
      F.burst(pos, { n: 10 * s, colors: [P[1], P[0], P[3]], speed: 2.6 * s, up: .6, gravity: 3, drag: 1.5, life: [.4, .8], size: [.06, .12] });
      for (let i = 0; i < 3; i++) F.glow({ x: pos.x + rnd(-.3, .3), y: pos.y + rnd(-.2, .3), z: pos.z + rnd(-.3, .3) }, { tex: 'shard', color: P[1], size: .45 * s, sy: 1.8, rot: rnd(0, TAU), life: .35 });
      break;
    case 'storm':
      F.glow(pos, { color: P[1], size: 1.2 * s, life: .18 });
      for (let i = 0; i < 3; i++) { const a = rnd(0, TAU), L = rnd(.5, 1) * s; F.bolt(pos, { x: pos.x + Math.cos(a) * L, y: pos.y + rnd(-.4, .5), z: pos.z + Math.sin(a) * L }, { width: .08, segs: 4, jag: .15, life: .16 }); }
      F.burst(pos, { n: 8 * s, colors: [P[1], P[0]], speed: 5 * s, up: .3, gravity: 0, drag: 6, life: [.15, .3], size: [.05, .09] });
      break;
    case 'earth':
      F.burst({ x: pos.x, y: pos.y - .8, z: pos.z }, { n: 8 * s, colors: [P[0], P[1], P[2]], speed: 2 * s, up: .2, gravity: 1, drag: 2.5, add: false, life: [.6, 1], size: [.18, .3], grow: 1.6 });
      F.burst(pos, { n: 6 * s, colors: [P[3], P[1]], speed: 2.5, up: 1.4, gravity: 12, drag: .5, add: false, life: [.5, .8], size: [.06, .1], grow: 1 });
      break;
    case 'life': case 'light': case 'sun':
      F.glow(pos, { color: P[0], size: 1.3 * s, life: .45 });
      F.motes({ n: 8 * s, colors: [P[1], P[0], P[3]], center: pos, life: [.6, 1.1], size: [.06, .12], drag: .5, at: () => ({ x: rnd(-.4, .4), y: rnd(-.4, .2), z: rnd(-.4, .4) }), vel: () => ({ x: rnd(-.2, .2), y: rnd(.6, 1.4), z: rnd(-.2, .2) }), shape: (u) => Math.sin(Math.PI * u) });
      break;
    case 'water':
      F.burst(pos, { n: 10 * s, colors: [P[1], P[0], P[3]], speed: 2, up: 2.2, gravity: 9, drag: .3, life: [.5, .8], size: [.06, .12] });
      F.ring({ x: pos.x, y: pos.y, z: pos.z }, { color: P[0], r0: .2, r1: 1.2 * s, life: .5 });
      break;
    case 'time':
      F.sigil({ x: pos.x, y: pos.y, z: pos.z }, { kind: 'clock', color: P[0], r: .7 * s, vertical: true, face: F.c.p.facing, life: .5, spin: -2 });
      F.burst(pos, { n: 6 * s, colors: [P[1], P[0]], speed: 1.2, up: .2, gravity: 0, drag: 2, life: [.4, .7], size: [.05, .1] });
      break;
    case 'shadow':
      F.glow(pos, { color: P[0], size: 1.1 * s, life: .35 });
      F.burst(pos, { n: 8 * s, colors: [P[3], P[1]], speed: 1.6, up: .4, gravity: -.6, drag: 2, add: false, life: [.5, .9], size: [.12, .22], grow: 1.5 });
      break;
    case 'chaos':
      hit(F, ['fire', 'frost', 'storm'][Math.floor(rnd(0, 3))], pos, s0 * .8); F.glow(pos, { color: PAL.arcane[0], size: 1.2 * s, life: .3 });
      break;
    default: // arcane
      F.glow(pos, { color: P[0], size: 1.3 * s, life: .35 });
      F.motes({ n: 9 * s, colors: [P[1], P[0], P[3]], center: pos, life: [.35, .6], size: [.06, .12], drag: 0, swirl: 5, at: () => { const a = rnd(0, TAU); return { x: Math.cos(a) * .9 * s, y: rnd(-.3, .3), z: Math.sin(a) * .9 * s }; }, vel: (i, st) => ({ x: -st.x * 1.6, y: 0, z: -st.z * 1.6 }) });
  }
}
// the gathering in her hand while she winds up (each element its own: embers curl up, frost condenses, sparks crawl...)
export function gather(F, el, getPos, life) {
  const P = PAL[el] || PAL.arcane;
  F.glow(getPos, { color: P[0], size: .55, life, follow: getPos, hold: true, pulse: el === 'storm' ? 40 : 9, grow: 1.5 });
  const inward = el !== 'fire' && el !== 'earth';
  F.motes({ n: 8, colors: [P[1], P[0]], follow: getPos, life: [.25, .45], size: [.04, .08], dur: Math.max(.1, life - .3), drag: 0,
    at: () => { const a = rnd(0, TAU), b = rnd(-1, 1); return inward ? { x: Math.cos(a) * .6, y: b * .4, z: Math.sin(a) * .6 } : { x: rnd(-.08, .08), y: 0, z: rnd(-.08, .08) }; },
    vel: (i, st) => (inward ? { x: -st.x * 2.2, y: -st.y * 2.2, z: -st.z * 2.2 } : { x: rnd(-.2, .2), y: rnd(.6, 1.2), z: rnd(-.2, .2) }) });
}
// a projectile body per element
export function body(F, el, from, o = {}) {
  const P = PAL[el] || PAL.arcane;
  const e = F.orb(from, { color: P[0], core: P[3] || '#ffffff', size: (o.size ?? (el === 'storm' ? .16 : .22)) * 1.4, tongue: el === 'fire', pulse: el === 'storm' ? 45 : 18, life: 3 });
  const get = () => (e.dead ? null : e.obj.position);
  F.ribbon(get, { color: P[o.trail ?? 0], width: (o.w ?? .14) * 1.4, len: o.len ?? 14, life: 3, keep: false });
  if (el === 'fire') F.motes({ n: 10, colors: [P[1], P[0]], follow: get, life: [.3, .6], size: [.05, .1], drag: 1, gravity: -2, loop: true, total: 2.6, at: () => ({ x: rnd(-.1, .1), y: 0, z: rnd(-.1, .1) }), vel: () => ({ x: rnd(-.4, .4), y: rnd(.2, .8), z: rnd(-.4, .4) }) });
  if (el === 'frost') F.motes({ n: 8, colors: [P[1], P[3]], follow: get, life: [.3, .5], size: [.04, .08], drag: 1, gravity: 2, loop: true, total: 2.6, at: () => ({ x: rnd(-.1, .1), y: 0, z: rnd(-.1, .1) }), vel: () => ({ x: rnd(-.3, .3), y: rnd(-.2, .3), z: rnd(-.3, .3) }) });
  return e;
}
