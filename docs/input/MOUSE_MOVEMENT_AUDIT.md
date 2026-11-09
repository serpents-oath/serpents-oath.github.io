# Mouse movement: audit (Phase A, done before any edit)

Branch `mouse48` from master `c723fb9`. Roy 08.11: "I want the keyboard-and-mouse option to be a bit more extreme: movement WITHOUT AWSD.
Movement becomes mouse-only." Brief: `skillrefs/SerpentsOath_Mouse_Movement_Only.md`. Everything below was read from the code at `c723fb9`.

## 1. Input pipeline today

| Piece | File | What it does |
|---|---|---|
| Key / button table | `js/keys.js` | `DEFAULTS`: code -> action. WASD and the four arrows = up/left/down/right; `ShiftLeft/Right` = sprint; `Space` = dodge (roll); `KeyJ` attack; `KeyL` block; `KeyT` interact; `Mouse0` = attack, `Mouse2` = block (`MOUSE_DEFAULTS`, Roy 06.11); skills Q E R F X Z; potions 1/2; `H` whistle, `M` map, `I`/`Tab` satchel, `K` skills, `U` quests, `P` pause (online: party), `Ctrl-left` x1.5, `` ` `` camera centre; online adds `O` stats, `P` party, `G` guild, `B` friends. `Escape` and `Enter` are locked. |
| Keyboard + mouse listeners | `js/input.js` `initInput(canvas)` | `keydown/keyup` on window (ignored while typing in a field or in a focused window's own keys), `mousedown` on the **canvas only** (`Mouse0..4` -> the key table, so a click on a HUD button or window never reaches it), `mouseup` on window, `contextmenu` + `auxclick` prevented **on the canvas only**, `blur` clears keys + `blockHeld` + a wind-up. |
| Movement vector | `js/input.js` `moveVector()` | WASD/arrows + `input.stick` (touch) + `input.padStick` (gamepad), normalised. `main.js worldMove()` turns it by the camera yaw (fixed PI/4) into a world vector, which becomes `ctl.move` for `Player.update`. |
| Control mode | `js/controls.js` | `mouse` (Mouse and keyboard: blows turn toward the cursor), `keyboard` (no mouse), `pad`. Stored in `so_ctl` (online also `g.flags.ctl`). |
| General prefs | `js/prefs.js` (`so_prefs`) | camLock, camSpeed, fps, pad options, `movementV2`, ... No reduced-motion pref exists. |
| Settings UI | `js/main.js` (pause > Settings, `pane('controls')`) | Keys window button, control-mode tiles (`ctlRow`), controller button/diagram, pad settings. |
| Gamepad | `js/gamepad.js` | writes `input.padStick`; unchanged by this work. |
| Touch | `js/input.js buildTouch` | virtual stick -> `input.stick`; unchanged. |

## 2. What the mouse buttons do today

| Button | Today | Where |
|---|---|---|
| LMB (canvas) | strike (`Mouse0` = attack, held = charged blow) **and** advances dialogue **and** `lmb` edge: a click on a town NPC under the cursor (hover.js) talks to them | `input.js`, `main.js` (`hoverTalk`) |
| RMB (canvas) | **Guard** (`Mouse2` = block, held). Online: `js/online/playermenu.js` takes the right button first (window capture phase) when it lands on **another player** and opens the player menu (and releases the guard) | `keys.js`, `input.js`, `online/playermenu.js` |
| RMB (world map view) | sets / clears the player's own map mark (`js/waypoint.js`) | the map is a full-screen overlay: not the canvas |
| RMB (satchel) | item context action | `ui.js` |
| MMB / Mouse3 / Mouse4 | unbound; default prevented on the canvas | `input.js` |
| Wheel | zoom, only over the canvas with no full-screen menu open | `input.js` |
| Mouse at the window edge | pans the camera when `camLock` is off | `main.js edgePan` |
| Mouse position | aims blows and skills in Mouse and keyboard mode (`js/mouseaim.js`: `overUI`, `groundAt`, aim mark) | `mouseaim.js` |

## 3. Is `G` free? (decided by the audit)

**No.** See `KEYBIND_CONFLICT_MATRIX.md`.
- **Online:** `G` is the **Guild window** (`SOCIAL_KEYS`, `keys.js`).
- **Campaign:** unbound by default, but it is the 3rd key of `FREE_KEYS`: the pool a newly learnt skill takes when its default place is full (`freeKey`). Giving it to Guard would silently strand future skill placements, and the same table is saved per player (a saved `KeyG` skill would be displaced).
- Chat (`Enter`), map (`M`), emotes (none exist), interactions (`T`) do not use `G`; typing in a field ignores every key.

Per brief section 0.5 ("if G is occupied do not steal it"): **no key is displaced.** Guard already has a free, ergonomic, rebindable **keyboard** key, **`L`** (since round 33: "the shield moved K -> L, beside J"). So in Mouse movement mode the right button simply stops being the Guard binding and **Guard stays on `L`** (same action name `block`, same handler `input.blockHeld` -> `ctl.block` -> `Player`, hold semantics and the blur release as before). In WASD mode RMB stays Guard. The Keys window can still put Guard on Mouse3 / Mouse4 (they are unbound), as an alternative the player chooses.

## 4. Movement pipeline

`main.js` loop -> `ctl = { move: worldMove(), attack, dodge, block: input.blockHeld, aim, sprint: held('sprint') || input.sprintHeld, ... }` -> `Player.update(dt, ctl)` (`js/entities.js`):
- walking: `sp = speed * speedK * (block .45 | sprint 1.65 | drag .55) * wadeK`, `iceStep(dt, mv.x*sp, mv.y*sp, prof)` -> **Movement V2** (`js/movement.js`): an exponential velocity approach (accel/brake/reverse/turn), analytic so the distance is frame-rate independent, and a turn-rate-capped heading. **`ctl.move`'s magnitude scales the speed** (a half stick is a half pace): the property click-to-move uses for a smooth stop.
- every step goes through `Actor.moveBy` -> `World.step` (slides along a too-steep slope) -> `World.walkable` -> `Collide.resolve` (circles and rotated boxes in an 8 m hash) -> `ground(x, z)`.
- roll: `ctl.dodge` while `rollCd <= 0` and stamina; direction = `ctl.move` if moving else facing. Blocked by the same state checks as always. Cutscenes and death give `ctl = null`.
- `unstick()` (main.js): 3 different push directions for 1.5 s at the same spot sets her aside. One steady direction never triggers it.
- mounts and boats take `ctl.move` in `vehicles.js ride/sail` (their own speed tiers by magnitude).

## 5. Path / collision facilities that exist

| Facility | Where | Use |
|---|---|---|
| `world.ground(x, z)` | `overworld.js` (chunk heightfield + `terrain.deckAt` bridges/docks; a realm's own) | the height function: picking, marker placement |
| `world.depthAt / waterLevel` | `overworld.js` | water refusal |
| `world.walkable(actor, ox, oz, nx, nz)` | `overworld.js` | bounds, town edge (monsters), wade depth, slope (`climb` 1.35), realm blocked |
| `world.step()` | `overworld.js` | slide along slopes: the "sliding" a click walk reuses by feeding the real walk |
| `world.collide.blocked(x, z, r)` | `collide.js` | trees, walls, houses (circles/boxes in a spatial hash; `off` = doors) |
| `world.realm.blocked/ground/inBounds` | caves, Underworld, isle | the same calls through `walkable` |
| `world.inBounds` | `overworld.js` | map edge |
| roads | `terrain.js roadAt` | cosmetic/footstep only: **no road graph, no cost map** |
| **grid / navmesh / pathfinder** | **none** (grep: no A*, no navmesh; monsters steer straight and slide) | -> this change adds a small bounded one (`js/clickpath.js`) |

## 6. Picking facilities

`mouseaim.js groundAt(camera, mx, my, y)` intersects a **flat plane** at the player's height (fine for aiming, wrong for clicking a hill). `hover.js` picks NPCs/monsters by capsules. There is no terrain ray-march: click-to-move adds one (`marchGround`: step along the camera ray, bisect against `world.ground`). Decorations, roofs and NPC models are never tested (the ray is tested against the height function only). `mouseaim.overUI(x, y)` (`elementFromPoint` is not the canvas) is reused for "UI consumes the click first".

## 7. Online authority and movement sync

- **Position is client-predicted and broadcast**: `js/online/realtime.js` sends the player's pose on the one websocket at `RT.hz` = 5 Hz while moving (lowered by the nearby-player budget, 2 Hz floor; 1 Hz beat when still); other clients interpolate with a ~260 ms delay. It samples the Player's actual position/facing/anim; it does **not** know what produced the movement (key, stick or click).
- The server never receives per-input movement; there is no movement table in Postgres. EXP/items/coins/stats are server-side (RPCs); position is not authoritative.
- Therefore click-to-move "reuses the existing position sync": it only changes the **source of `ctl.move`**. No new message type, no DB write, no per-click traffic. A click spam can only change the destination (throttled locally anyway). **No server change is needed.**
- Monster authority (`online/authority.js`) is about shared monsters, unrelated.

## 8. Risks found

1. `playermenu.js` consumes RMB on another player (online): in Mouse mode that click opens the menu, it does not move. Kept (the UI consumes the click first).
2. The scene has no navmesh: a click behind a wall is solved by a bounded A* or refused.
3. `Player.update` multiplies speed by `|ctl.move|`: the arrival ramp relies on it; sprint/rolls/guard slow-down are unchanged.
4. Mounts/boats read the same `ctl.move` but with their own speed tiers and no pathing rules: kept on the keys (documented, see the plan).
5. The key table is a per-player save (`keys.toJSON`): nothing in it is changed by this work (Mouse2 stays `block` in the table; Mouse mode just does not use it).
