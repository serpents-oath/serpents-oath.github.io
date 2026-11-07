-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: leaving Prote, the starting island, EARLY (Roy 07.11: "make an option to leave the first
-- island early, before all the quests; it simply costs 500 money"). The game: js/online/startisle/index.js talkBoatman (the
-- boatman's second choice), js/online/startisle/voyage.js (early: the fare); this file's test: tests/startisle_early_sql.mjs.
--   * private.online_config 'start_isle' gains "early_cost": 500 (the fare; the rest of the row as it was).
--   * public.start_isle_depart_early(p_id, p_rev) -> the new rev: the boat for the fare, beside start_isle_depart (the free
--     crossing, 20261123120000_starting_island.sql, NOT touched: a second function, not an overload, so a call with two
--     arguments is never ambiguous). No quest and no level asked, but she must be on the island, not across already (the rev
--     checked as ever: STALE_REV), and hold the fare in the server's purse (characters.drachma): with less she is refused
--     (ISLE_NOT_ENOUGH) and nothing changes. The fare leaves the purse in the same statement that moves her to Elaia's quay
--     and sets flags.si.left (and flags.si.early = 1, flags.si.fare = the sum), one row lock round it all: a second window
--     or a second click (this function or the free one) finds the flag and pays nothing more. The page then asks
--     report_progress (progress.js sync) and the answer brings her purse in line; the page never takes the fare itself when
--     the server did.
--     Before this file is applied the page does what it can alone (voyage.js: no function on the server, so the page takes
--     the fare from her purse itself and the progress report carries it): the game works with or without it.
-- Rollback: this file can stay; the free crossing is untouched. It can be run again. Paste it after
-- 20261128120000_skills_v2_wizard_calling.sql.
-- =====================================================================================================================

update private.online_config set value = value || '{"early_cost": 500}'::jsonb, updated_at = now() where key = 'start_isle';

create or replace function public.start_isle_depart_early(p_id uuid, p_rev int) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); cfg jsonb := (select value from private.online_config where key = 'start_isle');
  cur int; w jsonb; purse bigint; px numeric; pz numeric; ax numeric; az numeric; fare bigint;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if cfg is null then raise exception 'ISLE_NOT_READY' using errcode = 'P0001'; end if;
  select c.rev, c.world, c.drachma into cur, w, purse from public.characters c where c.id = p_id and c.account_id = uid for update;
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
  -- the fare (Roy 07.11): the purse must hold it; it leaves with the crossing, in the one update below
  fare := coalesce((cfg ->> 'early_cost')::bigint, 500);
  if coalesce(purse, 0) < fare then raise exception 'ISLE_NOT_ENOUGH' using errcode = 'P0001'; end if;
  ax := (cfg #>> '{arrive,0}')::numeric; az := (cfg #>> '{arrive,1}')::numeric;
  w := jsonb_set(w, '{pos}', jsonb_build_array(ax, az));
  w := jsonb_set(w, '{checkpoint}', jsonb_build_array(ax, az));
  w := jsonb_set(w, '{flags}', coalesce(w -> 'flags', '{}'::jsonb));
  w := jsonb_set(w, '{flags,si}', coalesce(w #> '{flags,si}', '{}'::jsonb) || jsonb_build_object('left', 1, 'leftAt', (extract(epoch from now()) * 1000)::bigint)
    || jsonb_build_object('early', 1, 'fare', fare));
  update public.characters set world = w, rev = cur + 1, drachma = greatest(0, drachma - fare), updated_at = now() where id = p_id;
  return cur + 1;
end $$;
revoke all on function public.start_isle_depart_early(uuid, int) from public, anon, authenticated;
grant execute on function public.start_isle_depart_early(uuid, int) to authenticated;
