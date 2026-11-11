# Weapon balance table (branches `combat81`, `combat93`)

> **combat93 update (Roy 11.11, "Do exactly what is written in the MD")**: see section 4 at the end. Sections 1-3 describe
> `combat81` (no balance change); the cadence numbers of section 1 are still exact (the model did not change).

**This branch changes no balance number.** No move length, hit frame, damage weight, reach, arc, knockback, hit-stop or
attack-speed formula was touched (`tests/bodyswing81.mjs` "timing" compares the whole campaign `STYLE` table to master;
the dagger's re-keyed moves keep their `JOB_STYLE` timing). The values below are what the game does today, so Roy can
judge the spec's targets (sections 2, 8.2, 10) against reality before any balance pass.

## 1. Cadence (measured from the game's own cadence model)
Source: `js/catalog.js comboTime / styleRate / hitsPerSec` with `STYLE_T` (and the online styles' `JOB_STYLE_T` from
`js/online/jobarms.js`), evaluated in node (`ATK_SLOW = 1.86875`) at each style's fitted tempo (`TEMPO_FIT`) and
attack-speed rate 1 (no gear bonus). "Combo s" = wall-clock seconds of one whole basic combo kept up (moves chained at
last hit + .12, the finisher in full, the .25 x ATK_SLOW pause, hit-stops). "Weight/s" = move weight landed per second
(x Power = damage per second before crits). Move lengths are each step's real length.

| Style (class) | Tempo | Combo s | Weight/s | Hits/s | Move lengths s (step 0 / 1 / 2) |
|---|---|---|---|---|---|
| blade: sword / axe + shield (warrior) | .583 | 3.040 | 1.299 | 1.316 | 0.801 / 0.801 / 1.603 |
| twohand: great sword / axe (warrior) | .851 | 3.065 | 1.501 | 0.979 | 0.922 / 0.922 / 1.361 |
| polearm: two-handed spear | .702 | 3.076 | 1.154 | 0.975 | 0.799 / 0.799 / 1.597 |
| spear: hoplite spear + shield | .570 | 3.074 | 1.155 | 0.976 | 0.852 / 0.852 / 1.508 |
| dual: pair item (campaign; online rogue) | 1.123 | 3.004 | 1.298 | 1.997 | 0.699 / 0.799 / 0.832 |
| dagger (online rogue) | .442 | 3.053 | 1.196 | 1.310 | 0.846 / 0.846 / 1.522 |
| staff (online mage, melee) | .763 | 3.087 | 1.150 | 0.972 | 0.882 / 0.882 / 1.519 |
| wand (online mage, orb) | .635 | 3.163 | 1.075 | (orb) | 1.059 / 1.059 / 1.471 |
| bow (online archer, arrow) | .900 | 3.162 | 1.075 | (arrow) | 1.038 / 1.038 / 1.287 |
| greatbow (online archer) | .600 | 6.426 | 0.669 | (arrow) | 2.180 / 2.180 / 2.803 |

(Weight/s is per style at its own `dps` factor 1; each category's blow is sized by `blowOf` so its damage per second
matches its `dps` factor: the table shows cadence, not damage.)

* **Equal attack speed -> equal cadence (spec 2):** every melee style's whole combo lasts ~3.0-3.1 s at rate 1 (by
  design, `TEMPO_FIT`). Single moves differ: sword 0.801 s vs dagger 0.846 s for step 0. At attack-speed rate 1.5:
  0.534 s vs 0.564 s. So "Warrior and Rogue at equal attack speed have equal cadence" holds per combo, not per move.
  The body layer added in this branch does not change any of these (it only poses the body).
* Faster-looking rogue: the dagger's body profile peaks earlier and smaller (`models.js BODY_PROF.dagger`), so it reads
  quicker without starting moves sooner (spec 2: "looks faster" without a hidden advantage).

## 2. Hit-stop and reactions today
| Item | Value | Where |
|---|---|---|
| Hit-stop light / heavy / finisher | 0.05 / 0.075 / 0.085 s at dt x .16 | `combatfeel.js HITSTOP` (counted in the cadence) |
| Knockback slide | 0.55-1.6 m on a qualifying hit; nudge 0.16-0.5 m on a plain blow below threshold | `knockback.js BODIES`, `NUDGE` |
| Bosses | no displacement (poise), flash + recoil | `knockback.js` |
| Visual recoil on every landed blow | light .14 / heavy .20 / finisher .26 (model units) | `combatfeel.js RECOIL` |

The spec's 8.2 table (dagger 0.03-0.10 m ... shield bash 0.20-0.55 m) is a **proposal**; today the knockback depends on
the body type and a damage threshold, not on the weapon family. Not changed: needs Roy's numbers.

## 3. Level-70 loadouts (spec 10): not measurable yet
Two-item dual wield and the rogue's dual daggers do not exist (no off-hand weapon slot). The 2H + shield mastery exists
at level 100 at 85% weapon damage in the sword's rhythm (`catalog.js MASTERY_LEVEL`, `MASTERY_DMG`); the pair edge is
`DUAL_EDGE` (dual sword +17.5% sustained over mastered greatsword + shield, dual axe +12.5%). These are the only real
numbers for the spec's tank-vs-damage targets today.

## Assumptions
* Rate 1 = no attack-speed bonus from item or gear; real characters are faster (`W.rate`).
* Online styles' tempos are those `jobarms.js` assigns (`TEMPO_FIT.dagger = .442` etc.).
* Measured with the same functions the game uses; not re-measured by a stopwatch in the running game in this branch
  (`tests/attack_speed.mjs` and `tests/items_test.mjs` do that and were not changed).

## 4. combat93: what changed in numbers (measured with the game's own functions in the running page, `tests/combat93_bases.mjs`)

| Item | Before | Now | Where |
|---|---|---|---|
| Hit-stop | world slowed to .16 for .05 / .075 / .085 s on a landed blow (whiffs: no stop) | the pose holds .05 / .075 / .085 s (clamped .025-.085), nothing slows; the same time is a fixed pad after the finisher, landing or not | `combatcore.js VSTOP`, `catalog.js comboPad`, `entities.js finPause` |
| Whole combo (landing) | blade 3.040 s, twohand 3.065, polearm 3.076, spear 3.074, dual 3.004, dagger 3.053, staff 3.087 | **the same** | `comboTime` unchanged; `tests/attack_speed.mjs` 17/0 |
| Whole combo (whiffing) | ~0.2-0.3 s shorter than landing | the same as landing | (spec 5.2: no hidden cadence difference) |
| Damage a second, blow size | | **unchanged** (blowOf and the cadence model untouched) | |
| Basic-blow knockback | body / threshold / nudge (swing73: .16-.5 m) | spec 8.2 by weapon family x mass: dagger .03-.10, claw .02-.08, sword1 .08-.20, sword2 .15-.40, spear .10-.30, shield .20-.55, arrow 0-.08, magic 0-.20 m (plain blow low in the range by its weight, finisher at the top); mass small 1, humanoid .75, heavy .35, flyer / turret / boss 0. Skills keep their own rules. | `js/impact.js` |
| Hit-stun | (state rules) | family seconds (dagger .08 ... shield .30), each further stun within 2.5 s x .55, none after 3 | `impact.js STUNLOCK` |
| Poise / stagger | knockback.js poise for bosses | a pool per foe = 2.2 x its knockback threshold (bosses x3), each blow takes amount x family poise (dagger .45 ... sword2 1.65), regen after 1.8 s; breaks into a .7 s stagger (.9 s boss) | `impact.js POISE` |
| 2H + shield (mastery) | level 100, 85% damage | **level 70**, 85% damage, swept arcs x .85 | `catalog.js GRIP_LEVEL`, `combatcore.js MASTERY_ARC` |
| Dual 1H (two items, level 70) | (did not exist) | the pair's moves; each blow = its own hand's item x K, K = 1.161 (two equal swords = 1.16 x one sword's sustained damage; spec 10.2: +12-20% over sword + shield; no shield) | `catalog.js DUAL_EDGE_1H`, `DUAL_GRIP.dual` |
| Dual daggers (rogue, level 70) | (did not exist) | the pair's moves at the dagger's combo length (tempo 1.098: 3.053 s), K = 1.048 (1.12 x one dagger's sustained damage; the charm keeps its utility) | `online/jobarms.js dagger2`, `DUAL_GRIP.dagger2` |
| Dagger archetypes | (one kind) | reach / arc: short blade 0 / x1, punch dagger -.10 m / thrusts, knuckle claw -.35 m / x1.15, wrist claw -.25 m / x1.2, hooked -.05 m / x1.1; claws react as the claw family | `catalog.js GEO` |

Not measured in a stopwatch fight in this branch: the spec 10.2 encounter targets (tank vs damage) beyond the formulas above;
`tests/items_test.mjs` fights ran (see the ledger) but no new encounter simulation was written.
