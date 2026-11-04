---
name: performance-audit
description: Measure and classify Serpent's Oath frame-time bottlenecks (CPU main thread, render submission, GPU, memory/GC, hitches) with the project's own probes, then propose or verify fixes with before/after numbers. Use for FPS complaints, stutter, "too heavy", crowd/city cost, or before/after a perf change.
argument-hint: "[scene: athens|road|forest|elaia|online] [question]"
---

# Performance audit: $ARGUMENTS

Measure, don't guess. Change one thing, then measure the same scenario again.

## Known baseline (verify again; do not assume)
The game is **CPU-bound on main-thread render submission**. The client's F3 in town showed about 10 to 13 ms of render CPU against 6 to 8 ms of GPU. More GPU load does not help. Fewer draw calls, programs and state changes, and less JS per frame, do. The client's GPU brief is `/mnt/project-files/serpents-oath/gpu-brief.md`. Do not make WebGPU the only renderer.

## Tools (all headless Chromium; set `PORT` to a free port)
| Tool | What it answers |
|---|---|
| F3 overlay `js/perfhud.js` | Player-side: FPS, 1% low, refresh rate, frame cap, CPU update/render, GPU ms, the verdict (display / cap / CPU / GPU / submit), draw calls, triangles, programs. Test: `tests/perfhud.mjs` |
| `PORT=9241 node tools/perf.mjs [athens road forest elaia online]` | Per-scene draw calls, triangles (main and shadow pass), meshes, shadow casters, update and render CPU, the heaviest geometries. `ABATLAS=1` compares the rigbatch atlas on and off |
| `PORT=9792 node tools/frameprof.mjs athens [secs]` | A walk: median and p90 JS per frame, hitches over 50 ms, long tasks, and the CPU profile split into logic / scene / submit / build / GC |
| `PORT=9391 node tools/cpuprof.mjs road [secs]` | The heaviest functions by self and total time |
| `PORT=9811 node tools/crowdprof.mjs athens [0,20,50,100]` | The cost of other players (`tools/crowd-probe.js`) |
`ROOT=<other checkout>` measures another tree with the same script. Use it to compare before and after (for example a `git worktree` of master). Write outputs to the scratchpad, never to `/mnt/project-files`.

## Steps
1. Choose the scenario and the question. Run the baseline twice: SwiftShader numbers are noisy, so compare ratios and counts (draw calls, programs, triangles) more than absolute milliseconds.
2. Classify: display/cap-limited · CPU logic · CPU submit (draw calls, material/program switches, matrix updates) · GPU (fill, shadows, overdraw) · GC/hitches (allocations in `loop()`, shader compiles, chunk builds).
3. Fix the largest measured cost. Typical levers already in the code: `js/rigbatch.js` (merged rigs, atlas), `js/animlod.js`, `js/viewcull.js`, `js/chunkpool.js` and `js/chunkworker.js` (move build work to the worker), instancing and BatchedMesh. Use the `threejs-performance` skill for API details, remembering that the project is on r180.
4. Re-run the same probe. Check the visuals are unchanged (`/visual-review`).

## Output
A table: scenario · metric · before · after. Then the verdict, what changed, and the limits: SwiftShader is not a real GPU, so real-GPU numbers are still to be confirmed with the client's F3 "Copy" line.
