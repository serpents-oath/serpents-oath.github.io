// SKILLS V4, batch 1: warrior jobs 1-3 (Roy 15.11, docs/skills-rework.md "Skills v4"; the pattern is ref.js). Each skill its own
// pose (or its own way of a shared pose: e.pv, posevar.js), its own look from the kit (skillkit.js, owned by the cast) and its
// own sounds. Review section 4 (too alike): Anvil Verdict and Hammerfall share "a heavy blow that cracks the ground" with b02's
// Crater Maker and Worldsplitter. Here they part: Anvil Verdict is ONE foe in front, an iron anvil dropped from the sky onto
// it and a straight fissure under it (a stun); Hammerfall is a LEAP onto a point, a ring of force where she lands and a wider
// second ring of dust (an area, light foes thrown up).
//   SKL-002 Shield Knell (CONTROL)    SKL-004 Copper Arc (STRIKE)      SKL-005 Bastion Skin (BUFF)     SKL-007 Twin Tempo (STRIKE)
//   SKL-008 Battle Rhythm (BUFF)      SKL-011 Hold the Line (BUFF)     SKL-013 War Drum (BUFF)         SKL-014 Threefold Cleave (STRIKE)
//   SKL-017 Anvil Verdict (STRIKE)    SKL-018 Aegis Orbit (BUFF)       SKL-019 Hoplite Echo (BUFF)     SKL-020 Bronze Tribunal (STRIKE)
//   SKL-021 Banner of Ash (BUFF)      SKL-022 Hammerfall (AOE)         SKL-023 Vital Forge (BUFF)      SKL-024 Colossus Heart (ULTIMATE)
// To author: SKL-002 SKL-004 SKL-005 SKL-007 SKL-008 SKL-011 SKL-013 SKL-014 SKL-017 SKL-018 SKL-019 SKL-020 SKL-021 SKL-022 SKL-023 SKL-024 (all authored)
// Its helpers (hurtMods: Hold the Line's front, Aegis Orbit's charges; stick, lasting, upright, inFront, sparks) now live in
// the shared kit ../vfx.js under the same names; this file imports them and re-exports them.
import * as THREE from '../../three.module.min.js';
import { runStd } from '../../skillstd.js';
import { audio } from '../../audio.js';
import { dmgMulOf } from '../../skillrules.js';
import { SKILLS } from '../../weapons.js';
import { shield } from '../prims.js';
import { sparks, stick, lasting, upright, hurtMods, inFront, glowArc, glowBeam, glowWall, glowBurst, glowSparks, glowSmoke, groundLight, glowRing, glowDot, glowStreak, ramp, emit } from '../vfx.js';
export { sparks, stick, lasting, upright, hurtMods, inFront }; // (moved to ../vfx.js, the shared kit; kept here for any file importing them from b01.js)

const PI = Math.PI;
const L = (he, en, es) => ({ he, en, es });
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const at = (p, f, d, y) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
const chest = (e, y = 1) => ({ x: e.pos.x, y: e.pos.y + y, z: e.pos.z });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = (q) => 1 - (1 - q) * (1 - q);

// ------------------------------------------------------------------------------------------------ the soft-glow look (Phase C)
// Roy 18.11, option 2 ("no more designs with unclear squares"; docs/skills-rework.md §9): no props, no masks. Every skill is drawn
// with glow.js (via ../vfx.js): sweeping crescents (glowArc), beams, ring walls, bursts, sparks with trails, light on the ground,
// light smoke by tier. A light that rides a moving thing (an orbiting aegis, a falling ingot, a ghost at her shoulder, a banner's
// flame) is a stream of soft glows (mote, below) into the one shared particle draw, so it costs no draw of its own.
// mote(g, x, y, z, color, size, life, shape, e, vx, vy, vz, trail): one soft glow (shape 1), streak (2: needs a velocity), smoke (3),
// flare (4) or ground light (7) at a point, in the colour's three tones. One module scratch record: no allocation.
// (a glow lives at least MOTE_MIN s, its light scaled down to match: a shorter one could be born and gone between two frames on a
// slow machine, its spawn written after the shared draw's upload; a stream of them overlaps to about the light asked for)
const MOTE_MIN = .18;
const MS = { p: { x: 0, y: 0, z: 0 }, v: [0, 0, 0], life: .12, size: .4, shape: 1, gmul: 0, grow: 0, c0: null, c1: null, e: 1, solid: 0, delay: 0, trail: .06 };
export function mote(g, x, y, z, color, size = .4, life = .12, shape = 1, e = 1, vx = 0, vy = 0, vz = 0, trail = .06) {
  const R = ramp(color), L = Math.max(MOTE_MIN, life); MS.p.x = x; MS.p.y = y; MS.p.z = z; MS.v[0] = vx; MS.v[1] = vy; MS.v[2] = vz; MS.life = L; MS.size = size; MS.shape = shape;
  MS.c0 = shape === 3 ? R.mid : R.hot; MS.c1 = shape === 3 ? R.deep : R.mid; MS.e = e * life / L; MS.solid = shape === 3 ? .4 : 0; MS.trail = trail; emit(g, MS);
}
// a piece's frame update on a beat: true once every `every` seconds of its life (st: its own { a } accumulator)
export const beat = (st, dt, every) => ((st.a += dt) >= every ? ((st.a -= every), true) : false);
const COPPER = '#ff9440', STEEL = '#b0dcff', BRONZE = '#ffa040';
// the visibility pass (coordinator 19.11, against the mock-up's column 2: "every skill clearly visible and identifiable at the
// default camera"): pop, a strong core (a white-hot flare, the colour's halo round it, the ground lit under it), and pillar, a
// buff's bright column of light rising from her feet (one beam draw) with a flare at her chest and light pooled under her. Both
// are particles in the one shared draw but the beam. s scales them (higher-level skills get more).
const PS = { p: { x: 0, y: 0, z: 0 }, life: .45, size: 2.5, grow: .4, shape: 1, c0: null, c1: null, e: .7, delay: 0 };
export function pop(c, P, color, s = 1, o = {}) {
  const R = ramp(color), L = o.life || 1, d = o.delay || 0;
  glowDot(c, P, { color: o.hot || color, size: .9 * s, life: .26 * L, flare: true, e: 1.25, delay: d }); // (the hot heart: the colour's own white-hot tone)
  PS.p.x = P.x; PS.p.y = P.y; PS.p.z = P.z; PS.life = .45 * L; PS.size = 2.6 * s; PS.c0 = R.mid; PS.c1 = R.deep; PS.e = .75; PS.delay = d; emit(c.g, PS); // (its coloured halo)
  if (o.ground !== false) groundLight(c, P, { color, r: 2.2 * s, life: .7 * L, e: .7, delay: d, lamp: o.lamp });
}
export function pillar(c, p, color, o = {}) {
  const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, h = o.h ?? 3.4, s = o.s ?? 1;
  glowBeam(c, P, { x: P.x, y: P.y + h, z: P.z }, { w: o.w ?? 1.6, reach: o.reach ?? .14, life: o.life ?? .75, color, sparks: false, light: false });
  pop(c, { x: P.x, y: P.y + 1.1, z: P.z }, color, s, { hot: o.hot });
  glowRing(c, P, { color, r0: .4, r: 2.2 * s, life: .45, e: 1.4 });
  glowSparks(c, { x: P.x, y: P.y + .2, z: P.z }, { color, n: o.n ?? 16, speed: 1.4, up: 5.5, gravity: .2, life: .8 });
}
 // (light, saturated mid tones: the ramp's deep rim and white heart come from them; darker ones vanish on the sunlit ground)

// ------------------------------------------------------------------------------------------------ the skills
export default {
  // ---- Shield Knell (CONTROL): a shield driven into the foe's face; the bell on it tolls in three rings and the foe's cast breaks
  'SKL-002': {
    e: { tgt: 'melee', range: 2.6, arc: 1.3, cap: 1, los: true, anim: 'charge', dur: .5, el: 'earth', tags: ['physical', 'single', 'control', 'interrupt'],
      hits: [{ at: .2, beu: 1.3, heavy: true }], cc: [{ k: 'interrupt', dur: .9 }, { k: 'stagger', dur: .5, elite: .5, boss: 0 }], cost: 22,
      desc: L('דחיפת מגן לפנים האויב: פעמון המגן מצלצל, ההטלה או ההכנה של האויב נקטעות והוא מתנודד.', 'A shield thrust into the foe\'s face: the bell on it tolls, the foe\'s cast or wind-up is broken and it reels.', 'Un empujón de escudo a la cara del enemigo: la campana del escudo tañe, su conjuro o su preparación se rompe y se tambalea.') },
    run(c) {
      const p = c.p, f = p.facing, COL = '#ffc070';
      play('sv4_002_thrust', .8);
      // the shove: a short bronze streak from her shield into the foe's face; then the bell on it tolls, three upright rings of
      // light widening a beat apart (two at most at once) round a soft bronze burst
      c.at(.05, null, () => glowStreak(c, at(p, f, .5, 1.15), f, { len: 2, life: .16, size: .3, color: COL, e: 1.8 }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          const tg = foes[0], P = tg ? chest(tg, 1.25) : at(p, f, 2, 1.2);
          upright(c.kit.shock(P, { color: '#ffd070', r0: .3, r1: 2.4, life: .4, y: P.y - .07 }), p.facing);
          for (let i = 0; i < 3; i++) glowDot(c, P, { color: i ? '#ffc060' : '#ffd890', size: 1.1 + i * .4, grow: 1.4 + i * .5, life: .34, delay: i * .12, flare: true, e: 1.1 - i * .15 }); // (the bell's three tolls, swelling)
          pop(c, P, COL, 1.1);
          glowBurst(c, P, { color: COL, size: 1.3, r: 1.8, n: 14, speed: 5 });
          if (tg) c.g.hitstop?.(.05);
          play(tg ? 'sv4_002_knell' : 'sv4_001_miss', .9);
        },
      });
    },
    sfx: {
      sv4_002_thrust: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.4, fc: [[0, 500], [.16, 1200]], a: .01, d: .14, v: .3 }); } },
      sv4_002_knell: { rv: .6, f(A, t) { A.metal(t, 392, [1, 2.76, 5.4, 8.9], [.6, .35, .2, .1], [1.6, 1.1, .7, .4], .16); A.tone(t, { fc: [[0, 150], [.1, 80]], d: .1, v: .4 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .08, v: .5 }); } },
    },
  },

  // ---- Copper Arc (STRIKE): one wide cut ahead; a crescent of copper sweeps from her right to her left and bites every foe in it
  'SKL-004': {
    e: { tgt: 'cone', range: 3.4, arc: 2.2, cap: 5, los: true, anim: 'sweep', pv: 3, dur: .5, el: 'physical', tags: ['physical', 'cleave'],
      hits: [{ at: .2, beu: 1.4 }], cost: 17,
      desc: L('חיתוך רחב לפנים: סהר נחושת נע מימין לשמאל ופוגע בכל אויב שבקשת (עד 5).', 'One wide cut ahead: a copper crescent sweeps from right to left and strikes every foe in its arc (5 at most).', 'Un corte amplio al frente: una media luna de cobre barre de derecha a izquierda y golpea a cada enemigo de su arco (5 como máximo).') },
    run(c) {
      const p = c.p, f0 = p.facing;
      play('sv4_004_sweep', .9);
      // one wide copper crescent sweeping right to left at her waist, its whole reach (3.4 m, 2.2 rad), copper sparks off its head
      c.at(.06, null, () => glowArc(c, at(p, f0, -.3, .95), f0, { r0: .55, r1: 3.9, span: 2.5, thick: 1, lift: .25, color: '#ffa04a', head: .2, tail: 1.6, hold: .1, life: .7, n: 26 }));
      runStd(c, {
        impact(c, h, ctr, foes) {
          glowRing(c, at(p, f0, 1.4, 0), { color: COPPER, r: 3, life: .4, e: 1.4 });
          for (const e of foes) glowDot(c, chest(e, 1.1), { color: '#ffe0a0', size: 1.4, life: .26, flare: true, e: 1.4 });
          glowSparks(c, at(p, f0, 2.2, .9), { color: '#f0a060', n: 8, dir: { x: Math.sin(f0), z: Math.cos(f0) }, spread: 1.6 });
          play(foes.length ? 'sv4_004_bite' : 'sv4_001_miss', .7 + Math.min(.3, foes.length * .08));
        },
      });
    },
    sfx: {
      sv4_004_sweep: { rv: .12, f(A, t) { A.nz(t + .06, { type: 'bandpass', q: 1.1, fc: [[0, 600], [.16, 2200], [.24, 900]], a: .02, d: .2, v: .34 }); A.metal(t + .1, 1320, [1, 2.4], [.12, .06], [.25, .15], .04); } },
      sv4_004_bite: { rv: .2, f(A, t) { A.metal(t, 980, [1, 2.2, 3.9], [.4, .2, .1], [.35, .2, .12], .09); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1300, d: .09, v: .55 }); } },
    },
  },

  // ---- Bastion Skin (BUFF): four slabs of stone rise round her and close on her body; for 8 s she takes 20% less damage
  'SKL-005': {
    e: { tgt: 'self', anim: 'cast', pv: 5, dur: .55, el: 'earth', tags: ['buff', 'defense'], buff: { guard: .2, dur: 8, group: 'bastion', rank: 1 }, cost: 30, cd: 20,
      desc: L('ארבעה לוחות אבן עולים מהאדמה ונסגרים על הגוף: הנזק שמתקבל קטן ב-20% למשך 8 שניות.', 'Four slabs of stone rise from the ground and close on your body: you take 20% less damage for 8 s.', 'Cuatro losas de piedra se alzan del suelo y se cierran sobre tu cuerpo: recibes un 20 % menos de daño durante 8 s.') },
    run(c) {
      const p = c.p, COL = '#ffd890';
      play('sv4_005_rise', .8);
      // a wall of sandstone light rises round her and closes on her body; stone dust and sand motes lifting with it
      c.at(.04, null, () => glowWall(c, p.pos, { r0: 2.4, r1: .9, h: 2.4, life: .55, color: '#ffc870', hot: .6 }));
      c.at(.08, null, () => glowSparks(c, { x: p.pos.x, y: p.pos.y + .2, z: p.pos.z }, { color: COL, n: 10, speed: 1.4, up: 5, gravity: .5, life: .5 }));
      runStd(c, { buffAt: .32, buff(c) {
        pillar(c, p, '#ffa030', { w: 1.3, h: 3, n: 12 }); // (the stone closed: a column of sandstone light standing up off her)
        glowSmoke(c, p.pos, { force: true, n: 3, r: .7, color: '#b8a888', warm: '#d8c8a0', size: .4, life: .8 });
        play('sv4_005_close', .9);
      } });
    },
    sfx: {
      sv4_005_rise: { rv: .2, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 200], [.25, 700]], a: .05, d: .25, v: .5 }); A.crk(t, .2, [40, 120], .2, 1400, 'bandpass'); } },
      sv4_005_close: { rv: .25, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .1, v: .8 }); A.tone(t, { fc: [[0, 120], [.12, 60]], d: .12, v: .45 }); A.metal(t + .02, 660, [1, 2.3], [.15, .07], [.3, .2], .05); } },
    },
  },

  // ---- Twin Tempo (STRIKE): two blows a beat apart on one foe: a quick cold flick, then a heavy chop that lands as it reels
  'SKL-007': {
    e: { tgt: 'melee', range: 2.8, arc: 1.3, cap: 1, los: true, anim: 'flurry', pv: 2, dur: .72, el: 'physical', tags: ['physical', 'single', 'combo'],
      hits: [{ at: .14, beu: .8 }, { at: .5, beu: 1.2, heavy: true }], cc: [{ k: 'stagger', dur: .45, elite: .5, boss: 0 }], cost: 20,
      desc: L('שתי מכות בפער של פעימה באויב אחד: הצלפה מהירה שמנדנדת אותו, ואז מכה כבדה בזמן שהוא מתנודד.', 'Two blows a beat apart on one foe: a quick flick that makes it reel, then a heavy chop while it does.', 'Dos golpes a un compás de distancia sobre un enemigo: un tajo rápido que lo hace tambalearse y luego un golpe pesado mientras se tambalea.') },
    run(c) {
      const p = c.p;
      play('sv4_007_one', .8);
      // the cold flick: a thin steel crescent across the foe; the chop: a heavy one coming DOWN on the slant (rolled near upright,
      // sweeping from over her head to the ground), a burst of steel light and the ground cracking under it
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const tg = foes[0], P = tg ? chest(tg, 1.1) : at(p, p.facing, 1.8, 1.1), two = h.beu > 1, C = at(p, p.facing, 0, 1.15);
          if (two) {
            glowArc(c, C, p.facing, { r0: .6, r1: 3.4, span: 1.7, roll: 1.25, dir: -1, thick: 1, color: '#cfe4ff', head: .1, tail: 1.4, life: .5, n: 22 });
            pop(c, P, '#3a8aff', .9); glowBurst(c, P, { color: '#7ab8ff', size: 1.2, r: 1.8, n: 14, rays: 6 });
            if (tg) c.kit.groundMark(tg.pos, { kind: 'crack', r: .8, color: STEEL, life: .9, rot: p.facing });
            c.g.hitstop?.(tg ? .05 : 0); play(tg ? 'sv4_007_two' : 'sv4_001_miss');
          } else {
            glowArc(c, C, p.facing, { r0: .9, r1: 3, span: 1.3, roll: -.5, thick: .8, color: '#c8e8ff', head: .08, life: .36, n: 12 }); glowDot(c, P, { color: '#a8d8ff', size: 1.1, life: .22, flare: true, e: 1.2 });
            play(tg ? 'sv4_007_tick' : 'sv4_001_miss', .8); c.at(.32, null, () => play('sv4_007_one', .9));
          }
          void i;
        },
      });
    },
    sfx: {
      sv4_007_one: { rv: .06, f(A, t) { A.nz(t, { type: 'highpass', fc: [[0, 1800], [.08, 4200]], a: .005, d: .07, v: .26 }); } },
      sv4_007_tick: { rv: .12, f(A, t) { A.metal(t, 2100, [1, 2.6], [.3, .12], [.12, .08], .07); } },
      sv4_007_two: { rv: .25, f(A, t) { A.metal(t, 820, [1, 2.5, 4.2], [.5, .25, .12], [.5, .3, .2], .12); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .14, v: .8 }); A.tone(t, { fc: [[0, 130], [.12, 60]], d: .12, v: .35 }); } },
    },
  },

  // ---- Battle Rhythm (BUFF): cast on the move, no pose: a war beat thumps at her feet four times; her blows come 20% faster for 10 s
  'SKL-008': {
    e: { tgt: 'self', onMove: true, anim: 'rise', dur: .3, el: 'fire', tags: ['buff', 'speed'], buff: { atkSpeed: .2, dur: 10, group: 'tempo', rank: 1 }, cost: 24, cd: 22,
      desc: L('נלחשת בלי לעצור: מקצב מלחמה פועם ארבע פעמים, וקצב ההתקפה עולה ב-20% למשך 10 שניות.', 'Cast without stopping: a war beat thumps four times, and your attack speed rises by 20% for 10 s.', 'Se lanza sin detenerse: un ritmo de guerra retumba cuatro veces y tu velocidad de ataque sube un 20 % durante 10 s.') },
    run(c) {
      const p = c.p;
      // the war beat: four small ring walls of fire light thump out from her feet as she goes, embers kicked up on each
      for (let i = 0; i < 4; i++) c.at(i * .16, null, () => {
        c.kit.wall(p.pos, { color: i === 3 ? '#ffd890' : '#ffa040', r0: .4, r1: 2 + i * .5, h: .7 + i * .15, life: .3 }); // (four quick thumps of war light; two at most at once)
        glowDot(c, { x: p.pos.x, y: p.pos.y + .25, z: p.pos.z }, { color: i === 3 ? '#fff0c0' : '#ffb050', size: 1.6 + i * .3, life: .24, flare: true, e: 1.3 }); // (each beat's flash at her feet)
        glowSparks(c, { x: p.pos.x, y: p.pos.y + .1, z: p.pos.z }, { color: '#ffb050', n: 7, speed: 2, up: 3.5, life: .45 });
        play(i % 2 ? 'sv4_008_dum' : 'sv4_008_ba', .7 + i * .08);
      });
      runStd(c, { buffAt: .5, buff(c) { pop(c, { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, '#ffa040', 1.1); glowSparks(c, { x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }, { color: '#ffc060', n: 14, speed: 3.5, up: 3, life: .5 }); } });
    },
    sfx: {
      sv4_008_ba: { rv: .15, f(A, t) { A.tone(t, { fc: [[0, 140], [.08, 70]], a: .002, d: .1, v: .55 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 500, d: .06, v: .4 }); } },
      sv4_008_dum: { rv: .2, f(A, t) { A.tone(t, { fc: [[0, 110], [.12, 50]], a: .002, d: .14, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 400, d: .1, v: .5 }); } },
    },
  },

  // ---- Hold the Line (BUFF): she plants her shield; a phalanx of tower shields of light stands before her for 8 s: foes in
  // front are shoved back, blows from the front lose 35% more (10% from anywhere)
  'SKL-011': {
    e: { tgt: 'self', anim: 'aegis', pv: 2, dur: .6, el: 'earth', tags: ['buff', 'defense', 'shield'], buff: { guard: .1, dur: 8, group: 'line', rank: 1 }, cost: 32, cd: 22,
      desc: L('נעיצת המגן וקיר מגינים לפנים: אויבים שמלפנים נהדפים, ולמשך 8 שניות מכות מלפנים מאבדות עוד 35% (ו-10% מכל כיוון).', 'You plant your shield and a wall of shields stands before you: foes in front are shoved back, and for 8 s blows from the front lose 35% more (10% from anywhere).', 'Clavas el escudo y un muro de escudos se alza ante ti: los enemigos de delante retroceden y durante 8 s los golpes de frente pierden un 35 % más (un 10 % de cualquier lado).') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_011_plant', .9);
      runStd(c, { buffAt: .26, buff(c) {
        for (const e of c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 3.4, arc: 1.9, cap: 6, los: false })) c.core.cc(c, e, { k: 'push', amt: 1.8, elite: .5, boss: 0 }, p.pos);
        c.kit.wall(at(p, p.facing, 1.2, 0), { color: '#ffd890', r0: .3, r1: 2.6, h: .9, layers: 2, life: .4 }); pop(c, at(p, p.facing, 1.4, .9), '#ffd070', 1.1);
        // the phalanx: a curved wall of gold light standing before her (the outer rim raised: a rank of shields seen from above),
        // held 8 s, turning with her; a blow from the front flares on it
        const F = { x: p.pos.x, y: p.pos.y + .15, z: p.pos.z };
        const ent = lasting(c, glowArc(c, F, p.facing, { r0: 1.3, r1: 2.9, span: 2.4, lift: .6, thick: 1, color: '#ffd878', head: .18, tail: 1.4, life: .4, hold: 7.55, n: 16, follow: () => { F.x = p.pos.x; F.y = p.pos.y + .15; F.z = p.pos.z; return F; } }), 8);
        const u0 = ent.upd; ent.upd = (e, k, dt, cam) => { const r = u0(e, k, dt, cam); e.obj.rotation.y = p.facing; return r; };
        const M = hurtMods(g); let clang = 0;
        M.list.push({ until: (g.time || 0) + 8, ent, fn: (a, from) => {
          if (!inFront(p, from, 1.15)) return a;
          if ((g.time || 0) - clang > .25) { clang = g.time || 0; const B = at(p, p.facing, 1.5, 1); mote(g, B.x, B.y, B.z, '#fff0b0', 1, .16, 4, 1.1); glowSparks(c, B, { color: '#ffd890', n: 5, speed: 3, life: .3 }); play('sv4_011_block', .7); }
          return a * .65;
        } });
      } });
    },
    sfx: {
      sv4_011_plant: { rv: .25, f(A, t) { A.metal(t + .2, 300, [1, 2.1, 3.3], [.5, .3, .15], [.8, .5, .3], .12); A.nz(t + .2, { buf: 'brown', type: 'lowpass', f: 600, d: .2, v: .7 }); A.tone(t + .2, { fc: [[0, 100], [.2, 45]], d: .2, v: .5 }); } },
      sv4_011_block: { rv: .2, f(A, t) { A.metal(t, 700, [1, 2.4, 3.6], [.35, .2, .1], [.3, .2, .1], .08); } },
    },
  },

  // ---- War Drum (BUFF): a war drum swells over her and thunders three times; she and the allies near her strike 15% harder for 10 s
  'SKL-013': {
    e: { tgt: 'self', anim: 'thunder', dur: .85, el: 'fire', tags: ['buff', 'party', 'offense'], cost: 36, cd: 30,
      desc: L('תוף מלחמה מעל הראש רועם שלוש פעמים: הדמות והחברים הקרובים (12 מטרים) מכים חזק יותר ב-15% למשך 10 שניות.', 'A war drum over your head thunders three times: you and the allies near you (12 m) strike 15% harder for 10 s.', 'Un tambor de guerra sobre tu cabeza retumba tres veces: tú y los aliados cercanos (12 m) golpeáis un 15 % más fuerte durante 10 s.') },
    run(c) {
      const g = c.g, p = c.p, beats = [.18, .42, .66], RED = '#ff6a3a';
      // the drum: a heart of red light over her shoulder that swells on each beat (a stream of soft glows, no piece of its own);
      // each beat a ring wall of war light rolls out, the third far wider
      const st = { a: 0 }, D = { x: 0, y: 0, z: 0 };
      c.kit.add(null, 1.05, (e, k, dt) => {
        if (!beat(st, dt, .05)) return; const t = e.t; let sq = 0; for (const b of beats) if (t >= b && t < b + .14) sq = 1 - (t - b) / .14;
        const A = at(p, p.facing - 2.4, .7, 2.4); D.x = A.x; D.y = A.y; D.z = A.z;
        const fade = t < .1 ? t / .1 : t > .9 ? Math.max(0, (1.05 - t) / .15) : 1;
        mote(g, D.x, D.y, D.z, RED, (.75 + sq * .6) * fade, .07, 1, 1.1); if (sq > .5) mote(g, D.x, D.y, D.z, '#ffd0a0', 1.1 * sq, .08, 4, 1);
      });
      beats.forEach((b, i) => c.at(b, null, () => {
        c.kit.wall(p.pos, { color: i === 2 ? '#ff6a2a' : '#c83a1a', r0: .5, r1: i === 2 ? 12 : 4 + i * 2, h: .35 + i * .15, layers: 2, life: .3 });
        g.shake?.(.08 + i * .05); play('sv4_013_boom', .7 + i * .15);
      }));
      runStd(c, {});
      c.at(.68, 'launch', () => {
        const A = g.mageAllies; if (!A) return;
        A.many(A.list({ r: 12 }), { k: 'buff', id: 'sv4_wardrum', power: .15, time: 10, color: '#ff6a2a', label: L('תוף המלחמה', 'War Drum') });
        glowSparks(c, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, { color: '#ff8a4a', n: 14, speed: 2, up: 4.5, gravity: .3, life: .8 });
      });
    },
    sfx: {
      sv4_013_boom: { rv: .45, f(A, t) { A.tone(t, { fc: [[0, 95], [.25, 42]], a: .003, d: .3, v: .9 }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 700], [.2, 200]], d: .25, v: .7 }); A.nz(t, { type: 'bandpass', q: 1, f: 2400, d: .03, v: .15 }); } },
    },
  },

  // ---- Threefold Cleave (STRIKE): three cuts in place, left, right and across: a burning delta of bronze hangs before her
  'SKL-014': {
    e: { tgt: 'cone', range: 3.1, arc: 2.3, cap: 5, los: true, anim: 'wave', dur: .85, el: 'fire', tags: ['physical', 'cleave', 'combo'],
      hits: [{ at: .16, beu: .95, n: 3, every: .2 }], cc: [{ k: 'stagger', dur: .4, every: 3, elite: .5, boss: 0 }], cost: 24,
      desc: L('שלושה חיתוכים ברצף במקום, משמאל, מימין ולרוחב: כל אחד פוגע בכל אויב שלפנים (עד 5), והשלישי מנדנד אותם.', 'Three cuts in a row where you stand, from the left, the right and across: each strikes every foe in front (5 at most), the third makes them reel.', 'Tres cortes seguidos sin moverte, desde la izquierda, la derecha y de través: cada uno golpea a cada enemigo de delante (5 como máximo) y el tercero los hace tambalear.') },
    run(c) {
      const p = c.p, f0 = p.facing, C = at(p, f0, 1.7, 1.15);
      // three burning crescents, a delta: one down from her left, one down from her right (rolled, mirrored), then a wide one
      // straight across with embers; each cut's ring of light on the ground
      runStd(c, {
        impact(c, h, ctr, foes, i) {
          const H = at(p, f0, -.2, 1.1);
          if (i < 2) glowArc(c, H, f0, { r0: .6, r1: 3.4, span: 1.6, roll: i ? -.8 : .8, dir: i ? -1 : 1, thick: 1, color: '#ffb050', head: .1, tail: 1.4, life: .45, n: 20 });
          else { glowArc(c, H, f0, { r0: .6, r1: 3.6, span: 2.5, thick: 1, lift: .15, color: '#ffc868', head: .12, tail: 1.4, life: .55, n: 28 }); pop(c, C, '#ffb050', 1.2); glowBurst(c, C, { color: '#ffc080', size: 2.2, r: 2, n: 16, rays: 8, ring: false }); c.g.hitstop?.(foes.length ? .04 : 0); }
          glowRing(c, at(p, f0, 1.5, 0), { color: BRONZE, r: 2.4 + i * .5, life: .35, e: 1.3 });
          play(foes.length ? 'sv4_014_cut' : 'sv4_001_whoosh', .75 + i * .12);
        },
      });
    },
    sfx: {
      sv4_014_cut: { rv: .15, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.8, fc: [[0, 1200], [.1, 3000]], a: .005, d: .1, v: .3 }); A.metal(t + .02, 1040, [1, 2.3, 3.8], [.3, .15, .08], [.25, .15, .1], .08); A.nz(t + .02, { buf: 'brown', type: 'lowpass', f: 1000, d: .07, v: .45 }); } },
    },
  },

  // ---- Anvil Verdict (STRIKE): she raises her weapon; an iron anvil falls from the sky onto the foe in front as she brings it
  // down; a straight fissure opens under it, sparks fly and the foe is stunned
  'SKL-017': {
    e: { tgt: 'melee', range: 3, arc: 1.3, cap: 1, los: true, anim: 'smash', pv: 3, dur: .85, el: 'earth', tags: ['physical', 'single', 'heavy'],
      hits: [{ at: .5, beu: 5.5, heavy: true }], cc: [{ k: 'stun', dur: 1, elite: .5, boss: 0 }], cost: 36,
      desc: L('סדן ברזל נופל מהשמיים על האויב שלפנים בדיוק כשהנשק יורד: מכה כבדה מאוד, סדק ישר בקרקע, והאויב המום לשנייה.', 'An iron anvil falls from the sky on the foe in front just as your weapon comes down: a very heavy blow, a straight crack in the ground, and the foe is stunned for a second.', 'Un yunque de hierro cae del cielo sobre el enemigo de delante justo cuando bajas el arma: un golpe muy pesado, una grieta recta en el suelo y el enemigo queda aturdido un segundo.') },
    run(c) {
      const g = c.g, p = c.p, f = p.facing;
      const tg = c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f, r: 3.4, arc: 1.3, cap: 1 })[0] || null;
      const spot = () => (tg && !tg.dead ? tg.pos : at(p, f, 2, 0));
      play('sv4_017_whistle', .8);
      c.at(.1, null, () => { const S = spot(); c.kit.telegraph(S, { r: 1.1, life: .4, color: '#ff7a3a' }); });
      // the verdict: a white-hot ingot of forge light falls from the sky onto the foe, a streak behind it; where it strikes the
      // ground splits, a forge burst with rays, sparks and smoke
      const st = { a: 0 };
      c.kit.add(null, .5, (e, k, dt) => {
        const t = e.t; if (t < .08 || !beat(st, dt, .05)) return; const S = spot(), fall = Math.min(1, (t - .08) / .42), y = S.y + 6.5 * (1 - fall * fall) + .45;
        mote(g, S.x, y, S.z, '#ffb060', 1.7, .08, 1, 1.4); mote(g, S.x, y, S.z, '#fff0d0', .6, .06, 4, 1.4); mote(g, S.x, y + .2, S.z, '#ff9a4a', .5, .12, 2, 1.5, 0, -14, 0, .1);
      });
      runStd(c, {
        impact(c, h, ctr, foes) {
          const S = spot(), P = { x: S.x, y: S.y, z: S.z };
          c.kit.groundMark(P, { kind: 'crack', r: 2.1, color: '#ff8a3a', life: 1.8, rot: f, opacity: 1 });
          pop(c, { x: P.x, y: P.y + .8, z: P.z }, '#ff9a3a', 1.5); glowBurst(c, { x: P.x, y: P.y + .7, z: P.z }, { color: '#ffb050', size: 3, r: 2.6, n: 22, speed: 8, rays: 10 });
          glowSmoke(c, P, { force: true, n: 3, r: .9 });
          g.shake?.(.4); if (foes.length) g.hitstop?.(.08);
          play('sv4_017_clang');
        },
      });
    },
    sfx: {
      sv4_017_whistle: { rv: .3, f(A, t) { A.nz(t + .1, { type: 'bandpass', q: 6, fc: [[0, 2600], [.4, 700]], a: .2, d: .2, v: .18 }); } },
      sv4_017_clang: { rv: .5, f(A, t) { A.metal(t, 1240, [1, 2.76, 5.4, 8.1], [.7, .4, .25, .12], [1.4, .9, .5, .3], .18); A.tone(t, { fc: [[0, 110], [.3, 40]], a: .002, d: .3, v: .8 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 800, d: .3, v: .9 }); A.crk(t + .03, .25, [80, 20], .3, 2200); } },
    },
  },

  // ---- Aegis Orbit (BUFF): three small silver aegises wheel round her for 10 s; each takes 60% of one blow and breaks
  'SKL-018': {
    e: { tgt: 'self', anim: 'cast', pv: 6, dur: .55, el: 'celestial', tags: ['buff', 'defense', 'shield'], buff: { guard: .08, dur: 10, group: 'orbit', rank: 1 }, cost: 36, cd: 24,
      desc: L('שלושה מגיני אגיס קטנים מסתובבים סביבך 10 שניות: כל אחד בולע 60% ממכה אחת ונשבר. בזמן הזה הנזק קטן ב-8%.', 'Three small aegises wheel round you for 10 s: each takes 60% of one blow and breaks. Meanwhile you take 8% less damage.', 'Tres pequeñas égidas giran a tu alrededor durante 10 s: cada una absorbe el 60 % de un golpe y se rompe. Mientras, recibes un 8 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p, COL = '#bcd4ff';
      play('sv4_018_spin', .8);
      runStd(c, { buffAt: .25, buff(c) {
        pillar(c, p, '#bcd8ff', { w: 1.2, h: 3.2, n: 12 });
        // three silver aegises of light wheel round her (each a soft glow and its trail, streamed: no piece of its own); a blow
        // breaks one in a silver burst
        const live = [];
        for (let i = 0; i < 3; i++) {
          const s = { x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, a0 = i * PI * 2 / 3, st = { a: 0 };
          const ent = lasting(c, c.kit.add(null, 10, (e, k, dt) => {
            const a = a0 + e.t * 3.1, r = Math.min(1, e.t / .25) * 1.35; s.x = p.pos.x + Math.sin(a) * r; s.y = p.pos.y + 1.1 + Math.sin(e.t * 4 + i * 2) * .12; s.z = p.pos.z + Math.cos(a) * r;
            if (!beat(st, dt, .05)) return; const fade = e.t > 9.6 ? Math.max(0, (10 - e.t) / .4) : 1;
            mote(g, s.x, s.y, s.z, COL, .95 * fade, .16, 1, 1.2); mote(g, s.x, s.y, s.z, '#ffffff', .4 * fade, .08, 4, 1.4); mote(g, s.x, s.y - .05, s.z, COL, .3 * fade, .3, 1, .8); // (each aegis a bright silver star and a short wake)
          }), 10);
          live.push({ ent, s });
        }
        const guard = lasting(c, c.kit.add(null, 10, () => (live.some((x) => !x.ent.dead) ? undefined : false)), 10); // (the change lives while an aegis does)
        hurtMods(g).list.push({ until: (g.time || 0) + 10, ent: guard, fn: (a) => {
          const i = live.findIndex((x) => !x.ent.dead); if (i < 0) return a;
          const { ent, s } = live[i]; ent.kill();
          glowBurst(c, s, { color: COL, size: 1.6, n: 12, speed: 4, ring: false, light: false });
          play('sv4_018_break', .8);
          return a * .4;
        } });
      } });
    },
    sfx: {
      sv4_018_spin: { rv: .35, f(A, t) { for (const [i, f] of [880, 1175, 1480].entries()) A.metal(t + .25 + i * .06, f, [1, 2.7], [.18, .06], [.5, .3], .05); A.nz(t, { type: 'bandpass', q: 2.5, fc: [[0, 900], [.4, 2400]], a: .1, d: .3, v: .12 }); } },
      sv4_018_break: { rv: .25, f(A, t) { A.metal(t, 1600, [1, 2.4, 3.9], [.3, .15, .08], [.25, .15, .1], .08); A.crinkle(t, .2, .3, 3600, 1.2); } },
    },
  },

  // ---- Hoplite Echo (BUFF): a hoplite's ghost answers her call; for 8 s it waits at her shoulder, and the next skill blow she
  // lands it strikes again at 70%, a moment later, at her foes' side
  'SKL-019': {
    e: { tgt: 'self', anim: 'gaze', dur: .6, el: 'celestial', tags: ['buff', 'echo'], buff: { dur: 8, group: 'echo', rank: 1 }, cost: 38, cd: 20,
      desc: L('רוח של הופליט מחכה לידך עד 8 שניות: את מכת הכישור הבאה שלך היא מכה שוב, רגע אחריך, ב-70% מהנזק, בכל אויב שנפגע.', 'A hoplite\'s ghost waits beside you for up to 8 s: it strikes your next skill blow again a moment later, at 70% of its damage, on every foe it hit.', 'El espíritu de un hoplita espera a tu lado hasta 8 s: repite tu siguiente golpe de habilidad un instante después, al 70 % de su daño, en cada enemigo alcanzado.') },
    run(c) {
      const g = c.g, p = c.p, core = c.core, BLUE = '#9ad8ff';
      play('sv4_019_call', .8);
      c.kit.afterimage(p.rig, { color: BLUE, op: .5, life: .5, drift: new THREE.Vector3(-Math.sin(p.facing) * .8, .3, -Math.cos(p.facing) * .8) });
      // the hoplite's ghost: a pale blue flame at her shoulder (a soft glow with wisps rising off it, streamed), waiting 8 s
      let state = 'wait', src = null, t0 = 0, fade = 0, op = 0; const echo = [], st = { a: 0 };
      const ent = lasting(c, c.kit.add(null, 8, (e, k, dt) => {
        if (state === 'queued' && (g.time || 0) - t0 >= .3) { state = 'done'; fire(); }
        if (state === 'done') { fade += dt; op = Math.max(0, 1 - fade / .4); if (fade > .4) return false; } else op = Math.min(1, e.t * 3) * (e.t > 7.6 ? (8 - e.t) / .4 : 1);
        if (!beat(st, dt, .05)) return; const P = at(p, p.facing + 2.3, .55, 2.1 + Math.sin(e.t * 3) * .06);
        mote(g, P.x, P.y, P.z, BLUE, 1.1 * op, .14, 1, 1.1); mote(g, P.x, P.y + .05, P.z, '#f0faff', .4 * op, .08, 4, 1.3); mote(g, P.x + (Math.random() - .5) * .3, P.y + .15, P.z + (Math.random() - .5) * .3, '#d8f2ff', .3 * op, .5, 1, 1.1, 0, 1.6, 0); // (a pale blue flame, its white heart, wisps rising)
      }), 8.2);
      const off = core.on((ev) => {
        if (ev.type === 'cleanup' && ev.cast === c) { off(); return; }
        if (ev.type !== 'strike' || !ev.cast || ev.cast === c || ev.cast.id === c.id || ent.dead) return;
        if (state === 'wait' && c.t > .2) { state = 'queued'; src = ev.cast; t0 = g.time || 0; }
        if (state === 'queued' && ev.cast === src && (g.time || 0) - t0 < .06 && echo.length < 6 && !echo.some((x) => x.e === ev.e)) echo.push({ e: ev.e, mul: ev.mul });
      });
      function fire() {
        const k = c.k * dmgMulOf(SKILLS[c.id]) || 1;
        for (const { e, mul } of echo) {
          if (e.dead) continue;
          const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
          const ghost = c.kit.afterimage(p.rig, { color: '#bfe8ff', op: .55, life: .4 });
          if (ghost?.obj) ghost.obj.position.set(e.pos.x - dx / d * 1.1, p.pos.y, e.pos.z - dz / d * 1.1);
          core.strike(c, e, .7 * mul / k, { heavy: true, from: p.pos });
          pop(c, chest(e), '#9ad8ff', 1); glowBurst(c, chest(e), { color: '#bfe8ff', size: 1.8, n: 10, ring: false, light: false });
        }
        if (echo.length) play('sv4_019_echo');
      }
      runStd(c, { buffAt: .3, buff(c) { const P = at(p, p.facing + 2.3, .55, 2.1); pop(c, P, BLUE, 1.2); glowSparks(c, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, { color: BLUE, n: 16, speed: 1.4, up: 5, gravity: .2, life: .8 }); glowRing(c, p.pos, { color: BLUE, r0: .4, r: 2.4, life: .45, e: 1.4 }); } });
    },
    sfx: {
      sv4_019_call: { rv: .6, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 220], [.5, 330]], a: .1, d: .4, v: .07 }); A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 600], [.5, 1600]], a: .15, d: .35, v: .12 }); } },
      sv4_019_echo: { rv: .7, f(A, t) { A.metal(t, 1180, [1, 2.7, 4.1], [.35, .18, .08], [.6, .4, .25], .09); A.nz(t, { buf: 'pink', type: 'highpass', fc: [[0, 1800], [.3, 5000]], a: .005, d: .3, v: .18 }); } },
    },
  },

  // ---- Bronze Tribunal (STRIKE): where she points, three bronze spears hang in the air on three sides and drive down one after
  // another into the same spot; the foes there are pinned for a moment
  'SKL-020': {
    e: { tgt: 'point', range: 8, radius: 1.8, cap: 4, los: true, tele: true, anim: 'prophecy', dur: .9, el: 'earth', tags: ['physical', 'aoe', 'spear'],
      hits: [{ at: .55, beu: 1.54 }, { at: .67, beu: 1.54 }, { at: .79, beu: 1.87, heavy: true }], cc: [{ k: 'root', dur: 1, elite: .5, boss: 0 }], cost: 40,
      desc: L('שלוש חניתות ארד מרחפות משלושה צדדים מעל המקום שבחרת וננעצות בו בזו אחר זו (עד 4 אויבים). האויבים שם מרותקים לרגע.', 'Three bronze spears hang on three sides over the spot you choose and drive into it one after another (4 foes at most). The foes there are pinned for a moment.', 'Tres lanzas de bronce flotan a tres lados sobre el lugar que eliges y se clavan en él una tras otra (4 enemigos como máximo). Los enemigos allí quedan clavados un instante.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_020_summon', .8);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 1.8, life, color: '#e0a848' }); },
        windup(c) {
          c.at(.02, null, () => {
            // three bronze spear points of light hang on three sides, aimed at the spot (each a glow and a short streak toward it);
            // each in turn flies down onto it, a bright line behind
            const P = c.point || at(p, p.facing, 6, 0), gy = g.world?.ground?.(P.x, P.z) ?? P.y, f = p.facing, hits = [.55, .67, .79];
            [f + PI * .5, f - PI * .5, f + PI].forEach((a, i) => {
              const sx = P.x + Math.sin(a) * 3.2, sz = P.z + Math.cos(a) * 3.2, sy = gy + 3.2, T = hits[i], ex = P.x + Math.sin(a) * .5, ez = P.z + Math.cos(a) * .5, ey = gy + .55;
              const dx = ex - sx, dy = ey - sy, dz = ez - sz, st = { a: 0 }; let flown = false;
              c.kit.add(null, T + .1, (e, k, dt) => {
                const t = e.t + .02;
                if (t < T - .14) { if (beat(st, dt, .05)) { const y = sy + Math.sin(t * 9 + i) * .05; mote(g, sx, y, sz, '#ffd070', .9 * Math.min(1, t / .15), .1, 1, 1.2); mote(g, sx, y, sz, '#ffe8a0', .26, .1, 2, 1.4, dx * .5, dy * .5, dz * .5, .14); } return; }
                if (!flown) { flown = true; mote(g, sx, sy, sz, '#ffe8a0', .4, .14, 2, 1.8, dx / .12, dy / .12, dz / .12, .14); }
              });
            });
          });
        },
        impact(c, h, ctr, foes, i) {
          const P = { x: ctr.x, y: g.world?.ground?.(ctr.x, ctr.z) ?? ctr.y, z: ctr.z };
          pop(c, { x: P.x, y: P.y + .6, z: P.z }, '#f0b050', .8 + i * .25); glowBurst(c, { x: P.x, y: P.y + .5, z: P.z }, { color: '#f0b050', size: 1.4 + i * .4, r: 1.4 + i * .4, n: 8 + i * 4, speed: 5, rays: i === 2 ? 8 : 0 });
          if (i === 2 || h.beu > 1.5) { c.kit.groundMark(P, { kind: 'sigil', r: 1.9, color: '#e0a848', life: 1.6, grow: .25 }); g.shake?.(.2); }
          play('sv4_020_stab', .75 + (h.beu > 1.5 ? .25 : 0));
        },
      });
    },
    sfx: {
      sv4_020_summon: { rv: .4, f(A, t) { A.metal(t, 520, [1, 1.5, 2.25], [.12, .08, .05], [.7, .5, .3], .05); A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 500], [.5, 1400]], a: .2, d: .3, v: .12 }); } },
      sv4_020_stab: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 3000], [.06, 900]], a: .002, d: .06, v: .3 }); A.nz(t + .02, { buf: 'brown', type: 'lowpass', f: 700, d: .14, v: .7 }); A.metal(t + .02, 760, [1, 2.4], [.25, .1], [.25, .15], .06); } },
    },
  },

  // ---- Banner of Ash (BUFF, an area): she plants a torn war banner; for 12 s, every 2 s, she and the allies within 6 m of it
  // strike 12% harder and take 8% less damage
  'SKL-021': {
    e: { tgt: 'self', anim: 'quake', pv: 2, dur: .7, el: 'fire', tags: ['buff', 'party', 'zone'], cost: 56, cd: 40,
      desc: L('נעיצת דגל קרב קרוע לידך ל-12 שניות: כל מי שבחבורה בטווח 6 מטרים ממנו (כולל הדמות) מכה חזק יותר ב-12% ומקבל פחות נזק ב-8%.', 'You plant a torn war banner beside you for 12 s: everyone of your side within 6 m of it (you too) strikes 12% harder and takes 8% less damage.', 'Clavas un estandarte de guerra roto a tu lado durante 12 s: todos los de tu bando a 6 m de él (tú también) golpean un 12 % más fuerte y reciben un 8 % menos de daño.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_021_unfurl', .8);
      runStd(c, {});
      c.at(.32, 'launch', () => {
        const B = at(p, p.facing + .6, .9, 0), gy = g.world?.ground?.(B.x, B.z) ?? p.pos.y, pos = { x: B.x, y: gy, z: B.z };
        c.kit.wall(pos, { color: '#ff8a3a', r0: .3, r1: 6, h: .5, layers: 2, life: .5 });
        glowBurst(c, { x: pos.x, y: pos.y + .4, z: pos.z }, { color: '#ff9a5a', size: 1.3, r: 1.2, n: 10, ring: false });
        lasting(c, c.kit.groundMark(pos, { kind: 'sigil', r: 6, color: '#c86a3a', life: 12, grow: .03, opacity: .32, fade: .06 }), 12);
        g.shake?.(.15); play('sv4_021_plant');
        // the banner: a standard of ember light (its staff a column of soft glows, a flame at its head swaying), ash and embers
        // rising off it the whole 12 s; every 2 s a ring of its light rolls out over the 6 m it holds
        let acc = 2, n = 0; const st = { a: 0 }, sm = { a: 0 };
        lasting(c, c.kit.add(null, 12, (e, k, dt) => {
          const rise = Math.min(1, e.t / .15), op = e.t > 11.5 ? Math.max(0, (12 - e.t) / .5) : 1, sway = Math.sin(e.t * 1.7) * .12, top = pos.y + 2.3 * rise;
          if (beat(st, dt, .05)) {
            for (let j = 1; j <= 3; j++) mote(g, pos.x, pos.y + (top - pos.y) * j / 4, pos.z, '#ffb070', .16 * op, .08, 1, .9);
            mote(g, pos.x + sway, top, pos.z, '#ff9a5a', .75 * op, .1, 1, 1); mote(g, pos.x + sway * 1.4, top + .2, pos.z, '#ffd090', .3 * op, .08, 4, 1);
            if (Math.random() < .5) mote(g, pos.x + sway + (Math.random() - .5) * .4, top, pos.z + (Math.random() - .5) * .4, '#ffc060', .06, .9, 2, 1.2, (Math.random() - .5) * .6, 1.4, (Math.random() - .5) * .6, .08);
          }
          if (beat(sm, dt, 1.2) && op > .5) glowSmoke(c, { x: pos.x + sway, y: top + .1, z: pos.z }, { force: true, n: 1, r: .2, size: .5, rise: .7, color: '#7a7070', warm: '#a08070', solid: .3 });
          if ((acc += dt) < 2 || e.t > 11.8) return; acc = 0; n++;
          const A = g.mageAllies; if (A) A.many(A.list({ r: 6, at: pos }), { k: 'buff', id: 'sv4_ashbanner', power: .12, guard: .08, time: 2.3, color: '#ff8a3a', label: n === 1 ? L('דגל האפר', 'Banner of Ash') : null });
          glowRing(c, pos, { color: '#ff9a4a', r0: .5, r: 6, life: .6, e: .7 });
        }), 12);
      });
    },
    sfx: {
      sv4_021_unfurl: { rv: .2, f(A, t) { A.nz(t, { type: 'bandpass', q: .8, fc: [[0, 400], [.3, 1100]], a: .05, d: .25, v: .25 }); } },
      sv4_021_plant: { rv: .45, f(A, t) { A.tone(t, { fc: [[0, 90], [.25, 40]], a: .002, d: .3, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 600, d: .3, v: .7 }); A.tone(t + .05, { w: 'sawtooth', fc: [[0, 196], [.5, 196]], a: .05, d: .5, v: .05, filt: ['lowpass', 1100] }); } },
    },
  },

  // ---- Hammerfall (AOE): she leaps onto a spot; where she lands a ring of force throws light foes up, then a wider ring of
  // dust rolls out and strikes again
  'SKL-022': {
    e: { tgt: 'leap', move: 6, range: 6, radius: 3.2, cap: 8, los: true, tele: true, anim: 'slam', pv: 3, dur: 1, el: 'earth', tags: ['physical', 'aoe', 'leap', 'heavy'],
      hits: [{ at: .6, phase: 'land', beu: 3.0, r: 3.2, cap: 8, heavy: true }, { at: .82, beu: .9, r: 5.2, cap: 10 }], cc: [{ k: 'launch', elite: .5, boss: 0 }], cost: 57,
      desc: L('קפיצה של עד 6 מטרים אל המקום שבחרת: בנחיתה טבעת כוח מעיפה אויבים קלים באוויר (עד 8), ואחריה טבעת אבק רחבה יותר מכה שוב.', 'A leap of up to 6 m onto the spot you choose: as you land a ring of force throws light foes into the air (8 at most), then a wider ring of dust strikes again.', 'Un salto de hasta 6 m al lugar que eliges: al caer, un anillo de fuerza lanza por el aire a los enemigos ligeros (8 como máximo) y luego un anillo de polvo más amplio golpea otra vez.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_022_jump', .9);
      runStd(c, {
        telegraph(c, pt, life) { c.kit.telegraph(pt, { r: 3.2, life, color: '#ffb050' }); },
        dashStart(c) {
          c.kit.afterimage(p.rig, { color: '#e0a850', op: .45, life: .35 });
          const st = { a: 0 }; c.kit.add(null, .5, (e, k, dt) => { if (beat(st, dt, .05)) mote(g, p.pos.x, p.pos.y + 1 + (p.lift || 0), p.pos.z, '#ffb050', .45 * (1 - k * .6), .22, 1, 1); }); // (her trail through the air)
        },
        land(c, pos) {
          c.kit.wall(pos, { color: '#ffcf70', r0: .5, r1: 3.6, h: 1.1, layers: 3, life: .3 });
          c.kit.groundMark(pos, { kind: 'crack', r: 3.2, color: '#c8904a', life: 2.2, grow: .08 });
          glowBurst(c, { x: pos.x, y: pos.y + .6, z: pos.z }, { color: '#ffd080', size: 2.4, r: 3.2, n: 16, speed: 6 });
          glowSmoke(c, pos, { force: true, n: 4, r: 1.6, color: '#a8957a', warm: '#c8a878', size: .55 });
          g.shake?.(.45); g.hitstop?.(.06); play('sv4_022_land');
        },
        impact(c, h, ctr, foes) {
          if (h.phase === 'land') return;
          // the second, wider ring: dust rolling out (a ring of light low on the ground and puffs of lit dust at its front)
          glowRing(c, p.pos, { color: '#c8a878', r0: 2.5, r: 5.4, life: .45, e: .8 });
          glowSmoke(c, p.pos, { force: true, n: 6, r: 4.6, color: '#b89a70', warm: '#d0b088', size: .7, rise: .4 });
          play('sv4_022_roll', .8);
        },
      });
    },
    sfx: {
      sv4_022_jump: { rv: .15, f(A, t) { A.nz(t + .08, { type: 'bandpass', q: 1, fc: [[0, 400], [.4, 1400]], a: .05, d: .35, v: .25 }); } },
      sv4_022_land: { rv: .55, f(A, t) { A.tone(t, { fc: [[0, 80], [.4, 30]], a: .002, d: .45, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 900, d: .4, v: 1 }); A.metal(t, 330, [1, 2.2, 3.4], [.3, .2, .1], [.6, .4, .3], .08); A.crk(t + .02, .35, [100, 15], .35, 1800); } },
      sv4_022_roll: { rv: .4, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300], [.4, 120]], a: .02, d: .45, v: .6 }); } },
    },
  },

  // ---- Vital Forge (BUFF): a forge's coals glow at her feet for 10 s; each second she heals, more for every second she stands
  // her ground (from 1% of her health up to 2.5%); moving cools it back
  'SKL-023': {
    e: { tgt: 'self', anim: 'heal', pv: 4, dur: .6, el: 'fire', tags: ['buff', 'heal', 'regen'], buff: { dur: 10, group: 'forge', rank: 1 }, cost: 36, cd: 30,
      desc: L('גחלי כור נדלקות מתחת לרגליים ל-10 שניות: בכל שנייה מתרפאים, ויותר על כל שנייה של עמידה במקום (מ-1% מהבריאות ועד 2.5%). תזוזה מצננת את הכור.', 'A forge\'s coals glow at your feet for 10 s: each second you heal, more for every second you stand your ground (from 1% of your health up to 2.5%). Moving cools the forge.', 'Las brasas de una fragua brillan a tus pies durante 10 s: cada segundo te curas, más por cada segundo que te mantienes quieto en el sitio (del 1 % de tu salud hasta el 2,5 %). Moverte enfría la fragua.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_023_bellows', .8);
      runStd(c, { buffAt: .3, buff(c) {
        pillar(c, p, '#ff8a2a', { w: 1.1, h: 2.6, n: 14 }); // (the forge lit: a column of its heat rising off her)
        // the forge at her feet: its coals glowing, brighter the longer she stands; each second a breath of forge light and
        // embers rising off it
        let acc = 0, still = 0, heat = 0; const last = { x: p.pos.x, z: p.pos.z };
        const coals = c.kit.groundMark(p.pos, { kind: 'sigil', r: 1, color: '#ff7a2a', life: 10, grow: .02, fade: .05 });
        lasting(c, stick(coals, p, .045), 10);
        const base = coals.upd, cst = { a: 0 };
        coals.upd = (e, k, dt) => {
          const r = base(e, k, dt);
          if (beat(cst, dt, .08)) mote(g, p.pos.x, p.pos.y + .2, p.pos.z, '#ff7a2a', 1.3 + heat * .9, .08, 1, .5 + heat * .45); // (the coals' glow round her feet, brighter as she stands)
          heat += ((still ? Math.min(1, still / 3) : 0) - heat) * Math.min(1, dt * 4);
          const s = 2 * (.8 + heat * .7); coals.obj.scale.set(s, s, 1); coals.obj.material.opacity *= .55 + heat * .45;
          if ((acc += dt) >= 1) {
            acc = 0; const H = g.hero, moved = flat(p.pos, last) > .3; last.x = p.pos.x; last.z = p.pos.z; still = moved ? 0 : still + 1;
            if (H && !p.dead) {
              const pct = Math.min(.025, .01 + .005 * still), add = H.maxHp * pct, room = H.maxHp - H.hp;
              H.hp = Math.min(H.maxHp, H.hp + add); if (room > 0) g.floatAt?.(p.pos, Math.max(1, Math.round(Math.min(add, room))), 'heal', 2.2);
              glowSparks(c, { x: p.pos.x, y: p.pos.y + .2, z: p.pos.z }, { color: '#ff9a3a', n: 6 + still * 3, speed: 1, up: 3.2, gravity: -.25, life: .9, size: .036 });
              groundLight(c, p.pos, { color: '#ff7a2a', r: 2 + heat, life: 1.1, e: .5 + heat * .4, lamp: still >= 2 });
              glowDot(c, { x: p.pos.x, y: p.pos.y + .3, z: p.pos.z }, { color: '#ff9a3a', size: 1.6 + heat, life: .5, e: .7 + heat * .4 }); // (the coals' breath of heat)
              if (still >= 2) play('sv4_023_pulse', .4 + still * .08);
            }
          }
          return r;
        };
      } });
    },
    sfx: {
      sv4_023_bellows: { rv: .3, f(A, t) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 300], [.3, 900]], a: .12, d: .2, v: .35 }); A.crinkle(t + .2, .4, .2, 2200, .8); } },
      sv4_023_pulse: { rv: .3, f(A, t) { A.tone(t, { w: 'triangle', fc: [[0, 260], [.2, 330]], a: .02, d: .22, v: .06 }); A.crinkle(t, .2, .15, 2600, .8); } },
    },
  },

  // ---- Colossus Heart (ULTIMATE): a titan's heart wakes in her chest; a towering bronze cuirass closes round her: 6 s of
  // titan armour (35% less damage and a shell of 15% of her health); the heart beats faster, a warning ring closes in, and it
  // bursts round her (stunning those it strikes)
  'SKL-024': {
    e: { tgt: 'around', radius: 5.5, cap: 10, los: true, anim: 'ult', pv: 2, dur: 1.2, el: 'fire', tags: ['physical', 'aoe', 'ultimate', 'defense'], ult: true,
      hits: [{ at: .45, beu: .6, r: 3 }, { at: 6, beu: 3.8, heavy: true }], cc: [{ k: 'push', amt: 2, elite: .5, boss: 0 }], cost: 250, cd: 100,
      desc: L('לב של טיטאן מתעורר: 6 שניות של שריון טיטאן (35% פחות נזק ומגן של 15% מהבריאות), ובסופן הלב מתפוצץ סביבך ומהמם את מי שנפגע.', 'A titan\'s heart wakes in you: 6 s of titan armour (35% less damage and a shell of 15% of your health), then the heart bursts round you and stuns those it strikes.', 'Despierta en ti un corazón de titán: 6 s de armadura de titán (un 35 % menos de daño y un escudo del 15 % de tu salud); después el corazón estalla a tu alrededor y aturde a quienes golpea.') },
    run(c) {
      const g = c.g, p = c.p;
      play('sv4_024_wake', 1);
      // the titan's armour: a ring wall of bronze light standing round her for 6 s, hotter on every heartbeat; the heart a white-
      // hot glow in her chest (kit core), beating faster toward the burst
      const hb = (t) => (t > .45 ? Math.max(0, 1 - ((t * (1 + t * .35)) % 1) * 4) : 0);
      const arm = lasting(c, glowWall(c, p.pos, { r0: 1, r1: 1.1, h: 3, life: 5.98, color: '#ffa848', hot: .4, light: false }), 6.4);
      { const u0 = arm.upd; arm.upd = (e, k, dt, cam) => { const r = u0(e, k, dt, cam); e.obj.position.set(p.pos.x, p.pos.y + .02, p.pos.z); e.obj.material.uniforms.uHot.value = .4 + hb(e.t) * .6; e.obj.material.uniforms.uK.value = Math.min(e.obj.material.uniforms.uK.value, .3); return r; }; }
      lasting(c, c.kit.core({ x: p.pos.x, y: p.pos.y + 1.3, z: p.pos.z }, { color: '#ff5a2a', r: .2, life: 6.05, upd: (e) => {
        const t = e.t, P = at(p, p.facing, .45, 1.35); e.obj.position.set(P.x, P.y, P.z); e.obj.scale.setScalar(1 + hb(t) * .8 + t * .08);
      } }), 6.4);
      // the heartbeats, faster toward the burst
      { let tb = .5; for (let i = 0; i < 12 && tb < 5.8; i++) { const at0 = tb; c.at(at0, null, () => { play('sv4_024_beat', .5 + at0 * .08); pop(c, at(p, p.facing, .45, 1.35), '#ff7a3a', .9 + at0 * .08, { lamp: false }); glowRing(c, p.pos, { color: '#ffa040', r0: .8, r: 2.6 + at0 * .3, life: .4, e: 1.4 }); }); tb += Math.max(.32, 1 - tb * .12); } } // (each heartbeat a flare in her chest, a ring of its light on the ground)
      c.at(.38, 'launch', () => {
        c.core.buff(c, { guard: .35, dur: 6, group: 'colossus', rank: 3 }, L('לב הקולוסוס', 'Colossus Heart'));
        shield(g, { pct: .15, time: 6 });
        c.kit.wall(p.pos, { color: '#ff7a3a', r0: .4, r1: 3, h: 1.6, layers: 3, life: .4 }); g.shake?.(.25);
        glowSparks(c, { x: p.pos.x, y: p.pos.y + 1.3, z: p.pos.z }, { color: '#ffa040', n: 14, speed: 4, life: .5 });
      });
      c.at(5, null, () => { lasting(c, stick(c.kit.telegraph(p.pos, { r: 5.5, life: .98, color: '#ff4a1a' }), p, .06), 1.2); play('sv4_024_rise', .9); });
      runStd(c, {
        impact(c, h, ctr, foes) {
          if (h.beu < 1) { glowRing(c, p.pos, { color: '#ff9a4a', r0: .4, r: 3, life: .3 }); return; }
          for (const e of foes) c.core.cc(c, e, { k: 'stun', dur: 1.2, elite: .5, boss: 0 });
          const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
          // the burst: the armour breaks outward in a wall of light, its shards flung, the ground cracked, a rune ring and the
          // ultimate's ray burst (its one big moment)
          c.kit.wall(P, { color: '#ffd090', r0: .8, r1: 6.5, h: 1.8, layers: 3, life: .55 });
          c.kit.groundMark(P, { kind: 'crack', r: 4.4, color: '#ff8a3a', life: 2.6 });
          c.kit.runeRing(P, { r: 6.2, life: .7, color: '#ffb050', spin: 1.2 });
          glowBurst(c, { x: P.x, y: P.y + 1.5, z: P.z }, { color: '#ffb050', size: 4.2, r: 5.5, n: 22, speed: 8, rays: 14 });
          glowSparks(c, { x: P.x, y: P.y + 1.3, z: P.z }, { color: '#e0a848', n: 16, speed: 7, up: 3.5, life: .8, size: .045 }); // (the cuirass's shards)
          g.flash?.(.12, '#ffd0a0'); g.shake?.(.55); g.hitstop?.(.08); play('sv4_024_burst');
        },
      });
    },
    sfx: {
      sv4_024_wake: { rv: .6, f(A, t) { A.tone(t, { w: 'sawtooth', fc: [[0, 55], [.6, 82]], a: .1, d: .6, v: .14, filt: ['lowpass', 500] }); A.metal(t + .35, 220, [1, 2.01, 3.1], [.4, .25, .1], [1, .6, .4], .1); } },
      sv4_024_beat: { rv: .3, f(A, t) { A.tone(t, { fc: [[0, 70], [.1, 40]], a: .002, d: .12, v: .7 }); A.tone(t + .13, { fc: [[0, 60], [.1, 35]], a: .002, d: .1, v: .45 }); } },
      sv4_024_rise: { rv: .5, f(A, t) { A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 300], [1, 2400]], a: .8, d: .2, v: .25 }); } },
      sv4_024_burst: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 90], [.5, 28]], a: .002, d: .55, v: 1 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1200, d: .5, v: 1 }); A.metal(t, 440, [1, 1.5, 2.3, 3.4], [.5, .35, .25, .12], [1.2, .9, .6, .4], .13); A.crk(t + .03, .4, [120, 15], .35, 2000); } },
    },
  },
};
