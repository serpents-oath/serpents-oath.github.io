# World visual upgrade: art bible

The rules every asset under `js/wvu/` follows. They come from the brief (section 2) and from the game's own look,
which the upgrade has to fit and not replace: three.js r180 drawn into a low-resolution target, toon shading with a
4-step ramp, dark outlines, and the world palette in `js/worldpal.js`.

## 1. The look in one line

Ancient Greece in 3D micropixel: real 3D shapes with clear outlines, painted in small clusters of colour from one shared
five-tone ramp. No photo textures, no noise, no blur, and no big Minecraft cubes.

## 2. Scale (measured, `js/wvu/flag.js UNITS`; 1 unit = 1 m)

| constant | value | from |
|---|---|---|
| PLAYER_HEIGHT_UNITS | 1.85 | DESIGN.md humanoids |
| DOOR_HEIGHT / DOOR_WIDTH | 2.0 / .95 | props.js town doors |
| ROAD_WIDTH | 6.6 | chunks.js ground shader (roadAt < 3.3) |
| TREE_HEIGHT_RANGE | 1.7 - 21.5 | treekit.js sapling to ancient cypress |
| TERRAIN_TEXEL_DENSITY | 16 texels / m | props.js city textures; at the game camera 1 texel is about 1.2 - 1.4 game pixels |

Every builder reads these constants. Every door in the 50 buildings is the game's door height; the tests check it.

## 3. Palette and shading

- **Tones.** Every texture is painted from `kit.js tones(hex)`, which applies the world's five-step ramp (`worldpal.js TONES`):
  cool violet darks and warm lights. A material is one base colour and its five tones, never a free gradient.
- **Shading.** `MeshToonMaterial` with the game's `toonRamp()` (4 steps). The game's outline and shadow passes apply as
  usual. Metalness and roughness are not used, as in the rest of the game.
- **Families** (buildings sheet 03; keep each family's palette and do not mix them):
  - civilian: white or ochre plaster, terracotta tile, blue doors and shutters, rubble socle, ashlar trim
  - fortified: dressed grey stone and dark stone, crenels, red banners
  - harbour: plaster and brown planks, nets, ropes, lanterns
  - desert: adobe and sandstone, flat roofs, domes, striped awnings
  - snow: logs and dark stone, steep roofs under snow, warm lit windows
- **Lit things.** Lanterns, braziers and lit windows use the basic `glow` material (#ffc066). It is not shaded, so it looks
  the same by day and by night. The game's own lamp lights (`lot.lamp`) still do the lighting.
- **Ground.** In the ground shader the painted texture takes the hue of the game's biome colour at reduced strength
  (`terrain.js wvuTint`, hue swing halved). The ground keeps the world's colour map and takes the material's pattern.

## 4. Texture rules

- Each texture is painted on a canvas at 16 texels/m. All painters (`kit.js Pix`) work on a torus, so every texture tiles
  with no seam by construction. The tests check the 5 x 5 repeat (M28) and the material sheet checks all of them.
- Detail is small deliberate clusters (`Pix.patch`: a disc with a ragged one-pixel rim), never per-pixel noise.
- Sampling: nearest when magnified (crisp texels) and trilinear mipmaps when minified (no shimmer or moiré at a distance),
  with anisotropy 4. Ground textures are a 128 x 128 x 32 `DataArrayTexture` with mipmaps.
- UVs are in metres (`GeoSet` box mapping: u along the face, v up; 'top' for roofs and floors), so texel density stays
  the same on every face of every building.

## 5. Geometry rules

- Real 3D. Trees have trunk, limbs and foliage masses; buildings have socles, walls, cornices, modelled roof tiles (cover
  pipes and courses), framed doors and windows, columns and towers. No billboards and no picture of a concept.
- One draw call per material: `GeoSet` merges each building's parts per material. In towns, `poi.js buildLots`
  bakes the static lots per material, as it already does for the game's props.
- Budgets (tested in `tests/wvu_poc.mjs`):
  - trees: 7,000 tris and 1 draw (12,000 for the two titans, 8,000 for T03)
  - buildings: 6,000 tris and 16 draws before baking
  - kit pieces: 3,000 tris and 8 draws
- Collision is a proxy (`colliders`): one box per block and one circle per tower or trunk, never the render mesh.
- Pivot at ground contact, the front faces +z, and the socle runs .6 m below ground so slopes never show a gap.
- Anchors: `door` is the threshold, facing out, on the ground. Snaps: where kit pieces join (column top and foot, wall
  ends, the foot of a stair).

## 6. Greek, not generic fantasy

- Civilian places: limestone, plaster, terracotta, marble, olive and cypress, amphorae, blue shutters.
- Fortified pieces are dressed Greek stone with crenels: no gothic arches or spires.
- Fantasy colour only where the world is already mythic: the Hades cypress in the Gorgon's dark lands, the golden laurel
  in the Heroes' fields, the burnt trees on the volcanic isles.
- Nothing modern: no signs, glass or metal fittings beyond iron hoops and lamps.

## 7. Day, night and weather

The upgrade does not change the game's sky, light or weather systems:
- Painted materials take the game's sun, ambient and fog like every other toon material.
- The water family is derived from `water.js`'s own live shader, so the day-night cycle, rain ripples and reflections
  still drive it.
- Snow and ice appear only where the world already has snow (the SNOW biome).
