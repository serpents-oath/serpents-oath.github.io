-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: JOBS, phases 1-2 (Roy's jobs spec, SerpentsOath_Jobs.md 3, 5.6, 17.4; Roy 28.10).
-- Runs after every earlier migration (it replaces allocate_stats, report_progress, save_character_world and
-- leaderboard_top). It can be run again: columns are added if missing, functions are replaced, the one free Water of Lethe
-- for the characters made before jobs is given once (jobs_v).
--
-- What it adds (the browser's copy of the rules: js/online/balance.js, js/online/jobs.js; tests/jobs_core.mjs runs this
-- file on a plain Postgres with a stand-in auth.uid() and checks every rule):
--   * LUK (spec 3.2): a stat key like the others (stat_keys, the alloc default).
--   * characters.jobs jsonb: every job the character holds, {"warrior": {level, exp, tier, path, alloc, frac, archived}};
--     characters.active_job: the job played now (null: none yet, the levels 1-9 page, and every character made before
--     jobs until it takes one). The row's level, exp and alloc are ALWAYS the active build's, so report_progress,
--     allocate_stats and what other players see keep reading the same columns; switch_job writes the outgoing job's back
--     into jobs and loads the other one.
--   * characters.lethe: the Waters of Lethe she holds (spec 3.10), the server's count (the world save cannot make one).
--     Every character made before this migration gets one free (spec 3.10, 17.4).
--   * allocate_stats(p_id, p_alloc, p_rev, p_job): the old three-argument function is dropped (one name, one function, so
--     the REST call is never ambiguous); p_job, when given, must be the active job (a job's page is spent only while it is
--     played, spec 5.4: "the points wait until you switch to it").
--   * reset_stats(p_id, p_rev): every point of the active page back, one Water of Lethe taken.
--   * job_advance(p_id, p_job, p_rev, p_path): the first job (level 10+: the level she has becomes the job's, and its page
--     starts empty: the free reset of spec 3.9), the next tier of the active job (spec 2 levels, 3.9 primary-stat need,
--     the mage's path at tier 2), or the second job (spec 5.2: a job she does not hold, once a job reached 30; it starts
--     at 30, tier 1, an empty page). The quests in front of these (spec 15) are the game's; the server keeps the levels,
--     stats and counts.
--   * switch_job(p_id, p_rev): Switch Main (spec 5.3): the other job becomes the active one; at most once every 10 s
--     (job_switched_at). "Not in a fight" is the game's rule (the server cannot see fights).
--   * report_progress: as before, and the second job (not the active one, not archived) gets 30% of the EXP the active
--     job gained in the report, at once (spec 5.4), with the fraction carried (jobs.<job>.frac), so the sum is exactly
--     30% however the reports fall. Its answer also carries `jobs`.
--   * save_character_world: the world blob can carry none of the above (jobs, active_job, lethe, the hero's lethe_water).
--   * leaderboard_top: a character's level is the higher of its jobs' (spec 19, decision 5).
-- Errors (new): JOB_INVALID, JOB_NOT_ACTIVE, NO_JOB, NO_SECOND_JOB, JOB_TAKEN, JOBS_FULL, LEVEL_LOW, STAT_LOW, TIER_MAX,
--   PATH_INVALID, SWITCH_COOLDOWN, NO_LETHE.
-- Paste it after 20261031140000_online_quest_exp_x15.sql.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- the stats: LUK
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.stat_keys() returns text[]
language sql immutable set search_path = ''
as $$ select array['str', 'dex', 'int', 'luk', 'vit', 'hp', 'mp', 'spd']::text[] $$;
revoke all on function private.stat_keys() from public, anon, authenticated;
alter table public.characters alter column alloc set default '{"str":0,"dex":0,"int":0,"luk":0,"vit":0,"hp":0,"mp":0,"spd":0}'::jsonb;

-- an empty page (every key 0)
create or replace function private.empty_alloc() returns jsonb
language sql immutable set search_path = ''
as $$ select jsonb_object_agg(k, 0) from unnest(private.stat_keys()) k $$;
-- one stat of a page (missing or not a number: 0)
create or replace function private.alloc_of(a jsonb, k text) returns int
language sql immutable set search_path = ''
as $$ select case when jsonb_typeof(a -> k) = 'number' then greatest(0, floor((a ->> k)::numeric))::int else 0 end $$;
revoke all on function private.empty_alloc(), private.alloc_of(jsonb, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the jobs' columns
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.characters add column if not exists jobs jsonb not null default '{}'::jsonb;
alter table public.characters add column if not exists active_job text;
alter table public.characters add column if not exists lethe int not null default 0;
alter table public.characters add column if not exists job_switched_at timestamptz;
alter table public.characters add column if not exists jobs_v int not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'characters_active_job_check') then
    alter table public.characters add constraint characters_active_job_check check (active_job is null or active_job in ('warrior', 'archer', 'rogue', 'mage'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'characters_lethe_check') then
    alter table public.characters add constraint characters_lethe_check check (lethe between 0 and 1000);
  end if;
end $$;
-- spec 3.10 / 17.4: one free Water of Lethe for every character made before jobs (the meaning of STR, DEX and INT changed and
-- LUK came); once (jobs_v), and a character made from now on starts at jobs_v 1 with none
update public.characters set lethe = lethe + 1, jobs_v = 1 where jobs_v = 0;
alter table public.characters alter column jobs_v set default 1;

-- the jobs' fixed numbers (js/online/balance.js JOB_STATS, TIER_LEVEL, ADVANCE_PRIMARY)
create or replace function private.job_primary(p_job text) returns text
language sql immutable set search_path = ''
as $$ select case p_job when 'warrior' then 'str' when 'archer' then 'dex' when 'rogue' then 'luk' when 'mage' then 'int' end $$;
create or replace function private.tier_level(p_tier int) returns int
language sql immutable set search_path = ''
as $$ select (array[10, 40, 80, 150, 200])[p_tier] $$;
create or replace function private.tier_primary(p_tier int) returns int
language sql immutable set search_path = ''
as $$ select (array[0, 120, 250, 450, 600])[p_tier] $$;
-- the second job: the one job held that is not the active one and not archived (spec 5.7), or null
create or replace function private.second_job(p_jobs jsonb, p_active text) returns text
language sql immutable set search_path = ''
as $$ select k from jsonb_each(coalesce(p_jobs, '{}'::jsonb)) e(k, v)
      where k is distinct from p_active and not coalesce((v ->> 'archived')::boolean, false) order by k limit 1 $$;
-- a level and EXP after adding n EXP (the game's curve, private.exp_curve; level 300 keeps 0)
create or replace function private.add_exp(p_level int, p_exp bigint, p_add bigint, out level int, out exp bigint)
language plpgsql stable set search_path = ''
as $$
declare need bigint;
begin
  level := greatest(1, least(300, coalesce(p_level, 1))); exp := greatest(0, coalesce(p_exp, 0)) + greatest(0, coalesce(p_add, 0));
  loop
    exit when level >= 300;
    select c.need into need from private.exp_curve c where c.level = add_exp.level;
    exit when exp < need;
    exp := exp - need; level := level + 1;
  end loop;
  if level >= 300 then exp := 0; end if;
end $$;
revoke all on function private.job_primary(text), private.tier_level(int), private.tier_primary(int), private.second_job(jsonb, text),
  private.add_exp(int, bigint, bigint) from public, anon, authenticated;

-- what the job RPCs answer: the row's job fields
create or replace function private.job_view(r public.characters) returns jsonb
language sql stable set search_path = ''
as $$ select jsonb_build_object('level', r.level, 'exp', r.exp, 'alloc', r.alloc, 'rev', r.rev, 'jobs', r.jobs, 'active_job', r.active_job, 'lethe', r.lethe) $$;
revoke all on function private.job_view(public.characters) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Spend stat points (as in 20261028120000_phase_e_stats.sql, with LUK, and with the job: p_job, when given, must be the
-- active one, or null when there is none). Returns {alloc, rev (unchanged), level, total, spent, unspent, job}.
-- Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, JOB_NOT_ACTIVE, ALLOC_INVALID, ALLOC_UNKNOWN_KEY, ALLOC_NEGATIVE,
--         ALLOC_DECREASE, ALLOC_OVER.
-- ---------------------------------------------------------------------------------------------------------------------
drop function if exists public.allocate_stats(uuid, jsonb, int);
create or replace function public.allocate_stats(p_id uuid, p_alloc jsonb, p_rev int, p_job text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); ks text[] := private.stat_keys(); cur record;
  k text; v jsonb; n numeric; total int; sum_new bigint := 0; old_v int; out_alloc jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_alloc is null or jsonb_typeof(p_alloc) <> 'object' then raise exception 'ALLOC_INVALID' using errcode = 'P0001'; end if;
  for k, v in select key, value from jsonb_each(p_alloc) loop
    if not (k = any (ks)) then raise exception 'ALLOC_UNKNOWN_KEY' using errcode = 'P0001'; end if;
    if jsonb_typeof(v) <> 'number' then raise exception 'ALLOC_INVALID' using errcode = 'P0001'; end if;
    n := (v #>> '{}')::numeric;
    if n <> trunc(n) then raise exception 'ALLOC_INVALID' using errcode = 'P0001'; end if;
    if n < 0 then raise exception 'ALLOC_NEGATIVE' using errcode = 'P0001'; end if;
    if n > 100000 then raise exception 'ALLOC_OVER' using errcode = 'P0001'; end if;
  end loop;
  select c.level, c.alloc, c.rev, c.active_job into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  if p_job is not null and p_job is distinct from cur.active_job then raise exception 'JOB_NOT_ACTIVE' using errcode = 'P0001'; end if;
  foreach k in array ks loop
    n := coalesce((p_alloc ->> k)::numeric, 0);
    old_v := private.alloc_of(cur.alloc, k);
    if n < old_v then raise exception 'ALLOC_DECREASE' using errcode = 'P0001'; end if;
    sum_new := sum_new + n::bigint;
    out_alloc := out_alloc || jsonb_build_object(k, n::int);
  end loop;
  total := private.stat_points_total(cur.level);
  if sum_new > total then raise exception 'ALLOC_OVER' using errcode = 'P0001'; end if;
  update public.characters set alloc = out_alloc, updated_at = now() where id = p_id;
  return jsonb_build_object('alloc', out_alloc, 'rev', cur.rev, 'level', cur.level, 'total', total, 'spent', sum_new, 'unspent', total - sum_new, 'job', cur.active_job);
end $$;
revoke all on function public.allocate_stats(uuid, jsonb, int, text) from public, anon, authenticated;
grant execute on function public.allocate_stats(uuid, jsonb, int, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The Water of Lethe (spec 3.10): every point of the active page back; one water taken. Errors: NOT_SIGNED_IN, NOT_FOUND,
-- STALE_REV, NO_LETHE. Returns the job view.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.reset_stats(p_id uuid, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  if cur.lethe < 1 then raise exception 'NO_LETHE' using errcode = 'P0001'; end if;
  update public.characters set alloc = private.empty_alloc(), lethe = lethe - 1, updated_at = now() where id = p_id returning * into r;
  return private.job_view(r);
end $$;
revoke all on function public.reset_stats(uuid, int) from public, anon, authenticated;
grant execute on function public.reset_stats(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Take a job, or its next tier, or a second job (see the header). Returns the job view.
-- Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, JOB_INVALID, LEVEL_LOW, STAT_LOW, TIER_MAX, PATH_INVALID, JOB_TAKEN, JOBS_FULL.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.job_advance(p_id uuid, p_job text, p_rev int, p_path text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; j jsonb; t int; best int; held int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_job is null or p_job not in ('warrior', 'archer', 'rogue', 'mage') then raise exception 'JOB_INVALID' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  if cur.active_job is null then
    -- the first oath: job 1 from level 10; the level and EXP she has become the job's; its page starts empty (spec 3.9, 17.4)
    if cur.level < private.tier_level(1) then raise exception 'LEVEL_LOW' using errcode = 'P0001'; end if;
    j := jsonb_build_object(p_job, jsonb_build_object('level', cur.level, 'exp', cur.exp, 'tier', 1, 'path', null, 'alloc', private.empty_alloc(), 'frac', 0));
    update public.characters set jobs = coalesce(jobs, '{}'::jsonb) || j, active_job = p_job, alloc = private.empty_alloc(), updated_at = now()
      where id = p_id returning * into r;
  elsif p_job = cur.active_job then
    -- the next tier of the job played now: its level (spec 2) and its primary stat (spec 3.9); a mage chooses a path at tier 2
    t := coalesce((cur.jobs #>> array[p_job, 'tier'])::int, 1) + 1;
    if t > 5 then raise exception 'TIER_MAX' using errcode = 'P0001'; end if;
    if cur.level < private.tier_level(t) then raise exception 'LEVEL_LOW' using errcode = 'P0001'; end if;
    if private.alloc_of(cur.alloc, private.job_primary(p_job)) < private.tier_primary(t) then raise exception 'STAT_LOW' using errcode = 'P0001'; end if;
    if p_job = 'mage' and t = 2 and (p_path is null or p_path not in ('hecate', 'asclepius')) then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
    if not (p_job = 'mage' and t = 2) and p_path is not null then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
    j := coalesce(cur.jobs -> p_job, '{}'::jsonb) || jsonb_build_object('tier', t, 'level', cur.level, 'exp', cur.exp, 'alloc', cur.alloc);
    if p_job = 'mage' and t = 2 then j := j || jsonb_build_object('path', p_path); end if;
    update public.characters set jobs = jsonb_set(jobs, array[p_job], j), updated_at = now() where id = p_id returning * into r;
  else
    -- the second oath (spec 5.2): a job she does not hold yet, once one of hers reached 30; it starts at 30, tier 1, empty
    if cur.jobs ? p_job then raise exception 'JOB_TAKEN' using errcode = 'P0001'; end if;
    select count(*) into held from jsonb_each(cur.jobs) e(k, v) where not coalesce((v ->> 'archived')::boolean, false);
    if held >= 2 then raise exception 'JOBS_FULL' using errcode = 'P0001'; end if;
    select greatest(cur.level, coalesce(max((v ->> 'level')::int), 0)) into best from jsonb_each(cur.jobs) e(k, v);
    if best < 30 then raise exception 'LEVEL_LOW' using errcode = 'P0001'; end if;
    if p_path is not null then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
    j := jsonb_build_object(p_job, jsonb_build_object('level', 30, 'exp', 0, 'tier', 1, 'path', null, 'alloc', private.empty_alloc(), 'frac', 0));
    update public.characters set jobs = jobs || j, updated_at = now() where id = p_id returning * into r;
  end if;
  return private.job_view(r);
end $$;
revoke all on function public.job_advance(uuid, text, int, text) from public, anon, authenticated;
grant execute on function public.job_advance(uuid, text, int, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Switch Main (spec 5.3): the second job becomes the active one; the outgoing job's level, EXP and page are written back
-- into jobs. At most once every 10 s. Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, NO_JOB, NO_SECOND_JOB, SWITCH_COOLDOWN.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.switch_job(p_id uuid, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; nxt text; jo jsonb; jn jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  if cur.active_job is null then raise exception 'NO_JOB' using errcode = 'P0001'; end if;
  nxt := private.second_job(cur.jobs, cur.active_job);
  if nxt is null then raise exception 'NO_SECOND_JOB' using errcode = 'P0001'; end if;
  if cur.job_switched_at is not null and cur.job_switched_at > now() - interval '10 seconds' then raise exception 'SWITCH_COOLDOWN' using errcode = 'P0001'; end if;
  jo := coalesce(cur.jobs -> cur.active_job, '{}'::jsonb) || jsonb_build_object('level', cur.level, 'exp', cur.exp, 'alloc', cur.alloc);
  jn := cur.jobs -> nxt;
  update public.characters set
    jobs = jsonb_set(cur.jobs, array[cur.active_job], jo), active_job = nxt,
    level = greatest(1, least(300, coalesce((jn ->> 'level')::int, 1))), exp = greatest(0, coalesce((jn ->> 'exp')::bigint, 0)),
    alloc = coalesce(jn -> 'alloc', private.empty_alloc()), job_switched_at = now(), updated_at = now()
    where id = p_id returning * into r;
  return private.job_view(r);
end $$;
revoke all on function public.switch_job(uuid, int) from public, anon, authenticated;
grant execute on function public.switch_job(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- report_progress (20261030120000_phase_e_progress.sql, unchanged up to the update), and the second job's 30% (spec 5.4).
-- The answer also carries `jobs`.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.report_progress(p_id uuid, p_level int, p_exp bigint, p_play_seconds int default 0,
  p_drachma bigint default null, p_drachma_base bigint default null, p_session uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); cur record; gm boolean; b record; now_ timestamptz := now();
  old_total numeric; new_total numeric; gain numeric; credit numeric; secs numeric; played int; r public.characters;
  dcredit numeric; dfrom bigint; ddelta numeric; dapplied numeric := 0; dheld numeric := 0; purse bigint;
  sj text; o jsonb; f numeric; addn bigint; nl record;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_level is null or p_level < 1 or p_level > 300 then raise exception 'LEVEL_INVALID' using errcode = 'P0001'; end if;
  if p_exp is null or p_exp < 0 or p_exp >= greatest(1, (select need from private.exp_curve where level = p_level))
     or (p_level = 300 and p_exp <> 0) then raise exception 'EXP_INVALID' using errcode = 'P0001'; end if;
  if p_drachma is not null and (p_drachma < 0 or p_drachma_base is null or p_drachma_base < 0 or p_session is null) then
    raise exception 'DRACHMA_INVALID' using errcode = 'P0001'; end if;
  select c.id, c.level, c.exp, c.play_seconds, c.created_at, c.drachma, c.jobs, c.active_job into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  gm := public.is_admin();
  if p_level < cur.level and not gm then raise exception 'LEVEL_DOWN' using errcode = 'P0001'; end if;
  select cum + least(cur.exp, greatest(need - 1, 0)) into old_total from private.exp_curve where level = cur.level;
  select cum + p_exp into new_total from private.exp_curve where level = p_level;
  gain := new_total - old_total;
  select * into b from private.character_progress where character_id = p_id for update;
  secs := case when b is null then 0 else greatest(0, extract(epoch from (now_ - b.at))) end;
  credit := case when b is null then private.progress_cap(cur.level)
                 else least(private.progress_cap(cur.level), b.credit + private.progress_rate(cur.level) * secs) end;
  if gain > credit and not gm then raise exception 'PROGRESS_TOO_FAST' using errcode = 'P0001'; end if;
  credit := greatest(0, credit - greatest(gain, 0));
  dcredit := case when b is null then private.drachma_cap(cur.level)
                  else least(private.drachma_cap(cur.level), b.dcredit + private.drachma_rate(cur.level) * secs) end;
  purse := cur.drachma;
  if p_drachma is not null then
    dfrom := case when b is not null and b.d_session = p_session and p_drachma_base is distinct from b.d_ack then b.d_client
                  else p_drachma_base end;
    ddelta := p_drachma - dfrom;
    dapplied := case when ddelta <= 0 or gm then ddelta else least(ddelta, floor(dcredit)) end;
    dheld := ddelta - dapplied;
    dcredit := greatest(0, dcredit - greatest(dapplied, 0));
    purse := greatest(0, cur.drachma + dapplied)::bigint;
  end if;
  insert into private.character_progress (character_id, credit, at, dcredit, d_session, d_ack, d_client)
    values (p_id, credit, now_, dcredit, p_session, case when p_drachma is null then null else purse end, (p_drachma - dheld)::bigint)
    on conflict (character_id) do update set credit = excluded.credit, at = excluded.at, dcredit = excluded.dcredit,
      d_session = coalesce(excluded.d_session, character_progress.d_session),
      d_ack = case when p_drachma is null then character_progress.d_ack else excluded.d_ack end,
      d_client = case when p_drachma is null then character_progress.d_client else excluded.d_client end;
  played := greatest(0, least(coalesce(p_play_seconds, 0), (case when b is null then extract(epoch from (now_ - cur.created_at)) else secs end)::int + 60));
  update public.characters set level = p_level, exp = p_exp, play_seconds = play_seconds + played, drachma = purse, updated_at = now_
    where id = p_id returning * into r;
  -- JOBS (spec 5.4): the second job gets 30% of what the active one gained, at once; the fraction is carried
  if cur.active_job is not null and gain > 0 then
    sj := private.second_job(cur.jobs, cur.active_job);
    if sj is not null then
      o := cur.jobs -> sj;
      f := coalesce((o ->> 'frac')::numeric, 0) + 0.3 * gain;
      addn := floor(f); f := f - addn;
      select * into nl from private.add_exp(coalesce((o ->> 'level')::int, 30), coalesce((o ->> 'exp')::bigint, 0), addn);
      update public.characters set jobs = jsonb_set(jobs, array[sj], o || jsonb_build_object('level', nl.level, 'exp', nl.exp, 'frac', round(f, 6)))
        where id = p_id returning * into r;
    end if;
  end if;
  if gm and (p_level < cur.level or gain > 0 or dapplied > 0) then
    insert into private.admin_log (user_id, action, detail) values (uid, 'report_progress',
      jsonb_build_object('character', p_id, 'from', cur.level, 'to', p_level, 'drachma_from', cur.drachma, 'drachma_to', purse));
  end if;
  return jsonb_build_object('level', r.level, 'exp', r.exp, 'play_seconds', r.play_seconds, 'level_reached_at', r.level_reached_at,
    'total', new_total, 'up', r.level - cur.level, 'drachma', r.drachma, 'drachma_held', dheld, 'jobs', r.jobs, 'active_job', r.active_job);
end $$;
revoke all on function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid) from public, anon, authenticated;
grant execute on function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The world save (20261026120000_phase_b.sql), and none of the jobs' server-owned fields can ride in it.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.save_character_world(p_id uuid, p_world jsonb, p_rev int) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur int; w jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_world is null or jsonb_typeof(p_world) <> 'object' then raise exception 'WORLD_INVALID' using errcode = 'P0001'; end if;
  if octet_length(p_world::text) > 262144 then raise exception 'WORLD_TOO_LARGE' using errcode = 'P0001'; end if;
  select rev into cur from public.characters where id = p_id and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  w := p_world - array['level', 'exp', 'drachma', 'skills', 'alloc', 'hp', 'mp', 'is_admin', 'account_id', 'name', 'jobs', 'active_job', 'lethe'];
  if jsonb_typeof(w -> 'hero') = 'object' then
    w := jsonb_set(w, '{hero}', (w -> 'hero') - array['level', 'exp', 'skills', 'ranks', 'alloc', 'hp', 'mp', 'jobs', 'activeJob', 'lethe']);
    if jsonb_typeof(w #> '{hero,items}') = 'object' then w := w #- '{hero,items,drachma}' #- '{hero,items,lethe_water}'; end if;
  end if;
  update public.characters set world = w, rev = cur + 1, updated_at = now() where id = p_id;
  return cur + 1;
end $$;
revoke all on function public.save_character_world(uuid, jsonb, int) from public, anon, authenticated;
grant execute on function public.save_character_world(uuid, jsonb, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The website's top list: a character's level is the higher of its jobs' (spec 19, decision 5).
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.leaderboard_top(p_limit int default 5)
returns table (name text, level int, weapon text, portrait_png_base64 text, reached_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.name, x.best, c.appearance ->> 'weapon', c.portrait_png, c.level_reached_at
  from public.characters c join public.profiles p on p.id = c.account_id
  cross join lateral (select greatest(c.level, coalesce((select max((v ->> 'level')::int) from jsonb_each(c.jobs) e(k, v)), 0)) as best) x
  where not p.is_admin
  order by x.best desc, c.exp desc, c.level_reached_at asc, c.created_at asc
  limit greatest(1, least(10, coalesce(p_limit, 5)))
$$;
revoke all on function public.leaderboard_top(int) from public, anon, authenticated;
grant execute on function public.leaderboard_top(int) to anon, authenticated, service_role;
