# Executive summary — performance pass perfmd166

**Where the numbers come from.** Roy ran the new benchmark (Ctrl+Shift+F9) on his PC on 14.11, at four spots, on MEDIUM
quality. The machine: RTX 4070 Laptop, 24 threads, 2560x1494 drawing buffer, V-Sync at 60 Hz, online. These runs are
the target-hardware evidence. The development machine has no GPU (SwiftShader). It is used for proportions, counts and
interleaved A/B tests.

| Spot (his PC) | Frame | Main-thread CPU | of which render submit | GPU | Draws |
|---|---|---|---|---|---|
| Athens | 16.7 ms (60 Hz cap) | 15.2 | 9.2 | 5.2 | 133 |
| Master village | 16.7 (cap) | 12.4 | 6.4 | 4.9 | 109 |
| Calm monster field | 21.1, rising to 26-28 | 20.0 → 25-26 | 11.7 → 15 | 5.4 | 273 |
| Fight there | 24.8 | 23.0 | 13.6 | 6.3 | 341 |

**Verdict: CPU-bound everywhere; the GPU is not the limit.** Half resolution, MSAA off, post pass off and smaller
shadow maps do not move his frame (they are kept as off-by-default flags only). The target (Roy 14.11) is 160 FPS =
6.2 ms per frame on HIGH. That needs the CPU frame cut about 3-4x, so the remaining work is structural (08).

## Ranked top five (his numbers)

| # | Cost | Evidence | Stream |
|---|---|---|---|
| 1 | **Render submit, 9-15 ms**: three.js walking ~5,000-8,000 scene nodes twice (view + shadow), matrix updates for all of them, and 270-340 draws | his BASE rows; SwiftShader profile: walk 29 %, matrices 24 %, rig hooks 20 %, draws 15 %, shadow 9 % | rendering (this) |
| 2 | **Field animals drawn part by part**: the only rigs never merged, ~36 extra draws each, and their number grows as the spawner fills the field; this explains his CPU rising while he stood still | traced here (`Spawner.tickAnimals`); 8 animals: 391 → 103 draws merged | **fixed** (opt166) |
| 3 | **Non-render floor 8.5-9 ms** (game update with an empty scene drawn: test I) | his I rows | logic167 |
| 4 | **Animation 4-6 ms** (test C, poses held) | his C rows | anim168 |
| 5 | **HUD + shadow pass** 0.6-1.5 and 0.7-2.5 ms | his L and E rows | logic167 / rendering |

## Fixes kept (all behind `?opt166=0`)

1. **Master-village DPS sign leak**: one canvas texture and material per visit, never freed. Now freed with the village.
2. **fitRobes allocation**: −128 KB/frame in Athens (−6.6 %). CPU did not change measurably.
3. **Field animals merged and culled**: 8 animals in view went from 391 to 103 draws (test). The field A/B here (animals
   off-screen, interleaved, REP 3) gave 17.5 vs 19.2 ms CPU. The herd A/B (animals in view) is in 06. The picture
   matches the rig batch's standard for every other rig: a handful of edge pixels round differently, fewer than the
   hero's own merge.

## The benchmark (for his next run)

Ctrl+Shift+F9 now also prints:
- QUALITY on the first line.
- SPLIT: main-loop phases, and render split into rig hooks / three matrices / shadow pass / walk + draws + post.
- DRAWS by owner, view and shadow.
- NODES walked.
- A "CPU vs A" column.
- The screen refresh rate.

The next run should be on HIGH (`OWNER_BENCHMARK.md`).

## Why he sees 60, not 120+

V-Sync is on (the launcher's default) and his game window ran at 60 Hz. Above 60 FPS needs the panel at its real
refresh rate (Windows display settings) or "Unlimited (no V-Sync)" in the game's settings. See 08.

## Video ideas

Most do not transfer to a CPU-bound game:
- **V1A shadow-update rate**: the shadow is already drawn every 2nd frame; drawing it less often would make moving
  shadows lag.
- **V1B shadow invalidation cache**: not applicable (no per-pixel light cache here).
- **V1C duplicate work**: one real case, rig matrices; plan item 4.
- **V1D atlas memory**: memory only, no frame-time effect.
- **V2A render scale**: of no value on his GPU.
- **V2B pixel snap**: only applies on the low tier.
- **V2C rotation**: not applicable.

Details: 00 inventory (and what each quality tier changes) · 01 environment · 02 isolation CSV (his four runs and
the ones here) · 03 frame budget · 04 lighting · 05 pixel/camera · 06 fixes · 08 plan.
