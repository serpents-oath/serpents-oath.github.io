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

## Quest EXP and the low-level boost (Roy 2.11)
"Quests need to give more EXP; it makes no sense that a quest gives 100 EXP when a monster gives 20. It needs proportions. Up to level 10, there should be 150% EXP."
- A kill of a level-L monster is worth `killExp(L) = 10 + 6 L` (js/pacing.js; x elite 3, night 1.3, the kill growth). A level takes `expFor(L)`: only ~4 kills at level 1, ~40 at 10, ~90 at 20, ~370 at 50, ~1,320 from 100 on.
- Quest EXP was `effort x expFor(L)` (effort = the quest's `expMul`: .45 by default, .6-.8 for longer ones, 1-2 for the job roads and the late story quests). So early quests were worth 2-18 kills of their own level: a level-3 quest paid 156 when a level-3 kill pays 28.
- Now (js/pacing.js `questExp`, used by js/quests.js `settle` for every quest, the BETA ONLINE jobs' quests and the online tutorial):
  `questExp(L, effort) = effort x (expFor(L) + QUEST_KILLS x killExp(L))`, QUEST_KILLS = 40.
  The bar's share keeps a quest a slice of a level everywhere; the kills' share keeps it worth many monsters of its level early on. From level ~50 the bar dominates and little changes (+3-11%).
- Online every quest still pays x1.5 (js/quests.js ONLINE_QUEST_EXP); all EXP still goes through main.js giveExp (x EXP_RATE .7, gear's EXP bonus, the EXP potion's x2).

| level | kill | default quest (.45) before | after | in kills, before -> after |
| --- | --- | --- | --- | --- |
| 1 | 16 | 27 | 315 | 1.7 -> 19.7 |
| 3 | 28 | 156 | 660 | 5.6 -> 23.6 |
| 5 | 40 | 363 | 1,083 | 9.1 -> 27.1 |
| 10 | 70 | 1,251 | 2,511 | 17.9 -> 35.9 |
| 20 | 130 | 5,237 | 7,577 | 40.3 -> 58.3 |
| 50 | 310 | 51,381 | 56,961 | 166 -> 184 |
| 100 | 610 | 363,396 | 374,376 | 596 -> 614 |

- **x1.2 EXP up to level 10 (inclusive)** (Roy 07.11, v38: "120% instead of 150%"; it was x1.5 from 2.11): js/pacing.js `expBoost(L)` (LOW_BOOST 1.2, LOW_BOOST_MAX 10), applied in main.js giveExp on her level before the gain, so kills, quests, a party's share and discoveries alike, in the campaign and online. The EXP bar's tooltip adds "+20% EXP until level 10" (he / en / es) while it runs. The server's `private.exp_level_boost` is 1.2 too (server/supabase/migrations/20261129120000_exp_low_boost_120.sql, after 20261128120000_skills_v2_wizard_calling.sql).
- The server (server/supabase/migrations/20261120140000_quest_exp_low_boost.sql, run after 20261119120000_bank_companion.sql): the EXP bucket's size CAP(L) = 5 x need(L + 20) (was 4.5: two of the richest quests handed in together past level 150 were at ~1.05 x CAP); the anticheat's EXP log (exp_rate, 30 min, and the vacuum ban's EXP bar, 10 min) keeps each gain without the boost of level 10 and under (x1.5 then, x1.2 since 20261129120000_exp_low_boost_120.sql), so both still compare against unboosted on-level kills. tests/quest_exp.mjs checks all of it.

## Online: equipment stat requirements (Roy r36, after MapleStory Classic)
Roy: "if you're a mage, for example, you need STATS to wear mage items, and gradually you need more of those stats; obviously the main stat is always higher." MapleStory Classic (pre-Big Bang): each class has a primary and a secondary stat (Warrior STR/DEX, Bowman DEX/STR, Magician INT/LUK, Thief LUK/DEX); 5 AP a level; a piece asks for its level and a primary stat that rises with it (about 95 at 30, 150 at 50, 210 at 70: roughly 60% of all the AP a character of that level has), sometimes a little of the secondary; an unmet requirement means the piece cannot be equipped.

Ours (ONLINE ONLY; js/online/balance.js `primaryNeed`, `weaponNeed`, `gearNeeds`; js/online/jobs.js `gearReqs`):
- The pairs are the same as MapleStory's (balance.js `JOB_STATS`): Warrior STR / DEX, Archer DEX / STR, Rogue LUK / DEX, Mage INT / LUK.
- We give 8 points a level (`POINTS_PER_LEVEL`), so a character of level L has 8 (L - 1). The stats window's "Recommended" puts 75% in the primary (6 a level) and 17% in the secondary.
- A job's OWN weapon or off hand (shield, arrows, charm, focus) of item level n > 10 asks for:
  - primary = 5 x (n - 10) (Legendary x1.25): about 5/8 of every point of that level, as in MapleStory; the first ten levels are free, so the starters and the first oath's weapon ask nothing;
  - secondary = ceil(1.2 x n) (Legendary 1.5 x; the Bow of Odysseus x2): the need that already existed (spec 3.8).
- So a player who puts most points into the primary stat wears gear of her level: the recommended split covers a piece of her own level from level 10 on (6 (L - 1) >= 5 (L - 10) and 1.36 (L - 1) >= 1.2 L), and lets her reach a little above it.

| item level | 10 | 20 | 30 | 40 | 60 | 80 | 100 | 150 | 200 | 250 | 300 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| primary needed | 0 | 50 | 100 | 150 | 250 | 350 | 450 | 700 | 950 | 1200 | 1450 |
| secondary needed | 0 | 24 | 36 | 48 | 72 | 96 | 120 | 180 | 240 | 300 | 360 |
| points of that level, all | 72 | 152 | 232 | 312 | 472 | 632 | 792 | 1192 | 1592 | 1992 | 2392 |
| primary at 75% | 54 | 114 | 174 | 234 | 354 | 474 | 594 | 894 | 1194 | 1494 | 1794 |

- Unmet = it cannot be put ON (MapleStory's rule, as Roy asked): the satchel shows it locked, its card lists the requirements (met in the normal colour, unmet in red) and its foot says "Can't equip: requires STR 150, DEX 48" (he / en / es); the job outfitters list the same requirements on each piece.
- Pieces she ALREADY wears are never taken off by the rule (a character made before it, or one who just drank a Water of Lethe): they stay on and work at 50% without their specials (the old spec 3.8 penalty) until she meets them, and can be put back on later only once she does. Nothing a player owns is lost.
- Not covered: another job's weapon keeps its old rule (the level's power x .6, no skills); armour (helm, body, boots, back) belongs to no job and asks no stats; a jobless character (before Chiron) has no requirements; staff (GM / ADMIN) and the MAX code have none.
- The server: equipping is not an RPC, and the only server rule on worn gear is the anticheat's item level; the stat requirement is the game's (no migration for it), so a character who wore a piece before the rule is never flagged.

## Online side-quest levels (Roy 2.11, BETA ONLINE only)

- The side quests were levelled for the campaign (1-25) while the online areas run 1-300 (the Athens smith's quest was level 3 where Athens' monsters are level 8). Online only, a side quest's level is its giver's area level (`js/online/levels.js` ANCHORS, what the monsters round that place are made at), plus up to 5 for a harder errand of the same giver, never under the area it sends her to fight in (a kill, a hunt, a guarded chest) and never under a quest it follows (`js/online/questlevels.js`). Its EXP, its "recommended level", the quest log and the forged / added piece all follow that level; the campaign level is kept as `q.lvlCampaign`. It can be taken up to 3 levels under its level (`q.takeLvl`, never under 1: Elaia's first quest is level 4 online and a new character takes it at 1); its EXP, rewards and recommended level stay at its level. The giants keep 50; the jobs' quests and the tutorial are untouched; the campaign is unchanged.
- The server's EXP bucket: CAP 5 -> 5.25 x need(L + 20) (`20261121120000_online_quest_levels.sql`), so two of the richest quests (the Void, effort 2, now level 275) handed in together still fit (0.955).

## The Temple of the Four Paths (Roy 3.11, BETA ONLINE only)

- The old online flow: Chiron comes to Elaia at level 8, and "The Four Paths" (`q_four_paths`) had a middle step "visit one of the four halls" (it fired on walking into any hall, a bare toast). That step is gone: the quest is now two steps, talk to Chiron, then swear the first oath (a saved quest on the old third step is put on the second). The choice is where it was, at level 10: a master's trial in his hall, back to him, the oath (`jobplaces.js talkMaster`, unchanged); nothing there ever depended on the visit.
- From level 1 the four masters (Hippolyta, Atalanta, Autolycus, Damnameneus, made again as `tour_<job>`; the halls keep their own) stand together in the Temple of the Four Paths: an open round colonnade ~130 m from Elaia's square, front toward the town (`js/online/jobtour.js`, a map place, anchor 4, a safe yard). Each tells of his job in three lines, then "See the skills" opens a looping reel in a window: the job's first-tier skills (levels 10-39) one after the other, each with its icon, name, job level, words and a 3 s act of its effect drawn on a canvas in the skill's colour (a cut, a thrust, a sweep, a quake, arrows, an orb, a chain of bolts, a ring of light...; the act comes from the skill's own shape in `jobt1data.js`). No files; the icons are the game's. Icons below jump to any skill, the arrow keys step, Esc closes; reduced motion shows one still frame. Layout is left-to-right in every language, only the text lines follow their own direction.
- Pure show: no choosing, no stats, no job, no quest. The visits are kept in `g.flags.jp.tour`; once all four were seen a line says the choice waits at level 10. No SQL.
- Roy 09.11: the temple is removed from the big map ("like on the beginners' map": the four masters stand together on the starting island's Sanctuary only; on the big map each keeps her own village). Gone: the site, the building, the `tour_<job>` masters, the map place and mark, the safe yard. Chiron now says each master keeps a village of their own. `jobtour.js` keeps only the reel (`showSkills`, `reelOf`, `kindOf`, `drawAct`: the island's master demo and the skill tree's preview use it). Old saves keep a harmless `g.flags.jp.tour`; one standing where the temple was loads on the open ground.
- Tests: `tests/jobs_tour.mjs`.

## Skill rules (Roy 05.11, campaign and BETA ONLINE; `js/skillrules.js`)
Roy: "Before level 10 there is only ONE skill, the same for every character: the CHARGE you get at the start." "Archer has 2
starting skills that are pretty much the same; change one." "Remove the COOLDOWN from all skills; only BUFF skills keep theirs.
Every attack skill that is not an ULTIMATE: no cooldown, and 20% less damage." Then: "online, remove the general skill path
shared by all characters" and "no cooldown, but a skill is never cast faster than the basic attack".

- **Only Charge under level 10.** Every other skill that opened under 10 opens at 10 now (weapons.js after its tier loop;
  skillcat.js for the Path of Ascent): Hermes' Stride 3, Cyclone of Ares 3, Atropos' Edge 4, Holy Heal 6, Deadly Fireball 9,
  Dark Fog 8, Prometheus' Arc 2, Hoplite Thrust 2, Viper's Bite 3, Wide Cleave 4, Skin of Stone 5, Zephyr's Arrow Ring 5,
  Arachne's Shuttle 7, Hades' Veil 9, Riposte 7, Perseus' Leap 8, Hydra's Venom 9, Titan Knuckle (skill_001) 1, Ember Needle
  (skill_002) 5 -> all 10. Their power and mana stay those of the old level; grade and temple price follow level 10. Online
  every job skill already opened at 10+.
- **Owned under 10** (an older save, a story gift such as Philon's Cyclone or Athena's Skin of Stone, a quest reward such as
  Hermes' Stride): kept, but locked (`lockLvl`): grey on the bar and in the skills window, "Opens at level 10" (he/en/es),
  refused if cast; it unlocks by itself at 10. Nothing is taken away. The temples refuse to sell it under 10 (their level rule).
- **Classes** (`skillClass`, from each skill's data): `attack` (it deals damage: blows or damage over time) -> cooldown 0,
  damage x0.8 (old skills through getters on power / wavePower / final / burn / poison...; catalog and job skills in
  skillcore.js strike and dotAmount). `mobility` (a move with no damage: Pegasus' Bound, Blink, the four Herald's Road moves)
  -> cooldown 0. `ult` -> unchanged. `buff` (blessings, shields, stances, and control / mark / utility skills with no damage:
  Serpent's Gaze, Dark Fog, Tiresias' Prophecy, Hunter's Mark, Dispel...) and `support` (heals and summons, even a summon that
  bites) -> keep their cooldown (still the 20% shorter one of Roy 30.10) and damage. `basic` (the mage's basic spells) and
  `system` (Call Mount, Switch Main) -> unchanged. The cooldown and damage numbers are kept as written in the tables; only
  reading them applies the rule (`ruleCd`, `ruleDmg`), so the online refreshes and masteries work as before.
  Counts (campaign + online records): attack 142, buff 47, support 13, ult 28, mobility 6, basic 9, system 2.
- **The pace without cooldowns.** One shared gate (`Hero.gcd`, skills.js `skillGate`): every skill cast closes it for one basic
  blow of the weapon in hand (the style's combo / its blows at the weapon's pace, which carries her attack speed), so faster
  attacks open it sooner (+50% attack speed: a sword's 0.74 s gate becomes 0.49 s). Ultimates and buffs wait for it too and
  keep their own cooldowns. A skill with no cooldown also waits out its own animation before it can be cast again
  (`castGap`, at least 0.45 s), so it never cuts its own cast. Mana is the limiter: a skill's own blows no longer give the
  2 mana a blow back (with no cooldown, Cyclone of Ares' five blows on two foes returned more than it cost); basic blows
  still do. At level 10 mana comes back at 0.8 a second (122 in the pool): a level-10 Charge (8 mana) can be cast about 15 times
  in a row, then about once every 10 s from regeneration alone, or once every 4 basic hits. At 40 (362 mana, 1.55 a second) the
  archer's Double Shot (28) is 13 casts, then one every 18 s or 14 basic arrows.
- **The archer** (online, `jobt1.js`): her two free skills were Double Shot (two arrows at one foe) and Piercing Arrow (one
  arrow down a line). Piercing Arrow (id kept) is now **Ricochet Arrow** (he "חץ ניתז", es "Flecha de rebote"): it strikes the foe
  she aims at, then glances off to up to three more within 6 m (60% each). Level 10, mana, budget and its tier-2 Break mastery
  as before.
- **Online: no shared path.** Online keeps only the job skills, plus Charge (the start kit). A skill of no job (the Path of
  Ascent's, the campaign temple book, Pegasus' Bound) is no longer sold by a priest or the travelling trader; one a character
  already owns stays in her list but locked (`skillLock` 'general', "Online there are only job skills"), off the bar and out of
  the skills window. No refund (the only refund mechanism, rpc/job_refund, is the one-time job-skill refund of 17.4).
- **The server.** No server rule reads a skill's cooldown or damage (the server never sees a cast; the anticheat's exp_rate
  watches EXP over 30 minutes), so there is no SQL for this change.
- Tests: `tests/skills_cd.mjs`.

## Campaign hero growth (Roy 27.11, CAMPAIGN ONLY)
Roy: "Val needs to be stronger somehow. The monsters appear at level 6+ while she starts around level 3. Make sure each level gives her more strength."
- The shared curve (pacing.js heroStats: power 1 + .06 (L - 1), max HP 100 + 18 (L - 1)) is what the monsters are built against and stays.
- In the campaign the hero gets rpg.js CAMP_GROWTH on top: power +.04 and max HP +12 a level, so a level is power +.10 and HP +30
  (L3 -> L4: +8.3% damage, +16% HP). Chosen as the least intrusive lever: one place, her side only; the chapters' foe levels, the
  monsters' numbers and online are untouched.
- What it does (boar, a weapon of her level, a blow every 1.6 s from the foe; tools: the sim in the hand-back): Val 3 against a level-6
  foe falls after 1.2 such foes before, 1.6 after; Val 5 vs 7: 1.7 -> 2.5; on level at 20: 3.1 -> 6.3.

## Campaign time to kill and levels along the story (Roy 04.12, CAMPAIGN ONLY; `js/campttk.js`)
Roy: "about 5-7 blows for a monster of the character's level; a boss 5-10 minutes, longer the stronger it is; the last boss 20" and
"the monsters' level must make sense where the story sends her".
- HP: a regular monster x `REG_K` by its level (2.35-3.6: about 6 blows on HERO to the campaign weapon of her chapter), a chapter boss
  x `BOSS_K` (Kampe 5 min, Echo 5.5, chapters 5-19 6 -> 9.5, chapter 20 20 on HERO by the fight model of `tests/camp_ttk2.mjs`); the
  tier's own factors (`campdiff.js`) on top, unchanged. Weapons unchanged (campgear TIER). The Kraken, Hades' trial, world bosses: as before.
- Levels: chapters 5-20 follow her from `floorFor(n)` = 10 + one level every three chapters (15 at chapter 20; was 14 flat), the
  overworld's story floor past chapter 4 is the same; chapters 1-4 hold the Valley of Heroes / Acheron wild to 5 / 7 / 10 / 12 while
  the story is there. Campaign items of chapters 5-20 require that floor (`tools/campgear_data.mjs`).

## No levels in the campaign (Roy 05.12, CAMPAIGN ONLY; `js/campttk.js`, `js/reqword.js`)
Roy: "drop the levels in the campaign; every chapter she grows a little stronger and the weapon she gets is better than the one
before; buyable weapons and sets open after a chapter, not a level; keep the monsters' levels."
- Val shows no level and gains no EXP (`main.js giveExp` returns in the campaign; the HUD's level badge and EXP bar, the character
  sheet's level, the save cards' level, quest EXP chips: hidden). Inside, `H.level` = `POWER[chapter she is in]`:
  prologue 1, chapters 1-4 3 / 5 / 8 / 10, then 11 .. 26 (one a chapter). `syncPower` sets it at 2 Hz (not with `?lvl=` or MAX).
- Every level gate N reads as the first chapter whose power reaches N ("Unlocks after chapter N-1", `reqText`): the campaign weapons
  and sets require `POWER[their chapter]` (`campgear/data.js lvl`), the skills by their own chapter (below), town quests by their
  level's chapter.
- Older saves: level = the chapter's power; a higher old level is kept as `legacyLevel` (`rpg.js` canWield / canWear), so owned gear stays usable.
- Monsters keep their levels: chapter foes at her power + 1 (`floorFor` = the chapter's power), the boss +1, the last judge +2.
- Paired short blades x `CAT_DPS` 1.14 (`campgear.js`) so each chapter's weapon does more damage a second than the last.
- `BOSS_K` refitted (HERO: Kampe 5, Echo 5.5, chapters 5-19 6 -> 9.5, the last judge 20 min); TITAN's chapter bosses x
  `TITAN_BOSS` .56 (the last judge about 25 min, every boss about 1.25x HERO); DEMIGOD's x .74 (`TIER_BOSS`: the last judge
  about 22 min, every boss between HERO and TITAN).
- No EXP potions in the campaign (each one comes as 400 drachmas; an old save's refunded once). A requirement past power 26
  reads "Unlocks after chapter 20" and opens once chapter 20 is done (`H.storyDone`, `rpg.js gateLevel`).

### Skills by chapter (Roy 05.12, CAMPAIGN ONLY; `js/campv4data.js` GIFTS / LESSONS `ch`, `js/campv4.js`)
Roy: "So there is logic in how she gets the skills, not 5 skills at the start all locked to level 10; the skills must follow
CHAPTERS too, like the other items."
- Every campaign skill has a chapter. A gift (story or quest) is the chapter it is given in (a quest: the first chapter whose power
  reaches its level); she can use it at once. No campaign skill carries a level lock (`lockLvl`): what she owns, an old save's
  skills included, is usable. A temple lesson is sold from its chapter on (`s.unlock = chGate(ch)`, "Unlocks after chapter N").
- Gifts: ch1 Bronze Aegis (Athena), Lion's Leap (q_hermes); ch2 Cyclone of Steel (Philon), Iron Verdict (Atropos); ch3 Emberbolt
  (Hades), Crimson Wound (Kampe), Battle Fervor (q_moly); ch4 Oceanic Ring (Poseidon); ch5 Fourfold Assault (q_amazons2); ch8 the
  ultimate Wrath of the Faultline (q_oath); ch10 Astral Shower (q_forge), Phalanx Oath (q_seer); ch11 Colossus Sundering (q_quake);
  ch15 Forked Thunder (q_thunder); ch19 the ultimate Rain of Helios (q_zeus); after chapter 20 the ultimates of q_inferno / q_gaia /
  q_void.
- Lessons: ch4 Bronze Thrust, ch5 Crescent Slash, ch6 Recoil Strike, ch7 Fortune's Pull, ch9 Earthscar, ch11 Phalanx Pierce, ch12
  Solar Lance, ch13 Twin Verdict, ch14 Maelstrom Cleave, ch16 Black Rift, ch18 Hexblade Onslaught, ch20 Spiral Cataclysm.
- New skills a chapter (1-20): 2 2 3 2 2 1 1 1 1 2 2 1 1 1 1 1 0 1 1 1; skills she can hold: 2 4 7 9 11 ... 27 (plus Charge).
- Power, stamina cost and price of each skill stay those of its campaign level (stamina: chapter-1 skills cost 9-10 of a 120 pool,
  the chapter-8 ultimate 45 of 140: unchanged, `tests/camp_stamina.mjs`). The skills window's chip reads "Ch. N" (he "פרק N"), its
  locked state "Locked: Unlocks after chapter N"; the temple's tooltip names the chapter (`reqword.js reqChip`).
- `BOSS_K` of chapters 3-13 re-fitted for the skills she now holds there (same lengths: Kampe 5, Echo 5.5, 6 -> 8 min).
