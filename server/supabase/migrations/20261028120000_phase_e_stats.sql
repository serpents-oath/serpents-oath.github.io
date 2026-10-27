-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE, Phase E: stat points (STR DEX INT VIT HP MP, and SPD: Roy 26.10 18:25).
-- Runs after the Phase B migration (it uses public.characters). It can be run again: functions are replaced, the column
-- default is set again.
--
-- Points are DERIVED, never stored as a counter: a character owns 8 x (level - 1) points and has spent sum(alloc). A replayed
-- request or a reload can therefore never award points twice, and several levels at once are right by themselves.
-- The browser holds the same rules and numbers in js/online/balance.js (STAT_KEYS, POINTS_PER_LEVEL, allocProblem);
-- server/supabase/test/db.test.mjs and tests/online_stats.mjs check the two agree.
-- No reset in BETA: an allocation may only raise a stat, never lower one.
-- =====================================================================================================================

-- the stats a point can go to, and how many points a level gives
create or replace function private.stat_keys() returns text[]
language sql immutable set search_path = ''
as $$ select array['str', 'dex', 'int', 'vit', 'hp', 'mp', 'spd']::text[] $$;
create or replace function private.stat_points_total(p_level int) returns int
language sql immutable set search_path = ''
as $$ select 8 * (greatest(1, least(300, coalesce(p_level, 1))) - 1) $$;
revoke all on function private.stat_keys(), private.stat_points_total(int) from public, anon, authenticated;

-- a new character's allocation lists every stat (the Phase B default was written before SPD)
alter table public.characters alter column alloc set default '{"str":0,"dex":0,"int":0,"vit":0,"hp":0,"mp":0,"spd":0}'::jsonb;

-- Spend stat points. p_alloc is the WHOLE new allocation ({"str": 10, "vit": 4, ...}; a stat left out counts as 0), so
-- sending the same request twice changes nothing. p_rev must be the character's current rev (the one the world saves use):
-- a client that has not seen the latest save is refused (STALE_REV) and reads the row again. Spending does NOT move the rev,
-- so a world save on its way at the same moment is never made stale by it (the allocation is not part of the world blob,
-- and two windows cannot undo each other's points: a lower value is refused).
-- The rules (the server's, whatever the browser says):
--   only known stats; whole numbers; none below 0; none lower than it is now (no reset in BETA);
--   the total no more than 8 x (level - 1), the level being the server's own.
-- Returns {alloc, rev (unchanged), level, total, spent, unspent}.
-- Errors: NOT_SIGNED_IN, NOT_FOUND (no such character, or another player's), STALE_REV, ALLOC_INVALID, ALLOC_UNKNOWN_KEY,
--         ALLOC_NEGATIVE, ALLOC_DECREASE, ALLOC_OVER.
create or replace function public.allocate_stats(p_id uuid, p_alloc jsonb, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); ks text[] := private.stat_keys(); cur record;
  k text; v jsonb; n numeric; total int; sum_new bigint := 0; old_v int; out_alloc jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_alloc is null or jsonb_typeof(p_alloc) <> 'object' then raise exception 'ALLOC_INVALID' using errcode = 'P0001'; end if;
  for k, v in select key, value from jsonb_each(p_alloc) loop
    if not (k = any (ks)) then raise exception 'ALLOC_UNKNOWN_KEY' using errcode = 'P0001'; end if;
    if jsonb_typeof(v) <> 'number' then raise exception 'ALLOC_INVALID' using errcode = 'P0001'; end if;
    n := (v #>> '{}')::numeric;
    if n <> trunc(n) then raise exception 'ALLOC_INVALID' using errcode = 'P0001'; end if;
    if n < 0 then raise exception 'ALLOC_NEGATIVE' using errcode = 'P0001'; end if;
    if n > 100000 then raise exception 'ALLOC_OVER' using errcode = 'P0001'; end if; -- (far above any level's points: keeps the sum an int)
  end loop;
  select c.level, c.alloc, c.rev into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if p_rev is distinct from cur.rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  foreach k in array ks loop
    n := coalesce((p_alloc ->> k)::numeric, 0);
    old_v := case when jsonb_typeof(cur.alloc -> k) = 'number' then greatest(0, floor((cur.alloc ->> k)::numeric)::int) else 0 end;
    if n < old_v then raise exception 'ALLOC_DECREASE' using errcode = 'P0001'; end if;
    sum_new := sum_new + n::bigint;
    out_alloc := out_alloc || jsonb_build_object(k, n::int);
  end loop;
  total := private.stat_points_total(cur.level);
  if sum_new > total then raise exception 'ALLOC_OVER' using errcode = 'P0001'; end if;
  update public.characters set alloc = out_alloc, updated_at = now() where id = p_id;
  return jsonb_build_object('alloc', out_alloc, 'rev', cur.rev, 'level', cur.level, 'total', total, 'spent', sum_new, 'unspent', total - sum_new);
end $$;

revoke all on function public.allocate_stats(uuid, jsonb, int) from public, anon, authenticated;
grant execute on function public.allocate_stats(uuid, jsonb, int) to authenticated;
