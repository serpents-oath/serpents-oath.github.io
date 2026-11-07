# 10 Quest & World State: TEST MATRIX

| ID | Scenario | Method | Expected | Result |
|---|---|---|---|---|
| T-Q1 | Quest progression snapshot before/after any future change | read-only SQL on a sanitized copy: `select id, jsonb_array_length(world->'quests'->'done'), (select count(*) from jsonb_object_keys(coalesce(world->'quests'->'act','{}'))) from characters` | identical per character | NOT RUN (shape ready; do not run on production data export without Roy) |
| T-Q2 | Quest tests in the real game | `PORT=<p> node tests/quest_parallel.mjs`, `quest_ui.mjs`, `quest_exp.mjs`, `quest_helper_steps.mjs` | pass per headers | NOT RUN (Chromium limit) |
| T-Q3 | Gate trusts client (Q-01 safe repro) | local PG: save a world with `quests.done=[gate]`, call `job_advance` | currently succeeds if other requirements hold; documents the gap | NOT RUN |
| T-Q4 | Lethe claim without quest (Q-02) | local PG: `claim_quest_lethe` | succeeds once | NOT RUN |
| T-Q5 | Cave grief (Q-03) | local PG: `cave_kills_add` x many | accepted | NOT RUN |
| T-Q6 | Simultaneous boss kill | two disposable pages on a shared monster (`tests/online_authority.mjs`, flaky K4) | one loot set, both get EXP, quests credited to strikers | NOT RUN |
| T-Q7 | Party members at different quest stages | two characters, same party; kill a quest target | only the striker's objective advances | NOT RUN |
| T-Q8 | Abandon/resume quest | game test: abandon, accept again | counts reset as designed, no double reward | NOT RUN |
| T-Q9 | Dungeon reward claimed twice | `dungeon_claim` x2 | same reward, `fresh` once | NOT RUN (`tests/dungeons_sql.mjs`) |
| T-Q10 | Start-island boat twice | `start_isle_depart` x2 | second returns same rev, no change | NOT RUN (`tests/startisle_sql.mjs`) |
| T-Q11 | NPC dialogue interrupted by disconnect | reload mid-dialogue | step intact, nothing granted twice | NOT RUN |
| T-Q12 | Character migration | n/a | n/a | BLOCKED (no migration plan given) |
| T-Q13 | Static ownership check | grep: no RPC takes another character's quest state | none found | PASS (code review of function inventory) |
