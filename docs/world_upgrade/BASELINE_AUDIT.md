# World visual upgrade: baseline audit (Phase 0) and Phase 1 report

Brief: Roy, 06.11, `world_upgrade/SerpentsOath_Instructions.md` (Phases 0 and 1 only in this round).
Branch `worldvis`, from master `0e3fbf0`. Everything below was read from the repository or measured in it; "inferred"
marks a conclusion that is not written in code or docs.

## 1. Checkpoint and rollback

- **Checkpoint:** master `0e3fbf0` (the repo is under git; Roy's local copy is synced from it, so that commit is the
  known-good build). Nothing of master is rewritten here; the work is on branch `worldvis`.
- **Feature flag `worldVisualUpgrade`:** `js/wvu/flag.js`. `?wvu=1` turns it on, `?wvu=0` off; without the parameter the
  pref `worldVisualUpgrade` (prefs.js, default `false`, no settings button yet) decides.
- **Off = the game as before.** With the flag off the only things that run are an import of the new modules (no side
  effects at import) and one more key in the prefs defaults. Checked: `tests/wvu_poc.mjs off` (no `wvu` object in the
  scene, the water is the game's own material, the installer did not run) and the draw-call/triangle counts at the
  spot, master vs flag off (section 7).
- **Rollback:** per region: each upgraded region will be its own installer step behind the flag (Phase 3 plan); whole
  feature: the flag; code: revert the branch's commits (they touch 3 existing lines in main.js, 1 in chunks.js, 2 in
  prefs.js; everything else is new files).

## 2. Rendering stack

| What | Where | Notes |
|---|---|---|
| three.js r180, plain ES modules | `js/three.module.min.js` | no bundler in dev; esbuild bundles for releases (`launcher/build/build-content.mjs`) |
| Low-res target + post | `render.js` | look `f` (default): exact 2 css px per game px; depth outlines, banded colour, worldwide colour grade (sat 1.36, con .2); `outputColorSpace` linear (textures meant as-is must be `NoColorSpace`) |
| Materials | `models.js mat()`, `props.js bake()` | MeshToonMaterial + 4-step ramp (`toonRamp`); props bake per material; `worldpal.js paintWorld` paints vertex-coloured toon materials with the world's 5-tone ramp (cool violet darks, warm lights) |
| Textures | none on disk | every texture is painted on a canvas at runtime (props.js city tiles 64 px / 4 m, pxart.js character atlases); the brief's "albedo maps" are therefore procedural canvases here too |
| Ground | `chunks.js` ground shader | vertex colours (biome palettes) + per-pixel procedural shader (grass blades, sand ripples, rock strata, roads, town paving `aPave`, river banks); no texture maps |
| Vegetation | `chunks.js` + `treekit.js` | merged vertex-coloured geometry, instanced per chunk, `VEG_FS` leaf/bark surfaces, wind sway (`SWAY_VS`), tall trees by `aY` |
| Water | `water.js` | one surface per chunk with per-vertex depth / flow / river coords; animated shader: depth bands, wavelets, caustics, river streaks, shore foam, sky reflection, night; far plane for open sea |
| Sky, weather, day/night | `sky.js`, `skydome.js`, `weather.js` | one game hour = 10.6 s; uniforms shared with the water (`withSky`) |
| Perf tooling | `tools/perf.mjs`, `perfhud.js` (F3) | draw calls, triangles, render CPU; the machine here has no GPU (SwiftShader), so ms are CPU-only and noisy |
| GFX tiers | `render.js` GFX (auto/high/medium/low) | low tier swaps cheaper leaf shading (`WP_LOW`) |

Art style (from the game and DESIGN.md): stylised "3D pixel art": low-poly toon shapes rendered at low resolution with
outlines, painted pixel surfaces in a 5-tone ramp, saturated but earthy palette, white marble, terracotta, bronze. The
reference sheets' "micropixel" look fits it if textures stay at the game's texel density (section 5) and in its ramp.

## 3. World, zones and streaming

- **Coordinates:** 1 unit = 1 m; x east, z south, y up; world square HALF = 5018 m (`terrain.js`); everything
  deterministic from seeds.
- **Terrain:** `terrain.js` heightfield from coast SDF, ranges, rivers, lakes, roads; journal of edits
  (`addFlat`, `addPave`, `addTownGround`, `addCut`, decks, canals, fields) replayed in the chunk worker.
- **Chunks:** `chunks.js` + `chunkworker.js` + `chunkpool.js`: 64 m chunks, 2 m vertex step, ground + water + plants per
  chunk; `chunks.reserve(x, z, r)` keeps wild plants off a spot.
- **Features:** `overworld.js addFeature({id, x, z, r, build})`: lazily built near the player (towns, sites, landmarks);
  `build` returns `{root, colliders, lamps}`; colliders go to `collide.js`. The upgrade's placements use this.
- **Biomes:** 16 codes in `terrain.js B` (SEA, BEACH, MEADOW, OLIVE, FOREST, PINE, SCRUB, ROCK, SNOW, MARSH, DARK, GARDEN,
  VOLCANIC, HEROES, FARM, ROAD) + 6 special zones (`ZONES`: heroes, gorgon, hesperides, thera, lemnos, prote).
- **Online:** the same world; positions server-authoritative (Supabase realtime); scene decoration is client-only, so
  cosmetic assets never touch the network (none of the Phase 1 code does).

## 4. Map inventory

- **Places (`terrain.js PLACES`, 47):** 1 home port (Elaia, walled), 1 city (Athens), 8 towns (Corinth, Thebes, Delphi,
  Larisa, Sparta, Knossos, Rhodes, Pella), 26 villages (Piraeus, Kirrha, Dion, Dodona, Olympia, Pylos, Argos, Chania, Naxos,
  Mykonos, Hephaistia, Mytilene, Ithaca, Thera, Samos, Iolkos, Kastoria, Kerkyra, Trikka, Naupaktos, Stymphalos,
  Epidauros, Gytheion, Chios, Kos, Zakros), 10 landmarks (Temple of Athena, Road of Dead Heroes, Acheron confluence,
  Forgotten Library, Omphalos, Olympus, Labyrinth, Island of No Return, Last Island, Hesperides), 1 sea place (Maelstrom).
  Plus wilderness hamlets (poi.js) and, online, the starting island Prote (`startisle.js`, `online/startisle/`).
- **Geography:** mainland + Crete + 30 blob islands; 8 lakes, 6 rivers (+ canals); 25 road links (`ROAD_PLAN`).
- **Towns (`poi.js planSettlement`):** walled towns (big >= 2: Elaia, Athens, towns, Piraeus) get streets of town houses
  (`props.js makeTownhouse` -> `gHouse` / `hHouse` in the chosen city style, default Hellenistic painted), agora,
  temple (enterable), stoas, harbour (citykit.js); villages get rings of houses (`townhouse` / `hut` / `farmhouse` /
  `cycladicHouse`) round an earth square, farmhouses at the edge, fields (`planFarmland`), pens, windmills, towers.
  House doors are not enterable (only `spots.doors` where folk stand); enterable buildings are the temples.
- **Interiors (`interiors.js`):** procedural caves per cave seed (`g.caves`, 15-minute shared cycles online), temple halls;
  online dungeons (`js/online/dungeons/`: Keteios, Kabeiroi, Anemoi, the deep dungeons, bosses).
- **Realms (`portals.js`):** the Underworld behind the Island of No Return; sealed gates at Olympus and the Hesperides.
- **NPCs / quests:** shopkeepers and roles per settlement (`npcs.js`, poi.js), side quests anchored to places and roles
  (`quests.js`, e.g. Piraeus has three), story beats (`story.js` claims ground via `g.claims`), spawner regions
  (`spawner.js`), roaming bosses, giants, knights, Hamadryad oaks.
- **Trees:** v23/v31 species in `chunks.js` (oak, olive, cypress, stone pine, pine, fir, plane, palm, willow, fruit,
  acacia, dead, giants...) and the 06.11 kit (`treekit.js`: sapling, fig, laurel, twisted, holm oak, poplar, ancient
  olive, ancient cypress); towns plant via `citykit.js buildTrees`.

## 5. Units (measured; constants in `js/wvu/flag.js UNITS`)

| Constant | Value | Evidence |
|---|---|---|
| PLAYER_HEIGHT_UNITS | 1.85 | DESIGN.md: humanoids about 1.85 tall, root at the feet |
| DOOR_HEIGHT | 2.0 (w .95) | props.js `gdoor` 2.0-2.1 m; the court house's street door 2.0 x .95 |
| ROAD_WIDTH | 6.6 | chunks.js ground shader paints packed road where `roadAt` < 3.3 m |
| TREE_HEIGHT_RANGE | 1.7 .. 21.5 | treekit.js sapling 1.7, ancient cypress 21.5; wild olives ~2.8, oaks ~4.5 |
| TERRAIN_TEXEL_DENSITY | 16 texels/m | props.js city textures (64 px per 4 m); the camera (main.js `camDist`: fov 30, 29 m, pitch .98, 2 css px per game px) shows 19-23 game px per metre at 720p, so a texel is 1.2-1.4 game px |

## 6. Phase 1 spot

Searched (scratch probe, kept in this report): shore 160-1000 m from Elaia's centre, 16-34 m from the waterline, dry and
flat (under .7 m over 8 m), more than 14 m from any road and more than 22 m beyond every settlement lot's reservation,
every story claim, and 50 m beyond every place's radius. Two spots qualify; the nearer is **x 1098.7, z -394.8**, 220 m
north of Elaia's centre, outside its walls, 155 m from the nearest road. No NPC, quest anchor, door, road, spawn point
or lot was moved or reskinned: no existing village house had a footprint, door and ground that a new house could take
over without moving something, so the Phase 1 brief's "otherwise place in free space" applied.

## 7. Performance baseline (measured)

`tools/perf.mjs`, headless Chromium with SwiftShader (software GL, no GPU), 1280x720, machine load 25-35 on 4 cores
(other agents running). Draw calls and triangles are exact; the millisecond columns are CPU time on a loaded machine and
only rough. Roy's F3 on his PC is the real GPU figure.

| Scene | Draw calls (shadow) | Triangles (incl. shadow) | Programs | Render ms (min) |
|---|---|---|---|---|
| Town: Elaia centre, campaign, 15:00 | 257 (133) | 0.58 M | 80 | 11.4 (7.9) |
| Forest: 230 m from Larisa, campaign | 110 (50) | 1.29 M | 62 | 8.3 (2.3) |
| Online: Elaia, lvl 40 | 324 (166) | 0.63 M | 88 | 37.6 (6.6) |
| Coast: the Phase 1 spot, campaign, master | 87 (33) | 0.80 M | 64 | 4.2 (1.3) |
| Coast: the Phase 1 spot, campaign, flag off | 87 (33) | 0.80 M | 64 | 4.5 (1.1) |
| Coast: the Phase 1 spot, campaign, flag on | 115 (46) | 0.57 M | 64 | 4.0 (1.7) |
| Coast: the Phase 1 spot, online, flag off | 84 (34) | 0.76 M | 70 | 7.2 (2.3) |
| Coast: the Phase 1 spot, online, flag on | 118 (50) | 0.54 M | 69 | 8.5 (3.3) |

Flag off matches master exactly (calls, triangles, programs). Flag on at the PoC spot: +28 to +34 draw calls (the house
is 10 merged meshes, one per material, plus the columns, olives, cobbles and their shadow passes), fewer triangles (the
wild trees and grass the yard reserves away were heavier than the new pieces), no new shader program in campaign (the
water material replaces the old one). Phase 3 must merge per lot or atlas the house materials before towns get many
houses (see Risks).

## 8. Existing tests that guard the world

`chunk_worker.mjs` (worker vs page terrain), `trees.mjs` (tall trees, Hamadryad), `v31_world.mjs`, `city_exits.mjs`
(roads out of every town), `startisle_*.mjs` (online starting island), `see_through.mjs`, `npc_overlap.mjs`,
`seraph_draws.mjs`, `perfhud.mjs`, `map_marks.mjs`, `questmap.mjs`. New: `tests/wvu_poc.mjs`.

## 9. Integration points for the upgrade

| Need | Hook (existing) | How the upgrade uses it |
|---|---|---|
| Buildings in towns | `props.js PROPS` makers, `poi.js MAKER(type)` / `buildLots` | Phase 3: a flag-gated maker per lot type that returns the new building with the same footprint, door spot and collider shape; lots, NPC spots and doors stay where poi.js put them |
| Trees in the wild | `chunks.js vegGeometry / Chunk.plant / Chunk.grove`, `treekit.js` | new species as geometry in the same format (`vegParts()`), swapped per kind behind the flag; same materials, wind, colliders |
| Trees in towns | `citykit.js buildTrees` | the same kinds, nothing new to wire |
| Ground materials | `chunks.js GROUND_FS_BODY` (`aMat`, `aEdge`, `aPave`) | per-biome painted patterns in the shader (one program, no texture fetch per biome) or a small texture array for the ones that need it (M29-M32 tiles); flag-gated define |
| Paved patches | `terrain.js addPave` / town ground | Phase 1 laid M28 as a draped mesh (no terrain journal change); Phase 3 can paint `aPave` areas with the M28 texture instead |
| Water | `water.js Water.mat` | Phase 1 derives a material from the live shader (`js/wvu/water.js`); Phase 3 widens it, adds M03-M07 by depth / river / marsh |
| Placement | `overworld.js addFeature`, `chunks.reserve`, `collide.js` | as in Phase 1 (`js/wvu/poc.js`) |
| Registry | new `js/wvu/registry.js` + `docs/world_upgrade/ASSET_MANIFEST.json` (`tools/wvu-manifest.mjs`) | an id is `generated` only when the registry builds it |

## 10. Risks

- **main.js / poi.js / chunks.js are shared hot files** (other branches: mastervil, masterboss, fx2d, masterlooks).
  The upgrade keeps its code in `js/wvu/` and touches those files with one-line flag-gated hooks.
- **CPU-bound render submission:** every new building material is a draw call per settlement cluster; the kit merges per
  material (B01: 10 draws). Phase 3 must merge per town (as props.js bake does) or the town scenes grow by hundreds.
- **No real GPU here:** shader cost (water, ground) cannot be measured in the sandbox; needs Roy's F3 per phase.
- **Seams and shimmer:** painted textures must stay at 16 texels/m with nearest-magnify + mipmapped-minify (done in
  `kit.js`); the ground shader's patterns already step by screen pixel.
- **The 140 concepts are concept art:** no image-to-3D or 3D-generation tool is available in this environment, so every
  asset is procedural code. That is real geometry, but each concept is an interpretation, not a reconstruction.
- **Online parity:** the same world builds online; any building swap must keep collider shapes (server checks nothing
  cosmetic, but players collide client-side) and NPC spots (online shops, guild, bank are anchored to town spots).
- **Release / anti-cheat:** new files under `js/wvu/` enter the content package; the release's signed
  `game-manifest.json` lists every file (hercules/README.md), so they are covered when Roy builds a release; nothing to
  register by hand (inferred: not tried, no release was built).
- **Story sites and quests** read places, roles and `g.claims`, never building meshes; a skin swap is safe as long as
  lots and spots stay. Caves and dungeons are separate realms, unaffected by overworld skins.

## 11. Phase plan, Phases 2-5, in batches (each a few hours for one agent)

Order: kit first (everything reuses it), then the materials the whole world shows, then towns region by region.

**Phase 2: production (all behind the flag, gallery + tests, no world placement yet)**
1. Kit A: column family (Ionic capital, half, cracked, fallen drums), lintel, pediment, stair block, plinth, marble
   platform, colonnade assembler using snaps. 2. Kit B: walls (plaster, ashlar, castle segment, crenellation, gate arch,
   courtyard arch), roof ridge/tile modules, door, shutters, balcony split out of B01. 3. Kit C: props (amphora, jar,
   barrel, crate, awning, fences, torch, brazier, banner, well, bollard, rope, plank, signpost, lamp, rubble, altar,
   shrine pedestal, statue plinth, fountain, mosaic panel).
4. Trees A: olive/cypress/pine families T03-T10 (Sacred, Twisted, Slender/Old/Coastal Cypress, Stone/Dark/Windswept Pine).
5. Trees B: T11-T25 (cedar, juniper, plane x2, laurel x2, fig x2, almond, pomegranate, citrus and orchard set: one
   fruit-tree skeleton, five fruit/blossom skins). 6. Trees C: T26-T40 (palms, fir, oaks x3, poplar, willow, myrtle,
   acacia, thorn, dead, burnt, snow pine, frosted cypress). 7. Trees D: T41-T50 (planter, temple garden, blossom, golden
   laurel, silver olive, swamp willow, riverbank poplar, cliff tree, giant sacred oak, Hades cypress) + LOD rule per size.
8. Buildings A: B02-B10 Mediterranean civilian from the kit. 9. Buildings B: B11-B20 fortified (modular wall sections,
   gate width checked for mounts). 10. Buildings C: B21-B30 harbour (dock heights at water level). 11. Buildings D:
   B31-B40 desert. 12. Buildings E: B41-B50 snow (roof snow geometry, warm windows at night).
13. Materials A: M03-M07 water (deep, river, rapids, pond, swamp) in the water shader by depth/flow/biome.
14. Materials B: M09-M27 ground (grasses, earth, mud, sand, gravel, rock) as painted patterns in the ground shader,
   each tested 5 x 5. 15. Materials C: M29-M40 (marble, mosaic, ceramic, clay, snow, ice, lava, ember, obsidian, dock).
   Each batch ends with: registry entries, manifest regenerated, gallery page, `wvu_*` test, per-asset budgets.

**Phase 3: integration, one region per batch (flag on per region, `?wvu=1`)**
16. Attica coast: Elaia surroundings, Piraeus, Athens' outskirts (not Elaia's walled centre first). 17. Elaia and Athens
   centres (town houses skinned in place: same lot, door spot, collider). 18. Peloponnese towns. 19. Central Greece and
   Thessaly. 20. Islands (Cyclades, Dodecanese, Crete). 21. Special zones (volcanic, Gorgon, Hesperides, Heroes road,
   underworld realm). 22. Online starting island Prote (online only) after the campaign regions pass.
   Each batch: before/after captures from the game camera, `city_exits`, `npc_overlap`, `chunk_worker`, `trees`,
   `startisle_*` where relevant, quest-marker check, perf A/B at the region's busiest spot.

**Phase 4: polish** 23. Palette pass across regions (one ramp), day/night and weather on every new material (wet roofs,
   snow, night windows). 24. Foliage wind sheltering near walls, shore foam round rocks and docks, wear and small props.

**Phase 5: regression and rollback** 25. Full test sweep campaign + online per region, perf A/B per region (draw calls,
   triangles, CPU ms here; GPU ms from Roy's F3), per-region rollback switch kept, damage report.

## 12. Phase 1 delivered (this round)

All procedural in code: no model files, no image files, no external tools. There is no image-to-3D or 3D-generation
tool in this environment, so the reference sheets were used as art direction only.

| Id | What | File | Triangles / draws |
|---|---|---|---|
| B01 | Village house: rubble socle, plaster walls, ashlar quoins, modelled tile gable roof, annex with lean-to roof, blue door (2.0 x .95) in a stone frame, windows with open shutters, bougainvillea, pots, bench; 2 box colliders; door anchor | `js/wvu/house.js` | 2976 / 10 |
| T01 | Young olive: recursive branch skeleton, silver-green tufts at the twig ends, trunk collider | `js/wvu/olive.js` | 3884 / 1 |
| T02 | Ancient olive: hollow bole of four wrung stems, burls, wide crown | `js/wvu/olive.js` | 7476 / 1 |
| kit | Doric column: 20 flutes, entasis, necking, echinus, abacus, stylobate; LOD; snaps foot/top | `js/wvu/column.js` | 1272 / 4 (both LOD levels) |
| M28 | Cobblestone road: 4 m seamless tile (16 texels/m), draped patch mesh | `js/wvu/ground.js` | patch only |
| M01/M02/M08 | Calm sea wavelets, shallow caustic net, lace shore foam on the game's water shader | `js/wvu/water.js` | shader |

Kit base: `js/wvu/kit.js` (painter on a torus in the world's 5-tone ramp, texture/material cache, geometry sets merged per
material, asset contract with colliders / anchors / snaps / meta). Registry `js/wvu/registry.js`, manifest generator
`tools/wvu-manifest.mjs`, gallery `tools/wvu-lineup.html` (lineup, 5 x 5 tile, water), test `tests/wvu_poc.mjs`.
