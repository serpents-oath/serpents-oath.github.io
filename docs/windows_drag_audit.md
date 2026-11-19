# Windows drag audit (branch `dragall`, Roy 19.11)

Roy: "we agreed that ALL windows in the game can be moved; it didn't happen even though we said it did."

Every in-game window, panel and dialog, campaign and online, with whether it could be dragged by its head before this branch
(master `a381400`) and after. Every window that is a window (a frame with a head) is now moved through `js/winmgr.js`
`makeDraggable`, the same way the windows that already moved do it: dragged by the head (buttons, fields and sliders in the
head never start a drag); brought to the front on a click; kept on screen; it snaps to the other windows / the screen edges /
an 8 px grid (Alt: free); the spot she dragged it to is remembered per window for 10 minutes, after that it opens where it
always opened; Escape closes the frontmost one through the same chains as before. Look, size, content and default position
are unchanged. Checked by `tests/windows_drag.mjs` (real mouse drags on each window's head in headless Chromium).

## Windows

| Window | Where (code) | Head it is dragged by | Before | After |
|---|---|---|---|---|
| Satchel (inventory, with her figure / worn slots side panel = the campaign "character" view) | `ui.js` openInventory | `.invhead` (title row) | **no** | yes |
| Satchel docked beside a shop / the trade window | `shopdock.js`, `online/trade.js` | `.invhead`: drags the pair (the host window and the satchel follow together) | **no** | yes |
| Skills window (K), campaign and online (job tree view inside it) | `ui.js` skills | `.whead` | yes | yes |
| Quest log (U) | `questlog.js` | `.whead` | yes | yes |
| Quest tracker (HUD list, passive) | `ui.js` tracker | the whole panel | yes | yes |
| Quest offer scroll | `ui.js` questOffer | rods / title | yes | yes |
| Shop (weaponsmith, armourer, priest, trader...) | `ui.js` openShop | `.shead` | yes | yes |
| Sell window | `sellwin.js` | `.sphead` | **no** | yes |
| Fusion (alchemist) | `fusion.js` | rods + title (`.kicker`) | **no** | yes |
| Craft window (artificer / hidden forge, online) | `online/craft/window.js` | rods + title (`.kicker`) | **no** | yes |
| Key-binding window | `keyboard.js` | `.invhead` | yes | yes |
| Settings / pause menu (incl. Translate, sound, display, camera, controls tabs) | `main.js` togglePause -> `ui.overlay` | title `h2` | **no** | yes |
| How to play | `main.js` showHowTo -> `ui.overlay` | title `h2` | **no** | yes |
| Skills how-to | `main.js` -> `ui.overlay('skillhow')` | title `h2` | **no** | yes |
| Controls picker | `controls.js` -> `ui.overlay('ctlpick')` | title `h2` | **no** | yes |
| Mount note | `vehicles.js` -> `ui.overlay('mounthelp')` | title `h2` | **no** | yes |
| Second Oath (online) | `online/jobsui.js` -> `ui.overlay('secondoath')` | title `h2` | **no** | yes |
| Lethe question (online) | `online/jobsui.js` -> `ui.overlay('letheask')` | the frame (it has no title; its buttons never drag) | **no** | yes |
| Job tour (online) | `online/jobtour.js` -> `ui.overlay('jobtour')` | title `h2` | **no** | yes |
| Report a bug | `bugreport.js` | title `h2` | **no** | yes |
| Knucklebones (astragaloi) table | `astragaloi.js` | title `h2` | **no** | yes |
| Stats window (O, online) | `online/statswin.js` | `.whead` | **no** in practice: only the first head was hooked, and the window redraws its head (on the server's answer right after it opens, and on every click), so it stopped moving at once | yes (each new head is handed over) |
| Party / Guild / Friends windows (P / G / B, online) | `online/social/windows.js` | `.whead` | yes | yes |
| Guild emblem editor | `online/social/emblem.js` | `.whead` | yes | yes |
| Party frame (HUD, passive) | `online/social/partyframe.js` | its head | yes | yes |
| Account bank | `online/bank.js` -> `inspect.js` gameWindow | `.whead` | yes | yes |
| Trade window | `online/trade.js` -> gameWindow | `.whead` | yes | yes |
| Player Info / equipment windows | `online/inspect.js` gameWindow | `.whead` | yes | yes |
| Dungeon info / reward, party-quest read / quiz / choice | `online/dungeons/ui.js`, `pq.js` -> gameWindow | `.whead` | yes | yes |
| /cmd window (GM) | `online/gmcmd/panel.js` | `.whead` | yes | yes |
| Master's demonstration bar (Prote) | `online/startisle/masterdemo.js` | title `h2` | **no** | yes |

## Not windows to drag (left as they are)

| Element | Why it stays |
|---|---|
| World map (M) | Full screen (`.mapframe` fills the screen). |
| Death screen (`gameover`) | The whole screen's moment, centred; the test checks it does not move. |
| Loading screen, home screen, character select (sanctuary), character creator | Full-screen screens before play. |
| Cutscene narration / chapter card / job trailer (`#narr`, `#card`, `#jt`) | Cinematics. |
| HUD: portrait and bars, skill bar, minimap, objective, ferry HUD, dungeon objective, boss bar | The HUD itself. |
| Chat (log and the Enter line, whispers in it) | Part of the HUD on the left: no frame and no head. A head would change its look: ask Roy. |
| NPC dialogue box (`#dialog`) | Subtitle-style box at the bottom with no head (only the speaker's name tag); a click on it advances the talk. Ask Roy if he wants it movable. |
| Toasts, notes column, first-time tips, invite / trade-request cards, update notice | Notifications, not windows. |
| Hover cards (item, skill, map tips), right-click player menu, map waypoint popup, confirm boxes inside a window (shop question, discard / toss, GM confirm) | Pop-ups tied to the thing they belong to (they open at it, or over their own window). |
| Gamepad menu (`#padmenu`) and on-screen keyboard | Controller-only, full-height drawer / keyboard driven by the stick. |
| Perf HUD (F3), network diagnostics, movement lab, SFX lab | Developer overlays. |
| Forum | Not in the game (the website). |
