// Round 28 (Roy): the monsters' side of the 1-100 progression (round 30: 1-300). Pure numbers, no imports but progress.js, so rpg.js, entities.js
// and the balance sim (tests/pacing_sim.mjs) all read the same formulas.
//   HP  : a monster's hide grows as weapon x power (progress.js monsterHpMul), so a level-matched Normal weapon kills a level-L
//         monster in the same number of blows at every level.
//   DMG : a monster's blow grows as the hero's own effective health (maxHp / (1 - guard)), so a level-matched hero takes the same
//         number of blows to fall at every level (~7.5 bare, ~9 in an on-level Normal set since round 30s +10%); each level the monster has over the
//         hero adds UNDER to its blows, each level the hero has over it takes nothing off (it is simply out-gunned by then).
//   EXP : see expFor; a kill is worth (10 + 6 L).
import { NIGHT_MUL, NIGHT_EXP } from './mlevels.js';
import { monsterHpMul, MAX_LEVEL, LVL_KNEE } from './progress.js';
import { maxHpFor, maxMpFor } from './vitals.js';
// Round 30 (Roy): to level 300 (progress.js: the ladder grows 1.5% a level past 100), and every monster +10% (R30_MONSTER).

const capL = (L) => Math.max(1, Math.min(MAX_LEVEL, L));
// Roy 08.11 (vitals.js): maxHp / maxMp by job (MapleStory's feel). No job = the neutral blend = the old 100 + 18 (L-1) and 50 + 8 (L-1), which
// is what monsterDmgLevel and every balance table read (they never pass a job)
export const heroStats = (L, job) => ({ maxHp: maxHpFor(L, job), maxMp: maxMpFor(L, job), power: 1 + (L - 1) * .06, guard: Math.min(.45, (L - 1) * .016) });
export const monsterHpLevel = (L) => monsterHpMul(capL(L));
export const monsterDmgLevel = (L) => { const s = heroStats(capL(L)); return s.maxHp / 100 / (1 - s.guard); };
export const UNDER = .06;
export const underLevelMul = (monLvl, heroLvl) => 1 + UNDER * Math.max(0, monLvl - heroLvl);
export const BOSS_DMG = .3; // a named boss's authored blow (written for "a hit that matters") x this: ~9-12 blows to fall, its attack mix does the rest

// experience to go from L to L+1: 60 L^1.55 up to the mid-game, then ever steeper (level 100 is ~120-150 h of play).
// Round 30: past level 100 a level costs as many on-level kills as 99 -> 100 did (x EXP_HI_RISE a level, 1 = flat): the bar
// still grows with every level (as a kill's worth does), but the climb no longer runs away (tests/pacing_sim.mjs prints the hours)
const expLow = (L) => Math.round(60 * Math.pow(L, 1.55) * (1 + Math.pow(L / 22, 1.5)));
export const killExp = (L, mul = 1) => Math.round((10 + 6 * L) * mul);
export const EXP_HI_RISE = 1;
export const expFor = (L) => L <= LVL_KNEE ? expLow(L) : Math.round(expLow(LVL_KNEE) * (10 + 6 * L) / (10 + 6 * LVL_KNEE) * Math.pow(EXP_HI_RISE, L - LVL_KNEE));
export const EXP_RATE = .7;

// Roy 2.11 ("a quest gives 100 EXP when a monster gives 20: it needs proportions"): a quest's EXP is its effort (the quest's
// expMul, .45 by default, 2 for the longest) x [its level's whole bar + QUEST_KILLS on-level kills]. The bar's share keeps a
// quest worth a slice of a level everywhere (late on, where a level is ~1,300 kills, that is what pays); the kills' share
// keeps it worth many monsters of its level early on, where a whole level is only 4-40 kills (before: a level-1 quest was
// worth ~2 boars, a level-5 one ~9 kills; now ~20 and ~27 at the default effort). PROGRESSION.md, "Quest EXP".
export const QUEST_KILLS = 40, QUEST_EFFORT = .45;
export const questExp = (L, effort = QUEST_EFFORT) => Math.round(effort * (expFor(L) + QUEST_KILLS * killExp(L)));
// Roy 2.11: "up to level 10, 150% EXP"; Roy 07.11 (v38): "make the EXP up to level 10 120% instead of 150%": every EXP she
// gets (kills, quests, a party's share, a discovery) x LOW_BOOST while
// her level is LOW_BOOST_MAX or under (main.js giveExp, on her level before the gain; campaign and online alike). The server
// knows it too (20261120140000_quest_exp_low_boost.sql, then 20261129120000_exp_low_boost_120.sql: private.exp_level_boost
// takes it back out of the anticheat's EXP log).
export const LOW_BOOST = 1.2, LOW_BOOST_MAX = 10;
export const expBoost = (L) => (L <= LOW_BOOST_MAX ? LOW_BOOST : 1);

// every kill makes the next monster a little tougher: softened in round 28 (the level curve already does the work)
export function killGrowth(kills = 0) {
  const k = Math.min(500, Math.max(0, kills));
  return { hp: 1 + k * .0008, dmg: 1 + k * .0004, exp: 1 + k * .0008 };
}

// the stats of a monster of level lvl from its authored base (hp/dmg written for level 1)
export const TOUGH = 1.15;        // owner's call (round 21): every monster 15% sturdier and harder-hitting
export const WILD_HP = 1.1, WILD_DMG = 1.2; // the owner asked for a harder fight (entities.js): wild, non-boss monsters
export const ELITE_HP = 2.2 * .75, ELITE_DMG = 1.35 * .72;
export const R30_MONSTER = 1.1;  // owner's call (round 30): every monster, bosses and all, 10% more hit points and 10% harder blows
export function monsterStats(base, lvl, { night = false, elite = false, boss = false, kills = 0 } = {}) {
  // round 33 (Roy's monster-ecology spec, section 8): night is x1.3 on every applicable stat and x1.3 EXP (mlevels.js). In the game it is
  // a layer the monster wears while it is dark (monsterdb.js nightTick), so the game passes night: false here; the sims pass true
  const N = night ? { hp: NIGHT_MUL, dmg: NIGHT_MUL, exp: NIGHT_EXP } : { hp: 1, dmg: 1, exp: 1 }, k = killGrowth(kills);
  const hp = base.hp * monsterHpLevel(lvl) * TOUGH * R30_MONSTER * N.hp * k.hp * (boss ? (elite ? 2.2 : 1) : (WILD_HP * (elite ? ELITE_HP : 1)));
  const dmg = base.dmg * monsterDmgLevel(lvl) * TOUGH * R30_MONSTER * N.dmg * k.dmg * (boss ? BOSS_DMG * (elite ? 1.35 : 1) : (WILD_DMG * (elite ? ELITE_DMG : 1)));
  const exp = killExp(lvl, (base.expMul || 1) * N.exp * (elite ? 3 : 1) * k.exp);
  return { hp, dmg, exp };
}
export { MAX_LEVEL };

// the story's fixed levels (the story no longer follows the hero): chapter stage (g.stage while it runs: ch1 0, ch2 1, ch3 2, ch4 3)
// -> progress.js CHAPTER_LEVEL plus an offset (fights +1..+2, bosses +2..+3, so a hero who skipped the wild is under-levelled for them)
import { CHAPTER_LEVEL } from './progress.js';
export const chapterFoe = (stage, off = 0) => CHAPTER_LEVEL[Math.max(0, Math.min(CHAPTER_LEVEL.length - 1, stage))] + off;
