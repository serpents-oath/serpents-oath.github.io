# TARTARUS special event (BETA ONLINE)

Roy 19.11: "build the TARTARUS special boss event". Spec: `SerpentsOath_TARTARUS_Special_Event_Implementation.md`
(project files, `refs/tartarus/docs/`), reference art 01 / 02. This page is what was built and where it differs.

## What a player sees

1. **Notice.** Every page shows `SPECIAL EVENT INCOMING — TARTARUS`, the site's name and a synchronized `05:00` clock;
   the site is pinned on both maps; a burning ring (30 m) with eight beacons stands on the land there.
2. **Lock.** At `00:00` the server draws at most **10** of the characters standing alive inside the ring (one per
   account, by a logged random seed). `GOOD LUCK`. Everyone else inside is thrown out past the chains.
3. **Eruption (14 s).** The land quakes and the arena rises 4.5 m out of the ground: a cracked stone floor, the buried
   head with its maw on the far side, fourteen petrified wrists chained together round it (the barrier).
4. **Fight.** Tartarus is the land. Players strike its **hands** (six slots, 3 to 5 up at once); every blow on a hand
   takes the boss's pool down. About 3 minutes from GOOD LUCK to the seal, at any level (Roy 20.11). Four phases at
   100 / 75 / 50 / 25 %; the pool stops at each line for 6 s.
   - Blows of the land, each with a red warning on the floor before it lands: Stone Knuckle (fist + aftershock ring),
     Grasping Sweep (a hand falls flat along a wedge), Faultline Pursuit (cracks from the maw at players), Fingers of
     the Condemned (small hands in marked cells), Buried Judgment (bursts that follow one player), and from phase III
     the heavy ones: Abyssal Inhalation (the maw pulls and bites), Underworld Pulse (a wave with a safe band), Prison
     of Stone (pillars that stand a while). Phase IV chains two blows.
   - **Chains of Erebus** (phases III, IV): every 50 s the hands are warded for at most 18 s; breaking the two chain
     anchors ends it early.
   - **The Final Seal**: the last 8 % belongs to the hands that stand; all must be broken inside a 45 s window. A missed
     window heals the standing ones and leaves every fighter at 1 HP ("One Breath from Oblivion"), then 5 s of quiet.
   - A fighter who falls rises after 12 s at the arena's near edge with half her hit points (no grave, no EXP loss).
   - The others watch from outside the chains (`SPECTATOR`); they cannot enter, strike or be struck.
5. **End.** `TARTARUS SEALED`: each eligible fighter's reward goes into her satchel (EXP, drachmas, materials,
   potions, one piece of gear of her level); rare finds lie on golden seals in the arena for 2 minutes, one per fighter,
   first to reach each. Then the land closes and the world is as it was. Failed (20 minutes, or everyone gone) and
   cancelled events close the same way with no reward.

## Where things are

| | |
|---|---|
| `js/online/events/tartarus/core.js` | numbers (`TT`), the ten sites, phases, attacks, shapes: pure, shared with the tests |
| `.../server.js` | the RPC wrapper and the in-page stand-in of the SQL (dev start, tests) |
| `.../model.js` | the land's body: one skinned stone mesh + one glow mesh on one skeleton |
| `.../arena.js` | the arena in the world, the hands as targets, the warnings, this hero's part of the fight |
| `.../hud.js`, `texts.js` | the screen (he / en / es) |
| `.../index.js` | the watcher on every page; `startTartarus(ctx)`, `cancelTartarus(ctx)`, `tartarusStatus()` |
| `server/supabase/migrations/20261227100000_tartarus_event.sql` | config, tables, the state machine, rewards |
| `tests/tartarus_rules.mjs`, `tartarus_sql.mjs`, `tartarus_flow.mjs` | the rules and a fight on paper; the SQL; the game in a browser |

## Authority

The server decides: who may start (ADMIN only), the site, the clock, the ten, the boss's hit points, which hands are
up, the phases, the shield, the seal, defeat / failure, every reward. There is no server process: the state machine is
advanced under a row lock by whichever call arrives next (`private.tartarus_tick`), and everything is timestamps in
tables, so a server restart or a page reload changes nothing.

A page reports only the damage its own blows did (`tartarus_hit`, capped by a bucket of 3 x the reference damage of her
level, as the party dungeons' bosses) and judges the land's blows on its own hero, as every monster's blow is judged in
this game. The land's attacks are not sent at all: every page works the same attacks out of the event's seed, the phase
times and the roster, so no page "runs" the boss and nothing has to be handed over when someone drops.

Rewards: `tartarus_claim` rolls once per (event, character) and keeps the roll; the page puts it in the satchel and
calls `tartarus_ack`; a page that dropped in between finds it in `tartarus_pending` at its next start. A second claim
answers the same roll. The premium drops are rows on the server; `tartarus_grab` gives a slot to the first fighter who
asks, one per character. A fighter who was away more than 120 s in a row is not eligible.

## Integration with the special-events framework

The framework (branch `specialevents`) owns the GM command, the list window and the scheduler. It registers
`{ id: 'tartarus', start: startTartarus, cancel: cancelTartarus, status: tartarusStatus }` from `index.js`.
- `startTartarus({ g, eventRow })` on an ADMIN's page calls `tartarus_admin_start` (the server refuses anyone else and
  answers the running event instead of making a second one). If the framework's own SQL starts it, it should call
  `private.tartarus_start(uid, char, opts)` and may keep the answer in its row's `params`; `startTartarus` then only watches.
- Pages do not need the framework to take part: `installTartarus(g)` (one line in `main.js`'s online install) listens for
  the server's `tartarus` word on `chat:global` and polls `tartarus_state` (60 s when nothing runs).
- Dev, no account: `?mode=online&play=1&lvl=200&tartarus=20&ttsite=thebai_se`, or `__g.tartarus.dev({ notice: 20 })`.
  On a signed-in ADMIN page: `__g.tartarus.start()` / `.cancel()` in the console (the server checks the role).
- Test notice shorter than 5:00 on the real server: set `allow_test` to true in `private.online_config` key `tartarus`
  (off by default; the SQL then accepts `{"notice_s": 30}`).

## Tuning

Roy 20.11: "Lower the boss's HP, make it low regardless of level. It should take 3 minutes to kill him." The whole fight,
from `GOOD LUCK` / the eruption's end to `TARTARUS SEALED`, is about 3 minutes for an ordinary party of any level and size
(it was 7-11 minutes). The 3 minutes include every fixed pause: the start (3 s), the three phase gates (6 s each), the Chains
of Erebus, the Final Seal and the time lost to the land's warnings. None of those timings had to change to fit; only the hit
points did:

- `base_hp` **1.4e9** for ten at level 200 (was 6.5e9).
- The levels count **linearly**: hit points = `base_hp` x (sum of the chosen's level weights / 10) x (n / 10) ^ (`hp_exp` - 1).
  A level-30, a level-100 and a level-200 party of the same size take the same time (the pool follows their damage, the weights
  are `lvw`, the same as the damage allowance). Before, `hp_exp` also bent the levels, so low parties were quicker.
- `hp_exp` **1.15** (was 1.1) now works on the party's size alone: a small party gets a little less than its share.
- `hand_exp` **1** (new): a hand has `hand_hp_frac` (3.5 %) x (10 / n) ^ `hand_exp` of the pool, so a small party has fewer,
  bigger hands to break and walk between (ten: 3.5 % as before; five: 7 %; one alone: 35 %, more than a phase, so she never
  has to change hands inside a phase).
- `target_min_s` / `target_max_s` 120 / 240 (were 420 / 660; they are only read by the tests).

Source of the damage numbers: `tools/dungeon_calib.mjs` (one level-200 character on a dummy: 1.75 M to 2.25 M a second by job,
mean 1.965 M = `ref_dps`; a level's weight scales it). The fight on paper (`tests/tartarus_rules.mjs`: the stand-in server, the
real attack schedule, gates, shield, seal, walking and dodging played; 3 seeds each; ORDINARY = on-level gear and slower feet,
STRONG = +25 % damage and clean dodging), from GOOD LUCK to TARTARUS SEALED:

| party | level | 1 alone (melee / ranged) | 5 | 10 |
|---|---|---|---|---|
| ordinary | 30 | 3:43 / 1:57 | 2:34 | 3:05 |
| ordinary | 100 | 3:43 / 1:57 | 2:34 | 3:04 |
| ordinary | 200 | 3:43 / 1:57 | 2:34 | 3:04 |
| strong | 30 | 2:29 / 1:29 | 1:53 | 2:33 |
| strong | 100 | 2:29 / 1:29 | 1:53 | 2:33 |
| strong | 200 | 2:29 / 1:29 | 1:53 | 2:33 |

One alone is the widest: a melee hero is the target of every blow and spends most of phases III and IV dodging, a ranged one
stands back. Ordinary parties of two to four land about 2:10-2:30, six to nine 2:40-3:05. A forged page (x50 damage, never
dodging) is still held over a minute by the allowances and the gates. The numbers are in the config row, so Roy can change
them in the SQL Editor without a release (`base_hp`, `hp_exp`, `hand_exp`, `phases`, `shield`, `seal`, `reward`, ...);
running the migration again writes the whole row anew.

## Deviations from the spec (and why)

- **Hands' level and the boss's hit points.** The spec has a level-200 boss. The game's level rule makes anyone more than
  20 levels under a monster miss every blow, so on each page the hands are that hero's own level and the server scales the
  pool by the levels of the ten instead (ten at 200 = the base). `level_scale: false` in the config turns the scaling off.
- **Positions are the pages' word.** This game has no server-side positions; "inside the ring" is each page's own
  report (as everywhere else online). The server takes one character per account and only fresh reports.
- **No wipe.** The spec leaves failure open; here the fallen rise after 12 s and the event fails only on the 20 minute
  clock or when every fighter has been gone 120 s.
- **Spectators** watch from the terraces outside the chains with the normal camera; there is no free spectator camera.
- **Rewards go to the satchel**, the premium ones lie as the game's ground drops but are handed out by the server
  (a plain ground drop would be this page's own word). No new item ids were invented: relic, ichor, adamant, golden
  apple, phoenix feather, titan ember, the large potions, gear of her level (never over 200).
- **Audio** reuses the game's quake, slam and roar sounds; no new sound or music was written.
- **Not built:** the GM chat command, the events list window and the daily scheduler (the framework's); a free
  spectator camera; a new music track; voiced lines. Wild monsters are not cleared from the site.

## Performance

The arena adds 4 draw calls to a frame (stone, its pass in the sun's shadow, glow, the floor's warnings), plus one HP
plate per struck hand. 109 bones written by hand once a frame (not scene objects); no per-frame allocation in the arena.
The measured numbers are in `Documentation/CHANGE_LEDGER.md`.
