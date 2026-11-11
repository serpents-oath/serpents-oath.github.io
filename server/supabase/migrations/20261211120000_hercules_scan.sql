-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: HERCULES Anti-Cheat, the third-party program check's record (Roy 11.11: "the game as
-- protected as possible ... physically (third-party program checks)"). Runs after 20261110200000_hercules.sql.
-- It can be run again (the table is made if missing, functions replaced, the config row kept once set).
--
-- What happens: before ONLINE starts, and every ~45 s while it runs, the desktop launcher (launcher/app/lib/scan.js)
-- compares the programs running on the player's computer with the signed signature list in the HERCULES package
-- (game/hercules/hercules-signatures.json). The comparison happens on the player's computer. When a signature matches,
-- the launcher calls public.hercules_scan_report(p_info) with ONLY: the signature's id (e.g. "cheat-engine"), its level
-- (block / warn), how it matched (process / title / product / module / driver / hash / switch / ...), when (pre-online /
-- online), the list's version, and the launcher / HERCULES versions and platform. Never a process list, a path, a window
-- title or anything else about the computer.
--
-- The server records it for the GMs (private.hercules_scan_hits, private.hercules_scan_board) and, for a 'block'
-- signature, adds a low 'client_tool' flag through private.ac_flag (source 'client'): the anticheat rules never ban for a
-- client flag (20261110180000_anticheat_rules.sql, ac_action), so this NEVER bans or kicks anyone. The launcher itself
-- refuses ONLINE while a 'block' tool runs; this is only the record. Honestly: a modified launcher can skip the call.
--
-- private.online_config 'hercules_scan': throttle_s (one row per account and signature per that many seconds; calls in
-- between are answered but not stored, 300), hour_max (at most this many rows per account per hour, 30), keep_days
-- (rows older than this are removed when the account reports again, 90).
-- New function: hercules_scan_report (players). Errors: NOT_SIGNED_IN, INFO_INVALID.
-- =====================================================================================================================

insert into private.online_config (key, value) values ('hercules_scan', '{
  "throttle_s": 300, "hour_max": 30, "keep_days": 90
}'::jsonb)
on conflict (key) do nothing;

create table if not exists private.hercules_scan_hits (
  id          bigserial primary key,
  account_id  uuid not null,
  at          timestamptz not null default now(),
  sig         text not null,
  level       text not null check (level in ('block', 'warn')),
  how         text,
  phase       text not null check (phase in ('pre-online', 'online')),
  list        text,
  launcher    text,
  hercules    text,
  platform    text
);
create index if not exists hercules_scan_hits_account_at on private.hercules_scan_hits (account_id, at desc);
create index if not exists hercules_scan_hits_sig_at on private.hercules_scan_hits (sig, at desc);
alter table private.hercules_scan_hits enable row level security;
revoke all on private.hercules_scan_hits from public, anon, authenticated;

create or replace function private.hercules_scan_num(p_key text, p_default numeric) returns numeric
language sql stable security definer set search_path = ''
as $$ select coalesce((select case when jsonb_typeof(value -> p_key) = 'number' then (value ->> p_key)::numeric end
                       from private.online_config where key = 'hercules_scan'), p_default) $$;
revoke all on function private.hercules_scan_num(text, numeric) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the launcher, when a signature matched. p_info: { sig, level, how, when, list, launcher, hercules, platform }.
-- Returns true when it was stored, false when throttled.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.hercules_scan_report(p_info jsonb) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  s text; lv text; hw text; ph text; ch uuid;
  throttle numeric := greatest(0, private.hercules_scan_num('throttle_s', 300));
  hour_max numeric := greatest(1, private.hercules_scan_num('hour_max', 30));
  keep numeric := greatest(1, private.hercules_scan_num('keep_days', 90));
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_info) is distinct from 'object' or octet_length(p_info::text) > 1024 then raise exception 'INFO_INVALID' using errcode = 'P0001'; end if;
  s := p_info ->> 'sig'; lv := p_info ->> 'level'; hw := p_info ->> 'how'; ph := p_info ->> 'when';
  if s is null or s !~ '^[a-z0-9][a-z0-9-]{0,39}$' or lv is null or lv not in ('block', 'warn') or ph is null or ph not in ('pre-online', 'online')
     or (hw is not null and hw !~ '^[a-z0-9-]{1,16}$') then
    raise exception 'INFO_INVALID' using errcode = 'P0001';
  end if;
  if exists (select 1 from private.hercules_scan_hits h where h.account_id = uid and h.sig = s and h.at > now() - make_interval(secs => throttle))
     or (select count(*) from private.hercules_scan_hits h where h.account_id = uid and h.at > now() - interval '1 hour') >= hour_max then
    return false;
  end if;
  insert into private.hercules_scan_hits (account_id, sig, level, how, phase, list, launcher, hercules, platform)
  values (uid, s, lv, hw, ph, left(p_info ->> 'list', 20), left(p_info ->> 'launcher', 16), left(p_info ->> 'hercules', 16), left(p_info ->> 'platform', 24));
  delete from private.hercules_scan_hits h where h.account_id = uid and h.at < now() - make_interval(days => keep::int);
  -- a blocking tool also goes on the account's anticheat record (low, source client: never a ban, see the header)
  if lv = 'block' then
    select a.character_id into ch from private.rt_active a where a.account_id = uid;
    perform private.ac_flag(uid, ch, 'client_tool', 'low', jsonb_build_object('sig', s, 'how', hw, 'when', ph, 'source', 'hercules-scan'), 'client');
  end if;
  return true;
end $$;
revoke all on function public.hercules_scan_report(jsonb) from public, anon, authenticated;
grant execute on function public.hercules_scan_report(jsonb) to authenticated;

-- GMs (the SQL editor: select * from private.hercules_scan_board;): per account and signature, how often and when last
create or replace view private.hercules_scan_board as
  select h.account_id, p.username, h.sig, case when bool_or(h.level = 'block') then 'block' else 'warn' end as level, count(*) as hits,
         count(*) filter (where h.phase = 'online') as during_online, min(h.at) as first_at, max(h.at) as last_at,
         (array_agg(h.how order by h.at desc))[1] as last_how, (array_agg(h.launcher order by h.at desc))[1] as launcher
    from private.hercules_scan_hits h
    left join public.profiles p on p.id = h.account_id
   group by h.account_id, p.username, h.sig
   order by max(h.at) desc;
revoke all on private.hercules_scan_board from public, anon, authenticated;
