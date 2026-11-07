# Early rings: monsters round Elaia, the Temple, Athens and Piraeus (BETA ONLINE)

Roy (07.11): "monsters only up to level 10-12 round the first towns, and you already arrive at level 16+." Branch `mobs41`.
Online only (the campaign has its own tables and is untouched). Code: `js/online/bestiary.js` (`RING`, `ringAt`, the bands
`attica_out` and `attica_far`). Test: `tests/mob_rings.mjs` (`--table` prints the numbers below).

## How a spot gets its monsters (unchanged)
`mobspots.js` keeps a candidate spot every ~37 m (dry, not steep, off roads, away from towns/landmarks, `TOWN_PAD` 45 m + 1.4 x town radius,
`SAFE` 420 m round Elaia). `spawner.pick` -> `bestiary.pick` -> `bandAt(x, z)` finds the band (a region with a level range and a list of
fixed-level species) from the **area level** (`levels.js onlineLevelAt`: an inverse-distance blend of the anchors, capped near the old start)
and the three nearest anchors. A species has ONE level wherever it is met (a mini-boss leader +4); its HP/damage/EXP follow `rpg.js
scaleMonster` for that level, so EXP per kill follows the game's own level formula with no change.

## Before: the bands round the early towns (area level -> species met)
| Town | Anchor level | Area level 450-1000 m out (typical) | Bands met in that ground |
|---|---|---|---|
| Elaia | 4 | 4-11 | Fields of Elaia 1-6, Attica 7-11 (highest day species 10) |
| Temple of Athena | 4 | 8-16 | Elaia, Attica, Road of Dead Heroes 11-14 |
| Athens | 8 | 3-8 near the old start's cap, 11-19 elsewhere | Attica 7-11, Dead Heroes 11-14, Isthmus 17-21 |
| Piraeus | 9 | 6-14 | Attica 7-11, Isthmus 17-21 |

Every band has 4-8 day species, one elite, and the highest elite near the towns was the Bull of Marathon (11). Between 11 and 17 the only
kinds were the graveyard bands (Road of Dead Heroes 11-14, Acheron 15-17: undead, grave hounds), which did not fit Attica's fields.

## After: two outer rings (new bands, 12-22)
A ring starts `RING.cities[town]` m out of its town and runs 1450 m further. In a ring the area level that picks species is lifted along a
ramp (11 at the ring's start, +11 per km, capped at 22), only ever **over** what the land already says, and the two ring bands are
listed first among the candidates (they win a tie with the Dead Heroes' and Isthmus' bands). Nothing else reads the lifted level.

| Town | Ring starts (m from centre) | Ring ends (m) | Bands met in the ring |
|---|---|---|---|
| Athens | 450 | 1900 | Attica (7-11) -> Hymettus and Parnes Foothills 12-16 -> Marches of Kithairon 17-22 |
| Piraeus | 450 | 1900 | same |
| Temple of Athena | 700 | 2150 | same |
| Elaia | 800 | 2250 | same (Elaia's land beyond 800 m is mostly the sea and the islands; the first fields stay as they were) |

Typical area level that picks the species in the ring (median of dry ring points; `tests/mob_rings.mjs --table`; the old start hamlet at
its place). The species met are then the ring bands' own (levels 12-16 up to ~15 of area level, 17-22 above), instead of Attica's 7-11 and
the graveyard kinds:

| Town | m past ring start | area level before -> after | species met after |
|---|---|---|---|
| Athens | +50 | 3 -> 7 | Attica 7-11 (as before) |
| Athens | +200 | 4 -> 13 | Foothills 12-16 |
| Athens | +350 | 4 -> 15 | Foothills 12-16 |
| Athens | +500 | 6 -> 14 | Foothills 12-16 |
| Athens | +650 | 14 -> 18 | Marches 17-22 |
| Athens | +800 | 23 -> 23 | Marches 17-22 / Isthmus, Lerna |
| Temple | +50 | 4 -> 8 | Attica 7-11 |
| Temple | +200 | 8 -> 13 | Foothills 12-16 |
| Temple | +350 | 11 -> 15 | Foothills 12-16 |
| Temple | +500 | 18 -> 18 | Marches 17-22 |
| Temple | +650 | 21 -> 21 | Marches 17-22 |
| Piraeus | +50 | 13 -> 13 | Foothills 12-16 |
| Piraeus | +200 | 20 -> 20 | Marches 17-22 |

(Piraeus and Elaia have little dry land in their rings: the sea and the islands take it. Where the land already said 12+ the level is
unchanged and only the species change, from the graveyard and highway kinds to Attica's wild ones.)

Past a ring's top (area level 26+) the next region's own kinds take over (Isthmus 17-21, Lerna 21-24, Boeotia 26-30), so the progression
meets the land beyond at 22-26. Within 350 m of any other anchor of level 10+ (Road of Dead Heroes, Corinth, ...) the ring fades out, so
those regions keep their ground.

## The new species (all existing bodies, tinted and renamed like the rest of the bestiary; no new models)
**Hymettus and Parnes Foothills, 12-16** (`attica_out`): Hymettus Satyr 12 (satyr), Parnes Wolf 12 (wolf), Harpy of Parnes 13 (harpy),
Brauron Boar 14 (boar), Kithairon Highwayman 14 (road bandit), Hymettus Centaur 15 (centaur brute), Werewolf of Parnes 15 (lycan, night),
Laurion Centipede 14 (scolopendra, caves), elite Crommyonian Sow 16 (boar).

**Marches of Kithairon, 17-22** (`attica_far`): Kithairon Satyr 17, March Wolf 17, Eleusinian Harpy 18 (harpy), Kerkyon's Wrestler 19
(road bandit), Stray Bronze-Bird 19 (stymphalian), Pholos' Centaur 20 (centaur brute), Kithairon Trapdoor 20 (trapdoor spider, caves),
Lamia of the Asopos 21 (lamia, night), elite Gryphon of Kithairon 22 (gryphon).

18 new species on 12 bodies. Pack sizes are the body's own (1-10 a spot as everywhere), the elite is the band's one elite.

## Counts and caps (unchanged by design)
Spot density (`CELL` 37 m, `KEEP` .85, `MINOR` grid), pack sizes, `spawnScale`, `WILD_CAP` 180 and the 10-a-spot ceiling are **not touched**; the
rings only change *which* species a spot holds, so the frame budget (`js/online/zonecount.js` only supplies the player count) is the same.
`tests/mob_rings.mjs` fills every spot round ring points the way `MobSpots.tick` does and checks the wild count never passes `WILD_CAP`.
The spot rules (dry, not steep, off roads, away from towns, landmarks, hamlets and the starting town's 420 m safe ground) are not touched.

## What does not change
Existing species' stats and levels; the area-level map (`onlineLevelAt`, shops, quests, sea packs, boss caves' level choice); the
campaign; inside a ring's start radius; any point the ring would lower; EXP per kill. Caves inside a ring use the ring band's cave
dwellers and elite (their sign shows 12-22).
