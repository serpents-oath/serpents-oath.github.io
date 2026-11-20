-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: THE TARTARUS SPECIAL EVENT (Roy 19.11: "build the TARTARUS special boss event"; the spec:
-- SerpentsOath_TARTARUS_Special_Event_Implementation.md and section E of the GM commands spec). The game:
-- js/online/events/tartarus/* (core.js keeps the same numbers; tests/tartarus_sql.mjs checks the two agree), the doc:
-- docs/tartarus_event.md. One server-side state machine; the server is the source of truth for the site, the clock, the
-- ten, the boss's hit points (the damage the chosen report, each report capped), the hands, the phases, the shield's
-- anchors, the seal, the completion and the rewards. Everything is in tables with timestamps: nothing lives in memory, so
-- a restart of the server loses nothing, and every transition happens under the event row's lock the first time any page
-- asks after its time (there is no server process here: the rules live in Postgres, server/README.md).
--
--   private.online_config 'tartarus'      the numbers (core.js TT, SITES, LVW, REWARD) and the site catalog
--   private.tartarus_events               one row per event. state: announced -> active -> defeated | failed | cancelled.
--                                         A unique index allows ONE live event (announced or active) at a time.
--   private.tartarus_attendees            who stood in the staging ring (their page's word every few seconds), and of
--                                         them the chosen (selected, slot 0..9), their heartbeats, damage and reward right
--   private.tartarus_rewards / _premium   the rewards: one row per event and character (the key makes a second
--                                         impossible), the premium drops one row per event and slot, one per character
--   private.tartarus_log                  the audit and the telemetry (who started it, the site, the lock seed, the chosen,
--                                         phases, hands, the outcome, every reward and claim)
--
--   The framework / the GM command calls (never a player):
--   private.tartarus_start(p_uid, p_char, p_opts)   IDLE -> ANNOUNCED: picks the site (never one of the last 3 used), the seed,
--        tells every page ('tartarus' on chat:global). Asked again while one is live it answers that one ({existing: true}):
--        a second cannot be made. p_opts: {site, notice_s (>= 10: a test), force (skip the cooldown)}. Answers the params
--        for the framework's event row ({ok, id, site, x, z, seed, announced_at, lock_at, fight_at ...}).
--   private.tartarus_cancel(p_uid, p_char, p_reason)  a live event -> cancelled: no reward is ever rolled for it.
--   public.tartarus_admin_start(p_char, p_opts) / public.tartarus_admin_cancel(p_char)   the same for an ADMIN's page
--        (private.require_admin; notice_s only when the config's allow_test is on).
--
--   Every page:
--   tartarus_state(p_char)                the event now (or the one that ended a moment ago), as a page needs it
--   tartarus_attend(p_char, x, z, alive)  while announced: "I stand here" (inside the ring -> may be chosen); while active:
--                                         a chosen one's heartbeat
--   tartarus_hit(p_char, p_event, p_hand, p_dmg)   a chosen one's damage on a hand (0..5) or a chain anchor (6, 7) since the
--        last report: taken up to her allowance, the hand's hit points, and the next phase gate. The pool stops at every
--        gate for phase_hold_s; from phase III the Chains of Erebus shield the hands for at most shield.max_s of every
--        shield.every_s unless both anchors break; the last seal_frac of the pool is the hands' own (The Final Seal).
--   tartarus_claim / tartarus_ack         the reward of one who was chosen and there at the end: rolled once, the same row
--                                         ever after; acknowledged once (its items written as grants for the anticheat)
--   tartarus_grab / tartarus_ack_premium  a premium drop in the arena: the first eligible one to reach it has it, one each
--   tartarus_pending(p_char)              rewards rolled or grabbed but not acknowledged (a page that dropped in between)
--   tartarus_leave(p_char, p_event)       a chosen one walks away (her place stays hers: nobody takes it)
--
-- The lock (LOCK_AND_SELECT): of the characters whose page said "inside the ring, alive" within attend_fresh_s before
-- the lock, one per account, at most max_participants, ordered by sha256(lock seed || character id): the seed is drawn at
-- the lock (nobody can know it before) and kept in the log (anyone can check the order afterwards). Fewer than
-- min_participants: the event is cancelled (no_attendees). The roster never grows after the lock: a reconnect finds its
-- own place, and there is no path to an 11th.
-- What a forged page can do: say it stands in the ring when it does not (positions are the pages' own in this game), and
-- report damage up to its level's allowance. It cannot take a second place, be added after the lock, be rewarded without
-- being chosen and present, be rewarded twice, or take two premium drops.
-- Errors (raised): NOT_SIGNED_IN, NOT_FOUND, NO_EVENT, NOT_CHOSEN, NOT_ACTIVE, HIT_INVALID, NOT_DONE, NOT_ELIGIBLE,
--   GEAR_INVALID. Refusals come back as {ok: false, code}: COOLDOWN, NO_SITE, SLOT_TAKEN, ALREADY_HAVE, WINDOW_OVER.
-- Rollback: nothing else calls this file; without a start no row is ever made. It can be run again.
-- Roy 20.11 ("Lower the boss's HP, make it low regardless of level. It should take 3 minutes to kill him"): base_hp 1.4e9,
-- hp_exp 1.15 on the party's size only, hand_exp 1 (a small party's hands are bigger), target 120-240 s. Running this file
-- again writes the whole 'tartarus' config row anew (on conflict ... do update), so an older row takes the new numbers.
-- Paste it after 20261224100000_gm_admin_events.sql.
-- =====================================================================================================================

insert into private.online_config (key, value) values ('tartarus', '{
  "notice_s": 300, "erupt_s": 14, "max_participants": 10, "min_participants": 1, "arena_r": 30, "staging_r": 30,
  "attend_fresh_s": 15, "grace_s": 120, "level": 200, "ref_dps": 1965000, "base_hp": 1400000000, "hp_exp": 1.15,
  "level_scale": true, "cap_mul": 3, "burst_s": 25, "hit_max": 4000000000,
  "phases": [1, 0.75, 0.5, 0.25], "phase_hold_s": 6,
  "hands": 6, "hands_by_phase": [3, 4, 4, 5], "hand_hp_frac": 0.035, "hand_exp": 1, "hand_respawn_s": 14,
  "shield": {"first_s": 8, "every_s": 50, "max_s": 18, "anchors": 2, "anchor_hp_frac": 0.011},
  "seal": {"frac": 0.08, "window_s": 45},
  "fight_max_s": 1200, "loot_window_s": 120, "restore_s": 15, "cooldown_s": 900, "site_recent": 3, "premium_share": 0.3,
  "target_min_s": 120, "target_max_s": 240, "allow_test": false,
  "lvw": [[1, 0.0000215], [20, 0.0001664], [40, 0.001005], [60, 0.005286], [80, 0.02586], [100, 0.121], [120, 0.1912], [140, 0.2954],
          [160, 0.449], [180, 0.6736], [200, 1], [220, 1.472], [240, 2.15], [260, 3.123], [280, 4.511], [300, 6.487]],
  "sites": [
    {"id": "dodona_w", "x": -3200, "z": -2950}, {"id": "thebai_se", "x": -150, "z": -850}, {"id": "iolkos_n", "x": 950, "z": -3600},
    {"id": "olympia_s", "x": -2150, "z": 1400}, {"id": "heroes_e", "x": 1850, "z": -1200}, {"id": "olympus_w", "x": -1700, "z": -4200},
    {"id": "naupaktos_ne", "x": -1950, "z": -400}, {"id": "larisa_ne", "x": -400, "z": -3000}, {"id": "argos_se", "x": -600, "z": 1300},
    {"id": "kastoria_ne", "x": -2900, "z": -4200}
  ],
  "reward": {
    "exp_by_level": [[30, 10400], [60, 56400], [100, 379000], [150, 864000], [999, 1446000]],
    "drachma": 20000,
    "loot": {
      "etc": [["relic", 1, 4, 8], ["cm_ichor", 0.7, 3, 6], ["cm_adamant", 0.7, 2, 5], ["golden_apple", 0.2, 1, 1], ["cm_phoenix", 0.06, 1, 1], ["cm_titan_ember", 0.05, 1, 1]],
      "potions": [["potion_hp8", 1, 4, 6], ["potion_mp8", 0.9, 3, 5]],
      "gear": {"lvl": [180, 200], "chance": 1, "rarity": {"common": 0.6, "rare": 0.28, "epic": 0.1, "legendary": 0.02}}
    },
    "premium": [["cm_titan_ember", 1, 3], ["cm_phoenix", 1, 3], ["cm_adamant", 8, 3], ["golden_apple", 2, 2]]
  }
}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

-- ---------------------------------------------------------------------------------------------------------------------
-- tables
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.tartarus_events (
  id           uuid primary key default gen_random_uuid(),
  state        text not null default 'announced' check (state in ('announced', 'active', 'defeated', 'failed', 'cancelled')),
  site         text not null,
  x            numeric not null,
  z            numeric not null,
  seed         int not null,
  lock_seed    uuid,                       -- drawn at the lock: the order of the draw (sha256(lock_seed || character id))
  by_account   uuid,
  by_char      uuid,
  test         boolean not null default false,
  announced_at timestamptz not null default now(),
  lock_at      timestamptz not null,
  locked_at    timestamptz,                -- when the lock really ran (the first call after lock_at)
  fight_at     timestamptz not null,
  done_at      timestamptz,
  end_reason   text,
  n            int not null default 0,     -- the chosen
  boss_hp      bigint not null default 0,
  dmg          bigint not null default 0,
  phase        int not null default 0,
  phase_at     jsonb not null default '[null, null, null, null]'::jsonb,   -- epoch seconds each phase began
  gate_until   timestamptz,
  hands        jsonb not null default '[]'::jsonb,                          -- [{hp, mx, dn}] dn: epoch s it is back; 0 up; -1 gone
  shield       jsonb not null default '{"idx": -1, "a": [0, 0], "mx": 0}'::jsonb,
  seal_at      timestamptz,
  seal_n       int,
  seal_fails   int not null default 0,
  touched_at   timestamptz not null default now()
);
create unique index if not exists tartarus_one_live on private.tartarus_events ((true)) where state in ('announced', 'active');
create index if not exists tartarus_events_recent on private.tartarus_events (announced_at desc);

create table if not exists private.tartarus_attendees (
  event_id     uuid not null references private.tartarus_events (id) on delete cascade,
  character_id uuid not null,
  account_id   uuid not null,
  level        int not null default 1,
  x            numeric, z numeric,
  in_zone      boolean not null default false,
  alive        boolean not null default true,
  first_at     timestamptz not null default now(),
  seen_at      timestamptz not null default now(),
  selected     boolean not null default false,
  slot         int,
  last_beat    timestamptz,
  left_at      timestamptz,
  dmg          bigint not null default 0,
  refused      bigint not null default 0,
  credit       numeric not null default 0,
  credit_at    timestamptz,
  eligible     boolean not null default false,
  primary key (event_id, character_id)
);
create index if not exists tartarus_attendees_char on private.tartarus_attendees (character_id);

create table if not exists private.tartarus_rewards (
  event_id     uuid not null references private.tartarus_events (id) on delete cascade,
  character_id uuid not null,
  reward       jsonb not null,
  created_at   timestamptz not null default now(),
  acked_at     timestamptz,
  gear_id      text,
  primary key (event_id, character_id)
);
create index if not exists tartarus_rewards_char on private.tartarus_rewards (character_id) where acked_at is null;

create table if not exists private.tartarus_premium (
  event_id     uuid not null references private.tartarus_events (id) on delete cascade,
  slot         int not null,
  item         text not null,
  count        int not null check (count > 0),
  taken_by     uuid,
  taken_at     timestamptz,
  acked_at     timestamptz,
  primary key (event_id, slot)
);
create unique index if not exists tartarus_premium_one_each on private.tartarus_premium (event_id, taken_by) where taken_by is not null;

create table if not exists private.tartarus_log (
  id           bigserial primary key,
  event_id     uuid,
  character_id uuid,
  event        text not null,
  detail       jsonb not null default '{}'::jsonb,
  at           timestamptz not null default now()
);
create index if not exists tartarus_log_event on private.tartarus_log (event_id, id);

alter table private.tartarus_events enable row level security;
alter table private.tartarus_attendees enable row level security;
alter table private.tartarus_rewards enable row level security;
alter table private.tartarus_premium enable row level security;
alter table private.tartarus_log enable row level security;
revoke all on private.tartarus_events, private.tartarus_attendees, private.tartarus_rewards, private.tartarus_premium, private.tartarus_log from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.tartarus_cfg() returns jsonb
language sql stable security definer set search_path = ''
as $$ select coalesce((select value from private.online_config where key = 'tartarus'), '{}'::jsonb) $$;

create or replace function private.tartarus_num(p_key text, p_def numeric) returns numeric
language sql stable security definer set search_path = ''
as $$ select coalesce((private.tartarus_cfg() ->> p_key)::numeric, p_def) $$;

create or replace function private.tartarus_note(p_event uuid, p_char uuid, p_what text, p_detail jsonb default '{}'::jsonb) returns void
language sql volatile security definer set search_path = ''
as $$ insert into private.tartarus_log (event_id, character_id, event, detail) values (p_event, p_char, left(p_what, 32), coalesce(p_detail, '{}'::jsonb)) $$;

-- what a character of a level adds (1 at level 200): log-linear between the config's rows (core.js levelW)
create or replace function private.tartarus_level_w(p_level int) returns numeric
language plpgsql stable security definer set search_path = ''
as $$
declare T jsonb := private.tartarus_cfg() -> 'lvw'; L numeric := greatest(1, least(300, coalesce(p_level, 1))); i int; a numeric; wa numeric; b numeric; wb numeric;
begin
  if jsonb_typeof(T) is distinct from 'array' or jsonb_array_length(T) < 2 then return 1; end if;
  for i in 1 .. jsonb_array_length(T) - 1 loop
    b := (T #>> array[i::text, '0'])::numeric;
    if L <= b then
      a := (T #>> array[(i - 1)::text, '0'])::numeric; wa := (T #>> array[(i - 1)::text, '1'])::numeric; wb := (T #>> array[i::text, '1'])::numeric;
      return exp(ln(wa) + (ln(wb) - ln(wa)) * (L - a) / (b - a));
    end if;
  end loop;
  return (T #>> array[(jsonb_array_length(T) - 1)::text, '1'])::numeric;
end $$;

-- the boss's hit points for the chosen (core.js bossHpFor): base_hp x (sum of their weights / max) x (n / max) ^ (hp_exp - 1),
-- to the hundred (Roy 20.11, "3 minutes at any level": the levels count linearly, hp_exp works on the party's size alone)
create or replace function private.tartarus_boss_hp(p_event uuid) returns bigint
language sql stable security definer set search_path = ''
as $$
  select greatest(1000, (round(private.tartarus_num('base_hp', 1400000000)
           * (case when coalesce((private.tartarus_cfg() ->> 'level_scale')::boolean, true) then sum(private.tartarus_level_w(a.level)) else count(*)::numeric end)
           / private.tartarus_num('max_participants', 10)
           * power(least(count(*)::numeric, private.tartarus_num('max_participants', 10)) / private.tartarus_num('max_participants', 10),
                   private.tartarus_num('hp_exp', 1.15) - 1) / 100) * 100))::bigint
    from private.tartarus_attendees a where a.event_id = p_event and a.selected
$$;

-- how many hands are up in a phase for a party of n (core.js handsFor / sealHandsFor)
create or replace function private.tartarus_hands_for(p_phase int, p_n int) returns int
language sql stable security definer set search_path = ''
as $$ select greatest(1, least(private.tartarus_num('hands', 6)::int - 1,
         round((private.tartarus_cfg() #>> array['hands_by_phase', p_phase::text])::numeric * (0.4 + 0.06 * least(private.tartarus_num('max_participants', 10), p_n)))::int)) $$;
create or replace function private.tartarus_seal_hands(p_n int) returns int
language sql stable security definer set search_path = ''
as $$ select greatest(2, least(private.tartarus_num('hands', 6)::int, round(private.tartarus_num('hands', 6) * (0.4 + 0.06 * least(private.tartarus_num('max_participants', 10), p_n)))::int)) $$;

-- the hands that are up now (core.js activeHands): in the seal, every standing one; else the first `want` standing ones in the
-- phase's order
create or replace function private.tartarus_active(p_hands jsonb, p_phase int, p_n int, p_now numeric, p_seal boolean) returns int[]
language plpgsql stable security definer set search_path = ''
as $$
declare out_ int[] := '{}'; H int := jsonb_array_length(p_hands); want int; k int; i int; dn numeric;
begin
  if p_seal then
    for i in 0 .. H - 1 loop
      if (p_hands #>> array[i::text, 'dn'])::numeric = 0 and (p_hands #>> array[i::text, 'hp'])::numeric > 0 then out_ := out_ || i; end if;
    end loop;
    return out_;
  end if;
  want := private.tartarus_hands_for(p_phase, p_n);
  for k in 0 .. H - 1 loop
    exit when coalesce(array_length(out_, 1), 0) >= want;
    i := (k + p_phase * 2) % H; dn := (p_hands #>> array[i::text, 'dn'])::numeric;
    if dn >= 0 and dn <= p_now then out_ := out_ || i; end if;
  end loop;
  return out_;
end $$;

-- the event as a page sees it (times in ms of the server's clock). p_char: the asker's character (her own part), or null
create or replace function private.tartarus_view(p_event uuid, p_char uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare e private.tartarus_events; ms numeric; me jsonb := null; act int[]; sh jsonb; S jsonb; p3 numeric; u numeric; idx int; into_ numeric; now_s numeric := extract(epoch from now());
begin
  select * into e from private.tartarus_events where id = p_event;
  if not found then return jsonb_build_object('ok', true, 'event', null, 'now', (now_s * 1000)::bigint); end if;
  act := case when e.state = 'active' and now() >= e.fight_at and (e.gate_until is null or e.gate_until <= now())
              then private.tartarus_active(e.hands, e.phase, e.n, now_s, e.seal_at is not null) else '{}'::int[] end;
  -- the shield by the clock (core.js shieldAt), down early when both anchors of this window are broken
  S := private.tartarus_cfg() -> 'shield'; sh := jsonb_build_object('up', false, 'idx', -1, 'a', e.shield -> 'a', 'mx', e.shield -> 'mx');
  p3 := (e.phase_at ->> 2)::numeric;
  if e.state = 'active' and p3 is not null and e.seal_at is null then
    u := now_s - p3 - (S ->> 'first_s')::numeric;
    if u >= 0 then
      idx := floor(u / (S ->> 'every_s')::numeric)::int; into_ := u - idx * (S ->> 'every_s')::numeric;
      sh := jsonb_build_object('idx', idx, 'mx', e.shield -> 'mx',
        'a', case when (e.shield ->> 'idx')::int = idx then e.shield -> 'a' else jsonb_build_array(e.shield -> 'mx', e.shield -> 'mx') end,
        'up', into_ < (S ->> 'max_s')::numeric and not ((e.shield ->> 'idx')::int = idx and (e.shield #>> '{a,0}')::numeric <= 0 and (e.shield #>> '{a,1}')::numeric <= 0),
        'until', ((p3 + (S ->> 'first_s')::numeric + idx * (S ->> 'every_s')::numeric + (S ->> 'max_s')::numeric) * 1000)::bigint);
    end if;
  end if;
  if p_char is not null then
    select jsonb_build_object('attending', a.in_zone, 'selected', a.selected, 'slot', a.slot, 'eligible', a.eligible, 'dmg', a.dmg,
             'premium', (select p.slot from private.tartarus_premium p where p.event_id = e.id and p.taken_by = p_char),
             'rewarded', exists (select 1 from private.tartarus_rewards r where r.event_id = e.id and r.character_id = p_char))
      into me from private.tartarus_attendees a where a.event_id = e.id and a.character_id = p_char;
  end if;
  return jsonb_build_object('ok', true, 'now', (now_s * 1000)::bigint, 'id', e.id, 'state', e.state, 'site', e.site, 'x', e.x, 'z', e.z, 'seed', e.seed,
    'test', e.test, 'announced_at', (extract(epoch from e.announced_at) * 1000)::bigint, 'lock_at', (extract(epoch from e.lock_at) * 1000)::bigint,
    'fight_at', (extract(epoch from e.fight_at) * 1000)::bigint, 'done_at', (extract(epoch from e.done_at) * 1000)::bigint, 'end_reason', e.end_reason,
    'n', e.n, 'boss_hp', e.boss_hp, 'hp_left', greatest(0, e.boss_hp - e.dmg), 'phase', e.phase, 'phase_at', e.phase_at,
    'gate_until', (extract(epoch from e.gate_until) * 1000)::bigint, 'hands', e.hands, 'active', to_jsonb(act), 'shield', sh,
    'seal', case when e.seal_at is null then null else jsonb_build_object('at', (extract(epoch from e.seal_at) * 1000)::bigint, 'n', e.seal_n, 'fails', e.seal_fails) end,
    'attendees', (select count(*) from private.tartarus_attendees a where a.event_id = e.id and a.in_zone and a.seen_at > now() - make_interval(secs => private.tartarus_num('attend_fresh_s', 15))),
    'roster', coalesce((select jsonb_agg(jsonb_build_object('id', a.character_id, 'name', c.name, 'level', a.level, 'slot', a.slot, 'alive', a.alive,
        'here', a.left_at is null and a.last_beat > now() - make_interval(secs => 20), 'eligible', a.eligible) order by a.slot)
      from private.tartarus_attendees a join public.characters c on c.id = a.character_id where a.event_id = e.id and a.selected), '[]'::jsonb),
    'premium', case when e.state = 'defeated' then coalesce((select jsonb_agg(jsonb_build_object('slot', p.slot, 'item', p.item, 'n', p.count, 'taken', p.taken_by is not null,
        'by', (select c.name from public.characters c where c.id = p.taken_by)) order by p.slot) from private.tartarus_premium p where p.event_id = e.id), '[]'::jsonb) else '[]'::jsonb end,
    'me', me);
end $$;

-- every page is told (only the server writes 'tartarus' on chat:global): what happened and the event as everyone may see it
-- The special events' frame (20261225100000_special_events.sql) holds one live run at a time: when this event is over by its
-- own rules (sealed, failed, nobody in the ring) the frame's run of it is ended too, so the next special is not kept waiting.
-- (Not while the frame itself is telling us to stop: private.tartarus_hook sets tartarus.in_hook for its transaction.)
drop function if exists private.tartarus_tell(uuid, text);
create or replace function private.tartarus_tell(p_event uuid, p_what text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare fid bigint; st text;
begin
  perform realtime.send(private.tartarus_view(p_event) || jsonb_build_object('k', p_what), 'tartarus', 'chat:global', true);
  if p_what in ('cancel', 'failed', 'defeated') and coalesce(current_setting('tartarus.in_hook', true), '') = '' and to_regclass('private.special_events') is not null then
    execute $q$ select s.id from private.special_events s where s.event_id = 'tartarus' and s.state in ('announced', 'running') and s.params ->> 'tartarus_id' = $1 limit 1 $q$ into fid using p_event::text;
    if fid is not null then
      select t.state into st from private.tartarus_events t where t.id = p_event;
      execute 'select private.special_event_finish($1, $2, $3, null)' using fid, 'ended', case st when 'defeated' then 'sealed' when 'failed' then 'failed' else 'cancelled' end;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- the state machine's clock: every transition that is due, under the row's lock. Returns the row as it now stands.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.tartarus_tick(p_event uuid) returns private.tartarus_events
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.tartarus_events; C jsonb := private.tartarus_cfg(); ls uuid; n_ int; hp bigint; hmx bigint; H jsonb := '[]'::jsonb; i int; k int; sum_ numeric;
  now_s numeric := extract(epoch from now());
begin
  select * into e from private.tartarus_events where id = p_event for update;
  if not found then return null; end if;
  -- LOCK_AND_SELECT
  if e.state = 'announced' and now() >= e.lock_at then
    ls := gen_random_uuid();
    with pool as (
      select distinct on (a.account_id) a.character_id
        from private.tartarus_attendees a
       where a.event_id = e.id and a.in_zone and a.alive
         and a.seen_at >= e.lock_at - make_interval(secs => coalesce((C ->> 'attend_fresh_s')::numeric, 15))
       order by a.account_id, a.seen_at desc, a.character_id),
    ranked as (select p.character_id, row_number() over (order by sha256(convert_to(ls::text || p.character_id::text, 'UTF8')), p.character_id) as rn from pool p)
    update private.tartarus_attendees a set selected = true, slot = r.rn - 1, last_beat = now(), left_at = null
      from ranked r where a.event_id = e.id and a.character_id = r.character_id and r.rn <= coalesce((C ->> 'max_participants')::int, 10);
    get diagnostics n_ = row_count;
    if n_ < coalesce((C ->> 'min_participants')::int, 1) then
      update private.tartarus_attendees set selected = false, slot = null where event_id = e.id;
      update private.tartarus_events set state = 'cancelled', done_at = now(), end_reason = 'no_attendees', lock_seed = ls, locked_at = now(), touched_at = now() where id = e.id returning * into e;
      perform private.tartarus_note(e.id, null, 'cancelled', jsonb_build_object('why', 'no_attendees', 'n', n_));
      perform private.tartarus_tell(e.id, 'cancel');
      return e;
    end if;
    update private.tartarus_events set n = n_ where id = e.id;
    -- a hand's hit points (core.js handHpFor): a small party's are bigger, (max / n) ^ hand_exp times the share of ten
    hp := private.tartarus_boss_hp(e.id);
    hmx := greatest(1, round(hp * coalesce((C ->> 'hand_hp_frac')::numeric, 0.035)
             * power(coalesce((C ->> 'max_participants')::numeric, 10) / greatest(1, least(coalesce((C ->> 'max_participants')::numeric, 10), n_)),
                     coalesce((C ->> 'hand_exp')::numeric, 1))))::bigint;
    for i in 1 .. coalesce((C ->> 'hands')::int, 6) loop H := H || jsonb_build_array(jsonb_build_object('hp', hmx, 'mx', hmx, 'dn', 0)); end loop;
    update private.tartarus_events set state = 'active', lock_seed = ls, locked_at = now(), n = n_, boss_hp = hp, dmg = 0, phase = 0,
        phase_at = jsonb_build_array(extract(epoch from fight_at), null, null, null), hands = H,
        shield = jsonb_build_object('idx', -1, 'a', jsonb_build_array(0, 0), 'mx', greatest(1, round(hp * coalesce((C #>> '{shield,anchor_hp_frac}')::numeric, 0.011)))::bigint),
        touched_at = now()
      where id = e.id returning * into e;
    perform private.tartarus_note(e.id, null, 'lock', jsonb_build_object('lock_seed', ls, 'n', n_, 'boss_hp', hp, 'late_s', round(extract(epoch from (now() - e.lock_at))::numeric, 1),
      'pool', (select count(distinct a.account_id) from private.tartarus_attendees a where a.event_id = e.id and a.in_zone and a.alive and a.seen_at >= e.lock_at - make_interval(secs => coalesce((C ->> 'attend_fresh_s')::numeric, 15))),
      'chosen', (select jsonb_agg(jsonb_build_object('c', a.character_id, 'slot', a.slot, 'level', a.level) order by a.slot) from private.tartarus_attendees a where a.event_id = e.id and a.selected)));
    perform private.tartarus_tell(e.id, 'lock');
  end if;
  if e.state = 'active' then
    -- The Final Seal: a window missed heals the hands still standing (the broken stay broken)
    if e.seal_at is not null then
      k := floor(extract(epoch from (now() - e.seal_at)) / coalesce((C #>> '{seal,window_s}')::numeric, 45))::int;
      if k > e.seal_fails then
        H := e.hands; sum_ := 0;
        for i in 0 .. jsonb_array_length(H) - 1 loop
          if (H #>> array[i::text, 'dn'])::numeric = 0 and (H #>> array[i::text, 'hp'])::numeric > 0 then
            H := jsonb_set(H, array[i::text, 'hp'], H #> array[i::text, 'mx']); sum_ := sum_ + (H #>> array[i::text, 'mx'])::numeric;
          end if;
        end loop;
        update private.tartarus_events set hands = H, dmg = boss_hp - sum_::bigint, seal_fails = k where id = e.id returning * into e;
        perform private.tartarus_note(e.id, null, 'seal_fail', jsonb_build_object('k', k, 'left', sum_));
      end if;
    end if;
    -- FAILED: the abyss closes by itself, or everyone chosen is long gone
    if now() > e.fight_at + make_interval(secs => coalesce((C ->> 'fight_max_s')::numeric, 1200)) then
      update private.tartarus_events set state = 'failed', done_at = now(), end_reason = 'timeout', touched_at = now() where id = e.id returning * into e;
      perform private.tartarus_note(e.id, null, 'failed', jsonb_build_object('why', 'timeout', 'dmg', e.dmg, 'boss_hp', e.boss_hp));
      perform private.tartarus_tell(e.id, 'failed');
    elsif now() > e.fight_at + interval '30 seconds' and not exists (select 1 from private.tartarus_attendees a where a.event_id = e.id and a.selected
              and a.last_beat > now() - make_interval(secs => coalesce((C ->> 'grace_s')::numeric, 120))) then
      update private.tartarus_events set state = 'failed', done_at = now(), end_reason = 'abandoned', touched_at = now() where id = e.id returning * into e;
      perform private.tartarus_note(e.id, null, 'failed', jsonb_build_object('why', 'abandoned', 'dmg', e.dmg, 'boss_hp', e.boss_hp));
      perform private.tartarus_tell(e.id, 'failed');
    end if;
  end if;
  return e;
end $$;

-- the event a page should know about now: the live one, else the last one while its end still shows (the reward window,
-- the land closing); ticked
create or replace function private.tartarus_current() returns private.tartarus_events
language plpgsql volatile security definer set search_path = ''
as $$
declare id_ uuid; e private.tartarus_events;
begin
  select t.id into id_ from private.tartarus_events t where t.state in ('announced', 'active') limit 1;
  if id_ is not null then return private.tartarus_tick(id_); end if;
  select * into e from private.tartarus_events t
   where t.done_at > now() - make_interval(secs => private.tartarus_num('loot_window_s', 120) + private.tartarus_num('restore_s', 15) + 5)
   order by t.done_at desc limit 1;
  return e;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- start and cancel (the framework's / the GM command's side)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.tartarus_start(p_uid uuid, p_char uuid, p_opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare C jsonb := private.tartarus_cfg(); e private.tartarus_events; S jsonb; notice numeric; left_ numeric; want text := p_opts ->> 'site'; rec int;
  n_sites int; new_id uuid;
begin
  e := private.tartarus_current();
  if e.id is not null and e.state in ('announced', 'active') then
    return private.tartarus_view(e.id) || jsonb_build_object('existing', true);
  end if;
  -- COOLDOWN
  if not coalesce((p_opts ->> 'force')::boolean, false) then
    select extract(epoch from (t.done_at + make_interval(secs => coalesce((C ->> 'cooldown_s')::numeric, 900)) - now())) into left_
      from private.tartarus_events t where t.done_at is not null and t.state <> 'cancelled' order by t.done_at desc limit 1;
    if left_ > 0 then return jsonb_build_object('ok', false, 'code', 'COOLDOWN', 'left_s', ceil(left_)); end if;
  end if;
  -- the site: the asked one (a test, a bug to play again), else any of the catalog but the last ones used
  n_sites := jsonb_array_length(coalesce(C -> 'sites', '[]'::jsonb));
  if n_sites = 0 then return jsonb_build_object('ok', false, 'code', 'NO_SITE'); end if;
  if want is not null then
    select st into S from jsonb_array_elements(C -> 'sites') st where st ->> 'id' = want;
    if S is null then return jsonb_build_object('ok', false, 'code', 'NO_SITE'); end if;
  else
    rec := least(coalesce((C ->> 'site_recent')::int, 3), n_sites - 1);
    select st into S from jsonb_array_elements(C -> 'sites') st
     where st ->> 'id' not in (select t.site from private.tartarus_events t order by t.announced_at desc limit greatest(rec, 0))
     order by random() limit 1;
    if S is null then select st into S from jsonb_array_elements(C -> 'sites') st order by random() limit 1; end if;
  end if;
  notice := coalesce((C ->> 'notice_s')::numeric, 300);
  if p_opts ? 'notice_s' then notice := greatest(10, least(3600, (p_opts ->> 'notice_s')::numeric)); end if;
  begin
    insert into private.tartarus_events (site, x, z, seed, by_account, by_char, test, lock_at, fight_at)
      values (S ->> 'id', (S ->> 'x')::numeric, (S ->> 'z')::numeric, floor(random() * 2147483647)::int, p_uid, p_char, p_opts ? 'notice_s',
              now() + make_interval(secs => notice), now() + make_interval(secs => notice + coalesce((C ->> 'erupt_s')::numeric, 14)))
      returning id into new_id;
  exception when unique_violation then
    -- two starts at once: the other one stands
    select t.id into new_id from private.tartarus_events t where t.state in ('announced', 'active') limit 1;
    return private.tartarus_view(new_id) || jsonb_build_object('existing', true);
  end;
  perform private.tartarus_note(new_id, p_char, 'start', jsonb_build_object('by', p_uid, 'site', S ->> 'id', 'notice_s', notice, 'opts', p_opts));
  insert into private.admin_log (user_id, action, detail) values (p_uid, 'tartarus_start', jsonb_build_object('event', new_id, 'char', p_char, 'site', S ->> 'id', 'notice_s', notice));
  perform private.tartarus_tell(new_id, 'announce');
  return private.tartarus_view(new_id) || jsonb_build_object('existing', false);
end $$;

create or replace function private.tartarus_cancel(p_uid uuid, p_char uuid, p_reason text default 'gm') returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.tartarus_events;
begin
  select * into e from private.tartarus_events t where t.state in ('announced', 'active') for update;
  if not found then return jsonb_build_object('ok', true, 'event', null, 'cancelled', false); end if;
  update private.tartarus_events set state = 'cancelled', done_at = now(), end_reason = left(coalesce(p_reason, 'gm'), 40), touched_at = now() where id = e.id;
  perform private.tartarus_note(e.id, p_char, 'cancelled', jsonb_build_object('by', p_uid, 'why', p_reason, 'was', e.state, 'dmg', e.dmg));
  insert into private.admin_log (user_id, action, detail) values (p_uid, 'tartarus_cancel', jsonb_build_object('event', e.id, 'char', p_char, 'was', e.state, 'why', p_reason));
  perform private.tartarus_tell(e.id, 'cancel');
  return private.tartarus_view(e.id) || jsonb_build_object('cancelled', true);
end $$;

-- The special events' frame calls this at each step of its run of 'tartarus' (private.special_event_defs.hook): begin (the
-- announcement: this event starts with the frame's own lead time, and the frame's run gets the site for its map mark), run
-- (the lead is over: the lock), cancel / end (the frame stops it: cancelled here; nothing live here: nothing happens).
create or replace function private.tartarus_hook(p_instance bigint, p_what text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare by_a uuid; by_c uuid; ev text; prm jsonb; lead numeric; v jsonb; opts jsonb := jsonb_build_object('force', true);
begin
  if to_regclass('private.special_events') is null then return; end if;
  execute 'select s.by_account, s.by_char, s.event_id, s.params from private.special_events s where s.id = $1' into by_a, by_c, ev, prm using p_instance;
  if ev is null then return; end if;
  perform set_config('tartarus.in_hook', '1', true);
  if p_what = 'begin' then
    execute 'select d.lead_s from private.special_event_defs d where d.id = $1' into lead using ev;
    if prm ? 'site' then opts := opts || jsonb_build_object('site', prm ->> 'site'); end if;
    if lead is not null and lead <> private.tartarus_num('notice_s', 300) then opts := opts || jsonb_build_object('notice_s', lead); end if;
    v := private.tartarus_start(by_a, by_c, opts);
    if not coalesce((v ->> 'ok')::boolean, false) then perform set_config('tartarus.in_hook', '', true); raise exception '%', coalesce(v ->> 'code', 'NO_SITE') using errcode = 'P0001'; end if;
    execute $q$ update private.special_events set site = $2, params = params || $3 where id = $1 $q$
      using p_instance, jsonb_build_object('id', v ->> 'site', 'x', (v ->> 'x')::numeric, 'z', (v ->> 'z')::numeric),
            jsonb_build_object('tartarus_id', v ->> 'id', 'site', v ->> 'site', 'lock_at', v -> 'lock_at', 'fight_at', v -> 'fight_at');
  elsif p_what = 'run' then
    perform private.tartarus_current();
  elsif p_what in ('cancel', 'end') then
    perform private.tartarus_cancel(null, null, case when p_what = 'cancel' then 'gm' else 'frame_end' end);
  end if;
  perform set_config('tartarus.in_hook', '', true);
end $$;
revoke all on function private.tartarus_hook(bigint, text) from public, anon, authenticated;
do $$ begin
  if to_regclass('private.special_event_defs') is not null then
    execute $q$ update private.special_event_defs set hook = 'tartarus_hook' where id = 'tartarus' and hook is distinct from 'tartarus_hook' $q$; -- (lead 300 s and run 1800 s as the frame has them; the Daily switch is left as it is: off until Roy turns it on)
  end if;
end $$;

create or replace function public.tartarus_admin_start(p_char uuid, p_opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid; o jsonb := coalesce(p_opts, '{}'::jsonb);
begin
  uid := private.require_admin();
  perform private.my_char(p_char);
  if not coalesce((private.tartarus_cfg() ->> 'allow_test')::boolean, false) then o := o - 'notice_s'; end if; -- (a short notice is a test's)
  return private.tartarus_start(uid, p_char, o);
end $$;

create or replace function public.tartarus_admin_cancel(p_char uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid;
begin
  uid := private.require_admin();
  perform private.my_char(p_char);
  return private.tartarus_cancel(uid, p_char, 'gm');
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- every page
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.tartarus_state(p_char uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.tartarus_events;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_char is not null then perform private.my_char(p_char); end if;
  e := private.tartarus_current();
  if e.id is null then return jsonb_build_object('ok', true, 'event', null, 'now', (extract(epoch from now()) * 1000)::bigint); end if;
  return private.tartarus_view(e.id, p_char);
end $$;

create or replace function public.tartarus_attend(p_char uuid, p_x numeric, p_z numeric, p_alive boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); e private.tartarus_events; lv int; inz boolean;
begin
  perform private.my_char(p_char);
  if p_x is null or p_z is null or abs(p_x) > 100000 or abs(p_z) > 100000 then raise exception 'HIT_INVALID' using errcode = 'P0001'; end if;
  e := private.tartarus_current();
  if e.id is null then return jsonb_build_object('ok', true, 'event', null, 'now', (extract(epoch from now()) * 1000)::bigint); end if;
  if e.state = 'announced' then
    select c.level into lv from public.characters c where c.id = p_char;
    inz := sqrt(power(p_x - e.x, 2) + power(p_z - e.z, 2)) <= private.tartarus_num('staging_r', 30);
    insert into private.tartarus_attendees (event_id, character_id, account_id, level, x, z, in_zone, alive)
      values (e.id, p_char, uid, coalesce(lv, 1), p_x, p_z, inz, coalesce(p_alive, true))
      on conflict (event_id, character_id) do update set x = excluded.x, z = excluded.z, in_zone = excluded.in_zone, alive = excluded.alive, level = excluded.level, seen_at = now();
  elsif e.state = 'active' then
    update private.tartarus_attendees set last_beat = now(), left_at = null, alive = coalesce(p_alive, true), x = p_x, z = p_z, seen_at = now()
      where event_id = e.id and character_id = p_char and selected;
  end if;
  return private.tartarus_view(e.id, p_char);
end $$;

create or replace function public.tartarus_leave(p_char uuid, p_event uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.my_char(p_char);
  update private.tartarus_attendees set left_at = coalesce(left_at, now()), in_zone = false where event_id = p_event and character_id = p_char;
  perform private.tartarus_note(p_event, p_char, 'leave');
  return private.tartarus_view(p_event, p_char);
end $$;

-- a chosen one's damage since her last report. p_hand: 0..5 a hand, 6..7 a chain anchor of the shield
create or replace function public.tartarus_hit(p_char uuid, p_event uuid, p_hand int, p_dmg bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.tartarus_events; m private.tartarus_attendees; C jsonb := private.tartarus_cfg(); rate numeric; burst numeric; cr numeric; want bigint; took bigint := 0;
  why text := null; now_s numeric := extract(epoch from now()); seal boolean; S jsonb; p3 numeric; u numeric; idx int := -1; into_ numeric; sh jsonb; up boolean := false;
  H jsonb; hhp numeric; room numeric; nxt numeric; hold numeric; i int; sn int; rem numeric; each_ bigint; sum_ numeric; min_s numeric; fight_s numeric; a_i int;
begin
  perform private.my_char(p_char);
  if p_dmg is null or p_dmg < 0 or p_dmg > coalesce((C ->> 'hit_max')::numeric, 4000000000) or p_hand is null or p_hand < 0 or p_hand > 7 then
    raise exception 'HIT_INVALID' using errcode = 'P0001';
  end if;
  e := private.tartarus_tick(p_event);
  if e.id is null then raise exception 'NO_EVENT' using errcode = 'P0001'; end if;
  select * into m from private.tartarus_attendees where event_id = p_event and character_id = p_char;
  if not found or not m.selected then raise exception 'NOT_CHOSEN' using errcode = 'P0001'; end if;
  if e.state <> 'active' or now() < e.fight_at then return private.tartarus_view(p_event, p_char) || jsonb_build_object('took', 0, 'why', 'not_active'); end if;
  -- her allowance: a bucket that fills at cap_mul x ref_dps x her level's weight, burst_s deep (from the fight's start)
  rate := coalesce((C ->> 'ref_dps')::numeric, 1965000) * coalesce((C ->> 'cap_mul')::numeric, 3) * greatest(private.tartarus_level_w(m.level), 0.0005);
  burst := rate * coalesce((C ->> 'burst_s')::numeric, 25);
  cr := least(burst, m.credit + rate * least(60, greatest(0, extract(epoch from (now() - coalesce(m.credit_at, e.fight_at))))));
  want := least(p_dmg, floor(cr))::bigint;
  seal := e.seal_at is not null; H := e.hands;
  -- the shield of this moment (tartarus_view's rule), its anchors made new when a new window begins
  S := C -> 'shield'; sh := e.shield; p3 := (e.phase_at ->> 2)::numeric;
  if p3 is not null and not seal then
    u := now_s - p3 - (S ->> 'first_s')::numeric;
    if u >= 0 then
      idx := floor(u / (S ->> 'every_s')::numeric)::int; into_ := u - idx * (S ->> 'every_s')::numeric;
      if (sh ->> 'idx')::int <> idx then sh := jsonb_build_object('idx', idx, 'a', jsonb_build_array(sh -> 'mx', sh -> 'mx'), 'mx', sh -> 'mx'); end if;
      up := into_ < (S ->> 'max_s')::numeric and not ((sh #>> '{a,0}')::numeric <= 0 and (sh #>> '{a,1}')::numeric <= 0);
    end if;
  end if;
  if e.gate_until is not null and e.gate_until > now() then
    why := 'gate';
  elsif p_hand >= 6 then
    -- a chain anchor: only while the shield stands; it takes nothing from the pool
    a_i := p_hand - 6;
    if not up then why := 'no_shield';
    else
      took := least(want, greatest(0, (sh #>> array['a', a_i::text])::numeric))::bigint;
      sh := jsonb_set(sh, array['a', a_i::text], to_jsonb((sh #>> array['a', a_i::text])::numeric - took));
      if (sh #>> '{a,0}')::numeric <= 0 and (sh #>> '{a,1}')::numeric <= 0 then perform private.tartarus_note(p_event, p_char, 'shield_break', jsonb_build_object('idx', idx, 's', round(into_, 1))); end if;
    end if;
  elsif up then
    why := 'shield';
  elsif not (p_hand = any (private.tartarus_active(H, e.phase, e.n, now_s, seal))) then
    why := 'hand_down';
  else
    hhp := (H #>> array[p_hand::text, 'hp'])::numeric;
    if seal then room := hhp;
    else
      nxt := case when e.phase < 3 then (C #>> array['phases', (e.phase + 1)::text])::numeric else coalesce((C #>> '{seal,frac}')::numeric, 0.08) end;
      room := least(hhp, greatest(0, ceil(e.boss_hp * (1 - nxt)) - e.dmg));
    end if;
    took := least(want, greatest(0, room))::bigint;
    hhp := hhp - took; e.dmg := e.dmg + took;
    if seal then
      H := jsonb_set(H, array[p_hand::text, 'hp'], to_jsonb(greatest(0, hhp)));
      if hhp <= 0 then H := jsonb_set(H, array[p_hand::text, 'dn'], '-1'::jsonb); perform private.tartarus_note(p_event, p_char, 'seal_break', jsonb_build_object('hand', p_hand)); end if;
    elsif hhp <= 0 then
      H := jsonb_set(jsonb_set(H, array[p_hand::text, 'hp'], H #> array[p_hand::text, 'mx']), array[p_hand::text, 'dn'], to_jsonb(round(now_s + coalesce((C ->> 'hand_respawn_s')::numeric, 14), 2)));
      perform private.tartarus_note(p_event, p_char, 'hand_break', jsonb_build_object('hand', p_hand, 'phase', e.phase));
    else
      H := jsonb_set(H, array[p_hand::text, 'hp'], to_jsonb(hhp));
    end if;
    hold := coalesce((C ->> 'phase_hold_s')::numeric, 6);
    if not seal and e.phase < 3 and e.dmg >= ceil(e.boss_hp * (1 - (C #>> array['phases', (e.phase + 1)::text])::numeric)) then
      -- a phase gate: the pool stops here, the hands draw back and come again whole
      e.phase := e.phase + 1; e.gate_until := now() + make_interval(secs => hold);
      e.phase_at := jsonb_set(e.phase_at, array[e.phase::text], to_jsonb(round(now_s, 2)));
      for i in 0 .. jsonb_array_length(H) - 1 loop
        H := jsonb_set(jsonb_set(H, array[i::text, 'hp'], H #> array[i::text, 'mx']), array[i::text, 'dn'], '0'::jsonb);
      end loop;
      if e.phase = 2 then sh := jsonb_build_object('idx', -1, 'a', jsonb_build_array(0, 0), 'mx', sh -> 'mx'); end if;
      perform private.tartarus_note(p_event, p_char, 'phase', jsonb_build_object('phase', e.phase, 's', round(extract(epoch from (now() - e.fight_at))::numeric, 1)));
    elsif not seal and e.phase = 3 and e.dmg >= ceil(e.boss_hp * (1 - coalesce((C #>> '{seal,frac}')::numeric, 0.08))) then
      -- The Final Seal: what is left of the pool is shared out among the seal's hands; the others are gone
      sn := private.tartarus_seal_hands(e.n); rem := e.boss_hp - e.dmg; each_ := greatest(1, ceil(rem / sn))::bigint;
      for i in 0 .. jsonb_array_length(H) - 1 loop
        H := jsonb_set(H, array[i::text], case when i < sn then jsonb_build_object('hp', each_, 'mx', each_, 'dn', 0) else jsonb_build_object('hp', 0, 'mx', each_, 'dn', -1) end);
      end loop;
      e.seal_at := now(); e.seal_n := sn; e.seal_fails := 0; e.dmg := e.boss_hp - each_ * sn;
      perform private.tartarus_note(p_event, p_char, 'seal', jsonb_build_object('n', sn, 'each', each_, 's', round(extract(epoch from (now() - e.fight_at))::numeric, 1)));
    elsif seal then
      sum_ := 0;
      for i in 0 .. jsonb_array_length(H) - 1 loop if (H #>> array[i::text, 'dn'])::numeric = 0 then sum_ := sum_ + greatest(0, (H #>> array[i::text, 'hp'])::numeric); end if; end loop;
      e.dmg := e.boss_hp - sum_::bigint;
    end if;
  end if;
  update private.tartarus_attendees set credit = cr - took, credit_at = now(), dmg = dmg + took, refused = refused + (p_dmg - took), last_beat = now(), left_at = null
    where event_id = p_event and character_id = p_char;
  if p_dmg - took > burst and why is null then
    perform private.ac_flag(auth.uid(), p_char, 'dungeon_dps', 'medium', jsonb_build_object('event', p_event, 'reported', p_dmg, 'took', took, 'rate', round(rate), 'via', 'tartarus_hit'), 'auto');
  end if;
  -- the seal breaks: Tartarus is sealed (never faster than the allowances could have done it)
  if e.seal_at is not null and e.dmg >= e.boss_hp then
    select e.boss_hp / greatest(1, sum(coalesce((C ->> 'ref_dps')::numeric, 1965000) * coalesce((C ->> 'cap_mul')::numeric, 3) * greatest(private.tartarus_level_w(a.level), 0.0005)))
      into min_s from private.tartarus_attendees a where a.event_id = p_event and a.selected;
    fight_s := extract(epoch from (now() - e.fight_at));
    if fight_s < min_s then
      H := jsonb_set(jsonb_set(H, array[p_hand::text, 'hp'], '1'::jsonb), array[p_hand::text, 'dn'], '0'::jsonb); e.dmg := e.boss_hp - 1;
      perform private.tartarus_note(p_event, p_char, 'too_fast', jsonb_build_object('s', round(fight_s, 1), 'min_s', round(min_s, 1)));
    else
      e.state := 'defeated'; e.done_at := now();
    end if;
  end if;
  update private.tartarus_events set dmg = e.dmg, hands = H, shield = sh, phase = e.phase, phase_at = e.phase_at, gate_until = e.gate_until,
      seal_at = e.seal_at, seal_n = e.seal_n, seal_fails = e.seal_fails, state = e.state, done_at = e.done_at,
      end_reason = case when e.state = 'defeated' then 'sealed' else end_reason end, touched_at = now()
    where id = p_event;
  if e.state = 'defeated' then
    -- who is rewarded: chosen, and there at the end or dropped within the grace (dead or alive)
    update private.tartarus_attendees set eligible = true
      where event_id = p_event and selected and last_beat > now() - make_interval(secs => coalesce((C ->> 'grace_s')::numeric, 120));
    -- the premium drops: ceil(chosen x premium_share), each one item of the table by weight
    insert into private.tartarus_premium (event_id, slot, item, count)
      select p_event, g.k - 1, pick.item, pick.cnt
        from generate_series(1, greatest(1, ceil(e.n * coalesce((C ->> 'premium_share')::numeric, 0.3))::int)) g (k)
        cross join lateral (
          select r ->> 0 as item, (r ->> 1)::int as cnt from jsonb_array_elements(C #> '{reward,premium}') r
           order by -ln(greatest(random(), 1e-12)) / greatest((r ->> 2)::numeric, 1e-6) + g.k * 0 limit 1) pick
      on conflict do nothing;
    perform private.tartarus_note(p_event, null, 'defeated', jsonb_build_object('s', round(extract(epoch from (now() - e.fight_at))::numeric, 1), 'n', e.n, 'boss_hp', e.boss_hp,
      'phase_at', e.phase_at, 'premium', (select jsonb_agg(jsonb_build_array(p.item, p.count) order by p.slot) from private.tartarus_premium p where p.event_id = p_event),
      'dmg', (select jsonb_object_agg(a.character_id, jsonb_build_object('dmg', a.dmg, 'refused', a.refused, 'level', a.level, 'eligible', a.eligible)) from private.tartarus_attendees a where a.event_id = p_event and a.selected)));
    perform private.tartarus_tell(p_event, 'defeated');
  end if;
  return private.tartarus_view(p_event, p_char) || jsonb_build_object('took', took, 'why', why);
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- the rewards: rolled once, acknowledged once
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.tartarus_claim(p_char uuid, p_event uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare e private.tartarus_events; m private.tartarus_attendees; R jsonb := private.tartarus_cfg() -> 'reward'; L jsonb; rw jsonb; row_ private.tartarus_rewards; fresh boolean := false;
  exp_ bigint := 0; er jsonb; hi int;
begin
  perform private.my_char(p_char);
  select * into e from private.tartarus_events where id = p_event for update;
  if not found then raise exception 'NO_EVENT' using errcode = 'P0001'; end if;
  if e.state <> 'defeated' then raise exception 'NOT_DONE' using errcode = 'P0001'; end if;
  select * into m from private.tartarus_attendees where event_id = p_event and character_id = p_char;
  if not found or not m.selected or not m.eligible then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  select * into row_ from private.tartarus_rewards where event_id = p_event and character_id = p_char;
  if not found then
    for er in select v from jsonb_array_elements(R -> 'exp_by_level') v loop
      exp_ := (er ->> 1)::bigint; exit when m.level <= (er ->> 0)::int;
    end loop;
    -- the gear is of her own level (never over 200): the dungeons' loot roll with her band
    hi := greatest(20, least(200, m.level + 5));
    L := jsonb_set(R -> 'loot', '{gear,lvl}', jsonb_build_array(greatest(1, hi - 15), hi));
    rw := jsonb_build_object('exp', exp_, 'drachma', round((R ->> 'drachma')::numeric * (0.9 + random() * 0.2))::bigint) || private.dg_roll_loot(L);
    insert into private.tartarus_rewards (event_id, character_id, reward) values (p_event, p_char, rw) on conflict do nothing;
    select * into row_ from private.tartarus_rewards where event_id = p_event and character_id = p_char;
    fresh := row_.created_at = now();
    if fresh then
      perform private.tartarus_note(p_event, p_char, 'reward', rw);
      -- paid by the server: never counted against her hourly budgets (as a dungeon's reward, 20261211140000)
      perform private.rw_add(p_char, 'exp_srv', coalesce((row_.reward ->> 'exp')::numeric, 0) * private.ac_num('rw_srv_exp_x', 3), 'tartarus');
      perform private.rw_add(p_char, 'dr_srv', coalesce((row_.reward ->> 'drachma')::numeric, 0), 'tartarus');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'event', p_event, 'reward', row_.reward, 'fresh', fresh, 'acked', row_.acked_at is not null);
end $$;

create or replace function public.tartarus_ack(p_char uuid, p_event uuid, p_gear text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); row_ private.tartarus_rewards; lv int; lo int; hi int; it jsonb; gid text := null;
begin
  perform private.my_char(p_char);
  select * into row_ from private.tartarus_rewards where event_id = p_event and character_id = p_char for update;
  if not found then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  if row_.acked_at is not null then return jsonb_build_object('ok', true, 'acked', true, 'again', true); end if;
  if jsonb_typeof(row_.reward -> 'gear') is distinct from 'object' then
    if p_gear is not null and p_gear <> 'none' then raise exception 'GEAR_INVALID' using errcode = 'P0001'; end if;
  else
    -- the piece the page made of the roll must be one the roll could have made: its level and its grade
    hi := (row_.reward #>> '{gear,lv}')::int; lo := hi - 8;
    lv := case when p_gear is null or char_length(p_gear) > 120 then null else private.item_level_any(p_gear) end;
    if lv is null or lv < lo or lv > hi + 2 or private.item_grade(p_gear) <> coalesce((row_.reward #>> '{gear,grade}')::int, 0) then
      raise exception 'GEAR_INVALID' using errcode = 'P0001';
    end if;
    gid := p_gear;
  end if;
  update private.tartarus_rewards set acked_at = now(), gear_id = gid where event_id = p_event and character_id = p_char;
  for it in select v from jsonb_array_elements(coalesce(row_.reward -> 'items', '[]'::jsonb)) v loop
    if (it ->> 1)::int > 0 then insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, it ->> 0, (it ->> 1)::int, (it ->> 1)::int, 'satchel'); end if;
  end loop;
  if gid is not null then insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, gid, 1, 1, 'satchel'); end if;
  if coalesce((row_.reward ->> 'drachma')::bigint, 0) > 0 then
    insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, 'drachma', (row_.reward ->> 'drachma')::bigint, (row_.reward ->> 'drachma')::bigint, 'satchel');
  end if;
  perform private.tartarus_note(p_event, p_char, 'ack', jsonb_build_object('gear', gid));
  return jsonb_build_object('ok', true, 'acked', true, 'again', false);
end $$;

-- a premium drop: the first eligible one to reach it has it (the row's lock decides two at once), one per character
create or replace function public.tartarus_grab(p_char uuid, p_event uuid, p_slot int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); e private.tartarus_events; m private.tartarus_attendees; p private.tartarus_premium;
begin
  perform private.my_char(p_char);
  select * into e from private.tartarus_events where id = p_event;
  if not found then raise exception 'NO_EVENT' using errcode = 'P0001'; end if;
  if e.state <> 'defeated' then raise exception 'NOT_DONE' using errcode = 'P0001'; end if;
  select * into m from private.tartarus_attendees where event_id = p_event and character_id = p_char;
  if not found or not m.selected or not m.eligible then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  select * into p from private.tartarus_premium where event_id = p_event and slot = p_slot for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p.taken_by = p_char then return jsonb_build_object('ok', true, 'slot', p.slot, 'item', p.item, 'n', p.count, 'again', true, 'acked', p.acked_at is not null); end if;
  if p.taken_by is not null then return jsonb_build_object('ok', false, 'code', 'SLOT_TAKEN'); end if;
  if now() > e.done_at + make_interval(secs => private.tartarus_num('loot_window_s', 120)) then return jsonb_build_object('ok', false, 'code', 'WINDOW_OVER'); end if;
  if exists (select 1 from private.tartarus_premium q where q.event_id = p_event and q.taken_by = p_char) then return jsonb_build_object('ok', false, 'code', 'ALREADY_HAVE'); end if;
  begin
    update private.tartarus_premium set taken_by = p_char, taken_at = now() where event_id = p_event and slot = p_slot;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_HAVE'); -- (two of her pages at two drops at once)
  end;
  insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, p.item, p.count, p.count, 'satchel');
  perform private.tartarus_note(p_event, p_char, 'premium', jsonb_build_object('slot', p_slot, 'item', p.item, 'n', p.count));
  perform private.tartarus_tell(p_event, 'premium');
  return jsonb_build_object('ok', true, 'slot', p.slot, 'item', p.item, 'n', p.count, 'again', false, 'acked', false);
end $$;

create or replace function public.tartarus_ack_premium(p_char uuid, p_event uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.my_char(p_char);
  update private.tartarus_premium set acked_at = coalesce(acked_at, now()) where event_id = p_event and taken_by = p_char;
  return jsonb_build_object('ok', true, 'acked', found);
end $$;

create or replace function public.tartarus_pending(p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.my_char(p_char);
  return jsonb_build_object(
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('event', r.event_id, 'reward', r.reward) order by r.created_at)
      from private.tartarus_rewards r where r.character_id = p_char and r.acked_at is null), '[]'::jsonb),
    'premium', coalesce((select jsonb_agg(jsonb_build_object('event', p.event_id, 'slot', p.slot, 'item', p.item, 'n', p.count) order by p.taken_at)
      from private.tartarus_premium p where p.taken_by = p_char and p.acked_at is null), '[]'::jsonb));
end $$;

revoke all on function private.tartarus_cfg(), private.tartarus_num(text, numeric), private.tartarus_note(uuid, uuid, text, jsonb), private.tartarus_level_w(int),
  private.tartarus_boss_hp(uuid), private.tartarus_hands_for(int, int), private.tartarus_seal_hands(int), private.tartarus_active(jsonb, int, int, numeric, boolean),
  private.tartarus_view(uuid, uuid), private.tartarus_tell(uuid, text), private.tartarus_tick(uuid), private.tartarus_current(),
  private.tartarus_start(uuid, uuid, jsonb), private.tartarus_cancel(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.tartarus_admin_start(uuid, jsonb), public.tartarus_admin_cancel(uuid), public.tartarus_state(uuid), public.tartarus_attend(uuid, numeric, numeric, boolean),
  public.tartarus_leave(uuid, uuid), public.tartarus_hit(uuid, uuid, int, bigint), public.tartarus_claim(uuid, uuid), public.tartarus_ack(uuid, uuid, text),
  public.tartarus_grab(uuid, uuid, int), public.tartarus_ack_premium(uuid, uuid), public.tartarus_pending(uuid) from public, anon;
grant execute on function public.tartarus_admin_start(uuid, jsonb), public.tartarus_admin_cancel(uuid), public.tartarus_state(uuid), public.tartarus_attend(uuid, numeric, numeric, boolean),
  public.tartarus_leave(uuid, uuid), public.tartarus_hit(uuid, uuid, int, bigint), public.tartarus_claim(uuid, uuid), public.tartarus_ack(uuid, uuid, text),
  public.tartarus_grab(uuid, uuid, int), public.tartarus_ack_premium(uuid, uuid), public.tartarus_pending(uuid) to authenticated;
