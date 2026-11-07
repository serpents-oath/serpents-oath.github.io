# 02 Persistence & Recovery: SAFE ROADMAP

Smallest and most reversible first. Nothing here is approved; each batch needs Roy's explicit yes. DB changes follow the repo rule: a new migration file in `server/supabase/migrations/`, re-runnable, `node server/supabase/make-setup.mjs`, and Roy pastes it himself. All client changes must degrade safely until the SQL is applied.

## Do NOT change
`save_character_world` signature and the `rev` protocol; the trade/bank locking order; `dungeon_claim` PK idempotency; the guard that walls campaign keys; table grants (no direct writes). Do not drop/rename columns. Do not touch Campaign save format.

## Batch P0-A: know your backups (no code, no risk)
Scope: Roy does T-R1 in the dashboard; if no daily backup/PITR, decide on upgrading the plan or a scheduled `pg_dump` run from his machine. Acceptance: written plan name, backup frequency, last backup time in `Documentation/`. Rollback: n/a. Approval: Roy (cost decision).

## Batch P0-B: put the Companion SQL in the repo (docs/SQL only, no live change)
Scope: copy `sql/companion.sql` from the app repo into `server/supabase/migrations/<date>_companion.sql` (re-runnable) or reference it by commit hash in `server/README.md`; add `pg_get_functiondef` snapshot check to the server test. Acceptance: `make-setup.mjs --check` passes and a fresh local Postgres has the 10 `companion_*` names. Rollback: delete the new file. Approval: Roy + the app owner; the live DB is not touched.

## Batch P1-A: soft delete with a grace period (additive migration)
Scope: add `characters.deleted_at timestamptz null`; `delete_character` sets it and hides the row (RLS/queries filter), a scheduled or manual purge removes after N days; add `restore_character` for staff. Slot unique index must ignore deleted rows (partial index) and name uniqueness must be released or reserved by decision. Risk: touches slot/name uniqueness and the characters list; medium. Acceptance: T-P6 variants; existing `online_cd.mjs` delete flow still passes. Rollback: migration that makes `delete_character` hard-delete again (old body kept in git) + column left unused. Approval: Roy (gameplay-visible, schema).

## Batch P1-B: audit log for bank and vault (additive)
Scope: `private.bank_log(at, account, character, kind, item, n, rev)`, one insert inside `bank_deposit/withdraw/take_drachma`; retention 90 days. Risk: low (inside existing transactions). Acceptance: T-P2 plus row counts equal operations. Rollback: re-create functions without the insert; drop table. Approval: Roy.

## Batch P1-C: save-failure visibility (client only, flag-gated)
Scope: in `js/online/play.js` show a small toast after N consecutive failed saves and retry with backoff; do not change payloads. Rollback: revert file. Acceptance: online tests `tests/online_b.mjs`/`online_cd.mjs` unchanged; manual offline test. Approval: Roy (UI text must be he/en/es).

## Batch P2: server-owned item delivery for dungeon rewards (design first)
Scope: let `dungeon_ack` write the items into `characters.world.hero` itself under the row lock (like `trade_give`) instead of the page doing it, so a reward is applied exactly once. Needs a design review because the world is also client-saved (rev bump forces the page to reload its satchel). Higher risk; defer until P0/P1 are done. Rollback: keep client apply path behind a flag.

## Housekeeping (bundle with any migration, low risk)
Retention for `social_log`/`admin_log`; fix K1 re-run bug in the older `rt_who` migration; record the live migration list (`supabase_migrations`) by pasting through the CLI in future.
