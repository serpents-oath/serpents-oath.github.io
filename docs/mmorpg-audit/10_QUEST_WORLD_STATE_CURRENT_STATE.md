# 10 Quests, Story Flags & Shared World: CURRENT STATE

Master a14f652. Story text/scenes were NOT edited or spoiled here (no dialogue quoted). Tags EXISTS / PARTIAL / PLANNED.

## 1. Structure found
* Campaign story: `js/story.js` (2,742 lines; prologue with Val and Roye, the Olympus vista, chapters) driven by `g.story` (`done` set). Side quests: `js/quests.js` (about 82 quest entries (`id:` lines), `Quests` class with `act{}` objectives and `done` Set). Job quests: `js/online/jobquests.js`, `js/online/jobs/*_quests.js`. Prometheus / Deucalion appear in monsters/bestiary/horde/audio/fx code (`js/rpg.js`, `js/horde.js`, `js/online/bestiary.js`); I did not enumerate the authored branches beyond that.
* Online: the main story is not played; the world save marks the prologue done (`ONLINE_STORY = { ch:'ch1', done:['p_night','p_shop'] }`, `js/online/play.js`). New characters start on the starting island Prote (`js/startisle.js`, `js/online/startisle/*`, levels 1-10; server `start_isle_depart`), an interactive tutorial by Elder Kleon (`js/online/tutorial.js`, flags `flags.tut`, `tutDash`, `tutDone`), then the boat to Elaia. Side quests get online levels from the area (`js/online/questlevels.js`); quest EXP x1.5 online (`ONLINE_QUEST_EXP`).

## 2. Where each state lives (classification)
| State | Scope | Stored in | Validated by |
|---|---|---|---|
| Quest active steps (`quests.act`), done list (`quests.done`), tracker | character-local | `characters.world.quests` (client-saved blob) | client only, except the server READS `quests.done` / `act[..].s` for gates (below) |
| Story progress (`story.done`), tutorial flags, discoveries (`flags`, `discovered`) | character-local | world blob | client |
| Quest items (kind `quest`/`key`) | character-local, never traded/dropped on the ground for others | `hero.items`, untradeable list server side, personal ground loot (`netloot personal`) | server `trade_untradeable`, anticheat `quest_item_excess` (low, > 99) |
| Job oath/tier quest passes, lessons | character-local, SERVER-GATED | `private.job_quest` (~28 rows by planner estimate, config of which quest gates which oath/tier/path), checked in `job_advance` / `learn_job_skill` against the SAVED world | `private.job_quest_passed(w, ...)`, `private.quest_done(w, quest)` (setup.sql:3655, 20261106120000_server_checks.sql) |
| Q "four paths" lethe water | character-local, one-time claim | `characters.lethe_claims` | `claim_quest_lethe` (setup.sql:2756): once per quest id, requires an active job, rev check; does NOT check the quest is done |
| Start-island exit | character-local | flag `flags.si.left` in the world; saved atomically with position by `start_isle_depart` (setup.sql:9948) | server checks position, step, level, rev, idempotent |
| Party / instance | instance-local | `private.dungeon_instances/members/rewards/log` | server (dungeon_* RPCs); reward once per member (PK) |
| Caves' shared cycle kills | global (all players, per 900 s world-clock cycle) | `public.cave_cycle_kills` (via `cave_kills`, `cave_kills_add`) | server checks cycle in [now-1, now+1], idx 0..399, <= 64 per call; NOT which player or where |
| Shared monsters (bosses, giants, knights, roamers), weather, world clock | global per zone, peer-owned (lowest character id owns), clock server (`world_clock`) | Realtime broadcast, no database | peers, signed messages (doc 08 S-09) |
| EXP from quests | character-local | `characters.level/exp` | `report_progress` bucket |
| Quest rewards (items, gear, coins) | character-local | world blob / purse | client (bucket for coins/EXP) |

Rule "one player completing a quest must not alter another player's private flags": SATISFIED by storage (every quest/flag lives in the player's own character row; no RPC takes a quest state for another character; party/friend/trade functions never touch `world.quests`). Shared-world events are limited to the global rows above.

## 3. Event triggers and where validation happens
Kill/collect/talk/discover events are raised in the client (`Quests.onKill`, `onDiscover`, NPC interaction) and counted on the page (`tests/quest_parallel.mjs` header: "the server keeps no quest progress, only the level's EXP"). Shared kills credit the striker (`mk` by) and, for bosses, everyone who hurt it (EXP), loot only to the killer's page. Party kill credit for quest objectives is the striker's own counting; there is no party-shared objective.

## 4. Reconnect / transfer
World saves happen at most every 15 s plus on leave and `pagehide`; quest steps are saved with the next save, so an abrupt loss (crash, power) can lose up to ~15 s of quest progress and re-grant nothing twice (rewards are applied when the page marks the quest done, inside the same saved world). Zone travel is client-side within one world; dungeons use server instance state and a pending-reward recovery (`dungeon_pending`).

## 5. Baseline
Live: `private.job_quest` ~28 rows (planner estimate); characters 5; `cave_cycle_kills` is a transient table (cleared two cycles back). No per-quest completion counts exist server-side, so "quest progression before/after" cannot be compared from the database; only from world blobs (T-Q1 gives a read-only query shape).
