# Executive summary — performance pass perfmd166 (PERF_MASTER.md)

**What was measured, where.** Headless Chromium with SwiftShader (software GL, no graphics card) on 4 shared CPU cores,
at 640x360. What transfers to Roy's PC: main-thread CPU per frame, draw calls, objects, allocations and leaks.
**GPU time, the 4K / MSAA / post-pass cost and shader-compile stalls are NOT MEASURED.** They are the most likely cause
of his 15-20 FPS at 4K, and only his own run of the new benchmark can confirm it.

**For Roy: one action.** In the game, press **Ctrl+Shift+F9** (in a master village, then in a fight), wait about 2
minutes, press Copy and send the text. See `OWNER_BENCHMARK.md`. It changes nothing: everything is put back
afterwards, and a test checks this pixel for pixel.

## Ranked top five

| # | Suspect | Evidence | Confidence |
|---|---|---|---|
| 1 | **4K pixel load of the HIRES path**: 8.29 MP x MSAA 4 + resolve + full-res post with 6 reads per pixel, ~330 MB of view targets | arithmetic (00/01/04); here H50 −19 % and MSAA off −18 % of the frame, but on software GL | high that it is large; **size NOT MEASURED** |
| 2 | **three.js scene walk, draw submission and matrix updates** (5,299 nodes walked every render in Athens; 245-249 view draws) | CPU profiles: ~12 ms submission + 6.5-8 ms matrices per fight frame here. In a fight, effects and particles make about half the draws (394 → 197 when hidden) | measured (CPU) |
| 3 | **Rig batching and animation in fights** | rigbatch pre-hooks 7.8, monsters 5.3, player + animateRig 6 ms/frame here | measured (CPU) |
| 4 | **See-through rebuild every 500 ms** walks the whole scene | 40-60 ms on the frame it runs here: a hitch twice a second | measured (CPU) |
| 5 | **Audio sequencer and allocation/GC** | 6.5 ms/frame (inclusive) audio tick in a fight; 0.8-1.8 MB/frame allocated, GC 2.2 ms | measured (CPU) |

Estimate, not measurement: the main thread here costs 28-42 ms per frame in Athens or a 15-monster fight. On a desktop
CPU that is roughly 8-20 ms, close to the 16.7 ms budget for 60 FPS. Both the CPU (2-5) and the GPU (1) can limit him.
The benchmark's verdict line and its H50 row tell which one does.

## Fixes (kept, behind `?opt166=0`, pixel- and behaviour-identical)

1. **A leak in the master villages**: the training dummy's DPS sign (canvas texture + material) stayed alive after each
   visit. It is now freed with the village. Before the fix the soak showed +1 per visit. After it, the test shows the sign freed on unload; the soak was not re-run.
2. **fitRobes allocation**: the robe pose key is rebuilt only when a rotation changed. Athens allocation went from 1936
   to 1808 KB/frame (−6.6 %). There was **no measurable CPU or FPS change**.

No change was made that alters the picture or the gameplay. The larger CPU items (2-5) need structural work. That work
is listed in 08 with its risks.

## Video ideas

| Idea | Transfers? |
|---|---|
| V1A shadow-update rate | Partly. The shadow is already drawn every 2nd frame. `?shev=N` lets Roy try 3 or 4, but the shadows of moving actors visibly trail. |
| V1B shadow invalidation cache | No. There is no per-pixel light cache, and something moves in the shadow box every frame. |
| V1C duplicate work | Yes, one case: rig matrices are computed twice. The saving is small (≤1 ms), and it was not done because of the risk. |
| V1D texture/atlas memory | Measured: 22 MB of textures, 13.5 MB of it empty. At 4K the view targets (~330 MB) dwarf this. Memory only. |
| V2A lower render scale | Promising for 4K. `?rscale` exists; Roy's H50 row decides. It changes the look, so it is Roy's call. |
| V2B pixel-grid camera snap | Works where a view pixel is bigger than a device pixel: shimmer dropped from 47 % to 4 % of pixels. On the default HIRES path it does nothing. Off by default. |
| V2C rotation | Not applicable. The camera does not rotate in play. |

Details: 00 inventory · 01 environment/baseline · 02 isolation CSV · 03 profiles · 04 lighting · 05 pixel/camera · 06
fixes · 07 regressions · 08 next actions and open questions.
