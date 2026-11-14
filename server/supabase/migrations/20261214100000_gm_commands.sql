-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: THE GM / ADMIN COMMAND SYSTEM (Roy 13.11, gm144: "Complete GM / admin command system").
-- Runs after 20261213100000_pq143_dungeon_boss_hp.sql. It can be run again. Documentation/GM_COMMANDS.md has the whole table.
--
-- There is no game server process: "server-authoritative" here means the role check, the validation, the state change and
-- the audit row all happen inside public.gm_exec, in the database. The game only sends the typed line.
--
-- WHO MAY RUN WHAT: the roles are the ones that exist (20261113120000_character_roles.sql, 20261114120000_staff.sql):
--   private.gm_level(uid): 0 a player, 3 a GM (a 'gm' character, or an 'admin' character before "/admin <code>"),
--   5 an unlocked admin. A command's min_role is the specification's 0..6; 6 (owner) is never reached in the game.
--   Nothing here writes characters.role or profiles.is_admin, and no function of this file takes a role from the caller.
--
-- What this file adds:
--   private.gm_commands        THE REGISTRY (seeded below from js/online/gmcmd/registry.js by tools/gm/make-registry-sql.mjs;
--                              flag_on is the owner's live switch and is never overwritten by the seed)
--   private.gm_audit           one row per command asked of the server: allowed, denied, unavailable, failed. Append-only
--                              (trigger), chained (each row carries the sha256 of the one before and of itself), no client
--                              access at all (private schema, RLS on, nothing granted); staff read it only through
--                              gm_exec('/auditcommand'), redacted (character names; never account ids, addresses, emails)
--   private.gm_confirm         the server's one-use confirmation nonces (dangerous commands: /ban, a grant to another player)
--   private.gm_idem            idempotency keys of the grants (/item, /givedrachma, /level): a line sent twice counts once
--   private.chat_ignores       a player's ignore list (/ignore, /unignore, /ignored)
--   public.gm_registry()       what the caller may see: for the /cmd browser (js/online/gmcmd/panel.js)
--   public.gm_exec(line, ctx, nonce, idem)   the dispatcher: parse, resolve (aliases share the canonical command's rules),
--                              permission, availability, rate limit, cooldown, run, audit
--   public.gm_command_set(name, on)          the owner's switch (SQL Editor / service_role only)
-- New commands that run here: ignore unignore ignored · heal healmap · inmap mapplayers warphere · notice timerall
--   eventstatus · level setstat givedrachma item · ban dc mute unmute getacc · commandstatus auditcommand showsessions.
-- Allowed and logged here, done by the caller's own page (the world is simulated by the pages): whereami pos search warp
--   warpto hpmp recharge spawn. The older commands (/tp /kill /max /skill /angel /code /drop /unban /bans /flags /confirm
--   /admin /w /r /?) are untouched and keep their own functions; they are in the registry so /cmd can show them.
-- /specialevent is RESERVED for the Tartarus world special event, which is not installed: it answers UNAVAILABLE.
-- tests/gm144_sql.mjs checks every rule here.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- tables
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.gm_commands (
  name            text primary key check (name ~ '^[a-z]{1,24}$'),
  aliases         text[] not null default '{}',
  alias_of        text,                                   -- an ALIAS row: the canonical command whose rules it runs under
  category        text not null,
  min_role        int not null check (min_role between 0 and 6),
  disposition     text not null check (disposition in ('REUSE', 'EXTEND', 'IMPLEMENT', 'ALIAS', 'ADAPT', 'DISABLE', 'NOT_APPLICABLE')),
  availability    text not null check (availability in ('on', 'off', 'na')),
  environment     text not null default 'both' check (environment in ('both', 'staging')),
  handler         text not null check (handler in ('server', 'client', 'chat', 'panel', 'alias', 'none')),
  usage           text not null,
  examples        text[] not null default '{}',
  summary         jsonb not null,
  why             jsonb,
  warn            jsonb,
  needs_confirm   boolean not null default false,
  cooldown_s      int not null default 0 check (cooldown_s between 0 and 3600),
  requires_target boolean not null default false,
  audit_level     text not null default 'full' check (audit_level in ('none', 'basic', 'full')),
  sort            int not null default 0,
  flag_on         boolean not null default true,          -- the owner's live switch (public.gm_command_set)
  updated_at      timestamptz not null default now()
);
create table if not exists private.gm_audit (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  actor_id    uuid,                 -- the account (never shown)
  actor_char  uuid,                 -- the character played
  actor_role  text not null,        -- 'player' | 'gm' | 'admin'
  actor_level int not null,
  command     text not null,        -- the canonical name ('?' when none resolved)
  typed       text,                 -- the name as typed, when an alias
  args        jsonb not null default '{}'::jsonb,
  target_char uuid,
  zone        text,
  result      text not null check (result in ('ok', 'denied', 'unavailable', 'error', 'confirm', 'rate')),
  error       text,
  detail      jsonb not null default '{}'::jsonb,
  prev_hash   text,
  hash        text
);
create index if not exists gm_audit_at on private.gm_audit (at desc);
create index if not exists gm_audit_actor on private.gm_audit (actor_id, at desc);
create table if not exists private.gm_confirm (
  nonce      uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  command    text not null,
  args       jsonb not null,
  expires_at timestamptz not null
);
create table if not exists private.gm_idem (
  account_id uuid not null,
  key        text not null check (char_length(key) between 8 and 80),
  command    text not null,
  result     jsonb not null,
  at         timestamptz not null default now(),
  primary key (account_id, key)
);
create table if not exists private.chat_ignores (
  account_id uuid not null,
  target     uuid not null,         -- the ignored character
  at         timestamptz not null default now(),
  primary key (account_id, target)
);
alter table private.gm_commands enable row level security;
alter table private.gm_audit enable row level security;
alter table private.gm_confirm enable row level security;
alter table private.gm_idem enable row level security;
alter table private.chat_ignores enable row level security;
revoke all on private.gm_commands, private.gm_audit, private.gm_confirm, private.gm_idem, private.chat_ignores from public, anon, authenticated;
revoke all on sequence private.gm_audit_id_seq from public, anon, authenticated;

-- the numbers, tunable without a code change: env 'production' | 'staging', the rate limit (a bucket per account)
insert into private.online_config (key, value)
values ('gm', '{"env": "production", "burst": 10, "per_s": 0.5, "confirm_s": 60}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------------------------------------------------
-- the audit: append-only and chained
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.gm_audit_chain() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('serpents-oath:gm_audit'));
  select a.hash into new.prev_hash from private.gm_audit a order by a.id desc limit 1;
  new.hash := encode(sha256(convert_to(concat_ws('|', coalesce(new.prev_hash, ''), new.id::text, new.at::text, coalesce(new.actor_id::text, ''),
    coalesce(new.actor_char::text, ''), new.actor_role, new.command, new.args::text, coalesce(new.target_char::text, ''), new.result,
    coalesce(new.error, ''), new.detail::text), 'UTF8')), 'hex');
  return new;
end $$;
revoke all on function private.gm_audit_chain() from public, anon, authenticated;
drop trigger if exists gm_audit_chain on private.gm_audit;
create trigger gm_audit_chain before insert on private.gm_audit for each row execute function private.gm_audit_chain();

create or replace function private.gm_append_only() returns trigger
language plpgsql set search_path = ''
as $$ begin raise exception 'APPEND_ONLY' using errcode = 'P0001'; end $$;
revoke all on function private.gm_append_only() from public, anon, authenticated;
drop trigger if exists gm_audit_append_only on private.gm_audit;
create trigger gm_audit_append_only before update or delete on private.gm_audit for each row execute function private.gm_append_only();

-- how many of the latest p_n rows do not carry the hash of the row before them (0: the chain holds)
create or replace function private.gm_audit_broken(p_n int default 500) returns int
language sql stable security definer set search_path = ''
as $$ select count(*)::int from (
        select a.prev_hash, lag(a.hash) over (order by a.id) as want, row_number() over (order by a.id) as rn
          from (select * from private.gm_audit order by id desc limit greatest(1, p_n)) a) x
       where x.rn > 1 and x.prev_hash is distinct from x.want $$;
revoke all on function private.gm_audit_broken(int) from public, anon, authenticated;

create or replace function private.gm_log(p_uid uuid, p_char uuid, p_role text, p_level int, p_cmd text, p_typed text, p_args jsonb,
  p_target uuid, p_result text, p_error text, p_detail jsonb) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare aid bigint;
begin
  insert into private.gm_audit (actor_id, actor_char, actor_role, actor_level, command, typed, args, target_char, zone, result, error, detail)
    values (p_uid, p_char, p_role, p_level, left(p_cmd, 24), nullif(left(p_typed, 24), left(p_cmd, 24)), coalesce(p_args, '{}'::jsonb), p_target,
      (select s.zone from public.social_presence s where s.character_id = p_char), p_result, left(p_error, 60), coalesce(p_detail, '{}'::jsonb))
    returning id into aid;
  return aid;
end $$;
revoke all on function private.gm_log(uuid, uuid, text, int, text, text, jsonb, uuid, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- who the caller is
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.gm_cfg() returns jsonb
language sql stable security definer set search_path = ''
as $$ select coalesce((select value from private.online_config where key = 'gm'), '{}'::jsonb) $$;
revoke all on function private.gm_cfg() from public, anon, authenticated;

-- 0 a player, 3 a GM, 5 an unlocked admin: the server's own word (private.staff_role), for the character played now
create or replace function private.gm_level(p_uid uuid) returns int
language sql stable security definer set search_path = ''
as $$ select case private.staff_role(p_uid) when 'admin' then 5 when 'gm' then 3 else 0 end $$;
revoke all on function private.gm_level(uuid) from public, anon, authenticated;

-- the row a typed name runs under: a command's own name or one of its aliases, an ALIAS row followed to its canonical one
create or replace function private.gm_resolve(p_name text) returns private.gm_commands
language plpgsql stable security definer set search_path = ''
as $$
declare r private.gm_commands; n text := lower(btrim(coalesce(p_name, ''))); hops int := 0;
begin
  if n = '' then return null; end if;
  select * into r from private.gm_commands c where c.name = n;
  if not found then select * into r from private.gm_commands c where n = any (c.aliases) order by c.sort limit 1; end if;
  while r.name is not null and r.alias_of is not null and hops < 3 loop
    hops := hops + 1;
    select * into r from private.gm_commands c where c.name = r.alias_of;
  end loop;
  return r;
end $$;
revoke all on function private.gm_resolve(text) from public, anon, authenticated;

-- why a command cannot run now (null: it can): 'na' | 'off' | 'flag' | 'env'
create or replace function private.gm_state(c private.gm_commands) returns text
language sql stable security definer set search_path = ''
as $$ select case when c.availability = 'na' then 'na' when c.availability = 'off' then 'off' when not c.flag_on then 'flag'
                  when c.environment = 'staging' and coalesce(private.gm_cfg() ->> 'env', 'production') <> 'staging' then 'env' end $$;
revoke all on function private.gm_state(private.gm_commands) from public, anon, authenticated;

-- a character by its name (names are unique: characters_name_norm_key), or NO_SUCH_PLAYER
create or replace function private.gm_target(p_name text) returns public.characters
language plpgsql stable security definer set search_path = ''
as $$
declare c public.characters; n text := btrim(coalesce(p_name, ''));
begin
  if n = '' or char_length(n) > 40 then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  select * into c from public.characters ch where ch.name_norm = public.norm_name(n);
  if not found then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  return c;
end $$;
revoke all on function private.gm_target(text) from public, anon, authenticated;

-- is this character in the world now (entered in the last day and seen lately, or still the one its account plays)
create or replace function private.gm_in_world(p_char uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.rt_active a where a.character_id = p_char and a.at > now() - interval '1 day') $$;
revoke all on function private.gm_in_world(uuid) from public, anon, authenticated;

-- any character of this account is staff: never banned, muted or kicked by a command
create or replace function private.gm_staff_account(p_account uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.characters c where c.account_id = p_account and c.role in ('gm', 'admin')) $$;
revoke all on function private.gm_staff_account(uuid) from public, anon, authenticated;

-- a whole number typed in a command, inside its bounds, else p_err
create or replace function private.gm_int(p_text text, p_min bigint, p_max bigint, p_err text) returns bigint
language plpgsql immutable set search_path = ''
as $$
begin
  if p_text is null or p_text !~ '^-?[0-9]{1,12}$' or p_text::bigint < p_min or p_text::bigint > p_max then raise exception '%', p_err using errcode = 'P0001'; end if;
  return p_text::bigint;
end $$;
revoke all on function private.gm_int(text, bigint, bigint, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the /cmd browser's list: what THIS caller may see
--   a player: the commands a player can run, nothing else
--   a GM: every command up to the GM's level, the unavailable ones marked with their reason
--   an unlocked admin: everything, the owner's included (all of those are off in the game)
-- { level, role, env, commands: [{name, aliases, alias_of, cat, min, need, disp, state, handler, usage, ex, sum, why, warn,
--   confirm, cd, target}], ignored: [character ids], timer }
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.gm_registry() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); lvl int; list jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  lvl := private.gm_level(uid);
  select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'aliases', to_jsonb(c.aliases), 'alias_of', c.alias_of, 'cat', c.category,
      'min', c.min_role, 'need', k.min_role, 'disp', c.disposition, 'state', coalesce(private.gm_state(k), 'on'), 'handler', k.handler,
      'usage', c.usage, 'ex', to_jsonb(c.examples), 'sum', c.summary, 'why', coalesce(c.why, k.why), 'warn', coalesce(c.warn, k.warn),
      'confirm', k.needs_confirm, 'cd', k.cooldown_s, 'target', k.requires_target) order by c.sort), '[]'::jsonb) into list
    from private.gm_commands c cross join lateral private.gm_resolve(c.name) k
   where k.name is not null
     and case when lvl = 0 then k.min_role = 0 and private.gm_state(k) is null
              when lvl >= 5 then true
              else k.min_role <= lvl end;
  return jsonb_build_object('level', lvl, 'role', case lvl when 5 then 'admin' when 3 then 'gm' else 'player' end,
    'env', coalesce(private.gm_cfg() ->> 'env', 'production'), 'commands', list,
    'ignored', coalesce((select jsonb_agg(i.target) from private.chat_ignores i where i.account_id = uid), '[]'::jsonb),
    'timer', (select t.value from private.online_config t where t.key = 'gm_timer' and (t.value ->> 'ends')::numeric > extract(epoch from now()) * 1000),
    'now', (extract(epoch from now()) * 1000)::bigint);
end $$;
revoke all on function public.gm_registry() from public, anon, authenticated;
grant execute on function public.gm_registry() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the owner's switch: select public.gm_command_set('spawn', false);   (SQL Editor / service_role only)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.gm_command_set(p_name text, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare n text := lower(btrim(coalesce(p_name, '')));
begin
  perform private.ac_sql_only();
  update private.gm_commands set flag_on = coalesce(p_on, true), updated_at = now() where name = n;
  if not found then raise exception 'NO_SUCH_COMMAND' using errcode = 'P0001'; end if;
  insert into private.admin_log (user_id, action, detail) values (null, 'gm_command_set', jsonb_build_object('command', n, 'on', coalesce(p_on, true), 'by', 'sql'));
  return jsonb_build_object('command', n, 'on', coalesce(p_on, true));
end $$;
revoke all on function public.gm_command_set(text, boolean) from public, anon, authenticated;
grant execute on function public.gm_command_set(text, boolean) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- the server's word to one page (js/online/gmcmd/index.js obeys only the unsigned 'gm_cmd' on its own player: topic,
-- which no player can write) and to everyone ('gm_notice' / 'gm_timer' on chat:global, written only by the server)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.gm_tell(p_char uuid, p_msg jsonb) returns void
language sql volatile security definer set search_path = ''
as $$ select realtime.send(p_msg || jsonb_build_object('at', (extract(epoch from now()) * 1000)::bigint), 'gm_cmd', 'player:' || p_char::text, true) $$;
revoke all on function private.gm_tell(uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the commands the server runs. p_me: the caller's character (played now). a: {pos: [...], flags: {...}, text}.
-- Returns {data..., target: character id | null, confirm: {...} | null}; raises P0001 with a code on a refusal.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.gm_run(p_uid uuid, p_me public.characters, p_cmd text, a jsonb, p_ctx jsonb, p_confirmed boolean)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  pos jsonb := coalesce(a -> 'pos', '[]'::jsonb); fl jsonb := coalesce(a -> 'flags', '{}'::jsonb);
  a0 text := pos ->> 0; a1 text := pos ->> 1; txt text := coalesce(a ->> 'text', '');
  tc public.characters; n bigint; t text; till timestamptz; ms bigint := (extract(epoch from now()) * 1000)::bigint;
  z text; other boolean; r jsonb; k text; gid bigint; cnt int; cfg jsonb := private.gm_cfg();
begin
  -- ============================================================== everyone
  if p_cmd in ('ignore', 'unignore') then
    tc := private.gm_target(a0);
    if tc.account_id = p_uid then raise exception 'SELF' using errcode = 'P0001'; end if;
    if p_cmd = 'ignore' then
      if (select count(*) from private.chat_ignores i where i.account_id = p_uid) >= 100 then raise exception 'IGNORE_FULL' using errcode = 'P0001'; end if;
      insert into private.chat_ignores (account_id, target) values (p_uid, tc.id) on conflict do nothing;
    else
      delete from private.chat_ignores i where i.account_id = p_uid and i.target = tc.id;
    end if;
    return jsonb_build_object('name', tc.name, 'id', tc.id, 'on', p_cmd = 'ignore');
  elsif p_cmd = 'ignored' then
    return jsonb_build_object('list', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name_norm)
      from private.chat_ignores i join public.characters c on c.id = i.target where i.account_id = p_uid), '[]'::jsonb));
  end if;

  -- ============================================================== staff: the world must know who is asking
  if p_me.id is null then raise exception 'NOT_IN_WORLD' using errcode = 'P0001'; end if;

  if p_cmd = 'heal' then
    if a0 is null then return jsonb_build_object('self', true); end if;
    tc := private.gm_target(a0);
    if tc.id = p_me.id then return jsonb_build_object('self', true); end if;
    if not private.gm_in_world(tc.id) then raise exception 'NOT_IN_WORLD' using errcode = 'P0001'; end if;
    perform private.gm_tell(tc.id, jsonb_build_object('k', 'heal', 'by', p_me.name));
    return jsonb_build_object('name', tc.name, 'target', tc.id);

  elsif p_cmd = 'healmap' then
    select s.zone into z from public.social_presence s where s.character_id = p_me.id;
    if z is null then raise exception 'NO_ZONE' using errcode = 'P0001'; end if;
    cnt := 0;
    for tc in select c.* from public.social_presence s join public.characters c on c.id = s.character_id
               where s.zone = z and c.id <> p_me.id and private.is_online(c.id) order by s.seen_at desc limit 50 loop
      perform private.gm_tell(tc.id, jsonb_build_object('k', 'heal', 'by', p_me.name)); cnt := cnt + 1;
    end loop;
    return jsonb_build_object('self', true, 'n', cnt, 'zone', z);

  elsif p_cmd = 'inmap' then
    select s.zone into z from public.social_presence s where s.character_id = p_me.id;
    if z is null then raise exception 'NO_ZONE' using errcode = 'P0001'; end if;
    return jsonb_build_object('zone', z, 'list', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'level', x.level) order by x.name_norm) from (
      select c.name, c.level, c.name_norm from public.social_presence s join public.characters c on c.id = s.character_id
       where s.zone = z and private.is_online(c.id) order by s.seen_at desc limit 50) x), '[]'::jsonb));

  elsif p_cmd = 'mapplayers' then
    if a0 is null then
      return jsonb_build_object('zones', coalesce((select jsonb_agg(jsonb_build_object('zone', x.zone, 'n', x.n) order by x.n desc, x.zone) from (
        select coalesce(s.zone, '?') as zone, count(*)::int as n from public.social_presence s where private.is_online(s.character_id) group by 1 order by 2 desc limit 60) x), '[]'::jsonb));
    end if;
    if a0 !~ '^[a-z0-9._-]{1,40}$' then raise exception 'ZONE_INVALID' using errcode = 'P0001'; end if;
    return jsonb_build_object('zone', a0, 'list', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'level', x.level) order by x.name_norm) from (
      select c.name, c.level, c.name_norm from public.social_presence s join public.characters c on c.id = s.character_id
       where s.zone = a0 and private.is_online(c.id) order by s.seen_at desc limit 50) x), '[]'::jsonb));

  elsif p_cmd = 'warphere' then
    if a0 is null then raise exception 'USAGE' using errcode = 'P0001'; end if;
    -- (the older summon, with its own checks, log and message to the target's page: 20261114120000_staff.sql)
    r := public.staff_command('summon', a0, jsonb_build_object('x', p_ctx -> 'x', 'z', p_ctx -> 'z', 'zone', p_ctx -> 'zone'));
    return jsonb_build_object('name', r ->> 'name', 'target', r ->> 'target');

  elsif p_cmd = 'notice' then
    t := private.chat_mask(private.chat_text(txt));
    perform realtime.send(jsonb_build_object('n', private.chat_mask(p_me.name), 'text', t, 'at', ms), 'gm_notice', 'chat:global', true);
    return jsonb_build_object('text', t);

  elsif p_cmd = 'timerall' then
    n := private.gm_int(a0, 0, 3600, 'SECONDS_INVALID');
    if n <> 0 and n < 5 then raise exception 'SECONDS_INVALID' using errcode = 'P0001'; end if;
    t := nullif(btrim(regexp_replace(txt, '^\S+\s*', '')), '');
    if t is not null then t := left(private.chat_mask(private.chat_text(t)), 80); end if;
    r := jsonb_build_object('ends', case when n = 0 then 0 else ms + n * 1000 end, 'secs', n, 'label', t, 'n', private.chat_mask(p_me.name));
    insert into private.online_config (key, value) values ('gm_timer', r) on conflict (key) do update set value = excluded.value, updated_at = now();
    perform realtime.send(r || jsonb_build_object('at', ms), 'gm_timer', 'chat:global', true);
    return r;

  elsif p_cmd = 'eventstatus' then
    return jsonb_build_object(
      'events', '[]'::jsonb,   -- (no regular events are registered in the game)
      'special', jsonb_build_object('command', 'specialevent', 'event', 'tartarus', 'installed', false, 'state', 'not_installed'),
      'dungeons', coalesce((select jsonb_agg(jsonb_build_object('dungeon', x.dungeon, 'state', x.state, 'n', x.n) order by x.dungeon, x.state) from (
        select d.dungeon, d.state, count(*)::int as n from private.dungeon_instances d where d.state in ('open', 'run', 'boss') group by 1, 2) x), '[]'::jsonb),
      'timer', (select v.value from private.online_config v where v.key = 'gm_timer' and (v.value ->> 'ends')::numeric > ms));

  -- ============================================================== moderation
  elsif p_cmd in ('ban', 'dc', 'mute', 'unmute', 'getacc') then
    if a0 is null then raise exception 'USAGE' using errcode = 'P0001'; end if;
    tc := private.gm_target(a0);
    if p_cmd = 'getacc' then
      return jsonb_build_object('target', tc.id, 'name', tc.name, 'level', tc.level, 'role', tc.role, 'job', tc.active_job,
        'online', private.is_online(tc.id), 'zone', (select s.zone from public.social_presence s where s.character_id = tc.id),
        'banned', private.ac_kicked_uid(tc.account_id),
        'banned_until', (select case when isfinite(max(kk.until)) then to_jsonb(max(kk.until)) else to_jsonb('never'::text) end from private.anticheat_kicks kk where kk.account_id = tc.account_id and kk.lifted_at is null and kk.until > now()),
        'muted_until', (select m.until from private.chat_mutes m where m.account_id = tc.account_id and m.until > now()));
    end if;
    if tc.account_id = p_uid then raise exception 'SELF' using errcode = 'P0001'; end if;
    if p_cmd = 'unmute' then
      update private.chat_mutes set until = now() where account_id = tc.account_id and until > now();
      return jsonb_build_object('target', tc.id, 'name', tc.name, 'lifted', found);
    end if;
    if private.gm_staff_account(tc.account_id) then raise exception 'STAFF_TARGET' using errcode = 'P0001'; end if;
    if p_cmd = 'mute' then
      n := private.gm_int(a1, 1, 10080, 'MINUTES_INVALID');
      t := left(btrim(regexp_replace(txt, '^("[^"]*"|\S+)\s+\S+\s*', '')), 200);
      till := now() + make_interval(mins => n::int);
      insert into private.chat_mutes (account_id, until, reason, set_by) values (tc.account_id, till, left('gm: ' || t, 200), p_uid)
        on conflict (account_id) do update set until = excluded.until, reason = excluded.reason, set_by = excluded.set_by, set_at = now();
      return jsonb_build_object('target', tc.id, 'name', tc.name, 'minutes', n);
    end if;
    if p_cmd = 'ban' then
      if lower(coalesce(a1, '')) in ('perm', 'permanent', 'forever') then n := null; else n := private.gm_int(a1, 1, 525600, 'MINUTES_INVALID'); end if;
      t := btrim(regexp_replace(txt, '^("[^"]*"|\S+)\s+\S+\s*', ''));
      if char_length(t) < 3 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;
      t := left(private.chat_text(t), 200);
      if not p_confirmed then
        return jsonb_build_object('confirm', jsonb_build_object('name', tc.name, 'level', tc.level, 'minutes', n, 'reason', t), 'target', tc.id);
      end if;
    else
      n := 1; t := left(coalesce(nullif(btrim(regexp_replace(txt, '^("[^"]*"|\S+)\s*', '')), ''), 'disconnect'), 200);
    end if;
    till := case when n is null then 'infinity'::timestamptz else now() + make_interval(mins => n::int) end;
    insert into private.anticheat_kicks (account_id, until, reason, set_by) values (tc.account_id, till, left('gm ' || p_cmd || ': ' || t, 300), p_uid);
    if p_cmd = 'ban' then -- (as the anticheat's ban: silenced too; /unban lifts both)
      insert into private.chat_mutes (account_id, until, reason, set_by) values (tc.account_id, till, 'anticheat', p_uid)
        on conflict (account_id) do update set until = greatest(private.chat_mutes.until, excluded.until), reason = excluded.reason, set_by = excluded.set_by, set_at = now();
    end if;
    perform realtime.send(jsonb_build_object('k', 'gm_' || p_cmd, 'min', n, 'at', ms), 'ac_ban', 'player:' || a2.character_id::text, true)
      from private.rt_active a2 where a2.account_id = tc.account_id;
    delete from private.rt_active where account_id = tc.account_id;
    insert into private.anticheat_flags (account_id, character_id, kind, severity, source, detail)
      values (tc.account_id, tc.id, 'gm_ban', 'info', 'gm', jsonb_build_object('command', p_cmd, 'minutes', n, 'reason', t, 'by', p_uid));
    return jsonb_build_object('target', tc.id, 'name', tc.name, 'minutes', n, 'reason', t);

  -- ============================================================== progress and economy (unlocked admins)
  elsif p_cmd in ('level', 'givedrachma', 'item') then
    if fl ? 'to' then tc := private.gm_target(fl ->> 'to'); else tc := p_me; end if;
    other := tc.id <> p_me.id;
    if other and not private.gm_in_world(tc.id) then raise exception 'NOT_IN_WORLD' using errcode = 'P0001'; end if;
    if p_cmd = 'level' then
      n := private.gm_int(a0, 1, 300, 'LEVEL_INVALID');
      if other and not p_confirmed then return jsonb_build_object('confirm', jsonb_build_object('name', tc.name, 'from', tc.level, 'level', n), 'target', tc.id); end if;
      perform 1 from public.characters c where c.id = tc.id for update;
      update public.characters set level = n::int, exp = 0, updated_at = now() where id = tc.id;
      if other then perform private.gm_tell(tc.id, jsonb_build_object('k', 'level', 'level', n, 'by', p_me.name)); end if;
      return jsonb_build_object('target', tc.id, 'name', tc.name, 'from', tc.level, 'level', n, 'self', not other);
    elsif p_cmd = 'givedrachma' then
      n := private.gm_int(a0, 1, 1000000, 'AMOUNT_INVALID');
      if other and not p_confirmed then return jsonb_build_object('confirm', jsonb_build_object('name', tc.name, 'amount', n), 'target', tc.id); end if;
      perform 1 from public.characters c where c.id = tc.id for update;
      update public.characters set drachma = drachma + n, updated_at = now() where id = tc.id;
      perform private.rw_add(tc.id, 'dr_srv', n, 'gm'); -- (the ledger: paid out by the server itself, outside the hour's budget)
      if other then perform private.gm_tell(tc.id, jsonb_build_object('k', 'purse', 'amount', n, 'by', p_me.name)); end if;
      return jsonb_build_object('target', tc.id, 'name', tc.name, 'amount', n, 'self', not other,
        'drachma', (select c.drachma from public.characters c where c.id = tc.id));
    else
      if a0 is null or a0 !~ '^[A-Za-z0-9_~@^.-]{1,120}$' then raise exception 'ITEM_INVALID' using errcode = 'P0001'; end if;
      -- (the server's own copies of the catalog: private.ac_items for what stacks, private.item_base_level for weapons and gear)
      k := coalesce(private.ac_item_kind(a0), (select b.kind from private.item_base_level b where b.id = regexp_replace(a0, '(@[0-9]{1,4})?(\^[el])?$', '')));
      if k is null or a0 = 'drachma' then raise exception 'ITEM_UNKNOWN' using errcode = 'P0001'; end if;
      if private.staff_item(a0) and not private.gm_staff_account(tc.account_id) then raise exception 'STAFF_ITEM' using errcode = 'P0001'; end if;
      n := private.gm_int(coalesce(a1, '1'), 1, case when k in ('weapon', 'gear', 'catalog') then 20 else 999 end, 'QUANTITY_INVALID');
      if other and not p_confirmed then return jsonb_build_object('confirm', jsonb_build_object('name', tc.name, 'item', a0, 'n', n), 'target', tc.id); end if;
      -- (the canonical grant path, 20261110180000_anticheat_rules.sql: the anticheat never flags whoever holds a recorded grant)
      insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (p_uid, tc.id, a0, n, n, 'satchel') returning id into gid;
      if other then perform private.gm_tell(tc.id, jsonb_build_object('k', 'give', 'item', a0, 'n', n, 'g', gid, 'by', p_me.name)); end if;
      return jsonb_build_object('target', tc.id, 'name', tc.name, 'item', a0, 'n', n, 'kind', k, 'grant', gid, 'self', not other);
    end if;

  elsif p_cmd = 'setstat' then
    k := lower(coalesce(a0, ''));
    if not (k = any (private.stat_keys())) then raise exception 'STAT_UNKNOWN' using errcode = 'P0001'; end if;
    n := private.gm_int(a1, 0, 100000, 'POINTS_INVALID');
    select c.* into tc from public.characters c where c.id = p_me.id for update;
    r := (select jsonb_object_agg(s, case when s = k then n::int else private.alloc_of(tc.alloc, s) end) from unnest(private.stat_keys()) s);
    if (select sum((v.value #>> '{}')::bigint) from jsonb_each(r) v) > private.stat_points_total(tc.level) then raise exception 'ALLOC_OVER' using errcode = 'P0001'; end if;
    update public.characters set alloc = r, updated_at = now() where id = tc.id;
    return jsonb_build_object('target', tc.id, 'stat', k, 'points', n, 'alloc', r, 'total', private.stat_points_total(tc.level));

  -- ============================================================== developer
  elsif p_cmd = 'commandstatus' then
    return jsonb_build_object('env', coalesce(cfg ->> 'env', 'production'), 'burst', coalesce((cfg ->> 'burst')::numeric, 10), 'per_s', coalesce((cfg ->> 'per_s')::numeric, 0.5),
      'commands', (select count(*) from private.gm_commands),
      'on', (select count(*) from private.gm_commands c where private.gm_state(c) is null and c.handler <> 'alias'),
      'aliases', (select count(*) from private.gm_commands c where c.handler = 'alias') + (select coalesce(sum(cardinality(c.aliases)), 0) from private.gm_commands c),
      'off', (select count(*) from private.gm_commands c where c.availability = 'off'),
      'na', (select count(*) from private.gm_commands c where c.availability = 'na'),
      'switched_off', coalesce((select jsonb_agg(c.name order by c.name) from private.gm_commands c where not c.flag_on), '[]'::jsonb),
      'day', coalesce((select jsonb_object_agg(x.result, x.n) from (select g.result, count(*)::int as n from private.gm_audit g where g.at > now() - interval '24 hours' group by 1) x), '{}'::jsonb),
      'chain_broken', private.gm_audit_broken(500));

  elsif p_cmd = 'auditcommand' then
    n := private.gm_int(coalesce(a0, '10'), 1, 50, 'COUNT_INVALID');
    if a1 is not null and a1 !~ '^[a-z?]{1,24}$' then raise exception 'USAGE' using errcode = 'P0001'; end if;
    return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'at', x.at, 'actor', x.actor, 'role', x.actor_role, 'command', x.command,
        'args', x.args, 'target', x.target, 'result', x.result, 'error', x.error) order by x.id desc) from (
      select g.id, g.at, (select c.name from public.characters c where c.id = g.actor_char) as actor, g.actor_role, g.command, g.args,
             (select c.name from public.characters c where c.id = g.target_char) as target, g.result, g.error
        from private.gm_audit g where a1 is null or g.command = a1 order by g.id desc limit n) x), '[]'::jsonb));

  elsif p_cmd = 'showsessions' then
    return jsonb_build_object('online', (select count(*)::int from public.social_presence s where private.is_online(s.character_id)),
      'entered_today', (select count(*)::int from private.rt_active a2 where a2.at > now() - interval '1 day'),
      'zones', coalesce((select jsonb_agg(jsonb_build_object('zone', x.zone, 'n', x.n) order by x.n desc, x.zone) from (
        select coalesce(s.zone, '?') as zone, count(*)::int as n from public.social_presence s where private.is_online(s.character_id) group by 1 order by 2 desc limit 60) x), '[]'::jsonb));
  end if;
  raise exception 'NOT_BUILT' using errcode = 'P0001';
end $$;
revoke all on function private.gm_run(uuid, public.characters, text, jsonb, jsonb, boolean) from public, anon, authenticated;

-- what the caller's own page will do, checked before it is allowed (the bounds live here, not on the page)
create or replace function private.gm_check_client(p_cmd text, a jsonb) returns void
language plpgsql immutable set search_path = ''
as $$
declare pos jsonb := coalesce(a -> 'pos', '[]'::jsonb); a0 text := pos ->> 0; a1 text := pos ->> 1;
begin
  if p_cmd = 'spawn' then
    if a0 is null or a0 !~ '^[A-Za-z0-9_]{1,40}$' then raise exception 'MONSTER_INVALID' using errcode = 'P0001'; end if;
    perform private.gm_int(coalesce(a1, '1'), 1, 10, 'COUNT_INVALID');
  elsif p_cmd = 'warp' then
    if a0 is null then raise exception 'USAGE' using errcode = 'P0001'; end if;
    if a0 ~ '^-?[0-9]' then
      if a0 !~ '^-?[0-9]{1,6}(\.[0-9]{1,3})?$' or coalesce(a1, '') !~ '^-?[0-9]{1,6}(\.[0-9]{1,3})?$' then raise exception 'POS_INVALID' using errcode = 'P0001'; end if;
    elsif char_length(a0) > 40 then raise exception 'PLACE_INVALID' using errcode = 'P0001';
    end if;
  elsif p_cmd = 'warpto' then
    if a0 is null or char_length(a0) > 40 then raise exception 'USAGE' using errcode = 'P0001'; end if;
  elsif p_cmd = 'hpmp' then
    perform private.gm_int(a0, 0, 100000000, 'USAGE');
    if a1 is not null then perform private.gm_int(a1, 0, 100000000, 'USAGE'); end if;
  end if;
end $$;
revoke all on function private.gm_check_client(text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- THE DISPATCHER. p_line: the line as typed ("/notice hello"); p_ctx: where the caller's page says it stands ({x, z, zone},
-- bounded, used only by /warphere); p_nonce: the server's confirmation nonce, sent back; p_idem: the page's key for a grant.
-- It ANSWERS (never raises) for everything a player can cause, so the audit row of a refusal stays written:
--   {ok: true, name, typed, run: 'server' | 'client' | 'chat' | 'panel', args, data, audit}
--   {ok: false, error: 'UNKNOWN' | 'FORBIDDEN' | 'UNAVAILABLE' (state, why) | 'RATE' | 'COOLDOWN' | 'CONFIRM' (nonce,
--    preview, expires_s) | <a command's own code>, name}
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.gm_exec(p_line text, p_ctx jsonb default '{}'::jsonb, p_nonce uuid default null, p_idem text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); line text := btrim(left(coalesce(p_line, ''), 400)); typed text; rest text;
  c private.gm_commands; lvl int; role text; me public.characters; m text[]; pos text[] := '{}'; fl jsonb := '{}'::jsonb; flag text;
  args jsonb; cfg jsonb := private.gm_cfg(); st text; res jsonb; aid bigint; code text; confirmed boolean := false; ctx jsonb := '{}'::jsonb;
  old jsonb; v_nonce uuid; safe_args jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if line !~ '^/[^\s/]' then return jsonb_build_object('ok', false, 'error', 'UNKNOWN'); end if;
  typed := lower(substring(line from '^/(\S+)')); rest := btrim(regexp_replace(line, '^/\S+\s*', ''));
  -- one bucket per account for everything typed here (a refused line counts too)
  if private.rl_take('gm:' || uid::text, coalesce((cfg ->> 'burst')::numeric, 10), coalesce((cfg ->> 'per_s')::numeric, 0.5), 1) < 1 then
    return jsonb_build_object('ok', false, 'error', 'RATE');
  end if;
  lvl := private.gm_level(uid); role := case lvl when 5 then 'admin' when 3 then 'gm' else 'player' end;
  select ch.* into me from private.rt_active a join public.characters ch on ch.id = a.character_id and ch.account_id = a.account_id where a.account_id = uid;
  c := private.gm_resolve(typed);
  if c.name is null then return jsonb_build_object('ok', false, 'error', 'UNKNOWN'); end if;

  -- the arguments: "quoted names", --flag value, the rest as positions
  for m in select regexp_matches(rest, '"([^"]*)"|(\S+)', 'g') loop
    if flag is not null then fl := fl || jsonb_build_object(flag, coalesce(m[1], m[2])); flag := null;
    elsif m[1] is null and m[2] ~ '^--[a-z]{1,12}$' then flag := substring(m[2] from 3);
    elsif cardinality(pos) < 24 then pos := pos || coalesce(m[1], m[2]);
    end if;
  end loop;
  if flag is not null then fl := fl || jsonb_build_object(flag, true); end if;
  args := jsonb_build_object('pos', to_jsonb(pos), 'flags', fl, 'text', rest);
  -- (what the audit keeps: the older commands carry their own secrets ("/admin <code>"), so nothing typed is kept for them)
  safe_args := case when c.handler in ('server', 'client') then jsonb_build_object('pos', to_jsonb(pos), 'flags', fl) else '{}'::jsonb end;

  -- permission first: the same answer whether or not the command could run, and the refusal is written down
  st := private.gm_state(c);
  -- (an unlocked admin asking for an owner's command is told why it never runs in the game, as /cmd shows it)
  if lvl < c.min_role and not (lvl >= 5 and st is not null) then
    perform private.gm_log(uid, me.id, role, lvl, c.name, typed, '{}'::jsonb, null, 'denied', 'FORBIDDEN', jsonb_build_object('need', c.min_role));
    return jsonb_build_object('ok', false, 'error', 'FORBIDDEN', 'name', c.name);
  end if;
  if st is not null then
    if c.min_role > 0 then perform private.gm_log(uid, me.id, role, lvl, c.name, typed, safe_args, null, 'unavailable', upper(st), '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', 'UNAVAILABLE', 'name', c.name, 'state', st, 'why', c.why);
  end if;
  if c.handler in ('chat', 'panel') then
    return jsonb_build_object('ok', true, 'name', c.name, 'typed', typed, 'run', c.handler, 'args', args);
  end if;
  if c.cooldown_s > 0 and p_nonce is null and private.rl_take('gmcd:' || uid::text || ':' || c.name, 1, 1.0 / c.cooldown_s, 1) < 1 then
    return jsonb_build_object('ok', false, 'error', 'COOLDOWN', 'name', c.name, 'cd', c.cooldown_s);
  end if;

  if c.handler = 'client' then
    if me.id is null then return jsonb_build_object('ok', false, 'error', 'NOT_IN_WORLD', 'name', c.name); end if;
    begin
      perform private.gm_check_client(c.name, args);
    exception when sqlstate 'P0001' then
      perform private.gm_log(uid, me.id, role, lvl, c.name, typed, safe_args, null, 'error', sqlerrm, '{}'::jsonb);
      return jsonb_build_object('ok', false, 'error', sqlerrm, 'name', c.name);
    end;
    aid := private.gm_log(uid, me.id, role, lvl, c.name, typed, safe_args, null, 'ok', null, jsonb_build_object('run', 'client'));
    return jsonb_build_object('ok', true, 'name', c.name, 'typed', typed, 'run', 'client', 'args', args, 'audit', aid);
  end if;

  -- a grant sent twice (a retry of the same line) answers what the first one answered
  if p_idem is not null then
    if p_idem !~ '^[A-Za-z0-9_-]{8,80}$' then return jsonb_build_object('ok', false, 'error', 'IDEM_INVALID', 'name', c.name); end if;
    select i.result into old from private.gm_idem i where i.account_id = uid and i.key = p_idem;
    if old is not null then return old || jsonb_build_object('replay', true); end if;
  end if;
  -- the nonce the server handed out for exactly this command and these arguments, once, by this account, in time
  if p_nonce is not null then
    delete from private.gm_confirm g where g.nonce = p_nonce and g.account_id = uid and g.command = c.name and g.args = safe_args and g.expires_at > now();
    if not found then
      perform private.gm_log(uid, me.id, role, lvl, c.name, typed, safe_args, null, 'error', 'CONFIRM_INVALID', '{}'::jsonb);
      return jsonb_build_object('ok', false, 'error', 'CONFIRM_INVALID', 'name', c.name);
    end if;
    confirmed := true;
  end if;
  if jsonb_typeof(p_ctx) = 'object' then
    ctx := jsonb_build_object('x', case when jsonb_typeof(p_ctx -> 'x') = 'number' then p_ctx -> 'x' end, 'z', case when jsonb_typeof(p_ctx -> 'z') = 'number' then p_ctx -> 'z' end,
      'zone', case when (p_ctx ->> 'zone') ~ '^[a-z0-9._-]{1,48}$' then p_ctx -> 'zone' end);
  end if;

  begin
    res := private.gm_run(uid, me, c.name, args, ctx, confirmed);
  exception when sqlstate 'P0001' then
    code := left(sqlerrm, 60);
    if c.audit_level <> 'none' then perform private.gm_log(uid, me.id, role, lvl, c.name, typed, safe_args, null, 'error', code, '{}'::jsonb); end if;
    return jsonb_build_object('ok', false, 'error', code, 'name', c.name);
  end;

  if res ? 'confirm' then
    delete from private.gm_confirm g where g.expires_at < now() - interval '1 hour';
    insert into private.gm_confirm (account_id, command, args, expires_at)
      values (uid, c.name, safe_args, now() + make_interval(secs => coalesce((cfg ->> 'confirm_s')::int, 60))) returning gm_confirm.nonce into v_nonce;
    perform private.gm_log(uid, me.id, role, lvl, c.name, typed, safe_args, nullif(res ->> 'target', '')::uuid, 'confirm', null, '{}'::jsonb);
    return jsonb_build_object('ok', false, 'error', 'CONFIRM', 'name', c.name, 'nonce', v_nonce, 'preview', res -> 'confirm',
      'expires_s', coalesce((cfg ->> 'confirm_s')::int, 60), 'warn', c.warn);
  end if;
  if c.audit_level <> 'none' then
    aid := private.gm_log(uid, me.id, role, lvl, c.name, typed, safe_args, nullif(res ->> 'target', '')::uuid, 'ok', null,
      case when c.audit_level = 'full' then res - 'rows' - 'list' - 'alloc' else '{}'::jsonb end);
  end if;
  res := jsonb_build_object('ok', true, 'name', c.name, 'typed', typed, 'run', 'server', 'args', args, 'data', res - 'target', 'audit', aid);
  if p_idem is not null then
    insert into private.gm_idem (account_id, key, command, result) values (uid, p_idem, c.name, res) on conflict do nothing;
    if random() < 0.02 then delete from private.gm_idem i where i.at < now() - interval '2 days'; end if;
  end if;
  return res;
end $$;
revoke all on function public.gm_exec(text, jsonb, uuid, text) from public, anon, authenticated;
grant execute on function public.gm_exec(text, jsonb, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- THE REGISTRY'S ROWS. Generated from js/online/gmcmd/registry.js: node tools/gm/make-registry-sql.mjs (--check).
-- A command no longer in the list goes; flag_on (the owner's switch) is kept.
-- ---------------------------------------------------------------------------------------------------------------------
-- gm_registry:begin
insert into private.gm_commands (name, aliases, alias_of, category, min_role, disposition, availability, environment, handler, usage, examples, summary, why, warn,
    needs_confirm, cooldown_s, requires_target, audit_level, sort) values
  ('cmd', '{}'::text[], null, 'general', 0, 'IMPLEMENT', 'on', 'both', 'panel', '/cmd [help | all | search <term> | category <name> | page <n> | <command>]', array['/cmd', '/cmd search warp', '/cmd category moderation', '/cmd notice']::text[], '{"en":"The command browser: every command you may use, with search, usage and examples.","he":"דפדפן הפקודות: כל פקודה שמותרת לך, עם חיפוש, תחביר ודוגמאות.","es":"El navegador de comandos: todos los que puedes usar, con búsqueda, uso y ejemplos."}'::jsonb, null, null, false, 0, false, 'none', 10),
  ('w', array['whisper']::text[], null, 'general', 0, 'REUSE', 'on', 'both', 'chat', '/w <name> <message>', array['/w Lykon meet me at the gate']::text[], '{"en":"Whisper to one player.","he":"לחישה לשחקן אחד.","es":"Susurro a un jugador."}'::jsonb, null, null, false, 0, true, 'none', 20),
  ('r', array['reply']::text[], null, 'general', 0, 'REUSE', 'on', 'both', 'chat', '/r <message>', array['/r on my way']::text[], '{"en":"Answer the last whisper.","he":"תשובה ללחישה האחרונה.","es":"Responder al último susurro."}'::jsonb, null, null, false, 0, false, 'none', 30),
  ('help', array['?']::text[], null, 'general', 0, 'REUSE', 'on', 'both', 'chat', '/help', array['/?']::text[], '{"en":"The short list of chat commands (the older help line).","he":"הרשימה הקצרה של פקודות הצ׳אט (שורת העזרה הוותיקה).","es":"La lista corta de comandos del chat (la ayuda anterior)."}'::jsonb, null, null, false, 0, false, 'none', 40),
  ('ignore', '{}'::text[], null, 'general', 0, 'IMPLEMENT', 'on', 'both', 'server', '/ignore <name>', array['/ignore Dolon', '/ignore "Name With Spaces"']::text[], '{"en":"Stop seeing a player''s chat lines and whispers.","he":"להפסיק לראות שורות צ׳אט ולחישות של שחקן.","es":"Dejar de ver el chat y los susurros de un jugador."}'::jsonb, null, null, false, 1, true, 'none', 50),
  ('unignore', '{}'::text[], null, 'general', 0, 'IMPLEMENT', 'on', 'both', 'server', '/unignore <name>', array['/unignore Dolon']::text[], '{"en":"See a player''s lines again.","he":"לראות שוב את השורות של שחקן.","es":"Volver a ver las líneas de un jugador."}'::jsonb, null, null, false, 1, true, 'none', 60),
  ('ignored', '{}'::text[], null, 'general', 0, 'IMPLEMENT', 'on', 'both', 'server', '/ignored', array['/ignored']::text[], '{"en":"The players on your ignore list.","he":"השחקנים ברשימת ההתעלמות שלך.","es":"Los jugadores de tu lista de ignorados."}'::jsonb, null, null, false, 0, false, 'none', 70),
  ('level', '{}'::text[], null, 'character', 4, 'IMPLEMENT', 'on', 'both', 'server', '/level <1-300> [--to <name>]', array['/level 120', '/level 60 --to Lykon']::text[], '{"en":"Set a character''s level (1 to 300); the stat points follow the level.","he":"קביעת רמה לדמות (1 עד 300); נקודות הסטט הולכות אחרי הרמה.","es":"Fijar el nivel de un personaje (1 a 300); los puntos siguen al nivel."}'::jsonb, null, '{"en":"Changes saved progress. On another player it asks for confirmation.","he":"משנה התקדמות שמורה. על שחקן אחר מתבקש אישור.","es":"Cambia el progreso guardado. Sobre otro jugador pide confirmación."}'::jsonb, true, 2, true, 'full', 80),
  ('levelpro', '{}'::text[], null, 'character', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/levelpro', '{}'::text[], '{"en":"Legacy \"advanced level\" command.","he":"פקודת \"רמה מתקדמת\" ישנה.","es":"Comando antiguo de \"nivel avanzado\"."}'::jsonb, '{"en":"Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat.","he":"נגזר מהרמה ומהסטטים בשרת; אין מספר נפרד לקבוע. אפשר ‎/level או ‎/setstat.","es":"Se deriva del nivel y las estadísticas en el servidor; no hay un número aparte. Usa /level o /setstat."}'::jsonb, null, false, 0, false, 'full', 90),
  ('job', '{}'::text[], null, 'character', 4, 'DISABLE', 'off', 'both', 'none', '/job <job> [tier] [--to <name>]', '{}'::text[], '{"en":"Change a character''s job (Warrior, Rogue, Archer, Wizard and their tiers).","he":"שינוי מקצוע לדמות (לוחם, נוכל, קשת, קוסם והדרגות שלהם).","es":"Cambiar la clase de un personaje (Guerrero, Pícaro, Arquero, Mago y sus rangos)."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 100),
  ('setstat', '{}'::text[], null, 'character', 4, 'IMPLEMENT', 'on', 'both', 'server', '/setstat <str|dex|int|luk|vit|hp|mp|spd> <points>', array['/setstat str 40', '/setstat luk 0']::text[], '{"en":"Set one spent stat (str, dex, int, luk, vit, hp, mp, spd) of your character, inside its level''s points.","he":"קביעת סטט אחד (str, dex, int, luk, vit, hp, mp, spd) של הדמות שלך, בתוך נקודות הרמה.","es":"Fijar una estadística (str, dex, int, luk, vit, hp, mp, spd) de tu personaje, dentro de los puntos de su nivel."}'::jsonb, null, null, false, 1, false, 'full', 110),
  ('maxstat', '{}'::text[], 'max', 'character', 5, 'ALIAS', 'on', 'both', 'alias', '/maxstat', '{}'::text[], '{"en":"Every stat at its maximum: the older /max.","he":"כל הסטטים במקסימום: הפקודה הוותיקה ‎/max.","es":"Todas las estadísticas al máximo: el /max anterior."}'::jsonb, null, null, false, 0, false, 'full', 120),
  ('max', '{}'::text[], null, 'character', 2, 'REUSE', 'on', 'both', 'chat', '/max', array['/max']::text[], '{"en":"Level 300 and every stat at its maximum, for your own character.","he":"רמה 300 וכל הסטטים במקסימום, לדמות שלך.","es":"Nivel 300 y todas las estadísticas al máximo, para tu personaje."}'::jsonb, null, null, false, 0, false, 'full', 130),
  ('hpmp', '{}'::text[], null, 'character', 4, 'ADAPT', 'on', 'both', 'client', '/hpmp <hp> [mp]', array['/hpmp 1', '/hpmp 500 200']::text[], '{"en":"Set your current health and mana, clamped to your maxima.","he":"קביעת החיים והמאנה הנוכחיים שלך, עד המקסימום שלך.","es":"Fijar tu vida y maná actuales, limitados a tus máximos."}'::jsonb, null, null, false, 0, false, 'full', 140),
  ('maxhpmp', '{}'::text[], null, 'character', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/maxhpmp', '{}'::text[], '{"en":"Change maximum health / mana.","he":"שינוי מקסימום חיים / מאנה.","es":"Cambiar la vida / maná máximos."}'::jsonb, '{"en":"Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat.","he":"נגזר מהרמה ומהסטטים בשרת; אין מספר נפרד לקבוע. אפשר ‎/level או ‎/setstat.","es":"Se deriva del nivel y las estadísticas en el servidor; no hay un número aparte. Usa /level o /setstat."}'::jsonb, null, false, 0, false, 'full', 150),
  ('sp', '{}'::text[], null, 'character', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/sp', '{}'::text[], '{"en":"Grant or remove skill points.","he":"הוספה או הסרה של נקודות כישור.","es":"Dar o quitar puntos de habilidad."}'::jsonb, '{"en":"Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat.","he":"נגזר מהרמה ומהסטטים בשרת; אין מספר נפרד לקבוע. אפשר ‎/level או ‎/setstat.","es":"Se deriva del nivel y las estadísticas en el servidor; no hay un número aparte. Usa /level o /setstat."}'::jsonb, null, false, 0, false, 'full', 160),
  ('ap', '{}'::text[], null, 'character', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/ap', '{}'::text[], '{"en":"Grant or remove attribute points.","he":"הוספה או הסרה של נקודות סטט.","es":"Dar o quitar puntos de atributo."}'::jsonb, '{"en":"Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat.","he":"נגזר מהרמה ומהסטטים בשרת; אין מספר נפרד לקבוע. אפשר ‎/level או ‎/setstat.","es":"Se deriva del nivel y las estadísticas en el servidor; no hay un número aparte. Usa /level o /setstat."}'::jsonb, null, false, 0, false, 'full', 170),
  ('maxskill', '{}'::text[], 'skill', 'character', 5, 'ALIAS', 'on', 'both', 'alias', '/maxskill', '{}'::text[], '{"en":"Every skill learnt: the older /skill.","he":"כל הכישורים נלמדים: הפקודה הוותיקה ‎/skill.","es":"Todas las habilidades aprendidas: el /skill anterior."}'::jsonb, null, null, false, 0, false, 'full', 180),
  ('skill', '{}'::text[], null, 'character', 2, 'REUSE', 'on', 'both', 'chat', '/skill', array['/skill']::text[], '{"en":"Every skill of every job learnt, for your own character.","he":"כל הכישורים של כל המקצועות נלמדים, לדמות שלך.","es":"Todas las habilidades de todas las clases, para tu personaje."}'::jsonb, null, null, false, 0, false, 'full', 190),
  ('resetskill', '{}'::text[], null, 'character', 4, 'DISABLE', 'off', 'both', 'none', '/resetskill', '{}'::text[], '{"en":"Reset a character''s skill points through the respec path.","he":"איפוס נקודות הכישור של דמות דרך מסלול האיפוס.","es":"Reiniciar los puntos de habilidad por la vía de reasignación."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 200),
  ('buff', '{}'::text[], null, 'character', 3, 'DISABLE', 'off', 'both', 'none', '/buff', '{}'::text[], '{"en":"Apply an approved buff to a target.","he":"הפעלת חיזוק מאושר על מטרה.","es":"Aplicar una mejora aprobada a un objetivo."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 210),
  ('buffmap', '{}'::text[], null, 'character', 4, 'DISABLE', 'off', 'both', 'none', '/buffmap', '{}'::text[], '{"en":"Apply a buff to everyone in the zone.","he":"הפעלת חיזוק על כל מי שבאזור.","es":"Aplicar una mejora a todos en la zona."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 220),
  ('debuff', '{}'::text[], null, 'character', 3, 'DISABLE', 'off', 'both', 'none', '/debuff', '{}'::text[], '{"en":"Apply a controlled debuff.","he":"הפעלת החלשה מבוקרת.","es":"Aplicar una penalización controlada."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 230),
  ('heal', '{}'::text[], null, 'character', 2, 'IMPLEMENT', 'on', 'both', 'server', '/heal [name]', array['/heal', '/heal Lykon']::text[], '{"en":"Full health and mana: yours, or a named player''s.","he":"חיים ומאנה מלאים: שלך, או של שחקן בשם.","es":"Vida y maná completos: los tuyos o los de un jugador."}'::jsonb, null, null, false, 2, true, 'full', 240),
  ('healperson', '{}'::text[], 'heal', 'character', 2, 'ALIAS', 'on', 'both', 'alias', '/healperson <name>', array['/healperson Lykon']::text[], '{"en":"Heal a named player: /heal <name>.","he":"ריפוי שחקן בשם: ‎/heal <שם>.","es":"Curar a un jugador: /heal <nombre>."}'::jsonb, null, null, false, 0, false, 'full', 250),
  ('healmap', '{}'::text[], null, 'character', 3, 'IMPLEMENT', 'on', 'both', 'server', '/healmap', array['/healmap']::text[], '{"en":"Heal every player the server sees in your zone (at most 50).","he":"ריפוי כל שחקן שהשרת רואה באזור שלך (עד 50).","es":"Curar a cada jugador que el servidor ve en tu zona (máximo 50)."}'::jsonb, null, null, false, 10, false, 'full', 260),
  ('recharge', '{}'::text[], null, 'character', 2, 'ADAPT', 'on', 'both', 'client', '/recharge', array['/recharge']::text[], '{"en":"Your mana full and every skill cooldown cleared.","he":"המאנה שלך מלאה וכל זמני ההמתנה של הכישורים מתאפסים.","es":"Tu maná lleno y todos los tiempos de espera borrados."}'::jsonb, null, null, false, 2, false, 'full', 270),
  ('fame', '{}'::text[], null, 'character', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/fame', '{}'::text[], '{"en":"Change reputation.","he":"שינוי מוניטין.","es":"Cambiar la reputación."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 280),
  ('face', '{}'::text[], null, 'character', 4, 'DISABLE', 'off', 'both', 'none', '/face', '{}'::text[], '{"en":"Set a character''s face.","he":"קביעת פנים לדמות.","es":"Fijar la cara de un personaje."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 290),
  ('hair', '{}'::text[], null, 'character', 4, 'DISABLE', 'off', 'both', 'none', '/hair', '{}'::text[], '{"en":"Set a character''s hairstyle.","he":"קביעת תסרוקת לדמות.","es":"Fijar el peinado de un personaje."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 300),
  ('fly', '{}'::text[], null, 'character', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/fly', '{}'::text[], '{"en":"Test flight.","he":"טיסת בדיקה.","es":"Vuelo de prueba."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 310),
  ('angel', array['inventory']::text[], null, 'character', 2, 'REUSE', 'on', 'both', 'chat', '/angel', array['/angel']::text[], '{"en":"The staff-only Seraph set, worn at once.","he":"סט השרף של הצוות, נלבש מיד.","es":"El conjunto del Serafín del staff, puesto al momento."}'::jsonb, null, null, false, 0, false, 'full', 320),
  ('code', '{}'::text[], null, 'character', 4, 'REUSE', 'on', 'both', 'chat', '/code <code>   (/code ? lists them)', array['/code ?', '/code UNDEAD']::text[], '{"en":"A campaign code (MAX, 10, UNDEAD, CD, MAP...), each asked of the server.","he":"קוד מהקמפיין (MAX, 10, UNDEAD, CD, MAP...), כל אחד נשאל מהשרת.","es":"Un código de campaña (MAX, 10, UNDEAD, CD, MAP...), cada uno consultado al servidor."}'::jsonb, null, null, false, 0, false, 'full', 330),
  ('admin', '{}'::text[], null, 'character', 1, 'REUSE', 'on', 'both', 'chat', '/admin <code>   |   /admin off', array['/admin off']::text[], '{"en":"Unlock admin with the owner''s code (only on a character whose role is admin), or lock it again.","he":"פתיחת מצב אדמין עם הקוד של הבעלים (רק בדמות שהתפקיד שלה אדמין), או נעילה מחדש.","es":"Desbloquear admin con el código del propietario (solo en un personaje con rol admin), o volver a bloquear."}'::jsonb, null, null, false, 0, false, 'basic', 340),
  ('item', '{}'::text[], null, 'items', 4, 'IMPLEMENT', 'on', 'both', 'server', '/item <itemId> [quantity=1] [--to <name>]', array['/item potion_hp 5', '/item exp_potion 1 --to Lykon']::text[], '{"en":"Give an item from the catalog straight into a satchel: yours or a named player''s.","he":"מתן חפץ מהקטלוג ישר לתיק: שלך או של שחקן בשם.","es":"Dar un objeto del catálogo directo al zurrón: el tuyo o el de un jugador."}'::jsonb, null, '{"en":"Creates items. Every grant is recorded; to another player it asks for confirmation.","he":"יוצר חפצים. כל מתן נרשם; לשחקן אחר מתבקש אישור.","es":"Crea objetos. Cada entrega queda registrada; a otro jugador pide confirmación."}'::jsonb, true, 1, true, 'full', 350),
  ('drop', '{}'::text[], null, 'items', 4, 'REUSE', 'on', 'both', 'chat', '/drop [count] <name> [count] [normal|epic|legendary] [@level]', array['/drop exp potion 5', '/drop argive sword legendary @60']::text[], '{"en":"Drop any item at your feet by name (the older admin command).","he":"הפלת כל חפץ לרגליים שלך לפי שם (פקודת האדמין הוותיקה).","es":"Soltar cualquier objeto a tus pies por nombre (el comando admin anterior)."}'::jsonb, null, null, false, 0, false, 'full', 360),
  ('proitem', '{}'::text[], 'drop', 'items', 5, 'ALIAS', 'on', 'both', 'alias', '/proitem <name> [epic|legendary] [@level]', array['/proitem argive sword legendary @60']::text[], '{"en":"An enhanced piece: /drop with a grade and a level.","he":"חפץ משודרג: ‎/drop עם דרגה ורמה.","es":"Una pieza mejorada: /drop con grado y nivel."}'::jsonb, null, null, false, 0, false, 'full', 370),
  ('seteqstat', '{}'::text[], null, 'items', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/seteqstat', '{}'::text[], '{"en":"Edit a piece of equipment''s numbers.","he":"עריכת המספרים של פריט ציוד.","es":"Editar los números de una pieza de equipo."}'::jsonb, '{"en":"A piece''s numbers come from its catalog id (item level and grade). Use /drop <name> [epic|legendary] [@level].","he":"המספרים של חפץ נגזרים מהמזהה שלו בקטלוג (רמת חפץ ודרגה). אפשר ‎/drop <שם> [epic|legendary] [@רמה].","es":"Los números de una pieza salen de su id de catálogo (nivel y grado). Usa /drop <nombre> [epic|legendary] [@nivel]."}'::jsonb, null, false, 0, false, 'full', 380),
  ('givedrachma', '{}'::text[], null, 'items', 4, 'IMPLEMENT', 'on', 'both', 'server', '/givedrachma <amount> [--to <name>]', array['/givedrachma 500', '/givedrachma 2000 --to Lykon']::text[], '{"en":"Add drachmas to a purse on the server: yours or a named player''s (1 to 1,000,000).","he":"הוספת דרכמות לארנק בשרת: שלך או של שחקן בשם (1 עד 1,000,000).","es":"Añadir dracmas a una bolsa en el servidor: la tuya o la de un jugador (1 a 1.000.000)."}'::jsonb, null, '{"en":"Creates money. Recorded in the ledger; to another player it asks for confirmation.","he":"יוצר כסף. נרשם בפנקס; לשחקן אחר מתבקש אישור.","es":"Crea dinero. Queda en el libro; a otro jugador pide confirmación."}'::jsonb, true, 2, true, 'full', 390),
  ('givems', '{}'::text[], 'givedrachma', 'items', 4, 'ALIAS', 'on', 'both', 'alias', '/givems <amount> [--to <name>]', array['/givems 500']::text[], '{"en":"Legacy name for the soft currency: here it is the drachma.","he":"שם ישן למטבע הרך: כאן זו הדרכמה.","es":"Nombre antiguo de la moneda: aquí es la dracma."}'::jsonb, null, null, false, 0, false, 'full', 400),
  ('givenx', '{}'::text[], null, 'items', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/givenx', '{}'::text[], '{"en":"Premium currency.","he":"מטבע פרימיום.","es":"Moneda premium."}'::jsonb, '{"en":"The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented.","he":"למשחק יש מטבע אחד, הדרכמה (‎/givedrachma). המטבע הזה לא קיים ולא ממציאים אותו.","es":"El juego tiene una sola moneda, la dracma (/givedrachma). Esta moneda no existe y no se inventa."}'::jsonb, null, false, 0, false, 'full', 410),
  ('givevp', '{}'::text[], null, 'items', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/givevp', '{}'::text[], '{"en":"Vote points.","he":"נקודות הצבעה.","es":"Puntos de voto."}'::jsonb, '{"en":"The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented.","he":"למשחק יש מטבע אחד, הדרכמה (‎/givedrachma). המטבע הזה לא קיים ולא ממציאים אותו.","es":"El juego tiene una sola moneda, la dracma (/givedrachma). Esta moneda no existe y no se inventa."}'::jsonb, null, false, 0, false, 'full', 420),
  ('giverp', '{}'::text[], null, 'items', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/giverp', '{}'::text[], '{"en":"Reward points.","he":"נקודות תגמול.","es":"Puntos de recompensa."}'::jsonb, '{"en":"The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented.","he":"למשחק יש מטבע אחד, הדרכמה (‎/givedrachma). המטבע הזה לא קיים ולא ממציאים אותו.","es":"El juego tiene una sola moneda, la dracma (/givedrachma). Esta moneda no existe y no se inventa."}'::jsonb, null, false, 0, false, 'full', 430),
  ('gmshop', '{}'::text[], null, 'items', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/gmshop', '{}'::text[], '{"en":"A staff test shop.","he":"חנות בדיקה לצוות.","es":"Una tienda de pruebas del staff."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 440),
  ('itemvac', '{}'::text[], null, 'items', 3, 'DISABLE', 'off', 'both', 'none', '/itemvac', '{}'::text[], '{"en":"Collect nearby drops from afar.","he":"איסוף שלל קרוב מרחוק.","es":"Recoger botín cercano a distancia."}'::jsonb, '{"en":"Disabled: pulling loot or monsters from afar is exactly what the anticheat flags.","he":"מנוטרל: משיכת שלל או מפלצות מרחוק היא בדיוק מה שהאנטי-צ׳יט מסמן.","es":"Desactivado: atraer botín o monstruos desde lejos es justo lo que marca el anti-trampas."}'::jsonb, null, false, 0, false, 'full', 450),
  ('forcevac', '{}'::text[], null, 'items', 5, 'DISABLE', 'off', 'both', 'none', '/forcevac', '{}'::text[], '{"en":"Force-collect every drop in the map.","he":"איסוף כפוי של כל השלל במפה.","es":"Recoger a la fuerza todo el botín del mapa."}'::jsonb, '{"en":"Disabled: pulling loot or monsters from afar is exactly what the anticheat flags.","he":"מנוטרל: משיכת שלל או מפלצות מרחוק היא בדיוק מה שהאנטי-צ׳יט מסמן.","es":"Desactivado: atraer botín o monstruos desde lejos es justo lo que marca el anti-trampas."}'::jsonb, null, false, 0, false, 'full', 460),
  ('loot', '{}'::text[], null, 'items', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/loot', '{}'::text[], '{"en":"Pick up loot by command.","he":"איסוף שלל בפקודה.","es":"Recoger botín por comando."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 470),
  ('setslot', '{}'::text[], null, 'items', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/setslot', '{}'::text[], '{"en":"Change inventory capacity.","he":"שינוי קיבולת התיק.","es":"Cambiar la capacidad del inventario."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 480),
  ('clearslot', '{}'::text[], null, 'items', 4, 'DISABLE', 'off', 'both', 'none', '/clearslot', '{}'::text[], '{"en":"Remove items from a satchel.","he":"הסרת חפצים מתיק.","es":"Quitar objetos de un zurrón."}'::jsonb, '{"en":"Not built yet: the satchel is saved by the player''s page, so removing from it needs a server-side path first.","he":"עוד לא נבנה: התיק נשמר על ידי הדף של השחקן, ולכן הסרה ממנו דורשת קודם מסלול בצד השרת.","es":"Aún no construido: el zurrón lo guarda la página del jugador, así que quitar de él requiere antes una vía en el servidor."}'::jsonb, null, false, 0, false, 'full', 490),
  ('search', '{}'::text[], null, 'items', 1, 'IMPLEMENT', 'on', 'both', 'client', '/search [item|monster|boss|place|command] <term>', array['/search boss', '/search item potion', '/search place elaia']::text[], '{"en":"Search the game''s own catalogs: items, monsters, bosses, places and commands.","he":"חיפוש בקטלוגים של המשחק: חפצים, מפלצות, בוסים, מקומות ופקודות.","es":"Buscar en los catálogos del juego: objetos, monstruos, jefes, lugares y comandos."}'::jsonb, null, null, false, 0, false, 'full', 500),
  ('spawn', '{}'::text[], null, 'monsters', 3, 'IMPLEMENT', 'on', 'both', 'client', '/spawn <monsterId> [count=1]', array['/spawn hound', '/spawn harpy 3']::text[], '{"en":"Spawn a monster from the bestiary beside you (at most 10); it leaves by itself after 10 minutes.","he":"הופעת מפלצת מהבסטיארי לידך (עד 10); היא נעלמת בעצמה אחרי 10 דקות.","es":"Generar un monstruo del bestiario a tu lado (máximo 10); se va solo a los 10 minutos."}'::jsonb, null, '{"en":"A real monster: every player near sees it and can be hurt by it. Not in a dungeon or a story fight.","he":"מפלצת אמיתית: כל שחקן קרוב רואה אותה ויכול להיפגע ממנה. לא במבוך ולא בקרב עלילה.","es":"Un monstruo real: todo jugador cercano lo ve y puede ser herido. No en mazmorra ni en combate de historia."}'::jsonb, false, 3, false, 'full', 510),
  ('killall', '{}'::text[], null, 'monsters', 4, 'DISABLE', 'off', 'both', 'none', '/killall', '{}'::text[], '{"en":"Kill the monsters in the zone.","he":"הריגת המפלצות באזור.","es":"Matar a los monstruos de la zona."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 520),
  ('kill', '{}'::text[], null, 'monsters', 2, 'REUSE', 'on', 'both', 'chat', '/kill <name>', array['/kill Dolon']::text[], '{"en":"Strike a named PLAYER down (the older staff command). It does not target monsters.","he":"הפלת שחקן בשם (פקודת הצוות הוותיקה). היא לא מכוונת למפלצות.","es":"Derribar a un JUGADOR (el comando de staff anterior). No apunta a monstruos."}'::jsonb, null, '{"en":"The player falls at once.","he":"השחקן נופל מיד.","es":"El jugador cae al momento."}'::jsonb, false, 0, true, 'full', 530),
  ('killmap', '{}'::text[], null, 'monsters', 6, 'DISABLE', 'off', 'both', 'none', '/killmap', '{}'::text[], '{"en":"Kill every player in the map.","he":"הריגת כל שחקן במפה.","es":"Matar a todos los jugadores del mapa."}'::jsonb, '{"en":"Disabled: too dangerous for a live world.","he":"מנוטרל: מסוכן מדי לעולם חי.","es":"Desactivado: demasiado peligroso para un mundo en vivo."}'::jsonb, null, false, 0, false, 'full', 540),
  ('mobskill', '{}'::text[], null, 'monsters', 4, 'DISABLE', 'off', 'both', 'none', '/mobskill', '{}'::text[], '{"en":"Trigger a monster''s skill.","he":"הפעלת כישור של מפלצת.","es":"Activar la habilidad de un monstruo."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 550),
  ('checkdmg', '{}'::text[], null, 'monsters', 3, 'DISABLE', 'off', 'both', 'none', '/checkdmg', '{}'::text[], '{"en":"Inspect a damage calculation.","he":"בדיקת חישוב נזק.","es":"Inspeccionar un cálculo de daño."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 560),
  ('bomb', '{}'::text[], null, 'monsters', 4, 'DISABLE', 'off', 'both', 'none', '/bomb', '{}'::text[], '{"en":"A controlled damage effect.","he":"אפקט נזק מבוקר.","es":"Un efecto de daño controlado."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 570),
  ('zakum', '{}'::text[], null, 'monsters', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/zakum', '{}'::text[], '{"en":"MapleStory boss Zakum.","he":"הבוס Zakum של MapleStory.","es":"El jefe Zakum de MapleStory."}'::jsonb, '{"en":"A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>.","he":"בוס של MapleStory, לא חלק מהעולם הזה. הבוסים היווניים: ‎/search boss ואז ‎/spawn <id>.","es":"Un jefe de MapleStory, ajeno a este mundo. Los jefes griegos: /search boss y luego /spawn <id>."}'::jsonb, null, false, 0, false, 'full', 580),
  ('horntail', '{}'::text[], null, 'monsters', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/horntail', '{}'::text[], '{"en":"MapleStory boss Horntail.","he":"הבוס Horntail של MapleStory.","es":"El jefe Horntail de MapleStory."}'::jsonb, '{"en":"A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>.","he":"בוס של MapleStory, לא חלק מהעולם הזה. הבוסים היווניים: ‎/search boss ואז ‎/spawn <id>.","es":"Un jefe de MapleStory, ajeno a este mundo. Los jefes griegos: /search boss y luego /spawn <id>."}'::jsonb, null, false, 0, false, 'full', 590),
  ('pinkbean', '{}'::text[], null, 'monsters', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/pinkbean', '{}'::text[], '{"en":"MapleStory boss Pink Bean.","he":"הבוס Pink Bean של MapleStory.","es":"El jefe Pink Bean de MapleStory."}'::jsonb, '{"en":"A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>.","he":"בוס של MapleStory, לא חלק מהעולם הזה. הבוסים היווניים: ‎/search boss ואז ‎/spawn <id>.","es":"Un jefe de MapleStory, ajeno a este mundo. Los jefes griegos: /search boss y luego /spawn <id>."}'::jsonb, null, false, 0, false, 'full', 600),
  ('pap', '{}'::text[], null, 'monsters', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/pap', '{}'::text[], '{"en":"MapleStory boss Papulatus.","he":"הבוס Papulatus של MapleStory.","es":"El jefe Papulatus de MapleStory."}'::jsonb, '{"en":"A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>.","he":"בוס של MapleStory, לא חלק מהעולם הזה. הבוסים היווניים: ‎/search boss ואז ‎/spawn <id>.","es":"Un jefe de MapleStory, ajeno a este mundo. Los jefes griegos: /search boss y luego /spawn <id>."}'::jsonb, null, false, 0, false, 'full', 610),
  ('pianus', '{}'::text[], null, 'monsters', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/pianus', '{}'::text[], '{"en":"MapleStory boss Pianus.","he":"הבוס Pianus של MapleStory.","es":"El jefe Pianus de MapleStory."}'::jsonb, '{"en":"A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>.","he":"בוס של MapleStory, לא חלק מהעולם הזה. הבוסים היווניים: ‎/search boss ואז ‎/spawn <id>.","es":"Un jefe de MapleStory, ajeno a este mundo. Los jefes griegos: /search boss y luego /spawn <id>."}'::jsonb, null, false, 0, false, 'full', 620),
  ('cake', '{}'::text[], null, 'monsters', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/cake', '{}'::text[], '{"en":"MapleStory event monster.","he":"מפלצת אירוע של MapleStory.","es":"Monstruo de evento de MapleStory."}'::jsonb, '{"en":"A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>.","he":"בוס של MapleStory, לא חלק מהעולם הזה. הבוסים היווניים: ‎/search boss ואז ‎/spawn <id>.","es":"Un jefe de MapleStory, ajeno a este mundo. Los jefes griegos: /search boss y luego /spawn <id>."}'::jsonb, null, false, 0, false, 'full', 630),
  ('warp', '{}'::text[], null, 'travel', 2, 'EXTEND', 'on', 'both', 'client', '/warp <place> | <x> <z>', array['/warp elaia', '/warp 120 -340']::text[], '{"en":"Teleport yourself to a named place or to world coordinates, onto safe ground.","he":"שיגור שלך למקום בשם או לקואורדינטות בעולם, אל קרקע בטוחה.","es":"Teletransportarte a un lugar con nombre o a coordenadas, sobre suelo seguro."}'::jsonb, null, null, false, 2, false, 'full', 640),
  ('tp', '{}'::text[], null, 'travel', 2, 'REUSE', 'on', 'both', 'chat', '/tp [x z | <name> | to <name>]', array['/tp', '/tp 120 -340', '/tp to Lykon']::text[], '{"en":"The older teleport: a point, the map''s click mode, summon a player, or go to one.","he":"השיגור הוותיק: נקודה, מצב לחיצה במפה, זימון שחקן, או הגעה אליו.","es":"El teletransporte anterior: un punto, modo clic en el mapa, convocar a un jugador o ir hacia él."}'::jsonb, null, null, false, 0, false, 'full', 650),
  ('warpto', array['reach', 'follow']::text[], null, 'travel', 2, 'EXTEND', 'on', 'both', 'client', '/warpto <name>', array['/warpto Lykon', '/reach "Name With Spaces"']::text[], '{"en":"Teleport yourself to a player.","he":"שיגור שלך אל שחקן.","es":"Teletransportarte hasta un jugador."}'::jsonb, null, null, false, 2, true, 'full', 660),
  ('warphere', array['summon']::text[], null, 'travel', 3, 'EXTEND', 'on', 'both', 'server', '/warphere <name>', array['/warphere Lykon', '/summon Lykon']::text[], '{"en":"Bring a player to where you stand.","he":"הבאת שחקן למקום שבו הדמות שלך עומדת.","es":"Traer a un jugador a donde estás."}'::jsonb, null, '{"en":"The player is moved at once and told who did it.","he":"השחקן מוזז מיד ומקבל הודעה מי עשה זאת.","es":"El jugador es movido al momento y se le dice quién fue."}'::jsonb, false, 2, true, 'full', 670),
  ('warpmap', '{}'::text[], null, 'travel', 4, 'DISABLE', 'off', 'both', 'none', '/warpmap', '{}'::text[], '{"en":"Move every player of a zone to a destination.","he":"העברת כל שחקני האזור ליעד.","es":"Mover a todos los jugadores de una zona a un destino."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 680),
  ('warparea', '{}'::text[], null, 'travel', 4, 'DISABLE', 'off', 'both', 'none', '/warparea', '{}'::text[], '{"en":"Move the players inside a region.","he":"העברת השחקנים שבתוך אזור.","es":"Mover a los jugadores dentro de una región."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 690),
  ('warpworld', '{}'::text[], null, 'travel', 6, 'DISABLE', 'off', 'both', 'none', '/warpworld', '{}'::text[], '{"en":"Move every player in the world.","he":"העברת כל השחקנים בעולם.","es":"Mover a todos los jugadores del mundo."}'::jsonb, '{"en":"Disabled: too dangerous for a live world.","he":"מנוטרל: מסוכן מדי לעולם חי.","es":"Desactivado: demasiado peligroso para un mundo en vivo."}'::jsonb, null, false, 0, false, 'full', 700),
  ('whereami', '{}'::text[], null, 'travel', 1, 'IMPLEMENT', 'on', 'both', 'client', '/whereami', array['/whereami']::text[], '{"en":"Your place, zone and coordinates.","he":"המקום, האזור והקואורדינטות שלך.","es":"Tu lugar, zona y coordenadas."}'::jsonb, null, null, false, 0, false, 'full', 710),
  ('pos', '{}'::text[], null, 'travel', 1, 'IMPLEMENT', 'on', 'both', 'client', '/pos', array['/pos']::text[], '{"en":"Your coordinates, height and facing.","he":"הקואורדינטות, הגובה והכיוון שלך.","es":"Tus coordenadas, altura y orientación."}'::jsonb, null, null, false, 0, false, 'full', 720),
  ('inmap', '{}'::text[], null, 'travel', 2, 'IMPLEMENT', 'on', 'both', 'server', '/inmap', array['/inmap']::text[], '{"en":"The players the server sees in your zone (names and levels only).","he":"השחקנים שהשרת רואה באזור שלך (שמות ורמות בלבד).","es":"Los jugadores que el servidor ve en tu zona (solo nombres y niveles)."}'::jsonb, null, null, false, 2, false, 'full', 730),
  ('mapplayers', '{}'::text[], null, 'travel', 2, 'IMPLEMENT', 'on', 'both', 'server', '/mapplayers [zone]', array['/mapplayers', '/mapplayers w.5.5']::text[], '{"en":"How many players are in each zone, or who is in a named zone.","he":"כמה שחקנים בכל אזור, או מי נמצא באזור בשם.","es":"Cuántos jugadores hay en cada zona, o quién está en una zona."}'::jsonb, null, null, false, 2, false, 'full', 740),
  ('openportal', '{}'::text[], null, 'travel', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/openportal', '{}'::text[], '{"en":"Enable a portal.","he":"הפעלת שער.","es":"Activar un portal."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 750),
  ('closeportal', '{}'::text[], null, 'travel', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/closeportal', '{}'::text[], '{"en":"Disable a portal.","he":"נטרול שער.","es":"Desactivar un portal."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 760),
  ('reloadmap', '{}'::text[], null, 'travel', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/reloadmap', '{}'::text[], '{"en":"Reload a map.","he":"טעינה מחדש של מפה.","es":"Recargar un mapa."}'::jsonb, '{"en":"That data ships with the game build; the server holds no copy to reload.","he":"המידע הזה מגיע עם גרסת המשחק; לשרת אין עותק לטעון מחדש.","es":"Esos datos van con la versión del juego; el servidor no tiene copia que recargar."}'::jsonb, null, false, 0, false, 'full', 770),
  ('cleardrops', '{}'::text[], null, 'travel', 4, 'DISABLE', 'off', 'both', 'none', '/cleardrops', '{}'::text[], '{"en":"Clear ground drops.","he":"ניקוי שלל מהקרקע.","es":"Limpiar el botín del suelo."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 780),
  ('music', '{}'::text[], null, 'travel', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/music', '{}'::text[], '{"en":"Change the music.","he":"החלפת המוזיקה.","es":"Cambiar la música."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 790),
  ('night', '{}'::text[], null, 'travel', 3, 'DISABLE', 'off', 'both', 'none', '/night', '{}'::text[], '{"en":"Change the time of day.","he":"שינוי שעת היום.","es":"Cambiar la hora del día."}'::jsonb, '{"en":"The time of day is the same for everyone and comes from the server clock; there is no override.","he":"שעת היום זהה לכולם ומגיעה משעון השרת; אין עקיפה.","es":"La hora del día es la misma para todos y viene del reloj del servidor; no hay anulación."}'::jsonb, null, false, 0, false, 'full', 800),
  ('specialevent', '{}'::text[], null, 'events', 3, 'DISABLE', 'off', 'both', 'none', '/specialevent', '{}'::text[], '{"en":"TARTARUS: the server-wide world special event. Reserved name; it never starts any other event.","he":"טרטרוס: האירוע העולמי המיוחד לכל השרת. שם שמור; הוא אף פעם לא מתחיל אירוע אחר.","es":"TÁRTARO: el evento mundial especial de todo el servidor. Nombre reservado; nunca inicia otro evento."}'::jsonb, '{"en":"RESERVED for the Tartarus world special event. The event is not installed in this build, so this command does nothing. It is never used for any other event.","he":"שמור לאירוע העולמי המיוחד טרטרוס. האירוע לא מותקן בגרסה הזאת, ולכן הפקודה לא עושה דבר. היא אף פעם לא משמשת לאירוע אחר.","es":"RESERVADO para el evento mundial especial Tártaro. El evento no está instalado en esta versión, así que este comando no hace nada. Nunca se usa para otro evento."}'::jsonb, '{"en":"Tartarus only. /startevent and /endevent can never start, stop or bypass it.","he":"טרטרוס בלבד. ‎/startevent ו-‎/endevent אף פעם לא יכולות להתחיל, לעצור או לעקוף אותו.","es":"Solo Tártaro. /startevent y /endevent nunca pueden iniciarlo, detenerlo ni saltárselo."}'::jsonb, false, 0, false, 'full', 810),
  ('eventstatus', '{}'::text[], null, 'events', 1, 'IMPLEMENT', 'on', 'both', 'server', '/eventstatus', array['/eventstatus']::text[], '{"en":"What runs now: registered events, the Tartarus special event (read-only) and the open party dungeons.","he":"מה רץ עכשיו: אירועים רשומים, האירוע המיוחד טרטרוס (לקריאה בלבד) ומבוכי הקבוצה הפתוחים.","es":"Lo que hay ahora: eventos registrados, el evento especial Tártaro (solo lectura) y las mazmorras de grupo abiertas."}'::jsonb, null, null, false, 2, false, 'basic', 820),
  ('startevent', '{}'::text[], null, 'events', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/startevent', '{}'::text[], '{"en":"Start a registered regular event (never Tartarus).","he":"התחלת אירוע רגיל רשום (אף פעם לא טרטרוס).","es":"Iniciar un evento regular registrado (nunca Tártaro)."}'::jsonb, '{"en":"No regular events are registered in the game yet, so there is nothing to start or stop. /eventstatus shows what runs.","he":"עוד אין במשחק אירועים רגילים רשומים, אז אין מה להתחיל או לעצור. ‎/eventstatus מציג מה רץ.","es":"Aún no hay eventos regulares registrados, así que no hay nada que iniciar o detener. /eventstatus muestra lo que hay."}'::jsonb, null, false, 0, false, 'full', 830),
  ('endevent', '{}'::text[], null, 'events', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/endevent', '{}'::text[], '{"en":"End a registered regular event (never Tartarus).","he":"סיום אירוע רגיל רשום (אף פעם לא טרטרוס).","es":"Terminar un evento regular registrado (nunca Tártaro)."}'::jsonb, '{"en":"No regular events are registered in the game yet, so there is nothing to start or stop. /eventstatus shows what runs.","he":"עוד אין במשחק אירועים רגילים רשומים, אז אין מה להתחיל או לעצור. ‎/eventstatus מציג מה רץ.","es":"Aún no hay eventos regulares registrados, así que no hay nada que iniciar o detener. /eventstatus muestra lo que hay."}'::jsonb, null, false, 0, false, 'full', 840),
  ('startmapevent', '{}'::text[], null, 'events', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/startmapevent', '{}'::text[], '{"en":"Start a local event in this zone.","he":"התחלת אירוע מקומי באזור הזה.","es":"Iniciar un evento local en esta zona."}'::jsonb, '{"en":"No regular events are registered in the game yet, so there is nothing to start or stop. /eventstatus shows what runs.","he":"עוד אין במשחק אירועים רגילים רשומים, אז אין מה להתחיל או לעצור. ‎/eventstatus מציג מה רץ.","es":"Aún no hay eventos regulares registrados, así que no hay nada que iniciar o detener. /eventstatus muestra lo que hay."}'::jsonb, null, false, 0, false, 'full', 850),
  ('stopmapevent', '{}'::text[], null, 'events', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/stopmapevent', '{}'::text[], '{"en":"Stop a local event.","he":"עצירת אירוע מקומי.","es":"Detener un evento local."}'::jsonb, '{"en":"No regular events are registered in the game yet, so there is nothing to start or stop. /eventstatus shows what runs.","he":"עוד אין במשחק אירועים רגילים רשומים, אז אין מה להתחיל או לעצור. ‎/eventstatus מציג מה רץ.","es":"Aún no hay eventos regulares registrados, así que no hay nada que iniciar o detener. /eventstatus muestra lo que hay."}'::jsonb, null, false, 0, false, 'full', 860),
  ('reloadevents', '{}'::text[], null, 'events', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/reloadevents', '{}'::text[], '{"en":"Reload event configs.","he":"טעינה מחדש של הגדרות אירועים.","es":"Recargar la configuración de eventos."}'::jsonb, '{"en":"No regular events are registered in the game yet, so there is nothing to start or stop. /eventstatus shows what runs.","he":"עוד אין במשחק אירועים רגילים רשומים, אז אין מה להתחיל או לעצור. ‎/eventstatus מציג מה רץ.","es":"Aún no hay eventos regulares registrados, así que no hay nada que iniciar o detener. /eventstatus muestra lo que hay."}'::jsonb, null, false, 0, false, 'full', 870),
  ('eventcancel', '{}'::text[], null, 'events', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/eventcancel', '{}'::text[], '{"en":"Cancel an ordinary event (never Tartarus).","he":"ביטול אירוע רגיל (אף פעם לא טרטרוס).","es":"Cancelar un evento ordinario (nunca Tártaro)."}'::jsonb, '{"en":"No regular events are registered in the game yet, so there is nothing to start or stop. /eventstatus shows what runs.","he":"עוד אין במשחק אירועים רגילים רשומים, אז אין מה להתחיל או לעצור. ‎/eventstatus מציג מה רץ.","es":"Aún no hay eventos regulares registrados, así que no hay nada que iniciar o detener. /eventstatus muestra lo que hay."}'::jsonb, null, false, 0, false, 'full', 880),
  ('eventforceend', '{}'::text[], null, 'events', 6, 'NOT_APPLICABLE', 'na', 'both', 'none', '/eventforceend', '{}'::text[], '{"en":"Emergency clean-up of an ordinary event (never Tartarus).","he":"ניקוי חירום של אירוע רגיל (אף פעם לא טרטרוס).","es":"Limpieza de emergencia de un evento ordinario (nunca Tártaro)."}'::jsonb, '{"en":"No regular events are registered in the game yet, so there is nothing to start or stop. /eventstatus shows what runs.","he":"עוד אין במשחק אירועים רגילים רשומים, אז אין מה להתחיל או לעצור. ‎/eventstatus מציג מה רץ.","es":"Aún no hay eventos regulares registrados, así que no hay nada que iniciar o detener. /eventstatus muestra lo que hay."}'::jsonb, null, false, 0, false, 'full', 890),
  ('timer', '{}'::text[], null, 'events', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/timer', '{}'::text[], '{"en":"A private countdown.","he":"ספירה לאחור פרטית.","es":"Una cuenta atrás privada."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 900),
  ('timermap', '{}'::text[], null, 'events', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/timermap', '{}'::text[], '{"en":"A countdown for one zone.","he":"ספירה לאחור לאזור אחד.","es":"Una cuenta atrás para una zona."}'::jsonb, '{"en":"The chat is one global channel, not per map. Use /mute <name> <minutes>.","he":"הצ׳אט הוא ערוץ גלובלי אחד, לא לפי מפה. אפשר ‎/mute <שם> <דקות>.","es":"El chat es un solo canal global, no por mapa. Usa /mute <nombre> <minutos>."}'::jsonb, null, false, 0, false, 'full', 910),
  ('timerall', '{}'::text[], null, 'events', 4, 'IMPLEMENT', 'on', 'both', 'server', '/timerall <seconds> [label]', array['/timerall 300 The gate opens', '/timerall 0']::text[], '{"en":"A countdown every online player sees, ending at the server''s time (5 seconds to 1 hour).","he":"ספירה לאחור שכל שחקן מחובר רואה, שמסתיימת לפי שעון השרת (5 שניות עד שעה).","es":"Una cuenta atrás que ve cada jugador conectado, hasta la hora del servidor (5 segundos a 1 hora)."}'::jsonb, null, null, false, 5, false, 'full', 920),
  ('notice', '{}'::text[], null, 'events', 2, 'IMPLEMENT', 'on', 'both', 'server', '/notice <text>', array['/notice The oracle speaks: the gate is opening.']::text[], '{"en":"An announcement to every online player, sent by the server under your name.","he":"הודעה לכל שחקן מחובר, נשלחת מהשרת תחת השם שלך.","es":"Un anuncio a cada jugador conectado, enviado por el servidor con tu nombre."}'::jsonb, null, null, false, 5, false, 'full', 930),
  ('servermessage', '{}'::text[], null, 'events', 4, 'DISABLE', 'off', 'both', 'none', '/servermessage', '{}'::text[], '{"en":"A standing banner with an expiry.","he":"באנר קבוע עם תפוגה.","es":"Un cartel fijo con caducidad."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 940),
  ('npc', '{}'::text[], null, 'events', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/npc', '{}'::text[], '{"en":"Spawn a temporary NPC.","he":"הופעת NPC זמני.","es":"Generar un NPC temporal."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 950),
  ('playernpc', '{}'::text[], null, 'events', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/playernpc', '{}'::text[], '{"en":"A player-look NPC.","he":"NPC במראה של שחקן.","es":"Un NPC con aspecto de jugador."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 960),
  ('playernpcremove', '{}'::text[], null, 'events', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/playernpcremove', '{}'::text[], '{"en":"Remove a player-look NPC.","he":"הסרת NPC במראה שחקן.","es":"Quitar un NPC con aspecto de jugador."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 970),
  ('pnpc', '{}'::text[], null, 'events', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/pnpc', '{}'::text[], '{"en":"Place an NPC for good.","he":"הצבת NPC לצמיתות.","es":"Colocar un NPC de forma permanente."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 980),
  ('pnpcremove', '{}'::text[], null, 'events', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/pnpcremove', '{}'::text[], '{"en":"Remove a placed NPC.","he":"הסרת NPC מוצב.","es":"Quitar un NPC colocado."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 990),
  ('pmob', '{}'::text[], null, 'events', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/pmob', '{}'::text[], '{"en":"Place a monster spawn for good.","he":"הצבת נקודת מפלצת לצמיתות.","es":"Colocar una aparición de monstruo permanente."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 1000),
  ('pmobremove', '{}'::text[], null, 'events', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/pmobremove', '{}'::text[], '{"en":"Remove a placed monster spawn.","he":"הסרת נקודת מפלצת מוצבת.","es":"Quitar una aparición de monstruo colocada."}'::jsonb, '{"en":"NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs.","he":"NPC, נקודות הופעה, כניסות ומוזיקה הם חלק מבניית העולם; אין מאגר להצבה שלהם בזמן ריצה.","es":"Los NPC, apariciones, entradas y música son parte del mundo construido; no hay almacén para colocarlos en marcha."}'::jsonb, null, false, 0, false, 'full', 1010),
  ('spawnwave', '{}'::text[], null, 'events', 3, 'DISABLE', 'off', 'both', 'none', '/spawnwave', '{}'::text[], '{"en":"Spawn a bounded wave tracked as one encounter.","he":"הופעת גל מוגבל שנספר כמפגש אחד.","es":"Generar una oleada limitada como un solo encuentro."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 1020),
  ('bossphase', '{}'::text[], null, 'events', 5, 'DISABLE', 'off', 'staging', 'none', '/bossphase', '{}'::text[], '{"en":"Test a boss phase.","he":"בדיקת שלב של בוס.","es":"Probar una fase de jefe."}'::jsonb, '{"en":"Staging only: never in production, and not built yet.","he":"לסביבת בדיקות בלבד: אף פעם לא בפרודקשן, ועוד לא נבנה.","es":"Solo en pruebas: nunca en producción, y aún no construido."}'::jsonb, null, false, 0, false, 'full', 1030),
  ('testloot', '{}'::text[], null, 'events', 5, 'DISABLE', 'off', 'staging', 'none', '/testloot', '{}'::text[], '{"en":"Loot table dry run, nothing granted.","he":"הרצה יבשה של טבלת שלל, בלי מתן.","es":"Simulación de tabla de botín, sin entregar nada."}'::jsonb, '{"en":"Staging only: never in production, and not built yet.","he":"לסביבת בדיקות בלבד: אף פעם לא בפרודקשן, ועוד לא נבנה.","es":"Solo en pruebas: nunca en producción, y aún no construido."}'::jsonb, null, false, 0, false, 'full', 1040),
  ('testpq', '{}'::text[], null, 'events', 5, 'DISABLE', 'off', 'staging', 'none', '/testpq', '{}'::text[], '{"en":"Stage a party quest test.","he":"בדיקת משימת קבוצה.","es":"Preparar una prueba de misión de grupo."}'::jsonb, '{"en":"Staging only: never in production, and not built yet.","he":"לסביבת בדיקות בלבד: אף פעם לא בפרודקשן, ועוד לא נבנה.","es":"Solo en pruebas: nunca en producción, y aún no construido."}'::jsonb, null, false, 0, false, 'full', 1050),
  ('arenareset', '{}'::text[], null, 'events', 5, 'DISABLE', 'off', 'staging', 'none', '/arenareset', '{}'::text[], '{"en":"Reset a staging arena.","he":"איפוס זירת בדיקות.","es":"Reiniciar una arena de pruebas."}'::jsonb, '{"en":"Staging only: never in production, and not built yet.","he":"לסביבת בדיקות בלבד: אף פעם לא בפרודקשן, ועוד לא נבנה.","es":"Solo en pruebas: nunca en producción, y aún no construido."}'::jsonb, null, false, 0, false, 'full', 1060),
  ('startquest', '{}'::text[], null, 'quests', 3, 'DISABLE', 'off', 'both', 'none', '/startquest', '{}'::text[], '{"en":"Start a quest for a character.","he":"התחלת משימה לדמות.","es":"Iniciar una misión para un personaje."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 1070),
  ('completequest', '{}'::text[], null, 'quests', 4, 'DISABLE', 'off', 'both', 'none', '/completequest', '{}'::text[], '{"en":"Complete a quest and its grants once.","he":"השלמת משימה והתגמולים שלה פעם אחת.","es":"Completar una misión y sus recompensas una vez."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 1080),
  ('resetquest', '{}'::text[], null, 'quests', 4, 'DISABLE', 'off', 'both', 'none', '/resetquest', '{}'::text[], '{"en":"Reset a quest''s state.","he":"איפוס מצב של משימה.","es":"Reiniciar el estado de una misión."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 1090),
  ('exprate', '{}'::text[], null, 'quests', 5, 'DISABLE', 'off', 'both', 'none', '/exprate', '{}'::text[], '{"en":"Change the EXP multiplier.","he":"שינוי מכפיל הניסיון.","es":"Cambiar el multiplicador de EXP."}'::jsonb, '{"en":"Rates are fixed inside the server functions and tied to the anticheat budgets; a change is the owner''s, in the database.","he":"הקצבים קבועים בתוך פונקציות השרת וקשורים לתקציבי האנטי-צ׳יט; שינוי הוא של הבעלים, בבסיס הנתונים.","es":"Las tasas están fijadas en las funciones del servidor y ligadas a los presupuestos del anti-trampas; cambiarlas es cosa del propietario, en la base de datos."}'::jsonb, null, false, 0, false, 'full', 1100),
  ('mesorate', '{}'::text[], null, 'quests', 5, 'DISABLE', 'off', 'both', 'none', '/mesorate', '{}'::text[], '{"en":"Change the drachma multiplier.","he":"שינוי מכפיל הדרכמות.","es":"Cambiar el multiplicador de dracmas."}'::jsonb, '{"en":"Rates are fixed inside the server functions and tied to the anticheat budgets; a change is the owner''s, in the database.","he":"הקצבים קבועים בתוך פונקציות השרת וקשורים לתקציבי האנטי-צ׳יט; שינוי הוא של הבעלים, בבסיס הנתונים.","es":"Las tasas están fijadas en las funciones del servidor y ligadas a los presupuestos del anti-trampas; cambiarlas es cosa del propietario, en la base de datos."}'::jsonb, null, false, 0, false, 'full', 1110),
  ('droprate', '{}'::text[], null, 'quests', 5, 'DISABLE', 'off', 'both', 'none', '/droprate', '{}'::text[], '{"en":"Change the drop multiplier.","he":"שינוי מכפיל השלל.","es":"Cambiar el multiplicador de botín."}'::jsonb, '{"en":"Rates are fixed inside the server functions and tied to the anticheat budgets; a change is the owner''s, in the database.","he":"הקצבים קבועים בתוך פונקציות השרת וקשורים לתקציבי האנטי-צ׳יט; שינוי הוא של הבעלים, בבסיס הנתונים.","es":"Las tasas están fijadas en las funciones del servidor y ligadas a los presupuestos del anti-trampas; cambiarlas es cosa del propietario, en la base de datos."}'::jsonb, null, false, 0, false, 'full', 1120),
  ('bossdroprate', '{}'::text[], null, 'quests', 5, 'DISABLE', 'off', 'both', 'none', '/bossdroprate', '{}'::text[], '{"en":"Change the boss drop multiplier.","he":"שינוי מכפיל שלל הבוסים.","es":"Cambiar el multiplicador de botín de jefes."}'::jsonb, '{"en":"Rates are fixed inside the server functions and tied to the anticheat budgets; a change is the owner''s, in the database.","he":"הקצבים קבועים בתוך פונקציות השרת וקשורים לתקציבי האנטי-צ׳יט; שינוי הוא של הבעלים, בבסיס הנתונים.","es":"Las tasas están fijadas en las funciones del servidor y ligadas a los presupuestos del anti-trampas; cambiarlas es cosa del propietario, en la base de datos."}'::jsonb, null, false, 0, false, 'full', 1130),
  ('questrate', '{}'::text[], null, 'quests', 5, 'DISABLE', 'off', 'both', 'none', '/questrate', '{}'::text[], '{"en":"Change the quest reward multiplier.","he":"שינוי מכפיל תגמולי המשימות.","es":"Cambiar el multiplicador de recompensas de misión."}'::jsonb, '{"en":"Rates are fixed inside the server functions and tied to the anticheat budgets; a change is the owner''s, in the database.","he":"הקצבים קבועים בתוך פונקציות השרת וקשורים לתקציבי האנטי-צ׳יט; שינוי הוא של הבעלים, בבסיס הנתונים.","es":"Las tasas están fijadas en las funciones del servidor y ligadas a los presupuestos del anti-trampas; cambiarlas es cosa del propietario, en la base de datos."}'::jsonb, null, false, 0, false, 'full', 1140),
  ('travelrate', '{}'::text[], null, 'quests', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/travelrate', '{}'::text[], '{"en":"Change travel rates.","he":"שינוי קצבי מסע.","es":"Cambiar las tasas de viaje."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1150),
  ('fishrate', '{}'::text[], null, 'quests', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/fishrate', '{}'::text[], '{"en":"Change fishing rates.","he":"שינוי קצבי דיג.","es":"Cambiar las tasas de pesca."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1160),
  ('togglecoupon', '{}'::text[], null, 'quests', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/togglecoupon', '{}'::text[], '{"en":"Toggle a rate coupon.","he":"הפעלה או כיבוי של קופון קצב.","es":"Activar o desactivar un cupón de tasa."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1170),
  ('supplyratecoupon', '{}'::text[], null, 'quests', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/supplyratecoupon', '{}'::text[], '{"en":"Grant a rate coupon.","he":"מתן קופון קצב.","es":"Entregar un cupón de tasa."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1180),
  ('ban', '{}'::text[], null, 'moderation', 2, 'IMPLEMENT', 'on', 'both', 'server', '/ban <name> <minutes|perm> <reason>', array['/ban Dolon 60 spamming the chat', '/ban "Name With Spaces" perm botting']::text[], '{"en":"Ban a player''s account for some minutes, or for good, with a reason. Staff are never banned.","he":"הרחקת חשבון של שחקן למספר דקות, או לצמיתות, עם סיבה. צוות לא מורחק אף פעם.","es":"Expulsar la cuenta de un jugador unos minutos, o para siempre, con un motivo. Al staff nunca."}'::jsonb, null, '{"en":"Takes the whole account out of the world. Always asks for confirmation; /unban lifts it.","he":"מוציא את כל החשבון מהעולם. תמיד מתבקש אישור; ‎/unban מסיר.","es":"Saca del mundo a toda la cuenta. Siempre pide confirmación; /unban la levanta."}'::jsonb, true, 2, true, 'full', 1190),
  ('unban', '{}'::text[], null, 'moderation', 2, 'REUSE', 'on', 'both', 'chat', '/unban <name>', array['/unban Dolon']::text[], '{"en":"Lift a ban (the older command: a character''s name or a username).","he":"הסרת הרחקה (הפקודה הוותיקה: שם דמות או שם משתמש).","es":"Levantar una expulsión (el comando anterior: nombre de personaje o de usuario)."}'::jsonb, null, null, false, 0, true, 'full', 1200),
  ('bans', '{}'::text[], null, 'moderation', 2, 'REUSE', 'on', 'both', 'chat', '/bans', array['/bans']::text[], '{"en":"Who is banned now.","he":"מי מורחק עכשיו.","es":"Quién está expulsado ahora."}'::jsonb, null, null, false, 0, false, 'full', 1210),
  ('flags', '{}'::text[], null, 'moderation', 2, 'REUSE', 'on', 'both', 'chat', '/flags [low|medium|high|critical]', array['/flags', '/flags high']::text[], '{"en":"The anticheat''s latest flags.","he":"הסימונים האחרונים של האנטי-צ׳יט.","es":"Las últimas marcas del anti-trampas."}'::jsonb, null, null, false, 0, false, 'full', 1220),
  ('confirm', '{}'::text[], null, 'moderation', 2, 'REUSE', 'on', 'both', 'chat', '/confirm <flag #id>', array['/confirm 1234']::text[], '{"en":"Confirm an anticheat flag by its number: the account is banned.","he":"אישור סימון של האנטי-צ׳יט לפי המספר שלו: החשבון מורחק.","es":"Confirmar una marca del anti-trampas por su número: la cuenta queda expulsada."}'::jsonb, null, null, false, 0, false, 'full', 1230),
  ('jail', '{}'::text[], null, 'moderation', 2, 'NOT_APPLICABLE', 'na', 'both', 'none', '/jail', '{}'::text[], '{"en":"Move a character into a jail.","he":"העברת דמות לכלא.","es":"Mover un personaje a una cárcel."}'::jsonb, '{"en":"There is no jail area. Use /ban <name> <minutes> <reason> or /mute.","he":"אין אזור כלא. אפשר ‎/ban <שם> <דקות> <סיבה> או ‎/mute.","es":"No hay zona de cárcel. Usa /ban <nombre> <minutos> <motivo> o /mute."}'::jsonb, null, false, 0, false, 'full', 1240),
  ('unjail', '{}'::text[], null, 'moderation', 2, 'NOT_APPLICABLE', 'na', 'both', 'none', '/unjail', '{}'::text[], '{"en":"Release a jailed character.","he":"שחרור דמות מהכלא.","es":"Liberar a un personaje encarcelado."}'::jsonb, '{"en":"There is no jail area. Use /ban <name> <minutes> <reason> or /mute.","he":"אין אזור כלא. אפשר ‎/ban <שם> <דקות> <סיבה> או ‎/mute.","es":"No hay zona de cárcel. Usa /ban <nombre> <minutos> <motivo> o /mute."}'::jsonb, null, false, 0, false, 'full', 1250),
  ('dc', '{}'::text[], null, 'moderation', 2, 'ADAPT', 'on', 'both', 'server', '/dc <name> [reason]', array['/dc Dolon stuck session']::text[], '{"en":"Take a player out of the online world for one minute (a one-minute ban: the game''s only server-side disconnect).","he":"הוצאת שחקן מהעולם המקוון לדקה (הרחקה של דקה: הניתוק היחיד שיש בצד השרת).","es":"Sacar a un jugador del mundo en línea un minuto (expulsión de un minuto: la única desconexión del servidor)."}'::jsonb, null, null, false, 2, true, 'full', 1260),
  ('dcall', '{}'::text[], null, 'moderation', 6, 'DISABLE', 'off', 'both', 'none', '/dcall', '{}'::text[], '{"en":"Disconnect every player.","he":"ניתוק כל השחקנים.","es":"Desconectar a todos los jugadores."}'::jsonb, '{"en":"Disabled: too dangerous for a live world.","he":"מנוטרל: מסוכן מדי לעולם חי.","es":"Desactivado: demasiado peligroso para un mundo en vivo."}'::jsonb, null, false, 0, false, 'full', 1270),
  ('hide', '{}'::text[], null, 'moderation', 1, 'DISABLE', 'off', 'both', 'none', '/hide', '{}'::text[], '{"en":"Hide your avatar from players.","he":"הסתרת הדמות שלך משחקנים.","es":"Ocultar tu avatar a los jugadores."}'::jsonb, '{"en":"Not built yet: hiding needs a change in the realtime layer that every player runs.","he":"עוד לא נבנה: הסתרה דורשת שינוי בשכבת הזמן-אמת שכל שחקן מריץ.","es":"Aún no construido: ocultarse requiere cambiar la capa en tiempo real que usa cada jugador."}'::jsonb, null, false, 0, false, 'full', 1280),
  ('unhide', '{}'::text[], null, 'moderation', 1, 'DISABLE', 'off', 'both', 'none', '/unhide', '{}'::text[], '{"en":"Show your avatar again.","he":"הצגת הדמות שלך שוב.","es":"Mostrar tu avatar de nuevo."}'::jsonb, '{"en":"Not built yet: hiding needs a change in the realtime layer that every player runs.","he":"עוד לא נבנה: הסתרה דורשת שינוי בשכבת הזמן-אמת שכל שחקן מריץ.","es":"Aún no construido: ocultarse requiere cambiar la capa en tiempo real que usa cada jugador."}'::jsonb, null, false, 0, false, 'full', 1290),
  ('mute', '{}'::text[], null, 'moderation', 2, 'IMPLEMENT', 'on', 'both', 'server', '/mute <name> <minutes> [reason]', array['/mute Dolon 30 spam']::text[], '{"en":"Mute a player''s chat and whispers for some minutes (1 to 10080).","he":"השתקת הצ׳אט והלחישות של שחקן למספר דקות (1 עד 10080).","es":"Silenciar el chat y los susurros de un jugador unos minutos (1 a 10080)."}'::jsonb, null, null, false, 2, true, 'full', 1300),
  ('unmute', '{}'::text[], null, 'moderation', 2, 'IMPLEMENT', 'on', 'both', 'server', '/unmute <name>', array['/unmute Dolon']::text[], '{"en":"End a player''s mute.","he":"סיום השתקה של שחקן.","es":"Terminar el silencio de un jugador."}'::jsonb, null, null, false, 2, true, 'full', 1310),
  ('mutemap', '{}'::text[], null, 'moderation', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/mutemap', '{}'::text[], '{"en":"Mute one map''s chat.","he":"השתקת הצ׳אט של מפה אחת.","es":"Silenciar el chat de un mapa."}'::jsonb, '{"en":"The chat is one global channel, not per map. Use /mute <name> <minutes>.","he":"הצ׳אט הוא ערוץ גלובלי אחד, לא לפי מפה. אפשר ‎/mute <שם> <דקות>.","es":"El chat es un solo canal global, no por mapa. Usa /mute <nombre> <minutos>."}'::jsonb, null, false, 0, false, 'full', 1320),
  ('monitor', '{}'::text[], null, 'moderation', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/monitor', '{}'::text[], '{"en":"Start monitoring a player.","he":"התחלת מעקב אחרי שחקן.","es":"Empezar a vigilar a un jugador."}'::jsonb, '{"en":"The anticheat already watches every player by itself. /flags shows what it found.","he":"האנטי-צ׳יט כבר עוקב אחרי כל שחקן בעצמו. ‎/flags מציג מה נמצא.","es":"El anti-trampas ya vigila a cada jugador por sí mismo. /flags muestra lo que encontró."}'::jsonb, null, false, 0, false, 'full', 1330),
  ('monitors', '{}'::text[], null, 'moderation', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/monitors', '{}'::text[], '{"en":"List monitoring jobs.","he":"רשימת מעקבים פעילים.","es":"Listar las vigilancias."}'::jsonb, '{"en":"The anticheat already watches every player by itself. /flags shows what it found.","he":"האנטי-צ׳יט כבר עוקב אחרי כל שחקן בעצמו. ‎/flags מציג מה נמצא.","es":"El anti-trampas ya vigila a cada jugador por sí mismo. /flags muestra lo que encontró."}'::jsonb, null, false, 0, false, 'full', 1340),
  ('getacc', '{}'::text[], null, 'moderation', 4, 'IMPLEMENT', 'on', 'both', 'server', '/getacc <name>', array['/getacc Dolon']::text[], '{"en":"A player''s status, nothing private: character, level, role, online, banned, muted.","he":"מצב של שחקן, בלי שום דבר פרטי: דמות, רמה, תפקיד, מחובר, מורחק, מושתק.","es":"El estado de un jugador, nada privado: personaje, nivel, rol, en línea, expulsado, silenciado."}'::jsonb, null, null, false, 1, true, 'full', 1350),
  ('setgmlevel', '{}'::text[], null, 'moderation', 6, 'DISABLE', 'off', 'both', 'none', '/setgmlevel', '{}'::text[], '{"en":"Change a character''s staff role.","he":"שינוי תפקיד הצוות של דמות.","es":"Cambiar el rol de staff de un personaje."}'::jsonb, '{"en":"Owner only: done in the database (SQL Editor), never from the chat.","he":"לבעלים בלבד: נעשה בבסיס הנתונים (SQL Editor), אף פעם לא מהצ׳אט.","es":"Solo el propietario: se hace en la base de datos (SQL Editor), nunca desde el chat."}'::jsonb, null, false, 0, false, 'full', 1360),
  ('commandstatus', '{}'::text[], null, 'dev', 5, 'IMPLEMENT', 'on', 'both', 'server', '/commandstatus', array['/commandstatus']::text[], '{"en":"The command system''s health: registry counts, environment, rate limits, the last day''s results, the audit chain.","he":"בריאות מערכת הפקודות: ספירות הרישום, סביבה, מגבלות קצב, תוצאות היממה האחרונה, שרשרת הביקורת.","es":"La salud del sistema: recuentos del registro, entorno, límites, resultados del último día, cadena de auditoría."}'::jsonb, null, null, false, 2, false, 'full', 1370),
  ('auditcommand', '{}'::text[], null, 'dev', 5, 'IMPLEMENT', 'on', 'both', 'server', '/auditcommand [count=10] [command]', array['/auditcommand', '/auditcommand 20 ban']::text[], '{"en":"The latest audited commands, redacted (names, never account ids or addresses).","he":"הפקודות האחרונות שנרשמו בביקורת, מצונזר (שמות, אף פעם לא מזהי חשבון או כתובות).","es":"Los últimos comandos auditados, censurados (nombres, nunca ids de cuenta ni direcciones)."}'::jsonb, null, null, false, 2, false, 'full', 1380),
  ('showsessions', '{}'::text[], null, 'dev', 5, 'ADAPT', 'on', 'both', 'server', '/showsessions', array['/showsessions']::text[], '{"en":"How many players are online now, per zone. Counts only.","he":"כמה שחקנים מחוברים עכשיו, לפי אזור. ספירות בלבד.","es":"Cuántos jugadores hay en línea ahora, por zona. Solo recuentos."}'::jsonb, null, null, false, 2, false, 'full', 1390),
  ('saveall', '{}'::text[], null, 'dev', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/saveall', '{}'::text[], '{"en":"Checkpoint every player.","he":"שמירת כל השחקנים.","es":"Guardar a todos los jugadores."}'::jsonb, '{"en":"The game has no long-running server process: the server is database functions, so there is nothing here to do this to.","he":"למשחק אין תהליך שרת רץ: השרת הוא פונקציות בבסיס הנתונים, ולכן אין כאן על מה להפעיל את זה.","es":"El juego no tiene un proceso de servidor permanente: el servidor son funciones de base de datos, así que no hay sobre qué aplicarlo."}'::jsonb, null, false, 0, false, 'full', 1400),
  ('shutdown', '{}'::text[], null, 'dev', 6, 'NOT_APPLICABLE', 'na', 'both', 'none', '/shutdown', '{}'::text[], '{"en":"Shut the server down.","he":"כיבוי השרת.","es":"Apagar el servidor."}'::jsonb, '{"en":"The game has no long-running server process: the server is database functions, so there is nothing here to do this to.","he":"למשחק אין תהליך שרת רץ: השרת הוא פונקציות בבסיס הנתונים, ולכן אין כאן על מה להפעיל את זה.","es":"El juego no tiene un proceso de servidor permanente: el servidor son funciones de base de datos, así que no hay sobre qué aplicarlo."}'::jsonb, null, false, 0, false, 'full', 1410),
  ('debug', '{}'::text[], null, 'dev', 5, 'DISABLE', 'off', 'both', 'none', '/debug', '{}'::text[], '{"en":"Diagnostic toggles.","he":"מתגי אבחון.","es":"Interruptores de diagnóstico."}'::jsonb, '{"en":"Planned, not built yet. Nothing runs.","he":"מתוכנן, עוד לא נבנה. שום דבר לא רץ.","es":"Previsto, aún no construido. No se ejecuta nada."}'::jsonb, null, false, 0, false, 'full', 1420),
  ('devtest', '{}'::text[], null, 'dev', 5, 'DISABLE', 'off', 'staging', 'none', '/devtest', '{}'::text[], '{"en":"Run a registered dev test.","he":"הרצת בדיקת פיתוח רשומה.","es":"Ejecutar una prueba de desarrollo."}'::jsonb, '{"en":"Staging only: never in production, and not built yet.","he":"לסביבת בדיקות בלבד: אף פעם לא בפרודקשן, ועוד לא נבנה.","es":"Solo en pruebas: nunca en producción, y aún no construido."}'::jsonb, null, false, 0, false, 'full', 1430),
  ('set', '{}'::text[], null, 'dev', 6, 'DISABLE', 'off', 'both', 'none', '/set', '{}'::text[], '{"en":"Set a runtime config key. Commands are switched on and off by the owner: select public.gm_command_set(...).","he":"קביעת מפתח הגדרה. פקודות נדלקות ונכבות על ידי הבעלים: select public.gm_command_set(...).","es":"Fijar una clave de configuración. El propietario activa y desactiva comandos: select public.gm_command_set(...)."}'::jsonb, '{"en":"Owner only: done in the database (SQL Editor), never from the chat.","he":"לבעלים בלבד: נעשה בבסיס הנתונים (SQL Editor), אף פעם לא מהצ׳אט.","es":"Solo el propietario: se hace en la base de datos (SQL Editor), nunca desde el chat."}'::jsonb, null, false, 0, false, 'full', 1440),
  ('showpackets', '{}'::text[], null, 'dev', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/showpackets', '{}'::text[], '{"en":"Packet metrics.","he":"מדדי חבילות.","es":"Métricas de paquetes."}'::jsonb, '{"en":"The game has no long-running server process: the server is database functions, so there is nothing here to do this to.","he":"למשחק אין תהליך שרת רץ: השרת הוא פונקציות בבסיס הנתונים, ולכן אין כאן על מה להפעיל את זה.","es":"El juego no tiene un proceso de servidor permanente: el servidor son funciones de base de datos, así que no hay sobre qué aplicarlo."}'::jsonb, null, false, 0, false, 'full', 1450),
  ('showmovelife', '{}'::text[], null, 'dev', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/showmovelife', '{}'::text[], '{"en":"Inspect server-side entity movement.","he":"בדיקת תנועת ישויות בצד השרת.","es":"Inspeccionar el movimiento de entidades en el servidor."}'::jsonb, '{"en":"The game has no long-running server process: the server is database functions, so there is nothing here to do this to.","he":"למשחק אין תהליך שרת רץ: השרת הוא פונקציות בבסיס הנתונים, ולכן אין כאן על מה להפעיל את זה.","es":"El juego no tiene un proceso de servidor permanente: el servidor son funciones de base de datos, así que no hay sobre qué aplicarlo."}'::jsonb, null, false, 0, false, 'full', 1460),
  ('iplist', '{}'::text[], null, 'dev', 6, 'DISABLE', 'off', 'both', 'none', '/iplist', '{}'::text[], '{"en":"List addresses.","he":"רשימת כתובות.","es":"Listar direcciones."}'::jsonb, '{"en":"Never: addresses are not shown in the game to anyone.","he":"אף פעם: כתובות לא מוצגות במשחק לאף אחד.","es":"Nunca: las direcciones no se muestran en el juego a nadie."}'::jsonb, null, false, 0, false, 'full', 1470),
  ('reloaddrops', '{}'::text[], null, 'dev', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/reloaddrops', '{}'::text[], '{"en":"Reload drop tables.","he":"טעינה מחדש של טבלאות שלל.","es":"Recargar las tablas de botín."}'::jsonb, '{"en":"That data ships with the game build; the server holds no copy to reload.","he":"המידע הזה מגיע עם גרסת המשחק; לשרת אין עותק לטעון מחדש.","es":"Esos datos van con la versión del juego; el servidor no tiene copia que recargar."}'::jsonb, null, false, 0, false, 'full', 1480),
  ('reloadshops', '{}'::text[], null, 'dev', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/reloadshops', '{}'::text[], '{"en":"Reload shops.","he":"טעינה מחדש של חנויות.","es":"Recargar las tiendas."}'::jsonb, '{"en":"That data ships with the game build; the server holds no copy to reload.","he":"המידע הזה מגיע עם גרסת המשחק; לשרת אין עותק לטעון מחדש.","es":"Esos datos van con la versión del juego; el servidor no tiene copia que recargar."}'::jsonb, null, false, 0, false, 'full', 1490),
  ('reloadportals', '{}'::text[], null, 'dev', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/reloadportals', '{}'::text[], '{"en":"Reload the portal graph.","he":"טעינה מחדש של גרף השערים.","es":"Recargar el grafo de portales."}'::jsonb, '{"en":"That data ships with the game build; the server holds no copy to reload.","he":"המידע הזה מגיע עם גרסת המשחק; לשרת אין עותק לטעון מחדש.","es":"Esos datos van con la versión del juego; el servidor no tiene copia que recargar."}'::jsonb, null, false, 0, false, 'full', 1500),
  ('clearquest', '{}'::text[], null, 'dev', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/clearquest', '{}'::text[], '{"en":"Legacy quest-data maintenance.","he":"תחזוקת נתוני משימות ישנה.","es":"Mantenimiento antiguo de datos de misiones."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1510),
  ('clearquestcache', '{}'::text[], null, 'dev', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/clearquestcache', '{}'::text[], '{"en":"Invalidate the quest cache.","he":"ביטול מטמון המשימות.","es":"Invalidar la caché de misiones."}'::jsonb, '{"en":"The game has no long-running server process: the server is database functions, so there is nothing here to do this to.","he":"למשחק אין תהליך שרת רץ: השרת הוא פונקציות בבסיס הנתונים, ולכן אין כאן על מה להפעיל את זה.","es":"El juego no tiene un proceso de servidor permanente: el servidor son funciones de base de datos, así que no hay sobre qué aplicarlo."}'::jsonb, null, false, 0, false, 'full', 1520),
  ('addchannel', '{}'::text[], null, 'dev', 6, 'NOT_APPLICABLE', 'na', 'both', 'none', '/addchannel', '{}'::text[], '{"en":"Add a channel.","he":"הוספת ערוץ.","es":"Añadir un canal."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1530),
  ('removechannel', '{}'::text[], null, 'dev', 6, 'NOT_APPLICABLE', 'na', 'both', 'none', '/removechannel', '{}'::text[], '{"en":"Remove a channel.","he":"הסרת ערוץ.","es":"Quitar un canal."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1540),
  ('addworld', '{}'::text[], null, 'dev', 6, 'NOT_APPLICABLE', 'na', 'both', 'none', '/addworld', '{}'::text[], '{"en":"Create a world.","he":"יצירת עולם.","es":"Crear un mundo."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1550),
  ('removeworld', '{}'::text[], null, 'dev', 6, 'NOT_APPLICABLE', 'na', 'both', 'none', '/removeworld', '{}'::text[], '{"en":"Delete a world.","he":"מחיקת עולם.","es":"Borrar un mundo."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 1560)
on conflict (name) do update set aliases = excluded.aliases, alias_of = excluded.alias_of, category = excluded.category, min_role = excluded.min_role,
  disposition = excluded.disposition, availability = excluded.availability, environment = excluded.environment, handler = excluded.handler, usage = excluded.usage,
  examples = excluded.examples, summary = excluded.summary, why = excluded.why, warn = excluded.warn, needs_confirm = excluded.needs_confirm,
  cooldown_s = excluded.cooldown_s, requires_target = excluded.requires_target, audit_level = excluded.audit_level, sort = excluded.sort, updated_at = now();
delete from private.gm_commands where name not in ('cmd', 'w', 'r', 'help', 'ignore', 'unignore', 'ignored', 'level', 'levelpro', 'job', 'setstat', 'maxstat', 'max', 'hpmp', 'maxhpmp', 'sp', 'ap', 'maxskill', 'skill', 'resetskill', 'buff', 'buffmap', 'debuff', 'heal', 'healperson', 'healmap', 'recharge', 'fame', 'face', 'hair', 'fly', 'angel', 'code', 'admin', 'item', 'drop', 'proitem', 'seteqstat', 'givedrachma', 'givems', 'givenx', 'givevp', 'giverp', 'gmshop', 'itemvac', 'forcevac', 'loot', 'setslot', 'clearslot', 'search', 'spawn', 'killall', 'kill', 'killmap', 'mobskill', 'checkdmg', 'bomb', 'zakum', 'horntail', 'pinkbean', 'pap', 'pianus', 'cake', 'warp', 'tp', 'warpto', 'warphere', 'warpmap', 'warparea', 'warpworld', 'whereami', 'pos', 'inmap', 'mapplayers', 'openportal', 'closeportal', 'reloadmap', 'cleardrops', 'music', 'night', 'specialevent', 'eventstatus', 'startevent', 'endevent', 'startmapevent', 'stopmapevent', 'reloadevents', 'eventcancel', 'eventforceend', 'timer', 'timermap', 'timerall', 'notice', 'servermessage', 'npc', 'playernpc', 'playernpcremove', 'pnpc', 'pnpcremove', 'pmob', 'pmobremove', 'spawnwave', 'bossphase', 'testloot', 'testpq', 'arenareset', 'startquest', 'completequest', 'resetquest', 'exprate', 'mesorate', 'droprate', 'bossdroprate', 'questrate', 'travelrate', 'fishrate', 'togglecoupon', 'supplyratecoupon', 'ban', 'unban', 'bans', 'flags', 'confirm', 'jail', 'unjail', 'dc', 'dcall', 'hide', 'unhide', 'mute', 'unmute', 'mutemap', 'monitor', 'monitors', 'getacc', 'setgmlevel', 'commandstatus', 'auditcommand', 'showsessions', 'saveall', 'shutdown', 'debug', 'devtest', 'set', 'showpackets', 'showmovelife', 'iplist', 'reloaddrops', 'reloadshops', 'reloadportals', 'clearquest', 'clearquestcache', 'addchannel', 'removechannel', 'addworld', 'removeworld');
-- gm_registry:end
