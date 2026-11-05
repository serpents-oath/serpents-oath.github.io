// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 7.1-7.3, 9 "archer, jobs 2-5", 12.1, 13; Roy 28.10: "make it
// look good"): the numbers of the archer's tiers 2-5 (levels 40-300) as pure data: js/online/jobs/archer.js plays them,
// tools/jobsim_arc.mjs weighs them (no imports here, so node reads this file as it is). ONLINE ONLY: nothing in the campaign
// reads it.
//   ARC[id]      chapter 9's tables, tiers 2-5: tier, lvl, cd (s), beu (the damage budget on one foe, 7.1; 0 = none), cost
//                (7.2: round(cost x (1 + (job level - 1) x .04)); an ultimate 250 flat), needs ('bow' = a bow AND arrows on, 6.2a),
//                shape (what one cast reaches in a crowd, for the simulator), cast (s the cast holds her), ult, brk (12.3: the
//                Break it puts on a boss's poise gauge, 0-100; the gauge itself is phase 8: g.jobBreak, see archer.js)
//   MASTERY      the automatic masteries under each table (9: "not counted among the skills")
//   TIER_MUL     13.4 knob 1, by the archer's tier: one multiplier on all her skills while she holds that tier (the
//                simulator's verdict, balance-archer.md); the tables' K is already in every BEU
//   FREE_BY_TIER 7.3: the two first skills of each tier, free at the advancement
export const ARC = {
  // ---- tier 2 · Scythian Archer (40-79)
  arc_power_shot: { tier: 2, lvl: 40, cd: 10, beu: 3.01, cost: 26, needs: 'bow', shape: 'single', cast: 1.35, brk: 18 },
  spearrain: { tier: 2, lvl: 40, cd: 15, beu: 2.77, cost: 37, needs: 'bow', shape: 'aoe', cast: .8 },
  chain: { tier: 2, lvl: 44, cd: 14, beu: 2.71, cost: 35, shape: 'multi', cast: .5 },
  arc_pinning_volley: { tier: 2, lvl: 48, cd: 16, beu: 2.69, cost: 39, needs: 'bow', shape: 'multi', cast: .65, brk: 12 },
  arc_moonvolley: { tier: 2, lvl: 50, cd: 90, beu: 3.00, cost: 250, shape: 'aoe', cast: 2.2, ult: true },
  arc_caltrops: { tier: 2, lvl: 53, cd: 18, beu: 2.91, cost: 44, shape: 'aoe', cast: .5 },
  skill_011: { tier: 2, lvl: 58, cd: 8, beu: 1.22, cost: 22, shape: 'aoe', cast: .9 },
  skill_006: { tier: 2, lvl: 63, cd: 24, beu: 0, cost: 35, cast: .3 },
  arc_eagle_eye: { tier: 2, lvl: 69, cd: 25, beu: 0, cost: 36, cast: .45 },
  // ---- tier 3 · Artemis' Huntsman (80-149)
  skill_020: { tier: 3, lvl: 80, cd: 7, beu: 1.54, cost: 19, needs: 'bow', shape: 'line', cast: .6 },
  skill_018: { tier: 3, lvl: 80, cd: 8, beu: 1.80, cost: 22, needs: 'bow', shape: 'multi', cast: .8 },
  skill_054: { tier: 3, lvl: 88, cd: 10, beu: 2.32, cost: 26, needs: 'bow', shape: 'cone', cast: .9 },
  skill_089: { tier: 3, lvl: 95, cd: 100, beu: 3.45, cost: 250, shape: 'aoe', cast: 3.0, ult: true },
  storm: { tier: 3, lvl: 96, cd: 22, beu: 3.31, cost: 52, needs: 'bow', shape: 'aoe', cast: .8 },
  arc_golden_net: { tier: 3, lvl: 105, cd: 20, beu: 2.71, cost: 48, shape: 'aoe', cast: .6, brk: 15 },
  skill_080: { tier: 3, lvl: 114, cd: 24, beu: 3.96, cost: 57, shape: 'aoe', cast: .6 },
  arc_artemis_hound: { tier: 3, lvl: 124, cd: 30, beu: 6.63, cost: 70, shape: 'single', cast: .6 },
  skill_023: { tier: 3, lvl: 135, cd: 10, beu: 1.41, cost: 26, shape: 'aoe', cast: 1.0 },
  // ---- tier 4 · Eye of Apollo (150-199)
  skill_013: { tier: 4, lvl: 150, cd: 6, beu: 1.59, cost: 17, needs: 'bow', shape: 'line', cast: .6 },
  skill_044: { tier: 4, lvl: 150, cd: 8, beu: 2.54, cost: 22, needs: 'bow', shape: 'single', cast: .6 },
  skill_035: { tier: 4, lvl: 155, cd: 12, beu: 3.59, cost: 30, needs: 'bow', shape: 'single', cast: .7 },
  arc_orions_hunt: { tier: 4, lvl: 160, cd: 110, beu: 3.90, cost: 250, shape: 'line', cast: 2.4, ult: true },
  arc_sun_volley: { tier: 4, lvl: 161, cd: 14, beu: 4.09, cost: 35, needs: 'bow', shape: 'single', cast: 1.55 },
  arc_plague_arrows: { tier: 4, lvl: 168, cd: 20, beu: 3.60, cost: 48, needs: 'bow', shape: 'aoe', cast: .6 },
  skill_084: { tier: 4, lvl: 175, cd: 30, beu: 7.82, cost: 70, shape: 'single', cast: .6 },
  skill_039: { tier: 4, lvl: 183, cd: 10, beu: 1.84, cost: 26, shape: 'line', cast: .4 },
  arc_laurel_wreath: { tier: 4, lvl: 191, cd: 45, beu: 0, cost: 60, cast: .45 },
  // ---- tier 5 · Starhunter (200-300)
  arc_pleiades: { tier: 5, lvl: 200, cd: 12, beu: 2.68, cost: 30, needs: 'bow', shape: 'multi', cast: .7 },
  skill_068: { tier: 5, lvl: 200, cd: 22, beu: 4.78, cost: 52, needs: 'bow', shape: 'line', cast: .9 },
  skill_062: { tier: 5, lvl: 212, cd: 18, beu: 3.02, cost: 44, shape: 'line', cast: .7 },
  skill_083: { tier: 5, lvl: 226, cd: 30, beu: 6.99, cost: 70, needs: 'bow', shape: 'single', cast: .55 },
  arc_twins_hunt: { tier: 5, lvl: 230, cd: 120, beu: 4.35, cost: 250, shape: 'aoe', cast: 3.2, ult: true },
  arc_sirius_strike: { tier: 5, lvl: 242, cd: 20, beu: 4.40, cost: 48, shape: 'single', cast: .6 },
  arc_star_mark: { tier: 5, lvl: 258, cd: 30, beu: 0, cost: 42, cast: .45 },
  skill_056: { tier: 5, lvl: 274, cd: 16, beu: 2.22, cost: 39, shape: 'aoe', cast: 1.1 },
  skill_072: { tier: 5, lvl: 290, cd: 24, beu: 5.14, cost: 57, needs: 'bow', shape: 'line', cast: 1.1, brk: 30 },
};
export const ARC_IDS = Object.keys(ARC);
export const ULTS = { 2: 'arc_moonvolley', 3: 'skill_089', 4: 'arc_orions_hunt', 5: 'arc_twins_hunt' };
// 7.3: the two first skills of each tier, free at the advancement (the order of the tables)
export const FREE_BY_TIER = { 2: ['arc_power_shot', 'spearrain'], 3: ['skill_020', 'skill_018'], 4: ['skill_013', 'skill_044'], 5: ['arc_pleiades', 'skill_068'] };
// 9: the masteries (from the tier on, for good)
export const MASTERY = {
  doubleShotArrows: { tier: 2, n: 3 },          // Double Shot looses 3 arrows (the third: one more of its .53 BEU)
  piercingBreak: { tier: 2, brk: 6 },           // Ricochet Arrow (arc_piercing_arrow; Piercing Arrow until Roy 05.11): a light Break
  markTargets: { tier: 3, n: 2 },               // Hunter's Mark on 2 foes at once
  snareCd: { tier: 3, less: 3 },                // Snare Arrow: cooldown -3 s
  vsMarked: { tier: 4, add: .06 },              // every arrow +6% against a marked foe
  powerCharge: { tier: 4, secs: .6 },           // Power Shot charges in .6 s (else 1 s)
  oldSkills: { tier: 5, mul: 1.15, tiers: [1, 2] }, // tier 1-2 skills +15% BEU
  markBossSlow: { tier: 5, slow: .05 },         // Hunter's Mark also slows a boss 5%
};
// the statuses of the archer's tiers 2-5 (12.1; with 12.4's cap of +30% "damage taken" in all, shared with jobt1.js's)
export const ARC_STATUS = {
  star: { add: .12, crit: .10, dur: 10, n: 5, r: 20 },   // Marked by the Stars: replaces the Hunter's Mark (the stronger one counts)
  eagle: { add: .05, dur: 10, n: 3, r: 20 },             // Eagle Eye: a weak mark
  moon: { dur: 8 },                                      // Artemis' Moonvolley: a Hunter's Mark of 8 s on all it strikes
  plague: { jump: 6 },                                   // Plague Arrows: on a death, the plague leaps 6 m
};
// 13.4 knob 1 by tier (tools/jobsim_all.mjs --tune; balance-all.md: as the game plays it, casts, mana and damage by the skill's tier window (jobt1data.js), at the
// representative levels 60 / 115 / 175 / 250 onto 13.3's 2.78 / 3.63 / 4.59 / 5.52; x jobt1data.js JOB_MUL.archer, tier 1's alone)
export const TIER_MUL = { 2: 1.04, 3: .86, 4: .59, 5: .58 }; // (balance-all.md 29.10, growth by the skill's tier: was 1.13 / 1.12 / .87 / .78; 28.10: 1.03 / 1.06 / 1.01 / 1.04)
// set_scythian (6.6: "every fifth arrow on a marked target: a critical"): every Nth arrow on a marked foe is a sure critical by the
// pieces worn, 2 / 3 / 4 / 5; five is the whole set (cap, coat, boots, the bow and the quiver of arrows in the other hand)
export const SCYTHIAN_EVERY = [8, 7, 6, 5];
