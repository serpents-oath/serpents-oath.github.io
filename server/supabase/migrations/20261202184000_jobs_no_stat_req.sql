-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: JOBS WITHOUT STAT REQUIREMENTS, STR ONLY UNTIL LEVEL 10 (Roy 11.11, branch jobs84).
-- Runs after 20261201120000_dungeon_party_hp.sql. It can be run again (every part is idempotent).
--
--   1. "No stat requirements for job advancement any more."
--      job_advance (20261106120000_server_checks.sql) refused a tier with STAT_LOW when the job's primary stat was under
--      private.tier_primary(tier) (120 / 250 / 450 / 600). tier_primary is now 0 for every tier, so that check never fires:
--      only the level and the job's quest stand. (The browser's twin: js/online/balance.js ADVANCE_PRIMARY, all 0.)
--
--   2. "Stats auto-raise only STR until level 10. When the character takes a job, all stats reset."
--      A jobless character (active_job is null) gets the points of levels 2-10 (8 a level, 72 in all) put into STR by the
--      server, on every change of her level (a trigger on public.characters: report_progress, an admin's set-level, a new
--      character): private.jobless_str only ADDS to STR, never takes points away, and never more than the points of
--      levels up to 10 (points of later levels, while still jobless, stay hers to spend). Taking a job resets the page as
--      before (job_advance: the job's page starts empty and she spends it, the stats window's Recommended helps). A Water of
--      Lethe still gives every point back (reset_stats does not change the level, so the trigger leaves it alone).
--      The browser's twin: js/online/balance.js joblessStrAdd (and the dev stand-in js/online/jobsdev.js).
--
--   3. Existing characters (one pass, safe to run again):
--      * a character with a job: nothing changes (her pages are her own; the first job already reset the page).
--      * a jobless character of level 10 or under: her page becomes STR only, with every point of her level
--        (8 x (level - 1)); the number of points stays the same, only where they sit changes (the new rule for those levels).
--      * a jobless character above level 10: only her unspent points, up to the 72 of levels 2-10, are added to STR;
--        whatever she spent stays.
--      The rev is not moved (as allocate_stats does not move it): a world save on its way is never made stale. A client
--      that was open during the pass reads the row again at its next level-up (js/online/stats.js serverLevel).
-- No new errors. STAT_LOW is no longer raised by job_advance.
-- =====================================================================================================================

-- 1. no primary-stat requirement for any tier
create or replace function private.tier_primary(p_tier int) returns int
language sql immutable set search_path = ''
as $$ select 0 $$;
revoke all on function private.tier_primary(int) from public, anon, authenticated;

-- 2. a jobless page: the points of levels up to 10 in STR (only adds; the page as it should be after)
create or replace function private.jobless_str(p_level int, p_alloc jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare a jsonb := coalesce(p_alloc, '{}'::jsonb); spent int := 0; k text; left_ int; upto int; n int;
begin
  if jsonb_typeof(a) <> 'object' then a := '{}'::jsonb; end if;
  a := private.empty_alloc() || a; -- (every key there)
  foreach k in array private.stat_keys() loop spent := spent + private.alloc_of(a, k); end loop;
  left_ := private.stat_points_total(p_level) - spent;
  upto := private.stat_points_total(least(coalesce(p_level, 1), 10)) - spent;
  n := least(left_, upto);
  if n > 0 then a := jsonb_set(a, '{str}', to_jsonb(private.alloc_of(a, 'str') + n)); end if;
  return a;
end $$;
revoke all on function private.jobless_str(int, jsonb) from public, anon, authenticated;

create or replace function private.characters_jobless_str() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.active_job is null and (tg_op = 'INSERT' or new.level is distinct from old.level) then
    new.alloc := private.jobless_str(new.level, new.alloc);
  end if;
  return new;
end $$;
revoke all on function private.characters_jobless_str() from public, anon, authenticated;
drop trigger if exists characters_jobless_str on public.characters;
create trigger characters_jobless_str before insert or update of level on public.characters
  for each row execute function private.characters_jobless_str();

-- 3. existing characters (idempotent: a second run finds nothing to change)
update public.characters
   set alloc = private.empty_alloc() || jsonb_build_object('str', private.stat_points_total(level)), updated_at = now()
 where active_job is null and level <= 10
   and alloc is distinct from private.empty_alloc() || jsonb_build_object('str', private.stat_points_total(level));
update public.characters
   set alloc = private.jobless_str(level, alloc), updated_at = now()
 where active_job is null and level > 10
   and alloc is distinct from private.jobless_str(level, alloc);
