// SKILLS V2, package Z: the looks of the wizard's job 1 (the Initiate's fifteen, shared by both callings). One entry per record:
// { el: the element (its sound family and palette), look(ctx) -> runStd hooks over QUIET }. Each follows its record's
// vfx_spec.motif (catalog/wizard.js) in the soft kit (fx.js): glows, ribbons, runes and round soft motes, never a square.
import { FX, LG, PAL, hit, body, gather, windup, sigilTele, shot, every, heroAt, feetOf, handOf, tgtOf, chest, feet, step, along, orbit, lifeOf, rnd, TAU } from './common.js';

const F_ = PAL.fire, I_ = PAL.frost, S_ = PAL.storm, E_ = PAL.earth, A_ = PAL.arcane, L_ = PAL.light, V_ = PAL.life, W_ = PAL.water;

export const LOOKS1 = {
  // a thin orange needle of fire with a short ember trail, a tiny burn mark
  wiz1_needle: { el: 'fire', look: () => ({
    windup: windup('fire'),
    ...shot('fire', { size: .2, w: .16, len: 14, trail: 1.3, s: .9, hit: (F, at) => F.decal(at, { kind: 'scorch', r: .45, life: 1.4, op: .7 }) }),
  }) },
  // three cyan ice shards, rime rings drawn on the foe
  wiz1_shards: { el: 'frost', look: () => ({
    windup(c) { const F = FX(c), hf = c.rec.animation_spec.hit_frame_s; for (let i = 0; i < 3; i++) F.glow(orbit(handOf(c), .22, 7, 0, i / 3 * TAU), { tex: 'shard', color: I_[1], size: .28, sy: 1.8, life: hf, hold: true, follow: orbit(handOf(c), .22, 7, 0, i / 3 * TAU) }); },
    launch(c, from) { const F = FX(c), e = F.orb(from, { color: I_[0], core: '#ffffff', size: .13, pulse: 10, life: 3 }), get = () => (e.dead ? null : e.obj.position); F.glow(get, { tex: 'shard', color: I_[1], size: .4, sy: 2, follow: get, hold: true, life: 3, rot: Math.PI / 2 }); F.ribbon(get, { color: I_[0], width: .07, len: 9, life: 3 }); return e; },
    contact(c, pos, foe) { const F = LG(c), at = foe ? chest(foe) : pos; hit(F, 'frost', at, .7); F.ring(at, { color: I_[1], r0: .25, r1: .7, y: 0, life: .7, op: .8 }); F.ring({ x: at.x, y: at.y - .35, z: at.z }, { color: I_[0], r0: .2, r1: .6, y: 0, life: .8, op: .6 }); },
  }) },
  // an orange fire orb with a smoke trail, a burst ring and a scorch mark
  wiz1_fireball: { el: 'fire', look: () => ({
    windup(c) { const F = FX(c), hf = c.rec.animation_spec.hit_frame_s; gather(F, 'fire', handOf(c), hf); F.glow(handOf(c), { tex: 'tongue', color: F_[1], size: .5, sy: 1.5, follow: handOf(c), life: hf, hold: true, grow: 1.6 }); },
    launch(c, from) {
      const F = FX(c), e = body(F, 'fire', from, { size: .3, w: .22, len: 16 }), get = () => (e.dead ? null : e.obj.position);
      F.motes({ n: 8, colors: ['#5a4a44', '#3a302c'], add: false, follow: get, loop: true, total: 2.6, life: [.5, .8], size: [.18, .3], grow: 2.2, drag: 1, gravity: -.8, op: .45, at: () => ({ x: rnd(-.1, .1), y: 0, z: rnd(-.1, .1) }), vel: () => ({ x: rnd(-.2, .2), y: rnd(.1, .4), z: rnd(-.2, .2) }) });
      return e;
    },
    contact(c, pos, foe) { const F = LG(c), at = foe ? chest(foe) : pos; hit(F, 'fire', at, 1.4); F.ring(at, { color: F_[0], r0: .3, r1: c.e.radius || 2.5, life: .45 }); F.decal(at, { kind: 'scorch', r: 1.5, life: 3 }); F.glow(at, { color: F_[3], size: 2.4, life: .2 }); },
  }) },
  // a white-blue forked bolt jumping between three foes, crackle sparks
  wiz1_static: { el: 'storm', look: () => ({
    windup: windup('storm', { up: 1.6 }),
    impact(c, h, ctr, foes) {
      const F = LG(c), from = h?.cond === 'others' && c.primary ? chest(c.primary) : hand(c);
      for (const f of foes) { F.bolt(from, chest(f), { width: .1, segs: 7, jag: .32, life: .28 }); hit(F, 'storm', chest(f), .8); }
      if (!foes.length && h?.cond !== 'others') F.bolt(from, step(c.p.pos, c.p.facing, 6, 1.2), { width: .08, segs: 7, jag: .4, life: .2 });
    },
  }) },
  // an ochre crack line, a sharp stone spike, falling pebbles
  wiz1_spike: { el: 'earth', look: () => ({
    windup: windup('earth', { up: .9 }),
    telegraph(c, pt, life) { const F = FX(c); F.decal(pt, { kind: 'crack', r: 1.1, life: life + .5, op: .8 }); F.motes({ n: 5, colors: [E_[0], E_[1]], add: false, center: pt, life: [.3, .5], size: [.06, .1], gravity: 6, dur: life, at: () => ({ x: rnd(-.5, .5), y: .05, z: rnd(-.5, .5) }), vel: () => ({ x: 0, y: rnd(1, 2), z: 0 }) }); },
    impact(c, h, ctr) { const F = LG(c); F.decal(ctr, { kind: 'crack', r: 1.5, life: 1.6, op: .85 }); F.crystals(ctr, { n: 5, r: .4, h: 2.5, w: .42, lean: .16, color: E_[1], color2: E_[2], add: false, life: 1.3, riseT: .06, shatter: true }); hit(F, 'earth', { x: ctr.x, y: ctr.y + 1, z: ctr.z }, 1); F.ring(ctr, { color: E_[0], r0: .2, r1: 1.4, life: .4, add: false, op: .6 }); },
  }) },
  // a rolling wall of flame in a cone, embers, burnt ground
  wiz1_cascade: { el: 'fire', look: () => ({
    windup: windup('fire'),
    impact(c, h, ctr, foes) {
      const F = LG(c), p = c.p, f = p.facing, R = c.e.range || 7, arc = c.e.arc || 1.6;
      for (let j = 0; j < 5; j++) { const a = f - arc / 2 + arc * (j + .5) / 5; for (let d = 1; d <= 3; d++) { const q = step(p.pos, a, R * d / 3.3, .5); F.glow(q, { tex: 'tongue', color: d === 3 ? F_[2] : F_[0], size: .9, sy: 1.7, life: .3 + d * .1 }); } }
      F.motes({ n: 18, colors: [F_[1], F_[0], F_[3]], center: { x: p.pos.x, y: p.pos.y + .7, z: p.pos.z }, life: [.4, .8], size: [.08, .16], drag: 1.6, gravity: -2, at: () => ({ x: Math.sin(f) * .6, y: 0, z: Math.cos(f) * .6 }), vel: () => { const a = f + rnd(-arc / 2, arc / 2), s = rnd(6, 11); return { x: Math.sin(a) * s, y: rnd(0, 1.5), z: Math.cos(a) * s }; } });
      F.decal(step(p.pos, f, R * .55), { kind: 'scorch', r: R * .45, sx: 1.2, rot: along(f), life: 2.6, op: .7 });
      for (const e of foes.slice(0, 5)) hit(F, 'fire', chest(e), .6);
    },
  }) },
  // a flat ring of frost expanding, standing ice crystals, freeze blocks on chilled foes
  wiz1_nova: { el: 'frost', look: () => ({
    windup: windup('frost', { up: .8 }),
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 4, at = feet(c.p);
      F.ring(at, { color: I_[0], r0: .4, r1: r, life: .5 }); F.ring(at, { color: I_[1], r0: .2, r1: r * .8, life: .65, op: .6 });
      F.decal(at, { kind: 'frost', r: r * .85, life: 2.4 }); F.crystals(at, { n: 9, r: r * .75, ring: true, h: .8, w: .18, life: 1.6, lean: .45 });
      F.burst({ x: at.x, y: at.y + .3, z: at.z }, { n: 14, colors: [I_[1], I_[3]], speed: 5, up: .2, gravity: 2, drag: 2.5, life: [.4, .7], size: [.05, .1] });
      for (const e of foes.slice(0, 6)) if (e.slowT > 0 || e._sv2st?.chill) F.crystals(feet(e), { n: 4, r: .35, h: 1.4, w: .3, life: 1.2, lean: .15 });
    },
  }) },
  // a gold-green column of light, rising motes, a + over her
  wiz1_heal: { el: 'life', look: () => ({
    windup: windup('life', { up: 1.5 }),
    impact(c) { const F = LG(c), at = feet(c.p); F.pillar(at, { color: V_[0], core: V_[1], r: .6, h: 3.2, life: .9 }); F.rise(at, { r: .6, n: 12, colors: [V_[1], V_[0], V_[3]], h: 2.4 }); F.glyph(over(at, 2.2), '+', { color: V_[3], size: .5, life: 1 }); F.ring(at, { color: V_[0], r0: .3, r1: 1.2, life: .6 }); },
  }) },
  // a translucent violet hex bubble, a ripple when raised, cracks near the end
  wiz1_ward: { el: 'arcane', look: () => ({
    impact(c) {
      const F = LG(c), d = lifeOf(c), get = heroAt(c, .5);
      F.shell(get, { r: 1.05, sy: 1.15, mode: 2, color: A_[0], color2: A_[1], life: d, follow: get, op: .85, out: .08 }); F.sigil(feetOf(c), { kind: 'hex', color: A_[0], r: 1.1, follow: feetOf(c), life: d, spin: .3, op: .6, out: .08 });
      F.ring(feet(c.p), { color: A_[0], r0: .3, r1: 1.6, life: .45 });
      c.kit.raw.add(null, d, (e, k) => { if (k > .8 && !e.cr) { e.cr = 1; for (let i = 0; i < 3; i++) F.glow(get, { tex: 'shard', color: A_[1], size: .5, sy: .2, rot: rnd(0, TAU), life: d * .2, follow: get }); } });
    },
  }) },
  // gentle green motes rising, a slow pulse ring each tick
  wiz1_renew: { el: 'life', look: () => ({
    windup: windup('life'),
    impact(c) { const F = LG(c), d = lifeOf(c); F.sigil(feetOf(c), { kind: 'leaf', color: V_[0], r: 1.15, follow: feetOf(c), life: d, spin: .35, op: .7, out: .12 }); F.glow(heroAt(c, .5), { color: V_[1], size: 1.9, follow: heroAt(c, .5), life: d, hold: true, pulse: 2, op: .35 }); F.rise(feetOf(c)(), { follow: feetOf(c), loop: true, total: d, r: .6, n: 14, colors: [V_[0], V_[1]], h: 2, life: [1, 1.6], size: [.09, .16] }); every(F, Math.floor(d), 1, () => F.ring(feet(c.p), { color: V_[0], r0: .2, r1: 1, life: .7, op: .5 })); },
  }) },
  // two small gold owl runes orbiting at chest height
  wiz1_athena: { el: 'light', look: () => ({
    windup: windup('light', { up: 1.6 }),
    impact(c) { const F = LG(c), d = lifeOf(c); for (let i = 0; i < 2; i++) { const at = orbit(heroAt(c, .62), .65, 1.6, 0, i * Math.PI); F.sigil(at, { kind: 'owl', color: L_[0], r: .2, vertical: true, follow: at, faceFn: () => c.p.facing + Math.PI, life: d, spin: 0, op: .9, out: .08 }); } F.burst(heroAt(c)(), { n: 10, colors: [L_[1], L_[0]], speed: 2, up: .6, gravity: -1, life: [.5, .8], size: [.05, .1] }); },
  }) },
  // a ripple of silver water, the ills dissolving off her
  wiz1_cleanse: { el: 'water', look: () => ({
    windup: windup('water'),
    impact(c) { const F = LG(c), at = feet(c.p); F.ring(at, { color: W_[0], r0: .2, r1: 1.6, life: .6 }); F.ring(at, { color: W_[1], r0: .1, r1: 1.1, life: .8, op: .6 }); F.burst(over(at, .3), { n: 10, colors: [W_[1], W_[0]], speed: 1.6, up: 2.4, gravity: 9, drag: .3, life: [.5, .8], size: [.05, .1] }); F.motes({ n: 6, colors: ['#3a2a40', '#1a1424'], add: false, center: over(at, 1), life: [.6, 1], size: [.1, .16], grow: .2, drag: 1, at: () => ({ x: rnd(-.35, .35), y: rnd(0, .6), z: rnd(-.35, .35) }), vel: () => ({ x: rnd(-.2, .2), y: rnd(.6, 1.1), z: rnd(-.2, .2) }) }); },
  }) },
  // a gold sigil ring under her feet
  wiz1_aegis: { el: 'light', look: () => ({
    windup: windup('light', { up: .9 }),
    impact(c) { const F = LG(c), d = lifeOf(c); F.sigil(feetOf(c), { kind: 'shield', color: L_[0], r: .95, follow: feetOf(c), life: d, spin: .25, op: .75, out: .1 }); F.ring(feet(c.p), { color: L_[1], r0: .2, r1: 1.4, life: .5 }); F.glow(heroAt(c), { color: L_[0], size: 1.6, life: .4 }); },
  }) },
  // a floating violet lantern, a soft light disc, revealed foes outlined
  wiz1_lantern: { el: 'arcane', look: () => ({
    windup: windup('arcane', { up: 1.7 }),
    zone(c, ctr, life) {
      const F = LG(c), r = c.e.radius || 6, t0 = performance.now(), lamp = () => ({ x: ctr.x, y: (ctr.y ?? 0) + 2.1 + Math.sin((performance.now() - t0) / 500) * .12, z: ctr.z });
      F.pool(ctr, { r, color: A_[0], op: .28, life, pulse: 2 }); F.ring(ctr, { color: A_[1], r0: r * .95, r1: r, life, hold: true, op: .35 });
      F.orb(lamp(), { color: A_[0], core: A_[1], size: .2, pulse: 4, life, upd: (e, k, o) => { const q = lamp(); o.position.set(q.x, q.y, q.z); } });
      F.glow(lamp, { color: A_[0], size: 2.4, life, follow: lamp, hold: true, pulse: 3, op: .5 });
      F.rise(ctr, { r: r * .8, n: 12, colors: [A_[1], A_[0]], h: 1, loop: true, total: life, size: [.04, .08] });
    },
    impact(c, h, ctr, foes) { const F = LG(c); for (const e of foes.slice(0, 6)) F.shell(() => (e.dead ? null : chest(e, .5)), { r: .7, sy: 1.4, color: A_[0], life: 2, follow: () => (e.dead ? null : chest(e, .5)), op: .5 }); },
  }) },
  // violet rune rings at both points, a thin line between
  wiz1_mob: { el: 'arcane', look: () => ({
    dashStart(c) { const F = LG(c), at = feet(c.p); c._from = { ...at }; F.sigil(at, { color: A_[0], r: .9, life: .7, spin: 2 }); F.burst(over(at, 1), { n: 10, colors: [A_[1], A_[0]], speed: 2, up: .4, gravity: 0, life: [.3, .5], size: [.06, .1] }); },
    dashEnd(c, pos) { const F = LG(c); F.sigil(pos, { color: A_[0], r: .9, life: .7, spin: -2 }); if (c._from) F.beam(over(c._from, 1), over(pos, 1), { color: A_[0], core: A_[1], width: .08, life: .35 }); F.glow(over(pos, 1), { color: A_[1], size: 1.4, life: .3 }); },
  }) },
};
const hand = (c) => handOf(c)();
const over = (q, y) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });
