# 14 Observability and Operations: CURRENT STATE

Audit B, 07.11.2026, branch `audit-b` (master `a14f652`). READ-ONLY. `netaudit` is adding a ping display (`js/netping.js`), a diagnostic module (`js/netdiag.js`) and edits to `js/perfhud.js`/`js/fpsmeter.js` (uncommitted in `/home/claude/wt/netaudit` when read): those are NOT part of master and are not audited here; they will change the inventory below (client latency row).

## 1. Dependency / data-flow map (real)

```
 player's browser / launcher window (Electron "game window")
   ├─ game loop (js/main.js) ── F3 perf HUD (js/perfhud.js, fpsmeter.js, local only)
   ├─ REST (PostgREST RPC)  ─────────►  Supabase edge (api gateway) ─► PostgREST ─► Postgres  (private.* tables, SECURITY DEFINER fns)
   ├─ WebSocket (Realtime)  ─────────►  Supabase Realtime (Phoenix) ─► realtime.messages RLS ─► other players
   └─ bug report (RPC submit_bug_report) ─► public.bug_reports (rate-limited)
 Postgres ─► private.anticheat_flags / ac_witness_log / ac_exp_log / admin_log / dungeon_log / hercules_attestations
          ─► edge function ac-notify (webhook on flags -> mail), chat-translate
 launcher (Electron main) ─► GitHub Releases (manifest, content, launcher packages) ; news from the site ; its own log() to the launcher's log
 release: launcher/build/make-release.sh -> GitHub release (Roy publishes by hand)
```
Client -> endpoint -> "simulation" -> Supabase: the simulation is the client itself (module 01), so there is no server-side processing stage to instrument other than Postgres function time.

## 2. Inventory: what exists

| Signal | Where | State | Evidence |
|---|---|---|---|
| FPS, frame time, CPU/GPU split, draw calls, verdict | F3 overlay, `?perf`; copied into bug reports | EXISTS, opt-in, "one flag test per frame while hidden" | `js/perfhud.js` header |
| Client console log of the online layer (`[online] ...`) | browser console only, never sent | EXISTS (not collectable) | `realtime.js` `log()` |
| Monster-sync counters (`stats`: sent, bytes, entries, recv, takeovers) | in memory, test hooks | EXISTS, not exported | `authority.js:98` |
| Bug report with category, text, build, perf snapshot | `submit_bug_report` -> `public.bug_reports`; offline queue of 20 in localStorage | EXISTS | `js/online/bugreport.js`, `20261026180000_bug_reports.sql` |
| Anti-cheat flags and bans, witness reports, EXP log, kicks | `private.anticheat_flags`, `anticheat_kicks`, `ac_witness_log`, `ac_exp_log` | EXISTS; GM chat commands `/flags /bans /unban`; mail via `ac-notify` | `20261110140000_anticheat.sql`, `…rules.sql`, `functions/ac-notify` |
| Admin action audit | `private.admin_log` (47 rows live) | EXISTS | live count |
| Dungeon telemetry (room timings, wipes, rewards) | `private.dungeon_log` (0 rows live) | EXISTS, never exercised in production | `instance.js` `tele`, live count |
| Launcher attestation (HERCULES version, platform, game round) | `private.hercules_attestations`, 30-day retention | EXISTS | `20261110200000_hercules.sql` |
| Supabase platform logs (24 h window) | `query_logs`: sources `edge_logs` 895, `pgbouncer_logs` 72, `postgres_logs` 59, `postgrest_logs` 53, `realtime_logs` 22, `auth_logs` 11, `auth_audit_logs` 8, `storage_logs` 3 (counts of lines in the last 24 h, read 07.11) | EXISTS (Dashboard/API), retention is the plan's | live query |
| Supabase advisors | `get_advisors` security: 4 lint types (17 anon-callable SECURITY DEFINER fns, 123 authenticated-callable, 68 RLS-no-policy tables (INFO), leaked-password protection OFF) | EXISTS | live read |
| Release/version trace | `BUILD_ROUND` 38 (`js/update.js:7`), launcher `app/package.json` version, manifest `serial` | EXISTS; the server is not told the round except `hercules_attest` | module 15 |
| Launcher logs | `log()` in `launcher/app/main.js` (renderer-gone, load-fail) | EXISTS (local file), not collected | `main.js:345,351` |
| Global JS error capture (`window.onerror`, `unhandledrejection`) | none found in `js/main.js`, `index.html` (grep) | **MISSING** | grep |
| RTT, jitter, packet loss | none on master | PLANNED by `netaudit` | its branch |
| Per-zone entity counts, Realtime message rate, tick overruns | none | MISSING (no tick exists) | - |
| Alerting thresholds, dashboards, runbooks, severity scheme | none in repo | MISSING | `Documentation/` has no incident/runbook doc (ls) |
| Trace id correlating client action -> RPC -> log | none; the closest are `p_session` in `report_progress` and `instance` ids in dungeons | MISSING | - |
| Test environment coverage | local Postgres per migration (`tests/*_sql.mjs`, `tests/sql/pg.mjs`), stand-in sockets (`online_rt_testkit.js`, `jobsdev.js`), no staging Supabase project | PARTIAL | `tests/`, `server/supabase/test/db.test.mjs` (docker stack, not run) |

## 3. Observed live signals (read-only, 07.11)

- `realtime_logs`: `ClientPresenceRateLimitReached: :client_rate_limit_exceeded` three times (14:55:37, 15:12:04, 15:12:48 UTC), the only error-class lines in the 24 h window. They fall inside the window in which netaudit ran its two-player test (its doc cites 14:47-15:20). Cause not determined (LIKELY the test traffic; NOT VERIFIED). This is the first evidence of a Realtime limit being touched at two players, see module 01 F-01-01 and F-14-03.
- `private.anticheat_flags`: 1 row total (`pos_jump`, low). `admin_log` 47, `ac_exp_log` 190, `rt_keys` 6, `characters` 5. The live population is 5 characters.
- Supabase `list_migrations` shows 9 recorded migrations, while the repo has 49 files: Roy applies SQL through the SQL editor, which is not recorded in migration history. Live parity is therefore checked by object, not by history (e.g. `learn_v2_skill` / `PATH_LOCKED` present, 309 functions in `public`+`private`). A drift detector does not exist (F-14-04).

## 4. Privacy

Bug reports carry a random fingerprint, no account identity in the payload (the server may record the account for online sends, `bugreport.js` header). `ac_witness`/IP: only a hash of x-forwarded-for is kept (`anticheat_rules.sql` header). Client console logs never leave the machine. No service-role token is in client code (CLAUDE.md rule; the publishable key in `launcher/app/lib/config.js` and `js/online/config.js` is public by design).

## 5. Unknowns
- NOT MEASURED: p50/p95/p99 RTT, processing times, FPS baselines, database latency, slow queries: netaudit measured RPC origin times (avg 80-90 ms) per its doc; I did not repeat. `postgres_logs` slow-query review: NOT DONE (59 lines in 24 h; see TEST_MATRIX T-14-04).
- UNKNOWN: Dashboard alert rules/notifications, log retention, plan limits (Dashboard not readable).
