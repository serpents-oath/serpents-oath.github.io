# 03 — Load and latency test results (07.11.2026, local harnesses only)

Every number here was measured on this machine with the scripts in `tests/perf/` against the local Realtime stand-in
(`tests/perf/rt_stub.mjs`). **The live project was never used for load**; what the live project did on 07.11 with two
real players is in `02_SUPABASE_AUDIT.md` §3–4. Raw JSON of each run is quoted by file name; the scripts reproduce them.

## 1. Read this first: what the box did to the numbers

The audit ran on a shared container with a **load average of 38–73** (other sessions' Chromium instances) and no
GPU: Chromium renders through SwiftShader, so every drawn frame costs hundreds of ms. The harnesses therefore stub the
draw (`R.render = () => {}`) and drive the game loop with a 16 ms timer, and still the game loop came round only
**2–4 times a second** (the process was starved; `frames` in the JSON). Consequences:

* **Reliable**: message counts, bytes, rates, fan-out, record sizes, ms-per-message (measured inside the handler with
  `performance.now()`), sync counters (dup / out-of-order / gap), heap. These do not depend on how fast the loop runs.
* **Not reliable, reported but not used for conclusions**: loop ms, online-layer ms per frame, the "ping" through the
  stub (it includes the page's own stalls — the 100–700 ms "pings" to a socket on localhost are the box, not the
  network), and `late` positions (a position is "late" when the page looks at it > 460 ms after it was sent; a page
  that wakes 2–4 times a second makes every position late).
* On a player's PC (60 FPS, a real GPU) the loop numbers will be 10–50× smaller; the counts will be the same.

## 2. Crowd: one real page + N synthetic players in one zone (`tests/perf/netaudit_load.mjs`)

Run: `PORT=9931 N=0,1,5,10,25,50 SECS=15 SCENE=wild node tests/perf/netaudit_load.mjs`, 16:18 UTC, load avg 56–73.
JSON: `scratchpad/na/load_main.json` (session scratch). The page stands still in the wild (zone `w.7.4`, beat every 3 s);
each synthetic player walks and sends real signed `st` positions at 5 Hz plus an act every ~20 s, exactly the bytes
`realtime.js tick()` sends. "project" = everything through the stand-in = what Supabase would count against 100 msg/s.

### 2.1 Receiving side (the real page)

| N | msgs in /s | KB in /s | ms per msg (verify + apply) | players listed / shown | heap MB | dup / ooo / gap |
|---|---|---|---|---|---|---|
| 0 | 0 | 0 | — | 0 / 0 | 199 | 0 / 0 / 0 |
| 1 | 4.6 | 1.4 | 0.67 | 1 / 1 | 218 | 0 / 1 / 1 |
| 5 | 21.6 | 6.4 | 1.55 | 5 / 5 | 265 | 0 / 0 / 0 |
| 10 | 43.8 | 13.0 | 0.57 | 10 / 10 | 269 | 0 / 0 / 0 |
| 25 | 97.1 | 28.8 | 0.42 | 25 / 25 | 313 | 0 / 0 / 0 |
| 50 | 150 | 44.4 | 0.75 | 50 / 50 | 263 | 0 / 0 / 0 |

* A position message is **~300 bytes** on the wire (JSON + base64 signature); 5 Hz × N players = 1.5 KB/s per player.
* Handling one message costs **0.4–1.5 ms** of main thread (ECDSA P-256 verify resolves on the main thread + apply).
  At 25 players that is ~40–100 ms of every second; at 50, ~100 ms/s = 10 % of the frame budget just for positions.
  (The variance is the box; the trend with N is flat, so the cost is per message, as expected.)
* No duplicates, no sequence gaps at any N on a local socket: ordering is fine; the stand-in delivers everything.
* Every synthetic player was listed and shown (presence + positions + key fetch via `rt_who` all worked at 50).
* Heap grows ~2.5 MB per remote player (rig, buffers) and stops; no growth between the 15 s steps → **no leak** seen.

### 2.2 Page-side timings (unreliable here, see §1; given for completeness)

| N | loop ms med / p95 / max | online layer ms med / p95 | loop Hz reached |
|---|---|---|---|
| 0 | 29 / 1126 / 1635 | 0.5 / 29.5 | 2.2 |
| 1 | 198 / 789 / 810 | 8.0 / 179 | 1.5 |
| 5 | 52 / 748 / 941 | 11.8 / 561 | 2.4 |
| 10 | 46 / 434 / 606 | 9.2 / 140 | 4.1 |
| 25 | 157 / 737 / 1089 | 14.9 / 164 | 2.5 |
| 50 | 182 / 979 / 1410 | 28.3 / 198 | 1.7 |

The one usable trend: the online layer's median grows from ~0.5 ms (alone) to ~28 ms (50 players) per loop pass, which
at 2 Hz is 50 messages applied per pass — consistent with the ms-per-message in 2.1, not an extra per-frame cost.

### 2.3 Project-wide message rate (the number that decides the Free plan question) — **CONFIRMED**

| players in the zone (N + me) | msgs in /s | msgs out (fan-out) /s | KB out /s | over the 100 msg/s cap? |
|---|---|---|---|---|
| 2 | 4.6 | 4.6 | 1.7 | no |
| 6 | 23 | **113** | 47 | **yes** |
| 11 | 44 | 432 | 178 | 4× |
| 26 | 105 | 2 586 | 1 065 | 26× |
| 51 | 157 | 7 704 | 3 170 | 77× |

Fan-out is N·(N−1)·rate: with everyone moving at 5 Hz, **six players in one zone already exceed the project's 100
messages a second** (Free plan; the cap is for the whole project, every zone together). Supabase's documented behaviour
over the cap is to drop and then disconnect (`tenant_events`) — on the players' screens: figures freezing and jumping,
then "offline". This is the hard ceiling of the current transport; it cannot be fixed on the client beyond lowering
the rate (Plan A1: with k others near a page sends at min(5, 70 / ((k+1)k)) a second, floor 2: a zone of 6 costs ~70 msg/s instead of 150, 8 players ~112 instead of 280 (`tests/online_rate.mjs` h. measures the rate); beyond ~7 the floor is still over the cap and only Plan B/C help — 05).

### 2.4 Monsters

The synthetic runner (`MONS=8`) was **not run**: the receive side per message is already measured (2.1, an `ms` message of 8 monsters is ~1 KB and costs the same verify + apply), and the two-page latency run (§3) measured a real runner and a real copy. Run `MONS=8 N=5 node tests/perf/netaudit_load.mjs` to add it.

Note on the load runs: the page stood still (beat only), so almost all "in" on the stand-in is the synthetic players'. In these runs the stand-in did not yet decode the page's own *binary* broadcast frames (the real client speaks serializer 2.0.0); that was fixed afterwards in `rt_stub.mjs` (found by the two-page latency harness), and does not change the numbers above, which are about what the page *receives* and what the synthetic senders cost the project.

## 3. Latency: two real pages under a simulated network (`tests/perf/netaudit_latency.mjs`)

Two real game pages (A, B; one Chromium, software GL, draw stubbed, `g.paused` so the loop is cheap and runs at ~60 Hz,
realtime layer + authority + avatars still running) in the same zone, 4 m apart, on the stand-in with a simulated
network (`rt_stub.mjs`: RTT/2 ± jitter/2 each way, per-connection ordered queues; "loss" = a TCP-style stall of one RTT).
A walks a circle at ~7 m/s (5 Hz positions); A also runs a boar (the page that runs a monster is the one that spawned it) that
B shows as a copy. Both pages share this machine's clock and the stand-in's, so their times may be subtracted here (never
across real machines). 12 s per scenario (`SECS=10`), 07.11 17:20 UTC, load average ~55. JSON: `scratchpad/na/latency_base.json`.

"behind" = for each position B draws of A, how long before did A really stand there (nearest point of A's own 50 ms trail,
within 2.5 s), median / p95. "pos error" = metres between where A is and where B draws A at the same instant.

| scenario | player behind med / p95 ms | pos error med / p95 m | monster pos error med / p95 m | late / gap / ooo (B) | ping seen ms |
|---|---|---|---|---|---|
| rtt 0 | 345 / 1686 | 2.2 / 3 | 1.5 / 1.9 | 9 / 0 / 0 | 232 |
| rtt 30 | 320 / 616 | 2 / 3.3 | 2 / 2.6 | 4 / 0 / 0 | 173 |
| rtt 60 | 325 / 550 | 2.1 / 2.6 | 4.9 / 5.8 | 3 / 0 / 0 | 74 |
| rtt 100 | 325 / 713 | 1.6 / 2.6 | 8.2 / 9.2 | 6 / 0 / 0 | 119 |
| rtt 150 | 336 / 840 | 2.1 / 4.8 | 5.6 / 6.6 | 5 / 0 / 0 | 231 |
| rtt 200 | 390 / 873 | 1.6 / 3.3 | 4.1 / 5 | 14 / 0 / 0 | 334 |
| rtt 60 jitter 20 | 318 / 470 | 2.2 / 2.6 | 3.5 / 4.2 | 6 / 0 / 0 | 81 |
| rtt 60 jitter 50 | 313 / 596 | 1.9 / 3.4 | 4 / 4.4 | 4 / 1 / 1 | 120 |
| rtt 60 loss 1% | 312 / 398 | 2.1 / 2.8 | 4.5 / 5.7 | 3 / 0 / 0 | 60 |
| rtt 60 loss 3% | 314 / 1012 | 2.2 / 5.4 | 6.4 / 7.5 | 8 / 0 / 0 | 63 |

**Reading it**

* **B sees another player ~320–390 ms in the past** whatever the network (0–200 ms RTT: 345 → 390). That is the design:
  the sender's 5 Hz interval (up to 200 ms, ~100 ms on average) + the receiver's fixed interpolation delay
  `AV.delay = 260 ms`; the network adds only RTT/2 on top (+45 to +65 ms at 200 ms RTT, within this measurement's ±50 ms
  resolution). At a running speed of ~7 m/s this is a **2 m position error** — one body length — in every scenario.
  So the *network* is not what makes other players feel late; the buffer is (**CONFIRMED**).
* **Jitter 20–50 ms and 1–3 % loss do not move the median** (313–325 ms) and the p95 stays under 1 s except for the 3 % loss case
  (1 012 ms, error p95 5.4 m): a stall of one RTT every ~30 messages leaves a hole the 260 ms buffer cannot cover
  (**CONFIRMED** for the stand-in's TCP-like model; real loss patterns differ — NOT VERIFIED on the real network).
* **Late positions** (older than 460 ms when they arrive, `rt.diag.late`): 3–14 of the ~60 positions B received in 12 s
  (5–23 %, the most at RTT 200); sequence gaps and out-of-order 0–1 in every scenario. The ordered websocket does not
  scramble or lose anything; a late position is one that waited behind a stall and was applied after its moment had passed.
* **Monsters.** The copy is drawn ~300 ms behind its runner when the runner sends busy states at ~5 per second (copy interval
  measured in the page: 180–260 ms, `copyIvMed`, so delay = 1.3 × that, `AUTH.delay`). Position error at equal time
  1–8 m for a monster moving at 5 m/s — consistent with 0.3 s to 1.5 s of lag. The "behind" column for monsters is **not
  usable**: the boar walks a small circle, so "the nearest earlier point" is ambiguous (p95 pinned at the 2.5 s window); the
  best-fit single lag (`fitLag`) is equally unstable for it. The error column and the copy interval are the reliable ones.
  A monster is therefore as far behind as a player (not worse) *when it is busy and a player is within 50 m*; an idle
  or distant (> 50 m) monster sends at 3 Hz / 1 Hz and its copy is drawn up to 1.1 s behind (code, `AUTH` table) — never
  separately measured here (**LIKELY** that this is what a player sees as monsters "teleporting" at range).
* **What the pings in this table are**: `ping` as the page shows it, taken at the end of each scenario: 74 ms at RTT 60,
  119 at 100, 231 at 150, 334 at 200 with a few-second-long outliers from the loaded box. It follows the simulated RTT plus
  the page's own scheduling delay (15–130 ms here); on a real machine the second part is a few ms.

### 3.1 Sender rate (A1)

`HZ=2` makes A send 2 positions a second, as it does with 8 others near after A1. Same harness, 3 scenarios (RTT 0 / 60 / 150),
jitter and loss off (`scratchpad/na/lat_hz5.json`, `lat_hz2_fixed.json`):

| sender | behind (best-fit single lag) | path error at that lag | position error at equal time (med) |
|---|---|---|---|
| 5 Hz | 350 / 350 / 375 ms | 0.3 / 0.3 / 0.5 m | 2.2–2.4 m |
| 2 Hz | 375 / 350 / 425 ms | 0.5 / 0.5 / 0.9 m | 1.5–2.8 m |

At 2 Hz the same fixed 260 ms buffer plus the 300 ms extrapolation shows the other player almost as well: ~30 ms more lag,
a 0.2–0.4 m rougher path, no extra jumps (late/gap/ooo 0–2). I also tried making the viewer's delay follow the sender's pace
(`delay = 1.3 × interval`): the lag doubled (750 ms), the position error at equal time doubled (3–4.5 m) and the path fit
improved by only 0.1 m; **not shipped** (removed again).

## 4. The save record

`__g.onlineRecord()` in page A: **17.6 KB** of JSON (hero 14.3 KB, fog-of-war 2.7 KB, quests/vehicles/flags ~0.3 KB), built
in 2.5–13 ms (box noise; median ~4 ms) plus 0.1 ms to stringify. It is sent as `save_character_world` at most every 15 s
and costs 15.5 ms of Postgres (02 §3). 17.6 KB / 15 s ≈ 1.2 KB/s up per player: the same order as the positions.
Not on the frame path; a 5–13 ms main-thread build every 15 s is below a frame. **No finding.**

## 5. Runs not executed, and why

* N = 100 and 250: the script runs them (`N=100,250`), but the project cap is passed at 6 players and the box cannot
  give honest frame numbers for a page receiving 500–1250 messages a second while starved; the result would be "the page
  falls behind", which §2.1's ms-per-message already predicts (500 msg/s × 0.5 ms = 250 ms of every second).
* Reconnection storm / rate-limit behaviour: the stand-in has no rate limiter and the live tenant must not be
  load-tested. Documented from the live logs instead (02 §4).
* RTT to Frankfurt from a player's machine: N/A from this container (02 §6); the new ping chip measures it in the game.
