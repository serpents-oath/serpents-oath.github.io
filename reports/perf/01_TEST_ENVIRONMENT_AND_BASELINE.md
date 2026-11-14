# 01 — Test environment and baseline

## The machine these numbers come from (NOT representative)

| Item | Value |
|---|---|
| Date | 2026-11-14, revision `perfmd166` (master `96bb99f` + the benchmark) |
| Browser | headless Chromium 153 (Playwright), Linux |
| GPU | **none**: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`, software rasterisation on the CPU |
| CPU | 4 cores, **shared with other agents' browsers** (load average 8-9 during every run here) |
| Viewport | 640x360 CSS, dpr 1 → view target 640x360, MSAA 4x (HIRES, quality high), post 640x360, sun shadow map 2048² every 2nd frame |
| Refresh / vsync | unknown (headless) |

Consequences:
- **GPU time, fill rate, MSAA cost, shadow-pass GPU cost and shader-compile stalls are NOT MEASURED here.** (Roy's own run
  below measured his GPU time, and found it small.) The WebGL
  timer query does exist under SwiftShader (the benchmark reports ~600-900 ms "GPU" per 640x360 frame), but that is
  the CPU drawing pixels in the GPU process, not a graphics card. Those numbers are kept in the CSV only to show the
  harness works; they say nothing about Roy's RTX.
- Wall-clock FPS here (1-2 FPS) means nothing. What transfers: main-thread CPU ms per frame (thread CPU time from
  /proc, not wall), draw calls, triangles, allocations, object counts, leak counts, and A/B differences measured
  interleaved on the same machine.
- Noise: with the shared CPU, one scene's main-thread CPU varied 34-42 ms/frame between runs an hour apart (fight15:
  34.1 in perf164's run, 41.6 here). Only interleaved A/B (REP≥3) medians are used for claims.

## Owner's machine: MEASURED by his benchmark run (14.11 18:16, Athens, online)

Source: `/mnt/project-files/serpents-oath/perf-reports/roy_1411_city.txt` (rows in `02_ISOLATION_RESULTS.csv`, scene
`roy_city_online`). **This is the target-hardware evidence. It replaces the guesses from his earlier messages** (an
"RTX 5070", "4K"):

| Item | Value |
|---|---|
| GPU | NVIDIA GeForce RTX 4070 **Laptop**, ANGLE Direct3D11 |
| CPU / RAM | 24 logical cores, 32 GB |
| Browser | Electron 43.7.11 / Chrome 150, launcher 1.7.6, Windows |
| Display | screen 1707x1067 CSS at **dpr 1.5** (Windows 150 %): about 2560x1600 physical, **not 4K**; windowed 1707x996 |
| View target | **2560x1494, MSAA 2** (gfx **medium**), HIRES on, post 2560x1494, sun shadow 2048² every 2nd frame |
| Refresh / vsync | vsync on, refresh not reported by the launcher; the frame median sits at 16.7 ms = **60 Hz** |
| Baseline | frame median **16.7 ms** (p95 19.8, p99 21.3), 59.5 FPS, 1 % low 46.9, no frame > 33 ms |
| Main thread | **CPU 15.2 ms/frame, of which render submit 9.2 ms**, for 133 draws / 403k tris |
| GPU | **5.2 ms** (timer query, main view + post) |

Reading:
- He is **CPU-bound at the 60 Hz cap**. The main thread uses 15.2 of the 16.7 ms, leaving ~1.5 ms of headroom. Any
  busier moment (a fight, a master village, the see-through rebuild, GC) pushes frames to 20+ ms. That matches his
  p95 of 19.8 ms and his 15-20 FPS in fights.
- **The GPU is not the limit**: 5.2 ms. Half resolution (H50) brings the GPU to 2.3 ms, but frame time and CPU stay
  the same. MSAA off (F2), the post pass replaced (F1) and half-size shadow maps (N) do not move the frame either.
  The 4K pixel load ranked first in this pass's draft does not apply to his machine.
- Since vsync holds every frame at 16.7 ms, the frame-time column cannot show gains in his run. The CPU column can.
  The benchmark now also prints a "CPU vs A" column and a SPLIT of the baseline frame.

The SwiftShader numbers below stay useful for proportions (which code costs what) and for A/B tests. They are not his
frame times.

## Baseline scenes (tools/perf158.mjs, BETA ONLINE in-page server, fixed Math.random, 640x360, gfx high, HIRES on)

| Scene | main-thread CPU ms/frame | loop ms (p95) | update / render submit | draws (view+shadow) | tris | alloc KB/frame |
|---|---|---|---|---|---|---|
| fight15 (15 monsters, blows + a skill every .45 s) | 41.6 | 62.2 (100.3) | 26.4 / 35.8 | 333 (249 + 59) | 850k | 787 |
| city (Athens agora, 16:00) | 27.8 | 45.9 (116.8) | 26.0 / 19.9 | 310 (245 + 134) | 797k | 1712 |
| vil_warrior / pq | see perf164 (20.2 / 12.5 ms) — not re-run (CPU budget of the shared machine) | | | | | |

"update" = loop time minus R.render; "render" = R.render (scene walk, matrices, draw submission into SwiftShader's
command buffer). Profiles in 03.

## Owner benchmark run here (headless, proves the harness)

Athens online (HIRES) and the fight15 scene near Elaia online (`hires=0`), results in `02_ISOLATION_RESULTS.csv`
and 03. Campaign runs (B and D included) were done only by the test. Every test ran,
everything was restored (tests/perf166.mjs: the same frame pixel for pixel before and after).
