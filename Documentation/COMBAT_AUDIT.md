# Combat audit (weapon combat / attack animation overhaul)

Branch `combat81`, base master `4b726f9` (11.11). Written before any code change, as the client's spec
("SerpentsOath_Weapon_Combat_Animation_Overhaul.md", section 1 and 16 phase 1) asks. Everything below was read in the
source; where something could not be verified it says so. Paths are repo-relative.

Roy's own words for this pass (11.11): *"in attacks the WHOLE body should do the movement, not just the arm. A real motion
right-to-left, then left-to-right (alternating) for characters with faster attacks. It should feel smooth."*

## 1. Classes, jobs, weapon families

| Thing | Where | What exists |
|---|---|---|
| Campaign hero | `js/rpg.js` `Hero`, `js/entities.js` `Player` | One heroine (V). No class: she uses every campaign weapon style. |
| Online jobs | `js/online/jobs.js` (`STYLE_JOB`, `jobOf`) | `warrior` (default), `rogue`, `archer`, `mage`. Job tiers in `js/online/jobt1*.js`, `jobtree.js`. A job is inferred from the weapon style: `dual`/`dagger` -> rogue, `bow`/`greatbow`/`bowmelee` -> archer, `wand`/`staff` -> mage, everything else warrior. |
| Weapon categories | `js/catalog.js` `CATS` | `shield`, `sword1`, `axe1` (style `blade`), `sword2`, `axe2` (style `twohand`), `spear2` (style `polearm`), `dualSword`, `dualAxe` (style `dual`, one item = a matched pair). Online adds (`js/online/jobarms.js` `addJobCatalog`): `dagger`, `bow`, `greatbow`, `wand`, `staff`, `rogPair` (rogue pair, style `dual`), off-hands `arrows`, `charm`, `focus`. |
| Named/legacy weapons | `js/weapons.js` `W(...)` | Hand-made weapons by style; style `dual` items such as `harbor_daggers`, `amazon_sagaris`, `hermes_blades`, `medusa_fangs`, `erinyes_sickles` are pairs-as-one-item. The hoplite `spear` style (spear + shield) exists in the campaign. |
| Weapon styles (movesets) | `js/entities.js` `STYLE` (+ online `JOB_STYLE` in `jobarms.js`) | `blade`, `twohand`, `polearm`, `spear`, `dual`; online `dagger`, `bow`, `greatbow`, `wand`, `staff`, `bowmelee`. Each: 3-step combo (`steps`) + charged `heavy`, hit frames `h: [at, mul, extras]`, `dur`, `step` (step-in metres). |
| Staff / spear / axe / shield | as above | All present. A staff reuses the polearm's keys (`KEYS.staff = KEYS.polearm`). A bow without arrows (`bowmelee`) reuses the sword's keys. |

### 1.1 The existing Rogue special off-hand (do NOT delete)

* **Identity:** catalog kind **`charm`** (`js/online/jobarms.js` `CATS.charm`: `hands: 'off'`, `def .05`, `power .35`,
  `crit .006`), shown as "Charm" / "קמע". Slot: the hero's `shield` slot (`HERO_SLOT.charm = 'shield'`). Job: rogue
  (`JOB_OF_CAT.charm = 'rogue'`). Unlock level 10 (`UNLOCK.charm`). Only beside a `dagger` (`CATS.dagger.offs = ['charm']`,
  enforced by `catalog.js shieldAllowed`).
* **Named items** (`NAMED` in `jobarms.js`): `rog_knucklebone_charm` (L10, rogue starter, +5 LUK),
  `rog_petasos_pin` (L50, +movement speed perk), `rog_ring_of_gyges` (L110, +30 LUK; stealth part is a stub),
  `rog_hades_cap_shard` (L180, Ambush +20%, stub). Plus the generated charms of every level (catalog rollItem).
* **Use:** a stat piece (LUK / defence / power / crit / speed perk). It has **no animation, no guard or parry action** of
  its own today: the rogue's guard (`models.js GUARD_POSE.dagger`) bars the free forearm across the chest. It is not a
  shield-like blocking item. Not changed by this pass.

### 1.2 The legacy "two blades as one item"

`dualSword`, `dualAxe` (campaign + online), `rogPair` (online), and the hand-made style-`dual` weapons in `weapons.js` are
single items that take both hands (`hands: 'pair'`). The spec (9.4) wants them retired in favour of two independent items.
They are owned by players (campaign saves in `localStorage`, online inventories / bank / trades in Supabase). **Not
touched in this pass** (see section 6, blockers).

## 2. Equipment slots, hands rule, level gates

* Slots: `hero.weapon` (main hand) + `hero.gear.shield` (off hand, also holds arrows / charm / focus online). There is no
  separate `OFF_HAND` weapon slot: an off-hand **weapon** cannot be equipped today.
* Hands rule: `js/rpg.js Hero.fitHands` + `catalog.js shieldAllowed / stanceOf`. Stances: `one`, `two`, `pair`,
  **`mastery`** = a two-hander in one hand beside a shield at **level 100** (`MASTERY_LEVEL = 100`, `MASTERY_DMG = .85`;
  the style becomes `CATS[c].mastery`, e.g. greatsword -> `blade` moves). **The spec's level-70 "2H + shield" already exists
  as a level-100 rule.** Changing 100 -> 70 is a balance decision for Roy (it also changes tooltips and the server's
  item rules); not done here.
* Online server checks for items live in Supabase migrations (`server/supabase/migrations/`); equip validation of the
  hands rule is client-side (`rpg.js`) plus server item ownership. Not changed.

## 3. Attack speed and cadence (actual formula)

* `entities.js Player.startMove`: `atkSp = paceOf(W) / ATK_SLOW`, `atkDur = move.dur / atkSp`; `atk` runs 0..1 by
  `dt / atkDur` (simulation dt, frame-rate independent). Hits fire when `atk` passes each `h[i][0]`.
* `catalog.js`: `paceOf(W) = TEMPO_FIT[style] * W.rate` (rate = weapon + gear attack-speed contributions);
  `ATK_SLOW = 1.3 / ATK_RATE`, `ATK_RATE = .8 / BASIC_SLOW (1.15)` -> ATK_SLOW = 1.869.
  `TEMPO_FIT` makes every style's whole combo last about the same (about the bow's three shots): blade .583,
  twohand .851, polearm .702, spear .57, dual 1.123; online dagger .442, bow .9, greatbow .6, wand .635, staff .763.
  So at equal attack-speed stats the warrior's sword and the rogue's dagger have the same combo cadence (spec section 2:
  already true for whole combos; per-move lengths differ by design).
* Example move lengths at rate 1: sword step 0 = .25 / (.583 / 1.869) = 0.80 s; dagger step 0 = .2 / (.442 / 1.869) =
  0.85 s; dual cross 0.70 s; great weapon step 0 0.92 s.
* Chaining: next move may start at `chainAt = lastHit + .12` of the current one; the finisher is followed by a pause
  `.25 * ATK_SLOW`; combo window `.55 s` after a non-finisher. Input buffer: up to two queued presses
  (`atkQ`, `atkBuf`, `combatfeel.js SWING.buf = .4 s`).
* `catalog.js STYLE_T` copies the timing table for the damage model (`comboTime`, `styleRate`); `tests/items_test.mjs`
  and `tests/attack_speed.mjs` catch drift. **Any change of move durations / hit fractions changes balance**; this pass
  changes none.

## 4. Animation system (what the swing is today)

* Rig: procedural box rig, `js/models.js` `humanoid()` / `makeV()`: `root > flip > body > hip > (legL/R > kneeL/R)`,
  `hip > torso > (armL/R > elbowL/R > handL/R)`, `head`. Online heroes use the same rig (`js/online/heroes.js`,
  `avatars.js`). Hands/fingers: `js/hands.js` (another stream owns it). Batched drawing: `js/rigbatch.js`.
* Pose language: `models.js PIX` key fields (hand position/direction in body frame, shoulder-line turn `y`, chest pitch
  `p` / roll `rz`, hip drop `dr`, feet `f`/`b`, hips forward `hz`, hop `j`, body spin `s`, off-hand, shield arm...).
  `pose()` / `seq()` build key tracks; `KEYS[style][pose]`, `MOVE_KEYS[move]` (bash, spin, cross, flurry); online styles
  add `KEYS.dagger/bow/greatbow/wand/staff/bowmelee` at run time (`jobarms.js addStyles`).
* Per frame (`animateExt`, attack branch): `sampleKeys(keys, t)` -> `drama()` (combat57 / feel62: amplitudes x factors,
  wind-up rock-back, follow-through, a whole-body coil of 30% of the keys' shoulder turn) -> swing73 `SWING_SHAPE`
  (time warp before the hit, follow-through sweep after it, one-hit moves only) -> `chase()` (eases the live pose toward
  the target, per second) -> `applyPose()` (hips take `HIPY = .38` of the shoulder turn; footwork plants feet;
  armIK/aimHand; head counter-turns `-.8 * y` to keep eyes on the foe).
* Footwork: `models.js footwork()` keeps feet planted and steps them one at a time with the step-in (`F` = `anim.feet`).
* Walking through a blow (Roy 06.11): the legs keep the walk, only the upper body strikes.
* Guard: `GUARD_POSE` per weapon. Carries: `CARRY`, `GUARD`.
* Bow: `bowDraw` lays the arms, string and arrow over the keys (nock -> draw -> loose at `DRAW[style][pose]`).
* **What reads as "arm only" from the game camera** (about 29 m up at 56 degrees): the body yaw (`r.body.rotation.y`) only
  gets 30% of the keyed shoulder turn (+ the swing73 follow-through for one-hit moves); there is no sideways weight shift
  (nothing ever moves `hip.position.x`); the hips' share of the twist is fixed at 38%; the head counter-turns the whole
  shoulder turn, so it never follows the blow; the dagger's first two moves are a stab and a backhand cut with the arm
  doing most of the travel; nothing links one swing's follow-through to the next swing's wind-up.
* Alternation today: blade 0 = forehand R->L, 1 = backhand L->R, 2 = shield bash + stab; twohand 0 = R->L, 1 = L->R,
  2 = overhead; dual 0 = cross (right blade, then left), 1 = flurry (R, L, R stabs), 2 = both down; dagger 0 = stab,
  1 = backhand cut, 2 = two stabs; polearm/staff 0 = thrust, 1 = sweep, 2 = spin; wand 0/1 = flicks to either side.

## 5. Hit detection, reactions, hit-stop, online

* Hit = timer event: `entities.js` fires `g.playerHit(p, combo, h)` when `atk >= h[0]` (once per hit index: `hitIx`,
  so each defined hit is emitted exactly once per move). `main.js g.playerHit`: a **cone test** around the player
  (range = weapon reach + extras, half-angle `arc`), nearest `cleave` foes, a vertical limit of 3.5 m, **no swept weapon
  trace, no wall / line-of-sight test**. Charged strike: +1.4 m, wider arc. Slam: a circle at 1.6 m ahead.
* Ranged: bow arrows and wand orbs fly (`jobarms.js` `fire`, `g.basicHit`) and land on impact; the arrow leaves at the
  key's `DRAW` fraction. (Arrow damage on impact: as the spec wants; not re-verified in this pass.)
* Hit-stop: `main.js hitstop` slows the **whole local world** (dt x .16) for `.05 / .075 / .085 s`
  (`combatfeel.js HITSTOP`); the cadence model counts it (`catalog.js STOP_KEEP`, `stopWall`). Making it "visual only"
  would change measured DPS and `tests/items_test.mjs` numbers: a balance change, not done here.
* Reactions: `knockback.js` (threshold slide / nudge / poise for bosses, collision-safe `Enemy.moveBy`), `hitreact.js`
  (flinch over 30% max HP per body plan), `combatfeel.js RECOIL` (visual model recoil on every landed blow),
  `corpse.js` death launch. These already form a reactions table by body (`knockback.js BODIES`).
* Online: the monster runner (`js/online/authority.js`) owns monster HP/positions; blows on players are checked by
  `js/online/hitguard.js`; other players see my blow as an action `a` (combo, duration, move) in
  `realtime.js` -> `avatars.js` (`attackT`, `combo`, `move`, `atkDur`; no `feet`). Animation is presentation only.
* Tutorial / story attacks: the story and the online starting island drive the same `Player` blows (`story.js`,
  `online/startisle/*`); there is no separate tutorial attack path.

## 6. Migration issues and decisions for Roy (not done in this pass)

1. **Level-70 rules** (spec 9): no off-hand weapon slot exists; the hands rule is level 100 for 2H + shield; dual items
   are single pair items. Needs: an off-hand weapon slot in campaign saves and in the online DB schema, server-side
   equip validation, UI, new movesets. A large, DB-touching change: deferred.
2. **Retiring pair items** (spec 9.4): owned items in saves and in the online DB (inventory, bank, trades, shops,
   drop tables, craft). Needs a migration policy Roy approves (convert one pair into two items? compensate?). Deferred.
3. **Swept melee contact** (spec 7.1): replacing the cone with a weapon trace changes who gets hit, range and balance,
   and online the blow is decided on the attacker's page; deferred until the animation layer is settled. Hit events are
   already deduplicated per move by `hitIx` (one call per defined hit).
4. **Visual-only hit-stop** (spec 5.2): today's hit-stop is part of the measured cadence; changing it is a balance change.
5. **Dagger variants / art** (spec 11): new item art and archetypes; deferred.

### 6.1 combat93 (Roy 11.11: "Do exactly what is written in the MD"): how each item above was settled
1. Level 70 (character level): the off hand (`hero.gear.shield`, the spec's OFF_HAND) may hold a real WEAPON item (no new
   save field: the server's worn / trade checks already read every `gear` value). 2H + shield moved from 100 to 70.
   Server: `server/supabase/migrations/20261203120000_combat93_grips.sql` (a trigger enforces it on every save).
2. Pairs: one pair copy -> two copies of the same set's one-hander (else that kind's base at its level), same level and grade;
   in hand -> one in each hand at 70. Client on load / on receipt, server once for worlds and bank, open trades with a pair
   cancelled. The GM-only Twin Blades of Light stay a pair.
3. Swept contact: `js/combatcore.js` + `main.js g.combatSweep`; online the hit carries its event id and the runner dedups.
4. Hit-stop: a pose freeze; its old time is a fixed pad after the finisher (`catalog.js comboPad`): cadence, DPS and blow
   sizes unchanged, landing or whiffing.
5. Dagger variants: eight items with a `geometryArchetype` (reach / arc / thrust / reaction); archetype attack clips not done.
Status of every MD item: `COMBAT_IMPLEMENTATION_NOTES.md` section 3.

## 7. Staged plan (this branch)

* Phase 1 (this file).
* Phase 2: whole-body attack layer in `models.js` (one place, data per weapon family): body coil + follow-through
  that alternates with the swing direction, hips (yaw share and a sideways weight shift onto the front foot), shoulders,
  legs (dip, planted feet, compensating splay), head following the blow; amplitude and phase from the move's own hit
  frames and the attack speed (`atkDur`); chained swings flow (one swing's follow-through is the next one's wind-up).
  The sword family first (`blade`), checked in the game and by `tests/motion.mjs`, then the others with class profiles
  (warrior weighty, rogue compact and quick, archer nock-draw-release body, wizard graceful). The dagger's first two
  moves become real R->L / L->R slashes (spec 5: "quick close slash -> reverse cut -> stab"), hit frames unchanged.
* Phase 3: a data registry of attack definitions with phases (startup / active / follow-through / recovery / buffer)
  derived from `STYLE` (no second source of truth), used by the animation layer (also for other players' rigs, which get
  no `feet`), plus tests. Larger items in section 6 are documented as blockers.
