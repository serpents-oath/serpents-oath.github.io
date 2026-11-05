# Skills v2 — runtime and poses API (for the class packs)

Packages R and P make every catalog record castable with no per-skill code:

- **`js/skillsv2/runtime.js`** turns a record into a game skill that casts through `castSkill`.
- **`js/skillsv2/poses.js`** gives each `animation_spec.pose` language a five-phase pose.

A class pack replaces only what it wants (the effect, the pose, the sounds) for a given skill id. The rest stays generic.

Everything here loads only with the switch on (`?skillsv2=1`; MIGRATION.md §1). `install.js` loads both modules, and `g.skillsV2.runtimeReady` resolves once the runtime is in place.

## 1. Where to reach it

```js
await g.skillsV2.runtimeReady;
const R = g.skillsV2.runtime;            // runtime.js installRuntime(g, api)
const P = (await import('/js/models.js')).POSES.SV2;   // poses.js REGISTRY
```

`R` exposes the following:

| member | what it is |
|---|---|
| `overrideSkill(id, spec)` | A class pack's override for one skill id (§3). It merges with any earlier override for the same id. |
| `OVERRIDES` | The map behind `overrideSkill` (id → spec). |
| `ensure(id)` | Makes the record castable. It writes `SKILLS[id]`, its `CAST` entry and its icon, then returns the `SKILLS` record. Casting and receiving a v2 id call it on their own. |
| `learn(id)` | `ensure`, then `Hero.learn` (an ultimate also takes her ultimate slot). |
| `entryOf(id)` / `recordOf(id)` | The core entry `runStd` plays (`toEntry`), and the catalog record. |
| `toEntry(rec, variant)` / `knobOf(rec, variant)` | Pure helpers: record → entry, and the job's damage knob. |
| `poseFor(id)` | `{ pose, times }`: the pose the skill plays (a pack's override included) and its phase times. |
| `isV2(id)`, `made`, `stats` | Tests and debugging (`stats`: casts, statuses, buffs, sent, recv, posed). |
| `MOB_CD`, `moveTime(id)`, `CD_RULE_MUL` | The mobility rule (a move's cooldown is its own length) and the cooldown switch (§5). |

## 2. What a record becomes (no pack)

| catalog field | in the game |
|---|---|
| `resource_cost` | `SKILLS[id].mana`: `manaFor(cost_units, level, tier)`; an ultimate costs 250. It is recomputed when her level, weapon, job, tier or path changes. |
| `cooldown.seconds` | `H.cds[id]` after the cast. An attack's 0 becomes the pose's wait (`castGap`). **Mobility (slot `mob`, Roy 05.11):** the cooldown is the move's own length, `moveTime` (§5), not the catalog's 6–12 s. |
| `damage_or_heal_scaling` | Each blow's multiplier is `beu × tierK(level, tier) × the job's knob × .8`; an ultimate takes ×1 instead of .8. No foe takes more than `beu_per_target` from one cast. |
| `animation_spec.hit_frame_s` | The first blow, a projectile's launch, or a no-damage cast's statuses land on it. It is also the pose's impact key. |
| `range_and_area.shape` | The target shape: melee, cone, line, proj, dash, leap, point, around, mark, chain, tether or self. |
| `status_effects` | Control (stun, root, slow, push, …) goes through the skill core. The shared statuses (sunder, mark, expose, shock, taunt, chill, blind, break) go through `g.synergy.apply` online. A self status becomes a blessing. |
| `buff` | A blessing (`bless`: power, guard, speed, atkSpeed, crit), a tile in the Buff Bar (`store.add`), and its look on her (`buff.vis`). A party buff goes out with `g.partyBuff.send`. |
| `vfx_spec` | The generic soft look for its `shape`, in its `palette`, within its `particles` budget. It uses soft dots, rings and trails only, never cubes. |

## 3. Overriding one skill: `overrideSkill(id, spec)`

Every field is optional. Register the override at any time; it takes effect on the next cast.

```js
R.overrideSkill('war2_earthsplit', {
  // (a) the look only: hooks laid over the generic look, merged in the order generic, then hooks, then look(ctx)
  hooks: { impact(c, h, center, foes, i) { /* … */ } },
  look: (ctx) => ({ launch(c, from, dir, i) { /* return a projectile entry */ } }),
  // (b) the whole cast: replaces runStd; the pack plays the cast itself (statuses and buffs then are its own)
  run: (c, ctx) => { /* … */ },
  // the pose: another language, or a pose of its own (§4)
  pose: 'ground-slam',                 // or { keys: [A, E, I, F] } or { apply(r, st, t, phase, o) }
  // the sounds: a name (with args) for game sfx, or a function
  sfx: { cast: ['smash'], impact: (rec) => { /* … */ }, end: null },
});
```

### Hooks (`runStd`, `js/skillstd.js`)

| hook | when it runs |
|---|---|
| `windup(c)` | The cast starts. |
| `telegraph(c, pt, life)` | The ground warning, for an entry with `tele`. |
| `launch(c, from, dir, i)` | A projectile leaves. Return the projectile entry. |
| `impact(c, h, center, foes, i)` | Each blow (pulse `i`). The runtime applies the record's statuses once per foe **before** your `impact` runs, so a hook adds only the look. |
| `contact(c, pos)` | A projectile touches a foe. |
| `land(c, pos)` | A leap lands. |
| `dashStart(c)`, `dashStep(c, pos)`, `dashEnd(c, pos)` | The stages of a dash. |
| `buff(c)` | Her blessing lands, at the hit frame. |
| `zone(c, center, life)` | A lasting area. |
| `end(c)` | The cast ends. |

### `ctx` (passed to `look` and `run`)

`ctx` holds `{ g, rec, entry, cast, runtime }`, plus three helpers:

- `applyStatuses(foes)`: the record's statuses, as the generic path applies them.
- `applyBuff()`: her blessing, bar tile, shield, regen and party buff.
- `sound(kind)`: `'cast' | 'impact' | 'end'`, played through the pack's `sfx` or the generic sound.

A `run` override should call `applyStatuses` and `applyBuff` itself.

The cast object `c` is the skill core's `Cast`:

- `c.at(t, phase, fn)` schedules work at time `t`.
- `c.kit` holds this cast's pieces; they are removed when it ends or is cut.
- `c.core.strike(c, foe, beu)` deals a blow.
- Also available: `c.e` (the entry), `c.k`, `c.color` and `c.rec`.

Damage must go through `strike` with the record's `beu`, so the budget and the job's knob still apply.

## 4. Poses (`POSES.SV2`, `js/skillsv2/poses.js`)

### How a language becomes a pose

Each language maps to one of 14 families, chosen by the words in the language:

thrust, sweep, slam, guard, leap, spin, throw, bow, shout, cast, push, dash, kneel, raise.

Word modifiers and a small per-language nudge then make every language a pose of its own. No two of the catalog's 194 are the same.

### Keys and phases

A pose has four keys:

- **A**: the end of the anticipation.
- **E**: midway through the execution.
- **I**: the impact, held to the end of the impact phase.
- **F**: the end of the follow-through.

The recovery eases back to the game's pose.

The phases are timed from the record's `animation_spec` seconds. Impact always starts on `hit_frame_s`.

### When and where it applies

The pose is laid over the game's own animation each frame, after the hero and the avatars are animated. Every bone it moves is put back by the next frame (`r._undo`). Some parts of the body are left to the game:

- **Mounted or seated** (`ride`, `sit`): the legs stay the game's.
- **Walking through a cast**: the legs stay the game's.
- **A drawn bow, a two-handed weapon or a polearm**: the hands stay the game's.

It runs on:

- **Her rig**, during a v2 cast.
- **Every online body**, male and female, with any weapon, when that body's cast came with a v2 id.

### Overriding a pose

```js
P.registerPose('my-pose', { base: 'smash', keys: [A, E, I, F] }); // then: overrideSkill(id, { pose: 'my-pose' })
// a key: { c: crouch, p: torso pitch, y: yaw, r: roll, b: body turn, j: jump, f/k: front/back foot, hd: head pitch,
//          h: [x, y, z] right-hand target, l: [x, y, z] left-hand target } (body space, metres and radians)
P.registerPose('my-scripted', { base: 'cast', apply(r, st, t, phase, { times, sample }) { /* move bones; push them on r._undo */ } });
```

Other registry functions:

- `P.poseOf(lang)`: the pose for a language.
- `P.phaseTimes(animation_spec)`: `{ b: phase boundaries 0..1, hit }`.
- `P.phaseAt(times, t)`: the phase name at `t`.
- `P.sample(pose, times, t)`: the blended body at `t`.
- `P.applyPose(rig, state, pose, times, t, { THREE, style, seated })`: lays the pose on a rig.

`base` is the game's old pose that plays under it. Old pages show that base pose for the cast (§6).

## 5. The rule switches (decisions for Roy)

| switch | default | meaning |
|---|---|---|
| `MOB_CD` | `'move'` | Roy 05.11 (decided): a mobility skill's cooldown equals its own move, `moveTime(rec)` = the longest of the pose's five phase times summed (`poses.js phaseTimes(...).total`), `cast_time`, the core entry's `dur`, and a sustained move's `duration` (Bloodrush 2.5 s). It is ready again the moment the move is over; casting again mid-move is refused. The shared gate (one basic blow) closes no longer than the move. This replaces the proposed 6–12 s. |
| `CD_RULE_MUL` | `1` | The catalog's cooldowns are read as written. `.8` would also apply the old table's `CD_MUL` (weapons.js) to non-ultimates. |

Both are constants at the top of `runtime.js`.

## 6. The network (MIGRATION.md §4)

**Sending.** A v2 cast goes out once as the usual skill act:

```
[n, 'k', legacy id or v2 id, dx, dz, base pose, dur, v2 id]
```

- The eighth field is new; `actOf` accepts up to eight fields.
- No second `'s'` pose act is sent for it.

**Old pages and switched-off pages** read the first seven fields only:

- With a legacy id, they draw the old skill's look and play the base pose, as master does.
- With no legacy id, they draw nothing, as for any unknown id today. The base pose still plays on the caster's body.

**Pages with the switch on** see the eighth field and do three things:

- They make the record castable locally (`ensure`).
- They draw the v2 skill (`remotefx` reads its shape).
- They lay the v2 pose on the caster's body.

**Pack overrides.** A pack's `pose` override applies to remote casts too, because it is looked up by id on the receiving page. Its `look` and `run` do not: a remote cast is drawn by `remotefx.js` from the shape (package N may give remote casts the pack's look).

## 7. Known limits

- **Stats the engine lacked.** `maxhp`, `evade`, `lifesteal`, `tenacity`, `reflect`, `momentum` and `wrath` are real numbers now (§8, `stats.js`).
- **Shield and regen.** Shields absorb through a wrap on her `damage`. Regen ticks in the runtime's updater.
- **Stacking.** A stacking buff refreshes its blessing, and the bar counts its stacks.
- **The wizard's support ultimate.** It uses the catalog variant's flat +15% guard and 5% heal per second.
- **Saves.** A learnt v2 id is not yet filtered out of saves (packages T/S).

## 8. Stats in combat (package U, `js/skillsv2/stats.js`)

**For the class packs: these buffs just work.** Put the number in the record's `buff.stats` (or only the status in `status_effects`) and the runtime's `applyBuff` puts the buff in the Buff Bar's store; `stats.js` reads the store every frame and makes it a number. A pack writes no code for them. `g.skillsV2.statsReady` resolves once it is in place; `g.skillsV2.stats` exposes `current()`, `momentum()`, `wrath()`, `gauges`, and the pure helpers `recStats`, `sumStats`, `spends`, `primes`.

Only with the switch on. Everything is wrapped from outside on instances (her Hero's `stats`, her Player's `damage` and `slowBy`, the skill core's `strike` and `dot`, the item runtime's `post`); no core file was changed. With the switch off none of it exists.

### Where a number comes from

A buff's value is `buff.stats[key]`; a record that only names the status gets the default in `DEF`. Several buffs add up, then the total is capped (`CAP`). Only her own buffs count: online an ally's party buff reaches her page as its power/guard blessing (`partybuff.js`), never as these stats. An attack (`category: 'Attack'`) is not a buff: its statuses act on its own blows.

| stat | buff.stats key | default (`DEF`) | cap | what it does |
|---|---|---|---|---|
| `maxhp` | `maxHp` | .2 | .5 | `Hero.stats.maxHp` x (1 + k), so `Hero.maxHp` and `Player.maxHp` follow. The HP it adds comes with it; when it ends her HP is held under the new max. Gear and levels keep the game's own rule. |
| `evade` | `evade` | .2 | .6 | A blow that would land misses on a roll under k (a floating "Evaded"). Never a `pierce`, a `tick` or a `ground` blow (the same ones the online LUK evasion leaves). `dodgeCharges` / `dodgeNext`: that many blows miss surely, one each; a recast refreshes them. |
| `lifesteal` | `lifesteal` | .08 | .55 (with gear, `rpg.js STAT_CAP`) | Added to `Hero.stats.lifesteal`: `main.js hitEnemy` heals that share of every blow she lands, basic or skill. An **attack** with a `lifesteal` status heals `ATTACK_LIFESTEAL` (.2) of what its own blows take off the foe. |
| `tenacity` | `tenacity` (`unstoppable: 1` = 1) | .3 | 1 | Control on her is shorter: `Player.slowBy`'s time x (1 - k); at 1 she ignores it. (Slows and snares are the only control the engine puts on the hero.) |
| `reflect` | `reflect` | .2 | .5 | k of each blow that reaches her (after her guard; a blow her shield absorbs or her guard blocks counts) goes back to the foe that struck it, through the foe's own `damage()` as a skill blow (online through `authority.js` like any of her blows; her side's level rule applies). |

### Momentum and Wrath (the warrior's gauges)

The rules follow IDENTITY.md and the records' `balance_notes`; which record builds or spends is read from the catalog, never from an id:

- **Builds.** A record (Attack or Ultimate) with a `momentum` or `wrath` status gives, per landed beat (one per blow time, whatever the foes): Momentum +1, Wrath +10.
- **Spends.** A record whose `resource_cost.note` says `consume:momentum` / `consume:wrath` spends on its first blow (or dot). Its beu already carries the condition's knob (`damage_or_heal_scaling.knob`), so:
  - Momentum: max 3, lasts 6 s from the last beat. Spending 3 hits at the full knob (Cyclops Breaker x1.3); fewer hits x1 (beu / knob). All stacks are spent either way.
  - Wrath: 0-100. While she knows a wrath skill, every blow she lands adds 2 and every blow she takes adds 4. It holds 6 s after the last gain, then falls 5 a second. At 50 or more (from the condition text) a spender hits at the knob, heals the condition's share of max HP (Olympus Cleaver: 8%), and spends it all; under 50 it hits x1 and spends nothing.
- **On screen.** The gauge counts on the Buff Bar tile of the cast that built it (its stacks), and keeps that tile while it lasts.

Constants (`MOMENTUM`, `WRATH`, `DEF`, `CAP`, `ATTACK_LIFESTEAL`) are at the top of `stats.js`.

### Online

- Her own hero only: other players' bodies are never touched.
- Nothing the server validates is computed here (EXP, items, coins, learning).
- Her HP is her own page's, as on master. Damage she deals (reflect, the gauges' factors) goes through the same blow path as every blow, so the dungeon damage reports and their server cap see it as usual. The gauges only ever lower a spender's blow under its catalog beu, never raise it.

## 9. Buff looks quality (package U, `js/skillsv2/settings.js`)

- The Settings window's **Display** topic has a **Buff effects** box: one row each for **On you**, **On your party** and **On enemies**, each Full / Reduced / Off.
- The rows set `vfx.setQuality(audience, q)` at once. Reduced leaves out the minor pieces of each look; Off fades the looks out.
- The defaults are buffvfx.js's: self full, party full, enemy reduced.
- **Storage.**
  - The choice is kept per player, on the character: `g.flags.sv2q`, which is the campaign save, or online the character's own save, like the control mode.
  - It is also kept in the browser (`localStorage 'so.sv2q'`) for the home screen and a new journey. The character's choice wins.
  - It is applied again when a character loads, and when the looks are rebuilt for a new scene.
- **How the box gets there.** It comes in through the window's existing extension point, `ui.volumePanel`, which sound.js wraps the same way, and is then moved to the Display topic.
- **Language.** Every word is in he, en and es. The rows are laid out left to right in every language; only the words run right to left in Hebrew.
- `g.skillsV2.settings` exposes `{ get(), set(partial), panel() }`, and `settingsReady` resolves once it is in place.


## 10. The network: what other players see (package N, `js/skillsv2/net.js`)

`install.js` loads `net.js` after the runtime. `g.skillsV2.netReady` resolves to `g.skillsV2.net`. It sends no message of its own and adds nothing per frame. It uses the two messages the game already has.

### The cast act (replaces §6's sending)

A v2 cast goes out once, through realtime's own `queueSkill`. Realtime's pose watcher therefore knows the act was sent and sends no second `'s'` act. `p.skillAnim` is no longer hidden for a tick.

| the record | the act |
|---|---|
| has a `legacy_ids[0]` this page knows | `[n, 'k', legacy id, dx, dz, base pose, dur, v2 id]` |
| has none | `[n, 'k', v2 id, dx, dz, base pose, dur]`: seven fields, because an eighth would only repeat the id |

- **Old pages, and pages with the switch off**, read the first seven fields. A legacy id shows its old look and the base pose. An unknown v2 id shows nothing, as on master.
- **Pages with the switch on** take the v2 id from the eighth field, or from the third when that is a catalog id. Then the runtime does its §6 work: `ensure`, the v2 pose on the caster's body, and the look below.
- **The hook in `realtime.js`:** `queueSkill(id, tgt, v2)`. The optional third argument is the act's eighth field. It also names the skill the pose check compares with `p.skillId`.

### Remote looks: the registry

A remote cast is drawn with the first of these that exists:

1. **`REMOTE_LOOKS.get(skill id)`**, registered by a pack.
2. **The pack's `overrideSkill` spec:**
   - its `remote` field, if it has one;
   - otherwise its `hooks` and/or `look`, replayed. An override's `run` is never replayed, because it is the whole cast, damage included.
3. **`REMOTE_LOOKS.get(class)`**: `'warrior' | 'rogue' | 'archer' | 'wizard'`, a class-wide fallback.
4. **The generic look:** `remotefx.js`, by shape, as before.

```js
import { registerRemoteLook } from '/js/skillsv2/net.js';   // or g.skillsV2.net.registerRemoteLook (it is the same map)
registerRemoteLook('war2_earthsplit', { hooks: { impact(c, h, ctr, foes) { /* … */ } } });  // replayed over the generic look
registerRemoteLook('wiz3_phoenix', (c, ctx) => { c.at(.3, 'impact', () => c.kit.flash(/* … */)); }); // a look of its own
registerRemoteLook('rog4_smoke', false);   // always the generic remote look
// or, in the override itself:  R.overrideSkill(id, { hooks, look, remote: false | (c, ctx) => {} | { hooks, look } })
```

Packs can register at any time, before or after `net.js` loads, without editing `net.js`.

**The visual-only cast.** A replay builds the real `Cast` and runs `runStd`, but on a sandboxed core:

- `strike`, `cc`, `dot`, `buff` and `emit` do nothing.
- `targets` returns at most one stand-in foe, at the point the act says their target stood.
- `c.p` is a copy of their body (`pos`, `facing`, `rig`, and `moveBy` moving the copy).
- `ctx.g` is the game with `player` set to that copy. `hitEnemy`, `floatAt`, `syncHud` and the cast functions are blocked there, and writes to it are ignored.

`ctx` holds the same fields as a local cast, plus `remote` (their character id), `body` (their avatar) and `target`. `applyStatuses` and `applyBuff` do nothing. `sound(kind)` plays a pack's sound by name, quietly and fading with distance. A function sound is skipped, because it might touch her state.

A remote look must stay look-only:

- no damage outside `strike`;
- no change to `g.hero` or her body;
- check `c.remote` when one hook serves both local and remote casts.

A look that throws is marked broken, and that id gets the generic look from then on (`net.broken`).

**Budgets:**

- the caps in `remotefx.js` `RFX`: 45 m, per player, per second, off-screen;
- at most `MAX_REPLAYS` (6) replays at once, each cut after `REPLAY_MAX_S` (12 s).

### Buffs on other players and statuses on foes

All of this goes through `g.skillsV2.showOn`, and nothing is sent for it.

- **Their v2 buff:** the act is enough. The record's `buff.vis` (a shield's `shell_dome`) shows on the caster's body for its time, with `showOn(host, …, 'party')`.
- **A party buff:**
  - The `jbuff` message that `partybuff.js` already sends has kind `'v2_<id>'`, so a v2 page reads the look from the record. No `vis` field is added.
  - On each party member it reached (where she stood, `r`, `behind`), the look shows on that member's body. `net.showPartyBuff(msg, members)` is the same path, for tests.
  - My own blessing from the party (`'pb:v2_<id>'`) shows the record's name and look in the Buff Bar.
- **Foes:** 4 times a second, every foe within 45 m shows its statuses with `showOn(e, entries, 'enemy')`. The enemy budget is one look, the first in `STATUS_LOOK` order. A look fades when its status ends. The statuses come from:
  - `synergy.js activeOf` (online, shared between pages);
  - the runtime's `e._sv2st`;
  - the core's stun and root.

`net` exposes:

- `REMOTE_LOOKS`, `registerRemoteLook`, `lookOf(rec)`, `wireId(rec)`;
- `STATUS_LOOK`, `buffVisOf(rec)`, `showPartyBuff`, `statusLooks(e, now)`;
- `stats` (sent, legacy, recvV2, replays, generic, broken, partyLooks, foeLooks), `replays()`, `bodies`, `broken`, `sender()`.

### Limits

- A self buff from the old skills, and a v2 buff cast before I came into range, show only from the next cast. No state is synced for them, to save messages.
- A pack's `run`-only override is drawn with the generic look until the pack registers a `remote` look.
