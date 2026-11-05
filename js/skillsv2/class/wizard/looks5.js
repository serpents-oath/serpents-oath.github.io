// SKILLS V2, package Z: the looks of the wizard's job 5 (the Voice of Chaos' seven, the Herald of Elysium's seven, the
// starfall). The ultimate (wiz5_ult) is in ults.js. Same rules as looks1.js.
import { FX, LG, PAL, hit, body, gather, windup, sigilTele, shot, every, later, heroAt, feetOf, handOf, chest, feet, step, along, orbit, lifeOf, rnd, TAU } from './common.js';

const F_ = PAL.fire, I_ = PAL.frost, S_ = PAL.storm, A_ = PAL.arcane, L_ = PAL.light, V_ = PAL.life, C_ = PAL.chaos, D_ = PAL.shadow, ST = PAL.star, SU = PAL.sun;
const over = (q, y) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });
const TRI = ['fire', 'frost', 'storm'];

export const LOOKS5 = {
  // a white-core flame with gold edges, a heat shock-ring, lingering white fire
  wiz5_flame: { el: 'fire', look: () => ({
    windup(c) { const F = FX(c), hf = c.rec.animation_spec.hit_frame_s; gather(F, 'fire', handOf(c), hf); F.glow(handOf(c), { color: '#ffffff', size: .5, follow: handOf(c), life: hf, hold: true, grow: 2.2, pulse: 12 }); F.ring(feet(c.p), { color: SU[0], r0: 1.6, r1: .3, life: hf, linear: true, op: .5 }); },
    launch(c, from) { const F = FX(c), e = F.orb(from, { color: SU[0], core: '#ffffff', size: .36, tongue: true, pulse: 18, life: 3 }), get = () => (e.dead ? null : e.obj.position); F.ribbon(get, { color: SU[0], width: .3, len: 18, life: 3 }); F.ribbon(get, { color: '#ffffff', width: .1, len: 12, life: 3 }); return e; },
    contact(c, pos, foe) {
      const F = LG(c), at = foe ? chest(foe) : pos, gnd = foe ? feet(foe) : pos;
      hit(F, 'fire', at, 1.5); F.glow(at, { color: '#ffffff', size: 2.6, life: .2 }); F.ring(gnd, { color: SU[0], r0: .3, r1: 3, life: .5 });
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, q = { x: gnd.x + Math.cos(a) * .5, y: (gnd.y ?? 0) + .3, z: gnd.z + Math.sin(a) * .5 }; F.glow(q, { tex: 'tongue', color: i % 2 ? '#ffffff' : SU[1], size: .45, sy: 1.8, life: 2, hold: true, pulse: 9 + i }); }
      F.decal(gnd, { kind: 'scorch', r: 1.2, life: 2.8 });
    },
  }) },
  // a white-blue disc going still (frost creeping), freeze blocks, a synchronized shatter
  wiz5_zero: { el: 'frost', look: () => ({
    windup: windup('frost', { up: 1.8 }),
    telegraph(c, pt, life) { const F = FX(c), r = c.e.radius || 5; F.decal(pt, { kind: 'frost', r, life: life + .3, growRate: 1 / Math.max(.2, life), op: .7 }); F.ring(pt, { color: I_[1], r0: r, r1: r * .95, life, hold: true, op: .6 }); },
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 5;
      F.decal(ctr, { kind: 'frost', r, life: 2.4 }); F.pool(ctr, { r, color: I_[3], op: .4, life: 1.4 }); F.ring(ctr, { color: '#ffffff', r0: .4, r1: r, life: .5 });
      for (const f of foes.slice(0, 6)) F.crystals(feet(f), { n: 5, r: .4, h: 1.7, w: .34, lean: .08, life: 1.3, riseT: .05, shatter: true });
      later(F, 1.1, () => { for (const f of foes.slice(0, 6)) if (!f.dead) F.burst(chest(f), { n: 10, colors: [I_[1], I_[3], I_[0]], speed: 5, up: .6, gravity: 7, drag: 1, life: [.4, .7], size: [.05, .1] }); F.glow(over(ctr, .8), { color: I_[3], size: 3.5, life: .2 }); });
    },
  }) },
  // dark clouds above, six thick bolts landing in sequence, scorch marks
  wiz5_zeus: { el: 'storm', look: () => ({
    windup(c) {
      const F = FX(c), hf = c.rec.animation_spec.hit_frame_s, at = step(c.p.pos, c.p.facing, 5), left = Math.max(1, c.end + .3);
      gather(F, 'storm', handOf(c, 1, 2), hf);
      F.motes({ n: 18, colors: ['#3a3e4e', '#2a2c38', '#4a5060'], add: false, center: over(at, 9), loop: true, total: left, life: [1.4, 2], size: [1.2, 2], grow: 1.4, drag: 0, op: .55, swirl: .3, at: () => ({ x: rnd(-5, 5), y: rnd(-.4, .4), z: rnd(-5, 5) }), vel: () => ({ x: rnd(-.2, .2), y: 0, z: rnd(-.2, .2) }), shape: (u) => Math.sin(Math.PI * u) });
      every(F, Math.floor(left / .3), .3, () => { if (Math.random() < .5) F.glow(over(at, 9 + rnd(-.3, .3)), { color: S_[0], size: rnd(1.5, 3), life: .12 }); });
    },
    impact(c, h, ctr, foes) {
      const F = LG(c);
      for (const f of foes.slice(0, 2)) { const g2 = feet(f), top = over(g2, 12); F.bolt(top, over(g2, 0), { width: .3, segs: 11, jag: .9, life: .28, refork: 30 }); F.bolt(top, over(g2, 0), { width: .1, segs: 9, jag: 1.3, life: .2, color: '#ffffff' }); F.decal(g2, { kind: 'scorch', r: 1, life: 2.6 }); F.glow(over(g2, .5), { color: S_[1], size: 2.6, life: .18 }); hit(F, 'storm', chest(f), .6); }
    },
  }) },
  // a swirling multi-colour rift, each pulse a different element's burst
  wiz5_rift: { el: 'chaos', look: () => ({
    windup: windup('chaos', { up: 1.8 }),
    telegraph: sigilTele('chaos', C_[3], { op: .45 }),
    zone(c, ctr, life) {
      const F = LG(c), r = c.e.radius || 4, C = { ...ctr };
      F.decal(C, { kind: 'rift', r: r * .7, life: life + .5, add: true, op: .75 }); F.sigil(C, { kind: 'chaos', color: C_[3], r: r * .9, life, spin: 1.4, op: .6 });
      F.motes({ n: 24, colors: C_, center: C, loop: true, total: life, life: [.7, 1.1], size: [.06, .12], drag: 0, swirl: 3, at: () => { const a = rnd(0, TAU); return { x: Math.cos(a) * r * rnd(.3, 1), y: rnd(.1, .4), z: Math.sin(a) * r * rnd(.3, 1) }; }, vel: () => ({ x: 0, y: rnd(.6, 1.6), z: 0 }) });
      F.glow(over(C, .4), { color: C_[3], size: r * 1.2, sy: .35, life, hold: true, pulse: 3, op: .35 });
    },
    impact(c, h, ctr, foes, i) { const F = LG(c), el = TRI[i % 3]; F.ring(ctr, { color: PAL[el][0], r0: .4, r1: (c.e.radius || 4) * .9, life: .35 }); for (const f of foes.slice(0, 4)) hit(F, el, chest(f), .5); },
  }) },
  // fire, frost and storm orbs spiralling inward round the foe, a tri-colour burst
  wiz5_convergence: { el: 'chaos', look: () => ({
    windup(c) {
      windup('chaos', { up: 1.8 })(c); const t = c.markTgt; if (!t) return;
      const F = FX(c), hf = c.rec.animation_spec.hit_frame_s, t0 = performance.now(), last = Math.max(hf, c.end - .05);
      TRI.forEach((el, i) => { const at = () => { if (t.dead) return null; const q = chest(t), k = Math.min(1, (performance.now() - t0) / 1000 / last), a = i * TAU / 3 + k * 9, rr = 2.4 * (1 - k * .85); return { x: q.x + Math.cos(a) * rr, y: q.y + .3 * Math.sin(a * 2), z: q.z + Math.sin(a) * rr }; }; F.orb(at(), { color: PAL[el][0], core: PAL[el][3] || '#ffffff', size: .2, life: last, upd: (e, k, o) => { const q = at(); if (q) o.position.set(q.x, q.y, q.z); } }); F.ribbon(at, { color: PAL[el][0], width: .1, len: 14, life: last, hold: true }); });
    },
    impact(c, h, ctr, foes, i) { const F = LG(c); for (const f of foes.slice(0, 1)) { hit(F, TRI[i % 3], chest(f), .9); if (i === 2) { for (let k = 0; k < 3; k++) F.glow(chest(f), { color: PAL[TRI[k]][0], size: 3 - k * .6, life: .35 }); F.ring(feet(f), { color: C_[3], r0: .3, r1: 2.4, life: .5 }); } } },
  }) },
  // a black-violet beam with a white core; the foe's outline flickers with missing pixels
  wiz5_unmaking: { el: 'shadow', look: () => ({
    windup: windup('shadow', { up: 1.4 }),
    impact(c, h, ctr, foes, i) {
      const F = LG(c), f = foes[0] || c.markTgt; if (!f) return;
      if (i === 0) {
        const left = Math.max(.4, c.end - (c.t ?? 0)), from = () => (c.p.dead ? null : handOf(c)()), to = () => (f.dead ? null : chest(f));
        F.beam(from, to, { color: D_[3], add: false, width: .5, life: left, hold: true, op: .7 }); F.beam(from, to, { color: D_[0], core: '#ffffff', width: .3, life: left, hold: true, wobble: 14 });
        F.shell(to, { r: .75, sy: 1.5, color: D_[0], color2: '#ffffff', follow: to, life: left, op: .5, flicker: true });
        F.motes({ n: 14, colors: [D_[3], D_[1]], add: false, follow: to, loop: true, total: left, life: [.3, .6], size: [.08, .14], drag: 1, at: () => ({ x: rnd(-.4, .4), y: rnd(-.6, .6), z: rnd(-.4, .4) }), vel: () => ({ x: rnd(-1, 1), y: rnd(-.2, .6), z: rnd(-1, 1) }) });
      }
      F.glow(chest(f), { color: D_[2], size: 1, life: .15 });
    },
  }) },
  // two pale violet echo orbs orbiting; one leaves with each echoed spell
  wiz5_echo: { el: 'arcane', look: () => ({
    windup: windup('arcane'),
    impact(c) { const F = LG(c), d = lifeOf(c); F.sigil(feetOf(c), { kind: 'chaos', color: '#c8b0ff', r: 1.15, follow: feetOf(c), life: d, spin: -.4, op: .6, out: .1 }); for (let i = 0; i < 2; i++) { const at = orbit(heroAt(c, .7), .85, 2.6, 0, i * Math.PI); F.glow(at, { color: '#c8b0ff', size: .9, follow: at, life: d, hold: true, op: .6 }); F.orb(at(), { color: '#d8c8ff', core: '#ffffff', size: .24, pulse: 6, life: d, upd: (e, k, o) => { const q = at(); if (q) o.position.set(q.x, q.y, q.z); } }); F.ribbon(at, { color: '#c8b0ff', width: .06, len: 10, life: d, hold: true }); } F.ring(feet(c.p), { color: A_[1], r0: .3, r1: 1.4, life: .4 }); },
  }) },
  // a gold pillar of light on the foe, a green ring healing allies near it
  wiz5_judgment: { el: 'light', look: () => ({
    windup: windup('light', { up: 2 }),
    telegraph(c, pt, life) { const F = FX(c); F.sigil(pt, { kind: 'sun', color: L_[0], r: c.e.radius || 5, life: life + .05, op: .5, spin: .5 }); F.pool(pt, { r: 1.2, color: L_[1], op: .6, life }); },
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 5;
      F.pillar(ctr, { color: L_[0], core: '#ffffff', r: 1.1, h: 10, life: .9, riseT: .06 }); F.glow(over(ctr, 1), { color: L_[1], size: 3.5, life: .3 });
      F.ring(ctr, { color: V_[0], r0: .5, r1: r, life: .7 }); F.ring(ctr, { color: L_[0], r0: .3, r1: r * .6, life: .5 });
      F.motes({ n: 14, colors: [L_[1], L_[0], '#ffffff'], center: ctr, life: [.5, .9], size: [.05, .1], drag: .5, at: () => { const a = rnd(0, TAU); return { x: Math.cos(a) * rnd(0, 1), y: rnd(0, 4), z: Math.sin(a) * rnd(0, 1) }; }, vel: () => ({ x: rnd(-.3, .3), y: rnd(1, 3), z: rnd(-.3, .3) }) });
      for (const f of foes.slice(0, 6)) hit(F, 'light', chest(f), .6);
    },
  }) },
  // golden rain over 12 m, the ills washing off
  wiz5_panacea: { el: 'light', look: () => ({
    windup: windup('light', { up: 2 }),
    impact(c) {
      const F = LG(c), at = feet(c.p), r = Math.min(8, c.e.radius || 12);
      F.motes({ n: 40, colors: [L_[1], L_[0], '#ffffff'], center: over(at, 0), life: [.7, 1.1], size: [.05, .09], drag: 0, dur: 1.2, at: () => { const a = rnd(0, TAU), rr = r * Math.sqrt(rnd(0, 1)); return { x: Math.cos(a) * rr, y: rnd(4, 5.5), z: Math.sin(a) * rr }; }, vel: () => ({ x: 0, y: -6, z: 0 }), shape: (u) => Math.min(1, u * 6) * (1 - u * .4) });
      every(F, 6, .25, () => { const a = rnd(0, TAU), rr = r * Math.sqrt(rnd(0, 1)); F.ring({ x: at.x + Math.cos(a) * rr, y: at.y, z: at.z + Math.sin(a) * rr }, { color: L_[1], r0: .1, r1: .7, life: .5, op: .6 }); });
      F.ring(at, { color: L_[0], r0: .4, r1: c.e.radius || 12, life: .8, op: .5 });
      F.motes({ n: 6, colors: ['#3a2a40', '#1a1424'], add: false, center: over(at, 1), life: [.6, 1], size: [.1, .16], grow: .2, at: () => ({ x: rnd(-.35, .35), y: rnd(0, .6), z: rnd(-.35, .35) }), vel: () => ({ x: rnd(-.2, .2), y: rnd(-1, -.4), z: rnd(-.2, .2) }) });
    },
  }) },
  // a white-gold burst ring from her (no screen flash), blind marks on foes
  wiz5_flare: { el: 'sun', look: () => ({
    windup: windup('sun', { up: 1.4 }),
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 8, at = feet(c.p);
      F.ring(at, { color: '#ffffff', r0: .4, r1: r, life: .5 }); F.ring(at, { color: SU[0], r0: .3, r1: r * .8, life: .65, op: .6 }); F.glow(heroAt(c), { color: SU[1], size: 3, life: .25, op: .8 });
      F.burst(heroAt(c)(), { n: 18, colors: ['#ffffff', SU[1], SU[0]], speed: 8, up: .2, gravity: 0, drag: 4, life: [.3, .5], size: [.05, .1] });
      for (const f of foes.slice(0, 8)) { const g2 = () => (f.dead ? null : chest(f, 1.15)); F.sigil(g2, { kind: 'eye', color: '#ffffff', r: .22, vertical: true, face: c.p.facing + Math.PI, follow: g2, life: Math.max(1, c.rec.duration || 3), spin: 0, op: .75 }); }
    },
  }) },
  // warm gold motes rising, a cup glyph
  wiz5_hebe: { el: 'light', look: () => ({
    windup: windup('light'),
    impact(c) { const F = LG(c), d = lifeOf(c), cup = () => (c.p.dead ? null : over(c.p.pos, 2.3)); F.sigil(feetOf(c), { kind: 'cup', color: '#ffe08a', r: 1.15, follow: feetOf(c), life: d, spin: .3, op: .65, out: .1 }); F.sigil(cup, { kind: 'cup', color: '#ffe08a', r: .5, vertical: true, faceFn: () => c.p.facing + Math.PI, follow: cup, life: Math.min(3, d), spin: 0, op: .9 }); F.rise(feet(c.p), { follow: feetOf(c), r: .5, n: 10, colors: ['#ffe08a', '#fff2c8'], h: 1.8, loop: true, total: d, size: [.04, .08] }); F.glow(heroAt(c), { color: '#ffe08a', size: 1.8, life: .4 }); },
  }) },
  // gold hex shells round her, a re-forming flash once, flakes
  wiz5_aegis: { el: 'light', look: () => ({
    windup: windup('light'),
    impact(c) {
      const F = LG(c), d = lifeOf(c), get = heroAt(c, .5);
      F.shell(get, { r: 1.1, sy: 1.15, mode: 2, color: L_[2], color2: '#ffffff', life: d, follow: get, op: .6, out: .08 });
      later(F, d * .5, () => { F.shell(get, { r: 1.25, sy: 1.2, color: '#ffffff', burst: true, life: .4 }); F.glow(get, { color: L_[1], size: 2, life: .3 }); });
      F.motes({ n: 10, colors: [L_[1], L_[0]], follow: get, loop: true, total: d, life: [.8, 1.2], size: [.04, .07], drag: 0, at: () => { const a = rnd(0, TAU), b = rnd(-1, 1); return { x: Math.cos(a) * 1.1, y: b * 1.1, z: Math.sin(a) * 1.1 }; }, vel: () => ({ x: 0, y: -.5, z: 0 }) });
    },
  }) },
  // a pale-gold meadow with asphodel flowers and light butterflies
  wiz5_fields: { el: 'life', look: () => ({
    windup: windup('life', { up: .9 }),
    telegraph: sigilTele('leaf', '#f4e4b0', { op: .4 }),
    zone(c, ctr, life) {
      const F = LG(c), r = c.e.radius || 8, C = { ...ctr };
      F.decal(C, { kind: 'meadow', r, life: life + .6, growRate: 2.5 }); F.pool(C, { r, color: '#fff0c0', op: .18, life });
      for (let i = 0; i < 5; i++) { const t0 = performance.now(), a0 = rnd(0, TAU), rr = r * rnd(.25, .8), at = () => { const t = (performance.now() - t0) / 1000, a = a0 + t * .5; return { x: C.x + Math.cos(a) * rr + Math.sin(t * 2.3 + i) * .6, y: (C.y ?? 0) + 1 + Math.sin(t * 3 + i) * .4, z: C.z + Math.sin(a) * rr }; }; for (const sd of [-1, 1]) F.glow(at, { tex: 'tongue', color: i % 2 ? '#ffffff' : '#fff2c0', size: .22, sy: 1.2, follow: at, life, hold: true, rot: sd * 1.2, pulse: 18 }); }
      F.rise(C, { r: r * .9, n: 14, colors: ['#ffffff', '#fff2c0'], h: .8, loop: true, total: life, size: [.04, .07] });
    },
  }) },
  // a large gold-green serpent of light following her, healing arcs
  wiz5_serpent: { el: 'life', look: () => ({
    windup: windup('life', { up: 1.6 }),
    impact(c) {
      const F = LG(c), d = lifeOf(c), t0 = performance.now(), at = () => { if (c.p.dead) return null; const t = (performance.now() - t0) / 1000, a = t * 1.3; return { x: c.p.pos.x + Math.cos(a) * 1.6, y: c.p.pos.y + 1.4 + Math.sin(t * 2.6) * .45, z: c.p.pos.z + Math.sin(a) * 1.6 }; };
      F.ribbon(at, { color: V_[0], width: .3, len: 36, life: d, hold: true, tail: 1.1, pulse: 5 }); F.ribbon(at, { color: '#ffe08a', width: .08, len: 30, life: d, hold: true });
      F.sigil(feetOf(c), { kind: 'asclepius', color: '#ffe08a', r: 1.2, follow: feetOf(c), life: d, spin: .25, op: .55, out: .1 }); F.glow(at, { color: V_[0], size: 1.1, follow: at, life: d, hold: true, op: .6 }); F.orb(at(), { color: V_[0], core: '#ffe08a', size: .36, life: d, upd: (e, k, o) => { const q = at(); if (q) o.position.set(q.x, q.y, q.z); } });
      every(F, Math.floor(d / 2), 2, () => { const q = at(); if (q) { F.beam(q, heroAt(c, .6), { color: V_[0], core: '#ffffff', width: .1, life: .35 }); F.glow(heroAt(c), { color: V_[1], size: 1.2, life: .3 }); } }, d, true);
    },
  }) },
  // a vertical starlight pillar, a landing telegraph for the party, a falling star trail
  wiz5_mob: { el: 'star', look: () => ({
    windup(c) { FX(c).pillar(feet(c.p), { color: ST[0], core: '#ffffff', r: .7, h: 9, life: .6 }); },
    telegraph(c, pt, life) { const F = FX(c); F.ring(pt, { color: ST[2], r0: 1.6, r1: 1.5, life: life + .1, hold: true, op: .7 }); F.sigil(pt, { kind: 'star', color: ST[0], r: 1.4, life: life + .1, op: .5 }); },
    dashStart(c) { const F = LG(c); F.ribbon(() => (c.p.dead ? null : over(c.p.pos, .9 + (c.p.lift || 0))), { color: ST[0], width: .22, len: 26, life: 1.2 }); F.motes({ n: 12, colors: [ST[1], ST[0], ST[3]], follow: () => (c.p.dead ? null : over(c.p.pos, .9 + (c.p.lift || 0))), loop: true, total: .9, life: [.3, .6], size: [.04, .08], drag: 2, at: () => ({ x: 0, y: 0, z: 0 }), vel: () => ({ x: rnd(-.6, .6), y: rnd(-.4, .4), z: rnd(-.6, .6) }) }); },
    land(c, pos) { const F = LG(c); F.ring(pos, { color: ST[0], r0: .3, r1: 2.6, life: .5 }); F.glow(over(pos, .8), { color: '#ffffff', size: 2.4, life: .3 }); F.burst(over(pos, .4), { n: 14, colors: [ST[1], ST[0], ST[3]], speed: 4, up: .6, gravity: 3, life: [.4, .7], size: [.05, .1] }); },
  }) },
};
