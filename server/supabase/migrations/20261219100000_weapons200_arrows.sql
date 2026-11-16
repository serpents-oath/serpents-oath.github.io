-- WEAPONS 200 phase 2 (Roy 16.11; the coordinator's decision 16.11: "Arrows: 8 grades, one pool for bow and crossbow, 1 per shot,
-- stack 500, server-checked"). The 200-item catalog's arrows are COUNTED (today's arrows are not, and stay so): the client keeps
-- hero.w200arrows = { "sa_wpn_NNNN": n } in the world save and takes one a shot (js/weapons200/play.js). The client is never the
-- authority for items, so on every write of a character's world:
--   * only keys of the catalog's form (sa_wpn_NNNN) are kept, each a whole number 0..500 (the stack);
--   * a count can only FALL: never above what the row held before (a key the row did not hold counts 0), so a save cannot make
--     arrows; a save without the field (an older client, the switch off) keeps the row's counts as they were;
--   * the only way up is public.w200_arrows_grant (an admin's; the real sources, drops / shops / craft, are Roy's decision and are
--     not built). Re-runnable: create or replace, the trigger dropped and made again.
create or replace function private.w200_arrows_clamp(p_old jsonb, p_new jsonb) returns jsonb
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_object_agg(x.k, least(x.v, x.o)), '{}'::jsonb)
  from (
    select e.key as k,
      case when jsonb_typeof(e.value) = 'number' then greatest(0, least(500, floor((e.value #>> '{}')::numeric)))::int else 0 end as v,
      case when jsonb_typeof(p_old) = 'object' and jsonb_typeof(p_old -> e.key) = 'number'
        then greatest(0, least(500, floor((p_old ->> e.key)::numeric)))::int else 0 end as o
    from jsonb_each(case when jsonb_typeof(p_new) = 'object' then p_new else '{}'::jsonb end) e
    where e.key ~ '^sa_wpn_[0-9]{4}$'
  ) x
$$;
revoke all on function private.w200_arrows_clamp(jsonb, jsonb) from public, anon, authenticated;

create or replace function private.w200_arrows_guard() returns trigger
language plpgsql set search_path = ''
as $$
declare o jsonb; n jsonb;
begin
  if coalesce(current_setting('w200.grant', true), '') = 'on' then return new; end if; -- (public.w200_arrows_grant only)
  if jsonb_typeof(new.world -> 'hero') is distinct from 'object' then return new; end if;
  o := case when tg_op = 'UPDATE' then old.world #> '{hero,w200arrows}' else null end;
  n := new.world #> '{hero,w200arrows}';
  if n is null and o is null then return new; end if;
  new.world := jsonb_set(new.world, '{hero,w200arrows}', private.w200_arrows_clamp(coalesce(o, '{}'::jsonb), coalesce(n, o)));
  return new;
end $$;
revoke all on function private.w200_arrows_guard() from public, anon, authenticated;

drop trigger if exists w200_arrows_guard on public.characters;
create trigger w200_arrows_guard before insert or update of world on public.characters
  for each row execute function private.w200_arrows_guard();

-- an admin sets a character's count of one arrow kind (0..500): the testing tool until Roy decides the arrows' sources
create or replace function public.w200_arrows_grant(p_char uuid, p_base text, p_count int) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare n int;
begin
  perform private.require_admin();
  if p_base is null or p_base !~ '^sa_wpn_[0-9]{4}$' or p_count is null then raise exception 'BAD_ARGS'; end if;
  n := greatest(0, least(500, p_count));
  perform set_config('w200.grant', 'on', true);
  update public.characters c
     set world = jsonb_set(c.world, '{hero,w200arrows}', coalesce(c.world #> '{hero,w200arrows}', '{}'::jsonb) || jsonb_build_object(p_base, n))
   where c.id = p_char and jsonb_typeof(c.world -> 'hero') = 'object';
  if not found then perform set_config('w200.grant', '', true); raise exception 'NOT_FOUND'; end if;
  perform set_config('w200.grant', '', true);
  return n;
end $$;
revoke all on function public.w200_arrows_grant(uuid, text, int) from public, anon, authenticated;
grant execute on function public.w200_arrows_grant(uuid, text, int) to authenticated;
