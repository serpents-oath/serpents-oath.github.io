# The Cowardly Mimic: integration report

Roy's spec (19.11): `refs/mimic_rope_chase/SerpentsOath_Cowardly_Mimic_{READ_FIRST,Integration,Config}_v2`. Its phase A asks
for this file: the real code the Mimic is built into, and the mapping from the spec's placeholder names to it.
Branch `mimic`. Code: `js/mimic.js`; hooks in `js/interiors.js`, `js/poi.js`, `js/main.js`. Test: `tests/mimic.mjs`.

## Audit: the existing systems

| System | Where (file: function) | What it does |
|---|---|---|
| Chest model | `props.js: makeChest(rarity)`, `openChest(c)`, `resetChest(c)` | The one chest model (wood, bands, lid pivot, rarity ring, sparkles, light shaft), baked; `openChest` is the lid animation. |
| Cave chest: placement | `interiors.js: buildCave` ("the chest, at the far side of the deepest chamber") | One chest per cave, `rare` (or `legendary` in a treasure-map cave), in the realm's root; `realm.chest`. |
| Cave chest: interaction | `interiors.js: buildCave realm.enter` (`g.addInteract`, label `TX.open`) -> `openCaveChest(g, R, def, lv)` | Refused while the cave's keeper (`R.boss`) lives. |
| Cave chest: loot | `interiors.js: openCaveChest` (now `payCaveChest`) | Weapon (`drops.js chestWeapon`), drachmas, potion, maybe map / scroll / relic, all through `g.give`; `g.flags['cave_<id>']`, `caverest.js chestTaken`, `R.openedNow`, autosave. |
| Cave chest: persistence | `caverest.js: chestTaken / chestLooted / sweep`; `interiors.js stock()` | Campaign: looted forever. Online: per character, refills with the 15-minute world cycle (`g.netAuth.caveEpoch()`, `realm.ep`). |
| Cave completion gate | `interiors.js: buildCave realm.update` (`clear` -> `realm.ropeDown`) | Every monster of the visit down: the rope is lowered and stays down for the visit (Roy 2.11). |
| Exit rope | `interiors.js: buildCave` (`way`, `exitAt`; `realm.rope`) | A shaft of daylight and a knotted rope by the deepest chamber's wall. |
| Climb interaction | `interiors.js: realm.enter` ("Climb out of the cave", cond `realm.ropeDown`) -> `Interiors.autoLeave({ quiet: true })` | Picks up what lies on the floor, then `leave()`. |
| Cave -> outside | `interiors.js: Interiors.leave()` | Fade, enemies disposed, `world.leaveRealm()`, `g.teleport(def.x, def.z)`, facing `def.face`: the cave's mouth. The mouth's own exit uses the same `leave()`. |
| Open-world chests | `poi.js: chestApi` (`g.addChest`, `openIt`, guards tick); callers: `poi.js planRelics`, site caches, `quests.js` (quest chests), `online/worldlifeplay.js` (camp chests) | `g.flags['chest_<id>']`, items through `g.give`, `onOpen`, autosave. |
| Item grant | `main.js: give(id, n)` (`g.give`) | The satchel; online the save is checked against the server's reward budgets (`20261211140000_reward_budgets.sql`). |
| Moving / walking | `overworld.js: walkable / step`, `collide.js resolve`, `interiors.js floorSpot / dropSpot` | The same walking rules as everything that walks. |
| Per-frame hooks | `main.js: g.updaters` (returns false to leave) | Used only while a chase is on. |
| Particles / sound / text | `fx.js Particles.spawn` (`g.fx`), `audio.sfxPlay`, `g.floatAt`, `ui.toast` | Reused. |

## Spec placeholders -> real code

| Spec name | Real code |
|---|---|
| `originalChestPermissionsAllow` | `openCaveChest`'s keeper check; `openIt`'s guard check (both run before the Mimic). |
| `originalChestInteract` | `openCaveChest` / `openIt` (unchanged path when the Mimic does not take the open). |
| `onExistingChestInteract` branch | `g.mimic.caveChest({R, def, lv, pay})` / `g.mimic.groundChest(c, give)` called inside them. |
| `originalChestClaimOnce` / `claimLoot` | `payCaveChest(g, R, def, lv, at)` (the cave chest's loot code, moved unchanged into a function) / `chestApi`'s `give`. |
| `chestInstanceId` | `cave:<id>` (campaign), `cave:<id>:<cycle>` (online), `chest:<id>`. |
| `exitRopeId` / `exitDestinationId` | `realm.rope` (the `way` group) / the cave def's `x, z` (`Interiors.leave`). |
| `mimicState` persistence | `g.flags['mimic_<instance>'] = 'r'` while unresolved (the chests' own save domain). |
| server AI tick | `g.updaters` entry, decisions at 8 Hz (`MIMIC.aiHz`). |

## What the Mimic does and does not touch
- Does not change: chest models, loot tables, the rope, its unlock, its interaction or destination, `leave()`, saves'
  shape, the server. With the feature off (default) `caveChest` / `groundChest` return false before anything else.
- Never eligible: quest chests (`quest`, `kind`, `q_` ids), hidden chests, chests with `onOpen`, Damalis' den, a cave a
  story holds (`g.caveHolds`), a boss cave before its rope is down.
- Online: the chests are per character and paid in the page (as before); the Mimic adds no claim path the server would
  have to check. See the ledger entry for what the spec's "server decides" would need.
