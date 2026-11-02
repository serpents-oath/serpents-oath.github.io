-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: the side quests' levels follow the online areas (Roy 2.11: "Change the quests so they
-- fit ONLINE, only in the ONLINE version"). The game: js/online/questlevels.js, js/quests.js; tests/quest_exp.mjs.
--   * online only, a side quest's level is its giver's area level (js/online/levels.js ANCHORS, what the monsters there are
--     made at) + up to 5 for a harder errand of that giver, at least the area it sends her to fight in and at least the
--     quest it follows. Its EXP is questExp at that level (x1.5 online as before): the Athens smith's quest is level 8
--     (was 3), Zeus's trial (four cyclopes on Olympus) level 275 (was 25), and the chain after it (Inferno, Gaia, the
--     Void) never under it. The campaign is unchanged.
-- What the server needs: the EXP bucket (report_progress, PROGRESS_TOO_FAST). The test's honest worst case, the richest
-- quest (the Void, effort 2, now level 275) twice, handed in together by a character 10 levels under it, gear +20%, is
-- 1.002 x CAP with CAP = 5 x need(L + 20) (20261120140000_quest_exp_low_boost.sql): one hand-in would be refused.
-- CAP(L) = 5.25 x need(L + 20) (was 5): the worst case is 0.954 x CAP again. RATE, the boost, the anticheat's config and
-- every other function are as they were. Only private.progress_cap is replaced (same name, argument and result).
-- It can be run again. Paste it after 20261120140000_quest_exp_low_boost.sql.
-- =====================================================================================================================

create or replace function private.progress_cap(p_level int) returns numeric
language sql stable set search_path = ''
as $$ select 5.25 * need::numeric * (case when private.exp_boosted() then 2 else 1 end)
       from private.exp_curve where level = least(299, greatest(1, coalesce(p_level, 1)) + 20) $$;
revoke all on function private.progress_cap(int) from public, anon, authenticated;
