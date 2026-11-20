-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: THE SPECIAL EVENTS (Roy 19.11, specialevents: "When you run /specialevent it should open
-- a LIST of the possible EVENTS. For now there will be only 2: the special boss TARTARUS and THE GOLDEN GOOSE. Regardless,
-- these specials should appear once a day at a random hour.")
-- Runs after 20261224100000_gm_admin_events.sql. It can be run again (create or replace, if not exists, rows upserted).
--
-- 1. THE STATE MACHINE. private.special_event_defs: the events the server knows (tartarus, golden_goose): the lead time
--    of the announcement, the running time, the daily switch, the event's own settings and its hook (a private function
--    the machine calls at 'begin' | 'run' | 'end' | 'cancel', so an event keeps its own rules: the goose's is
--    private.goose_hook; another event sets its own). private.special_events: ONE row per run (announced -> running ->
--    ended | cancelled), with where it is (site), what every page may know (params) and what only the server knows until
--    it runs (secret). At most one is live at a time (a unique index and one advisory lock): two specials never overlap.
--    Every change is written to private.special_event_log and told to every page: the server's 'special_event' message on
--    chat:global (only the server writes it) {k: announce | run | upd | end | cancel, e: the run}.
-- 2. THE DAY'S SCHEDULE. Every event whose daily switch is on runs by itself once a day (the day of Asia/Jerusalem), at a
--    time the server draws at random that day (private.special_event_plan; never sent to a player), at least 2 hours
--    from the other event's. There is no scheduler in this project (no pg_cron, no scheduled function): every page in
--    the world asks public.special_event_tick() about twice a minute, and the first one past a due time makes it fire,
--    under the lock, exactly once. Nobody in the world at that time (so nobody asked): it did NOT run; the first page
--    that comes later draws a new time in what is left of the day; no time left: that day is missed. A day counts only
--    when the event really started.
-- 3. THE COMMAND. /specialevent no longer means the rate events (those keep /startevent, /endevent, /exprate ... exactly
--    as 20261224100000 built them; /startevent is a command of its own now, not an alias). /specialevent: the list (the
--    window); /specialevent <id> | start <id>: start one now (confirmation first; the same event already live: the same
--    answer again, nothing started twice); /specialevent cancel [id]; /specialevent daily <id> on|off; /specialevent
--    status. An admin's, audited by gm_exec like every command.
-- 4. THE GOLDEN GOOSE (refs/golden_goose spec v2). The server draws the site (private.goose_sites: stretches of the
--    world's own roads just outside the towns, generated from the game's terrain: tools/events/make-goose-sites.mjs) and
--    the whole run of the goose up and down that stretch (points with their times), keeps it secret until the goose
--    appears, and alone decides: who was near (public.goose_ping, about every 1.5 s from a page that is close), the
--    panic boosts (x1.12, at most 3, 4.5 s apart: the rest of the run is re-timed and told to every page), the catch (the
--    first valid one before the 30 s end, under the row's lock) or the egg (the end without a catch), and the rewards:
--    drachmas, once per account and run (private.special_event_rewards), through characters.drachma and the reward
--    ledger ('dr_srv', source 'goose') as /givedrachma does. Nothing is ever taken from a player (the stolen coin is a
--    picture). A player's position is what her page says (the server has no positions in this game): it is bounded by her
--    zone (social_presence), her speed between two pings and the rate limit.
-- tests: tests/specialevents_sql.mjs (the machine, the schedule, the goose, the rewards), tests/gmcmds_sql.mjs (the rate
-- events under /startevent), tests/gm157_sql.mjs.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE STATE MACHINE
-- ---------------------------------------------------------------------------------------------------------------------
insert into private.online_config (key, value) values ('special_events',
  '{"tz": "Asia/Jerusalem", "daily": true, "gap_min": 120, "from_h": 0, "to_h": 24, "min_online": 1, "late_min": 10}'::jsonb)
on conflict (key) do nothing;

create or replace function private.special_cfg() returns jsonb
language sql stable security definer set search_path = ''
as $$ select '{"tz": "Asia/Jerusalem", "daily": true, "gap_min": 120, "from_h": 0, "to_h": 24, "min_online": 1, "late_min": 10}'::jsonb
          || coalesce((select value from private.online_config where key = 'special_events'), '{}'::jsonb) $$;
revoke all on function private.special_cfg() from public, anon, authenticated;

create table if not exists private.special_event_defs (
  id      text primary key check (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  daily   boolean not null default true,            -- runs by itself once a day
  lead_s  int not null default 60 check (lead_s between 0 and 3600),    -- announced this long before it runs
  run_s   int not null default 60 check (run_s between 1 and 86400),    -- it ends by itself after this long
  cfg     jsonb not null default '{}'::jsonb,       -- the event's own settings
  hook    text check (hook is null or hook ~ '^[a-z][a-z0-9_]{1,60}$'), -- private.<hook>(instance bigint, what text)
  sort    int not null default 0
);
alter table private.special_event_defs enable row level security;
revoke all on private.special_event_defs from public, anon, authenticated;

create table if not exists private.special_events (
  id           bigserial primary key,
  event_id     text not null references private.special_event_defs (id),
  state        text not null check (state in ('announced', 'running', 'ended', 'cancelled')),
  source       text not null check (source in ('gm', 'daily')),
  announced_at timestamptz not null default now(),
  started_at   timestamptz not null,                -- when it runs (announced until then)
  ends_at      timestamptz not null,                -- when it ends by itself
  ended_at     timestamptz,
  outcome      text check (outcome is null or outcome ~ '^[a-z_]{1,24}$'),
  site         jsonb not null default '{}'::jsonb,  -- where: {id, place, x, z}
  params       jsonb not null default '{}'::jsonb,  -- what every page may know
  secret       jsonb not null default '{}'::jsonb,  -- what only the server knows
  by_account   uuid,
  by_char      uuid,
  ended_by     uuid
);
alter table private.special_events enable row level security;
revoke all on private.special_events from public, anon, authenticated;
-- never two at once
create unique index if not exists special_events_one_live on private.special_events ((true)) where state in ('announced', 'running');
create index if not exists special_events_event on private.special_events (event_id, id desc);

create table if not exists private.special_event_log (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  instance_id bigint,
  event_id    text,
  action      text not null,
  by_account  uuid,
  detail      jsonb not null default '{}'::jsonb
);
alter table private.special_event_log enable row level security;
revoke all on private.special_event_log from public, anon, authenticated;

-- the day's plan: one row per event and day (the day of the configured time zone)
create table if not exists private.special_event_plan (
  event_id    text not null references private.special_event_defs (id),
  day         date not null,
  planned_at  timestamptz not null,
  status      text not null default 'planned' check (status in ('planned', 'started', 'missed', 'off')),
  instance_id bigint,
  rolls       int not null default 0,
  note        text,
  primary key (event_id, day)
);
alter table private.special_event_plan enable row level security;
revoke all on private.special_event_plan from public, anon, authenticated;

-- what a run gave: once per account, run and bundle, whatever is retried
create table if not exists private.special_event_rewards (
  instance_id  bigint not null references private.special_events (id) on delete cascade,
  account_id   uuid not null,
  character_id uuid not null,
  bundle       text not null check (bundle ~ '^[a-z_]{1,24}$'),
  drachma      bigint not null default 0 check (drachma >= 0),
  at           timestamptz not null default now(),
  primary key (instance_id, account_id, bundle)
);
alter table private.special_event_rewards enable row level security;
revoke all on private.special_event_rewards from public, anon, authenticated;
create index if not exists special_event_rewards_account on private.special_event_rewards (account_id, at desc);

-- the two events. TARTARUS: its encounter is another module (js/online/events/tartarus/); its daily switch stays off
-- until that module is in the game (an admin turns it on in the window: /specialevent daily tartarus on).
insert into private.special_event_defs (id, daily, lead_s, run_s, cfg, hook, sort) values
  ('tartarus', false, 300, 1800, '{}'::jsonb, null, 10),
  ('golden_goose', true, 60, 32,
   '{"reveal_ms": 2000, "chase_ms": 30000, "speed": 5.4, "boost": 1.12, "boost_max": 1.38, "boosts": 3, "boost_cd_ms": 4500, "panic_r": 4, "catch_r": 2, "lag_r": 1.5, "near_r": 16, "min_ms": 4000, "avoid": 2, "kills_part": 8, "kills_catch": 8}'::jsonb,
   'goose_hook', 20)
on conflict (id) do nothing;

-- a run, as the pages see it (never the secret)
create or replace function private.special_event_public(e private.special_events) returns jsonb
language sql stable set search_path = ''
as $$ select case when e.id is null then null else jsonb_build_object('id', e.id, 'event', e.event_id, 'state', e.state, 'source', e.source,
    'announced', (extract(epoch from e.announced_at) * 1000)::bigint, 'starts', (extract(epoch from e.started_at) * 1000)::bigint,
    'ends', (extract(epoch from e.ends_at) * 1000)::bigint, 'ended', (extract(epoch from e.ended_at) * 1000)::bigint,
    'outcome', e.outcome, 'site', e.site, 'params', e.params) end $$;
revoke all on function private.special_event_public(private.special_events) from public, anon, authenticated;

create or replace function private.special_event_tell(p_what text, e private.special_events) returns void
language sql volatile security definer set search_path = ''
as $$ select realtime.send(jsonb_build_object('k', p_what, 'e', private.special_event_public(e), 'at', (extract(epoch from clock_timestamp()) * 1000)::bigint),
         'special_event', 'chat:global', true) $$;
revoke all on function private.special_event_tell(text, private.special_events) from public, anon, authenticated;

create or replace function private.special_event_note(p_instance bigint, p_event text, p_action text, p_by uuid, p_detail jsonb) returns void
language sql volatile security definer set search_path = ''
as $$ insert into private.special_event_log (instance_id, event_id, action, by_account, detail) values (p_instance, p_event, p_action, p_by, coalesce(p_detail, '{}'::jsonb)) $$;
revoke all on function private.special_event_note(bigint, text, text, uuid, jsonb) from public, anon, authenticated;

-- the event's own rules at a step of the machine
create or replace function private.special_event_hook(p_instance bigint, p_what text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare h text;
begin
  select d.hook into h from private.special_events e join private.special_event_defs d on d.id = e.event_id where e.id = p_instance;
  if h is not null and to_regprocedure(format('private.%I(bigint, text)', h)) is not null then
    execute format('select private.%I($1, $2)', h) using p_instance, p_what;
  end if;
end $$;
revoke all on function private.special_event_hook(bigint, text) from public, anon, authenticated;

-- a new run, announced now. One at a time: another one live raises EVENT_BUSY (the caller answers "already" for the same event)
create or replace function private.special_event_begin(p_event text, p_source text, p_uid uuid, p_char uuid, p_params jsonb default '{}'::jsonb)
returns private.special_events
language plpgsql volatile security definer set search_path = ''
as $$
declare d private.special_event_defs; e private.special_events;
begin
  select * into d from private.special_event_defs x where x.id = p_event;
  if not found then raise exception 'EVENT_UNKNOWN' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('special_events'));
  if exists (select 1 from private.special_events s where s.state in ('announced', 'running')) then raise exception 'EVENT_BUSY' using errcode = 'P0001'; end if;
  insert into private.special_events (event_id, state, source, announced_at, started_at, ends_at, params, by_account, by_char)
    values (p_event, 'announced', p_source, clock_timestamp(), clock_timestamp() + make_interval(secs => d.lead_s),
            clock_timestamp() + make_interval(secs => d.lead_s + d.run_s), coalesce(p_params, '{}'::jsonb), p_uid, p_char)
    returning * into e;
  perform private.special_event_hook(e.id, 'begin');
  select * into e from private.special_events s where s.id = e.id;
  perform private.special_event_note(e.id, e.event_id, 'announce', p_uid, jsonb_build_object('source', p_source, 'site', e.site));
  perform private.special_event_tell('announce', e);
  return e;
end $$;
revoke all on function private.special_event_begin(text, text, uuid, uuid, jsonb) from public, anon, authenticated;

-- the end of a run: 'ended' (its time, or its own rules said so) or 'cancelled'. Asked twice: the same row, nothing again
create or replace function private.special_event_finish(p_instance bigint, p_state text, p_outcome text, p_by uuid) returns private.special_events
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.special_events;
begin
  select * into e from private.special_events s where s.id = p_instance for update;
  if not found or e.state not in ('announced', 'running') then return e; end if;
  if p_state = 'cancelled' then
    update private.special_events set outcome = 'cancelled' where id = e.id;
    perform private.special_event_hook(e.id, 'cancel');
  else
    perform private.special_event_hook(e.id, 'end');
  end if;
  update private.special_events s set state = case when p_state = 'cancelled' then 'cancelled' else 'ended' end, ended_at = clock_timestamp(),
      outcome = coalesce(s.outcome, p_outcome), ended_by = p_by
    where s.id = e.id returning * into e;
  perform private.special_event_note(e.id, e.event_id, case when e.state = 'cancelled' then 'cancel' else 'end' end, p_by, jsonb_build_object('outcome', e.outcome));
  perform private.special_event_tell(case when e.state = 'cancelled' then 'cancel' else 'end' end, e);
  return e;
end $$;
revoke all on function private.special_event_finish(bigint, text, text, uuid) from public, anon, authenticated;

-- a patch of a live run's public params, told to every page (an event's own server code calls it)
create or replace function private.special_event_patch(p_instance bigint, p_patch jsonb) returns private.special_events
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.special_events;
begin
  update private.special_events s set params = s.params || coalesce(p_patch, '{}'::jsonb) where s.id = p_instance and s.state in ('announced', 'running') returning * into e;
  if found then perform private.special_event_tell('upd', e); end if;
  return e;
end $$;
revoke all on function private.special_event_patch(bigint, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE DAY'S SCHEDULE
-- ---------------------------------------------------------------------------------------------------------------------
-- a random time between two, at least the gap away from the day's other planned times (null: none found)
create or replace function private.special_event_draw(p_event text, p_day date, p_lo timestamptz, p_hi timestamptz, p_gap interval) returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare t timestamptz; i int;
begin
  if p_hi is null or p_lo is null or p_hi <= p_lo then return null; end if;
  for i in 1 .. 60 loop
    t := p_lo + random() * (p_hi - p_lo);
    if not exists (select 1 from private.special_event_plan p where p.day = p_day and p.event_id <> p_event and p.status in ('planned', 'started')
                     and p.planned_at > t - p_gap and p.planned_at < t + p_gap) then return t; end if;
  end loop;
  return null;
end $$;
revoke all on function private.special_event_draw(text, date, timestamptz, timestamptz, interval) from public, anon, authenticated;

create or replace function private.special_event_schedule() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c jsonb := private.special_cfg(); tz text := c ->> 'tz'; gap interval := make_interval(mins => (c ->> 'gap_min')::int);
  today date; day_lo timestamptz; day_hi timestamptz; d private.special_event_defs; p private.special_event_plan; t timestamptz;
  busy timestamptz; lo timestamptz; e private.special_events; n_on int;
begin
  if not coalesce((c ->> 'daily')::boolean, true) then return; end if;
  today := (now() at time zone tz)::date;
  day_lo := (today::timestamp + make_interval(hours => (c ->> 'from_h')::int)) at time zone tz;
  day_hi := (today::timestamp + make_interval(hours => (c ->> 'to_h')::int)) at time zone tz - interval '5 minutes';
  update private.special_event_plan set status = 'missed', note = coalesce(note, 'the day ended') where day < today and status = 'planned';
  -- today's times (in a random order, so neither event always draws first)
  for d in select * from private.special_event_defs x where x.daily order by random() loop
    if exists (select 1 from private.special_event_plan q where q.event_id = d.id and q.day = today) then continue; end if;
    t := private.special_event_draw(d.id, today, greatest(now() + interval '2 minutes', day_lo), day_hi, gap);
    insert into private.special_event_plan (event_id, day, planned_at, status, note)
      values (d.id, today, coalesce(t, day_hi), case when t is null then 'missed' else 'planned' end, case when t is null then 'no time left today' end)
      on conflict (event_id, day) do nothing;
  end loop;
  -- what is due
  for p in select * from private.special_event_plan q where q.day = today and q.status = 'planned' and q.planned_at <= now() order by q.planned_at loop
    if not coalesce((select x.daily from private.special_event_defs x where x.id = p.event_id), false) then
      update private.special_event_plan set status = 'off' where event_id = p.event_id and day = p.day; continue;
    end if;
    select count(*)::int into n_on from public.social_presence s where private.is_online(s.character_id);
    -- what holds it back: a special that is live, or one that ended less than the gap ago
    select max(greatest(coalesce(s.ended_at, s.ends_at), s.ends_at)) + gap into busy from private.special_events s
      where s.state in ('announced', 'running') or coalesce(s.ended_at, s.ends_at) > now() - gap;
    if now() - p.planned_at > make_interval(mins => (c ->> 'late_min')::int) or n_on < (c ->> 'min_online')::int or (busy is not null and busy > now()) then
      -- it did not run at its time (nobody in the world then, or another special too close): a new time in what is left of today
      lo := greatest(now() + interval '3 minutes', coalesce(busy, now()));
      t := case when p.rolls >= 8 then null else private.special_event_draw(p.event_id, today, lo, day_hi, gap) end;
      if t is null then update private.special_event_plan set status = 'missed', note = 'no time left today' where event_id = p.event_id and day = p.day;
      else update private.special_event_plan set planned_at = t, rolls = rolls + 1 where event_id = p.event_id and day = p.day; end if;
      continue;
    end if;
    begin
      e := private.special_event_begin(p.event_id, 'daily', null, null, '{}'::jsonb);
      update private.special_event_plan set status = 'started', instance_id = e.id where event_id = p.event_id and day = p.day;
    exception when sqlstate 'P0001' then
      update private.special_event_plan set status = 'missed', note = left(sqlerrm, 60) where event_id = p.event_id and day = p.day;
    end;
    exit; -- (one start per call)
  end loop;
end $$;
revoke all on function private.special_event_schedule() from public, anon, authenticated;

-- the machine's clock: what is due now (announced -> running, running -> ended, the day's schedule), under the one lock
create or replace function private.special_event_advance() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.special_events;
begin
  perform pg_advisory_xact_lock(hashtext('special_events'));
  for e in select * from private.special_events s where s.state in ('announced', 'running') order by s.id loop
    if e.state = 'announced' and e.started_at <= clock_timestamp() then
      select * into e from private.special_events s where s.id = e.id for update;
      if e.state = 'announced' then
        update private.special_events set state = 'running' where id = e.id;
        perform private.special_event_hook(e.id, 'run');
        select * into e from private.special_events s where s.id = e.id;
        perform private.special_event_note(e.id, e.event_id, 'run', null, '{}'::jsonb);
        perform private.special_event_tell('run', e);
      end if;
    end if;
    if e.state = 'running' and e.ends_at <= clock_timestamp() then perform private.special_event_finish(e.id, 'ended', null, null); end if;
  end loop;
  perform private.special_event_schedule();
end $$;
revoke all on function private.special_event_advance() from public, anon, authenticated;

-- every page in the world asks this about twice a minute (and at a run's own times): it makes what is due happen, once,
-- and answers what a page may know: the live run, the one that just ended, and what this account got from it
create or replace function public.special_event_tick() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); c jsonb := private.special_cfg(); today date; due boolean; live private.special_events; last private.special_events;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  today := (now() at time zone (c ->> 'tz'))::date;
  due := exists (select 1 from private.special_events s where (s.state = 'announced' and s.started_at <= clock_timestamp()) or (s.state = 'running' and s.ends_at <= clock_timestamp()))
      or (coalesce((c ->> 'daily')::boolean, true) and (
           exists (select 1 from private.special_event_plan p where p.day = today and p.status = 'planned' and p.planned_at <= now())
        or exists (select 1 from private.special_event_defs d where d.daily and not exists (select 1 from private.special_event_plan p where p.event_id = d.id and p.day = today))));
  if due and pg_try_advisory_xact_lock(hashtext('special_events')) then perform private.special_event_advance(); end if;
  select * into live from private.special_events s where s.state in ('announced', 'running') order by s.id desc limit 1;
  select * into last from private.special_events s where s.state in ('ended', 'cancelled') and s.ended_at > now() - interval '60 seconds' order by s.id desc limit 1;
  return jsonb_build_object('now', (extract(epoch from clock_timestamp()) * 1000)::bigint,
    'live', private.special_event_public(live), 'last', private.special_event_public(last),
    'mine', coalesce((select jsonb_agg(jsonb_build_object('instance', r.instance_id, 'event', s.event_id, 'bundle', r.bundle, 'drachma', r.drachma, 'outcome', s.outcome) order by r.at)
                        from private.special_event_rewards r join private.special_events s on s.id = r.instance_id
                       where r.account_id = uid and r.at > now() - interval '15 minutes'), '[]'::jsonb));
end $$;
revoke all on function public.special_event_tick() from public, anon, authenticated;
grant execute on function public.special_event_tick() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE COMMAND (/specialevent)
-- ---------------------------------------------------------------------------------------------------------------------
-- the list an admin sees: every event with its state, its daily switch and today's planned time
create or replace function private.special_events_admin() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('now', (extract(epoch from clock_timestamp()) * 1000)::bigint, 'tz', private.special_cfg() ->> 'tz',
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'daily', d.daily, 'lead_s', d.lead_s, 'run_s', d.run_s,
        'state', coalesce(l.state, case when p.status = 'planned' then 'scheduled' else 'idle' end),
        'instance', l.id, 'starts', (extract(epoch from l.started_at) * 1000)::bigint, 'ends', (extract(epoch from l.ends_at) * 1000)::bigint,
        'planned', case when p.status = 'planned' then (extract(epoch from p.planned_at) * 1000)::bigint end, 'plan', p.status,
        'last', (select jsonb_build_object('at', (extract(epoch from coalesce(x.ended_at, x.ends_at)) * 1000)::bigint, 'outcome', x.outcome, 'source', x.source)
                   from private.special_events x where x.event_id = d.id and x.state in ('ended', 'cancelled') order by x.id desc limit 1)) order by d.sort, d.id)
      from private.special_event_defs d
      left join private.special_events l on l.event_id = d.id and l.state in ('announced', 'running')
      left join private.special_event_plan p on p.event_id = d.id and p.day = (now() at time zone (private.special_cfg() ->> 'tz'))::date), '[]'::jsonb))
$$;
revoke all on function private.special_events_admin() from public, anon, authenticated;

create or replace function private.special_event_cmd(p_uid uuid, p_me public.characters, a jsonb, p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  pos jsonb := coalesce(a -> 'pos', '[]'::jsonb); a0 text := lower(pos ->> 0); a1 text := lower(pos ->> 1); a2 text := lower(pos ->> 2);
  d private.special_event_defs; e private.special_events; today date; flag boolean;
begin
  if a0 is null or a0 in ('list', 'open', 'window') then return private.special_events_admin() || jsonb_build_object('list', true); end if;
  if a0 in ('status', '?') then return private.special_events_admin() || jsonb_build_object('status', true); end if;

  if a0 in ('cancel', 'stop', 'off', 'end') then
    select * into e from private.special_events s where s.state in ('announced', 'running') and (a1 is null or s.event_id = a1) order by s.id desc limit 1;
    if not found then return private.special_events_admin() || jsonb_build_object('cancelled', true, 'ended', 0, 'event', a1); end if;
    e := private.special_event_finish(e.id, 'cancelled', 'cancelled', p_uid);
    insert into private.admin_log (user_id, action, detail) values (p_uid, 'special_event_cancel', jsonb_build_object('event', e.event_id, 'instance', e.id, 'by', p_me.id));
    return private.special_events_admin() || jsonb_build_object('cancelled', true, 'ended', 1, 'event', e.event_id, 'instance', e.id);
  end if;

  if a0 = 'daily' then
    select * into d from private.special_event_defs x where x.id = a1;
    if not found then raise exception 'EVENT_UNKNOWN' using errcode = 'P0001'; end if;
    if a2 in ('on', 'yes', '1', 'true') then flag := true; elsif a2 in ('off', 'no', '0', 'false') then flag := false; else raise exception 'USAGE' using errcode = 'P0001'; end if;
    today := (now() at time zone (private.special_cfg() ->> 'tz'))::date;
    update private.special_event_defs set daily = flag where id = d.id;
    if flag then delete from private.special_event_plan p where p.event_id = d.id and p.day = today and p.status = 'off'; -- (a new time is drawn at the next tick)
    else update private.special_event_plan p set status = 'off' where p.event_id = d.id and p.day = today and p.status = 'planned'; end if;
    insert into private.admin_log (user_id, action, detail) values (p_uid, 'special_event_daily', jsonb_build_object('event', d.id, 'on', flag, 'by', p_me.id));
    perform private.special_event_note(null, d.id, 'daily', p_uid, jsonb_build_object('on', flag));
    if flag then perform private.special_event_schedule(); end if;
    return private.special_events_admin() || jsonb_build_object('daily', true, 'event', d.id, 'on', flag);
  end if;

  -- start: "/specialevent <id>" or "/specialevent start <id>"
  if a0 in ('start', 'run', 'now') then a0 := a1; end if;
  select * into d from private.special_event_defs x where x.id = a0;
  if not found then raise exception 'EVENT_UNKNOWN' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('special_events'));
  select * into e from private.special_events s where s.state in ('announced', 'running') order by s.id desc limit 1;
  if found then
    if e.event_id <> d.id then raise exception 'EVENT_BUSY' using errcode = 'P0001'; end if;
    return private.special_events_admin() || jsonb_build_object('started', true, 'already', true, 'event', d.id, 'instance', e.id, 'e', private.special_event_public(e));
  end if;
  if not p_confirmed then return jsonb_build_object('confirm', jsonb_build_object('event', d.id, 'starts_in_s', d.lead_s)); end if;
  e := private.special_event_begin(d.id, 'gm', p_uid, p_me.id, '{}'::jsonb);
  insert into private.admin_log (user_id, action, detail) values (p_uid, 'special_event_start', jsonb_build_object('event', d.id, 'instance', e.id, 'by', p_me.id));
  return private.special_events_admin() || jsonb_build_object('started', true, 'event', d.id, 'instance', e.id, 'e', private.special_event_public(e));
end $$;
revoke all on function private.special_event_cmd(uuid, public.characters, jsonb, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE GOLDEN GOOSE
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.goose_sites (
  id      text primary key check (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  place   text not null,                 -- the town it is by (terrain.js PLACES id: the pages name it)
  x       numeric not null,
  z       numeric not null,
  pts     jsonb not null,                -- the stretch of road: [[x, z], ...], one point every few metres
  enabled boolean not null default true
);
alter table private.goose_sites enable row level security;
revoke all on private.goose_sites from public, anon, authenticated;

-- who was near the goose in a run (one row per account), by the server's count
create table if not exists private.goose_part (
  instance_id  bigint not null references private.special_events (id) on delete cascade,
  account_id   uuid not null,
  character_id uuid not null,
  ms           int not null default 0,   -- time near the goose
  last_at      timestamptz,
  x            numeric,
  z            numeric,
  tries        int not null default 0,   -- catch attempts
  primary key (instance_id, account_id)
);
alter table private.goose_part enable row level security;
revoke all on private.goose_part from public, anon, authenticated;

-- where the goose is on its run at a time (ms from the chase's start): between the two points round that time
create or replace function private.goose_pos(p_path jsonb, p_t numeric) returns numeric[]
language plpgsql immutable set search_path = ''
as $$
declare n int := coalesce(jsonb_array_length(p_path), 0); i int; a jsonb; b jsonb; ta numeric; tb numeric; k numeric;
begin
  if n = 0 then return null; end if;
  a := p_path -> 0;
  if p_t <= (a ->> 2)::numeric then return array[(a ->> 0)::numeric, (a ->> 1)::numeric]; end if;
  for i in 1 .. n - 1 loop
    b := p_path -> i; tb := (b ->> 2)::numeric;
    if p_t <= tb then
      ta := (a ->> 2)::numeric; k := case when tb > ta then (p_t - ta) / (tb - ta) else 1 end;
      return array[(a ->> 0)::numeric + ((b ->> 0)::numeric - (a ->> 0)::numeric) * k, (a ->> 1)::numeric + ((b ->> 1)::numeric - (a ->> 1)::numeric) * k];
    end if;
    a := b;
  end loop;
  return array[(a ->> 0)::numeric, (a ->> 1)::numeric];
end $$;
revoke all on function private.goose_pos(jsonb, numeric) from public, anon, authenticated;

-- the rest of the run faster by a factor from a time on: the points before it stay, where it is now becomes a point
create or replace function private.goose_retime(p_path jsonb, p_t numeric, p_factor numeric) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare out jsonb := '[]'::jsonb; q jsonb; g numeric[] := private.goose_pos(p_path, p_t); put boolean := false; t numeric;
begin
  for q in select value from jsonb_array_elements(p_path) loop
    t := (q ->> 2)::numeric;
    if t <= p_t then out := out || jsonb_build_array(q);
    else
      if not put then out := out || jsonb_build_array(jsonb_build_array(round(g[1], 2), round(g[2], 2), round(p_t))); put := true; end if;
      out := out || jsonb_build_array(jsonb_build_array(q -> 0, q -> 1, round(p_t + (t - p_t) / p_factor)));
    end if;
  end loop;
  return out;
end $$;
revoke all on function private.goose_retime(jsonb, numeric, numeric) from public, anon, authenticated;

-- the whole run on a stretch of road, drawn once: from the middle, up and down in runs of 15 to 40 m, mostly turning back at
-- the end of each, sometimes a short stop (a stumble, a look back). Long enough for the chase at its fastest.
create or replace function private.goose_path(p_pts jsonb, p_speed numeric, p_ms numeric) returns jsonb
language plpgsql volatile set search_path = ''
as $$
declare
  n int := jsonb_array_length(p_pts); u numeric; dir int; target numeric; t numeric := 0; out jsonb; i int; step numeric; guard int := 0;
  x numeric; z numeric; f int; k numeric;
begin
  if n < 4 then raise exception 'NO_SITE' using errcode = 'P0001'; end if;
  u := (n - 1) / 2; dir := case when random() < .5 then 1 else -1 end;
  out := jsonb_build_array(jsonb_build_array((p_pts -> u::int ->> 0)::numeric, (p_pts -> u::int ->> 1)::numeric, 0));
  u := u::int;
  while t < p_ms and guard < 400 loop
    guard := guard + 1;
    target := least(n - 1, greatest(0, u + dir * (3 + floor(random() * 6))));
    if target = u then dir := -dir; continue; end if;
    -- every point of the road on the way, then the target
    i := u::int;
    while i <> target::int loop
      i := i + dir;
      step := sqrt(((p_pts -> i ->> 0)::numeric - (p_pts -> (i - dir) ->> 0)::numeric) ^ 2 + ((p_pts -> i ->> 1)::numeric - (p_pts -> (i - dir) ->> 1)::numeric) ^ 2);
      t := t + step / p_speed * 1000;
      out := out || jsonb_build_array(jsonb_build_array((p_pts -> i ->> 0)::numeric, (p_pts -> i ->> 1)::numeric, round(t)));
    end loop;
    u := target;
    if random() < .3 then t := t + 350 + floor(random() * 250); out := out || jsonb_build_array(jsonb_build_array((p_pts -> u::int ->> 0)::numeric, (p_pts -> u::int ->> 1)::numeric, round(t))); end if;
    if u = 0 or u = n - 1 or random() < .7 then dir := -dir; end if;
  end loop;
  return out;
end $$;
revoke all on function private.goose_path(jsonb, numeric, numeric) from public, anon, authenticated;

-- the drachmas of a bundle at a level: so many monsters' coins (the kill's coin of 20261031120000_online_coin_x15.sql)
create or replace function private.goose_coins(p_level int, p_kills numeric) returns bigint
language sql immutable set search_path = ''
as $$ select greatest(0, round(coalesce(p_kills, 0) * 1.5 * (2 + 1.2 * least(300, greatest(1, coalesce(p_level, 1))))))::bigint $$;
revoke all on function private.goose_coins(int, numeric) from public, anon, authenticated;

-- the rewards of a run that ended: every account that was near long enough (and the catcher), once
create or replace function private.goose_settle(p_instance bigint) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e private.special_events; cfg jsonb; r record; amt bigint; total bigint; n int := 0; catcher uuid; is_c boolean;
begin
  select * into e from private.special_events s where s.id = p_instance;
  select d.cfg into cfg from private.special_event_defs d where d.id = e.event_id;
  catcher := nullif(e.params #>> '{catcher,id}', '')::uuid;
  for r in select p.account_id, p.character_id, p.ms, c.level from private.goose_part p join public.characters c on c.id = p.character_id and c.account_id = p.account_id
            where p.instance_id = e.id and (p.ms >= (cfg ->> 'min_ms')::int or p.character_id = catcher) loop
    total := 0; is_c := r.character_id = catcher and e.outcome = 'caught';
    amt := private.goose_coins(r.level, (cfg ->> 'kills_part')::numeric);
    insert into private.special_event_rewards (instance_id, account_id, character_id, bundle, drachma) values (e.id, r.account_id, r.character_id, 'part', amt) on conflict do nothing;
    if found then
      update public.characters set drachma = drachma + amt, updated_at = now() where id = r.character_id;
      perform private.rw_add(r.character_id, 'dr_srv', amt, 'goose'); total := total + amt;
    end if;
    if is_c then
      amt := private.goose_coins(r.level, (cfg ->> 'kills_catch')::numeric);
      insert into private.special_event_rewards (instance_id, account_id, character_id, bundle, drachma) values (e.id, r.account_id, r.character_id, 'catch', amt) on conflict do nothing;
      if found then
        update public.characters set drachma = drachma + amt, updated_at = now() where id = r.character_id;
        perform private.rw_add(r.character_id, 'dr_srv', amt, 'goose'); total := total + amt;
      end if;
    end if;
    if total > 0 then
      n := n + 1;
      perform realtime.send(jsonb_build_object('instance', e.id, 'event', e.event_id, 'outcome', e.outcome, 'drachma', total, 'catch', is_c,
        'at', (extract(epoch from clock_timestamp()) * 1000)::bigint), 'special_reward', 'player:' || r.character_id::text, true);
    end if;
  end loop;
  return n;
end $$;
revoke all on function private.goose_settle(bigint) from public, anon, authenticated;

-- the goose's own rules at each step of the machine
create or replace function private.goose_hook(p_instance bigint, p_what text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.special_events; cfg jsonb; st private.goose_sites; n_sites int; path jsonb; g numeric[]; n int;
begin
  select * into e from private.special_events s where s.id = p_instance;
  select d.cfg into cfg from private.special_event_defs d where d.id = e.event_id;
  if p_what = 'begin' then
    -- a site at random, not one of the last runs' (validated before anything is announced: no site, no event)
    select count(*)::int into n_sites from private.goose_sites s where s.enabled;
    select s.* into st from private.goose_sites s
     where s.enabled and s.id not in (select x.site ->> 'id' from private.special_events x where x.event_id = e.event_id and x.id <> e.id and x.site ? 'id'
                                       order by x.id desc limit greatest(0, least((cfg ->> 'avoid')::int, n_sites - 1)))
     order by random() limit 1;
    if not found then raise exception 'NO_SITE' using errcode = 'P0001'; end if;
    path := private.goose_path(st.pts, (cfg ->> 'speed')::numeric, (cfg ->> 'chase_ms')::numeric * (cfg ->> 'boost_max')::numeric + 4000);
    update private.special_events set site = jsonb_build_object('id', st.id, 'place', st.place, 'x', st.x, 'z', st.z),
        params = params || jsonb_build_object('reveal_ms', (cfg ->> 'reveal_ms')::int, 'chase_ms', (cfg ->> 'chase_ms')::int, 'catch_r', (cfg ->> 'catch_r')::numeric,
          'panic_r', (cfg ->> 'panic_r')::numeric, 'near_r', (cfg ->> 'near_r')::numeric, 'boosts', 0, 'mult', 1, 'from', path -> 0),
        secret = jsonb_build_object('path', path)
      where id = e.id;
  elsif p_what = 'run' then
    update private.special_events set params = params || jsonb_build_object('path', secret -> 'path') where id = e.id;
  elsif p_what = 'end' then
    if e.outcome is null then -- nobody caught it: the egg, where the goose stands at the end
      g := private.goose_pos(e.params -> 'path', (e.params ->> 'chase_ms')::numeric);
      update private.special_events set outcome = 'egg', params = params || jsonb_build_object('egg', jsonb_build_array(round(g[1], 2), round(g[2], 2))) where id = e.id;
    end if;
    n := private.goose_settle(e.id);
    update private.special_events set params = params || jsonb_build_object('rewarded', n) where id = e.id;
  end if;
end $$;
revoke all on function private.goose_hook(bigint, text) from public, anon, authenticated;

-- a page near the goose, about every 1.5 s of the chase: "I am here" (and, with p_catch, "I grab it"). The server counts the
-- time near, makes the goose panic when someone is close, and decides the catch.
create or replace function public.goose_ping(p_instance bigint, p_x numeric, p_z numeric, p_catch boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); me record; e private.special_events; cfg jsonb; ts timestamptz := clock_timestamp(); t_ms numeric; g numeric[]; d numeric;
  pr private.goose_part; has boolean := false; add int := 0; z text; boosted boolean := false; mult numeric; f numeric; since numeric;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_instance is null or p_x is null or p_z is null or abs(p_x) > 6000 or abs(p_z) > 6000 then return jsonb_build_object('ok', false, 'error', 'POSITION'); end if;
  select ch.id, ch.name, ch.level into me from private.rt_active a join public.characters ch on ch.id = a.character_id and ch.account_id = a.account_id where a.account_id = uid;
  if not found then return jsonb_build_object('ok', false, 'error', 'NOT_IN_WORLD'); end if;
  if private.rl_take('goose:' || uid::text, 6, 2, 1) < 1 then return jsonb_build_object('ok', false, 'error', 'RATE'); end if;
  select * into e from private.special_events s where s.id = p_instance and s.event_id = 'golden_goose';
  if not found then return jsonb_build_object('ok', false, 'error', 'NO_EVENT'); end if;
  if (e.state = 'running' and e.ends_at <= ts) or (e.state = 'announced' and e.started_at <= ts) then
    perform private.special_event_advance();
    select * into e from private.special_events s where s.id = p_instance;
  end if;
  if e.state <> 'running' then return jsonb_build_object('ok', false, 'error', 'NOT_ACTIVE', 'e', private.special_event_public(e)); end if;
  select d0.cfg into cfg from private.special_event_defs d0 where d0.id = e.event_id;
  t_ms := extract(epoch from ts - e.started_at) * 1000 - (e.params ->> 'reveal_ms')::numeric;
  if t_ms < 0 then return jsonb_build_object('ok', false, 'error', 'NOT_YET'); end if;
  -- her zone, as the server knows it: not in a realm, not a cell away from the site's cell
  select s.zone into z from public.social_presence s where s.character_id = me.id;
  if z like 'r.%' or (z ~ '^w\.[0-9]{1,3}\.[0-9]{1,3}$' and (abs(split_part(z, '.', 2)::int - floor(((e.site ->> 'x')::numeric + 5018) / 1000)) > 1
       or abs(split_part(z, '.', 3)::int - floor(((e.site ->> 'z')::numeric + 5018) / 1000)) > 1)) then
    return jsonb_build_object('ok', false, 'error', 'TOO_FAR');
  end if;
  g := private.goose_pos(e.params -> 'path', t_ms);
  d := sqrt((p_x - g[1]) ^ 2 + (p_z - g[2]) ^ 2);
  if d > (cfg ->> 'near_r')::numeric then return jsonb_build_object('ok', true, 'near', false, 'd', round(d, 1)); end if;

  -- the time near: what passed since her last ping, when that was a moment ago and she did not jump
  select * into pr from private.goose_part p where p.instance_id = e.id and p.account_id = uid;
  has := found;
  if has and pr.last_at is not null then
    since := extract(epoch from ts - pr.last_at);
    if sqrt((p_x - pr.x) ^ 2 + (p_z - pr.z) ^ 2) > 14 * greatest(.25, since) + 4 then
      update private.goose_part set last_at = ts, x = p_x, z = p_z where instance_id = e.id and account_id = uid;
      return jsonb_build_object('ok', false, 'error', 'TOO_FAST');
    end if;
    if since <= 4 then add := least(2500, greatest(0, since * 1000))::int; end if;
  end if;
  insert into private.goose_part as p (instance_id, account_id, character_id, ms, last_at, x, z, tries)
    values (e.id, uid, me.id, 0, ts, p_x, p_z, case when p_catch then 1 else 0 end)
    on conflict (instance_id, account_id) do update set ms = p.ms + add, last_at = ts, x = p_x, z = p_z, character_id = me.id, tries = p.tries + case when p_catch then 1 else 0 end
    returning * into pr;

  -- the catch: the first valid one before the end wins, under the run's lock (the end's own step takes the same lock)
  if p_catch and d <= (cfg ->> 'catch_r')::numeric + (cfg ->> 'lag_r')::numeric then
    select * into e from private.special_events s where s.id = p_instance for update;
    if e.state = 'running' and e.outcome is null and clock_timestamp() < e.ends_at then
      update private.special_events set outcome = 'caught',
          params = params || jsonb_build_object('catcher', jsonb_build_object('id', me.id, 'name', me.name), 'at', jsonb_build_array(round(g[1], 2), round(g[2], 2)), 'caught_ms', round(t_ms))
        where id = e.id;
      e := private.special_event_finish(e.id, 'ended', 'caught', null);
      return jsonb_build_object('ok', true, 'near', true, 'caught', true, 'e', private.special_event_public(e));
    end if;
    return jsonb_build_object('ok', true, 'near', true, 'caught', false, 'late', true, 'e', private.special_event_public(e));
  end if;

  -- the panic: someone is close, the goose honks and runs faster (at most so many times, a while apart)
  if d <= (cfg ->> 'panic_r')::numeric and (e.params ->> 'boosts')::int < (cfg ->> 'boosts')::int
     and t_ms - coalesce((e.params ->> 'boost_ms')::numeric, -1e9) >= (cfg ->> 'boost_cd_ms')::numeric then
    select * into e from private.special_events s where s.id = p_instance for update;
    if e.state = 'running' and e.outcome is null and (e.params ->> 'boosts')::int < (cfg ->> 'boosts')::int
       and t_ms - coalesce((e.params ->> 'boost_ms')::numeric, -1e9) >= (cfg ->> 'boost_cd_ms')::numeric then
      mult := least((cfg ->> 'boost_max')::numeric, (e.params ->> 'mult')::numeric * (cfg ->> 'boost')::numeric);
      f := mult / (e.params ->> 'mult')::numeric;
      update private.special_events set params = params || jsonb_build_object('path', private.goose_retime(params -> 'path', t_ms, f),
          'boosts', (params ->> 'boosts')::int + 1, 'mult', round(mult, 4), 'boost_ms', round(t_ms))
        where id = e.id returning * into e;
      perform private.special_event_tell('upd', e);
      boosted := true;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'near', true, 'd', round(d, 1), 'ms', pr.ms, 'eligible', pr.ms >= (cfg ->> 'min_ms')::int, 'boosted', boosted,
    'caught', case when p_catch then false end);
end $$;
revoke all on function public.goose_ping(bigint, numeric, numeric, boolean) from public, anon, authenticated;
grant execute on function public.goose_ping(bigint, numeric, numeric, boolean) to authenticated;

-- the sites. Generated from the game's terrain: node tools/events/make-goose-sites.mjs (--check).
-- goose_sites:begin
insert into private.goose_sites (id, place, x, z, pts) values
  ('athenai', 'athenai', 521.9, -181.4, '[[476.9,-181.4],[481.9,-181.4],[486.9,-181.4],[491.9,-181.4],[496.9,-181.4],[501.9,-181.4],[506.9,-181.4],[511.9,-181.4],[516.9,-181.4],[521.9,-181.4],[526.9,-181.4],[531.9,-181.4],[536.9,-181.4],[541.9,-181.4],[546.9,-181.4],[551.9,-181.4],[556.9,-181.4],[561.9,-181.4],[566.9,-181.4]]'::jsonb),
  ('piraeus', 'piraeus', 469, 125.6, '[[484.6,164.1],[484.6,159.1],[484.6,154.1],[484.6,149.1],[484.6,144.1],[483.1,139.8],[479.6,136.2],[476,132.7],[472.5,129.2],[469,125.6],[465.4,122.1],[461.9,118.5],[458.4,115],[454.8,111.5],[451.3,107.9],[447.7,104.4],[445.7,100.3],[445.7,95.3],[445.7,90.3]]'::jsonb),
  ('korinthos', 'korinthos', -555, 219.7, '[[-600,219.7],[-595,219.7],[-590,219.7],[-585,219.7],[-580,219.7],[-575,219.7],[-570,219.7],[-565,219.7],[-560,219.7],[-555,219.7],[-550,219.7],[-545,219.7],[-540,219.7],[-535,219.7],[-530,219.7],[-525,219.7],[-520,219.7],[-515,219.7],[-510,219.7]]'::jsonb),
  ('thebai', 'thebai', -521.6, -1061, '[[-553.4,-1092.8],[-549.9,-1089.3],[-546.3,-1085.8],[-542.8,-1082.2],[-539.3,-1078.7],[-535.7,-1075.1],[-532.2,-1071.6],[-528.6,-1068.1],[-525.1,-1064.5],[-521.6,-1061],[-518,-1057.5],[-514.5,-1053.9],[-511,-1050.4],[-507.4,-1046.9],[-503.9,-1043.3],[-500.4,-1039.8],[-496.8,-1036.3],[-493.3,-1032.7],[-489.8,-1029.2]]'::jsonb),
  ('delphoi', 'delphoi', -1128.3, -916.5, '[[-1160.2,-884.7],[-1156.6,-888.2],[-1153.1,-891.8],[-1149.5,-895.3],[-1146,-898.8],[-1142.5,-902.4],[-1138.9,-905.9],[-1135.4,-909.4],[-1131.9,-913],[-1128.3,-916.5],[-1124.8,-920],[-1121.3,-923.6],[-1117.7,-927.1],[-1114.2,-930.6],[-1110.7,-934.2],[-1107.1,-937.7],[-1103.6,-941.2],[-1100,-944.8],[-1096.5,-948.3]]'::jsonb),
  ('kirrha', 'kirrha', -1261, -426.1, '[[-1261,-381.1],[-1261,-386.1],[-1261,-391.1],[-1261,-396.1],[-1261,-401.1],[-1261,-406.1],[-1261,-411.1],[-1261,-416.1],[-1261,-421.1],[-1261,-426.1],[-1261,-431.1],[-1261,-436.1],[-1261,-441.1],[-1261,-446.1],[-1261,-451.1],[-1261,-456.1],[-1261,-461.1],[-1261,-466.1],[-1261,-471.1]]'::jsonb),
  ('argos', 'argos', -856.6, 1102.6, '[[-824.7,1070.8],[-828.3,1074.3],[-831.8,1077.8],[-835.3,1081.4],[-838.9,1084.9],[-842.4,1088.4],[-846,1092],[-849.5,1095.5],[-853,1099],[-856.6,1102.6],[-860.1,1106.1],[-863.6,1109.7],[-867.2,1113.2],[-870.7,1116.7],[-874.2,1120.3],[-877.8,1123.8],[-881.3,1127.3],[-884.8,1130.9],[-888.4,1134.4]]'::jsonb),
  ('epidauros', 'epidauros', -539.1, 928.3, '[[-494.1,928.3],[-499.1,928.3],[-504.1,928.3],[-509.1,928.3],[-514.1,928.3],[-519.1,928.3],[-524.1,928.3],[-529.1,928.3],[-534.1,928.3],[-539.1,928.3],[-544.1,928.3],[-549.1,928.3],[-554.1,928.3],[-559.1,928.3],[-564.1,928.3],[-569.1,928.3],[-574.1,928.3],[-579.1,928.3],[-584.1,928.3]]'::jsonb),
  ('stymphalos', 'stymphalos', -1129, 498.7, '[[-1129,543.7],[-1129,538.7],[-1129,533.7],[-1129,528.7],[-1129,523.7],[-1129,518.7],[-1129,513.7],[-1129,508.7],[-1129,503.7],[-1129,498.7],[-1129,493.7],[-1129,488.7],[-1129,483.7],[-1129,478.7],[-1126.9,474.6],[-1123.4,471],[-1119.9,467.5],[-1116.3,464],[-1112.8,460.4]]'::jsonb),
  ('sparta', 'sparta', -1592.4, 1825.3, '[[-1555.2,1806.5],[-1560.2,1806.5],[-1565.2,1806.5],[-1570.2,1806.5],[-1574.8,1807.6],[-1578.3,1811.1],[-1581.8,1814.7],[-1585.4,1818.2],[-1588.9,1821.7],[-1592.4,1825.3],[-1596,1828.8],[-1599.5,1832.3],[-1603,1835.9],[-1606.6,1839.4],[-1610.1,1842.9],[-1613.7,1846.5],[-1617.2,1850],[-1620.7,1853.6],[-1624.3,1857.1]]'::jsonb),
  ('olympia', 'olympia', -2070.9, 916.8, '[[-2102.7,948.6],[-2099.2,945.1],[-2095.7,941.5],[-2092.1,938],[-2088.6,934.5],[-2085.1,930.9],[-2081.5,927.4],[-2078,923.9],[-2074.5,920.3],[-2070.9,916.8],[-2067.4,913.3],[-2063.9,909.7],[-2060.3,906.2],[-2056.8,902.6],[-2053.3,899.1],[-2049.7,895.6],[-2046.2,892],[-2042.6,888.5],[-2039.1,885]]'::jsonb),
  ('larisa', 'larisa', -594.4, -2519.3, '[[-602.2,-2561.1],[-602.2,-2556.1],[-602.2,-2551.1],[-602.2,-2546.1],[-602.2,-2541.1],[-602.2,-2536.1],[-602.2,-2531.1],[-601.5,-2526.4],[-598,-2522.8],[-594.4,-2519.3],[-590.9,-2515.7],[-587.4,-2512.2],[-583.8,-2508.7],[-580.3,-2505.1],[-576.8,-2501.6],[-573.2,-2498.1],[-569.7,-2494.5],[-566.2,-2491],[-562.6,-2487.5]]'::jsonb)
on conflict (id) do update set place = excluded.place, x = excluded.x, z = excluded.z, pts = excluded.pts;
delete from private.goose_sites where id not in ('athenai', 'piraeus', 'korinthos', 'thebai', 'delphoi', 'kirrha', 'argos', 'epidauros', 'stymphalos', 'sparta', 'olympia', 'larisa');
-- goose_sites:end

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE GM COMMANDS: /specialevent is the list of special events; the rate events keep their own commands
-- ---------------------------------------------------------------------------------------------------------------------
-- private.gm_run as 20261224100000_gm_admin_events.sql left it, with two changes: 'specialevent' goes to
-- private.special_event_cmd, and 'startevent' (a command of its own now) starts a rate event as /specialevent did
-- (private.gm_event_cmd is unchanged: every word but the rate commands' own falls into its "start" branch).
create or replace function private.gm_run(p_uid uuid, p_me public.characters, p_cmd text, a jsonb, p_ctx jsonb, p_confirmed boolean)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  pos jsonb := coalesce(a -> 'pos', '[]'::jsonb); fl jsonb := coalesce(a -> 'flags', '{}'::jsonb);
  a0 text := pos ->> 0; a1 text := pos ->> 1; a3 text := pos ->> 2; txt text := coalesce(a ->> 'text', '');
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
      'events', private.gm_events_live(),   -- (gmcmds: the rate events running now, /startevent)
      'special', (select private.special_event_public(s) from private.special_events s where s.state in ('announced', 'running') limit 1),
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

  -- ============================================================== gmcmds (Roy 19.11): events, job, skills, warpmap, servermessage
  elsif p_cmd = 'specialevent' then -- (specialevents, Roy 19.11: the list of special events, not the rates)
    return private.special_event_cmd(p_uid, p_me, a, p_confirmed);
  elsif p_cmd in ('startevent', 'endevent', 'startmapevent', 'stopmapevent', 'exprate', 'droprate', 'mesorate', 'bossdroprate') then
    return private.gm_event_cmd(p_uid, p_me, p_cmd, a, p_confirmed);

  elsif p_cmd = 'servermessage' then
    t := left(private.chat_mask(private.chat_text(txt)), 200);
    perform realtime.send(jsonb_build_object('n', private.chat_mask(p_me.name), 'text', t, 'big', true, 'at', ms), 'gm_notice', 'chat:global', true);
    return jsonb_build_object('text', t);

  elsif p_cmd = 'warpmap' then
    select s.zone into z from public.social_presence s where s.character_id = p_me.id;
    if z is null then raise exception 'NO_ZONE' using errcode = 'P0001'; end if;
    if jsonb_typeof(p_ctx -> 'x') <> 'number' or jsonb_typeof(p_ctx -> 'z') <> 'number' then raise exception 'NO_POSITION' using errcode = 'P0001'; end if;
    select count(*)::int into cnt from public.social_presence s where s.zone = z and s.character_id <> p_me.id and private.is_online(s.character_id);
    if not p_confirmed then return jsonb_build_object('confirm', jsonb_build_object('zone', z, 'n', cnt)); end if;
    cnt := 0;
    for tc in select c.* from public.social_presence s join public.characters c on c.id = s.character_id
               where s.zone = z and c.id <> p_me.id and private.is_online(c.id) order by s.seen_at desc limit 50 loop
      -- (the older summon's message, 20261114120000_staff.sql: the target's page obeys only the server's 'staff_cmd')
      perform realtime.send(jsonb_build_object('k', 'summon', 'x', p_ctx -> 'x', 'z', p_ctx -> 'z', 'zone', z, 'by', p_me.name), 'staff_cmd', 'player:' || tc.id::text, true);
      cnt := cnt + 1;
    end loop;
    insert into private.admin_log (user_id, action, detail) values (p_uid, 'gm_warpmap', jsonb_build_object('zone', z, 'n', cnt, 'x', p_ctx -> 'x', 'z', p_ctx -> 'z'));
    return jsonb_build_object('zone', z, 'n', cnt);

  elsif p_cmd = 'job' then
    if fl ? 'to' then tc := private.gm_target(fl ->> 'to'); else tc := p_me; end if;
    other := tc.id <> p_me.id;
    k := private.gm_job_of(a0);
    if k is null then raise exception 'JOB_INVALID' using errcode = 'P0001'; end if;
    -- [tier] [path], in either order
    t := null; n := null;
    foreach z in array array[a1, a3] loop
      if z is null then continue; end if;
      if z ~ '^[0-9]{1,2}$' then n := private.gm_int(z, 1, 5, 'TIER_INVALID');
      elsif lower(z) in ('hecate', 'damage') then t := 'hecate';
      elsif lower(z) in ('asclepius', 'support', 'heal', 'healer') then t := 'asclepius';
      else raise exception 'USAGE' using errcode = 'P0001'; end if;
    end loop;
    z := null;
    n := coalesce(n, (tc.jobs #>> array[k, 'tier'])::int, 1);
    if k = 'mage' and n >= 2 then t := coalesce(t, tc.jobs #>> '{mage,path}', 'hecate'); elsif t is not null then raise exception 'PATH_INVALID' using errcode = 'P0001'; end if;
    if other and not p_confirmed then
      return jsonb_build_object('confirm', jsonb_build_object('name', tc.name, 'from', tc.active_job, 'job', k, 'tier', n, 'path', t), 'target', tc.id);
    end if;
    select * into tc from private.gm_set_job(tc.id, k, n::int, t);
    insert into private.admin_log (user_id, action, detail) values (p_uid, 'gm_job', jsonb_build_object('character', tc.id, 'job', k, 'tier', n, 'path', t));
    if other and private.gm_in_world(tc.id) then
      perform private.gm_tell(tc.id, jsonb_build_object('k', 'job', 'job', k, 'tier', n, 'path', t, 'level', tc.level, 'exp', tc.exp, 'by', p_me.name));
    end if;
    return jsonb_build_object('target', tc.id, 'name', tc.name, 'job', k, 'tier', n, 'path', t, 'level', tc.level, 'exp', tc.exp, 'self', not other);

  elsif p_cmd = 'skills' then
    if fl ? 'to' then tc := private.gm_target(fl ->> 'to'); else tc := p_me; end if;
    other := tc.id <> p_me.id;
    -- (giving them to another character is an admin's: a GM gives them to the character played)
    if other and private.gm_level(p_uid) < 5 then raise exception 'FORBIDDEN_TARGET' using errcode = 'P0001'; end if;
    if a0 is null or lower(a0) in ('all', 'every', 'everything') then k := 'all';
    elsif lower(a0) in ('mine', 'job', 'my') then k := coalesce(tc.active_job, 'all');
    else k := private.gm_job_of(a0); if k is null then raise exception 'JOB_INVALID' using errcode = 'P0001'; end if;
    end if;
    if other and not p_confirmed then return jsonb_build_object('confirm', jsonb_build_object('name', tc.name, 'job', k), 'target', tc.id); end if;
    r := private.gm_learn_v4(p_uid, tc.id, case when k = 'all' then array['warrior', 'archer', 'rogue', 'mage'] else array[k] end);
    if other and private.gm_in_world(tc.id) then perform private.gm_tell(tc.id, jsonb_build_object('k', 'skills', 'ids', r, 'by', p_me.name)); end if;
    return jsonb_build_object('target', tc.id, 'name', tc.name, 'job', k, 'n', jsonb_array_length(r), 'ids', r,
      'owned', private.skill_v4_owned(tc.id), 'self', not other);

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

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE REGISTRY'S ROWS. Generated from js/online/gmcmd/registry.js: node tools/gm/make-registry-sql.mjs (--check).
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
  ('job', '{}'::text[], null, 'character', 4, 'IMPLEMENT', 'on', 'both', 'server', '/job <warrior|archer|rogue|mage> [tier 1-5] [hecate|asclepius] [--to <name>]', array['/job mage 3 hecate', '/job warrior 5', '/job rogue 2 --to Lykon']::text[], '{"en":"Set a character''s job and its tier (the wizard''s calling from tier 2). The outgoing job is kept; the page re-enters the world to load the new one.","he":"קביעת מקצוע ודרגה לדמות (ומסלול הקוסם מדרגה 2). המקצוע הקודם נשמר; הדף נכנס מחדש לעולם כדי לטעון את החדש.","es":"Fijar la clase de un personaje y su rango (la vocación del mago desde el rango 2). La clase anterior se guarda; la página vuelve a entrar al mundo para cargar la nueva."}'::jsonb, null, '{"en":"Another character''s job changes at once and its page re-enters the world.","he":"המקצוע של דמות אחרת משתנה מיד והדף שלה נכנס מחדש לעולם.","es":"La clase de otro personaje cambia al instante y su página vuelve a entrar al mundo."}'::jsonb, true, 0, false, 'full', 100),
  ('setstat', '{}'::text[], null, 'character', 4, 'IMPLEMENT', 'on', 'both', 'server', '/setstat <str|dex|int|luk|vit|hp|mp|spd> <points>', array['/setstat str 40', '/setstat luk 0']::text[], '{"en":"Set one spent stat (str, dex, int, luk, vit, hp, mp, spd) of your character, inside its level''s points.","he":"קביעת סטט אחד (str, dex, int, luk, vit, hp, mp, spd) של הדמות שלך, בתוך נקודות הרמה.","es":"Fijar una estadística (str, dex, int, luk, vit, hp, mp, spd) de tu personaje, dentro de los puntos de su nivel."}'::jsonb, null, null, false, 1, false, 'full', 110),
  ('maxstat', '{}'::text[], 'max', 'character', 5, 'ALIAS', 'on', 'both', 'alias', '/maxstat', '{}'::text[], '{"en":"Every stat at its maximum: the older /max.","he":"כל הסטטים במקסימום: הפקודה הוותיקה ‎/max.","es":"Todas las estadísticas al máximo: el /max anterior."}'::jsonb, null, null, false, 0, false, 'full', 120),
  ('max', '{}'::text[], null, 'character', 2, 'REUSE', 'on', 'both', 'chat', '/max', array['/max']::text[], '{"en":"Level 300 and every stat at its maximum, for your own character.","he":"רמה 300 וכל הסטטים במקסימום, לדמות שלך.","es":"Nivel 300 y todas las estadísticas al máximo, para tu personaje."}'::jsonb, null, null, false, 0, false, 'full', 130),
  ('hpmp', '{}'::text[], null, 'character', 4, 'ADAPT', 'on', 'both', 'client', '/hpmp <hp> [mp]', array['/hpmp 1', '/hpmp 500 200']::text[], '{"en":"Set your current health and mana, clamped to your maxima.","he":"קביעת החיים והמאנה הנוכחיים שלך, עד המקסימום שלך.","es":"Fijar tu vida y maná actuales, limitados a tus máximos."}'::jsonb, null, null, false, 0, false, 'full', 140),
  ('maxhpmp', '{}'::text[], null, 'character', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/maxhpmp', '{}'::text[], '{"en":"Change maximum health / mana.","he":"שינוי מקסימום חיים / מאנה.","es":"Cambiar la vida / maná máximos."}'::jsonb, '{"en":"Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat.","he":"נגזר מהרמה ומהסטטים בשרת; אין מספר נפרד לקבוע. אפשר ‎/level או ‎/setstat.","es":"Se deriva del nivel y las estadísticas en el servidor; no hay un número aparte. Usa /level o /setstat."}'::jsonb, null, false, 0, false, 'full', 150),
  ('sp', '{}'::text[], null, 'character', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/sp', '{}'::text[], '{"en":"Grant or remove skill points.","he":"הוספה או הסרה של נקודות כישור.","es":"Dar o quitar puntos de habilidad."}'::jsonb, '{"en":"Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat.","he":"נגזר מהרמה ומהסטטים בשרת; אין מספר נפרד לקבוע. אפשר ‎/level או ‎/setstat.","es":"Se deriva del nivel y las estadísticas en el servidor; no hay un número aparte. Usa /level o /setstat."}'::jsonb, null, false, 0, false, 'full', 160),
  ('ap', '{}'::text[], null, 'character', 4, 'NOT_APPLICABLE', 'na', 'both', 'none', '/ap', '{}'::text[], '{"en":"Grant or remove attribute points.","he":"הוספה או הסרה של נקודות סטט.","es":"Dar o quitar puntos de atributo."}'::jsonb, '{"en":"Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat.","he":"נגזר מהרמה ומהסטטים בשרת; אין מספר נפרד לקבוע. אפשר ‎/level או ‎/setstat.","es":"Se deriva del nivel y las estadísticas en el servidor; no hay un número aparte. Usa /level o /setstat."}'::jsonb, null, false, 0, false, 'full', 170),
  ('maxskill', '{}'::text[], 'skill', 'character', 5, 'ALIAS', 'on', 'both', 'alias', '/maxskill', '{}'::text[], '{"en":"Every skill learnt: the older /skill.","he":"כל הכישורים נלמדים: הפקודה הוותיקה ‎/skill.","es":"Todas las habilidades aprendidas: el /skill anterior."}'::jsonb, null, null, false, 0, false, 'full', 180),
  ('skill', '{}'::text[], null, 'character', 2, 'REUSE', 'on', 'both', 'chat', '/skill', array['/skill']::text[], '{"en":"Every skill of every job learnt, for your own character.","he":"כל הכישורים של כל המקצועות נלמדים, לדמות שלך.","es":"Todas las habilidades de todas las clases, para tu personaje."}'::jsonb, null, null, false, 0, false, 'full', 190),
  ('skills', '{}'::text[], null, 'character', 3, 'IMPLEMENT', 'on', 'both', 'server', '/skills [all | warrior | archer | rogue | mage | mine] [--to <name>]', array['/skills', '/skills mage', '/skills all --to Lykon']::text[], '{"en":"Every skill (the new skills, every tier) of every job, or of one job, learnt for free. Giving them to another character is an admin''s.","he":"כל הכישורים (הכישורים החדשים, כל הדרגות) של כל המקצועות, או של מקצוע אחד, נלמדים בחינם. לתת אותם לדמות אחרת: אדמין בלבד.","es":"Todas las habilidades (las nuevas, todos los rangos) de todas las clases, o de una, aprendidas gratis. Darlas a otro personaje es cosa de un admin."}'::jsonb, null, null, true, 0, false, 'full', 195),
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
  ('admin', '{}'::text[], null, 'character', 1, 'REUSE', 'on', 'both', 'chat', '/admin   |   /admin <code>', array['/admin']::text[], '{"en":"An ADMIN character is admin always, from the moment it enters the world (no code). /admin says so; the old code still answers yes there.","he":"דמות אדמין היא אדמין תמיד, מרגע הכניסה לעולם (בלי קוד). ‎/admin אומרת את זה; הקוד הישן עדיין עונה כן שם.","es":"Un personaje ADMIN es admin siempre, desde que entra al mundo (sin código). /admin lo dice; el código antiguo sigue respondiendo que sí."}'::jsonb, null, null, false, 0, false, 'basic', 340),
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
  ('checkdmg', '{}'::text[], null, 'monsters', 3, 'IMPLEMENT', 'on', 'both', 'client', '/checkdmg', array['/checkdmg']::text[], '{"en":"Your damage numbers now: the weapon as held, power, crit, attack speed, guard.","he":"מספרי הנזק שלך עכשיו: הנשק כפי שהוא מוחזק, עוצמה, קריטי, מהירות התקפה, הגנה.","es":"Tus números de daño ahora: el arma tal como se empuña, poder, crítico, velocidad de ataque, guardia."}'::jsonb, null, null, false, 0, false, 'basic', 560),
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
  ('warpmap', '{}'::text[], null, 'travel', 4, 'IMPLEMENT', 'on', 'both', 'server', '/warpmap', array['/warpmap']::text[], '{"en":"Summon every player of your zone (up to 50) to where you stand.","he":"זימון כל השחקנים באזור שלך (עד 50) למקום שבו את/ה עומד/ת.","es":"Convocar a todos los jugadores de tu zona (hasta 50) a donde estás."}'::jsonb, null, '{"en":"Moves every player of the zone at once.","he":"מזיז את כל שחקני האזור בבת אחת.","es":"Mueve a todos los jugadores de la zona a la vez."}'::jsonb, true, 10, false, 'full', 680),
  ('warparea', '{}'::text[], 'warpmap', 'travel', 4, 'ALIAS', 'on', 'both', 'alias', '/warparea', '{}'::text[], '{"en":"The players of your zone to you: /warpmap.","he":"שחקני האזור שלך אליך: ‎/warpmap.","es":"Los jugadores de tu zona hacia ti: /warpmap."}'::jsonb, null, null, false, 0, false, 'full', 690),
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
  ('specialevent', '{}'::text[], null, 'events', 4, 'IMPLEMENT', 'on', 'both', 'server', '/specialevent   |   /specialevent <event>   |   /specialevent cancel [event]   |   /specialevent daily <event> <on|off>   |   /specialevent status', array['/specialevent', '/specialevent golden_goose', '/specialevent tartarus', '/specialevent cancel', '/specialevent daily golden_goose off', '/specialevent status']::text[], '{"en":"The special events (Tartarus, the Golden Goose): with no words, the list in a window (state, today''s time, Start now, Cancel, the daily switch). With an event''s name: start it now, announced to every player. Each one also comes by itself once a day at a random hour.","he":"האירועים המיוחדים (טרטרוס, אווז הזהב): בלי מילים, הרשימה בחלון (מצב, השעה של היום, התחלה עכשיו, ביטול, המתג היומי). עם שם של אירוע: מתחיל עכשיו, עם הודעה לכל השחקנים. כל אירוע מגיע גם מעצמו פעם ביום בשעה אקראית.","es":"Los eventos especiales (Tártaro, la Oca de Oro): sin palabras, la lista en una ventana (estado, la hora de hoy, Empezar ahora, Cancelar, el interruptor diario). Con el nombre de un evento: empieza ahora, anunciado a todos. Cada uno llega también solo una vez al día a una hora al azar."}'::jsonb, null, '{"en":"Starts a world event for every player online.","he":"מתחיל אירוע עולמי לכל השחקנים המחוברים.","es":"Inicia un evento mundial para todos los jugadores conectados."}'::jsonb, true, 0, false, 'full', 810),
  ('eventstatus', '{}'::text[], null, 'events', 1, 'IMPLEMENT', 'on', 'both', 'server', '/eventstatus', array['/eventstatus']::text[], '{"en":"What runs now: the special events (with their time left), the countdown and the open party dungeons.","he":"מה רץ עכשיו: האירועים המיוחדים (עם הזמן שנשאר), הספירה לאחור ומבוכי הקבוצה הפתוחים.","es":"Lo que hay ahora: los eventos especiales (con el tiempo que queda), la cuenta atrás y las mazmorras de grupo abiertas."}'::jsonb, null, null, false, 2, false, 'basic', 820),
  ('startevent', '{}'::text[], null, 'events', 4, 'IMPLEMENT', 'on', 'both', 'server', '/startevent <exp|drop|drachma|boss|all> <x> [minutes] [message]   |   /startevent off [kind]   |   /startevent', array['/startevent exp 2 60 Double EXP weekend!', '/startevent all 1.5 120', '/startevent off', '/startevent']::text[], '{"en":"A rate event for the whole server: EXP, drops, drachmas or boss spoils x1.1 to x5 for a time (default 60 minutes), announced to every player. Off ends it; with no words: what runs.","he":"אירוע קצבים לכל השרת: ניסיון, שלל, דרכמות או שלל בוסים x1.1 עד x5 לזמן מוגדר (ברירת מחדל 60 דקות), עם הודעה לכל השחקנים. off מסיים; בלי מילים: מה רץ.","es":"Un evento de tasas para todo el servidor: EXP, botín, dracmas o botín de jefes x1.1 a x5 durante un tiempo (60 minutos por defecto), anunciado a todos. off lo termina; sin palabras: lo que hay."}'::jsonb, null, '{"en":"Changes what every player gets until it ends.","he":"משנה את מה שכל שחקן מקבל עד שהוא נגמר.","es":"Cambia lo que recibe cada jugador hasta que termine."}'::jsonb, true, 0, false, 'full', 830),
  ('endevent', '{}'::text[], null, 'events', 4, 'IMPLEMENT', 'on', 'both', 'server', '/endevent [exp|drop|drachma|boss|all]', array['/endevent', '/endevent exp']::text[], '{"en":"End the server-wide special events (of one kind, or all).","he":"סיום האירועים המיוחדים של כל השרת (מסוג אחד, או כולם).","es":"Terminar los eventos especiales de todo el servidor (de un tipo, o todos)."}'::jsonb, null, null, false, 0, false, 'full', 840),
  ('startmapevent', '{}'::text[], null, 'events', 4, 'IMPLEMENT', 'on', 'both', 'server', '/startmapevent <exp|drop|drachma|boss|all> <x> [minutes] [message]', array['/startmapevent exp 2 30 Hunt here!']::text[], '{"en":"A special event for your zone only (the players standing in it).","he":"אירוע מיוחד לאזור שלך בלבד (לשחקנים שעומדים בו).","es":"Un evento especial solo para tu zona (los jugadores que están en ella)."}'::jsonb, null, '{"en":"Changes what every player gets until it ends.","he":"משנה את מה שכל שחקן מקבל עד שהוא נגמר.","es":"Cambia lo que recibe cada jugador hasta que termine."}'::jsonb, true, 0, false, 'full', 850),
  ('stopmapevent', '{}'::text[], null, 'events', 4, 'IMPLEMENT', 'on', 'both', 'server', '/stopmapevent [kind]', array['/stopmapevent']::text[], '{"en":"End your zone''s special events.","he":"סיום האירועים המיוחדים של האזור שלך.","es":"Terminar los eventos especiales de tu zona."}'::jsonb, null, null, false, 0, false, 'full', 860),
  ('reloadevents', '{}'::text[], null, 'events', 5, 'NOT_APPLICABLE', 'na', 'both', 'none', '/reloadevents', '{}'::text[], '{"en":"Reload event configs.","he":"טעינה מחדש של הגדרות אירועים.","es":"Recargar la configuración de eventos."}'::jsonb, '{"en":"Events live in the database (/specialevent, /startevent); there are no event files to reload.","he":"האירועים נשמרים בבסיס הנתונים (‎/specialevent, ‎/startevent); אין קבצי אירועים לטעון מחדש.","es":"Los eventos viven en la base de datos (/specialevent, /startevent); no hay archivos de eventos que recargar."}'::jsonb, null, false, 0, false, 'full', 870),
  ('eventcancel', '{}'::text[], 'endevent', 'events', 4, 'ALIAS', 'on', 'both', 'alias', '/eventcancel [kind]', '{}'::text[], '{"en":"Cancel the special events: /endevent.","he":"ביטול האירועים המיוחדים: ‎/endevent.","es":"Cancelar los eventos especiales: /endevent."}'::jsonb, null, null, false, 0, false, 'full', 880),
  ('eventforceend', '{}'::text[], 'endevent', 'events', 6, 'ALIAS', 'on', 'both', 'alias', '/eventforceend [kind]', '{}'::text[], '{"en":"End every special event at once: /endevent.","he":"סיום כל האירועים המיוחדים מיד: ‎/endevent.","es":"Terminar todos los eventos especiales ya: /endevent."}'::jsonb, null, null, false, 0, false, 'full', 890),
  ('timer', '{}'::text[], null, 'events', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/timer', '{}'::text[], '{"en":"A private countdown.","he":"ספירה לאחור פרטית.","es":"Una cuenta atrás privada."}'::jsonb, '{"en":"The game has no such system, and one is not invented for a command.","he":"אין במשחק מערכת כזאת, ולא ממציאים מערכת בשביל פקודה.","es":"El juego no tiene ese sistema y no se inventa uno para un comando."}'::jsonb, null, false, 0, false, 'full', 900),
  ('timermap', '{}'::text[], null, 'events', 3, 'NOT_APPLICABLE', 'na', 'both', 'none', '/timermap', '{}'::text[], '{"en":"A countdown for one zone.","he":"ספירה לאחור לאזור אחד.","es":"Una cuenta atrás para una zona."}'::jsonb, '{"en":"The chat is one global channel, not per map. Use /mute <name> <minutes>.","he":"הצ׳אט הוא ערוץ גלובלי אחד, לא לפי מפה. אפשר ‎/mute <שם> <דקות>.","es":"El chat es un solo canal global, no por mapa. Usa /mute <nombre> <minutos>."}'::jsonb, null, false, 0, false, 'full', 910),
  ('timerall', '{}'::text[], null, 'events', 4, 'IMPLEMENT', 'on', 'both', 'server', '/timerall <seconds> [label]', array['/timerall 300 The gate opens', '/timerall 0']::text[], '{"en":"A countdown every online player sees, ending at the server''s time (5 seconds to 1 hour).","he":"ספירה לאחור שכל שחקן מחובר רואה, שמסתיימת לפי שעון השרת (5 שניות עד שעה).","es":"Una cuenta atrás que ve cada jugador conectado, hasta la hora del servidor (5 segundos a 1 hora)."}'::jsonb, null, null, false, 5, false, 'full', 920),
  ('notice', '{}'::text[], null, 'events', 2, 'IMPLEMENT', 'on', 'both', 'server', '/notice <text>', array['/notice The oracle speaks: the gate is opening.']::text[], '{"en":"An announcement to every online player, sent by the server under your name.","he":"הודעה לכל שחקן מחובר, נשלחת מהשרת תחת השם שלך.","es":"Un anuncio a cada jugador conectado, enviado por el servidor con tu nombre."}'::jsonb, null, null, false, 5, false, 'full', 930),
  ('servermessage', '{}'::text[], null, 'events', 4, 'IMPLEMENT', 'on', 'both', 'server', '/servermessage <text>', array['/servermessage The server restarts in 10 minutes']::text[], '{"en":"An announcement every player sees as a banner and in the chat.","he":"הודעה שכל שחקן רואה כבאנר ובצ׳אט.","es":"Un anuncio que cada jugador ve como cartel y en el chat."}'::jsonb, null, null, false, 10, false, 'full', 940),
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
  ('exprate', '{}'::text[], null, 'quests', 5, 'IMPLEMENT', 'on', 'both', 'server', '/exprate <x> [minutes]   |   /exprate 1', array['/exprate 2 60', '/exprate 1']::text[], '{"en":"The EXP multiplier for everyone for a time (a special event of EXP; 1 ends it).","he":"מכפיל הניסיון לכולם לזמן מוגדר (אירוע מיוחד של ניסיון; 1 מסיים).","es":"El multiplicador de EXP para todos durante un tiempo (un evento especial de EXP; 1 lo termina)."}'::jsonb, null, '{"en":"Changes what every player gets until it ends.","he":"משנה את מה שכל שחקן מקבל עד שהוא נגמר.","es":"Cambia lo que recibe cada jugador hasta que termine."}'::jsonb, true, 0, false, 'full', 1100),
  ('mesorate', '{}'::text[], null, 'quests', 5, 'IMPLEMENT', 'on', 'both', 'server', '/mesorate <x> [minutes]   |   /mesorate 1', array['/mesorate 2 60', '/mesorate 1']::text[], '{"en":"The drachma multiplier for everyone for a time (1 ends it).","he":"מכפיל הדרכמות לכולם לזמן מוגדר (1 מסיים).","es":"El multiplicador de dracmas para todos durante un tiempo (1 lo termina)."}'::jsonb, null, '{"en":"Changes what every player gets until it ends.","he":"משנה את מה שכל שחקן מקבל עד שהוא נגמר.","es":"Cambia lo que recibe cada jugador hasta que termine."}'::jsonb, true, 0, false, 'full', 1110),
  ('droprate', '{}'::text[], null, 'quests', 5, 'IMPLEMENT', 'on', 'both', 'server', '/droprate <x> [minutes]   |   /droprate 1', array['/droprate 2 60', '/droprate 1']::text[], '{"en":"The drop multiplier for everyone for a time (1 ends it).","he":"מכפיל השלל לכולם לזמן מוגדר (1 מסיים).","es":"El multiplicador de botín para todos durante un tiempo (1 lo termina)."}'::jsonb, null, '{"en":"Changes what every player gets until it ends.","he":"משנה את מה שכל שחקן מקבל עד שהוא נגמר.","es":"Cambia lo que recibe cada jugador hasta que termine."}'::jsonb, true, 0, false, 'full', 1120),
  ('bossdroprate', '{}'::text[], null, 'quests', 5, 'IMPLEMENT', 'on', 'both', 'server', '/bossdroprate <x> [minutes]   |   /bossdroprate 1', array['/bossdroprate 2 60', '/bossdroprate 1']::text[], '{"en":"The boss spoils multiplier for everyone for a time (1 ends it).","he":"מכפיל שלל הבוסים לכולם לזמן מוגדר (1 מסיים).","es":"El multiplicador de botín de jefes para todos durante un tiempo (1 lo termina)."}'::jsonb, null, '{"en":"Changes what every player gets until it ends.","he":"משנה את מה שכל שחקן מקבל עד שהוא נגמר.","es":"Cambia lo que recibe cada jugador hasta que termine."}'::jsonb, true, 0, false, 'full', 1130),
  ('questrate', '{}'::text[], null, 'quests', 5, 'DISABLE', 'off', 'both', 'none', '/questrate', '{}'::text[], '{"en":"Change the quest reward multiplier.","he":"שינוי מכפיל תגמולי המשימות.","es":"Cambiar el multiplicador de recompensas de misión."}'::jsonb, '{"en":"Quest EXP is EXP: /exprate (or /startevent exp) raises it too.","he":"ניסיון ממשימות הוא ניסיון: ‎/exprate (או ‎/startevent exp) מעלה גם אותו.","es":"La EXP de misiones es EXP: /exprate (o /startevent exp) también la sube."}'::jsonb, null, false, 0, false, 'full', 1140),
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
delete from private.gm_commands where name not in ('cmd', 'w', 'r', 'help', 'ignore', 'unignore', 'ignored', 'level', 'levelpro', 'job', 'setstat', 'maxstat', 'max', 'hpmp', 'maxhpmp', 'sp', 'ap', 'maxskill', 'skill', 'skills', 'resetskill', 'buff', 'buffmap', 'debuff', 'heal', 'healperson', 'healmap', 'recharge', 'fame', 'face', 'hair', 'fly', 'angel', 'code', 'admin', 'item', 'drop', 'proitem', 'seteqstat', 'givedrachma', 'givems', 'givenx', 'givevp', 'giverp', 'gmshop', 'itemvac', 'forcevac', 'loot', 'setslot', 'clearslot', 'search', 'spawn', 'killall', 'kill', 'killmap', 'mobskill', 'checkdmg', 'bomb', 'zakum', 'horntail', 'pinkbean', 'pap', 'pianus', 'cake', 'warp', 'tp', 'warpto', 'warphere', 'warpmap', 'warparea', 'warpworld', 'whereami', 'pos', 'inmap', 'mapplayers', 'openportal', 'closeportal', 'reloadmap', 'cleardrops', 'music', 'night', 'specialevent', 'eventstatus', 'startevent', 'endevent', 'startmapevent', 'stopmapevent', 'reloadevents', 'eventcancel', 'eventforceend', 'timer', 'timermap', 'timerall', 'notice', 'servermessage', 'npc', 'playernpc', 'playernpcremove', 'pnpc', 'pnpcremove', 'pmob', 'pmobremove', 'spawnwave', 'bossphase', 'testloot', 'testpq', 'arenareset', 'startquest', 'completequest', 'resetquest', 'exprate', 'mesorate', 'droprate', 'bossdroprate', 'questrate', 'travelrate', 'fishrate', 'togglecoupon', 'supplyratecoupon', 'ban', 'unban', 'bans', 'flags', 'confirm', 'jail', 'unjail', 'dc', 'dcall', 'hide', 'unhide', 'mute', 'unmute', 'mutemap', 'monitor', 'monitors', 'getacc', 'setgmlevel', 'commandstatus', 'auditcommand', 'showsessions', 'saveall', 'shutdown', 'debug', 'devtest', 'set', 'showpackets', 'showmovelife', 'iplist', 'reloaddrops', 'reloadshops', 'reloadportals', 'clearquest', 'clearquestcache', 'addchannel', 'removechannel', 'addworld', 'removeworld');
-- gm_registry:end
