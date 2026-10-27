-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: quests give x1.5 EXP online (Roy 27.10: "quests should give a bit more EXP"; the game:
-- js/quests.js ONLINE_QUEST_EXP, and the tutorial's reward, js/online/tutorial.js). report_progress
-- (20261030120000_phase_e_progress.sql) takes EXP through a bucket and REFUSES a report whose gain is over what the bucket
-- holds (PROGRESS_TOO_FAST; the game reports again later, but a gain over the bucket's size can never fit). A quest paid at
-- most 2 x need(its level) x .7 = 1.4 need; now 2.1 need. The bucket's size grows by the same 1.5, so the margin it was
-- made with stays (two of the richest quests handed in together, 20 levels above, still fit):
--   CAP(L) = 4.5 x need(L + 20)      (was 3 x need(L + 20))
-- The refill rate (RATE(L) = 5 x killExp(L + 20) a second) is unchanged: kills give what they gave (and come slower now,
-- with the monsters' x1.5 hit points), and a quest's lump is what the size is for.
-- Only this function changes (same name, argument and result); nothing is removed and nothing else is touched.
-- Paste it after 20261030120000_phase_e_progress.sql (and 20261031120000_online_coin_x15.sql).
-- =====================================================================================================================
create or replace function private.progress_cap(p_level int) returns numeric
language sql stable set search_path = ''
as $$ select 4.5 * need::numeric from private.exp_curve where level = least(299, greatest(1, coalesce(p_level, 1)) + 20) $$;
revoke all on function private.progress_cap(int) from public, anon, authenticated;
