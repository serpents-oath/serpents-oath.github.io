-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: JOBS, phase 6 (Roy's jobs spec, SerpentsOath_Jobs.md 5.7; the coordinator 28.10: "charge
-- 500 + 20 x job level in the replace_job RPC").
-- Runs after 20261102130000_jobs_places.sql. It can be run again (the function is replaced).
--
--   * replace_job(p_id, p_rev, p_old, p_new): as before (one Water of Lethe, the old job archived), and now the drachmas are
--     the server's too: 500 + 20 x the level of the job that leaves, taken from characters.drachma under the row's lock, in
--     the same update as the Water (NO_DRACHMA when the purse is short; nothing changes then). The answer is the job view
--     plus {fee, drachma} (the purse after). The browser flushes its progress report first (so the purse it earned is on the
--     row) and syncs after (progress.js: the purse comes back), as the guild's fee does (20261029120000_social.sql).
-- Errors (new): NO_DRACHMA. Also NOT_SIGNED_IN, NOT_FOUND, STALE_REV, JOB_INVALID, NOT_HELD, JOB_TAKEN, NO_LETHE.
-- tests/jobs_t1.mjs runs this file on a plain Postgres (after the earlier ones) and checks the charge.
-- Paste it after 20261102130000_jobs_places.sql.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- Replace a job (spec 5.7). Returns the job view and {fee, drachma}. Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV,
-- JOB_INVALID, NOT_HELD, JOB_TAKEN, NO_LETHE, NO_DRACHMA.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.replace_job(p_id uuid, p_rev int, p_old text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; jobs_ jsonb; jo jsonb; jn jsonb; was_active boolean; lv int; fee bigint;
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
  -- phase 6: the drachmas too, here (500 + 20 a level of the job that leaves; js/online/jobs.js chiron.price shows the same)
  fee := 500 + 20 * lv;
  if cur.drachma < fee then raise exception 'NO_DRACHMA' using errcode = 'P0001'; end if;
  -- the coming job: an archived one exactly as it was, else a new one (tier 1, an empty page)
  if jobs_ ? p_new then jn := (jobs_ -> p_new) || jsonb_build_object('archived', false, 'frac', 0);
  else jn := jsonb_build_object('level', least(30, lv), 'exp', 0, 'tier', 1, 'path', null, 'alloc', private.empty_alloc(), 'frac', 0, 'archived', false);
  end if;
  jobs_ := jsonb_set(jsonb_set(jobs_, array[p_old], jo), array[p_new], jn, true);
  if was_active then
    update public.characters set jobs = jobs_, active_job = p_new, lethe = lethe - 1, drachma = drachma - fee,
      level = greatest(1, least(300, coalesce((jn ->> 'level')::int, 1))), exp = greatest(0, coalesce((jn ->> 'exp')::bigint, 0)),
      alloc = coalesce(jn -> 'alloc', private.empty_alloc()), updated_at = now()
      where id = p_id returning * into r;
  else
    update public.characters set jobs = jobs_, lethe = lethe - 1, drachma = drachma - fee, updated_at = now() where id = p_id returning * into r;
  end if;
  return private.job_view(r) || jsonb_build_object('fee', fee, 'drachma', r.drachma);
end $$;
revoke all on function public.replace_job(uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.replace_job(uuid, int, text, text) to authenticated;
