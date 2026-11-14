# 04 — Lighting / shadow experiments (video 1 ideas)

## What the game's lighting actually is

- One `DirectionalLight` (the sun, `sky.js` l.101) with a standard three.js **shadow map**, `BasicShadowMap`, 2048² on
  high/medium, 1024² on low. No ray-marched shadows, no per-pixel light cache, no baked lightmaps, no SSAO.
- The shadow box is fitted to what the camera sees each frame, its size moves in 2 m steps and its centre in whole
  shadow texels (`sky.js` l.262-273), so still shadows do not shimmer while she walks.
- Six point lights pooled for lamps at night (`sky.js` LAMPS), no shadows. Hemisphere light. Toon ramp shading.
- Already in place: the sun's map is drawn **every 2nd frame** (perf145, `render.js` SHADOW_EVERY), still casters of a
  frozen world feature are drawn **merged** in the shadow pass (`shadowmerge.js`), rigs out of view and out of the shadow
  box are skipped (`rigbatch.js` rbCull).

Video 1 solved ~6 M sun rays per frame in a custom per-pixel system. **That system does not exist here**; its
cache-key/invalidation scheme (V1B) has nothing to attach to. What transfers is the principle: do not redo work that has
not changed, and check for duplicate work.

## V1A — fewer sun-shadow updates

| | |
|---|---|
| Hypothesis | the shadow pass is redrawn although little moves |
| Flag | `?shev=N` (render.js SHADOW_EVERY; default stays 2). `?opt145=0` = every frame |
| Evidence here (CPU) | shadow pass submit (`sm.render`, render.js) inclusive **2.2 ms/frame** in Athens (134 casters, drawn every 2nd frame → ~4.5 ms on a frame that draws it), 59 casters / 20 shadow draws of monsters in fight15. The benchmark's E test (pass skipped, map kept) in Athens: frame −4 %, draws 311 → 246 (−65 = the shadow pass's share per frame on average). |
| Roy's PC (his benchmark, Athens) | E (pass skipped): render submit 8.6 → 7.8 ms, CPU −0.7 ms, GPU 5.2 → 5.1 ms; N (half-size map): no change. **The shadow pass costs him ~0.7 ms of CPU and almost no GPU.** |
| Trade-off | every Nth frame: anything moving (her, monsters, a cape) has its shadow N−1 frames behind it; at 4 a running hero's shadow visibly trails at 60 FPS. The sun itself moves slowly (one game hour per 10.6 s) — that part could be cached, but the casters near her move every frame, and three.js has one map for both. |
| Decision | **left off** (`?shev=3/4` exists for Roy to look at). A split static/dynamic shadow (two maps: static every N, actors every frame) is the only form that would keep moving shadows current; it doubles shadow memory and adds a pass. Roy's E/N rows show it is not (≈0.7 ms CPU, ~0 GPU): **not worth it.** |

## V1B — dynamic shadow invalidation cache

Not applicable as such: there is no per-pixel lighting data to cache. The analogue that exists, "redraw the shadow map
only when a caster or the sun changed", would need dirty tracking of every caster in the box; in a town or a fight
something moves in the box every frame (people, monsters, flags, trees in the wind: `freeze.js` keeps all of those
unfrozen), so the hit rate would be ~0 where the game is slow. **Rejected without code** (no hit rate to win).

## V1C — duplicate-work audit (measured)

| Suspect | Finding | Evidence |
|---|---|---|
| Shadow casters drawn twice | No: still casters of frozen features go to the shadow pass merged once (`shadowmerge.js`); their own meshes are not cast | city census: 134 shadow draws vs 245 view draws; `S town_athenai:33` |
| Rig world matrices computed twice per frame | **Yes, partly**: hair braids, ropes, collisions and effects call `updateMatrixWorld` / `updateWorldMatrix` on rig nodes to read positions (simBraids 0.78, collide 0.24, fx track 0.22-0.29 ms/frame here), and three's `scene.updateMatrixWorld` then recomputes the whole scene in `renderer.render` (1.9-6.5 ms/frame) | CPU profiles 03 (three self time by nearest caller) |
| Whole-scene matrix walk | three r180 walks every node every render (5,299 nodes in Athens; 3,947 with matrixAutoUpdate on; only 945 = 18 % sit in fully frozen subtrees) | census in 03 |
| Shadow map redrawn although nothing moved | Not in practice: things move in the box every frame where it is slow | see V1B |
| Same textures uploaded twice | No duplicate uploads seen; see V1D for memory | — |

The matrix work is the only real duplicate. Skipping fully-frozen subtrees in three's walk would save at most ~18 % of
it (≈0.4-1 ms/frame here) and needs a guard against every way a frozen node can be changed by hand; not done in this
pass (risk > measured gain). Listed in 08.

## V1D — sprite / atlas / texture memory audit (measured, Athens)

| Item | Value |
|---|---|
| Textures used by the scene | 466, ~22.3 MB as RGBA8 (+mips) |
| Canvas textures ≥ 64x64 | 58; **13 more than half transparent** (~13.5 MB of their bytes are empty texels) |
| The biggest | one 2048x2048 MeshToonMaterial map, 72 % empty (≈16 MB with its mips by itself); the rest are rig atlases (`rbatlas`, 255-460 px, 50-70 % empty: shelf packing, `rigbatch.js`) |
| View target at 640x360 MSAA 4 (multisampled colour + depth, resolved colour + depth texture) | ~9 MB here; **at 3840x2160: ~330 MB** (8.29 M px x (4x4 colour + 4x4 depth + 4 + 4) bytes), estimated from the formats in render.js, not read from the driver |
| Sun shadow map 2048² | 16 MB (estimate: 2048² x 4 bytes) |

So on Roy's 4K screen the MSAA view target dwarfs all texture memory together. Cropping the empty atlas space would
save a few MB of VRAM on a 12 GB card and change no frame time measurably; **rejected as a performance fix** (no measured
cost), noted for memory only. The 2048² map with 72 % empty texels deserves a look by whoever owns that asset (08).
