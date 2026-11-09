# Keybind conflict matrix (Mouse movement mode)

Source: `js/keys.js` `DEFAULTS` at `c723fb9` plus the listeners in `input.js`, `online/playermenu.js`, `waypoint.js`, `ui.js`. "Camp" = campaign, "On" = BETA ONLINE.

## Inputs involved in this change

| Input | WASD mode (default, unchanged) | Mouse mode (new) | Conflict? |
|---|---|---|---|
| **RMB on the canvas** | Guard (`Mouse2` = block, hold) | **MoveTo** (single press); never Guard | the binding moves, nothing else uses it |
| RMB on another player (On) | player menu (`playermenu.js`, capture phase) | player menu (it takes the click first: the UI consumes it) | by design |
| RMB on a HUD box / window / overlay | nothing (never reaches the canvas; satchel has its own context menu) | nothing: no world command | none |
| RMB in the world map | sets / clears the map mark | same (full-screen overlay, not the canvas) | none |
| LMB | strike, advance dialogue, talk to the NPC under the cursor | unchanged | none (out of scope) |
| MMB / Mouse3 / Mouse4 | unbound | unbound (can be given to Guard in the Keys window by the player) | none |
| W A S D, arrows | walk | **no longer walk** (`input.keyMove = false`); still lit on the keyboard window; nothing else is on them | WASD-as-movement removed by request |
| Space | roll | roll (unchanged) | none |
| Left / Right Shift | sprint (hold) | sprint (hold), applies to the navigation | none |
| **L** | Guard (hold) | **Guard (hold)** | the Guard key |
| **G** | Camp: **unbound** (but 3rd in the new-skill key pool `FREE_KEYS`); On: **Guild window** | same | **G is NOT free**: not used for Guard |
| J | attack | attack | none |
| T | interact | interact | none |
| Q E R F X Z | skills | skills | none |
| 1 2 | potions | potions | none |
| H M I Tab K U P O B | whistle, map, satchel, satchel, skills, quests, pause (On: party), stats (On), friends (On) | unchanged | none |
| Ctrl-left | x1.5 | unchanged | none |
| `` ` `` | camera centre | unchanged | none |
| Enter / chat | open chat (On) | unchanged; RMB with a text field focused does nothing | none |
| Escape | pause | unchanged | none |
| Emotes | there are none | -- | none |

## Is G free? Contexts checked

| Context | Result |
|---|---|
| Campaign default table | unbound; **but** first-choice pool for a learnt skill's key (`FREE_KEYS`: C V **G** B Y U O N 3..0 H) and `SHIELD_KEYS` migration list (L U O N B **G** Y). A saved `KeyG` skill binding is possible. |
| Online default table | `guild` (`SOCIAL_KEYS`). Never handed to a skill online. |
| Chat | typing in the chat field ignores all game keys (`input.js typing()`), so `G` there is a letter, not an action. |
| Map | the map window does not bind `G`. |
| Emote | no emote system. |
| Interactions | `T` / `E` style: not `G`. |
| Verdict | **Do not reassign G.** It would displace the guild window online and pollute the skill key pool in the campaign. |

## Guard proposal (for Roy's approval; implemented as the default behaviour of Mouse mode)

| | Proposal |
|---|---|
| Key | **`L` (hold)**, which is already Guard (`block`) today (round 33: next to `J` strike). No key is displaced, nothing is rebound, the saved key table is untouched. |
| Handler | unchanged: action `block` -> `input.blockHeld` -> `ctl.block` -> `Player` (animation, stamina, guard hit recoil, networking via the pose). |
| Semantics | down = raised, up = lowered; `blur` (window loses focus) clears `blockHeld`; switching Mouse <-> WASD clears it and the `Mouse2` code. |
| Alternatives the player may choose | any free key in Settings > Controls > Keys, Mouse3 / Mouse4 (unbound). |
| If the player had moved `block` off every keyboard key | Guard is then only on the right button, which Mouse mode uses for movement: the notice shows `—` for the Guard key and the Keys window is where to give it a key. No key is stolen automatically. |
| First-use notice | `RMB — Move | L — Guard | Space — Roll | Left Shift — Sprint` (the Guard key shown is the player's actual one), he / en / es. |
