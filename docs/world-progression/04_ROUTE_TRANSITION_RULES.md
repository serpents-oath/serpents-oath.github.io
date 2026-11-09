# 04 — Route transition rules (lvl51)

## The field (`js/cityprofile.js monsterField`)
* Each city i has a level curve `ell_i(e)`, e = metres out of its edge (the town radius, `T.PLACES[id].r`; nothing hostile is ever made inside it). With f = e / R (R = 2600 m reach; heroes/acheron 1800): f 0 -> A; .1 -> A+2.5 (doorstep ring A..A+5); .3 -> A+8 (outskirts A+4..A+12); .525 -> (A+10+B)/2 (wilderness A+10..B); .75 -> B+2.5 and 1 -> B+4 (frontier B-3..B+8). The deep-hazard ring B+5..B+18 is NOT used for ordinary land: it stays for the marked elite pockets (`eliteAt`, the bands' elites).
* The land's level is the blend of all cities' curves with weight `1/(e + 150)^3` (a city on another landmass counts 3200 m farther: no road, a voyage). Near a gate that city rules; between two cities the level glides from one's curve to the other's: it rises out of the first city and comes down (or up) to the doorstep of the next. No invisible midpoint switch.
* Where no city reaches (far isles, the map's rim) the old area level (`levels.js onlineLevelAt`) stays; the snow-peak and rim lifts are applied as before.
* Distance model: straight distance with a sea/landmass penalty. Route distance along the road graph (`ROAD_PLAN`) is used for the analysis (tests walk the real road polylines), not for the field: off-road points have no route distance, and a straight blend between two same-landmass towns follows the roads closely in this map (they are nearly straight chains). Documented limitation.

## Doorstep rule (Roy 09.11)
Within 20-30 m of the edge of every tier-1 city (elaia, temple, athenai, piraeus) the monster level is 9-10 (field), species 7-11: inside the 7-15 window in every direction (test `a.`). Then it rises with distance to 13 at ~250 m, 16-19 at ~800 m, and falls toward the next city's doorstep.

## Replaces
The 07.11 outer rings (`bestiary.js RING`, bands attica_out 12-16 / attica_far 17-22): with the profile on, `ringAt` is bypassed; the two bands stay and are used first inside an early city's land (`cityprofile.ringOn`) so the species are the same Parnes/Hymettus/Kithairon kinds. Off (`?lvl51=0`): the old ring logic.

## Measured steps (levels per 200 m along every road polyline; `tools/world_levels.mjs`, test `b.`)
All roads are within 7 per 200 m except the listed seams: dion-olympus (snow peak lift to 285), dion-pella (the peak), larisa-dion 17, dodona-kastoria 17, larisa-trikka 10, argos-sparta 10, thebai-delphoi 9, thebai-larisa 9, delphoi-dodona 9, athenai-thebai 8, heroes-acheron (the story landmarks) <= 8. Master's own anchors have the same seams, in the same places (4697 non-peak land cells over 7 per 200 m on master, 3261 with the profile (a 40 m grid, 200 m windows)). Proposed fixes (not done, they need a town or a gate moved or a transitional map): a guarded pass or a gate with a recommended-level sign at larisa-dion and dodona-kastoria; a transitional hamlet between argos and sparta; lower the tier of dion/pella or raise larisa's.
