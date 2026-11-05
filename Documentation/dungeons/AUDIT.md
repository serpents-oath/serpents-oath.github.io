# Party dungeons: audit of what exists

Brief: `party-dungeons-brief.md` (Roy, 05.11). Branch `dungeons`, base `fbd0d53`.
This page lists what the game already has for party dungeons, with file:line references at that base, and what was missing.
DESIGN.md says how the gaps are filled. Line numbers drift; the names do not.

## 1. What the dungeons reuse

| Need | Existing system | Where | Reused how |
|---|---|---|---|
| Party, its cap and leader | social layer: `party` in `social_state` (`id, leader_id, members[id, name, level, online, zone]`) | `js/online/social/rules.js:5` (`PARTY_MAX = 8`), `js/online/social/index.js:259` (`g.social.state()`) | The entry rules read the party from here. The cap is `PARTY_MAX` (the brief: "use the project's cap"). |
| Who runs a monster | one runner per shared monster (lowest character id); the others play puppets; deaths are shared (`mk`); telegraphs made during the runner's step are replicated | `js/online/authority.js:1-60`, `:89` `installAuthority`, `:357` `remoteHit`, `:590` `owns` | The boss and every room monster run on one page under deterministic names. No second simulation layer. |
| Realtime channel per place | zone per realm: `zoneOf` gives `r.<realm id>` | `js/online/realtime.js:92`; `sendZone`/`onZone` at `:550` | Realm id `dg:<instance uuid>` gives zone `r.dg-<uuid>`: one channel per instance, with no new channel code. |
| Realtime RLS | zone policies on `realtime.messages` | `server/supabase/migrations/20261027140000_phase_h_realtime.sql`, `20261029140000_realtime_social.sql` | A RESTRICTIVE policy (`rt_in_dungeon`) is added on top, so `zone:r.dg-*` is readable and writable by the roster only. |
| A separate place | realm contract: `enterRealm`/`leaveRealm` (root, colliders, lamps, `sky` override, `blocked`, `points`) | `js/overworld.js:170-185`; interiors `js/interiors.js:641` (sky values), `:1169` | `realm.js` builds a realm of this contract per instance. |
| Death and checkpoint | rise at `g.realmCheckpoint` in a realm; enemies disposed on rise | `js/main.js:1025-1048` | One change: a realm with `keepFoes` keeps its monsters on rise (`main.js:1040`). The others are still fighting them. |
| Boss HP bar | `bossBar(name, title)` (`.bb-fill`, `.bb-ghost`, `.bb-mark`), `.bossbar.gone` fade | `js/boss.js:447`, `style.css:1706-1726` | Same bar, plus a phase strip and threshold ticks (`ui.js`). |
| Enemy base, scaling, AI hooks | `Enemy` (damage, die, finish, rigbatch), `ETYPES`, `g.spawnEnemy`, `g.enemyClass` | `js/entities.js:839`, damage `:1506`; `js/pacing.js:54` `monsterStats`, `underLevelMul` | `DungeonBoss extends Enemy`. Room monsters are existing kinds (kobalos, troglodyte, trapdoorSpider, sporeling) at the dungeon's level. |
| Telegraphs | `g.proj.circle / cone / lane` (ground markers with `set(k)`, `kill()`) | `js/entities.js` (proj), replicated by authority | Every dangerous part draws one for its whole wind-up. |
| Break / stagger | the break meter sets `e.stunT` on bosses | `js/online/jobs/breakmeter.js` | `stunT` cancels a wind-up into a stagger (`boss.js`). |
| Loot | `dropItem(lvl, grade, rnd, {heroLvl, free})`; coin income ×1.5 online | `js/drops.js:70`; `js/shops.js:36-37` | Reward gear is `dropItem` with a seed the server rolls (same item on every retry). Drachmas are paid net of the ×1.5. |
| Anticheat | `ac_flag(source ∈ save, progress, witness, client, auto, gm)`, `private.admin_grants` (grants that the save check accepts), `ac_item_level` | `server/supabase/migrations/20261110140000_anticheat.sql`, `20261110180000_anticheat_rules.sql` | Implausible damage reports raise an `auto` flag. An acknowledged reward is written as grants, so it is not an unexplained gain. |
| Windows and icons | `gameWindow`, `putIcon`, `onlineCss` | `js/online/inspect.js` | The NPC window and the reward window use the same frame. |
| NPC rigs | `makeBlacksmith` etc. | `js/cast.js` | The warden NPC. |
| Lobby placement | `PLACES` (Stymphalos ≈ (-1129, 602)), `world.ground/depthAt/inBounds` | `js/terrain.js` | Fixed bearing and distance candidates, filtered on terrain only, so every page puts the lobby in the same spot. |
| Boss caves (prior art) | instanced-like boss arenas in the open world, with a shared bar via `remoteHit`, HP × party | `js/online/bosscaves.js:51` table, `:424`, `:556`, `:606` | Read as prior art. Dungeons do **not** fork it: the boss caves have no server state, no route, no instance and scale HP with the party, which the brief forbids. |
| Dungeon level bands | `dungeonBand`, `dungeonLevel` | `js/mlevels.js:73-77` | Not needed: room monsters use the range's floor +2 (+4 for elites). |
| Reference DPS | `tools/jobsim_*.mjs` (old rules), the engine's 05.11 skill rules | `tools/jobsim_all.mjs` | The calibration tool (`tools/dungeon_calib.mjs`) runs both. |

## 2. Gaps (none of these existed)

1. **Instances.** No server row describes a party's private copy of a place. The open world, the caves and the boss caves are shared. Added: `private.dungeon_instances / _members / _rewards / _log`.
2. **Entry validation.** No server-side "party in range, online, present, under the cap" check. Added: `dungeon_open`, with the same rules mirrored in `rules.js entryCheck`.
3. **Server-authoritative boss HP.** Monster HP lives on the runner's page. The boss caves' shared bar is a broadcast with no server tally. Added: `dungeon_hit` tallies each member's reports, capped by a token bucket from the calibrated reference DPS. The page holds the boss at ≥ 1 HP until the server says done.
4. **Idempotent completion and loot.** Kill rewards are page-side (`onEnemyKilled`). Added: a reward row per (instance, member), a primary key so there is never a second, `dungeon_claim` (rolled once), `dungeon_ack` (written once as grants) and `dungeon_pending` (a page that died between the two).
5. **Reconnect.** Nothing put a dropped player back into a private place. Added: `dungeon_open` answers the live instance (`existing`). `dungeon_enter` re-enters within the grace. Room state comes from the host (`rm`). Monster deaths come from the runner's dead-set.
6. **Lifecycle and cleanup.** No timeouts for private places. Added: `dg_sweep` (idle 1800 s, max life 7200 s) on every call, the page's `cleanup()`, and a leak test.
7. **Telemetry.** Nothing recorded per-run events. Added: `private.dungeon_log` (open, enter, stage, boss_start, wipe, too_fast, done, reward, ack, leave, closed, plus page events through `dungeon_beat`).
8. **A boss with a scripted, multi-part, phase-driven fight.** `js/boss.js Boss` is the campaign's story boss: one page, no network. Bosscaves bosses are reskinned monsters. Added: `bosscore.js` (pure script) and `boss.js DungeonBoss` (parts, phases, telegraphs, soft enrage, stagger, exposed core).
9. **Solo-safe group mechanics.** No existing mechanic needs two players. Added: `mechanics.js` (Winches with a solo window that widens on each miss; ReadyCheck with a 20 s fallback).
10. **HP calibration.** No tool tied boss HP to job DPS. Added: `tools/dungeon_calib.mjs`.

## 3. Risks found during the audit

- **Monster damage scaling is steep.** `monsterStats` turns a boss blow of 34 at level 20 into about 110. A level-20 hero has 82+18·20 = 442 HP. The bite (×1.45) is about 36% of that: hard but survivable. Each blow is judged with `underLevelMul` on each page.
- **Death disposed every non-story monster.** That would have reset a party's room for everyone when one member died. Fixed with `keepFoes`.
- **The authority runner swaps `g.player` for a proxy during its step.** The run controller reads its own hero through `hero()`, which falls back to the last real one.
- **Night scaling (`nightTick`) changes monster HP.** Dungeon monsters spawn with `night: false`, and the boss sets `noNight`.
- **The engine's self-check against jobsim is off by up to 38%** (hecate: the engine's rotation is weaker than jobsim's). The calibration takes jobsim's per-job numbers as the base and the engine only as a new/old-rules ratio. See DESIGN.md, Calibration.
