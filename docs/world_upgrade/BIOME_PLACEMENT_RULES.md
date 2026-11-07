# World visual upgrade: biome placement rules

Where each concept appears in the world when the flag is on. The game's own world plan always decides placement:
biomes (`terrain.js biomeAt`), chunk vegetation (`chunks.js`), settlement lots (`poi.js`) and roads. The upgrade never
adds, moves or removes a tree, building, road, NPC, door or quest anchor. It changes what an existing thing looks like,
in place. Statuses per id are in `ASSET_MANIFEST.json` (written from `js/wvu/status.js`).

## 1. Ground (`js/wvu/terrain.js`, materials `js/wvu/materials.js`)

Each chunk vertex carries its biome family weights, taken from the chunk's own biome grid (`Chunk.Bm`), the town ground
and the crop fields. Per screen texel the ground shader picks one painted material by weight plus a soft noise, so a
biome border is a ragged painted edge a few metres wide and never a blur.

| world surface (biome / condition) | material |
|---|---|
| MEADOW | M09 grass, with M13 clover patches |
| OLIVE | M09 or M10 (wet or dry half by noise) |
| SCRUB, HEROES fields | M10 dry grass, with M18 cracked earth patches |
| FOREST, PINE | M11 forest floor, with M12 moss patches |
| GARDEN (start isle, Hesperides) | M14 flowered grass |
| MARSH | M17 swamp mud (and some M09) |
| FARM, outside the laid-out fields | M19 |
| crop fields: orchard, pasture, fallow / wheat, barley / ploughed, vineyard, kitchen garden | M09 / M10 / M16 |
| town ground (`terrain.js townGroundAt`) | M16 packed earth |
| VOLCANIC (ground and flat rock), DARK lands (in their own grey-violet) | M20 ash |
| VOLCANIC steep rock and cliffs | M39 |
| ROCK, flat / steep | M26 / M27 |
| SNOW | M33 (bluer on steep slopes) |
| sea beaches (within 18-30 m of the coast) | M22 |
| sand away from the sea (dunes inland, lake beaches) | M21 |
| sea waterline and river banks on sand (a narrow ragged strip) | M24 pebbles |
| roads: lowland / over rock / over snow | M15 / M25 / M34 |
| town paving (streets, squares, quays) | M28 cobbles |

Kept but not placed (`validated`):
- M23 desert: the map has no desert.
- M29-M32 temple, house and courtyard floors, M40 docks: these are building interiors and piers, which the world draws
  with its own pieces.
- M37 and M38 lava: there is no lava in the world, and painting it would show a hazard that does not exist.

## 2. Water (`js/wvu/water.js`, derived from `water.js`'s live shader)

| condition (from the water mesh's depth and flow attributes) | material |
|---|---|
| sea 1.5 - 8 m deep | M01 crescent wavelets |
| sea shelf under 1.7 m | M02 turquoise bands and a sun-net |
| sea deeper than ~8 m | M03 navy steps and long swell lines |
| every river | M04 clear teal over a pebbled bed |
| rivers with flow > 1.1 | M05 white water |
| lakes (still water above sea level) | M06, lily pads on the shallows |
| water in the MARSH biome | M07 murky, duckweed |
| every sea and lake shore | M08 lace foam band |
| water lying in the SNOW biome | M35 thick ice, M36 thin ice in the shallows |

## 3. Trees (`js/wvu/trees.js installTrees`)

Every kind of the world's vegetation keeps its instances: same positions, rotations, scales, colliders and kinds. The
test compares instance sums per chunk with the flag off and on. Each kind's geometry becomes its concept, normalised to
the old kind's height:

| world kind | concept | world kind | concept |
|---|---|---|---|
| olive, olive2 | T01 | ancientolive / ancientolive2 | T02 / T03 |
| twisted / twisted2 | T04 / T48 | cypress, cypress2 | T05 |
| cypresses, ancientcypress | T06 | cypresses2 | T07 |
| stonepine / stonepine2 | T08 / T10 | pine | T09 |
| blackpine | T11 | plane | T13 |
| titan / titan2 | T49 / T14 | laurel | T15 |
| fig / fig2 | T17 / T18 | fruit / fruit2 | T21 / T22 |
| palm / palm2 | T26 / T27 | fir, titanfir | T28 |
| holmoak | T29 | oak | T30 |
| poplar | T32 | willow / willow2 | T33 / T46 |
| thin | T34 | acacia | T35 |
| dead / dead2 | T37 / T36 | snowfir / snowfir2 | T39 / T40 |

Local cousins: in a given chunk some instances of a kind are split out to a sibling concept, chosen by the chunk's biome
and a hash. Positions and colliders are unchanged.
- fruit: two of T19-T25 per chunk; T43 in GARDEN
- oak in FOREST: one in ten becomes T31 (autumn)
- pine on ROCK or SCRUB: T12 (juniper)
- laurel: T16 in GARDEN, T44 (golden) in HEROES
- olive in GARDEN: half become T45
- poplar in MARSH: T47
- dead and twisted: T38 (burnt) in VOLCANIC; T50 (Hades cypress) in DARK, for a third of the dead
- towns' green planting (poi.js `green_` features): fruit becomes T41, T42 or T43; olive becomes T45

Not replaced: the grand oak (it drives the Hamadryad rig) and saplings.

## 4. Buildings (`js/wvu/buildings.js installBuildings`)

The world's lots of four kinds wear a concept fitted in place:
- Same lot, position, turn and colliders. The test compares every settlement's colliders with the flag off and on.
- Same lights and anything that moves.
- The concept is sized to the lot's main collider.
- Each of the lot's other colliders gets a yard thing standing for it: a woodshed, a rack, a jar, a barrel or crates.

| lot type (poi.js / citykit.js) | inland | by the sea (coast < 40 m, under 12 m high) | in the snow (SNOW or above 96 m) |
|---|---|---|---|
| farmhouse (by seed 1/2/3) | B03 / B02 / B04 | B04 / B21 / B21 | B41 / B43 / B42 |
| hut | B05 | B21 | B41 |
| marketStall | B09 | B26 | B09 |
| warehouse (harbour quays) | B22 | B22 | B22 |

On the current map this places B02 (42 lots), B03 (39), B04 (43), B05 (98), B09 (98), B21 (8) and B22 (11). No market
stall stands by the sea and no house stands in the snow, so B26, B41, B42 and B43 are wired but not seen.

Kept as the game draws them (Rule Zero): townhouses, insulae, temples, city walls, towers, gates and citadels, in the
town style Roy picked (CITY_STYLE 3). Also windmills (their sails move), forges, shrines (their offering anchor) and every
story or quest building. The other 39 concepts and the modular kit are built and validated but not placed. Placing them
means new lots in the world, which is Roy's decision (see CHANGELOG_AND_DAMAGE_REPORT.md).
