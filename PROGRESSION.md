# Round 28: progression 1-100 (Roy's brief, translated)
1. Go over EVERY weapon and EVERY piece of clothing/gear. Distribute them sensibly across levels 1..100 (min level); strengthen and improve them by that logic. Even when the hero is at the right level, an item's detail shows its minimum level (shown prominently in every item description/tooltip, red when above the hero).
2. Every weapon and every gear piece exists in 3 grades obtainable from quests or dropping from a boss/monster: NORMAL, EPIC, LEGENDARY. From item level 10 up, EPIC and LEGENDARY drop ONLY from bosses and quests (never from regular monsters/chests/shops).
3. Items must be MORE powerful than now; the gaps between levels/grades are not big enough.
4. Strengthen monsters of those levels accordingly; check the story bosses are neither too weak nor too strong.
5. From chapter 6 on (chapter 6 does not exist yet), the story can no longer be advanced without grinding + quests: not by a forced gate, but because the monsters are simply too strong. Build the level table so that this holds.
6. Hovering a skill in the skill bar shows an explanation (nice transparent tooltip).
7. An NPC in every town through which items can be combined: 3 units of the same ITEM combine into 1 unit of the same ITEM one grade higher.
8. High-grade items are very hard to get: someone playing half an hour a day should get about ONE legendary item in 4 days, i.e. roughly 1 legendary per 2 hours of play (by probability). Epic roughly one per 40 minutes.

## Shared contract (js/progress.js, already on master)
- MAX_LEVEL 100; LVL_GROWTH 1.07; GRADES normal/epic/legendary (mul = weapon damage multiplier, stats = gear bonus multiplier, specials = how many special effects/affixes it gets beyond none); `weaponDmgRef(L)` = normal grade speed-1 one-hander of item level L; `monsterHpMul(L)`; `CHAPTER_LEVEL[stage]`.
- Item id grammar: normal = the base id; epic = `base^e`; legendary = `base^l`. Forged weapons keep `f~base~level~grade~salt` with grade 0|1|2 (old saves: quality 0-2 -> 0, 3-4 -> 1, 5 -> 2; level clamp raised to 1..100).
- weapons.js exports (owned by the ITEMS agent): `itemOf(id)` (weapon or gear def, builds and registers a graded variant lazily), `gradeOf(id)` 0|1|2, `baseOf(id)`, `withGrade(id, g)`, `itemLevel(def)`.
- 'rare' rarity disappears: it folds into normal (common).
- Weapon dmg = weaponDmgRef(itemLevel) x style factor (keep today's relative dps by style) x grade mul. Gear bonuses scale with item level x grade stats mul.
- A hero can own several copies of the same item: extra copies are counted in `hero.spare[id]` (count map, saved) while the first copy lives where it does today (hero.weapons / hero.gearOwned). (FUSION agent owns this.)
## Ownership of files (no two agents edit the same function)
- ITEMS agent: weapons.js, the item parts of rpg.js (canWield, weaponEdge), skill constants only if needed.
- PACING agent: rpg.js scaleMonster/DANGER/regionLevel/monsterLevel/statsFor/expFor/MAX_LEVEL, entities.js Enemy scaling, spawner.js, boss.js/isle_foes.js/giants.js/knights.js levels and hp, story.js/flow.js/isle.js/levels.js fight and boss levels, balance sim script.
- DROPS agent (after items): rpg.js lootFor, main.js rareDrop/boss drops, quests.js rewards, shops.js stock/prices, encounters/interiors/roamers/vistas drops.
- FUSION agent (after items): hero.spare, the fusion NPC (poi.js, cast.js, shops.js, ui.js panel), item detail min-level in ui.js item descriptions/inventory.
- TOOLTIP agent: ui.js skill bar hover tooltip.
