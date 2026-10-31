-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: A ROLE PER CHARACTER (Roy, 31.10: "Why don't we simply make it so that inside Supabase
-- there's an option for each character to set whether it is NORMAL, GM or ADMIN?")
-- Runs after every earlier migration (it replaces some functions of 20261026120000_phase_b.sql and of the three anticheat
-- files). It can be run again.
--
-- THE ROLE. public.characters.role, of the enum public.player_role ('normal' | 'gm' | 'admin'), default 'normal'. In the
-- Supabase Dashboard: Table Editor -> characters -> the role column is a dropdown. A change there takes effect at once
-- (every check reads the column; nothing else to run).
--
-- WHAT A ROLE GIVES, AND ONLY WHILE PLAYING THAT CHARACTER. "The character played now" is private.rt_active: the character
-- the account last entered the world with (rt_hello, on entering from the sanctuary). For a call that names a character
-- (a world save, a flag on a character, a kick) the role of THAT character is used.
--   normal  nothing.
--   gm      what a GM had (20261110160000_anticheat_ban_policy.sql, 4): never flagged / banned, the in-game ban alerts,
--           /flags /bans /unban (admin_anticheat_*), the GM's ac_is_gm().
--   admin   all of a GM's, and may unlock admin with the code ("/admin <code>", admin_unlock); once unlocked: /drop, the
--           admin functions (require_admin: admin_set_level, admin_set_drachma, ...), the quest / pace / kit bypasses
--           (public.is_admin()).
-- profiles.is_admin now means only "the code was typed while playing an ADMIN character". It is ended (set false):
--   * by this file, for every account not playing an ADMIN character when it runs (so: /admin <code> again after the role is set);
--   * when that account's character is changed from 'admin' to anything else (the dropdown, admin_allow_remove);
--   * when the account enters the world with a character that is not 'admin' (rt_active changes);
--   * by /admin off (admin_lock), as before.
-- And public.is_admin() is true only while it is set AND the character played now is 'admin', so even a stale flag gives
-- nothing to another character.
-- NO ACTIVE CHARACTER (never entered the world, or kicked out of it): no role power at all (is_admin, ac_is_gm false;
-- admin_unlock answers NOT_ALLOWED). A flag with no character falls back to the character played now, else no power.
--
-- NOBODY BUT THE OWNER CHANGES A ROLE. Players have no write on public.characters at all (only select of their own rows; no
-- one else's are readable), and a trigger refuses any change of role (or a new character with a role other than 'normal')
-- that comes from the API (a JWT of anon / authenticated, also through a SECURITY DEFINER function, which runs as postgres)
-- or from a signed-in player: ROLE_READ_ONLY. The Table Editor and the SQL Editor (postgres / supabase_admin, no JWT) and the
-- service_role key may.
--
-- THE TOP LIST (leaderboard_top: the website's hall of fame) ranks only 'normal' characters of accounts on neither old list.
--
-- THE OLD ACCOUNT LISTS (private.admin_accounts, private.gm_accounts) give no power any more (only leaderboard_top reads them). Their SQL functions
-- stay, as conveniences that now set roles (SQL Editor / service_role only, as before):
--   admin_allow_add('Adam')        that character -> 'admin';      admin_allow_add('username')  every character of the account
--   admin_allow_remove(name)       those of them that are 'admin' -> 'normal' (the unlocked admin goes with it)
--   admin_gm_add(name)             those that are 'normal' -> 'gm' (an 'admin' stays 'admin'); a ban in force is lifted
--   admin_gm_remove(name)          those that are 'gm' -> 'normal'
--   admin_allow_list(), admin_gm_list()   the 'admin' / 'gm' characters
-- One time only, when the column is first made: every character of an account in private.gm_accounts becomes 'gm' (a GM
-- keeps being safe from bans). Accounts in private.admin_accounts are NOT made 'admin' on all their characters: which of
-- them is the admin is the owner's choice (the dropdown), so until then they unlock nothing.
--
-- THE OWNER'S OVERVIEW: the view private.users_overview (schema private: not reachable through the API; in the Table
-- Editor pick the schema "private"): username, account created, slot, character, level, role, last entered the world, last
-- saved, playing now, admin unlocked; by account, then slot.
--
-- NOTE: running an earlier anticheat file again ALONE puts its own versions of the replaced functions back until this file
-- runs again; setup.sql always runs all of them, in order. tests/roles_sql.mjs checks this file.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- the type and the column (and, the first time only, the GMs of the old list)
-- ---------------------------------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'player_role') then
    create type public.player_role as enum ('normal', 'gm', 'admin');
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'characters' and column_name = 'role') then
    alter table public.characters add column role public.player_role not null default 'normal';
    if to_regclass('private.gm_accounts') is not null then
      update public.characters c set role = 'gm' where exists (select 1 from private.gm_accounts g where g.account_id = c.account_id);
    end if;
  end if;
end $$;
comment on type public.player_role is 'A character''s role: normal | gm | admin (20261113120000_character_roles.sql)';
comment on column public.characters.role is 'normal | gm | admin. Set by the owner only (Table Editor / SQL); powers apply only while playing this character.';
create index if not exists characters_role on public.characters (role) where role <> 'normal';

-- players never write it (the table is select-only for them already; said again for this column)
revoke insert (role), update (role) on public.characters from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the guard: only the owner's tools change a role
-- ---------------------------------------------------------------------------------------------------------------------
-- true for the Table Editor / SQL Editor (postgres, supabase_admin) and the service_role key; false for anything that comes
-- with a player's JWT (anon / authenticated, also inside a SECURITY DEFINER function) or as a signed-in player
create or replace function private.role_write_allowed() returns boolean
language plpgsql stable set search_path = ''
as $$
declare claims jsonb; r text;
begin
  if current_user in ('anon', 'authenticated') or session_user in ('anon', 'authenticated') then return false; end if;
  begin claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb; exception when others then claims := null; end;
  r := coalesce(claims ->> 'role', '');
  if r in ('anon', 'authenticated') then return false; end if;
  if r = 'service_role' then return true; end if;
  if auth.uid() is not null then return false; end if;
  return true;
end $$;
revoke all on function private.role_write_allowed() from public, anon, authenticated;

create or replace function private.characters_role_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.role is distinct from 'normal'::public.player_role and not private.role_write_allowed() then
      raise exception 'ROLE_READ_ONLY' using errcode = '42501';
    end if;
  elsif new.role is distinct from old.role and not private.role_write_allowed() then
    raise exception 'ROLE_READ_ONLY' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.characters_role_guard() from public, anon, authenticated;
drop trigger if exists characters_role_guard on public.characters;
create trigger characters_role_guard before insert or update of role on public.characters for each row execute function private.characters_role_guard();

-- a character that stops being 'admin' takes the account's unlocked admin with it, at once
create or replace function private.characters_role_changed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'admin' and new.role is distinct from old.role then
    update public.profiles set is_admin = false where id = new.account_id and is_admin;
  end if;
  insert into private.admin_log (user_id, action, detail)
    values (null, 'role', jsonb_build_object('character', new.id, 'name', new.name, 'account', new.account_id, 'from', old.role, 'to', new.role));
  return null;
end $$;
revoke all on function private.characters_role_changed() from public, anon, authenticated;
drop trigger if exists characters_role_changed on public.characters;
create trigger characters_role_changed after update of role on public.characters for each row
  when (old.role is distinct from new.role) execute function private.characters_role_changed();

-- ---------------------------------------------------------------------------------------------------------------------
-- whose role counts
-- ---------------------------------------------------------------------------------------------------------------------
-- the character this account plays now (the last rt_hello), or null
create or replace function private.active_character(p_uid uuid) returns uuid
language sql stable security definer set search_path = ''
as $$ select c.id from private.rt_active a join public.characters c on c.id = a.character_id and c.account_id = a.account_id
       where p_uid is not null and a.account_id = p_uid $$;
revoke all on function private.active_character(uuid) from public, anon, authenticated;

-- the role of the character this account plays now ('normal' when none)
create or replace function private.active_role(p_uid uuid) returns public.player_role
language sql stable security definer set search_path = ''
as $$ select coalesce((select c.role from private.rt_active a join public.characters c on c.id = a.character_id and c.account_id = a.account_id
                        where p_uid is not null and a.account_id = p_uid), 'normal'::public.player_role) $$;
revoke all on function private.active_role(uuid) from public, anon, authenticated;

-- a GM's powers, for a call about one character of this account: that character's role; with no character, the one
-- played now; else none
create or replace function private.char_is_gm(p_uid uuid, p_char uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select p_uid is not null and case
         when p_char is not null then coalesce((select c.role in ('gm', 'admin') from public.characters c where c.id = p_char and c.account_id = p_uid), false)
         else private.active_role(p_uid) in ('gm', 'admin') end $$;
revoke all on function private.char_is_gm(uuid, uuid) from public, anon, authenticated;

-- a GM (20261110160000_anticheat_ban_policy.sql's, by role): the character played now is 'gm' or 'admin'
create or replace function private.ac_is_gm(p_uid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select p_uid is not null and private.active_role(p_uid) in ('gm', 'admin') $$;
revoke all on function private.ac_is_gm(uuid) from public, anon, authenticated;

-- admin (phase_b's, by role): the code was typed AND the character played now is 'admin'
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false) and private.active_role(auth.uid()) = 'admin' $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = 'P0001'; end if;
  return uid;
end $$;
revoke all on function private.require_admin() from public, anon, authenticated;

-- admin for a call about one character: unlocked, that character is 'admin' and it is the one played now
create or replace function private.admin_for(p_uid uuid, p_char uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select p_uid is not null and p_char is not null
         and coalesce((select p.is_admin from public.profiles p where p.id = p_uid), false)
         and private.active_character(p_uid) = p_char
         and coalesce((select c.role = 'admin' from public.characters c where c.id = p_char and c.account_id = p_uid), false) $$;
revoke all on function private.admin_for(uuid, uuid) from public, anon, authenticated;

-- entering the world with a character that is not 'admin' ends the unlocked admin (it was typed for another character)
create or replace function private.rt_active_role_follow() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.character_id is distinct from old.character_id)
     and coalesce((select c.role from public.characters c where c.id = new.character_id), 'normal') <> 'admin' then
    update public.profiles set is_admin = false where id = new.account_id and is_admin;
  end if;
  return null;
end $$;
revoke all on function private.rt_active_role_follow() from public, anon, authenticated;
drop trigger if exists rt_active_role_follow on private.rt_active;
create trigger rt_active_role_follow after insert or update on private.rt_active for each row execute function private.rt_active_role_follow();

-- (and every unlock of before whose account is not playing an ADMIN character now ends here: typed again once it is)
update public.profiles p set is_admin = false where p.is_admin and private.active_role(p.id) <> 'admin';

-- ---------------------------------------------------------------------------------------------------------------------
-- the unlock (20261110180000_anticheat_rules.sql's, with the role of the character played now in place of the account list):
-- {ok:true} | {ok:false, error:'NOT_ALLOWED'} (the character played now is not 'admin', or none: the code is not compared,
-- no try counted) | {ok:false, error:'WRONG_CODE', tries_left} | {ok:false, error:'RATE_LIMITED', retry_after_s}
-- | {ok:false, error:'NOT_CONFIGURED' | 'NOT_SIGNED_IN'}
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_unlock(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lim jsonb := private.admin_limits();
  win interval := make_interval(mins => (lim ->> 'window_min')::int);
  h text; mine int; everyone int; oldest timestamptz;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN'); end if;
  if not exists (select 1 from public.profiles where id = uid) then return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN'); end if;
  if private.active_role(uid) <> 'admin' then
    update public.profiles set is_admin = false where id = uid and is_admin;
    return jsonb_build_object('ok', false, 'error', 'NOT_ALLOWED');
  end if;
  perform pg_advisory_xact_lock(hashtext('serpents-oath:admin_unlock')); -- one try at a time, so the counts hold
  if exists (select 1 from public.profiles where id = uid and is_admin) then return jsonb_build_object('ok', true, 'already', true); end if;
  select count(*) into mine from private.admin_attempts where user_id = uid and not ok and at > now() - win;
  select count(*) into everyone from private.admin_attempts where not ok and at > now() - win;
  if mine >= (lim ->> 'per_user')::int or everyone >= (lim ->> 'global')::int then
    select min(at) into oldest from private.admin_attempts
      where not ok and at > now() - win and (user_id = uid or everyone >= (lim ->> 'global')::int);
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED',
      'retry_after_s', greatest(1, ceil(extract(epoch from (oldest + win - now())))::int));
  end if;
  select code_hash into h from private.admin_secret where id;
  if h is null then return jsonb_build_object('ok', false, 'error', 'NOT_CONFIGURED'); end if;
  if p_code is not null and char_length(p_code) between 1 and 200 and extensions.crypt(p_code, h) = h then
    update public.profiles set is_admin = true where id = uid;
    insert into private.admin_attempts (user_id, ok) values (uid, true);
    insert into private.admin_log (user_id, action, detail) values (uid, 'unlock', jsonb_build_object('character', private.active_character(uid)));
    return jsonb_build_object('ok', true);
  end if;
  insert into private.admin_attempts (user_id, ok) values (uid, false);
  return jsonb_build_object('ok', false, 'error', 'WRONG_CODE', 'tries_left', greatest(0, (lim ->> 'per_user')::int - mine - 1));
end $$;
revoke all on function public.admin_unlock(text) from public, anon;
grant execute on function public.admin_unlock(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the world save (20261110140000_anticheat.sql's wrapper): the checks are skipped only for an unlocked ADMIN character
-- saving itself while it is the one played
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.save_character_world(p_id uuid, p_world jsonb, p_rev int) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); old_w jsonb; lvl int; r int;
begin
  -- (the row locked first, so the world compared with is the one this save replaces)
  select c.world, c.level into old_w, lvl from public.characters c where c.id = p_id and c.account_id = uid for update;
  r := private.ac_save_world_inner(p_id, p_world, p_rev); -- (its own checks and errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, ...)
  if not private.admin_for(uid, p_id) then perform private.ac_check_save(uid, p_id, old_w, lvl); end if;
  return r;
end $$;
revoke all on function public.save_character_world(uuid, jsonb, int) from public, anon, authenticated;
grant execute on function public.save_character_world(uuid, jsonb, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the anticheat by the flagged character's role (the anticheat files' functions, one line changed in each)
-- ---------------------------------------------------------------------------------------------------------------------
-- a world save's flag: never for a GM or ADMIN character (the flagged one; with none, the one played now)
create or replace function private.ac_flag(p_uid uuid, p_char uuid, p_kind text, p_sev text, p_detail jsonb, p_source text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare fid bigint;
begin
  if p_uid is not null and private.char_is_gm(p_uid, p_char) then return false; end if; -- (a GM or ADMIN character is never checked)
  if exists (select 1 from private.anticheat_flags f
              where f.kind = p_kind and f.at > now() - make_interval(secs => private.ac_num('throttle_s', 600))
                and (case when p_char is null then f.account_id = p_uid and f.character_id is null else f.character_id = p_char end)
                and private.ac_rank(f.severity) >= private.ac_rank(p_sev)) then
    return false;
  end if;
  insert into private.anticheat_flags (account_id, character_id, kind, severity, source, detail)
    values (p_uid, p_char, p_kind, p_sev, p_source, coalesce(p_detail, '{}'::jsonb))
    returning id into fid;
  perform private.ac_respond(fid);
  return true;
end $$;
revoke all on function private.ac_flag(uuid, uuid, text, text, jsonb, text) from public, anon, authenticated;

-- the response to a flag (20261110180000_anticheat_rules.sql's): nothing for a GM or ADMIN character
create or replace function private.ac_respond(p_flag bigint) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f private.anticheat_flags; cfg jsonb := private.ac_cfg(); mode text := coalesce(private.ac_cfg() ->> 'ban_on', 'rules');
  act text := 'alert'; ban boolean := false; nm text; ch uuid; mins numeric; till timestamptz; gms int := 0; r record; al jsonb;
  emails text[]; mail boolean; bc boolean := false; nid bigint; ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select * into f from private.anticheat_flags where id = p_flag;
  if f.id is null or f.account_id is null or f.severity = 'info' then return; end if;
  if private.char_is_gm(f.account_id, f.character_id) then return; end if; -- (roles: the flagged character's own role)
  if private.ac_kicked_uid(f.account_id) then return; end if; -- (already out: logged; the GMs were told when it began)

  if mode = 'rules' then
    act := private.ac_action(f.kind, f.severity, f.source);
  elsif mode = 'off' then
    act := 'alert';
  elsif f.source in ('save', 'progress') then -- (the earlier modes, kept for tuning: server_any | server_high | critical)
    if mode = 'server_any' then act := 'ban';
    elsif mode = 'server_high' and private.ac_rank(f.severity) >= private.ac_rank('high') then act := 'ban';
    elsif mode = 'critical' and f.severity = 'critical' then perform private.ac_enforce(f.account_id, f.character_id);
    end if;
  end if;
  if act = 'log' then return; end if;
  ban := act = 'ban' and private.ac_on('auto_kick', true);

  select c.name into nm from public.characters c where c.id = f.character_id;
  if nm is null then select p.username into nm from public.profiles p where p.id = f.account_id; end if;
  nm := coalesce(nm, '?');

  if ban then
    mins := case when jsonb_typeof(cfg -> 'ban_minutes') = 'number' and (cfg ->> 'ban_minutes')::numeric > 0 then (cfg ->> 'ban_minutes')::numeric end;
    till := case when mins is null then 'infinity'::timestamptz else now() + make_interval(secs => mins * 60) end;
    insert into private.anticheat_kicks (account_id, until, reason) values (f.account_id, till, 'anticheat: ' || f.kind);
    insert into private.chat_mutes (account_id, until, reason, set_by) values (f.account_id, till, 'anticheat', null)
      on conflict (account_id) do update set until = greatest(chat_mutes.until, excluded.until), reason = excluded.reason, set_by = null, set_at = now();
    select a.character_id into ch from private.rt_active a where a.account_id = f.account_id;
    delete from private.rt_active where account_id = f.account_id;
    insert into private.anticheat_flags (account_id, character_id, kind, severity, source, detail)
      values (f.account_id, f.character_id, 'auto_ban', 'info', 'auto', jsonb_build_object('flag', f.id, 'offence', f.kind, 'minutes', mins));
    if ch is not null then
      perform realtime.send(jsonb_build_object('k', f.kind, 'min', mins, 'at', ms), 'ac_ban', 'player:' || ch::text, true);
    end if;
    if private.ac_on('broadcast', true) then
      perform realtime.send(jsonb_build_object('n', nm, 'k', f.kind, 'min', mins, 'at', ms), 'ac_ban', 'chat:global', true);
      bc := true;
    end if;
  end if;

  if private.ac_on('alert_gms', true) then
    al := jsonb_build_object('id', f.id, 'n', nm, 'c', f.character_id, 'k', f.kind, 'sev', f.severity, 'src', f.source,
      'ban', ban, 'min', mins, 'detail', f.detail, 'at', ms);
    for r in select a.character_id from private.rt_active a where a.at > now() - interval '1 day' and private.ac_is_gm(a.account_id) loop
      perform realtime.send(al, 'ac_alert', 'player:' || r.character_id::text, true);
      gms := gms + 1;
    end loop;
  end if;

  emails := coalesce((select array_agg(distinct lower(btrim(e))) from jsonb_array_elements_text(
              case when jsonb_typeof(cfg -> 'gm_emails') = 'array' then cfg -> 'gm_emails' else '[]'::jsonb end) e
              where btrim(e) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), '{}');
  mail := private.ac_on('email', true) and (ban or private.ac_on('email_alerts', false)) and cardinality(emails) > 0;
  insert into private.ac_notices (kind, flag_id, account_id, character_id, name, offence, severity, source, detail, until, broadcast, gms_alerted, email, emails)
    values (case when ban then 'ban' else 'alert' end, f.id, f.account_id, f.character_id, nm, f.kind, f.severity, f.source, f.detail, till, bc, gms, mail,
            case when mail then emails else '{}' end)
    returning id into nid;
  if mail then perform private.ac_mail(nid); end if;
end $$;
revoke all on function private.ac_respond(bigint) from public, anon, authenticated;

-- the first policy's kick (20261110140000_anticheat.sql's, used by ban_on 'critical'): never a GM or ADMIN character
create or replace function private.ac_enforce(p_uid uuid, p_char uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare n int; mins numeric := private.ac_num('kick_minutes', 30); till timestamptz;
begin
  if p_uid is null or not private.ac_on('auto_kick', true) then return; end if;
  if private.char_is_gm(p_uid, p_char) then return; end if; -- (roles: a GM or ADMIN character is never kicked)
  if private.ac_kicked_uid(p_uid) then return; end if;
  select count(*) into n from private.anticheat_flags f where f.account_id = p_uid and f.severity = 'critical' and f.at > now() - interval '24 hours';
  if n < private.ac_num('kick_after', 2) then return; end if;
  -- (a kick already served in the last 24 hours counted these flags: a new one needs new critical flags since it)
  if exists (select 1 from private.anticheat_kicks k where k.account_id = p_uid and k.set_by is null and k.at > now() - interval '24 hours')
     and (select count(*) from private.anticheat_flags f where f.account_id = p_uid and f.severity = 'critical'
            and f.at > (select max(k.at) from private.anticheat_kicks k where k.account_id = p_uid and k.set_by is null)) < private.ac_num('kick_after', 2) then
    return;
  end if;
  till := now() + make_interval(secs => mins * 60);
  insert into private.anticheat_kicks (account_id, until, reason) values (p_uid, till, 'anticheat: ' || n || ' critical flags in 24 h');
  insert into private.chat_mutes (account_id, until, reason, set_by) values (p_uid, till, 'anticheat', null)
    on conflict (account_id) do update set until = greatest(chat_mutes.until, excluded.until), reason = excluded.reason, set_by = null, set_at = now();
  delete from private.rt_active where account_id = p_uid; -- (chat and whispers: NOT_IN_WORLD until it enters again, which it cannot)
  insert into private.anticheat_flags (account_id, character_id, kind, severity, source, detail)
    values (p_uid, p_char, 'auto_kick', 'info', 'auto', jsonb_build_object('until', till, 'critical_24h', n));
end $$;
revoke all on function private.ac_enforce(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the top list (the website's hall of fame, #heroes; 20261101120000_jobs_core.sql's): a GM or ADMIN character is never
-- ranked, nor any character of an account on the old lists (private.admin_accounts, private.gm_accounts)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.leaderboard_top(p_limit int default 5)
returns table (name text, level int, weapon text, portrait_png_base64 text, reached_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.name, x.best, c.appearance ->> 'weapon', c.portrait_png, c.level_reached_at
  from public.characters c join public.profiles p on p.id = c.account_id
  cross join lateral (select greatest(c.level, coalesce((select max((v ->> 'level')::int) from jsonb_each(c.jobs) e(k, v)), 0)) as best) x
  where c.role = 'normal'  -- (roles: a GM or ADMIN character is never ranked; it was "not p.is_admin", the unlocked account)
    and not exists (select 1 from private.admin_accounts x where x.account_id = c.account_id)  -- (and, as before the roles, no
    and not exists (select 1 from private.gm_accounts x where x.account_id = c.account_id)     --  account on the old lists)
  order by x.best desc, c.exp desc, c.level_reached_at asc, c.created_at asc
  limit greatest(1, least(10, coalesce(p_limit, 5)))
$$;
revoke all on function public.leaderboard_top(int) from public, anon, authenticated;
grant execute on function public.leaderboard_top(int) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- the old account lists' functions, now setting roles (SQL Editor / service_role only, as before)
-- ---------------------------------------------------------------------------------------------------------------------
-- the characters a name means: a character's name (or id) -> that character; a username (or account id) -> every character
-- of that account. Null account when nothing matches.
create or replace function private.role_targets(p_name text) returns table (account_id uuid, character_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
declare n text := btrim(coalesce(p_name, '')); a uuid; ch uuid;
begin
  if n = '' then return; end if;
  if n ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select c.account_id, c.id into a, ch from public.characters c where c.id = n::uuid;
    if ch is null then select p.id into a from public.profiles p where p.id = n::uuid; end if;
  end if;
  if a is null then select c.account_id, c.id into a, ch from public.characters c where c.name_norm = public.norm_name(n); end if;
  if a is null then select p.id into a from public.profiles p where p.username_norm = public.norm_name(n); end if;
  if a is null then return; end if;
  if ch is not null then return query select a, ch; return; end if;
  return query select a, c.id from public.characters c where c.account_id = a order by c.slot;
  if not found then return query select a, null::uuid; end if;
end $$;
revoke all on function private.role_targets(text) from public, anon, authenticated;

-- set the role of the characters a name means; p_from: only those whose role is one of these. Returns {account_id,
-- username, characters: [names changed or already so]}. Errors: FORBIDDEN (from the API), NO_SUCH_PLAYER.
create or replace function private.role_set(p_name text, p_role public.player_role, p_from public.player_role[], p_action text, p_note text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare a uuid; ids uuid[]; changed text[];
begin
  perform private.ac_sql_only();
  select min(t.account_id::text)::uuid, array_agg(t.character_id) filter (where t.character_id is not null) into a, ids from private.role_targets(p_name) t;
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  with u as (update public.characters c set role = p_role where c.id = any (coalesce(ids, '{}')) and c.role = any (p_from) and c.role <> p_role returning c.name)
  select array_agg(name) into changed from u;
  insert into private.admin_log (user_id, action, detail)
    values (null, p_action, jsonb_build_object('account', a, 'name', p_name, 'role', p_role, 'changed', coalesce(changed, '{}'), 'note', left(p_note, 200), 'by', 'sql'));
  return jsonb_build_object('account_id', a, 'username', (select username from public.profiles where id = a),
    'characters', to_jsonb(coalesce((select array_agg(c.name order by c.slot) from public.characters c where c.id = any (coalesce(ids, '{}')) and c.role = p_role), '{}')),
    'changed', to_jsonb(coalesce(changed, '{}')));
end $$;
revoke all on function private.role_set(text, public.player_role, public.player_role[], text, text) from public, anon, authenticated;

-- the 'admin' / 'gm' characters, one row each
create or replace function private.role_list(p_role public.player_role) returns jsonb
language sql stable security definer set search_path = ''
as $$ select coalesce(jsonb_agg(jsonb_build_object('account_id', c.account_id, 'username', p.username, 'character_id', c.id, 'character', c.name,
           'names', c.name, 'role', c.role, 'level', c.level, 'playing', a.character_id is not null,
           'unlocked', coalesce(p.is_admin, false) and a.character_id is not null and c.role = 'admin')
         order by p.username_norm, c.slot), '[]'::jsonb)
      from public.characters c join public.profiles p on p.id = c.account_id
      left join private.rt_active a on a.account_id = c.account_id and a.character_id = c.id
     where c.role = p_role $$;
revoke all on function private.role_list(public.player_role) from public, anon, authenticated;

create or replace function public.admin_allow_add(p_name text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$ begin return private.role_set(p_name, 'admin', array['normal', 'gm', 'admin']::public.player_role[], 'admin_allow', p_note); end $$;

create or replace function public.admin_allow_remove(p_name text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$ begin return jsonb_array_length(private.role_set(p_name, 'normal', array['admin']::public.player_role[], 'admin_disallow', null) -> 'changed') > 0; end $$;

create or replace function public.admin_allow_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$ begin perform private.ac_sql_only(); return private.role_list('admin'); end $$;

create or replace function public.admin_gm_add(p_name text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare r jsonb := private.role_set(p_name, 'gm', array['normal', 'gm']::public.player_role[], 'gm_add', p_note); a uuid := (r ->> 'account_id')::uuid;
begin
  -- (a GM is never banned: one in force ends)
  update private.anticheat_kicks set lifted_at = now(), lifted_by = null where account_id = a and lifted_at is null and until > now();
  update private.chat_mutes set until = now() where account_id = a and reason = 'anticheat' and until > now();
  return r;
end $$;

create or replace function public.admin_gm_remove(p_name text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$ begin return jsonb_array_length(private.role_set(p_name, 'normal', array['gm']::public.player_role[], 'gm_remove', null) -> 'changed') > 0; end $$;

create or replace function public.admin_gm_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$ begin perform private.ac_sql_only(); return private.role_list('gm'); end $$;

revoke all on function public.admin_allow_add(text, text), public.admin_allow_remove(text), public.admin_allow_list(),
  public.admin_gm_add(text, text), public.admin_gm_remove(text), public.admin_gm_list() from public, anon, authenticated;
grant execute on function public.admin_allow_add(text, text), public.admin_allow_remove(text), public.admin_allow_list(),
  public.admin_gm_add(text, text), public.admin_gm_remove(text), public.admin_gm_list() to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- the owner's overview (Table Editor -> schema "private" -> users_overview). Read-only, not reachable through the API.
-- ---------------------------------------------------------------------------------------------------------------------
drop view if exists private.users_overview;
create view private.users_overview with (security_invoker = true) as
  select p.username,
         p.created_at                                            as account_created,
         c.slot,
         c.name                                                  as character,
         c.level,
         c.role,
         k.at                                                    as last_entered_world,
         c.updated_at                                            as last_saved,
         (a.character_id is not null)                            as playing_now,
         (a.character_id is not null and p.is_admin and c.role = 'admin') as admin_unlocked,
         p.id                                                    as account_id,
         c.id                                                    as character_id
    from public.profiles p
    left join public.characters c on c.account_id = p.id
    left join private.rt_keys k on k.character_id = c.id
    left join private.rt_active a on a.account_id = p.id and a.character_id = c.id
   order by p.created_at, p.username_norm, c.slot;
revoke all on private.users_overview from public, anon, authenticated;
comment on view private.users_overview is 'Accounts and their characters (level, role, last played), by account then slot. Read-only; change a role in public.characters.';
