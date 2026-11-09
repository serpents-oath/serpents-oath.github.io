# The Rootbound Delve (dungeon 1, levels 20-30): audit of the whole run

Roy, 09.11: "the PQ for levels 20-30 (Rootbound Delve, lobby by Stymphalos, warden Deiokos) does not work. You enter and everything is
fine, but in practice you cannot really get through it. Make sure everything works, that there is a way out at the end, that you get what
you are supposed to get. And the window that opens when you talk to the NPC should be in the MIDDLE of the screen and WIDE, not tall."

Branch `pq51` (from master `babea91`). Test: `tests/rootbound_run.mjs` (below). No SQL changed.

## How it was audited

The old end-to-end test (`tests/dungeons_flow.mjs`) teleports her from room to room and kills monsters by calling `damage(1e7)` on all of
them, so it can never meet a gate she cannot open or a monster she cannot find. The new `tests/rootbound_run.mjs` walks the dungeon the way
a player does: WASD through the game's own input (`input.keys`, steered every 60 ms toward each waypoint), the realm's walls, gates and
colliders are real, the interactions are pressed with the use key (T), the window is opened by the use key too. After she is inside nothing is
teleported. Solo, and with a second (fake) party member (see "Test" below). Result: **122 checks, all pass** (page errors: none).

## The route, room by room

Rooms lie north (-z) of the mine's mouth, 5 m wide / 6 m long passages between them, a gate across each passage (data.js `route`, realm.js
`layoutOf`). z are the realm's coordinates.

| # | Room (id) | Size | z | Goal | What the player does | Gate behind it opens when |
|---|---|---|---|---|---|---|
| 0 | The mine mouth (`entry`) | 14 x 9 | 0 .. -14 | none | arrives (z -2.5), walks north. The mouth (x 0, z -.5) is a "Leave the dungeon" prompt (mid-run exit) | at once |
| 1 | The Miners' Hall (`hall`) | 26 x 16 | -20 .. -46 | clear 3 waves | w1: 3 kobalos + 1 trapdoor spider; w2: 2 troglodytes + 2 kobalos; w3: elite troglodyte + 2 sporelings. Panel: "Wave n of 3" | every monster of wave 3 is down |
| 2 | The Sluice (`sluice`) | 24 x 18 | -52 .. -76 | two winches | two winches (x +-6.6) turned within a window: party 6 s, alone 5.8 s (x1.25 per miss, up to x2); falling rocks every 4.2 s; 2 kobalos wake after the first turn | both winches turned |
| 3 | The Overseer's Quarry (`overseer`) | 22 x 20 | -82 .. -104 | kill | the Overseer (85,900 HP) | it is dead (+12% of the reward EXP at once) |
| 4 | The Root Seal (`gate`) | 10 x 10 | -110 .. -120 | ready | "I am ready" at the seal (x 0, z -116): alone one word; a party all, or 20 s after the first | the ready check passes (the boss spawns in the lair) |
| 5 | The Lair (`arena`) | circle r 19 | centre z -145 | boss | Rootmaw (801,500 HP) engages when she is 16 m from the centre; the gate behind her shuts (`arenaLock`) until it dies or everyone falls (a wipe resets it; she rises at the seal) | the server says the boss fell |
| 6 | The Silver Cache (`reward`) | 12 x 12 | -170 .. -182 | claim, leave | the silver cache (x 0, z -177.5): "Open the silver cache"; the **exit portal** (x 3.4, z -175.5): "Leave the dungeon" | -- |

Stage numbers (0..6) follow her into each room; the server's `STAGE_INVALID` rule (one room at a time) held in every run.

## Defects found and fixed

1. **The hall could never be cleared (the "cannot get through"): an ambusher in wave 1.** Wave 1 holds a *trapdoor spider*. That species is an
   ambusher (`T.ambush = {r: 4}`): it stays hidden under its lid ("lurk") until she is within 4 m, whatever the dungeon gives it as aggro
   (26 m). Measured: a spider 5 m from her with aggro 26 stays `lurk` for ever (6 game-seconds, it never woke). It spawns on the ellipse 4.8 m
   west of the hall's centre line, so a player running up the middle never gets within 4 m. A wave is over only when every monster of it is
   down (`instance.js` `combat`), so with the three kobalos dead there is nothing to see, the panel says "Wave 1 of 3" and the first gate stays
   shut for ever. Fix: `instance.js` `spawn`: inside a run no monster is an ambusher (a copy of its type without `ambush`; the state `lurk`
   becomes `idle`, aggro 26 applies as to every other monster of the dungeon). Test: after the wave spawns, no monster is `lurk`/`ambush`.
   (The generic `spawn` serves all five dungeons; the bosses already set `ambush:false`.)
2. **Leaving at the end left the reward behind.** The "Leave the dungeon" prompt in the cache room (and the mouth) called `leave()` straight
   away. The reward is rolled only by `dungeon_claim`; a player who walked up to the cache and pressed the use key on the *nearest* prompt
   (the leave prompt sits 4 m from the cache with an overlapping radius) went out with nothing: no roll, no EXP, no satchel items.
   Fix: `exit()` (used by both leave prompts in the cache room): if the boss is down and she has not claimed, it claims first (the results
   window opens and has the Leave button); `leave()` itself also claims quietly first (toast "Your reward was put in your satchel") so no
   path out of a won dungeon loses the reward.
3. **No visible way out at the end.** The only exit was a "quiet" prompt (no marker on the ground, no dot). Fix: dungeon 1's cache room
   now has an exit portal: a timber door-frame with a pulsing pale plane and a ring on the floor, a lamp, a marked interaction "Leave the
   dungeon" (realm.js `props.exitPortal`, instance.js). The hoard keeps its own prompt; the old quiet leave prompt stays (now safe).
4. **The warden's window** (`ui.js` `infoWindow`) had no placement of its own and was a 440 px column that grew down from wherever it
   was made. Now centred by CSS (both axes, also after a resize), 920 x (up to 520) landscape (`min(920px, 92vw)` x `min(520px, 80vh)`), two
   columns (left: the dungeon, levels, keeper, warnings, what it gives; right: the party, the way in, the other dungeons), each column
   scrolls inside it when the screen is small, below 560 px wide it stacks into one scrolling column. The reward window is a centred 520 px
   plate (`dgrw`). Previews: `/mnt/project-files/serpents-oath/previews/pq-window-*.png` (960x540, 1920x1080, 1280x720, 640x400, 700x360, 420x760,
   he and es at 960x540, the reward window). Other NPC windows (job halls, masters, the shared NPC dialogue) are different components
   (they do not use `.dgwin`/`gameWindow`) and were **not** touched; the other four dungeons' warden windows share `infoWindow` and have the same
   new shape.

### Checked and found working (no change)

Lobby placement by Stymphalos, the NPC prompt and the window, the circle rule (a refusal in words outside it); entry and the zone; the entry
gate; waves 1-3 (every monster type exists, the objective panel advances, toasts); the sluice alone (the winch interactions, the solo window,
the adds) and with a second hero (the party window, one word at the seal is not enough with two inside); the Overseer; the seal's ready
check; the boss's rise, the arena lock, phases, the server's hold at 1 HP, its death and the gate to the cache; the stage counter; cleanup
after leaving (no run, no monsters, no interactions, no window left); a second run is accepted at once (there is **no re-entry cooldown**
anywhere, page or SQL: nothing to message); the mid-run exit at the mouth; a wipe (covered by `dungeons_flow.mjs`: the boss whole again, she
rises at the antechamber); death inside (30% EXP of the level, rises at the room's checkpoint). Camera: fixed yaw untouched; the realm's tall walls
stand on the far sides.

### Flagged, not changed (decisions for Roy, or a SQL change)

* **The boss's HP does not depend on the party.** `tools/dungeon_calib.mjs` (this branch, master identical): 6 at level 30 = 7.0 min, 6 at 25 =
  11.5, 4 at 30 = 10.8, 6 at 20 = 19.3, **1 at level 30 = 44.6 min with perfect uptime** (about 70 min at 25 and nearly 2 h at 20). The server
  closes an instance 7200 s after it was opened (`dg_sweep`, `max_life_s`), and its anti-cheat rate is per member. So a lone low-level player
  is told "solo allowed (very hard)" and in practice cannot finish. Scaling the boss's HP by the party's size at `dungeon_open` is a
  server (SQL) change in `private.dungeon_instances.boss_hp`; per the brief, not done. Suggested: `boss_hp = hp x clamp(n / 4, .35, 1)`-style
  rule in a NEW migration, plus the same factor in `devDungeonServer`.
* **EXP shown vs. EXP received.** The results window lists the nominal 5200 EXP; the game's global `EXP_RATE` (.7, "levels 30% slower", `js/pacing.js`) applies
  to this too (5200 -> 3640, measured), as to every other EXP source. Delivered, but the window says the bigger number.
* Real-server multiplayer paths (zone channel, the realtime authority for monsters) cannot run here; the stand-in server and the fake second hero
  exercise the same page code. `dungeons_sql.mjs` (75), `dungeons23_sql.mjs` (32), `dungeons_deep_sql.mjs` (25) pass on a local Postgres: the page's stand-in and the SQL agree.
* The solo/party sluice window and the ready word run on the shared wall clock (`net.now()`); on a client that runs under ~20 fps the
  solo window (5.8 s for 13 m) shrinks in game terms. The test sets the page clock to the game's own time for this reason; the game itself unchanged.

## Rewards: what the player gets (and how it was verified)

Roll: `rollReward` (rules.js) = SQL `dungeon_claim` + `dg_roll_loot` (the migration `20261126120000`): rolled once on the server per member who
was inside and at the kill (or within 120 s), `dungeon_ack` after the page applied it (grants for the anti-cheat), `dungeon_pending` brings a
roll that was never acknowledged (closed tab) on the next sign-in. The results window (`#dg-reward`, "Your reward") lists every line.

| Reward | Amount / chance | Delivered by | Verified |
|---|---|---|---|
| EXP | 5200 (x .7 global rate = 3640 on the bar) | `g.giveExp` | exp bar up by the roll x .7 |
| + the Overseer | 12% of it (624 nominal), once, at its death | `miniboss()` | -- |
| Drachmas | 900 +-10% (810-990), paid exactly (the online x1.5 is cancelled) | `g.onLoot('drachma')` | count up by exactly the roll |
| Potion of the band (`potion_hp3`) | 85%, 2-4 | satchel | in the satchel, in the window |
| `potion_mp3` | 60%, 2-3 | satchel | idem |
| `m_stone` (Ancient Stone Shard) | 60%, 2-4 | satchel | idem |
| `m_iron` (Tarnished Iron) | 50%, 1-3 | satchel | idem |
| `m_spore` (Spore Cap) | 40%, 1-3 | satchel | idem |
| `m_crystal` | 10%, 1 | satchel | -- |
| `relic` (Ancient Relic) | 50%, 1-2 | satchel | seen in the window |
| (never nothing) | if no row hit: 2 of `potion_hp3` | -- | rule test |
| Gear | 55% chance of one piece (any class): 83% Normal of level 24-30, 15% Rare (level 30), 2% Epic (level 30), no Legendary | `dropItem` from the roll's seed (the same piece on every try) | piece listed in the window, in the satchel |

Delivery: claimed once per instance (a second claim pays nothing: "You already took this reward"), applied once on the page
(`g.flags.dgApplied`), acknowledged to the server; a boss felled and the hoard never opened is now claimed on the way out (defect 2).
The test checks, solo and with two inside: the window lists EXP, drachmas and every rolled item; EXP moved; drachmas exactly the roll; every
rolled item is in the satchel; the stand-in server marks it acknowledged and applied once; Close keeps her in the room, Leave goes out.

## The way out

* End: the **exit portal** in the Silver Cache room (east side, door-frame of pale light), prompt "Leave the dungeon" with the ground marker; or the
  "Leave the dungeon" button of the results window; or the older quiet prompt south of the cache (all take the hoard first when she has not).
* Mid-run: the mine's mouth in the entry room (prompt "Leave the dungeon"); after a wipe she rises at the Root Seal, outside the lair, and may
  walk back through the open gates. While the boss is alive and she is inside the lair there is no way out (by design: `arenaLock`).
* Leaving fades out, cleans the run (monsters, telegraphs, props, interactions, windows, listeners), puts her in the lobby's circle, tells the server
  (`dungeon_leave`); a solo run closes at once. Coming back opens a new instance (no cooldown).

## Test

`PORT=<free> node tests/rootbound_run.mjs` (`SHOTS=<dir>` keeps pictures, `SLOW=3` stretches limits; ~25 min on the software renderer):
solo run, then a run with a second member: the page is told a second hero stands in the instance's zone (`run.net.players`) and the stand-in
server holds him as a member (n = 2); he turns the second winch and says ready through the same page calls another page's words would. It
also checks the window geometry (centred within 6 px on both axes, landscape, inside the screen), the lurker rule, every prompt, the
reward lines, the exit, cleanup, a second run, the mouth. Related: `dungeons_flow.mjs` (47), `dungeons_rules.mjs` (114/2), `dungeons23_rules.mjs`
(112/4), `dungeons_deep.mjs` (105/2); the failures are the calibration tools' HP drift and are the same on master `babea91`.
