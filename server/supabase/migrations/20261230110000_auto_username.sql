-- The Serpent's Oath BETA (Roy 20.11): "no need to ask for a username ... make it AUTO GENERATED, but give an option to
-- change it every three months (of course the first time is immediate)."
--   * A sign-up that brings no username gets a public name made here: "Player" and 4 digits (Player4821; 6 or 8 digits
--     when the short ones run out). It passes username_problem() and is unique like every username. This is the
--     launcher's registration (a real address, with birth date / gender / terms) and the "finish your account" step of a
--     Google account (complete_profile with no username). A sign-up that DOES bring a username works as before (the
--     game's own username + password form, the website, an older launcher).
--   * The address stays private: nothing here shows it to another player; the public name is profiles.username as before.
--   * Existing accounts keep their name. Nothing is renamed by this file.
--   * public.change_username(new name): the player changes the public name. The first change is immediate; after a change
--     the next one is allowed 90 days later (USERNAME_CHANGE_WAIT, with the time in the error's detail and in
--     account_status().username_next_change). The same rules as every username (username_problem, unique, reserved).
--     Everything that finds an account by its username (login_email, forum_user, admin_reset_password, the GM commands)
--     reads profiles.username_norm live, so it follows the new name; the forum shows the new name on old posts too.
--     Every change is kept in private.username_history (Roy: select * from private.username_history order by at desc;).
-- Can be run again (every statement is idempotent). Paste after 20261230100000_invite_optional.sql.

alter table public.profiles add column if not exists username_changed_at timestamptz;   -- null: never changed (the first change is free)

create table if not exists private.username_history (
  id         bigserial primary key,
  account_id uuid not null,
  old_name   text not null,
  new_name   text not null,
  at         timestamptz not null default now());
create index if not exists username_history_account on private.username_history (account_id, at);
alter table private.username_history enable row level security;
revoke all on private.username_history from public, anon, authenticated;

-- how long after a change the next one waits
create or replace function private.username_change_wait() returns interval
language sql immutable set search_path = '' as $$ select interval '90 days' $$;

-- is this (normalized) name another account's? Its profile's name, or the sign-in address of an old in-game account
-- made from that name (username@players...: such an account still signs in with it, so the name stays its own)
create or replace function private.username_in_use(p_norm text, p_except uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where username_norm = p_norm and (p_except is null or id <> p_except))
      or exists (select 1 from auth.users u where lower(u.email) = public.username_local_part(p_norm) || '@players.serpents-oath.invalid'
                   and (p_except is null or u.id <> p_except)) $$;

-- a free generated name: Player + 4 digits; 6 digits after 8 misses, 8 digits after 16 (null after 40: nobody is that unlucky)
create or replace function private.new_username() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare c text; i int;
begin
  for i in 1..40 loop
    c := 'Player' || case when i <= 8 then (1000 + floor(random() * 9000))::int::text
                          when i <= 16 then (100000 + floor(random() * 900000))::int::text
                          else (10000000 + floor(random() * 90000000))::int::text end;
    if not private.username_in_use(public.norm_name(c)) then return c; end if;
  end loop;
  return null;
end $$;
revoke all on function private.username_change_wait(), private.username_in_use(text, uuid), private.new_username() from public, anon, authenticated;

-- the profile of a new account under a generated name (two sign-ups at the same moment may draw the same name: again then)
create or replace function private.profile_with_new_username(p_uid uuid, p_birth date, p_gender text, p_terms text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c text; i int;
begin
  for i in 1..10 loop
    c := private.new_username();
    if c is null then exit; end if;
    begin
      insert into public.profiles (id, username, username_norm, birth_date, gender, terms_version, terms_accepted_at)
      values (p_uid, c, public.norm_name(c), p_birth, p_gender, p_terms, case when p_terms is not null then now() end);
      return;
    exception when unique_violation then
      if exists (select 1 from public.profiles where id = p_uid) then return; end if;   -- (the account has its profile already)
    end;
  end loop;
  raise exception 'USERNAME_TAKEN' using errcode = 'P0001';
end $$;
revoke all on function private.profile_with_new_username(uuid, date, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The sign-up trigger (20261109160000_account_profile.sql), with one more case: the full registration (a real address,
-- birth date / gender / terms in the metadata) with NO username gets a generated one. Everything else is as it was.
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
  is_full := meta ? 'birth_date' or meta ? 'gender' or meta ? 'terms_version';
  if is_full and btrim(coalesce(uname, '')) = '' then
    -- no username asked for (Roy 20.11): the details are checked as always, the public name is made here
    b := private.try_date(meta ->> 'birth_date'); g := meta ->> 'gender'; tv := meta ->> 'terms_version';
    problem := private.profile_problem(b, g, tv);
    if problem is not null then raise exception '%', problem using errcode = 'P0001'; end if;
    perform private.profile_with_new_username(new.id, b, g, tv);
    return new;
  end if;
  problem := public.username_problem(uname);
  if problem is not null then raise exception 'USERNAME_INVALID:%', problem using errcode = 'P0001'; end if;
  n := public.norm_name(uname);
  legacy := split_part(lower(coalesce(new.email, '')), '@', 1) = public.username_local_part(n);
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

-- ---------------------------------------------------------------------------------------------------------------------
-- account_status() (20261116120000_invite_codes.sql), with username_next_change: null when the name may be changed now,
-- else the time from which it may
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.account_status() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); p public.profiles; lg jsonb := private.legal(); inv boolean; prob text; nx timestamptz;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  inv := private.invited(uid);
  select * into p from public.profiles where id = uid;
  if not found then
    return jsonb_build_object('has_profile', false, 'ready', false, 'problem', case when inv then 'NO_PROFILE' else 'INVITE_REQUIRED' end, 'needs_invite', not inv,
      'terms_current', lg ->> 'terms_version', 'min_age', (lg ->> 'min_age')::int);
  end if;
  prob := coalesce(case when inv then null else 'INVITE_REQUIRED' end, private.profile_problem(p.birth_date, p.gender, p.terms_version));
  nx := p.username_changed_at + private.username_change_wait();
  return jsonb_build_object('has_profile', true, 'username', p.username, 'is_admin', p.is_admin,
    'birth_date', p.birth_date, 'gender', p.gender, 'terms_version', p.terms_version, 'terms_accepted_at', p.terms_accepted_at,
    'problem', prob, 'ready', prob is null, 'needs_invite', not inv,
    'terms_current', lg ->> 'terms_version', 'min_age', (lg ->> 'min_age')::int,
    'username_next_change', case when nx > now() then nx end);
end $$;
revoke all on function public.account_status() from public, anon;
grant execute on function public.account_status() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- complete_profile() (20261109160000_account_profile.sql): an account with no profile yet (a first Google sign-in) that
-- gives no username gets a generated one; with a username it is as before. The rest is unchanged.
-- ---------------------------------------------------------------------------------------------------------------------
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
  elsif btrim(coalesce(p_username, '')) = '' then
    perform private.profile_with_new_username(uid, p_birth_date, p_gender, p_terms_version);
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
-- The player changes the public name. Errors: NOT_SIGNED_IN, NO_PROFILE, USERNAME_CHANGE_WAIT (detail: the time from
-- which the next change is allowed), USERNAME_INVALID:<rule>, USERNAME_SAME, USERNAME_TAKEN. Returns account_status().
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.change_username(p_username text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); p public.profiles; problem text; nn text; n text; nx timestamptz;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into p from public.profiles where id = uid for update;
  if not found then raise exception 'NO_PROFILE' using errcode = 'P0001'; end if;
  nx := p.username_changed_at + private.username_change_wait();
  if nx > now() then
    raise exception 'USERNAME_CHANGE_WAIT' using errcode = 'P0001', detail = to_char(nx at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      hint = 'The name was changed less than 90 days ago; the next change is allowed from the time in the detail.';
  end if;
  problem := public.username_problem(btrim(coalesce(p_username, '')));
  if problem is not null then raise exception 'USERNAME_INVALID:%', problem using errcode = 'P0001'; end if;
  nn := normalize(btrim(p_username), NFKC); n := public.norm_name(nn);
  if nn = p.username then raise exception 'USERNAME_SAME' using errcode = 'P0001'; end if;
  if private.username_in_use(n, uid) then raise exception 'USERNAME_TAKEN' using errcode = 'P0001'; end if;
  begin
    update public.profiles set username = nn, username_norm = n, username_changed_at = now() where id = uid;
  exception when unique_violation then
    raise exception 'USERNAME_TAKEN' using errcode = 'P0001';
  end;
  insert into private.username_history (account_id, old_name, new_name) values (uid, p.username, nn);
  return public.account_status();
end $$;
revoke all on function public.change_username(text) from public, anon;
grant execute on function public.change_username(text) to authenticated;
