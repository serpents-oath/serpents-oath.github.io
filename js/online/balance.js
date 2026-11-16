// BETA ONLINE, Phase E: the stat points' balance, in one place (Roy's spec §8; the audit's "bonus" model, phase-a-audit.md
// section 2.1). ONLINE ONLY: the campaign never reads this file's numbers (js/online/stats.js installs them in online mode).
// All values are PROVISIONAL, tuned against the level-only hero (js/pacing.js heroStats) so the monster tables need no change.
//
// The model (JOBS, spec 3.4-3.5, Roy 28.10): the hero's power is StatPower (statPower below), from the primary and secondary
// stats of her job, in place of the level's power; every stat point also adds a small PERCENT side effect (STR max HP, DEX
// crit, INT max Mana, LUK evasion, VIT / HP / MP / SPD as before), summed into one additive bonus per effect, uncapped.
//
// Calculation order (rpg.js Hero.stats and Hero.W; one stat multiplier, never stacked twice):
//   1. level base               pacing.js heroStats(level): maxHp, maxMp, power, guard
//   2. + gear flat              catalog.js heroEquip: hp, mp, power, guard, crit, atkSpeed, speed, ... (and skill blessings)
//   3. x set packages           power and guard x (1 + package); attack speed and crit added (existing)
//   1b. StatPower               in place of the level's power (jobs.js / stats.js: the stat layer's `power`, rpg.js Hero.stats)
//   4. x (1 + stat bonus)       maxHp, maxMp; the job's corrections on a hit (stats.js statDamage: a mage's basic blow, a
//                               weapon of another job, a weapon whose secondary-stat need is not met)
//      + stat bonus             guard, crit, attack speed, move speed (already shares, so the stat's share is added)
//   5. caps                     the existing ones: catalog.js CAPS (guard .6, atkSpeed .75, move .6), rpg.js STAT_CAP.crit .85
//
// Points are DERIVED, never stored as a counter: owned = 8 x (level - 1), unspent = owned - sum(alloc). A level-1 character
// has 0. The server (allocate_stats, server/supabase/migrations/20261028120000_phase_e_stats.sql) checks every allocation
// with the same keys and the same 8 a level; server/supabase/test/db.test.mjs and tests/online_stats.mjs check they agree.
// Spending points never heals (current HP/MP stay, clamped to the new maximum: rpg.js Hero.clamp); a level-up still heals to
// full (an existing rule). Spent points come back only with the Water of Lethe (spec 3.10: rpc/reset_stats, jobs migration
// 20261101120000_jobs_core.sql); allocate_stats still refuses a lower value. With jobs, each job has its own page (spec 5.6).

export const POINTS_PER_LEVEL = 8;
export const MAX_LEVEL = 300;
// the allocatable stats, in the order the window shows them ("spd": Roy 26.10 18:25, online only; "luk": the jobs spec 3.2)
export const STAT_KEYS = Object.freeze(['str', 'dex', 'int', 'luk', 'vit', 'hp', 'mp', 'spd']);

// JOBS (Roy's jobs spec, SerpentsOath_Jobs.md 3.4-3.6, 28.10): "like MapleStory, the character's strength comes from the stats,
// not from the level". Every point is now a side effect with NO cap (3.5); the damage comes from StatPower below, which takes the
// place of the level's power (pacing.js heroStats power = 1 + .06 (L - 1)). The only cap left is the fight's own: crit 85%
// (rpg.js STAT_CAP), guard / move speed (catalog.js CAPS).
// per point (a fraction: .001 = +0.1%) for each effect, cap Infinity (kept in the shape for the window and older tests)
//   hp/mp  max HP / max Mana, as a share of the level's and gear's own
//   guard  damage reduction, in absolute points (.00005 = +0.005 percentage points)
//   crit, speed: added to the hero's own shares
// (Gone, 3.5 "goes away": STR's physical damage and INT's magic damage, now StatPower; DEX's attack speed. LUK has no linear
// row: its evasion depends on the level gap to the monster, evadeChance below.)
const NO_CAP = Infinity;
export const STATS = Object.freeze({
  str: { hp: { per: .0002, cap: NO_CAP } },                                   // +0.02% max HP a point (500 -> +10%)
  dex: { crit: { per: .0001, cap: NO_CAP } },                                 // +0.01% crit a point (500 -> +5%)
  int: { mp: { per: .0006, cap: NO_CAP } },                                   // +0.06% max Mana a point (500 -> +30%)
  luk: {},                                                                    // evasion (evadeChance)
  vit: { hp: { per: .0006, cap: NO_CAP }, guard: { per: .00005, cap: NO_CAP } }, // as before, without the caps (3.5)
  hp: { hp: { per: .001, cap: NO_CAP } },
  mp: { mp: { per: .001, cap: NO_CAP } },
  spd: { speed: { per: .0005, cap: NO_CAP } },                                // (the game's own CAPS.move .6 still holds)
});
export { FAST_RUN } from '../runblend.js'; // (runblend.js holds the real threshold, shared with entities.js and avatars.js)

// the effects, zero: what the campaign (and a character with nothing spent) gets. (phys / magic / atkSpeed stay at 0: the
// stats no longer give them, 3.5; the keys stay for the hero's stat layer, rpg.js)
export const NO_BONUS = Object.freeze({ phys: 0, magic: 0, hp: 0, mp: 0, guard: 0, atkSpeed: 0, crit: 0, speed: 0 });

// ---- the jobs (spec 0, 3.2): the primary stat and the secondary one (the second is also what the job's weapons ask for, 3.8)
export const JOB_IDS = Object.freeze(['warrior', 'archer', 'rogue', 'mage']);
export const JOB_STATS = Object.freeze({
  warrior: { primary: 'str', secondary: 'dex' }, archer: { primary: 'dex', secondary: 'str' },
  rogue: { primary: 'luk', secondary: 'dex' }, mage: { primary: 'int', secondary: 'luk' },
});
// the tiers (spec 2): job 1 from level 10, 2 from 40, 3 from 80, 4 from 150, 5 from 200. The primary stat each advance asked
// (3.9: 120 / 250 / 450 / 600) is gone (Roy 11.11: "no stat requirements for job advancement any more"): only the level and the
// quest; the server's twin is private.tier_primary (20261202184000_jobs_no_stat_req.sql), 0 for every tier
export const TIER_LEVEL = Object.freeze([0, 10, 40, 80, 150, 200]);
export const ADVANCE_PRIMARY = Object.freeze([0, 0, 0, 0, 0, 0]);
export const SECOND_OATH_LEVEL = 30; // spec 5.2: the second job, at level 30, starts at 30 in job 1
// the weapon power of a level (pacing.js heroStats): what a mage's basic blow and a weapon of another job keep (3.4)
export const levelPower = (level) => 1 + .06 * (Math.max(1, Math.min(MAX_LEVEL, Math.floor(+level) || 1)) - 1);
// StatPower (3.4): 1 + (4 x primary + secondary) / 420. With no job (levels 1-9): 1 + 4 x max(STR, DEX, INT, LUK) / 420.
// 75% of the points in the primary and 15% in the secondary give exactly today's level power at every level.
export function statPower(alloc, job) {
  const A = cleanAlloc(alloc), J = JOB_STATS[job];
  if (!J) return 1 + 4 * Math.max(A.str, A.dex, A.int, A.luk) / 420;
  return 1 + (4 * A[J.primary] + A[J.secondary]) / 420;
}
// LUK's evasion. EVASION BY THE LEVEL GAP (Roy 16.11, wsys item 3: "a level-50 rogue with level-50 LUCK: a level-50 monster
// misses maybe 1 blow in 10, a level-7 monster 9 in 10; that logic at every level"). Was (3.6): 1 - 0.1^(r (D + 20) / 45)
// with r = LUK / (8 (L - 1)) (54% at the same level for a rogue's 75%). Now, D = her level - the monster's:
//   on-level curve  p(D) = (s(D) - s(-20)) / (1 - s(-20)), s(D) = 1 / (1 + e^-((D - 20.5) / 10.1)): 10% at D = 0, 25% at 10,
//                   48% at 20, 90% at 43, 98% at 60; under 10% for a monster above her, 0 from 20 levels above (as before)
//   her LUK         x = LUK / (.75 x 8 (L - 1)) (1 = the recommended 75% of her points in LUK), ev = 1 - (1 - p)^x: the same law
//                   for every job (a mage's secondary LUK gives her a little, none gives none), to 99%
// Elite x.75, boss x.5 (as before). A blinded monster (blind: its own miss chance) misses as well: 1 - (1 - evade) (1 - blind), to 99%.
export const EVADE_CURVE = Object.freeze({ mid: 20.5, spread: 10.1, floorGap: -20, onLevelShare: .75 });
export function evadeOnLevel(D) {
  const C = EVADE_CURVE; if (D <= C.floorGap) return 0;
  const s = (d) => 1 / (1 + Math.exp(-(d - C.mid) / C.spread)), s0 = s(C.floorGap);
  return (s(D) - s0) / (1 - s0);
}
export function evadeChance(luk, level, monLevel, { elite = false, boss = false, blind = 0 } = {}) {
  const L = Math.max(1, level | 0), pts = POINTS_PER_LEVEL * (L - 1);
  const x = pts > 0 ? Math.max(0, luk || 0) / (EVADE_CURVE.onLevelShare * pts) : 0, D = L - (monLevel || 1);
  let ev = D <= EVADE_CURVE.floorGap || x <= 0 ? 0 : Math.min(.99, 1 - Math.pow(1 - evadeOnLevel(D), x));
  ev *= boss ? .5 : elite ? .75 : 1;
  if (blind > 0) ev = Math.min(.99, 1 - (1 - ev) * (1 - Math.min(1, blind)));
  return ev;
}
// a job weapon's secondary-stat need (3.8): 1.2 x the item's level (Legendary 1.5)
export const weaponNeed = (itemLevel, legendary = false) => Math.ceil((legendary ? 1.5 : 1.2) * Math.max(1, itemLevel | 0) - 1e-9);
// Roy r36 (MapleStory Classic: "if you're a mage you need STATS to wear mage items, and gradually more; the main stat is always
// higher"): a job's own weapon or off hand also asks for the job's PRIMARY stat, 5 points for every item level above 10
// (Legendary x1.25). 8 points come every level, so a piece of her own level asks 5/8 of everything she ever got, less 50:
// a player who puts most points into the primary stat (the recommended 75%: 6 a level) wears gear of her level and a little
// above. The secondary stat's need is weaponNeed above (1.2 x the item level: 15%). Pieces of item level 10 and under (the
// starters) ask nothing to be put on (under weaponNeed they still work at 50%, spec 3.8, as before).
//   item level   10    20    30    40    60    80   100   150   200   250   300
//   primary       0    50   100   150   250   350   450   700   950  1200  1450
//   secondary     -    24    36    48    72    96   120   180   240   300   360
export const PRIMARY_FREE = 10, PRIMARY_PER = 5;
export const primaryNeed = (itemLevel, legendary = false) => Math.max(0, Math.ceil(PRIMARY_PER * Math.max(0, (itemLevel | 0) - PRIMARY_FREE) * (legendary ? 1.25 : 1) - 1e-9));
// every stat a job's own piece asks for: [{ stat, need, role: 'primary' | 'secondary' }] (a need of 0 is left out)
export function gearNeeds(itemLevel, legendary, job, needMul = 1) {
  const J = JOB_STATS[job]; if (!J) return [];
  if ((itemLevel | 0) <= PRIMARY_FREE) return []; // (the first ten levels' pieces, the starters among them, are anyone's of the job to put on)
  return [{ stat: J.primary, need: primaryNeed(itemLevel, legendary), role: 'primary' }, { stat: J.secondary, need: Math.ceil(weaponNeed(itemLevel, legendary) * (needMul || 1) - 1e-9), role: 'secondary' }].filter((x) => x.need > 0);
}
// the recommended split (3.11): 75% of all the points in the primary, 17% in the secondary (enough for the job's weapons),
// the rest in VIT. Only adds (spent points stay): returns what to add to each stat
export function recommendedAdd(level, alloc, job) {
  const J = JOB_STATS[job]; if (!J) return null;
  const A = cleanAlloc(alloc), tot = pointsTotal(level), out = Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  let left = tot - spent(A);
  const give = (k, want) => { const n = Math.max(0, Math.min(left, want - A[k])); out[k] += n; left -= n; };
  give(J.primary, Math.round(tot * .75)); give(J.secondary, Math.round(tot * .17)); out.vit += Math.max(0, left);
  return out;
}

// the normal split of a jobless character (Roy 28.10, via the coordinator: "existing beta characters and any jobless character
// with unspent points get their stat points auto-allocated in the normal split (the split that reproduces today's level power,
// per spec 3.7), so they aren't weak; they can still reset with the free Water of Lethe"): STR until StatPower is the level's
// power (1 + 4 STR / 420 = 1 + .06 (L - 1): STR = 6.3 (L - 1), ~79%), DEX 15% (the warrior's weapons, 3.8), the rest VIT.
// Only adds (spent points stay); null when nothing is left. The SQL twin: private.normal_split (20261102130000_jobs_places.sql)
export function normalSplitAdd(level, alloc) {
  const A = cleanAlloc(alloc), L = Math.max(1, Math.min(MAX_LEVEL, Math.floor(+level) || 1)), tot = pointsTotal(L), out = Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  let left = tot - spent(A); if (left <= 0) return null;
  const give = (k, want) => { const n = Math.max(0, Math.min(left, want - A[k])); out[k] += n; left -= n; };
  give('str', Math.ceil(63 * (L - 1) / 10)); give('dex', Math.floor(tot * 15 / 100)); out.vit += left;
  return out;
}

// Roy 11.11: "stats auto-raise only STR until level 10": a jobless character's points of levels 2-10 go into STR by themselves
// (the server does it, 20261202184000_jobs_no_stat_req.sql private.jobless_str, on every level change); taking a job resets
// the page as before (job_advance: the job's page starts empty, the player spends it, the window's Recommended helps).
// Only adds (spent points stay): what to add to STR, or null. The SQL twin: private.jobless_str
export const JOBLESS_STR_LEVEL = 10;
export function joblessStrAdd(level, alloc) {
  const A = cleanAlloc(alloc), L = Math.max(1, Math.min(MAX_LEVEL, Math.floor(+level) || 1));
  const left = pointsTotal(L) - spent(A), upTo = pointsTotal(Math.min(L, JOBLESS_STR_LEVEL)) - spent(A), n = Math.min(left, upTo);
  return n > 0 ? { str: n } : null;
}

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
