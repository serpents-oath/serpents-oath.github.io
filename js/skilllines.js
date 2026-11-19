// Roy 07.11: "some damage attacks do TICKS, not one hit. The animation looks the same, but the damage it does to the monster
// comes in several ticks (today's MapleStory skills, not the old ones). Show the numbers one above the other, overlapping a
// little (at most 10%). Each tick rolls its own crit: a rogue with a high crit chance sees most of them crit."
//
// LINES: for each damage skill, how many lines ONE of its blows lands in (a blow = one g.hitEnemy call on one foe: one strike
// of the combat core, skillcore.js, or one hit of an old skill, skills.js / skillbook.js). A skill that already strikes a foe
// several times in a cast (pulses, volleys, combos) gets fewer lines a blow, so a cast shows about as many lines on a foe as
// its weight asks for:
//   * single heavy finishers and slow big blows       3-5 lines
//   * ordinary attack skills                           4-6 lines
//   * fast multi-strike skills                         more, smaller lines (6-8 a blow, or 2-3 on each of their own strikes)
//   * ultimates and big finishers                      8-15 lines on their main blow
//   * skills that already rain many blows (7+ pulses)  1-2 a blow
// A skill not in the table keeps ONE line (its blow is as before): Charge, Call Mount, the mage's basic spells, every basic
// weapon blow (those never pass through here at all), buffs, heals, and a skill's damage-over-time ticks.
//
// The blow's total stays what it was (main.js hitLines): the blow's multiplier is split evenly over its lines, each line rolls
// the crit on its own (her crit chance and crit damage, the same roll a single blow made), so the expected total of a cast does
// not move. Whatever a blow does besides its damage (the items' and sets' procs, the weapon's specials, mana, a skill's Break,
// knockback, stun and stagger, kill credit) happens once, with the first line, exactly as it did for the one blow.
// Online, every line is one blow on the monster's runner (authority.js 'd'), so every page shows the same health.

// lines on the skill's MAIN blow, by skill id. A smaller blow of the same skill (a pulse beside the big hit, a shard, a second
// target's splash) gets lines by its share of the main one, squared (linesFor's share), at least 1: an ultimate's 2.4 BEU finisher
// lands in 12, its 0.4 BEU aftershocks in 1 each. Skills not listed: one line (see above)
import { V4_LINES } from './skillsv4/ticks.js'; // (Roy 19.11: a v4 skill's lines by its job tier's tick cap, linesOf)

export const LINES = Object.freeze({
  // ---- warrior (and the shared old blade skills)
  pierce: 4, bluearc: 4, war_shield_bash: 3, leap: 4, quake: 3, riposte: 4, cleave: 4, crescent: 5, earthsplit: 4, phalanx: 3,
  impale: 5, myrmidons: 4, skill_007: 4, skill_032: 5, harvest: 3, titanedge: 5, athena: 5, colossus: 4, skill_038: 4,
  skill_043: 5, skill_061: 4, skill_067: 5, skill_081: 4, skill_049: 2, skill_014: 4, skill_015: 5, skill_055: 5, skill_066: 4,
  war_hydra_cleave: 6, war_heracles_club: 5, whirl: 2,
  skill_085: 12, skill_088: 10, skill_091: 12, war_twelve_labours: 12,                                   // ultimates
  // ---- archer
  zephyr: 3, chain: 3, spearrain: 1, storm: 1, arc_double_shot: 2, arc_piercing_arrow: 4, arc_snare_arrow: 4, arc_scatter_shot: 4,
  arc_backstep_shot: 4, skill_011: 3, skill_013: 5, skill_018: 2, skill_020: 4, skill_023: 3, skill_035: 6, skill_039: 4,
  skill_044: 5, skill_054: 1, skill_056: 4, skill_062: 5, skill_068: 2, skill_072: 7, skill_080: 5, skill_084: 6,
  arc_power_shot: 4, arc_pinning_volley: 2, arc_caltrops: 1, arc_golden_net: 3, arc_artemis_hound: 1, arc_sun_volley: 1,
  arc_plague_arrows: 3, arc_pleiades: 2, arc_sirius_strike: 8,
  skill_089: 10, arc_moonvolley: 2, arc_orions_hunt: 12, arc_twins_hunt: 2,                               // ultimates
  // ---- rogue (fast blades: many small lines; her crit chance shows on most of them)
  dash: 3, flurry: 2, fangs: 3, shuttle: 2, venom: 3, blink: 5, thousand: 2, hydra: 2, skill_004: 4, skill_005: 4, skill_024: 1,
  skill_027: 3, skill_034: 5, skill_042: 2, skill_046: 5, skill_047: 4, skill_057: 3, skill_078: 4, skill_079: 4, skill_082: 1,
  skill_064: 1, rog_backstab: 6, rog_cutpurse: 4, rog_hamstring: 5, rog_erebus_strike: 7, rog_talaria_dash: 5, rog_caduceus_cut: 4,
  rog_storm_of_blades: 1, rog_coup_de_grace: 8, rog_lethe_poison: 5, rog_theft_from_gods: 7,
  skill_092: 12, skill_095: 15, rog_hermes_heist: 8, rog_night_of_nyx: 10,                               // ultimates
  // ---- mage (Hecate's and Asclepius' attack spells; never the basic spells)
  thunder: 4, fireball: 4, blizzard: 1, sunshield: 3, iceprison: 4, meteor: 5, chimaera: 1, phoenix: 6, skill_002: 3, skill_073: 2,
  skill_008: 1, skill_016: 2, skill_019: 5, skill_026: 6, skill_029: 4, skill_031: 1, skill_033: 1, skill_040: 1, skill_041: 3,
  skill_051: 4, skill_052: 1, skill_060: 5, skill_063: 2, skill_070: 2, skill_074: 2, skill_076: 4, mag_static_bolt: 4,
  mag_hecate_torches: 2, mag_primordial_flame: 6, mag_absolute_zero: 8, mag_zeus_judgment: 4, mag_chaos_rift: 1,
  mag_elemental_convergence: 5, heal_sun_dart: 3, heal_holy_lance: 5, heal_helios_chariot: 6, heal_light_of_judgment: 7,
  heal_solar_flare: 6,
  skill_086: 12, skill_087: 12, skill_093: 12, skill_094: 15, mag_three_faces: 5,                         // ultimates
  // ---- the campaign's own (no job)
  wave: 4, hellfire: 4, skill_001: 4, skill_003: 3, skill_009: 4, skill_012: 4, skill_021: 4, skill_025: 4, skill_030: 2,
  skill_050: 5, skill_075: 4,
  inferno: 12, gaia: 12, void: 10, oath: 15, zeus: 6, skill_090: 12, skill_096: 15,                       // ultimates
});

export const MAX_LINES = 15;
// the beat between two lines: quick, all inside the skill's own animation (40-80 ms; the more lines, the quicker)
export const lineGap = (n) => (n >= 10 ? .045 : n >= 6 ? .055 : .07);
// Roy 19.11 ("job 1 at most 2 ticks, job 2 up to 4, job 3 up to 6, job 4 up to 8, job 5 up to 12; selected skills"): a v4 skill
// (SKL-...) lands in its own lines (skillsv4/ticks.js V4_LINES, selected skills under their job tier's cap), and one not there
// in ONE line. It no longer takes the lines of the old skill it replaced (legacy.js): those ran to 15 at any tier
export const linesOf = (id) => LINES[id] ?? V4_LINES[id] ?? 1;
export const linesFor = (id, share = 1) => {
  const L = Math.max(1, Math.min(MAX_LINES, linesOf(id) | 0 || 1)); if (L === 1) return 1;
  const k = Math.max(0, Math.min(1, Number.isFinite(share) ? share : 1));
  return Math.max(1, Math.min(L, Math.round(L * k * k)));
};
