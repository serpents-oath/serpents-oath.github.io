# 09 — Aggression by level and the cave rules (lvl51, Roy 09.11)

## Model (MapleStory pattern, stated as a model, not a quote)
From general knowledge of MapleStory: the Maple Island monsters (snails, mushrooms, level 1-10) never attack until hit; most regular field monsters on the mainland become proactive from about the first job (level ~10-12) and notice a player within a short radius; cave and dungeon monsters are more aggressive and chase harder; elites and bosses are always aggressive. This game mirrors that with one table (`js/aggression.js AGGR`), read by `online/mobs.js sightOf` (how far it notices) and `leashOf` (how far it follows).

## The table
`k` = share of the body's own aggro radius (`T.aggro`, 9-18 m) at which it notices her; `leash` = x its follow distance.
| level | k | leash | behaviour |
|---|---|---|---|
| 1-9 | 0 | 1.00 | passive until hit (the island 1-6 and the first mainland kinds); body contact (radius + .9 m) and hit-aggro as before |
| 10-11 | .30 | 1.00 | wary: on sight within a very small radius (~4 m) |
| 12-19 | .50 | 1.00 | on sight, small radius (~7 m for a 15 m body) |
| 20-29 | .65 | 1.00 | on sight |
| 30-39 | .85 | 1.05 | on sight, wide |
| 40-79 | 1.00 | 1.10 | full radius |
| 80-159 | 1.10 | 1.15 | wider, longer chase |
| 160+ | 1.20 | 1.20 | cap |
Caves: one row up (a cave level 12 notices like a field level 20) and the monster's aggro radius x1.15 (`CAVE.aggroK`), caves also hold +50/45/40% more monsters (tier 1-2 / 3 / 4-5) on top of the existing x1.5-x1.8 online.
Before: online monsters under level 30 never noticed her (k 0), 30-39 a narrowed radius, 40+ the whole one (`mobs.js PASSIVE_BELOW 30, RAMP_TO 40`; still the rule with `?lvl51=0`).

## What stays exactly as it was
Bosses, named giants, the Stone Knights, story fights, managers' kinds and staged ambushes (`mobs.js exempt()`) keep their own AI (k 1, tested). Leash home, de-aggro at 2.6 x the radius, the pack's call, `ANGRY` provoked state and `LEASH_MIN` are unchanged, so a new player is never trapped: under level 10 nothing chases her unless she struck it or stands on it. Friendly critters are not `Enemy` objects and are untouched. The campaign: `MOB_RULES` is online only; campaign monsters already see on sight, so the table is not applied there (only the cave flag's aggro x1.15).

## Cave counts (Monte Carlo of `interiors.js stock()`: 3 halls (2 chambers, 1 grotto) + a keeper and 1-2 more)
| cave tier | campaign before -> after | online before -> after |
|---|---|---|
| 1-2 (levels under 25) | 9 -> 14 | 14 -> 20 |
| 3 | 9 -> 12 | 14 -> 20 |
| 4-5 | 9 -> 12 | 14-16 -> 20-22 |
(Rounding per hall makes the steps coarse: +33..+55% campaign, +38..+43% online.) A live cave by Athens: 12 monsters of level 1-6 before, 20 of level 12-16 after (`tests/city_levels.mjs`). Per-room placement and caps are unchanged (`put()` still spreads within .62 of the hall radius); EXP and loot are the game's own for the level.
