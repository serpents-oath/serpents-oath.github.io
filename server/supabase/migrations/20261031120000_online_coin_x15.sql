-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: every coin earned online is x1.5 (Roy 27.10: "every coin earned should actually give
-- 1.5x money"). The game now multiplies every drachma that comes in online by 1.5 (drops, chests, quest rewards, and the new
-- sale window's prices: js/shops.js coinIncome, js/main.js give). report_progress
-- (20261030120000_phase_e_progress.sql) takes gains through a bucket, so the bucket's rate and its size grow by the same
-- 1.5, or an honest player's purse would arrive later than it is earned (the part over the bucket is held, drachma_held):
--   DRATE(L) = 1.5 x 4.2 x (2 + 1.2 (L + 20)) drachmas a second   (was 4.2 x ...)
--   DCAP(L)  = 1.5 x 5 x drachmaPrice(L + 20)                     (was 5 x ...; 5,587.5 at level 1, was 3,725)
-- Only these two functions change (same names, arguments and results); nothing is removed and nothing else is touched.
-- Paste it after 20261030120000_phase_e_progress.sql.
-- =====================================================================================================================
create or replace function private.drachma_rate(p_level int) returns numeric
language sql immutable set search_path = ''
as $$ select 1.5 * 4.2 * (2 + 1.2 * least(300, greatest(1, coalesce(p_level, 1)) + 20))::numeric $$;
create or replace function private.drachma_cap(p_level int) returns numeric
language sql immutable set search_path = ''
as $$ select 1.5 * 5 * greatest(5, round((20 + 25 * x + 0.45 * x * x) / 5) * 5) from (select least(300, greatest(1, coalesce(p_level, 1)) + 20)::numeric as x) v $$;
revoke all on function private.drachma_rate(int), private.drachma_cap(int) from public, anon, authenticated;
