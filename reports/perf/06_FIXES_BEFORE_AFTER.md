# 06 — Fixes, before / after

The kept fixes sit behind `?opt166=0` (switch off = the old code path), are behaviour-identical (fixes 1-2 also
pixel-identical; fix 3 to the rig batch's standard, below), and are checked by `tests/perf166.mjs` (`PART=fixes` runs only these). Each was measured on its own, interleaved A/B, on the
shared SwiftShader machine (01): CPU noise between runs is ±2-4 ms/frame, so only effects larger than that, or
counted quantities (objects, bytes), are claimed.

## Fix 1 — master-village DPS sign freed with the village (leak) — KEPT

| | |
|---|---|
| Found by | soak (`tools/perf158.mjs` LEAK, online, 4 master villages x 2 rounds, `opt166=0`): one `CanvasTexture` 256x64 from `online/jobplaces.js:645 < online/mastervil.js:700` (the training dummy's DPS sign) **left alive per village visit**: 8 after 8 visits, never freed. Its material and sprite stay with it. |
| Cause | the village's free path (`freeVillage`) disposes geometries only; the sign's canvas texture and sprite material, made for this village alone, were never disposed |
| Change | `mastervil.js`: the dummy group is remembered (`DUMMY_GRP`, WeakMap) and on dispose its sprite textures and materials are disposed when `OPT166.on` |
| Before / after | before: +1 texture, +1 material and its 64 KB canvas (plus GPU texture) per visit, forever. After: the test shows the sign's texture disposed when the village unloads, and not disposed with `opt166=0`. The 40-min soak was not re-run after the fix (shared-CPU budget). |
| Frame time | none expected; a slow leak of GPU memory and three.js object counts over long sessions in the online world |

Other soak growth (`geo 568→650`, `tex 581→610` over 40 min): `pxart.js` textures from `weapons.js:3283` are a cache
filled on first sight of each weapon (warms up, then stops); bone textures of attached groups are counted twice by the
probe (not leaks). Not changed.

## Fix 2 — fitRobes pose key built only when a rotation changed — KEPT (allocation only)

| | |
|---|---|
| Found by | heap profile, Athens (`PROF=heap`): `models.js fitRobes` the **top allocator, 135 KB/frame**: every robed person built a string key of its leg/hip rotations every frame to decide whether the robe needs refitting |
| Change | the key is memoised: 18 rotation floats kept in a `Float64Array` per rig, the string is rebuilt only when one of them changed (`fitKey`); the legs loop no longer builds temporary arrays. The key text is the same, so the refit decisions are identical (`FIT_CHECK` in the test compares old and new keys on every call over a run) |
| A/B (Athens, REP=3, interleaved, opt166 on vs off) | allocation **1808 vs 1936 KB/frame (−128 KB, −6.6 %)**; main-thread CPU 26.1 vs 25.9 ms/frame: **no CPU change measurable** (inside noise) |
| Expected effect for Roy | fewer minor GCs in towns; no FPS claim |

## Fix 3 — the field's animals through the rig batch, culled out of view — KEPT

| | |
|---|---|
| Found by | Roy's calm-field run (273 draws, CPU rising 20 → 25-26 ms while he stood still) reproduced online at (714,-427): scene nodes 7,081 → 7,703 in 90 s; a trace of `scene.add` named `Spawner.tickAnimals` → `new Animal` as the growing groups: ~80 nodes / ~60 meshes each, `userData.rb` unset. They animate through `animateCritter`, not `animateRig`, so the rig batch never saw them: every part was its own draw (and its own shadow draw), checked and matrix-updated every frame whether seen or not. The spawner fills the field up to ~38 of them |
| Change | `spawner.js` Animal: `batchRig(rig)` and `rbCull` (height x 1.3 + 2 m, +7 m for a gull's flight) when `OPT166.on`. The same as `mastervil.js` critters and every monster / person already do |
| Draws | 8 animals (test, campaign): **391 → 103** per frame. 12 animals in view at Roy's spot (`perf158 herd`, A/B REP 3 interleaved): **96 vs 724** (view 75 + shadow 41 vs view 521-587 + shadow 353) |
| CPU here | herd: 19.2 vs 21.0 ms/frame median (15.8/19.2/19.2 vs 20.5/21/25); field with the animals off-screen: 17.5 vs 19.2 ms. SwiftShader does most of a draw's work in its GPU process, so the main-thread saving here understates his: his runs cost ~35-45 µs of render submit per draw (13.6 ms / 341, 11.7 ms / 273); estimate ~3-4 ms per 100 draws removed |
| Picture | merged vs part by part, the same frame: 7-16 pixels of 129,600 differ at triangle edges (float rounding of pre-transformed vertices); the hero's own merge, the standard every rig has had since perf86, differs in 21 the same way. Behind `?opt166=0` |
| Behaviour | none: culling hides the root only for the draw (rbCull); the animals' update and animation run as before |

## Tried / considered and not kept

| Idea | Why not |
|---|---|
| `heightAt` + `Math.hypot` (133 + 61 KB/frame) | replacing `Math.hypot` with `sqrt(x*x+y*y)` is not bit-identical (rounding), and terrain heights feed gameplay; not worth a behaviour risk for an allocation |
| Skip frozen subtrees in three's `updateMatrixWorld` | at most ~18 % of the matrix walk (≈0.4-1 ms here), needs a guard against every manual change of a frozen node; risk > measured gain (08) |
| Shadow every 3rd/4th frame (`?shev`) | visible trailing shadows on moving actors (04, V1A); flag only |
| Render scale / pixel snap (`?rscale`, `?v2b`) | change the look; Roy's call after his benchmark (05) |
