# World life: things that happen on the map (BETA ONLINE)

Roy 08.11: "add a few things that happen on the map (many monsters, one with the other, maybe...), it is a bit boring from point to point."

The open ground between the places of interest used to hold only the spot packs and the road encounters. This adds **scenes**: camps, dens,
fights between two kinds of monsters, patrols and small points of life, laid along the roads and between them. Files:

| file | what |
|---|---|
| `js/online/worldlife.js` | the TABLE (`TEMPLATES`, `WL`), the deterministic LAYOUT (`layout()`), and the poses of the cosmetic loops (`poseOf`). Node-safe (terrain + bestiary only). |
| `js/online/worldlifeplay.js` | the runtime (`WorldLife`, `g.wlife`): wakes a scene's monsters, builds its props, the idle drive, first-sight lines, chests, the hermit, the road ambush. |
| `js/online/mobspots.js` | 5 inserted lines: the scenes are offered to the spot loop as spots (`near`), ticked (`life.tick`), and filled by `life.fill`. |
| `js/entities.js` | 1 line in the monster's idle state: `g.wlife?.drive(...)`. |
| `tests/worldlife.mjs` | the tests (below). `--map` prints the table of this page from the live layout. |

## The rules it follows

* **Deterministic.** A scene's place, kind, species and pack size come from the world's roads and terrain, the bestiary's bands and seeded draws (`rng(hashStr('wl:' + id))`). No clock, no `Math.random`. Every player sees the same scene at the same place. A station that cannot hold a scene (water, steep, a town's ground, too near the road) gives way to another kind.
* **Data-driven.** To add a kind of scene, add a row to `TEMPLATES` in `worldlife.js` (weight, where, props, groups, choreography). Nothing else changes. To change density, `WL.step1` / `WL.r1` / `WL.r2`.
* **Ordinary monsters.** A group names a *body* (`wolf`, `satyr`, `roadBandit`...); the species is that body's row in the band of the land under the scene (`bestiary.js bandAt`) at the row's own fixed level. So levels rise outward exactly as the bestiary designs them (Elaia 1-6, Attica 7-11, the rings 12-22...). A scene whose body the local band does not hold is not drawn there. The monsters are made by the same `sp.make` path as a spot's pack, named `wl:<scene>:<window>:<place>`, woken between 30 and 95 m (as a spot), run by one authority page (`netAuth`) and puppeted by the others, killed for normal EXP and drops, rested for the rest of the 90 s window, and refilled in the next. A camp or a bandit patrol has its leader at +4 levels (`leaderLevel`).
* **Cosmetic loops are idle behaviour only.** Skirmish, dance, orbit, patrol, sleep are a pose that is a pure function of the world clock (`worldSeconds`), so every page that runs one puts it in the same place; other pages see the result through the authority's ordinary state messages. No new network message type. Within 18 m of the player (`WL.notice`) the loop stops and they turn to look at her; any blow or touch ends it for that monster: from then on it is a normal chasing monster. (Under level 30 nothing starts a fight by sight, `MOB_RULES`.) A skirmish whose one side is gone ends at once.
* **Budget.** The scenes share `WILD_CAP` (180) with the spots; a scene fills all-or-none and only when the room is there. Scene props are built as overworld features only within 135 m and dropped past 295 m. The idle drive costs a few microseconds a monster (measured in the test).
* **Gentle first ground.** No monster scene within 420 m of Elaia (only the quiet kinds), and every scene within 800 m of Elaia or 500 m of the start holds levels 1-11 at most.
* **Kept off.** Monster scenes keep 180 m off the start hamlet/island spawn, and scenes keep off hamlets (60 m), caves (50 m), vistas (70 m) and claims (`clear()` in worldlifeplay.js).

## The kinds

| kind | templates | what the player sees |
|---|---|---|
| camp | `camp_bandit` (3-4 bandits, leader +4, tents, fire, cart, chest), `camp_satyr` (satyrs, a maenad, leader), `revelry` (satyrs dancing round a fire), `infested_cart` (a thrown-off cart with vermin round it, chest) | the monsters wander about the fire (the normal wander) |
| den | `den_wolf`, `nest_harpy` (rocky ground, harpies circling), `herd_centaur`, `sounder_boar`, `ruins_lamia` (night lamia + spiders among ruined columns) | off the road, 40-110 m |
| skirmish | `duel_goats/boars/satyrs/harpies/bandits/ants`, `baited_mule` (gadflies on a mule kicker), `crows_mob`, `baited_boar` (satyrs teasing a boar), `wolves_boar`, `wolves_deer` and `thief_hens` (a chase: the prey is a deer / chickens made from the existing critters) | two lines trade blows in 9 s rounds until she comes |
| patrol | `patrol_geese/ants/satyrs/bandits/centaurs/wolves` | a pack walks 100-130 m of the road and back, abreast |
| point | `cart` (abandoned, a small chest), `hermit` (tent, fire, a hermit NPC with a one-line hook naming the next scene down the road), `stones` (standing stones), `shrine`, `shrine_guard` (a shrine with a sleeping monster), `ambush` (a place on the road where `encounters.trigger('ambush')` may spring, level 7+, rests 40 windows, guarded by the encounters' own open/busy/speed checks) | props are the existing `props.js` makers |

## Spacing

Stations every 150 m of road within 2300 m of Elaia, the Temple, Athens and Piraeus; every other station (300 m) out to 3200 m; past that the spots alone. About half the stations also get a second, off-road scene. The test measures, on every road of the early lands, the longest walk with no scene within 100 m of the road: it must be under 250 m (design target 120-200 m between scenes; see the numbers in the ledger entry).

## Map of the scenes

Positions are world metres (x east, z south). Regenerate with `PORT=97xx node tests/worldlife.mjs live --map`.

![scene map](worldlife-map.svg)

103 scenes: 12 camp, 14 den, 11 patrol, 49 point, 17 skirmish (the live layout; the node-only layout in `tests/worldlife.mjs tables` agrees). First towns: elaia (1151, -181), athenai (351, -175), piraeus (505, 234), temple (853, -376).

| id | template | x | z | band | levels |
|---|---|---|---|---|---|
| w0_1 | cart | 939 | -308 | elaia | - |
| w0_3 | duel_goats | 822 | -525 | elaia | 4 |
| w0_3b | thief_hens | 830 | -551 | elaia | 2 |
| w0_4 | patrol_geese | 803 | -692 | elaia | 3 |
| w0_5 | ambush | 846 | -834 | heroes | - |
| w0_7 | stones | 845 | -1089 | heroes | - |
| w0_8 | hermit | 878 | -1240 | heroes | - |
| w0_9 | stones | 936 | -1405 | acheron | - |
| w1_1 | cart | 940 | -194 | elaia | - |
| w1_2 | shrine | 818 | -168 | elaia | - |
| w1_3 | duel_goats | 650 | -152 | elaia | 4 |
| w1_3b | thief_hens | 640 | -207 | elaia | 2 |
| w2_1 | revelry | 405 | 17 | attica | 9/10 |
| w2_2 | duel_ants | 496 | 111 | attica | 8 |
| w3_1 | camp_satyr | 161 | -89 | attica | 9/10 |
| w3_2 | baited_mule | 15 | -30 | attica | 7/9 |
| w3_3 | patrol_centaurs | -90 | 43 | attica_out | 15 |
| w3_3b | den_wolf | -33 | 109 | attica_out | 12 |
| w3_4 | camp_bandit | -225 | 72 | attica_out | 14 |
| w3_5 | patrol_bandits | -340 | 170 | attica_far | 19 |
| w3_5b | nest_harpy | -319 | 111 | attica_far | 18 |
| w3_6 | camp_bandit | -475 | 252 | isthmus | 19 |
| w4_1 | duel_satyrs | 137 | -352 | attica | 9 |
| w4_2 | camp_satyr | -1 | -456 | attica | 9/10 |
| w4_3 | baited_boar | -67 | -563 | attica_out | 12/14 |
| w4_3b | den_wolf | 9 | -628 | attica_out | 12 |
| w4_4 | camp_satyr | -126 | -736 | attica_far | 17 |
| w4_5 | duel_satyrs | -235 | -816 | attica_far | 17 |
| w4_5b | den_wolf | -204 | -821 | attica_far | 17 |
| w4_6 | ambush | -350 | -889 | boeotia | - |
| w4_7 | herd_centaur | -501 | -984 | boeotia | 29 |
| w4_7b | herd_centaur | -441 | -1061 | boeotia | 29 |
| w5_1 | patrol_centaurs | -862 | -1071 | boeotia | 29 |
| w5_1b | herd_centaur | -902 | -1124 | boeotia | 29 |
| w5_2 | cart | -971 | -1025 | parnassus | - |
| w5_3 | stones | -1051 | -912 | parnassus | - |
| w5_5 | ambush | -1312 | -770 | parnassus | - |
| w7_0 | cart | -1219 | -740 | parnassus | - |
| w7_1 | shrine | -1215 | -594 | parnassus | - |
| w7_2 | cart | -1274 | -457 | kirrha | - |
| w8_1 | patrol_centaurs | -536 | -1372 | boeotia | 29 |
| w8_1b | herd_centaur | -579 | -1425 | boeotia | 29 |
| w8_2 | infested_cart | -547 | -1504 | boeotia | 26 |
| w8_3 | patrol_centaurs | -502 | -1658 | boeotia | 29 |
| w8_3b | herd_centaur | -547 | -1695 | boeotia | 29 |
| w8_4 | stones | -447 | -1794 | library | - |
| w8_5 | cart | -512 | -1961 | library | - |
| w8_6 | wolves_deer | -546 | -2091 | thessaly | 53 |
| w8_7 | patrol_wolves | -548 | -2245 | thessaly | 53 |
| w8_7b | den_wolf | -633 | -2231 | thessaly | 53 |
| w8_8 | den_wolf | -451 | -2364 | thessaly | 53 |
| w9_2 | cart | -492 | -3011 | pindus | - |
| w9_4 | duel_bandits | -434 | -3266 | macedon | 79 |
| w11_1 | ambush | -1421 | -984 | library | - |
| w11_2 | cart | -1555 | -1041 | library | - |
| w11_3 | stones | -1606 | -1185 | library | - |
| w11_4 | ambush | -1738 | -1236 | library | - |
| w11_6 | cart | -1962 | -1476 | library | - |
| w11_8 | stones | -2069 | -1723 | pindus | - |
| w11_10 | ambush | -2263 | -1921 | pindus | - |
| w12_1 | camp_bandit | -740 | 536 | isthmus | 19 |
| w12_1b | den_wolf | -760 | 512 | isthmus | 18 |
| w12_2 | wolves_deer | -745 | 674 | attica_far | 17 |
| w12_3 | ambush | -749 | 814 | lerna | - |
| w12_6 | stones | -965 | 1161 | lerna | - |
| w12_7 | shrine | -1018 | 1287 | lerna | - |
| w12_8 | cart | -1094 | 1405 | stymph | - |
| w12_9 | patrol_bandits | -1202 | 1523 | laconia | 46 |
| w12_10 | duel_bandits | -1291 | 1650 | laconia | 46 |
| w13_2 | patrol_bandits | -1805 | 1880 | laconia | 46 |
| w13_4 | stones | -2078 | 1946 | messenia | - |
| w14_2 | camp_bandit | -2294 | 1359 | laconia | 46 |
| w14_4 | duel_bandits | -2256 | 1073 | elis | 46 |
| w14_6 | camp_bandit | -1996 | 899 | elis | 46 |
| w14_8 | shrine | -1807 | 708 | library | - |
| w14_9 | ambush | -1678 | 610 | stymph | - |
| w14_10 | shrine | -1566 | 505 | kirrha | - |
| w14_11 | ambush | -1428 | 474 | stymph | - |
| w14_12 | stones | -1337 | 399 | stymph | - |
| w14_13 | ambush | -1180 | 373 | stymph | - |
| w14_14 | stones | -982 | 390 | stymph | - |
| w14_15 | camp_bandit | -900 | 283 | isthmus | 19 |
| w14_15b | wolves_deer | -902 | 339 | isthmus | 18 |
| w15_10 | shrine_guard | 274 | 3344 | crete | 65 |
| w16_2 | wolves_deer | -263 | -2693 | thessaly | 53 |
| w16_4 | patrol_centaurs | 5 | -2785 | thessaly | 56 |
| w16_6 | wolves_deer | 289 | -2728 | thessaly | 53 |
| w16_8 | den_wolf | 509 | -2634 | thessaly | 53 |
| w19_2 | ambush | -995 | -2790 | pindus | - |
| w19_4 | cart | -1277 | -2793 | pindus | - |
| w20_0 | shrine | -1393 | -345 | kirrha | - |
| w20_1 | ambush | -1532 | -376 | kirrha | - |
| w20_2 | hermit | -1672 | -400 | parnassus | - |
| w20_3 | ambush | -1803 | -376 | parnassus | - |
| w20_4 | stones | -1930 | -283 | library | - |
| w21_1 | cart | -939 | 814 | lerna | - |
| w21_2 | stones | -1031 | 689 | stymph | - |
| w21_4 | cart | -1121 | 485 | stymph | - |
| w22_0 | ambush | -702 | 990 | lerna | - |
| w22_1 | camp_bandit | -564 | 890 | isthmus | 19 |
| w22_1b | den_wolf | -572 | 989 | isthmus | 18 |
| w23_2 | patrol_bandits | -1225 | 2169 | laconia | 46 |
| w24_2 | stones | 929 | 3418 | maze | - |

## Tests

`PORT=<9700-9899> node tests/worldlife.mjs [tables|live]`

* `tables` (node): every template well-formed (known makers, bodies and kinds), caps (group sizes, pack at most 6), the leader rule, weights.
* `live` (one Chromium, ~10 minutes in software GL): the layout on the page's own terrain (valid ground, species are the bestiary rows of the band at their own level, no scene past its lands), level bands rise outward, the first ground is gentle, coverage along the roads, scenes waking near Athens and Elaia as ordinary named wild monsters, the wild count never over `WILD_CAP`, a skirmish starts / stops for her / starts again / ends with a blow / is killable for EXP, a patrol walks, props / chest / hermit, the chase decor, the ambush, the CPU budget (`BUDGET_MS`, ms a frame), no page errors.

## Left out

* No new art, models, props, sounds or message types. Skirmishes are an idle pose with the existing attack animation and hit sparks; there is no damage between the monsters.
* Scenes are not laid in the lands beyond 3200 m of the first towns (the spots alone), and none in the caves, the sea or the realms.
* Bears, bosses and elites do not appear in scenes.
