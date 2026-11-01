-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: STAFF (GM / ADMIN) PRIVILEGES AND THE STAFF-ONLY SERAPH SET (Roy, 31.10):
--   1. "From the start, the admin needs permissions for all the codes in the game."
--   2. "Whoever is GM or ADMIN can wear the clothes of all the jobs."
--   3. "Clothes that only GM or ADMIN can wear: clothes that make you look like an angel, with huge wings and a pair of
--       weapons made of light."
-- Runs after 20261113120000_character_roles.sql (it wraps that file's save_character_world once more). It can be run again.
--
-- WHO IS STAFF: ONE helper, private.staff_role(uid, character default null) -> 'admin' | 'gm' | null, built on the
-- per-character roles (public.characters.role, set only by the owner; powers only while that character is played).
-- Every staff decision below (and the game's, through public.staff_role()) goes through it:
--   with a character: 'admin' when private.admin_for(uid, character) (unlocked by "/admin <code>", that character played
--                     now, its role 'admin'); 'gm' when that character's role is 'gm' or 'admin' (a locked admin); else null
--   with none:        the same for the character played now (private.active_role / public.is_admin)
-- private.is_staff(uid, character) = role is not null; private.is_admin_role(uid, character) = role = 'admin'.
--
-- What changes:
--   1. THE CODES ONLINE (js/cheats.js, js/online/staff.js): public.admin_code(character, code), unlocked admins only
--      (NOT_ADMIN): the game asks it before a code takes effect. MAX also sets the character's level to 300 here, on the
--      server (the client never names its own level); every code is logged in private.admin_log. The codes' other effects
--      on saved state already need the admin on the server: report_progress takes any level, EXP and drachmas from an
--      unlocked admin (logged), and the world save of a staff character is not checked by the anticheat (3).
--   2. THE WARDROBE: the game has no job lock on armour (only the item level, and a weapon of another job hits weaker and
--      casts no skills); staff wear any piece and wield any weapon at any level with no penalty (client). On the server
--      the one rule that judged what is worn, the anticheat's equip_level (over-level gear worn => ban), never runs for
--      staff: the world save of a staff character skips the anticheat (it skipped it for unlocked admins only), and
--      ac_flag already never flags a GM / unlocked admin.
--   3. THE SERAPH SET (js/online/staff.js; ids 'sa_staff_*': halo, robe, sandals, wings, twin light blades): staff only.
--        * public.staff_outfit(character): staff only (NOT_STAFF), logs, and answers the set's ids; the game then gives them
--          ("/angel" in the chat, the admin panel's button).
--        * a save of a NON-staff character that holds any sa_staff_* (worn, in the satchel, spare copies) loses it on the
--          server (private.staff_strip) and is flagged 'staff_item' (medium; the rules table: alert, never a ban: a staff
--          character may have traded or tossed it to them). Staff are never flagged for it.
--        * public.staff_characters(ids): which of these characters are staff, for the other pages: a figure is drawn
--          wearing the set only when its character is staff (js/online/staff.js; a forged presence shows nothing).
--   4. THE STAFF'S CHAT COMMANDS (coordinator, for Roy): staff_max (/max: level 300, every stat at the level-300 total),
--      staff_learn_all (/skill: every job skill and the game's others learnt), staff_command (/tp x z, /tp <name>: summon,
--      /tp to <name>: goto, /kill <name>; the target's page obeys only the server's 'staff_cmd' on its player: topic).
--      /inventory is staff_outfit. All staff only, all logged in private.admin_log.
-- New functions: staff_role(), admin_code(uuid, text), staff_outfit(uuid), staff_characters(uuid[]), staff_max(uuid),
--   staff_learn_all(uuid, text[]), staff_command(text, text, jsonb).
-- tests/staff.mjs checks every rule here.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- who is staff: the ONE helper
-- ---------------------------------------------------------------------------------------------------------------------
drop function if exists private.is_staff(uuid);
drop function if exists private.is_admin_role(uuid);
drop function if exists private.staff_role(uuid);
create or replace function private.staff_role(p_uid uuid, p_char uuid default null) returns text
language sql stable security definer set search_path = ''
as $$ select case
  when p_uid is null then null
  when private.admin_for(p_uid, coalesce(p_char, private.active_character(p_uid))) then 'admin'
  when private.char_is_gm(p_uid, p_char) then 'gm'
  end $$;
revoke all on function private.staff_role(uuid, uuid) from public, anon, authenticated;

create or replace function private.is_staff(p_uid uuid, p_char uuid default null) returns boolean
language sql stable security definer set search_path = ''
as $$ select private.staff_role(p_uid, p_char) is not null $$;
revoke all on function private.is_staff(uuid, uuid) from public, anon, authenticated;

create or replace function private.is_admin_role(p_uid uuid, p_char uuid default null) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.staff_role(p_uid, p_char) = 'admin', false) $$;
revoke all on function private.is_admin_role(uuid, uuid) from public, anon, authenticated;

-- the signed-in player's role, for the game (js/online/staff.js)
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = ''
as $$ select private.staff_role(auth.uid()) $$;
revoke all on function public.staff_role() from public, anon, authenticated;
grant execute on function public.staff_role() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. the codes (js/cheats.js CODES)
-- ---------------------------------------------------------------------------------------------------------------------
-- {ok, code, level}. Errors: NOT_SIGNED_IN, NOT_ADMIN, NOT_FOUND (not her character), CODE_UNKNOWN.
create or replace function public.admin_code(p_id uuid, p_code text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c text := upper(btrim(coalesce(p_code, ''))); lvl int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select level into lvl from public.characters where id = p_id and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not private.is_admin_role(uid, p_id) then raise exception 'NOT_ADMIN' using errcode = 'P0001'; end if;
  if c not in ('10', '1', '20', 'MAX', 'UNDEAD', 'CD', 'MAP') then raise exception 'CODE_UNKNOWN' using errcode = 'P0001'; end if;
  if c = 'MAX' and lvl < 300 then
    update public.characters set level = 300, exp = 0, updated_at = now() where id = p_id;
    lvl := 300;
  end if;
  insert into private.admin_log (user_id, action, detail) values (uid, 'code', jsonb_build_object('character', p_id, 'code', c));
  return jsonb_build_object('ok', true, 'code', c, 'level', lvl);
end $$;
revoke all on function public.admin_code(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_code(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. the Seraph set
-- ---------------------------------------------------------------------------------------------------------------------
-- the set's ids (js/online/staff.js STAFF_SET; a graded / levelled form of one keeps the prefix)
create or replace function private.staff_items() returns text[]
language sql immutable set search_path = ''
as $$ select array['sa_staff_halo', 'sa_staff_robe', 'sa_staff_sandals', 'sa_staff_wings', 'sa_staff_blades']::text[] $$;
revoke all on function private.staff_items() from public, anon, authenticated;

create or replace function private.staff_item(p_id text) returns boolean
language sql immutable set search_path = ''
as $$ select coalesce(p_id ~ '^sa_staff_', false) $$;
revoke all on function private.staff_item(text) from public, anon, authenticated;

-- {ok, items}. Errors: NOT_SIGNED_IN, NOT_STAFF, NOT_FOUND.
create or replace function public.staff_outfit(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.characters where id = p_id and account_id = uid) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not private.is_staff(uid, p_id) then raise exception 'NOT_STAFF' using errcode = 'P0001'; end if;
  insert into private.admin_log (user_id, action, detail) values (uid, 'staff_outfit', jsonb_build_object('character', p_id));
  return jsonb_build_object('ok', true, 'items', to_jsonb(private.staff_items()), 'role', private.staff_role(uid, p_id));
end $$;
revoke all on function public.staff_outfit(uuid) from public, anon, authenticated;
grant execute on function public.staff_outfit(uuid) to authenticated;

-- which of these characters (at most 64) are staff (role gm or admin): the other pages draw the set only on them
create or replace function public.staff_characters(p_ids uuid[]) returns uuid[]
language sql stable security definer set search_path = ''
as $$ select coalesce(array_agg(c.id), '{}'::uuid[]) from public.characters c
       where auth.uid() is not null and c.id = any ((coalesce(p_ids, '{}'::uuid[]))[1:64]) and private.is_staff(c.account_id, c.id) $$;
revoke all on function public.staff_characters(uuid[]) from public, anon, authenticated;
grant execute on function public.staff_characters(uuid[]) to authenticated;

-- a non-staff character's saved world loses every sa_staff_* piece; returns the ids taken (empty: none)
create or replace function private.staff_strip(p_char uuid) returns text[]
language plpgsql volatile security definer set search_path = ''
as $$
declare w jsonb; h jsonb; took text[] := '{}'; k text; v jsonb; g jsonb := '{}'::jsonb; sp jsonb := '{}'::jsonb;
  arr jsonb; key text;
begin
  select c.world into w from public.characters c where c.id = p_char;
  if jsonb_typeof(w) <> 'object' or jsonb_typeof(w -> 'hero') <> 'object' then return took; end if;
  h := w -> 'hero';
  foreach key in array array['weapons', 'gearOwned', 'newWeapons', 'newGear'] loop
    if jsonb_typeof(h -> key) = 'array' then
      select coalesce(array_agg(x) filter (where private.staff_item(x)), '{}') || took into took
        from jsonb_array_elements_text(h -> key) x where jsonb_typeof(h -> key) = 'array';
      select coalesce(jsonb_agg(e.x order by e.i), '[]'::jsonb) into arr
        from jsonb_array_elements(h -> key) with ordinality e(x, i)
       where not (jsonb_typeof(e.x) = 'string' and private.staff_item(e.x #>> '{}'));
      h := jsonb_set(h, array[key], arr);
    end if;
  end loop;
  if jsonb_typeof(h -> 'spare') = 'object' then
    for k, v in select * from jsonb_each(h -> 'spare') loop
      if private.staff_item(k) then took := took || k; else sp := sp || jsonb_build_object(k, v); end if;
    end loop;
    h := jsonb_set(h, '{spare}', sp);
  end if;
  if jsonb_typeof(h -> 'gear') = 'object' then
    for k, v in select * from jsonb_each(h -> 'gear') loop
      if jsonb_typeof(v) = 'string' and private.staff_item(v #>> '{}') then took := took || (v #>> '{}'); g := g || jsonb_build_object(k, null);
      else g := g || jsonb_build_object(k, v); end if;
    end loop;
    h := jsonb_set(h, '{gear}', g);
  end if;
  if jsonb_typeof(h -> 'weapon') = 'string' and private.staff_item(h ->> 'weapon') then
    took := took || (h ->> 'weapon'); h := jsonb_set(h, '{weapon}', 'null'::jsonb);
  end if;
  if cardinality(took) > 0 then
    update public.characters set world = jsonb_set(world, '{hero}', h) where id = p_char;
    select coalesce(array_agg(distinct x), '{}') into took from unnest(took) x;
  end if;
  return took;
end $$;
revoke all on function private.staff_strip(uuid) from public, anon, authenticated;

-- the rules table: staff_item alerts the GMs, never bans (a tuned table keeps its own value)
update private.online_config set value = jsonb_set(value, '{rules,staff_item}', '"alert"')
 where key = 'anticheat' and jsonb_typeof(value -> 'rules') = 'object' and not (value -> 'rules' ? 'staff_item');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. the staff's chat commands (Roy 31.10, js/online/staff.js): /max, /skill, /inventory, /tp, /tp <name>, /tp to <name>,
--    /kill <name>. Every one is checked here (staff only: NOT_STAFF) and logged in private.admin_log.
-- ---------------------------------------------------------------------------------------------------------------------
-- /max: level 300 and every stat (the active job's page, characters.alloc) at the whole level-300 total of points.
-- {ok, level, alloc}. Errors: NOT_SIGNED_IN, NOT_STAFF, NOT_FOUND.
create or replace function public.staff_max(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); a jsonb; n int := private.stat_points_total(300);
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  perform 1 from public.characters where id = p_id and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not private.is_staff(uid, p_id) then raise exception 'NOT_STAFF' using errcode = 'P0001'; end if;
  select jsonb_object_agg(k, n) into a from unnest(private.stat_keys()) k;
  update public.characters set level = 300, exp = 0, alloc = a, updated_at = now() where id = p_id;
  insert into private.admin_log (user_id, action, detail) values (uid, 'staff_max', jsonb_build_object('character', p_id));
  return jsonb_build_object('ok', true, 'level', 300, 'alloc', a);
end $$;
revoke all on function public.staff_max(uuid) from public, anon, authenticated;
grant execute on function public.staff_max(uuid) to authenticated;

-- /skill: every job skill the server knows (private.job_skill_source, so the skill economy's fees and quests never strip
-- them: job_skill_kept) and the game's other skills it names (p_more, ids only) learnt. {ok, jobs, more}.
-- Errors: NOT_SIGNED_IN, NOT_STAFF, NOT_FOUND.
create or replace function public.staff_learn_all(p_id uuid, p_more text[] default '{}') returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); nj int; nm int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.characters where id = p_id and account_id = uid) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not private.is_staff(uid, p_id) then raise exception 'NOT_STAFF' using errcode = 'P0001'; end if;
  insert into private.job_skill_learnt (character_id, skill_id, source, fee)
    select p_id, x.skill_id, 'admin', 0 from private.job_skill_source x on conflict do nothing;
  get diagnostics nj = row_count;
  insert into public.character_skills (character_id, skill_id, source, source_ref)
    select p_id, s, 'admin', 'staff_learn_all' from unnest((coalesce(p_more, '{}'))[1:2000]) s where s ~ '^[a-z0-9_]{1,40}$'
    on conflict do nothing;
  get diagnostics nm = row_count;
  insert into private.admin_log (user_id, action, detail) values (uid, 'staff_learn_all', jsonb_build_object('character', p_id, 'jobs', nj, 'more', nm));
  return jsonb_build_object('ok', true, 'jobs', nj, 'more', nm);
end $$;
revoke all on function public.staff_learn_all(uuid, text[]) from public, anon, authenticated;
grant execute on function public.staff_learn_all(uuid, text[]) to authenticated;

-- /tp, /tp <name>, /tp to <name>, /kill <name>. p_kind: 'tp' (she moved herself: logged; p_detail {x, z}), 'summon' (the
-- target is told to come to {x, z, zone} of p_detail), 'goto' (answers where the target is: its saved {x, z}; the page
-- prefers what it sees live), 'kill' (the target is told to fall). The target hears it from the SERVER only (realtime.send
-- on its player:<character> topic, event 'staff_cmd', which no player can write; js/online/staff.js obeys only that).
-- {ok, kind, target, name, x, z}. Errors: NOT_SIGNED_IN, NOT_STAFF, KIND_INVALID, NO_SUCH_PLAYER, NOT_IN_WORLD, SELF, POS_INVALID.
create or replace function public.staff_command(p_kind text, p_target text default null, p_detail jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); me_name text; tc record; px numeric; pz numeric; d jsonb := coalesce(p_detail, '{}'::jsonb);
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if not private.is_staff(uid) then raise exception 'NOT_STAFF' using errcode = 'P0001'; end if;
  if p_kind not in ('tp', 'summon', 'goto', 'kill') then raise exception 'KIND_INVALID' using errcode = 'P0001'; end if;
  select c.name into me_name from private.rt_active a join public.characters c on c.id = a.character_id where a.account_id = uid;
  if p_kind in ('tp', 'summon') then
    if jsonb_typeof(d -> 'x') <> 'number' or jsonb_typeof(d -> 'z') <> 'number' then raise exception 'POS_INVALID' using errcode = 'P0001'; end if;
    px := (d ->> 'x')::numeric; pz := (d ->> 'z')::numeric;
    if abs(px) > 100000 or abs(pz) > 100000 then raise exception 'POS_INVALID' using errcode = 'P0001'; end if;
  end if;
  if p_kind = 'tp' then
    insert into private.admin_log (user_id, action, detail) values (uid, 'staff_tp', jsonb_build_object('x', px, 'z', pz));
    return jsonb_build_object('ok', true, 'kind', 'tp', 'x', px, 'z', pz);
  end if;
  select c.id, c.name, c.account_id, c.world into tc from public.characters c
   where lower(c.name) = lower(btrim(coalesce(p_target, ''))) order by c.updated_at desc limit 1;
  if tc.id is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  if tc.account_id = uid then raise exception 'SELF' using errcode = 'P0001'; end if;
  if not exists (select 1 from private.rt_active a where a.character_id = tc.id and a.at > now() - interval '1 day') then
    raise exception 'NOT_IN_WORLD' using errcode = 'P0001';
  end if;
  insert into private.admin_log (user_id, action, detail) values (uid, 'staff_' || p_kind, jsonb_build_object('target', tc.id, 'name', tc.name) || case when p_kind = 'summon' then jsonb_build_object('x', px, 'z', pz) else '{}'::jsonb end);
  if p_kind = 'summon' then
    perform realtime.send(jsonb_build_object('k', 'summon', 'x', px, 'z', pz, 'zone', d -> 'zone', 'by', coalesce(me_name, 'GM')), 'staff_cmd', 'player:' || tc.id::text, true);
  elsif p_kind = 'kill' then
    perform realtime.send(jsonb_build_object('k', 'kill', 'by', coalesce(me_name, 'GM')), 'staff_cmd', 'player:' || tc.id::text, true);
  end if;
  return jsonb_build_object('ok', true, 'kind', p_kind, 'target', tc.id, 'name', tc.name,
    'x', case when jsonb_typeof(tc.world -> 'pos' -> 0) = 'number' then tc.world -> 'pos' -> 0 end,
    'z', case when jsonb_typeof(tc.world -> 'pos' -> 1) = 'number' then tc.world -> 'pos' -> 1 end);
end $$;
revoke all on function public.staff_command(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.staff_command(text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the world save (20261113120000_character_roles.sql's wrapper): a non-staff character loses staff pieces first
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.save_character_world(p_id uuid, p_world jsonb, p_rev int) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); old_w jsonb; lvl int; r int; took text[];
begin
  -- (the row locked first, so the world compared with is the one this save replaces)
  select c.world, c.level into old_w, lvl from public.characters c where c.id = p_id and c.account_id = uid for update;
  r := private.ac_save_world_inner(p_id, p_world, p_rev); -- (its own checks and errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, ...)
  if not private.is_staff(uid, p_id) then
    took := private.staff_strip(p_id);
    if cardinality(took) > 0 then
      perform private.ac_flag(uid, p_id, 'staff_item', 'medium', jsonb_build_object('ids', to_jsonb(took[1:20])), 'save');
    end if;
  end if;
  -- (as 20261113120000_character_roles.sql: the anticheat skips an unlocked admin; ac_flag never flags a GM / ADMIN character)
  if not private.admin_for(uid, p_id) then perform private.ac_check_save(uid, p_id, old_w, lvl); end if;
  return r;
end $$;
revoke all on function public.save_character_world(uuid, jsonb, int) from public, anon, authenticated;
grant execute on function public.save_character_world(uuid, jsonb, int) to authenticated;
