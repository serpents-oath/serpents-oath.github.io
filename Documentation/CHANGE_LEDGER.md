# Change ledger

Durable record of intentional changes. One entry per piece of work (newest at the top): date, branch/commit,
what changed, why, verification. Keep entries to a few lines; details belong in commits and system docs.

## 2026-11-15 — Potions: no level gate, restore by number and priced by size, a percentage and a combined line, sold by town (branch `potions178`)
- **Roy (15.11):** "skills above the character's level cannot be bought. No high-level potions: every potion can always be bought, play with the price. Most potions restore HP / mana by a NUMBER, the bigger the dearer (but a little better value) ... also percentage potions 30%, 25%, 50%, 100%, and potions giving both mana and health by percent or number, relatively expensive. Potions sold by town: ELAIA mainly starter potions."
- **Rules** (`js/potions.js` header has the table): no gate (`buyable` always; no "From level N", no min tag, no "Meant for level N" in a description). Ladder of ten sizes a kind: NEW `potion_hp1`/`potion_mp1` (+70 / +40), `potion_hp2..10`/`potion_mp2..10` now pure numbers (the 08.11 floors, +165..+3180 / +80..+2090; the 12%/15% behind them and tier 10's 60%/70% gone). Price = points x 3/70 drachma x (points/70)^-0.05 (mana x1.25), rounded so a point never costs more in a bigger draught: health 3..113 (per point -17%), mana 2..90 (-14%). NEW percentage line `potion_{hp,mp}p{25,30,50,100}` and combined `potion_both1..10` (a tier's health + mana, x1.2) and `potion_bothp{30,50,100}` (x1.1): a percentage draught costs what it restores to a level-300 hero x1.25 (64..278; 569 for the 100% combined), so it is dearer a point than the ladder at every level. `potion_hp`/`potion_mp` (40%/50%, 3/4 drachmas) unchanged: start kit, quests, drops 1-9; no longer stocked.
- **Where** (`stockFor`, `shops.js` priest, `online/hallwares.js` potionShelf, `online/jobshops.js`): a town of level lv sells ladder tiers T-2..T+1 (T = tier of lv; Elaia: +70/+165, +40/+80 only), combined by number T-1..T+1 from 10, the percentage line from 15, combined percentage from 18; the halls' potion sellers by her level (to 300). Skills above her level: verified not buyable in every temple, hall trainer and priest (no change).
- **Use** (`main.js` usePotion, `quickbar.js`, `ui.js`): a combined draught restores both pools and fits either potion slot; the tooltip says "+250 HP" / "+165 MP" (he/en/es) or the percentage; HUD key choice unchanged. No per-frame code (shop lists, item table, one drink): 0 draw calls, 0 per-frame allocations.
- **Online / SQL needed:** NEW `server/supabase/migrations/20261216100000_potions178.sql` (+ appended to `setup.sql`): the 23 ids into `private.ac_items` (else an `item_unknown` flag) and `public.potion_ids()`. Until Roy runs it the online shops sell only the old twenty, as before (`potions.js serverKnows`, asked once a minute at most).
- **Tests:** NEW `tests/potions178.mjs` (pure 23, campaign 11, online 6); `tests/potions.mjs`, `vitals.mjs`, `shop174.mjs`, `anticheat.mjs` updated where they pinned the replaced rules. Shots `shots/potions178_{elaia_shop,later_town_shop,tooltip}.jpg`.
## 2026-11-14 — V-Sync is the game's own setting; launcher 1.7.7 never syncs Chromium (branch `vsync169`)
- **Roy (14.11):** "First of all let's disconnect the V-SYNC from the LAUNCHER, so there is no connection between them." (His window ran capped at 60; the launcher started Chromium with its V-Sync and frame-rate limit on, and changing it restarted the launcher.)
- **Launcher 1.7.7** (`launcher/app/main.js`, `game-preload.js`, `package.json` 1.7.6 → **1.7.7: needs the launcher self-update to reach players**): `disable-gpu-vsync` + `disable-frame-rate-limit` always on the command line; `gpu.json` only read (missing/broken = on), never written, its old choice handed to the game as its default (`game:fpsctl` → `soShell.fpsCtl {v, vsyncWas}`); the `vsync-restart` relaunch removed; `game:vsync`/`game:setVsync` kept for an older game build (answer "off", keep nothing).
- **Game** (`js/vsync.js`, `fpsopts.js`, `prefs.js` new `vsync` null|bool, `main.js` loop, `perfhud.js`, `perfbench.js`): with launcher 1.7.7 the V-Sync button (same place, same labels) toggles at once the game's own cap at the screen's refresh rate (`soShell.displayHz`, asked every 3 s; Windows' 59/119/143 read as 59.94...; unknown → 60; a worker cannot measure it without Chromium's vsync); Unlimited / Custom limit as before; the loop is then paced by a timer to the due time (`nextFrame`), because without Chromium's vsync a skipped requestAnimationFrame waits for the compositor's idle tick (~16 ms: a 144 cap gave ~50 FPS in Chromium with these switches). Launcher 1.7.6 (no `fpsCtl`) and a browser: exactly as before. F3 / benchmark say `vsync on` (Chromium's), `vsync game N Hz`, or `OFF`.
- **Not verifiable here** (no Electron/Windows): tearing in fullscreen without Chromium's vsync, vblank alignment of the game cap (possible periodic hitch), Windows timer resolution on battery, the launcher window's own CSS animations now unthrottled while it is in front.
- **Tests:** NEW `tests/vsync169.mjs` 39/39 (frameDue + timer pacing at 60/120/144/240 simulated within 1%; real Chromium with the 1.7.7 switches: median frame 16.9/8.1/7.1/4.2 ms, 1.0 callbacks per drawn frame, rAF alone ~50 FPS; game-mode button at once, cap 20 Hz screen 50 ms vs Unlimited 14.7 ms, custom 30 → 33 ms, persisted over reload, old Unlimited kept, legacy launcher and browser unchanged); `launcher/test/launch162.test.mjs` 12/12 (updated: no vsync-restart quit, 1.7.7, switches always on); perfhud 40/40.
## 2026-11-14 — Shops: everything is sold, a skill bought leaves the list, Power and item level stand out (branch `shop174`)
- **Roy (14.11):** "POWER in the STATS in another colour so it shows ... the LEVEL of ITEMS a little more emphasised. No reason people can't buy ITEMS not for their level ... everything can be bought. After you buy a SKILL in a shop it disappears."
- **Buying:** weapons and gear are sold whatever her level in every shop (`shops.js` stock, `online/jobshops.js` halls, `online/jobs/{warrior_quests,mage_quests,archer}.js` set pieces, `encounters.js` wandering trader); NEW `shops.js markLevelReq`: such a row says "Requires level N" (he/en/es, bold on a red ring: `ui.js` row class `lowlv`) and a toast as she buys it; wearing still waits (`rpg.js` canWield/canWear unchanged). Skills and the draughts' higher tiers keep their level gate. No server check exists on buying (the anticheat only logs `carry_level`, info): no SQL.
- **Skills:** a skill she knows is no longer listed (town priest, Path of Ascent, trader, the opening's list, online hall trainers and the economy's priests).
- **Look:** `online/statswin.js` the Power line (now / preview / details) in ember orange with a glow; `style.css` item level bolder: shop tags, the hover card's level chip (`#itemtip .tt-lv`), the sale list's level (`sellwin.js` `b.ilv`). No per-frame code (shop lists and CSS only): 0 draw calls, 0 per-frame allocations added.
- **Tests:** NEW `tests/shop174.mjs` 14/14; `tests/shop_fixes.mjs` #4's first check now expects the new rule (Roy 14.11 reverses it).
## 2026-11-14 — Coins only in the purse, thrown from its coin; the satchel 3 squares narrower (branch `coins171`)
- **Roy (14.11):** "remove seeing how many coins you have (as an ITEM); it must be seen exactly as now in the upper part; clicking the icon next to the number lets you decide how many to throw out"; "the INVENTORY went back to being really wide, it must be narrower, by at least 3 squares".
- **Coins** (`js/ui.js`, `style.css`): no drachma square in Items / Use (`bagItems`); the purse in the head unchanged, its coin is a `.pdrop` button (game hand cursor, tooltip he/en/es) that opens the shops' quantity question (`ui.shopAsk`, now also styled over the satchel) 1..purse, default 1; Drop throws through `toss.js` (same pile, pickup and owner window as a dragged card). `dispose.js`: coins may be dropped (still never sold; its line says so). Online the purse goes to the server first (`onlineProgress.sync`, report_progress) and the pile is made only on its answer; no answer: coins kept. A thrown pile is picked up as thrown, never x1.5 (`Loot.tossed` -> `main.js onLoot/give`; `netloot.js` sends it as a 7th 'ld' field). No SQL.
- **Width** (`style.css`, `js/shopdock.js`): drawer 764 -> 494 px (8 -> 5 columns of the same 83 px squares; the same places per tab, more rows); beside a shop at most 494, beside the trade window at most 494. Cause: inv156 (Roy 13.11, squares x1.8) widened the drawer with the squares (444 -> 764) and kept 8 columns; no earlier narrowing was found lost.
- **Tests:** NEW `tests/coins171.mjs` (master vs branch width/places/purse at 1920x1080 and 800x600, the coin button and question, cancel/Esc, drop, pickup not x1.5, server answer / no answer, net flag); `inv156_inventory.mjs` grid expects 494 px / 5 columns, `inv_drop.mjs` no longer drags a coin card. No per-frame work added (draw calls / CPU unchanged: UI on click only).
## 2026-11-14 — Ladders and ropes: climb trees with a perch to rest on, ladders up Athens' wall (branch `ladder176`)
- **Roy (14.11):** "add a concept of ladders / ropes to the game. Then scatter certain trees that can be climbed with a rope / ladder, to rest up there. Inside the city too: where there are towers etc., one can climb a ladder."
- **How** (NEW `js/climb.js`; hooks: `main.js` 7 lines, `online/realtime.js` + `online/avatars.js` 5 lines, `style.css` 1 line): a climbable is a spot (foot, ladder line, top platform as a terrain deck, rails) built as a world feature (overworld only, never in a cave, dungeon or PQ). [T]/interact or a click on the hovered ladder (hand cursor, ladder lit) climbs; a click from further off walks her there first; the climb runs by itself (1.7 m/s), the same key turns her round midway; on top "Climb down". Pose: hands and feet on the rungs (`climbPose`, after `animateRig`, no `models.js` change).
- **Rules decided:** no blows, skills, rolls or guard on a ladder or while resting (weapons stowed; potions work); a blow while climbing hurts but does not knock her off (no shove, no fall); death on a ladder sets her at its foot; platforms have rails (her `World.resolve` is clamped to the platform while she stands on one, nothing pushes her over the edge); resting = sitting on the perch's edge, +2.5% health and mana a second, any move / blow / hit / interact stands her up.
- **Placed:** 13 climb trees (a large plane tree, ring perch with rail and a red cloth, 4 knotted ropes and 9 rope ladders), deterministic, 16-30 m off the main roads on grass/olive/forest/farm land, >= 600 m apart, clear of every place, cave, field and town. Athens: 3 timber ladders on the city side of the 3 longest curtain-wall stretches (towers there have roofs: the wall walk between two towers is the platform, 6.5 m up). Job master villages untouched.
- **Online:** no server change: her y is her height on the ladder, pose 'climb' / 'sit' in the anim she already sends (y changes count as movement while on a ladder); other players' figures take the climb / sit pose.
- **Cost:** a climb tree in view +2 draws (tree + perch/ladder; tree also 1 shadow draw, perch casts none), measured 37-38 -> 39-40 draws hidden/shown at the tree; a city ladder 1 draw. Idle per-frame cost (`steer`, nothing hovered) 0.1 us; her resolve with the platform check 0.85 us a call; no per-frame allocation (SwiftShader, machine at load ~50).
- **Tests:** NEW `tests/ladder176.mjs` (campaign + online dev start) 19/19 after the last fix (see branch log). Shots `shots/ladder176_{tree,tree_rest,city_tower}.jpg`.
## 2026-11-15 — The Lost Grove of Pan: waves, bigger rooms, clear tasks, a richer Melanthos with death throes (branch `pq172`)
- **Roy (14.11), the level 20-30 PQ (rootbound):** the area behind the door is unimpressive (trees, things to click, water, no squares); every stage 2x bigger with 5x the monsters, a wave every 10 s, stacking; tasks that are illogical / unintuitive / work for nothing fixed; the boss: a run animation, +35% damage unless it would one-shot a level-20 hero outside phase 4, 1.5x HP, ~3x the adds, a surprise PHASE 4 at 0 HP (20 s, immune, a dying bar + banner, 2x strong and fast, an arena blast only pillars stop and a fast charge, ~70% of max HP each, then he dies and the PQ completes), richer animation throughout.
- **Rooms/waves** (`content.js` wv, `pq.js` waves): glade 30x24→42x34, stones 26x22→37x31, stream 28x22→40x31 (x1.98-2.01 area); each sends 5 waves of its own old count (7/6/8), the first when someone is past the doorway, 10 s apart on the run's shared clock (host's S.wv), from the room edges, aggro 60; clear = tasks done AND all waves out and down. HUD: "Wave n/5 · next in s · k standing".
- **Tasks:** no "room clear" toast on the way in; glade/stones/stream goal lines name the whole chain; guards checked by the host too (`strict`); flute stones only after the listening stones; the echo stone sings only the 3rd note, the HUD carries the creatures' song; a wrong note that is the first counts as first (`again`); stream trickles until the wheel, half while roots choke it, full after (`pqart3.js` flow); cleared roots sink; thorns labelled.
- **Way in** (`pqart.js` archDress, `pqart3.js` spring): Pan's spring (one water mesh) with stone rim, reeds, lily pads, a small fall, willow/oaks/cypresses (instanced), flower clumps; two lit things to read (Thyra's note, the spring).
- **Boss:** blow 68→92 (+35%), hpX 3→4.5 (**SQL** `20261215100000_pq172_rootbound_hp.sql`, appended to setup.sql; until run the server keeps 3x), adds ~59→~196 over a 420 s fight (wild cd 24→12, n 3-4→4-6, cap 4/7→12/21; calls in all 3 phases every 11 s, cap 6/9; roar 1→3 boars). NEW `melanthos.js` (gallop, wind-ups, recoveries, turns, hit jolts, phase transitions, death) and `agony.js` (PHASE 4: immune 20 s, x2 dmg/speed, "dirge" arena cry blocked by standing stones, "trample" 3 lane charges, 0.7 max HP each through Player.damage; the server's "done" waits for the throes; no wipe during them).
- **Numbers:** level-20 test hero 448 HP, guard 0.304: worst blow outside phase 4 (gore, enraged) 323 = 72% (no one-shot). Perf (`tools/perf158.mjs pq`, SwiftShader 640x360, machine shared): before (master, glade, its 7 task monsters) main-thread CPU 21.9 ms/frame, 81 draws (view 56 + shadow 38), alloc 411 KB/frame; worst case now (`PQWAVES=1`: all 5 waves out, 29 alive) CPU 35.9 ms, 183 draws (view 150 + shadow 49; enemies 49 view + 25 shadow), alloc 669 KB/frame. **Over the 100-draw budget in that worst case** (open question to Roy).
- **Tests:** NEW `tests/pq172.mjs` 45/45 (area, wave timing/stacking in game time, clear rule, every task rule, stream/roots, boss HP/damage/adds, PHASE 4 immunity, banner+bar, x2, cover, server word deferred, death at 20 s, no page errors).
## 2026-11-14 — The run comes sooner and lower; WASD in her aim's frame (branch `run173`)
- **Roy (14.11):** "after 3 seconds of continuous walking the ramp to the full run starts; the full run 90% of today's speed; the walk -> full run ramp 20% shorter" (`js/runblend.js` AUTO_RUN only): wait 4.5 -> **3 s**, ramp 4.5 -> **3.6 s**, top auto-run 10.4544 -> **9.40896 m/s** (AR_MAX x .9). The run look (anim.run, cadence, weapon trail at 81.5% of the ramp, the online figures' fast-run line `trailRef`) all read autoK, so they move with it. Unchanged: the walk 6.207, the Shift sprint 8.91, what ends the streak (combat, a stop > .3 s, a roll / skill), mounts, boats, online (no auto-run there). The server's anti-cheat ceiling (21 m/s) is far above.
- **Roy (14.11):** "if I run with only W and my mouse aims right, the character runs straight forward, not up the screen; AWSD is the way her legs go": Mouse and keyboard only (`js/main.js` aimRelMove, `?aimrel=0` off): the keys are read in her aim's frame, W toward the cursor, S a backpedal (x .7, as mouse-steered action games / MMOs do), A / D a strafe at full pace; she faces the aim while moving (`js/entities.js` AIM_REL); only forward (within 50 degrees) builds the auto-run. The cursor on her figure (screen) latches the last heading until the mouse moves (walking off a still cursor never turns her round); over the HUD: the last heading stays. Keyboard only, controller, touch, Mouse movement mode (click), mounts, boats: unchanged.
- **Legs** (`js/models.js` gaitPhase / gaitLegs, STRAFE; only rigs with `anim.legFree`: the Player and the online figures, which get her facing over the network as before): the stride follows the way she really goes, a strafe sets the feet to the side (leg splay), a backpedal runs the cycle backwards. Measured planted-foot slip / her way: walk ~.12, backpedal ~.1-.16, strafe ~.4-.48 (was not possible before; a dedicated side-step pose would bring it lower). Every other rig: la 0, identical to before.
- **Perf:** no per-frame allocation; a few trig ops per moving legFree rig; no draw calls.
- **Tests:** NEW `tests/run173.mjs` (game-clock timing of the ramp, top speed ratio, stride vs ground speed, aim-relative W / A / D / S / W+A, facing, foot slip, streak, cursor-on-her latch, keyboard-only unchanged). `tests/move154_movement.mjs`: its pinned numbers moved to the new ones and the aim-relative keys switched off there (it checks the screen-relative walk).
## 2026-11-14 — Masters' villages: four sellers each, the houses inside, terraces (branch `village175`)
- **Roy (14.11):** "every job town needs a weapon shop and a clothes shop. Weapons 10-40, clothes 10-40 ... a skills shop + POTIONS of their own in the MASTERS' villages too. And invest a bit more in the village itself: a more interesting floor, bring the masters' houses into the village itself, an interesting combination of levels."
- **Sellers** (NEW `js/online/hallwares.js`, online only): per village the outfitter (weapons, his list as before + the job's weapons/off hands at item level 10, 15 ... 40), the trainer (as before) and two NEW people: a clothier (`job_clothier`: helmet, body, boots and the back slot at 10 ... 40, a whole set possible at each step) and a potion seller (`job_potions`: the temples' 20 draughts). Names he/en/es: Melanippe/Machaon (warrior), Kyrene/Melampus (archer), Myrrhine/Nyctimene (rogue), Philyra/Perimede (mage). All four on both maps (`g.mapPins`, `ui.js` MK_ICON `skills`/`potions`). Stock and prices through the existing shop API (`jobshops.js`); no shop UI touched; no SQL (no server shop validation; new ids are armour only, existing potion ids).
- **New items:** the catalog had no rogue or mage clothes under 40/45: `set_cutpurse` (rogue, 10-39, Leathers of the Cutpurse, passive Light Fingers = kind `mark`) and `set_acolyte` (mage, 10-44, Garb of the Acolyte, passive Incense Breath = kind `insight`), helmet/body/boots, he/en/es, looks from the hunt/Styx armour kits recoloured; `noRoll` (never dropped) and kept off the towns' racks.
- **Villages** (`mastervil.js`, NEW `js/online/villagelevels.js`): walkable terraces (terrain decks: ground/click-move/camera meet the top; stairs as ramps from the ground at their foot; parapet + colliders open only at the stairs; all static, baked). Warrior: house moved inside the ring wall (wall 30 -> 40 m), on a 1.2 m terrace, stair toward the gate; archer: house kept, fence 19 -> 30 m, house on a 1.2 m terrace; rogue: house moved inside (wall 23.5 -> 37 m), 1.2 m terrace over the road (with the pit: three levels); mage: temple kept, a 1 m terrace on the way in. The new sellers stand on the terraces with stalls/wares. More ground variety from the game's own biome paint (worn earth, rock, garden). Small moves to make room: archer hide racks +0.8 m, archer coop and warrior grove yards, rogue gate lookout to the other side, rogue paving trimmed 1.2 m. Terraces and extras are built after the village's other dice (positions of everything else unchanged).
- **Draws / CPU** (`tools/perf158.mjs vil_*`, FRAMES=40, AB vs master, SwiftShader, machine load ~40 on 4 cores; view draws after/before, main-thread CPU ms/frame after/before): warrior 212/212, 24.5/27.5; archer 220/210 (+10: the two new sellers' rigs in view), 26.0/27.5; rogue 196/198, 27.8/26.3; mage 153/153, 19.8/26.0 (mage before measured in a separate run). Terrace, stalls and wares are static and baked with the village (no draw of their own); CPU within noise.
- **Tests:** NEW `tests/village175.mjs` 68/68 (4 sellers per village with names, pins, shops; weapons at 10..40 by 5; clothier helmet/body/boots at each 10..40 and nothing outside; potions; buying; master's door reachable by click-to-move from the way in; each terrace's top is ground and a path goes up its stair; the new sets registered, never dropped, off town racks; no page errors). Near: `master_houses.mjs` 20/21, `mastervil_live.mjs` 20/25, `shop_fast.mjs` 51/58: the same failures on master (a three.js `isReady` page error while builds are freed; the villagers' goal arrow; shop_fast's Sell-button clicks), none new. Shots `shots/village175_<job>_{before,after}.jpg`.
## 2026-11-15 — How the heroes stand: upright at ease, the circled hand, select screen, satchel figure, temple 1.3x (branch `pose170`)
- **Roy (14.11):** standing still she must stand straight, not with oddly folded legs; the hand he circled is distorted, check every body part for human angles; on the select screen she also stands oddly; the temple 30% bigger there with the characters the same size, more between the columns; in the inventory preview she stands oddly (a copy of her live pose) and turning it zooms her in and out.
- **Stance** (`models.js` STAND / calmStill / calmRest, switch `?stand=0`): out of a fight and standing still the legs, hips and chest leave the weapon's fighting guard (they stayed in it while only the arms took the at-ease carry: hips 25 deg, chest 41-66 deg, feet staggered .51 m for spear/staff, the same for bow/dagger/wand/great weapon/pair); now square, feet under the hips, knees 11-15 deg (V's own bare/sword bearing poiseV unchanged: 12-19 deg). In a fight the guard is unchanged.
- **Hands** (`models.js` foreUp / WRISTUP, switch `?wristup=0`): a carried weapon's hand takes its roll from the forearm, not from world up (the sword hand stood ~95 deg off the forearm); at ease and still the empty left hand (spear, dagger, wand) hangs on its forearm's line, not bent ~45 deg beside the hip (the hand Roy circled); with the hoplite spear and no shield worn, the left arm hangs at ease instead of holding a shield that is not there out in front at chest height (shieldArm sh 0).
- **Select** (`online/selectposes.js` CHOSEN, switch `?selstand=0`): the chosen hero stands at ease, not in the fighting stance. **Temple** (`online/temple.js` tgeo, `sanctuary.js` geo `tk: 1.3, tdx: 20, tdy: 7`): 1.3x, the heroes' canvases unchanged; forced by the screen height: the column tops and frieze reach past the top edge, the temple is shifted 20 px right / 7 px down, the annex panel (unchanged size/place) is drawn in front of the right column, the plinths scale so the heroes stand ~10 px higher.
- **Satchel figure:** campaign (NEW `js/pvstill.js`, `ui.js`; `?pvlive=1` = the live rig as before) a figure of her own dressed and armed as she is, standing at ease, rebuilt only when her gear/weapon/level changes and drawn only when that or the view changes (was: her live rig every second frame). `preview.js` turnSets (switch `?pvturn=0`): the frame is fitted to rings round her hip line (their silhouette), so turning her keeps one camera distance and place; the figure is drawn a little smaller than face-on before (the frame holds her widest side from every side).
- **Not a regression of the performance work:** the same poses with `?opt168=0`, `?opt167=0`, `?opt166=0`, `?opt164=0`, `?nobatch`; the guard legs at ease and the wrist roll predate rel48.
- **Perf:** no new per-frame allocations (calmRest cached per pose array, foreUp and the hand slerp on module scratch); preview rings built with the fit samples (every .35 s), not per frame; the campaign preview draws only on change (fewer preview draws than before); draw calls unchanged.
- **Tests:** NEW `tests/pose170.mjs` (world: every weapon style upright, joints in reach, the off hand straight, `?stand=0` and a fight keep the guard, both hero bodies; preview: online and campaign figure her own, 16 turns one size and place; select: chosen upright, temple 1.3x, annex unchanged). 50/50. `tests/inv156_inventory.mjs` campaign live-rig checks now run under `?pvlive=1`: 21/21; anim168 12/12. Not run: select_v2, select_poses (need the docker Supabase stack, not available here).

## 2026-11-14 — The frame's work outside rendering, the same game (branch `logic167`)
- **Roy (14.11):** "Don't stop until you reach a state where one should get above 160 FPS with my hardware." This pass: the non-render per-frame CPU in the online monster field by the mage's master village (714,-427), nothing seen or played changed.
- **Savings** (NEW `js/opt167.js`, switch `?opt167=0`): people who keep to one spot (`online/jobplaces.js` hall people + pets, `online/bank.js` banker, `online/mastervil.js` folk) and the field's walking animals (`spawner.js`; not gulls/fish) keep their pose while they can reach no pixel (anim168's `animvis.js` visNeed, the monsters' test; a rig the draw finds in view after all is posed there), the missed time (<= .25 s) given back on the first step in view; their logic runs as before. `main.js`: shove pass and edge keys without per-frame arrays/closures, the [E] scan looks at distance before `hidden`/`cond()`, npcs looped without `Object.values`. `ui.js`: minimap width read only after a resize (ResizeObserver), north arrow written on change. `fx.js` trail: only the weapon's bone chain brought up to date. `online/chat.js`: lines looked at only when one is due to fade. Not switched (same result): `online/synergy.js` cheap test first, `online/overhead.js` one reused Set.
- **Result** (SwiftShader, MINI=1 floor-only render, quiet field, main-thread CPU ms/frame): same-page toggle on/off 12x: **6.42 vs 7.63** (-16%), after anim168 merged 6.53 vs 7.42 (-12%); interleaved A/B vs master before the perfmd166 merge 6.9 vs 8.0, alloc 307 vs 375 KB/frame; phases "updaters" 0.5-1.0 vs 2.4-3.1 ms, "effects+mounts" 0.1-0.4 vs 0.8-1.1 ms. The 4-5x floor target is NOT reached in this stream: what remains is mostly rigbatch pre-hook/sync (~34% of the loop) and the hero's animation/hair (~17%), owned by perfmd166/anim168.
- **Probe** `tools/perf158.mjs`: scene `field167` (quiet), `MINI=1`, `TIMELINE=<s>` (counts incl. critters, timers, DOM, heap), `TOGGLE=<n>` (one page, opt167 on/off in turn).
- **Tests:** NEW `tests/logic167.mjs` (off-view pose held / switch off / in view animated for hall people and animals, minimap resize, [E] prompt identical on/off at 15 spots, weapon edges identical, chat fade rule, no page errors) 16/16; anim168 12/12, perf_combat 9/9, aim78 30/30, freeze 13/13, mobs64 56/56, perfhud 40/40.

## 2026-11-14 — Animation cost: rigs posed only where they reach a pixel, lazy rig matrices, braids' frame once (branch `anim168`)
- **Roy (14.11):** "Don't stop until you reach a state where one should get above 160 FPS with my hardware" (his benchmark's "poses held": 4-6 ms a frame in the ONLINE monster field by a master village).
- **How:** NEW `js/animvis.js`: a rig is posed when it is in the view or the shadow it throws (a capsule along the sun down to 30 m below its feet) can fall in the view, with a margin for the camera's own motion; a rig held but found in view at the draw is posed there (`rigbatch.js` pre-hook). Used by `animlod.js` (monsters via `entities.js` finish, NPCs on animLod) and `online/avatars.js` (players' figures). `rigbatch.js`: once merged, every node of a rig gets perf164's lazy world matrix (bones, pivots, parts), material signatures once a frame. `models.js`/`rope.js`: braids/ropes bring only the head's chain up to date and work the torso's frame out once a frame (with wings or a cape: as before); braid dressing without closures/clones.
- **Kill switch:** `?opt168=0`. **Probe:** `tools/perf158.mjs` scenes `field168` (714,-427) and `fight168`.
- **Result** (SwiftShader 640x360, machine shared, load ~12 on 4 cores, so only relative): matrix compositions 7,394 → 2,579 a frame in field168 (the hero's 3,596 → 133); in-page interleaved on/off in field168: hero update 2.40 → 1.05 ms, hero + monsters + render 22.8 → 20.8 ms. perf158 thread CPU field168 25.3 → 25.1 (within noise). The 1 ms animation budget is NOT reached.
- **Increment 2 (rebuilds, sync):** `rigbatch.js`: a rig's watch counts only frames it was really checked (`WATCH168`; one made off view no longer merges as if still), and the pivots that move are learnt per kind of rig tree (`learnIn`), so later rigs of a kind merge once; the sync of still nodes compares a flat typed copy of their numbers (`SNAP168`) and counts children without the filter when a node has no merged copies (`SYNC168`); `REBUILDS` counts rebuilds per `kind|reason` (`root.userData.rbKind`, else `n<nodes>`). Result: a wolf made behind the camera, then in view: 6 merges (5 'pivot moves' rebuilds, 328 ms) → 1; all rigs' sync, cold cache, 0.65 → 0.36 ms (noisy); the flat copy checked against the full check 273,011 times in a turning fight: 0 disagreements. Same switch `?opt168=0`. `js/online/avatars.js` `AVST` (upgrades, downgrades, their ms) and a `crowd` scene in `tools/perf158.mjs` (CROWD=0,50,100,200 RINGS=0,90).
- **Increment 3 (crowd, Roy 14.11: Steam, ~2000 players):** `js/online/avatars.js` `PARK168`: a player's full rig let go is parked (out of the scene, merged copies kept, at most avBudget().full, 20 s) and put back when the same player, same look, is made full again (same frame and AV.builds budget as before); the update makes no objects a frame (positions, candidates, look key, outfit). `rigbatch.js`: a rig of a kind watched in full before is watched 2 frames, not 12. `tools/perf158.mjs crowd` (PARKAB=1: on/off in one page; mean draw calls a frame; churn). Result at N=100 (SwiftShader, load ~50, relative only), on vs off: near 141.8 → 115.5 ms/frame CPU, draw calls 5,407 → 1,055 a frame, upgrade time 50.9 → 10.2 ms a frame; ring 90 m: 129.8 → 110.8 ms, 4,961 → 1,056 calls. Marginal per player near 1.19 → 0.92 ms (this machine). Left: rebuilds when capes deform (posVersion changes, every few frames a rig: rigbatch merge; proposal), full-rig churn from ties in who is nearest (proposal for Roy: hysteresis).
- **Tests:** NEW `tests/anim168.mjs` 16/16 (every node's world matrix bit-identical on/off through every pose family, both hero bodies and a townsman; lazy matrices equal three's; same raycasts; same pixels; no stale rig with the camera turning; monster AI reads no rig part). perf164 14/14, mobs64 56/56, look160_slim 4/4; bodyswing81 3 FAIL + a TypeError, the same on the branch's base (not new).

## 2026-11-14 — Performance method (Roy's MD): owner benchmark, measured isolation, reports (branch `perfmd166`)
- **Roy (14.11):** "What about doing another optimisation for the whole game? Please take this MD and implement it." (PERF_MASTER.md: inventory, baseline, isolation A-N, the two video ideas as experiments, fixes one at a time, report.)
- **Owner benchmark** (NEW `js/perfbench.js`): **Ctrl+Shift+F9** in play (a chord nothing used; F3 / Shift+F3 / Ctrl+Shift+F3 unchanged) records the environment (GPU string, buffers, dpr, every target, refresh, vsync, cap), 6 s of frame-time distribution (median/P95/P99, 1% low, >33/>50 ms), CPU, GPU timer, draws, then the isolation tests H75 H50 E N F1 F2 G C L I B D K, each between baselines (A/B/A; B and D campaign only), puts everything back and shows one text with Copy / Save file. Hooks, all unset by default: `render.js` (R.benchScale/benchSamples/benchHold/benchNoShadow, R.quad), `models.js` ANIM_HOLD, `perfhud.js` TAP/perfEnv, `main.js` BENCH.noUi. How Roy runs it: `reports/perf/OWNER_BENCHMARK.md`.
- **Fixes** (switch `?opt166=0`): `online/mastervil.js` the training dummy's DPS sign (canvas texture + sprite material) is freed with its master village (soak: one left alive per visit, for good); `models.js` fitRobes builds its pose key only when a leg/hip rotation changed (top allocator in Athens: alloc 1808 vs 1936 KB/frame, CPU unchanged within noise); `spawner.js` the field's wild animals go through the rig batch and are culled out of view (`batchRig`, `rbCull`): they were the only rigs drawn part by part (~50 draws each with shadows) and their number grows as the spawner fills the field, which matches Roy's CPU rising while he stood still. Draws, field with 12 animals in view (`perf158 herd`, A/B REP 3): **96 vs 724** per frame, CPU 19.2 vs 21.0 ms here; field with them off-screen: 17.5 vs 19.2 ms. The picture is the rig batch's own standard (a few edge pixels round differently, fewer than the hero's own merge).
- **Benchmark for Roy's next run:** QUALITY tier on line 1, SPLIT (loop phases; render = rig hooks / three matrices / shadow pass / walk+draws+post; audio timer), DRAWS by owner (view/shadow), NODES walked, "CPU vs A" column, the screen refresh asked/measured during the run, a vsync-cap verdict (`main.js` marks are no-ops unless the benchmark measures).
- **Experiments, off by default** (`render.js`): `?shev=N` sun shadow every Nth frame (default 2 as before), `?rscale=0.5..1` lower internal render scale, `?v2b=1` camera snapped to the view-pixel grid with the remainder shifted in screen space (only acts where a view pixel is larger than a device pixel). **Probe** `tools/perf158.mjs`: `XA`/`XB` add a query to one side of an A/B.
- **Reports:** `reports/perf/00`-`08` + `EXECUTIVE_SUMMARY.md` + `02_ISOLATION_RESULTS.csv`. Measured on SwiftShader (no GPU): GPU / 4K costs are NOT MEASURED and wait for Roy's benchmark run.
- **Increment 2 (coordinator 14.11: items 2, 3, 7, 8; item 4 confirmed):** NEW `js/stillgroups.js`: a still top-level group (in the scene 90 frames, held still ~2.5 s) keeps its matrices and is not walked by `scene.updateMatrixWorld` (its moving parts walked on their own), and is hidden for the draw when neither the view nor the sun's shadow box sees it; woken by add/remove, a freeze.js thaw or `stillDirty(o)`, a hand move found within a few frames (`?nostill`). `freeze.js`: `THAW` hook, `isWatched`/`freezeDone`, `thawNode`. `shadowmerge.js` POOL: a town's valid features pooled per 96 m cell for the shadow pass (`?noshadowpool`). `seethru.js`: the candidate rebuild spread ~1,200 nodes a frame. All behind `?opt166=0`. Benchmark: NODES line shows still groups; rows XS / XW switch the two off; ACTORS line (alive / in view). Counts (HIGH): matrix walk Athens 4,071→2,889, fight 7,931→6,935, field 6,854→6,531 node visits; hidden from view+shadow walks 660 / 887 / 63 nodes; Athens shadow draws 142→117. CPU A/B not measurable on the shared machine (fight −3.0 then +0.8 ms). Item 4: the fight's ~90 unnamed transparent draws are mage skill effects (`skillbook.js` peacock/crown/bless through SkillFx), not telegraphs (~5).
- **Tests:** NEW `tests/perf166.mjs` (the same frame pixel for pixel and the same state before / after a whole run and an Esc-stopped one; the chord only; online skips B/D; SPLIT reported and its timers removed; the three fixes on and off) 59/59; perf164 14/14, mobs64 56/56, perf_combat 9/9 after the master merge; earlier on this branch perf158_hires 22/22, freeze 13/13, perfhud 40/40, village_perf 33/33. `Documentation/PERFORMANCE_RULES.md`: rendering patterns section added.
- **Increment 3 (coordinator 15.11: crowd, PQ waves):** `rigbatch.js`: (1a) a merged cloth part that deforms has its merged vertices patched in place (`PATCH`, `?rbpatch=0`) and gear pivots are learnt per gear piece: 'part changed' rebuilds in the crowd 14 → 1; (1c) cloth (`?rbcloth=0`), parts with children (`?rbkids=0`) and gear DataTextures (`?rbdatatex=0`) merge into a player's rig: a full rig ~35-70 → 14-17 draws. `online/avlod.js` (1b) `AVBATCH` (`?avbatch=0`): every baked player look of a level in one BatchedMesh (WEBGL_multi_draw) with its outline sharing the geometry: ~2 draws a look → 2-3 in all. Crowd N=100, same page, all on vs off (REP 3, relative): near 0.253 vs 0.375 ms CPU a player, **0.98 vs 4.91 draws a player**, 349 vs 745 calls a frame; 90 m ring 0.217 vs 0.245 ms, 1.02 vs 4.45 draws. (2) `RBPOOL` (`?rbpool=0`): the merged meshes of every rig wearing the same material (rigs of the same textures share one atlas) are drawn as one skinned mesh over one shared skeleton, each rig a slot of bones and vertex ranges (joined once, ~90k vertices a frame at most; a rig that blinks, is merged again or not drawn draws its own as before). PQ Lost Grove, all 5 waves (29 monsters), same page on/off/on: monsters 76 → 21-25 draws (view 52 → 18, shadow 24 → 3), **frame 182 → 136-155**; perf158 mean calls 128-149 vs 165. The < 100 target is NOT reached: the rest is the hero's hit sparks and rings (`fx.js` impact: ~20-24 sprites a frame while she cleaves), red telegraphs (~15), the grove (~45 view + ~20 shadow) and the hero (~10). Probe: `tools/perf158.mjs` `CENSUS2=1` (draws by path), `CENSUSAB=<rigbatch flag>` (one frame's draws on/off/on, same page), crowd `ABFLAG=<flag>|ALL166`, `REBBY=1`.

## 2026-11-14 — Party quests' third art pass: no squares, trees, task props, water, lava, monster spots (branch `pqlook165`)
- **Roy (14.11):** "its graphics are at level 0.. the whole game should shout 'take a SCREENSHOT'.. The whole area of the entrance to the PQ also looks awful"; then on the pqlook163 grove shots: "what are all these squares? It looks like a different game. Invest more in the trees, in the OBJECTS that need to be clicked, in the water. Fix the positions of the monsters."
- **How** (NEW `js/online/dungeons/pqart3.js`, called from `pqart.js`): forge lit furnaces, lava rivers/fields and lava falls (all lava one mesh); labyrinth bull reliefs; grove silhouette trees and the game's own trees (`chunks.js` vegKit, one InstancedMesh per kind), a flowing stream with a spring fall, foam and glints; court far columns and moving caustics; loom starfield and gold threads; every lobby plaza laid of irregular stones (`pavePlaza`). NEW `pqprops.js` (from `pq.js` prop()): each task prop gets a base, a cage / frame / crown, and one additive cue (ground glow, column of light, turning gem) shown while its ring is; its static parts baked.
- **Squares removed:** path flags and stepping stones (worn earth now), kerb boxes → pebbles, square point sprites → leaf / round sprites, hard ends of the edge shade, the grove arena's flagstone ring and floor pebble tiles (`pqlook.js`), grove flower boxes, stream blocks, pale water / fall planes, maze and court-lobby diamond tiles (`dress.js`), and the relief's per-cell tint checkerboard (`reliefmesh.js`: tint per corner, smooth).
- **Monster spots** (`instance.js` NEW `settleSpot`, used by `spawn` unless `exact`/`ctx`): a spot on a task prop (2.5 m), in either doorway, at a wall's foot (1.6 m) or on a blocked cell moves to the nearest fine floor spot. Client-side, same on every page; counts, kinds, levels, rules untouched. 13 first-wave/task spots move (forge 3, court 4, maze 2, loom 4).
- **Follow-up (same branch):** the grove arena's root arches (added by pqlook163) now hug the rim from outside, low (they crossed the arena and hid the floor, boss and telegraphs); grove standing stones, mushroom caps and path pebbles round, low and dark (they read as cubes); the labyrinth's bull reliefs set in the north wall's face in the courts and oath chamber, where the game camera sees them (the mural hall keeps its place).
- **Draws** (main pass, fewest per room, master → branch): grove -33%..+9%, forge 0..+8%, court -7%..+4%, maze -9%..+9%, loom -9%..+4%.
- **Tests:** NEW `tests/pqlook165_look.mjs` 59/59; `pqlook163_look.mjs` 56/56; `pq159_bosses.mjs` (kabeiroi, helike, PER=4) 18/18. Shots `shots/pqlook165_<pq>_<view>_{before,after}.jpg`.

## 2026-11-14 — Party quests' second art pass: paths, landmarks, light, motion, monumental entrances (branch `pqlook163`)
- **Roy (14.11):** "I just went through the first PQ.. its graphics are at level 0.. the whole game should shout 'take a SCREENSHOT'.. The whole area of the entrance to the PQ also looks awful, it must be improved significantly."
- **How** (NEW `js/online/dungeons/pqart.js`, called from `pqlook.js` dressRealm / dressLobby): per quest an art table (path, palette, far land, light rays, drift, mood per room, light per boss phase) and per room a landmark (grove: herms, flowering oak, fallen Pan head, waterfall, giant mushrooms, Pan's shrine; forge, court, maze and loom their own). Every room: a textured winding path (follows the relief), dark shade bands along the walls, warm pools and dapples, the land beyond the north/west walls, scrolling waterfalls / molten falls, one drift Points. Arena: the boss's light, a lamp riding on him whose colour (and the fog's tint) follows `R.onPhase` (read only). Solid parts go into pqlook's baked group; the rest is 2-4 extra draws per view.
- **Entrance:** the old lobby plaza/rings/small gate are replaced (for the five quests) by a monumental gate: ragged paved plaza fraying into the land, three steps, two piers with runes and banners, lintel + stepped pediment with a glowing mask, a light curtain in the doorway, a 26 m beam over it (landmark), the god's statues, bronze braziers, the quest's flanking mass (cypresses, basalt chimneys, colonnade, horned towers, golden spindles), a night lamp.
- **Fixed on the way:** the grove arena's heart-tree crown hid the shrine room and its hoard; it now steps aside while the hero is north of the arena (`dress.js` groups it). Gameplay untouched: rooms, floors, colliders, spawns, boss logic, task props.
- **Draws** (main pass, fewest per room, master → branch): grove +9-10%, forge +11-23%, court +8-21%, maze +10-25%, loom +3-11%.
- **Tests:** NEW `tests/pqlook163_look.mjs` (gate + beam, lobby taken down, floor cells and colliders unchanged by the dressing, phase light, crown, dispose, leave). Shots `shots/pqlook163_<pq>_<view>_{before,after}.jpg`.
## 2026-11-14 — Second performance pass: main-thread savings with the same picture (branch `perf164`)
- **Roy (14.11):** "go over the whole game and see where optimisation is possible ... 15-20 FPS in all kinds of places (especially in the MASTER villages) and in COMBAT".
- **Render** (`render.js`): a two-sided see-through plain material (telegraphs, skill effects) is drawn back faces then front faces from `Material.onBeforeRender` without three's two program lookups per mesh per frame (`pxfx.js`, `fx2d.js` hooks tagged `sideFree`); pxRig keeps each rig's mesh list until a node is added or removed (`subVersion`).
- **Rigs** (`rigbatch.js`): a merged part's world matrix (and its outline hull's) is a `LazyMat`, worked out only when read (raycast, hover, getWorldPosition, a held weapon); merged parts shown/hidden from an array. **See-through** (`seethru.js`): a still mesh keeps its bounds and size test between rebuilds, and one found too far is skipped before its materials are looked at.
- **Page** (`main.js`, `ui.js`, `waypoint.js`, `online/overhead.js`, `mouseaim.js`): HUD classes/texts written only on change; what is under the cursor is asked once a frame, at its start (again after any key, click, pointer move or page change). **Terrain** (`terrain.js`): road queries without arrays (same numbers at 49,400 points).
- **Kill switch:** `?opt164=0` (all of the above but the HUD write guards and terrain). **Probe** `tools/perf158.mjs`: `PROF=cpu|heap`, `PSAVE`, `TRACE=1`, `AB=<tree> REP=n` (interleaved medians), scenes `spikes`/`field155`, soak `SETTLE`; `tools/perf164_tree.mjs` (call tree of a saved profile).
- **Result** (SwiftShader 640x360, main-thread CPU ms/frame, interleaved A/B medians vs master): fight15 34.1 vs 37.4, city 23.8 vs 26.8, vil_warrior 20.2 vs 22.7, pq 12.5 vs 13.3; fight alloc 1.58 vs 2.45 MB/frame. The halving targets were NOT reached (see the perf164 report for what remains and the trade-offs).
- **Tests:** NEW `tests/perf164.mjs` 14/14 (pixel-identical frames with each saving on/off, exact lazy matrices, same raycast hits, same see-through candidates). perf158_hires 22/22, freeze 13/13, perf_combat 9/9, perfhud 40/40, mobs64 56/56, aim78 30/30, village_perf 33/33, roads_octilinear 2/2; mouse_aim 26/1, combat57 (13-14 fails), fade77 (2 fails) fail the same on master. Shots: `shots/perf164_fight.png`, `shots/perf164_athens.png`.

## 2026-11-14 — Heroes' clothes slimmer, less bombastic (branch `look160`)
- **Roy (14.11):** "Make all the items a bit slimmer, less bombastic (I mean the clothes)."
- **How** (NEW `js/slimgear.js`, called from `models.js` equipGear / setDress): when a helmet, body or footwear piece is put on a hero (`rig.isV`: Val, online women and men), every vertex standing off the body is pulled in toward it, keeping a share of its stand-off (torso .4, skirt .5, collar .35, upper arm .35, shin .38, head .45; long skirts below mid-thigh keep their fall). The body is measured on the rig itself (surface sampled into reach tables round torso / arm / shin / skull), so nothing is pulled inside it. The battle dress under armour and the three creator outfits are slimmed once the same way (outfits keep their skirts' cut). Copies of geometry, cached per piece and body; no per-frame cost. Weapons, shields, wings, capes, hair, NPCs and monsters untouched. `?slim=0` shows the old look.
- **Changed:** the online man's leather shoulder guards (war kit) now hide under body armour as Val's steel ones do (`heroes.js`), so armour pauldrons can sit closer.
- **Result:** width+depth of every set piece at rest: helmets -18%, body -15%, footwear -8% on average (min 2%, max 29%); sheets in `shots/look160_<job>_before/after.jpg`.
- **Tests:** NEW `tests/look160_slim.mjs` (+ `tests/look160_sheet.html`, contact sheets: views and idle/run/attack/roll/sit/ride poses, both bodies) 4/4.

## 2026-11-14 — Launcher 1.7.6: a self-update never leaves the player without a launcher; launcher.log (branch `launch162`, rebuild of the lost launch146)
- **Roy (13.11):** "after the LAUNCHER does an UPDATE it just QUITs by itself; it should stay and let me press PLAY on CAMPAIGN or BETA". Cause: a release that carried a newer launcher made the launcher start a silent, windowless setup and quit at once; nothing was shown, and a setup that stalled or failed started nothing.
- **Hand-over** (`lib/selfupdate.js`, `lib/updateflow.js`): `handover()` is async and resolves only on the child's `spawn` event; a setup / script that cannot start is `SU_SPAWN`, the job's launcher step fails and the launcher stays open with the existing banner. win-setup: a hidden PowerShell watch script (`setup-watch.ps1`, `-SetupPid`) waits for the setup, records `failed` when it left no result, and starts the launcher if none is running 20 s later.
- **Setup** (`build/installer/launcher-setup.nsi`, `splash/splashwin.c` + rebuilt `SplashWin.dll`): `/S /RELAUNCH` shows the splash on its own ("Updating… NN%", new `SplashWin::Progress`, standalone mode for a windowless silent setup), ALWAYS starts a launcher at the end (new on success; old when the launcher did not quit within 2 min or the install failed), writes `update\setup-update.log` and `update\self-update-result.txt` (ok / busy / failed). The splash stays English-only as before (Latin font).
- **Log** (NEW `lib/logfile.js`): `%APPDATA%\SerpentsOath\launcher\launcher.log` (1 MB, one old generation): start, displays with refresh rate, `app.getGPUInfo('basic')` adapters + feature status, the display the game window opens on, job failures, the self-update steps, crashed child processes, and `QUIT <where>: <why>` for every exit (single-instance, self-update, vsync-restart, window-all-closed, will-quit fallback) + `EXIT code`.
- **Page:** after a failed launcher update (this run or the start after it) the main button is CAMPAIGN (not UPDATE) and BETA ONLINE stays enabled; the banner adds "You can keep playing…" (he/en/es); the status line no longer says "press UPDATE" then. A pending game update is still UPDATE. Game window: `backgroundThrottling: false`. No new GPU switches. Version 1.7.6.
- **Tests:** NEW `launcher/test/launch162.test.mjs` 12/12; selfupdate 20/20, install 25/25 (helpers: the watch spawn recorded apart), hercules 13/13, account 26/26, scan, music, minsize, stickykeys, winshape pass; manifest 9/1 (site-r33 missing, as before). `e2e-selfupdate.mjs` (Linux Electron 43.7.11, run as 1.4.0) 32/33 (updated for the new behaviour; the one miss is the download-progress sampling, timing). NSIS compiled with makensis 3 and the silent setup run under Wine: success (new launcher started, result ok), launcher-busy (2 min, result busy, old kept), unwritable file (result failed, launcher started); splash seen in a silent run. Not run: real Windows, the PowerShell watch script, the PowerShell swap scripts.
## 2026-11-14 — Damage numbers x1.15, DoTs in 4 ticks, the drachma coin, half the town crowds (branch `dmg155`; rebuilt after the 13.11 loss)
- **Roy (13.11):** "enlarge the DMG numbers by 15% again"; "lots and lots of ticks of 1 ... tick every half second, 4 times and that's it"; "DRACHMAS - the LOOT that drops does not look like our icon"; "cut the number of people in half (in the cities)".
- **Numbers:** `js/combattext.js` NEW `FLOAT_TEXT_K` 1.61 (1.4 x 1.15) for the floating numbers/labels (`ui.js` columns + `--ftk`, `style.css` default); the monsters' level tags keep `COMBAT_TEXT_K` 1.4.
- **DoTs:** NEW `js/dotticks.js`. `Enemy.addDot` (weapon specials, set/family passives, campaign skills, synergies, the net copy in `authority.js`) keeps its old stacks for readers but queues what each application added to the old total (dps x time, or a full stack's refresh) per monster per kind, paid in 4 ticks 0.5 s apart, remainder on the last; the 8 update loops (entities, boss, knights, hamadryad, ferry, isle_foes, masterboss, dungeon boss) tick the queue. `skillcore.js` statuses (job / catalog skills) owe their old n ticks and pay them the same way, one number a kind per foe; `left` still counts down at the old rhythm. Rogue Coup de Grâce bursts the queued debt; mage's burn mastery adds to it. Tooltips (`weapons.js` specialText, `catalog.js` sets + families, `skillui.js` pattern line) say "in 4 ticks over 2s" (he/en/es). Monsters' DoTs on the player unchanged.
- **Drachma:** `itemkit.js I.drachma`: one coin, the icon's picture (`EXTRA_ICONS.drachma`) on both faces, dark-gold rim, leaning back 20°, unlit, geometry/materials shared by every drop (was a heap of six silver coins).
- **Towns:** `poi.js planFolk` drops every second plain villager after the first (campaign and online, online after its 40% cut); `citykit.js Crowds.add` keeps every second walker and idler (online after `thinIdle`). Roles with a function untouched.
- **Tests:** NEW `tests/dmg155_dot.mjs` (A + B), `tests/dmg155_town.mjs` (C + D, against master). Shots: `shots/dmg155_drachma.png`, `shots/dmg155_town.jpg`.
## 2026-11-14 — GM / admin commands and the map's halls and PQ pins, rebuilt (branch `gm157`; the lost streams gm144 and map148)
- **Roy (13.11):** "Complete GM / admin command system" (his spec, uploaded 13.11); "the MASTER HALLS ... only after talking to CHIRON the first time and again when taking a second profession ... on the map exactly like other towns. The PQS marked differently from all the other CAVES, an icon of their own."
- **Server:** migration `20261214100000_gm_commands.sql` = `upload-next-sql/gm144.sql` byte for byte (tables gm_commands, gm_audit, gm_confirm, gm_idem, chat_ignores; RPCs gm_registry, gm_exec, gm_command_set), appended to `setup.sql` by hand. `tools/gm/make-registry-sql.mjs [--check]`: the SQL registry block from `js/online/gmcmd/registry.js` (they agree).
- **Page (online only):** `js/online/gmcmd/` registry (156 commands, he/en/es), panel (/cmd window, confirmation dialog), index (chat dispatch through gm_exec with nonce + idempotency key, client-run commands, the server's gm_cmd / gm_notice / gm_timer), strings, style, dev (stand-in server for tests). Hooks: `layer.js` (install/dispose), `chat.js` (ignored players' lines dropped). Until the SQL runs: /cmd says the server part is not installed, new commands get the chat's usual answer, /specialevent answers that it is reserved. `Documentation/GM_COMMANDS.md` (the gm144 audit).
- **Map:** `jobplaces.js` the hall beacons from Chiron's first talk until the first oath and while `flags.secondOath >= 1` without a second job, otherwise `mkPlain: 'village'` (`maps.js`); `lobby.js` PQ pins kind `pq`; `ui.js` sprite `party`, `MK_ICON.pq`, TIER 51, MM_RANK 4, legend after Portal; `i18n.js` "Party dungeon (PQ)".
- **Tests:** NEW `tests/gm157_sql.mjs` (local Postgres, setup.sql), `tests/gm157.mjs` (data + game, stand-in server), `tests/gm157_map.mjs`; `tests/map_icons.mjs` 2.1/2.2 follow the new rule (a fresh character's Den is a village; the halls are halls after Chiron's first talk). Results: gm157_sql 60/60, gm157 data 6/6 + game 23/23, gm157_map 13/13, map_icons 15/15.
## 2026-11-14 — Party quests: the boss stays inside, more and harder boss moves, the rooms and the entrance dressed (branch `pq159`)
- **Roy (14.11):** "the boss in the PQ again broke through the borders of the map... too boring in his attack; his life is fine but he needs more kinds of attacks and to be harder (I killed him alone very easily at level 27)... its graphics are at level 0... the whole area of the entrance to the PQ looks awful".
- **Out of bounds, cause:** main.js's bodies' shove moves every actor; every monster's update undoes a shove into a wall (`keepOut`), the dungeon bosses' update (`DungeonBoss`, and so PartsBoss / DeepBoss) never did, so a hero pressing into the boss walked it through the arena wall (repro: 110 m out). **Fix:** `boss.js` keepOut at the top of its frame, `contain()` at the end of every frame (whole body inside the arena rim, never on a wall / pillar / void), landing spots of burrow / dive / leap on open floor (`bodySpot`); `instance.js containFoes()`: every run monster its page runs ends the frame on open floor.
- **Boss moves:** NEW `pqmoves.js` (leap, volley, fan, rush, summon, rain, cleave2), played by all three boss classes, telegraphed >= MIN_WIND, synced as the old parts (ctx.hit, g.proj inside the boss's update, adds from the runner). `content.js PQ_BOSSES`: 4-5 new parts per boss in the phases (HP unchanged; Ananke's last "two forms" phase unchanged), shorter gaps (gapS ~-25%) and paces. The boss takes x1.25 while it calls the rain.
- **Look:** NEW `pqlook.js`: painted floor textures per quest (realm.js / deeprealm.js, relief mesh wears it too), room dressing baked (forest edge, debris, set piece per arena), one glow mesh, one Points of motes, per-room light/fog moods and key lights; grove walls as mossy banks, round tree crowns (dress.js); the lobby: plaza, road, themed gate, statues, braziers, banners (lobby.js -> dressLobby).
- **Aim:** the added moves (fan, rush, leap) stop turning toward their target once less than MIN_WIND is left, so the last red shape always stands >= 0.8 s before the blow. The boss's fallback floor spot stays inside the arena (Ananke on a fallen plate at the rim was put in the doorway's passage).
- **Look, light:** the forge (x1.4) and the labyrinth (x1.3) get more sky and sun light in every room. Draw calls per room stay within ~+20% of master (the dressing alone, measured hidden vs shown: +4 to +5 calls; bigger jumps in a shot come from the fight's own telegraphs and adds).
- **Tests:** NEW `tests/pq159_bosses.mjs` 45/45 (all five: every part forced near the walls with the boss shoved every frame, telegraph-before-blow, adds cap; env ONLY / PARTS / PER). dungeons_rules / dungeons23_rules: same failures as master (old pre-PQ expectations).
## 2026-11-14 — The satchel: 1.8x squares, card beside the item, closes with the shop, the figure's pose and stutter (branch `inv156`)
- **Roy (13.11, rebuilt after the lost inv147):** "make the INVENTORY squares 1.8x larger"; "the QUEST section can go from the INVENTORY"; "when you leave a shop there is a delay until it also leaves the INVENTORY"; "the ITEMS' info attached to the ITEM you are on (as in MapleStory)". **(14.11):** "the character in the PREVIEW must stand normally, now it is stuck in a weird pose. And the window itself stutters a bit."
- **Satchel** (`style.css`, `js/ui.js`): squares 46 -> 83 px (gap 4 -> 7), the item at 72 px (3x its 24 px sprite, nearest-neighbour, on whole pixels: crisp), drawer 444x600 -> 764x700 (beside a shop `shopdock.js` sizes it to the room left, its grid wraps to fewer columns; beside the trade window up to 764). No Quests tab (a request for it opens Weapons); the quest log (U) is untouched. The hover card sits beside the hovered square (right, else left; top level with it; under / over only when neither side fits).
- **Shop:** `shopdock.js` closes the docked satchel in the same frame as the shop; only a swap to the sale window and back (`data-swap`, set by the shop's own close in `ui.js` / `sellwin.js` / `fusion.js`) keeps the old 400 ms grace. A click in the shop redraws the satchel only when its contents changed; the satchel follows a dragged shop once a frame.
- **Figure:** online, the still (`online/stillpic.js`) now stands in the game's own idle stance (`heroes.js settle(..., aside=false)`; the picture pose `holdAside` stays for the sanctuary / creator / Hall of Fame). Campaign keeps her live rig. Stutter: `preview.js` draws her rig in a scene of its own (lent for the draw, put back at the same place), so a preview frame no longer walks and re-matrixes the whole world (2,869 objects -> her 574), and `rigbatch.js` (`R.only`) swaps only her batch in and leaves the frame's rig sync and culling to the main view; the draws come on every second game frame (was a 45 ms clock: on the 2nd and 3rd frame by turns). Dragged cards move by `translate` (no layout per move). Picture quality unchanged (same lights, same renderer, same size).
- **Measured** (headless swiftshader, campaign, CPU profile, inclusive): the figure's work per game frame while hovering 40 -> 10 ms, while dragging 24 -> 8 ms; world matrix walks in a preview draw 1 -> 0. `ui.invPerf` keeps live counters.
- **Tests:** NEW `tests/inv156_inventory.mjs`.
## 2026-11-14 — Movement and aim: speeds, monster hitbox x1.3, blows face the cursor, the run near monsters (branch `move154`)
- **Roy (13.11):** "the top run 20% slower, the normal walk 5% slower, the time from walk to run 10% shorter"; "enlarge the monsters' HITBOX by 30%; while walking / running, in attacks the character always (no matter what WASD does) looks toward the mouse". **(14.11):** "from walking to running it should not stop near monsters, only if it really entered combat: as long as it was not hit, or the player decided to attack, it can run". (13.11's work was lost with the working copy; rebuilt.)
- **Speed** (`js/runblend.js`): BASE_SPEED 6.534 -> 6.2073 m/s; top auto-run 13.068 -> 10.4544 m/s (AR_MAX 1.6/.95); AUTO_RUN wait 5 -> 4.5 s, ramp 5 -> 4.5 s; trailRef (1 + (AR_MAX-1) x .815) / FAST_RUN (same ramp point as before); SPRINT_CAMPAIGN = 8.91 / BASE_SPEED (the Shift sprint stays 8.91 m/s). `js/online/avatars.js` reads other players' run against AUTO_RUN.trailRef (its teleport cut-off kept at the old 32.3 m/s).
- **Hitbox:** NEW `js/hitbox.js` (HITBOX_K 1.3, hitR / hitH) used only by her hit tests on monsters: the blow's sweep hurtbox and instant cone + slam (`main.js`), skill targeting (`skillcore.js`, `skillstd.js`, `skills.js`, `skillbook.js`, `skillpacks/seg12.js`, `skillsv2/class/rogue`), online basic arrows / orbs (`online/jobarms.js`) and job skills (`archer`, `warrior`, `mage`, `mage_skills`, `mobility`, `jobt1`, `synergy`), the mount's trample (`vehicles.js`), chain procs (`passives.js`), cursor / assist / soft-lock picks (`mouseaim.js`, `aimassist.js`, `combatfeel.js`). The body radius (collision, walking, the monster's own blows) and the training dummies are unchanged. No server change.
- **Facing** (`js/entities.js`): a blow begun on the move (Mouse and keyboard) turns with the cursor for the whole blow, then keeps facing it for AIM_LINGER .6 s (the chain gap) and while the attack is held; the steps follow WASD.
- **Run near monsters** (`main.js` g.engaged, `entities.js` autoRun): the auto-run is cut only once she was hit or struck (and the fight that followed is still on), not by a monster hunting nearby; her own blow / skill still cuts it as before. g.inCombat is unchanged for everything else (stamina, Ctrl speed-up, mounts, fast travel).
- **Tests:** NEW `tests/move154_movement.mjs` 22/22 (measured: walk 6.207 m/s, top 10.453 m/s, ramp 4.6 -> 8.9 s of running, Shift sprint 8.908 m/s; hit at 1.295 x radius, miss at 1.31 x; facing within .03 rad through and after a moving blow; run to its top beside a hunting hound, cut by a hit and by her own blow). `tests/aim78.mjs facing` 11/11 (its after-the-blow check now waits out AIM_LINGER). Shots: `shots/move154_*.jpg`.
## 2026-11-14 — Performance pass: hi-res view, shadow every 2nd frame, see-through rays, leaks (branch `perf158`)
- **Roy (14.11):** "The FPS only gets worse from moment to moment ... 15-20 FPS ... especially in the MASTER villages and in COMBAT"; "the way the character looks in the inventory PREVIEW right now, that is how the game should look".
- **Look:** `render.js` HIRES: the view drawn at the screen's own pixels, 4x MSAA on high / 2x on medium, capped at 8.4 MP, outlines at the preview's width (`?hires=0` the old 2-px grid; the low tier keeps it). `nightsky.js` stars stay one game pixel. Sun shadow map redrawn every 2nd frame (`?opt145=0` every frame; a new/resized map at once). F3 (`perfhud.js`): worst frame, the screen on the GPU row, a row "shaded X MP, view Nx, shadow Y MP, pass P"; the Copy line carries them.
- **CPU:** NEW `js/rayfast.js` (see-through rays walk a triangle grid, three's exact answer; was ~2/3 of a master village's frame), `hover.js` (shape measured only when the widest capsule could be under the mouse; merged copies left out of the bounds), `projectiles.js` (telegraph materials pooled), `shadowmerge.js` (its wait counted in view frames).
- **Leaks** (soak: villages + towns + fights, `tools/perf158.mjs soak`, LEAK=1 names them): master villages kept ~800 geometries per visit (`mastervil.js` dispose), rigs gone for good kept theirs (`rigbatch.js` + NEW `js/gpufree.js`), crowd figure meshes (`folk.js`), each killed monster's HP plate texture (`entities.js`). Per round of the soak: +850 geometries -> +6 by the third round; heap flat.
- **Numbers** (probe NEW `tools/perf158.mjs`, SwiftShader, main-thread CPU ms/frame / draw calls master -> branch): warrior village 68 -> 23 / 314 -> 278; PQ room 29 -> 14 / 123 -> 93; city 54 -> 52 / 359 -> 283; 15-monster fight 43 -> 46 (noise) / 332 -> 308.
- **Tests:** NEW `tests/perf158_hires.mjs` 22/22; perfhud 40/40; combat57 death 22/22; mobs64 56/56; village_perf 33/33; perf_combat 9/9 (now with `&opt145=0&hires=0`); mastervil_live 21/4 and see_through 22/2 fail the same checks on master.

## 2026-11-11 — city_grand_terraces: shop-row keepers reached at their counters (branch `rhodes98`)
- **Failure:** on master after shops95 + terraces88 + stuck87/96, `city_grand_terraces` "people: rhodos: the 5 townsfolk within 50 m are reached from the square" failed with `armourer:none` (in other runs Delphi's armourer, depending on which villagers had spawned near the terrace).
- **Cause:** not the terrace, a wall, a canal or a misplaced booth. The check plans a click-to-move walk to each villager's own spot (snapped up to 2.5 m). A shop-row keeper (shops95) stands behind her counter in a strip about 1.3 m deep between the counter and the back rack, closed at the sides by the wares and the next booth. The 1 m grid click planner can never end a walk in there, so the check fails for every row keeper with a booth on both sides, in every city. In the game, clicking a person doesn't start a walk (clickmove.js hands that click to talking), and she is talked to across the counter from the booth's front.
- **Fix (test only, no game change):** `tests/city_grand_terraces.mjs` reaches a row keeper at the front of her booth (2.3 m out, snapped 1.2 m, as `tests/shops95.mjs` does). NEW check: every shop-row booth within 50 m of a grand terrace is reached at its counter from the square, whether or not its keeper has spawned (deterministic).
- **Tried and dropped:** invisible blocks filling the strip behind the counter. A click on the keeper then snaps to just outside the booth, which the 1 m planner still often can't end on. Online, Rhodes's artificer booth stands on the mouth of the sea-gate road, and the block made `stuck87 online` wedge there (with today's open strip she squeezes through). Moving that booth would drop Rhodes's artificer out of the online row.
- **Tests:** `city_grand_terraces` 97/97, `shops95` 26/26, `stuck87` 28/28 (campaign + online).

## 2026-11-11 — Reward budgets: the open security findings fixed (branch `logic94`)
- **Roy (11.11):** "Do whatever is needed so we are protected" — the findings logic92 left open (SECURITY_AUDIT.md #1, #6, #7, #12, #14, #15), without changing honest players' pace.
- **Server:** NEW migration `20261211140000_reward_budgets.sql` (setup.sql regenerated; standalone `upload-next-sql/logic94.sql`): per-character rolling EXP / drachma budgets (an hour and a day, `private.reward_ledger`; EXP 4,800 kills + 12 bars of level L+5 an hour, drachmas 6,000 kills' coins + 30 sales; the fastest honest hour stacked is <= 0.85 of it) — past them the excess is refused and the GMs alerted (never a ban); the save's item/kit buckets now cut; dungeon rewards capped 4/hour and 12/day per dungeon (REWARD_CAP); dungeon_ack checks the gear's level (NEW `private.item_base_level`, generated by NEW `tools/item_base_levels.mjs`), grade and loot-table levels; job_refund pays characters made after the migration only server-recorded purchases (at most the fee); witnesses never ban, NEW `admin_anticheat_confirm` (GM); exp_potion_boost takes a potion out of the saved satchel.
- **Page:** `js/online/dungeons/*` (REWARD_CAP message he/en/es, error lists), `js/exppotion.js` (tells the server before the save), `js/admindrop.js` (`/flags` shows `#id`, NEW `/confirm <id>`), `js/online/progress.js` (header). Docs: SECURITY_AUDIT.md statuses + budgets, dungeons/DESIGN.md cap.
- **Tests:** NEW `tests/reward_budget_sql.mjs` 49/49; every `*_sql.mjs` passes (trade_sql 110/110: the 5 old failures were an empty `hero.jobKit {}` the server's save adds, not a trade bug; cross_job / hercules / anticheat migration-order checks were stale lists); `anticheat.mjs sql` 119/119 (expectations updated: vacuum alerts, forged purse dropped, item cut). dungeons_rules 128/2 (the 2 calibration failures are on master too).
## 2026-11-11 — Shops: smaller, no flickering logos, one shop row per town, a look per trade (branch `shops95`)
- **Roy:** "What you did was just enlarge them... shrink all shops by about 20%; the shop logos flicker, fix that; shops should have defined places so you don't have to search for them, and it's clear where each one is; maybe change the shop's look so it's clearer which shop sells what."
- **Flicker cause:** city53's board painted the icon on a plane lying exactly on the board's face (box .08 thick, planes at +-.04) and drawn double-sided, so the two depths fought (z-fighting, also in the post pass's depth outline); its canopy stripes overlapped by 2 cm and fought the same way. Fix (`js/citykit.js` iconBoard): each icon one-sided, SIGN_GAP 4 cm clear of the board, with a polygon offset; stripes edge to edge.
- **Smaller:** `makeShopFront` built at SHOP_SCALE .8 (post 5.4 -> 4.3 m); `poi.js` dress moves it in by the same factor so the canopy stays over the keeper. Only the priests (temple door / village shrine) still wear it.
- **Shop row:** `poi.js` planShopRow: every town and village keeps its weaponsmith, armourer, trader, alchemist (+ artificer online) side by side in one row of booths on its square, always in that order left to right, across the square from the waystone where it fits (27/36; else the other side or a turn of the village square), on a walled town's agora the line of stalls along the main road; a street crossing the line leaves a gap. Planned after the rest of the town: every building, temple, terrace, citadel and the folk list are identical to master; only loose market dressing on those spots (stalls, awnings, goods, carts) makes way, a stall kept per merchant. Online, Elaia/Delphi/Mytilene have no room for a fifth booth: the artificer keeps her old place there. Maps/minimap marks follow (tradeSpots); their text and the town-arrival note say "shop row on the square".
- **Booth look** (`citykit.js` makeShopBooth, kit `shopBooth`): awning in the trade's colours, counter, the trade's fixed icon board over the front (no more swinging), pennant in its map colour; wares per trade (weaponsmith: blade/spear rack, glowing brazier, anvil, barrel of spears; armourer: shields, helmet, armour stand, big shield; trader: rug, scales, crates, sacks, gold-banded strongbox; alchemist: bottle shelves, amphorae, green cauldron; artificer: tools, crystals, workbench, grindstone). Bakes into the town's merged meshes (5 draws as a lone prop), colliders on posts, counter, rack and wares.
- **Tests:** NEW `tests/shops95.mjs` 26/26 (row shape/order/side, seats and map marks, planner reach from the waystone to every booth in 16 towns, keepers in their booths, scale, icon depth gap and polygon offset, per-trade looks, draws, online). `city_terraces` 60/60 (shop-front check updated to the 80% size and the booths), `city_grand_terraces` 87/87, `city_exits campaign` 14/14, `npc_overlap` (5 towns, campaign+online) 12/12, `mapicons` 50/1 (the same online icon overlap fails on master).

## 2026-11-11 — BETA ONLINE server security audit + hardening (branch `logic92`)
- **Roy (11.11):** "I want the game as protected as possible, both in the logic of how things work and physically." Server/logic side (the launcher scan is hercules91's).
- **Audit:** NEW `Documentation/SECURITY_AUDIT.md` (findings by severity, fixed / not fixed and why, dashboard settings Roy must change: leaked-password protection, Auth rate limits/CAPTCHA, GitHub branch protection + secret scanning + 2FA).
- **Fix:** NEW migration `20261211130000_security_hardening.sql` (setup.sql regenerated; standalone copy `upload-next-sql/logic92.sql`): anon keeps only the 12 signed-out functions (forum writers etc. revoked; authenticated loses nothing); dungeon satchel grants (incl. drachmas) claimable only by their own character (GM /drops as before); the save check's item/kit allowance is also a per-character bucket (alert only, single-save rule unchanged); `login_email` 30 failures per address / 15 min; anonymous bug reports limited per address and to 2/3 of the hourly cap; `cave_kills_add` and `rt_nudge` rate-limited (same answers); client address from `cf-connecting-ip` first (`private.req_ip`, used by `ac_ip_hash`). No RPC signature or client change. `tests/sql/pg.mjs` gains opt-in `supabaseGrants` (Supabase's default grants).
- **Tests:** NEW `tests/security_sql.mjs` 28/28. Re-run: anticheat sql/notice/vac 118+ passed (1 pre-existing migration-order check), account_sql 57/57, cave_cycles_sql 8/8, forum_sql 83/83, bank_invite 34/34, dungeons 86/86, dungeons23 32/32, dungeons_deep 25/25, roles 64/64, skillsv2 42/42, who_jobs 7/7, startisle 16/16 + early 20/20, jobs_strpoints 18/18, server_checks sql 34/34; trade_sql 105/5, hercules_sql 21/1, cross_job_sql 18/1 fail the same on master (stale migration-order lists / jobKit). `db.test.mjs` not run (no docker daemon).
## 2026-11-11 — HERCULES third-party program check (branch `hercules91`)
- **Roy (11.11):** "add those checks to HERCULES ... as protected as possible, both logically and physically (third-party program checks)". Client/launcher side only (server logic audit: `logic92`).
- **Change:** new `launcher/app/lib/scan.js` (main process, user mode): running programs (Windows: one long-lived PowerShell helper, Win32_Process + version info cached per path, visible window titles/classes, DLLs in the launcher's own processes, running drivers, CheckRemoteDebuggerPresent; macOS `ps`; Linux `/proc`) matched against the signed list `hercules/hercules-signatures.json` (new package file, signed via hercules.json + the release manifest; HERCULES 1.0.0 -> 1.1.0). Plus the launcher's own debug state (inspector, `--remote-debugging-port`, ELECTRON_RUN_AS_NODE, NODE_OPTIONS, devtools). ONLINE only: refused before start while a `block` tool runs (he/en/es message naming it); every 45 s while online, a warning over the game and the online window closed if it still runs 60 s later. CAMPAIGN untouched. Only the matched signature id is reported (`public.hercules_scan_report`, migration `20261211120000_hercules_scan.sql`; low client flag, never a ban). The game's soShell bridge refuses the attestation, handshake and session when the integrity chain broke under a running game (or devtools opened online in a strict run). Terms §3 and Privacy §1 (he/en/es) and the HERCULES explainer say what is checked and sent (Terms version not bumped: Roy's call). Launcher 1.7.4 -> 1.7.5.
- **Verification:** `node --test launcher/test/scan.test.mjs` 14/14; hercules 13/13, install 25/25, account 26/26, minsize 3/3, selfupdate, winshape, stickykeys, music pass; manifest 1 known fail. `tests/hercules_scan_sql.mjs` 21/21. Windows PowerShell helper and Electron e2e not run here (no Windows, no Electron).

## 2026-11-11 — Combat overhaul phases 2-8: swept contact, visual hit-stop, reactions, level-70 grips, pairs retired (branch `combat93`)
- **Roy (11.11):** "Do exactly what is written in the MD" (SerpentsOath_Weapon_Combat_Animation_Overhaul.md), after `combat81`'s audit + body layer.
- **Change:** NEW `js/combatcore.js` (swept arc / thrust / fan / bash contact between frames, per-event windows, hit ledger, grid broadphase, visual stop numbers) and `js/impact.js` (spec 8.2 knockback by family x mass, anti-stunlock, poise). `main.js g.combatSweep` replaces the timed cone for her melee (walls block, whiffs counted, one damage event per blade); hit-stop is a pose freeze (`visHold`) and its old time a fixed pad after the finisher (`catalog.js comboPad`: combo length / DPS / blow sizes unchanged). Arrows sweep their path; online hits carry an event id the runner dedups (`authority.js`). Level 70 (character level): a second one-handed sword / axe (warrior) or dagger (rogue, style `dagger2`) in the off hand (`gear.shield`), 2H + shield from 70 (was 100, texts updated), arcs x .85. Pairs retired: never rolled / sold / crafted / given; an owned pair becomes two halves (same set, level, grade) on load / receipt; GM Twin Blades of Light exempt. Eight dagger archetype items (online rogue, solo, at the outfitter) with `geometryArchetype` data and models.
- **Server:** `server/supabase/migrations/20261203120000_combat93_grips.sql` (copy: `upload-next-sql/combat93.sql`): bases table, pair -> half, hero split, off-hand rule, trigger on characters, one-time migration of worlds / bank / open trades. Idempotent.
- **Tests:** NEW `combat93_core` ALL PASS, `combat93` (browser), `combat93_sql` 28/0, `combat93_bases` (writes the SQL VALUES + vectors). `motion` 26/0, `bodyswing81` 30/0, `attack_speed` 17/0 (no world-slow emulation any more), `knockback` 82/0, `walkatk` 59/0, `swing73` pure 12/0; tests updated to the MD: `swing73` (plain sword push in 8.2's range), `items_test` (2H + shield refused at 69; a pair becomes halves). Final results of the last runs: see the branch report.
- **Not done / partial:** server-side combat authority (none exists); stamina costs for 2H + shield; archetype attack clips; class parameter module, turn limits, sockets / IK, running / strafe attacks (MD phases 3-4). Docs: `COMBAT_IMPLEMENTATION_NOTES.md` section 3-4, `WEAPON_BALANCE_TABLE.md` section 4, `COMBAT_AUDIT.md` 6.1.
## 2026-11-11 — Release version label v1.111126 (branch `ver90`)
- **Roy (11.11):** "call the version you are releasing now v1.111126 (1, a dot, the version's date 11.11.26)".
- **Change:** `js/update.js` new `BUILD_VERSION = '1.111126'` (the label players see); `BUILD_ROUND` stays 46 (update checks, serial, bug reports' `r46`, HERCULES `requires.gameRound`). `launcher/build/make-release.sh` reads it: TAG defaults to `v<BUILD_VERSION>` (else `v<round>` as before) and passes `--version` to `release.mjs pack` (manifest `game.version`). Launcher (`app/main.js` model install/remote carry `version`; `app/ui/launcher.js` instV/remV) shows the version label everywhere it showed the round (installed line, UPDATE/DOWNLOAD sub-line, status lines, "Play version", facts), falling back to the round for old markers/manifests; update decisions stay by serial. In-game: the site notice reads an optional `version` from version.json (fallback: round); the bug report window says "The game version (v1.111126 · r46)" (stored build still `r46`). Launcher 1.7.3 -> 1.7.4.
- **Tests:** launcher unit tests; release.mjs pack/finalize/verify on a temp dir with a throwaway key (manifest game {round 46, version "1.111126", tag "v1.111126"}, asset URLs under /download/v1.111126/); launcher page rendered with old/new models (en/he); update notice + bug report text checked in Chromium.
## 2026-11-11 — Camera lifted clear of mountains beside her (branch `peek89`)
- **Roy (11.11):** "there are various times when you stand right next to a mountain and then see the water through it. 1. limit geography height, or 2. zoom out when standing close." Option 2 (mountain shapes unchanged).
- **Cause:** the fixed follow camera (~29 m out, pitch .98: ~24 m up, ~16 m back) stood inside a slope rising on its side of her, or had the slope inside its 4 m near plane; the cut-away ground showed the far sea under the world (farland.js is not drawn under a chunk). A ridge between them hid her. Not see-through (seethru.js skips terrain) and not LOD holes (chunks have no LOD).
- **Change:** NEW `js/camterrain.js` (pure): the smallest lift s (distance x (1 + .55 s), pitch + .42 s) that keeps the camera 2.5 m above the ground, the ground out of the near plane and her chest in sight; eased in fast, held .6 s, eased back to the player's zoom. `js/main.js` camOffset uses it (follow camera, both styles; not in the realms, at a grave or in talk shots); s = 0 on open ground, so the camera there is exactly as before. `docs/camera_hades.md` row added.
- **Tests:** NEW `tests/cam_terrain89.mjs` (pure, a whole-map sweep in node: 229 of 240,621 walkable points blocked before, 32 with the camera inside the ground, all cleared at lift <= .65, none left for option 1; then the game: the hero walked into the worst mountain edges, every frame checked).
## 2026-11-11 — Grand terraces in every city: higher levels, wide winding stairs (branch `terraces88`)
- **Roy (11.11, reminder of city53):** "In all the cities (not the small ones) make levels (terraces). I don't mind them being higher, with beautiful stairs, so you can climb where you need if you want, even if it's just for beauty."
- **Change:** NEW `js/citykit.js` grandGeo / makeGrandTerrace (kit `grandTerrace`): levels 2.4 m apart (six .4 m treads), 5.2 m flights that wind round it (front, left side, right side, back) so it climbs high on a town's room; stepped stringers under sloped balustrades, urns on the newels, a balustrade round every level (colliders on its line), cypresses, a colonnade + brazier on the crown; marble (Athens, Elaia, Corinth, Delphi, Rhodes, Pella), limestone (Thebes, Larisa, Sparta), limestone with red columns (Knossos). One merged prop: 3 meshes like the garden terrace, ~5-6k triangles. `js/poi.js` planGrandTerrace (after the citadel, own random stream: nothing planned before it moves; 16 m from gates, 8 m from canals/bridges, 4 m from roads, off squares and lots), grandDecks (walkable levels + step decks), layTerraces (garden terrace decks laid after it).
- **Where:** a new site in Athens, Elaia, Rhodes, Pella (3 levels, 7.2 m) and Delphi (2 levels, 4.8 m: the only room inside its walls). Thebes, Sparta, Corinth, Larisa and Knossos had no room left, so their first garden terrace (3 x 1.6 = 4.8 m) is raised in place into a 3-level grand one (7.2 m, same site and kept room). Villages (incl. Piraeus/Mytilene) unchanged; the other garden terraces unchanged. Campaign and online identical.
- **Tests:** NEW `tests/city_grand_terraces.mjs` 87/87 (found, climb up+down flight by flight, no pockets on a .7 m grid, no gaps between decks, random walk, townsfolk spots off the footprint and reached from the square, online same). `tests/city_terraces.mjs` 60/60 (count check now accepts a raised terrace; orient includes grandTerrace). `tests/city_exits.mjs campaign` 14/14.
## 2026-11-11 — The last stuck spots in towns: roads into walls and stoas (branch `stuck96`, base 75a2e51)
- **Roy (11.11):** "every place in cities where the character gets stuck" — the 8 layout snags `tests/stuck87.mjs` still listed (5 towns x campaign/online).
- **Found:** Korinthos road #10 crosses the wall 25 m from the gate it shares (crossings within 30 m share one gate), so the way ran on into the curtain wall and a tower; Knossos and Pella: the way down to the harbour gate started on the square, under the agora's stoa, into its back wall; Delphoi ring street fountain: no longer on master (0 hold-ups there since terraces88); Elaia E exit planter: not a block (the walks 1.2 m either side pass, the walk out starting on it passes; only the walk in ended on a point inside the planter).
- **Change:** `js/poi.js` new `endWays` (after the town is planned): a road sharing a gate ends on the lane inside the wall (which leads to that gate), the harbour way starts behind the stoa. Only `S.streets` (the ways walked: the crowd's paths, the test) change; walls, stoa, paving, houses, lots and trees are untouched (lot-by-lot, tree-by-tree diff vs master, campaign + online: only those 3 streets' points differ). `tests/stuck87.mjs`: a gate walk in ends at the near side of a planter/lamp standing on its inner end point.
- **Tests:** `stuck87` 28/0 (was 18/10; Elaia 12, Korinthos 4, Knossos 2, Pella 7 detours left round visible things); `city_exits` campaign 14/0, online 14/0; `city_grand_terraces` 87/0. Sea-way starts reachable from the agora round the stoa (grid search with her colliders): Knossos 48 m, Pella 44 m.
## 2026-11-11 — Stuck spots at town bridges and gates; water gates opened with landings (branch `stuck87`, base e9bfb10)
- **Roy (11.11):** "areas in cities, e.g. near bridges, make the character get stuck ... the openings (gates) that face a river are blocked; integrate it properly, maybe with a bridge; fix it in the graphics and make it passable".
- **Found (NEW `tests/stuck87.mjs`, the hero walked frame by frame through every town's streets, gates, canal bridges and road bridges within 500 m, campaign + online):** 114 hold-ups before. Causes: canal bridge ends 0.5-1.3 m above the quay (a ledge), parapet colliders straight inside the flared mouths (invisible stubs), parapets/hump running over the quay streets (Larisa), water gates in the wall ring grated shut, a field wall built across Piraeus' new W gate road.
- **Change:** `js/props.js` makeStoneBridge: optional water span `pl` (parapets and hump only over the water, flat cobbled ends with sloped shoulders), end aprons down to the bank (`BRIDGE_APRON`, `bridgeApronY`), parapet colliders follow the flare; water gates with `args[2] === 2` open (no grate) with stone landings each side (`GATE_LANDING`). `js/poi.js`: canal bridges pass `pl` and get matching decks + apron decks; ring water gates are opened with a landing deck unless the landing would overlap a bridge (then grated as before: Larisa, Thebai); `planExits` records the exit ways and `planFarmland` drops a field wall lying across one. `js/overworld.js` walkable: a deck seam up to 0.3 m is a curb step.
- **After:** 68 hold-ups, all but 8 detours round visible lamp posts/planters/fountains; the 8 are layout (Korinthos road #10 into the wall/tower, Knossos road #7 and Pella road #11 into a stoa's back wall, Delphoi ring street fountain, one Elaia planter on the gate line, passed 1.2 m to either side). Athenai 2 and Elaia 1 water gates now walkable. Lots vs HEAD: only those gates' args and the bridges' extra `pl` arg differ.
- **Tests:** `stuck87` 18/10 (the 10 = the 8 layout snags x campaign/online); `city_exits` campaign 14/0, online 14/0 (now also walks a landed water gate); `gates80` campaign 37/3 (same 3 as on HEAD without this change); `r33_physics` slope ledge wall water 17/17; `movement_v2` 33/3 (same 3 on HEAD). Pictures: `/mnt/project-files/serpents-oath/stuck87/`.
## 2026-11-11 — Whole-body attack swings, alternating R->L / L->R (branch `combat81`, base 4b726f9)
- **Roy (11.11):** "in attacks the WHOLE body should do the movement, not just the arm; R->L then L->R alternating for faster attackers; smooth" + his spec SerpentsOath_Weapon_Combat_Animation_Overhaul.md.
- **Changed:** `js/models.js` BODY_SWING / BODY_PROF / bodySwing (body coil + follow-through per damage event, sideways weight shift with planted feet, dip/drive, head follow; class profiles per weapon family; `?bodyswing=0` off), pose fields hx/hd (PN 31), sweepDir no longer overwrites the frame's KS; new `js/attackdefs.js` (read-only attack definitions from STYLE); `js/entities.js` bindStyles; `js/online/jobarms.js` dagger moves 0/1 re-keyed as R->L slash / L->R cut (timing unchanged). Docs: COMBAT_AUDIT.md, COMBAT_IMPLEMENTATION_NOTES.md, WEAPON_BALANCE_TABLE.md. No balance, timing, server or SQL change.
- **Fixes found by the tests:** the shoulder-line lead walked arms through their IK seams (now the turn is on the body); the head's added turn is clamped to +-1.5 rad (a 180-degree Euler flip on the polearm sweep); no sweep on overhead blows (great weapon slam, sword charged chop) or the pair's flurry (`BODY_NOSWEEP`).
- **Tests:** NEW `tests/bodyswing81.mjs` rig + shots 30/0; `tests/motion.mjs` 26/0 (as master). In-game pictures mid-swing (R->L, L->R): scratchpad `c81/shots/`.
## 2026-11-11 — Quests: objective marks, no area, any order, bigger progress text (branch `quests85`)
- **Roy (11.11), campaign and online:** 1. the tracker marks what must be done yellow; instead: not started = empty circle, in progress (1 of 3 boars) = the circle turns yellow, done = struck through. 2. no quest areas (the red dashed ring on the map): a boar counts anywhere; no order between objectives. 3. the semi-transparent yellow progress text 1.8 x bigger.
- **Change:** `js/quests.js` onKill no longer checks the step's ground (r + 40 m); `markGoals` gives no grounds (mob marks anywhere); `mapMarkers` no longer carries `area` (so `ui.js` draws no `.marea` ring; its drawing code is untouched). New `countSteps(q)`: the open set plus every kill / collect objective after it; kills count for all of them from the start (ahead counts in `st.x[i]`), `advance` carries the count of the step it enters and the existing `checkGroup` passes a met objective at once. `stepsOf` gives `started` and shows the counts / done of objectives ahead. Non-kill/collect steps (talk, visit, find, chest, use, ext, return) keep their order: they are where-to-go steps. Hunts (spawns near the step's place) and the arrow's `inside` still use `r` (guidance only). Quest data unchanged.
- **UI:** `ui.js` tracker and `questlog.js` steps add class `go` for an objective under way; `style.css` (end): pips are circles, `li.cur` empty, `li.go` gold; `li.ok` unchanged. `#qbanner` text 22 -> 39.6 px (small screens 18 -> 32.4). `questlog.js` banner wrapper follows `countSteps` (an objective ahead shows its count, "done" when met).
- **Server:** no SQL. The server keeps no quest objective counts, areas or step order (only the start isle's boat step index, an ext step, unaffected).
- **Tests:** NEW `tests/quest_anywhere.mjs` 24/24 (campaign + online; screenshots of the tracker's three states and the banner). Updated for the removed area: `mob_marks.mjs` (far boar now marked) 25/25, `map_stable.mjs` (no `area` on the mark) 24/24. `quest_parallel` 26/26, `quest_ui` 67/67. Screenshots: scratchpad `quests85/` (not committed).
## 2026-11-11 — Skills window smaller, only the jobs taken; STATS window 30% smaller with Combat Power and details (branch `panels83`)
- **Roy (11.11):** skills window: "shrink it significantly, keeping the same principle; don't show skills that don't belong to the current job; a job's skills appear after taking that job". STATS: "shrink about 30%; show how strong the character is overall and its stats (speed, power...), plus a section that sums up all the stats and describes the character's state, like MapleStory".
- **Skills (campaign and online):** same layout, controls, keys, double-click cast, BIND and drag to the bar; smaller grid (`js/ui.js` SKG: 84 x 88 cells, was 116 x 108 / 112 x 120), tiles 44 px, card column 236 px; window 760 x 540 (was 1000 x 700) in the campaign, 740 x 560 (was 1220 x 960) online (`style.css` compact block, `online/jobtreeui.js`). Online the tree holds only the job tiers she has taken and, for the mage, her own path (`jobtreeui.js` taken); the "Other professions" tab (r37) is no longer shown (the skills stay hers, locked as before). The campaign keeps all its trees (it has no jobs).
- **STATS (online only, the window exists only online):** 392 px wide (was 560), tighter rows (each stat's long line is its name's hover). New Combat Power box (`js/charsheet.js`, read from the game's own maths: Hero.stats, Hero.W, swingDamage, paceOf/styleRate/hitsPerSec, skillBase, g.statDamage): the number = her expected damage a second (higher of basic blows and the sword-equal skill blow, with power, attack speed and crits); blow and skill damage range (x.92-1.08), attack rate, move speed (m/s), crit chance and multiplier. "Details" opens the sum-up: state (job, level, health and mana now) and every stat's total with its sources (level, weapon, points, gear, set, blessings), caps marked. `rpg.js` exports `statLayerOf` (read-only). Point rows, Confirm / Clear / Recommended / Lethe, preview and keys unchanged.
- **Tests:** NEW `tests/panels83.mjs` 15/15 (online + campaign); `online_skilltree window` 9/9 and `prof staff` 37/37 (assertions updated to the new rule; prof sql part skipped: the shared Postgres was in use); `jobs_stats math game` 58/58; `hotbar_drag campaign` drags from the smaller window to the bar and keys (27 checks seen passing). Pictures (small): scratchpad `panels83/before`, `panels83/after`.
## 2026-11-11 — Combat and streaming CPU pass (branch `perf86`)
- **Roy (11.11):** "the FPS is still not good enough ... no need to load map parts more than ~10 seconds of travel away ... when there's COMBAT the FPS really drops".
- **Profiled first (`tests/perf_bench.mjs`, NEW):** headless (SwiftShader), fixed random seed, scenes world / city / combat / oncombat; loop, update and render-submit ms, per-section updater ms, draw calls, triangles, JS heap allocated per frame, style/layout (CDP), `PROF=1` CPU + allocation profile, `CENSUS=1` draw census (by owner, past-the-fog draws, materials/geometries/programs made per frame). Found: in a fight the monsters' white hit blink drew each blinking rig part by part (`rigbatch.js` rbPause: a satyr ~147 draws instead of ~3), and a windup glint sprite (`bestiary.js` glint, flickers many times a windup) re-merged the whole monster rig at every flicker (~18 GPU buffer uploads each). The open world was already light (92 draws, 1 drawn past the fog).
- **Change:** `js/rigbatch.js` flashOn: when every merged part wears the one blink material, the merged meshes draw in it (pixel-identical; `?norbflash` = old); sync ignores a non-mesh leaf (sprite) shown/hidden/moved (it holds no merged part). NEW `js/reach.js`: 10 s of the local character's measured travel (never under her walk, teleports ignored); `js/chunks.js` keeps a chunk only within max(draw distance, what the camera sees through the haze = fog.far + camera distance, reach) + 16 m (was draw distance + 58 m always; `?noreach` = old); `js/overworld.js` passes seeR; `js/main.js` ticks the reach. Loading, the minimap and world map unchanged.
- **Numbers (combat, 24 monsters, same seed, master vs branch, headless):** draw calls 1621 -> 398 a frame, loop 244 -> 145 ms, render submit 209 -> 116 ms, heap allocated 2.77 -> 1.04 MB a frame, geometries made 2.5 -> 0.8 a frame. 8 blinking monsters: 1426 -> 146 draws. On foot 21 chunks kept instead of 25 (furthest 165 m instead of 212 m).
- **Tests:** NEW `tests/perf_combat.mjs` 9/9 (blink draws and pixels vs old path, glint no re-merge), NEW `tests/perf_reach.mjs` 8/8 (reach, kept chunks, nothing visible dropped, minimap draws).
## 2026-11-11 — Hands out of sight, the palm's angle (branch `hands82`)
- **Roy (11.11):** "sometimes the characters' hands are not visible"; "fix the palm angle a bit, sometimes it looks funny".
- **Not the batch:** a draw-time check of every hand (Val, other heroes, townsfolk) through random weapon swaps / unequip / stow / outfit / hide-show / lazy checks found every hand drawn, merged with its current shape on its bone; batched vs unbatched game frames match (only the fountain's water differs). The rig batch was not dropping hands.
- **Cause 1, the wrist (`hands.js` roll):** the rest / carry / fighting poses aim the weapon by turning the hand bone, often 85-130 degrees about the handle (sword and great axe at rest, the pair of blades, the spear's left hand). The ball hand hid it; the hand with fingers bent its wrist that far, the palm flat out sideways, and folded in behind the forearm, the bracer and the grip's wraps: out of sight, or a broken-looking wrist. Now a gripping hand turns about its handle (the hand bone's z; the weapon and every bone stay exactly as posed) until its wrist meets the forearm; the wrist keeps only its own play (at most ~65 degrees, was up to 130). `rigbatch.js bendOf`: a hand part that is its own anchor (it turns on the hand bone) still bends its wrist with the forearm.
- **Cause 2, the grip size (`hands.js` surfRadius):** grips were sized to the thinnest part through the hand, the bare core of the handle, so the fingers closed inside the leather bands and rings (fingers inside the handle on most catalog weapons; the trident, village spear, a great axe almost wholly). The handle's surface is now found by rays where the fingers close (guards, discs, blades passed through), sized up to 5.2 cm.
- **Palm at rest (`hands.js` REST_TURN):** the relaxed hand turned 22 degrees about the forearm (palm toward the thigh and a little back, the back of the hand showing forward-out), the wrist laid to it. Attack motion untouched (no bone or timing changed).
- **Verification:** NEW `tests/hands82.mjs` 6/6 (presence through random states for 6 rigs, fingers outside the handle on 101 grips, rest palm, wrist bend); on the previous code it fails grip (most weapons), rest palm and wrist bend (94-126 degrees). `tests/hands.mjs` 147/147 (its batched-wrist check now finds the hand's record wherever its anchor is), `tests/body76.mjs` 31/31. Draw calls unchanged (Val + sword 6 = 6), 3-5 more skeleton bones per armed hero.
## 2026-11-11 — Jobs: no stat requirement, STR only to level 10, the masters in houses, clearer master quests (branch `jobs84`)
- **Roy (11.11):** (1) no stat requirements for job advancement; (2) until level 10 the stats auto-raise only STR, taking a job resets every stat (spent as before), the server is the authority and existing characters migrate safely; (3) each master inside an impressive house in their village, its interior its own map with only the master, out of the door back in front of it, the old separate master spot gone; (4) every master quest clear and achievable (where, how many, nothing outrunning the class; advanced jobs much more effort).
- **(1)-(2):** `js/online/balance.js` ADVANCE_PRIMARY all 0, `joblessStrAdd`; `jobsdev.js` (dev stand-in) and `stats.js` follow the server. SQL `server/supabase/migrations/20261202184000_jobs_no_stat_req.sql`: `private.tier_primary` 0, `private.jobless_str` + trigger `characters_jobless_str` (jobless level change: the points of levels 2-10 into STR, only adds), a one-time idempotent pass on existing jobless characters (<= 10: STR only, same number of points; > 10: unspent points up to 72 into STR; characters with a job untouched). The first job already resets the page (`job_advance`, unchanged). `setup.sql` regenerated. Job dialogue no longer names a stat when none is needed.
- **(3):** NEW `js/online/masterhouse.js` (the house outside: two storeys, porch, door, roofs, per-job colours and touches, a body collider; the hall inside: columns, dais, braziers, the master alone). `masterarea.js` builds the house's hall in place of the outdoor master maps (realm `masterhouse:<hall>`; the duel's floor is the hall's); `mastervil.js` places the house (`C.house`) where the round-4 gate stood or the nearest clear spot (warrior beside the west stoa, archer on the yard's west side, rogue on the rim by the way in), level ground and no trees under it; villagers say "in the great house with the red/green/dark roof". `interiors.js` exports FlameSet/glowPools/brazier. The mage keeps Hecate's temple (already an enterable building with its own interior).
- **(4):** quest texts name the place (deer in the meadow beside Artemis' Grove, bears round Olympia, ...); the archer's deer step keeps a herd of 4 just outside the grove while it is open, slower than her (run 4.6 m/s); counts raised for the advanced tiers (war 3: 30->40, war 4: 40->60, arc 3: 25->40, arc 4: 40->60, mag 3: 25->40 each path, rog 5: 30->60).
- **Tests:** NEW `tests/master_houses.mjs` 21/21 (houses, door label, own map, only the master inside, duel floor, back out, deer herd, jobless STR; SHOTS=1 pictures); NEW `tests/jobs_strpoints_sql.mjs` 18/18 (migration pass, trigger, Lethe, first job reset, SQL vs balance.js); `mastervil_live` 25/25; `village_perf` (warrior, archer, rogue) all within budget; `quest_prereqs` 3049/0; `jobs_places sql` 21/0 (its auto_allocate expectation now STR 72); `jobs_core` 30/0; `server_checks` 42/0. Not run: the long per-job game suites (`jobs_warrior/archer/rogue/mage`, `masterboss`).

## 2026-11-10 — Walled towns: a way out on every side (branch `gates80`)
- **Roy (10.11):** "in all the cities you can exit from every direction; add more exits so it's convenient".
- **Change (`js/poi.js` planExits):** after a walled town is fully planned, each side (N/E/S/W quarter round the square) with no way out gets a city gatehouse (the road gates' `cityGate`) cut into one of its curtain-wall stretches (the stretch's wall replaced by the gate + short walls to its towers, a paved passage, wild scatter kept off the way out); Athens gets two per side, and any town one where two exits stand >110 degrees apart. Only where the way is clear from the lane inside to 26 m out (dry, gentle, no lot/tree/canal/story site); the new gates stay out of the planning grid, `S.gates` (guards) and the world's reservations, so nothing else moves. New: Athens N +2, Elaia N/S/SE +3, Rhodes E/S +2, Pella S +1, Piraeus W +1 (9 gates). Delphi N: no clear way (it still has an exit at its NW corner). Campaign and online share the map; the server never sees positions/walls, so no SQL.
- **Tests:** NEW `tests/gates80.mjs` (grid search with the click-to-move probe, walked with `Player.moveBy`, master vs branch, nothing-else-moved check) 40/40 campaign, 40/40 online; `city_exits` 28/28, `chunk_worker` 45/45; `city_terraces` 74/75 and `city_levels` (crash in startisle MasterBoss) fail the same on master. Pictures: `/mnt/project-files/serpents-oath/city-exits/`.

## 2026-11-10 — See-through: the masters' sanctuary no longer fades whole; tall trees fade instead of a round window (branch `fade77`)
- **Roy (10.11):** (1) "in the MASTERS' area everything suddenly turns transparent, for no reason"; (2) "in the big trees it makes a circle you see the character through, instead of making the tree transparent like the other things".
- **Cause (1):** the Sanctuary of the Four Paths (`online/startisle/build.js`) is baked into one mesh per material, each ~26 m across, all under one prop node whose meshes' centres all sit in the middle, so `seethru.js` took it for one prop: any ray that clipped any column / step / altar faded the whole sanctuary, floors included (repro: 1170 faded meshes on a 76-spot walk, 1134 with no line of sight through them).
- **Fix (`js/seethru.js`):** a prop node is "wide" by its meshes' bounds (not centres), so the sanctuary fades mesh by mesh (floors are never the thing in the way, so never fade); a mesh of a wide node over 6 m in radius fades only round the line of sight (twin define `ST_FRAG`: per-fragment weight by distance to the lines camera -> her, in front of her, not below her feet). Ordinary props (houses, temples) unchanged.
- **Fix (2) (`js/chunks.js` TALL_SEE, `seethru.js okMat`):** the tall trees' round screen window is gone (only the clip of a crown within 11 m of the lens stays); tall trees are instanced see-through occluders like the other trees (the whole tree fades to ~30%).
- **Tests:** NEW `tests/fade77.mjs` 10/10 (before: walk 5 fails; no unjustified / floor / huge fades, local fade leaves the picture far from her unchanged, a real box occluder still fades, a tall tree covers her with see-through off and fades whole with it on); `see_through` 24/24.


## 2026-11-10 — Prote: one way across the island, never back; the island 20% smaller (branch `route79`, from master `f70677a`)
- **Roy (10.11):** the first island's quests make no sense location-wise, NPCs send you back and forth; start at one edge and progress comfortably to the other side, never go back. Then: make it smaller, at least 20%.
- **Before (measured in the game, `tests/route79.mjs` MEASURE=1 on master):** spawn + Kleon west of the middle, the Circle in the middle, Phaedra at Skala on the south shore, crows/geese in the eastern meadows (back to Skala 249 m), billies on the northern ridge, Lykon *by the Circle*, boars in the eastern meadows, Old Tusk and the fire at the ruins on the eastern headland (back to Lykon 296 m and 354 m), then the boat back at Skala's pier (223 m south-west). Walk **2943 m**, of it **928 m** going back to a giver; land levels by distance from the village in any direction, so nets / crows / billies / boars were all level 3.
- **After (west -> east):** village + spawn on the west edge -> Kleon -> the Circle (east of the south-west hill) -> Phaedra at Skala (south shore) -> nets round Skala -> crows/geese in the meadows just east of Skala -> billies on the ridge north of the road -> the boars' road -> Lykon at its end, 40 m before his old tower -> Old Tusk and the fire at the ruins (eastern headland) -> Nausithous' boat at a new landing just past the ruins (the exit). Every new place lies further east; ways back are only the quest hand-ins (55 m to Phaedra, 8 / 0 / 38 m to Lykon). Walk **1051 m**, back to a giver **101 m**. Land level now rises along the way (`startisle.js isleLevelAt`: progress along village -> ruins, LV_STEP 112): nets 2, crows 3, billies 4, boars 5, Old Tusk 6. Island dry land 0.492 -> 0.317 km² (-36%; 844x788 -> 680x624 m): `terrain.js BLOBS.prote` radius x0.8, centre unchanged. Pictures: `/mnt/project-files/serpents-oath/startisle-route/route-before.png`, `route-after.png`.
- **Changed:** `js/startisle.js` (SITES moved; new sites `road`, `lykon`, `landing`; `ROUTE`, `progressAt`, `isleLevelAt` by progress; `pierOf(key)` + `boatPier()`; roads along the way), `js/terrain.js` (prote radius), `online/startisle/index.js` (Lykon at his site facing the road; boatman and boat at the landing; a character saved where the land no longer reaches is woken at the nearest haven on load), `build.js` (the boat gets its own pier at the landing; Skala keeps its pier and fishing boats), `voyage.js` (sails from the landing), `content.js` (hunt grounds: nets r190->110, crows/geese r170->125, billies r170->120, boars `east` r260 -> `road` r100; Old Tusk unchanged), `guide.js` (boars' area named "the road to the old tower"). Quests, rewards, NPCs and their order unchanged. **Text** (he/en/es) changed only where it named the old places: Lykon "by the Circle of the Masters" -> "on the road to the old tower" (Phaedra's line, the billies' step); the boat "Skala's pier" -> "the landing below the old tower" (letter offer and boat step, Lykon's two letter lines and his after-line, Phaedra's after-line, the guide's boat tip and advice). The early paid boat (Roy 07.11) is now also at the landing.
- **Server:** no SQL. The server knows only the island's centre and r 800 (`start_isle` config, unchanged and still covering it), Elaia's quay and the letter quest's boat step index 2 (unchanged); new characters' start is chosen by the page. Characters mid-quest: every arrow follows the people's live places (the quest data is code, saves hold only step indexes).
- **Verification:** NEW `tests/route79.mjs` 21/21 (whole chain in order in the online dev game; monotonic progress; short hand-ins; levels; dry legs without cliffs; walk / returns / island size vs master; people and the fire on dry land outside buildings). `tests/startisle_flow.mjs` (boars' kills at the `road` site) 44/44, `startisle_guide.mjs` (its letter/boat text checks now look for the landing) 16/16, `startisle_spawns` 9/9, `startisle_isle2` 21/21, `startisle_fire` 6/6, `startisle_existing` 12/12, `questmarks` 41/41, `voyage_arrive` 6/6, `map_stable online` 12/12, `quest_prereqs` 3049/0; `make-setup.mjs --check` up to date.

## 2026-11-10 — No square flashing at the cursor on skill spam; the hero faces the mouse (branch `aim78`, from master `f70677a`)
- **Roy (10.11):** 1. spamming Q (and other skills) shows an unclear square on the floor. 2. wherever the mouse is, the character should look there.
- **1, cause:** the aim mark (`mouseaim.js createAimMark`, a 1.1 m corner-bracket quad at the cursor) turned on the moment any skill key went down, but a skill casts on the press, so each tap only flashed the blurry square after the cast (every skill, every job). No other skill FX was found leaving a plane (scene scan). **Fix:** a skill key now shows the mark only once held `MARK_HOLD` (0.3 s); taps / spam never do. The mark itself, the bow / staff mark and the Aim mark setting are unchanged.
- **2:** Mouse and keyboard only (`main.js ctl.look`: the cursor's ground point while it is over the game canvas, not a window / HUD): standing she turns to the cursor (`entities.js` Player, smooth ~0.13 s); a blow and an aimed skill already snapped to the cursor (unchanged), walking she faces the walk (unchanged); the Kneeling Shot already turned to the cursor. Controller, Keyboard only and touch: unchanged. Online: facing goes out in `ry` (realtime.js sends on a 0.05 rad change), so others see it.
- **Verification:** NEW `tests/aim78.mjs` (spam Q x8 with whirl / quake / fireball campaign and pierce / bluearc online: no mark, no untextured plane, no mark pixels; old code fails 8/12 of these; hold still shows it; facing 4 directions, smooth, HUD ignored, Keyboard only ignored, walk faces walk, click while walking snaps to cursor). `tests/mouse_aim.mjs`: mark check holds the key past MARK_HOLD, window check resets facing before the cast; 26/1 = master (pre-existing "scheme keyboard: nearest foe" fail). nomouse67 10/0, kneel65 32/0, combat57 70/0, attack_rate 26/0, skills_cd 25/1 (known dash power fail).

## 2026-11-10 — Weapon off / bare hands, the bare body, a weapon left in the air (branch `body76`)
- **Roy (10.11):** (1) "sometimes the character has no hand"; (2) the starter weapon must come off into the satchel and be droppable, leaving her bare-handed, and the bare-handed blow must work; (3) with nothing in the body slot the hero shows bare skin with a simple linen loincloth (and a breast band on a woman), not the black dress; (4) "I equipped another weapon and the one I had stayed floating in the air forever".
- **Weapon off:** `weapons.js` FISTS (`fistsWeapon()`: 60% of the village blade, reach 1.8); `rpg.js` Hero.unarm / `fists` (saved as weapon 'fists', bare: no free spear back); `entities.js` Player.unequip; the paper doll's main slot (double-click / Delete / drag) calls `onUnequip` (`main.js`, `ui.js`); `dispose.js`: a starter weapon (village spear / blade / axe) out of the hand may be dropped, still never sold; online `avatars.js`, `inspect.js`, `heroes.js`, `jobs.js` take FISTS. `hands.js`: a bare-handed blow closes the hands into fists. `models.js carryV`: no crash when the weapon goes mid-carry. No server change needed (no SQL): nothing server-side requires a weapon.
- **Bare body:** `models.js setDress(r, 'bare')` + `bareKit/bareBody`: chest, shoulder caps, shins, feet in the skin's material, the hip block in linen, a linen front/back loincloth panel, a linen strophion on a woman; an empty body slot is 'bare' in `entities.js` and `online/heroes.js` (also heroOf for a save with its body slot emptied, and the inspect window via the presence's dress). The battle dress as an item, and under a cuirass, is unchanged. Note: an old campaign save with an empty body slot now shows the bare body instead of the black dress.
- **Weapon in the air:** `rigbatch.js` only noticed parts added/removed by child counts; swapping a weapon for one held the same way kept the count, so the batch kept the old weapon (merged, or as its own frozen bone) and never watched the new one. A node's parent is now part of its snapshot; a change re-merges the rig.
- **Hand:** not reproduced (every weapon style, unequip, blows, stow, gear on/off, batched vs not, NaN/empty geometry: hands always present). The weapon-swap staleness above is the only batch defect found near the hands.
- **Verification:** NEW `tests/body76.mjs` (campaign + online dev: 31/31). `hands` 147/147, `inv_use` 54/54, `item_dispose` 14/14 (dispose rule kept consistent with the worn rule), `r33_inv` 74/74 (its "double-click keeps a weapon" check now expects the weapon to come off, as Roy asked).

## 2026-11-10 — The big map's water meets the sea around it without a seam (branch `seam75`, from master `6ea1319`)
- **Roy (10.11):** zoomed out on the big map, the water around it and the map's own water don't connect; you can see they are separate.
- **Cause:** the world map's surround (`mapsurround.js`, round 10.11 bug C) drew its wave lines, flecks and streaks at full strength right at the map's edge (the map's open sea is plain there), pushed a shallow border cell's colour straight out as a stripe cut square at the edge, and had none of the map's per-pixel grain: a visible diamond round the map. (The 3D game's far sea plane is not reachable at the camera's max zoom: fog ends ~100 m out, inside the streamed chunks; `water.js` is unchanged.)
- **Fix:** the surround's sea edge colour is the border's sea colour averaged along the side (slowly widening, fading to the sea's average in ~64 map px); lines / flecks / streaks fade in over 0.3 map widths; the map's own 16 px grain tile (exact, aligned to the map's pixels) is laid over the surround (`ui.js` `.msgrain` div, `style.css`), the surround painted 4.5 % brighter to make up for it. The map picture itself, its pan / zoom limits and markers are unchanged.
- **Verification:** NEW `tests/seam75.mjs` (screenshot along all four edges, branch vs master): colour step 5.5 -> 1.1 (fit) and 6.7 -> 2.4 (max out), grain step 2.6 -> 0.2 / 0.3, within plain map sea's own. Pictures `/mnt/project-files/serpents-oath/water-seam/before.png`, `after.png`. `map_surround.mjs` (10/10), `map_stable.mjs` (24/24), `map_coords.mjs` (7/7) pass.

## 2026-11-10 — No moon on screen; stars only aboard the big ship at night (branch `sky74`, from master `0f31413`)
- **Roy (10.11):** the visible moon (round 58/59) is wrong: he meant atmosphere and lighting, not a moon on the screen; the stars should not show in the normal view either, only on the big ship when sailing at night.
- **Moon:** no disc and no halo anywhere (`skydome.js` dome shader, `nightsky.js` screen layer), campaign and online. Kept: all round-58 night lighting (moonlight colour / strength / direction, blue bounce, fog, day 2x / night 0.5x clock), the clouds lit on the moon's side, the moon's glitter path on the sea. `uMoonK` is still computed (nothing draws a disc from it).
- **Stars:** `sky.js starK` (0..1, eased ~1.5/s) multiplies `uStarK`; it goes to 1 only while the sky's override says `stars: 1`, which only the ferry crossing's realm sky sets (`ferry.js`). So the star layer over the game camera, the dome's stars (bow look-out) and the sea's star glints show only on the crossing's deck at night (not in the cabin, the Kraken's storm, or by day), fading in on boarding and out on making port.
- **Verification:** NEW `tests/sky74.mjs` (branch vs master: lights identical at 0/3/5.4/12/19.6 h, land night no stars / no disc, ship night stars / no disc, fades, shots). `night58_cycle.mjs` updated (stars 0 on land, full with starK=1). `stars59_nightsky.mjs` retired (it asserted the land star layer and the moving moon).
## 2026-11-10 — Weapon swing feel, more knockback, dramatic monster deaths (branch `swing73`)
- **Roy (10.11):** weapon movement should answer clicks like MapleStory / MU Online and be "a bit longer"; monsters need more KNOCKBACK; monster deaths more dramatic.
- **Clicks (`combatfeel.js SWING`, `entities.js`):** measured on master: the swing already starts and the tip moves in the first game frame after the press (spear thrust: 3 frames); the real gap was the buffer: a click in the finisher's last frames or early in its pause (.47 s) was dropped (buffer .35 s). Now a click is kept until the next blow may start (move end + finisher pause, or what is left of the pause) + .4 s. Cadence unchanged (chainAt, pauses, BASIC_SLOW 1.15 untouched); campaign hold-to-charge unchanged.
- **Longer swing (`models.js SWING_SHAPE`, `fx.js TRAIL_LEN`):** one-hit melee moves: a time warp before the hit (leaves the ready pose faster, hangs at the top of the wind-up, snaps into the hit; the hit frame is the same frame), and a follow-through sweep (shoulder line runs on .38 rad x family share, the body .45 of it, eased back in the recovery). Many-hit moves (pair's cross / flurry), the polearm spin, bows (Kneeling Shot and draw untouched) and horseback: unchanged. Trail: last .14 s of the blade path (was .1), lives .28 s (was .2). Swing durations / hit times unchanged.
- **Knockback (`knockback.js`, `entities.js kbHit / kbApply`, `combatfeel.js RECOIL`):** NEW `NUDGE`: a plain blow below the threshold slides the monster (small .5 / humanoid .38 / heavy .16 m x rank, x knock) with a .14 s stagger out of a chase; never a skill / tick / kill / boss / flyer / turret / busy body / online copy (the runner decides from the forwarded flags; positions sync as before). Threshold knockback x1.3 (.55-1.6 m; bodies .8 / 1.05 / .55). Visual recoil .09/.17/.24 -> .14/.2/.26 m.
- **Death (`corpse.js LAUNCH`, `Enemy.damage` keeps `_kill`):** the killing blow flashes (pooled impact sprite + 8 sparks), throws the body back along the blow (1.5 m x size factor sizeRef 1.9 / height, clamped .3-1.2; heavy / finisher / crit x1.35; bosses / giants x.3; stone / ooze / serpent / plant less, spirit none) and up .6 m in an arc with a turn, lands with dust + sparks and the old bounce, lies a beat longer (whole death x1.2), then the old crumble. 4 collision probes once per death cut the flight at walls. Reduced motion: unchanged short fade. No new objects, no network.
- **Tests:** NEW `tests/swing73.mjs` (pure 12/12, campaign 10/10 on the last run; online run before the last two test fixes: swing / buffer / latency / turn checks pass, its knock and death checks failed on test bugs fixed since, not re-run). Measured master -> branch (sword): press -> swing start and tip motion 1 game frame both (spear thrust 3 frames, both); swing .817 s, hit .267 s unchanged; tip arc 345 -> 363 deg (great axe 456 -> 479, dory 61 -> 74); max bone turn a frame 61 -> 53 deg; finisher-end / pause clicks lost -> kept; plain blow slide 0 -> .39 m (spear .2); death throw 1.3 m back, .63 m up. `tests/knockback.mjs` updated for the nudge (not run). Regressions: combat57 70/0, kneel65 32/0, mobs64 56/0, motion 26/0.


## Mana per level about +25% (mana72, Roy 10.11)
js/vitals.js: MP per level neutral 8->10, warrior 8->10, rogue 11->14, archer 12->15, mage 24->30 (flat mana draughts grow with meanMp). Level 1 stays 50 MP (server start pools unchanged). tests/vitals.mjs baseline updated; vitals 83/0, potions 71/0.

## 2026-11-10 — Nothing glows while dragging (branch `dragglow68`)
- **Roy (10.11):** dragging anything onto the keyboard view / the skill bar lit everything up yellow; the same in the satchel. Nothing should ever glow while dragging.
- **What glowed:** (1) every valid target got a gold dashed ring (`.dropok`: bar slots, keyboard keys, the keys tray, skill loadout slots, worn slots, her figure, the bag pane, the trade window's own side) and the others were dimmed (`.dropno-soft`); (2) the target under the pointer a solid gold ring + brightness (`.dropover`) or red ring (`.dropno`); (3) the ordinary `:hover` looks of whatever the pointer passed (bag cells' and worn slots' gold ring + glow, the bar icons' brightness, the keys' lighter face, the loadout slots' glow).
- **Fix:** `js/dragdrop.js` and the satchel engine (`js/ui.js` dndMove) no longer set any of those classes on targets (only the toss ghost keeps its own label); their rules are gone from `style.css` and `js/online/trade.css`; while a drag is on, the pointer is captured by the page root (`DND.hoverOff/hoverOn`, also the trade window's drag-out), so nothing under it takes a `:hover` look. Targets are still found by `elementFromPoint`; drops, refusals (shake + tip), Escape and the ghost are unchanged. Window moves (title-bar drag) and the keyboard's click-to-pick mode are not touched.
- **Verification:** new `tests/dragglow68.mjs` (campaign 36/36, online 20/20: computed box-shadow / outline / filter / animation / opacity / background of every slot, key, cell, worn slot unchanged during the drag, and the drop lands); `tests/hotbar_drag.mjs` check "target is lit" turned into "no target is lit".
## Launcher: steps aside for the HERCULES splash (minimize71, Roy 10.11)
After the launch gate passes, the launcher minimizes before the HERCULES splash, so only the splash and then the game show. It is restored if the game fails to open or load, and (as before) when the game window closes. launcher/app/main.js.
## 2026-11-10 — Launcher setup: a see-through splash instead of the wizard window (branch `splash69`)
- **Roy (10.11, approved mockup without its dark background):** running `SerpentsOath-Setup.exe` shows only the logotype floating on the desktop, a gold loading bar (~400 x 10 px, bronze border, #f6dc8a -> #c99a3a -> #9a6f22, bright leading edge) and a small English status line ("Installing... NN%", then "Ready! Opening the launcher..."); no frame, no buttons; then the launcher opens and the splash closes.
- **How:** new NSIS plugin `SplashWin` (C, mingw; `launcher/build/installer/splash/`: `splashwin.c` window, `render.c` drawing, `gen-assets.py` bakes the logo + Rubik Medium glyphs, `build-plugin.sh`; the DLL is committed in `installer/plugins/amd64-unicode/` so a release build needs no compiler). Per-pixel alpha (layered window + UpdateLayeredWindow), own thread, follows the hidden install page's progress bar (plus a slow creep while one big file unpacks, paused during a question), centred on the mouse's monitor, DPI-scaled, topmost until done, taskbar button with the setup's icon, draggable, soft dark shadows so it reads on light and dark wallpapers. The setup's own window is made see-through/hidden/off-screen; Alt+F4 / taskbar Close go to it (NSIS decides, as with the wizard: ignored while files are copied); if it hangs, the splash offers to end the setup. `launcher-setup.nsi`: `.onGUIInit` shows it, the end of the Install section calls Done + starts the launcher + 1.5 s (moved there from `.onInstSuccess`, which keeps the silent `/RELAUNCH`); the "still open" question box is now `MB_TOPMOST`. Silent/self-update runs, languages, uninstaller, registry, shortcuts unchanged. Launcher version not bumped (not needed: the setup is built from the same version; self-updates run silent and never show it).
- **Verification:** `build-launcher-win.sh` full build OK (payload = ZIP check passes). Wine 9 + Xvfb with a small test payload: splash shows and animates 0 -> 100%, files install, the launcher is started, setup exits 0; the "still open" question shows over the splash; SC_CLOSE during install is ignored and the install completes; `/S /RELAUNCH` shows no window. Preview from the same drawing code: `/mnt/project-files/serpents-oath/installer-splash/installer-splash-v2.png`. Not verifiable here: real see-through on Windows (Wine without a compositor draws the shadows black and briefly shows the hidden NSIS window), the hung-setup prompt, multi-monitor/DPI on real hardware.

## nomouse67 (Roy 10.11): right-click-to-move retired, back to WASD + RMB Guard + LMB attack

Roy updated to v42 and still had click-to-move: prefs.js saves the WHOLE prefs object on any setPref, so every player who changed any setting while v40/v41 had 'mouse' as the default stored controlMode 'mouse', and the v42 default flip did not reach them. Now: js/clickmove.js MOUSE_MOVE_RETIRED = true (mouseModeOn() is always false, ?mouse=1 included), prefs.js CONTROL_MODES = ['wasd'] (a stored 'mouse' reads as 'wasd'), and the Settings > Controls Movement row is gone. Keys are the pre-round-40 ones: WASD walk, Mouse2 = block (Guard), Mouse0 = attack. tests/nomouse67.mjs (10/10, campaign + online, with a stored 'mouse' and ?mouse=1); tests/mouse_move.mjs moved to tests/retired/ (it tests the retired mode).
## 2026-11-10 — Online: no glimpse of the title's 3D scene between Enter world and the loading screen (branch `charsel66`, from master `0cb4bfb`)
- **Roy (v42):** in ONLINE, after choosing a character, the temple "from the inside" shows for a moment before the loading screen.
- **Cause:** `sanctuary.js enter` -> `finish` removed the select screen and only then called `main.js startOnline`, which waits on three server calls (the Companion lease check `rt_hello`, `fetchCharacter`, the world clock) before `startGame` puts up `#loading`. For that wait (one round trip or more; ~2 s with 600 ms lag) nothing covered the page, so the home screen's 3D title scene (`buildTitle`: the ring of columns and statues, still `g.state = 'title'`) was what showed.
- **Fix (`js/main.js`):** `startOnline` puts the loading screen up first, synchronously, in the same task that removes the select (no frame between); `loadingScreen()` returns the one already up, so `startGame` carries on with it; on an error on the way (lease, not found, network) the select is opened again under it and then it is lifted. Campaign untouched (it never had one up before). No delay added.
- **Verification:** new `tests/charsel66_enter.mjs` 13/13 (stand-in Supabase via Playwright routes, 600 ms per call; per-frame sampling: Enter with the leave animation and with `?still=1`, 0 frames without a cover until the world loads (was 20/32 and 16/41 bare frames, screenshots showed the column ring), the loading screen opaque on the first frame without the select, the error path back to the select with its message and 0 bare frames (was 12/34), page load -> restored session -> select 0 bare frames, no page errors). Campaign `?play=1` smoke: reaches play, loading screen gone, no page errors. select_v2 / select_poses not run (need the docker stack).

## 2026-11-10 — Softer telegraphs, projectile reach capped to the shooter's range, 1.5 s hit immunity (branch `mobs64`, from master `9f1bf05`)
- **Roy (v42 feedback):** (1) the monster telegraphs are too harsh on the eye: 80% of their opacity; (2) some monsters' projectiles fly way too far (the birds around level 25/26); (3) the player must never take 10 arrows at once: 1.5 s of hit immunity after a hit.
- **Telegraphs (`projectiles.js TELE_ALPHA = .8`):** `TELE_K = .8 x TELE_ALPHA` (round 23's .8 times the new .8), so every shape that already used TELE_K (projectiles.js lane / circle / cone incl. their growing fill, boss.js, isle_foes.js, knights.js, online/jobs/masterboss.js, and everything that draws through `g.proj`: dungeon bosses, species moves, underfoes, giants, ferry, story) is at 80%; the warnings drawn outside it take TELE_ALPHA directly: `online/dungeons/deep.js` rings (base + all three per-frame pulses), `deeprealm.js` plate cracks, `kabeiroi.js` lava-channel warning, `bestiary.js` windup glint (opacity 1 -> .8). Colours and timings unchanged. Player-skill telegraphs (skillkit.js) untouched.
- **Projectile reach (`projectiles.js capReach(range, kind) = min(kind's reach, range x 1.15 + 1 m)`):** the shooter passes it as `fire(..., { reach })` (Enemy 'aim' in `entities.js`, the species volley in `species/abilities.js`); a straight shot shrinks away over its last 2.5 m and ends in a wisp of dust. The aim lane is drawn to the same reach (`min(max + 5, capReach)`). A lobbed volley now lands at the target's distance within that reach (was always 20 m out). Online: the shot event carries the reach (14th field) to every page; a shot from an older page falls back to its monster's range (or the kind's reach). No server/SQL involvement (shots are client-simulated; nothing server-side to keep in step), so no migration.
- **Before -> after (flown, m):** arrow/18-19 (centaur, bone archer) 32.9 -> 21.6-22.5; arrow/17 (gorgonites) 32.9 -> 20.3; spear/13-14 (jackal raider, stone soldier, petrified hoplite) 30.5 -> 15.7-16.9; spear/21 (Talos, Colossus) 30.5 -> 24.9; bone/13 (skeletons, Bone-Breaker vultures) 27.8 -> 15.8; icicle/12 (frost shades) 26.8 -> 14.7, icicle/15 (Khione's daughters) 26.8 -> 18.0; **bronze/15 (Stymphalian birds, lv ~25) 26.8 -> 18.0**; spark/13 25.4 -> 15.8, spark/15 (tripod) 25.4 -> 17.9; riddle/15 (sphinx) 24.5 -> 18.0; sting/11 23.3 -> 13.6; feather/12 (harpies) 22.4 -> 14.7; web/10 18.6 -> 12.3; song/12 18.6 -> 14.7; roots 16.0 -> 11.2-13.5; web/song 14 18.6 -> 17.0; tongue 9.5 -> 9.0; homing wisp / hex / frost unchanged (already within range: 7.0 / 12.6 / 13.6). Lobs land where aimed (unchanged).
- **Hit immunity (`entities.js HIT_IFRAMES = 1.5`, `HURT_GRACE = HIT_IFRAMES`; was 1 s):** the real cause of "10 arrows at once": the grace test `left <= HURT_GRACE` failed for every other blow of the same frame because `g.time + 1 - g.time` can come out a hair over 1, so a volley landing together all hit (10 arrows: 275 hp lost vs 27.5 now). Now `+ 1e-3`. Starts only on a blow that takes health (also a guarded blow whose remainder gets through, new), never on a swallowed one (no chaining into lasting safety); stings (`o.tick`: fire, poison, lava patches) neither wait for it nor start it; `o.pierce` (scripted / meant-to-kill: sea, knights' lethal red) goes through as before; boss blows are ordinary blows (unchanged). Swallowed blows: `Player.immuneFx` (the faint body glow + pale motes, at most every .12 s); a shot that reaches her goes up in a pale poof (no blood, no thud). seg10's mirror GRACE 1 -> 1.5. Same code in campaign and online (damage is applied by the hit player's own page).
- **Verification:** new `tests/mobs64.mjs` 56/56 (static; campaign + online: telegraph opacities x .64, glint .8, all 100 ranged monster kinds' flight <= range x 1.15 + 1 and fading, a live Stymphalian bird's reach, online shot events with / without reach, 10 arrows = 1 hit, 1.2 s nothing / 1.55 s lands, tick, pierce, guarded chip, no page errors). Regressions: feel62_feel 59/59, knockback 80/80, hitreact 34/34 (its one `isReady` three.js page error is on master too), dungeons_flow 49/49, online_mobs_r36 23/23, combat57 69/70 (float-text overlap: flaky, 13/13 on rerun of that section, same as master), online_authority 38/41 (a / b / c fail on master too: b identically), online_mobs aggro+campaign 20/20, scale 0/1 (the ring is at the cap 180: spawn counts, not touched here; not re-run on master).
## 2026-11-10 — Online: the charged strike is the archer's Kneeling Shot only (branch `charge65`, from master `9f1bf05`)
- **Roy (10.11):** remove the strong (charged) attack online; keep it ONLY for the archer, who cannot move while doing it: he kneels, draws, looses and stands up; none for the other jobs or before a job; tell it in the archer's job quest.
- **Gate (`entities.js Player.canCharge`, `online/kneelshot.js g.chargeGate`):** online a held press winds up a charge only for an ACTIVE archer with a bow (`st.drawHold`) who has learnt the Kneeling Shot (or is on its lesson step). Everyone else (warrior / rogue / mage / no job / an archer without a bow): a held press keeps striking (the combo, as fast as clicks). The campaign has no gate: its charged strike is unchanged (test).
- **The kneel (`entities.js`):** rooted while charging (movement keys only turn her; no walk, no glide) and through the charged shot; a roll breaks the kneel off (decision: the one escape). Getting hit: the old rules. **Pose (`models.js kneelWeight / kneelShot`):** down on one knee (hip .53, front foot flat, back knee on the ground) within the charge's first ~.25 s, stays down through the loose, rises over the shot's last ~.3 s; from the pose state alone, so other players see it through the existing acts (`avatars.js` passes the shot act's length as `atkDur`); no new traffic.
- **Lesson (`online/kneelshot.js`, `jobplaces.js` two hooks):** new client-only quest `q_kneel_shot` "The Kneeling Shot" (he "הירייה המכריעה", es "El disparo de rodilla"): Atalanta teaches it right after the archer's first oath (or from her own option for an archer without it); one step: a Kneeling Shot into a training dummy (`jobarms.js` marks a charged arrow `extra.charged`). `q_job_arc_1` itself is NOT changed (the server's `private.job_quest` checks its last step). Saved in `g.flags.kneel`.
- **Old archers:** the first time a bound save that already holds the archer job (active or second) is seen, it learns it at once, with a one-time tip.
- **Texts (online only):** the strike key's name (`keys.js`), the tutorial's fight line (`online/tutorial.js`, no "hold for a charged blow"), the controller help line (`gamepad.js PAD_HELP`).
- **Server:** no SQL. The server keeps no charged-damage rule (a blow's size is the browser's; `hitguard.js` caps a blow whatever made it).
- **Verification:** `tests/kneel65.mjs` 33/33 (gate x7, kneel/root/rise/loose/hit, roll, remote pose, lesson, migration + tip, campaign, sheet, no errors); `bow_draw` 113/28 = master's own 113/28 (the 28 full-draw angle fails are on master too); regressions below.

## 2026-11-09 — Bigger, more prominent names over players and monsters, MU Online style (branch `names60`, from master `996e470`)
- **Roy (09.11):** "People's names need to be bigger and more prominent. For proportions, see MU Online."
- **Size (`entities.js tagFont / playerFont`):** a share of the screen's height, as MU draws its names (~2.8% of the screen, bold, on a dark name box); the Hades camera keeps one distance, so this also keeps the name's proportion to the body. Monsters `round(H/36)` clamped 18..30 px: 20 at 720 lines (was 15), 25 at 900 (16), 30 at 1080 (17). Players `round(H/32)` clamped 20..32: 23 at 720 (was 18), 28 at 900 (19), 32 at 1080 (20); set once per resize as `--nm-fs` on `#rt-over` (`overhead.js`; the two media queries are gone). At 720 lines her 1.8 m body is ~46 px on screen; the monster's name box 27 px (was ~19).
- **Look:** MU's dark see-through name box (rgba .6) behind every name, weight 800 with the dark stroke + rim. Colours: players near-white `#fffdf6` (was parchment), my party green (unchanged), guild name gold `#ffd56a` on its OWN line under the name (was "· guild" after it, grey; the emblem scales with the name), monsters pale blood-red `#ffb4a4` (was parchment), elite / group leader gold (unchanged).
- **Crowds:** players (`overhead.js declutter`): nearest first (me, my party, a speaker before anyone), a name box that would lie on one already placed is dimmed to 30% (never moved, so no jitter); a monster's name on a NEARER player's name box is dimmed too (`g.nameBoxes`). Monsters keep their rules (5 at most, no overlap, a pack's name once, 9-20 m fade). The quest arrow (`mobmarks.js MOBMARK.gap` .62 -> 1 m) clears the larger name box.
- **Perf:** still page text (sharp, Hebrew RTL by `dir=auto`), no canvas at all; a box is measured once per text / size change (0 layout reads per frame, tested), transform / opacity written only when changed (monster tags now too).
- **Not done (no data / not asked):** PK colours (the game has no PK state), a GM colour (the client only learns who is staff when they wear staff gear), names over NPCs / townsfolk and over myself without a guild (never shown before; rule zero).
- **Verification:** `tests/names60_nameplates.mjs` (45 pass: sizes vs round 59, clamps, campaign 720 / 1080 / Hebrew, online crowd of 24 at 720 and Hebrew 1080, guild line, party, declutter, mixed monsters + players, arrow over name, no layout reads, no page errors); `mob_marks` 25 and `remote_vfx` 17 (their size expectations updated to the new sizes); `readability SCENES=overhead` 13/1 (the 1 failure, the phone item tooltip, fails identically on master). `online_h` / `online_social` not run (no docker here).
## 2026-11-09 — Bigger Windows taskbar icon; launcher 1.7.2 (branch `icon63`, from master)
- **Roy (09.11):** the game's icon on his Windows 11 taskbar looks really small; make it about 40% bigger.
- **Measured:** the old `icon.ico` had almost no transparent padding to trim (emblem bounding box 94-100% wide, 85-88% high at every size); it looked small because the whole emblem, snake heads included, was fitted inside the square, so the round medallion was only 78% of the canvas, and alpha coverage was 50%. A 1.4x linear scale would cut into the medallion itself.
- **What:** new `launcher/build/make-win-icon.py` (Pillow) redraws `launcher/app/icon.ico` from `ui/assets/medusa-emblem.png` (the art the old icons were cut from): same art, colours and centre; the round medallion now fills each canvas to a 1 px (16-32), 1.5 px (40/48), 2 px (64) or 6 px (256) margin, and only the side snouts, top knot and bottom point run to the edge. Scale vs the old icon 1.16x (24 px), 1.19x (32/48/64), 1.21x (256) linear; alpha coverage 50% -> 68% (24), 70-71% (32-64), 73% (256), i.e. 1.35-1.45x the area. Sizes 16, 20, 24, 32, 40, 48, 64, 256 (20/40 new, for 125%/150-175% scaling; 128 dropped, Windows takes 256), each drawn straight from the emblem, 16-48 with a light premultiplied unsharp mask; < 256 stored as 32-bit DIBs, 256 as PNG. The exe (patch_exe.js), the NSIS setup/uninstaller icon, the launcher and game windows (`main.js` ICON) all read this one file. `icon.png`, `ui/assets/icon-*.png` and the macOS .icns are unchanged (macOS icons keep their grid padding); the website favicon is the site's own file, not touched.
- **Launcher 1.7.2 (`launcher/app/package.json`):** the installed launcher updates itself only when `cmpSemver(its version, manifest launcher.latest) < 0`, and `launcher.latest` is this package.json version, so without the bump Roy's 1.7.1 would never fetch the new exe. BUILD_ROUND not changed. Windows may keep showing the old icon on an existing taskbar pin / shortcut from its icon cache until it is re-pinned or the cache refreshed (sign out / restart Explorer).
- **Verification:** before/after sheet with 24/32/48 px mock taskbars on dark and light: `previews/icon63-before-after.png`. The new ico parses in resedit (patched a stock electron.exe: one group, 8 sizes) and in makensis (MUI_ICON/MUI_UNICON test build). launcher tests: account 26/26, hercules 13/13, install 25/25, minsize 3/3, music 5/5, selfupdate 20/20, stickykeys 13/13, winshape 11/11, manifest 9/10 (the failure needs a `../site-r33` checkout that is not in this worktree; unrelated). Electron e2e (e2e-asar, e2e-selfupdate) not run: no Linux Electron binary here. Not seen on a real Windows taskbar.
## 2026-11-09 — The four masters from Roy's new art, the Sanctuary of the Four Paths on the island, no Temple by Elaia (branch `masters61`, from master `388086d`)
- **Roy (09.11):** rebuild the four job masters' models to match `skillrefs/masters-v2/*_master.png`; make the masters' area on the starting island much more impressive; remove the Temple of the Four Paths by Elaia from the big map (keep the master villages exactly as they are).
- **Models (`online/masterrigs.js`, same rig and bone names, same roles and scale):** Hippolyta (warrior: Attic helm with a tall red crest, blonde braids, bare-midriff bronze breastplate, red cape and skirt with gold meander, pteruges, gold greaves, spear, round shield with key ring, laurels and gold gorgon), Atalanta (archer: white and blue chiton with gold key hems, gold wreath and bracers, purple medallion, dark greaves, gold-tipped bow, quiver), Autolycus (rogue: big bearded rogue, scarred bare belly, purple torn cape, tan apron, gorgon buckle, bandolier, pouches, two curved daggers), Damnameneus (mage: small stocky dactyl, white beard and robe, starry blue hooded cape, owl brooch, crescent staff with a glowing orb and banners). Vertices (cast-view, with outlines): warrior 19.2k -> 26.2k, archer 19.7k -> 19.1k, rogue 18.9k -> 23.6k, mage 16.3k -> 24.0k; meshes after the bake 149/112/94/96 -> 164/117/111/121.
- **Sanctuary (`online/startisle/build.js buildCircle`, `index.js` raised land, `startisle.js CIRCLE_EDGE`):** paved court r 26, a stepped round plaza raised 1.2 m (the land itself raised, steps walkable all round), a gate with a gilded pediment, an avenue of statues and braziers, 20 columns with an architrave, the four-colour mosaic and altar, and a station per master (warrior sand ring / shield wall / racks / red banners / braziers; archer targets / colonnade / goddess / blue banners; mage starry tholos / pulsing runes / floating orbs / blue light; rogue purple awnings / crates / barrels / lanterns), fountains, benches, lamps; lit at night. Daises on ring 8 (was 7.2). Static parts baked: the circle feature 19 -> 115 live meshes; scene draw calls in the plaza ~1721 -> ~1846 (+7%), triangles unchanged or lower.
- **Temple removed (`online/jobplaces.js`, `online/jobtour.js`):** no site, building, `tour_<job>` masters, map place / mark, safe yard; Chiron now says each master keeps a village of their own (he / en / es). `jobtour.js` keeps only the skills reel (island master demo, skill tree preview). No quest or step pointed at it; old `flags.jp.tour` is harmless; a save standing there loads on open ground. Master villages untouched.
- **Verification:** jobs_tour (rewritten for the removal) 26/26, startisle_isle2 21/21, startisle_flow 44/44 (ring 7.2 -> 8 m in both), startisle_guide 16/16, jobtrailer 34/34, master_why 1040/1040, mastervil_live 25/25, map_marks 24/24, jobs_places 73/74 and npc_overlap 11/12 (the two misses are outside this work: campaign shelves at Elaia vs the old BASE_REF, one person in a prop in online Rhodos); campaign + online smoke without page errors; on foot (W) from outside the gate up the steps to the altar, click paths from 8 sides to each master 31/32 (one hit the planner's time budget on the slow software renderer); day / night screenshots from the game camera and model views compared with the art.
## 2026-11-09 — Combat feel: lunge, soft lock, recoil, camera jolts, bigger attack poses, idle breathing (branch `feel62`, from master `cfa64bd`)
- **Roy (09.11):** (A) "the whole combat system more fun: mechanics / animations / movement"; combat57's attack drama read as subtle from the game camera ("the whole arm must really move"). (B) "a general breathing motion: humans aren't just static".
- **Already there (kept, numbers moved to one place):** 3-press combo with a heavier finisher and pause, the input buffer (2 presses), hit-stop (main.js slow beat .05 / .075 / .085 s), white blink, hit sparks / slash arcs, knockback, big-hit flinch, per-whoosh pitch variation, roll breaks a swing at any time.
- **New `js/combatfeel.js` (all tunables):** `HITSTOP` (same values; catalog.js counts them), `LUNGE` (a foe ahead within ~50 degrees and 3.4 m pulls the basic blow's step in up to 1.1 m, stopping .75 m off its body; through `Actor.moveBy`, so walls / water stop it and online it is her normal position: no new message), `SOFTLOCK` (mouse aim only, melee only: a click within 26 degrees of a foe in reach turns the blow onto it), `RECOIL` (every landed blow knocks the struck MODEL back .09-.31 m and tips it for .2 s: hitreact.js root layer, visual only), `CAM` (finisher / crit: a directional `g.impact` jolt; the finisher's shake as before), the juice switch.
- **Pref `combatJuice`** full / low / off (Settings > Display "Hit impact", he / en / es; `?juice=`): scales the recoil, the jolts and the player-blow shakes (charged, slam, finisher). The hit-stop and the lunge are mechanics and stay. "Screen shake: off" still kills every shake.
- **Attack poses (`models.js DRAMA` v2, `DRAMA_STYLE`, `DRAMA_MOVE`):** shoulder turn x1.45 (was 1.2), hands x1.22 (1.08), weapon line x1.12 (1.05), deeper wind-up / follow-through, and a whole-body COIL (r.body turns with the shoulder line, 0.3 of its keyed turn; the planted feet stay put: plantLeg gets the coil). Per family: great weapons 1.2, pair 1.1, hoplite .9, polearm .7, bows body only. Hit frames / durations unchanged. The shield bash keeps combat57's arm factors (at x1.22 its sword arm flipped 80 degrees in a frame).
- **Breathing (`models.js BREATH`, in `bodyDyn`):** chest rise / fall .045 rad, shoulders lift 1.4 cm, head nod, a slow weight sway, idle fidgets every 6-20 s (look round, shoulder roll, weight shift); per-figure phase and pace; quicker and deeper in a fight; 35% while walking, fades out in a blow (~.3 s, no pop). V, the online players and humanoid NPCs (torso / head / arms only: no new moving parts for the rig batcher). Monsters: unchanged (their animators' own idles).
- **Crit popup (`style.css ftcrit`):** slams in big and settles (was: grows from a dot).
- **Tests:** NEW `tests/feel62_feel.mjs` (pure + campaign + online, 59 pass), NEW `tests/feel62_sheet.mjs` (frame sheet of a 3-hit combo from the game camera, by hand-stepped frames); `tests/motion.mjs` caps raised where the bigger arcs are faster (reasons in the file; 26 pass). Regressions: combat57 70, attack_rate 26, attack_speed 17, knockback 80, hitreact 34, mouse_move 132, camera_hades 68 all pass; skills_cd 25/1 (the known dash power failure).

## 2026-11-09 — Stars and the moon over the game camera (branch `stars59`, from master `9f9301d`)
- **Roy (09.11):** he wants to SEE the stars and the moon at night. The high game camera never sees the sky (the dome hides itself), so round 58's stars only showed from the boat / talk shots.
- **New `js/nightsky.js` (installed in `main.js` next to the perf HUD):** one full-screen quad drawn into the game's pixel target after the scene (`renderHooks.post`, before the post pass, so it gets the game's grid and grade): a twinkling pixel star field (some brighter crosses, cool and warm tints) strongest toward the top of the screen and fading out round the middle where she stands, a faint navy veil at the top edge, and the moon (pixel disc with its phase, seas, dithered halo) crossing the top from east to west with the hour. Strength = the sky's own `uStarK` / `uMoonK` (night, rain, realms without open sky: interiors, caves, dungeons hide it). Fades out in cutscenes and low camera shots (where the real dome shows). `prefers-reduced-motion`: no twinkle; low tier: fewer stars. Slight parallax with the camera (walk, Hades lean). One draw call when it shows, none by day; no per-frame allocation. `NIGHT.off` switches it off.
- **Water star glints (`skydome.js skyRefl`):** smaller (25 cm), brighter, near-white, sharper flicker: now visible from the game camera.
- **Verification:** `tests/stars59_nightsky.mjs` (midnight draws, the top of the screen changes and the middle round her does not, +1 draw call, noon nothing, dusk / dawn part strength, realm hidden, cutscene fade, moon moves east to west, no page errors, shots at midnight and dusk); regressions `night58_cycle`, `camera_hades`, `mouse_move`.

## 2026-11-09 — Hades-style follow camera (branch `cam56`, from master)
- **Roy (09.11):** "Look at how the camera moves in Hades; I want it like that in ours." Explicitly authorises changing camera MOVEMENT; the angle (yaw PI/4, pitch .98), N-up minimap / map and W = north are unchanged.
- **What (`js/camhades.js`, `main.js` followTarget / hadesTick / snapCam, `prefs.js`):** pref `cameraStyle` `'hades'` (default) | `'classic'` (the old lerp, exact), Settings > Camera toggle (he / en / es). Hades: exact critically damped spring on the look point (no overshoot, frame-rate independent, dt <= 1/20), mouse lean (the main feature, Roy's clarification: the camera drifts up to 3.4 / 2.6 m toward the cursor, dead zone, eased, off over UI / menus / touch / pad / reduce-motion; pref `camLook` slider), smoothed velocity look-ahead (<= 2.2 m, off under reduce-motion and in scenes), hero .7 m below the screen's middle, soft clamp at the mainland edge, a jump over 7 m in a frame snaps (existing camEase cuts). Shake, impact, talk cameras, camWide pull-backs, see-through, click-to-move are untouched. All constants in `HC` at the top of camhades.js. Research and sources: `docs/camera_hades.md` (web research was thin; the movement description is from play experience).
- **Not done:** no new boss-arena pull-back (camWide already exists); no clamp in dungeon realms (no common bounds). Real-GPU feel unverified.
- **Verification:** `tests/camera_hades.mjs` (pure + campaign + online); regressions mouse_move, minimap_north, orientation, map_marks, scenery, city_terraces.
## 2026-11-09 — Night half as long, day twice as long, and a lit, starry night (branch `night58`, from master)
- **Roy (09.11):** night lasts half as long, day twice as long; the night should look atmospheric and lit (stars, a visible moon, moonlight), not pitch dark.
- **Clock (`sky.js DAY_SEGS / hourAtCycle / advanceHour / CYCLE_SECONDS`):** the hour on the dial and every keyframe, schedule, spawn, quest, lamp and `sky.night` threshold are unchanged; only the pace of the hour is uneven. Day (6.2-18.8) runs at 0.5x, dusk (18.8-20.2) and dawn (4.8-6.2) at the old 1x (same 14.8 s ramps), the deep night at about 2.97x. Cycle 5.45 min (was 4.24): day 4.45 min (was 2.22), night incl. dusk/dawn 1.0 min (was 2.0), full dark 31 s (was 91 s). `Sky.update` uses `advanceHour` (exact across segment edges; `sky.pace` for talks still scales it).
- **Online (`online/worldclock.js`):** `hourAt(sec)` is now `hourAtCycle(sec)`, the same function from the server clock; no new traffic, no server change (the server only returns seconds). play.js's 20 s resync is unchanged.
- **Look:** night keyframes (0, 4.6, 5.8, 19.7, 21, 24 h) are brighter and bluer: moon sun 0.6 -> 1.3, hemisphere 1.0 -> 2.0 (blue sky `#6a90ff`, ground `#4a5a9a`), fog `#27386c`, dome zenith lighter, dusk/dawn hemisphere raised so dusk is not darker than midnight. Sky dome: more stars (14% of cells, was 10%), bigger moon (radius .03, was .021) with a wider halo; the sea gets twinkling star glints at night (`skyRefl`, `uStarK` / `uSkyT` moved into `SKY_PARS`). No new objects: draw calls unchanged (975 noon = 975 midnight on master and branch in the same spot).
- **Limits:** the default high game camera never sees the sky (the dome hides itself), so stars and the moon show from the boat, talk shots and low cameras and as sea glints; the lighting change is what the top-down view shows. Interiors, dungeons and realms use `override` and are unchanged. Reduced effects: the dome's cloud quality switch (`GFX.tier === 'low'`) is untouched; the star pass is a few ALU ops in a dome that costs nothing when not on screen.
- **Verification:** `tests/night58_cycle.mjs` (cycle shares before/after from the clock functions, continuity, advanceHour vs hourAtCycle, world clock, stars/moon at noon vs midnight, lit night, draw calls, four screenshots, no page errors).
## 2026-11-09 — Party dungeons: the invisible wall across every doorway (the "cannot get past the first corridor") (branch `pqhall54`, from master `0a393c6`)
- **Roy (09.11, after v41):** in the Rootbound Delve the player still cannot get past the first corridor.
- **Root cause (`js/online/dungeons/realm.js onFloor`):** `realm.blocked` = `!onFloor(LY, x, z, .35)`. A room's floor stops `pad` (.35 m) short of its own edge, but a passage began EXACTLY on that edge, so across every doorway (both ends of every passage, in all five dungeons) lay a .34 m strip that was neither room nor passage: a solid invisible wall. Measured in the live realm: z -13.65 .. -13.99 shut at every x of the corridor mouth; she stopped at z -13.65 whatever she did (WASD or right-click: the planner's A* finds no way and refuses the click). Why every earlier test passed: the headless page runs at a few frames a second and the game clamps a frame to 1/20 s, so she moved .4-.9 m a frame and hopped over the strip; at 60 Hz a frame is .09 m.
- **Fix:** the passage now runs `pad + .6` m into each room at both ends (`pp` in `onFloor`; the .6 covers the round arena's rim curving away from the doorway corners). One function, shared by `deeprealm.js`, so all five dungeons are fixed.
- **Tests:** NEW `tests/rootbound_corridor.mjs` (pins the frame to 1/60 s through `THREE.Clock.getDelta`, 2 cm grid over the live realm's `blocked()`, then walks the whole route by input only: `MODE=keys` WASD, `MODE=mouse` real right-clicks through the click-to-move planner; solo or `PARTY=1`; screenshots along the corridor). Fails on master (stuck at z -13.6), passes with the fix. `tests/dungeons_rules.mjs`: a 1 cm doorway grid for all five dungeons.
- **Not changed (noted):** holding W ALONE (camera yaw PI/4) pushes her diagonally into the west wall of the entry room and she slides into its north-west corner (the passage is in the middle); W+D walks the corridor. The dungeon is dark (fog 6..46 m). The story objective ("Follow the road to the valley of heroes") stays on screen inside the dungeon.
## 2026-11-09 — Walk +10% and no run online, bigger attack animations, basic blows 15% slower, monster death animations, combat text x1.4 (branch `combat57`, from master `9857c8b`)
- **Roy (09.11):** (1) cancel running online and raise the base walk 10%; (2) more dramatic weapon animations; (3) basic attacks ~15% slower; (4) monsters should die visibly, not vanish; (5, later) combat text 40% bigger.
- **Speed (`runblend.js`, `entities.js`, `keys.js`, `online/tutorial.js`, `online/avatars.js`, `online/statswin.js`, `online/jobs/rogue_quests.js`, `main.js`):** `BASE_SPEED` 5.4 -> 5.94 m/s in BOTH games. Online: no sprint on foot (`CAN_SPRINT` false: Shift, a latched pad L3 / touch / quick-slot sprint do nothing, so no pose, no stamina drain, nothing to get stuck; the action stays for a mount's / boat's Shift boost and is labelled "Mount / boat boost" in the key list); remote figures read an old client's `run` as a walk; the stats window's "fast run" note is gone (its pose can no longer occur); the tutorial's "run" step is a "walk a little" step; Cerberus (rogue quest) runs at .92 x her walk. Campaign: its sprint stays at 8.9 m/s absolute (5.94 x 1.5, was 5.4 x 1.65), so its sprint / stamina design is unchanged. Speed buffs (Hermes' Stride, gear, SPD) are ratios of the base and apply as before. Server: none needed, `pos_speed` is 60 m/s and the witness line 120 m/s (top foot speed now ~6 x 1.6 = 9.5 m/s online): no SQL, no migration. Known side effect: online travel is slower than the old sprint (8.9 -> 5.94 m/s); `online/questpace.js` RUN (8.9, the quest-time estimates) was NOT changed (see the report).
- **Attack drama (`models.js` DRAMA, `drawn in drama()`):** on every keyed blow (all styles incl. the jobs' dagger / wand / staff / bows) the body channels are amplified from the move's rest pose: shoulder turn x1.2, chest pitch x1.3, hip drop x1.5, hip drive x1.4, stance x1.3, hop x1.4, hands x1.08, plus a wind-up (weight rocks back and down before the hit frame) and a follow-through (pitch and hips run on after it). Only amplitudes change; every key keeps its time, so hit frames and damage windows are untouched. Limited by `tests/motion.mjs` smoothness gates (Roy 29.10): larger factors broke the per-frame bone-turn caps, so those caps for sword / great / polearm / spear were raised a little (documented in the test).
- **Basic blows +15% (`catalog.js` BASIC_SLOW 1.15):** `ATK_RATE` = .8 / 1.15, so every basic move, the finisher pause and the skills' cast gate take 1.15 x as long (1.4375 x v31). Skills' own durations, the charged strike's length and damage per blow (BLOW_SLOW 1.3) unchanged. DPS: basic-blow damage / second is down ~13% (moves x1.15, hit-stops fixed); `tools/jobsim_all.mjs` output is byte-identical before / after (the sims model skills, not basic blows), so no sim gate moves.
- **Death (`js/corpse.js` new, `Enemy.die`, `main.js`, `models.js isSharedGeo`):** the rig stays and plays a death by body plan (hitreact.js `planOf`): stagger, topple away from the killer / fall / flip / flatten / crumble / melt / wilt / rise, a bounce and dust at the landing, a hold, then a pooled see-through fade with motes; 1.0 - 1.3 s, bosses / giants twice. It is not in `g.enemies`, not hit-testable (raycast off), not collidable; EXP, loot, kill credit, respawn timers and net reports run in `die()` exactly as before; observers play it from the same `die()` (no new traffic). Cap 8 concurrent (the rest vanish as before), fade materials pooled (48), the rig's own geometry and the batch are freed at the end; `prefers-reduced-motion` = a .45 s fade, no topple. Bosses with their own dying sequences (boss.js, isle_foes.js, masterboss.js) are unchanged. `dispose.js` is the item-disposal rules, not geometry: the freeing is in corpse.js.
- **Combat text x1.4 (`combattext.js`, `ui.js`, `style.css`, `entities.js tagFont / level boxes`):** every floating number / label (damage, crit, heal, miss, EXP, level, hurt, status) is 1.4 x its size via `--ftk`; the columns' offsets and lift scale with it; foe name tags and level boxes x1.4. No per-frame allocation added.
- **Verification:** `tests/combat57.mjs` (speed, drama, slow, death, text; 69 checks) plus the suites listed in the report; screenshots in the report.

## 2026-11-09 — Bigger shop fronts, temples square to the grid, climbable stairs and terraces, fewer idle citizens online (branch `city53`, from master `7c3d52b`)
- **Roy (09.11):** "ALL shops must be much more visible in every city" (bigger fronts, signs readable from the game camera, lanterns, awnings, map markers); "temples and similar landmark buildings must face sensibly" (aligned to the grid / plaza / road, the entrance towards the walkable approach); "one city has a beautiful but unclimbable staircase: make it climbable" and "multi-level terraces with working stairs in several cities"; "reduce the idle ambient city NPCs by 60% in ONLINE mode only" (campaign keeps its exact count; shopkeepers, quest and functional NPCs stay).
- **Shops (`citykit.js makeShopFront`, `poi.js dress()`):** every keeper's post is now a 5.4 m shop front: a board on an arm (the trade's icon, both faces, turned to the camera), a pennant in the trade's colour, a glowing lantern and, for the keepers who stand in the open (weaponsmith, trader, alchemist), a striped canopy. The map already had a mark per trade (`maps.js`), checked in four towns.
- **Orientation (`poi.js squareTo`):** temples, podiums, citadels, theatres, stoas, forges, rocks and terraces are turned to a quarter turn of their town's agora axis, facing the square. Also fixed: Pella's and Delphi's citadel was built over the temple (its door inside the keep): the temple is now a keep-out circle, and a citadel keeps clear of terraces, theatres and podiums.
- **Climbable (`citykit.js acroGeo / podiumGeo / terraceGeo`, `poi.js rockDecks / podiumDecks / terraceDecks`):** the Athens acropolis stair (and Thebes' and Corinth's citadel rocks) are walkable decks with .4 m treads (step decks, under the .45 m she may step), colliders on the rails, wall and gateway (four columns a row, 3.4 m clear), a flush gateway and a walkable crown; the Sparta / Knossos temple podiums have a stair to a 3.2 m platform; NEW stepped garden terraces (3 levels, 1.6 m each, a flight of 4 treads up each, parapets, a pavilion with a brazier on the crown) in 11 towns (Athens, Thebes, Sparta, Corinth, Larisa, Knossos x2, Rhodes x2, Pella, Piraeus, Mytilene); Delphi's walls leave no room, and Corinth has no podium temple any more (it no longer fits beside the rock). Her height follows the treads, the minimap and `clickpath.js` take the steps (the planner needs a gap wider than .6 m: the gateway and crown were opened for it).
- **NPCs (`poi.js planFolk`, `citykit.js thinIdle`):** online only (`isOnline()`): of a town's plain villagers 40% stay (at least the first: the quest hook) and of the crowd's idle walkers two in every five (about 63% fewer of each). Campaign: the same code path returns the list untouched (test: the campaign towns' roles and counts equal master's, byte for byte).
- **Rule zero (outside the literal ask):** the temple keep-out circle and the citadel clearance move a few citadels / streets by a few metres in the towns where they overlapped; new colliders on trees that stand on a deck (they were skipped when the tree had a height); the gateway of the rock is wider (4 columns, was 6).
- **Verification:** `tests/city_terraces.mjs` (orientation of every kind in every town, the planner reaches every temple door, rocks / terraces / podiums climbed tread by tread with her height at each ring and the click-to-move planner, shop fronts and map marks, NPC counts campaign vs master vs online): 75 passed. `city_exits` 28 passed; the other suites in the final report. Screenshots examined (Athens rock foot / stair / crown, terraces, podium, shop fronts, Elaia). No BUILD_ROUND bump; camera yaw untouched.

## 2026-11-09 — Party dungeons: the boss's HP by the party's size, so the Rootbound Delve can be finished alone (branch `bosshp52`, from master `7c471e0`)
- **Roy (09.11):** the Rootbound Delve must work end to end, solo included. Audit (`docs/dungeons/rootbound_audit.md`): the boss's HP did not depend on the party; alone at level 20 Rootmaw is ~2 h of perfect uptime and the server closes an instance after 2 h.
- **Changed (SQL, NEW migration `20261201120000_dungeon_party_hp.sql`; standalone `upload-v41-sql/1-v41-setup.sql`):** `boss_hp = round(hp x hpSolo^(1 - (n-1)/(cap-1)))`, n = roster at open (1..6); `hp_solo` per dungeon in the config (rootbound .12, kabeiroi .06, anemoi .065, helike .16, starfall .14), calculated so a LONE player at the floor level kills in ~14 min (gear x.8: 17-18). `private.dg_hp_factor`, `dungeon_open` and `dungeon_hit` replaced (create or replace, nothing deleted, runs again). The plausibility rate and `min_s` use the dungeon's FULL hp, so a lone player is allowed what a member may. Page: `rules.js hpFactor/bossHpFor`, `data.js hpSolo`, `instance.js` reads the boss from the server row (`view.boss_hp`) and scales the mini-boss the same way, `server.js` stand-in has the same factor, `tools/dungeon_scale.mjs`, `docs/dungeons/boss_hp_scaling.md` (table for all 5).
- **Rule zero:** (1) the mini-boss (Overseer etc.) is scaled by the same ratio (otherwise 16 min for it alone); (2) the curve is geometric (not the suggested .35/.55/.75/.9/1) because the level ranges are wide; (3) rewards unchanged for every party size (a solo clear pays in full, intentional); (4) `dungeon_hit`'s rate now reads the config hp, not the row's; (5) open instances keep their HP; (6) without the SQL the page gets full HP from the row: nothing breaks.
- **Verification:** `dungeons_sql` 86, `dungeons23_sql` 32, `dungeons_deep_sql` 25 (all pass, local Postgres); `dungeons_rules` 123/2, `dungeons23_rules` 112/4, `dungeons_deep` 105/2 (the failures are the calibration tools' HP drift, identical on master); `dungeons_flow` 49, `dungeons23_flow` 80, `dungeons_deep_flow` 73, `rootbound_run` 122 (all pass). No BUILD_ROUND bump.

## 2026-11-09 — Weapon stats as plain numbers, and a weak bow without arrows (branch `stats50`, from master `babea91`)
- **Roy (09.11):** "For ALL the weapons give them STATS comfortable to read, NOT percentages. Only plain numbers that rise the higher the weapon's level. Pay attention to the BOW: its power is low (attacking without arrows should be really weak), with arrows it is a combined power and comes out high, like the other jobs."
- **Before (`docs/weapons/02_STATS_AUDIT.md`):** the card showed Power `242` but Attack Speed `+9.4%`, Critical Chance `5.7%`, arrows' Power as `+x%`; the satchel head and the stats window printed crit / attack speed as `%`. A bow with NO arrows hit with the bow's whole damage a second in a sword's cadence: exactly as strong as a sword.
- **Changed:** new pure `js/weaponstats.js` (display ratings: Attack = the blow rounded; Speed / Crit rating = `round(1000 x the real fraction x (1 + .05 (level - 1)))`, so they rise at every level and rarity; `BOW_OWN` .15; labels and the legend line he / en / es). `js/catalog.js` `itemInfo().rated` (+ `bowRatio`, `ratedOf`), `js/ui.js` itemTipHtml (Attack / Speed / Crit rating rows, bow rows "Attack (bow alone)" and "With arrows: combined Attack", arrow row "Attack (adds to the bow)", the legend, "Arrows required for full power" line naming the worn / best arrows; comparison arrows are differences of the same numbers; satchel head: Attack, Defense, Speed, Crit rating, HP; loadout and set lines), `js/online/statswin.js` (Speed and Crit rating lines and per-point lines), `js/online/jobarms.js` (the no-arrow bow blow = `bowAloneDmg`, 15%), `style.css` (3 card lines), `tests/weapon_stats.mjs` (new), `tests/online_stats.mjs` (the window's Speed / Crit rating strings).
- **Real mechanics:** unchanged (itemStats fractions, W.dmg, crit, speed, skills, prices, ids, saves). The ONE balance change is Roy's: a bow (and greatbow) held with no arrows deals 15% of what it dealt; with arrows the blow and the archer's total are exactly as before (bow + arrows = 1.04-1.25 x a sword's blow of the same level, equal damage a second). No server or SQL change: nothing in `server/supabase` pins bow or weapon damage.
- **Rule zero (outside the literal ask):** (1) the weapon card's labels read Attack / Speed / Crit rating instead of Power / Attack Speed / Critical Chance (armour rows of speed and crit too); (2) an arrow card shows Attack instead of Power %, and its empty "Defense 0%" row is gone; (3) the satchel head now has five numbers (Speed added; Power -> Attack; Crit -> Crit rating); (4) the stats window's Speed / Crit lines and each stat's per-point line use the same ratings at her level; (5) the loadout comparison's crit row is a rating; (6) the hero's Power %, Defense, Guard, Evasion, Block, Move and potions stay percentages (not weapon stats).
- **Verification:** `tests/weapon_stats.mjs` (pure, 13 weapon types x levels x rarities, bow vs arrows vs sword table, live blows with and without arrows, cards he / en / es online and he / en campaign, stats window); related suites in the commit message and the final report. Previews `previews/weapons-stats-*.png`.

## 2026-11-09 — City-based monster levels, caves 12+, aggression by level, monsters +10% (branch `lvl51`, from master `babea91`)
- **Roy (09.11):** monsters 7-15 within 20-30 m of every early city's gate, rising outward and blending to the next city, higher around farther cities (concept file `skillrefs/SerpentsOath_City_Based_Monster_Level_Progression.md`); monsters ~10% bigger; "no point in caves for level 3, caves 12 and up, more monsters, slightly more aggressive"; aggression from the level MapleStory makes them proactive.
- **Changed (kill switch `?lvl51=0` / pref `cityLevels`, default on; no DB, no server, no save change):** new `js/cityprofile.js` (the tier registry `CITIES`: 45 places, tiers 1-10, anchors [A,B], reach; `monsterField`: rings doorstep/outskirts/wilderness/frontier and the blend to the next city; campaign lift), `js/online/bestiary.js` (`bandAt` takes the city level instead of the 07.11 outer rings, `caveOf` 12+ and land + 2), `js/monsterdb.js` (campaign `baseLevelAt` lift in the early cities' land, `caveConfig` min 12), `js/aggression.js` + `js/online/mobs.js` (sight/leash table by level replaces the old level-30 rule online), `js/monstersize.js` + `js/entities.js` (x1.10 model, height, radius of every regular monster, campaign and online; bosses, giants, Stone Knights not; knock-back height and HP/damage unchanged), `js/interiors.js` (+50/45/40% cave monsters, cave flag, aggro x1.15), `js/online/mobspots.js` (no spot inside the Temple), `js/prefs.js`, `tools/world_levels.mjs` (table/CSV/PNG/SVG overlay), `docs/world-progression/01-09`, `tests/city_levels.mjs`.
- **Rule zero (changed existing behaviour, each from the brief):** early cities' land is 9-10 at the gate (was Elaia 1-6, Athens 7-11) and the 12-22 outer rings are replaced by the profile (same species bands); every cave 12+ and fuller; monsters 12+ notice her on sight (was 30+; under 10 still passive); monsters 10% bigger. Not changed: shops, quests, boss-cave sites (they read `onlineLevelAt`), HP/damage/EXP/loot, bosses, the island tutorial 1-6, friendly critters, campaign aggression.
- **Verification:** `tests/city_levels.mjs` (tables, online, campaign); updated pins: `tests/mob_rings.mjs` (tables + live run with the profile off), `tests/online_mobs.mjs` (aggro, campaign levels, online levels run with `lvl51=0`), `tests/online_bestiary.mjs` (cave band = land + 2), `tests/worldlife.mjs` (first ground 1-15). Boss caves are exempt from the cave extras. See the final report for the full list.
## 2026-11-10 — Unsellable items say why; steadier quest marks; the big map's sea around (branch `mapfix51`, from master `babea91`)
- **Roy (10.11):** (A) a shield in the satchel that can be neither thrown nor sold, nobody says why; (B) red map marks where nothing is, or that jump; (C) the world map should look like more world lies around it at max zoom-out.
- **A:** the story gift shields (sun-and-moon, Poseidon's scallop) are bound; the throw only toasted, the sale list silently left them out. New `js/dispose.js` (he/en/es reasons) read by `toss.js`, `shops.js sellKept`, the sale window ("Not for sale" rows) and the item card. A stowed shield (hands rule) is no longer "worn": it sells and throws. Trophies with no price (Golden Apple) sell. Test `tests/item_dispose.mjs`.
- **B:** the red mark is the quest arrow. Person marks leapt between the live person and the town middle (now the person's post, `g.npcHome`); hunting goals were a point in a 750 m area (now a ring, `area`); quest spots ignored `g.claims` and wild trees (now skipped / reserved). Test `tests/map_stable.mjs`.
- **C:** `js/mapsurround.js` (cached canvas from the border pixels, sea or land, behind the map in the same turn and zoom), max zoom-out 0.55 of fit, boundary unchanged. Test `tests/map_surround.mjs`, previews `map-surround-*.png`. Notes in `docs/map/fixes51.md`.
- **Rule zero:** new quest spots avoid claimed footprints (saved spots keep theirs); person marks sit on the post, not the town middle, when the person is not loaded; the sale window lists unsellable things; the item card has a reason line; the map's view background is dark behind the surround; the map zooms out further.
- **Not changed:** server / SQL, BUILD_ROUND, camera.

## 2026-11-09 — Integration pass after the big merge: shop rows use the item's own name, key-moving tests pin ?mouse=0 (branch `integ41`, from master `babea91`)
- **Bug (Roy, preview `weapons-card-shop-en.png`):** a shop buy row showed the raw id `set_argive_sword1@37^e` (and `sa_rog_*` ids) with rarity "Common" while its hover card, built from the catalog by id, said "Argive Bronze Sword", Epic. Every offer the game itself builds already carries a resolved name (probed: all town roles and the eight hall shops, campaign and online, levels 1 to 300, none with `[@^_]`), so the row's data was an offer whose `name` is an id or missing (a staged or not-yet-resolved catalog id).
- **Fix:** `weapons.js fixOfferName(o)`: a weapon or gear offer whose name is empty or id-looking (`[@^_]`) takes its name (and rarity, when missing) from the catalog (`itemOf`), the same data the card and the satchel read. Applied where the shop window draws its rows (`ui.js openShop draw`), at the end of `shops.js stock()` (so toasts and tests see it too) and on the sale list rows (`sellList`). No id, price or stat changed.
- **Tests:** new `tests/shop_names.mjs` (every offer of every shop, online and campaign, at ten levels, and a staged raw-id offer drawn in the real shop window) and `tests/integ_combo.mjs` (online rogue with the new HP/MP + half mana + Hermes' Stride + the weapon cards at the four halls; the potion ladder in all 36 temples; mouse-mode default + knockback, campaign and online). `tests/run_gait.mjs` now pins `?mouse=0` (it walks by keys); `tests/items_test.mjs` multi-hit check follows the skill lines of 07.11 (each blow = its first line + later `tick2` lines; the same blows with a pair as with one weapon).
- **Regression sweep:** see the final report of the pass (the suites, one at a time, 280 s each; the machine ran at load 10 to 40 with other agents, so some long suites timed out and are listed as such).
## 2026-11-09 — Rootbound Delve (dungeon 1, levels 20-30) audit: the hall that never cleared, the way out, the warden's window (branch `pq51`, from master `babea91`)
- **Roy (09.11):** "the PQ for levels 20-30 (Rootbound Delve, Deiokos) does not work: you enter and everything is fine, but in practice you cannot get through it"; make sure everything works, that there is an exit at the end, that the rewards arrive; the NPC window should be in the MIDDLE of the screen and a WIDE rectangle.
- **Found (full walk with the keys, `tests/rootbound_run.mjs`; details `docs/dungeons/rootbound_audit.md`):** (1) the hall's trapdoor spider is an AMBUSHER (hidden under its lid until she is within 4 m, even with the dungeon's aggro 26) and a wave ends only when every monster of it is down: one she never walked past kept wave 1 and the first gate shut for ever. (2) the "Leave the dungeon" prompt beside the hoard (and the only exit) left WITHOUT taking the reward: it was never rolled, nothing reached the satchel. (3) the way out at the end was an unmarked "quiet" prompt; no visible exit. (4) the warden's window had no placement of its own (a tall 440 px column).
- **Changed:** `instance.js` (`spawn`: no ambusher inside a run; `exit()` takes the hoard first, `leave()` auto-claims a felled boss's reward, `claim({quiet})`), `realm.js` (dungeon 1's hoard room: an exit portal of pale light, `props.exitPortal`), `texts.js` (`rewardKept`), `ui.js` (the warden's window: centred by CSS, 920 x 520 max landscape, two columns, each scrolls inside; the reward window `dgrw` centred, 520 px).
- **Not changed, flagged:** boss HP is fixed for any party size (`solo` = 45 min at level 30 with perfect uptime, ~2 h at level 20, the instance dies at 2 h: a server rule, see the audit); the results window states the nominal EXP, the game's global `EXP_RATE` .7 applies on top as to every EXP source.
- **SQL:** none. **Rule zero:** the leave prompt beside the hoard now claims first; the five dungeons' NPC windows (same `infoWindow`) all changed shape; no ambusher type in any dungeon's run (the generic spawn); the exit portal only in dungeon 1's mine-style hoard.
- **Verification:** `tests/rootbound_run.mjs` (new), `dungeons_flow`, `dungeons_rules`, `dungeons23_rules`, `dungeons_deep` (known calibration-drift failures, same on master), `dungeons_sql`/`dungeons23_sql`/`dungeons_deep_sql`; previews `previews/pq-window-*.png`.
## 2026-11-09 — The bar takes everything by drag and drop (branch `hotbar51`, from master `babea91`)
- **Roy (09.11):** skills, potions and everything usable must be DRAGGABLE, onto the keyboard view when it is open and onto the bar's own slots (to swap); reset potions must not go on the bar; the system keys (roll and the like) too.
- **Audit:** `docs/hotbar/00_AUDIT.md` (the bar was skill places + two fixed potion keys; keys.js table; click-to-lift keyboard window; the satchel's own toss/equip drag; nothing else draggable).
- **Changed:** new `js/dragdrop.js` (one pointer-events layer: sources/targets registry, ghost, lit targets, Escape, touch hold, shake + tip "Cannot be placed on the bar", he/en/es), new `js/quickbar.js` (quick slots `g.flags.quick`, actions `quickN` in keys.js, rules for what may go on the bar, drops onto slots and keys), `ui.js` (quick slots row + "+" slot while dragging, data-bz targets, skill-window/bar sources, the satchel's drag hands items to the same targets, Escape in it, "Put on a key" button in Use), `keyboard.js` (caps/chips/mini bar drag, "All actions" list, bar mirror), `main.js` (wiring, quick keys, pinned potion), `keys.js`, `style.css`.
- **Persistence:** no schema change: quick slots ride `flags` in the world save (campaign slot, online character world), their keys the existing `keys` table; skills stay in `hero.slots`.
- **Rule zero:** (1) the keys window grew two sections (the bar, all actions) and its keyboard shrinks a little on short screens; (2) HUD gets a hidden "+" slot (shown only while dragging); (3) a draught dropped on the HP/MP key's slot pins the tier that key drinks (default unchanged); (4) Escape now puts back a dragged satchel card. Touch layout untouched (no bar there).
- **Verification:** `tests/hotbar_drag.mjs` campaign 60/60, online 60/60, persist 6/6, no page errors. Existing suites: potions, shop_sell, settings_v2, inv_use, mouse_move (132/132), gamepad (121/121) pass; skills_cd 25/26 (online `dash (buff) power undefined`, the rogue stride skill from the base, not touched here); r33_inv exceeds 280 s (also on master, no result). Previews `previews/hotbar-*.png`.

## 2026-11-09 — Weapon looks (MapleStory / MU style) and the new item card (branch `weap49`, from master `dcbac8b`)
- **Roy (09.11, SUPER CRITICAL):** the rogue's extra weapon bought with the dagger was not understood; the weapon explanations are weak; all weapons look the SAME, even within a type, unlike MapleStory / MU Online.
- **Cause (`docs/weapons/00_AUDIT.md`):** one hand-made model per base for its whole level window and all grades (21 one-handed-sword bases = 21 looks for 1794 items), and the card listed only stats.
- **Changed:** new `js/weaponlooks_data.js` (pure data: 84 styles in 7 types, 9 guards, 7 pommels, 7 ornaments, 4 hafts, 11 materials bronze..celestial by level band, level-band picking, he/en/es style names and flavour lines), `js/weaponlooks.js` (procedural meshes, cached per `base@level`, grade only changes the finish: gem, glow strip, motes), `js/weaponcard.js` (card data), hooks in `js/weapons.js` (`LOOKS`, one `makeWeapon` line, icon cache keeps the level, `userData.look`), `js/rpg.js` (import), `js/online/jobmodels.js` (`bow` exported), `js/ui.js` + `style.css` (the card). Icon, hand (hero and remote players), and loot all go through `makeWeapon`, so one id is one look everywhere. Distinct looks: sword 21 -> 594, axe 20 -> 580, spear 21 -> 794, bow 14 -> 305, dagger 10 -> 290, staff 9 -> 306 (max 1214 tris, no per-frame work).
- **Card (shop and satchel, same function):** big icon, rarity-coloured name, style title, type line with job ("One-handed sword", "Dagger · Rogue"), rarity and level, stats grouped (Offense...) with green/red arrows vs worn, range row, off-hand line, flavour line. he/en/es.
- **Rogue rule:** kept, nothing changed in stats, prices or ids. The charm is OPTIONAL and not a weapon, the dagger works without it, the pair is one item for both hands. The cards now say so; the charm's type line reads "Off-hand (optional) · Charm". No "Buy the pair" button: nothing second is required.
- **Rule zero:** (1) named weapons at levels other than their own, and all set weapons at all levels, now have the procedural looks (hand-made set kits are no longer drawn for them); (2) the card layout changed; (3) charm type line text; (4) the icon cache keeps the item level for these ids (more icons are drawn, once each). Not changed: stats, prices, ids, SQL, shields/charms/arrows/foci looks, authored named items at their own level, Chaos signatures, heirlooms.
- **Verification:** `tests/weapon_looks.mjs` (A/B pure + models 52, C campaign 12, D online he/es 14, all pass, no page errors). Previews in `previews/weapons-*.png`. Related suites: see the final report.
## 2026-11-09 — The nice (fast) run starts at +10% move speed instead of +30% (branch `run49`, from master `dcbac8b`)
- **Roy (09.11):** "please make the nice RUN animation not appear at speed 20, make it already at 10."
- **Reading (ambiguous, stated):** the only speed-keyed run switch is the fast run (weapon swept back, chest pitched, longer stride, rear foot kicked; `models.js` `trailV` / `gaitPhase`), switched by `anim.trail` when her **move speed over base** passes `FAST_RUN` = x1.3 (the stats window's "Move speed x1.3", item/blessing text "+30% move speed"; SPD stat .05% a point). No number "20" exists in code; the number a player reads is that percent, so "20 -> 10" is taken as **+10%** (x1.1). The plain sprint/walk gait is not speed-keyed (it is the Shift key, `anim.run`), and base speed (5.4 m/s) is unchanged.
- **Changed:** new pure `js/runblend.js` (`FAST_RUN` 1.1, `fastRun(up, was)` with a 0.02 hold below the line, `speedPct`, `BASE_SPEED`); `entities.js` uses it (re-exports `BASE_SPEED`, `FAST_RUN`); `online/balance.js` re-exports it (stats window note now "Over +10% speed"); `online/avatars.js`: other players' figures had **no** fast run at all (no speed on the wire); they now read their speed from how far the figure really moves (sprint = 1.65 x base, smoothed) and use the same `fastRun` line. The walk -> run look still eases in/out over ~0.4 s (`trailV` 2.6/s), so it is smooth at the new line.
- **Rule zero:** (1) any sprint at +10% move speed or more now shows the weapon-back run (before +30%): e.g. Hermes' Stride (+30%), speed gear/blessings from +10%, ~200 SPD points; (2) remote players now show it too (new); (3) no movement speed, damage or Movement V2 change.
- **Verification:** `tests/run_gait.mjs` (new: pure line at +0/5/9/10/15/20, local and remote live at +4/9/10/20 and a walk); `tests/runpose.mjs` thresholds moved to 1.09/1.11. `movement_v2` 36/36, `hitreact` 34/34, `runpose` 45 pass + 2 fail (spear "smooth" bare-rig steps, no speed code involved), `orientation` online W/S/D failures identical on master (load-flaky tiny-distance walks).
## 2026-11-09 — Click marker leaves at once; a click on a monster keeps its own cursor and click (branch `mouse50`, from master `83f2009`)
- **Roy (09.11):** "It is important that the marker does NOT stay after a click. You click: there is a marker and it does a quick fade-away. And of course if you click on a monster you get the normal mouse cursor on a monster."
- **Changed:** `js/clickmarker.js` (timeline is now a 100 ms pulse and a 200 ms fade, then gone; the linger and the dim "on the way" ring are removed; arrival or a cancel hides it at once), `js/clickmove.js` (`targetUnder()`: RMB on a foe or a talkable person, by hover.js's own state or a 34 px screen check, starts no walk and no marker and is left to the game, i.e. the Guard as in WASD mode; the hover cursor code is untouched), `tests/mouse_move.mjs` (new timing, 3 new checks, default-pref checks now expect `mouse`), `tests/jobs_testkit.mjs` (the `?mouse=0` pin is only added when the test passes its own `mouse=` value), `docs/input/*`.
- **Rule zero:** the marker no longer shows while she walks; RMB on a monster in Mouse mode raises the Guard instead of walking (as before in WASD mode).
- **Verification:** see the commit message and `docs/input/MOUSE_MOVEMENT_TEST_RESULTS.md`.

## 2026-11-09 — Rogue job 1: the winged-boot skill (Hermes' Stride) gives speed only (branch `rogue48`, from master `c723fb9`)
- **Roy (09.11):** "The skill with the icon of the SHOE (boot) of the rogues, in the FIRST job, should only give speed. Not every skill needs to give DMG."
- **Which:** `dash`, Hermes' Stride / הצעד של הרמס (rogue job 1, level 10, bought in the hall; its icon is `weapons.js` icon `dash`, a winged boot with speed lines). The other job-1 rogue skills (Fangs, Backstab, Quickstep Lunge, Flurry, Hydra's Venom, Cutpurse) have other icons and keep their damage; Dark Fog was already utility.
- **Was:** online a 4.5 m dash that struck the first monster (0.8 BEU, a mobility skill: no cooldown by the rules, mana 15 table / half read). **Now (online only):** a self blessing cast on the move, +30% move speed for 8 s (`bless(... speed ...)`, shares the CAPS.move cap with gear), no damage, no projectile, no damage number, no hit star, no dash movement. Same id, slot, price, level, cooldown 5 s (read x.8 = 4 s, the table's), same mana (table cost 15, halved once by `skillrules.js` MANA_MUL).
- **Changed:** `js/online/jobt1data.js` (`T1.dash.beu` 0, `OLD_HITS.dash` removed, new `STRIDE = { speed: .30, time: 8 }`), `js/online/jobt1.js` (online override of `SKILLS.dash`: speed/time/buff/onMove, new he/en/es description that says it gives speed only, new cast: `bless 'stride'`, gold/shadow ring + wind trail + dust shed at the heels while it lasts, no hit star), `js/online/jobtour.js` (the tour plays it as a buff), `js/online/jobs/rogue.js` (the tier-5 mastery's second charge no longer applies to it: it was dead code while the dash had no cooldown, and would have come alive on a blessing), comment in `rogue_data.js`. New `tests/rogue_speed_skill.mjs`; `tests/jobs_t1.mjs` checks the speed effect.
- **Sync / server:** other players see it through the existing skill-cast announcement (`g.onSkillCast`, remote FX shape "aura" now); no new message type. No SQL / schema change, the server only knows `dash` as a price row (`skill_economy`), no damage is pinned anywhere. Saved skill points and the bar slot are untouched.
- **Texts:** no lesson or quest line (`lessons_*.js`, `rogue_quests.js`) names this skill, so none needed a fix; the tooltip/tree description is the skill's own text and has no damage line (damage profile "utility").
- **Rule zero:** (1) online Hermes' Stride no longer dashes or hits; (2) it now has a real cooldown (4 s read; it had none as a "move"); (3) the tier-5 mastery "Hermes' Stride has 2 charges" no longer applies (it never did in play); (4) the campaign dash is unchanged.
- **Verification:** `tests/rogue_speed_skill.mjs` 37/37; `dash_skill.mjs` (campaign) 10/10; `skillsv2_rogue.mjs` 37 PASS, 0 FAIL before the 280 s cut. **New balance-sim failure, left for Roy:** `tools/jobsim_*` counted the dash as a rotation skill, so with it damage-free the rogue sim reads high (tier 1 at level 25: 2.23 vs 1.89 target, +18%; tiers 2-5 +6..23%), which fails the sim gates of `jobs_t1.mjs` / `jobs_rogue.mjs` (they pass on master). `JOB_MUL.rogue` / `ROG_MUL` were NOT retuned (it would silently cut every rogue skill's damage); `node tools/jobsim_all.mjs --tune` is the retune if wanted. BUILD_ROUND untouched, no push.
## 2026-11-09 — Master villages: where the frame goes, and the first cuts (branch `perf48`, from master `c723fb9`)
- **Roy (09.11):** "in the WARRIORS' village the FPS also drops sharply, we need to understand why." Method and numbers: `docs/village-perf.md`, `tests/village_perf.mjs` (draw calls, an exact census of view-pass and shadow-pass draws, casters, per-village updater cost; Elaia and all four villages).
- **Found (software GL, so counts exact, ms relative, no GPU time):** the warrior village was the heaviest of the four in what it owns (199 view draws, 603 shadow casters, 113k shadow-pass triangles; master 340 calls vs Elaia 266); the per-frame CPU of a village is its people (`animateRig` ~5 ms warrior / 3 ms rogue per frame, everything else <0.1 ms); archer / rogue / mage triangles are mostly the instanced forests round them (world code, untouched).
- **Changed (`js/online/mastervil.js` `kit()`, shared by all four):** small props (<0.25 m) cast no shadow in every village, decided before the bake (warrior casters 603 -> 239, shadow-pass triangles 113k -> 60k; archer 420 -> 84; mage 211 -> 63); people animate by distance (every 2nd / 4th / 8th frame within 16 / 30 / 46 m, none beyond, missed time added); glows, motes, banners and people idle beyond 62 m in every village (was rogue only); people carry `rbCull`; the warriors' 4 decorative dummies are baked (calls 340 -> ~310).
- **Existing behaviour changed (rule zero list):** (1) small props in warrior / archer / mage villages no longer cast a shadow (as rogue already); (2) village people breathe at 30 / 15 / 8 Hz by distance instead of 60; (3) banners, glows and people are idle beyond 62 m of the hall in all villages. Layout, NPCs, quests, entrances, colliders, lamps, hall people unchanged. No server change, no BUILD_ROUND bump.
- **Unproven:** the real GPU cost; face-decal / outline draws per person (~5 draws a person) and the forests' shadow-pass triangles are the next candidates and were not touched.
## 2026-11-09 — Mouse movement mode: right-click to move, WASD kept as the legacy mode, OFF by default (branch `mouse48`, from master `c723fb9`)
- **Roy (08.11):** "movement WITHOUT AWSD. Movement becomes mouse-only"; brief `skillrefs/SerpentsOath_Mouse_Movement_Only.md`; the destination marker "needs to change a little to fit our game".
- **Audit (docs/input/):** G is NOT free (online: Guild window; campaign: the new-skill key pool), so no key was reassigned: Guard already has `L`. The game had no pathfinder; position is client-predicted and broadcast at 5 Hz by `realtime.js`, so no server work.
- **Added:** pref `controlMode` `'wasd'` (default) | `'mouse'` (Settings > Controls > Movement; `?mouse=1/0` for one page; the one constant to flip the default is `prefs.js DEFAULT_CONTROL_MODE`). New `js/clickpath.js` (pure: terrain pick, snap <= 1.2 m, straight walk or one bounded A*, follower, throttle), `js/clickmarker.js` (the marker redrawn in pixel art: gold double chevron over terrain-conforming rings, one pooled instance, spawn 130 / linger 420 / fade 180 ms), `js/clickmove.js` (controller; feeds the game's own `ctl.move`, so Movement V2, sprint, roll, slopes, collision are unchanged). `input.js`: `keyMove`, `rmbHook`. `main.js`: wiring and a Settings row. First-use notice he/en/es.
- **Mouse mode only (rule zero list):** WASD/arrows do not walk her; the right button moves instead of guarding (Guard stays on L); mounts and boats still use the keys; RMB on another player still opens the player menu. With the default nothing changes but one added Settings row.
- **No server / SQL / message / save / key-table / BUILD_ROUND change; camera untouched; no push.**
- **Verification:** `tests/mouse_move.mjs` (unit + live campaign and online dev start) and the movement/input suites: see `docs/input/MOUSE_MOVEMENT_TEST_RESULTS.md`.
- **Left out:** click-driven mounts/boats, click-to-attack/interact, a path preview line, Mouse4/5 defaults.

## 2026-11-08 — Vitals: per-job HP/MP growth, half-cost skills, a cheap potion ladder in every temple, quantity on buy/sell, hover stats in shops (branch `vit47`, from master `25381ef`)
- **Roy (08.11):** "MANA must grow with levels, and HP too, like MapleStory (wizard / warrior / rogue / archer); skills at least 2x cheaper in mana; every kind of mana and health potion sold in every city; mostly flat amounts, a bit of percentage, but cheap; a QUANTITY on buy AND sell; HOVER an item in the shop to see its STATS."
- **Changed:** new `js/vitals.js` (the growth model, `docs/vitals/growth.md`): from level 10 (first job) HP/level warrior 23, rogue 19, archer 18, mage 13; MP/level 8, 11, 12, 24; the neutral blend (100+18(L-1) / 50+8(L-1)) stays for level 1-9, the campaign and `monsterDmgLevel` (pacing untouched).
  `skillrules.js` `ruleMana` halves every skill's mana in one place (basic attacks stay free, ultimates 250 -> 125; `weapons.js` applies it to old and new skills); regen + 0.2% of max MP per second.
  `potions.js`: same 20 ids, tiers 2-9 flat-first (+12% HP / 15% MP), tiers 1 and 10 the percentage ones, price by tier only (3-12 drachmas HP, 4-15 MP), `stockFor` = all ten tiers in every temple (a tier above her level greyed "From level N").
  New `js/shopqty.js` (-, number, +, +10, Max, total; Enter, PageUp/PageDown) in `ui.js` openShop and `sellwin.js`; `shops.js` `qtyOffers`/`buy(npc,key,qty)`, `jobshops.js` and the riding trader forward it. `ui.shopTip`: the satchel's hover card (with the worn-gear comparison) on mouse hover, keyboard focus and the controller's Y.
- **No server / SQL change.** Same potion ids (already in `private.ac_items`), no HP/MP bound exists server-side, no new message. Online max HP/MP follow the job through the stat layer (`online/stats.js` `job`, re-clamped on a job change). Possible only: a big potion purchase (up to 999) can trip the anticheat `item_rate` FLAG (a GM flag, never a refusal).
- **Existing behaviour changed (rule zero list):** (1) a WIZARD has less max HP from level 10 (-2% at 10, -17% at 30, -24% at 100, -27% at 300; the only reduction), warrior / rogue / archer pools rise; (2) every skill costs half mana, ultimates 125; (3) mana regen is higher; (4) potions are far cheaper and tier-priced; tiers 2-9 heal a flat amount + 12%, so a hero far above a band heals less than the old 42-56%; MP flats differ slightly; (5) every temple sells all ten tiers; (6) the sell price (half) follows the lower price; the riding trader sells at the cheap price; (7) X typed in a shop number field no longer closes the shop; Enter / double-click in the sell window sells the chosen quantity (default 1); the sell-window intro text and the potion tooltip wording changed.
- **Tests rewritten for the new numbers:** `tests/potions.mjs` (ladder, stock, prices), `shop_sell.mjs` (intro text), `skillsv2_runtime.mjs`, `jobs_warrior.mjs`, `jobs_rogue.mjs`, `jobs_archer.mjs` (ultimate 125, halved manaFor). New `tests/vitals.mjs` (pure + live campaign and online).
- **Verification:** vitals 83/83 (pure + live campaign and online), potions 71/71, shop_sell 70/70, shop_fixes 40/40, shop_fast 58/58, gamepad 121/121, inv_use 54/54, r33_inv 73/73, jobs_stats 72/72, jobs_mage 159/0 (timed out at 900 s), skills_cd, skillsv2_wizard / warrior green. Known failures unchanged: skills_combat BEU x4 (same on master), online_balance stalker 292 vs 289, online_stats needs docker. jobs_warrior/rogue/archer full runs exceed the time limit here: the 250 -> 125 pins were edited, not fully re-run. Screenshots `previews/vitals-*.png`.
- **Left out:** per-class potion weights, a quantity chooser for gear/skills (single items), BUILD_ROUND bump, any push or release.

## 2026-11-08 — Maple-style monster knockback: a damage threshold per monster, ON by default with a kill switch (branch `kb46`, from master `bd5ee7d`)
- **Roy (08.11):** the MapleStory knockback spec (`skillrefs/SerpentsOath_MapleStyle_Knockback_System.md`), shipped in the next release, enabled.
- **Was:** `Enemy.damage` shoved a monster ~1.3 m (heavy blow ~2.1 m) on **every** hit whatever its size; bosses a little (boss.js x.3).
- **Changed:** new pure `js/knockback.js` (body x rank thresholds in units of `refHit(level)` = a level-matched Normal weapon's plain blow, so they follow the damage curve and never the monster's HP;
  deterministic `decide`: `resolved >= threshold` on ONE hit, DOT / killing blow / `knock: 0` never, boss poise, stationary / flyer no translation, busy states, immunity window, resistance, explicit `o.push`).
  `entities.js`: `Enemy.kbHit / kbApply / kbFx` wrap the two old shove lines (slide 0.4-1.2 m through `moveBy`, dust, a short recovery in the existing `stagger` state, AI / aggro / cooldowns kept).
  `prefs.js` `monsterKnockback` (default on), `online/bestiary.js` row field `kbH`. Docs `docs/knockback/00-06` (table of every monster in 02), `tests/knockback.mjs`.
- **Switch:** `?kb=0` (one page) or the pref; off, the old lines run exactly. Online: the monster's runner decides in `Enemy.damage`; the slide reaches other pages through the existing monster sync. No new message, no DB write, no schema, BUILD_ROUND untouched, camera untouched.
- **Existing behaviour changed (rule zero list):** (1) a hit under the threshold no longer shoves or hops a monster; (2) bosses and giants are no longer shoved; (3) turrets and flyers never translate, and a hit during a move / stun / spawn / charge no longer pushes;
  (4) a slide gives a recovery beat (existing `stagger` state) to a free chasing monster; (5) a skill's later lines are tested alone. Damage, EXP, drops, stun, stagger rules, the 30 percent flinch layer: unchanged.
- **Verification:** see `docs/knockback/04_TEST_PLAN_AND_RESULTS.md`.
- **Left out:** a settings-menu button, a painted 2D streak per knockback, per-row `T.kb` overrides (supported, none used), a 50-monster load test, any release or version bump.

## 2026-11-08 — Early-area scenery: waterfalls, a gorge, an olive hill, an aqueduct, a sea stack, a grotto, a hot spring (branch `scenery46`, from master)
- **Roy (08.11):** "maybe even add some waterfalls and interesting geography in the first areas too, so there is somewhere to look."
- **Changed:** new `js/sceneryland.js` (9 features as pure numbers: cliff terraces + plunge pools + streams, slot gorge with brook, terraced hill, ridge,
  sea stack, knolls, spring basin) and `js/scenery.js` (their looks as world features: animated stepped waterfalls with foam/mist, rope bridge deck,
  olives and dry-stone walls, aqueduct arches, grotto glow). `terrain.js`: 4 hooks (`initTerrain` defines them, `heightAt`, `waterAt`/`waterLevelAt`,
  `buildClear`); `poi.js`: `registerScenery(g)` and the falls' sound lines join the river loop. Positions and how-to in `docs/scenery.md`.
- **Same in campaign and online**, constants only; the chunk worker replays `init` so it holds the same ground. Roads, place rings and every placed spot
  keep their exact ground (tested). No cache keys exist for terrain, none bumped. No server/DB change, BUILD_ROUND untouched, camera untouched.
- **Verification:** `tests/scenery.mjs` 74/74 (both modes); chunk_worker 45/45, roads_octilinear, map_marks, map_coords, minimap_north, map_icons, startisle_spawns,
  mastervil_live all pass; jobs_places 73/74 and mapicons 49/51 with only the known failures (Elaia shelves; crowded Elaia zoom).
- **Existing behaviour changed (rule zero list):** (1) `heightAt`/`waterAt`/`waterLevelAt` now differ from master inside the nine footprints (and up to ~25 m round
  them); nowhere else; (2) `buildClear` keeps crags (and so rugged ground) away from the footprints, which shifts crag terrain within a few tens of metres of them;
  (3) `g.claims` gets the footprints, so planners, spawner, fences and vehicles keep off them, and `chunks.reserve` keeps wild trees off them; (4) the river ambience
  loop also plays near the falls, gorge brook and spring; (5) a rope-bridge deck is registered (`T.addDeck`); (6) the online spur roads are unchanged but sit
  19+ m from the temple falls, whose edit bends their verge by <= 0.25 m outside the inner footprint.
- **Left out:** world-map vista marks (a mapicons risk for no gain), a webm, any new audio asset, anything past the early country.

## 2026-11-08 — World life: camps, fights, patrols and points of life between the places (branch `life46`, from master)
- **Roy (08.11):** "before you prepare the files, add a few things that happen on the map (many monsters, one with the other, maybe..) because it is a bit boring from point to point."
- **Was:** between the towns, hamlets and caves the road held only `mobspots.js` packs and the road director's random encounters; nothing to see for hundreds of metres.
- **Changed:** `js/online/worldlife.js` (new: the TABLE of 33 scene templates, the deterministic layout along the roads, the poses of the cosmetic loops; node-safe),
  `js/online/worldlifeplay.js` (new: the runtime, `g.wlife`), `mobspots.js` (+5 lines: scenes are offered as spots, ticked, filled), `entities.js` (+1 line in the idle state),
  `tests/worldlife.mjs` (new), `docs/worldlife.md` + `docs/worldlife-map.svg` (the table, the rules and the map of every scene). Layout today: 103 scenes (point 49: cart 13,
  ambush place 14, standing stones 13, shrine 6, hermit 2, sleeping guardian 1; camp 12: bandit 7, satyr 3, revelry 1, infested cart 1; den 14: wolf 8, harpy nest 1, centaur herd 5;
  skirmish 17: two-sided duels, baited mule/boar, chases of a deer or hens; patrol 11), 82 of them within 2300 m of the first towns. Species and levels are the bestiary's rows
  of the land's band (Elaia 1-6, Attica 7-11, rings 12-22...), nothing invented; camps and bandit patrols carry a leader at +4. Scene monsters are ordinary authority-owned monsters
  (`wl:<scene>:<window>:<place>`, `sp.make`, `_netSp`, woken 30-95 m, killed for normal EXP, rested, refilled by window); skirmish/dance/orbit/patrol/sleep are idle poses
  that are pure functions of `worldSeconds` (the same on every page); within 18 m they stop and look at her, a blow or touch ends them for that monster. The road ambush
  reuses `encounters.trigger('ambush')`; props reuse `props.js` makers, `g.addChest`, the NPC pipeline (`g.S.npc`/`g.S.say`) and the critters.
- **Not changed:** the network protocol and server (no new message type, no DB), `WILD_CAP` (180, shared with the spots), the spot tables and rings, the bestiary, levels,
  MOB_RULES (under 30 nothing aggroes by sight), EXP/drop rules, encounters.js, BUILD_ROUND. No new art, models or sounds. Not done: scenes beyond 3200 m of the first towns,
  sounder / lamia ruins / harpy duels are in the table but the layout drew few or none of them (the band's rows decide), damage between the monsters (the fights are a pose).
- **Existing behaviour changed (rule zero list):** (1) `MobSpots.near()` also returns the scenes as spots, so `tick` wakes them and counts them against `WILD_CAP`
  (the cap is shared, the room for plain spots near a scene is smaller by the scene's pack); (2) `MobSpots.fill` hands scene spots to `WorldLife.fill`; (3) an idle monster
  with a `netId` asks `g.wlife.drive` first (it returns false for everything that is not a scene monster, so no other monster changes); (4) the road shows more things
  (props, camps, tents, chests, a hermit, shrines, stones) and monsters standing in packs/fights/patrols within 3200 m of the first towns; (5) the road ambush can
  spring at the marked places (same `encounters.js` code, level 7+, once in 40 windows per place, only when the encounters' own checks pass).
- **Verification:** `tests/worldlife.mjs` 43/43 (tables 21, live 22) (valid ground, bestiary rows at their own levels, levels rise outward to 2500 m, first ground gentle,
  worst gap with no scene within 100 m of a road 210 m, wild never over 180, skirmish start/stop/restart/blow/kill, patrol walks, props/chest/hermit, ambush once,
  CPU 0.04 ms a frame with 9 scene monsters awake, first look 2.7 ms, layout 34 ms once, no page errors). Previews `previews/worldlife-camp|skirmish|patrol.png`.
  Existing: mob_rings 26/0, mastervil_live 25/0, online_mobs 62/1 (`scale`, known on master), online_bestiary 40/1 (section 5, known on master).
## 2026-11-08 — Movement V2: acceleration/braking, capped turning, stride that follows a stop (branch `move45`, from master)
- **Roy (08.11):** operate the Movement/Physics Overhaul brief (`skillrefs/Movement_Physics_Overhaul.md`); camera angle must stay exactly as it is.
- **Was:** her ground velocity jumped 0 <-> full speed in one frame (`entities.js` `iceStep`, `k = 1` off ice), the heading took 250 ms to 90 % at any angle
  (`1 - .0001^dt`), `anim.moving` flipped with the key and the stride's speed estimate (14 /s) lagged a speed that changed in one frame.
- **Changed:** new `js/movement.js` (flag, profiles, dt-exact velocity law, wrap-safe capped heading); `entities.js` routes the plain walk, sprint, guard, rope-drag
  and walk-through-a-blow through it (`iceStep` profile, `turnTo`, `mvPost`: stride stays up while braking, cosmetic lean); `models.js` two hooks (`gaitK`, `lean`);
  `prefs.js` pref `movementV2` (default on); `main.js` one line for the dev-only Movement Lab (`?movementlab=1`, `js/movementlab.js`).
  Rollback: `?mv2=0` or `setPref('movementV2', false)`. Docs: `docs/movement/` (AUDIT, ARCHITECTURE, TUNING_GUIDE, TEST_REPORT, REGRESSION_CHECKLIST, CHANGELOG, BASELINE.json).
- **Not changed:** every speed (steady speeds identical, tested), skills, dashes, rolls, knockback, cooldowns, hitboxes, collision, ice, swimming, mounts, the online
  protocol and server, the camera angle/pitch/zoom/yaw and its follow law, BUILD_ROUND. Not done: flight, IK, secondary motion, online reconciliation (docs/movement/ARCHITECTURE.md).
- **Existing behaviour changed (rule zero list):** (1) off ice, her speed now ramps (run 90 % in ~110 ms, stop to 10 % in ~100 ms, ~0.23 m glide at a run, ~0.46 m at a
  sprint) instead of stepping; (2) the heading catches up in ~130 ms with a turn-rate cap instead of 250 ms; (3) after a release the legs keep stepping until the glide ends
  (`anim.moving`/`run` stay true ~100 ms, so online peers see walk/run that long); (4) a small cosmetic lean (<= .09 rad) into starts/stops/turns;
  (5) the stride's speed estimate follows speed changes closely for her only (`gaitK`); (6) pressed flat against a wall she keeps no momentum; (7) after a roll or a
  non-walking skill she starts walking from rest; (8) `tests/orientation.mjs` now holds keys for game time, not wall time (it was load-fragile); other tests untouched.
- **Verification:** `tests/movement_v2.mjs` (36 checks), `tests/movement_baseline.mjs`; dash_all, multihit, walkatk, shift_run, minimap_north, sec_takehits, netaudit_ping,
  mastervil_live, startisle_flow, motion, r33_physics, orientation green; jobs_t1 / runpose failures are identical on the untouched base (docs/movement/TEST_REPORT.md).
## 2026-11-08 — Orientation 2: camera back to PI/4, the MAPS turn with it (branch `orient45`, from master)
- **Roy (08.11):** "The camera is NOT straight! The viewing angle must stay exactly as it was (like MU Online); only the orientation of the MAP may change."
- **Changed:** the `orient44` camera change is undone: the eleven files it touched (`main.js`, `chunks.js`, `water.js`, `farisles.js`, `worldpal.js`,
  `interiors.js`, `spawner.js`, `online/masterarea.js`, `online/mastervil.js`, `online/statue.js`; `js/view.js` stays but now `VIEW_YAW = PI/4`) are
  byte-identical to the tree before the merge (`git diff 5bd4e31^1 -- js` lists only the map files below + view.js). The minimap and the
  world map are now drawn turned by `VIEW_YAW`: map-up = the way W walks (north-west in world axes), A left, S down, D right. `ui.js`
  (`updateMinimap` rot = VIEW_YAW; big map: the picture is turned round its centre with `M.at(u, v)` / `M.uvAt(x, y)` for markers, readout,
  teleport click, centring, zoom keeps its point; the clamp uses the turned box), `maps.js`/`waypoint.js`/`partymap.js` (minimap marks get
  the same turn; the world map's mark placement and right-click go through `M.at/uvAt`), `style.css` (N marker's letter counter-turned,
  `.rose` compass: arrow turned to true north, upright N at its tip). Labels and icons stay upright; the cached terrain raster is only drawn
  rotated, not re-rendered. True north (-z) is up-right on both maps (compass).
- **Also (turned-layout fallout, `mapicons.mjs` went red):** `mapArrange` flips a town's trade row above its sign when it would sit on another place/row, extra spread-ring radii, spacing by an icon's larger side; style.css: with a fine pointer only the icon sprite takes the mouse (touch keeps its 44 px box).
- **Tests:** `orientation.mjs`, `minimap_north.mjs` rewritten for the new truth (W moves up on the screen and on both maps, ...); WD/SA made
  steady (hold 1.2 s, measure the last 0.5 s, from an open spot); new `roads_octilinear.mjs` (all road legs are multiples of 45 degrees on the turned view).
- **Not changed:** world coordinates, saves, server, roads, streets, BUILD_ROUND. Doc: `docs/orientation.md` (final decision).
- **Existing behaviour changed:** the minimap and the big map are no longer north up; they are rotated 45 degrees (the N marker / compass says where north is).

## 2026-11-08 — Orientation: W walks north, the screen is the map (branch `orient44`, from master)
- **Roy (08.11):** W should go north, S south, WA north-west; the minimap/map and the movement were out of sync; paths only at 45 degrees.
- **Was:** north = -z (both maps, north up), but the camera yaw was PI/4 (stood south-east, looked north-west), so W walked north-west and the
  screen was a diamond view of the map. The player cannot rotate the camera (nothing writes `g.cam.yaw`). The roads were already laid in the
  eight world directions (terrain.js `octiRoad`, round 23), which held on screen only because of the 45-degree yaw.
- **Changed:** new `js/view.js` (`VIEW_YAW = 0`): the default camera now stands south and looks north (screen up = north, right = east), so
  W/A/S/D/WA/... walk N/W/S/E/NW/... and the north-up minimap and big map are the screen. Everything that assumed the old yaw takes it from
  view.js: the ground, water, far-isle and leaf shaders' pixel grid (identity at yaw 0), `masterarea.js` / `mastervil.js` VIEW (same look on
  screen), `statue.js` facing + fallback side, `interiors.js` camSide, `spawner.js` findSpot. Doc: `docs/orientation.md` (incl. the Part 2 plan
  for non-octilinear town streets/lanes: not implemented). Test: `tests/orientation.mjs` (36 checks, campaign + online).
- **Not changed:** world coordinates, saves, online positions, server, roads, BUILD_ROUND; the minimap stays north up (existing rule, minimap_north).
- **Existing behaviour changed:** the default view is straight-on (south to north) instead of diagonal; keys walk along the map axes;
  buildings' lit/shaded faces appear turned 45 degrees (sun is a world constant); the terrain/water pixel texture is now axis aligned on
  screen (as before in intent); master areas' gate is south; statue faces south.

## 2026-11-08 — PING no longer reads the main thread's stalls as network time (branch `ping43`, from master)
- **Roy (08.11):** playing online alone, the PING next to the FPS jumps to ~200 ms again and again.
- **Measured (headless, stand-in server, 2x45 s idle + walking, long tasks + every timer callback timed):** the ping is a Phoenix
  heartbeat answered 1 ms away, but it is *read* in a websocket message task that runs only when the main thread is free; every
  long frame / GC / chunk build between send and read is added to it (a 250 ms spin read as 305-580 ms, in the test below).
  The online layer's own periodic work is cheap: autosave (`saveRecord` + JSON, 17 KB) 0.5-2 ms every 20 s (+ a 10-15 s save gap),
  social poll / progress report / party ticks / ping timers each < 25 ms, no timer of the page over 50 ms. The stalls seen are inside
  the frame loop (rendering/update, 60-300 ms on this shared swiftshader machine, not periodic, not tied to the 20 s saves).
- **Changed:** `js/online/realtime.js` startPing: a 50 ms beat notes when the main thread was last alive; an answer handled in the
  tail of a stall can have arrived no earlier than that, so PING.ms = (last alive - sent) + half a beat, never above the plain
  difference. No stall: the plain difference as before (a real 200 ms link still reads 200). `js/netping.js`: `PING.raw` (plain
  difference), `PING.stalled` (answers delayed by the page; kept in the netdiag rows as `pingRaw`, `pingStalled`), `PING.beat`.
- **Not changed:** the ping frame, interval (2 s), timeout, what is sent, any save/broadcast interval or payload, gameplay timing, server.
- **Existing behaviour changed:** the shown PING (HUD, F3, copy line, F4) is lower than before during stalls; when a stall and a
  slow link coincide only the part before the stall is shown (PING.raw has the rest). Tab hidden: no correction.
- **Left (client cannot fix):** the real Supabase round trip (region, ISP, Wi-Fi) and frame stalls of the game itself (a separate job).
- **Test:** `tests/ping_spikes.mjs` (stall injected right after a ping leaves; real 200 ms link delay still shown; autosave < 25 ms;
  no page timer over 50 ms in 25 s). `netaudit_ping`, `save_ambiguous`, `sec_takehits` still pass.
## 2026-11-08 — Rogue master's village: cheaper to draw (branch `rogperf43`, from master)
- **Roy's PC:** ~20 FPS in the thieves' quarter only. **Measured (headless SwiftShader, draw calls/counts only; GPU fill-rate NOT measurable):** draw calls 262 (warrior 340, archer 285, mage 227), 6 point lights (the fixed lamp pool, same everywhere), updater 0.9-1.4 ms; the rogue village had 359 shadow-casting meshes and 22 additive glow sprites + 3 transparent point layers drawn at any distance. No CPU or draw-call outlier found, so the real GPU cause is **inferred** (shadow pass over many tiny props, additive/transparent overdraw, daytime lit lamp pool from the mood's night .3); it could not be confirmed without a GPU.
- **Changed (`js/online/mastervil.js`, rogue B only via `lean: .25`):** meshes with bounding radius < .25 m stop casting shadows (359 -> 98 casters); the fire glow sprites and mist/firefly points are hidden, and the village's animation loop (flames, smoke, motes, villagers) pauses, while the camera is more than 62 m from the village. Nothing else (lights, mood, grade, geometry) touched.
- **Test:** `tests/rogue_village_perf.mjs` (budgets for calls, lights, shadow casters, sprites, points, updater, far-hiding). `mastervil_live.mjs` 25/25. `jobs_places.mjs` 73/74: the campaign "same shelves at Elaia as master" check fails (online-village code does not touch it; not investigated).
## 2026-11-08 — The masters say WHY there is no lesson; Chiron always shows the Herald's Road (branch `masters42`, from master)
- **Roy (08.11):** "The masters must say WHY there is no lesson. You cannot leave the player wondering why things do not work for them." (quest-audit.md: the lesson masters showed nothing below level/tier; the Herald's Road gate was told only when it opened.)
- **Added:** `js/online/masterwhy.js` (pure): every offer a master can give (63 lessons, 20 ultimates' trials, Atalanta's 2 arrow quests, the rank quest Iphigenia gives) with its gates read from the same tables; `talkMaster` (jobplaces.js) adds one menu entry "What can you teach me?" when the master offers no lesson, and she answers in her own voice (he/en/es): job tier, level (with the player's current one), or the lesson that must come first (named); the 3 nearest, the rest counted. Also: a master of her second job (switch the path active), a mage at the other door (Iaso / Damnameneus teaches hers). Chiron: "The Herald's Road (locked)" (`option(p, true)`) with the reason (job sworn / job 2 / level 40, what she has), the normal entry once open.
- **Not changed:** when anything is offered, quest logic, levels, rewards, q_rise, the rogue sneak, the masters' own on-click "too early" lines, other callers of `heraldRoad.option` (a master still shows it only when open).
- **Test:** `tests/master_why.mjs` (static: every offer x every gate; live: Hippolyta, Chiron). `jobs_mobility.mjs quest`, `quest_prereqs.mjs` still pass.
## 2026-11-08 — Map icons: the Hall of Wizard's own sign; the Den on the map from the start (branch `icons42`, from master)
- **Roy (08.11):** icons on the map share a glyph with the Hall of Wizard; and the Den of Autolycus should show from the start.
  Collisions found (same sprite): `hall_mage` = `next` (the goal) = `alchemist` (all `star`); `hall_warrior` = `weaponsmith` (`dual`).
  Left alone, reported: `armourer` = `giant` (`helm`), `next` = `alchemist` (`star`). `js/ui.js`: new `moon` sprite (pale-blue
  crescent and a gold star) for `hall_mage`; `hall_warrior` now `axe` (an existing sprite, no new art). `js/online/jobplaces.js`:
  all four halls register `T.PLACES` at once (the den too), so its marker is on the world map and minimap from a fresh character;
  `h.known()` and `denKnown` still gate the quests' targets. `tests/jobs_places.mjs` "the Den is not (yet) on the map" is now "on the
  map from the start". New `tests/map_icons.mjs` (glyphs distinct, den marker present; sheets in previews/map-icons-before|after.png).

## 2026-11-07 — Skills reference look, second pass: gold (branch `skillvfx41`)
- **Roy / coordinator:** the cast rings read pale and small. Now: ring in warm ember gold with a brighter gold rim and inner line
  (white-yellow only at the heart), 1.5x the radius, class tint a light lean (60% of before); the crescent slash, the hit ray burst
  and embers use the same gold row by default (`Fx2D.goldRow`); `Kit.flash` starburst leans 45% to gold. Look only; `tests/skillvfx.mjs`
  still passes (numbers byte-identical, nothing longer, budgets). The crescent no longer takes the skill's element colour.
  Preview harness: `--close 1` (closer camera, no damage numbers, no plates), `--name`.

## 2026-11-07 — The rogue's den sneak: known den, visible start mark, clearer text (branch `fix41`, from master)
- **Roy (07.11):** 55 m out of the rogue village toward Athens he saw nothing for q_job_rog_1's sneak step (no mark, no dogs, no message).
- **Cause:** the sneak's start is `startOf(spotFor(q, s))` and spotFor needs `T.PLACES.den`, which only `showDen()` creates (after
  talking to Chiron). A character who got to the rogue another way had no den: no start, no target, no hall on the map. Also
  nothing stood at the start in the world (only the tracker's arrow / the followed quest's mark within 90 m).
- **Changed:** `js/online/jobplaces.js`: an updater calls `showDen()` once the rogue's q_job_rog_1 is on, or she is within the
  den's radius + 30 m (the village); hidden as before for everyone else. `js/online/jobquests.js`: a gold ground mark (the
  quests' own `GoalMark`) at the sneak's start while the step waits there (gone once the sneak starts, back when a dog sends her
  back; not doubled when the tracker already draws it); the step text (he/en/es) now says to go to the mark, sneak between the
  dogs to the chest, and return to the mark if one barks.
- **Tests:** `tests/rogue_sneak_start.mjs` (den known, spotFor, mark, 6 m toast, 3 dogs, caught -> mark back, village entry).
## 2026-11-07 — Quest clarity audit: every step says where and what (branch `quests41`, from master)
- **Roy (07.11):** "all quests must be far clearer ... you cannot do a quest almost to the middle and then discover you must talk to Chiron to see something there."
- **Audit:** `docs/quests/quest-audit.md` (all 207 quests; table of problems, fixes, what is left for Roy). The only hidden place is the Den (rogue first-oath sneak: branch fix41 fixes it, not touched here).
- **Changed (step TEXT only, he/en; logic, markers, levels, rewards untouched):** q_four_paths (job step names the four halls and "ask its master for his trial"), q_second_oath (Chiron's square; the hall of another job and the "Second Oath trial" menu entry),
  q_job_war_1 trial, q_job_arc_1 gourds, q_job_mag_1 braziers 2-3, q_oath_rogue sneak, q_oath_mage brazier 2, q_arrows_scythian ranged, q_arrows_hydra venom sacs, q_job_arc_5 scorpion, q_job_rog_3 assassin, q_job_rog_4 flee, q_job_rog_5 argus, q_hermes (each now names its place).
- **Not changed (needs Roy):** q_rise is never offered online (story chapter never runs); the lesson masters show nothing below level/tier; the Herald's Road gate is told only when it opens.
- **Test:** `tests/quest_prereqs.mjs` (static, node): places exist, he/en texts, hidden-place rule, from-prev chains, the clarified texts keep their place names.
## 2026-11-07 — Skills: the reference look in the shared VFX helpers (branch `skillvfx41`, from master 1dc61e5)
- **Roy (07.11):** "the skills still do not look good ... read the skills MD, I sent references; they MUST stay fast." References:
  golden crescent slash with a white-yellow core, glowing laurel / Greek-key ground ring flaring under the caster, ember shards.
- **Changed (look only, central):** `js/fx2d.js`: ground rune ring flare at every non-basic cast (own, remote, trailers), solid
  crescent slash (core + trailing sparks) for arc skills, ray burst + embers on every skill hit, class tints (warrior bronze-gold,
  archer green-gold, rogue violet-bronze, wizard blue-violet-gold) and a warm white core in the palette rows, low-tier thinning;
  `js/skillkit.js`: warmer starburst with ember pixels (flash / impact), dashed rune band on shock rings. `docs/skills/vfx-audit.md`
  has the audit. NOT changed: any skill record, damage, range, cooldown, cast / recovery / hit time, projectile speed, name, the
  192-skill brief (a proposal), packs' own looks, hitfx.js, basic-attack trails, CUSTOM bluearc recipe, remotefx pieces, network.
- **Verified:** `tests/skillvfx.mjs` (all skill records + 96 catalog entries + job table byte-identical to the pre-change hashes in
  `tests/skillvfx_numbers.json`, campaign and online; no 2D effect longer than before; at most +4 sprites a cast; pool cap;
  effects CPU a frame vs the old tree); `tests/skillvfx_preview.mjs` makes `previews/skillvfx-before|after.png` and a webm.
## 2026-11-07 — Outer monster rings round the early towns, levels 12-22 (branch `mobs41`, from master)
- **Roy (07.11):** monsters stop at level 10-12 round the first towns while players arrive at 16+; wants more monsters and more types there.
- **Changed (online only; `js/online/bestiary.js`, `tests/mob_rings.mjs`, `docs/monsters/early-ring-levels.md`):** two new bands, `attica_out`
  (12-16, Hymettus and Parnes Foothills) and `attica_far` (17-22, Marches of Kithairon), 18 new species on existing bodies (satyr, wolf, harpy,
  boar, road bandit, centaur, lycan, scolopendra, stymphalian, lamia, trapdoor spider, gryphon; tinted and renamed, no new models); `RING` /
  `ringAt`: round Athens and Piraeus (from 450 m), the Temple (700) and Elaia (800) the level that picks the species is lifted along a ramp
  11 -> 22 over what the land says (never under it), the ring bands win ties there, fading out within 350 m of any other level 10+ anchor
  and 1450 m past the ring's start.
- **Existing behaviour changed (and why):** (1) inside the rings the species chosen differ (ring bands instead of Attica / Dead Heroes / Isthmus
  kinds, higher levels): that is the ask. (2) `bandAt` gained an optional 4th argument `raw` and returns the lifted level; `seaBandAt` asks for the
  raw one, so sea packs are as before. (3) `caveOf` passes its settled band to `listAt` (new `o.band`), so a cave in a ring is all one band.
  (4) the anchor-fallback in `anchors()` skips ring bands. Not touched: onlineLevelAt, shops, quests, mobspots/zonecount/mobs (densities,
  caps, `WILD_CAP`), campaign, any existing species' stats, EXP formula.
- **Tests:** `PORT=<p> node tests/mob_rings.mjs` (tables + a live headless online page); `tests/online_bestiary.mjs` still passes except
  section 5 "the same spot on both pages", which fails identically on master (pre-existing, unrelated).

## 2026-11-07 — Boat arrival camera fix and coordinates on the big map (branch `fix40`, from master d957fa2)
- **Roy (07.11):** (1) after sailing from Prote to Elaia's quay he saw only water until he left and re-entered the area;
  (2) show the hero's x,z (and the cursor's world x,z) on the big map.
- **Root cause (1):** `js/online/startisle/voyage.js` sail(): the boat scene's per-frame updater kept calling `S.camTo`
  (manual camera, aimed at the boat sailing on out at sea) until `busy` cleared, i.e. through the whole final fade-in, after
  the `S.camFollow(20)` on arrival. The camera ended in manual mode ~4.5 km from her (terrain and chunks around her were
  fine). Fix: a flag set at arrival makes the updater stop steering the camera. Nothing else in the voyage changed.
- **Feature (2):** `js/ui.js` openMap: a small `.mapxz` readout inside the map view (bottom right; her `You x .. z ..` follows
  her with the map's arrow, the `Cursor x .. z ..` follows the mouse and clears on leave); `style.css` `.mapxz`; labels
  `UI.mapAtMe` / `UI.mapAtCur` (he/en/es) in `js/i18n.js`. Works for the world map and the island map (same openMap). The
  minimap tooltip was not touched.
- **Tests:** `tests/voyage_arrive.mjs` (fails on master: camera manual, 4.5 km away; passes now), `tests/map_coords.mjs`.

## 2026-11-07 — Job trailers: the look (branch `jt2`, from master after jobtrailers)
- **Roy (07.11):** the first job trailers looked weak (tiny figures in an open meadow, a distant boss, almost no visible skill
  light); he wants them like the game's launcher trailer: 2-3 skills of the profession against monsters and a boss, impressive.
- **Changed (the look only; `js/jobtrailer.js`, `js/jobtrailer_data.js`, this ledger):** (1) stage: while the trailer plays the
  foliage within 30 m of the stage is sunk out of sight (chunk instance matrices, restored exactly on close; a few far trees
  stay on the horizon; the meadow layer is hidden; no world data touched), the stage search now prefers ground with no walls
  or houses round it, the sky is held at the golden hour (18.3, `sky.hour/frozen`, restored) and the rain is held off
  (`weather.force/want/k`, restored); a warm soft-light grade, a contrast/saturation lift and a vignette sit in the `#jt`
  overlay only. (2) camera: scripted shots (`CAM` in the data file: low and close on her, a push-in on the first skill, an orbit,
  a wide side view as the boss walks in, a low shot up at him over her shoulder, a push-in on the last blow, a pull-up for the
  card), the camera turns with the line from her to the fight and fits both of them in frame, never nearer than 6 m to her (the
  game's near plane is 4 m); pack and boss now start 8-12 m / 15 m away and are tethered to 6.5 / 7 m so they stay in frame;
  the title card moved to the sky. (3) FX: ground rings, a lamp, a screen flash and brightness pulse at every blow, sparks, a
  stronger shake, and the trailer's own remote-fx instance with raised caps (`RFX.*`, restored) so the skills draw in full; the
  skills, damage, stats, requirements card and hooks are untouched.
- **Kept:** length (about 22 s on screen), slow motion on the hits, title card (he/en/es), the requirements card, Esc skip.
- **Verification:** `node tests/jobtrailer.mjs` (see the commit); frames reviewed by eye (`previews/jobtrailers2.png`,
  `jobtrailer2-<job>.webm`).
- **Weak points:** see the report: flat ground colour under the golden light, hero is a small figure in the boss shots, stage
  search is per place so a cluttered spot still falls back to the nearest clear patch.

## 2026-11-07 — Every offensive dash shorter and first-monster-only (branch `dash2`, from master after playtest2)
- **Roy (07.11):** "every skill that is a DASH: make it shorter, EXCEPT the pure-mobility skills (the level 40 or 50 ones). Only
  if a skill's entire point is the dash, leave it as is." Hermes' Stride was done in playtest2 (7 -> 4.5 m, first monster once).
- **Changed (class a: an offensive dash that also damages; reach x ~0.64, the path blow strikes only the first monster passed,
  once a cast):** `js/skilldata/seg*.js` (`move`, new `first: true`; descriptions he/en say "the first monster"):
  skill_005 Quickstep Lunge 6 -> 3.9 (range 8 -> 5.1), skill_014 Lionheart Rush / Nemean Rush 7 -> 4.5, skill_032 Minotaur Charge
  9 -> 5.8 (it already stops at the first foe; no `first`), skill_039 Lightning Step 6 -> 3.9, skill_046 Wraith Dash 7 -> 4.5,
  skill_062 Tempest Wings 11 -> 7, skill_075 Tempest Echo 6 -> 3.9 (the echo, 60% of it, strikes the first foe once too),
  skill_079 Dragon's Afterimage 5 -> 3.2, skill_027 Cinder Path 7 -> 4.5, skill_057 Meteorstep / Triple Shadowstep 4 -> 2.6 per
  dash (each of the 3 dashes strikes the first foe in its way); online `jobs/rogue.js` rog_talaria_dash 6 -> 3.9 (he/en text).
  `js/skillstd.js` `scheduleDash` reads `e.first` (new `firstAlong`); `skillpacks/seg03.js` echo likewise. Descriptions also
  updated in `online/jobs/warrior.js` (014), `archer_arrows.js` (039, 062; he/en/es), `rogue_data.js` (057). remotefx.js and
  fx2d.js read the entry's own `move`/`range`, so the other players' streak and the 2D layer follow with no second table.
- **Left as it was (class b, pure mobility, or ambiguous: question for Roy):** the four level-40 moves (Ajax's Tower Rush 9,
  Golden Hind's Tether 13, Echidna's Slide 8, Iris' Rainbow Bridge 10), Shadow Step / Blink, Pegasus' Bound; the leaps
  (Tempest Vault 011, Windstrider Leap 023, Dragon Spear Dive 050, Valkyrie Rise 056, Perseus' Leap): their damage is the landing,
  not the path; old skillbook Charge (4 m, shared first skill), Arachne's Shuttle (lvl 44 mobility branch, out-and-back, 6 m),
  Charge of the Myrmidons (13 m, ultimate-like), Hoplite Thrust (a lunge of 1.6 m); the skillsv2 catalogue (off by default).
- **Verification:** new `tests/dash_all.mjs` (data of every dash/leap/mobility, distance and one-foe casts of 039, 046, 062); `dash_skill.mjs`,
  `skills_catalog.mjs` pass; `skills_cd.mjs` (26 passed) pass.
## 2026-11-07 — Job trailers at the masters (branch `jobtrailers`, base a14f652)
- **Changed:** `js/jobtrailer.js` (new): a real-time in-engine cinematic per job (warrior, archer, rogue, mage): letterbox,
  a scripted camera, slow motion on the hits, the job's title card (he/en/es) and a requirements card (primary stat, the
  first oath, tiers 2-5 with level and stat, secondary stat, read at run time from `JOB_STATS` / `ADVANCE_PRIMARY` /
  `TIER_LEVEL`), ~20 s (~22 s on screen). A staged hero (her body, the job's weapon) uses 2-3 real skills of the job on a
  pack, then a boss, in the real game's effects; the foes are built directly (never in `g.enemies`: no EXP, loot, sync);
  her real character is frozen and hidden meanwhile and restored exactly. Esc / click skips. `js/jobtrailer_data.js`
  (new): the scripts. `js/online/startisle/index.js`: `talkMaster` plays the trailer in place of `masterdemo.js` (the
  dialogue is kept) and `?trailer=1&job=<job>` plays one on its own (tests, previews). `tests/jobtrailer.mjs` (new).
- **Why:** Roy 07.11: the masters' demonstration "doesn't look good"; wanted short trailers per profession against
  monsters and bosses, and the stats needed for the profession shown.
- **Verification:** `node tests/jobtrailer.mjs` (virtual clock): all four 15-25 s, requirements card numbers match
  balance.js, her state unchanged, Esc skips, no page errors. Previews: `previews/jobtrailers.png`, `jobtrailer-<job>.webm`.
- **Note:** `js/online/startisle/masterdemo.js` is left in place but the island no longer calls it.

## 2026-11-07 — Online world save survives a lost answer (branch `save1`, audit F-13-01 / batch B-13-A)
- **Changed:** `js/online/play.js` `onlineSession.send`: each world save now carries a small `saveTag` key in the world (the
  server keeps unknown keys; no protocol or DB change). A save that fails with TIMEOUT / NETWORK is "unsure"; before the next
  save (and on a STALE_REV with unsure saves outstanding) the row is read once (`characters?select=rev,world`, as stats.js
  does): rev equal = nothing committed, carry on; rev + 1 with one of our tags = our own save landed, adopt the rev and save
  again; anything else = another writer, latch `stale` with the existing toast as before. A plain STALE_REV with nothing
  outstanding still latches at once. New `tests/save_ambiguous.mjs`.
- **Why:** the audit: a committed save whose response is lost kept the old rev, the next save was refused, `stale` latched and
  every later save (items, quests, position, the save on leaving) was skipped for the rest of the session.
- **Not done:** B-13-B (a new "used on another device" notice, `rt.disconnect()`): a real stale already shows the existing
  STALE_REV toast; rewording or disconnecting changes existing behaviour/text, left for Roy.
- **Verification:** see the commit message / report.

## 2026-11-07 — Launcher: one update flow, the launcher's own update and HERCULES inside the update (branch `launcherupd`, base a14f652)
- **Changed:** `launcher/app/lib/updateflow.js` (new): `UpdateFlow.run({ kind, root, manifest, launcherInfo, ... })`, one job
  with one event stream: the game's files (`install.js`, unchanged), then HERCULES (`hercules.js install`, now followed by the
  runtime check `bootstrap` that the old completion notice made the player run), then the launcher itself (`selfupdate.js`:
  download + verification against the signed manifest, wait for an open game window, hand-over, restart) when the release's
  signed launcher block names a newer launcher this one can become here. Kinds: install / update / repair / hercules /
  launcher (the launcher alone: a launcher-only release, or a launcher below `launcher.minimum` with no manifest at all).
  `main.js`: `runJob` runs every job through the flow (`updateLauncher()` and the `launcher-update` prompt are gone; the
  action now runs the launcher-only job as the banner's Try again after a failure); `launcherUpdateAvailable()`; UPDATE and
  "update automatically" also cover the launcher-only and too-old cases (a self-update that did not take is never retried
  by itself); the success-only `herculesNotice` is no longer set (state `herculesNotice` cleared); a failed runtime check
  sets the existing 'failed' repair notice; `hercules.js install()` also returns `info`. `ui/launcher.js`: no "Update
  launcher" button (the banner informs), UPDATE for the launcher alone / too old (with "Play version N"), the launcher step
  in the status line and a third item in the step strip (`index.html` `#ph-launcher`), "Restarting to finish the update…".
  `ui/i18n.js`: `ph_launcher`, `sub_update_launcher`, `s_launcher_update`, reworded `b_su_ready` / `b_su_needed` /
  `s_su_restart` (he/en/es). `docs/launcher-architecture.md` § 5.
- **Why:** Roy 07.11: "in the launcher there is no need to ask to update the launcher; it must happen together with the
  update, period, including the anti-cheat."
- **Verification:** `launcher/test/install.test.mjs` 25/25 (+3: game → HERCULES → launcher in one run with the order of
  events and the hand-over; the launcher step waits for the open game; a failed launcher step leaves the game and HERCULES in
  place and names the step; a launcher that cannot update here is skipped and reported), `hercules.test.mjs` 13/13 (+3: a
  HERCULES failure still blocks and the launcher step never runs; a runtime that fails its check fails the job; Repair
  HERCULES carries the launcher), `selfupdate.test.mjs` 20/20 (+3: launcher.minimum enforcement end to end; launcher-only and
  the cannot-update-here codes; the real page in headless Chromium never shows an "Update launcher" button in any state,
  UPDATE carries it, the restart line, no notice after a finished job, he/es), `minsize.test.mjs` and `music.test.mjs`
  (headless Chromium) pass with the new screens; the other launcher unit tests pass. Electron e2e (`e2e-selfupdate.mjs`
  rewritten for the one flow, `e2e.mjs`, `e2e-buttons.mjs`, `e2e-hercules.mjs` expect no notice) could not run here (no
  Electron). No version bump (Roy decides).
## 2026-11-07 — Starting island: leave early for 500 drachma, the island's own map, four masters (branch `isle2`, base a14f652)
- **Changed (1, the early boat):** `js/online/startisle/index.js` talkBoatman: whenever the letter quest is not at its boat step
  (and she has not crossed) Nausithous names the fare on his label ("Sail to Elaia (500 drachma)") and his talk offers
  "Pay 500 drachma and sail" / "Not yet"; with less than 500 he refuses in words and nothing changes. `voyage.js` sail({early})
  + `EARLY_FARE` 500: the same crossing; the server's `start_isle_depart_early` (new migration
  `server/supabase/migrations/20261129130000_start_isle_depart_early.sql`, a sibling of `start_isle_depart`, which is untouched;
  config `start_isle.early_cost` 500) checks the purse (ISLE_NOT_ENOUGH) and takes the fare in the statement that moves her
  (flags.si.left / early / fare); the page then syncs its purse through the progress report. Without the function (not applied
  yet) the page takes the fare itself and the progress report carries it. `setup.sql` regenerated. The free crossing with the
  letter is exactly as before. Texts he/en/es in `content.js`.
- **Changed (2, the map on the island):** `js/maps.js`: the painter shared (`makeRaster` / `sampleRasterRow` / `paintRaster`,
  the mainland map's own output unchanged) and an island raster (512 px over the island's 1.6 km bounds, its roads only,
  painted in slices while she is there); `isleShown()`, `options()` returns the island image / bounds / marks (only the
  island's: village, Skala, the Circle, the watch-post, the quest marks, her arrow; no mainland, no fog; zoom 1 = whole) and
  `bounds` is a getter (waypoint / party layers follow). `js/main.js` openMap no longer refuses on the island (the "on no map"
  toast and `TX.noMap` gone); `index.js` registers the village as a place (`si_village`, kind village); `guide.js` GX.map tip
  reworded. Off the island nothing changes.
- **Changed (3, four masters):** `content.js` MASTERS: Circe alone for the mage (Iaso gone from the island); her second line
  names the heal too; `masterdemo.js` demoReel: the mage's whole first page (the heal among it; ASCLEPIUS list gone);
  `build.js` DAIS four daises 90° apart (45/135/225/315, the way in open), four path colours, four flame colours; every
  "five" text now "four" (the Circle's subtitle, Kleon's words, the quest 'Four Paths' and its steps, mastersAll, metN "n of
  4", the guide's circle tip). The quest id, the job choice and the mage's path choice (the halls) are unchanged.
- **Why:** Roy 07.11: "an option to leave the first island early... it simply costs 500 money"; "it must be possible to open the
  MAP on the island; it simply shows only the map of the current island"; "the preview of all the professions: not 5, only
  4; no need to show the two options of the wizard".
- **Verification:** `tests/startisle_early_sql.mjs` (new, local Postgres) 20/0; `tests/startisle_sql.mjs` 16/0;
  `node server/supabase/make-setup.mjs --check` ok; `tests/startisle_isle2.mjs` (new: the three asks in one Chromium);
  21/0 (early boat, island map, four masters, one Chromium at a time on a load-55 machine); `startisle_existing` 12/0;
  `startisle_spawns` 9/0 and `startisle_guide` 16/0 (each failed one timing check on the first run under load, passed on
  the rerun); `startisle_flow` (updated for four masters and the island map) 43/1 on its one run: "kallimachos: the basic
  attack plays its combo" (a 1 s pose sampler, load), not rerun (the test takes ~25 min). Preview: `previews/isle2.png`.
## 2026-11-07 — Vet the blows other pages send to my hero, audit F-03-01 / F-03-06 (branch `sec1`, base a14f652)
- **Changed:** `js/online/hitguard.js` (new, pure): `vetHit` + per-sender token bucket. `js/online/authority.js` `takeHits` runs every
  entry addressed to my hero through it: the sender must be a player I know in my zones (presence), within 320 m of the blow's origin,
  of me and of the monster I hold; per-blow base capped at `monsterDmgLevel(L) x 400` (was 1e7; L = the blow's level held to the
  highest level this page knows + 60, `underLevelMul` kept); 60 blows/s per sender (burst 120); the lethal pierce+boss path
  (`maxHp+40`) also needs its origin within 160 m of me; knock (+-60) and slow (<=.7, <=12 s) clamped. A failed entry is dropped
  silently and counted in `g.netAuth.stats.drop` (`peer`, `rate`, `range`). `tests/sec_takehits.mjs` (new).
- **Why:** audit F-03-01 (any signed peer could kill any player with one message) and F-03-06; receiver-side only, honest runners
  always satisfy every bound, no kicks, no server change.
- **Not done (needs Roy / not small):** the same trust in `p.d` (damage to monsters I run) and `mk` kills; zone-channel membership
  (F-01-02, server); protocol version gate (F-01-03); everything in audit A (server/RLS/economy/backups) is server-side or changes
  feel; a monster-known / runner-ownership check on `h` (a page can hold the monster late, so it would drop honest blows).
- **Verification:** `tests/sec_takehits.mjs` 23/23 (13 unit, 10 on two pages); `tests/online_authority.mjs`: the machine ran at ~0.1 frames a second, so its fight checks (b, c, e, i, k) fail identically on untouched master a14f652; no check about takeHits regressed.
## 2026-11-07 — Playtest v38 fixes: the watch-fire, EXP x1.2, attacks 20% slower, the dash, basic-attack VFX (branch `playtest2`, base a14f652)
- **Changed:** (1) `js/online/startisle/build.js` buildRuins: the old tower's stump (16 stones at 3.2 m, .7 m colliders each)
  closed the ring round the watch-fire's brazier, so the level-9 quest step could not be reached on foot; two stones of the
  low west side (toward the road) are left out, a fallen doorway. (2) `js/pacing.js` LOW_BOOST 1.5 -> 1.2 (EXP up to level
  10, main.js giveExp, campaign and online); `js/ui.js` the EXP bar's tooltip +20%; `server/supabase/migrations/
  20261129120000_exp_low_boost_120.sql` replaces `private.exp_level_boost` (1.2 at level 10 and under; the anticheat's EXP
  log divides by it), `setup.sql` regenerated; PROGRESSION.md. (3) `js/catalog.js` ATK_RATE .8 in ATK_SLOW (1.3 / .8): every
  basic blow's move and the finisher's pause x1.25, every job and weapon, campaign and online, the player only; attack-speed
  stats still multiply from there; the skills' cast gate (one basic blow) grows with it; the blow's damage is pinned (what
  sizes a blow reads the cadence model at BLOW_SLOW 1.3: RB, blowOf, the skill-equal blow, the proc rate, `online/jobarms.js`
  bow's close blow), only the displayed damage a second follows. (4) `js/weapons.js` SKILLS.dash range 7 -> 4.5 m, its
  description (he/en/es); `js/skills.js` dash strikes only the first monster passed (nearest the start along the line), once a
  cast. (5) `js/online/remotefx.js` basic: other players' MELEE basic blows online showed nothing but the pose (only a bow's
  arrow and a wand's orb were drawn): a short swing arc in the weapon's trail colours on the move's hit frame; `kinds()` for
  the tests.
- **Why:** Roy 07.11 after version 38: "the fire quest is impossible, it is exactly inside a blocked stone circle"; "EXP up to
  level 10 120% instead of 150%"; "make the attacks 20% slower"; "the DASH must be shorter and must not hit several monsters
  together"; "sometimes you don't see the VFX of the normal attacks".
- **Verification:** new `tests/startisle_fire.mjs` 6/6 (a grid path with her radius from 9 m west reaches the brazier, she
  walks in with moveBy, the game offers the watch-fire, lighting it moves the quest on; 0/4 before the fix), `attack_rate.mjs`
  26/26, `attack_vfx.mjs` 58/58 (ten weapons x campaign/online x standing/walking x press cadence x a wolf in front: every blow
  of hers drew its trail or ring; the shield bash cuts none by design), `dash_skill.mjs` 10/10; existing `quest_exp.mjs`
  formula+sql 14/14 and game 20/20 (local Postgres), `anticheat.mjs sql` 118/1 (the one failure is its stale allowlist of
  migration names after the rules, failing on master too), `attack_speed.mjs` 17/17 (the bow's combo 2.1 -> 2.58 s, every
  weapon within 7% of it), `motion.mjs` 26/26, `remote_vfx.mjs` 17/17, `skill_economy.mjs` model/curve/sources/pace 25/25,
  `startisle_flow.mjs` (see the hand-back). `make-setup.mjs --check` clean. Preview: `previews/playtest2.png`.
- **Not changed:** the skills_v2 catalogue's own dashes (different skills), the charged strike's length, monsters' attack
  speed, the island's quest EXP (expMul) — with x1.2 she reaches the letter's level 8 a little later (the flow test's extra
  kills), a question for Roy.

## 2026-11-07 — CPU costs with 300-450 monsters: see-through rebuild, actor shoves, townAt, rope garbage (branch `perf3`, base a14f652)
- **Changed:** `js/seethru.js` walk/rebuild: the candidate rebuild (twice a second) walked every node of every batched
  character rig (userData.rb; 49k scene nodes with 350 monsters, a 3-10 ms spike each time) although inside a rig only an
  instanced mesh can be a candidate and no rig holds one; a rig's subtree is now skipped unless `hasInst` finds one,
  re-checked every 20th rebuild staggered by id. `js/main.js`: the actors' push-apart loop was every pair (100k pairs a
  frame at 450 actors); `pushPairs` files the actors in 6 m cells and visits the same pairs in the same order (i before j,
  j ascending) within the neighbouring cells, so the shoves are identical (checked bit for bit against the double loop on
  random crowds, 40 rounds). `js/poi.js g.townAt` (asked twice a step by every monster, overworld.js walkable): a town
  plainly too far is skipped before the square root, same answer. `js/rope.js stepRope`: two Vector3 allocations per step
  per rope (every braid, cape, tail and mane, every frame) kept on the rope instead.
- **Why:** Roy after v38 ("still a lot of lags, the FPS a little better"): F3 showed CPU-bound on an RTX 4070 laptop
  (update 7.1 ms, render 7.2, 1% frame 24 ms, 337 monsters) and a GTX 1050 (update 35, render 35, 1% 96 ms, 447 monsters).
- **Verification:** headless Chromium (swiftshader, a loaded shared machine: numbers are relative), campaign forest with
  350 spawned monsters: in-page A/B min/median of 12-30 runs: see-through rebuild 3.4/10 ms -> 0.7/1.1 ms (352 rigs);
  push loop 0.4/1.9 ms -> 0.1/0.5 ms (351 actors); CPU-profile self time of the loop's own code 1.70 -> 0.26 ms/frame,
  seethru walk+consider 0.65 -> 0.34 ms/frame. Tests (load 50-70 on the shared machine): chunk_worker 45/45;
  see_through 23/24 (the one pixel check that fails is timing-flaky: master failed 2 other checks of it in the same hour);
  trees 23/26 (the 3 failures are tall-tree placement data checks, not touched here); skills_combat: the same 5 "001 cast"
  failures on master and on this branch, every per-skill budget check passes (both runs were cut by a 25 min timeout).
## 2026-11-07 — Online performance audit: PING next to the FPS, network diagnostics, a crowd-aware position rate (branch `netaudit`, base a14f652)
- **Added:** `js/netping.js` (ping stats: 30 samples, p95, jitter). `js/online/realtime.js`: a Phoenix heartbeat frame on the existing
  socket every 2 s (not a channel message: no quota, no fan-out; measured round trip), `rt.ping`, `rt.diag` (messages and bytes in /
  out, ms per received message, dup / out-of-order / gaps / late positions, joins, reconnects, tracks), `chanCount()`.
  `js/fpsmeter.js` + `style.css`: the chip shows `ping N ms` (green < 90, amber < 180, red) after the FPS, ONLINE only (the campaign
  chip is unchanged). `js/perfhud.js`: the F3 panel and the `SO perf:` line carry `ping N ms (p95 M)`. `js/netdiag.js` (new, loaded
  only with `?netdiag` or `localStorage.so_netdiag = 1`; nothing runs otherwise): F4 shows / hides the NETWORK DIAGNOSTICS panel
  (CLIENT / NETWORK / SIMULATION / DATABASE / HEALTH, 60 s history, JSON + CSV, N/A for what is not measured), Shift+F4 saves JSON.
  `docs/performance/00..07`; `tests/perf/` (`rt_stub.mjs` a local Realtime stand-in with a network simulator, `synth_players.mjs`,
  `netaudit_load.mjs`, `netaudit_latency.mjs`); `tests/netaudit_ping.mjs`.
- **Changed behaviour (one):** `RT.budget = 70` / `RT.hzMin = 2` (realtime.js): with k other players near, my moving positions go out at
  min(5, 70 / ((k+1)k)) a second, never under 2. Up to 3 others near (4 players): unchanged, 5 a second; 5 others: 2.3; 8 others: 2.
  Why: the Free plan allows 100 messages/s for the whole project and a zone of n players costs n(n-1) x 5 (six players: 150).
  `tests/online_rate.mjs` gained the `h.` cases.
- **Not changed (asked in docs/performance/05):** `report_progress` cadence, presence tracking on rejoin, `AV.delay`, any server code.
- **Why:** Roy 07.11: "Add PING please. Where the FPS is shown, show the PING too." and "We must solve the lag."
- **Verification:** see docs/performance/03 and 06; `tests/netaudit_ping.mjs` 17/17, `tests/online_rate.mjs` (with `h.`) 10/10 (case `a.` is
  load-sensitive on a shared box), perfhud, online_sync / online_authority compared with master on the same box.
## 2026-11-07 — Trailer music in the launcher, with a mute button (branch `trailer`, base eb0df59)
- **Changed:** `tools/trailer-music.mjs` (new): the trailer track as code, rendered offline through WebAudio in Chromium
  (OfflineAudioContext, 48 kHz stereo, compressor + lookahead limiter, peaks at -1 dBFS, a 3 s tail folded onto the start
  so it loops without a seam) and encoded with ffmpeg (Vorbis q4) to `launcher/app/ui/assets/trailer.ogg` (~2:46, 58 bars
  at 84 bpm): a quiet chip intro on the game's own title motif (js/audio.js THEME melA/melB), a build (taiko pulse, choir,
  strings, riser, a breath, the hit), the epic section (taiko, Phrygian-leaning bass ostinato, brass-like saw stacks on a
  D Aeolian/Dorian theme, choir pads, string swells, lyre plucks), the climax with the chip lead on top playing the whole
  title theme, a breath, and the quiet motif's return. `--from/--to/--sr` render a preview window; `--taster` writes 30 s of
  the climax. `launcher/app/ui/index.html`: one `<audio id="music">` and the speaker button `#music-btn` in the title bar
  next to the globe; `launcher.css` its pill (`.t-mus`); `launcher.js` the `music` block: plays behind the sign-in page's
  cinematic and the main page, fades in/out between the pages (one element, never overlapping itself), stops while the
  launch gate / the game runs and while the window is hidden, starts on the first click / key if sound is blocked before a
  gesture; `main.js`: `settings.music` (state.json, on by default) and the `music` action; `i18n.js`: `music_on` /
  `music_off` in he/en/es. `launcher/test/music.test.mjs` (new).
- **Why:** Roy 07.11: "put music in the trailer... pixel-art music combined with something really EPIC... make it possible
  to mute it in the launcher".
- **Verification:** `launcher/test/music.test.mjs` 5/5 (headless Chromium: plays on the main page, the speaker mutes / unmutes
  it with the `music` action and the Hebrew label, a muted kept state starts silent, stops for the launch gate and the running
  game and comes back, one element across sign-in -> main with a dip); `launcher/test/minsize.test.mjs` 3/3 (every screen
  still fits at 1020x680 in he/en/es with the new button); launcher unit tests (account, install, manifest, hercules,
  selfupdate, stickykeys, winshape) 109 pass / 0 fail / 1 pre-existing skip. Electron e2e not run (no Electron here).
  Track: 165.7 s loop, Vorbis q4, 1.97 MB, peaks -1.0 dBFS, mastered RMS -12 dB; previews in `previews/trailer-music.ogg`
  and `previews/trailer-music-climax.ogg` (30 s of the climax).
## 2026-11-07 — World visual upgrade, Phases 2-5, on by default (branch `worldvis`, base 0e3fbf0)
- **Added (`js/wvu/`):**
  - materials.js, terrain.js: 32 painted ground materials in one texture array, wired into the ground shader by biome
  - water.js: the water family world-wide (sea, shelf, deep, rivers, rapids, lakes, marsh, foam, ice)
  - trees.js: all 50 tree concepts, wearing the world's vegetation kinds in place, with local cousins by biome
  - buildings.js: all 50 building concepts in one texture array; the world's farmhouses, huts, market stalls and quay
    warehouses wear them in place
  - kitpieces.js: a 41-piece modular kit
  - docs in `docs/world_upgrade/`: ART_BIBLE, BIOME_PLACEMENT_RULES, PERFORMANCE_BASELINE_VS_AFTER, VISUAL_QA,
    CHANGELOG_AND_DAMAGE_REPORT; ASSET_MANIFEST with real statuses (trees 50 integrated; buildings 11 integrated and
    39 validated; materials 32 integrated and 8 validated; kit 2 integrated and 41 validated)
- **Changed (existing files):**
  - chunks.js: two optional hooks, unset with the flag off
  - main.js, prefs.js: `worldVisualUpgrade` is now on by default; `?wvu=0` or the pref rolls everything back
  - tests/chunk_worker.mjs: with the upgrade on, the plant comparison joins a kind's split cousin meshes back before
    comparing (the old byte comparison stays for the flag off)
- **Kept (Rule Zero):** no lot, NPC, quest, door or road moved; colliders and positions are the same (tested). Town
  buildings keep the CITY_STYLE Roy picked; the 39 unplaced building concepts need new lots, which is Roy's call (list
  in CHANGELOG_AND_DAMAGE_REPORT.md).
- **Why:** Roy 07.11: "finish everything, including the world graphics", on by default.
- **Verification:**
  - `tests/wvu_poc.mjs` 217 checks (kit, tile, water, manifest, off, on)
  - regression tests: see VISUAL_QA.md section 5
  - perf (`tools/perf.mjs`, flag off against on):
    - Elaia: draw calls 371 to 393, triangles 0.56 to 0.47 M
    - forest: draw calls 110 to 113, triangles 1.29 to 1.44 M
    - online: unchanged
  - before / after previews: previews/wvu-final-*.png

## 2026-11-06 — World visual upgrade, Phases 0 and 1 (branch `worldvis`, base 0e3fbf0)
- **Added:** `docs/world_upgrade/BASELINE_AUDIT.md` (audit, map inventory, units, perf baseline, integration points,
  risks, Phase 2-5 batch plan), `docs/world_upgrade/ASSET_MANIFEST.json` (all 140 concept ids + kit; written by
  `tools/wvu-manifest.mjs` from `js/wvu/registry.js`). `js/wvu/`: flag (`worldVisualUpgrade`: `?wvu=1`/`?wvu=0` or the
  pref, default off) and UNITS, kit base (painted textures at 16 texels/m in the world ramp, merged geometry, asset
  contract), B01 village house, T01/T02 olives (from `chunks.js vegParts()`), Doric column kit piece, M28 cobbles,
  M01/M02/M08 water derived from water.js's live shader, and the PoC placement 220 m north of Elaia (free shore: nothing
  moved). Gallery `tools/wvu-lineup.html`, test `tests/wvu_poc.mjs`. All procedural; no image-to-3D tool was available.
- **Changed (existing files):** main.js (2 imports, 1 flag-gated call), prefs.js (one default key + comment), chunks.js
  (one added export `vegParts`). Flag off: no behaviour or picture change.
- **Why:** Roy 06.11, world_upgrade/SerpentsOath_Instructions.md (Phase 0 and Phase 1 only).
- **Verification:** perf at the PoC spot (`tools/perf.mjs`, SwiftShader): flag off = master exactly (campaign 87 calls,
  0.80 M tris, 64 programs; online 84 / 0.76 M / 70); flag on: campaign 115 calls / 0.57 M / 64, online 118 / 0.54 M / 69
  (+28 to +34 draws: Phase 3 must merge or atlas). `tests/wvu_poc.mjs` 32/32 (kit, tile, water, manifest, off, on).
  chunk_worker, city_exits, startisle_existing / guide / spawns pass as on master; startisle_flow 45/45 on a rerun (two
  runs failed the demo-pose timing checks under machine load 60-70); trees fails its streaming-timing checks (tall /
  collide) on master too under the same load (paired run: master 25/26, branch 21/26 with chunks not yet streamed),
  passed them on the branch's first run. Preview: previews/wvu-phase1.png.
## 2026-11-07 — The masters' villages, their own maps and the job-4 duels in the real online game (branch `integ2`)
- **Changed:** `main.js`: every online game builds the four villages (`mastervil.js installMasterVillages(g, 'all')`: warrior B,
  archer C, rogue B, mage A) on the halls' own sites (jobplaces.js HALLS after siteSpot), each master in her own map
  (masterarea.js) entered from the village; the villagers and the quests' arrow point at the entrance. Dev only: `?mastervil=<job>`
  one village, `?mastervil=0` the old halls. Campaign untouched (online-only import). The duels: `mastervil.js duelArena` sets
  `g.masterBossArena`: the arena is `masterArena(key)` (that map's centre and radius); `masterboss.js start` first takes V in
  through the village's entrance when she is not in the map (the archer: Iphigenia asks in the village; after a win V walks out
  to her), hides the map's own master while the boss fights. Iaso (the healer's path) has no map: her duel stays on the open
  ground beside the wizard's village (masterboss.js findArena). Names: the villagers and the duel's phase lines say the short
  name (Hippolyta, not her title); the gate line's Hebrew forms read the master's own body when her hall NPC is hidden; the
  arena map's subtitle says Hippolyta (he/en/es); comments Circe/Kallimachos -> Damnameneus/Hippolyta. The rogue gate's
  cypress is back, beside the gate on its left. The halls' DPS training dummy (16.1) would have gone with the hall build: one
  stands in each village (`trainDummy`, jobplaces.js `dummyOf` exported). The master's talk is off while her duel runs.
  Atalanta's bow (`masterrigs.js makeHuntress`, Roy 07.11): it was the wrong way round; turned round its own long axis through
  the grip (the grip where it was) so the string is toward her and the limbs curve away, .6 rad short of the half turn so the
  string runs just before her body instead of inside it.
- **Why:** Roy 07.11: everything approved (looks, names, villages, own maps, duels); make it the real game; the archer master's bow reversed.
- **Verification:** `tests/mastervil_live.mjs` (new) 25/25. `tests/masterboss.mjs` 31/31 (now fought in the maps),
  `jobs_places` 73/1 (adapted: a hidden master is talked to as in her map; the Grove's centre and Hecate's paving are the
  villages' ground now; the one fail, campaign shelves vs master, fails the same on eb0df59), `jobs_tour` 29/0, `questmarks` 41/0,
  `startisle_flow` 45/0, `startisle_guide` 16/0, `quest_ui` 67/0, `audio33b realms` 4/4. `jobs_warrior` 86/2 to the job-4 quest (an outside browser kill there; `quests shops campaign` again:
  25/1), `jobs_archer` 87/2 to the ultimates (the same kill; `ults campaign` again: 11/1); the fails are the ones the masterboss
  entry lists on its base (cast 34/36, Club of Heracles break, Snare Arrow mastery, Scythian set, campaign vs the old BASE_REF).
  `jobs_rogue` 91 to the quests (browser closed from outside) then `quests campaign` 16/1 (Talaria Dash, campaign ref); `jobs_mage` 176/1 (campaign ref).
  Sheet: previews/masters-final.png.

## 2026-11-07 — Multi-hit lines: skills hit in ticks, numbers stacked (branch `multihit`, base eb0df59)
- **Changed:** `js/skilllines.js` (new): `LINES`, how many lines a damage skill's main blow lands in (168 skills: ordinary
  attacks 3-6, fast blades and big finishers 6-8, ultimates 8-15, skills that already rain 7+ blows 1-2); a smaller blow of
  the same skill by its share squared (at least 1); unlisted skills (Charge, Call Mount, the mage's basic spells, buffs,
  heals) and every basic weapon blow stay one hit; `lineGap` 45-70 ms. `js/main.js` `hitLines`: the blow's multiplier split
  evenly over its lines, each line its own crit roll (her chance and crit damage) and ±8% roll, so the expected total is the
  blow's; the items' pre/post, the weapon's specials, FX2D's star, shove/stun/stagger happen once with the first line
  (post and specials on the whole amount), lifesteal per line (same total); the later lines are `tick2` + `mline` on the
  game clock, never dropped by a skill that cuts in. `js/skillcore.js` passes the skill id and the blow's share;
  old skills are read off her cast. `js/entities.js`: a line's number goes into its column (`o.col`); a later line never
  shakes the camera, hops or staggers the foe again; `js/boss.js` its flinch once a blow. `js/ui.js` + `style.css`: one
  column a blow over the foe, lines bottom-up overlapping 6% (Roy: at most 10%), crits styled as crits, the column rises
  and fades as one, never before its last line is in; a second blow on the same foe starts its own column beside it; the dmgNums setting still hides them.
  `js/online/authority.js`: a line on another page's monster carries [k, i, n] after the 8 old fields (older pages read
  the 8), the runner stacks them too and never re-shoves on a later line. No server change (damage is client-side; the
  totals and the dungeon boss reports are unchanged).
- **Why:** Roy 07.11: "some damage attacks do ticks, not one hit, like today's MapleStory; numbers one above the other,
  overlapping at most 10%; each tick crits by the percentages, a high-crit rogue crits most of them."
- **Verification:** `multihit.mjs` (table, lines, totals crit off/natural, per-line crit 0/50/100% and low vs high crit,
  procs once, kill once, column geometry, second column, dmgNums off, two pages online: lines relayed, one column on the
  runner, hit points equal). Regression against master 348660f on a loaded box (load 25-60): attack_looks 150/1 (two mage
  buffs' looks overlap, no damage); skills_combat: the same checks fail on both (001 cast, budgets 018/096/024, 30-casts
  budget, the cut checks: casts refused under load), 085 and every damage count pass; skill_economy: the same sql and
  archer-lesson fails on both; remote_vfx 17/0; skills_cd could not load its base tree page on either (120 s goto timeout).
  Sheet: previews/multihit.png.
## 2026-11-06 — Trees: a tree kit, more kinds and sizes, denser land (branch `trees`, base 74a9b53)
- **Changed:** `js/treekit.js` (new): eight Greek species, two shapes each, from the wild's own parts (layered leaf clumps,
  knuckled bark, root flares, the leaf/bark shader): sapling (young broadleaf / young cypress, walk-through), fig, bay laurel,
  twisted dead tree / lightning-split snag, holm oak (and a wind-sheared one), Lombardy and white poplar (~11 m), and two
  landmarks: the ancient olive (~8 m tall, ~11 m wide, hollow) and the ancient cypress (~21 m, single or twin). `TREE_KIT`
  catalogue (size class, height, collider). `js/chunks.js`: the kit in the vegetation geometry; the old trees come in ages by
  a hash of the spot (young x.62-.78, old x1.18-1.35, colliders scale with them); `Chunk.grove`, a planting pass on its own
  random stream (8 m cells): denser woods, pine woods, meadows, olive land, scrub hills (x1.6 above 28 m), rows of cypress /
  poplar / plane 6.5-10.5 m off the roads, olives/figs/cypresses/laurels in a ring just outside villages and towns; it keeps
  6+ m from road centres, off paving, fields, town ground, water and the sites' reserved yards (2.5 m ring), and off every
  trunk; one shape a chunk for the kit's kinds (one draw each). Landmarks on the tall trees' pass (`TALL_P`, appended).
  The poplar and the landmarks use the tall trees' material (gentle whole-tree sway, see-through window). `vegKit()` now
  also returns `tallMat`, `tall(kind)`, `kinds`; `citykit.js buildTrees` plants any kind (the master-village mockups can
  reuse it); `poi.js` town/village yards also get figs, laurels and poplars (same random draws).
- **Why:** Roy 06.11: "more trees, in more sizes, more kinds, more impressive, more detailed".
- **Perf (headless swiftshader, quality high, master vs trees):** old wood (-718,-3218): trees 992 -> 1464, draws 60 -> 68,
  tris 2.24M -> 2.38M, render submit 4.0 -> 4.1 ms; olive country (-2094,952): trees 727 -> 905, draws 68 -> 69; Elaia
  219 -> 264 trees, draws 153 -> 152; online start 385 -> 448 trees, draws 101 -> 101.
- **Verification:** `trees.mjs` 26/26, `chunk_worker.mjs` 45/0 (worker = page, bit for bit), `city_exits.mjs`
  28/0, `startisle_flow.mjs` 45/0; `npc_overlap.mjs` 11/1: online Rhodos' priest of Aeolus inside a prop, the same
  failure on master (pre-existing, not trees). Sheet: previews/trees.png.
## 2026-11-06 — FX2D for every skill, on by default (branch `fx2d`)
- **Changed:** `js/fx2d.js` became a data-driven kit: the atlas holds tones, a palette row per skill (its `color`/`bg` +
  an element accent) colours them; `recipeOf(id)` picks the shape (arc/ring/burst/proj/line/bolt/dash/aura, as
  `online/remotefx.js`) and the element (catalog `el`; `ELEMENT` for the book/first skills; id/name words; hue) whose
  motifs it lays out (flames+embers, bolts+sparks, shards, drops, bubbles, leaves, rocks+dust, streaks, runes, twinkles,
  ink smoke), sized by reach, ultimates x1.3 and more. `skills.js castSkill` calls `g.fx2d.cast` on all three cast paths
  (a cut cast drops what had not shown), `main.js hitEnemy` gives a skill's blow an impact star (throttled), other
  players' casts too (`remotefx.js`, half, near the camera). Prometheus' Arc toned down (3 flames, 10 sparks, half-dissolved
  speed lines). One pool of 256 sprites, one draw call; a cast's budget shrinks as the pool fills. Mage basic spells and
  plain swings get no 2D (noise on every blow; hitfx.js marks swings). Pref `fx2d` (default on), Settings > Display
  button (he/en/es); `?fx2d=0/1` overrides for one page.
- **Why:** Roy 06.11 on the bluearc attempt: "looks great, a bit more subtle, run this concept on all our skills".
- **Verification:** `attack_looks.mjs` (all jobs) 151/0, `skills_cd` 26/0, `settings_v2` 58/0 (new button), `remote_vfx`
  17/0; `skill_economy` 114/21 = master's same 21 (lesson-walk + setup.sql checks); `skills_combat` 209/9: 8 are master's
  own (budget / cut, slow headless frames), `037` (Focus vs 18% buff) not reached by the master run (crashed earlier).
  Every skill cast once with the layer on: 154 campaign + 91 job skills, all show it except heal_breath_of_asclepius
  (not cast on the Hecate path the capture used). Sheets: previews/fx2d-all-1..7.png; clip: previews/fx2d-bluearc.gif.
## 2026-11-06 — FX2D: a hand-drawn 2D effect layer, first attempt on Prometheus' Arc (branch `fx2d`)
- **Changed:** `js/fx2d.js` (new): camera-facing flat sprites drawn pixel by pixel on one canvas atlas (hard alpha, a
  limited palette per skill, thin ink outline), moved and switched on a 12 fps beat, one pooled InstancedMesh (160
  sprites, one draw call). First skill: Prometheus' Arc (`skillbook.js bluearc`: `g.fx2d?.bluearc`, `g.fx2d?.impact` per
  foe struck): speed lines outside the 3D arc, flame licks, spark streaks + amber embers, ink smoke, impact stars.
  `main.js`: installs it only when `fx2dOn()` and updates it after `skillFx`. Off by default; `?fx2d=1` turns it on
  (remembered as localStorage `so.fx2d`), `?fx2d=0` off.
- **Why:** Roy 06.11 (a frame from Arcane): try 2D elements around one of V's skills; if it looks good, all skills.
- **Verification:** `tests/attack_looks.mjs warrior` 29/29 (one earlier run had a pose-drift fail on `war_heracles_club`,
  not touched here; the next run passed, and master's tree passed). Preview: previews/fx2d-bluearc.gif + .png (before/after).
## 2026-11-06 — The four job masters' new looks; Hippolyta and Damnameneus (branch `masterlooks`)
- **Changed:** `js/online/masterrigs.js` (new): the masters' own bodies on the game's rig (humanoid + the cast kit, pixel art):
  Atalanta a young huntress (long chestnut braid, short green chiton, laced boots, quiver and bow); the warrior master
  Hippolyta, queen of the Amazons (x1.24, broad, thick limbs, crested helm pushed up, cuirass, shoulder guards, pteruges,
  greaves, red cape, dory and shield); the mage master Damnameneus, an Idaean Dactyl (x0.6, child height, a big head, an old
  face, a white beard to the ground, star robe, tall hat, staff); Autolycus a fat man (wide chest, belly, round face, black
  curls and beard, a sword sheathed at the left hip, purses; his colours still shift). `jobcast.js` PEOPLE uses them (keys
  unchanged: kallimachos, circe); the Plain's night ghosts keep the old hoplite (`makeHoplite`). `r.markH`: quest marks
  (`quests.js`) and the talk mark (`jobplaces.js`, `startisle/index.js` interact `h`) sit over each master's real head.
  Names and lines (he/en/es): Kallimachos -> Hippolyta (she fell on the Plain when her Amazons came to Attica), Circe ->
  Damnameneus (Circe, her island, sister and pigs now spoken of in the third person); gendered Hebrew verbs fixed.
  Kallimachos' Dory and Circe's Wand stay (the historical polemarch and the witch of Aeaea).
- **Why:** Roy 06.11: a beautiful young archer, a big very muscular woman warrior, a small kid-like wizard with a huge white
  beard, a fat black-haired rogue with a sword at his waist.
- **Verification:** see the commit; sheet previews/master-looks.png.
## 2026-11-06 — The four masters' villages, round 5: Roy's picks are the villages; the thieves' quarter; the wizard's darker village (branch `mastervil`, dev flag only)
- **Changed:** `js/online/mastervil.js`: `PICKS` (warrior B, archer C, rogue B, mage A) are the villages; the other mockups (warrior
  A/C, archer A/B, rogue A, mage B) are removed from `CONCEPTS`/`DRESSUP` (data entries only, nothing else used them). Still behind the
  dev flag: `?mastervil=<job>` builds that master's pick (a letter after it is ignored), `?mastervil=all` all four at once (biome
  hook takes several layouts: `jobbiome.js` `mv` may be a list; folk speaker keys per job; the nearest village's grade wins, eased
  by `g.updaters`, back to the base inside a map). Rogue B made a thieves' quarter round the same layout and gate
  (`rogueQuarter`): its own rough wall, trodden ground and dark cobbles, sheds packed in the gaps, awnings over the fence's stalls
  (silver, a chest of coins, rugs), lanterns under the lines and on posts, a dice game, a lookout on the tower and one by the gate,
  a notice board, a trapdoor, loot and coins, more mist, a dimmer light there (`mood`); the cypress that stood in front of its gate
  is left out. Mage A darker over the whole village: every built part shaded darker and cooler (trees and grass the most: `shade`
  in `K.done`, on copies of the materials), the light dimmed and cooled, darker fog, the lamps lit a little (`mood`: the sky's own
  `apply` wrapped, eased by distance, off in maps), a darker grade, darker ground biomes; the temple's place and angle unchanged.
  `js/interiors.js buildTemple`: optional `def.marble` / `dim` / `sky` / `shaft` (without them the town temples are unchanged);
  Hecate's temple inside uses them: basalt for marble, the floor and walls dimmed, a cooler dimmer light, moonlit shafts.
  `js/online/masterarea.js`: the arena more crowded (16 more seated, awning masts, the judges' box with a throne and guards, racks
  and straw men, spears and shields in the sand, water troughs, a sparring yard, lifting stones, a javelin line, chariots and their
  ruts; the fight's centre left open); the grove fuller (the hunters' camp with tents, fire and spit, hides, antlers and hounds,
  Artemis' antler altar, bow racks and straw men at the range, a brook with a plank bridge on the way in, logs, mossy rocks,
  mushrooms, ferns).
- **Why:** Roy 06.11 (round 5): warrior B, archer C, rogue B "but it must be improved, it doesn't look good enough", wizard A "but I
  want this whole area to be a bit darker in general, including the trees, including everything ... the temple's angle, though, A is
  really good ... also make the temple itself inside darker, so it fits its exterior better"; the arena and grove maps less empty.
- **Verification:** a scratch harness on the four picks (Hebrew): master hidden in the village, npcPos = entrance, 3 villagers
  talking and pointing at it, goal arrow, into the master's map and out (gate and walking out), the master's own talk, no page
  errors: warrior 12/12, archer 12/12, rogue 12/12, mage 11/11; `?mastervil=all`: four villages (B C B A) built with entrances
  and folk, the wizard's village darker (sun x.63, sky light x.79 against the warrior's, lamps lit), the quarter dimmer, no
  errors 8/8. `tests/audio33b.mjs realms` 4/4 (town temple interior unchanged), `tests/jobs_places.mjs game` 47/47. Sheet:
  previews/master-villages-final.png.

## 2026-11-06 — The four masters' villages, round 4: each master's own map, entered from the village (branch `mastervil`, dev flag only)
- **Changed:** new `js/online/masterarea.js`: each master keeps a map of their own, entered like the game's other maps
  (`interiors.js` enter/leave; new `def.build` hook builds a realm made elsewhere). The map is the master's live hall
  (`jobplaces.js buildHall`, now exported) built again at the map's origin as a realm feature (so it stands on that map's own
  ground), made richer round it with the village kit (`mastervil.js kit`, now exported): Kallimachos in a sand arena with tiers of
  stone, a seated crowd, banners, braziers, Ares statues; Atalanta in Artemis' grove inside a forest, a range of targets and hay,
  Artemis statues, deer, leaves; Autolycus in the den's pit (its own sunk ground) in a ring of dark cliffs at dusk, violet torches,
  Hermes herms. Circe's map is the temple interior of round 3. The master stands where the hall puts them (`HALLS[..].people`),
  made by `PEOPLE[key].make()`, turns to V and talks the hall's own talk (`talkHere`: Autolycus' colour shift on this rig). A gate at
  the map's rim (walk out or use it) returns V to the village entrance. `masterArena(key)` (exported) gives the map id, the arena
  centre and radius, bounds, arrive and master spots (for the job-4 trial, branch masterboss); `g.masterAreas.enter(key, from)`.
  `mastervil.js`: no master figure in any village; every concept has an entrance (`C.gate`: a gate in the master's colours, or
  the mage's temple door); `masterGuide` (round 3's villagers, generalised): three villagers per village (he/en/es, Hebrew by the
  master's gender) say where the master is, turn (by time) and point at the entrance, and put the goal arrow and map goal on it;
  `People.posOf(master)` answers the entrance.
- **Why:** Roy 06.11 (round 4): "Every master needs an area of their own inside their village that looks like where they are now.
  The battle arena, for example, should be a map of its own."
- **Verification:** a scratch harness on all 10 concepts (warrior A-C, archer A-C, rogue A-B, mage A-B; Hebrew): master hidden in
  the village, npcPos = entrance, 3 villagers talking and pointing at the entrance (within .25 rad), goal arrow on it, the entrance
  takes V into the master's map (realm id = masterArena(key).map), the master's rig there, the hall's own talk (choice menu), out
  again at the entrance by the gate and by walking out, no page errors: all pass. `tests/audio33b.mjs realms` 4/4 (town temple
  interior), `tests/jobs_places.mjs game` 47/47. Sheet: previews/master-areas.png.
- **Also:** round 3's move of mage B's decorative priest off the temple door is reverted (Roy's rule zero: not asked for).

## 2026-11-06 — The four masters' villages, round 3: the wizard inside her temple, villagers point the way (branch `mastervil`, dev flag only)
- **Changed:** `js/online/mastervil.js`: in mage A and B the master no longer stands in the court; she keeps Hecate's basalt temple
  (`C.temple`), inside. Its door (an interact, `kind: 'quiet'` like the town temples) opens the game's own temple interior
  (`interiors.js enterTemple`) with her in the priest's place: the rig is `PEOPLE[key].make()` (so masterlooks' Damnameneus slots in),
  her talk the hall's own (`People.talk`), a triple Hecate on the pedestal, a violet tint. Outside her hall NPC stays hidden and
  `People.posOf(master)` answers the door, so the quests' goal arrow and map goal lead there. Three villagers per village (`C.folk`,
  he/en/es; Hebrew by the master's own gender, read off her rig) say she is inside, turn to the temple and point while they say it,
  and put V's goal arrow (`g.markTarget`: the quest arrow and the map's goal) on the door until she reaches it. The temple blocks the
  walk (one box collider). `interiors.js buildTemple`: optional `def.keeper` / `keeperAt`
  / `statue` (without them the town temples are unchanged).
- **Why:** Roy 06.11 (round 2 review): "I want the wizard to be inside the building, but if you ask a random NPC in his village, he
  points you there."
- **Verification:** a scratch harness on A and B (online dev start, `&mastervil=mage:A|B`, en/he/es): master hidden outside, npcPos =
  door, 3 villagers built and talking through the dialogue, pointing within .2 rad of the door, goal arrow + map goal on the door and
  cleared inside, the interior entered with her rig (and `g.speakers`), her own choice menu, out again at the door, no page errors.
  `tests/audio33b.mjs realms` 4/4 (a town temple interior unchanged) and `tests/jobs_places.mjs game` 47/47. Wizard sheet redone (exterior, villager pointing,
  her inside). There is no mage C concept (A and B only).

## 2026-11-06 — The four masters' villages, phase 1b: art pass on all 10 mockups (branch `mastervil`, dev flag only)
- **Changed:** `js/online/mastervil.js` kit: ground painted as biomes through a dev-only `mv` spec in `jobbiome.js` (ragged
  discs, rects, lanes; the worker rebuilds it from the same spec), laid flagstones / rings / stepping stones, tufts, flowers,
  litter, pebbles, puddles, dry-stone walls, fences, yards (pens, coops, gardens, groves, wood piles, wells), offerings,
  laundry, clutter (`props.js` new `DRESS` export of the kit's amphora / crate / barrel / bale / bush / flowers / pot /
  olive / cypress); `texturize` on everything built here; fire glow sprites, smoke and embers, lamps; motes (dust, leaves,
  fireflies, embers, mist); a per-place post grade. Perf: statues baked with the static parts, critters batched.
- **Why:** Roy 06.11: "invest more in the graphics / detail / texture of all the areas around".
- **Verification:** in-engine renders of all 10 (before/after), main-pass draw calls measured per concept (report); normal
  online start without the flag unchanged (the hook only reads `mv` when the flag passes it).

## 2026-11-06 — The four masters' villages, phase 1: mockups behind a dev flag (branch `mastervil`)
- **Changed:** new `js/online/mastervil.js` (online, dev only): `?mode=online&play=1&mastervil=<warrior|archer|rogue|mage>:<A|B|C>`
  swaps that master's hall build (jobplaces.js) for a concept village + temple, flattens a wider pad, moves the hall's people and
  poses the master (throne, bema, kneeling, drawing a bow, on a platform / beam / tower, at the Hekataion, on the tripod).
  10 concepts (warrior A-C, archer A-C, rogue A-B, mage A-B). `main.js`: one guarded import after installJobPlaces; without the
  flag nothing changes. Live halls, positions, map, server untouched.
- **Why:** Roy 06.11: the masters stand "in the middle of nowhere"; wants a themed small village and a real temple per master,
  chosen from mockups. Sheets: /mnt/project-files/serpents-oath/previews/master-villages-{warrior,archer,rogue,wizard}.png.
- **Verification:** in-engine screenshots of every concept (headless Chromium, noon, no HUD); normal online pages (no flag) load
  as before. No colliders/map/NPC paths yet (phase 2, after Roy picks).

## 2026-11-06 — Job 4: the duel with the path's master (branch `masterboss`)
- **Changed:** `js/online/jobs/masterboss.js` (new): `MasterBoss` (extends boss.js `Boss`; the master's own model from
  `PEOPLE[key].make()`), three phases each (warrior/archer/rogue at 66% / 33%, mage 60% / 30%: a 2.6 s untouchable turn, a
  knock-back wave, a he/en/es line), ground marks for every move (`g.proj` circle/lane, a new ring band with an optional gap), the
  boss bar, boss music. Warrior (Kallimachos): spear thrust, triple charge, shield bash + shockwaves, leaping slam, falling
  spears, war cry (+20% blows, faster, shades of heroes), Wrath (three leaps and a fire ring with one gap). Archer (Atalanta):
  fans of 5/7/9 arrows, arrow rain, silver traps, dash, the golden-apple shot (two crossing in phase 3), the race round the
  ring, Artemis' moon (half the arena, then the other). Rogue (Autolycus): slash, knife fans, poison pools, smoke backstab,
  shadow clones, a five-dash flurry, night in phase 3. Mage (Circe / Iaso): hexes, nova, meteors, sweeping beam (two in
  phase 2+), glyph circles, blink, time-slow, starfall. The arena: `g.masterBossArena(job, path)` when set (the master's own
  place, later), else the flattest open spot by the master's hall, ringed by columns and braziers. Gate:
  `g.masterBoss.gate()` wraps the 'back' option of q_job_war_4, q_job_arc_4 (Iphigenia), q_job_rog_4, q_job_mag_4_hecate /
  _asclepius (`jobs/*_quests.js`; their step texts say the duel waits); a win sets `act[qid].x.mb` and runs the old step
  (the master raises her); a loss is a normal death (30% of the level's EXP, a haven) and the option offers the duel again.
  Solo instance (story fight; authority.js never shares it). Dev: `?mode=online&play=1&masterboss=warrior|archer|rogue|mage
  [&mbpath=asclepius][&mblvl=155]` (`main.js`: story ch2 for it). No server change: job_advance checks only the quest's last
  step, which is unchanged.
- **Why:** Roy: the last part of the job-4 quest a fight with the master, really hard, insane skills for each.
- **Verification:** `tests/masterboss.mjs` (new, 31/31: each of five duels starts from the real option, phases 2 and 3,
  loss keeps the step and offers the retry, win gives job 4; prints the numbers: about 200-240 plain blows of a level-155
  job-3 character in on-level gear (mage: about 420-470 staff blows, its spells x2.1), a x1 blow 11-18% of her life after
  guard). `tests/jobs_archer.mjs` marks the duel won before Iphigenia's job-4 talk. Job tests on the branch: warrior 99/3, archer 94/3,
  rogue 95/3, mage 176/1; every failure also fails on the branch's base 74a9b53 (campaign-vs-old-ref, cast 36/34, Club of Heracles
  break, Snare Arrow mastery, Scythian set, Talaria Dash) except rogue `cast blink`, which passes on a rerun (flaky). Sheet: previews/master-bosses.png.
## 2026-11-06 — Quest marks: gold '!', gold '?', grey '?', and the arrow for things (branch `questmarks`)
- **Changed:** `js/marks.js` HeadMarks: one mark a person, three kinds: '!' (gold, pulsing: a new quest at her level),
  '?' (gold, pulsing: done, the reward / the step ends with her), 'wait' (grey, still '?': under way); the dim '!' + level
  ('lock') is gone; new kind 'arrow' for a thing to use. GoalMark ("go here"): the quest arrow over the ground plate instead
  of the voxel '!'. `js/questarrow.js` (new): the one arrow art, shared by `mobmarks.js` (monsters), marks.js and the maps
  (`ui.js` `pi-qarrow`: map kind 'quest' = the followed goal; 'tutshop' now the '?'). `quests.js markNpc`: priority
  '?' > '!' > 'wait', '!' only when `available()` (level >= needOf(q)), nothing for a quest above her. `main.js`: a story
  spot at a person wears the gold '?' (Charon's markWho too), any other story / quest spot the arrow; explicit `sign` on
  the giants, the wounded man (offers: '!'), the online tutorial's elder and the campaign's priestess / old man ('?');
  `interiors.js` priest shows her real sign. Starting island (online) up to level 3: `markBoost(g)` / `MARKBOOST` (x1.5,
  higher, faster bob, brighter glow, a pulsing gold ring on the ground; the monster arrows grow too). Island guide:
  masters and boatman '?' (a step under way), the signs / quest / kill tips name the grey '?' and the red arrow (he/en/es).
- **Why:** Roy 06.11, MapleStory's model: grey '?' under way, gold '!' a new quest at her level, gold '?' complete; objects,
  places and monsters get our arrow, never '!'; the starting island marks stronger up to level 3.
- **Verification:** `tests/questmarks.mjs` (new, 41/41: each state, priorities, the arrow, the map sprites, the island boost
  at 1/3/4 and off the island, campaign + online dev start, no page errors); `startisle_guide.mjs` 16/16 (updated for the
  masters' / boatman's '?'), `map_marks.mjs` 24/24, `mob_marks.mjs` 25/25. Sheet: previews/quest-marks.png.
## 2026-11-06 — Map icons: hover labels and decluttering (branch `mapicons`, base dfc5169)
- **Changed:** `js/ui.js`: every world-map icon shows a small label (#maptip, the skill tooltip's look) on mouse hover or
  keyboard/controller focus ("Weaponsmith · Elaia", "Priest: skills", "Quest: <title>", "Waystone: <name>", "Dungeon: <name>",
  party members' names); a tap opens the card, which now has the same heading. The minimap's pins show it too
  (`ui.minimapTipAt`). `mapArrange` replaces `mapSpread`: icons laid out on screen by priority (V, goal, followed quest,
  quests, places fixed, travel pins, docks/ferries, caves last); quests and travel pins step aside with a thin leader line
  (`.mapleads`), shops and decorations fold into the icon they would cover ("+N"; a click on it zooms in; its label/card
  lists what is folded in); a town's trades fold into its sign until zoomed in. Icons scale with zoom (0.75 / 0.875 / 1,
  `--mks`); names keep off quests and places (go above their own icon, or wait for a hover); cave names show only up close.
  `js/maps.js`: trade pins carry `town`, online dungeon / boss cave pins `tip`. `js/i18n.js`: `UI.mk` in es, new
  cave/dungeon/bosscave/halls/chiron, `UI.mkTip`. `partymap.js`: members give `data-tip` instead of a native title.
- **Why:** Roy 06.11: hover over icons in town on the map; the map is too crowded.
- **Verification:** `tests/mapicons.mjs` (new) 51/51 (campaign en + he, online dev start en: hover / focus / minimap labels, no two icons on one another at three zooms, trades fold until zoomed in, leader lines, +N zoom, no page errors); `map_marks` 24/24, `questmap` 10/10, `minimap_north` 10/10, `pad2 campaign` 61/61. Sheet: `previews/map-icons.png`.
## 2026-11-06 — Basic blows on the move; mouse buttons bindable (branch `walkatk`, base dfc5169)
- **Changed:** `entities.js` Player: a basic blow (every style) and a held press before its charge no longer root her: she
  walks through it at `catalog.js ATK_WALK_MELEE` (1) with a melee weapon, `ATK_WALK_RANGED` (.65) while a bow draws, a wand's
  orb is cast, or a basic spell replaces the blow (`g.basicIsSpell`, set by `online/jobt1.js` (the spark) and `online/jobs/mage.js`
  (the tier spells); v2 wizard uses the same). No sprint mid-blow; walking, the step-in is skipped; she keeps facing the blow.
  The charged strike's wind-up stays planted. `models.js`: walking, a blow poses the upper body only (legs keep the walk, no
  footwork); `online/avatars.js` keeps remote legs walking under a blow. `keys.js`: `Mouse0..Mouse4` binding codes (defaults:
  left strikes, right shields; `withMouse` migrates older tables, saved flag `mb`), he/en/es names (`MOUSE_NAMES`).
  `input.js`: mouse buttons go through the table, only on the canvas (HUD clicks fire nothing); left still advances dialogue and
  a left click on someone in town still talks (`main.js`, edge `lmb`). `keyboard.js`: the mouse drawn beside the number pad
  (click a button, or press the real right/middle/side button with an action lifted). `main.js` mouse help names the binding.
- **Why:** Roy 06.11: "basic attacks can be done while walking; only an archer, or a wizard's basic spell, slows a little";
  "attacks must also be bindable to the left mouse button".
- **Verification:** `tests/walkatk.mjs` (new). See the branch report for the related suites.
## 2026-11-06 — Monster sounds, phase 2: each foe's own hit / knock / kill (branch `deathsfx`)
- **Changed:** Roy's picks wired in. `js/deathvoice.js`: `DV_PICK` (the one per-family table of the kill sound, B for all),
  `dieDef` (+10%, bosses / giants x1.9 more, a fade-away: releases x1.7 and +.14 reverb), `DV_HURT` / `hurtDef` (hit and knock
  cries in each family's B voice, measured levels), `DV_SFX`. `sound.js` registers them: `enemyDie` plays the kill groan
  (every Enemy death: campaign, online, kills by other players), `monHit` the cry, `deathAt` the Kraken. `hitreact.js` plays
  hit, or knock when the blow throws the foe back (`entities.js` passes heavy / staggering / strong-knock blows on a foe that is
  not heavy; a big hit's flinch counts too); per-foe gaps and the 'mon' group limit as before; `mon_hurt` only as fallback and
  for the Kraken's arms. Gone: `kill_blow` on the killing hit (its weapon impact stays, so a kill is not silent), its kithara
  string, `SFX.die`, `mon_voice` 'die'. Kampe / Echo (`boss.js`, `isle_foes.js`) and the Kraken and its arms (`ferry.js`) play
  their kill groan in place of `kill_blow`; `boss_roar` stays.
- **Why:** Roy 06.11: "B for all", "bosses / giants a bit stronger", "the kill about 10% stronger with a fadeaway", and the
  MapleStory model: every monster has a hit, a knocked-back hit and a kill sound, nothing generic over a death.
- **Verification:** `tests/deathvoice.mjs` (new, 62/62: kills and hits campaign + online + remote kill, no pluck, every sound
  rendered under the old death sound), `tests/hitreact.mjs` types/sound/time/online 31/31 (updated for the new cries),
  `tests/audio33b.mjs` basics/elaia 13/13, `tests/weapon_sounds.mjs` 38/38, `tests/playtest1.mjs` 46/46. Loudest kill (a boss)
  peak -13.2 dBFS vs the old death sound's -2.4.
## 2026-11-06 — Monster death groans, phase 1: options only (branch `deathsfx`, base 5bdbbe8)
- **Changed:** `js/deathvoice.js` (new, not imported by the game yet): 19 death-sound families (canines, big cats, boars, hoofed
  beasts, bears, small critters, birds, serpents, bugs/crabs, sea creatures, oozes, plants, fire, undead, spirits, humanoids,
  stone, giants, bosses), each with three soft groans A / B / C as pure `f(A, t, o)` on the audio.js engine (synthesized, no
  samples), sized by `o.k` / `o.w` (audiodata.js MONSTER_SIZES), a measured `vol` per candidate (`DV_TARGET`), and
  `deathFamilyOf` (+ `DV_OVERRIDE`) mapping audiodata.js `familyOf` onto them.
- **Why:** Roy 06.11: drop the string sound on every monster death (the kithara pluck in `audio.js SFX.kill_blow`, played from
  `entities.js Enemy.hit` and the bosses' `die`); give each monster a very soft groan of its own; he picks from the options.
- **Verification:** every candidate rendered offline through the game's audio.js (OfflineAudioContext, headless Chromium, raw
  master): peaks -18 to -31 dBFS (the string alone -13.8, today's full kill -2.4), loudest 50 ms RMS -28 to -39 (today -11),
  none clips. Audition page built outside the repo. Next: wire Roy's picks (sound.js enemyDie, kill_blow without the pluck).
## 2026-11-05 — No square of light round the artificer by Elaia's weaponsmith (branch `npclight`, base ff06cf4)
- **Changed:** `js/cast.js goldFlicker` flickers a flame part relative to the scale it was built at. The artificer's glowing
  ingot (`makeCrafter`, a `box()` part: unit geometry, its size in its scale) had its scale set outright to ~1 every frame, so
  a .1 m ingot became a ~1.6 m cube of unlit pale-gold light round her tongs. Cones and pivots (the other flames) were unaffected.
- **Why:** Roy 05.11 playtest: "an NPC next to the weapons NPC stands inside a square of light". The artificer (`crafter`) is in
  every town only online (`poi.js planFolk`), so it showed on the online dev start / test page that plays the prologue morning,
  not in a plain campaign save.
- **Verification:** `tests/playtest1.mjs` item 6: every flame on Elaia's people keeps its built size (campaign and online dev
  start), and what the artificer adds to a still frame is her own silhouette.
## 2026-11-05 — Controller pass 2: the whole game playable on a pad (branch `pad2`, base 552550d)
- **Changed:**
  - `js/gamepad.js`: two button layouts (Standard; Triggers: RT strike, A roll, B / LB skills, RB ultimate), stick deadzones with a
    rescaled edge and a sensitivity curve, invert Y, rumble on heavy blows (`rumble`, from `g.shake`), LB / RB = tabs and LT / RT =
    windows (console convention), D-pad wraps at a list's end, the focus comes back by itself when its button is disabled or
    redrawn, A on a text field opens the on-screen keyboard, the chat line opens it by itself, the world map pans with the right
    stick and zooms with LT / RT (a place chosen out of sight is centred), B in the sale window goes back to the wares.
  - `js/padosk.js` (new): on-screen keyboard (Hebrew / English / Spanish letters, Shift, Space, Delete, Done / Send) with quick chat
    messages; left to right in every language.
  - `js/aimassist.js` (new): aim assist for the controller and Keyboard only, never the mouse: a narrow cone (Low 12°, Standard 20°)
    around the right stick / walk / facing, a partial bend (50% / 70%), the foe handed on as the target only when the bent aim
    meets it; no foe outside the cone, to the side or behind. Used by `main.js aimPoint`, `skills.js castSkill`,
    `online/jobarms.js` (ranged blow), `online/jobt1.js` (spark); the aim mark shows the soft target (`mouseaim.js`). Client-side
    only: the server's rules are unchanged.
  - `js/prefs.js` + Settings > Controls > Controller (`main.js padSetHtml`): sensitivity, invert Y, vibration, button layout, aim
    assist (Off / Low / Standard, Standard default); he / en / es.
  - `js/padui.js`: Xbox pads were read as PlayStation ("Xbox Wireless Controller" matched "wireless controller"); keyboard keys drawn
    in hints (`<kbd>Enter</kbd>`, Esc, Space, the arrows) show the pad's own button while the pad is used (`swapKbd`); hint bars
    per window (map, keyboard). `ui.js`: the dialogue says "A to continue" (the pad's glyph). `sellwin.js`: selling the last piece
    no longer drops the focus. `controls.js` / `paddiagram.js`: the HUD labels and the controller picture follow the layout.
- **Why:** Roy 05.11: "it didn't work and it wasn't realistic to use it"; aim assist rule (assist, not an aimbot).
- **Verification:** `tests/pad2.mjs` (new: every flow by the pad alone, the assist cone, layouts, glyphs, mouse / keyboard after
  the pad), `tests/gamepad.mjs` (updated for LB / RB tabs, LT / RT windows).
## 2026-11-05 — Party dungeons 4 and 5: The Drowned Reliquary of Helike, The Starfall Abyss (branch `dungeon45`, base 9e1ba0e)
- **Changed:**
  - Dungeon 4 (levels 120-150, by Kastoria, boss Keteios) and dungeon 5 (150-200, by Chios, boss Ouranos Unmade, the endgame) built: their own lobby, NPC, realm, music, combat room, mechanic room (tide locks `Valves` / `Orrery`, both solo-safe), mini-boss (the Drowned Strategos / Asteria's Shade), boss gate, arena and reward room.
  - Bosses (`deepboss.js`, `keteios.js`, `ouranos.js`): 8 / 6 dangerous parts, 3 / 4 phases, enraged last phase with chained parts, soft enrage, breakable weak points (stagger + damage window or armour), arena-changing blows (flood, wave, undertow; falling plates, wells, beam), every blow telegraphed >= 0.8 s; a short look at the boss at its rise, each phase and its death (camera only, ~2 s).
  - HP (`tools/dungeon_calib.mjs`, a reference party of 6 and a weak party's 15-min ceiling): Keteios 1,334,563,500; Ouranos 2,284,871,700 (DESIGN.md §7.1). Loot tables in Roy's roller shape (existing items only).
  - Server: `20261127120000_dungeons_helike_starfall.sql` (their config rows with loot only, after 20261126120000; no function redefined); setup.sql regenerated.
  - Framework, small and backward compatible (merged onto dungeons 2-3's): `instance.js` (hook points `this.X = EXT[d.id]`, the boss's offset `d.bossOff`, the reward room's own name on the tracker), `lobby.js` (lobby / npc / lobbyTick hooks, before `LOOKS` / `NPC_RIGS`), `bosscore.js` (new DANGER kinds, `off` set, `wind2` lint), `texts.js` (room names, `MECH_TX.valves` / `orrery`), `tools/dungeon_calib.mjs` (new kinds, weak points, `weakCapS`); test fixes in dungeon 1's tests for every dungeon being built.
- **Why:** Roy 05.11, `party-dungeons-brief.md` §5-8; party cap 6 and loot shape (Roy's decisions via the coordinator).
- **Verification:** `tests/dungeons_deep.mjs` (node), `tests/dungeons_deep_flow.mjs` (browser, both dungeons solo), `tests/dungeons_deep_sql.mjs` (local Postgres); dungeon 1's three tests re-run (counts in the report).
## 2026-11-05 — Skills v2: buff stats in combat, buff looks settings, mobility cooldown (branch `sv2-set`; package U)
- **Changed (behind `?skillsv2=1`, off by default):**
  - `js/skillsv2/stats.js` (one line in `install.js`): maxhp, evade, lifesteal, tenacity, reflect, Momentum and Wrath from v2 buffs are real numbers. The engine is wrapped from outside on instances (Hero.stats, Player.damage / slowBy, skillCore.strike / dot, items.post); no core file changed.
  - `js/skillsv2/settings.js` (one line in `install.js`): buff looks quality for self / party / enemy (full, reduced, off). It is a box in Settings > Display through `ui.volumePanel`, kept in `g.flags.sv2q` and in the browser.
  - `js/skillsv2/runtime.js`: a mobility skill's cooldown is its own move (`moveTime`, Roy 05.11), not 6-12 s; its gate closes no longer than the move.
  - RUNTIME_API.md §5, §8, §9.
- **Why:** IMPLEMENTATION_PLAN.md row U, and RUNTIME_API.md "Stats the engine lacks". Roy 05.11: the mobility cooldown rule; mobility levels 40/60/110/170/240 confirmed.
- **Verification:** `tests/skillsv2_stats.mjs`, `tests/skillsv2_settings.mjs` (new), `tests/skillsv2_runtime.mjs` (new `mob` section), skillsv2_catalog, skillsv2_buffs, skills_cd.
## 2026-11-05 — Shop: selling fast, a notice on pieces not for her, drops checked (branch `shop-fast`, base 965ea31)
- **Changed:**
  - `js/sellwin.js`: no question while selling. One click on Sell sells one piece at once (Shift: the whole stack; a
    double click or Enter on a row: one). Rows never move while the window is open; a sold-out row stays, greyed, its
    button "Sold" and dead. A "+N" floats up, coin sound, the top line says what sold. The Epic / Legendary guard (r37's
    question) is now in place: the first click arms the button ("Confirm?"), the second sells; Escape lets it go.
  - `js/shops.js`: `sellItems(…, { soon })` sends the sale window's save (online: the same `save_character_world` +
    `report_progress` as every trade) once the clicks stop (1.2 s) and on close (`flushSales`). No SQL, no server change.
  - Online (`js/online/jobs.js` `fitNote`, `jobshops.js` decorate, `ui.js` openShop, `shops.js` buy): another job's weapon or
    off hand, or her own job's piece over her stats, shows a red line on the offer (he/en/es) and, when bought, a message
    over the shop. The purchase still goes through.
  - Drops: checked, no filter by job (`drops.js` / `catalog.js rollItem`); nothing changed.
- **Why:** Roy 05.11 (shop-fast brief).
- **Verification:** `tests/shop_fast.mjs` (new), `tests/shop_sell.mjs` (its sell part rewritten for the new behavior),
  `tests/shop_fixes.mjs`, `tests/inv_drop.mjs`, `tests/inv_use.mjs`, `tests/items_test.mjs`.
## 2026-11-05 — Party dungeons 2 and 3, cap 6, loot for everyone (branch `dungeon23`, base 9e1ba0e)
- **Changed:**
  - Dungeon 2, *The Kabeiroi Furnace* (40-60, by Pylos): forge theme, levers + fire jets, the Forge Warden, Akmon (9.6 m, 7 parts, 4 phases, lava channels in the overheat).
  - Dungeon 3, *The Vault of the Anemoi* (80-100, by Rhodos): open-sky storm theme, ordered pylons + gusts, the Gale Herald, Thyella (8.4 m, 8 parts, 5 phases, the rim falls, the eye with four lightning rods).
  - Framework (additive): `bossparts.js` PartsBoss (10 new part kinds), realm `THEMES` / lobby `LOOKS` / `NPC_RIGS` hooks, `Pylons` + `makeMech`, shockwave rings / drags / moving and lane patches in `instance.js`, per-dungeon `obj` / `dx` lines, `DG.hitMax` per report.
  - Roy 05.11: dungeon cap 6 (social party stays 8); HP = 6 x reference x 420 for dungeons 1-3 (Rootmaw 519000 -> 801500); a `loot` table per dungeon (ETC + potions guaranteed, a gear roll of the band, any class), rolled and validated on the server; shown in the reward window (he/en/es). Shape: DESIGN.md §4.1.
  - Server: `20261126120000_dungeons_kabeiroi_anemoi.sql` (config update, `dg_roll_loot`, `dungeon_claim` / `dungeon_ack` replaced); setup.sql regenerated.
- **Why:** WP2 + WP3 of `Documentation/dungeons/IMPLEMENTATION_PLAN.md`; Roy's three decisions of 05.11.
- **Verification:** dungeons23_rules 104/0, dungeons23_flow kabeiroi 37/0 and anemoi 40/0, dungeons23_sql 30/0 (local Postgres 16); dungeon 1: dungeons_rules 112/0, dungeons_sql 75/0, dungeons_flow 46/1 under heavy machine load (SLOW=6). The one failure was the after-5-runs count, which counted world NPCs ('quiet' interactables, crowd meshes) that streamed in near the lobby, not dungeon objects. The check now leaves those out (it passes on the logged numbers).
## 2026-11-05 — Roy's playtest fixes: dress, fresh-start weapon, Charge, FPS options (branch `playtest1`, base 965ea31)
- **Changed:**
  - The black battle dress bought in the morning is hers at once. It goes into the satchel and is worn in the body slot.
    (`main.js ownDresses` runs every frame now. The online dev start keeps that dress as its one outfit.)
    Before, it was only drawn on her, and came into the satchel up to 60 frames later, unworn.
  - A new journey's V owns no weapon (`rpg.js Hero.bare`, from `main.js startGame`; also the online dev start's
    prologue). The hand slot and the satchel are empty, and she cannot fight until the morning's sword, her first weapon.
    `Hero.arm()` gives the spear if a town has no weaponsmith. Dev starts in a later chapter keep the spear.
  - Charge is learnt and on the bar from the start (`skillrules.js`: "the CHARGE you get at the start"). The morning's
    list is now sword, shield and dress (340 drachmas). The temple is off the list.
  - Settings > Display: the FPS limit is "Unlimited" or a number the player sets (30-360, slider + number field;
    `js/fpsopts.js`, `prefs.js` fpsCap / fpsCustom). A note says when V-Sync holds the rate.
- **Why:** Roy's playtest 05.11 (a fresh campaign).
- **Docs vs Roy:** DESIGN.md still names a starter weapon (`village_blade`). Roy's word wins: no weapon at the start.
- **Verification:** `tests/playtest1.mjs` (new; all five), `skills_cd` 26/0, shop / inventory / start-isle / perf tests (see the commit).

## 2026-11-05 — Party dungeons: framework + dungeon 1 (branch `dungeons`, base fbd0d53)
- **Changed:** BETA ONLINE party dungeons (`js/online/dungeons/`, off with `?nodungeons`, never in the campaign).
  - Five dungeons in the table. Dungeon 1, *The Rootbound Delve* (levels 20-30), is built end to end:
    - the lobby by Stymphalos: NPC Deiokos, his window, a gathering circle, a map mark;
    - party entry rules on the server, naming the member who blocks it;
    - an instanced realm with its own realtime zone, and a route of 7 rooms: waves, a solo-safe twin winch, a mini-boss, a ready check, the arena, the cache;
    - the boss Rootmaw: 5 parts, 3 phases, every blow telegraphed >= 0.8 s, an emergence, a stagger, a stuck/exposed core, an enrage, a death;
    - an HP bar with a phase strip; personal loot once per member; cleanup.
  - Server: `20261124120000_party_dungeons.sql`. It adds instance, member, reward and log tables and the `dungeon_*` RPCs. Boss HP is the server's tally of capped damage reports, and completion and reward are idempotent. A RESTRICTIVE realtime policy limits `zone:r.dg-*` to the roster.
  - `main.js`: install + update hooks; on rise, a realm with `keepFoes` keeps its monsters.
  - Calibration tool `tools/dungeon_calib.mjs`: Rootmaw HP 519000 = 4 x 308.9 x 420.
- **Why:** Roy 05.11, `party-dungeons-brief.md`.
- **Verification:**
  - `tests/dungeons_rules.mjs` 107/0 (node);
  - `tests/dungeons_flow.mjs` 47/0 (browser: solo run, phases, server hold, reward once, wipe, 5 runs without leaks, switch, campaign);
  - `tests/dungeons_sql.mjs` 74/0 (local Postgres).
  - Docs: `Documentation/dungeons/` (AUDIT, DESIGN, IMPLEMENTATION_PLAN).

## 2026-11-05 — Skills v2: the skill tree and its points (branch `sv2-tree`, base f26c431; packages T + S)
- **Changed (behind `?skillsv2=1`, off by default):**
  - `js/skillsv2/tree.js`: nodes from the catalog, points per TREE.md 3 (earned by level inside the tier, veteran
    points on the next advancement), learn rules, respec (free once per advancement, then 200 + 10/level drachmas),
    the wizard's major path (oath / pick; a changed oath gives her points back), carry-over of the old kit, the server's
    word (`adopt`), the gate (`validateTree`: no dead ends). `PRICE_MODE = 'points'` is Roy's one switch (TREE.md 5).
  - `js/skillsv2/treeview.js` (one line in `install.js`): the K window shows the five tiers as tabs (the wizard's in a
    Damage and a Support group, the move and ultimate shared in both), rows by prerequisite depth, connectors, category
    colours, costs, locks with their reason, a preview (jobtour.js reel), Learn / Reset / major path in the window.
  - `server/supabase/migrations/20261125120000_skills_v2_points.sql` (+ setup.sql): cost table generated from the
    catalog, `learn_v2_skill`, `respec_v2_skills`, `v2_tree_state`, backfill from `job_skill_learnt`. NOT applied.
- **Why:** skills-redesign brief 9; Documentation/skills-v2/TREE.md, IMPLEMENTATION_PLAN.md rows T and S.
- **Client before the migration:** learns stay on the device (world save `flags.sv2t`), queued, sent once the RPC exists.
- **Verification:** `tests/skillsv2_tree.mjs` (new), `tests/skillsv2_sql.mjs` (new, local Postgres), skillsv2_catalog,
  skillsv2_buffs, online_skilltree.

## 2026-11-05 — Soft particles, no flying cubes (branch `soft-fx`, base eef0dd3)
- **Changed:** every spark, chip, ember, mote and dust puff is a small soft round dot instead of a pixel-shaded cube:
  - `js/softfx.js`: one shared radial-gradient texture, `softSprite` / `softDot` helpers.
  - `entities.js` Particles + `fxbatch.js`: still one instanced mesh and one draw call, now camera-facing quads
    (4 vertices instead of 24) with one ShaderMaterial. Counts x0.6, life x0.85, colour tinted (no violet-grey
    shade), smooth fade. `?nofxinst` uses sprites.
  - The skill kit's `debris`, `trail`, `core`, seg10 `cube()`, seg01 `SK.box` motes, seg05/06 bead tethers,
    Nyx's dome stars, the blizzard flakes and the level-up motes (`fx.js`) follow.
  - The bow/weapon charge throws fewer motes and its rings are fainter.
  - Shaped boxes (beams, bars, props) are unchanged.
- **Why:** Roy 05.11 on `bow-preview.png`: "all the squares around the character ... take this out, make it into
  something much more subtle", game-wide.
- **Verification:** new `tests/soft_fx.mjs`; bow_draw, remote_vfx, attack_looks, hitfx, hitreact re-run.
  Preview: `fx-preview.png`.

## 2026-11-05 — Starting island (branch `start-island`, base 257f21a)
- **Changed:** online, new characters start on Prote, a hidden island in the north-east sea (`js/startisle.js`,
  `js/online/startisle/`). It has:
  - the old start village (same plan, statue, Kleon's tutorial);
  - Skala, a harbour hamlet;
  - the Circle of the five masters, each with a live demo using the game's own rig, animations and skill effects;
  - monsters of levels 1–6 only;
  - 7 quests (he/en/es) from level 1 to the level-9 letter for Chiron near Elaia;
  - a one-way boat to Elaia's quay with a fade.
  - The guide (`guide.js`) explains every step through `ui.tip`, gives advice toasts by her level, and puts the
    townsfolk's `!` / `?` head marks over the island's people.
  - Quest helper (whole game): only the current step can be followed; the giver only on the way back (`quests.js` `atGiver`).
  - The mainland's level curve stays anchored at the old start by Elaia.
  - SQL: `20261123120000_starting_island.sql` (Roy applies it; the boat works before it).
  - Rollback: `START_ISLE_ON` / `?oldstart=1`.
- **Why:** Roy's `starting-island-brief.md` and his 05.11 follow-up (very guided, marked quest monsters, the boat
  explained, the quest-helper rule).
- **Verification:** SwiftShader, local only.
  - New tests:
    - startisle_flow 45/0
    - startisle_spawns 9/0
    - startisle_existing 12/0
    - startisle_sql 16/0 (local Postgres)
    - startisle_guide 16/0
    - quest_helper_steps 13/0
  - Regressions passing:
    - chunk_worker 45/0, mob_marks 25/0, statue 22/0, minimap_north 10/0, potions 75/0
    - quest_exp 45/0, quest_parallel 26/0, quest_ui 67/0
    - start_fixes 15/0 (now with `?oldstart=1`), map_marks 24/0 (giver button only on the way back)
    - v31_world 14/14, jobs_tour 29/0
  - online_tutorial 31/1: now runs on the island. The one failure is the mouse-aim check, which base 257f21a also fails
    at this load (30/2).
  - Pre-existing failure, same on base 257f21a: online_bestiary 40/1 (two pages at the stream edge).
  - Load timeouts (the machine was at load ~40): npc_overlap ran out of time with 79 places checked, 0 overlaps.
    online_mobs 61/2: the `spots` ring check passes after the level-anchor fix, and rings 0–3 match base. The `scale`
    check failed while running at fps 0.4; it was not compared against base.
  - Not verified: real multi-client play against the live server, and a real GPU browser.

## 2026-11-05 — Skill rules: one skill under 10, no attack cooldowns (branch `skills-cd`, base 04db653)
- **Changed:** new `js/skillrules.js` (classes, rules); weapons.js / skillcat.js raise every pre-10 skill but Charge to 10
  (owned ones locked until then); attack skills cooldown 0 and damage x0.8, moves cooldown 0, buffs/heals/summons/ultimates
  unchanged; one shared gate of one basic blow per cast (scales with attack speed) plus a skill's own animation; skill blows
  give no mana back; online: Piercing Arrow -> Ricochet Arrow, no shared (non-job) skills (locked 'general', not sold).
- **Why:** Roy 05.11 (four requests and two clarifications). PROGRESSION.md "Skill rules".
- **Verification:** `tests/skills_cd.mjs` (new) and the related job / tree / quest tests against master (see the commit).

## 2026-11-05 — Performance and online pass (branch `perf-online`, base 257f21a)
- **Changed:** `rigbatch.js` sync check skips the transform test for bones and live parts (per-node kind array;
  `?norbfast` = old check) and spends at most 3 ms a frame on first merges (`?rbnobudget` = no budget).
  `online/realtime.js`: own position sent at 1/s instead of 5/s when every other player in the nearby zones is known
  to be more than 300 m away (`?rtnofar` = off); presence signatures verified once per (signature, text, key), not
  on every presence sync. New `tests/online_rate.mjs`, new `tools/rpcbench.mjs` (server call cost, local Postgres).
- **Why:** client's `perf-online-brief.md`: frame pacing in fights, spawn hitches, realtime message rates.
- **Verification:** SwiftShader, CPU ms only, load 30-45. In-page A/B, 120 mobs: rigbatch sync 5.0→3.8 ms (-24%).
  30 monsters spawned in view: worst frame 330-590→49-142 ms (merges spread over ~25 frames). Far player: 4.37→1.00
  msg/s; presence verifies per sync with 30 players: 30→1. `online_rate` 6/6 (master: far rate and verify count
  fail). Pass: freeze, see_through, seraph_draws, hitreact, mob_marks,
  map_marks (24/0 on rerun; 23/1 under load, the fixed-wait flake), mouse_aim, perfhud, online_looks, online_mobs_r36,
  remote_vfx, npc_overlap, online_rate. online_sync 27/2 (master 25/4; the same "B sees A skill" and spot d cases
  fail on both). online_authority branch 38/3, 35/6 vs master 40/1, 39/2, 38/3 at the same load: sections a/b/c fail
  on both (K4). No SQL change.

## 2026-11-04 — GPU/CPU pass (branch `gpu-pass`, base 350f126)
- **Changed:** `seethru.js` no longer raycasts the far land or anything with a world radius ≥1000, and its candidate
  rebuild walks the scene without a closure (skips inside rigs). New `fxbatch.js`: particles drawn as one instanced
  mesh (`?nofxinst` = old path). New `shadowmerge.js`: still (frozen) casters of a town/site merged per 48 m cell
  for the shadow pass only (`?noshadowmerge` = off).
- **Why:** client's `gpu-brief.md`. Audit: see-through raycasts against the 80k-triangle far land were 54–66% of the
  busy main thread; particles cost one draw each; static props cost one shadow draw each.
- **Verification:** A/B interleaved on SwiftShader (CPU ms only): loop median quiet 251→17, town 143→49, 120 mobs
  230→53–106, particles 104→44 ms; fx scene draws 701→~275; Elaia shadow merge 303→262 draws. Frame pixel checks
  identical (Elaia: 1 pixel of 518k). Tests freeze, see_through, seraph_draws, mob_marks, mouse_aim, hitfx,
  hitreact, perfhud, online_looks, online_mobs_r36, remote_vfx pass; map_marks 23/1 is a fixed-wait timing flake
  under load (passes with longer waits). GPU ms not measured: needs the client's F3.

## 2026-11-04 — Studio setup: project documentation (branch `studio`, base 777e434)
- **Added:** root `CLAUDE.md`; `Documentation/` PROJECT_OVERVIEW, ARCHITECTURE, ROADMAP, BACKLOG, DECISIONS,
  KNOWN_ISSUES, RELEASE_NOTES, CHANGE_LEDGER, CONTINUATION_HANDOFF.
- **Why:** client's Studio Charter §3.1, §4.2, §8, §20.6 (small always-loaded context, evidence-based system map,
  one source of truth, continuation handoff).
- **Not changed:** no game, server, launcher or test code. Existing docs (`ENGINE.md`, `DESIGN.md`, `PROGRESSION.md`,
  `server/README.md`, `docs/*.md`, `hercules/README.md`) kept and linked. `.claude/` and
  `Documentation/AI_SKILLS_CATALOG.md` are owned by other setup agents.
- **Verification:** docs only; facts checked against the repository and the v37 handoff (`START-HERE.md`). No tests run.
- 2026-11-04 — NPC overlap fix (branch npc-overlap): shopkeepers, temple keepers, crowd figures and wandering townsfolk keep apart; Chiron/Guild Master/Banker reserve separate square spots online; click/[E] picks the person under the cursor. Test: `tests/npc_overlap.mjs` (0 overlaps in 37 campaign + 42 online places).
