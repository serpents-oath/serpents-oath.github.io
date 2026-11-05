# Party dungeons: design

Brief: `party-dungeons-brief.md` (Roy, 05.11). What already existed: AUDIT.md. Dungeons 2–5 as work packages: IMPLEMENTATION_PLAN.md.

**Status:** framework and dungeon 1 (*The Rootbound Delve*, levels 20–30) are built and tested on branch `dungeons`. The server half is one migration, which Roy applies. Until then the page plays against a stand-in that keeps the same rules.

## 0. Map of the code

| File | What it is |
|---|---|
| `js/online/dungeons/data.js` | The table: five dungeons (levels, NPC, names in he/en/es, theme, route, boss script, reward, HP). Plain data. |
| `js/online/dungeons/rules.js` | Pure rules: `DG` numbers, `entryCheck`, `LIFE`/`lifecycle`, `refDpsOf`/`dpsCap`/`minKillS`, `eligible`, `rollReward`, `seeded`. |
| `js/online/dungeons/bosscore.js` | A boss script as pure functions: `phaseOf`, `softMul`, `pickPart`, `windOf`, `lint`, `schedule`. |
| `js/online/dungeons/mechanics.js` | `Winches` (solo-safe twin winch) and `ReadyCheck`. |
| `js/online/dungeons/server.js` | `dungeonServer`: real RPCs while connected, otherwise `devDungeonServer` (the migration's rules on Maps). |
| `js/online/dungeons/net.js` | **The only module that touches realtime.** A swappable adapter (see §2.4). |
| `js/online/dungeons/realm.js` | `layoutOf` (pure) and `buildDungeonRealm` (the 3D place, a realm of the interiors contract). |
| `js/online/dungeons/rootmaw.js`, `boss.js` | Rootmaw's rig and animation; `DungeonBoss extends Enemy` (the fight), `inShape`. |
| `js/online/dungeons/lobby.js` | The lobby outside: spot, mine mouth, gathering circle, NPC, map mark. |
| `js/online/dungeons/ui.js`, `texts.js` | NPC window, objective panel, boss bar + phase strip, reward window; every line in he/en/es. |
| `js/online/dungeons/instance.js` | `DungeonRun`: one run on this page, from the door to the way out; `applyReward`. |
| `js/online/dungeons/index.js` | Wiring and the switch `DUNGEONS_ON` (online only, off with `?nodungeons`). |
| `server/supabase/migrations/20261124120000_party_dungeons.sql` | Tables, RPCs, realtime policy, grants. |
| `tools/dungeon_calib.mjs` | HP calibration (re-runnable). |
| `tests/dungeons_rules.mjs`, `dungeons_flow.mjs`, `dungeons_sql.mjs` | Node rules, the game in a browser, local Postgres. |

`js/main.js` has three hooks: install after the boss caves, `g.dungeons?.update(dt)`, and `keepFoes` on rise. The campaign loads none of this.

## 1. Lifecycle

States are the same on the server (`private.dungeon_instances.state`) and on the page (`rules.js LIFE`):

```
open ──► run ──► boss ──► done ──► closed
  │       │  ◄──┘ (wipe)              ▲
  └───────┴──► failed ────────────────┘
```

| Step | Who | What happens |
|---|---|---|
| **Create** | Leader (or solo player) at the NPC | `dungeon_open(p_dungeon, p_near)` checks the entry rules (§3) and creates the instance row and one member row per party member. Asked again while it lives, it returns the same instance (`existing: true`): one live instance per party (unique index), one per solo leader. The leader's page broadcasts `dgo` on `party:<id>`, so members elsewhere get a toast naming the NPC. |
| **Enter** | Each member | `dungeon_enter` marks the member joined (`open → run` on the first). The page builds the realm `dg:<uuid>`, enters it and teleports to the room the server's `stage` says. The same call is the **reconnect**: a member who dropped comes back to the right room. |
| **Route** | Every page | Each room's goal opens its gate. Progress goes to the server in `dungeon_beat(p_stage)`, never backwards and one room at a time (`STAGE_INVALID`). |
| **Start** | The boss's runner | Stepping into the arena engages the boss. `dungeon_boss('start')` moves `run → boss`, zeroes the tally and starts the per-member damage allowance. The arena's exit locks (entering stays allowed). |
| **Complete** | Server | When the sum of the members' accepted damage reaches the boss HP (and the fight is not shorter than `min_kill_s`), the state becomes `done` and the eligible members are written down. The answer (or a `dn` word) tells every page; the runner calls `boss.fell()`. |
| **Fail** | Server sweep | Idle for `idle_fail_s` (1800 s) or alive past `max_life_s` (7200 s) → `failed` → `closed`. A wipe is **not** a failure (`wipe_limit = 0`): `dungeon_boss('wipe')` returns `boss → run`, the boss is whole again and the attempt counter goes up. |
| **Cleanup** | Server + page | `dungeon_leave`: the last one out closes the instance (sweep does the rest). On the page, `DungeonRun.cleanup()` removes every monster of the run, every telegraph, interaction, listener, HUD element and window, and the realm. `LEAKS.open` counts runs not yet cleaned (tests: 0 after 5 runs). |

## 2. Isolation and authority

### 2.1 Server rows

- All four tables are in schema `private`, with no grants to clients. Every RPC is `security definer set search_path = ''`. Each checks `auth.uid()` through `private.my_char(p_char)` and locks the instance row. Execute is granted to `authenticated` only and revoked from `public`/`anon`.
- Instance rows are separate from the open world's. The config lives in `private.online_config` key `dungeons`, so the numbers are tunable without a release.

### 2.2 Realtime: one channel per instance

- The realm id `dg:<uuid>` makes `zoneOf` return `r.dg-<uuid>`. Everything the run says goes on topic `zone:r.dg-<uuid>`: positions, monster states and deaths from the existing layer, plus the dungeon's own words.
- A RESTRICTIVE policy on `realtime.messages` (`rt_in_dungeon`) lets only the roster's accounts read or write a `zone:r.dg-%` topic. Every other zone keeps its permissive policies.

### 2.3 Who simulates what

- **Monsters, boss included.** The existing runner model (`online/authority.js`): every page spawns a room's monsters under the same deterministic names `dg:<id10>:<room>:<wave>:<k>`. One page (lowest character id) runs each; the others play puppets. Deaths are shared, and each page also keeps a dead-set from `g.netAuth.dead`, so a room never wakes twice.
- **The host (lowest character id inside).** It is the single voice for what has no runner:
  - a room's goal met (`st`);
  - the sluice's falling rocks (`hz`);
  - the room state for a page that comes back (`rm`).
- **Boss blows.** The runner judges its own fight. Each blow is broadcast as its shape (`h`: circle, cone or lane, with damage, slow and linger). **Every page judges its own hero** against the shape and applies `underLevelMul`. So an AoE hits all players with one message and no positions trusted from anyone.
- **Phases come from the shared HP.** Every page computes `phaseOf(hp/maxHp)` from the same replicated HP, so no phase message is needed.

### 2.4 How the boss's HP is authoritative

1. Each page counts the damage **its own** blows did to the boss (`boss.mine`, before any hold). Every 1.5 s it reports `dungeon_hit(p_dmg)`.
2. The server accepts at most the member's **allowance**:
   - a token bucket of `cap_mul × refDps` per second (`refDps = HP / (4 × 420)`), at most `burst_s` (25 s) deep;
   - it starts **empty** at the fight's start.
   The excess is refused, counted and, when large, raised as an `ac_flag` (source `auto`, detail `via: dungeon_hit`).
3. The boss's HP on the server is `boss_hp − Σ accepted`. On every page the boss's HP is **held at ≥ 1** while the server has not said `done`. The bar shows "waiting for the server" at 1.
4. At the HP:
   - if the fight is shorter than `min_kill_s = HP / (n × refDps × cap_mul)`, the tally holds at HP − 1 (`too_fast`, logged);
   - otherwise the server marks it `done` and the runner fells the boss (death animation).
5. A wipe resets the tally.

**Net effect:** a modified page cannot kill the boss faster than `cap_mul` (4) times the reference DPS for every member, and cannot complete without the server.

### 2.5 The transport adapter

`net.js` is the only dungeon module that touches realtime. Its surface:

- `send(kind, body)` and `on(kind, fn)`: the instance's channel;
- `notifyParty`/`onParty`: the party's channel;
- `me()`, `players()`, `now()`, `status`, `stats()`.

To move to Cloudflare Durable Objects, re-implement these on a DO socket keyed by the instance id; the rest of the dungeon code does not change. The DO would also be the natural home for the hit tally (it removes the 1.5 s RPC per member).

### 2.6 Network budget (Supabase Realtime Free: 2M messages/month counted per receiver, 100 msg/s, 200 connections)

The dungeon's own words, per instance:

| Word | Rate | Senders |
|---|---|---|
| `hz` | 1 per 4.2 s, only in the sluice | the host |
| `rm` | 1 per 3 s, only with 2 or more inside | the host |
| `h` | 1 per boss blow (every ~2.5–4 s) | the runner |
| `w`, `rd`, `st`, `wp`, `dn`, `hello` | rare, a handful per run | — |

For a 6-player 15-minute run this is ≈ 600 sends × 5 receivers ≈ **3,000 messages**. The positions and monster states of the existing layer dominate, about 10× that.

RPC traffic is HTTP, not Realtime:

- `dungeon_beat` every 10 s per member;
- `dungeon_hit` every 1.5 s per member during the boss fight.

At ~50 runs a day that is about 4.5M Realtime messages a month, over the free tier. **Decision for Roy:** either the Pro plan, or the DO move (§2.5), when dungeons open to everyone.

## 3. Entry rules

All are checked on the server (`dungeon_open`), in this order. The same order is in `rules.js entryCheck`, used by the stand-in and the tests. Each refusal is a code plus the member's name. `texts.js ENTRY_TEXT` gives it in he/en/es.

| # | Rule | Code |
|---|---|---|
| 1 | The dungeon exists and is built (`built`) | `DUNGEON_UNKNOWN`, `DUNGEON_CLOSED` |
| 2 | In a party, only the leader opens it (members join an open one from the NPC) | `NOT_LEADER` |
| 3 | No more than the party cap: **8** (`PARTY_MAX`) | `PARTY_TOO_BIG` |
| 4 | Every member's level is in [min, max] (20–30 for dungeon 1) | `MEMBER_LOW` / `MEMBER_HIGH` (who, level) |
| 5 | Every member is online | `MEMBER_OFFLINE` (who) |
| 6 | Every member stands in the gathering circle (r = 22 m) by the NPC: the leader's page sends the ids it sees there (`p_near`) | `MEMBER_AWAY` (who) |
| 7 | No member is in another live instance | `MEMBER_BUSY` (who) |

**No minimum:** solo is allowed, with no auto-scaling.

Before any call, the page itself refuses when the leader is outside the circle (`NOT_IN_CIRCLE`). The window lists every member with their level and state (here / away / offline) before the button is pressed.

## 4. Rewards

- **Personal loot, once per eligible player.** At `done`, eligible means: entered, not left before the kill (or left less than `grace_s` = 120 s before), and heard from within the grace. **Dead or alive** does not matter; a wipe-and-retry party is still one party. The roll is per member (its own row and seed).
- **No daily cap**, as the brief asks. Re-running is allowed; each completed instance pays once per member.
- **The flow:**
  1. `dungeon_claim` rolls the reward on the first call. It is the same row ever after (`fresh: false`).
  2. The page applies it: EXP, drachmas (paid net of the online ×1.5, so the satchel gets exactly the roll), 3 × `potion_hp3`, 2 × `relic`, and one piece of gear made by `dropItem(30, grade, seeded(seed))`, so the same piece on every retry.
  3. `g.flags.dgApplied[inst]` marks it applied.
  4. `dungeon_ack(gear id)` checks the gear's level (±8/+2 of the roll's) and writes the items as `admin_grants` for the anticheat, once.
- **A page that dies between claim and ack** finds the reward in `dungeon_pending` at the next sign-in. `applyReward` gives it only if `dgApplied` does not already have it, then acks. Tested: a double claim, a replayed pending, and a claim after the instance closed.
- **Dungeon 1's table:** 5200 EXP, ~900 drachmas (±10%), 3 potions, 2 relics, gear level 30. Grades: 66% normal, 30% epic, 4% legendary. Existing items only: no new item ids, so no `ac_items` change.

### Death

- A fallen player rises at the **checkpoint**: the last room reached, or, during the boss fight, the antechamber before the Root Seal. The dungeon's monsters stay (`keepFoes`). The usual 30% level-EXP loss applies.
- **A wipe** (everyone inside down for 2.5 s, judged by the boss's runner) resets the boss, whole and back in its lair. The server counts the attempt. Tries are unlimited.
- After 600 s of one attempt the **soft enrage** raises its blows by 5% a minute, up to ×1.5. Solo stays possible, only harder.

## 5. Telemetry

`private.dungeon_log(instance, character, event, detail jsonb, at)` holds two kinds of events:

- **Server-side, automatic:** `open` (levels), `enter`, `reenter`, `stage`, `boss_start` (attempt), `wipe` (attempt, damage), `too_fast` (s, min_s), `done` (s, attempt, wipes), `reward`, `ack` (gear), `leave`, `closed` (was, why). Refused damage is kept per member (`dungeon_members.refused`), and large refusals become an anticheat flag.
- **Page events** (one per `dungeon_beat`, ≤ 2 KB):
  - `life`;
  - `enter` (stage, members, local);
  - `room` (id, seconds since enter);
  - `mech` and `mech_miss` (misses, window);
  - `phase` (phase, s into the fight);
  - `wipe`, `victory` (s);
  - `claim` (fresh);
  - `leave` (why, stage).

This answers the brief's questions: clear time per room and per boss phase, wipes per run, solo vs party clears, mechanic misses, abandon points. Example query: `select event, count(*), avg((detail->>'s')::int) from private.dungeon_log group by 1`.

## 6. The five concepts

The common rules for every boss:

- **Fight parts:** at least 4 distinct, each telegraphed for at least `MIN_WIND` = 0.8 s with a ground marker (circle, cone or lane) and a body wind-up.
- **Phases:** at least 2, from shared HP thresholds. Each phase change pauses the fight with a roar (2.5 s, no damage taken) and calls adds.
- **Animations:**
  - spawn: an emergence, during which nothing reaches it;
  - stagger: the break meter;
  - enrage: the last phase, quicker wind-ups, never under `MIN_WIND`;
  - death: 2.6 s, then gone.
- **Lint:** `bosscore.lint` refuses a dangerous part without a telegraph, a wind-up under `MIN_WIND`, or a part with no cooldown.

### 6.1 Dungeon 1: The Rootbound Delve (20–30), boss **Rootmaw** (built)

- **Lobby:** Deiokos the mine warden, 62 m from Stymphalos, at the mouth of an old silver mine.
- **Myth:** Gaia's spawn gnawing the mines' roots.
- **Silhouette:** a huge armoured burrowing worm. Six plated segments trail back into a mound. A head with a ring of teeth around a glowing amber core. Roots and feelers hang off it. It sits low and wide, and reads from above as a rock that opens.
- **Route** (one gate per room, each opening on its room's goal):

| # | Room | Goal |
|---|---|---|
| 1 | Entry | — |
| 2 | Miners' Hall | three waves: kobaloi + trapdoor spider; troglodytes + kobaloi; an elite troglodyte + sporelings |
| 3 | Sluice | the twin winches (§6.6) under falling rocks; kobaloi come at the first turn |
| 4 | Overseer's Gallery | mini-boss: the Overseer, a giant troglodyte with club cone, slam ring and small roots (the lesson for the boss's roots) |
| 5 | Root Seal | the ready check |
| 6 | The Lair | a round arena, r = 19 m, with four pillars |
| 7 | Silver Cache | the reward |

- **Parts:**

| Part | Kind | Telegraph | Wind-up | Effect |
|---|---|---|---|---|
| Maw | bite | cone 6.2 m, ±0.55 rad, aims until half-way | 1.1 s | ×1.45, heavy |
| Upheaval | burrow | circle 4.2 m under the target, follows it for 55% of the wind-up, then fixed | 1.6 s | it burrows (untargetable) and erupts there |
| Grasping Roots | roots | 3–5 circles of 2.3 m, one on each player plus spares | 1.4 s | ×0.7, then 6 s of lingering roots (DoT, slow) |
| Thrash | ring | circle 7.2 m round itself; only when 3 or more stand within 6 m | 1.0 s | ×0.9: punishes stacking |
| Wall Charge | charge (phase 2+) | lane 4.2 m wide to the wall | 1.3 s | dashes at 24 m/s; **stuck 5.5 s** with its core exposed (×1.6 damage taken) |
| Roar | phase change | — | — | calls sporelings: 2 at phase 2, 3 at phase 3 |

- **Phases:**
  - 100% "bursts from the earth": bite, burrow, roots, thrash.
  - 55% "its shell cracks: it charges the walls": adds the charge; pace ×0.85.
  - 22% "enraged": pace ×0.7, wind-ups ×0.85 (≥ 0.8 s), blows ×1.15.
- **Animations** (`rootmaw.js`):
  - emergence: it rises out of the mound with a dust burst and a shake;
  - burrow: it sinks, and the mound travels;
  - bite: the jaw opens through the wind-up and snaps;
  - charge: a coil, then a dash; when stuck, the head is buried and the core pulses;
  - stagger: a sway;
  - phase roar: segments flare;
  - death: it rears up, the glow dies and it collapses into the mound.

### 6.2 Dungeon 2: The Kabeiroi Furnace (40–60), boss **Akmon, the Furnace Colossus** (concept)

- **Lobby:** Kadmilos, the last engineer, by Pylos.
- **Myth:** Hephaestus' smith-helpers in a lava foundry whose engines ran wild.
- **Silhouette:** a broad bronze automaton, an anvil for a torso, a furnace glowing in its chest, hammer arms, chains. Vents along its back flare before big blows.
- **Route:**
  - foundry hall: waves of bronze automatons and fire imps;
  - the bellows: two levers that vent a fire jet. Solo: the jet waits for the second lever as long as the window allows, and the window widens per miss;
  - mini-boss: the Forge Warden;
  - the crucible gate;
  - an arena ringed with lava channels.
- **Parts:**
  - Hammer Fall: cone, 1.2 s;
  - Anvil Shockwave: expanding ring, 1.0 s per ring, three rings;
  - Molten Pour: lines of lava along the channels, lane telegraphs, lingering;
  - Chain Pull: a lane to the farthest player, who is dragged in unless they roll; 1.1 s;
  - Furnace Vent: a cone behind it, which punishes standing at its back.
- **Phases:**
  - 100%: hammer, shockwave, chain.
  - 60% "the furnace opens": the chest core is exposed after each pour; adds are sparks.
  - 25% "overheat": everything faster, and the arena's channels fill one by one (soft space pressure).
- **Animations:** steam emergence from the forge pit; hammer wind-up raising both arms; vents glowing before the shockwave; overheat glow on the plates; death by cooling to black, with the plates falling off.

### 6.3 Dungeon 3: The Vault of the Anemoi (80–100), boss **Thyella, the Stormbound** (concept)

- **Lobby:** the priest of Aeolus, by Rhodos.
- **Myth:** the harpy-queen of Aeolus' winds in a storm temple open to the sky.
- **Silhouette:** a tall winged harpy, a crown of lightning crystals, talons, a cape of torn cloud. She hovers over a round platform and lands for some blows.
- **Route:**
  - colonnade: waves of harpies and storm wisps;
  - the wind bridge: gusts push sideways (telegraphed arrows); four crystal pylons must be charged in order. Solo: the order stays lit and charge decays slowly;
  - mini-boss: the Gale Herald;
  - the eye gate;
  - an open-sky arena with four lightning rods.
- **Parts:**
  - Talon Dive: circle under a player, 1.2 s, then she lands;
  - Gale: a wide lane that pushes;
  - Chain Lightning: marks two players, who must spread more than 6 m. Solo: a single strike;
  - Cyclone: a moving circle that crosses the arena;
  - Crystal Storm: circles on every lightning rod, safe spots between.
- **Phases:**
  - 100%: dive, gale, cyclone.
  - 50% "the sky breaks": the platform's rim falls away (a smaller arena); chain lightning.
  - 20% "eye of the storm": she stays aloft except to dive, the rods fire in sequence, enrage.
- **Animations:** descent from the clouds; wing-fold before the dive; charging crackle on the crown; landing shockwave dust; death with wings torn by her own storm, spiralling down.

### 6.4 Dungeon 4: The Drowned Reliquary of Helike (120–150), boss **Keteios, the Abyssal Warden** (concept)

- **Lobby:** Ariste, the sea archaeologist, by Kastoria.
- **Myth:** the city Poseidon drowned in one night; Keto's son keeps the temple's seal.
- **Silhouette:** a sea serpent-knight, a long eel body coiled round a sunken altar, an armoured upper torso with a trident, a lantern-lure over the head. It is half in the water.
- **Route:**
  - flooded streets: waves of drowned hoplites and crabs;
  - the tide locks: a water level puzzle with three valves (any order, a timed tide). Solo: the tide waits longer for one player;
  - mini-boss: the Drowned Strategos;
  - the seal door;
  - a temple floor with rising and falling water zones.
- **Parts:**
  - Trident Thrust: a long lane, 1.0 s;
  - Coil Sweep: a 270° ring with a safe slice;
  - Tidal Surge: a wave crossing the arena, with a gap to stand in;
  - Lure: the lantern pulses and players facing it are slowed (a turn-away telegraph);
  - Abyssal Grasp: tentacle circles under players, rooting.
- **Phases:**
  - 100%: thrust, sweep, grasp.
  - 55% "the seal cracks": the water rises in half the arena, surge added.
  - 20% "the abyss answers": the lure every 20 s, faster sweeps, enrage.
- **Animations:** rising from the altar pool; coil tightening before the sweep; trident drawn back; the lure's light gathering; death by sinking back into the pool as the lantern goes out.

### 6.5 Dungeon 5: The Starfall Abyss (150–200), boss **Ouranos Unmade, the Astral Sovereign** (concept)

- **Lobby:** the Rift-keeper of Asteria, by Chios.
- **Myth:** beneath the world, where the sky-father fell.
- **Silhouette:** a vast broken figure of night sky, a torso of floating rock shards held together by starlight, a crown of orbiting stars, giant hands that leave the body. It reads as a constellation.
- **Route:**
  - floating isles: waves of star-wraiths, with gaps crossed by moving platforms;
  - the orrery: rotate three rings to align a beam. Solo: the rings keep their place and a hint shows the next turn;
  - mini-boss: Asteria's Shade;
  - the rift gate;
  - an arena of floating plates that shift between phases.
- **Parts:**
  - Hand of Heaven: a hand slams a circle, 1.3 s;
  - Meteor Rain: many small circles in waves;
  - Starbeam: a rotating lane from the core, with safe arcs;
  - Gravity Well: a pull towards a point, which you walk out of;
  - Shatter: plates crack (telegraphed) and fall.
- **Phases:**
  - 100%: hand, meteors, beam.
  - 66% "the crown turns": the arena plates rotate.
  - 33% "unmade": shatter, two hands at once.
  - 10% "the last light": all parts faster, enrage.
- **Animations:** assembly from falling stars; hands detaching and returning; the crown flaring before a beam; plates' cracks glowing; death as the stars scatter into the sky and the rock falls.

### 6.6 Solo-safe mechanics (all dungeons)

- Every multi-player mechanic has a single-player path that is slower or harder, never impossible.
- **Rootbound sluice.** Two winches must both be turned within a window:
  - party (2 or more alive inside): 6 s;
  - solo: the walk between them at 5.2 m/s × 1.5 + 2 s (5.8 s in dungeon 1), widened 25% per miss up to ×2.
- A turned winch springs back only when its window runs out. **No state cannot be opened**: tested after 12 misses.
- The ready check at the boss gate waits for everyone, or the first word + 20 s. Alone, her own word is enough.

## 7. HP calibration (re-runnable: `node tools/dungeon_calib.mjs [--dungeon id] [--json]`)

**Target (the brief):** Boss HP = 4 × reference sustained DPS at the **top** of the range × 420 s.

1. **Per job** (warrior, archer, rogue, hecate) at the top level:
   - jobsim's rotation BEU/s (old rules);
   - × the engine's new/old ratio (the 05.11 skill rules: one skill under 10, no attack cooldowns);
   - × the damage of one BEU at that level (weapon reference × level power × gear 1.0).
   This gives dummy DPS.
2. **Uptime.** Play the boss's own `schedule()` for 420 s with 4 players. The time lost to repositioning (bite cones and lanes for melee, eruptions and roots for everyone), phase transitions and burrowing gives a melee and a ranged uptime. Exposed-core time is added back at its ×1.6.
3. **Reference** = the mean of the four jobs' sustained DPS. HP = 4 × reference × 420, rounded to 100.

**Today's numbers** (2026-11-05, master `fbd0d53` + this branch, seed 7):

| job @30 | jobsim BEU/s | engine old | engine new | new/old | BEU/s now | dummy DPS | uptime | sustained DPS |
|---|---|---|---|---|---|---|---|---|
| warrior | 1.98 | 1.57 | 1.47 | 0.94 | 1.86 | 399.0 | 67% | 266.2 |
| archer | 1.99 | 1.59 | 1.48 | 0.93 | 1.85 | 396.5 | 87% | 346.2 |
| rogue | 1.99 | 1.80 | 1.65 | 0.92 | 1.83 | 392.4 | 67% | 261.8 |
| hecate | 1.99 | 1.24 | 1.20 | 0.97 | 1.93 | 414.2 | 87% | 361.6 |

- Reference sustained DPS at 30: **308.9**. **Rootmaw HP = 4 × 308.9 × 420 = 519,000.**
- Overseer (mini-boss, ~45 s for four at 30): 55,600.

| Scenario | Expected kill time | Brief's target |
|---|---|---|
| 4 players at 30 | 7:00 | ~7:00 ✔ |
| 6 players at 20 | **12:21** | 7:00–10:00 ✘ |
| 1 player at 30 | 28:52 | very hard ✔ (no scaling) |

**The two targets conflict.** One BEU is worth 214 HP at level 30 but 85 at level 20 (×2.5). So 6 low-end players deal ~60% of 4 top-end ones. Either HP satisfies one target:

- **519,000** (the brief's formula; 6@20 takes 12:21);
- **420,300** (6@20 in 10:00; then 4@30 take 5:40).

The code ships 519,000 (data.js `hp` and the SQL config, one number each). **Decision for Roy.**

**Caveats:**

- The engine self-check (old rules vs jobsim) is off by up to 38% for hecate. That is why jobsim is the base and the engine only supplies the ratio.
- Re-run the tool after skills-v2 or any balance pass, and paste the new `hp` into data.js and the migration's config row. `tests/dungeons_rules.mjs` fails if they drift.

## 8. Switches and rollback

- **Page.** `DUNGEONS_ON()` is online only and off with `?nodungeons`. main.js installs nothing otherwise, and the campaign never loads the folder (tested).
- **Server.** The migration is additive: new private tables, new functions, one RESTRICTIVE policy that only matches `zone:r.dg-%`. Rollback is the page switch. The file can stay.
- **Before the migration is applied.** The page's `dungeonServer` falls back to the stand-in for 5 minutes after any non-rule error, so the client degrades safely. The NPC window and a toast inside say "local mode: the server is not available, progress is kept in this page only". A party in that state goes in as separate solo instances; it is not shared.
