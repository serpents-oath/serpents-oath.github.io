-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: ANTICHEAT, the server's own checks (Roy 31.10: "I'd also like an ANTICHEAT system").
-- Runs after 20261109120000_chat_translate.sql. It can be run again (tables are made if missing, functions replaced,
-- the two wrapped functions are wrapped once; see 3 and 4).
--
-- Why here: the game is JavaScript in a page; anyone can change the page or call the API without it. There is no game
-- server, so the database is the only place that cannot be edited by a player. What it already kept before this file:
-- EXP and drachma GAINS through two time buckets (report_progress, 20261030120000_phase_e_progress.sql), the stat points,
-- jobs, Waters of Lethe, skill purchases (learn_job_skill), job quests (job_advance), trades (trade_confirm), chat (rate
-- limit, mutes). What it did not look at: the world save (what she carries: hero.items, weapons, gear), refused reports
-- were not recorded anywhere, and nobody watched positions. This file adds:
--
--   1. private.anticheat_flags: an APPEND-ONLY log (no update, no delete: a trigger refuses both) of what looked wrong,
--      with a severity (info < low < medium < high < critical), the account, the character, a kind, details and the
--      source (save | progress | witness | client | auto). The same (character, kind) is written at most once per
--      `throttle_s` (600 s) unless the new one is more severe. GMs read it with admin_anticheat_flags() (and the chat
--      command /flags), mark rows reviewed with admin_anticheat_review() (a second table: the log itself never changes),
--      and see private.anticheat_board (one line per character) in the SQL editor.
--   2. FLAG, DON'T BAN. Only `critical` flags (things an unmodified game cannot produce) count toward the automatic
--      response: `kick_after` (2) critical flags of one account within 24 hours => a KICK for `kick_minutes` (30): it
--      cannot enter the world (rt_hello: KICKED), cannot write presence / positions / party messages (the Realtime write
--      policies), and its chat is muted for the same time (private.chat_mutes). Saves and reports keep working, so
--      nothing an honest player earned is lost. `auto_kick` (true) turns it off. GMs lift it (admin_anticheat_lift).
--      An account that is a GM (profiles.is_admin) is never kicked.
--   3. THE WORLD SAVE (save_character_world, wrapped: the function before this file is kept, renamed
--      private.ac_save_world_inner, and the new one calls it, then checks what was saved against the world saved before):
--        * item_unknown (medium): hero.items gains an id the game does not have (private.ac_items: the game's ITEMS, made
--          from the booted online game, tests/anticheat.mjs "lists" checks it is exactly the game's; quest-only items
--          qi_... are the game's by their prefix). Kept (a stale list must never delete a real item), flagged.
--        * item_count (critical): a count that is not a whole number >= 0 (removed / rounded down) or over STACK_MAX =
--          96 slots x 9,999 = 959,904 of one item (cut to it; js/satchel.js BAG: a tab has at most 96 slots).
--        * item_rate (medium; critical over `rate_crit_x` = 20 x the allowance): more item units gained since the last save
--          than ALLOW = `item_burst` (3,000) + `item_rate` (10) x the seconds since that save (at most `window_s`, 900:
--          so at most 12,000 units in one save). Saves come every 15 s; an honest hunt brings 1-2 units a second, a shop
--          sells one at a time. Quest items and keys are not counted (next point). Trades are not counted (trade_confirm
--          writes the saved world itself, so a trade's items are already in the world the next save is compared with).
--        * quest_item_excess (low): a quest item or key (kind quest / key, or qi_...) above `quest_max` (99): no quest asks
--          for more than 20.
--        * kit_rate (medium; high over 10 x): weapons + gear + their spare copies gained over `kit_burst` (60) +
--          `kit_rate` (0.5) a second since the last save.
--        * equip_level (medium): a weapon or piece put on whose level (written in its id: name@37, f~base~37~g~salt) is
--          over the character's level + `equip_margin` (5). The game never lets her wear one (rpg.js canWield/canWear).
--      Only what CHANGED since the previous save is judged: everything a beta character already held when this file ran
--      (or holds now) is grandfathered by that rule alone. A GM (admin unlocked) is not checked.
--   4. EXP AND DRACHMAS (report_progress, wrapped the same way: private.ac_report_progress_inner):
--        * exp_blatant (high): a report whose EXP gain is over `exp_blatant_x` (10) x the bucket's size (CAP, already
--          4.5 x need(level + 20)). It was refused before (PROGRESS_TOO_FAST) and still is, but a refusal is an error and an
--          error rolls the call back (nothing could be logged). Now that case is answered without an error:
--          {refused: 'PROGRESS_TOO_FAST', level, exp: the server's} and nothing changes; a smaller excess still raises
--          PROGRESS_TOO_FAST as before (an honest report that came early fits a little later).
--        * drachma_held (medium over `held_medium_x` = 20 x DCAP, high over `held_high_x` = 200 x DCAP): the part of a
--          purse report the drachma bucket held back. An honest windfall over the bucket is held a few seconds; a forged
--          purse is held forever and grows. (DCAP at level 1 is 5,587; at 60, 52,350.)
--      Levels are checked as before (EXP must fit the level: EXP_INVALID; levels never go down: LEVEL_DOWN).
--   5. MOVEMENT. The server never sees a position (they go player to player over Realtime broadcast). Players see each
--      other's signed positions; ac_witness(p_target, 'speed', {v, n}) is what a page reports when another player kept
--      moving faster than any mount (js/online/avatars.js: over 120 m/s for 4 position messages in a row, spanning a
--      second or more; a gallop is <= 21 m/s; a teleport is one jump, never 4). The reporter and the target must both be
--      in the world, on different accounts; one report per reporter and target per 300 s, 30 an hour per reporter.
--      witness_speed (low); witness_speed_confirmed (medium) once 2 different accounts saw it within 15 minutes. A
--      witness never kicks anyone (a group of players could lie together).
--   6. THE LAUNCHER (for later): ac_client_report(kind, detail) lets the launcher / the game report on itself
--      (integrity: a game file not matching the signed manifest; devtools). low, never kicks: a cheater just does not
--      call it. Nothing calls it yet (the launcher's code is being reworked; anticheat.md describes the hook).
--
-- Every number above is in private.online_config 'anticheat' (tunable without a code change; missing keys fall back to
-- the defaults in private.ac_num).
-- New errors: KICKED (rt_hello). New functions: ac_witness, ac_client_report, ac_kicked (players);
-- admin_anticheat_flags, admin_anticheat_review, admin_anticheat_lift (GMs).
-- A LATER MIGRATION THAT REPLACES save_character_world OR report_progress must replace private.ac_save_world_inner /
-- private.ac_report_progress_inner instead (same arguments), or the checks are gone; if it does replace the public one,
-- running this file again wraps the new one (the old inner is dropped). tests/anticheat.mjs checks both are wrapped.
-- tests/anticheat.mjs runs this file on a plain Postgres and checks every rule (legit play passes, forged values flag).
-- Paste it after 20261109120000_chat_translate.sql.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- the numbers
-- ---------------------------------------------------------------------------------------------------------------------
insert into private.online_config (key, value) values ('anticheat', '{
  "throttle_s": 600, "auto_kick": true, "kick_after": 2, "kick_minutes": 30,
  "stack_max": 959904, "item_burst": 3000, "item_rate": 10, "window_s": 900, "rate_crit_x": 20, "quest_max": 99,
  "kit_burst": 60, "kit_rate": 0.5, "equip_margin": 5,
  "exp_blatant_x": 10, "held_medium_x": 20, "held_high_x": 200,
  "witness_gap_s": 300, "witness_hour": 30, "witness_confirm": 2, "witness_window_s": 900
}'::jsonb) on conflict (key) do nothing;

create or replace function private.ac_num(p_key text, p_default numeric) returns numeric
language sql stable security definer set search_path = ''
as $$ select coalesce((select case when jsonb_typeof(value -> p_key) = 'number' then (value ->> p_key)::numeric end
                       from private.online_config where key = 'anticheat'), p_default) $$;
create or replace function private.ac_on(p_key text, p_default boolean) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select case when jsonb_typeof(value -> p_key) = 'boolean' then (value ->> p_key)::boolean end
                       from private.online_config where key = 'anticheat'), p_default) $$;
create or replace function private.ac_rank(p_sev text) returns int
language sql immutable set search_path = ''
as $$ select case p_sev when 'info' then 0 when 'low' then 1 when 'medium' then 2 when 'high' then 3 when 'critical' then 4 end $$;
revoke all on function private.ac_num(text, numeric), private.ac_on(text, boolean), private.ac_rank(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. the log (append-only), its reviews, the kicks
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.anticheat_flags (
  id           bigserial primary key,
  at           timestamptz not null default now(),
  account_id   uuid,                 -- (no foreign keys: the log outlives a deleted character or account)
  character_id uuid,
  kind         text not null,
  severity     text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  source       text not null check (source in ('save', 'progress', 'witness', 'client', 'auto', 'gm')),
  detail       jsonb not null default '{}'::jsonb
);
create index if not exists anticheat_flags_char on private.anticheat_flags (character_id, kind, at desc);
create index if not exists anticheat_flags_acc on private.anticheat_flags (account_id, severity, at desc);
create index if not exists anticheat_flags_at on private.anticheat_flags (at desc);
alter table private.anticheat_flags enable row level security;
revoke all on private.anticheat_flags from public, anon, authenticated;

create or replace function private.ac_append_only() returns trigger
language plpgsql set search_path = ''
as $$ begin raise exception 'APPEND_ONLY' using errcode = 'P0001'; end $$;
revoke all on function private.ac_append_only() from public, anon, authenticated;
drop trigger if exists anticheat_flags_append_only on private.anticheat_flags;
create trigger anticheat_flags_append_only before update or delete on private.anticheat_flags
  for each row execute function private.ac_append_only();

-- a GM's note on a flag (looked at: fine / cheating / ...); the flag itself is never changed
create table if not exists private.anticheat_reviews (
  id       bigserial primary key,
  flag_id  bigint not null references private.anticheat_flags (id),
  by_uid   uuid not null,
  verdict  text not null check (verdict in ('ok', 'cheat', 'unsure')),
  note     text check (char_length(note) <= 500),
  at       timestamptz not null default now()
);
create index if not exists anticheat_reviews_flag on private.anticheat_reviews (flag_id);
alter table private.anticheat_reviews enable row level security;
revoke all on private.anticheat_reviews from public, anon, authenticated;

-- automatic (and GM) kicks: the account may not enter the world until `until` (or lifted)
create table if not exists private.anticheat_kicks (
  id         bigserial primary key,
  account_id uuid not null,
  until      timestamptz not null,
  reason     text,
  set_by     uuid,                   -- null: automatic
  at         timestamptz not null default now(),
  lifted_at  timestamptz,
  lifted_by  uuid
);
create index if not exists anticheat_kicks_acc on private.anticheat_kicks (account_id, until desc);
alter table private.anticheat_kicks enable row level security;
revoke all on private.anticheat_kicks from public, anon, authenticated;

-- is this account kicked now? (p_uid null: the caller's)
create or replace function private.ac_kicked_uid(p_uid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.anticheat_kicks k where k.account_id = p_uid and k.until > now() and k.lifted_at is null) $$;
revoke all on function private.ac_kicked_uid(uuid) from public, anon, authenticated;
create or replace function public.ac_kicked() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.ac_kicked_uid(auth.uid()) $$;
revoke all on function public.ac_kicked() from public, anon, authenticated;
grant execute on function public.ac_kicked() to authenticated;

-- the automatic response: only critical flags count, only `kick_after` of them in 24 hours, never a GM's account
create or replace function private.ac_enforce(p_uid uuid, p_char uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare n int; mins numeric := private.ac_num('kick_minutes', 30); till timestamptz;
begin
  if p_uid is null or not private.ac_on('auto_kick', true) then return; end if;
  if exists (select 1 from public.profiles p where p.id = p_uid and p.is_admin) then return; end if;
  if private.ac_kicked_uid(p_uid) then return; end if;
  select count(*) into n from private.anticheat_flags f where f.account_id = p_uid and f.severity = 'critical' and f.at > now() - interval '24 hours';
  if n < private.ac_num('kick_after', 2) then return; end if;
  -- (a kick already served in the last 24 hours counted these flags: a new one needs new critical flags since it)
  if exists (select 1 from private.anticheat_kicks k where k.account_id = p_uid and k.set_by is null and k.at > now() - interval '24 hours')
     and (select count(*) from private.anticheat_flags f where f.account_id = p_uid and f.severity = 'critical'
            and f.at > (select max(k.at) from private.anticheat_kicks k where k.account_id = p_uid and k.set_by is null)) < private.ac_num('kick_after', 2) then
    return;
  end if;
  till := now() + make_interval(secs => mins * 60);
  insert into private.anticheat_kicks (account_id, until, reason) values (p_uid, till, 'anticheat: ' || n || ' critical flags in 24 h');
  insert into private.chat_mutes (account_id, until, reason, set_by) values (p_uid, till, 'anticheat', null)
    on conflict (account_id) do update set until = greatest(chat_mutes.until, excluded.until), reason = excluded.reason, set_by = null, set_at = now();
  delete from private.rt_active where account_id = p_uid; -- (chat and whispers: NOT_IN_WORLD until it enters again, which it cannot)
  insert into private.anticheat_flags (account_id, character_id, kind, severity, source, detail)
    values (p_uid, p_char, 'auto_kick', 'info', 'auto', jsonb_build_object('until', till, 'critical_24h', n));
end $$;
revoke all on function private.ac_enforce(uuid, uuid) from public, anon, authenticated;

-- write a flag (unless the same character and kind was flagged as severely in the last throttle_s); returns whether written
create or replace function private.ac_flag(p_uid uuid, p_char uuid, p_kind text, p_sev text, p_detail jsonb, p_source text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if exists (select 1 from private.anticheat_flags f
              where f.kind = p_kind and f.at > now() - make_interval(secs => private.ac_num('throttle_s', 600))
                and (case when p_char is null then f.account_id = p_uid and f.character_id is null else f.character_id = p_char end)
                and private.ac_rank(f.severity) >= private.ac_rank(p_sev)) then
    return false;
  end if;
  insert into private.anticheat_flags (account_id, character_id, kind, severity, source, detail)
    values (p_uid, p_char, p_kind, p_sev, p_source, coalesce(p_detail, '{}'::jsonb));
  if p_sev = 'critical' then perform private.ac_enforce(p_uid, p_char); end if;
  return true;
end $$;
revoke all on function private.ac_flag(uuid, uuid, text, text, jsonb, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. the world save
-- ---------------------------------------------------------------------------------------------------------------------
-- the game's items (js/weapons.js ITEMS and every module that adds to it, read from the booted online game) and their
-- kind; not drachma / lethe_water (the server's own, stripped from every save) nor the quest-only qi_... (by prefix).
-- tests/anticheat.mjs "lists" reads the rows between the marks and checks they are exactly the game's.
create table if not exists private.ac_items (
  id   text primary key,
  kind text not null
);
alter table private.ac_items enable row level security;
revoke all on private.ac_items from public, anon, authenticated;
delete from private.ac_items;
insert into private.ac_items (id, kind) values
  -- ac_items:begin
  ('achilles_spear','quest'), ('arcadian_hide','quest'), ('ares_bronze','quest'), ('ariadne_thread','quest'),
  ('boar_track','quest'), ('boar_tusk','trophy'), ('broken_statuette','quest'), ('bronze_key','key'),
  ('canned_meat','quest'), ('charon_obol','key'), ('cm_adamant','craft'), ('cm_ichor','craft'),
  ('cm_moonsilver','craft'), ('cm_orichalcum','craft'), ('cm_phoenix','craft'), ('cm_selene','craft'),
  ('cm_spark','craft'), ('cm_talos','craft'), ('cm_titan_ember','craft'), ('cm_void','craft'), ('deer_hide','trophy'),
  ('den_key','quest'), ('exp_potion','potion'), ('fate_thread','quest'), ('fishing_net','quest'),
  ('fleece_thread','quest'), ('forge_chart','craft'), ('garum_jar','quest'), ('gaze_stone','quest'),
  ('goat_horn','trophy'), ('golden_apple','trophy'), ('gorgon_blood','quest'), ('great_feather','quest'),
  ('gryphon_egg','quest'), ('gryphon_nest','quest'), ('hades_cap','quest'), ('harpy_feather','trophy'),
  ('hecate_key','quest'), ('honey_jar','quest'), ('hoplon_shard','quest'), ('key_memory','key'), ('key_tide','key'),
  ('key_wind','key'), ('kirrha_herb','quest'), ('lore_scroll','scroll'), ('lost_amphora','quest'),
  ('lost_scroll','quest'), ('lt_beach','trophy'), ('lt_cave','trophy'), ('lt_desert','trophy'), ('lt_farm','trophy'),
  ('lt_forest','trophy'), ('lt_mountain','trophy'), ('lt_plains','trophy'), ('lt_ruins','trophy'), ('lt_sea','trophy'),
  ('lt_swamp','trophy'), ('lt_underworld','trophy'), ('lt_volcanic','trophy'), ('lyre_string','quest'),
  ('m_antler','trophy'), ('m_ash','trophy'), ('m_bone','trophy'), ('m_bronze','trophy'), ('m_chitin','trophy'),
  ('m_claw','trophy'), ('m_clay','trophy'), ('m_cloth','trophy'), ('m_coral','trophy'), ('m_crystal','trophy'),
  ('m_ecto','trophy'), ('m_ember','trophy'), ('m_eye','trophy'), ('m_fang','trophy'), ('m_feather','trophy'),
  ('m_fiber','trophy'), ('m_hide','trophy'), ('m_horn','trophy'), ('m_ink','trophy'), ('m_iron','trophy'),
  ('m_obsidian','trophy'), ('m_pearl','trophy'), ('m_pincer','trophy'), ('m_quill','trophy'), ('m_resin','trophy'),
  ('m_salt','trophy'), ('m_sand','trophy'), ('m_scale','trophy'), ('m_shell','trophy'), ('m_silk','trophy'),
  ('m_slime','trophy'), ('m_soul','trophy'), ('m_spore','trophy'), ('m_stone','trophy'), ('m_sulfur','trophy'),
  ('m_venom','trophy'), ('mastic_resin','quest'), ('minotaur_horn','trophy'), ('moly','quest'), ('moly_herb','quest'),
  ('muse_note','quest'), ('olive_branch','quest'), ('potion_hp','potion'), ('potion_mp','potion'),
  ('rain_ring','quest'), ('raw_meat','trophy'), ('relic','relic'), ('riddle_scroll','quest'), ('rose_oil','quest'),
  ('sacred_lamp','quest'), ('sacred_snakeskin','quest'), ('scythian_gorytos','quest'), ('sealed_letter','quest'),
  ('serpent_scale','trophy'), ('shepherd_flute','quest'), ('sig_aethon','trophy'), ('sig_amphisbaena','trophy'),
  ('sig_amphoraGolem','trophy'), ('sig_arachne','trophy'), ('sig_arcadianBear','trophy'),
  ('sig_aristaeusWasp','trophy'), ('sig_artemisStag','trophy'), ('sig_ashSmith','trophy'), ('sig_asp','trophy'),
  ('sig_asphodelCreeper','trophy'), ('sig_aurochs','trophy'), ('sig_badger','trophy'), ('sig_banditSlinger','trophy'),
  ('sig_basilisk','trophy'), ('sig_batrachian','trophy'), ('sig_blemmyes','trophy'), ('sig_bloodTick','trophy'),
  ('sig_boar','trophy'), ('sig_bogMound','trophy'), ('sig_boneArcher','trophy'), ('sig_boneAsp','trophy'),
  ('sig_boneBreaker','trophy'), ('sig_boneHoplite','trophy'), ('sig_boneVulture','trophy'), ('sig_boread','trophy'),
  ('sig_brambleLash','trophy'), ('sig_bronzeAutomaton','trophy'), ('sig_caveIsopod','trophy'),
  ('sig_caveOoze','trophy'), ('sig_caveOozelet','trophy'), ('sig_centaur','trophy'), ('sig_centaurBrute','trophy'),
  ('sig_cerberusWhelp','trophy'), ('sig_ceryneianHind','trophy'), ('sig_cetusWhelp','trophy'),
  ('sig_chimeraWhelp','trophy'), ('sig_cinderHawk','trophy'), ('sig_cinderViper','trophy'),
  ('sig_coralWarden','trophy'), ('sig_corax','trophy'), ('sig_crab','trophy'), ('sig_crystalGolem','trophy'),
  ('sig_cyclops','trophy'), ('sig_desertMonitor','trophy'), ('sig_deserter','trophy'), ('sig_diomedesMare','trophy'),
  ('sig_dryad','trophy'), ('sig_dustWraith','trophy'), ('sig_emberFrill','trophy'), ('sig_emberHound','trophy'),
  ('sig_empusa','trophy'), ('sig_enceladusBrood','trophy'), ('sig_erinys','trophy'), ('sig_eurynomos','trophy'),
  ('sig_fetteredShade','trophy'), ('sig_fiddlerBrute','trophy'), ('sig_fieldMole','trophy'),
  ('sig_fireBeetle','trophy'), ('sig_frostShade','trophy'), ('sig_gadfly','trophy'), ('sig_gegenes','trophy'),
  ('sig_giantLeech','trophy'), ('sig_glowLeech','trophy'), ('sig_goldenRam','trophy'), ('sig_gorgonite','trophy'),
  ('sig_grainBeetle','trophy'), ('sig_grassHare','trophy'), ('sig_gryphon','trophy'), ('sig_hamadryad','trophy'),
  ('sig_harpy','trophy'), ('sig_heroWraith','trophy'), ('sig_hippocamp','trophy'), ('sig_hollowHoplite','trophy'),
  ('sig_hound','trophy'), ('sig_hydraling','trophy'), ('sig_jackalRaider','trophy'), ('sig_kallikantzaros','trophy'),
  ('sig_karkinos','trophy'), ('sig_keres','trophy'), ('sig_khalkotauros','trophy'), ('sig_khione','trophy'),
  ('sig_kobalos','trophy'), ('sig_kourai','trophy'), ('sig_kouretes','trophy'), ('sig_ladonWhelp','trophy'),
  ('sig_laistrygon','trophy'), ('sig_lamia','trophy'), ('sig_lampad','trophy'), ('sig_lanternAngler','trophy'),
  ('sig_lavaSpawn','trophy'), ('sig_lernaSnake','trophy'), ('sig_letoFrog','trophy'), ('sig_lion','trophy'),
  ('sig_locust','trophy'), ('sig_lostsoul','trophy'), ('sig_lotusBloom','trophy'), ('sig_lycan','trophy'),
  ('sig_lynx','trophy'), ('sig_maenad','trophy'), ('sig_mantisShrimp','trophy'), ('sig_marathonBull','trophy'),
  ('sig_marmot','trophy'), ('sig_marshCroc','trophy'), ('sig_marshGnat','trophy'), ('sig_marshLight','trophy'),
  ('sig_marshSnapper','trophy'), ('sig_medusaJelly','trophy'), ('sig_miasma','trophy'), ('sig_mimic','trophy'),
  ('sig_minotaurKin','trophy'), ('sig_mourner','trophy'), ('sig_muleKicker','trophy'), ('sig_myrmex','trophy'),
  ('sig_nemean','trophy'), ('sig_nykteris','trophy'), ('sig_obAcherusia','trophy'), ('sig_obAeolus','trophy'),
  ('sig_obAlphStrix','trophy'), ('sig_obAmazArcher','trophy'), ('sig_obAmazPriestess','trophy'),
  ('sig_obAmazon','trophy'), ('sig_obAmphis','trophy'), ('sig_obAmphora','trophy'), ('sig_obArachneKin','trophy'),
  ('sig_obArchivist','trophy'), ('sig_obArgoDeserter','trophy'), ('sig_obAriadne','trophy'),
  ('sig_obAsclAsp','trophy'), ('sig_obAshWraith','trophy'), ('sig_obAsphodel','trophy'),
  ('sig_obAsterionKin','trophy'), ('sig_obAthlete','trophy'), ('sig_obAtlantean','trophy'),
  ('sig_obAtlasThrall','trophy'), ('sig_obAurochs','trophy'), ('sig_obAvalanche','trophy'),
  ('sig_obBacchant','trophy'), ('sig_obBacchant2','trophy'), ('sig_obBadger','trophy'), ('sig_obBat','trophy'),
  ('sig_obBeaver','trophy'), ('sig_obBilly','trophy'), ('sig_obBlizzard','trophy'), ('sig_obBogMound','trophy'),
  ('sig_obBoltCyclops','trophy'), ('sig_obBoneBreaker','trophy'), ('sig_obBoread','trophy'),
  ('sig_obBramble','trophy'), ('sig_obBrigand','trophy'), ('sig_obBronzeMatron','trophy'),
  ('sig_obBrownBear','trophy'), ('sig_obCabeiri','trophy'), ('sig_obCaveSpider','trophy'), ('sig_obCaveTick','trophy'),
  ('sig_obCentaur','trophy'), ('sig_obCerbWhelp','trophy'), ('sig_obCetusWhelp','trophy'), ('sig_obChimera','trophy'),
  ('sig_obChiosLamia','trophy'), ('sig_obCinderHawk','trophy'), ('sig_obCinderViper','trophy'),
  ('sig_obCirceSwine','trophy'), ('sig_obColossusChild','trophy'), ('sig_obCorLion','trophy'),
  ('sig_obCorLycan','trophy'), ('sig_obCoralWarden','trophy'), ('sig_obCorfuBoar','trophy'),
  ('sig_obCorfuEmpusa','trophy'), ('sig_obCorfuGorgon','trophy'), ('sig_obCorsair','trophy'),
  ('sig_obCorybant','trophy'), ('sig_obCorycian','trophy'), ('sig_obCretanBat','trophy'),
  ('sig_obCretanBull','trophy'), ('sig_obCroc','trophy'), ('sig_obCrystal','trophy'), ('sig_obDaedalus','trophy'),
  ('sig_obDelosCrab','trophy'), ('sig_obDiomedesMare','trophy'), ('sig_obDionLion','trophy'),
  ('sig_obDionSatyr','trophy'), ('sig_obDodonaDryad','trophy'), ('sig_obDrowned','trophy'),
  ('sig_obDrownedGuard','trophy'), ('sig_obDuneWraith','trophy'), ('sig_obEcholing','trophy'),
  ('sig_obElisBear','trophy'), ('sig_obElisHind','trophy'), ('sig_obEmberFrill','trophy'),
  ('sig_obEmberOozelet','trophy'), ('sig_obEmpusa','trophy'), ('sig_obEnceBrood','trophy'),
  ('sig_obEpiTroglo','trophy'), ('sig_obEurynomos','trophy'), ('sig_obExile','trophy'), ('sig_obFallen','trophy'),
  ('sig_obFettered','trophy'), ('sig_obFiddler','trophy'), ('sig_obFieldRat','trophy'), ('sig_obForgeAuto','trophy'),
  ('sig_obForgeBeetle','trophy'), ('sig_obForgeTick','trophy'), ('sig_obFox','trophy'), ('sig_obFrogman','trophy'),
  ('sig_obFrostGigas','trophy'), ('sig_obFrostMaiden','trophy'), ('sig_obGadfly','trophy'),
  ('sig_obGardenGryphon','trophy'), ('sig_obGiantBones','trophy'), ('sig_obGiantShade','trophy'),
  ('sig_obGlowLeech','trophy'), ('sig_obGnat','trophy'), ('sig_obGoldLotus','trophy'), ('sig_obGoldRam','trophy'),
  ('sig_obGoldSpider','trophy'), ('sig_obGoose','trophy'), ('sig_obGorAmph','trophy'), ('sig_obGorBasilisk','trophy'),
  ('sig_obGorKer','trophy'), ('sig_obGorSpider','trophy'), ('sig_obGorgonite','trophy'), ('sig_obGraeae','trophy'),
  ('sig_obGrainBeetle','trophy'), ('sig_obGraveAsp','trophy'), ('sig_obGraveHound','trophy'),
  ('sig_obGraveOoze','trophy'), ('sig_obGytTriton','trophy'), ('sig_obHeliosHawk','trophy'), ('sig_obHelot','trophy'),
  ('sig_obHenThief','trophy'), ('sig_obHeraFury','trophy'), ('sig_obHermit','trophy'), ('sig_obHeroShade','trophy'),
  ('sig_obHeroWraith','trophy'), ('sig_obHeron','trophy'), ('sig_obHesShade','trophy'), ('sig_obHesperid','trophy'),
  ('sig_obHornet','trophy'), ('sig_obHuntsman','trophy'), ('sig_obHydraling','trophy'), ('sig_obIceCrystal','trophy'),
  ('sig_obIceWolf','trophy'), ('sig_obIdaean','trophy'), ('sig_obInkImp','trophy'), ('sig_obInkShade','trophy'),
  ('sig_obIsleCrab','trophy'), ('sig_obIsleCyclops','trophy'), ('sig_obIsleGoat','trophy'), ('sig_obIsopod','trophy'),
  ('sig_obIsthWolf','trophy'), ('sig_obKarkinos','trophy'), ('sig_obKastVryk','trophy'), ('sig_obKastWolf','trophy'),
  ('sig_obKer','trophy'), ('sig_obKore','trophy'), ('sig_obKosHoplite','trophy'), ('sig_obKosKer','trophy'),
  ('sig_obKouretes','trophy'), ('sig_obKrikri','trophy'), ('sig_obKrypteia','trophy'), ('sig_obLadonEldest','trophy'),
  ('sig_obLadonWhelp','trophy'), ('sig_obLaistrygon','trophy'), ('sig_obLakeCroc','trophy'),
  ('sig_obLakeHydra','trophy'), ('sig_obLapith','trophy'), ('sig_obLaurionMiner','trophy'),
  ('sig_obLavaSpawn','trophy'), ('sig_obLeech','trophy'), ('sig_obLemSmoke','trophy'), ('sig_obLernaSnake','trophy'),
  ('sig_obLesLion','trophy'), ('sig_obLesRam','trophy'), ('sig_obLesSiren','trophy'), ('sig_obLetoFrog','trophy'),
  ('sig_obLostSoul','trophy'), ('sig_obLotus','trophy'), ('sig_obMacBear','trophy'), ('sig_obMagmaOoze','trophy'),
  ('sig_obMantis','trophy'), ('sig_obMarathonBull','trophy'), ('sig_obMarshLight','trophy'),
  ('sig_obMasticBeetle','trophy'), ('sig_obMasticDryad','trophy'), ('sig_obMazeCentipede','trophy'),
  ('sig_obMazeMourner','trophy'), ('sig_obMazeShade','trophy'), ('sig_obMeropsHarpy','trophy'),
  ('sig_obMiasma','trophy'), ('sig_obMillGolem','trophy'), ('sig_obMinosBull','trophy'), ('sig_obMole','trophy'),
  ('sig_obMonitor','trophy'), ('sig_obMossborn','trophy'), ('sig_obMourner','trophy'), ('sig_obMule','trophy'),
  ('sig_obMykDrowned','trophy'), ('sig_obMykGull','trophy'), ('sig_obMyrina','trophy'), ('sig_obMyrmex','trophy'),
  ('sig_obNRHoplite','trophy'), ('sig_obNRKer','trophy'), ('sig_obNRMourner','trophy'), ('sig_obNRScolo','trophy'),
  ('sig_obNaupGull','trophy'), ('sig_obNaxMaenad','trophy'), ('sig_obNeas','trophy'), ('sig_obNeleusMare','trophy'),
  ('sig_obNemeaCub','trophy'), ('sig_obOarsman','trophy'), ('sig_obObsColossus','trophy'), ('sig_obOldTusk','trophy'),
  ('sig_obOliveBoar','trophy'), ('sig_obOliveCrow','trophy'), ('sig_obOlm','trophy'), ('sig_obOlyFrost','trophy'),
  ('sig_obOlyGryphon','trophy'), ('sig_obOracleDove','trophy'), ('sig_obOrionHound','trophy'),
  ('sig_obOrionScorpion','trophy'), ('sig_obOwl','trophy'), ('sig_obPanSatyr','trophy'), ('sig_obPanther','trophy'),
  ('sig_obPardus','trophy'), ('sig_obParnRam','trophy'), ('sig_obPeacock','trophy'), ('sig_obPeakHarpy','trophy'),
  ('sig_obPelionBear','trophy'), ('sig_obPelionCent','trophy'), ('sig_obPeltast','trophy'),
  ('sig_obPetrified','trophy'), ('sig_obPhalangite','trophy'), ('sig_obPhix','trophy'), ('sig_obPhlegra','trophy'),
  ('sig_obPindGigas','trophy'), ('sig_obPindIbex','trophy'), ('sig_obPirate','trophy'), ('sig_obPitch','trophy'),
  ('sig_obPlague','trophy'), ('sig_obPolybotes','trophy'), ('sig_obPolyphKin','trophy'), ('sig_obPyCultist','trophy'),
  ('sig_obPylRaider','trophy'), ('sig_obPythiaMask','trophy'), ('sig_obPythonBrood','trophy'),
  ('sig_obReaper','trophy'), ('sig_obReefSiren','trophy'), ('sig_obRhodKouros','trophy'),
  ('sig_obRhodSlinger','trophy'), ('sig_obRockSiren','trophy'), ('sig_obSalamander','trophy'),
  ('sig_obSamCrystal','trophy'), ('sig_obSamHoplite','trophy'), ('sig_obSamLioness','trophy'),
  ('sig_obSamPriestess','trophy'), ('sig_obSandEel','trophy'), ('sig_obScarecrow','trophy'),
  ('sig_obScheriaLynx','trophy'), ('sig_obScolo','trophy'), ('sig_obScrollThief','trophy'),
  ('sig_obScyllaPup','trophy'), ('sig_obSeaIsopod','trophy'), ('sig_obSelloi','trophy'), ('sig_obShipwright','trophy'),
  ('sig_obShoreMonitor','trophy'), ('sig_obSilkWasp','trophy'), ('sig_obSlinger','trophy'),
  ('sig_obSnakePriestess','trophy'), ('sig_obSnapTurtle','trophy'), ('sig_obSnapper','trophy'),
  ('sig_obSnowBear','trophy'), ('sig_obSnowPardus','trophy'), ('sig_obSpartos','trophy'),
  ('sig_obSporeGhoul','trophy'), ('sig_obSquall','trophy'), ('sig_obStag','trophy'), ('sig_obStheno','trophy'),
  ('sig_obStoneSerpent','trophy'), ('sig_obStoneborn','trophy'), ('sig_obStormGryphon','trophy'),
  ('sig_obStymBird','trophy'), ('sig_obSuitor','trophy'), ('sig_obSunShade','trophy'), ('sig_obTayLynx','trophy'),
  ('sig_obTayTusk','trophy'), ('sig_obTeiresias','trophy'), ('sig_obTelchSorc','trophy'), ('sig_obTelchine','trophy'),
  ('sig_obThebCentaur','trophy'), ('sig_obThebCrow','trophy'), ('sig_obThessWolf','trophy'),
  ('sig_obThornTreant','trophy'), ('sig_obThraceLycan','trophy'), ('sig_obTitanThrall','trophy'),
  ('sig_obToadstool','trophy'), ('sig_obTrapdoor','trophy'), ('sig_obTrapper','trophy'),
  ('sig_obTrikHoplite','trophy'), ('sig_obTrikStrix','trophy'), ('sig_obTunnelWorm','trophy'),
  ('sig_obTyphonSpawn','trophy'), ('sig_obTyrrhene','trophy'), ('sig_obVineMaw','trophy'),
  ('sig_obVrykolakas','trophy'), ('sig_obWarden','trophy'), ('sig_obWarhorse','trophy'), ('sig_obWineOoze','trophy'),
  ('sig_obWitch','trophy'), ('sig_obWreckTurtle','trophy'), ('sig_obWrecker','trophy'), ('sig_obZakrosGiant','trophy'),
  ('sig_obZeusEagle','trophy'), ('sig_obsidianBrute','trophy'), ('sig_olm','trophy'), ('sig_orthrus','trophy'),
  ('sig_osAegAngler','trophy'), ('sig_osAegKrait','trophy'), ('sig_osAegSquid','trophy'), ('sig_osBayJelly','trophy'),
  ('sig_osBayPuffer','trophy'), ('sig_osBayRay','trophy'), ('sig_osCorJelly','trophy'), ('sig_osCorPuffer','trophy'),
  ('sig_osCorRay','trophy'), ('sig_osCreJelly','trophy'), ('sig_osCrePuffer','trophy'), ('sig_osCreRay','trophy'),
  ('sig_osIonAngler','trophy'), ('sig_osIonKrait','trophy'), ('sig_osIonSquid','trophy'), ('sig_osOcnAngler','trophy'),
  ('sig_osOcnKrait','trophy'), ('sig_osOcnSquid','trophy'), ('sig_osSarAngler','trophy'), ('sig_osSarKrait','trophy'),
  ('sig_osSarSquid','trophy'), ('sig_osThrJelly','trophy'), ('sig_osThrPuffer','trophy'), ('sig_osThrRay','trophy'),
  ('sig_pardus','trophy'), ('sig_pitchOoze','trophy'), ('sig_plainsAdder','trophy'), ('sig_plunderGull','trophy'),
  ('sig_polecat','trophy'), ('sig_polypus','trophy'), ('sig_puffer','trophy'), ('sig_pythonling','trophy'),
  ('sig_reaper','trophy'), ('sig_reefSquid','trophy'), ('sig_roadBandit','trophy'), ('sig_rockRam','trophy'),
  ('sig_salamander','trophy'), ('sig_sandEel','trophy'), ('sig_sandMaw','trophy'), ('sig_sandSeer','trophy'),
  ('sig_satyr','trophy'), ('sig_scarab','trophy'), ('sig_scolopendra','trophy'), ('sig_scorpion','trophy'),
  ('sig_screeGolem','trophy'), ('sig_scyllaPup','trophy'), ('sig_seaKrait','trophy'), ('sig_seaNettle','trophy'),
  ('sig_serpent','trophy'), ('sig_shade','trophy'), ('sig_shellHermit','trophy'), ('sig_siren','trophy'),
  ('sig_skeleton','trophy'), ('sig_sminthRat','trophy'), ('sig_smokeShade','trophy'), ('sig_snapTurtle','trophy'),
  ('sig_spearHeron','trophy'), ('sig_sphinx','trophy'), ('sig_spiderling','trophy'), ('sig_spinyLobster','trophy'),
  ('sig_sporeling','trophy'), ('sig_stagBeetle','trophy'), ('sig_stingRay','trophy'), ('sig_stoneSoldier','trophy'),
  ('sig_stoneborn','trophy'), ('sig_strawWatch','trophy'), ('sig_stripedHyena','trophy'), ('sig_strix','trophy'),
  ('sig_stymphalian','trophy'), ('sig_sunSpider','trophy'), ('sig_telchine','trophy'), ('sig_templeGoose','trophy'),
  ('sig_teumessianFox','trophy'), ('sig_thirster','trophy'), ('sig_thornPillar','trophy'),
  ('sig_thornyDevil','trophy'), ('sig_tideLouse','trophy'), ('sig_toadstool','trophy'), ('sig_tombRobber','trophy'),
  ('sig_tragicMask','trophy'), ('sig_trapdoorSpider','trophy'), ('sig_tripod','trophy'), ('sig_triton','trophy'),
  ('sig_troglodyte','trophy'), ('sig_typhonling','trophy'), ('sig_urchinRoller','trophy'), ('sig_vrykolakas','trophy'),
  ('sig_warRooster','trophy'), ('sig_wildGoat','trophy'), ('sig_wolf','trophy'), ('sig_wrecker','trophy'),
  ('spring_water','quest'), ('star_shard','quest'), ('sun_shard','quest'), ('treasure_map','map'),
  ('venom_sac','quest'), ('wine_skin','quest'), ('wolf_pelt','trophy'), ('wool','trophy')
  -- ac_items:end
;

-- the item kind of an id ('quest' for the quest-only qi_..., null when the game does not have it)
create or replace function private.ac_item_kind(p_id text) returns text
language sql stable security definer set search_path = ''
as $$ select case when p_id like 'qi\_%' then 'quest' else (select i.kind from private.ac_items i where i.id = p_id) end $$;
revoke all on function private.ac_item_kind(text) from public, anon, authenticated;

-- the level written in a weapon's or a piece's id (catalog name@37, name@37^e; forged f~base~37~grade~salt), else null
create or replace function private.ac_item_level(p_id text) returns int
language sql immutable set search_path = ''
as $$ select case when p_id ~ '^f~[^~]+~[0-9]{1,4}(~|$)' then split_part(p_id, '~', 3)::int
                  when p_id ~ '@[0-9]{1,4}(\^[el])?$' then substring(p_id from '@([0-9]{1,4})(?:\^[el])?$')::int end $$;
revoke all on function private.ac_item_level(text) from public, anon, authenticated;

-- when each character last saved (the item allowance runs from it)
create table if not exists private.ac_save_state (
  character_id uuid primary key references public.characters (id) on delete cascade,
  at           timestamptz not null default now()
);
alter table private.ac_save_state enable row level security;
revoke all on private.ac_save_state from public, anon, authenticated;

-- what she wears / holds in hand, from a world's hero
create or replace function private.ac_worn(h jsonb) returns text[]
language sql immutable set search_path = ''
as $$ select coalesce(array_agg(x) filter (where x is not null), '{}'::text[]) from (
  select case when jsonb_typeof(h -> 'weapon') = 'string' then h ->> 'weapon' end x
  union all
  select case when jsonb_typeof(v) = 'string' then v #>> '{}' end from jsonb_each(case when jsonb_typeof(h -> 'gear') = 'object' then h -> 'gear' else '{}'::jsonb end) e(k, v)
) s $$;
revoke all on function private.ac_worn(jsonb) from public, anon, authenticated;

-- weapons + gear + their spare copies, from a world's hero
create or replace function private.ac_kit_count(h jsonb) returns numeric
language sql immutable set search_path = ''
as $$ select (case when jsonb_typeof(h -> 'weapons') = 'array' then jsonb_array_length(h -> 'weapons') else 0 end)
           + (case when jsonb_typeof(h -> 'gearOwned') = 'array' then jsonb_array_length(h -> 'gearOwned') else 0 end)
           + coalesce((select sum(greatest(0, least(1000000, (v #>> '{}')::numeric))) from jsonb_each(case when jsonb_typeof(h -> 'spare') = 'object' then h -> 'spare' else '{}'::jsonb end) e(k, v)
                        where jsonb_typeof(v) = 'number'), 0) $$;
revoke all on function private.ac_kit_count(jsonb) from public, anon, authenticated;

-- the checks, on the world just saved (read from the row) against p_old, the world saved before
create or replace function private.ac_check_save(p_uid uuid, p_id uuid, p_old jsonb, p_level int) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  w jsonb; nh jsonb; oh jsonb; ni jsonb; oi jsonb; fixed jsonb; st record; secs numeric;
  smax numeric := private.ac_num('stack_max', 959904); qmax numeric := private.ac_num('quest_max', 99);
  k text; v jsonb; n numeric; o numeric; kind text; changed boolean := false;
  unknown text[] := '{}'; bad text[] := '{}'; over text[] := '{}'; qx text[] := '{}'; units numeric := 0; allow numeric;
  kgain numeric; kallow numeric; e text; lv int; was text[]; hi jsonb := '[]'::jsonb;
begin
  select c.world into w from public.characters c where c.id = p_id;
  if jsonb_typeof(w) <> 'object' then return; end if;
  nh := case when jsonb_typeof(w -> 'hero') = 'object' then w -> 'hero' else '{}'::jsonb end;
  oh := case when jsonb_typeof(p_old) = 'object' and jsonb_typeof(p_old -> 'hero') = 'object' then p_old -> 'hero' else '{}'::jsonb end;
  ni := case when jsonb_typeof(nh -> 'items') = 'object' then nh -> 'items' else '{}'::jsonb end;
  oi := case when jsonb_typeof(oh -> 'items') = 'object' then oh -> 'items' else '{}'::jsonb end;
  select * into st from private.ac_save_state s where s.character_id = p_id;
  secs := least(private.ac_num('window_s', 900), case when st is null then private.ac_num('window_s', 900) else greatest(0, extract(epoch from (now() - st.at))) end);
  insert into private.ac_save_state (character_id, at) values (p_id, now()) on conflict (character_id) do update set at = excluded.at;

  -- the items, one by one
  fixed := ni;
  for k, v in select * from jsonb_each(ni) loop
    o := case when jsonb_typeof(oi -> k) = 'number' then greatest(0, (oi ->> k)::numeric) else 0 end;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric < 0 then
      bad := bad || k; fixed := fixed - k; changed := true; continue;
    end if;
    n := (v #>> '{}')::numeric;
    if n <> floor(n) then bad := bad || k; n := floor(n); fixed := jsonb_set(fixed, array[k], to_jsonb(n)); changed := true; end if;
    if n > smax then over := over || k; n := smax; fixed := jsonb_set(fixed, array[k], to_jsonb(n)); changed := true; end if;
    kind := private.ac_item_kind(k);
    if kind is null and n > o then unknown := unknown || k; end if;
    if kind in ('quest', 'key') then
      if n > qmax and n > o then qx := qx || k; end if;
    else
      units := units + greatest(0, n - o);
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
      jsonb_build_object('units', units, 'allow', round(allow), 'seconds', round(secs)), 'save');
  end if;

  -- weapons and gear
  kgain := private.ac_kit_count(nh) - private.ac_kit_count(oh);
  kallow := private.ac_num('kit_burst', 60) + private.ac_num('kit_rate', 0.5) * secs;
  if kgain > kallow then
    perform private.ac_flag(p_uid, p_id, 'kit_rate', case when kgain > 10 * kallow then 'high' else 'medium' end,
      jsonb_build_object('gained', kgain, 'allow', round(kallow), 'seconds', round(secs)), 'save');
  end if;

  -- what she puts on (new only): never over her level
  was := private.ac_worn(oh);
  foreach e in array private.ac_worn(nh) loop
    lv := private.ac_item_level(e);
    if lv is not null and lv > p_level + private.ac_num('equip_margin', 5) and not (e = any (was)) then
      hi := hi || jsonb_build_object('id', e, 'level', lv);
    end if;
  end loop;
  if jsonb_array_length(hi) > 0 then
    perform private.ac_flag(p_uid, p_id, 'equip_level', 'medium', jsonb_build_object('worn', hi, 'level', p_level), 'save');
  end if;
end $$;
revoke all on function private.ac_check_save(uuid, uuid, jsonb, int) from public, anon, authenticated;

-- wrap the save once (or again, when a later run of an earlier migration put a plain one back): see the header
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public' and p.proname = 'save_character_world' and p.prosrc like '%ac_save_world_inner%') then
    drop function if exists private.ac_save_world_inner(uuid, jsonb, int);
    alter function public.save_character_world(uuid, jsonb, int) set schema private;
    alter function private.save_character_world(uuid, jsonb, int) rename to ac_save_world_inner;
  end if;
end $$;
revoke all on function private.ac_save_world_inner(uuid, jsonb, int) from public, anon, authenticated;

create or replace function public.save_character_world(p_id uuid, p_world jsonb, p_rev int) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); old_w jsonb; lvl int; r int;
begin
  -- (the row locked first, so the world compared with is the one this save replaces)
  select c.world, c.level into old_w, lvl from public.characters c where c.id = p_id and c.account_id = uid for update;
  r := private.ac_save_world_inner(p_id, p_world, p_rev); -- (its own checks and errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, ...)
  if not public.is_admin() then perform private.ac_check_save(uid, p_id, old_w, lvl); end if;
  return r;
end $$;
revoke all on function public.save_character_world(uuid, jsonb, int) from public, anon, authenticated;
grant execute on function public.save_character_world(uuid, jsonb, int) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. EXP and drachmas
-- ---------------------------------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public' and p.proname = 'report_progress' and p.prosrc like '%ac_report_progress_inner%') then
    drop function if exists private.ac_report_progress_inner(uuid, int, bigint, int, bigint, bigint, uuid);
    alter function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid) set schema private;
    alter function private.report_progress(uuid, int, bigint, int, bigint, bigint, uuid) rename to ac_report_progress_inner;
  end if;
end $$;
revoke all on function private.ac_report_progress_inner(uuid, int, bigint, int, bigint, bigint, uuid) from public, anon, authenticated;

create or replace function public.report_progress(p_id uuid, p_level int, p_exp bigint, p_play_seconds int default 0,
  p_drachma bigint default null, p_drachma_base bigint default null, p_session uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); r jsonb; cur record; gain numeric; cap numeric; held numeric; dcap numeric;
begin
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
  held := coalesce((r ->> 'drachma_held')::numeric, 0);
  if held > 0 then
    dcap := private.drachma_cap((r ->> 'level')::int);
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
-- 2. the kick at the door: entering the world (rt_hello, 20261027140000_phase_h_realtime.sql, unchanged but for KICKED)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.rt_hello(p_character uuid, p_key text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if private.ac_kicked_uid(uid) then raise exception 'KICKED' using errcode = 'P0001'; end if;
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
revoke all on function public.rt_hello(uuid, text) from public, anon;
grant execute on function public.rt_hello(uuid, text) to authenticated;

-- ... and on the channels: a kicked account may not write presence, positions or party messages (Realtime checks these
-- policies as a channel is joined). The expressions are the phase H / social ones with the kick added.
do $$
declare p record;
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'anticheat: realtime.messages is not there (Realtime not running): the channel policies are left for later';
    return;
  end if;
  for p in select * from (values
    ('so_rt_world_write', $q$ realtime.messages.extension = 'presence' and (select realtime.topic()) = 'world' and not (select public.ac_kicked()) $q$),
    ('so_rt_zone_write',  $q$ realtime.messages.extension = 'broadcast' and (select realtime.topic()) ~ '^zone:[a-z0-9._-]{1,48}$' and not (select public.ac_kicked()) $q$),
    ('so_rt_party_write', $q$ realtime.messages.extension = 'broadcast' and (select realtime.topic()) ~ '^party:[0-9a-f-]{36}$'
        and (select public.rt_in_party((select realtime.topic()))) and not (select public.ac_kicked()) $q$)
  ) as v (name, expr) loop
    if not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = p.name) then
      execute format('create policy %I on realtime.messages for insert to authenticated with check (%s)', p.name, p.expr);
    else
      execute format('alter policy %I on realtime.messages to authenticated with check (%s)', p.name, p.expr);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. movement: what other players saw
-- ---------------------------------------------------------------------------------------------------------------------
create table if not exists private.ac_witness_log (
  id        bigserial primary key,
  reporter  uuid not null,       -- the reporting account
  target    uuid not null,       -- the character seen
  kind      text not null,
  at        timestamptz not null default now()
);
create index if not exists ac_witness_log_t on private.ac_witness_log (target, kind, at desc);
create index if not exists ac_witness_log_r on private.ac_witness_log (reporter, at desc);
alter table private.ac_witness_log enable row level security;
revoke all on private.ac_witness_log from public, anon, authenticated;

-- "I saw this player do this": p_kind 'speed', p_detail {v: m/s, n: messages in a row}. Returns 'noted' | 'ignored'.
-- Errors: NOT_SIGNED_IN, NOT_IN_WORLD (the reporter), KIND_INVALID.
create or replace function public.ac_witness(p_target uuid, p_kind text, p_detail jsonb default '{}'::jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); me record; tacc uuid; d jsonb := '{}'::jsonb; seen int; win numeric := private.ac_num('witness_window_s', 900);
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind not in ('speed') then raise exception 'KIND_INVALID' using errcode = 'P0001'; end if;
  select a.character_id into me from private.rt_active a where a.account_id = uid;
  if not found then raise exception 'NOT_IN_WORLD' using errcode = 'P0001'; end if;
  -- the target: a character in the world now, of another account
  select a.account_id into tacc from private.rt_active a where a.character_id = p_target and a.at > now() - interval '1 day';
  if tacc is null or tacc = uid then return 'ignored'; end if;
  if exists (select 1 from private.ac_witness_log l where l.reporter = uid and l.target = p_target and l.kind = p_kind
              and l.at > now() - make_interval(secs => private.ac_num('witness_gap_s', 300)))
     or (select count(*) from private.ac_witness_log l where l.reporter = uid and l.at > now() - interval '1 hour') >= private.ac_num('witness_hour', 30) then
    return 'ignored';
  end if;
  insert into private.ac_witness_log (reporter, target, kind) values (uid, p_target, p_kind);
  if jsonb_typeof(p_detail) = 'object' then
    if jsonb_typeof(p_detail -> 'v') = 'number' then d := d || jsonb_build_object('v', round(least(100000, greatest(0, (p_detail ->> 'v')::numeric)), 1)); end if;
    if jsonb_typeof(p_detail -> 'n') = 'number' then d := d || jsonb_build_object('n', least(1000, greatest(0, floor((p_detail ->> 'n')::numeric)))); end if;
  end if;
  d := d || jsonb_build_object('by', me.character_id);
  perform private.ac_flag(tacc, p_target, 'witness_' || p_kind, 'low', d, 'witness');
  select count(distinct l.reporter) into seen from private.ac_witness_log l
   where l.target = p_target and l.kind = p_kind and l.at > now() - make_interval(secs => win);
  if seen >= private.ac_num('witness_confirm', 2) then
    perform private.ac_flag(tacc, p_target, 'witness_' || p_kind || '_confirmed', 'medium', d || jsonb_build_object('witnesses', seen), 'witness');
  end if;
  delete from private.ac_witness_log where at < now() - interval '2 days'; -- (the flags keep what matters; this is a short memory)
  return 'noted';
end $$;
revoke all on function public.ac_witness(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.ac_witness(uuid, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. the launcher / the game about itself (nothing calls it yet). p_kind: integrity | devtools | debugger | other.
-- Returns whether a flag was written. Errors: NOT_SIGNED_IN, KIND_INVALID.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function public.ac_client_report(p_kind text, p_detail jsonb default '{}'::jsonb) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); ch uuid; d jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind not in ('integrity', 'devtools', 'debugger', 'other') then raise exception 'KIND_INVALID' using errcode = 'P0001'; end if;
  select a.character_id into ch from private.rt_active a where a.account_id = uid;
  d := case when jsonb_typeof(p_detail) = 'object' and octet_length(p_detail::text) <= 2048 then p_detail
            else jsonb_build_object('note', left(coalesce(p_detail::text, ''), 500)) end;
  return private.ac_flag(uid, ch, 'client_' || p_kind, 'low', d, 'client');
end $$;
revoke all on function public.ac_client_report(text, jsonb) from public, anon, authenticated;
grant execute on function public.ac_client_report(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- GMs: the board, the flags, a review, lifting a kick
-- ---------------------------------------------------------------------------------------------------------------------
-- one line per flagged character (the SQL editor: select * from private.anticheat_board;)
create or replace view private.anticheat_board as
  select f.character_id, c.name, f.account_id, p.username,
         count(*) filter (where f.severity = 'critical') as critical, count(*) filter (where f.severity = 'high') as high,
         count(*) filter (where f.severity = 'medium') as medium, count(*) filter (where f.severity in ('low', 'info')) as low,
         count(*) filter (where not exists (select 1 from private.anticheat_reviews r where r.flag_id = f.id)) as unreviewed,
         max(f.at) as last_at, array_agg(distinct f.kind) as kinds,
         private.ac_kicked_uid(f.account_id) as kicked_now
    from private.anticheat_flags f
    left join public.characters c on c.id = f.character_id
    left join public.profiles p on p.id = f.account_id
   group by f.character_id, c.name, f.account_id, p.username
   order by max(private.ac_rank(f.severity)) desc, max(f.at) desc;
revoke all on private.anticheat_board from public, anon, authenticated;

-- the latest flags at or above a severity, newest first, with the character's name and the reviews. Errors: NOT_ADMIN.
create or replace function public.admin_anticheat_flags(p_min text default 'low', p_since timestamptz default null, p_limit int default 50) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(x order by x.at desc) from (
    select f.id, f.at, f.kind, f.severity, f.source, f.detail, f.character_id, c.name, f.account_id, p.username,
           private.ac_kicked_uid(f.account_id) as kicked,
           (select jsonb_agg(jsonb_build_object('verdict', r.verdict, 'note', r.note, 'at', r.at) order by r.at) from private.anticheat_reviews r where r.flag_id = f.id) as reviews
      from private.anticheat_flags f
      left join public.characters c on c.id = f.character_id
      left join public.profiles p on p.id = f.account_id
     where private.ac_rank(f.severity) >= coalesce(private.ac_rank(p_min), 0)
       and (p_since is null or f.at >= p_since)
     order by f.at desc
     limit greatest(1, least(500, coalesce(p_limit, 50)))) x), '[]'::jsonb);
end $$;

-- a GM's verdict on a flag (the flag stays as it was). Errors: NOT_ADMIN, NOT_FOUND, VERDICT_INVALID.
create or replace function public.admin_anticheat_review(p_flag bigint, p_verdict text, p_note text default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.require_admin();
begin
  if p_verdict is null or p_verdict not in ('ok', 'cheat', 'unsure') then raise exception 'VERDICT_INVALID' using errcode = 'P0001'; end if;
  if not exists (select 1 from private.anticheat_flags where id = p_flag) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  insert into private.anticheat_reviews (flag_id, by_uid, verdict, note) values (p_flag, uid, p_verdict, left(p_note, 500));
end $$;

-- end an account's kick (and the chat mute the kick set) now. Errors: NOT_ADMIN. Returns how many kicks were lifted.
create or replace function public.admin_anticheat_lift(p_account uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.require_admin(); n int;
begin
  update private.anticheat_kicks set lifted_at = now(), lifted_by = uid where account_id = p_account and lifted_at is null and until > now();
  get diagnostics n = row_count;
  update private.chat_mutes set until = now() where account_id = p_account and reason = 'anticheat' and until > now();
  insert into private.admin_log (user_id, action, detail) values (uid, 'anticheat_lift', jsonb_build_object('account', p_account, 'kicks', n));
  insert into private.anticheat_flags (account_id, kind, severity, source, detail) values (p_account, 'kick_lifted', 'info', 'gm', jsonb_build_object('by', uid, 'kicks', n));
  return n;
end $$;

revoke all on function public.admin_anticheat_flags(text, timestamptz, int), public.admin_anticheat_review(bigint, text, text),
  public.admin_anticheat_lift(uuid) from public, anon, authenticated;
grant execute on function public.admin_anticheat_flags(text, timestamptz, int), public.admin_anticheat_review(bigint, text, text),
  public.admin_anticheat_lift(uuid) to authenticated;
