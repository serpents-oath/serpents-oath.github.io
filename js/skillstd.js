// Skill rework (v31): the data-driven runner. runStd(cast, hooks) plays a catalog entry's mechanics straight from its data
// (js/skilldata/segNN.js): targeting by `tgt`, every hit spec at its time (pulses, once-per-pulse / once-per-cast sets, caps,
// conditional arms, falloff), projectiles with real travel that walls stop, dashes and leaps that move her through the
// world's collision, damage-over-time, control and blessings, all through the core (skillcore.js). A skill's pack
// (js/skillpacks/segNN.js) calls it with hooks for its own look and sound; a skill whose pack is still a placeholder runs
// it with the generic look (genericHooks: telegraph, element-coloured bursts, a plain projectile), marked as such.
//
// hooks (all optional): windup(c) | telegraph(c, pt, life) | launch(c, from, dir, i) -> projectile entry (entry.obj moved by
// the runner) | impact(c, h, center, foes, i) | land(c, pos) | dashStart(c) | dashStep(c, pos) | dashEnd(c, pos) |
// buff(c) | end(c) | counter(c) -> true when a counter's condition held | full(c) -> true when a combo connected in full
import { blockedAt, losClear, alive, tierOf } from './skillcore.js';
import { hitR } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const SURE_CRIT = 10; // (a guaranteed critical blow: over any crit chance, also a lowered one)
const regular = (h) => !h.cond || h.cond === 'full' || h.cond === 'counter';

export function runStd(c, H = {}) {
  const e = c.e, core = c.core, g = c.g, p = c.p, hits = e.hits || [];
  c.hooks = H;
  H.windup?.(c);
  // what it aims at, fixed when it starts (a ground point, a marked foe)
  if (e.tgt === 'point' || e.tgt === 'leap') c.point = c.aimPoint(e.tgt === 'leap' ? e.move : e.range);
  if (['mark', 'tether', 'chain', 'proj', 'line'].includes(e.tgt)) c.markTgt = pickTarget(c);
  if (c.markTgt && e.tgt !== 'proj') { const t = c.markTgt; c.origin.f = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z); p.facing = c.origin.f; }
  const firstAt = hits.length ? Math.min(...hits.map((h) => h.at)) : (e.dot?.at ?? .5);
  if (e.tele) { const pt = c.point || p.pos; (H.telegraph || ((cc, q, life) => cc.kit.telegraph(q, { r: e.radius || 3, life, color: cc.color })))(c, pt, firstAt); }
  let last = 0;
  const lastRegular = [...hits].reverse().find(regular);
  if (e.tgt === 'proj') last = Math.max(last, scheduleProjectiles(c, H));
  else if (e.tgt === 'dash') last = Math.max(last, scheduleDash(c, H));
  else if (e.tgt === 'leap') last = Math.max(last, scheduleLeap(c, H));
  if (e.tgt !== 'proj') {
    for (const h of hits) {
      if ((e.tgt === 'dash' && h.phase === 'path') || (e.tgt === 'leap' && h.phase === 'land')) continue;
      const n = Math.max(1, h.n | 0), shared = h.once === 'cast' ? c.set('cast:' + hits.indexOf(h)) : null;
      c.pulses(h.at, n, h.every || 0, n > 1 ? 'tick' : 'hit', (i) => resolveHit(c, h, i, shared, h === lastRegular && i === n - 1, null, n > 1 ? tickOf(c, h, i) : null));
      last = Math.max(last, h.at + (n - 1) * (h.every || 0));
    }
  }
  // a damage-over-time with no blow to carry it lands on what is inside the shape
  if (e.dot && !hits.length) { const at = e.dot.at ?? .5; c.at(at, 'impact', () => { const fs = core.targets(shapeFor(c, {})); for (const f of fs) applyDot(c, f); applyCC(c, fs, 0, null); H.impact?.(c, { phase: 'dot' }, centerOf(c, {}), fs, 0); }); last = Math.max(last, at); }
  // a blessing: on herself, at once (a self-cast) or when the skill's last blow lands
  if (e.buff || e.heal?.pct) { const at = e.tgt === 'self' ? (H.buffAt ?? .12) : last + .02; c.at(at, 'launch', () => { if (e.buff && e.buff.cond !== 'alt') core.buff(c, e.buff); if (e.heal?.pct) { const mx = g.hero?.maxHp || p.maxHp || 100; p.hp = Math.min(mx, (p.hp || 0) + mx * e.heal.pct); } H.buff?.(c); }); last = Math.max(last, at); }
  c.at(Math.max(last + .05, Math.min(c.end, last + .6)), 'impact', () => H.end?.(c));
  c.finish(Math.max(e.dur || .5, last + (H.tail ?? .5)));
  return c;
}

// the foe a single-target skill locks onto: the one she faced if it is in range and in sight, else the nearest ahead
function pickTarget(c) {
  const e = c.e, t = c.tgt, o = c.origin, R = e.range || 10;
  if (alive(t) && flat(o, t.pos) <= R + hitR(t) && losClear(c.g, o, t.pos)) return t;
  return c.core.targets({ kind: 'cone', x: o.x, z: o.z, f: o.f, r: R, arc: c.aim ? .5 : 1.6, cap: 1 })[0] || null; // (aimed with the mouse: only a foe in a narrow cone about the cursor's way)
}
export function centerOf(c, h) {
  const e = c.e, p = c.p;
  if ((e.tgt === 'point') && c.point) return c.point;
  if (e.tgt === 'mark' || e.tgt === 'tether' || e.tgt === 'chain') return c.markTgt?.pos || c.aimPoint(e.range);
  return { x: p.pos.x, y: p.pos.y, z: p.pos.z };
}
export function shapeFor(c, h) {
  const e = c.e, p = c.p, cap = h.cap ?? e.cap ?? 8, ctr = centerOf(c, h), los = e.los === false ? false : undefined;
  switch (e.tgt) {
    case 'melee': case 'cone': return h.r ? { kind: 'circle', x: p.pos.x, z: p.pos.z, r: h.r, cap, los } : { kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: e.range || 3, arc: e.arc || 1.2, cap, los };
    case 'line': return { kind: 'line', x: c.origin.x, z: c.origin.z, f: c.origin.f, len: e.range || 10, w: e.width || 1.2, cap, los };
    case 'mark': case 'tether': case 'chain': return { kind: 'circle', x: ctr.x, z: ctr.z, r: h.r || .2, cap: h.r ? cap : 1, los: { x: c.origin.x, z: c.origin.z }, filter: h.r ? null : (f) => f === c.markTgt };
    default: return { kind: 'circle', x: ctr.x, z: ctr.z, r: h.r || e.radius || 3, cap, los: e.tgt === 'point' ? { x: ctr.x, z: ctr.z } : los };
  }
}
const condHolds = (c, h) => {
  if (h.cond === 'counter') return c.flags.countered ?? (c.flags.countered = !!c.hooks.counter?.(c));
  if (h.cond === 'alt') { const main = (c.e.hits || []).find((x) => x.cond === 'counter' || x.cond === 'full'); return main ? !condHolds(c, main) : true; }
  if (h.cond === 'full') return c.flags.full ?? (c.flags.full = c.hooks.full ? !!c.hooks.full(c) : true);
  return true;
};
// a multi-pulse hit's pulse i as a ground tick (skillcore.js strike: tick / gap / at, combatcore.js AoeLedger)
export const tickOf = (c, h, i) => ({ tick: (c.e.hits || []).indexOf(h) * 256 + i, gap: (h.every || 0) * .5, at: (h.at || 0) + i * (h.every || 0) });
// one hit spec's pulse i: find the foes, strike each once (per pulse or per cast), then statuses and control
export function resolveHit(c, h, i, shared, carriesDot, forced, tk = null) {
  const e = c.e, core = c.core;
  if (!condHolds(c, h)) return [];
  let foes;
  if (forced) foes = forced;
  else if (h.cond === 'others') { const pr = c.primary; if (!pr) return []; foes = core.targets({ kind: 'circle', x: pr.pos.x, z: pr.pos.z, r: e.radius || 2.4, cap: (h.cap ?? e.cap ?? 6), not: new Set([pr]), los: { x: pr.pos.x, z: pr.pos.z } }); }
  else foes = core.targets(shapeFor(c, h));
  if (h.cond === 'armored') foes = foes.filter((f) => tierOf(f) === 'normal' && (f.T?.guard || f.T?.mimic || f.shellUntil > c.g.time || f.wallUntil > c.g.time));
  const set = shared || (h.once === 'pulse' || !shared ? new Set() : shared), ctr = centerOf(c, h), struck = [];
  foes.forEach((f, idx) => {
    let beu = h.beu * (h.falloff ? (1 - h.falloff) ** idx : 1);
    if (h.bonusDebuffed && (core.statusOn(f).length || f.slowT > 0 || f.marked > c.g.time)) beu *= 1 + h.bonusDebuffed;
    if (core.strike(c, f, beu, { set, phase: h.phase, from: ctr, heavy: !!h.heavy, tick: tk?.tick, gap: tk?.gap, at: tk?.at, critAdd: h.crit ? SURE_CRIT : 0 })) struck.push(f); // (h.crit: a guaranteed critical blow, Roy 25.11 online warrior / archer)
  });
  if (!c.primary && struck.length) c.primary = struck[0];
  if (e.heal?.leech && struck.length) { const p = c.p, mx = c.g.hero?.maxHp || 100, cap = mx * (e.heal.cap || .1); c.leech = c.leech || 0; const add = Math.min(cap - c.leech, struck.length * h.beu * c.k * 6 * e.heal.leech); if (add > 0) { c.leech += add; p.hp = Math.min(mx, p.hp + add); } }
  // statuses: a stacking poison every third blow on that foe; any other on the skill's last regular blow
  if (e.dot) for (const f of struck) {
    if (e.dot.rule === 'stack' && e.dot.apply) { const n = c.hitsOn.get(f) || 0, every = Math.max(1, Math.floor(Math.max(1, h.n | 0) / e.dot.apply)); if (n % every === 0) applyDot(c, f); }
    else if (carriesDot) applyDot(c, f);
  }
  applyCC(c, struck, i, h);
  c.hooks.impact?.(c, h, ctr, struck, i);
  return struck;
}
export function applyDot(c, f) { if (c.e.dot) c.core.dot(c, f, c.e.dot); }
export function applyCC(c, foes, i, h) {
  const e = c.e; if (!e.cc || !foes.length) return;
  const first = !h || (e.hits || []).filter(regular)[0] === h;
  for (const spec of e.cc) {
    if (spec.every) { if ((i + 1) % spec.every) continue; }
    else if (!first || i > 0) continue;
    const from = spec.center ? centerOf(c, h || {}) : c.p.pos;
    for (const f of foes) {
      if (spec.ifPoisoned && !c.core.statusOn(f, 'poison').some((s) => s.id !== c.id || s.at < c.g.time - .05)) continue;
      if (spec.bossOnly && tierOf(f) !== 'boss') continue;
      c.core.cc(c, f, spec, from);
    }
  }
}

// ------------------------------------------------------------------------------------------------ projectiles
function scheduleProjectiles(c, H) {
  const e = c.e, hits = (e.hits || []).filter((h) => h.travel && h.cond !== 'others'), others = (e.hits || []).filter((h) => h.travel && h.cond === 'others');
  let last = 0;
  for (const h of hits) {
    const n = Math.max(1, h.n | 0);
    for (let i = 0; i < n; i++) {
      const at = h.at + i * (h.every || 0);
      c.at(at, 'launch', () => launch(c, H, h, i, others, i === n - 1));
      last = Math.max(last, at + (e.range || 12) / (e.speed || 20));
    }
  }
  return last;
}
function launch(c, H, h, i, others, lastOne) {
  const e = c.e, g = c.g, p = c.p, f = p.facing, spread = (h.n > 1 ? (i - (h.n - 1) / 2) * .07 : 0);
  const from = { x: p.pos.x + Math.sin(f) * .6, y: p.pos.y + 1.25, z: p.pos.z + Math.cos(f) * .6 };
  let dir;
  const t = alive(c.markTgt) ? c.markTgt : null;
  if (t) { const a = Math.atan2(t.pos.x - from.x, t.pos.z - from.z) + spread; dir = { x: Math.sin(a), z: Math.cos(a) }; } else dir = { x: Math.sin(f + spread), z: Math.cos(f + spread) };
  const n0 = c.owned.length; // (everything made from here on has left her: a skill cutting into this one leaves it flying)
  const ent = H.launch ? H.launch(c, from, dir, i) : c.kit.core(from, { color: c.color, r: .14, life: 3 });
  const pos = { ...from }, R = e.range || 12, sp = e.speed || 20; let went = 0, done = false;
  const stepper = c.kit.add(null, R / sp + .2, (en, k, dt) => {
    if (done) return false;
    // a wall stops it where it is; a foe in its way takes it. In steps of .4 m at most: at a low frame rate (dt up to 1/20 s) a
    // fast arrow (42 m/s: 2.1 m a frame) jumped over a foe's .9 m between two checks and missed it (Backstep Shot, jobs_t1)
    const D0 = Math.min(sp * dt, R - went), ns = Math.max(1, Math.ceil(D0 / .4)); let wall = false, hitF = null;
    for (let j = 0; j < ns && !wall && !hitF; j++) {
      const d = D0 / ns; pos.x += dir.x * d; pos.z += dir.z * d; went += d;
      wall = went > .8 && blockedAt(g, pos.x, pos.z);
      hitF = wall ? null : c.core.targets({ kind: 'circle', x: pos.x, z: pos.z, r: .45, cap: 1, los: false })[0];
    }
    const gy = c.kit.raw.ground(pos.x, pos.z, from.y - 1.25); pos.y = Math.max(gy + .9, pos.y + (gy + 1.1 - pos.y) * Math.min(1, dt * 4));
    if (ent?.obj) { ent.obj.position.set(pos.x, pos.y, pos.z); ent.obj.lookAt?.(pos.x + dir.x, pos.y, pos.z + dir.z); }
    H.fly?.(c, pos, dir, i);
    if (wall || hitF || went >= R - 1e-6) {
      done = true; ent?.kill?.();
      const at = { x: pos.x, y: pos.y, z: pos.z };
      if (hitF) {
        resolveHit(c, h, i, null, lastOne, [hitF]);
        for (const o of others) resolveHit(c, o, 0, null, false);
      }
      H.contact?.(c, at, hitF, wall, i);
      return false;
    }
  });
  for (let k = n0; k < c.owned.length; k++) c.owned[k].launched = true;
  return stepper;
}

// ------------------------------------------------------------------------------------------------ dashes and leaps
// the one foe of `foes` nearest the start (x0, z0) along the dash line `dir` (a dash with e.first strikes only that one)
export function firstAlong(foes, x0, z0, dir) {
  let best = null, bd = Infinity;
  for (const f of foes) { const d = (f.pos.x - x0) * dir.x + (f.pos.z - z0) * dir.z; if (d < bd) { bd = d; best = f; } }
  return best ? [best] : [];
}
function scheduleDash(c, H) {
  const e = c.e, p = c.p, hits = e.hits || [], path = hits.filter((h) => h.phase === 'path' || h.phase === 'first' || h.phase === 'dash');
  const at0 = path.length ? Math.min(...path.map((h) => h.at)) : .06, dist = e.move || 6, T = Math.min(e.dur * .7, Math.max(.16, dist / 22));
  const runs = Math.max(1, ...path.map((h) => h.n | 0)), gap = path.find((h) => h.n > 1)?.every || 0;
  for (let r = 0; r < runs; r++) {
    const t0 = at0 + r * gap;
    c.at(t0, 'launch', () => {
      if (e.iframes && r === 0) p.inv = Math.max(p.inv || 0, e.iframes);
      H.dashStart?.(c, r);
      let went = 0, last = { x: p.pos.x, z: p.pos.z }; const set = new Set(), f = p.facing, dir = { x: Math.sin(f), z: Math.cos(f) }, sx = p.pos.x, sz = p.pos.z;
      c.kit.add(null, T + .05, (en, k, dt) => {
        if (went >= dist) return false;
        const step = Math.min(dist - went, dist / T * dt);
        if (!p.moveBy(dir.x * step, dir.z * step)) { went = dist; H.dashEnd?.(c, p.pos, true, r); return false; } // a wall: she stops there
        went += step; H.dashStep?.(c, p.pos, r);
        // every foe the swept band crosses is struck once by this run (once per cast for a once: 'cast' path)
        const sh = { kind: 'line', x: last.x, z: last.z, f, len: Math.hypot(p.pos.x - last.x, p.pos.z - last.z) + .3, w: e.width || 1.4, cap: e.cap ?? 6, los: false };
        const fs = c.core.targets(sh); last = { x: p.pos.x, z: p.pos.z };
        for (const h of path) {
          const shared = h.once === 'cast' ? c.set('path') : set;
          let fresh = fs.filter((x) => !shared.has(x) && (c.hitsOn.size < (e.cap ?? 6) || c.hitsOn.has(x)));
          // Roy 07.11 (v38, "every dash shorter, hitting the first monster only"): e.first = the foe nearest the start of this run, once
          if (e.first) fresh = shared.size ? [] : firstAlong(fresh, sx, sz, dir);
          if (!fresh.length) continue;
          if (e.stopAtFirst && h.phase === 'first') { resolveHit(c, h, r, shared, h === path[path.length - 1], [fresh[0]]); for (const o of (e.hits || []).filter((q) => q.cond === 'others')) resolveHit(c, o, 0, null, false); went = dist; H.dashEnd?.(c, p.pos, false, r); return false; }
          resolveHit(c, h, r, shared, h === path[path.length - 1], fresh);
        }
        if (went >= dist) { H.dashEnd?.(c, p.pos, false, r); return false; }
      });
    });
  }
  return at0 + (runs - 1) * gap + T;
}
function scheduleLeap(c, H) {
  const e = c.e, p = c.p, land = (e.hits || []).find((h) => h.phase === 'land'), tLand = land ? land.at : e.dur * .8, t0 = .1, pt = c.point;
  c.at(t0, 'launch', () => {
    H.dashStart?.(c, 0);
    const sx = p.pos.x, sz = p.pos.z, dx = pt.x - sx, dz = pt.z - sz, D = Math.min(Math.hypot(dx, dz), e.move || 8), a = Math.atan2(dx, dz), T = tLand - t0;
    let k0 = 0; c.liftOwner = true;
    c.kit.add(null, T, (en, k) => {
      const want = D * k - D * k0; k0 = k;
      if (want > 0) p.moveBy(Math.sin(a) * want, Math.cos(a) * want);
      p.lift = Math.sin(Math.PI * k) * Math.min(3.2, 1 + D * .3); H.dashStep?.(c, p.pos, 0);
      if (k >= .999) { p.lift = 0; return false; }
    });
  });
  c.at(tLand, 'impact', () => {
    p.lift = 0; H.land?.(c, p.pos);
    if (land) resolveHit(c, land, 0, null, true, c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: land.r || e.radius || 2.6, cap: land.cap ?? e.cap ?? 6 }));
  });
  return tLand;
}

// ------------------------------------------------------------------------------------------------ the placeholder look
// PLACEHOLDER behaviour (stage A): what a catalog skill without its own authored pack looks like. It plays the true mechanics
// above with plain element-coloured pieces from the kit. Batch agents replace it skill by skill (js/skillpacks/segNN.js).
export function genericHooks(color) {
  return {
    placeholder: true,
    windup(c) { c.kit.shock(c.p.pos, { color: c.color, r0: .2, r1: 1.2, life: .3 }); },
    impact(c, h, ctr, foes) {
      const r = h?.r || c.e.radius || 1.2;
      if (['around', 'point', 'leap'].includes(c.e.tgt) || h?.r) c.kit.shock(ctr, { color: c.color, r0: .3, r1: r, life: .35 });
      for (const f of foes) c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: c.color, r: .9 });
      if (!foes.length && c.e.tgt !== 'self') c.kit.flash({ x: ctr.x, y: ctr.y + .6, z: ctr.z }, { color: c.color, r: .8 });
    },
    buff(c) { c.kit.runes(c.p.pos, { n: 4, r: .9, color: c.color, life: .8 }); },
    dashStep(c, pos) { if (Math.random() < .5) c.g.fx?.spawn?.(pos.clone ? pos.clone().setY(pos.y + .4) : pos, 1, { colors: [c.color], speed: .5, life: .3 }); },
  };
}
