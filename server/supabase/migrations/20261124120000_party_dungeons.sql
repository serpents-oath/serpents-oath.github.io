-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: PARTY DUNGEONS (Roy 05.11, party-dungeons-brief.md). The game: js/online/dungeons/*
-- (switch: DUNGEONS_ON in js/online/dungeons/index.js, ?nodungeons), design: Documentation/dungeons/DESIGN.md; this file's test:
-- tests/dungeons_sql.mjs. The server is the source of truth for: who may go in, the instance's state, the boss's hit points
-- (the damage the members report, each report capped by what a character can deal), the completion, and the reward (rolled
-- here, once per eligible member; the page applies it and acknowledges it).
--   private.online_config 'dungeons'   the five dungeons' numbers (levels, boss HP, the reward table) and the rules' numbers
--   private.dungeon_instances / _members / _rewards / _log    the instance rows (separate from the open world's), the roster,
--                                      the rewards (one row per instance and member: the primary key makes a second impossible)
--                                      and the telemetry (spec 13)
--   dungeon_open(p_char, p_dungeon, p_near uuid[])  the leader (or a solo player) creates the instance for the party: every
--        member's level in the range, online, at the gathering place (p_near: the members the leader's page sees there),
--        not in another live instance, the party cap. A rule that fails comes back as {ok:false, code, who} (who: the name).
--        Asked again while it lives, it answers the same instance (no second instance for one party).
--   dungeon_enter(p_char, p_inst)       a member steps in (or back in after a dropped connection); open -> run
--   dungeon_beat(p_char, p_inst, p_stage, p_event)  the heartbeat: route progress (never backwards, one room at a time) and one
--        telemetry event; answers the instance's state
--   dungeon_boss(p_char, p_inst, p_what)  'start' (run -> boss) | 'wipe' (boss -> run: the boss's damage back to 0, the attempt +1)
--   dungeon_hit(p_char, p_inst, p_dmg)  a member's damage on the boss since the last report: taken up to its allowance (a
--        bucket of cap_mul x the reference DPS, burst_s deep); at the boss's HP (and not faster than min_kill_s) the
--        instance is done and the eligible members are written down (present, or gone less than grace_s ago; dead or alive)
--   dungeon_claim(p_char, p_inst)       the member's reward, rolled on the first call and the same row ever after ({fresh})
--   dungeon_ack(p_char, p_inst, p_gear) the page has put it in her satchel: the gear id it made of the roll is checked (its
--        level) and the reward's items are written as grants (private.admin_grants: the anticheat's save check does not count
--        them as unexplained gains). Once.
--   dungeon_pending(p_char)             rewards claimed but not acknowledged (a page that crashed or dropped between the two)
--   dungeon_leave(p_char, p_inst)       out; the last one out closes it (failed when not done)
--   rt_in_dungeon(p_topic)              the instance's realtime channel (zone:r.dg-<id>) is for its roster only
-- Lazy cleanup: every call first closes instances that are idle past idle_fail_s or older than max_life_s.
-- Errors (raised): NOT_SIGNED_IN, NOT_FOUND, DUNGEON_UNKNOWN, NOT_MEMBER, INSTANCE_GONE, INSTANCE_OVER, NOT_DONE,
--   NOT_ELIGIBLE, HIT_INVALID, STAGE_INVALID, GEAR_INVALID. Rule refusals of dungeon_open come back as {ok:false, code}.
-- Rollback: the page's switch off (DUNGEONS_ON); this file can stay (nothing else calls it).
-- It can be run again. Paste it after 20261123120000_starting_island.sql.
-- =====================================================================================================================

insert into private.online_config (key, value) values ('dungeons', '{
  "cap": 8, "grace_s": 120, "idle_fail_s": 1800, "max_life_s": 7200, "cap_mul": 4, "burst_s": 25, "target_s": 420, "ref_party": 4,
  "list": {
    "rootbound": {"n": 1, "lv_min": 20, "lv_max": 30, "built": true, "hp": 519000, "stages": 7,
                  "reward": {"exp": 5200, "drachma": 900, "potion": "potion_hp3", "potions": 3, "relics": 2, "gear_lv": 30, "epic": 0.30, "legendary": 0.04}},
    "kabeiroi":  {"n": 2, "lv_min": 40, "lv_max": 60, "built": false},
    "anemoi":    {"n": 3, "lv_min": 80, "lv_max": 100, "built": false},
    "helike":    {"n": 4, "lv_min": 120, "lv_max": 150, "built": false},
    "starfall":  {"n": 5, "lv_min": 150, "lv_max": 200, "built": false}
  }
}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

create table if not exists private.dungeon_instances (
  id          uuid primary key default gen_random_uuid(),
  dungeon     text not null,
  party_id    uuid,                                   -- null: a solo instance
  leader_id   uuid not null,
  state       text not null default 'open' check (state in ('open', 'run', 'boss', 'done', 'failed', 'closed')),
  stage       int not null default 0,                 -- the room reached (data.js route index), never backwards
  boss_hp     bigint not null check (boss_hp > 0),
  dmg         bigint not null default 0,              -- the boss's damage this attempt (accepted reports)
  attempt     int not null default 1,
  wipes       int not null default 0,
  created_at  timestamptz not null default now(),
  started_at  timestamptz,
  boss_at     timestamptz,
  done_at     timestamptz,
  ended_at    timestamptz,
  touched_at  timestamptz not null default now(),     -- the last call of any member (idle_fail_s runs from it)
  end_reason  text
);
-- one live instance per party, one per solo leader (two windows, two clicks: the second gets the first)
create unique index if not exists dungeon_one_live_party on private.dungeon_instances (party_id) where party_id is not null and state in ('open', 'run', 'boss');
create unique index if not exists dungeon_one_live_solo on private.dungeon_instances (leader_id) where party_id is null and state in ('open', 'run', 'boss');
create index if not exists dungeon_live on private.dungeon_instances (touched_at) where state in ('open', 'run', 'boss', 'done', 'failed');

create table if not exists private.dungeon_members (
  instance_id  uuid not null references private.dungeon_instances (id) on delete cascade,
  character_id uuid not null,
  level        int not null,
  job          text,
  joined_at    timestamptz,                          -- null: on the roster, not in yet
  left_at      timestamptz,
  last_beat    timestamptz,
  dmg          bigint not null default 0,            -- this attempt
  dmg_total    bigint not null default 0,            -- every attempt (telemetry)
  credit       numeric not null default 0,           -- the damage allowance bucket
  credit_at    timestamptz,
  refused      bigint not null default 0,            -- damage reported over the allowance (telemetry; flagged when large)
  eligible     boolean not null default false,       -- written at the completion
  primary key (instance_id, character_id)
);
create index if not exists dungeon_members_char on private.dungeon_members (character_id);

create table if not exists private.dungeon_rewards (
  instance_id  uuid not null references private.dungeon_instances (id) on delete cascade,
  character_id uuid not null,
  reward       jsonb not null,
  created_at   timestamptz not null default now(),
  acked_at     timestamptz,
  gear_id      text,
  primary key (instance_id, character_id)
);
create index if not exists dungeon_rewards_pending on private.dungeon_rewards (character_id) where acked_at is null;

create table if not exists private.dungeon_log (
  id           bigserial primary key,
  instance_id  uuid,
  character_id uuid,
  event        text not null check (char_length(event) between 1 and 32),
  detail       jsonb not null default '{}'::jsonb check (octet_length(detail::text) <= 4096),
  at           timestamptz not null default now()
);
create index if not exists dungeon_log_inst on private.dungeon_log (instance_id, at);

do $$ declare t text; begin
  foreach t in array array['dungeon_instances', 'dungeon_members', 'dungeon_rewards', 'dungeon_log'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.dg_cfg() returns jsonb
language sql stable security definer set search_path = ''
as $$ select coalesce((select value from private.online_config where key = 'dungeons'), '{}'::jsonb) $$;

create or replace function private.dg_num(p_key text, p_def numeric) returns numeric
language sql stable security definer set search_path = ''
as $$ select coalesce((private.dg_cfg() ->> p_key)::numeric, p_def) $$;

create or replace function private.dg_log(p_inst uuid, p_char uuid, p_event text, p_detail jsonb default '{}'::jsonb) returns void
language sql volatile security definer set search_path = ''
as $$ insert into private.dungeon_log (instance_id, character_id, event, detail) values (p_inst, p_char, left(p_event, 32), coalesce(p_detail, '{}'::jsonb)) $$;

-- the stale ones end: idle past idle_fail_s or alive past max_life_s -> failed (not done) and then closed; done ones close too
create or replace function private.dg_sweep() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare n int := 0; r record;
begin
  for r in select i.id, i.state from private.dungeon_instances i
            where i.state in ('open', 'run', 'boss', 'done', 'failed')
              and (i.touched_at < now() - make_interval(secs => private.dg_num('idle_fail_s', 1800))
                   or i.created_at < now() - make_interval(secs => private.dg_num('max_life_s', 7200)))
            for update skip locked loop
    update private.dungeon_instances set state = 'closed', ended_at = coalesce(ended_at, now()),
      end_reason = coalesce(end_reason, case when r.state in ('done') then 'done' else 'idle' end) where id = r.id;
    update private.dungeon_members set left_at = coalesce(left_at, now()) where instance_id = r.id;
    perform private.dg_log(r.id, null, 'closed', jsonb_build_object('was', r.state, 'why', 'sweep'));
    n := n + 1;
  end loop;
  return n;
end $$;

-- the instance as a page sees it
create or replace function private.dg_view(p_inst uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('ok', true, 'instance', i.id, 'dungeon', i.dungeon, 'state', i.state, 'stage', i.stage, 'leader', i.leader_id,
    'party', i.party_id, 'boss_hp', i.boss_hp, 'hp_left', greatest(0, i.boss_hp - i.dmg), 'attempt', i.attempt, 'wipes', i.wipes,
    'boss_s', case when i.boss_at is null then null else round(extract(epoch from (coalesce(i.done_at, now()) - i.boss_at))::numeric, 1) end,
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.character_id, 'name', c.name, 'level', m.level, 'in', m.joined_at is not null and m.left_at is null,
        'eligible', m.eligible) order by m.character_id) from private.dungeon_members m join public.characters c on c.id = m.character_id where m.instance_id = i.id), '[]'::jsonb))
  from private.dungeon_instances i where i.id = p_inst
$$;

-- the member's row, checked (her character, on the roster); locks the instance row for the call
create or replace function private.dg_member(p_char uuid, p_inst uuid, out inst private.dungeon_instances, out mem private.dungeon_members)
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.my_char(p_char);
  perform private.dg_sweep();
  select * into inst from private.dungeon_instances where id = p_inst for update;
  if not found then raise exception 'INSTANCE_GONE' using errcode = 'P0001'; end if;
  select * into mem from private.dungeon_members where instance_id = p_inst and character_id = p_char;
  if not found then raise exception 'NOT_MEMBER' using errcode = 'P0001'; end if;
  update private.dungeon_instances set touched_at = now() where id = p_inst;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- open
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.dungeon_open(p_char uuid, p_dungeon text, p_near uuid[] default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare d jsonb; pid uuid; lead uuid; roster uuid[]; r record; iid uuid; cap int := private.dg_num('cap', 8)::int; n int;
begin
  perform private.my_char(p_char);
  perform private.dg_sweep();
  d := private.dg_cfg() -> 'list' -> p_dungeon;
  if p_dungeon is null or d is null then raise exception 'DUNGEON_UNKNOWN' using errcode = 'P0001'; end if;
  if not coalesce((d ->> 'built')::boolean, false) then return jsonb_build_object('ok', false, 'code', 'DUNGEON_CLOSED'); end if;
  pid := private.party_of(p_char);
  if pid is not null then
    perform pg_advisory_xact_lock(hashtext('so-dungeon:' || pid::text));
    select p.leader_id into lead from public.parties p where p.id = pid;
    -- already open for this party: the same one (a second click, the second window)
    select i.id into iid from private.dungeon_instances i where i.party_id = pid and i.state in ('open', 'run', 'boss');
    if iid is not null then return private.dg_view(iid) || jsonb_build_object('existing', true); end if;
    if lead is distinct from p_char then return jsonb_build_object('ok', false, 'code', 'NOT_LEADER'); end if;
    select array_agg(m.character_id order by m.joined_at) into roster from public.party_members m where m.party_id = pid and m.left_at is null;
  else
    perform pg_advisory_xact_lock(hashtext('so-dungeon:' || p_char::text));
    select i.id into iid from private.dungeon_instances i where i.party_id is null and i.leader_id = p_char and i.state in ('open', 'run', 'boss');
    if iid is not null then return private.dg_view(iid) || jsonb_build_object('existing', true); end if;
    roster := array[p_char];
  end if;
  n := coalesce(cardinality(roster), 0);
  if n > cap then return jsonb_build_object('ok', false, 'code', 'PARTY_TOO_BIG', 'n', n, 'cap', cap); end if;
  for r in select c.id, c.name, c.level from public.characters c join unnest(roster) with ordinality u(id, k) on u.id = c.id order by u.k loop
    if r.level < (d ->> 'lv_min')::int then return jsonb_build_object('ok', false, 'code', 'MEMBER_LOW', 'who', r.name, 'level', r.level); end if;
    if r.level > (d ->> 'lv_max')::int then return jsonb_build_object('ok', false, 'code', 'MEMBER_HIGH', 'who', r.name, 'level', r.level); end if;
  end loop;
  for r in select c.id, c.name from public.characters c where c.id = any (roster) and c.id <> p_char loop
    if not private.is_online(r.id) then return jsonb_build_object('ok', false, 'code', 'MEMBER_OFFLINE', 'who', r.name); end if;
    if p_near is null or not (r.id = any (p_near)) then return jsonb_build_object('ok', false, 'code', 'MEMBER_AWAY', 'who', r.name); end if;
  end loop;
  for r in select c.name from private.dungeon_members m join private.dungeon_instances i on i.id = m.instance_id join public.characters c on c.id = m.character_id
            where m.character_id = any (roster) and m.left_at is null and i.state in ('open', 'run', 'boss') limit 1 loop
    return jsonb_build_object('ok', false, 'code', 'MEMBER_BUSY', 'who', r.name);
  end loop;
  insert into private.dungeon_instances (dungeon, party_id, leader_id, boss_hp) values (p_dungeon, pid, p_char, (d ->> 'hp')::bigint) returning id into iid;
  insert into private.dungeon_members (instance_id, character_id, level, job)
    select iid, c.id, c.level, c.active_job from public.characters c where c.id = any (roster);
  perform private.dg_log(iid, p_char, 'open', jsonb_build_object('dungeon', p_dungeon, 'n', n,
    'levels', (select jsonb_agg(c.level) from public.characters c where c.id = any (roster)),
    'jobs', (select jsonb_agg(c.active_job) from public.characters c where c.id = any (roster))));
  return private.dg_view(iid) || jsonb_build_object('existing', false);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- enter / beat / boss / leave
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.dungeon_enter(p_char uuid, p_inst uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare x record;
begin
  select * into x from private.dg_member(p_char, p_inst);
  if (x.inst).state not in ('open', 'run', 'boss') then raise exception 'INSTANCE_OVER' using errcode = 'P0001'; end if;
  update private.dungeon_members set joined_at = coalesce(joined_at, now()), left_at = null, last_beat = now()
    where instance_id = p_inst and character_id = p_char;
  if (x.inst).state = 'open' then update private.dungeon_instances set state = 'run', started_at = now() where id = p_inst; end if;
  perform private.dg_log(p_inst, p_char, case when (x.mem).joined_at is null then 'enter' else 'reenter' end, '{}'::jsonb);
  return private.dg_view(p_inst);
end $$;

create or replace function public.dungeon_beat(p_char uuid, p_inst uuid, p_stage int default null, p_event jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare x record; mx int;
begin
  select * into x from private.dg_member(p_char, p_inst);
  if (x.mem).joined_at is null then raise exception 'NOT_MEMBER' using errcode = 'P0001'; end if;
  update private.dungeon_members set last_beat = now(), left_at = null where instance_id = p_inst and character_id = p_char;
  if p_stage is not null and (x.inst).state in ('run', 'boss') then
    mx := coalesce((private.dg_cfg() -> 'list' -> (x.inst).dungeon ->> 'stages')::int, 7) - 1;
    if p_stage < 0 or p_stage > mx or p_stage > (x.inst).stage + 1 then raise exception 'STAGE_INVALID' using errcode = 'P0001'; end if;
    if p_stage > (x.inst).stage then
      update private.dungeon_instances set stage = p_stage where id = p_inst;
      perform private.dg_log(p_inst, p_char, 'stage', jsonb_build_object('stage', p_stage, 's', round(extract(epoch from (now() - coalesce((x.inst).started_at, now())))::numeric, 1)));
    end if;
  end if;
  if p_event is not null and jsonb_typeof(p_event) = 'object' and jsonb_typeof(p_event -> 'e') = 'string' and octet_length(p_event::text) <= 2048 then
    perform private.dg_log(p_inst, p_char, p_event ->> 'e', p_event - 'e');
  end if;
  return private.dg_view(p_inst);
end $$;

create or replace function public.dungeon_boss(p_char uuid, p_inst uuid, p_what text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare x record;
begin
  select * into x from private.dg_member(p_char, p_inst);
  if (x.mem).joined_at is null then raise exception 'NOT_MEMBER' using errcode = 'P0001'; end if;
  if p_what = 'start' then
    if (x.inst).state = 'run' then
      update private.dungeon_instances set state = 'boss', boss_at = now(), dmg = 0 where id = p_inst;
      update private.dungeon_members set dmg = 0, credit = 0, credit_at = now() where instance_id = p_inst;
      perform private.dg_log(p_inst, p_char, 'boss_start', jsonb_build_object('attempt', (x.inst).attempt));
    end if;
  elsif p_what = 'wipe' then
    if (x.inst).state = 'boss' then
      update private.dungeon_instances set state = 'run', boss_at = null, dmg = 0, attempt = attempt + 1, wipes = wipes + 1 where id = p_inst;
      perform private.dg_log(p_inst, p_char, 'wipe', jsonb_build_object('attempt', (x.inst).attempt, 'dmg', (x.inst).dmg, 'hp', (x.inst).boss_hp));
    end if;
  else raise exception 'STAGE_INVALID' using errcode = 'P0001';
  end if;
  return private.dg_view(p_inst);
end $$;

create or replace function public.dungeon_leave(p_char uuid, p_inst uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare x record; left_n int;
begin
  select * into x from private.dg_member(p_char, p_inst);
  update private.dungeon_members set left_at = coalesce(left_at, now()) where instance_id = p_inst and character_id = p_char;
  perform private.dg_log(p_inst, p_char, 'leave', jsonb_build_object('state', (x.inst).state));
  select count(*) into left_n from private.dungeon_members where instance_id = p_inst and joined_at is not null and left_at is null;
  if left_n = 0 and (x.inst).state in ('open', 'run', 'boss', 'done', 'failed') then
    update private.dungeon_instances set state = 'closed', ended_at = now(),
      end_reason = case when (x.inst).state = 'done' then 'done' else 'abandoned' end where id = p_inst;
    perform private.dg_log(p_inst, null, 'closed', jsonb_build_object('was', (x.inst).state, 'why', 'all_left'));
  end if;
  return private.dg_view(p_inst);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- the boss's hit points: the damage reports
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.dungeon_hit(p_char uuid, p_inst uuid, p_dmg bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare x record; d jsonb; ref numeric; rate numeric; burst numeric; cr numeric; took bigint; total bigint; n int; min_s numeric; fight_s numeric;
begin
  select * into x from private.dg_member(p_char, p_inst);
  if (x.mem).joined_at is null or (x.mem).left_at is not null then raise exception 'NOT_MEMBER' using errcode = 'P0001'; end if;
  if p_dmg is null or p_dmg < 0 or p_dmg > 100000000 then raise exception 'HIT_INVALID' using errcode = 'P0001'; end if;
  if (x.inst).state <> 'boss' then return private.dg_view(p_inst) || jsonb_build_object('took', 0); end if;
  d := private.dg_cfg() -> 'list' -> (x.inst).dungeon;
  ref := (x.inst).boss_hp / (private.dg_num('ref_party', 4) * private.dg_num('target_s', 420));
  rate := ref * private.dg_num('cap_mul', 4); burst := rate * private.dg_num('burst_s', 25);
  -- the bucket: it fills at `rate` a second (from the fight's start for her first report), never above `burst`
  cr := least(burst, (x.mem).credit + rate * least(60, greatest(0, extract(epoch from (now() - coalesce((x.mem).credit_at, (x.inst).boss_at, now()))))));
  took := least(p_dmg, floor(cr))::bigint;
  update private.dungeon_members set credit = cr - took, credit_at = now(), dmg = dmg + took, dmg_total = dmg_total + took,
    refused = refused + (p_dmg - took), last_beat = now() where instance_id = p_inst and character_id = p_char;
  if p_dmg - took > burst then
    perform private.ac_flag(auth.uid(), p_char, 'dungeon_dps', 'medium', jsonb_build_object('instance', p_inst, 'reported', p_dmg, 'took', took, 'rate', round(rate), 'via', 'dungeon_hit'), 'auto');
  end if;
  update private.dungeon_instances set dmg = least(boss_hp, dmg + took) where id = p_inst returning dmg into total;
  if total >= (x.inst).boss_hp then
    select count(*) into n from private.dungeon_members where instance_id = p_inst and joined_at is not null;
    min_s := (x.inst).boss_hp / (greatest(1, n) * rate);
    fight_s := extract(epoch from (now() - (x.inst).boss_at));
    if fight_s < min_s then
      -- faster than any party could: held one short of the kill until the clock allows it
      update private.dungeon_instances set dmg = boss_hp - 1 where id = p_inst;
      perform private.dg_log(p_inst, p_char, 'too_fast', jsonb_build_object('s', round(fight_s, 1), 'min_s', round(min_s, 1)));
    else
      update private.dungeon_instances set state = 'done', done_at = now() where id = p_inst;
      update private.dungeon_members set eligible = true
        where instance_id = p_inst and joined_at is not null
          and (left_at is null or left_at > now() - make_interval(secs => private.dg_num('grace_s', 120)))
          and last_beat > now() - make_interval(secs => private.dg_num('grace_s', 120));
      perform private.dg_log(p_inst, null, 'done', jsonb_build_object('s', round(fight_s, 1), 'attempt', (x.inst).attempt, 'wipes', (x.inst).wipes,
        'dmg', (select jsonb_object_agg(m.character_id, jsonb_build_object('dmg', m.dmg, 'total', m.dmg_total, 'refused', m.refused, 'job', m.job, 'level', m.level))
                from private.dungeon_members m where m.instance_id = p_inst)));
    end if;
  end if;
  return private.dg_view(p_inst) || jsonb_build_object('took', took);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- the reward: rolled once, acknowledged once
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.dungeon_claim(p_char uuid, p_inst uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare x record; R jsonb; u numeric; grade int; rw jsonb; fresh boolean := false; row_ private.dungeon_rewards;
begin
  select * into x from private.dg_member(p_char, p_inst);
  if (x.inst).state not in ('done', 'closed') or (x.inst).done_at is null then raise exception 'NOT_DONE' using errcode = 'P0001'; end if;
  if not (x.mem).eligible then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  select * into row_ from private.dungeon_rewards where instance_id = p_inst and character_id = p_char;
  if not found then
    R := private.dg_cfg() -> 'list' -> (x.inst).dungeon -> 'reward';
    u := random(); grade := case when u < (R ->> 'legendary')::numeric then 2 when u < (R ->> 'legendary')::numeric + (R ->> 'epic')::numeric then 1 else 0 end;
    rw := jsonb_build_object('exp', (R ->> 'exp')::bigint, 'drachma', round((R ->> 'drachma')::numeric * (0.9 + random() * 0.2))::bigint,
      'items', jsonb_build_array(jsonb_build_array(R ->> 'potion', (R ->> 'potions')::int), jsonb_build_array('relic', (R ->> 'relics')::int)),
      'gear', jsonb_build_object('grade', grade, 'lv', (R ->> 'gear_lv')::int, 'seed', floor(random() * 2147483647)::bigint));
    insert into private.dungeon_rewards (instance_id, character_id, reward) values (p_inst, p_char, rw) on conflict do nothing;
    select * into row_ from private.dungeon_rewards where instance_id = p_inst and character_id = p_char;
    fresh := row_.created_at = now(); -- (two calls at once: the one whose row stands is the fresh one)
    if fresh then perform private.dg_log(p_inst, p_char, 'reward', rw); end if;
  end if;
  return jsonb_build_object('ok', true, 'instance', p_inst, 'reward', row_.reward, 'fresh', fresh, 'acked', row_.acked_at is not null, 'dungeon', (x.inst).dungeon);
end $$;

create or replace function public.dungeon_ack(p_char uuid, p_inst uuid, p_gear text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); row_ private.dungeon_rewards; lv int; want int; it jsonb;
begin
  perform private.my_char(p_char);
  select * into row_ from private.dungeon_rewards where instance_id = p_inst and character_id = p_char for update;
  if not found then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  if row_.acked_at is not null then return jsonb_build_object('ok', true, 'acked', true, 'again', true); end if;
  want := (row_.reward #>> '{gear,lv}')::int;
  lv := private.ac_item_level(p_gear);
  if p_gear is null or char_length(p_gear) > 120 or (lv is not null and (lv < want - 8 or lv > want + 2)) then raise exception 'GEAR_INVALID' using errcode = 'P0001'; end if;
  update private.dungeon_rewards set acked_at = now(), gear_id = p_gear where instance_id = p_inst and character_id = p_char;
  -- the anticheat's save check counts these as given, not as unexplained gains (its grants, the character's own)
  for it in select * from jsonb_array_elements(row_.reward -> 'items') loop
    if (it ->> 1)::int > 0 then insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, it ->> 0, (it ->> 1)::int, (it ->> 1)::int, 'satchel'); end if;
  end loop;
  insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, p_gear, 1, 1, 'satchel');
  if (row_.reward ->> 'drachma')::bigint > 0 then
    insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, 'drachma', (row_.reward ->> 'drachma')::bigint, (row_.reward ->> 'drachma')::bigint, 'satchel');
  end if;
  perform private.dg_log(p_inst, p_char, 'ack', jsonb_build_object('gear', p_gear));
  return jsonb_build_object('ok', true, 'acked', true, 'again', false);
end $$;

create or replace function public.dungeon_pending(p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.my_char(p_char);
  return coalesce((select jsonb_agg(jsonb_build_object('instance', r.instance_id, 'dungeon', i.dungeon, 'reward', r.reward) order by r.created_at)
    from private.dungeon_rewards r join private.dungeon_instances i on i.id = r.instance_id where r.character_id = p_char and r.acked_at is null), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- the instance's realtime channel: zone:r.dg-<instance id> (js/online/realtime.js zoneOf of the realm 'dg:<id>') is for its
-- roster only. A RESTRICTIVE policy, so the zone policies (any zone:<id> for every player) still hold everywhere else.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.rt_in_dungeon(p_topic text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_topic is null or p_topic not like 'zone:r.dg-%' or (auth.uid() is not null and exists (
    select 1 from private.dungeon_members m join public.characters c on c.id = m.character_id
     where c.account_id = auth.uid() and 'zone:r.dg-' || m.instance_id::text = p_topic))
$$;

do $$
declare p record;
begin
  if to_regclass('realtime.messages') is null then raise notice 'party dungeons: realtime.messages is not there: the channel policy is left for later'; return; end if;
  for p in select * from (values ('so_rt_dungeon_read', 'select'), ('so_rt_dungeon_write', 'insert')) as v (name, cmd) loop
    if exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = p.name) then
      execute format('drop policy %I on realtime.messages', p.name);
    end if;
    execute format('create policy %I on realtime.messages as restrictive for %s to authenticated %s (%s)', p.name, p.cmd,
      case p.cmd when 'insert' then 'with check' else 'using' end, $q$ (select public.rt_in_dungeon((select realtime.topic()))) $q$);
  end loop;
end $$;

revoke all on function private.dg_cfg(), private.dg_num(text, numeric), private.dg_log(uuid, uuid, text, jsonb), private.dg_sweep(),
  private.dg_view(uuid), private.dg_member(uuid, uuid) from public, anon, authenticated;
revoke all on function public.dungeon_open(uuid, text, uuid[]), public.dungeon_enter(uuid, uuid), public.dungeon_beat(uuid, uuid, int, jsonb),
  public.dungeon_boss(uuid, uuid, text), public.dungeon_leave(uuid, uuid), public.dungeon_hit(uuid, uuid, bigint), public.dungeon_claim(uuid, uuid),
  public.dungeon_ack(uuid, uuid, text), public.dungeon_pending(uuid), public.rt_in_dungeon(text) from public, anon;
grant execute on function public.dungeon_open(uuid, text, uuid[]), public.dungeon_enter(uuid, uuid), public.dungeon_beat(uuid, uuid, int, jsonb),
  public.dungeon_boss(uuid, uuid, text), public.dungeon_leave(uuid, uuid), public.dungeon_hit(uuid, uuid, bigint), public.dungeon_claim(uuid, uuid),
  public.dungeon_ack(uuid, uuid, text), public.dungeon_pending(uuid), public.rt_in_dungeon(text) to authenticated;
