# 08 — Remaining bottlenecks and the plan (rendering stream)

Target (Roy 14.11, `Documentation/PERFORMANCE_RULES.md`): 160 FPS on his PC = **6.2 ms main thread per frame**, on
HIGH quality, in the field and in a fight. The rendering budget is **2.5 ms**, with ≤ 100 draws per view (main pass
and shadow pass together) and ≤ 2,000 nodes walked per frame.

Measured on his PC (MEDIUM, 14.11): render submit **11.7-15 ms in the calm field (273 draws), 13.6 ms in a fight
(341 draws), 9.2 ms in Athens (133 draws), 6.4 ms in a master village (109 draws)**. The render budget therefore needs
a cut of about 5x. Micro-savings cannot do that. The items below are structural. Ms figures are estimates for his PC,
scaled from SwiftShader profile shares (03), except where marked measured.

## What caps the frame rate today

- The launcher starts the game with **V-Sync on** (`launcher/app/main.js` l.60-72: no `disable-gpu-vsync` /
  `disable-frame-rate-limit` unless "Unlimited (no V-Sync)" is chosen in Settings, `js/vsync.js`. The choice is kept in
  `launcher/gpu.json` and restarts the launcher). The game adds no cap of its own unless the player sets one
  (`prefs.js` frameDue, Settings > Display).
- With V-Sync on, Chromium draws at most one frame per display refresh. All of his calm runs sit at exactly 16.7 ms, so
  **his game window was on a 60 Hz refresh**. At 60 Hz no optimisation can show above 60 FPS. To see 120-160 FPS he
  needs either the panel at its full rate (RTX 4070 laptops usually ship 144-240 Hz panels: Windows Settings >
  Display > Advanced display > refresh rate), or the game's "Unlimited (no V-Sync)" option.
- The benchmark said "refresh unknown" because it asked the launcher for the refresh only while the F3 overlay was
  on. **Fixed**: it now asks and measures during its own run and prints it on the DISPLAY line.
- The launcher log (`%APPDATA%\SerpentsOath\launcher\launcher.log`, line "displays") already records each screen's
  refresh rate at start.

## Ranked plan (rendering stream), largest first

| # | Change | Why (evidence) | Expected on his PC | Status |
|---|---|---|---|---|
| 1 | **Field animals through the rig batch + culled** (`spawner.js` Animal: `batchRig`, `rbCull`) | the only rigs never merged: ~36 extra draws per visible animal (8 animals: 326-391 → 103 draws, measured); up to ~38 animals fill the field over the first ~2 min (traced: `Spawner.tickAnimals`), which matches his CPU rising while he stood still | field: −2 to −6 ms with animals in view (herd A/B below); −1.7 ms here with them off-screen | **done, opt166, test** |
| 2 | **Draw census on his PC** (benchmark DRAWS / NODES lines) | his 273 / 341 draws cannot be reproduced exactly here (other players, his spot, his camera); the owners of the draws decide items 3-6 | — | **done** (next run) |
| 3 | **Hierarchical culling before three walks the scene**: hide whole static groups (chunks, scenery features, town kits) outside both the view and the sun's shadow frustum for the draw, as `rbCull` does for rigs | `projectObject` (the walk) is ~29 % of render, the shadow pass walks again; 8,000 scene nodes in the field, 5,300 in Athens | −1.5 to −3 ms | **done (stillgroups.js)**: 660 nodes hidden from both walks in Athens, 887 in a fight; ~0.3-0.5 ms expected; row XS |
| 4 | **No matrix walk for still subtrees**: frozen/static roots keep `matrixWorld` and are skipped by `scene.updateMatrixWorld` unless marked dirty (a guard on `position/quaternion/scale` writes via freeze.js's existing snapshot) | the scene matrix walk is ~24 % of render; three r180 always recurses | −1.5 to −2.5 ms | **done (stillgroups.js)**: matrix walk −29 % Athens, −13 % fight, −5 % field (the rest is rigs: anim168 / rigbatch); row XS |
| 5 | **Fight effects batched**: telegraph lanes/circles/cones (`projectiles.js`, 4-5 strip meshes each, own material per strip) as one mesh each with per-vertex opacity; same for skill-effect groups | test G: hiding effects took a fight from 394 to 197 draws here; ~90 view draws are transparent basic meshes in unnamed groups (telegraph strips by their shape: not yet confirmed) | fight: −2 to −3 ms | **confirmed: mage skill effects** (`skillbook.js` peacock/crown/bless via SkillFx), telegraphs only ~5; batching needs skills.js/skillbook.js |
| 6 | **Rig draws per monster**: outline hull merged into the proxy draw where materials allow; shadow proxies shared per rig kind | ~2.7 view + 1.3 shadow draws per monster after batching | fight: −1 ms | **in progress**: all rigs' hulls and shadows in one pooled skinned mesh each (same frame, 0 px; −6 view −13 shadow with 15 rigs); being made incremental (a whole pool is ~470k vertices to upload) |
| 7 | **rigbatch per-frame check** (`changed()` 4.3 ms of 39.8 here) replaced by dirty flags from animation | ~11 % of render | −1 to −1.5 ms | input side owned by anim168 |
| 8 | Shadow pass: casters culled by item 3; static casters merged per chunk (`shadowmerge.js` does it for frozen features only) | his E test: −0.7 (Athens) / −1.5 (fight) / −2.5 (field) ms | −1 ms | **done (shadowmerge.js POOL)**: a town's features pooled per 96 m cell, Athens shadow 117 vs 142; row XW |
| 9 | See-through rebuild spread over frames (every 500 ms it walks the whole scene) | 40-60 ms frame here, ~2 ms spike on his PC | removes a periodic spike | **done (seethru.js)**: ≤1,200 nodes a frame |

Items 1 + 3 + 4 + 5 + 6 + 8 together are the realistic path from ~12-14 ms to ~3-4 ms of render on his PC. Reaching
the 2.5 ms budget also needs the scene itself to hold fewer nodes: merged scenery per chunk instead of
one node per prop, which is a world-building change and the logic of rule 2 in PERFORMANCE_RULES.

## Not mine (other streams), for the record

The non-render floor (8.5-9 ms in the field even with an empty scene drawn) belongs to logic167. Animation (4-6 ms
by test C) belongs to anim168.

## Open questions for Roy

1. What refresh rate is his laptop panel set to in Windows (60, 144, 165, 240 Hz)?
2. Next benchmark runs on **HIGH** quality, at the four standard spots (Athens, master village, the field after
   ~1.5 min standing, a fight). The new DRAWS / NODES / SPLIT lines answer what to merge next.
