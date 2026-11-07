# STATUS A (audit-a): modules 02, 07, 08, 09, 10

Audited master a14f652 (worktree branch `audit-a`), 2026-11-07. READ-ONLY: no game file, migration, or live data changed. Live Supabase read via SELECT / advisors / list tools only.

## Status cards

### 02 Persistence & Recovery: ISSUES FOUND
Evidence: transactional trade/bank/dungeon claim with row locks and `rev` (setup.sql:3328, 9886, 11242); no client table write grants (live grants query); `delete_character` hard cascade (setup.sql:386); world blob client-authored (setup.sql:9128); companion SQL missing from repo (live `pg_proc` vs `funcs` comparison); backups UNKNOWN.
Top findings: P-03 backups/PITR not verified; P-02 hard delete with no grace; P-04 live-only companion schema; P-01 world is client data.
Must NOT change: `rev` protocol, bank/trade locking, dungeon PK idempotency, campaign guard (`js/online/guard.js`), table grants.

### 07 Items, Loot & Economy: ISSUES FOUND
Evidence: drops/shops/crafting are client logic (`js/online/netloot.js`, `js/shops.js`); EXP/drachma bucket values read live (level 1: 680 EXP/s, 171 drachma/s; level 300 reachable in ~15.3 h at the ceiling vs 3,300 h target); `ac_check_save` burst renews per save (setup.sql:6864); trade/bank/skill purchases atomic; no marketplace (PLANNED/absent).
Top findings: I-01 buckets far above honest play; I-02 item allowance renews per save, flag-only; I-03 no item identity/audit; I-04 client shop prices.
Must NOT change: drop rates and rarity (`js/drops.js`, online x1/15), x1.5 coin rule, trade flow, bank 10 slots, Companion economy.

### 08 Security & Anticheat: ISSUES FOUND (strong base, one structural gap)
Evidence: RLS on 80/80 tables; client roles have SELECT-only on 4 tables; 143/143 public and 97/97 private SECURITY DEFINER functions pin `search_path = ''`; admin functions service-only; roles DB-only with trigger; advisors: 0 ERROR, WARN x3 types (anon definer 17, authenticated definer 123, leaked-password protection off); edge functions verify_jwt=false but self-authenticated; no service key in repo.
Top findings: S-01 server not authoritative for inventory/EXP/currency; S-02 automatic permanent bans on client heuristics (live rules); S-03 witness-ban collusion; S-04 Hercules is attestation only; S-05 no block/report.
Must NOT change: RLS, revokes, search_path rule, role trigger, admin unlock limits, Hercules flow, ban rules until measured.

### 09 Social & Party: PARTIAL
Evidence: friends, party (8), guilds (fee 500, 100 members), invites with expiry, whisper/global/zone chat with masking and rate limit are all built server-side (20261029120000_social.sql, 20261112120000_chat_filter.sql); ignore/block, in-game report, GM mute, party EXP split are absent.
Top findings: C-01 no block/report; C-02 EXP/loot split not an explicit rule; C-03 offline leader keeps leadership.
Must NOT change: `social` config numbers, one-membership indexes, invite RPC signatures, chat masking.

### 10 Quest & World State: PARTIAL
Evidence: quest/story flags are character-local inside the world blob (`js/quests.js`, `js/online/play.js`); server reads them for job/skill gates (setup.sql:3655, 9807); no server quest ledger; shared world state limited to caves, shared monsters, world clock; dungeon rewards server-idempotent.
Top findings: Q-01 gates trust client world; Q-02 lethe claim without quest; Q-03 cave kill griefing; Q-04 no completion ledger.
Must NOT change: story flags, dialogue, tutorial, quest definitions, start-island logic.

## Top 10 findings across the five modules
1. S-01 / I-02 / P-01 (High): inventory, quests and position are client-authored; item allowance renews on every save and only alerts (setup.sql:9128, 6864; live rules).
2. I-01 (High): EXP/drachma buckets allow level 300 in ~15 h and 171-920 drachma/s per character (live `private.progress_rate/cap`, `drachma_rate/cap`).
3. P-03 (High, NOT VERIFIED): no known backup/restore capability or drill.
4. P-02 (High): `delete_character` is an immediate cascade delete (setup.sql:386).
5. P-04 (High, ops): live `companion` schema and 10 RPCs absent from repo.
6. S-02 (Medium): live automatic permanent bans (no expiry) from client-reported heuristics; no false-positive data.
7. Q-01 (Medium): quest gates for job advance and skills read the client-saved world (setup.sql:3655).
8. S-05 / C-01 (Medium): no block, ignore, report or GM mute.
9. I-03 / P-08 (Medium): no item instance identity or bank/vault audit log.
10. S-03 (Medium): vacuum ban can be steered by 3 colluding aged accounts (`ac_witness`, setup.sql:7093).

## Proposed patch batches (all unapproved)
| Batch | Scope | Rollback | Acceptance |
|---|---|---|---|
| P0-A (doc 02) | Roy checks backup plan and drill; no code | n/a | plan + last backup recorded |
| P0-B (doc 02) | companion SQL into repo | delete file | `make-setup --check`, names present |
| S2 (doc 08) | regression tests locking RLS/grants/search_path | delete tests | pass on fresh migration |
| E1 (doc 07) | observe: `econ_audit` rows from progress/bank/trade | restore 3 functions, drop table | counts equal operations, latency same |
| E2/S3 | persistent item bucket + min save gap, shadow mode first | config off / restore function | 14 days zero honest hits |
| E3 | right-size EXP/drachma buckets from E1 data | restore 2 functions | honest replays never held |
| P1-A | soft delete with grace period | restore old delete body | T-P6, existing delete flow |
| P1-B | bank/vault audit log | restore functions | T-P2 |
| S-A (doc 09) | block/ignore + report | restore functions | new SQL test, social suite |
| Q-A/Q-B/Q-C | quest completion log, gates read it, lethe check | restore functions | quest tests, parity |
| S4 | witness bans to alert (config) | restore JSON | n/a |
Detail in each module's SAFE_ROADMAP.

## Tests run in this audit
* `node server/supabase/make-setup.mjs --check`: PASS (setup.sql up to date).
* `node --experimental-strip-types tests/ac_notify_edge.test.mjs` (ran as `node tests/ac_notify_edge.test.mjs`): "AC NOTIFY: 16 passed, 0 failed".
* `node --test launcher/test/manifest.test.mjs launcher/test/hercules.test.mjs`: 21 tests, 20 pass, 0 fail, 1 skipped (SITE_REPO).
* Live read-only measurements: RLS/grants/function privileges/search_path/policies/advisors/counts/bucket values (recorded in docs).
* A throwaway Node script (kept in /tmp, deleted) tried to simulate loot and failed at import (`location`); no result claimed.

## NOT RUN / NOT MEASURED
All `*_sql.mjs`, `online_*.mjs`, browser and docker server tests (shared Postgres cluster with fixed database `jobs_test` and one-Chromium rule). Backup plan/PITR/restore drill (T-R1/T-R2). Presence fan-out at 50/200 users (T-C8). Honest-session false-positive replay (T-S16). Loot rarity trials (T-I7). Cross-account negative tests on a disposable tenant (T-S6..S13). Auth dashboard settings. Body-for-body parity of every live function with the repo.

## Cross references (not duplicated)
Network cost, signature verification overhead, reconnect/session recovery, launcher self-update/manifest details: audit-b and `netaudit` docs. Monster vacuum detection, streaming, progression pacing, UI/keyboard checks, audio: audit-c docs.

## Existing behaviours changed
None. Files added: only under `docs/mmorpg-audit/`.
