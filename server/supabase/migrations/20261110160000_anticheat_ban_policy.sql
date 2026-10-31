-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: ANTICHEAT, THE BAN POLICY (Roy 31.10, after the anticheat went in):
--   "If the game detects any abnormal activity by a player who is not an ADMIN/GM (to be defined later), it first alerts
--    the ADMIN/GM users, possibly also by email, and at the same moment sends a message to the whole game that player
--    "name" committed offence "X" according to the suspicions, and will be banned until further notice."
-- Runs after 20261110140000_anticheat.sql (it replaces some of its functions). It can be run again.
--
-- What changes (the checks themselves, 3 to 6 of the anticheat file, stay as they are):
--   1. ANY FLAG THE SERVER ITSELF WRITES (source save | progress: the world save's item / weapon / gear checks, EXP and
--      drachmas), at any severity but info, for an account that is not a GM => a BAN at once:
--        * private.anticheat_kicks with until = 'infinity' (`ban_minutes` null; a number makes it that many minutes);
--        * out of the world now (rt_active), rt_hello answers KICKED, the Realtime write policies refuse it (ac_kicked),
--          its chat is muted for the same time; saves and reports keep working (nothing honest is lost);
--        * an `auto_ban` info row in the log.
--      It lasts until a GM lifts it: admin_anticheat_lift(account), admin_anticheat_unban(name) (chat: /unban name).
--   2. At the same moment:
--        * every GM in the world gets an alert on their own player:<character> topic (event 'ac_alert');
--        * the whole game gets a line on chat:global (event 'ac_ban': {n: name, k: offence kind, min: null | minutes});
--          each page writes it in its own language (js/online/acnotice.js: Hebrew, English, Spanish; friendly offence
--          names per kind): "Player "name" committed offence "X", according to the suspicions, and is banned until
--          further notice.";
--        * the banned page itself gets 'ac_ban' on its player: topic: it leaves the world and shows why (KICKED);
--        * an email to the GM addresses (`gm_emails`), through the edge function ac-notify (Resend), called with pg_net
--          (see 5).
--      Every response is kept in private.ac_notices (one row: what was sent, to whom).
--   3. WITNESS REPORTS FROM OTHER PLAYERS (ac_witness) AND THE GAME'S REPORTS ON ITSELF (ac_client_report) NEVER BAN and
--      are never broadcast: they only alert the GMs in the world (and email them only when `email_alerts` is true). So a
--      group of players can never get an innocent player banned and named in front of everyone.
--   4. GMs ("ADMIN/GM, to be defined later"): private.gm_accounts marks an account as a GM, besides an unlocked admin
--      (profiles.is_admin, "/admin <code>"). A GM is never flagged (so never banned), gets the alerts, and may use the
--      anticheat tools (admin_anticheat_flags / review / lift / unban / bans; chat /flags, /bans, /unban). Only an
--      unlocked admin marks GMs: admin_gm_add(name), admin_gm_remove(name), admin_gm_list() (chat /gm add|remove|list),
--      or in the SQL editor: insert into private.gm_accounts (account_id) values ('<uuid>');
--   5. EMAIL: SQL cannot send mail. When pg_net is enabled and private.ac_notify holds the function's URL and secret
--      (select private.ac_set_notify('https://<ref>.supabase.co/functions/v1/ac-notify', '<AC_NOTIFY_SECRET>');), each
--      notice that should be mailed is POSTed to the function ({type: 'ac_notice', notice, to}) with the header
--      x-ac-secret. A Database Webhook on private.ac_notices inserts works too (the function reads {record}).
--      Without either, nothing is mailed and nothing breaks. A failed call never fails the save that flagged.
--
-- The policy is in private.online_config 'anticheat' (merged in: keys already there keep their values):
--   ban_on        'server_any' (1) | 'server_high' (only high and critical server flags ban) | 'critical' (the first
--                 policy: kick_after critical flags in 24 h kick for kick_minutes) | 'off' (alerts only, no ban)
--   ban_minutes   null = until a GM lifts it; a number = that many minutes
--   broadcast     true: the game-wide line;  alert_gms: true: the GMs' in-game alerts
--   email         true: mail the GMs about bans;  email_alerts: false: also mail them about witness / client alerts
--   gm_emails     the addresses mailed (Roy: the game's address serpents-oath@proton.me)
--   auto_kick     (from the first file) false turns every automatic ban / kick off, whatever ban_on says
-- New functions: admin_anticheat_unban, admin_anticheat_bans, admin_gm_add, admin_gm_remove, admin_gm_list (GMs / admins).
-- NOTE: running 20261110140000_anticheat.sql again ALONE puts its own ac_flag / rt_hello / admin functions back (the
-- first policy) until this file runs again; setup.sql always runs both, in order. tests/anticheat.mjs checks the policy.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- the policy's numbers
-- ---------------------------------------------------------------------------------------------------------------------
insert into private.online_config (key, value) values ('anticheat', '{}'::jsonb) on conflict (key) do nothing;
update private.online_config set value = '{
  "ban_on": "server_any", "ban_minutes": null, "broadcast": true, "alert_gms": true,
  "email": true, "email_alerts": false, "gm_emails": ["serpents-oath@proton.me"]
}'::jsonb || value where key = 'anticheat';

create or replace function private.ac_cfg() returns jsonb
language sql stable security definer set search_path = ''
as $$ select coalesce((select value from private.online_config where key = 'anticheat'), '{}'::jsonb) $$;
revoke all on function private.ac_cfg() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. GMs
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.gm_accounts (
  account_id uuid primary key,
  added_by   uuid,
  note       text check (char_length(note) <= 200),
  at         timestamptz not null default now()
);
alter table private.gm_accounts enable row level security;
revoke all on private.gm_accounts from public, anon, authenticated;

-- a GM: an unlocked admin, or an account in private.gm_accounts
create or replace function private.ac_is_gm(p_uid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select p_uid is not null and (exists (select 1 from public.profiles p where p.id = p_uid and p.is_admin)
                                     or exists (select 1 from private.gm_accounts g where g.account_id = p_uid)) $$;
revoke all on function private.ac_is_gm(uuid) from public, anon, authenticated;

-- for the anticheat tools: raise NOT_ADMIN unless the caller is a GM
create or replace function private.ac_require_gm() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if not private.ac_is_gm(uid) then raise exception 'NOT_ADMIN' using errcode = 'P0001'; end if;
  return uid;
end $$;
revoke all on function private.ac_require_gm() from public, anon, authenticated;

-- an account from a character's name, a username, or the account's id (null when none)
create or replace function private.ac_account_of(p_name text) returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare n text := btrim(coalesce(p_name, '')); a uuid;
begin
  if n = '' then return null; end if;
  if n ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select p.id into a from public.profiles p where p.id = n::uuid;
    if a is not null then return a; end if;
  end if;
  select c.account_id into a from public.characters c where c.name_norm = public.norm_name(n);
  if a is null then select p.id into a from public.profiles p where p.username_norm = public.norm_name(n); end if;
  return a;
end $$;
revoke all on function private.ac_account_of(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2 and 5. what was sent (one row per response) and where the email goes
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.ac_notices (
  id           bigserial primary key,
  at           timestamptz not null default now(),
  kind         text not null check (kind in ('ban', 'alert')),
  flag_id      bigint,
  account_id   uuid,
  character_id uuid,
  name         text,
  offence      text,               -- the flag's kind (item_rate, exp_blatant, witness_speed, ...)
  severity     text,
  source       text,
  detail       jsonb not null default '{}'::jsonb,
  until        timestamptz,        -- a ban's end ('infinity': until a GM lifts it)
  broadcast    boolean not null default false,
  gms_alerted  int not null default 0,
  email        boolean not null default false,  -- should be mailed
  emails       text[] not null default '{}',
  mail_queued  boolean not null default false   -- handed to pg_net
);
create index if not exists ac_notices_at on private.ac_notices (at desc);
alter table private.ac_notices enable row level security;
revoke all on private.ac_notices from public, anon, authenticated;

-- the edge function's address and the shared secret (one row; set in the SQL editor with private.ac_set_notify)
create table if not exists private.ac_notify (
  id     boolean primary key default true check (id),
  url    text,
  secret text
);
alter table private.ac_notify enable row level security;
revoke all on private.ac_notify from public, anon, authenticated;

create or replace function private.ac_set_notify(p_url text, p_secret text) returns void
language sql volatile security definer set search_path = ''
as $$ insert into private.ac_notify (id, url, secret) values (true, nullif(btrim(p_url), ''), nullif(p_secret, ''))
      on conflict (id) do update set url = excluded.url, secret = excluded.secret $$;
revoke all on function private.ac_set_notify(text, text) from public, anon, authenticated;

-- hand one notice to the edge function through pg_net (nothing when pg_net or the address is missing; never raises)
create or replace function private.ac_mail(p_notice bigint) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare s private.ac_notify; n private.ac_notices;
begin
  select * into s from private.ac_notify where id;
  if s.url is null or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return false; end if;
  select * into n from private.ac_notices where id = p_notice;
  if n.id is null or not n.email or cardinality(n.emails) = 0 then return false; end if;
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 8000)'
      using s.url,
            jsonb_build_object('type', 'ac_notice', 'notice', to_jsonb(n) - 'emails' - 'mail_queued', 'to', to_jsonb(n.emails)),
            jsonb_build_object('Content-Type', 'application/json', 'x-ac-secret', coalesce(s.secret, ''));
    update private.ac_notices set mail_queued = true where id = p_notice;
    return true;
  exception when others then
    raise warning 'anticheat: the email call failed: %', sqlerrm;
    return false;
  end;
end $$;
revoke all on function private.ac_mail(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1 to 3. the response to one flag
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.ac_respond(p_flag bigint) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f private.anticheat_flags; cfg jsonb := private.ac_cfg(); mode text := coalesce(private.ac_cfg() ->> 'ban_on', 'server_any');
  ban boolean := false; nm text; ch uuid; mins numeric; till timestamptz; gms int := 0; r record; al jsonb; emails text[];
  mail boolean; bc boolean := false; nid bigint; ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select * into f from private.anticheat_flags where id = p_flag;
  if f.id is null or f.account_id is null or f.severity = 'info' then return; end if;
  if private.ac_is_gm(f.account_id) then return; end if;
  if private.ac_kicked_uid(f.account_id) then return; end if; -- (already out: logged; the GMs were told when it began)

  if f.source in ('save', 'progress') and private.ac_on('auto_kick', true) then
    if mode = 'server_any' then ban := true;
    elsif mode = 'server_high' then ban := private.ac_rank(f.severity) >= private.ac_rank('high');
    elsif mode = 'critical' and f.severity = 'critical' then
      perform private.ac_enforce(f.account_id, f.character_id); -- (the first policy: a short kick, no broadcast)
    end if;
  end if;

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
    -- the banned page: out of the world, and why
    if ch is not null then
      perform realtime.send(jsonb_build_object('k', f.kind, 'min', mins, 'at', ms), 'ac_ban', 'player:' || ch::text, true);
    end if;
    -- the whole game
    if private.ac_on('broadcast', true) then
      perform realtime.send(jsonb_build_object('n', nm, 'k', f.kind, 'min', mins, 'at', ms), 'ac_ban', 'chat:global', true);
      bc := true;
    end if;
  end if;

  -- the GMs in the world
  if private.ac_on('alert_gms', true) then
    al := jsonb_build_object('id', f.id, 'n', nm, 'c', f.character_id, 'k', f.kind, 'sev', f.severity, 'src', f.source,
      'ban', ban, 'min', mins, 'detail', f.detail, 'at', ms);
    for r in select a.character_id from private.rt_active a where a.at > now() - interval '1 day' and private.ac_is_gm(a.account_id) loop
      perform realtime.send(al, 'ac_alert', 'player:' || r.character_id::text, true);
      gms := gms + 1;
    end loop;
  end if;

  -- the email (5)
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

-- write a flag (as before: once per (character, kind) per throttle_s unless more severe), never for a GM, then respond
create or replace function private.ac_flag(p_uid uuid, p_char uuid, p_kind text, p_sev text, p_detail jsonb, p_source text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare fid bigint;
begin
  if p_uid is not null and private.ac_is_gm(p_uid) then return false; end if; -- (4: a GM is never checked)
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

-- ---------------------------------------------------------------------------------------------------------------------
-- the tools: the anticheat ones open to GMs, marking GMs to unlocked admins only
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.admin_anticheat_flags(p_min text default 'low', p_since timestamptz default null, p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.ac_require_gm();
  return coalesce((select jsonb_agg(x order by x.at desc) from (
    select f.id, f.at, f.kind, f.severity, f.source, f.detail, f.character_id, c.name, f.account_id, p.username,
           private.ac_kicked_uid(f.account_id) as kicked,
           (select jsonb_agg(jsonb_build_object('verdict', r.verdict, 'note', r.note, 'at', r.at) order by r.at) from private.anticheat_reviews r where r.flag_id = f.id) as reviews
      from private.anticheat_flags f
      left join public.characters c on c.id = f.character_id
      left join public.profiles p on p.id = f.account_id
     where private.ac_rank(f.severity) >= coalesce(private.ac_rank(p_min), 0)
       and (p_since is null or f.at >= p_since)
     order by f.at desc
     limit greatest(1, least(500, coalesce(p_limit, 50)))) x), '[]'::jsonb);
end $$;

create or replace function public.admin_anticheat_review(p_flag bigint, p_verdict text, p_note text default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.ac_require_gm();
begin
  if p_verdict is null or p_verdict not in ('ok', 'cheat', 'unsure') then raise exception 'VERDICT_INVALID' using errcode = 'P0001'; end if;
  if not exists (select 1 from private.anticheat_flags where id = p_flag) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  insert into private.anticheat_reviews (flag_id, by_uid, verdict, note) values (p_flag, uid, p_verdict, left(p_note, 500));
end $$;

-- end an account's ban / kick (and the chat mute it set) now. Errors: NOT_ADMIN. Returns how many were lifted.
create or replace function public.admin_anticheat_lift(p_account uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.ac_require_gm(); n int;
begin
  update private.anticheat_kicks set lifted_at = now(), lifted_by = uid where account_id = p_account and lifted_at is null and until > now();
  get diagnostics n = row_count;
  update private.chat_mutes set until = now() where account_id = p_account and reason = 'anticheat' and until > now();
  insert into private.admin_log (user_id, action, detail) values (uid, 'anticheat_lift', jsonb_build_object('account', p_account, 'kicks', n));
  insert into private.anticheat_flags (account_id, kind, severity, source, detail) values (p_account, 'kick_lifted', 'info', 'gm', jsonb_build_object('by', uid, 'kicks', n));
  return n;
end $$;

-- the same by a character's name or a username (chat: /unban name). Returns {account_id, name, lifted}.
-- Errors: NOT_ADMIN, NO_SUCH_PLAYER.
create or replace function public.admin_anticheat_unban(p_name text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare a uuid; n int;
begin
  perform private.ac_require_gm();
  a := private.ac_account_of(p_name);
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  n := public.admin_anticheat_lift(a);
  return jsonb_build_object('account_id', a, 'name', btrim(p_name), 'lifted', n);
end $$;

-- who is banned / kicked now (chat: /bans). Errors: NOT_ADMIN.
create or replace function public.admin_anticheat_bans() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.ac_require_gm();
  return coalesce((select jsonb_agg(x order by x.at desc) from (
    select k.id, k.at, k.account_id, p.username, k.reason, case when isfinite(k.until) then to_jsonb(k.until) else 'null'::jsonb end as until,
           (select string_agg(c.name, ', ' order by c.slot) from public.characters c where c.account_id = k.account_id) as names
      from private.anticheat_kicks k left join public.profiles p on p.id = k.account_id
     where k.lifted_at is null and k.until > now()
     order by k.at desc limit 50) x), '[]'::jsonb);
end $$;

-- mark / unmark an account as a GM (unlocked admins only). Returns {account_id, username}. Errors: NOT_ADMIN, NO_SUCH_PLAYER.
create or replace function public.admin_gm_add(p_name text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.require_admin(); a uuid := private.ac_account_of(p_name);
begin
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  insert into private.gm_accounts (account_id, added_by, note) values (a, uid, left(p_note, 200)) on conflict (account_id) do nothing;
  -- (a GM is never banned: one in force ends)
  update private.anticheat_kicks set lifted_at = now(), lifted_by = uid where account_id = a and lifted_at is null and until > now();
  update private.chat_mutes set until = now() where account_id = a and reason = 'anticheat' and until > now();
  insert into private.admin_log (user_id, action, detail) values (uid, 'gm_add', jsonb_build_object('account', a));
  return jsonb_build_object('account_id', a, 'username', (select username from public.profiles where id = a));
end $$;

create or replace function public.admin_gm_remove(p_name text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.require_admin(); a uuid := private.ac_account_of(p_name); n int;
begin
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  delete from private.gm_accounts where account_id = a;
  get diagnostics n = row_count;
  insert into private.admin_log (user_id, action, detail) values (uid, 'gm_remove', jsonb_build_object('account', a));
  return n > 0;
end $$;

create or replace function public.admin_gm_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('account_id', g.account_id, 'username', p.username, 'note', g.note, 'at', g.at,
           'names', (select string_agg(c.name, ', ' order by c.slot) from public.characters c where c.account_id = g.account_id)) order by g.at)
      from private.gm_accounts g left join public.profiles p on p.id = g.account_id), '[]'::jsonb);
end $$;

revoke all on function public.admin_anticheat_flags(text, timestamptz, int), public.admin_anticheat_review(bigint, text, text),
  public.admin_anticheat_lift(uuid), public.admin_anticheat_unban(text), public.admin_anticheat_bans(),
  public.admin_gm_add(text, text), public.admin_gm_remove(text), public.admin_gm_list() from public, anon, authenticated;
grant execute on function public.admin_anticheat_flags(text, timestamptz, int), public.admin_anticheat_review(bigint, text, text),
  public.admin_anticheat_lift(uuid), public.admin_anticheat_unban(text), public.admin_anticheat_bans(),
  public.admin_gm_add(text, text), public.admin_gm_remove(text), public.admin_gm_list() to authenticated;

-- is the caller a GM (unlocked admin or marked)? The game asks before showing GM-only tools.
create or replace function public.ac_is_gm() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.ac_is_gm(auth.uid()) $$;
revoke all on function public.ac_is_gm() from public, anon, authenticated;
grant execute on function public.ac_is_gm() to authenticated;
