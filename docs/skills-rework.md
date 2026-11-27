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
  A v4 skill (`SKL-...`) lands in its own lines (`js/skillsv4/ticks.js` `V4_LINES`, selected skills; the others one line), see
  "Ticks by job tier" in section 8.
* **DoT** `core.dot(c, e, {kind, n, every, beu, rule, max})`: statuses in `e._sk`; `refresh` restarts the remaining ticks
  (never stacks), `stack` up to `max`. Ticks are discrete: `e.damage(amt, pos, {skill, knock: 0, dot: kind})`, straight to the foe (no crit, no item procs)
  (`entities.js` gives a dot tick its own sound and float, no shake, flinch or stagger).
  What a status owes is paid out by `dotPlan(id, kind)`: 4 ticks half a second apart (dmg155), a v4 skill's in the ticks its job
  tier allows (`ticks.js dotTicks`), a bleed / poison every .4 s.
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

## 8. Skills v4 (Roy 15.11): the 193-skill master, online only

Roy 15.11: "ignore today's skills, this is a new system ... Salmon Toss is what one gets at the start instead of the CHARGE."
All of it sits behind one switch, **off by default** (`?skillsv4=1` once, remembered in `localStorage 'so.skillsv4'`;
`?skillsv4=0` clears it; `js/skillsv4/flags.js`). With it off `js/main.js` never imports `js/skillsv4/online.js` and the game
is the same as before (`tests/skillsv4_wiring.mjs off`). The campaign never has v4. It ships when all 193 are authored.

### Where it lives (`js/skillsv4/`)
| File | What |
|---|---|
| `data.js`, `names.js`, `legacy.js`, `index.js` | the manifest, he/es names, the old skill each replaces; `index.js` applies `decisions.js` (effective `cat` / `category`, `categoryManifest` kept; `lvl` / `lvlManifest`) |
| `decisions.js` | the coordinator's calls: category fixes, the 164/161 level swap, Mana Bloom's design, the icon swaps, `PURE_MOBILITY` + `MOBILITY_CD` 4 s, `FIXED_CD` (Salmon Toss 4 s), `PROPOSED` numbers (Shadow Haste, Chthonic Crocodile) |
| `kit.js` | pure rules: `convertKit` (old kit -> v4: successors on the same slot, Salmon Toss in Charge's place), `mergeKits`, `ORPHANS` (96), `priceV4`, `learnProblemV4`, `refundable` |
| `prims.js` | the new primitives: `shield`, `partyHeal` (through `g.mageAllies`), `pull`, `trap`, `installDebt` / `debt` (Guardian's Debt: zone event `'sv4'`, clamped on the receiving page) |
| `vfx.js` | the shared look helpers (from batch 5, same names; `b05.js` re-exports them): `pooled` / `vox` (pooled voxel models), `bill`, `slash`, `thrust`, `evadeOn` / `EVADE`, `weakenOn`, the masks `CRESCENT` / `NEEDLE` and palettes `P_SHADOW` / `N_STEEL`; from batch 1 (`b01.js` re-exports): `sparks`, `stick`, `lasting`, `upright`, `hurtMods`, `inFront`; from batch 3 (`b03.js` re-exports): `pv`, `fade`, `fl`, `tr`, `fly`, `overFoe`, `foeAhead`, `B03_STATE` + `installB03State` (b03's `install`) |
| `registry.js` | `installRegistry(g)`: each authored entry -> `SKILLS[id]` (skillcat `toSkill`), `PACKS[id]`, `addCast`, `addSfx`; `EXTRA_ICONS` for all 193 from the sheet; `refresh()` the numbers by level and job |
| `online.js` | `installSkillsV4(g, { ui })`: the kit on the hero and in the save (`hero.jobKitV4`; the old kit is written back exactly as loaded), the locks, the server (`skills_v4_sync`, `learn_v4_skill`), the trainer, the skills window (`ui.skillView` v4 tree), the stand-in RPCs (`jobsdev.js DEV_RPC`) |
| `curve.js` | the level curve (coordinator 16.11) and the role rule (Roy 16.11 18:27; targets in `decisions.js ROLE`): `v4K(job, level, tier, path, calling)`, one knob per job a level (10 ... 300, generated in `curvedata.js`); a skill's `k` = `tierK` x `JOB_MUL` x `v4K` (registry.js). The rogue's rotation (single target, before the weapon) is today's rogue (tools/jobsim_all.mjs); the others' solo boss DPS, with each class's best weapon, is the rogue's x `ROLE.boss` (archer 1, damage wizard .90, warrior .80). `AOE_K` (`crowdK`, by level): a v4 cast deals its damage in full on the first foe it strikes and `crowdK` of it on every other (skillcore.js strike / dot), so the clear of 5 foes (from level 20) has the wizard and the warrior on top and the archer and the rogue at .75 of them, and a boss alone never feels it. The support calling x `SUPPORT_K` (skill's tier) x `CALLING_K` (her tier, the shared job-1 skills too: registry refresh passes `g.jobs.path`) at .75. The archer's boss strength is this curve's alone (`weapons200/rules.js ARCHER_BOSS` stays 1: one owner). Tuned by `tools/skillsv4_roles.mjs --tune --write`, checked at every level by `tests/skillsv4_roles.mjs`: rerun it when a batch changes a kit or the weapons' factors change |
| `capdata.js` + `curve.js pctK` | the damage cap (Roy 21.11: a regular skill ~95% of an on-level monster's HP, a signature / ultimate one at most 110%, every job). One cast on one foe at the reference character of `tools/skill_pct.mjs` (her level's recommended stats, her job's Weapons 200 main weapon and her level's armour set at item level L, Normal; a normal monster of her level, 26 base HP, online x1.5): `SCALE` (per job and level) puts her regular skill (median of her own tier's regular attacks) on 95%, then each skill is capped at 95% / 110% (`isSignature`: manifest power `signature` / `ultimate`, or ULTIMATE). Applied in `registry.js entryOf` after `v4K` (which reads `jobt1data.js JOB_MUL_BASE`, the written job multipliers). Regenerate with `node tools/skill_pct.mjs --write` whenever a kit, `V4_K`, the weapons, the sets or the monsters change; `tests/skill_pct.mjs` checks it at every level and against the game. The campaign's twin: `js/skillcap.js` (a factor per campaign skill that was over, read by `skillrules.js dmgMulOf`, campaign only) |
| `net.js` | others' casts (coordinator 16.11): the cast act carries the skill's cell number (`[n, 'k', 30, ...]` for SKL-030); the receiving page replays the skill's own `run(c)` on a visual-only cast (a sandboxed core and `g`: no damage, HP, mana, buff or hook reaches her page; `c.remote` / `g.sv4Remote` true). Budget: remotefx.js's caps, then a replay only within `RV4.full` 30 m and while the live replays weigh <= `RV4.weight` 12 draws (a skill 3, an ultimate 6, at most `RV4.max` 4), cut at `RV4.maxS` 6 s; anything else gets remotefx.js's generic look |
| `skills/ref.js` | the 11 reference skills (the pattern to copy) |
| `skills/b01.js` ... `b10.js` | one file per batch, its ids in the header (`// To author: ...`); `skills/index.js` merges them |
| `icons.js`, `atlasmeta.js`, `sheet.js` | the one icon sheet (`tools/skillsv4_atlas.mjs`) |

Buying (the old system's rules, `kit.js learnProblemV4` = `learn_v4_skill` = the stand-in): Roy r37, any profession's skill is
sold once she has a profession, judged by her standing in that profession (`standingV4`: the active job's tier, a second job's
own unless archived, else job 1 and no calling), another profession's marked and asked first (the trainer's `confirm`, like
jobshops.js decorate); Roy 15.11, never above her level (shown with "From level N", not sold).

FX2D (`js/fx2d.js`, Roy 17.11 "keep the line of the previous skills", v4look A1): every v4 cast gets the 2D layer like the
skills before it (the ground rune ring, the crescent of a melee arc, its element's motifs, the hit stars and rays), drawn in the
skill's own rows: motifs in its colour, ring / crescent / rays in its warm row (`warmRow`: its colour leaning gold, a small hue of
its own), never the shared class gold. An entry's `e.fx2d` ('full' default, 'flare' = the ring only, false = hit stars only)
picks less for a skill whose own look already says it.

The old skills' line in the v4 kit (v4look A2-A5, all in `js/skillsv4/vfx.js`, so every batch gets it): `slash()` / `thrust()`
draw fx2d's hand-drawn crescent / streak in the cut's palette (`Fx2D.arc` / `thrust`; the voxel pieces only with the layer off);
every pooled voxel model (`vox`, `pooled`, `pv`) has its dark rim colours lifted (`litPal`) and wears pxify's stepped light and
dithered fade (`glowVox`); `dress(c)` (registry.js PACKS run, net.js replay) turns her own `kit.telegraph` into the kit's
one-draw rune ring (`o.rune` -> `runeRing`, colour leaning gold: `warmOf`) and makes `kit.flash` / `impact` x1.35. A new
skill needs nothing for any of it; `e.fx2d` is the only per-skill knob.

Phase B's shared tools (v4look B, for the batches to make each skill its own): `slash(c, P, yaw, o)` takes `o.kind` ('cut' the
old crescent, 'cleave' wide and thick, 'flick' the short middle of the arc), `size`, `thick`, `span`, `roll`, `ground` (a height:
laid flat on the ground), `mirror`, `count` 1-3 with `gap` beats, `step` (each next one's size), `alt`, `lead`, `motif` + `mn`
(an fx2d motif flung from the cut), `warm` (the reference gold), `delay`; `thrust(c, P, yaw, o)` takes `kind` ('streak', 'lance'
a thick shaft with a leaf head, 'bolt'), `len`, `width`, `count` + `fan`, `gap`, `motif` + `mn`, `warm`, `delay`. All in fx2d's
one draw (new atlas cells, same texture and program). `burn(c, pos, o)`: the light burn decal (kit `groundMark` kind 'burn': a
glowing heart in the skill's colour, a warm stain dithered out, bright cracks) in place of the near-black 'scorch'. A violet
leaned to the gold (`warmLean`: fx2d warm rows, `warmOf`) keeps its hue and takes the lean as light, never pink. A cast's own
rune ring (`dress`: `kit.telegraph` / `runeRing`) takes the place of the 2D layer's flare ring of the same cast (`Fx2D.ringed`).

Server: `server/supabase/migrations/20261218100000_skills_v4.sql`, GENERATED by `node tools/skillsv4_sql.mjs` (`--check`), then
appended by hand to `setup.sql`. A batch that authors skills re-runs it (its `open` column = authored) and appends the new text.

### Ticks by job tier (Roy 19.11, `js/skillsv4/ticks.js`)
Roy: "in the FIRST job of a profession do not make skills with more than 2 ticks, and of course not every skill does ticks!
Job 2 up to 4 ticks, job 3 up to 6, job 4 up to 8, job 5 up to 12. Selected skills. Job 5 can also get a skill that does 3 ticks.
Keep it varied." A tick is one damage number on one foe. One cast's ticks on a foe = its blows (each `hits` spec x its `n`, plus a
blow its `run()` lands on its own: `EXTRA`) in their lines (`V4_LINES`: the main blow's lines for the few selected skills, a
smaller blow by its share squared; a skill not listed: one line a blow) + its damage-over-time's ticks (`dotTicks`: 1 / 2 / 4 /
6 / 10 by job tier, or the skill's own count in `V4_DOT_TICKS`). `castTicks(id, e, tier)` counts them; `TICK_CAP` = 2 / 4 / 6 / 8
/ 12 (Salmon Toss as job 1). Only the split is set there: a skill's total damage, cost and cooldown stay its entry's. When a
skill's blows alone pass its cap, its `hits` are merged (same total, same time window) and its look and its description follow
the new count. `node tests/skillsv4_ticks.mjs` holds every skill under its cap and the totals where they were
(`tests/skillsv4_ticks_totals.json`). A new or changed skill: keep `castTicks` under the cap; a single big blow stays one number.
No server data: the server holds no hit counts or damage per skill.

### The batches (one agent per file; never edit another batch's file or a shared file)
| Batch | File | Skills |
|---|---|---|
| ref | `skills/ref.js` (done) | SKL-000 001 003 006 009 010 012 015 016 126 192 |
| 1 | `b01.js` warrior jobs 1-3 | SKL-002 004 005 007 008 011 013 014 017 018 019 020 021 022 023 024 |
| 2 | `b02.js` warrior jobs 4-5 | SKL-025 ... 039 |
| 3 | `b03.js` archer jobs 1-3 | SKL-040 ... 063 |
| 4 | `b04.js` archer jobs 4-5 | SKL-064 ... 079 |
| 5 | `b05.js` rogue jobs 1-3 | SKL-080 ... 103 |
| 6 | `b06.js` rogue jobs 4-5 | SKL-104 ... 119 |
| 7 | `b07.js` wizard job 1 (shared) + damage jobs 2-3 | SKL-120 ... 143 except 126 |
| 8 | `b08.js` wizard damage jobs 4-5 | SKL-144 ... 159 |
| 9 | `b09.js` wizard support jobs 2-3 | SKL-160 ... 175 |
| 10 | `b10.js` wizard support jobs 4-5 | SKL-176 ... 191 |

### Recipe (per skill)
1. Read its manifest record (`BY_ID.get(id)`: name, job, tier, level, effective category, `design` when set) and Roy's text.
2. Add `'SKL-NNN': { e, run(c), sfx }` to the batch's file (two-space indent: the generator and the tests read the keys).
   - `e` in skillcat.js's catalog format: `tgt`, `range` / `radius` / `arc` / `width` / `move`, `cap`, `anim` (a skillcat.js
     POSES pose), `dur`, `hits [{ at, beu, n, every, heavy, once }]`, `cc`, `buff`, `tags`, `el`, `cost` (mana via
     `manaFor`), `cd` (written; skillrules.js turns an attack's to 0 and a blessing's x.8; `decisions.js` FIXED_CD and
     PURE_MOBILITY are read as they are), `desc {he, en, es}` (Hebrew neutral toward the player), `pv` (optional: the
     pose's variant, posevar.js: a skill that shares a pose with another plays it its own way).
   - `beu` is the job tables' unit: damage = beu x `tierK(level, tier)` x `JOB_MUL[job]` x `v4K(job, level)` (curve.js) x .8 (an
     attack) x her unit; on every foe after the cast's first, x `crowdK` (curve.js AOE_K: the role rule).
     Keep a tier's attacks in line with `jobt1data.js` (job 1 single target about 1.0-1.9 BEU).
   - `run(c)`: `runStd(c, hooks)` (skillstd.js: windup, telegraph, launch, fly, contact, impact, land, dashStart/Step/End,
     buff, end) plus `c.at(t, phase, fn)`; looks only from `c.kit` (skillkit.js: flash, shock, wall, groundMark kinds
     crack / scorch / sigil / shield, telegraph, debris, runes, trail, impact, afterimage, `voxel(rows, pal)`), so a cut
     cast leaves nothing; the primitives from `prims.js`; the shared look helpers from `vfx.js`. A self skill with no `buff` / `heal.pct` has no buff step:
     use `c.at` (Mana Bloom). State kept outside the cast (a module's blessing record, `B03_STATE`, `EVADE`) is written only
     when `!c.remote`: `run(c)` also plays another player's cast on this page (`net.js`).
     An attack keeps no cooldown (the rule); a side effect that must not be spammed gets its own internal timer in the
     batch's file, e.g. Harmony Pulse (SKL-164, `b09.js HARMONY`): the blow on every cast, the group heal at most once every 3 s.
   - `sfx`: `{ name: { rv, f(A, t) } }` (audio.js synth defs), played with `audio.sfxPlay`.
3. Re-run `node tools/skillsv4_sql.mjs` and append the new migration text to the end of `setup.sql` (replacing nothing).
4. Run `node tests/skills190_data.mjs`, `node tests/skillsv4_sql.mjs`, `PORT=<own> node tests/skillsv4_wiring.mjs`
   (extend its cast list with the batch's ids in its own block), and look at each skill mid-cast in the game
   (`?mode=online&play=1&skillsv4=1&lvl=N`).

### Acceptance checklist (each skill)
- [ ] casts at its level and job (the lock `null`), refused by the other job ('job'), a lower job tier ('tier'), the other calling ('path')
- [ ] damage within its blow's spread of beu x tierK x JOB_MUL x .8 x her unit; hits / ticks as written; a capped AoE hits no more than `cap`
- [ ] mana = `manaFor(cost)` x .5 spent; the cooldown as the rules say (an attack 0 + its gate, a blessing x.8, the fixed ones as written)
- [ ] its effect is real (status on the foe, buff on her, shield / heal numbers, pull / push distance, dash distance)
- [ ] pose, VFX and SFX are its own (not another skill's), readable in the pixel look, in its element's colours; nothing left behind when cut
- [ ] the trainer sells it at `priceV4`, the server agrees (`learn_v4_skill`), the tree shows it ready / learnt, its icon is the sheet's
- [ ] no page error; draw calls during the cast within the budget (<= 100 a view in a fight), no per-frame allocation from it

## 9. The v4 look, Phase C (Roy 18.11): option 2, soft glowing light

Roy picked option 2 of the three looks (mock-up: branch `skilloptions`, `?skilllook=2`) for every v4 skill: "no more designs with
unclear squares". The shared toolkit is `js/skillsv4/glow.js` (re-exported by `vfx.js`). Hard rules: zero squares (no cubes, no
dithered fades, no square particles or runes, no blocky decals); look only (damage, hitboxes, timing, mana, cooldowns and
mechanics never change); no per-frame allocation; every new program sampled in `warm.js`.

### The switch
`skillkit.js` `SMOOTH.on` is set by `skillsv4/online.js` (online, v4 on). `?v4glow=0` keeps the look before it for one page (a
comparison). The campaign never sets it. While it is on, the same calls draw the new look:

| call | now draws |
|---|---|
| `slash(c, P, yaw, o)` | `glowArc`: a crescent that sweeps (head runs, tail follows), its middle at P; `kind` cut / cleave / flick sets span and thickness, `span`, `thick`, `ground`, `mirror`, `count`, `gap`, `step`, `alt`, `lead`, `motif`, `warm`, `delay`, `roll`, `size` keep their meaning |
| `thrust(c, P, yaw, o)` | `glowStreak` (count, fan, gap, width); `kind: 'lance'` adds a short `glowBeam` |
| `rays(c, P, o)` | `glowBurst` with ray streaks |
| `burn(c, pos, o)` | the smooth burn decal + `groundLight` |
| kit `telegraph` / `runeRing` / `shock` / `flash` / `groundMark` / `runes` | the same pieces with smooth textures (gradients, glow, LinearFilter) |
| kit `wall` (a v4 cast's) | `glowWall`; kit `impact` adds glow sparks and ground light |
| `vox` / `pv` / `pooled` / `voxel()` | rounded shapes of light per palette colour (`smoothGeometry`), smooth light (`pxSmooth`) |
| `lightProp` | the same shape, smooth light |
| a v4 blow's hit (fx2d `hit`) | `hitGlow`: a soft flare and a few sparks in the skill's colour |
| fx2d 2D layer | draws nothing for a v4 cast |

### Which helper for which skill
- **Cut, cleave, sweep, fan** (melee arcs): `glowArc(c, P, yaw, o)` (or `slash`). `o.r0: 0` for a fan from the hand, `o.hold` for a
  held ward or fan, `o.roll` for a diagonal cut, `o.dir: -1` for a backhand.
- **Thrust, arrow line, dash line**: `glowStreak(c, P, yaw, o)`; a long straight blast (a lance, a beam, a breath line):
  `glowBeam(c, a, b, o)` (`o.flat` lays it on the ground, `o.follow` keeps it on moving ends).
- **Ring wave, pulse, nova front**: `glowWall(c, P, o)` (a rising wall) or `glowRing(c, P, o)` (a flat ring of light).
- **Impact, explosion, a strong moment**: `glowBurst(c, P, o)` (`o.rays` for the gold ray burst of an ultimate).
- **Orb, charge, muzzle, projectile head**: `glowDot(c, P, o)` (`o.flare` for a four-ray flare); `glowSparks` for a trail of sparks.
- **Under every effect that should light the ground**: `groundLight(c, P, o)` (a soft decal; from tier mid a real lamp).
- **Dust, ash, steam**: `glowSmoke(c, P, o)` (light, lit, never black; only from tier high unless `o.force`).
- **Props** (an anvil, a shield, a spear): keep the mask and call `vox` / `pv` / `lightProp`: they come out as smooth shapes.
- **A light riding a moving thing** (an orbiting aegis, a falling ingot, a banner's flame): `mote(g, x, y, z, color, size, life,
  shape, e, vx, vy, vz, trail)` once a beat, `beat(st, dt, every)` in the piece's update (moved from b01; no draw, no allocation).
- Low-level: `emit(g, s)` (one particle; it shows the frame it is emitted and lives at least 1/30 s), `lamp(c, P, o)` (a pooled
  point light, at most 4 at once; their summed light is capped at 40 a frame, so an ultimate's wall, burst and ground lights never
  white out the ground).
- Defaults: at tier mid / high every helper is at the mock-up's column-2 intensity untuned (arc 28 sparks x tier and a lamp, beam
  1.2 m wide with 2.2 sparks a metre up to 40, burst 20 sparks, wall 18 sparks off its front, ring band .1 of its radius x1 / 1.15 /
  1.3 / 1.5 by tier so it reads from the far camera). Tune down, not up.

### Tiers (`tierOf(c)`, every helper takes `o.tier`)
| tier | skills | adds |
|---|---|---|
| low | manifest tier 1 | fewer sparks (x.7), soft ground decal only, no lamp, no smoke |
| mid | tier 2-3 | sparks x1, ground light + a lamp (x.6) |
| high | tier 4-5 | sparks x1.4, full lamp, light smoke, longer life (x1.15), bigger halo |
| ult | ultimates | sparks x2, strong lamp (x1.6), smoke, life x1.3, halo x1.3 |
Keep the tier's character: a tier-1 skill must not look like an ultimate. Add layers for weight, never more pieces of the same.

### Colours
Every helper takes one `o.color` (the skill's own) and makes its three tones (`ramp`): deep (rim), mid (itself), hot (heart,
toward warm white). Fire and physical lean gold (`warmOf`), cold stays blue-white, a violet stays violet (never pink). The white
belongs to the hottest point only (a flare's heart, a beam's core). Smoke is grey-brown and lit, never black.

### Draw budget (measured in an 8-foe crowd, `PERFORMANCE_RULES.md`)
Every particle-like piece (sparks, glows, flares, smoke, ground light and rings, streaks) goes into ONE shared instanced draw for the
whole game (`GLOWP`, a ring buffer of 3072, moved on the GPU; the CPU writes a few floats when it emits). `glowArc`, `glowBeam` and
`glowWall` are one draw each. Budgets: a normal skill at most 3 extra draws, an ultimate at most 6. The batch tests count kit
pieces (`userData.skillKit`); GLOWP is one more draw while anything glows (`name === 'glowp'`).

### The warrior in the soft glow (b01, b02 and ref.js's warrior skills, Phase C)
No voxel props and no `lightProp` left in the warrior's skills (the one model is Salmon Toss's fish, drawn smooth). What was a prop
is now light: an anvil a white-hot ingot falling with a streak (017), a phalanx or an iron bastion a held `glowArc` with its rim
raised that turns with her (011, 038), the aegises, the hoplite's ghost, the banner's flame, Olympus' aegis, the laurel, a brand,
spears hanging and flying, the March's host and road, Ares' towering glow and eyes a stream of soft glows (`b01.js mote`) into the
one shared particle draw (no draw of their own, no allocation: one scratch record, `beat()` paces it). Cuts are `glowArc`s from her
chest at the skill's own reach and arc (a chop is one rolled upright, `dir: -1`, sweeping down: 007, 034); spears and lances are
`glowBeam`s (026, 035, 039's spear of Ares), a rift or a hook a flat beam (032, 006). Kit pieces kept where they read smooth (rune
ring, crack / sigil / shield decals, the wall, telegraphs, afterimages, the core). Per-foe flashes are gone (the hit is `hitGlow`).
Draws (batch tests, kit pieces + GLOWP): normal <= 3, ultimates <= 6.

## 10. The warrior's and the archer's rework (Roy 25.11): 64 skills, online only

Roy's document "Warrior & Archer Skill Redesign" replaces the warrior's and the archer's v4 kits (40 each) by 32 each under the new
budget **8 / 8 / 8 / 6 / 2** a job tier (job levels 10 / 40 / 80 / 150 / 200, the last skill at 250). BETA ONLINE only: the campaign's
skills, tables and saves are not read or written by any of it. The rogue's and the wizards' kits are untouched (their documents follow).

### Where it lives
| file | what |
|---|---|
| `js/skillsv4/wa/war_data.js`, `arc_data.js` | THE table of each path: every number, every TBD (a comment: the provisional value and why) |
| `js/skillsv4/rework.js` | budget, spec id <-> SKL id, kept ids, fixed cooldowns, icon cells, `validateRework()`; `?skillswa=0` = the old kits on one page (testers) |
| `js/skillsv4/index.js` | swaps the two paths' manifest records for the 64 (`SKILLS_V4`), keeps the 65 old ones as `RETIRED_V4` |
| `js/skillsv4/skills/wa_war.js`, `wa_arc.js` | what each skill does and how it looks (the v4 entry format, section 8) |
| `js/skillsv4/wa/prims.js` | effects that outlive a cast (`persist`: one list, one updater, a fixed gameplay clock), the effective arrow range, lanes, shoves |
| `js/skillsv4/wa/runtime.js` | the five passives, the EXP boons, the Bastion's gifts, blocks by chance, the server's state (`g.sv4wa`) |
| `js/skillsv4/wa/icons_data.js`, `sheet_wa.js`, `tools/skills_wa_atlas.mjs` | the icon manifest and the second icon sheet built from it |
| `server/supabase/migrations/20270101100000_skills_war_arc.sql` | the server's side (below) |
| `tests/skills_wa_data.mjs`, `skills_wa.mjs` + `skills_wa_cases.mjs`, `skills_wa_sql.mjs` | the table; each of the 64 really cast; the SQL on a local Postgres |

### Mapping (the lossless rule)
A new skill that is the SAME idea as an old one keeps that old SKL id: a character who owns it keeps it, in its place on the bar,
at no cost (15 ids). Every other old warrior / archer id (65) is RETIRED: never cast or sold again, never given to another skill,
and **paid back in full** (the fee that was paid; a skill converted from before v4: its v4 price by the same rule the first v4
refund used) once per character and skill by `skills_v4_sync` (idempotent: `skill_v4_refund`'s primary key). New skills are
SKL-193 ... SKL-241 and are bought at the trainers like every v4 skill (job 1 by `JOB1_PRICE`, later by `feePrice`); a passive
costs like a skill of its level. Unlock levels are binding when a skill is LEARNT (the trainer and `learn_v4_skill` refuse below
them); a kept skill whose level rose (e.g. Sixfold Aegis 55 -> 120) stays with a character who already owns it.

| Spec | Skill | Lv | Id | Was | Icon (action, base cell) |
|---|---|---|---|---|---|
| WAR-01-01 | Bronze Thrust | 10 | SKL-001 | kept: Bronze Cut (L10) | adapt 1 |
| WAR-01-02 | Iron Verdict | 10 | SKL-193 | new | adapt 24 |
| WAR-01-03 | Titan's Vitality (passive) | 13 | SKL-194 | new | new 22 |
| WAR-01-04 | Crescent Slash | 17 | SKL-004 | kept: Copper Arc (L13) | reuse 4 |
| WAR-01-05 | Enduring Blood (passive) | 23 | SKL-195 | new | new 3 |
| WAR-01-06 | Bronze Aegis | 27 | SKL-005 | kept: Bastion Skin (L31) | reuse 5 |
| WAR-01-07 | Earthscar | 33 | SKL-196 | new | adapt 21 |
| WAR-01-08 | Recoil Strike | 38 | SKL-197 | new | adapt 6 |
| WAR-02-01 | Phalanx Pierce | 40 | SKL-198 | new | adapt 26 |
| WAR-02-02 | Twin Verdict | 46 | SKL-199 | new | reuse 7 |
| WAR-02-03 | Battle Fervor | 50 | SKL-200 | new | reuse 8 |
| WAR-02-04 | Lion's Leap | 50 | SKL-009 | kept: Phalanx Rush (L40) | adapt 9 |
| WAR-02-05 | Cyclone of Steel | 55 | SKL-012 | kept: Bronze Cyclone (L72) | reuse 12 |
| WAR-02-06 | Titan's Guard (passive) | 60 | SKL-201 | new | adapt 10 |
| WAR-02-07 | Fortune's Pull | 70 | SKL-202 | new | new 16 |
| WAR-02-08 | Wrath of the Faultline (ultimate) | 79 | SKL-203 | new | adapt 27 |
| WAR-03-01 | Fourfold Assault | 80 | SKL-204 | new | adapt 15 |
| WAR-03-02 | Maelstrom Cleave | 85 | SKL-205 | new | adapt 12 |
| WAR-03-03 | Phalanx Oath | 90 | SKL-021 | kept: Banner of Ash (L131) | adapt 13 |
| WAR-03-04 | Colossus Sundering | 90 | SKL-022 | kept: Hammerfall (L141) | adapt 32 |
| WAR-03-05 | Sanctuary of Steel | 100 | SKL-206 | new | adapt 25 |
| WAR-03-06 | Sixfold Aegis | 120 | SKL-018 | kept: Aegis Orbit (L107) | adapt 18 |
| WAR-03-07 | Black Rift | 140 | SKL-207 | new | new 24 |
| WAR-03-08 | Brothers of the Phalanx (ultimate) | 148 | SKL-208 | new | adapt 19 |
| WAR-04-01 | Bastion of Heroes | 150 | SKL-025 | kept: Olympian Bulwark (L156) | adapt 14 |
| WAR-04-02 | Hexblade Onslaught | 155 | SKL-209 | new | adapt 20 |
| WAR-04-03 | Girdle of Embers | 165 | SKL-210 | new | adapt 36 |
| WAR-04-04 | Crimson Wound | 175 | SKL-028 | kept: Ares' Brand (L180) | adapt 30 |
| WAR-04-05 | Spiral Cataclysm | 185 | SKL-214 | new | adapt 66 |
| WAR-04-06 | Dominion of Flying Blades (ultimate) | 190 | SKL-211 | new | adapt 37 |
| WAR-05-01 | Draconic Ascension | 200 | SKL-212 | new | new 79 |
| WAR-05-02 | Eclipse Dragon | 250 | SKL-213 | new | new 70 |
| ARC-01-01 | Piercing Precision | 10 | SKL-215 | new | adapt 71 |
| ARC-01-02 | Linebreaker Arrow | 10 | SKL-216 | new | adapt 59 |
| ARC-01-03 | Hunter's Focus | 13 | SKL-045 | kept: Hunter's Eye (L22) | reuse 50 |
| ARC-01-04 | Ricochet Arrow | 17 | SKL-217 | new | adapt 52 |
| ARC-01-05 | Farshot Mastery (passive) | 23 | SKL-218 | new | adapt 69 |
| ARC-01-06 | Bow Rebuff | 27 | SKL-219 | new | new 55 |
| ARC-01-07 | Triple Draw | 33 | SKL-220 | new | adapt 57 |
| ARC-01-08 | Golden Quarry (passive) | 38 | SKL-221 | new | new 75 |
| ARC-02-01 | Trident Volley | 40 | SKL-222 | new | new 40 |
| ARC-02-02 | Sixfold Ricochet | 46 | SKL-052 | kept: Ricochet Shaft (L44) | adapt 52 |
| ARC-02-03 | Windstep | 50 | SKL-048 | kept: Windstep (L40) | reuse 48 |
| ARC-02-04 | Reversal Shot | 50 | SKL-223 | new | adapt 49 |
| ARC-02-05 | Frostfall Arrow | 55 | SKL-224 | new | adapt 51 |
| ARC-02-06 | Hunter's Rain | 60 | SKL-051 | kept: Falling Arrows (L65) | adapt 53 |
| ARC-02-07 | Ember Quiver | 70 | SKL-225 | new | adapt 65 |
| ARC-02-08 | Eagle of the Tempest (ultimate) | 79 | SKL-226 | new | adapt 47 |
| ARC-03-01 | The Little Gatherers | 80 | SKL-227 | new | new 60 |
| ARC-03-02 | Deca Volley | 85 | SKL-061 | kept: Quiver Storm (L107) | reuse 61 |
| ARC-03-03 | Trailblazer's Boon | 90 | SKL-228 | new | adapt 58 |
| ARC-03-04 | Veil of Misdirection | 90 | SKL-229 | new | adapt 44 |
| ARC-03-05 | Aetos Companion | 100 | SKL-230 | new | adapt 47 |
| ARC-03-06 | Aetos the Gatherer | 120 | SKL-231 | new | adapt 47 |
| ARC-03-07 | Twenty Winds | 140 | SKL-232 | new | adapt 75 |
| ARC-03-08 | Triad of the Elements (ultimate) | 148 | SKL-233 | new | new 63 |
| ARC-04-01 | Grove of Artemis | 150 | SKL-234 | new | adapt 60 |
| ARC-04-02 | Twelvefold Judgment | 155 | SKL-235 | new | adapt 72 |
| ARC-04-03 | Path of the Golden Hunt | 165 | SKL-236 | new | adapt 77 |
| ARC-04-04 | Three Tempests | 175 | SKL-237 | new | new 48 |
| ARC-04-05 | Threads of the Hunt | 185 | SKL-238 | new | adapt 64 |
| ARC-04-06 | Artemis' Wrath (ultimate) | 190 | SKL-239 | new | adapt 55 |
| ARC-05-01 | Voidstring | 200 | SKL-240 | new | adapt 70 |
| ARC-05-02 | Heaven's Thunderfall | 250 | SKL-241 | new | new 69 |

Retired (65; never cast or sold again, their ids never reused): 002 Shield Knell, 003 War Breath, 006 Groundhook, 007 Twin Tempo, 008 Battle Rhythm, 010 Aegis Crack, 011 Hold the Line, 013 War Drum, 014 Threefold Cleave, 015 Guardian's Debt, 016 Spartan Eclipse, 017 Anvil Verdict, 019 Hoplite Echo, 020 Bronze Tribunal, 023 Vital Forge, 024 Colossus Heart, 026 Judgment Spear, 027 Earth Crown, 029 Unbroken Oath, 030 Crater Maker, 031 March of the Hundred, 032 Worldsplitter, 033 Godblood Armor, 034 Titan's Sentence, 035 Spear of Dawn, 036 Bloodless Victory, 037 Crimson Constellation, 038 Final Bastion, 039 Ares Unchained, 040 Split Fletching, 041 Briar Tip, 042 Steady Hand, 043 Fox Mark, 044 Barbed Line, 046 Oak Trap, 047 Falcon Shot, 049 Lunar Pin, 050 Hawk Focus, 053 Rain Needle, 054 Crescent Shot, 055 Moonfall Barrage, 056 Viper Arrow, 057 Thorn Constellation, 058 Eagle Oath, 059 Sunbeam Bolt, 060 Bloom Trap, 062 Warden's Seal, 063 Arcadian Judgment, 064 Constellation Lock, 065 Celestial Quiver, 066 Nebula Snare, 067 Orion's Eye, 068 Orbiting Bolts, 069 Fatepiercer, 070 Eclipse Field, 071 Orion's Hunt, 072 Sunlance Arrow, 073 Thousand Suns, 074 Apollo's Sight, 075 Daybreak Trap, 076 Dawnfall, 077 Mythic Precision, 078 Sunspot Brand, 079 Apollo's Last Sunrise, 192 Chthonic Crocodile.

### Rules worth knowing
- **Ticks are game time.** A field, a summon or a ring runs on `prims.js persist` + `every` (or the cast's own scheduled events):
  the same count at any frame rate, never per frame, never per particle. The tier tick caps of 19.11 (`ticks.js TICK_CAP`) do not
  bind these skills (`tickCapOf` null): their counts are Roy's own.
- **Guaranteed criticals**: `h.crit` in a hit row -> `critAdd: SURE_CRIT` (skillstd.js); a budget counts such a blow x1.75.
- **Range**: an archer entry's `range` is a share of the base 18 m; the cast scales its own copy by the effective arrow range
  (`W.reach` with Farshot Mastery). The summons' seek radius and the gatherers' radius read the same number.
- **Passives** are records with `passive: true` (tab PASSIVE): registered and sold, never cast (`skills.js`), never on the bar
  (`online.js guardBar`, `kit.js cleanKit`). What they do is `wa/runtime.js` and stops the moment the skill is not hers.
  "Per level gained after learning" reads the level the SERVER recorded at the purchase (`skill_wa_learnt`).
- **Cooldowns**: `cdFixed` rows read exactly (not the 05.11 attack / blessing rule); Grove of Artemis is 40 s from the cast = 20 s
  from its end, and 20 s from the moment it is cut short. The dragon forms shorten her OTHER skills' cooldowns while they hold.
- **One at a time**: one damage blessing (`group: 'offense'`: Battle Fervor over Phalanx Oath), one EXP boon (the stronger stays:
  10% never adds to 5%), one dragon form (the second is refused, nothing spent), one of each summon / ring (a recast replaces it).
- **Bosses**: never executed (Black Rift), never moved (pulls, pushes, slips, the bubble's rim), never turned (Reversal Shot);
  blinded and snared where Roy says "bosses too" (Veil of Misdirection: full; Threads of the Hunt: a 25% slow, never a root).
- **Server**: learn rules, prices, refunds, the level a passive was learnt at and the dragon colours (rolled once by
  `skills_wa_form`, never by the page) are the server's. Combat itself (blows, EXP, coins) is reported by the client under the
  server's existing budgets, as for every other skill: this rework does not change that architecture.
- **Looks**: every effect is the shared particle draw (no draw of its own) except: ground decals (`groundMark`, one draw each, at
  most 3 a skill), `glowArc` / `glowBeam` (one each), and three pooled sprites (2 hoplites, 2 dwarves, 1 eagle: one draw each).
  The dragon forms are an aura of light on her own model (wings, crown, embers), not a model swap: Roy's eye decides if a real
  dragon model is wanted. Icons: 15 reused, the rest composed from the game's own sheet by the tool (`icons_data.js`: 'adapt' /
  'new'); every composed icon waits for Roy's eye.

### Server (run BEFORE publishing the build)
`server/supabase/migrations/20270101100000_skills_war_arc.sql` (generated: `node tools/skills_wa_sql.mjs`, `--check`; in
`setup.sql`). One file, re-runnable, after every earlier migration:
- `private.skill_v4_source`: the 64 rows in, the 65 retired rows out (`private.skill_wa_retired` keeps their ids and prices).
- `private.skill_v4_legacy` / `skill_v4_orphan`: 36 pre-v4 ids whose successor is retired become orphans (paid back, not converted).
- `public.skills_v4_sync`: a refund is owed once a SKILL (`skill_v4_refund`'s key), so a character converted before today is paid
  for what was retired today and for nothing twice.
- `public.learn_v4_skill`: the same rules; it also writes `private.skill_wa_learnt` (her level at the purchase) and answers
  `learnt_level`.
- `public.skills_wa_state(p_id, p_rev)` -> `{learnt_at, forms}`; `public.skills_wa_form(p_id, p_rev, p_form, p_done)` rolls the
  dragon colour once (`private.skill_wa_form`), `revealed` only after the page reports the reveal's end.
An older page on the new SQL keeps working (it asks for nothing new); the new page on the OLD SQL would offer skills the server
refuses (`SKILL_NOT_SOLD`): hence SQL first. The page's stand-in for the dev start is in `online.js` and `wa/runtime.js` (`DEV_RPC`).
`tools/skillsv4_sql.mjs` (batch 0) still writes the state before this rework (`tools/skillsv4_pre_wa.mjs`).

### Tests
- `tests/skills_wa_data.mjs` (node): the two tables against Roy's numbers (counts, levels, hits, ticks, caps, durations, cooldowns).
- `tests/skills_wa.mjs` (browser, the dev start): UI (8/8/8/6/2, registered, icon, text, passives never on the bar or cast),
  locks (each refused one level under), every skill learnt through the trainer's rule and cast once on pinned foes
  (`tests/skills_wa_cases.mjs`: blows, ticks, target caps, guaranteed criticals, cooldown, the effect itself), the passives.
  `SHOTS=dir NODRAW=0` also saves a picture and counts the draws a cast adds.
- `tests/skills_wa_sql.mjs` (local Postgres): the migration on top of a database with characters from before it.
- The old batch tests (`skillsv4_b01..b10`, `_wiring`, `_net`, `_ticks`, `_sql`, `skills190_data`) describe the kits before the
  rework and run with `?skillswa=0` / `tools/skillsv4_pre_wa.mjs`.

### Open (Roy's call)
- Every `TBD` in `wa/war_data.js` / `wa/arc_data.js` (reaches, radii, BEU, the cooldowns Roy's document leaves open).
- The damage cap's data (`capdata.js`, `curvedata.js`: Roy 21.11) was NOT regenerated: `tools/skill_pct.mjs --write` retunes every
  profession together and would move the rogue's and the wizard's numbers (up to -31% at some levels). With the old data the new
  kits sit inside the cap except the archer's regular skill at level 77 (89.7% for a 90-96% target); `--check` reports "stale".
- The rogue (8 / 8 / 8 / 8 / 8) and the wizard (8 shared, then 8 / 8 / 8 / 8 a calling) keep their kits until their documents
  arrive: against the new budget they hold 2 skills too many in job 4 and 6 too many in job 5 a path. (26.11: the rogue's arrived,
  section 11; 27.11: the wizard's arrived, section 12.)

## 11. The rogue's rework (Roy 26.11, "Rogue Skills"): 32 skills, online only

Roy's document replaces the rogue's v4 kit (40) by 32 skills under section 10's budget **8 / 8 / 8 / 6 / 2** (job levels 10 / 40 /
80 / 150 / 200, the last at 250), built exactly the warrior's and the archer's way. BETA ONLINE only; the campaign, the warrior's,
the archer's and the wizard's kits are untouched. `?skillsrog=0` turns it off alone (`?skillswa=0` turns off all three).

### Where it lives
| file | what |
|---|---|
| `js/skillsv4/rog/rog_data.js` | THE table: every number; `TBD` = a value the document leaves open (provisional, why); `PROPOSED` = the document's own proposed reading, pending Roy |
| `js/skillsv4/rework_rog.js` | spec id <-> SKL id, kept ids, fixed cooldowns, icon cells, `validateRog()` |
| `js/skillsv4/index.js` | swaps the rogue's 40 manifest records for the 32 (`SKILLS_V4`), keeps the 37 old ones as `RETIRED_ROG` |
| `js/skillsv4/skills/rog.js` | what each skill does and how it looks (Shadow Leap is `b05.js`'s Shade Slip as it is) |
| `js/skillsv4/rog/runtime.js` | `g.sv4rog`: the passives, her blows' multipliers (one wrapper on `g.items`), her guard (`g.jobs.evade`), Cheat Death, Chronos Cut, Unseen Step, the Inferno's jumps, the stand-in RPCs |
| `js/skillsv4/rog/sfx.js`, `rog/icons_data.js`, `sheet_rog.js`, `tools/skills_rog_atlas.mjs` | the synthesised sounds; the icon manifest and the third icon sheet built from the game's own sheet |
| `server/supabase/migrations/20270102100000_skills_rogue.sql`, `tools/skills_rog_sql.mjs` | the server's side (below), generated |
| `tests/skills_rog_data.mjs`, `skills_rog.mjs` + `skills_rog_cases.mjs`, `skills_rog_sql.mjs` | the table; each of the 32 really cast online; the SQL on a local Postgres |

### Mapping
Same rule as section 10: 3 ids kept (same idea: hers at no cost, same place on the bar), 37 retired and paid back in full once by
`skills_v4_sync` (22 pre-v4 ids whose successor is retired become orphans), 29 new ids SKL-242 ... SKL-270 bought at the trainers.

| Spec | Skill | Lv | Id | Was | Icon (action, base cell) |
|---|---|---|---|---|---|
| ROG-01-01 | Twin Cut | 10 | SKL-081 | kept: Twin Prick (L13) | adapt 89 |
| ROG-01-02 | Venom Flask | 10 | SKL-242 | new | new 82 |
| ROG-01-03 | Blood Siphon | 13 | SKL-243 | new | adapt 81 |
| ROG-01-04 | Haste | 17 | SKL-083 | kept: Shadow Haste (L22) | new 88 |
| ROG-01-05 | Feint of Nyx | 23 | SKL-244 | new | adapt 81 |
| ROG-01-06 | Mark of the Quarry | 27 | SKL-245 | new | new 87 |
| ROG-01-07 | Fleet Footed (passive) | 33 | SKL-246 | new | new 88 |
| ROG-01-08 | Azure Breath | 38 | SKL-247 | new | adapt 82 |
| ROG-02-01 | Veil of Smoke | 40 | SKL-248 | new | reuse 90 |
| ROG-02-02 | Triple Sever | 46 | SKL-249 | new | adapt 89 |
| ROG-02-03 | Viper Edge | 50 | SKL-250 | new | adapt 81 |
| ROG-02-04 | Shadow Leap | 50 | SKL-088 | kept: Shade Slip (L40; its run, as it is) | reuse 88 |
| ROG-02-05 | Unseen Step | 55 | SKL-251 | new | adapt 85 |
| ROG-02-06 | Fortune Thief (passive) | 60 | SKL-252 | new | new 111 |
| ROG-02-07 | Returning Fang | 70 | SKL-253 | new | adapt 80 |
| ROG-02-08 | Eightfold Phantom (ultimate) | 79 | SKL-254 | new | new 117 |
| ROG-03-01 | Fivefold Rend | 80 | SKL-255 | new | adapt 96 |
| ROG-03-02 | Haste of the Hunt | 85 | SKL-256 | new | new 106 |
| ROG-03-03 | Grave Pilferer (passive) | 90 | SKL-257 | new | new 98 |
| ROG-03-04 | Flank Sigil | 90 | SKL-258 | new | new 87 |
| ROG-03-05 | Shadow Echo | 100 | SKL-259 | new | adapt 100 |
| ROG-03-06 | Flash Sever | 120 | SKL-260 | new | new 117 |
| ROG-03-07 | Amethyst Inferno | 140 | SKL-261 | new | adapt 117 |
| ROG-03-08 | Seven Shades (ultimate) | 148 | SKL-262 | new | adapt 103 |
| ROG-04-01 | Chronos Cut | 150 | SKL-263 | new | new 110 |
| ROG-04-02 | Thread Seeker (passive) | 155 | SKL-264 | new | new 81 |
| ROG-04-03 | Behind the Veil | 165 | SKL-265 | new | adapt 109 |
| ROG-04-04 | Thirty Knives | 175 | SKL-266 | new | adapt 108 |
| ROG-04-05 | Dagger Cyclone | 185 | SKL-267 | new | new 117 |
| ROG-04-06 | Black Dome (ultimate) | 190 | SKL-268 | new | adapt 117 |
| ROG-05-01 | Cheat Death (passive) | 200 | SKL-269 | new | adapt 98 |
| ROG-05-02 | Inferno of the Void (ultimate) | 250 | SKL-270 | new | new 117 |

Retired (37): 080 Backcut, 082 Venom Kiss, 084 Needle Fan, 085 Silent Edge, 086 Bleeding Thread, 087 Dagger Rain, 089 Razor Waltz, 090 Assassin's Focus, 091 Ebon Fan, 092 Sable Trap, 093 Crosscut, 094 Marked for Night, 095 Twilight Execution, 096 Sevenfold Cut, 097 Mirror Knives, 098 Blade Fever, 099 Serrated Halo, 100 Nightglass, 101 Raven Daggers, 102 Soul Nick, 103 Dance of Twelve Blades, 104 Styx Sever, 105 Grave Spiral, 106 Hollow Point, 107 Wraith Guard, 108 Obsidian Rain, 109 Styx Passage, 110 Nightfall Oath, 111 Ferryman's Crossing, 112 Night Sovereign, 113 Void Thousand Cuts, 114 Nyx's Mantle, 115 Ghostblade Choir, 116 Phantom Pursuit, 117 Dagger Eclipse, 118 Last Shadow, 119 Nyx's Endless Night.

### Rules worth knowing
- **Her damage multipliers** (`runtime.js` on `g.items.pre`): the strongest of Black Dome x2.5 / Cheat Death x2 / Inferno of the
  Void x2 (never multiplied together), then Mark of the Quarry x1.3 on the marked foe, then Flank Sigil's x1.25 on a critical from
  the arrow's side, and Behind the Veil's critical sized x2 instead of x1.75. Blows dealt by the skills' own pulses, the shades
  and the echo take none of them (`R.quiet`).
- **Shadow Echo** repeats each of her blows that LANDS at 60%, .12 s later (a 5-hit skill = 10 hits); never a damage over time,
  a field's tick, a shade's or an Inferno pulse, never itself. **Seven Shades** do not stack with it: their blows are not echoed.
  Seven shades x .3 BEU every 1 s = 2.1 BEU a second at the nearest foe within 10 m of her (Brothers of the Phalanx: 1.2).
- **Her guard** (`g.jobs.evade`, never a scripted, ground or ticking hit): Veil of Smoke (no monster blow, 10 s), Black Dome (one
  blow in ten lands while she stands in it), Feint of Nyx (the feinted monster's next blow misses, 8 s).
- **Cooldowns**: `cdFixed` rows read exactly; the three blessings with a written `cd` (Haste 30, Viper Edge 50, Haste of the Hunt
  60) read the blessing rule x.8 (24 / 40 / 48 s). Chronos Cut halves a cooldown that STARTS while it holds; never its own, Black
  Dome's or Inferno of the Void's.
- **Cheat Death**: the death is undone at once (after the Phoenix and an ally's save), 30% HP, x2 damage 15 s. The hour is the
  SERVER's (`skills_rog_cheat`, server clock): the page rises at once and asks; refused (`CHEAT_COOLDOWN`: another tab, another
  device) she falls after all.
- **Inferno of the Void**: the arena stands where it is cast (16 m), 8 pulses of 2.5 BEU on every monster in it (no cap), the
  first 2 s after the cast then every 2.5 s; her walking is replaced by jumps behind the nearest monster in the step's direction
  (12 m, a sector of +-54 degrees, a landing she can stand on and see); no monster that way, she stays. The ground change is two
  decals (a look; the terrain is untouched). Cooldown 600 s from the cast.
- **Unseen Step**: a look for the other players: her page sends `v` in its position message while it holds and the others'
  `avatars.js` hides her figure; she sees herself at 70%. Monsters still see her (the document does not say otherwise).
- **Fleet Footed**: +0.1 percentage point of movement speed a level gained after it was learnt (the server's `skill_wa_learnt`).
- **Thread Seeker**: the server's Fate Thread roll (`ff_kills`, `ff_claim_row`) divides its draw by 1.25 for a rogue who owns
  it: every tier's chance x1.25. Nothing on the page.
- **Looks**: everything is the shared particle draw except: ground decals (`groundMark`, one draw each: Venom Flask 1, Black Dome
  1, Inferno 2), `glowArc` / `glowBeam` (one each) and Seven Shades' ONE instanced model (seven billboarded shadows, one draw).
  Black Dome is a dark sigil on the ground with a ring of light at its rim, not a 3D dome. Every composed icon waits for Roy's eye.

### Server (run BEFORE publishing the build, after section 10's file)
`server/supabase/migrations/20270102100000_skills_rogue.sql` (generated: `node tools/skills_rog_sql.mjs`, `--check`; in `setup.sql`):
- `private.skill_v4_source`: the 32 in, the 37 retired out (`private.skill_rog_retired`: ids and prices); 22 more orphans.
- `public.skills_v4_sync` (section 10's, carried): the rogue's retired skills are paid back the same way, once a skill.
- `private.skill_rog_cheat`, `public.skills_rog_state(p_id, p_rev)` -> `{cheat_ready_in}`, `public.skills_rog_cheat(p_id, p_rev)`
  -> `{ready_in}` or `CHEAT_COOLDOWN` / `NOT_LEARNT` (her own character, a rogue now, the skill hers).
- `private.skill_rog_thread_k(char)`; `public.ff_kills`, `private.ff_claim_row` (`20261229100000_fateforge_sources.sql`'s text,
  carried, with only the roll divided by it).

### Tests
- `tests/skills_rog_data.mjs` (node): the table against Roy's document (order, levels, names, counts, passives, criticals, ids).
- `tests/skills_rog.mjs` (browser, the dev start): UI, locks, every skill learnt at the trainer's rule and cast once on pinned foes
  (`skills_rog_cases.mjs`), the five passives (Cheat Death with the stand-in's hour and its refusal). `SHOTS=dir` also saves a
  picture and counts the draws a cast adds.
- `tests/skills_rog_sql.mjs` (local Postgres): the migration on top of a database with characters from before it.

### Open (Roy's call)
- Every `TBD` and `PROPOSED` in `rog/rog_data.js` (listed in `Documentation/CHANGE_LEDGER.md`, 26.11 rogue entry).
- The damage cap's data (`capdata.js`, `curvedata.js`) was not regenerated, as in section 10.

## 12. The wizard's rework (Roy 27.11, "Wizard Skills"): 56 skills, online only

Roy's document replaces the wizard's v4 kit (72: 8 shared, then 32 a calling) by 56 skills: **8 shared in job 1, then 8 / 8 / 6 / 2
a calling** (damage = the job hall's Hecate, support = Asclepius: the choice she already makes at level 40, `g.jobs.path`), built
exactly the warrior's, the archer's and the rogue's way. BETA ONLINE only; the campaign and the other professions' kits are
untouched. `?skillswiz=0` turns it off alone (`?skillswa=0` turns off all four).

### Where it lives
| file | what |
|---|---|
| `js/skillsv4/wiz/wiz_data.js` | THE table: every number; `TBD` = a value the document leaves open (provisional, why); `PROPOSED` = the document's own proposed reading, pending Roy |
| `js/skillsv4/rework_wiz.js` | spec id <-> SKL id, the calling (`path`), kept ids, fixed cooldowns, icon cells, the normal-attack chain (`WIZ_BASIC`), `validateWiz()` |
| `js/skillsv4/index.js` | swaps the wizard's 72 manifest records for the 56 (`SKILLS_V4`, each with its calling), keeps the 69 old ones as `RETIRED_WIZ` |
| `js/skillsv4/skills/wiz.js` | what each skill does and how it looks (Emberbolt is `b07.js`'s, as it is) |
| `js/skillsv4/wiz/runtime.js` | `g.sv4wiz`: her normal attack's spell (`g.playerHit` with a wand or a staff), the passives, the empowering charge, Critical Reprise, her guard (`hurtMods`: the mana shields, Stone Sanctuary, Burden of Atlas), the companions (owl, phoenix, dragon, guardian, twins, the merged being), zones, gates, the party's blessings, the long waits, the stand-in RPCs |
| `js/skillsv4/wiz/sfx.js`, `wiz/icons_data.js`, `sheet_wiz.js`, `tools/skills_wiz_atlas.mjs` | the synthesised sounds; the icon manifest and the fourth icon sheet built from the game's own sheet |
| `server/supabase/migrations/20270103100000_skills_wizard.sql`, `tools/skills_wiz_sql.mjs` | the server's side (below), generated |
| `tests/skills_wiz_data.mjs`, `skills_wiz.mjs` + `skills_wiz_cases.mjs`, `skills_wiz_sql.mjs` | the table; each of the 56 really cast online on its calling; the SQL on a local Postgres |

### Mapping
Same rule as sections 10 and 11: 3 ids kept (Emberbolt, Arcane Transit, Luminous Transit: the same idea, hers at no cost), 69
retired and paid back in full once by `skills_v4_sync` (45 pre-v4 ids whose successor is retired become orphans), 53 new ids
SKL-271 ... SKL-323 bought at the trainers. Icons: 17 reused as they are, the rest adapted or drawn new over a softened old cell
(`wiz/icons_data.js`), every composed one waiting for Roy's eye.

| Spec | Skill | Lv | Id | | Icon (action, base cell) |
|---|---|---|---|---|---|
| WIZ-S-01-01 | Emberbolt | 10 | SKL-120 | kept | reuse 120 |
| WIZ-S-01-02 | Triad of Light | 10 | SKL-271 | new | new 182 |
| WIZ-S-01-03 | Well of Aether (passive) | 13 | SKL-272 | new | adapt 144 |
| WIZ-S-01-04 | Owl of Delphi | 17 | SKL-273 | new | new 54 |
| WIZ-S-01-05 | Arc Ripple | 23 | SKL-274 | new | reuse 173 |
| WIZ-S-01-06 | Hourglass of Stillness | 27 | SKL-275 | new | reuse 150 |
| WIZ-S-01-07 | Aether Shield | 33 | SKL-276 | new | reuse 121 |
| WIZ-S-01-08 | Spell Ascendant | 38 | SKL-277 | new | reuse 145 |
| WIZ-D-02-01 | Solar Lance | 40 | SKL-278 | new | new 135 |
| WIZ-D-02-02 | Forked Thunder | 46 | SKL-279 | new | reuse 143 |
| WIZ-D-02-03 | Conclave Ascendant | 50 | SKL-280 | new | reuse 163 |
| WIZ-D-02-04 | Arcane Transit | 50 | SKL-128 | kept | reuse 128 |
| WIZ-D-02-05 | Astral Shower | 55 | SKL-281 | new | adapt 156 |
| WIZ-D-02-06 | Beyond the Elements (passive) | 60 | SKL-282 | new | reuse 157 |
| WIZ-D-02-07 | Critical Reprise (passive) | 70 | SKL-283 | new | adapt 136 |
| WIZ-D-02-08 | Rain of Helios (ultimate) | 79 | SKL-284 | new | new 135 |
| WIZ-D-03-01 | Astral Precision (passive) | 80 | SKL-285 | new | reuse 122 |
| WIZ-D-03-02 | Chains of Tartarus | 85 | SKL-286 | new | reuse 130 |
| WIZ-D-03-03 | Oceanic Ring | 90 | SKL-287 | new | adapt 149 |
| WIZ-D-03-04 | Line of Exile | 90 | SKL-288 | new | adapt 167 |
| WIZ-D-03-05 | Phoenix of the Sun | 100 | SKL-289 | new | adapt 186 |
| WIZ-D-03-06 | Triple Sunfire | 120 | SKL-290 | new | adapt 129 |
| WIZ-D-03-07 | Living Embers (passive) | 140 | SKL-291 | new | reuse 159 |
| WIZ-D-03-08 | Phoenix Apotheosis (ultimate) | 148 | SKL-292 | new | adapt 186 |
| WIZ-D-04-01 | Twin Prey (passive) | 150 | SKL-293 | new | adapt 186 |
| WIZ-D-04-02 | Stone Sanctuary | 155 | SKL-294 | new | adapt 183 |
| WIZ-D-04-03 | Calligraphy of Ruin | 165 | SKL-295 | new | new 66 |
| WIZ-D-04-04 | Brushstroke Barrage | 175 | SKL-296 | new | adapt 4 |
| WIZ-D-04-05 | Gorgon's Verdict | 185 | SKL-297 | new | adapt 91 |
| WIZ-D-04-06 | Canvas of Oblivion (ultimate) | 190 | SKL-298 | new | new 117 |
| WIZ-D-05-01 | Drakon of the Four | 200 | SKL-299 | new | new 75 |
| WIZ-D-05-02 | Eclipse Drakon | 250 | SKL-300 | new | new 70 |
| WIZ-H-02-01 | Mercy of Hestia | 40 | SKL-301 | new | adapt 164 |
| WIZ-H-02-02 | Pilgrim's Ray | 46 | SKL-302 | new | adapt 178 |
| WIZ-H-02-03 | Lucent Bolt | 50 | SKL-303 | new | new 184 |
| WIZ-H-02-04 | Luminous Transit | 50 | SKL-160 | kept | reuse 160 |
| WIZ-H-02-05 | Roots of Gaia | 55 | SKL-304 | new | new 162 |
| WIZ-H-02-06 | Aegis of the Fellowship | 60 | SKL-305 | new | reuse 174 |
| WIZ-H-02-07 | Aether Economy | 70 | SKL-306 | new | adapt 125 |
| WIZ-H-02-08 | Circle of Mercy (ultimate) | 79 | SKL-307 | new | adapt 181 |
| WIZ-H-03-01 | Apollo's Lightbow | 80 | SKL-308 | new | new 182 |
| WIZ-H-03-02 | Tree of Renewal | 85 | SKL-309 | new | reuse 190 |
| WIZ-H-03-03 | Waygate of Hermes | 90 | SKL-310 | new | adapt 147 |
| WIZ-H-03-04 | Aether Transposition | 90 | SKL-311 | new | adapt 165 |
| WIZ-H-03-05 | Burden of Atlas | 100 | SKL-312 | new | adapt 176 |
| WIZ-H-03-06 | Guardian of the Grove | 120 | SKL-313 | new | new 60 |
| WIZ-H-03-07 | Verdant Swiftness | 140 | SKL-314 | new | adapt 162 |
| WIZ-H-03-08 | Worldtree of Mercy (ultimate) | 148 | SKL-315 | new | adapt 190 |
| WIZ-H-04-01 | Breath of Aeolus | 150 | SKL-316 | new | adapt 142 |
| WIZ-H-04-02 | Blessing of the Muses | 155 | SKL-317 | new | reuse 189 |
| WIZ-H-04-03 | Celestial Descent | 165 | SKL-318 | new | adapt 177 |
| WIZ-H-04-04 | Endless Aether (passive) | 175 | SKL-319 | new | adapt 148 |
| WIZ-H-04-05 | Absolution | 185 | SKL-320 | new | reuse 191 |
| WIZ-H-04-06 | Wings of Salvation (ultimate) | 190 | SKL-321 | new | new 184 |
| WIZ-H-05-01 | Twins of the Eclipse (passive) | 200 | SKL-322 | new | new 70 |
| WIZ-H-05-02 | Eclipse Incarnate | 250 | SKL-323 | new | new 117 |

Retired (69): 121 Mana Veil, 122 Runic Circle, 123 Icy Shard, 124 Cinder Mark, 125 Spell Focus, 126 Mana Bloom, 127 Novice Convergence, 129 Heat Engine, 130 Ash Prison, 131 Inferno Ribbon, 132 Scorch Field, 133 Ember Shield, 134 Furnace Pulse, 135 Prometheus' Wrath, 136 Volt Spear, 137 Static Crown, 138 Storm Drum, 139 Lightning Loom, 140 Charge Reservoir, 141 Cloudbreaker, 142 Stormheart, 143 Wrath of Zeus, 144 Prism Rupture, 145 Mana Overclock, 146 Reality Fracture, 147 Runic Gravity, 148 Crystal Barrage, 149 Echo Chamber, 150 Timeglass Mark, 151 Codex Unbound, 152 Genesis Ray, 153 Starfire Crown, 154 Olympus Fracture, 155 Celestial Engine, 156 Creation Ward, 157 Primordial Storm, 158 Mythic Resonance, 159 Birth of a New Sun, 161 Radiant Dart, 162 Aegis Petal, 163 Purity Seal, 164 Harmony Pulse, 165 Sunlit Ward, 166 Ambrosia Drop, 167 Chalice of Dawn, 168 Oracle Bolt, 169 Prophetic Mend, 170 Omen Seal, 171 Clear Vision, 172 Star Blessing, 173 Future Wound, 174 Oracle's Mercy, 175 Delphic Revelation, 176 Aegis of Wisdom, 177 Sanctified Strike, 178 Healing Constellation, 179 Judgment Bell, 180 Blessed Geometry, 181 Wisdom Crown, 182 Owl's Verdict, 183 Athena's Sanctuary, 184 Dawnstar Lance, 185 Solar Covenant, 186 Ambrosia Rain, 187 Halo of Ages, 188 Judgment of Dawn, 189 Sanctify All, 190 Starborn Benediction, 191 Ambrosia Ascendant.

### Rules worth knowing
- **Her normal attack** with a wand or a staff is a spell: the newest basic of her calling she owns (Emberbolt; then Solar Lance or
  Lucent Bolt; then Brushstroke Barrage or Apollo's Lightbow), cast through the catalog with its mana (`runtime.js` on `g.playerHit`).
- **Spell Ascendant / Conclave Ascendant**: one charge at a time, spent by her next DAMAGING cast (never a normal attack): every
  blow and tick of it x2; the charge waits 30 s. **Critical Reprise**: a critical blow of a cast makes that skill ready again, once
  a cast; never an ultimate, the two long waits, a companion or a burn.
- **The mana shields** (`hurtMods`): Aether Shield 60%, Aether Transposition 80% in its place (never both): 1 mana a point, the
  rest on HP. **Stone Sanctuary**: no damage, 30% HP and mana back evenly over 5 s, her figure x1.3 (multiplied, undone); any
  attack, roll, other cast or 0.35 m of movement ends it. **Burden of Atlas**: she x1.2, the party x0.9.
- **Companions** (one sprite each, the shared particle draw for their blows): the owl (60 s), the phoenix (180 s) or the Drakon in
  its place (300 s; its colour rolled ONCE by the server, `skills_wa_form` 'drakon'; Eclipse Drakon x2.5, black), the Guardian
  (90 s), the twins (a passive: they come by themselves; the white one heals her 1.5% every 2 s). Twin Prey: the fire companion
  strikes two monsters. Living Embers: while it lives her blows burn. Triple Sunfire / Phoenix Apotheosis need it alive (refused
  otherwise, mana back). The other players do not see the companions (as the archer's eagle).
- **Visible monsters** (Gorgon's Verdict, Canvas of Oblivion): within 22 m of her. A boss is never stoned, locked or executed.
- **Waygate of Hermes**: the open world only, away from a town: a gate 2 m ahead and one at the nearest town square, 2 minutes;
  stepping into one takes her (or a party member near it) to the other. A party member's gate message is only taken when it
  leads to a real town square and opens within 40 m of the receiver.
- **The long waits are the SERVER's** (`skills_wiz_use`, server clock): Blessing of the Muses (3600 s, EXP x2 for 15 min: one
  EXP boon at a time, the stronger stays) and Eclipse Incarnate (420 s). The page casts at once and asks; refused (`WIZ_COOLDOWN`:
  another tab, another device) the effect is undone.
- **Eclipse Incarnate**: 2 minutes; a pulse every 2 s on every monster of her world, 12 a frame; a non-boss dies, a boss takes 3 BEU.
- **Party blessings** travel as `partybuff.js` messages `wiz_*` and are clamped to the skill's own numbers on the receiving page.
- **Looks**: the shared particle draw, plus one pooled sprite for each standing thing (hourglass, tree, world tree, portal, the
  two wings, a companion, the eclipse behind the merged being, the gorgon's head, the great phoenix), `glowBeam` / `glowArc` /
  `glowWall` where said, ground decals (a turning `sigil` under the big casts, cracks, burns, ink stains). Jobs 3-5 are layered
  (Roy: "higher jobs more impressive"): a gathering, a burst, a held effect and a finisher; masks for symmetric figures are a half
  mirrored once at load. Her standing pieces outside the kit carry `userData.wizLook` (the test counts their draws). No new light,
  no per-frame allocation; a cast's own pieces stay at 2-8 draws in the sampled moments (30 at most by design).

### Server (run BEFORE publishing the build, after sections 10 and 11's files)
`server/supabase/migrations/20270103100000_skills_wizard.sql` (generated: `node tools/skills_wiz_sql.mjs`, `--check`; in `setup.sql`):
- `private.skill_v4_source`: the 56 in with their calling (`hecate` / `asclepius`; job 1 none), the 69 retired out
  (`private.skill_wiz_retired`: ids and prices); 45 more orphans. `learn_v4_skill` already refuses the other calling (`PATH_INVALID`).
- `public.skills_v4_sync` (section 11's, carried): the wizard's retired skills are paid back the same way, once a skill.
- `private.skill_wa_form_source`: one more row, `drakon` (SKL-299: green / yellow / red / blue), for the warrior's `skills_wa_form`.
- `private.skill_wiz_long`, `public.skills_wiz_state(p_id, p_rev)` -> `{ready_in: {eclipse, muses}}`,
  `public.skills_wiz_use(p_id, p_rev, p_key)` -> `{key, ready_in}` or `WIZ_COOLDOWN` / `NOT_LEARNT` / `BAD_KEY` (her own
  character, a wizard now, the skill hers).

### Tests
- `tests/skills_wiz_data.mjs` (node): the table against Roy's document (order, levels, names, counts, passives, ultimates, the
  normal-attack chain, ids, icons).
- `tests/skills_wiz.mjs [damage|support]` (browser, the dev start): per calling: UI, locks (level and calling), every skill learnt
  at the trainer's rule and cast once on pinned foes (`skills_wiz_cases.mjs`), the passives. `SHOTS=dir` also saves a picture (the HUD hidden) and
  counts the draws a cast's own pieces add (2 to 8) and the whole view. The whole view passes 100 when the same monsters are struck
  again and again (multi-tick casts on a crowd: Celestial Descent's 10 x 8 ticks, 534): each blow's white blink swaps the parts'
  materials (`entities.js` `Enemy.damage` / `restoreMats`) and `rigbatch.js` `RigBatch.flip` draws a part that changed more than 6
  times in 90 frames by itself, with its outline hull, until 90 quiet frames. The game's own, for any profession (master, 8 skeletons
  hit 8 times in a second: 72 extra draws); `hitfx.js` adds only 3-4. Not changed here (Roy's call).
- `tests/skills_wiz_sql.mjs` (local Postgres): the migration on top of a database with characters from before it.

### Open (Roy's call)
- Every `TBD` and `PROPOSED` in `wiz/wiz_data.js` (listed in `Documentation/CHANGE_LEDGER.md`, 27.11 wizard entry).
- The damage cap's data (`capdata.js`, `curvedata.js`) was not regenerated, as in sections 10 and 11.
