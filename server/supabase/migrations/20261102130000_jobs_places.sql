-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: JOBS, phases 3-5 (Roy's jobs spec, SerpentsOath_Jobs.md 5.7, 14.1, 15.1; Roy 28.10).
-- Runs after 20261101120000_jobs_core.sql. It can be run again (the column is added if missing, the functions replaced).
--
-- What it adds (the browser's copy of the rules: js/online/jobsdev.js; js/online/jobs.js chiron.replace / claimLethe;
-- tests/jobs_places.mjs runs this file on a plain Postgres with a stand-in auth.uid() and checks every rule):
--   * replace_job(p_id, p_rev, p_old, p_new): spec 5.7, at Chiron, for one Water of Lethe (the drachmas are the game's, like
--     every price). The job that leaves is ARCHIVED: its level, EXP, tier, path and page stay in jobs (archived: true) and come
--     back exactly as they were if she takes it again; an archived job gets no 30% (private.second_job already skips it).
--     A job never held before starts as the second oath's does (tier 1, an empty page) at level 30, or at the leaving job's
--     level when that is lower. Either of her two jobs may go ("there is no fixed first job any more"): when the active one
--     goes, the new one becomes the active one and the row's level, EXP and page are its.
--   * claim_quest_lethe(p_id, p_rev, p_quest): the Water of Lethe a quest gives (spec 15.1: q_four_paths), once a character
--     per quest (characters.lethe_claims), only for the quests that give one and only once she holds a job (its last step).
--   * auto_allocate_stats(p_id, p_rev) and private.normal_split: a jobless character's points spent in the normal split
--     (Roy 28.10: so the beta's characters are not weak before a job) (the one-time pass is gone: see below).
-- Errors (new): NOT_HELD, QUEST_INVALID, QUEST_CLAIMED, HAS_JOB. Also JOB_INVALID, JOB_TAKEN, NO_LETHE, NO_JOB.
-- Paste it after 20261101120000_jobs_core.sql.
-- =====================================================================================================================

alter table public.characters add column if not exists lethe_claims text[] not null default '{}'::text[];

-- ---------------------------------------------------------------------------------------------------------------------
-- Replace a job (spec 5.7). Returns the job view. Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, JOB_INVALID, NOT_HELD,
-- JOB_TAKEN, NO_LETHE.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.replace_job(p_id uuid, p_rev int, p_old text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; jobs_ jsonb; jo jsonb; jn jsonb; was_active boolean; lv int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_old is null or p_new is null or p_old not in ('warrior', 'archer', 'rogue', 'mage') or p_new not in ('warrior', 'archer', 'rogue', 'mage') or p_old = p_new then
    raise exception 'JOB_INVALID' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  jobs_ := coalesce(cur.jobs, '{}'::jsonb);
  if not (jobs_ ? p_old) or coalesce((jobs_ #>> array[p_old, 'archived'])::boolean, false) then raise exception 'NOT_HELD' using errcode = 'P0001'; end if;
  if jobs_ ? p_new and not coalesce((jobs_ #>> array[p_new, 'archived'])::boolean, false) then raise exception 'JOB_TAKEN' using errcode = 'P0001'; end if;
  if cur.lethe < 1 then raise exception 'NO_LETHE' using errcode = 'P0001'; end if;
  was_active := cur.active_job = p_old;
  -- the leaving job: archived as it stands (the active one's level, EXP and page are the row's)
  jo := jobs_ -> p_old;
  if was_active then jo := jo || jsonb_build_object('level', cur.level, 'exp', cur.exp, 'alloc', cur.alloc); end if;
  jo := jo || jsonb_build_object('archived', true, 'frac', 0);
  lv := greatest(1, least(300, coalesce((jo ->> 'level')::int, 1)));
  -- the coming job: an archived one exactly as it was, else a new one (tier 1, an empty page)
  if jobs_ ? p_new then jn := (jobs_ -> p_new) || jsonb_build_object('archived', false, 'frac', 0);
  else jn := jsonb_build_object('level', least(30, lv), 'exp', 0, 'tier', 1, 'path', null, 'alloc', private.empty_alloc(), 'frac', 0, 'archived', false);
  end if;
  jobs_ := jsonb_set(jsonb_set(jobs_, array[p_old], jo), array[p_new], jn, true);
  if was_active then
    update public.characters set jobs = jobs_, active_job = p_new, lethe = lethe - 1,
      level = greatest(1, least(300, coalesce((jn ->> 'level')::int, 1))), exp = greatest(0, coalesce((jn ->> 'exp')::bigint, 0)),
      alloc = coalesce(jn -> 'alloc', private.empty_alloc()), updated_at = now()
      where id = p_id returning * into r;
  else
    update public.characters set jobs = jobs_, lethe = lethe - 1, updated_at = now() where id = p_id returning * into r;
  end if;
  return private.job_view(r);
end $$;
revoke all on function public.replace_job(uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.replace_job(uuid, int, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- A quest's Water of Lethe (spec 15.1). Returns the job view. Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, QUEST_INVALID,
-- NO_JOB, QUEST_CLAIMED.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.claim_quest_lethe(p_id uuid, p_rev int, p_quest text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_quest is null or p_quest not in ('q_four_paths') then raise exception 'QUEST_INVALID' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  if cur.active_job is null then raise exception 'NO_JOB' using errcode = 'P0001'; end if;
  if p_quest = any(coalesce(cur.lethe_claims, '{}'::text[])) then raise exception 'QUEST_CLAIMED' using errcode = 'P0001'; end if;
  update public.characters set lethe = least(1000, lethe + 1), lethe_claims = array_append(coalesce(lethe_claims, '{}'::text[]), p_quest), updated_at = now()
    where id = p_id returning * into r;
  return private.job_view(r);
end $$;
revoke all on function public.claim_quest_lethe(uuid, int, text) from public, anon, authenticated;
grant execute on function public.claim_quest_lethe(uuid, int, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The normal split of a jobless character (Roy 28.10, via the coordinator: "existing beta characters and any jobless
-- character with unspent points get their stat points auto-allocated in the normal split (the split that reproduces today's
-- level power, per spec 3.7), so they aren't weak; they can still reset with the free Water of Lethe"). Only adds to what is
-- spent: STR until StatPower is the level's power (1 + 4 STR / 420 = 1 + .06 (L - 1): STR = ceil(6.3 (L - 1))), DEX 15% of
-- the points (the warrior's weapons, 3.8), the rest VIT. The browser's twin: js/online/balance.js normalSplitAdd.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.normal_split(p_level int, p_alloc jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare lv int := greatest(1, least(300, coalesce(p_level, 1))); tot int := private.stat_points_total(lv); a jsonb := private.empty_alloc(); k text; used int := 0; left_ int; n int;
begin
  foreach k in array private.stat_keys() loop a := a || jsonb_build_object(k, private.alloc_of(p_alloc, k)); used := used + private.alloc_of(p_alloc, k); end loop;
  left_ := tot - used; if left_ <= 0 then return a; end if;
  n := greatest(0, least(left_, ceil(63 * (lv - 1) / 10.0)::int - (a ->> 'str')::int)); a := a || jsonb_build_object('str', (a ->> 'str')::int + n); left_ := left_ - n;
  n := greatest(0, least(left_, (tot * 15) / 100 - (a ->> 'dex')::int)); a := a || jsonb_build_object('dex', (a ->> 'dex')::int + n); left_ := left_ - n;
  return a || jsonb_build_object('vit', (a ->> 'vit')::int + left_);
end $$;
revoke all on function private.normal_split(int, jsonb) from public, anon, authenticated;

-- the game asks for it whenever a jobless character has points left (a level gained): the server does the split itself.
-- Returns the job view. Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, HAS_JOB (a character with a job spends its own points).
create or replace function public.auto_allocate_stats(p_id uuid, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  if cur.active_job is not null then raise exception 'HAS_JOB' using errcode = 'P0001'; end if;
  update public.characters set alloc = private.normal_split(cur.level, cur.alloc), updated_at = now() where id = p_id returning * into r;
  return private.job_view(r);
end $$;
revoke all on function public.auto_allocate_stats(uuid, int) from public, anon, authenticated;
grant execute on function public.auto_allocate_stats(uuid, int) to authenticated;

-- (Here a one-time pass placed every existing jobless character's points in the normal split. It ran on the live database
-- on 28.10. It was taken out (Roy r36, "it raises STR and DEX by itself, every time"): setup.sql is pasted again after
-- updates, and each paste ran it again over every jobless character's unspent points. 20261120120000_stats_gear_skills.sql
-- also makes auto_allocate_stats refuse.)
