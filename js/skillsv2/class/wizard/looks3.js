// SKILLS V2, package Z: the looks of the wizard's job 3 (the Theurge's seven, the Hierophant's seven, the spirit step). The
// ultimate (wiz3_ult) and the familiar (a biting summon) are in ults.js. Same rules as looks1.js.
import { FX, LG, PAL, hit, body, gather, windup, sigilTele, shot, every, later, heroAt, feetOf, handOf, chest, feet, step, along, orbit, lifeOf, rnd, TAU } from './common.js';

const F_ = PAL.fire, I_ = PAL.frost, S_ = PAL.storm, E_ = PAL.earth, A_ = PAL.arcane, L_ = PAL.light, V_ = PAL.life, W_ = PAL.water, T_ = PAL.time, D_ = PAL.shadow, B_ = PAL.blood;
const over = (q, y) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });

export const LOOKS3 = {
  // vertical white-blue lightning bars in a ring, pulses inside
  wiz3_cage: { el: 'storm', look: () => ({
    windup: windup('storm', { up: 1.9 }),
    telegraph: sigilTele('hex', S_[0], { op: .4 }),
    zone(c, ctr, life) {
      const F = LG(c), r = c.e.radius || 4, C = { ...ctr }, n = 8;
      for (let i = 0; i < n; i++) { const a = i / n * TAU, q = { x: C.x + Math.cos(a) * r, y: C.y ?? 0, z: C.z + Math.sin(a) * r }; F.bolt(over(q, 0), over(q, 2.6), { width: .09, segs: 5, jag: .12, life, refork: 12, op: .85 }); F.glow(over(q, 2.6), { color: S_[1], size: .5, life, hold: true, pulse: 30, op: .6 }); }
      F.ring(C, { color: S_[0], r0: r, r1: r * .98, life, hold: true, op: .45 }); F.ring(C, { color: S_[1], r0: r, r1: r * .98, y: 2.6, life, hold: true, op: .3 });
    },
    impact(c, h, ctr, foes) { const F = LG(c); F.ring(ctr, { color: S_[1], r0: .3, r1: (c.e.radius || 4) * .9, life: .3, op: .7 }); for (const f of foes.slice(0, 5)) hit(F, 'storm', chest(f), .45); },
  }) },
  // a tall ice block round the foe, cracks growing, a shard burst
  wiz3_tomb: { el: 'frost', look: () => ({
    windup: windup('frost', { up: 1.6 }),
    ...shot('frost', { size: .2, w: .1, len: 12, s: .7, hit: (F, at, foe) => {
      const base = foe ? feet(foe) : at, life = 1.6;
      F.crystals(base, { n: 5, r: .45, h: 2.3, w: .34, lean: .08, life, riseT: .06, shatter: true });
      F.shell(over(base, 1), { r: .8, sy: 1.5, color: I_[0], color2: I_[3], life, op: .45 });
      later(F, life * .8, () => { F.burst(over(base, 1), { n: 18, colors: [I_[1], I_[3], I_[0]], speed: 5, up: .8, gravity: 6, drag: 1, life: [.4, .8], size: [.06, .12] }); for (let i = 0; i < 4; i++) F.glow(over(base, rnd(.4, 1.8)), { tex: 'shard', color: I_[1], size: .5, sy: 1.8, rot: rnd(0, TAU), life: .5, vel: { x: rnd(-3, 3), y: rnd(1, 3), z: rnd(-3, 3) }, gravity: 8 }); });
    } }),
  }) },
  // a black iron anvil with star specks falling three times, rings and sparks
  wiz3_anvil: { el: 'earth', look: () => ({
    windup: windup('earth', { up: 1.9 }),
    telegraph: sigilTele('hex', '#9ab0ff', { op: .45 }),
    impact(c, h, ctr) {
      const F = LG(c), r = c.e.radius || 3, top = over(ctr, 5), lo = over(ctr, .5);
      F.shell(lo, { ico: true, r: .55, sy: .7, color: '#2a2838', color2: '#9ab0ff', add: false, burst: false, life: .35, op: .95 });
      F.glow(top, { color: '#2a2838', add: false, size: 1.4, sy: .7, life: .12, vel: { x: 0, y: -40, z: 0 } });
      F.ring(ctr, { color: '#cfd8ff', r0: .3, r1: r, life: .4 }); F.decal(ctr, { kind: 'crack', r: r * .7, life: 2.2, op: .8 });
      F.burst(over(ctr, .3), { n: 10, colors: ['#ffffff', '#ffe8a0', '#9ab0ff'], speed: 5, up: .7, gravity: 6, drag: 1.5, life: [.3, .6], size: [.05, .1] });
      for (let i = 0; i < 3; i++) F.glyph(over(ctr, 1.3), '✦', { color: '#ffe8a0', size: .35, life: .7, rise: .9 });
    },
  }) },
  // a violet wavy stream with ghostly faces flowing to her hand
  wiz3_siphon: { el: 'shadow', look: () => ({
    windup: windup('arcane'),
    impact(c, h, ctr, foes, i) {
      const F = LG(c), f = foes[0] || c.markTgt; if (!f) return;
      if (i === 0) {
        const left = Math.max(.4, c.end - (c.t ?? 0)), from = () => (f.dead ? null : chest(f)), to = () => (c.p.dead ? null : handOf(c)());
        F.beam(from, to, { color: A_[0], core: A_[1], width: .22, life: left, hold: true, wobble: 9 });
        const t0 = performance.now(); F.ribbon(() => { const A = from(), B = to(); if (!A || !B) return null; const t = (performance.now() - t0) / 1000, u = (t * 1.3) % 1, w = Math.sin(t * 9) * .25; return { x: A.x + (B.x - A.x) * u + w * .5, y: A.y + (B.y - A.y) * u + w, z: A.z + (B.z - A.z) * u }; }, { color: D_[2], width: .08, len: 14, life: left, hold: true });
        F.motes({ n: 12, colors: [A_[1], D_[2], A_[0]], follow: from, loop: true, total: left, life: [.4, .6], size: [.06, .12], drag: 0, at: () => ({ x: rnd(-.2, .2), y: rnd(-.2, .2), z: rnd(-.2, .2) }), vel: () => { const A = from(), B = to(); return A && B ? { x: (B.x - A.x) * 1.9, y: (B.y - A.y) * 1.9 + rnd(-.3, .3), z: (B.z - A.z) * 1.9 } : { x: 0, y: 0, z: 0 }; } });
      }
      if (i % 2 === 0) F.glyph(chest(f, .9), 'ღ', { color: D_[2], size: .35, life: .6, rise: .4, op: .6 });
      F.glow(chest(f), { color: A_[0], size: .9, life: .2 });
    },
  }) },
  // a dark swirling disc with debris spiralling inward, a final implosion flash
  wiz3_gravity: { el: 'shadow', look: () => ({
    windup: windup('shadow', { up: 1.6 }),
    telegraph: sigilTele('chaos', D_[0], { op: .4 }),
    zone(c, ctr, life) {
      const F = LG(c), r = c.e.radius || 5, C = { ...ctr };
      F.sigil(C, { kind: 'chaos', color: D_[3], add: false, r: r * .9, life, spin: -2.2, op: .7 }); F.sigil(C, { kind: 'chaos', color: D_[0], r: r * .7, life, spin: -3, op: .6 });
      F.motes({ n: 26, colors: [D_[3], D_[1]], add: false, center: C, loop: true, total: life, life: [.6, 1], size: [.08, .16], drag: 0, swirl: 3.5, at: () => { const a = rnd(0, TAU); return { x: Math.cos(a) * r, y: rnd(.1, .8), z: Math.sin(a) * r }; }, vel: (i, st) => ({ x: -st.x * 1.1, y: -.2, z: -st.z * 1.1 }) });
      F.motes({ n: 10, colors: [D_[0], D_[2]], center: C, loop: true, total: life, life: [.5, .8], size: [.05, .09], drag: 0, swirl: 4, at: () => { const a = rnd(0, TAU); return { x: Math.cos(a) * r * .8, y: rnd(.2, 1), z: Math.sin(a) * r * .8 }; }, vel: (i, st) => ({ x: -st.x * 1.4, y: 0, z: -st.z * 1.4 }) });
      later(F, Math.max(.1, life - .15), () => { F.glow(over(C, .8), { color: D_[2], size: 4, life: .3, grow: .2 }); F.ring(C, { color: D_[0], r0: r, r1: .2, life: .3, linear: true }); });
    },
    impact(c, h, ctr, foes) { const F = LG(c); for (const f of foes.slice(0, 5)) hit(F, 'shadow', chest(f), .6); },
  }) },
  // three runes (orange, cyan, white) orbiting her; one flies off with each spell
  wiz3_overload: { el: 'arcane', look: () => ({
    windup: windup('arcane'),
    impact(c) {
      const F = LG(c), d = lifeOf(c), cols = [F_[0], I_[0], '#ffffff'], ch = ['Δ', 'Ψ', 'Ξ']; F.sigil(feetOf(c), { kind: 'hex', color: A_[0], r: 1.15, follow: feetOf(c), life: d, spin: .5, op: .65, out: .1 });
      for (let i = 0; i < 3; i++) { const at = orbit(heroAt(c, .6), .8, 2.2, 0, i * TAU / 3); F.glyph(at(), ch[i], { color: cols[i], size: .6, follow: at, life: d, rise: 0, vx: 0, vz: 0 }); F.glow(at, { color: cols[i], size: .95, follow: at, life: d, hold: true, op: .5 }); }
      F.ring(feet(c.p), { color: A_[0], r0: .3, r1: 1.5, life: .4 }); F.glow(heroAt(c), { color: A_[1], size: 1.8, life: .35 });
    },
  }) },
  // a gold spear of light along the line, gold sparks on foes
  wiz3_lance: { el: 'light', look: () => ({
    windup: windup('light'),
    impact(c, h, ctr, foes) {
      const F = LG(c), f = c.origin.f, R = c.e.range || 14, from = over(step(c.origin, f, .6), 1.25), to = over(step(c.origin, f, R), 1.1);
      F.beam(from, to, { color: L_[0], core: '#ffffff', width: .5, life: .7, extend: .1 }); F.decal(step(c.origin, f, R / 2), { kind: 'scorch', color: L_[0], r: R / 2, sx: .12, rot: along(f), life: 1.4, op: .5 }); F.glow(from, { color: '#ffffff', size: 1.4, life: .4 });
      F.glow(to, { tex: 'shard', color: L_[1], size: .8, sy: 2, rot: Math.PI / 2, life: .3 });
      F.motes({ n: 12, colors: [V_[0], V_[1]], center: c.origin, life: [.5, .9], size: [.05, .09], at: () => { const d = rnd(1, R); return { x: Math.sin(f) * d, y: rnd(.4, 1.4), z: Math.cos(f) * d }; }, vel: () => ({ x: 0, y: rnd(.4, .9), z: 0 }), drag: .5 });
      for (const e of foes.slice(0, 6)) { hit(F, 'light', chest(e), .6); F.burst(chest(e), { n: 5, colors: [L_[0], '#ffffff'], speed: 3, up: .3, gravity: 3, life: [.2, .4], size: [.04, .08] }); }
    },
  }) },
  // a small flame halo over her head (the phoenix's promise), a burst when it is spent
  wiz3_phoenix: { el: 'fire', look: () => ({
    windup: windup('fire', { up: 1.9 }),
    impact(c) {
      const F = LG(c), d = lifeOf(c), head = () => (c.p.dead ? null : over(c.p.pos, 2.15));
      for (let i = 0; i < 7; i++) { const at = orbit(head, .42, 2.4, 0, i * TAU / 7); F.glow(at, { tex: 'tongue', color: i % 2 ? F_[1] : F_[0], size: .42, sy: 1.8, follow: at, life: d, hold: true, pulse: 10 + i }); }
      F.glow(head, { color: F_[1], size: 1.3, follow: head, life: d, hold: true, pulse: 3, op: .55 });
      F.sigil(feetOf(c), { kind: 'sun', color: F_[0], r: 1.05, follow: feetOf(c), life: d, spin: .4, op: .65, out: .12 });
      F.ring(head(), { color: F_[1], r0: .1, r1: .9, y: 0, life: .5 });
      F.burst(head(), { n: 10, colors: [F_[1], F_[0], F_[3]], speed: 2.4, up: 1, gravity: -2, life: [.4, .8], size: [.05, .1] });
    },
  }) },
  // a green disc of moss and small flowers, roots snapping round foes, drifting leaves
  wiz3_gaia: { el: 'life', look: () => ({
    windup: windup('life', { up: .9 }),
    telegraph: sigilTele('leaf', V_[0], { op: .45 }),
    zone(c, ctr, life) {
      const F = LG(c), r = c.e.radius || 5, C = { ...ctr };
      F.decal(C, { kind: 'moss', r, life: life + .6, op: .85, growRate: 3 }); F.sigil(C, { kind: 'leaf', color: V_[0], r: r * .55, life, spin: .2, op: .4 });
      F.motes({ n: 16, colors: [V_[0], V_[2], '#c8f070'], center: C, loop: true, total: life, life: [1.4, 2.2], size: [.06, .11], drag: 0, at: () => { const a = rnd(0, TAU), rr = r * Math.sqrt(rnd(0, 1)); return { x: Math.cos(a) * rr, y: rnd(1.4, 2.4), z: Math.sin(a) * rr }; }, vel: () => ({ x: rnd(-.4, .4), y: rnd(-.6, -.3), z: rnd(-.4, .4) }), shape: (u) => Math.sin(Math.PI * u) * (.7 + .3 * Math.sin(u * 30)) });
      F.rise(C, { r: r * .8, n: 10, colors: [V_[1], V_[3]], h: 1.2, loop: true, total: life, size: [.04, .07] });
    },
    impact(c, h, ctr, foes) { const F = LG(c); for (const f of foes.slice(0, 6)) F.crystals(feet(f), { n: 5, r: .45, ring: true, h: 1.1, w: .09, lean: -.55, color: '#5a8a3a', color2: '#c8f070', add: false, life: 1.6, riseT: .08 }); },
  }) },
  // a red-gold drop, the ills burning off as ash, a thin flame outline
  wiz3_blood: { el: 'fire', look: () => ({
    windup: windup('fire', { up: 1.9 }),
    impact(c) {
      const F = LG(c), d = lifeOf(c), get = heroAt(c, .5);
      F.glow(over(c.p.pos, 2.6), { tex: 'tongue', color: B_[0], size: .35, sy: -1.6, life: .3, vel: { x: 0, y: -4, z: 0 } });
      F.shell(get, { r: .9, sy: 1.45, color: B_[0], color2: B_[1], follow: get, life: d, op: .72, flicker: true, out: .1 }); F.decal(feet(c.p), { r: 1.2, color: B_[0], life: Math.min(d, 3), op: .55 }); F.glow(over(c.p.pos, 2.4), { tex: 'tongue', sy: -1.5, color: B_[0], size: .6, life: Math.min(d, 1.6), op: .95 });
      F.motes({ n: 10, colors: ['#3a3030', '#5a4a44'], add: false, center: over(c.p.pos, .8), life: [.8, 1.3], size: [.06, .12], grow: .4, gravity: -.6, drag: .8, at: () => ({ x: rnd(-.35, .35), y: rnd(0, 1), z: rnd(-.35, .35) }), vel: () => ({ x: rnd(-.2, .2), y: rnd(.4, 1), z: rnd(-.2, .2) }) });
      F.burst(heroAt(c)(), { n: 8, colors: [B_[1], B_[0]], speed: 2, up: 1, gravity: -1, life: [.4, .7], size: [.05, .1] });
    },
  }) },
  // a pale-gold ring at her feet with drifting asphodel petals
  wiz3_mantle: { el: 'light', look: () => ({
    windup: windup('light', { up: .9 }),
    impact(c) {
      const F = LG(c), d = lifeOf(c);
      F.ring(feet(c.p), { color: '#fff0c0', r0: .95, r1: 1, life: d, hold: true, op: .65 }); // (fixed where she stood: the mantle settles)
      const ft = feetOf(c); F.sigil(ft, { kind: 'hex', color: '#f4e4b0', r: .9, follow: ft, life: d, spin: .15, op: .4, out: .1 });
      F.motes({ n: 10, colors: ['#ffffff', '#fff2c0', '#f4e0ff'], follow: ft, loop: true, total: d, life: [1.4, 2], size: [.06, .1], drag: 0, at: () => { const a = rnd(0, TAU); return { x: Math.cos(a) * rnd(.4, 1), y: rnd(1.4, 2), z: Math.sin(a) * rnd(.4, 1) }; }, vel: () => ({ x: rnd(-.25, .25), y: rnd(-.5, -.3), z: rnd(-.25, .25) }), swirl: .8 });
    },
  }) },
  // a small fountain of light-water, arcing jets, ripples
  wiz3_spring: { el: 'water', look: () => ({
    windup: windup('water'),
    zone(c, ctr, life) {
      const F = LG(c), C = { ...ctr };
      F.pool(C, { r: 1.4, color: W_[0], op: .45, life }); F.pillar(C, { color: W_[0], core: W_[1], r: .22, h: 1.4, life, op: .7 });
      F.motes({ n: 26, colors: [W_[1], W_[0], W_[3]], center: over(C, 1.3), loop: true, total: life, life: [.7, 1], size: [.05, .1], gravity: 7, drag: .2, at: () => ({ x: 0, y: 0, z: 0 }), vel: () => { const a = rnd(0, TAU), s = rnd(1, 2); return { x: Math.cos(a) * s, y: rnd(2.6, 3.6), z: Math.sin(a) * s }; } });
      every(F, Math.floor(life / .8), .8, () => F.ring(C, { color: W_[1], r0: .4, r1: 2.4, life: .9, op: .5 }));
    },
  }) },
  // a gold clock face on the ground, foes greyed and still, ticking hands
  wiz3_kronos: { el: 'time', look: () => ({
    windup: windup('time', { up: 1.6 }),
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 6, at = feet(c.p), d = Math.max(1, c.rec.duration || 2.5);
      F.sigil(at, { kind: 'clock', color: T_[0], r: r * .95, life: d, spin: 0, op: .8, out: .15 });
      F.sigil(at, { kind: 'gear', color: T_[1], r: r * .45, life: d, spin: -.6, op: .45 });
      every(F, Math.floor(d / .5), .5, (i) => F.glyph(over(at, 1.6), ['Ⅻ', 'Ⅲ', 'Ⅵ', 'Ⅸ'][i % 4], { color: T_[0], size: .35, life: .5, rise: .2 }));
      F.ring(at, { color: T_[1], r0: r, r1: .5, life: .4, linear: true });
      for (const f of foes.slice(0, 8)) { const g2 = () => (f.dead ? null : chest(f, .5)); F.glow(g2, { color: '#b8b8c0', add: false, size: 1.6, sy: 1.4, follow: g2, life: d, hold: true, op: .4 }); F.sigil(g2, { kind: 'clock', color: T_[0], r: .35, vertical: true, face: c.p.facing, follow: g2, life: d, spin: -1.5, op: .7 }); }
    },
  }) },
  // a pale blue translucent spirit walking ahead, the body dissolving into motes and reforming
  wiz3_mob: { el: 'light', look: () => ({
    windup(c) { const F = FX(c), hf = c.rec.animation_spec.hit_frame_s, from = feet(c.p), f = c.p.facing, D = Math.max(2, c.e.move || 6); F.glow(() => over(step(from, f, D * Math.min(1, ((c.t ?? 0)) / Math.max(.1, hf))), 1), { color: '#bfe0ff', size: .9, sy: 2.2, follow: () => over(step(from, f, D * Math.min(1, (c.t ?? 0) / Math.max(.1, hf))), 1), life: hf + .1, hold: true, op: .55 }); },
    dashStart(c) { const F = LG(c); F.motes({ n: 14, colors: ['#bfe0ff', '#ffffff'], center: over(c.p.pos, 0), life: [.4, .7], size: [.05, .1], drag: 1, at: () => ({ x: rnd(-.3, .3), y: rnd(.2, 1.8), z: rnd(-.3, .3) }), vel: () => ({ x: rnd(-.6, .6), y: rnd(.2, .8), z: rnd(-.6, .6) }) }); },
    dashEnd(c, pos) { const F = LG(c); F.motes({ n: 14, colors: ['#bfe0ff', '#ffffff'], center: pos, life: [.35, .55], size: [.05, .1], drag: 0, at: () => { const a = rnd(0, TAU); return { x: Math.cos(a) * .9, y: rnd(.2, 1.8), z: Math.sin(a) * .9 }; }, vel: (i, st) => ({ x: -st.x * 2, y: 0, z: -st.z * 2 }) }); F.glow(over(pos, 1), { color: '#bfe0ff', size: 1.4, sy: 1.6, life: .35 }); },
  }) },
};
