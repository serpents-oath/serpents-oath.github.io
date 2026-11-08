# Movement audit (Stage A) — the real code, branch `move45`

Scope of this pass: ground movement, steering, animation transitions, camera follow smoothing. Measured numbers: `BASELINE.json`
(`tests/movement_baseline.mjs`; `v2off` is the movement as it was, `v2on` is Movement V2).

## Framework and loop
- three.js r180, plain ES modules, no bundler. `js/main.js` boots, owns the loop, the camera and the HUD.
- **Loop:** one `requestAnimationFrame` (`main.js` `loop()`), **variable timestep**: `dt = min(clock.getDelta(), 1/20)`, then the level-up
  slow beat (`slowT`, x.22), hit-stop (`stopT`, x.16), `combatTick`, `dt *= g.timeK` (left Ctrl x1.5 out of a fight). `frameDue` is the
  FPS cap (prefs `fpsCap`). There is no fixed simulation step and no accumulator; every system takes the same `dt` once per frame
  (`p.update(dt, ctl)` for her, `e.update(dt)` for monsters). Moving to a fixed 60 Hz step was judged too invasive (every skill, monster and
  FX system reads `dt`); V2 instead makes her movement exact for any `dt` (analytic integration, see ARCHITECTURE.md).
- Paused (`g.paused`: campaign settings window, tests' hand stepping) returns before any update. Tests step `Player.update` by hand.

## Input
- `js/input.js`: `input.keys` (a set of `KeyboardEvent.code`), `held(action)` via the binding table `keys.js`; `moveVector()` sums
  up/down/left/right + touch stick + pad stick (`gamepad.js`) and **normalises when longer than 1** (diagonals are not faster; an
  analog half stick stays half). Read every frame, so a key press acts on the next frame (no dead time). `moving = hypot(mv) > .1`.
- `main.js` `worldMove()` rotates that by the camera yaw `g.cam.yawCur` (screen-relative controls; `js/view.js` `VIEW_YAW` is the default
  yaw). `ctl = { move, attack, dodge, block, aim, sprint, attackHeld, attackCancel }` goes to `Player.update`.

## Player controller (`js/entities.js`, `class Player`, `update(dt, ctl)`)
- Speed: `speed = BASE_SPEED 5.4` m/s x `speedK` (gear `stats.speed`, online dev `?spd=`) x mode: sprint 1.65 (stamina, free out of a
  fight), guard raised .45, rope drag .55, wading `wadeK` (>=.55), snare `snareK`, mid-blow `atkWalk` (`catalog.js` ATK_WALK_MELEE/RANGED),
  under a skill `SKILL_WALK` 1 (skill's own `skillMove`), drinking .4, swimming .55/.85.
- **Velocity is set, not integrated:** every walking branch calls `iceStep(dt, vx, vz)`. Off ice its rate is `1 - e^(-40*0)`:
  `k = 1`, so velocity = stick x speed on the frame the key goes down and 0 on the frame it comes up (`stopDistM 0`,
  `t90 16.7 ms` in BASELINE). Only on ice (`ice.js`) is there a lag/glide, which V2 leaves untouched.
- **Heading:** `lerpAng(facing, atan2(mv), 1 - .0001^dt)` = 9.2 /s, so 90 % of any turn takes **250 ms** at any angle (measured), and
  the first frames of a 180 degree turn swing at ~11 rad/s then crawl: it reads as "late then snappy". Same law in `walkOn` (walking through a blow).
- Collision/ground: `Actor.moveBy(dx, dz)` (sub-steps of .6 m, `World.step` slides along too-steep slopes, `World.resolve` pushes out of
  colliders, `pos.y = World.ground`). `vertical()` rides the body over `pos.y` for steps, drops and water (cosmetic; `pos.y` stays the ground).
  `unstick()` (main.js) lifts her out of a trap. Actor pair shoves in `loop()` go through `moveBy` too.
- Dashes/other displacement (all **left as they were**, classified):
  | Kind | Where | Treatment |
  |---|---|---|
  | roll/dodge | `Player.update` `roll` branch, 13.2 m/s x `(1 - roll*.5)`, .38 s, `moveBy` | explicit dash: no smoothing; V2 zeroes walking speed so none rides in or out |
  | skill dashes/leaps/charges | `skillstd.js` `scheduleDash` (`dashStart/Step/End`, `moveBy(dir*step)`), other skills' `skillTick` | explicit dash: untouched |
  | step-in of a blow | `stepD`/`stepEnd` ease in the attack branch | untouched |
  | knockback | `p.knock` vector, decays `.002^dt`, `moveBy` | untouched (identical with V2 on/off, tested) |
  | walking under a skill | `skillWalk` branch, `moveBy(mv*k)` | unchanged speed; V2 only hands the velocity on (`iceV`) so there is no dip after it |
  | teleport/respawn | `g.teleport`, `pos.set`, story scripts | V2 notices a jump > 2.5 m (and a gap > .15 s) and restarts from rest |
  | swimming, mounts (`vehicles.js`), boat | own branches | untouched |
- Stamina, tired, hit stagger (`hitT`), invulnerability: not touched.

## Animation (`js/models.js`)
- Procedural humanoid rig (`makeV`), no authored clips, no mixer: `animateRig(rig, dt, anim)` poses bones every frame from the `anim`
  flags (`moving`, `run`, `speed`, `skill`, `roll`, `block`, `attackT`, `flinch`, ...). Crossfades exist per pose group (`xfMode`/`xfApply`,
  .06-.2 s) and the stride: `gaitPhase()` (round 33) reads the rig's **real** root speed along its facing and advances the cycle so a planted
  foot moves back at exactly the ground speed (leg IK `gaitLegs`); `G.v` is a low-pass of that speed (14 /s), `G.w` fades the IK in/out
  at 9 /s; below .35 m/s or when not `moving` it falls back to a fixed cadence `10*speed`.
- So foot sliding was **already** addressed by round 33 for steady motion. What stayed stiff was the *source*: the root speed went 0 -> 5.4 m/s
  in one frame and back in one, `anim.moving` flipped with the key, and the cadence estimate lagged (G.v 14 /s) behind a speed that no longer
  changed gradually. The animation never had a speed ramp to follow.
- No idle flash on tap (`anim.moving` flips at each press: 5.5 flips/s in the tap script, unchanged by V2; the flip is the key, by design).

## Camera (`main.js`, "camera" block of `loop()`)
- Follow: `followTarget()` sets `tLook = player.pos + .8 up`, `tPos = tLook + camOffset(yawCur)`. When `g.cam.locked` the look point
  chases `tLook` with `1 - e^(-9*cheatSpeed*dt)`, the position is rebuilt from it (stable), so lag is v/9 (sprint ~1 m). Yaw smoothing
  `cameraInput` 14 /s. Dialogue/knight/boss shots (`dialogCam`, `camEase`) override. Shake/impulse (pref `shake`).
- The camera angle, pitch, zoom and yaw are **not touched** by this work. The follow itself is already frame-rate independent; the
  measured jolt at start/stop came from the velocity step feeding it (BASELINE `cameraJolt`: 2708 -> 653 m/s^3 at run).

## Online (`js/online/*`, loaded only online)
- Position is sent, not input: `realtime.js` `readMe()` reads `p.pos`, `p.facing`, and an `anim` word (`walk`/`run`/`idle`/`swim`/`ride`
  from `p.anim.moving/run`) and sends it ~5 Hz (`RT.hz`, fewer when crowded; a beat every 3 s idle), signed, over Supabase realtime.
  Receivers (`avatars.js`) buffer snapshots and chase them with `1 - e^(-18 dt)` and wrap-safe `ry`; remote stride = `gaitPhase` from their own
  root speed. There is **no server-side movement simulation and no speed validation of positions** in this repo (the client reports where
  it is; `hitguard.js` only bounds blows: reach 320 m, rate, knock, caps; `authority.js` is shared-monster ownership). Hence the guardrail
  "do not exceed what the server permits" reduces to: V2 never raises any speed or distance (it only lags the ramp) and never changes
  `pos`/`facing`/`anim` semantics (during a brake `anim.moving` stays true ~100 ms longer, so peers see `walk/run` a moment longer).
- Not changed: prediction/reconciliation do not exist (positions are reported), so there is nothing to reconcile; see ARCHITECTURE.md
  "Not done" for what a future server-authoritative movement would need.

## Root causes of the stiff feel (ranked, with files)
1. **Instant velocity** — `entities.js` `iceStep` (off ice `k = 1`): 0 <-> full speed in one frame, no ramp for the body, the camera or the stride to follow.
2. **Late, one-law heading** — `entities.js` (plain walk and `walkOn`): `1 - .0001^dt` = 250 ms to 90 % at any angle, then 180 degree turns look like a stall.
3. **Stride estimate lag at stops** — `models.js` `gaitPhase` `kv = 14/s`; fine for steady motion, wrong the moment speed changes quickly; `anim.moving` flips with the key so legs fade out (`G.w` 9 /s) while the body is already still.
4. **Camera fed a step** — `main.js` `look.lerp(.., 1-e^(-9dt))` is fine, but integrating a velocity step makes its peak acceleration 45 m/s^2 (run).
Not causes (checked): frame-rate dependence (all `pow(c, dt)`/`exp` forms were already dt-correct), diagonal speed (normalised), input dead time (none), allocation spikes in `Player.update` (.4 ms p50 in the sandbox).

## Measured baseline (60 fps scripted, flat zone; full table in BASELINE.json)
| | old (flag off) | V2 |
|---|---|---|
| first frame displacement, run | 9.0 cm | 1.4 cm (moves on the same frame) |
| run to 90 % speed | 16.7 ms (one frame) | 133 ms |
| stop distance after a run / to 10 % | 0 m / 16.7 ms | .23 m / 117 ms |
| reversal to 90 % | 16.7 ms | 183 ms |
| heading to 90 % of a 90 / 180 degree turn | 250 / 250 ms | 150 / 200 ms |
| camera look jolt at start/stop (run) | 2708 m/s^3 | 653 |
| foot slide while setting off (stride speed vs ground speed, mean ratio) | 0.107 | 0.040 |
| braking: frames gliding > .5 m/s with the legs switched off | 0 (no glide at all) | 0 (legs keep stepping; the last ~5 frames of a brake still show ~.7 m/s stride error) |
| anim moving/run flips per second in the tap script | 5.5 | 5.0 |
Frame time p50/p95: the headless sandbox renders in software (~0.4-1 s per frame), so real-loop frame time says nothing about movement;
`Player.update` itself costs .4 / .6 ms (p50/p95) old and .5 / .7 ms V2.
