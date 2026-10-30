// Roy 30.10 ("no attack should look like, or be in the style of, another"): the skills of one job that share a pose play it
// each their own way. POSE_VAR[skill] is its variant of its pose (SKILLS[id].anim; 0 or missing: the pose as written):
// models.js poseVar lays a stance, a turn, a pitch and (where the pose leaves the free hand idle) the hands over the base
// pose, and no two variants under 90 share the same body. Per job, per pose (cast, heal and thunder are one pose in
// models.js; so are slam and quake), the skills take 1, 2, 3... in tier order; the first keeps the pose as it was.
// skills.js hands it to the player (p.skillPV), entities.js to the rig (anim.skill.v), realtime.js to the other players
// ('cast~3'). tests/attack_looks.mjs (poses) checks that no two skills of a job play the same pose the same way.
// Only the look: no timing, reach or number changes with it.
export const POSE_VAR = {
  // warrior sweep x6
  cleave: 1, crescent: 2, titanedge: 3, skill_067: 4, war_hydra_cleave: 5,
  // warrior aegis x5
  riposte: 1, phalanx: 2, skill_015: 3, skill_081: 4,
  // warrior smash x9
  earthsplit: 1, skill_007: 2, skill_038: 3, skill_043: 4, skill_061: 5, war_ares_banner: 6, skill_055: 7, war_heracles_club: 8,
  // warrior cast x6
  athena: 1, skill_028: 2, skill_036: 3, skill_053: 4, war_nemean_hide: 5,
  // warrior ult x5
  skill_088: 1, colossus: 2, skill_091: 3, war_twelve_labours: 4,
  // warrior charge x3
  skill_032: 1, skill_014: 2,
  // warrior rise x3
  war_marathon_spirits: 1, war_heroes_rally: 2,
  // warrior whirl x2
  skill_049: 1,
  // archer bowshot x17
  arc_piercing_arrow: 1, arc_hunters_mark: 2, arc_snare_arrow: 3, arc_scatter_shot: 4, arc_backstep_shot: 5, arc_power_shot: 6, spearrain: 7, arc_pinning_volley: 8, arc_moonvolley: 9, storm: 10, arc_orions_hunt: 11, arc_sun_volley: 12, arc_plague_arrows: 13, arc_pleiades: 14, arc_twins_hunt: 15, arc_sirius_strike: 16,
  // archer cast x7
  chain: 1, skill_006: 2, skill_018: 3, skill_080: 4, skill_035: 5, arc_laurel_wreath: 6,
  // archer throw x8
  skill_020: 1, skill_054: 2, arc_golden_net: 3, skill_013: 4, skill_044: 5, skill_068: 6, skill_072: 7,
  // archer slam x3
  skill_023: 1, skill_056: 2,
  // archer gaze x4
  skill_084: 1, skill_083: 2, arc_star_mark: 3,
  // archer dash x2
  skill_062: 1,
  // rogue flurry x7
  flurry: 1, thousand: 2, hydra: 3, skill_042: 4, rog_caduceus_cut: 5, rog_theft_from_gods: 6,
  // rogue dash x10
  rog_backstab: 1, skill_005: 2, rog_cutpurse: 3, shuttle: 4, skill_027: 5, skill_079: 6, skill_046: 7, skill_057: 8, rog_talaria_dash: 9,
  // rogue fog x3
  blink: 1, veil: 2,
  // rogue gaze x4
  skill_047: 1, skill_034: 2, skill_078: 3,
  // rogue throw x3
  rog_smoke_screen: 1, rog_lethe_poison: 2,
  // rogue ult x4
  rog_night_of_nyx: 1, skill_092: 2, skill_095: 3,
  // rogue cast x3
  rog_night_cloak: 1, skill_045: 2,
  // rogue smash x2
  rog_coup_de_grace: 1,
  // rogue summon x4
  skill_064: 1, skill_082: 2, rog_shadows_of_hermes: 3,
  // mage fireball x6
  fireball: 1, skill_008: 2, skill_073: 3, skill_026: 4, mag_primordial_flame: 5,
  // mage cast x44
  mag_static_bolt: 1, heal: 2, mag_blink: 3, mag_mana_ward: 4, mag_dispel: 5, mag_mana_font: 6, mag_twin_bolt: 7, meteor: 8, thunder: 9, heal_asclepius_touch: 10, heal_serpent_dart: 11, sunshield: 12, heal_winged_sandals: 13, heal_sun_dart: 14, skill_031: 15, mag_triad_bolt: 16, skill_029: 17, skill_019: 18, skill_060: 19, heal_dawn_ray: 20, skill_017: 21, skill_077: 22, heal_healing_spring: 23, skill_051: 24, skill_048: 25, mag_moonfire_bolt: 26, skill_040: 27, skill_052: 28, heal_paean: 29, heal_laurel_dart: 30, heal_helios_chariot: 31, skill_063: 32, skill_065: 33, heal_song_of_muse: 34, heal_breath_of_asclepius: 35, skill_071: 36, skill_069: 37, mag_chaos_shard: 38, mag_zeus_judgment: 39, heal_panacea: 40, heal_elysian_dart: 41, heal_light_of_judgment: 42, heal_gift_of_hebe: 43,
  // mage rise x5
  hera: 1, phoenix: 2, heal_apollos_sunrise: 3, heal_solar_flare: 4,
  // mage ult x5
  skill_087: 1, mag_three_faces: 2, skill_093: 3, skill_094: 4,
  // mage fate x4
  mag_elemental_overload: 1, mag_elemental_convergence: 2, mag_spell_echo: 3,
  // mage gaze x3
  skill_033: 1, skill_041: 2,
  // mage aegis x3
  skill_074: 1, heal_eternal_aegis: 2,
  // mage prophecy x2
  kronos: 1,
  // mage summon x7
  skill_016: 1, skill_076: 2, skill_070: 3, mag_hecate_torches: 4, mag_chaos_rift: 5, heal_elysian_fields: 6,
};
