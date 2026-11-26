// WARRIOR & ARCHER REWORK (Roy 25.11): the primitives the 64 skills share. ONLINE ONLY (loaded with skills v4).
//   persist(g, life, upd, end)   an effect that outlives its cast (a field, a summon, a blessing's ring): ONE list, stepped by
//                                 one updater (runtime.js), ended with its time, her death or a change of realm. upd(st, dt)
//                                 returns false to end it early; end(st) runs once however it ends.
//   every(st, dt, s, n, fn)      a fixed gameplay clock inside it: fn(i) once per `s` seconds, n times at most, the same count at
//                                 30, 60 or 120 frames a second (Roy: ticks are never frames, never particles)
//   ghost(c)                     the cast's stand-in for blows that land after the cast ended (skillcore.js strike refuses a
//                                 finished cast): same skill, same scaling, its own hit ledger
//   reach(g) / rk(g)             the EFFECTIVE ARROW RANGE (the bow's reach with Farshot Mastery on it) and its share of the
//                                 base 18 m the archer's table was written for
//   lane / nearest / shove / isBoss / look helpers. Nothing here allocates per frame (module scratch, mote particles).
import { alive, tierOf, blockedAt } from '../../skillcore.js';
import { mote } from '../vfx.js';
import { BASE_RANGE } from './arc_data.js';

const PI = Math.PI;
export const LIVE = [];
export function persist(g, life, upd, end) {
  const st = { t: 0, life, upd, end, dead: false, realm: g.world?.realm || null, a: 0, n: 0, g };
  LIVE.push(st); return st;
}
export function stop(st) { if (!st || st.dead) return; st.dead = true; try { st.end?.(st); } catch { /* its own */ } }
export function tickLive(g, dt) {
  if (!LIVE.length) return;
  const p = g.player, realm = g.world?.realm || null;
  for (let i = LIVE.length - 1; i >= 0; i--) {
    const st = LIVE[i];
    if (!st.dead) { st.t += dt; let keep = true; if (!p || p.dead || st.realm !== realm) keep = false; else { try { keep = st.upd(st, dt) !== false && st.t < st.life; } catch { keep = false; } } if (!keep) stop(st); }
    if (st.dead) LIVE.splice(i, 1);
  }
}
export function every(st, dt, s, n, fn) {
  st.a += dt;
  while (st.a >= s && st.n < n) { st.a -= s; fn(st.n++); }
  return st.n < n;
}
export const ghost = (c) => ({ id: c.id, e: c.e, s: c.s, k: c.k, hitsOn: new Map(), sets: new Map(), done: false, core: c.core, g: c.g, p: c.p, t: 0, color: c.color, kit: c.kit, flags: {} });
export const isBoss = (e) => tierOf(e) === 'boss';
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const reach = (g) => { const W = g.hero?.W; return W?.ranged ? W.reach || BASE_RANGE : BASE_RANGE * (g.sv4wa ? 1 + g.sv4wa.far() : 1); };
export const rk = (g) => reach(g) / BASE_RANGE;
// the foes in a straight lane from (x, z) along yaw f, nearest first, `cap` at most
export const lane = (c, x, z, f, len, w, cap, not = null) => c.core.targets({ kind: 'line', x, z, f, len, w, cap, los: { x, z }, not });
// the nearest foe to a point within r (not in `not`), in sight of that point
export function nearest(c, P, r, not = null) { return c.core.targets({ kind: 'circle', x: P.x, z: P.z, r, cap: 1, not, los: { x: P.x, z: P.z } })[0] || null; }
// a foe moved by dx, dz through the world's own collision (a boss never; a turret never): true when it moved
export function shove(g, e, dx, dz) {
  if (!alive(e) || isBoss(e) || e.T?.turret) return false;
  const x = e.pos.x + dx, z = e.pos.z + dz; if (blockedAt(g, x, z)) return false;
  e._waPush = true; try { if (e.moveBy) e.moveBy(dx, dz); else { e.pos.x = x; e.pos.z = z; } } finally { e._waPush = false; }
  return true;
}
// her own slide (a recoil, a jump back): `dist` m along yaw f over T s, stopped by walls, never off the walkable ground
export function slide(g, f, dist, T) {
  const p = g.player; let done = 0;
  persist(g, T + .02, (st, dt) => {
    const step = Math.min(dist - done, dist * dt / T); if (step <= 0) return false;
    const x = p.pos.x + Math.sin(f) * step, z = p.pos.z + Math.cos(f) * step;
    if (blockedAt(g, x, z)) return false;
    if (p.moveBy(Math.sin(f) * step, Math.cos(f) * step) === false) return false;
    done += step;
  });
}
// ------------------------------------------------------------------------------------------------ looks (particles only)
// an arrow of light from a to b (a streak and its glow), n motes along it: no model, no draw of its own
export function arrowLight(g, a, b, color = '#ffe9b0', size = .16, life = .16) {
  const dx = b.x - a.x, dy = (b.y ?? a.y) - a.y, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, v = d / life;
  mote(g, a.x, a.y, a.z, color, size, life, 2, 1.5, dx / d * v, dy / life, dz / d * v, life * .6);
  mote(g, b.x, b.y ?? a.y, b.z, color, size * 3.2, .14, 1, 1);
}
// a ring of motes (a field's edge, a bubble, an orbit): n points at radius r, phase a0
export function ringMotes(g, P, r, n, color, size = .22, life = .2, y = .15, a0 = 0, shape = 1, e = 1) {
  for (let i = 0; i < n; i++) { const a = a0 + i * 2 * PI / n; mote(g, P.x + Math.sin(a) * r, P.y + y, P.z + Math.cos(a) * r, color, size, life, shape, e); }
}
// a column of motes at a point (a pillar, a tree's trunk, a bolt)
export function column(g, P, h, n, color, size = .3, life = .2, shape = 1, e = 1) { for (let i = 0; i < n; i++) mote(g, P.x, P.y + h * (i + .5) / n, P.z, color, size, life, shape, e); }
export const chest = (p, f = p.facing || 0, d = .5, y = 1.15) => ({ x: p.pos.x + Math.sin(f) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(f) * d });
export const gy = (g, x, z, y0 = 0) => g.world?.ground?.(x, z) ?? y0;
// the gameplay dice of a skill (a test pins them: g.sv4wa.rng)
export const rnd = (g) => { try { const f = g.sv4wa?.rng; return typeof f === 'function' ? f() : Math.random(); } catch { return Math.random(); } };
