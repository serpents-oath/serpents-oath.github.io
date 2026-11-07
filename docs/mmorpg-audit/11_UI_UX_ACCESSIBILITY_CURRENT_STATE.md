# 11 HUD, inventory, skills UI, accessibility - CURRENT STATE

Audited: master a14f652 (code reading + one headless run, see section 7). Not re-audited: playtest2 (dash / attack VFX), multihit (damage numbers in columns), isle2 guides, jobtrailers. Layout is never mirrored by language (CLAUDE.md standing rule): this audit does not propose mirroring.

## 1. Screens inventory (EXISTS unless noted)

| Screen / element | Where | Notes |
|---|---|---|
| Launcher login / mode choice (Campaign / Online) | `launcher/app/ui/*`, `js/home.js` (`#title.home`) | Google + e-mail sign-in only (CLAUDE.md); Campaign/Online selection preserved |
| Temple of character selection, five slots, creator | `js/home.js`, `js/online/creator.js`, `js/online/selectposes.js`, CSS `#title.sanct` | slot = the hero on its plinth, "no frame" (Roy 27.10 item 4): a deliberate design |
| HUD (stats plate + skill bar + quest panels + minimap + clock + notes) | `js/ui.js`, `js/hudopts.js`/`hudopts.css` | five+ looks; `HUD_DEFAULT = 8` ("option 8 is the right one", Roy 31.10); `?hud=0..8` |
| Skill hotbar | `js/ui.js`, `js/skillui.js`, `js/rpg.js` slots (unlimited keyed places, ultimate on place 3 = F) | key labels from `keys.js` |
| Skill window / tree (K) | `js/skilltree.js`, `js/online/jobtree.js`, `jobtreeui.js`; v2 `js/skillsv2/*` (flag off) | draggable window id `skills` |
| Buffs / debuffs | `js/skillsv2/buffbar.js` (v2, flag off); today's buff timers in the HUD | brief wants a top bar + visible on-character buffs from job 2: v2 Buff Bar is the PARTIAL answer, off by default |
| Minimap and world map (M) | `js/maps.js`, `js/marks.js`, `js/online/social/partymap.js` | quest and party marks |
| Satchel / inventory (I, Tab) and equipment | `js/satchel.js`, `js/ui.js` (`#inventory .invbook`), `js/gearkit.js`, tooltips `itip` | item tooltip enlarged +20% (Roy 28.10) |
| Quests (U), quest offer, quest arrow | `js/questlog.js`, `quests.js`, `questarrow.js` | draggable `questlog`, `questoffer` |
| Shops / sell / fusion / craft | `js/shops.js`, `js/sellwin.js`, `js/fusion.js`, `js/online/craft/*` | draggable `shop` |
| Bank (shared) | `js/online/bank.js` | online only |
| Notifications / toasts / centre note / "Received" cards | `ui.toast`, `#notes` | |
| Chat, party frame, party / guild / friends windows | `js/online/chat.js`, `js/online/social/*` (keys P / G / B online) | draggable `partyframe` |
| Stats window (O online) | `js/online/statswin.js` | allocation, "Recommended" split |
| Key bindings window | `js/keyboard.js`, `js/keys.js` | draggable `keys`; mouse buttons bindable (Roy 06.11) |
| Pause / settings / controls / display / audio | `js/ui.js` overlays `pause`, `ctlpick`, `howto`; `fpsopts.js`, `prefs.js` | |
| Controller UI | `js/gamepad.js`, `padui.js`, `padosk.js`, `paddiagram.js` | on-screen keyboard for pads |
| F3 performance panel | `js/perfhud.js` | |
| Mobile companion inventory | NOT in this repo's client (only server tables `20261119120000_bank_companion.sql`); `companion_app_spec.md` is a spec | PLANNED / UNKNOWN |
| Touch / phone layout | CSS media `(max-width:760px)`, `(max-width:600px)`, `(max-height:500px)`; `?touch=1` | EXISTS, phone-first rules |

Window manager: `js/winmgr.js` - every movable window opens centred, is draggable by its title, snaps to other windows / screen edges / an 8 px grid (Alt disables), remembers position 10 minutes (`so_winpos_v2`), is pulled back inside a resized screen, Escape closes the front window.

## 2. Shortcut map (default, from `js/keys.js` DEFAULTS, node import)
Move W/A/S/D + arrows; Shift sprint (hold); Space roll; J strike (also left mouse) ; L shield (also right mouse); T interact; Q E R X Z skills 1-5, F ultimate (place 3); 1 / 2 (and numpad) health / mana potion; H call mount; M map; I or Tab satchel; K skills; U quests; P pause (campaign) ; Left Ctrl fast; ` centre camera; Esc pause / close (never rebindable) ; Enter advances dialogue (never rebindable). Online adds O stats and P party, G guild, B friends (`SOCIAL_KEYS`, `keys.js:47`). F3 performance panel. All of the above except Esc and Enter are rebindable in the Keyboard window, including mouse buttons 0-4. 25 actions in `ACTIONS` (28 online with party/guild/friends).

Observation (CONFIRMED in code): online, `P` is both the default pause key and the party-window key; `keys.js:85` maps `KeyP` to `party` online and Escape remains the pause (comment "Escape still pauses"). A character with a v<4 saved binding table is migrated by `withSocial`. Not a defect, but players of the campaign meet a different P online.

## 3. State persistence (what is remembered, where)
`so_prefs` (camera, damage numbers, fx2d, fps cap, pad options), `so_winpos_v2` (window positions, 10 min), `so_gfx` (quality), `so_perfhud`, the audio volumes and options, the key table in the save (`keys.load`), `hudmin` (button-row fold) in the character flags (`tests/hudbar.mjs`). All storage access is wrapped in try/catch (e.g. `winmgr.js:19-21`, `prefs.js`, `render.js:51`).

## 4. Responsive behaviour
CSS breakpoints exist only for small screens: `max-width 760/600 px`, `max-height 500/520 px` (style.css). There is no breakpoint, no scale variable and no setting for large or ultrawide screens, no UI-scale / text-size option (`grep uiScale|hudScale|fontScale` finds nothing). The 3D view adapts through the pixel grid (`render.js`: px 2 device px per game px, tier budget `cap`), the HTML UI is in CSS px. At 3440x1440 the HUD is therefore the same CSS size as at 1080p (LIKELY smaller in relation to the view; see section 7 for the measurement if it completed).

## 5. Accessibility inventory
- Contrast and size: `tests/readability.mjs` + `readability_kit.js` measure text size, contrast against the background and clipping (Roy 28.10 "make sure everything is readable"); the item tooltip is 20% larger; monster name tags 15-17 px with an 8-direction outline (`entities.js tagFont`).
- Focus: 42 `:focus-visible` rules vs 15 `outline:none` in `style.css`; most `outline:none` are paired with a box-shadow ring (`.slab`, `.olink`, `.coderow`) or move the ring to a child (`.snode:focus-visible .sic`). Two without a visible replacement: `#title.sanct .splace:focus-visible { outline: none }` (temple slots: the hero and plinth are the button, "no frame" by Roy's decision) and `#inventory .invbook:focus { outline: none }` (the book container, not a control).
- ARIA: 121 `aria-` occurrences in `ui.js`, `role=`/`aria-label` 65, `tabindex` 8; `#nametags` is `aria-hidden`. The 3D game itself has no screen-reader model (not expected).
- Motion: 14 `@media (prefers-reduced-motion: reduce)` blocks (home, sanct, tips, notes, skill nodes, hud row, sell overlay). Camera shake can be switched off (`shake`), damage numbers (`dmgNums`), the 2D skill FX (`fx2d`); audio `reduce` / `calm` / `mono` options.
- Language: `i18n.js` sets `<html lang>` and keeps `dir="ltr"` always (layout never mirrored); Hebrew text lines get `direction: rtl` on specific rows (`style.css:654,667,1313`); texts exist in he, en, es.
- Controller: full pad pass (pad2 task, 100%), on-screen keyboard, remappable layout, aim assist.
- Colour-blind mode / high-contrast theme / text size: none (NOT PRESENT).
- Flashing: no flash-limiting setting; hit flash on the hero is a faint white emissive (`entities.js FLASH_PEAK .12`), levelling and skill FX not audited for strobe frequency.

## 6. Existing UI tests
`tests/readability.mjs`, `hudbar.mjs`, `r33_ui.mjs`, `r33_win.mjs`, `r33_inv.mjs`, `gear_ui.mjs`, `quest_ui.mjs`, `partyframe_snap.mjs`, `select_v2.mjs`, `inv_drop.mjs`, `inv_use.mjs`, `perfhud.mjs`, `gamepad.mjs`, `pad2.mjs`, `mapicons.mjs`, `minimap_north.mjs`. 1440p appears only in `tests/creator_steady.mjs:163` (creator at 1920x1080, 2560x1440, 1280x720@2x) and `tests/online_trade2.mjs:215` (trade window at 1920x1080, 2560x1440, 1280x720); readability runs 1280x720 and 1920x1080. No test uses 3440x1440 or any ultrawide viewport (grep over `tests/*.mjs`); most UI tests use 1280 or 960 wide.
