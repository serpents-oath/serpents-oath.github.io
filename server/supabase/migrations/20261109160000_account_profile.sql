-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: the account at the launcher (Roy 30.10: "the login to the account already at the
-- launcher stage, as the first page").
--   * Registration with a real email address (and Google / Facebook through Supabase OAuth), next to the old in-game
--     username-only accounts (their synthetic address, js/online/names.js usernameEmail, keeps working).
--   * Every account now holds its date of birth, gender, and which Terms of Service / Privacy Policy version it
--     accepted and when (profiles.birth_date, gender, terms_version, terms_accepted_at).
--   * An account is READY when those are filled in, the player is at least 13 (private.legal() min_age) and the accepted
--     terms are the current version. complete_profile() fills them in; the online game refuses an account that is not
--     ready, on the page (js/online/client.js, js/home.js) AND here: its characters are not readable, none can be made,
--     and none can enter the world (rt_hello) until it is. So an OAuth sign-in cannot skip the age and terms step.
--   * login_email(): signing in with a USERNAME for an account that has a real address. It hands the address back
--     only to someone who also knows the account's password (checked against Supabase Auth's own bcrypt hash), so the
--     addresses of players cannot be looked up by username. Failed tries are limited.
-- Can be run again (every statement is idempotent).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- The legal settings. When the Terms of Service or the Privacy Policy change in a way players must accept again, raise
-- terms_version here AND in js/online/legal.js (LEGAL.version; the launcher's copy is made from it): every account is
-- then asked to accept the new version before it can play online again.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.legal() returns jsonb
language sql immutable set search_path = ''
as $$ select '{"terms_version": "2026-10-30", "min_age": 13}'::jsonb $$;
revoke all on function private.legal() from public, anon, authenticated;

-- what the sign-up forms need to know (anyone may ask)
create or replace function public.legal_info() returns jsonb
language sql stable security definer set search_path = ''
as $$ select private.legal() $$;
revoke all on function public.legal_info() from public;
grant execute on function public.legal_info() to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The profile's new columns
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists terms_version text;
alter table public.profiles add column if not exists terms_accepted_at timestamptz;
alter table public.profiles drop constraint if exists profiles_gender_check;
alter table public.profiles add constraint profiles_gender_check check (gender is null or gender in ('male', 'female', 'other'));
alter table public.profiles drop constraint if exists profiles_birth_date_check;
alter table public.profiles add constraint profiles_birth_date_check check (birth_date is null or birth_date >= date '1900-01-01');
alter table public.profiles drop constraint if exists profiles_terms_check;
alter table public.profiles add constraint profiles_terms_check check ((terms_version is null) = (terms_accepted_at is null));

-- a date from text ('YYYY-MM-DD'), or null when it is not one
create or replace function private.try_date(raw text) returns date
language plpgsql immutable set search_path = ''
as $$
begin
  if raw is null or raw !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return raw::date;
exception when others then return null;
end $$;
revoke all on function private.try_date(text) from public, anon, authenticated;

-- why these details are not enough for an account that may play (null = they are):
-- BIRTH_DATE_INVALID, TOO_YOUNG, GENDER_INVALID, TERMS_REQUIRED, TERMS_OUTDATED
create or replace function private.profile_problem(p_birth date, p_gender text, p_terms text) returns text
language plpgsql stable set search_path = ''
as $$
declare lg jsonb := private.legal();
begin
  if p_birth is null or p_birth < date '1900-01-01' or p_birth > current_date then return 'BIRTH_DATE_INVALID'; end if;
  if p_birth > (current_date - make_interval(years => (lg ->> 'min_age')::int))::date then return 'TOO_YOUNG'; end if;
  if p_gender is null or p_gender not in ('male', 'female', 'other') then return 'GENDER_INVALID'; end if;
  if p_terms is null or p_terms = '' then return 'TERMS_REQUIRED'; end if;
  if p_terms <> lg ->> 'terms_version' then return 'TERMS_OUTDATED'; end if;
  return null;
end $$;
revoke all on function private.profile_problem(date, text, text) from public, anon, authenticated;

-- is this account ready to play online? (its profile complete, old enough, the current terms accepted)
create or replace function private.account_ready(p_uid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select private.profile_problem(p.birth_date, p.gender, p.terms_version) is null from public.profiles p where p.id = p_uid), false) $$;
revoke all on function private.account_ready(uuid) from public, anon, authenticated;

-- the same for the caller (the row level security below asks it once per query)
create or replace function public.my_account_ready() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.account_ready(auth.uid()) $$;
revoke all on function public.my_account_ready() from public, anon;
grant execute on function public.my_account_ready() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Row level security: a player sees only their own profile (phase B's profiles_select_own) and may edit only their own
-- row, and of it only the gender directly (the birth date and the terms go through complete_profile(), which checks them;
-- the username and is_admin never change from the browser).
-- ---------------------------------------------------------------------------------------------------------------------
revoke update on public.profiles from anon, authenticated;
grant update (gender) on public.profiles to authenticated;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------------------------
-- The sign-up trigger, now for three kinds of account:
--   1. the old in-game account (username + password): its address is the synthetic one made from the username (as
--      before); its profile starts without the new details and complete_profile() fills them in later;
--   2. the launcher's registration (a real address): the username, birth date, gender and the accepted terms version
--      come in the sign-up's metadata and are all checked here (a refusal stops the sign-up);
--   3. Google / Facebook (OAuth): no profile yet. The player picks a username, gives the birth date and gender and
--      accepts the terms in the launcher's "finish your account" step (complete_profile() makes the profile then).
--      Nothing here may refuse such a sign-up: a refusal would break signing in with Google / Facebook altogether.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  uname text := meta ->> 'username';
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  problem text; n text; legacy boolean; is_full boolean; b date; g text; tv text;
begin
  -- OAuth: the provider's identity data (sub, iss, provider_id) is the user's metadata (whatever else it holds, a
  -- "username" of the provider's own included); the provider may not be in app metadata yet when the row is inserted
  if provider not in ('email', 'phone') or meta ? 'sub' or meta ? 'provider_id' or meta ? 'iss' then
    return new;
  end if;
  problem := public.username_problem(uname);
  if problem is not null then raise exception 'USERNAME_INVALID:%', problem using errcode = 'P0001'; end if;
  n := public.norm_name(uname);
  legacy := split_part(lower(coalesce(new.email, '')), '@', 1) = public.username_local_part(n);
  is_full := meta ? 'birth_date' or meta ? 'gender' or meta ? 'terms_version';
  -- an address that is not the username's own is only taken with the full registration (no one signs up as "alice"
  -- with the synthetic address of "bob")
  if not legacy and not is_full then raise exception 'USERNAME_MISMATCH' using errcode = 'P0001'; end if;
  if is_full then
    b := private.try_date(meta ->> 'birth_date'); g := meta ->> 'gender'; tv := meta ->> 'terms_version';
    problem := private.profile_problem(b, g, tv);
    if problem is not null then raise exception '%', problem using errcode = 'P0001'; end if;
  end if;
  begin
    insert into public.profiles (id, username, username_norm, birth_date, gender, terms_version, terms_accepted_at)
    values (new.id, normalize(uname, NFKC), n, b, g, tv, case when is_full then now() end);
  exception when unique_violation then
    raise exception 'USERNAME_TAKEN' using errcode = 'P0001';
  end;
  return new;
end $$;
revoke all on function private.on_auth_user_created() from public, anon, authenticated;
-- (the trigger itself, on_auth_user_created on auth.users, is phase B's and calls this function)

-- ---------------------------------------------------------------------------------------------------------------------
-- The caller's account, for the launcher and the game: whether it has a profile, whether it is ready, and what is missing
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.account_status() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); p public.profiles; lg jsonb := private.legal();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into p from public.profiles where id = uid;
  if not found then
    return jsonb_build_object('has_profile', false, 'ready', false, 'problem', 'NO_PROFILE',
      'terms_current', lg ->> 'terms_version', 'min_age', (lg ->> 'min_age')::int);
  end if;
  return jsonb_build_object('has_profile', true, 'username', p.username, 'is_admin', p.is_admin,
    'birth_date', p.birth_date, 'gender', p.gender, 'terms_version', p.terms_version, 'terms_accepted_at', p.terms_accepted_at,
    'problem', private.profile_problem(p.birth_date, p.gender, p.terms_version),
    'ready', private.profile_problem(p.birth_date, p.gender, p.terms_version) is null,
    'terms_current', lg ->> 'terms_version', 'min_age', (lg ->> 'min_age')::int);
end $$;
revoke all on function public.account_status() from public, anon;
grant execute on function public.account_status() to authenticated;

-- Finish the account ("finish your account" after a first Google / Facebook sign-in, an old in-game account, or new
-- terms to accept). p_username is needed only when the account has no profile yet (OAuth); otherwise it is ignored.
-- The birth date, once stored, cannot be changed here (a different one is BIRTH_DATE_LOCKED).
-- Errors: NOT_SIGNED_IN, BIRTH_DATE_INVALID, TOO_YOUNG, GENDER_INVALID, TERMS_REQUIRED, TERMS_OUTDATED,
--         USERNAME_INVALID:<rule>, USERNAME_TAKEN, BIRTH_DATE_LOCKED. Returns account_status().
create or replace function public.complete_profile(p_username text, p_birth_date date, p_gender text, p_terms_version text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); problem text; p public.profiles;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  problem := private.profile_problem(p_birth_date, p_gender, p_terms_version);
  if problem is not null then raise exception '%', problem using errcode = 'P0001'; end if;
  select * into p from public.profiles where id = uid for update;
  if found then
    if p.birth_date is not null and p.birth_date <> p_birth_date then raise exception 'BIRTH_DATE_LOCKED' using errcode = 'P0001'; end if;
    update public.profiles set birth_date = p_birth_date, gender = p_gender, terms_version = p_terms_version, terms_accepted_at = now()
      where id = uid;
  else
    problem := public.username_problem(p_username);
    if problem is not null then raise exception 'USERNAME_INVALID:%', problem using errcode = 'P0001'; end if;
    begin
      insert into public.profiles (id, username, username_norm, birth_date, gender, terms_version, terms_accepted_at)
      values (uid, normalize(p_username, NFKC), public.norm_name(p_username), p_birth_date, p_gender, p_terms_version, now());
    exception when unique_violation then
      raise exception 'USERNAME_TAKEN' using errcode = 'P0001';
    end;
  end if;
  return public.account_status();
end $$;
revoke all on function public.complete_profile(text, date, text, text) from public, anon;
grant execute on function public.complete_profile(text, date, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Signing in with a username for an account that has a real address. Supabase Auth signs in with an address, so the
-- launcher asks for it here first, with the password: the address comes back only when the password is the account's
-- (null otherwise, the same for an unknown username, so this tells nothing about who has which name or address).
-- At most 10 failed tries per username and 300 for everyone in 15 minutes (then RATE_LIMITED).
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.login_attempts (
  id        bigserial primary key,
  name_norm text not null,
  ok        boolean not null,
  at        timestamptz not null default now()
);
create index if not exists login_attempts_name_at on private.login_attempts (name_norm, at);
create index if not exists login_attempts_at on private.login_attempts (at);
alter table private.login_attempts enable row level security;
revoke all on private.login_attempts from public, anon, authenticated;

create or replace function public.login_email(p_username text, p_password text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare n text; h text; addr text; mine int; everyone int;
begin
  if p_username is null or p_password is null or char_length(p_username) > 64 or octet_length(p_password) > 72 then return null; end if;
  n := public.norm_name(trim(p_username));
  perform pg_advisory_xact_lock(hashtext('serpents-oath:login_email:' || n));
  delete from private.login_attempts where at < now() - interval '1 day';
  select count(*) into mine from private.login_attempts where name_norm = n and not ok and at > now() - interval '15 minutes';
  select count(*) into everyone from private.login_attempts where not ok and at > now() - interval '15 minutes';
  if mine >= 10 or everyone >= 300 then raise exception 'RATE_LIMITED' using errcode = 'P0001'; end if;
  select u.email, u.encrypted_password into addr, h from public.profiles p join auth.users u on u.id = p.id where p.username_norm = n;
  if h is null or h = '' then
    perform extensions.crypt(p_password, extensions.gen_salt('bf', 10)); -- the same work as a real check: both answers take as long
  elsif extensions.crypt(p_password, h) = h then
    insert into private.login_attempts (name_norm, ok) values (n, true);
    return addr;
  end if;
  insert into private.login_attempts (name_norm, ok) values (n, false);
  return null;
end $$;
revoke all on function public.login_email(text, text) from public;
grant execute on function public.login_email(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The online game refuses an account that is not ready, where the character functions start:
--   * its characters cannot be read (the character select shows none, a character cannot be loaded to play);
--   * no character can be made (create_character's insert);
--   * no character can enter the world (rt_hello's presence row).
-- The page asks the player to finish the account first (js/home.js 'finish'); these are the server's own locks.
-- ---------------------------------------------------------------------------------------------------------------------
drop policy if exists characters_account_ready on public.characters;
create policy characters_account_ready on public.characters as restrictive for select to authenticated
  using ((select public.my_account_ready()));

create or replace function private.require_ready_account() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.account_ready(new.account_id) then raise exception 'PROFILE_INCOMPLETE' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function private.require_ready_account() from public, anon, authenticated;
drop trigger if exists characters_account_ready on public.characters;
create trigger characters_account_ready before insert on public.characters for each row execute function private.require_ready_account();
do $$
begin
  if to_regclass('private.rt_active') is not null then
    drop trigger if exists rt_active_account_ready on private.rt_active;
    create trigger rt_active_account_ready before insert or update on private.rt_active for each row execute function private.require_ready_account();
  end if;
end $$;
