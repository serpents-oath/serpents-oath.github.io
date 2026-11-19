-- The Serpent's Oath, BETA ONLINE, Phase H: presence, positions, chat and whisper over Supabase Realtime.
-- Runs after Phase B (profiles, characters, private.online_config). Every statement can run again safely.
--
-- What it holds (js/online/realtime.js is the client):
--   * who may join which Realtime channel: row level security on realtime.messages (Realtime asks these policies when a
--     player joins a private channel, and again for every message a player sends on one):
--       world                presence + broadcast: read by any signed-in player; presence written by any signed-in player
--       zone:<id>            broadcast (positions, a few a second): read and written by any signed-in player
--       chat:global          broadcast: read only. Only chat_send() below writes it, through realtime.send()
--       chat:zone:<id>       the same, for a zone's own chat
--       player:<character>   broadcast: read only by the account that owns that character (whispers, later invites)
--     A client can never write chat: or player: topics itself, so no one can speak under another character's name.
--     Players are only `authenticated`: anon (signed out) has no policy at all, so it can join nothing.
--     DASHBOARD: Realtime > Settings > "Allow public access" must be OFF (private channels only), or a public channel of the
--     same name would bypass these policies.
--   * a signing key per character in the world (rt_hello): the client makes an ECDSA P-256 key pair when it connects and
--     registers the public half here, for its own character only. Every presence and position message it sends is signed
--     with the private half; other players check the signature against the key rt_who() gives for that character. So a
--     position or a presence can only be sent in a character's name by the session that owns it, and the name, level and
--     look shown over a character always come from this database, never from another player's message.
--   * chat_send(channel, text) and whisper(to_name, text): length, a per-account rate limit, mutes (private.chat_mutes,
--     for the GM phase), then realtime.send() with the speaker's name taken from public.characters.

-- ---------------------------------------------------------------------------------------------------------------------
-- tables (private: not exposed by the API)
-- ---------------------------------------------------------------------------------------------------------------------
-- the public key a character signs its realtime messages with (the latest session's; one row per character, replaced)
create table if not exists private.rt_keys (
  character_id uuid primary key,
  account_id   uuid not null,
  pubkey       text not null,           -- base64url of the raw P-256 public point (65 bytes -> 87 characters)
  at           timestamptz not null default now()
);
-- which character an account is playing now (the last rt_hello): chat_send and whisper speak as it
create table if not exists private.rt_active (
  account_id   uuid primary key,
  character_id uuid not null,
  at           timestamptz not null default now()
);
-- the chat rate limit: two windows per account, counted in place (no log that grows)
create table if not exists private.chat_rate (
  account_id uuid primary key,
  burst_at   timestamptz not null default now(),
  burst_n    int not null default 0,
  min_at     timestamptz not null default now(),
  min_n      int not null default 0
);
-- mutes (Phase K's GM command sets them; lifting one moves `until` into the past)
create table if not exists private.chat_mutes (
  account_id uuid primary key,
  until      timestamptz not null,
  reason     text,
  set_by     uuid,
  set_at     timestamptz not null default now()
);
revoke all on private.rt_keys, private.rt_active, private.chat_rate, private.chat_mutes from public, anon, authenticated;

-- the chat's numbers, tunable without a code change: longest message, burst (n in s seconds), per minute
insert into private.online_config (key, value)
values ('chat', '{"max_len": 200, "burst": 5, "burst_s": 8, "per_min": 20}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------------------------------------------------
-- the character this account plays now, or NOT_IN_WORLD
create or replace function private.rt_speaker(p_uid uuid) returns public.characters
language plpgsql stable security definer set search_path = ''
as $$
declare c public.characters;
begin
  if p_uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select ch.* into c from private.rt_active a join public.characters ch on ch.id = a.character_id and ch.account_id = a.account_id
   where a.account_id = p_uid;
  if not found then raise exception 'NOT_IN_WORLD' using errcode = 'P0001'; end if;
  return c;
end $$;
revoke all on function private.rt_speaker(uuid) from public, anon, authenticated;

-- a chat text made safe and checked: control characters and the bidi overrides that could disguise a line are taken out,
-- the ends trimmed, 1..max_len characters, else CHAT_LENGTH
create or replace function private.chat_text(p_text text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare t text; mx int := coalesce((select (value ->> 'max_len')::int from private.online_config where key = 'chat'), 200);
begin
  t := btrim(regexp_replace(normalize(coalesce(p_text, ''), NFC), '[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩﻿]', '', 'g'));
  if char_length(t) < 1 or char_length(t) > mx then raise exception 'CHAT_LENGTH' using errcode = 'P0001'; end if;
  return t;
end $$;
revoke all on function private.chat_text(text) from public, anon, authenticated;

-- one message's worth of the account's rate limit (MUTED / CHAT_RATE when it may not speak now)
create or replace function private.chat_take(p_uid uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare r private.chat_rate; cfg jsonb := coalesce((select value from private.online_config where key = 'chat'), '{}'::jsonb);
  burst int := coalesce((cfg ->> 'burst')::int, 5); burst_s int := coalesce((cfg ->> 'burst_s')::int, 8); per_min int := coalesce((cfg ->> 'per_min')::int, 20);
begin
  if exists (select 1 from private.chat_mutes where account_id = p_uid and until > now()) then
    raise exception 'MUTED' using errcode = 'P0001';
  end if;
  insert into private.chat_rate (account_id) values (p_uid) on conflict (account_id) do nothing;
  select * into r from private.chat_rate where account_id = p_uid for update;
  if r.burst_at < now() - make_interval(secs => burst_s) then r.burst_at := now(); r.burst_n := 0; end if;
  if r.min_at < now() - interval '60 seconds' then r.min_at := now(); r.min_n := 0; end if;
  if r.burst_n >= burst or r.min_n >= per_min then raise exception 'CHAT_RATE' using errcode = 'P0001'; end if;
  update private.chat_rate set burst_at = r.burst_at, burst_n = r.burst_n + 1, min_at = r.min_at, min_n = r.min_n + 1
   where account_id = p_uid;
end $$;
revoke all on function private.chat_take(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- the API (signed-in players)
-- ---------------------------------------------------------------------------------------------------------------------
-- entering the world with one of my characters: registers the session's public key, makes it the one I speak as.
-- Returns what the client shows for itself (the server's name, level and look) and the server's clock.
create or replace function public.rt_hello(p_character uuid, p_key text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_character and account_id = uid;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{86,88}$' then raise exception 'KEY_INVALID' using errcode = 'P0001'; end if;
  insert into private.rt_keys (character_id, account_id, pubkey, at) values (c.id, uid, p_key, now())
    on conflict (character_id) do update set account_id = excluded.account_id, pubkey = excluded.pubkey, at = excluded.at;
  insert into private.rt_active (account_id, character_id, at) values (uid, c.id, now())
    on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at;
  return jsonb_build_object('character_id', c.id, 'name', c.name, 'level', c.level, 'appearance', c.appearance,
    'now', (extract(epoch from now()) * 1000)::bigint);
end $$;

-- who these characters are (for the names over their heads) and the key each signs with now. Only characters that
-- entered the world in the last day come back. Up to 64 at a time.
-- 20261117120000_who_jobs.sql gives rt_who more columns; drop it first so pasting setup.sql again over a newer database works
drop function if exists public.rt_who(uuid[]);
create or replace function public.rt_who(p_ids uuid[]) returns table (character_id uuid, name text, level int, appearance jsonb, pubkey text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_ids is null or cardinality(p_ids) > 64 then raise exception 'TOO_MANY' using errcode = 'P0001'; end if;
  return query
    select c.id, c.name, c.level, c.appearance, k.pubkey
      from public.characters c join private.rt_keys k on k.character_id = c.id
     where c.id = any (p_ids) and k.at > now() - interval '1 day';
end $$;

-- chat: 'global' or 'zone:<id>'. The speaker is the account's character in the world (rt_hello), by its server name.
create or replace function public.chat_send(p_channel text, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters; t text; msg jsonb;
begin
  c := private.rt_speaker(uid);
  if p_channel is null or p_channel !~ '^(global|zone:[a-z0-9._-]{1,48})$' then raise exception 'CHANNEL_INVALID' using errcode = 'P0001'; end if;
  t := private.chat_text(p_text);
  perform private.chat_take(uid);
  msg := jsonb_build_object('id', gen_random_uuid(), 'c', c.id, 'n', c.name, 'text', t, 'ch', p_channel,
    'at', (extract(epoch from now()) * 1000)::bigint);
  perform realtime.send(msg, 'msg', 'chat:' || p_channel, true);
  return msg;
end $$;

-- a whisper to one character by name, on its own player: topic (only its owner can read that topic)
create or replace function public.whisper(p_to_name text, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters; tgt public.characters; t text; msg jsonb;
begin
  c := private.rt_speaker(uid);
  select * into tgt from public.characters where name_norm = public.norm_name(p_to_name);
  if not found then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  if tgt.id = c.id then raise exception 'WHISPER_SELF' using errcode = 'P0001'; end if;
  t := private.chat_text(p_text);
  perform private.chat_take(uid);
  msg := jsonb_build_object('id', gen_random_uuid(), 'c', c.id, 'n', c.name, 'to', tgt.id, 'to_n', tgt.name, 'text', t,
    'at', (extract(epoch from now()) * 1000)::bigint);
  perform realtime.send(msg, 'whisper', 'player:' || tgt.id::text, true);
  return msg;
end $$;

revoke all on function public.rt_hello(uuid, text), public.rt_who(uuid[]), public.chat_send(text, text), public.whisper(text, text) from public, anon;
grant execute on function public.rt_hello(uuid, text), public.rt_who(uuid[]), public.chat_send(text, text), public.whisper(text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- who may join which channel (row level security on realtime.messages; Realtime's own table, made by Realtime itself)
-- Made once, then always brought to the definition below (a policy cannot be made "if not exists", but it can be altered).
-- ---------------------------------------------------------------------------------------------------------------------
-- (A database without Realtime, e.g. the test stack started without it, has no realtime.messages: then nothing is made
-- here and a notice says so. Supabase itself always has it.)
do $$
declare p record;
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'phase H: realtime.messages is not there (Realtime not running): the channel policies are left for later';
    return;
  end if;
  for p in select * from (values
    ('so_rt_world_read',  'select', $q$ realtime.messages.extension in ('presence', 'broadcast') and (select realtime.topic()) = 'world' $q$),
    ('so_rt_world_write', 'insert', $q$ realtime.messages.extension = 'presence' and (select realtime.topic()) = 'world' $q$),
    ('so_rt_zone_read',   'select', $q$ realtime.messages.extension = 'broadcast' and (select realtime.topic()) ~ '^zone:[a-z0-9._-]{1,48}$' $q$),
    ('so_rt_zone_write',  'insert', $q$ realtime.messages.extension = 'broadcast' and (select realtime.topic()) ~ '^zone:[a-z0-9._-]{1,48}$' $q$),
    ('so_rt_chat_read',   'select', $q$ realtime.messages.extension = 'broadcast' and (select realtime.topic()) ~ '^chat:(global|zone:[a-z0-9._-]{1,48})$' $q$),
    ('so_rt_player_read', 'select', $q$ realtime.messages.extension = 'broadcast' and (select realtime.topic()) like 'player:%'
        and exists (select 1 from public.characters c where c.account_id = (select auth.uid()) and 'player:' || c.id::text = (select realtime.topic())) $q$)
  ) as v (name, cmd, expr) loop
    if not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = p.name) then
      execute format('create policy %I on realtime.messages for %s to authenticated %s (%s)', p.name, p.cmd,
        case p.cmd when 'insert' then 'with check' else 'using' end, p.expr);
    else
      execute format('alter policy %I on realtime.messages to authenticated %s (%s)', p.name,
        case p.cmd when 'insert' then 'with check' else 'using' end, p.expr);
    end if;
  end loop;
end $$;
