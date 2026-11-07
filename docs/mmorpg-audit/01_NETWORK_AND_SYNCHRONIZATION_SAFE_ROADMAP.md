# 01 Network and Synchronization: SAFE ROADMAP

Principle: the transport works for the current beta (5 characters live, `select count(*) from public.characters` on 07.11). No rewrite, no new server.
Everything below is a proposal; nothing is approved. Order = benefit/risk, smallest first.

| Batch | Scope | Files (exact) | Backward compatibility | Rollback | Acceptance |
|---|---|---|---|---|---|
| B-01-A | Wait for netaudit's measurements; decide send-rate/fan-out changes from them only | none | n/a | n/a | netaudit `04_BOTTLENECK_REPORT.md` exists with p95 numbers |
| B-01-B | Client-side sender-proximity filter on zone events (`ms`, `mk`, `sy`, party/dungeon words): drop events whose sender's last known zone is not my zone or a neighbour. Pairs with module 03 B-03-A | `js/online/realtime.js` (`onZoneEvent`), `js/online/authority.js` | old clients unaffected (receiver-side only) | revert 2 files; or `?rtnoprox=1` flag | T-01-06 PASS; `tests/online_authority.mjs` and `online_sync.mjs` still pass; 2-page manual fight shows monsters unchanged |
| B-01-C | Add `v` (protocol number) to presence `sl`; show a one-line "update the game" notice when a peer's `v` is higher; no blocking | `js/online/realtime.js` `mySlow`, `js/online/layer.js` | peers without `v` treated as v1 | revert | T-01-12 PASS |
| B-01-D | `rt_who` freshness: client re-registers its key every 6 h with the same key, or the migration widens 1 day to 7 days | new migration `server/supabase/migrations/2026…_rt_key_ttl.sql` + `make-setup.mjs` | additive/replace function only | re-run the old function body | T-01-07 PASS on local Postgres; Roy applies SQL himself |
| B-01-E | Optional: RTT-corrected clock offset (take min of 3 `rt_hello`-like samples) | `realtime.js` `connect()` | transparent | revert | T-01-10 shows smaller error; remote motion not worse in netaudit harness |

Needs Roy's approval before start: B-01-B (touches combat-adjacent code), B-01-D (SQL he runs). Not recommended now: changing `RT.hz`, moving to a dedicated server, authoritative movement (a large change; the game has no server loop today and 5 live characters).
Must NOT change: message signing/verification, `rt_who` identity source for names/levels, campaign (never connects), Hercules attestation.
