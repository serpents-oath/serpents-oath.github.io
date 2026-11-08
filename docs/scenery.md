# Early-area scenery (Roy, 08.11: "waterfalls and interesting geography in the first areas, so there is somewhere to look")

Nine features in the early country (Athens/Attica, Elaia's fields, the Piraeus coast, the temple, the early roads). Same in the campaign
and in BETA ONLINE: every position is a constant, the land is built inside `initTerrain` (so the chunk worker, which replays `init`, holds
the very same ground), nothing is random at run time.

Files: `js/sceneryland.js` (the land: pure numbers, no three.js), `js/scenery.js` (the look: one `world.addFeature` per feature, built within
190 m, disposed beyond), `js/terrain.js` (4 hooks), `js/poi.js` (`registerScenery(g)`, and the sound polylines join the river loop),
`tests/scenery.mjs`.

## Positions (world metres; every feature faces south-east, the way the camera looks from)

| id | what | x, z | footprint discs | ground | nearest road (clear gap) | nearest place (gap) |
|---|---|---|---|---|---|---|
| templefalls | one 7.5 m cliff step, white sheet, 1.7 m plunge pool, mist, foam | 885, -600 | 3 | 6.3 | 23 m | temple 143 m |
| athenscascade | two 3.8 m steps down to a small pool and a 15 m lake | 628, -282 | 4 | 9.9 | 46 m | athenai 145 m |
| kallithea | slot gorge, 6.6 m deep, brook in its floor, rope bridge (a deck) | 560, -80 | 4 | 7.9 | 32 m | athenai 83 m |
| olivehill | 14 m hill with terraces, dry-stone walls, olives, cypresses, lookout bench and shrine; two ramps | 880, -86 | 1 | 7.3 | 25 m | elaia 118 m |
| aqueduct | ruined arched aqueduct on a ridge, one bay fallen | 748, -520 | 4 | 9.8 | 25 m | temple 65 m |
| seastack | 12.5 m rock pillar in the shallows; a natural arch on the shore at 409, 313 | 404, 346 | 2 | sea | 104 m | piraeus 49 m |
| giantplane | the old plane (24 m) on a low mound with rocks and a bench | 962, -322 | 1 | 6.1 | 19 m | temple 52 m |
| grotto | cut face in a knoll with a rock porch, dark mouth, glowing crystals | 412, 160 | 1 | 2.6 | 43 m | piraeus 42 m |
| hotspring | travertine basin, 0.9 m deep, steam | 905, -248 | 1 | 8.3 | 28 m | temple 62 m |

Gaps are from the footprint disc to the nearest road sample (3 m apart) and to the nearest place's yard. The online spur roads
(`jobplaces.js`, laid after the land) were checked too: the marathon spur runs along x ~ 1000 (the hot spring was moved off it), the grove
spur passes 19 m from the temple falls.

## How each is made

- **Land.** `sceneryHeight(x, z, h)` is the last step of `heightAt` before flats/cuts: it takes the ground `roadHeight` gives and reshapes it
  inside a feature's footprint only (a lerp with a smooth fade). Roads are untouched: the ground on every road is identical to the land without
  the scenery (tested, 1e-6, all roads, online spurs included). `buildClear` keeps crags away from the footprints.
- **Water.** `sceneryWater` is asked first by `waterAt` / `waterLevelAt`: plunge pools, the streams on the cliff terraces, the gorge brook and
  the spring hold their own level (shallow, wadeable except the lake pool and gorge brook, which are deep enough to swim), so chunk water,
  map painting, `World.depthAt`, swimming and poi dry-checks agree.
- **Falls.** Terraces and a pool per step (`bowl`: bed to the rim, a berm outside; ground lower than the water is dammed up near the rim, so
  there is no jump). The cliff is steeper than anyone climbs (World.walkable climb 1.35); she walks round the wing to the top. The sheet
  is a ribbon geometry hugging the cliff with two stepped (9 fps) scrolling textures (16 x 48 texels of white/pale-blue streaks), a foam patch,
  spreading rings, mist and droplet sprites, boulders. One draw per layer, no lights, no shadows.
- **Cost.** Beyond 140 m the animated group is hidden and `update` returns at once. The low gfx tier drops the second sheet and the droplets (4 sprites
  per fall against 18) and some rings/mist. Measured: `update` 0.001-0.007 ms a frame near, 0.00003 ms far; the falls are 2 078 triangles;
  `heightAt` 2.3-2.5 us with the scenery against 2.0-2.9 us without (noise).
- **Placement.** `g.claims` entries (tagged `scenery`) keep planners, spawner, fences and vehicles out; `chunks.reserve` keeps wild trees out.
- **Sound.** Each falls/gorge/spring lists `sound` polylines; `poi.js riverIndex` appends them to the rivers, so the existing river loop plays
  near them (no new audio asset).
- **Map.** No vista marks: the world map already paints the new water through `waterAt`, and an extra icon would crowd the mapicons checks.

## Tests
`PORT=<free> node tests/scenery.mjs` (campaign and online): 74 checks - nothing placed (all of `g`, towns, lots, claims, places, story sites)
inside a footprint or moved by more than 2 cm, all roads and place rings unchanged, pools walkable and monotone, cliffs unclimbable, olive
ramps climbable, gorge deck crossable, dry spots dry, worker heights equal `heightAt`, cost, far hide, low tier, no page errors, campaign =
online for the scenery's own ground (the grove spur bends the verge of the temple falls by <= 0.25 m outside its inner half, which the test
leaves out).
