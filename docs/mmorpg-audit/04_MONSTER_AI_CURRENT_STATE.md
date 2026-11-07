# 04 Monster AI, spawning, pathfinding - CURRENT STATE

Audited tree: master a14f652 (worktree `audit-c`). Read-only. Status words: EXISTS / PARTIAL / PLANNED / UNKNOWN. In flight and NOT re-audited here: worldvis (merged), isle2, jobtrailers, playtest2, launcherupd, perf3 (CPU of update/render), netaudit (networking).

## 1. Monster inventory (counted by importing the real data modules in node with DOM stubs; throwaway script, not in repo)

| Source | What | Count | Evidence |
|---|---|---|---|
| `js/entities.js` ETYPES (static) | the original campaign bodies (hound, shade, wolf, boar, harpy, skeleton, satyr, cyclops, crab, serpent, scorpion, stoneSoldier, centaur, lostsoul, mimic) | 15 | `entities.js:689-710` (counted: 15) |
| `js/bestiary.js` BESTIARY | campaign bestiary (65 of them are the `horde.js` HORDE_DEFS, 35 other) | 100 | node import: `Object.keys(BESTIARY).length` = 100; HORDE_DEFS 65, all 65 inside BESTIARY |
| `js/species/list.js` SPECIES | round-33 ecology species (12 families, 99 species) | 99 | node import: 99, 0 overlap with BESTIARY |
| `js/underfoes.js` UNDERFOES / `js/isle_foes.js` FOES | underworld foes / starting-isle foes (+ Echo boss) | 5 / 4(+1) | node import |
| Bosses and set pieces | Kampe (`boss.js:426`), Hades, giants/roamers (`giants.js`, `roamers.js`), Mormo, Stone Knights (`knights.js`), Hamadryad oak (`hamadryad.js`), Kraken (`ferry.js`) | n/a (managers, not ETYPES rows) | files |
| **Campaign distinct ids (ETYPES+BESTIARY+SPECIES+underfoes+isle+Kampe+Echo)** | | **199** | node count |
| `js/online/bestiary.js` ROWS | BETA ONLINE: one row = one species at a FIXED level in one band | **321 rows, 38 bands, 155 distinct bodies** | node import (ROWS.length 321, BANDS 38, distinct `b` 155) |
| online rows: elite / night-only / cave habitat / with skills | | 38 / 38 / 24 / 87 | node import |
| `js/online/bosscaves.js` BOSS_CAVES | 16 boss caves, level 30..300 | 16 | node import |
| `js/online/dungeons/*` | party dungeons (rootbound L20-30, kabeiroi 40-60, anemoi 80-100, helike 120-150, starfall 150-200) | 5 | live `private.online_config` key `dungeons` (SELECT) |

Brief target "150+ monster types": EXISTS (campaign 199 ids, online 321 rows over 155 bodies).

Species ecology (99 SPECIES): aggression profile territorial 20, defensive 17, aggressive 18, ambush 12, opportunistic 14, passive 5, pack 5, patrol 8; grouping solo 24, pair 25, pack 18, swarm 14, band 12, herd 6; size tiny 12, small 29, medium 45, large 11, huge 2 (node import of `species/list.js`, fields `ag`, `grp`, `size`).

## 2. The AI state machine (EXISTS, single class `Enemy` in `js/entities.js`)

Per-frame `Enemy.update` (`entities.js:1137`) -> `switch (this.state)` (`entities.js:1171`). States found:
`spawn` -> `idle` (or `lurk` for ambushers) -> `chase` -> `windup` -> `attack` -> back to `chase`; extras `aim`/`loose` (ranged), `leapWind`/`leap`, `rushWind`/`rush` (charge), `feat`/`mab` (special moves, species/abilities.js), `stagger`, `return`, `exposed`/`mimicRoll` (mimic), `sgCrouch/sgCharge/sgAir/sgFall/sgRecover/sgLand` (stone hoplite). Dead: `dead` flag, removal by `g.enemies.filter`. The brief's idle/patrol/alert/chase/attack/retreat/dead/respawn map as:
- idle/patrol: `idle` (graze round den, wander radius `species/ai.js:53` 7 m, 15 m for `patrol`).
- alert: `alerted(e)` (`species/ai.js:46`) calls packmates within 16 m of the same `pack` into `chase`.
- retreat: `return` (`entities.js:1201-1208`): walks home, heals 25% maxHp per second, re-engages if she comes inside 0.6 x aggro.
- respawn: not per-monster. Spots/spawner refill (see section 4).

Target selection: `Enemy.target()` (`entities.js:900`): the hero, or an ally if it is 40% closer (d2 < .6 d2); hidden/veiled cases. Online, the runner page substitutes a proxy for the remote player being chased (`online/authority.js` header).

Aggro / leash (EXISTS):
- idle sight: `wantsFight` by profile (`species/ai.js:27-44`): passive never; defensive 0.42 R; territorial warns then 0.75 R/1.6 s; opportunistic 0.45 R (1.15 R if she is under 50% HP or just fought); aggressive/pack 1.12 R; ambush 0.55 R. R = `aggro` (data, 9-18 m) x 1.3 at night (`mlevels.js nightStats`).
- BETA ONLINE rule (`online/mobs.js`): monster under level 30 never aggroes by sight, only when struck or touched (TOUCH_PAD .9 m); sight ramps .5 -> 1.0 of radius from level 30 to 40; `ANGRY` 20 s after a provoke with leash >= 40 m (`mobs.js:62-66`). Exempt: bosses, giants, knights, story, staged ambushes.
- leash: chase -> `return` when `homeD > leash` (profile based: defensive 22, territorial 30, passive 18, else 45 m; `species/ai.js:51`) or target farther than `aggro x 2.6` or town shut (`entities.js:1211`).
- town safety: `townShut` (no monster enters/aggroes into towns).

Pathfinding: none (EXISTS as steering only). Movement is straight-line steering plus `World.step` slide and `World.resolve` push-out from colliders (`entities.js:141-153`, `923-940`); no nav-grid, no A*, no line-of-sight test beyond the wall slide. Stuck detection: none found (`grep stuck|unstick` in entities/spawner/ai/mobspots/authority: no hits). The leash and `return` state are the only recovery from being wedged. CONFIRMED by grep, behaviour in play NOT VERIFIED.

## 3. Who is the authority (answer for "real authority of monster movement and damage")

- Campaign: the single page.
- Online (`online/authority.js` header lines 1-40): there is NO server simulation. Exactly one page RUNS each named monster (the lowest character id among pages that have it, nothing elected), plays the very same `Enemy.update`, and broadcasts its state over the zone channel (`rt.sendZone 'ms'`) 1-6 times a second to pages within 150 m; other pages show a COPY. Damage dealt to a monster is computed on the STRIKER's page ('ms d'), applied by the runner; damage to a player is computed on the runner's page and sent to the victim ('ms h'), whose own page applies it. A kill is reported by the striker. The server only checks plausibility of EXP/level/drachma reports (`report_progress`, anticheat rules `exp_rate`, `exp_blatant`, `vacuum` in `private.online_config.anticheat`). Takeover when the runner is silent 2.6-8 s.
- So: "single authoritative state per instance" = EXISTS as an elected client, "server-authoritative" = does NOT exist. This is documented by the owner as a design decision (header, Supabase Realtime free tier) - reported, not changed.

## 4. Spawning and density

Campaign (`js/spawner.js`):
- `SP` (`spawner.js:72-77`): ring spawn 28 m, count within 80 m, keep 90, despawn 140 m; `dayTarget 44`, `nightMul 1.35`, `maxWild 80`; spots within 25 m of a main road kept at 20% (`roadR/roadKeep`); safe radius 60 m for 150 s after a death; elite chance .12 with 300 s cooldown.
- Region tables (line ~60-72, `{id, at:[places], dens, mix, elite, list:[[species, weight, min, max]]}`) e.g. crete dens 1.2, forge 1.15, thera 1.25, dead 1.3, gorgon 1.3.
- Level: `rpg.js monsterLevel` -> `regionLevel` from `monsterdb.js` REGIONS (travel distance from Elaia over the road graph, blended with the authored danger table).

Online (`online/mobs.js`, `online/mobspots.js`, `online/bestiary.js`, `online/levels.js`):
- The campaign ring is OFF online (`RING_ONLINE=false`, `mobs.js:33`); all wild monsters come from seeded fixed spots, identical for every player (`mobspots.js`).
- Big spots: one candidate per `CELL = round(52/sqrt(DENSITY)) = 37 m`, KEEP .85; small spots (MINOR) cell `round(26/sqrt(2)) = 18 m`, keep .9. A spot wakes when she is 42..85 m away (small: 28..80). Constants: `mobspots.js:28-43`, `mobs.js:54 DENSITY = 2`.
- Computed (not measured): spot candidate density 1/37^2 x .85 = 6.2e-4 per m2 big + 1/18^2 x .9 = 2.8e-3 per m2 small, before terrain/town/road exclusions. In an 85 m wake disc (pi x 85^2 = 22,700 m2) that is up to ~14 big and ~63 small spots; `WILD_CAP = 180` (`mobs.js:57`; `mobspots.js:162` counts only `!e._netSpawned`) is the hard stop for own wild monsters.
- Player scaling: pack size x (1 + .2 x (players in zone - 1)), cap x2 (`SCALE_PER_PLAYER`, `SCALE_CAP`).
- Pack leaders / mini-bosses: 45% per qualifying group (base level >= 15, >= 2 of a species), seeded by group key, leader = pack level + 4, HP x2, dmg x1.3, EXP x2.6 (`mlevels.js:61 LEADER`, `rollLeader`). Elites: `eliteChance` in spawner; online rows flagged `elite` (38).
- Night: x1.3 on speed/lunge/windup/recover/armor/evade/aggro, HP and damage via the night layer, x1.3 EXP (`mlevels.js:43-55`, `monsterdb.js nightTick`). Online has 38 night-only rows (`night: true`, e.g. `obScarecrow`) and night lists.
- Caves: campaign caves get a per-cave band `dungeonBand(base, spread 3)` (`mlevels.js:76`, `monsterdb.js:376-390`), den caves spread 1; kills in a cave cycle are shared and persisted (`online/cavecycle.js`, migration `20261102120000_cave_cycles.sql`); cycle 900 s (`caverest.js CYCLE_S`).
- Boss caves (online): 16, `online/bosscaves.js` (checked against level map in FINDINGS).
- Sleeping / bounded work: wild monsters farther than 75 m (Manhattan) from the player are updated every 4th frame (`main.js:1354-1357`); off-screen monsters are not animated or drawn (`viewcull.js`, `animlod.js`, `entities.js:880-881, 1382`); spots are swept past 140 m (`spawner.js SP.drop`). No sleeping by state: an `idle` monster 70 m away still runs the whole `update` every frame (`main.js:1354`).

## 5. Per-mob update cost map (code reading; NOT a profile - perf3 owns profiling)

Per living `Enemy` per frame (inside 75 m Manhattan): `update()` = timers/dots + `target()` (loops allies) + `Math.hypot`s + state `switch`; `finish()` = `nightTick`, `animLod.step` (frustum test), `T.animate`/`animateRig` (the heaviest, skipped when culled/far), `batchRig` bookkeeping, `markSafe`, `sync()`, `updateBar()` (`entities.js:1380-1395`). Movement: `moveBy` -> `World.step` + `World.resolve` (collider push-out) per step; long strides are split into 0.6 m steps (`entities.js:143`). Group alert is O(all enemies) per aggro event (`species/ai.js:46-50`). Each mob owns a 72x18 canvas + `CanvasTexture` + `SpriteMaterial` + `Sprite` for its HP plate (`entities.js:728-748, 876`), so scene nodes/textures scale with mob count (F3 "tex 919" is of the order of 2 x mobs at Roy's counts: LIKELY, not measured). Name tags: at most 5 DOM tags (`TAG_MAX`). F3 "mobs" = `g.enemies` alive (`perfhud.js:209`), which includes other pages' copies (`_netSpawned`) that `WILD_CAP` does not count (`mobspots.js:162`).

## 6. Existing tests relevant to this module
`tests/monsters/mlevels.mjs` (pure node), `tests/online_mobs.mjs`, `tests/online_mobs_r36.mjs` (two browser pages, includes frame time at cap), `tests/online_authority.mjs`, `tests/online_bestiary.mjs`, `tests/online_bosscaves.mjs`, `tests/online_caves.mjs`, `tests/mob_marks.mjs`, `tests/startisle_spawns.mjs`, `tests/dungeons*_rules.mjs`, `tests/cave_cycles_sql.mjs`.

## 7. Unknowns
Server tick p95/p99 does not apply (no server tick exists). Per-mob ms and the 100/500/1000-NPC benchmark: NOT MEASURED (perf3 is measuring; see TEST_MATRIX for steps). Stuck-NPC frequency in play: NOT VERIFIED.
