# World visual upgrade: visual QA

How the upgrade was checked, what passed, and how to check it locally. All runs were headless Chromium with SwiftShader
on a shared machine.

## 1. Automated: `tests/wvu_poc.mjs` (PORT=<port> node tests/wvu_poc.mjs [kit tile water manifest off on])

217 checks; final run 217 / 217. The one failure on the first full run (M39's 5 x 5 seam) was fixed: the rock's shading
deltas were not wrapped on the torus.

| group | what it proves |
|---|---|
| kit | Every id in status.js has a real runtime asset. All 50 trees, 50 buildings and 43 kit pieces build within budget (tris, draws). Every tree has a trunk collider and a height in the game's tree range. Every building has colliders, a door anchor on the ground in front of its door, the game door height, and a height from 2 to 16 m. |
| tile | All 32 ground materials (M09-M40) repeat 5 x 5 with no seam: the wrap edges differ no more than the interior edges, at 128 px. |
| water | The upgraded water is built from the game's water shader, with no shader or page errors. |
| manifest | ASSET_MANIFEST.json is up to date; 50 / 50 / 40 ids; every id past `planned` is in status.js, and only those. |
| off (`?wvu=0`) | No installer ran and nothing of js/wvu/ is in the scene. No chunk carries the ground attributes, the water is the game's own, the trees are the game's own shapes and no house lot is refitted. |
| on (default) | Ground materials are on every standing chunk. Every tree kind wears its concept and cousins split out; every tree stands where it stood with the same colliders. Every built farmhouse, hut, stall and warehouse wears its concept and keeps the game's own colliders exactly. Every house lot is where it was (type, place, turn), and settlements built in both runs have the same colliders. The water is upgraded, the PoC door anchor is on the ground, and no lot, place, road or NPC is near the PoC spot. |

## 2. Existing tests that guard the world (flag on by default)

See section 5 for the results of `tests/trees.mjs`, `tests/chunk_worker.mjs`, `tests/city_exits.mjs`,
`tests/startisle_existing.mjs` and `tests/startisle_spawns.mjs`.

## 3. In the running game, region by region (before / after)

Previews `previews/wvu-final-1.png` to `wvu-final-4.png`: the same spot, the same hour (15:00) and the game camera,
`?wvu=0` against the default. `previews/wvu-final-assets.png` shows the gallery of all 50 buildings, 50 trees and the
kit. Checked on each:

| region (spot x, z) | checked |
|---|---|
| Elaia town (1152, -181) | cobbled squares, stalls with awnings, no prop moved, NPCs where they were |
| farms (1100, -28) | ploughed fields, farmhouse concept on its lot, woodshed where the old woodshed collider was |
| harbour (525, 292) | quay warehouse B22, shelf water bands, foam at the quay |
| meadow (1070, 271), olive groves (1252, -181) | grass and clover; dry and wet halves; olives |
| forest (-373, 36), pine (110, -907) | forest floor and moss, oaks with an autumn one in ten, tiered conifers |
| river (323, -215), marsh (-206, -690) | teal river over pebbles, white water, murky marsh water, poplars |
| rock (381, -1074), beach (1128, -413) | flat and steep rock, gravel mountain road; beach sand, pebble strip, lace foam |
| Heroes' fields (979, -983) | dry grass, cracked earth, golden laurels |
| Gorgon's dark lands (1035, 2525) | grey-violet ash, Hades cypresses, no green moss |
| Thera (2777, 1818) | volcanic ash, dark cliffs, burnt trees, no violet plates |
| Hesperides (-4646, -2020) | flowered grass, garden laurels and olives, fruit trees |
| Olympus summit (-1090, -4000) | snow (bluer on steep slopes), snow firs |

Environmental checks (brief section 10):

| check | result | how |
|---|---|---|
| doors buried in ground | no | the door anchor is tested on the ground; the socle runs .6 m under it for slopes |
| floating trees | no | same instance matrices as the flag off (tested) |
| clipping into NPCs | no | building visuals sit inside the lot's own colliders, which are unchanged |
| blocked roads | no | no collider was added or moved (tested per settlement) |
| closed portals, doors, quest anchors | untouched | the upgrade does not touch their code or objects |
| holes between water and shore | no | same water meshes; only the material changed |
| stretched textures | no | UVs in metres at 16 texels/m on every face |
| duplicate city buildings | no | only existing lots are refitted, in place |
| missing asset behaviour | falls back | each installer part is in a try/catch; a missing shader anchor leaves the game's own look |

## 4. Known visual limits

- The tree concepts have no far LOD; at the far edge of the view they are the same geometry, as before.
- The market stalls' wares are generic goods (the awning colour still varies by the stall's kind).
- Lit windows and lanterns use an unshaded glow and look the same by day and by night.
- Fog and weather apply as on the rest of the world.
- On steep stair-cut slopes the road (M15 dirt path) shows the terraces as cream and tan stripes: the old road shows
  them too, more faintly (sheet 3, the rock row; CHANGELOG_AND_DAMAGE_REPORT.md section 5).

## 5. Results log

2026-11-07, branch `worldvis` at the final commit, flag on by default (`js/prefs.js`), headless Chromium with
SwiftShader, one run at a time:

| test | result |
|---|---|
| tests/wvu_poc.mjs (kit, tile, water, manifest, off, on) | 217 / 217 |
| tests/chunk_worker.mjs | 45 / 45 (the plant check joins a kind's cousin meshes when the upgrade is on) |
| tests/trees.mjs | 26 / 26, 0 errors (the Hamadryad's grand oaks untouched) |
| tests/city_exits.mjs | 28 / 28 |
| tests/startisle_existing.mjs | 12 / 12 |
| tests/startisle_spawns.mjs | 9 / 9 |

tests/wvu_poc.mjs: 217 / 217.
