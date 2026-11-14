// combat93 (Roy 11.11: "Do exactly what is written in the MD" = SerpentsOath_Weapon_Combat_Animation_Overhaul.md, phases 2-8).
// THE CORE HIT PIPELINE (spec 7.1, 7.4, 12 "WeaponCollisionSystem / HitResolver dedupe / broadphase"). ONE pure module: no DOM,
// no three.js, so the game (main.js, entities.js), the online runner and the node tests read the same rules.
//
// What it decides: WHEN and WHOM a basic melee blow actually touches. It does not decide damage (main.js hitEnemy, unchanged),
// timing of the move (entities.js STYLE, unchanged) or who is the authority online (js/online/authority.js, unchanged).
//
// The model (spec 7.1 "trace the blade between successive simulation poses ... swept ... avoid tunneling"):
//   * every damage event of a move (STYLE h[i]) owns an ACTIVE WINDOW around its hit frame: [h - w, h + w] in move fractions,
//     w <= WIN.half, never overlapping the next event's window, never before the move starts. The hit frame h is the window's
//     middle: a foe straight ahead is struck at exactly the moment it was struck before (the keys' contact pose).
//   * through the window the weapon moves along its COLLISION PROFILE (collisionOf):
//       arc    the blade (radial span r0..r1 from her body) turns from -arc to +arc (or back) about her: the keys' own sweep
//              direction (models.js sweepOf) decides which way, so the hit follows the animation (R->L, L->R)
//       thrust a point-forward line along her facing whose tip runs out from REACH.thrust0 x reach to full reach by the hit
//              frame and holds (spear, dagger stab, the pair's flurry): narrow corridor, real reach
//       fan    a blade that comes DOWN (overhead chop, the great weapon's slam, a charged chop): everything inside its fan is
//              touched at the hit frame (the moment it lands), plus a ring for x.slam
//       bash   a shield / bow-body / wand shove: a short wide thrust (REACH.bash m)
//   * each simulation step the swept interval [s(prev), s(now)] of the window is tested ANALYTICALLY against each candidate's
//     hurtbox (a circle of its radius in plan, a vertical band of its height): the contact moment is exact (no sampling, so no
//     tunneling at any frame rate or attack speed), and a foe that walks in or out between wind-up and hit is judged where it is.
//   * a contact is accepted once per (attack instance, hit event, target): the LEDGER below. A move that declares several damage
//     events (the pair's cross, the flurry, the bash + stab) has several events; two volumes of one event (both blades of a
//     pair's finisher) never double it.
// Elevation (documented rule, spec 7.1): the weapon covers ELEV.below m under her feet to ELEV.above m over them; a foe's band is
// [its feet, its feet + its height]. A flying foe keeps the old exemption (hit whenever in reach in plan). Walls / line of sight are
// the game's own collision (main.js sightClear), checked once per accepted contact, not per frame.
export const WIN = Object.freeze({ half: .1, minHalf: .035 }); // move fractions: the active window's half width
export const REACH = Object.freeze({ inner: .25, thrust0: .45, bash: 1.7, bladeW: .12, thrustW: .32, bashW: .5 }); // m
export const ELEV = Object.freeze({ below: 1.5, above: 2.6 });
export const STRAIGHT = .45; // |sweep direction| below this: the keys move the weapon straight ahead (a thrust or a chop), not across
// combat93 (spec 9.2: the two-handed sword held in one hand beside a shield at level 70 "uses a special move profile: shorter arcs"):
// its swept arcs are this share of the native grip's (main.js combatSweep), on top of its 85% damage (catalog.js MASTERY_DMG)
export const MASTERY_ARC = .85;

const TAU = Math.PI * 2;
const wrap = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------------------------------------------------------------- the attack instance and the dedupe ledger (spec 7.1, 12)
let _inst = 0;
export const newAttackInstance = () => ++_inst; // attackInstanceId: one per started move (entities.js Player.startMove)
export const hitEventId = (inst, i) => inst * 16 + (i & 15); // hitEventId: the instance's i-th damage event (a number: no string per hit)
export class HitLedger {
  constructor() { this.m = new Map(); }
  // true the first time (event, target) is seen; false for every repeat (a retry, a second blade, a second frame)
  mark(ev, target) { let s = this.m.get(ev); if (!s) this.m.set(ev, (s = new Set())); if (s.has(target)) return false; s.add(target); return true; }
  has(ev, target) { return !!this.m.get(ev)?.has(target); }
  count(ev) { return this.m.get(ev)?.size || 0; }
  // forget events of instances older than keepFrom (called when a move ends; bounded memory)
  prune(keepFromInst) { for (const k of this.m.keys()) if (Math.floor(k / 16) < keepFromInst) this.m.delete(k); }
}
// a ground effect's ticks (skillcore.js strike, opts.tick): each (tick, target) lands once, and a target is not hit again by the
// same cast (tick >> 8) sooner than `gap` seconds after its last hit
export class AoeLedger {
  constructor() { this.ev = new Map(); this.last = new Map(); }
  hit(tick, target, now, gap = 0) {
    let s = this.ev.get(tick);
    if (!s) this.ev.set(tick, (s = new Set()));
    if (s.has(target)) return false;
    const cast = tick >> 8;
    let m = this.last.get(cast);
    if (!m) this.last.set(cast, (m = new Map()));
    const t = m.get(target);
    if (gap > 0 && t != null && now - t < gap - 1e-6) return false;
    s.add(target); m.set(target, now); return true;
  }
}

// ---------------------------------------------------------------- the profile of one damage event
// M: the STYLE move; i: its event index; st: the style; dir: the keys' sweep direction through h (models.js sweepOf, -1..1);
// o: { reach (m, the weapon's plus the event's extra), charged (cm > 1) }
export function collisionOf(M, i, st, dir, o = {}) {
  const x = M.h[i][2] || {}, cm = o.charged;
  const arc = Math.min(Math.PI, (x.arc ?? st.arc ?? 1) * (cm ? 1.35 : 1)), r1 = o.reach;
  if (x.shot || x.orb) return { shape: 'ranged' };
  if (x.snd === 'bash' || x.bash) return { shape: 'bash', r1: Math.min(r1, REACH.bash), w: REACH.bashW, arc };
  if (x.slam) return { shape: 'fan', r1, arc, slam: x.slam };
  if (arc >= Math.PI - 1e-3) return { shape: 'arc', r1, arc: Math.PI, sgn: dir < 0 ? -1 : 1 }; // a full turn (the polearm's spin)
  if (Math.abs(dir) < STRAIGHT) return arc <= .95 ? { shape: 'thrust', r1, w: REACH.thrustW, arc } : { shape: 'fan', r1, arc };
  return { shape: 'arc', r1, arc, sgn: dir < 0 ? -1 : 1 };
}
// the active window of event i of move M (move fractions)
export function windowOf(M, i) {
  const H = M.h, h = H[i][0];
  let w = WIN.half;
  if (i > 0) w = Math.min(w, (h - H[i - 1][0]) / 2);
  if (i < H.length - 1) w = Math.min(w, (H[i + 1][0] - h) / 2);
  w = Math.max(WIN.minHalf, Math.min(w, h)); // (never before the move starts)
  return [Math.max(0, h - w), Math.min(1, h + w)];
}

// ---------------------------------------------------------------- the analytic contact test
// P: the swinger {x, z, y, facing}; T: a hurtbox {x, z, y, r, h, fly}; prof: collisionOf(); a, b: window-local sweep params (0..1)
// of the step (a < b; a === b for an instant test). Returns the window-local param of the contact in [a, b], or -1.
export function contactIn(P, T, prof, a, b) {
  if (!T.fly && T.h != null && T.y != null && P.y != null && (T.y > P.y + ELEV.above || T.y + T.h < P.y - ELEV.below)) return -1;
  const dx = T.x - P.x, dz = T.z - P.z, rho = Math.hypot(dx, dz), tr = T.r || .5;
  const phi = wrap(Math.atan2(dx, dz) - P.facing); // (the game's angle: atan2(dx, dz), as facing)
  switch (prof.shape) {
    case 'arc': {
      if (rho > prof.r1 + tr || rho + tr < REACH.inner) return -1;
      const half = rho <= tr + REACH.bladeW ? Math.PI : Math.asin(Math.min(1, (tr + REACH.bladeW) / rho));
      // the blade's angle runs th(s) = sgn * arc * (2s - 1): from -sgn*arc to +sgn*arc
      const A = prof.arc, sg = prof.sgn;
      if (A >= Math.PI - 1e-3) { // a full turn: the target's angle is reached once (unwrapped)
        const s0 = clamp01(((sg * (phi - half)) / A + 1) / 2), s1 = clamp01(((sg * (phi + half)) / A + 1) / 2);
        const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
        if (half >= Math.PI) return a; // (pressed against her: the turning shaft touches it at once)
        return hi < a || lo > b ? -1 : Math.max(a, lo);
      }
      if (Math.abs(phi) > A + half) return -1; // outside the whole sweep
      const sIn = ((sg * phi - half) / A + 1) / 2, sOut = ((sg * phi + half) / A + 1) / 2; // the param interval in which the blade overlaps it
      if (sOut < a || sIn > b) return -1;
      return Math.max(a, clamp01(sIn));
    }
    case 'thrust': case 'bash': {
      const along = rho * Math.cos(phi), lat = Math.abs(rho * Math.sin(phi)), w = prof.w;
      if (along + tr < 0 || lat > tr + w) return -1;
      const reachNeed = along - Math.sqrt(Math.max(0, tr * tr - lat * lat)); // the tip must come this far out (to its surface; the blade's width only widens the corridor)
      if (reachNeed > prof.r1) return -1;
      // the tip: from thrust0 x r1 at s = 0 to r1 at s = .5, held after (bash: already out)
      const r0 = prof.shape === 'bash' ? prof.r1 : prof.r1 * REACH.thrust0;
      const sNeed = reachNeed <= r0 ? 0 : .5 * (reachNeed - r0) / Math.max(1e-6, prof.r1 - r0);
      if (sNeed > b) return -1;
      return Math.max(a, sNeed);
    }
    case 'fan': {
      if (b < .5 || a > .5) return -1; // it lands at the hit frame (the window's middle)
      let ok = false;
      if (rho <= prof.r1 + tr) { const half = rho <= tr + REACH.bladeW ? Math.PI : Math.asin(Math.min(1, (tr + REACH.bladeW) / rho)); ok = Math.abs(phi) <= prof.arc + half; }
      if (!ok && prof.slam) { const c = 1.6, sx = P.x + Math.sin(P.facing) * c, sz = P.z + Math.cos(P.facing) * c; ok = Math.hypot(T.x - sx, T.z - sz) < prof.slam + tr; }
      return ok ? .5 : -1;
    }
    default: return -1;
  }
}
// the blade's plan position at window param s (for the hit spark and the sight line): {x, z} of the point touching T, or the tip
export function contactPoint(P, T, prof) {
  const dx = T.x - P.x, dz = T.z - P.z, rho = Math.max(1e-3, Math.hypot(dx, dz)), k = Math.max(0, rho - (T.r || .5) * .8) / rho;
  return { x: P.x + dx * k, z: P.z + dz * k };
}

// ---------------------------------------------------------------- the spatial broadphase (spec 13: no all-attacks x all-monsters)
// A uniform grid rebuilt at most once per frame (stamp) from a list of actors; query(x, z, r) fills `out` with those whose
// cell lies within r (+ their own radius, maxR). Arrays are reused: no allocation per query once warm.
export class Grid {
  constructor(cell = 8) { this.cell = cell; this.map = new Map(); this.pool = []; this.stamp = -1; this.maxR = 1; }
  build(list, stamp) {
    if (stamp === this.stamp) return this; this.stamp = stamp;
    for (const a of this.map.values()) { a.length = 0; this.pool.push(a); }
    this.map.clear(); this.maxR = 1;
    const c = this.cell;
    for (const e of list) {
      if (!e || e.dead || !e.pos) continue;
      const k = (Math.floor(e.pos.x / c) * 73856093) ^ (Math.floor(e.pos.z / c) * 19349663);
      let a = this.map.get(k); if (!a) this.map.set(k, (a = this.pool.pop() || []));
      a.push(e); if ((e.radius || 0) > this.maxR) this.maxR = e.radius;
    }
    return this;
  }
  query(x, z, r, out) {
    out.length = 0; const c = this.cell, R = r + this.maxR;
    const x0 = Math.floor((x - R) / c), x1 = Math.floor((x + R) / c), z0 = Math.floor((z - R) / c), z1 = Math.floor((z + R) / c);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const a = this.map.get((i * 73856093) ^ (j * 19349663)); if (!a) continue;
      for (const e of a) if (Math.abs(e.pos.x - x) <= R && Math.abs(e.pos.z - z) <= R) out.push(e);
    }
    return out;
  }
}

// ---------------------------------------------------------------- the visual hit-stop (spec 5.2: "visual only, not server timing")
// The landed blow freezes the POSES of the striker and the struck for a beat; the simulation (move time, cadence, damage, AI, the
// online world) runs on untouched. Spec 5.2 starting points: light 25-60 ms, heavy 45-85 ms.
export const VSTOP = Object.freeze({ light: .05, heavy: .075, fin: .085, min: .025, max: .085, poseK: .12, catchK: .4 }); // poseK: the pose plays at this share of time while held; catchK: then it catches the move up at (1 + catchK) x speed (entities.js)
export const visualStopFor = (fin, heavy) => Math.max(VSTOP.min, Math.min(VSTOP.max, fin ? VSTOP.fin : heavy ? VSTOP.heavy : VSTOP.light));
