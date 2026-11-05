// SKILLS V2, package W: the look of each of the warrior's 49 skills (8 core a job, the five mobility moves and the four
// ultimates), built from the record's vfx_spec motif (catalog/warrior.js `vx`) with the pieces of fx.js. A look is a set of
// skillstd.js runStd hooks (windup, telegraph, launch, contact, impact, land, dash*, buff, zone, end) the runtime merges over
// its generic look (runtime.js overrideSkill { look }); every hook a warrior look does not use is silenced here, so no generic
// placeholder ever shows under it. The mechanics (targets, blows, statuses, buffs) stay the runtime's; a look only draws, plays
// the class's hit-stop and shake (her own casts), and shows the statuses it landed (stun stars, bleed, Sunder, the taunt tick,
// Order to Strike's pennant, a pinned spear, Ladon's coils), each for its own duration.
import * as THREE from '../../../three.module.min.js';
import {
  TIER, EARTH, STONE, fxCtx, arc, streak, pillar, helix, ring, wave, dust, sparks, motes, rocks, bloom, glint, decal, glyph, ghost,
  trail, spearMesh, aspis, towerShield, dome, banner, column, clubMesh, chain, put, handOf, ahead, foeTop, foeMid, weight, easeOut, sm, clamp, rnd, TAU,
} from './fx.js';

const NOOP = () => {};
const SILENT = { windup: NOOP, impact: NOOP, contact: NOOP, telegraph: NOOP, dashStart: NOOP, dashStep: NOOP, dashEnd: NOOP, land: NOOP, buff: NOOP, zone: NOOP, end: NOOP };
const durOf = (rec, k, d) => rec.status_effects.find((s) => s.status === k)?.duration_s ?? d;
const has = (rec, k) => rec.status_effects.some((s) => s.status === k);
const alive = (f) => f && !f.dead;
const gy = (X, x, z, y) => X.c.kit.raw.ground(x, z, y);
const pos3 = (q, y = 0) => ({ x: q.x, y: (q.y ?? 0) + y, z: q.z });
const atFeet = (X, q) => ({ x: q.x, y: gy(X, q.x, q.z, q.y), z: q.z });

// ------------------------------------------------------------------------------------------------ shared beats
// a blow landing on foes: a hot bloom, bronze sparks, a puff at their feet, the class's hit-stop and shake
function blows(X, foes, o = {}) {
  const C = X.T;
  for (const f of foes.slice(0, o.cap ?? 4)) {
    const m = foeMid(f);
    bloom(X, m, { color: o.bloom || C.glow, r: o.r ?? 1.3 });
    sparks(X, m, { n: o.sparks ?? 6, colors: o.colors || ['#ffffff', C.hot, C.body], speed: o.speed ?? 4.5, up: 3 });
    if (o.dust !== false) dust(X, atFeet(X, f.pos), { n: 3, r: .5, size: .6, speed: 1.2, life: .8 });
  }
  // the blow marks the ground under the first two it lands on (a bold, readable beat at the game's camera)
  if (o.mark !== false) for (const f of foes.slice(0, 2)) decal(X, atFeet(X, f.pos), { kind: 'crater', r: .75, life: 1.1, op: .55, grow: .12 });
  weight(X, foes, { stop: o.stop ?? .07, shake: o.shake ?? .14 });
}
// a heavy blow into the ground: ring, standing wave, crack, dust, stones
function slam(X, at, r, o = {}) {
  const C = X.T, A = atFeet(X, at);
  ring(X, A, { r0: .3, r1: r, color: o.ring || C.body, life: o.life ?? .5, inner: .72 });
  wave(X, A, { r0: .3, r1: r * .92, h: o.h ?? .7, color: o.wave || C.glow, life: (o.life ?? .5) * .9, op: .55 });
  if (o.crack !== false) decal(X, A, { kind: 'crack', r: o.crackR ?? r * .7, seam: o.seam ?? null, life: o.crackLife ?? 2.2 });
  dust(X, A, { n: o.dust ?? 8, r: r * .4, size: .9, speed: r * .9, up: .4, life: 1.2 });
  if (o.rocks !== 0) rocks(X, A, { n: o.rocks ?? 5, speed: 2.5 + r * .4, up: 4.5 });
  bloom(X, pos3(A, .3), { color: C.glow, r: r * .7, op: .7 });
  weight(X, o.foes || [], { stop: o.stop ?? .08, shake: o.shake ?? .3, always: true });
}
// the statuses the record landed on these foes, drawn for their own time (outliving the cast's pose where they last)
function statusLooks(X, foes) {
  const R = X.rec, C = X.T;
  for (const f of foes.slice(0, 4)) {
    if (has(R, 'stun')) { const d = durOf(R, 'stun', 1); for (let i = 0; i < 3; i++) glint(X, foeTop(f), { color: '#fff4c0', r: .34, life: d, spin: 3, keep: true, follow: (e) => (alive(f) ? { x: f.pos.x + Math.sin(e.t * 4 + i * 2.1) * .45, y: f.pos.y + (f.T?.height || 1.8) * 1.12, z: f.pos.z + Math.cos(e.t * 4 + i * 2.1) * .45 } : null) }); }
    if (has(R, 'bleed')) motes(X, () => (alive(f) ? foeMid(f) : null), { n: 4, colors: ['#8a1018', '#c8323a'], add: false, life: Math.min(3, durOf(R, 'bleed', 3)), r: .3, h: -1, y0: .3, rate: .7, size: .14, keep: true });
    if (has(R, 'sunder')) { glyph(X, 'shieldmark', foeTop(f, 1.05), { color: '#ff9a60', r: .5, life: .9, follow: () => (alive(f) ? foeTop(f, 1.05) : null), keep: true }); sparks(X, foeMid(f), { n: 3, colors: ['#8a5a2a', '#c88a3a'], speed: 2, up: 2, gravity: 14, life: .6 }); }
    if (has(R, 'taunt')) glyph(X, 'threat', foeTop(f, 1.2), { color: '#ff4a3a', r: .42, life: Math.min(4, durOf(R, 'taunt', 3)), keep: true, follow: (e) => (alive(f) ? { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * 1.2 + Math.sin(e.t * 5) * .05, z: f.pos.z } : null) });
    if (has(R, 'break')) { glyph(X, 'shieldmark', foeTop(f, 1.05), { color: '#ffe08a', r: .6, life: .7, grow: .5, follow: () => (alive(f) ? foeTop(f, 1.05) : null) }); sparks(X, foeMid(f), { n: 4, colors: ['#ffffff', '#ffe08a'], speed: 5, up: 4, life: .5 }); }
    if (has(R, 'slow')) ring(X, f.pos, { r0: .9, r1: .9, hold: true, color: C.dust, inner: .7, op: .45, life: Math.min(3, durOf(R, 'slow', 2)), keep: true, add: false, follow: () => (alive(f) ? f.pos : null) });
  }
}

// ------------------------------------------------------------------------------------------------ the 49 looks
// each: (X) => hooks; X = { c, g, B, dim, rec, T (the job's colours), O (one cast's own state) }
const LOOK = {
  // ================================================================== Hoplite
  war1_thrust: (X) => ({
    windup(c) { glint(X, handOf(c.p, 1, 1.2, .2), { color: X.T.hot, r: .4, life: .25 }); },
    impact(c, h, ctr, foes) {
      const p = c.p, A = handOf(p, 1, 1.15, .4), B = foes[0] ? foeMid(foes[0]) : ahead(p, 4.5, 1.15);
      streak(X, A, B, { w: .16, hot: '#ffffff', body: X.T.body, life: .3, sweep: .22, tail: .9 });
      bloom(X, B, { color: X.T.hot, r: .9 });
      dust(X, atFeet(X, ahead(p, .7)), { n: 3, r: .3, size: .5, speed: 1.4, a0: p.facing, spread: 1.6, life: .7 });
      blows(X, foes, { sparks: 5, shake: .1 }); statusLooks(X, foes);
    },
  }),
  war1_arc: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, f = p.facing;
      arc(X, { at: p.pos, f, r: 2.2, a0: -1.25, a1: 1.25, y: 1.05, roll: .12, w: .5, hot: '#fff2c0', body: '#ff8a2a', tailCol: '#b42a2a', life: .42, sweep: .3, tail: .75 });
      arc(X, { at: p.pos, f, r: 2.25, a0: -1.2, a1: 1.2, y: 1.0, roll: .12, w: .22, hot: '#ffd890', body: '#c8323a', life: .5, sweep: .32, tail: .5, add: false, op: .55 });
      for (let i = 0; i < 4; i++) { const a = f + (i / 3 - .5) * 2.2; sparks(X, { x: p.pos.x + Math.sin(a) * 2.2, y: p.pos.y + 1, z: p.pos.z + Math.cos(a) * 2.2 }, { n: 2, colors: ['#ffc060', '#ff6a2a'], speed: 1, up: .5, gravity: 5, life: .7, size: .14 }); }
      arc(X, { at: { x: p.pos.x, y: gy(X, p.pos.x, p.pos.z, p.pos.y), z: p.pos.z }, f, r: 2.3, a0: -1.1, a1: 1.1, y: .06, w: .28, hot: '#5a2810', body: '#2a140a', life: 1.6, sweep: .12, tail: 1, add: false, op: .55 });
      blows(X, foes, { sparks: 3, colors: ['#ffe0a0', '#ff8a2a'], shake: .12 });
    },
  }),
  war1_bash: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, S = handOf(p, -1, 1.1, .75);
      const m = aspis({ r: .55, color: X.T.body, op: 0 }); m.position.set(S.x, S.y, S.z); m.lookAt(S.x + Math.sin(p.facing), S.y, S.z + Math.cos(p.facing));
      put(X, m, .3, (e, k) => { m.scale.setScalar(1 + easeOut(k) * .9); m.material.opacity = .9 * X.dim * (1 - k); });
      ring(X, p.pos, { r0: .5, r1: 1.8, color: X.T.hot, life: .3 });
      glint(X, S, { color: '#ffffff', r: 1, life: .2 });
      blows(X, foes, { sparks: 7, shake: .16, stop: .085 }); statusLooks(X, foes);
    },
  }),
  war1_leap: (X) => ({
    telegraph(c, pt, life) { ring(X, pt, { r0: 2.9, r1: 2.9, hold: true, color: X.T.body, inner: .86, op: .8, life }); ring(X, pt, { r0: .2, r1: 2.9, color: X.T.deep, inner: 0, op: .25, add: false, life, ease: (q) => q }); },
    dashStart(c) { dust(X, atFeet(X, c.p.pos), { n: 4, r: .4, size: .7, speed: 1.5, life: .7 }); for (const s of [-1, 1]) trail(X, () => (c.done ? null : handOf(c.p, s * .6, .25, -.1)), { color: '#fff4d8', size: .1, life: .3, dur: .55 }); },
    land(c, pos) { slam(X, pos, 3, { rocks: 5, dust: 8, shake: .32 }); },
    impact(c, h, ctr, foes) { blows(X, foes, { dust: false, shake: 0 }); statusLooks(X, foes); },
  }),
  war1_quake: (X) => ({
    windup(c) { ring(X, c.p.pos, { r0: .6, r1: 3.6, color: X.T.body, inner: .9, op: .5, life: X.rec.animation_spec.hit_frame_s, ease: (q) => q * q }); motes(X, () => handOf(c.p, 1, 1.6, .1), { n: 4, colors: [X.T.hot, X.T.body], life: .5, r: .2, h: .4, size: .12 }); },
    impact(c, h, ctr, foes) { const p = c.p; slam(X, ahead(p, .9), 3.6, { foes, rocks: 6, seam: '#ffb050', h: .5 }); dust(X, atFeet(X, p.pos), { n: 6, r: 2.2, size: 1.2, speed: 1.4, up: .2, life: 1.6, op: .45 }); blows(X, foes, { dust: false, shake: 0, sparks: 3 }); statusLooks(X, foes); },
  }),
  war1_stoneskin: (X) => ({
    buff(c) {
      const p = c.p;
      for (const [y, r, d] of [[.55, .55, 0], [.95, .5, .05], [1.3, .44, .1]]) arc(X, { at: p.pos, f: p.facing + d * 9, r, a0: -Math.PI, a1: Math.PI, y, w: .1, hot: '#f0ece0', body: '#9a9286', life: .7, sweep: .45, tail: 1, add: false, op: .9, n: 32 });
      dust(X, atFeet(X, p.pos), { n: 5, r: .5, size: .6, speed: 1, colors: STONE, life: .9 });
      rocks(X, p.pos, { n: 4, speed: 1.2, up: 2.5, size: .18, y0: 1 });
      ring(X, p.pos, { r0: 1.4, r1: .5, color: '#c8c0b0', inner: .8, op: .6, life: .45 });
    },
  }),
  war1_challenge: (X) => ({
    windup(c) { for (const t of [0, .16]) setTimeoutKit(X, t, () => { const S = handOf(c.p, -1, 1.1, .6); glint(X, S, { color: X.T.hot, r: .8, life: .18 }); sparks(X, S, { n: 2, speed: 2, up: 1.5 }); }); },
    impact(c, h, ctr, foes) {
      const p = c.p;
      ring(X, p.pos, { r0: .5, r1: 8, color: '#ff5a40', inner: .9, life: .65 });
      wave(X, p.pos, { r0: .5, r1: 7.5, h: .9, color: '#c8323a', life: .6, op: .45 });
      ring(X, p.pos, { r0: 1.3, r1: 1.3, hold: true, color: X.T.body, inner: .82, op: .55, life: 1.2, pulse: 8 });
      for (const k of [0, .12, .24]) ring(X, handOf(p, 0, 1.6, .5), { r0: .2, r1: 1.1, color: '#ffd0a0', inner: .8, life: .35, delay: k, y: p.pos.y + 1.6 + k, lift: 0 });
      statusLooks(X, foes); weight(X, foes, { stop: 0, shake: .12, always: true });
    },
  }),
  war1_riposte: (X) => ({
    windup(c) { const S = () => (c.done ? null : handOf(c.p, -1, 1.1, .5)); ring(X, c.p.pos, { r0: .9, r1: .9, hold: true, color: X.T.hot, inner: .85, life: X.rec.animation_spec.hit_frame_s, op: .7, follow: () => c.p.pos }); motes(X, S, { n: 5, colors: [X.T.hot, '#ffffff'], r: .3, h: .3, rate: 1.5, size: .12, life: X.rec.animation_spec.hit_frame_s }); },
    impact(c, h, ctr, foes) {
      const p = c.p, S = handOf(p, -1, 1.15, .7), B = foes[0] ? foeMid(foes[0]) : ahead(p, 2.8, 1.1);
      glint(X, S, { color: '#ffffff', r: 1.3, life: .22 }); sparks(X, S, { n: 5, colors: ['#ffffff', '#fff0c0'], speed: 5, up: 2 });
      streak(X, handOf(p, 1, 1.1, .3), B, { w: .14, hot: '#ffffff', body: '#e0303a', life: .3, sweep: .2, tail: .8 });
      blows(X, foes, { bloom: '#ff6a50', sparks: 4, stop: .09, shake: .15 }); statusLooks(X, foes);
    },
  }),
  war1_mob: (X) => ({
    dashStart(c) {
      const p = c.p, m = towerShield({ color: X.T.body, op: 0 });
      put(X, m, .9, (e, k) => { const P = ahead(p, .95, 1.05); m.position.set(P.x, P.y, P.z); m.rotation.set(0, p.facing, 0); m.material.opacity = .75 * X.dim * Math.min(1, k * 6) * (1 - sm((k - .7) / .3)); });
      X.O.furrow = 0;
    },
    dashStep(c, pos) { if ((X.O.furrow = (X.O.furrow || 0) + 1) % 3 === 0) dust(X, atFeet(X, ahead(c.p, -.4)), { n: 2, r: .3, size: .8, speed: .8, up: .3, life: 1, a0: c.p.facing + Math.PI, spread: 1.2 }); },
    dashEnd(c, pos) { dust(X, atFeet(X, pos), { n: 5, r: .6, size: .9, speed: 2, life: .9, a0: c.p.facing, spread: 2.4 }); weight(X, [], { shake: .15, always: true }); },
    impact(c, h, ctr, foes) { for (const f of foes.slice(0, 4)) { bloom(X, foeMid(f), { color: X.T.hot, r: 1 }); dust(X, atFeet(X, f.pos), { n: 2, r: .4, size: .6, speed: 1.6, life: .7 }); } weight(X, foes, { stop: .05, shake: .1 }); },
  }),

  // ================================================================== Myrmidon
  war2_combo: (X) => ({
    impact(c, h, ctr, foes, i) {
      const p = c.p, side = i % 2 ? -1 : 1, A = handOf(p, side * .6, 1.1 + i * .08, .4), B = foes[0] ? foeMid(foes[0]) : ahead(p, 2.8, 1.1 + (i - 1) * .12, p.facing + side * .12);
      streak(X, A, B, { w: .2, hot: '#ffffff', body: X.T.glow, tailCol: X.T.body, life: .3, sweep: .2, tail: .8 });
      blows(X, foes, { sparks: 3, r: 1, shake: .08 + i * .04, stop: i === 2 ? .08 : .05 });
      const k = Math.min(3, i + 1);
      for (let j = 0; j < k; j++) glyph(X, 'chevron', { x: p.pos.x, y: p.pos.y + 2.25 + j * .18, z: p.pos.z }, { color: X.T.glow, r: .32, life: .7, follow: () => ({ x: p.pos.x, y: p.pos.y + 2.25 + j * .18, z: p.pos.z }) });
    },
  }),
  war2_cleave: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, f = p.facing;
      arc(X, { at: p.pos, f, r: 2.6, a0: -Math.PI * .1, a1: Math.PI * 2.05, y: .95, roll: .05, w: .55, hot: '#ffffff', body: X.T.glow, tailCol: X.T.body, life: .5, sweep: .34, tail: .65, n: 44 });
      arc(X, { at: p.pos, f, r: 2.7, a0: 0, a1: Math.PI * 2, y: .9, roll: .05, w: .25, hot: X.T.body, body: X.T.deep, life: .55, sweep: .36, tail: .5, add: false, op: .5, n: 44 });
      dust(X, atFeet(X, p.pos), { n: 7, r: 1.2, size: .9, speed: 2.4, up: .4, life: 1.1 });
      ring(X, p.pos, { r0: 1.5, r1: 3.4, color: X.T.body, life: .4, inner: .85 });
      blows(X, foes, { sparks: 4, shake: .16 });
    },
  }),
  war2_spear: (X) => ({
    launch(c, from, dir) {
      const m = spearMesh({ len: 2.4, tip: '#fff0c0', shaft: '#7a5634', glow: X.T.glow }); m.position.set(from.x, from.y, from.z);
      const ent = put(X, m, 3, () => {});
      trail(X, () => (ent.dead ? null : m.position), { color: X.T.dust, size: .2, life: .45, dur: 3 });
      X.O.from = from; return ent;
    },
    contact(c, pos, foe) {
      const p = c.p, d = durOf(X.rec, 'root', 1.5), m = spearMesh({ len: 2.2, tip: '#fff0c0', shaft: '#7a5634', glow: X.T.glow });
      const at = foe ? { x: foe.pos.x, y: gy(X, foe.pos.x, foe.pos.z, foe.pos.y), z: foe.pos.z } : atFeet(X, pos);
      const dir = Math.atan2(at.x - p.pos.x, at.z - p.pos.z);
      m.position.set(at.x - Math.sin(dir) * .4, at.y + .75, at.z - Math.cos(dir) * .4); m.rotation.set(0, dir, 0, 'YXZ'); m.rotateX(.6);
      put(X, m, d + .35, (e, k) => {
        const g = m.userData.glow; if (g) g.material.opacity = .5 + .4 * Math.sin(e.t * 9);
        if (e.t > d) { const u = (e.t - d) / .35; m.position.lerp(handOf(p, 1, 1.2, .3), Math.min(1, u * .6)); m.traverse((o) => { if (o.material) o.material.opacity = 1 - u; if (o.material) o.material.transparent = true; }); }
      }, true);
      setTimeoutKit(X, d, () => streak(X, { ...m.position }, handOf(p, 1, 1.2, .3), { w: .08, hot: '#ffffff', body: X.T.glow, life: .4, sweep: .5, tail: 1, keep: true }), true);
      if (foe) { ring(X, at, { r0: .3, r1: 1.2, color: X.T.glow, life: .35 }); blows(X, [foe], { sparks: 6, shake: .14 }); decal(X, at, { kind: 'crack', r: .8, life: d + .5 }); }
      else { dust(X, at, { n: 4, r: .3, size: .7 }); }
    },
    impact(c, h, ctr, foes) { statusLooks(X, foes); },
  }),
  war2_earthsplit: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, f = c.origin.f, L = 10, o = c.origin;
      for (let s = 1; s <= L; s += 1.25) {
        const q = { x: o.x + Math.sin(f) * s, y: o.y, z: o.z + Math.cos(f) * s }, dl = (s / 20);
        setTimeoutKit(X, dl, () => { decal(X, q, { kind: 'crack', r: 1.4, seam: '#ffb050', rot: f + rnd(-.3, .3), life: 2.2, op: 1 }); dust(X, atFeet(X, q), { n: 1, r: .2, size: .9, speed: .8, up: .6, life: 1 }); if ((s | 0) % 2) rocks(X, q, { n: 1, speed: 1.2, up: 5, size: .34 }); });
      }
      setTimeoutKit(X, .02, () => { const ex = o.x + Math.sin(f) * L, ez = o.z + Math.cos(f) * L; streak(X, { x: o.x, y: gy(X, o.x, o.z, o.y) + .3, z: o.z }, { x: ex, y: gy(X, ex, ez, o.y) + .3, z: ez }, { w: .38, hot: '#fff0c0', body: '#ff9a40', tailCol: X.T.deep, life: 1, sweep: .55, tail: .8, flat: true, underOp: .7 }); }); // (the glowing seam: a flat blade and a standing one, so it reads over the grass)
      bloom(X, ahead(p, .9, .3), { color: X.T.glow, r: 1.2 });
      for (const f2 of foes.slice(0, 4)) setTimeoutKit(X, Math.hypot(f2.pos.x - o.x, f2.pos.z - o.z) / 20, () => { blows(X, [f2], { shake: .12 }); rocks(X, f2.pos, { n: 2, speed: 1.5, up: 6 }); });
      weight(X, [], { shake: .25, always: true });
    },
  }),
  war2_breaker: (X) => ({
    windup(c) { const p = c.p; glyph(X, 'eye', handOf(p, 1, 1.9, .2), { color: X.T.glow, r: .5, life: X.rec.animation_spec.hit_frame_s, follow: (e, k) => (c.done ? null : handOf(p, 1, 1.9 - k * .2, .2)), upd: (e, k, s) => { s.material.opacity = .4 + .6 * k; s.scale.setScalar(.35 + k * .35); } }); },
    impact(c, h, ctr, foes) {
      const p = c.p, at = foes[0] ? foes[0].pos : ahead(p, 1.8);
      pillar(X, at, { h: 4.5, w: .28, hot: '#ffffff', body: X.T.glow, life: .35, sweep: .25, tail: 1 });
      decal(X, at, { kind: 'crater', r: 1.4, life: 2.6 }); slam(X, at, 2.2, { crack: false, rocks: 6, foes, shake: .3 });
      blows(X, foes, { dust: false, shake: 0, sparks: 8, stop: .09 }); statusLooks(X, foes);
    },
  }),
  war2_myrmidons: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, f = c.origin.f, o = c.origin, rx = -Math.cos(f), rz = Math.sin(f);
      for (let i = 0; i < 6; i++) {
        const lat = (i - 2.5) * .55, back = -1.2 - (i % 2) * .5;
        ghost(X, { pos: { x: o.x + rx * lat + Math.sin(f) * back, y: o.y, z: o.z + rz * lat + Math.cos(f) * back }, f, color: i % 2 ? X.T.glow : X.T.body, op: .42, life: .85, inK: .12, fadeAt: .6, upd: (e, k, m) => { const d = back + easeOut(k) * 12.5; m.position.set(o.x + rx * lat + Math.sin(f) * d, o.y + Math.abs(Math.sin(k * 22 + i)) * .08, o.z + rz * lat + Math.cos(f) * d); } });
      }
      for (let s = 2; s <= 12; s += 3) setTimeoutKit(X, s / 15, () => dust(X, atFeet(X, { x: o.x + Math.sin(f) * s, y: o.y, z: o.z + Math.cos(f) * s }), { n: 2, r: 1.2, size: .9, speed: 1, up: .3, life: 1 }));
      setTimeoutKit(X, .85, () => motes(X, () => ({ x: o.x + Math.sin(f) * 12, y: o.y, z: o.z + Math.cos(f) * 12 }), { n: 8, r: 1.6, colors: [X.T.glow, '#ffffff'], life: .9, h: 2 }));
      blows(X, foes, { sparks: 4, shake: .2 });
    },
  }),
  war2_phalanx: (X) => ({
    buff(c) {
      const p = c.p, f = p.facing, life = Math.min(5, X.rec.duration || 4), rx = -Math.cos(f), rz = Math.sin(f), base = ahead(p, 1.3), y0 = gy(X, base.x, base.z, p.pos.y);
      for (let i = 0; i < 5; i++) {
        const lat = (i - 2) * .82, m = aspis({ r: .6, color: i % 2 ? X.T.glow : X.T.body, op: 0 });
        m.position.set(base.x + rx * lat, y0 + .75 + (i % 2) * .08, base.z + rz * lat); m.rotation.set(0, f, 0);
        put(X, m, life, (e, k) => { const rise = easeOut(Math.min(1, e.t / .25)); m.position.y = y0 + (.75 + (i % 2) * .08) * rise; m.material.opacity = .75 * X.dim * rise * (k > .9 ? (1 - k) / .1 : 1) * (.85 + .15 * Math.sin(e.t * 3 + i)); }, true);
      }
      wave(X, base, { r0: .5, r1: 2.4, h: .6, color: X.T.glow, life: .4, op: .5 });
      for (let i = 0; i < 6; i++) { const a = f + Math.PI + (i - 2.5) * .45, q = { x: p.pos.x + Math.sin(a) * 1.6, y: p.pos.y, z: p.pos.z + Math.cos(a) * 1.6 }; decal(X, q, { kind: 'shieldmark', color: X.T.glow, r: .32, life, rot: -a, keep: true, op: .6, pulse: 3 }); }
      sparks(X, pos3(base, .8), { n: 6, colors: ['#ffffff', X.T.hot], speed: 3, up: 2 });
    },
  }),
  war2_warcry: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p;
      ring(X, p.pos, { r0: .4, r1: 12, color: '#ff4a3a', inner: .92, life: .8 });
      wave(X, p.pos, { r0: .4, r1: 11, h: 1.2, color: '#c8323a', life: .7, op: .45 });
      for (const k of [0, .1, .2]) ring(X, ahead(p, .4, 1.7), { r0: .2, r1: 1.4 + k * 3, color: '#ffb080', inner: .85, life: .4, delay: k, y: p.pos.y + 1.7, lift: 0 });
      for (const s of [-1, 1]) motes(X, () => handOf(p, s, 1.45, 0), { n: 4, colors: ['#ff8a40', '#ffd080'], r: .12, h: .5, rate: 1.4, size: .14, life: 1 });
      weight(X, [], { shake: .18, always: true });
    },
  }),
  war2_ult: (X) => ({
    telegraph(c, pt, life) { ring(X, c.p.pos, { r0: .5, r1: 7, color: X.T.body, inner: .9, op: .6, life, ease: (q) => q }); },
    impact(c, h, ctr, foes) {
      const p = c.p, life = X.rec.duration || 6, at = atFeet(X, p.pos), D = dome({ r: 7, color: X.T.body, band: X.T.glow });
      D.position.set(at.x, at.y, at.z);
      put(X, D, life, (e, k) => {
        const rise = easeOut(Math.min(1, e.t / .5)), out = k > .88 ? (k - .88) / .12 : 0;
        D.scale.set(1, rise * (1 - out * .2), 1); D.position.y = at.y + out * 1.5;
        D.userData.shell.material.opacity = (.32 + .06 * Math.sin(e.t * 2)) * X.dim * (1 - out);
        for (const b of D.userData.bands) { b.b.rotation.y += b.sp * .016; b.b.material.opacity = .7 * X.dim * rise * (1 - out); }
      }, true);
      slam(X, p.pos, 7, { crack: false, rocks: 8, dust: 12, shake: .4 });
      motes(X, () => p.pos, { n: 14, r: 6, colors: [X.T.glow, '#ffffff'], h: 5, life: Math.min(4, life), keep: true });
      sparks(X, pos3(p.pos, 6.5), { n: 10, colors: ['#ffffff', X.T.hot], speed: 3, up: 1, gravity: 6, life: 1.2 });
    },
    buff: NOOP,
  }),
  war2_mob: (X) => ({
    dashStart(c) { const p = c.p; dust(X, atFeet(X, ahead(p, .6)), { n: 3, r: .3, size: .6, speed: 1, life: .7 }); trail(X, () => (c.done ? null : handOf(p, 1, 2.1, .2)), { color: X.T.glow, size: .12, life: .45, dur: .6 }); },
    land(c, pos) { dust(X, atFeet(X, pos), { n: 4, r: .4, size: .6, speed: 1.4, life: .7 }); ring(X, pos, { r0: .3, r1: 1.4, color: X.T.body, life: .35 }); },
  }),

  // ================================================================== Polemarch
  war3_minotaur: (X) => ({
    dashStart(c) { const p = c.p; glyph(X, 'horns', handOf(p, 0, 2.25, .1), { color: X.T.glyph, r: .6, life: .7, follow: () => (c.done ? null : { x: p.pos.x, y: p.pos.y + 2.2, z: p.pos.z }) }); X.O.n = 0; },
    dashStep(c) { if ((X.O.n = (X.O.n || 0) + 1) % 2 === 0) dust(X, atFeet(X, ahead(c.p, -.5)), { n: 2, r: .3, size: .9, speed: 1, up: .4, life: 1.1, a0: c.p.facing + Math.PI, spread: 1.4 }); },
    dashEnd(c, pos, wall) { slam(X, ahead(c.p, .9), wall ? 1.8 : 1.3, { crack: !!wall, rocks: wall ? 6 : 3, dust: 5, shake: wall ? .35 : .2 }); },
    impact(c, h, ctr, foes) { blows(X, foes, { sparks: 7, shake: .22, stop: .09 }); statusLooks(X, foes); },
  }),
  war3_harvest: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, f = p.facing;
      arc(X, { at: p.pos, f, r: 3.6, a0: 1.4, a1: -1.4, y: 1.0, roll: -.1, w: .35, out: .2, hot: '#ffffff', body: '#d8e0e8', tailCol: '#8a94a0', life: .55, sweep: .38, tail: .8 });
      arc(X, { at: p.pos, f, r: 3.0, a0: 1.2, a1: -1.2, y: .98, roll: -.1, w: .1, hot: '#e8f0ff', body: '#a0a8b8', life: .6, sweep: .4, tail: .5, op: .6 });
      for (let i = 0; i < 6; i++) { const a = f + 1.3 - i * .52; glint(X, { x: p.pos.x + Math.sin(a) * 3.6, y: p.pos.y + 1.0, z: p.pos.z + Math.cos(a) * 3.6 }, { color: '#e8f0ff', r: .22, life: .3 + i * .04 }); }
      for (const f2 of foes.slice(0, 4)) streak(X, foeMid(f2), ahead(p, 1.2, 1), { w: .05, hot: '#e8f0ff', body: '#a0a8b8', life: .35, sweep: .3, tail: 1, single: true });
      blows(X, foes, { bloom: '#e0e8ff', colors: ['#ffffff', '#c8d0e0'], sparks: 3, shake: .12 });
    },
  }),
  war3_verdict: (X) => ({
    windup(c) { const t = c.markTgt || c.tgt; if (alive(t)) glyph(X, 'seal', foeTop(t, .6), { color: X.T.glyph, r: .9, life: X.rec.animation_spec.hit_frame_s + .3, depthTest: true, follow: () => (alive(t) ? { x: t.pos.x, y: t.pos.y + (t.T?.height || 1.8) * .6, z: t.pos.z } : null), upd: (e, k, s) => { s.material.opacity = .25 + .55 * k; } }); },
    impact(c, h, ctr, foes) {
      const p = c.p, at = foes[0] ? foes[0].pos : ahead(p, 2.2);
      pillar(X, at, { h: 5, w: .22, hot: '#ffffff', body: X.T.glyph, life: .4, sweep: .2, tail: 1 });
      decal(X, at, { kind: 'seal', color: X.T.glyph, r: 1.2, life: 1.6, rot: p.facing });
      for (const f2 of foes.slice(0, 1)) { sparks(X, foeTop(f2, 1.2), { n: 6, colors: ['#ff6a50', '#ffd870'], speed: 3, up: 3, life: .6 }); }
      blows(X, foes, { bloom: X.T.glyph, sparks: 6, stop: .09, shake: .22 }); statusLooks(X, foes);
    },
  }),
  war3_athena: (X) => ({
    telegraph(c, pt, life) { decal(X, pt, { kind: 'owl', color: '#fff4d0', r: 3.5, life: life + .3, rot: c.p.facing + Math.PI, upd: (e, k, m) => { m.material.opacity = .25 + .6 * Math.min(1, e.t / life); } }); ring(X, pt, { r0: 3.5, r1: 3.5, hold: true, color: X.T.glyph, inner: .9, life, op: .8 }); },
    windup(c) { X.O.spear = null; },
    impact(c, h, ctr, foes) {
      const pt = c.point || ctr, A = atFeet(X, pt);
      for (const a of [0, Math.PI / 2]) { const f = (c.origin.f + a + Math.PI / 4), d = 3.5; streak(X, { x: A.x - Math.sin(f) * d, y: A.y + .08, z: A.z - Math.cos(f) * d }, { x: A.x + Math.sin(f) * d, y: A.y + .08, z: A.z + Math.cos(f) * d }, { w: .28, hot: '#ffffff', body: '#fff0b0', life: .7, sweep: .2, tail: 1, single: true, flat: true }); }
      pillar(X, A, { h: 6, w: .32, hot: '#ffffff', body: '#fff0b0', life: .5, sweep: .2, tail: 1 });
      bloom(X, pos3(A, .6), { color: '#fff4d0', r: 3 });
      ring(X, A, { r0: .4, r1: 3.6, color: '#fff0b0', life: .5 }); dust(X, A, { n: 6, r: 1, size: .8, speed: 2.2, life: 1 });
      blows(X, foes, { bloom: '#fff4d0', dust: false, sparks: 3, shake: .2 }); statusLooks(X, foes);
    },
    land: NOOP,
  }),
  war3_colossus: (X) => ({
    telegraph: NOOP,
    windup(c) {
      const o = c.origin, f = o.f, L = 9, mid = { x: o.x + Math.sin(f) * L / 2, y: o.y, z: o.z + Math.cos(f) * L / 2 };
      const hf = X.rec.animation_spec.hit_frame_s;
      streak(X, { x: o.x + Math.sin(f) * .8, y: gy(X, o.x, o.z, o.y) + .07, z: o.z + Math.cos(f) * .8 }, { x: o.x + Math.sin(f) * L, y: gy(X, mid.x, mid.z, o.y) + .07, z: o.z + Math.cos(f) * L }, { w: 1.6, hot: '#ff9060', body: '#b42a2a', life: hf, sweep: 1, tail: 1, flat: true, single: true, op: .4, headAt: (k) => easeOut(k * 1.3), fadeAt: .95 });
      ghost(X, { pos: { x: o.x - Math.sin(f) * .2, y: o.y, z: o.z - Math.cos(f) * .2 }, f, scale: 3.2, color: '#c8c0b0', op: .45, life: hf + .5, inK: .2, fadeAt: .8, upd: (e, k, m) => { const t = Math.min(1, e.t / hf); m.rotation.set(0, f, 0, 'YXZ'); m.rotateX(Math.PI / 2 * t * t * .98); } });
    },
    impact(c, h, ctr, foes) {
      const o = c.origin, f = o.f;
      for (let s = 2.5; s <= 9; s += 2.2) { const q = { x: o.x + Math.sin(f) * s, y: o.y, z: o.z + Math.cos(f) * s }; dust(X, atFeet(X, q), { n: 3, r: 1, size: 1.3, speed: 1.6, up: .5, life: 1.5, op: .6 }); rocks(X, q, { n: 2, speed: 2.4, up: 4, size: .34 }); decal(X, q, { kind: 'crack', r: 1.4, rot: f, life: 2.4 }); }
      weight(X, foes, { stop: .09, shake: .45, always: true }); blows(X, foes, { dust: false, shake: 0, sparks: 4 }); statusLooks(X, foes);
    },
  }),
  war3_marathon: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, life = X.rec.duration || 10, at = atFeet(X, ahead(p, .8)), B = banner({ cloth: '#9a1c22' });
      B.position.set(at.x, at.y, at.z); B.rotation.y = p.facing + Math.PI / 2;
      put(X, B, life, (e, k) => { B.userData.wave(e.t, 1); const s = Math.min(1, e.t / .15); B.position.y = at.y - (1 - s) * 1.2; B.traverse((o) => { if (o.material) { o.material.transparent = true; o.material.opacity = k > .92 ? (1 - k) / .08 : 1; } }); }, true);
      ring(X, at, { r0: .3, r1: 8, color: X.T.glyph, life: .6, inner: .9 }); dust(X, at, { n: 5, r: .3, size: .7, speed: 1.5, life: .9 });
      decal(X, at, { kind: 'seal', color: X.T.glyph, r: 8, life, keep: true, op: .22, rot: p.facing });
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + p.facing; ghost(X, { pos: { x: at.x + Math.sin(a) * 4.5, y: at.y, z: at.z + Math.cos(a) * 4.5 }, f: a + Math.PI, color: '#e8d9a0', op: .16, life: Math.min(4, life), inK: .3, fadeAt: .6, keep: true }); }
      motes(X, () => at, { n: 12, r: 7, colors: [X.T.glow, '#ffffff'], h: 2.2, life: Math.min(6, life), rate: .4, keep: true });
      weight(X, [], { shake: .12, always: true });
    },
    zone: NOOP, buff: NOOP,
  }),
  war3_iron: (X) => ({
    buff(c) {
      const p = c.p, R = p.rig?.root, life = X.rec.duration || 12;
      for (const [y, r, d] of [[.5, .52, 0], [.9, .5, .07], [1.25, .46, .14], [1.55, .36, .21]]) setTimeoutKit(X, d, () => arc(X, { at: p.pos, f: p.facing, r, a0: -Math.PI, a1: Math.PI, y, w: .09, hot: '#ff9040', body: '#4a4a52', tailCol: '#2a2a30', life: .6, sweep: .35, tail: 1, add: false, op: 1, n: 32 }));
      sparks(X, pos3(p.pos, 1), { n: 6, colors: ['#ffb060', '#ff7020'], speed: 2.5, up: 2, life: .6 });
      ring(X, p.pos, { r0: .4, r1: 1.6, color: '#ff8a40', life: .4 });
      if (R && !X.g.skillsV2?.warrior?.scaled) {
        const s0 = R.scale.x, W = X.g.skillsV2?.warrior; if (W) W.scaled = true;
        put(X, null, life, (e, k) => { const want = s0 * (1 + .08 * Math.min(1, e.t / .25) * (k > .95 ? (1 - k) / .05 : 1)); if (Math.abs(R.scale.x - want) > 1e-4) R.scale.setScalar(want); if (k >= .999) { R.scale.setScalar(s0); if (W) W.scaled = false; } }, true);
      }
    },
  }),
  war3_command: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, t = foes[0];
      if (t) {
        streak(X, handOf(p, 1, 1.3, .4), foeMid(t), { w: .05, hot: '#ffffff', body: X.T.glyph, life: .5, sweep: .3, tail: 1, single: true });
        glyph(X, 'pennant', foeTop(t, 1.25), { color: X.T.glyph, r: .55, life: durOf(X.rec, 'mark', 8), keep: true, follow: (e) => (alive(t) ? { x: t.pos.x, y: t.pos.y + (t.T?.height || 1.8) * 1.25 + Math.sin(e.t * 3) * .05, z: t.pos.z } : null) });
        ring(X, t.pos, { r0: 1.2, r1: .5, color: X.T.glyph, life: .35 }); bloom(X, foeTop(t, 1.25), { color: X.T.glyph, r: 1 });
      }
      blows(X, foes, { bloom: X.T.glyph, sparks: 3, stop: .05, shake: .08, dust: false });
    },
  }),
  war3_ult: (X) => ({
    telegraph(c, pt, life) { decal(X, pt, { kind: 'gate', color: '#ff6a3a', r: 6, life: life + .2, rot: c.origin.f, upd: (e, k, m) => { m.material.opacity = .2 + .55 * Math.min(1, e.t / life); } }); ring(X, pt, { r0: 6, r1: 6, hold: true, color: '#c8323a', inner: .9, life }); },
    windup(c) { X.O.key = true; },
    impact(c, h, ctr, foes, i) {
      const A = atFeet(X, c.point || ctr), life = Math.min(6, X.rec.duration || 5);
      if (i > 0) return;
      decal(X, A, { kind: 'gate', color: '#e8a050', r: 6, life, rot: c.origin.f, keep: true, add: false, op: .9 });
      decal(X, A, { kind: 'gate', color: '#ff3020', r: 5.4, life, rot: c.origin.f, keep: true, pulse: 4, op: .7 });
      motes(X, () => A, { n: 16, r: 5, colors: ['#ff4020', '#ff9050', '#3a0808'], h: 2.5, life, rate: .6, keep: true });
      for (const f of foes.slice(0, 5)) {
        const d0 = Math.hypot(f.pos.x - A.x, f.pos.z - A.z) || 1, a = Math.atan2(f.pos.x - A.x, f.pos.z - A.z);
        chain(X, 12, (u, out) => { const P = alive(f) ? f.pos : A, ex = { x: A.x + Math.sin(a) * 6, z: A.z + Math.cos(a) * 6 }; return out.set(ex.x + (P.x - ex.x) * u, A.y + .5 + Math.sin(u * Math.PI) * .9, ex.z + (P.z - ex.z) * u); }, { color: '#c89050', life: Math.min(3, life), keep: true, link: .12 });
      }
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; sparks(X, { x: A.x + Math.sin(a) * 6, y: A.y + .3, z: A.z + Math.cos(a) * 6 }, { n: 2, colors: ['#ff6a3a', '#ffd080'], speed: 2, up: 3, life: .6 }); }
      setTimeoutKit(X, Math.min(2.2, life * .45), () => slam(X, A, 6, { seam: '#ff4020', rocks: 10, dust: 14, shake: .5, foes }));
      blows(X, foes, { bloom: '#ff6a3a', shake: .25, dust: false }); statusLooks(X, foes);
    },
    zone: NOOP,
  }),
  war3_mob: (X) => ({
    dashStart(c) {
      const p = c.p, f = p.facing, D = Math.max(2, c.e.move || 14), at = atFeet(X, ahead(p, D)), B = banner({ cloth: '#9a1c22', h: 2.6 });
      B.position.set(at.x, at.y, at.z); B.rotation.y = f + Math.PI / 2; put(X, B, .9, (e, k) => { B.userData.wave(e.t, .6); }, false);
      chain(X, 18, (u, out) => out.set(p.pos.x + (at.x - p.pos.x) * u, p.pos.y + 1.1 + (at.y + 1.6 - p.pos.y - 1.1) * u + Math.sin(u * Math.PI) * .2, p.pos.z + (at.z - p.pos.z) * u), { color: '#d8a050', life: .7, link: .1 });
      X.O.n = 0;
    },
    dashStep(c) { if ((X.O.n = (X.O.n || 0) + 1) % 3 === 0) dust(X, atFeet(X, c.p.pos), { n: 2, r: .3, size: .7, speed: .8, life: .8, a0: c.p.facing + Math.PI, spread: 1 }); },
    dashEnd(c, pos) { dust(X, atFeet(X, pos), { n: 5, r: .4, size: .8, speed: 2, life: .9 }); ring(X, pos, { r0: .3, r1: 1.6, color: X.T.body, life: .35 }); },
  }),

  // ================================================================== Champion of Ares
  war4_uppercut: (X) => ({
    impact(c, h, ctr, foes, i) {
      const p = c.p, f = p.facing;
      if (i === 0) {
        arc(X, { at: ahead(p, .6), f: f + .35, r: 1.5, a0: -.7, a1: 2.0, y: .9, roll: 1.3, w: .45, hot: '#ffffff', body: X.T.body, tailCol: X.T.deep, life: .4, sweep: .3, tail: .8 });
        if (!c.remote) for (const f2 of foes.slice(0, 3)) { const y0 = f2.pos.y; put(X, null, .35, (e, k) => { if (alive(f2) && !f2.boss) f2.pos.y = y0 + Math.sin(Math.PI * k) * 1.4; else return false; if (k >= .99) f2.pos.y = y0; }); }
        blows(X, foes, { bloom: X.T.glow, colors: ['#ffffff', '#ff8060', '#c8202a'], sparks: 6, shake: .12 });
      } else {
        const at = foes[0] ? foes[0].pos : ahead(p, 1.6);
        arc(X, { at: p.pos, f: f + .3, r: 1.6, a0: 2.2, a1: -.3, y: 1.1, roll: 1.25, w: .4, hot: '#ffffff', body: X.T.body, tailCol: X.T.deep, life: .35, sweep: .25, tail: .7 });
        slam(X, at, 2.2, { seam: '#ff4030', rocks: 4, dust: 5, foes, shake: .28 });
        sparks(X, pos3(at, .5), { n: 8, colors: ['#ff8060', '#c8202a', '#ffffff'], speed: 5, up: 4 });
      }
      statusLooks(X, foes);
    },
  }),
  war4_earthshaker: (X) => ({
    impact(c, h, ctr, foes, i) {
      const p = c.p, R = [3, 5, 7][i] || 7, k = .7 + i * .2, at = atFeet(X, p.pos);
      ring(X, at, { r0: R * .4, r1: R, color: i === 2 ? '#ffffff' : X.T.body, inner: .82, life: .5, op: k });
      wave(X, at, { r0: R * .4, r1: R, h: .5 + i * .25, color: X.T.glow, life: .45, op: .4 * k });
      decal(X, at, { kind: 'crack', r: R * .85, seam: i === 2 ? '#ff7040' : null, life: 2.2, seed: i });
      for (let j = 0; j < 4 + i * 2; j++) { const a = j / (4 + i * 2) * TAU + i; rocks(X, { x: at.x + Math.sin(a) * R * .9, y: at.y, z: at.z + Math.cos(a) * R * .9 }, { n: 1, speed: 1, up: 4 + i, size: .3 }); }
      dust(X, at, { n: 3 + i * 2, r: R * .7, size: 1.1, speed: 1.5, up: .3, life: 1.2 });
      weight(X, foes, { stop: i === 2 ? .09 : .05, shake: .18 + i * .1, always: true }); blows(X, foes, { dust: false, shake: 0, sparks: 3 });
    },
  }),
  war4_cleaver: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, f = p.facing, at = foes[0] ? foes[0].pos : ahead(p, 1.8);
      glyph(X, 'mountain', { x: at.x, y: at.y + 2.1, z: at.z }, { color: '#ffb070', r: 2.6, life: .45, depthTest: true, op: .38 });
      arc(X, { at: p.pos, f: f + .3, r: 2, a0: 2.4, a1: -.4, y: 1.2, roll: 1.25, w: .65, hot: '#ffffff', body: '#ffb040', tailCol: X.T.body, life: .45, sweep: .25, tail: .8 });
      arc(X, { at: p.pos, f: f + .3, r: 2.05, a0: 2.3, a1: -.35, y: 1.2, roll: 1.25, w: .3, hot: X.T.body, body: X.T.deep, life: .5, sweep: .27, tail: .6, add: false, op: .6 });
      slam(X, at, 1.8, { crack: true, seam: '#ff5030', rocks: 4, dust: 4, foes, shake: .3 });
      blows(X, foes, { bloom: '#ffb070', colors: ['#ffffff', '#ff6040', '#8a1018'], sparks: 6, dust: false, shake: 0, stop: .09 }); statusLooks(X, foes);
    },
  }),
  war4_chain: (X) => ({
    windup(c) {
      const p = c.p, T = X.rec.animation_spec.hit_frame_s, life = X.dur - .05;
      chain(X, 22, (u, out, k) => { const t = k * life, spin = t * 9 + 1, r = .4 + u * 4.1 * Math.min(1, t / T + .25); return out.set(p.pos.x + Math.sin(p.facing + spin) * r, p.pos.y + 1.05 + Math.sin(u * 3 + t * 6) * .08 * u, p.pos.z + Math.cos(p.facing + spin) * r); }, { color: '#9a8a78', life, link: .13, thick: .035 });
      dust(X, atFeet(X, p.pos), { n: 6, r: 1.8, size: 1.1, speed: .8, up: .4, life: life });
      ring(X, p.pos, { r0: 4.5, r1: 4.5, hold: true, color: X.T.dust, inner: .9, life, op: .4, add: false, follow: () => p.pos });
    },
    impact(c, h, ctr, foes, i) {
      for (const f of foes.slice(0, 4)) { sparks(X, foeMid(f), { n: 3, colors: ['#ffffff', '#ffd0a0', '#ff6040'], speed: 4, up: 2 }); bloom(X, foeMid(f), { color: '#ff9070', r: .9 }); }
      weight(X, foes, { stop: .04, shake: .08 + (i === 4 ? .15 : 0) });
      if (i === 0) statusLooks(X, foes);
    },
  }),
  war4_reprisal: (X) => ({
    windup(c) {
      const p = c.p, T = X.rec.animation_spec.hit_frame_s;
      ghost(X, { color: '#ff2a2a', op: .55, life: T, inK: .9, fadeAt: .97, upd: (e, k, m) => { m.position.set(p.pos.x, p.pos.y, p.pos.z); m.rotation.y = p.facing; m.scale.setScalar(1.02 + .03 * Math.sin(e.t * 14 * (1 + k))); m.material.opacity = .15 + .4 * k; } });
      motes(X, () => p.pos, { n: 8, r: .6, colors: ['#ff4030', '#8a1018'], h: 2, rate: 1.2, size: .16, life: T });
    },
    impact(c, h, ctr, foes) {
      const p = c.p, at = foes[0] ? foeMid(foes[0]) : ahead(p, 2.5, 1.1);
      ring(X, p.pos, { r0: .5, r1: 3.6, color: '#ff3020', life: .45 }); wave(X, p.pos, { r0: .5, r1: 3.4, h: 1.4, color: '#e0303a', life: .45, op: .5 });
      streak(X, handOf(p, 0, 1.1, .4), at, { w: .32, hot: '#ffffff', body: '#ff4030', tailCol: X.T.deep, life: .35, sweep: .2, tail: 1 });
      bloom(X, at, { color: '#ff6a50', r: 2 }); blows(X, foes, { bloom: '#ff5040', colors: ['#ffffff', '#ff6040'], sparks: 8, stop: .1, shake: .35 }); statusLooks(X, foes);
    },
  }),
  war4_crescent: (X) => ({
    launch(c, from, dir) {
      const grp = new THREE.Group(); grp.position.set(from.x, from.y, from.z);
      const ent = put(X, grp, 3, () => {});
      // (group space, +z the way it flies: a crescent bowed forward across her front, tilted, a dark rim behind a red edge)
      arc(X, { parent: grp, at: { x: 0, y: 0, z: -2.05 }, f: 0, r: 2.05, a0: -1.2, a1: 1.2, y: 0, roll: .35, w: .42, hot: '#8a1018', body: '#3a0408', life: 3, headAt: () => 1, tail: 2, fadeAt: .98, add: false, op: .8, n: 36 });
      arc(X, { parent: grp, at: { x: 0, y: 0, z: -1.9 }, f: 0, r: 1.9, a0: -1.12, a1: 1.12, y: 0, roll: .35, w: .62, hot: '#ff6a50', body: '#c41a22', tailCol: '#6a0810', life: 3, headAt: () => 1, tail: 2, fadeAt: .98, add: false, op: .95, n: 36 });
      arc(X, { parent: grp, at: { x: 0, y: 0, z: -1.82 }, f: 0, r: 1.82, a0: -1.0, a1: 1.0, y: .02, roll: .35, w: .26, hot: '#ffffff', body: '#ffb0a0', tailCol: X.T.body, life: 3, headAt: () => 1, tail: 2, fadeAt: .98, under: false, n: 36 });
      trail(X, () => (ent.dead ? null : grp.position), { color: '#8a1018', size: .2, life: .3, dur: 3 });
      return ent;
    },
    contact(c, pos, foe) { if (foe) { blows(X, [foe], { bloom: '#ff5040', colors: ['#ffffff', '#ff4030', '#8a1018'], sparks: 6, shake: .14 }); statusLooks(X, [foe]); } else sparks(X, pos, { n: 6, colors: ['#ff6040', '#8a1018'], speed: 3 }); },
    impact: NOOP,
  }),
  war4_guard: (X) => ({
    buff(c) {
      const p = c.p, life = X.rec.duration || 8;
      ghost(X, { color: '#e0a060', scale: 1.9, op: .35, life: 1.4, inK: .15, fadeAt: .4, upd: (e, k, m) => { m.position.set(p.pos.x - Math.sin(p.facing) * .5, p.pos.y - .05, p.pos.z - Math.cos(p.facing) * .5); m.rotation.y = p.facing; m.scale.setScalar(1.6 + easeOut(k) * .4); } });
      glint(X, handOf(p, 0, 1.2, .5), { color: '#ffffff', r: 1, life: .2 });
      ring(X, p.pos, { r0: .4, r1: 2.6, color: '#e0a060', life: .45 });
      for (let i = 0; i < 4; i++) decal(X, p.pos, { kind: 'crack', r: 1, life: .9, seed: i, op: .5 });
      X.O.life = life;
    },
  }),
  war4_blood: (X) => ({
    buff(c) {
      const p = c.p;
      for (let i = 0; i < 3; i++) ring(X, p.pos, { r0: .3, r1: 1.8, color: '#e0303a', inner: .82, life: .5, delay: i * .25, follow: () => p.pos });
      motes(X, () => p.pos, { n: 10, r: .5, colors: ['#ff4030', '#8a1018', '#ff9060'], h: 1.2, rate: 1.6, size: .2, life: 1.2 });
      motes(X, () => p.pos, { n: 5, r: .45, colors: ['#2a0608', '#4a0a10'], h: 1, rate: 1.1, size: .3, life: 1.2, add: false, op: .6 });
      bloom(X, handOf(p, 0, 1.3, .25), { color: '#ff5040', r: 1.2 });
    },
  }),
  war4_ult: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, life = X.rec.duration || 12;
      ghost(X, { color: '#ff2020', op: .55, life: .9, inK: .1, fadeAt: .3, upd: (e, k, m) => { m.position.set(p.pos.x, p.pos.y, p.pos.z); m.rotation.y = p.facing; m.scale.setScalar(1 + easeOut(k) * .5); } });
      ring(X, p.pos, { r0: .5, r1: 5, color: '#ff3020', life: .6 }); wave(X, p.pos, { r0: .5, r1: 4.6, h: 2.2, color: '#e0303a', life: .6, op: .55 });
      pillar(X, p.pos, { h: 7, w: .7, hot: '#ffd0a0', body: '#e0303a', tailCol: '#4a0810', life: .6, sweep: .3, tail: 1 });
      motes(X, () => p.pos, { n: 14, r: .8, colors: ['#ff4020', '#ff9050', '#ffd0a0'], h: 3, rate: 1.2, size: .22, life: 1.5 });
      decal(X, p.pos, { kind: 'scorch', r: 2.6, life: 3 });
      // scorched footprints while the Wrath lasts (a few, on her own clock, never more than eight at once)
      let last = { x: p.pos.x, z: p.pos.z }, n = 0;
      put(X, null, life, () => { if (Math.hypot(p.pos.x - last.x, p.pos.z - last.z) > 1.1) { last = { x: p.pos.x, z: p.pos.z }; n++; decal(X, { x: p.pos.x + Math.cos(p.facing) * (n % 2 ? .18 : -.18), y: p.pos.y, z: p.pos.z - Math.sin(p.facing) * (n % 2 ? .18 : -.18) }, { kind: 'scorch', r: .32, life: 1.6, keep: true, op: .8 }); } }, true);
      blows(X, foes, { bloom: '#ff5040', shake: .4, stop: .1 }); statusLooks(X, foes);
    },
    buff: NOOP,
  }),
  war4_mob: (X) => ({
    dashStart(c) {
      const p = c.p;
      ring(X, p.pos, { r0: .3, r1: 2.2, color: '#e0303a', life: .35 }); dust(X, atFeet(X, p.pos), { n: 4, r: .4, size: .8, speed: 2, life: .8, a0: p.facing + Math.PI, spread: 2 });
      for (const s of [-1, 1]) trail(X, () => (c.done ? null : handOf(p, s * .8, .9, -.3)), { color: '#ff4030', size: .16, life: .4, dur: .9 });
      ghost(X, { color: '#ff3030', op: .4, life: .3 });
    },
    dashStep(c) { if (Math.random() < .25) ghost(X, { color: '#e0303a', op: .25, life: .25 }); },
    dashEnd(c, pos) { dust(X, atFeet(X, pos), { n: 5, r: .5, size: .8, speed: 2.2, life: .9, a0: c.p.facing, spread: 2 }); },
    impact(c, h, ctr, foes) { for (const f of foes.slice(0, 4)) dust(X, atFeet(X, f.pos), { n: 2, r: .3, size: .6, speed: 1.5 }); },
  }),

  // ================================================================== Heir of Heracles
  war5_club: (X) => ({
    windup(c) {
      const p = c.p, T = X.rec.animation_spec.hit_frame_s, m = clubMesh({ len: 2.4, color: X.T.body });
      put(X, m, T + .15, (e, k) => { const H = handOf(p, 1, 1.3, .25), u = Math.min(1, e.t / T); m.position.set(H.x, H.y, H.z); m.rotation.set(0, p.facing, 0, 'YXZ'); m.rotateX(-.4 + (u > .8 ? (u - .8) / .2 * 2.4 : 0)); m.scale.setScalar(.6 + u * .9); m.traverse((o) => { if (o.material) o.material.opacity = Math.min(.8, e.t * 4) * (e.t > T ? 1 - (e.t - T) / .15 : 1) * X.dim; }); });
    },
    impact(c, h, ctr, foes) {
      const p = c.p, at = foes[0] ? foes[0].pos : ahead(p, 2);
      decal(X, at, { kind: 'crater', r: 1.8, life: 3 }); slam(X, at, 3.2, { crack: true, seam: '#ffd070', rocks: 8, dust: 10, foes, shake: .45 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; rocks(X, { x: at.x + Math.sin(a) * 2.2, y: at.y, z: at.z + Math.cos(a) * 2.2 }, { n: 1, speed: .6, up: 3, size: .36 }); }
      blows(X, foes, { bloom: X.T.glow, sparks: 8, dust: false, shake: 0, stop: .1 }); statusLooks(X, foes);
    },
  }),
  war5_hydra: (X) => ({
    impact(c, h, ctr, foes, i) {
      const p = c.p, f = p.facing, side = i % 2 ? -1 : 1, r = 2.6 + i * .7, a0 = -1.2 * side, a1 = 1.2 * side;
      arc(X, { at: p.pos, f, r, a0, a1, y: .9 + i * .1, roll: .1 * side, w: .45, hot: '#f0ffe0', body: '#8ac060', tailCol: '#3a6a3a', life: .45, sweep: .3, tail: .7 });
      arc(X, { at: p.pos, f, r: r + .05, a0, a1, y: .88 + i * .1, roll: .1 * side, w: .2, hot: '#c8a050', body: '#4a5a2a', life: .5, sweep: .32, tail: .5, add: false, op: .5 });
      const headA = f + a1 * .95; glyph(X, 'serpent', { x: p.pos.x + Math.sin(headA) * r, y: p.pos.y + 1.1 + i * .1, z: p.pos.z + Math.cos(headA) * r }, { color: '#b8e08a', r: .9, life: .45, depthTest: true, upd: (e, k, s) => { s.material.rotation = side > 0 ? 0 : Math.PI; } });
      blows(X, foes, { bloom: '#c8f0a0', colors: ['#ffffff', '#b8e08a', '#c8323a'], sparks: 4, shake: .1 + i * .06 });
      if (i === 2) statusLooks(X, foes);
    },
  }),
  war5_grapple: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p, t = foes[0];
      glyph(X, 'lion', handOf(p, 0, 1.2, .9), { color: X.T.glyph, r: 1, life: .35, depthTest: true });
      if (t && !t.boss && !t.T?.boss && !c.remote) { // (a remote replay draws its own lift, never moves the foe)
        const from = { x: t.pos.x, y: t.pos.y, z: t.pos.z }, to = ahead(p, -2.2), y0 = t.pos.y, T = .45;
        to.y = gy(X, to.x, to.z, p.pos.y);
        put(X, null, T, (e, k) => { if (!alive(t)) return false; const u = easeOut(k); t.pos.x = from.x + (to.x - from.x) * u; t.pos.z = from.z + (to.z - from.z) * u; t.pos.y = y0 + (to.y - y0) * u + Math.sin(Math.PI * k) * 2.2; if (k >= .99) { t.pos.y = to.y; } });
        arc(X, { at: { x: (from.x + to.x) / 2, y: p.pos.y, z: (from.z + to.z) / 2 }, f: Math.atan2(to.x - from.x, to.z - from.z) + Math.PI / 2, r: Math.hypot(to.x - from.x, to.z - from.z) / 2, a0: -Math.PI / 2, a1: Math.PI / 2, y: .8, roll: Math.PI / 2, w: .25, hot: '#ffffff', body: X.T.glyph, life: .6, sweep: .75, tail: .7 });
        setTimeoutKit(X, T, () => { slam(X, to, 2, { crack: true, rocks: 5, dust: 8, shake: .35, foes: [t] }); });
      } else if (t) blows(X, [t], { sparks: 6, shake: .25 });
      statusLooks(X, foes);
    },
  }),
  war5_pillar: (X) => ({
    windup(c) {
      const p = c.p, at = atFeet(X, ahead(p, .9)), T = X.rec.animation_spec.hit_frame_s, col = column({ h: 2.8, r: .3 });
      decal(X, at, { kind: 'crack', r: 1.2, life: T + 1 }); dust(X, at, { n: 4, r: .4, size: .8, speed: 1.4, life: 1 });
      col.position.set(at.x, at.y - 3, at.z);
      put(X, col, T, (e, k) => { col.position.y = at.y - 3 + easeOut(k) * 3.4; col.rotation.z = (1 - k) * .1; });
      rocks(X, at, { n: 4, speed: 1.5, up: 4 });
    },
    launch(c, from, dir) {
      const grp = new THREE.Group(), col = column({ h: 2.8, r: .3 }); col.rotation.x = Math.PI / 2; col.position.z = -1.4; grp.add(col);
      grp.position.set(from.x, from.y, from.z); const R = Math.max(4, c.e.range || 16);
      let went = 0, last = null;
      const ent = put(X, grp, 3, (e, k, dt) => { const P = grp.position; if (last) went += Math.hypot(P.x - last.x, P.z - last.z); last = { x: P.x, z: P.z }; const u = Math.min(1, went / R); col.position.y = Math.sin(Math.PI * u) * 2.2; col.rotation.x = Math.PI / 2 + (u - .5) * .9; });
      trail(X, () => (ent.dead ? null : { x: grp.position.x, y: grp.position.y + col.position.y, z: grp.position.z }), { color: '#d8d0c0', size: .24, life: .4, dur: 3 });
      return ent;
    },
    contact(c, pos, foe) {
      const at = foe ? foe.pos : pos;
      rocks(X, at, { n: 9, colors: ['#f4efe4', '#d0c8b8', '#a8a090'], speed: 4.5, up: 5, size: .3 }); dust(X, atFeet(X, at), { n: 7, r: .6, size: 1.1, speed: 2.4, colors: ['#e8e0d0', '#c8c0b0', ...EARTH], life: 1.2 });
      bloom(X, pos3(at, 1), { color: '#fff4e0', r: 2 }); ring(X, at, { r0: .4, r1: 2.6, color: '#fff0d0', life: .4 });
      if (foe) { blows(X, [foe], { dust: false, sparks: 4, shake: .35, stop: .09 }); statusLooks(X, [foe]); }
    },
    impact: NOOP,
  }),
  war5_spears: (X) => ({
    windup(c) { const p = c.p; ring(X, p.pos, { r0: .5, r1: 6, color: '#f4f8ff', inner: .9, life: X.dur, op: .35, follow: () => p.pos, ease: (q) => q }); dust(X, atFeet(X, p.pos), { n: 5, r: 1.2, size: 1, speed: 1.6, up: .3, life: X.dur }); },
    impact(c, h, ctr, foes, i) {
      const p = c.p, n = 3;
      for (let j = 0; j < n; j++) {
        const u = (i * n + j) / 18, a = p.facing + u * TAU * 1.5, r = 2 + u * 4, at = atFeet(X, { x: p.pos.x + Math.sin(a) * r, y: p.pos.y, z: p.pos.z + Math.cos(a) * r });
        const m = spearMesh({ len: 2, tip: '#fff4d0', shaft: '#8a6a44', glow: X.T.glow }); m.rotation.set(-Math.PI / 2 + .25, a, 0, 'YXZ');
        const hold = Math.max(.4, X.dur - (c.t || 0));
        put(X, m, .25 + hold, (e, k) => { const u2 = Math.min(1, e.t / .25); m.position.set(at.x, at.y + .8 + (1 - u2) * 6, at.z); if (e.t > .25 && !m.userData.hit) { m.userData.hit = true; dust(X, at, { n: 1, r: .1, size: .6, speed: .6, life: .6 }); } if (k > .85) m.traverse((o) => { if (o.material) { o.material.transparent = true; o.material.opacity = (1 - k) / .15; } }); });
      }
      for (const f of foes.slice(0, 4)) sparks(X, foeMid(f), { n: 2, speed: 3, up: 2 });
      weight(X, foes, { stop: .03, shake: .06 + (i === 5 ? .2 : 0) });
      if (i === 0) statusLooks(X, foes);
    },
  }),
  war5_ladon: (X) => ({
    telegraph(c, pt, life) { ring(X, pt, { r0: 4, r1: 4, hold: true, color: X.T.glyph, inner: .88, life, op: .7 }); decal(X, pt, { kind: 'serpent', color: X.T.glyph, r: 3, life, rot: c.origin.f, op: .5 }); },
    dashStart(c) { const p = c.p; helix(X, () => (c.done ? null : { x: p.pos.x, y: p.pos.y + (p.lift || 0) - .4, z: p.pos.z }), { r: .9, turns: 2.2, h: 2.4, w: .12, hot: '#ffffff', body: X.T.glyph, tailCol: '#c88a3a', life: .9, sweep: .5, tail: 1.2 }); },
    land(c, pos) { decal(X, pos, { kind: 'crater', r: 2, life: 2.6 }); slam(X, pos, 4, { seam: '#ffd070', rocks: 7, dust: 10, shake: .42 }); bloom(X, pos3(pos, .5), { color: '#ffe08a', r: 3 }); },
    impact(c, h, ctr, foes) {
      for (const f of foes.slice(0, 4)) for (const y of [.35, .85]) ring(X, f.pos, { r0: .7, r1: .7, hold: true, color: X.T.glyph, inner: .75, life: durOf(X.rec, 'root', 2), keep: true, y: f.pos.y + y, lift: 0, follow: () => (alive(f) ? { x: f.pos.x, y: f.pos.y + y, z: f.pos.z } : null) });
      blows(X, foes, { bloom: '#ffe08a', dust: false, shake: 0 }); statusLooks(X, foes);
    },
  }),
  war5_hide: (X) => ({
    buff(c) {
      const p = c.p;
      arc(X, { at: p.pos, f: p.facing + Math.PI, r: .55, a0: -1.6, a1: 1.6, y: 1.45, roll: .5, w: .35, hot: '#fff4c0', body: '#e0a040', tailCol: '#a86a20', life: .6, sweep: .4, tail: 1 });
      for (let i = 0; i < 3; i++) { const a = p.facing + (i - 1) * .5; glyph(X, 'claw', { x: p.pos.x + Math.sin(a) * 1.2, y: p.pos.y + .2, z: p.pos.z + Math.cos(a) * 1.2 }, { color: X.T.glyph, r: .6, life: .5 + i * .05, depthTest: true }); }
      ring(X, p.pos, { r0: .4, r1: 2, color: X.T.glyph, life: .45 }); motes(X, () => p.pos, { n: 8, r: .5, colors: ['#ffe08a', '#d8a048'], h: 1.8, rate: 1.4, life: .9 });
      weight(X, [], { shake: .1, always: true });
    },
  }),
  war5_rally: (X) => ({
    impact(c, h, ctr, foes) {
      const p = c.p;
      ring(X, p.pos, { r0: .5, r1: 12, color: X.T.glyph, inner: .9, life: .8 }); wave(X, p.pos, { r0: .5, r1: 11, h: 1.5, color: '#ffe08a', life: .75, op: .5 });
      for (const k of [0, .15]) ring(X, handOf(p, 1, 2.1, .3), { r0: .2, r1: 1.6, color: '#fff4c0', inner: .8, life: .4, delay: k, y: p.pos.y + 2.1, lift: 0 });
      motes(X, () => p.pos, { n: 14, r: 4, colors: ['#ffe08a', '#ffffff'], h: 2.6, life: 1.4 });
      decal(X, p.pos, { kind: 'seal', color: '#ffe08a', r: 3, life: 1.4, op: .5 });
      weight(X, [], { shake: .12, always: true });
    },
    buff: NOOP,
  }),
  war5_ult: (X) => ({
    windup(c) {
      const p = c.p, T = X.rec.animation_spec.hit_frame_s, life = X.dur;
      for (let i = 0; i < 12; i++) {
        const a = p.facing + i / 12 * TAU;
        glyph(X, 'medal' + i, p.pos, { color: X.T.glyph, r: .62, life, depthTest: true, follow: (e) => { const lit = e.t > T * (i + 1) / 13; const aa = a + e.t * .25; return { x: p.pos.x + Math.sin(aa) * 2.6, y: p.pos.y + 1.6 + (lit ? .25 : 0), z: p.pos.z + Math.cos(aa) * 2.6 }; }, upd: (e, k, s) => { const lit = e.t > T * (i + 1) / 13; s.material.opacity = (lit ? 1 : .22) * X.dim * (k > .93 ? (1 - k) / .07 : 1); } });
      }
      ring(X, p.pos, { r0: 2.6, r1: 2.6, hold: true, color: X.T.glyph, inner: .93, life, op: .6, follow: () => p.pos });
    },
    impact(c, h, ctr, foes, i) {
      const p = c.p, f = p.facing, k = i % 3, at = foes[0] ? foes[0].pos : ahead(p, 2), col = i === 11 ? '#ffffff' : X.T.glyph;
      if (k === 0) arc(X, { at: p.pos, f: f + .3, r: 1.8, a0: 2.3, a1: -.3, y: 1.1, roll: 1.25, w: .45, hot: '#ffffff', body: col, life: .3, sweep: .25, tail: .8 });
      else if (k === 1) arc(X, { at: p.pos, f, r: 2.2, a0: i % 2 ? 1.2 : -1.2, a1: i % 2 ? -1.2 : 1.2, y: 1, roll: .15, w: .45, hot: '#ffffff', body: col, life: .3, sweep: .25, tail: .7 });
      else streak(X, handOf(p, 1, 1.15, .4), foes[0] ? foeMid(foes[0]) : ahead(p, 3.4, 1.1), { w: .16, hot: '#ffffff', body: col, life: .25, sweep: .2, tail: .8 });
      blows(X, foes, { bloom: '#ffe08a', sparks: 3, shake: .08 + (i === 11 ? .4 : 0), stop: i === 11 ? .12 : .04, dust: false });
      if (i === 11) { pillar(X, at, { h: 9, w: .9, hot: '#ffffff', body: '#ffe08a', life: .9, sweep: .25, tail: 1 }); slam(X, at, 4, { seam: '#ffe070', rocks: 10, dust: 12, shake: .5 }); bloom(X, pos3(at, 1.5), { color: '#fff4c0', r: 4 }); statusLooks(X, foes); }
    },
  }),
  war5_mob: (X) => ({
    windup(c) { const p = c.p; glyph(X, 'globe', handOf(p, 0, 2.2, -.1), { color: '#c8e0ff', r: 1.4, life: .5, depthTest: true, op: .7, follow: () => (c.done ? null : { x: p.pos.x, y: p.pos.y + (p.lift || 0) + 2.2, z: p.pos.z }) }); },
    dashStart(c) { const p = c.p; dust(X, atFeet(X, p.pos), { n: 5, r: .5, size: .9, speed: 2, life: .9 }); ring(X, p.pos, { r0: .3, r1: 2.4, color: X.T.glyph, life: .4 }); trail(X, () => (c.done ? null : { x: p.pos.x, y: p.pos.y + (p.lift || 0) + 1, z: p.pos.z }), { color: '#e8f0ff', size: .16, life: .4, dur: 1 }); },
    land(c, pos) { slam(X, pos, 3.2, { crack: true, rocks: 6, dust: 9, shake: .38 }); },
  }),
};
// a delayed piece on the cast's own clock (never a setTimeout: paused, stepped and hit-stopped like everything else)
function setTimeoutKit(X, t, fn, keep) { (keep ? X.c.kit.raw : X.c.kit).add(null, t + .5, (e) => { if (e.t >= t) { try { fn(); } catch (err) { console.warn('war look', err); } return false; } }); }

// ------------------------------------------------------------------------------------------------ the pack's look factory
export const LOOK_IDS = Object.keys(LOOK);
export function lookFor(id, extra = {}) {
  const L = LOOK[id]; if (!L) return null;
  return (ctx) => {
    const c = ctx.cast, rec = ctx.rec, X = fxCtx(c, rec);
    X.T = TIER[rec.job_tier] || TIER[1]; X.O = {}; X.dur = Math.max(.4, extra.dur?.(id) || rec.cast_time);
    const hooks = L(X);
    // (an impact on a no-damage cast arrives once on the hit frame with h = { r }; a whole cast's statuses already landed)
    // a lasting zone's cast (runtime.js: Hk.zone on the hit frame, and no impact when it hits no foe) lands its impact once
    if (hooks.impact && !hooks.zone) {
      const imp = hooks.impact; let did = false;
      hooks.impact = (c2, h, ctr, foes, i) => { if (!i) { if (did) return; did = true; } return imp(c2, h, ctr, foes, i); };
      hooks.zone = (c2, ctr) => { if (did) return; did = true; imp(c2, { r: c2.e?.radius || rec.range_and_area?.radius_m || 3 }, ctr, [], 0); };
    }
    return { ...SILENT, ...hooks };
  };
}
