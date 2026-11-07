# 04 Monster AI - TEST MATRIX

Result column: PASS / FAIL / NOT RUN / BLOCKED, only for things actually executed. "Proposed" tests are NOT in the repo and would need approval.

## A. Executed in this audit
| # | Check | Command | Result | Note |
|---|---|---|---|---|
| A1 | Level rules (player vs monster, weapon adequacy, night, leader rate) | `node tests/monsters/mlevels.mjs` | PASS ("ALL OK"; leader rate 0.450 at base 20, n 3) | pure node |
| A2 | Online area levels vs shop towns, start ramp, islands | `node tests/pacing_sim.mjs` section 7 | 1 FAIL, rest ok | the failing check is stale (starting island samples), see FINDINGS F04-09; shop-band checks for korinthos..rhodos all `ok`; levels 1-5 round the start `ok` max 5 |
| A3 | Inventory counts (monsters, rows, bands, boss caves, aggression profile mix) | throwaway node scripts importing `js/*.js` with DOM stubs (kept in /tmp, deleted) | n/a (data extraction) | numbers in CURRENT_STATE |
| A4 | Boss-cave level vs place anchor | same | n/a | FINDINGS F04-08 |

## B. Existing tests NOT run (need browser pairs, db or minutes of load at machine load ~60); header says what each proves
| Test | What it proves | Result |
|---|---|---|
| `tests/online_mobs.mjs`, `tests/online_mobs_r36.mjs` (sections quest sync anger density; frame time at cap) | spots, anger, density x2, frame time with WILD_CAP full | NOT RUN (two Chromium pages; rule: one Chromium at a time and the box is at load ~60) |
| `tests/online_authority.mjs` | runner election, copies, takeover | NOT RUN |
| `tests/online_bestiary.mjs`, `tests/online_bosscaves.mjs`, `tests/online_caves.mjs`, `tests/startisle_spawns.mjs`, `tests/mob_marks.mjs` | table validity, caves, island spawns | NOT RUN |
| `tests/cave_cycles_sql.mjs`, `tests/dungeons*_sql.mjs` | cave kill persistence | NOT RUN (local Postgres) |

## C. Proposed (not implemented) - exact steps to obtain the missing baselines
| # | What to measure | Steps | Pass criterion |
|---|---|---|---|
| C1 | Composition of `g.enemies` at 200+ mobs | Run the game online-dev (`?mode=online&play=1&perf`), press F3, and in the console evaluate `__g.enemies.reduce((o,e)=>{const k=(e.dead?'dead':e._netSpawned?'copy':e.spot?'spot':e.wild?'wild':e.story?'story':'other'); o[k]=(o[k]||0)+1; return o},{})` where Roy sees 447 | Counts per class; record next to F3 line |
| C2 | Per-mob update cost | In the same page: time `for (e of __g.enemies) e.update(0.016)` 200 iterations with 100 / 300 / 500 mobs spawned via `__g.spawnEnemy`, `performance.now()`; compare with `?nocull`. perf3 owns the profile; reuse its numbers when its doc lands | ms per mob, linear fit |
| C3 | 1 / 5 / 25 players sharing an aggro area | `tests/online_authority.mjs` pattern with N synthetic pages (only after netaudit's load rig exists) | single runner per monster; no duplicate kill reward |
| C4 | Stuck monster detector (read-only) | Record each chasing mob's position every 2 s for 60 s in a dense-prop zone; flag mobs that stay in `chase` with displacement < 0.5 m for 10 s | zero flagged, or list of coordinates |
| C5 | Leash reset exploit | Scripted: aggro a mob, walk beyond `leash`, return, measure its HP | documents the 25%/s regen; no change |
| C6 | Boss reset across a zone border | `tests/online_bosscaves.mjs` extended | boss returns home and heals, no double loot |
| C7 | Mass spawn safety | Spawn 100 / 500 / 1000 in an isolated headless page with `godmode`; record frame time, never on live | frame time table |
| C8 | Fix the stale pacing_sim check | change the island test to skip `onIsle` samples | test green; test-only change |
