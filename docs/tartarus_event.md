# TARTARUS special event (BETA ONLINE)

Roy 19.11: "build the TARTARUS special boss event". Spec: `SerpentsOath_TARTARUS_Special_Event_Implementation.md`
(project files, `refs/tartarus/docs/`), reference art 01 / 02. This page is what was built and where it differs.

## What a player sees

1. **Notice.** Every page shows `SPECIAL EVENT INCOMING — TARTARUS`, the site's name and a synchronized `05:00` clock;
   the site is pinned on both maps; a burning ring (30 m) with eight beacons stands on the land there.
2. **Lock.** At `00:00` the server draws at most **20** of the characters standing alive inside the ring (one per
   account, by a logged random seed). `GOOD LUCK`. Everyone else inside is thrown out past the chains.
3. **Eruption (14 s).** The land quakes and the arena rises 4.5 m out of the ground: a cracked stone floor, the buried
   head with its maw on the far side, fourteen petrified wrists chained together round it (the barrier).
4. **Fight.** Tartarus is the land. Players strike its **hands** (six slots, 3 to 5 up at once); every blow on a hand
   takes the boss's pool down. 43,200 hit points; about 3 minutes from GOOD LUCK to the seal for twenty, longer for
   fewer, the same at any level (Roy 20.11; see Tuning). Every blow counts a fixed number (shown over the hand). Four phases at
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
| `js/online/events/tartarus/core.js` | numbers (`TT`), the ten sites, phases, attacks, shapes, `hitWorth`: pure, shared with the tests |
| `.../server.js` | the RPC wrapper and the in-page stand-in of the SQL (dev start, tests) |
| `.../model.js` | the land's body: one skinned stone mesh + one glow mesh on one skeleton |
| `.../arena.js` | the arena in the world, the hands as targets (`worthOf`: what a blow counts), the warnings, this hero's part of the fight |
| `.../hud.js`, `texts.js` | the screen (he / en / es) |
| `.../index.js` | the watcher on every page; `startTartarus(ctx)`, `cancelTartarus(ctx)`, `tartarusStatus()` |
| `server/supabase/migrations/20261227100000_tartarus_event.sql` | config, tables, the state machine, rewards |
| `tests/tartarus_rules.mjs`, `tartarus_sql.mjs`, `tartarus_flow.mjs` | the rules and a fight on paper; the SQL; the game in a browser |

## Authority

The server decides: who may start (ADMIN only), the site, the clock, the chosen, the boss's hit points, which hands are
up, the phases, the shield, the seal, defeat / failure, every reward. There is no server process: the state machine is
advanced under a row lock by whichever call arrives next (`private.tartarus_tick`), and everything is timestamps in
tables, so a server restart or a page reload changes nothing.

A page reports only what its own blows counted for (`tartarus_hit`, capped by a bucket that fills at 2 x what an honest
fighter counts a second of striking, 60 a second at any level, 25 s deep; one report over `hit_max` 3000 is refused) and
judges the land's blows on its own hero, as every monster's blow is judged in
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

Roy 20.11, the model: "Make the calculation: 20 people take part, each one deals about 12 every second, and the fight
should be about 3 minutes. So Tartarus's HP = 12 x 20 x 60 x 3 = 43,200. That's it." (Earlier the same day: "make the HP
low and regardless of level.")

- `boss_hp` **43,200** for every party at every level (no level weights, no party size; `base_hp`, `hp_exp`, `lvw`,
  `ref_dps`, `level_scale` are gone).
- `max_participants` **20** (was 10). The land's attacks, the hands up per phase, the seal's hands and the hands' size are
  a ten's for 11-20 (`ref_n` 10), so the fight itself is the one that was tuned; only more people strike.
- **What a blow counts** (`core.js hitWorth`, `arena.js worthOf`): not the game's damage. Every blow on a hand, an anchor or
  a seal hand counts `dps` x `strike_k` x its interval in seconds, rounded, at least 1, and the number over the hand is that:
  - a basic blow (swing, arrow, wand orb): one basic blow of the weapon in hand (`skills.js skillGate`, her attack speed
    included), so a quick dagger counts less a blow and a great axe more, the same a second; a charged strike or a kneeling
    shot: 1.6 s;
  - a skill: the time its cast takes her (`castGap`: its animation, never under one basic blow; a mage's basic spell: its own
    cooldown), split evenly over its lines; a cast's blows together never count more than the cast; its cooldown is not
    counted (she keeps striking meanwhile);
  - a tick over time (burn, poison), a proc's own blow (echo, chain, shard, spirit), an ally's: 1.
- `dps` **12** is Roy's number: what one fighter deals a second **over the whole fight**. Nobody strikes the whole fight: on
  paper an ordinary fighter loses more than half of it to dodging, walking between hands, the gates, the Chains and the seal.
  So a second of striking counts `strike_k` **2.5** x 12 = **30**, and twenty ordinary fighters seal 43,200 in about 3:05, an
  average of ~12 a second each. With `strike_k` 1 (12 a second of striking) the same twenty take about 6:00 on paper and a
  party of five does not finish inside the 20 minutes; `strike_k` is one number in the config row.
- The allowance: `cap_mul` **2** x 12 x 2.5 = 60 a second, `burst_s` 25 (1,500 deep); `hit_max` 3,000 a report. The kill is
  refused before 43,200 / (n x 60) seconds (36 s for twenty).
- `target_min_s` / `target_max_s` 150 / 240: an ordinary twenty (only read by the tests).
- No fixed timing changed: gates, the Chains, the seal, the respawn, the attacks, the rewards (premium drops are
  ceil(0.3 x n): six for twenty).

The fight on paper (`tests/tartarus_rules.mjs`: the stand-in server, the real attack schedule, gates, shield, seal, walking and
dodging played; 3 seeds each; every fighter 30 a second while she strikes; ORDINARY = slower feet, STRONG = +10 % and clean
dodging), from GOOD LUCK to TARTARUS SEALED, the same at every level:

| party | 1 alone (melee / ranged) | 3 | 4 | 5 | 10 | 15 | 20 |
|---|---|---|---|---|---|---|---|
| ordinary | fails at 20:00 (57 % / 59 % done) | 1 of 3 sealed (19:47) | 11:12 | 10:02 | 4:56 | 3:46 | 3:07 |
| strong | fails at 20:00 (63 % / 65 % done) | 14:07 | 8:51 | 7:43 | 4:10 | 3:05 | 2:42 |

Fewer fighters fight longer, as the model says; every party of five or more seals it well inside the 20 minutes (an ordinary
five in about 10 minutes). One alone cannot: 43,200 is too much for one (the 20-minute clock ends it), and two or three are on
the edge. Twenty forged pages (x50, never dodging) are held to about 1:15 by the allowance and the gates. The numbers are in the
config row, so Roy can change them in the SQL Editor without a release (`boss_hp`, `strike_k`, `cap_mul`, `phases`, `shield`,
`seal`, `reward`, ...); running the migration again writes the whole row anew.

## Deviations from the spec (and why)

- **Hands' level and the boss's hit points.** The spec has a level-200 boss. The game's level rule makes anyone more than
  20 levels under a monster miss every blow, so on each page the hands are that hero's own level, the level rule is not
  applied to them, and every blow counts a fixed worth (Tuning): a level-30 and a level-200 fighter count the same.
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
