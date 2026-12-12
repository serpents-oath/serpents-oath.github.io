// Roy 04.12 (CAMPAIGN ONLY): how long a fight lasts, and where the monsters' levels sit along the story.
//   "As for the monsters' strength there is no strict rule: about 5-7 blows for each monster at the character's level. A boss
//    about 5-10 minutes depending on its level, the stronger the boss the longer, although you are higher too (and you have more
//    skills). The game's last boss I would make 20, because it is the last. And of course it depends on the difficulty chosen."
//   "But everything must make sense: at about level 12 I reach Medusa's island (say) because it is the next quest of the story,
//    and every monster there is level 30. The monsters' places and levels must make sense. Again, campaign only."
// main.js installs this only when the game is not online (installCampTtk); ONLINE never sets g.campHp nor the story floor, so
// every hook below is an identity there. Measured by tests/camp_ttk2.mjs (the before / after tables are in the ledger).
//
// HIT POINTS (entities.js Enemy constructor, once at spawn, before the tier's boss factor campdiff.js hpK):
//   a regular monster (not a named boss)  x REG_K by its level: a monster of her level falls in about 6 blows of the basic chain on
//                                         HERO to the campaign weapon of her chapter (campgear.js, unchanged: Roy 27.11's ladder
//                                         stays); MORTAL / TITAN follow by their own outgoing factor (campdiff.js, unchanged)
//   a chapter boss                        x BOSS_K[type]: the fight's length on HERO by the stated fight model of the test (her
//                                         blows half the time, her skills paid in stamina): Kampe 5 min, Echo 5.5, chapters 5-19
//                                         6 -> 9.5, the last judge (chapter 20) 20
//   anything else (the Kraken, Hades' trial, the world's giants, knights, roamers, cave keepers that are bosses): as it was
// LEVELS (where the story sends her; tests/pacing_sim.mjs: about level 10 at the end of chapter 4 on the story alone):
//   chapters 5-20 (campaign/chapter.js C.lv): her foes follow her level from the chapter's floor floorFor(n) = 10, rising one
//   level every three chapters to 15 at chapter 20 (it was a flat 14 from chapter 5: a level-10 hero met level-15 foes and a
//   level-15 boss at once). The overworld's story floor past chapter 4 (monsterdb.js baseLevelAt) is that same floor of the chapter
//   she is in, not 14: the land's own rise away from Elaia still shows above it (the far places stay dangerous, as they were).
//   Chapters 1-4: the story's road (the Valley of Heroes, the Acheron) is held to ROAD.cap while the story sends her along it.
// Roy 05.12 (CAMPAIGN ONLY): "Let's just drop the levels in the campaign, they are not relevant. Every chapter the character
//   should grow a little stronger, and the weapon she gets is necessarily better than the one before. The weapons you can buy:
//   let them follow the end of a chapter, not a level (buyable only after finishing chapter 9, say). The same for the sets.
//   You can keep the monsters' levels, it is cute: then you know how strong you are although you have no level."
//   POWER       Val has no level and gains no EXP (main.js giveExp, ui.js: no level, EXP bar, level-up or EXP number anywhere).
//               Inside, her level is POWER[the chapter she is in], so every formula of the game (her health, power and guard:
//               pacing.js / rpg.js CAMP_GROWTH; the attuned campaign weapons and sets: campgear.js) reads it as before. It rises
//               every chapter: 1 in the prologue, 3 / 5 / 8 / 10 in chapters 1-4 (where the story alone took her before:
//               tests/pacing_sim.mjs), then one a chapter to 26 in chapter 20. syncPower sets it (2 Hz, an integer compare).
//   GATES       a level requirement N is the first chapter whose power reaches N (chapterFor): the campaign's weapons and sets
//               (campgear/data.js lvl = POWER[their chapter]), the town quests; every such text reads "Unlocks after chapter N"
//               (reqword.js). The skills: see SKILLS below.
//   OLD SAVES   her level becomes her chapter's power; a save whose level was higher keeps it as legacyLevel (rpg.js), so what she
//               owned and could wield stays usable. Nothing is taken away.
//   MONSTERS    keep their level on show: the chapter foes stand at her power (+1, the boss +1, the last judge +2: floorFor).
//   TITAN       the chapter bosses' fight on TITAN is about 1.25x HERO's (the last judge about 25 minutes, not 44): TITAN_BOSS.
//   DEMIGOD     (coordinator 05.12, Roy's leftovers) between HERO and TITAN for every chapter boss (the last judge about 22 min):
//               TIER_BOSS.demigod over the tier's own boss factor (campdiff.js, unchanged).
//   PAST 26     a requirement over the last chapter's power (a town quest, a find, a piece) opens once chapter 20 is done
//               ("Unlocks after chapter 20"): syncPower sets H.storyDone, rpg.js gateLevel opens every gate.
// Roy 05.12 (CAMPAIGN ONLY): "Did you sort out the skills? So there is logic in how she gets them, not 5 skills at the start all
//   locked to level 10 as now. The skills must follow CHAPTERS too, like the other items."
//   SKILLS      each campaign skill has its own chapter (campv4data.js GIFTS / LESSONS ch): a gift of the story or a quest is the
//               chapter it is given in (a quest: the chapter its level opens, chapterFor), usable the moment she gets it; a temple
//               lesson opens with its chapter (spread over chapters 4-20 between the gifts, about one new skill a chapter). No
//               campaign skill carries a level lock any more: what she owns she can use (old saves too); the temples sell a lesson
//               from its chapter on (skill.unlock = chGate(ch), its text "Unlocks after chapter N" by reqText).
//   Roy 05.12 (DIVINE PATHS, js/divine/): the campaign's skills are now the 60 CP skills (a chapter's reward, a draft pick at each
//               gate); the v4 table above is no longer installed in the campaign. BOSS_K re-fitted for them (below).
// Cost: one multiply per monster spawn; nothing per frame.
import { isOnline } from './mode.js';
import { CHAPTER_LEVEL } from './progress.js';
import { setStoryFloor } from './monsterdb.js';
const L = (he, en) => ({ he, en }); // (text.js's L, without its imports)
import { setReqWord } from './reqword.js';

// ---------------------------------------------------------------------------------------------- Roy 05.12: no levels
// her hidden power in each chapter (0 the prologue .. 20): strictly rising, so a level gate is a chapter gate
export const POWER = [1, 3, 5, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26];
export const LAST_CH = POWER.length - 1;
export const powerFor = (n) => POWER[Math.max(0, Math.min(LAST_CH, n | 0))];
// the first chapter whose power reaches level L (LAST_CH + 1: past the story)
export const chapterFor = (L) => { for (let c = 0; c <= LAST_CH; c++) if (POWER[c] >= L) return c; return LAST_CH + 1; };
// the requirement (a level) of something that opens in chapter n: that chapter's power; past the last chapter (a quest after the
// story, campv4data.js ch 21): one over it, so it reads "Unlocks after chapter 20" and opens once the story is done (rpg.js gateLevel)
export const chGate = (n) => ((n | 0) > LAST_CH ? POWER[LAST_CH] + 1 : powerFor(n));
// a requirement of level n in words: the chapter after which it opens
export const reqText = (n) => {
  const c = chapterFor(n);
  if (c <= 0) return L('פתוח מההתחלה', 'Open from the start');
  if (c === 1) return L('נפתח אחרי הפרולוג', 'Unlocks after the prologue');
  if (c > LAST_CH) return L(`נפתח אחרי פרק ${LAST_CH}`, `Unlocks after chapter ${LAST_CH}`); // (past the last chapter's power: open once chapter 20 is done, rpg.js gateLevel)
  return L(`נפתח אחרי פרק ${c - 1}`, `Unlocks after chapter ${c - 1}`);
};
// the same, short (the skills window's chip): the chapter it opens in
export const reqChip = (n) => {
  const c = chapterFor(n);
  if (c <= 0) return L('מההתחלה', 'Start');
  if (c > LAST_CH) return L(`אחרי פרק ${LAST_CH}`, `After ch. ${LAST_CH}`);
  return L(`פרק ${c}`, `Ch. ${c}`);
};
// TITAN: the chapter bosses' HP over TITAN's own boss factor (campdiff.js, unchanged), so the last judge takes about 25 minutes
export const TITAN_BOSS = 0.56;
// the chapter bosses' HP by tier over the tier's own boss factor: DEMIGOD between HERO and TITAN (tests/camp_ttk2.mjs: every boss)
export const TIER_BOSS = { demigod: 0.74, titan: TITAN_BOSS };

// a regular monster's HP factor by its level (linear between the points; flat past the ends). The blows it was (campgear E): about
// 2.5 at levels 1-6, 2.1 at 10, 2.0 at 14, 1.8 at 16-20, 1.7 at 27-36
export const REG_K = [[1, 2.4], [6, 2.35], [10, 2.95], [14, 3.1], [16, 3.3], [20, 3.35], [27, 3.5], [36, 3.6]];
export function regK(L) {
  const T = REG_K; if (L <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) if (L <= T[i][0]) { const [a, ka] = T[i - 1], [b, kb] = T[i]; return ka + (kb - ka) * (L - a) / (b - a); }
  return T[T.length - 1][1];
}
// the chapter bosses (types: boss.js kampe, isle_foes.js isleEcho, campaign/chNN.js)
export const BOSS_K = { // (x its HP as the game makes it; tests/camp_ttk2.mjs prints the factor each needs for its target: kFor)
  // Roy 05.12: re-fitted to her chapter's power (11 .. 26 in chapters 5-20, the skills of the chapters she reached); was
  // kampe 4.65, isleEcho 5.1, c5 7.4, c6 6.5, c7 6.65, c8 5.6, c9 7.4, c10 7.15, c11 6.2, c12 6.6, c13 6.5, c14 5.95, c15 10.85,
  // c16 7.8, c17 10.35, c18 8.35, c19 8.2, c20 11.4
  // Roy 05.12 (skills by chapter): her skills now come with their chapters (the story's gifts from chapter 1, the lessons from 4), so
  // the bosses of chapters 3-13 re-fitted to the same lengths with the skills she holds there; was kampe 4.62, isleEcho 5.85, c5 7.07,
  // c6 6.43, c7 6.81, c8 6.9, c9 9.03, c10 9.12, c12 9.33, c13 9.47 (c11 and c14-c20 unchanged)
  // Roy 05.12 (DIVINE PATHS, js/divine/): her skills are the CP skills now (Charge, the chapters' rewards, the draft picks), which
  // deal a smaller share of a boss fight than the v4 skills did; every boss re-fitted to the same lengths; was kampe 7.29,
  // isleEcho 9.47, c5 8.58, c6 7.83, c7 8.37, c8 8.06, c9 9.74, c10 9.72, c11 9.64, c12 11, c13 11.23, c14 10.31, c15 19.47,
  // c16 16.39, c17 19.26, c18 16.02, c19 16.19, c20 24.28
  // Roy 06.12 (CAMPAIGN ONLY): skills 30% cheaper and faster (2eb588e4) shortened every boss fight by ~30%; HP raised to the old lengths (the test's
  // kFor); was kampe 5.62, isleEcho 7.08, c5 6.41, c6 5.82, c7 6.19, c8 5.95, c9 7.1, c10 7.04, c11 6.96, c12 6.67, c13 6.73, c14 6.12,
  // c15 11.45, c16 9.63, c17 11.12, c18 9.16, c19 9.18, c20 14.51
  // Roy 10.12: re-fitted to BOSS_MIN (3 .. 5 minutes, Zeus 15) from the 05-06.12 lengths (5 .. 9.5, Zeus 20): each x new / old minutes
  kampe: 3.32, isleEcho: 4.54, // (Roy 12.12: Kampe and Echo 30% less life than the 3 minute fit, 4.74 and 6.48)
  c5_hound: 5.62, c6_warden: 5.18, c7_oracle: 5.66, c8_asterion: 5.32, c9_charon: 6.38, c10_cerberus: 6.08, c11_erinyes: 5.91, c12_hades: 5.88,
  c13_deucalion: 5.91, c14_sentinel: 5.08, c15_hermes: 9.36, c16_colossus: 7.68, c17_hera: 8.74, c18_ares: 7.2, c19_eagle: 7.08, c20_zeus: 15.84,
};
// Roy 10.12 (CAMPAIGN ONLY): three separate dials, so each can be tuned alone.
//   1. CHAPTER DIFFICULTY: every chapter is 15% harder than the one before, compounding. A regular monster's strength is its HP x
//      its blow, so each of the two rises 1.15^(1/2) a chapter (CH_STEP): a chapter-10 monster is as it was, chapter 1 about half as
//      hard on each side, chapter 20 about twice (x14 in all from 1 to 20, against her own growth in power and health).
//   2. BOSS DIFFICULTY: every boss hits 15% harder than the boss before, compounding, in absolute blows: DMG_K below (fitted by
//      tests/camp_ttk2.mjs so the landed blows she can take fall 20 / 1.15 ^ rung, scaled by her own growth in health: 20 at Kampe, 5 at
//      Zeus). It is the blow only; its length is dial 3. (Merged with the Items thread's closed form, which anchored chapter 13 and
//      left the first bosses with no threat; one boss scale is kept.)
//   3. BOSS TIME: 3 to 5 minutes for a chapter boss on HERO, the stronger the longer (BOSS_MIN), Zeus 15 (a long fight with many
//      phases). BOSS_K below is fitted to these minutes by tests/camp_ttk2.mjs (kFor).
export const CH_STEP = Math.sqrt(1.15), CH_ANCHOR = 10;
export const BOSS_MIN = (ch) => (ch >= 20 ? 15 : 3 + 2 * (Math.max(3, ch) - 3) / 16);
const chNow = () => Math.max(0, G?.story?.chN?.() ?? 0);
export const chapterK = (n) => CH_STEP ** (Math.max(1, n | 0) - CH_ANCHOR); // a regular monster's HP factor and blow factor in chapter n
// the blow she takes, by its source (entities.js Player.damage, once, next to the difficulty tier's own factor): the chapter's dial for everything but a boss;
// a boss's blows are its own rung of the boss ladder (DMG_K below), fixed when it spawns, so the chapter dial never touches them
export const threatK = (cat) => (cat === 'boss' ? 1 : chapterK(chNow()));
// the HP factor of a monster as it spawns (entities.js): type, its level, whether it is a boss of any kind
// Roy 10.12: every monster 25% weaker: its hit points (a chapter boss's length is set by BOSS_K alone) and the blows it deals (entities.js g.campDmg)
export const WEAKEN = .75;
// Roy 10.12: the bosses' difficulty ladder (+15% a boss, compounding; tests/camp_ttk2.mjs prints the factor each needs): the blows of each boss, over WEAKEN
export const DMG_K = {
  kampe: 0.227, isleEcho: 0.223, // (Roy 12.12: a third of the ladder's blow, 0.68 and 0.67: the two first bosses hit three times softer, and strike faster)
  c5_hound: 0.974, c6_warden: 1.162, c7_oracle: 1.096, c8_asterion: 1.101, c9_charon: 1.42, c10_cerberus: 1.394, c11_erinyes: 1.504, c12_hades: 1.546, c13_deucalion: 1.715, c14_sentinel: 1.754, c15_hermes: 3.009, c16_colossus: 2.456, c17_hera: 3.925, c18_ares: 2.522, c19_eagle: 2.936, c20_zeus: 2.414,
};
export const dmgK = (type, bossy) => WEAKEN * (bossy ? DMG_K[type] ?? 1 : 1);
export const hpK = (type, L, bossy) => (bossy ? (BOSS_K[type] ? BOSS_K[type] * (TIER_BOSS[G?.camp?.id] ?? 1) : WEAKEN) : regK(L) * WEAKEN * chapterK(chNow()));

// the chapters' floor (chapters 5-20: campaign/chapter.js C.lv, monsterdb.js baseLevelAt past chapter 4): her power there
// (Roy 04.12 had 10 + one level every three chapters, under a level she earned; Roy 05.12: the chapter's power, 11 .. 26)
export const floorFor = (n) => powerFor(Math.max(5, n | 0));

let G = null, probeCh = null;
// the chapter she is in (story.js: 'ch5' ... while it runs; past the last one: 20)
const chapterNow = () => probeCh ?? Math.max(5, G?.story?.chN?.() ?? 5);
// (tests: the floor of chapter n for the overworld's levels; null back to the story's)
export const probeChapter = (n) => { probeCh = n; };
export const storyFloor = (stage) => ((stage | 0) >= 4 ? floorFor(chapterNow()) : CHAPTER_LEVEL[Math.max(0, stage | 0)]);
// chapters 1-4 walk her up the Valley of Heroes to the Acheron (story.js storySites): while the story is there the wild of those two
// places is held to about the level she has by the end of that chapter + 1 (tests/pacing_sim.mjs: 4, 6, 9, 10), so the valley no
// longer shows level 9-11 packs to a level-5 hero in chapter 2. Elsewhere, and from chapter 5 on, nothing is capped.
export const ROAD = { places: new Set(['heroes', 'acheron']), cap: [5, 7, 10, 12] };
export const storyCap = (x, z, stage, nearest) => { if ((stage | 0) >= 4) return Infinity; const R = nearest(x, z); return R && ROAD.places.has(R.regionId) ? ROAD.cap[Math.max(0, stage | 0)] : Infinity; };

// her level = her chapter's power (a save's higher level is kept as legacyLevel: what she could wield stays hers). Not with the
// developer's ?lvl= start or the MAX code (cheats.js noLocks), which set a level on purpose
const DEV_LVL = typeof location !== 'undefined' && new URLSearchParams(location.search).has('lvl');
export function syncPower(g = G) {
  const H = g?.hero; if (!H || DEV_LVL || H.noLocks || !g.story?.chN) return false;
  const P = powerFor(Math.max(0, g.story.chN()));
  H.storyDone = !!g.story.done?.has?.(`c${LAST_CH}_end`); // (the story is over: every gate opens, rpg.js gateLevel)
  if (H.level === P && !H.exp) return false;
  if (H.level > P) H.legacyLevel = Math.max(H.legacyLevel | 0, H.level);
  const up = P > H.level; H.level = P; H.exp = 0;
  if (up) { H.hp = H.maxHp; H.mp = H.maxMp; }
  return true;
}

export function installCampTtk(g) {
  if (isOnline()) return;
  G = g;
  g.campHp = hpK; g.campDmg = dmgK;
  g.campThreat = threatK;
  g.noLevels = true; g.syncPower = syncPower;
  setReqWord(reqText, reqChip);
  setStoryFloor(storyFloor, storyCap);
  let acc = 0; g.updaters?.push?.({ fn: (dt) => { if ((acc += dt) >= .5) { acc = 0; syncPower(g); } } });
}
