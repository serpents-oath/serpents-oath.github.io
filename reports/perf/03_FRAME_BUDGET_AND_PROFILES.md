# 03 — Frame budget and profiles

Machine: see 01 (SwiftShader, shared 4 cores, 640x360). **Main-thread CPU numbers only.** Tool: `tools/perf158.mjs`
(`PROF=cpu`: V8 sampling profiler over 60 frames; `PROF=heap`: allocation sampling over 40 frames). The profile's busy
time includes the profiler's own overhead and the probe's per-frame wrapper; use it for proportions, not totals.

## Classification (MD 3.3)

| Where | Verdict | Evidence |
|---|---|---|
| **Roy's PC (Athens, online)** | **CPU-bound at the 60 Hz vsync cap** | frame 16.7 ms; main thread 15.2 ms (render submit 9.2); GPU 5.2 ms; H50 / F1 / F2 / N do not move the frame |
| Here (SwiftShader) | GPU(software)-limited | median frame 640-800 ms, "GPU" 600-800 ms: the CPU drawing pixels, not representative |

## Roy's frame, main thread (his benchmark: CPU column = loop wall time, medians, ms)

| Part | ms/frame | From |
|---|---|---|
| Whole main-thread frame | **15.2** | BASE |
| Render submit (R.render: rig pre-hooks, three's scene walk + matrices, shadow pass, draws, post) | **9.2** | BASE "render submit" |
| Everything else in the loop (update: actors, folk, world, HUD, camera, see-through...) | **6.0** | 15.2 − 9.2 |
| The same update work with an empty scene drawn (test I) | **5.6** (CPU 7.0, render 1.4) | I row: the floor that does not depend on what is drawn |
| Poses held (C): animation of people and monsters | −1.5 | C vs its A rows (10.7 vs 12.2) |
| HUD + minimap writes off (L) | −1.3 | L vs A (12.0 vs 13.3) |
| Shadow pass skipped (E) | −0.7 (render 7.8 vs 8.6) | E vs A |
| Effects/particles hidden (G) | −1.0 | G vs A, draws 87 → 80 |

What this says:
1. **Render submit is ~60 % of his frame**: 9.2 ms for 133 draws is ~70 µs per draw. That is far more than three.js
   needs to issue a draw. The cost lies in the work around the draws. The SwiftShader profile of the same function
   (below) splits R.render as follows: three's scene walk / culling (`projectObject`) ~29 %, the scene matrix walk
   ~24 %, rig-batch pre-hooks ~20 %, actual draw submission ~15 %, shadow pass ~9 %. Most of the CPU goes into walking
   a scene graph of ~5,300 nodes, of which only a few hundred are drawn.
2. **~5.6 ms per frame is spent outside rendering** whatever is drawn. That is the game update: townsfolk, actors,
   animation, world streaming, HUD, camera, see-through.
3. Animation (1.5 ms) and HUD (1.3 ms) are real but smaller shares.

The benchmark now prints a **SPLIT** of the baseline frame (loop phases, and render divided into rig hooks / three
matrices / shadow pass / walk+draws+post). His next run gives these shares on his own CPU instead of SwiftShader
proportions.

## Frame budget, main thread (ms per frame of busy time, from the profiles)

### fight15 (15 monsters, x400 HP, blows held, a skill every .45 s) — main-thread CPU 41.6 ms/frame

| Bucket | ms/frame | Source |
|---|---|---|
| R.render (all) | 39.8 incl. | `render.js` R.render |
| — three.js scene walk + draw submission (projectObject `Ye`, renderBufferDirect, uniforms) | ~12 | three internals under `renderer.render` |
| — three.js `scene.updateMatrixWorld` (every node, every render) | 6.5 (+1.5 under rigMW) | `updateMatrixWorld` via renderer.render |
| — rig batching pre-hooks (rigbatch sync / changed / show) | 7.8 | `rigbatch.js` l.683, `changed` 4.3 self |
| — shadow pass submit (every 2nd frame) | 3.5 | `shadowmerge.js` / `render.js` sm.render |
| "(program)" (native, not attributed: GL command buffer, bindings, style) | 24.0 self | — |
| Audio sequencer (setInterval 25 ms, music + combat SFX node creation) | 6.5 incl. | `audio.js` l.2312 tick, `sound.js` 406, `combatsfx.js` 311 |
| See-through rebuild (every 500 ms: walks the whole scene) | 5.4 avg (≈40-60 ms on the frame it runs) | `seethru.js` rebuild/walk |
| Monsters' update (AI, animation) | 5.3 | `entities.js` update l.1194 |
| Player / animateRig | 2.7 / 3.4 | `entities.js`, `models.js` |
| World update / features | 2.1 / 1.2 | `overworld.js` |
| Minimap | 1.8-1.9 | `maps.js` drawMinimap |
| GC | 2.2 | — |
| Allocation | 787 KB/frame | — |

### city (Athens agora, 16:00) — main-thread CPU 27.8 ms/frame

| Bucket | ms/frame | Source |
|---|---|---|
| R.render | 20.8 incl. | renderer 17.4; updateMatrixWorld 1.9 + braids 0.8 + rigMW 0.7 |
| Townsfolk (folk + crowds, poi.js update l.3190) | 5.1 | `poi.js`, `citykit.js` place/update |
| animateRig (all people) | 7.1 incl. | `models.js` (braids 1.5, ropes 1.1, fitRobes 1.0) |
| See-through rebuild | 6.0 avg | `seethru.js` |
| Shadow pass submit | 2.2-2.7 | `render.js` / `shadowmerge.js` |
| Minimap | 1.1 | `maps.js` |
| "(program)" | 22.1 self | — |
| GC | 2.3 | — |
| Allocation | 1.71 MB/frame (heap rises); sampled 1.20 MB/frame | top: `fitRobes` 135 KB, `heightAt` 133 KB + Math.hypot 61 KB, citykit l.1331 41 KB, maps.js l.214 35 KB, three internals ~100 KB |

### Node census (Athens, the scene three walks every render)

5,299 nodes, 4,204 meshes, 3,947 with matrixAutoUpdate on, 1,079 frozen by `freeze.js`, 945 (18 %) in fully frozen
subtrees. 466 textures (22 MB), 86 programs, 310 draws (245 view + 134 shadow on a shadow frame).

## Isolation (benchmark A..N, here)

See `02_ISOLATION_RESULTS.csv`: Athens online with HIRES (640x360, MSAA 4) and fight15 online with `hires=0`
(320x180, no MSAA, for speed). Read with care: every pixel test here (H, F1, F2, N) mostly shows SwiftShader's CPU
rasterisation. Each segment has only 12-20 frames, and the fight's CPU column swings 35-67 ms between two baselines
(live monsters, shared CPU). Treat any CPU difference under ~10 ms as noise. What does transfer:
- **I (minimal scene)**: the frame drops to 1 draw and render submit to 2-5 ms; CPU stays 13-15 ms (the game update
  still runs). **The render cost is the scene** (its nodes, draws and pixels), not the renderer setup.
- **G (see-through / particles hidden)**: in the fight, draws **394 → 197**. Skill effects, telegraphs and particles
  are about **half of a fight's draws** (unnamed groups of transparent `MeshBasicMaterial` meshes: about 100 view draws
  in one frame, by the EVAL breakdown). In Athens the drop is only 285 → 281.
- **E (shadow pass skipped)**: −65 draws per frame on average in Athens, −71 in the fight (≈ the shadow pass's share).
- **L (HUD + minimap off)** −8/−9 %, **C (poses held)** −2/+11 %: inside the noise here. Neither is shown to be a main
  cost. The CPU profile above (animation ~6 ms, minimap ~2 ms in a fight) is the better source for them.

## Spikes / hitches (perf164's `spikes` scene, not re-run)

New monster kinds (shader compile + rig build), first casts of skills, entering Athens / a master village: frames of
100-1000+ ms here. On a real GPU the compile part is driver-dependent: **NOT MEASURED**.
