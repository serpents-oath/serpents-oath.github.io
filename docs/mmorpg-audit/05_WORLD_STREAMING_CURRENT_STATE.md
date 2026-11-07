# 05 World streaming, rendering, assets - CURRENT STATE

Audited: master a14f652 (code reading; no profile run - see TEST_MATRIX). In flight and not re-audited: worldvis (merged in a14f652: new ground materials, 50 trees, 11 building concepts, `worldVisualUpgrade`, `?wvu=0` rollback; `js/wvu/*`), perf3 (CPU of update/render - at the time of this audit `/home/claude/wt/perf3/docs` held no perf3 findings document yet; reference it when it lands), isle2 (starting island), netaudit.

## 1. Renderer and framework (from code, not assumed)
- three.js r180, plain ES modules, no bundler in dev (`CLAUDE.md`; `js/three.module.min.js`, `three.core.min.js`). Launcher build packs `game.js` and the chunk worker as a string (`chunkpool.js:1-14`). Browser and downloadable client run the same code; the launcher (Electron) adds window/fullscreen control (`display.js`).
- `js/render.js`: WebGL renderer with `antialias:false`, `setPixelRatio(1)`, the scene is drawn into a LOW-RES render target and post-processed (colour bands, outline, dither); look `f` (pixel art, exact 2 css px per game px) is the default (`render.js:7-36`). Quality tiers `high/medium/low` + `auto` governor change grass radius, grass density, draw radius (`drawR` 1 / .9 / .76), shadow map (2048 / 2048 / 1024) and the pixel budget `cap` (2.4e6 / .7e6 / .55e6) - never the pixel size on a 1080p screen (`render.js:41-47`). Auto picks high on desktops.
- Shadows: one sun `DirectionalLight` with a shadow map fitted to the camera view (`sky.js:66-69, 232`); `castSmall` off on low tier.

## 2. World streaming (EXISTS)
| Part | Facts | Evidence |
|---|---|---|
| Chunk size and mesh | 64 m chunks, 32x32 cells (2 m vertex step), one terrain `Mesh` per chunk (`aMat/aEdge/aPave` attributes, vertex colours) + one `InstancedMesh` per vegetation kind present | `chunks.js:13`, `1326-1362` |
| Load radius | `loadR = 112 x GFX.drawR x (.88 + .12 x GFX.load)`, `keepR = loadR + 58` (hysteresis); chunks loaded nearest first, build budget `budgetMs = 6` per `update()` (unless forced: preload); at most one chunk past the first is built if the budget is spent | `chunks.js:1895-1925` |
| Unload | chunks whose far edge is beyond `keepR` are disposed: colliders removed, instanced meshes `dispose()`d, terrain geometry `dispose()`d, group removed | `chunks.js:1926-1929, 1627-1630` |
| Worker | `chunkworker.js` (module worker, or Blob in the launcher build) holds a replayed copy of the terrain journal and computes `chunkData` (heights, normals, instance matrices, colliders) for the ring just past the draw distance, `MAX_OUT = 3` chunks in flight; main thread only builds meshes (`Chunk.make`, 1-2 ms). Falls back to a synchronous build when no worker, failure, stale result, or the chunk is within 8 m of the focus and not back (`?noworker` switches it off) | `chunkpool.js:1-40`, `chunks.js:1908-1920`; `tests/chunk_worker.mjs` compares worker vs main numbers |
| Preload | `force` builds everything wanted at once (teleport / loading) | `chunks.js:1895` |
| Far land | one coarse mesh of the whole overworld, sampled every 14 m, sunk 3 m, discards fragments where a real chunk exists (occupancy texture), built a few rows a frame in the worker | `farland.js:1-30`, `chunkworker.js` |
| Grass | `Meadow`: dense grass/flowers around the player as instanced meshes, cells follow her, never moves its group | `chunks.js:1800+` |
| Static transforms | after `make`, every chunk node has `matrixAutoUpdate=false` and a final `updateMatrixWorld` (no per-frame matrix work) | `chunks.js:1922-1924` |
| Collisions | colliders come with the chunk data, independent of render detail; `collide.addAll/removeAll` on load/unload; terrain height for gameplay is `T.heightAt` (fallback when no chunk) | `chunks.js:1891, 1920, 1928` |
| Shader compile stalls | new materials (new biome trees, far land, new foe types) are linked with `renderer.compileAsync` before the chunk/monster shows (`scene.userData.warm`) | `main.js:2662-2670, 224`; `chunks.js:1918-1919` |
| LOD | no mesh LOD for terrain/vegetation; distance handled by `drawR`, grass radius and the far land. Characters: `animlod.js` (animate every frame within 18 m, every 2nd/3rd beyond 40 m, not at all off-screen) and `viewcull.js` (frustum + sun-shadow-box test per rig); players: `online/avlod.js` | `animlod.js:1-14`, `viewcull.js:1-12` |
| Batching | `rigbatch.js`: merges still parts per bone and material into one mesh (+ one outline hull); originals switched off only during the main renders; `ParticleBatch`/fx2d/hitfx are single instanced meshes | `rigbatch.js:1-16`, `fxbatch.js`, `fx2d.js:27` |
| Placeholder/popping | chunk shows after its materials are warm; far land fills gaps; no fade-in. Popping near the camera is limited because chunks load ~112 m out and the worker prepares the next ring | `chunks.js:1918`, `farland.js` |

## 3. Cost map from Roy's F3 numbers (v38, GTX 1050) - READ WITH CARE
F3 numbers were sent by Roy, not measured by this audit: draws 106-126, tris 0.93-1.04 M, meshes 332-1043, geo 3,248, tex 919, prog 120, 216-447 mobs, update 5-35 ms, render CPU 6-35 ms, 13 fps.
- `draws` and `tris` are `renderer.info.render` of the main view INCLUDING the shadow pass (`perfhud.js:9, 146`). 106-126 draws is low for this kind of scene (rig batching, instancing and one-draw particles are working); 1 M triangles is moderate and mostly terrain + vegetation + characters. These are not the bottleneck by themselves.
- `meshes` is the count of visible mesh nodes inside the frustum on the scene graph (`perfhud.js slowCounts`): 332-1043 SOURCE nodes (the parts of rigs that rigbatch merges at draw time, HP-plate sprites, instanced meshes, props). three walks all of them every frame (matrix update of non-frozen nodes, `projectObject`, shadow pass walk), which is the CPU "render submit" cost the 6-35 ms shows. This is why CPU time scales with mob count more than with draw calls. (LIKELY; perf3 is profiling.)
- `geo 3,248` / `tex 919` / `prog 120` are resident GPU objects (`renderer.info.memory`, `programs.length`): geometries are largely shared (`models.js geoCache`, `veg` geometries), but every monster owns one `CanvasTexture` (HP plate, 72x18) and one `SpriteMaterial` (`entities.js:728-748`); at 447 mobs that alone is 447 textures. 120 programs is high-ish for compile-time and for `setProgram` switching, but `compileAsync` hides the link cost. Whether geo/tex grow unboundedly over a long session is NOT MEASURED (static review found disposal paths for chunks, plates, rig batches).
- Chunk count: with `loadR` 112 + chunk diagonal, roughly 3x3 to 4x4 chunks are resident at once (up to ~25 at `keepR`), i.e. 25-40 terrain draws + instanced kinds per chunk, plus shadow pass repeats. Counted by formula only.

## 4. Memory / disposal paths (static review)
| Resource | Freed? | Evidence |
|---|---|---|
| Chunk terrain geometry, instance buffers | yes (`dispose()`), shared vegetation geometry kept (`VEG_M`, `vegGeometry`) | `chunks.js:1627-1630` |
| Chunk `ch.GW/GC` arrays | nulled | `chunks.js:1629` |
| Monster HP plate texture/material | yes in `Enemy.dispose` | `entities.js:1647` |
| Monster rig geometry | shared cache; per-rig merged proxies disposed by `rigbatch dropProxies/dropAnchor` | `rigbatch.js:362, 471-473` |
| Particle meshes | `grow()` disposes the old mesh/geometry | `fxbatch.js:76` |
| Shadow map on tier change | disposed and recreated | `sky.js:69` |
| Audio buffers | KS cache capped 110 | `audio.js:2414` |
| Possible leak candidates not found; not proven absent | | |

## 5. Existing tests
`tests/chunk_worker.mjs`, `tests/perfhud.mjs`, `tests/wvu_poc.mjs`, `tests/trees.mjs`, `tests/v31_world.mjs`, `tests/online_mobs_r36.mjs` (frame time with WILD_CAP full). None executed in this audit (one-Chromium rule; machine load 60-75; a Chromium boot of the game did not finish within 10+ minutes, see TEST_MATRIX).
