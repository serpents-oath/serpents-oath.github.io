# 13 Reconnect and Resilience: SAFE ROADMAP

Principle: the transport recovers; the weak point is the save protocol. Fix that first, everything else is polish. Nothing is approved or started.

| Batch | Scope | Exact files | Compatibility | Rollback | Acceptance |
|---|---|---|---|---|---|
| B-13-A (recommended first) | Ambiguous-commit recovery in `onlineSession.send`: on `STALE_REV`, read `rev`/`updated_at` of the row once; if it is our own earlier save (our expected `rev+1`, or equal digest) adopt it and retry once, else keep today's latch and add the "used elsewhere" screen of B-13-B | `js/online/play.js` only (+ a new test, e.g. `tests/online_save_recover.mjs`, using `tradedev.js` stand-in) | no server change; old behaviour when the row really changed | revert one file | T-13-03 flips to PASS; existing `online_trade*.mjs`, `online_stats.mjs` pass; manual: unplug network during a save, replug, play on, quit, reload: items kept |
| B-13-B | Clear "this character is now used on another device" screen + `rt.disconnect()` when STALE_REV is real | `js/online/play.js`, `js/online/layer.js`, `js/online/messages.js` (texts he/en/es) | UI only | revert | T-13-04 shows the screen; no silent play |
| B-13-C | `online` event -> `rt.heal()` + immediate progress report; jitter on `layer.js` retry; small "reconnecting" badge while `rt.status !== 'on'` | `js/online/layer.js`, `js/online/realtime.js` (coordinate with `netaudit`'s edits), `js/online/progress.js` | none | revert | T-13-01/02 recovery time not worse |
| B-13-D | Session-expiry notice and a last save attempt | `js/online/client.js`, `js/online/layer.js` | UI only | revert | T-13-06: player told |
| B-13-E | Runbook for support: eligible-window (120 s), STALE_REV meaning, where logs are | docs only (module 14) | n/a | n/a | n/a |

Needs Roy's approval before start: B-13-A, B-13-B (save path and what the player sees), B-13-D.
Must NOT change: absolute-state reporting, `rev` optimistic lock on the server, bank/trade/dungeon atomicity, the Campaign offline path, Hercules/anti-cheat attestation, `KICKED` handling.
Coordination: `netaudit` edits `js/online/realtime.js`; land B-13-C only after its merge.
