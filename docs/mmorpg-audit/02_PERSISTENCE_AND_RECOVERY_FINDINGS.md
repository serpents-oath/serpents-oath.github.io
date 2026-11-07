# 02 Persistence, Character Data & Recovery: FINDINGS

Severity: P0 = can lose or forge player data now; P1 = serious; P2 = should fix; P3 = note. Status: CONFIRMED (read in code / seen in live DB) / LIKELY / NOT VERIFIED / BLOCKED. Nothing was changed. No exploit steps are given; "safe repro" means a disposable-environment check.

## What already works and should NOT be changed
* Optimistic concurrency by `characters.rev` on save, trade, bank, skill learn (STALE_REV): a second window cannot overwrite (`js/online/play.js:12-14,112`).
* Trades and bank moves are single transactions with row locks (+ per-account advisory lock for the bank). Dungeon reward is idempotent by primary key.
* No client role can write any table directly (live: only SELECT grants on `characters`, `character_skills`, `profiles`, `forum_categories`; one column UPDATE grant `profiles.gender`); every write goes through RPC.
* Campaign saves are walled off from online (`js/online/guard.js`).
* Per-account create/reorder serialization, slot and name uniqueness are enforced by the database.

## Findings

### P-01 (P1, CONFIRMED) The character "world" (items, weapons, gear, quests, flags, position) is whatever the client sends
`save_character_world` (setup.sql:9128, 20261114120000_staff.sql) accepts any jsonb object up to 262144 bytes and only removes a fixed list of server-owned keys. Item counts, weapon/gear ids, `quests.done`, `flags`, `pos` are stored as sent. Defence is after-the-fact flagging (`private.ac_check_save`, doc 08/07). So persistence is consistent (no corruption by races) but not authoritative. Impact: duplicates/minted items persist and flow into bank/trade. Safe repro: on a local Postgres (tests/sql/pg.mjs) call the RPC with an inflated count and read back. Not attempted on live.

### P-02 (P1, CONFIRMED) Character deletion is a hard cascade with no grace period or archive
`delete_character` (setup.sql:386, 20261026120000_phase_b.sql) is one `DELETE ... where name_norm = norm_name(confirm)`. FKs with ON DELETE CASCADE from `characters` (live `pg_constraint`): `private.trades` (a and b), `private.job_skill_learnt`, `private.v2_*` (job_state, points, skill_learnt, backfill_skipped), `private.char_lease`, `private.exp_boost`, `private.ac_save_state`, `companion.afk/book/inv/wallet`; and `profiles -> characters`, `auth.users -> profiles/bank/coins`. Tables WITHOUT an FK keep orphan rows after a delete: live baseline today = 1 orphan `private.character_progress`, 1 `public.social_presence`, 1 `public.party_members` (counts only; `character_skills` orphans 0). Harmless to players, but it proves deletes leave residue and that party/presence rely on lazy healing. Safeguards that DO exist: server demands the typed name (CONFIRM_MISMATCH), UI uses a held delete (`tests/online_cd.mjs` per README). Missing: undo window / soft delete / export. Recovery relies entirely on Supabase backups, whose availability is UNKNOWN (P-03). A deleted leader also leaves guild/party rows pointing at a missing id (healed lazily).

### P-03 (P1, NOT VERIFIED) No documented backup/restore capability
`server/README.md` says free tier. The tools cannot read plan/backup/PITR. Nothing in `Documentation/` or `docs/` describes a backup or a restore drill (grep for backup/PITR/restore returned only launcher file-backup text). Do not assume PITR. Steps to establish: TEST_MATRIX T-R1/T-R2. RPO/RTO below are proposals only: RPO <= 24 h (daily backup) and RTO <= 4 h manual, upgrade path = PITR on a paid plan.

### P-04 (P1, CONFIRMED) Live schema contains code that is not in the repository
Live has schema `companion` (8 tables: afk, book, config, inv, items, ledger, ops, wallet; 14 functions) and 10 public RPCs `companion_bank`, `companion_bank_deposit`, `companion_bank_deposit_coins`, `companion_characters`, `companion_enter`, `companion_leave`, `companion_state`, `companion_task_finish`, `companion_task_start`, `companion_trade`. The repo defines none of them (grep `companion\.` in setup.sql: only comments; the migration header says the SQL is in "the app's repo, sql/companion.sql"). Read from live `pg_get_functiondef`: they are well built (idempotency key via `companion.replay/remember`, `companion.ledger`, wallet row lock, `private.bank_coins_put` shared with the game). Risk is operational: rebuilding the project from this repo loses the AFK economy; a game-side migration cannot be tested against it. Also live `list_migrations` tracks only 9 of ~56 repo migrations (the rest were pasted in the SQL editor), so there is no migration ledger.

### P-05 (P2, CONFIRMED) Rebuild from setup.sql is not repeatable
`Documentation/KNOWN_ISSUES.md` K1: second paste fails (rt_who return type). A first-time rebuild on an empty project is covered by tests (`tests/*_sql.mjs` run every migration in order); a rebuild on top of a partial DB is not.

### P-06 (P2, CONFIRMED) Save errors other than STALE_REV are silent
`js/online/play.js:114` only `console.warn`s. If the network drops for minutes the next 15 s save retries, but the player is never told progress is unsaved; and `pagehide` keepalive bodies over ~64 KB are dropped by browsers while the server allows 256 KB (live max world 8.5 KB, so no impact today). Interaction with audit-b (reconnect) doc: see its reconnect findings.

### P-07 (P2, CONFIRMED) Reward delivery after `dungeon_claim` is client-applied
The server rolls and stores the reward once, but the satchel gain is written by the page, then `dungeon_ack` registers grants for the anticheat. A modified page can skip the ack, apply twice, or ack a different gear id within +-level window (`dungeon_ack`, setup.sql:11269: only `lv` in [want-8, want+2] checked, grade/slot not). Server cannot prove the item entered the world exactly once.

### P-08 (P2, CONFIRMED) `bank_take_drachma` does not bump `rev` and writes no audit row
Comment says the purse is the server's so no rev is needed (setup.sql:9485). Consistent with the design (`report_progress` re-syncs) but there is no log of vault withdrawals or bank item moves (no insert into any log table in `bank_deposit/withdraw/take_drachma`; `private.trades` keeps trades 90 days, `companion.ledger` keeps app-side moves). Requirement "auditability for valuable item operations" is not met for the game-side bank.

### P-09 (P3, CONFIRMED) Unbounded or purge-only-by-chance logs
`private.social_log`, `private.admin_log`, `private.anticheat_flags` (append-only by trigger) grow without a retention job; `ac_exp_log` purged with 2% probability per report; trades purged inside every `trade_confirm`. Live sizes today are tiny (admin_log 47, social_log 1).

### P-10 (P3, CONFIRMED) `characters.drachma` has no upper bound
Only `>=0` (live max 17,511 today). Vault has 1e9 cap; purse does not. Not an exploit by itself (bucket limited, doc 07).

## Edge cases checked in code (no live action)
| Case | Result | Evidence |
|---|---|---|
| Two windows, same character | second gets STALE_REV, stops saving | play.js |
| Bank withdraw from two characters at once | serialized by account advisory lock + each char row lock | bank_pull |
| Trade interrupted by window close | trade called off (STALE) rather than moving from older world | trade_confirm comment + code |
| Companion holds character | game refused (`CHARACTER_IN_COMPANION`) | rt_hello/bank_* |
| 6th character | SLOTS_FULL | create_character |
| Reorder with repeats/foreign id | ORDER_INVALID | reorder_characters |

## Not verified / blocked
Backup plan and restore (P-03); live concurrency behaviour (no load test on production); body-for-body parity of every live function with the repo; campaign backup UX.
