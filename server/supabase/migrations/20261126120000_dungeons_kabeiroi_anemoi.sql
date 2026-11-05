-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: PARTY DUNGEONS 2 and 3 (The Kabeiroi Furnace, levels 40-60; The Vault of the Anemoi,
-- levels 80-100), the dungeon party cap of 6 and the loot tables (Roy 05.11). The game: js/online/dungeons/* (data.js holds
-- the same numbers: tests/dungeons23_sql.mjs checks both agree), design: Documentation/dungeons/DESIGN.md.
--   private.online_config 'dungeons'   cap 8 -> 6 (inside a dungeon; the social party stays at 8), ref_party 4 -> 6 (the
--        calibration's reference party: six at the top of the range in ~420 s), dungeon 1's boss HP for that party,
--        dungeons 2 and 3 built (their HP, stages and reward), and every built dungeon's `loot` table
--   dungeon_claim(p_char, p_inst)       the roll: with the dungeon's `loot`, every clearer gets the loot table's items (ETC and
--        potions, each row its own chance; at least one item) and one gear roll (it may give none: {gear: null}); without
--        `loot`, the first round's fixed reward as before. Once per member (the rewards row's primary key), as before.
--   dungeon_ack(p_char, p_inst, p_gear) as before; a reward without gear takes p_gear null or 'none' (no gear grant)
-- Only updates of the config row (jsonb_set, the other keys kept) and two functions replaced: it can be run again.
-- Paste it after 20261125120000_skills_v2_points.sql (it needs 20261124120000_party_dungeons.sql).
-- =====================================================================================================================

update private.online_config set value = jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(value,
    '{cap}', '6'::jsonb),
    '{ref_party}', '6'::jsonb),
    '{list,rootbound}', coalesce(value #> '{list,rootbound}', '{}'::jsonb) || '{"n": 1, "lv_min": 20, "lv_max": 30, "built": true, "hp": 801500, "stages": 7,
      "reward": {"exp": 5200, "drachma": 900, "potion": "potion_hp3", "potions": 3, "relics": 2, "gear_lv": 30, "epic": 0.30, "legendary": 0.04},
      "loot": {"etc": [["m_stone", 0.6, 2, 4], ["m_iron", 0.5, 1, 3], ["m_spore", 0.4, 1, 3], ["m_crystal", 0.1, 1, 1], ["relic", 0.5, 1, 2]],
               "potions": [["potion_hp3", 0.85, 2, 4], ["potion_mp3", 0.6, 2, 3]],
               "gear": {"lvl": [24, 30], "chance": 0.55, "rarity": {"common": 0.83, "rare": 0.15, "epic": 0.02, "legendary": 0}}}}'::jsonb),
    '{list,kabeiroi}', coalesce(value #> '{list,kabeiroi}', '{}'::jsonb) || '{"n": 2, "lv_min": 40, "lv_max": 60, "built": true, "hp": 13862200, "stages": 7,
      "reward": {"exp": 28200, "drachma": 1450, "potion": "potion_hp4", "potions": 3, "relics": 3, "gear_lv": 60, "epic": 0.30, "legendary": 0.04},
      "loot": {"etc": [["m_bronze", 0.6, 2, 4], ["m_ember", 0.5, 1, 3], ["m_obsidian", 0.4, 1, 2], ["m_sulfur", 0.45, 2, 4], ["relic", 0.55, 1, 3]],
               "potions": [["potion_hp4", 0.85, 2, 4], ["potion_mp4", 0.65, 2, 3]],
               "gear": {"lvl": [52, 60], "chance": 0.6, "rarity": {"common": 0.80, "rare": 0.155, "epic": 0.04, "legendary": 0.005}}}}'::jsonb),
    '{list,anemoi}', coalesce(value #> '{list,anemoi}', '{}'::jsonb) || '{"n": 3, "lv_min": 80, "lv_max": 100, "built": true, "hp": 269531600, "stages": 7,
      "reward": {"exp": 189500, "drachma": 2550, "potion": "potion_hp5", "potions": 3, "relics": 4, "gear_lv": 100, "epic": 0.32, "legendary": 0.05},
      "loot": {"etc": [["m_feather", 0.6, 2, 5], ["m_ecto", 0.45, 1, 3], ["m_crystal", 0.3, 1, 2], ["m_soul", 0.06, 1, 1], ["m_eye", 0.05, 1, 1], ["relic", 0.6, 2, 3]],
               "potions": [["potion_hp5", 0.85, 2, 4], ["potion_mp5", 0.65, 2, 3], ["potion_hp6", 0.15, 1, 2]],
               "gear": {"lvl": [90, 100], "chance": 0.65, "rarity": {"common": 0.78, "rare": 0.16, "epic": 0.05, "legendary": 0.01}}}}'::jsonb),
  updated_at = now()
where key = 'dungeons';

-- ---------------------------------------------------------------------------------------------------------------------
-- the loot roll (the same as js/online/dungeons/rules.js rollLoot): L = the dungeon's `loot`. Returns {items, gear}.
-- ---------------------------------------------------------------------------------------------------------------------
create or replace function private.dg_roll_loot(L jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare items jsonb := '[]'::jsonb; r jsonb; G jsonb; W jsonb; s numeric; u numeric; rar text := 'common'; k text; lv int; gear jsonb := null;
begin
  for r in select e from jsonb_array_elements(coalesce(L -> 'etc', '[]'::jsonb)) e union all select e from jsonb_array_elements(coalesce(L -> 'potions', '[]'::jsonb)) e loop
    if random() < (r ->> 1)::numeric then
      items := items || jsonb_build_array(jsonb_build_array(r ->> 0, (r ->> 2)::int + floor(random() * ((r ->> 3)::int - (r ->> 2)::int + 1))::int));
    end if;
  end loop;
  if jsonb_array_length(items) = 0 and jsonb_array_length(coalesce(L -> 'potions', '[]'::jsonb)) > 0 then
    items := jsonb_build_array(jsonb_build_array(L #>> '{potions,0,0}', (L #>> '{potions,0,2}')::int));
  end if;
  G := L -> 'gear';
  if G is not null and random() < (G ->> 'chance')::numeric then
    W := coalesce(G -> 'rarity', '{"common": 1}'::jsonb);
    s := coalesce((W ->> 'common')::numeric, 0) + coalesce((W ->> 'rare')::numeric, 0) + coalesce((W ->> 'epic')::numeric, 0) + coalesce((W ->> 'legendary')::numeric, 0);
    u := random() * s;
    foreach k in array array['legendary', 'epic', 'rare', 'common'] loop
      if u < coalesce((W ->> k)::numeric, 0) then rar := k; exit; end if;
      u := u - coalesce((W ->> k)::numeric, 0);
    end loop;
    lv := case when rar = 'common' then (G #>> '{lvl,0}')::int + floor(random() * ((G #>> '{lvl,1}')::int - (G #>> '{lvl,0}')::int + 1))::int else (G #>> '{lvl,1}')::int end;
    gear := jsonb_build_object('grade', case rar when 'legendary' then 2 when 'epic' then 1 else 0 end, 'rarity', rar, 'lv', lv, 'seed', floor(random() * 2147483647)::bigint);
  end if;
  return jsonb_build_object('items', items, 'gear', gear);
end $$;

create or replace function public.dungeon_claim(p_char uuid, p_inst uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare x record; D jsonb; R jsonb; u numeric; grade int; rw jsonb; fresh boolean := false; row_ private.dungeon_rewards;
begin
  select * into x from private.dg_member(p_char, p_inst);
  if (x.inst).state not in ('done', 'closed') or (x.inst).done_at is null then raise exception 'NOT_DONE' using errcode = 'P0001'; end if;
  if not (x.mem).eligible then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  select * into row_ from private.dungeon_rewards where instance_id = p_inst and character_id = p_char;
  if not found then
    D := private.dg_cfg() -> 'list' -> (x.inst).dungeon; R := D -> 'reward';
    rw := jsonb_build_object('exp', (R ->> 'exp')::bigint, 'drachma', round((R ->> 'drachma')::numeric * (0.9 + random() * 0.2))::bigint);
    if D ? 'loot' then
      rw := rw || private.dg_roll_loot(D -> 'loot');
    else
      u := random(); grade := case when u < (R ->> 'legendary')::numeric then 2 when u < (R ->> 'legendary')::numeric + (R ->> 'epic')::numeric then 1 else 0 end;
      rw := rw || jsonb_build_object('items', jsonb_build_array(jsonb_build_array(R ->> 'potion', (R ->> 'potions')::int), jsonb_build_array('relic', (R ->> 'relics')::int)),
        'gear', jsonb_build_object('grade', grade, 'lv', (R ->> 'gear_lv')::int, 'seed', floor(random() * 2147483647)::bigint));
    end if;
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
declare uid uuid := auth.uid(); row_ private.dungeon_rewards; lv int; want int; it jsonb; gid text;
begin
  perform private.my_char(p_char);
  select * into row_ from private.dungeon_rewards where instance_id = p_inst and character_id = p_char for update;
  if not found then raise exception 'NOT_ELIGIBLE' using errcode = 'P0001'; end if;
  if row_.acked_at is not null then return jsonb_build_object('ok', true, 'acked', true, 'again', true); end if;
  if jsonb_typeof(row_.reward -> 'gear') is distinct from 'object' then
    -- no gear in this roll: nothing to check, nothing to grant but the items
    if p_gear is not null and p_gear <> 'none' then raise exception 'GEAR_INVALID' using errcode = 'P0001'; end if;
    gid := null;
  else
    want := (row_.reward #>> '{gear,lv}')::int;
    lv := private.ac_item_level(p_gear);
    if p_gear is null or char_length(p_gear) > 120 or (lv is not null and (lv < want - 8 or lv > want + 2)) then raise exception 'GEAR_INVALID' using errcode = 'P0001'; end if;
    gid := p_gear;
  end if;
  update private.dungeon_rewards set acked_at = now(), gear_id = gid where instance_id = p_inst and character_id = p_char;
  -- the anticheat's save check counts these as given, not as unexplained gains (its grants, the character's own)
  for it in select * from jsonb_array_elements(coalesce(row_.reward -> 'items', '[]'::jsonb)) loop
    if (it ->> 1)::int > 0 then insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, it ->> 0, (it ->> 1)::int, (it ->> 1)::int, 'satchel'); end if;
  end loop;
  if gid is not null then
    insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, gid, 1, 1, 'satchel');
  end if;
  if (row_.reward ->> 'drachma')::bigint > 0 then
    insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values (uid, p_char, 'drachma', (row_.reward ->> 'drachma')::bigint, (row_.reward ->> 'drachma')::bigint, 'satchel');
  end if;
  perform private.dg_log(p_inst, p_char, 'ack', jsonb_build_object('gear', gid));
  return jsonb_build_object('ok', true, 'acked', true, 'again', false);
end $$;

revoke all on function private.dg_roll_loot(jsonb) from public, anon, authenticated;
revoke all on function public.dungeon_claim(uuid, uuid), public.dungeon_ack(uuid, uuid, text) from public, anon;
grant execute on function public.dungeon_claim(uuid, uuid), public.dungeon_ack(uuid, uuid, text) to authenticated;
