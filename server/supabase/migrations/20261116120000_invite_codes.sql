-- The Serpent's Oath BETA (Roy 1.11): no account without an invitation code. A code is 8 letters and digits that only
-- Roy makes, in the SQL Editor:   select * from public.invite_new(5, 'for the testers');   (five new codes, one use each)
--   * email sign-up (the launcher, the game, the website): the code comes in the sign-up's metadata (invite_code); the
--     sign-up is refused (INVITE_REQUIRED / INVITE_INVALID) without a valid, unused one, and a good one is used up in the
--     same transaction (a sign-up that fails for any other reason leaves the code unused);
--   * Google / Facebook: that sign-up cannot be refused (it would break signing in for everyone), so the account is made
--     but is NOT READY (account_status.needs_invite): no character, no online play, until redeem_invite(code) with a good code;
--   * every account that exists now is let in (invite_grandfathered), once, when this file first runs;
--   * Roy can open registration again:  update private.invite_config set required = false;   (true closes it).
-- Roy reads who used which code in private.invite_codes. Paste after 20261115120000_bank_lease.sql.

do $$ begin
  if to_regclass('private.invite_grandfathered') is null then
    create table private.invite_grandfathered (account_id uuid primary key, at timestamptz not null default now());
    insert into private.invite_grandfathered (account_id) select id from auth.users on conflict do nothing;
  end if;
end $$;
alter table private.invite_grandfathered enable row level security;
revoke all on private.invite_grandfathered from public, anon, authenticated;

create table if not exists private.invite_codes (
  code text primary key check (code ~ '^[A-Z0-9]{8}$'),
  note text, created_at timestamptz not null default now(),
  used_by uuid, used_at timestamptz);
create index if not exists invite_codes_used_by on private.invite_codes (used_by);
alter table private.invite_codes enable row level security;
revoke all on private.invite_codes from public, anon, authenticated;

create table if not exists private.invite_config (only_row boolean primary key default true check (only_row), required boolean not null default true);
insert into private.invite_config (only_row, required) values (true, true) on conflict do nothing;
alter table private.invite_config enable row level security;
revoke all on private.invite_config from public, anon, authenticated;

-- new codes (no 0 O 1 I, so a code read aloud or typed from a screenshot is not mistaken); only Roy runs this
create or replace function public.invite_new(p_count int default 1, p_note text default null) returns table (code text)
language plpgsql volatile security definer set search_path = ''
as $$
declare n int := 0; c text; b bytea; i int; alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if p_count is null or p_count < 1 or p_count > 200 then raise exception 'INVITE_COUNT' using errcode = 'P0001'; end if;
  while n < p_count loop
    b := extensions.gen_random_bytes(8); c := '';
    for i in 0..7 loop c := c || substr(alpha, 1 + (get_byte(b, i) % 32), 1); end loop;
    begin insert into private.invite_codes (code, note) values (c, p_note); code := c; n := n + 1; return next; exception when unique_violation then null; end;
  end loop;
end $$;
revoke all on function public.invite_new(int, text) from public, anon, authenticated;

create or replace function private.invite_required() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select required from private.invite_config), true) $$;
create or replace function private.invited(p_uid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select not private.invite_required() or exists (select 1 from private.invite_codes where used_by = p_uid)
    or exists (select 1 from private.invite_grandfathered where account_id = p_uid) $$;
create or replace function private.invite_norm(p text) returns text language sql immutable set search_path = '' as $$ select upper(btrim(coalesce(p, ''))) $$;
-- use a code up for an account: INVITE_INVALID unless it exists and is free
create or replace function private.invite_use(p_uid uuid, p_code text) returns void language plpgsql security definer set search_path = '' as $$
declare c text := private.invite_norm(p_code);
begin
  if c = '' then raise exception 'INVITE_REQUIRED' using errcode = 'P0001'; end if;
  if c !~ '^[A-Z0-9]{8}$' then raise exception 'INVITE_INVALID' using errcode = 'P0001'; end if;
  update private.invite_codes set used_by = p_uid, used_at = now() where code = c and used_by is null;
  if not found then raise exception 'INVITE_INVALID' using errcode = 'P0001'; end if;
end $$;
revoke all on function private.invite_required(), private.invited(uuid), private.invite_norm(text), private.invite_use(uuid, text) from public, anon, authenticated;

-- the gate on sign-up (before the profile trigger, which runs after the insert)
create or replace function private.invite_gate() returns trigger language plpgsql security definer set search_path = '' as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
begin
  if not private.invite_required() then return new; end if;
  if provider not in ('email', 'phone') or meta ? 'sub' or meta ? 'provider_id' or meta ? 'iss' then return new; end if;   -- OAuth: not ready until redeemed
  perform private.invite_use(new.id, meta ->> 'invite_code');
  return new;
end $$;
revoke all on function private.invite_gate() from public, anon, authenticated;
drop trigger if exists invite_gate on auth.users;
create trigger invite_gate before insert on auth.users for each row execute function private.invite_gate();

-- a signed-in account redeems a code (the Google / Facebook route)
create or replace function public.redeem_invite(p_code text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if private.invited(uid) then return public.account_status(); end if;
  perform private.invite_use(uid, p_code);
  return public.account_status();
end $$;
revoke all on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;

-- ready now also means invited
create or replace function private.account_ready(p_uid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select private.profile_problem(p.birth_date, p.gender, p.terms_version) is null from public.profiles p where p.id = p_uid), false) and private.invited(p_uid) $$;
revoke all on function private.account_ready(uuid) from public, anon, authenticated;

create or replace function public.account_status() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); p public.profiles; lg jsonb := private.legal(); inv boolean; prob text;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  inv := private.invited(uid);
  select * into p from public.profiles where id = uid;
  if not found then
    return jsonb_build_object('has_profile', false, 'ready', false, 'problem', case when inv then 'NO_PROFILE' else 'INVITE_REQUIRED' end, 'needs_invite', not inv,
      'terms_current', lg ->> 'terms_version', 'min_age', (lg ->> 'min_age')::int);
  end if;
  prob := coalesce(case when inv then null else 'INVITE_REQUIRED' end, private.profile_problem(p.birth_date, p.gender, p.terms_version));
  return jsonb_build_object('has_profile', true, 'username', p.username, 'is_admin', p.is_admin,
    'birth_date', p.birth_date, 'gender', p.gender, 'terms_version', p.terms_version, 'terms_accepted_at', p.terms_accepted_at,
    'problem', prob, 'ready', prob is null, 'needs_invite', not inv,
    'terms_current', lg ->> 'terms_version', 'min_age', (lg ->> 'min_age')::int);
end $$;
revoke all on function public.account_status() from public, anon;
grant execute on function public.account_status() to authenticated;
