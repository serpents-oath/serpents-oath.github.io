-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: JOBS, phase 7, the mage (Roy's jobs spec, SerpentsOath_Jobs.md 11: "switching path: with
-- Circe / Iaso, for a Water of Lethe + drachmas; the other path's skills lock and are kept").
-- Runs after 20261102140000_jobs_t1.sql. It can be run again (the function is replaced).
--
--   * switch_mage_path(p_id, p_rev, p_path): the mage (held, not archived, tier 2 or more) takes the other path. One Water of
--     Lethe and 500 + 20 x the mage's level in drachmas, both taken from the row under its lock, in one update (the fee is
--     the replace_job one, 20261102140000_jobs_t1.sql; NO_DRACHMA / NO_LETHE when short, and nothing changes). The skills of
--     the old path stay learnt on the page and lock (jobs.js skillLock 'path'), as the spec says. The answer is the job
--     view plus {fee, drachma}. js/online/jobs/mage_quests.js calls it (Circe or Iaso: "Change my path"); js/online/jobsdev.js
--     answers the same on a dev start (DEV_RPC).
-- Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, PATH_INVALID (not hecate / asclepius, or the path she already walks),
-- NOT_HELD (no mage, or archived), TIER_LOW (a mage still on job 1 has no path yet), NO_LETHE, NO_DRACHMA.
-- tests/jobs_mage.mjs runs this file on a plain Postgres (after the earlier ones) when one is there.
-- Paste it after 20261102140000_jobs_t1.sql.
-- =====================================================================================================================

create or replace function public.switch_mage_path(p_id uuid, p_rev int, p_path text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; jobs_ jsonb; jm jsonb; lv int; fee bigint;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_path is null or p_path not in ('hecate', 'asclepius') then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  jobs_ := coalesce(cur.jobs, '{}'::jsonb);
  if not (jobs_ ? 'mage') or coalesce((jobs_ #>> '{mage,archived}')::boolean, false) then raise exception 'NOT_HELD' using errcode = 'P0001'; end if;
  jm := jobs_ -> 'mage';
  if coalesce((jm ->> 'tier')::int, 1) < 2 then raise exception 'TIER_LOW' using errcode = 'P0001'; end if;
  if (jm ->> 'path') = p_path then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
  if cur.lethe < 1 then raise exception 'NO_LETHE' using errcode = 'P0001'; end if;
  lv := greatest(1, least(300, case when cur.active_job = 'mage' then cur.level else coalesce((jm ->> 'level')::int, 1) end));
  fee := 500 + 20 * lv;
  if cur.drachma < fee then raise exception 'NO_DRACHMA' using errcode = 'P0001'; end if;
  jobs_ := jsonb_set(jobs_, '{mage,path}', to_jsonb(p_path), true);
  update public.characters set jobs = jobs_, lethe = lethe - 1, drachma = drachma - fee, updated_at = now() where id = p_id returning * into r;
  return private.job_view(r) || jsonb_build_object('fee', fee, 'drachma', r.drachma);
end $$;
revoke all on function public.switch_mage_path(uuid, int, text) from public, anon, authenticated;
grant execute on function public.switch_mage_path(uuid, int, text) to authenticated;
