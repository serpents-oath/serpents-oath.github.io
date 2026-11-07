# 14 Observability and Operations: SAFE ROADMAP

Principle: instrumentation opt-in, sampled, redacted, no service-role anything in the client, nothing that changes gameplay. Docs first.

| Batch | Scope | Exact files | Compatibility | Rollback | Acceptance |
|---|---|---|---|---|---|
| B-14-A (docs only) | One-page runbook: severities, where to look (`query_logs` sources, GM chat `/flags /bans`), how to read `realtime_logs`, what to do on a bad release (module 15 B-15-C), who decides | `Documentation/RUNBOOK.md` (new, only after approval: the project rule says no new docs unless asked) | n/a | delete file | T-14-08 tabletop passes |
| B-14-B | Request header `x-so-session` (random page id, already generated in `progress.js`) on every RPC | `js/online/client.js` `call()` | header only; CORS must allow it (check: PostgREST allows custom headers? NOT VERIFIED, test first on a local stack) | revert | T-14-07 |
| B-14-C | Read-only "schema fingerprint" SQL file Roy runs after pasting a migration; optional `online_config 'schema_applied'` row | `server/supabase/fingerprint.sql` (new) | additive, read-only | delete | T-14-09 |
| B-14-D | Opt-in sampled crash line (`window.onerror`/`unhandledrejection`) appended to the next bug report | `js/main.js` (one listener), `js/bugreport.js`, texts he/en/es | none | revert | forced throw yields <= 1 line/min, no tokens or names; no FPS change in F3 |
| B-14-E | Presence rate-limit investigation: wait for netaudit, then re-read `realtime_logs` during a normal 2-player session | none | n/a | n/a | zero `ClientPresenceRateLimitReached` in a 30-min normal session, or a cause identified |
| B-14-F | Sampled counters (`authority.js stats`, Realtime msgs/s) into the bug report context only | `js/perfhud.js` `perfContext` | additive text | revert | bug report contains the numbers |

Needs Roy's approval: all (B-14-A is a new document, forbidden by default; B-14-B/D touch the client path).
Must NOT change: anti-cheat flag pipeline and mail, privacy properties above, F3 behaviour, `netaudit`'s ping/diagnostic files (wait for its merge, then reuse them rather than duplicate).
Dashboards/alerts: cannot be created from here (no Dashboard access); exact manual steps are T-14-03.
