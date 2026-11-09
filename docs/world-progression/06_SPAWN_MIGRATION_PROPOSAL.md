# 06 — Spawn migration proposal / what was built (lvl51)

Roy asked for the concept to be implemented ("work according to it"), so this is the applied change, not only a proposal. Safety spirit kept: additive, data-driven, one kill switch, reversible, no DB change, no player data touched.

## Switch and rollback
* `?lvl51=0` (one page) or the pref `cityLevels` (prefs.js, default true) turns off EVERYTHING in this branch: the city levels, the 12+ caves, their extra monsters, the aggression table and the +10% size. Off, every touched function returns its old value (`CP.lvl51On()` guards each call). `?lvl51=1` forces it on.
* No migration, no server change, no save change: levels are computed from the land at spawn time; nothing is persisted. Server-authoritative sharing is unchanged (the spot draws are seeded from the spot and the world clock; all pages use the same table, so they agree).

## What changed (files)
| area | files |
|---|---|
| city registry + field | `js/cityprofile.js` (new; table `CITIES`, `monsterField`, `campaignLift`) |
| online levels | `js/online/bestiary.js` `bandAt` (city level instead of the ring when on), `cityAt`, `caveOf` (12+), export of `CAVE` |
| campaign levels | `js/monsterdb.js` `baseLevelAt` (lift in the early cities' land), `caveConfig` (min 12) |
| spot ground | `js/online/mobspots.js` (no spot inside the Temple's footprint) |
| caves | `js/interiors.js` (monsters x1.5/1.45/1.4, `cave` flag) |
| aggression | `js/aggression.js` (new table), `js/online/mobs.js` (`sightOf`, `leashOf`), `js/entities.js` (cave aggro x1.15) |
| size | `js/monstersize.js` (new), `js/entities.js` (`boostType`, baseScale), `js/online/bestiary.js` (`kbH` of a row from the unboosted body) |
| pref | `js/prefs.js` (`cityLevels`) |
| tools/tests/docs | `tools/world_levels.mjs`, `tests/city_levels.mjs`, `docs/world-progression/*` |

## Old vs new (examples; `node tools/world_levels.mjs --old` for master)
Level 20-30 m out of the edge: Elaia 1-6 -> 9; Athens 7-11 -> 10; Piraeus -> 10; Temple -> 10. 250 m out: Elaia 4-5 -> 13, Athens 8-11 -> 13. 800 m: 11-16 -> 16-19. Corinth 17-21 -> 18, Thebes 26-30 -> 27 (the far towns keep their bands, the profile only adds the rings and the blend).

## Not done / proposed
* Transitional gates/passes at the seams (04), moving Starfall's lobby (05): need Roy.
* Shops, quests and boss-cave sites still read the area level (`onlineLevelAt`): unchanged on purpose (the shop ladder is balanced to it).
* The campaign follows only for the early cities' land (Val's home stays low: the campaign has no tutorial island). Everything farther in the campaign keeps its own 1-24 scale.
