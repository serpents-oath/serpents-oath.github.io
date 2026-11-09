# 05 — Caves and dungeons alignment (lvl51)

Rule (concept section 9): the cave's lower level should be within about +-10 of the surrounding band (the doorstep of the town it stands by), unless flagged. No cave was moved; mismatches are flagged with a proposal.

## Party dungeons (`online/dungeons/data.js`)
| dungeon | levels | town (`near`) | town tier | doorstep | lower level vs doorstep | verdict |
|---|---|---|---|---|---|---|
| rootbound | 20-30 | stymphalos | T2 | 25 | +5 | aligned |
| kabeiroi | 40-60 | pylos | T4 | 50 | +10 | aligned, at the edge (Pylos' band 50-54 is above the cave's low end) |
| anemoi | 80-100 | rhodos | T6 | 86 | +6 | aligned |
| helike | 120-150 | kastoria | T7 | 127 | +7 | aligned |
| starfall | 150-200 | chios | T8 | 166 | +16 | MISMATCH: Chios' land is 16 over the cave's lower level. Proposal (not done): make Samos (146-154, doorstep 146) its town, or lift the cave's lower level to 160. Samos already holds the `python` boss cave (150). |

## Boss caves (`online/bosscaves.js`, 16)
| boss cave | boss level | by | doorstep | boss - doorstep |
|---|---|---|---|---|
| kithairon | 30 | kirrha | 32 | -2 |
| orthrus | 45 | olympia | 44 | 1 |
| arachne | 60 | larisa | 53 | 7 |
| asterion | 75 | labyrinth | 73 | 2 |
| basilisk | 90 | rhodos | 86 | 4 |
| frostwyrm | 105 | dodona | 101 | 4 |
| sphinx | 120 | mykonos | 118 | 2 |
| antiphates | 135 | kastoria | 127 | 8 |
| python | 150 | samos | 146 | 4 |
| chimera | 170 | chios | 166 | 4 |
| hydra | 190 | mytilene | 186 | 4 |
| khalkotauros | 215 | hephaistia | 210 | 5 |
| enceladus | 235 | thera | 230 | 5 |
| medusa | 255 | gorgon | 250 | 5 |
| typhon | 275 | olympus | 265 | 10 |
| ladon | 300 | hesperides | 285 | 15 |
All boss caves are by a town whose surroundings are within -2 .. +15 of the boss. Ladon (+15) and Typhon (+10) are endgame raids (exempt by the concept).
Note: boss cave SITES are chosen by `onlineLevelAt` (unchanged), so a cave mouth may stand on land whose monster level is the profile's, not the area level; both are within a few levels near the towns.

## Ordinary caves (`poi.js planCaves`) — Roy's cave rules (09.11)
* No cave monster is under level 12 (campaign and online). Online: the cave's level = the land's monster level at its mouth + 2 (`bestiary.js CAVE`), never under 12, dwellers of the band that holds that level (none under 12; the keeper only if 12+). Campaign: `monsterdb.js caveConfig` band clamped to min 12 (`CAVE_MIN`); the story's den of Damalis keeps its own floor.
* Tested: 198 sample points over the whole map: none under 12; where a city rules (183 points) the lower level is within 32 of the land's (worst: a coast west of Naupaktos where the old island floor 100 meets the library band); the 15 unnamed islands off every city keep the old band rule.
* Caves on the starting island: NOT VERIFIED. `planCaves` (poi.js) has no island exclusion, only coast distance, biome and slope rules; whether one lands on the island was not checked in a live page. Whatever lands there also takes the 12+ floor. Story caves in levels 1-10: only Damalis' den (campaign story), kept.
