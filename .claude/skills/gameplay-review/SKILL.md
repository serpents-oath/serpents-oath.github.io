---
name: gameplay-review
description: Validate Serpent's Oath gameplay behavior and that systems agree (combat, stats, skills, jobs, items, drops, quests, pacing/exp, economy), in campaign and online. Use after gameplay/balance changes, for "numbers feel wrong", or before a release round.
argument-hint: "<system or change>"
---

# Gameplay review: $ARGUMENTS

## Sources of truth
- Design: `DESIGN.md`, `PROGRESSION.md`. The formulas: `js/pacing.js`, `js/progress.js`, `js/rpg.js`. Online: `js/online/pacing.js`, `js/online/balance.js`, `js/online/jobt1data.js`, and the SQL in `server/supabase/migrations/`.
- Rules the client set are not changed without his approval. Name any rule change explicitly in the report.

## Check that systems agree
1. **Client and server.** Every number the server decides (exp, coin, drops, prices, skill costs, stats) matches what the client shows. Test the pairs: `tests/online_balance.mjs`, `tests/online_stats.mjs`, `tests/quest_exp.mjs`, `tests/skill_economy.mjs`, `tests/cross_job_sql.mjs`.
2. **Campaign and online.** A change meant for one mode does not leak into the other (`tests/jobs_*` compare the campaign with master through `masterTree`).
3. **Progression curve.** `node tests/pacing_sim.mjs` prints the balance table, the exp curve and the story pace for levels 1 to 300. Compare it before and after. `tools/jobsim_*.mjs` simulate each job.
4. **Interactions.** Skills × weapons × jobs (`tests/jobs_synergy.mjs`, `tests/jobs_weapons.mjs`), items and sets (`tests/items_test.mjs`, `tests/gear_ui.mjs`), shops (`tests/shop_sell.mjs`), and quests run in parallel (`tests/quest_parallel.mjs`).
5. **Exploits.** Anything a modified client could abuse online must be refused by the server (`tests/anticheat.mjs`, `tests/server_checks.mjs`, `tests/online_authority.mjs`).

## Play it
Run a short headless session at the affected level or place (`openGame` in `tests/jobs_testkit.mjs` with `lvl`, `mode` and `q` flags) and check the behavior itself, not only the numbers.

## Output
Pass or fail for each criterion · numbers before and after where they changed · inconsistencies with file:line · the decisions that need the client.
