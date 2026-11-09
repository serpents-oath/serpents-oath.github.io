// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 7.1-7.3, 10 "jobs 2-5", 12.1-12.2, 13): the rogue's tiers 2-5
// (levels 40-300) as pure data: js/online/jobs/rogue.js plays them, tools/jobsim_rogue.mjs weighs them (no imports here, so node
// reads this file as it is). ONLINE ONLY: nothing in the campaign reads it.
//   R[id]      the spec's tables (chapter 10): tier, lvl, cd (s), beu (7.1's damage budget on one target; 0 = no damage; an
//              ultimate's is 3.0 x the tier's factor), cost (7.2: mana is round(cost x (1 + (job level - 1) x .04)); an
//              ultimate costs a flat 250), needs (7.3: short = a dagger or a pair; pair = a pair only, "זוג" in the table),
//              shape (what one cast reaches in a crowd, for the simulator), cast (s the cast holds her), blows (how many
//              blows one foe takes: +2 mana each, main.js hitEnemy), dot (the share of the budget a poison carries: 12.1's
//              poisons, the T4 mastery's +10%), ult, old (a skill the game has today: skillbook.js or the catalog)
//   ROG_MUL    13.4 knob 1, one multiplier for each tier's skills (tier 1 keeps jobt1data.js JOB_MUL.rogue): the simulator's
//              verdict, balance-rogue.md
//   MASTERY    the automatic masteries under each table (10: "not counted among the skills")
//   STEALTH    12.1's stealth and ambush; BLIND (12.1, Dark Fog and Night of Nyx: foes miss); CONTROL (12.2: a rooted, stunned or
//              frozen foe: a sure critical +30% for the rogue)
export const R = {
  // ---- tier 2: Shadowrunner (40-79)
  blink: { tier: 2, lvl: 40, cd: 10, beu: 2.10, cost: 26, needs: 'short', shape: 'single', cast: .6, blows: 1, old: true },
  skill_004: { tier: 2, lvl: 40, cd: 5, beu: 1.55, cost: 15, shape: 'single', cast: .55, blows: 1, dot: .567, old: true },
  shuttle: { tier: 2, lvl: 44, cd: 10, beu: 1.68, cost: 26, shape: 'line', cast: .6, blows: 2, old: true },
  skill_024: { tier: 2, lvl: 48, cd: 9, beu: 2.05, cost: 24, shape: 'cone', cast: .8, blows: 6, dot: .364, old: true },
  rog_hermes_heist: { tier: 2, lvl: 50, cd: 90, beu: 3.00, cost: 250, shape: 'multi', cast: 1.1, blows: 3, ult: true },
  rog_hamstring: { tier: 2, lvl: 53, cd: 12, beu: 2.94, cost: 30, needs: 'short', shape: 'single', cast: .5, blows: 1 },
  thousand: { tier: 2, lvl: 58, cd: 16, beu: 3.13, cost: 39, needs: 'short', shape: 'multi', cast: 1.4, blows: 2, old: true },
  veil: { tier: 2, lvl: 63, cd: 45, beu: 0, cost: 60, cast: .5, old: true },
  skill_010: { tier: 2, lvl: 69, cd: 28, beu: 0, cost: 40, cast: .5, old: true },
  // ---- tier 3: Nyx Assassin (80-149)
  hydra: { tier: 3, lvl: 80, cd: 18, beu: 3.39, cost: 44, needs: 'pair', shape: 'aoe', cast: 1.2, blows: 9, dot: .25, old: true },
  skill_047: { tier: 3, lvl: 80, cd: 18, beu: 4.71, cost: 44, needs: 'short', shape: 'single', cast: .6, blows: 1, dot: .746, old: true },
  skill_034: { tier: 3, lvl: 88, cd: 12, beu: 3.70, cost: 30, shape: 'single', cast: .5, blows: 1, old: true },
  rog_night_of_nyx: { tier: 3, lvl: 95, cd: 100, beu: 3.45, cost: 250, shape: 'aoe', cast: .8, blows: 5, ult: true },
  skill_027: { tier: 3, lvl: 96, cd: 12, beu: 2.22, cost: 30, shape: 'line', cast: .5, blows: 1, old: true },
  skill_079: { tier: 3, lvl: 105, cd: 16, beu: 2.84, cost: 39, shape: 'line', cast: .9, blows: 3, old: true },
  skill_042: { tier: 3, lvl: 114, cd: 12, beu: 3.70, cost: 30, needs: 'short', shape: 'single', cast: 1.1, blows: 6, old: true },
  skill_022: { tier: 3, lvl: 124, cd: 32, beu: 0, cost: 44, cast: .6, old: true },
  rog_night_cloak: { tier: 3, lvl: 135, cd: 30, beu: 0, cost: 42, cast: .4 },
  // ---- tier 4: Shade of Erebus (150-199)
  skill_046: { tier: 4, lvl: 150, cd: 14, beu: 2.65, cost: 35, shape: 'line', cast: .5, blows: 1, old: true },
  rog_erebus_strike: { tier: 4, lvl: 150, cd: 16, beu: 4.96, cost: 39, needs: 'short', shape: 'single', cast: .55, blows: 1 },
  skill_058: { tier: 4, lvl: 155, cd: 20, beu: 3.51, cost: 48, shape: 'aoe', cast: .7, blows: 0, dot: 1, old: true },
  skill_092: { tier: 4, lvl: 160, cd: 110, beu: 3.90, cost: 250, shape: 'aoe', cast: 3.8, blows: 4, ult: true, dot: .145, old: true },
  skill_057: { tier: 4, lvl: 161, cd: 18, beu: 3.08, cost: 44, shape: 'multi', cast: 1.1, blows: 3, old: true },
  skill_064: { tier: 4, lvl: 168, cd: 24, beu: 4.55, cost: 57, shape: 'aoe', cast: .7, blows: 6, old: true },
  skill_078: { tier: 4, lvl: 175, cd: 22, beu: 4.68, cost: 52, shape: 'line', cast: .6, blows: 1, old: true },
  skill_082: { tier: 4, lvl: 183, cd: 26, beu: 4.87, cost: 61, shape: 'aoe', cast: .7, blows: 6, old: true },
  rog_smoke_screen: { tier: 4, lvl: 191, cd: 40, beu: 0, cost: 54, cast: .5 },
  // ---- tier 5: Hand of Hermes (200-300)
  rog_talaria_dash: { tier: 5, lvl: 200, cd: 6, beu: 1.38, cost: 17, shape: 'line', cast: .35, blows: 1, charges: 3 },
  rog_caduceus_cut: { tier: 5, lvl: 200, cd: 10, beu: 3.52, cost: 26, needs: 'short', shape: 'single', cast: .7, blows: 3 },
  rog_storm_of_blades: { tier: 5, lvl: 212, cd: 16, beu: 3.42, cost: 39, needs: 'short', shape: 'aoe', cast: 1.5, blows: 20 },
  rog_coup_de_grace: { tier: 5, lvl: 226, cd: 14, beu: 4.69, cost: 35, needs: 'short', shape: 'single', cast: .5, blows: 1 },
  skill_095: { tier: 5, lvl: 230, cd: 120, beu: 4.35, cost: 250, shape: 'aoe', cast: 4.4, blows: 7, ult: true, old: true },
  skill_045: { tier: 5, lvl: 242, cd: 40, beu: 0, cost: 54, cast: .5, old: true },
  rog_lethe_poison: { tier: 5, lvl: 258, cd: 24, beu: 6.68, cost: 57, shape: 'single', cast: .6, blows: 1, dot: .4 },
  rog_shadows_of_hermes: { tier: 5, lvl: 274, cd: 45, beu: 0, cost: 60, cast: .5 },
  rog_theft_from_gods: { tier: 5, lvl: 290, cd: 30, beu: 8.08, cost: 70, shape: 'single', cast: .8, blows: 2 },
};
export const R_IDS = Object.keys(R);
// 13.4 knob 1 by the tier she holds (tools/jobsim_all.mjs --tune; balance-all.md: as the game plays it, on 13.3's target at the
// representative level): every rogue skill's BEU x tierK(job level, its own tier) x this, her tier-1 skills x JOB_MUL.rogue too (rogue.js refresh)
export const ROG_MUL = { 2: 1.04, 3: 1, 4: .77, 5: .70 }; // (balance-all.md 29.10, growth by the skill's tier: was 1.13 / 1.06 / 1.03 / .88; 28.10: 1.17 / 1.04 / 1.10 / 1.13)
// 7.3: at each advancement the tier's two first skills are free; the ultimate is bought from the master after its trial (15.7), x1.5
export const FREE_T = { 2: ['blink', 'skill_004'], 3: ['hydra', 'skill_047'], 4: ['skill_046', 'rog_erebus_strike'], 5: ['rog_talaria_dash', 'rog_caduceus_cut'] };
export const ULT_OF = { 2: 'rog_hermes_heist', 3: 'rog_night_of_nyx', 4: 'skill_092', 5: 'skill_095' };
export const ULT_PRICE_MUL = 1.5;
export const ULT_MANA = 250;
// the masteries (10): from the tier on, while the rogue is the active job
export const MASTERY = {
  2: { fangsCd: 1, backstabAny: true }, // Son of Shadows: Backstab counts as "behind" against a stunned, rooted or marked foe; Viper's Bite -1 s
  3: { ambush: .8, poisonStacks: 3, thievesLuck: 2 }, // Daughter of Night: ambush +80%; your poisons stack to 3; after an evade the next blow within 2 s crits
  4: { poison: .10, stepCd: 2 }, // Shade of Erebus: every poison +10%; Triple Shadowstep -2 s
  5: { lowTier: .15, dashCharges: 2 }, // Hand of Hermes: the skills of jobs 1-2 +15% BEU; (dashCharges: unused since 09.11, Hermes' Stride is a speed blessing, rogue.js tickCds)
};
// 12.1: stealth (monsters do not see her; a blow breaks it) and the ambush (the first blow out of it: +50%, a sure critical)
export const STEALTH = { ambush: .5, heist: 2, cloak: 3, smoke: 2, smokeR: 6, nyxR: 10, nyxDur: 6 };
export const BLIND = { nyx: .30, boss: .5 }; // a blinded foe misses 30% (a boss: half of it)
export const CONTROL = { crit: 1, add: .30 }; // 12.2: rooted / stunned / frozen: a sure critical and +30%
// the old skills' blows on one foe (their `power` units) and the share of the budget a poison carries (jobt1data.js OLD_HITS)
export const OLD_HITS = {
  blink: { per: 1.75, fields: ['power'] }, // (its blows come to one power and always crit, x1.75: the table's budget is what lands, the critical in)
  shuttle: { per: 2, fields: ['power'] },
  thousand: { per: 2, fields: ['power'] },
  hydra: { per: 9, fields: ['power'], dot: { field: 'poison', time: (s) => (s.time || 5) * 3, share: .25 } }, // (nine bites; the venom stacks to 3)
};
// the renamed ones (7.3 "where it says 'was:' only the name, text and look change")
export const RENAME = {
  skill_034: { name: { he: 'החותם של ניקס', en: "Nyx's Seal" }, desc: { he: 'רונה מגנטה־שחורה ננעלת על היעד ל־3 שניות, ואז מתפוצצת לנזק כבד.', en: 'A magenta-black rune locks onto the foe for 3 s, then bursts for heavy damage.' }, el: 'shadow' },
  skill_057: { name: { he: 'שלושה צעדי צל', en: 'Triple Shadowstep' }, desc: { he: 'שלושה זינוקים קצרים של צל, כל אחד חותך את המפלצת הראשונה שבדרך ומשאיר עקבה.', en: 'Three short dashes of shadow, each one cutting the first monster in the way and leaving its own trace.' }, el: 'shadow' },
  skill_064: { name: { he: 'גן הסולנום', en: 'Nightshade Garden' }, desc: { he: 'פרחים שחורים־סגולים צומחים לשדה של 4 שניות: שש פעימות של נבגים ארסיים.', en: 'Black-violet flowers grow into a field for 4 s: six pulses of poisonous spores.' } },
};
// the simulator's shapes (13.3): how many of a crowd of N one cast reaches
export const SHAPE_REACH = { single: () => 1, splash: (n) => 1 + Math.min(n - 1, 4) * .7, line: (n) => Math.min(n, 4), cone: (n) => Math.min(n, 5), multi: (n) => Math.min(n, 3), aoe: (n) => Math.min(n, 6) };
export const TIER_TARGET = { 1: 1.89, 2: 2.78, 3: 3.63, 4: 4.59, 5: 5.52 }; // 13.3: single-target BEU a second, every job
export const REP_LEVEL = { 1: 25, 2: 60, 3: 115, 4: 175, 5: 250 }; // 13.3's representative level of each tier
