# Orientation: north, the camera, W/A/S/D, the maps (08.11, final decision)

Roy: "If I press W I should go north ... all the paths on the map in sync: only at 45 degrees." Then, after the first attempt (camera turned straight): "The camera is NOT straight! The viewing angle must stay exactly as it was; the only thing to play with is the orientation of the MAP. The camera angle should be like MU ONLINE."

## 1. The decision

- **The camera stays exactly as it always was**: `g.cam.yaw = yawCur = PI/4`, pitch .98 (`js/main.js`). It stands south-east of her and looks north-west (the diamond view). The player cannot turn it (nothing writes `g.cam.yaw` after the start; only the see-through nudge and the free-camera edge pan read it). Everything that assumes that angle (the ground / water / far-isle / leaf shaders' pixel grid, master areas and villages layout, statue facing, cave camSide, spawner findSpot) is back to its original code, byte for byte (the earlier orient44 change to those files was reverted: `git diff 5bd4e31^1 -- js` shows no change in any of them).
- **The maps follow the camera**: the minimap and the big world map are drawn rotated by `VIEW_YAW` (`js/view.js`, = PI/4). On the screen W (screen-up) walks to the top of both maps, A left, S down, D right, W+A up-left, and so on: **map-up is the direction W walks, i.e. world north-west**.
- **True north (-z) is up-right** on both maps. Both carry a compass that says so: the minimap's ring N tab sits at the up-right with its letter upright; the big map's `.rose` has an arrow turned to north with an upright "N" at its tip.
- World coordinates, saves, online positions, the server, the roads and BUILD_ROUND are untouched. Only how the maps are drawn changed.

World axes: north = -z, east = +x (maps.js paintRaster, ui.js `toUV`). Keys: `input.js moveVector()` then `main.js worldMove()` turns by `yawCur`: W = (-sin yaw, -cos yaw) = (-.71, -.71) (north-west), D = (cos yaw, -sin yaw) = (+.71, -.71) (north-east).

## 2. How the maps are turned

Rotation by `rot = VIEW_YAW` in canvas terms: a world offset (dx, dz) from her lands at screen (dx cos - dz sin, dx sin + dz cos) (x right, y down). W's direction (-1, -1)/r2 becomes (0, -1): straight up. True north (0, -1) becomes (sin, -cos) = up-right.

- **Minimap** (`ui.js updateMinimap`): `rot = VIEW_YAW` (was 0). The terrain tile image is drawn with `x.rotate(rot)` at draw time (the cached `paintRaster` / local tile canvases are not re-rendered, only drawn turned). Every pin, the goal star, the followed quest's arrow, the rim-riding goal and quest arrows, and the party members and V's own waypoint (`partymap.drawMini`, `waypoint.drawMini`, handed `VIEW_YAW` by `maps.js drawMinimap`) are positioned through the same turn; their pictures are drawn upright (`blit`), nothing is rotated except the player arrow, which turns by `facing + rot` so it points where she faces. The hover label hit-test (`minimapTipAt`) works on the drawn positions, so it stays right. The N tab on the ring is `.north` turned by `rot` (`ui.setNorth`) with its letter counter-turned in CSS (`--nr`), so it is upright. The minimap does not follow camera swings (fixed `VIEW_YAW`, not `yawCur`): same rule as before ("the map does not turn with the camera"), just fixed at the camera's default.
- **Big map** (`ui.js openMap`): the map picture (`.mapworld`, the raster + fog) is turned about its centre: CSS `translate(box centre) rotate(VIEW_YAW) scale(s) translate(-iw/2, -ih/2)`. `M.ox, M.oy` are the top-left of the *turned picture's bounding box* (so `clampView`, `zoomAt`, drag and pinch work unchanged on that box); `minS` fits the box to the view. Two functions are the whole geometry: `M.at(u, v)` (map u,v in 0..1 to a view pixel) and `M.uvAt(x, y)` (the inverse). They are used for marker placement (`apply`), the quest-arrow pointer (`nextptr`), centring (`centerOn`), the popup anchor, the coordinate readout under the mouse (`map_coords`), the teleport-by-click (`onGround`), the player's marker (`updatePlayer`), and from other modules `waypoint.js` (right-click to place a mark, its marker) and `partymap.js` (party markers) through `#worldmap._M`. The markers are separate absolutely-placed DOM buttons (not inside the turned picture), so icons and their name labels stay upright and readable.
- **Player arrow and facing on the big map.** Her marker's rotation was `PI - facing` (north up); with the map turned it is `PI - facing + VIEW_YAW`, the same as the minimap's arrow, so it still points where she faces.
- Under a rotated map the corners of the square raster are empty diamonds' edges: the picture is a square turned 45 degrees inside the view; the parchment behind it fills the rest.

## 3. What was changed on the way (and what was reverted)

| place | now |
|---|---|
| `main.js`, `chunks.js`, `water.js`, `farisles.js`, `worldpal.js`, `interiors.js`, `spawner.js`, `online/masterarea.js`, `online/mastervil.js`, `online/statue.js` | **byte-identical to before orient44** (the camera and what is laid out in screen terms: untouched) |
| `js/view.js` | `VIEW_YAW = PI/4`; only the maps read it |
| `ui.js`, `maps.js`, `waypoint.js`, `online/social/partymap.js`, `style.css` | the map rotation, `M.at/uvAt`, compass |

The sun / shadow direction and the camera-relative look of the world are therefore exactly as before.

Side effects of turning the big map, fixed in `ui.js` / `style.css` (tests/mapicons.mjs went red on the turned layout until then; it is green again): (1) a town's trade row is screen-fixed under its sign, so on the turned map it landed on the next town's sign: a row that would sit on another place or row now stands above its sign instead, and a pin of it that still sits on something steps aside (`mapArrange`); (2) the spread ring has two more radii for crowded spots; (3) an icon's size for spacing is its larger side (a tall quest mark kept clear on its height); (4) with a mouse (`hover: hover`, `pointer: fine`) only the sprite of an icon takes the pointer, not its 44 px touch box, so a waystone 22 px from a quest no longer steals the quest's hover (touch keeps the whole box).

## 4. Tests

- `PORT=9811 node tests/orientation.mjs` (campaign and online): default yaw PI/4; real key presses (held 1.2 s from an open spot, the screen displacement over the last 0.5 s measured, so no start-up ramp or timing dependence) W/S/A/D/WA/WD/SA/SD move her up/down/left/right/diagonals on the screen; on the minimap a landmark world-north-west of her is straight above her arrow, north-east straight right, due north up-right; N marker at the up-right and upright; the big map does the same from its DOM markers; `at/uvAt` inverse; compass arrow up-right.
- `PORT=9793 node tests/minimap_north.mjs`: the minimap turns by VIEW_YAW only (never by camera swings), N marker rotation, picture identical at all camera yaws, the arrow turns with facing; after real W / S / A / D / WA / SD presses a fixed landmark moves the opposite way on the minimap and her own spot moves the same way on the big map.
- `node tests/roads_octilinear.mjs`: every road leg is a multiple of 45 degrees on the turned view (Part 2 finding below).
- Existing: `map_coords`, `map_marks`, `mapicons`, `map_icons`, `questmarks`, `mastervil_live`, `rogue_sneak_start`.

## 4. Part 2 (plan only, nothing changed): paths at multiples of 45 degrees

**Finding: the world's road network is already octilinear, and stays so on the screen.** Round 23 (`js/terrain.js` "roads in the eight directions", `octiRoad`) lays every road as straight runs in the eight world directions (24 authored chains in `ROADS`, ~60 legs), fitted to the old Catmull-Rom course within `ROAD_TOL = 30 m`, with 45-degree chamfers and a 24 m minimum run. `layRoad` is also what `addRoad` (online spurs) calls, so the four hall spurs go through `octiRoad` too. The camera is turned 45 degrees (PI/4) and the maps are turned by the same angle, so a world 8-direction run is a run at a multiple of 45 degrees on the screen and on the maps. `tests/roads_octilinear.mjs` turns every road polyline of the world (25 roads, 2268 segments) and an `addRoad` spur by `VIEW_YAW` and asserts every segment within 1 degree of a multiple of 45 degrees (worst deviation 0.000 degrees). Exceptions among roads: none. (On the *camera's* perspective picture the ground is foreshortened by the pitch, so 45 degrees on the ground is not 45 degrees of screen pixels; on the turned maps, which are flat, it is exactly 45.)

What is **not** octilinear (inventory):

| kind | where | authored / generated | angles now |
|---|---|---|---|
| town ring streets, lanes, wall lane | `poi.js` ~590-640 ('radial', 'organic' styles) | generated per town from a seeded plan, ~15 named towns plus random ones | circles and radial lines at any angle |
| town 'grid' streets (Piraeus, Larisa, Rhodos, Pella) | `poi.js` ~599 | generated, rotated to `th` = the first gate's road angle | octilinear if the gate's road is (it is, the roads are) |
| hamlet / village lanes and crowd paths | `poi.js` (`crowd.paths`, lane behind each ring ~370) | generated | any angle |
| master villages and areas | `mastervil.js`, `masterarea.js` | authored | axis aligned in screen terms (rotated by their own VIEW = PI/4) |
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

## Update 08.11 (Roy): north is up
The maps stay turned with the view so that map-up is the way W walks. The compass N now points straight up (north = the way W walks, i.e. world north-west in the x,z axes); it is only a label. Coordinates, saves and the x,z readout are unchanged.
