# Weapon stats as plain numbers: audit and result (Roy 09.11)

Branch `stats50`, from master `babea91`. Roy: "For ALL the weapons give them STATS that are comfortable to read, NOT percentages. Only plain ordinary numbers that rise the higher the weapon's level is. Pay attention to the BOW: its power is low (attacking with it without arrows should be really weak) but with arrows it is a combined power and comes out high, like the other jobs."

## 1. How it worked before

### Generation (`js/catalog.js`)
`itemStats(def, lvl, rarity)` is the one function every number comes from (cards, the hero, drops):
- **power** = `weaponDmgRef(lvl)` (progress.js: 11 x lvlGrowth, 7% a level to 100, 1.5% after) x `blowOf(category)` (the blow sized from the category's cadence so damage a second is equal across weapon kinds) x the base's `quality` x tilt x rarity (`RARITY_MULT.power`: epic 1.35, legendary 1.90). The damage of one blow of weight 1.
- **atkSpeed** = category `as` (.04 axe2 ... .10 dual swords) x `1 + .0005 (lvl-1)` x tilt x rarity (1.15 / 1.45). A FRACTION added to the attack rate.
- **crit** = category `cr` (.04-.08) x `1 + .001 (lvl-1)` x tilt x rarity (1.10 / 1.35). A FRACTION of chance (the game's base crit `CRIT_BASE` is added on top at play time).
- **reach** = the category's metres, **tempo** = swings a second relative to a sword.
- `register()` turns that into the weapon the game plays: `dmg = power`, `speed = tempo x (1 + atkSpeed)`, `crit = CRIT_BASE + crit`.

### Display (`js/ui.js`)
- `itemTipHtml` (the one card of the satchel, the shops' hover and the sale list) printed the catalog's fractions through `fmtStat`, whose `pctLike` turned them into percentages: Power `242` (already plain), **Attack Speed `+9.4%`**, **Critical Chance `5.7%`**, Range `2.3 m` (plain). Comparison arrows were differences of the same fractions (`▲2%`, `▲0.5%`).
- The satchel drawer's numbers under the figure: Power (plain), Defense `%`, **Crit `%`**, HP.
- The stats window (`js/online/statswin.js`, O): **Attack speed `+x%`**, **Critical chance `x%`**, Power `x%` (the hero's STR/INT multiplier, not a weapon number), Guard `%`, Evasion `%`; each stat's "what a point gives" line printed crit and attack speed as `%`.
- The set line and the loadout comparison printed crit as `%`.

### How total damage is computed
One basic blow = `W.dmg` (weapon, from `Hero.W`) x `hero.stats.power` (level, STR/DEX/INT/LUK by job, gear, set) x the combo move's weight x (crit: x the crit multiplier) x a .92-1.08 roll x `g.statDamage` (online) x `weaponEdge` (a weapon far below the monster's level dulls). Skills use `skillBase(W)` = `W.skill` (the sword-equal blow of the weapon) x her power. Attack speed and crit enter through `W.speed` and `W.crit` + `hero.stats`.

### The bow and the arrows (before)
- `js/online/jobarms.js`: bow / greatbow have `dps: 1.0` like a sword, `tempo` .9 / .6, ranged. The arrows are an **off-hand piece of the shield slot** (`CATS.arrows`, `power: .5`): an armour-like piece whose only stat is `bonus.power = ARMOR_POWER(lvl) x .5` (a small fraction added to her power multiplier, +1.6% at level 1 up to +18% at level 300), shown on its card as `Power +x%`. The named arrows add effects only (`ARROW_FX`: crit x1.1, +range, poison, burn, pierce).
- With arrows on, `Hero.W` is the bow with `ranged: true`: each shot lands as `W.dmg x power`. The bow's blow is about 1.16 x a sword's per blow (its cadence is 3 shots in about 2.1 s) and the greatbow's about 1.9 x: equal damage a second by design.
- **With NO arrows (spec 6.2a) the bow held `style 'bowmelee'`, reach 2.2, and `o.dmg = w.dmg x styleRate(bow) / styleRate(blade)`: the bow's damage a second in a sword's cadence.** That is the SAME damage a second as a sword. A bow with no arrows was NOT weak. (Its skills were already locked: `skillLock 'arrows'`.)
- Server: nothing in `server/supabase` (migrations, `setup.sql`, tests) pins bow damage, weapon damage or ammo. Damage is client-side; the server validates EXP, items, coins. No SQL change.

## 2. What changed

### Plain numbers (`js/weaponstats.js`, new, no imports)
The real mechanics are untouched; only what the cards show is mapped:

| Stat | Shown as | Formula | Rises with |
| --- | --- | --- | --- |
| **Attack** | `Attack 242` | the blow, rounded (`attackNum`) | level (7%/level to 100), rarity (x1.35, x1.90) |
| **Speed** | `Speed 84` | `round(1000 x atkSpeed fraction x ratingK(level))` | level, rarity (x1.15, x1.45) |
| **Crit** | `Crit rating 57` | `round(1000 x crit fraction x ratingK(level))` | level, rarity (x1.10, x1.35) |
| **Range** | `2.3 m` | unchanged | (a property of the kind) |

`ratingK(level) = 1 + .05 (level - 1)`. The step of .05 a level is chosen so that even the weakest weapon (an axe, Speed fraction .04) gains at least one whole point every level: the number rises at EVERY level and every rarity, not only between the table's rows. Armour that carries speed or crit (boots, wings, helmets, capes) shows the same ratings, so a comparison is always number against number. The card ends with a legend line: "Plain numbers, not percentages: higher is always better. Crit rating: higher is better." (he / en / es.)

Shown where they were percentages: the item card (satchel, shops, sale list, other players' Info and trades), the comparison arrows (`▲12` instead of `▲2%`), the satchel's numbers under the figure (Attack, Defense, **Speed, Crit rating**, HP; a bow with no arrows worn shows its weak Attack), the stats window's Speed and Crit lines and each stat's "per point" line, the loadout comparison's crit row, a set's stat line.

### The bow (`weaponstats.js` BOW_OWN, `catalog.js` bowRatio, `jobarms.js` Hero.W)
- A bow alone is now **15% of its combined blow** (`BOW_OWN = .15`): the no-arrow club blow is `bowAloneDmg(w.dmg, ratio)`. With arrows the bow's blow is exactly what it was, so the archer's total with arrows is unchanged and equals the other jobs'.
- The card of a bow shows **Attack (bow alone)** (its small real number) and **With arrows: combined Attack** (the real blow with arrows on), then "Arrows required for full power: without arrows only the bow itself strikes (a weak close blow, no bow skills)" and which arrows it counts (the worn ones; else the best in the satchel; else "plain bronze arrows will do").
- The card of an arrow shows **Attack (adds to the bow)**: with a bow worn, exactly `combined - alone` of that bow, so `bow alone + arrows = combined`; with no bow worn, the same difference for a bow of the arrow's own level, which rises with the arrow's tier (below). Arrows' effect lines are unchanged.

## 3. The level table (normal rarity; `tests/weapon_stats.mjs` prints it from the live catalog)
`Attack / Speed / Crit`, the first base of the type found at that level (bases differ a little in quality, so a table row is a sample; the ordering across levels holds for every type):

| Type | L1 | L10 | L30 | L60 | L100 | L200 | L300 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1H sword | 16/84/50 | 29/122/73 | 112/199/126 | 850/325/209 | 12733/500/327 | 56433/964/657 | 280130/1467/1035 |
| 1H axe | | 30/73/59 | 116/124/101 | 884/203/167 | 13242/312/262 | 58691/602/526 | 291335/917/829 |
| 2H sword | | 27/87/73 | 106/149/126 | 804/244/209 | 12032/375/327 | 53326/723/657 | 264703/1101/1035 |
| 2H axe | | | 109/99/101 | 833/163/167 | 12469/250/262 | 55265/482/526 | 274329/734/829 |
| Spear | | | 131/174/151 | 993/285/251 | 14873/437/392 | 65916/843/787 | 327200/1284/1243 |
| Dual swords | | | | 770/407/335 | 11531/625/523 | 51107/1205/1050 | 253689/1834/1657 |
| Dual axes | | | | 774/285/251 | 11585/437/392 | 51347/843/787 | 254881/1284/1243 |
| Dagger | | 33/131/102 | 137/224/176 | 967/366/293 | 14472/562/458 | 64142/1084/919 | 284281/1651/1450 |
| Paired blades | | | | 770/407/352 | 11531/625/523 | 51107/1205/1050 | 226508/1834/1657 |
| Wand | | 15/87/73 | 58/149/126 | 445/244/209 | 6659/375/327 | 29511/723/657 | 130796/1101/1035 |
| Staff | | 16/73/73 | 67/124/126 | 473/203/209 | 7081/312/327 | 31383/602/657 | 139090/917/1035 |

(A wand's and a staff's basic blow is light on purpose, spec 6.1: their SKILLS ride the full sword-equal blow. Not touched.)

### Bow vs arrows vs sword (normal, same level)
| Level | Sword | Dagger | Bow alone | Bow + arrows | Bow+arrows / sword | Greatbow alone / + arrows |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | 29 | 33 | 3 | 34 | 1.17 | n/a (from L35) |
| 30 | 112 | 137 | 14 | 140 | 1.25 | n/a |
| 60 | 850 | 967 | 97 | 988 | 1.16 | 136 / 1712 |
| 100 | 12733 | 14472 | 1450 | 14794 | 1.16 | 1892 / 23743 |
| 200 | 56433 | 64142 | 6431 | 65567 | 1.16 | 8389 / 105231 |
| 300 | 280130 | 284281 | 28525 | 290594 | 1.04 | 37199 / 466387 |

A bow alone is 10-11% of a sword's Attack (15% x the bow-to-sword cadence ratio); with arrows it is 1.04-1.25 x a sword per BLOW because the bow's blow is sized so damage a SECOND equals a sword's (see 1). The greatbow's slow heavy blow is 1.9 x. Arrows' own Attack (a bow of the arrow's level): L1 +16, L30 +117, L80 +3448, L140 +24205, L200 +59136, L260 +144474.

## 4. Left alone (on purpose)
- Combat balance, damage, skills, prices, ids, saved items: unchanged, except the no-arrow bow blow (now 15% of what it was), as Roy asked.
- The hero's **Power** line in the stats window stays `x%` (it is the STR/INT/gear multiplier of the hero, not a weapon number). Defense, guard, evasion, block, move speed and lifesteal stay percentages (they are chances and fractions of damage with no weapon level). A potion's "restores x%" is unchanged.
- The family / set passive descriptions ("4% damage and 3% crit chance") are story text of an effect, not a stat row; unchanged.
- An arrow's real hero-power fraction (+1.6% .. +18%, folded into her power) is not shown; the card shows the Attack the arrow adds to the bow.
