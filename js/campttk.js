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
// Cost: one multiply per monster spawn; nothing per frame.
import { isOnline } from './mode.js';
import { CHAPTER_LEVEL } from './progress.js';
import { setStoryFloor } from './monsterdb.js';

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
  kampe: 4.65, isleEcho: 5.1,
  c5_hound: 7.4, c6_warden: 6.5, c7_oracle: 6.65, c8_asterion: 5.6, c9_charon: 7.4, c10_cerberus: 7.15, c11_erinyes: 6.2, c12_hades: 6.6,
  c13_deucalion: 6.5, c14_sentinel: 5.95, c15_hermes: 10.85, c16_colossus: 7.8, c17_hera: 10.35, c18_ares: 8.35, c19_eagle: 8.2, c20_zeus: 11.4,
};
// the HP factor of a monster as it spawns (entities.js): type, its level, whether it is a boss of any kind
export const hpK = (type, L, bossy) => (bossy ? BOSS_K[type] ?? 1 : regK(L));

// the chapters' floor (chapters 5-20: campaign/chapter.js C.lv, monsterdb.js baseLevelAt past chapter 4)
export const FLOOR = { first: 10, every: 3 };
export const floorFor = (n) => FLOOR.first + Math.floor((Math.max(5, n | 0) - 5) / FLOOR.every);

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

export function installCampTtk(g) {
  if (isOnline()) return;
  G = g;
  g.campHp = hpK;
  setStoryFloor(storyFloor, storyCap);
}
