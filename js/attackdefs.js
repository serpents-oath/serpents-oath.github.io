// combat81 (Roy 11.11, "SerpentsOath_Weapon_Combat_Animation_Overhaul.md" section 12: data-driven attack definitions).
// ONE pure module (no DOM, no three.js): a read-only view of the attacks the game already plays, so the animation layer
// (models.js BODY_SWING), the tests and the docs read the same numbers. It is NOT a second source of truth: every
// definition is derived from the live STYLE table (entities.js STYLE, plus the online jobs' styles js/online/jobarms.js
// adds to the same object), which keeps owning durations, hit frames, damage weights and extras. Nothing here changes a
// blow's timing, damage, reach or who is the authority online.
//
// entities.js calls bindStyles(STYLE) once at load; the online styles join the same object later and are picked up on
// first use (the cache is per style key, filled lazily, never per frame).
//
// An AttackDefinition (spec 12, adapted to this game; times are FRACTIONS of the move, as entities.js plays them, and
// seconds at a given pace through defSeconds):
//   id               'style:key'   key = the named move (st.move, e.g. 'bash', 'cross') or 'p' + the keys' pose index
//   style, stepIx    the weapon style and the combo step (-1: the charged / heavy strike)
//   baseDur          the move's base length in seconds before the pace (STYLE dur); real length = baseDur / atkSp
//   hits             [{ at, mul, heavy, arc, reach, knock, stagger, ranged }] one entry per defined damage event (entities.js
//                    fires each exactly once per move instance: Player.hitIx)
//   phases           startup [0, first hit), active [first hit, last hit], followThrough (last hit, chainAt],
//                    recovery (chainAt, 1]; bufferFrom: when a queued press is already taken (any time in the move,
//                    entities.js atkQ), chainAt: the earliest a chained next move may start (last hit + CHAIN_PAD)
//   combo            the next step's index (wraps), finisher: true on the last step (a pause follows it)
//   collision        'cone' (main.js g.playerHit: reach + half-angle) | 'projectile' (an arrow / orb that lands on impact)
//   impact           'light' | 'heavy' | 'finisher' (combatfeel.js / knockback.js read the same flags off the hit extras)
export const CHAIN_PAD = .12; // (entities.js startMove: chainAt = last hit + .12, catalog.js CHAIN_PAD)
let STYLES = null;
const PK = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const _cache = new Map(); // style -> Map(key -> def)
export function bindStyles(S) { STYLES = S; _cache.clear(); }
const hitOf = (h) => { const x = h[2] || {}; return { at: h[0], mul: h[1], heavy: !!x.heavy, arc: x.arc ?? null, reach: x.reach || 0, knock: x.knock ?? null, stagger: x.stagger ?? null, ranged: !!(x.shot || x.orb) }; };
function defOf(style, st, M, stepIx, key) {
  const hits = M.h.map(hitOf), first = hits[0].at, last = hits[hits.length - 1].at, chainAt = Math.min(1, last + CHAIN_PAD);
  const fin = stepIx < 0 || stepIx === st.steps.length - 1, ranged = hits.some((h) => h.ranged);
  return Object.freeze({
    id: style + ':' + key, style, key, stepIx, baseDur: M.dur, hits: Object.freeze(hits), n: hits.length,
    hitTimes: Object.freeze(hits.map((h) => h.at)), // (the animation layer reads this every frame: no allocation there)
    phases: Object.freeze({ startup: [0, first], active: [first, last], followThrough: [last, chainAt], recovery: [chainAt, 1], bufferFrom: 0, chainAt }),
    combo: stepIx < 0 ? 0 : (stepIx + 1) % st.steps.length, finisher: fin, step: M.step ?? st.step ?? 0,
    collision: ranged ? 'projectile' : 'cone', impact: stepIx < 0 || fin ? 'finisher' : hits.some((h) => h.heavy) ? 'heavy' : 'light',
  });
}
function build(style) {
  const st = STYLES?.[style]; if (!st?.steps) return null;
  const m = new Map();
  st.steps.forEach((M, i) => { const k = M.move || 'p' + (M.pose ?? i); if (!m.has(k)) m.set(k, defOf(style, st, M, i, k)); });
  if (st.heavy) { const k = st.heavy.move || 'p' + (st.heavy.pose ?? 2); if (!m.has(k)) m.set(k, defOf(style, st, st.heavy, -1, k)); m.set('heavy', defOf(style, st, st.heavy, -1, 'heavy')); }
  _cache.set(style, m); return m;
}
// the definition a rig is playing: style + (named move | pose index). null when the style is unknown (a monster's swing)
export function attackDef(style, move, pose) {
  const m = _cache.get(style) || build(style); if (!m) return null;
  return m.get(move || PK[pose | 0] || 'p' + (pose | 0)) || null; // (PK: no string built per frame)
}
export function allDefs() { // every style's definitions (tests, docs)
  const out = []; if (!STYLES) return out;
  for (const s of Object.keys(STYLES)) { const m = _cache.get(s) || build(s); if (m) for (const [k, d] of m) if (k === d.key) out.push(d); }
  return out;
}
// seconds of each phase at a pace atkSp (entities.js: atkDur = baseDur / atkSp; ATK_SLOW is inside atkSp)
export function defSeconds(d, atkSp) {
  const D = d.baseDur / Math.max(1e-6, atkSp), P = d.phases;
  return { dur: D, startup: P.startup[1] * D, active: (P.active[1] - P.active[0]) * D, followThrough: (P.followThrough[1] - P.followThrough[0]) * D, recovery: (1 - P.chainAt) * D, firstHit: P.startup[1] * D };
}
