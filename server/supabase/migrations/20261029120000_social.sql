-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE, Phase I: friends, parties and guilds (Roy 26.10 22:51).
-- Runs after the Phase B migration (it uses norm_name, character_name_problem, characters, private.online_config).
-- Safe to run again, and written for the live project's connector: only "create ... if not exists", "create or
-- replace", guarded "create policy", grants and revokes. Nothing here takes a row away: leaving, kicking, disbanding
-- and unfriending are soft flags (left_at, disbanded_at, removed_at, answered_at), so every row stays as history.
--
-- Security model:
--   * Row level security is on for every table here, anon and authenticated hold no grant on them, and a restrictive
--     policy refuses them anyway. Nobody reads or changes a group through the REST API's tables.
--   * Everything goes through the SECURITY DEFINER functions below. Each takes the caller's character (p_char) and
--     first checks that it belongs to the signed-in account (auth.uid()); then the game's rule (only the leader
--     kicks, at most 8 in a party, the guild fee, ...). Other players are named by their character NAME, as Roy asked.
--   * What a player can see of others: their own party's and guild's members (name, level, rank, online), their own
--     friends, the invites sent to them, and any active guild's public face (name and emblem, for the name over a head).
--   * The guild fee is taken from characters.drachma on the server, under a row lock, once per guild made.
--   * Character ids are kept without a foreign key (as Phase C/D's character_skills): a removed character's rows reach
--     no one, because every function reads members through public.characters and heals a group whose leader is gone.
-- Error codes (P0001, the message is the code): NOT_SIGNED_IN, NOT_FOUND (p_char is not yours), NO_SUCH_NAME, SELF,
-- NOT_LEADER, NOT_ALLOWED, NOT_IN_PARTY, NOT_IN_GUILD, NOT_A_MEMBER, ALREADY_MEMBER, ALREADY_IN_PARTY, TARGET_IN_PARTY,
-- ALREADY_IN_GUILD, TARGET_IN_GUILD, PARTY_FULL, GUILD_FULL, INVITE_GONE, TOO_MANY_INVITES, ALREADY_FRIENDS,
-- NOT_FRIENDS, FRIENDS_FULL, GUILD_NAME_INVALID:<rule>, GUILD_NAME_TAKEN, NOT_ENOUGH_DRACHMA, EMBLEM_INVALID,
-- EMBLEM_TOO_LARGE, LEADER_MUST_TRANSFER, RANK_INVALID.
-- =====================================================================================================================

create schema if not exists private;

-- ---------------------------------------------------------------------------------------------------------------------
-- The rules' numbers (js/online/social/rules.js holds the client's copy; the social test checks they agree).
--   party_max      members of a party (Roy: up to eight)
--   guild_fee      drachmas the guild master asks to found a guild: about an hour of hunting at level 5 and two of
--                  Elaia's swords, so a new player can found one in the first evenings (symbolic, Roy 26.10)
--   guild_max      members of a guild
--   friends_max    friends a character keeps
--   invites_max    invites a character may have waiting at once (spam guard)
--   invite_min     how long an invite waits, by kind, in minutes (a party's is short: it is for the people around you)
--   online_s       seen this recently (social_state, called every ~20 s while playing) = online
-- ---------------------------------------------------------------------------------------------------------------------
insert into private.online_config (key, value) values ('social', '{
  "party_max": 8, "guild_fee": 500, "guild_max": 100, "friends_max": 100, "invites_max": 20,
  "invite_min": {"party": 5, "guild": 10080, "friend": 10080}, "online_s": 90
}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

create or replace function private.social_cfg() returns jsonb
language sql stable security definer set search_path = ''
as $$ select value from private.online_config where key = 'social' $$;
revoke all on function private.social_cfg() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------------------------------
-- when each character last asked for its social state (online = seen within online_s), and in which zone
create table if not exists public.social_presence (
  character_id uuid primary key,
  seen_at      timestamptz not null default now(),
  zone         text check (zone is null or char_length(zone) <= 40)
);

-- friendship, both ways (a request accepted writes a row for each side); removed_at: unfriended
create table if not exists public.friends (
  character_id uuid not null,
  friend_id    uuid not null,
  created_at   timestamptz not null default now(),
  removed_at   timestamptz,
  primary key (character_id, friend_id),
  check (character_id <> friend_id)
);

-- a party: up to party_max characters, one leader; disbanded_at when it ends (fewer than two left, or the leader ends it)
create table if not exists public.parties (
  id           uuid primary key default gen_random_uuid(),
  leader_id    uuid not null,
  created_at   timestamptz not null default now(),
  disbanded_at timestamptz
);
create table if not exists public.party_members (
  party_id     uuid not null references public.parties (id),
  character_id uuid not null,
  joined_at    timestamptz not null default clock_timestamp(),
  left_at      timestamptz,
  left_how     text check (left_how in ('left', 'kicked', 'disbanded', 'gone')),
  primary key (party_id, character_id, joined_at)
);
create unique index if not exists party_members_one_active on public.party_members (character_id) where left_at is null;
create index if not exists party_members_active on public.party_members (party_id) where left_at is null;

-- a guild: a name (the character-name rules, unique among the guilds that stand), a leader, an emblem the founder drew
-- (a small PNG, checked like the portraits), and members with ranks
create table if not exists public.guilds (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  name_norm    text not null,
  leader_id    uuid not null,
  emblem_png   text check (emblem_png is null or octet_length(emblem_png) <= 41000),
  emblem_v     int not null default 0,
  fee_paid     bigint not null default 0,
  created_at   timestamptz not null default now(),
  disbanded_at timestamptz
);
create unique index if not exists guilds_name_standing on public.guilds (name_norm) where disbanded_at is null;
create table if not exists public.guild_members (
  guild_id     uuid not null references public.guilds (id),
  character_id uuid not null,
  rank         text not null default 'member' check (rank in ('leader', 'officer', 'member')),
  joined_at    timestamptz not null default clock_timestamp(),
  left_at      timestamptz,
  left_how     text check (left_how in ('left', 'kicked', 'disbanded', 'gone')),
  primary key (guild_id, character_id, joined_at)
);
create unique index if not exists guild_members_one_active on public.guild_members (character_id) where left_at is null;
create index if not exists guild_members_active on public.guild_members (guild_id) where left_at is null;

-- invites: to a party, to a guild, or a friend request. ref_id: the party or guild (null for a friend request, and
-- for a party invite sent by someone not yet in a party: the party is formed when it is accepted)
create table if not exists public.social_invites (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('party', 'guild', 'friend')),
  from_id     uuid not null,
  to_id       uuid not null,
  ref_id      uuid,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  answered_at timestamptz,
  answer      text check (answer in ('accepted', 'declined', 'cancelled', 'expired', 'superseded')),
  check (from_id <> to_id)
);
create unique index if not exists social_invites_one_pending on public.social_invites (kind, from_id, to_id) where answered_at is null;
create index if not exists social_invites_to on public.social_invites (to_id) where answered_at is null;

-- what happened (guild founded and its fee, disbands, ...), for Roy and for support; the API never sees it
create table if not exists private.social_log (
  id           bigserial primary key,
  character_id uuid,
  action       text not null,
  detail       jsonb not null default '{}'::jsonb,
  at           timestamptz not null default now()
);

-- no API access to any of them: no grants, and a restrictive policy as a second lock
do $$
declare t text;
begin
  foreach t in array array['social_presence', 'friends', 'parties', 'party_members', 'guilds', 'guild_members', 'social_invites'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_no_api_access') then
      execute format('create policy %I on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', t || '_no_api_access', t);
    end if;
  end loop;
end $$;
alter table private.social_log enable row level security;
revoke all on private.social_log from public, anon, authenticated;
revoke all on sequence private.social_log_id_seq from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Helpers (private: the API cannot call them)
-- ---------------------------------------------------------------------------------------------------------------------
-- the caller's character, checked: it must be the signed-in account's own
create or replace function private.my_char(p_char uuid) returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_char is null or not exists (select 1 from public.characters where id = p_char and account_id = auth.uid()) then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  return p_char;
end $$;

-- a character by its name (any case); NO_SUCH_NAME when there is none (says nothing else about anyone)
create or replace function private.char_named(p_name text) returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare v uuid;
begin
  if p_name is null or char_length(p_name) > 40 then raise exception 'NO_SUCH_NAME' using errcode = 'P0001'; end if;
  select id into v from public.characters where name_norm = public.norm_name(btrim(p_name));
  if v is null then raise exception 'NO_SUCH_NAME' using errcode = 'P0001'; end if;
  return v;
end $$;

create or replace function private.party_of(p_char uuid) returns uuid
language sql stable security definer set search_path = ''
as $$ select m.party_id from public.party_members m join public.parties p on p.id = m.party_id
      where m.character_id = p_char and m.left_at is null and p.disbanded_at is null limit 1 $$;
create or replace function private.guild_of(p_char uuid) returns uuid
language sql stable security definer set search_path = ''
as $$ select m.guild_id from public.guild_members m join public.guilds g on g.id = m.guild_id
      where m.character_id = p_char and m.left_at is null and g.disbanded_at is null limit 1 $$;
create or replace function private.guild_rank(p_char uuid) returns text
language sql stable security definer set search_path = ''
as $$ select m.rank from public.guild_members m join public.guilds g on g.id = m.guild_id
      where m.character_id = p_char and m.left_at is null and g.disbanded_at is null limit 1 $$;

-- end a party: everyone still in it leaves as 'disbanded'
create or replace function private.party_end(p_party uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.party_members set left_at = now(), left_how = 'disbanded' where party_id = p_party and left_at is null;
  update public.parties set disbanded_at = now() where id = p_party and disbanded_at is null;
  update public.social_invites set answered_at = now(), answer = 'cancelled' where kind = 'party' and ref_id = p_party and answered_at is null;
end $$;

-- a party after someone went: members whose character is gone are let go; with fewer than two left it ends; a party
-- whose leader is no longer in it gets the longest-standing member as its leader
create or replace function private.party_heal(p_party uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare n int; lead uuid; nxt uuid;
begin
  if p_party is null then return; end if;
  update public.party_members m set left_at = now(), left_how = 'gone'
    where m.party_id = p_party and m.left_at is null and not exists (select 1 from public.characters c where c.id = m.character_id);
  select count(*) into n from public.party_members where party_id = p_party and left_at is null;
  if n < 2 then perform private.party_end(p_party); return; end if;
  select leader_id into lead from public.parties where id = p_party;
  if not exists (select 1 from public.party_members where party_id = p_party and character_id = lead and left_at is null) then
    select character_id into nxt from public.party_members where party_id = p_party and left_at is null order by joined_at limit 1;
    update public.parties set leader_id = nxt where id = p_party;
  end if;
end $$;

create or replace function private.guild_end(p_guild uuid, p_by uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update public.guild_members set left_at = now(), left_how = 'disbanded' where guild_id = p_guild and left_at is null;
  update public.guilds set disbanded_at = now() where id = p_guild and disbanded_at is null;
  update public.social_invites set answered_at = now(), answer = 'cancelled' where kind = 'guild' and ref_id = p_guild and answered_at is null;
  insert into private.social_log (character_id, action, detail) values (p_by, 'guild_disband', jsonb_build_object('guild', p_guild));
end $$;

-- a guild after someone went: gone characters let go; with nobody left it ends; with no leader, the longest-standing
-- officer (else member) leads
create or replace function private.guild_heal(p_guild uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare n int; lead uuid; nxt uuid;
begin
  if p_guild is null then return; end if;
  update public.guild_members m set left_at = now(), left_how = 'gone'
    where m.guild_id = p_guild and m.left_at is null and not exists (select 1 from public.characters c where c.id = m.character_id);
  select count(*) into n from public.guild_members where guild_id = p_guild and left_at is null;
  if n = 0 then perform private.guild_end(p_guild, null); return; end if;
  select leader_id into lead from public.guilds where id = p_guild;
  if not exists (select 1 from public.guild_members where guild_id = p_guild and character_id = lead and left_at is null) then
    select character_id into nxt from public.guild_members where guild_id = p_guild and left_at is null
      order by (rank = 'officer') desc, joined_at limit 1;
    update public.guilds set leader_id = nxt where id = p_guild;
    update public.guild_members set rank = 'leader' where guild_id = p_guild and character_id = nxt and left_at is null;
  end if;
end $$;

-- invites past their time are closed as 'expired'
create or replace function private.invites_expire() returns void
language sql volatile security definer set search_path = ''
as $$ update public.social_invites set answered_at = now(), answer = 'expired' where answered_at is null and expires_at < now() $$;

-- make (or refresh) the one waiting invite of this kind from -> to
create or replace function private.invite_put(p_kind text, p_from uuid, p_to uuid, p_ref uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare cfg jsonb := private.social_cfg(); v uuid; waiting int;
begin
  perform private.invites_expire();
  select id into v from public.social_invites where kind = p_kind and from_id = p_from and to_id = p_to and answered_at is null;
  if v is not null then
    update public.social_invites set ref_id = p_ref, created_at = now(),
      expires_at = now() + make_interval(mins => (cfg #>> array['invite_min', p_kind])::int) where id = v;
    return v;
  end if;
  select count(*) into waiting from public.social_invites where from_id = p_from and answered_at is null;
  if waiting >= (cfg ->> 'invites_max')::int then raise exception 'TOO_MANY_INVITES' using errcode = 'P0001'; end if;
  insert into public.social_invites (kind, from_id, to_id, ref_id, expires_at)
    values (p_kind, p_from, p_to, p_ref, now() + make_interval(mins => (cfg #>> array['invite_min', p_kind])::int))
    returning id into v;
  return v;
end $$;

-- the emblem: a base64 PNG (a data: prefix is allowed), at most 30 KB and 256 x 256, the way set_character_portrait
-- checks a portrait. Returns the clean base64.
create or replace function private.emblem_png(p_png_base64 text) returns text
language plpgsql immutable security definer set search_path = ''
as $$
declare b bytea; w int; h int;
begin
  if p_png_base64 is null then raise exception 'EMBLEM_INVALID' using errcode = 'P0001'; end if;
  if octet_length(p_png_base64) > 60000 then raise exception 'EMBLEM_TOO_LARGE' using errcode = 'P0001'; end if;
  begin
    b := decode(regexp_replace(regexp_replace(p_png_base64, '^data:image/png;base64,', ''), '\s', '', 'g'), 'base64');
  exception when others then raise exception 'EMBLEM_INVALID' using errcode = 'P0001';
  end;
  if octet_length(b) > 30720 then raise exception 'EMBLEM_TOO_LARGE' using errcode = 'P0001'; end if;
  if octet_length(b) < 33 or substring(b from 1 for 8) <> '\x89504e470d0a1a0a'::bytea or substring(b from 13 for 4) <> '\x49484452'::bytea then
    raise exception 'EMBLEM_INVALID' using errcode = 'P0001';
  end if;
  w := (get_byte(b, 16) << 24) | (get_byte(b, 17) << 16) | (get_byte(b, 18) << 8) | get_byte(b, 19);
  h := (get_byte(b, 20) << 24) | (get_byte(b, 21) << 16) | (get_byte(b, 22) << 8) | get_byte(b, 23);
  if w < 1 or h < 1 or w > 256 or h > 256 then raise exception 'EMBLEM_INVALID' using errcode = 'P0001'; end if;
  return translate(encode(b, 'base64'), E'\n', '');
end $$;

-- is this character online (seen recently)?
create or replace function private.is_online(p_char uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select seen_at > now() - make_interval(secs => (private.social_cfg() ->> 'online_s')::int)
      from public.social_presence where character_id = p_char), false) $$;

revoke all on function private.my_char(uuid), private.char_named(text), private.party_of(uuid), private.guild_of(uuid),
  private.guild_rank(uuid), private.party_end(uuid), private.party_heal(uuid), private.guild_end(uuid, uuid),
  private.guild_heal(uuid), private.invites_expire(), private.invite_put(text, uuid, uuid, uuid), private.emblem_png(text),
  private.is_online(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- Everything the windows show, in one call (polled every ~20 s while playing, and after each action). It also marks the
-- character as seen (online) and in p_zone.
-- { cfg: {party_max, guild_fee}, me: {id, name, drachma},
--   party: null | {id, leader_id, members: [{id, name, level, hp, leader, online, zone}]},
--   guild: null | {id, name, emblem, emblem_v, leader_id, my_rank, members: [{id, name, level, rank, online}]},
--   friends: [{id, name, level, online, zone}],
--   invites_in: [{id, kind, from_name, guild_name, expires_at}], invites_out: [{id, kind, to_name, expires_at}] }
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.social_state(p_char uuid, p_zone text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); cfg jsonb := private.social_cfg(); pid uuid; gid uuid; r jsonb;
begin
  insert into public.social_presence (character_id, seen_at, zone) values (me, now(), left(p_zone, 40))
    on conflict (character_id) do update set seen_at = excluded.seen_at, zone = coalesce(excluded.zone, public.social_presence.zone);
  perform private.invites_expire();
  pid := private.party_of(me); perform private.party_heal(pid); pid := private.party_of(me);
  gid := private.guild_of(me); perform private.guild_heal(gid); gid := private.guild_of(me);
  select jsonb_build_object(
    'cfg', jsonb_build_object('party_max', cfg -> 'party_max', 'guild_fee', cfg -> 'guild_fee', 'guild_max', cfg -> 'guild_max', 'friends_max', cfg -> 'friends_max'),
    'me', (select jsonb_build_object('id', c.id, 'name', c.name, 'level', c.level, 'drachma', c.drachma) from public.characters c where c.id = me),
    'party', (select jsonb_build_object('id', p.id, 'leader_id', p.leader_id, 'members',
        (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'level', c.level, 'hp', c.hp, 'leader', c.id = p.leader_id,
           'online', c.id = me or private.is_online(c.id), 'zone', (select zone from public.social_presence s where s.character_id = c.id)) order by m.joined_at), '[]'::jsonb)
         from public.party_members m join public.characters c on c.id = m.character_id where m.party_id = p.id and m.left_at is null))
      from public.parties p where p.id = pid),
    'guild', (select jsonb_build_object('id', g.id, 'name', g.name, 'emblem', g.emblem_png, 'emblem_v', g.emblem_v, 'leader_id', g.leader_id,
        'my_rank', private.guild_rank(me), 'members',
        (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'level', c.level, 'rank', m.rank,
           'online', c.id = me or private.is_online(c.id)) order by case m.rank when 'leader' then 0 when 'officer' then 1 else 2 end, m.joined_at), '[]'::jsonb)
         from public.guild_members m join public.characters c on c.id = m.character_id where m.guild_id = g.id and m.left_at is null))
      from public.guilds g where g.id = gid),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'level', c.level, 'online', private.is_online(c.id),
        'zone', case when private.is_online(c.id) then (select zone from public.social_presence s where s.character_id = c.id) end) order by c.name_norm), '[]'::jsonb)
      from public.friends f join public.characters c on c.id = f.friend_id where f.character_id = me and f.removed_at is null),
    'invites_in', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'from_name', c.name,
        'guild_name', case when i.kind = 'guild' then (select g.name from public.guilds g where g.id = i.ref_id) end,
        'expires_at', i.expires_at) order by i.created_at), '[]'::jsonb)
      from public.social_invites i join public.characters c on c.id = i.from_id where i.to_id = me and i.answered_at is null),
    'invites_out', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'to_name', c.name, 'expires_at', i.expires_at) order by i.created_at), '[]'::jsonb)
      from public.social_invites i join public.characters c on c.id = i.to_id where i.from_id = me and i.answered_at is null)
  ) into r;
  return r;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Invites: answer (accept / decline) one sent to me, or call back one I sent
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.invite_answer(p_char uuid, p_invite uuid, p_accept boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := private.my_char(p_char); cfg jsonb := private.social_cfg();
  inv public.social_invites; pid uuid; n int; nf int;
begin
  perform private.invites_expire();
  select * into inv from public.social_invites where id = p_invite and to_id = me and answered_at is null for update;
  if inv.id is null then raise exception 'INVITE_GONE' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.characters where id = inv.from_id) then
    update public.social_invites set answered_at = now(), answer = 'cancelled' where id = inv.id;
    raise exception 'INVITE_GONE' using errcode = 'P0001';
  end if;
  if not coalesce(p_accept, false) then
    update public.social_invites set answered_at = now(), answer = 'declined' where id = inv.id;
    return jsonb_build_object('ok', true, 'kind', inv.kind, 'accepted', false);
  end if;

  if inv.kind = 'party' then
    if private.party_of(me) is not null then raise exception 'ALREADY_IN_PARTY' using errcode = 'P0001'; end if;
    pid := private.party_of(inv.from_id);
    if pid is not null then
      perform 1 from public.parties where id = pid for update;                  -- one join at a time: the cap holds
      if inv.ref_id is distinct from pid and (select leader_id from public.parties where id = pid) <> inv.from_id then
        update public.social_invites set answered_at = now(), answer = 'cancelled' where id = inv.id;
        raise exception 'INVITE_GONE' using errcode = 'P0001';                  -- the inviter is now in someone else's party
      end if;
      select count(*) into n from public.party_members where party_id = pid and left_at is null;
      if n >= (cfg ->> 'party_max')::int then raise exception 'PARTY_FULL' using errcode = 'P0001'; end if;
    else
      if inv.ref_id is not null then                                              -- that party has ended since
        update public.social_invites set answered_at = now(), answer = 'cancelled' where id = inv.id;
        raise exception 'INVITE_GONE' using errcode = 'P0001';
      end if;
      perform pg_advisory_xact_lock(hashtext('so-party:' || inv.from_id::text)); -- two accepts at once make one party
      pid := private.party_of(inv.from_id);
      if pid is null then
        insert into public.parties (leader_id) values (inv.from_id) returning id into pid;
        insert into public.party_members (party_id, character_id) values (pid, inv.from_id);
      end if;
    end if;
    begin
      insert into public.party_members (party_id, character_id) values (pid, me);
    exception when unique_violation then raise exception 'ALREADY_IN_PARTY' using errcode = 'P0001';
    end;
    update public.social_invites set answered_at = now(), answer = 'accepted' where id = inv.id;
    -- other party invites waiting for me are moot now
    update public.social_invites set answered_at = now(), answer = 'superseded' where kind = 'party' and to_id = me and answered_at is null;
    return jsonb_build_object('ok', true, 'kind', 'party', 'accepted', true, 'party_id', pid);

  elsif inv.kind = 'guild' then
    if private.guild_of(me) is not null then raise exception 'ALREADY_IN_GUILD' using errcode = 'P0001'; end if;
    perform 1 from public.guilds where id = inv.ref_id and disbanded_at is null for update;
    if not found then
      update public.social_invites set answered_at = now(), answer = 'cancelled' where id = inv.id;
      raise exception 'INVITE_GONE' using errcode = 'P0001';
    end if;
    select count(*) into n from public.guild_members where guild_id = inv.ref_id and left_at is null;
    if n >= (cfg ->> 'guild_max')::int then raise exception 'GUILD_FULL' using errcode = 'P0001'; end if;
    begin
      insert into public.guild_members (guild_id, character_id, rank) values (inv.ref_id, me, 'member');
    exception when unique_violation then raise exception 'ALREADY_IN_GUILD' using errcode = 'P0001';
    end;
    update public.social_invites set answered_at = now(), answer = 'accepted' where id = inv.id;
    update public.social_invites set answered_at = now(), answer = 'superseded' where kind = 'guild' and to_id = me and answered_at is null;
    return jsonb_build_object('ok', true, 'kind', 'guild', 'accepted', true, 'guild_id', inv.ref_id);

  else -- a friend request: friends both ways
    select count(*) into nf from public.friends where character_id = me and removed_at is null;
    if nf >= (cfg ->> 'friends_max')::int then raise exception 'FRIENDS_FULL' using errcode = 'P0001'; end if;
    insert into public.friends (character_id, friend_id) values (me, inv.from_id), (inv.from_id, me)
      on conflict (character_id, friend_id) do update set removed_at = null, created_at = now();
    update public.social_invites set answered_at = now(), answer = 'accepted' where id = inv.id;
    -- (a request the other way, if any, is answered by this too)
    update public.social_invites set answered_at = now(), answer = 'superseded'
      where kind = 'friend' and from_id = me and to_id = inv.from_id and answered_at is null;
    return jsonb_build_object('ok', true, 'kind', 'friend', 'accepted', true);
  end if;
end $$;

create or replace function public.invite_cancel(p_char uuid, p_invite uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char);
begin
  update public.social_invites set answered_at = now(), answer = 'cancelled' where id = p_invite and from_id = me and answered_at is null;
  if not found then raise exception 'INVITE_GONE' using errcode = 'P0001'; end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Parties
-- ---------------------------------------------------------------------------------------------------------------------
-- invite by name. Not in a party yet: the party is formed when the invite is accepted (you lead it). In a party: only
-- its leader invites, while there is room.
create or replace function public.party_invite(p_char uuid, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); cfg jsonb := private.social_cfg(); target uuid := private.char_named(p_name); pid uuid; n int;
begin
  if target = me then raise exception 'SELF' using errcode = 'P0001'; end if;
  pid := private.party_of(me); perform private.party_heal(pid); pid := private.party_of(me);
  if pid is not null then
    if (select leader_id from public.parties where id = pid) <> me then raise exception 'NOT_LEADER' using errcode = 'P0001'; end if;
    select count(*) into n from public.party_members where party_id = pid and left_at is null;
    if n >= (cfg ->> 'party_max')::int then raise exception 'PARTY_FULL' using errcode = 'P0001'; end if;
  end if;
  if private.party_of(target) is not null then
    if private.party_of(target) = pid then raise exception 'ALREADY_MEMBER' using errcode = 'P0001'; end if;
    raise exception 'TARGET_IN_PARTY' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true, 'invite_id', private.invite_put('party', me, target, pid),
    'name', (select name from public.characters where id = target));
end $$;

create or replace function public.party_leave(p_char uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); pid uuid := private.party_of(me);
begin
  if pid is null then raise exception 'NOT_IN_PARTY' using errcode = 'P0001'; end if;
  perform 1 from public.parties where id = pid for update;
  update public.party_members set left_at = now(), left_how = 'left' where party_id = pid and character_id = me and left_at is null;
  perform private.party_heal(pid);
end $$;

-- the leader only: kick a member (by name)
create or replace function public.party_kick(p_char uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); pid uuid := private.party_of(me); target uuid;
begin
  if pid is null then raise exception 'NOT_IN_PARTY' using errcode = 'P0001'; end if;
  perform 1 from public.parties where id = pid for update;
  if (select leader_id from public.parties where id = pid) <> me then raise exception 'NOT_LEADER' using errcode = 'P0001'; end if;
  target := private.char_named(p_name);
  if target = me then raise exception 'SELF' using errcode = 'P0001'; end if;
  update public.party_members set left_at = now(), left_how = 'kicked' where party_id = pid and character_id = target and left_at is null;
  if not found then raise exception 'NOT_A_MEMBER' using errcode = 'P0001'; end if;
  perform private.party_heal(pid);
end $$;

-- the leader only: hand the lead to a member (by name)
create or replace function public.party_promote(p_char uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); pid uuid := private.party_of(me); target uuid;
begin
  if pid is null then raise exception 'NOT_IN_PARTY' using errcode = 'P0001'; end if;
  perform 1 from public.parties where id = pid for update;
  if (select leader_id from public.parties where id = pid) <> me then raise exception 'NOT_LEADER' using errcode = 'P0001'; end if;
  target := private.char_named(p_name);
  if target = me then raise exception 'SELF' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.party_members where party_id = pid and character_id = target and left_at is null) then
    raise exception 'NOT_A_MEMBER' using errcode = 'P0001';
  end if;
  update public.parties set leader_id = target where id = pid;
end $$;

-- the leader only: end the party for everyone (a soft flag: disbanded_at)
create or replace function public.party_disband(p_char uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); pid uuid := private.party_of(me);
begin
  if pid is null then raise exception 'NOT_IN_PARTY' using errcode = 'P0001'; end if;
  perform 1 from public.parties where id = pid for update;
  if (select leader_id from public.parties where id = pid) <> me then raise exception 'NOT_LEADER' using errcode = 'P0001'; end if;
  perform private.party_end(pid);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Guilds
-- ---------------------------------------------------------------------------------------------------------------------
-- found a guild at the guild master: the name (character-name rules, unique among standing guilds), the emblem the player
-- drew (optional here; set_guild_emblem changes it later), and the fee, taken from the character's drachmas on the
-- server. The character row is locked, so two calls at once cannot both pay or both found.
create or replace function public.guild_create(p_char uuid, p_name text, p_emblem text default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := private.my_char(p_char); cfg jsonb := private.social_cfg(); fee bigint := (cfg ->> 'guild_fee')::bigint;
  problem text; em text; have bigint; gid uuid; nm text;
begin
  select drachma into have from public.characters where id = me for update;
  if private.guild_of(me) is not null then raise exception 'ALREADY_IN_GUILD' using errcode = 'P0001'; end if;
  problem := public.character_name_problem(p_name);
  if problem is not null then raise exception 'GUILD_NAME_INVALID:%', problem using errcode = 'P0001'; end if;
  nm := normalize(p_name, NFKC);
  if exists (select 1 from public.guilds where name_norm = public.norm_name(nm) and disbanded_at is null) then
    raise exception 'GUILD_NAME_TAKEN' using errcode = 'P0001';
  end if;
  if p_emblem is not null then em := private.emblem_png(p_emblem); end if;
  if have < fee then raise exception 'NOT_ENOUGH_DRACHMA' using errcode = 'P0001'; end if;
  begin
    insert into public.guilds (name, name_norm, leader_id, emblem_png, emblem_v, fee_paid)
      values (nm, public.norm_name(nm), me, em, case when em is null then 0 else 1 end, fee) returning id into gid;
  exception when unique_violation then raise exception 'GUILD_NAME_TAKEN' using errcode = 'P0001';
  end;
  insert into public.guild_members (guild_id, character_id, rank) values (gid, me, 'leader');
  update public.characters set drachma = drachma - fee, updated_at = now() where id = me;
  insert into private.social_log (character_id, action, detail) values (me, 'guild_create', jsonb_build_object('guild', gid, 'name', nm, 'fee', fee));
  return jsonb_build_object('ok', true, 'guild_id', gid, 'name', nm, 'fee', fee, 'drachma', have - fee);
end $$;

-- the leader only: a new emblem (checked like a portrait)
create or replace function public.set_guild_emblem(p_char uuid, p_emblem text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); gid uuid := private.guild_of(me); em text; v int;
begin
  if gid is null then raise exception 'NOT_IN_GUILD' using errcode = 'P0001'; end if;
  if private.guild_rank(me) <> 'leader' then raise exception 'NOT_LEADER' using errcode = 'P0001'; end if;
  em := private.emblem_png(p_emblem);
  update public.guilds set emblem_png = em, emblem_v = emblem_v + 1 where id = gid returning emblem_v into v;
  return v;
end $$;

-- invite by name: the leader and officers, while there is room
create or replace function public.guild_invite(p_char uuid, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); cfg jsonb := private.social_cfg(); gid uuid := private.guild_of(me); target uuid; n int;
begin
  if gid is null then raise exception 'NOT_IN_GUILD' using errcode = 'P0001'; end if;
  if private.guild_rank(me) not in ('leader', 'officer') then raise exception 'NOT_ALLOWED' using errcode = 'P0001'; end if;
  target := private.char_named(p_name);
  if target = me then raise exception 'SELF' using errcode = 'P0001'; end if;
  if private.guild_of(target) is not null then
    if private.guild_of(target) = gid then raise exception 'ALREADY_MEMBER' using errcode = 'P0001'; end if;
    raise exception 'TARGET_IN_GUILD' using errcode = 'P0001';
  end if;
  select count(*) into n from public.guild_members where guild_id = gid and left_at is null;
  if n >= (cfg ->> 'guild_max')::int then raise exception 'GUILD_FULL' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'invite_id', private.invite_put('guild', me, target, gid),
    'name', (select name from public.characters where id = target));
end $$;

-- leave. The leader of a guild with others in it hands the lead on first (LEADER_MUST_TRANSFER); alone, leaving ends it.
create or replace function public.guild_leave(p_char uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); gid uuid := private.guild_of(me); n int;
begin
  if gid is null then raise exception 'NOT_IN_GUILD' using errcode = 'P0001'; end if;
  perform 1 from public.guilds where id = gid for update;
  select count(*) into n from public.guild_members where guild_id = gid and left_at is null;
  if private.guild_rank(me) = 'leader' then
    if n > 1 then raise exception 'LEADER_MUST_TRANSFER' using errcode = 'P0001'; end if;
    perform private.guild_end(gid, me); return;
  end if;
  update public.guild_members set left_at = now(), left_how = 'left' where guild_id = gid and character_id = me and left_at is null;
end $$;

-- kick by name: the leader kicks anyone; an officer kicks members only
create or replace function public.guild_kick(p_char uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); gid uuid := private.guild_of(me); target uuid; mine text; theirs text;
begin
  if gid is null then raise exception 'NOT_IN_GUILD' using errcode = 'P0001'; end if;
  perform 1 from public.guilds where id = gid for update;
  target := private.char_named(p_name);
  if target = me then raise exception 'SELF' using errcode = 'P0001'; end if;
  mine := private.guild_rank(me);
  select rank into theirs from public.guild_members where guild_id = gid and character_id = target and left_at is null;
  if theirs is null then raise exception 'NOT_A_MEMBER' using errcode = 'P0001'; end if;
  if not (mine = 'leader' or (mine = 'officer' and theirs = 'member')) then raise exception 'NOT_ALLOWED' using errcode = 'P0001'; end if;
  update public.guild_members set left_at = now(), left_how = 'kicked' where guild_id = gid and character_id = target and left_at is null;
end $$;

-- the leader only: make a member an officer or an officer a member (by name)
create or replace function public.guild_set_rank(p_char uuid, p_name text, p_rank text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); gid uuid := private.guild_of(me); target uuid;
begin
  if gid is null then raise exception 'NOT_IN_GUILD' using errcode = 'P0001'; end if;
  if coalesce(p_rank, '') not in ('officer', 'member') then raise exception 'RANK_INVALID' using errcode = 'P0001'; end if;
  perform 1 from public.guilds where id = gid for update;
  if private.guild_rank(me) <> 'leader' then raise exception 'NOT_LEADER' using errcode = 'P0001'; end if;
  target := private.char_named(p_name);
  if target = me then raise exception 'SELF' using errcode = 'P0001'; end if;
  update public.guild_members set rank = p_rank where guild_id = gid and character_id = target and left_at is null;
  if not found then raise exception 'NOT_A_MEMBER' using errcode = 'P0001'; end if;
end $$;

-- the leader only: hand the guild to a member (by name); the old leader becomes an officer
create or replace function public.guild_promote_leader(p_char uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); gid uuid := private.guild_of(me); target uuid;
begin
  if gid is null then raise exception 'NOT_IN_GUILD' using errcode = 'P0001'; end if;
  perform 1 from public.guilds where id = gid for update;
  if private.guild_rank(me) <> 'leader' then raise exception 'NOT_LEADER' using errcode = 'P0001'; end if;
  target := private.char_named(p_name);
  if target = me then raise exception 'SELF' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.guild_members where guild_id = gid and character_id = target and left_at is null) then
    raise exception 'NOT_A_MEMBER' using errcode = 'P0001';
  end if;
  update public.guild_members set rank = 'officer' where guild_id = gid and character_id = me and left_at is null;
  update public.guild_members set rank = 'leader' where guild_id = gid and character_id = target and left_at is null;
  update public.guilds set leader_id = target where id = gid;
  insert into private.social_log (character_id, action, detail) values (me, 'guild_leader', jsonb_build_object('guild', gid, 'to', target));
end $$;

-- the leader only: disband the guild (a soft flag: disbanded_at; its name is free again)
create or replace function public.guild_disband(p_char uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); gid uuid := private.guild_of(me);
begin
  if gid is null then raise exception 'NOT_IN_GUILD' using errcode = 'P0001'; end if;
  perform 1 from public.guilds where id = gid for update;
  if private.guild_rank(me) <> 'leader' then raise exception 'NOT_LEADER' using errcode = 'P0001'; end if;
  perform private.guild_end(gid, me);
end $$;

-- the public face of standing guilds (name and emblem), for the emblem beside a name over someone's head. At most 50.
create or replace function public.guild_faces(p_ids uuid[]) returns table (id uuid, name text, emblem text, emblem_v int)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name, g.emblem_png, g.emblem_v from public.guilds g
  where auth.uid() is not null and g.disbanded_at is null and g.id = any (p_ids[1:50])
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Friends
-- ---------------------------------------------------------------------------------------------------------------------
-- add by name: sends a friend request; if that player had already asked you, you are friends at once
create or replace function public.friend_add(p_char uuid, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); target uuid := private.char_named(p_name); back uuid;
begin
  if target = me then raise exception 'SELF' using errcode = 'P0001'; end if;
  if exists (select 1 from public.friends where character_id = me and friend_id = target and removed_at is null) then
    raise exception 'ALREADY_FRIENDS' using errcode = 'P0001';
  end if;
  perform private.invites_expire();
  select id into back from public.social_invites where kind = 'friend' and from_id = target and to_id = me and answered_at is null;
  if back is not null then
    perform public.invite_answer(me, back, true);
    return jsonb_build_object('ok', true, 'friends', true, 'name', (select name from public.characters where id = target));
  end if;
  return jsonb_build_object('ok', true, 'requested', true, 'invite_id', private.invite_put('friend', me, target, null),
    'name', (select name from public.characters where id = target));
end $$;

-- remove by name (a soft flag on both sides: removed_at)
create or replace function public.friend_remove(p_char uuid, p_name text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare me uuid := private.my_char(p_char); target uuid := private.char_named(p_name);
begin
  update public.friends set removed_at = now() where removed_at is null
    and ((character_id = me and friend_id = target) or (character_id = target and friend_id = me));
  if not found then raise exception 'NOT_FRIENDS' using errcode = 'P0001'; end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- Who may call what: signed-in players only (each function checks the character is theirs); the helpers nobody.
-- ---------------------------------------------------------------------------------------------------------------------
revoke all on function public.social_state(uuid, text), public.invite_answer(uuid, uuid, boolean), public.invite_cancel(uuid, uuid),
  public.party_invite(uuid, text), public.party_leave(uuid), public.party_kick(uuid, text), public.party_promote(uuid, text),
  public.party_disband(uuid), public.guild_create(uuid, text, text), public.set_guild_emblem(uuid, text),
  public.guild_invite(uuid, text), public.guild_leave(uuid), public.guild_kick(uuid, text), public.guild_set_rank(uuid, text, text),
  public.guild_promote_leader(uuid, text), public.guild_disband(uuid), public.guild_faces(uuid[]),
  public.friend_add(uuid, text), public.friend_remove(uuid, text)
  from public, anon, authenticated;
grant execute on function public.social_state(uuid, text), public.invite_answer(uuid, uuid, boolean), public.invite_cancel(uuid, uuid),
  public.party_invite(uuid, text), public.party_leave(uuid), public.party_kick(uuid, text), public.party_promote(uuid, text),
  public.party_disband(uuid), public.guild_create(uuid, text, text), public.set_guild_emblem(uuid, text),
  public.guild_invite(uuid, text), public.guild_leave(uuid), public.guild_kick(uuid, text), public.guild_set_rank(uuid, text, text),
  public.guild_promote_leader(uuid, text), public.guild_disband(uuid), public.guild_faces(uuid[]),
  public.friend_add(uuid, text), public.friend_remove(uuid, text)
  to authenticated;
