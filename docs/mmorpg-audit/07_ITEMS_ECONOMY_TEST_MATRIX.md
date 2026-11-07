# 07 Items & Economy: TEST MATRIX

Result values: PASS / FAIL / NOT RUN / BLOCKED. Live is never written. SQL tests need the local Postgres harness (`tests/sql/pg.mjs`), which this audit did not start because the shared cluster is in use by other agents (see doc 02 TEST_MATRIX).

| ID | Check | Method | Expected | Result |
|---|---|---|---|---|
| T-I1 | Concurrent equip / duplicate equip | existing browser test `PORT=<p> node tests/gear_ui.mjs`, `tests/inv_use.mjs` (Chromium, one at a time) | no duplicate worn item | NOT RUN (Chromium limit on shared machine) |
| T-I2 | Repeated purchase request | there is no server purchase for shops (client logic). For skills: call `learn_job_skill` twice | second = SKILL_KNOWN, drachma debited once | NOT RUN (local PG) |
| T-I3 | Bank deposit/withdraw on two characters | `node tests/bank_invite_sql.mjs` | conserved sums | NOT RUN |
| T-I4 | Offline Companion sync vs game | needs companion.sql | CHARACTER_IN_COMPANION / IN_GAME | BLOCKED (SQL not in repo) |
| T-I5 | Full inventory, stack boundary | `bank_put` BANK_FULL at 10 slots; stack 9,999 | error code, nothing lost | NOT RUN (covered by bank_invite_sql per its header, not re-verified) |
| T-I6 | Insufficient currency | `learn_job_skill` with drachma < price | NO_DRACHMA, no row | NOT RUN |
| T-I7 | Loot rarity trials | run the game in Chromium with `?mode=online&god=1`, call `__g` drop functions N=200,000 per level band with a seeded Math.random (see `/home/claude/r28/tests/drops_sim.mjs` referenced in js/drops.js header, not in this repo) and tally weapon/gear/epic/legendary | per-kill rates equal js/drops.js DROPS x 1/15 | NOT MEASURED |
| T-I8 | Inflated save (I-02 safe repro) | local PG: loop `save_character_world` x 20 with +3,000 potions | expected: stored, flags `item_rate` alert/none, no rejection; documents the gap | NOT RUN |
| T-I9 | Bucket ceiling (I-01) | SELECT `private.progress_rate/cap`, `private.drachma_rate/cap` | numbers recorded in FINDINGS | PASS (measured: table in I-01, read from live) |
| T-I10 | Rollback after forced failure in trade | inject RAISE after `trade_take` (test copy) | no partial move | NOT RUN |
| T-I11 | Live invariants sweep (read-only) | SELECT negative counts, drachma<0, bank n<=0 | none | PASS for negative item counts (0) and bank (0 rows); rest NOT RUN |
| T-I12 | Economy indicators | SELECT total drachma, per-level percentiles weekly | trend | PASS today as a snapshot: min 1,037, max 17,511 over 5 characters; no trend yet |
