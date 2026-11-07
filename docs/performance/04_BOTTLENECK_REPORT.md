# 04 — Bottleneck report

Ranked by what a player would feel. Each finding is classified as the brief asks: **CONFIRMED** (measured here or read in the
live logs), **LIKELY** (follows from measured parts, the whole not measured), **POSSIBLE** (plausible, no evidence yet),
**NOT VERIFIED** (looked at, could not decide). Evidence is in 01 (code), 02 (live project), 03 (measurements).

## The pipeline a position travels (why "lag" has several causes)

```
 A's hero moves ──► A's next send tick (5 Hz: 0..200 ms wait, ~100 avg) ──► sign (ECDSA) ──► websocket to Frankfurt
   ──► Supabase Realtime: RLS check, fan-out to every other member of the zone ──► websocket to B ──► B verifies (0.4-1.5 ms)
   ──► B's buffer: drawn 260 ms behind "now" (AV.delay), linear between samples, 300 ms extrapolation ──► B's screen
```

Measured end to end (03 §3): B sees A **320–390 ms in the past**, from 0 to 200 ms RTT. The network share is small
(RTT/2); the send interval and the fixed 260 ms buffer are ~350 ms of it.

## Ranked findings

| # | Finding | Class | Effect on the player | Evidence | Status |
|---|---|---|---|---|---|
| 1 | **The Free plan's 100 msg/s project cap is passed by six players moving in one zone.** Fan-out is n(n−1)×5: 2 players 10/s, 6 players 150/s, 11 players 550/s, 26 players 13 000/s (measured on the stand-in: 113 / 432 / 2 586 / 7 704 out/s at 5 / 10 / 25 / 50 senders). Over the cap Supabase drops and disconnects | CONFIRMED (arithmetic + stand-in counts + the documented limit); LIKELY that real behaviour is as documented (never provoked on the live project, by rule) | figures freeze/jump/vanish, then "offline", for everyone in the project | 03 §2.3, 02 §1 | **A1** lowers the cost of a crowd (2.3× at 6 players); only **B1/C** raise the ceiling |
| 2 | **Presence rate limit hit three times on 07.11 with two players** (`ClientPresenceRateLimitReached` 14:55, 15:12, 15:12). Free = 20 presence msg/s. A track fans out to all members of `world`; every (re)join of `world` tracks without the 1.5 s gate | CONFIRMED (event); cause NOT VERIFIED | the other player "going offline" and back; positions dropped | 02 §4 | not changed: the new `diag.reconnects / joins / tracks` + overlay HEALTH will show the cause the next time; B1 raises the limit to 50/s |
| 3 | **A player is seen 320–390 ms late, as designed, a 2 m error at a run.** The network adds RTT/2; the rest is the 5 Hz send interval + 260 ms interpolation delay. Jitter 20–50 ms and 1 % loss do not change it; 3 % loss (TCP stalls) pushes p95 to ~1 s | CONFIRMED | melee against a moving player feels "behind"; hits are judged on each page's own copy | 03 §3 | not changed: shortening `AV.delay` trades smoothness for lag (late positions are already 5–23 % of arrivals in the harness); a decision for Roy after the real pings are known |
| 4 | **Monster copies lag more at range.** A busy monster within 50 m of another player is sent ~5×/s (copy ~300 ms behind); a busy one 50–150 m away 3×/s (~430 ms); a still one 1×/s (1.1 s, the clamp). The runner is whichever page has the lowest character id, so a slow PC paces everyone's monsters | LIKELY (rates read in code `AUTH`, measured at 5×/s only); runner-PC dependence POSSIBLE | monsters "teleport" at range; a hit may be judged against a monster that is 0.3–1 s in the past | 01 §5, 03 §3 | not changed (a rate/jitter trade with the project cap in finding 1); Plan C removes the runner |
| 5 | **REST chatter: ~0.25 calls/s per playing client** (`report_progress` every ~10 s, saves 15–30 s, `social_state` 20 s, `staff_role` 60 s), each 80–130 ms to Frankfurt, 17.6 KB record per save | CONFIRMED (edge logs, local DB cost 4–16 ms) | none on the frame path; DB is not the bottleneck below ~100 players (LIKELY) | 02 §3 | not changed: `report_progress` 10 s → 60 s changes what a crash loses (EXP): asked in 05 |

## Smaller findings

| Finding | Class | Note |
|---|---|---|
| Handling a position costs 0.4–1.5 ms of main thread (ECDSA verify resolves on the main thread + apply); 25 players moving ≈ 100 msg/s ≈ 5 % of a 60 FPS frame budget | CONFIRMED (03 §2.1; page loop starved on this box, per-message timing is not) | acceptable; becomes visible at ~100 players in view |
| Sending is frame-driven: at 20 FPS positions go out at ≤ 20/s, and a stalled tab sends beats only | CONFIRMED (code) | low FPS also makes the *others* see you late |
| Hero distance to others uses presence zones, so `someoneNear` is true for everyone in the 4 neighbouring cells | CONFIRMED (code) | the cost model in finding 1 counts them all; real crowds are smaller |
| Realtime tenant sleeps when idle; the first connect after idle takes ~0.3–1 s longer (partition creation) | CONFIRMED (logs) | cold-start only |
| `leaderboard_top` 0.8–1.2 s | CONFIRMED | one call on opening the board; out of scope |
| No memory growth with 50 remote players over 15 s steps (heap 199 → 263–313 MB, flat between steps) | CONFIRMED (short run) | a long soak (hours) was not run: unexecuted |
| Duplicates, out-of-order, sequence gaps | CONFIRMED none on the stand-in (0–1 per run) | real network not measured |
| Real round trip to Frankfurt from a player's PC | **N/A** — outbound proxy blocks `supabase.co`; no test-account test exists in the repo | the new ping chip gives it from any player's screen |

## What the lag is NOT (checked and excluded)

* **Not the database.** No advisor warnings; hot RPCs 4–16 ms of DB time; 0.25 calls/s/player; none on the frame path (02).
* **Not packet ordering or loss handling.** Zero reordering/duplication on an ordered socket; jitter/1 % loss move nothing.
* **Not a leak or per-frame cost of the online layer** at 5–50 remote players beyond ~0.5–1.5 ms per received message.
* **Not signature checking** as such (fast), but it is the largest per-message client cost.
