-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: two rules the browser kept until now, kept by the server too (Roy 29.10: quest items
-- and keys must be refused by the SERVER in a trade, not only blocked in the browser; the server must require the job
-- quest before a job advance, and charge the job-replacement price itself).
-- Runs after 20261105130000_exp_potion.sql. It can be run again (the table is refilled, the functions are replaced).
--
-- 1. TRADE (20261105120000_trade.sql). private.trade_norm, which every trade_confirm runs on both offers, now refuses an
--    entry that names an untradeable thing with TRADE_UNTRADEABLE (before: the creation outfits were TRADE_INVALID and
--    quest items were kept out by the browser only):
--      * every quest item and every key of the game (ITEMS of kind 'quest' or 'key': js/online/trade.js NO_KIND),
--      * the two creation outfits val_dress / battle_dress (the world load gives the chosen one back: a copy).
--    The list is private.trade_untradeable() below (and js/online/tradedev.js UNTRADEABLE, the tests' stand-in);
--    tests/server_checks.mjs ("lists") boots the online game and checks both are exactly the game's own items, so a new
--    quest item or key that is not added here fails that test. The id is refused whatever the entry's kind (i, w or g).
--    drachma (as an item) and lethe_water (the server's own count) stay TRADE_INVALID, as before. The treasure map
--    (kind 'map'), the starter weapons and every other item stay tradeable; a trade of drachmas only is allowed.
--
-- 2. JOBS (20261101120000_jobs_core.sql job_advance). The quests in front of an advance (spec 15) were the game's only;
--    now job_advance asks for the quest too (QUEST_NEEDED), after its own checks (level, stat, path, held jobs):
--      * the first oath of job J: the master's trial q_job_<war|arc|rog|mag>_1,
--      * the next tier T (2-5) of the active job: q_job_<war|arc|rog>_T, the mage's q_job_mag_T_<path> (tier 2: the path
--        asked for, p_path; tiers 3-5: the path she walks),
--      * the second oath of job J: the trial q_oath_J.
--    Where the server can see a quest: the character's saved world (characters.world -> quests: {act: {id: {s: the step
--    she is on}}, done: [ids]}, js/quests.js state()). The quest counts as passed when it is in `done`, or when she stands
--    on its last step (back to the master: every one of these quests ends with 'back', and the game swears her there, then
--    ends the quest: jobplaces.js firstDone / trialDone, warrior_quests.js, mage_quests.js). The last step of each quest
--    is in private.job_quest (made from the game's own quests; tests/server_checks.mjs checks them). The browser saves
--    its world right before it asks (js/online/jobs.js advance).
--    Why this signal: it is the only record of quest progress the server has. Quest EXP reaches report_progress as a
--    number with no quest id; claim_quest_lethe knows one quest only. The saved world is written by the browser (a forged
--    browser can write a quest as done), so this stops a direct call to the RPC, an old or broken page, and an advance
--    the game's own gates missed; it cannot prove the quest was played. A GM (profiles.is_admin) is not held to it
--    (as report_progress does not hold a GM to the EXP bucket); each such advance is written to private.admin_log.
--    The job-replacement price (500 + 20 x the level of the job that leaves, and one Water of Lethe) is ALREADY the
--    server's: replace_job takes both under the row's lock (20261102140000_jobs_t1.sql: NO_DRACHMA / NO_LETHE), as
--    switch_mage_path does (20261103150000_jobs_mage.sql). Nothing changes there; js/online/jobs.js only shows the price.
--
-- Errors (new): TRADE_UNTRADEABLE (trade_confirm), QUEST_NEEDED (job_advance).
-- tests/server_checks.mjs runs this file on a plain Postgres (after every earlier one) and checks both rules.
-- Paste it after 20261105130000_exp_potion.sql.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. TRADE: what never changes hands
-- ---------------------------------------------------------------------------------------------------------------------
-- (the game's quest items and keys, js/weapons.js, isle.js and the job quests' modules, and the two creation outfits;
-- tests/server_checks.mjs reads the list between the two marks below; sun_shard and star_shard, the archer's arrow
-- materials, are left out on purpose: Roy 29.10, they trade like any material)
create or replace function private.trade_untradeable() returns text[]
language sql immutable set search_path = ''
as $$ select array[
  -- untradeable:begin
  'achilles_spear', 'arcadian_hide', 'ares_bronze', 'ariadne_thread', 'battle_dress', 'boar_track', 'broken_statuette',
  'bronze_key', 'canned_meat', 'charon_obol', 'den_key', 'fate_thread', 'fishing_net', 'fleece_thread', 'garum_jar',
  'gaze_stone', 'gorgon_blood', 'great_feather', 'gryphon_egg', 'gryphon_nest', 'hades_cap', 'hecate_key', 'honey_jar',
  'hoplon_shard', 'key_memory', 'key_tide', 'key_wind', 'kirrha_herb', 'lost_amphora', 'lost_scroll', 'lyre_string',
  'mastic_resin', 'moly', 'moly_herb', 'muse_note', 'olive_branch', 'rain_ring', 'riddle_scroll', 'rose_oil',
  'sacred_lamp', 'sacred_snakeskin', 'scythian_gorytos', 'sealed_letter', 'shepherd_flute', 'spring_water',
  'val_dress', 'venom_sac', 'wine_skin'
  -- untradeable:end
]::text[] $$;
revoke all on function private.trade_untradeable() from public, anon, authenticated;

-- an offer, checked and put in its one shape (20261105120000_trade.sql), and now: an untradeable thing -> TRADE_UNTRADEABLE
create or replace function private.trade_norm(o jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare d numeric; e jsonb; arr jsonb; never text[] := private.trade_untradeable();
begin
  if o is null then o := '{}'::jsonb; end if;
  if jsonb_typeof(o) <> 'object' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if o ? 'd' and jsonb_typeof(o -> 'd') <> 'number' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  d := coalesce((o ->> 'd')::numeric, 0);
  if d < 0 or d > 1000000000000 or d <> floor(d) then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if o ? 'i' and jsonb_typeof(o -> 'i') <> 'array' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(o -> 'i', '[]'::jsonb)) > 12 then raise exception 'TRADE_TOO_MANY' using errcode = 'P0001'; end if;
  for e in select value from jsonb_array_elements(coalesce(o -> 'i', '[]'::jsonb)) loop
    if jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 3 or jsonb_typeof(e -> 0) <> 'string' or jsonb_typeof(e -> 1) <> 'string'
       or jsonb_typeof(e -> 2) <> 'number' or (e ->> 0) not in ('i', 'w', 'g') or (e ->> 1) !~ '^[A-Za-z0-9_@.:-]{1,80}$'
       or (e ->> 2)::numeric <> floor((e ->> 2)::numeric) or (e ->> 2)::numeric < 1 or (e ->> 2)::numeric > 9999
       or (e ->> 1) in ('drachma', 'lethe_water') then
      raise exception 'TRADE_INVALID' using errcode = 'P0001';
    end if;
    if (e ->> 1) = any (never) then raise exception 'TRADE_UNTRADEABLE' using errcode = 'P0001'; end if;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_array(k, id, n) order by k collate "C", id collate "C"), '[]'::jsonb) into arr
    from (select x ->> 0 k, x ->> 1 id, sum((x ->> 2)::int) n from jsonb_array_elements(coalesce(o -> 'i', '[]'::jsonb)) x group by 1, 2) s;
  if exists (select 1 from jsonb_array_elements(arr) x where (x ->> 2)::int > 9999) then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  return jsonb_build_object('d', d::bigint, 'i', arr);
end $$;
revoke all on function private.trade_norm(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. JOBS: the quest in front of each advance
-- ---------------------------------------------------------------------------------------------------------------------
-- oath: 'first' (the first oath of job), 'tier' (tier of job, path for the mage's), 'second' (the second oath of job);
-- last_step: the index of the quest's last step ('back'), the step she stands on in world.quests.act[quest].s
create table if not exists private.job_quest (
  quest_id  text primary key,
  job       text not null check (job in ('warrior', 'archer', 'rogue', 'mage')),
  oath      text not null check (oath in ('first', 'tier', 'second')),
  tier      int not null check (tier between 1 and 5),
  path      text check (path is null or path in ('hecate', 'asclepius')),
  last_step int not null check (last_step between 0 and 50)
);
alter table private.job_quest enable row level security;
revoke all on private.job_quest from public, anon, authenticated;
delete from private.job_quest;
insert into private.job_quest (quest_id, job, oath, tier, path, last_step) values
  -- job_quest:begin
  ('q_job_war_1', 'warrior', 'first', 1, null, 3), ('q_job_arc_1', 'archer', 'first', 1, null, 3),
  ('q_job_rog_1', 'rogue', 'first', 1, null, 5), ('q_job_mag_1', 'mage', 'first', 1, null, 5),
  ('q_job_war_2', 'warrior', 'tier', 2, null, 3), ('q_job_war_3', 'warrior', 'tier', 3, null, 4),
  ('q_job_war_4', 'warrior', 'tier', 4, null, 4), ('q_job_war_5', 'warrior', 'tier', 5, null, 4),
  ('q_job_arc_2', 'archer', 'tier', 2, null, 3), ('q_job_arc_3', 'archer', 'tier', 3, null, 6),
  ('q_job_arc_4', 'archer', 'tier', 4, null, 3), ('q_job_arc_5', 'archer', 'tier', 5, null, 3),
  ('q_job_rog_2', 'rogue', 'tier', 2, null, 5), ('q_job_rog_3', 'rogue', 'tier', 3, null, 4),
  ('q_job_rog_4', 'rogue', 'tier', 4, null, 3), ('q_job_rog_5', 'rogue', 'tier', 5, null, 3),
  ('q_job_mag_2_hecate', 'mage', 'tier', 2, 'hecate', 5), ('q_job_mag_2_asclepius', 'mage', 'tier', 2, 'asclepius', 3),
  ('q_job_mag_3_hecate', 'mage', 'tier', 3, 'hecate', 5), ('q_job_mag_3_asclepius', 'mage', 'tier', 3, 'asclepius', 3),
  ('q_job_mag_4_hecate', 'mage', 'tier', 4, 'hecate', 3), ('q_job_mag_4_asclepius', 'mage', 'tier', 4, 'asclepius', 3),
  ('q_job_mag_5_hecate', 'mage', 'tier', 5, 'hecate', 3), ('q_job_mag_5_asclepius', 'mage', 'tier', 5, 'asclepius', 3),
  ('q_oath_warrior', 'warrior', 'second', 1, null, 1), ('q_oath_archer', 'archer', 'second', 1, null, 1),
  ('q_oath_rogue', 'rogue', 'second', 1, null, 2), ('q_oath_mage', 'mage', 'second', 1, null, 4)
  -- job_quest:end
;

-- has this saved world passed the quest that opens (job, oath, tier, path)? true too when no quest is listed for it
create or replace function private.job_quest_passed(w jsonb, p_job text, p_oath text, p_tier int, p_path text) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare q private.job_quest; qs jsonb; st jsonb;
begin
  select * into q from private.job_quest x where x.job = p_job and x.oath = p_oath and x.tier = p_tier and x.path is not distinct from p_path;
  if not found then return true; end if;
  qs := case when jsonb_typeof(w) = 'object' and jsonb_typeof(w -> 'quests') = 'object' then w -> 'quests' else '{}'::jsonb end;
  if jsonb_typeof(qs -> 'done') = 'array' and (qs -> 'done') ? q.quest_id then return true; end if;
  st := case when jsonb_typeof(qs -> 'act') = 'object' then qs #> array['act', q.quest_id] end;
  return coalesce(jsonb_typeof(st) = 'object' and jsonb_typeof(st -> 's') = 'number' and (st ->> 's')::numeric >= q.last_step, false); -- (never null: no record is no pass)
end $$;
revoke all on function private.job_quest_passed(jsonb, text, text, int, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- job_advance (20261101120000_jobs_core.sql), unchanged but for the quest (QUEST_NEEDED), asked last in each branch.
-- Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, JOB_INVALID, LEVEL_LOW, STAT_LOW, TIER_MAX, PATH_INVALID, JOB_TAKEN, JOBS_FULL,
-- QUEST_NEEDED.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.job_advance(p_id uuid, p_job text, p_rev int, p_path text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; j jsonb; t int; best int; held int;
        q_oath text; q_tier int; q_path text;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_job is null or p_job not in ('warrior', 'archer', 'rogue', 'mage') then raise exception 'JOB_INVALID' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  if cur.active_job is null then
    if cur.level < private.tier_level(1) then raise exception 'LEVEL_LOW' using errcode = 'P0001'; end if;
    q_oath := 'first'; q_tier := 1;
  elsif p_job = cur.active_job then
    t := coalesce((cur.jobs #>> array[p_job, 'tier'])::int, 1) + 1;
    if t > 5 then raise exception 'TIER_MAX' using errcode = 'P0001'; end if;
    if cur.level < private.tier_level(t) then raise exception 'LEVEL_LOW' using errcode = 'P0001'; end if;
    if private.alloc_of(cur.alloc, private.job_primary(p_job)) < private.tier_primary(t) then raise exception 'STAT_LOW' using errcode = 'P0001'; end if;
    if p_job = 'mage' and t = 2 and (p_path is null or p_path not in ('hecate', 'asclepius')) then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
    if not (p_job = 'mage' and t = 2) and p_path is not null then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
    q_oath := 'tier'; q_tier := t;
    q_path := case when p_job <> 'mage' then null when t = 2 then p_path else cur.jobs #>> '{mage,path}' end;
  else
    if cur.jobs ? p_job then raise exception 'JOB_TAKEN' using errcode = 'P0001'; end if;
    select count(*) into held from jsonb_each(cur.jobs) e(k, v) where not coalesce((v ->> 'archived')::boolean, false);
    if held >= 2 then raise exception 'JOBS_FULL' using errcode = 'P0001'; end if;
    select greatest(cur.level, coalesce(max((v ->> 'level')::int), 0)) into best from jsonb_each(cur.jobs) e(k, v);
    if best < 30 then raise exception 'LEVEL_LOW' using errcode = 'P0001'; end if;
    if p_path is not null then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
    q_oath := 'second'; q_tier := 1;
  end if;
  -- the quest (spec 15), in her saved world; a GM is not held to it (each such advance is logged)
  if not coalesce(private.job_quest_passed(cur.world, p_job, q_oath, q_tier, q_path), false) then
    if not public.is_admin() then raise exception 'QUEST_NEEDED' using errcode = 'P0001'; end if;
    insert into private.admin_log (user_id, action, detail) values (uid, 'job_advance_no_quest',
      jsonb_build_object('character', p_id, 'job', p_job, 'oath', q_oath, 'tier', q_tier, 'path', q_path));
  end if;
  if q_oath = 'first' then
    -- the first oath: job 1 from level 10; the level and EXP she has become the job's; its page starts empty (spec 3.9, 17.4)
    j := jsonb_build_object(p_job, jsonb_build_object('level', cur.level, 'exp', cur.exp, 'tier', 1, 'path', null, 'alloc', private.empty_alloc(), 'frac', 0));
    update public.characters set jobs = coalesce(jobs, '{}'::jsonb) || j, active_job = p_job, alloc = private.empty_alloc(), updated_at = now()
      where id = p_id returning * into r;
  elsif q_oath = 'tier' then
    -- the next tier of the job played now: its level (spec 2) and its primary stat (spec 3.9); a mage chooses a path at tier 2
    j := coalesce(cur.jobs -> p_job, '{}'::jsonb) || jsonb_build_object('tier', t, 'level', cur.level, 'exp', cur.exp, 'alloc', cur.alloc);
    if p_job = 'mage' and t = 2 then j := j || jsonb_build_object('path', p_path); end if;
    update public.characters set jobs = jsonb_set(jobs, array[p_job], j), updated_at = now() where id = p_id returning * into r;
  else
    -- the second oath (spec 5.2): a job she does not hold yet, once one of hers reached 30; it starts at 30, tier 1, empty
    j := jsonb_build_object(p_job, jsonb_build_object('level', 30, 'exp', 0, 'tier', 1, 'path', null, 'alloc', private.empty_alloc(), 'frac', 0));
    update public.characters set jobs = jobs || j, updated_at = now() where id = p_id returning * into r;
  end if;
  return private.job_view(r);
end $$;
revoke all on function public.job_advance(uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.job_advance(uuid, text, int, text) to authenticated;
