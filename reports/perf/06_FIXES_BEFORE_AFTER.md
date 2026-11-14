# 06 — Fixes, before / after

Both kept fixes sit behind `?opt166=0` (switch off = the old code path), are pixel- and behaviour-identical, and are
checked by `tests/perf166.mjs` (`PART=fixes` runs only these). Each was measured on its own, interleaved A/B, on the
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

## Tried / considered and not kept

| Idea | Why not |
|---|---|
| `heightAt` + `Math.hypot` (133 + 61 KB/frame) | replacing `Math.hypot` with `sqrt(x*x+y*y)` is not bit-identical (rounding), and terrain heights feed gameplay; not worth a behaviour risk for an allocation |
| Skip frozen subtrees in three's `updateMatrixWorld` | at most ~18 % of the matrix walk (≈0.4-1 ms here), needs a guard against every manual change of a frozen node; risk > measured gain (08) |
| Shadow every 3rd/4th frame (`?shev`) | visible trailing shadows on moving actors (04, V1A); flag only |
| Render scale / pixel snap (`?rscale`, `?v2b`) | change the look; Roy's call after his benchmark (05) |
