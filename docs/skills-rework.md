# Skill rework (v31): the Path of Ascent

Roy's spec: `/mnt/project-files/serpents-oath/specs/skill-rework.md` (96 skills: 72 main, 12 side, 12 ultimates).
This document covers the system the game already had, the new data model, the shared combat core, the VFX kit, the
tree/UI, and the recipe the batch agents follow to author the remaining 89 skills.

---

## 1. The existing system (before v31)

| Piece | Where | What it does |
|---|---|---|
| `SKILLS` | `js/weapons.js` (`K(id, color, bg, mana, cd, needs, anim, dur, unlock, name, desc, source, extra)`) | The 17 core skills (dash, whirl, fate, heal, quake, thunder, gaze, fireball, flurry, fog, wave, prophecy, hellfire, venomtrail, and the ultimates oath, rise, zeus), plus the book's 41 rows (`js/skillbook.js` `BOOK`: charge, stoneskin, inferno, gaia, void, hera...). One flat table, keyed by id. |
| Power | `weapons.js` after `SKILLS` | `power` is in "skill base" units (`rpg.js skillBase(W)`, the weapon's skill blow). Every non-ultimate gets `tier = 1 + (unlock-1) x .06` multiplied into `power / wavePower / burn / poison`. Ultimates cost `ULT_MANA = 250`. |
| Tree | `js/skilltree.js` | `BRANCHES` (physical, mobility, area, support), `NODES` (`N(id, branch, col, row, req)`), `ULT_LEVEL` (oath 14, rise 18, hera 24, zeus 25, inferno 32, gaia 45, void 60), `validateTree()`, `nodeState()`, `damageProfile()`, `dualPattern()`, weapon adaptation (`WEAPON_ADAPT`, `adaptFor`). |
| Casting | `js/skills.js castSkill(g, id)` (via `main.js castSkillId`) | Checks learned / cooldown / mana, then either `s.onCast`, an on-the-move blessing (`s.onMove`), or the normal pose (`p.skillT`, `p.skillId`) plus `CAST[id](g, p, s, tgt)`, which returns a per-frame tick. Each skill's look is hand-written in `CAST` (skills.js and skillbook.js `BOOK_DRAW`). Sounds: `SND` / `PHASE_SND` (audiodata.js / skillbook.js). |
| Statuses | ad hoc per skill | Burn/poison were per-skill timers; slows via `e.slowBy`; blessings via `bless(g, id, bonus, time, ...)` -> `fx.buffs` -> `tickBuffs` sums them into `H.temp` (read by `rpg.js` stats). |
| Damage | `main.js hitEnemy(e, mul, heavy, from, extra)` / `g.hitEnemy` | `mul` x the hero's skill base x level power x weapon edge, rolls crit, knock, hit sound, float. |
| Teachers | `js/shops.js` priests, quests, story | Priests sell `teachable` skills at `skillCost(unlock)`; `STORY_GIFTS` (whirl, fate, hellfire, gaze, wave, venomtrail) are never sold; Skin of Stone is Athena's first gift; Charge is bought in the tutorial village. |
| Icons | `weapons.js iconFor / skillTile`, `EXTRA_ICONS` | 24x24 painted tiles; `EXTRA_ICONS[id]` overrides. |
| Saves | `rpg.js Hero.toJSON / constructor` | `skills` and `slots` arrays of ids; unknown ids are dropped on load (`SKILLS[s]` filter). |
| Hotbar | `ui.js` / `keys.js` | Q E R (F = ultimate) X Z and more slots (MAX_SKILL_SLOTS guard 400). Drag from the skill window onto the bar. |
| Levels | `progress.js MAX_LEVEL = 300` | |

What did not scale to 96: every skill's timing, targeting, damage, status and VFX lived in one bespoke closure; nothing
guaranteed a skill dealt its declared damage once, cleaned up after itself, or respected caps and boss rules.

---

## 2. Data model (where it lives)

```
js/skilldata/seg01.js .. seg12.js   pure data, 8 entries each (m1..m6, side, ult) — the spec's units
js/skillcat.js                      assembles, places nodes, converts units, validates; toSkill() -> a SKILLS record
js/skillpacks/seg01.js .. seg12.js  behaviour + look + sounds + icon per skill (one file per segment)
js/skillpacks/index.js              PACKS table, sound/icon registration, castCatalog()
```

### Entry schema (`js/skilldata/segNN.js`)

```js
{
  id: 'skill_002', slot: 'm2',            // m1..m6 | side | ult
  ult: 1,                                 // ultimates only: tier 1..5
  lvl: 5, name: L(he, en), desc: L(he, en),
  tags: ['magic','fire','projectile','dot'], el: 'fire',          // element -> colour (skillcat EL)
  cd: 4, cost: 10,                        // seconds; spec cost units (mana derived)
  tgt: 'proj',                            // self | melee | cone | around | line | proj | mark | ground | dash | leap
  range, radius, arc, width, move, speed, cap, los,               // metres, radians, m/s, target cap
  anim: 'fireball', dur: .55,             // player pose (models.js) and its length
  carry, onMove, tele, iframes, stopAtFirst, charge, parry, arm, fuse,
  hits: [{ at: .25, beu: .8, n, every, phase, once, r, cap, cond, falloff, bonusDebuffed, travel, evadable }],
  dot: { kind: 'burn', n: 3, every: 1, beu: .117, rule: 'refresh'|'stack', max, apply },
  cc: [{ k: 'stagger'|'stun'|'freeze'|'root'|'slow'|'push'|'pull'|'launch'|'interrupt'|'mark'|'weaken', dur, amt, elite, boss, bossSlow }],
  buff: { power, speed, guard, atkSpeed, crit, dur, group, rank },
  heal: { pct | leech, cap },
  budget: 1.15, budgetMax, budgetNote,    // BEU per fully connected target; must equal the hits + dot sum
  vfx: 'vfx_002', sfx: 'sfx_002', icon: 'icon_002',
  ready: true,                            // only ready entries become learnable SKILLS
}
```

### Units (all in `js/skillcat.js`)

* **BEU** (basic-attack equivalent unit) = one blow of the weapon in hand (`rpg.js skillBase`). A hit's `mul` passed to
  `g.hitEnemy` is `beu x tierK(lvl)`, with `tierK(L) = 1 + (min(L, 30) - 1) x .06` (`BEU_TIER_CAP = 30`).
* **Mana** `manaFor(e) = round(cost x (1 + (lvl-1) x .04))`; ultimates `ULT_MANA = 250`.
* **Roy 05.11 (`js/skillrules.js`, PROGRESSION.md "Skill rules"):** a non-ultimate skill that deals damage reads `cd` 0 and
  lands 0.8 of its BEU (skillcore.js `strike` / `dotAmount` x `dmgMulOf`); a move with no damage reads `cd` 0; buffs, heals,
  summons and no-damage control keep theirs. The entries' own `cd` / `beu` stay as authored (the catalog validation still
  wants a cooldown). skill_001 and skill_002 open at level 10 (`lvl` 10, `k` and mana of their authored levels 1 and 5).
  Every cast closes one shared gate of one basic blow (skills.js `skillGate`).
* **Ultimate cooldowns** by tier `ULT_TIER_CD = {1: 90, 2: 100, 3: 110, 4: 120, 5: 150}` s; levels
  `ULT_LEVELS = [35, 60, 80, 105, 130, 150, 180, 205, 230, 250, 275, 299]`.
* **Bosses** take `ULT_BOSS_TAKEN = .8` of an ultimate; hard CC on a boss becomes `BOSS_SOFT` (slow .25 for <= .6 s).
* **Price** `TEMPLE_PRICE(lvl) = round(30 x (40 + 22 lvl) / 50) x 50`; ultimates x1.5 (`catPrice`).
* `budgetOf(e, armored)` recomputes the BEU budget from `hits` and `dot` (conditional arms: `cond: 'alt' | 'others' | 'armored'`).
* `catProfile(e)` -> the `damageProfile` shape the tree and r33 tests read (`kind: 'phased' | 'utility'`, `totalDamage = budget x k`).

### Tree placement

The Path of Ascent is a fifth branch (`PATH_BRANCH`, id `path`). Segment k (0-based) uses rows `R = 3k`:
`m1 (0,R) -> m2 (1,R) -> m3 (2,R) -> m4 (2,R+1) -> m5 (1,R+1) -> m6 (0,R+1) -> ult (1,R+2)`; the side node sits at column 3,
off `m4` when `m4.lvl <= side.lvl` (row R+1), else off `m3` (row R). Each segment's `m1` requires the previous `m6`.
`skill_001` is the only start node. Ultimates are milestones: nothing requires one.

`validateCatalog(existingIds)` checks: unique ids, no clash with legacy ids, required fields, he+en text, cd/mana/cost,
budgets add up, 96 entries, slot ranges (001-072 main, 073-084 side, 085-096 ult in order at exact levels), prereqs
resolve and never point to a higher level or to an ultimate, no cycles, a path from skill_001 to every ultimate, unique
node positions. `skilltree.js validateTree()` appends these errors.

### Ready vs. not ready

`weapons.js`: `for (const e of PATH_SKILLS) if (e.ready || SKILL_DEV) SKILLS[e.id] = catSkill(e);` — only ready entries
become SKILLS (learnable, castable, saved). The rest are in the tree as state `soon` (locked, "coming", real data in the
tooltip) and in no shop. `?skilldev=1` merges every entry (unready ones play the PLACEHOLDER look) for testing.

---

## 3. Combat core (`js/skillcore.js`)

`g.skillCore` (built by `SkillFx`, updated each frame on game time from `SkillFx.update(dt)`; `g.paused` freezes it).

* **Cast** (`core.start(id, {tgt, pose})`): `t`, `origin {x,y,z,f}`, `tgt`, `k` (tierK), `color`, `kit` (kit bound to the cast:
  everything it adds dies with the cast unless given its own life), `poseDur`, `end`, `hitsOn`, `flags`.
  * `c.at(t, phase, fn)` schedule; `c.pulses(t0, n, every, phase, fn)`; `c.set(key)` a hit set (once per cast / pulse);
    `c.own(x)`; `c.finish(t)`; `c.aimPoint(range)`; `c.cancel(reason)`; `c.cleanup()`.
* **Lifecycle events** via `core.on(fn)`: `windup`, `launch`, `hit`, `tick`, `impact`, (any custom phase), `recovery`,
  `cleanup`, `cancel` (`reason`: death, realm, teleport, cut, budget), plus `strike {id, e, beu, mul, phase}`,
  `dotTick {id, e, beu, mul, kind, amount}`, `status`, `cc`, `buff`.
* **Cancellation**: death; realm change; a teleport (> 40 m in one frame); a carry skill whose pose a roll or another cast cut.
  `core.reset()` also clears every status and every kit object. `MAX_CASTS = 24` (oldest cancelled).
* **A skill cuts into a skill** (Roy, v31: "Q while R works stops R, Q goes"), for every skill, old and new
  (`skills.js castSkill` -> `skillLocked` / `interruptSkill`). Only once Q's own cooldown and mana allow it (a refused Q
  leaves R alone); Q pays its own cost, R keeps its spent cooldown and mana. What R had not done yet never happens; what had
  already left her keeps living:
  * catalog skills: `Cast.interrupt()` drops the pending events (blows, pulses, launches), kills the pose's kit pieces, and
    keeps the entries flagged `launched` (a projectile in flight, `skillstd.js launch`) and, for a `point` skill whose first
    blow already fell, the whole placed field with its remaining pulses. The cast then ends when what it kept is gone.
  * old skills: the per-frame tick stops; `SkillFx.after` timers made while the skill ran carry its token and are dropped;
    the effects its setup made around her (rings, auras) are removed; what the tick launched (fireballs, waves, fields) keeps
    living, and a status already on a foe (burn, poison) keeps ticking.
  * an ultimate whose impact has begun is never cut (the new skill is refused): a catalog ultimate from its first blow
    (`Cast.locked`), an old one from a share of its pose (`ULT_LOCK`: oath .12, zeus .3, rise .3, others .25).
  * blessings cast on the move (`onMove`) never had a pose: they still run beside whatever she is doing and cut nothing.
* **Targeting** `core.targets({kind: circle|cone|line, x, z, r, f, arc, len, w, cap, los, not, filter})`: nearest first, cap,
  line-of-sight (`losClear`, `blockedAt`).
* **Damage** `core.strike(c, e, beu, {set, phase, from, heavy, knock, snd, el})`: one blow through `g.hitEnemy`; `set` makes
  it once per foe per set.
  Roy 07.11: the blow lands in its skill's **lines** (`js/skilllines.js` LINES, lines on the skill's main blow; a smaller
  blow by its share squared): `main.js hitLines` splits the multiplier evenly, each line rolls crit on its own, procs /
  specials / shove / stun / stagger happen once with the first line; the numbers stack in one column (`ui.js floatText` col).
* **DoT** `core.dot(c, e, {kind, n, every, beu, rule, max})`: statuses in `e._sk`; `refresh` restarts the remaining ticks
  (never stacks), `stack` up to `max`. Ticks are discrete: `e.damage(amt, pos, {skill, knock: 0, dot: kind})`, straight to the foe (no crit, no item procs)
  (`entities.js` gives a dot tick its own sound and float, no shake, flinch or stagger).
* **CC** `core.cc(c, e, spec, from)`: tier shares (`elite`, `boss`), boss hard-CC -> soft slow, diminishing returns
  (`DR_WINDOW = 6` s, each repeat halves).
* **Buffs** `core.buff(c, {power, speed, guard, atkSpeed, crit, dur, group, rank})` -> `bless(g, 'grp:' + group, ...)`:
  one per group, a higher rank refuses a lower one, recast refreshes. `core.activeBuffs()` feeds the HUD tray (`#bufftray`).

### The data runner (`js/skillstd.js`)

`runStd(c, hooks)` schedules a whole skill from its data: `self` (buff/heal), `melee/cone/around/line/ground/mark`
(hits at their `at`, pulses, caps, falloff), `proj` (a stepped projectile with wall and contact checks, `others` splash),
`dash` (swept move, path hits once per cast, `stopAtFirst`, i-frames, wall stop), `leap` (lift arc, landing hit).
`resolveHit` applies `cond`, `falloff`, `bonusDebuffed`, leech, the entry's `dot` and `cc`. Hooks let a pack draw:
`windup, telegraph, launch, fly, contact, impact, land, dashStart, dashStep, dashEnd, buff, end, counter, full, buffAt, tail`.
`genericHooks()` is the marked PLACEHOLDER look.

---

## 4. VFX kit (`js/skillkit.js`)

All pixel-art: NearestFilter canvas textures, voxel meshes, cached by key; at most `MAX_LIVE = 260` live pieces.

* Builders: `pixTex`, `runeSprite(letter, colour, size)`, `burstTex`, `ringTex`, `decalTex`, `voxel(rows, pal, {px, depth, outline, opacity})`
  (a voxel model from a text mask), `voxelGeometry`, `setOpacity`, `shadeHex`.
* `c.kit.*` (bound to a cast): `add(obj, life, upd)`, `voxelAt`, `core`, `flash`, `shock` (flat ring / light wall),
  `wall`, `groundMark` (crack, sigil, shield, scorch, venom), `telegraph` (ring + filling lattice that completes at impact),
  `debris` (chips / slabs with gravity), `runes`, `trail`, `impact`, `afterimage` (rig echo), `follow`, `dotPuff`, `frost`.
* Sounds: each pack declares `sfx: { name: { rv, f(A, t) { A.tone(...); A.nz(...) } } }` (audio.js synth); registered with `addSfx`.
* Icons: `pack.icon(d)` paints a 24x24 tile (`d.p, d.rect, d.disk, d.line, d.poly`); `skillicons.js` frames ultimates by tier
  (`ultFrame`) and draws a placeholder figure for unauthored ids.

---

## 5. Tree and UI

* `ui.js` shows the path one segment at a time (segment strip `.pseg` with each ultimate's tier frame), nodes in states
  learned / available / locked / `soon`, side nodes, ultimate frames that grow more ornate from tier I to V (`.ut-1..5`).
* Tooltip (`skillui.js catDetail`): truthful numbers from the data — each hit (`beu x k x her skill base` estimate), DoT,
  geometry, CC with tier shares, buff, ultimate tier, teacher and price.
* Hotbar: catalog skills drag onto the bar like any skill; the ultimate goes to F.
* Teachers: every temple priest sells the ready path skills she qualifies for (level + prerequisite), showing up to three
  locked-by-level previews (`shops.js pathOffers`).
* Saves: unchanged format; ready catalog ids are in `SKILLS`, so they persist; unready ids are dropped like any unknown id.

---

## 6. Reference slice (fully implemented)

skill_001 Titan Knuckle, 002 Ember Needle, 003 Aegis Pulse, 004 Viper's Brand, 005 Quickstep Lunge, 006 Olympian Focus,
085 Titan's First Fall (ultimate I). `js/skillpacks/seg01.js`. Screenshots: `/mnt/project-files/serpents-oath/v31/skills/`.

---

### Tests

* `node tests/skills_catalog.mjs` — node only, a second: ids, legacy-id clashes, 12 ultimates at exact levels and tier
  cooldowns, prerequisites, cycles, reachability, segment shape, budgets, units, ready set, SKILLS record.
* `PORT=<port> node tests/skills_combat.mjs` — the real game in headless Chromium (480x300 so swiftshader keeps game time
  near real time; about 10 minutes): damage once at the hit event, per-foe BEU totals = budget, caps, AoE radius, DoT
  refresh, buff up/expiry, cleanup after repeated casts, teleport cancellation, save round trip.
* `tests/skills_shots.mjs` — screenshots (above).

## 7. Batch recipe (remaining 89 skills)

Four agents, each owns whole segments, so no two agents touch the same file:

| Agent | Segments | Files |
|---|---|---|
| 1 | seg01 (skill_073 only), seg02, seg03 | `js/skilldata/seg01.js` (073 entry only), `seg02.js`, `seg03.js`; `js/skillpacks/seg01.js` (add `skill_073`), `seg02.js`, `seg03.js` |
| 2 | seg04, seg05, seg06 | `js/skilldata/seg04-06.js`, `js/skillpacks/seg04-06.js` |
| 3 | seg07, seg08, seg09 | `js/skilldata/seg07-09.js`, `js/skillpacks/seg07-09.js` |
| 4 | seg10, seg11, seg12 | `js/skilldata/seg10-12.js`, `js/skillpacks/seg10-12.js` |

Per skill:

1. Re-read its spec entry; correct the data entry if needed (keep `budget` equal to the hits + dot sum; `node tests/skills_catalog.mjs`).
2. Add `skill_NNN: { run(c) { runStd(c, hooks) }, icon(d) {...}, sfx: {...} }` to the segment's pack. Start from the closest
   slice skill (melee 001, projectile+DoT 002, around+CC 003, mark+DoT 004, dash 005, buff 006, telegraphed ultimate 085).
   Use only `c.kit.*`, `runStd`, `c.at/pulses` and `c.core.*`; never touch shared files (skillcore/kit/std/ui/weapons/skills).
   If a primitive is truly missing, write it locally in the pack and note it for the merge.
3. Flip `ready: true`.
4. Screenshot it mid-effect: `PORT=<port> OUT=/mnt/project-files/serpents-oath/v31/skills node tests/skills_shots.mjs skill_NNN:.2,.45,.8`
   (a pinned-wolf field; the game pauses at each cast time and keeps rendering). Look at every frame and iterate until it
   is distinct, authored pixel-art in its element's colours.
5. Run `node tests/skills_catalog.mjs` and `PORT=<own port> node tests/skills_combat.mjs` (extend the BUDGET table in it with
   the agent's own ids in a separate block at the end, one block per agent to keep merges trivial).

Merge order is free: the only shared files are listed above per agent; `js/skillpacks/index.js` already imports all twelve packs.
