# 05 World streaming, rendering, assets - FINDINGS

Classification: EXISTS / PARTIAL / PLANNED / UNKNOWN; CONFIRMED / LIKELY / NOT VERIFIED / BLOCKED. Nothing was changed. No profile was run (see TEST_MATRIX). docs/perf3 findings: no perf3 document existed in this worktree at audit time (a14f652); CPU profiling is perf3's job and is not duplicated here.

| ID | Sev | Finding | Status | Evidence |
|---|---|---|---|---|
| F05-01 | INFO | Streaming core is sound: nearest-first load, 6 ms build budget, worker-prepared ring, hysteresis `keepR = loadR + 58`, dispose on unload, frozen matrices, compileAsync warm-up before first show. No change recommended. | CONFIRMED (code reading) | `chunks.js:1891-1929, 1627-1630`; `chunkpool.js`; `main.js:2662-2670` |
| F05-02 | MEDIUM | Roy's F3 shows draws 106-126 but update 5-35 ms and render CPU 6-35 ms with 216-447 mobs and 332-1043 mesh nodes. Draw calls are NOT the bottleneck; the cost most likely scales with scene-graph nodes and per-mob objects (walking rigs, per-mob animation, HP plates, outline hulls). Defer proof to perf3. | LIKELY, NOT VERIFIED | `perfhud.js:9,146` (draws include shadow pass), `rigbatch.js` merges only at draw time |
| F05-03 | MEDIUM | Every monster owns a CanvasTexture HP plate (texture count 919 is dominated by this). It costs uploads, memory and a draw per plate. A shared atlas or lazy creation on first damage would remove most of it. | LIKELY (counted in code; per-mob owner confirmed) | `entities.js` Enemy ctor, dispose at `entities.js:1647`; F04-xx in module 04 |
| F05-04 | LOW | No mesh LOD for terrain or vegetation. Distance is handled only by `drawR`, grass radius and the coarse far land. At 3440x1440 the low-res target is larger so fill cost rises; not measured. | CONFIRMED (absence); effect NOT MEASURED | `chunks.js`, `farland.js` |
| F05-05 | LOW | `geo 3248 / tex 919 / prog 120` are one snapshot. Whether they GROW over a long session (leak) is UNKNOWN. Dispose paths for chunks, particles, HP plates and shadow map exist; no leak found by reading, not proven absent. | UNKNOWN | CURRENT_STATE section 4 |
| F05-06 | LOW | 120 shader programs is high for a stylised scene (each material variant x shadow/outline). Link cost is hidden by compileAsync, but first sight of a new foe type or biome can still hitch on weak GPUs. | NOT VERIFIED | `main.js:224`, `chunks.js:191x` |
| F05-07 | LOW | Chunk build on the main thread still runs for mesh/instance creation (6 ms budget per update). On a loaded 5-35 ms update frame this shares the budget with the game loop and may stretch update spikes while moving fast. | LIKELY | `chunks.js` budgetMs = 6 |
| F05-08 | INFO | Far land fills gaps; no fade-in on chunk show. Popping risk near camera is limited by the 112 m lead. | EXISTS | `farland.js:1-30` |

No finding is urgent. No data-loss, security or crash risk was found in this module.

## Must NOT be changed without Roy
- `loadR/keepR` constants, `CS=64`, `RES=32`, worker protocol (`chunkpool.js MAX_OUT=3`): they tie to the journal replay and the launcher build.
- The low-res render target and look `f` pixel grid (exact 2 css px per game pixel).
- worldvis (`worldVisualUpgrade`) assets: in flight.
