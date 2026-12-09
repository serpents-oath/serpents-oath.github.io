# Campaign skills: DIVINE PATHS (memory file, Roy 05.12, CAMPAIGN ONLY)

Spec (Roy's package, data): `/mnt/project-files/serpents-oath/divine-paths-0512/` (SerpentsOath_Campaign_Skills.md / .json,
sha256 `bb6a8945a8169f80…` = `js/divine/cpdata.js SPEC_SHA`). The online skill system is untouched (no CP id, record, hook or text online).

## 1. Audit (stage 1, before the change)
- **Old campaign skills**: `js/campv4.js` + `js/campv4data.js` installed 30 online v4 skills into the campaign (gifts of the story and
  quests, temple lessons by chapter), `rpg.js setCampRemap` turned older ids into them. Retired from the campaign path (files kept,
  never imported now). RISE (`q_rise`, Delphi) is not part of the request and stays on F (open question).
- **Cast engine**: `skills.js castSkill` (pose, gcd, cooldown, stamina via `campsta.js`, interrupt) -> `CAST[id](g, p, s, tgt)` returns
  a tick; `addCast` registers new ones. Blows: `g.hitEnemy(e, mul, heavy, from, extra)` = skillBase(weapon) x power x mul, crit roll,
  set/weapon procs, weapon edge, one difficulty factor in `Enemy.damage`; `extra.lines: 1` keeps one number per blow.
- **Movement/roll**: `entities.js Player` roll on `ctl.dodge` (i-frames .36 s, stamina `rollCost`); `Player.moveBy` stops at walls,
  water, cliffs. (Roy 06.12: no hook replaces the roll any more; see section 7.)
- **Guard/dodge events**: `g.onPlayerHurt(amount, blocked)` (a blow on the shield), `g.onPlayerDodge(dir)`.
- **Story flags per chapter**: `story.js CHAPTERS` prologue, ch1..ch20; beats in `story.done` (`c1_*`..`c4_*`, chapters 5-20
  `c{n}_end` at the end, `js/campaign/chapter.js`); `Story.run` advances `ch` after each chapter function returns.
- **First boss**: chapters 1-2 have NO boss (road fights with hounds and shades; the giants are scenery). Chapter 3 holds the Hades
  trial (`c3_hades`, scripted: he is warded and ends it after 40 s) and **Kampe (`c3_kampe`), the first real boss, end of chapter 3**.
  So the spec's default held: 19 gates, before chapters 2..20. **Roy 06.12: 20 gates** = the start pick (gate 1, end of the prologue's morning) + one
  before each of chapters 2..20; gate 2 is an ordinary pick (no longer mobility-only; a mobility card is an ordinary skill, section 7).
- **Save**: one record per slot (`save.js`, `main.js saveRecord`); added `record.divine` (state.js). Hero keeps `skills/slots/ult`.
- **Skills window**: `ui.openSkills` showed branch tabs incl. the Path of Ascent (96 catalog skills, `skillcat.js`) = the "section of
  ~96 at the end". In the campaign K now opens the Divine Paths window (`js/divine/draft.js openPaths`); the old window is online only.
- **Shops**: temples sold `campv4data.js LESSONS`, wandering traders one skill (`shops.js`). Campaign now sells none.
- **First skill (Roy 06.12):** no temple. The morning's shopping list (`story.js morning`, `shops.js tutStart`) has no skill in the campaign. Her first
  skill is the **start pick** (gate 1): at the end of the morning, before chapter 1 (`runtime.js firstSkill`), the draft window ("Your first skill:
  choose 1 of 3") offers three base AOE cards of three elements (no mobility; `picker.js`), mandatory, saved before it shows. A new game only
  (`state.js fresh` sets `first`; also a save that owned nothing at all); a save that owns a skill or a legacy save has no start pick. Its three are
  not counted as exposures (with 20 picks from 39 cards the last gates would otherwise run short). Gate 2 reaches chapter-3 cards (`picker.js reach`),
  so it is a normal mixed pick. A reload before picking: the same three again (persisted), at the next safe moment after the prologue.
  Online's prologue keeps Charge at the temple.
- **K window (Roy 06.12):** the Divine Paths window in the online skills window's look (scoped CSS in `draft.js`, the `--gw-*` tokens): head line,
  loadout cells (2 x 10, no mobility row), tab rail by role, collection tiles, the chosen card's sheet. Functions as before.

## 2. The system (stages 2-3)
Files: `js/divine/cpdata.js` (generated from the JSON + Hebrew), `registry.js` (ids, names, REWARDS binding), `picker.js` (offers),
`state.js` (save state, loadout, migration), `runtime.js` (cast/marks/passives/roll/chapters/bosses), `draft.js` (draft cards, window).
Icons: `assets/skills/divine/cp-001..060.png` (the package's 256 px prototypes, unchanged; replace at the same name).
Hooks: `main.js` (install, saveRecord, dodge, K window), `story.js run` (chapterDone), `shops.js` (no skills), `campaign/cboss.js`,
`boss.js`, `isle_foes.js` (`g.onBossMove`, look only).

- Loadout (Roy 06.12, later: the 20-cell bar; there is NO mobility slot): the bar's cells; a passive works only in one of
  the ten places. Changes only at a safe moment (no fight, no scene, alive).
- Stamina per skill (`cpdata.js sta`): 3 + 2 x coef + .3 x cd; buffs 8 + .3 x cd; ultimates 40 + cd/20; each + its element's weight (wind -1, water/neutral 0, fire/light +1,
  lightning/dark +2, earth +3: Roy 03.12 "every skill a somewhat different amount"; 14 distinct costs 7-21 (on campsta.js's scale: a typical early skill ~10 of a 120 pool), ultimates 44-45). Cooldowns as the spec.
- Marks 6 s (one base + one overlay), reactions +12% with a shared 6 s per-target ICD, bonus groups max-per-group, +35% cap.
- Picker: hard rules + bounded feasibility lookahead (6 adversaries, memoised); throws DesignBug rather than break a hard rule.
- Legacy saves (they had Charge, so keep it): Charge + the reward of each completed chapter; missed picks one at a time at the next safe moment.
- Dev start `?story=chN`: earlier chapters done, their picks auto-made (first card) unless `?dpui=1`.
- Ultimates (CP-021, CP-052, CP-059): marked `.ult` like the old ultimates, so a roll cannot cut one and no other skill cuts it once
  its impact began (skills.js skillNoRoll / skillLocked); they still sit in an active place of the loadout; RISE keeps F unchanged.
- Effects: `js/divine/glowfx.js` (the online glow pieces, pooled), `js/divine/vfx.js` (the ground pieces), `js/divine/choreo.js` (her body) and `js/divine/vfxshapes.js` (what each shape draws): section 11 (section 10: the first pass, superseded). No mesh /
  material per cast.

## 3. Chapter rewards = the boss's skill (Roy 05.12, second note)
| Ch | Boss (type) | Signature move (unchanged telegraph/damage) | Reward |
|---:|---|---|---|
| 1 | none: Athena's priestess (her gift names it) | — | CP-002 Hearthguard |
| 2 | none: Philon's lesson on the road | — | CP-003 Pilgrim's Cleave |
| 3 | Kampe (`kampe`) | `sting` | CP-004 Kampe's Sting (was "Hunter's Vow") |
| 4 | Echo (`isleEcho`) | `echo` | CP-005 Echo's Refrain (was "Wayfarer's Resolve") |
| 5-20 | c5_hound … c20_zeus | recall, wall, seal, cut, current, breath, verdict, rings, pressure, counter, relay, channels, tether, banner, talon, heaven | CP-006 … CP-021 |
What changed in the bosses: when the signature move begins, its name shows over the boss once and the reward skill's ring/sparks play
on it (`runtime.js bossEcho`). Telegraphs, damage, phases and timing are unchanged (fight lengths unaffected).

## 4. Old skill rewards replaced (campaign page copy only; `quests.js` untouched)
Story gifts: Athena's gift -> names Hearthguard (given at the end of chapter 1); Philon `whirl` 200, Atropos `fate` 250, Hades
`hellfire` 300, Kampe `venomtrail` 350, Poseidon `wave` 400 drachmas. Quests: q_hermes 300 dr · q_moly 400 · q_amazons2 600 ·
q_quake / q_forge / q_seer 900 + 1 relic · q_thunder 1200 + 2 · q_oath 800 + 2 · q_zeus 1500 + 3 · q_inferno 2000 + 4 ·
q_gaia 2500 + 5 · q_void 3000 + 6 relics.

## 5. Decisions / open
- Tuning = the spec's proposals; boss HP re-fit in `campttk.js BOSS_K` (tests/camp_ttk2.mjs models the new skills).
- The table's proxy (weapons.js SKILLS) wraps cd / mana in the old rules' getters; a CP record overrides both with plain values
  (runtime.js register), so the card's cooldown and stamina are exactly what the game uses.
- Passive bonuses apply to CP skill hits (basic blows are not "direct attacks" here); "perfect dodge" = a roll while a foe within 5 m
  is winding up or striking; "left a damage zone" = 2 s without a blow after one.
- Open for Roy: keep RISE?; CH01-04 reward names; art is the package's prototype icons; VFX are pooled primitives in the existing pixel glow look.

## 6. Balance (stage 5; `CHECK=1 tests/camp_ttk2.mjs`, HERO, the stated fight model)
Model: Charge + the rewards of the chapters before the boss + the picks of gates 2..ch (first card, fixed seed); the mobility card and
the 5 damaging actives with the best damage a stamina; buffs, utility, passives, marks and reactions not counted (the safe side).
The CP skills deal 17-32% of a boss fight (the v4 skills more), so BOSS_K came down to keep the lengths (was -> now):
kampe 7.29 -> 5.62, isleEcho 9.47 -> 7.08, c5 8.58 -> 6.41, c6 7.83 -> 5.82, c7 8.37 -> 6.19, c8 8.06 -> 5.95, c9 9.74 -> 7.1,
c10 9.72 -> 7.04, c11 9.64 -> 6.96, c12 11 -> 6.67, c13 11.23 -> 6.73, c14 10.31 -> 6.12, c15 19.47 -> 11.45, c16 16.39 -> 9.63,
c17 19.26 -> 11.12, c18 16.02 -> 9.16, c19 16.19 -> 9.18, c20 24.28 -> 14.51.
| Boss | HERO min | skills share | MORTAL / DEMIGOD / TITAN min |
|---|---:|---:|---|
| ch3 Kampe | 5.08 | 17% | 3.09 / 5.56 / 6.16 |
| ch4 Echo | 5.5 | 17% | 3.32 / 6.01 / 6.69 |
| ch5 .. ch11 | 5.99 .. 7.49 (+.25 a chapter) | 19-24% | |
| ch12 .. ch19 | 7.75 .. 9.5 | 26-32% | ch19 5.94 / 10.36 / 11.47 |
| ch20 Zeus | 19.98 | 32% | 12.65 / 21.8 / 24.06 |
Regular monsters unchanged (5.7-6.7 blows, HERO). Online hash = master. `CHECK=1 tests/camp_ttk2.mjs` 197/0.

## 7. Sword only (Roy 06.12: "all the campaign skills are sword skills, no wands / staffs / bows there")
- **Poses** (`runtime.js ANIM`, drawn by `models.js skillPose`; Val holds the sword in every one): dash / portal / beam / spear = `dash` (a forward lunge, the blade leading: the thrust);
  arc / wave / triple = `sweep` (a cut across); prism / fang / hammer / chainbreak / chains / mark / mirror = `smash` (an overhead chop); maze / roots / anvil = `slam` and spikes = `quake`
  (the blade driven into the ground); vortex / spiral = `whirl`; bolt / cage = `thunder`, fountain / ring / halo / wings = `heal`, phalanx / dome = `summon` (the sword raised); sun = `ult` (raised, then brought down);
  shield / knot = `aegis` (the sword in guard). Changed from the spell poses: `cast` (an open hand raised: triple, prism, beam, mirror, maze, vortex, roots, cage), `throw` (spear), `fate` (halo, wings).
  A BUFF plays no pose (`onMove`: she keeps walking), so a buff's look is the ring / beam round her. Effects stay elemental and come from where the blade strikes: the fan ahead of her, the ring at the point it lands, the column on the target.
- **Texts:** every `a` text (he + en) says what the sword does (thrust, cut, chop, plant, raise, spin); numbers, marks, targets and durations are as the spec. Passive texts (`p`) name no weapon: unchanged.
- **Renamed** (they named another weapon; he / en): CP-029 צלצל הנראידה / Nereid's Harpoon -> דקירת הנראידה / Nereid's Thrust; CP-034 פטיש אטלס / Atlas Hammer -> מכת אטלס / Atlas Strike;
  CP-039 חץ האנמוי / Arrow of the Anemoi -> מתקפת האנמוי / Anemoi's Lunge; CP-056 מחט תנאטוס / Thanatos' Needle -> חוד תנאטוס / Thanatos' Point. Other names kept (Helios Needle, Obsidian Rake, Keraunos Pin are not weapons).

## 7. The roll, Charge and the start (Roy 06.12, three notes)
- **Space is the roll, always.** The old "mobility slot" (the first drafted mobility card took the roll key) is gone: `load.mob`, `g.divine.dodge`,
  the main.js hook and the "Takes the roll key" tag are removed. A mobility card (Charge, the drafted dashes) is a skill like any other and sits in
  any of the 20 bar cells; to use it on Space she binds that cell to Space in the key settings (`keys.js place`), and only then does it replace the
  roll. A save with a card in the old slot keeps it, moved to a bar cell (`state.js validate`).
- **Safety net:** any mobility cast counts as a dodge for the story's mirroring Faceless Hoplites (`runtime.js onEvent 'cast'` -> `Enemy.onPlayerDodge`),
  so the chapter 2 mist fight (and any wild mimic) can never be stuck behind a replaced roll.
- **Charge is no starter.** `fresh()` owns nothing; Charge is granted with the reward of chapter `CHARGE_CH` = 2 (registry.js), the last chapter whose
  story mechanics expect the roll (c2 mimics, story.js ~2098; the other roll hints, ch5 "step aside, or roll", are advice, not a requirement).
  Legacy and older saves that already own Charge keep it. Tutorial roll hints stay true: the roll is the roll until she binds something over it.
- **Schedule, start to chapter 5** (new game; `tests/divine_paths.mjs` prints it for seed `sched`):

| When | Reward (chapter, = boss move from ch3) | Pick |
|---|---|---|
| Start (end of the prologue's morning) | none | gate 1: 1 of 3 base AOE cards, three elements |
| End of ch1 | CP-002 Hearthguard (Athena's priestess, no boss) | gate 2: 1 of 3, mixed (mobility + AOE) |
| End of ch2 | CP-003 Pilgrim's Cleave (Philon, no boss) + CP-001 Charge | gate 3: 1 of 3 (to ch-3 cards) |
| End of ch3 | CP-004 Kampe's Sting (Kampe `sting`) | gate 4 |
| End of ch4 | CP-005 Echo's Refrain (Echo `echo`) | gate 5 |
| End of ch5 | CP-006 (Bronze Hound `recall`) | gate 6 |


## 8. The draft cards: the reference's card in the game's colours, face-down deal and flip (Roy 06.12)
- Roy, first: "cards like ancient Greece (the two references); they appear FACE DOWN with a back that suits the game, then FLIP, and only then you
  choose; a very small running light round the edge; more light round the chosen card; the confirm INSIDE the card at its bottom; no passive
  note; 3 options to choose from; an ULTIMATE looks different, brighter". Draft window only (start pick and gates); the K window is unchanged.
- `js/divine/cards.js`: the three looks (CSS + inline SVG built in code, no image files), `CARD_STYLE` (default `'a'`, Roy's final pick is that
  one line) and `?cardstyle=a|b|c` to try the others. **a** bronze and basalt (reference 1): hammered bronze frame, meander bands, arched niche
  between laurels, helmet crest, hexagonal plaques; back: bronze aspis with a serpent device in laurels. **b** black marble and gold
  (reference 2): veined marble, double gold frame, side meanders, gold octagon under a crown of moons, gold lettering, temple at the foot; back:
  gold temple in a sunburst. **c** Attic vase: red-figure front (terracotta on black glaze, egg-and-dart, meander-framed panel, foot rays);
  black-figure back (terracotta ground, black tondo with an ouroboros).
- ULTIMATE (role `ULTIMATE`: CP-021, CP-052, CP-059; `.dpslot.ult`): white-gold frame and light, a sunburst behind the icon, two lights round
  the edge, a standing halo; in b the face turns to white marble. The data also has `tier` (draft cards 1, 2, 4, 5) that would map to
  common / rare / epic / legendary; not used (only ULTIMATE was asked to differ).
- Flow (`draft.js showDraft`): each card is a `.dpslot` (back + face in a `.dpflip`); the slots deal in (110 ms apart), then flip 0.56 s each,
  300 ms apart; a slot takes clicks / Enter only once it is face up (`.up`, from `animationend`, a timer as fallback); `#dpdraft.ready` when
  all three are up. One confirm button (`.go`) is moved into the marked slot, at the card's foot. Keys and pad as before (arrows / 1-3 focus,
  Enter / Space mark, Enter again or the button confirm; Esc does nothing). `prefers-reduced-motion`: no deal / flip / light motion.
- Cost: only transform / opacity animate (deal, flip, the light = a turning conic layer clipped to a 3 px rim, the halo's breath, the
  ultimate's slow rays); the 3D layers are dropped after the flip (`.up`); all of it goes with the element when the window closes.
## 9. Faster, cheaper skills; half-price roll; the guard on the right button (Roy 06.12, CAMPAIGN ONLY)
- **Cooldowns x .7** ("reduce the CD on skills by 30%, round to a comfortable time"): rounded to the nearest .5 s when the result is under 20 s,
  to the whole second from 20 s (`campsta.js campCd`). Written into `cpdata.js cd` by hand; RISE (the Delphi quest's ultimate, not a card) is
  read through the same rule in the campaign (`skillrules.js setCdRule`): 90 -> 63 s. Order kept, no two old values merge.
- **Stamina x .7** ("SKILLS should cost 30% less STAMINA"), rounded to the whole number: `cpdata.js sta` (5-15, ultimates 31; 10 distinct amounts,
  was 15) and `campsta.js staCostOf` for any other skill (STA_SKILL_MUL). Pool and regen unchanged (120 + 4.5 a chapter; 3.5-5.3 / s in a fight).
  `tests/camp_stamina.mjs`: from a full bar a typical card (7) gives 19 casts (L10) / 25 (L20) / 35 (L36), 11-21 s of casting, then ~one every 2 s.
- **The roll** costs half: 11 (mastery 14), `attackfeel.js rollCost(stance, camp)`.
- **No charged blow** (the held strike): `main.js g.chargeGate = () => false` in the campaign (as online for anyone but the archer); a held
  press strikes on, blow after blow. The guard stays where it was: right mouse button / its key (L) / LT; in the campaign she cannot step while it is up (she turns).
- **A blow ends the run**: she walks through a blow (as before) and for .7 s after it (`entities.js CAMP_ATK_WALK`), then the run comes back.
- **Dialogue**: in a scene where someone speaks the weapon is on her back even in a fight, until the scene ends (`main.js sceneTalk`).
- **Balance**: `CHECK=1 tests/camp_ttk2.mjs` (the model reads the new cd / sta and the roll's 11): the CP skills' share of a boss fight goes from
  17-32% to 34-56% and every HERO fight is ~30% shorter (Kampe 4.0, Echo 3.68, ch5-13 3.9-4.95, ch19 6.4, Zeus 13.9 min): 15 checks fail. NOT
  re-fitted: lowering the model's cast frequency alone cannot bring them back (at half the casts Kampe 4.79, Echo 4.68 min); the fix is boss HP
  (`campttk.js BOSS_K`, the test's kFor: about x1.4-1.75), left for Roy / the coordinator.
- **Balance re-fitted (Roy 06.12, CAMPAIGN ONLY, branch `bosshp`):** boss HP raised to the old lengths, `campttk.js BOSS_K` = the test's kFor (was -> now):
  kampe 5.62 -> 7.89, isleEcho 7.08 -> 10.71, c5 6.41 -> 9.74, c6 5.82 -> 9.06, c7 6.19 -> 9.87, c8 5.95 -> 9.34, c9 7.1 -> 11.22,
  c10 7.04 -> 11.14, c11 6.96 -> 10.9, c12 6.67 -> 10.78, c13 6.73 -> 10.84, c14 6.12 -> 9.53, c15 11.45 -> 17.66, c16 9.63 -> 14.31,
  c17 11.12 -> 16.55, c18 9.16 -> 13.45, c19 9.18 -> 13.3, c20 14.51 -> 21.08 (x1.40-1.75). HERO fights are back on target (Kampe 5.0,
  Echo 5.5, ch5 6.01 .. ch19 9.49, Zeus 20 min; the skills' share 41-54%), MORTAL / DEMIGOD / TITAN follow (ch19 6.0 / 10.33 / 11.35,
  Zeus 12.8 / 21.82 / 24.08). Regular monsters, skills, stamina, the test and online untouched; online hash 1433092162 = master.
  `CHECK=1 tests/camp_ttk2.mjs` 197/0.

| id | name | role | cd s (old -> new) | sta (old -> new) |
|---|---|---|---|---|
| CP-001 | Charge | MOBILITY | 6 -> 4 | 7 -> 5 |
| CP-002 | Hearthguard | BUFF | 20 -> 14 | 15 -> 11 |
| CP-003 | Pilgrim's Cleave | AOE | 9 -> 6.5 | 12 -> 8 |
| CP-004 | Kampe's Sting | BOSS | 16 -> 11 | 10 -> 7 |
| CP-005 | Echo's Refrain | BUFF | 28 -> 19.5 | 16 -> 11 |
| CP-006 | Houndbreaker | BOSS | 12 -> 8.5 | 13 -> 9 |
| CP-007 | Tide Reversal | AOE | 12 -> 8.5 | 12 -> 8 |
| CP-008 | Mirror Verdict | UTILITY | 20 -> 14 | 15 -> 11 |
| CP-009 | Labyrinth Thread | UTILITY | 15 -> 10.5 | 13 -> 9 |
| CP-010 | Styx Passage | MOBILITY | 9 -> 6.5 | 9 -> 6 |
| CP-011 | Threefold Roar | AOE | 18 -> 12.5 | 16 -> 11 |
| CP-012 | Oath of the Furies | BOSS | 17 -> 12 | 14 -> 10 |
| CP-013 | King's Boundary | BUFF | 26 -> 18 | 16 -> 11 |
| CP-014 | Floodborn Mercy | AOE | 18 -> 12.5 | 16 -> 11 |
| CP-015 | Sentinel's Lesson | BUFF | 24 -> 17 | 18 -> 13 |
| CP-016 | Hermes' Relay | MOBILITY | 12 -> 8.5 | 10 -> 7 |
| CP-017 | Forge of Unmaking | AOE | 20 -> 14 | 18 -> 13 |
| CP-018 | Unbroken Vow | BUFF | 32 -> 22 | 19 -> 13 |
| CP-019 | War Without Witness | AOE | 22 -> 15.5 | 21 -> 15 |
| CP-020 | Broken Chain | BOSS | 18 -> 12.5 | 17 -> 12 |
| CP-021 | The Last Fire | ULTIMATE | 75 -> 53 | 45 -> 31 |
| CP-022 | Emberstride | MOBILITY | 8 -> 5.5 | 9 -> 6 |
| CP-023 | Cinder Fan | AOE | 12 -> 8.5 | 13 -> 9 |
| CP-024 | Helios Needle | BOSS | 12 -> 8.5 | 15 -> 11 |
| CP-025 | Hestia's Mantle | BUFF | 25 -> 17.5 | 17 -> 12 |
| CP-026 | Ashen Vortex | UTILITY | 19 -> 13.5 | 15 -> 11 |
| CP-027 | Riptide Step | MOBILITY | 8 -> 5.5 | 8 -> 6 |
| CP-028 | Aegean Breaker | AOE | 12 -> 8.5 | 12 -> 8 |
| CP-029 | Nereid's Thrust | BOSS | 12 -> 8.5 | 14 -> 10 |
| CP-030 | Spring of Asclepius | BUFF | 25 -> 17.5 | 16 -> 11 |
| CP-031 | Undertow Well | UTILITY | 19 -> 13.5 | 14 -> 10 |
| CP-032 | Faultstep | MOBILITY | 8 -> 5.5 | 11 -> 8 |
| CP-033 | Titan's Quarry | AOE | 12 -> 8.5 | 15 -> 11 |
| CP-034 | Atlas Strike | BOSS | 12 -> 8.5 | 17 -> 12 |
| CP-035 | Gaia's Bastion | BUFF | 25 -> 17.5 | 19 -> 13 |
| CP-036 | Root of Olympus | UTILITY | 19 -> 13.5 | 17 -> 12 |
| CP-037 | Zephyr Blink | MOBILITY | 8 -> 5.5 | 7 -> 5 |
| CP-038 | Boreas Crescent | AOE | 12 -> 8.5 | 11 -> 8 |
| CP-039 | Anemoi's Lunge | BOSS | 12 -> 8.5 | 13 -> 9 |
| CP-040 | Aeolus' Breath | BUFF | 25 -> 17.5 | 15 -> 11 |
| CP-041 | Cyclone of the Isles | UTILITY | 19 -> 13.5 | 13 -> 9 |
| CP-042 | Thunderstep | MOBILITY | 8 -> 5.5 | 10 -> 7 |
| CP-043 | Forked Sky | AOE | 12 -> 8.5 | 14 -> 10 |
| CP-044 | Keraunos Pin | BOSS | 12 -> 8.5 | 16 -> 11 |
| CP-045 | Stormheart | BUFF | 25 -> 17.5 | 18 -> 13 |
| CP-046 | Ionian Storm Cage | UTILITY | 19 -> 13.5 | 16 -> 11 |
| CP-047 | Dawnstep | MOBILITY | 9 -> 6.5 | 10 -> 7 |
| CP-048 | Apollo's Prism | AOE | 13 -> 9 | 14 -> 10 |
| CP-049 | Solar Judgment | BOSS | 13 -> 9 | 15 -> 11 |
| CP-050 | Aegis of Dawn | BUFF | 25 -> 17.5 | 17 -> 12 |
| CP-051 | Elysian Chorus | UTILITY | 19 -> 13.5 | 15 -> 11 |
| CP-052 | Crown of Daybreak | ULTIMATE | 60 -> 42 | 44 -> 31 |
| CP-053 | Votive Echo | BOSS | 16 -> 11 | 17 -> 12 |
| CP-054 | Nyxstep | MOBILITY | 9 -> 6.5 | 11 -> 8 |
| CP-055 | Obsidian Rake | AOE | 13 -> 9 | 15 -> 11 |
| CP-056 | Thanatos' Point | BOSS | 13 -> 9 | 16 -> 11 |
| CP-057 | Night's Aegis | BUFF | 25 -> 17.5 | 18 -> 13 |
| CP-058 | Lethe Pool | UTILITY | 19 -> 13.5 | 16 -> 11 |
| CP-059 | Eclipse Dominion | ULTIMATE | 60 -> 42 | 45 -> 31 |
| CP-060 | Shade of the Unseen | BOSS | 16 -> 11 | 18 -> 13 |
  note; an ULTIMATE looks different, brighter". Of the three looks first shown he chose B (black marble and gold), then: "make the card look
  EXACTLY like the reference, simply in the colours / font of our game's design language", and "I love the big picture at the top: make the
  skill's icon bigger and without margins, so it flows; prepare a new illustration for each skill". Draft window only (start pick and gates);
  the K window is unchanged.
- **One look** (`js/divine/cards.js`; looks a and c and `CARD_STYLE` are gone, `?cardstyle=` is no longer read). All inline SVG + CSS built in
  code, no image files. The card is drawn in a 440 x 730 unit box and sized by `--ch` / `--cw` / `--u` on `#dpdraft` (height-led, so three fit
  side by side at 1280x720 and 1920x1080 with no scrolling; every length and font size is a multiple of `--u`, with pixel floors for text).
  Anatomy, as the reference: a shaped silhouette (`S`: a dome with a hoplite helmet in a laurel half-wreath under a crown of beads, notched
  shoulders, waisted sides, a shield-pointed foot with a temple between laurel sprays and scrolls); a thick bevelled metal band (`frame()`),
  Greek keys in the top corners and down the lower sides; a large round art window in a metal rim with a laurel branch up each side; a
  hexagonal cost gem on the window's lower right (the element's symbol + the STAMINA cost); the dark marble plate: the name (`--font-title`),
  a hairline with diamonds, the ribbon between two sprigs (role and element; pixel caps in English), Active and Passive with diamond bullets
  and the numbers lit in the element's colour, the numbers' row (label over value, stamina included), the mark / "New" / "Works with" / lock
  lines; behind: two cards fanned left and right (hidden under 900 px of height), a halo, wisps and sparkles in the element's colour.
  Palette: the game's (`--night`, the plum plate, `--bronze-dk` .. `--gold`, the hard dark outline). The element's colour (`--el`,
  `EL_LOOK`) drives the sky, the gem, the glow, the wisps, the numbers and the running light.
- **The picture**: `js/divine/art.js` `CP_ART['cp-NNN']` (generated by `tools/divine_art.py` from a folder of square `cp-NNN.png`, WebP data
  URLs at 288 px; empty for now). With an entry the window shows that illustration (cover, centred, clipped to the round window). Without:
  the skill's icon (`icons.js`) at a whole-number scale (`--ik`: 2 up to 900 px of height, 3, 4 from 1300 px; `image-rendering: pixelated`),
  enlarged past its own square border, screen-blended and faded at the rim into a drawn sky of the element (stars, a constellation, clouds,
  a temple on a hill). The icon's corner badge (the heal plus) falls outside the round window.
- ULTIMATE (role `ULTIMATE`: CP-021, CP-052, CP-059; `.dpslot.ult`): brighter gold (`dpGu`), a warm slab with rays, rays in the window, a
  WHITE marble plate with dark ink, two lights round the edge, a strong standing halo. The data also has `tier` (draft cards 1, 2, 4, 5)
  that would map to common / rare / epic / legendary; not used (only ULTIMATE was asked to differ).
- The back (`backSvg`): the same silhouette, frame, crest and foot; a round shield with the Medusa head of the game's icon (`art.js CP_EMBLEM`, from `launcher/app/icon.png`) in the two laurels,
  between two bands of keys.
- Flow (`draft.js showDraft`, unchanged): each card is a `.dpslot` (fan, halo, `.dpflip` = back + face, sparkles); the slots deal in (110 ms
  apart), then turn one after another (0.74 s each, 380 ms apart; an ultimate 1.1 s); a slot takes clicks / Enter only once it is face up (`.up`, from `animationend`, a timer as
  fallback); `#dpdraft.ready` when all three are up. One confirm button (`.go`, the game's gold button) is moved into the marked slot and sits UNDER
  the card (Roy: "the confirm needs to be under the card"; the row keeps room for it). Marked: the card lifts, its band lights (`.dplit`), its halo is full; the others are dimmed (`.dpdim`). Keys
  and pad as before (arrows / 1-3 focus, Enter / Space mark, Enter again or the button confirm; Esc does nothing).
  `prefers-reduced-motion`: no deal / flip / light / sparkle motion.
- Cost: the drawing is static SVG (painted once; its filters are small drop shadows and blurs). Only HTML layers animate, transform / opacity
  only: the deal, the flip, the light (a 300 px conic layer, scaled and turned, seen through a mask of the band), the halo's breath, eight
  sparkles; the dim, the band's light and the fan fade are opacity transitions. No per-frame JS. The 3D layers are dropped after the flip
  (`.up`); all of it goes with the element when the window closes.
- **The turn and the sounds (Roy 06.12: "did we give the card a proper animation, that it turns? ... a sound when they appear, when they
  turn, a selection sound ... this part must be really captivating"):** the turn (`cards.js` `dpflip` / `dpflipu`, 1700 px perspective) winds
  back a little, lifts off the table as it comes round, overshoots (10 degrees), rocks back and settles; as the face comes on, a flash of
  the element's light opens behind the card (`.dpburst`) and a glint crosses the face (`.dpglint`, again when the card is marked). An
  ULTIMATE lifts higher, turns slower, rocks twice, and its flash is gold, wider and longer, with rays. Confirmed (`#dpdraft.bye`, 0.47 s):
  the marked card rises in a flash, the other two fall away, the window fades, then the pick resolves. All transform / opacity, CSS only;
  none of it under `prefers-reduced-motion` (the window then closes at once).
  Sounds (`js/divine/cardsfx.js`, synthesized through `audio.js` `addSfx` / `sfxPlay`, on the sfx bus: the Settings' sound-effects volume
  and mute rule them; no files): `dp_open` (a swell and three rising strings; replaces the `inv_open` this window used), `dp_deal` (a
  whoosh and a thud per card, each a little higher), `dp_flip` (a sweep of air, then on landing a tap and a lyre note with a bronze ring:
  D, F sharp, A for cards 1, 2, 3), `dp_ult` (an ultimate lands: a run up the lyre, a low bell, a shimmer, a breath of choir), `dp_hover`
  (a very quiet tick: pointer onto a card, or focus by keys), `dp_mark` (two lyre notes and a bell; the interval is the element's,
  `MARK_INT`: fire a fifth, water a major third, earth a fourth set lower, wind a sixth, lightning a ninth, light an octave and a fifth,
  dark a minor third, neutral an octave), `dp_confirm` (a strummed D major chord over a low impact), `dp_leave` (a soft falling whoosh).
  One call per event (`cardSfx`), none per frame; `CARD_SFX_LOG` counts the calls (the test reads it). No deal / flip sounds under
  reduced motion (nothing is dealt or turned there).

## 10. The look of a cast, first pass (Roy 06.12; SUPERSEDED by section 11 on 07.12: kept as the record of what was replaced) (Roy 06.12: "improve how the skills actually look, really the animation ... at a high level"; CAMPAIGN ONLY)
Visuals only: no damage, hit time, range, hitbox, cooldown, stamina or target changed (`runtime.js` calls the recipes at the moments
the old effects were called).
- **Engine, `js/divine/vfx.js`**: 14 kinds of piece, 125 in all (`SIZES`: ring 22, wave 8, disc 10, fan 4, crescent 10, swirl 4,
  rays 5, crack 5, zig 6, beam 6, streak 12, spike 16, shard 14, dome 3), each made once at load with its own `pxGlow` material (the
  game's stepped five-tone glow, dithered fade; no new shader program, no texture). One updater animates the live ones from numbers on
  the piece's record: delay, life, place (fixed / thrown under gravity / following her or the foe / on the blade's tip / a speed
  line that drops a wake), size on an ease (out, back = pop with overshoot, in = gather), spin or camera-facing, a colour that
  cools, the tone lift, an opacity envelope. A busy pool hands over its oldest piece. Nothing is allocated per cast or per frame.
- **Recipes, `js/divine/vfxshapes.js`**: every cast has three beats. *Anticipation* (`castStart`): the element gathers at her feet
  (a closing ring, inward motes, a glint on the blade; more with the chapter's tier). *Release* (`aoe` / `boss` / `dash` / `buff` /
  `fieldOpen`): a bright core, the element's body, a soft outer ring, thrown particles. *Aftermath*: what the element leaves on the
  ground, fading over 1-2.5 s. Element identity (`EL`, `scar`): fire = embers and a scorch that cools from orange to ink; water =
  ripples and a pool; earth = spikes, thrown rock and a crack; wind = white crescents and a swirl; lightning = a forked bolt
  that flickers between three shapes, a white flash and a branded mark; light = rays and a gold star; dark = violet wisps drawn
  inward. Large flat pieces are laid on the terrain's slope.
- **Per shape**: dash = speed lines at both shoulders, a wake of chevrons and the element's marks, a burst on arrival; portal = the
  dash's look and a flash ring where she left; arc = a blade of light sweeping to its reach over a faint fan, the element thrown off its edge;
  triple = three cuts, each wider and hotter; wave = a crest, a second behind it, the wet ground after; spiral = arms of water
  turning round her; anvil = a hammer of fire falling on a rune anvil each tick; phalanx / spikes = rock rising with an overshoot,
  holding, sinking; bolt = a forked sky bolt on the first foe, smaller ones on the others; prism = a crystal's flash and three
  lances; shield = a ward that pops out and holds; ring = three echo rings; dome = the boundary's line and flash; knot = two
  crossed rings turning; halo = a halo and a mantle (fire) or small bolts (lightning); fountain = a column and thrown water;
  wings = two wings of air and falling feathers; mark = a turning star and crossed blades over the foe; fang = two burning teeth
  closing through the foe; chains = hoops of wind tightening tick by tick; chainbreak = the last cut throws links and splinters;
  beam = a lance from blade to foe and a star where it strikes; spear = a thrown spear with rings of air on its path; hammer = a
  heavy blow, broken ground and two aftershocks; sun (boss) = a column from the sky, wider each tick; mirror = panes of light
  beside the foe; maze = a thread on the ground; vortex = two layers of spiral arms, a pull ring each tick; roots / cage /
  fountain (field) = roots through the ground / posts of light on the ring / a soft column over a turning star.
- **Ultimates** (sun CP-021 / CP-052, dome CP-059): a longer build-up, the game's own shake / hit-stop / slow motion on the first
  and the last tick (`g.shake`, `g.hitstop`, `g.slowmo`: the calls `camphit.js` uses; no new time effect), a longer afterglow. The
  large translucent pieces are few and short (the release only).
- **The blade's trail**: one `g.cfx.trail` per cast (the engine's weapon trail, as a sword swing has); `?cptrail=0` casts without it.
- **Warm-up**: `installDivine -> warmFx -> VX.warm()` makes every pool at load and shows one piece of every geometry far under
  the ground for 2.5 s, all but see-through (`fxrun.js` draws a geometry by itself the first time it sees it; without this the
  first cast of a session was a draw per piece for a frame, +30 on the first arc), and warms `fxrun.js`'s batched material, so a
  first cast compiles nothing and is one run.
- **Cost** (measured, `tests/divine_vfx.mjs`, 960x600, high tier): see CHANGE_LEDGER 2026-12-06 "Divine Paths: the look of a cast".
- **Not done**: no new pose for Val (`models.js` poses untouched), no scene light flash (ground flash discs only).
- **Test**: `tests/divine_vfx.mjs` casts all 60 once: no page error, live pieces back to 0 after each cast, pieces made <= 125, the
  peak draw calls of the world view <= 100.

## 11. A cast drawn like an ONLINE skill (Roy 07.12: "the skills don't look, in animation, like the ONLINE ones ... more realistic"; CAMPAIGN ONLY)
Visuals only: no damage, hit time, range, hitbox, cooldown, stamina, target or duration changed (`CHECK=1 tests/camp_ttk2.mjs`
unchanged). ONLINE is untouched: its modules are only imported and called.
- **What online had and the campaign lacked** (frame strips, same camera, same foes: `shots-0712/anim/anim-*.png`):
  1. the soft glow machinery of `js/skillsv4/glow.js`: a crisp crescent that SWEEPS with the swing, a beam, a ring wall, and sparks
     / smoke / ground light as particles with a velocity, gravity and a motion trail that land on the ground, all in ONE draw; a
     real lamp flash. The campaign drew flat stepped shapes (rings, discs, spirals, fans, columns) that grow and fade in place;
  2. no 2D layer on a cast: an online v4 cast skips `fx2d.js`; a campaign cast stacked the rune ring and pixel motifs on top;
  3. the body: the pose set is the same (`models.js skillPose`), but the campaign played ONE pose once per cast whatever the skill
     did (three blows during one swing; a thrust, a rising cut and a mark were all the overhead chop; a buff had no pose);
  4. restraint: an online stroke is sized to the blow and gone in .2-.6 s.
- **Body, `js/divine/choreo.js`** (new): per shape a row list `[from, to, pose, a, b, cut]` over the cast's own time; `runtime.js
  castOf` calls `CH.pose` from the cast's tick, which rewrites `p.anim.skill.id / .t` in place (entities.js sets it just before the
  tick; nothing allocated, `models.js` untouched). `a > b` plays a pose backwards (the backhand return cut, the rising cut). The
  stroke of each blow sits on the blow's own tick. A BUFF (cast on the move, no cast pose) gets its pose on her arms and torso
  for .7 s while her legs keep walking (`CH.upper`), never over a swing, a roll or another skill.
- **Light, `js/divine/glowfx.js`** (new): the campaign's pooled way of calling `glow.js`: 6 crescents, 6 beams, 4 walls made once
  from `glowSamples` (the same three programs), animated as `glowArc / glowBeam / glowWall` animate theirs (plus a hold, a spin,
  a follow); every particle through `emit` into the shared draw from one scratch record; `lamp` for a flash (at .28 of the online
  strength: the campaign's pale ground whites out otherwise); `blade()`: a ribbon of glows on the blade's real edge path each
  frame it strikes (`models.js edgeAt`), 0 draws (the engine's trail mesh on a cast, 6 draws, is no longer used). Warmed at
  install (`GL.warm`: `compileAsync` of the three pieces and the particle draw).
- **Ground pieces, `js/divine/vfx.js`**: kept on merit, 5 kinds, 51 pieces (disc 10, crack 5, zig 6, spike 16, shard 14): the
  scorch and its cooling cracks, the pool, rock spikes, flying shards, the forked bolt. Removed: ring, wave, fan, crescent, swirl,
  rays, beam, streak, dome (74 pieces) and their helpers.
- **No 2D layer on a CP cast**: `installDivine` wraps `g.fx2d.cast` / `.hit` on this page for CP ids / CP blows only.
- **Per shape** (pose sequence -> light):

| shape (role) | body (`choreo.js`) | light (`vfxshapes.js`) |
|---|---|---|
| dash, portal (MOBILITY) | `dash`: in, the lunge held blade-first, out | band of light and speed streaks along her way, element trail every .55 m, dust at the push-off; stops into a crescent (portal: a ring wall where she leaves) |
| arc (AOE, 1 or 3 ticks) | `sweep`; three ticks: across, backhand (sweep run back), across | a crescent per tick in the cut's direction, sparks off its edge, hit flares, ground mark |
| wave | `sweep` across, held, back | crescent low over the ground, streaks of water running out, drops, mist, wet ground |
| triple | `sweep`, backhand, then `smash` | two crescents, then a vertical one and a ground impact with scorch |
| prism, sun (BOSS) | `smash` and held | prism: a lance (beam) per tick left / middle / right; sun: a chop and a ray from the sky per tick, wider each |
| bolt, cage | `summon`: blade raised | sky beam + forked bolt + flash + scorch; cage: a standing wall of light |
| spikes, hammer, maze, roots, anvil | `slam`: the blade driven into the ground on the first tick | rock rows / broken ground / thread of light with pegs / roots / a burning rim with a falling ray per tick |
| fang | `smash`, raised again, `smash` | two vertical crescents, the second with two fangs of rock and a scorch |
| chainbreak | `smash` run backwards (a rising cut), `sweep`, backhand | vertical rising crescent, two crescents, the last throws links and sparks |
| chains | `sweep` | a crescent, then a band of wind round the foe per tick |
| mark | `chargeHold` (blade drawn back), `dash` lunge | the thrust's line through the foe, a mark burning over it |
| beam | `chargeHold`, lunge, two more thrusts | a ray from the blade through the foe per thrust, wider each, sparks driven out behind |
| spear | `throw` overhand x3 | a streak crossing the gap with a thin beam, burst on the foe |
| mirror (BOSS) | `chargeHold`, `sweep` held | her crescent, then its echo from each side of the foe |
| vortex, spiral | `whirl`, two turns | bands of the element wheeling (field: for its life; spiral: round her), drops thrown off |
| fountain, mirror (UTILITY) | `rise` / `sweep` | a standing ray with rising motes / a pane of light |
| phalanx | `summon`, then `throw` (the blade pointed ahead) | ranks of stone spears advancing |
| sun, dome (ULTIMATE) | `ult`: raised, held, brought down on the first pulse / `summon` | a wall of fire to the full reach, a sun's glow overhead, pulses, rays on foes / a standing wall of night, rings closing inward |
| shield, ring, dome, knot, halo, fountain, wings (BUFF) | upper body: `aegis` / `thunder` / `summon` / `sweep` / `chargeHold` / `thunder` / `rise` | a ring wall round her / three ground rings / a wall to its reach / two crossing bands / a climbing mantle / thrown water / two wings of air |

- **Elements** (same pieces, recoloured, own matter): fire sparks + rising embers + dark smoke + scorch; water heavy drops + mist
  + ripples; earth rock + dust + cracks (its light is amber: brown does not read as light); wind fast thin sparks + pale motes;
  lightning forked bolt + very fast sparks + flash; light flares + rising motes + warm ground light; dark slow violet smoke + matter
  drawn inward. **Tier** (chapters 5 / 9 / 13 / 17): thicker stroke (`GL.tierK`). **Ultimates**: larger, a lamp, the engine's own
  shake / hit-stop / slow motion as before.
- **Cost and tests**: CHANGE_LEDGER 2026-12-07.

## 12. The showpiece: The Last Fire (CP-021) big and real-looking (Roy 07.12: "it has to look like that [the 06.12 ultimate], only the graphics need to look more real"; one skill first, the rest after he confirms; CAMPAIGN ONLY)
- **Direction:** the SCALE, LENGTH and EXAGGERATION of the 06.12 look (section 10), drawn with real-looking matter instead of flat
  stepped shapes. Section 11's restraint (online's ".2-.6 s and gone") does not apply to the campaign.
- **Fire** is `js/divine/flames.js`: one instanced draw of flame tongues (see its header). A big form is MANY small flames: a ring on
  the reach, a three-armed spiral, a column, a front running out, a pillar's fire. `vfxshapes.js` `flame()` places one.
- **The cast** (`vfxshapes.js` `lastFireRise` at the cast's start, `lastFireTick` on each of the 6 ticks, `lastFireStep` every frame
  of the 8 s): build-up, blow, dominion, pulses, end; the body is `choreo.js` `lastfire` plus the leap (`LEAP`, `Player.fxLift`).
- **Budget:** +10 draws at the peak; 1536 flames and glow.js's 3072 particles at most; one stream record, nothing per frame allocated.
- **Not yet done:** the other 59 skills (they are as section 11 left them) wait for Roy's word on this one. (Done 08.12: v3 below.)
- **v2 (Roy 07.12: "it has to LOOK LIKE the exaggerated version, with the GRAPHICS of the new one"):** the cast is now the 06.12
  strip's composition, form for form (vortex, ring of flames, columns, shock rings, sun, widening ground ring and star, cracked
  scars), each drawn as fire; the table is in `vfxshapes.js` above `lastFireRise`. `flames.js` gained two ground pieces: `vortex`
  and `scorch` (pool of 8). The 8 s field of fire of the first showpiece is gone; the build-up stream is `RISE`, the calm dominion
  `lastFireStep`.
- **v3, all the skills (Roy 08.12: "it looks good, run on all the skills, this is exactly the style we want"):** every one of the 31
  shapes is the 06.12 picture (git `e734d1f6`: its forms, radii, reach and moments; an ultimate fills the screen, a first-tier skill
  stays small) drawn in the real matter of the skill's element; The Last Fire is untouched. `flames.js` draws every element in the
  same one instanced draw (`EL_KIND`: the sheet's kind is `aS.w`; fire's code unchanged) and its two ground pieces in every element
  (uniform `uEl`; pool now 12). The vocabulary per element and the rule form for form are in the header of `vfxshapes.js`:
  water = sheets of water (deep body, foam crest, drops), wet ground and ripples; wind = twists of air (two teal ribbons), streaks,
  scoured dust; lightning = forked white-hot bolts that re-strike, a burn with blue cracks; earth = stone spikes, billows of dust,
  chips, cracked ground; light = tongues of radiance (white, gold, amber), seared ground lit gold; dark = tongues of shadow (ink heart,
  lilac rim), an ink pool with violet veins; neutral = pale dust and warm light. What stands for seconds is a stream record (pool 10,
  one updater). Nothing allocated per frame.
- **v4, the weak reads (review 09.12: every skill as clear as water, fire and dark):** light is amber-gold with a burnt-amber rim
  that covers (`flames.js` kind 5), a white heart, a bloom (`haloE`), a deeper seared ground (`uEl` 5), motes, sparks and ground
  rays that cover a little; Mirror Verdict gets a second, deeper pane, radiance standing along the turning pane and a sear; Unbroken
  Vow, Aegis of Dawn, Dawnstep, Elysian Chorus, Votive Echo their bloom / sear / shade. Aeolus' Breath's wings and Oath of the
  Furies' binding heavier (deep-teal feathers and hoops, more air). Stormheart's halo back to 06.12 size (mantle 1.15 m x 2.3 m,
  bolts 2.4 m round her). King's Boundary: its wall in night's deep tone and its held line drawn by low ink tongues (added violet
  read pink on sand). Same forms, sizes and timing; no number changed.
