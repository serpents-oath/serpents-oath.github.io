// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 7, 8 "warrior, jobs 2-5", 12.1-12.4, 13): the warrior's
// tiers 2-5 (levels 40-300) as pure data: js/online/jobs/warrior.js plays them, tools/jobsim_war.mjs weighs them (no imports
// here, so node reads it as it is). ONLINE ONLY: nothing in the campaign reads it.
//   WAR       the spec tables (chapter 8, jobs 2-5), in jobt1data.js T1's format (cd, beu, cost, lvl, needs, shape, cast) and
//             tier, ult (a flat 250 mana, 7.2), brk (12.3: the Break one cast puts on a boss, x BREAK.cast), spec (the
//             table's BEU as written; the game plays beu x TIER_K[her tier])
//   OLD_WAR   an old skill's blows on one foe (skillbook.js casts), as jobt1data.js OLD_HITS
//   MASTERY   the automatic mastery under each table (8: "not counted among the skills")
//   FREE_WAR  the two first skills of each tier, given with the advancement (7.3)
//   BREAK     12.3: the boss's poise, the broken window and what it adds
//   PARTY     12.4: the cap on damage blessings that come from allies
// 13.4 knob 1 by her tier: every warrior skill's BEU x TIER_K[the tier she holds] (her basic blow never), so the 4-build mean as
// the game plays it (casts, mana and damage by the skill's tier window, jobt1data.js, masteries) lands on 13.3's target at the representative level
// (tools/jobsim_all.mjs --tune; the one convention of the four jobs, balance-all.md 28.10)
export const TIER_K = { 1: 1, 2: 1.36, 3: .95, 4: .72, 5: .57 }; // (balance-all.md 29.10, growth by the skill's tier: was 1.52 / 1.26 / 1.11 / .94; 28.10: 1.04 / 1.03 / 1.01 / 1.01)
const W = (tier, lvl, cd, beu, cost, o = {}) => ({ job: 'warrior', tier, lvl, cd, spec: beu, beu, cost, ...o });
export const WAR = {
  // ---- job 2, Myrmidon (40-79)
  cleave: W(2, 40, 6, 1.45, 17, { needs: 'twohand', shape: 'aoe', cast: .6, brk: 1 }),
  crescent: W(2, 40, 9, 2.79, 24, { shape: 'line', cast: .6, brk: .6 }),
  earthsplit: W(2, 44, 12, 2.85, 30, { needs: 'twohand', shape: 'line', cast: .85, brk: 1.5 }),
  phalanx: W(2, 48, 18, 3.26, 44, { needs: 'shield', shape: 'aoe', cast: 1.6, brk: 1.2 }),
  skill_085: W(2, 50, 90, 3.00, 250, { shape: 'aoe', cast: 2.2, ult: true, brk: 3 }),
  impale: W(2, 53, 11, 2.48, 28, { needs: 'reach', shape: 'line', cast: .65, brk: .6 }),
  myrmidons: W(2, 58, 18, 3.51, 44, { needs: 'reach', shape: 'line', cast: 1, brk: 1.5 }),
  warcry: W(2, 63, 25, 0, 36, { cast: 0, buff: { power: .25, dur: 10 } }),
  skill_007: W(2, 69, 5, 1.90, 15, { shape: 'single', cast: .75, brk: 2 }),
  // ---- job 3, Polemarch (80-149)
  skill_032: W(3, 80, 12, 2.77, 30, { shape: 'line', cast: .8, brk: 1 }),
  harvest: W(3, 80, 16, 3.82, 39, { needs: 'twohand', shape: 'aoe', cast: 1, brk: 1 }),
  titanedge: W(3, 88, 20, 5.68, 48, { needs: 'sword', shape: 'cone', cast: .9, brk: 1.2 }),
  skill_088: W(3, 95, 100, 3.45, 250, { shape: 'aoe', cast: 3.2, ult: true, brk: 2.5 }),
  athena: W(3, 96, 20, 4.16, 48, { shape: 'aoe', cast: .8, brk: 1.2 }),
  colossus: W(3, 105, 24, 3.77, 57, { needs: 'twohand', shape: 'aoe', cast: 1.3, brk: 2 }),
  skill_015: W(3, 114, 12, 4.14, 30, { shape: 'single', cast: .8, brk: 1.2 }),
  skill_028: W(3, 124, 36, 0, 49, { cast: 0 }),
  war_marathon_spirits: W(3, 135, 40, 0, 54, { cast: .6 }),
  // ---- job 4, Champion of Ares (150-199)
  skill_038: W(4, 150, 10, 4.06, 26, { shape: 'single', cast: .7, brk: 2.5 }),
  skill_043: W(4, 150, 12, 4.26, 30, { needs: 'twohand', shape: 'cone', cast: .9, brk: 1.2 }),
  skill_061: W(4, 155, 16, 3.93, 39, { shape: 'aoe', cast: 1, brk: 1.5 }),
  skill_091: W(4, 160, 110, 3.90, 250, { shape: 'aoe', cast: 3.6, ult: true, brk: 3 }),
  skill_067: W(4, 161, 18, 6.68, 44, { needs: 'blade2', shape: 'cone', cast: .8, brk: 1.2 }),
  skill_081: W(4, 168, 22, 5.80, 52, { needs: 'shield', shape: 'aoe', cast: .75, brk: 1.5 }),
  skill_036: W(4, 175, 32, 0, 44, { cast: 0 }),
  skill_053: W(4, 183, 44, 0, 59, { cast: 0 }),
  war_ares_banner: W(4, 191, 45, 0, 60, { cast: .7 }),
  // ---- job 5, Heir of Heracles (200-300)
  skill_014: W(5, 200, 8, 2.01, 22, { shape: 'line', cast: .7, brk: .6 }),
  skill_055: W(5, 200, 14, 5.39, 35, { shape: 'single', cast: .9, brk: 1.5 }),
  skill_066: W(5, 212, 18, 5.68, 44, { shape: 'splash', cast: 1.2, brk: 1.5 }),
  skill_049: W(5, 226, 14, 3.51, 35, { needs: 'reach', shape: 'aoe', cast: 1.4, brk: 1 }),
  war_twelve_labours: W(5, 230, 120, 4.35, 250, { shape: 'aoe', cast: 3.4, ult: true, brk: 3 }),
  war_hydra_cleave: W(5, 242, 16, 4.83, 39, { needs: 'twohand', shape: 'cone', cast: .8, brk: 1.2 }),
  war_heracles_club: W(5, 258, 24, 6.82, 57, { shape: 'single', cast: 1, brk: 5 }),
  war_nemean_hide: W(5, 274, 50, 0, 66, { cast: 0 }),
  war_heroes_rally: W(5, 290, 60, 0, 78, { cast: .7 }),
};
export const WAR_IDS = Object.keys(WAR);
export const ULT_MANA = 250; // 7.2: "ultimate 250" (flat, not by level)
// an old skill's blows on one foe (its `power` units): what refresh rescales (jobt1.js OLD_HITS)
export const OLD_WAR = {
  cleave: { per: 1, fields: ['power'] },
  crescent: { per: 1, fields: ['power'] },
  earthsplit: { per: 1, fields: ['power'] },
  phalanx: { per: (s) => 4 + (s.wavePower || 0) / s.power, fields: ['power', 'wavePower'] }, // four pulses and the final shove
  impale: { per: 1, fields: ['power'] },
  myrmidons: { per: (s) => 1 + (s.wavePower || 0) / s.power, fields: ['power', 'wavePower'] }, // the charge and the last thrust
  harvest: { per: 1.6, fields: ['power'] }, // .6 + 1.0 (the reaping of the weak on top)
  titanedge: { per: 1, fields: ['power'] },
  athena: { per: 1, fields: ['power', 'wavePower'] }, // (the wave never strikes one the centre struck)
  colossus: { per: 1, fields: ['power', 'wavePower'] },
};
// the automatic masteries (8): what each tier adds while the warrior is the active job, and stays for the tiers above it
export const MASTERY = {
  2: { sunder: .15, cd: { pierce: -1, bluearc: -1 } },               // Myrmidon's Discipline
  3: { challengeGuard: { add: .10, r: 8, dur: 4 }, brk: { quake: 1.5 } }, // Polemarch's Command
  4: { vsSunder: .06, cd: { leap: -2 } },                             // Grace of Ares
  5: { beuTiers: [1, 2], beu: .15, cd: { war_challenge: -6 } },      // Blood of Heracles
};
export const FREE_WAR = { 2: ['cleave', 'crescent'], 3: ['skill_032', 'harvest'], 4: ['skill_038', 'skill_043'], 5: ['skill_014', 'skill_055'] };
export const ULTS = { 2: 'skill_085', 3: 'skill_088', 4: 'skill_091', 5: 'war_twelve_labours' };
// 12.3: poise 100; a cast's Break is brk x cast (the full cast on one boss); a basic blow of hers puts on `basic`; broken: 6 s,
// +20% damage taken, can be stunned 1 s; after each break the bar comes back full and 25% bigger
export const BREAK = { poise: 100, cast: 22, basic: 2.5, dur: 6, taken: .20, grow: .25, stun: 1 };
export const PARTY = { cap: .40 };
// the party blessings the warrior's skills send (12.4: allies' damage blessings, +40% at most together)
export const PARTY_BUFF = {
  warcry: { power: .10, r: 12, dur: 10 },
  war_challenge: { guard: .10, r: 8, dur: 4 },        // (from job 3: Polemarch's Command)
  phalanx: { guard: .9, r: 6, dur: 1.6, behind: true }, // (behind her shields: nothing gets through)
  war_marathon_spirits: { guard: .12, r: 10, dur: 8 },
  war_ares_banner: { power: .08, guard: .08, r: 6, dur: 12, zone: true },
  war_heroes_rally: { power: .10, heal: .10, cleanse: true, r: 12, dur: 8 },
};
