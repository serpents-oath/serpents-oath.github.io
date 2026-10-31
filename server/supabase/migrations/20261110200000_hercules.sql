-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: HERCULES Anti-Cheat, the server's side of the launcher's launch gate
-- (hercules/HERCULES_ANTICHEAT_LAUNCH_FLOW.md; hercules/README.md). Runs after 20261110180000_anticheat_rules.sql.
-- It can be run again (the table is made if missing, functions replaced, the config row kept once set).
--
-- What happens: before ONLINE starts, the desktop launcher's launch gate has verified the HERCULES package (signed
-- release manifest, every file's SHA-256, version and protocol compatible, the runtime initialised). It then tells the
-- server with public.hercules_attest(p_info): HERCULES' version and protocol, the launcher's version, the platform, the
-- mode, the game round and release serial, and the names of the checks it passed. The server keeps a short record and
-- answers { ok, min_version, protocol, server_time, reason }. A launcher whose HERCULES is older than `min_version` (or
-- speaks another protocol) is answered ok = false, and the launcher shows the "version mismatch" screen with the update.
--
-- Honestly: this is a statement from the player's own computer, not proof. A modified client can send anything or skip
-- it; nothing here is used to ban (the server's own checks, 20261110140000_anticheat.sql, stay authoritative). It is
-- there so that (1) the server can require a minimum HERCULES version for online play when one is released, and (2) GMs
-- can see, next to an account's flags, whether it plays through the launcher's gate (private.hercules_board). Reports of
-- a changed file go through ac_client_report('integrity', ...) as before (a client flag never bans, see
-- 20261110160000_anticheat_ban_policy.sql).
--
-- private.online_config 'hercules': min_version (text, "1.0.0"), protocol (int, 1), throttle_s (one row per account per
-- that many seconds; calls in between are answered but not stored, 30), keep_days (rows older than this are removed
-- when the account attests again, 30).
-- New function: hercules_attest (players). Errors: NOT_SIGNED_IN, INFO_INVALID.
-- =====================================================================================================================

insert into private.online_config (key, value) values ('hercules', '{
  "min_version": "1.0.0", "protocol": 1, "throttle_s": 30, "keep_days": 30
}'::jsonb)
on conflict (key) do nothing;

create table if not exists private.hercules_attestations (
  id          bigserial primary key,
  account_id  uuid not null,
  at          timestamptz not null default now(),
  ok          boolean not null,
  reason      text,
  version     text not null,
  protocol    int not null,
  launcher    text,
  platform    text,
  mode        text not null,
  game_round  int,
  serial      bigint,
  checks      jsonb not null default '[]'::jsonb
);
create index if not exists hercules_attestations_account_at on private.hercules_attestations (account_id, at desc);
alter table private.hercules_attestations enable row level security;
revoke all on private.hercules_attestations from public, anon, authenticated;

-- "1.2.3" -> {1,2,3} (arrays compare element by element); null when it is not a version
create or replace function private.hercules_ver(p text) returns int[]
language sql immutable set search_path = ''
as $$ select case when p ~ '^\d{1,4}\.\d{1,4}\.\d{1,4}$' then string_to_array(p, '.')::int[] end $$;
revoke all on function private.hercules_ver(text) from public, anon, authenticated;

create or replace function private.hercules_cfg(p_key text, p_default text) returns text
language sql stable security definer set search_path = ''
as $$ select coalesce((select value ->> p_key from private.online_config where key = 'hercules'), p_default) $$;
revoke all on function private.hercules_cfg(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the launcher, before ONLINE starts. p_info: { version, protocol, launcher, platform, mode, game_round, serial, checks }
-- (checks: [{ name, ok }], at most 16). Returns { ok, min_version, protocol, server_time, reason }.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.hercules_attest(p_info jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v text; pr int; md text; ok boolean := true; why text := null;
  min_v text := private.hercules_cfg('min_version', '1.0.0');
  want_pr int := coalesce(private.hercules_cfg('protocol', '1')::int, 1);
  throttle int := greatest(0, coalesce(private.hercules_cfg('throttle_s', '30')::int, 30));
  keep int := greatest(1, coalesce(private.hercules_cfg('keep_days', '30')::int, 30));
  ch jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_info) <> 'object' or octet_length(p_info::text) > 4096 then raise exception 'INFO_INVALID' using errcode = 'P0001'; end if;
  v := p_info ->> 'version';
  md := p_info ->> 'mode';
  if private.hercules_ver(v) is null or jsonb_typeof(p_info -> 'protocol') <> 'number' or md is null or md not in ('online', 'campaign') then
    raise exception 'INFO_INVALID' using errcode = 'P0001';
  end if;
  pr := (p_info ->> 'protocol')::numeric::int;
  if pr <> want_pr then ok := false; why := 'PROTOCOL';
  elsif private.hercules_ver(min_v) is not null and private.hercules_ver(v) < private.hercules_ver(min_v) then ok := false; why := 'VERSION';
  end if;
  -- the names of the checks the gate passed, nothing else (no paths, no tokens)
  select coalesce(jsonb_agg(jsonb_build_object('name', left(c ->> 'name', 32), 'ok', jsonb_typeof(c -> 'ok') = 'boolean' and (c ->> 'ok')::boolean)), '[]'::jsonb)
    into ch
    from (select c from jsonb_array_elements(case when jsonb_typeof(p_info -> 'checks') = 'array' then p_info -> 'checks' else '[]'::jsonb end) c limit 16) x
   where jsonb_typeof(c) = 'object' and jsonb_typeof(c -> 'name') = 'string';
  if not exists (select 1 from private.hercules_attestations a where a.account_id = uid and a.at > now() - make_interval(secs => throttle)) then
    insert into private.hercules_attestations (account_id, ok, reason, version, protocol, launcher, platform, mode, game_round, serial, checks)
    values (uid, ok, why, v, pr, left(p_info ->> 'launcher', 16), left(p_info ->> 'platform', 24), md,
            case when jsonb_typeof(p_info -> 'game_round') = 'number' then least(1000000, (p_info ->> 'game_round')::numeric)::int end,
            case when jsonb_typeof(p_info -> 'serial') = 'number' then (p_info ->> 'serial')::numeric::bigint end, ch);
    delete from private.hercules_attestations a where a.account_id = uid and a.at < now() - make_interval(days => keep);
  end if;
  return jsonb_build_object('ok', ok, 'min_version', min_v, 'protocol', want_pr, 'server_time', now(), 'reason', why);
end $$;
revoke all on function public.hercules_attest(jsonb) from public, anon, authenticated;
grant execute on function public.hercules_attest(jsonb) to authenticated;

-- GMs (the SQL editor: select * from private.hercules_board;): each account's latest attestation and how often it plays
-- through the launcher's gate, next to its anticheat flags
create or replace view private.hercules_board as
  select distinct on (a.account_id) a.account_id, p.username, a.at as last_at, a.ok, a.reason, a.version, a.launcher,
         a.platform, a.mode, a.game_round, a.serial,
         (select count(*) from private.hercules_attestations b where b.account_id = a.account_id) as attestations,
         (select count(*) from private.anticheat_flags f where f.account_id = a.account_id) as flags
    from private.hercules_attestations a
    left join public.profiles p on p.id = a.account_id
   order by a.account_id, a.at desc;
revoke all on private.hercules_board from public, anon, authenticated;
