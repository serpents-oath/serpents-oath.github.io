// BETA ONLINE: PARTY DUNGEONS, the fight parts the later bosses add to dungeon 1's (dungeon23: WP2 Akmon and the Forge Warden,
// WP3 Thyella and the Gale Herald). PartsBoss extends DungeonBoss (boss.js) and plays every kind of data.js BOSSES: dungeon 1's
// ('bite', 'roots' and the rest go to boss.js as before) and these, each telegraphed for its whole wind-up (>= MIN_WIND) by a
// ground marker the online runner replicates (online/authority.js: circles, cones, lanes), and landing as a shape every page
// judges for its own hero (instance.js landed):
//   vent       a cone out of its back (only when someone stands there: pickPart 'behind'); `front`: out of its front (a breath)
//   shockwave  n rings rolling out from it (one 'w' word; every page runs the rings: instance.js ringStep). A roll goes through.
//   pull       a lane to the farthest player; who is in it is dragged in to `to` metres (unless she rolls) and slowed
//   pour       n molten lanes towards the players that stay hot (lane patches), then (from phase exposeFrom) its weak point is
//              bare for `expose` seconds (boss.js exposedT: x exposedMul)
//   dive       a circle under a player that follows her for `track` of the wind-up; it rises, then lands there (it moves)
//   push       a gale down a wide lane to the wall: everyone in it is shoved kb metres along it
//   cyclone    a lane across the arena shows its path; then a circle runs along it for `dur` s (every page runs it as a moving
//              patch: a sting and a shove every half second); its runner keeps the red circle on it
//   spread     n players marked (the marked are told); a circle follows each; it strikes each circle (two marked standing close
//              are struck twice). Alone: one strike.
//   storm      a circle on every lightning rod of the arena and in its middle (enraged: one after another)
//   ascend     (thyella.js: StormBoss) rises out of reach until the rods are grounded
// Its body's animation reads anim.act (the kind), anim.k (the wind-up), anim.hit (the strike), anim.air (how high it is).
import { DungeonBoss } from './boss.js';
import { pickPart, gapOf, windOf } from './bosscore.js';

const TAU = Math.PI * 2;
const ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const dAng = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
import { isMove, moveBegin, moveStep } from './pqmoves.js';
const OLD = new Set(['bite', 'ring', 'burrow', 'roots', 'charge', 'roar']); // (boss.js plays these)
export const NEW_KINDS = ['vent', 'shockwave', 'pull', 'pour', 'dive', 'push', 'cyclone', 'spread', 'storm', 'ascend'];

export class PartsBoss extends DungeonBoss {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, opts);
    this.movers = []; this.anim.air = 0; this.rig.fxg = g; // (its body's own sparks and steam: the soft particles, on every page)
  }
  // the script it picks from right now (StormBoss: aloft, another list)
  script() { return this.B; }
  alive() { return (this.ctx?.people?.() || []).filter((p) => !p.dead); }
  // someone within reach of its back (the vent)
  behind() {
    const V = Object.values(this.B.parts).find((A) => A.kind === 'vent' && A.when === 'behind'); if (!V) return false;
    return this.alive().some((p) => { const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); return d < V.r + this.radius && dAng(ang(this.pos, p), this.facing + Math.PI) < (V.half || .7) + .2; });
  }
  arenaR() { return this.ctx?.arena?.r || 20; }
  beginPart(T) {
    const B = this.script(), bite = Object.values(B.parts).find((A) => A.kind === 'bite');
    const d = Math.hypot(T.x - this.pos.x, T.z - this.pos.z), far = d > (bite?.r || 6) + this.radius + 1;
    const key = pickPart(B, Math.min(this.ph, B.phases.length - 1), this.next, this.fightT, { crowd: this.crowd(), far, behind: this.behind() });
    if (!key) { this.gap = .5; return; }
    const A = B.parts[key], g = this.g, wind = windOf(this.B, A, this.ph);
    this.next[key] = this.fightT + A.cd;
    const P = this.part = { key, A, ph: 'wind', t: 0, wind, tele: [], spots: [], a: ang(this.pos, T), T };
    if (isMove(A)) { moveBegin(this, P, T); this.ctx?.fx?.('wind', this, key); return; } // (pq159: the added moves, pqmoves.js)
    this.anim.act = A.kind === 'roots' ? 'roar' : A.kind; this.state = 'wind';
    const ppl = this.alive(), R = this.radius, wall = (x, z, a) => this.ctx?.wall?.(x, z, a) ?? 20;
    switch (A.kind) {
      case 'bite': P.tele.push(g.proj.cone(this.pos.x, this.pos.z, P.a, A.r + R, A.half)); break;
      case 'ring': P.tele.push(g.proj.circle(this.pos.x, this.pos.z, A.r)); break;
      case 'roots': {
        const n = A.n[0] + Math.floor(Math.random() * (A.n[1] - A.n[0] + 1));
        for (let i = 0; i < n; i++) {
          const p = ppl[i % Math.max(1, ppl.length)] || T, a = Math.random() * TAU, r = i < ppl.length ? 0 : 2 + Math.random() * 4;
          const s = this.clampArena(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); P.spots.push(s); P.tele.push(g.proj.circle(s.x, s.z, A.r));
        }
        break;
      }
      case 'vent': P.a = A.front ? P.a : this.facing + Math.PI; P.tele.push(g.proj.cone(this.pos.x, this.pos.z, P.a, A.r + R * .5, A.half)); break;
      case 'shockwave': P.tele.push(g.proj.circle(this.pos.x, this.pos.z, A.r)); break;
      case 'pull': {
        let best = T, bd = -1; for (const p of ppl) { const dd = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); if (dd > bd && dd < 34) { bd = dd; best = p; } }
        P.T = best; P.a = ang(this.pos, best); P.len = Math.max(6, Math.min(wall(this.pos.x, this.pos.z, P.a), Math.hypot(best.x - this.pos.x, best.z - this.pos.z) + 3));
        P.tele.push(g.proj.lane(this.pos.x, this.pos.z, P.a, P.len, A.width, { end: 'cap' }));
        break;
      }
      case 'pour': {
        const aims = ppl.slice().sort((p, q) => Math.hypot(p.x - this.pos.x, p.z - this.pos.z) - Math.hypot(q.x - this.pos.x, q.z - this.pos.z)).slice(0, A.n).map((p) => ang(this.pos, p));
        while (aims.length < A.n) aims.push((aims[0] ?? P.a) + (aims.length % 2 ? 1 : -1) * (.7 + .35 * aims.length));
        P.lanes = aims.map((a) => ({ a, len: Math.max(6, Math.min(A.len, wall(this.pos.x, this.pos.z, a))) }));
        for (const L of P.lanes) P.tele.push(g.proj.lane(this.pos.x, this.pos.z, L.a, L.len, A.width, { end: 'cap' }));
        break;
      }
      case 'dive': case 'push': case 'cyclone': case 'spread': case 'storm': case 'ascend': this.beginAir(P, A, T, ppl); break;
      default: break;
    }
    this.ctx?.fx?.('wind', this, key);
  }
  // the airborne kinds (Thyella's, the Herald's)
  beginAir(P, A, T, ppl) {
    const g = this.g, wall = (x, z, a) => this.ctx?.wall?.(x, z, a) ?? 20;
    if (A.kind === 'dive') { P.spot = this.clampArena(T.x, T.z); P.tele.push(g.proj.circle(P.spot.x, P.spot.z, A.r)); }
    else if (A.kind === 'push') { P.len = Math.max(8, Math.min(40, wall(this.pos.x, this.pos.z, P.a))); P.tele.push(g.proj.lane(this.pos.x, this.pos.z, P.a, P.len, A.width, { end: 'cap' })); }
    else if (A.kind === 'cyclone') {
      // its path: across the arena through her, from one rim to the other
      const Ar = this.ctx?.arena || { x: this.pos.x, z: this.pos.z, r: 18 }, a = Math.random() * TAU, R = Ar.r - 2.5;
      const fx = Math.sin(a), fz = Math.cos(a), px = T.x - Ar.x, pz = T.z - Ar.z, along = px * fx + pz * fz, side = px * fz - pz * fx;
      const half = Math.sqrt(Math.max(4, R * R - side * side)), x0 = Ar.x + side * fz - fx * half, z0 = Ar.z - side * fx - fz * half;
      void along; P.path = { x: x0, z: z0, a, len: 2 * half };
      P.tele.push(g.proj.lane(x0, z0, a, 2 * half, A.r * 2, { end: 'cap' })); P.tele.push(g.proj.circle(x0, z0, A.r));
    } else if (A.kind === 'spread') {
      const pool = ppl.slice().sort(() => Math.random() - .5), n = Math.min(A.n || 2, Math.max(1, pool.length));
      P.marks = pool.slice(0, n).map((p) => ({ id: p.id, x: p.x, z: p.z, tele: g.proj.circle(p.x, p.z, A.r) }));
      this.ctx?.hit?.({ s: 'n', x: this.pos.x, z: this.pos.z, mk: P.marks.map((m) => m.id) }); // (the marked are told)
    } else if (A.kind === 'storm') {
      const Ar = this.ctx?.arena, rods = (Ar?.rods || []).map((r) => ({ x: r.x, z: r.z }));
      P.spots = [...rods, { x: Ar?.x ?? this.pos.x, z: Ar?.z ?? this.pos.z }];
      P.seq = this.B.phases[this.ph]?.enrage ? .45 : 0; P.done = new Set();
      for (const s of P.spots) P.tele.push(g.proj.circle(s.x, s.z, A.r));
    }
  }
  partStep(dt, T) {
    const P = this.part; if (!P) return;
    if (isMove(P.A)) return moveStep(this, P, dt, T);
    const A = P.A, g = this.g;
    if (OLD.has(A.kind)) return super.partStep(dt, T);
    P.t += dt;
    if (P.ph === 'wind') {
      const k = Math.min(1, P.t / P.wind); this.anim.k = k; this.anim.windup = Math.max(0, P.wind - P.t);
      if (A.kind === 'pull' && k < .5) { const q = this.find(P.T?.id) || P.T; if (q) { P.a = ang(this.pos, q); P.tele[0]?.move?.(this.pos.x, this.pos.z, P.a); } }
      if (A.kind === 'push' && k < .5 && T) { P.a = ang(this.pos, T); P.len = Math.max(8, Math.min(40, this.ctx?.wall?.(this.pos.x, this.pos.z, P.a) ?? 20)); P.tele[0]?.move?.(this.pos.x, this.pos.z, P.a); }
      if (A.kind === 'pull' || A.kind === 'push' || (A.kind === 'vent' && A.front)) this.facing = P.a;
      if (A.kind === 'dive') {
        this.anim.air = Math.max(this.anim.air, Math.min(1, P.t / (P.wind * .6)));
        if (k < (A.track || 0) && T) { const s = this.clampArena(T.x, T.z); if (Math.hypot(s.x - P.spot.x, s.z - P.spot.z) > .25) { P.spot = s; P.tele[0]?.kill(); P.tele[0] = g.proj.circle(s.x, s.z, A.r); } }
      }
      if (A.kind === 'spread') for (const m of P.marks) { const q = this.find(m.id); if (q && k < .85 && Math.hypot(q.x - m.x, q.z - m.z) > .3) { m.x = q.x; m.z = q.z; m.tele?.kill(); m.tele = g.proj.circle(m.x, m.z, A.r); } m.tele?.set?.(k); }
      if (A.kind === 'storm' && P.seq) { // (one rod after another: each its own warning, each its own moment)
        P.spots.forEach((s, i) => { const t0 = P.wind + i * P.seq; P.tele[i]?.set?.(Math.min(1, P.t / t0)); if (P.t >= t0 && !P.done.has(i)) { P.done.add(i); P.tele[i]?.kill(); this.ctx?.hit?.({ s: 'c', x: s.x, z: s.z, r: A.r, m: this.raw() * (A.mul || 1), hv: 1 }); this.ctx?.fx?.('bolt', this, s); } });
        if (P.done.size >= P.spots.length) { P.ph = 'strike'; P.tele.length = 0; this.state = 'act'; }
        return;
      }
      this.windStep?.(dt, P, A, k);
      for (const tl of P.tele) tl?.set?.(k);
      if (P.t >= P.wind) this.land();
      return;
    }
    // the strike, and its recovery
    P.t2 = (P.t2 || 0) + dt; this.anim.k = 1; this.anim.hit = Math.min(1, P.t2 / .45);
    if (A.kind === 'dive') this.anim.air = Math.max(this.hoverAir?.() ?? 0, this.anim.air - dt * 6); // (down from the dive at once)
    const hold = A.kind === 'shockwave' ? Math.max(.7, (A.n - 1) * (A.gap || .7) + .5) : .7;
    if (P.t2 >= hold) {
      this.part = null; this.gap = gapOf(this.B, this.ph); this.anim.hit = 0; this.anim.k = 0;
      if (A.expose && this.ph >= (A.exposeFrom || 0) && A.kind === 'pour') { this.exposedT = A.expose; this.anim.act = 'stuck'; this.state = 'stuck'; this.ctx?.fx?.('stuck', this); }
    }
  }
  find(id) { return id == null ? null : this.alive().find((p) => p.id === id) || null; }
  land() {
    const P = this.part, A = P.A, g = this.g;
    if (OLD.has(A.kind)) return super.land();
    const base = this.raw() * (A.mul || 1), x = this.pos.x, z = this.pos.z;
    P.ph = 'strike'; this.state = 'act';
    const kill = () => { for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0; };
    const hit = (S) => this.ctx?.hit?.(S);
    switch (A.kind) {
      case 'vent': kill(); hit({ s: 'o', x, z, a: P.a, len: A.r + this.radius * .5, half: A.half, m: base, hv: 1 }); this.ctx?.fx?.('vent', this, P.a); break;
      case 'shockwave': kill(); hit({ s: 'w', x, z, r: A.r, n: A.n || 3, gap: A.gap || .7, b: A.band || 2, sp: A.speed || 9, m: base }); g.shake?.(.6); this.ctx?.fx?.('shockwave', this); break;
      case 'pull': kill(); hit({ s: 'l', x, z, a: P.a, len: P.len, w: A.width, m: base, hv: 1, pl: A.to || 3, px: x, pz: z, rt: A.root || 0 }); this.ctx?.fx?.('pull', this, P); break;
      case 'pour': kill(); for (const L of P.lanes) { hit({ s: 'l', x, z, a: L.a, len: L.len, w: A.width, m: base, hv: 0, ln: A.linger, dt: A.dot, fx: ['#ff5a10', '#ffb040', '#3a1a10'] }); this.links.push({ t: A.linger, tele: g.proj.lane(x, z, L.a, L.len, A.width * .85, { end: 'cap' }) }); this.links[this.links.length - 1].tele.set(.3); } this.ctx?.fx?.('pour', this, P.lanes); break;
      case 'dive': { kill(); const s = this.bodySpot((P.spot || { x, z }).x, (P.spot || { x, z }).z); this.pos.x = s.x; this.pos.z = s.z; this.pos.y = g.world.ground(s.x, s.z); hit({ s: 'c', x: s.x, z: s.z, r: A.r, m: base, hv: 1, kb: 2.5 }); g.shake?.(.5); this.ctx?.fx?.('dive', this); break; }
      case 'push': kill(); hit({ s: 'l', x, z, a: P.a, len: P.len, w: A.width, m: base, hv: 0, kb: A.kb || 6, ka: P.a }); this.ctx?.fx?.('gale', this, P); break;
      case 'cyclone': {
        kill(); const Pa = P.path, sp = A.speed || 6, vx = Math.sin(Pa.a) * sp, vz = Math.cos(Pa.a) * sp, dur = Math.min(A.dur || 5, Pa.len / sp);
        hit({ s: 'c', x: Pa.x, z: Pa.z, r: A.r, m: base, hv: 0, kb: A.kb || 3, ln: dur, dt: A.dot || .2, vx, vz, lkb: A.kb || 3, fx: ['#e8f4ff', '#a8c8e8', '#ffffff'] });
        this.movers.push({ x: Pa.x, z: Pa.z, vx, vz, t: dur, r: A.r, k: 0, tele: g.proj.circle(Pa.x, Pa.z, A.r) });
        this.ctx?.fx?.('cyclone', this, Pa); break;
      }
      case 'spread': for (const m of P.marks) { m.tele?.kill(); hit({ s: 'c', x: m.x, z: m.z, r: A.r, m: base, hv: 1 }); this.ctx?.fx?.('bolt', this, m); } P.marks = []; break;
      case 'storm': kill(); for (const s of P.spots) { hit({ s: 'c', x: s.x, z: s.z, r: A.r, m: base, hv: 1 }); this.ctx?.fx?.('bolt', this, s); } break;
      default: kill(); this.landAir?.(P, A); break;
    }
  }
  // the runner's red circles riding on its cyclones (the page that runs it: online/authority.js replicates each new circle)
  stepMovers(dt) {
    this.movers = this.movers.filter((M) => {
      M.t -= dt; M.x += M.vx * dt; M.z += M.vz * dt; M.k -= dt;
      if (M.k <= 0 && M.t > 0) { M.k = .3; M.tele?.kill(); M.tele = this.g.proj.circle(M.x, M.z, M.r); M.tele.set(.55); }
      if (M.t <= 0) { M.tele?.kill(); return false; }
      return true;
    });
  }
  update(dt) { if (this.movers.length) this.stepMovers(dt); super.update(dt); }
  cancelPart() {
    const P = this.part; if (P?.marks) for (const m of P.marks) m.tele?.kill();
    super.cancelPart(); this.anim.air = this.hoverAir?.() ?? 0;
  }
  clearMovers() { for (const M of this.movers) M.tele?.kill(); this.movers = []; }
  reset() { this.clearMovers(); super.reset(); this.anim.air = 0; }
  die() { this.clearMovers(); super.die(); }
  dispose() { this.clearMovers(); super.dispose(); }
}
