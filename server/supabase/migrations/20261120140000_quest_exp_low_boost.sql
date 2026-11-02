-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: quest EXP in proportion, and x1.5 EXP up to level 10 (Roy 2.11: "Quests need to give
-- more EXP; it makes no sense that a quest gives 100 EXP when a monster gives 20. It needs proportions. Up to level 10,
-- there should be 150% EXP."). The game: js/pacing.js questExp / expBoost, js/quests.js, js/main.js giveExp; PROGRESSION.md.
--   * a quest now pays effort x (need(L) + 40 x killExp(L)) (was effort x need(L)), x1.5 online as before: early quests are
--     worth 20-40 on-level kills instead of 2-18; from level ~50 on the bar's share dominates and little changes (+3-11%)
--   * every EXP a character of level 10 or under gets is x1.5 (kills, quests, a party's share, a discovery)
-- What the server's checks need, so honest players are not refused or flagged:
--   1. the EXP bucket (report_progress, PROGRESS_TOO_FAST; exp_blatant at 10 x its size). The richest double hand-in
--      (two quests of effort 2 at her level, gear +20%) was ~1.02-1.05 x CAP past level 150 already (no potion running) and
--      the quests' kill share adds ~3% there: CAP(L) = 5 x need(L + 20) (was 4.5), so it fits again with room (<= 0.97).
--      The x1.5 of level 10 and under needs nothing here: down there the richest double hand-in is under a third of CAP
--      and kills are 20-60 times under RATE; boosting them would only let a forged client jump from 1 to 20 at once.
--   2. the windowed checks: exp_rate (30 min, alert) and the EXP half of the vacuum ban (10 min, 300 on-level kills).
--      private.ac_exp_log now keeps each gain WITHOUT the low-level boost (the gain / exp_level_boost(the level the report
--      started at)), so both keep comparing against unboosted kills: with x1.5 a level-5 player hunting hard with a potion
--      would otherwise sit ~10% over the vacuum's EXP bar on kills alone. Over level 10 nothing changes.
-- The anticheat's config (online_config 'anticheat') is not touched. Only these functions are replaced (same names,
-- arguments and results); one function is added. Nothing is removed. It can be run again.
-- Paste it after 20261119120000_bank_companion.sql.
-- =====================================================================================================================

-- x1.5 at level 10 and under (js/pacing.js LOW_BOOST, LOW_BOOST_MAX): the EXP log takes it back out (below)
create or replace function private.exp_level_boost(p_level int) returns numeric
language sql immutable set search_path = ''
as $$ select case when coalesce(p_level, 1) <= 10 then 1.5 else 1 end::numeric $$;
revoke all on function private.exp_level_boost(int) from public, anon, authenticated;

-- the bucket (20261105130000_exp_potion.sql; CAP 4.5 -> 5, RATE as it was)
create or replace function private.progress_rate(p_level int) returns numeric
language sql stable set search_path = ''
as $$ select 5 * (10 + 6 * least(300, greatest(1, coalesce(p_level, 1)) + 20))::numeric
              * (case when private.exp_boosted() then 2 else 1 end) $$;
create or replace function private.progress_cap(p_level int) returns numeric
language sql stable set search_path = ''
as $$ select 5 * need::numeric * (case when private.exp_boosted() then 2 else 1 end)
       from private.exp_curve where level = least(299, greatest(1, coalesce(p_level, 1)) + 20) $$;
revoke all on function private.progress_rate(int), private.progress_cap(int) from public, anon, authenticated;

-- report_progress (20261110180000_anticheat_rules.sql), the EXP log without the low-level boost; the rest as it was
create or replace function public.report_progress(p_id uuid, p_level int, p_exp bigint, p_play_seconds int default 0,
  p_drachma bigint default null, p_drachma_base bigint default null, p_session uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); r jsonb; cur record; gain numeric; cap numeric; held numeric; dcap numeric; old_total numeric;
  x numeric; got numeric; lim numeric; lvl int; win numeric; lvl0 int;
begin
  select c.level, c.exp into cur from public.characters c where c.id = p_id and c.account_id = uid;
  if found then lvl0 := cur.level; select cum + least(cur.exp, greatest(need - 1, 0)) into old_total from private.exp_curve where level = cur.level; end if;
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
  lvl := coalesce((r ->> 'level')::int, p_level);
  -- the EXP log (a day of it, each gain without the low-level boost) and the sustained rate
  got := case when jsonb_typeof(r -> 'total') = 'number' and old_total is not null then (r ->> 'total')::numeric - old_total end;
  if got > 0 then
    insert into private.ac_exp_log (character_id, gain) values (p_id, round(got / private.exp_level_boost(lvl0), 2));
    win := private.ac_num('exp_window_s', 1800);
    lim := private.ac_num('exp_rate_kills', 2400) * (10 + 6 * lvl)
         + private.ac_num('exp_rate_need', 3) * coalesce((select need from private.exp_curve where level = lvl), 0);
    x := private.ac_exp_since(p_id, win);
    if x > lim then
      perform private.ac_flag(uid, p_id, 'exp_rate', 'medium', jsonb_build_object('exp', x, 'limit', round(lim), 'seconds', win, 'level', lvl), 'progress');
    end if;
    if random() < 0.02 then delete from private.ac_exp_log where at < now() - interval '1 day'; end if;
  end if;
  held := coalesce((r ->> 'drachma_held')::numeric, 0);
  if held > 0 then
    -- drachmas a /drop granted: added to the purse now, not held
    x := private.ac_grant_claim(p_id, 'drachma', held);
    if x > 0 then
      update public.characters set drachma = drachma + x::bigint where id = p_id;
      update private.character_progress set d_ack = d_ack + x::bigint, d_client = d_client + x::bigint where character_id = p_id;
      held := held - x;
      r := r || jsonb_build_object('drachma', (r ->> 'drachma')::numeric + x, 'drachma_held', held, 'drachma_granted', x);
    end if;
  end if;
  if held > 0 then
    dcap := private.drachma_cap(lvl);
    if held > private.ac_num('held_medium_x', 20) * dcap then
      perform private.ac_flag(uid, p_id, 'drachma_held', case when held > private.ac_num('held_high_x', 200) * dcap then 'high' else 'medium' end,
        jsonb_build_object('held', held, 'dcap', dcap, 'purse', r -> 'drachma'), 'progress');
    end if;
  end if;
  return r;
end $$;
revoke all on function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid) from public, anon, authenticated;
grant execute on function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid) to authenticated;
