-- combat93 (Roy 11.11, "Do exactly what is written in the MD": SerpentsOath_Weapon_Combat_Animation_Overhaul.md, sections 9, 11.1, 15, 23)
-- The server's copy of the level-70 grips and of the bundled pairs' retirement. Safe to run again (it changes nothing the second time).
--
--   1. private.c93_bases: the catalog's one-handed sword / axe, dagger and pair bases (generated from js/catalog.js and the online jobs'
--      catalog by tests/combat93_bases.mjs; base id -> kind, level window, set, job, retired)
--   2. private.c93_half(id): a pair item -> the one-handed item it becomes (the same set's sword / axe / dagger, else the kind's base at
--      that level), same item level and grade: catalog.js halfOf, rule for rule
--   3. private.c93_split_hero(hero): every pair a saved hero owns -> its two halves (one pair copy -> two copies of the half, the first
--      in weapons, the rest in spare; the pair in hand -> the half in hand and the other half in the off hand): catalog.js
--      splitPairsSave. No item is deleted and none is duplicated: n pair copies become exactly 2n halves.
--   4. private.c93_fit_off(hero, level, job): the off hand (hero.gear.shield) may hold a WEAPON only at character level >= 70, a
--      one-handed sword / axe beside one for a warrior, a dagger beside a dagger for a rogue, an item she owns (two copies when it is
--      the same id as the main hand): otherwise the off-hand weapon goes back to the satchel (catalog.js offWeaponRule, rpg.js offFits)
--   5. a trigger on public.characters (before the world, the level or the active job is written): 3 then 4, so an old client cannot
--      bring a pair back nor keep a second weapon the rules do not allow (it is a rule, not a suspicion: no anticheat flag)
--   6. the one-time migration of what is stored now: every character's world (through the trigger), the account bank's pair rows
--      (the half, twice the count) and every OPEN trade that offers a pair (cancelled, reason 'combat93_pairs': nothing changes hands)
-- Nothing here grants a role, and no function is callable by a client (revoked from public, anon, authenticated).

create table if not exists private.c93_bases (
  base    text primary key,
  ord     int not null,
  cat     text not null,
  lvl     int not null,
  mx      int not null,
  kind    text not null,
  set_id  text,
  job     text,
  sig     boolean not null default false,
  retired boolean not null default false
);
alter table private.c93_bases enable row level security;
revoke all on private.c93_bases from public, anon, authenticated;

insert into private.c93_bases (base, ord, cat, lvl, mx, kind, set_id, job, sig, retired) values
-- c93 bases begin (tests/combat93_bases.mjs --sql writes these lines)
('set_hunt_sword1', 0, 'sword1', 1, 14, 'set', 'hunt', null, false, false),
('set_cyclops_sword1', 1, 'sword1', 15, 29, 'set', 'cyclops', null, false, false),
('set_cyclops_axe1', 2, 'axe1', 15, 29, 'set', 'cyclops', null, false, false),
('set_argive_sword1', 3, 'sword1', 30, 44, 'set', 'argive', null, false, false),
('set_argive_axe1', 4, 'axe1', 30, 44, 'set', 'argive', null, false, false),
('set_sparta_sword1', 5, 'sword1', 45, 59, 'set', 'sparta', null, false, false),
('set_sparta_axe1', 6, 'axe1', 45, 59, 'set', 'sparta', null, false, false),
('set_sparta_dualSword', 7, 'dualSword', 45, 59, 'set', 'sparta', null, false, true),
('set_dawn_sword1', 8, 'sword1', 60, 69, 'set', 'dawn', null, false, false),
('set_dawn_axe1', 9, 'axe1', 60, 69, 'set', 'dawn', null, false, false),
('set_dawn_dualSword', 10, 'dualSword', 60, 69, 'set', 'dawn', null, false, true),
('set_dawn_dualAxe', 11, 'dualAxe', 60, 69, 'set', 'dawn', null, false, true),
('set_delphi_sword1', 12, 'sword1', 70, 89, 'set', 'delphi', null, false, false),
('set_delphi_axe1', 13, 'axe1', 70, 89, 'set', 'delphi', null, false, false),
('set_delphi_dualSword', 14, 'dualSword', 70, 89, 'set', 'delphi', null, false, true),
('set_delphi_dualAxe', 15, 'dualAxe', 70, 89, 'set', 'delphi', null, false, true),
('set_olympian_sword1', 16, 'sword1', 90, 109, 'set', 'olympian', null, false, false),
('set_olympian_axe1', 17, 'axe1', 90, 109, 'set', 'olympian', null, false, false),
('set_olympian_dualSword', 18, 'dualSword', 90, 109, 'set', 'olympian', null, false, true),
('set_olympian_dualAxe', 19, 'dualAxe', 90, 109, 'set', 'olympian', null, false, true),
('set_tide_sword1', 20, 'sword1', 110, 129, 'set', 'tide', null, false, false),
('set_tide_axe1', 21, 'axe1', 110, 129, 'set', 'tide', null, false, false),
('set_tide_dualSword', 22, 'dualSword', 110, 129, 'set', 'tide', null, false, true),
('set_tide_dualAxe', 23, 'dualAxe', 110, 129, 'set', 'tide', null, false, true),
('set_artemis_sword1', 24, 'sword1', 130, 149, 'set', 'artemis', null, false, false),
('set_artemis_axe1', 25, 'axe1', 130, 149, 'set', 'artemis', null, false, false),
('set_artemis_dualSword', 26, 'dualSword', 130, 149, 'set', 'artemis', null, false, true),
('set_artemis_dualAxe', 27, 'dualAxe', 130, 149, 'set', 'artemis', null, false, true),
('set_helios_sword1', 28, 'sword1', 150, 164, 'set', 'helios', null, false, false),
('set_helios_axe1', 29, 'axe1', 150, 164, 'set', 'helios', null, false, false),
('set_helios_dualSword', 30, 'dualSword', 150, 164, 'set', 'helios', null, false, true),
('set_helios_dualAxe', 31, 'dualAxe', 150, 164, 'set', 'helios', null, false, true),
('set_styx_sword1', 32, 'sword1', 165, 179, 'set', 'styx', null, false, false),
('set_styx_axe1', 33, 'axe1', 165, 179, 'set', 'styx', null, false, false),
('set_styx_dualSword', 34, 'dualSword', 165, 179, 'set', 'styx', null, false, true),
('set_styx_dualAxe', 35, 'dualAxe', 165, 179, 'set', 'styx', null, false, true),
('set_titans_sword1', 36, 'sword1', 180, 199, 'set', 'titans', null, false, false),
('set_titans_axe1', 37, 'axe1', 180, 199, 'set', 'titans', null, false, false),
('set_titans_dualSword', 38, 'dualSword', 180, 199, 'set', 'titans', null, false, true),
('set_titans_dualAxe', 39, 'dualAxe', 180, 199, 'set', 'titans', null, false, true),
('set_athena_sword1', 40, 'sword1', 200, 209, 'set', 'athena', null, false, false),
('set_athena_axe1', 41, 'axe1', 200, 209, 'set', 'athena', null, false, false),
('set_athena_dualSword', 42, 'dualSword', 200, 209, 'set', 'athena', null, false, true),
('set_athena_dualAxe', 43, 'dualAxe', 200, 209, 'set', 'athena', null, false, true),
('set_zeus_sword1', 44, 'sword1', 210, 229, 'set', 'zeus', null, false, false),
('set_zeus_axe1', 45, 'axe1', 210, 229, 'set', 'zeus', null, false, false),
('set_zeus_dualSword', 46, 'dualSword', 210, 229, 'set', 'zeus', null, false, true),
('set_zeus_dualAxe', 47, 'dualAxe', 210, 229, 'set', 'zeus', null, false, true),
('set_nemesis_sword1', 48, 'sword1', 230, 249, 'set', 'nemesis', null, false, false),
('set_nemesis_axe1', 49, 'axe1', 230, 249, 'set', 'nemesis', null, false, false),
('set_nemesis_dualSword', 50, 'dualSword', 230, 249, 'set', 'nemesis', null, false, true),
('set_nemesis_dualAxe', 51, 'dualAxe', 230, 249, 'set', 'nemesis', null, false, true),
('set_tartarus_sword1', 52, 'sword1', 250, 299, 'set', 'tartarus', null, false, false),
('set_tartarus_axe1', 53, 'axe1', 250, 299, 'set', 'tartarus', null, false, false),
('set_tartarus_dualSword', 54, 'dualSword', 250, 299, 'set', 'tartarus', null, false, true),
('set_tartarus_dualAxe', 55, 'dualAxe', 250, 299, 'set', 'tartarus', null, false, true),
('set_chaos_sword1', 56, 'sword1', 300, 300, 'set', 'chaos', null, false, false),
('set_chaos_axe1', 57, 'axe1', 300, 300, 'set', 'chaos', null, false, false),
('set_chaos_dualSword', 58, 'dualSword', 300, 300, 'set', 'chaos', null, false, true),
('set_chaos_dualAxe', 59, 'dualAxe', 300, 300, 'set', 'chaos', null, false, true),
('sa_grove_kopis', 60, 'sword1', 3, 49, 'standalone', null, null, false, false),
('sa_last_argive', 61, 'sword1', 50, 119, 'standalone', null, null, false, false),
('sa_moonlit_pursuer', 62, 'sword1', 120, 219, 'standalone', null, null, false, false),
('sa_unwritten_edge', 63, 'sword1', 220, 300, 'standalone', null, null, false, false),
('sa_woodsman_bite', 64, 'axe1', 5, 74, 'standalone', null, null, false, false),
('sa_bronze_revenant', 65, 'axe1', 75, 159, 'standalone', null, null, false, false),
('sa_gorgon_kiss', 66, 'axe1', 160, 259, 'standalone', null, null, false, false),
('sa_heaven_sunderer', 67, 'axe1', 260, 300, 'standalone', null, null, false, false),
('sa_sisters_strait', 68, 'dualSword', 40, 114, 'standalone', null, null, false, true),
('sa_castor_pollux', 69, 'dualSword', 115, 204, 'standalone', null, null, false, true),
('sa_whispers_hypnos', 70, 'dualSword', 205, 284, 'standalone', null, null, false, true),
('sa_shears_atropos', 71, 'dualSword', 285, 300, 'standalone', null, null, false, true),
('sa_thracian_cleavers', 72, 'dualAxe', 50, 124, 'standalone', null, null, false, true),
('sa_maenad_frenzy', 73, 'dualAxe', 125, 214, 'standalone', null, null, false, true),
('sa_ares_ruin', 74, 'dualAxe', 215, 289, 'standalone', null, null, false, true),
('sa_typhon_maw', 75, 'dualAxe', 290, 300, 'standalone', null, null, false, true),
('sa_rog_harbor_shiv', 76, 'dagger', 10, 17, 'standalone', null, 'rogue', false, false),
('sa_rog_parazonium', 77, 'dagger', 18, 29, 'standalone', null, 'rogue', false, false),
('sa_rog_xiphidion', 78, 'dagger', 30, 44, 'standalone', null, 'rogue', false, false),
('sa_rog_autolycus_dagger', 79, 'dagger', 45, 64, 'standalone', null, 'rogue', false, false),
('sa_rog_nyx_thorn', 80, 'dagger', 65, 94, 'standalone', null, 'rogue', false, false),
('sa_rog_heel_seeker', 81, 'dagger', 95, 129, 'standalone', null, 'rogue', false, false),
('sa_rog_medea_knife', 82, 'dagger', 130, 169, 'standalone', null, 'rogue', false, false),
('sa_rog_erebus_fang', 83, 'dagger', 170, 214, 'standalone', null, 'rogue', false, false),
('sa_rog_hermes_fang', 84, 'dagger', 215, 269, 'standalone', null, 'rogue', false, false),
('sa_rog_nyx_eclipse', 85, 'dagger', 270, 300, 'standalone', null, 'rogue', false, false),
('sa_rog_twin_keres', 86, 'rogPair', 100, 199, 'standalone', null, 'rogue', false, true),
('sa_rog_hypnos_thanatos', 87, 'rogPair', 200, 239, 'standalone', null, 'rogue', false, true),
('sa_rog_nemesis_pair', 88, 'rogPair', 240, 300, 'standalone', null, 'rogue', false, true),
('sa_rog_moirai_shears', 89, 'rogPair', 285, 300, 'standalone', null, 'rogue', false, true),
('sa_rog_talon_knuckles', 90, 'dagger', 20, 300, 'standalone', null, 'rogue', false, false),
('sa_rog_raptor_claws', 91, 'dagger', 35, 300, 'standalone', null, 'rogue', false, false),
('sa_rog_twinfang_punch', 92, 'dagger', 50, 300, 'standalone', null, 'rogue', false, false),
('sa_rog_crescent_wrist', 93, 'dagger', 70, 300, 'standalone', null, 'rogue', false, false),
('sa_rog_scorpion_stinger', 94, 'dagger', 90, 300, 'standalone', null, 'rogue', false, false),
('sa_rog_serpent_fang', 95, 'dagger', 120, 300, 'standalone', null, 'rogue', false, false),
('sa_rog_obsidian_talons', 96, 'dagger', 160, 300, 'standalone', null, 'rogue', false, false),
('sa_rog_moon_hook', 97, 'dagger', 200, 300, 'standalone', null, 'rogue', false, false),
('set_nightthief_dagger', 98, 'dagger', 40, 149, 'set', 'nightthief', 'rogue', false, false),
('set_nightthief_rogPair', 99, 'rogPair', 40, 149, 'set', 'nightthief', 'rogue', false, true)
-- c93 bases end
on conflict (base) do update set ord = excluded.ord, cat = excluded.cat, lvl = excluded.lvl, mx = excluded.mx, kind = excluded.kind,
  set_id = excluded.set_id, job = excluded.job, sig = excluded.sig, retired = excluded.retired;

-- an item id's base row, its item level (clamped to the base's window) and its grade suffix ('', '^e', '^l'); no row: not one of these
create or replace function private.c93_parse(p_id text, out base text, out cat text, out lvl int, out g text, out set_id text, out retired boolean)
language sql stable set search_path = ''
as $$
  select b.base, b.cat,
         greatest(b.lvl, least(b.mx, coalesce(substring(p_id from '@([0-9]{1,4})(?:\^[el])?$')::int, b.lvl))),
         coalesce(substring(p_id from '(\^[el])$'), ''), b.set_id, b.retired
    from private.c93_bases b
   where p_id is not null and b.base = regexp_replace(p_id, '(@[0-9]{1,4})?(\^[el])?$', '')
$$;
revoke all on function private.c93_parse(text) from public, anon, authenticated;

create or replace function private.c93_cat(p_id text) returns text
language sql stable set search_path = ''
as $$ select (private.c93_parse(p_id)).cat $$;
revoke all on function private.c93_cat(text) from public, anon, authenticated;

create or replace function private.c93_is_pair(p_id text) returns boolean
language sql stable set search_path = ''
as $$ select coalesce((private.c93_parse(p_id)).cat in ('dualSword', 'dualAxe', 'rogPair'), false) $$;
revoke all on function private.c93_is_pair(text) from public, anon, authenticated;

create or replace function private.c93_half(p_id text) returns text
language plpgsql stable set search_path = ''
as $$
declare p record; hc text; hb text; d record;
begin
  select * into p from private.c93_parse(p_id);
  if p.base is null then return null; end if;
  hc := case p.cat when 'dualSword' then 'sword1' when 'dualAxe' then 'axe1' when 'rogPair' then 'dagger' end;
  if hc is null then return null; end if;
  if p.set_id is not null then
    select b.base into hb from private.c93_bases b where b.base = 'set_' || p.set_id || '_' || hc and b.lvl <= p.lvl and b.mx >= p.lvl;
  end if;
  if hb is null then
    select b.base into hb from private.c93_bases b
     where b.cat = hc and not b.retired and not b.sig and b.lvl <= p.lvl and b.mx >= p.lvl
     order by (b.kind = 'set' and b.job is null) desc, (b.kind = 'set') desc, b.ord limit 1;
  end if;
  if hb is null then
    select b.base into hb from private.c93_bases b where b.cat = hc and not b.retired and not b.sig order by abs(b.lvl - p.lvl), b.ord limit 1;
  end if;
  if hb is null then return null; end if;
  select * into d from private.c93_bases b where b.base = hb;
  return hb || case when greatest(d.lvl, least(d.mx, p.lvl)) <> d.lvl then '@' || greatest(d.lvl, least(d.mx, p.lvl)) else '' end || p.g;
end $$;
revoke all on function private.c93_half(text) from public, anon, authenticated;

create or replace function private.c93_split_hero(h jsonb) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  ws jsonb; w text; hf text; weapons jsonb := '[]'::jsonb; spare jsonb; sp0 jsonb; nw jsonb; map jsonb := '{}'::jsonb;
  copies int; weapon text; gear jsonb; any_pair boolean := false;
begin
  if jsonb_typeof(h) <> 'object' then return h; end if;
  ws := case when jsonb_typeof(h -> 'weapons') = 'array' then h -> 'weapons' else '[]'::jsonb end;
  weapon := case when jsonb_typeof(h -> 'weapon') = 'string' then h ->> 'weapon' end;
  select bool_or(private.c93_is_pair(x)) into any_pair from jsonb_array_elements_text(ws) x;
  if not coalesce(any_pair, false) and not private.c93_is_pair(weapon) then return h; end if;
  sp0 := case when jsonb_typeof(h -> 'spare') = 'object' then h -> 'spare' else '{}'::jsonb end;
  spare := sp0;
  nw := case when jsonb_typeof(h -> 'newWeapons') = 'array' then h -> 'newWeapons' else '[]'::jsonb end;
  for w in select value #>> '{}' from jsonb_array_elements(ws) loop
    hf := case when private.c93_is_pair(w) then private.c93_half(w) end;
    if hf is null then
      if weapons ? w then spare := jsonb_set(spare, array[w], to_jsonb(coalesce(case when jsonb_typeof(spare -> w) = 'number' then (spare ->> w)::numeric::int end, 0) + 1));
      else weapons := weapons || to_jsonb(w); end if;
      continue;
    end if;
    copies := 1 + greatest(0, coalesce(case when jsonb_typeof(sp0 -> w) = 'number' then (sp0 ->> w)::numeric::int end, 0));
    spare := spare - w;
    copies := 2 * copies;
    if not weapons ? hf then weapons := weapons || to_jsonb(hf); copies := copies - 1; end if;
    if copies > 0 then spare := jsonb_set(spare, array[hf], to_jsonb(coalesce(case when jsonb_typeof(spare -> hf) = 'number' then (spare ->> hf)::numeric::int end, 0) + copies)); end if;
    map := map || jsonb_build_object(w, hf);
    if nw ? w then nw := (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(nw) x where x #>> '{}' <> w); if not nw ? hf then nw := nw || to_jsonb(hf); end if; end if;
  end loop;
  gear := case when jsonb_typeof(h -> 'gear') = 'object' then h -> 'gear' else null end;
  if private.c93_is_pair(weapon) then
    hf := coalesce(map ->> weapon, private.c93_half(weapon));
    if hf is not null then
      if not map ? weapon then
        copies := 2;
        if not weapons ? hf then weapons := weapons || to_jsonb(hf); copies := 1; end if;
        spare := jsonb_set(spare, array[hf], to_jsonb(coalesce(case when jsonb_typeof(spare -> hf) = 'number' then (spare ->> hf)::numeric::int end, 0) + copies));
      end if;
      weapon := hf;
      if gear is null or jsonb_typeof(gear -> 'shield') is distinct from 'string' then gear := coalesce(gear, '{}'::jsonb) || jsonb_build_object('shield', hf); end if;
    end if;
  end if;
  h := h || jsonb_build_object('weapons', weapons, 'spare', spare, 'newWeapons', nw);
  if weapon is not null then h := h || jsonb_build_object('weapon', weapon); end if;
  if gear is not null then h := h || jsonb_build_object('gear', gear); end if;
  return h;
end $$;
revoke all on function private.c93_split_hero(jsonb) from public, anon, authenticated;

-- the off hand's weapon by the rules (4 above); h unchanged when it holds none or a lawful one
create or replace function private.c93_fit_off(h jsonb, p_level int, p_job text) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare off text; oc text; mc text; main text; ok boolean; copies int;
begin
  if jsonb_typeof(h) <> 'object' or jsonb_typeof(h -> 'gear') <> 'object' or jsonb_typeof(h -> 'gear' -> 'shield') <> 'string' then return h; end if;
  off := h -> 'gear' ->> 'shield'; oc := private.c93_cat(off);
  if oc is null and jsonb_typeof(h -> 'weapons') = 'array' and (h -> 'weapons') ? off
     and not coalesce(jsonb_typeof(h -> 'gearOwned') = 'array' and (h -> 'gearOwned') ? off, false) then
    return jsonb_set(h, '{gear,shield}', 'null'::jsonb); -- a weapon of no kind this rule knows in the off hand: never
  end if;
  if oc is null or oc not in ('sword1', 'axe1', 'dagger') then return h; end if; -- a shield, a charm, arrows, a focus: not this rule
  main := case when jsonb_typeof(h -> 'weapon') = 'string' then h ->> 'weapon' end; mc := private.c93_cat(main);
  copies := case when jsonb_typeof(h -> 'weapons') = 'array' and (h -> 'weapons') ? off then 1 else 0 end
          + coalesce(case when jsonb_typeof(h -> 'spare' -> off) = 'number' then greatest(0, (h -> 'spare' ->> off)::numeric::int) end, 0);
  ok := coalesce(p_level, 0) >= 70
        and coalesce((h ->> 'bare')::boolean, false) = false
        and copies >= case when off = main then 2 else 1 end
        and ((oc in ('sword1', 'axe1') and mc in ('sword1', 'axe1') and p_job = 'warrior')
          or (oc = 'dagger' and mc = 'dagger' and p_job = 'rogue'));
  if ok then return h; end if;
  return jsonb_set(h, '{gear,shield}', 'null'::jsonb);
end $$;
revoke all on function private.c93_fit_off(jsonb, int, text) from public, anon, authenticated;

create or replace function private.c93_world_rules() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare h jsonb; h2 jsonb;
begin
  if jsonb_typeof(new.world) <> 'object' or jsonb_typeof(new.world -> 'hero') <> 'object' then return new; end if;
  h := new.world -> 'hero';
  h2 := private.c93_fit_off(private.c93_split_hero(h), new.level, new.active_job);
  if h2 is distinct from h then new.world := jsonb_set(new.world, '{hero}', h2); end if;
  return new;
end $$;
revoke all on function private.c93_world_rules() from public, anon, authenticated;
drop trigger if exists characters_c93_world on public.characters;
create trigger characters_c93_world before insert or update of world, level, active_job on public.characters
  for each row execute function private.c93_world_rules();

-- 6. what is stored now (the trigger does each world; the bank and the open trades here). Each step finds nothing the second time.
update public.characters c set world = c.world
 where jsonb_typeof(c.world -> 'hero') = 'object'
   and (private.c93_is_pair(c.world -> 'hero' ->> 'weapon')
     or exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(c.world -> 'hero' -> 'weapons') = 'array' then c.world -> 'hero' -> 'weapons' else '[]'::jsonb end) x where private.c93_is_pair(x))
     or private.c93_cat(c.world -> 'hero' -> 'gear' ->> 'shield') in ('sword1', 'axe1', 'dagger'));
update private.account_bank b set item_id = private.c93_half(b.item_id), n = b.n * 2
 where b.kind = 'w' and private.c93_is_pair(b.item_id) and private.c93_half(b.item_id) is not null
   and private.c93_half(b.item_id) ~ '^[A-Za-z0-9_@.:-]{1,80}$';
update private.trades t set state = 'cancelled', reason = 'combat93_pairs'
 where t.state = 'open'
   and exists (select 1 from (select t.a_conf as c union all select t.b_conf) s,
                lateral (select e from jsonb_array_elements(case when jsonb_typeof(s.c -> 'mine' -> 'i') = 'array' then s.c -> 'mine' -> 'i' else '[]'::jsonb end) e
                         union all select e from jsonb_array_elements(case when jsonb_typeof(s.c -> 'theirs' -> 'i') = 'array' then s.c -> 'theirs' -> 'i' else '[]'::jsonb end) e) it
               where jsonb_typeof(it.e) = 'array' and private.c93_is_pair(it.e ->> 1));
