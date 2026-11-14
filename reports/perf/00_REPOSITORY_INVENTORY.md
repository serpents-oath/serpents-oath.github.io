# 00 — Repository inventory (performance-relevant)

Revision: branch `perfmd166`, based on master `96bb99f` (after perf158 and perf164). three.js r180 (`js/three.module.min.js`),
plain ES modules, no bundler in development. The launcher (Electron, `launcher/app`) loads the same files (`GAME_URL`, no
query string). The only routes for developer switches inside the launcher are keys (F3 overlay, F4 network diagnostics,
F11/Alt+Enter fullscreen in `launcher/app/main.js` `before-input-event`) and the in-game settings. URL flags (`?opt145=0`
etc.) work in a browser only.

## 1. Render chain (exact)

| Step | Where | Size / format | Frequency |
|---|---|---|---|
| WebGLRenderer, `antialias:false`, `powerPreference:'high-performance'`, `setPixelRatio(1)` | `js/render.js` `createRenderer` l.223-229 | — | once |
| Canvas `#view`, CSS 100% of the window, `image-rendering: pixelated` | `index.html` l.17, `style.css` l.65-67 | drawing buffer = view size below | — |
| **View target** `rt` (colour RGBA8 + `DepthTexture` UnsignedInt), Nearest filter, `samples` 4 (high) / 2 (medium) / 0 | `render.js` l.235-236, `R.resize` l.268-296 | see §1.1 | every frame |
| Sun shadow map (one DirectionalLight, BasicShadowMap) | `sky.js` l.101-106 (size), `render.js` l.302-322 (cadence) | 2048² high/medium, 1024² low | every 2nd frame (`SHADOW_EVERY=2`, perf145; `?opt145=0` every frame) |
| Post pass (full-screen quad): depth outline (5 depth taps), colour grade, ordered dither/banding, vignette, fades → canvas | `render.js` `POST_FS` l.150-196, `R.render` l.343-347 | same size as view target | every frame |
| Portrait renderer (separate WebGLRenderer/context, 112² or 56²) | `main.js` l.139, `renderPortrait` l.2389 | 112x112 | only while a dialogue shows a speaker |
| Inventory preview / weapon icons / sanctuary / home scene (separate renderers) | `preview.js`, `weapons.js` l.3721, `online/sanctuary.js`, `homescene.js` | fixed small | only while their window is open |

No EffectComposer, no bloom chain, no FXAA/SMAA/TAA, no SSAO/SSR. Anti-aliasing = MSAA on the view target only (HIRES).
Fog = three's linear fog in the materials. Toon shading (MeshToonMaterial + ramp) with a shader patch (`render.js` l.84-99).

### 1.1 How the view is sized (`R.resize`, render.js l.268-296)

`LOOK = f` (pixel-art look, `px: 2`). With `dw,dh` = window CSS size × `devicePixelRatio`:

- **HIRES on** (default, `?hires=0` off) and quality tier ≠ low: the view is drawn at the screen's own device pixels,
  scaled down only if `dw*dh > HIRES.cap = 8.4e6` (`s = sqrt(cap/(dw*dh))`), with **4x MSAA (high) / 2x (medium)**.
  - 3840x2160 (8.29 MP) → **3840x2160, MSAA 4x**, post 3840x2160. Per frame: 8.29 MP x 4 samples in the view, a resolve,
    8.29 MP post with 6 texture reads, 4.19 MP shadow map every 2nd frame.
  - 3440x1440 (4.95 MP) → 3440x1440 MSAA 4x. 5120x2160 (11.06 MP) → scaled 0.871 → 4462x1883 MSAA 4x.
  - Roy's earlier "70 FPS on an RTX 5070" and "40-50 FPS at 4K" readings were taken with this pipeline (HIRES since perf145).
- **HIRES off or low tier**: the old grid, `k` device px per game px (k = 2, coarser while `(dw/k)(dh/k) > GFX.cap`):
  3840x2160 high → k=2 → 1920x1080, no MSAA; low → k=4 → 960x540; upscaled by the browser (nearest, CSS pixelated).
- The quality tier (`GFX`, render.js l.44-77) comes from the pause-menu setting or `auto` (`autoTier`: GPU string
  heuristics → high on a desktop RTX). In `auto` a governor (l.326-338) slides `GFX.load` (far grass, draw distance)
  from frame time; never pixels.

The game is therefore a **subtexel 3D pixel-art hybrid** at HIRES (native pixels, smooth floating transforms, pixel-art
textures with Nearest filtering, a post outline/banding pass), and a **low-resolution grid without camera snapping** on the
low tier / `?hires=0`. It is not a strict pixel-perfect pipeline.

## 2. Frame loop and subsystems

One `requestAnimationFrame` loop: `main.js` `loop()` l.1517-1757. No `setAnimationLoop`. Variable timestep (`dt` capped at
1/20 s, `clock.getDelta`), no fixed-step simulation. Frame cap `prefs.js frameDue` (launcher V-Sync on/off option).
Workers: `chunkworker.js` (chunk meshes, `chunkpool.js`), perfhud's refresh-rate worker. 19 `setInterval`s across js/ (none
per frame-critical; online heartbeats, autosave aside).

| Subsystem | Entry (per frame unless noted) | Files | Existing optimisations | Suspected test |
|---|---|---|---|---|
| Player | `p.update` l.1638 | `entities.js` Player | — | C, profile |
| Monsters | `for e of g.enemies e.update` l.1648; far wild ones every 4th frame | `entities.js` Enemy l.~1400, `pxfoes.js`, `monsterdb.js` | animLod `MOB_LOD`, rigbatch merged parts | D, C, fight15 |
| People (NPCs, townsfolk) | `animLod.step` + `animateRig` l.1676 | `animlod.js`, `models.js` animateRig l.2884, `folk.js`, `cast.js` | animLod (near 18 m every frame, 2nd/3rd beyond, none off screen) | C, city |
| Rigs batching | `renderHooks.pre/post` swap merged parts | `rigbatch.js` (748 l.) | merged still parts, LazyMat world matrices (perf164) | profile |
| Pixel-shade twins | `pxRig` per rig per frame | `render.js` l.120-135 | list cached by subVersion (perf164) | profile |
| World streaming | `g.world.update` l.1738 → `chunks.js` update | `overworld.js`, `chunks.js` (1964 l.), `chunkpool.js` | worker meshing, freeze of still nodes (`freeze.js`), keep radius (`reach.js`) | K, spikes |
| Static matrices | `Freezer` | `freeze.js` | matrixAutoUpdate off for still nodes | — |
| Shadows | three shadow pass in `renderer.render` | `sky.js` l.255-275 (box fitted to view, texel-snapped), `shadowmerge.js` (still casters merged), `render.js` cadence | every 2nd frame; merged statics | E, N, V1 |
| Culling | three frustum + `viewcull.js` rig cull | `viewcull.js` | rigs out of view skipped before matrix work | — |
| See-through | `seeThruTick` l.1721 | `seethru.js` (397 l.) | cached bounds (perf164), `rayfast.js` | profile |
| Effects | fx, cfx, hitFx, skillFx, fx2d, proj updates l.1679-1684 | `fx.js`, `fxbatch.js` (instanced particles), `pxfx.js`, `fx2d.js`, `projectiles.js` | instancing, two-sided split (perf164) | G |
| HUD / DOM | `ui.update`, `syncHud` l.1743, minimap 25/s l.1744, overhead tags (online) | `ui.js`, `main.js` syncHud l.1215, `maps.js`, `online/overhead.js` | write-on-change (perf164) | L |
| Cursor / hover | `overUIFrame` (once a frame), `hover.tick` raycasts | `mouseaim.js`, `hover.js`, `rayfast.js` | one elementFromPoint per frame (perf164) | profile |
| Camera | l.1689-1730 (follow, Hades spring, talk frames) | `main.js`, `camhades.js`, `camterrain.js` | — | V2B/V2C |
| Online | `g.rtFrame` l.1534 | `online/layer.js`, `realtime.js`, `authority.js` (shared monsters: one page runs each), `avatars.js` (+ `avlod.js`) | avatar LOD | M (not available) |
| Audio | `ambience`, `audio.js` | — | — | not profiled (no stack in top lists) |
| Perf tooling | F3 overlay | `perfhud.js` (GPU timer EXT_disjoint_timer_query_webgl2, refresh worker, verdict), `fpsmeter.js`, `netdiag.js` (F4) | — | — |

## 3. Previous performance work (do not redo)

| Pass | What | Switch |
|---|---|---|
| perf (31.10-04.11) | animLod, freeze.js, chunk worker, rigbatch, viewcull, fxbatch, shadowmerge, governor | `?animall`, `?nofreeze`, `?fullres` |
| perf145 | HIRES (native pixels + MSAA), shadow every 2nd frame | `?hires=0`, `?opt145=0` |
| perf158 | leaks (mastervil dispose, gpufree, folk, HP plates), rayfast, probe `tools/perf158.mjs` | — |
| perf164 | two-sided split, LazyMat, pxRig list cache, see-through cache, cursor once a frame, HUD write guards | `?opt164=0` |
| perfmd166 (this) | owner benchmark `js/perfbench.js` (Ctrl+Shift+F9) | — |

perf164's own profile (SwiftShader, 640x360) and open list: new monster kinds compiling, animation LOD for far rigs,
rigbatch `changed()` memo, ferry child matrices, see-through rebuild spread, allocations in maps.markers / heightAt /
townAt / fitRobes, soak leaks (pxart canvases from weapons.js, jobplaces sign textures, bone textures, shadowmerge
geometry), ~125 "Group" draws in a fight. These are re-measured in 03 and 06.

## 4. Measurement harness

- `tools/perf158.mjs` (scenes fight15, churn15, city, vil_*, pq, spikes, field155, soak; PROF=cpu|heap; TRACE; AB/REP
  interleaved A/B; EVAL), `tools/perf164_tree.mjs` (call tree of a saved profile).
- `js/perfbench.js` — the owner benchmark (environment + distribution + isolation A..N), also callable headless
  (`runBench(__g)`), used for `02_ISOLATION_RESULTS.csv`.
- `tests/perf166.mjs` — the benchmark puts everything back (same frame pixel for pixel), plus each opt166 saving.

## 5. What each graphics-quality tier changes (Roy 14.11: the target must hold on HIGH)

`render.js` TIERS + every reader of `GFX.tier` (grep `GFX.tier`, `GFX.castSmall`, `folkBudget`, `avlod`). Setting:
Settings > Graphics quality (auto | high | medium | low; auto picks a tier and slides `GFX.load` .5-1 by frame time).

| What | HIGH | MEDIUM | LOW | Where |
|---|---|---|---|---|
| View target (HIRES) | device pixels, **MSAA 4** | device pixels, **MSAA 2** | old 2-device-px grid, no MSAA | render.js R.resize |
| Sun shadow map | 2048², every 2nd frame | 2048², every 2nd frame | 1024² | TIERS.shadow |
| Small things cast shadows (grass, bushes, small rocks) | yes | yes | no | chunks.js casts() |
| Dense grass/flowers radius, density | 30 m, 1.0 | 22 m, .72 | 15 m, .45 | chunks.js l.1845 |
| Land draw radius | 112 m x 1.0 | x .9 | x .76 | chunks.js loadR |
| Town crowd (full figures within r / count; middle LOD) | 20 m / 14; 46 m / 46; **outline hulls + shadows** | 14 m / 8; 32 / 26; no hull, no shadow | 9 m / 3; 22 / 12 | folk.js folkBudget |
| Other online players at full detail | 10 (mid to 30 m), **shadows**, hulls | 7 (24 m), no shadow, hulls | 4 (18 m), no hull | online/avlod.js |
| Particle counts | x1 | x.8 | x.5 | pxfx.js fxCount |
| Vegetation shader, sky, night sky, monster ball subdivision, hair | full | full | cheaper (WP_LOW defines, coarser spheres) | chunks.js, worldpal.js, sky.js, foestyle.js, itemkit.js |
| Post pass | same | same | same | — |

So HIGH over MEDIUM: more grass round her, 10 % more land, more and more detailed townsfolk and players **with outline
hulls and sun shadows** (extra draws: each hull and shadow is its own draw), 25 % more particles, MSAA 4 instead of 2
(GPU only). These are CPU costs (draws, nodes) wherever people stand. Their per-tier cost on the field scene is in 03.

Measured per tier, field scene with 12 animals in view (`GFX=<tier> perf158 herd`, hires=0, one run each, opt166 on;
noise ±2-4 ms here):

| Tier | main-thread CPU ms/frame | draws (view + shadow) | triangles |
|---|---|---|---|
| HIGH | 20.3 | 110 (69 + 41) | 1.14 M |
| MEDIUM | 21.2 | 114 (73 + 41) | 0.88 M |
| LOW | 16.8 | 116 (77 + 39) | 0.77 M |

In the open field, HIGH and MEDIUM cost the same CPU within noise. The tier mostly changes grass triangles (a GPU
cost), and there are no townsfolk or players there for the HIGH-only hulls and shadows. In towns and with other
players about, HIGH adds draws (folk and avatar hulls and shadows): measure there before assuming the field number holds.
All later A/B runs in this pass use HIGH (the probe's default).
