-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: SKILLS V2, THE SKILL TREE'S POINTS (Documentation/skills-v2/TREE.md, package S).
-- Runs after 20261123120000_starting_island.sql. It can be run again (tables "if not exists", functions "create or
-- replace", the generated rows upserted). Nothing of today's skills changes: private.job_skill_learnt keeps its rows and
-- learn_job_skill works as before; the v2 rows live beside them until Roy retires the old table (MIGRATION.md step 8).
--
--   * private.v2_skill_cost     every catalog skill (js/skillsv2/catalog.js): its job, tier, wizard path, slot (core / mob /
--                               ult), unlock level, point cost, prerequisites and old ids. GENERATED from the catalog (the
--                               block below; tests/skillsv2_sql.mjs fails when it is stale): the server never takes the
--                               page's numbers
--   * private.v2_legacy_map     old skill id -> the v2 skill that carries it on (catalog legacy_ids)
--   * private.v2_sp_pool        a job tier's points (14 regular, 22 the wizard) and the veteran points (+3 / +5) that come
--                               when the NEXT advancement is taken; private.v2_tier_level the tiers' first and last levels
--   * private.v2_tree_config    the price switch (Roy's decision, TREE.md 5): mode 'points' (default: points REPLACE the
--                               drachma prices of core skills) or 'both' (points AND the old skill's drachma price), and
--                               the paid reset's fee (200 + 10 a level)
--   * private.v2_skill_learnt   a character's learnt v2 core skills (source learn / backfill / admin, points paid)
--   * private.v2_points         the points spent per character, job and tier (never negative: a check and the learn rule)
--   * private.v2_job_state      per character and job: the tier whose free reset was used, the resets made, the wizard's
--                               calling last seen (sworn at job 2 for good; from job 2 she learns only its nodes: PATH_LOCKED)
--   * learn_v2_skill(p_id, p_rev, p_skill)      a core node of her ACTIVE job: her tier there, her level, every
--                               prerequisite learnt, the points left in that tier (earned by level + veteran - spent), and in
--                               mode 'both' the drachmas. Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, NO_JOB, NOT_NODE,
--                               QUEST (a mobility move), TRIAL (an ultimate), JOB_NOT_ACTIVE, SKILL_KNOWN, TIER_LOW,
--                               LEVEL_LOW, PREREQ_MISSING, NO_POINTS, NO_DRACHMA
--   * respec_v2_skills(p_id, p_rev)              every node of her active job back: free once per advancement, else the
--                               fee from her purse. Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, NO_JOB, NOTHING_TO_RESET,
--                               NO_DRACHMA
--   * v2_tree_state(p_id, p_rev)                 what the server holds (the page adopts it): {learnt, spent, free}
--   Each answers private.job_view(row) || {v2: state} (+ fee, drachma), the shape the page's onlineStats.call takes.
--   * the backfill (once per run, idempotent): every old skill in private.job_skill_learnt whose v2 node is a core node of
--     a job the character holds is learnt as 'backfill', in tier and level order, while the SAME rules allow it (tier,
--     level, prerequisites, points). What does not fit is listed in private.v2_backfill_skipped (with its old fee) for Roy:
--     nothing is deleted, and the old row stays.
-- The page works before this runs: it learns on the device and queues the learns (js/skillsv2/treeview.js), then sends them
-- here once learn_v2_skill exists.
-- =====================================================================================================================

create table if not exists private.v2_skill_cost (
  skill_id text primary key,
  job      text not null check (job in ('warrior', 'archer', 'rogue', 'mage')),
  tier     int not null check (tier between 1 and 5),
  path     text check (path is null or path in ('damage', 'support')),
  slot     text not null check (slot in ('core', 'mob', 'ult')),
  lvl      int not null check (lvl between 1 and 300),
  sp       int not null check (sp >= 0),
  prereq   text[] not null default '{}',
  legacy   text[] not null default '{}'
);
create table if not exists private.v2_legacy_map (legacy_id text primary key, skill_id text not null);
create table if not exists private.v2_sp_pool (job text primary key, pool int not null check (pool > 0), veteran int not null check (veteran >= 0));
create table if not exists private.v2_tier_level (tier int primary key check (tier between 1 and 5), first int not null, last int not null check (last > first));
create table if not exists private.v2_tree_config (key text primary key, value jsonb not null);
create table if not exists private.v2_skill_learnt (
  character_id uuid not null references public.characters (id) on delete cascade,
  skill_id     text not null,
  job          text not null,
  tier         int not null,
  sp           int not null check (sp >= 0),
  source       text not null check (source in ('learn', 'backfill', 'admin')),
  fee          bigint not null default 0 check (fee >= 0),
  at           timestamptz not null default now(),
  primary key (character_id, skill_id)
);
create table if not exists private.v2_points (
  character_id uuid not null references public.characters (id) on delete cascade,
  job          text not null,
  tier         int not null check (tier between 1 and 5),
  spent        int not null default 0 check (spent >= 0),
  primary key (character_id, job, tier)
);
create table if not exists private.v2_job_state (
  character_id uuid not null references public.characters (id) on delete cascade,
  job          text not null,
  free_tier    int not null default 0,
  respecs      int not null default 0,
  oath         text,
  primary key (character_id, job)
);
create table if not exists private.v2_backfill_skipped (
  character_id uuid not null references public.characters (id) on delete cascade,
  legacy_id    text not null,
  skill_id     text not null,
  reason       text not null,
  fee          bigint not null default 0,
  at           timestamptz not null default now(),
  primary key (character_id, legacy_id)
);
do $$ declare t text; begin
  foreach t in array array['v2_skill_cost', 'v2_legacy_map', 'v2_sp_pool', 'v2_tier_level', 'v2_tree_config', 'v2_skill_learnt', 'v2_points', 'v2_job_state', 'v2_backfill_skipped'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public, anon, authenticated', t);
  end loop;
end $$;
insert into private.v2_tree_config (key, value) values ('tree', '{"mode": "points", "respec_base": 200, "respec_per_level": 10}')
  on conflict (key) do nothing; -- (Roy's switch: update private.v2_tree_config set value = value || '{"mode":"both"}' where key = 'tree')

-- ---------------------------------------------------------------------------------------------------------------------
-- GENERATED from js/skillsv2/catalog.js by js/skillsv2/tree.js sqlCostBlock() -- do not edit by hand
-- (node tests/skillsv2_sql.mjs --regen rewrites it; the test fails when it is stale)
-- BEGIN GENERATED
insert into private.v2_skill_cost (skill_id, job, tier, path, slot, lvl, sp, prereq, legacy) values
  ('war1_thrust', 'warrior', 1, null, 'core', 10, 1, '{}'::text[], array['pierce']::text[]),
  ('war1_arc', 'warrior', 1, null, 'core', 10, 1, '{}'::text[], array['bluearc']::text[]),
  ('war1_bash', 'warrior', 1, null, 'core', 13, 2, array['war1_thrust']::text[], array['war_shield_bash']::text[]),
  ('war1_leap', 'warrior', 1, null, 'core', 16, 2, array['war1_arc']::text[], array['leap']::text[]),
  ('war1_quake', 'warrior', 1, null, 'core', 20, 2, array['war1_arc']::text[], array['quake']::text[]),
  ('war1_stoneskin', 'warrior', 1, null, 'core', 24, 3, array['war1_bash']::text[], array['stoneskin']::text[]),
  ('war1_challenge', 'warrior', 1, null, 'core', 28, 3, array['war1_quake']::text[], array['war_challenge']::text[]),
  ('war1_riposte', 'warrior', 1, null, 'core', 33, 3, array['war1_bash']::text[], array['riposte']::text[]),
  ('war1_mob', 'warrior', 1, null, 'mob', 40, 0, '{}'::text[], array['war_ajax_rush']::text[]),
  ('war2_combo', 'warrior', 2, null, 'core', 40, 1, '{}'::text[], array['crescent']::text[]),
  ('war2_cleave', 'warrior', 2, null, 'core', 40, 1, '{}'::text[], array['cleave']::text[]),
  ('war2_spear', 'warrior', 2, null, 'core', 45, 2, array['war2_combo']::text[], array['impale']::text[]),
  ('war2_earthsplit', 'warrior', 2, null, 'core', 50, 2, array['war2_cleave']::text[], array['earthsplit']::text[]),
  ('war2_breaker', 'warrior', 2, null, 'core', 56, 2, array['war2_spear']::text[], array['skill_007']::text[]),
  ('war2_myrmidons', 'warrior', 2, null, 'core', 62, 3, array['war2_earthsplit']::text[], array['myrmidons']::text[]),
  ('war2_phalanx', 'warrior', 2, null, 'core', 68, 3, array['war2_combo']::text[], array['phalanx']::text[]),
  ('war2_warcry', 'warrior', 2, null, 'core', 74, 3, array['war2_cleave']::text[], array['warcry']::text[]),
  ('war2_ult', 'warrior', 2, null, 'ult', 50, 0, '{}'::text[], array['skill_085']::text[]),
  ('war2_mob', 'warrior', 2, null, 'mob', 60, 0, '{}'::text[], '{}'::text[]),
  ('war3_minotaur', 'warrior', 3, null, 'core', 80, 1, '{}'::text[], array['skill_032']::text[]),
  ('war3_harvest', 'warrior', 3, null, 'core', 80, 1, '{}'::text[], array['harvest']::text[]),
  ('war3_verdict', 'warrior', 3, null, 'core', 88, 2, array['war3_minotaur']::text[], array['titanedge']::text[]),
  ('war3_athena', 'warrior', 3, null, 'core', 96, 2, array['war3_harvest']::text[], array['athena']::text[]),
  ('war3_colossus', 'warrior', 3, null, 'core', 105, 2, array['war3_athena']::text[], array['colossus']::text[]),
  ('war3_marathon', 'warrior', 3, null, 'core', 115, 3, array['war3_harvest']::text[], array['war_marathon_spirits']::text[]),
  ('war3_iron', 'warrior', 3, null, 'core', 125, 3, array['war3_verdict']::text[], array['skill_028']::text[]),
  ('war3_command', 'warrior', 3, null, 'core', 136, 3, array['war3_verdict']::text[], '{}'::text[]),
  ('war3_ult', 'warrior', 3, null, 'ult', 95, 0, '{}'::text[], array['skill_088']::text[]),
  ('war3_mob', 'warrior', 3, null, 'mob', 110, 0, '{}'::text[], '{}'::text[]),
  ('war4_uppercut', 'warrior', 4, null, 'core', 150, 1, '{}'::text[], array['skill_038']::text[]),
  ('war4_earthshaker', 'warrior', 4, null, 'core', 150, 1, '{}'::text[], array['skill_043']::text[]),
  ('war4_cleaver', 'warrior', 4, null, 'core', 155, 2, array['war4_uppercut']::text[], array['skill_067']::text[]),
  ('war4_chain', 'warrior', 4, null, 'core', 161, 2, array['war4_earthshaker']::text[], array['skill_061']::text[]),
  ('war4_reprisal', 'warrior', 4, null, 'core', 168, 2, array['war4_cleaver']::text[], array['skill_081']::text[]),
  ('war4_crescent', 'warrior', 4, null, 'core', 175, 3, array['war4_chain']::text[], '{}'::text[]),
  ('war4_guard', 'warrior', 4, null, 'core', 183, 3, array['war4_uppercut']::text[], array['skill_036']::text[]),
  ('war4_blood', 'warrior', 4, null, 'core', 191, 3, array['war4_earthshaker']::text[], array['skill_053']::text[]),
  ('war4_ult', 'warrior', 4, null, 'ult', 160, 0, '{}'::text[], array['skill_091']::text[]),
  ('war4_mob', 'warrior', 4, null, 'mob', 170, 0, '{}'::text[], '{}'::text[]),
  ('war5_club', 'warrior', 5, null, 'core', 200, 1, '{}'::text[], array['war_heracles_club']::text[]),
  ('war5_hydra', 'warrior', 5, null, 'core', 200, 1, '{}'::text[], array['war_hydra_cleave']::text[]),
  ('war5_grapple', 'warrior', 5, null, 'core', 212, 2, array['war5_hydra']::text[], '{}'::text[]),
  ('war5_pillar', 'warrior', 5, null, 'core', 226, 2, array['war5_club']::text[], array['skill_055']::text[]),
  ('war5_spears', 'warrior', 5, null, 'core', 242, 2, array['war5_grapple']::text[], array['skill_049']::text[]),
  ('war5_ladon', 'warrior', 5, null, 'core', 258, 3, array['war5_pillar']::text[], array['skill_066']::text[]),
  ('war5_hide', 'warrior', 5, null, 'core', 274, 3, array['war5_club']::text[], array['war_nemean_hide']::text[]),
  ('war5_rally', 'warrior', 5, null, 'core', 290, 3, array['war5_hydra']::text[], array['war_heroes_rally']::text[]),
  ('war5_ult', 'warrior', 5, null, 'ult', 230, 0, '{}'::text[], array['war_twelve_labours']::text[]),
  ('war5_mob', 'warrior', 5, null, 'mob', 240, 0, '{}'::text[], '{}'::text[]),
  ('rog1_bite', 'rogue', 1, null, 'core', 10, 1, '{}'::text[], array['fangs']::text[]),
  ('rog1_backstab', 'rogue', 1, null, 'core', 10, 1, '{}'::text[], array['rog_backstab']::text[]),
  ('rog1_lunge', 'rogue', 1, null, 'core', 13, 2, array['rog1_backstab']::text[], array['skill_005']::text[]),
  ('rog1_flurry', 'rogue', 1, null, 'core', 16, 2, array['rog1_bite']::text[], array['flurry']::text[]),
  ('rog1_venom', 'rogue', 1, null, 'core', 20, 2, array['rog1_bite']::text[], array['venom']::text[]),
  ('rog1_fog', 'rogue', 1, null, 'core', 24, 3, array['rog1_lunge']::text[], array['fog']::text[]),
  ('rog1_slip', 'rogue', 1, null, 'core', 28, 3, array['rog1_lunge']::text[], '{}'::text[]),
  ('rog1_cutpurse', 'rogue', 1, null, 'core', 33, 3, array['rog1_flurry']::text[], array['rog_cutpurse']::text[]),
  ('rog1_mob', 'rogue', 1, null, 'mob', 40, 0, '{}'::text[], array['rog_echidna_slide']::text[]),
  ('rog2_step', 'rogue', 2, null, 'core', 40, 1, '{}'::text[], array['blink']::text[]),
  ('rog2_brand', 'rogue', 2, null, 'core', 40, 1, '{}'::text[], array['skill_004']::text[]),
  ('rog2_shuttle', 'rogue', 2, null, 'core', 45, 2, array['rog2_step']::text[], array['shuttle']::text[]),
  ('rog2_hamstring', 'rogue', 2, null, 'core', 50, 2, array['rog2_brand']::text[], array['rog_hamstring']::text[]),
  ('rog2_rupture', 'rogue', 2, null, 'core', 56, 2, array['rog2_brand']::text[], array['skill_024']::text[]),
  ('rog2_cuts', 'rogue', 2, null, 'core', 62, 3, array['rog2_shuttle']::text[], array['thousand']::text[]),
  ('rog2_veil', 'rogue', 2, null, 'core', 68, 3, array['rog2_step']::text[], array['veil']::text[]),
  ('rog2_coat', 'rogue', 2, null, 'core', 74, 3, array['rog2_hamstring']::text[], '{}'::text[]),
  ('rog2_ult', 'rogue', 2, null, 'ult', 50, 0, '{}'::text[], array['rog_hermes_heist']::text[]),
  ('rog2_mob', 'rogue', 2, null, 'mob', 60, 0, '{}'::text[], '{}'::text[]),
  ('rog3_seal', 'rogue', 3, null, 'core', 80, 1, '{}'::text[], array['skill_034']::text[]),
  ('rog3_chimera', 'rogue', 3, null, 'core', 80, 1, '{}'::text[], array['skill_047']::text[]),
  ('rog3_ambush', 'rogue', 3, null, 'core', 88, 2, array['rog3_seal']::text[], '{}'::text[]),
  ('rog3_rake', 'rogue', 3, null, 'core', 96, 2, array['rog3_chimera']::text[], array['skill_042']::text[]),
  ('rog3_verdict', 'rogue', 3, null, 'core', 105, 2, array['rog3_ambush']::text[], '{}'::text[]),
  ('rog3_hydra', 'rogue', 3, null, 'core', 115, 3, array['rog3_chimera']::text[], array['hydra']::text[]),
  ('rog3_snare', 'rogue', 3, null, 'core', 125, 3, array['rog3_seal']::text[], '{}'::text[]),
  ('rog3_cloak', 'rogue', 3, null, 'core', 136, 3, array['rog3_verdict']::text[], array['rog_night_cloak']::text[]),
  ('rog3_ult', 'rogue', 3, null, 'ult', 95, 0, '{}'::text[], array['rog_night_of_nyx']::text[]),
  ('rog3_mob', 'rogue', 3, null, 'mob', 110, 0, '{}'::text[], '{}'::text[]),
  ('rog4_strike', 'rogue', 4, null, 'core', 150, 1, '{}'::text[], array['rog_erebus_strike']::text[]),
  ('rog4_wraith', 'rogue', 4, null, 'core', 150, 1, array['rog4_strike']::text[], array['skill_046']::text[]),
  ('rog4_triple', 'rogue', 4, null, 'core', 155, 2, '{}'::text[], array['skill_057']::text[]),
  ('rog4_basilisk', 'rogue', 4, null, 'core', 161, 2, array['rog4_triple']::text[], array['skill_078']::text[]),
  ('rog4_sever', 'rogue', 4, null, 'core', 168, 2, array['rog4_wraith']::text[], array['skill_058']::text[]),
  ('rog4_garden', 'rogue', 4, null, 'core', 175, 3, array['rog4_triple']::text[], array['skill_064']::text[]),
  ('rog4_double', 'rogue', 4, null, 'core', 183, 3, array['rog4_strike']::text[], array['skill_022']::text[]),
  ('rog4_smoke', 'rogue', 4, null, 'core', 191, 3, array['rog4_garden']::text[], array['rog_smoke_screen']::text[]),
  ('rog4_ult', 'rogue', 4, null, 'ult', 160, 0, '{}'::text[], array['skill_092']::text[]),
  ('rog4_mob', 'rogue', 4, null, 'mob', 170, 0, '{}'::text[], '{}'::text[]),
  ('rog5_caduceus', 'rogue', 5, null, 'core', 200, 1, '{}'::text[], array['rog_caduceus_cut']::text[]),
  ('rog5_coup', 'rogue', 5, null, 'core', 200, 1, '{}'::text[], array['rog_coup_de_grace']::text[]),
  ('rog5_lethe', 'rogue', 5, null, 'core', 212, 2, array['rog5_caduceus']::text[], array['rog_lethe_poison']::text[]),
  ('rog5_barrage', 'rogue', 5, null, 'core', 226, 2, array['rog5_coup']::text[], '{}'::text[]),
  ('rog5_theft', 'rogue', 5, null, 'core', 242, 2, array['rog5_coup']::text[], array['rog_theft_from_gods']::text[]),
  ('rog5_storm', 'rogue', 5, null, 'core', 258, 3, array['rog5_lethe']::text[], array['rog_storm_of_blades']::text[]),
  ('rog5_dilation', 'rogue', 5, null, 'core', 274, 3, array['rog5_caduceus']::text[], array['skill_045']::text[]),
  ('rog5_hermes', 'rogue', 5, null, 'core', 290, 3, array['rog5_barrage']::text[], array['rog_shadows_of_hermes']::text[]),
  ('rog5_ult', 'rogue', 5, null, 'ult', 230, 0, '{}'::text[], array['skill_095']::text[]),
  ('rog5_mob', 'rogue', 5, null, 'mob', 240, 0, '{}'::text[], '{}'::text[]),
  ('arc1_double', 'archer', 1, null, 'core', 10, 1, '{}'::text[], array['arc_double_shot']::text[]),
  ('arc1_ricochet', 'archer', 1, null, 'core', 10, 1, '{}'::text[], array['arc_piercing_arrow']::text[]),
  ('arc1_mark', 'archer', 1, null, 'core', 13, 2, array['arc1_double']::text[], array['arc_hunters_mark']::text[]),
  ('arc1_snare', 'archer', 1, null, 'core', 16, 2, array['arc1_ricochet']::text[], array['arc_snare_arrow']::text[]),
  ('arc1_broadhead', 'archer', 1, null, 'core', 20, 2, array['arc1_mark']::text[], '{}'::text[]),
  ('arc1_backstep', 'archer', 1, null, 'core', 24, 3, array['arc1_snare']::text[], array['arc_backstep_shot']::text[]),
  ('arc1_heartseeker', 'archer', 1, null, 'core', 28, 3, array['arc1_broadhead']::text[], '{}'::text[]),
  ('arc1_ember', 'archer', 1, null, 'core', 33, 3, array['arc1_ricochet']::text[], array['arc_ember_arrows']::text[]),
  ('arc1_mob', 'archer', 1, null, 'mob', 40, 0, '{}'::text[], array['arc_hind_tether']::text[]),
  ('arc2_power', 'archer', 2, null, 'core', 40, 1, '{}'::text[], array['arc_power_shot']::text[]),
  ('arc2_rain', 'archer', 2, null, 'core', 40, 1, '{}'::text[], array['spearrain']::text[]),
  ('arc2_parthian', 'archer', 2, null, 'core', 45, 2, array['arc2_power']::text[], '{}'::text[]),
  ('arc2_rapid', 'archer', 2, null, 'core', 50, 2, array['arc2_power']::text[], '{}'::text[]),
  ('arc2_pin', 'archer', 2, null, 'core', 56, 2, array['arc2_rain']::text[], array['arc_pinning_volley']::text[]),
  ('arc2_piercer', 'archer', 2, null, 'core', 62, 3, array['arc2_parthian']::text[], '{}'::text[]),
  ('arc2_steady', 'archer', 2, null, 'core', 68, 3, array['arc2_rapid']::text[], array['skill_006']::text[]),
  ('arc2_caltrops', 'archer', 2, null, 'core', 74, 3, array['arc2_pin']::text[], array['arc_caltrops']::text[]),
  ('arc2_ult', 'archer', 2, null, 'ult', 50, 0, '{}'::text[], array['arc_moonvolley']::text[]),
  ('arc2_mob', 'archer', 2, null, 'mob', 60, 0, '{}'::text[], '{}'::text[]),
  ('arc3_homing', 'archer', 3, null, 'core', 80, 1, '{}'::text[], array['skill_018']::text[]),
  ('arc3_tempest', 'archer', 3, null, 'core', 80, 1, '{}'::text[], array['storm']::text[]),
  ('arc3_sandglass', 'archer', 3, null, 'core', 88, 2, array['arc3_homing']::text[], array['skill_020']::text[]),
  ('arc3_hound', 'archer', 3, null, 'core', 96, 2, array['arc3_tempest']::text[], array['arc_artemis_hound']::text[]),
  ('arc3_weak', 'archer', 3, null, 'core', 105, 2, array['arc3_sandglass']::text[], '{}'::text[]),
  ('arc3_crescent', 'archer', 3, null, 'core', 115, 3, array['arc3_weak']::text[], '{}'::text[]),
  ('arc3_net', 'archer', 3, null, 'core', 125, 3, array['arc3_tempest']::text[], array['arc_golden_net']::text[]),
  ('arc3_trap', 'archer', 3, null, 'core', 136, 3, array['arc3_hound']::text[], array['skill_080']::text[]),
  ('arc3_ult', 'archer', 3, null, 'ult', 95, 0, '{}'::text[], array['skill_089']::text[]),
  ('arc3_mob', 'archer', 3, null, 'mob', 110, 0, '{}'::text[], '{}'::text[]),
  ('arc4_ray', 'archer', 4, null, 'core', 150, 1, '{}'::text[], array['skill_035']::text[]),
  ('arc4_lightning', 'archer', 4, null, 'core', 150, 1, '{}'::text[], array['skill_013']::text[]),
  ('arc4_rift', 'archer', 4, null, 'core', 155, 2, array['arc4_lightning']::text[], array['skill_044']::text[]),
  ('arc4_sunvolley', 'archer', 4, null, 'core', 161, 2, array['arc4_ray']::text[], array['arc_sun_volley']::text[]),
  ('arc4_brand', 'archer', 4, null, 'core', 168, 2, array['arc4_rift']::text[], '{}'::text[]),
  ('arc4_plague', 'archer', 4, null, 'core', 175, 3, array['arc4_rift']::text[], array['arc_plague_arrows']::text[]),
  ('arc4_laurel', 'archer', 4, null, 'core', 183, 3, array['arc4_sunvolley']::text[], array['arc_laurel_wreath']::text[]),
  ('arc4_sunflare', 'archer', 4, null, 'core', 191, 3, array['arc4_brand']::text[], '{}'::text[]),
  ('arc4_ult', 'archer', 4, null, 'ult', 160, 0, '{}'::text[], array['arc_orions_hunt']::text[]),
  ('arc4_mob', 'archer', 4, null, 'mob', 170, 0, '{}'::text[], array['skill_039']::text[]),
  ('arc5_pleiades', 'archer', 5, null, 'core', 200, 1, '{}'::text[], array['arc_pleiades']::text[]),
  ('arc5_constellation', 'archer', 5, null, 'core', 200, 1, '{}'::text[], array['skill_068']::text[]),
  ('arc5_sirius', 'archer', 5, null, 'core', 212, 2, array['arc5_pleiades']::text[], array['arc_sirius_strike']::text[]),
  ('arc5_clockwork', 'archer', 5, null, 'core', 226, 2, array['arc5_constellation']::text[], array['skill_083']::text[]),
  ('arc5_meteor', 'archer', 5, null, 'core', 242, 2, array['arc5_clockwork']::text[], '{}'::text[]),
  ('arc5_primordial', 'archer', 5, null, 'core', 258, 3, array['arc5_sirius']::text[], array['skill_072']::text[]),
  ('arc5_starmark', 'archer', 5, null, 'core', 274, 3, array['arc5_constellation']::text[], array['arc_star_mark']::text[]),
  ('arc5_icarus', 'archer', 5, null, 'core', 290, 3, array['arc5_pleiades']::text[], array['skill_056']::text[]),
  ('arc5_ult', 'archer', 5, null, 'ult', 230, 0, '{}'::text[], array['arc_twins_hunt']::text[]),
  ('arc5_mob', 'archer', 5, null, 'mob', 240, 0, '{}'::text[], array['skill_062']::text[]),
  ('wiz1_needle', 'mage', 1, 'damage', 'core', 10, 1, '{}'::text[], array['skill_002']::text[]),
  ('wiz1_shards', 'mage', 1, 'damage', 'core', 12, 2, array['wiz1_needle']::text[], array['skill_008']::text[]),
  ('wiz1_fireball', 'mage', 1, 'damage', 'core', 15, 2, array['wiz1_needle']::text[], array['fireball']::text[]),
  ('wiz1_static', 'mage', 1, 'damage', 'core', 19, 2, array['wiz1_shards']::text[], array['mag_static_bolt']::text[]),
  ('wiz1_spike', 'mage', 1, 'damage', 'core', 24, 3, array['wiz1_fireball']::text[], '{}'::text[]),
  ('wiz1_cascade', 'mage', 1, 'damage', 'core', 29, 3, array['wiz1_static']::text[], array['skill_073']::text[]),
  ('wiz1_nova', 'mage', 1, 'damage', 'core', 34, 3, array['wiz1_spike']::text[], '{}'::text[]),
  ('wiz1_heal', 'mage', 1, 'support', 'core', 10, 1, '{}'::text[], array['heal']::text[]),
  ('wiz1_ward', 'mage', 1, 'support', 'core', 12, 2, array['wiz1_heal']::text[], array['mag_mana_ward']::text[]),
  ('wiz1_renew', 'mage', 1, 'support', 'core', 15, 2, array['wiz1_heal']::text[], '{}'::text[]),
  ('wiz1_athena', 'mage', 1, 'support', 'core', 19, 2, array['wiz1_renew']::text[], '{}'::text[]),
  ('wiz1_cleanse', 'mage', 1, 'support', 'core', 24, 3, array['wiz1_ward']::text[], '{}'::text[]),
  ('wiz1_aegis', 'mage', 1, 'support', 'core', 29, 3, array['wiz1_athena']::text[], '{}'::text[]),
  ('wiz1_lantern', 'mage', 1, 'support', 'core', 34, 3, array['wiz1_cleanse']::text[], '{}'::text[]),
  ('wiz1_mob', 'mage', 1, null, 'mob', 40, 0, '{}'::text[], array['mag_blink']::text[]),
  ('wiz2_prism', 'mage', 2, 'damage', 'core', 40, 1, '{}'::text[], '{}'::text[]),
  ('wiz2_blizzard', 'mage', 2, 'damage', 'core', 44, 2, array['wiz2_prism']::text[], array['blizzard']::text[]),
  ('wiz2_meteor', 'mage', 2, 'damage', 'core', 49, 2, array['wiz2_prism']::text[], array['meteor']::text[]),
  ('wiz2_lightning', 'mage', 2, 'damage', 'core', 55, 2, array['wiz2_blizzard']::text[], array['thunder']::text[]),
  ('wiz2_ring', 'mage', 2, 'damage', 'core', 61, 3, array['wiz2_meteor']::text[], array['iceprison']::text[]),
  ('wiz2_chimera', 'mage', 2, 'damage', 'core', 67, 3, array['wiz2_lightning']::text[], array['chimaera']::text[]),
  ('wiz2_comet', 'mage', 2, 'damage', 'core', 74, 3, array['wiz2_ring']::text[], array['skill_026']::text[]),
  ('wiz2_touch', 'mage', 2, 'support', 'core', 40, 1, '{}'::text[], array['heal_asclepius_touch']::text[]),
  ('wiz2_aegis', 'mage', 2, 'support', 'core', 44, 2, array['wiz2_touch']::text[], array['heal_aegis']::text[]),
  ('wiz2_coil', 'mage', 2, 'support', 'core', 49, 2, array['wiz2_touch']::text[], '{}'::text[]),
  ('wiz2_prophecy', 'mage', 2, 'support', 'core', 55, 2, array['wiz2_aegis']::text[], array['prophecy']::text[]),
  ('wiz2_dome', 'mage', 2, 'support', 'core', 61, 3, array['wiz2_coil']::text[], array['sunshield']::text[]),
  ('wiz2_sandals', 'mage', 2, 'support', 'core', 67, 3, array['wiz2_prophecy']::text[], array['heal_winged_sandals']::text[]),
  ('wiz2_dispel', 'mage', 2, 'support', 'core', 74, 3, array['wiz2_dome']::text[], array['mag_dispel']::text[]),
  ('wiz2_ult', 'mage', 2, null, 'ult', 50, 0, '{}'::text[], array['skill_086', 'hera']::text[]),
  ('wiz2_mob', 'mage', 2, null, 'mob', 60, 0, '{}'::text[], array['mag_iris_bridge']::text[]),
  ('wiz3_cage', 'mage', 3, 'damage', 'core', 80, 1, '{}'::text[], array['skill_031']::text[]),
  ('wiz3_tomb', 'mage', 3, 'damage', 'core', 88, 2, array['wiz3_cage']::text[], array['skill_029']::text[]),
  ('wiz3_anvil', 'mage', 3, 'damage', 'core', 97, 2, array['wiz3_cage']::text[], array['skill_019']::text[]),
  ('wiz3_siphon', 'mage', 3, 'damage', 'core', 107, 2, array['wiz3_tomb']::text[], array['skill_033']::text[]),
  ('wiz3_gravity', 'mage', 3, 'damage', 'core', 117, 3, array['wiz3_anvil']::text[], array['skill_060']::text[]),
  ('wiz3_familiar', 'mage', 3, 'damage', 'core', 127, 3, array['wiz3_siphon']::text[], '{}'::text[]),
  ('wiz3_overload', 'mage', 3, 'damage', 'core', 138, 3, array['wiz3_gravity']::text[], array['mag_elemental_overload']::text[]),
  ('wiz3_lance', 'mage', 3, 'support', 'core', 80, 1, '{}'::text[], array['heal_holy_lance']::text[]),
  ('wiz3_phoenix', 'mage', 3, 'support', 'core', 88, 2, array['wiz3_lance']::text[], array['phoenix', 'skill_069']::text[]),
  ('wiz3_gaia', 'mage', 3, 'support', 'core', 97, 2, array['wiz3_lance']::text[], array['skill_016']::text[]),
  ('wiz3_blood', 'mage', 3, 'support', 'core', 107, 2, array['wiz3_phoenix']::text[], array['skill_017']::text[]),
  ('wiz3_mantle', 'mage', 3, 'support', 'core', 117, 3, array['wiz3_gaia']::text[], array['skill_077']::text[]),
  ('wiz3_spring', 'mage', 3, 'support', 'core', 127, 3, array['wiz3_blood']::text[], array['heal_healing_spring']::text[]),
  ('wiz3_kronos', 'mage', 3, 'support', 'core', 138, 3, array['wiz3_mantle']::text[], array['kronos', 'skill_074']::text[]),
  ('wiz3_ult', 'mage', 3, null, 'ult', 95, 0, '{}'::text[], array['skill_087', 'heal_staff_of_asclepius']::text[]),
  ('wiz3_mob', 'mage', 3, null, 'mob', 110, 0, '{}'::text[], '{}'::text[]),
  ('wiz4_brand', 'mage', 4, 'damage', 'core', 150, 1, '{}'::text[], array['skill_041']::text[]),
  ('wiz4_frostfall', 'mage', 4, 'damage', 'core', 155, 2, array['wiz4_brand']::text[], array['skill_040']::text[]),
  ('wiz4_column', 'mage', 4, 'damage', 'core', 161, 2, array['wiz4_brand']::text[], array['skill_052']::text[]),
  ('wiz4_maw', 'mage', 4, 'damage', 'core', 168, 2, array['wiz4_frostfall']::text[], array['skill_076']::text[]),
  ('wiz4_rupture', 'mage', 4, 'damage', 'core', 175, 3, array['wiz4_column']::text[], array['skill_070']::text[]),
  ('wiz4_torches', 'mage', 4, 'damage', 'core', 183, 3, array['wiz4_maw']::text[], array['mag_hecate_torches']::text[]),
  ('wiz4_stasis', 'mage', 4, 'damage', 'core', 191, 3, array['wiz4_rupture']::text[], array['skill_051']::text[]),
  ('wiz4_paean', 'mage', 4, 'support', 'core', 150, 1, '{}'::text[], array['heal_paean']::text[]),
  ('wiz4_chariot', 'mage', 4, 'support', 'core', 155, 2, array['wiz4_paean']::text[], array['heal_helios_chariot']::text[]),
  ('wiz4_chronos', 'mage', 4, 'support', 'core', 161, 2, array['wiz4_paean']::text[], array['skill_065']::text[]),
  ('wiz4_muse', 'mage', 4, 'support', 'core', 168, 2, array['wiz4_chariot']::text[], array['heal_song_of_muse']::text[]),
  ('wiz4_breath', 'mage', 4, 'support', 'core', 175, 3, array['wiz4_chronos']::text[], array['heal_breath_of_asclepius']::text[]),
  ('wiz4_bulwark', 'mage', 4, 'support', 'core', 183, 3, array['wiz4_muse']::text[], array['skill_048']::text[]),
  ('wiz4_furnace', 'mage', 4, 'support', 'core', 191, 3, array['wiz4_breath']::text[], array['skill_063']::text[]),
  ('wiz4_ult', 'mage', 4, null, 'ult', 160, 0, '{}'::text[], array['mag_three_faces', 'heal_apollos_sunrise']::text[]),
  ('wiz4_mob', 'mage', 4, null, 'mob', 170, 0, '{}'::text[], '{}'::text[]),
  ('wiz5_flame', 'mage', 5, 'damage', 'core', 200, 1, '{}'::text[], array['mag_primordial_flame']::text[]),
  ('wiz5_zero', 'mage', 5, 'damage', 'core', 212, 2, array['wiz5_flame']::text[], array['mag_absolute_zero']::text[]),
  ('wiz5_zeus', 'mage', 5, 'damage', 'core', 226, 2, array['wiz5_flame']::text[], array['mag_zeus_judgment']::text[]),
  ('wiz5_rift', 'mage', 5, 'damage', 'core', 242, 2, array['wiz5_zero']::text[], array['mag_chaos_rift']::text[]),
  ('wiz5_convergence', 'mage', 5, 'damage', 'core', 258, 3, array['wiz5_zeus']::text[], array['mag_elemental_convergence']::text[]),
  ('wiz5_unmaking', 'mage', 5, 'damage', 'core', 274, 3, array['wiz5_rift']::text[], '{}'::text[]),
  ('wiz5_echo', 'mage', 5, 'damage', 'core', 290, 3, array['wiz5_convergence']::text[], array['mag_spell_echo']::text[]),
  ('wiz5_judgment', 'mage', 5, 'support', 'core', 200, 1, '{}'::text[], array['heal_light_of_judgment']::text[]),
  ('wiz5_panacea', 'mage', 5, 'support', 'core', 212, 2, array['wiz5_judgment']::text[], array['heal_panacea']::text[]),
  ('wiz5_flare', 'mage', 5, 'support', 'core', 226, 2, array['wiz5_judgment']::text[], array['heal_solar_flare']::text[]),
  ('wiz5_hebe', 'mage', 5, 'support', 'core', 242, 2, array['wiz5_panacea']::text[], array['heal_gift_of_hebe']::text[]),
  ('wiz5_aegis', 'mage', 5, 'support', 'core', 258, 3, array['wiz5_flare']::text[], array['heal_eternal_aegis']::text[]),
  ('wiz5_fields', 'mage', 5, 'support', 'core', 274, 3, array['wiz5_hebe']::text[], array['heal_elysian_fields']::text[]),
  ('wiz5_serpent', 'mage', 5, 'support', 'core', 290, 3, array['wiz5_aegis']::text[], '{}'::text[]),
  ('wiz5_ult', 'mage', 5, null, 'ult', 230, 0, '{}'::text[], array['skill_093', 'skill_094']::text[]),
  ('wiz5_mob', 'mage', 5, null, 'mob', 240, 0, '{}'::text[], '{}'::text[])
on conflict (skill_id) do update set job = excluded.job, tier = excluded.tier, path = excluded.path, slot = excluded.slot, lvl = excluded.lvl, sp = excluded.sp, prereq = excluded.prereq, legacy = excluded.legacy;
delete from private.v2_skill_cost where skill_id not in ('war1_thrust', 'war1_arc', 'war1_bash', 'war1_leap', 'war1_quake', 'war1_stoneskin', 'war1_challenge', 'war1_riposte', 'war1_mob', 'war2_combo', 'war2_cleave', 'war2_spear', 'war2_earthsplit', 'war2_breaker', 'war2_myrmidons', 'war2_phalanx', 'war2_warcry', 'war2_ult', 'war2_mob', 'war3_minotaur', 'war3_harvest', 'war3_verdict', 'war3_athena', 'war3_colossus', 'war3_marathon', 'war3_iron', 'war3_command', 'war3_ult', 'war3_mob', 'war4_uppercut', 'war4_earthshaker', 'war4_cleaver', 'war4_chain', 'war4_reprisal', 'war4_crescent', 'war4_guard', 'war4_blood', 'war4_ult', 'war4_mob', 'war5_club', 'war5_hydra', 'war5_grapple', 'war5_pillar', 'war5_spears', 'war5_ladon', 'war5_hide', 'war5_rally', 'war5_ult', 'war5_mob', 'rog1_bite', 'rog1_backstab', 'rog1_lunge', 'rog1_flurry', 'rog1_venom', 'rog1_fog', 'rog1_slip', 'rog1_cutpurse', 'rog1_mob', 'rog2_step', 'rog2_brand', 'rog2_shuttle', 'rog2_hamstring', 'rog2_rupture', 'rog2_cuts', 'rog2_veil', 'rog2_coat', 'rog2_ult', 'rog2_mob', 'rog3_seal', 'rog3_chimera', 'rog3_ambush', 'rog3_rake', 'rog3_verdict', 'rog3_hydra', 'rog3_snare', 'rog3_cloak', 'rog3_ult', 'rog3_mob', 'rog4_strike', 'rog4_wraith', 'rog4_triple', 'rog4_basilisk', 'rog4_sever', 'rog4_garden', 'rog4_double', 'rog4_smoke', 'rog4_ult', 'rog4_mob', 'rog5_caduceus', 'rog5_coup', 'rog5_lethe', 'rog5_barrage', 'rog5_theft', 'rog5_storm', 'rog5_dilation', 'rog5_hermes', 'rog5_ult', 'rog5_mob', 'arc1_double', 'arc1_ricochet', 'arc1_mark', 'arc1_snare', 'arc1_broadhead', 'arc1_backstep', 'arc1_heartseeker', 'arc1_ember', 'arc1_mob', 'arc2_power', 'arc2_rain', 'arc2_parthian', 'arc2_rapid', 'arc2_pin', 'arc2_piercer', 'arc2_steady', 'arc2_caltrops', 'arc2_ult', 'arc2_mob', 'arc3_homing', 'arc3_tempest', 'arc3_sandglass', 'arc3_hound', 'arc3_weak', 'arc3_crescent', 'arc3_net', 'arc3_trap', 'arc3_ult', 'arc3_mob', 'arc4_ray', 'arc4_lightning', 'arc4_rift', 'arc4_sunvolley', 'arc4_brand', 'arc4_plague', 'arc4_laurel', 'arc4_sunflare', 'arc4_ult', 'arc4_mob', 'arc5_pleiades', 'arc5_constellation', 'arc5_sirius', 'arc5_clockwork', 'arc5_meteor', 'arc5_primordial', 'arc5_starmark', 'arc5_icarus', 'arc5_ult', 'arc5_mob', 'wiz1_needle', 'wiz1_shards', 'wiz1_fireball', 'wiz1_static', 'wiz1_spike', 'wiz1_cascade', 'wiz1_nova', 'wiz1_heal', 'wiz1_ward', 'wiz1_renew', 'wiz1_athena', 'wiz1_cleanse', 'wiz1_aegis', 'wiz1_lantern', 'wiz1_mob', 'wiz2_prism', 'wiz2_blizzard', 'wiz2_meteor', 'wiz2_lightning', 'wiz2_ring', 'wiz2_chimera', 'wiz2_comet', 'wiz2_touch', 'wiz2_aegis', 'wiz2_coil', 'wiz2_prophecy', 'wiz2_dome', 'wiz2_sandals', 'wiz2_dispel', 'wiz2_ult', 'wiz2_mob', 'wiz3_cage', 'wiz3_tomb', 'wiz3_anvil', 'wiz3_siphon', 'wiz3_gravity', 'wiz3_familiar', 'wiz3_overload', 'wiz3_lance', 'wiz3_phoenix', 'wiz3_gaia', 'wiz3_blood', 'wiz3_mantle', 'wiz3_spring', 'wiz3_kronos', 'wiz3_ult', 'wiz3_mob', 'wiz4_brand', 'wiz4_frostfall', 'wiz4_column', 'wiz4_maw', 'wiz4_rupture', 'wiz4_torches', 'wiz4_stasis', 'wiz4_paean', 'wiz4_chariot', 'wiz4_chronos', 'wiz4_muse', 'wiz4_breath', 'wiz4_bulwark', 'wiz4_furnace', 'wiz4_ult', 'wiz4_mob', 'wiz5_flame', 'wiz5_zero', 'wiz5_zeus', 'wiz5_rift', 'wiz5_convergence', 'wiz5_unmaking', 'wiz5_echo', 'wiz5_judgment', 'wiz5_panacea', 'wiz5_flare', 'wiz5_hebe', 'wiz5_aegis', 'wiz5_fields', 'wiz5_serpent', 'wiz5_ult', 'wiz5_mob');
insert into private.v2_legacy_map (legacy_id, skill_id) values
  ('pierce', 'war1_thrust'),
  ('bluearc', 'war1_arc'),
  ('war_shield_bash', 'war1_bash'),
  ('leap', 'war1_leap'),
  ('quake', 'war1_quake'),
  ('stoneskin', 'war1_stoneskin'),
  ('war_challenge', 'war1_challenge'),
  ('riposte', 'war1_riposte'),
  ('war_ajax_rush', 'war1_mob'),
  ('crescent', 'war2_combo'),
  ('cleave', 'war2_cleave'),
  ('impale', 'war2_spear'),
  ('earthsplit', 'war2_earthsplit'),
  ('skill_007', 'war2_breaker'),
  ('myrmidons', 'war2_myrmidons'),
  ('phalanx', 'war2_phalanx'),
  ('warcry', 'war2_warcry'),
  ('skill_085', 'war2_ult'),
  ('skill_032', 'war3_minotaur'),
  ('harvest', 'war3_harvest'),
  ('titanedge', 'war3_verdict'),
  ('athena', 'war3_athena'),
  ('colossus', 'war3_colossus'),
  ('war_marathon_spirits', 'war3_marathon'),
  ('skill_028', 'war3_iron'),
  ('skill_088', 'war3_ult'),
  ('skill_038', 'war4_uppercut'),
  ('skill_043', 'war4_earthshaker'),
  ('skill_067', 'war4_cleaver'),
  ('skill_061', 'war4_chain'),
  ('skill_081', 'war4_reprisal'),
  ('skill_036', 'war4_guard'),
  ('skill_053', 'war4_blood'),
  ('skill_091', 'war4_ult'),
  ('war_heracles_club', 'war5_club'),
  ('war_hydra_cleave', 'war5_hydra'),
  ('skill_055', 'war5_pillar'),
  ('skill_049', 'war5_spears'),
  ('skill_066', 'war5_ladon'),
  ('war_nemean_hide', 'war5_hide'),
  ('war_heroes_rally', 'war5_rally'),
  ('war_twelve_labours', 'war5_ult'),
  ('fangs', 'rog1_bite'),
  ('rog_backstab', 'rog1_backstab'),
  ('skill_005', 'rog1_lunge'),
  ('flurry', 'rog1_flurry'),
  ('venom', 'rog1_venom'),
  ('fog', 'rog1_fog'),
  ('rog_cutpurse', 'rog1_cutpurse'),
  ('rog_echidna_slide', 'rog1_mob'),
  ('blink', 'rog2_step'),
  ('skill_004', 'rog2_brand'),
  ('shuttle', 'rog2_shuttle'),
  ('rog_hamstring', 'rog2_hamstring'),
  ('skill_024', 'rog2_rupture'),
  ('thousand', 'rog2_cuts'),
  ('veil', 'rog2_veil'),
  ('rog_hermes_heist', 'rog2_ult'),
  ('skill_034', 'rog3_seal'),
  ('skill_047', 'rog3_chimera'),
  ('skill_042', 'rog3_rake'),
  ('hydra', 'rog3_hydra'),
  ('rog_night_cloak', 'rog3_cloak'),
  ('rog_night_of_nyx', 'rog3_ult'),
  ('rog_erebus_strike', 'rog4_strike'),
  ('skill_046', 'rog4_wraith'),
  ('skill_057', 'rog4_triple'),
  ('skill_078', 'rog4_basilisk'),
  ('skill_058', 'rog4_sever'),
  ('skill_064', 'rog4_garden'),
  ('skill_022', 'rog4_double'),
  ('rog_smoke_screen', 'rog4_smoke'),
  ('skill_092', 'rog4_ult'),
  ('rog_caduceus_cut', 'rog5_caduceus'),
  ('rog_coup_de_grace', 'rog5_coup'),
  ('rog_lethe_poison', 'rog5_lethe'),
  ('rog_theft_from_gods', 'rog5_theft'),
  ('rog_storm_of_blades', 'rog5_storm'),
  ('skill_045', 'rog5_dilation'),
  ('rog_shadows_of_hermes', 'rog5_hermes'),
  ('skill_095', 'rog5_ult'),
  ('arc_double_shot', 'arc1_double'),
  ('arc_piercing_arrow', 'arc1_ricochet'),
  ('arc_hunters_mark', 'arc1_mark'),
  ('arc_snare_arrow', 'arc1_snare'),
  ('arc_backstep_shot', 'arc1_backstep'),
  ('arc_ember_arrows', 'arc1_ember'),
  ('arc_hind_tether', 'arc1_mob'),
  ('arc_power_shot', 'arc2_power'),
  ('spearrain', 'arc2_rain'),
  ('arc_pinning_volley', 'arc2_pin'),
  ('skill_006', 'arc2_steady'),
  ('arc_caltrops', 'arc2_caltrops'),
  ('arc_moonvolley', 'arc2_ult'),
  ('skill_018', 'arc3_homing'),
  ('storm', 'arc3_tempest'),
  ('skill_020', 'arc3_sandglass'),
  ('arc_artemis_hound', 'arc3_hound'),
  ('arc_golden_net', 'arc3_net'),
  ('skill_080', 'arc3_trap'),
  ('skill_089', 'arc3_ult'),
  ('skill_035', 'arc4_ray'),
  ('skill_013', 'arc4_lightning'),
  ('skill_044', 'arc4_rift'),
  ('arc_sun_volley', 'arc4_sunvolley'),
  ('arc_plague_arrows', 'arc4_plague'),
  ('arc_laurel_wreath', 'arc4_laurel'),
  ('arc_orions_hunt', 'arc4_ult'),
  ('skill_039', 'arc4_mob'),
  ('arc_pleiades', 'arc5_pleiades'),
  ('skill_068', 'arc5_constellation'),
  ('arc_sirius_strike', 'arc5_sirius'),
  ('skill_083', 'arc5_clockwork'),
  ('skill_072', 'arc5_primordial'),
  ('arc_star_mark', 'arc5_starmark'),
  ('skill_056', 'arc5_icarus'),
  ('arc_twins_hunt', 'arc5_ult'),
  ('skill_062', 'arc5_mob'),
  ('skill_002', 'wiz1_needle'),
  ('skill_008', 'wiz1_shards'),
  ('fireball', 'wiz1_fireball'),
  ('mag_static_bolt', 'wiz1_static'),
  ('skill_073', 'wiz1_cascade'),
  ('heal', 'wiz1_heal'),
  ('mag_mana_ward', 'wiz1_ward'),
  ('mag_blink', 'wiz1_mob'),
  ('blizzard', 'wiz2_blizzard'),
  ('meteor', 'wiz2_meteor'),
  ('thunder', 'wiz2_lightning'),
  ('iceprison', 'wiz2_ring'),
  ('chimaera', 'wiz2_chimera'),
  ('skill_026', 'wiz2_comet'),
  ('heal_asclepius_touch', 'wiz2_touch'),
  ('heal_aegis', 'wiz2_aegis'),
  ('prophecy', 'wiz2_prophecy'),
  ('sunshield', 'wiz2_dome'),
  ('heal_winged_sandals', 'wiz2_sandals'),
  ('mag_dispel', 'wiz2_dispel'),
  ('skill_086', 'wiz2_ult'),
  ('hera', 'wiz2_ult'),
  ('mag_iris_bridge', 'wiz2_mob'),
  ('skill_031', 'wiz3_cage'),
  ('skill_029', 'wiz3_tomb'),
  ('skill_019', 'wiz3_anvil'),
  ('skill_033', 'wiz3_siphon'),
  ('skill_060', 'wiz3_gravity'),
  ('mag_elemental_overload', 'wiz3_overload'),
  ('heal_holy_lance', 'wiz3_lance'),
  ('phoenix', 'wiz3_phoenix'),
  ('skill_069', 'wiz3_phoenix'),
  ('skill_016', 'wiz3_gaia'),
  ('skill_017', 'wiz3_blood'),
  ('skill_077', 'wiz3_mantle'),
  ('heal_healing_spring', 'wiz3_spring'),
  ('kronos', 'wiz3_kronos'),
  ('skill_074', 'wiz3_kronos'),
  ('skill_087', 'wiz3_ult'),
  ('heal_staff_of_asclepius', 'wiz3_ult'),
  ('skill_041', 'wiz4_brand'),
  ('skill_040', 'wiz4_frostfall'),
  ('skill_052', 'wiz4_column'),
  ('skill_076', 'wiz4_maw'),
  ('skill_070', 'wiz4_rupture'),
  ('mag_hecate_torches', 'wiz4_torches'),
  ('skill_051', 'wiz4_stasis'),
  ('heal_paean', 'wiz4_paean'),
  ('heal_helios_chariot', 'wiz4_chariot'),
  ('skill_065', 'wiz4_chronos'),
  ('heal_song_of_muse', 'wiz4_muse'),
  ('heal_breath_of_asclepius', 'wiz4_breath'),
  ('skill_048', 'wiz4_bulwark'),
  ('skill_063', 'wiz4_furnace'),
  ('mag_three_faces', 'wiz4_ult'),
  ('heal_apollos_sunrise', 'wiz4_ult'),
  ('mag_primordial_flame', 'wiz5_flame'),
  ('mag_absolute_zero', 'wiz5_zero'),
  ('mag_zeus_judgment', 'wiz5_zeus'),
  ('mag_chaos_rift', 'wiz5_rift'),
  ('mag_elemental_convergence', 'wiz5_convergence'),
  ('mag_spell_echo', 'wiz5_echo'),
  ('heal_light_of_judgment', 'wiz5_judgment'),
  ('heal_panacea', 'wiz5_panacea'),
  ('heal_solar_flare', 'wiz5_flare'),
  ('heal_gift_of_hebe', 'wiz5_hebe'),
  ('heal_eternal_aegis', 'wiz5_aegis'),
  ('heal_elysian_fields', 'wiz5_fields'),
  ('skill_093', 'wiz5_ult'),
  ('skill_094', 'wiz5_ult')
on conflict (legacy_id) do update set skill_id = excluded.skill_id;
insert into private.v2_sp_pool (job, pool, veteran) values
  ('warrior', 14, 3),
  ('rogue', 14, 3),
  ('archer', 14, 3),
  ('mage', 22, 5)
on conflict (job) do update set pool = excluded.pool, veteran = excluded.veteran;
insert into private.v2_tier_level (tier, first, last) values (1, 10, 39), (2, 40, 79), (3, 80, 149), (4, 150, 199), (5, 200, 300)
on conflict (tier) do update set first = excluded.first, last = excluded.last;
-- END GENERATED
-- ---------------------------------------------------------------------------------------------------------------------

-- ---------------------------------------------------------------------------------------------------------------------
-- the points (js/skillsv2/tree.js spEarned / spAvail: the same integer arithmetic)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.v2_sp_earned(p_job text, p_tier int, p_level int) returns int
language sql stable set search_path = ''
as $$
  select case when p_level is null or p_level < t.first then 0
              else least(p.pool, 1 + ((p.pool - 1) * (least(p_level, t.last) - t.first)) / (t.last - t.first)) end
    from private.v2_sp_pool p, private.v2_tier_level t where p.job = p_job and t.tier = p_tier
$$;
revoke all on function private.v2_sp_earned(text, int, int) from public, anon, authenticated;

create or replace function private.v2_sp_avail(p_job text, p_tier int, p_hero_tier int, p_level int) returns int
language sql stable set search_path = ''
as $$
  select case when coalesce(p_hero_tier, 0) < p_tier then 0
              else coalesce(private.v2_sp_earned(p_job, p_tier, p_level), 0) + case when p_hero_tier > p_tier then (select veteran from private.v2_sp_pool where job = p_job) else 0 end end
$$;
revoke all on function private.v2_sp_avail(text, int, int, int) from public, anon, authenticated;

-- her standing in a job: its tier (null: she does not hold it, or it is archived) and its level (the row's when it is active)
create or replace function private.v2_job_tier(c public.characters, p_job text) returns int
language sql stable set search_path = ''
as $$
  select case when jsonb_typeof(c.jobs -> p_job) = 'object' and coalesce((c.jobs #>> array[p_job, 'archived'])::boolean, false) is not true
              then greatest(1, coalesce((c.jobs #>> array[p_job, 'tier'])::int, 1)) end
$$;
revoke all on function private.v2_job_tier(public.characters, text) from public, anon, authenticated;
create or replace function private.v2_job_level(c public.characters, p_job text) returns int
language sql stable set search_path = ''
as $$ select case when c.active_job = p_job then c.level else coalesce((c.jobs #>> array[p_job, 'level'])::int, 1) end $$;
revoke all on function private.v2_job_level(public.characters, text) from public, anon, authenticated;

-- what she holds, as the page reads it: {learnt: [ids], spent: {job: {tier: n}}, free: {class: tier}}
create or replace function private.v2_state(p_char uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'learnt', coalesce((select jsonb_agg(l.skill_id order by l.tier, l.skill_id) from private.v2_skill_learnt l where l.character_id = p_char), '[]'::jsonb),
    'spent', coalesce((select jsonb_object_agg(x.job, x.t) from (select p.job, jsonb_object_agg(p.tier::text, p.spent) t from private.v2_points p where p.character_id = p_char group by p.job) x), '{}'::jsonb),
    'free', coalesce((select jsonb_object_agg(case when s.job = 'mage' then 'wizard' else s.job end, s.free_tier) from private.v2_job_state s where s.character_id = p_char), '{}'::jsonb))
$$;
revoke all on function private.v2_state(uuid) from public, anon, authenticated;

-- the wizard's calling (characters.jobs.mage.path, sworn for good at the job-2 advancement, Roy 05.11): should it ever change
-- (an old page's priest), the nodes of the calling she left (job 2 and up) go, free; job 1's are both callings' and stay
create or replace function private.v2_oath_check(c public.characters) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare m text := case c.jobs #>> '{mage,path}' when 'hecate' then 'damage' when 'asclepius' then 'support' end; was text;
begin
  if m is null then return; end if;
  select s.oath into was from private.v2_job_state s where s.character_id = c.id and s.job = 'mage';
  if was is not null and was <> m then
    delete from private.v2_skill_learnt l where l.character_id = c.id and l.job = 'mage' and l.tier >= 2
      and exists (select 1 from private.v2_skill_cost k where k.skill_id = l.skill_id and k.path is distinct from m and k.slot = 'core');
    update private.v2_points p set spent = coalesce((select sum(l.sp) from private.v2_skill_learnt l where l.character_id = c.id and l.job = 'mage' and l.tier = p.tier), 0)
      where p.character_id = c.id and p.job = 'mage';
  end if;
  insert into private.v2_job_state (character_id, job, oath) values (c.id, 'mage', m)
    on conflict (character_id, job) do update set oath = excluded.oath;
end $$;
revoke all on function private.v2_oath_check(public.characters) from public, anon, authenticated;

-- may this character learn this node now? null = yes, else the code. p_any_job: the backfill (any job she holds); the RPC
-- asks for her ACTIVE job's nodes only
create or replace function private.v2_learn_problem(c public.characters, p_skill text, p_any_job boolean default false) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare k private.v2_skill_cost; t int; lv int; left_ int; price bigint;
begin
  select * into k from private.v2_skill_cost x where x.skill_id = p_skill;
  if not found then return 'NOT_NODE'; end if;
  if k.slot = 'mob' then return 'QUEST'; end if;
  if k.slot = 'ult' then return 'TRIAL'; end if;
  if c.active_job is null then return 'NO_JOB'; end if;
  if not p_any_job and k.job <> c.active_job then return 'JOB_NOT_ACTIVE'; end if;
  if exists (select 1 from private.v2_skill_learnt l where l.character_id = c.id and l.skill_id = p_skill) then return 'SKILL_KNOWN'; end if;
  t := private.v2_job_tier(c, k.job);
  if t is null then return 'JOB_NOT_ACTIVE'; end if;
  if t < k.tier then return 'TIER_LOW'; end if;
  -- the wizard's split (Roy 05.11): from job 2 only her own calling's nodes (js/skillsv2/catalog.js pathOpen)
  if k.job = 'mage' and k.slot = 'core' and k.tier >= 2 and k.path is distinct from
     (case c.jobs #>> '{mage,path}' when 'hecate' then 'damage' when 'asclepius' then 'support' end) then return 'PATH_LOCKED'; end if;
  lv := private.v2_job_level(c, k.job);
  if lv < k.lvl then return 'LEVEL_LOW'; end if;
  if exists (select 1 from unnest(k.prereq) p where not exists (select 1 from private.v2_skill_learnt l where l.character_id = c.id and l.skill_id = p)) then return 'PREREQ_MISSING'; end if;
  left_ := private.v2_sp_avail(k.job, k.tier, t, lv) - coalesce((select spent from private.v2_points p where p.character_id = c.id and p.job = k.job and p.tier = k.tier), 0);
  if left_ < k.sp then return 'NO_POINTS'; end if;
  if not p_any_job then -- (the backfill: her old skills were paid for already)
    price := private.v2_price(p_skill);
    if price > 0 and coalesce(c.drachma, 0) < price then return 'NO_DRACHMA'; end if;
  end if;
  return null;
end $$;

-- the drachma price a node adds in mode 'both' (its old skill's, private.job_skill_source); 0 in mode 'points'
create or replace function private.v2_price(p_skill text) returns bigint
language sql stable security definer set search_path = ''
as $$
  select case when coalesce((select value ->> 'mode' from private.v2_tree_config where key = 'tree'), 'points') = 'both'
              then coalesce((select s.price from private.v2_skill_cost k join private.job_skill_source s on s.skill_id = k.legacy[1] where k.skill_id = p_skill), 0)
              else 0 end
$$;
revoke all on function private.v2_price(text) from public, anon, authenticated;
revoke all on function private.v2_learn_problem(public.characters, text, boolean) from public, anon, authenticated;

-- record a learnt node (the caller has checked it)
create or replace function private.v2_record(c public.characters, p_skill text, p_source text, p_fee bigint) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare k private.v2_skill_cost;
begin
  select * into k from private.v2_skill_cost where skill_id = p_skill;
  insert into private.v2_skill_learnt (character_id, skill_id, job, tier, sp, source, fee) values (c.id, p_skill, k.job, k.tier, k.sp, p_source, p_fee);
  insert into private.v2_points (character_id, job, tier, spent) values (c.id, k.job, k.tier, k.sp)
    on conflict (character_id, job, tier) do update set spent = private.v2_points.spent + excluded.spent;
end $$;
revoke all on function private.v2_record(public.characters, text, text, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the calls
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.learn_v2_skill(p_id uuid, p_rev int, p_skill text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; bad text; price bigint;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  perform private.v2_oath_check(cur);
  bad := private.v2_learn_problem(cur, p_skill, false);
  if bad is not null then raise exception '%', bad using errcode = 'P0001'; end if;
  price := private.v2_price(p_skill);
  perform private.v2_record(cur, p_skill, 'learn', price);
  if price > 0 then update public.characters set drachma = drachma - price, updated_at = now() where id = p_id returning * into r;
  else r := cur; end if;
  return private.job_view(r) || jsonb_build_object('v2', private.v2_state(p_id), 'skill', p_skill, 'fee', price, 'drachma', r.drachma);
end $$;
revoke all on function public.learn_v2_skill(uuid, int, text) from public, anon, authenticated;
grant execute on function public.learn_v2_skill(uuid, int, text) to authenticated;

create or replace function public.respec_v2_skills(p_id uuid, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; j text; t int; st private.v2_job_state; free_ boolean; fee bigint := 0; cfg jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  j := cur.active_job; if j is null then raise exception 'NO_JOB' using errcode = 'P0001'; end if;
  perform private.v2_oath_check(cur);
  if not exists (select 1 from private.v2_skill_learnt l where l.character_id = p_id and l.job = j) then raise exception 'NOTHING_TO_RESET' using errcode = 'P0001'; end if;
  t := coalesce(private.v2_job_tier(cur, j), 1);
  insert into private.v2_job_state (character_id, job) values (p_id, j) on conflict (character_id, job) do nothing;
  select * into st from private.v2_job_state s where s.character_id = p_id and s.job = j for update;
  free_ := st.free_tier < t;
  if not free_ then
    select value into cfg from private.v2_tree_config where key = 'tree';
    fee := coalesce((cfg ->> 'respec_base')::bigint, 200) + coalesce((cfg ->> 'respec_per_level')::bigint, 10) * greatest(1, private.v2_job_level(cur, j));
    if coalesce(cur.drachma, 0) < fee then raise exception 'NO_DRACHMA' using errcode = 'P0001'; end if;
  end if;
  delete from private.v2_skill_learnt where character_id = p_id and job = j;
  delete from private.v2_points where character_id = p_id and job = j;
  update private.v2_job_state set free_tier = case when free_ then t else free_tier end, respecs = respecs + 1 where character_id = p_id and job = j;
  if fee > 0 then update public.characters set drachma = drachma - fee, updated_at = now() where id = p_id returning * into r; else r := cur; end if;
  return private.job_view(r) || jsonb_build_object('v2', private.v2_state(p_id), 'fee', fee, 'free', free_, 'drachma', r.drachma);
end $$;
revoke all on function public.respec_v2_skills(uuid, int) from public, anon, authenticated;
grant execute on function public.respec_v2_skills(uuid, int) to authenticated;

create or replace function public.v2_tree_state(p_id uuid, p_rev int default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.v2_oath_check(cur);
  return private.job_view(cur) || jsonb_build_object('v2', private.v2_state(p_id));
end $$;
revoke all on function public.v2_tree_state(uuid, int) from public, anon, authenticated;
grant execute on function public.v2_tree_state(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the backfill: the old skills she paid for, carried into the tree by the same rules (idempotent: a learnt node is skipped)
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare c public.characters; o record; bad text; pass int;
begin
  for c in select ch.* from public.characters ch where exists (select 1 from private.job_skill_learnt l where l.character_id = ch.id) loop
    for pass in 1..3 loop -- (a prerequisite learnt later in the same pass: three passes settle any chain of the catalog)
      for o in select l.skill_id legacy_id, l.fee, k.skill_id, k.tier, k.lvl
                 from private.job_skill_learnt l join private.v2_legacy_map m on m.legacy_id = l.skill_id join private.v2_skill_cost k on k.skill_id = m.skill_id
                where l.character_id = c.id and k.slot = 'core'
                order by k.tier, k.lvl, k.skill_id loop
        bad := private.v2_learn_problem(c, o.skill_id, true);
        if bad is null then
          perform private.v2_record(c, o.skill_id, 'backfill', 0);
          delete from private.v2_backfill_skipped where character_id = c.id and legacy_id = o.legacy_id;
        elsif bad <> 'SKILL_KNOWN' and pass = 3 then
          insert into private.v2_backfill_skipped (character_id, legacy_id, skill_id, reason, fee) values (c.id, o.legacy_id, o.skill_id, bad, o.fee)
            on conflict (character_id, legacy_id) do update set reason = excluded.reason, skill_id = excluded.skill_id, at = now();
        end if;
      end loop;
    end loop;
  end loop;
end $$;
