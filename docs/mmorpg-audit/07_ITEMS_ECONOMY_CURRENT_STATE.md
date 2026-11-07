# 07 Items, Loot, Inventory & Economy: CURRENT STATE

READ-ONLY audit, master a14f652. Live DB read by SELECT. Status tags: EXISTS / PARTIAL / PLANNED / UNKNOWN.

## 1. Item model
* Items are NOT instances. Stackables are counts in `world.hero.items{id: n}`; weapons/gear are string ids in `hero.weapons`, `hero.gearOwned` with duplicates as `hero.spare{id: n}`; the id encodes stats (`name@37`, `f~base~37~g~salt` forged/graded pieces; level read by `private.ac_item_level`). Bag: 96 slots x 9,999 (`js/satchel.js BAG`; server `stack_max` 959,904). There is no item-instance id, owner history or monotonic ownership record. Status: PARTIAL (by design a count/string model).
* Server knows the game's item list only as a mirror table `private.ac_items` (~647 rows live by planner estimate; built from the booted game's ITEMS, checked by `tests/anticheat.mjs "lists"`) plus kinds (quest, key, craft, trophy, ...). Unknown ids are flagged `item_unknown` (medium, alert only), never rejected.
* Slots/weapon classes/sets/rarity live in client data (`js/weapons.js`, `js/catalog.js`, `js/drops.js`); wear rules are client (`rpg.js canWield/canWear`) plus server `equip_level` check (item level in id > character level + 5, confirmed 60 s later). Class/stat gates: client only. Status: PARTIAL.

## 2. Authority table (who decides)
| Thing | Online authority | Evidence |
|---|---|---|
| Monster drops (weapons, gear, potions, materials) | CLIENT of the killer. Rolled on the killer's page (`js/drops.js`, `js/online/netloot.js`: "made only by one page, the killer's"), shared to others as ground loot, pickup claims arbitrated between pages ("the earlier claim wins on every page") | netloot.js header |
| Chests/quest rewards/crafting/forge | CLIENT | `js/quests.js`, `js/online/craft/*` (no SQL function exists) |
| Shop prices, buy, sell | CLIENT (`js/shops.js` sellItems/coinIncome; price formulas `drachmaPrice` in drops.js); the purse change reaches the server only as a `report_progress` drachma delta | shops.js:379-415 |
| EXP | CLIENT-reported, server token bucket | `report_progress` setup.sql:9660 |
| Drachma purse | CLIENT-reported delta, server token bucket (`private.drachma_rate/cap`); server-side debits are exact (skills, job switch, guild fee, trade) | setup.sql:2495 flow, 9660 |
| Dungeon rewards | SERVER rolls (`dg_roll_loot`, `dungeon_claim`), client applies | doc 02 P-07 |
| Companion/AFK loot | SERVER (`companion_task_finish` settles by time, ledger, idempotency key) | live function bodies |
| Trade | SERVER transaction; contents validated against the SAVED world | `trade_confirm` |
| Bank | SERVER transaction; contents validated against the SAVED world | `bank_deposit/withdraw` |
| Skill lessons, job switches, refunds | SERVER price and gate | `learn_job_skill`, `job_advance`, `job_refund`, `learn_v2_skill` |
| Admin grants / GM items | SERVER (`admin_grant_record`, role-gated), stripped from non-staff saves (`staff_strip`) | setup.sql:6803, `save_character_world` |

## 3. Faucets and sinks
Faucets (drachma): monster/chest/quest drops and shop sales (client, x1.5 online multiplier `ONLINE_COIN_MUL` in js/shops.js, migration 20261031120000_online_coin_x15.sql), dungeon reward (`reward.drachma` x 0.9..1.1), Companion coins -> vault -> `bank_take_drachma` (cap 1e9 vault), `job_refund`. Faucets (items): drops (online weapon/gear chance multiplied by `DROPS.online.items` = 1/15, js/drops.js:46; base per kill 2.5% weapon, 1% gear, so online 0.167% weapon, 0.067% gear per regular kill, elite 20%/5% base), boss tables (story epic .55/legendary .12, giant .22/.075, knight .30/.11, boss .20/.06 before the 1/15 online factor), dungeon loot, quests, Companion. No daily-login reward system was found (grep). Sinks: shop purchases (client), skill lessons (`private.job_skill_price`, 119 priced rows), job switch/advance fees, guild founding fee 500 (`social` config), EXP potion, repair: none found, bank has no fee. Trade is free.

## 4. Trade, bank, marketplace
* Player trade EXISTS (`js/online/trade.js` 584 lines, server `trade_confirm/withdraw/cancel/state`, 20261105120000_trade.sql): two-sided signed offers, both confirm, atomic. Untradeable list `private.trade_untradeable()` (quest items, keys, dresses). No range/online/zone check on the server (only that both characters exist), so safety rests on both signed confirms.
* Shared bank EXISTS: 10 slots shared by the account, stack cap 9,999 ('i') / 999 (weapons, gear), plus a 1e9 coin vault the Companion fills. Companion deposits, game withdraws.
* Marketplace / auction house / mail: PLANNED/absent (no table, no function). Must not be added without approval.

## 5. Live baseline (counts only)
characters 5; drachma min 1,037 / max 17,511; bank slots used 0; coin vault rows 0; trades 0 (never used live); dungeon rewards 0; anticheat item flags 0 (only 1 `pos_jump`/low flag exists); `private.ac_items` ~647 (estimate); `companion.items` ~51 (estimate from catalog stats). Theoretical ceilings of the drachma/EXP buckets are in FINDINGS I-01.
