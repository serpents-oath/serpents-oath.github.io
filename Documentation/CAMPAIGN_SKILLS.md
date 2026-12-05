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
  water, cliffs. Roll replacement hooks `main.js` where `ctl` is built (free control only: never in a cutscene).
- **Guard/dodge events**: `g.onPlayerHurt(amount, blocked)` (a blow on the shield), `g.onPlayerDodge(dir)`.
- **Story flags per chapter**: `story.js CHAPTERS` prologue, ch1..ch20; beats in `story.done` (`c1_*`..`c4_*`, chapters 5-20
  `c{n}_end` at the end, `js/campaign/chapter.js`); `Story.run` advances `ch` after each chapter function returns.
- **First boss**: chapters 1-2 have NO boss (road fights with hounds and shades; the giants are scenery). Chapter 3 holds the Hades
  trial (`c3_hades`, scripted: he is warded and ends it after 40 s) and **Kampe (`c3_kampe`), the first real boss, end of chapter 3**.
  So the spec's default holds: **19 gates, before chapters 2..20** (the first, mobility only, when chapter 1 is done).
- **Save**: one record per slot (`save.js`, `main.js saveRecord`); added `record.divine` (state.js). Hero keeps `skills/slots/ult`.
- **Skills window**: `ui.openSkills` showed branch tabs incl. the Path of Ascent (96 catalog skills, `skillcat.js`) = the "section of
  ~96 at the end". In the campaign K now opens the Divine Paths window (`js/divine/draft.js openPaths`); the old window is online only.
- **Shops**: temples sold `campv4data.js LESSONS`, wandering traders one skill (`shops.js`). Campaign now sells none.

## 2. The system (stages 2-3)
Files: `js/divine/cpdata.js` (generated from the JSON + Hebrew), `registry.js` (ids, names, REWARDS binding), `picker.js` (offers),
`state.js` (save state, loadout, migration), `runtime.js` (cast/marks/passives/roll/chapters/bosses), `draft.js` (draft cards, window).
Icons: `assets/skills/divine/cp-001..060.png` (the package's 256 px prototypes, unchanged; replace at the same name).
Hooks: `main.js` (install, saveRecord, dodge, K window), `story.js run` (chapterDone), `shops.js` (no skills), `campaign/cboss.js`,
`boss.js`, `isle_foes.js` (`g.onBossMove`, look only).

- Loadout: 5 active (keys Q E R X Z = hero slots 0 1 2 4 5) + mobility (roll key) + 4 passive sockets; a passive works only in one of
  the ten places. Changes only at a safe moment (no fight, no scene, alive).
- Stamina per skill (`cpdata.js sta`): 6 + 2.2 x coef + .35 x cd; buffs 10 + .3 x cd; ultimates 40 + cd/20. Cooldowns as the spec.
- Marks 6 s (one base + one overlay), reactions +12% with a shared 6 s per-target ICD, bonus groups max-per-group, +35% cap.
- Picker: hard rules + bounded feasibility lookahead (6 adversaries, memoised); throws DesignBug rather than break a hard rule.
- Legacy saves: Charge + the reward of each completed chapter; missed picks one at a time at the next safe moment.
- Dev start `?story=chN`: earlier chapters done, their picks auto-made (first card) unless `?dpui=1`.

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
- Passive bonuses apply to CP skill hits (basic blows are not "direct attacks" here); "perfect dodge" = a roll while a foe within 5 m
  is winding up or striking; "left a damage zone" = 2 s without a blow after one.
- Open for Roy: keep RISE?; CH01-04 reward names; art is the package's prototype icons; VFX are the existing procedural kit.
