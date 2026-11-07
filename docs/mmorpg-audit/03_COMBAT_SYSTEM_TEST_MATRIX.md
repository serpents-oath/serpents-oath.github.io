# 03 Combat System: TEST MATRIX

PASS / FAIL / NOT RUN / BLOCKED. Only tests that actually ran carry PASS or FAIL; commands and counts are exact.
Machine was shared: load average 45-70 and ~78 Chromium processes from other agents, so browser tests were not started (rule: one Chromium at a time) unless stated.

## Ran
| ID | Test | Command | Result |
|---|---|---|---|
| T-03-01 | Dungeons server half on local Postgres (74 checks: bucket, forged report, min kill time, claim/ack idempotency, sweep, RLS) | `PG_USER=pgab PG_PORT=9791 node tests/dungeons_sql.mjs` | run 1: 74 passed, 1 FAILED, see below; run 2: see "Re-run" |
| T-03-02 | Server checks (trade untradeable, job advance quest gate) on local Postgres | `PG_USER=pgab PG_PORT=9791 node tests/server_checks.mjs sql` | PASS: 34 passed, 0 failed |

The T-03-01 failure: `a forged report (10M) is cut to the allowance` printed `{"took":22117,"want":18083}`. The test ages the instance by fixed seconds (`age()`) and then allows a tolerance of 2 s of the allowance rate (rate here = 801500/(4*420)*4 = about 1909 per second). The excess 4034 equals about 2.1 s of real elapsed time between the two calls. On this machine (load 57-71) a call takes seconds, so the bucket legitimately had more credit. Classification: LIKELY a load-timing artefact of the test, not a server bug (server credit grows with real time, `least(60, elapsed)` in `dungeon_hit`). It still means the check is timing-sensitive: see re-run line.
Re-run result: second run, same command: 74 passed, 1 FAILED, the same check, `{"took":23398,"want":18083}`. The excess differs between runs (4034 then 5315, i.e. 2.1 s then 2.8 s of allowance), which a fixed logic error would not do and elapsed real time does. Stays LIKELY (not proven) a timing artefact; a quiet-machine run would settle it (NOT RUN). The result is recorded as FAIL, not hidden.

## Not run (exact steps)
| ID | Check | Steps | Expected | Result |
|---|---|---|---|---|
| T-03-03 | Skill rules (cooldown 0 for non-ultimate attacks, x0.8, gate = one basic blow) | `PORT=<free> node tests/skills_cd.mjs` (~4 min, Chromium, serves branch and start commit) | all pass | NOT RUN (load, one-Chromium rule) |
| T-03-04 | Combat primitives (damage once, AoE radius, DoT refresh, no leaks) | `python3 -m http.server 8977` in the worktree root, then `PORT=8977 node tests/skills_combat.mjs` | all pass | BLOCKED (environment): started once with a local static server, `page.goto` timed out at 30 s before the game loaded (machine load average 71, ~78 other Chromium processes); not a game failure, not retried |
| T-03-05 | Monster authority two pages | `PORT=<free> node tests/online_authority.mjs` | pass | NOT RUN |
| T-03-06 | Skills v2 (net, buffs, runtime) | `node tests/skillsv2_net.mjs`, `skillsv2_buffs.mjs`, `skillsv2_runtime.mjs` | pass | NOT RUN |
| T-03-07 | Spoofed hit rejected (proposed new test, would FAIL today) | In `tests/online_authority.mjs` style: page B sends `ms` with `h:[[A_id,'m1',9999999,0,0,6,...]]` while not the runner of `m1`; assert A's hp unchanged | A unhurt | NOT RUN; predicted FAIL on master (F-03-01) |
| T-03-08 | Live dungeon smoke by Roy | two test accounts, one party, run rootbound dungeon, claim reward twice, reconnect mid-boss; then `select count(*) from private.dungeon_log` | one reward row per member, no duplicate grants | NOT RUN (BLOCKED: needs Roy and real accounts) |
| T-03-09 | Repeat skill activation under 200 ms RTT, overlapping AoE, simultaneous lethal strikes, teleport during attack, reconnect mid-cast | needs netaudit's `rt_stub.mjs` with latency + two pages | no double damage, no stuck cast | NOT RUN |
| T-03-10 | Input-to-feedback mean/p95, authoritative confirmation latency | there is no confirmation round trip for normal combat; feedback is local (same frame). Measure with `?perf` HUD (F3) in a real session | numbers | NOT MEASURED |
| T-03-11 | Campaign/Online parity of skill rules | `skills_cd.mjs` covers both modes | pass | NOT RUN |
| T-03-12 | EXP bucket refusal | `tests/online_progress.mjs` | pass | NOT RUN |

Baseline numbers from this module: none measured. Do not read the absence of numbers as a pass.
