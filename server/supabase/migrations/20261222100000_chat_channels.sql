-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: party, guild and friends chat through the server (Roy 19.11: the chat's channel picker,
-- ALL / PARTY / GUILD / FRIENDS / WHISPER, js/online/chat.js).
-- Needs (before it): 20261027140000_phase_h_realtime.sql (rt_speaker, chat_take, chat_mutes, the player:<id> channels),
-- 20261029120000_social.sql (parties, guilds, friends, is_online), 20261112120000_chat_filter.sql (chat_text masks,
-- chat_mask). Safe to run again: one "create or replace function", a revoke and a grant. No table, no row, no policy changes.
--
-- chat_group(p_kind, p_text): one line to my party, my guild or my friends, with exactly the checks of the global chat
-- (chat_send): the speaker is the character this account plays now (rt_speaker: NOT_IN_WORLD), the text is cleaned, length
-- checked and masked (chat_text: CHAT_LENGTH), mutes and the account's rate limit apply (chat_take: MUTED, CHAT_RATE; one
-- line is one message of the limit, however many read it). The speaker's party / guild is the server's, never the caller's.
-- Who reads it:
--   party    every other current member of my party (party_members.left_at is null, the party not disbanded)
--   guild    every other current member of my guild who is online now (is_online: seen within social.online_s)
--   friends  every friend of mine who is online now, where both sides still hold the friendship (friends.removed_at null)
-- The line goes to each reader's own player:<id> channel (event 'gchat'), which only that player's account may join and
-- only the server writes (phase H): so a line can never be faked or read by anyone outside the group, and no new channel
-- or policy is needed. Payload: { id, c (my character), n (my name, masked), ch ('party' | 'guild' | 'friends'), text, at }.
-- Answer: the same object plus `to` (how many it went to). Errors (P0001): KIND_INVALID, NOT_IN_PARTY, NOT_IN_GUILD,
-- NO_ONE_ONLINE (nobody to read it: nothing is sent and no rate-limit message is spent), and those of chat_send.
-- (Spontaneous translation, chat_translate, is not offered on these lines: a line here has many topics.)
-- =====================================================================================================================

create or replace function public.chat_group(p_kind text, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters; t text; msg jsonb; grp uuid; ids uuid[]; r uuid;
begin
  c := private.rt_speaker(uid);
  if p_kind is null or p_kind not in ('party', 'guild', 'friends') then raise exception 'KIND_INVALID' using errcode = 'P0001'; end if;
  t := private.chat_text(p_text);
  if p_kind = 'party' then
    select m.party_id into grp from public.party_members m join public.parties p on p.id = m.party_id
     where m.character_id = c.id and m.left_at is null and p.disbanded_at is null;
    if grp is null then raise exception 'NOT_IN_PARTY' using errcode = 'P0001'; end if;
    select coalesce(array_agg(m.character_id), '{}') into ids from public.party_members m
     where m.party_id = grp and m.left_at is null and m.character_id <> c.id
       and exists (select 1 from public.characters x where x.id = m.character_id);
  elsif p_kind = 'guild' then
    select m.guild_id into grp from public.guild_members m join public.guilds g on g.id = m.guild_id
     where m.character_id = c.id and m.left_at is null and g.disbanded_at is null;
    if grp is null then raise exception 'NOT_IN_GUILD' using errcode = 'P0001'; end if;
    select coalesce(array_agg(m.character_id), '{}') into ids from public.guild_members m
     where m.guild_id = grp and m.left_at is null and m.character_id <> c.id and private.is_online(m.character_id)
       and exists (select 1 from public.characters x where x.id = m.character_id);
  else
    select coalesce(array_agg(f.friend_id), '{}') into ids from public.friends f
     where f.character_id = c.id and f.removed_at is null and f.friend_id <> c.id and private.is_online(f.friend_id)
       and exists (select 1 from public.friends b where b.character_id = f.friend_id and b.friend_id = c.id and b.removed_at is null)
       and exists (select 1 from public.characters x where x.id = f.friend_id);
  end if;
  if cardinality(ids) = 0 then raise exception 'NO_ONE_ONLINE' using errcode = 'P0001'; end if;
  perform private.chat_take(uid);
  msg := jsonb_build_object('id', gen_random_uuid(), 'c', c.id, 'n', private.chat_mask(c.name), 'ch', p_kind, 'text', t,
    'at', (extract(epoch from now()) * 1000)::bigint);
  foreach r in array ids loop
    perform realtime.send(msg, 'gchat', 'player:' || r::text, true);
  end loop;
  return msg || jsonb_build_object('to', cardinality(ids));
end $$;
revoke all on function public.chat_group(text, text) from public, anon;
grant execute on function public.chat_group(text, text) to authenticated;
