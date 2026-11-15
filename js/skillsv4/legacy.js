// SKILLS V4 (Roy 15.11): which skill of today's online job table (js/online/jobskills.js JOB_SKILLS, plus the tutorial's first
// skill) each manifest skill takes the place of. Hand-written, a proposal for Roy's review (skills190 report, part A): a match is
// the closest concept in the same job, tier (and mage path); a manifest skill with no entry is new. Nothing reads this yet; the
// save / hotbar / server migration (report part D) will. Every old id is used at most once (tests/skills190_data.mjs).
export const REPLACES = {
  'SKL-000': ['charge'], // the tutorial's first skill (renamed Thrust / נעיצה 12.11); manifest: replaces_existing_tutorial_first_skill
  // warrior
  'SKL-001': ['pierce'], 'SKL-002': ['war_shield_bash'], 'SKL-004': ['bluearc'], 'SKL-005': ['stoneskin'],
  'SKL-009': ['war_ajax_rush'], 'SKL-010': ['skill_007'], 'SKL-011': ['phalanx'], 'SKL-012': ['cleave'], 'SKL-013': ['warcry'], 'SKL-014': ['crescent'], 'SKL-016': ['skill_085'],
  'SKL-017': ['titanedge'], 'SKL-019': ['war_marathon_spirits'], 'SKL-020': ['athena'], 'SKL-022': ['colossus'], 'SKL-024': ['skill_088'],
  'SKL-025': ['skill_036'], 'SKL-027': ['skill_043'], 'SKL-029': ['skill_053'], 'SKL-030': ['skill_067'], 'SKL-031': ['skill_091'],
  'SKL-032': ['skill_055'], 'SKL-033': ['war_nemean_hide'], 'SKL-034': ['war_heracles_club'], 'SKL-035': ['skill_049'], 'SKL-039': ['war_twelve_labours'],
  // archer
  'SKL-040': ['arc_double_shot'], 'SKL-043': ['arc_hunters_mark'], 'SKL-044': ['arc_snare_arrow'],
  'SKL-048': ['skill_011'], 'SKL-049': ['arc_pinning_volley'], 'SKL-050': ['arc_eagle_eye'], 'SKL-051': ['spearrain'], 'SKL-052': ['chain'], 'SKL-055': ['arc_moonvolley'],
  'SKL-057': ['skill_054'], 'SKL-060': ['skill_080'], 'SKL-061': ['storm'], 'SKL-063': ['skill_089'],
  'SKL-064': ['skill_084'], 'SKL-069': ['skill_044'], 'SKL-071': ['arc_orions_hunt'],
  'SKL-072': ['arc_sirius_strike'], 'SKL-073': ['arc_pleiades'], 'SKL-076': ['skill_068'], 'SKL-078': ['arc_star_mark'], 'SKL-079': ['arc_twins_hunt'],
  // rogue
  'SKL-080': ['rog_backstab'], 'SKL-081': ['fangs'], 'SKL-082': ['venom'], 'SKL-083': ['dash'], // (Roy 09.11: Hermes' Stride gives speed only = Shadow Haste)
  'SKL-088': ['blink'], 'SKL-089': ['thousand'], 'SKL-091': ['skill_024'], 'SKL-092': ['shuttle'], 'SKL-094': ['skill_004'], 'SKL-095': ['rog_hermes_heist'],
  'SKL-096': ['hydra'], 'SKL-097': ['skill_022'], 'SKL-100': ['rog_night_cloak'], 'SKL-102': ['skill_034'], 'SKL-103': ['rog_night_of_nyx'],
  'SKL-106': ['rog_erebus_strike'], 'SKL-107': ['rog_smoke_screen'], 'SKL-109': ['skill_046'], 'SKL-111': ['skill_092'],
  'SKL-112': ['rog_coup_de_grace'], 'SKL-113': ['rog_storm_of_blades'], 'SKL-114': ['rog_shadows_of_hermes'], 'SKL-116': ['rog_talaria_dash'], 'SKL-118': ['rog_caduceus_cut'], 'SKL-119': ['skill_095'],
  // wizard job 1 (both paths)
  'SKL-120': ['fireball'], 'SKL-121': ['mag_mana_ward'], 'SKL-123': ['skill_008'], 'SKL-124': ['skill_002'], 'SKL-127': ['skill_073'],
  // wizard damage (today's Hecate path)
  'SKL-128': ['mag_iris_bridge'], 'SKL-130': ['iceprison'], 'SKL-131': ['chimaera'], 'SKL-132': ['blizzard'], 'SKL-135': ['skill_086'],
  'SKL-139': ['skill_031'], 'SKL-140': ['mag_elemental_overload'], 'SKL-143': ['skill_087'],
  'SKL-146': ['skill_070'], 'SKL-147': ['skill_076'], 'SKL-148': ['skill_040'], 'SKL-150': ['skill_041'], 'SKL-151': ['mag_three_faces'],
  'SKL-152': ['mag_primordial_flame'], 'SKL-154': ['mag_chaos_rift'], 'SKL-157': ['mag_elemental_convergence'], 'SKL-158': ['mag_spell_echo'], 'SKL-159': ['skill_093'],
  // wizard support (today's Asclepius path)
  'SKL-160': ['heal_winged_sandals'], 'SKL-161': ['heal_sun_dart'], 'SKL-162': ['heal_aegis'], 'SKL-163': ['mag_dispel'], 'SKL-164': ['heal_asclepius_touch'], 'SKL-165': ['sunshield'], 'SKL-167': ['hera'],
  'SKL-168': ['heal_holy_lance'], 'SKL-169': ['skill_016'], 'SKL-174': ['skill_077'], 'SKL-175': ['heal_staff_of_asclepius'],
  'SKL-176': ['skill_048'], 'SKL-177': ['heal_laurel_dart'], 'SKL-178': ['heal_breath_of_asclepius'], 'SKL-179': ['heal_paean'], 'SKL-180': ['skill_063'], 'SKL-181': ['heal_song_of_muse'], 'SKL-183': ['heal_apollos_sunrise'],
  'SKL-184': ['heal_elysian_dart'], 'SKL-185': ['heal_eternal_aegis'], 'SKL-186': ['heal_elysian_fields'], 'SKL-188': ['heal_light_of_judgment'], 'SKL-189': ['heal_panacea'], 'SKL-190': ['heal_gift_of_hebe'], 'SKL-191': ['skill_094'],
};
// today's skills the manifest keeps OUTSIDE the job list (not replaced, not orphaned): the mage's basic spell is her basic attack
export const NOT_A_SLOT = ['mag_hecate_spark'];
