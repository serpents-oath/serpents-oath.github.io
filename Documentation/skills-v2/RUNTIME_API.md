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
| `MOB_KEEPS_CD`, `CD_RULE_MUL` | The two rule switches (§5). |

## 2. What a record becomes (no pack)

| catalog field | in the game |
|---|---|
| `resource_cost` | `SKILLS[id].mana`: `manaFor(cost_units, level, tier)`; an ultimate costs 250. It is recomputed when her level, weapon, job, tier or path changes. |
| `cooldown.seconds` | `H.cds[id]` after the cast. An attack's 0 becomes the pose's wait (`castGap`). Mobility keeps its catalog cooldown while `MOB_KEEPS_CD` is on. |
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
| `MOB_KEEPS_CD` | `true` | A mobility skill (slot `mob`) keeps its catalog cooldown (6–12 s). `false` gives the old rule: a no-damage move has 0 and only the pose's wait. |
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

- **Stats the engine lacks.** The game has no `maxhp`, `evade`, `lifesteal`, `tenacity`, `reflect`, `momentum` or `wrath`. These show as the bar's tile and look only, and add no number yet.
- **Shield and regen.** Shields absorb through a wrap on her `damage`. Regen ticks in the runtime's updater.
- **Stacking.** A stacking buff refreshes its blessing, and the bar counts its stacks.
- **The wizard's support ultimate.** It uses the catalog variant's flat +15% guard and 5% heal per second.
- **Saves.** A learnt v2 id is not yet filtered out of saves (packages T/S).
