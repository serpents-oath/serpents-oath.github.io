-- BETA ONLINE: the realtime layer (Phase H) meets the social features (party, guild, friends).
--   * party:<party_id> channels: only the party's current members may join, hear and speak there (signed broadcasts:
--     the kills shared for EXP, "refresh"). Realtime asks these policies when a member joins the channel.
--   * rt_nudge(p_to): "look at your invites again", sent by the server to that player's own player:<id> channel. A
--     player:<id> channel is written only by the server (so a whisper can never be faked); this is how one player tells
--     another that something changed for them (an invite sent, a kick, a new rank).
--   * rt_guilds(p_ids): each character's standing guild, its name and emblem, for the line over their head. The server's
--     word, never a player's own message, so no one can show another guild's name or emblem.
-- Needs 20261027140000_phase_h_realtime.sql (rt_active) and 20261029120000_social.sql (parties, guilds) before it.
-- Like Phase H: Realtime > Settings > "Allow public access" must be OFF (private channels only).

-- ---------------------------------------------------------------------------------------------------------------------
-- am I (any character of this account) a member now of the party this channel topic names? A policy on
-- realtime.messages runs as the player, who may not read party_members (only the social functions do): so it asks this.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.rt_in_party(p_topic text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.party_members m join public.characters c on c.id = m.character_id
    where c.account_id = auth.uid() and m.left_at is null and 'party:' || m.party_id::text = p_topic)
$$;
revoke all on function public.rt_in_party(text) from public, anon;
grant execute on function public.rt_in_party(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- who may join a party's channel: a member now (any of the account's characters that is in it)
-- (A database without Realtime has no realtime.messages: then nothing is made here and a notice says so.)
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare p record;
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'realtime + social: realtime.messages is not there (Realtime not running): the party channel policies are left for later';
    return;
  end if;
  for p in select * from (values
    ('so_rt_party_read',  'select'),
    ('so_rt_party_write', 'insert')
  ) as v (name, cmd) loop
    if not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = p.name) then
      execute format('create policy %I on realtime.messages for %s to authenticated %s (%s)', p.name, p.cmd,
        case p.cmd when 'insert' then 'with check' else 'using' end,
        $q$ realtime.messages.extension = 'broadcast' and (select realtime.topic()) ~ '^party:[0-9a-f-]{36}$'
            and (select public.rt_in_party((select realtime.topic()))) $q$);
    else
      execute format('alter policy %I on realtime.messages to authenticated %s (%s)', p.name,
        case p.cmd when 'insert' then 'with check' else 'using' end,
        $q$ realtime.messages.extension = 'broadcast' and (select realtime.topic()) ~ '^party:[0-9a-f-]{36}$'
            and (select public.rt_in_party((select realtime.topic()))) $q$);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- a nudge to another player: from the character I play now (the last rt_hello), to any character that exists
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.rt_nudge(p_to uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select a.character_id into me from private.rt_active a where a.account_id = auth.uid();
  if me is null then raise exception 'NOT_IN_WORLD' using errcode = 'P0001'; end if;
  if p_to is null or not exists (select 1 from public.characters where id = p_to) then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  perform realtime.send(jsonb_build_object('type', 'social', 'from', me), 'social', 'player:' || p_to::text, true);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- the standing guild of each character (at most 64 at a time): name, emblem (a base64 PNG) and its version
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.rt_guilds(p_ids uuid[]) returns table (character_id uuid, guild_id uuid, guild_name text, emblem text, emblem_v int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_ids is null or cardinality(p_ids) > 64 then raise exception 'TOO_MANY' using errcode = 'P0001'; end if;
  return query
    select m.character_id, g.id, g.name, g.emblem_png, g.emblem_v
    from public.guild_members m join public.guilds g on g.id = m.guild_id
    where m.character_id = any (p_ids) and m.left_at is null and g.disbanded_at is null;
end $$;

revoke all on function public.rt_nudge(uuid), public.rt_guilds(uuid[]) from public, anon;
grant execute on function public.rt_nudge(uuid), public.rt_guilds(uuid[]) to authenticated;
