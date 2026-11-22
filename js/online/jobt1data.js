// BETA ONLINE JOBS, phase 6 (Roy's jobs spec, SerpentsOath_Jobs.md 7.1-7.3, 8-11 "job 1", 12.1, 13): the numbers of the four
// jobs' first tier (levels 10-39), as pure data: js/online/jobt1.js plays them, tools/jobsim_t1.mjs weighs them (no imports
// here, so node reads this file as it is). ONLINE ONLY: nothing in the campaign reads it.
//   T1[id]       the spec tables: cd (s), beu (the damage budget for one target, 7.1; 0 = no damage), cost (7.2: mana is
//                round(cost x (1 + (job level - 1) x .04))), lvl, needs (7.3: reach twohand shield bow short magic), shape
//                (what one cast reaches in a crowd, for the simulator), cast (s the cast holds her: 13.3 counts .75)
//   JOB_MUL      13.4 knob 1: one multiplier a job on all its skills (the simulator's verdict, balance-t1.md)
//   OLD_HITS     an old skill's blows on one foe, in units of its `power` (skills.js / skillbook.js casts), and the share
//                of its budget its damage over time carries (the rest is the blows)
//   FREE         7.3 / 15.2-15.5: the two skills an oath gives for free (the mage: her basic spell too)
//   STATUS       12.1 / 12.4: the shared statuses and the cap on "more damage taken"
export const T1 = {
  // ---- warrior (8): Hoplite
  pierce: { job: 'warrior', lvl: 10, cd: 5, beu: 1.43, cost: 15, needs: 'reach', shape: 'line', cast: .5 },
  bluearc: { job: 'warrior', lvl: 10, cd: 6, beu: 1.85, cost: 17, shape: 'cone', cast: .55 },
  war_shield_bash: { job: 'warrior', lvl: 12, cd: 8, beu: 2.66, cost: 22, shape: 'single', cast: .55 },
  leap: { job: 'warrior', lvl: 15, cd: 9, beu: 1.49, cost: 24, shape: 'aoe', cast: .8 },
  quake: { job: 'warrior', lvl: 18, cd: 12, beu: 2.18, cost: 30, needs: 'twohand', shape: 'aoe', cast: .85 },
  stoneskin: { job: 'warrior', lvl: 22, cd: 20, beu: 0, cost: 30, cast: 0 },
  war_challenge: { job: 'warrior', lvl: 26, cd: 18, beu: 0, cost: 28, cast: 0 },
  riposte: { job: 'warrior', lvl: 32, cd: 9, beu: 2.95, cost: 24, needs: 'shield', shape: 'single', cast: 1.2 },
  // ---- archer (9): Hunter
  arc_double_shot: { job: 'archer', lvl: 10, cd: 3, beu: 1.06, cost: 11, needs: 'bow', shape: 'single', cast: .55 },
  arc_piercing_arrow: { job: 'archer', lvl: 10, cd: 6, beu: 1.53, cost: 17, needs: 'bow', shape: 'multi', cast: .6 }, // (Roy 05.11: Ricochet Arrow, jobt1.js; was a line)
  arc_hunters_mark: { job: 'archer', lvl: 12, cd: 12, beu: 0, cost: 20, needs: 'bow', cast: .5 },
  arc_snare_arrow: { job: 'archer', lvl: 15, cd: 12, beu: 2.75, cost: 30, needs: 'bow', shape: 'single', cast: .6 },
  zephyr: { job: 'archer', lvl: 18, cd: 14, beu: 1.91, cost: 35, shape: 'aoe', cast: .6 },
  arc_scatter_shot: { job: 'archer', lvl: 22, cd: 8, beu: 1.75, cost: 22, needs: 'bow', shape: 'cone', cast: .6 },
  arc_backstep_shot: { job: 'archer', lvl: 26, cd: 8, beu: 1.82, cost: 22, needs: 'bow', shape: 'single', cast: .6 },
  arc_ember_arrows: { job: 'archer', lvl: 32, cd: 20, beu: 0, cost: 30, needs: 'bow', cast: 0 },
  // ---- rogue (10): Thief
  fangs: { job: 'rogue', lvl: 10, cd: 6, beu: 1.56, cost: 17, needs: 'short', shape: 'cone', cast: .5 },
  dash: { job: 'rogue', lvl: 10, cd: 5, beu: 0, cost: 15, cast: .4 }, // (Roy 09.11: Hermes' Stride, the boot, gives speed only: no blow, no budget; STRIDE below)
  rog_backstab: { job: 'rogue', lvl: 12, cd: 6, beu: 1.56, cost: 17, needs: 'short', shape: 'single', cast: .5 },
  skill_005: { job: 'rogue', lvl: 15, cd: 7, beu: 1.07, cost: 19, shape: 'line', cast: .5 },
  flurry: { job: 'rogue', lvl: 18, cd: 9, beu: 2.20, cost: 24, needs: 'short', shape: 'single', cast: .9 },
  venom: { job: 'rogue', lvl: 22, cd: 12, beu: 1.64, cost: 30, shape: 'aoe', cast: .55 },
  fog: { job: 'rogue', lvl: 26, cd: 22, beu: 0, cost: 32, cast: .7 },
  rog_cutpurse: { job: 'rogue', lvl: 32, cd: 15, beu: 3.40, cost: 37, shape: 'single', cast: .45 },
  // ---- mage (11): Acolyte of Hecate (the spells' cooldowns are already x.75)
  skill_002: { job: 'mage', lvl: 10, cd: 3, beu: 1.18, cost: 13, needs: 'magic', shape: 'single', cast: .55 },
  fireball: { job: 'mage', lvl: 10, cd: 4.5, beu: 1.41, cost: 17, needs: 'magic', shape: 'splash', cast: .55 },
  mag_hecate_spark: { job: 'mage', lvl: 10, cd: 0, beu: .80, cost: 3, needs: 'magic', shape: 'single', cast: .75, basic: true },
  skill_008: { job: 'mage', lvl: 12, cd: 4.5, beu: 1.50, cost: 17, needs: 'magic', shape: 'single', cast: .6 },
  mag_static_bolt: { job: 'mage', lvl: 15, cd: 6, beu: 1.44, cost: 22, needs: 'magic', shape: 'multi', cast: .5 },
  heal: { job: 'mage', lvl: 18, cd: 20, beu: 0, cost: 38, cast: 0 },
  skill_073: { job: 'mage', lvl: 22, cd: 7.5, beu: 2.06, cost: 26, needs: 'magic', shape: 'cone', cast: .7 },
  mag_blink: { job: 'mage', lvl: 26, cd: 8, beu: 0, cost: 20, cast: .3 },
  mag_mana_ward: { job: 'mage', lvl: 32, cd: 24, beu: 0, cost: 44, cast: 0 },
};
export const T1_IDS = Object.keys(T1);
// Roy 09.11 ("the skill with the icon of the shoe, in the first job, should only give speed"): Hermes' Stride (`dash`) is a self
// blessing, no damage at all: this much faster for this long (skillbook.js bless 'speed', capped with the gear at CAPS.move)
export const STRIDE = { speed: .30, time: 8 };
export const JOBS = ['warrior', 'archer', 'rogue', 'mage'];
// 13.4 knob 1 (tools/jobsim_all.mjs --tune; balance-all.md): as the game plays it (casts, mana and damage by the skill's tier window), each job's
// single target on 13.3's 1.89 at the representative level 25; the spec's K already sits in every BEU of the tables
export const JOB_MUL = { warrior: 1.27, archer: 1.45, rogue: 1.91, mage: 1.79 }; // (balance-all.md, 28.10: was .78 / .94 / 1.09 / 1.28)
// the same, as written: mage.js turns JOB_MUL.mage by her tier and path (13.4) for the old job tables while she plays; skills v4
// (skillsv4/registry.js, tuned on these values) read this frozen copy (Roy 21.11 damage cap: the k the cap is measured on)
export const JOB_MUL_BASE = Object.freeze({ ...JOB_MUL });
// 13.4 knob 3, by shape (the simulator's verdict, balance-t1.md): the BEU of a job's skills that reach more than one foe (line,
// cone, aoe, splash, multi), so the crowd of 8 comes out even (13.1 +-7%) while knob 1 keeps the single target even
export const AOE_MUL = { warrior: 1, archer: 1, rogue: 1, mage: 1 };
export const MULTI = new Set(['line', 'cone', 'aoe', 'splash', 'multi']);
// a skill's budget as the game plays it (the table's BEU x knob 3)
export const beuOf = (id) => { const T = T1[id]; return T ? T.beu * (MULTI.has(T.shape) ? AOE_MUL[T.job] || 1 : 1) : 0; };
// the job's own blow (13.3): BEU a second of the basic attack (the mage: her basic spell, .8 per .75 s cast)
export const BASIC_BEU = { warrior: 1, archer: 1, rogue: 1.05, mage: .8 / .75 };
// 7.1 / 7.2 by the SKILL's own tier (Roy 29.10, "mana 30 levels, damage until the next job"; balance-all.md "Growth by the skill's
// tier"): each job has its window from its start level. A skill's damage factor grows .06 a level (the ACTIVE job's level, as
// before) from its tier's start until the next tier's start (tier 5: until 300), then stays; its mana's level multiplier grows .04 a
// level for the first 30 levels of its tier, then stays. The rates and the curve are 7.1's / 7.2's as written (1 + rate x (L - 1)),
// only clamped to the skill's window, so a new tier's skills start where the last tier's stopped and an older tier's fall behind.
// ONLINE ONLY: the campaign's skillcat.js tierK / manaFor (capped at 30 by level) are their own. Ultimates stay a flat 250.
export const TIER_START = [0, 10, 40, 80, 150, 200]; // (= js/online/balance.js TIER_LEVEL; this file takes no imports)
export const TIER_TOP = 300;
export const MANA_GROW_LVLS = 30;
export const DMG_RATE = .06, MANA_RATE = .04;
const tierOf = (t) => Math.min(5, Math.max(1, t | 0 || 1));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// the level a skill of this tier counts for its damage / its mana at the job level lvl
export const dmgLvl = (lvl, tier) => { const t = tierOf(tier); return clamp(lvl || 1, TIER_START[t], TIER_START[t + 1] ?? TIER_TOP); };
export const manaLvl = (lvl, tier) => { const t = tierOf(tier); return clamp(lvl || 1, TIER_START[t], TIER_START[t] + MANA_GROW_LVLS); };
export const tierK = (lvl, tier) => 1 + (dmgLvl(lvl, tier) - 1) * DMG_RATE;
export const manaFor = (cost, lvl, tier) => Math.round(cost * (1 + (manaLvl(lvl, tier) - 1) * MANA_RATE));
// an old skill's blows on one foe (its `power` units) and the share of the budget its damage over time carries
export const OLD_HITS = {
  pierce: { per: 1, fields: ['power'] }, bluearc: { per: 1, fields: ['power'] }, leap: { per: 1, fields: ['power'] },
  quake: { per: 1, fields: ['power', 'wavePower'] }, riposte: { per: 1, fields: ['power'] }, zephyr: { per: 1, fields: ['power'] },
  fangs: { per: 2, fields: ['power'], dot: { field: 'poison', time: 'time', share: .25 } },
  flurry: { per: (s) => (s.hits || 6) - 1 + 1.5, fields: ['power'] },
  venom: { per: 1, fields: ['power'], dot: { field: 'poison', time: (s) => (s.time || 5) + 1, share: .5 } },
  fireball: { per: 1.2, fields: ['power'], dot: { field: 'burn', time: 'time', share: .3 } },
};
export const FREE = { warrior: ['war_shield_bash', 'war_challenge'], archer: ['arc_double_shot', 'arc_piercing_arrow'], rogue: ['fangs', 'rog_backstab'], mage: ['skill_002', 'skill_008', 'mag_hecate_spark'] };
export const STATUS = {
  sunder: { add: .10, ctl: .15, dur: 6 }, mark: { add: .08, crit: .10, dur: 10 }, expose: { critDmg: .25, n: 3, dur: 6 },
  chill: { n: 3, freeze: 1.5, dur: 4, bossSlow: .2 }, shock: { add: .20, dur: 5 }, taunt: { dur: 4, boss: 3, r: 8, guard: .15 },
  cap: .30,
};
// the simulator's shapes (13.3): how many of a crowd of N one cast reaches
export const SHAPE_REACH = { single: () => 1, splash: (n) => 1 + Math.min(n - 1, 4) * .7, line: (n) => Math.min(n, 4), cone: (n) => Math.min(n, 5), multi: (n) => Math.min(n, 3), aoe: (n) => Math.min(n, 6) };
