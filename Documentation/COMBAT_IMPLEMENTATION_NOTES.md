# Combat implementation notes (branch `combat81`)

What this branch actually changed for Roy's weapon-combat / attack-animation spec, with an honest status per item.
The audit it is based on: `Documentation/COMBAT_AUDIT.md`. Balance numbers: `Documentation/WEAPON_BALANCE_TABLE.md`.

Roy 11.11: *"in attacks the WHOLE body should do the movement, not just the arm. A real motion right-to-left, then
left-to-right (alternating) for characters with faster attacks. It should feel smooth."*

## Status legend
**Implemented** = in code and checked by a test that ran. **Partial** = some of the spec item. **Not done** = left,
with the reason. **Unverified** = in code but not proven by a test or by eye.

## Changed files
| File | Change |
|---|---|
| `js/models.js` | `BODY_SWING` / `BODY_PROF` / `bodySwing()` (the whole-body layer); pose fields `hx` (hips sideways) and `hd` (head turn) (`PN` 29 -> 31); `applyPose` sets `hip.position.x`, keeps planted feet (`plantLeg` / leg splay compensate) and lays the head's turn; hip x eases back to 0 wherever the fighting pose is not applied (`animateExt`, `relaxExt`). |
| `js/attackdefs.js` (new) | Read-only, data-driven attack definitions derived from `entities.js STYLE` (phases, hits, combo, impact, collision kind). |
| `js/entities.js` | `bindStyles(STYLE)` (two lines). Nothing in the attack logic. |
| `js/online/jobarms.js` | The dagger's first two moves re-keyed: forehand slash R->L and reverse cut L->R (were a stab and a backhand). Hit frames, lengths, damage and the third move unchanged. |
| `tests/bodyswing81.mjs` (new) | The checks below; `shots` mode takes the in-game pictures. |
| `Documentation/*` | This file, `COMBAT_AUDIT.md`, `WEAPON_BALANCE_TABLE.md`, `CHANGE_LEDGER.md` entry. |

## 1. Whole-body attack animation (spec 3, 6) — Implemented (all keyed melee families), class profiles Implemented
* One layer for every keyed basic blow (`models.js bodySwing`, after combat57 `drama` and swing73 `SWING_SHAPE`, before
  `chase`). Per damage event of the move (from `attackdefs.js`) it finds which way the keys sweep through that hit
  (`sweepDir`) and drives:
  * **body / hips / legs:** the whole figure (`r.body`) winds up against the blow, unwinds through it at full speed,
    runs on past it and settles; footwork keeps the feet planted while the hips and chest turn over them;
  * **shoulders:** lead the hips (extra shoulder-line turn, `sep`) and the chest rolls into the turn;
  * **weight shift:** the hips move sideways onto the wind-up foot, then across onto the other as the blow lands;
    a dip into the knees and a drive forward at the hit;
  * **head:** keeps part of the body's turn (follows the blow, readable from the high camera) and leads into it.
* **Alternation R->L / L->R:** the direction comes from the move's own keys, so consecutive moves that sweep opposite
  ways (sword 0/1, great weapon 0/1, axe, dagger 0/1, the pair's cross right blade / left blade, the flurry's
  alternating stabs, the wand's two flicks) turn the whole body opposite ways. A chained move starts from where the
  previous one left the body (its follow-through is the next swing's wind-up), so the alternation flows without
  returning to centre.
* **Fast attackers:** the rogue's dagger was a stab + backhand; its first two moves are now real lateral slashes
  (R->L, L->R). Timing is in the move's own time, so a higher attack speed alternates faster with the same shape;
  very short moves are played slightly smaller (`BODY_SWING.minK`) to stay smooth.
* **Class identities** (`BODY_PROF`): warrior sword / great weapon weighty (largest coil, deepest dip, longest settle);
  rogue dagger / pair compact with an early peak; mage wand / staff graceful and smaller; archer bow: no lateral sweep,
  weight back through the draw, a small recoil at the loose (the arms and string stay `bowDraw`'s); polearm / hoplite
  spear mostly forward drive.
* **Smooth / frame-rate independent:** curves are functions of move time; the result goes through the existing
  per-second `chase`. Checked at 30 / 60 / 144 fps.
* **Online:** presentation only; other players' rigs play it too (definitions come from the style + pose they already
  receive); nothing new is sent. **Campaign and online timing untouched** (test compares the STYLE table to master).
* **Performance:** a few scalar operations per animated rig per frame, one small state object per rig created once,
  no allocation per frame.
* Exceptions (`BODY_NOSWEEP`): the great weapon's overhead slam, the sword's charged chop and the pair's flurry get no
  sideways sweep (only dip and drive): the overhead lift sits on the wrist's IK seam and the flurry's stabs are too close
  together. The head's added turn is kept inside +-1.5 rad (past +-pi/2 its Euler angle read back as a half turn:
  a 180-degree head flip in the polearm's sweep, caught by `tests/motion.mjs`).
* `?bodyswing=0` turns the layer off for A/B.

## 2. Data-driven attack definitions (spec 5.1, 12) — Partial
* `js/attackdefs.js`: every move as `{ id, style, stepIx, baseDur, hits, phases {startup, active, followThrough,
  recovery, chainAt, bufferFrom}, combo, finisher, step, collision, impact }`, derived from `STYLE` (no second source of
  truth), `defSeconds(def, atkSp)` for seconds at a pace. Used by the animation layer and tests.
* Not done: cancel rules, per-phase turn / locomotion scales as data (the Player's rules stay in `entities.js`).

## 3. Not done in this branch (with the technical reason)
| Spec item | Why not | What it needs |
|---|---|---|
| Visual-only hit-stop (5.2) | Today's hit-stop slows the local simulation and is part of the measured cadence (`catalog.js STOP_KEEP`, `comboTime`); removing it from the simulation raises DPS: a balance change Roy must approve. | A decision; then split `main.js hitstop` into a pose freeze and keep the cadence model in step (`tests/items_test.mjs`). |
| Reactions table by weapon family (8) | `knockback.js` already has a body / threshold / nudge / poise table and `hitreact.js` flinches; a per-family impact table changes knockback distances (balance, online authority runner). | Roy's numbers; `knockback.js decide` input from `attackdefs` `impact`. |
| Swept melee contact with dedup (7.1) | Hits are a timed cone (`main.js g.playerHit`). A weapon trace changes who gets hit and range (balance), and must be mirrored on the online runner. Dedup per defined hit already exists (`Player.hitIx`). | A swept capsule per weapon from the rig's blade (`fx.js` trail points exist), wall check, an online plan. |
| Level-70 dual 1H / 2H + shield / dual daggers (9) | No off-hand weapon slot in saves or the DB; 2H + shield already exists at level **100** (`MASTERY_LEVEL`). | Roy's decision on 70 vs 100; save + DB schema (SQL file), server equip validation, UI, movesets. |
| Retire pair-as-one-item (9.4) | Owned items in saves and the online DB; needs an approved migration / compensation policy. | Policy, SQL migration, tests on saves, bank, trades. |
| Dagger art variants (11) | New assets; after the level-70 work. | Art pass. |

## 4. Blockers (precise)
1. Spec 9 level 70 conflicts with the shipped level-100 heavy-weapon mastery (`js/catalog.js MASTERY_LEVEL = 100`,
   tooltips in `HANDLING`, `EQUIP_TEXT`): Roy decides which.
2. No `OFF_HAND` weapon slot (`rpg.js Hero.gear.shield` holds shield / arrows / charm / focus only): campaign save
   format and online inventory schema need a new slot before any dual-wield of two items.
3. Hit-stop is in the cadence model (see section 3).
4. Online melee hits are decided on the attacker's page and sent to the monster runner (`online/authority.js`); a
   server-validated contact model is a server project.

## 5. Manual playback checklist
* Sword (campaign `?god=1&lvl=40`): click three times slowly, then fast: the body coils right, sweeps left through the
  first cut, the second cut sweeps back right from there, the bash finisher drives forward. Watch from the game camera.
* Great sword, axe, spear, polearm, pair: the same, larger for the great weapon, mostly forward for spears.
* Online (`?mode=online`) rogue dagger: slash R->L, cut L->R, two stabs; archer: the body rocks back on the draw;
  mage wand: small graceful turns; staff: polearm moves, smaller body.
* Walk while attacking: legs keep walking, the chest twists, the hips do not slide sideways.
* `?bodyswing=0` for the before picture.
