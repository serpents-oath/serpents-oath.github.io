// SKILLS V2, package A (the archer): the 40 archer skills, each with its own animation, look and sound (brief 11; catalog
// animation_spec / vfx_spec / sfx_spec). Roy 31.10: EVERY archer skill is an arrow, even the magical ones: each one is drawn
// on her bow and loosed (a mark is a painted arrow, a net or a rain or a trap an arrow that opens, a buff an arrow loosed at the
// sky, a move an arrow she follows). IDENTITY.md: precise and airy, moon silver and sky over the class gold, feathered trails;
// the tiers climb from one clean line (Hunter) to the steppe's wind (Scythian), the moon's crescents and hounds (Artemis'
// Huntsman), sunlight and lightning (Eye of Apollo) and the starfield (Starhunter).
// Each entry: { look (her arrow), base (the old pose under it), bow (bow.js plan: when the arrows leave, the aim, a charge, a
// fan), body (bends the language's pose keys), draw (the anticipation's gathering light), shot (the projectile's flight and
// hit, looks.js shoot), and hooks of the skill core (impact, zone, buff, dash*, land, telegraph, end), plus sfx: the cue's
// layers for draw | loose | hit | end }. Mechanics are the runtime's (runtime.js: damage, timing, statuses, buffs): nothing
// here deals damage or changes a number; it only draws, moves the bow and sounds. Three moves the catalog asks for and the
// generic runtime does not make are made here with the game's own collision (p.moveBy): Backstep Shot's hop back, Parthian
// Shot's strafe and Primordial Shot's recoil; Moonlit Vanish's leap is turned to go back as its record says.
import { chest, head, add, mix, alive, dist } from './looks.js';
import { creak, twang, whistle, thock, chime, bell, wind, hum, crackle, crack, rumble, choir, shatter, sizzle, gallop, tick, swish, thud, howl } from './sfx.js';
import { ease } from './fx.js';

const TAU = Math.PI * 2, R1 = () => Math.random();
// ---- the tiers' colours (IDENTITY.md; catalog palette gold / moon silver / leaf, then each job's accent)
export const PAL = { // (pass 2b: deep enough to read on sunlit sand; each tier its own hue: amber, steppe red, moon blue, sun gold, star violet)
  1: { a: '#ffa818', b: '#fff2c8', c: '#e07010', sky: '#7ac8ff' },
  2: { a: '#ff6a2a', b: '#ffe4c0', c: '#c8401a', sky: '#5ab8ff' },
  3: { a: '#5a8cff', b: '#e8f0ff', c: '#3050e0', sky: '#8ab8ff' },
  4: { a: '#ffbe00', b: '#fffae0', c: '#ff7010', sky: '#40d0ff' },
  5: { a: '#9a70ff', b: '#ffffff', c: '#5a78ff', sky: '#ffd070' },
};
const pal = (t) => PAL[t] || PAL[1];

// ---- status looks on a foe (what the runtime applied shows on it, in the archer's language)
export function statusFx(X, c, foe, kind, dur = 2) {
  const W = X.W, B = X.B(c);
  if (!alive(foe)) return;
  if (kind === 'root') { // a cord round the legs, two bronze weights swinging round
    for (let i = 0; i < 2; i++) W.mote(B, foe.pos, { color: '#c89a58', size: .07, size1: .07, life: dur, hold: .2, hot: .3, alpha: .9, fn: (p) => { if (!alive(foe)) return false; const a = p.t * 7 + i * Math.PI, r = .42; p.x = foe.pos.x + Math.sin(a) * r; p.y = foe.pos.y + .32 + Math.sin(p.t * 3) * .04; p.z = foe.pos.z + Math.cos(a) * r; } });
    W.ring(foe.pos, { color: '#b08850', r0: .5, r1: .44, life: dur, thick: .14, dash: 9, duty: .7, spin: 4, at: () => (alive(foe) ? { x: foe.pos.x, y: foe.pos.y + .3, z: foe.pos.z } : null), abs: true, y: 0, normal: true, alpha: .85, cast: c });
  } else if (kind === 'stun') {
    for (let i = 0; i < 3; i++) W.mote(B, head(foe), { color: '#fff2c8', size: .06, size1: .06, life: Math.min(dur, 2), hold: .2, hot: .8, fn: (p) => { if (!alive(foe)) return false; const P = head(foe), a = p.t * 6 + i * TAU / 3; p.x = P.x + Math.sin(a) * .32; p.y = P.y - .18; p.z = P.z + Math.cos(a) * .32; } });
  } else if (kind === 'bleed') {
    X.onFoe(c, foe, dur, (P, t, dt) => { if (R1() < dt * 3) W.mote(B, { x: P.x + (R1() - .5) * .3, y: P.y, z: P.z + (R1() - .5) * .3 }, { add: false, color: '#9a1a24', size: .05, size1: .04, life: .7, v: [0, -.2, 0], grav: 5, drag: .5, hot: 0, alpha: .9 }); });
  } else if (kind === 'burn') {
    X.onFoe(c, foe, dur, (P, t, dt) => { if (R1() < dt * 5) W.mote(B, { x: P.x + (R1() - .5) * .4, y: P.y - .2, z: P.z + (R1() - .5) * .4 }, { color: R1() < .5 ? '#ffb060' : '#ff7a30', size: .06, size1: .01, life: .6, v: [0, 1.1, 0], drag: 1.5, hot: .6 }); });
  } else if (kind === 'poison') {
    X.onFoe(c, foe, dur, (P, t, dt) => { if (R1() < dt * 3) W.mote(B, { x: P.x + (R1() - .5) * .4, y: P.y - .3, z: P.z + (R1() - .5) * .4 }, { add: false, color: '#a8c850', size: .07, size1: .1, life: .8, v: [0, .5, 0], drag: 1, hot: 0, alpha: .6 }); });
  } else if (kind === 'shock') {
    X.onFoe(c, foe, Math.min(dur, 3), (P, t, dt) => { if (R1() < dt * 4) X.bolt(c, add(P, { x: (R1() - .5) * .8, y: .3, z: (R1() - .5) * .8 }), add(P, { x: (R1() - .5) * .6, y: -.5, z: (R1() - .5) * .6 }), { n: 3, jag: .25, size: .025, life: .1, flash: .2 }); });
  } else if (kind === 'slow') {
    W.ring(foe.pos, { color: '#e8c890', r0: .7, r1: .55, life: Math.min(dur, 4), thick: .1, dash: 12, duty: .45, spin: -1.5, at: () => (alive(foe) ? foe.pos : null), alpha: .55, cast: c });
  } else if (kind === 'break') {
    const P = chest(foe); W.burst(B, P, 7, { colors: ['#ffffff', '#cfe4ff'], speed: 4.5, life: .45, size: .05, stretch: .04, hot: .8, drag: 3 });
    W.ring(P, { color: '#ffffff', r0: .2, r1: 1.1, life: .3, thick: .1, up: [0, 0, 1], y: P.y, abs: true, cast: c });
  } else if (kind === 'sunder') {
    const P = chest(foe); W.ring(P, { color: '#e8d8b8', r0: .5, r1: .38, life: 1.2, thick: .2, dash: 5, duty: .35, up: [Math.sin(c.p.facing), 0, Math.cos(c.p.facing)], at: () => (alive(foe) ? chest(foe) : null), abs: true, y: 0, alpha: .8, cast: c });
  } else if (kind === 'expose') { // a white star weak point that pulses
    X.onFoe(c, foe, dur, (P, t) => { if ((t * 2.2 | 0) !== ((t - .02) * 2.2 | 0)) { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .3; W.mote(B, P, { color: '#ffffff', size: .03, sv: [Math.cos(a) * .16, Math.sin(a) * .16, 0], life: .35, hot: 1, drag: 0, fn: (p) => { if (!alive(foe)) return false; const Q = chest(foe); p.x = Q.x; p.y = Q.y + .1; p.z = Q.z; } }); } W.glow(B, add(P, { x: 0, y: .1, z: 0 }), '#ffffff', .3, .3, 1); } });
  } else if (kind === 'blind') {
    W.glow(B, head(foe), '#ffffff', .7, .5, 1);
  } else if (kind === 'mark') X.sigil(c, foe, dur, { color: '#ffe08a', dash: 6, glints: 2, through: true });
}

// ---- the skill table: spec(X, rec, entry) per id
const shotLook = (look, tr) => ({ look, trail: tr });
export const SPECS = {
  // ======================================================================== JOB 1 · Hunter: one clean gold line, feather sparks
  arc1_double: (X, r) => ({ peak: (r, e, plan) => plan.first + .07, hue: '#ffa818', look: 'gold', bow: { shots: 'hits' },
    draw: { colors: ['#ffa818', '#ffffff'], rate: 16 },
    shot: { look: 'gold', trail: { color: '#ffa818', feathers: 6, every: .03 }, hit: (c, P, d, f, i) => X.hitFx(c, P, d, ['#ffa818', '#ffffff'], { sparks: 4, feathers: 1, ring: .4 + i * .1 }) },
    sfx: { draw: (A, t) => creak(A, t, { d: .2, f: 620, v: .12 }), loose: (A, t) => { twang(A, t, { f: 208, v: .45 }); whistle(A, t + .02, { d: .2, f0: 2800, f1: 1900, v: .08 }); }, hit: (A, t, o) => thock(A, t, { f: 180 + (o.n | 0) * 18, v: .45 }), end: (A, t) => A.crinkle(t, .14, .07, 1800, 2) } }),
  arc1_ricochet: (X, r, e) => ({ peak: (q, en, plan) => plan.first + .08, hue: '#3a80ff', look: 'silver', bow: { shots: [Math.max(.08, r.animation_spec.hit_frame_s - .12)], body: 'cant' },
    body: (K) => { for (const k of K) k.r += .18; }, draw: { colors: ['#3a80ff'], rate: 14 },
    release(c) { const T = X.aimPt(c, 18); X.arrowTo(c, X.tip(c), T, .12, { look: 'silver', trail: { color: '#3a80ff', feathers: 5, every: .03 } }); },
    impact(c, h, ctr, foes, i) { // the first foe, then the glances: a silver arrow bouncing in sharp angles, a spark at each
      if (!foes.length) return;
      if (!h?.cond) { X.hitFx(c, chest(foes[0]), X.fwd(c), ['#3a80ff', '#ffffff'], { sparks: 4, feathers: 1 }); c._arc.last = chest(foes[0]); return; }
      let A = c._arc.last || chest(foes[0]);
      foes.forEach((f, j) => { const Bp = chest(f); X.arrowTo(c, A, Bp, .07, { look: 'silver', scale: .8, delay: j * .07, stay: .15, trail: { color: '#3a80ff', feathers: 0, every: .03 }, onLand: (P) => { X.W.glow(X.B(c), P, '#ffffff', .4, .12, 1); X.W.burst(X.B(c), P, 3, { colors: ['#ffffff', '#cfe0ff'], speed: 3, life: .25, size: .035, stretch: .05 }); c._arc.sfx('hit', { n: j + 1 }); } }); A = Bp; });
    },
    sfx: { draw: (A, t) => creak(A, t, { d: .22, f: 700, v: .1 }), loose: (A, t) => twang(A, t, { f: 232, v: .42 }), hit: (A, t, o) => { thock(A, t, { f: 200, v: .32, metal: 3400 + (o.n | 0) * 300 }); }, end: () => {} } }),
  arc1_mark: (X, r) => ({ hue: '#ff4060', look: 'gold', bow: { shots: [Math.max(.07, r.animation_spec.hit_frame_s - .16)], elev: .08 },
    draw: { colors: ['#ff4060'], rate: 10 },
    release(c) { const T = X.aimPt(c, 22); X.arrowTo(c, X.tip(c), T, .16, { look: 'gold', arc: .5, trail: { color: '#ff4060', feathers: 4, every: .035 }, stay: .2 }); },
    impact(c, h, ctr, foes) { for (const f of foes) { statusFx(X, c, f, 'mark', 10); X.W.glow(X.B(c), chest(f), '#ffe08a', .5, .2, .8); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .2, f: 500, v: .08 }), loose: (A, t) => twang(A, t, { f: 180, v: .3, snap: .5 }), hit: (A, t) => { thock(A, t, { f: 240, v: .22 }); chime(A, t + .03, [81, 88], { v: .2 }); }, end: (A, t) => hum(A, t, { f: 330, d: .9, v: .04 }) } }),
  arc1_snare: (X) => ({ hue: '#c87a20', look: 'iron', bow: { shots: 'hits' }, body: (K) => { for (const k of K) { k.c += .05; k.f += .06; } },
    draw: { colors: ['#c87a20'], rate: 10 },
    shot: { look: 'iron', trail: { color: '#c87a20', feathers: 0, every: .03, size: .04 },
      fly(c, P, d, i, u, st) { if (R1() < .5) for (let j = 0; j < 2; j++) { const a = c.t * 22 + j * Math.PI; X.W.mote(X.B(c), add(P, { x: Math.cos(a) * .12 - d.x * .5, y: Math.sin(a) * .12, z: -Math.cos(a) * .12 * 0 - d.z * .5 }), { color: '#c88a3a', size: .045, life: .08, hot: .2, add: false }); } },
      hit: (c, P, d, f) => { X.hitFx(c, P, d, ['#c87a20', '#ffffff'], { sparks: 3, feathers: 0, ring: .5 }); statusFx(X, c, f, 'root', 2); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .26, f: 420, v: .16 }), loose: (A, t) => { twang(A, t, { f: 150, v: .5, thrum: 1 }); swish(A, t + .03, { d: .3, f0: 300, f1: 900, v: .18 }); }, hit: (A, t) => { thud(A, t, { f: 140, v: .4 }); swish(A, t + .02, { d: .35, f0: 700, f1: 1400, v: .14 }); }, end: (A, t) => tick(A, t, { n: 2, f: 2100, v: .05 }) } }),
  arc1_broadhead: (X) => ({ hue: '#e8203a', look: 'blood', bow: { shots: 'hits', elev: -.04 }, body: (K) => { for (const k of K) { k.c += .1; k.p += .05; } },
    draw: { colors: ['#e8203a', '#ffffff'], rate: 12 },
    shot: { look: 'blood', scale: 1.08, trail: { color: '#e8203a', feathers: 4, every: .03, flake: '#e8d0c8' },
      hit: (c, P, d, f) => { X.hitFx(c, P, d, ['#e8203a', '#ffffff'], { sparks: 5, feathers: 1, ring: .55 }); X.W.burst(X.B(c), P, 4, { colors: ['#9a1a24', '#c02a30'], dir: [d.x, .2, d.z], spread: .5, speed: 2.4, life: .5, size: .05, grav: 6, add: false, hot: 0 }); statusFx(X, c, f, 'bleed', 5); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .25, f: 520, v: .13 }), loose: (A, t) => twang(A, t, { f: 176, v: .5 }), hit: (A, t) => { thock(A, t, { f: 150, v: .5, bite: 900 }); A.nz(t + .02, { type: 'bandpass', f: 600, q: 2, d: .12, v: .12 }); }, end: (A, t) => A.nz(t, { buf: 'pink', type: 'lowpass', f: 900, a: .02, d: .12, v: .06 }) } }),
  arc1_backstep: (X, r) => ({ hue: '#ffd030', look: 'gold', base: 'bowshot', bow: { shots: 'hits', elev: .06 },
    body: (K) => { K[0].c += .14; K[0].p += .12; K[1].j += .5; K[1].p -= .2; K[2].j += .35; K[2].p -= .1; K[3].c += .2; K[3].k += .25; },
    windup(c) { hop(X, c, -6, .05, r.animation_spec.hit_frame_s + .2, .9); }, draw: { colors: ['#ffd030'], rate: 14 },
    shot: { look: 'gold', trail: { color: '#ffd030', feathers: 6, every: .03 }, hit: (c, P, d) => X.hitFx(c, P, d, ['#ffd030', '#ffffff'], { sparks: 5 }) },
    sfx: { draw: (A, t) => { swish(A, t, { d: .18, f0: 300, f1: 1400, v: .25 }); }, loose: (A, t) => twang(A, t, { f: 216, v: .45 }), hit: (A, t) => thock(A, t, { v: .45 }), end: (A, t) => thud(A, t, { f: 90, v: .2 }) } }),
  arc1_heartseeker: (X, r) => ({ hue: '#ff2a7a', look: 'blood', bow: { shots: 'hits', charge: true }, body: (K) => { K[0].c += .1; K[1].c += .14; K[1].hd += .05; },
    draw: { colors: ['#ff2a7a', '#ffe6a0'], rate: 20, sparkle: true },
    windup(c) { const f = X.target(c, 22); if (f) X.W.ring(chest(f), { color: '#ff8a7a', r0: 1.1, r1: .06, life: r.animation_spec.hit_frame_s, thick: .12, up: [Math.sin(c.p.facing), 0, Math.cos(c.p.facing)], at: () => (alive(f) ? chest(f) : null), abs: true, y: 0, grow: (k) => ease(k), fadeOut: .05, dash: 4, duty: .5, spin: 3, cast: c }); },
    shot: { look: 'blood', trail: { color: '#ff2a7a', feathers: 6, every: .02, life: .32 },
      hit: (c, P, d) => { X.hitFx(c, P, d, ['#ff2a7a', '#ffe6a0', '#ffffff'], { sparks: 7, crit: true, ring: .8, scale: 1.2 }); X.W.ring(P, { color: '#ffe6a0', r0: .1, r1: 1.4, life: .35, thick: .08, up: [d.x, 0, d.z], y: P.y, abs: true, cast: c }); } },
    sfx: { draw: (A, t) => { creak(A, t, { d: .6, f: 460, v: .16 }); A.nz(t + .1, { buf: 'pink', type: 'lowpass', f: 700, a: .2, d: .3, v: .05 }); }, loose: (A, t) => { twang(A, t, { f: 190, v: .6, snap: 1.3 }); }, hit: (A, t) => { thock(A, t, { f: 160, v: .55 }); thud(A, t + .02, { f: 70, v: .35 }); thud(A, t + .2, { f: 64, v: .25 }); }, end: (A, t) => A.nz(t, { buf: 'pink', type: 'bandpass', f: 500, q: .7, a: .1, d: .35, v: .07 }) } }),
  arc1_ember: (X, r) => ({ peak: 1.3, hue: '#ff4a10', look: 'ember', bow: { shots: [Math.max(.08, r.animation_spec.hit_frame_s - .04)], elev: 1.15 }, body: (K) => { for (const k of K) k.p -= .08; },
    draw: { colors: ['#ff4a10', '#ff7a30'], rate: 18 },
    release(c) { const T = X.tip(c), up = add(T, { x: 0, y: 3.2, z: 0 }); X.arrowTo(c, T, up, .22, { look: 'ember', trail: { color: '#ff4a10', feathers: 0, every: .025 }, stay: 0, onLand: (P) => { X.W.glow(X.B(c), P, '#ffb060', .7, .25, .9); X.W.burst(X.B(c), P, 5, { colors: ['#ffb060', '#ff7a30'], speed: 2, life: .5, size: .05, grav: 2 }); } }); },
    buff(c) { const B = X.B(c); for (let i = 0; i < 3; i++) { const m = X.W.mote(B, X.handPt(c), { color: '#ff7a20', size: .22, size1: .22, life: 2.2, hold: .3, hot: .9, fn: (p) => { const H = X.handPt(c), a = p.t * 5 + i * TAU / 3, k = Math.min(1, p.t / .4); p.x = H.x + Math.sin(a) * .55 * k; p.y = H.y + 2.4 * (1 - k) + Math.sin(p.t * 7 + i) * .05; p.z = H.z + Math.cos(a) * .55 * k; } }); if (m) X.W.ribbon(() => (m.t < m.life - .05 ? m : null), { color: '#ff4a10', width: .3, len: .32, hot: .6, dur: 2.4, cast: c }); } X.W.glow(B, X.handPt(c), '#ff5a10', 1, .3, 1); }, // (pass 2b: three big embers, each with a fire trail as it circles)
    sfx: { draw: (A, t) => { crackle(A, t, { d: .14, dens: 90, v: .2, f: 3000 }); A.metal(t, 2900, [1, 1.7], [.4, .2], [.06, .04], .05); }, loose: (A, t) => { twang(A, t, { f: 200, v: .35 }); crackle(A, t, { d: .3, dens: 50, v: .12 }); }, hit: () => {}, end: (A, t) => sizzle(A, t, { d: .4, v: .08 }) } }),
  arc1_mob: (X, r) => ({ hue: '#ffc020', look: 'gold', base: 'dash', bow: { shots: [.035], elev: -.05, turn: -.85, lead: .03, hold: .1 },
    body: (K) => { K[1].p += .1; K[2].p += .15; },
    release(c) { const P = X.ahead(c, 13, .05); c._arc.pin = P; X.arrowTo(c, X.tip(c), P, .1, { look: 'gold', trail: { color: '#ffc020', feathers: 0, every: .03 }, stay: .7, sink: .2 }); },
    dashStart(c) { const B = X.B(c), P0 = c._arc.pin || X.ahead(c, 13, .05); c._arc.cord = X.W.streak(B, X.tip(c), P0, { n: 8, color: '#ffe08a', size: .025, life: .7, hold: .3, fn: (p, dt, k, u) => { const H = X.handPt(c), P = c._arc.pin || P0; p.x = H.x + (P.x - H.x) * u; p.y = H.y + (P.y - H.y) * u - Math.sin(u * Math.PI) * .15 * (1 - k); p.z = H.z + (P.z - H.z) * u; p.sx = (P.x - H.x) / 16; p.sy = (P.y - H.y) / 16; p.sz = (P.z - H.z) / 16; } }); c._arc.step = 0; },
    dashStep(c, pos) { if ((c._arc.step = (c._arc.step || 0) + 1) % 3) return; const s = (c._arc.side = -(c._arc.side || 1)), f = c.p.facing; X.W.mote(X.B(c), { x: pos.x + Math.cos(f) * .14 * s, y: X.ground(pos.x, pos.z, pos.y) + .05, z: pos.z - Math.sin(f) * .14 * s }, { color: '#e8b860', size: .1, size1: .08, life: .9, hold: .3, hot: .2, drag: 0, alpha: .7 }); },
    dashEnd(c, pos) { X.W.burst(X.B(c), add(pos, { x: 0, y: .2, z: 0 }), 5, { colors: ['#ffe6a0', '#ffffff'], speed: 1.6, life: .45, size: .05, up: .4, flat: true }); X.W.ring(pos, { color: '#ffe08a', r0: .2, r1: 1.4, life: .35, thick: .12, cast: c }); },
    sfx: { draw: (A, t) => twang(A, t, { f: 240, v: .4 }), loose: (A, t) => swish(A, t, { d: .25, f0: 900, f1: 2600, v: .25, q: 3 }), hit: () => {}, end: (A, t) => { wind(A, t - .5, { d: .5, v: .15 }); A.nz(t, { type: 'lowpass', f: 900, d: .06, v: .12 }); } } }),

  // ======================================================================== JOB 2 · Scythian: steppe ochre, wind lines, charged and moving
  arc2_power: (X) => ({ hue: '#ff6a2a', look: 'ochre', bow: { shots: 'hits', charge: true }, body: (K) => { K[0].c += .14; K[1].c += .2; K[1].f += .08; K[2].p -= .12; K[3].p -= .06; },
    draw: { colors: ['#ff6a2a', '#f0c878'], rate: 18, wind: '#f4e8d0' },
    shot: { look: 'ochre', scale: 1.25, trail: { color: '#ff6a2a', feathers: 8, every: .018, size: .07, life: .3 },
      hit: (c, P, d) => { X.hitFx(c, P, d, ['#ff6a2a', '#f0c878', '#ffffff'], { sparks: 8, ring: 1, scale: 1.3, crit: true }); X.W.ring(P, { color: '#f4e8d0', r0: .3, r1: 2.2, life: .4, thick: .06, up: [d.x, 0, d.z], y: P.y, abs: true, cast: c }); X.W.ring(P, { color: '#e8c898', r0: .3, r1: 1.8, life: .45, thick: .1, cast: c }); } },
    sfx: { draw: (A, t) => { creak(A, t, { d: .7, f: 380, v: .2 }); A.tone(t, { w: 'triangle', fc: [[0, 70], [.7, 120]], a: .5, d: .25, v: .05 }); }, loose: (A, t) => { twang(A, t, { f: 132, v: .7, thrum: 1, d: .45 }); thud(A, t, { f: 110, v: .3 }); }, hit: (A, t) => { thock(A, t, { f: 120, v: .65 }); rumble(A, t, { d: .3, v: .3 }); }, end: (A, t) => A.crinkle(t, .2, .08, 900, 2) } }),
  arc2_rain: (X, r, e) => ({ hue: '#ff8a20', look: 'ochre', bow: { shots: [Math.max(.08, r.animation_spec.hit_frame_s - .2)], elev: 1.05, fan: 3 }, body: (K) => { for (const k of K) { k.p -= .1; k.hd -= .1; } },
    draw: { colors: ['#ff8a20'], rate: 14 },
    release(c) { const T = X.tip(c); for (let i = -1; i <= 1; i++) X.arrowTo(c, T, add(T, { x: Math.sin(c.p.facing + i * .25) * 2.5, y: 6, z: Math.cos(c.p.facing + i * .25) * 2.5 }), .3, { look: 'ochre', trail: { color: '#ff8a20', feathers: 0, every: .03 }, stay: 0 }); },
    windup(c) { const h = e.hits[0]; for (let i = 0; i < (h?.n || 1); i++) c.at(h.at + i * (h.every || 0) - .2, null, () => X.rainWave(c, c.point || X.ahead(c, 8), e.radius || 4, 3, { look: 'ochre', fall: .2, every: .05, trail: '#fff0d0' })); },
    impact(c, h, ctr, foes) { for (const f of foes.slice(0, 3)) X.W.glow(X.B(c), chest(f), '#fff0d0', .35, .14, .9); },
    sfx: { draw: (A, t) => creak(A, t, { d: .3, f: 520, v: .12 }), loose: (A, t) => { twang(A, t, { f: 170, v: .5 }); twang(A, t + .03, { f: 160, v: .3 }); whistle(A, t + .05, { d: .35, f0: 1800, f1: 3200, v: .1 }); }, hit: (A, t) => { for (let i = 0; i < 3; i++) thock(A, t + i * .05, { f: 190 + i * 20, v: .22 }); }, end: () => {} } }),
  arc2_parthian: (X, r) => ({ hue: '#e84a2a', look: 'ochre', bow: { shots: 'hits', turn: -.3 }, body: (K) => { K[0].c += .1; K[1].r -= .2; K[1].j += .18; K[2].r -= .14; },
    windup(c) { strafe(X, c, 4, .04, r.animation_spec.hit_frame_s + .12); const P = c.p.pos; c._arc.horse = steed(X, c, .7, { color: '#ff8a50', alpha: .8, scale: .9 }); void P; },
    draw: { colors: ['#e84a2a'], rate: 12 },
    shot: { look: 'ochre', trail: { color: '#e84a2a', feathers: 6, every: .028 }, hit: (c, P, d) => X.hitFx(c, P, d, ['#e84a2a', '#ffffff'], { sparks: 5 }) },
    sfx: { draw: (A, t) => swish(A, t, { d: .16, f0: 400, f1: 1500, v: .25 }), loose: (A, t) => twang(A, t, { f: 220, v: .45 }), hit: (A, t) => thock(A, t, { v: .45 }), end: (A, t) => A.nz(t, { type: 'lowpass', fc: [[0, 1600], [.25, 300]], a: .02, d: .25, v: .2 }) } }),
  arc2_rapid: (X) => ({ hue: '#ffd040', look: 'ochre', bow: { shots: 'hits', walk: true, lead: .3 }, body: (K) => { for (const k of K) k.c += .04; },
    draw: { colors: ['#ffd040'], rate: 8 },
    release(c, i) { if (i % 2) X.W.feathers(X.B(c), add(X.handPt(c), X.fwd(c), -.4), 1, { speed: .6, life: 1.1, colors: ['#f0e0c0'] }); },
    shot: { look: 'ochre', scale: .85, trail: { color: '#ffd040', feathers: 0, every: .035, size: .035, life: .16 }, hit: (c, P, d, f, i) => X.hitFx(c, P, d, ['#ffd040', '#ffffff'], { sparks: 2, feathers: 0, ring: i === 7 ? .7 : .3 }) },
    sfx: { draw: (A, t) => A.crinkle(t, .2, .1, 1600, 2), loose: (A, t) => twang(A, t, { f: 230 + rnd(-12, 12), v: .3, d: .18 }), hit: (A, t, o) => thock(A, t, { f: 190 + (o.n | 0) * 6, v: .25 }), end: (A, t) => twang(A, t, { f: 196, v: .3, d: .4 }) } }),
  arc2_pin: (X) => ({ hue: '#7a92c0', look: 'iron', bow: { shots: 'hits' }, body: (K) => { for (const k of K) { k.c += .06; k.k += .08; } },
    draw: { colors: ['#7a92c0'], rate: 10 },
    shot: { look: 'iron', scale: 1.35, trail: { color: '#7a92c0', feathers: 4, every: .025 },
      hit: (c, P, d, f) => {
        X.hitFx(c, P, d, ['#7a92c0', '#ffffff'], { sparks: 6, ring: .7 });
        const w = wallNear(X, c, f.pos, d); // pinned: a crack where it bites into the wall
        if (w) { X.W.ring(w, { color: '#d8c8a8', r0: .2, r1: .9, life: 1.2, thick: .35, dash: 7, duty: .3, up: [-d.x, 0, -d.z], y: w.y, abs: true, normal: true, alpha: .8, cast: c }); statusFx(X, c, f, 'stun', 1.5); }
        else statusFx(X, c, f, 'slow', 2);
      } },
    sfx: { draw: (A, t) => creak(A, t, { d: .3, f: 400, v: .17 }), loose: (A, t) => twang(A, t, { f: 140, v: .55, thrum: 1 }), hit: (A, t) => { thock(A, t, { f: 130, v: .5, metal: 1250 }); bell(A, t + .01, { f: 940, d: .7, v: .06 }); }, end: () => {} } }),
  arc2_piercer: (X) => ({ hue: '#6a8ad0', look: 'iron', bow: { shots: 'hits' }, draw: { colors: ['#6a8ad0'], rate: 10 },
    shot: { look: 'iron', scale: .9, trail: { color: '#6a8ad0', feathers: 3, every: .03, size: .035 },
      hit: (c, P, d, f) => { X.hitFx(c, P, d, ['#6a8ad0', '#d8d8e8'], { sparks: 5, feathers: 0, ring: .4 }); X.W.burst(X.B(c), P, 1, { colors: ['#9a9aa8'], dir: [-d.x, .8, -d.z], spread: .3, speed: 3, life: .8, size: .07, grav: 8, add: false, hot: 0 }); statusFx(X, c, f, 'sunder', 6); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .16, f: 760, v: .1 }), loose: (A, t) => twang(A, t, { f: 260, v: .4, snap: 1.4 }), hit: (A, t) => { thock(A, t, { f: 210, v: .35, metal: 3600 }); tick(A, t + .05, { n: 1, f: 4200, v: .05 }); }, end: () => {} } }),
  arc2_steady: (X, r) => ({ peak: (q) => q.animation_spec.hit_frame_s + .12, hue: '#ffe040', look: 'gold', bow: { shots: [r.animation_spec.hit_frame_s + .04], hold: .1 }, body: (K) => { for (const k of K) { k.c += .08; k.f += .05; k.k += .05; } },
    draw: { colors: ['#ffe040'], rate: 10 },
    release(c) { const B = X.B(c); X.arrowTo(c, X.tip(c), X.ahead(c, 9, 1.4), .16, { look: 'gold', trail: { color: '#ffe040', feathers: 0, every: .03 }, stay: .2 }); // (Roy 31.10: her focus is an arrow too, loosed down the sight line)
      for (let i = 0; i < 3; i++) X.W.mote(B, X.tip(c), { color: '#ffe040', size: .07, sv: [0, 0, 0], life: 1.2, hot: .6, hold: .4, fn: (p, dt, k) => { const P = c.p.pos, a = p.t * 6 + i * TAU / 3, rr = .9 - k * .5; p.x = P.x + Math.sin(a) * rr; p.y = P.y + 1.3 + k * .3; p.z = P.z + Math.cos(a) * rr; p.sx = Math.cos(a) * .18; p.sy = 0; p.sz = -Math.sin(a) * .18; } }); },
    buff(c) { const B = X.B(c), eye = () => { const p = c.p, f = p.facing; return { x: p.pos.x + Math.sin(f) * .3, y: p.pos.y + 1.6 + (p.lift || 0), z: p.pos.z + Math.cos(f) * .3 }; };
      X.W.streak(B, X.tip(c), X.ahead(c, 9, 1.3), { n: 6, color: '#ffe040', size: .05, life: .9, alpha: .85, hot: .7, hold: .3 }); // (pass 2b: the sight line she holds, gold, down the aim)
      X.W.ring(eye(), { color: '#ffd020', r0: 1.1, r1: .3, life: 1, thick: .16, dash: 4, duty: .55, spin: 2, up: [Math.sin(c.p.facing), 0, Math.cos(c.p.facing)], at: eye, abs: true, y: 0, cast: c });
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; X.W.mote(B, eye(), { color: '#ffe040', size: .06, life: .9, hot: .8, fn: (p, dt, k) => { const E = eye(), f = c.p.facing, rr = .8 * (1 - ease(k)) + .3, rx = Math.cos(f), rz = -Math.sin(f); p.x = E.x + rx * Math.cos(a) * rr; p.y = E.y + Math.sin(a) * rr; p.z = E.z + rz * Math.cos(a) * rr; p.sx = rx * Math.cos(a) * .14; p.sy = Math.sin(a) * .14; p.sz = rz * Math.cos(a) * .14; } }); } },
    sfx: { draw: (A, t) => A.nz(t, { buf: 'pink', type: 'bandpass', f: 600, q: .8, a: .15, d: .3, v: .07 }), loose: (A, t) => tick(A, t, { n: 2, f: 3600, gap: .08, v: .05 }), hit: () => {}, end: (A, t) => A.nz(t, { buf: 'pink', type: 'lowpass', f: 800, a: .05, d: .2, v: .05 }) } }),
  arc2_caltrops: (X, r) => ({ decalColor: '#ff6a00', hue: '#c87a20', look: 'ochre', bow: { shots: [Math.max(.07, r.animation_spec.hit_frame_s - .18)], elev: .3 }, draw: { colors: ['#c87a20'], rate: 10 },
    release(c) { const P = c.point || X.ahead(c, 6); X.arrowTo(c, X.tip(c), add(P, { x: 0, y: .9, z: 0 }), .18, { look: 'ochre', arc: .9, trail: { color: '#c87a20', feathers: 0, every: .03 }, stay: 0 }); },
    zone(c, ctr, life) { // the arrow bursts over the spot: bronze caltrops glinting in a 3 m disc
      const B = X.B(c), R = c.e.radius || 3; X.W.ring(ctr, { color: '#d8a860', r0: .3, r1: R, life: .4, thick: .08, cast: c });
      for (let i = 0; i < 12; i++) { const a = R1() * TAU, rr = Math.sqrt(R1()) * R * .95, x = ctr.x + Math.sin(a) * rr, z = ctr.z + Math.cos(a) * rr, y = X.ground(x, z, ctr.y) + .06, from = add(ctr, { x: 0, y: 1, z: 0 });
        X.W.mote(B, from, { add: false, color: '#4a2e14', size: .16, size1: .16, life: Math.min(8, life), hold: .1, hot: 0, fn: (p) => { const k = Math.min(1, p.t / .3); p.x = from.x + (x - from.x) * k; p.z = from.z + (z - from.z) * k; p.y = from.y + (y - from.y) * k + Math.sin(k * Math.PI) * .5; } });
        if (i % 2 === 0) X.W.mote(B, { x, y: y + .05, z }, { color: '#ff9a20', size: .09, size1: .09, life: Math.min(8, life), hold: .1, hot: .9, fn: (p) => { p.a = .6 * Math.max(0, Math.sin(p.t * 2.3 + i)); } }); }
    },
    sfx: { draw: (A, t) => A.crinkle(t, .15, .1, 1400, 2), loose: (A, t) => twang(A, t, { f: 200, v: .35 }), hit: (A, t) => { for (let i = 0; i < 7; i++) A.metal(t + .3 + i * rnd(.02, .05), rnd(2400, 4200), [1, 1.5], [.4, .2], [.06, .04], .05); }, end: () => {} } }),
  arc2_ult: (X, r, e) => ({ hue: '#6aa0ff', look: 'moon', bow: { shots: [r.animation_spec.hit_frame_s - .45], elev: 1.25, hold: 1.2, fan: 3 }, body: (K) => { for (const k of K) { k.p -= .18; k.hd -= .2; k.c += .04; } },
    draw: { colors: ['#6aa0ff', '#ffffff'], rate: 20, sparkle: true },
    windup(c) { const sky = () => { const P = c.point || X.ahead(c, 10); return { x: P.x - Math.sin(c.p.facing) * 2, y: X.ground(P.x, P.z, c.p.pos.y) + 9, z: P.z - Math.cos(c.p.facing) * 2 }; };
      c._arc.moon = sky; const life = (e.hits[0]?.at || 1) + (e.hits[0]?.n || 5) * (e.hits[0]?.every || .3) + .8;
      X.W.ring(sky(), { color: '#e8f0ff', r0: .4, r1: 2.6, life, thick: 1, fill: 1, alpha: .55, up: [-Math.sin(c.p.facing), .25, -Math.cos(c.p.facing)], at: sky, abs: true, y: 0, grow: (k) => ease(k * 3), fadeOut: .25, cast: c, order: 6 });
      X.W.ring(sky(), { color: '#ffffff', r0: .5, r1: 2.9, life, thick: .06, alpha: .8, up: [-Math.sin(c.p.facing), .25, -Math.cos(c.p.facing)], at: sky, abs: true, y: 0, grow: (k) => ease(k * 3), fadeOut: .25, cast: c });
      const h = e.hits[0]; for (let i = 0; i < (h?.n || 1); i++) c.at(h.at + i * (h.every || 0) - .22, null, () => { const M = sky(); X.rainWave(c, c.point || X.ahead(c, 10), (e.radius || 8) * .85, 5, { look: 'moon', fall: .22, every: .025, h: 0, shadow: true, lean: { x: (M.x - (c.point?.x ?? M.x)) / 9, z: (M.z - (c.point?.z ?? M.z)) / 9 }, trail: '#e8f0ff' }); }); },
    release(c) { const T = X.tip(c); X.arrowTo(c, T, c._arc.moon(), .4, { look: 'moon', trail: { color: '#6aa0ff', feathers: 0, every: .02 }, stay: 0, onLand: (P) => X.W.glow(X.B(c), P, '#ffffff', 2.4, .5, 1) }); },
    telegraph(c, pt, life) { X.telegraph(c, pt, life, '#dfe8ff', c.e.radius || 8); },
    impact(c, h, ctr, foes, i) { for (const f of foes) { X.W.glow(X.B(c), chest(f), '#e8f0ff', .4, .15, .9); if (i === 0) X.sigil(c, f, 8, { color: '#dfe8ff', r: .36, dash: 2, duty: .7, glints: 0 }); } },
    sfx: { draw: (A, t) => { hum(A, t, { f: 196, d: 1.4, v: .07 }); choir(A, t + .2, [67, 74], { a: .5, h: .5, d: .8, v: .07 }); }, loose: (A, t) => { twang(A, t, { f: 165, v: .5 }); whistle(A, t + .05, { d: .5, f0: 1500, f1: 3600, v: .1 }); }, hit: (A, t, o) => { for (let i = 0; i < 4; i++) thock(A, t + i * .05, { f: 210 + i * 15, v: .2 }); chime(A, t, [86 + ((o.n | 0) % 3) * 2], { v: .14 }); }, end: (A, t) => { hum(A, t, { f: 147, d: 1.2, v: .06 }); chime(A, t + .1, [93, 88, 81], { gap: .14, v: .12 }); } } }),
  arc2_mob: (X) => ({ hue: '#50e0c0', look: 'ochre', base: 'dash', bow: { shots: [.18], elev: 0, turn: -.6, lead: .12, hold: .15 }, body: (K) => { for (const k of K) { k.c += .14; k.f += .1; k.k += .1; } },
    windup(c) { c._arc.horse = steed(X, c, .75, { under: true }); },
    release(c) { X.arrowTo(c, X.tip(c), X.ahead(c, 14, 1.2), .2, { look: 'ochre', trail: { color: '#50e0c0', feathers: 4, every: .03 }, stay: .3 }); },
    dashStep(c, pos) { if (R1() < .5) X.W.burst(X.B(c), { x: pos.x, y: X.ground(pos.x, pos.z, pos.y) + .1, z: pos.z }, 1, { colors: ['#d8c8a8'], speed: 1.2, up: .6, life: .5, size: .12, add: false, grav: 1, alpha: .5 }); },
    dashEnd(c, pos) { X.W.ring(pos, { color: '#f0e0c0', r0: .3, r1: 1.6, life: .4, thick: .1, cast: c }); },
    sfx: { draw: (A, t) => { A.tone(t, { fc: [[0, 1400], [.08, 2100], [.25, 1600]], a: .02, d: .25, v: .08 }); }, loose: (A, t) => { twang(A, t, { f: 220, v: .35 }); gallop(A, t - .1, { n: 6, gap: .07, v: .22 }); }, hit: () => {}, end: (A, t) => howl(A, t, { f: 520, v: .05 }) } }),

  // ======================================================================== JOB 3 · Artemis' Huntsman: moon silver, crescents, hounds
  arc3_homing: (X) => ({ hue: '#7aa0ff', look: 'moon', bow: { shots: 'hits', volley: true, fan: 3, elev: .12 }, draw: { colors: ['#7aa0ff', '#ffffff'], rate: 16 },
    shot: { look: 'moon', curve: (i) => ({ side: [-1.4, 0, 1.4][i % 3], up: [.4, 1.3, .4][i % 3] }), trail: { color: '#7aa0ff', feathers: 6, every: .028 },
      hit: (c, P, d, f, i) => X.hitFx(c, P, d, ['#7aa0ff', '#ffffff'], { sparks: 3, feathers: 1, ring: .4 + i * .12 }) },
    sfx: { draw: (A, t) => creak(A, t, { d: .3, f: 640, v: .12 }), loose: (A, t) => { for (let i = 0; i < 3; i++) twang(A, t + i * .03, { f: 200 + i * 22, v: .32 }); }, hit: (A, t, o) => { thock(A, t, { f: 200 + (o.n | 0) * 25, v: .35 }); whistle(A, t - .1, { d: .12, f0: 2400, f1: 3200, v: .05 }); }, end: () => {} } }),
  arc3_tempest: (X, r, e) => ({ hue: '#2ab0ff', look: 'sky', bow: { shots: tickShots(e, -.08), walk: true }, body: (K) => { K[0].y += .5; K[1].y -= .1; K[2].y -= .5; K[3].y -= .6; },
    draw: { colors: ['#2ab0ff'], rate: 12, wind: '#e8f4ff' },
    impact(c, h, ctr, foes, i) { // a fan of wind-wrapped arrows across the cone, sweeping left to right
      const n = 3, f0 = c.p.facing + (-.6 + i * .3), B = X.B(c), T = X.handPt(c), Rr = c.e.range || 10;
      for (let j = 0; j < n; j++) { const a = f0 + (j - 1) * .16, to = { x: c.p.pos.x + Math.sin(a) * Rr, y: c.p.pos.y + 1, z: c.p.pos.z + Math.cos(a) * Rr };
        X.arrowTo(c, T, to, .2, { look: 'sky', scale: .9, stay: 0, trail: { color: '#2ab0ff', feathers: 0, every: .04, size: .035 } });
        X.W.mote(B, T, { color: '#ffffff', size: .03, life: .3, hot: .4, alpha: .7, fn: (p, dt, k) => { const u = ease(k), q = mix(T, to, u), s = Math.sin(p.t * 40) * .25; p.x = q.x + Math.cos(a) * s; p.y = q.y + Math.cos(p.t * 40) * .25; p.z = q.z - Math.sin(a) * s; p.sx = Math.sin(a) * .3; p.sy = 0; p.sz = Math.cos(a) * .3; } }); }
      X.W.streak(B, add(T, { x: Math.sin(f0) * 1.5, y: -.3, z: Math.cos(f0) * 1.5 }), add(T, { x: Math.sin(f0) * 6, y: -.6, z: Math.cos(f0) * 6 }), { n: 3, color: '#f4f8ff', size: .02, life: .3, alpha: .5 });
      for (const f of foes.slice(0, 4)) X.W.glow(B, chest(f), '#e8f4ff', .3, .12, .8);
    },
    sfx: { draw: (A, t) => wind(A, t, { d: .7, f0: 300, f1: 1200, v: .14 }), loose: (A, t) => twang(A, t, { f: 240 + rnd(-15, 15), v: .3, d: .2 }), hit: (A, t) => { wind(A, t, { d: .3, f0: 900, f1: 2000, v: .14 }); thock(A, t + .06, { f: 210, v: .2 }); }, end: (A, t) => wind(A, t, { d: .6, f0: 900, f1: 400, v: .1 }) } }),
  arc3_sandglass: (X) => ({ hue: '#20d8c8', look: 'glass', bow: { shots: 'hits' }, draw: { colors: ['#20d8c8'], rate: 12 },
    shot: { look: 'glass', trail: { color: '#20d8c8', feathers: 4, every: .03 },
      hit: (c, P, d, f) => {
        X.hitFx(c, P, d, ['#20d8c8', '#ffffff'], { sparks: 3, feathers: 0, ring: .4 });
        const B = X.B(c); X.onFoe(c, f, 2, (Q, t, dt, k) => { if (R1() < dt * 14) X.W.mote(B, add(Q, { x: (R1() - .5) * .1, y: .15, z: (R1() - .5) * .1 }), { add: false, color: '#e8c878', size: .035, size1: .02, life: .7, v: [0, -.3, 0], grav: 3, drag: .5, hot: 0, alpha: .85 }); if (k > .97 && !c._arc.shattered) { c._arc.shattered = 1; X.W.burst(B, Q, 8, { colors: ['#fff4c0', '#ffffff', '#e8c878'], speed: 3.4, life: .45, size: .045, stretch: .03, hot: .7 }); X.W.glow(B, Q, '#fff4c0', .6, .2, 1); c._arc.sfx('end'); } });
        statusFx(X, c, f, 'slow', 2);
      } },
    sfx: { draw: (A, t) => creak(A, t, { d: .2, f: 680, v: .1 }), loose: (A, t) => twang(A, t, { f: 224, v: .4 }), hit: (A, t) => { tick(A, t, { n: 1, f: 1800, v: .08 }); A.crinkle(t + .05, 1.6, .05, 5200, 2, .006, .02); }, end: (A, t) => shatter(A, t, { v: .25 }) } }),
  arc3_hound: (X, r) => ({ peak: 1.2, hue: '#8ab8ff', look: 'moon', bow: { shots: [Math.max(.07, r.animation_spec.hit_frame_s - .2)], elev: .15 }, body: (K) => { K[0].hd += .1; },
    draw: { colors: ['#8ab8ff'], rate: 12 },
    release(c) { const P = c.point || X.ahead(c, 6); X.arrowTo(c, X.tip(c), add(P, { x: -Math.sin(c.p.facing) * 1.2, y: .2, z: -Math.cos(c.p.facing) * 1.2 }), .2, { look: 'moon', arc: .6, trail: { color: '#8ab8ff', feathers: 4, every: .03 }, stay: 0, onLand: (Q) => { X.W.glow(X.B(c), Q, '#e8f0ff', .9, .3, 1); X.W.ring(Q, { color: '#dfe8ff', r0: .2, r1: 1.2, life: .35, thick: .1, cast: c }); } }); },
    zone(c, ctr, life) { hound(X, c, ctr, life, { scale: 1.35 }); }, // (pass 2b: the lone hound larger than the Wild Hunt's pack)
    sfx: { draw: (A, t) => A.tone(t, { fc: [[0, 1600], [.1, 2300], [.25, 2000]], a: .02, h: .1, d: .15, v: .08 }), loose: (A, t) => twang(A, t, { f: 210, v: .38 }), hit: (A, t) => { thud(A, t, { f: 160, v: .3 }); A.tone(t, { w: 'sawtooth', fc: [[0, 520], [.09, 380]], a: .005, d: .08, v: .06, filt: ['bandpass', 900, 2] }); }, end: (A, t) => howl(A, t, { f: 440, v: .07 }) } }),
  arc3_weak: (X) => ({ hue: '#d060ff', look: 'moon', bow: { shots: 'hits' }, body: (K) => { for (const k of K) { k.hd += .04; k.c += .03; } }, draw: { colors: ['#d060ff'], rate: 8 },
    shot: { look: 'moon', scale: .9, trail: { color: '#d060ff', feathers: 3, every: .035, size: .035 }, hit: (c, P, d, f) => { X.hitFx(c, P, d, ['#d060ff', '#dfe8ff'], { sparks: 3, feathers: 0, ring: .35 }); statusFx(X, c, f, 'expose', 6); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .25, f: 820, v: .07 }), loose: (A, t) => twang(A, t, { f: 250, v: .3, snap: .6 }), hit: (A, t) => { tick(A, t, { n: 1, f: 4000, v: .06 }); bell(A, t + .05, { f: 2637, d: 1, v: .04 }); }, end: () => {} } }),
  arc3_crescent: (X) => ({ hue: '#6a78ff', look: 'moon', bow: { shots: 'hits' }, body: (K) => { for (const k of K) k.r -= .55; }, draw: { colors: ['#6a78ff'], rate: 12 },
    shot: { look: 'moon', curve: () => ({ side: 3.2, up: .2 }), trail: { color: '#6a78ff', feathers: 6, every: .02, life: .38 }, hit: (c, P, d) => X.hitFx(c, P, d, ['#6a78ff', '#ffffff'], { sparks: 5, ring: .6 }) },
    sfx: { draw: (A, t) => creak(A, t, { d: .28, f: 600, v: .1 }), loose: (A, t) => { twang(A, t, { f: 196, v: .42 }); whistle(A, t + .02, { d: .4, f0: 1400, f1: 3000, v: .12, q: 6, pan: .4 }); }, hit: (A, t) => thock(A, t, { v: .45 }), end: () => {} } }),
  arc3_net: (X, r) => ({ hue: '#ffc020', look: 'gold', bow: { shots: [Math.max(.07, r.animation_spec.hit_frame_s - .2)], elev: .45 }, draw: { colors: ['#ffc020'], rate: 10 },
    release(c) { const P = c.point || X.ahead(c, 7); X.arrowTo(c, X.tip(c), add(P, { x: 0, y: 2.6, z: 0 }), .2, { look: 'gold', arc: .8, trail: { color: '#ffc020', feathers: 0, every: .03 }, stay: 0 }); },
    impact(c, h, ctr, foes) { // the net unfolds over the spot and drops: a gold lattice
      const B = X.B(c), R = c.e.radius || 3, n = 5, y0 = X.ground(ctr.x, ctr.z, ctr.y);
      for (let a = 0; a < 2; a++) for (let i = 0; i < n; i++) { const u = (i / (n - 1) - .5) * 2;
        X.W.mote(B, ctr, { color: '#ffe08a', size: .025, size1: .025, life: 2.2, hold: .25, hot: .5, alpha: .9, fn: (p) => { const k = ease(Math.min(1, p.t / .35)), s = R * (.3 + .7 * k), y = y0 + 2.4 - 2.1 * ease(Math.min(1, p.t / .45)) + .1, half = Math.sqrt(Math.max(0, 1 - u * u)) * s; if (a) { p.x = ctr.x + u * s; p.z = ctr.z; p.sx = 0; p.sz = half; } else { p.x = ctr.x; p.z = ctr.z + u * s; p.sx = half; p.sz = 0; } p.y = y; p.sy = 0; } }); }
      for (const f of foes) X.W.glow(B, chest(f), '#ffe08a', .3, .2, .7);
      X.W.ring(ctr, { color: '#ffe08a', r0: R * .3, r1: R, life: 2.2, thick: .05, dash: 16, duty: .5, alpha: .6, grow: 'hold', cast: c });
    },
    sfx: { draw: (A, t) => A.crinkle(t, .2, .08, 1500, 2), loose: (A, t) => twang(A, t, { f: 180, v: .42 }), hit: (A, t) => { swish(A, t - .05, { d: .3, f0: 400, f1: 1200, v: .3 }); thud(A, t + .25, { f: 130, v: .3 }); }, end: (A, t) => A.crinkle(t, .4, .05, 4200, 2) } }),
  arc3_trap: (X, r) => ({ hue: '#a8c8ff', look: 'moon', bow: { shots: [Math.max(.08, r.animation_spec.hit_frame_s - .1)], elev: -.55 }, body: (K) => { for (const k of K) { k.c += .16; k.p += .1; } },
    draw: { colors: ['#a8c8ff'], rate: 10 },
    release(c) { const P = X.ahead(c, 1.6, .05); c._arc.trap = P; X.arrowTo(c, X.tip(c), P, .1, { look: 'moon', trail: { color: '#a8c8ff', feathers: 0, every: .03 }, stay: 1.2, sink: .15 }); },
    impact(c, h, ctr, foes) {
      const P = c._arc.trap || X.ahead(c, 1.6), B = X.B(c), R = c.e.radius || 4;
      X.W.ring(P, { color: '#dfe8ff', r0: .45, r1: .4, life: 6, thick: .3, dash: 10, duty: .45, alpha: .75, grow: 'hold', cast: c });
      X.W.mote(B, add(P, { x: 0, y: .1, z: 0 }), { color: '#ffffff', size: .06, size1: .06, life: 6, hold: .1, hot: .9, fn: (p) => { p.a = .8 * Math.max(0, Math.sin(p.t * 2)); } });
      if (foes.length) { X.W.ring(P, { color: '#ffffff', r0: .3, r1: R, life: .4, thick: .1, cast: c }); X.W.glow(B, add(P, { x: 0, y: .3, z: 0 }), '#e8f0ff', 1.2, .25, 1); for (const f of foes) X.sigil(c, f, 8, { color: '#dfe8ff', r: .34, dash: 2, duty: .7 }); }
    },
    sfx: { draw: (A, t) => A.crinkle(t, .15, .08, 1200, 2), loose: (A, t) => { twang(A, t, { f: 170, v: .3 }); A.metal(t + .1, 1900, [1, 1.5], [.5, .3], [.08, .05], .08); }, hit: (A, t) => { A.metal(t, 2600, [1, 1.47, 2.1], [.5, .35, .2], [.1, .07, .05], .14); chime(A, t + .02, [84, 91], { v: .16 }); }, end: () => {} } }),
  arc3_ult: (X, r) => ({ peak: 2.6, hue: '#4060ff', look: 'moon', bow: { shots: [Math.max(.1, r.animation_spec.hit_frame_s - .3)], elev: 1.2, hold: .5 }, body: (K) => { K[0].hd += .12; K[1].hd -= .25; K[1].p -= .16; },
    draw: { colors: ['#4060ff', '#ffffff'], rate: 22, sparkle: true },
    release(c) { const T = X.tip(c); X.arrowTo(c, T, add(T, { x: 0, y: 5, z: 0 }), .25, { look: 'moon', trail: { color: '#4060ff', feathers: 0, every: .02 }, stay: 0, onLand: (P) => { X.W.glow(X.B(c), P, '#ffffff', 1.8, .4, 1); X.W.burst(X.B(c), P, 10, { colors: ['#ffffff', '#dfe8ff'], speed: 4, life: .6, size: .05, stretch: .03 }); } }); },
    zone(c, ctr, life) { // four moon hounds and a white stag of light run the field from behind her
      const f = c.p.facing, back = { x: c.p.pos.x - Math.sin(f) * 3, y: c.p.pos.y, z: c.p.pos.z - Math.cos(f) * 3 };
      stag(X, c, ctr, Math.min(life, 5), back); // (the stag first: the budget never leaves it half drawn)
      for (let i = 0; i < 3; i++) hound(X, c, ctr, Math.min(life, 6), { from: add(back, { x: Math.cos(f) * (i - 1) * 1.4, y: 0, z: -Math.sin(f) * (i - 1) * 1.4 }), scale: .9, lite: true, seed: i, color: ['#5a8cff', '#7ab0ff', '#4a70ff'][i] }); // (pass 2b: three bold hounds read better than four thin ones)
    },
    sfx: { draw: (A, t) => { A.tone(t, { w: 'sawtooth', fc: [[0, 196], [.3, 220], [.8, 208]], a: .1, h: .4, d: .4, v: .1, filt: ['bandpass', 800, 1.5] }); A.tone(t, { w: 'sawtooth', f: 294, a: .15, h: .35, d: .4, v: .05, filt: ['bandpass', 900, 1.5] }); }, loose: (A, t) => { twang(A, t, { f: 180, v: .45 }); chime(A, t + .2, [76, 83, 88], { gap: .07, v: .18 }); }, hit: (A, t) => { gallop(A, t, { n: 10, gap: .09, v: .18 }); howl(A, t + .4, { f: 470, v: .06 }); howl(A, t + .55, { f: 560, v: .05 }); }, end: (A, t) => A.tone(t, { w: 'sawtooth', fc: [[0, 196], [1, 190]], a: .2, h: .3, d: .9, v: .05, filt: ['bandpass', 700, 2] }) } }),
  arc3_mob: (X) => ({ hue: '#40a8ff', look: 'moon', base: 'slam', bow: { shots: [.05], elev: -.6, turn: -.7, lead: .045, hold: .1 }, body: (K) => { K[1].p -= .35; K[2].p += .1; },
    release(c) { c._arc.pool = null; },
    dashStart(c) { // the leap goes BACK, as its record says (runtime: the aim point ahead), she keeps facing the foe
      const p = c.p, f = p.facing, D = c.e.move || 8; if (c.point) { c.point.x = p.pos.x - Math.sin(f) * D; c.point.z = p.pos.z - Math.cos(f) * D; }
      const L = c.point || X.ahead(c, -D); c._arc.pool = L;
      X.arrowTo(c, X.tip(c), add(L, { x: 0, y: X.ground(L.x, L.z, L.y) - (L.y || 0) + .05, z: 0 }), .14, { look: 'moon', arc: 1.2, trail: { color: '#40a8ff', feathers: 0, every: .03 }, stay: .9, sink: .2 });
      c._arc.trail = X.W.trail(X.B(c), () => (c.done ? null : add(c.p.pos, { x: 0, y: 1 + (c.p.lift || 0), z: 0 })), .5, { color: '#e8f0ff', every: .03, size: .07, life: .4 });
    },
    land(c, pos) { const B = X.B(c); X.W.ring(pos, { color: '#dfe8ff', r0: .3, r1: 1.6, life: 1.6, thick: 1, fill: 1, alpha: .4, grow: 'hold', cast: c }); X.W.ring(pos, { color: '#ffffff', r0: .3, r1: 1.7, life: .5, thick: .08, cast: c });
      for (let i = 0; i < 6; i++) X.W.mote(B, add(pos, { x: (R1() - .5) * 1.2, y: .1, z: (R1() - .5) * 1.2 }), { color: '#e8f0ff', size: .05, life: 1.2, v: [0, .6, 0], drag: .5, hot: .6 }); },
    sfx: { draw: (A, t) => swish(A, t, { d: .25, f0: 300, f1: 1600, v: .3 }), loose: (A, t) => twang(A, t, { f: 230, v: .3 }), hit: () => {}, end: (A, t) => { chime(A, t - .3, [88, 93], { v: .15 }); A.nz(t, { type: 'highpass', fc: [[0, 3000], [.5, 6000]], a: .2, d: .3, v: .05 }); } } }),

  // ======================================================================== JOB 4 · Eye of Apollo: sunlight gold-white, lightning, beams
  arc4_ray: (X, r, e) => ({ hue: '#ffbe00', look: 'sun', bow: { shots: [r.animation_spec.hit_frame_s], hold: lastTick(e) - r.animation_spec.hit_frame_s + .15 }, body: (K) => { for (const k of K) { k.c += .06; k.f += .05; } },
    draw: { colors: ['#ffbe00', '#ffffff'], rate: 22, sparkle: true },
    release(c) { const f = c.origin.f, Rr = c.e.range || 18, life = lastTick(e) - c.t + .2;
      const A = () => X.tip(c), Bp = () => { const T = X.target(c, Rr + 2); return T ? chest(T) : { x: c.origin.x + Math.sin(f) * Rr, y: c.p.pos.y + 1.3, z: c.origin.z + Math.cos(f) * Rr }; };
      X.arrowTo(c, A(), Bp(), .08, { look: 'sun', scale: 1.2, trail: { color: '#ffbe00', feathers: 0, every: .02, width: .5 }, stay: .3 }); // (the ray rides a loosed sun arrow)
      X.beam(c, A, Bp, life, { n: 12, width: .2, color: '#ffb000', alpha: .9, grow: (k) => .7 + k * .9, motes: ['#ffffff', '#ffc020'], rate: 26 }); // (pass 2b: a sun ray as broad as a spear)
      X.beam(c, A, Bp, life, { n: 8, width: .07, color: '#ffffff', alpha: .95, rate: 0 }); },
    impact(c, h, ctr, foes, i) { for (const f of foes) { X.W.glow(X.B(c), chest(f), '#fff0b0', .4 + i * .08, .14, 1); if (i === 0) statusFx(X, c, f, 'burn', 3); } },
    sfx: { draw: (A, t) => hum(A, t, { f: 262, d: 1.2, v: .07 }), loose: (A, t) => { twang(A, t, { f: 196, v: .4 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 500], [1.4, 1800]], a: .1, h: 1, d: .4, v: .16, am: [23, .3] }); }, hit: (A, t, o) => sizzle(A, t, { d: .15, v: .05 + (o.n | 0) * .01 }), end: (A, t) => tick(A, t, { n: 3, f: 2400, gap: .1, v: .04 }) } }),
  arc4_lightning: (X) => ({ hue: '#30d8ff', look: 'bolt', bow: { shots: 'hits', volley: true }, draw: { colors: ['#30d8ff', '#ffffff'], rate: 14 },
    shot: { look: 'bolt', visible: (i) => i === 0, trail: (i) => (i === 0 ? { color: '#cfe8ff', feathers: 4, every: .03 } : false),
      hit: (c, P, d, f, i) => { if (i === 0) { X.hitFx(c, P, d, ['#30d8ff', '#ffffff'], { sparks: 3, feathers: 0, ring: .4 }); return; } X.bolt(c, add(P, { x: (R1() - .5) * 2, y: 7, z: (R1() - .5) * 2 }), P, { n: 8, jag: .9, size: .07, life: .22, flash: 1.2 }); X.W.ring({ x: f.pos.x, y: f.pos.y, z: f.pos.z }, { color: '#cfe8ff', r0: .2, r1: 1.6, life: .3, thick: .1, cast: c }); statusFx(X, c, f, 'shock', 5); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .2, f: 700, v: .1 }), loose: (A, t) => twang(A, t, { f: 214, v: .42 }), hit: (A, t, o) => ((o.n | 0) ? crack(A, t, { v: .6 }) : thock(A, t, { f: 200, v: .4, metal: 2400 })), end: (A, t) => crackle(A, t, { d: .5, dens: 40, v: .12 }) } }),
  arc4_rift: (X) => ({ hue: '#d040ff', look: 'rift', bow: { shots: 'hits' }, body: (K) => { for (const k of K) { k.c += .06; k.k += .08; } }, draw: { colors: ['#d040ff'], rate: 12 },
    shot: { look: 'rift', trail: { color: '#d040ff', feathers: 3, every: .03, flake: '#d8c8f0' },
      hit: (c, P, d, f) => { X.hitFx(c, P, d, ['#d040ff', '#ffffff'], { sparks: 4, feathers: 0, ring: .5 });
        const p = c.p, toHer = { x: p.pos.x - f.pos.x, z: p.pos.z - f.pos.z }, L = Math.hypot(toHer.x, toHer.z) || 1, Q = { x: f.pos.x + toHer.x / L * 2.2, y: P.y, z: f.pos.z + toHer.z / L * 2.2 }; // (the pull drags it toward her: the rift opens where it is dragged)
        X.W.ring(Q, { color: '#2a1438', r0: .1, r1: .8, life: .9, thick: 1, fill: 1, normal: true, alpha: .8, up: [toHer.x / L, 0, toHer.z / L], abs: true, y: Q.y, grow: (k) => (k < .7 ? ease(k / .3) : 1 - ease((k - .7) / .3)), fadeOut: .1, cast: c });
        X.W.ring(Q, { color: '#c8a0ff', r0: .1, r1: .95, life: .9, thick: .15, up: [toHer.x / L, 0, toHer.z / L], abs: true, y: Q.y, grow: (k) => (k < .7 ? ease(k / .3) : 1 - ease((k - .7) / .3)), fadeOut: .1, spin: 5, dash: 7, duty: .7, cast: c });
        X.W.streak(X.B(c), P, Q, { n: 5, color: '#c8a0ff', size: .03, life: .4, alpha: .7 }); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .26, f: 440, v: .13 }), loose: (A, t) => twang(A, t, { f: 156, v: .45 }), hit: (A, t) => { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 2600], [.3, 300]], a: .01, d: .3, v: .3 }); swish(A, t + .05, { d: .3, f0: 1400, f1: 400, v: .2 }); }, end: (A, t) => A.tone(t, { fc: [[0, 300], [.2, 80]], a: .01, d: .2, v: .1 }) } }),
  arc4_sunvolley: (X) => ({ hue: '#ff9a00', look: 'sun', bow: { shots: 'hits', volley: true, charge: true, fan: 5 }, body: (K) => { K[0].c += .1; K[1].c += .14; },
    draw: { colors: ['#ff9a00', '#ffd860', '#ffffff'], rate: 26, sparkle: true },
    shot: { look: 'sun', curve: (i) => ({ side: [0, -2.4, 2.4, -1.3, 1.3][i % 5], up: [1.6, .5, .5, 1.1, 1.1][i % 5] }), trail: { color: '#ff9a00', feathers: 3, every: .03 },
      hit: (c, P, d, f, i) => { X.hitFx(c, P, d, ['#ff9a00', '#ffffff'], { sparks: 3, feathers: 0, ring: .35 }); if (i === 4) { X.W.glow(X.B(c), P, '#ffe8a0', 1.6, .35, 1); X.W.ring(P, { color: '#fff0b0', r0: .2, r1: 2, life: .4, thick: .08, up: [d.x, 0, d.z], y: P.y, abs: true, cast: c }); } } },
    sfx: { draw: (A, t) => { creak(A, t, { d: .7, f: 420, v: .17 }); hum(A, t + .1, { f: 330, d: .7, v: .05 }); }, loose: (A, t) => { twang(A, t, { f: 150, v: .6, thrum: 1 }); for (let i = 0; i < 5; i++) whistle(A, t + .03 + i * .04, { d: .3, f0: 1800 + i * 200, f1: 2600, v: .05, pan: (i - 2) * .3 }); }, hit: (A, t, o) => ((o.n | 0) === 4 ? (thock(A, t, { v: .5 }), A.nz(t, { type: 'highpass', f: 2000, a: .005, d: .3, v: .2 })) : thock(A, t, { f: 220, v: .25 })), end: () => {} } }),
  arc4_brand: (X) => ({ hue: '#ff6a00', look: 'sun', bow: { shots: 'hits' }, body: (K) => { for (const k of K) k.y *= .6; }, draw: { colors: ['#ff6a00'], rate: 10 },
    shot: { look: 'sun', scale: .9, trail: { color: '#ff6a00', feathers: 3, every: .03 },
      hit: (c, P, d, f) => { X.hitFx(c, P, d, ['#ff6a00', '#ffffff'], { sparks: 4, feathers: 0 });
        X.W.ring(P, { color: '#ffd860', r0: .5, r1: .3, life: 6, thick: .3, dash: 8, duty: .5, spin: 1.5, up: [d.x, 0, d.z], at: () => (alive(f) ? chest(f) : null), abs: true, y: 0, alpha: .8, grow: 'hold', cast: c });
        X.onFoe(c, f, 6, (Q, t) => { if ((t | 0) !== ((t - .02) | 0)) { X.W.glow(X.B(c), Q, '#ffd860', .45, .18, 1); X.W.burst(X.B(c), Q, 3, { colors: ['#ffb060', '#ffd860'], speed: 1.5, up: .6, life: .4, size: .04 }); } }); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .15, f: 760, v: .09 }), loose: (A, t) => twang(A, t, { f: 246, v: .38, d: .2 }), hit: (A, t) => { sizzle(A, t, { d: .5, v: .1 }); thock(A, t, { f: 200, v: .3 }); }, end: () => {} } }),
  arc4_plague: (X, r) => ({ hue: '#7ad020', look: 'plague', bow: { shots: [Math.max(.07, r.animation_spec.hit_frame_s - .22)], elev: .7 }, body: (K) => { for (const k of K) k.p -= .06; }, draw: { colors: ['#7ad020'], rate: 10 },
    release(c) { const P = c.point || X.ahead(c, 8), top = add(P, { x: 0, y: 3, z: 0 }); X.arrowTo(c, X.tip(c), top, .22, { look: 'plague', arc: 1.2, trail: { color: '#7ad020', feathers: 0, every: .03 }, stay: 0, onLand: (Q) => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + c.p.facing; X.arrowTo(c, Q, { x: P.x + Math.sin(a) * 1.4, y: X.ground(P.x, P.z, P.y) + .2, z: P.z + Math.cos(a) * 1.4 }, .14, { look: 'plague', scale: .8, trail: { color: '#7ad020', feathers: 0, every: .03 }, stay: .4, sink: .2 }); } } }); },
    zone(c, ctr, life) { X.haze(c, ctr, c.e.radius || 4, life, { colors: ['#b8c860', '#d0d870', '#8a9a48'], size: 1, alpha: .2, rate: 6 }); X.W.ring(ctr, { color: '#c8d870', r0: 1, r1: c.e.radius || 4, life, thick: .04, alpha: .4, grow: 'hold', cast: c }); },
    impact(c, h, ctr, foes) { for (const f of foes.slice(0, 4)) statusFx(X, c, f, 'poison', 5); },
    sfx: { draw: (A, t) => creak(A, t, { d: .2, f: 480, v: .1 }), loose: (A, t) => { twang(A, t, { f: 170, v: .4 }); whistle(A, t + .05, { d: .25, f0: 1200, f1: 2600, v: .08 }); }, hit: (A, t) => { sizzle(A, t, { d: 1.2, f: 1800, am: 7, v: .1 }); }, end: () => {} } }),
  arc4_laurel: (X, r) => ({ hue: '#3cc040', look: 'laurel', bow: { shots: [Math.max(.07, r.animation_spec.hit_frame_s - .06)], elev: 1.35 }, body: (K) => { for (const k of K) { k.p -= .1; k.hd -= .15; } }, draw: { colors: ['#3cc040', '#fff2c0'], rate: 14 },
    release(c) { const T = X.tip(c); X.arrowTo(c, T, add(T, { x: 0, y: 3.6, z: 0 }), .2, { look: 'laurel', trail: { color: '#3cc040', feathers: 0, every: .03 }, stay: 0, onLand: (P) => { X.W.glow(X.B(c), P, '#fff2c0', 1, .3, 1); const B = X.B(c); for (let i = 0; i < 12; i++) X.W.mote(B, P, { add: false, color: i % 3 ? '#9ac858' : '#e8d870', size: .07, size1: .06, life: 1.8, v: [(R1() - .5) * 3, R1() * 1.5, (R1() - .5) * 3], drag: 2.4, grav: -1.2, hot: 0, flutter: 1, alpha: .95 }); } }); },
    buff(c) { X.W.ring(add(c.p.pos, { x: 0, y: 0, z: 0 }), { color: '#e8ff9a', r0: .5, r1: c.e.radius || 12, life: .6, thick: .03, alpha: .5, cast: c }); },
    sfx: { draw: (A, t) => chime(A, t, [79, 83], { gap: .1, v: .12 }), loose: (A, t) => { twang(A, t, { f: 220, v: .35 }); chime(A, t + .2, [86, 90, 95], { gap: .05, v: .16 }); }, hit: () => {}, end: (A, t) => A.crinkle(t, .7, .06, 3200, 1.5) } }),
  arc4_sunflare: (X, r) => ({ hue: '#ffe000', look: 'sun', bow: { shots: [Math.max(.06, r.animation_spec.hit_frame_s - .18)], elev: .85 }, body: (K) => { K[3].hd += .2; K[3].p += .06; }, draw: { colors: ['#ffe000', '#fff0b0'], rate: 14 },
    release(c) { const P = c.point || X.ahead(c, 8); X.arrowTo(c, X.tip(c), add(P, { x: 0, y: 3.2, z: 0 }), .18, { look: 'sun', arc: .8, trail: { color: '#ffe000', feathers: 0, every: .025 }, stay: 0 }); },
    impact(c, h, ctr, foes) { const B = X.B(c), S = add(ctr, { x: 0, y: X.ground(ctr.x, ctr.z, ctr.y) - (ctr.y || 0) + 3.2, z: 0 });
      X.W.glow(B, S, '#ffffff', 2.6, .45, 1); X.W.glow(B, S, '#fff0b0', 4, .7, .4);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; X.W.mote(B, S, { color: '#fff6d0', size: .05, sv: [Math.sin(a) * .9, Math.cos(a) * .9, Math.sin(a + 1) * .4], life: .5, hot: .8, drag: 0, fn: (p, dt, k) => { p.x = S.x + Math.sin(a) * (1 + k * 1.8); p.y = S.y + Math.cos(a) * (1 + k * 1.8); p.z = S.z; } }); }
      X.W.ring(ctr, { color: '#fff6d0', r0: .5, r1: c.e.radius || 5, life: .5, thick: .08, cast: c });
      for (const f of foes) statusFx(X, c, f, 'blind', 3); },
    sfx: { draw: (A, t) => creak(A, t, { d: .2, f: 600, v: .1 }), loose: (A, t) => twang(A, t, { f: 210, v: .38 }), hit: (A, t) => { crack(A, t, { v: .5 }); bell(A, t + .02, { f: 3136, d: 1.4, v: .05 }); }, end: () => {} } }),
  arc4_ult: (X, r) => ({ hue: '#ff8a00', look: 'sun', bow: { shots: [r.animation_spec.hit_frame_s - .05], charge: true, elev: .05, hold: .4, lead: 1.2 }, body: (K) => { for (const k of K) { k.c += .2; k.k += .12; } K[0].hd -= .25; },
    draw: { colors: ['#ff8a00', '#fff0b0', '#cfe4ff'], rate: 30, sparkle: true, wind: '#fff6dc' },
    windup(c) { // Orion behind her, a lock-on reticle closing on the foe
      const B = X.B(c), f = c.p.facing, hf = r.animation_spec.hit_frame_s, base = () => ({ x: c.p.pos.x - Math.sin(f) * 1.6, y: c.p.pos.y + 2.4, z: c.p.pos.z - Math.cos(f) * 1.6 }), rx = Math.cos(f), rz = -Math.sin(f);
      const S = [[-.9, 1.5], [.8, 1.6], [-.3, .4], [0, .3], [.3, .2], [-.8, -1], [.9, -1.1]], L = [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6]];
      const P = (i) => { const b = base(); return { x: b.x + rx * S[i][0], y: b.y + S[i][1], z: b.z + rz * S[i][0] }; };
      S.forEach((s, i) => X.W.mote(B, P(i), { color: '#ffffff', size: .12, size1: .12, life: hf + 1.2, hold: .35, hot: 1, fadeIn: .25, fn: (p) => { const Q = P(i); p.x = Q.x; p.y = Q.y; p.z = Q.z; p.a = (.6 + .4 * Math.sin(p.t * 6 + i)) * (p.t > hf + .3 + i * .1 ? 0 : 1); } }));
      L.forEach(([a, b2], j) => X.W.streak(B, P(a), P(b2), { n: 1, color: '#cfe4ff', size: .02, life: hf + .9, alpha: .45, hold: .3, fadeIn: .4, fn: (p) => { const A2 = P(a), B2 = P(b2); p.x = (A2.x + B2.x) / 2; p.y = (A2.y + B2.y) / 2; p.z = (A2.z + B2.z) / 2; p.sx = (B2.x - A2.x) / 2; p.sy = (B2.y - A2.y) / 2; p.sz = (B2.z - A2.z) / 2; } }));
      const t = X.target(c, 28); if (t) X.W.ring(chest(t), { color: '#fff0b0', r0: 2, r1: .4, life: hf, thick: .1, dash: 4, duty: .6, spin: 2, up: [Math.sin(f), 0, Math.cos(f)], at: () => (alive(t) ? chest(t) : null), abs: true, y: 0, grow: (k) => ease(k), fadeOut: .05, cast: c, order: 30 });
    },
    release(c) { const f = c.origin.f, Rr = c.e.range || 26, T = X.tip(c), t = X.target(c, Rr + 2), to = t ? chest(t) : { x: c.origin.x + Math.sin(f) * Rr, y: T.y, z: c.origin.z + Math.cos(f) * Rr };
      X.arrowTo(c, T, to, .12, { look: 'sun', scale: 3, trail: { color: '#ff8a00', feathers: 20, every: .008, size: .14, life: .5 }, stay: .5, sink: .5, onLand: (P) => { X.hitFx(c, P, X.fwd(c), ['#ff8a00', '#fff0b0'], { sparks: 14, feathers: 6, ring: 1.6, scale: 2, crit: true }); X.W.ring(P, { color: '#fff0b0', r0: .5, r1: 4, life: .6, thick: .05, cast: c }); g().shake?.(.25); } });
      X.W.streak(X.B(c), T, to, { n: 16, color: '#fff6dc', size: .05, life: .45, alpha: .6 }); },
    impact(c, h, ctr, foes) { for (const f of foes) statusFx(X, c, f, 'break'); },
    sfx: { draw: (A, t) => { choir(A, t, [62, 69, 74], { a: 1.2, h: .4, d: .6, v: .1 }); creak(A, t + .3, { d: 1.2, f: 360, v: .16 }); }, loose: (A, t) => { twang(A, t, { f: 98, v: .8, thrum: 1, d: .6 }); A.nz(t, { type: 'bandpass', q: 1, fc: [[0, 400], [.15, 3000]], a: .01, d: .2, v: .4 }); }, hit: (A, t) => { crack(A, t, { v: .9 }); rumble(A, t, { d: 1.2, v: .9 }); }, end: (A, t) => chime(A, t, [93, 88, 86, 81, 79, 76, 74], { gap: .12, v: .1, fall: .1 }) } }),
  arc4_mob: (X) => ({ hue: '#30d8ff', look: 'bolt', base: 'dash', bow: { shots: [.04], turn: -.5, lead: .035, hold: .08 }, body: (K) => { for (const k of K) { k.p += .15; k.c += .1; } },
    release(c) { const T = X.tip(c); X.arrowTo(c, T, X.ahead(c, 10.5, 1.1), .09, { look: 'bolt', trail: { color: '#30d8ff', feathers: 0, every: .02 }, stay: .25 }); c._arc.from = { x: c.p.pos.x, y: c.p.pos.y + 1, z: c.p.pos.z }; },
    dashEnd(c, pos) { const A = c._arc.from || pos, Bp = add(pos, { x: 0, y: 1, z: 0 }); X.bolt(c, A, Bp, { n: 7, jag: 1, size: .06, life: .3, flash: 1 }); X.W.ring(pos, { color: '#dff0ff', r0: .3, r1: 1.8, life: .35, thick: .1, cast: c });
      const B = X.B(c); for (let i = 0; i < 6; i++) X.W.mote(B, Bp, { color: '#e8f4ff', size: .025, life: .9, hot: .9, fn: (p) => { if (R1() < .3) { const P = c.p.pos, a = R1() * TAU; p.x = P.x + Math.sin(a) * .3; p.y = P.y + 1.3 + R1() * .3; p.z = P.z + Math.cos(a) * .3; p.sx = (R1() - .5) * .15; p.sy = (R1() - .5) * .15; p.sz = (R1() - .5) * .15; } } }); },
    sfx: { draw: (A, t) => crackle(A, t, { d: .2, dens: 120, v: .2 }), loose: (A, t) => twang(A, t, { f: 260, v: .3 }), hit: () => {}, end: (A, t) => { crack(A, t - .15, { v: .45 }); crackle(A, t, { d: .6, dens: 30, v: .1, f: 4000 }); } } }),

  // ======================================================================== JOB 5 · Starhunter: starfield blue, white-gold, constellations
  arc5_pleiades: (X) => ({ hue: '#8a6cff', look: 'star', bow: { shots: 'hits' }, draw: { colors: STAR7, rate: 24, sparkle: true },
    windup(c) { const B = X.B(c), hf = c._arc.plan.first; STAR7.forEach((col, i) => X.W.mote(B, X.tip(c), { color: col, size: .06, size1: .06, life: hf + i * .12 + .02, hold: .05, hot: .9, fadeIn: .3, fn: (p) => { const T = X.tip(c), a = p.t * 4 + i * TAU / 7, rr = .22; p.x = T.x + Math.sin(a) * rr * Math.cos(c.p.facing); p.y = T.y + Math.cos(a) * rr; p.z = T.z - Math.sin(a) * rr * Math.sin(c.p.facing); } })); },
    shot: { look: 'star', scale: .85, curve: (i) => ({ side: Math.sin(i * 1.7) * 1.3, up: Math.cos(i * 1.7) * 1.1 }), trail: (i) => ({ color: STAR7[i % 7], feathers: 0, every: .025, size: .045 }),
      hit: (c, P, d, f, i) => { X.W.glow(X.B(c), P, STAR7[i % 7], .45, .16, 1); X.W.burst(X.B(c), P, 2, { colors: [STAR7[i % 7], '#ffffff'], speed: 2.5, life: .3, size: .035, stretch: .03 });
        if (i === 6) { X.W.glow(X.B(c), P, '#ffffff', 1.6, .4, 1); X.W.ring(P, { color: '#cfe4ff', r0: .2, r1: 2.2, life: .45, thick: .08, up: [d.x, .3, d.z], y: P.y, abs: true, cast: c }); X.W.burst(X.B(c), P, 10, { colors: STAR7, speed: 4, life: .6, size: .045, stretch: .02 }); } } },
    sfx: { draw: (A, t) => chime(A, t, [69, 72, 76, 79, 83, 86, 91], { gap: .08, v: .1, fall: 0 }), loose: (A, t) => twang(A, t, { f: 262, v: .25, d: .18 }), hit: (A, t, o) => { const n = o.n | 0; chime(A, t, [74 + [0, 2, 4, 7, 9, 12, 14][n % 7]], { v: .16 }); if (n === 6) { A.nz(t, { type: 'highpass', fc: [[0, 1500], [.4, 6000]], a: .005, d: .4, v: .2 }); bell(A, t, { f: 1760, d: 1.2, v: .07 }); } }, end: (A, t) => A.nz(t, { type: 'highpass', f: 5000, a: .1, d: .5, v: .04, am: [17, .5] }) } }),
  arc5_constellation: (X, r) => ({ peak: (r, e, plan) => plan.first + .12, hue: '#5ab0ff', look: 'star', bow: { shots: [Math.max(.08, r.animation_spec.hit_frame_s - .14)] }, draw: { colors: ['#5ab0ff', '#ffffff'], rate: 16 },
    release(c) { X.arrowTo(c, X.tip(c), X.aimPt(c, 18), .14, { look: 'star', trail: { color: '#5ab0ff', feathers: 0, every: .025 }, stay: 0 }); },
    impact(c, h, ctr, foes) {
      const B = X.B(c), all = c._arc.linked ||= [];
      for (const f of foes) if (!all.includes(f)) { all.push(f); X.W.mote(B, chest(f), { color: '#5ab0ff', size: .26, size1: .26, life: 1.1, hold: .1, hot: 1, fn: (p) => { if (!alive(f)) return false; const P = chest(f); p.x = P.x; p.y = P.y + .2; p.z = P.z; p.a = .7 + .3 * Math.sin(p.t * 14); } }); }
      if (h?.cond === 'others' || all.length > 1) {
        for (let i = 0; i < all.length - 1; i++) { const a = all[i], b = all[i + 1]; X.W.streak(B, chest(a), chest(b), { n: 2, color: '#5ab0ff', size: .07, life: 1, alpha: .9, hold: .1, fn: (p, dt, k, u) => { if (!alive(a) || !alive(b)) return false; const A2 = chest(a), B2 = chest(b), mid = { x: A2.x + (B2.x - A2.x) * u, y: A2.y + .2 + (B2.y - A2.y) * u, z: A2.z + (B2.z - A2.z) * u }; p.x = mid.x; p.y = mid.y; p.z = mid.z; p.sx = (B2.x - A2.x) / 4; p.sy = (B2.y - A2.y) / 4; p.sz = (B2.z - A2.z) / 4; } }); }
        if (!c._arc.snap) { c._arc.snap = 1; c.at(c.t + .9, null, () => { for (const f of all) if (alive(f)) { X.W.burst(B, chest(f), 5, { colors: ['#ffffff', '#cfe4ff'], speed: 3, life: .4, size: .04, stretch: .03 }); X.W.glow(B, chest(f), '#ffffff', .6, .2, 1); statusFx(X, c, f, 'stun', .5); } c._arc.sfx('end'); }); }
      }
    },
    sfx: { draw: (A, t) => creak(A, t, { d: .3, f: 640, v: .1 }), loose: (A, t) => twang(A, t, { f: 220, v: .4 }), hit: (A, t) => { chime(A, t, [88, 93, 95], { gap: .04, v: .12 }); hum(A, t + .05, { f: 880, d: .8, v: .03 }); }, end: (A, t) => shatter(A, t, { n: 8, v: .25, f: 3500 }) } }),
  arc5_sirius: (X) => ({ hue: '#40e0ff', look: 'star', bow: { shots: 'hits' }, body: (K) => { for (const k of K) { k.c += .06; k.k += .06; } }, draw: { colors: ['#40e0ff', '#ffffff'], rate: 14 },
    shot: { look: 'star', scale: 1.1, trail: { color: '#40e0ff', feathers: 6, every: .02 },
      hit: (c, P, d, f) => { X.hitFx(c, P, d, ['#40e0ff', '#ffffff'], { sparks: 6, ring: .7, crit: true });
        const next = (c.g.enemies || []).filter((e) => e !== f && alive(e) && dist(e.pos, f.pos) < 12).sort((a, b) => (b._sv2st?.mark || 0) - (a._sv2st?.mark || 0) || dist(a.pos, f.pos) - dist(b.pos, f.pos))[0];
        if (next) X.arrowTo(c, P, chest(next), .2, { look: 'star', scale: .8, arc: 1.4, trail: { color: '#40e0ff', feathers: 0, every: .02 }, stay: .2, onLand: (Q) => { X.W.glow(X.B(c), Q, '#bfe0ff', .6, .2, 1); c._arc.sfx('hit', { n: 1 }); } }); } },
    sfx: { draw: (A, t) => creak(A, t, { d: .26, f: 540, v: .12 }), loose: (A, t) => twang(A, t, { f: 196, v: .45 }), hit: (A, t, o) => { A.tone(t, { w: 'sawtooth', fc: [[0, 700], [.06, 420]], a: .002, d: .07, v: .08, filt: ['bandpass', 1200, 2] }); thock(A, t, { f: 210, v: .4 }); chime(A, t + .04, [(o.n | 0) ? 93 : 88], { v: .14 }); }, end: () => {} } }),
  arc5_clockwork: (X) => ({ hue: '#e09820', look: 'brass', bow: { shots: 'hits', volley: true }, draw: { colors: ['#e09820'], rate: 12 },
    shot: { look: 'brass', visible: (i) => true, trail: (i) => ({ color: i ? '#fff0c8' : '#ffd890', feathers: i ? 0 : 4, every: .03, alpha: i ? .5 : .85 }),
      hit: (c, P, d, f, i) => { X.hitFx(c, P, d, ['#e09820', '#ffffff'], { sparks: 3, feathers: 0, ring: .45 });
        if (i === 0) for (const [s, rr] of [[2.4, .7], [-1.8, .5]]) X.W.ring(P, { color: '#ffd890', r0: rr, r1: rr, life: .9, thick: .22, dash: 10, duty: .55, spin: s, up: [d.x, 0, d.z], at: () => (alive(f) ? chest(f) : null), abs: true, y: 0, alpha: .75, grow: () => 1, cast: c });
        if (i > 0) X.W.burst(X.B(c), P, 3, { colors: ['#fff0c8'], dir: [-d.x, 0, -d.z], spread: .2, speed: 4, life: .25, size: .03, stretch: .06 }); } },
    sfx: { draw: (A, t) => tick(A, t, { n: 4, f: 2600, gap: .1, v: .05 }), loose: (A, t) => twang(A, t, { f: 232, v: .4 }), hit: (A, t, o) => { thock(A, t, { f: 190, v: .4, metal: 2200 }); if (o.n | 0) A.nz(t - .08, { type: 'bandpass', q: 3, fc: [[0, 3200], [.08, 900]], a: .06, d: .02, v: .12 }); }, end: (A, t) => bell(A, t, { f: 1318, d: .9, v: .07 }) } }),
  arc5_meteor: (X, r) => ({ peak: (r) => r.animation_spec.hit_frame_s - .01, hue: '#ff5a20', look: 'star', bow: { shots: [Math.max(.06, r.animation_spec.hit_frame_s - .3)], elev: 1.45 }, body: (K) => { for (const k of K) { k.p -= .14; k.hd -= .2; } }, draw: { colors: ['#ff5a20', '#ffffff'], rate: 14 },
    release(c) { const T = X.tip(c); X.arrowTo(c, T, add(T, { x: 0, y: 6, z: 0 }), .2, { look: 'star', trail: { color: '#ff5a20', feathers: 0, every: .02 }, stay: 0 });
      const P = c.point || X.ahead(c, 8), y0 = X.ground(P.x, P.z, c.p.pos.y), from = { x: P.x + Math.sin(c.p.facing) * 2, y: y0 + 11, z: P.z + Math.cos(c.p.facing) * 2 }, T2 = r.animation_spec.hit_frame_s - c.t;
      const B = X.B(c); const hd = X.W.mote(B, from, { color: '#ff7a30', size: .75, size1: .55, life: T2, hot: 1, fadeIn: .1, hold: .02, fn: (p, dt, k) => { p.x = from.x + (P.x - from.x) * k; p.y = from.y + (y0 + .3 - from.y) * k; p.z = from.z + (P.z - from.z) * k; } });
      if (hd) X.W.ribbon(() => (hd.t < hd.life - .02 ? hd : null), { color: '#ff5a20', width: .9, len: .35, hot: .7, dur: T2 + .6, cast: c }); c._arc.star = { from, P, y0, T2, t0: c.t }; // (pass 2b: a burning tail behind the falling star)
      X.W.ent(T2, (e, k) => { const S = c._arc.star, x = S.from.x + (S.P.x - S.from.x) * k, y = S.from.y + (S.y0 + .3 - S.from.y) * k, z = S.from.z + (S.P.z - S.from.z) * k; X.W.mote(B, { x, y, z }, { color: R1() < .5 ? '#ff9a50' : '#ffe0b0', size: .16, size1: .02, life: .3, hot: .7, drag: 0 }); }, null, null, c); },
    telegraph(c, pt, life) { X.telegraph(c, pt, life, '#ff8a6a', c.e.radius || 1.5); },
    impact(c, h, ctr) { const B = X.B(c), P = { x: ctr.x, y: X.ground(ctr.x, ctr.z, ctr.y), z: ctr.z };
      X.W.glow(B, add(P, { x: 0, y: .4, z: 0 }), '#ffd0a0', 1.8, .3, 1); X.W.ring(P, { color: '#ffb070', r0: .3, r1: 2.4, life: .5, thick: .12, cast: c });
      X.W.ring(P, { color: '#3a2418', r0: .8, r1: 1, life: 2, thick: 1, fill: 1, normal: true, alpha: .4, grow: 'hold', cast: c });
      X.W.burst(B, add(P, { x: 0, y: .3, z: 0 }), 10, { colors: ['#ff9a50', '#ffd0a0', '#ffffff'], speed: 4.5, up: .9, life: .8, size: .05, grav: 9, drag: .8, stretch: .02 }); g().shake?.(.12); },
    sfx: { draw: (A, t) => creak(A, t, { d: .25, f: 600, v: .1 }), loose: (A, t) => { twang(A, t, { f: 230, v: .38 }); whistle(A, t + .1, { d: .5, f0: 3200, f1: 900, v: .12, q: 4 }); }, hit: (A, t) => { thud(A, t, { f: 90, v: .7 }); rumble(A, t, { d: .5, v: .5 }); }, end: (A, t) => sizzle(A, t, { d: .6, v: .07 }) } }),
  arc5_primordial: (X, r) => ({ hue: '#c050ff', look: 'star', bow: { shots: 'hits', charge: true, hold: .3 }, body: (K) => { K[0].c += .18; K[1].c += .24; K[1].f += .1; K[2].p -= .2; K[3].p -= .1; K[3].k += .2; },
    draw: { colors: ['#c050ff', '#fff2c8'], rate: 30, wind: '#ffffff', sparkle: true },
    windup(c) { const B = X.B(c), hf = r.animation_spec.hit_frame_s; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; X.W.mote(B, c.p.pos, { add: false, color: '#141828', size: 1.1, size1: 1.4, life: hf + .3, hold: .25, fadeIn: .5, hot: 0, alpha: .28, fn: (p) => { const P = c.p.pos; p.x = P.x + Math.sin(a + p.t * .3) * 2.2; p.y = P.y + 1.4 + Math.cos(a * 2) * .5; p.z = P.z + Math.cos(a + p.t * .3) * 2.2; } }); } },
    release(c) { recoil(X, c, 1.4, .25); },
    shot: { look: 'star', scale: 1.5, trail: { color: '#c050ff', feathers: 10, every: .012, size: .1, life: .45 },
      hit: (c, P, d, f) => { X.hitFx(c, P, d, ['#c050ff', '#fff2c8'], { sparks: 12, feathers: 4, ring: 1.4, scale: 1.8, crit: true }); X.W.ring(P, { color: '#ffffff', r0: .3, r1: 3.4, life: .55, thick: .05, up: [d.x, 0, d.z], y: P.y, abs: true, cast: c }); X.W.ring(f.pos, { color: '#fff2c8', r0: .4, r1: 3, life: .5, thick: .08, cast: c }); statusFx(X, c, f, 'break'); g().shake?.(.2); } },
    sfx: { draw: (A, t) => { rumble(A, t, { d: 1, f: 200, v: .4 }); choir(A, t + .2, [50, 57], { a: .6, h: .2, d: .5, v: .08 }); creak(A, t, { d: .8, f: 340, v: .16 }); }, loose: (A, t) => { twang(A, t, { f: 110, v: .8, thrum: 1, d: .6 }); crack(A, t + .01, { v: .5 }); }, hit: (A, t) => { thock(A, t, { f: 110, v: .7 }); rumble(A, t, { d: 1, v: .8 }); }, end: (A, t) => rumble(A, t, { d: .8, f: 160, v: .3 }) } }),
  arc5_starmark: (X, r) => ({ peak: (r, e, plan) => plan.first + .1, hue: '#ff60c0', look: 'star', bow: { shots: [Math.max(.07, r.animation_spec.hit_frame_s - .12)], elev: .1 }, body: (K) => { K[0].hd -= .2; }, draw: { colors: ['#ff60c0'], rate: 12 },
    release(c) { X.arrowTo(c, X.tip(c), X.aimPt(c, 24), .12, { look: 'star', arc: .4, trail: { color: '#ff60c0', feathers: 0, every: .025 }, stay: 0 }); },
    impact(c, h, ctr, foes) { const B = X.B(c), f = foes[0] || X.target(c, 26); if (!f) return;
      for (let i = 0; i < 6; i++) X.W.mote(B, chest(f), { color: i % 2 ? '#ffffff' : '#ff60c0', size: .13, size1: .13, life: 10, hold: .08, hot: 1, fadeIn: .15, fn: (p) => { if (!alive(f)) return false; const P = chest(f), a = p.t * .9 + i * TAU / 6, rr = .9; p.x = P.x + Math.sin(a) * rr; p.y = P.y + .15 + Math.sin(p.t * 2 + i) * .08; p.z = P.z + Math.cos(a) * rr; p.a = .65 + .35 * Math.sin(p.t * 5 + i * 2); } });
      X.W.ring(chest(f), { color: '#ff60c0', r0: .3, r1: .9, life: 10, thick: .08, alpha: .75, at: () => (alive(f) ? chest(f) : null), abs: true, y: .15, grow: 'hold', cast: c }); },
    sfx: { draw: (A, t) => chime(A, t, [86], { v: .12 }), loose: (A, t) => twang(A, t, { f: 240, v: .3 }), hit: (A, t) => chime(A, t, [93, 98, 100, 105], { gap: .05, v: .1 }), end: (A, t) => chime(A, t, [98], { v: .06 }) } }),
  arc5_icarus: (X, r) => ({ peak: 1.4, hue: '#ffb000', look: 'sun', bow: { shots: [Math.max(.07, r.animation_spec.hit_frame_s - .06)], elev: -1 }, body: (K) => { K[1].j += .3; K[2].j += .45; K[3].j += .4; },
    release(c) { const T = X.tip(c), P = X.ahead(c, .6, 0); X.arrowTo(c, T, P, .07, { look: 'sun', trail: { color: '#ffb000', feathers: 0, every: .03 }, stay: .4, onLand: (Q) => { X.W.ring(Q, { color: '#ffffff', r0: .2, r1: 2.2, life: .4, thick: .1, cast: c }); X.W.feathers(X.B(c), add(Q, { x: 0, y: .3, z: 0 }), 4, { speed: 2, life: 1.2 }); } }); },
    buff(c) { const d = c.rec.duration || 6; X.wings(c, d, { n: 7, size: .3, span: 1.2, flap: .3, beat: 6, lift: 1.1, sweep: .3, y: 1.05, outline: true, alpha: 1, colors: ['#ffffff', '#ffd070'] }); hover(X, c, d, 1.8); for (const sd of [-1, 1]) X.W.ribbon((t0 => () => { const p = c.p, f = p.facing, T = (c.g.time || 0) - t0; if (T > d) return null; const fl = Math.sin(T * 6) * .45, rx = Math.cos(f) * sd, rz = -Math.sin(f) * sd; return { x: p.pos.x + rx * 1.1 - Math.sin(f) * .35, y: p.pos.y + 2.5 + (p.fxLift || 0) + fl, z: p.pos.z + rz * 1.1 - Math.cos(f) * .35 }; })(c.g.time || 0), { color: '#ffb020', width: .42, len: .6, hot: .7, dur: d + .5, cast: c }); // (pass 2b: broad wax wings swept back, the beating tips leaving gold arcs, readable from any side; she rises high enough to read as flying)
      let acc = 0; X.W.ent(d, (e, k, dt) => { acc += dt; if (acc > .5) { acc = 0; X.W.feathers(X.B(c), add(c.p.pos, { x: 0, y: 1.6 + (c.p.fxLift || 0), z: 0 }), 1, { speed: .5, life: 1.6, fall: .6 }); } }, null, null, null); },
    sfx: { draw: (A, t) => A.crinkle(t, .3, .1, 900, 1.2, .02, .05), loose: (A, t) => { twang(A, t, { f: 200, v: .3 }); swish(A, t + .05, { d: .4, f0: 300, f1: 900, v: .3 }); }, hit: () => {}, end: (A, t) => { for (let i = 0; i < 4; i++) swish(A, t + i * .3, { d: .2, f0: 200, f1: 600, v: .12 }); } } }),
  arc5_ult: (X, r) => ({ hue: '#ff9a30', look: 'sun', bow: { shots: [Math.max(.1, r.animation_spec.hit_frame_s - .1)], elev: 1.3, hold: .3 }, body: (K) => { for (const k of K) { k.p -= .12; k.hd -= .2; } },
    draw: { colors: ['#ff9a30', '#cfe4ff', '#ffffff'], rate: 26, sparkle: true },
    release(c) { const T = X.tip(c); X.arrowTo(c, T, add(T, { x: 0, y: 2.5, z: 0 }), .1, { look: 'sun', trail: { color: '#ff9a30', feathers: 0, every: .02 }, stay: 0 }); },
    impact(c, h, ctr) { const B = X.B(c), P = c.p.pos;
      X.W.ring(P, { color: '#ff9a30', r0: .5, r1: c.e.radius || 6, life: .8, thick: .12, spin: 2, dash: 12, duty: .8, cast: c });
      X.W.ring(P, { color: '#5a8cff', r0: .4, r1: (c.e.radius || 6) * .8, life: .9, thick: .12, spin: -2, dash: 12, duty: .8, cast: c });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, from = add(P, { x: Math.sin(a) * .6, y: 1.3, z: Math.cos(a) * .6 }); X.arrowTo(c, from, add(P, { x: Math.sin(a) * (c.e.radius || 6), y: 1, z: Math.cos(a) * (c.e.radius || 6) }), .18, { look: i % 2 ? 'moon' : 'sun', scale: 1.1, trail: { color: i % 2 ? '#5a8cff' : '#ff9a30', feathers: 0, every: .03, width: .45 }, stay: 0 }); } },
    buff(c) { const d = Math.min(10, c.rec.duration || 10), B = X.B(c);
      for (const [col, side, ph] of [['#ffe08a', 1, 0], ['#dfe8ff', -1, Math.PI]]) {
        X.W.mote(B, c.p.pos, { color: col === '#ffe08a' ? '#ffa030' : '#5a8cff', size: .45, size1: .45, life: d, hold: .1, hot: .9, fadeIn: .1, fn: (p) => { const P = c.p.pos, f = c.p.facing, a = p.t * 1.6 + ph; p.x = P.x + Math.cos(f) * side * .75 - Math.sin(f) * .3 + Math.sin(a) * .08; p.y = P.y + 2.15 + (c.p.fxLift || 0) + Math.cos(a) * .08; p.z = P.z - Math.sin(f) * side * .75 - Math.cos(f) * .3; } });
        X.W.mote(B, c.p.pos, { color: col, size: .65, size1: .65, life: d, hold: .1, hot: 0, alpha: .3, fadeIn: .1, fn: (p) => { const P = c.p.pos, f = c.p.facing; p.x = P.x + Math.cos(f) * side * .75 - Math.sin(f) * .3; p.y = P.y + 2.15 + (c.p.fxLift || 0); p.z = P.z - Math.sin(f) * side * .75 - Math.cos(f) * .3; } });
      }
      twin(X, c); let acc = 0; X.W.ent(d, (e, k, dt) => { acc += dt; if (acc > .3 && c.p.rig && c.g.skillCore?.kit) { acc = 0; twin(X, c); } }, null, null, null); }, // (pass 2b: the twins from the first moment, renewed often)
    sfx: { draw: (A, t) => { choir(A, t, [64, 71, 76], { a: .4, h: .3, d: .6, v: .1 }); choir(A, t + .1, [67, 74, 79], { a: .4, h: .3, d: .6, v: .06 }); }, loose: (A, t) => { twang(A, t, { f: 196, v: .5 }); twang(A, t + .02, { f: 294, v: .35 }); }, hit: (A, t) => { chime(A, t, [76, 83, 88, 95], { gap: .04, v: .14 }); rumble(A, t, { d: .5, v: .3 }); }, end: (A, t) => chime(A, t, [88, 83, 76], { gap: .1, v: .12 }) } }),
  arc5_mob: (X) => ({ hue: '#2ad0ff', look: 'sky', base: 'dash', bow: { shots: [.05], turn: -.5, lead: .045, hold: .1 }, body: (K) => { for (const k of K) { k.p += .22; k.c += .08; } },
    release(c) { X.arrowTo(c, X.tip(c), X.ahead(c, 16.5, 1.2), .16, { look: 'sky', trail: { color: '#2ad0ff', feathers: 6, every: .025 }, stay: .25 }); },
    dashStart(c) { X.wings(c, .7, { n: 5, add: true, colors: ['#e8f4ff', '#cfe4ff'], size: .07, span: 1.5, flap: .1, beat: 4, alpha: .6 }); },
    dashStep(c, pos) { if (R1() < .6) { const f = c.p.facing, s = R1() < .5 ? 1 : -1; X.W.mote(X.B(c), add(pos, { x: Math.cos(f) * s * (.4 + R1()), y: 1 + R1() * .8, z: -Math.sin(f) * s * (.4 + R1()) }), { color: '#f4f8ff', size: .02, sv: [-Math.sin(f) * .5, 0, -Math.cos(f) * .5], life: .3, alpha: .6, hot: .3, drag: 0 }); } },
    dashEnd(c, pos) { X.W.ring(pos, { color: '#e8f4ff', r0: .3, r1: 2.2, life: .45, thick: .08, cast: c }); X.W.feathers(X.B(c), add(pos, { x: 0, y: 1.2, z: 0 }), 3, { speed: 1.2, life: 1 }); },
    sfx: { draw: (A, t) => swish(A, t, { d: .15, f0: 800, f1: 2400, v: .25, q: 2 }), loose: (A, t) => { twang(A, t, { f: 250, v: .3 }); wind(A, t, { d: .5, f0: 500, f1: 1600, v: .2 }); }, hit: () => {}, end: (A, t) => wind(A, t, { d: .4, f0: 1200, f1: 300, v: .2 }) } }),
};
const STAR7 = ['#8a6cff', '#5a8cff', '#40c0ff', '#b070ff', '#6a50ff', '#40e0ff', '#ffffff']; // (the seven sisters: violet to cyan, the last one white; pass 2b, deep enough for daylight)
const rnd = (a, b) => a + Math.random() * (b - a);
let G = null; const g = () => G || {}; export const bindGame = (gg) => { G = gg; };
// the entry's pulse times as shot times (a channel's ticks), each lead s before its tick
function tickShots(e, lead) { const h = e?.hits?.[0]; if (!h) return 'hit'; const out = []; for (let i = 0; i < Math.max(1, h.n | 0); i++) out.push(Math.max(.05, h.at + i * (h.every || 0) + lead)); return out; }
function lastTick(e) { const h = e?.hits?.[0]; return h ? h.at + Math.max(0, (h.n | 0) - 1) * (h.every || 0) : 1; }

// ---- the moves the generic runtime does not make (the game's collision: p.moveBy stops at walls)
// a hop: D m along her facing (negative: back) between t0 and t1, h m high at mid-air (Backstep Shot)
// her own body only: a cast replayed for another player's body (net.js, visual only) never moves it here (their page does)
const own = (c) => c.p === g().player;
const mv = (c, p, x, z) => { if (own(c) && p.moveBy) p.moveBy(x, z); };
function hop(X, c, D, t0, t1, h) {
  c.at(t0, null, () => { const p = c.p, f = p.facing, dx = Math.sin(f) * D, dz = Math.cos(f) * D, T = t1 - t0; let k0 = 0; const col = { a: c._arc.col || '#ffe6a0' }; X.motion?.(c, col, { width: 1 });
    X.W.trail(X.B(c), () => (c.done ? null : add(p.pos, { x: 0, y: .9 + (p.lift || 0), z: 0 })), T, { color: '#fff2c8', every: .035, size: .05, life: .3 });
    c.kit.add(null, T, (en, k) => { const u = ease(k), d = u - k0; k0 = u; mv(c, p, dx * d, dz * d); X.echo?.(c, col, { every: .07 }); if (own(c)) p.lift = Math.sin(Math.PI * k) * h; if (k >= .999) { if (own(c)) p.lift = 0; X.W.burst(X.B(c), add(p.pos, { x: 0, y: .1, z: 0 }), 4, { colors: ['#d8c8a8', '#efe4cc'], speed: 1.2, up: .5, life: .5, size: .1, add: false, grav: 2, alpha: .6 }); return false; } });
    c.liftOwner = true; });
}
// a strafe: D m to her left (or right, whichever side is free) between t0 and t1 (Parthian Shot)
function strafe(X, c, D, t0, t1) {
  c.at(t0, null, () => { const p = c.p, f = p.facing; let s = c._arc.side0 ?? (Math.random() < .5 ? 1 : -1); c._arc.side0 = -s; const col = { a: c._arc.col || '#f0c878' }; X.motion?.(c, col, { width: 1 });
    const rx = Math.cos(f) * s, rz = -Math.sin(f) * s, T = t1 - t0; let k0 = 0;
    c.kit.add(null, T, (en, k) => { const u = ease(k), d = u - k0; k0 = u; mv(c, p, rx * D * d, rz * D * d); X.echo?.(c, col, { every: .07 }); if (R1() < .4) X.W.burst(X.B(c), { x: p.pos.x, y: X.ground(p.pos.x, p.pos.z, p.pos.y) + .08, z: p.pos.z }, 1, { colors: ['#d8c8a8'], speed: .8, up: .4, life: .5, size: .12, add: false, alpha: .45 }); if (k >= .999) return false; }); });
}
// a recoil: slides her back D m over T s after a heavy release (Primordial Shot)
function recoil(X, c, D, T) { const p = c.p, f = p.facing; let k0 = 0; X.motion?.(c, { a: '#cfe4ff' }, { width: .8, len: .3 }); c.kit.add(null, T, (en, k) => { const u = 1 - (1 - k) ** 2, d = u - k0; k0 = u; mv(c, p, -Math.sin(f) * D * d, -Math.cos(f) * D * d); if (k >= .999) return false; }); X.W.burst(X.B(c), { x: p.pos.x, y: p.pos.y + .1, z: p.pos.z }, 4, { colors: ['#d8d0c0'], speed: 1.6, up: .4, life: .6, size: .14, add: false, alpha: .5 }); }
// a hover for d s (Icarus' Ascent): her body lifted by fxLift (the game's own visual lift), eased in and out, put back after
function hover(X, c, d, h) {
  if (!own(c)) return; // (another player's body: their page lifts it)
  const p = c.p; let mine = 0;
  X.W.ent(d, (e, k) => { if (p.dead) { if (p.fxLift === mine) p.fxLift = 0; return false; } const u = Math.min(1, e.t / .5) * (k > .9 ? (1 - k) / .1 : 1), v = h * ease(u) + Math.sin(e.t * 2.4) * .06 * u; if ((p.fxLift || 0) === mine || !p.fxLift) { p.fxLift = v; mine = v; } }, () => { if (p.fxLift === mine) p.fxLift = 0; }, null, null);
}
// a twin image beside her (The Twins' Hunt): a gold one to her right, a silver one to her left, fading
function twin(X, c) {
  const kit = c.g.skillCore?.kit, rig = c.p.rig; if (!kit?.afterimage || !rig?.root) return;
  const f = c.p.facing;
  for (const [col, s] of [['#ffa030', 1], ['#5a8cff', -1]]) { const e = kit.afterimage(rig, { color: col, op: .5, life: .55 }); if (e?.obj) { e.obj.position.x += Math.cos(f) * s * .7; e.obj.position.z -= Math.sin(f) * s * .7; } }
}
// is there a wall within 2 m beyond the foe along the shot? (Pinning Shot: the crack where it pins)
function wallNear(X, c, pos, d) { const W = c.g.world; if (!W) return null; for (let s = .4; s <= 2; s += .4) { const x = pos.x + d.x * s, z = pos.z + d.z * s; let b = false; try { b = W.realm?.blocked ? !!W.realm.blocked(x, z) : !!W.collide?.blocked?.(x, z, .05); } catch { b = false; } if (b) return { x: x - d.x * .3, y: pos.y + 1, z: z - d.z * .3 }; } return null; }

// ---- figures of light: a hound, a stag, a steed (looks.js figure: line segments in a side view, legs that gallop)
const HOUND = [[-.45, .5, .35, .55, 0, .2], [.35, .55, .55, .72, 0, .13], [.55, .72, .78, .66, 0, .1], [.55, .78, .52, .9], [-.45, .5, -.8, .7], [.3, .5, .3, .1, 1], [.22, .5, .22, .08, 2], [-.35, .5, -.35, .1, 1], [-.42, .5, -.42, .08, 2]];
const STAG = [[-.6, .95, .5, 1, 0, .3], [.5, 1, .75, 1.35, 0, .16], [.75, 1.35, 1, 1.28, 0, .12], [.72, 1.4, .6, 1.85], [.6, 1.85, .4, 2.05], [.72, 1.4, .95, 1.8], [.95, 1.8, 1.1, 2], [.4, .95, .4, .1, 1], [.3, .95, .3, .1, 2], [-.5, .95, -.5, .1, 1], [-.6, .95, -.6, .1, 2], [-.6, .95, -.75, 1.1]];
const HORSE = [[-.7, 1, .55, 1.05, 0, .32], [.55, 1.05, .85, 1.5, 0, .18], [.85, 1.5, 1.15, 1.35, 0, .14], [.6, 1.1, .45, 1.45], [-.7, 1, -1, .6], [.45, 1, .45, .1, 1], [.35, 1, .35, .1, 2], [-.55, 1, -.55, .1, 1], [-.65, 1, -.65, .1, 2]];
function hound(X, c, ctr, life, o = {}) {
  const f = c.p.facing, start = o.from || add(c.p.pos, { x: Math.cos(f) * .8, y: 0, z: -Math.sin(f) * .8 }), seed = o.seed || 0, B = X.B(c);
  const tgt = () => { const t = X.target(c, 22) || (c.g.enemies || []).filter((e) => alive(e) && dist(e.pos, ctr) < 8)[(seed % 3)] || null; return t; };
  let pos = { ...start }, yaw = f, gait = 0, lastBite = 0;
  X.figure(c, o.lite ? HOUND.filter((s, i) => i !== 3) : HOUND, life, (t, k) => {
    const T = tgt(), hx = T ? T.pos.x - c.p.pos.x : 0, hz = T ? T.pos.z - c.p.pos.z : 0, hl = Math.hypot(hx, hz) || 1, goal = T ? { x: T.pos.x - hx / hl * 1.3 + hz / hl * Math.sin(t * 1.3 + seed * 2) * .9, z: T.pos.z - hz / hl * 1.3 - hx / hl * Math.sin(t * 1.3 + seed * 2) * .9 } : { x: ctr.x + Math.sin(t * 1.4 + seed * 1.6) * 2.4, z: ctr.z + Math.cos(t * 1.4 + seed * 1.6) * 2.4 };
    const dx = goal.x - pos.x, dz = goal.z - pos.z, L = Math.hypot(dx, dz), sp = Math.min(L, 9 * .016);
    if (L > .05) { pos.x += dx / L * sp; pos.z += dz / L * sp; yaw += (((Math.atan2(dx, dz) - yaw + Math.PI * 3) % TAU) - Math.PI) * .2; }
    gait += (L > .3 ? .055 : .02);
    if (T && L < .5 && t - lastBite > .9) { lastBite = t; X.W.glow(B, chest(T), '#e8f0ff', .45, .14, 1); X.W.burst(B, chest(T), 2, { colors: ['#ffffff', '#cfe0ff'], speed: 2.2, life: .25, size: .035, stretch: .04 }); }
    return { x: pos.x, y: X.ground(pos.x, pos.z, pos.y) + Math.abs(Math.sin(gait * TAU)) * .08, z: pos.z, yaw, gait };
  }, { color: o.color || '#7ab0ff', size: .085, scale: (o.scale ?? 1) * 1.15, alpha: 1 }); // (pass 2b: a bolder, moon-blue hound with a dark edge)
  W2(X, c, () => ({ x: pos.x + Math.sin(yaw) * .7 * 1.45 * 1.15 * (o.scale ?? 1), y: X.ground(pos.x, pos.z, pos.y) + .72 * 1.45 * 1.15 * (o.scale ?? 1), z: pos.z + Math.cos(yaw) * .7 * 1.45 * 1.15 * (o.scale ?? 1) }), life);
}
function W2(X, c, at, life) { X.W.mote(X.B(c), at(), { color: '#c8f0ff', size: .09, size1: .09, life, hold: .18, hot: 1, fn: (p) => { const P = at(); p.x = P.x; p.y = P.y; p.z = P.z; } }); } // (the moon-blue eye)
function stag(X, c, ctr, life, from) {
  let pos = { ...from }; const f = c.p.facing, goal = add(ctr, { x: -Math.sin(f) * 1.6 + Math.cos(f) * 1.8, y: 0, z: -Math.cos(f) * 1.6 - Math.sin(f) * 1.8 }); let gait = 0; // (it leads the pack in and stands before the foes, beside her line)
  X.figure(c, STAG, life, (t) => { const dx = goal.x - pos.x, dz = goal.z - pos.z, L = Math.hypot(dx, dz); if (L > .1) { pos.x += dx / L * Math.min(L, .07); pos.z += dz / L * Math.min(L, .07); } gait += L > .2 ? .04 : .008; return { x: pos.x, y: X.ground(pos.x, pos.z, pos.y) + Math.abs(Math.sin(gait * TAU)) * .1, z: pos.z, yaw: f, gait }; }, { color: '#ffffff', size: .095, scale: 1.3, alpha: 1 }); // (pass 2b: the white stag, big, with a dark edge, above the hounds)
}
function steed(X, c, life, o = {}) {
  X.figure(c, HORSE, life, () => { const p = c.p, f = p.facing; return { x: p.pos.x - Math.sin(f) * .1 + (o.under ? 0 : Math.cos(f) * 1.1), y: p.pos.y + (o.under ? -.45 : 0) + (p.lift || 0), z: p.pos.z - Math.cos(f) * .1 - (o.under ? 0 : Math.sin(f) * 1.1), yaw: f, gait: c.t * 3.2 }; }, { color: o.color || '#50e0c0', size: .08, scale: (o.scale ?? 1) * 1.1, alpha: o.alpha ?? .95 }); // (pass 2b: a spectral teal steed)
}
