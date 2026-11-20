-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: THE FATEFORGE'S SOURCES (Roy 20.11: the acquisition spec Fateforge_Thread_Acquisition_v1.md,
-- "of course style it to our game; it's not necessarily one-to-one relevant to us"; "an upgraded item sells to an NPC at
-- exactly the same price"; "in the campaign you turn this system off"). Where the Fate Threads and the two catalysts come
-- from, online only, rolled HERE (the client is never the authority), and the thread recipes FF-CRAFT-03..05.
-- The game's side: js/fateforge_rules.js (SOURCES, rollSource, RECIPES, MATS: every number below has its twin there;
-- tests/fateforge_sql.mjs holds them equal), js/online/fateforge.js (installFateLoot: what the pages report and apply).
--
-- How the game's rewards really work (and so where each roll sits):
--   * an ordinary or elite monster: one page runs it (online/authority.js) and the KILLER's page settles its death and makes
--     its loot; the server never sees a monster. Every world spawn has a stable name per life (online/mobspots.js
--     '<spot>:<window>:<n>', the world scenes 'wl:...', a cave's 'cv:<cave>:<cycle>:<n>', the knights / giants / camp guards).
--     So the killer's page reports the kills it was credited with (public.ff_kills) and the server rolls ONCE per name:
--     private.ff_kill_seen keeps every name (any character) so a death pays once, whoever reports it, however often. The
--     server checks what it can know: a name of a real world spawn whose time window is NOW (an old or invented window is
--     refused), the monster's level against the character's own level on the server (no rolls from grey monsters 20+ levels
--     under her, nor from ones 40+ over), a rate no honest hunt reaches (a bucket of 120 kills, then 1 a second; elites: 6,
--     then one every 2 minutes, past that an elite rolls as an ordinary kill). Summons, splits, ambushes and other one-page
--     monsters ('n:...'), story monsters and props never report (the page) and their names are refused (here).
--   * the starting island (private.online_config 'start_isle': her last saved place inside its circle): Frayed only (the
--     same 0.9%), never Unspun or better: the beginners' island is no farm.
--   * a boss cave (online/bosscaves.js: 16 keepers, levels 30-300): each page that hurt the keeper settles its death (its EXP
--     to all of them, its ground loot the killer's); the completion claim is public.ff_boss_claim, ONE per character per
--     keeper's life (its name 'cv:boss_<id>:<cycle>:<n>', the cycle now), and at most one per the cave's own respawn time
--     (bosscaves.js respawnMin: 15 min at level 30 .. 60 at 300), so a party of eight rolls as eight solo players would.
--   * a party dungeon (online/dungeons: the five PQs): public.ff_dungeon_claim needs her dungeon_claim reward row (the
--     eligible member of a completed run, within the dungeon's own reward cap: 4 an hour, 12 a day), once per run.
--   * Tartarus: public.ff_tartarus_claim needs her tartarus_rewards row; its extra Divine is DISABLED (config, Roy's call).
--   * the Golden Goose: a config entry only, disabled; nothing reads it (no thread from the Goose).
--   MID-TIER: a boss cave under endgame_level (190) and a dungeon whose range tops out under it (Rootbound 30, Kabeiroi 60,
--   Anemoi 100, Helike 150). ENDGAME: the boss caves from 190 (the Hydra 190, the Bronze Bull 215, Enceladus 235, Medusa 255,
--   Typhon 275, Ladon 300: the keepers that wear the crown of shards, for parties of 6-8) and the Starfall Abyss (150-200, the
--   highest dungeon): Tempered / Mythic / Divine and, each a chance of its own, 1 Forge Ember / 1 Moirai Splinter per claim.
--   Roy 20.11 ("no way a player reaches DIVINE within 6 days; it must be super rare"; then about 3 MONTHS on average for an
--   ACTIVE player, ~15 endgame claims a day plus her hunting): Mythic halved (endgame 0.9%, mid 0.2%), the direct Divine 0.01%,
--   the catalysts chance drops (Ember 12%, Splinter 2.1%: the 30 Splinters of FF-CRAFT-05 are the gate). The whole chain's
--   Monte-Carlo: tests/fateforge.mjs sim (active P50 ~91 days, casual ~450).
--
--   1. private.online_config 'ff_sources': the rates and the rules (a re-run writes this file's numbers again, keeping only the
--      on/off switches: 'enabled', 'tartarus'.enabled, 'goose'.enabled).
--   2. private.ff_src_roll(cls, u, v, isle): one claim's thread for the draws u, v; private.ff_src_cats(us): an endgame claim's
--      catalysts for the draws us (both deterministic: the tests simulate them).
--   3. public.ff_kills(p_char, p_kills [[name, level, flags], ...]) -> { drops: [{id, source, items}], n }
--      public.ff_boss_claim(p_char, p_cave, p_ref), public.ff_dungeon_claim(p_char, p_inst), public.ff_tartarus_claim(p_char,
--      p_event) -> { id, source, items, repeat? }. Errors: NOT_SIGNED_IN, NOT_FOUND, BAD_ARGS, FF_DISABLED, FF_BUSY,
--      FF_BAD_SOURCE, FF_LEVEL, FF_COOLDOWN, NOT_ELIGIBLE.
--      Every drop is a row of private.ff_drops (one per character, source and name: the key makes a second impossible).
--   4. public.ff_drops_pending(p_char) / public.ff_drops_ack(p_char, p_ids): the page puts a drop in her satchel and acks it;
--      the ack writes the anticheat's grants (as dungeon_ack), so her next save's gain is explained. A page that closed
--      between the two finds it pending (nothing is lost; an acked one never comes back).
--   5. public.ff_craft(p_char, p_recipe, p_type, p_craft, p_rev): every recipe FF-CRAFT-01..05, 100% on valid inputs, the
--      same type in and out, atomic (one write), and idempotent per craft id (the same id again answers the first result;
--      with another payload FF_CRAFT_MISMATCH). The 4-argument ff_craft of 20261228100000_fateforge.sql stays as it was.
--   6. The two catalysts on private.ac_items (kind 'fate', as the threads).
-- Nothing here changes an existing drop, reward, rate or event rule; nothing grants a role. Re-runnable.
-- Paste it after 20261228100000_fateforge.sql.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. the settings (js/fateforge_rules.js SOURCES, ENDGAME_LV, CATALYSTS; online/bosscaves.js BOSS_CAVES lv + respawnMin;
--    online/dungeons/data.js lv.max). To stop every source: update private.online_config set value = jsonb_set(value,
--    '{enabled}', 'false') where key = 'ff_sources';
-- ---------------------------------------------------------------------------------------------------------------------
insert into private.online_config (key, value) values ('ff_sources', '{
  "enabled": true,
  "rates": {
    "kill":     {"frayed": 0.009, "unspun": 0.0015},
    "elite":    {"frayed": 0.04, "unspun": 0.02, "woven": 0.004},
    "mid":      {"woven": 0.07, "tempered": 0.025, "mythic": 0.002},
    "endgame":  {"tempered": 0.06, "mythic": 0.009, "divine": 0.0001},
    "tartarus": {"divine": 0.004}
  },
  "tartarus": {"enabled": false},
  "goose": {"enabled": false, "rates": {"frayed": 0.05}, "cap_per_event": 1, "divine": 0},
  "catalysts": [["ff_mat_emb", 1, 0.12], ["ff_mat_mor", 1, 0.021]],
  "endgame_level": 190,
  "kill": {"grey_gap": 20, "over_gap": 40, "batch": 40, "burst": 120, "per_s": 1, "elite_burst": 6, "elite_per_s": 0.008333, "calls_burst": 6, "calls_per_s": 0.5},
  "boss_lv_gap": 20,
  "bosscaves": {"kithairon": [30, 15], "orthrus": [45, 18], "arachne": [60, 20], "asterion": [75, 23], "basilisk": [90, 25], "frostwyrm": [105, 28],
    "sphinx": [120, 30], "antiphates": [135, 33], "python": [150, 35], "chimera": [170, 38], "hydra": [190, 42], "khalkotauros": [215, 46],
    "enceladus": [235, 49], "medusa": [255, 53], "typhon": [275, 56], "ladon": [300, 60]},
  "dungeons": {"rootbound": 30, "kabeiroi": 60, "anemoi": 100, "helike": 150, "starfall": 200}
}'::jsonb) on conflict (key) do update set value = excluded.value  -- (Roy 20.11: a re-run brings the file's numbers; the switches stay)
  || case when jsonb_typeof(private.online_config.value -> 'enabled') = 'boolean' then jsonb_build_object('enabled', private.online_config.value -> 'enabled') else '{}'::jsonb end
  || jsonb_build_object('tartarus', (excluded.value -> 'tartarus') || case when jsonb_typeof(private.online_config.value #> '{tartarus,enabled}') = 'boolean'
       then jsonb_build_object('enabled', private.online_config.value #> '{tartarus,enabled}') else '{}'::jsonb end)
  || jsonb_build_object('goose', (excluded.value -> 'goose') || case when jsonb_typeof(private.online_config.value #> '{goose,enabled}') = 'boolean'
       then jsonb_build_object('enabled', private.online_config.value #> '{goose,enabled}') else '{}'::jsonb end);

create or replace function private.ff_src_cfg() returns jsonb
language sql stable security definer set search_path = ''
as $$ select coalesce((select value from private.online_config where key = 'ff_sources'), '{}'::jsonb) $$;
create or replace function private.ff_src_on() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.ff_on() and coalesce((select (value ->> 'enabled')::boolean from private.online_config where key = 'ff_sources' and jsonb_typeof(value -> 'enabled') = 'boolean'), false) $$;
revoke all on function private.ff_src_cfg(), private.ff_src_on() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. the roll (js/fateforge_rules.js rollSource: the same bands, the same order, the same type pick)
-- ---------------------------------------------------------------------------------------------------------------------
-- a tier's thread: neutral Frayed 001 / Unspun 002; a typed tier's power / def / speed / stats (the JSON's order)
create or replace function private.ff_tier_thread(p_tier text, p_type text) returns text
language sql immutable set search_path = ''
as $$ select case when p_tier = 'frayed' then 'ff_thr_001' when p_tier = 'unspun' then 'ff_thr_002'
                  when p_tier in ('woven', 'tempered', 'mythic', 'divine') and p_type in ('power', 'def', 'speed', 'stats')
                  then 'ff_thr_' || lpad((3 + 4 * array_position(array['woven', 'tempered', 'mythic', 'divine'], p_tier) - 4
                       + array_position(array['power', 'def', 'speed', 'stats'], p_type) - 1)::text, 3, '0') end $$;
-- one claim of class p_cls: u picks the tier (from the rarest up, so each tier's chance is exact and one claim gives one thread
-- at most), v the type of a typed tier (uniform, a quarter each). p_isle: the starting island, Frayed only (the other bands
-- still count, so Frayed keeps its chance and nothing rarer drops there)
create or replace function private.ff_src_roll(p_cls text, u double precision, v double precision, p_isle boolean default false) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare r jsonb := private.ff_src_cfg() -> 'rates' -> p_cls; acc double precision := 0; tier text;
begin
  if jsonb_typeof(r) is distinct from 'object' or u is null or v is null then return null; end if;
  foreach tier in array array['divine', 'mythic', 'tempered', 'woven', 'unspun', 'frayed'] loop
    if jsonb_typeof(r -> tier) is distinct from 'number' then continue; end if;
    acc := acc + (r ->> tier)::double precision;
    if u < acc then
      if p_isle and tier <> 'frayed' then return null; end if;
      return private.ff_tier_thread(tier, (array['power', 'def', 'speed', 'stats'])[least(3, floor(v * 4)::int) + 1]);
    end if;
  end loop;
  return null;
end $$;
-- an endgame claim's catalysts (js/fateforge_rules.js rollCatalysts): config 'catalysts' [[id, n, chance], ...], row i drops when
-- p_u[i] < its chance (each its own draw)
create or replace function private.ff_src_cats(p_u double precision[]) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare cs jsonb := private.ff_src_cfg() -> 'catalysts'; out jsonb := '[]'::jsonb; i int;
begin
  if jsonb_typeof(cs) is distinct from 'array' or p_u is null then return out; end if;
  for i in 0 .. jsonb_array_length(cs) - 1 loop
    if jsonb_typeof(cs -> i -> 2) = 'number' and p_u[i + 1] is not null and p_u[i + 1] < (cs -> i ->> 2)::double precision then
      out := out || jsonb_build_array(jsonb_build_array(cs -> i -> 0, cs -> i -> 1));
    end if;
  end loop;
  return out;
end $$;
-- her last saved place is on the starting island
create or replace function private.ff_on_isle(w jsonb) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare cfg jsonb := (select value from private.online_config where key = 'start_isle'); px double precision; pz double precision;
begin
  if cfg is null or jsonb_typeof(w -> 'pos') is distinct from 'array' then return false; end if;
  begin px := (w #>> '{pos,0}')::double precision; pz := (w #>> '{pos,1}')::double precision; exception when others then return false; end;
  return sqrt(power(px - (cfg #>> '{centre,0}')::double precision, 2) + power(pz - (cfg #>> '{centre,1}')::double precision, 2)) <= (cfg ->> 'r')::double precision;
end $$;
-- the key one kill is paid once under: a world spawn's name in its own time window (null: not a world spawn, or not now).
--   wild spots '<i>:<j>:<window>:<n>' / 'm<i>:<j>:<window>:<n>' and world scenes 'wl:<scene>:<window>:<n>': window = 90 s of the
--   world clock (online/mobspots.js GEN; the world clock is this server's), the last 6 minutes; a cave 'cv:<cave>:<cycle>:<n>':
--   cycle = 900 s (authority.js AUTH.cave), the last hour; the knights, giants and camp guards (one name for good): the name
--   in 10-minute buckets (authority.js deadTtl: a death is remembered that long, then it may stand again)
create or replace function private.ff_kill_key(p_ref text) returns text
language plpgsql stable set search_path = ''
as $$
declare m text[]; now_s double precision := extract(epoch from now()); w bigint;
begin
  if p_ref is null or char_length(p_ref) > 96 then return null; end if;
  m := regexp_match(p_ref, '^(?:m?-?[0-9]{1,6}:-?[0-9]{1,6}|wl:[A-Za-z0-9_.-]{1,48}):([0-9]{1,12}):[0-9]{1,3}$');
  if m is not null then
    w := m[1]::bigint;
    return case when w between floor(now_s / 90)::bigint - 4 and floor(now_s / 90)::bigint + 1 then p_ref end;
  end if;
  m := regexp_match(p_ref, '^cv:[A-Za-z0-9_.:-]{1,64}:([0-9]{1,12}):[0-9]{1,4}$');
  if m is not null then
    w := m[1]::bigint;
    return case when w between floor(now_s / 900)::bigint - 4 and floor(now_s / 900)::bigint + 1 then p_ref end;
  end if;
  if p_ref ~ '^(kn:[0-9]{1,3}|gi:[A-Za-z0-9_.-]{1,40}|pc:-?[0-9]{1,7},-?[0-9]{1,7}:[0-9]{1,3})$' then
    return p_ref || '@' || floor(now_s / 600)::bigint;
  end if;
  return null;
end $$;
revoke all on function private.ff_tier_thread(text, text), private.ff_src_roll(text, double precision, double precision, boolean),
  private.ff_src_cats(double precision[]),
  private.ff_on_isle(jsonb), private.ff_kill_key(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. the drops and the claims
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.ff_drops (
  id           bigserial primary key,
  character_id uuid not null references public.characters (id) on delete cascade,
  source       text not null check (source in ('kill', 'elite', 'bosscave', 'dungeon', 'tartarus')),
  ref          text not null check (char_length(ref) between 1 and 120),  -- the kill's key / the claim's name or id
  site         text,                                                        -- the boss cave / the dungeon
  items        jsonb not null default '[]'::jsonb,                          -- [[item, n], ...] ([] : the roll gave nothing)
  at           timestamptz not null default now(),
  acked_at     timestamptz,                                                 -- in her satchel (and granted)
  unique (character_id, source, ref)
);
create index if not exists ff_drops_pending on private.ff_drops (character_id) where acked_at is null;
create index if not exists ff_drops_site on private.ff_drops (character_id, source, site, at desc);
alter table private.ff_drops enable row level security;
revoke all on private.ff_drops from public, anon, authenticated;
revoke all on sequence private.ff_drops_id_seq from public, anon, authenticated;
-- every kill name paid (by anyone): a death rolls once
create table if not exists private.ff_kill_seen (
  key          text primary key,
  character_id uuid not null,
  at           timestamptz not null default now()
);
create index if not exists ff_kill_seen_at on private.ff_kill_seen (at);
alter table private.ff_kill_seen enable row level security;
revoke all on private.ff_kill_seen from public, anon, authenticated;

-- the answer for one drop row
create or replace function private.ff_drop_json(d private.ff_drops) returns jsonb
language sql immutable set search_path = ''
as $$ select jsonb_build_object('id', d.id, 'source', d.source, 'site', d.site, 'items', d.items, 'acked', d.acked_at is not null) $$;
revoke all on function private.ff_drop_json(private.ff_drops) from public, anon, authenticated;

-- the kills her page settled: [[name, level, flags (1 elite, 2 leader)], ...]
create or replace function public.ff_kills(p_char uuid, p_kills jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cfg jsonb; K jsonb; c public.characters%rowtype; isle boolean; e jsonb; ref text; lv int; fl int;
  cls text; it text; d private.ff_drops; kk text; drops jsonb := '[]'::jsonb; n_roll int := 0; n_dup int := 0; n_bad int := 0; n_grey int := 0; n_rate int := 0;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_char is null or jsonb_typeof(p_kills) is distinct from 'array' then raise exception 'BAD_ARGS' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if not private.ff_src_on() then raise exception 'FF_DISABLED' using errcode = 'P0001'; end if;
  cfg := private.ff_src_cfg(); K := cfg -> 'kill';
  if jsonb_array_length(p_kills) > coalesce((K ->> 'batch')::int, 40) then raise exception 'BAD_ARGS' using errcode = 'P0001'; end if;
  if private.rl_take('ffkc:' || c.id::text, coalesce((K ->> 'calls_burst')::numeric, 6), coalesce((K ->> 'calls_per_s')::numeric, 0.5), 1) < 1 then
    raise exception 'FF_BUSY' using errcode = 'P0001';
  end if;
  if random() < 0.02 then delete from private.ff_kill_seen where at < now() - interval '1 day'; end if; -- (the names keep a day)
  isle := private.ff_on_isle(c.world);
  for e in select x from jsonb_array_elements(p_kills) x loop
    if jsonb_typeof(e) is distinct from 'array' or jsonb_typeof(e -> 0) is distinct from 'string' or jsonb_typeof(e -> 1) is distinct from 'number' then n_bad := n_bad + 1; continue; end if;
    ref := e ->> 0; kk := private.ff_kill_key(ref);
    if kk is null then n_bad := n_bad + 1; continue; end if;
    lv := least(9999, greatest(0, floor((e ->> 1)::numeric)))::int;
    fl := case when jsonb_typeof(e -> 2) = 'number' then least(255, greatest(0, floor((e ->> 2)::numeric)))::int else 0 end;
    if lv < 1 or lv < coalesce(c.level, 1) - coalesce((K ->> 'grey_gap')::int, 20) or lv > coalesce(c.level, 1) + coalesce((K ->> 'over_gap')::int, 40) then
      n_grey := n_grey + 1; continue;
    end if;
    if private.rl_take('ffk:' || c.id::text, coalesce((K ->> 'burst')::numeric, 120), coalesce((K ->> 'per_s')::numeric, 1), 1) < 1 then n_rate := n_rate + 1; continue; end if;
    insert into private.ff_kill_seen (key, character_id) values (kk, c.id) on conflict on constraint ff_kill_seen_pkey do nothing;
    if not found then n_dup := n_dup + 1; continue; end if;
    cls := 'kill';
    if (fl & 3) > 0 and private.rl_take('ffe:' || c.id::text, coalesce((K ->> 'elite_burst')::numeric, 6), coalesce((K ->> 'elite_per_s')::numeric, 0.008333), 1) >= 1 then cls := 'elite'; end if;
    n_roll := n_roll + 1;
    it := private.ff_src_roll(cls, random(), random(), isle);
    if it is not null then
      d := null;
      insert into private.ff_drops (character_id, source, ref, items) values (c.id, cls, kk, jsonb_build_array(jsonb_build_array(it, 1)))
        on conflict on constraint ff_drops_character_id_source_ref_key do nothing returning * into d;
      if d.id is not null then drops := drops || private.ff_drop_json(d); end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'drops', drops, 'n', jsonb_build_object('rolled', n_roll, 'dup', n_dup, 'refused', n_bad, 'grey', n_grey, 'rate', n_rate), 'isle', isle);
end $$;
revoke all on function public.ff_kills(uuid, jsonb) from public, anon;
grant execute on function public.ff_kills(uuid, jsonb) to authenticated;

-- one completion claim's row: rolled once (class p_cls), the catalysts' own rolls too for an endgame one; the same row ever after
create or replace function private.ff_claim_row(p_char uuid, p_source text, p_ref text, p_site text, p_cls text) returns private.ff_drops
language plpgsql volatile security definer set search_path = ''
as $$
declare d private.ff_drops; it text; items jsonb := '[]'::jsonb;
begin
  it := private.ff_src_roll(p_cls, random(), random(), false);
  if it is not null then items := items || jsonb_build_array(jsonb_build_array(it, 1)); end if;
  if p_cls = 'endgame' then items := items || private.ff_src_cats(array[random(), random(), random(), random()]); end if;
  insert into private.ff_drops (character_id, source, ref, site, items, acked_at)
    values (p_char, p_source, p_ref, p_site, items, case when jsonb_array_length(items) = 0 then now() end)
    on conflict on constraint ff_drops_character_id_source_ref_key do nothing returning * into d;
  if d.id is null then select * into d from private.ff_drops where character_id = p_char and source = p_source and ref = p_ref; end if;
  return d;
end $$;
revoke all on function private.ff_claim_row(uuid, text, text, text, text) from public, anon, authenticated;

-- a boss cave's keeper fell, and she hurt it (online/bosscaves.js CaveBoss.die on her page): her completion claim
create or replace function public.ff_boss_claim(p_char uuid, p_cave text, p_ref text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cfg jsonb; B jsonb; c public.characters%rowtype; m text[]; ep bigint; now_ep bigint := floor(extract(epoch from now()) / 900)::bigint;
  d private.ff_drops; last_at timestamptz;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_char is null or p_cave is null or p_ref is null or char_length(p_ref) > 96 then raise exception 'BAD_ARGS' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  select * into d from private.ff_drops where character_id = c.id and source = 'bosscave' and ref = p_ref and site = p_cave;
  if found then return private.ff_drop_json(d) || '{"repeat": true}'::jsonb; end if;
  if not private.ff_src_on() then raise exception 'FF_DISABLED' using errcode = 'P0001'; end if;
  cfg := private.ff_src_cfg(); B := cfg -> 'bosscaves' -> p_cave;
  if jsonb_typeof(B) is distinct from 'array' then raise exception 'FF_BAD_SOURCE' using errcode = 'P0001'; end if;
  m := regexp_match(p_ref, '^cv:boss_([A-Za-z0-9_]{1,40}):([0-9]{1,12}):[0-9]{1,4}$');
  if m is null or m[1] <> p_cave then raise exception 'FF_BAD_SOURCE' using errcode = 'P0001'; end if;
  ep := m[2]::bigint;
  if ep < now_ep - 4 or ep > now_ep + 1 then raise exception 'FF_BAD_SOURCE' using errcode = 'P0001'; end if;
  if coalesce(c.level, 1) < (B ->> 0)::int - coalesce((cfg ->> 'boss_lv_gap')::int, 20) then raise exception 'FF_LEVEL' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('ff_boss:' || c.id::text));
  select max(x.at) into last_at from private.ff_drops x where x.character_id = c.id and x.source = 'bosscave' and x.site = p_cave;
  if last_at is not null and last_at > now() - make_interval(mins => (B ->> 1)::int) then
    raise exception 'FF_COOLDOWN' using errcode = 'P0001';
  end if;
  d := private.ff_claim_row(c.id, 'bosscave', p_ref, p_cave, case when (B ->> 0)::int >= coalesce((cfg ->> 'endgame_level')::int, 190) then 'endgame' else 'mid' end);
  insert into private.ff_kill_seen (key, character_id) values (p_ref, c.id) on conflict on constraint ff_kill_seen_pkey do nothing; -- (the keeper is no ordinary kill too)
  return private.ff_drop_json(d);
end $$;
revoke all on function public.ff_boss_claim(uuid, text, text) from public, anon;
grant execute on function public.ff_boss_claim(uuid, text, text) to authenticated;

-- a party dungeon's completion: her dungeon_claim reward row is the proof (an eligible member, within the dungeon's own cap)
create or replace function public.ff_dungeon_claim(p_char uuid, p_inst uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cfg jsonb; dg text; top int; d private.ff_drops;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_char is null or p_inst is null then raise exception 'BAD_ARGS' using errcode = 'P0001'; end if;
  perform private.my_char(p_char);
  select * into d from private.ff_drops where character_id = p_char and source = 'dungeon' and ref = p_inst::text;
  if found then return private.ff_drop_json(d) || '{"repeat": true}'::jsonb; end if;
  if not private.ff_src_on() then raise exception 'FF_DISABLED' using errcode = 'P0001'; end if;
  if not exists (select 1 from private.dungeon_rewards r where r.instance_id = p_inst and r.character_id = p_char) then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  select i.dungeon into dg from private.dungeon_instances i where i.id = p_inst;
  cfg := private.ff_src_cfg(); top := (cfg -> 'dungeons' ->> dg)::int;
  if top is null then raise exception 'FF_BAD_SOURCE' using errcode = 'P0001'; end if;
  d := private.ff_claim_row(p_char, 'dungeon', p_inst::text, dg, case when top >= coalesce((cfg ->> 'endgame_level')::int, 190) then 'endgame' else 'mid' end);
  return private.ff_drop_json(d);
end $$;
revoke all on function public.ff_dungeon_claim(uuid, uuid) from public, anon;
grant execute on function public.ff_dungeon_claim(uuid, uuid) to authenticated;

-- Tartarus's extra Divine (0.4% per eligible reward): DISABLED until Roy approves (config 'tartarus'.enabled); the event's own
-- rewards and rules are untouched
create or replace function public.ff_tartarus_claim(p_char uuid, p_event uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); d private.ff_drops;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_char is null or p_event is null then raise exception 'BAD_ARGS' using errcode = 'P0001'; end if;
  perform private.my_char(p_char);
  select * into d from private.ff_drops where character_id = p_char and source = 'tartarus' and ref = p_event::text;
  if found then return private.ff_drop_json(d) || '{"repeat": true}'::jsonb; end if;
  if not private.ff_src_on() or coalesce((private.ff_src_cfg() #>> '{tartarus,enabled}')::boolean, false) is not true then
    return jsonb_build_object('ok', true, 'disabled', true, 'items', '[]'::jsonb);
  end if;
  if not exists (select 1 from private.tartarus_rewards r where r.event_id = p_event and r.character_id = p_char) then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  d := private.ff_claim_row(p_char, 'tartarus', p_event::text, 'tartarus', 'tartarus');
  return private.ff_drop_json(d);
end $$;
revoke all on function public.ff_tartarus_claim(uuid, uuid) from public, anon;
grant execute on function public.ff_tartarus_claim(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. into her satchel: what waits, and the ack (the anticheat's grants, her own: 'satchel', as dungeon_ack)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.ff_drops_pending(p_char uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.my_char(p_char);
  return coalesce((select jsonb_agg(private.ff_drop_json(d) order by d.id) from private.ff_drops d
                    where d.character_id = p_char and d.acked_at is null and d.at > now() - interval '14 days'), '[]'::jsonb);
end $$;
create or replace function public.ff_drops_ack(p_char uuid, p_ids bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); d private.ff_drops; it jsonb; done_ bigint[] := '{}';
begin
  perform private.my_char(p_char);
  if p_ids is null or cardinality(p_ids) > 100 then raise exception 'BAD_ARGS' using errcode = 'P0001'; end if;
  for d in update private.ff_drops x set acked_at = now() where x.character_id = p_char and x.id = any (p_ids) and x.acked_at is null returning x.* loop
    done_ := done_ || d.id;
    for it in select * from jsonb_array_elements(d.items) loop
      if (it ->> 1)::int > 0 then
        insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, it ->> 0, (it ->> 1)::int, (it ->> 1)::int, 'satchel');
      end if;
    end loop;
  end loop;
  return jsonb_build_object('ok', true, 'acked', to_jsonb(done_));
end $$;
revoke all on function public.ff_drops_pending(uuid), public.ff_drops_ack(uuid, bigint[]) from public, anon;
grant execute on function public.ff_drops_pending(uuid), public.ff_drops_ack(uuid, bigint[]) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. the thread recipes FF-CRAFT-01..05 (js/fateforge_rules.js RECIPES, recipeIns), idempotent per craft id
-- ---------------------------------------------------------------------------------------------------------------------
-- what one craft takes ([[item, n]], threads first), makes and costs; null ins: no such recipe / no valid type
create or replace function private.ff_recipe(p_recipe text, p_type text, out ins jsonb, out outid text, out fee bigint)
language plpgsql immutable set search_path = ''
as $$
declare typed boolean := p_recipe in ('FF-CRAFT-02', 'FF-CRAFT-03', 'FF-CRAFT-04', 'FF-CRAFT-05');
begin
  if typed and (p_type is null or p_type not in ('power', 'def', 'speed', 'stats')) then return; end if;
  case p_recipe
    when 'FF-CRAFT-01' then ins := '[["ff_thr_001", 5]]'; outid := 'ff_thr_002'; fee := 100;
    when 'FF-CRAFT-02' then ins := '[["ff_thr_002", 4]]'; outid := private.ff_tier_thread('woven', p_type); fee := 400;
    when 'FF-CRAFT-03' then ins := jsonb_build_array(jsonb_build_array(private.ff_tier_thread('woven', p_type), 3), '["ff_mat_emb", 2]'::jsonb);
                            outid := private.ff_tier_thread('tempered', p_type); fee := 1200;
    when 'FF-CRAFT-04' then ins := jsonb_build_array(jsonb_build_array(private.ff_tier_thread('tempered', p_type), 3), '["ff_mat_emb", 4]'::jsonb);
                            outid := private.ff_tier_thread('mythic', p_type); fee := 3000;
    when 'FF-CRAFT-05' then ins := jsonb_build_array(jsonb_build_array(private.ff_tier_thread('mythic', p_type), 2), '["ff_mat_mor", 30]'::jsonb, '["ff_mat_emb", 16]'::jsonb);
                            outid := private.ff_tier_thread('divine', p_type); fee := 8000;
    else return;
  end case;
end $$;
revoke all on function private.ff_recipe(text, text) from public, anon, authenticated;

create table if not exists private.ff_crafts (
  craft        uuid primary key,
  character_id uuid not null references public.characters (id) on delete cascade,
  recipe       text not null,
  type         text,
  result       jsonb not null,
  at           timestamptz not null default now()
);
create index if not exists ff_crafts_char on private.ff_crafts (character_id, at desc);
alter table private.ff_crafts enable row level security;
revoke all on private.ff_crafts from public, anon, authenticated;

create or replace function public.ff_craft(p_char uuid, p_recipe text, p_type text, p_craft uuid, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); prev private.ff_crafts%rowtype; c public.characters%rowtype; h jsonb; rc record; it jsonb; items jsonb; res jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_char is null or p_rev is null or p_recipe is null or p_craft is null then raise exception 'BAD_ARGS' using errcode = 'P0001'; end if;
  select * into prev from private.ff_crafts where craft = p_craft;
  if found then
    if prev.character_id = p_char and prev.recipe = p_recipe and prev.type is not distinct from p_type
       and exists (select 1 from public.characters x where x.id = p_char and x.account_id = uid) then return prev.result || '{"repeat": true}'::jsonb; end if;
    raise exception 'FF_CRAFT_MISMATCH' using errcode = 'P0001';
  end if;
  if p_recipe not in ('FF-CRAFT-01', 'FF-CRAFT-02', 'FF-CRAFT-03', 'FF-CRAFT-04', 'FF-CRAFT-05') then raise exception 'FF_BAD_RECIPE' using errcode = 'P0001'; end if;
  select * into rc from private.ff_recipe(p_recipe, p_type);
  if rc.ins is null or rc.outid is null then raise exception 'FF_BAD_TYPE' using errcode = 'P0001'; end if;
  if not private.ff_on() then raise exception 'FF_DISABLED' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  if c.rev is distinct from p_rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  h := case when jsonb_typeof(c.world -> 'hero') = 'object' then c.world -> 'hero' else '{}'::jsonb end;
  for it in select * from jsonb_array_elements(rc.ins) loop
    if (it ->> 0) like 'ff_thr_%' and private.ff_item_count(h, it ->> 0) < (it ->> 1)::bigint then raise exception 'FF_NO_THREAD' using errcode = 'P0001'; end if;
  end loop;
  for it in select * from jsonb_array_elements(rc.ins) loop
    if (it ->> 0) like 'ff_mat_%' and private.ff_item_count(h, it ->> 0) < (it ->> 1)::bigint then raise exception 'FF_NO_MAT' using errcode = 'P0001'; end if;
  end loop;
  if coalesce(c.drachma, 0) < rc.fee then raise exception 'FF_NO_FEE' using errcode = 'P0001'; end if;
  if private.rl_take('ffc:' || c.id::text, 5, 2, 1) < 1 then raise exception 'FF_BUSY' using errcode = 'P0001'; end if;
  -- the one write: every input off, the one result on, the fee off the purse, the rev +1
  items := case when jsonb_typeof(h -> 'items') = 'object' then h -> 'items' else '{}'::jsonb end;
  for it in select * from jsonb_array_elements(rc.ins) loop
    items := items || jsonb_build_object(it ->> 0, private.ff_item_count(jsonb_build_object('items', items), it ->> 0) - (it ->> 1)::bigint);
    if (items ->> (it ->> 0))::bigint <= 0 then items := items - (it ->> 0); end if;
  end loop;
  items := items || jsonb_build_object(rc.outid, private.ff_item_count(jsonb_build_object('items', items), rc.outid) + 1);
  update public.characters
     set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', jsonb_set(h, '{items}', items)),
         drachma = drachma - rc.fee, rev = rev + 1, updated_at = now()
   where id = c.id;
  res := jsonb_build_object('rev', c.rev + 1, 'out', rc.outid, 'ins', rc.ins, 'fee', rc.fee, 'drachma', c.drachma - rc.fee);
  insert into private.ff_crafts (craft, character_id, recipe, type, result) values (p_craft, c.id, p_recipe, p_type, res);
  return res;
end $$;
revoke all on function public.ff_craft(uuid, text, text, uuid, int) from public, anon;
grant execute on function public.ff_craft(uuid, text, text, uuid, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. the anticheat's list: the two catalysts, as the threads (kind 'fate')
-- ---------------------------------------------------------------------------------------------------------------------
insert into private.ac_items (id, kind) values
  -- ac_fateforge_sources:begin
  ('ff_mat_emb','fate'), ('ff_mat_mor','fate')
  -- ac_fateforge_sources:end
on conflict (id) do update set kind = excluded.kind;
