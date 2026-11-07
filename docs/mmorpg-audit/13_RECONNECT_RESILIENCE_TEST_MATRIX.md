# 13 Reconnect and Resilience: TEST MATRIX

PASS / FAIL / NOT RUN / BLOCKED. No fault injection was run: not on live production (rule), and the stand-in harness needs Chromium
(machine load average ~70, one-Chromium rule). Every row is therefore NOT RUN or BLOCKED; nothing is claimed.

Harness to use (exists): `js/online/jobsdev.js` stand-in server + `tests/online_rt_testkit.js` (stand-in Realtime socket) + netaudit's `tests/perf/rt_stub.mjs` (Phoenix-protocol stand-in with network simulation; on branch `netaudit`, uncommitted when read). Never point any of these at project `exyixhjorhrzunnrxqjs`.

| ID | Scenario | Steps | Measure | Expected today (from code) | Result |
|---|---|---|---|---|---|
| T-13-01 | 2 s, 8 s outage | stand-in socket: drop, wait, restore | time until `rt.status==='on'` and channels joined; positions resumed; phantom players | library reconnect within seconds; `heal()` covers failed joins | NOT RUN |
| T-13-02 | 30 s and 120 s outage | same | recovery time; others' view of me (stale 75 s) | others drop me after `RT.stale` 75 s and see me again after presence/position | NOT RUN |
| T-13-03 | Lost response of a committed save (ambiguous commit) | stand-in REST: commit then abort the response (client sees TIMEOUT) while the next save is sent | does `play.js` latch `stale`? | **latches (F-13-01)**; predicted FAIL | NOT RUN |
| T-13-04 | Real second window | two pages, same character, stand-in `rev` (`tradedev.js` implements `STALE_REV`) | which page is told, what is lost | first page told only at next save; then no saves | NOT RUN |
| T-13-05 | Supabase outage (all REST fails, 60 s) | stand-in REST returns NETWORK | game continues? EXP report resumes? | game continues, reports resume (state-based) | NOT RUN |
| T-13-06 | Expired refresh token mid-play | `fake-auth.mjs` style: refresh returns 400 | what the player sees; do saves stop silently | signed out silently (F-13-05) | NOT RUN |
| T-13-07 | Tab background throttling (5+ min hidden) | headless page with `document.hidden` emulation | presence kept, position beat every 2 s, monsters handed over, EXP report paused | designed; verify | NOT RUN |
| T-13-08 | Offline during boss fight (dungeon) | stand-in dungeon server (`js/online/dungeons/server.js`), drop 60 s then 150 s, then kill | reward eligibility; claim idempotent | back in <120 s eligible; >120 s not | NOT RUN (SQL side proven by `tests/dungeons_sql.mjs`, 74/75, module 03) |
| T-13-09 | Bank transfer failure before/after commit | local Postgres: call `bank_deposit`, simulate lost response, repeat the intent | no duplicate item/coin | each call is a single transaction; a repeat is a new deposit of what is still in the bag | NOT RUN (see `tests/online_bank.mjs`, `bank_invite_sql.mjs`; neither run here) |
| T-13-10 | Reconnect to a different instance / zone | stand-in: change zone during outage | `zoneSubs()` rebuilds, presence re-tracked | designed | NOT RUN |
| T-13-11 | Launcher disconnection (launcher closed while game open) | e2e (Electron) | game behaviour | not documented | BLOCKED (Electron e2e cannot run here) |
| T-13-12 | Log/telemetry for the above | see module 14 | n/a | n/a | n/a |

Exact commands for the stand-in tests: read the header comment of each test before running (`tests/online_h.mjs`, `online_sync.mjs`, `online_rate.mjs`); each states its port and prerequisites.
Recovery-time baseline: NOT MEASURED.
