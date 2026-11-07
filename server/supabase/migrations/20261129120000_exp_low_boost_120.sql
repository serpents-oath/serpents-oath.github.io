-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: the low-level EXP boost is x1.2 (Roy 07.11, version 38: "make the EXP up to level 10
-- 120% instead of 150%"). The game: js/pacing.js LOW_BOOST 1.2 (expBoost, applied in js/main.js giveExp on every EXP a
-- character of level 10 or under gets: kills, quests, a party's share, a discovery; campaign and online alike).
-- The server's only copy of the number is private.exp_level_boost (20261120140000_quest_exp_low_boost.sql): report_progress
-- divides each accepted gain by it before writing the anticheat's EXP log (exp_rate and the vacuum ban's EXP bar keep
-- comparing against unboosted on-level kills), so the log stays right once the client pays x1.2. The EXP bucket (CAP, RATE)
-- never counted the boost and is not touched; the anticheat's config is not touched. Only this one function is replaced
-- (same name, argument and result). Nothing is removed. It can be run again.
-- Paste it after 20261128120000_skills_v2_wizard_calling.sql.
-- =====================================================================================================================

-- x1.2 at level 10 and under (js/pacing.js LOW_BOOST, LOW_BOOST_MAX): was 1.5
create or replace function private.exp_level_boost(p_level int) returns numeric
language sql immutable set search_path = ''
as $$ select case when coalesce(p_level, 1) <= 10 then 1.2 else 1 end::numeric $$;
revoke all on function private.exp_level_boost(int) from public, anon, authenticated;
