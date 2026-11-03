-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: ANOTHER PROFESSION'S SKILLS, AND EPIC / LEGENDARY PIECES CHANGE HANDS (Roy, r37).
-- Runs after 20261120120000_stats_gear_skills.sql (it replaces two of its functions, and functions of
-- 20261108120000_quest_items.sql and 20261115120000_bank_lease.sql). It can be run again.
--
--   1. "You can buy skills that aren't your profession's, but it shows a note that it's not your skill and asks if you
--      still want to buy." (r36 had made them unbuyable.) The game asks first (js/online/jobshops.js, skillprof.js); such a
--      skill is then hers, locked (grey) until that profession is her active job (js/online/jobs.js skillLock / fileSkill).
--      * private.job_kit_clean no longer drops another job's skills from a job's kit (20261120120000 did): what the page
--        sold or the server taught stays in every kit. What a kit may hold is still private.job_skill_kept (a skill paid on
--        the server must be in private.job_skill_learnt, a gift needs its tier, as before).
--      * learn_job_skill (the skills paid on the server) teaches another profession's skill too, judged by her standing in
--        THAT profession: its tier and path when she holds it (her second job; an archived one does not count), else job 1
--        and no path; her level, the quest, the fee as before. Before any profession: NO_JOB (the first oath pays back the
--        other professions' skills, rpc/job_refund, so a jobless character buys none). JOB_NOT_ACTIVE is gone. Staff as
--        before (anything, logged when it is not the active job's).
--   2. "Make sure you can obtain items that aren't of your job. The goal is a thriving trade."
--      An Epic or Legendary piece's id ends in '^e' / '^l' and a forged weapon's is 'f~pattern~level~grade~salt'; the trade
--      (private.trade_norm) and the bank (bank_deposit, bank_withdraw, private.account_bank) took ids of
--      [A-Za-z0-9_@.:-] only, so no Epic or Legendary piece, of any job, could be traded or banked (TRADE_INVALID,
--      BANK_INVALID). '^' and '~' are allowed now (js/online/trade.js and tradedev.js ID_RE alike). Nothing else changes.
-- New error: NO_JOB (learn_job_skill). Gone: JOB_NOT_ACTIVE from learn_job_skill (allocate_stats keeps its own).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- the item ids the trade and the bank take (one rule)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.item_id_ok(p_id text) returns boolean
language sql immutable set search_path = ''
as $$ select p_id is not null and p_id ~ '^[A-Za-z0-9_@.:~^-]{1,80}$' $$;
revoke all on function private.item_id_ok(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1a. a job's kit keeps every skill it may hold (job_skill_kept), of any profession (20261108130000_skill_economy.sql's rule)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.job_kit_clean(p_char uuid, p_jobs jsonb, w jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare kit jsonb; out_ jsonb := '{}'::jsonb; k text; v jsonb; kept jsonb; slots jsonb;
begin
  if jsonb_typeof(w) <> 'object' or jsonb_typeof(w #> '{hero,jobKit}') <> 'object' then return w; end if;
  kit := w #> '{hero,jobKit}';
  for k, v in select * from jsonb_each(kit) loop
    if jsonb_typeof(v) <> 'object' then out_ := out_ || jsonb_build_object(k, v); continue; end if;
    select coalesce(jsonb_agg(e.x order by e.i), '[]'::jsonb) into kept
      from jsonb_array_elements(case when jsonb_typeof(v -> 'skills') = 'array' then v -> 'skills' else '[]'::jsonb end) with ordinality e(x, i)
     where jsonb_typeof(e.x) <> 'string' or private.job_skill_kept(p_char, p_jobs, e.x #>> '{}');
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
-- 1b. learn_job_skill: another profession's skill by her standing in it
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.learn_job_skill(p_id uuid, p_rev int, p_skill text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cur public.characters; r public.characters; s private.job_skill_source; t int; pth text; jr jsonb; staff boolean;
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
    if cur.active_job is null then raise exception 'NO_JOB' using errcode = 'P0001'; end if; -- (a profession first)
    -- (Roy r37) her standing in the skill's own profession: the active one's, her second job's, else job 1 and no path
    jr := case when jsonb_typeof(cur.jobs -> s.job) = 'object' and coalesce((cur.jobs #>> array[s.job, 'archived'])::boolean, false) is not true
               then cur.jobs -> s.job else '{}'::jsonb end;
    t := coalesce((jr ->> 'tier')::int, 1);
    pth := jr ->> 'path';
    if t < s.tier then raise exception 'TIER_LOW' using errcode = 'P0001'; end if;
    if s.path is not null and pth is distinct from s.path then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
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

-- ---------------------------------------------------------------------------------------------------------------------
-- 2a. the trade: 20261108120000_quest_items.sql's trade_norm, with the ids of graded and forged pieces
-- ---------------------------------------------------------------------------------------------------------------------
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
       or jsonb_typeof(e -> 2) <> 'number' or (e ->> 0) not in ('i', 'w', 'g') or not private.item_id_ok(e ->> 1)
       or (e ->> 2)::numeric <> floor((e ->> 2)::numeric) or (e ->> 2)::numeric < 1 or (e ->> 2)::numeric > 9999
       or (e ->> 1) in ('drachma', 'lethe_water') then
      raise exception 'TRADE_INVALID' using errcode = 'P0001';
    end if;
    if (e ->> 1) = any (never) or (e ->> 1) like 'qi\_%' then raise exception 'TRADE_UNTRADEABLE' using errcode = 'P0001'; end if;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_array(k, id, n) order by k collate "C", id collate "C"), '[]'::jsonb) into arr
    from (select x ->> 0 k, x ->> 1 id, sum((x ->> 2)::int) n from jsonb_array_elements(coalesce(o -> 'i', '[]'::jsonb)) x group by 1, 2) s;
  if exists (select 1 from jsonb_array_elements(arr) x where (x ->> 2)::int > 9999) then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  return jsonb_build_object('d', d::bigint, 'i', arr);
end $$;
revoke all on function private.trade_norm(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2b. the bank: the same ids (20261115120000_bank_lease.sql's table check and its two calls)
-- ---------------------------------------------------------------------------------------------------------------------
alter table private.account_bank drop constraint if exists account_bank_item_id_check;
alter table private.account_bank add constraint account_bank_item_id_check check (private.item_id_ok(item_id));

create or replace function public.bank_deposit(p_char uuid, p_kind text, p_id text, p_n int, p_rev int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.characters; h jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_kind not in ('i', 'w', 'g') or not private.item_id_ok(p_id) or p_n is null or p_n < 1 or p_n > private.bank_cap(p_kind) then raise exception 'BANK_INVALID' using errcode = 'P0001'; end if;
  if p_id = any (private.trade_untradeable()) or p_id in ('drachma', 'lethe_water', 'val_dress', 'battle_dress') then raise exception 'ITEM_BOUND' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  if c.rev is distinct from p_rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  h := private.trade_take(c.world -> 'hero', jsonb_build_object('i', jsonb_build_array(jsonb_build_array(p_kind, p_id, p_n))));
  if h is null then raise exception 'NOT_ENOUGH' using errcode = 'P0001'; end if;
  perform private.bank_put(uid, p_kind, p_id, p_n);
  update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', h), rev = rev + 1, updated_at = now() where id = c.id;
  return jsonb_build_object('rev', c.rev + 1, 'bank', private.bank_view(uid));
end $$;

create or replace function public.bank_withdraw(p_char uuid, p_kind text, p_id text, p_n int, p_rev int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.characters; h jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_kind not in ('i', 'w', 'g') or not private.item_id_ok(p_id) or p_n is null or p_n < 1 or p_n > private.bank_cap(p_kind) then raise exception 'BANK_INVALID' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  if c.rev is distinct from p_rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  perform private.bank_pull(uid, p_kind, p_id, p_n);      -- NOT_ENOUGH when the bank does not have it
  h := private.trade_give(c.world -> 'hero', jsonb_build_object('i', jsonb_build_array(jsonb_build_array(p_kind, p_id, p_n))));
  update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', h), rev = rev + 1, updated_at = now() where id = c.id;
  return jsonb_build_object('rev', c.rev + 1, 'bank', private.bank_view(uid));
end $$;
revoke all on function public.bank_deposit(uuid, text, text, int, int), public.bank_withdraw(uuid, text, text, int, int) from public, anon;
grant execute on function public.bank_deposit(uuid, text, text, int, int), public.bank_withdraw(uuid, text, text, int, int) to authenticated;
