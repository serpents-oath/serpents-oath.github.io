-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE, Phase B: accounts, the admin unlock, characters.
-- Supabase (Postgres 15+). Run it once in the project's SQL editor (it runs as the "postgres" role there), or with
-- `supabase db push`. It can be run again: tables are created if missing, functions and policies are replaced.
--
-- Security model, in short:
--   * Supabase Auth (GoTrue) keeps the passwords (bcrypt) and issues the session tokens. Players sign in with a
--     username; the game turns it into a synthetic address (js/online/names.js usernameEmail) that is never shown.
--   * Every table here has row level security on. Players may only READ their own rows. Every write goes through a
--     SECURITY DEFINER function below that checks the caller (auth.uid()) and the game's rules.
--   * The admin code is kept only as a bcrypt hash in the private schema, which the API does not expose.
--   * No function here trusts a level, EXP, drachma or skill value sent by the browser.
-- Error codes: functions raise `P0001` with a stable message (SLOTS_FULL, NAME_TAKEN, ...). PostgREST returns them as
-- HTTP 400 {"code":"P0001","message":"SLOTS_FULL"}; js/online/client.js turns the message into the player's text.
-- =====================================================================================================================

create extension if not exists pgcrypto with schema extensions;

-- the private schema: tables and helpers the REST API never sees (PostgREST exposes only "public")
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Names. The same rules are in js/online/names.js (the browser checks first for quick messages; these are the ones
-- that count). server/supabase/test/db.test.mjs runs both on the same cases.
-- ---------------------------------------------------------------------------------------------------------------------

-- the comparable form of a name: Unicode NFKC, lower case ("Athena" and "ATHENA" are the same name)
create or replace function public.norm_name(raw text) returns text
language sql immutable parallel safe set search_path = ''
as $$ select lower(normalize(raw, NFKC)) $$;

-- usernames (the account's sign-in name): 3-16 characters, Latin or Hebrew letters, digits and _, starting with a letter.
-- Returns null when the name is fine, else the rule it breaks: EMPTY, LENGTH, START, CHARS, RESERVED.
create or replace function public.username_problem(raw text) returns text
language plpgsql immutable parallel safe set search_path = ''
as $$
declare n text;
begin
  if raw is null or raw = '' then return 'EMPTY'; end if;
  n := normalize(raw, NFKC);
  if char_length(n) < 3 or char_length(n) > 16 then return 'LENGTH'; end if;
  if n !~ '^[A-Za-z0-9_א-ת]+$' then return 'CHARS'; end if;
  if n !~ '^[A-Za-zא-ת]' then return 'START'; end if;
  if lower(n) in ('admin', 'administrator', 'gm', 'moderator', 'mod', 'system', 'support', 'root', 'serpents_oath') then return 'RESERVED'; end if;
  return null;
end $$;

-- the local part of the synthetic sign-in address for a normalized username: the name itself when it is plain
-- a-z/0-9/_, else "x-" and the hex of its UTF-8 bytes ("-" is never in a username, so the two forms cannot collide)
create or replace function public.username_local_part(n text) returns text
language sql immutable parallel safe set search_path = ''
as $$ select case when n ~ '^[a-z0-9_]+$' then n else 'x-' || encode(convert_to(n, 'UTF8'), 'hex') end $$;

-- character names (spec 6.2): 3-16 characters, Latin or Hebrew letters and digits, single spaces or underscores between
-- them, at least one letter, no leading or trailing space, case-insensitively unique.
-- Returns null or: EMPTY, LENGTH, SPACES, CHARS, NO_LETTER, RESERVED.
create or replace function public.character_name_problem(raw text) returns text
language plpgsql immutable parallel safe set search_path = ''
as $$
declare n text;
begin
  if raw is null or raw = '' then return 'EMPTY'; end if;
  n := normalize(raw, NFKC);
  if char_length(n) < 3 or char_length(n) > 16 then return 'LENGTH'; end if;
  if n ~ '^[ _]' or n ~ '[ _]$' or n ~ '[ _]{2}' then return 'SPACES'; end if;
  if n !~ '^[A-Za-z0-9א-ת _]+$' then return 'CHARS'; end if;
  if n !~ '[A-Za-zא-ת]' then return 'NO_LETTER'; end if;
  if translate(lower(n), ' _', '') in ('val', 'rain', 'philon', 'athena', 'zeus', 'hades', 'poseidon', 'admin', 'gm', 'moderator', 'system') then return 'RESERVED'; end if;
  return null;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Accounts: one profile per Supabase Auth user, made by a trigger when the user signs up.
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null,                      -- as typed (NFKC), shown to the player
  username_norm text not null unique,               -- norm_name(username): what makes two usernames the same
  is_admin      boolean not null default false,     -- set only by admin_unlock(); no client write can reach it
  created_at    timestamptz not null default now(),
  schema_v      int not null default 1
);
alter table public.profiles enable row level security;
-- Supabase grants every new public table to anon and authenticated by default: take that back, then give only reads
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));

-- the sign-up trigger: the username comes in the sign-up's metadata ({ data: { username } }) and must be the one the
-- synthetic address was made from, so no one can sign up as "alice" with the address of "bob"
create or replace function private.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare uname text := new.raw_user_meta_data ->> 'username'; problem text; n text;
begin
  problem := public.username_problem(uname);
  if problem is not null then raise exception 'USERNAME_INVALID:%', problem using errcode = 'P0001'; end if;
  n := public.norm_name(uname);
  if split_part(lower(coalesce(new.email, '')), '@', 1) <> public.username_local_part(n) then
    raise exception 'USERNAME_MISMATCH' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, username, username_norm) values (new.id, normalize(uname, NFKC), n);
  return new;
end $$;
revoke all on function private.on_auth_user_created() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.on_auth_user_created();

-- is a username free? 'AVAILABLE', 'TAKEN' or 'INVALID:<rule>' (anyone may ask: the register form checks first)
create or replace function public.username_status(p_username text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare problem text := public.username_problem(p_username);
begin
  if problem is not null then return 'INVALID:' || problem; end if;
  if exists (select 1 from public.profiles where username_norm = public.norm_name(p_username)) then return 'TAKEN'; end if;
  return 'AVAILABLE';
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Admin (GM) unlock. Roy's code is stored only as a bcrypt hash; a player who types it (in chat, a later phase) calls
-- admin_unlock(code), which sets profiles.is_admin for that player. Every admin action checks is_admin on the server.
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.admin_secret (
  id        boolean primary key default true check (id),   -- one row only
  code_hash text not null,                                  -- crypt(code, gen_salt('bf', 10))
  set_at    timestamptz not null default now()
);
create table if not exists private.admin_attempts (
  id      bigserial primary key,
  user_id uuid not null,
  ok      boolean not null,
  at      timestamptz not null default now()
);
create index if not exists admin_attempts_user_at on private.admin_attempts (user_id, at);
create index if not exists admin_attempts_at on private.admin_attempts (at);
create table if not exists private.admin_log (
  id      bigserial primary key,
  user_id uuid,
  action  text not null,
  detail  jsonb not null default '{}'::jsonb,
  at      timestamptz not null default now()
);
alter table private.admin_secret enable row level security;
alter table private.admin_attempts enable row level security;
alter table private.admin_log enable row level security;
revoke all on private.admin_secret, private.admin_attempts, private.admin_log from public, anon, authenticated;

-- limits on wrong codes: per player, and for everyone together (so many accounts cannot share the guessing)
create or replace function private.admin_limits() returns jsonb
language sql immutable set search_path = ''
as $$ select '{"window_min": 15, "per_user": 5, "global": 30}'::jsonb $$;
revoke all on function private.admin_limits() from public, anon, authenticated;

-- true when the calling player has unlocked admin
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false) $$;

-- for the admin functions of later phases: raise NOT_ADMIN unless the caller is an admin
create or replace function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid and is_admin) then
    raise exception 'NOT_ADMIN' using errcode = 'P0001';
  end if;
  return uid;
end $$;
revoke all on function private.require_admin() from public, anon, authenticated;

-- the unlock: {ok:true} | {ok:false, error:'WRONG_CODE', tries_left} | {ok:false, error:'RATE_LIMITED', retry_after_s}
-- | {ok:false, error:'NOT_CONFIGURED' | 'NOT_SIGNED_IN'}. It returns (never raises) on a wrong code, so the failed try
-- stays recorded.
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
    insert into private.admin_log (user_id, action) values (uid, 'unlock');
    return jsonb_build_object('ok', true);
  end if;
  insert into private.admin_attempts (user_id, ok) values (uid, false);
  return jsonb_build_object('ok', false, 'error', 'WRONG_CODE', 'tries_left', greatest(0, (lim ->> 'per_user')::int - mine - 1));
end $$;

-- a player gives admin back (or a test resets itself)
create or replace function public.admin_lock() returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.profiles set is_admin = false where id = auth.uid() and is_admin;
  if found then insert into private.admin_log (user_id, action) values (auth.uid(), 'lock'); end if;
end $$;

-- Roy runs this ONCE, in the SQL editor, with the code he chose:   select public.admin_set_code('...');
-- Only the SQL editor (the postgres role) or the service_role key can run it; players cannot.
-- Changing the code does not take admin away from players who already unlocked it; for that:
--   update public.profiles set is_admin = false where is_admin;
create or replace function public.admin_set_code(p_plain text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if coalesce(claims ->> 'role', '') in ('anon', 'authenticated') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_plain is null or char_length(p_plain) < 4 then raise exception 'CODE_TOO_SHORT: use at least 4 characters (10 or more is better)' using errcode = 'P0001'; end if;
  if char_length(p_plain) > 200 then raise exception 'CODE_TOO_LONG' using errcode = 'P0001'; end if;
  insert into private.admin_secret (id, code_hash, set_at) values (true, extensions.crypt(p_plain, extensions.gen_salt('bf', 10)), now())
    on conflict (id) do update set code_hash = excluded.code_hash, set_at = excluded.set_at;
  delete from private.admin_attempts where not ok;
  insert into private.admin_log (action) values ('set_code');
  return case when char_length(p_plain) < 10 then 'admin code saved (a code of 10 or more characters is harder to guess)' else 'admin code saved' end;
end $$;

-- Password reset by hand (no reset by email in the BETA). Roy runs, in the SQL editor:
--   select public.admin_reset_password('the_username', 'a new password');
-- It also signs that account out everywhere (its refresh tokens go; an access token already issued lives out its hour).
create or replace function public.admin_reset_password(p_username text, p_new_password text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb; uid uuid;
begin
  if coalesce(claims ->> 'role', '') in ('anon', 'authenticated') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_new_password is null or char_length(p_new_password) < 8 then raise exception 'PASSWORD_TOO_SHORT: at least 8 characters' using errcode = 'P0001'; end if;
  select id into uid from public.profiles where username_norm = public.norm_name(p_username);
  if uid is null then raise exception 'NO_SUCH_USER' using errcode = 'P0001'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = uid;
  delete from auth.sessions where user_id = uid;
  insert into private.admin_log (user_id, action, detail) values (uid, 'reset_password', jsonb_build_object('by', coalesce(claims ->> 'role', current_user)));
  return 'password reset for ' || p_username;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Characters (spec 5.2, 6, 7): at most five per account, in fixed positions 0-4. Progression columns are written only
-- by server functions; the world blob carries the rest of the existing save shape (js/main.js autosave).
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists public.characters (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references public.profiles (id) on delete cascade,
  slot        smallint not null check (slot between 0 and 4),
  name        text not null,
  name_norm   text not null,
  level       int not null default 1 check (level between 1 and 300),
  exp         bigint not null default 0 check (exp >= 0),
  hp          int not null check (hp >= 0),                 -- current; the maxima are derived from level and stats
  mp          int not null check (mp >= 0),
  alloc       jsonb not null default '{"str":0,"dex":0,"int":0,"vit":0,"hp":0,"mp":0}'::jsonb, -- spent stat points (Phase E)
  appearance  jsonb not null,                                -- stable ids, see valid_appearance()
  drachma     bigint not null default 0 check (drachma >= 0),
  world       jsonb not null default '{}'::jsonb,            -- non-authoritative world state (position, hour, flags, ...)
  play_seconds bigint not null default 0 check (play_seconds >= 0), -- time played (Phase E: EXP / drachma plausibility vs pacing)
  level_reached_at timestamptz not null default now(),       -- when `level` last changed (the leaderboard's tie-break)
  portrait_png text check (octet_length(portrait_png) <= 41000), -- base64 of a small PNG (<= 30 KB), set_character_portrait()
  rev         int not null default 0,                        -- every world save sends the rev it read
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  schema_v    int not null default 1,
  constraint characters_name_norm_key unique (name_norm),
  constraint characters_slot_key unique (account_id, slot) deferrable initially deferred
);
create index if not exists characters_account on public.characters (account_id);
create index if not exists characters_rank on public.characters (level desc, exp desc, level_reached_at);

-- whenever the level changes (Phase E's level-up function, an admin's set-level), the time it was reached moves with it
create or replace function private.characters_level_time() returns trigger
language plpgsql set search_path = ''
as $$ begin if new.level is distinct from old.level then new.level_reached_at := now(); end if; return new; end $$;
revoke all on function private.characters_level_time() from public, anon, authenticated;
drop trigger if exists characters_level_time on public.characters;
create trigger characters_level_time before update of level on public.characters for each row execute function private.characters_level_time();
alter table public.characters enable row level security;
revoke all on public.characters from anon, authenticated;
grant select on public.characters to authenticated;
drop policy if exists characters_select_own on public.characters;
create policy characters_select_own on public.characters for select to authenticated using (account_id = (select auth.uid()));

-- appearance ids (spec 6.3; provisional until Phase D draws them): body f/m, 3 hairstyles and 2 outfits per body,
-- 3 shared skin tones, 3 weapons. Val's look: {"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}
create or replace function public.valid_appearance(a jsonb) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select jsonb_typeof(a) = 'object'
    and coalesce(a ->> 'skin', '') in ('skin_1', 'skin_2', 'skin_3')
    and coalesce(a ->> 'weapon', '') in ('sword', 'spear', 'axe')
    and case a ->> 'body'
      when 'f' then a ->> 'hair' in ('f_braids', 'f_bun', 'f_loose') and a ->> 'outfit' in ('f_white_dress', 'f_battle_dress')
      when 'm' then a ->> 'hair' in ('m_crop', 'm_curls', 'm_locks') and a ->> 'outfit' in ('m_white_chiton', 'm_battle_kit')
      else false end
$$;

-- Online pacing, the server's copy (js/online/pacing.js is the source; the server test checks they agree). Later phases
-- read it for plausibility checks: EXP and drachmas a character can earn in the time it played, shop levels and prices.
-- Shops sell nothing above shop_max_level. Provisional until Roy signs off.
create table if not exists private.online_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table private.online_config enable row level security;
revoke all on private.online_config from public, anon, authenticated;
insert into private.online_config (key, value) values ('pacing', '{
  "target_hours": 3300, "max_level": 300, "shop_max_level": 100,
  "bands": [[1, 10, 3], [10, 30, 30], [30, 60, 120], [60, 100, 350], [100, 150, 600], [150, 200, 700], [200, 250, 750], [250, 300, 747]]
}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

-- the starting pools of a level-1 hero (js/pacing.js heroStats(1): maxHp 100, maxMp 50)
create or replace function private.start_pools() returns jsonb
language sql immutable set search_path = ''
as $$ select '{"hp": 100, "mp": 50}'::jsonb $$;
revoke all on function private.start_pools() from public, anon, authenticated;

-- Check Name (spec 6.2): 'AVAILABLE', 'TAKEN' or 'INVALID:<rule>'. Says nothing about who has a taken name.
create or replace function public.check_character_name(p_name text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare problem text;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  problem := public.character_name_problem(p_name);
  if problem is not null then return 'INVALID:' || problem; end if;
  if exists (select 1 from public.characters where name_norm = public.norm_name(p_name)) then return 'TAKEN'; end if;
  return 'AVAILABLE';
end $$;

-- Create (spec 6.4): checks everything again, takes the lowest free position, returns the new row.
-- Errors: NOT_SIGNED_IN, NAME_INVALID:<rule>, NAME_TAKEN, APPEARANCE_INVALID, SLOTS_FULL.
create or replace function public.create_character(p_name text, p_appearance jsonb) returns public.characters
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); problem text; free_slot int; pools jsonb := private.start_pools(); r public.characters;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  perform 1 from public.profiles where id = uid for update; -- one create / reorder at a time per account
  if not found then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  problem := public.character_name_problem(p_name);
  if problem is not null then raise exception 'NAME_INVALID:%', problem using errcode = 'P0001'; end if;
  if not public.valid_appearance(p_appearance) then raise exception 'APPEARANCE_INVALID' using errcode = 'P0001'; end if;
  select min(s) into free_slot from generate_series(0, 4) s
    where not exists (select 1 from public.characters c where c.account_id = uid and c.slot = s);
  if free_slot is null then raise exception 'SLOTS_FULL' using errcode = 'P0001'; end if;
  begin
    insert into public.characters (account_id, slot, name, name_norm, hp, mp, appearance)
    values (uid, free_slot, normalize(p_name, NFKC), public.norm_name(p_name), (pools ->> 'hp')::int, (pools ->> 'mp')::int,
      jsonb_build_object('v', 1, 'body', p_appearance ->> 'body', 'hair', p_appearance ->> 'hair', 'skin', p_appearance ->> 'skin',
        'outfit', p_appearance ->> 'outfit', 'weapon', p_appearance ->> 'weapon'))
    returning * into r;
  exception when unique_violation then
    raise exception 'NAME_TAKEN' using errcode = 'P0001';
  end;
  return r;
end $$;

-- Delete (spec 5.3): permanent; the player types the character's name to confirm. Another player's id is NOT_FOUND.
create or replace function public.delete_character(p_id uuid, p_confirm_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  delete from public.characters where id = p_id and account_id = uid and name_norm = public.norm_name(p_confirm_name);
  if found then return; end if;
  if exists (select 1 from public.characters where id = p_id and account_id = uid) then
    raise exception 'CONFIRM_MISMATCH' using errcode = 'P0001';
  end if;
  raise exception 'NOT_FOUND' using errcode = 'P0001';
end $$;

-- Reorder (spec 5.3): the full map of the five positions, [id or null] x 5. Every character of the account must appear
-- exactly once, and only the account's own. Only `slot` changes.
-- Errors: NOT_SIGNED_IN, ORDER_INVALID.
create or replace function public.reorder_characters(p_order uuid[]) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); given uuid[]; mine uuid[];
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_order is null or cardinality(p_order) <> 5 or array_ndims(p_order) <> 1 then raise exception 'ORDER_INVALID' using errcode = 'P0001'; end if;
  perform 1 from public.profiles where id = uid for update;
  select coalesce(array_agg(x order by x), '{}') into given from unnest(p_order) x where x is not null;
  select coalesce(array_agg(id order by id), '{}') into mine from public.characters where account_id = uid;
  if given <> mine then raise exception 'ORDER_INVALID' using errcode = 'P0001'; end if; -- also catches repeats
  update public.characters c set slot = o.pos - 1, updated_at = now()
    from unnest(p_order) with ordinality as o(id, pos)
    where o.id is not null and c.id = o.id and c.account_id = uid and c.slot <> o.pos - 1;
end $$;

-- Save the world state (the non-authoritative part of the save). p_rev must be the rev the client last read; the new
-- rev is returned. Fields the server owns are removed before saving.
-- Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, WORLD_INVALID, WORLD_TOO_LARGE.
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
  w := p_world - array['level', 'exp', 'drachma', 'skills', 'alloc', 'hp', 'mp', 'is_admin', 'account_id', 'name'];
  if jsonb_typeof(w -> 'hero') = 'object' then
    w := jsonb_set(w, '{hero}', (w -> 'hero') - array['level', 'exp', 'skills', 'ranks', 'alloc', 'hp', 'mp']);
    if jsonb_typeof(w #> '{hero,items}') = 'object' then w := w #- '{hero,items,drachma}'; end if;
  end if;
  update public.characters set world = w, rev = cur + 1, updated_at = now() where id = p_id;
  return cur + 1;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- The website's leaderboard (Roy 26.10): the top characters with a picture of each. The game renders a small portrait
-- PNG of the character (Phase C/D) and stores it here; the site shows it, so it needs no 3D renderer.
-- ---------------------------------------------------------------------------------------------------------------------
-- Store or clear (null) a character's portrait: base64 PNG (a data: prefix is allowed), at most 30 KB, at most 256 x 256.
-- Errors: NOT_SIGNED_IN, NOT_FOUND, PORTRAIT_INVALID, PORTRAIT_TOO_LARGE.
create or replace function public.set_character_portrait(p_id uuid, p_png_base64 text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); b bytea; w int; h int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  perform 1 from public.characters where id = p_id and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_png_base64 is null then update public.characters set portrait_png = null where id = p_id; return; end if;
  if octet_length(p_png_base64) > 60000 then raise exception 'PORTRAIT_TOO_LARGE' using errcode = 'P0001'; end if;
  begin
    b := decode(regexp_replace(regexp_replace(p_png_base64, '^data:image/png;base64,', ''), '\s', '', 'g'), 'base64');
  exception when others then raise exception 'PORTRAIT_INVALID' using errcode = 'P0001';
  end;
  if octet_length(b) > 30720 then raise exception 'PORTRAIT_TOO_LARGE' using errcode = 'P0001'; end if;
  -- a PNG: the signature, then the IHDR chunk with the width and height
  if octet_length(b) < 33 or substring(b from 1 for 8) <> '\x89504e470d0a1a0a'::bytea or substring(b from 13 for 4) <> '\x49484452'::bytea then
    raise exception 'PORTRAIT_INVALID' using errcode = 'P0001';
  end if;
  w := (get_byte(b, 16) << 24) | (get_byte(b, 17) << 16) | (get_byte(b, 18) << 8) | get_byte(b, 19);
  h := (get_byte(b, 20) << 24) | (get_byte(b, 21) << 16) | (get_byte(b, 22) << 8) | get_byte(b, 23);
  if w < 1 or h < 1 or w > 256 or h > 256 then raise exception 'PORTRAIT_INVALID' using errcode = 'P0001'; end if;
  update public.characters set portrait_png = translate(encode(b, 'base64'), E'\n', '') where id = p_id;
end $$;

-- The public top list (anyone, with the anon key): only these fields, never a username, an id or an address.
-- Order: level, then EXP, then who reached that level first. Admin accounts' characters are left out. p_limit 1..10.
-- The site calls GET or POST <url>/rest/v1/rpc/leaderboard_top (body {"p_limit": 5}, or no body for 5).
create or replace function public.leaderboard_top(p_limit int default 5)
returns table (name text, level int, weapon text, portrait_png_base64 text, reached_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.name, c.level, c.appearance ->> 'weapon', c.portrait_png, c.level_reached_at
  from public.characters c join public.profiles p on p.id = c.account_id
  where not p.is_admin
  order by c.level desc, c.exp desc, c.level_reached_at asc, c.created_at asc
  limit greatest(1, least(10, coalesce(p_limit, 5)))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Who may call what. Postgres lets PUBLIC execute every new function, and Supabase also grants new public functions to
-- anon and authenticated; take all of that back and grant each function exactly where it belongs.
-- ---------------------------------------------------------------------------------------------------------------------
revoke all on function public.norm_name(text), public.username_problem(text), public.username_local_part(text),
  public.character_name_problem(text), public.valid_appearance(jsonb), public.username_status(text), public.is_admin(),
  public.admin_unlock(text), public.admin_lock(), public.admin_set_code(text), public.admin_reset_password(text, text),
  public.check_character_name(text), public.create_character(text, jsonb), public.delete_character(uuid, text),
  public.reorder_characters(uuid[]), public.save_character_world(uuid, jsonb, int),
  public.set_character_portrait(uuid, text), public.leaderboard_top(int)
  from public, anon, authenticated;
-- pure rule functions: anyone (they read nothing)
grant execute on function public.norm_name(text), public.username_problem(text), public.username_local_part(text),
  public.character_name_problem(text), public.valid_appearance(jsonb) to anon, authenticated, service_role;
-- the register form's check, and the website's leaderboard
grant execute on function public.username_status(text), public.leaderboard_top(int) to anon, authenticated, service_role;
-- signed-in players
grant execute on function public.is_admin(), public.admin_unlock(text), public.admin_lock(),
  public.check_character_name(text), public.create_character(text, jsonb), public.delete_character(uuid, text),
  public.reorder_characters(uuid[]), public.save_character_world(uuid, jsonb, int),
  public.set_character_portrait(uuid, text) to authenticated;
-- Roy only (the SQL editor runs as postgres, the owner; the service_role key for scripts)
grant execute on function public.admin_set_code(text), public.admin_reset_password(text, text) to service_role;
