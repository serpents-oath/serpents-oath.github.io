# Party dungeons: design

Brief: `party-dungeons-brief.md` (Roy, 05.11). What already existed: AUDIT.md. Dungeons 2–5 as work packages: IMPLEMENTATION_PLAN.md.

**Status:** framework and dungeon 1 (*The Rootbound Delve*, levels 20–30) are built and tested on branch `dungeons`. Dungeons 2 (*The Kabeiroi Furnace*, 40–60) and 3 (*The Vault of the Anemoi*, 80–100) are built on branch `dungeon23`, together with Roy's 05.11 decisions: **six inside a dungeon**, HP for six, and **loot for everyone on every clear** (§4.1). The server half is two migrations (`20261124120000_party_dungeons.sql`, `20261126120000_dungeons_kabeiroi_anemoi.sql`), which Roy applies. Until then the page plays against a stand-in that keeps the same rules.

## 0. Map of the code

| File | What it is |
|---|---|
| `js/online/dungeons/data.js` | The table: five dungeons (levels, NPC, names in he/en/es, theme, route, boss script, reward, HP). Plain data. |
| `js/online/dungeons/rules.js` | Pure rules: `DG` numbers, `entryCheck`, `LIFE`/`lifecycle`, `refDpsOf`/`dpsCap`/`minKillS`, `eligible`, `rollReward`, `seeded`. |
| `js/online/dungeons/bosscore.js` | A boss script as pure functions: `phaseOf`, `softMul`, `pickPart`, `windOf`, `lint`, `schedule`. |
| `js/online/dungeons/mechanics.js` | `Winches` (solo-safe twin winch; also the Furnace's levers), `Pylons` (in order, the Vault's bridge), `makeMech`, `ReadyCheck`. |
| `js/online/dungeons/server.js` | `dungeonServer`: real RPCs while connected, otherwise `devDungeonServer` (the migration's rules on Maps). |
| `js/online/dungeons/net.js` | **The only module that touches realtime.** A swappable adapter (see §2.4). |
| `js/online/dungeons/realm.js` | `layoutOf` (pure) and `buildDungeonRealm` (the 3D place, a realm of the interiors contract). |
| `js/online/dungeons/rootmaw.js`, `boss.js` | Rootmaw's rig and animation; `DungeonBoss extends Enemy` (the fight), `inShape`. |
| `js/online/dungeons/bossparts.js` | `PartsBoss extends DungeonBoss`: the later bosses' part kinds (vent, shockwave, pull, pour, dive, push, cyclone, spread, storm, ascend). |
| `js/online/dungeons/kabeiroi.js`, `akmon.js` | Dungeon 2: its theme (`THEMES.forge`), lobby (`LOOKS.forge`), boss rows; Akmon's rig and animation. |
| `js/online/dungeons/anemoi.js`, `thyella.js` | Dungeon 3: its theme (`THEMES.storm`), lobby (`LOOKS.storm`), `StormBoss` (the eye and its rods); Thyella's rig and animation. |
| `js/online/dungeons/lobby.js` | The lobby outside: spot, mine mouth, gathering circle, NPC, map mark. |
| `js/online/dungeons/ui.js`, `texts.js` | NPC window, objective panel, boss bar + phase strip, reward window; every line in he/en/es. |
| `js/online/dungeons/instance.js` | `DungeonRun`: one run on this page, from the door to the way out; `applyReward`. |
| `js/online/dungeons/index.js` | Wiring and the switch `DUNGEONS_ON` (online only, off with `?nodungeons`). |
| `server/supabase/migrations/20261124120000_party_dungeons.sql` | Tables, RPCs, realtime policy, grants. |
| `server/supabase/migrations/20261126120000_dungeons_kabeiroi_anemoi.sql` | Dungeons 2–3 built, cap 6, HP for six, the loot tables; `dungeon_claim` rolls the loot (`private.dg_roll_loot`), `dungeon_ack` takes a roll without gear. |
| `tools/dungeon_calib.mjs` | HP calibration (re-runnable). |
| `tests/dungeons_rules.mjs`, `dungeons_flow.mjs`, `dungeons_sql.mjs` | Node rules, the game in a browser, local Postgres. |
| `tests/dungeons23_rules.mjs`, `dungeons23_flow.mjs`, `dungeons23_sql.mjs` | The same for dungeons 2–3, the cap of 6 and the loot. |
| `js/online/dungeons/ext.js` | `EXT[d.id]`: the dungeons that bring their own pieces (4 and 5). A dungeon not listed plays the framework's way, unchanged. |
| `js/online/dungeons/deep.js` | Dungeons 4 and 5's hooks into the run: kinds, realm, mechanic, their own shapes, the arena's state, the camera's moments, lobbies. |
| `js/online/dungeons/deepcore.js` | Pure: `Valves` (the tide locks), `Orrery`, `seedOf`, the new shapes (annulus, flood, gaze, wave lanes, plates, beam). |
| `js/online/dungeons/deepboss.js` | `DeepBoss extends DungeonBoss`: the new part kinds, breakable weak points, hands, flood and plates state. |
| `js/online/dungeons/keteios.js`, `ouranos.js` | The two bosses' rigs and animations. |
| `js/online/dungeons/deeprealm.js` | `buildDeepRealm`: the drowned city and the floating isles, on `layoutOf`/`onFloor`. |
| `server/supabase/migrations/20261127120000_dungeons_helike_starfall.sql` | Dungeons 4 and 5's config rows (built, HP, reward, loot). |
| `tests/dungeons_deep.mjs`, `dungeons_deep_flow.mjs`, `dungeons_deep_sql.mjs` | The same three layers for dungeons 4 and 5. |

**Hook points for a dungeon's own pieces** (instance.js asks `this.X = EXT[d.id]`; each is optional): `register(g)`, `buildRealm`, `mechanic(mech, spots, run)`, `landed(run, S)` (true: handled), `update(run, dt)`, `fx(run, kind, e, x)` (true: handled), `objective(run, r)`, `cleanup(run)`; lobby.js: `lobby(grp, L0)`, `lobbyTick(L0, dt)`, `npc()`. A dungeon's own words come first (`d.dx`, instance.js `dx()`), then `texts.js DX`; their mechanics' lines are `MECH_TX.valves` / `MECH_TX.orrery`. A hook comes before §9's (`EXT[d.id].lobby` before `LOOKS`, `npc()` before `NPC_RIGS`, `mechanic()` before `makeMech`). The boss and mini-boss kinds are `'dg_' + d.bossDef` and `'dg_' + room.mini`; the boss stands `d.bossOff` (default .25) × r south of the arena's middle.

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
| 3 | No more than the dungeon cap: **6** (Roy 05.11; `DG.cap`, config `cap`). The social party stays at 8 (`PARTY_MAX`): a party of 7–8 is refused at the door, by name of the rule | `PARTY_TOO_BIG` |
| 4 | Every member's level is in [min, max] (20–30 for dungeon 1) | `MEMBER_LOW` / `MEMBER_HIGH` (who, level) |
| 5 | Every member is online | `MEMBER_OFFLINE` (who) |
| 6 | Every member stands in the gathering circle (r = 22 m) by the NPC: the leader's page sends the ids it sees there (`p_near`) | `MEMBER_AWAY` (who) |
| 7 | No member is in another live instance | `MEMBER_BUSY` (who) |

**No minimum:** solo is allowed, with no auto-scaling.

Before any call, the page itself refuses when the leader is outside the circle (`NOT_IN_CIRCLE`). The window lists every member with their level and state (here / away / offline) before the button is pressed.

## 4. Rewards

- **Personal loot, once per eligible player.** At `done`, eligible means: entered, not left before the kill (or left less than `grace_s` = 120 s before), and heard from within the grace. **Dead or alive** does not matter; a wipe-and-retry party is still one party. The roll is per member (its own row and seed).
- ~~**No daily cap**, as the brief asks.~~ Roy 11.11 (security, `20261211140000_reward_budgets.sql`): at most 4 rewarded runs of one dungeon per character in any hour and 12 in any 24 hours (`online_config 'dungeons'.reward_cap`); past them `dungeon_claim` answers `REWARD_CAP`. Re-running is allowed; each completed instance pays once per member.
- **The flow:**
  1. `dungeon_claim` rolls the reward on the first call. It is the same row ever after (`fresh: false`).
  2. The page applies it: EXP, drachmas (paid net of the online ×1.5, so the satchel gets exactly the roll), 3 × `potion_hp3`, 2 × `relic`, and one piece of gear made by `dropItem(30, grade, seeded(seed))`, so the same piece on every retry.
  3. `g.flags.dgApplied[inst]` marks it applied.
  4. `dungeon_ack(gear id)` checks the gear's level (±8/+2 of the roll's) and writes the items as `admin_grants` for the anticheat, once.
- **A page that dies between claim and ack** finds the reward in `dungeon_pending` at the next sign-in. `applyReward` gives it only if `dgApplied` does not already have it, then acks. Tested: a double claim, a replayed pending, and a claim after the instance closed.
- **Dungeon 1's first table** (5200 EXP, ~900 drachmas ±10%, 3 potions, 2 relics, gear level 30 at 66% normal / 30% epic / 4% legendary) is replaced by its loot table (§4.1) from migration 20261126120000; EXP and drachmas stay. Existing items only: no new item ids, so no `ac_items` change.

### 4.1 Loot for everyone (Roy 05.11; all dungeons)

Every player who clears a dungeon gets **at least one item** (ETC or potions, guaranteed) and **one gear roll** (the gear may be for any class, not only theirs). A run takes 7–15 minutes, so nothing is too good: low dungeons give mostly the band's Normal gear; higher ones somewhat better; from level 120 up a dungeon may give gear of its own band with Epic very rare and Legendary extremely rare. EXP and drachmas still come from `reward` (`exp`, `drachma` ±10%).

**Server-validated.** `dungeon_claim` rolls the loot from the config row (`list.<id>.loot`, the same table as data.js; the SQL test checks they agree) in `private.dg_roll_loot`, once per member; `dungeon_ack` grants exactly the rolled items, and the gear only when there is one (its level checked as before). The page's `rules.js rollLoot` is the mirror for the stand-in and the tests. A dungeon without `loot` keeps the first round's fixed reward.

**The shape** (data.js, one per dungeon; the config row holds the same JSON):

```js
loot: {
  etc:     [[itemId, chance, qtyMin, qtyMax], ...],   // materials (monsterdb.js MATERIALS m_*), 'relic', ...: each row its own roll
  potions: [[itemId, chance, qtyMin, qtyMax], ...],   // the band's potion tier (potion_hpN / potion_mpN): each row its own roll
  gear: { lvl: [min, max], chance, rarity: { common, rare, epic, legendary } },
}
```

- `etc` and `potions`: every row rolls `chance` (0–1), then a quantity in [qtyMin, qtyMax]. If nothing at all came, the first `potions` row is given at its `qtyMin` (so `potions` must have at least one row).
- `gear`: one roll of `chance`; then a rarity by the weights (they need not sum to 1): **common** = a Normal piece of a level in [min, max]; **rare** = a Normal piece at `max` (the band's best); **epic** / **legendary** = that grade at `max`. The piece is `drops.js dropItem(lv, grade, seeded(seed), {free: true})`: the item catalog by level and grade (gear or weapon, any class), the same piece on every retry.
- Item ids must exist (`weapons.js ITEMS`, `monsterdb.js MATERIALS`, or the craft's materials `craft/data.js MATERIAL_IDS`, items online through `craft/index.js registerCraftItems`: dungeons 4 and 5 use them); `tests/dungeons23_rules.mjs` checks every table, its odds and that it never comes out empty. Keep `gear.lvl` inside the dungeon's level range.
- The reward window lists every item, the gear with its rarity, or "No gear this time"; the NPC window says what the loot holds (`DX.rewardsLoot`).

| Dungeon | ETC | Potions | Gear levels | Gear chance | Epic / Legendary per clear |
|---|---|---|---|---|---|
| 1 Rootbound (20–30) | stone, iron, spore caps, cave crystal, relic | hp3, mp3 | 24–30 | 55% | 1.1% / 0 |
| 2 Kabeiroi (40–60) | bronze scrap, living ember, obsidian, sulphur, relic | hp4, mp4 | 52–60 | 60% | 2.4% / 0.3% |
| 3 Anemoi (80–100) | great plume, ghost dew, cave crystal, soul spark, glowing eye, relic | hp5, mp5, hp6 (rare) | 90–100 | 65% | 3.3% / 0.65% |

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

### 6.2 Dungeon 2: The Kabeiroi Furnace (40–60), boss **Akmon, the Furnace Colossus** (built, round dungeon23)

**As built** (`kabeiroi.js`, `akmon.js`, data.js `kabeiroi` / `BOSSES.akmon`, `forgewarden`): dark iron and basalt, bronze pipes, braziers and glowing floor cracks (`THEMES.forge`); the lobby a basalt mound with a furnace door and a smoking stack by Pylos (`LOOKS.forge`), Kadmilos with the weaponsmith's body. Hall: kourai and salamanders, tripods and ember hounds, an elite telchine. The bellows hall: two levers (`Winches` rules: party 6 s, solo the walk × 1.5 + 2 s, widening per miss) and fire jets across the hall from wall nozzles (lane hazards, 1.3 s warning). The Forge Warden: a bronze bull ×1.9 (gore, stomp shockwave, fire breath). Akmon: 9.6 m, 7 parts, 4 phases (100% hammer / shockwave ×3 / chain pull / back vent only when someone is behind it; 70% + molten pour, its chest bare after each; 40% + slag rain (lingering circles that slow); 18% overheat, enraged: the four lava channels fill one by one, each glowing 3 s before it burns). A wipe cools them. Animations: climb out of the forge pit, phase roar, stagger shake, overheat glow and steam, death by cooling to black with the plates falling.

The concept as planned:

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

### 6.3 Dungeon 3: The Vault of the Anemoi (80–100), boss **Thyella, the Stormbound** (built, round dungeon23)

**As built** (`anemoi.js`, `thyella.js`, data.js `anemoi` / `BOSSES.thyella`, `galeherald`): pale marble under daylight (open sky), colonnades, wind banners, fallen statues (`THEMES.storm`); the lobby a marble propylon with a wind crystal by Rhodos (`LOOKS.storm`), the priest of Aeolus with the temple priest's body. Colonnade: harpies, stymphalian birds, boreads, keres, an elite aethon. The Bridge of Pylons: four crystals in order (`Pylons`: the next one lit, a wrong one refused, party 9 s from the first charge; solo the walk along the order × 1.5 + 2 s, widening per miss up to ×2) and gusts across it that shove (lanes, 1.3 s warning). The Gale Herald: a boread ×2 (talon, gust, swoop). Thyella: 8.4 m, wings ~17 m, 8 parts, 5 phases (100% rake / dive / gale / crystal storm on the four rods and the middle; 75% + cyclone; 50% the rim falls away: the floor shrinks from 23 m to 16 m, the ways in and on kept, chain lightning marks two; 30% + the eye: she ascends, takes ×0.3, casts storm / chain / gale from above, the four rods crackle; standing 1 s on each grounds it; all four: she crashes, stunned 5 s, ×1.5; otherwise she comes down after 22 s; 12% enraged, the storm strikes rod by rod). A wipe restores the rim. Animations: descent from the clouds, wing-fold before the dive, crown crackle, the spin of the cyclone, the crash, death in a spiral with her primaries torn away.

The concept as planned:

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

### 6.4 Dungeon 4: The Drowned Reliquary of Helike (120–150), boss **Keteios, the Abyssal Warden** (built)

- **Lobby:** Ariste, the sea archaeologist (a scholar), by Kastoria: broken columns round a pool of sea water, her crate and drawings.
- **Look:** a sunken marble city under green water light: colonnades for walls, fallen statues, coral and weed, teal braziers. Music `rl_underworld`.
- **Route:**
  - `h_stair` the drowned stair;
  - `h_streets` three waves of drowned hoplites, Delos crabs, guards, a siren and Karkinos;
  - `h_locks` **the tide locks**: three valves, any order, all open inside the tide's window (`Valves`). A current crosses the room and drags her west while they are shut. Party: 9 s. Alone: the shortest walk through all three against the current × 1.5 + 2 s (~15 s), +25% per miss up to ×2. Tritons come at the first valve; falling debris as in dungeon 1;
  - `h_strategos` mini-boss **the Drowned Strategos** (spear thrust, shield sweep that throws, a stamp with a shockwave ring);
  - `h_seal` the temple seal (ready check);
  - `h_temple` the arena (r 23): six broken columns (cover from the wave and the lure), the altar pool in the middle where Keteios is coiled;
  - `h_vault` the reliquary.
- **Keteios** (does not move; turns slowly; 13 m tall):
  - Trident Thrust: a 26 m lane, 1.0 s, aims until halfway;
  - Coil Sweep: a 270° cone with one safe slice behind it, 1.4 s; it throws you out;
  - Abyssal Grasp: 3–6 tentacle circles under players, rooting, lingering;
  - Quake: a slam round itself (1.1 s), then a shockwave ring 8–17 m with its own red ring (0.9 s): step out, then back in;
  - Lure: the lantern kindles (1.6 s, a word on screen); whoever faces it when it flares is slowed for 4 s;
  - Flood (from 60%): half the arena drowns for 11 s (2.5 s of rising water first); deep water hurts every half second and slows;
  - Tidal Surge (from 60%): a wall of water across the arena with a 6 m gap; it throws you along;
  - Undertow (from 60%): a pull towards its maw for 3.4 s you can walk against, then the middle is crushed.
- **Breakable parts:** the lantern (from the front: a 4 s stagger, 5 s of ×1.5 damage, no lure for 45 s, then it relights); the left and right gills (from the side: a stagger and +12% damage taken for good, each).
- **Phases:** 100% "rises from the altar pool"; 60% "the seal cracks: the sea pours in" (flood, surge, undertow; adds); 25% "the abyss answers": enraged, quicker, parts chain (45%).
- **Animations:** rises out of the pool (spawn); the coil draws back before the sweep, the trident before the thrust; the lantern gathers light; a roar at each phase; a stagger when a part breaks; sinks back as its lantern goes out (death).

### 6.5 Dungeon 5: The Starfall Abyss (150–200), boss **Ouranos Unmade, the Astral Sovereign** (built, the endgame)

- **Lobby:** the Rift-keeper of Asteria (a temple priestess in violet), by Chios: a cracked standing stone with a shard of sky turning over it.
- **Look:** violet isles floating in a void of stars, no walls but the edges' light, drifting rocks, star-lanterns. Music `rl_tartarus`.
- **Route:**
  - `s_rift` the rift's edge;
  - `s_isles` three waves of Titan thralls, ash wraiths, Phlegra giants, echolings, Typhon's spawn, hero-wraiths;
  - `s_orrery` **the orrery** (`Orrery`): three consoles, three rings of 6 notches; each use turns its ring one notch; all at 0 opens the way (a beam). The start is the instance's own (from its id: every page the same, never aligned). With two or more inside, the stars drift: every 7 s the next unaligned ring slips one notch back (from the shared clock, every page the same). Alone the rings keep their place and the tracker names the next turn ("Ring 2: 3 more"). No state it cannot be aligned from;
  - `s_shade` mini-boss **Asteria's Shade** (claw, small meteors, a short beam, a pit);
  - `s_gate` the rift gate (ready check);
  - `s_throne` the arena (r 25): an inner island (r 9, never falls) and a ring of eight plates that turn between phases;
  - `s_hoard` the star hoard.
- **Ouranos** (walks slowly; 18 m tall; its hands leave its body):
  - Hand of Heaven: a hand flies over a player and slams a circle (1.3 s; the circle follows until halfway); it rests there 2.5 s;
  - Twin Hands (from 33%): both, on the nearest and the farthest player;
  - Meteor Rain: three waves of 5–8 circles, each with its full warning;
  - Starbeam: a lane from its core that turns through 120° in 3.2 s; the red fan shows the whole sweep (1.5 s);
  - Gravity Well (from 66%): a point that drags everyone near for 4 s, then implodes;
  - Shatter (from 33%): two or three plates crack red (2.4 s) and fall for 9 s; one under a player first. Who stands on one falls back to the island, hurt.
- **Weak points revealed by progress:** its heart (from 66%: open for 5 s after every beam, from the front); its hands (from 33%: while one rests on the floor); its crown (in the last phase, from any side). Each break: a stagger, and a damage window (heart, crown) or a hand gone for 25 s.
- **Phases:** 100% "gathers itself from the falling stars"; 66% "the crown turns" (the plates turn, wells, the heart); 33% "unmade" (twin hands, shatter, the hands breakable); 10% "the last light": enraged, everything before at once, parts chain (55%), the crown bare.
- **Short cinematic moments** (every page, dungeons 4 and 5): at its rise, each phase change and its death, the camera looks at the boss for ~2 s (`g.cam.focus`), then comes back; she keeps her controls. In the arena during the fight the camera stands back (`g.camWide` 1.35).
- **Animations:** assembled from falling stars (spawn); the shards spread wider each phase; the hands detach and return; the crown flares before a beam; the plates' cracks glow; the stars scatter into the void (death).

### 6.6 Solo-safe mechanics (all dungeons)

- Every multi-player mechanic has a single-player path that is slower or harder, never impossible.
- **Rootbound sluice.** Two winches must both be turned within a window:
  - party (2 or more alive inside): 6 s;
  - solo: the walk between them at 5.2 m/s × 1.5 + 2 s (5.8 s in dungeon 1), widened 25% per miss up to ×2.
- A turned winch springs back only when its window runs out. **No state cannot be opened**: tested after 12 misses.
- **Kabeiroi levers.** The same rules as the winches (party 6 s; solo the walk × 1.5 + 2 s, widened per miss up to ×2).
- **Anemoi pylons.** Four in order: the next one is lit; a wrong one is refused (no penalty). Party (2 or more): 9 s from the first charge; solo: the walk along the order at 5.2 m/s × 1.5 + 2 s, widened 25% per miss up to ×2. Running out fades every charge and the order starts again. No soft lock (tested after 12 misses).
- **Thyella's chain lightning** marks two players; alone it marks one. **The eye** needs four rods grounded: alone, one after the other within 22 s (the rods are ~19 m apart: ~15 s of running), or she simply comes down.
- **Helike's tide locks** (three valves): the same rules (`Valves extends Winches`), the solo window reckoned against the current (§6.4).
- **The Abyss's orrery:** alone nothing drifts and the hint finishes it in at most 18 turns; with a party a drifting ring is turned again (tests: about one turn a second always finishes).
- The ready check at the boss gate waits for everyone, or the first word + 20 s. Alone, her own word is enough.

## 7. HP calibration (re-runnable: `node tools/dungeon_calib.mjs [--dungeon id] [--json]`)

**Target (Roy 05.11, cap 6, "by logic, MapleStory-like"):** a strong full party (six at the **top** of the range) kills the boss in ~7 minutes; a weak one (six at the **middle** of the range) in ~12–15. Boss HP = **6** × reference sustained DPS at the top × 420 s (`REF_PARTY = 6`, `TARGET_S = 420`; the server's damage allowance reads the same `ref_party`). The floor of a range is past the target on purpose: one BEU is worth 2.5× (dungeon 1) to 5× (dungeons 2–3) more at the top than at the bottom.

1. **Per job** (warrior, archer, rogue, hecate) at the level: jobsim's rotation BEU/s (old rules) × the engine's new/old ratio (the 05.11 skill rules) × the damage of one BEU at that level (weapon reference × level power × gear 1.0) = dummy DPS.
2. **Uptime.** Play the boss's own `schedule()` for 420 s with six players. The time each part costs a melee and a ranged player (its cone, lane or circles; data.js `lost: [melee s, ranged s]` for the later kinds), the transitions, the burrow / the eye, give a melee and a ranged uptime; bare time (exposed) is added back at its multiplier.
3. **Reference** = the mean of the four jobs. HP = 6 × reference × 420, rounded to 100. Mini-boss: 6 × reference × 45 s.

**Today's numbers** (2026-11-05, this branch, seed 7):

| Dungeon | Uptime (6) melee / ranged | Reference DPS (top) | **Boss HP** | Mini-boss HP | 6 @ top | 6 @ middle | 4 @ top | 6 @ floor | 1 @ top |
|---|---|---|---|---|---|---|---|---|---|
| 1 Rootbound (20–30), Rootmaw | 63% / 81% | 318.0 | **801,500** | 85,900 | 7:00 | 11:31 (@25) | 10:49 | 19:04 (@20) | 44:35 |
| 2 Kabeiroi (40–60), Akmon | 73% / 78% | 5,510.1 | **13,885,500** | 1,487,700 | 7:00 | 16:51 (@50) | 10:36 | 38:52 (@40) | 43:20 |
| 3 Anemoi (80–100), Thyella | 56% / 68% | 106,957.0 | **269,531,600** | 28,878,400 | 7:00 | 15:46 (@90) | 10:34 | 36:41 (@80) | 42:57 |

- Dungeon 1's HP went from 519,000 (four at the top) to 801,500 (six at the top): same kill time for a full party, now six.
- The middle-of-range time is 11.5–17 min: inside Roy's 12–15 for dungeon 1, a little over for 2–3 (their ranges are 20 levels wide, so the middle is further below the top). Tuning to 15:00 for the middle would mean ~6:15 for six at the top.
- The server's allowance (`dungeon_hit`) is `hp / (ref_party × target_s) × cap_mul` a second per member, so it follows the HP. One report carries at most `DG.hitMax` (1e8, the SQL's limit); the page sends the rest in the next report.
- The engine self-check (old rules vs jobsim) is off by up to 50% (hecate). jobsim stays the base; the engine supplies only the ratio.
- Re-run the tool after skills-v2 or any balance pass and paste the new `hp` / `miniHp` into data.js and the migration's config row. `tests/dungeons_rules.mjs` and `tests/dungeons23_rules.mjs` fail if they drift.

### 7.1 Dungeons 4 and 5 (Roy 05.11: a party of up to 6; "about 7 min with a strong full party, 12–15 with a weak one")

The tool's rule is §7's (HP = `REF_PARTY` 6 × reference DPS at the top × 420 s); these two add `weakCapS` (900 s): a ceiling for six at the floor of the range, so HP = min(that, 6 × their DPS × 900 s). The new parts' uptime costs are in `uptime()` (thrust, sweep, quake and its ring, gaze, flood, wave, pull, well, hand, meteor, beam, shatter); the weak points add their damage windows and armour (`weakGain`). 2026-11-05, this branch, seed 7:

| job | @150 dummy DPS | uptime | sustained | @200 dummy DPS | uptime | sustained |
|---|---|---|---|---|---|---|
| warrior | 644,052 | 72% | 465,092 | 1,870,309 | 65% | 1,209,786 |
| archer | 663,395 | 90% | 594,093 | 1,991,880 | 65% | 1,290,296 |
| rogue | 642,839 | 72% | 464,215 | 1,897,584 | 65% | 1,227,428 |
| hecate | 664,357 | 90% | 594,955 | 1,748,728 | 65% | 1,132,788 |

- **Keteios HP = 6 × 529,588.7 × 420 = 1,334,563,500.** The Strategos: 158,876,600 (the boss's HP × 50 / 420).
- **Ouranos:** 6 × 1,215,074.2 × 420 = 3,061,987,100 would leave 6 at 150 at 20:06. **HP = 6 × 423,124.4 (6 at 150) × 900 = 2,284,871,700.** Asteria's Shade: 272,008,500.

| Scenario | Keteios | Ouranos | Target |
|---|---|---|---|
| 6 at the top (strong) | 7:00 | **5:13** | ~7:00 |
| 6 at the middle (§7's weak party: 135 / 175) | 9:01 | 7:54 | ~12:00–15:00 |
| 6 at the floor (120 / 150: `weakCapS`) | 14:15 | 15:00 | ≤ 15:00 |
| 4 at the top | 10:41 | 7:56 | – |
| 1 at the top | 43:16 | 35:17 | very hard |

**Why Ouranos is short for a strong party:** one BEU is worth 2.7× more at 200 than at 150; no single HP gives both 7:00 at the top and ≤ 15:00 at the floor. The weak party's ceiling wins (a run is 7–15 min: the loot is sized for that); a strong party at 200 takes ~5 min. **Decision for Roy** if the top should be 7:00 instead (then HP 3,061,987,100 and 6 at 150 take 20 min).

A solo level-150 player (spec 7) needs 43 min of perfect uptime against Keteios, past its soft enrage at 10 min: not easy.

The server's allowance (`dungeon_hit`) is §7's (`ref_party` 6). One report is at most `DG.hitMax` (10⁸; a member's DPS at 200 is ~1.3 M, the backlog goes over several reports).

## 8. Switches and rollback

- **Page.** `DUNGEONS_ON()` is online only and off with `?nodungeons`. main.js installs nothing otherwise, and the campaign never loads the folder (tested).
- **Server.** The migration is additive: new private tables, new functions, one RESTRICTIVE policy that only matches `zone:r.dg-%`. Rollback is the page switch. The file can stay.
- **Before the migration is applied.** The page's `dungeonServer` falls back to the stand-in for 5 minutes after any non-rule error, so the client degrades safely. The NPC window and a toast inside say "local mode: the server is not available, progress is kept in this page only". A party in that state goes in as separate solo instances; it is not shared.

## 9. Adding a dungeon (the hooks dungeons 2–3 use; backward compatible)

- **data.js:** the row (`built: true`, `npcRig`, `theme.kind`, `route`, `hp`, `miniHp`, `reward`, `loot`, `calib`, `bossDef`, `obj` / `dx` overrides of the shared lines) and its `BOSSES` scripts. Part kinds: boss.js's (`bite`, `ring`, `burrow`, `roots`, `charge`, `roar`) and bossparts.js `NEW_KINDS`; a new kind sets `lost: [melee s, ranged s]` for the calibration and `mul` (dangerous: linted for its wind-up).
- **The place:** `realm.js THEMES[kind] = (api) => X`, where X may define `room`, `arena`, `mouth`, `gate`, `mech`, `mechUpdate`, `cache`, `dress`, `update`, `blocked`, `burns`, `hazard`, `onPhase(ph, P, props)`, `sky`, `surface`, `fogNear` / `fogFar`, `music`, `dispose`. Each hook returns true to replace the mine's own. `R.rodsAt` in `arena` becomes `props.arena.rods`.
- **The lobby:** `lobby.js LOOKS[kind](grp, d)` replaces the mine mouth; `NPC_RIGS[npcRig]` picks the NPC's body; `theme.ring` / `theme.sign` colour the circle and the sign.
- **The mechanic:** `mechanics.js makeMech` picks by `mech.kind` (`pylons` → Pylons, else Winches); `texts.js MECH_TX[kind]` names its lines.
- **The bosses:** register the ETYPES rows and `g.enemyClass` (PartsBoss, or a subclass with `script()`, `takenMul()`, `landAir()`), and call the register function from `instance.js enter`.
