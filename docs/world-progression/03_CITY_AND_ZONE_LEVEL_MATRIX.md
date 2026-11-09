# 03 — City and zone level matrix (lvl51)

Generated from the real `bandAt` (`node tools/world_levels.mjs --csv`). Levels are the median monster level on land 30 / 250 / 800 / 1200 m out of the town's edge over 16 directions (a direction on the sea or on another landmass is skipped; the 1200 m column of an island town can read an off-city fallback). `anchor A-B` is the city's outdoor anchor (`cityprofile.js CITIES`). "Before" for the early towns: Elaia 1-6, Athens 7-11, ring 12-16 from ~450-800 m, 17-22 from ~900 m.

| city id | name | kind | landmass | tier | anchor A-B | doorstep (30 m) | outskirts (250 m) | wilderness (800 m) | frontier (1200 m) | bestiary band | x, z |
|---|---|---|---|---|---|---|---|---|---|---|---|
| elaia | Elaia | home | mainland | T1 | 8-21 | 9 | 13 | 16 | 100 | attica | 1152, -181 |
| temple | Temple of Athena | landmark | mainland | T1 | 9-21 | 10 | 13 | 19 | 33 | attica | 853, -376 |
| athenai | Athens | city | mainland | T1 | 9-23 | 10 | 15 | 26 | 31 | attica | 351, -176 |
| piraeus | Piraeus | village | mainland | T1 | 9-22 | 10 | 14 | 17 | 24 | attica | 505, 235 |
| heroes | Road of Dead Heroes | landmark | mainland | T1 | 11-17 | 12 | 17 | 31 | 31 | heroes | 878, -1004 |
| acheron | Confluence of the Acheron | landmark | mainland | T1 | 15-20 | 16 | 22 | 36 | 54 | acheron | 914, -1460 |
| korinthos | Corinth | town | mainland | T2 | 17-24 | 18 | 25 | 31 | 35 | isthmus | -682, 270 |
| epidauros | Epidauros | village | mainland | T2 | 17-24 | 18 | 23 | 27 | 37 | isthmus | -429, 934 |
| argos | Argos | village | mainland | T2 | 21-27 | 22 | 26 | 43 | 45 | lerna | -803, 1004 |
| stymphalos | Stymphalos | village | mainland | T2 | 24-30 | 25 | 28 | 40 | 41 | stymph | -1129, 602 |
| thebai | Thebes | town | mainland | T2 | 26-33 | 27 | 34 | 38 | 47 | boeotia | -602, -1179 |
| kirrha | Kirrha | village | mainland | T3 | 31-38 | 32 | 38 | 37 | 43 | kirrha | -1261, -317 |
| delphoi | Delphi | town | mainland | T3 | 36-43 | 37 | 39 | 43 | 43 | parnassus | -1229, -853 |
| omphalos | The Navel of the World | landmark | mainland | T3 | 36-43 | 37 | 39 | 43 | 43 | parnassus | -1365, -763 |
| library | The Forgotten Library | landmark | mainland | T3 | 40-47 | 39 | 40 | 45 | 47 | parnassus | -1315, -953 |
| naupaktos | Naupaktos | village | mainland | T3 | 40-47 | 40 | 44 | 47 | 45 | library | -2252, -179 |
| olympia | Olympia | village | mainland | T3 | 44-50 | 44 | 47 | 43 | 45 | elis | -2158, 1004 |
| sparta | Sparta | town | mainland | T4 | 46-54 | 46 | 48 | 45 | 45 | laconia | -1455, 1806 |
| gytheion | Gytheion | village | mainland | T4 | 46-54 | 46 | 48 | 47 | 52 | laconia | -1048, 2378 |
| pylos | Pylos | village | mainland | T4 | 50-57 | 50 | 52 | 47 | 47 | messenia | -2459, 1706 |
| iolkos | Iolkos | village | mainland | T4 | 52-61 | 52 | 56 | 60 | 74 | thessaly | 688, -2632 |
| larisa | Larisa | town | mainland | T4 | 52-61 | 53 | 59 | 67 | 66 | thessaly | -602, -2660 |
| trikka | Trikka | village | mainland | T4 | 60-67 | 61 | 69 | 95 | 84 | pindus | -1656, -2760 |
| knossos | Knossos | town | Crete | T5 | 65-73 | 66 | 71 | 78 | 78 | crete | 578, 3269 |
| chania | Chania | village | Crete | T5 | 65-73 | 65 | 68 | 76 | 72 | crete | -1139, 3382 |
| labyrinth | The Labyrinth | landmark | Crete | T5 | 73-82 | 73 | 75 | 76 | 251 | maze | 769, 3638 |
| zakros | Zakros | village | Crete | T5 | 73-82 | 73 | 76 | 76 | 73 | maze | 1934, 3711 |
| dion | Dion | village | mainland | T5 | 75-85 | 79 | 99 | 88 | 83 | macedon | -577, -3738 |
| pella | Pella | town | mainland | T5 | 75-85 | 76 | 85 | 86 | 85 | macedon | 10, -4440 |
| rhodos | Rhodes | town | rhodos isle | T6 | 86-98 | 86 | 89 | 111 | 114 | rhodes | 3756, 2396 |
| dodona | Dodona | village | mainland | T6 | 100-111 | 101 | 107 | 121 | 130 | epirus | -2760, -3011 |
| naxos | Naxos | village | naxos isle | T7 | 108-116 | 108 | 110 | - | 100 | naxos | 2393, 208 |
| kos | Kos | village | kos isle | T7 | 113-121 | 113 | 115 | 91 | 148 | kos | 3783, 1284 |
| mykonos | Mykonos | village | mykonos isle | T7 | 118-126 | 118 | 120 | 112 | 146 | mykonos | 2503, -188 |
| kastoria | Kastoria | village | mainland | T7 | 127-136 | 127 | 129 | 126 | 121 | kastoria | -3237, -3538 |
| noreturn | The Island of No Return | landmark | noreturn isle | T7 | 127-136 | 127 | 129 | 250 | 112 | noreturn | 1422, 1561 |
| samos | Samos | village | samos isle | T8 | 146-157 | 146 | 148 | 115 | 113 | samos | 3574, 305 |
| ithaca | Ithaca | village | ithaca isle | T8 | 156-167 | 156 | 158 | 156 | 74 | ithaca | -3969, -1047 |
| chios | Chios | village | chios isle | T8 | 166-176 | 166 | 168 | 188 | 189 | chios | 3153, -1619 |
| kerkyra | Kerkyra | village | mainland | T8 | 172-181 | 172 | 169 | 126 | 115 | kerkyra | -3890, -2949 |
| mytilene | Mytilene | village | mytilene isle | T9 | 186-197 | 186 | 188 | 168 | 169 | lesbos | 3088, -2414 |
| hephaistia | Hephaistia | village | hephaistia isle | T9 | 210-223 | 210 | 212 | 188 | 137 | lemnos | 2337, -3414 |
| thera | Thera | village | thera isle | T9 | 230-243 | 230 | 231 | - | 113 | thera | 2820, 1918 |
| gorgon | The Last Island | landmark | gorgon isle | T10 | 250-263 | 250 | 251 | 127 | 75 | gorgon | 1007, 2396 |
| olympus | Mount Olympus | landmark | mainland | T10 | 270-283 | 269 | 235 | 113 | 86 | peaks | -1104, -4014 |
| hesperides | Garden of the Hesperides | landmark | hesperides isle | T10 | 285-298 | 285 | 286 | 170 | 137 | hesperides | -4517, -2100 |

Quest links: the island quest lines (Prote, levels 1-10) end with the boat to Elaia's harbour: a character arrives at level ~10 at tier 1. Cave levels: see 05. Risk: seams (04). Tested: `tests/city_levels.mjs` (a-g). Approved: Roy asked for the rule (09.11); the per-city numbers are proposals he can tune in one table.

Level colour maps: `previews/level-map-world.png`, `level-map-early.png`, `level-map-early-zoom.png`, `level-map-slope.png`, vector: `level-map.svg`.
