# Orientation: north, the camera, W/A/S/D, the maps (08.11)

Roy: "If I press W I should go north, S south ... all the paths on the map in sync: only at 45 degrees, so WA goes north-west."

## 1. How it was (before this change)

| thing | where | value |
|---|---|---|
| world axes | `js/maps.js` paintRaster, `js/ui.js` `toUV` (v = (z - z0) / (z1 - z0)) | **north = -z** (top of both maps), **east = +x**, south = +z |
| default camera yaw | `js/main.js` `g.cam.yaw / yawCur` | **PI/4** |
| camera position | `camOffset(yaw)` | look point + (sin yaw, ., cos yaw) * d: at yaw PI/4 it stood **south-east** and looked **north-west** |
| keys | `input.js moveVector()` (up = y -1) then `main.js worldMove()` turns it by `yawCur` | W = screen up = world (-sin yaw, -cos yaw) = **(-.71, -.71) = north-west**; D = (cos yaw, -sin yaw) = (+.71, -.71) = north-east. W+A (screen up-left) = due west, etc. |
| minimap | `ui.updateMinimap` (`rot = 0`, "north is always up", minimap_north test) | fixed north up; the player arrow turns with her facing; the N marker never turns |
| big map | `ui.js openMap` | fixed north up; player arrow rotated by facing |

So the screen was a diamond view of a north-up map: the minimap's up was **not** the screen's up. The two were 45 degrees apart.

Can the player rotate the camera? **No.** Nothing in the game writes `g.cam.yaw` after the start (no key, no mouse drag, no pref). Only the free-camera edge pan (Settings > Camera, `edgePan`) and the see-through nudge (`TF.yaw`, a temporary swing round a wall) read it. The yaw code is general (everything uses `yawCur`), but 45 degrees was a constant of the look.

## 2. What it is now

`js/view.js`: `VIEW_YAW = 0` is the single place for the default yaw. The camera now stands **south** of her and looks **north**: screen up = north (-z), screen right = east (+x).

- W north, S south, A west, D east; WA north-west, WD north-east, SA south-west, SD south-east, exactly the map's directions.
- The minimap and the big map were already north up, so they are now exactly the screen. A landmark due north draws above her, due east to her right.
- Minimap with a turned camera (not reachable by the player today): unchanged rule - **the minimap stays north up**, the N marker and the picture do not turn (the existing minimap_north test keeps holding). The big map stays north up. Her arrow shows her facing.
- World coordinates, saves, online positions, the server: untouched. Only the view and what is laid out "in screen terms" changed.

### Everything that assumed the old 45 degrees (and what was done)

| place | assumption | change |
|---|---|---|
| `main.js` cam init | yaw PI/4 | `VIEW_YAW` |
| `chunks.js` GROUND_FS `r` | pixel grid on the screen's axes ((x - z), (x + z)) * .7071 | `GLSL_SCREEN()` of view.js (identity at yaw 0) |
| `water.js` `r`, `pw`, `pfw` | same grid, and back to world | `GLSL_SCREEN / GLSL_UNSCREEN` |
| `farisles.js` vegetation clumps | same | `GLSL_SCREEN * 1.41421` (same density) |
| `worldpal.js` `wpLeaf` | leaf scales on the screen's axes | right/up vectors from `VIEW_C/VIEW_S` |
| `wvu/terrain.js`, `wvu/water.js`, `wvu/materials.js` | use `r` of the above (a comment says "fixed at 45 degrees") | nothing to change in code; comment only in this doc |
| `online/masterarea.js` `VIEW` | master areas laid out round the origin, the gate toward the camera | `VIEW = VIEW_YAW` (same look on screen, the gate is south) |
| `online/mastervil.js` `VIEW` | village concepts authored in screen terms, `lay.rotation.y = VIEW` | `VIEW = VIEW_YAW` (same look on screen). The four job trailers/halls are in the same file (`jobplaces.js` has no camera constant) |
| `online/statue.js` | statue faces the camera (3 places), fallback side "away from camera" | `VIEW_YAW` |
| `interiors.js` cave `camSide` | cliffs toward the camera stand lower | camera direction from view.js |
| `spawner.js findSpot` | do not spawn far "up" the screen | camera direction from view.js |
| `story.js` x3, `quests.js` | `g.cam.yaw ?? Math.PI / 4` fallbacks | untouched: `g.cam.yaw` is always set, the fallback never runs |
| `terrain.js` roads | "eight directions V walks" | unchanged: world 45-degree runs are screen 45-degree runs at any yaw that is a multiple of 45 degrees |
| `tests/` | `minimap_north`, `mouse_aim` set yaws themselves | unchanged, pass |

Not touched, and independent of the yaw: marks (lean by `yawCur`), aim assist, death camera, free-camera pan, see-through, joystick (all use `yawCur`), the intro/story camera shots (they read `g.cam.yaw` live).

Known and accepted: the sun/shadow direction is a world constant, so lit and shaded faces of buildings now appear turned 45 degrees on the screen compared with before. Not changed (no ask).

## 3. Test

`PORT=9811 node tests/orientation.mjs` (campaign and online, headless): real key presses W, S, A, D, WA, WD, SA, SD move her within 20 degrees of north/south/west/east/diagonals (-z is north); the camera's projection puts due-north above her and due-east to her right; the minimap draws a due-north landmark above her arrow and a due-east one to the right; the big map does the same from its DOM markers; the minimap stays north up with a turned camera.

## 4. Part 2 (plan only, nothing changed): paths at multiples of 45 degrees

**Finding: the world's road network is already octilinear.** Round 23 (`js/terrain.js` "roads in the eight directions", `octiRoad`) lays every road as straight runs in the eight world directions (24 authored chains in `ROADS`, ~60 legs), fitted to the old Catmull-Rom course within `ROAD_TOL = 30 m`, with 45-degree chamfers and a 24 m minimum run. `layRoad` is also what `addRoad` (online spurs) calls, so the four hall spurs (`jobplaces.js` ~102; the den's "goat track" is the same call that ends 55 m short) go through `octiRoad` too. Before this change that was 8 *screen* directions only because the yaw was 45 degrees; now world 8 directions are screen 8 directions at yaw 0 too. So the roads and the keys agree.

What is **not** octilinear (inventory):

| kind | where | authored / generated | angles now |
|---|---|---|---|
| town ring streets, lanes, wall lane | `poi.js` ~590-640 ('radial', 'organic' styles) | generated per town from a seeded plan, ~15 named towns plus random ones | circles and radial lines at any angle |
| town 'grid' streets (Piraeus, Larisa, Rhodos, Pella) | `poi.js` ~599 | generated, rotated to `th` = the first gate's road angle | octilinear if the gate's road is (it is, the roads are) |
| hamlet / village lanes and crowd paths | `poi.js` (`crowd.paths`, lane behind each ring ~370) | generated | any angle |
| master villages and areas | `mastervil.js`, `masterarea.js` | authored | axis aligned in screen terms (rotated by VIEW_YAW) |
| start isle paths, circle of the masters | `online/startisle/build.js`, `content.js` | authored | authored in screen terms |
| river courses, coast | `terrain.js` | not paths | n/a |

### Plan if Roy wants the rest

1. **Streets.** Generate each street as a polyline, then snap: replace a curved street by a chain of runs in 8 directions with the same end points (the `octiFit` / `octiWays` helpers already do exactly that for roads: reuse them with a tolerance of ~6 m instead of 30 m). Ring streets become octagons (8 runs, `radial` towns), lanes snap to the nearest of 8 directions with a short chamfer at the joint. House lots are placed against the street lines (`lots`), so the lot placement code must run after the snapping or houses will overlap the new lines.
2. **Hamlet lanes / crowd paths.** Same helper; the crowd walkers follow `crowd.paths`, so they follow the new lines for free.
3. **Authored places** (master villages, start isle): already screen axis aligned, check only.
4. **Save / online consistency.** The town plan is a pure function of the world seed (`poi.js` seeded `R()`), no street is saved; so a saved world just re-plans with the new code. Danger is on the online side: the geometry (street lines, house lots, quest spots such as the hall pads, merchant stalls, `crowd.idle`) must come out **identical on every client and the server's idea of positions** (the server knows no streets, it checks distance bounds only, no server change needed) - requires deterministic float code (the helpers are pure JS math, same on all clients) and the same code version on all clients (BUILD_ROUND already forces that).
5. **Caches.** Chunk caches (`chunkpool`, the terrain worker and the minimap tiles / painted world map `maps.js` raster) are built from the road index; the persisted pieces in IndexedDB (if any: check `chunk_worker` test and `maps.js` raster cache key) need a version bump so old painted maps do not show the old curves. The roads in `T.roads` do not change, so terrain heights and bridges are untouched.
6. **Quest spots on roads.** `roadAt()` / `nearestRoad()` users: statue spot (`statue.js`), hall spurs, spawn spots, `quests.js` ring spots. Moving *streets* inside towns can shift a few quest/NPC spots by up to a street width (4-6 m); each user of `S.streets` must be re-checked. Roads between places do not move, so cross-country quests are unaffected.

### Risks
- Houses/props placed against old curved streets overlap the new straight ones (highest risk; needs a placement pass after snapping).
- Octagonal rings look less round at the 4-6 m scale; towns may read as stiffer (art decision).
- Online: different code versions between clients give different streets: positions of idle NPCs differ (cosmetic only, the server holds no street data).
- Painted-map caches stale after the change.
- Perf: snapping runs at world build time only (< 50 ms per town expected).

### Effort
Roads and hall spurs: **0** (done). Town streets (ring/lane/grid): ~2 days including the lot-placement pass and visual checks of ~15 towns. Hamlet lanes and crowd paths: ~0.5 day. Tests (street angles all multiples of 45 degrees, houses clear of streets, deterministic across two runs): ~0.5 day. Total ~3 days, mostly visual QA.
