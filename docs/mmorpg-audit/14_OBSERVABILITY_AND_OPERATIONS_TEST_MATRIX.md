# 14 Observability and Operations: TEST MATRIX

PASS / FAIL / NOT RUN / BLOCKED / DONE (read-only observation). Nothing here was load-tested; nothing touched the live project except SELECTs, `get_project`, `list_migrations`, `get_advisors`, `query_logs`.

| ID | Check | Steps | Expected | Result |
|---|---|---|---|---|
| T-14-01 | Live log sources are reachable | `query_logs` sql `select source,count(*) from logs group by source` (24 h cap) | list of sources | DONE: 8 sources (edge 895, pgbouncer 72, postgres 59, postgrest 53, realtime 22, auth 11, auth_audit 8, storage 3) |
| T-14-02 | Error-class lines in Realtime logs | `select … from logs where source='realtime_logs'` grouped by message | list | DONE: `ClientPresenceRateLimitReached` x3 (14:55, 15:12, 15:12 UTC); others are lifecycle lines |
| T-14-03 | Dashboard alerting, retention, plan, Realtime limits | MANUAL, Roy or an operator: Supabase Dashboard > Project Settings > Billing (plan), > Reports (API, Database, Realtime), > Logs (retention), Realtime > Inspector; screenshot values into `docs/mmorpg-audit/` | values recorded | BLOCKED (Dashboard not readable by this audit); metrics UNAVAILABLE, none invented |
| T-14-04 | Slow queries | `query_logs`: `select event_message from logs where source='postgres_logs' and event_message like '%duration%'` over a busy hour; plus Dashboard > Database > Query performance | list with ms | NOT RUN (only 59 postgres lines in 24 h; with 5 characters a slow-query review has no data worth reading) |
| T-14-05 | Diagnostic overlay overhead is negligible | `?perf` off vs on, same scene, `tests/perf*`/netaudit harness, compare update ms (F3) | difference inside noise | NOT RUN (Chromium, load 70); header of `perfhud.js` claims one flag test per frame while hidden: NOT VERIFIED |
| T-14-06 | Log flood resistance | send 1000 bug reports from one fingerprint in a local Postgres via `submit_bug_report` | rate-limited per fingerprint and global cap | NOT RUN (`tests/bugreport.mjs` exists and mentions `submit_bug_report`; not run, not read in full); local Postgres only |
| T-14-07 | Trace correlation for a sample action | after B-14-B: one `report_progress` call with header `x-so-session` found in `edge_logs` | request found by id | NOT RUN (feature absent today) |
| T-14-08 | Rollback alarm / simulated incident | tabletop with Roy using the runbook (B-14-A) | roles clear, steps work | NOT RUN (runbook absent today) |
| T-14-09 | Schema parity (repo vs live) | Roy pastes the fingerprint script (B-14-C) after each migration | all expected objects found | NOT RUN (script absent); spot check done: `dungeon_hit`, `learn_v2_skill`, `PATH_LOCKED`, `hercules_attest` exist live | 
| T-14-10 | p50/p95/p99 RTT, FPS baseline, bandwidth | netaudit | numbers | NOT MEASURED here (see netaudit docs when merged) |

Recorded measurements from this module: none beyond the counts above (they are counts of log lines, not performance numbers). No confidence limits can be given because no sample was taken.
