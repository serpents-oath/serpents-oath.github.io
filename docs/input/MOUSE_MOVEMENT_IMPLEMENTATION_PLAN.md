# Mouse movement: implementation plan and what was built

Roy 08.11. Audit: `MOUSE_MOVEMENT_AUDIT.md`. Keys: `KEYBIND_CONFLICT_MATRIX.md`. Results: `MOUSE_MOVEMENT_TEST_RESULTS.md`.

## Design in one paragraph

A new pref `controlMode` (`'mouse'` default since Roy 09.11 | `'wasd'`) is a **movement scheme of the Mouse and keyboard control mode**. In `'wasd'` nothing new
runs. In `'mouse'`: WASD/arrows stop walking her; a **right-click (single press) on the ground** is `MoveTo`. The click is picked on the
**terrain height function**, validated (small snap only), planned (straight walk, else one bounded A*), then **followed by feeding the
game's own walk** (`ctl.move`) every frame, so Movement V2's acceleration, turning, sprint (Left Shift), rolls (Space), wading, slope
sliding, collision and animation are exactly the keyboard's. The right button no longer raises the shield there; **Guard stays on `L`**
(it already is). Online: nothing new is sent (her position goes out on the existing 5 Hz pose sync).

## Files

| File | Change |
|---|---|
| `js/clickpath.js` (new, pure) | `marchGround` (camera ray vs. heightfield), `validateDest` (snap <= 1.2 m), `planPath` (straight line, else A* on a 1 m grid; caps), `Nav` (follower: waypoints, arrival radius .32 m, slow-down ramp, stuck watchdog, 2 repaths), `Throttle` |
| `js/clickmarker.js` (new) | the destination marker, redrawn in the game's pixel-art look (see below); one pooled instance + a refusal cue |
| `js/clickmove.js` (new) | `ClickMove` controller (hook for the right button, gating, picking, planning, cancel rules, per-frame `ctl.move`), `worldProbe` (the game's own rules as the planner's probe), Settings row, first-use notice, `mouseModeOn()` |
| `js/input.js` | `input.keyMove` (false = WASD/arrows do not walk), `input.rmbHook` (mousedown button 2 asks the hook first; true = not the Guard). Everything else untouched |
| `js/prefs.js` | `controlMode` + `DEFAULT_CONTROL_MODE` + `CONTROL_MODES` |
| `js/main.js` | one import, `g.clickMove = new ClickMove(...)`, one call `g.clickMove?.frame(dt, ctl)` before `p.update`, the Settings slot |
| `tests/mouse_move.mjs` | unit + live tests |
| `docs/input/*`, `Documentation/CHANGE_LEDGER.md` | docs |

No server, SQL, message, save-format, key-table or BUILD_ROUND change. The camera (yaw PI/4) is not touched.

## Enable / default / roll back

- **Player:** Settings > Controls > *Movement: WASD / Mouse (right-click to move)*; persisted in `so_prefs.controlMode`.
- **One page (tests):** `?mouse=1` (on) / `?mouse=0` (off) override the pref. `?mousehold=1` turns on RMB-hold retargeting (<= 4 Hz; off by default).
- **The default:** `js/prefs.js` `DEFAULT_CONTROL_MODE = 'mouse'` (flipped by the coordinator after Roy tried it). Set it back to `'wasd'` to roll back (a stored choice still wins).
- **Roll back:** pick WASD (instant, no reload), or leave the constant. `?mouse=0` forces it.

## Click-to-move rules

1. **Gate.** Only a single RMB press on the canvas, in `play`, no cutscene, alive, on foot, no text field focused, nothing under the pointer but the canvas (`overUI`), no full-screen menu, no dialogue. Anything else: nothing happens (the UI consumed it). The browser context menu is prevented on the canvas only (already was).
2. **Pick.** The active camera's ray over the canvas rectangle (scale/DPI cancel out), marched at 0.75 m steps against `world.ground` and bisected 14 times. Roofs, trees, NPCs are never tested.
3. **Validate.** The point must be standable (`inBounds`, water <= 0.35 m, not in a collider, not a cliff face (gradient <= `climb`), realm not blocked). If not: a **snap of at most 1.2 m** (rings at .4/.8/1.2 m), else **refused**: a restrained muted ring cue (160 ms), no destination. No "nearest open spot" search beyond that, so nothing jumps across a wall.
4. **Plan.** Straight line when every 0.4 m sample is walkable (almost every click, no search at all, ~0.1-0.6 ms in game). Otherwise **A\*** on a 1 m grid inside the start-goal box + 12 m + 25% of the trip (max 96 x 96 cells), 8-neighbour, no corner cutting, edges validated with `World.walkable`, **caps: 6000 nodes, 8 ms** (clock checked every 128 nodes), then pulled taut by line of sight (also inside the clock). Beyond the caps = **refused** (never a partial route). Click distance cap 90 m. Swimming: a straight line out.
5. **Follow.** Each frame `Nav.step` returns a unit direction and a pace fraction; `ctl.move` = direction x pace. Pace is 1 until the last 1.15 m, then eases to >= 0.32; Movement V2 turns that into a smooth stop; arrival radius **0.32 m**, then the walk animation stops by itself. Sprint (held Shift) and rolls (Space) are the keyboard's. The roll direction is the walking direction, as with WASD. Fixed rates: the distance is frame-rate independent (V2 integrates analytically; `dt` is capped at 0.1 s for the timers).
6. **Stuck / dynamic obstacles.** If she is really walking (`anim.moving`) for 0.55 s and moved < 0.1 m: **repath** (at most 2 per destination), then give up and fade the marker. A hard 40 s limit.
7. **Supersede + throttle.** A new click replaces the destination and restarts the one marker. Clicks are throttled to one **plan per 90 ms**; inside the gap only the *last* click is kept and planned when it ends (a spam is one plan, the last intent wins). Optional hold retarget `?mousehold=1`: <= 4 Hz.
8. **Cancel** on: death, cutscene, dialogue, teleport (> 5 m jump in a frame), realm change, mount/boat, stick/pad use, mode switch, `blur`, tab hidden.
9. **Mode switch** (and boot): destination dropped, marker hidden, `blockHeld` and the `Mouse2` code cleared (no stuck Guard), `input.keyMove` updated, first-use notice (once per browser, `so_mm_notice`).
10. **Mounts and boats keep the keys** (`keyMove` is true while mounted / sailing): they have their own speed tiers and rules; making them click-driven is out of scope. Documented, not hidden.
11. **Keyboard-only and Controller control modes and touch** never see any of this (`mouseModeOn()` needs Mouse and keyboard, no touch).

## The marker (not the raw picture)

The reference (`skillrefs/Golden_Amber_Destination_Marker.png`, untouched) is a glossy golden double chevron over broken concentric rings with a glow and square sparks. It is **redrawn** in the game's own look, as marks.js draws its gold marks:
- the **chevron**: a hand-built pixel sprite (`CHEVRON_ART`, 11 x 10 cells, nearest-neighbour), two stacked V's in marks.js's gold palette (`#fff1a0 #ffd23e #f7a823 #d9711a #9c3f1c`, ink `#7a3418`), lit on the left arm, shaded on the right, with the quest arrow's ink rim; it points down into the spot and **is 0.6 m wide and hovers 0.3 m** above it with a tiny bob;
- the **rings**: a 16 x 16 pixel texture (an outer ring of eight dashes with dim studs in the gaps, an inner ring, a faint amber floor, a four-point glint) on a **terrain-conforming patch**: 8 x 8 quads, every vertex at `world.ground + 4 cm`, so it is neither floating nor buried on a slope; polygon-offset against z-fighting;
- **size**: ring 1.07 m across, chevron 0.8 m wide (bigger and brighter at Roy's request);
- **timeline** (Roy 09.11: the marker must NOT stay after a click): spawn pulse **100 ms** (grows a little past size and settles) -> quick fade-away **200 ms** -> gone; about 300 ms in all. There is no linger and no dim "on the way" ring: it is never visible while she walks, and arrival or a cancel hides it at once. The same pooled instance restarts on a new click. Reduced motion (`prefers-reduced-motion`; the game has no pref of its own): no pulse, no bob, the same fade;
- **one pooled instance** (a group of 2 children) + one pooled refusal cue; never more objects however many clicks. It is purely local: it makes no network traffic.

## Settings UI and notice

Settings > Controls (in the game, not on the home screen: its picture is laid out to the pixel) gets one row: `Movement: WASD` / `Movement: Mouse (right-click to move)` (he / en / es), a flip button like the other settings, with a help line naming the Guard key. Turning Mouse on shows once: `RMB — Move | L — Guard | Space — Roll | Left Shift — Sprint` (he / es translated; the Guard key shown is the player's real one).

## Rule-zero list (existing behaviour that changes, only when Mouse is chosen)

1. In Mouse movement mode WASD and the arrow keys **do not walk** (asked for). They are still keys on the keyboard window; nothing else was on them.
2. In Mouse movement mode the right button is **not** the Guard (asked for; Guard stays on `L`). In WASD mode it is, as always.
3. In Mouse movement mode the right button on the canvas moves her; on another player (online) it still opens the player menu.
4. Mounts and boats still steer with the keys in Mouse mode.

With `'wasd'` selected nothing in the game behaves differently, apart from one added Settings row.

## Left out

Click-to-move for mounts / boats / flight; click-to-attack or click-to-interact (LMB untouched); a persistent path preview line; a hotbar for Mouse4/5; storing the Guard binding as a separate profile in the key table (not needed: it is unchanged); a settings option for the arrival radius; touch / pad (unchanged); a navmesh; moving the default (Roy decides).


## Clicks on a monster or a person (Roy 09.11)

Only empty walkable ground gets the walk and the marker. In Mouse mode `ClickMove.targetUnder()` asks hover.js (the same answer the sword / speech-bubble cursor uses, `hover.state` foe / npc) and, when that has not looked yet (unarmed, a stale frame), checks for a foe within ~34 px of the click on the screen. If there is one, the hook returns false: no plan, no marker, and the right button goes on as in WASD mode (the game's own handling; the cursor over a monster is unchanged because hover.js is untouched). Online, RMB on another player still opens the player menu first (capture phase).
