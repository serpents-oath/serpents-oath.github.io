-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: ANTICHEAT, THE RULES (Roy 31.10, after the ban policy went in):
--   "All the ADMIN and GM settings must happen outside the game, together with you, through the database. ... As for weapons
--    and drops, there is no reason someone who took an item from /drop gets a ban. And no reason someone gets a ban for having
--    a weapon levels above them in the inventory. If they WEAR a weapon several levels above them while not at that level,
--    that is another matter, and of course that must be a ban. If you see someone pulling all the monsters to them, they
--    should get a ban. ... Then decide for yourself what to ban for."
-- Runs after 20261110160000_anticheat_ban_policy.sql (it replaces some of its functions and of the anticheat's). It can be
-- run again (tables made if missing, columns added if missing, functions replaced; the config's tuned values are kept).
--
-- What changes:
--   1. GM SETTINGS ARE SQL-ONLY. admin_gm_add / admin_gm_remove / admin_gm_list can no longer be called through the API (not
--      by players, not by unlocked admins): they are granted to service_role only and refuse any call that carries a
--      player's JWT (FORBIDDEN). Roy runs them in the SQL editor:  select public.admin_gm_add('name', 'note');
--      The chat's /gm is gone (js/admindrop.js). The admin code was already SQL-only (admin_set_code: service_role, and it
--      refuses a player's JWT).
--      WHO MAY UNLOCK ADMIN is SQL-only too (the coordinator, for Roy, 31.10): private.admin_accounts lists the accounts
--      allowed; "/admin <code>" (admin_unlock) works only for an account on the list AND with the right code. An account
--      not on the list gets {ok: false, error: 'NOT_ALLOWED'} (the code is not even compared, no try is counted). AN EMPTY
--      LIST MEANS NOBODY CAN UNLOCK, and this file takes admin away from every unlocked account not on the list (also on
--      a re-run). Roy adds himself in the SQL editor, then types /admin <code> in the game again:
--        select public.admin_allow_add('his username or character name', 'Roy');
--      admin_allow_remove(name) takes it away (and the admin it unlocked); admin_allow_list() lists them.
--      The GM ACTIONS stay in the chat: /flags, /bans, /unban (admin_anticheat_*).
--   2. /drop IS RECORDED AND NEVER BANS. The admin's page calls admin_grant_record(character, item, count, where) for each
--      /drop (js/admindrop.js); admins only. private.admin_grants keeps {who, which character, item, count, left, where}.
--      Every save check (item_rate, item_count's over-max, item_unknown, quest_item_excess, kit_rate) first takes what a
--      character gained out of the open grants of that item (`grant_ttl_s`, a day): the character's own grants first, then
--      anyone's, because a /drop lies on the ground for anyone after 15 s (online/netloot.js), and the admin may pass it on
--      by throwing it from the satchel. Drachmas from /drop: report_progress takes the held part out of the drachma grants
--      and adds it to the purse (no drachma_held). Trades were never counted (trade_confirm writes both worlds itself), so
--      the receiver of a traded /drop item is never flagged. private.admin_grant_claims records who took what from a grant.
--   3. OVER-LEVEL GEAR: CARRIED IS FINE, WORN IS A BAN.
--        * carry_level (info, never a response): a weapon or piece newly in the satchel whose level is over the character's
--          level + `equip_margin`. Logged for the board, nothing else.
--        * equip_level (high, BAN): one WORN over level + `equip_margin` (5) that is still worn, and still over the server's
--          level, `equip_confirm_s` (60 s) after it was first seen worn. The wait covers an honest level-up whose progress
--          report reaches the server after the save that put the new piece on (saves go before reports, every 15 s).
--          Pieces worn before the anticheat first saw the character stay grandfathered (as before).
--   4. MOB VACUUM (pulling the monsters to oneself). The server never sees a monster: one page RUNS each shared monster
--      (online/authority.js) and its states go page to page, signed. So the pages that watch judge, and the server only
--      counts independent witnesses and checks the target's EXP:
--        * a page reports ac_witness(runner, 'vacuum', {mobs, spots, jump, v}) when, twice within a minute, at least 8
--          monsters of at least 3 different spots, RUN BY THAT PLAYER, landed within 6 m of that player, each either
--          jumping 15 m or more at 30 m/s or more (the fastest monster runs 13), or 100 m or more from where it was
--          first seen (twice the longest leash, 45) (js/online/vacwatch.js). The runner is the only page that can move them for
--          everyone, so it is the only one ever accused: a page cannot make another player's monsters move.
--        * the server: a report under `vac_mobs` (8) monsters or `vac_spots` (3) spots is ignored. witness_vacuum (low,
--          alert); witness_vacuum_confirmed (medium, alert) at `vac_confirm` (2) independent witnesses; and VACUUM (high,
--          BAN) only when `vac_ban_witnesses` (3) independent witnesses saw it within `vac_window_s` (10 min) AND the
--          target's own EXP in the last `vac_exp_s` (10 min) is over `vac_exp_kills` (300) on-level kills (killExp(L) =
--          10 + 6 L). Independent: different accounts, none in the target's party, accounts older than `vac_witness_age_h`
--          (48 h) with a character of level `vac_witness_level` (10) or more; members of one party count once, and so do
--          reports from one IP address (a hash of x-forwarded-for; nothing else of it is kept).
--   5. NEW SERVER CHECKS (alerts, never bans):
--        * exp_rate (medium): EXP gained in the last `exp_window_s` (30 min) over `exp_rate_kills` (2,400) on-level kills
--          + `exp_rate_need` (3) x the level's need: damage / cooldown / speed edits and vacuum all show here, and so can an
--          honest marathon with an EXP potion and quests: so a GM looks. (report_progress keeps a short EXP log for it.)
--        * pos_jump (low, log only) and pos_jump_many (medium, alert): the saved position moved over `pos_min_m` (300 m)
--          faster than `pos_speed` (60 m/s, three gallops) between two saves; many of them (`pos_jump_many`, 20) in an hour.
--          Portals, ferries, death and the realms jump honestly, so one is never more than a line in the log.
--   6. THE RESPONSE IS A TABLE IN THE CONFIG. ban_on 'rules' (new default; the older modes still work) reads
--      online_config 'anticheat' -> 'rules': for each flag kind "ban" | "alert" | "log", or by severity
--      {"critical": "ban", "default": "alert"}; "default" for kinds not listed. A witness flag can ban only if its kind is in
--      `witness_ban_kinds` (["vacuum"]); a client flag (ac_client_report) never bans. The defaults (anticheat.md, the ban
--      table): BAN item_count, item_rate critical, kit_rate high, equip_level, exp_blatant, drachma_held high, vacuum;
--      ALERT item_unknown (a game update can add items before the list is updated), item_rate / kit_rate / drachma_held
--      below those, quest_item_excess, exp_rate, pos_jump_many, every witness kind but vacuum, every client kind;
--      LOG carry_level, pos_jump. Change one:  update private.online_config set value = jsonb_set(value, '{rules,item_unknown}', '"ban"') where key = 'anticheat';
--
-- NOTE: running 20261110140000_anticheat.sql or 20261110160000_anticheat_ban_policy.sql again ALONE puts their own versions
-- of the replaced functions back until this file runs again; setup.sql always runs all three, in order.
-- tests/anticheat.mjs checks every rule here.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- the numbers, and the rules (the rules and ban_on 'rules' only the first time: a tuned table is kept on a re-run)
-- ---------------------------------------------------------------------------------------------------------------------
insert into private.online_config (key, value) values ('anticheat', '{}'::jsonb) on conflict (key) do nothing;
update private.online_config set value = '{
  "grant_ttl_s": 86400, "equip_confirm_s": 60,
  "pos_min_m": 300, "pos_speed": 60, "pos_jump_many": 20,
  "exp_window_s": 1800, "exp_rate_kills": 2400, "exp_rate_need": 3,
  "vac_mobs": 8, "vac_spots": 3, "vac_window_s": 600, "vac_confirm": 2, "vac_ban_witnesses": 3,
  "vac_witness_age_h": 48, "vac_witness_level": 10, "vac_exp_s": 600, "vac_exp_kills": 300,
  "witness_ban_kinds": ["vacuum"]
}'::jsonb || value where key = 'anticheat';
update private.online_config set value = value || '{
  "ban_on": "rules",
  "rules": {
    "item_count": "ban",
    "item_unknown": "alert",
    "item_rate": {"critical": "ban", "default": "alert"},
    "quest_item_excess": "alert",
    "kit_rate": {"high": "ban", "critical": "ban", "default": "alert"},
    "equip_level": "ban",
    "carry_level": "log",
    "exp_blatant": "ban",
    "exp_rate": "alert",
    "drachma_held": {"high": "ban", "critical": "ban", "default": "alert"},
    "pos_jump": "log",
    "pos_jump_many": "alert",
    "witness_speed": "alert",
    "witness_speed_confirmed": "alert",
    "witness_vacuum": "alert",
    "witness_vacuum_confirmed": "alert",
    "vacuum": "ban",
    "default": "alert"
  }
}'::jsonb where key = 'anticheat' and not (value ? 'rules');

-- what the rules say for one flag: 'ban' | 'alert' | 'log'
create or replace function private.ac_action(p_kind text, p_sev text, p_source text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare cfg jsonb := private.ac_cfg(); r jsonb; x jsonb; a text; wk jsonb;
begin
  if p_sev = 'info' then return 'log'; end if;
  r := case when jsonb_typeof(cfg -> 'rules') = 'object' then cfg -> 'rules' else '{}'::jsonb end;
  x := r -> p_kind;
  if jsonb_typeof(x) = 'object' then x := coalesce(x -> p_sev, x -> 'default'); end if;
  if x is null or jsonb_typeof(x) <> 'string' then x := r -> 'default'; end if;
  a := coalesce(case when jsonb_typeof(x) = 'string' then x #>> '{}' end, 'alert');
  if a not in ('ban', 'alert', 'log') then a := 'alert'; end if;
  if a = 'ban' then
    wk := case when jsonb_typeof(cfg -> 'witness_ban_kinds') = 'array' then cfg -> 'witness_ban_kinds' else '["vacuum"]'::jsonb end;
    if p_source in ('client', 'auto', 'gm') or (p_source = 'witness' and not wk ? p_kind) then a := 'alert'; end if;
  end if;
  return a;
end $$;
revoke all on function private.ac_action(text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. the response to one flag (20261110160000_anticheat_ban_policy.sql's, with the rules)
-- ---------------------------------------------------------------------------------------------------------------------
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
  if private.ac_is_gm(f.account_id) then return; end if;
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

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. GM settings: SQL only (the SQL editor, or a script with the service_role key)
-- ---------------------------------------------------------------------------------------------------------------------
-- raise FORBIDDEN when the call carries a player's JWT (the API as anon / authenticated), or a signed-in player at all
create or replace function private.ac_sql_only() returns void
language plpgsql stable security definer set search_path = ''
as $$
declare claims jsonb;
begin
  begin claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb; exception when others then claims := null; end;
  if coalesce(claims ->> 'role', '') in ('anon', 'authenticated') or auth.uid() is not null then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end $$;
revoke all on function private.ac_sql_only() from public, anon, authenticated;

-- mark / unmark an account as a GM by a character's name, a username or the account's id. Returns {account_id, username}.
-- Errors: FORBIDDEN (from the API), NO_SUCH_PLAYER.
create or replace function public.admin_gm_add(p_name text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare a uuid;
begin
  perform private.ac_sql_only();
  a := private.ac_account_of(p_name);
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  insert into private.gm_accounts (account_id, added_by, note) values (a, null, left(p_note, 200))
    on conflict (account_id) do update set note = coalesce(excluded.note, gm_accounts.note);
  -- (a GM is never banned: one in force ends)
  update private.anticheat_kicks set lifted_at = now(), lifted_by = null where account_id = a and lifted_at is null and until > now();
  update private.chat_mutes set until = now() where account_id = a and reason = 'anticheat' and until > now();
  insert into private.admin_log (user_id, action, detail) values (null, 'gm_add', jsonb_build_object('account', a, 'by', 'sql'));
  return jsonb_build_object('account_id', a, 'username', (select username from public.profiles where id = a));
end $$;

create or replace function public.admin_gm_remove(p_name text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare a uuid; n int;
begin
  perform private.ac_sql_only();
  a := private.ac_account_of(p_name);
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  delete from private.gm_accounts where account_id = a;
  get diagnostics n = row_count;
  insert into private.admin_log (user_id, action, detail) values (null, 'gm_remove', jsonb_build_object('account', a, 'by', 'sql'));
  return n > 0;
end $$;

create or replace function public.admin_gm_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.ac_sql_only();
  return coalesce((select jsonb_agg(jsonb_build_object('account_id', g.account_id, 'username', p.username, 'note', g.note, 'at', g.at,
           'names', (select string_agg(c.name, ', ' order by c.slot) from public.characters c where c.account_id = g.account_id)) order by g.at)
      from private.gm_accounts g left join public.profiles p on p.id = g.account_id), '[]'::jsonb);
end $$;

revoke all on function public.admin_gm_add(text, text), public.admin_gm_remove(text), public.admin_gm_list() from public, anon, authenticated;
grant execute on function public.admin_gm_add(text, text), public.admin_gm_remove(text), public.admin_gm_list() to service_role;

-- who may unlock admin with the code (SQL editor / service_role only)
create table if not exists private.admin_accounts (
  account_id uuid primary key,
  note       text check (char_length(note) <= 200),
  at         timestamptz not null default now()
);
alter table private.admin_accounts enable row level security;
revoke all on private.admin_accounts from public, anon, authenticated;

-- an admin unlocked before the list existed, or since taken off it, is admin no more
update public.profiles set is_admin = false
 where is_admin and not exists (select 1 from private.admin_accounts a where a.account_id = profiles.id);

-- allow / disallow an account to unlock admin, by a character's name, a username or the account's id. Errors: FORBIDDEN
-- (from the API), NO_SUCH_PLAYER.
create or replace function public.admin_allow_add(p_name text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare a uuid;
begin
  perform private.ac_sql_only();
  a := private.ac_account_of(p_name);
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  insert into private.admin_accounts (account_id, note) values (a, left(p_note, 200))
    on conflict (account_id) do update set note = coalesce(excluded.note, admin_accounts.note);
  insert into private.admin_log (user_id, action, detail) values (null, 'admin_allow', jsonb_build_object('account', a, 'by', 'sql'));
  return jsonb_build_object('account_id', a, 'username', (select username from public.profiles where id = a));
end $$;

create or replace function public.admin_allow_remove(p_name text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare a uuid; n int;
begin
  perform private.ac_sql_only();
  a := private.ac_account_of(p_name);
  if a is null then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  delete from private.admin_accounts where account_id = a;
  get diagnostics n = row_count;
  update public.profiles set is_admin = false where id = a and is_admin; -- (the admin it unlocked goes with it)
  insert into private.admin_log (user_id, action, detail) values (null, 'admin_disallow', jsonb_build_object('account', a, 'by', 'sql'));
  return n > 0;
end $$;

create or replace function public.admin_allow_list() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.ac_sql_only();
  return coalesce((select jsonb_agg(jsonb_build_object('account_id', x.account_id, 'username', p.username, 'note', x.note, 'at', x.at,
           'unlocked', coalesce(p.is_admin, false),
           'names', (select string_agg(c.name, ', ' order by c.slot) from public.characters c where c.account_id = x.account_id)) order by x.at)
      from private.admin_accounts x left join public.profiles p on p.id = x.account_id), '[]'::jsonb);
end $$;

revoke all on function public.admin_allow_add(text, text), public.admin_allow_remove(text), public.admin_allow_list() from public, anon, authenticated;
grant execute on function public.admin_allow_add(text, text), public.admin_allow_remove(text), public.admin_allow_list() to service_role;

-- the unlock (20261026120000_phase_b.sql's, with the list first): {ok:true} | {ok:false, error:'NOT_ALLOWED'} (not on the
-- list: the code is not compared, no try counted) | {ok:false, error:'WRONG_CODE', tries_left} | {ok:false, error:'RATE_LIMITED',
-- retry_after_s} | {ok:false, error:'NOT_CONFIGURED' | 'NOT_SIGNED_IN'}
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
  if not exists (select 1 from private.admin_accounts a where a.account_id = uid) then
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
    insert into private.admin_log (user_id, action) values (uid, 'unlock');
    return jsonb_build_object('ok', true);
  end if;
  insert into private.admin_attempts (user_id, ok) values (uid, false);
  return jsonb_build_object('ok', false, 'error', 'WRONG_CODE', 'tries_left', greatest(0, (lim ->> 'per_user')::int - mine - 1));
end $$;
revoke all on function public.admin_unlock(text) from public, anon;
grant execute on function public.admin_unlock(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. /drop grants
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.admin_grants (
  id           bigserial primary key,
  at           timestamptz not null default now(),
  by_account   uuid not null,                 -- the admin who typed /drop
  character_id uuid,                          -- the admin's character it was dropped for (at her feet / in her satchel)
  item         text not null check (char_length(item) between 1 and 120),
  count        bigint not null check (count > 0),
  left_n       bigint not null check (left_n >= 0),  -- not yet taken by any save
  "where"      text not null check ("where" in ('ground', 'satchel', 'stable'))
);
create index if not exists admin_grants_item on private.admin_grants (item, at desc) where left_n > 0;
alter table private.admin_grants enable row level security;
revoke all on private.admin_grants from public, anon, authenticated;

create table if not exists private.admin_grant_claims (
  id           bigserial primary key,
  grant_id     bigint not null references private.admin_grants (id),
  character_id uuid not null,
  n            bigint not null,
  at           timestamptz not null default now()
);
create index if not exists admin_grant_claims_g on private.admin_grant_claims (grant_id);
alter table private.admin_grant_claims enable row level security;
revoke all on private.admin_grant_claims from public, anon, authenticated;

-- the admin's page records a /drop (js/admindrop.js). Returns the grant's id. Errors: NOT_ADMIN, NOT_FOUND (not her
-- character), GRANT_INVALID.
create or replace function public.admin_grant_record(p_character uuid, p_item text, p_count bigint, p_where text default 'ground') returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.require_admin(); gid bigint;
begin
  if not exists (select 1 from public.characters c where c.id = p_character and c.account_id = uid) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_item is null or char_length(p_item) not between 1 and 120 or p_count is null or p_count < 1 or p_count > 1000000
     or coalesce(p_where, 'ground') not in ('ground', 'satchel', 'stable') then
    raise exception 'GRANT_INVALID' using errcode = 'P0001';
  end if;
  insert into private.admin_grants (by_account, character_id, item, count, left_n, "where")
    values (uid, p_character, p_item, p_count, p_count, coalesce(p_where, 'ground')) returning id into gid;
  insert into private.admin_log (user_id, action, detail) values (uid, 'drop', jsonb_build_object('character', p_character, 'item', p_item, 'n', p_count, 'where', coalesce(p_where, 'ground'), 'grant', gid));
  return gid;
end $$;
revoke all on function public.admin_grant_record(uuid, text, bigint, text) from public, anon, authenticated;
grant execute on function public.admin_grant_record(uuid, text, bigint, text) to authenticated;

-- take up to p_need of p_item out of the open grants (the character's own first, then anyone's, oldest first); returns how much
create or replace function private.ac_grant_claim(p_char uuid, p_item text, p_need numeric) returns numeric
language plpgsql volatile security definer set search_path = ''
as $$
declare got numeric := 0; r record; take bigint;
begin
  if p_need is null or p_need <= 0 or p_item is null then return 0; end if;
  for r in select g.id, g.left_n from private.admin_grants g
            where g.item = p_item and g.left_n > 0 and g.at > now() - make_interval(secs => private.ac_num('grant_ttl_s', 86400))
            order by (g.character_id = p_char) desc nulls last, g.at
            for update loop
    take := least(r.left_n, ceil(p_need - got))::bigint;
    if take <= 0 then exit; end if;
    update private.admin_grants set left_n = left_n - take where id = r.id;
    insert into private.admin_grant_claims (grant_id, character_id, n) values (r.id, p_char, take);
    got := got + take;
    exit when got >= p_need;
  end loop;
  return least(got, p_need);
end $$;
revoke all on function private.ac_grant_claim(uuid, text, numeric) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3 and 5. the world save
-- ---------------------------------------------------------------------------------------------------------------------
alter table private.ac_save_state add column if not exists over_worn jsonb not null default '{}'::jsonb; -- {piece: epoch first seen worn over level}
alter table private.ac_save_state add column if not exists jump_n int not null default 0;
alter table private.ac_save_state add column if not exists jump_since timestamptz;

-- weapons + gear + their spare copies, one count per id, from a world's hero
create or replace function private.ac_kit_ids(h jsonb) returns jsonb
language sql immutable set search_path = ''
as $$ select coalesce(jsonb_object_agg(id, n), '{}'::jsonb) from (
  select id, sum(n) as n from (
    select x as id, 1::numeric as n from jsonb_array_elements_text(case when jsonb_typeof(h -> 'weapons') = 'array' then h -> 'weapons' else '[]'::jsonb end) x
    union all
    select x, 1 from jsonb_array_elements_text(case when jsonb_typeof(h -> 'gearOwned') = 'array' then h -> 'gearOwned' else '[]'::jsonb end) x
    union all
    select k, greatest(0, least(1000000, (v #>> '{}')::numeric)) from jsonb_each(case when jsonb_typeof(h -> 'spare') = 'object' then h -> 'spare' else '{}'::jsonb end) e(k, v)
     where jsonb_typeof(v) = 'number'
  ) s group by id) t $$;
revoke all on function private.ac_kit_ids(jsonb) from public, anon, authenticated;

create or replace function private.ac_check_save(p_uid uuid, p_id uuid, p_old jsonb, p_level int) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  w jsonb; nh jsonb; oh jsonb; ni jsonb; oi jsonb; fixed jsonb; st private.ac_save_state; secs numeric; raw_secs numeric;
  smax numeric := private.ac_num('stack_max', 959904); qmax numeric := private.ac_num('quest_max', 99);
  margin numeric := private.ac_num('equip_margin', 5);
  k text; v jsonb; n numeric; o numeric; kind text; changed boolean := false; gr numeric; eff numeric; granted jsonb := '{}'::jsonb;
  unknown text[] := '{}'; bad text[] := '{}'; over text[] := '{}'; qx text[] := '{}'; units numeric := 0; allow numeric;
  kgain numeric; kallow numeric; kgr numeric := 0; nk jsonb; ok_ jsonb; carry jsonb := '[]'::jsonb;
  e text; lv int; was text[]; hi jsonb := '[]'::jsonb; ow jsonb; ow2 jsonb := '{}'::jsonb; nowe numeric := extract(epoch from now());
  px numeric; pz numeric; qx_ numeric; qz_ numeric; dist numeric; jn int; js timestamptz;
begin
  select c.world into w from public.characters c where c.id = p_id;
  if jsonb_typeof(w) <> 'object' then return; end if;
  nh := case when jsonb_typeof(w -> 'hero') = 'object' then w -> 'hero' else '{}'::jsonb end;
  oh := case when jsonb_typeof(p_old) = 'object' and jsonb_typeof(p_old -> 'hero') = 'object' then p_old -> 'hero' else '{}'::jsonb end;
  ni := case when jsonb_typeof(nh -> 'items') = 'object' then nh -> 'items' else '{}'::jsonb end;
  oi := case when jsonb_typeof(oh -> 'items') = 'object' then oh -> 'items' else '{}'::jsonb end;
  select * into st from private.ac_save_state s where s.character_id = p_id;
  raw_secs := case when st.character_id is null then null else greatest(0, extract(epoch from (now() - st.at))) end;
  secs := least(private.ac_num('window_s', 900), coalesce(raw_secs, private.ac_num('window_s', 900)));
  insert into private.ac_save_state (character_id, at) values (p_id, now()) on conflict (character_id) do update set at = excluded.at;

  -- the items, one by one (what a /drop granted is taken out of a gain first)
  fixed := ni;
  for k, v in select * from jsonb_each(ni) loop
    o := case when jsonb_typeof(oi -> k) = 'number' then greatest(0, (oi ->> k)::numeric) else 0 end;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric < 0 then
      bad := bad || k; fixed := fixed - k; changed := true; continue;
    end if;
    n := (v #>> '{}')::numeric;
    if n <> floor(n) then bad := bad || k; n := floor(n); fixed := jsonb_set(fixed, array[k], to_jsonb(n)); changed := true; end if;
    gr := case when n > o then private.ac_grant_claim(p_id, k, n - o) else 0 end;
    if gr > 0 then granted := granted || jsonb_build_object(k, gr); end if;
    if n > smax then
      if n - gr > smax then over := over || k; end if; -- (a stack a /drop pushed over the cap is cut, not flagged)
      n := smax; fixed := jsonb_set(fixed, array[k], to_jsonb(n)); changed := true;
    end if;
    eff := greatest(0, n - o - gr);
    kind := private.ac_item_kind(k);
    if kind is null and eff > 0 then unknown := unknown || k; end if;
    if kind in ('quest', 'key') then
      if n - gr > qmax and eff > 0 then qx := qx || k; end if;
    else
      units := units + eff;
    end if;
  end loop;
  if changed then
    update public.characters set world = jsonb_set(world, '{hero,items}', fixed) where id = p_id;
  end if;
  if cardinality(bad) > 0 or cardinality(over) > 0 then
    perform private.ac_flag(p_uid, p_id, 'item_count', 'critical', jsonb_build_object('invalid', to_jsonb(bad[1:20]), 'over_max', to_jsonb(over[1:20]), 'max', smax), 'save');
  end if;
  if cardinality(unknown) > 0 then
    perform private.ac_flag(p_uid, p_id, 'item_unknown', 'medium', jsonb_build_object('ids', to_jsonb(unknown[1:20]), 'n', cardinality(unknown)), 'save');
  end if;
  if cardinality(qx) > 0 then
    perform private.ac_flag(p_uid, p_id, 'quest_item_excess', 'low', jsonb_build_object('ids', to_jsonb(qx[1:20]), 'max', qmax), 'save');
  end if;
  allow := private.ac_num('item_burst', 3000) + private.ac_num('item_rate', 10) * secs;
  if units > allow then
    perform private.ac_flag(p_uid, p_id, 'item_rate', case when units > private.ac_num('rate_crit_x', 20) * allow then 'critical' else 'medium' end,
      jsonb_build_object('units', units, 'allow', round(allow), 'seconds', round(secs), 'granted', granted), 'save');
  end if;

  -- weapons and gear: the gain, less what /drop granted of each id; a new one over her level in the satchel is only noted
  nk := private.ac_kit_ids(nh); ok_ := private.ac_kit_ids(oh);
  for k, v in select * from jsonb_each(nk) loop
    o := coalesce((ok_ ->> k)::numeric, 0); n := (v #>> '{}')::numeric;
    if n > o then
      gr := private.ac_grant_claim(p_id, k, n - o);
      kgr := kgr + gr;
      lv := private.ac_item_level(k);
      if o = 0 and lv is not null and lv > p_level + margin and jsonb_array_length(carry) < 20 then carry := carry || jsonb_build_object('id', k, 'level', lv); end if;
    end if;
  end loop;
  kgain := private.ac_kit_count(nh) - private.ac_kit_count(oh) - kgr;
  kallow := private.ac_num('kit_burst', 60) + private.ac_num('kit_rate', 0.5) * secs;
  if kgain > kallow then
    perform private.ac_flag(p_uid, p_id, 'kit_rate', case when kgain > 10 * kallow then 'high' else 'medium' end,
      jsonb_build_object('gained', kgain, 'allow', round(kallow), 'seconds', round(secs), 'granted', kgr), 'save');
  end if;
  if jsonb_array_length(carry) > 0 then
    perform private.ac_flag(p_uid, p_id, 'carry_level', 'info', jsonb_build_object('carried', carry, 'level', p_level), 'save');
  end if;

  -- what she wears: over her level + margin, still worn and still over the server's level equip_confirm_s later => equip_level
  -- (a piece first seen worn is remembered; one worn before the anticheat first saw her, and not remembered, is grandfathered)
  ow := coalesce(st.over_worn, '{}'::jsonb);
  was := private.ac_worn(oh);
  foreach e in array private.ac_worn(nh) loop
    lv := private.ac_item_level(e);
    if lv is null or lv <= p_level + margin then continue; end if;
    if ow ? e and jsonb_typeof(ow -> e) = 'number' then
      ow2 := ow2 || jsonb_build_object(e, ow -> e);
      if nowe - (ow ->> e)::numeric >= private.ac_num('equip_confirm_s', 60) then
        hi := hi || jsonb_build_object('id', e, 'level', lv, 'worn_s', round(nowe - (ow ->> e)::numeric));
      end if;
    elsif not (e = any (was)) then
      ow2 := ow2 || jsonb_build_object(e, round(nowe));
    end if;
  end loop;
  update private.ac_save_state set over_worn = ow2 where character_id = p_id;
  if jsonb_array_length(hi) > 0 then
    perform private.ac_flag(p_uid, p_id, 'equip_level', 'high', jsonb_build_object('worn', hi, 'level', p_level, 'margin', margin), 'save');
  end if;

  -- where she stands: a jump between two saves (portals, ferries and death jump too: a line in the log; many: an alert)
  if raw_secs is not null and jsonb_typeof(w -> 'pos') = 'array' and jsonb_typeof(p_old -> 'pos') = 'array'
     and jsonb_typeof(w -> 'pos' -> 0) = 'number' and jsonb_typeof(w -> 'pos' -> 1) = 'number'
     and jsonb_typeof(p_old -> 'pos' -> 0) = 'number' and jsonb_typeof(p_old -> 'pos' -> 1) = 'number' then
    px := (w -> 'pos' ->> 0)::numeric; pz := (w -> 'pos' ->> 1)::numeric; qx_ := (p_old -> 'pos' ->> 0)::numeric; qz_ := (p_old -> 'pos' ->> 1)::numeric;
    dist := sqrt(power(least(1e7, abs(px - qx_)), 2) + power(least(1e7, abs(pz - qz_)), 2));
    if dist > private.ac_num('pos_min_m', 300) and dist / greatest(raw_secs, 1) > private.ac_num('pos_speed', 60) then
      jn := case when st.jump_since is not null and st.jump_since > now() - interval '1 hour' then st.jump_n + 1 else 1 end;
      js := case when jn = 1 then now() else st.jump_since end;
      update private.ac_save_state set jump_n = jn, jump_since = js where character_id = p_id;
      perform private.ac_flag(p_uid, p_id, 'pos_jump', 'low', jsonb_build_object('m', round(dist), 'seconds', round(raw_secs, 1)), 'save');
      if jn >= private.ac_num('pos_jump_many', 20) then
        perform private.ac_flag(p_uid, p_id, 'pos_jump_many', 'medium', jsonb_build_object('jumps_1h', jn, 'last_m', round(dist)), 'save');
      end if;
    end if;
  end if;
end $$;
revoke all on function private.ac_check_save(uuid, uuid, jsonb, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2 and 5. EXP and drachmas: the wrapper of 20261110140000_anticheat.sql, with the EXP log, exp_rate and /drop drachmas
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.ac_exp_log (
  id           bigserial primary key,
  character_id uuid not null,
  at           timestamptz not null default now(),
  gain         numeric not null
);
create index if not exists ac_exp_log_c on private.ac_exp_log (character_id, at desc);
alter table private.ac_exp_log enable row level security;
revoke all on private.ac_exp_log from public, anon, authenticated;

-- the EXP a character gained in the last p_secs seconds
create or replace function private.ac_exp_since(p_char uuid, p_secs numeric) returns numeric
language sql stable security definer set search_path = ''
as $$ select coalesce(sum(gain), 0) from private.ac_exp_log where character_id = p_char and at > now() - make_interval(secs => p_secs) $$;
revoke all on function private.ac_exp_since(uuid, numeric) from public, anon, authenticated;

create or replace function public.report_progress(p_id uuid, p_level int, p_exp bigint, p_play_seconds int default 0,
  p_drachma bigint default null, p_drachma_base bigint default null, p_session uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); r jsonb; cur record; gain numeric; cap numeric; held numeric; dcap numeric; old_total numeric;
  x numeric; got numeric; lim numeric; lvl int; win numeric;
begin
  select c.level, c.exp into cur from public.characters c where c.id = p_id and c.account_id = uid;
  if found then select cum + least(cur.exp, greatest(need - 1, 0)) into old_total from private.exp_curve where level = cur.level; end if;
  begin
    r := private.ac_report_progress_inner(p_id, p_level, p_exp, p_play_seconds, p_drachma, p_drachma_base, p_session);
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'PROGRESS_TOO_FAST' then raise; end if;
    -- (the inner call is rolled back: nothing it did stays) a gain far beyond any bucket is answered, logged, not applied
    select c.level, c.exp into cur from public.characters c where c.id = p_id and c.account_id = uid;
    gain := (select cum + p_exp from private.exp_curve where level = p_level)
          - (select cum + least(cur.exp, greatest(need - 1, 0)) from private.exp_curve where level = cur.level);
    cap := private.progress_cap(cur.level);
    if gain is null or gain <= private.ac_num('exp_blatant_x', 10) * cap then raise; end if;
    perform private.ac_flag(uid, p_id, 'exp_blatant', 'high',
      jsonb_build_object('from_level', cur.level, 'to_level', p_level, 'gain', gain, 'cap', round(cap)), 'progress');
    return jsonb_build_object('refused', 'PROGRESS_TOO_FAST', 'level', cur.level, 'exp', cur.exp, 'up', 0);
  end;
  lvl := coalesce((r ->> 'level')::int, p_level);
  -- the EXP log (a day of it) and the sustained rate
  got := case when jsonb_typeof(r -> 'total') = 'number' and old_total is not null then (r ->> 'total')::numeric - old_total end;
  if got > 0 then
    insert into private.ac_exp_log (character_id, gain) values (p_id, got);
    win := private.ac_num('exp_window_s', 1800);
    lim := private.ac_num('exp_rate_kills', 2400) * (10 + 6 * lvl)
         + private.ac_num('exp_rate_need', 3) * coalesce((select need from private.exp_curve where level = lvl), 0);
    x := private.ac_exp_since(p_id, win);
    if x > lim then
      perform private.ac_flag(uid, p_id, 'exp_rate', 'medium', jsonb_build_object('exp', x, 'limit', round(lim), 'seconds', win, 'level', lvl), 'progress');
    end if;
    if random() < 0.02 then delete from private.ac_exp_log where at < now() - interval '1 day'; end if;
  end if;
  held := coalesce((r ->> 'drachma_held')::numeric, 0);
  if held > 0 then
    -- drachmas a /drop granted: added to the purse now, not held
    x := private.ac_grant_claim(p_id, 'drachma', held);
    if x > 0 then
      update public.characters set drachma = drachma + x::bigint where id = p_id;
      update private.character_progress set d_ack = d_ack + x::bigint, d_client = d_client + x::bigint where character_id = p_id;
      held := held - x;
      r := r || jsonb_build_object('drachma', (r ->> 'drachma')::numeric + x, 'drachma_held', held, 'drachma_granted', x);
    end if;
  end if;
  if held > 0 then
    dcap := private.drachma_cap(lvl);
    if held > private.ac_num('held_medium_x', 20) * dcap then
      perform private.ac_flag(uid, p_id, 'drachma_held', case when held > private.ac_num('held_high_x', 200) * dcap then 'high' else 'medium' end,
        jsonb_build_object('held', held, 'dcap', dcap, 'purse', r -> 'drachma'), 'progress');
    end if;
  end if;
  return r;
end $$;
revoke all on function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid) from public, anon, authenticated;
grant execute on function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. witnesses: speed (as before) and the mob vacuum
-- ---------------------------------------------------------------------------------------------------------------------
alter table private.ac_witness_log add column if not exists ip_hash text;          -- md5 of the first x-forwarded-for address, 16 chars
alter table private.ac_witness_log add column if not exists party_id uuid;         -- the reporter's party then
alter table private.ac_witness_log add column if not exists target_party uuid;     -- the target's party then
alter table private.ac_witness_log add column if not exists rep_level int;         -- the reporter's character's level then
alter table private.ac_witness_log add column if not exists detail jsonb;

-- the caller's address, hashed (null when the request carries none: the SQL editor, the tests)
create or replace function private.ac_ip_hash() returns text
language plpgsql stable security definer set search_path = ''
as $$
declare h jsonb; ip text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  ip := btrim(split_part(coalesce(h ->> 'x-forwarded-for', h ->> 'x-real-ip', ''), ',', 1));
  return case when ip = '' then null else left(md5('so-ac:' || ip), 16) end;
end $$;
revoke all on function private.ac_ip_hash() from public, anon, authenticated;

-- "I saw this player do this". p_kind 'speed': p_detail {v: m/s, n: messages in a row}; 'vacuum': {mobs, spots, jump: m,
-- v: m/s} (js/online/vacwatch.js). Returns 'noted' | 'ignored'. Errors: NOT_SIGNED_IN, NOT_IN_WORLD (the reporter), KIND_INVALID.
create or replace function public.ac_witness(p_target uuid, p_kind text, p_detail jsonb default '{}'::jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); me record; tacc uuid; tlvl int; d jsonb := '{}'::jsonb; seen int; win numeric; mob int := 0; spt int := 0;
  my_party uuid; t_party uuid; mylvl int; ind int; xp numeric; need_xp numeric; ok_xp boolean; seen_p text[]; seen_ip text[]; grp int[]; moved boolean; a_ int; b_ int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind not in ('speed', 'vacuum') then raise exception 'KIND_INVALID' using errcode = 'P0001'; end if;
  select a.character_id into me from private.rt_active a where a.account_id = uid;
  if not found then raise exception 'NOT_IN_WORLD' using errcode = 'P0001'; end if;
  select a.account_id into tacc from private.rt_active a where a.character_id = p_target and a.at > now() - interval '1 day';
  if tacc is null or tacc = uid then return 'ignored'; end if;
  if exists (select 1 from private.ac_witness_log l where l.reporter = uid and l.target = p_target and l.kind = p_kind
              and l.at > now() - make_interval(secs => private.ac_num('witness_gap_s', 300)))
     or (select count(*) from private.ac_witness_log l where l.reporter = uid and l.at > now() - interval '1 hour') >= private.ac_num('witness_hour', 30) then
    return 'ignored';
  end if;
  if jsonb_typeof(p_detail) = 'object' then
    if jsonb_typeof(p_detail -> 'v') = 'number' then d := d || jsonb_build_object('v', round(least(100000, greatest(0, (p_detail ->> 'v')::numeric)), 1)); end if;
    if jsonb_typeof(p_detail -> 'n') = 'number' then d := d || jsonb_build_object('n', least(1000, greatest(0, floor((p_detail ->> 'n')::numeric)))); end if;
    if jsonb_typeof(p_detail -> 'mobs') = 'number' then mob := least(500, greatest(0, floor((p_detail ->> 'mobs')::numeric)))::int; d := d || jsonb_build_object('mobs', mob); end if;
    if jsonb_typeof(p_detail -> 'spots') = 'number' then spt := least(100, greatest(0, floor((p_detail ->> 'spots')::numeric)))::int; d := d || jsonb_build_object('spots', spt); end if;
    if jsonb_typeof(p_detail -> 'jump') = 'number' then d := d || jsonb_build_object('jump', round(least(100000, greatest(0, (p_detail ->> 'jump')::numeric)), 1)); end if;
  end if;
  if p_kind = 'vacuum' and (mob < private.ac_num('vac_mobs', 8) or spt < private.ac_num('vac_spots', 3)) then return 'ignored'; end if;
  select pm.party_id into my_party from public.party_members pm where pm.character_id = me.character_id and pm.left_at is null;
  select pm.party_id into t_party from public.party_members pm where pm.character_id = p_target and pm.left_at is null;
  select c.level into mylvl from public.characters c where c.id = me.character_id;
  insert into private.ac_witness_log (reporter, target, kind, ip_hash, party_id, target_party, rep_level, detail)
    values (uid, p_target, p_kind, private.ac_ip_hash(), my_party, t_party, mylvl, d);
  d := d || jsonb_build_object('by', me.character_id);

  if p_kind = 'speed' then
    win := private.ac_num('witness_window_s', 900);
    perform private.ac_flag(tacc, p_target, 'witness_speed', 'low', d, 'witness');
    select count(distinct l.reporter) into seen from private.ac_witness_log l
     where l.target = p_target and l.kind = 'speed' and l.at > now() - make_interval(secs => win);
    if seen >= private.ac_num('witness_confirm', 2) then
      perform private.ac_flag(tacc, p_target, 'witness_speed_confirmed', 'medium', d || jsonb_build_object('witnesses', seen), 'witness');
    end if;
  else
    win := private.ac_num('vac_window_s', 600);
    perform private.ac_flag(tacc, p_target, 'witness_vacuum', 'low', d, 'witness');
    -- the independent witnesses: aged accounts with a character of some level, not in the target's party; a party, and an
    -- address, count once
    -- (who is linked to whom by a party or an address: each linked group counts once)
    select coalesce(array_agg(x.party_id::text order by x.reporter), '{}'), coalesce(array_agg(x.ip_hash order by x.reporter), '{}')
      into seen_p, seen_ip
      from (select distinct on (l.reporter) l.reporter, l.party_id, l.ip_hash
              from private.ac_witness_log l join public.profiles p on p.id = l.reporter
             where l.target = p_target and l.kind = 'vacuum' and l.at > now() - make_interval(secs => win)
               and l.reporter <> tacc
               and (l.party_id is null or l.target_party is null or l.party_id <> l.target_party)
               and p.created_at < now() - make_interval(secs => private.ac_num('vac_witness_age_h', 48) * 3600)
               and coalesce(l.rep_level, 0) >= private.ac_num('vac_witness_level', 10)
             order by l.reporter, l.at limit 60) x;
    grp := array(select generate_series(1, coalesce(array_length(seen_p, 1), 0)));
    loop
      moved := false;
      for a_ in 1 .. coalesce(array_length(grp, 1), 0) loop
        for b_ in a_ + 1 .. array_length(grp, 1) loop
          if grp[a_] <> grp[b_] and ((seen_p[a_] is not null and seen_p[a_] = seen_p[b_]) or (seen_ip[a_] is not null and seen_ip[a_] = seen_ip[b_])) then
            grp[a_] := least(grp[a_], grp[b_]); grp[b_] := grp[a_]; moved := true;
          end if;
        end loop;
      end loop;
      exit when not moved;
    end loop;
    ind := (select count(distinct g) from unnest(grp) g);
    if ind >= private.ac_num('vac_confirm', 2) then
      select c.level into tlvl from public.characters c where c.id = p_target;
      xp := private.ac_exp_since(p_target, private.ac_num('vac_exp_s', 600));
      need_xp := private.ac_num('vac_exp_kills', 300) * (10 + 6 * coalesce(tlvl, 1));
      ok_xp := xp > need_xp;
      d := d || jsonb_build_object('witnesses', ind, 'exp', xp, 'exp_needed', round(need_xp));
      if ind >= private.ac_num('vac_ban_witnesses', 3) and ok_xp then
        perform private.ac_flag(tacc, p_target, 'vacuum', 'high', d, 'witness');
      else
        perform private.ac_flag(tacc, p_target, 'witness_vacuum_confirmed', 'medium', d, 'witness');
      end if;
    end if;
  end if;
  delete from private.ac_witness_log where at < now() - interval '2 days'; -- (the flags keep what matters; this is a short memory)
  return 'noted';
end $$;
revoke all on function public.ac_witness(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.ac_witness(uuid, text, jsonb) to authenticated;
