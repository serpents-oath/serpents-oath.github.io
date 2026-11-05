// SKILLS V2, package Z: the wizard's four ultimates (one per job from 2: a variant per calling, catalog variants{}) and her two
// biting summons.
// Ultimates: the damage variant (the War-Magus) runs the runtime's own way (statuses, budget, sounds) with her look; the
// support variant (the Oracle-Hierophant) is a whole cast of its own (runFor('support')), because the runtime's support
// ultimate is one flat blessing (+15% guard, 1%... 5%/s) for every tier. Here each tier gives what its variant text says:
//   wiz2  Hera's Grace          +15% guard and 5% of her health a second, 6 s (party: the same, partybuff.js)
//   wiz3  Staff of Asclepius    fallen allies rise at 30% (party: partybuff heal; the revive itself is the network's), then a
//                               10 s aura that heals 4%/s
//   wiz4  Three Faces: the Key  10 s: every heal or shield she casts is echoed to the party at 40% (index.js withEcho)
//   wiz5  Elysium's Judgment    3 s invulnerable (p.inv), then 40% of her health; foes inside are blinded (no stun)
// The damage Three Faces (the Torch) is the echo of her spells on two other foes at 40% for 10 s (index.js withEcho).
// Summons that bite (Roy 05.11: they keep their cooldown): the runtime strikes a summon once at its hit frame with its whole
// budget; here the budget is spread over its life as bolts (n = its seconds, each beu_per_target / n on one foe, the first
// on the hit frame), from pieces that outlive the cast (an interrupt or the pose's end does not call it back).
import { runStd } from '../../../skillstd.js';
import { bless } from '../../../skillbook.js';
import { QUIET, FX, LG, PAL, hit, gather, windup, sigilTele, every, heroAt, feetOf, handOf, chest, feet, step, orbit, rnd, TAU, ctrOf } from './common.js';

export const echoState = { mode: null, until: 0, pct: .4, echoed: 0, healed: 0 };
const now = (g) => g.skillFx?.now?.() ?? g.time ?? 0;
const over = (q, y) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });
const P2 = PAL.peacock, A_ = PAL.arcane, F_ = PAL.fire, W_ = PAL.water, L_ = PAL.light, V_ = PAL.life, C_ = PAL.chaos, S_ = PAL.storm;

// ---------------------------------------------------------------------------------------------------------- the support's gifts
function heal(g, per, dur, id) { // per: a share of her max health a second, for dur seconds
  const H = g.hero, p = g.player; if (!H || !p) return;
  let acc = 0, shown = 0;
  g.skillCore.kit.add(null, dur, (e, k, dt) => {
    if (p.dead || !g.hero) return false;
    const mx = H.maxHp || 100, add = Math.min(mx - H.hp, mx * per * dt); if (add > 0) { H.hp += add; acc += add; echoState.healed += add; }
    if ((shown += dt) >= 1 && acc >= 1) { shown = 0; g.floatAt?.(p.pos, '+' + Math.round(acc), 'heal', 2.4); acc = 0; }
  });
  void id;
}
function tile(g, api, r, o) { // the Buff Bar's tile (store) and, for a stat, the blessing behind it
  const id = r.skill_id, name = r.variants?.support?.name || r.name;
  if (o.bonus) { bless(g, 'v2:' + id, o.bonus, o.dur, o.color, null); const b = g.skillFx.buffs.find((x) => x.id === 'v2:' + id); if (b) { b.skill = id; b.dur = o.dur; b.v2 = true; } }
  api.store.add(id, { name, desc: { he: o.desc, en: o.desc, es: o.desc }, dur: o.dur, vis: o.vis, stat: o.stat || null, max: 1, skill: id, party: false });
  g.syncHud?.(true); try { api.refresh?.(g.skillCore?.activeBuffs?.() || []); } catch { /* the bar's own */ }
}
const party = (g, kind, o) => { try { g.partyBuff?.send?.(kind, o); } catch { /* not in a party */ } };
const SUPPORT = {
  wiz2_ult(c, g, api, r) { tile(g, api, r, { dur: 6, bonus: { guard: .15 }, desc: '+15% guard, +5%/s', vis: 'halo_crown', stat: 'guard', color: P2[0] }); heal(g, .05, 6, r.skill_id); party(g, 'v2_wiz2_ult', { guard: .15, heal: .3, dur: 6, r: 8, color: P2[0], label: r.variants.support.name }); },
  wiz3_ult(c, g, api, r) { tile(g, api, r, { dur: 10, desc: '+4%/s', vis: 'rise_motes', color: V_[0] }); heal(g, .04, 10, r.skill_id); party(g, 'v2_wiz3_ult', { heal: .3, dur: 10, r: 8, color: V_[0], label: r.variants.support.name }); },
  wiz4_ult(c, g, api, r) { Object.assign(echoState, { mode: 'support', until: now(g) + 10 }); tile(g, api, r, { dur: 10, desc: 'echo 40%', vis: 'halo_crown', color: L_[0] }); },
  wiz5_ult(c, g, api, r) {
    const p = g.player; p.inv = Math.max(p.inv || 0, 3); tile(g, api, r, { dur: 3, desc: 'invulnerable 3 s', vis: 'ward_ring', color: L_[0] });
    party(g, 'v2_wiz5_ult', { guard: .4, dur: 3, r: 12, color: L_[0], label: r.variants.support.name });
    g.skillCore.kit.add(null, 3.5, (e) => { if (e.t < 3) return; const H = g.hero, mx = H.maxHp || 100, add = Math.min(mx - H.hp, mx * .4); if (add > 0) { H.hp += add; echoState.healed += add; g.floatAt?.(p.pos, '+' + Math.round(add), 'heal', 2.6); } party(g, 'v2_wiz5_ult_heal', { heal: .4, dur: 1, r: 12, color: L_[0], label: r.variants.support.name }); return false; });
    for (const f of c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 12, cap: 12, los: false })) {
      try { g.synergy?.apply?.(f, 'blind', { dur: 3 }); } catch { /* a foe that cannot be blinded */ }
      (f._sv2st ||= {}).blind = now(g) + 3; c.core.emit('sv2status', { cast: c, e: f, k: 'blind', dur: 3 });
    }
  },
};

// the support variant's whole cast: her pose and her look, then the tier's gift on the hit frame
function supportRun(L) {
  return (c, ctx) => {
    const r = ctx.rec, g = ctx.g, api = g.skillsV2, H = { ...QUIET, ...L(ctx) }, hf = r.animation_spec.hit_frame_s;
    c.e = { ...c.e, hits: [], dot: null, tele: false };
    runStd(c, H);
    c.at(hf, 'impact', () => { ctx.sound('impact'); try { H.impact(c, { r: c.e.radius }, ctrOf(c), [], 0); } catch (err) { console.warn('wizard ult look', err); } SUPPORT[r.skill_id]?.(c, g, api, r); });
    c.at(Math.max(hf + .05, c.end - .02), null, () => ctx.sound('end'));
    return c;
  };
}

// ---------------------------------------------------------------------------------------------------------- the looks
// a serpentine ribbon coiling round a centre (a dragon, Hera's peacock coils): get() the centre
function coil(F, get, o) {
  const t0 = performance.now(), pos = () => { const C = get(); if (!C) return null; const t = (performance.now() - t0) / 1000, a = t * (o.w ?? 1.6) + (o.a0 ?? 0); return { x: C.x + Math.cos(a) * o.r, y: (C.y ?? 0) + (o.y ?? 1.2) + Math.sin(t * 3.1 + (o.a0 ?? 0)) * (o.bob ?? .5), z: C.z + Math.sin(a) * o.r }; };
  F.ribbon(pos, { color: o.color, width: o.width ?? .35, len: o.len ?? 34, life: o.life, hold: true, tail: 1.3, pulse: 6, colors: o.colors });
  F.orb(pos(), { color: o.color, core: o.core || '#ffffff', size: o.head ?? .3, life: o.life, upd: (e, k, obj) => { const q = pos(); if (q) obj.position.set(q.x, q.y, q.z); } });
  return pos;
}
const LOOK = {
  wiz2_ult: {
    damage: () => ({
      windup: windup('fire', { up: 1.7 }),
      zone(c, ctr, life) { const F = LG(c), C = { ...ctr }, r = c.e.radius || 8; for (let i = 0; i < 2; i++) coil(F, () => C, { r: r * (.62 + i * .25), w: i ? -1.3 : 1.6, a0: i * Math.PI, color: i ? F_[2] : F_[0], core: F_[3], life, width: .42, len: 40 }); F.decal(C, { kind: 'scorch', r: r * .8, life: life + 1, op: .55 }); F.ring(C, { color: F_[0], r0: r, r1: r * .97, life, hold: true, op: .4 }); F.rise(C, { r: r * .8, n: 16, colors: [F_[1], F_[0]], h: 2, loop: true, total: life, size: [.06, .12] }); },
      impact(c, h, ctr, foes) { const F = LG(c); F.ring(ctr, { color: F_[1], r0: 1, r1: c.e.radius || 8, life: .6 }); for (const f of foes.slice(0, 6)) hit(F, 'fire', chest(f), 1); },
    }),
    support: () => ({
      windup: windup('life', { up: 1.7 }),
      impact(c) { const F = LG(c), get = feetOf(c); for (let i = 0; i < 3; i++) coil(F, get, { r: 1.1 + i * .25, w: 2 - i * .5, a0: i * TAU / 3, color: P2[i % 3], core: P2[1], life: 6, width: .18, len: 22, head: .14, y: .9 + i * .35, bob: .25 }); F.sigil(get, { kind: 'eye', color: P2[0], r: 1.4, follow: get, life: 6, spin: .4, op: .6 }); F.rise(get(), { follow: get, r: 1, n: 12, colors: [P2[3], P2[1], P2[0]], h: 2, loop: true, total: 6 }); F.glow(heroAt(c), { color: P2[0], size: 2.6, life: .5 }); },
    }),
  },
  wiz3_ult: {
    damage: () => ({
      windup(c) { windup('water', { up: 1.8 })(c); },
      telegraph: sigilTele('wave', W_[0], { op: .55 }),
      impact(c, h, ctr, foes) {
        const F = LG(c), r = c.e.radius || 7;
        for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; F.glow({ x: ctr.x + Math.cos(a) * 1.6, y: (ctr.y ?? 0) + 3.5, z: ctr.z + Math.sin(a) * 1.6 }, { tex: 'shard', color: W_[1], size: .9, sy: 2, life: .35, vel: { x: 0, y: -10, z: 0 } }); }
        F.ring(ctr, { color: W_[0], r0: .5, r1: r, life: .8 }); F.ring(ctr, { color: W_[1], r0: .3, r1: r * .7, life: 1, op: .6 }); F.decal(ctr, { kind: 'wave', r: r * .9, life: 1.6, add: true, color: W_[0], op: .7 });
        F.shell(ctr, { dome: true, r: r * .6, sy: .35, color: W_[0], color2: W_[1], burst: true, life: .7 });
        F.burst(over(ctr, .5), { n: 22, colors: [W_[1], W_[0], W_[3]], speed: 6, up: 1.6, gravity: 9, drag: .4, life: [.6, 1], size: [.08, .16] });
        for (const f of foes.slice(0, 6)) hit(F, 'water', chest(f), .8);
      },
    }),
    support: () => ({
      windup: windup('life', { up: 1.8 }),
      impact(c) { const F = LG(c), at = ctrOf(c), r = 8; F.pillar(at, { color: L_[0], core: L_[1], r: .3, h: 7, life: 10, out: .1, riseT: .05 }); F.sigil(at, { kind: 'asclepius', color: L_[0], r: 1.8, vertical: true, face: c.p.facing, y: 3.4, life: 10, spin: 0, op: .85, out: .1 }); F.pool(at, { r, color: V_[0], op: .3, life: 10, pulse: 1.5 }); F.ring(at, { color: V_[0], r0: .5, r1: r, life: .8 }); F.rise(at, { r: r * .8, n: 18, colors: [V_[1], V_[0], V_[3]], h: 2.2, loop: true, total: 10 }); },
    }),
  },
  wiz4_ult: {
    damage: () => ({
      windup: windup('arcane', { up: 1.9 }),
      impact(c, h, ctr, foes) { const F = LG(c); F.ring(feet(c.p), { color: A_[0], r0: .5, r1: c.e.radius || 10, life: .6 }); for (const f of foes.slice(0, 6)) { F.beam(over(chest(c.p), .9), chest(f), { color: A_[0], core: '#ffffff', width: .14, life: .35 }); hit(F, 'arcane', chest(f), .8); } faces(F, c, A_, F_[0], 10); },
      buff(c) { if (!c.remote) Object.assign(echoState, { mode: 'damage', until: now(c.g) + 10 }); },
    }),
    support: () => ({ windup: windup('light', { up: 1.9 }), impact(c) { const F = LG(c); faces(F, c, L_, V_[0], 10, 'key'); F.ring(feet(c.p), { color: L_[0], r0: .4, r1: 3, life: .6 }); } }),
  },
  wiz5_ult: {
    damage: () => ({
      windup(c) { const F = FX(c), at = ctrOf(c), hf = c.rec.animation_spec.hit_frame_s; gather(F, 'chaos', handOf(c, 1, 1.9), hf); F.sigil(at, { kind: 'chaos', color: C_[3], r: 6, y: 9, life: hf + .8, spin: -.3, op: .7 }); F.decal(at, { kind: 'rift', r: 7, life: hf + 1.5, add: true, op: .6 });
        every(F, 6, hf / 6, (i) => { const q = { x: at.x + rnd(-8, 8), y: (at.y ?? 0) + 9, z: at.z + rnd(-8, 8) }; FX(c).glow(q, { color: C_[i % 3], size: 1.4, life: .7, vel: { x: 0, y: -14, z: 0 }, floor: (at.y ?? 0) + .3 }); }); },
      impact(c, h, ctr, foes) { const F = LG(c), r = c.e.radius || 12; F.ring(ctr, { color: C_[3], r0: 1, r1: r, life: .7 }); F.shell(ctr, { dome: true, r: r * .5, sy: .4, color: C_[3], color2: '#ffffff', burst: true, life: .6 }); for (let i = 0; i < 3; i++) F.glow(over(ctr, 1), { color: C_[i], size: 5 - i, life: .4 }); for (const f of foes.slice(0, 8)) hit(F, ['fire', 'frost', 'storm'][Math.floor(rnd(0, 3))], chest(f), 1); },
    }),
    support: () => ({
      windup(c) { const F = FX(c), at = ctrOf(c), hf = c.rec.animation_spec.hit_frame_s; gather(F, 'light', handOf(c, 1, 1.9), hf); F.sigil(at, { kind: 'sun', color: L_[0], r: 4, y: 9, life: hf + 1, spin: .2, op: .8 }); },
      impact(c) { const F = LG(c), at = ctrOf(c); F.sigil(at, { kind: 'sun', color: L_[0], r: 7, life: 3.5, spin: .25, op: .9 }); F.pillar(at, { color: L_[0], core: L_[1], r: 3.5, h: 9, life: 3.2, out: .2 }); F.decal(at, { kind: 'meadow', r: 9, life: 4 }); F.ring(at, { color: L_[1], r0: 1, r1: 12, life: .8 }); F.shell(heroAt(c, .5), { r: 1.1, sy: 1.2, color: L_[0], color2: '#ffffff', follow: heroAt(c, .5), life: 3, mode: 2, op: .6 }); F.rise(at, { r: 6, n: 20, colors: [L_[1], L_[0], '#ffffff'], h: 3, loop: true, total: 3.5 }); },
    }),
  },
};
// three translucent faces (Hecate's) about her head and a crown of three torches, for t seconds
function faces(F, c, P, flame, t, kind = 'hecate') {
  const head = heroAt(c, 1.05);
  for (let i = 0; i < 3; i++) { const at = orbit(head, .75, .9, .15, i * TAU / 3); F.sigil(at, { kind, color: P[0], r: .32, vertical: true, follow: at, faceFn: () => c.p.facing + Math.PI, life: t, spin: 0, op: .7, out: .08 }); F.glow(at, { color: P[1], size: .9, follow: at, life: t, hold: true, op: .35 }); }
  for (let i = 0; i < 3; i++) { const at = orbit(heroAt(c, 1.25), .32, 1.6, 0, i * TAU / 3); F.glow(at, { tex: 'tongue', color: flame, size: .3, sy: 1.6, follow: at, life: t, hold: true, pulse: 11 }); }
}

const EL = { wiz2_ult: 'fire', wiz3_ult: 'water', wiz4_ult: 'arcane', wiz5_ult: 'chaos' };
export const ULTS = {};
for (const [id, V] of Object.entries(LOOK)) {
  const sup = supportRun(V.support);
  ULTS[id] = { el: EL[id], look: (ctx) => V.damage(ctx), runFor: (variant) => (variant === 'support' ? sup : undefined), supportLook: V.support };
}

// ---------------------------------------------------------------------------------------------------------- the biting summons
// what other players see of a summon (net.js replays hooks, never a run): her windup, then the summon for its life, no bolts
const summonRemote = (o) => ({ look: () => ({ ...QUIET, windup: o.windup || QUIET.windup, zone(c, ctr, life) { o.start(LG(c), c, ctr, life); } }) });
function summon(o) {
  return Object.assign((c, ctx) => {
    const r = ctx.rec, g = ctx.g, p = c.p, e0 = c.e, hf = r.animation_spec.hit_frame_s, dur = r.duration || 8;
    const n = Math.max(3, Math.round(dur)), beu = (r.damage_or_heal_scaling.beu_per_target || 0) / n, reach = Math.min(14, r.range_and_area.range_m || 12);
    const H = { ...QUIET, windup: o.windup || QUIET.windup };
    c.e = { ...e0, hits: [], dot: null, tele: false };
    runStd(c, H);
    c.at(hf, 'impact', () => {
      const F = LG(c), ctr = ctrOf(c), st = o.start(F, c, ctr, dur); let first = true;
      const sc = Object.create(c); Object.defineProperty(sc, 'done', { value: false, writable: true }); // (the summon strikes on after her pose is done: the core refuses a done cast's blows)
      const fire = (i) => {
        if (p.dead) return;
        const from = st.from(i); if (!from) return;
        const f = c.core.targets({ kind: 'circle', x: from.x, z: from.z, r: reach, cap: 1, los: false })[0]; if (!f) return;
        if (p.dead) { sc.done = true; return; }
        if (c.core.strike(sc, f, beu, { set: new Set(), phase: 'tick' })) { ctx.applyStatuses([f]); o.bolt(F, from, f, i); if (first) { first = false; ctx.sound('impact'); } }
      };
      fire(0);
      every(F, n - 1, dur / n, (i) => fire(i + 1), dur, true);
    });
    c.at(Math.max(hf + .05, c.end - .02), null, () => ctx.sound('end'));
    return c;
  }, { o });
}
export const SUMMONS = {
  // a small owl-like orb of violet light with a ring, firing small bolts (it keeps to her shoulder)
  wiz3_familiar: { el: 'arcane', run: summon({
    windup: windup('arcane', { up: 1.5 }),
    start(F, c, ctr, dur) {
      const t0 = performance.now(), at = () => { if (c.p.dead) return null; const q = heroAt(c, 1.2)(); const t = (performance.now() - t0) / 1000; return { x: q.x + Math.cos(t * 1.2) * .9, y: q.y + .25 + Math.sin(t * 2.3) * .12, z: q.z + Math.sin(t * 1.2) * .9 }; };
      F.orb(at(), { color: A_[0], core: A_[1], size: .3, pulse: 5, life: dur, upd: (e, k, o) => { const q = at(); if (q) o.position.set(q.x, q.y, q.z); } });
      F.glow(at, { color: A_[0], size: 1.4, follow: at, life: dur, hold: true, pulse: 4, op: .6 }); F.sigil(at, { kind: 'owl', color: A_[0], r: .5, vertical: true, follow: at, faceFn: () => c.p.facing + Math.PI, life: dur, spin: 0, op: .8, out: .06 });
      F.ring(at(), { color: A_[1], r0: .1, r1: .9, y: 0, life: .5 });
      F.motes({ n: 6, colors: [A_[1], A_[0]], follow: at, loop: true, total: dur, life: [.4, .7], size: [.03, .06], drag: 1, at: () => ({ x: rnd(-.1, .1), y: 0, z: rnd(-.1, .1) }), vel: () => ({ x: rnd(-.2, .2), y: rnd(-.3, .1), z: rnd(-.2, .2) }) });
      return { from: () => at() };
    },
    bolt(F, from, f) { F.beam(from, chest(f), { color: A_[0], core: '#ffffff', width: .08, life: .2, extend: .08 }); hit(F, 'arcane', chest(f), .45); },
  }) },
  // three floating torches with violet flame orbiting at shoulder height, fire bolts
  wiz4_torches: { el: 'fire', run: summon({
    windup: windup('fire', { up: 1.6 }),
    start(F, c, ctr, dur) {
      const ats = [0, 1, 2].map((i) => orbit(heroAt(c, .85), 1.05, 1.4, 0, i * TAU / 3));
      for (const at of ats) { F.glow(at, { tex: 'tongue', color: A_[0], size: .62, sy: 1.7, follow: at, life: dur, hold: true, pulse: 13 }); F.glow(at, { color: F_[0], size: 1.1, follow: at, life: dur, hold: true, op: .6 }); F.motes({ n: 4, colors: [A_[1], F_[1]], follow: at, loop: true, total: dur, life: [.3, .5], size: [.03, .06], gravity: -2, drag: 1, at: () => ({ x: 0, y: .1, z: 0 }), vel: () => ({ x: rnd(-.2, .2), y: rnd(.3, .8), z: rnd(-.2, .2) }) }); }
      return { from: (i) => ats[i % 3]() };
    },
    bolt(F, from, f) { F.beam(from, chest(f), { color: F_[0], core: A_[1], width: .1, life: .22, extend: .1 }); hit(F, 'fire', chest(f), .5); },
  }) },
};
for (const S of Object.values(SUMMONS)) S.remote = summonRemote(S.run.o);
