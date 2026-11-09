# 02 — City progression graph and tier registry (lvl51)

Source of truth in code: `js/cityprofile.js` (`CITIES`). Everything here is the table as built; it is data, not hidden formulas.

## How the tiers were derived (anchors, all existing)
1. The shop ladder `js/online/pacing.js SHOP_TIERS` and `js/online/levels.js TIER_TOWNS`: elaia 1-8, athenai 6-16, korinthos 14-24, thebai 22-34, delphoi 32-44, sparta 42-54, larisa 52-64, knossos 62-76, pella 74-88, rhodos 86-100.
2. The online area-level anchors (`levels.js ANCHORS`) and the bestiary bands (`bestiary.js BANDS`): each town already has a band (Attica 7-11, Isthmus 17-21, Lerna 21-24, ... Hesperides 285-295). A and B of a city follow its band (A = the band's low end, B = band top + 3..7).
3. The party dungeons (`dungeons/data.js`: 20-30 Stymphalos, 40-60 Pylos, 80-100 Rhodes, 120-150 Kastoria, 150-200 Chios) and the 16 boss caves (`bosscaves.js`, 30-300, each `near` a place).
4. The campaign chapter order `progress.js CHAPTER_LEVEL` (1, 3, 6, 10, 14, 30, ...) and the road plan `terrain.js ROAD_PLAN` (below).
Unlock requirements per city (quests, ferry tickets) were not found as a single table in code; the order above is the intended route. Open question for Roy: confirm the tier of Elaia/Athens/Piraeus/Temple (all tier 1 here) and that heroes/acheron are route landmarks, not hubs.

## Tiers
| tier | cities (id) | player band (intent) | doorstep (monsters 20-30 m out of the edge) |
|---|---|---|---|
| 0 | prote island (tutorial, `startisle.js`) | 1-10 | 1-6, untouched |
| 1 | elaia, temple, athenai, piraeus (+ route landmarks heroes, acheron) | 10-25 | 9-10 (rule: 7-15); heroes 12, acheron 15 |
| 2 | korinthos, epidauros, argos, stymphalos, thebai | 20-35 | 17-27 |
| 3 | kirrha, delphoi, omphalos, library, naupaktos, olympia | 30-50 | 32-45 |
| 4 | sparta, gytheion, pylos, iolkos, larisa, trikka | 45-65 | 46-61 |
| 5 | knossos, chania, labyrinth, zakros, dion, pella | 65-85 | 65-79 |
| 6 | rhodos, dodona | 85-110 | 86-101 |
| 7 | naxos, kos, mykonos, kastoria, noreturn | 105-135 | 108-128 |
| 8 | samos, ithaca, chios, kerkyra | 145-180 | 146-172 |
| 9 | mytilene, hephaistia, thera | 185-245 | 186-230 |
| 10 | gorgon, olympus, hesperides | 250-300 | 250-285 |

Full table with coordinates, landmass, A-B and ring levels: `03_CITY_AND_ZONE_LEVEL_MATRIX.md`.

## Graph (verified: `terrain.js ROAD_PLAN`, 25 chains; sea links `monsterdb.js buildRegions`: every coastal place links to its 3 nearest coastal places by sea)
Roads (land): elaia-temple-heroes-acheron; elaia-athenai; athenai-piraeus; athenai-korinthos; athenai-thebai; thebai-delphoi-omphalos; delphoi-library; delphoi-kirrha; thebai-larisa; larisa-dion-olympus; delphoi-dodona-kastoria; korinthos-argos-sparta; sparta-pylos-olympia-korinthos; chania-knossos-labyrinth; larisa-iolkos; dion-pella; larisa-trikka; kirrha-naupaktos; argos-stymphalos; argos-epidauros; sparta-gytheion; knossos-zakros.
Landmasses (flood fill of dry land, `cityprofile.js landOfCity`): the mainland holds 29 of the 45 table cities; Crete holds knossos/chania/labyrinth/zakros; every other place is a single-town island (hephaistia, mytilene, hesperides, chios, ithaca, mykonos, samos, naxos, kos, noreturn, thera, rhodos, gorgon). Between landmasses there is no road: a voyage.

## Seams (where two cities of different tier are close)
Close pairs with a large tier gap are the places where a level step is unavoidable without moving a town: larisa-dion (52 -> 75 in 1.1 km), thebai-delphoi (26 -> 36 in 0.7 km), argos-sparta (21 -> 46 in 1.0 km), larisa-trikka, athenai-thebai, delphoi-dodona, dodona-kastoria. They exist in master's anchors too (see 04). They are listed, not hidden.
