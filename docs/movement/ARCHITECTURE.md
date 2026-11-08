# Movement V2 — architecture

## What exists (new code is small and sits on the old seams)
```
input.js moveVector ──► main.js worldMove ──► Player.update(dt, ctl)         (unchanged: intent)
                                                │ walking branches call
                                                ▼
                       iceStep(dt, vx, vz, prof)  ──ice?──► old glide law (ice.js, unchanged)
                                                │ off ice and MV.on
                                                ▼
                       v2Step ─► movement.js groundVel()   velocity curve, exact for any dt
                                                │ moveBy(mean velocity * dt)  ← collision/ground stay authoritative
                                                ▼
                       turnTo(angle) ─► movement.js turnStep()   heading, wrap-safe, rate-capped
                                                ▼
                       mvPost: stride stays up while braking, cosmetic lean (anim.lean), gaitK
                                                ▼
                       animateRig (models.js)  gaitPhase follows the real root speed  ──► sync() / camera / online readMe (unchanged)
```
- `js/movement.js` — flag (`MV.on`), tunables (`MV.cfg`, profiles `ground`, `sprint`, `combat`), pure functions `groundVel`, `turnStep`, `wrapPi`, `kOf`.
- `js/entities.js` — `Player.iceStep` (new `prof` argument and the V2 branch), `v2Step`, `turnTo`, `mvPost`; the two heading lines and the three
  `iceStep` callers choose a profile (`sprint` when sprinting, `combat` when guarding/dragging/walking through a blow, else `ground`).
- `js/models.js` — three small hooks: `st.gaitK` (stride-speed estimate follows a brake), `st.lean` (cosmetic body tilt), nothing else.
- `js/prefs.js` — pref `movementV2` (default true). `js/movementlab.js` — the developer overlay (`?movementlab=1`). `js/main.js` — one line that loads it.

## Layers (brief §3) mapped
- **Intent:** `ctl.move` (unchanged). **Simulation:** `Player.pos` + `iceV` (the velocity V2 owns), `moveBy` collision. **Presentation:** `anim.*`, lean, `rig`.
- Authority is single: `iceV` is the one velocity; the old path writes it too (when the flag is off the very same lines run), so there are never two controllers.

## The law
- Velocity: exponential approach to the stick's velocity `t`: `v' = t + (v - t) e^(-k dt)`; the rate `k = ln 10 / t90` comes from the profile: **accel** (stick with her motion),
  **brake** (stick released, or a slower target in the same line), **reverse** (stick against her motion), **turn** (across it), mixed by the cosine
  between her velocity and the stick. The distance moved in the frame is the integral of that curve, `(t + (v - t)(1 - e^(-k dt))/(k dt)) dt`, so
  it is the same at 24 ... 240 fps for a constant stick (tested to 1e-5 m). Top speeds are the game's own: the stick velocity `t` is computed by the old code.
- Heading: `step = wrap(target - facing) * (1 - e^(-k dt))`, capped at `maxTurn * dt`; `wrap` is `atan2(sin, cos)` (any magnitude, correct at +-PI).
- Walls: a step that moved less than a quarter of what was asked (pressed flat) removes that share of speed; a slide keeps its speed. Teleport: a jump > 2.5 m restarts from rest.
- Dashes/rolls/knockback/skills: not routed through V2 at all; a roll or a non-walking skill zeroes the walking speed, a skill-walk hands its velocity to `iceV`.

## Timestep decision
Fixed 60 Hz stepping (brief §5) was not introduced: the loop's `dt` is shared by ~100 systems, a second timeline would put her behind monsters and
hit detection. V2's math is exact per frame, so the observable result of a fixed step (same distances at any fps) is achieved without touching the loop.
`dt` is already clamped to 1/20 s.

## Not done (and what each would need)
- **Flight/gliding/hover:** the game has wings as a cosmetic hover (`rig.hovering`, `hoverRig`), mounts (`vehicles.js`) and boats; no flight controller. Needs a design decision from Roy before any flight mode.
- **Foot IK on slopes/stairs, secondary motion (hair/cloth/wings), pivot clip set:** `gaitLegs` already places feet by IK on slopes; hair/cloth chains exist (`wind.js`, round 33). No new IK or physics was added.
- **Online prediction/reconciliation:** the online model reports positions (no server simulation), so there is nothing to reconcile. If movement ever becomes
  server-authoritative: send inputs with sequence numbers, run `groundVel`/`turnStep` (they are pure and dt-exact) on the server with the same profile, reconcile with a
  bounded visual offset, and add speed validation next to `hitguard.js`. Remote smoothing (`avatars.js`, 18 /s) was left as it is.
- **Per-class/skill locomotion policies (brief §12 data table), upper/lower-body layers, 8-way strafe clips:** profiles `ground/sprint/combat` exist; per-skill `locomotionPolicy` was not
  written because skills already carry their own `skillMove`/walk rules. The procedural rig has no strafe clips.
- **Camera:** angle, pitch, zoom, yaw untouched by order of Roy. Follow smoothing unchanged: it was already dt-exact and stable; V2 removes the velocity step that fed it.
