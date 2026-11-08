# 04 - Test plan and results

Run in the sandbox (headless Chromium, swiftshader), one browser at a time, master = `bd5ee7d`.

## `tests/knockback.mjs` (new): `PORT=<free> node tests/knockback.mjs [unit|live]`
- **unit (52, pure):** `>=` at the threshold (999 / 1000 / 1500 of 1000), three hits of 400, 350 / 1100 / 300 (middle only), 0 / negative / NaN, DOT, killing blow, `knock: 0`,
  boss (9000 on a boss: poise, no displacement; a forced push too), the immunity window and its end, busy, stationary and flying, resistance 0 / 1 / .5 (deterministic), forced push as its own path,
  config bounds (0.4-1.2 m, finite) for every body/rank at L1/30/300, body ordering, threshold follows the level curve, calibration table.
- **live (28, real game, campaign then BETA ONLINE dev start):** 1 under the threshold = no slide; at the threshold = slides 0.8 m away from the blow, sideways drift < .15 m; far over = still <= 1.2 m;
  second hit inside the window does not slide; DOT does not; a killing blow does not; a boss taking 1e8 does not move; **a wall about half a metre behind shortens the slide and never ends inside it**;
  after the slide it is back in `chase`, aggro and cooldown kept, and it winds up an attack again; damage is identical with the switch on and off; an online copy flashes but does not slide;
  every type in the game (campaign 195, online 544) gets a sane config, bosses immune, turrets and flyers never move; `?kb=0` gives the old shove back; no page errors.

## Results (this branch)
| suite | result | note |
|---|---|---|
| knockback | **80 / 80** | unit 52, live 28 |
| hitreact (types, time, online) | 20 / 20 and 7 / 7 | a first run failed 2 cry checks because the knock cry had been tied to the new decision; reverted, the cry is as on master |
| hitfx | 28 / 28 | a first run failed `cubes`: the dust used the cube particles; now `hitFx.scuff` (soft sprites) |
| online_bestiary | 41 / 41 | `kbH` is the only row change |
| mob_rings | 26 / 26 | |
| movement_v2 | 36 / 36 | |
| multihit | 39 / 39 | |
| online_mobs | 62 / 63 | the one failure is the known master failure `scale` |
| worldlife | 42 / 43 live | `2. the scene updaters cost...` fails identically on master (only 5 scene monsters wake in this sandbox, the check needs 8): not ours |
Known master failures not touched and not run: jobs_places (Elaia shelves), mapicons (crowded Elaia), online_bestiary section 5 (passed here). skillvfx not run: nothing it covers was touched.
Caveat: online_mobs, mob_rings, movement_v2, worldlife and online_bestiary ran just before three small edits (soft dust sprite, the cry argument reverted to master's, `knock: 0` on later lines tested alone);
none of those touch what those suites check; hitreact, hitfx, knockback and multihit ran after them.

## Baseline vs prototype
The old rule shoved every hit ~1.3 m; the new one moves only qualifying hits (see 02 for how often). Per hit the cost is one cached `configFor` lookup and one `decide` call (no allocation beyond the
result); dust is capped at 6 bursts per 0.1 s. A 25 / 50-monster load test, packet delay / jitter tests and FPS before / after on matching scenes were **not** run (left out; the online path adds no traffic).

## Visual
`/mnt/project-files/serpents-oath/previews/knockback-slide.png`: a wolf 0.18 s into a slide after a qualifying hit.
