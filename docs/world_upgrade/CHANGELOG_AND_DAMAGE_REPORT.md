# World visual upgrade: changelog and damage report

Branch `worldvis`, base master 0e3fbf0. Roy 06.11 brief (`world_upgrade/SerpentsOath_Instructions.md`), Roy 07.11:
"finish everything, including the world graphics". The upgrade is now on by default. To roll back:
- one player: `?wvu=0`, or the pref `worldVisualUpgrade: false`
- everyone: set the default in `js/prefs.js` back to false

Off, nothing under `js/wvu/` runs and the game is exactly as before; the tests check this.

## 1. What was added

All of it is procedural geometry and painted canvases built at load. There are no model or image files and no new
network payload. Everything below is in `js/wvu/`.

| file | what |
|---|---|
| flag.js | the flag `worldVisualUpgrade`, `?wvu=`, and the measured UNITS |
| kit.js | asset contract, painted-texture painters (16 texels/m, five-tone ramp, seamless by construction), GeoSet merging |
| materials.js | 32 ground materials M09-M40 in one 128 x 128 x 32 texture array |
| terrain.js | the ground shader addition: per-vertex biome weights, one painted material per texel, ragged borders |
| water.js | the water family M01-M08, M35, M36, derived from `water.js`'s live shader |
| olive.js, trees.js | the 50 tree concepts (seven growth plans) and their placement in the world's vegetation |
| house.js, buildings.js | the 50 building concepts (one grammar, five families, one texture array) and their in-place fitting on the world's lots |
| column.js, kitpieces.js | the modular kit: Doric column (and ruined) plus 41 standalone pieces |
| ground.js, poc.js | the M28 cobbles patch and the Phase 1 proof-of-concept spot north of Elaia |
| registry.js, status.js, install.js | runtime registry, honest statuses, the installer main.js calls |

Tools and tests:
- `tools/wvu-lineup.html` gallery (views: lineup, trees, buildings, tile, water)
- `tools/wvu-materials.html` material sheet
- `tools/wvu-manifest.mjs` writes `docs/world_upgrade/ASSET_MANIFEST.json`
- `tests/wvu_poc.mjs`

Catalogue (real runtime assets, in the manifest):
- trees: 50/50, all integrated
- buildings: 50/50 built and validated; 11 integrated (7 of them seen on the current map)
- materials: 40/40 (32 integrated; 8 validated and not placed, for the reasons in BIOME_PLACEMENT_RULES.md)
- kit: 43 pieces (2 integrated, 41 validated)

## 2. What was replaced (flag on), in place

- **Ground.** The pattern layer of the ground shader: grass blades, sand ripples, rock slabs and snow become the painted
  materials. Unchanged: the world's colour map, road rims, river cliffs, wet sand and cloud shadows.
- **Water.** The look of every sea, river, lake, marsh, shore and frozen water. Unchanged: the water meshes, depths,
  flows, swimming and boats.
- **Trees.** The geometry of every vegetation kind but the grand oak and saplings. Unchanged: instances, positions,
  colliders, kinds, the Hamadryad rig, and the towns' tree positions.
- **Buildings.** The static look of the world's farmhouses, huts, market stalls and quay warehouses. Unchanged: lots,
  positions, turns, colliders, lights and moving parts. About 290 lots wear a concept.

## 3. Existing files changed

| file | change | behaviour with the flag off |
|---|---|---|
| js/main.js | 2 imports, 1 flag-gated call after `registerPOIs` | none |
| js/prefs.js | one pref `worldVisualUpgrade` (now default true) and a comment | none when false |
| js/chunks.js | 2 optional hook calls (`chunkHooks.made`, `chunkHooks.planted`), 2 exports (`chunkHooks`, `vegParts`) | none (hooks unset) |
| tests/chunk_worker.mjs | the plant comparison joins split cousin meshes when the upgrade is on | the old comparison |

At runtime, with the flag on, `installWorldVisualUpgrade`:
- swaps entries of chunks.js's vegetation geometry cache
- wraps four makers in `props.js PROPS` (farmhouse, hut, marketStall) and `citykit.js KIT` (warehouse); each wrapper calls
  the original maker and keeps its colliders
- appends one tag argument to those lots' `args`, so the prototype cache keeps one per concept
- adds the ground and water shader chunks

Nothing is written to save files, the server or the database.

## 4. Behaviour changes a player can notice (flag on)

1. The look of ground, water, trees and the four building kinds listed above.
2. Frame cost: trees cost more triangles (see PERFORMANCE_BASELINE_VS_AFTER.md); buildings cost fewer draws per lot.
3. Yard things beside a refitted building stand where the old building's colliders already were, so nothing new blocks
   a path. The game's own amphorae, hay bales and drying racks beside those buildings are now drawn as the concept's
   woodshed, crates, jars or rack.
4. A market stall keeps a different awning per kind (red, blue, ochre), but its wares are the B09 stall's generic goods.

## 5. What broke, and how it was fixed

| found | fix |
|---|---|
| first tree concepts far over budget (oak 17k tris, pine 5.5k) | cheap foliage masses, depth-1 branching, conifers rebuilt as open tiers |
| DARK lands drew bright green moss with purple patches | DARK maps to M20 ash in its own grey-violet |
| volcanic ground showed violet obsidian plates | volcanic flat rock → M20, steep → M39 with darker colours |
| Heroes' fields used lush garden grass | HEROES maps to the dry family (M10 / M18) |
| harsh beach ripple stripes, a too-wide pebble strip | patchy half-contrast ripples, a narrow ragged pebble strip |
| maroon blotches in forests, mustard olive groves | the vertex tint keeps brightness and only half of the hue swing |
| tree position test failed beside the PoC | the PoC lot clears trees there by design; those chunks are excluded from the comparison |
| building textures were sampled at 64 texels/m (texture repeat per metre, not per tile) | the building texture array samples 4 m layers: 16 texels/m as the art bible says; roof tiles read as tiles |
| a building cost 9-13 draw calls before town baking | one texture array, so one painted mesh per building (plus lit and steam bits) |
| the young olive, the world's commonest tree, at 3.9k tris | two tufts a branch tip: 2.9k |
| M39 (and M26) showed a seam at the 5 x 5 wrap | the rock shading deltas are taken on the torus |
| the steep road into the rock region (near 381, -1074) reads as cream and tan stripes | looked into, left as is: the stripes are the mountain's stair-cut terraces (each riser in the sun's shade), which the old road shows too, faintly; the road there is #M15 dirt path (not #M21 sand or #M25 gravel: rock weight is under .5 on that slope), and its brighter cream makes the terraces read stronger (row contrast .89 before, .84 after). Softening M15's patches changed nothing, so it was reverted. A fix (gravel or a flatter shade on road risers) is a look decision for Roy |
| `tests/chunk_worker.mjs` failed with the flag on: a kind's instances now stand in several meshes (cousins) | the test joins a kind's meshes back and compares the frames and tints as sets; flag off, the old byte comparison runs |

## 6. Rule Zero: left alone, needs Roy's decision

These would need a new lot, a moved object, or a change to a style Roy picked, so they were not done:

1. **Town buildings** (townhouse, insula, temples, stoa, theatre, walls, towers, gates, citadel) keep the town style Roy
   picked (CITY_STYLE 3). Fitting concepts B06-B20 onto them would change that pick.
2. **The other 39 building concepts** (temple house, bath, villa, keep, citadel, lighthouse, tavern, caravanserai,
   chapels and others) are built and validated but have no lot of their kind. Placing them adds buildings to the world.
3. **Shrines, windmills and forges** keep the game's model:
   - the shrine's offering anchor is used by play
   - the windmill's sails move
   - the forge has its fire and work spot
4. **Snow and desert families.** The current map has no house in the snow and no desert. B26 and B41-B43 are wired and
   will show if a lot is ever placed there; the desert family B31-B40 and M23 are kept for a desert region.
5. **Floors and docks** (M29-M32, M40) need building interiors and piers to be drawn with the new materials; those are
   the game's own pieces today.
6. **Market stall wares.** The B09 stall shows generic goods. Restoring the four ware kinds is a small follow-up if Roy
   wants them.
