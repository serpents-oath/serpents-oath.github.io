// Round 33 (Roy's monster-ecology spec, r33-MONSTERS.md): the one place that knows about monsters as an ecology.
//   * META: every non-boss species (the new ones in species/list.js and the ones from before), with size class, size threat
//     factor, humanoidness, intelligence tier, combat role, aggression profile, grouping, level profile, abilities, leader
//     config, drops and the family / kind / size tags other systems read (AUDIO's sound profiles: T.family, T.kind, T.sizeClass).
//   * REGIONS: danger by travel distance from Val's birthplace (elaia: terrain.js PLACES, kind 'home', "Harbour town of Val and
//     Roye") over the real road graph plus sea crossings, blended with the authored danger table and kept rising along the way out.
//   * spawn tables per biome, pack levels with a seeded spread, one leader roll per group (mlevels.js rollLeader).
//   * dungeons: each cave's level band from its place, its species pool, its seeded per-visit levels, and its entrance sign.
//   * drops: species tables into the real inventory (weapons.js ITEMS + ITEM_BUILD icons, shops.js SELL prices), through one
//     reward call per death (main.js onEnemyKilled).
//     Roy 19.11 (ETC): the materials' and trophies' names and icon families are the "monster drops v1" files' (etc.js), on the
//     same ids; the five kinds registered after the catalog leave their rows' drops too (LATE).
// Hooks elsewhere are small: entities.js (level gate, night layer, leader, abilities, AI), main.js (registration, reward),
// spawner.js (tables, levels, leaders), interiors.js (dungeon levels), rpg.js (region level, weapon adequacy), pacing.js (night).
import * as THREE from './three.module.min.js';
import { SPECIES, SIZE, ROLE, INTEL } from './species/list.js';
import { PLANS, shade } from './species/kit.js';
import { FEATS, ABIL, abilityLevel, tryStart, step, end, updateZones, clearZones } from './species/abilities.js';
import { extraMoves, buffAura } from './species/patterns.js'; // Roy 20.11: the telegraph patterns and self-buffs over level 10
import * as AI from './species/ai.js';
import { leaderize } from './species/leader.js';
import { LEADER, NIGHT_MUL, NIGHT_EXP, nightStats, rollLeader, dungeonBand, dungeonLevel, rng, hashStr, playerVsMonster } from './mlevels.js';
import { PLACES, ROAD_PLAN, B, HALF as WORLD_HALF, zoneAt } from './terrain.js';
import { CaveSigns } from './species/signs.js';
import { CHAPTER_LEVEL } from './progress.js';
import { L } from './text.js';
import { COMMON as ETC_COMMON, ES as ETC_ES, GLOW_LV, sigName } from './etc.js'; // Roy 19.11 (ETC): the materials' and trophies' names and looks from the "monster drops v1" files
import * as CP from './cityprofile.js'; // Roy 09.11 (lvl51): the city-based monster levels (campaign: baseLevelAt, caves)

export const VAL_ORIGIN = 'elaia'; // valOriginCityId: PLACES.elaia is kind 'home', "Harbour town of Val and Roye"

// ------------------------------------------------------------------ families: where each lives
export const FAMILY = {
  farm: { name: L('חווה ושדות', 'Farmland'), biomes: [B.FARM, B.OLIVE, B.MEADOW] },
  forest: { name: L('יער', 'Forest'), biomes: [B.FOREST, B.PINE] },
  beach: { name: L('חוף', 'Beach'), biomes: [B.BEACH] },
  sea: { name: L('ים רדוד', 'Sea shallows'), biomes: [B.BEACH] },
  desert: { name: L('מדבר וספר', 'Desert and scrub'), biomes: [B.SCRUB] },
  mountain: { name: L('הרים', 'Mountains'), biomes: [B.ROCK, B.SNOW] },
  cave: { name: L('מערות', 'Caves'), biomes: [] }, // (the dungeons' own: see DUNGEON_POOLS)
  swamp: { name: L('ביצה', 'Swamp'), biomes: [B.MARSH] },
  ruins: { name: L('חורבות', 'Ruins'), biomes: [B.HEROES, B.GARDEN] },
  volcanic: { name: L('הר געש', 'Volcanic'), biomes: [B.VOLCANIC] },
  underworld: { name: L('השאול', 'Underworld'), biomes: [B.DARK, B.HEROES] },
  plains: { name: L('ערבות ודרכים', 'Plains and roads'), biomes: [B.MEADOW, B.ROAD, B.GARDEN] },
};
// the leader's title by body plan (or the old kinds' bestiary class)
const TITLE = {
  beast: L('מנהיג העדר', 'Alpha'), saurian: L('הזקן', 'Elder'), bird: L('שליט השמיים', 'Sky-Lord'), bug: L('אם הקן', 'Brood-Queen'), crust: L('שריון הגאות', 'Tide-Armoured'),
  fish: L('מלך השונית', 'Reef-King'), worm: L('הנחש הגדול', 'Great'), folk: L('המפקד', 'Chieftain'), golem: L('השומר הקדום', 'Ancient'), wraith: L('השליט', 'Lord'),
  blob: L('הלב', 'Heart-'), plant: L('השורש העתיק', 'Old-Root'),
  sky: L('שליט השמיים', 'Sky-Lord'), crawler: L('אם הקן', 'Brood-Queen'), sea: L('מלך השונית', 'Reef-King'), undead: L('האלוף', 'Champion'), construct: L('השומר הקדום', 'Ancient'),
  spirit: L('השליט', 'Lord'), myth: L('מנהיג העדר', 'Alpha'), giant: L('המפקד', 'Chieftain'),
};
// the leader's own move for the old kinds, by class (the new species name theirs: meta.lab)
const OLD_LAB = { beast: 'howl', sky: 'gust', crawler: 'cloud', sea: 'shell', folk: 'rally', undead: 'reinforce', construct: 'quake', spirit: 'phase', myth: 'trample', giant: 'quake' };

// ------------------------------------------------------------------ the species from before this round
// id: 'family size humanoidness intelligence aggression grouping role | material:chance ...'
const OLD = {
  hound: 'underworld medium 0 1 pack pack skirm | wolf_pelt:.3 m_fang:.25 m_ecto:.1',
  shade: 'underworld medium .7 2 aggressive solo caster | m_ecto:.45 m_cloth:.2',
  mimic: 'ruins medium .9 2 patrol solo tank | m_stone:.5 m_bronze:.25',
  wolf: 'forest medium 0 2 pack pack pounce | wolf_pelt:.35 m_fang:.25 raw_meat:.3',
  boar: 'farm medium 0 1 territorial herd charger | boar_tusk:.35 m_hide:.3 raw_meat:.45',
  harpy: 'mountain medium .5 2 aggressive band flyer | harpy_feather:.35 m_claw:.2',
  skeleton: 'underworld medium .9 2 aggressive band skirm | m_bone:.55 m_iron:.2',
  satyr: 'forest medium .8 2 opportunistic band skirm | goat_horn:.3 m_hide:.2',
  cyclops: 'mountain huge .8 1 territorial solo brute | m_eye:.12 m_hide:.4 raw_meat:.5',
  crab: 'beach small 0 0 defensive pack tank | m_shell:.45 m_pincer:.25 raw_meat:.2',
  serpent: 'beach large 0 1 aggressive solo brute | serpent_scale:.4 m_fang:.2',
  scorpion: 'desert medium 0 1 aggressive pair skirm | m_chitin:.4 m_venom:.3',
  stoneSoldier: 'ruins medium .9 2 patrol band tank | m_stone:.5 m_bronze:.2',
  centaur: 'plains large .8 3 territorial band ranged | m_hide:.35 m_cloth:.2',
  lostsoul: 'underworld small .6 1 aggressive swarm swarm | m_ecto:.4 m_soul:.03',
  thirster: 'underworld medium .8 2 aggressive pack skirm | m_bone:.3 m_ecto:.3',
  boneHoplite: 'underworld medium 1 3 patrol band tank | m_bone:.4 m_bronze:.3',
  erinys: 'underworld medium .8 3 aggressive solo flyer | m_feather:.3 m_ecto:.3',
  emberHound: 'volcanic medium 0 1 pack pack skirm | m_fang:.3 m_ember:.15 m_ash:.3',
  lampad: 'underworld small .8 2 aggressive pair caster | m_ecto:.4 m_ember:.1',
  sminthRat: 'farm tiny 0 0 opportunistic swarm swarm | m_hide:.15 m_fang:.1',
  corax: 'farm small 0 2 opportunistic swarm flyer | m_feather:.4',
  marathonBull: 'farm large 0 1 territorial solo charger | m_hide:.45 m_horn:.3 raw_meat:.5',
  gadfly: 'farm tiny 0 0 aggressive swarm flyer | m_chitin:.15 m_venom:.1',
  maenad: 'plains medium 1 3 aggressive band caster | m_cloth:.3 m_resin:.2',
  myrmex: 'farm small 0 1 pack swarm swarm | m_chitin:.35',
  dryad: 'forest medium .9 2 defensive solo caster | m_resin:.35 m_fiber:.4',
  arcadianBear: 'forest large 0 1 territorial solo brute | m_hide:.5 m_claw:.3 raw_meat:.5',
  ceryneianHind: 'forest medium 0 1 passive herd skirm | deer_hide:.45 m_antler:.25',
  lycan: 'forest medium .7 2 pack pack pounce | wolf_pelt:.35 m_fang:.3',
  strix: 'forest small 0 2 aggressive pair flyer | m_feather:.45 m_claw:.2',
  kallikantzaros: 'forest small .9 2 pack band swarm | m_cloth:.3 m_fang:.15',
  centaurBrute: 'plains large .8 2 aggressive band brute | m_hide:.35 m_iron:.2',
  teumessianFox: 'forest small 0 3 opportunistic solo skirm | m_hide:.4 m_fang:.2',
  gryphon: 'mountain large 0 2 territorial solo pounce | m_feather:.5 m_claw:.35',
  aethon: 'mountain medium 0 2 aggressive solo flyer | m_feather:.5 m_claw:.2',
  stoneborn: 'ruins large .7 1 territorial solo brute | m_stone:.55 m_crystal:.06',
  gegenes: 'mountain huge .8 1 aggressive solo brute | m_hide:.4 m_bone:.3',
  blemmyes: 'desert large .9 2 territorial band brute | m_hide:.35 m_cloth:.2',
  basilisk: 'desert small 0 1 territorial solo caster | m_scale:.45 m_venom:.3',
  sphinx: 'desert large .9 4 territorial solo caster | m_feather:.4 m_claw:.3 m_crystal:.1',
  boread: 'mountain medium .8 2 aggressive solo flyer | m_feather:.45 m_crystal:.08',
  khione: 'mountain medium .9 3 aggressive solo caster | m_ecto:.3 m_crystal:.12',
  hydraling: 'swamp large 0 1 territorial solo brute | m_scale:.5 m_venom:.35',
  lernaSnake: 'swamp tiny 0 0 aggressive swarm swarm | m_scale:.2 m_venom:.1',
  letoFrog: 'swamp small 0 0 defensive pack skirm | m_hide:.3 m_slime:.3',
  empusa: 'swamp medium .9 3 ambush solo ambush | m_ecto:.3 m_bronze:.2',
  lamia: 'swamp large .8 3 ambush solo ambush | m_scale:.45 m_venom:.25',
  triton: 'sea medium .9 3 territorial band skirm | m_scale:.35 m_shell:.2 m_pearl:.03',
  scyllaPup: 'sea medium 0 1 aggressive pack skirm | m_fang:.35 m_hide:.3',
  polypus: 'sea large 0 2 ambush solo ambush | m_ink:.45 raw_meat:.35',
  karkinos: 'beach large 0 1 territorial solo tank | m_shell:.55 m_pincer:.4',
  telchine: 'sea medium .7 3 aggressive band caster | m_bronze:.3 m_scale:.25',
  hippocamp: 'sea large 0 1 defensive herd charger | m_scale:.4 m_hide:.3',
  seaNettle: 'beach tiny 0 0 passive swarm swarm | m_slime:.3 m_venom:.15',
  hamadryad: 'forest huge .4 2 territorial solo brute | m_resin:.65 m_fiber:.6 m_spore:.2 m_crystal:.04', // v31 (hamadryad.js)
  siren: 'beach medium .9 3 ambush pair caster | m_feather:.4 m_pearl:.03',
  cetusWhelp: 'sea huge 0 1 aggressive solo brute | m_hide:.5 m_fang:.4 raw_meat:.6',
  laistrygon: 'mountain huge .9 2 aggressive band brute | m_hide:.4 m_bone:.35',
  khalkotauros: 'ruins large 0 1 territorial solo charger | m_bronze:.55 m_ember:.15',
  kourai: 'ruins medium 1 2 patrol pair caster | m_bronze:.4 m_crystal:.05',
  tripod: 'volcanic medium 0 1 patrol solo turret | m_bronze:.45 m_ember:.2',
  salamander: 'volcanic tiny 0 0 aggressive swarm swarm | m_scale:.3 m_ember:.08',
  enceladusBrood: 'volcanic medium 0 1 aggressive pack skirm | m_chitin:.35 m_sulfur:.3',
  chimeraWhelp: 'volcanic large 0 2 aggressive solo brute | m_hide:.4 m_scale:.3 m_ember:.2',
  keres: 'underworld small .7 2 aggressive pair flyer | m_ecto:.4 m_feather:.2',
  vrykolakas: 'underworld medium .9 2 aggressive solo brute | m_bone:.3 m_ecto:.3 m_cloth:.2',
  gorgonite: 'ruins medium .9 3 territorial solo caster | m_scale:.4 m_stone:.3',
  boneArcher: 'underworld medium 1 3 patrol band ranged | m_bone:.45 m_iron:.2',
  heroWraith: 'underworld large 1 3 patrol solo brute | m_ecto:.45 m_bronze:.35 m_soul:.08',
  spiderling: 'cave tiny 0 0 aggressive swarm swarm | m_silk:.2',
  arachne: 'cave large .8 3 ambush solo caster | m_silk:.55 m_venom:.35',
  nykteris: 'cave tiny 0 0 aggressive swarm flyer | m_hide:.1',
  ladonWhelp: 'plains large 0 2 territorial solo brute | m_scale:.5 m_venom:.2',
  goldenRam: 'plains medium 0 1 defensive herd charger | wool:.5 m_horn:.3',
  lotusBloom: 'plains medium .2 0 passive pack turret | m_fiber:.4 m_spore:.3',
  orthrus: 'plains large 0 2 pack solo pounce | m_fang:.4 m_hide:.4',
  typhonling: 'volcanic large .3 2 aggressive solo brute | m_scale:.4 m_ember:.25',
  stymphalian: 'swamp small 0 1 aggressive swarm flyer | m_feather:.4 m_bronze:.15',
  minotaurKin: 'ruins large .8 2 aggressive solo charger | m_horn:.4 m_hide:.35',
  kouretes: 'ruins medium 1 3 patrol band skirm | m_bronze:.35 m_cloth:.2',
  amphisbaena: 'desert small 0 1 aggressive pair skirm | m_scale:.45 m_venom:.25',
  scolopendra: 'cave medium 0 1 ambush solo ambush | m_chitin:.45 m_venom:.3',
  pythonling: 'mountain large 0 2 territorial solo brute | m_scale:.5 m_fang:.3',
  lion: 'plains large 0 2 territorial pair pounce | m_hide:.45 m_fang:.35 m_claw:.25',
  nemean: 'plains huge 0 2 territorial solo brute | m_hide:.5 m_claw:.4',
  mormo: 'underworld large .9 3 aggressive solo caster | m_ecto:.45 m_soul:.08',
  isleDrowned: 'beach medium .9 2 aggressive band skirm | m_cloth:.3 m_salt:.3',
  isleSquall: 'mountain medium .5 2 aggressive solo flyer | m_feather:.3 m_ecto:.2',
  isleEcholing: 'ruins small .7 2 aggressive swarm swarm | m_ecto:.3',
  isleCyclops: 'volcanic huge .8 1 aggressive solo brute | m_hide:.4 m_bone:.3',
};
// Roy 19.11 (ETC): five kinds above are registered as monster types only after the catalog is built (mormo with the roamers,
// main.js; the four of the Isle of No Return when chapter 4 starts, isle.js), so decorateOld never met them and they left
// nothing of their own. Their rows now count for their DROPS alone (dropsFor below) and each has its signature trophy
// (registerItems). They stay out of META on purpose: a META entry would also give them the species' fighting profile
// (entities.js this.ai), leaders and the codex tags, and none of that was asked for. [he, en, the trophy's colour]
const LATE = {
  mormo: ['מורמו', 'Mormo', '#6a5078'], isleDrowned: ['מלח טבוע', 'Drowned Sailor', '#7d958a'], isleSquall: ['סופה פראית', 'Feral Squall', '#8a9ab0'],
  isleEcholing: ['הדהודון', 'Echoling', '#9fd2ca'], isleCyclops: ['צל קיקלופ נפח', 'Cyclops Smith Shade', '#5aa894'],
};
const lateRow = (id) => { // (the same row as decorateOld reads: family, size and humanoidness for the trophy's price, the drops)
  if (!LATE[id] || META[id]) return null;
  if (!LATE[id].M) { const [a, dr] = OLD[id].split('|'), [family, sizeClass, hum] = a.trim().split(/\s+/); LATE[id].M = { id, family, sizeClass, humanoidness: +hum, drops: parseDrops(dr), name: { he: LATE[id][0], en: LATE[id][1] }, sig: [null, LATE[id][2]] }; }
  return LATE[id].M;
};
// not species of their own: parts of a boss, or a boss (never in the catalog, never a leader)
const NOT_SPECIES = new Set(['krakenArm']);

// ------------------------------------------------------------------ materials (stable item ids: weapons.js ITEMS, kind 'trophy')
// [he, en, price, shape, colour, he desc, en desc]
export const MATERIALS = {
  m_hide: ['עור גס', 'Rough Hide', 4, 'hide', '#8a6a4a', 'עור עבה של חיה. הבורסקאים קונים.', 'A thick animal hide. Tanners buy it.'],
  m_fang: ['ניב', 'Fang', 4, 'tooth', '#efe6cc', 'שן חדה. עושים ממנה קמעות וחיצים.', 'A sharp tooth. Made into charms and arrowheads.'],
  m_claw: ['טופר', 'Claw', 5, 'claw', '#e8dcc0', 'טופר מעוקל וקשה.', 'A hooked, hard claw.'],
  m_feather: ['נוצה גדולה', 'Great Plume', 4, 'feather', '#d8d0c0', 'נוצה ארוכה. טובה לחיצים ולקסדות.', 'A long plume. Good for arrows and helmet crests.'],
  m_chitin: ['לוח כיטין', 'Chitin Plate', 5, 'plate', '#5a3a2a', 'קליפה של חרק, קלה וקשה.', 'An insect shell plate, light and hard.'],
  m_silk: ['משי עכביש', 'Spider Silk', 9, 'spool', '#f0ece4', 'חוט חזק מכל פשתן.', 'A thread stronger than any linen.'],
  m_venom: ['שק ארס', 'Venom Sac', 8, 'sac', '#8fe05a', 'הרופאים והמרעילים משלמים עליו.', 'Physicians and poisoners both pay for it.'],
  m_shell: ['שבר קונכייה', 'Shell Fragment', 4, 'plate', '#e8d8b0', 'קשה וחלק. טוב לשיבוץ.', 'Hard and smooth. Good for inlay.'],
  m_pincer: ['צבת', 'Pincer', 5, 'claw', '#c86a3a', 'צבת שלמה של סרטן.', 'A whole crab pincer.'],
  m_scale: ['קשקשים', 'Scales', 5, 'scale', '#5a8a5a', 'קשקשים מבריקים, טובים לשריון.', 'Shiny scales, good for armour.'],
  m_bone: ['עצם ישנה', 'Old Bone', 2, 'bone', '#e6dec8', 'עצם יבשה. החורטים קונים.', 'A dry bone. Carvers buy it.'],
  m_ecto: ['טל רפאים', 'Ghost Dew', 10, 'orb', '#9ff0ff', 'טיפה קרה שנשארת מצל. זוהרת בחושך.', 'A cold drop a shade leaves behind. It glows in the dark.'],
  m_ash: ['אפר געשי', 'Volcanic Ash', 3, 'pile', '#5a5050', 'אפר דק. הקדרים מערבבים אותו בזיגוג.', 'Fine ash. Potters mix it into glaze.'],
  m_ember: ['גחלת חיה', 'Living Ember', 14, 'orb', '#ff8a2a', 'גחלת שלא נכבית. הנפחים רוצים אותה.', 'An ember that never goes out. Smiths want it.'],
  m_stone: ['שבר אבן עתיקה', 'Ancient Stone Shard', 3, 'shard', '#8a8278', 'אבן מסותתת מבניין שנפל.', 'Dressed stone from a fallen building.'],
  m_bronze: ['גרוטאת ברונזה', 'Bronze Scrap', 7, 'shard', '#b4822e', 'ברונזה ישנה להתכה.', 'Old bronze for the melting pot.'],
  m_clay: ['חרס צבוע', 'Painted Potsherd', 2, 'shard', '#c86a3a', 'שבר כד עם ציור שחור.', 'A potsherd with black figures.'],
  m_slime: ['ג׳לי רפש', 'Ooze Jelly', 3, 'orb', '#8ac05a', 'דביק ומבעבע. האלכימאים מתעניינים.', 'Sticky and bubbling. Alchemists are curious.'],
  m_spore: ['כובע פטרייה', 'Spore Cap', 4, 'mushroom', '#a83a2a', 'פטרייה שמרפאים טוחנים לאבקה.', 'A mushroom healers grind into powder.'],
  m_resin: ['שרף', 'Sap Resin', 6, 'orb', '#e8a030', 'שרף ענבר ריחני.', 'Fragrant amber resin.'],
  m_fiber: ['סיב צמחי', 'Plant Fibre', 2, 'bundle', '#7a9a4a', 'סיבים לחבלים ולסלים.', 'Fibre for rope and baskets.'],
  m_ink: ['דיו דיונון', 'Squid Ink', 6, 'sac', '#1a1418', 'דיו שחור לסופרים.', 'Black ink for scribes.'],
  m_pearl: ['פנינה', 'Pearl', 60, 'orb', '#f4f0f8', 'פנינה שלמה. נדירה.', 'A whole pearl. Rare.'],
  m_coral: ['אלמוג אדום', 'Red Coral', 12, 'branch', '#e86a6a', 'ענף אלמוג לתכשיטים.', 'A coral branch for jewellery.'],
  m_salt: ['מלח ים', 'Sea Salt', 2, 'pile', '#f0f0f0', 'מלח לשימור דגים.', 'Salt for curing fish.'],
  m_sand: ['חול זכוכית', 'Glass Sand', 3, 'pile', '#e8d8b0', 'חול לבן שהזגגים אוהבים.', 'White sand glassmakers love.'],
  m_crystal: ['בדולח מערות', 'Cave Crystal', 30, 'shard', '#c8a0ff', 'גביש שזוהר מבפנים.', 'A crystal that glows from within.'],
  m_horn: ['קרן גדולה', 'Great Horn', 9, 'horn', '#e8dcc0', 'קרן כבדה לקשתות ולחצוצרות.', 'A heavy horn for bows and trumpets.'],
  m_antler: ['קרן צבי', 'Antler', 7, 'horn', '#d8c8a8', 'קרן מסתעפת.', 'A branching antler.'],
  m_cloth: ['בד קרוע', 'Tattered Cloth', 2, 'bundle', '#7a5a4a', 'בד שאפשר לכבס ולתפור מחדש.', 'Cloth that can be washed and sewn again.'],
  m_iron: ['ברזל חלוד', 'Tarnished Iron', 5, 'shard', '#7a7a80', 'ברזל להתכה מחדש.', 'Iron to be melted down again.'],
  m_soul: ['ניצוץ נשמה', 'Soul Spark', 80, 'orb', '#e8f8ff', 'ניצוץ של נשמה שנשאר. אסור למכור, אבל כולם קונים.', 'A spark of a soul left over. Not to be sold, yet everyone buys.'],
  m_obsidian: ['אובסידיאן', 'Obsidian', 10, 'shard', '#2a2030', 'זכוכית שחורה וחדה.', 'Sharp black glass.'],
  m_sulfur: ['גופרית', 'Sulphur', 4, 'pile', '#e8d040', 'אבקה צהובה וחריפה.', 'A sharp yellow powder.'],
  m_quill: ['קוץ', 'Quill', 3, 'feather', '#e8c090', 'קוץ ארוך וחד.', 'A long, sharp quill.'],
  m_eye: ['עין זוהרת', 'Glowing Eye', 40, 'orb', '#ffcf4a', 'עין שעדיין מביטה. נדירה מאוד.', 'An eye that still stares. Very rare.'],
};
// the leaders' own trophies, one per family
const LT = {
  farm: ['חותם הבקר', 'Herd-Brand', '#c8a040'], forest: ['כתר הענפים', 'Branch Crown', '#5a8a3a'], beach: ['קונכיית המלך', 'King-Shell', '#e8d8b0'],
  sea: ['פנינת השונית', 'Reef Pearl', '#bfefff'], desert: ['עקרב הזהב', 'Golden Scarab', '#e8c060'], mountain: ['נוצת הפסגה', 'Summit Plume', '#e8e8f0'],
  cave: ['לב הבדולח', 'Crystal Heart', '#c8a0ff'], swamp: ['עין הביצה', 'Bog Eye', '#8fe05a'], ruins: ['זר הדפנה העתיק', 'Ancient Laurel', '#d8b860'],
  volcanic: ['לב הלבה', 'Magma Heart', '#ff6a1a'], underworld: ['מטבע כרון', "Charon's Obol", '#9ff0ff'], plains: ['רסן הזהב', 'Golden Bridle', '#e8b84a'],
};

// ------------------------------------------------------------------ building the catalog
export const META = {};
const PLAN_H = { beast: (o) => (o.h || .6) * 1.55 + .35, saurian: () => .75, bird: (o) => (o.legs === 'long' ? 1.6 : 1), bug: () => .85, crust: () => .85, fish: () => .8, worm: () => .8, folk: (o) => 2 * (o.build || 1), golem: () => 2.3, wraith: () => 2.1, blob: (o) => (o.kind === 'gas' || o.kind === 'whirl' ? 1.6 : 1.1), plant: (o) => (o.kind === 'snapper' || o.kind === 'thorn' ? 1.7 : o.kind === 'cactus' ? 1.5 : 1.2) };
const BLOOD = { bug: '#c8e060', golem: '#8a8278', wraith: '#9fe8ff', plant: '#5aa040', crust: '#9fd0ff', fish: '#9fd0ff' };
const SIZES = Object.keys(SIZE);
const parseDrops = (s) => (s || '').trim().split(/\s+/).filter(Boolean).map((x) => { const [id, ch] = x.split(':'); return [id, +ch || .2, 1, 1]; });

// the new species' MONSTERS entries (bestiary.js format, for entities.js registerMonsters) and their META
export function buildSpecies() {
  const MON = {};
  for (const sp of SPECIES) {
    const Z = SIZE[sp.size] || SIZE.medium, hum = sp.hum || 0, base = (ROLE[sp.role] || ROLE.skirm)(), o = sp.o;
    const st = Object.assign(base, { hp: Math.round(base.hp * Z.hp), dmg: +(base.dmg * Z.dmg * (1 + .15 * hum)).toFixed(1), radius: +(Z.r * (o.s || 1) * (sp.plan === 'worm' ? 1.1 : 1)).toFixed(2) });
    if (sp.size === 'large' || sp.size === 'huge') { st.range = +(st.range * (sp.size === 'huge' ? 1.35 : 1.15)).toFixed(2); if (sp.role === 'brute' || sp.role === 'charger') st.heavy = true; }
    if (sp.size === 'huge') st.noStagger = true;
    if (sp.fly) { st.hover = st.hover ?? 1.5; }
    if (sp.swim || sp.aquatic) st.swims = true;
    if (sp.aquatic) st.aquatic = true;
    Object.assign(st, sp.st || {});
    for (const k of Object.keys(st)) if (st[k] === null) delete st[k];
    const feat = (sp.ab || []).find((a) => FEATS[a]); if (feat) st.feat = { ...FEATS[feat] };
    st.mab = (sp.ab || []).filter((a) => ABIL[a]);
    st.expMul = +(Z.exp * (1 + .2 * hum) * (1 + .06 * (sp.int || 0))).toFixed(2);
    st.mat = st.mat || ({ golem: 'stone', bug: 'shell', crust: 'shell', wraith: 'spirit', blob: 'flesh', plant: 'wood' })[sp.plan] || 'flesh';
    st.family = sp.fam; st.kind = sp.plan; st.sizeClass = sp.size; st.tags = sp.tags || []; st.species = sp.id;
    const [mk, an] = PLANS[sp.plan], col = o.c || o.skin || '#8a7a6a';
    const h = +(PLAN_H[sp.plan](o) * (o.s || 1)).toFixed(2);
    MON[sp.id] = {
      name: sp.name, stats: st, make: (mo) => mk(Object.assign({}, o, { leader: !!mo?.leader })), animate: an, height: sp.h || h, radius: st.radius,
      flying: !!sp.fly, hy: sp.hy ?? h * .55, color: col, splash: ['#ffffff', BLOOD[sp.plan] || '#c8323c', shade(col, .1)], info: L(sp.info[0], sp.info[1]),
    };
    META[sp.id] = meta(sp.id, sp.fam, sp.size, hum, sp.int || 0, sp.ag || 'aggressive', sp.grp || 'solo', sp.role, {
      pk: sp.pk || [1, 2], lv: sp.lv || 0, ab: sp.ab || [], lab: sp.lab || 'howl', drops: (sp.dr || []).map((d) => d.slice()), sig: sp.sig, tags: sp.tags || [], plan: sp.plan, spawn: sp.spawn !== false,
      aquatic: !!sp.aquatic, swim: !!(sp.swim || sp.aquatic), fly: !!sp.fly, night: !!sp.night, isNew: true, name: sp.name, info: sp.info,
    });
  }
  return MON;
}
function meta(id, fam, size, hum, int, ag, grp, role, x) {
  const Z = SIZE[size] || SIZE.medium;
  return Object.assign({
    id, family: fam, environment: fam, biomes: FAMILY[fam]?.biomes || [], sizeClass: size, sizeThreatFactor: Z.k, humanoidness: hum, intelligenceTier: int, intelligence: INTEL[Math.min(4, int)],
    combatRole: role, aggressionProfile: ag, groupingType: grp,
    levelProfile: { offset: x.lv || 0, spread: size === 'tiny' || size === 'small' ? [-2, 1] : size === 'large' || size === 'huge' ? [0, 3] : [-1, 2] },
    leader: { eligibleFrom: LEADER.configFrom, rollFrom: LEADER.minLevel, chance: LEADER.chance, hp: LEADER.hp, dmg: LEADER.dmg, armor: LEADER.armor, exp: LEADER.exp, ability: x.lab, title: TITLE[x.plan] || TITLE.beast },
  }, x);
}
// the old kinds' META, from the table above and the ETYPES / BESTIARY they already have
export function decorateOld(ETYPES, BESTIARY) {
  for (const [id, row] of Object.entries(OLD)) {
    const T = ETYPES[id]; if (!T) continue;
    const [a, dr] = row.split('|'), [fam, size, hum, int, ag, grp, role] = a.trim().split(/\s+/), cls = BESTIARY?.[id]?.cls || 'beast';
    META[id] = meta(id, fam, size, +hum, +int, ag, grp, role, { pk: [1, 3], lv: 0, ab: [], lab: OLD_LAB[cls] || 'howl', drops: parseDrops(dr), sig: [sigShape(cls), T.color || '#8a7a6a'], tags: [cls], plan: cls, cls, spawn: true, isNew: false, name: BESTIARY?.[id]?.name || T.name });
    META[id].leader.title = TITLE[cls] || TITLE.beast;
    // (the Lost Soul had stats but never a body: it gets one from the wraith plan, a pale drifting soul)
    if (!T.make && id === 'lostsoul') { const o = { s: .85, c: '#9fe8ff', d: '#5a8ab8', face: 'woman', skinC: '#e8f8ff', hair: '#cfefff', hands: 'claws', glow: '#cfefff', tatters: 9, hover: .9, lead: { crest: '#ffffff' } }; T.make = (mo) => PLANS.wraith[0](Object.assign({}, o, { leader: !!mo?.leader })); T.animate = PLANS.wraith[1]; META[id].kitModel = true; }
    if (id === 'hamadryad') { const M = META[id]; M.levelProfile = { offset: 0, spread: [0, 0], fixed: T.level || 32 }; M.levelRange = [T.level || 32, T.level || 32]; M.sig = ['branch', '#6a8a3a']; M.spawn = false; M.biomes = ['forest', 'pine']; } // (v31: one level, her own place, never from the spawner)
    tag(T, META[id]);
  }
  for (const sp of SPECIES) if (ETYPES[sp.id]) tag(ETYPES[sp.id], META[sp.id]);
}
const sigShape = (cls) => ({ beast: 'tooth', sky: 'feather', crawler: 'plate', sea: 'scale', folk: 'bundle', undead: 'bone', construct: 'shard', spirit: 'orb', myth: 'claw', giant: 'tooth' })[cls] || 'tooth';
// what other systems read straight off ETYPES (AUDIO's sound profiles; the codex)
function tag(T, M) { if (!M) return; T.family = M.family; T.kind = T.kind || M.plan; T.sizeClass = M.sizeClass; T.sizeThreat = M.sizeThreatFactor; T.humanoid = M.humanoidness; T.intel = M.intelligenceTier; T.tags = M.tags; T.species = M.id; }

// ------------------------------------------------------------------ regions: danger by travel from Val's birthplace
// The road plan (terrain.js ROAD_PLAN: chains of place ids and waypoints) gives land links (cost: their length, x1.15 for the
// going); every coastal place links by sea to its three nearest coastal places (cost: x1.6 the crossing + 600 m for the boarding:
// a voyage counts as farther than a road of the same length). Dijkstra from elaia gives each place its travel distance.
export const REGIONS = {};
let regionList = [];
const AUTHORED = { // the danger table the world was tuned with (rpg.js DANGER): the shape of the land's danger, kept as one half
  elaia: 1, temple: 2, heroes: 3, acheron: 4, athenai: 3, piraeus: 3, korinthos: 6, argos: 8, sparta: 12, olympia: 10, pylos: 11, thebai: 7, kirrha: 13, noreturn: 8,
  library: 15, delphoi: 14, omphalos: 14, larisa: 15, dion: 18, olympus: 21, dodona: 15, knossos: 12, labyrinth: 14, chania: 13, naxos: 8, mykonos: 9, samos: 13,
  thera: 14, rhodos: 16, hephaistia: 17, mytilene: 15, ithaca: 18, gorgon: 10, hesperides: 24, whirlpool: 16, iolkos: 12, pella: 19, kastoria: 17, kerkyra: 19,
  trikka: 16, naupaktos: 13, stymphalos: 9, epidauros: 6, gytheion: 13, chios: 15, kos: 14, zakros: 14,
};
// story overrides: places whose fights the story stages (their levels come from the story's own spawns: chapterFoe / opts.level)
const STORY_OVERRIDE = { heroes: 'ch1-ch2: the Road of Dead Heroes (story fights keep chapterFoe levels)', acheron: 'ch2: the Confluence', noreturn: 'ch3: the Island of No Return', gorgon: 'ch4: the Last Island', labyrinth: 'side story: the Labyrinth' };
export function buildRegions() {
  const ids = Object.keys(PLACES).filter((k) => PLACES[k].x != null), P = (k) => PLACES[k], adj = new Map(ids.map((k) => [k, []]));
  const link = (a, b, c) => { if (!adj.has(a) || !adj.has(b) || a === b) return; adj.get(a).push([b, c]); adj.get(b).push([a, c]); };
  // roads: [place, waypoint(s), place, ...]; a waypoint is [u, v] in the map's unit square
  const at = (q) => (typeof q === 'string' ? (P(q) ? [P(q).x, P(q).z] : null) : [q[0] * HALF(), q[1] * HALF()]);
  for (const chain of ROAD_PLAN || []) {
    let last = null, run = 0, prev = null;
    for (const q of chain) {
      const pt = at(q); if (!pt) continue;
      if (prev) run += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      prev = pt;
      if (typeof q === 'string') { if (last) link(last, q, run * 1.15); last = q; run = 0; }
    }
  }
  const coast = ids.filter((k) => P(k).coast || P(k).kind === 'sea');
  for (const a of coast) { const near = coast.filter((b) => b !== a).map((b) => [b, Math.hypot(P(a).x - P(b).x, P(a).z - P(b).z)]).sort((x, y) => x[1] - y[1]).slice(0, 3); for (const [b, d] of near) link(a, b, d * 1.6 + 600); }
  // places off both (landmarks by a town): a short walk to the nearest place that is linked
  for (const k of ids) if (!adj.get(k).length) { const nb = ids.filter((b) => b !== k && adj.get(b).length).map((b) => [b, Math.hypot(P(k).x - P(b).x, P(k).z - P(b).z)]).sort((x, y) => x[1] - y[1])[0]; if (nb) link(k, nb[0], nb[1] * 1.15); }
  // Dijkstra from Val's birthplace
  const dist = new Map(ids.map((k) => [k, Infinity])), par = new Map(), hops = new Map(); dist.set(VAL_ORIGIN, 0); hops.set(VAL_ORIGIN, 0);
  const open = new Set(ids);
  while (open.size) {
    let u = null, du = Infinity; for (const k of open) if (dist.get(k) < du) { du = dist.get(k); u = k; }
    if (u == null) break; open.delete(u);
    for (const [v, c] of adj.get(u)) if (du + c < dist.get(v)) { dist.set(v, du + c); par.set(v, u); hops.set(v, (hops.get(u) || 0) + 1); }
  }
  const dmax = Math.max(...ids.map((k) => (isFinite(dist.get(k)) ? dist.get(k) : 0)));
  // level from distance: 1 at home, 24 at the farthest reach (the authored top), a little faster near home than far out
  const fromDist = (d) => 1 + 23 * Math.pow(Math.min(1, d / dmax), .85);
  const order = ids.filter((k) => isFinite(dist.get(k))).sort((a, b) => dist.get(a) - dist.get(b));
  for (const k of order) {
    const dl = fromDist(dist.get(k)), au = AUTHORED[k] ?? dl, pa = par.get(k);
    let rec = Math.round(.5 * dl + .5 * au);
    if (k === VAL_ORIGIN) rec = 1;
    if (pa && REGIONS[pa]) rec = Math.max(rec, REGIONS[pa].recommendedLevel); // never weaker than the place you came through
    const tier = rec < 5 ? 1 : rec < 10 ? 2 : rec < 15 ? 3 : rec < 20 ? 4 : 5;
    REGIONS[k] = { regionId: k, name: P(k).name, distanceFromOrigin: Math.round(dist.get(k)), hops: hops.get(k) || 0, via: pa || null, recommendedLevel: rec,
      minMonsterLevel: Math.max(1, rec - 3), maxMonsterLevel: rec + 4, biomeTags: [], dangerTier: tier, storyLevelOverride: STORY_OVERRIDE[k] || null, authored: AUTHORED[k] ?? null, fromDistance: +dl.toFixed(1) };
  }
  regionList = Object.values(REGIONS);
  return REGIONS;
}
const HALF = () => WORLD_HALF;
// the region level at a spot: an inverse-distance blend of the places' recommended levels (smooth between them, like rpg.js before)
export function regionLevelAt(x, z) {
  let ws = 0, ls = 0;
  for (const R of regionList) { const p = PLACES[R.regionId]; const d = Math.hypot(x - p.x, z - p.z) + 250, w = 1 / (d * d); ws += w; ls += w * R.recommendedLevel; }
  return ws ? ls / ws : 1;
}
export function nearestRegion(x, z) { let b = null, bd = Infinity; for (const R of regionList) { const p = PLACES[R.regionId], d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; b = R; } } return b; }
// the story floor keeps the early lands up with the story, and the land's own rise still shows above it
export const storyFloorAt = (stage) => CHAPTER_LEVEL[Math.max(0, Math.min(CHAPTER_LEVEL.length - 1, stage | 0))];
// Roy 04.12 (campaign only, campttk.js): past chapter 4 the floor is the chapter's own (10, rising to 15 by chapter 20), not 14; null: as above
// and the story's own road (the Valley of Heroes, the Acheron) holds its wild near her level while chapters 1-4 send her along it
let FLOOR_HOOK = null, CAP_HOOK = null;
export function setStoryFloor(fn, cap) { FLOOR_HOOK = fn || null; CAP_HOOK = cap || null; }
// BETA ONLINE (online/levels.js installOnlineLevels): the online world's own map in place of this one; null in the campaign
let BASE_HOOK = null;
export function setBaseLevel(fn) { BASE_HOOK = fn || null; }
// Roy 09.11 (lvl51, cityprofile.js): the campaign's land round the early cities (Athens, Piraeus; Val's home cluster at its own low numbers) is lifted to the
// city profile's level (7-15 at the doorstep, rising outward); never lowered; off with ?lvl51=0. Online BASE_HOOK is the online map (its monsters take the profile in bestiary.js)
export function baseLevelAt(x, z, stage) {
  if (BASE_HOOK) return BASE_HOOK(x, z, stage);
  const R = regionLevelAt(x, z), F = FLOOR_HOOK ? FLOOR_HOOK(stage) : storyFloorAt(stage), b = Math.max(R, F + (R - 1) * .5);
  const out = CP.lvl51On() ? CP.campaignLift(b, x, z) : b;
  return CAP_HOOK ? Math.min(out, CAP_HOOK(x, z, stage, nearestRegion)) : out;
}

// ------------------------------------------------------------------ spawn tables
// the new species of each biome, weighted so they come about as often as the kinds already there (spawner.js biomeList)
export function biomeList(biome, list, night) {
  const own = [];
  for (const M of Object.values(META)) {
    if (!M.isNew || !M.spawn || !M.biomes.includes(biome) || (M.night && !night)) continue;
    own.push([M.id, M.family === 'sea' ? 1.2 : M.groupingType === 'solo' ? 1.5 : 2, M.pk[0], Math.max(M.pk[0], M.pk[1] - 1)]);
  }
  if (!own.length) return list || [];
  const tb = (list || []).reduce((s, e) => s + e[1], 0) || 6, to = own.reduce((s, e) => s + e[1], 0), k = tb * .9 / to;
  return (list || []).concat(own.map((e) => [e[0], e[1] * k, e[2], e[3]]));
}
// a pack's levels: its base level at the spot, the species' offset, a seeded spread inside the region's band
export function packLevels(type, x, z, stage, n, seed) {
  if (META[type]?.fixedLv) { const lv = META[type].fixedLv; return { base: lv, levels: Array(n).fill(lv) }; } // BETA ONLINE bestiary (online/bestiary.js): a species has one level, wherever it is
  const M = META[type], base = baseLevelAt(x, z, stage), r = rng(seed), R = nearestRegion(x, z);
  const off = M?.levelProfile?.offset || 0, [s0, s1] = M?.levelProfile?.spread || [-1, 2];
  const lo = Math.max(1, Math.round(base) + Math.min(0, s0)), hi = Math.max(lo, Math.round(base) + (R ? Math.min(4, R.maxMonsterLevel - R.recommendedLevel) : 3) + Math.max(0, s1 - 2));
  const out = []; for (let i = 0; i < n; i++) { const u = (r() + r()) / 2; out.push(Math.max(1, Math.min(300, Math.round(base + off + s0 + u * (s1 - s0))))); }
  return { base: Math.round(base + off), levels: out.map((l) => Math.max(lo, Math.min(hi + off, l))) };
}
// one roll per group, never again for that group (the key is the group's own: the spawner's pack id with this session's seed, or a
// dungeon's run and hall)
export const SESSION = (Date.now() >>> 0) ^ 0x5eed;
export function leaderFor(groupKey, baseLevel, n, o = {}) { return rollLeader(groupKey, baseLevel, n, o); }

// ------------------------------------------------------------------ dungeons (caves)
// each cave's band comes from where it is (and the story's floor); the den of the story keeps its own floor. Monster levels inside
// are drawn per visit from a seed (the cave's seed and its visit count, so reopening a menu never re-rolls them), always within
// the band the sign at its mouth shows.
const POOLS = {
  rock: ['troglodyte', 'crystalGolem', 'bloodTick', 'caveIsopod', 'kobalos', 'scolopendra', 'skeleton', 'nykteris'],
  wood: ['sporeling', 'caveOoze', 'glowLeech', 'trapdoorSpider', 'kobalos', 'spiderling', 'olm', 'hound'],
  dark: ['eurynomos', 'boneAsp', 'fetteredShade', 'skeleton', 'shade', 'pitchOoze', 'thirster', 'boneArcher'],
  fire: ['lavaSpawn', 'fireBeetle', 'ashSmith', 'cinderViper', 'emberHound', 'salamander', 'pitchOoze'],
  plain: ['kobalos', 'caveOoze', 'troglodyte', 'bloodTick', 'trapdoorSpider', 'olm', 'skeleton', 'scorpion'],
};
export const DUNGEON_SPREAD = 3;
export const CAVE_MIN = 12; // Roy 09.11 (lvl51): "there is no point in caves for level 3 ... caves should be level 12 and up" (cityprofile.js on)
// BETA ONLINE bestiary (online/bestiary.js caveOf): a cave holds its region's own species at their own levels; null in the campaign
let CAVE_HOOK = null;
export function setCaveHook(fn) { CAVE_HOOK = fn || null; }
export function caveConfig(c, stage) {
  if (CAVE_HOOK) { const O = CAVE_HOOK(c); if (O?.pool?.length) return { id: c.id, name: c.name, region: O.band, recommendedLevel: O.rec, min: O.min, max: O.max, pool: O.pool, keeper: O.keeper, tier: O.rec < 10 ? 1 : O.rec < 25 ? 2 : O.rec < 50 ? 3 : O.rec < 100 ? 4 : 5, seed: c.seed, fixed: true }; }
  const base = Math.max(c.minLv || 0, c.den ? Math.max(c.minLv || 1, baseLevelAt(c.x, c.z, stage)) : baseLevelAt(c.x, c.z, stage) + 1);
  const band = dungeonBand(base, c.den ? 1 : DUNGEON_SPREAD);
  if (!c.den && !c.minLv && CP.lvl51On()) { band.min = Math.max(CAVE_MIN, band.min); band.max = Math.max(band.min + 2, band.max); band.rec = Math.round((band.min + band.max) / 2); } // Roy 09.11: no cave under level 12 (the story's den keeps its own floor)
  const fire = c.fire ??= zoneAt(c.x, c.z)?.biome === 'volcanic'; // (a cave in Thera's or Lemnos' fire country keeps fire things)
  const pool = fire ? POOLS.fire : c.variant === 3 ? POOLS.dark : c.variant === 1 ? POOLS.wood : c.variant === 2 ? POOLS.rock : POOLS.plain;
  const tier = band.rec < 10 ? 1 : band.rec < 25 ? 2 : band.rec < 50 ? 3 : band.rec < 100 ? 4 : 5;
  return { id: c.id, name: c.name, region: nearestRegion(c.x, c.z)?.regionId, recommendedLevel: band.rec, min: band.min, max: band.max, pool, tier, seed: c.seed };
}
// the per-visit roller: levels and leader rolls from (cave seed, visit), the same for that visit however often it is asked
// (key: BETA ONLINE, the world clock's window in place of her own visit count, online/authority.js caveEpoch: everyone who goes in
// during one window meets the same monsters; the campaign passes none and counts visits as before)
export function caveRun(c, stage, key = null) {
  const D = caveConfig(c, stage), run = key != null ? 'w' + key : (c.runs = (c.runs || 0) + 1), r = rng(hashStr(c.id + ':' + c.seed + ':' + run));
  return { D, run, level: () => dungeonLevel(D, r), pick: () => D.pool[Math.floor(r() * D.pool.length)], r, leader: (hall, n) => leaderFor('cave:' + c.id + ':' + run + ':' + hall, D.min, n) };
}

// ------------------------------------------------------------------ drops and rewards
export function dropsFor(e, rnd = Math.random) {
  const M = META[e.type] || lateRow(e.type); if (!M) return []; // (lateRow: Roy 19.11, the five kinds registered after the catalog)
  const out = [], q = (e.level >= 80 ? 2 : e.level >= 30 ? 1 : 0), lead = !!e.leader;
  for (const [id, ch, a, b] of M.drops) {
    if (id === 'drachma') continue; // (the coin is lootFor's: one coin roll per kill)
    const c = Math.min(1, ch * (lead ? 1.8 : 1)); if (rnd() >= c) continue;
    out.push([id, Math.max(1, (a || 1) + Math.floor(rnd() * ((b || 1) - (a || 1) + 1)) + (rnd() < .5 ? q : 0))]);
  }
  const sig = 'sig_' + e.type; if (rnd() < (lead ? .6 : .1)) out.push([sig, 1]);
  if (lead && rnd() < .15) out.push(['lt_' + M.family, 1]);
  const coin = M.drops.find((d) => d[0] === 'drachma'); if (coin && rnd() < coin[1]) out.push(['drachma', Math.round((coin[2] + rnd() * (coin[3] - coin[2])) * (1 + e.level * .08))]);
  return out;
}
// the whole reward for one death, once: EXP (night x1.3 once, a leader's x2.6 is in its exp already) and the species drops
export function reward(e) {
  if (e._rewarded) return null; e._rewarded = true;
  const night = (e.nightK || 1) > 1;
  return { exp: Math.round((e.exp || 0) * (night ? NIGHT_EXP : 1) * (e.noExpK ?? 1)), drops: dropsFor(e), night };
}
// register every material, signature trophy and leader trophy as real items: stack in the bag (kind 'trophy'), sell at the
// smiths ('Sell the hunt', shops.js SELL), and have an icon (weapons.js ITEM_BUILD: a small model per shape)
export function registerItems(ITEMS, ITEM_BUILD, SELL, kit) {
  // Roy 19.11 (ETC, js/etc.js): the ids, prices, drops and descriptions are as they were; what changes is how a material or a
  // trophy is CALLED (the names of the "monster drops v1" files, and a Spanish name for every one) and DRAWN (one icon shape
  // per family of the files; a signature trophy is drawn richer, o.rich, and glows a little from level GLOW_LV, o.glow)
  const I = (id, he, en, price, shape, color, dh, de, rarity, es, o) => {
    if (!ITEMS[id]) ITEMS[id] = { id, kind: 'trophy', color, name: es ? { he, en, es } : { he, en }, desc: { he: dh, en: de }, stack: true, rarity: rarity || 'common', monster: true };
    if (!ITEM_BUILD[id] && kit) ITEM_BUILD[id] = (root) => kit(root, shape, color, o);
    if (SELL && SELL[id] == null) SELL[id] = price;
  };
  for (const [id, [he, en, price, shape, color, dh, de]] of Object.entries(MATERIALS)) { const N = ETC_COMMON[id]; I(id, N ? N[0] : he, N ? N[1] : en, price, N?.[3] || shape, color, dh, de, price >= 30 ? 'rare' : null, N ? N[2] : ETC_ES[id]); }
  for (const [fam, [he, en, color]] of Object.entries(LT)) I('lt_' + fam, he, en, 45, 'medal', color, 'גביע של מנהיג להקה. סוחרים משלמים עליו טוב.', 'A trophy from a pack leader. Traders pay well for it.', 'rare', ETC_ES['lt_' + fam]);
  const sig = (M) => {
    const nm = M.name || { he: M.id, en: M.id }, [shape, color] = M.sig || ['tooth', '#8a7a6a'], zi = SIZES.indexOf(M.sizeClass), N = sigName(M.id, nm);
    I('sig_' + M.id, N ? N.he : 'שלל: ' + nm.he, N ? N.en : nm.en + ' Trophy', 3 + zi * 3 + Math.round(M.humanoidness * 3), N ? N.shape : shape, color, 'חלק מיוחד של ' + nm.he + '. יש מי שאוסף.', 'A part only a ' + nm.en + ' gives. Some people collect them.',
      null, N ? N.es : 'Trofeo: ' + nm.en, N ? { rich: true, glow: (M.fixedLv || 0) >= GLOW_LV } : undefined);
  };
  for (const M of Object.values(META)) sig(M);
  for (const id of Object.keys(LATE)) { const M = lateRow(id); if (M) sig(M); } // (the five kinds registered after the catalog: their trophies exist from the start)
  for (const [id, es] of Object.entries(ETC_ES)) if (ITEMS[id]?.name && !ITEMS[id].name.es) ITEMS[id].name.es = es; // (the older hunting spoils of weapons.js ITEMS)
}

// ------------------------------------------------------------------ the Enemy side (entities.js calls these through g.mdb)
// at birth: its META, its AI, its moves, a leader's look and strength, the night layer's starting point
export function initEnemy(e, opts = {}) {
  const T = e.T, M = META[e.type], g = e.g;
  e.meta = M || null;
  e.nightK = 1; e.noNight = !!(T.boss || T.bossScale || opts.boss || opts.noNight); // (a boss, or a spawn the story holds to the day: night: false)
  e.aggro0 = e.aggro; e.baseMaxHp = e.maxHp;
  if (!M || T.boss || T.bossScale) return;
  if (T.mimic) return; // the Stone Knights (protected): their own roll, guard and charge, no profile, no extra moves, never a leader
  e.ai = AI.makeAI(M, e.level, !!opts.leader);
  // its own moves: open with level and wits, always for a leader (spec 10: beginners fight plainly)
  const gate = abilityLevel(M), open = opts.leader || e.level >= gate;
  e.mabs = (open ? (T.mab || []) : []).map((id) => ({ id, def: ABIL[id], cd: 2 + Math.random() * 3 }));
  if (M.isNew && T.feat && !open) e.featCd = 1e9;
  if (opts.leader) {
    e.leader = true; e.title = { he: M.name.he + ', ' + M.leader.title.he, en: M.leader.title.en + (M.leader.title.en.endsWith('-') ? '' : ' ') + M.name.en };
    if (M.leader.ability && ABIL[M.leader.ability] && !e.mabs.some((m) => m.id === M.leader.ability)) e.mabs.unshift({ id: M.leader.ability, def: ABIL[M.leader.ability], cd: 1.5 + Math.random() * 1.5 });
    else if (M.leader.ability && FEATS[M.leader.ability] && !T.feat) { e.T = Object.assign({}, T, { feat: { ...FEATS[M.leader.ability] } }); e.featCd = 2; }
    e.maxHp = e.hp = Math.round(e.maxHp * LEADER.hp); e.baseMaxHp = e.maxHp; e._dmg *= LEADER.dmg; e.exp = Math.round(e.exp * LEADER.exp);
    e.aggro0 = e.aggro = e.aggro + 2;
    if (!M.isNew && !M.kitModel) { e.baseScale *= 1.12; if (e.state !== 'spawn') e.rig.root.scale.setScalar(e.baseScale); } // (the new kinds' leaders are built bigger, in their own proportions)
  }
  // Roy 20.11 (species/patterns.js): over level 10, a kind with a move of its own also gets its family's telegraph pattern(s), a
  // plain kind's elites and leaders its fancier one, and some families from level 40 a self-buff. Added after its own moves
  // (their first wait from its place, not Math.random: the draws of the spawns after it stay the master's, online_bestiary 6)
  for (const id of extraMoves(e, M, e.T)) if (ABIL[id] && !e.mabs.some((m) => m.id === id)) e.mabs.push({ id, def: ABIL[id], cd: ABIL[id].cd0 ?? 2 + Math.abs(Math.sin(e.pos.x * 12.9898 + e.pos.z * 78.233 + id.length)) * 3 });
}
// the leader's model for a kind whose maker has no leader build of its own (the old kinds)
export function leaderModel(rig, type, T) { const M = META[type]; if (M?.isNew || M?.kitModel) return rig; return leaderize(rig, T, M?.cls || 'beast'); }
// the night layer: x1.3 on every applicable number, once; off again at dawn (entities.js finish calls this every frame: cheap)
export function nightTick(e) {
  if (e.noNight || e.dead) return;
  const want = e.g.world?.sky?.isNight ? NIGHT_MUL : 1;
  if (want !== e.nightK) {
    const f = e.maxHp > 0 ? e.hp / e.maxHp : 1;
    e.nightK = want; e.maxHp = Math.round(e.baseMaxHp * want); e.hp = Math.max(e.hp > 0 ? 1 : 0, Math.min(e.maxHp, f * e.maxHp));
    e.aggro = e.aggro0 * want;
    if (want > 1) { e._Tday = e.T.__night ? e._Tday : e.T; e.T = nightT(e._Tday, want); } else if (e.T.__night) { e.T = e._Tday; }
  } else if (want > 1 && !e.T.__night) { e._Tday = e.T; e.T = nightT(e.T, want); } // (someone swapped its T at night: the layer goes back on the new one)
}
const nightCache = new WeakMap();
function nightT(T, k) { let c = nightCache.get(T); if (!c) { c = Object.assign({}, T, nightStats(T, k), { __night: true, __day: T }); nightCache.set(T, c); } return c; }
// a blow from her side: { miss, mul } (entities.js Enemy.damage and addDot apply it once)
export function levelGate(e) { const H = e.g.hero; return H ? playerVsMonster(H.level, e.level) : { miss: false, mul: 1 }; }
export { tryStart as abilityStart, step as abilityStep, end as abilityEnd, updateZones, clearZones, buffAura };
export const ai = AI;
// the per-frame part (main.js loop): the monsters' lingering zones and the level signs at the cave mouths
let signs = null;
export function tick(g, dt) {
  updateZones(dt);
  if (!signs && g.caves && g.scene) signs = g.caveSigns = new CaveSigns(g, (c) => caveConfig(c, g.stage));
  signs?.update(dt);
}

// ------------------------------------------------------------------ coverage (the report's table)
export function coverage(ETYPES) {
  const rows = [], fams = {};
  for (const [id, M] of Object.entries(META)) {
    const T = ETYPES[id]; if (!T || NOT_SPECIES.has(id)) continue;
    const r = { id, family: M.family, isNew: M.isNew, size: M.sizeClass, hum: M.humanoidness, int: M.intelligenceTier, ag: M.aggressionProfile, grp: M.groupingType, role: M.combatRole,
      model: typeof T.make === 'function', ai: !!M.aggressionProfile, level: !!M.levelProfile, exp: (T.expMul ?? 1) > 0, drops: M.drops.length > 0, abilities: [...(T.feat ? [T.feat.kind] : []), ...(T.mab || [])], leader: M.leader.ability, name: M.name?.en || id };
    rows.push(r); (fams[M.family] ||= []).push(id);
  }
  return { rows, fams, total: rows.length, newCount: rows.filter((r) => r.isNew).length };
}
export { NOT_SPECIES, OLD as OLD_TABLE };
