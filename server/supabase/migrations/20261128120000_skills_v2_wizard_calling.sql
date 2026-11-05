-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: SKILLS V2, THE WIZARD'S CALLING (Roy 05.11). Only the wizard splits: at the job-2
-- advancement she is asked once, for good, Damage (Hecate) or Buffs and heals (Asclepius); from job 2 on she learns only her
-- calling's core nodes (PATH_LOCKED otherwise; js/skillsv2/catalog.js pathOpen). Should the calling ever change (an old page's
-- priest), the nodes of the calling she left (job 2 and up) go, free; job 1's are both callings' and stay.
-- Run after 20261125120000_skills_v2_points.sql (already applied). Replaces two private functions; no table changes.
-- Test: tests/skillsv2_sql.mjs.
-- =====================================================================================================================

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

revoke all on function private.v2_learn_problem(public.characters, text, boolean) from public, anon, authenticated;
