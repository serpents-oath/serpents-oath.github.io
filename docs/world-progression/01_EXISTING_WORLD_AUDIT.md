# 01 — Existing world audit (lvl51, read-only, verified facts only)

Branch `lvl51` from master `babea91`. Everything below was read from the code or measured by script (`tools/world_levels.mjs`, node, no browser). Unknowns are listed at the end; no city name or coordinate is invented.

## Places (`js/terrain.js PLACES`, coordinates exist after `initTerrain()`; world half-width `HALF` = 5018 m)
47 entries: 1 home (elaia), 1 city (athenai), 8 towns (korinthos, thebai, delphoi, larisa, sparta, knossos, rhodos, pella), 26 villages, 10 landmarks (temple, heroes, acheron, library, omphalos, olympus, labyrinth, noreturn, gorgon, hesperides), 1 sea place (whirlpool). Each has `kind`, `r` (radius, m: Elaia 100, Athens 110, towns 60-85, villages 40-60, landmarks 30-70), `coast`, and 24 of them a `dock`. Positions are in `03_CITY_AND_ZONE_LEVEL_MATRIX.md`. The starting island (prote, `startisle.js`, levels 1-6, online only) is not in `PLACES` until run time; the campaign has the land but nothing on it.
* Roads: `terrain.js ROAD_PLAN`, 25 chains of place ids and waypoints (listed in 02). Sea: every coastal place links by sea to its three nearest coastal places (`monsterdb.js buildRegions`, cost x1.6 + 600 m); ferries are the in-game voyage (`ferry.js`, `?ferry=<place>`).
* Landmasses (flood fill, `cityprofile.js landOfCity`): one mainland with 29 table places, Crete with 4, and 13 single-town islands.

## Monster level model — campaign
* `rpg.js DANGER` / `monsterdb.js AUTHORED`: a hand-tuned danger number per place (elaia 1, athenai 3, korinthos 6, ... hesperides 24). `monsterdb.js buildRegions` runs Dijkstra from Val's birthplace (elaia) over roads and sea links, `recommendedLevel = round(.5 * distance level (1..24) + .5 * authored)`, never below the place you came through. `regionLevelAt(x, z)` is an inverse-square blend (d + 250) of those levels; `baseLevelAt` = max(region, story floor + (region - 1) / 2) (`progress.js CHAPTER_LEVEL` 1, 3, 6, 10, 14, 30, ...). The campaign tops out near 24.
* `monsterdb.js packLevels`: the pack's base level +/- a seeded spread inside the region band; a species with `fixedLv` (online only) keeps its level.
* `spawner.js REGIONS`: 20 regional species lists (attica, boeotia, delphi, corinth, lerna, ... hesperides) with density `dens` and `mix`; biome tables; `SP` ring 28-80 m, drop 140 m; `roadKeep` .2 within 25 m of a road. Elites by biome (`ELITES`).
* Aggression: all campaign monsters see on sight (`T.aggro` 9-18 m; `species/ai.js wantsFight`), `MOB_RULES` is online only.

## Monster level model — online
* `online/levels.js`: `ANCHORS` (one level per place, 4 .. 295), `onlineLevelAt` = inverse 4th-power blend (d + 150), the starting hamlet ceiling `startCap` (1-5 within 500 m of `START` (51, -476), still applied although the island is the start), island floor 100 (`ISLAND_MIN`), snow peaks and the map rim lift to 285. Read by shops, quests, boss-cave sites, sea packs.
* `online/bestiary.js`: 36 land `BANDS` (elaia 1-6 .. hesperides 285-295, peaks 150-300, isles 100-120) and sea bands; a ROW is a species with ONE fixed level (`ETYPES[row.id].fixedLv`); `bandAt(x, z, lvl, raw)` picks the band whose range is nearest the area level among the bands of the three nearest anchors; the 07.11 outer rings (`RING`: elaia 800 m, temple 700, athenai/piraeus 450; levels 11 -> 22, bands attica_out 12-16, attica_far 17-22) raise the level there. So before this branch: monsters at Elaia's gate 1-6, at Athens' gate 7-11, 12-16 beyond ~450-800 m.
* `online/mobspots.js`: a 52 m / 26 m grid of spots, keep .85 / .9, `TOWN_MUL` 1.4 (`r * 1.4 (+45 m for the big grid)` off every city/town/village/home), `SAFE` elaia 420 m (big spots only), `ROAD_CLEAR` 22; `fill()` also refuses within 35 m of `g.townAt`. `worldlife.js` / `worldlifeplay.js`: 103 scenes whose level is `bandAt` of the land.
* The island tutorial: `startisle.js` (`ISLE.LV` 1-6, `onIsle`); `bandAt` returns the elaia band on it.

## Caves and dungeons
* Ordinary caves: `poi.js planCaves` (by roads every ~470-730 m, and one per 760 m cell in the wild), campaign and online. Level: campaign `monsterdb.js caveConfig` = `baseLevelAt + 1` +/- 3 (`DUNGEON_SPREAD`); online `bestiary.js caveOf` (the band at the mouth, its cave dwellers first). Monsters: `interiors.js stock()`: 2-3 per chamber, 1-2 per grotto, up to 3 halls, a keeper + 1-2; online x1.5 .. x1.8 by tier (Roy 28.10). The den of Damalis (`poi.js planDen`, `minLv`) is the story's.
* Party dungeons (`online/dungeons/data.js`): rootbound 20-30 by stymphalos, kabeiroi 40-60 pylos, anemoi 80-100 rhodos, helike 120-150 kastoria, starfall 150-200 chios. Boss caves (`online/bosscaves.js BOSS_CAVES`, 16): kithairon 30 kirrha, orthrus 45 olympia, arachne 60 larisa, asterion 75 labyrinth, basilisk 90 rhodos, frostwyrm 105 dodona, sphinx 120 mykonos, antiphates 135 kastoria, python 150 samos, chimera 170 chios, hydra 190 mytilene, khalkotauros 215 hephaistia, enceladus 235 thera, medusa 255 gorgon, typhon 275 olympus, ladon 300 hesperides; placed where `onlineLevelAt` is nearest the boss level.

## Unknowns (not guessed)
* The unlock requirements per city (quest chain gates, ferry tickets) are not one table in code; the tier order was taken from the shop ladder, anchors, bands, dungeons and chapters.
* Per-species HP/damage/EXP: the game's own model (`pacing.js monsterStats`); not changed.
* No Supabase table stores monster levels or spawns (the server stores characters, EXP, caves' kills per cycle `cavecycle`); nothing here touches it.
