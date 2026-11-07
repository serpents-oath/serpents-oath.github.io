# 13 Reconnect and Resilience: CURRENT STATE

Audit B, 07.11.2026, branch `audit-b` (master `a14f652`). READ-ONLY. In flight, not audited: `netaudit` (it modifies `js/online/realtime.js`, uncommitted), `launcherupd`.
No fault injection was done (not on live production; the stand-in harness needs Chromium, see TEST_MATRIX). Everything is from code and live read-only facts.

## 1. Layers that can fail and who recovers them

| Layer | Recovery owner | Policy (evidence) |
|---|---|---|
| WebSocket to Realtime | supabase-js (vendored `js/vendor/supabase-js-2.117.3.mjs`) | built-in reconnect delays 10, 50, 100, 150, 200, 250, 500, 1000, 2000 ms then 5000 ms (no jitter); heartbeat 25 s (`realtime.js:~470` `heartbeatIntervalMs`), join timeout 30 s |
| Channels not rejoined by the library | `heal()` every 3 s | a channel not joined for 15 s is left and re-made; a socket down for 15 s gets `socket.connect()` (`realtime.js:406-423`, `RT.heal=3000`, `RT.rejoin=15000`) |
| Whole online layer (join failed: sign-in, `rt_hello`, world join) | `layer.js up()` | retry after `min(60 s, 5 s * tries)` (linear, no jitter, `layer.js:76`); `KICKED` retried every 5 min quietly; `CHARACTER_IN_COMPANION` every 60 s; `SIGNED_OUT/NOT_CONFIGURED/NO_CHARACTER/NO_CRYPTO` not retried (`layer.js:67-75`); player sees a toast on the first failure and a chat line when back |
| Left the world (title, sanctuary) 3 s | `layer.js` interval | disconnects (`parked`), reconnects when back in play (`layer.js:104-109`); `pagehide` -> `rt.disconnect()` (`layer.js:134`) |
| Auth token | `client.js` `token()` refreshes 60 s before expiry; `realtime.js:493` re-sends token to the socket every 4 min | on refresh failure the stored session is cleared (`keep(null)`, `client.js:120-123`) |
| REST call fails (timeout 15 s / network) | **nobody retries**; caller logs and continues | `client.js:49,76-80`; `authed()` retries once only on an expired token (`client.js:133-138`) |
| Saves | `play.js onlineSession` | state-based full world; min gap 15 s; `STALE_REV` latches `stale=true` and stops all further saves (`play.js:112-115`); `pagehide` keepalive save (`play.js:137`) |
| EXP / level / purse | `progress.js` | absolute state every >=10 s with saves and every 60 s; a failure is logged and the next report carries newer numbers (`progress.js` send(), catch) |
| Shared monsters | `authority.js` | the runner dropping out (leave, hidden tab `ma`, silence `AUTH.quiet` 2.6 s up to 8 s) hands the monster to the next-lowest id from the last heard state |
| Dungeon | `dungeon_enter` is re-entrant ("back in after a dropped connection", migration l.15, `left_at = null` l.241); reward eligibility needs a heartbeat within `grace_s` 120 s; idle sweep `idle_fail_s` 1800 s | `20261124120000_party_dungeons.sql` |
| Launcher itself | `LaunchCoordinator` returns to AUTHENTICATED on any failure; a game window crash is reported (`launcher/app/main.js:345 render-process-gone`, `:351 did-fail-load`) | no auto-relaunch |

## 2. State: transient vs persisted

| State | Lives | Lost on a drop? |
|---|---|---|
| Position, animation, hp as seen by others | session memory + 12 s grace in others' pages (`posKeep`), 75 s stale (`RT.stale`) | yes, rebuilt from the next beat |
| Presence (who is online) | Realtime presence, signed, renewed each 60 s, believed 150 s | removed by Phoenix when the socket closes |
| Session key | `private.rt_keys` (DB), per character, new per `rt_hello` | replaced at next connect |
| Character world (items, quests, position) | `characters.world`, `rev` | up to ~15 s of play since the last save, plus any save refused as STALE |
| Level, EXP, purse | `characters` row via `report_progress` | up to ~10-60 s |
| Bank, trade, dungeon bookkeeping | Postgres, inside single `SECURITY DEFINER` calls | atomic per call |
| Monster state | runner page's memory; copies elsewhere | monster handed over on runner loss |
| Unsent chat | none queued | lost |
| Bug reports | queued in localStorage up to 20 for 30 days (`js/online/bugreport.js`) | kept |

## 3. Session facts (the module asks for them)

- Server session TTL: Supabase Auth JWT (default 3600 s; not read from the dashboard here: UNKNOWN exact setting). Refresh token rotation is respected (the launcher keeps the newest, `client.js:14`).
- Realtime key TTL: `rt_who` returns keys registered in the last 1 day (`20261027140000_phase_h_realtime.sql:146`); `rt_hello` writes `rt_keys.at` and `rt_active` only at connect.
- Heartbeat/backoff/retry: see table 1. There is **no** `online`/`offline` browser event handling (grep: none in `js/online/`); recovery is timer-driven.
- Multiple-device login: allowed; last `rt_hello` wins for chat identity and signing key; world saves protected by `p_rev` (`STALE_REV`); the Companion app is a separate lease (`CHARACTER_IN_COMPANION`, `20261119120000_bank_companion.sql:47`).
- Zone ownership cleanup: no server-side zone membership exists; a ghost is removed by presence leave or by staleness (75 s / 150 s).
- Anti-cheat compatibility: `rt_hello` answers `KICKED` for banned accounts (`20261110160000_anticheat_ban_policy.sql`); the client treats it as "retry every 5 min". Reconnect does not call `hercules_attest` again (the launcher attests at launch).

## 4. Idempotency of the operations a retry could repeat

| Operation | Retried automatically? | Safe to repeat? |
|---|---|---|
| position / presence / act | continuous | yes (`q`, `n`) |
| `report_progress` | next cycle | yes (absolute state) |
| `save_character_world` | next cycle with the same rev | **not after an ambiguous commit** (F-13-01) |
| `dungeon_hit` | re-added on error | additive but bucket-bounded (module 03 F-03-04) |
| `dungeon_claim` / `dungeon_ack` | caller | yes (idempotent) |
| bank / trade / purchase RPCs | **not retried** | n/a; each is one atomic SQL call (not re-verified per function here) |
| chat | not retried | n/a |

## 5. Unknowns
- NOT MEASURED: recovery time after 2/8/30/120 s outage, lost actions, phantom players, user-visible errors (see TEST_MATRIX; needs the stand-in harness or a staged session).
- NOT VERIFIED: UI behaviour when the session expires mid-play (the stored session is cleared; whether the game shows its own sign-in prompt or keeps playing silently was not exercised).
- NOT VERIFIED: trade freeze (`play.js` `held`) release if the confirm response is lost.
