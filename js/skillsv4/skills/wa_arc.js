// ARCHER: the behaviour of the 32 reworked skills (Roy 25.11, "Warrior & Archer Skill Redesign"). ONLINE ONLY.
// Every number is ../wa/arc_data.js's (the one table); the frame of this file is wa_war.js's (read its header).
// RANGE: every reach written in the table is a share of the base 18 m; ranged(c) scales the cast's own copy of its entry by the
// EFFECTIVE ARROW RANGE (the bow's reach with Farshot Mastery on it: ../wa/prims.js reach) before the runner reads it.
// The arrows are light (one shared particle draw): no model, no draw call a shot.
// The passives (SKL-218, 221) have no entry: ../wa/runtime.js holds them.
import { runStd } from '../../skillstd.js';
import { alive, blockedAt } from '../../skillcore.js';
import { rw } from '../rework.js';
import { glowArc, glowBeam, glowBurst, glowSparks, glowSmoke, groundLight, glowRing, glowDot, glowStreak, mote, pv, fade, foeAhead } from '../vfx.js';
import { t } from '../../i18n.js';
import { hitR } from '../../hitbox.js';
import { WA_TX } from '../wa/runtime.js';
import { persist, every, ghost, isBoss, shove, slide, ringMotes, column, chest, gy, flat, rnd, rk, reach, lane, nearest, arrowLight } from '../wa/prims.js';
import { hitFx, mid, ahead, play, fixedAim } from './wa_war.js';

const PI = Math.PI;
const E = (spec) => rw(spec).e, X = (spec) => rw(spec).x;
const ARROW = '#ffe9b0', WIND = '#bff0e0', FIRE = '#ff7a2a', ICE = '#7fd0ff', GOLD = '#ffd24a';
// the cast's own copy of its entry, its reach scaled by the effective arrow range (never the table's row itself)
function ranged(c) { const k = c.remote ? 1 : rk(c.g); if (k !== 1 && c.e.range) c.e = { ...c.e, range: c.e.range * k }; return c.e.range || 0; }
const bow = (p) => chest(p, p.facing, .55, 1.25);
// a shot's look: the arrow of light from the bow to a point
const shot = (c, to, color = ARROW, size = .16) => arrowLight(c.g, bow(c.p), to, color, size, Math.min(.2, .05 + flat(c.p.pos, to) / 110));
// the bouncing arrow (Ricochet Arrow, Sixfold Ricochet): after the first monster it flies on to the nearest it has not struck,
// `total` monsters in all, each bounce on the game clock (an arrow in flight is never cut by her next skill)
function ricochet(c, spec, first, color) {
  const x = X(spec), g = c.g; if (!first || c.remote) return;
  const G = ghost(c), seen = new Set([first]); let last = first;
  persist(g, x.total * x.hop + .2, (st, dt) => every(st, dt, x.hop, x.total - 1, () => {
    const n = nearest(G, last.pos, x.bounce, seen); if (!n) { st.n = x.total; return; }
    seen.add(n); arrowLight(g, mid(last), mid(n), color, .15, x.hop * .9);
    if (G.core.strike(G, n, x.nextBeu, { phase: 'bounce', from: last.pos })) { glowDot(g, mid(n), { color, size: 1.1, life: .2, flare: true }); play('wa_hit', .5); }
    last = n;
  }));
}

// Ember Quiver's hook, installed once: while the blessing holds, each hit of hers that lands (a skill's blow, an arrow: main.js
// hitEnemy / basicHit; never a burn tick, which goes straight to the monster) adds a stack and starts the four ticks over
function emberHook(g) {
  const W = g.sv4wa; if (W.emberHooked) return; W.emberHooked = true;
  const x = X('ARC-02-07'), spec = { kind: 'burn', n: x.ticks, every: x.every, beu: x.beu, rule: 'stack', max: x.max }, key = 'burn:' + rw('ARC-02-07').id;
  const wrap = (f0) => (e, ...r) => { const res = f0(e, ...r), B = W.ember;
    if (res === true && B && g.time < B.until && !W.quiet && alive(e)) { B.G.core.dot(B.G, e, spec); for (const s of e._sk || []) if (s.key === key) { s.owe = x.ticks; s.left = x.ticks; } }
    return res; };
  const same = g.basicHit === g.hitEnemy; g.hitEnemy = wrap(g.hitEnemy); g.basicHit = same ? g.hitEnemy : (typeof g.basicHit === 'function' ? wrap(g.basicHit) : g.basicHit);
}

export default {
  // ================================================================================================ job 1
  // ---- ARC-01-01 Piercing Precision: one powerful arrow at one monster, always critical
  'SKL-215': { e: E('ARC-01-01'),
    run(c) { ranged(c); play('wa_bow', .9);
      runStd(c, { impact: (c2, h, ctr, foes) => { if (foes[0]) shot(c, mid(foes[0]), '#fff4d0', .22); hitFx(c, foes, ARROW, true); } }); } },
  // ---- ARC-01-02 Linebreaker Arrow: one arrow through up to 3 monsters in a line
  'SKL-216': { e: E('ARC-01-02'),
    run(c) { const R = ranged(c), p = c.p; play('wa_bow', .9);
      runStd(c, { impact: (c2, h, ctr, foes) => { const f = c.origin.f, far = foes.length ? flat(p.pos, foes[foes.length - 1].pos) + 1.5 : R; shot(c, ahead(p, f, far, 1.2), ARROW, .18); hitFx(c, foes, ARROW); } }); } },
  // ---- ARC-01-03 Hunter's Focus: critical chance for 20 s
  'SKL-045': { e: E('ARC-01-03'),
    run(c) { const p = c.p; play('wa_rise', .7);
      runStd(c, { buff() { glowRing(c, p.pos, { color: GOLD, r: 1.8, life: .45 }); glowDot(c, chest(p, p.facing, .2, 1.65), { color: '#fff4c0', size: 1.2, life: .5, flare: true, e: 1.6 }); } }); } },
  // ---- ARC-01-04 Ricochet Arrow: one arrow that bounces, 4 monsters in all
  'SKL-217': { e: E('ARC-01-04'),
    run(c) { ranged(c); play('wa_bow', .9);
      runStd(c, { impact: (c2, h, ctr, foes) => { if (foes[0]) shot(c, mid(foes[0])); hitFx(c, foes, ARROW); ricochet(c, 'ARC-01-04', foes[0], ARROW); } }); } },
  // ---- ARC-01-06 Bow Rebuff: a blow with the bow itself that knocks one monster back (a boss is hurt, never moved)
  'SKL-219': { e: E('ARC-01-06'),
    run(c) { const p = c.p, x = X('ARC-01-06'); play('wa_swing', .9);
      c.at(.1, null, () => glowArc(c, chest(p, p.facing, .1, 1.1), p.facing, { r0: .4, r1: 2.6, span: 1.9, color: '#e8c890', head: .12, tail: 1.1, life: .38, n: 10 }));
      runStd(c, { impact: (c2, h, ctr, foes) => { hitFx(c, foes, '#ffe0a0'); for (const e of foes) if (c.core.cc(c, e, { k: 'push', amt: x.push, elite: 1, boss: 0 }, p.pos)) glowStreak(c, mid(e, .8), p.facing, { len: x.push * .6, color: '#fff0d0', size: .3, life: .2 }); } }); } },
  // ---- ARC-01-07 Triple Draw: 3 arrows at exactly the same point, three hits
  'SKL-220': { e: E('ARC-01-07'),
    run(c) { ranged(c); play('wa_bow', .9);
      runStd(c, { impact: (c2, h, ctr, foes, i) => { if (foes[0]) shot(c, mid(foes[0], 1.1 + (i - 1) * .04)); else if (c.markTgt && alive(c.markTgt)) shot(c, mid(c.markTgt)); hitFx(c, foes, ARROW); if (i < 2) play('wa_bow', .6); } }); } },
  // ================================================================================================ job 2
  // ---- ARC-02-01 Trident Volley: exactly 3 arrows, ahead and 45 degrees to each side; each stops in the first monster in its lane
  'SKL-222': { e: E('ARC-02-01'),
    run(c) { const R = ranged(c), p = c.p, x = X('ARC-02-01'), e = c.e, h = e.hits[0]; play('wa_bow', 1);
      c.at(h.at, 'hit', () => { const o = p.pos, f0 = p.facing, hit = [];
        for (const s of [0, -1, 1]) { const f = f0 + s * x.fan, t = lane(c, o.x, o.z, f, R, x.width, 1)[0];
          shot(c, t ? mid(t) : ahead(p, f, R, 1.2), ARROW, .18);
          if (t && c.core.strike(c, t, h.beu, { phase: 'hit', from: o })) hit.push(t); }
        hitFx(c, hit, ARROW); });
      c.finish(e.dur); } },
  // ---- ARC-02-02 Sixfold Ricochet: the bouncing arrow, 6 monsters in all
  'SKL-052': { e: E('ARC-02-02'),
    run(c) { ranged(c); play('wa_bow', 1);
      runStd(c, { impact: (c2, h, ctr, foes) => { if (foes[0]) shot(c, mid(foes[0]), WIND, .2); hitFx(c, foes, WIND); ricochet(c, 'ARC-02-02', foes[0], WIND); } }); } },
  // ---- ARC-02-03 Windstep: a quick 6 m evasive step, movement only
  'SKL-048': { e: E('ARC-02-03'),
    run(c) { const p = c.p; play('wa_wind', .7);
      runStd(c, { dashStep: (c2, pos) => mote(c.g, pos.x, pos.y + .8, pos.z, WIND, .55, .28, 1, .9), dashEnd: (c2, pos) => glowRing(c, pos, { color: WIND, r: 1.5, life: .3 }) }); } },
  // ---- ARC-02-04 Reversal Shot: a jump backward while firing; the monster hit walks the opposite way for 3 s
  'SKL-223': { e: E('ARC-02-04'),
    run(c) { ranged(c); const p = c.p, g = c.g, x = X('ARC-02-04'); play('wa_bow', .9); play('wa_wind', .5);
      c.at(.12, null, () => { if (!c.remote) slide(g, p.facing + PI, x.back, x.backT); glowStreak(c, chest(p, p.facing, 0, .4), p.facing + PI, { len: x.back, color: WIND, size: .24, life: x.backT }); });
      runStd(c, { impact: (c2, h, ctr, foes) => { if (foes[0]) shot(c, mid(foes[0]), WIND, .18); hitFx(c, foes, WIND);
        for (const e of foes) { if (isBoss(e) || c.remote) continue; const dur = x.dur * (e.elite || e.leader ? x.elite : 1); e._waRev = g.time + dur; c.core.emit('cc', { cast: c, e, k: 'reverse', dur });
          persist(g, dur, (st, dt) => { if (!alive(e) || e._waRev <= g.time) return false; if ((st.b = (st.b || 0) + dt) > .12) { st.b = 0; ringMotes(g, mid(e, (e.T?.height || 1.8) + .1), .35, 3, '#c8a8ff', .2, .25, 0, st.t * 6); } }); } } }); } },
  // ---- ARC-02-05 Frostfall Arrow: shot upward, it lands and lays a sheet of ice for 6 s; monsters slip on it
  'SKL-224': { e: E('ARC-02-05'),
    run(c) { ranged(c); const p = c.p, g = c.g, x = X('ARC-02-05'); play('wa_bow', .9);
      c.at(.2, null, () => arrowLight(g, bow(p), { x: p.pos.x, y: p.pos.y + 14, z: p.pos.z }, ICE, .2, .3));
      runStd(c, { impact(c2, h, P, foes) {
        arrowLight(g, { x: P.x, y: P.y + 14, z: P.z }, { x: P.x, y: P.y + .1, z: P.z }, ICE, .24, .16); play('wa_ice', .9); hitFx(c, foes, ICE);
        glowBurst(c, { x: P.x, y: P.y + .3, z: P.z }, { color: ICE, size: 1.8, r: x.r, n: 16 }); c.kit.groundMark(P, { kind: 'sigil', r: x.r, color: ICE, life: x.dur });
        if (c.remote) return;
        // the sheet: a monster on it reaches the pace it means to only slowly and glides on when it stops (a boss does not slip)
        persist(g, x.dur, (st, dt) => {
          if ((st.b = (st.b || 0) + dt) > .1) { st.b = 0; ringMotes(g, P, x.r, 10, ICE, .3, .3, .06, st.t * .4, 1, .7); const a = Math.random() * PI * 2, d = Math.random() * x.r; mote(g, P.x + Math.sin(a) * d, P.y + .08, P.z + Math.cos(a) * d, '#eaf8ff', .22, .4, 4, 1.1); }
          const k = 1 - Math.pow(1 - x.grip, dt * 4), keep = Math.pow(x.slide, dt);
          for (const e of g.enemies || []) {
            if (!alive(e) || isBoss(e) || e.T?.turret) continue;
            const s = e._waIce || (e._waIce = { x: 0, z: 0, vx: 0, vz: 0, until: 0 }), on = flat(e.pos, P) < x.r;
            if (on && s.until > g.time - .2 && dt > 0) { // its own step since the last frame: only part of it bites, the rest becomes glide
              const ox = e.pos.x - s.x, oz = e.pos.z - s.z, vx = ox / dt, vz = oz / dt;
              s.vx = (s.vx + (vx - s.vx) * k) * keep; s.vz = (s.vz + (vz - s.vz) * k) * keep;
              shove(g, e, s.vx * dt - ox, s.vz * dt - oz); e._waSlip = g.time + .3;
            } else if (!on) { s.vx = s.vz = 0; }
            if (on) s.until = g.time; s.x = e.pos.x; s.z = e.pos.z;
          }
        });
      } }); } },
  // ---- ARC-02-06 Hunter's Rain: 8 arrows shot upward that land around her; with monsters in range every arrow hits one
  'SKL-051': { e: E('ARC-02-06'),
    run(c) { const p = c.p, g = c.g, x = X('ARC-02-06'), e = c.e, h = e.hits[0]; play('wa_bow', 1);
      c.at(.15, null, () => { for (let i = 0; i < x.arrows; i++) arrowLight(g, bow(p), { x: p.pos.x + (Math.random() - .5) * 2, y: p.pos.y + 13, z: p.pos.z + (Math.random() - .5) * 2 }, ARROW, .14, .28); });
      let order = null;
      for (let i = 0; i < x.arrows; i++) c.at(x.first + i * x.every, 'tick', () => {
        // the targets are dealt once, in a shuffled round (fewer than 8 monsters: some are hit again); no monster: empty ground
        if (!order) { order = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: x.r, cap: 99, los: false }); for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(rnd(g) * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; } }
        let t = null; for (let k = 0; k < order.length && !t; k++) { const f = order[(i + k) % order.length]; if (alive(f)) t = f; }
        const a = Math.random() * PI * 2, d = Math.random() * x.r, to = t ? mid(t, .8) : { x: p.pos.x + Math.sin(a) * d, y: p.pos.y + .1, z: p.pos.z + Math.cos(a) * d };
        arrowLight(g, { x: to.x + .6, y: to.y + 12, z: to.z }, to, ARROW, .16, .12);
        if (t && c.core.strike(c, t, h.beu, { phase: 'tick', knock: .1 })) hitFx(c, [t], ARROW); else glowDot(c, to, { color: '#c8b890', size: .6, life: .2 });
      });
      c.finish(Math.max(e.dur, x.first + x.arrows * x.every + .2)); } },
  // ---- ARC-02-07 Ember Quiver: 30 s; every direct hit of hers adds a burn of 4 ticks, stacking 5 times
  'SKL-225': { e: E('ARC-02-07'),
    run(c) { const p = c.p, g = c.g, x = X('ARC-02-07'); play('wa_rise', .7); play('wa_fire', .7);
      c.at(.15, 'launch', () => {
        glowBurst(c, chest(p, 0, 0, 1.2), { color: FIRE, size: 1.6, r: 2, n: 14 }); if (c.remote) return;
        const W = g.sv4wa, G = ghost(c);
        W.ember?.stop(); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { ember: 1 } }); emberHook(g);
        const st = persist(g, x.dur, (s2, dt) => { if ((s2.b = (s2.b || 0) + dt) > .09) { s2.b = 0; const q = bow(p); mote(g, q.x, q.y - .1 + Math.random() * .3, q.z, FIRE, .26, .35, 1, 1.2, 0, 1.4, 0); } }, () => { if (W.ember?.st === st) W.ember = null; });
        W.ember = { st, G, until: g.time + x.dur, stop: () => { st.life = 0; W.ember = null; } };
      });
      c.finish(E('ARC-02-07').dur); } },
  // ---- ARC-02-08 Eagle of the Tempest (ULTIMATE): an arrow planted in the ground, an eagle dives from the sky: 10 monsters, 6 ticks
  'SKL-226': { e: E('ARC-02-08'),
    run(c) { ranged(c); const p = c.p, g = c.g, e = c.e; play('wa_bow', 1);
      runStd(c, {
        telegraph(c2, pt, life) { c.kit.telegraph(pt, { r: e.radius, life, color: WIND }); c.at(.25, null, () => { shot(c, { x: pt.x, y: pt.y + .2, z: pt.z }, '#fff4d0', .24); column(g, pt, 1.4, 4, '#fff4d0', .3, .6); });
          c.at(.62, null, () => { play('wa_eagle', 1); for (let i = 0; i < 12; i++) { const k = i / 12; mote(g, pt.x - 6 * (1 - k), pt.y + 16 * (1 - k) + 1, pt.z - 3 * (1 - k), i % 3 ? '#fff0c8' : '#c89858', .9 - k * .3, .2, 1, 1.4, 22, -58, 11, .12); } }); },
        impact(c2, h, P, foes, i) { play('wa_wind', .7); g.shake?.(.12 + i * .02); glowRing(c, P, { color: WIND, r: e.radius, life: .3, w: .12 }); if (i === 0) { glowBurst(c, { x: P.x, y: P.y + .5, z: P.z }, { color: '#fff0c8', size: 2.6, r: e.radius, n: 24, rays: 8 }); groundLight(c, P, { color: WIND, r: e.radius, life: 1.4 }); }
          for (let k = 0; k < 6; k++) { const a = i * 1.3 + k * PI / 3, d = e.radius * (.35 + .6 * ((k * 7 + i * 3) % 5) / 5); mote(g, P.x + Math.sin(a) * d, P.y + .5, P.z + Math.cos(a) * d, WIND, .5, .3, 1, 1.1, Math.cos(a) * 6, 2, -Math.sin(a) * 6); }
          for (const f of foes) glowDot(c, mid(f), { color: '#eafff4', size: 1, life: .18 }); },
      }); } },
  // ================================================================================================ job 3
  // ---- ARC-03-01 The Little Gatherers: 2 dwarves collect ground loot for her for a minute, within her arrow range
  'SKL-227': { e: E('ARC-03-01'),
    run(c) { const p = c.p, g = c.g, x = X('ARC-03-01'); play('wa_summon', .8);
      c.at(.3, 'launch', () => { for (const s of [-1, 1]) { const P = ahead(p, p.facing + s * 1.2, 1.4); glowRing(c, P, { color: '#c89858', r: .9, life: .5 }); glowSmoke(c, P, { n: 3, r: .4 }); }
        c.core.emit('buff', { cast: c, dur: x.dur, bonus: { gatherers: x.n } }); if (c.remote) return;
        const W = g.sv4wa; W.dwarves?.stop(); const D = [], ents = [];
        for (let i = 0; i < x.n; i++) { const s = i ? 1 : -1, P = ahead(p, p.facing + s * 1.2, 1.4), obj = pv('wa_dwarf', DWARF, DWARF_PAL, { px: .06 }); D.push({ x: P.x, z: P.z, side: s, obj, L: null, has: false, q: i * .2 }); ents.push(c.kit.raw.add(obj, x.dur + 1, () => {})); }
        const free = (L) => L && L.root?.parent && !L.away && L.id != null && L.n != null;
        const st = persist(g, x.dur, (s2, dt) => {
          const R = reach(g);
          for (const d of D) {
            if (d.L && (!free(d.L) || !(g.pickups || []).includes(d.L))) { if (d.L) d.L._waBy = null; d.L = null; d.has = false; }
            // a look for a drop every `look` s: the nearest to it that she may pick up, has room for, and no other gatherer holds
            if (!d.L && (d.q += dt) >= x.look) { d.q = 0; let best = 1e9;
              for (const L of g.pickups || []) { if (!free(L) || L._waBy || L.t < .5 || flat(L.pos, p.pos) > R || flat(L.pos, p.pos) < 1.4) continue; if (g.lootMayPick && !g.lootMayPick(L)) continue; if (g.satchelFits && !g.satchelFits(L.id, L.n)) continue;
                const dd = Math.hypot(L.pos.x - d.x, L.pos.z - d.z); if (dd < best) { best = dd; d.L = L; } }
              if (d.L) { d.L._waBy = d; d.has = false; } }
            const tx = d.L && !d.has ? d.L.pos.x : p.pos.x + Math.sin(p.facing + d.side * 2.2) * 1.1, tz = d.L && !d.has ? d.L.pos.z : p.pos.z + Math.cos(p.facing + d.side * 2.2) * 1.1;
            const dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz);
            if (dist > 30) { d.x = tx; d.z = tz; } else if (dist > .05) { const stp = Math.min(dist, x.speed * dt); d.x += dx / dist * stp; d.z += dz / dist * stp; }
            if (d.L && !d.has && Math.hypot(d.L.pos.x - d.x, d.L.pos.z - d.z) < x.reach) { d.has = true; W.stats.fetched = (W.stats.fetched || 0) + 1; }
            if (d.L && d.has) { // carried on its back; handed over at her feet, where the game's own pick-up takes it
              if (flat(d, p.pos) < 1.25) { d.L.pos.x = p.pos.x; d.L.pos.z = p.pos.z; d.L._waBy = null; d.L = null; d.has = false; }
              else { d.L.pos.x = d.x; d.L.pos.z = d.z; d.L.pos.y = gy(g, d.x, d.z, p.pos.y) + .5; } }
            const y = gy(g, d.x, d.z, p.pos.y); d.obj.position.set(d.x, y + .5 + Math.abs(Math.sin(s2.t * 9 + d.side)) * (dist > .1 ? .1 : 0), d.z);
            const cam = g.camera || g.cam?.camera; if (cam?.quaternion) d.obj.quaternion.copy(cam.quaternion);
            fade(d.obj, Math.min(1, s2.t / .3) * Math.min(1, (x.dur - s2.t) / .6));
          }
        }, () => { for (const d of D) if (d.L) d.L._waBy = null; for (const en of ents) en.kill(); if (W.dwarves?.st === st) W.dwarves = null; });
        W.dwarves = { st, D, until: g.time + x.dur, stop: () => { st.life = 0; } };
      });
      c.finish(E('ARC-03-01').dur); } },
  // ---- ARC-03-02 Deca Volley: 10 arrows at one monster, all critical
  'SKL-061': { e: E('ARC-03-02'), run(c) { volley(c, '#fff0c8'); } },
  // ---- ARC-03-03 Trailblazer's Boon / ARC-04-03 Path of the Golden Hunt: EXP for the party, 5 minutes; one EXP blessing at a time
  'SKL-228': { e: E('ARC-03-03'), run(c) { boon(c, 'ARC-03-03'); } },
  // ---- ARC-03-04 Veil of Misdirection: a debuff arrow; the monster, even a boss, cannot see where it attacks for 5 s
  'SKL-229': { e: E('ARC-03-04'),
    run(c) { const R = ranged(c), p = c.p, g = c.g, x = X('ARC-03-04'); play('wa_bow', .9); play('wa_void', .4);
      c.at(c.e.hits[0].at, 'hit', () => { const e = foeAhead(c, R);
        if (!e) { shot(c, ahead(p, p.facing, R, 1.2), '#b08aff'); return; }
        shot(c, mid(e), '#b08aff', .2); glowBurst(c, mid(e, (e.T?.height || 1.8)), { color: '#b08aff', size: 1.6, r: 1.6, n: 12 }); if (c.remote) return;
        e._waBlind = g.time + x.dur; e._waBr = x.off; e._waBw = x.turn; e._waBa = Math.random() * PI * 2; c.core.emit('cc', { cast: c, e, k: 'blind', dur: x.dur });
        persist(g, x.dur, (st, dt) => { if (!alive(e) || e._waBlind <= g.time) return false; if ((st.b = (st.b || 0) + dt) > .1) { st.b = 0; const y = e.pos.y + (e.T?.height || 1.8) + .15; ringMotes(g, { x: e.pos.x, y, z: e.pos.z }, .4, 4, '#3a1a5a', .34, .22, 0, st.t * 5, 3); mote(g, e.pos.x, y, e.pos.z, '#b08aff', .2, .14, 1, 1.1); } });
      });
      c.finish(c.e.dur); } },
  // ---- ARC-03-05 Aetos Companion: an eagle flies with her for 2 minutes and attacks monsters within her arrow range
  'SKL-230': { e: E('ARC-03-05'),
    run(c) { const p = c.p, g = c.g, x = X('ARC-03-05'); play('wa_summon', .8); play('wa_eagle', .9);
      c.at(.4, 'launch', () => { glowBurst(c, { x: p.pos.x, y: p.pos.y + x.hover, z: p.pos.z }, { color: '#fff0c8', size: 2, r: 2, n: 14 }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { eagle: 1 } }); if (c.remote) return;
        const W = g.sv4wa, G = ghost(c), gx = X('ARC-03-06'); W.eagle?.stop();
        const obj = pv('wa_eagle', EAGLE, EAGLE_PAL, { px: .075 }), ent = c.kit.raw.add(obj, x.dur + 1, () => {});
        const A = { x: p.pos.x, y: p.pos.y + x.hover, z: p.pos.z, cd: 1, tgt: null, dive: 0, kills: [], gather: false, L: null, has: false, struck: null };
        // the monster she struck last (her own blows, never the eagle's)
        const off = c.core.on((ev) => { if (ev.type === 'strike' && ev.r === true && ev.cast !== G && ev.e) A.struck = ev.e; });
        const st = persist(g, x.dur, (s2, dt) => {
          const R = reach(g); A.cd -= dt;
          if (A.cd <= 0 && !A.dive && !(A.L && A.has)) { A.cd = x.every; // a dive: the monster she struck last if it is still in her range, else the nearest to her
            let e = alive(A.struck) && flat(A.struck.pos, p.pos) <= R + hitR(A.struck) ? A.struck : null; if (!e) { let best = R + 1; for (const f of g.enemies || []) { if (!alive(f) || f.peaceful) continue; const d = flat(f.pos, p.pos) - hitR(f); if (d < best) { best = d; e = f; } } }
            if (e) { A.tgt = e; A.dive = .001; } }
          let tx = p.pos.x + Math.sin(s2.t * 1.3) * 1.6, ty = p.pos.y + x.hover + Math.sin(s2.t * 2) * .2, tz = p.pos.z + Math.cos(s2.t * 1.3) * 1.6;
          if (A.dive) { const e = A.tgt; if (!alive(e)) { A.dive = 0; A.tgt = null; } else { tx = e.pos.x; ty = e.pos.y + 1; tz = e.pos.z;
            if (Math.hypot(tx - A.x, tz - A.z) < .7 + hitR(e)) { A.dive = 0; W.quiet = true; let ok = false; try { ok = G.core.strike(G, e, x.beu, { phase: 'eagle', from: A, knock: .2 }); } finally { W.quiet = false; }
              if (ok) { glowDot(g, mid(e), { color: '#fff0c8', size: 1.3, life: .2, flare: true }); play('wa_hit', .5); if (e.dead || !(e.hp > 0)) A.kills.push({ x: e.pos.x, z: e.pos.z, t: g.time }); } A.tgt = null; } } }
          // Aetos the Gatherer: a drop that appears beside a monster the eagle killed is the eagle's to fetch
          if (A.gather && !A.dive) {
            if (A.L && !(A.L.root?.parent && (g.pickups || []).includes(A.L))) { A.L = null; A.has = false; }
            if (!A.L && (s2.q = (s2.q || 0) + dt) > .3) { s2.q = 0; while (A.kills.length && g.time - A.kills[0].t > 8) A.kills.shift();
              for (const L of g.pickups || []) { if (L._waSeen || L.id == null || L.away) continue; L._waSeen = true; if (g.lootMayPick && !g.lootMayPick(L)) continue;
                for (const k of A.kills) if (Math.hypot(L.pos.x - k.x, L.pos.z - k.z) < gx.near && g.time - k.t - L.t < gx.within) { L._waEagle = true; break; } }
              for (const L of g.pickups || []) if (L._waEagle && !L._waBy && L.root?.parent && (!g.satchelFits || g.satchelFits(L.id, L.n))) { A.L = L; L._waBy = A; A.has = false; break; } }
            if (A.L) { if (!A.has) { tx = A.L.pos.x; ty = A.L.pos.y + .6; tz = A.L.pos.z; if (Math.hypot(tx - A.x, tz - A.z) < .6) { A.has = true; W.stats.eagleFetched = (W.stats.eagleFetched || 0) + 1; } }
              else { tx = p.pos.x; ty = p.pos.y + 1.2; tz = p.pos.z; if (Math.hypot(tx - A.x, tz - A.z) < 1.1) { A.L.pos.x = p.pos.x; A.L.pos.z = p.pos.z; A.L._waBy = null; A.L._waEagle = false; A.L = null; A.has = false; } else { A.L.pos.x = A.x; A.L.pos.z = A.z; A.L.pos.y = A.y - .5; } } }
          }
          const dx = tx - A.x, dy = ty - A.y, dz = tz - A.z, d = Math.hypot(dx, dy, dz);
          if (d > 40) { A.x = tx; A.y = ty; A.z = tz; } else if (d > .01) { const stp = Math.min(d, (A.dive || A.L ? x.speed : x.speed * .5) * dt); A.x += dx / d * stp; A.y += dy / d * stp; A.z += dz / d * stp; }
          obj.position.set(A.x, A.y, A.z); const cam = g.camera || g.cam?.camera; if (cam?.quaternion) obj.quaternion.copy(cam.quaternion); obj.scale.setScalar(1 + Math.sin(s2.t * 10) * .06);
          fade(obj, Math.min(1, s2.t / .4) * Math.min(1, (x.dur - s2.t) / .8));
          if (A.dive && (s2.b = (s2.b || 0) + dt) > .04) { s2.b = 0; mote(g, A.x, A.y, A.z, '#fff0c8', .3, .16, 1, 1); }
        }, () => { off(); ent.kill(); if (A.L) A.L._waBy = null; if (W.eagle?.st === st) W.eagle = null; });
        W.eagle = { st, A, until: g.time + x.dur, stop: () => { st.life = 0; } };
      });
      c.finish(E('ARC-03-05').dur); } },
  // ---- ARC-03-06 Aetos the Gatherer: the eagle now flying also collects the loot of the monsters it kills itself
  'SKL-231': { e: E('ARC-03-06'),
    run(c) { const p = c.p, g = c.g; if (c.remote) { c.finish(.3); return; }
      const W = g.sv4wa, H = g.hero;
      if (!W.eagle) { H.cds[c.id] = 0; H.mp = Math.min(H.maxMp, H.mp + (c.s?.mana || 0)); g.syncHud?.(true); g.floatAt?.(p.pos, t(WA_TX.noEagle), 'miss', 2.9); c.flags.refused = 'eagle'; c.finish(.3); return; }
      play('wa_eagle', .8); play('wa_coin', .6);
      c.at(.2, 'launch', () => { const A = W.eagle?.A; if (!A) return; A.gather = true; c.core.emit('buff', { cast: c, dur: W.eagle.until - g.time, bonus: { gather: 1 } }); glowBurst(c, { x: A.x, y: A.y, z: A.z }, { color: GOLD, size: 1.6, r: 1.6, n: 12 }); });
      c.finish(E('ARC-03-06').dur); } },
  // ---- ARC-03-07 Twenty Winds: 20 arrows in all directions, each through up to 3 monsters, a light knockback
  'SKL-232': { e: E('ARC-03-07'),
    run(c) { const R = ranged(c), p = c.p, g = c.g, x = X('ARC-03-07'), h = c.e.hits[0]; play('wa_bow', 1); play('wa_wind', .9);
      c.at(h.at, 'hit', () => { const o = { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, f0 = p.facing, hit = [];
        glowRing(c, p.pos, { color: WIND, r: 4, life: .35, w: .08 });
        for (let i = 0; i < x.arrows; i++) { const f = f0 + i * 2 * PI / x.arrows; // (no shared set: a monster in two lanes takes both arrows)
          arrowLight(g, o, { x: o.x + Math.sin(f) * R, y: o.y, z: o.z + Math.cos(f) * R }, i % 2 ? WIND : ARROW, .15, .22);
          for (const e of lane(c, o.x, o.z, f, R, x.width, x.per)) if (c.core.strike(c, e, h.beu, { phase: 'hit', from: o, knock: .2 })) { hit.push(e); c.core.cc(c, e, { k: 'push', amt: x.push, elite: 1, boss: 0 }, o); } }
        hitFx(c, hit, WIND); });
      c.finish(c.e.dur); } },
  // ---- ARC-03-08 Triad of the Elements (ULTIMATE): a leap, 3 arrows of different elements at 3 areas around her, 8 ticks in each
  'SKL-233': { e: E('ARC-03-08'),
    run(c) { const p = c.p, g = c.g, x = X('ARC-03-08'), h = E('ARC-03-08').hits[0], f0 = p.facing; play('wa_wind', .9);
      const Z = x.zones.map(([el, color], i) => { const a = f0 + i * 2 * PI / 3, P = { x: p.pos.x + Math.sin(a) * x.dist, y: 0, z: p.pos.z + Math.cos(a) * x.dist }; P.y = gy(g, P.x, P.z, p.pos.y); return { el, color, P }; });
      for (const z of Z) c.kit.telegraph(z.P, { r: x.r, life: h.at, color: z.color });
      // the leap (a picture: her feet stay on the ground plane for every rule) and the three shots
      c.kit.add(null, h.at, (en, k) => { p.lift = Math.sin(PI * Math.min(1, k)) * 2.6; if (k >= .999) { p.lift = 0; return false; } }); c.liftOwner = true;
      Z.forEach((z, i) => c.at(.2 + i * .12, null, () => { play('wa_bow', .9); arrowLight(g, { x: p.pos.x, y: p.pos.y + 1.3 + (p.lift || 0), z: p.pos.z }, { x: z.P.x, y: z.P.y + .1, z: z.P.z }, z.color, .26, .2); }));
      for (let i = 0; i < x.ticks; i++) c.at(h.at + i * x.every, 'tick', () => { p.lift = 0;
        Z.forEach((z, zi) => { const fs = c.core.targets({ kind: 'circle', x: z.P.x, z: z.P.z, r: x.r, cap: x.cap, los: false }); let n = 0;
          for (const e of fs) if (c.core.strike(c, e, h.beu, { phase: 'tick', tick: zi * 256 + i, at: h.at + i * x.every, gap: x.every * .5, from: z.P, el: z.el, knock: .1 })) n++;
          if (i === 0) { play(z.el === 'fire' ? 'wa_fire' : z.el === 'ice' ? 'wa_ice' : 'wa_thunder', .8); glowBurst(c, { x: z.P.x, y: z.P.y + .4, z: z.P.z }, { color: z.color, size: 2.4, r: x.r, n: 18 }); groundLight(c, z.P, { color: z.color, r: x.r, life: x.ticks * x.every }); }
          ringMotes(g, z.P, x.r, 10, z.color, .34, .3, .1, i * .5);
          for (let k = 0; k < 4; k++) { const a = Math.random() * PI * 2, d = Math.random() * x.r, X2 = z.P.x + Math.sin(a) * d, Z2 = z.P.z + Math.cos(a) * d;
            if (z.el === 'fire') mote(g, X2, z.P.y + .1, Z2, z.color, .5, .5, 1, 1.2, 0, 2.6, 0); else if (z.el === 'ice') mote(g, X2, z.P.y + .2, Z2, '#eaf8ff', .34, .5, 4, 1.2); else column(g, { x: X2, y: z.P.y, z: Z2 }, 3.2, 4, z.color, .34, .12, 1, 1.5); }
          if (n && z.el === 'lightning') play('wa_thunder', .3); }); if (i === 0) g.shake?.(.25); });
      c.finish(Math.max(E('ARC-03-08').dur, h.at + x.ticks * x.every + .3)); } },
  // ================================================================================================ job 4
  // ---- ARC-04-01 Grove of Artemis: trees grow around her and attack monsters for 20 s; the 20 s cooldown starts when it ends
  'SKL-234': { e: E('ARC-04-01'),
    run(c) { const p = c.p, g = c.g, x = X('ARC-04-01'); play('wa_summon', .8); play('wa_wind', .6);
      c.at(.35, 'launch', () => { const P = { x: p.pos.x, y: p.pos.y, z: p.pos.z }; glowRing(c, P, { color: '#6fd070', r: x.r, life: .6, w: .06 }); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { grove: x.trees } }); if (c.remote) return;
        const W = g.sv4wa, G = ghost(c), H = g.hero, T = []; W.grove?.stop();
        for (let i = 0; i < x.trees; i++) { const a = i * 2 * PI / x.trees, X2 = P.x + Math.sin(a) * x.ring, Z2 = P.z + Math.cos(a) * x.ring; T.push({ x: X2, y: gy(g, X2, Z2, P.y), z: Z2 }); }
        const st = persist(g, x.dur, (s2, dt) => {
          const grow = Math.min(1, s2.t / .6);
          if ((s2.b = (s2.b || 0) + dt) > .13) { s2.b = 0; for (const q of T) { mote(g, q.x, q.y + .7 * grow, q.z, '#6a4420', .42, .2, 3, 1); mote(g, q.x, q.y + 1.5 * grow, q.z, '#6a4420', .34, .2, 3, 1); mote(g, q.x, q.y + 2.5 * grow, q.z, '#3fae4a', 1.25 * grow, .2, 3, 1); mote(g, q.x + .3, q.y + 2.9 * grow, q.z - .2, '#8fe08a', .6 * grow, .2, 1, .8); } }
          every(s2, dt, x.every, x.dur / x.every, () => { // a lash a second: at most `cap` monsters within r, each from the tree nearest to it
            const fs = G.core.targets({ kind: 'circle', x: P.x, z: P.z, r: x.r, cap: x.cap, los: false }); let n = 0;
            for (const e of fs) { let q = T[0], best = 1e9; for (const k of T) { const d = Math.hypot(k.x - e.pos.x, k.z - e.pos.z); if (d < best) { best = d; q = k; } }
              arrowLight(g, { x: q.x, y: q.y + 2.2, z: q.z }, mid(e, .8), '#8fe08a', .2, .12); if (G.core.strike(G, e, x.beu, { phase: 'tick', from: q, knock: .1, el: 'poison' })) n++; }
            if (n) play('wa_swing', .4); });
        }, (s2) => { if (W.grove?.st === st) W.grove = null; if (s2.t < x.dur - .05 && H.cds) H.cds[c.id] = Math.min(H.cds[c.id] || 0, x.cd); }); // (cut short: the 20 s count from that moment)
        W.grove = { st, P, until: g.time + x.dur, stop: () => { st.life = 0; } };
      });
      c.finish(E('ARC-04-01').dur); } },
  // ---- ARC-04-02 Twelvefold Judgment: 12 arrows at one monster, all critical
  'SKL-235': { e: E('ARC-04-02'), run(c) { volley(c, '#ffe9a0'); } },
  'SKL-236': { e: E('ARC-04-03'), run(c) { boon(c, 'ARC-04-03'); } },
  // ---- ARC-04-04 Three Tempests: exactly 3 arrows in random directions; each becomes a small tornado that pulls monsters in and tosses them up
  'SKL-237': { e: E('ARC-04-04'),
    run(c) { const p = c.p, g = c.g, x = X('ARC-04-04'), h = E('ARC-04-04').hits[0]; play('wa_bow', 1); play('wa_wind', .8);
      const o = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, Tn = [];
      for (let i = 0; i < x.n; i++) { const a = p.facing + (c.remote ? Math.random() : rnd(g)) * PI * 2; let d = x.travel; for (let s = .5; s <= x.travel; s += .5) if (blockedAt(g, o.x + Math.sin(a) * s, o.z + Math.cos(a) * s)) { d = Math.max(.5, s - .6); break; }
        const P = { x: o.x + Math.sin(a) * d, y: 0, z: o.z + Math.cos(a) * d }; P.y = gy(g, P.x, P.z, o.y); Tn.push(P); }
      c.flags.eyes = Tn;
      c.at(.25, 'launch', () => { for (const P of Tn) arrowLight(g, bow(p), { x: P.x, y: P.y + .3, z: P.z }, WIND, .2, h.at - .3); if (c.remote) return;
        const G = ghost(c);
        persist(g, h.at - .25 + x.dur + .2, (st, dt) => {
          if (st.t < h.at - .25) return;
          if ((st.b = (st.b || 0) + dt) > .05) { st.b = 0; for (const P of Tn) for (let k = 0; k < 3; k++) { const hh = Math.random() * 3.4, a = st.t * 9 + k * 2.1 + hh * 2, rr = .4 + hh * .55; mote(g, P.x + Math.sin(a) * rr, P.y + hh, P.z + Math.cos(a) * rr, k ? '#d8fff0' : '#9fd8c8', .4 + hh * .1, .2, 1, .9); } }
          st.a2 = (st.a2 ?? x.every) + dt; // (the first tick as the whirlwinds form, then one a second: 4 in all)
          while (st.a2 >= x.every && st.n < x.dur / x.every) { st.a2 -= x.every; const i = st.n++, seen = new Set(); play('wa_wind', .5);
            // one tick of the three: a monster inside two whirlwinds is hurt once (the first that holds it), drawn to that one's eye
            for (const P of Tn) for (const e of G.core.targets({ kind: 'circle', x: P.x, z: P.z, r: x.r, cap: x.cap, los: false, not: seen })) { seen.add(e);
              G.core.strike(G, e, x.beu, { phase: 'tick', from: P, knock: 0 });
              if (!alive(e) || isBoss(e)) continue; const dx = P.x - e.pos.x, dz = P.z - e.pos.z, d = Math.hypot(dx, dz), m = Math.min(x.pull, Math.max(0, d - .4));
              if (m > 0) shove(g, e, dx / d * m, dz / d * m); if (!e.T?.heavy) { e.vy = x.lift; e.flinch = .4; } // (thrown up: a picture; it is struck on the ground plane as ever)
              G.core.emit('cc', { cast: G, e, k: 'tempest' }); } }
        });
      });
      c.finish(E('ARC-04-04').dur); } },
  // ---- ARC-04-05 Threads of the Hunt: the target, even a boss, takes 10% more damage and is snared for 10 s
  'SKL-238': { e: E('ARC-04-05'),
    run(c) { ranged(c); const g = c.g, x = X('ARC-04-05'); play('wa_bow', .9);
      runStd(c, { impact(c2, h, ctr, foes) { if (foes[0]) shot(c, mid(foes[0]), '#d8f4ff', .2); hitFx(c, foes, '#d8f4ff'); if (c.remote) return;
        for (const e of foes) { if (!alive(e)) continue; e._waVuln = g.time + x.dur; e._waVulnK = 1 + x.vuln; e.slowBy?.(isBoss(e) ? x.bossSnare : x.snare, x.dur); c.core.emit('cc', { cast: c, e, k: 'threads', dur: x.dur });
          persist(g, x.dur, (st, dt) => { if (!alive(e) || e._waVuln <= g.time) return false; if ((st.b = (st.b || 0) + dt) > .1) { st.b = 0; const hh = (e.T?.height || 1.8); for (let k = 0; k < 3; k++) { const a = st.t * 3 + k * 2.1, y = e.pos.y + .2 + ((st.t * .7 + k * .33) % 1) * hh; mote(g, e.pos.x + Math.sin(a) * (hitR(e) + .15), y, e.pos.z + Math.cos(a) * (hitR(e) + .15), '#d8f4ff', .16, .25, 1, 1.2); } } }); } } }); } },
  // ---- ARC-04-06 Artemis' Wrath (ULTIMATE): Artemis appears for a moment and rains arrows around her: 16 ticks
  'SKL-239': { e: E('ARC-04-06'),
    run(c) { const p = c.p, g = c.g, e = E('ARC-04-06'); play('wa_summon', 1);
      // the goddess: a tall figure of silver light behind her for the cast
      c.kit.add(null, e.dur, (en, k, dt) => { if ((en.b = (en.b || 0) + dt) < .06) return; en.b = 0; const f = p.facing, bx = p.pos.x - Math.sin(f) * 1.6, bz = p.pos.z - Math.cos(f) * 1.6, y = p.pos.y, a = Math.min(1, k * 6) * Math.min(1, (1 - k) * 6);
        if (a <= 0) return; column(g, { x: bx, y, z: bz }, 4.2, 7, '#eaf2ff', .8 * a, .14, 1, 1); mote(g, bx, y + 4.7, bz, '#fff4d8', .9 * a, .14, 1, 1.3); mote(g, bx, y + 5.3, bz, GOLD, .5 * a, .14, 4, 1.4);
        for (let i = 0; i < 5; i++) { const q = -1 + i * .5; mote(g, bx + Math.cos(f) * 1.1 + Math.sin(f) * .3, y + 3.4 + q * .7, bz - Math.sin(f) * 1.1 + Math.cos(f) * .3 - Math.abs(q) * .3, GOLD, .26 * a, .14, 1, 1.3); } });
      runStd(c, { impact(c2, h, P, foes, i) { if (i % 4 === 0) { play('wa_bow', .8); g.shake?.(.08); } if (foes.length && i % 2 === 0) play('wa_hit', .5);
        for (let k = 0; k < 14; k++) { const a = Math.random() * PI * 2, d = Math.sqrt(Math.random()) * e.radius, X2 = p.pos.x + Math.sin(a) * d, Z2 = p.pos.z + Math.cos(a) * d; mote(g, X2 + .8, p.pos.y + 9, Z2, k % 3 ? '#eaf2ff' : GOLD, .16, .16, 2, 1.5, -5, -56, 0, .1); }
        if (i % 3 === 0) glowRing(c, p.pos, { color: '#eaf2ff', r: e.radius, life: .3, w: .06 });
        for (const f of foes) glowDot(c, mid(f), { color: '#fff4d8', size: .9, life: .14 }); } }); } },
  // ================================================================================================ job 5
  // ---- ARC-05-01 Voidstring: an arrowless shot; the string releases a black hole that pulls monsters in: exactly 10 ticks
  'SKL-240': { e: E('ARC-05-01'),
    run(c) { ranged(c); const p = c.p, g = c.g, x = X('ARC-05-01'), e = c.e, h = e.hits[0]; play('wa_void', 1);
      runStd(c, {
        windup() { c.at(.15, null, () => { const P = c.point; if (P) arrowLight(g, bow(p), { x: P.x, y: P.y + 1.4, z: P.z }, '#9a6aff', .3, h.at - .2); }); },
        impact(c2, hh, P, foes, i) { if (i === 0) c.kit.groundMark(P, { kind: 'sigil', r: x.r, color: '#7a4aff', life: x.ticks * x.every + .3 }); if (i % 3 === 0) play('wa_void', .5);
          mote(g, P.x, P.y + 1.4, P.z, '#120818', 2.4, x.every + .1, 3, 1); mote(g, P.x, P.y + 1.4, P.z, '#9a6aff', 2.9, x.every, 1, .5);
          for (let k = 0; k < 10; k++) { const a = i * .9 + k * PI / 5, r = x.r * (.5 + .5 * ((k * 3 + i) % 4) / 4); mote(g, P.x + Math.sin(a) * r, P.y + .4 + (k % 3) * .7, P.z + Math.cos(a) * r, '#b08aff', .24, .3, 2, 1.2, -Math.sin(a) * r * 2.6 + Math.cos(a) * 3, 0, -Math.cos(a) * r * 2.6 - Math.sin(a) * 3, .1); }
          if (c.remote) return;
          for (const f of c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: x.r, cap: x.cap, los: false })) { if (isBoss(f)) continue; const dx = P.x - f.pos.x, dz = P.z - f.pos.z, d = Math.hypot(dx, dz), m = Math.min(x.pull, Math.max(0, d - .5)); if (m > 0 && shove(g, f, dx / d * m, dz / d * m)) c.core.emit('cc', { cast: c, e: f, k: 'void' }); } },
      }); } },
  // ---- ARC-05-02 Heaven's Thunderfall: an arrowless shot upward; storm clouds rain lightning arrows (direct volleys) and charge
  // the ground (its own 4 ticks on every monster that touches it, once a cast): two channels that both hurt the same monster
  'SKL-241': { e: E('ARC-05-02'),
    run(c) { const R = ranged(c), p = c.p, g = c.g, x = X('ARC-05-02'), e = c.e; play('wa_bow', .8);
      const P = c.aimPoint(R); c.point = P; const on = new Map(); // monster -> the ground ticks it has taken and when the next falls
      c.at(.15, null, () => arrowLight(g, bow(p), { x: p.pos.x, y: p.pos.y + 15, z: p.pos.z }, '#bfe4ff', .26, .3));
      c.at(.45, null, () => { play('wa_thunder', 1); c.kit.telegraph(P, { r: x.r, life: .3, color: '#bfe4ff' }); c.kit.groundMark(P, { kind: 'sigil', r: x.r, color: '#8fc8ff', life: x.dur + .6 }); });
      // the clouds and the charged ground, for as long as it lasts (a field on the ground: her next skill does not cut it)
      c.kit.add(null, e.hits[0].at + x.dur, (en, k, dt) => { if (en.t < .45 || (en.b = (en.b || 0) + dt) < .09) return; en.b = 0;
        for (let i = 0; i < 4; i++) { const a = en.t * .3 + i * PI / 2, r = x.r * .55; mote(g, P.x + Math.sin(a) * r, P.y + 8.5 + Math.sin(en.t + i) * .3, P.z + Math.cos(a) * r, '#4a5068', 3.6, .3, 3, 1); }
        const a = Math.random() * PI * 2, d = Math.random() * x.r; mote(g, P.x + Math.sin(a) * d, P.y + .1, P.z + Math.cos(a) * d, '#bfe4ff', .3, .2, 4, 1.3); ringMotes(g, P, x.r, 8, '#8fc8ff', .26, .2, .08, en.t); }).launched = true;
      // DIRECT: 12 volleys of lightning arrows, each striking at most dCap monsters in the storm
      c.pulses(e.hits[0].at, x.direct, x.dEvery, 'tick', (i) => { const fs = c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: x.r, cap: x.dCap, los: false });
        if (i % 2 === 0) play('wa_thunder', .5); if (i % 3 === 0) g.shake?.(.1);
        for (const f of fs) { column(g, { x: f.pos.x, y: f.pos.y, z: f.pos.z }, 8, 8, '#eaf6ff', .4, .12, 1, 1.7); c.core.strike(c, f, x.dBeu, { phase: 'direct', from: P, knock: .1 }); }
        for (let k = fs.length; k < 3; k++) { const a = Math.random() * PI * 2, d = Math.random() * x.r; column(g, { x: P.x + Math.sin(a) * d, y: P.y, z: P.z + Math.cos(a) * d }, 8, 6, '#bfe4ff', .3, .12, 1, 1.3); } });
      // GROUND: sampled ten times a second on the cast's clock; a monster's 4 ticks run on from its first touch, half a second apart
      const g0 = e.hits[1].at, n = Math.ceil((x.dur + x.ground * x.gEvery) / .1);
      c.pulses(g0, n, .1, 'tick', (i) => { const T = g0 + i * .1;
        if (T <= g0 + x.dur) for (const f of c.core.targets({ kind: 'circle', x: P.x, z: P.z, r: x.r, cap: 99, los: false })) if (!on.has(f)) on.set(f, { n: 0, next: T });
        for (const [f, s] of on) if (s.n < x.ground && T >= s.next - 1e-6) { s.n++; s.next += x.gEvery; if (c.core.strike(c, f, x.gBeu, { phase: 'ground', from: f.pos, knock: 0 })) mote(g, f.pos.x, f.pos.y + .2, f.pos.z, '#8fc8ff', .9, .2, 7, 1.2); } });
      c.finish(g0 + n * .1 + .2); } },
  // ---- the passives: registered (the skills window, the trainer), never cast, never on the bar; what they do is ../wa/runtime.js
  'SKL-218': { e: E('ARC-01-05'), run() {} }, 'SKL-221': { e: E('ARC-01-08'), run() {} },
};
// ------------------------------------------------------------------------------------------------ shared behaviours
// the rapid volley (Deca Volley, Twelvefold Judgment): every arrow at the one monster, every one a critical blow
function volley(c, color) { ranged(c); play('wa_bow', .9);
  runStd(c, { impact: (c2, h, ctr, foes, i) => { const e = foes[0] || (alive(c.markTgt) ? c.markTgt : null); if (e) shot(c, mid(e, .9 + (i % 4) * .12), color, .15); if (foes.length) { glowDot(c, mid(e), { color: '#fff4d0', size: 1.5, life: .16, flare: true, e: 1.5 }); if (i % 3 === 0) play('wa_crit', .5); } if (i % 2) play('wa_bow', .45); } }); }
// the EXP boons: the party near her when it is cast (partybuff.js), herself at once; one EXP blessing at a time, the stronger stays
function boon(c, spec) { const p = c.p, g = c.g, x = X(spec); play('wa_rise', 1); play('wa_coin', .6);
  c.at(.3, 'launch', () => { glowRing(c, p.pos, { color: GOLD, r: x.r, life: .8, w: .05 }); glowBurst(c, chest(p, 0, 0, 1.8), { color: GOLD, size: 2, r: 3, n: 16, rays: 6 }); if (c.remote) return;
    c.flags.boon = g.sv4wa.expBoon(x.exp, x.dur); c.core.emit('buff', { cast: c, dur: x.dur, bonus: { exp: x.exp }, refused: !c.flags.boon });
    g.partyBuff?.send('wa_exp', { r: x.r, dur: x.dur, wa: { exp: x.exp } }); });
  c.finish(E(spec).dur); }
// the gatherers and the eagle: small pooled sprites (one draw each; ../vfx.js pv), turned to the camera
const DWARF = ['...RR...', '..RRRR..', '..RRRR..', '.SFFFFS.', '.SFWWFS.', '..WWWW.K', '.GGWWGKK', 'GGGGGGKK', 'GGGGGG.K', '.GG.GG..', '.BB.BB..'];
const DWARF_PAL = { R: '#c83a2a', S: '#f0c8a0', F: '#f0c8a0', W: '#f4f0e4', G: '#5a8a4a', B: '#5a3a20', K: '#8a6a3a' };
const EAGLE = ['W.............W', 'WW...........WW', '.WWW.......WWW.', '.BWWWW...WWWWB.', '..BBWWWHWWWBB..', '...BBBHHHBBB...', '.....BHYHB.....', '......BYB......', '......B.B......', '.....T...T.....'];
const EAGLE_PAL = { W: '#f4f0e4', B: '#8a5a30', H: '#fff8e8', Y: '#ffc83a', T: '#e0a030' };
export { ranged, shot, bow, ricochet };
