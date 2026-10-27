// BETA ONLINE, Phase E: the stat points' balance, in one place (Roy's spec §8; the audit's "bonus" model, phase-a-audit.md
// section 2.1). ONLINE ONLY: the campaign never reads this file's numbers (js/online/stats.js installs them in online mode).
// All values are PROVISIONAL, tuned against the level-only hero (js/pacing.js heroStats) so the monster tables need no change.
//
// The model. Today's automatic growth by level stays exactly as it is. Each stat point adds a small PERCENT of what the
// character already has; a stat's points are summed into one additive bonus per effect, capped per stat, and applied once.
//
// Calculation order (rpg.js Hero.stats and Hero.W; one stat multiplier, never stacked twice):
//   1. level base               pacing.js heroStats(level): maxHp, maxMp, power, guard
//   2. + gear flat              catalog.js heroEquip: hp, mp, power, guard, crit, atkSpeed, speed, ... (and skill blessings)
//   3. x set packages           power and guard x (1 + package); attack speed and crit added (existing)
//   4. x (1 + stat bonus)       maxHp, maxMp; physical / magic hits (main.js hitEnemy, skillcore.js dotAmount)
//      + stat bonus             guard, crit, attack speed, move speed (already shares, so the stat's share is added)
//   5. caps                     the existing ones: catalog.js CAPS (guard .6, atkSpeed .75, move .6), rpg.js STAT_CAP.crit .85
//
// Points are DERIVED, never stored as a counter: owned = 8 x (level - 1), unspent = owned - sum(alloc). A level-1 character
// has 0. The server (allocate_stats, server/supabase/migrations/20261028120000_phase_e_stats.sql) checks every allocation
// with the same keys and the same 8 a level; server/supabase/test/db.test.mjs and tests/online_stats.mjs check they agree.
// Spending points never heals (current HP/MP stay, clamped to the new maximum: rpg.js Hero.clamp); a level-up still heals to
// full (an existing rule). No reset in BETA, so spent points never come back (the server refuses a lower value).

export const POINTS_PER_LEVEL = 8;
export const MAX_LEVEL = 300;
// the allocatable stats, in the order the window shows them ("spd": Roy 26.10 18:25, online only)
export const STAT_KEYS = Object.freeze(['str', 'dex', 'int', 'vit', 'hp', 'mp', 'spd']);

// per point (a fraction: .001 = +0.1%) and the most the stat can add (cap), for each effect
//   phys   physical damage: basic attacks, and skills not tagged magic (legacy skills default to physical)
//   magic  magic damage: skills tagged `magic` (catalog) or cast as magic (legacy: hitEnemy extra.magic)
//   hp/mp  max HP / max Mana, as a share of the level's and gear's own
//   guard  damage reduction, in absolute points (.00005 = +0.005 percentage points)
//   atkSpeed, crit, speed: added to the hero's own shares
export const STATS = Object.freeze({
  str: { phys: { per: .001, cap: 1 } },                                       // +0.10% physical damage, up to +100%
  dex: { atkSpeed: { per: .0003, cap: .15 }, crit: { per: .0001, cap: .05 } }, // +0.03% attack speed (to +15%), +0.01% crit (to +5%)
  int: { magic: { per: .001, cap: 1 }, mp: { per: .0003, cap: .3 } },        // +0.10% magic damage (to +100%), +0.03% max Mana (to +30%)
  vit: { hp: { per: .0006, cap: .6 }, guard: { per: .00005, cap: .05 } },    // +0.06% max HP (to +60%), +0.005 points of guard (to +5)
  hp: { hp: { per: .001, cap: 1 } },                                          // +0.10% max HP, up to +100%
  mp: { mp: { per: .001, cap: 1 } },                                          // +0.10% max Mana, up to +100%
  // SPD: +0.05% move speed a point, up to +35%. The fast-run pose (another branch) starts above +30% over the base speed
  // (FAST_RUN 1.3): from points alone that is 601 points (all of a level-76 character's, or half of a level-151's), so it is a
  // real investment; gear's move speed (boots, wings) gets there sooner. The game's own cap on move speed (CAPS.move .6) holds.
  spd: { speed: { per: .0005, cap: .35 } },
});
export const FAST_RUN = 1.3; // (for the window's note; entities.js on the run-pose branch holds the real threshold)

// the effects, zero: what the campaign (and a character with nothing spent) gets
export const NO_BONUS = Object.freeze({ phys: 0, magic: 0, hp: 0, mp: 0, guard: 0, atkSpeed: 0, crit: 0, speed: 0 });

export const pointsTotal = (level) => POINTS_PER_LEVEL * (Math.max(1, Math.min(MAX_LEVEL, Math.floor(+level) || 1)) - 1);
// an allocation as the game holds it: every key, whole numbers >= 0 (anything else is 0; unknown keys dropped)
export function cleanAlloc(a) {
  const o = {};
  for (const k of STAT_KEYS) { const v = a && typeof a === 'object' ? Number(a[k]) : 0; o[k] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0; }
  return o;
}
export const spent = (a) => STAT_KEYS.reduce((s, k) => s + (cleanAlloc(a)[k]), 0);
export const unspent = (level, a) => pointsTotal(level) - spent(a);
// what one stat's points add to one effect (capped)
export const statEffect = (key, eff, n) => { const e = STATS[key]?.[eff]; return e ? Math.min(e.cap, Math.max(0, n | 0) * e.per) : 0; };
// the bonus of a whole allocation: one additive term per effect, each stat capped on its own
export function statBonus(a) {
  const A = cleanAlloc(a), out = { ...NO_BONUS };
  for (const k of STAT_KEYS) for (const [eff, e] of Object.entries(STATS[k])) out[eff] += Math.min(e.cap, A[k] * e.per);
  return out;
}
// the same rules the server applies (allocate_stats): the problem with moving from `from` to `to` at this level, or null
export function allocProblem(level, to, from = null) {
  if (!to || typeof to !== 'object' || Array.isArray(to)) return 'ALLOC_INVALID';
  for (const [k, v] of Object.entries(to)) {
    if (!STAT_KEYS.includes(k)) return 'ALLOC_UNKNOWN_KEY';
    if (typeof v !== 'number' || !Number.isInteger(v)) return 'ALLOC_INVALID';
    if (v < 0) return 'ALLOC_NEGATIVE';
  }
  if (Object.values(to).some((v) => v > 100000)) return 'ALLOC_OVER';
  if (from) { const F = cleanAlloc(from), T = cleanAlloc(to); if (STAT_KEYS.some((k) => T[k] < F[k])) return 'ALLOC_DECREASE'; }
  if (spent(to) > pointsTotal(level)) return 'ALLOC_OVER';
  return null; // (checked in the server's order, so both name the same problem first)
}
