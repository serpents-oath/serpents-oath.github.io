# 05 World streaming - TEST MATRIX

Rule: only real measurements are written as results. Everything else is NOT MEASURED with exact steps. At most one Chromium at a time; machine load was 60-75 during this audit.

| # | Test | Status | Result / how to run |
|---|---|---|---|
| S1 | Read-only static review of chunk load/unload/dispose, worker, batching | DONE | See CURRENT_STATE and FINDINGS (code evidence only; this is not a runtime test) |
| S2 | Frame time p50/p95 at 1080p, quality high/medium/low | NOT MEASURED | Load is 60-75, numbers would be meaningless. Steps: idle machine, `?` default URL, F3 on, stand 60 s in a mob-dense online zone, read update/render ms from the F3 panel (or `tests/perfhud.mjs`), repeat per tier. Record p50/p95 not min/max. |
| S3 | 3440x1440 vs 1080p fill-cost | NOT MEASURED | Same as S2 with `--window-size=3440,1440`; compare render ms. |
| S4 | Geo/tex/prog drift over 30 min | NOT MEASURED | In F3 note geo/tex/prog at t=0, 10, 20, 30 min of walking between two far cities; growth that does not plateau = leak. |
| S5 | Memory high-water | NOT MEASURED | Chrome task manager or `performance.memory` (Chromium flag `--enable-precise-memory-info`) at the same checkpoints as S4. |
| S6 | Chunk load time on teleport | NOT MEASURED | Time from teleport to `force` preload complete using the loading screen; run 5 teleports, report median. |
| S7 | Existing scripts `tests/chunk_worker.mjs`, `tests/v31_world.mjs`, `tests/online_mobs_r36.mjs` | NOT RUN | Need a browser/server and an idle machine. Run one at a time. |

PASS results are not claimed anywhere in this module.
