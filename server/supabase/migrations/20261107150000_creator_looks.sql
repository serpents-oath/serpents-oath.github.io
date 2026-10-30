-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: the character creator's new choices (Roy 29.10).
-- Runs after 20261106120000_server_checks.sql. It can be run again (functions replaced, the row updates find nothing
-- the second time).
--
--   * Outfits: "no Dress / Battle dress; three outfits, all super simple: the white dress, a dress of light-brown
--     leather, a dress of dark cloth" (the same for a man). Per body:
--       f: f_white_dress, f_leather_dress, f_dark_dress        m: m_white_chiton, m_leather_chiton, m_dark_chiton
--     The battle ones (f_battle_dress, m_battle_kit) are no longer valid: the stored looks that have one are given the dark
--     cloth instead (the black battle dress's nearest), and their saved worlds the matching body-slot item: battle_dress
--     becomes dark_chiton (worn and owned). The game does the same on its side for anything it still meets
--     (js/online/appearance.js LEGACY_OUTFIT, play.js onlineSave, heroes.js wearGear).
--   * Skin: exactly four tones (Roy: "Pale" first, "Dark" last): skin_1..skin_3 as before and the new skin_4.
--   * Eyes (new): an eye type, eyes in (round, almond, narrow), and an eye colour, eye_color in (brown, blue, green). Both
--     optional in a look sent to create_character (missing: round, blue, Val's) and always stored.
--   * Trade: the two new creation outfits (leather_chiton, dark_chiton) never change hands, as val_dress and battle_dress
--     (private.trade_untradeable(), 20261106120000_server_checks.sql; the same list plus the two).
-- The client's lists are js/online/appearance.js (BODIES, HAIRS, OUTFITS, SKINS, EYES, EYE_COLORS);
-- server/supabase/test/db.test.mjs checks they agree with valid_appearance(); tests/server_checks.mjs checks the trade list.
-- Paste it after 20261106120000_server_checks.sql.
-- =====================================================================================================================

create or replace function public.valid_appearance(a jsonb) returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select jsonb_typeof(a) = 'object'
    and coalesce(a ->> 'skin', '') in ('skin_1', 'skin_2', 'skin_3', 'skin_4')
    and coalesce(a ->> 'weapon', '') in ('sword', 'spear', 'axe')
    and (not (a ? 'hair_color') or coalesce(a ->> 'hair_color', '') in ('teal', 'black', 'brown', 'auburn', 'blonde', 'white'))
    and (not (a ? 'eyes') or coalesce(a ->> 'eyes', '') in ('round', 'almond', 'narrow'))
    and (not (a ? 'eye_color') or coalesce(a ->> 'eye_color', '') in ('brown', 'blue', 'green'))
    and case a ->> 'body'
      when 'f' then a ->> 'hair' in ('f_braids', 'f_bun', 'f_loose') and a ->> 'outfit' in ('f_white_dress', 'f_leather_dress', 'f_dark_dress')
      when 'm' then a ->> 'hair' in ('m_crop', 'm_curls', 'm_locks') and a ->> 'outfit' in ('m_white_chiton', 'm_leather_chiton', 'm_dark_chiton')
      else false end
$$;

-- create (20261027120000_phase_cd.sql), the same, storing the eyes too
create or replace function public.create_character(p_name text, p_appearance jsonb) returns public.characters
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); problem text; free_slot int; pools jsonb := private.start_pools(); r public.characters;
  start jsonb := (select value from private.online_config where key = 'start');
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  perform 1 from public.profiles where id = uid for update; -- one create / reorder at a time per account
  if not found then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  problem := public.character_name_problem(p_name);
  if problem is not null then raise exception 'NAME_INVALID:%', problem using errcode = 'P0001'; end if;
  if not public.valid_appearance(p_appearance) then raise exception 'APPEARANCE_INVALID' using errcode = 'P0001'; end if;
  select min(s) into free_slot from generate_series(0, 4) s
    where not exists (select 1 from public.characters c where c.account_id = uid and c.slot = s);
  if free_slot is null then raise exception 'SLOTS_FULL' using errcode = 'P0001'; end if;
  begin
    insert into public.characters (account_id, slot, name, name_norm, hp, mp, appearance)
    values (uid, free_slot, normalize(p_name, NFKC), public.norm_name(p_name), (pools ->> 'hp')::int, (pools ->> 'mp')::int,
      jsonb_build_object('v', 1, 'body', p_appearance ->> 'body', 'hair', p_appearance ->> 'hair',
        'hair_color', coalesce(p_appearance ->> 'hair_color', case p_appearance ->> 'body' when 'm' then 'black' else 'teal' end),
        'skin', p_appearance ->> 'skin',
        'eyes', coalesce(p_appearance ->> 'eyes', 'round'), 'eye_color', coalesce(p_appearance ->> 'eye_color', 'blue'),
        'outfit', p_appearance ->> 'outfit', 'weapon', p_appearance ->> 'weapon'))
    returning * into r;
  exception when unique_violation then
    raise exception 'NAME_TAKEN' using errcode = 'P0001';
  end;
  insert into public.character_skills (character_id, skill_id, source, source_ref)
    select r.id, s, 'story', 'start' from jsonb_array_elements_text(coalesce(start -> 'skills', '[]'::jsonb)) s
    on conflict do nothing;
  return r;
end $$;

revoke all on function public.valid_appearance(jsonb), public.create_character(text, jsonb) from public, anon, authenticated;
grant execute on function public.valid_appearance(jsonb) to anon, authenticated, service_role;
grant execute on function public.create_character(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- The characters made before: the battle dress / kit -> the dark cloth, in the look and in the saved world
-- ---------------------------------------------------------------------------------------------------------------------
update public.characters set appearance = jsonb_set(appearance, '{outfit}',
    to_jsonb(case appearance ->> 'outfit' when 'f_battle_dress' then 'f_dark_dress' else 'm_dark_chiton' end))
  where appearance ->> 'outfit' in ('f_battle_dress', 'm_battle_kit');
update public.characters set world = jsonb_set(world, '{hero,gear,body}', '"dark_chiton"')
  where jsonb_typeof(world -> 'hero' -> 'gear') = 'object' and world #>> '{hero,gear,body}' = 'battle_dress';
update public.characters set world = jsonb_set(world, '{hero,gearOwned}',
    coalesce((select jsonb_agg(v order by i) from jsonb_array_elements(world #> '{hero,gearOwned}') with ordinality t(v, i)
      where v <> '"battle_dress"'), '[]'::jsonb)
    || case when (world #> '{hero,gearOwned}') ? 'dark_chiton' then '[]'::jsonb else '["dark_chiton"]'::jsonb end)
  where jsonb_typeof(world #> '{hero,gearOwned}') = 'array' and (world #> '{hero,gearOwned}') ? 'battle_dress';

-- ---------------------------------------------------------------------------------------------------------------------
-- Trade: the creation outfits never change hands (20261106120000_server_checks.sql's list, plus the two new ones;
-- tests/server_checks.mjs reads the list between the two marks below)
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.trade_untradeable() returns text[]
language sql immutable set search_path = ''
as $$ select array[
  -- untradeable:begin
  'achilles_spear', 'arcadian_hide', 'ares_bronze', 'ariadne_thread', 'battle_dress', 'boar_track', 'broken_statuette',
  'bronze_key', 'canned_meat', 'charon_obol', 'dark_chiton', 'den_key', 'fate_thread', 'fishing_net', 'fleece_thread',
  'garum_jar', 'gaze_stone', 'gorgon_blood', 'great_feather', 'gryphon_egg', 'gryphon_nest', 'hades_cap', 'hecate_key',
  'honey_jar', 'hoplon_shard', 'key_memory', 'key_tide', 'key_wind', 'kirrha_herb', 'leather_chiton', 'lost_amphora',
  'lost_scroll', 'lyre_string', 'mastic_resin', 'moly', 'moly_herb', 'muse_note', 'olive_branch', 'rain_ring',
  'riddle_scroll', 'rose_oil', 'sacred_lamp', 'sacred_snakeskin', 'scythian_gorytos', 'sealed_letter', 'shepherd_flute',
  'spring_water', 'val_dress', 'venom_sac', 'wine_skin'
  -- untradeable:end
]::text[] $$;
revoke all on function private.trade_untradeable() from public, anon, authenticated;
