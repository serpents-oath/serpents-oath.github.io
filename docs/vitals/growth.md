# Health and mana by job, skill cost, potions, shop quantity (Roy 08.11)

Roy: "MANA must grow with levels, and HP too, do it like MapleStory, compare it to wizard / warrior / rogue / archer. Skills should cost at least 2x less
mana. All kinds of mana and health potions sold in every city, mainly by amount, but cheap. Quantity when buying AND selling. Hover to see stats."

Code: `js/vitals.js` (the growth, pure), `js/pacing.js` heroStats(L, job), `js/rpg.js` Hero.stats, `js/online/stats.js` (passes the active job),
`js/skillrules.js` MANA_MUL, `js/potions.js`, `js/shops.js`, `js/shopqty.js`, `js/ui.js` openShop + shopTip, `js/sellwin.js`. Test: `tests/vitals.mjs`.

## 1. What the game had

| | |
|---|---|
| max HP | `100 + 18 (L-1)`, every hero the same (pacing.js heroStats) |
| max MP | `50 + 8 (L-1)`, every hero the same |
| mana regen | `0.5 x (1.1 + 0.05 L + gear)` a second (entities.js) |
| skill mana | each skill's own number (`manaFor(cost, level, tier)`, an ultimate a flat 250); a level-100 skill ~110, so a full bar (842) was ~6-8 casts |
| potions | ten tiers x (health, mana), % of max with a flat floor, sold by the town's level (its tier and the one below), priced `(12 + 2 L) x 2 x tier-mul` (tier 1: 28 at level 1, tier 6: ~1,230) |
| shop | one at a time; no stats on hover |

The monsters' blow follows the NEUTRAL max HP (`pacing.monsterDmgLevel` = `maxHp / 100 / (1 - guard)`), the pacing sim and every boss were written for it. That
function still calls `heroStats(L)` with no job, so it reads the same numbers as before: nothing in the damage curve moved.

## 2. MapleStory, and the model

MapleStory's per-level feel (the classic 1st-job values, rounded): a warrior ~22-24 HP and 4 MP, a magician ~10-12 HP and 18-22 MP, an archer or a thief in
between (about 16-20 HP, 10-14 MP; the thief a little more HP). The wizard has about half the warrior's health and five times his mana.

Adapted to this game's HP scale (the neutral slope is 18 HP / 8 MP a level):

| job | HP / level | MP / level | feel |
|---|---|---|---|
| (neutral: before a job, the campaign) | 18 | 8 | exactly today |
| warrior | **23** | 8 | high HP; mana exactly as before |
| rogue | 19 | **11** | a little more of both HP and mana than the archer's HP |
| archer | 18 | **12** | health as before, more mana |
| mage (wizard) | **13** | **24** | low HP, a deep pool |

The four jobs' HP slopes average 18.25 (the old 18 within 1.3% at every level: `tests/vitals.mjs`), so the bosses' and monsters' balance stays where it
was and the jobs differ around it (+ the warrior, - the wizard).

**When it applies.** Before a job is chosen (online levels 1-9, and the whole campaign, which has no hero class) the hero is the neutral blend, exactly
`100 + 18 (L-1)` / `50 + 8 (L-1)`. A job takes hold at level 10 (its first advancement; `JOB_LEVEL`): from there each level adds the job's slope instead of the
neutral one, so choosing a job never makes the pools jump:

```
maxHp(L, job) = 100 + 18 (L-1) + (hpPer(job) - 18) x max(0, L - 9)
maxMp(L, job) =  50 +  8 (L-1) + (mpPer(job) -  8) x max(0, L - 9)
```

Level 1 is 100 HP / 50 MP for every job (the server creates characters with those pools: migration 20261026120000_phase_b.sql, unchanged). Class identity
comes from the ACTIVE online job (`g.jobs.active`, read by `js/online/stats.js` into the stat layer); switching job changes the pools at once and clamps the
current HP / MP to the new maximum. Gear flat HP / MP, online stat points (VIT, HP, MP, INT %) and everything else stack on top exactly as before.

### Old vs new, all four jobs (max HP, no gear, no stat points)

| level | old (every hero) | warrior | rogue | archer | wizard |
|---|---|---|---|---|---|
| 1 | 100 | 100 | 100 | 100 | 100 |
| 10 | 262 | 267 | 263 | 262 | 257 |
| 30 | 622 | 727 | 643 | 622 | 517 |
| 60 | 1,162 | 1,417 | 1,213 | 1,162 | 907 |
| 100 | 1,882 | 2,337 | 1,973 | 1,882 | 1,427 |
| 150 | 2,782 | 3,487 | 2,923 | 2,782 | 2,077 |
| 200 | 3,682 | 4,637 | 3,873 | 3,682 | 2,727 |
| 300 | 5,482 | 6,937 | 5,773 | 5,482 | 4,027 |

| level | old (every hero) | warrior | rogue | archer | wizard |
|---|---|---|---|---|---|
| 1 | 50 | 50 | 50 | 50 | 50 |
| 10 | 122 | 122 | 125 | 126 | 138 |
| 30 | 282 | 282 | 345 | 366 | 618 |
| 60 | 522 | 522 | 675 | 726 | 1,338 |
| 100 | 842 | 842 | 1,115 | 1,206 | 2,298 |
| 150 | 1,242 | 1,242 | 1,665 | 1,806 | 3,498 |
| 200 | 1,642 | 1,642 | 2,215 | 2,406 | 4,698 |
| 300 | 2,442 | 2,442 | 3,315 | 3,606 | 7,098 |

(HP first, MP second.) **Nobody has less mana than before. Warrior, rogue and archer never have less health than before. The wizard has LESS health than
before from level 10 on (-2% at 10, -17% at 30, -24% at 100, -27% at 300): this is the MapleStory trade the request asks for ("compare it to wizard"), and it is
the one place a player's effective HP goes down.** A wizard also takes ~30% more blows to fall in a level-matched fight than before (the monsters hit the neutral
curve); the other side of the trade is 2-5x the casts.

## 3. Skill mana: half, one multiplier

`js/skillrules.js` `MANA_MUL = 0.5`, applied by `ruleMana` exactly like the cooldown and damage rules beside it: every skill record in the `SKILLS` table
(`weapons.js skillTable`: the old skills, the skill book, the Path of Ascent, every job tier's skills, the v2 catalog's runtime records, mobility, ultimates)
reads its mana through `round(written x 0.5)`, at least 1. The numbers stay as written (`manaFor`, `ULT_MANA`, the jobs' refresh set them as before; they are
readable as `skill.manaWritten`), so every spender (`skills.js`, the jobs' casts), the HUD, the tooltips, the hall / temple offers and the tree window read the
same halved number. Ultimates 250 -> 125. The mage's basic spells (`skillClass` 'basic': they replace the basic blow and give mana back) and anything that
costs nothing are left as they were, and the basic attack stays free. The v2 skill tree window's own number (`treeview.js`) is halved with the same constant.

Mana regen: the old rate plus **0.2% of the pool a second** (`vitals.js MP_REGEN_PCT`, `entities.js`): a level-100 hero gets x1.5 (warrior) to x2.5 (wizard)
the old regen, so the 2x casts do not become a longer wait; a full wizard bar (2,298) refills in about 5 minutes, a warrior's (842) in 3.

### Casts per full bar (the mean cost of the attack / support skills the job has at that level, `tests/vitals.mjs` prints it from the jobs' own tables)

| level | job | before | after | x |
|---|---|---|---|---|
| 10 | warrior | 5.7 | 11.3 | 2.0 |
| 10 | rogue | 5.7 | 11.6 | 2.05 |
| 10 | archer | 6.4 | 13.3 | 2.07 |
| 10 | wizard | 6.0 | 13.5 | 2.26 |
| 30 | warrior | 5.5 | 11.0 | 2.0 |
| 30 | rogue | 5.9 | 14.5 | 2.45 |
| 30 | archer | 5.8 | 15.0 | 2.6 |
| 30 | wizard | 6.0 | 26.1 | 4.4 |
| 100 | warrior | 7.7 | 15.3 | 2.0 |
| 100 | rogue | 7.6 | 20.3 | 2.65 |
| 100 | archer | 8.0 | 23.0 | 2.9 |
| 100 | wizard | 5.2 | 28.1 | 5.5 |

## 4. Potions

The 20 item ids (`potion_hp`, `potion_hp2` .. `potion_hp10`, `potion_mp` .. `potion_mp10`) are unchanged: saves, drops, quest rewards, the HUD keys, the
server's `private.ac_items` all keep working. What changed is the amount, the price and where they are sold.

* **Amount.** Tiers 2-9 are FLAT draughts (a flat amount behind a small 12% / 15% so a hero who outgrew a band still gets something); tier 1 (40% / 50%) and
  tier 10 (60% / 70%) are the percentage ones that scale with any pool. The health floors are the old ones (nobody in a band heals less health than before);
  the mana floors are sized against the four jobs' average pool (about the old floors).
* **Price.** Cheap, by tier, **the same in every town**: `max(2 + tier, 3.6% of one kill's average coins at the tier's mid level)`; nectar x1.25.
* **Where.** EVERY temple (campaign and online: the same `Shops.stock`; the town / village priest, 36 of 36 places have one: `tests/vitals.mjs`) sells all ten
  tiers of both kinds, and the wandering rider sells the potion of the land's level at the same price. A tier whose band the hero has not reached is shown
  greyed with "From level N" (the buy button is dead) so a level-5 hero cannot stock up on the tenth tier; `noLocks` (the MAX code) bypasses it.

| tier | from level | health: pct / flat | price (was, at its first level) | mana: pct / flat | price |
|---|---|---|---|---|---|
| 1 Healing Draught / Nectar | 1 | 40% / - | **3** (28) | 50% / - | **4** (35) |
| 2 Hygieia's Tonic / Muses' Sip | 10 | 12% / 165 | **4** (83) | 15% / 65 | **5** (96) |
| 3 Asclepian Elixir / Dew of Helicon | 25 | 12% / 305 | **5** (198) | 15% / 140 | **6** (228) |
| 4 Paeon's Salve / Castalian Spring | 45 | 12% / 510 | **6** (408) | 15% / 250 | **8** (468) |
| 5 Chiron's Remedy / Oracle's Draught | 70 | 12% / 765 | **7** (730) | 15% / 385 | **9** (806) |
| 6 Panacea / Hecate's Moondew | 100 | 12% / 1,110 | **8** (1,230) | 15% / 570 | **10** (1,333) |
| 7 Phoebus Elixir / Selene's Moonmilk | 140 | 12% / 1,560 | **9** (2,044) | 15% / 805 | **11** (2,190) |
| 8 Ambrosia / Starlight Nectar | 185 | 12% / 2,075 | **10** (3,209) | 15% / 1,085 | **13** (3,413) |
| 9 Heracles' Vigour / Olympian Nectar | 235 | 12% / 2,635 | **11** (4,820) | 15% / 1,380 | **14** (5,010) |
| 10 Draught of the Immortals / Zeus' Cup | 280 | 60% / 3,180 | **12** (6,864) | 70% / 1,670 | **15** (7,150) |

At the band's mid level a kill pays about 87 drachmas at level 119 (tier 6) and 210 at level 290 (tier 10): the price is 9% and 6% of one kill (below tier 5 the
3-6 drachma floor decides: a kill at level 34 pays ~26). The sale price is half of this, as ever. A potion's drink speed, cooldown and the HUD-key choice are unchanged.

## 5. The shop window

* **Quantity, buying** (`shopqty.js`, `ui.js openShop`): every stackable item bought for drachmas gets `[-] [number] [+] [+10] [Max]`, default 1, the total under it, the
  button says "Buy xN". Max = what the coins allow, what the satchel has room for (`satchel.js fits`) and 999 a purchase. The number field takes digits, Up / Down, PageUp /
  PageDown (10) and Enter (buys). Weapons, gear, skills and horses stay one at a time (no stepper).
* **Quantity, selling** (`sellwin.js`): a stack's row gets the same stepper on a line under it; "Sell" sells that many at once ("Sell xN"); at 1 it is the old one-click
  sale; Shift+click and double-click / Enter keep their meaning (Shift: the whole stack; Max then Sell: the same); an Epic / Legendary piece still asks its second click.
* **Hover** (`ui.shopTip`): the satchel's own hover card (`itemTipHtml`, the full stats rows against what is worn in the same place for weapons and gear; a potion's
  amount; a skill's cost / cooldown / level) on the mouse (after a short rest), on keyboard focus of any control in the row, and on the controller's Y (the pad's "info"
  press dispatches the same events). The card is shown beside the row, never over the buttons.
* **Controller / keyboard.** The stepper is plain buttons (Tab, the pad's focus walk, A); the number field is the keyboard's. X in the number field types an X, it no
  longer closes the shop (Escape does).
* he / en / es strings: `shopqty.js QTY`, `potions.js amountText`, `ui.js restoresFlatHp / restoresFlatMp`.

## 6. Server and online

No SQL change. Checked: `report_progress` / the anticheat do not bound HP or MP (`characters.hp` is only `>= 0`; the maxima are the client's); the starting pools
(100 / 50) are unchanged; the 20 potion ids are in `private.ac_items` already; the potion price is not on the server (a drachma earned or spent is the purse the
progress report carries, bounded by the drachma bucket: selling is worth less than before, buying costs less). A purchase of up to 999 of a stack adds 999 item
units in one save; the anticheat's `item_rate` allowance is 3,000 + 10 a second per save window, and a breach is a FLAG for a GM, never a refusal. The other
players' HP bars use `h` / `m` numbers off the wire (`realtime.js`, `partyframe.js`): plain numbers, no cap, a level-300 warrior's 6,937 is fine.
