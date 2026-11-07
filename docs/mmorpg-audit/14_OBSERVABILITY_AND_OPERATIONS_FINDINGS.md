# 14 Observability and Operations: FINDINGS

## What is fine
- INFO, CONFIRMED: the anti-cheat has a real operations loop (flags table, severity table in `online_config`, GM chat commands, mail webhook). Keep.
- INFO, CONFIRMED: the F3 overlay is opt-in and near zero cost when hidden; bug reports attach a perf snapshot. Keep.
- INFO, CONFIRMED: privacy hygiene is good (hashed IP, no keys in client, fingerprints random).

## F-14-01 MEDIUM, CONFIRMED: no client-side error capture
No `window.onerror` / `unhandledrejection` in `js/main.js`, `index.html`, `launcher/app/ui/*` game-side code (only element `error` events for video/audio). A crash on a player's machine is invisible unless the player writes a bug report. The launcher logs renderer crashes locally (`main.js:345`) but nothing is collected. Proposal: opt-in, sampled (<= 1 per minute, <= 20 per session), redacted (no tokens, no names) error line appended to the next bug report or sent through the existing `submit_bug_report` as category `crash`. Needs approval (new code in main path; privacy wording in Terms).

## F-14-02 MEDIUM, CONFIRMED: no correlation id between a player action and server logs
Postgres/PostgREST/edge logs show RPC names and times but not which game session did them. The only ids are `p_session` (`progress.js`, a page-load uuid) and dungeon instance ids. Proposal: send the existing `p_session`-style random page id as a request header (`x-so-session`) on every RPC (header only, no schema change); it appears in `edge_logs` request headers and links a player's complaint to their calls without PII. Needs approval (touches `client.js`).

## F-14-03 MEDIUM, CONFIRMED observation / cause NOT VERIFIED: Realtime presence limit was hit at ~2 players
Live `realtime_logs` (07.11): `ClientPresenceRateLimitReached` x3 between 14:55 and 15:12 UTC, inside netaudit's test window. Presence `track()` is gated to once per 1.5 s (`lastTrack`, `realtime.js` tick) and on change; the client also re-tracks on every `world` join (`worldOpts.onJoin`) and `presDirty` flips. If the repeated rate-limit reflects a real client loop (e.g. presence changes that flip each second: `mySlow` patch from `layer.js mine()` each second: gear/level/weapon/dress/job `jb`), real players would trigger it too. Action: ask netaudit whether its test caused it; read `realtime_logs` again during a normal session. Do not change presence cadence before then.

## F-14-04 MEDIUM, CONFIRMED: no drift detection between repo migrations and the live database
`list_migrations` (live) = 9 entries from the first two days, repo = 49 files; Roy runs SQL by hand. Parity is by trust. A mismatch (an unapplied migration, or one applied twice) would be found only by a failing feature. Proposal: a read-only SQL "fingerprint" script that lists the existence/signature of the functions each migration creates, run by Roy before/after pasting; and a record of the last pasted file in `private.online_config` ('schema_applied', one row, additive). Needs approval for the config row.

## F-14-05 LOW-MEDIUM, CONFIRMED: no alerting, dashboards or runbooks; the owner is the alert channel
No documented thresholds, severity levels, on-call or rollback procedure beyond the release notes. Mail alerts exist only for anti-cheat flags. Proposal (docs only): a one-page runbook in `Documentation/` (who does what at 3 severities, where the logs are, how to read `realtime_logs`, how to pause a release), using the manual Dashboard steps in TEST_MATRIX T-14-03.

## F-14-06 LOW, CONFIRMED: metrics are collected on the client and thrown away
`authority.js` `stats`, `realtime.js` counters, F3 numbers exist only in memory. For the current beta that is fine; before any player-growth push they should be sampled to the bug report or a small opt-in telemetry RPC (rate-limited, anonymous), as in the module's design rules. Netaudit's `netdiag.js` may provide this; wait for its merge.

## F-14-07 INFO, CONFIRMED: platform security advisor items (not this module's scope, recorded)
`get_advisors` security (07.11): leaked-password protection OFF (WARN); 17 anon-callable SECURITY DEFINER functions (forum_*, leaderboard_top, legal_info, login_email, submit_bug_report, username_status: the public forum/login ones, presumably intended and self-checking); 123 authenticated-callable (the whole game API, expected); RLS-enabled-no-policy on 68 tables (INFO: intended deny-all, e.g. `companion.afk`). Hand to module 08.
