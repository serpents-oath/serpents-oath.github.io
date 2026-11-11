# Combat implementation notes (branches `combat81`, `combat93`)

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

## 3. Branch `combat93` (Roy 11.11: "Do exactly what is written in the MD") — phases 2-8
Status per MD section. Tests named are the ones that ran (results in `CHANGE_LEDGER.md`, combat93 entry).

| MD item | Status | Where / how |
|---|---|---|
| 5.2 hit-stop visual only (25-85 ms) | **Implemented** | `combatcore.js VSTOP` (light .05 / heavy .075 / finisher .085 s, clamped .025-.085); `main.js g.visualStop` holds the attacker's pose (`entities.js visHold`, then catches up at 1.4x (`VSTOP.catchK` .4; at 2x the arm turned 76-86 degrees in one frame, over swing73's 70 cap): no one-frame jump) and the struck bodies' poses; nothing slows the world. The time the old world-slow took is now a fixed part of the recovery after the finisher (`catalog.js comboPad`, `Player.finPause`), so the combo length, DPS and every blow's size are unchanged and identical landing or whiffing. `tests/combat93.mjs` hitstop / fps. |
| 5.2 frame independence | **Implemented** | overshoot carried into the next move / pause (`entities.js _cdOver`, chain carry); `tests/combat93.mjs` fps: 30/60/144 Hz give the same move starts. |
| 7.1 swept melee contact, dedup | **Implemented** | `combatcore.js` (pure): per-event windows around each hit frame (`windowOf`), analytic swept arc / thrust / fan / bash contact between two frames (`contactIn`: no tunnelling at low FPS), `HitLedger` (one hit per event per target), `Grid` broadphase; `main.js g.combatSweep` (walls / ridges block: `sightClear`), whiffs counted. A pair's cross / flurry: one event per blade, its finisher one combined event. `tests/combat93_core.mjs`, `tests/combat93.mjs`. |
| 7.2 arrows on impact | **Implemented** | `online/jobarms.js` arrow tick sweeps the segment old -> new (continuous), damage at impact with its own hit id. |
| 7.3 spells / wand-staff melee | **Partial** | orbs land on impact (as before, now with a hit id); the staff's melee blows go through the swept contact as a physical 'staff' family. AoE tick timing: unchanged (already per tick). |
| 7.4 / 12 online: dedup, authority | **Partial** | each damage message carries `h<event>:<family>` (`online/authority.js hurt`), the runner drops a repeat of the same (sender, monster, event) (`takeDamage`, `stats.dupHits`). **Blocker**: the server has no combat simulation; the monster authority is the runner peer's page (unchanged architecture); a server-validated contact model is a server project. |
| 8 reactions: flinch / hitStun / stagger / knockback / knockdown | **Implemented** | `js/impact.js` (pure): 8.2 table by weapon family x body mass (small 1, humanoid .75, heavy .35, flyer / turret / boss 0), anti-stunlock (each stun in 2.5 s x .55, none after 3), poise pool per foe (regen after 1.8 s, bosses x3); `knockback.js decide` uses it for basic blows; `entities.js kbApply`. Skills keep their own knockback rules. `tests/combat93_core.mjs`, `tests/combat93.mjs` reactions, `tests/knockback.mjs`. |
| 9.1 warrior dual 1H at 70 | **Implemented** | the off hand (`hero.gear.shield`) may hold a real one-handed sword / axe beside one at character level >= 70 (warrior online; the campaign heroine is every class): `catalog.js offWeaponRule / gripModeOf`, `rpg.js Hero.equipOff / offFits`, drag onto the off-hand slot (`ui.js`), main.js `onEquipOff`; the pair's moves (`dual`) with a damage event per hand, each from its own item (`g.handDamageK`), K = 1.16 x the sword's own rate (`DUAL_GRIP`, spec 10.2 +12-20%). Two copies needed for the same id. Refused at 69 with a tooltip text (`EQUIP_TEXT.offSwordLevel`). |
| 9.2 2H + shield at 70 | **Implemented** | `MASTERY_LEVEL = GRIP_LEVEL = 70` (was 100; texts updated); 85% damage (was already) and arcs x .85 (`combatcore.js MASTERY_ARC`). Stamina costs: **not done** (no stamina cost model for guarding exists to hook into). |
| 9.3 rogue dual daggers at 70 | **Implemented** (online) | dagger beside dagger for a rogue at 70: style `dagger2` (`online/jobarms.js`: the pair's moves at the dagger's combo length, played on the `dual` poses), K for +12% over dagger + charm. The charm stays the default off hand. |
| 9.4 retire the bundled pair | **Implemented** | pair bases are `retired` (never rolled / sold / crafted / given: `catalog.js retirePairs`, `shops.js`, `jobshops.js`, `craft/index.js`, `rogue_gear.js` (its tier gifts are two daggers now)); an owned pair becomes two real one-handers of its own set (else that kind's base at its level), same level and grade: n copies -> 2n halves, the pair in hand -> half in hand + half in the off hand (`catalog.js splitPairsSave`, `rpg.js` on load, `Hero.addWeapon` on receipt). Server: `server/supabase/migrations/20261203120000_combat93_grips.sql` (worlds, bank rows, open trades cancelled; a trigger enforces both rules on every save). `tests/combat93_sql.mjs` (the SQL = the JS on every pair id). The staff-only Twin Blades of Light (`sa_staff_blades`, GM / admin) stay a pair on purpose (`staffOnly`); forged `f~` ids are not catalog pairs. |
| 11 eight dagger silhouettes | **Partial** | items (online rogue, at the outfitter from their level): Talon Knuckles, Raptor Claws, Twin-Fang Punch Daggers, Crescent Wrist Blade, Scorpion Stinger, Serpent Fang, Obsidian Hand Talons, Moon Hook Dagger, each with `geometryArchetype` (`catalog.js GEO`: reach, arc, thrust; claws react as the 'claw' family); models `online/jobmodels.js fistBlade`. **Not done**: archetype-specific attack clips / pose overlays and per-archetype grip sockets (they play the dagger's moves); art not reviewed by eye. |
| 2 / 3 separate parameters, class identities, turn limits | **Not done** | movement / attack speed / damage / poise / impact are already separate numbers in code (walk speed, `TEMPO_FIT` x rate, blow size, `FAMILY.poise`, `FAMILY.kb`), but no single per-class parameter module and no attack turn-rate limits were added (they change feel everywhere; needs Roy's numbers). |
| 4.3 per-weapon sockets, two-hand IK | **Not done** | existing `models.js` grip code is unchanged. |
| 5 per-family running / strafe attacks, bow / wand bash | **Not done** | the existing bow-without-arrows close blow stays; no new running / strafe variants. |
| 5.1 cancel rules / buffer as data | **Partial** | the buffer (`atkBuf`, one press) and windows exist in code (`entities.js`), `attackdefs.js` exposes phases; cancel rules are not data. |
| 13 performance | **Implemented** (melee) | grid broadphase (one build a frame), no allocation in the sweep loop (shared hurtbox / candidates), analytic contact (no sampling). |

## 4. Blockers (precise)
1. **Server-side combat authority** (7.4, 12): the Supabase backend has no combat simulation; the online monster authority is a
   peer page (`online/authority.js`). This branch dedups and tags hits there; a server-run contact model is a separate project.
2. **Stamina costs for 2H + shield** (9.2): the game has no stamina cost for guarding to build on.
3. **Archetype attack clips** (11): need animation keyframes per archetype and an eye on them in the game; only the reach / arc /
   thrust / reaction data and the models exist.
4. Phases 3 / 4 of the MD (class parameter module, turn limits, sockets / IK, running and strafe attack sets): not started in this
   branch (time); they change feel and balance across every class and need Roy's eye.
5. **Open test failure, not explained**: `tests/items_test.mjs` "the spear keeps its reach over swords and pairs" fails: in that
   test's arena the mastered spear + shield last lands at 3.4 m, the mastered 2H sword + shield at 3.6 m (its step carries it).
   The thrust profile's reach is 3.6 m + the target's radius and a probe at the default spawn measured 4.4 m; the cause in the
   test arena is not found. Also borderline: "LEGENDARY dual axes +10-15%" measured 16.3% in one run, 15.7% in the next.

## 5. Manual playback checklist
* Sword (campaign `?god=1&lvl=40`): click three times slowly, then fast: the body coils right, sweeps left through the
  first cut, the second cut sweeps back right from there, the bash finisher drives forward. Watch from the game camera.
* Great sword, axe, spear, polearm, pair: the same, larger for the great weapon, mostly forward for spears.
* Online (`?mode=online`) rogue dagger: slash R->L, cut L->R, two stabs; archer: the body rocks back on the draw;
  mage wand: small graceful turns; staff: polearm moves, smaller body.
* Walk while attacking: legs keep walking, the chest twists, the hips do not slide sideways.
* `?bodyswing=0` for the before picture.
