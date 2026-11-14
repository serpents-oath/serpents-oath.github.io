# Performance rules: how everything is built from now on

Roy, 14.11: "Don't stop until we get above 160 FPS on my hardware... and write yourself an MD so you remember how to
design things from now on WITH the optimisation, so we don't have to go through all this again."

**Status: first version, written before the target was reached.** The target and the measured facts below come from
Roy's own benchmark runs. The per-part budgets, the 100-draw ceiling and the ten rules are working assumptions (standard
practice for this engine), not yet proven on this game. The file is final only when Roy measures 160 FPS on his PC;
until then every rule that a measurement does not support is corrected or removed, and what actually worked is added
with its numbers.

This file is binding for every change to the game (art, world, monsters, UI, skills, online). Read it before building
anything that runs or draws every frame. If a task cannot meet a budget, stop and say so before merging.

## The target and the measured facts
- Target: **160 FPS on Roy's PC** (Intel Core i7 H-class laptop CPU, RTX 4070 Laptop, 2560x1494 drawing buffer, ONLINE).
  That is **6.2 ms per frame, total**, on ONE main thread. 120 FPS (8.3 ms) is the floor that may never be broken.
- Measured on his PC, build 48 (reports in `/mnt/project-files/serpents-oath/perf-reports/roy_1411_*.txt`):
  the GPU needs ~5 ms even in a fight; the main-thread CPU needs 12-25 ms. **The game is CPU-bound, not GPU-bound.**
  Lowering resolution, shadows, MSAA or effects quality gains nothing. Never "optimise" by lowering visual quality.
- Where the CPU goes in the monster field: ~12 ms sending draws (270-340 draws), ~9 ms game logic that runs even when
  almost nothing is drawn, ~5 ms animation.

## Frame budget (main thread, Roy's PC, any place in the game)
| Part | Budget |
|---|---|
| Rendering (three.js traversal, matrices, draw submission, shadow pass) | 2.5 ms |
| Animation (all rigs) | 1.0 ms |
| Game logic (entities, AI, combat, world, network) | 1.5 ms |
| UI, HUD, minimap, audio, everything else | 0.7 ms |
| Reserve | 0.5 ms |
Counts that keep it possible: **draw calls <= 100** in any view (main pass + shadow pass together), scene nodes walked
per frame <= 2,000, zero allocations per frame in steady state, no frame over 16 ms (no shader compile, texture
upload burst or synchronous readback during play).

## Rules for anything new
1. **Draw calls are the first cost.** A new prop, monster part, outline, marker, decal or effect must not add a draw
   call per instance. Static things are merged per chunk/room into one mesh per material; repeated things use
   InstancedMesh; monsters and people go through the rig batch (one draw per rig kind, not per part). Count draws
   before and after (`tools/perf158.mjs`, F3 readout) and put both numbers in the ledger entry.
2. **Nothing static stays in the per-frame graph.** Static geometry: `matrixAutoUpdate = false`, frozen subtree, no
   per-frame traversal, no `onBeforeRender` hook. Only things that actually move this frame are touched this frame.
3. **Work only for what is on screen and near.** Animation, rig sync, effects and UI for things outside the camera
   frustum or beyond their visible range are skipped entirely (not slowed: skipped), with the state kept so they are
   correct the moment they return. Gameplay rules (damage, timing, authority) never depend on this.
4. **No per-frame work that an event can do.** HUD, minimap, markers, name tags, quest text, see-through sets, aggro
   and proximity scans update when their inputs change or on a fixed low rate (<= 10 Hz) spread across frames, never
   all in one frame and never every frame. DOM is written only when the value changed.
5. **No allocations in the frame.** No `new Vector3/Matrix4/Color/Array/Object`, closures, spreads, `map/filter` or
   string building in update or render paths. Use module-level scratch objects and pools.
6. **Nothing compiles or uploads during play.** New materials reuse existing programs (same defines); every new
   material/texture/monster kind is warmed at load (compileAsync, upload) before it can appear. Canvas textures are
   created once and cached; no `getImageData` in play.
7. **Everything created is disposed.** Geometry, material, texture, listeners, timers: disposed with their owner.
   A soak (enter/leave 10 times) must not grow textures, geometries or heap.
8. **Lights and shadows:** no new shadow-casting lights; no per-object point lights (bake glow into the material or
   use the existing lamp pool); small props do not cast shadows.
9. **Transparency:** see-through/additive layers are few and batched; no stacks of large transparent quads.
10. **Online:** message handling is O(changed things), no per-frame scans over all players/monsters.

## What every change must deliver
- Before/after on the same scene: CPU ms/frame, draw calls, allocations/frame (`tools/perf158.mjs`, interleaved
  A/B, REP >= 3), written in the CHANGE_LEDGER entry. A change that adds more than 0.1 ms or 2 draws to any scene needs
  a reason in the entry.
- A switch to turn a risky optimisation off (`?optNNN=0`) and a test that the frame is identical with it on and off.
- No measured claim without a measurement: GPU and real-FPS numbers come only from Roy's benchmark
  (Ctrl+Shift+F9 in the game; `reports/perf/OWNER_BENCHMARK.md`). The development machine has no GPU.

## How to measure
- Roy's PC: Ctrl+Shift+F9 at the spot, send the text. Standard spots: Athens, a master village, the monster field
  outside it standing still for 90 s, a fight there.
- Here: `tools/perf158.mjs` scenes (fight15, city, vil_warrior, pq, spikes; field = Roy's calm spot after 100 s, herd = it
  with 12 animals in view; `GFX=high|medium|low`, default high) with `PROF=cpu`, `AB=<other checkout>` (`XB=&opt166=0`),
  soak with `LEAK=1`; `tools/perf164_tree.mjs` for call trees.

## Rendering patterns of this codebase (perfmd166, learned the hard way)
- **Every rig goes through the rig batch.** `batchRig(rig)` (rigbatch.js) merges a character's still parts per bone: a
  monster drops from ~60-150 draws to ~3. `animateRig` calls it for people; anything animated another way must call it
  itself (monsters with `T.animate`: entities.js; critters: mastervil.js, spawner.js Animal). A rig left out draws every
  part plus its shadow: 12 field animals were 630 extra draws.
- **Every rig that can leave the view sets `root.userData.rbCull`** (radius of what hangs on it, m). The batch hides it
  for the draw when neither the camera nor the sun's shadow box sees it, and skips its matrices.
- **Find who adds what:** wrap `g.scene.add` with a stack trace for a minute of play (perfmd166 trace); count nodes and
  draws by owner (benchmark DRAWS / NODES lines, `tools/perf158.mjs` "draws by owner"). Growth over time while standing
  still means something is being added and never merged or removed.
- **The development machine understates draw costs:** SwiftShader does a draw's work in its GPU process. Roy's PC pays
  ~35-45 µs of main-thread render submit per draw. Judge draw savings by the draw count, not by the CPU ms measured here.
