// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 4.4, 7.1-7.3, 11 "job 2-5", 12.1, 13): the mage's tiers 2-5
// (levels 40-300), both paths, as pure data: js/online/jobs/mage.js plays them, tools/jobsim_mage.mjs weighs them (no imports
// here, so node reads this file as it is). ONLINE ONLY: nothing in the campaign reads it.
//   MT[id]      the spec tables of chapter 11: path ('hecate' | 'asclepius' | null = both), tier, lvl, cd (s; the spells' are
//               already x.75), beu (7.1, the budget on one foe; 0 = no damage; Asclepius' already x.6), cost (7.2; an ultimate
//               costs 250 flat), needs (7.3), shape (what one cast reaches in a crowd, for the simulator), cast (s the cast holds
//               her: 13.3 counts .75), ult, basic (the tier's basic spell: no cooldown, a .75 s cast, its own mana)
//   TIER_MUL    13.4 knob 1 by tier and path: one multiplier on all the mage's damage while she is at that tier (the simulator's
//               verdict, balance-mage.md). jobt1data.js JOB_MUL.mage (tier 1) x this
//   MASTERY     the automatic mastery of each tier and path (11: "שליטה אוטומטית"), cumulative from the tier it opens at
//   HEAL        the healing numbers of the skills that heal (4.4: a share of the target's max HP x HealMult)
export const MT = {
  // ---- tier 2 (40-79): Magos / Healer
  mag_dispel: { path: null, tier: 2, lvl: 40, cd: 18, beu: 0, cost: 34, cast: .5 },
  mag_mana_font: { path: null, tier: 2, lvl: 53, cd: 60, beu: 0, cost: 98, cast: .5 },
  blizzard: { path: 'hecate', tier: 2, lvl: 40, cd: 13.5, beu: 2.32, cost: 42, needs: 'magic', shape: 'aoe', cast: .7 },
  mag_twin_bolt: { path: 'hecate', tier: 2, lvl: 40, cd: 0, beu: .86, cost: 4, needs: 'magic', shape: 'multi', cast: .75, basic: true },
  meteor: { path: 'hecate', tier: 2, lvl: 44, cd: 13.5, beu: 2.60, cost: 42, needs: 'magic', shape: 'aoe', cast: .7 },
  thunder: { path: 'hecate', tier: 2, lvl: 48, cd: 13.5, beu: 2.68, cost: 42, needs: 'magic', shape: 'aoe', cast: .9 },
  skill_086: { path: 'hecate', tier: 2, lvl: 50, cd: 90, beu: 3.00, cost: 0, shape: 'aoe', cast: 2.6, ult: true },
  iceprison: { path: 'hecate', tier: 2, lvl: 58, cd: 18, beu: 2.96, cost: 54, needs: 'magic', shape: 'aoe', cast: .8 },
  chimaera: { path: 'hecate', tier: 2, lvl: 63, cd: 13.5, beu: 3.57, cost: 42, needs: 'magic', shape: 'cone', cast: 1.8 },
  skill_026: { path: 'hecate', tier: 2, lvl: 69, cd: 8, beu: 2.43, cost: 27, needs: 'magic', shape: 'splash', cast: .8 },
  heal_asclepius_touch: { path: 'asclepius', tier: 2, lvl: 40, cd: 8, beu: 0, cost: 20, cast: .4 },
  heal_serpent_dart: { path: 'asclepius', tier: 2, lvl: 40, cd: 0, beu: .65, cost: 4, needs: 'magic', shape: 'single', cast: .75, basic: true },
  heal_aegis: { path: 'asclepius', tier: 2, lvl: 44, cd: 12, beu: 0, cost: 26, cast: .4 },
  prophecy: { path: 'asclepius', tier: 2, lvl: 48, cd: 30, beu: 0, cost: 52, cast: .5 },
  hera: { path: 'asclepius', tier: 2, lvl: 50, cd: 90, beu: 0, cost: 0, cast: 1.2, ult: true },
  sunshield: { path: 'asclepius', tier: 2, lvl: 58, cd: 40, beu: 0, cost: 68, cast: .5 },
  heal_winged_sandals: { path: 'asclepius', tier: 2, lvl: 63, cd: 35, beu: 0, cost: 60, cast: .4 },
  heal_sun_dart: { path: 'asclepius', tier: 2, lvl: 69, cd: 4.5, beu: .45, cost: 17, needs: 'magic', shape: 'line', cast: .5 },
  // ---- tier 3 (80-149): Theurge / Hierophant
  kronos: { path: null, tier: 3, lvl: 80, cd: 40, beu: 0, cost: 68, cast: .8 },
  skill_074: { path: null, tier: 3, lvl: 105, cd: 30, beu: 0, cost: 52, cast: .5 },
  skill_031: { path: 'hecate', tier: 3, lvl: 80, cd: 12, beu: 2.90, cost: 38, needs: 'magic', shape: 'aoe', cast: .7 },
  mag_triad_bolt: { path: 'hecate', tier: 3, lvl: 80, cd: 0, beu: .93, cost: 5, needs: 'magic', shape: 'multi', cast: .75, basic: true },
  skill_029: { path: 'hecate', tier: 3, lvl: 88, cd: 13.5, beu: 3.28, cost: 42, needs: 'magic', shape: 'aoe', cast: .8 },
  skill_087: { path: 'hecate', tier: 3, lvl: 95, cd: 100, beu: 3.45, cost: 0, shape: 'aoe', cast: 3, ult: true },
  skill_019: { path: 'hecate', tier: 3, lvl: 96, cd: 7.5, beu: 2.16, cost: 26, needs: 'magic', shape: 'aoe', cast: .7 },
  skill_033: { path: 'hecate', tier: 3, lvl: 114, cd: 10.5, beu: 4.43, cost: 34, needs: 'magic', shape: 'single', cast: 1.1 },
  skill_060: { path: 'hecate', tier: 3, lvl: 124, cd: 15, beu: 3.11, cost: 46, needs: 'magic', shape: 'aoe', cast: .7 },
  mag_elemental_overload: { path: 'hecate', tier: 3, lvl: 135, cd: 30, beu: 0, cost: 52, cast: .4 },
  heal_holy_lance: { path: 'asclepius', tier: 3, lvl: 80, cd: 6, beu: 1.16, cost: 22, needs: 'magic', shape: 'line', cast: .55 },
  heal_dawn_ray: { path: 'asclepius', tier: 3, lvl: 80, cd: 0, beu: .70, cost: 5, needs: 'magic', shape: 'single', cast: .75, basic: true },
  phoenix: { path: 'asclepius', tier: 3, lvl: 88, cd: 120, beu: 0, cost: 150, cast: .5 },
  heal_staff_of_asclepius: { path: 'asclepius', tier: 3, lvl: 95, cd: 100, beu: 0, cost: 0, cast: 1, ult: true },
  skill_016: { path: 'asclepius', tier: 3, lvl: 96, cd: 10.5, beu: 1.21, cost: 34, needs: 'magic', shape: 'aoe', cast: .7 },
  skill_017: { path: 'asclepius', tier: 3, lvl: 114, cd: 30, beu: 0, cost: 52, cast: .6 },
  skill_077: { path: 'asclepius', tier: 3, lvl: 124, cd: 36, beu: 0, cost: 61, cast: .5 },
  heal_healing_spring: { path: 'asclepius', tier: 3, lvl: 135, cd: 30, beu: 0, cost: 52, cast: .5 },
  // ---- tier 4 (150-199): Herald of Hecate / Hand of Asclepius
  skill_051: { path: null, tier: 4, lvl: 150, cd: 13.5, beu: 3.06, cost: 42, needs: 'magic', shape: 'aoe', cast: .7 },
  skill_048: { path: null, tier: 4, lvl: 168, cd: 42, beu: 0, cost: 70, cast: .5 },
  skill_041: { path: 'hecate', tier: 4, lvl: 150, cd: 10.5, beu: 4.23, cost: 34, needs: 'magic', shape: 'single', cast: .55 },
  mag_moonfire_bolt: { path: 'hecate', tier: 4, lvl: 150, cd: 0, beu: .99, cost: 6, needs: 'magic', shape: 'single', cast: .75, basic: true },
  skill_040: { path: 'hecate', tier: 4, lvl: 155, cd: 13.5, beu: 2.72, cost: 42, needs: 'magic', shape: 'aoe', cast: .7 },
  mag_three_faces: { path: 'hecate', tier: 4, lvl: 160, cd: 110, beu: 3.90, cost: 0, shape: 'aoe', cast: 3, ult: true },
  skill_052: { path: 'hecate', tier: 4, lvl: 161, cd: 15, beu: 3.72, cost: 46, needs: 'magic', shape: 'aoe', cast: .7 },
  skill_076: { path: 'hecate', tier: 4, lvl: 175, cd: 10.5, beu: 2.20, cost: 34, needs: 'magic', shape: 'aoe', cast: .7 },
  skill_070: { path: 'hecate', tier: 4, lvl: 183, cd: 19.5, beu: 5.16, cost: 59, needs: 'magic', shape: 'line', cast: .8 },
  mag_hecate_torches: { path: 'hecate', tier: 4, lvl: 191, cd: 19, beu: 4.56, cost: 57, needs: 'magic', shape: 'multi', cast: .5 },
  heal_paean: { path: 'asclepius', tier: 4, lvl: 150, cd: 25, beu: 0, cost: 45, cast: .6 },
  heal_laurel_dart: { path: 'asclepius', tier: 4, lvl: 150, cd: 0, beu: .74, cost: 6, needs: 'magic', shape: 'single', cast: .75, basic: true },
  heal_helios_chariot: { path: 'asclepius', tier: 4, lvl: 155, cd: 9, beu: 2.88, cost: 30, needs: 'magic', shape: 'line', cast: .7 },
  heal_apollos_sunrise: { path: 'asclepius', tier: 4, lvl: 160, cd: 110, beu: 0, cost: 0, cast: 1.4, ult: true },
  skill_063: { path: 'asclepius', tier: 4, lvl: 161, cd: 16.5, beu: 3.91, cost: 50, needs: 'magic', shape: 'aoe', cast: .7 },
  skill_065: { path: 'asclepius', tier: 4, lvl: 175, cd: 46, beu: 0, cost: 76, cast: .5 },
  heal_song_of_muse: { path: 'asclepius', tier: 4, lvl: 183, cd: 45, beu: 0, cost: 75, cast: .6 },
  heal_breath_of_asclepius: { path: 'asclepius', tier: 4, lvl: 191, cd: 180, beu: 0, cost: 150, cast: 3 },
  // ---- tier 5 (200-300): Voice of Chaos / Herald of Elysium
  skill_071: { path: null, tier: 5, lvl: 200, cd: 52, beu: 0, cost: 86, cast: .5 },
  skill_069: { path: null, tier: 5, lvl: 242, cd: 60, beu: 0, cost: 98, cast: .6 },
  mag_primordial_flame: { path: 'hecate', tier: 5, lvl: 200, cd: 12, beu: 5.80, cost: 38, needs: 'magic', shape: 'splash', cast: 1.1 },
  mag_chaos_shard: { path: 'hecate', tier: 5, lvl: 200, cd: 0, beu: 1.06, cost: 7, needs: 'magic', shape: 'single', cast: .75, basic: true },
  mag_absolute_zero: { path: 'hecate', tier: 5, lvl: 212, cd: 18, beu: 4.99, cost: 54, needs: 'magic', shape: 'aoe', cast: .7 },
  mag_zeus_judgment: { path: 'hecate', tier: 5, lvl: 226, cd: 10.5, beu: 3.55, cost: 34, needs: 'magic', shape: 'aoe', cast: .8 },
  skill_093: { path: 'hecate', tier: 5, lvl: 230, cd: 120, beu: 4.35, cost: 0, shape: 'aoe', cast: 4, ult: true },
  mag_chaos_rift: { path: 'hecate', tier: 5, lvl: 258, cd: 16.5, beu: 4.64, cost: 50, needs: 'magic', shape: 'aoe', cast: .7 },
  mag_elemental_convergence: { path: 'hecate', tier: 5, lvl: 274, cd: 13.5, beu: 4.89, cost: 42, needs: 'magic', shape: 'aoe', cast: .7 },
  mag_spell_echo: { path: 'hecate', tier: 5, lvl: 290, cd: 40, beu: 0, cost: 68, cast: .4 },
  heal_panacea: { path: 'asclepius', tier: 5, lvl: 200, cd: 60, beu: 0, cost: 98, cast: .6 },
  heal_elysian_dart: { path: 'asclepius', tier: 5, lvl: 200, cd: 0, beu: .79, cost: 7, needs: 'magic', shape: 'single', cast: .75, basic: true },
  heal_light_of_judgment: { path: 'asclepius', tier: 5, lvl: 212, cd: 7.5, beu: 3.26, cost: 26, needs: 'magic', shape: 'line', cast: .6 },
  heal_solar_flare: { path: 'asclepius', tier: 5, lvl: 226, cd: 10.5, beu: 3.17, cost: 34, needs: 'magic', shape: 'aoe', cast: .6 },
  skill_094: { path: 'asclepius', tier: 5, lvl: 230, cd: 120, beu: 2.61, cost: 0, shape: 'aoe', cast: 4.2, ult: true },
  heal_gift_of_hebe: { path: 'asclepius', tier: 5, lvl: 258, cd: 50, beu: 0, cost: 82, cast: .5 },
  heal_eternal_aegis: { path: 'asclepius', tier: 5, lvl: 274, cd: 40, beu: 0, cost: 68, cast: .5 },
  heal_elysian_fields: { path: 'asclepius', tier: 5, lvl: 290, cd: 60, beu: 0, cost: 98, cast: .6 },
};
export const MT_IDS = Object.keys(MT);
export const ULT_MANA = 250; // 7.2: an ultimate costs 250 at every level
// the basic spells of tiers 2-5 cost the table's mana as it stands, not grown by 7.2's level rule (11: "limited only by the .75 s
// cast and mana"; the table already raises it tier by tier, 4 / 5 / 6 / 7). Grown by the level, a level-250 Chaos Shard would cost
// 77 a cast against ~10 a second of regen, and the mage would spend most of every fight hitting with her staff. A question for
// Roy (balance-mage.md); the tier-1 spark keeps job 1's rule
export const basicMana = (cost) => cost;
export const PATHS = ['hecate', 'asclepius'];
// the tiers' representative levels (13.3) and their targets: single target BEU a second, 13.3's table (Asclepius' own column)
export const REP_LEVEL = { 1: 25, 2: 60, 3: 115, 4: 175, 5: 250 };
export const TARGET = { hecate: { 1: 1.89, 2: 2.78, 3: 3.63, 4: 4.59, 5: 5.52 }, asclepius: { 1: 1.89, 2: 1.81, 3: 2.00, 4: 2.52, 5: 3.02 } };
// 13.4 knob 1 by tier and path (tools/jobsim_all.mjs --tune; balance-all.md: as the game plays it, on 13.3's target at the
// representative level, the convention of all four jobs since 28.10): x jobt1data JOB_MUL.mage
export const TIER_MUL = {
  hecate: { 1: 1, 2: 1.10, 3: .80, 4: .61, 5: .40 },  // (balance-all.md 29.10, growth by the skill's tier: was 1.17 / 1.02 / .87 / .63; 28.10 with JOB_MUL.mage 1.79: 1.71 / 1.78 / 1.91 / 1.92 on 1.28)
  asclepius: { 1: 1, 2: .74, 3: .63, 4: .48, 5: .31 }, // (29.10: was .75 / .63 / .53 / .40; a hair over the tuned .63 / .47 / .30, so she stays at 55% of Hecate or more; 28.10: 1.23 / 1.26 / 1.41 / 1.4)
};
// the masteries (11), cumulative: a key is on from its tier up
//   beu: a skill's budget x; heal: every heal x (1 + v); shareAllies: Holy Heal's share to allies (else .5); healCd: Holy Heal's cooldown
//   +v s; touchCd: Asclepius' Touch's +v s; chillX: Frost Shard Volley's chill layers x; twoEl: elemental skills +v on a foe with two
//   elements; statusDur: burn / chill / shock +v s; overShield: overhealing turns into a shield of up to v of max HP for 5 s;
//   aegis: Athena's Aegis +v of max HP
export const T12 = ['skill_002', 'fireball', 'mag_hecate_spark', 'skill_008', 'mag_static_bolt', 'skill_073', 'heal', 'mag_twin_bolt', 'blizzard', 'meteor', 'thunder', 'skill_086', 'iceprison', 'chimaera', 'skill_026', 'heal_asclepius_touch', 'heal_serpent_dart', 'heal_aegis', 'heal_sun_dart'];
export const MASTERY = {
  hecate: {
    2: { name: ['להבת הקטה', "Hecate's Flame"], beu: { skill_002: 1.15, fireball: 1.15 }, chillX: 2 },
    3: { name: ['תאורגיה', 'Theurgy'], twoEl: .06 },
    4: { name: ['כרוזת הקטה', 'Herald of Hecate'], statusDur: 2 },
    5: { name: ['קול הכאוס', 'Voice of Chaos'], beuT12: 1.15, healCd: -5 },
  },
  asclepius: {
    2: { name: ['ידי מרפא', "Healer's Hands"], healCd: -6, shareAllies: .75 },
    3: { name: ['הירופנט', 'Hierophant'], heal: .10, aegis: .03 },
    4: { name: ['היד של אסקלפיוס', 'Hand of Asclepius'], overShield: .10 },
    5: { name: ['כרוז האליסיון', 'Herald of Elysium'], beuT12: 1.15, healT12: .15, touchCd: -2 },
  },
};
export function masteryOf(path, tier) { // the masteries she has at this tier and path, merged
  const out = { beu: {} }; if (!path) return out;
  for (let t = 2; t <= Math.min(5, tier | 0); t++) {
    const m = MASTERY[path]?.[t]; if (!m) continue;
    for (const [k, v] of Object.entries(m)) { if (k === 'name') continue; if (k === 'beu') Object.assign(out.beu, v); else out[k] = (typeof v === 'number' && typeof out[k] === 'number' ? out[k] + v : v); }
  }
  if (out.beuT12) for (const id of T12) out.beu[id] = (out.beu[id] || 1) * out.beuT12;
  return out;
}
// 4.4: healing = a share of the target's max HP x HealMult (no cap)
export const healMult = (int = 0, luk = 0) => 1 + int * .001 + luk * .00025;
export const HEAL = {
  heal: { pct: .35, time: 2.5, share: .5, r: 6 },                            // Holy Heal (11 job 1; the share to allies, phase 7)
  heal_asclepius_touch: { now: .25, hot: .10, time: 4, r: 15 },
  heal_serpent_dart: { leech: .60, r: 10 },
  heal_aegis: { shield: .12, time: 6, r: 15 },
  heal_sun_dart: { leech: .50, r: 8 },
  heal_holy_lance: { leech: .50, r: 5 },
  heal_dawn_ray: { leech: .50, w: 2 },
  heal_staff_of_asclepius: { per: .03, time: 10, r: 10, rise: .30 },
  skill_016: { per: .01, r: 3.2 },                                            // Gaia's Embrace: 1% a pulse to allies in the field
  skill_017: { now: .08, per: .02, n: 4, r: 10 },
  heal_healing_spring: { per: .03, time: 8, r: 5 },
  heal_paean: { now: .20, hot: .05, time: 5, r: 20 },
  heal_laurel_dart: { shield: .02, cap: .06, time: 6, r: 10 },
  heal_helios_chariot: { per: .02, time: 4, w: 2.4 },
  heal_apollos_sunrise: { now: .50, immune: 2, power: .15, time: 10, r: 20 },
  skill_063: { per: .01, r: 3.8 },
  heal_breath_of_asclepius: { rise: .40, r: 12 },
  heal_panacea: { now: 1, immune: 3, r: 15 },
  heal_elysian_dart: { leech: .40, r: 6 },
  heal_light_of_judgment: { now: .06, w: 2 },
  heal_solar_flare: { now: .08, r: 7, blind: .20, time: 3 },
  skill_094: { now: .40, r: 12 },
  heal_eternal_aegis: { shield: .15, time: 6, r: 12 },
  heal_elysian_fields: { per: .02, power: .10, time: 10, r: 12, slow: .25 },
};
// the party versions (11 "גרסת פארטי" / "חדש: לכל הפארטי")
export const PARTY = {
  hera: { power: .30, ward: .30, time: 12, r: 15 },
  sunshield: { immune: 2.5, r: 4 },
  prophecy: { r: 15, time: 10, taken: .08, crit: .10 },
  phoenix: { rise: .75, safe: 2, r: 15 },
  skill_077: { guard: .15, time: 5, r: 8 },
  skill_065: { guard: .18, time: 5, r: 15 },
  heal_winged_sandals: { atkSpeed: .12, speed: .15, time: 8, r: 12 },
  heal_song_of_muse: { power: .12, cdRate: .10, time: 10, r: 15 },
  mag_mana_font: { mana: .25, time: 4, r: 8 },
  mag_dispel: { r: 6 },
  heal_gift_of_hebe: { cdr: .30, r: 15 },
};
// the elements (12.1, 11): what a skill's element counts as, for the Hecate path's reactions and her Overload
export const EL_OF = { fire: 'fire', ice: 'ice', frost: 'ice', water: 'ice', lightning: 'lightning' };
export const OVERLOAD = { per: .06, max: 3, time: 8 };
export const ECHO = { n: 2, k: .5 };
export const SET_HECATE = { per: .02, window: 5 };          // set_hecate_robes: each element applied in the last 5 s, +2% spells
export const SET_ASCLEPIUS = [0, 0, .04, .08, .12, .16];    // set_asclepius_vestments: healing on allies by pieces worn
