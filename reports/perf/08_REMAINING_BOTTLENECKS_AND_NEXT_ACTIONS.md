# 08 — Remaining bottlenecks and next actions

Ordered by expected gain on Roy's machine (RTX 5070, 4K, 15-20 FPS in fights and master villages). "Here" = the
SwiftShader machine of 01; nothing below about the GPU is measured.

| # | Bottleneck | Evidence | Next action | Needs Roy? |
|---|---|---|---|---|
| 1 | **4K pixel load**: HIRES = 8.29 MP view x MSAA 4 + resolve + full-res post (6 reads/px) + 330 MB of view targets | 00/01/04 arithmetic; H50 −19 %, F2 −18 % here (software GL) | Roy runs the benchmark (Ctrl+Shift+F9). If H50 / F2 cut his frame time by > 20 %: offer a render-scale setting (`?rscale` exists) or cap HIRES at ~4 MP, MSAA 2 at 4K | **yes, first** |
| 2 | **three.js scene walk + draw submission + matrices**: ~12 + 6.5-8 ms/frame in a fight here; 5,299 nodes walked every render in Athens | 03 profiles, census | (a) skip fully frozen subtrees in the matrix walk (≤18 %, needs guard); (b) merge more static town meshes (245 view draws in Athens; `V Group` 133 draws from unnamed groups); (c) fewer, larger rig batches | no (CPU, measurable here) |
| 3 | **rig batching + animation** in fights: rigbatch pre-hooks 7.8 ms, monsters 5.3, player/animateRig 2.7/3.4 | 03 | profile `rigbatch.js changed` (4.3 ms self) — likely a per-frame compare that can be dirty-flagged | no |
| 4 | **see-through rebuild spike** every 500 ms walks the whole scene: 40-60 ms on that frame here (≈ a dropped frame twice a second on a slower CPU) | 03 | make it incremental (only near the camera ray) or spread over frames | no |
| 5 | **audio sequencer + allocation/GC**: 6.5 ms/frame (incl.) for the 25 ms music/SFX tick in a fight; 0.8-1.8 MB/frame allocation, GC 2.2 ms | 03 heap/cpu profiles | pool SFX nodes in `combatsfx.js`/`sound.js`; next allocators `heightAt`, citykit l.1331, maps.js l.214 | no |
| — | **Fight effects are half the draws**: hiding see-through effects/particles (test G) took a fight's draws from 394 to 197. About 100 view draws come from unnamed groups of transparent `MeshBasicMaterial` meshes | 03 isolation + EVAL breakdown | name the groups (owner unknown: skill fx / telegraphs), then batch same-material effect meshes (`fxbatch.js` exists) | no |
| — | Townsfolk update (Athens 5.1 ms) | 03 | cheaper update for far folk (LOD by distance) | no |
| — | Sun shadow pass (65 draws/frame avg in Athens, 2.2 ms submit) | 04 V1A | split static/dynamic shadow only if Roy's E/N rows say so | yes |
| — | Shader compile / first-sight hitches (100-1000+ ms here) | perf164 spikes | warm programs for known monster kinds during loading | yes (driver) |
| — | 2048² toon map 72 % empty (≈16 MB VRAM) | 04 V1D | the asset owner crops it; memory only | no |

## Open questions for Roy

1. Run the benchmark (Ctrl+Shift+F9) once in a master village and once in a fight, and send the text (Copy).
2. What does Windows scaling say (100 % / 150 %)? The benchmark records it as dpr, but confirm.
3. Is the game window full-screen 3840x2160, or windowed?
4. Would a "render scale" option (sharp vs fast) in the graphics settings be acceptable, if his numbers show the 4K pixels are the cost?
