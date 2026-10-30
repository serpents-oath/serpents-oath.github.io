-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: quest-only items never change hands (Roy 30.10).
-- Runs after 20261107150000_creator_looks.sql. It can be run again (the function is replaced).
--
--   * A quest objective can now ask for an item of its own (js/questitems.js: a collect step with questItem: true). Such an
--     item drops only for the one who has the quest, no one holds more than the step's count, and it goes at the hand-in.
--   * New quest-only items have ids that start with 'qi_'. private.trade_norm, which every trade_confirm runs on both
--     offers, now refuses any of them with TRADE_UNTRADEABLE, as it refuses private.trade_untradeable(). So a quest that
--     brings a new item needs no change to that list. An existing quest item (kind 'quest') is on the list already.
--   * The rest of trade_norm is exactly as in 20261106120000_server_checks.sql. The client's stand-in is
--     js/online/tradedev.js tradeNorm (the same rule).
-- Paste it after 20261107150000_creator_looks.sql.
-- =====================================================================================================================

create or replace function private.trade_norm(o jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare d numeric; e jsonb; arr jsonb; never text[] := private.trade_untradeable();
begin
  if o is null then o := '{}'::jsonb; end if;
  if jsonb_typeof(o) <> 'object' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if o ? 'd' and jsonb_typeof(o -> 'd') <> 'number' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  d := coalesce((o ->> 'd')::numeric, 0);
  if d < 0 or d > 1000000000000 or d <> floor(d) then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if o ? 'i' and jsonb_typeof(o -> 'i') <> 'array' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(o -> 'i', '[]'::jsonb)) > 12 then raise exception 'TRADE_TOO_MANY' using errcode = 'P0001'; end if;
  for e in select value from jsonb_array_elements(coalesce(o -> 'i', '[]'::jsonb)) loop
    if jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 3 or jsonb_typeof(e -> 0) <> 'string' or jsonb_typeof(e -> 1) <> 'string'
       or jsonb_typeof(e -> 2) <> 'number' or (e ->> 0) not in ('i', 'w', 'g') or (e ->> 1) !~ '^[A-Za-z0-9_@.:-]{1,80}$'
       or (e ->> 2)::numeric <> floor((e ->> 2)::numeric) or (e ->> 2)::numeric < 1 or (e ->> 2)::numeric > 9999
       or (e ->> 1) in ('drachma', 'lethe_water') then
      raise exception 'TRADE_INVALID' using errcode = 'P0001';
    end if;
    if (e ->> 1) = any (never) or (e ->> 1) like 'qi\_%' then raise exception 'TRADE_UNTRADEABLE' using errcode = 'P0001'; end if;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_array(k, id, n) order by k collate "C", id collate "C"), '[]'::jsonb) into arr
    from (select x ->> 0 k, x ->> 1 id, sum((x ->> 2)::int) n from jsonb_array_elements(coalesce(o -> 'i', '[]'::jsonb)) x group by 1, 2) s;
  if exists (select 1 from jsonb_array_elements(arr) x where (x ->> 2)::int > 9999) then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  return jsonb_build_object('d', d::bigint, 'i', arr);
end $$;
revoke all on function private.trade_norm(jsonb) from public, anon, authenticated;
