# 13 Reconnect and Resilience: FINDINGS

CONFIRMED = read in source/DB; none of these was provoked in a running game. Fix proposals need Roy's approval.

## What is fine
- INFO: the realtime layer heals itself in several independent ways (library backoff, `heal()` every 3 s, hidden-tab timer, retry loop in `layer.js`), and a failed REST call never freezes the game loop (fire-and-forget promises, netaudit 01 sec.4).
- INFO: progress reports are absolute state; a lost report costs nothing but delay.
- INFO: the dungeon reconnect path is designed in (re-entrant `dungeon_enter`, idempotent `dungeon_claim`/`dungeon_ack`, idle sweep), covered by 74/75 local checks (module 03 TEST_MATRIX).
- INFO: the launcher's install journal makes update interruptions recoverable (module 15).
- INFO: campaign never opens a socket (`realtime.js:connect` returns false unless online; `layer.js` header). Offline Campaign is untouched by everything here.

## F-13-01 HIGH, CONFIRMED in code, probability LIKELY on bad networks: an ambiguous world save permanently stops saving
`play.js:112` (inside `send`, l.109) sends `save_character_world(p_rev: rev)` and only advances `rev` from the response. If the request is committed by the server (rev becomes `cur+1`, `20261026120000_phase_b.sql:~437`) but the response is lost (client timeout 15 s `client.js:49`, Wi-Fi drop, laptop sleep), the page keeps the old rev. The next save fails with `STALE_REV`, `play.js:114` sets `stale = true`, shows "this character was played in another window" and from then on `save()`/`send()` return immediately (`play.js:110,120`): no more world saves, and the final save when leaving is skipped as well. The player keeps playing; items, quests, position since that moment are lost when the page closes. Level/EXP/drachma still flow through `report_progress` (separate path) so they survive.
`stats.js:75` already handles the same situation correctly (on `STALE_REV` it re-reads the row and tries once more); `play.js` does not.
Smallest safe fix (proposal, needs approval): on `STALE_REV`, read `characters?select=rev,world,updated_at` once; if the stored world's save time/ digest equals the one just sent (or the stored rev equals our expected `rev+1`), adopt the stored rev and retry; only if it differs, treat as a real second window. Risk: low (client-only), but it touches the save path, so it needs regression tests and Roy's go.

## F-13-02 MEDIUM, CONFIRMED: second device or window is not told it was displaced
See module 01 F-01-05. After a second `rt_hello` the first session's messages are rejected by everyone; it receives nothing. Only its next world save fails with `STALE_REV` (up to 15 s later; then F-13-01's latch makes all later saves skip). The player on the first device sees monsters and others normally but nobody sees them. Proposal: when `STALE_REV` is real (rev differs and world differs), also `rt.disconnect()` and show a clear "this character is now in use elsewhere" screen instead of silent play. Needs approval (UX + gameplay).

## F-13-03 MEDIUM, CONFIRMED: no browser online/offline or sleep awareness; recovery is purely timer-based
No `online`/`offline`/`visibilitychange` handler for REST (only the realtime layer has `onVis`). After a laptop sleep or a Wi-Fi return, saves wait for the next autosave tick; the websocket recovers within `heal` (3-15 s) plus library backoff (<=5 s). Acceptable. Improvement: on `online` event call `heal()` and `onlineProgress.report({now:true})`. Low risk, optional.

## F-13-04 LOW-MEDIUM, CONFIRMED: `up()` backoff is linear and un-jittered; no player-visible state beyond one toast
`retryT = setTimeout(up, Math.min(60000, 5000 * tries))` (`layer.js:76`). Fine for the current population; with hundreds of players a server restart would produce synchronised retries. The only message is one toast at the first failure and one chat line when back; there is no persistent "reconnecting" indicator (netaudit adds a ping display; unrelated). Proposal: add 0-50% jitter; a small HUD badge while `rt.status !== 'on'`. Cosmetic/low risk.

## F-13-05 LOW, CONFIRMED: session refresh failure signs the player out silently while the socket stays up
`client.js:120-123`: a refresh error with `SESSION_EXPIRED`/400/401 calls `keep(null)`. `realtime.js:493` logs token errors only (`log('token', ...)`) and keeps the socket. REST calls then fail as `SESSION_EXPIRED`, saves warn in the console only (`play.js:116`). Whether the player is told is NOT VERIFIED. Proposal: surface "session expired, please sign in again" once and flush a final save attempt first. Needs UX decision.

## F-13-06 LOW, CONFIRMED: reward eligibility needs a heartbeat inside `grace_s` (120 s)
A member disconnected from a dungeon boss kill for more than 120 s loses eligibility (`dungeon_hit` sets `eligible` only for `last_beat > now() - grace_s`). By design (anti-leech); not a bug. Document for support.

## F-13-07 INFO: multiple-device policy is "last one wins" for realtime and "optimistic lock" for the save
This is a defensible policy and the data is protected (`rev`). The clean fix is the one in F-13-02.

## Hazards checked and found OK
- Ghost players: removed by presence leave (socket close) or staleness (75 s position / 150 s presence). Not instantaneous but bounded.
- Duplicate money/items on disconnect: bank/trade/dungeon operations are single server transactions; the client never applies a result before the server's answer (not re-verified function by function: NOT VERIFIED for `bank_*`/`trade_*` bodies; covered by module 07's scope).
- Zone membership transfer on reconnect: membership is client-declared per message, so there is nothing to transfer; a new `rt_hello` plus `track()` re-announces zone (`worldOpts.onJoin`).
