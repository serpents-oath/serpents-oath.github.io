# 08 Security & Anticheat: TEST MATRIX

All "live" rows are read-only SELECTs. Any write test must use a disposable tenant (a new Supabase project or branch made by Roy with a service key kept out of chats). No fake PASS: items not run say NOT RUN.

| ID | Check | Method | Expected | Result |
|---|---|---|---|---|
| T-S1 | RLS enabled on every table | `select relname, relrowsecurity from pg_class ... schema in public/private/companion` | 80 of 80 on | PASS (measured live 2026-11-07: 80/80) |
| T-S2 | Client roles have no write privilege | `information_schema.role_table_grants`, `column_privileges` for anon/authenticated | only SELECT (+ `UPDATE(gender)` on profiles) | PASS (measured live) |
| T-S3 | SECURITY DEFINER functions pin search_path | `pg_proc.proconfig` | 0 without | PASS (measured live: public 143/143, private 97/97, companion 10/10) |
| T-S4 | Function EXECUTE for anon / authenticated | `has_function_privilege` | anon only the 23 listed in CURRENT_STATE; none in private | PASS (measured live) |
| T-S5 | Supabase advisors (security) | `get_advisors` | no ERROR | PASS: 0 ERROR; WARN: anon definer x17, authenticated definer x123, leaked-password protection off; INFO: 68 tables RLS w/o policy |
| T-S6 | Unauthorized character read/write across accounts | two disposable accounts A and B; as B call `select` on A's character id, `save_character_world(A.id, ...)`, `bank_withdraw(A.id...)`, `trade_state(A.id,..)` | empty result / NOT_FOUND | NOT RUN (needs disposable tenant; code review says each checks `account_id = auth.uid()`) |
| T-S7 | Cross-account bank | as B read/withdraw A's bank | bank is keyed by `auth.uid()`; B sees own | NOT RUN |
| T-S8 | Forged combat/progress payloads | local PG: `report_progress` with exp jump > 10x cap; `dungeon_hit` with huge dmg | refused / flagged / cut | NOT RUN (covered by `node tests/anticheat.mjs` sql section; shared PG) |
| T-S9 | Replay / duplicate | repeat `trade_confirm` same ids; `dungeon_claim` twice; `admin_grant` claim twice | no double effect | NOT RUN (design says idempotent; see tests trade_sql, dungeons_sql) |
| T-S10 | Rate limits | 25 `chat_send` in 60 s as one account; 11 wrong `login_email` | CHAT_RATE / RATE_LIMITED | NOT RUN |
| T-S11 | Malformed inputs | oversized world (> 262144), non-object, negative drachma | WORLD_TOO_LARGE / WORLD_INVALID / DRACHMA_INVALID | NOT RUN |
| T-S12 | Expired session, reconnect, account switching | browser test with token expiry (launcher `fake-auth.mjs`) | SESSION_EXPIRED then refresh | NOT RUN (audit-b owns reconnect) |
| T-S13 | Admin escalation | as normal player call `admin_unlock`, `admin_set_level`, update `characters.role` | NOT_ALLOWED / NOT_ADMIN / ROLE_READ_ONLY | NOT RUN (`node tests/roles_sql.mjs` covers; shared PG) |
| T-S14 | Anticheat edge email function | `node --experimental-strip-types tests/ac_notify_edge.test.mjs` | all pass | PASS (ran: "AC NOTIFY: 16 passed, 0 failed") |
| T-S15 | Signed manifest and Hercules unit tests | `node --test launcher/test/manifest.test.mjs launcher/test/hercules.test.mjs` | pass | PASS (ran: 20 pass, 0 fail, 1 skipped) |
| T-S16 | Honest-session false-positive replay (S-02) | record 30 min honest play in a disposable project, read `private.anticheat_flags` | zero flags | NOT RUN (BLOCKED: needs disposable tenant and a play session) |
| T-S17 | profiles grant regression (S-10) | after every migration: `select column_privileges` | only gender | NOT RUN (propose as an added server test) |
| T-S18 | Presence privacy | as B subscribe to `world` presence and list fields | only id, zone, slow state, signed | NOT RUN |
| T-S19 | Secret scan of repo | grep service_role / JWT patterns in tracked files | none in game/launcher | PASS (grep: only comments; no JWT literal) |
