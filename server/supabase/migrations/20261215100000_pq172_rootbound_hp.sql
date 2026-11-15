-- =====================================================================================================================
-- The Serpent's Oath: BETA ONLINE, the grove's boss (rootbound, Melanthos) 1.5 times the hit points (Roy 14.11, pq172:
-- "give the boss x1.5 HP").
--
-- What the page changed and the server has to agree with: js/online/dungeons/data.js rootbound hpX 3 -> 4.5. The page
-- takes the boss's hit points from the server (dungeon_open's boss_hp), so until this file runs the boss keeps its old
-- hit points (3 x) and everything else of pq172 (waves, tasks, the death throes, damage, adds) works as it is: those are
-- the page's own, the server never saw them.
--
-- What this file changes (and nothing else):
--   * private.online_config 'dungeons': the row "rootbound" gets "hp_x": 4.5 (was 3). Its "hp" is NOT touched (the base
--     of dungeon_hit's plausibility rate), so the most damage a member may report per second stays exactly what it was;
--     nothing of the anti-cheat is loosened. dungeon_open already reads hp_x (20261213100000), so no function changes.
--   * The other four dungeons, rewards, budgets, entry levels, max_life_s: not touched. Open instances keep their boss_hp.
--
-- Re-runnable. Rollback: run it again with 3 in place of 4.5.
-- Paste it after 20261214100000_gm_commands.sql.
-- =====================================================================================================================

update private.online_config
   set value = jsonb_set(value, '{list,rootbound,hp_x}', '4.5'::jsonb),
       updated_at = now()
 where key = 'dungeons'
   and value -> 'list' -> 'rootbound' is not null;
