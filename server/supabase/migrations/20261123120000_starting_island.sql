-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: Prote, the starting island (Roy 05.11, starting-island-brief.md). The game:
-- js/startisle.js (the switch START_ISLE_ON and the island's geometry), js/online/startisle/* (the village, Skala, the five
-- masters, the quests, the boat), tests/startisle_*.mjs; this file's test: tests/startisle_sql.mjs.
--   * Every NEW online character starts on the island: the page decides it (a world with no place saved yet: play.js
--     onlineSpawn), so nothing here changes create_character, and characters that already have a place keep it exactly.
--   * private.online_config 'start_isle': the island's numbers for the server (where it is, where the boat lands, the level
--     and the quest step the boat needs). The 'start' row is left as it is: its 'hamlet' now means the island's village
--     whenever the page's switch is on.
--   * public.start_isle_depart(p_id, p_rev) -> the new rev: the boat to Elaia, once. It checks that the character is hers,
--     that the rev is the one her page last saved (STALE_REV), that she stands on the island (ISLE_NOT_HERE), that her last
--     island quest is at its boat step (ISLE_NOT_READY), and her level (ISLE_LEVEL_LOW); it then saves her on Elaia's quay
--     with the flag flags.si.left and moves the rev on, in one statement. A second call (a second window, a second click, a
--     reload half-way) finds the flag and changes nothing: she cannot cross twice, nor be left between the two.
--     Before this file is applied the page does the same by itself (online/startisle/voyage.js: the flag and her new place
--     saved at once), so the game works with or without it.
-- Rollback: set the page's switch off (js/startisle.js START_ISLE_ON = false); this file can stay (the function only ever
-- moves a character who is on the island at its boat step, so characters already on the island can still leave).
-- It can be run again. Paste it after 20261122120000_cross_job_skills.sql.
-- =====================================================================================================================

insert into private.online_config (key, value) values ('start_isle', '{
  "zone": "start_isle", "centre": [4014.4, -4139.85], "r": 800,
  "arrive": [1218.3, -231.5], "min_level": 8, "quest": "q_si_letter", "step": 2
}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

create or replace function public.start_isle_depart(p_id uuid, p_rev int) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cfg jsonb := (select value from private.online_config where key = 'start_isle');
  cur int; w jsonb; lvl int; px numeric; pz numeric; ax numeric; az numeric;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if cfg is null then raise exception 'ISLE_NOT_READY' using errcode = 'P0001'; end if;
  select c.rev, c.world, c.level into cur, w, lvl from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  w := coalesce(w, '{}'::jsonb);
  -- already across: nothing changes (the page that asks again is told the rev as it stands)
  if coalesce(w #>> '{flags,si,left}', '') in ('1', 'true') then return cur; end if;
  if p_rev is distinct from cur then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  begin
    px := (w #>> '{pos,0}')::numeric; pz := (w #>> '{pos,1}')::numeric;
  exception when others then px := null; pz := null;
  end;
  if px is null or pz is null
     or sqrt(power(px - (cfg #>> '{centre,0}')::numeric, 2) + power(pz - (cfg #>> '{centre,1}')::numeric, 2)) > (cfg ->> 'r')::numeric then
    raise exception 'ISLE_NOT_HERE' using errcode = 'P0001';
  end if;
  if coalesce(w #>> array['quests', 'act', cfg ->> 'quest', 's'], '') <> (cfg ->> 'step') then
    raise exception 'ISLE_NOT_READY' using errcode = 'P0001';
  end if;
  if coalesce(lvl, 1) < (cfg ->> 'min_level')::int then raise exception 'ISLE_LEVEL_LOW' using errcode = 'P0001'; end if;
  ax := (cfg #>> '{arrive,0}')::numeric; az := (cfg #>> '{arrive,1}')::numeric;
  w := jsonb_set(w, '{pos}', jsonb_build_array(ax, az));
  w := jsonb_set(w, '{checkpoint}', jsonb_build_array(ax, az));
  w := jsonb_set(w, '{flags}', coalesce(w -> 'flags', '{}'::jsonb));
  w := jsonb_set(w, '{flags,si}', coalesce(w #> '{flags,si}', '{}'::jsonb) || jsonb_build_object('left', 1, 'leftAt', (extract(epoch from now()) * 1000)::bigint));
  update public.characters set world = w, rev = cur + 1, updated_at = now() where id = p_id;
  return cur + 1;
end $$;
revoke all on function public.start_isle_depart(uuid, int) from public, anon, authenticated;
grant execute on function public.start_isle_depart(uuid, int) to authenticated;
