# Party dungeons: implementation plan for dungeons 2–5

The framework and dungeon 1 are done (DESIGN.md). Each remaining dungeon is **one independent work package**. Four agents can run them in parallel on four branches, because each package touches only its own lines and files. The shared files get one small, additive edit each, at a known place, so merges are mechanical.

## What every package touches

| File | Change | Conflict risk |
|---|---|---|
| `js/online/dungeons/data.js` | Fill this dungeon's own entry: `route`, `hp`, `miniHp`, `miniS`, `reward`, `calib`, `bossDef`, `warn`; set `built: true`. Add its boss under `BOSSES.<id>` (and the mini-boss's if new). | Low: its own object literal. |
| `js/online/dungeons/<boss>.js` (new) | The boss's rig and `animate<Boss>(rig, dt, A)`, as `rootmaw.js`. | None |
| `js/online/dungeons/boss.js` | One `ETYPES.dg_<boss>` row in `registerDungeonBosses`. A new **part kind** only if the boss needs one (§ Part kinds). | Low: append-only |
| `js/online/dungeons/realm.js` | Only if the route needs a room kind or prop not built yet (lava channels, water zones, floating plates). Add it under a `theme.kind` switch. | Medium: coordinate if two packages add room kinds |
| `js/online/dungeons/mechanics.js` | Its mechanic class, if new (Levers, Pylons, Valves, Orrery), with a solo path. | Low: append-only |
| `js/online/dungeons/instance.js` | `rooms()` dispatches by `r.kind`. Add a branch only for a new room kind. | Low |
| `js/online/dungeons/texts.js` | `ROOM` names and any new DX lines, in he/en/es. | Low |
| `server/supabase/migrations/<date>_dungeon_<id>.sql` (new) | `update private.online_config set value = jsonb_set(value, '{dungeons,<id>}', …)`: built, hp, reward. Nothing else: the RPCs are generic. | None |
| `tests/dungeons_rules.mjs` | Copy the dungeon-1 blocks for the new boss: lint, phases, schedule, mechanic solo, layout. | Low |
| `tests/dungeons_flow.mjs` | Optional: a `?dg=<id>` path of the solo run. | Low |

The lobby needs no code: `installLobbies` places every `built` dungeon at `PLACES[d.near]`.

## Steps of every package (definition of done)

1. **Script.** Write the boss's parts and phases in data.js from the DESIGN.md concept: ≥ 4 dangerous parts, ≥ 2 phases, an enrage phase, soft enrage. `bosscore.lint` must be empty.
2. **Body.** Write the rig and animations: spawn, idle, each part's wind-up and strike, stagger, phase roar, stuck/exposed (if any), death. Check it in a tool page like `tools/cast-view.html`.
3. **Route.** Write it in data.js, plus any new room or prop in realm.js, and the mechanic's class with its solo window and no soft lock (a test that fails it after N misses and then succeeds).
4. **Calibrate.** Run `node tools/dungeon_calib.mjs --dungeon <id>` and paste `hp` and `miniHp` into data.js and the migration. The `calib` row describes this boss's uptime costs.
5. **Reward.** Same shape as dungeon 1. `gearLv` = the range's top. EXP from `pacing.js` (≈ 1.5 levels' worth at the range's floor). Existing items only, unless Roy approves a trophy (then `ac_items` too).
6. **Texts.** Every line in he/en/es; refusals name the member.
7. **Tests.**
   - `dungeons_rules.mjs` passes for the new dungeon.
   - `dungeons_flow.mjs` (solo run) passes with `?dg=<id>`.
   - `dungeons_sql.mjs` passes with the config row.
8. **Ledger.** Add an entry to CHANGE_LEDGER.md and a calibration table to DESIGN.md §7.

## The packages

### WP2: The Kabeiroi Furnace (40–60), Akmon

**Built** (branch `dungeon23`; DESIGN.md §6.2). Lava channels burn through `realm.burns` (a damage tick) rather than `blocked`, so the fight keeps its floor; the levers use the Winches rules through `makeMech`.

- **New part kinds:**
  - `shockwave`: expanding rings; on top of `ring`, with a radius over time;
  - `pull`: lane + drag; a slow on the struck player, and their page pulls its own hero.
- **New mechanic:** `Levers` (as Winches, n = 2, with a fire jet as the hazard between them).
- **Realm:** lava channels as `blocked` strips with a damage tick, lit.
- **Monsters:** bronze automaton, fire imp (check `ETYPES`; else re-skin existing kinds through `monsterdb` species).
- **Lobby:** `near: 'pylos'`.
- **Estimate:** medium.

### WP3: The Vault of the Anemoi (80–100), Thyella

**Built** (branch `dungeon23`; DESIGN.md §6.3). Added the eye (`ascend`: lightning rods to ground) as the last-phase mechanic. Realtime: the new parts send one `h` per strike as before (a spread sends one per mark, a storm one per rod); the cyclone and the shockwave rings are run by every page from one word.

- **New part kinds:**
  - `dive`: circle, the boss jumps to the spot;
  - `push`: a lane that knocks back; each page moves its own hero;
  - `spread`: marks two players, and each page shows a 6 m circle round its marked hero. Solo: a single strike.
  - Cyclone is a moving circle: `circle` + `move()` per frame (proj supports `move`).
- **New mechanic:** `Pylons` (ordered charge, slow decay).
- **Realm:** a platform whose rim falls (`blocked` grows at the phase change), sky override with daylight.
- **Hovering:** a body offset; `inShape` ignores height.
- **Lobby:** `near: 'rhodos'`.
- **Estimate:** medium–high (the hover and knockback need care with the runner's proxy player).

### WP4: The Drowned Reliquary of Helike (120–150), Keteios

**Status: built (branch `dungeon45`).** What it became: DESIGN.md §6.4, §7.1. Differences from the plan below: no swimming (the flood is a half-disc of deep water that hurts and slows: `inFlood`; a current in the tide locks drags her west); `sweep` is a wide cone with knockback (one safe slice behind it); added `thrust`, `quake` (a slam + a shockwave ring, `A`/`a` words), `pull` (undertow), and breakable parts (lantern, gills). Hooks, not edits: `ext.js` / `deep.js`.

- **New part kinds:**
  - `sweep`: a ring with a safe slice (`inShape` gets an `o` cone subtracted);
  - `wave`: a lane that crosses the arena with a gap;
  - `gaze`: players facing the boss are slowed; each page tests its own hero's facing.
- **New mechanic:** `Valves` (any order, timed tide).
- **Realm:** water zones: `depthAt` inside the realm, with swimming slowed; reuse the world's water material.
- **Lobby:** `near: 'kastoria'`.
- **Estimate:** high (water in a realm is new).

### WP5: The Starfall Abyss (150–200), Ouranos Unmade

**Status: built (branch `dungeon45`).** What it became: DESIGN.md §6.5, §7.1. The hands are the boss's own state (world x/z, rest, gone) packed into its animation fields (no puppet actors); the plates are a ring of eight round an inner island, `blocked` per fallen plate (`realm.plateDown`) from the boss's `anim.pd`, turned by `anim.po` (no moving colliders). Realtime: the meteors' circles and the grasp's travel in one `M` word; the beam's sweep is one `B` word every page plays itself.

- **New part kinds:**
  - `hands`: two independent actors that slam; the boss spawns two puppet parts it moves itself, which the runner replicates as its own state;
  - `beam`: a rotating lane;
  - `well`: a pull towards a point;
  - `shatter`: floor plates fall; realm `blocked` per plate, with a timer.
- **New mechanic:** `Orrery` (three rings, an alignment hint for solo).
- **Realm:** floating plates that rotate between phases (realm `update` moves colliders; keep the counts small).
- **Phases:** 4.
- **Lobby:** `near: 'chios'`.
- **Estimate:** highest; do it last or give it the most time.

## Order and dependencies

- WP2–WP5 do not depend on each other. Each can merge alone, in any order.
- If two packages add room kinds to `realm.js`, the second rebases onto the first; the switch is additive.
- Before WP3 and WP5, check that the realtime budget (DESIGN.md §2.6) still holds. Their parts are more frequent, and `h` grows with them. Prefer one `h` word carrying several shapes.

## Shared follow-ups (any package, or a framework package)

- `?dg=<id>` in `dungeons_flow.mjs` to run any built dungeon solo.
- DoT attribution: today a damage-over-time that the runner settles is counted on the runner's page, not the caster's. Fine for the boss tally (the cap is per member and generous) but worth fixing for the telemetry.
- The DO move (DESIGN.md §2.5): one socket per instance, with the hit tally in the DO.
