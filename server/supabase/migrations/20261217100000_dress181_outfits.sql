-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: dress181 (Roy 15.11: "I have a black dress in my INVENTORY that I can do nothing with
-- except wear it"). The creator's three outfits (val_dress: the white one, leather_chiton, dark_chiton; either body) are
-- ordinary clothes now: sold at a shop, thrown away, traded and put in the bank like any other piece (the game: js/dispose.js
-- plainOutfit, js/online/trade.js NEVER, js/online/play.js hands the chosen one over once, with a new world, and never again).
--   * private.trade_untradeable(): the list of 20261107150000_creator_looks.sql without the three outfits (the quest items,
--     keys and the old battle_dress stay). trade_norm and bank_deposit read it, so both take the outfits from now on.
--   * public.bank_deposit: 20261122120000_cross_job_skills.sql's, with 'val_dress' taken off its own bound list ('drachma',
--     'lethe_water' and 'battle_dress' stay bound).
-- Nothing else changes; no stored row is touched. Until this runs, the server keeps refusing the outfits in a trade
-- (TRADE_UNTRADEABLE) and in the bank (ITEM_BOUND); the game says so and nothing moves. Selling and throwing need no server change.
-- Runs after every earlier migration; it can be run again. Paste it after 20261216100000_potions178.sql.
-- =====================================================================================================================

create or replace function private.trade_untradeable() returns text[]
language sql immutable set search_path = ''
as $$ select array[
  -- untradeable:begin
  'achilles_spear', 'arcadian_hide', 'ares_bronze', 'ariadne_thread', 'battle_dress', 'boar_track', 'broken_statuette',
  'bronze_key', 'canned_meat', 'charon_obol', 'den_key', 'fate_thread', 'fishing_net', 'fleece_thread',
  'garum_jar', 'gaze_stone', 'gorgon_blood', 'great_feather', 'gryphon_egg', 'gryphon_nest', 'hades_cap', 'hecate_key',
  'honey_jar', 'hoplon_shard', 'key_memory', 'key_tide', 'key_wind', 'kirrha_herb', 'lost_amphora',
  'lost_scroll', 'lyre_string', 'mastic_resin', 'moly', 'moly_herb', 'muse_note', 'olive_branch', 'rain_ring',
  'riddle_scroll', 'rose_oil', 'sacred_lamp', 'sacred_snakeskin', 'scythian_gorytos', 'sealed_letter', 'shepherd_flute',
  'spring_water', 'venom_sac', 'wine_skin'
  -- untradeable:end
]::text[] $$;
revoke all on function private.trade_untradeable() from public, anon, authenticated;

create or replace function public.bank_deposit(p_char uuid, p_kind text, p_id text, p_n int, p_rev int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.characters; h jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_kind not in ('i', 'w', 'g') or not private.item_id_ok(p_id) or p_n is null or p_n < 1 or p_n > private.bank_cap(p_kind) then raise exception 'BANK_INVALID' using errcode = 'P0001'; end if;
  if p_id = any (private.trade_untradeable()) or p_id in ('drachma', 'lethe_water', 'battle_dress') then raise exception 'ITEM_BOUND' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  if c.rev is distinct from p_rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  h := private.trade_take(c.world -> 'hero', jsonb_build_object('i', jsonb_build_array(jsonb_build_array(p_kind, p_id, p_n))));
  if h is null then raise exception 'NOT_ENOUGH' using errcode = 'P0001'; end if;
  perform private.bank_put(uid, p_kind, p_id, p_n);
  update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', h), rev = rev + 1, updated_at = now() where id = c.id;
  return jsonb_build_object('rev', c.rev + 1, 'bank', private.bank_view(uid));
end $$;
revoke all on function public.bank_deposit(uuid, text, text, int, int) from public, anon;
grant execute on function public.bank_deposit(uuid, text, text, int, int) to authenticated;
