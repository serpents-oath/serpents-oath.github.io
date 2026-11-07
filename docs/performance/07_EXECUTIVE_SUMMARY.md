# 07 — Executive summary: SerpentsOath ONLINE performance audit (07.11.2026)

Branch `netaudit`. Everything below is measured on the audit machine against local stand-ins, read from the live project
read-only, or marked N/A. **No load was put on the live project; nothing on the server was changed.**

## CURRENT PERFORMANCE

| Metric | Value | Source |
|---|---|---|
| Average ping | **N/A from here.** The audit container cannot reach `supabase.co` (proxy 403) and no repo test uses a real test account. **The game now shows it**: `ping N ms` next to the FPS, in F3 and in the `SO perf:` line | 02 §6 |
| P95 ping | **N/A** (same). Shown as `ping N ms (p95 M)` | — |
| Average FPS / P95 frame time | **N/A for players' hardware.** Headless Chromium on a software renderer at load 55 gives no representative frame time. Per received position the client spends 0.4–1.5 ms (≈ 5 % of a frame at 25 players moving) | 03 §1, §2.1 |
| Server tick | **N/A: there is no game server.** Monsters are simulated by one player's page; positions are relayed, not simulated | 01 §1 |
| Active players tested | 1 real page + 0 / 1 / 5 / 10 / 25 / 50 synthetic players in one zone; 2 real pages under 0–200 ms RTT, jitter, loss. Live project on 07.11: 2 real players (read-only logs) | 03 |
| Messages per second | A page **receives 4.6 / 21.6 / 43.8 / 97 / 150 msg/s** from 1 / 5 / 10 / 25 / 50 players. The **project (what Supabase counts)**: 4.6 / 113 / 432 / 2 586 / 7 704 msg/s out. **Free-plan cap: 100** | 03 §2.3 |
| Database operations per second | Live: ~0.25 REST calls/s per playing client (≈ 0.5/s with 2 players), 80–130 ms each. Local Postgres cost at 20 players: ~30 ms of DB time per second | 02 §3 |
| What a player sees of another | **320–390 ms in the past**, 2 m position error at a run, at 0–200 ms RTT; jitter 20–50 ms and 1 % loss change nothing; 3 % loss: p95 1 s | 03 §3 |

## TOP 5 BOTTLENECKS

1. **The Free plan's 100 messages/second cap** is passed by **six players moving in one zone** (CONFIRMED by arithmetic and stand-in counts; real over-cap behaviour taken from the docs, never provoked live).
2. **The presence cap (20/s) was hit three times on 07.11 with just two players** (CONFIRMED event, cause NOT VERIFIED).
3. **Other players are drawn ~350 ms in the past by design** (5 Hz sends + 260 ms smoothing); the network itself adds only half the RTT (CONFIRMED).
4. **Monster copies lag 0.3–1.1 s** depending on distance and activity; one player's PC runs each monster (LIKELY).
5. **REST chatter** every ~4 s per player (progress every 10 s, saves, social poll); harmless to the frame, small on the DB (CONFIRMED; not a bottleneck below ~100 players).

## RECOMMENDED ACTION

* **Done (Plan A):** PING in the HUD; diagnostics (F4 overlay, `rt.diag`, scripts); position rate falls with the crowd (6 players: 150 → 70 msg/s).
* **Needs your decision:** (1) upgrade Supabase to **Pro** before any session of more than 5 players (Plan B1: 500 msg/s, presence 50/s); (2) whether `report_progress` may go from every 10 s to every 60 s; (3) after a week of real pings, whether to shorten the 260 ms smoothing.
* **Do not build** a game server yet.

## CAN SUPABASE REMAIN?

**Yes, for the beta.** Database and REST are comfortably within limits. The Realtime cap is the limit: Free ≈ 5 players moving together, Pro ≈ 10 at full rate (more with A1), beyond that Realtime is the wrong tool (positions are relayed n² instead of broadcast once per tick).

## DO WE NEED A SEPARATE GAME SERVER?

**Not now.** Only if regular sessions exceed ~10 players in one place or fights need sub-300 ms accuracy (Plan C, 05): about €5–20/month of hosting (estimate) but months of work.

## EXPECTED IMPROVEMENTS

| Change | Measured | Projected |
|---|---|---|
| A1 position rate (8 others near) | page sends 3.9–4.1/s → 1.75–1.84/s (`tests/online_rate.mjs`, same code with `RT.budget = Infinity` vs 70) | zone of 6: 150 → 70 msg/s; of 8: 280 → 112 msg/s; the viewer sees it ~30 ms later and 0.2–0.4 m rougher (03 §3.1) |
| A0 PING / diagnostics | ping shown (stand-in: tracks the simulated RTT within box noise); overlay off by default | lets the real numbers be collected |
| B1 Pro plan | — | cap 100 → 500 msg/s, presence 20 → 50/s (Supabase docs) |

## COST

Plan A: $0. Plan B1: Pro plan (list price about $25/month at the time of writing — check before buying). Plan C: hosting estimate above, plus development time.
