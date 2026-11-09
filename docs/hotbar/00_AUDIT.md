# Hotbar / drag-and-drop audit (Roy 09.11)

Request: skills, potions and everything usable must be draggable, onto the bar's slots and onto the keys of the open keyboard
view; reset potions must not go on the bar; the default (system) actions (roll, sprint, guard ...) too.
Scope of this audit: the code as it stood at `babea91` (master), before `js/dragdrop.js` / `js/quickbar.js`.

## 1. What "the bar" was

| Piece | Where | Content | Key |
|---|---|---|---|
| Skill places | `#skillbar .skslots`, `ui.js setSkills/layoutBar`, `main.js barSlots()` | `hero.slots[i]` (a skill id, `null` for the first six), place 3 = the ultimate | `skillN` action in `keys.js` (Q E R F X Z by default) |
| Potion keys | `#skillbar .slot.potion` (2 of them) | HP and MP: `keyPotion(kind)` = the best tier she carries (`potions.js bestPotion`) | `potion0` / `potion1` (1 / 2) |
| Touch arc | `#touch .tb` | places 0 1 2 + ult, two potions | on screen; the desktop bar is hidden under `#ui:has(#touch)` |

Nothing else could sit on the bar: no EXP potion, no map or scroll, no default action (roll, sprint, guard ...). The two potion
slots always meant "the best draught of that kind"; there was no way to choose.

## 2. Key bindings and the keyboard view

* `js/keys.js`: one table `KeyboardEvent.code -> action` (plus `Mouse0..4`). `ACTIONS` (move, sprint, dodge/roll, attack, block/guard,
  interact, camera centre, whistle, map, inventory, skills, quests, stats/party/guild/friends online, pause, fast) and a Proxy that
  invents `skillN`. `keys.place/clear/reset/load/toJSON`. `LOCKED` (Esc, Enter) and `BROWSER` (F5 F11 F12) never bind.
* `js/keyboard.js` (opened by Settings > Controls, the pause menu, and BIND in the skills window): the drawn keyboard + mouse, the
  tray of actions that have no key. Click a key to lift its action, click (or press) another key to put it there; a skill can be
  lifted from BIND (`pickSkill`). **No drag at all.**
* `main.js bindSkill(id, code)`: puts a learnt skill on a key (its place moves with it; the key's old action goes to the tray).

Persistence: `keys.toJSON()` is saved by `main.js keysChanged` (`save({keys})`: the player's own settings, `save.js PLAYER_FIELDS`)
and, online, passed to `online/play.js onlineSave(..., {keys})`. `hero.slots` rides the hero JSON of the world save
(campaign slot / online `save_character_world`), so a skill's place is part of the character, a key is part of the player.

## 3. Items: potions, the Use tab, the satchel

* `weapons.js ITEMS`: `kind: 'potion'` (20 draughts, `exp_potion`), `usable: true` on maps/scrolls (`treasure_map`, `lore_scroll`, the torn chart),
  `lethe_water` (online, `kind: 'key'`, `usable`, `lethe: true`: **the only reset item that exists**), quest items, keys, trophies, coins.
* `satchel.js tabOf`: usable -> the Use tab. `main.js invOpts.onUse` does the use; `usePotion(kind, id)` drinks a given tier.
* HUD potion keys: `keyPotion` + `consume('potion0'/'potion1')` in the frame loop.

## 4. Existing drag and drop

* `ui.js dndDown/dndMove/dndUp` (satchel only, pointer events): a weapon/gear card onto its worn slot, a worn piece back to the bag,
  an item card onto the world (toss), the trade window (`ui.invHook`). Ghost icon, `.dropok/.dropover/.dropno`. No Escape, no bar.
* `winmgr.js makeDraggable`: windows by their title bar (buttons never start a drag).
* Nothing else: skill nodes, skill loadout row, HUD slots, key caps, tray chips were click-only.

## 5. Input and the world

* `input.js`: the canvas `mousedown` is the only mouse path into the game (a press on the HUD or a window never reaches it); `mouseup` only
  releases a key that was pressed. `clickmove.js` (RMB click-to-move) reads the canvas as well. A drag that starts and ends on UI is
  therefore invisible to the world; the new layer additionally eats the `click` that ends a drag.
* `gamepad.js`: focus navigation inside the top window; A presses the focused button, X = context menu (the satchel's discard), Y = info.
  The HUD bar is not reachable while a window is open, so pads use the keyboard window (BIND) as their way to place things.

## 6. What was draggable before / after

| Thing | Before | After |
|---|---|---|
| Skill (tree node, loadout row) -> bar slot / key | no (BIND + click) | yes |
| HP/MP/buff potion, scroll, map -> bar / key | no | yes |
| Default action (roll, sprint, guard, ...) -> bar / key | key-to-key by click only | yes, from key caps, tray, and an "All actions" palette |
| Bar slot -> bar slot (swap) / off the bar (clear) | no | yes |
| Reset potion, quest item, equipment, mount, material, coin | n/a | refused: shake + "Cannot be placed on the bar" |
| Gear/weapon/toss drags in the satchel | yes | unchanged (and Escape now puts a card back) |
