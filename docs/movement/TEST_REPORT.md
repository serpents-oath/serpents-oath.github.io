# Movement V2 — test report (2026-11-08, branch `move45`, headless Chromium, software rendering)

## New
| test | result |
|---|---|
| `tests/movement_v2.mjs` | **36 / 36**: input normalisation, diagonal = straight speed, steady speeds V2 = old = the game's number (run 5.4, sprint 8.91, guard 2.43), same distance at 24...240 fps (pure law 1e-5 m; player 30/60/120/144 fps within 1 cm, V2 and old), brief windows (run 90 % 111 ms, sprint 150, stop 100/120, reversal 162/214), yaw +-PI shortest path, flag off = old movement, roll and knockback identical on/off, no walking speed after a roll, teleport/respawn restart from rest, wall momentum, legs keep stepping while braking, lean bounded and cosmetic, `?mv2=0`, `?movementlab=1`, no page errors |
| `tests/movement_baseline.mjs` | writes `BASELINE.json` (old vs V2), 0 page errors |

## Existing tests run (same sandbox, load average ~11 from other agents)
| test | result |
|---|---|
| dash_all | 27 / 27 |
| multihit | 39 / 39 |
| walkatk | 59 / 59 |
| shift_run | 16 / 16 |
| minimap_north | 10 / 10 |
| sec_takehits | 23 / 23 (hitguard untouched) |
| netaudit_ping | 17 / 17 |
| mastervil_live | 25 / 25 |
| startisle_flow | 44 / 44 (needs `python3 -m http.server`) |
| motion | 26 / 26 |
| r33_physics | 37 / 37 (the wall/post check caught my first wall rule: a slide must keep its speed; fixed) |
| orientation | 36 / 36 after the **test edit** below (before it: 23 / 36 with V2, 29 / 36 on untouched master under the same load) |
| jobs_t1 | sim/sql/cast passes except `rogue skill_005` (252 vs 437) and `trainer 16.2` x4: **identical on the untouched base commit** (not movement) |
| runpose | 3 failures (spear smoothness, a crash/timeout): **identical numbers on the untouched base** (rig-only test) |

`tests/orientation.mjs` edit (test only): it held each key for 900 ms of *wall* time. In a software-rendered headless browser a frame takes ~0.5 s, so that was ~2 game
frames: enough for the old instant start (> 15 cm) but not for V2's 130 ms speed-up (and it was already failing 7/36 on master under load). It now holds for 0.5 s of *game* time
and waits 0.15 s of game time after the reset. It still asserts the same directions and thresholds. Expect a small merge conflict with branch `orient45` there.

## Not tested / limits
- Real-device frame time: the sandbox renders in software (0.2-0.5 s per frame), so BASELINE's `realLoop` frame times say nothing about movement; use the Lab on a real machine. `Player.update` CPU: .3 / .5 ms (p50/p95) old, .3 / .6 ms V2.
- Online under latency/jitter/loss (brief §15): not run; the online position path and remote smoothing are unchanged, V2 only lengthens the "walk/run" word by ~100 ms after a stop.
- Subjective A/B (feel) is for Roy: `?mv2=0` vs `?mv2=1`. Numeric comparison: `previews/move-v2-speed-curves.png`, BASELINE.json.
- Stairs/slopes/jump: r33_physics (37 checks) green; there is no jump in the game. Flight: does not exist.
