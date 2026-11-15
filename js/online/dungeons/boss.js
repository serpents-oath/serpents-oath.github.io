// BETA ONLINE: PARTY DUNGEONS, the bosses (dungeon 1: Rootmaw, and its mini-boss the Overseer). One class plays any script of
// data.js BOSSES (bosscore.js picks the parts, the phases and the soft enrage), as an Enemy of the game: the same blows, level
// rule, break meter, hit numbers, and the same online runner as every named monster (online/authority.js): one page runs it,
// the others show its copy. What is the dungeon's own:
//   * its hit points are the server's (the brief: "server-authoritative HP"): every page reports the damage its own blows did
//     (instance.js, dungeon_hit every DG.hitS), the server tallies and caps it; the runner holds the boss at 1 HP until the
//     server says it fell (hold()), then fells it. Without a server (the dev stand-in) the stand-in's word is the same.
//   * its blows land on every player in the shape, each page judging its own hero: the runner sends the shape when it lands
//     (ctx.hit: the 'dg' channel), the way shots fly on every page; so a copy's red warning and the blow match on every page.
//   * the phase is worked out from the shared hit points on every page (bosscore.phaseOf), so the banner and the look change
//     together without a message of their own.
//   * spawn (it rises out of the earth), phase change (a roar, the adds), stagger (the break meter's stun), enraged (its last
//     phase: red, quicker) and death (it sinks, the shell opens) are animation states every copy plays (e.anim).
import * as THREE from '../../three.module.min.js';
import { Enemy, ETYPES } from '../../entities.js';
import { BOSSES } from './data.js';
import { phaseOf, softMul, pickPart, gapOf, windOf } from './bosscore.js';
import { makeRootmaw, animateRootmaw } from './rootmaw.js';
import { dotTicks } from '../../dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second
import { isMove, moveBegin, moveStep } from './pqmoves.js';
import { agonyOn, agonyStep, agonyScript, agonyWind, isAgonyMove, agonyBegin, agonyMove } from './agony.js'; // (pq172: the grove boss's death throes)

const TAU = Math.PI * 2;
const ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const dAng = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// a point (x, z) against a shape the runner sent: c circle {x, z, r}, o cone {x, z, a, len, half}, l lane {x, z, a, len, w}
export function inShape(S, x, z, pad = .4) {
  const dx = x - S.x, dz = z - S.z;
  if (S.s === 'c') return Math.hypot(dx, dz) < S.r + pad;
  if (S.s === 'o') { const d = Math.hypot(dx, dz); return d < S.len + pad && (d < 1.2 || dAng(Math.atan2(dx, dz), S.a) < S.half + pad / Math.max(1, d)); }
  if (S.s === 'l') { const fx = Math.sin(S.a), fz = Math.cos(S.a), along = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx); return along > -1 && along < S.len + pad && across < S.w / 2 + pad; }
  return false;
}

// ------------------------------------------------------------------ the kinds, as the game's ETYPES rows
export function registerDungeonBosses(g) {
  if (!ETYPES.dg_rootmaw) {
    const R = BOSSES.rootmaw;
    ETYPES.dg_rootmaw = {
      name: { he: 'לוע השורשים', en: 'Rootmaw' }, hp: 100, dmg: R.blow, speed: R.speed, range: 5, windup: 1, recover: 1, radius: R.radius, height: R.height, hy: 4,
      color: '#5a4630', splash: ['#ffb040', '#8a5a48', '#3e3022'], make: makeRootmaw, animate: animateRootmaw, boss: true, heavy: true, noStagger: true, aggro: R.aggro, expMul: 0, mat: 'stone',
      dgBoss: 'rootmaw',
    };
  }
  if (!ETYPES.dg_overseer) {
    const O = BOSSES.overseer, base = ETYPES[O.body] || ETYPES.troglodyte || ETYPES.hound;
    ETYPES.dg_overseer = { ...base, name: { he: 'המשגיח', en: 'The Overseer' }, hp: 100, dmg: O.blow, speed: O.speed, radius: O.radius, height: O.height, boss: true, heavy: true, noStagger: true, aggro: O.aggro, expMul: 0, dgBoss: 'overseer', ranged: null, leap: null, feat: null, ambush: false };
  }
  g.enemyClass = Object.assign(g.enemyClass || {}, { dg_rootmaw: DungeonBoss, dg_overseer: DungeonBoss });
}

// ------------------------------------------------------------------ the boss
// opts: { level, hp, ctx } — ctx (instance.js): people() [{id, x, z, dead, me}], hit(shape), hold() (the server has not said it
// fell), fightS(), wall(x, z, a) (metres to the arena's edge along a), arena {x, z, r}, adds(kind, n, x, z), onPhase(ph)
export class DungeonBoss extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, boss: true, elite: true, spawnFx: false });
    const B = this.B = BOSSES[this.T.dgBoss];
    this.boss = true; this.dgBoss = true; this.noExp = true; this._rewarded = true; // (the reward is the server's, personal: instance.js)
    this.ctx = opts.ctx || null; this.title = this.T.name;
    this.size = B.size || 1; this.baseScale = (this.rig.s?.scale || 1) * this.size; this.rig.root.scale.setScalar(this.baseScale);
    this.cullR = 0; this.rig.root.userData.rbCull = 0;
    this._hold = false;
    this.maxHp = this.hp = Math.max(1, Math.round(opts.hp || 1000));
    this.noNight = true; this.facing = opts.facing ?? Math.PI; // (its blow: the row's, scaled to its level as every boss's, entities.js; its HP the server's)
    this.next = {}; this.part = null; this.gap = 2; this.ph = 0; this.mine = 0; this.fightT = 0; this.engaged = false;
    this.dyingT = -1; this.emergeT = opts.emerge === false ? -1 : 0; this.exposedT = 0; this.transT = 0; this.stagT = 0; this.links = [];
    this.anim.act = 'idle'; this.anim.k = 0; this.anim.hit = 0; this.anim.bur = 0; this.anim.ph = 0; this.anim.emerge = opts.emerge === false ? 1 : 0;
    this.state = opts.emerge === false ? 'idle' : 'spawn';
    this.home.set(x, 0, z);
  }
  // its hit points: never under 1 while the server has not said it fell (the runner's page holds it there)
  get hp() { return this._hp; }
  set hp(v) { this._want = v; this._hp = this._holdNow() ? Math.max(1, v) : v; }
  _holdNow() { return !!(this.ctx?.hold?.(this) && this.dyingT < 0 && this.dead !== true); }
  // its blow before the level rule: the soft enrage and the last phase on top (each page that is hit adds its own level rule)
  raw() { return this._dmg * softMul(this.B, this.fightT) * (this.B.phases[this.ph]?.enrage ? 1.15 : 1) * (this.p4T >= 0 ? this.B.agony.dmgX : 1); } // (pq172: x2 in its throes)
  get dmg() { return super.dmg * softMul(this.B, this.fightT) * (this.B.phases[this.ph]?.enrage ? 1.15 : 1) * (this.p4T >= 0 ? this.B.agony.dmgX : 1); }
  set dmg(v) { this._dmg = v; }
  updateBar() { this.bar.visible = false; }
  frac() { return Math.max(0, this.hp) / this.maxHp; }

  // a blow on it (mine on this page, or another player's settled here by the runner: o.net)
  damage(amount, from, o = {}) {
    if (this.dead || this.dyingT >= 0 || this.state === 'spawn' || this.anim.bur > .6) return false;
    if (this.transT > 0) { this.g.floatAt?.(this.pos, '—', 'miss', this.T.height); return false; } // (a phase change: it cannot be hurt)
    if (this.B.agony && agonyOn(this)) { if ((this._immT || 0) < (this.g.time || 0)) { this._immT = (this.g.time || 0) + .6; this.g.floatAt?.(this.pos, '—', 'miss', this.T.height); } return false; } // (pq172: in its death throes nothing hurts it)
    if (!this.engaged) this.engage();
    const k = (this.exposedT > 0 ? (this.B.exposedMul || this.B.parts.charge?.exposed || 1.6) : 1) * (this.takenMul?.() ?? 1) * (this.part?.A?.kind === 'rain' ? 1.25 : 1); // (pq159: calling the rain down, it is open) // (takenMul: a later boss's own, e.g. Thyella aloft)
    const before = this.hp;
    const r = super.damage(amount * k, from, { ...o, stun: o.stun ? o.stun * .25 : 0, stagger: 0 });
    if (!o.net && r === true) this.mine += Math.max(0, before - (this._want ?? this.hp)); // (what my blow took, before the hold: the server's report)
    if (r === true && this.B.rich) this.anim.hr = Math.max(this.anim.hr || 0, Math.min(1, .45 + amount * k / Math.max(1, this.maxHp) * 60)); // (pq172: his body jolts under a blow, melanthos.js)
    return r;
  }
  engage() {
    if (this.engaged) return; this.engaged = true;
    if (this.state === 'idle') this.state = 'chase';
    this.ctx?.onEngage?.(this);
  }
  disengage() { this.engaged = false; }

  // ---------------------------------------------------------------- one frame of its mind (on the runner's page)
  update(dt) {
    if (this.dead) return;
    this.keepOut(); // (Roy 14.11, pq159: "the boss broke through the map's borders again": the bodies' shove (main.js) and any push from outside since its last frame get the same wall rules as a step, as every other monster's do)
    const g = this.g, A = this.anim;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.restoreMats(); }
    for (let i = this.dots.length - 1; i >= 0; i--) { const d = this.dots[i]; d.t -= dt; if (d.t <= 0) this.dots.splice(i, 1); } for (const d of dotTicks(this, dt)) { const n = d.n; const b = this.hp; this.hp -= n; this.mine += Math.max(0, b - (this._want ?? this.hp)); g.floatAt?.(this.pos, n, d.kind === 'burn' ? 'burn' : 'poison', this.T.height); } // dmg155: the old stacks keep their time (who reads them); the damage comes in dotticks.js's 4 ticks
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    this.flinch = Math.max(0, this.flinch - dt * 1.4);
    A.moving = false; A.windup = -1; A.attackT = -1; A.flinch = this.flinch;
    this.links = this.links.filter((l) => { l.t -= dt; if (l.t <= 0) { l.tele?.kill(); return false; } return true; });
    if (this.dyingT >= 0) return this.dyingStep(dt);
    // a player steps into its arena (or, outside one, comes within its aggro): the fight begins
    if (!this.engaged) {
      const Ar = this.inArena ? this.ctx?.arena : null, ppl = (this.ctx?.people?.() || []).filter((p) => !p.dead);
      if (ppl.some((p) => (Ar ? Math.hypot(p.x - Ar.x, p.z - Ar.z) < Ar.r - 3 : Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < (this.B.aggro || 30)))) this.engage();
    }
    // the rise out of the earth (its first moments; nothing reaches it until it stands)
    if (this.state === 'spawn') {
      if (!this.engaged) { A.emerge = 0; this.rig.root.visible = false; return this.finish(dt); }
      this.rig.root.visible = true; this.emergeT += dt; A.emerge = Math.min(1, this.emergeT / 2.2); A.act = 'roar'; A.k = A.emerge;
      if (this.emergeT > .1 && !this._roared) { this._roared = true; g.shake?.(.6); this.ctx?.fx?.('emerge', this); }
      if (A.emerge >= 1) { this.state = 'chase'; A.act = 'idle'; this.gap = 1.2; }
      return this.finish(dt);
    }
    if (!this.engaged) { A.act = 'idle'; return this.finish(dt); }
    this.fightT += dt;
    if (this.B.agony && agonyStep(this, dt)) return; // (pq172: its HP gone, the death throes: agony.js)
    // the phase: from its hit points (every page agrees); a change pauses the fight with a roar, then the adds
    const ph = phaseOf(this.B, this.frac());
    if (ph > this.ph) { this.ph = ph; A.ph = ph; this.cancelPart(); const P = this.B.phases[ph]; this.transT = P.transition || 0; this.state = 'trans'; A.act = 'trans'; A.k = 0; this.ctx?.onPhase?.(this, ph); }
    if (this.transT > 0) {
      this.transT -= dt; A.k = 1 - this.transT / (this.B.phases[this.ph].transition || 1);
      if (this.transT <= 0) { this.state = 'chase'; A.act = 'idle'; this.gap = .8; const R = this.B.parts.roar; if (R?.adds) for (const [kind, n] of R.adds) this.ctx?.adds?.(kind, n + (this.ph >= 2 ? 1 : 0), this.pos.x, this.pos.z); }
      return this.finish(dt);
    }
    // stunned (the break meter, online/jobs/breakmeter.js): a stagger, its move lost
    if (this.stunT > 0) { this.stunT -= dt; if (this.part && this.part.ph === 'wind') this.cancelPart(); this.state = 'stag'; A.act = 'stag'; A.k = 1; return this.finish(dt); }
    if (this.state === 'stag') this.state = 'chase';
    if (this.exposedT > 0) { this.exposedT -= dt; if (this.exposedT <= 0) { A.act = 'idle'; this.state = 'chase'; this.gap = .6; } else { A.act = 'stuck'; this.state = 'stuck'; return this.finish(dt); } }
    const T = this.pickTarget();
    if (this.part) this.partStep(dt, T);
    else {
      // between two parts: turn to the one it is after, close in, then the next part
      if (T) {
        const d = Math.hypot(T.x - this.pos.x, T.z - this.pos.z), a = ang(this.pos, T);
        this.facing += Math.atan2(Math.sin(a - this.facing), Math.cos(a - this.facing)) * Math.min(1, dt * 3.5);
        if (d > this.radius + 2.2) { const sp = this.B.speed * (1 - this.slow) * dt; if (this.moveBy(Math.sin(a) * sp, Math.cos(a) * sp)) A.moving = true; }
      }
      A.act = 'idle'; A.k = 0; A.hit = 0; this.state = 'chase'; if (this.B.rich) A.pk = '';
      this.gap -= dt;
      if (this.gap <= 0 && T) this.beginPart(T);
    }
    this.finish(dt);
  }
  // who it is after: the nearest standing player inside the arena (its runner's own hero, or another player's figure)
  pickTarget() {
    const P = (this.ctx?.people?.() || []).filter((p) => !p.dead);
    if (!P.length) return null;
    let best = P[0], bd = Infinity;
    for (const p of P) { const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) - (p.id === this.focusId ? 3 : 0); if (d < bd) { bd = d; best = p; } }
    this.focusId = best.id;
    return best;
  }
  crowd() { return (this.ctx?.people?.() || []).filter((p) => !p.dead && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 6 + this.radius).length; }
  beginPart(T) {
    const d = Math.hypot(T.x - this.pos.x, T.z - this.pos.z), far = d > (this.B.parts.maw?.r || 6) + this.radius + 1;
    const p4 = this.p4T >= 0, key = p4 ? pickPart(agonyScript(this.B), 0, this.next, this.fightT, { crowd: this.crowd(), far }) : pickPart(this.B, this.ph, this.next, this.fightT, { crowd: this.crowd(), far });
    if (!key) { this.gap = .5; return; }
    const A = this.B.parts[key], g = this.g, wind = p4 ? agonyWind(this.B, A) : windOf(this.B, A, this.ph);
    if (this.B.rich) this.anim.pk = A.kind; // (pq172: the kind of move his body plays, melanthos.js)
    this.next[key] = this.fightT + A.cd;
    const P = this.part = { key, A, ph: 'wind', t: 0, wind, tele: [], spots: [], a: ang(this.pos, T), T };
    if (isAgonyMove(A)) { agonyBegin(this, P, T); this.ctx?.fx?.('wind', this, key); return; } // (pq172: the throes' own moves, agony.js)
    if (isMove(A)) { moveBegin(this, P, T); this.ctx?.fx?.('wind', this, key); return; } // (pq159: the added moves, pqmoves.js)
    this.anim.act = A.kind === 'roots' ? 'roar' : A.kind; this.state = 'wind';
    if (A.kind === 'bite') P.tele.push(g.proj.cone(this.pos.x, this.pos.z, P.a, A.r + this.radius, A.half));
    else if (A.kind === 'ring') P.tele.push(g.proj.circle(this.pos.x, this.pos.z, A.r));
    else if (A.kind === 'burrow') { P.spot = { x: T.x, z: T.z }; P.tele.push(g.proj.circle(T.x, T.z, A.r)); }
    else if (A.kind === 'roots') {
      const n = A.n[0] + Math.floor(Math.random() * (A.n[1] - A.n[0] + 1)), ppl = (this.ctx?.people?.() || []).filter((p) => !p.dead);
      for (let i = 0; i < n; i++) {
        const p = ppl[i % Math.max(1, ppl.length)] || T, a = Math.random() * TAU, r = i < ppl.length ? 0 : 2 + Math.random() * 4;
        const s = this.clampArena(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); P.spots.push(s); P.tele.push(g.proj.circle(s.x, s.z, A.r));
      }
    } else if (A.kind === 'charge') {
      const len = Math.max(6, Math.min(32, this.ctx?.wall?.(this.pos.x, this.pos.z, P.a) ?? 20) - this.radius * .6); P.len = len;
      P.tele.push(g.proj.lane(this.pos.x, this.pos.z, P.a, len, A.width, { end: 'cap' }));
    }
    this.ctx?.fx?.('wind', this, key);
  }
  partStep(dt, T) {
    if (isAgonyMove(this.part?.A)) return agonyMove(this, this.part, dt, T);
    if (isMove(this.part?.A)) return moveStep(this, this.part, dt, T);
    const P = this.part, A = P.A, g = this.g; P.t += dt;
    if (P.ph === 'wind') {
      const k = Math.min(1, P.t / P.wind); this.anim.k = k; this.anim.windup = Math.max(0, P.wind - P.t); // (windup: a species' own body leans into it)
      // the bite and the charge aim until halfway; the burrow's circle follows its quarry for `track` of the wind-up
      if ((A.kind === 'bite' || A.kind === 'charge') && k < .5 && T) { P.a = ang(this.pos, T); P.tele[0]?.move?.(this.pos.x, this.pos.z, P.a); }
      if (A.kind === 'bite' || A.kind === 'charge') this.facing = P.a;
      if (A.kind === 'burrow') {
        this.anim.bur = Math.min(1, P.t / .6); this.hidden = this.anim.bur > .6; this.rig.root.visible = true;
        if (k < (A.track || 0) && T) { const s = this.clampArena(T.x, T.z); P.spot = s; P.tele[0]?.kill(); P.tele[0] = g.proj.circle(s.x, s.z, A.r); }
      }
      for (const tl of P.tele) tl?.set?.(k);
      if (P.t >= P.wind) this.land();
      return;
    }
    // the strike, and its recovery
    P.t2 = (P.t2 || 0) + dt; this.anim.k = 1;
    if (A.kind === 'charge' && P.ph === 'dash') {
      const sp = 24 * dt, fx = Math.sin(P.a), fz = Math.cos(P.a), go = Math.min(sp, P.len - P.run);
      P.run += go; const moved = this.moveBy(fx * go, fz * go); this.anim.hit = Math.min(1, P.run / P.len); this.state = 'act';
      if (!moved || P.run >= P.len - .05) { // into the wall: stuck, its core bare
        P.ph = 'done'; this.exposedT = A.stuck || 5; this.anim.act = 'stuck'; this.state = 'stuck'; g.shake?.(.7); this.ctx?.fx?.('stuck', this);
        this.part = null; this.gap = .4;
      }
      return;
    }
    this.anim.hit = Math.min(1, P.t2 / .45);
    if (A.kind === 'burrow') { this.anim.bur = Math.max(0, 1 - P.t2 / .35); this.hidden = this.anim.bur > .6; }
    if (P.t2 >= .7) { this.part = null; this.gap = gapOf(this.B, this.ph); this.anim.hit = 0; this.anim.k = 0; this.anim.bur = 0; this.hidden = false; }
  }
  // the moment it lands: the shape goes to every page (each judges its own hero), the telegraph goes
  land() {
    const P = this.part, A = P.A, g = this.g, base = this.raw() * (A.mul || 1);
    P.ph = 'strike'; this.state = 'act';
    const kill = () => { for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0; };
    if (A.kind === 'bite') { kill(); this.ctx?.hit?.({ s: 'o', x: this.pos.x, z: this.pos.z, a: P.a, len: A.r + this.radius, half: A.half, m: base, hv: 1 }); this.ctx?.fx?.('bite', this); }
    else if (A.kind === 'ring') { kill(); this.ctx?.hit?.({ s: 'c', x: this.pos.x, z: this.pos.z, r: A.r, m: base, hv: 1 }); this.ctx?.fx?.('ring', this); }
    else if (A.kind === 'burrow') {
      kill(); const s = this.bodySpot((P.spot || this.pos).x, (P.spot || this.pos).z);
      this.pos.x = s.x; this.pos.z = s.z; this.pos.y = g.world.ground(s.x, s.z); // (it bursts up there)
      this.ctx?.hit?.({ s: 'c', x: s.x, z: s.z, r: A.r, m: base, hv: 1 }); this.ctx?.fx?.('erupt', this);
    } else if (A.kind === 'roots') {
      // the roots break out where the circles were and stay a while: the ground hurts and holds whoever stands in it
      for (let i = 0; i < P.spots.length; i++) {
        const s = P.spots[i]; P.tele[i]?.kill?.();
        this.ctx?.hit?.({ s: 'c', x: s.x, z: s.z, r: A.r, m: base, hv: 0, ln: A.linger, dt: A.dot, rt: A.root });
        this.links.push({ t: A.linger, tele: g.proj.circle(s.x, s.z, A.r * .9) });
        this.links[this.links.length - 1].tele.set(.35);
      }
      P.tele.length = 0; this.ctx?.fx?.('roots', this, P.spots);
    } else if (A.kind === 'charge') {
      kill(); this.ctx?.hit?.({ s: 'l', x: this.pos.x, z: this.pos.z, a: P.a, len: P.len, w: A.width, m: base, hv: 1 });
      P.ph = 'dash'; P.run = 0; this.anim.act = 'charge'; this.ctx?.fx?.('charge', this);
      return;
    }
  }
  cancelPart() {
    const P = this.part; if (!P) return;
    for (const tl of P.tele) tl?.kill?.();
    this.part = null; this.gap = 1; this.anim.k = 0; this.anim.hit = 0; this.anim.bur = 0; this.hidden = false; this.state = 'chase';
  }
  // Roy 14.11 (pq159): wherever it stands at the end of a frame, its whole body is inside: within the arena's round rim by
  // its full radius (a big body's centre no longer stands at the wall with half of it through), never on a wall, a pillar
  // or the void (realm.blocked). Called from finish(), so every path through update() (a step, the charge, a leap, a shove
  // not undone) ends inside.
  contain() {
    const w = this.g.world, RM = w.realm; if (!RM?.blocked || this.dead || this.dyingT >= 0) return;
    const p = this.pos, A = this.inArena ? this.ctx?.arena : null; let moved = false;
    const m = A && A.r > 4 ? A.r - Math.max(.9, Math.min(this.radius * .9, A.r * .3)) : Infinity, inside = (q) => !A || Math.hypot(q.x - A.x, q.z - A.z) <= m + .01;
    if (m < Infinity) {
      const dx = p.x - A.x, dz = p.z - A.z, d = Math.hypot(dx, dz);
      if (d > m) { p.x = A.x + dx / d * m; p.z = A.z + dz / d * m; moved = true; }
    }
    if (RM.blocked(p.x, p.z)) {
      const s = this._safe, ok = s && s.realm === RM && !RM.blocked(s.x, s.z) && inside(s), cl = Math.min(this.radius, 2);
      let q = ok ? s : RM.floorSpot ? RM.floorSpot(p.x, p.z, cl) : null;
      // (the nearest open floor can lie past the rim, a doorway's passage when the ring of plates under it has fallen: then
      // the open floor nearest on the way to the arena's middle)
      for (let k = 1; q && !inside(q) && k <= 8; k++) { const f = 1 - k / 8; q = RM.floorSpot(A.x + (p.x - A.x) * f, A.z + (p.z - A.z) * f, cl); }
      if (q && inside(q)) { p.x = q.x; p.z = q.z; moved = true; }
    }
    if (moved && !this.flying) p.y = w.ground(p.x, p.z);
  }
  finish(dt) {
    this.contain();
    if (this.B.rich) { // (pq172: what his body's animation reads on every page, melanthos.js: his real speed, his state, a leap's height)
      const A = this.anim, lx = this._lx ?? this.pos.x, lz = this._lz ?? this.pos.z, v = dt > 0 ? Math.hypot(this.pos.x - lx, this.pos.z - lz) / dt : 0;
      this._lx = this.pos.x; this._lz = this.pos.z; A.spd = (A.spd || 0) + (Math.min(60, v) - (A.spd || 0)) * Math.min(1, dt * 12);
      if (A.spd < .05) A.spd = 0;
      A.mode = this.state; A.air = this.hop > .05 ? this.hop : 0; if (A.hr > 0) A.hr = Math.max(0, A.hr - dt * 2.5);
    }
    super.finish(dt);
  }
  // a spot for its body to land (the burrow's, the dive's): in the arena and on open floor, clear of the pillars
  bodySpot(x, z) {
    let s = this.clampArena(x, z); const RM = this.g.world.realm, Ar = this.inArena ? this.ctx?.arena : null;
    if (Ar) { const dx = s.x - Ar.x, dz = s.z - Ar.z, d = Math.hypot(dx, dz), m = Ar.r - Math.max(.9, Math.min(this.radius * .9, Ar.r * .3)); if (d > m) s = { x: Ar.x + dx / d * m, z: Ar.z + dz / d * m }; }
    return RM?.floorSpot ? RM.floorSpot(s.x, s.z, Math.min(this.radius, 2)) : s;
  }
  clampArena(x, z) {
    const R = this.ctx?.arena; if (!R) return { x, z };
    const dx = x - R.x, dz = z - R.z, d = Math.hypot(dx, dz), m = R.r - 2.5;
    return d > m ? { x: R.x + dx / d * m, z: R.z + dz / d * m } : { x, z };
  }
  // back to where it waits, whole again (a wipe: everyone fell; instance.js on every page)
  reset() {
    this.cancelPart(); for (const l of this.links) l.tele?.kill(); this.links = [];
    this._hold = false; this._hp = this.maxHp; this._want = this.maxHp; this.dots = []; this._dq = null; this.exposedT = 0; this.transT = 0; this.stunT = 0;
    this.ph = 0; this.anim.ph = 0; this.fightT = 0; this.next = {}; this.mine = 0; this.engaged = false; this.p4T = -1; this.anim.p4 = 0; // (pq172: out of its throes)
    this.pos.set(this.home.x, this.g.world.ground(this.home.x, this.home.z), this.home.z);
    this.state = 'spawn'; this.emergeT = 0; this._roared = false; this.anim.emerge = 0; this.anim.act = 'idle'; this.rig.root.visible = false;
  }
  // the server said it fell (instance.js): on its runner's page, the killing word; everyone else hears it ('mk')
  fell() { if (this.dead || this.dyingT >= 0) return; this._hp = 0; this._want = 0; this.die(); }
  // its death: it sinks back into the earth, its shell open and its core bursting (every page plays it), then it is gone
  die() {
    if (this.dead || this.dyingT >= 0) return; // (no hold here: while the server holds it, its HP never reaches 0, so only fell() or the runner's word lead here)
    this.cancelPart(); for (const l of this.links) l.tele?.kill(); this.links = [];
    this.dyingT = 0; this.state = 'dying'; this.anim.act = 'trans'; this.noAim = true; this.hidden = false; this.rig.root.visible = true;
    this.g.shake?.(.8); this.ctx?.fx?.('die', this);
  }
  dyingStep(dt) {
    this.dyingT += dt; const k = Math.min(1, this.dyingT / 2.6); this.anim.dying = k; this.anim.act = 'trans'; this.anim.k = k;
    if (k >= 1) { this.dyingT = -2; this._hp = 0; super.die(); return; }
    this.finish(dt);
  }
  // a copy (online/authority.js): its look from the runner's animation state; the phase from the shared HP
  // (its death plays here as well: the runner's word starts it, this page's clock ends it)
  netPuppet(dt) {
    if (this.dyingT >= 0) { this.dyingT += dt; this.anim.dying = Math.min(1, this.dyingT / 2.6); this.anim.act = 'trans'; if (this.dyingT >= 2.6) { this.dyingT = -2; this._hp = 0; super.die(); } return; }
    const ph = phaseOf(this.B, this.frac()); if (ph > this.ph) { this.ph = ph; this.ctx?.onPhase?.(this, ph, true); }
    if (this.state !== this._ls) { if (this.state === 'stuck' || this.state === 'spawn') this.ctx?.fx?.(this.state === 'stuck' ? 'stuck' : 'emerge', this); this._ls = this.state; }
  }
  dispose() { this.cancelPart(); for (const l of this.links) l.tele?.kill(); this.links = []; for (const o of this.rig.own || []) o.dispose?.(); super.dispose(); }
}
export const _test = { inShape };
