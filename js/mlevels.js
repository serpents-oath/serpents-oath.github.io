// Round 33 (Roy's monster-ecology spec, r33-MONSTERS.md sections 5, 7, 8, 9): the level rules of player vs monster, in ONE
// pure module (no imports, no DOM) so the game (entities.js Enemy.damage / addDot, main.js hitEnemy, pacing.js, spawner.js,
// interiors.js) and the node tests (tests/monsters/*.mjs) read exactly the same numbers.
//
//  * levelDamageMultiplier(P, M) = max(0, 1 + 0.05 (P - M)); P < M - 20 is a forced MISS (no damage, no crit, no tick, no proc).
//    Applied ONCE to each final blow / tick of the player's side (Enemy.damage), after the skill's own hit size and before caps.
//  * weaponLevelAdequacyMultiplier: a weapon whose required level is far below the monster's goes blunt, but only by what its own
//    lower damage does not already take off (no double punishment): see weaponAdequacy below.
//  * NIGHT: x1.3 to every applicable numeric stat of every monster, applied as a layer (Enemy.setNightLayer), never stacked;
//    x1.3 EXP once per kill.
//  * mini-boss leaders: 45% once per qualifying group (base encounter level >= 15, two or more of one species), seeded.

export const LEVEL_STEP = .05; // +5 percentage points of damage per level the player has over the monster
export const MISS_GAP = 20; // P < M - MISS_GAP: always MISS
export function levelDamageMultiplier(P, M) { return Math.max(0, 1 + LEVEL_STEP * (P - M)); }
// the whole gate for one blow: { miss, mul }. P = the player's level, M = the monster's effective (displayed) level
export function playerVsMonster(P, M) {
  P = Math.round(P || 1); M = Math.round(M || 1);
  if (P < M - MISS_GAP) return { miss: true, mul: 0 };
  return { miss: false, mul: levelDamageMultiplier(P, M) };
}

// ------------------------------------------------------------------ weapon adequacy (spec 5.2)
// The intended share of an on-level weapon's damage that a weapon `gap` levels under the monster should keep, all told
// (its own lower damage AND any blunting together): full within a 3-level grace, ~62% at a 20-level gap (a level-40 weapon on a
// level-60 monster: viable, clearly harder), ~15% at a 50-level gap (a level-10 weapon there: not a real fight), never under 6%.
export const WEAPON_GRACE = 3;
export function adequacyTarget(gap) {
  if (gap <= WEAPON_GRACE) return 1;
  if (gap <= 20) return 1 - (gap - WEAPON_GRACE) * (.38 / (20 - WEAPON_GRACE));
  return Math.max(.06, .62 - (gap - 20) * (.47 / 30));
}
// natural: the weapon's own damage at its level over the damage of the same weapon at the monster's level (from the item curve the
// game really uses: progress.js weaponDmgRef, or the catalog's). The multiplier is what is still missing to reach the target, never
// a boost: a weapon whose lower power already takes off more than the target asks keeps 1.
export function weaponLevelAdequacyMultiplier(weaponLvl, monLvl, natural = 1) {
  const gap = (monLvl || 1) - (weaponLvl || 1);
  if (gap <= WEAPON_GRACE) return 1;
  return Math.max(0, Math.min(1, adequacyTarget(gap) / Math.max(1e-6, natural)));
}

// ------------------------------------------------------------------ night (spec 8)
export const NIGHT_MUL = 1.3, NIGHT_EXP = 1.3;
export const NIGHT_CAPS = { armor: .75, crit: 1, evade: .6 }; // probabilities / fractions stay valid at night
// the numeric stats of an ETYPES-like record that the night layer scales: speeds up (speed, lunge), times down (attack speed:
// windup, recover), shares capped. Hit points and the blow are scaled on the Enemy itself (maxHp, dmg getter). Level, size,
// radius, height, model scale and every descriptive field are never touched.
export function nightStats(T, k = NIGHT_MUL) {
  const o = { speed: (T.speed || 0) * k, lunge: (T.lunge || 0) * k, windup: (T.windup || .5) / k, recover: (T.recover || .9) / k };
  if (T.armor) o.armor = Math.min(NIGHT_CAPS.armor, T.armor * k);
  if (T.evade) o.evade = Math.min(NIGHT_CAPS.evade, T.evade * k);
  if (T.aggro) o.aggro = T.aggro * k; // a keener nose in the dark (detection range)
  return o;
}

// ------------------------------------------------------------------ seeded rolls
export function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
export function rng(seed) { let a = (typeof seed === 'number' ? seed : hashStr(seed)) || 1; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ mini-boss leaders (spec 9)
export const LEADER = { chance: .45, minLevel: 15, minGroup: 2, configFrom: 10, hp: 2, dmg: 1.3, armor: .1, exp: 2.6, staggerRes: .5, lvl: 4 };
// Roy 29.10: "a mini-boss stands above the plain monster it is built on (a wolf mini-boss 3-4 levels over the wolf)": a leader is its
// pack's level + LEADER.lvl (4), set where the pack is made (spawner.js spawnPack, online/mobspots.js fill, interiors.js caves), never past 300
export const leaderLevel = (lv) => Math.max(1, Math.min(300, Math.round(lv) + LEADER.lvl));
// one roll per group: deterministic from the group's own key, so a reload, a re-render or a second look at the same group can't
// re-roll it. Returns true when the group gets one leader of its own species.
export function rollLeader(groupKey, baseLevel, size, o = {}) {
  if (o.story || o.solo || o.noLeader) return false;
  if ((baseLevel | 0) < LEADER.minLevel || (size | 0) < LEADER.minGroup) return false;
  return rng('leader:' + groupKey)() < LEADER.chance;
}

// ------------------------------------------------------------------ dungeon levels (spec 7)
// a dungeon's monster levels: weighted toward its middle (triangular), bounded by its own [min, max], from a per-run seed. The
// recommended level is the mean of that distribution (where most of what it spawns sits), honest to what it spawns.
export function dungeonBand(base, spread = 3) { const min = Math.max(1, Math.round(base - spread)), max = Math.max(min, Math.round(base + spread)); return { min, max, rec: Math.round((min + max) / 2) }; }
export function dungeonLevel(band, r) { const u = (r() + r()) / 2; return Math.max(band.min, Math.min(band.max, Math.round(band.min + u * (band.max - band.min)))); }
