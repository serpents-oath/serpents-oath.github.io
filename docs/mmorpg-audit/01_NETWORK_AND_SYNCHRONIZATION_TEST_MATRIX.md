# 01 Network and Synchronization: TEST MATRIX

Result column: PASS / FAIL / NOT RUN / BLOCKED. Nothing below is marked PASS unless it ran. No test here touches the live project.
Owner of latency/load numbers: branch `netaudit` (`tests/perf/*`, `docs/performance/03_*`); rows marked [netaudit] are NOT repeated here.

| ID | Check | How (exact) | Expected | Result |
|---|---|---|---|---|
| T-01-01 | RTT p50/p95/p99 and jitter Israel -> Frankfurt | [netaudit] its ping display + `tests/perf/netaudit_latency.mjs` | numbers with CI | NOT RUN here ([netaudit]) |
| T-01-02 | bytes and messages per second, 1/5/25/50 players | [netaudit] `tests/perf/rt_stub.mjs` + `synth_players.mjs`; also existing `tests/online_rate.mjs` | within Free quotas | NOT RUN here ([netaudit]) |
| T-01-03 | 30/60/100/150/200 ms RTT, jitter, loss | [netaudit] `rt_stub.mjs` network simulation (a stand-in, not the live project) | smooth remote motion, no rubber-band over tolerance | NOT RUN here ([netaudit]) |
| T-01-04 | duplicate / out-of-order position is ignored | unit: feed `rt._test.state` (`realtime.js` `applyState`) q=5,4,5 | only q=5 applied | NOT RUN (proposed new test; existing `online_sync.mjs` may cover, not verified) |
| T-01-05 | forged sender rejected | existing `tests/online_h.mjs` (signature part) | unsigned/wrong-key message dropped | NOT RUN |
| T-01-06 | zone event from a sender not near is dropped | proposed: send `ms` with `h` naming me from a character whose last `zn` is 3 cells away | dropped (today: applied, see F-03-01) | NOT RUN, would FAIL today (CONFIRMED by reading `authority.js:419`) |
| T-01-07 | session >24 h still verifiable | local Postgres: `rt_hello`, advance `at` by 25 h, call `rt_who` | key still returned (today: no row) | NOT RUN (SQL read; today's behaviour CONFIRMED by reading l.146) |
| T-01-08 | two windows, same character | two Chromium pages with stand-in server (`js/online/jobsdev.js`), second `rt_hello` | first window warned or hidden cleanly | NOT RUN (one Chromium rule, load 55-70) |
| T-01-09 | Dashboard: Realtime "Allow public access" is OFF | Supabase Dashboard > Realtime > Settings (Roy or authorised operator); then try to join a public channel named `world` with the anon key | join refused | BLOCKED (Dashboard not readable by this audit) |
| T-01-10 | server clock offset error | log `meInfo.now - Date.now()` at connect together with measured `rt_hello` RTT (use netaudit ping) | offset error ~ RTT/2..RTT | NOT RUN |
| T-01-11 | reconnect time after a socket drop | see module 13 T-13-02 | n/a | NOT RUN |
| T-01-12 | protocol mismatch behaviour | start page A on master and page B with a field removed from `st`; observe | graceful notice | NOT RUN (no notice exists today, F-01-03) |

Tests that exist and were NOT run here (Chromium, load): `tests/online_rate.mjs`, `online_sync.mjs`, `online_authority.mjs`, `online_h.mjs`.
Measured baseline from this module: none (NOT MEASURED). Steps: run netaudit's harness, record p50/p95/p99 from its output files in `docs/performance/`.
