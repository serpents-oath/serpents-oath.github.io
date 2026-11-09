# Map and item fixes 51 (branch `mapfix51`, from master `babea91`)

Roy 10.11: (A) a shield in the satchel that can be neither thrown nor sold; (B) map marks that are "not there" or jump; (C) the big map should look like there is more world around it at maximum zoom-out.

## A. Items that cannot be sold or thrown now say why
- **Cause.** The two story gift shields (`shield_crescent`, her sun-and-moon shield, and `shield_shell`, Poseidon's scallop, with their Epic and Legendary forms) are flagged `gift`: `toss.js` refused the throw (only as a short toast when dragged out) and `shops.js sellList` silently left them off the list. Nothing on the card said so. Also silent: a shield put away by the hands rule (`stowedShield`, a two-hander in hand) was counted as worn by the sale list, so it could not be sold; trophies missing from the `SELL` table (the Golden Apple) never sold; maps, scrolls, relics, the EXP draught and (online) crafting materials were silently unsellable.
- **Fix.** `js/dispose.js` is the one list of what is kept, with a he/en/es reason (`disposeInfo(H, id)`). `toss.js` reads it (the refused-throw toast now says why, also for quest items: the quest's name). `shops.js sellKept()` lists what the shop will not take; the sale window shows it under "Not for sale (click to see why)", each row with its reason, a click toasts it. The item card (`ui.js itemTipHtml`) ends with a lock line with the reason. A stowed shield is sold and thrown like any spare (`rpg.js loseCopies` clears the stow). Trophies without a table price sell for `TROPHY_BASE` (10).
- **Rule kept:** the two gift shields, quest items, keys, coins, mounts, what is worn stay unsellable and unthrowable; only now with a visible reason. Relics, maps, scrolls, the EXP draught, crafting materials: not sold (reason shown); relics, maps, scrolls, crafting materials can be thrown.
- **Test:** `tests/item_dispose.mjs` (781 campaign / 1322 online items, every shield form: 69 / 129 sold and thrown for real).

## B. Map marks
- **The red mark is the quest arrow** (`qarrow`, the followed goal). Found causes:
  1. A quest person's mark was the live person when the town was loaded and the town's middle when it was not: a jump of up to 100+ m each time the town loaded or unloaded (`quests.js targetOf/giverAt/mapMarkers`). Now `whereIs()`: live person, else the post the person is spawned on (`poi.js g.npcHome`, deterministic), else the town.
  2. A hunting / gathering goal (kill, collect) was a point at the middle of an area 750-850 m wide: you arrive and nothing is there. The mark now carries `area` and the open map draws a dashed ring of that radius round it.
  3. A quest spot (chest, shrine, lost thing) was chosen without looking at other planners' claimed footprints or the wild trees: it could land in a building's yard or a grove. `findSpot` now skips `g.claims`, and the spot reserves its ground from wild trees (`chunks.reserve`, 4.5 m) once.
- **Checked and fine:** place / waystone / dock / cave / portal marks do not move; spots are seeded and the same when worked out again; a quest chest and shrine stand within 3 m of the mark; trade marks have the trader within 3 m; no mark in the sea or outside the world.
- **Not fixed / notes:** a chunk already built keeps its trees if a quest spot is chosen after it (only the reservation is new); Chiron and the hall masters (online) are not townsfolk and keep the town as fallback; a roaming trader / giant / horse mark moves by design.
- **Test:** `tests/map_stable.mjs` (campaign and online).

## C. The big map's surround
- `js/mapsurround.js`: one pre-rendered, cached canvas (1.5 map widths each side, one pixel = 8 map pixels, time-sliced, ~260k cells) painted from the map's border pixels: sea continues as sea (the map's own edge colour, deepening, wave lines, far islands, faint clouds), a land border continues as ragged land with an ink coast and shallows, mixed where they meet; faded to the dark frame. It sits behind the map picture in its frame, so it turns and zooms with it. Max zoom-out is 0.55 of the fit scale; the pan clamp, the markers, the player dot and the world boundary are unchanged (a click on the surround does nothing: the teleport maths already ignores clicks outside 0..1).
- **Test:** `tests/map_surround.mjs`; screenshots `previews/map-surround-campaign.png`, `previews/map-surround-online.png`.
