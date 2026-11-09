# Weapon audit (Roy 09.11): why all weapons looked the same, and the rogue rule

Branch `weap49`, from master `dcbac8b`. Written before the redesign; the "after" numbers are from the finished code.

## 1. How a weapon is defined and drawn (before)

| Layer | File | What it does |
| --- | --- | --- |
| Catalog | `js/catalog.js` | An item id is `base@level^e` or `^l` (grade). `BASES` holds 'set' bases (a full set of gear with a weapon) and 'standalone' bases (named weapons), each with a level window `[lvl, max]`. `parseId`, `makeId`, `basesAt(lvl)`. Online job weapons are added by `addJobCatalog()` (`js/online/jobarms.js`). |
| Models | `js/weapons.js` | `makeWeapon(id)` -> `forgedWeapon(id)`; `BUILD[w.base]` is ONE hand-written builder per base. Grade (`^e`, `^l`) only adds a glow tree and outline. Level does nothing. |
| Kits | `js/gearkit.js`, `js/gear_*.js`, `js/models.js` | Shared parts (gem, glow, motes, pixel dressing `PXFAM/PXACC`). `models.js` attaches the weapon to the hand rig (`equipWeapon`). |
| Icon | `js/ui.js` + `iconFor` in `weapons.js` | The icon renders the same model to a canvas, cached by id. The `@level` was stripped from the cache key, so every level of a base shared one icon. |
| Hand | `Player.equip(id)` -> `equipWeapon(rig, makeWeapon(id))`; remote players via `js/online/avatars.js`, `heroes.js` | Same funnel. |
| Loot | `g.dropLoot(id)` | `makeWeapon(id).right`, same funnel. |
| Tooltip | `itemTipHtml(e, all)` in `ui.js` | One flat card: small icon, name, a few stat lines. The shop hover card (`shopTipEntry` -> `itemTipShow`) uses the same function. |

## 2. Why they looked the same (numbers)

A base is one hand-made model. The same model is used for its whole level window and for all three grades (normal, epic, legendary), so the number of different looks equals the number of bases.

| Type | Bases (models) | Items (base x level x 3 grades) | Distinct looks before | Distinct looks after |
| --- | --- | --- | --- | --- |
| One-handed sword | 21 | 1794 | 21 | 594 |
| One-handed axe | 20 | 1746 | 20 | 580 |
| Two-handed sword | 21 | 1734 | 21 | 567 |
| Two-handed axe | 20 | 1959 | 20 | 651 |
| Spear | 21 | 2397 | 21 | 794 |
| Dual swords | 18 | 1551 | 18 | 513 |
| Dual axes | 17 | 1476 | 17 | 489 |
| Bow | 14 | 921 | 14 | 305 |
| Greatbow | 3 | 798 | 3 | 266 |
| Dagger | 10 | 873 | 10 | 290 |
| Rogue pair | 4 | 651 | 4 | 215 |
| Wand | 9 | 921 | 9 | 305 |
| Staff | 9 | 921 | 9 | 306 |

"After" counts distinct silhouette signatures (`type|style|guard|pommel|ornament|haft|length`); the grade changes only the finish (gem, glow strip, motes), so a normal, epic and legendary copy of one id share a silhouette. Of the 21 sword bases most were the same straight blade with a different crossguard colour, which is what Roy saw. In the game, a player at level 100 can come across about 10 sword styles at once, and the same base at level 20 and 90 is a different weapon.

Second cause: the card only listed stats, so nothing said what makes weapon A different from weapon B.

## 3. The rogue rule in plain words

The rogue's dagger is a one-handed weapon. The free hand can optionally hold a CHARM (for example the Knucklebone Charm). The charm is not a weapon; it only adds a small bonus (luck). It needs a dagger, but the dagger does not need it: the dagger works alone. So nobody has to buy two things to use a dagger. The Twin Keres style "pair" (rogPair) is ONE item that fills both hands, so there is also nothing else to buy there.

Why it confused Roy: the old card did not say any of this, and the charm sits in the weapons tab next to the daggers, so it reads like a required second weapon.

What was changed: the rule is kept (no stats, prices or ids changed). The card of a dagger now says the off-hand is an optional charm and that the dagger works without it; the charm says it is optional, is not a weapon, and only works next to a dagger; the pair says it fills both hands. The charm's type line reads "Off-hand (optional) · Charm". All in he/en/es. Because the second item is not required, no "Buy the pair" button was added (it would sell a pair that is not needed and imply an obligation).

## 4. Findings left alone

- Shields, charms, arrows and foci keep their old look (not part of the request).
- Named standalone items at their own start level, Chaos signature weapons, story heirlooms and forged `f~` ids keep their authored models.
