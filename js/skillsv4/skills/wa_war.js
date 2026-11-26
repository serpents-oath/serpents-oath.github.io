// WARRIOR: the behaviour of the 32 reworked skills (Roy 25.11, "Warrior & Archer Skill Redesign"). ONLINE ONLY.
// Every number is ../wa/war_data.js's (the one table); this file is what each skill DOES and how it looks. The entry format,
// the runner (skillstd.js runStd), the core (skillcore.js) and the looks (../vfx.js, glow.js: one shared particle draw, no
// model and no draw call of a skill's own unless said) are skills v4's. An effect that outlives its cast (a fissure, shields, a
// ring, summoned warriors, a form) runs on ../wa/prims.js persist: a fixed gameplay clock, never frames, ended with its time,
// her death or a change of realm. c.remote = another player's cast replayed here (net.js): looks only, no state.
// The passives (SKL-194, 195, 201) have no entry: ../wa/runtime.js holds them.
import { runStd, SURE_CRIT } from '../../skillstd.js';
import { audio } from '../../audio.js';
import { alive } from '../../skillcore.js';
import { rw } from '../rework.js';
import { WA_SFX } from '../wa/sfx.js';
import { pull } from '../prims.js';
import { glowArc, glowBeam, glowBurst, glowSparks, glowSmoke, groundLight, glowRing, glowDot, glowStreak, mote, pv, fade } from '../vfx.js';
import { bless } from '../../skillbook.js';
import { statLayerOf } from '../../rpg.js';
import { t } from '../../i18n.js';
import { hitR } from '../../hitbox.js';
import { WA_TX } from '../wa/runtime.js';
import { persist, every, ghost, isBoss, shove, slide, ringMotes, column, chest, gy, flat, rnd } from '../wa/prims.js';

const PI = Math.PI;
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const R = (spec) => rw(spec), E = (spec) => rw(spec).e, X = (spec) => rw(spec).x;
const mid = (e, y = 1.1) => ({ x: e.pos.x, y: e.pos.y + y, z: e.pos.z });
const ahead = (p, f, d, y = 0) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
// the struck foes' flash (a critical blow: a bigger white-gold flare)
const hitFx = (c, foes, color = '#ffe0a0', crit = false) => { for (const e of foes) { glowDot(c, mid(e), { color: crit ? '#fff4d0' : color, size: crit ? 2.1 : 1.3, life: crit ? .34 : .24, flare: true, e: crit ? 1.8 : 1.3 }); if (crit) glowSparks(c, mid(e), { color: '#ffd24a', n: 10, speed: 6 }); }
  play(foes.length ? (crit ? 'wa_crit' : 'wa_hit') : 'wa_thud', foes.length ? .8 : .4); };
const STEEL = '#dfe8f4', BRONZE = '#ffb060', EARTH = '#c89858', GOLD = '#ffd24a';

export default {
  // ================================================================================================ job 1
  // ---- WAR-01-01 Bronze Thrust: a thrust straight ahead, up to 3 in a narrow line
  'SKL-001': { e: E('WAR-01-01'), sfx: WA_SFX,
    run(c) { const p = c.p; play('wa_thrust', .8);
      c.at(.14, null, () => { const f = p.facing; glowStreak(c, chest(p, f, .4), f, { len: 3.4, color: BRONZE, size: .17, life: .16 }); glowBeam(c, chest(p, f, .5), ahead(p, f, 3.4, 1.1), { w: .45, color: BRONZE, life: .2, light: false }); });
      runStd(c, { impact: (c2, h, ctr, foes) => hitFx(c, foes, BRONZE) }); } },
  // ---- WAR-01-02 Iron Verdict: one strong blow on one monster, always critical
  'SKL-193': { e: E('WAR-01-02'),
    run(c) { const p = c.p; play('wa_heavy', .9);
      c.at(.12, null, () => glowArc(c, chest(p, p.facing, .2, 1.3), p.facing, { r0: .4, r1: 3, span: 2, roll: PI / 2.2, color: STEEL, head: .13, tail: 1.2, life: .45, n: 14 }));
      runStd(c, { impact: (c2, h, ctr, foes) => { hitFx(c, foes, STEEL, true); if (foes.length) c.g.shake?.(.16); } }); } },
  // ---- WAR-01-04 Crescent Slash: a broad slash, up to 4 in the arc ahead
  'SKL-004': { e: E('WAR-01-04'),
    run(c) { const p = c.p, f = p.facing; play('wa_swing', .9);
      c.at(.08, null, () => glowArc(c, ahead(p, f, -.3, .95), f, { r0: .55, r1: 3.6, span: 2.3, thick: 1, lift: .25, color: '#ffa04a', head: .2, tail: 1.6, hold: .08, life: .65, n: 22 }));
      runStd(c, { impact: (c2, h, ctr, foes) => hitFx(c, foes, '#ffc070') }); } },
  // ---- WAR-01-06 Bronze Aegis: 30 s of defense on herself
  'SKL-005': { e: E('WAR-01-06'),
    run(c) { const p = c.p, g = c.g; play('wa_rise', .8);
      runStd(c, { buff() { glowRing(c, p.pos, { color: BRONZE, r: 2.2, life: .5 }); for (let i = 0; i < 3; i++) ringMotes(g, p.pos, .9, 10, BRONZE, .3, .5 + i * .12, .3 + i * .55, i * .3, 1, 1.2); groundLight(c, p.pos, { color: BRONZE, r: 2.4, life: .7 }); } }); } },
  // ---- WAR-01-07 Earthscar: a slash into the ground, a long fissure ahead; what stands in it takes 4 ticks
  'SKL-196': { e: E('WAR-01-07'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-01-07'); play('wa_heavy', .9);
      runStd(c, { impact(c2, h, ctr, foes) {
        const o = { x: c.origin.x, y: c.origin.y, z: c.origin.z }, f = c.origin.f, G = ghost(c); hitFx(c, foes, EARTH); play('wa_quake', .7); g.shake?.(.2);
        for (let d = 1.2; d <= x.len; d += 2.3) { const P = { x: o.x + Math.sin(f) * d, y: 0, z: o.z + Math.cos(f) * d }; P.y = gy(g, P.x, P.z, o.y); c.kit.raw.groundMark(P, { kind: 'crack', r: 1.5, color: '#ff9a4a', life: x.ticks * x.every + .6 }); } // (3 decals for the 2 s it lasts)
        if (c.remote) return;
        // the fissure: 4 ticks half a second apart on whatever stands in it then (6 at most a tick)
        persist(g, x.ticks * x.every + .2, (st, dt) => {
          if ((st.b = (st.b || 0) + dt) > .07) { st.b = 0; const d = Math.random() * x.len, s = (Math.random() - .5) * x.width * .7; mote(g, o.x + Math.sin(f) * d + Math.cos(f) * s, o.y + .1, o.z + Math.cos(f) * d - Math.sin(f) * s, '#ff8a3a', .3, .5, 1, 1.1, 0, 1.6, 0); }
          return every(st, dt, x.every, x.ticks, (i) => { for (const e of G.core.targets({ kind: 'line', x: o.x, z: o.z, f, len: x.len, w: x.width, cap: x.cap, los: false })) G.core.strike(G, e, x.tickBeu, { phase: 'tick', from: o, knock: 0 }); });
        });
      } }); } },
  // ---- WAR-01-08 Recoil Strike: a blow that throws her own character 4 m back
  'SKL-197': { e: E('WAR-01-08'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-01-08'), f = p.facing; play('wa_swing', .9);
      c.at(.1, null, () => glowArc(c, chest(p, f, .1, 1), f, { r0: .5, r1: 3, span: 1.6, color: STEEL, head: .12, tail: 1.2, life: .4, n: 12 }));
      runStd(c, { impact(c2, h, ctr, foes) { hitFx(c, foes, STEEL); for (const e of foes) c.core.cc(c, e, { k: 'push', amt: x.push, elite: .5, boss: 0 }, p.pos);
        glowBurst(c, chest(p, f, .8), { color: '#fff0d0', size: 1.2, r: 1.6, n: 8 }); glowStreak(c, chest(p, f, 0, .4), f + PI, { len: x.back, color: '#c8d4e4', size: .22, life: x.backT });
        if (!c.remote) slide(g, f + PI, x.back, x.backT); } }); } },
  // ================================================================================================ job 2
  // ---- WAR-02-01 Phalanx Pierce: a heavy thrust, up to 6
  'SKL-198': { e: E('WAR-02-01'),
    run(c) { const p = c.p; play('wa_thrust', 1);
      c.at(.14, null, () => { const f = p.facing; glowStreak(c, chest(p, f, .4), f, { len: 4.6, color: GOLD, size: .24, life: .18, count: 3, fan: .05 }); glowBeam(c, chest(p, f, .5), ahead(p, f, 4.6, 1.1), { w: .8, color: GOLD, life: .26 }); });
      runStd(c, { impact: (c2, h, ctr, foes) => { hitFx(c, foes, GOLD); c.g.shake?.(.12); } }); } },
  // ---- WAR-02-02 Twin Verdict: a blow, a turn of the body, a second overhead blow on the same monster; both critical
  'SKL-199': { e: E('WAR-02-02'),
    run(c) { const p = c.p; play('wa_swing', .9);
      c.at(.1, null, () => glowArc(c, chest(p, p.facing, .1, 1), p.facing, { r0: .5, r1: 3, span: 2.2, color: STEEL, head: .12, tail: 1.2, life: .4, n: 12 }));
      c.at(.3, null, () => glowArc(c, chest(p, p.facing, 0, 1.1), p.facing, { r0: .4, r1: 2.2, span: PI * 2, color: '#b8c8e0', head: .26, tail: 1, life: .4, light: false })); // (the turn of her body)
      c.at(.54, null, () => { play('wa_heavy', 1); glowArc(c, chest(p, p.facing, .2, 1.4), p.facing, { r0: .4, r1: 3.1, span: 2.2, roll: PI / 2, color: '#fff4d8', head: .12, tail: 1.3, life: .45, n: 16 }); });
      runStd(c, { impact: (c2, h, ctr, foes, i) => { hitFx(c, foes, STEEL, true); if (foes.length && h.heavy) c.g.shake?.(.2); } }); } },
  // ---- WAR-02-03 Battle Fervor: 60 s of damage, herself only
  'SKL-200': { e: E('WAR-02-03'),
    run(c) { const p = c.p, g = c.g; play('wa_rise', .9); play('wa_fire', .5);
      runStd(c, { buff() { glowBurst(c, chest(p, 0, 0, 1), { color: '#ff7a3a', size: 1.8, r: 2.4, n: 16 }); for (let i = 0; i < 14; i++) { const a = Math.random() * PI * 2; mote(g, p.pos.x + Math.sin(a) * .5, p.pos.y + .2, p.pos.z + Math.cos(a) * .5, '#ff7a3a', .32, .7, 1, 1.3, 0, 2.6 + Math.random() * 1.5, 0); } } }); } },
  // ---- WAR-02-04 Lion's Leap: an 8 m jump toward the aim, movement only
  'SKL-009': { e: E('WAR-02-04'),
    run(c) { const p = c.p; play('wa_wind', .7); fixedAim(c, E('WAR-02-04').move);
      runStd(c, { dashStep: (c2, pos) => mote(c.g, pos.x, pos.y + .9, pos.z, GOLD, .5, .3, 1, .9), land: (c2, pos) => { { const A = c.point, rx = A ? A.x - p.pos.x : 0, rz = A ? A.z - p.pos.z : 0, rd = Math.hypot(rx, rz); if (rd > .01 && rd < 2) p.moveBy(rx, rz); } // (the leap's last frame: she lands on the 8 m mark itself, walls allowing)
        glowRing(c, pos, { color: EARTH, r: 2, life: .35 }); glowSmoke(c, pos, { n: 5, r: .9 }); play('wa_thud', .7); } }); } },
  // ---- WAR-02-05 Cyclone of Steel: a continuous spin; the blade strikes what it passes through, 4 times a monster at most
  'SKL-012': { e: E('WAR-02-05'), run(c) { spin(c, 'WAR-02-05', STEEL, null); } },
  // ---- WAR-02-07 Fortune's Pull: a coin; 50% that 2 to 6 nearby monsters are pulled together to one point
  'SKL-202': { e: E('WAR-02-07'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-02-07'), f = p.facing; play('wa_coin', .9);
      // the coin: up and down over her hand
      c.at(.05, null, () => { for (let i = 0; i < 10; i++) { const k = i / 10; mote(g, p.pos.x + Math.sin(f) * .5, p.pos.y + 1.4 + Math.sin(k * PI) * 1.9, p.pos.z + Math.cos(f) * .5, GOLD, .34, .16 + k * .05, i % 2 ? 4 : 1, 1.5); } });
      c.at(.5, 'impact', () => {
        const pt = ahead(p, f, x.to); pt.y = gy(g, pt.x, pt.z, p.pos.y);
        const win = rnd(g) < x.chance, n = x.min + Math.floor(rnd(g) * (x.max - x.min + 1));
        const foes = win ? c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: x.r, cap: n, los: false, filter: (e) => !isBoss(e) && !e.T?.turret }) : [];
        c.flags.coin = win ? 'heads' : 'tails'; c.flags.pulled = 0;
        if (foes.length < x.min) { // tails, or no cluster to gather: nothing is pulled, nothing is invented
          glowDot(c, chest(p, f, .5, 1.5), { color: '#8a8078', size: 1, life: .4 }); glowSmoke(c, chest(p, f, .5, 1.3), { n: 3, r: .3 }); play('wa_thud', .5); return; }
        play('wa_coin', 1); play('wa_wind', .8); glowBurst(c, { x: pt.x, y: pt.y + .6, z: pt.z }, { color: GOLD, size: 1.8, r: 2.4, n: 14 }); glowRing(c, pt, { color: GOLD, r0: x.r * .6, r: .6, life: .45 });
        for (const e of foes) { glowBeam(c, mid(e, .9), { x: pt.x, y: pt.y + .9, z: pt.z }, { w: .3, color: GOLD, life: .3, light: false, sparks: false }); }
        c.flags.pulled = pull(c, foes, pt, { amt: x.amt, elite: 1, boss: 0 });
      });
      c.finish(E('WAR-02-07').dur); } },
  // ---- WAR-02-08 Wrath of the Faultline (ULTIMATE): an earthquake in a large circle around her, 5 ticks
  'SKL-203': { e: E('WAR-02-08'),
    run(c) { const p = c.p, g = c.g, e = E('WAR-02-08'); play('wa_heavy', 1);
      runStd(c, { impact(c2, h, ctr, foes, i) {
        play('wa_quake', .8 + i * .05); g.shake?.(.22 + i * .05); glowRing(c, p.pos, { color: '#ff9a4a', r: e.radius, life: .45, w: .14 }); groundLight(c, p.pos, { color: '#ff8a3a', r: e.radius, life: .4 });
        for (let k = 0; k < 2; k++) { const a = Math.random() * PI * 2, d = 1 + Math.random() * (e.radius - 1.5), P = { x: p.pos.x + Math.sin(a) * d, y: 0, z: p.pos.z + Math.cos(a) * d }; P.y = gy(g, P.x, P.z, p.pos.y);
          c.kit.groundMark(P, { kind: 'crack', r: 1.2, color: '#ff9a4a', life: 1.4 }); column(g, P, 1.6, 4, '#ffb060', .4, .3, 1, 1.2); glowSmoke(c, P, { n: 2, r: .5 }); }
        for (const f of foes) glowDot(c, mid(f, .6), { color: '#ffc080', size: 1.1, life: .2 });
      } }); } },
  // ---- the passives: registered (the skills window, the trainer), never cast, never on the bar; what they do is ../wa/runtime.js
  'SKL-194': { e: E('WAR-01-03'), run() {} }, 'SKL-195': { e: E('WAR-01-05'), run() {} }, 'SKL-201': { e: E('WAR-02-06'), run() {} },
  // ================================================================================================ job 3
  // ---- WAR-03-01 Fourfold Assault: a four-part sword combo from different angles, four hits
  'SKL-204': { e: E('WAR-03-01'),
    run(c) { const p = c.p, hs = E('WAR-03-01').hits, rolls = [.5, -.6, 0, PI / 2];
      hs.forEach((h, i) => c.at(Math.max(0, h.at - .09), null, () => { play(i === 3 ? 'wa_heavy' : 'wa_swing', .8); glowArc(c, chest(p, p.facing, .1, 1.1), p.facing, { r0: .5, r1: 3.4, span: 1.9, roll: rolls[i], dir: i % 2 ? -1 : 1, color: i === 3 ? '#fff4d8' : STEEL, head: .1, tail: 1.2, life: .36, n: 10 }); }));
      runStd(c, { impact: (c2, h, ctr, foes) => { hitFx(c, foes, STEEL); if (h.heavy && foes.length) c.g.shake?.(.2); } }); } },
  // ---- WAR-03-02 Maelstrom Cleave: the larger, wider spin; what the blade passes through is slowed a little
  'SKL-205': { e: E('WAR-03-02'), run(c) { const x = X('WAR-03-02'); spin(c, 'WAR-03-02', '#9fe8ff', (f) => c.core.cc(c, f, { k: 'slow', amt: x.slow, dur: x.slowT, elite: 1, boss: .5 })); } },
  // ---- WAR-03-03 Phalanx Oath: +damage for the whole party nearby, 30 s
  'SKL-021': { e: E('WAR-03-03'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-03-03'); play('wa_rise', 1);
      runStd(c, { buff() { glowRing(c, p.pos, { color: GOLD, r: x.r, life: .7, w: .06 }); glowBurst(c, chest(p, 0, 0, 1.6), { color: GOLD, size: 2, r: 3, n: 18, rays: 6 });
        if (!c.remote) g.partyBuff?.send('wa_oath', { power: x.power, dur: x.dur, r: x.r, color: GOLD, label: R('WAR-03-03').name }); } }); } },
  // ---- WAR-03-04 Colossus Sundering: the weapon raised, grown huge, crashed down: a crater and cracks, up to 6 monsters
  'SKL-022': { e: E('WAR-03-04'),
    run(c) { const p = c.p, g = c.g, e = E('WAR-03-04'), x = X('WAR-03-04'), h = e.hits[0], f = p.facing; play('wa_rise', .6);
      // the blade of light grows over her for the wind-up, then falls
      for (let i = 0; i < 9; i++) c.at(.08 + i * .065, null, () => column(g, { x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z }, 1.2 + i * .7, 4 + i, '#fff0c8', .5 + i * .09, .16, 1, 1.2));
      c.at(h.at - .1, null, () => { play('wa_heavy', 1); const P = ahead(p, f, x.ahead); glowBeam(c, { x: p.pos.x, y: p.pos.y + 7.5, z: p.pos.z }, { x: P.x, y: P.y + .1, z: P.z }, { w: 1.9, color: '#fff0c8', reach: .09, life: .3 }); });
      c.at(h.at, 'hit', () => { const P = ahead(p, f, x.ahead); P.y = gy(g, P.x, P.z, p.pos.y); const hit = [];
        for (const fo of c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: e.radius, cap: e.cap, los: { x: p.pos.x, z: p.pos.z } })) if (c.core.strike(c, fo, h.beu, { phase: 'hit', heavy: true, from: P })) hit.push(fo);
        hitFx(c, hit, '#ffd8a0'); play('wa_quake', 1); g.shake?.(.42); if (hit.length) g.hitstop?.(.07);
        glowBurst(c, { x: P.x, y: P.y + .4, z: P.z }, { color: '#ffb060', size: 3, r: e.radius, n: 26, rays: 8 }); c.kit.groundMark(P, { kind: 'crack', r: e.radius * 1.05, color: '#ff9a4a', life: 1.8 }); glowSmoke(c, P, { n: 6, r: e.radius * .7 }); });
      c.finish(e.dur); } },
  // ---- WAR-03-05 Sanctuary of Steel: the sword planted, a personal bubble for 5 s: no monster enters, no damage inside
  'SKL-206': { e: E('WAR-03-05'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-03-05'); play('wa_heavy', .8);
      c.at(.3, 'launch', () => { const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; play('wa_rise', 1); glowBurst(c, { x: P.x, y: P.y + .5, z: P.z }, { color: '#bfe4ff', size: 2, r: x.r, n: 16 }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { sanctuary: 1 } });
        if (c.remote) { for (let i = 0; i < 3; i++) ringMotes(g, P, x.r * (1 - i * .22), 14, '#bfe4ff', .34, .6, .2 + i * .8, i * .2); return; }
        const W = g.sv4wa; W.sanctuary?.stop();
        const st = persist(g, x.dur, (s2, dt) => {
          const inside = flat(p.pos, P) < x.r; s2.inside = inside;
          if (inside) p.inv = Math.max(p.inv || 0, .12); // (unharmed only while she stands in it)
          for (const e of g.enemies || []) { // no monster inside: pushed to the rim (a boss is not moved: she is still unharmed)
            if (!alive(e)) continue; const R2 = x.r + hitR(e) * .6, dx = e.pos.x - P.x, dz = e.pos.z - P.z, d = Math.hypot(dx, dz);
            if (d < R2) { const k = d > .01 ? (R2 - d) / d : 0; if (d > .01) shove(g, e, dx * k, dz * k); else shove(g, e, R2, 0); }
          }
          if ((s2.b = (s2.b || 0) + dt) > .09) { s2.b = 0; const a0 = s2.t * .8; ringMotes(g, P, x.r, 12, '#bfe4ff', .3, .3, .12, a0, 1, .9); ringMotes(g, P, x.r * .8, 8, '#eaf6ff', .26, .3, 1.5, -a0, 1, .7); ringMotes(g, P, x.r * .42, 5, '#eaf6ff', .24, .3, 2.3, a0 * 1.4, 1, .6); column(g, P, 1.5, 3, '#fff4d8', .24, .2, 1, 1.1); }
        }, () => { if (W.sanctuary?.st === st) W.sanctuary = null; });
        W.sanctuary = { st, P, r: x.r, until: g.time + x.dur, stop: () => { st.life = 0; } };
      });
      c.finish(E('WAR-03-05').dur); } },
  // ---- WAR-03-06 Sixfold Aegis: 60 s, 6 small shields orbit her and damage the monsters they touch
  'SKL-018': { e: E('WAR-03-06'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-03-06'); play('wa_rise', .9);
      c.at(.15, 'launch', () => { glowRing(c, p.pos, { color: BRONZE, r: x.r + .6, life: .4 }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { aegis: x.shields } }); if (c.remote) return;
        const W = g.sv4wa, G = ghost(c); W.aegis?.stop();
        const st = persist(g, x.dur, (s2, dt) => {
          const a0 = s2.t * x.spin;
          if ((s2.b = (s2.b || 0) + dt) > .045) { s2.b = 0; for (let i = 0; i < x.shields; i++) { const a = a0 + i * 2 * PI / x.shields, sx = p.pos.x + Math.sin(a) * x.r, sz = p.pos.z + Math.cos(a) * x.r; mote(g, sx, p.pos.y + 1.05, sz, BRONZE, .44, .12, 1, 1.25); mote(g, sx, p.pos.y + 1.05, sz, '#fff0d0', .16, .12, 4, 1.2); } }
          if ((s2.q = (s2.q || 0) + dt) < x.every) return; s2.q -= x.every;
          // the touch, five times a second on the game clock; one monster is hurt at most once every perFoe s
          for (const e of g.enemies || []) { if (!alive(e) || e.peaceful || (e._waAeg || 0) > g.time) continue;
            const d = flat(e.pos, p.pos), er = hitR(e); if (d > x.r + x.touch + er || d < x.r - x.touch - er) continue;
            const ae = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); let near = false;
            for (let i = 0; i < x.shields && !near; i++) { const a = a0 + i * 2 * PI / x.shields; near = Math.hypot(p.pos.x + Math.sin(a) * x.r - e.pos.x, p.pos.z + Math.cos(a) * x.r - e.pos.z) < x.touch + er; }
            if (!near && d > 0 && ae === ae) continue;
            if (G.core.strike(G, e, x.beu, { phase: 'touch', knock: .15 })) { e._waAeg = g.time + x.perFoe; glowDot(g, mid(e), { color: '#ffe0a0', size: .9, life: .16, flare: true }); }
          }
        }, () => { if (W.aegis?.st === st) W.aegis = null; });
        W.aegis = { st, until: g.time + x.dur, stop: () => { st.life = 0; } };
      });
      c.finish(E('WAR-03-06').dur); } },
  // ---- WAR-03-07 Black Rift: a fast horizontal slash tears a black rift; a monster left under 5% HP is pulled in and dies (never a boss)
  'SKL-207': { e: E('WAR-03-07'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-03-07'), f = p.facing; play('wa_swing', 1); play('wa_void', .6);
      c.at(.08, null, () => { glowArc(c, chest(p, f, 0, 1.1), f, { r0: .6, r1: 4.4, span: 2.5, color: '#9a6aff', head: .1, tail: 1.6, hold: .2, life: .6, n: 18 });
        const a = { x: p.pos.x + Math.sin(f - 1) * 3.4, y: p.pos.y + 1.1, z: p.pos.z + Math.cos(f - 1) * 3.4 }, b = { x: p.pos.x + Math.sin(f + 1) * 3.4, y: p.pos.y + 1.1, z: p.pos.z + Math.cos(f + 1) * 3.4 };
        for (let i = 0; i <= 10; i++) { const k = i / 10; mote(g, a.x + (b.x - a.x) * k, a.y, a.z + (b.z - a.z) * k, '#1a0a2a', .7 - Math.abs(k - .5) * .7, .55, 3, 1); } });
      runStd(c, { impact(c2, h, ctr, foes) { hitFx(c, foes, '#c8a8ff');
        for (const e of foes) { if (!alive(e) || isBoss(e) || !(e.hp > 0) || e.hp >= e.maxHp * x.execute) continue;
          // swallowed: what is left of its life is taken (the rift, not a blow: no critical, no item effect)
          const P = mid(e); for (let i = 0; i < 10; i++) { const a2 = i * .63; mote(g, P.x + Math.sin(a2) * 1.2, P.y + Math.cos(a2 * 2) * .5, P.z + Math.cos(a2) * 1.2, '#9a6aff', .3, .3, 2, 1.2, -Math.sin(a2) * 4, 0, -Math.cos(a2) * 4); }
          c.core.emit('cc', { cast: c, e, k: 'execute' }); e.damage(e.hp * 12 + 10, p.pos, { skill: true, knock: 0, el: 'shadow' }); } } }); } },
  // ---- WAR-03-08 Brothers of the Phalanx (ULTIMATE): 2 warriors fight beside her for 3 minutes, each with 70% of her attack power
  'SKL-208': { e: E('WAR-03-08'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-03-08'); play('wa_summon', 1);
      c.at(.2, null, () => { for (const s of [-1, 1]) { const P = ahead(p, p.facing + s * 1.3, 1.8); glowRing(c, P, { color: GOLD, r: 1.4, life: .7 }); column(g, P, 2.2, 8, '#fff0c8', .5, .7, 1, 1.2); } });
      c.at(.5, 'launch', () => { c.core.emit('buff', { cast: c, dur: x.dur, bonus: { brothers: x.n } }); if (c.remote) return;
        const W = g.sv4wa, G = ghost(c); W.brothers?.stop();
        const B = [], ents = [];
        for (let i = 0; i < x.n; i++) { const s = i ? 1 : -1, P = ahead(p, p.facing + s * 1.3, 1.8), obj = pv('wa_hoplite', HOPLITE, HOP_PAL, { px: .085, opacity: .95 });
          B.push({ x: P.x, z: P.z, cd: .4 + i * .5, tgt: null, side: s, obj, swing: 0 }); ents.push(c.kit.raw.add(obj, x.dur + 1, () => {})); }
        const st = persist(g, x.dur, (s2, dt) => {
          const look = (s2.q = (s2.q || 0) + dt) >= .3; if (look) s2.q = 0;
          for (const b of B) {
            if (look || !alive(b.tgt)) { b.tgt = null; let best = x.seek + 1; for (const e of g.enemies || []) { if (!alive(e) || e.peaceful) continue; const d = flat(e.pos, p.pos) - hitR(e); if (d < best && !B.some((o) => o !== b && o.tgt === e && d > 2)) { best = d; b.tgt = e; } } if (!b.tgt) for (const e of g.enemies || []) if (alive(e) && !e.peaceful && flat(e.pos, p.pos) - hitR(e) < x.seek) { b.tgt = e; break; } }
            // where it wants to stand: in reach of its foe, else at her side
            const T2 = b.tgt, hx = T2 ? T2.pos.x : p.pos.x + Math.sin(p.facing + b.side * 1.6) * 1.6, hz = T2 ? T2.pos.z : p.pos.z + Math.cos(p.facing + b.side * 1.6) * 1.6;
            const dx = hx - b.x, dz = hz - b.z, d = Math.hypot(dx, dz), stopAt = T2 ? x.reach * .8 + hitR(T2) : .2;
            if (d > 22) { b.x = hx; b.z = hz; } else if (d > stopAt) { const stp = Math.min(d - stopAt, x.speed * dt); b.x += dx / d * stp; b.z += dz / d * stp; }
            b.cd -= dt; b.swing = Math.max(0, b.swing - dt);
            if (T2 && b.cd <= 0 && Math.hypot(T2.pos.x - b.x, T2.pos.z - b.z) <= x.reach + hitR(T2)) { b.cd = x.every; b.swing = .25; b.pos = b.pos || { x: 0, y: 0, z: 0 }; b.pos.x = b.x; b.pos.y = p.pos.y; b.pos.z = b.z;
              if (G.core.strike(G, T2, x.beu * x.share, { phase: 'summon', from: b.pos, knock: .2 })) { glowDot(g, mid(T2), { color: '#fff0c8', size: 1.2, life: .2, flare: true }); play('wa_hit', .45); } }
            const y = gy(g, b.x, b.z, p.pos.y); b.obj.position.set(b.x, y + 1.02 + Math.sin(s2.t * 3 + b.side) * .04 + (b.swing > 0 ? .12 : 0), b.z);
            const cam = g.skillFx?.camera; if (cam?.quaternion) b.obj.quaternion.copy(cam.quaternion);
            fade(b.obj, Math.min(1, s2.t / .4) * Math.min(1, (x.dur - s2.t) / .8));
            if ((b.m = (b.m || 0) + dt) > .16) { b.m = 0; mote(g, b.x, y + .15, b.z, GOLD, .5, .3, 7, .5); }
          }
        }, () => { for (const en of ents) en.kill(); if (W.brothers?.st === st) W.brothers = null; });
        W.brothers = { st, B, until: g.time + x.dur, stop: () => { st.life = 0; } };
      });
      c.finish(E('WAR-03-08').dur); } },
  // ================================================================================================ job 4
  // ---- WAR-04-01 Bastion of Heroes: a round arena for 20 s; she and the party inside it gain regeneration, power, max HP, 20% block
  'SKL-025': { e: E('WAR-04-01'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-04-01'); play('wa_rise', 1);
      c.at(.3, 'launch', () => { const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; glowRing(c, P, { color: GOLD, r: x.r, life: .6, w: .08 }); c.kit.raw.groundMark(P, { kind: 'shield', r: x.r, color: GOLD, life: x.dur }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { bastion: 1 } });
        if (c.remote) return;
        const W = g.sv4wa, gift = { power: x.power, hp: x.hp, regen: x.regen, block: x.block, hold: x.hold }; W.arena?.stop();
        const give = () => { if (flat(p.pos, P) < x.r) W.bastion(gift); g.partyBuff?.send('wa_bastion', { x: +P.x.toFixed(2), z: +P.z.toFixed(2), r: x.r, dur: x.hold, wa: { bastion: gift } }); };
        give();
        const st = persist(g, x.dur, (s2, dt) => {
          if ((s2.b = (s2.b || 0) + dt) > .1) { s2.b = 0; ringMotes(g, P, x.r, 16, GOLD, .34, .3, .1, s2.t * .3, 1, .9); const a = Math.random() * PI * 2, d = Math.random() * x.r; mote(g, P.x + Math.sin(a) * d, P.y + .1, P.z + Math.cos(a) * d, '#fff0c8', .2, .8, 1, .9, 0, 1.2, 0); }
          every(s2, dt, x.every, 1e9, give);
        }, () => { if (W.arena?.st === st) W.arena = null; });
        W.arena = { st, P, until: g.time + x.dur, stop: () => { st.life = 0; } };
      });
      c.finish(E('WAR-04-01').dur); } },
  // ---- WAR-04-02 Hexblade Onslaught: six fast sword blows, all six critical
  'SKL-209': { e: E('WAR-04-02'),
    run(c) { const p = c.p, hs = E('WAR-04-02').hits;
      hs.forEach((h, i) => c.at(Math.max(0, h.at - .07), null, () => { play(i === 5 ? 'wa_heavy' : 'wa_swing', .7); glowArc(c, chest(p, p.facing, .1, 1.1), p.facing, { r0: .5, r1: 3.4, span: 1.7, roll: [.6, -.6, .25, -.25, 1.1, PI / 2][i], dir: i % 2 ? -1 : 1, color: i === 5 ? '#fff4d8' : '#ffe0a0', head: .07, tail: 1.1, life: .28, n: 8 }); }));
      runStd(c, { impact: (c2, h, ctr, foes) => { hitFx(c, foes, GOLD, true); if (h.heavy && foes.length) c.g.shake?.(.22); } }); } },
  // ---- WAR-04-03 Girdle of Embers: 30 s, a ring of fire at her waist lightly burns the monsters it touches
  'SKL-210': { e: E('WAR-04-03'),
    run(c) { const p = c.p, g = c.g, x = X('WAR-04-03'); play('wa_rise', .7); play('wa_fire', .8);
      c.at(.15, 'launch', () => { glowBurst(c, chest(p, 0, 0, 1), { color: '#ff7a2a', size: 1.8, r: x.r, n: 16 }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { girdle: 1 } }); if (c.remote) return;
        const W = g.sv4wa, G = ghost(c); W.girdle?.stop();
        const st = persist(g, x.dur, (s2, dt) => {
          if ((s2.b = (s2.b || 0) + dt) > .06) { s2.b = 0; const a0 = s2.t * 3; for (let i = 0; i < 5; i++) { const a = a0 + i * 2 * PI / 5; mote(g, p.pos.x + Math.sin(a) * x.r * .42, p.pos.y + 1, p.pos.z + Math.cos(a) * x.r * .42, i % 2 ? '#ffb040' : '#ff6a1a', .34, .22, 1, 1.2, 0, .8, 0); } }
          every(s2, dt, x.every, 1e9, () => { let n = 0; for (const e of G.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: x.r, cap: 99, los: false })) if (G.core.strike(G, e, x.beu, { phase: 'tick', knock: 0, el: 'fire' })) n++; if (n) { ringMotes(g, p.pos, x.r, 12, '#ff7a2a', .4, .3, .4, s2.t); play('wa_fire', .35); } });
        }, () => { if (W.girdle?.st === st) W.girdle = null; });
        W.girdle = { st, until: g.time + x.dur, stop: () => { st.life = 0; } };
      });
      c.finish(E('WAR-04-03').dur); } },
  // ---- WAR-04-04 Crimson Wound: a strong blow on one monster that opens a bleed of 6 strong ticks; a blood drop marks it
  'SKL-028': { e: E('WAR-04-04'),
    run(c) { const p = c.p, g = c.g, d = E('WAR-04-04').dot; play('wa_swing', 1);
      c.at(.1, null, () => glowArc(c, chest(p, p.facing, .1, 1.1), p.facing, { r0: .5, r1: 3.1, span: 2, roll: -.4, color: '#ff4a4a', head: .1, tail: 1.3, life: .45, n: 12 }));
      runStd(c, { impact(c2, h, ctr, foes) { hitFx(c, foes, '#ff8a8a'); if (c.remote) return;
        for (const e of foes) persist(g, d.n * d.every + .4, (s2, dt) => { if (!alive(e)) return false; if ((s2.b = (s2.b || 0) + dt) > .1) { s2.b = 0; const y = e.pos.y + (e.T?.height || 1.8) + .55 + Math.sin(s2.t * 4) * .06; mote(g, e.pos.x, y, e.pos.z, '#e01828', .34, .14, 1, 1.3); mote(g, e.pos.x, y + .2, e.pos.z, '#e01828', .16, .14, 1, 1.2); if (Math.random() < .3) mote(g, e.pos.x, e.pos.y + 1, e.pos.z, '#a00818', .16, .5, 1, 1, 0, -2, 0); } }); } }); } },
  // ---- WAR-04-05 Spiral Cataclysm: a jump, a spiral spin in the air, a landing that strikes everything around (the old spiral leap's mechanics)
  'SKL-214': { e: E('WAR-04-05'),
    run(c) { const p = c.p, g = c.g, e = E('WAR-04-05'); play('wa_wind', 1); let n = 0;
      runStd(c, { dashStep(c2, pos) { n++; const a = n * .9; mote(g, pos.x + Math.sin(a) * 1.3, pos.y + (p.lift || 0) + 1, pos.z + Math.cos(a) * 1.3, STEEL, .5, .26, 1, 1.2); mote(g, pos.x - Math.sin(a) * 1.3, pos.y + (p.lift || 0) + 1, pos.z - Math.cos(a) * 1.3, '#fff0c8', .4, .26, 1, 1.1); },
        land(c2, pos) { play('wa_quake', 1); g.shake?.(.22); glowBurst(c, { x: pos.x, y: pos.y + .4, z: pos.z }, { color: '#fff0c8', size: 2.8, r: e.radius, n: 24, rays: 6 }); glowRing(c, pos, { color: STEEL, r: e.radius, life: .4, w: .14 }); c.kit.groundMark(pos, { kind: 'crack', r: e.radius * .8, color: '#e0b070', life: 1.5 }); },
        impact: (c2, h, ctr, foes) => hitFx(c, foes, STEEL) }); } },
  // ---- WAR-04-06 Dominion of Flying Blades (ULTIMATE): she sits; her weapons fly on their own and pierce every monster within 10 m
  'SKL-211': { e: E('WAR-04-06'),
    run(c) { const p = c.p, g = c.g, e = E('WAR-04-06'); play('wa_summon', .9);
      c.at(.1, null, () => { glowRing(c, p.pos, { color: STEEL, r: e.radius, life: .5, w: .05 }); for (let i = 0; i < 7; i++) { const a = i * 2 * PI / 7; column(g, { x: p.pos.x + Math.sin(a) * 1.1, y: p.pos.y + 1.4, z: p.pos.z + Math.cos(a) * 1.1 }, 1.1, 3, '#eaf2ff', .22, .5, 1, 1.3); } });
      runStd(c, { impact(c2, h, ctr, foes, i) { play('wa_swing', .9); if (foes.length) { play('wa_hit', .8); g.shake?.(.1); }
        const src = { x: p.pos.x, y: p.pos.y + 3.2, z: p.pos.z };
        for (const f of foes) { const a = i * 1.7 + f.pos.x; src.x = p.pos.x + Math.sin(a) * 1.4; src.z = p.pos.z + Math.cos(a) * 1.4; const P = mid(f); mote(g, src.x, src.y, src.z, '#eaf2ff', .22, .1, 2, 1.6, (P.x - src.x) / .1, (P.y - src.y) / .1, (P.z - src.z) / .1, .08); glowDot(c, P, { color: '#fff4d8', size: 1.1, life: .18, flare: true }); }
        for (let k = 0; k < 6; k++) { const a = i + k * PI / 3; mote(g, p.pos.x + Math.sin(a) * 2, p.pos.y + 2.6, p.pos.z + Math.cos(a) * 2, STEEL, .2, .3, 2, 1.3, Math.sin(a) * 26, -3, Math.cos(a) * 26, .12); } } }); } },
  // ================================================================================================ job 5
  // ---- WAR-05-01 Draconic Ascension / WAR-05-02 Eclipse Dragon: the dragon forms (her own permanent colour, rolled by the server)
  'SKL-212': { e: E('WAR-05-01'), run(c) { dragon(c, 'WAR-05-01', 'dragon'); } },
  'SKL-213': { e: E('WAR-05-02'), run(c) { dragon(c, 'WAR-05-02', 'eclipse'); } },
};

// ------------------------------------------------------------------------------------------------ shared behaviours
// the spin (Cyclone of Steel, Maelstrom Cleave): `turns` turns, the blade's sweep sampled `steps` times a turn on the cast's own
// clock; a foe is struck when the blade passes its bearing, once a turn, perFoe times at most a cast. after(e): its extra (a slow)
function spin(c, spec, color, after) {
  const p = c.p, g = c.g, e = E(spec), x = X(spec), beu = e.hits[0].beu, t0 = e.hits[0].at, half = PI / x.steps, step = x.turnT / x.steps;
  play('wa_wind', .8);
  for (let i = 0; i < x.turns; i++) {
    c.at(t0 + i * x.turnT, null, () => { glowArc(c, chest(p, p.facing, 0, 1), p.facing, { r0: .5, r1: e.radius + .3, span: PI * 2, color, head: x.turnT, tail: 1.3, life: x.turnT + .25, n: 10, follow: () => chest(p, p.facing, 0, 1) }); play('wa_swing', .6); });
    for (let j = 0; j < x.steps; j++) c.at(t0 + i * x.turnT + (j + .5) * step, 'tick', () => {
      const blade = c.origin.f + j * 2 * half, set = c.set('turn' + i), hit = [];
      for (const f of c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: e.radius, cap: e.cap, los: e.los === false ? false : undefined })) {
        if ((c.hitsOn.get(f) || 0) >= x.perFoe) continue;
        const d = flat(p.pos, f.pos), a = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z); let da = Math.abs(a - blade) % (2 * PI); if (da > PI) da = 2 * PI - da;
        if (d > .9 && da > half + .001) continue; // (a foe on top of her is in the blade's way whichever way it points)
        if (c.core.strike(c, f, beu, { set, phase: 'tick', knock: .1 })) { hit.push(f); after?.(f); }
      }
      if (hit.length) hitFx(c, hit, color);
    });
  }
  c.finish(Math.max(e.dur, t0 + x.turns * x.turnT + .15));
}
// a move of a fixed length: the aim becomes the point exactly `d` m toward where she aimed (the cursor) or faces, never a foe's feet
function fixedAim(c, d) {
  const o = c.origin; let dx = Math.sin(o.f), dz = Math.cos(o.f);
  if (c.aim) { const ax = c.aim.x - o.x, az = c.aim.z - o.z, ad = Math.hypot(ax, az); if (ad > .05) { dx = ax / ad; dz = az / ad; } }
  c.tgt = null; c.aim = { x: o.x + dx * d, y: o.y, z: o.z + dz * d };
}
// the summoned warrior: a small hoplite of light (one pooled sprite, one draw each; ../vfx.js pv)
const HOPLITE = ['....RR....', '...RRRR...', '...HHHH...', '...HFFH...', '...HFFH..S', '..BBBBBB.S', '.OOBBBBBBS', 'OOOOBBBB.S', 'OOOOBBBB.S', '.OOBBBB..S', '..BBBBBB.S', '..LL..LL.S', '..LL..LL..', '..LL..LL..', '.GGG..GGG.'];
const HOP_PAL = { R: '#e04a3a', H: '#f2c860', F: '#ffe6c0', B: '#f0b850', O: '#fff0c8', S: '#eaf2ff', L: '#e0a850', G: '#c88a3a' };
const DRAGON_HEX = { green: '#5ad86a', red: '#ff5a3a', blue: '#5aa8ff', yellow: '#ffd84a', purple: '#b070ff', black: '#2a2438', white: '#f4f0e4' };
const FORM_NAME = { green: ['ירוק', 'Green', 'Verde'], red: ['אדום', 'Red', 'Rojo'], blue: ['כחול', 'Blue', 'Azul'], yellow: ['צהוב', 'Yellow', 'Amarillo'], purple: ['סגול', 'Purple', 'Púrpura'], black: ['שחור', 'Black', 'Negro'], white: ['לבן', 'White', 'Blanco'] };
// the dragon forms: 120 s of speed, power, attack speed, defense, max HP and shorter cooldowns. The colour is the character's own,
// rolled ONCE by the server (runtime.js form); the first use plays the long reveal and only its end marks it revealed, so a cut
// reveal plays again with the SAME colour. One form at a time: the other is refused, nothing spent.
function dragon(c, spec, kind) {
  const p = c.p, g = c.g, x = X(spec), e = E(spec), big = kind === 'eclipse';
  if (c.remote) { play('wa_dragon', .5); c.at(.3, null, () => glowBurst(c, chest(p, 0, 0, 1.2), { color: big ? '#f4f0e4' : '#ff7a3a', size: 3, r: 4, n: 26, rays: 8 })); c.finish(e.dur); return; }
  const W = g.sv4wa, H = g.hero, back = () => { H.cds[c.id] = 0; H.mp = Math.min(H.maxMp, H.mp + (c.s?.mana || 0)); g.syncHud?.(true); };
  if (W.form) { back(); g.floatAt?.(p.pos, t(WA_TX.formBusy), 'miss', 2.9); c.flags.refused = 'form'; c.finish(.3); return; }
  play('wa_dragon', 1);
  const ask = W.form_(kind); W.forming = true;
  // the wind-up: grey light gathers (the colour is not shown before the server has said it)
  for (let i = 0; i < 8; i++) c.at(i * .08, null, () => ringMotes(g, p.pos, 2.6 - i * .28, 10, '#b8b0c8', .3, .3, .2 + i * .22, i * .5));
  c.at(.6, 'launch', async () => {
    const r = await ask; W.forming = false;
    if (!r || !DRAGON_HEX[r.color]) { back(); c.flags.refused = 'server'; return; }
    const hex = DRAGON_HEX[r.color], lit = r.color === 'black' ? '#8a6aff' : hex, reveal = r.first ? (big ? 2.6 : 2) : .5;
    const base = H.stats.power - (H.temp?.power || 0), mx0 = H.maxHp - (H.temp?.hp || 0) * (1 + (statLayerOf(H).hp || 0));
    bless(g, 'wa:form', { speed: x.speed, power: x.power * base, atkSpeed: x.atkSpeed, guard: x.guard }, x.dur, lit, t({ he: FORM_NAME[r.color][0], en: FORM_NAME[r.color][1] + ' Dragon', es: 'Dragón ' + FORM_NAME[r.color][2] }));
    c.core.emit('buff', { cast: c, dur: x.dur, bonus: { form: kind, color: r.color } });
    g.shake?.(big ? .4 : .3); play('wa_dragon', 1); play('wa_fire', .8);
    const st = persist(g, x.dur, (s2, dt) => {
      const T = s2.t, P = p.pos, f = p.facing;
      if (T < reveal) { // the reveal: the colour pours up round her (the first time: longer, taller, with rays)
        if ((s2.b = (s2.b || 0) + dt) > .05) { s2.b = 0; const k = T / reveal, n = r.first ? 10 : 6; ringMotes(g, P, 2.4 * (1 - k) + .5, n, lit, .46, .4, .2 + k * 3.2, T * 7, 1, 1.4); column(g, P, 1 + k * (r.first ? 6 : 3), 4, r.color === 'black' ? '#1a1028' : hex, .6, .25, r.color === 'black' ? 3 : 1, 1.3);
          if (r.first && Math.random() < .5) mote(g, P.x, P.y + 1.4, P.z, lit, .26, .4, 2, 1.6, (Math.random() - .5) * 22, 6 + Math.random() * 8, (Math.random() - .5) * 22, .16); }
        return;
      }
      // the reveal's end, once, at whatever frame passes it (never missed by an uneven frame): only now is the colour hers to see again
      if (!s2.done) { s2.done = true; glowBurst(g, { x: P.x, y: P.y + 1.2, z: P.z }, { color: lit, size: big ? 4.2 : 3.2, r: big ? 6 : 4.5, n: 30, rays: 10 }); g.shake?.(.3); if (r.first) W.form_(kind, true); }
      if ((s2.b = (s2.b || 0) + dt) > .07) { s2.b = 0; // the form: two wings of light behind her shoulders, a horned crown, embers
        const bx = -Math.sin(f), bz = -Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f), flap = Math.sin(T * 5) * .25;
        for (const sd of [-1, 1]) for (let i = 1; i <= (big ? 5 : 4); i++) { const u = i * .42, y = 1.5 + Math.sin(i * .7 + flap) * .55 + i * .08; mote(g, P.x + bx * (.25 + i * .08) + rx * sd * u, P.y + y, P.z + bz * (.25 + i * .08) + rz * sd * u, i % 2 || r.color !== 'black' ? lit : '#1a1028', .5 - i * .05, .16, r.color === 'black' && !(i % 2) ? 3 : 1, 1.2); }
        for (const sd of [-1, 1]) mote(g, P.x + rx * sd * .16, P.y + 2 + (big ? .12 : 0), P.z + rz * sd * .16, lit, .2, .16, 4, 1.4);
        if (Math.random() < .5) { const a = Math.random() * PI * 2; mote(g, P.x + Math.sin(a) * .6, P.y + .2, P.z + Math.cos(a) * .6, lit, .2, .7, 1, 1, 0, 1.6, 0); }
        if (big && Math.random() < .4) mote(g, P.x + (Math.random() - .5), P.y + 2.6, P.z + (Math.random() - .5), r.color === 'black' ? '#f4f0e4' : '#2a2438', .22, .5, r.color === 'white' ? 3 : 1, 1.1, 0, .8, 0);
      }
    }, () => { if (W.form?.st === st) { W.form = null; const b = (g.skillFx?.buffs || []).find((q) => q.id === 'wa:form'); if (b && b.until - (g.skillFx.now?.() ?? 0) > .5) b.until = 0; W.passives(); } });
    W.form = { st, kind, color: r.color, until: g.time + x.dur, cdr: x.cdr, hpAdd: x.hp * mx0 / (1 + (statLayerOf(H).hp || 0)), stop: () => { st.life = 0; } };
    W.passives();
  });
  c.finish(e.dur);
}
export { spin, hitFx, mid, ahead, play, fixedAim };
