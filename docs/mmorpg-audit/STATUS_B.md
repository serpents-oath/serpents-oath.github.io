# STATUS B: five module cards

Audit B, 07.11.2026, branch `audit-b` (base master `a14f652`). Read-only; only `docs/mmorpg-audit/` was written. Legend: WORKING / ISSUES FOUND / PARTIAL / PLANNED / BLOCKED.
In flight (not audited): `netaudit` (latency measurements, ping display, `docs/performance/*`), `launcherupd` (combined update flow), `playtest2` (dash/attack speed).

## 01 Network and Synchronization: ISSUES FOUND (works for the current beta)
- Evidence: `js/online/realtime.js` (signed Broadcast + Presence on private channels, interest management, self-healing), `layer.js`, `authority.js`; live `get_project` region `eu-central-1`; migration `20261027140000_phase_h_realtime.sql`.
- What is fine: no game server and no DB write per movement tick; every message signed and checked, names/levels/looks only from the DB; duplicate/old positions dropped; zone cells + far throttling.
- Top findings: F-01-02 zone channels have no membership check (MEDIUM); F-01-03 no protocol/version gate (MEDIUM); F-01-05 second window displaces the first silently (MEDIUM); F-01-01 Free-plan Realtime quota vs fan-out (MEDIUM, netaudit owns the numbers); F-01-04 `rt_who` forgets keys after 24 h (LOW-MEDIUM).
- Must NOT change: message signing, `rt_who` as identity source, `RT.hz` and send rates (before netaudit's numbers), Campaign never connecting.
- NOT MEASURED: RTT, jitter, bytes/s, correction distance, 1/5/25/50 players (netaudit).

## 03 Combat System: ISSUES FOUND
- Evidence: `js/skills.js:113`, `js/skillrules.js`, `js/online/authority.js:147-420`, `js/entities.js:574`, `report_progress` (`20261120140000_quest_exp_low_boost.sql`), `dungeon_hit` (`20261124120000_party_dungeons.sql:313`), live function existence and zero dungeon rows.
- What is fine: combat feel is local and immediate; cosmetic FX separated from hit data; EXP reports are idempotent state; dungeon claim/ack idempotent with DPS bucket and minimum fight time; Roy's cooldown rules have tests.
- Top findings: **F-03-01 HIGH** any signed peer can hit or kill other players (receiver trusts `ms.h`; code-read only, not exploited); F-03-02 EXP is bounded not verified (MEDIUM, by design); F-03-03 cooldown/mana/range client-only (MEDIUM, inherent); F-03-05 dungeons never ran in production (0 rows).
- Must NOT change: `skillrules.js` numbers, cast gate, x0.8 rule, report buckets, campaign combat, Hercules.
- Tests: `dungeons_sql.mjs` 74 pass / 1 FAIL (load-timing, twice); `server_checks.mjs sql` 34/34. Browser tests BLOCKED by machine load.

## 13 Reconnect and Resilience: ISSUES FOUND
- Evidence: `layer.js` retry loop, `realtime.js heal/onVis`, library backoff, `play.js:109-137`, `client.js:49-138`, `phase_b.sql:426-437`, dungeon re-entry (`party_dungeons.sql:241`).
- What is fine: transport recovery in four independent layers; absolute-state reports; atomic bank/trade/dungeon calls; dungeon reconnect designed in.
- Top findings: **F-13-01 HIGH** a save whose response is lost latches `stale` and stops all later world saves for the session; F-13-02 displaced second device not told (MEDIUM); F-13-03 no online/offline handling (MEDIUM); F-13-04 un-jittered linear backoff, little UI (LOW-MEDIUM); F-13-05 silent sign-out on refresh failure (LOW).
- Must NOT change: `rev` optimistic lock, absolute-state reports, server transactions, KICKED handling.
- NOT MEASURED: all outage scenarios (no fault injection on production; harness needs Chromium).

## 14 Observability and Operations: PARTIAL
- Evidence: anti-cheat tables/flags/mail, F3 overlay (`js/perfhud.js`), bug reports, `query_logs` (8 sources), `get_advisors`, grep for error handlers.
- What is fine: anti-cheat operations loop; opt-in F3 overlay; privacy hygiene.
- Top findings: F-14-01 no client error capture (MEDIUM); F-14-02 no correlation id (MEDIUM); F-14-03 Realtime `ClientPresenceRateLimitReached` x3 in the last 24 h at ~2 players, cause NOT VERIFIED (MEDIUM); F-14-04 no repo-vs-live schema drift detection (MEDIUM; live history shows 9 migrations vs 49 files); F-14-05 no runbook/alerts (LOW-MEDIUM).
- Must NOT change: anti-cheat flag pipeline, privacy properties, netaudit's ping/diagnostic files.
- Unavailable (Dashboard): plan, alerts, retention, reports. Manual steps in TEST_MATRIX T-14-03.

## 15 Launcher, Updates and Live Ops: WORKING (with release-procedure guard rails missing)
- Evidence: `launcher/app/lib/{manifest,install,http,selfupdate,hercules,launch}.js`, `launcher/build/make-release.sh`, `launcher/tools/release.mjs`; **109 unit tests passed, 0 failed** (7 files).
- What is fine: Ed25519 signed manifest, per-file hashes, resumable download, journal + rollback, power-cut recovery, downgrade refusal, HERCULES gate before any launch, Campaign and Online through one coordinator, saves untouched.
- Top findings: F-15-01 no previous version kept, unpublishing a bad release does not roll clients back (fix forward only) (MEDIUM); F-15-02 manifest serial = build clock, a future-dated build would block later releases (MEDIUM); F-15-03 no client/server version gate, SQL order is manual (MEDIUM); F-15-04 no OS code signing (LOW-MEDIUM, cost decision); F-15-05 real hand-over scripts untested here (LOW).
- Must NOT change: manifest verification, hash checks, journal/rollback, host allow-list, key policy, HERCULES splash flow, Campaign offline path.
- BLOCKED: Electron e2e, real NSIS/PowerShell/sh hand-over, `minsize`/`music` (Chromium).
