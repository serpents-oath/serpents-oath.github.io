// SKILLS V2, package Z: the looks of the wizard's job 2 (the Magos' seven, the Oracle of Asclepius' seven, the rainbow road).
// The ultimate (wiz2_ult) is in ults.js. Same rules as looks1.js.
import { FX, LG, PAL, hit, body, gather, windup, sigilTele, shot, every, later, heroAt, feetOf, handOf, chest, feet, step, along, orbit, lifeOf, rnd, TAU } from './common.js';

const F_ = PAL.fire, I_ = PAL.frost, S_ = PAL.storm, E_ = PAL.earth, A_ = PAL.arcane, L_ = PAL.light, V_ = PAL.life, W_ = PAL.water, P_ = PAL.peacock, ST = PAL.star;
const over = (q, y) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });
const RAINBOW = ['#ff5a5a', '#ffa24a', '#ffe36a', '#7af07a', '#5ad8ff', '#6a8aff', '#c07aff'];
// a foe's own element, for the prism (its type's element if it has one, else arcane)
const EL_OF = { fire: 'fire', ice: 'frost', frost: 'frost', water: 'water', storm: 'storm', lightning: 'storm', earth: 'earth', poison: 'life', nature: 'life', holy: 'light', light: 'light', dark: 'shadow', shadow: 'shadow', void: 'arcane' };
const elOf = (f) => EL_OF[String(f?.T?.el || f?.T?.element || f?.el || '').toLowerCase()] || ['fire', 'frost', 'storm'][Math.abs((f?.id ?? 0) | 0) % 3];

export const LOOKS2 = {
  // a white bolt that tints to the target's element colour, a burst in that element
  wiz2_prism: { el: 'star', look: () => ({
    windup(c) { const F = FX(c), hf = c.rec.animation_spec.hit_frame_s; gather(F, 'star', handOf(c), hf); F.glow(handOf(c), { tex: 'shard', color: '#ffffff', size: .4, sy: 1.6, follow: handOf(c), life: hf, hold: true, spin: 3 }); },
    launch(c, from) {
      const F = FX(c), t = c.markTgt, el = elOf(t), P = PAL[el] || PAL.arcane, e = F.orb(from, { color: '#ffffff', core: '#ffffff', size: .16, pulse: 22, life: 3 }), get = () => (e.dead ? null : e.obj.position);
      c._prismEl = el; F.ribbon(get, { color: P[0], width: .1, len: 14, life: 3, colors: [RAINBOW[0], RAINBOW[2], RAINBOW[4], RAINBOW[6], P[0]] });
      F.motes({ n: 6, colors: RAINBOW, follow: get, loop: true, total: 2.6, life: [.2, .4], size: [.04, .07], drag: 2, at: () => ({ x: 0, y: 0, z: 0 }), vel: () => ({ x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(-1, 1) }) });
      return e;
    },
    contact(c, pos, foe) { const F = LG(c), at = foe ? chest(foe) : pos, el = c._prismEl || 'arcane'; hit(F, el, at, 1.2); F.glow(at, { tex: 'shard', color: '#ffffff', size: 1.2, sy: .25, rot: rnd(0, TAU), life: .25 }); F.glow(at, { tex: 'shard', color: '#ffffff', size: 1.2, sy: .25, rot: rnd(0, TAU), life: .25 }); },
  }) },
  // swirling snow and wind lines in a disc, frost on the ground, chill rings on foes
  wiz2_blizzard: { el: 'frost', look: () => ({
    windup: windup('frost', { up: 1.8 }),
    telegraph: sigilTele('hex', I_[0], { op: .45 }),
    zone(c, ctr, life) {
      const F = LG(c), r = c.e.radius || 5, C = { ...ctr };
      F.decal(C, { kind: 'frost', r: r * .95, life: life + .6, op: .75 }); F.pool(C, { r, color: I_[0], op: .2, life });
      F.motes({ n: 30, colors: [I_[1], I_[3], I_[0]], center: over(C, 0), loop: true, total: life, life: [.9, 1.4], size: [.05, .11], drag: 0, swirl: 1.6, gravity: 0, at: () => { const a = rnd(0, TAU), rr = r * Math.sqrt(rnd(.05, 1)); return { x: Math.cos(a) * rr, y: rnd(2.2, 3.4), z: Math.sin(a) * rr }; }, vel: () => ({ x: rnd(-.3, .3), y: rnd(-2.6, -1.8), z: rnd(-.3, .3) }) });
      for (let i = 0; i < 3; i++) { const t0 = performance.now(), R = r * (.45 + i * .2), a0 = i * 2.1; F.ribbon(() => { const t = (performance.now() - t0) / 1000, a = a0 + t * (2.4 - i * .4); return { x: C.x + Math.cos(a) * R, y: (C.y ?? 0) + .6 + i * .45, z: C.z + Math.sin(a) * R }; }, { color: I_[1], width: .07, len: 18, life, hold: true, op: .5, tail: 1.5 }); }
    },
    impact(c, h, ctr, foes) { const F = LG(c); for (const f of foes.slice(0, 5)) { F.ring(chest(f, .3), { color: I_[1], r0: .2, r1: .8, y: 0, life: .5, op: .7 }); hit(F, 'frost', chest(f), .45); } },
  }) },
  // a red forge-glyph telegraph, a falling molten rock with a trail, a crater with slag
  wiz2_meteor: { el: 'fire', look: () => ({
    windup: windup('fire', { up: 1.9 }),
    telegraph(c, pt, life) {
      const F = FX(c), r = c.e.radius || 3.5; F.sigil(pt, { kind: 'chaos', color: F_[2], r, life: life + .05, op: .65, spin: .4 }); F.ring(pt, { color: F_[0], r0: r, r1: r * .9, life, hold: true, op: .5 });
      const fall = Math.min(.42, life * .9), q0 = { x: pt.x - Math.sin(c.p.facing) * 4, y: (pt.y ?? 0) + 11, z: pt.z - Math.cos(c.p.facing) * 4 }, L = LG(c);
      later(L, Math.max(0, life - fall), () => { const o = L.orb(q0, { color: F_[0], core: F_[3], size: .55, tongue: true, life: fall, upd: (en, kk, obj) => { const u = kk * kk; obj.position.set(q0.x + (pt.x - q0.x) * u, q0.y + ((pt.y ?? 0) + .4 - q0.y) * u, q0.z + (pt.z - q0.z) * u); } }); L.ribbon(() => (o.dead ? null : o.obj.position), { color: F_[2], width: .4, len: 14, life: fall + .2 }); });
    },
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 3.5;
      F.glow(over(ctr, .6), { color: F_[3], size: 4, life: .25 }); F.glow(over(ctr, .8), { color: F_[0], size: 3, life: .6 });
      F.ring(ctr, { color: F_[0], r0: .4, r1: r * 1.1, life: .5 }); F.decal(ctr, { kind: 'crack', r: r * .8, life: 3.5, add: false, op: .85 }); F.decal(ctr, { kind: 'scorch', r: r * .9, life: 3.5 });
      F.burst(over(ctr, .4), { n: 16, colors: [F_[1], F_[0], F_[3]], speed: 6, up: 1.4, gravity: 9, drag: .6, life: [.6, 1], size: [.08, .16] });
      F.burst(over(ctr, .3), { n: 8, colors: [E_[3], E_[1]], speed: 4, up: 1.6, gravity: 12, drag: .3, add: false, life: [.6, .9], size: [.08, .14], grow: 1 });
      for (const f of foes.slice(0, 5)) hit(F, 'fire', chest(f), .6);
    },
  }) },
  // a thin white telegraph dot, a thick jagged bolt from above, a scorch mark
  wiz2_lightning: { el: 'storm', look: () => ({
    windup: windup('storm', { up: 1.9 }),
    telegraph(c, pt, life) { const F = FX(c); F.pool(pt, { r: .5, color: S_[1], op: .8, life: life + .05, pulse: 20 }); F.ring(pt, { color: S_[0], r0: 1.4, r1: .3, life, op: .6 }); },
    impact(c, h, ctr, foes) {
      const F = LG(c), top = over(ctr, 13);
      F.bolt(top, over(ctr, 0), { width: .32, segs: 11, jag: .9, life: .3, refork: 30 }); F.bolt(top, over(ctr, 0), { width: .12, segs: 11, jag: 1.4, life: .22, color: '#ffffff' });
      F.glow(over(ctr, .5), { color: S_[1], size: 3.2, life: .2 }); F.decal(ctr, { kind: 'scorch', r: 1.3, life: 2.6 }); F.ring(ctr, { color: S_[0], r0: .2, r1: 2, life: .3 });
      F.burst(over(ctr, .3), { n: 12, colors: [S_[1], S_[0]], speed: 7, up: .5, gravity: 0, drag: 6, life: [.15, .3], size: [.05, .09] });
      for (const f of foes.slice(0, 3)) hit(F, 'storm', chest(f), .5);
    },
  }) },
  // a 5 m ring of ice pillars round her, foes frozen into it
  wiz2_ring: { el: 'frost', look: () => ({
    windup: windup('frost', { up: .9 }),
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 5, at = feet(c.p);
      F.crystals(at, { n: 16, r, ring: true, h: 1.9, w: .3, lean: .15, life: 2.6, riseT: .1, shatter: true });
      F.ring(at, { color: I_[0], r0: r * .3, r1: r, life: .45 }); F.decal(at, { kind: 'frost', r: r * 1.05, life: 2.8, op: .6 });
      F.motes({ n: 16, colors: [I_[1], I_[3]], center: at, life: [.5, .9], size: [.05, .1], drag: 1, at: (i) => { const a = i / 16 * TAU; return { x: Math.cos(a) * r, y: rnd(.2, 1.6), z: Math.sin(a) * r }; }, vel: () => ({ x: rnd(-.4, .4), y: rnd(.1, .6), z: rnd(-.4, .4) }) });
      for (const f of foes.slice(0, 6)) { F.crystals(feet(f), { n: 3, r: .3, h: 1.2, w: .28, life: 1.6, lean: .1 }); hit(F, 'frost', chest(f), .5); }
    },
  }) },
  // a lion-headed flame shape, a continuous fire cone, smoke
  wiz2_chimera: { el: 'fire', look: () => ({
    windup(c) { const F = FX(c), hf = c.rec.animation_spec.hit_frame_s, mouth = () => over(step(c.p.pos, c.p.facing, .9), 1.35); gather(F, 'fire', handOf(c), hf); F.glow(mouth, { tex: 'tongue', color: F_[0], size: 1.1, sy: 1.2, follow: mouth, life: hf, hold: true, grow: 1.5, pulse: 8 }); F.glow(mouth, { color: F_[2], size: 1.6, follow: mouth, life: hf, hold: true, grow: 1.4 }); },
    impact(c, h, ctr, foes, i) {
      const F = LG(c), p = c.p, R = c.e.range || 8, arc = c.e.arc || 1.6;
      if (i === 0) {
        const left = Math.max(.4, c.end - (c.t ?? 0)), mouth = () => (p.dead ? null : over(step(p.pos, p.facing, .9), 1.3));
        F.glow(mouth, { tex: 'tongue', color: F_[1], size: 1.4, sy: 1.1, follow: mouth, life: left, hold: true, pulse: 14, rot: Math.PI / 2 });
        F.glow(mouth, { color: F_[0], size: 2.2, follow: mouth, life: left, hold: true, pulse: 9, op: .7 });
        F.motes({ n: 34, colors: [F_[1], F_[0], F_[3], F_[2]], follow: mouth, loop: true, total: left, life: [.35, .6], size: [.12, .24], grow: 2.2, drag: .8, gravity: -1.5, at: () => ({ x: 0, y: 0, z: 0 }), vel: () => { const a = p.facing + rnd(-arc / 2.4, arc / 2.4), s = rnd(R * 1.3, R * 1.9); return { x: Math.sin(a) * s, y: rnd(-.6, .6), z: Math.cos(a) * s }; } });
        F.motes({ n: 10, colors: ['#4a3e3a', '#2e2624'], follow: mouth, loop: true, total: left, add: false, life: [.7, 1.1], size: [.25, .4], grow: 2.5, drag: .6, gravity: -1.2, op: .35, at: () => ({ x: 0, y: .3, z: 0 }), vel: () => { const a = p.facing + rnd(-arc / 3, arc / 3), s = rnd(R * .7, R); return { x: Math.sin(a) * s, y: rnd(.4, 1), z: Math.cos(a) * s }; } });
        F.decal(step(p.pos, p.facing, R * .55), { kind: 'scorch', r: R * .45, sx: 1.3, rot: along(p.facing), life: left + 2, op: .7 });
      }
      for (const f of foes.slice(0, 4)) hit(F, 'fire', chest(f), .4);
    },
  }) },
  // a violet comet with a long sparkling tail, a homing curve, a burst
  wiz2_comet: { el: 'star', look: () => ({
    windup: windup('arcane', { up: 1.7 }),
    launch(c, from) {
      const F = FX(c), e = F.orb(from, { color: A_[0], core: '#ffffff', size: .26, pulse: 16, life: 3 }), get = () => (e.dead ? null : e.obj.position);
      F.ribbon(get, { color: A_[0], width: .26, len: 30, life: 3, tail: 1.6 }); F.ribbon(get, { color: ST[0], width: .1, len: 22, life: 3 });
      F.motes({ n: 16, colors: [ST[1], ST[0], A_[1]], follow: get, loop: true, total: 2.6, life: [.4, .8], size: [.04, .09], drag: 2, at: () => ({ x: rnd(-.15, .15), y: rnd(-.15, .15), z: rnd(-.15, .15) }), vel: () => ({ x: rnd(-.5, .5), y: rnd(-.2, .5), z: rnd(-.5, .5) }), shape: (u) => (1 - u) * (.6 + .4 * Math.sin(u * 40)) });
      return e;
    },
    contact(c, pos, foe) { const F = LG(c), at = foe ? chest(foe) : pos; hit(F, 'arcane', at, 1.3); F.ring(at, { color: A_[0], r0: .2, r1: 1.6, y: 0, life: .45, op: .7 }); F.burst(at, { n: 12, colors: [ST[1], ST[0]], speed: 4, up: .5, gravity: 1, life: [.4, .8], size: [.05, .1] }); },
  }) },
  // a green-gold beam with a serpent spiral along it, pulses of light (the healing current, from heaven onto her)
  wiz2_touch: { el: 'life', look: () => ({
    windup(c) {
      const F = FX(c), hf = c.rec.animation_spec.hit_frame_s, len = Math.max(.5, c.end - .1), top = () => over(c.p.pos, 6), base = () => over(c.p.pos, .1);
      gather(F, 'life', handOf(c, 1, 1.7), hf);
      F.beam(top, base, { color: V_[0], core: V_[3], width: .55, life: len, hold: true, wobble: 7 });
      const t0 = performance.now(); F.ribbon(() => { const t = (performance.now() - t0) / 1000, u = (t * .7) % 1, a = t * 7; return { x: c.p.pos.x + Math.cos(a) * .5, y: c.p.pos.y + 5.6 - u * 5.4, z: c.p.pos.z + Math.sin(a) * .5 }; }, { color: V_[3], width: .09, len: 26, life: len, hold: true });
      every(F, Math.floor(len / .35), .35, () => F.ring(feet(c.p), { color: V_[0], r0: .2, r1: 1.1, life: .5, op: .6 }));
    },
    impact(c) { const F = LG(c); F.glow(heroAt(c), { color: V_[3], size: 2.2, life: .5 }); F.rise(feet(c.p), { r: .6, n: 10, colors: [V_[1], V_[0]], h: 2 }); },
  }) },
  // a gold hex shell round her with a faint gorgon face, cracks near break
  wiz2_aegis: { el: 'light', look: () => ({
    windup: windup('light'),
    impact(c) {
      const F = LG(c), d = lifeOf(c), get = heroAt(c, .5), face = () => { const q = get(); return q ? step(q, c.p.facing, 1.02, .1) : null; };
      F.shell(get, { r: 1.08, sy: 1.15, mode: 2, color: L_[2], color2: L_[1], life: d, follow: get, op: .6, out: .08 });
      F.sigil(face, { kind: 'eye', color: L_[0], r: .38, vertical: true, follow: face, faceFn: () => c.p.facing, life: d, spin: 0, op: .35, out: .1 });
      F.ring(feet(c.p), { color: L_[0], r0: .3, r1: 1.7, life: .45 });
      c.kit.raw.add(null, d, (e, k) => { if (k > .8 && !e.cr) { e.cr = 1; for (let i = 0; i < 4; i++) F.glow(get, { tex: 'shard', color: L_[1], size: .55, sy: .18, rot: rnd(0, TAU), life: d * .2, follow: get }); } });
    },
  }) },
  // a small green serpent coiled round her arm, motes rising, a leaping arc at the end
  wiz2_coil: { el: 'life', look: () => ({
    windup: windup('life'),
    impact(c) {
      const F = LG(c), d = lifeOf(c), t0 = performance.now(), arm = () => (c.p.dead ? null : hand(c, -1, 1.05)), coilAt = () => { const q = arm(); if (!q) return null; const t = (performance.now() - t0) / 1000, a = t * 6; return { x: q.x + Math.cos(a) * .17, y: q.y + Math.sin(t * 2) * .2, z: q.z + Math.sin(a) * .17 }; };
      const body = () => { if (c.p.dead) return null; const t = (performance.now() - t0) / 1000, a = t * 5, u = (Math.sin(t * 1.6) + 1) / 2; return { x: c.p.pos.x + Math.cos(a) * .62, y: c.p.pos.y + .25 + u * 1.5, z: c.p.pos.z + Math.sin(a) * .62 }; };
      F.sigil(feetOf(c), { kind: 'asclepius', color: V_[0], r: 1.1, follow: feetOf(c), life: d, spin: -.3, op: .7, out: .12 });
      F.ribbon(body, { color: V_[2], width: .17, len: 22, life: d, hold: true, tail: .7 }); F.glow(body, { color: V_[3], size: .55, follow: body, life: d, hold: true, op: .85 });
      F.ribbon(coilAt, { color: V_[2], width: .08, len: 16, life: d, hold: true, tail: .8 });
      F.glow(coilAt, { color: V_[0], size: .45, follow: coilAt, life: d, hold: true, op: .8 });
      F.rise(feet(c.p), { follow: feetOf(c), r: .45, n: 8, colors: [V_[1], V_[0]], h: 1.6, loop: true, total: d, size: [.04, .08] });
      c.kit.raw.add(null, d, (e, k) => { if (k > .94 && !e.arc) { e.arc = 1; const a = arm(); if (a) F.burst(a, { n: 8, colors: [V_[0], V_[3]], speed: 2.4, up: 2, gravity: 6, life: [.4, .7], size: [.05, .1] }); } });
    },
  }) },
  // a single white eye rune circling her that closes when it is spent
  wiz2_prophecy: { el: 'light', look: () => ({
    windup: windup('light', { up: 1.9 }),
    impact(c) { const F = LG(c), d = lifeOf(c), at = orbit(heroAt(c, .75), .75, 1.3); F.sigil(feetOf(c), { kind: 'eye', color: L_[1], r: 1.1, follow: feetOf(c), life: d, spin: .2, op: .6, out: .1 }); F.sigil(at, { kind: 'eye', color: '#ffffff', r: .42, vertical: true, follow: at, faceFn: () => c.p.facing + Math.PI, life: d, spin: 0, op: .9, out: .15 }); F.glow(at, { color: L_[1], size: .7, follow: at, life: d, hold: true, op: .4 }); F.glow(heroAt(c, 1.05)(), { color: '#ffffff', size: 1.6, life: .4 }); },
  }) },
  // a golden translucent dome with sun rays, projectiles bursting into sparks on it
  wiz2_dome: { el: 'sun', look: () => ({
    windup: windup('sun', { up: 1.8 }),
    impact(c, h, ctr) {
      const F = LG(c), d = lifeOf(c), r = c.e.radius || 4, C = { ...ctr };
      F.shell(C, { dome: true, r, sy: .85, color: PAL.sun[0], color2: PAL.sun[1], life: d, op: .55, mode: 2 });
      F.sigil(C, { kind: 'sun', color: PAL.sun[0], r: r * .9, life: d, spin: .15, op: .55, out: .1 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; F.pillar({ x: C.x + Math.cos(a) * r * .55, y: C.y, z: C.z + Math.sin(a) * r * .55 }, { color: PAL.sun[0], core: PAL.sun[1], r: .08, h: 3.2, life: d, op: .5, rise: true }); }
      every(F, Math.floor(d / .6), .6, () => { const a = rnd(0, TAU), b = rnd(.2, 1.2); F.burst({ x: C.x + Math.cos(a) * r * Math.cos(b), y: (C.y ?? 0) + r * .85 * Math.sin(b), z: C.z + Math.sin(a) * r * Math.cos(b) }, { n: 4, colors: [PAL.sun[1], PAL.sun[0]], speed: 2, up: .4, gravity: 2, life: [.2, .4], size: [.04, .08] }); });
    },
  }) },
  // small white wings at her heels, wind streaks while she moves
  wiz2_sandals: { el: 'light', look: () => ({
    windup: windup('light', { up: .5 }),
    impact(c) {
      const F = LG(c), d = lifeOf(c);
      for (const sd of [-1, 1]) { const heel = () => (c.p.dead ? null : { x: c.p.pos.x - Math.sin(c.p.facing) * .18 + Math.cos(c.p.facing) * .16 * sd, y: c.p.pos.y + .22, z: c.p.pos.z - Math.cos(c.p.facing) * .18 - Math.sin(c.p.facing) * .16 * sd }); F.glow(heel, { tex: 'tongue', color: '#ffffff', size: .32, sy: 1.6, follow: heel, life: d, hold: true, rot: sd * 1.1, pulse: 12, op: .85 }); }
      F.ribbon(() => (c.p.dead ? null : over(c.p.pos, .35)), { color: '#ffffff', width: .12, len: 16, life: d, hold: true, op: .45 });
      F.burst(over(c.p.pos, .3), { n: 10, colors: ['#ffffff', L_[1]], speed: 2.2, up: .3, gravity: 0, life: [.3, .5], size: [.04, .08] });
    },
  }) },
  // a white ring wave, the ills dissolving on her, enemy blessings' sigils shattering
  wiz2_dispel: { el: 'light', look: () => ({
    windup: windup('light'),
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 6, at = feet(c.p);
      F.ring(at, { color: '#ffffff', r0: .3, r1: r, life: .55 }); F.ring(at, { color: L_[0], r0: .2, r1: r * .75, life: .7, op: .5 });
      F.glow(heroAt(c), { color: '#ffffff', size: 2, life: .3 });
      F.motes({ n: 6, colors: ['#3a2a40', '#1a1424'], add: false, center: over(at, 1), life: [.6, 1], size: [.1, .16], grow: .2, at: () => ({ x: rnd(-.35, .35), y: rnd(0, .6), z: rnd(-.35, .35) }), vel: () => ({ x: rnd(-.2, .2), y: rnd(.6, 1.1), z: rnd(-.2, .2) }) });
      for (const f of foes.slice(0, 5)) for (let i = 0; i < 3; i++) F.glow(chest(f, .9), { tex: 'shard', color: A_[1], size: .4, sy: .5, rot: rnd(0, TAU), life: .4, vel: { x: rnd(-1.5, 1.5), y: rnd(.5, 2), z: rnd(-1.5, 1.5) } });
    },
  }) },
  // a seven-colour ribbon arc, prism sparkles at the landing
  wiz2_mob: { el: 'star', look: () => ({
    dashStart(c) { const F = LG(c), get = () => (c.p.dead ? null : over(c.p.pos, .9 + (c.p.lift || 0))); RAINBOW.forEach((col, i) => { const off = (i - 3) * .07; F.ribbon(() => { const q = get(); return q ? { x: q.x, y: q.y + off, z: q.z } : null; }, { color: col, width: .06, len: 26, life: 1.1, taper: false }); }); F.burst(over(c.p.pos, .3), { n: 8, colors: RAINBOW, speed: 2, up: .5, gravity: 2, life: [.3, .5], size: [.05, .09] }); },
    land(c, pos) { const F = LG(c); F.burst(over(pos, .4), { n: 16, colors: RAINBOW, speed: 3.6, up: .9, gravity: 4, life: [.4, .8], size: [.05, .1] }); F.ring(pos, { color: '#ffffff', r0: .3, r1: 1.8, life: .45 }); for (let i = 0; i < 4; i++) F.glow(over(pos, rnd(.4, 1.4)), { tex: 'shard', color: RAINBOW[i * 2], size: .5, sy: 1.6, rot: rnd(0, TAU), life: .5 }); },
  }) },
};
const hand = (c, side, up) => handOf(c, side, up)();
