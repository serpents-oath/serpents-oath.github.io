# 02 Persistence & Recovery: TEST MATRIX

Result column uses only PASS / FAIL / NOT RUN / BLOCKED. Nothing below was run against live. "Disposable" = a local Postgres via `tests/sql/pg.mjs` (database `jobs_test`) or a Supabase branch/new project made by Roy. This audit did NOT run the `*_sql.mjs` tests: `/home/claude/wt` agents share one Postgres cluster (`/home/pgt/pgd`, port 9749, process already running) and each test drops/recreates the fixed database `jobs_test`; running them would risk another agent's run. Run them when the machine is quiet.

## A. Checks that already exist in the repo (run by Roy/CI, not by this audit)
| ID | Command | What it proves | Result |
|---|---|---|---|
| E1 | `node server/supabase/make-setup.mjs --check` | setup.sql equals the migrations | PASS (ran in this audit: "setup.sql is up to date") |
| E2 | `node tests/bank_invite_sql.mjs` | bank deposit/withdraw/caps, invite codes | NOT RUN (shared PG) |
| E3 | `node tests/trade_sql.mjs` | trade atomicity. KNOWN_ISSUES K2 says 5 failures attributed to the harness | NOT RUN |
| E4 | `node tests/dungeons_sql.mjs`, `dungeons23_sql.mjs`, `dungeons_deep_sql.mjs` | reward once per member | NOT RUN |
| E5 | `node tests/account_sql.mjs`, `roles_sql.mjs` | profile/role rules | NOT RUN |
| E6 | `node server/supabase/test/db.test.mjs` | RLS, characters, re-running setup (docker, ports 54340-54343) | NOT RUN (heavy docker stack on ports 54340-54343; run alone on a quiet machine) |

## B. Proposed new checks (to be written only after approval; none exist yet)
| ID | Scenario | Setup | Steps | Expected | Result |
|---|---|---|---|---|---|
| T-P1 | Crash at each step of a trade | disposable PG, 2 chars with items | Cancel the transaction after take-from-A, after give-to-B, after drachma move (pg `RAISE` injection in a test copy) | all-or-nothing: total items+drachma before == after; both revs unchanged on abort | NOT RUN |
| T-P2 | Two simultaneous bank withdrawals of the same stack from 2 characters | 2 sessions, `pg_sleep` interleave | both call `bank_withdraw` n = full stack | exactly one succeeds, the other NOT_ENOUGH; sum conserved | NOT RUN |
| T-P3 | Duplicate reward claim | dungeon instance in done state | call `dungeon_claim` x2 concurrently, then `dungeon_ack` x2 | one row in `private.dungeon_rewards`, `fresh` true once, ack 'again' true | NOT RUN |
| T-P4 | Reconnect mid-save | 2 sessions same rev | session A saves; B saves with old rev | B gets STALE_REV; world == A's | NOT RUN |
| T-P5 | Save with inflated item counts (safe repro of P-01) | disposable PG | call `save_character_world` with count over stack_max and over burst | stack cut to 959,904 and flag written; burst-sized gain stored and only flagged | NOT RUN |
| T-P6 | Delete safeguards | disposable PG | `delete_character` with wrong name, right name, then check orphans | CONFIRM_MISMATCH, then cascade; orphan counts listed | NOT RUN |
| T-P7 | AFK vs game concurrency | disposable project with companion SQL | `companion_enter` then `rt_hello` same character | CHARACTER_IN_COMPANION; reverse CHARACTER_IN_GAME | BLOCKED (companion.sql not in repo) |
| T-P8 | Invariant sweep (read-only, can run on live by SELECT) | live | `select` negative counts, drachma<0, bank n<=0, duplicate slots, orphans | all zero except known orphans | PASS for: negative item counts 0, orphans listed in CURRENT_STATE (3 known). Remaining invariants NOT RUN |

## C. Backup / restore (NOT MEASURED; exact steps)
| ID | Steps | Evidence to record |
|---|---|---|
| T-R1 | Dashboard > Project Settings > Billing (plan) and > Database > Backups: is daily backup listed? is PITR enabled? retention days? | screenshot-free text: plan name, last backup time |
| T-R2 | Restore drill: create a NEW disposable project, restore the latest backup (or `pg_dump` of live made by Roy with the DB password) into it, then compare `count(*)` of characters/profiles/account_bank and `md5(string_agg(id::text||rev::text, ',' order by id))` of characters between live and restored | counts + checksum equal; time taken = measured RTO |
| T-R3 | Write the RPO/RTO as proposals: RPO <= 24 h, RTO <= 4 h unless PITR | doc line only |
