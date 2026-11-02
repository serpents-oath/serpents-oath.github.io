-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: STATS AND SKILLS BY PROFESSION (Roy, r36).
-- Runs after 20261119120000_bank_companion.sql (it replaces functions of 20261102130000_jobs_places.sql and
-- 20261108130000_skill_economy.sql). It can be run again.
--
--   1. "The STATS system doesn't work: it raises STR and DEX by itself, every time."
--      The game asked rpc/auto_allocate_stats every 2 s for a jobless character with unspent points (js/online/jobs.js), and the
--      server spent them in the normal split (STR, DEX, VIT): every level's points, and every point a Water of Lethe gave back,
--      went there by themselves. And the one-time pass of 20261102130000_jobs_places.sql ran again each time setup.sql was
--      pasted. The points are the player's alone now: auto_allocate_stats refuses (AUTO_ALLOC_OFF) for every client, old or
--      new; the one-time pass is gone from that file; only rpc/allocate_stats (the player's own Confirm) spends points.
--      Nothing already spent is changed (a Water of Lethe gives points back as before).
--
--   2. "Make it impossible to buy skills that aren't of your profession."
--      learn_job_skill (the skills paid on the server) already refuses a skill whose job is not the active one
--      (JOB_NOT_ACTIVE). What the server did not judge was the saved kits: a skill sold in the page (a hall's job-1 skill, a
--      trader's) was kept in any job's kit. private.job_kit_clean now also drops, from the kit of a job, every job skill of
--      ANOTHER job (private.job_skill_source.job), so such a skill never survives a save. The jobless kit ('none') and skills
--      in no job's table (general skills: Dash, a mount's call, Switch Main) are untouched. STAFF (GM / ADMIN,
--      private.is_staff) keep every skill in every kit, and learn_job_skill lets staff learn any job's skill (logged).
--
--   3. Equipment stat requirements (Roy r36, MapleStory Classic) are the game's (js/online/balance.js gearNeeds,
--      js/online/jobs.js): equipping is not an RPC, and the only server rule on what is worn is the anticheat's item level.
--      Nothing here: a worn piece made before the rule must stay on (see PROGRESSION.md, "Equipment stat requirements").
-- New error: AUTO_ALLOC_OFF.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. no more automatic stat points
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.auto_allocate_stats(p_id uuid, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  raise exception 'AUTO_ALLOC_OFF' using errcode = 'P0001'; -- (Roy r36: the player spends her own points, rpc/allocate_stats)
end $$;
revoke all on function public.auto_allocate_stats(uuid, int) from public, anon, authenticated;
grant execute on function public.auto_allocate_stats(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2a. a job's kit holds only that job's skills (and the general ones); staff keep everything
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.job_skill_of_kit(p_kit text, p_skill text) returns boolean
language sql stable security definer set search_path = ''
as $$ select p_kit not in ('warrior', 'archer', 'rogue', 'mage')
  or not exists (select 1 from private.job_skill_source x where x.skill_id = p_skill and x.job is distinct from p_kit) $$;
revoke all on function private.job_skill_of_kit(text, text) from public, anon, authenticated;

create or replace function private.job_kit_clean(p_char uuid, p_jobs jsonb, w jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare kit jsonb; out_ jsonb := '{}'::jsonb; k text; v jsonb; kept jsonb; slots jsonb; staff boolean := private.is_staff(auth.uid(), p_char);
begin
  if jsonb_typeof(w) <> 'object' or jsonb_typeof(w #> '{hero,jobKit}') <> 'object' then return w; end if;
  kit := w #> '{hero,jobKit}';
  for k, v in select * from jsonb_each(kit) loop
    if jsonb_typeof(v) <> 'object' then out_ := out_ || jsonb_build_object(k, v); continue; end if;
    select coalesce(jsonb_agg(e.x order by e.i), '[]'::jsonb) into kept
      from jsonb_array_elements(case when jsonb_typeof(v -> 'skills') = 'array' then v -> 'skills' else '[]'::jsonb end) with ordinality e(x, i)
     where jsonb_typeof(e.x) <> 'string'
        or (private.job_skill_kept(p_char, p_jobs, e.x #>> '{}') and (staff or private.job_skill_of_kit(k, e.x #>> '{}')));
    v := v || jsonb_build_object('skills', kept);
    if jsonb_typeof(v -> 'ult') = 'string' and not (kept ? (v ->> 'ult')) then v := v || jsonb_build_object('ult', null); end if;
    if jsonb_typeof(v -> 'slots') = 'array' then
      select coalesce(jsonb_agg(case when jsonb_typeof(e.x) = 'string' and not (kept ? (e.x #>> '{}')) then 'null'::jsonb else e.x end order by e.i), '[]'::jsonb) into slots
        from jsonb_array_elements(v -> 'slots') with ordinality e(x, i);
      v := v || jsonb_build_object('slots', slots);
    end if;
    out_ := out_ || jsonb_build_object(k, v);
  end loop;
  return jsonb_set(w, '{hero,jobKit}', out_);
end $$;
revoke all on function private.job_kit_clean(uuid, jsonb, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2b. learn_job_skill (20261108130000_skill_economy.sql), the same checks; staff may learn any job's skill (logged)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.learn_job_skill(p_id uuid, p_rev int, p_skill text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; s private.job_skill_source; t int; staff boolean;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  select * into s from private.job_skill_source x where x.skill_id = p_skill;
  if not found or not s.sold or s.src = 'hall' then raise exception 'SKILL_NOT_SOLD' using errcode = 'P0001'; end if; -- (a hall's job-1 skill is the page's)
  if not s.open then raise exception 'LESSON_NOT_READY' using errcode = 'P0001'; end if;
  staff := private.is_staff(uid, p_id);
  if not staff then
    if cur.active_job is distinct from s.job then raise exception 'JOB_NOT_ACTIVE' using errcode = 'P0001'; end if; -- (her profession only)
    t := coalesce((cur.jobs #>> array[s.job, 'tier'])::int, 1);
    if t < s.tier then raise exception 'TIER_LOW' using errcode = 'P0001'; end if;
    if s.path is not null and (cur.jobs #>> array[s.job, 'path']) is distinct from s.path then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
    if cur.level < s.lvl then raise exception 'LEVEL_LOW' using errcode = 'P0001'; end if;
  elsif cur.active_job is distinct from s.job then
    insert into private.admin_log (user_id, action, detail) values (uid, 'learn_job_skill_staff',
      jsonb_build_object('character', p_id, 'skill', p_skill, 'job', s.job, 'active', cur.active_job));
  end if;
  if s.quest is not null and not private.quest_done(cur.world, s.quest) then
    if not public.is_admin() and not staff then raise exception 'QUEST_NEEDED' using errcode = 'P0001'; end if;
    insert into private.admin_log (user_id, action, detail) values (uid, 'learn_job_skill_no_quest',
      jsonb_build_object('character', p_id, 'skill', p_skill, 'quest', s.quest));
  end if;
  if exists (select 1 from private.job_skill_learnt l where l.character_id = p_id and l.skill_id = p_skill) then
    raise exception 'SKILL_KNOWN' using errcode = 'P0001'; end if;
  if cur.drachma < s.price then raise exception 'NO_DRACHMA' using errcode = 'P0001'; end if;
  insert into private.job_skill_learnt (character_id, skill_id, source, fee) values (p_id, p_skill, 'learn', s.price);
  update public.characters set drachma = drachma - s.price, updated_at = now() where id = p_id returning * into r;
  return private.job_view(r) || jsonb_build_object('fee', s.price, 'skill', p_skill, 'drachma', r.drachma);
end $$;
revoke all on function public.learn_job_skill(uuid, int, text) from public, anon, authenticated;
grant execute on function public.learn_job_skill(uuid, int, text) to authenticated;
