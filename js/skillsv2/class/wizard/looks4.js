// SKILLS V2, package Z: the looks of the wizard's job 4 (the Herald of Hecate's seven, the Hand of Asclepius' seven, the
// doorways). The ultimate (wiz4_ult) and the torches (a biting summon) are in ults.js. Same rules as looks1.js.
import { FX, LG, PAL, hit, body, gather, windup, sigilTele, shot, every, later, heroAt, feetOf, handOf, chest, feet, step, along, orbit, lifeOf, rnd, TAU } from './common.js';

const F_ = PAL.fire, I_ = PAL.frost, A_ = PAL.arcane, L_ = PAL.light, V_ = PAL.life, T_ = PAL.time, D_ = PAL.shadow, SU = PAL.sun;
const over = (q, y) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });
const HELL = ['#ff3a1a', '#2a0a10', '#ff8a3a', '#fff0c0'];

export const LOOKS4 = {
  // a red-black brand with notches (1-3), an explosion of hellfire at the third
  wiz4_brand: { el: 'fire', look: () => ({
    windup: windup('fire'),
    launch(c, from) { const F = FX(c), e = F.orb(from, { color: HELL[0], core: HELL[3], size: .2, tongue: true, pulse: 14, life: 3 }), get = () => (e.dead ? null : e.obj.position); F.ribbon(get, { color: HELL[0], width: .14, len: 14, life: 3 }); F.motes({ n: 6, colors: [HELL[1]], add: false, follow: get, loop: true, total: 2.6, life: [.3, .5], size: [.1, .16], grow: 1.6, drag: 1, at: () => ({ x: 0, y: 0, z: 0 }), vel: () => ({ x: rnd(-.3, .3), y: rnd(.2, .6), z: rnd(-.3, .3) }), op: .5 }); return e; },
    contact(c, pos, foe) {
      const F = LG(c), at = foe ? chest(foe) : pos; hit(F, 'fire', at, .9);
      if (!foe) return;
      const n = Math.min(3, (foe._wzBrand = ((foe._wzBrandT || 0) > (c.g.time ?? 0) ? foe._wzBrand || 0 : 0) + 1)); foe._wzBrandT = (c.g.time ?? 0) + 8;
      const mark = () => (foe.dead ? null : chest(foe, 1.15));
      F.sigil(mark, { kind: 'chaos', color: HELL[0], r: .3, vertical: true, face: c.p.facing + Math.PI, follow: mark, life: 2.5, spin: 1, op: .85 });
      F.glyph(mark(), ['Ⅰ', 'Ⅱ', 'Ⅲ'][n - 1], { color: HELL[2], size: .35, follow: mark, life: 1.6, rise: .25 });
      if (n >= 3) { foe._wzBrand = 0; F.glow(at, { color: HELL[3], size: 3, life: .25 }); F.ring(feet(foe), { color: HELL[0], r0: .3, r1: 2.4, life: .45 }); F.burst(at, { n: 18, colors: [HELL[0], HELL[2], HELL[3]], speed: 5, up: 1, gravity: -1, life: [.4, .8], size: [.08, .16] }); }
    },
  }) },
  // a frosted disc with falling icicles and freeze blocks
  wiz4_frostfall: { el: 'frost', look: () => ({
    windup: windup('frost', { up: 1.9 }),
    telegraph: sigilTele('hex', I_[0], { op: .45 }),
    zone(c, ctr, life) {
      const F = LG(c), r = c.e.radius || 5, C = { ...ctr };
      F.decal(C, { kind: 'frost', r, life: life + .6 }); F.pool(C, { r, color: I_[0], op: .18, life });
      every(F, Math.floor(life / .14), .14, () => { const a = rnd(0, TAU), rr = r * Math.sqrt(rnd(0, 1)), q = { x: C.x + Math.cos(a) * rr, y: (C.y ?? 0) + 5, z: C.z + Math.sin(a) * rr }; F.glow(q, { tex: 'shard', color: I_[1], size: .3, sy: 2.6, life: .5, vel: { x: 0, y: -11, z: 0 }, floor: (C.y ?? 0) + .2 }); });
      F.motes({ n: 12, colors: [I_[3], I_[1]], center: C, loop: true, total: life, life: [.6, 1], size: [.03, .06], drag: 0, at: () => { const a = rnd(0, TAU), rr = r * Math.sqrt(rnd(0, 1)); return { x: Math.cos(a) * rr, y: rnd(1, 3), z: Math.sin(a) * rr }; }, vel: () => ({ x: 0, y: -1.2, z: 0 }) });
    },
    impact(c, h, ctr, foes) { const F = LG(c); for (const f of foes.slice(0, 5)) { hit(F, 'frost', chest(f), .4); if (f._sv2st?.freeze) F.crystals(feet(f), { n: 3, r: .3, h: 1.3, w: .3, life: .9 }); } },
  }) },
  // a tall red-black fire column with a bright core, launched foes, a scorched ring
  wiz4_column: { el: 'fire', look: () => ({
    windup: windup('fire', { up: .8 }),
    telegraph(c, pt, life) { const F = FX(c), r = c.e.radius || 2.5; F.decal(pt, { kind: 'rift', r, life: life + .4, add: true, op: .7 }); F.ring(pt, { color: HELL[0], r0: r, r1: r * .9, life, hold: true, op: .6 }); },
    impact(c, h, ctr, foes) {
      const F = LG(c), r = c.e.radius || 2.5;
      F.pillar(ctr, { color: HELL[0], core: HELL[3], r: r * .5, h: 8, life: .9, riseT: .12 }); F.pillar(ctr, { color: HELL[2], core: '#ffffff', r: r * .2, h: 9, life: .7, riseT: .1 });
      F.decal(ctr, { kind: 'scorch', r: r * 1.1, life: 3 }); F.ring(ctr, { color: HELL[2], r0: .3, r1: r * 1.3, life: .45 });
      F.motes({ n: 20, colors: [HELL[2], HELL[3], HELL[0]], center: ctr, life: [.6, 1.1], size: [.07, .14], drag: .4, gravity: -2, at: () => { const a = rnd(0, TAU), rr = rnd(0, r * .5); return { x: Math.cos(a) * rr, y: rnd(0, 1), z: Math.sin(a) * rr }; }, vel: () => ({ x: rnd(-.6, .6), y: rnd(4, 8), z: rnd(-.6, .6) }) });
      for (const f of foes.slice(0, 5)) hit(F, 'fire', chest(f), .6);
    },
  }) },
  // black glass jaws rising round the foe, two bites, splinters
  wiz4_maw: { el: 'shadow', look: () => ({
    windup: windup('shadow', { up: .8 }),
    telegraph: sigilTele('chaos', D_[0], { op: .45 }),
    impact(c, h, ctr, foes, i) {
      const F = LG(c), r = c.e.radius || 1.5;
      F.crystals(ctr, { n: 9, r: r * .9, ring: true, h: 1.7, w: .2, lean: -.5, color: '#1a1024', color2: D_[0], add: false, life: .55, riseT: .07, shatter: true });
      F.crystals(ctr, { n: 7, r: r * .75, ring: true, h: 1.3, w: .16, lean: -.6, color: D_[0], color2: D_[2], life: .5, riseT: .06 });
      F.decal(ctr, { kind: 'crack', r: r * 1.2, life: 1.6, op: .7 });
      F.burst(over(ctr, .9), { n: 10, colors: [D_[2], D_[0], '#1a1024'], speed: 4, up: .7, gravity: 8, drag: .8, life: [.3, .6], size: [.05, .1] });
      if (i === 1) F.ring(ctr, { color: D_[0], r0: .3, r1: r * 1.6, life: .4 });
      for (const f of foes.slice(0, 3)) hit(F, 'shadow', chest(f), .5);
    },
  }) },
  // a long red-black rift with lava light and rising heat haze
  wiz4_rupture: { el: 'fire', look: () => ({
    windup: windup('fire', { up: .8 }),
    impact(c, h, ctr, foes) {
      const F = LG(c), f = c.origin.f, R = c.e.range || 14, mid = step(c.origin, f, R / 2);
      F.decal(mid, { kind: 'rift', r: R / 2, sx: 1, rot: along(f), add: true, life: 2.6, op: .9, growRate: 4 });
      F.decal(mid, { kind: 'scorch', r: R / 2.2, rot: along(f), life: 3, op: .6 });
      for (let k = 0; k < 6; k++) { const q = step(c.origin, f, R * (k + .5) / 6); F.glow(over(q, .3), { tex: 'tongue', color: HELL[k % 2 ? 2 : 0], size: .8, sy: 1.8, life: .45 + k * .05 }); }
      F.motes({ n: 18, colors: [HELL[2], HELL[3]], center: c.origin, life: [.8, 1.3], size: [.08, .14], drag: .3, gravity: -1, op: .6, at: () => { const d = rnd(.5, R); return { x: Math.sin(f) * d, y: .1, z: Math.cos(f) * d }; }, vel: () => ({ x: rnd(-.2, .2), y: rnd(1.4, 2.6), z: rnd(-.2, .2) }) });
      for (const e of foes.slice(0, 6)) hit(F, 'fire', chest(e), .55);
    },
  }) },
  // a gold clock sigil round the foe, numbers stacking above it, a big release burst
  wiz4_stasis: { el: 'time', look: () => ({
    windup(c) { windup('time', { up: 1.6 })(c); const t = c.markTgt; if (!t) return; const F = FX(c), hf = c.rec.animation_spec.hit_frame_s, at = () => (t.dead ? null : chest(t, .6)); F.sigil(at, { kind: 'clock', color: T_[0], r: .8, vertical: true, face: c.p.facing + Math.PI, follow: at, life: hf + .05, spin: -3, op: .85 }); every(F, 3, hf / 3, (i) => F.glyph(over(at(), .9 + i * .25), String(i + 1), { color: T_[1], size: .3, life: hf - i * hf / 3 + .1, rise: 0 })); },
    impact(c, h, ctr, foes) { const F = LG(c); for (const f of foes.slice(0, 2)) { const at = chest(f, .6); F.glow(at, { color: T_[1], size: 3, life: .3 }); F.ring(at, { color: T_[0], r0: .3, r1: 1.8, vertical: true, face: c.p.facing, life: .5 }); F.burst(at, { n: 16, colors: [T_[1], T_[0], '#ffffff'], speed: 5, up: .4, gravity: 0, drag: 2.5, life: [.4, .7], size: [.05, .1] }); hit(F, 'time', at, .8); } },
  }) },
  // golden musical-note sprites rising, a soft pulse ring
  wiz4_paean: { el: 'light', look: () => ({
    windup(c) { const F = FX(c), hf = c.rec.animation_spec.hit_frame_s; gather(F, 'light', handOf(c, 1, 1.6), hf); every(F, Math.floor(hf / .25), .25, (i) => F.glyph(over(c.p.pos, rnd(1.2, 1.8)), ['♪', '♫', '♩'][i % 3], { color: L_[0], size: .32, life: 1.3, rise: .9, vx: rnd(-.5, .5), vz: rnd(-.5, .5) })); every(F, Math.floor(hf / .6), .6, () => F.ring(feet(c.p), { color: L_[0], r0: .3, r1: 2.4, life: .7, op: .45 })); },
    impact(c) { const F = LG(c), d = Math.max(1, c.rec.duration || 4), r = c.e.radius || 10; F.sigil(feetOf(c), { kind: 'sun', color: L_[0], r: 1.3, follow: feetOf(c), life: d, spin: .6, op: .65, out: .1 }); F.glow(heroAt(c, .9), { color: L_[1], size: 1.6, follow: heroAt(c, .9), life: Math.min(d, 2), hold: true, op: .45 }); F.ring(feet(c.p), { color: L_[1], r0: .4, r1: r, life: .7 }); every(F, Math.floor(d / .4), .4, (i) => F.glyph(over(c.p.pos, 1.5), ['♪', '♫'][i % 2], { color: L_[0], size: .3, life: 1.1, rise: 1 })); F.rise(feet(c.p), { follow: feetOf(c), r: .7, n: 12, colors: [L_[1], L_[0]], h: 2, loop: true, total: d }); },
  }) },
  // a gold chariot with horses of flame, a burning line on the ground, green motes on allies
  wiz4_chariot: { el: 'sun', look: () => ({
    windup: windup('sun'),
    impact(c, h, ctr, foes) {
      const F = LG(c), f = c.origin.f, R = c.e.range || 14, o = { ...c.origin }, T = .8, t0 = performance.now(), at = (dy = 0, side = 0) => () => { const u = Math.min(1, (performance.now() - t0) / 1000 / T), q = step(o, f, .5 + u * (R - .5)); return { x: q.x + Math.cos(f) * side, y: (o.y ?? c.p.pos.y) + .9 + dy, z: q.z - Math.sin(f) * side }; };
      F.orb(at()(), { color: SU[0], core: SU[1], size: .4, life: T + .1, upd: (e, k, obj) => { const q = at()(); obj.position.set(q.x, q.y, q.z); } });
      for (const sd of [-.35, .35]) { const h2 = at(.2, sd), lead = () => { const q = h2(); return step(q, f, .8); }; F.glow(lead, { tex: 'tongue', color: F_[0], size: .7, sy: 1.5, follow: lead, life: T + .1, hold: true, pulse: 16 }); F.ribbon(lead, { color: F_[1], width: .14, len: 14, life: T + .5 }); }
      F.ribbon(at(), { color: SU[0], width: .35, len: 20, life: T + .6 });
      F.decal(step(o, f, R / 2), { kind: 'scorch', r: R / 2, rot: along(f), life: 3, op: .55, growRate: 2 });
      every(F, 6, T / 6, (k) => { const q = step(o, f, R * (k + .5) / 6); F.glow(over(q, .3), { tex: 'tongue', color: F_[k % 2 ? 1 : 0], size: .55, sy: 1.6, life: 1.2 }); });
      for (const e of foes.slice(0, 6)) hit(F, 'fire', chest(e), .55);
    },
  }) },
  // translucent gears round her spinning backwards, a rewind trail
  wiz4_chronos: { el: 'time', look: () => ({
    windup: windup('time'),
    impact(c) {
      const F = LG(c), get = heroAt(c, .6);
      F.sigil(feetOf(c), { kind: 'clock', color: T_[0], r: 1.3, follow: feetOf(c), life: 1.6, spin: -2, op: .7, out: .2 });
      F.sigil(get, { kind: 'gear', color: T_[0], r: 1.05, vertical: true, face: c.p.facing, follow: get, life: 1.3, spin: -4, op: .7 });
      for (const [dx, r0, sp] of [[-.7, .45, 6], [.7, .38, -7]]) { const q = () => { const P = get(); return P ? { x: P.x + Math.cos(c.p.facing) * dx, y: P.y + .4, z: P.z - Math.sin(c.p.facing) * dx } : null; }; F.sigil(q, { kind: 'gear', color: T_[1], r: r0, vertical: true, face: c.p.facing, follow: q, life: 1.2, spin: sp, op: .55 }); }
      F.motes({ n: 14, colors: [T_[1], T_[0]], center: heroAt(c, .5)(), life: [.5, .8], size: [.05, .09], drag: 0, swirl: -4, at: () => { const a = rnd(0, TAU); return { x: Math.cos(a) * 1.1, y: rnd(-.6, .8), z: Math.sin(a) * 1.1 }; }, vel: (i, st) => ({ x: -st.x * 1.2, y: 0, z: -st.z * 1.2 }) });
      F.glow(get, { color: '#ffffff', size: 1.4, sy: 1.8, life: .5, op: .4 });
    },
  }) },
  // three small note-runes orbiting her head, bobbing to a beat
  wiz4_muse: { el: 'light', look: () => ({
    windup(c) { const F = FX(c), hf = c.rec.animation_spec.hit_frame_s; gather(F, 'light', handOf(c, -1, 1.3), hf); every(F, Math.floor(hf / .3), .3, (i) => F.glyph(handOf(c, -1, 1.3)(), '♪', { color: '#e8d0ff', size: .28, life: .8, rise: .7 })); },
    impact(c) { const F = LG(c), d = lifeOf(c); F.sigil(feetOf(c), { kind: 'star', color: '#e8d0ff', r: 1.1, follow: feetOf(c), life: d, spin: .4, op: .6, out: .1 }); for (let i = 0; i < 3; i++) { const base = orbit(heroAt(c, 1.12), .6, 1.8, 0, i * TAU / 3), t0 = performance.now(), at = () => { const q = base(); return q ? { x: q.x, y: q.y + Math.abs(Math.sin((performance.now() - t0) / 1000 * 4 + i)) * .12, z: q.z } : null; }; F.glyph(at(), ['♪', '♫', '♩'][i], { color: i === 1 ? '#e8d0ff' : L_[0], size: .3, follow: at, life: d, rise: 0, vx: 0, vz: 0 }); } F.ring(feet(c.p), { color: L_[0], r0: .3, r1: 1.8, life: .5 }); },
  }) },
  // a green column over her, a serpent of light circling her (the long breath, channelled)
  wiz4_breath: { el: 'life', look: () => ({
    windup(c) {
      const F = FX(c), hf = c.rec.animation_spec.hit_frame_s, t0 = performance.now();
      gather(F, 'life', handOf(c, 1, 1.4), hf);
      F.ribbon(() => { if (c.p.dead) return null; const t = (performance.now() - t0) / 1000, a = t * 3; return { x: c.p.pos.x + Math.cos(a) * 1.3, y: c.p.pos.y + .5 + t / hf * 1.6 + Math.sin(t * 5) * .15, z: c.p.pos.z + Math.sin(a) * 1.3 }; }, { color: V_[0], width: .16, len: 26, life: hf + .3, hold: true, tail: 1.2 });
      F.sigil(feetOf(c), { kind: 'asclepius', color: V_[0], r: 1.4, follow: feetOf(c), life: hf + .3, spin: .3, op: .55 });
    },
    impact(c) { const F = LG(c), at = feet(c.p); F.pillar(at, { color: V_[0], core: V_[1], r: .9, h: 5, life: 1.2 }); F.rise(at, { r: .9, n: 14, colors: [V_[1], V_[0], V_[3]], h: 3 }); F.ring(at, { color: V_[0], r0: .4, r1: c.e.radius || 10, life: .8, op: .5 }); },
  }) },
  // a 6 m wall of gold light with sun glyphs, heat haze, projectiles burning on it
  wiz4_bulwark: { el: 'sun', look: () => ({
    windup: windup('sun', { up: 1.5 }),
    impact(c, h, ctr) {
      const F = LG(c), d = lifeOf(c), f = c.p.facing, C = { ...ctr }, w = 6;
      F.curtain(C, { w, h: 2.8, face: f, color: SU[0], core: SU[1], life: d, flicker: true });
      for (const k of [-2, 0, 2]) { const q = { x: C.x + Math.cos(f) * k, y: (C.y ?? 0) + 1.6, z: C.z - Math.sin(f) * k }; F.sigil(q, { kind: 'sun', color: SU[1], r: .45, vertical: true, face: f, life: d, spin: .5, op: .6, out: .1 }); }
      F.motes({ n: 12, colors: [SU[1], SU[0]], center: C, loop: true, total: d, life: [.8, 1.2], size: [.05, .09], drag: 0, op: .6, at: () => { const k = rnd(-w / 2, w / 2); return { x: Math.cos(f) * k, y: rnd(0, .5), z: -Math.sin(f) * k }; }, vel: () => ({ x: 0, y: rnd(1.4, 2.2), z: 0 }) });
      F.ring(C, { color: SU[0], r0: .3, r1: 3, life: .4 });
    },
  }) },
  // golden flame tongues at her shoulders
  wiz4_furnace: { el: 'sun', look: () => ({
    windup: windup('sun'),
    impact(c) {
      const F = LG(c), d = lifeOf(c);
      for (const sd of [-1, 1]) { const sh = () => (c.p.dead ? null : { x: c.p.pos.x + Math.cos(c.p.facing) * .28 * sd, y: c.p.pos.y + 1.55, z: c.p.pos.z - Math.sin(c.p.facing) * .28 * sd }); F.glow(sh, { tex: 'tongue', color: SU[0], size: .38, sy: 1.8, follow: sh, life: d, hold: true, pulse: 12 + sd }); F.motes({ n: 4, colors: [SU[1], SU[2]], follow: sh, loop: true, total: d, life: [.3, .5], size: [.03, .06], gravity: -2, drag: 1, at: () => ({ x: 0, y: .1, z: 0 }), vel: () => ({ x: rnd(-.2, .2), y: rnd(.4, .9), z: rnd(-.2, .2) }) }); }
      F.glow(heroAt(c)(), { color: SU[0], size: 2, life: .35 }); F.ring(feet(c.p), { color: SU[2], r0: .3, r1: 1.5, life: .4 });
    },
  }) },
  // two violet arched doorways of light, a shimmer when anyone passes
  wiz4_mob: { el: 'arcane', look: () => ({
    dashStart(c) { const F = LG(c), at = feet(c.p), d = Math.max(1, c.rec.duration || 4); c._door = { ...at }; door(F, at, c.p.facing, d); F.burst(over(at, 1.1), { n: 10, colors: [A_[1], A_[0]], speed: 2, up: .3, gravity: 0, life: [.3, .5], size: [.05, .09] }); },
    dashEnd(c, pos) { const F = LG(c), d = Math.max(1, c.rec.duration || 4); door(F, pos, c.p.facing + Math.PI, d); if (c._door) F.beam(over(c._door, 1.1), over(pos, 1.1), { color: A_[0], width: .06, life: .3 }); F.glow(over(pos, 1.1), { color: A_[1], size: 1.6, sy: 1.6, life: .3 }); },
  }) },
};
// an arched doorway of light: a standing rune ring over a curtain, open d seconds
function door(F, at, face, d) {
  F.ring(over(at, 1.15), { color: A_[0], r0: .95, r1: 1, y: 0, vertical: true, face, life: d, hold: true, op: .8 });
  F.curtain(at, { w: 1.4, h: 2.1, face, color: A_[0], core: A_[1], life: d, op: .45 });
  F.sigil(at, { kind: 'key', color: A_[0], r: .8, life: d, spin: .5, op: .5, out: .1 });
}
