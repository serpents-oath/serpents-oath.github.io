// Skill rework (v31): the shared combat primitives every Path of Ascent skill runs on (docs/skills-rework.md "Combat core").
// One SkillCore per game (g.skillCore, made by SkillFx and updated from SkillFx.update with the game's own dt, so hitstop,
// pause and the slow-motion debug all apply). It owns:
//
//  * Cast: one cast's lifecycle, in game seconds from the press: windup -> launch -> hit / tick -> impact -> recovery ->
//    cleanup. Everything a cast schedules (c.at / c.pulses) runs from the core's single clock; nothing uses setTimeout.
//    Everything it shows is owned (c.own, or the kit's c.kit.* calls) and is removed when the cast ends OR is cancelled:
//    caster death, a realm change (a door, a ferry, a portal: g.world.realm changes or she jumps > 40 m), a roll that cuts
//    a skill that carries her (c.s.carry), or core.cancelAll().
//  * events: core.on(fn) hears {type, cast, ...} for every phase ('windup', 'launch', 'hit', 'tick', 'impact', 'recovery',
//    'cleanup', 'cancel', 'status', 'cc', 'buff') and every blow dealt ('strike': a skill's hit, with its beu; 'dotTick': a
//    damage-over-time tick): the tests' window into the exact damage, and the hook sound / vfx use.
//  * targeting: core.targets(shape) -> foes inside a circle / cone / line, nearest first, line of sight from the origin
//    (walls, a realm's blocked cells), capped (the entry's `cap`, or a hit's own). Hit sets: c.set(key) is a Set; a hit
//    given `set` strikes a foe at most once per set (once per pulse: a fresh set each pulse; once per cast: one shared set).
//  * damage: core.strike(c, e, beu) -> g.hitEnemy(e, beu x tierK [x .8 for an ultimate on a boss]) (main.js: her weapon's
//    skill base, level power, crit, set procs, the level gate), so a catalog skill's blow is weighed exactly like an old one's.
//    Roy 07.11: the blow lands in the skill's lines (skilllines.js, main.js hitLines), each with its own crit roll; same total.
//  * statuses: core.dot(c, e, spec) a damage-over-time in discrete ticks (refresh: the same skill's burn re-applied resets
//    its remaining ticks, never a second timer; stack: up to `max` independent stacks, the oldest refreshed past that). dmg155
//    (Roy 13.11, dotticks.js): what that owes is paid in 4 ticks half a second apart, one number for a kind on a foe. A tick
//    never crits, knocks back or interrupts (Enemy.damage o.dot). core.cc(c, e, spec): slow / root / stun / freeze / stagger /
//    interrupt / push / pull / launch / mark / weaken, scaled by tier (spec.elite, spec.boss; normal 1). A boss is never hard
//    locked: a hard control becomes a short slow it shrugs off (BOSS_SOFT); repeated hard control on one foe halves each time
//    inside DR_WINDOW (diminishing returns).
//  * buffs: core.buff(c, spec): skillbook.js bless() (Hero.temp, summed and expired in one place) with exclusive groups: one
//    blessing per group (offense, defense, haste, shield...), a stronger rank replaces a weaker one, the same rank refreshes,
//    a weaker one never overwrites a stronger one still running.
//  * budgets: at most MAX_CASTS live casts; the kit (skillkit.js) caps its own objects and particles.
import * as THREE from './three.module.min.js';
import { SKILLS } from './weapons.js';
import { skillBase, weaponEdge } from './rpg.js';
import { CAT, ULT_BOSS_TAKEN, EL } from './skillcat.js';
import { bless } from './skillbook.js';
import { Kit } from './skillkit.js';
import { dmgMulOf } from './skillrules.js';
import { AoeLedger } from './combatcore.js';
import { DOT_TICKS, DOT_EVERY } from './dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second
import { skillV4 } from './skillsv4/index.js'; // (Roy 19.11: a v4 skill's job tier, for its damage-over-time ticks: dotPlan)
import { dotTicks } from './skillsv4/ticks.js';
// Roy 19.11: a v4 skill's damage-over-time is paid in the ticks its job tier allows (skillsv4/ticks.js dotTicks: 1 at job 1, 2 at
// job 2, 4 at job 3, 6 at job 4, 10 at job 5, or the skill's own count; with its blows never over the tier's tick cap), a bleed
// or a poison every .4 s, any other kind every half second; every other damage-over-time keeps dmg155's 4 ticks half a second
// apart. Only the split changes: what it owes is paid in full over its ticks, as before
const V4_DOT_KINDS = new Set(['bleed', 'poison']), V4_DOT_EVERY = .4; let DOT_COL = 0;
export const dotPlan = (id, kind) => { const r = skillV4(id); return r ? [dotTicks(id, r.tier), V4_DOT_KINDS.has(kind) ? V4_DOT_EVERY : DOT_EVERY] : [DOT_TICKS, DOT_EVERY]; };
import { hitR } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const L = (he, en) => ({ he, en });
export const MAX_CASTS = 24;
export const DR_WINDOW = 6; // s: a second hard control inside this window lasts half as long, a third a quarter
export const BOSS_SOFT = { slow: .25, dur: .6 }; // what a boss gets instead of a hard control
const HARD = new Set(['stun', 'freeze', 'root', 'stagger', 'launch', 'interrupt']);
export const PHASES = ['windup', 'launch', 'hit', 'tick', 'impact', 'recovery', 'cleanup'];
export const tierOf = (e) => (e?.boss || e?.T?.boss || e?.T?.bossScale ? 'boss' : e?.elite || e?.leader ? 'elite' : 'normal');
export const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); };

// a cell a blow cannot pass (a wall, a realm's rock): the same test the projectiles use (projectiles.js)
export function blockedAt(g, x, z) {
  const W = g.world; if (!W) return false;
  try { return W.realm?.blocked ? !!W.realm.blocked(x, z) : !!W.collide?.blocked?.(x, z, .05); } catch { return false; }
}
// a clear line between two ground points (the first and last .6 m are her own and the foe's footing, never counted)
export function losClear(g, a, b) {
  const d = flat(a, b); if (d < 1.4) return true;
  const n = Math.ceil(d / .45);
  for (let i = 1; i < n; i++) { const k = i / n; if (k * d < .6 || (1 - k) * d < .6) continue; if (blockedAt(g, a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k)) return false; }
  return true;
}

// Roy 07.11 (skilllines.js): a blow's share of its skill's main blow (the biggest hit in its data), for its lines (main.js
// hitLines). c may be a pack's stand-in cast (a plain object: mage.js, jobt1.js pseudo)
const BMAX = new WeakMap();
function lineShare(c, beu) {
  const e = c?.e; if (!e || typeof e !== 'object') return 1;
  let m = BMAX.get(e); if (m == null) { m = Math.max(0, ...(Array.isArray(e.hits) ? e.hits : []).map((h) => +h?.beu || 0)); BMAX.set(e, m); }
  return m > 0 ? Math.min(1, beu / m) : 1;
}

// ------------------------------------------------------------------------------------------------ a cast
let SERIAL = 0;
export class Cast {
  constructor(core, id, o = {}) {
    const g = core.g, p = g.player;
    this.core = core; this.g = g; this.id = id; this.s = SKILLS[id] || o.s; this.e = CAT[id] || this.s?.cat || {}; this.serial = ++SERIAL;
    this.t = 0; this.events = []; this.owned = []; this.sets = new Map(); this.done = false; this.cancelled = null; this.flags = {};
    this.k = this.e.k ?? this.s?.tier ?? 1; this.tgt = o.tgt || null; this.p = p; this.kit = core.kit.bind(this);
    this.color = (EL[this.e.el] || EL.physical)[0];
    this.origin = { x: p.pos.x, y: p.pos.y, z: p.pos.z, f: p.facing || 0 };
    this.aim = p.castAim || null; // Roy 03.11: the cursor's ground point when she aimed with the mouse (skills.js castSkill), else null
    this.pose = o.pose !== false; this.carry = !!(this.s?.carry || this.e.carry); this.realm = g.world?.realm || null;
    this.end = Math.max(this.e.dur || this.s?.dur || .5, .3);
    this.poseDur = this.s?.dur || this.e.dur || .5;
    this.hitsOn = new Map(); // foe -> number of this cast's blows it took (the stack rule's "every third hit")
    const hs = this.e.hits || []; this.firstAt = hs.length ? Math.min(...hs.map((h) => h.at)) : (this.e.dot?.at ?? 0);
  }
  // an ultimate whose impact has begun is never cut short by another skill (Roy: it plays out like a short cutscene)
  get locked() { return !!(this.s?.ult || this.e.slot === 'ult') && this.t >= this.firstAt - 1e-6; }
  // another skill cuts into this one (castSkill): what has not happened yet never happens (pending blows, ticks, projectiles
  // not launched yet) and her pose's effects go; what already left her keeps living: a projectile in flight (kit entries
  // flagged `launched`) and a field placed on the ground ('point' skills once their first blow fell: their pulses go on)
  interrupt(reason = 'interrupt') {
    if (this.done) return false;
    const placed = this.e.tgt === 'point' && this.t >= this.firstAt;
    if (!placed) this.events.length = 0;
    const keep = [];
    for (const x of this.owned) { if (placed || x.launched) keep.push(x); else { try { if (x.kill) x.kill(); else if (x.isObject3D) this.core.kit.drop(x); } catch { /* gone */ } } }
    this.owned = keep; this.pose = false; this.interrupted = reason;
    if (this.g.player?.lift && this.liftOwner) this.g.player.lift = 0;
    this.core.emit('interrupt', { cast: this, reason, kept: keep.length, placed });
    if (!this.events.length && !keep.some((x) => !x.dead)) this.cleanup();
    return true;
  }
  // the facing she cast with, as a ground direction
  get dir() { return { x: Math.sin(this.origin.f), z: Math.cos(this.origin.f) }; }
  // where a ground-targeted skill lands: the foe she aimed at when it is in range and in sight, else straight ahead
  aimPoint(range = this.e.range || 8) {
    const t = this.tgt, o = this.origin;
    if (alive(t) && flat(o, t.pos) <= range + hitR(t) && losClear(this.g, o, t.pos)) return { x: t.pos.x, y: t.pos.y, z: t.pos.z };
    let d = Math.min(range, 6), dx = Math.sin(o.f), dz = Math.cos(o.f);
    const A = this.aim; // aimed with the mouse: toward the cursor's point, as far as it is (never past the range)
    if (A) { const ax = A.x - o.x, az = A.z - o.z, ad = Math.hypot(ax, az); if (ad > .05) { dx = ax / ad; dz = az / ad; d = Math.min(range, ad); } else d = 0; }
    for (let s = .5; s <= d; s += .5) if (blockedAt(this.g, o.x + dx * s, o.z + dz * s)) { d = Math.max(0, s - .6); break; }
    const x = o.x + dx * d, z = o.z + dz * d; return { x, y: this.g.world?.ground?.(x, z) ?? o.y, z };
  }
  // schedule fn at cast time `t` (seconds), tagged with a phase; the core emits the phase event when it runs
  at(t, phase, fn) { this.events.push({ t, phase, fn }); this.events.sort((a, b) => a.t - b.t); return this; }
  pulses(t0, n, every, phase, fn) { for (let i = 0; i < n; i++) this.at(t0 + i * every, phase, () => fn(i)); return this; }
  set(key) { let s = this.sets.get(key); if (!s) this.sets.set(key, (s = new Set())); return s; }
  own(x) { if (x) this.owned.push(x); return x; }
  // the cast is over at `t` (recovery, then cleanup)
  finish(t) { this.end = Math.max(this.end, t); return this; }
  update(dt) {
    this.t += dt;
    while (this.events.length && this.events[0].t <= this.t && !this.done) {
      const ev = this.events.shift();
      try { ev.fn?.(); } catch (err) { console.warn('skill', this.id, err); }
      if (ev.phase) this.core.emit(ev.phase, { cast: this });
    }
    if (!this.events.length && !this.done && (this.interrupted ? !this.owned.some((x) => !x.dead) : this.t >= this.end)) { this.core.emit('recovery', { cast: this }); this.cleanup(); }
  }
  cancel(reason = 'cancel') { if (this.done) return; this.cancelled = reason; this.events.length = 0; this.core.emit('cancel', { cast: this, reason }); this.cleanup(); }
  cleanup() {
    if (this.done) return; this.done = true;
    for (const x of this.owned) { try { if (x.kill) x.kill(); else if (x.isObject3D) this.core.kit.drop(x); } catch { /* gone */ } }
    this.owned.length = 0; this.sets.clear();
    if (this.g.player?.lift && this.liftOwner) this.g.player.lift = 0;
    this.core.emit('cleanup', { cast: this });
  }
}

// ------------------------------------------------------------------------------------------------ the core
export class SkillCore {
  constructor(g) {
    this.g = g; this.casts = []; this.listeners = []; this.tracked = new Set(); this.kit = new Kit(g, this);
    this.realm = undefined; this.last = null; this.stats = { casts: 0, hits: 0, ticks: 0 };
  }
  on(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  emit(type, data) { for (const f of this.listeners) { try { f({ type, ...data }); } catch { /* a listener's own fault */ } } }
  // a new cast of skill `id` (castSkill hands over the target it faced); the skill's pack fills its timeline
  start(id, o = {}) {
    this.casts = this.casts.filter((c) => !c.done);
    while (this.casts.length >= MAX_CASTS) this.casts.shift().cancel('budget'); // (the oldest goes; shift: a cancelled cast must leave the list)
    const c = new Cast(this, id, o); this.casts.push(c); this.stats.casts++;
    this.emit('windup', { cast: c });
    return c;
  }
  live(id) { return this.casts.filter((c) => !c.done && (!id || c.id === id)); }
  // the cast that holds her pose now (castSkill stamps p.castSerial), if any
  posed() { const sr = this.g.player?.castSerial; return this.casts.find((c) => !c.done && c.pose && c.serial === sr) || null; }
  cancelAll(reason = 'cancel') { for (const c of [...this.casts]) c.cancel(reason); this.casts = []; }
  // everything off: casts, statuses on every foe, the kit's objects (a realm change, a reload, a death)
  reset(reason = 'reset') {
    this.cancelAll(reason);
    for (const e of this.tracked) if (e._sk) e._sk.length = 0;
    this.tracked.clear(); this.kit.clear();
  }
  update(dt) {
    const g = this.g, p = g.player; if (!p) return;
    // a realm change or a teleport ends every cast and every status (the foes they were on are gone)
    const realm = g.world?.realm || null;
    if (this.realm !== undefined && realm !== this.realm) this.reset('realm');
    this.realm = realm;
    if (this.last && Math.hypot(p.pos.x - this.last.x, p.pos.z - this.last.z) > 40) this.reset('teleport');
    this.last = { x: p.pos.x, z: p.pos.z };
    if (p.dead) { if (this.casts.length) this.cancelAll('death'); }
    for (const c of this.casts) {
      if (c.done) continue;
      // a skill that carries her stops when a roll (or anything else) takes her out of its pose
      if (c.carry && c.pose && c.t < c.poseDur && (p.skillId !== c.id || p.castSerial !== c.serial)) { c.cancel('cut'); continue; } // (a roll clears skillId; another cast changes it)
      c.update(dt);
    }
    this.casts = this.casts.filter((c) => !c.done);
    this.tickStatuses(dt);
    this.kit.update(dt);
    // the HUD's blessing tray (main.js sets onTray), four times a second
    if (this.onTray && (this.trayT = (this.trayT || 0) - dt) <= 0) { this.trayT = .25; try { this.onTray(this.activeBuffs()); } catch { /* the HUD's own */ } }
  }

  // ---------------------------------------------------------------- targeting
  // shape: { kind: 'circle' | 'cone' | 'line', x, z, r, f, arc (full angle), len, w, cap, los: {x, z} | false, not: Set, filter }
  targets(sh) {
    const g = this.g, out = [];
    for (const e of g.enemies || []) {
      if (!alive(e) || e.peaceful || sh.not?.has(e)) continue;
      const er = hitR(e), dx = e.pos.x - sh.x, dz = e.pos.z - sh.z, d = Math.hypot(dx, dz);
      let inside = false, key = d;
      if (sh.kind === 'circle') inside = d < (sh.r || 1) + er;
      else if (sh.kind === 'cone') inside = d < (sh.r || 3) + er && (d < 1 || angDiff(Math.atan2(dx, dz), sh.f) < (sh.arc || 1.2) / 2);
      else if (sh.kind === 'line') { const fx = Math.sin(sh.f), fz = Math.cos(sh.f), along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); inside = along > -er && along < (sh.len || 8) + er && side < (sh.w || 1.2) / 2 + er; key = along; }
      if (!inside || (sh.filter && !sh.filter(e))) continue;
      if (sh.los !== false && !losClear(g, sh.los || sh, e.pos)) continue;
      out.push([key, e]);
    }
    out.sort((a, b) => a[0] - b[0]);
    const cap = sh.cap ?? 99; return out.slice(0, cap).map((x) => x[1]);
  }

  // ---------------------------------------------------------------- damage
  // one blow of `beu` on e (o: phase, set (once-per-set), tick / at / gap (AoeLedger), from, heavy, knock, snd, critAdd); false when it did not land
  strike(c, e, beu, o = {}) {
    if (!alive(e) || c.done) return false;
    if (o.set) { if (o.set.has(e)) return false; o.set.add(e); }
    if (o.tick != null && !(c.aoe || (c.aoe = new AoeLedger())).hit(o.tick, e, o.at ?? c.t, o.gap || 0)) return false; // (o.tick: a ground effect's tick, combatcore.js AoeLedger)
    const g = this.g; let mul = beu * c.k * dmgMulOf(c.s || SKILLS[c.id]); // (Roy 05.11, skillrules.js: an attack skill that is not an ultimate deals 80%)
    if (c.s?.ult && tierOf(e) === 'boss') mul *= ULT_BOSS_TAKEN;
    if (c.e.crowdK != null && c.hitsOn.size && c.hitsOn.keys().next().value !== e) mul *= c.e.crowdK; // (skills v4, the role rule: curve.js AOE_K on every foe after the cast's first)
    const from = o.from ? new THREE.Vector3(o.from.x, o.from.y ?? e.pos.y, o.from.z) : g.player.pos.clone();
    const r = g.hitEnemy(e, mul, !!o.heavy, from, { snd: o.snd, knock: o.knock ?? .3, critAdd: o.critAdd || 0, el: o.el || c.e.el, tags: c.e.tags, sid: c.id, lineK: lineShare(c, beu) }); // (tags: online STR / INT, main.js hitEnemy; sid: its lines, Roy 07.11 skilllines.js)
    c.hitsOn.set(e, (c.hitsOn.get(e) || 0) + 1);
    this.stats.hits++; this.emit('strike', { cast: c, id: c.id, e, beu, mul, phase: o.phase || 'hit', r });
    return r === true;
  }
  // a damage-over-time tick's size in hit points (no roll, no crit: her skill base x level power x the tick's beu x tierK)
  dotAmount(st, e) {
    const H = this.g.hero; if (!H) return 0;
    return skillBase(H.W) * Math.max(.01, H.stats.power) * st.beu * st.k * dmgMulOf(SKILLS[st.id]) * weaponEdge(H.W, e.level || 1) * (st.ult && tierOf(e) === 'boss' ? ULT_BOSS_TAKEN : 1)
      * (this.g.statDamage ? this.g.statDamage({ skill: true, tags: CAT[st.id]?.tags }) : 1); // BETA ONLINE: STR / INT (js/online/stats.js); never set in the campaign
  }
  // spec: { kind, n, every, beu, rule: 'refresh' | 'stack', max }
  dot(c, e, spec) {
    if (!alive(e)) return null;
    const list = e._sk || (e._sk = []), key = spec.kind + ':' + c.id, same = list.filter((s) => s.key === key);
    const crowd = c.e?.crowdK != null && c.hitsOn?.size && c.hitsOn.keys().next().value !== e ? c.e.crowdK : 1; // (skills v4: as strike)
    const mk = () => ({ key, kind: spec.kind, id: c.id, beu: spec.beu, k: c.k * crowd, every: spec.every || 1, left: spec.n, owe: spec.n, next: spec.every || 1, ult: !!c.s?.ult, color: c.color, at: this.g.time });
    let st;
    if (spec.rule === 'stack') {
      if (same.length < (spec.max || 1)) list.push((st = mk()));
      else { st = same.reduce((a, b) => (a.at <= b.at ? a : b)); st.owe += Math.max(0, spec.n - st.left); st.left = spec.n; st.at = this.g.time; }
    } else if (same.length) { st = same[0]; st.owe += Math.max(0, spec.n - st.left); st.left = spec.n; st.at = this.g.time; } // refresh: the remaining ticks start over, the rhythm keeps
    else list.push((st = mk()));
    // dmg155 (Roy 13.11, dotticks.js): what it owes (owe: in its old ticks) is paid in DOT_TICKS ticks DOT_EVERY s apart, one
    // number for all of a kind on this foe; a new application of that kind starts the 4 over with the whole debt (Roy 19.11: a v4
    // skill's damage-over-time in its dotPlan's ticks instead)
    { const Q = e._skq || (e._skq = {}), [n, every] = dotPlan(c.id, spec.kind), q0 = Q[spec.kind]; if (q0) { q0.q = n; if (q0.every !== every) { q0.every = every; q0.next = Math.min(q0.next, every); } } else Q[spec.kind] = { q: n, next: every, every }; const q = Q[spec.kind]; q.n0 = n; q.ck = -(++DOT_COL); } // (Roy 19.11: dotPlan; its ticks' numbers a column of their own, ui.js, a new one when the ticks start over; a negative key: never a line's, main.js colSerial, also on the wire, authority.js)
    this.tracked.add(e);
    this.emit('status', { cast: c, e, st, stacks: list.filter((s) => s.key === key).length });
    return st;
  }
  statusOn(e, kind) { return (e?._sk || []).filter((s) => !kind || s.kind === kind); }
  tickStatuses(dt) {
    const live = new Set(this.g.enemies || []);
    for (const e of [...this.tracked]) {
      const list = e._sk || [];
      if (!live.has(e) || e.dead) { list.length = 0; e._skq = null; this.tracked.delete(e); continue; }
      // the old rhythm still counts each status's ticks down (left: who reads it sees it as before), with no damage
      for (const st of list) { st.next -= dt; while (st.next <= 0 && st.left > 0) { st.next += st.every; st.left--; } }
      // dmg155 (Roy 13.11): the damage, in 4 ticks half a second apart, one number a kind: each status pays its debt's share
      const Q = e._skq;
      if (Q) for (const kind in Q) {
        const q = Q[kind]; q.next -= dt;
        while (q.next <= 0 && q.q > 0 && !e.dead) {
          q.next += q.every || DOT_EVERY;
          let amt = 0; const paid = [];
          for (const st of list) if (st.kind === kind && st.owe > 0) { const u = q.q === 1 ? st.owe : st.owe / q.q, a = u * this.dotAmount(st, e); st.owe = q.q === 1 ? 0 : st.owe - u; amt += a; paid.push([st, a, u]); }
          q.q--;
          if (!(amt > 0)) continue;
          e.damage(amt, e.pos, { skill: true, knock: 0, dot: kind, el: kind, col: q.ck ? { k: q.ck, n: q.n0, i: q.n0 - q.q - 1, gap: q.every || DOT_EVERY } : undefined }); // (straight to the foe: no crit, no item procs; entities.js keeps it quiet)
          for (const [st, a, u] of paid) { this.stats.ticks++; this.emit('dotTick', { id: st.id, e, beu: st.beu * u, mul: st.beu * u * st.k * dmgMulOf(SKILLS[st.id]), kind: st.kind, amount: a, units: u }); } // (beu, mul: this share's, u of its old ticks, so they still sum to n x beu)
          this.kit.dotPuff(e, paid[0][0]);
        }
        if (q.q <= 0) delete Q[kind];
      }
      for (let i = list.length - 1; i >= 0; i--) if (list[i].left <= 0 && !(list[i].owe > 0)) list.splice(i, 1);
      if (!list.length) { e._skq = null; this.tracked.delete(e); }
    }
  }

  // ---------------------------------------------------------------- control
  // spec: { k, dur, amt, elite, boss, bossSlow: [amt, dur] }; from: where a push / pull is measured from
  cc(c, e, spec, from) {
    if (!alive(e)) return false;
    const g = this.g, tier = tierOf(e), hard = HARD.has(spec.k), T = e.T || {};
    let f = tier === 'boss' ? (spec.boss ?? 0) : tier === 'elite' ? (spec.elite ?? .5) : 1;
    if (hard && tier === 'boss') {
      const [amt, dur] = spec.bossSlow || [BOSS_SOFT.slow, Math.min(BOSS_SOFT.dur, spec.dur || BOSS_SOFT.dur)];
      e.slowBy(amt, dur); this.emit('cc', { cast: c, e, k: 'slow', soft: spec.k, amt, dur }); return 'soft';
    }
    if (f <= 0) return false;
    if (hard) { // diminishing returns on one foe
      const dr = e._skDR && g.time - e._skDR.t < DR_WINDOW ? e._skDR : (e._skDR = { t: g.time, n: 0 });
      f *= .5 ** dr.n; dr.n++; dr.t = g.time;
    }
    const dur = (spec.dur || 0) * f, src = from || g.player.pos;
    switch (spec.k) {
      case 'slow': e.slowBy(Math.min(.8, (spec.amt || .2) * f), spec.dur || 1); break;
      case 'root': e.slowBy(1, dur); break;
      case 'stun': case 'freeze': if (e.feat) e.endFeat?.(); e.stunT = Math.max(e.stunT || 0, dur); if (spec.k === 'freeze') this.kit.frost(e, dur); break;
      case 'stagger': if (!T.noStagger && !e.feat && !e.mabS) { e.state = 'stagger'; e.t = Math.max(e.t || 0, dur); } break;
      case 'interrupt':
        if (!T.noStagger) {
          if (e.feat && e.feat.ph === 'wind') e.endFeat?.();
          if (e.mabS && e.mabS.ph === 'wind') g.mdb?.abilityEnd?.(e, true);
          if (['windup', 'aim', 'leapWind'].includes(e.state)) { e.state = 'stagger'; e.t = Math.max(.3, dur); }
        } break;
      case 'push': case 'pull': {
        if (T.turret) break;
        const a = Math.atan2(e.pos.x - src.x, e.pos.z - src.z) + (spec.side ? Math.PI / 2 * (Math.random() < .5 ? 1 : -1) : 0), dir = spec.k === 'pull' ? -1 : 1;
        let dist = (spec.amt || 1.5) * f * (T.heavy ? .35 : 1); if (spec.k === 'pull') dist = Math.min(dist, Math.max(0, flat(e.pos, src) - 1));
        const v = dist * 5.8; e.knock?.set(Math.sin(a) * v * dir, 0, Math.cos(a) * v * dir); break; // (knock decays by .003^dt: it covers v / 5.8 m)
      }
      case 'launch': if (!T.heavy) { e.vy = 4 + 6 * f; e.flinch = .4; } break;
      case 'mark': e.marked = Math.max(e.marked || 0, (g.skillFx?.now?.() ?? g.time) + (spec.dur || 3)); break;
      case 'weaken': e._skWeak = { amt: (spec.amt || .08) * f, until: g.time + (spec.dur || 3) }; break; // (read by nothing yet: stage B wires monster damage)
      default: return false;
    }
    this.emit('cc', { cast: c, e, k: spec.k, f, dur });
    return true;
  }

  // ---------------------------------------------------------------- blessings
  // spec: { power, speed, guard, atkSpeed, crit, dur, group, rank }; power is a share of what her level and gear give
  buff(c, spec, label) {
    const g = this.g, fx = g.skillFx, H = g.hero; if (!fx || !H) return false;
    const list = fx.buffs || (fx.buffs = []), now = fx.now(), gid = 'grp:' + (spec.group || c.id);
    const cur = list.find((b) => b.id === gid && b.until > now);
    if (cur && (cur.rank || 0) > (spec.rank || 0)) { g.floatAt?.(g.player.pos, L('ברכה חזקה יותר כבר פועלת', 'A stronger blessing holds'), 'miss', 2.9); this.emit('buff', { cast: c, refused: true }); return false; }
    const base = H.stats.power - (H.temp?.power || 0), bonus = {};
    if (spec.power) bonus.power = spec.power * base;
    for (const k of ['speed', 'guard', 'atkSpeed', 'crit']) if (spec[k]) bonus[k] = spec[k];
    bless(g, gid, bonus, spec.dur || 5, c.color, label || null);
    const b = list.find((x) => x.id === gid); if (b) { b.rank = spec.rank || 0; b.skill = c.id; b.dur = spec.dur || 5; }
    this.emit('buff', { cast: c, bonus, dur: spec.dur });
    return true;
  }
  // the blessings running now, for the HUD's tray: [{ id (skill), group, left, dur }]
  activeBuffs() {
    const fx = this.g.skillFx, now = fx?.now?.() ?? 0;
    return (fx?.buffs || []).filter((b) => b.skill && b.until > now).map((b) => ({ id: b.skill, group: b.id.slice(4), left: b.until - now, dur: b.dur || 1 }));
  }
}
