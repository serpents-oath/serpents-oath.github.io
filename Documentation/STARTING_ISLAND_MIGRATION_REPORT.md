# Starting island (Prote): migration report

Brief: `/mnt/project-files/serpents-oath/starting-island-brief.md` (Roy, 05.11). Branch `start-island` (base `257f21a`).
This report covers the brief's §18.1. Everything here is **online only**. The campaign has the island's land, but nothing
is built on it, and no map shows it.

## 1. Old placement of the starting village
- **Where:** beside Elaia. The online start hamlet `hamletStart` was 55–160 m past Elaia's wall, 26–32 m off a main road
  (`js/poi.js` `startHamlet`, called from `planHamlets` when online).
- **How it was used:**
  - `js/online/play.js` `onlineSpawn` put new characters on the road beside it.
  - `js/online/statue.js` put the statue in its plaza.
  - `js/online/tutorial.js` put Elder Kleon by the statue and confined the lessons to its fence.
  - `js/online/levels.js` / `mobspots.js` kept 180 m around the spawn and 60 m around hamlets free of monsters.

## 2. New placement
- **The island itself:**
  - **Prote**, a new heightfield island far out in the north-east sea: `js/terrain.js` `BLOBS.prote`, `ZONES.prote`.
  - New biome `isle`: garden green with beaches.
  - Centre (4014, −4140), about 830 × 760 m. The nearest other land is 1.2 km away.
  - Its sites are in `js/startisle.js`, which is data and geometry only.
- **The village copy:**
  - It is `hamletStart` (same id), laid out on the island by the **same** `planHamlets` code, with the same RNG index, plaza,
    fence, statue and Kleon.
  - `planHamlets` gets the spot from `g.startIsle.hamletSpots()`.
- **New places:**
  - **Skala**, the harbour hamlet (`hamletSkala`). It has its own plan, `build.js` `planSkala`: houses, stall, notice board,
    nets, pier and fishing boats.
  - The **Circle of the Masters**.
  - The **Old Watch-Post** ruins with the watch-fire.
- **Route79 (Roy 10.11):** the island is 20% smaller and laid out as one way west -> east, never back: village and spawn on
  the west edge, the Circle, Skala, the meadows, the ridge, the boars' road, Lykon, the ruins, and Nausithous' boat at a
  landing past the ruins (the exit). Land levels rise along that way. Details: `CHANGE_LEDGER.md` (route79), `js/startisle.js` SITES.
- **Monster-free areas:** `mobspots.js` keeps its 180 m clear zone round the old start, and adds one round the island spawn.
- **Mainland levels unchanged:** `levels.js` caps levels at 1–5 near the start and ramps up from there. That cap stays
  anchored at the old start spot by Elaia. `poi.js` still computes that spot but does not lay it out (`g.poiOldStart`).
  `onlineSpawn(g, T, { mainland: true })` returns it. If the anchor had moved with the spawn, the fields round Elaia
  would have risen by about 7 levels for everyone.

## 3. References removed or updated
| Reference | Change |
|---|---|
| `poi.js` `planHamlets` | With the switch on, it asks `g.startIsle.hamletSpots()` and does not call `startHamlet`. Island roads (`road.isle`) make no road hamlets. |
| `online/play.js` `onlineSpawn` | Island branch: the village gate, facing the houses (`startisle.js spawnOf`). |
| `online/tutorial.js` | Runs only on the island when the switch is on. Kleon's last lines send her to the Circle (`kleonEnd`). `afterTutorial()` starts `q_si_masters`. |
| `online/levels.js` `onlineLevelAt` | Island levels 1–6: 1 by the village, +1 per 105 m, never over 6. The start cap stays anchored at the old start (`onlineSpawn(..., { mainland: true })`). |
| `online/bestiary.js` | `bandAt` on the island = Fields of Elaia. `listAt` / `seaPick` skip anything over 6. |
| `online/jobplaces.js` | Chiron does not gallop up while she is on the island. `talkChiron` first takes Lykon's letter (`chironHandoff`). |
| `main.js` | One install line (`online/startisle/index.js`). Death haven on the island (`g.startIsle.haven`). Map blocked on the island ("Prote is on no map"). |
| `maps.js` | The island is painted as sea; its roads are not drawn; its markers are left off the world map (the minimap keeps them). |
| `online/mobspots.js` | The 180 m clear zone also covers the island spawn. |
| `statue.js` | Unchanged: it follows `onlineSpawn` / `poiHamlets`. |

## 4. Retained shared assets
- The hamlet generator, `startFence` and `startHamlet`. `startHamlet` is kept for the rollback.
- The statue, Kleon and the tutorial.
- All props: `props.js`, `citykit.js`.
- The halls' masters (`jobcast.js PEOPLE`; the island uses copies under `si_*` keys).
- The Temple of the Four Paths by Elaia (`jobtour.js`) and the four halls. (Roy 09.11: the temple was later removed from the big map; `jobtour.js` keeps the skills reel.)
- `remotefx.js`, `heroes.js makeHero`, `makeDummy`.
- Nothing was deleted.

## 5. Files
- **Added:**
  - `js/startisle.js`
  - `js/online/startisle/index.js`
  - `js/online/startisle/content.js`
  - `js/online/startisle/build.js`
  - `js/online/startisle/masterdemo.js`
  - `js/online/startisle/voyage.js`
  - `server/supabase/migrations/20261123120000_starting_island.sql`
  - `js/online/startisle/guide.js`
  - `tests/startisle_flow.mjs`, `tests/startisle_spawns.mjs`, `tests/startisle_existing.mjs`, `tests/startisle_sql.mjs`,
    `tests/startisle_guide.mjs`, `tests/quest_helper_steps.mjs`
  - this report
- **Modified:**
  - `js/terrain.js`, `js/poi.js`, `js/main.js` (3 small edits), `js/maps.js`
  - `js/online/play.js`, `js/online/levels.js`, `js/online/bestiary.js`, `js/online/tutorial.js`, `js/online/jobplaces.js`,
    `js/online/mobspots.js`
  - `tests/start_fixes.mjs`: its checks of the old start beside Elaia now run with `?oldstart=1`.
  - `js/quests.js` (quest helper: current step only; `g.questFolk` head marks), `js/ui.js` (the giver button), `tests/map_marks.mjs`
  - `server/supabase/setup.sql` (regenerated)
  - `Documentation/CHANGE_LEDGER.md`
- **Removed:** none.

## 6. Content
- **Masters:**
  - The five stand on daises in the Circle: Hippolyta, Atalanta, Autolycus, Damnameneus (Hecate) and Iaso (Asclepius).
  - "Watch a demonstration" opens a live stage. A figure with **her own body** (`g.heroRig`) holds the path's starter weapon and plays the basic combo, then each tier-1 skill.
  - The poses are the game's own (`animateRig` with `SKILLS[id].anim`). The skill light is the game's own (`remotefx.js`, as other players' casts are drawn), against a training dummy.
  - Controls: Previous, Replay, Pause, Next, Sound/Mute, Close. Keys: arrows, Space, R, M, Esc.
  - Nothing is learned or spent.
- **Quests** (`content.js`), all in Hebrew, English and Spanish:
  1. `q_si_masters` (L1) → `q_si_nets` (L2) → `q_si_crows` (L3) → `q_si_billy` (L4). Phaedra gives these.
  2. Lykon gives `q_si_boars` (L5) → `q_si_tusk` (L6) → `q_si_letter`.
  3. `q_si_letter` is level 9 and can be taken at 8. Its steps:
     - light the watch-fire;
     - take Lykon's letter;
     - sail with the boatman;
     - give the letter to **Chiron on Elaia's square**. His `q_four_paths` then goes on.
- **Monsters:** levels 1–6, the Fields of Elaia species.
  - The `g.spawnEnemy` guard on the island swaps any species above 6 for an island species and caps levels at 6. This covers pack leaders and quest hunts.
  - The village, Skala and the Circle are safe yards.
- **Boat:**
  - The voyage itself:
    - Nausithous rows her out in the game's rowing boat with her figure aboard.
    - The screen fades, and she wakes on Elaia's quay facing the town.
  - Safeguards:
    - A busy guard stops a double click from sailing twice.
    - `flags.si.left` stops her sailing again after she has left.
    - The server RPC makes the move atomic.
    - On load, a character with the flag who is still on the island is moved to the quay.

## 6b. Guidance (Roy's second brief, 05.11)
- **The guide** (`js/online/startisle/guide.js`) only runs on the island, after Kleon's lessons. It uses the game's own
  channels:
  - `ui.tip` first-time explanations (once per key; Settings > Explanations turns them off). They cover: the quest list
    and log, the `!` and `?` over heads, the Circle, the marked quest monsters, levelling up, the satchel, skills,
    health and mana potions, the minimap (the big map shows only the mainland), handing in, the boat, and arriving.
  - Advice toasts: where to go at her level (the island's areas and their monster levels), how strong a hunt's monsters
    are next to her, and a potion reminder when her health is low (at most one toast every 6 s; the potion reminder at
    most every 75 s).
  - The townsfolk's gold `!` / `?` / grey `?` head marks now also appear over the island's people. `Quests.drawSigns`
    reads `g.questFolk` (a small hook in `quests.js`).
  - A quest she can take shows a `!` on the minimap (`quests.js` `extOffer`). The island quests have explicit `takeLvl`
    values so the minimap mark and the NPC agree.
- **Quest monsters** are marked by the existing `mobmarks.js` arrow (`Quests.markGoals`): only the asked kinds, only
  inside the quest's area. `tests/startisle_guide.mjs` checks this on the island.
- **The letter quest:**
  - Its offer and steps explain the boat at the end of Skala's pier, that the crossing is one way, and Chiron on Elaia's
    square. Lykon says this too, in a third line.
  - The arrow and a `!` lead to Nausithous at the pier.
  - On arrival, a tip names Chiron and the map key.
- **Quest helper (whole game):**
  - Only the step she is on can be followed. `quests.js` `atGiver` / `guideOf`: `track(id, 'giver')` is refused before
    a quest's `return` step.
  - The tracker's "back to the giver" button shows only on that step. The arrow and the giver's map marks follow the
    current step.
  - A `giver` guide saved in an old save falls back to the current step.
  - `tests/quest_helper_steps.mjs` covers campaign and online. `tests/map_marks.mjs` now expects the button only on the
    way back.

## 7. Tests proving the new village works and the old placement is gone
Results are on SwiftShader, local only.
- `tests/startisle_flow.mjs` (PORT=…): the new-character spawn on the island village, and Stage G (no start village within
  700 m of Elaia). It also covers the statue and Kleon, the hidden map, the five masters and their demos, the whole quest
  chain with pacing, the fire and letter, the double-click boat, arrival, a reload half-way, Chiron's hand-off and the
  island death haven.
- `tests/startisle_spawns.mjs`: grid levels 1–6, band, bestiary and sea lists, the spawn guard, and live monsters at
  6 spots by day and night.
- `tests/startisle_existing.mjs`: old saves keep place, level, quests and flags; no tutorial or island state off the
  island; `?oldstart=1` brings back the old village beside Elaia with nothing on the island.
- `tests/startisle_sql.mjs`: the RPC on local Postgres. It covers every refusal, one crossing only, an idempotent second
  call, an accepted next save, and old characters untouched. It also checks that the migration can be re-run and that
  `setup.sql` includes it.

- `tests/startisle_guide.mjs`: the guide's text in he/en/es and the boat's explanation; the `!` / `?` over the masters,
  Phaedra and Nausithous; the minimap `!`; the tips; marked hunt monsters inside the area only; the level advice; the
  potion tip; the arrow on the pier.
- `tests/quest_helper_steps.mjs`: the quest-helper rule, in campaign and online.

**Results** (SwiftShader, with the machine under heavy load from other agents):
- New tests:
  - startisle_flow 45/0
  - startisle_spawns 9/0
  - startisle_existing 12/0
  - startisle_sql 16/0
  - startisle_guide 16/0
  - quest_helper_steps 13/0
- Regressions passing: start_fixes 15/0, map_marks 24/0, quest_exp 45/0, v31_world 14/14, jobs_tour 29/0, and the other
  regressions listed in the ledger.
- online_tutorial 31/1: the failing mouse-aim check fails on base too (30/2).
- online_bestiary 40/1: fails the same way on base.
- npc_overlap and online_mobs `scale` were cut short or slowed by the load; see the ledger.

## 8. Server (Roy applies; nothing was written to the live database)
`20261123120000_starting_island.sql` is re-runnable and should be pasted after `20261122120000`. It adds:
- the config row `private.online_config 'start_isle'`;
- the RPC `public.start_isle_depart(p_id, p_rev) → rev`.

The `start` row and `create_character` are unchanged. The page picks the island spawn for a world with no place.

**Before it is applied:** the boat still works. The page sets the flag and saves the quay position itself, so the server
check is skipped. Everything else needs no server change. Realtime zones are grid cells, so the island gets its own
cells without any server change.

## 9. Rollback
- **Switch it off:** set `js/startisle.js` `START_ISLE_ON = false`, or use `?oldstart=1` on one page.
- **What that restores:** the old start village is laid out beside Elaia again, new characters spawn there, and nothing
  is built on the island.
- **What stays:** the island's land stays in the world, unmarked.
- **Characters already on the island:** they must still be able to leave, so keep the migration. The RPC never blocks on
  the switch.

## 10. Unresolved / not verified
- **Multiplayer:** not tested with real clients against the live server. Only the in-page dev start and local Postgres
  were used.
- **Visuals:** not reviewed in a real GPU browser. Tests run on SwiftShader, where the voyage takes about 2.5 minutes of
  wall time; it should be about 12 s on a real machine.
- **Leaving early:** a player can still leave the island early by rowing a boat or by a staff teleport. The quest stays
  open and Chiron still takes the letter.
- **Kill pacing:** the flow test counts only the kills the quests require. With them she reaches levels 3, 4, 5, 6, 7
  and 8 across the quests, and 9 after the letter (at ×.40). Real play adds kills, so expect about 9 → 10.
- **No world-map marker:** the island has none. The minimap and the quest arrow guide her on it.
- **Tips are once per device:** `ui.tip` remembers what it has shown in the local save, so a second new character on the
  same device gets the advice toasts and head marks, but not the explanations again. This is the game's existing rule.
- **Island quests start on talking:** there is no separate Accept button, as before. The tips explain that the `!`
  means a quest and that talking takes it.
