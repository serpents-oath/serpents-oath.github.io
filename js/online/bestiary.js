// BETA ONLINE bestiary. Roy 28.10: "A monster is always the same monster. It's OK-ish if it appears in a few places but it
// shouldn't really be like that. Every place should have completely different monsters. The region split we made is good;
// fill it with monsters of every kind and type. The stronger a monster, the bigger it can be; and the more humanoid it is, the
// stronger / faster it can be, and it can even use skills, again, only at high levels. Yes, that means a lot of monsters."
// ONLINE ONLY: main.js installs it (install) only in online mode; the campaign keeps its spawn tables and scaling exactly.
// THE TABLE TO TUNE is BANDS and the X(...) rows below. Everything else follows from them:
//   * a BAND is a region: the land round one or more online level anchors (online/levels.js ANCHORS), with its level range.
//     Two "wild" bands take the land no anchor holds: the snow peaks and the map's edge (PEAKS) and the islands off the shop
//     ladder far from any anchor (ISLES).
//   * a ROW is one species: its own id, its band (its only home), its FIXED level, the existing body it is built on (base: an
//     ETYPES id) and how it differs from that body (t: a tint over its materials, o: kit options: parts, weapon, shield, head,
//     colours), its names, and its skills. A species is met only in its band and only at its level (packs, night, elites,
//     caves, boss-cave halls, road ambushes); its hit points, blows and EXP are the game's own for that level (rpg.js
//     scaleMonster, x1.5 HP online as everywhere online), its drops are its body's.
//   * size grows with level (sizeOf: x.85 at level 1 to x1.65 at 300, over the body's own size; sz on a row nudges it).
//   * humanoids (the body's humanoidness >= HUM.min) grow faster and hit harder with level (humK), and only they, and only from
//     SKILL_LV, may carry SKILLS: the monster moves of species/abilities.js with their ground telegraphs (charge, shield bash,
//     volley, heal ally, ground slam, blink). validate() refuses a table that breaks any of these rules.
// Shared world (online/authority.js): a row is an ETYPES type of its own (ETYPES[row.id]), so a spot's spawn description
// (_netSp: type, level, flags) names it exactly and every page builds the same monster; the picks are drawn from the spot's
// seeded streams and the land (onlineLevelAt), never Math.random.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { onIsle, ISLE, startIsleOn } from '../startisle.js'; // Roy 05.11: the starting island holds levels 1-6 only
import * as CP from '../cityprofile.js'; // Roy 09.11 (lvl51): the city-based monster levels; off (?lvl51=0) every line below is the old ring logic

// ------------------------------------------------------------------ rules
export const SIZE = { at1: .85, at300: 1.65, pow: .8 }; // the body's scale over its base, by level
export const sizeOf = (lv) => SIZE.at1 + (SIZE.at300 - SIZE.at1) * Math.pow(Math.max(0, Math.min(1, (lv - 1) / 299)), SIZE.pow);
export const HUM = { min: .6, from: 40, to: 200, speed: .35, dmg: .12 }; // humanoids from level `from`: up to +35% speed, +12% blows (x humanoidness) at `to`
export const humK = (hum, lv) => (hum >= HUM.min ? Math.max(0, Math.min(1, (lv - HUM.from) / (HUM.to - HUM.from))) : 0);
export const SKILL_LV = 60; // no skill under this level
// the skills: monster moves (species/abilities.js ABIL, run as the Enemy's 'mab' state, each with a telegraph on the ground for its
// whole wind-up) or the engine's own feats (entities.js T.feat: slam, blink). Only one feat per species.
export const SKILLS = {
  charge: { id: 'skCharge', name: L('הסתערות', 'Charge'), abil: { kind: 'trample', min: 4, max: 13, cd: 10, wind: 1, rec: .8, len: 13, w: 2.2, mul: 1.3, speed: 16, anim: 'slam' } },
  bash: { id: 'skBash', name: L('מכת מגן', 'Shield bash'), abil: { kind: 'gust', min: 0, max: 3.2, cd: 7.5, wind: .7, rec: .5, len: 3.4, half: .6, mul: 1.15, knock: 14, anim: 'slam' } },
  volley: { id: 'skVolley', name: L('מטח', 'Volley'), abil: { kind: 'volley', min: 4, max: 14, cd: 9, wind: 1, rec: .4, n: 5, spread: .16, mul: .45, shot: 'arrow', anim: 'summon' } },
  heal: { id: 'skHeal', name: L('ריפוי בעלי ברית', 'Heal allies'), abil: { kind: 'howl', min: 0, max: 18, cd: 14, wind: .9, rec: .5, r: 10, dmg: 1.08, spd: .05, dur: 5, heal: .18, color: '#8fe05a', anim: 'rally', snd: 'magic' } },
  slam: { feat: 'slam', name: L('הלם קרקע', 'Ground slam') },
  blink: { feat: 'blink', name: L('הבזק', 'Blink') },
};

// ------------------------------------------------------------------ the regions
// id, at (the anchors it holds), lv [lo, hi], name; wild: 'peaks' | 'isles' (no anchor: see bandAt)
export const BANDS = [
  { id: 'elaia', at: ['elaia', 'temple'], lv: [1, 6], name: L('שדות אליאה', 'Fields of Elaia') },
  { id: 'attica', at: ['athenai', 'piraeus'], lv: [7, 11], name: L('אטיקה', 'Attica') },
  // Roy 07.11 (mobs41): the outer rings round the early towns (RING below): levels 12-22 where the land used to stop at 11 (no anchor:
  // bandAt adds them as candidates only inside a ring)
  { id: 'attica_out', at: [], ring: true, lv: [12, 16], name: L('גבעות הימטוס ופרנס', 'Hymettus and Parnes Foothills') },
  { id: 'attica_far', at: [], ring: true, lv: [17, 22], name: L('גבול קיתירון', 'Marches of Kithairon') },
  { id: 'heroes', at: ['heroes'], lv: [11, 14], name: L('דרך הגיבורים המתים', 'Road of Dead Heroes') },
  { id: 'acheron', at: ['acheron'], lv: [15, 17], name: L('מפגש האכרון', 'Acheron Confluence') },
  { id: 'isthmus', at: ['korinthos', 'epidauros'], lv: [17, 21], name: L('האיסתמוס', 'The Isthmus') },
  { id: 'lerna', at: ['argos'], lv: [21, 24], name: L('ביצות לרנה', 'Marshes of Lerna') },
  { id: 'stymph', at: ['stymphalos'], lv: [24, 27], name: L('אגם סטימפלוס', 'Lake Stymphalos') },
  { id: 'boeotia', at: ['thebai'], lv: [26, 30], name: L('בואוטיה', 'Boeotia') },
  { id: 'kirrha', at: ['kirrha'], lv: [31, 35], name: L('מפרץ קירה', 'Gulf of Kirrha') },
  { id: 'parnassus', at: ['delphoi', 'omphalos'], lv: [36, 40], name: L('מורדות הפרנסוס', 'Slopes of Parnassus') },
  { id: 'library', at: ['library', 'naupaktos'], lv: [40, 45], name: L('הספרייה ונאופקטוס', 'Library and Naupaktos') },
  { id: 'elis', at: ['olympia'], lv: [44, 47], name: L('עמק אליס', 'Vale of Elis') },
  { id: 'laconia', at: ['sparta', 'gytheion'], lv: [46, 51], name: L('לקוניה', 'Laconia') },
  { id: 'messenia', at: ['pylos'], lv: [50, 54], name: L('מסניה', 'Messenia') },
  { id: 'thessaly', at: ['larisa', 'iolkos'], lv: [52, 58], name: L('תסליה', 'Thessaly') },
  { id: 'pindus', at: ['trikka'], lv: [60, 64], name: L('מרגלות הפינדוס', 'Pindus Foothills') },
  { id: 'crete', at: ['knossos', 'chania'], lv: [65, 70], name: L('כרתים', 'Crete') },
  { id: 'maze', at: ['labyrinth', 'zakros'], lv: [73, 79], name: L('המבוך ומזרח כרתים', 'The Maze and East Crete') },
  { id: 'macedon', at: ['dion', 'pella'], lv: [75, 82], name: L('מקדוניה', 'Macedon') },
  { id: 'rhodes', at: ['rhodos'], lv: [86, 95], name: L('רודוס', 'Rhodes') },
  { id: 'epirus', at: ['dodona'], lv: [100, 108], name: L('אפירוס', 'Epirus') },
  { id: 'naxos', at: ['naxos'], lv: [108, 113], name: L('נקסוס', 'Naxos') },
  { id: 'kos', at: ['kos'], lv: [113, 118], name: L('קוס', 'Kos') },
  { id: 'mykonos', at: ['mykonos'], lv: [118, 123], name: L('מיקונוס', 'Mykonos') },
  { id: 'kastoria', at: ['kastoria'], lv: [127, 133], name: L('אגמי קסטוריה', 'Kastoria Lakes') },
  { id: 'noreturn', at: ['noreturn'], lv: [127, 133], name: L('האי שאין ממנו חזרה', 'Island of No Return') },
  { id: 'samos', at: ['samos'], lv: [146, 154], name: L('סאמוס', 'Samos') },
  { id: 'ithaca', at: ['ithaca'], lv: [156, 164], name: L('איתקה', 'Ithaca') },
  { id: 'chios', at: ['chios'], lv: [166, 173], name: L('כיוס', 'Chios') },
  { id: 'kerkyra', at: ['kerkyra'], lv: [172, 178], name: L('קרקירה', 'Kerkyra') },
  { id: 'lesbos', at: ['mytilene'], lv: [186, 194], name: L('לסבוס', 'Lesbos') },
  { id: 'lemnos', at: ['hephaistia'], lv: [210, 220], name: L('למנוס', 'Lemnos') },
  { id: 'thera', at: ['thera'], lv: [230, 240], name: L('תרה', 'Thera') },
  { id: 'gorgon', at: ['gorgon'], lv: [250, 260], name: L('האי האחרון', 'The Last Island') },
  { id: 'olympus', at: ['olympus'], lv: [270, 280], name: L('האולימפוס', 'Mount Olympus') },
  { id: 'hesperides', at: ['hesperides'], lv: [285, 295], name: L('גן ההספרידות', 'Garden of the Hesperides') },
  { id: 'isles', at: [], wild: 'isles', lv: [100, 120], name: L('איים רחוקים', 'Far Isles') },
  { id: 'peaks', at: [], wild: 'peaks', lv: [150, 300], name: L('פסגות השלג', 'Snow Peaks') },
];

// ------------------------------------------------------------------ the species
// X(id, band, level, base, [he, en], ext). ext: t (tint), tk (tint strength, .55), o (kit options over the base's own), sk (skills),
// night (only at night), elite (the band's elite: never in a pack), hab ('wet' | 'wood' | 'cave': 'cave' only in caves, the
// others favoured on that ground), pk [min, max] (group size; default from the body's grouping), sz (x size, kept rising with level)
export const ROWS = [];
const X = (id, band, lv, b, n, ext = {}) => ROWS.push({ id, band, lv, b, name: L(n[0], n[1]), ...ext });
const AMAZON = { head: 'face', hair: '#3a2418', skin: '#d8a882', cloth: '#8a2a3a', cloth2: '#5a1a24', body: 'armor', metal: '#c8a040', weapon: 'spear', shield: 'pelta', shieldC: '#8a4a2a', build: .95 };

// ---- Fields of Elaia 1-6: the farms and olive groves round Val's home
X('obFieldRat', 'elaia', 1, 'sminthRat', ['עכברוש שדה', 'Field Rat']);
X('obGrainBeetle', 'elaia', 2, 'grainBeetle', ['חיפושית האסם', 'Granary Beetle']);
X('obHenThief', 'elaia', 2, 'polecat', ['גנב התרנגולות', 'Hen Thief']);
X('obCaveSpider', 'elaia', 3, 'spiderling', ['עכביש מערה', 'Cave Spiderling'], { hab: 'cave' });
X('obOliveCrow', 'elaia', 3, 'corax', ['עורב הזיתים', 'Olive Crow']);
X('obGoose', 'elaia', 3, 'templeGoose', ['אווז האחוזה', 'Estate Goose']);
X('obBilly', 'elaia', 4, 'wildGoat', ['תיש המדרון', 'Slope Billy']);
X('obOliveBoar', 'elaia', 5, 'boar', ['חזיר הזיתים', 'Olive-Grove Boar']);
X('obScarecrow', 'elaia', 5, 'strawWatch', ['דחליל הלילה', 'Night Scarecrow'], { night: true });
X('obOldTusk', 'elaia', 6, 'boar', ['ניב זקן', 'Old Tusk'], { elite: true, t: '#8a6a50' });
// ---- Attica 7-11
X('obGadfly', 'attica', 7, 'gadfly', ['זבוב סוסים', 'Horse Gadfly']);
X('obMole', 'attica', 7, 'fieldMole', ['חפרפרת הכרמים', 'Vineyard Mole']);
X('obMyrmex', 'attica', 8, 'myrmex', ['נמלת מירמקס', 'Myrmex Worker']);
X('obHornet', 'attica', 8, 'aristaeusWasp', ['צרעת ההימטוס', 'Hymettus Hornet']);
X('obMule', 'attica', 9, 'muleKicker', ['פרד המכרות', 'Laurion Mule']);
X('obPanSatyr', 'attica', 9, 'satyr', ['סאטיר של פאן', "Pan's Satyr"]);
X('obOwl', 'attica', 9, 'strix', ['ינשוף אתנה', "Athena's Owl"], { night: true, t: '#d8d0b0' });
X('obLaurionMiner', 'attica', 9, 'troglodyte', ['כורה לאוריון', 'Laurion Miner'], { hab: 'cave' });
X('obBacchant', 'attica', 10, 'maenad', ['מנאדה אטית', 'Attic Maenad']);
X('obMarathonBull', 'attica', 11, 'marathonBull', ['השור ממרתון', 'Bull of Marathon'], { elite: true });
// ---- the outer ring of Attica 12-16 (round Elaia, the Temple, Athens and Piraeus; RING): the land's own wild kinds, grown up
X('obHymSatyr', 'attica_out', 12, 'satyr', ['סאטיר ההימטוס', 'Hymettus Satyr'], { t: '#9a7a4a' });
X('obParnesWolf', 'attica_out', 12, 'wolf', ['זאב פרנס', 'Parnes Wolf'], { t: '#7a7a82' });
X('obParnesHarpy', 'attica_out', 13, 'harpy', ['הרפיה של פרנס', 'Harpy of Parnes'], { t: '#8a7ab0' });
X('obBrauronBoar', 'attica_out', 14, 'boar', ['חזיר בראורון', 'Brauron Boar'], { t: '#6a4a3a' });
X('obHighwayman', 'attica_out', 14, 'roadBandit', ['שודד דרכים של קיתירון', 'Kithairon Highwayman'], { t: '#7a6a50' });
X('obHymCentaur', 'attica_out', 15, 'centaurBrute', ['קנטאור ההימטוס', 'Hymettus Centaur'], { t: '#8a6a4a' });
X('obParnesWere', 'attica_out', 15, 'lycan', ['איש־זאב של פרנס', 'Werewolf of Parnes'], { night: true, t: '#5a5a6a' });
X('obLaurionCentipede', 'attica_out', 14, 'scolopendra', ['נדלית לאוריון', 'Laurion Centipede'], { hab: 'cave', t: '#8a7a6a' });
X('obCrommyonSow', 'attica_out', 16, 'boar', ['החזירה מקרומיון', 'Crommyonian Sow'], { elite: true, t: '#b88a7a' });
// ---- the Marches of Kithairon 17-22 (the outermost ring: meets the Isthmus 17-21, the Road of Dead Heroes and Lerna 21-24)
X('obMarchSatyr', 'attica_far', 17, 'satyr', ['סאטיר קיתירון', 'Kithairon Satyr'], { t: '#5a7a4a' });
X('obMarchWolf', 'attica_far', 17, 'wolf', ['זאב הגבול', 'March Wolf'], { t: '#4a4a5a' });
X('obEleusisHarpy', 'attica_far', 18, 'harpy', ['הרפיה מאלאוסיס', 'Eleusinian Harpy'], { t: '#b08a6a' });
X('obKerkyonWrestler', 'attica_far', 19, 'roadBandit', ['מתאבק של קרקיון', "Kerkyon's Wrestler"], { t: '#6a5a8a' });
X('obStrayBird', 'attica_far', 19, 'stymphalian', ['ציפור נחושת תועה', 'Stray Bronze-Bird'], { t: '#b0a060' });
X('obPholosCentaur', 'attica_far', 20, 'centaurBrute', ['קנטאור של פולוס', "Pholos' Centaur"], { t: '#5a4a3a' });
X('obAsoposLamia', 'attica_far', 21, 'lamia', ['למיה של האסופוס', 'Lamia of the Asopos'], { night: true, t: '#6a8a7a' });
X('obMarchSpider', 'attica_far', 20, 'trapdoorSpider', ['עכביש מלכודת של קיתירון', 'Kithairon Trapdoor'], { hab: 'cave', t: '#6a6a5a' });
X('obKithGryphon', 'attica_far', 22, 'gryphon', ['הגריפון של קיתירון', 'Gryphon of Kithairon'], { elite: true, t: '#c8a860' });
// ---- the Road of Dead Heroes 11-14
X('obGraveAsp', 'heroes', 11, 'boneAsp', ['אפעת הקברים', 'Grave Asp']);
X('obFallen', 'heroes', 12, 'skeleton', ['הופליט נופל', 'Fallen Hoplite']);
X('obMourner', 'heroes', 12, 'mourner', ['מקוננת', 'Wailing Mourner']);
X('obGraveHound', 'heroes', 13, 'hound', ['כלב הקברים', 'Grave Hound']);
X('obHeroShade', 'heroes', 13, 'shade', ['צל של גיבור', "Hero's Shade"]);
X('obKer', 'heroes', 13, 'keres', ['קר', 'Ker'], { night: true });
X('obGraveOoze', 'heroes', 13, 'caveOoze', ['רפש הקברים', 'Grave Ooze'], { hab: 'cave', t: '#7a8a9a' });
X('obHeroWraith', 'heroes', 14, 'heroWraith', ['רוח של גיבור', 'Wraith of a Hero'], { elite: true });
// ---- the Acheron Confluence 15-17
X('obLostSoul', 'acheron', 15, 'lostsoul', ['נשמה תועה', 'Lost Soul']);
X('obAsphodel', 'acheron', 15, 'asphodelCreeper', ['שרך האספודל', 'Asphodel Creeper']);
X('obFettered', 'acheron', 16, 'fetteredShade', ['צל כבול', 'Fettered Shade']);
X('obMiasma', 'acheron', 16, 'miasma', ['מיאזמה', 'Miasma']);
X('obBat', 'acheron', 16, 'nykteris', ['עטלף האכרון', 'Acheron Bat'], { night: true });
X('obCerbWhelp', 'acheron', 17, 'cerberusWhelp', ['גור קרברוס', 'Whelp of Cerberus']);
X('obEurynomos', 'acheron', 17, 'eurynomos', ['אאורינומוס', 'Eurynomos'], { elite: true });
// ---- the Isthmus 17-21 (Corinth, Epidauros)
X('obBadger', 'isthmus', 17, 'badger', ['גירית האיסתמוס', 'Isthmus Badger']);
X('obIsthWolf', 'isthmus', 18, 'wolf', ['זאב האיסתמוס', 'Isthmus Wolf']);
X('obSlinger', 'isthmus', 18, 'banditSlinger', ['קלע של סקירון', "Sciron's Slinger"]);
X('obBrigand', 'isthmus', 19, 'roadBandit', ['שודד של סיניס', "Sinis' Brigand"]);
X('obStag', 'isthmus', 19, 'artemisStag', ['איל אפידאורוס', 'Epidauros Stag']);
X('obCaveTick', 'isthmus', 19, 'bloodTick', ['קרצית מערות', 'Cave Tick'], { hab: 'cave' });
X('obCorLion', 'isthmus', 20, 'lion', ['אריה קורינתי', 'Corinthian Lion']);
X('obCorLycan', 'isthmus', 20, 'lycan', ['איש־זאב קורינתי', 'Corinthian Werewolf'], { night: true });
X('obNemeaCub', 'isthmus', 21, 'nemean', ['גור נמאה', 'Cub of Nemea'], { elite: true });
// ---- the Marshes of Lerna 21-24 (Argos)
X('obLernaSnake', 'lerna', 21, 'lernaSnake', ['נחשון לרנה', 'Lernaean Snakelet'], { hab: 'wet' });
X('obLetoFrog', 'lerna', 22, 'letoFrog', ['צפרדע לטו', "Leto's Frog"], { hab: 'wet' });
X('obLeech', 'lerna', 22, 'giantLeech', ['עלוקת הביצה', 'Bog Leech'], { hab: 'wet' });
X('obCroc', 'lerna', 23, 'marshCroc', ['תנין הביצות', 'Marsh Crocodile']);
X('obFrogman', 'lerna', 23, 'batrachian', ['איש־צפרדע של לרנה', 'Lernaean Frogman']);
X('obEmpusa', 'lerna', 23, 'empusa', ['אמפוסה', 'Empusa'], { night: true });
X('obOlm', 'lerna', 23, 'olm', ['אולם', 'Cave Olm'], { hab: 'cave' });
X('obHydraling', 'lerna', 24, 'hydraling', ['זרע ההידרה', 'Hydra Spawn'], { elite: true });
// ---- Lake Stymphalos 24-27
X('obGnat', 'stymph', 24, 'marshGnat', ['יתוש סטימפלוס', 'Stymphalian Gnat']);
X('obHeron', 'stymph', 24, 'spearHeron', ['אנפת החנית', 'Spear Heron'], { hab: 'wet' });
X('obSnapper', 'stymph', 25, 'marshSnapper', ['קנה הלוע', 'Snapping Reed'], { hab: 'wet' });
X('obStymBird', 'stymph', 25, 'stymphalian', ['ציפור סטימפלוס', 'Stymphalian Bird']);
X('obBogMound', 'stymph', 26, 'bogMound', ['גבעת הבוץ', 'Bog Mound']);
X('obMarshLight', 'stymph', 26, 'marshLight', ['אור הביצה', 'Marsh Light'], { night: true });
X('obBronzeMatron', 'stymph', 27, 'stymphalian', ['אם נוצות הנחושת', 'Bronze-Feather Matron'], { elite: true, t: '#c88a3a' });
// ---- Boeotia 26-30 (Thebes)
X('obThebCrow', 'boeotia', 26, 'corax', ['עורב תבאי', 'Theban Crow'], { t: '#6a6a8a' });
X('obFox', 'boeotia', 27, 'teumessianFox', ['השועל הטאומסי', 'Teumessian Fox']);
X('obBacchant2', 'boeotia', 28, 'maenad', ['בקכאנטית תבאית', 'Theban Bacchant'], { t: '#c86a8a' });
X('obSpartos', 'boeotia', 28, 'deserter', ['ספרטוס, זרע הדרקון', 'Spartos, Dragon-Sown'], { o: { head: 'crested', metal: '#6a8a5a', cloth: '#3a5a3a', cloth2: '#2a3a2a', shieldC: '#6a8a5a', crest: '#2a3a2a', skin: '#8a9a7a' } });
X('obVrykolakas', 'boeotia', 28, 'vrykolakas', ['ורוקולקס', 'Vrykolakas'], { night: true });
X('obTrapdoor', 'boeotia', 28, 'trapdoorSpider', ['עכביש מלכודת', 'Trapdoor Spider'], { hab: 'cave' });
X('obThebCentaur', 'boeotia', 29, 'centaurBrute', ['קנטאור קיתאירון', 'Kithairon Centaur']);
X('obPhix', 'boeotia', 30, 'sphinx', ['בת הספינקס', "Sphinx's Daughter"], { elite: true });
// ---- the Gulf of Kirrha 31-35
X('obHermit', 'kirrha', 31, 'shellHermit', ['סרטן נזיר', 'Kirrhaean Hermit'], { hab: 'wet' });
X('obWrecker', 'kirrha', 31, 'wrecker', ['שודד חופי קירה', 'Kirrha Wrecker']);
X('obFiddler', 'kirrha', 32, 'fiddlerBrute', ['כנר הגאות', 'Tide Fiddler'], { hab: 'wet' });
X('obSnapTurtle', 'kirrha', 32, 'snapTurtle', ['צב הסלעים', 'Rock Snapper']);
X('obMantis', 'kirrha', 33, 'mantisShrimp', ['שרימפס גמל־שלמה', 'Mantis Shrimp'], { hab: 'wet' });
X('obDrowned', 'kirrha', 33, 'skeleton', ['מלח טבוע', 'Drowned Sailor'], { night: true, t: '#7d958a' });
X('obCoralWarden', 'kirrha', 34, 'coralWarden', ['שומר האלמוג', 'Coral Warden']);
X('obKarkinos', 'kirrha', 35, 'karkinos', ['קרקינוס הגדול', 'Great Karkinos'], { elite: true });
// ---- the Slopes of Parnassus 36-40 (Delphi, the Omphalos)
X('obParnRam', 'parnassus', 36, 'rockRam', ['איל הפרנסוס', 'Parnassus Ram']);
X('obKore', 'parnassus', 37, 'kourai', ['קורה של האורקל', 'Oracle Kore']);
X('obAmphora', 'parnassus', 37, 'amphoraGolem', ['כד המנחות', 'Offering Amphora']);
X('obStoneborn', 'parnassus', 38, 'stoneborn', ['יליד אבני דאוקליון', "Deucalion's Stoneborn"]);
X('obPythiaMask', 'parnassus', 38, 'tragicMask', ['מסכת הפיתיה', "Pythia's Mask"], { night: true });
X('obCorycian', 'parnassus', 38, 'sporeling', ['נבגי המערה הקורוקית', 'Corycian Sporeling'], { hab: 'cave' });
X('obPyCultist', 'parnassus', 39, 'sandSeer', ['כוהנת פיתון', 'Python Cultist'], { o: { cloth: '#2a5a3a', cloth2: '#1a3a24', glowC: '#8fe05a', glow: '#8fe05a' } });
X('obPythonBrood', 'parnassus', 40, 'pythonling', ['צאצא פיתון', "Python's Brood"], { elite: true });
// ---- the Library and Naupaktos 40-45
X('obInkImp', 'library', 40, 'kobalos', ['שד הדיו', 'Ink Imp'], { t: '#4a5a8a' });
X('obScrollThief', 'library', 41, 'tombRobber', ['גנב המגילות', 'Scroll Thief']);
X('obNaupGull', 'library', 41, 'plunderGull', ['שחף נאופקטוס', 'Naupaktos Gull']);
X('obWarden', 'library', 42, 'hollowHoplite', ['שומר הספרייה', 'Library Warden']);
X('obGlowLeech', 'library', 42, 'glowLeech', ['עלוקה זוהרת', 'Glow Leech'], { hab: 'cave' });
X('obTelchine', 'library', 43, 'telchine', ['טלכין נפח', 'Telchine Smith']);
X('obInkShade', 'library', 43, 'smokeShade', ['צל הדיו', 'Ink Shade'], { night: true, t: '#3a3a6a' });
X('obShipwright', 'library', 44, 'deserter', ['בונה ספינות עריק', 'Renegade Shipwright'], { o: { weapon: 'axe', shield: null, head: 'face', hair: '#3a2a1a', body: 'rags', cloth: '#6a5a3a', cloth2: '#4a3a22' } });
X('obArchivist', 'library', 45, 'bronzeAutomaton', ['ארכיונאי הנחושת', 'Bronze Archivist'], { elite: true });
// ---- the Vale of Elis 44-47 (Olympia)
X('obElisHind', 'elis', 44, 'ceryneianHind', ['איילת אליס', 'Hind of Elis']);
X('obElisBear', 'elis', 45, 'arcadianBear', ['דוב ארקדי', 'Arcadian Bear']);
X('obAlphStrix', 'elis', 45, 'strix', ['סטריקס של האלפאוס', 'Alpheios Strix'], { night: true });
X('obCentaur', 'elis', 46, 'centaur', ['קנטאור אלאי', 'Elean Centaur']);
X('obAthlete', 'elis', 46, 'roadBandit', ['אתלט מושפל', 'Disgraced Athlete'], { o: { head: 'face', hair: '#2a1a12', body: 'bare', shield: null, weapon: 'none', cloth: '#e8e0d0', cloth2: '#c8b890' } });
X('obAurochs', 'elis', 47, 'aurochs', ['פר זאוס', "Zeus' Aurochs"], { elite: true });
// ---- Laconia 46-51 (Sparta, Gytheion)
X('obHelot', 'laconia', 46, 'roadBandit', ['הילוט מורד', 'Helot Rebel'], { o: { head: 'hood', cloth: '#5a4a3a', cloth2: '#3a2a1a', shield: null, weapon: 'sickle' } });
X('obTayLynx', 'laconia', 47, 'lynx', ['לינקס הטאיגטוס', 'Taygetos Lynx']);
X('obExile', 'laconia', 48, 'deserter', ['גולה ספרטני', 'Spartan Exile'], { o: { head: 'crested', cloth: '#a82a2a', crest: '#c83a2a', shield: 'round', shieldC: '#a87a3a', shieldF: '#c83a2a' } });
X('obPardus', 'laconia', 49, 'pardus', ['נמר לקוני', 'Laconian Leopard']);
X('obIsopod', 'laconia', 49, 'caveIsopod', ['איזופוד ענק', 'Giant Isopod'], { hab: 'cave' });
X('obGytTriton', 'laconia', 50, 'triton', ['טריטון גיתאון', 'Gytheion Triton']);
X('obKrypteia', 'laconia', 50, 'tombRobber', ['מתנקש הקריפטיאה', 'Krypteia Stalker'], { night: true, o: { cloth: '#2a2a2a', cloth2: '#1a1a1a' } });
X('obTayTusk', 'laconia', 51, 'boar', ['ניב הטאיגטוס', 'Taygetos Tusk'], { elite: true, t: '#5a3a2a' });
// ---- Messenia 50-54 (Pylos)
X('obSandEel', 'messenia', 50, 'sandEel', ['צלופח החול', 'Sand Eel']);
X('obMonitor', 'messenia', 51, 'desertMonitor', ['כוח פילוס', 'Pylian Monitor']);
X('obPylRaider', 'messenia', 52, 'banditSlinger', ['פושט פילי', 'Pylian Raider'], { t: '#8a6a4a' });
X('obDuneWraith', 'messenia', 52, 'dustWraith', ['רוח הדיונה', 'Dune Wraith'], { night: true });
X('obScolo', 'messenia', 53, 'scolopendra', ['נדל ענק', 'Giant Scolopendra']);
X('obNeleusMare', 'messenia', 54, 'diomedesMare', ['סוסת נלאוס', "Neleus' Wild Mare"], { elite: true, t: '#c8a080' });
// ---- Thessaly 52-58 (Larisa, Iolkos)
X('obThessWolf', 'thessaly', 53, 'wolf', ['זאב תסלי', 'Thessalian Wolf'], { t: '#8a8070' });
X('obPelionBear', 'thessaly', 54, 'arcadianBear', ['דוב הפליון', 'Pelion Bear'], { t: '#4a3a30' });
X('obLapith', 'thessaly', 55, 'kouretes', ['לוחם לפיתי', 'Lapith Warrior'], { t: '#a8907a' });
X('obArgoDeserter', 'thessaly', 55, 'wrecker', ['עריק מן הארגו', 'Argo Deserter'], { o: { weapon: 'sword', shield: 'round', shieldC: '#3a5a7a' } });
X('obPelionCent', 'thessaly', 56, 'centaurBrute', ['קנטאור הפליון', 'Pelion Centaur'], { t: '#6a4a3a' });
X('obPitch', 'thessaly', 56, 'pitchOoze', ['רפש זפת', 'Pitch Ooze'], { hab: 'cave' });
X('obWitch', 'thessaly', 57, 'sandSeer', ['מכשפה תסלית', 'Thessalian Witch'], { night: true, o: { cloth: '#3a1a3a', cloth2: '#2a102a', glowC: '#c86aff', glow: '#c86aff' } });
X('obWarhorse', 'thessaly', 58, 'diomedesMare', ['סוס הקרב התסלי', 'Thessalian Warhorse'], { elite: true, t: '#3a3030' });
// ---- the Pindus Foothills 60-64 (Trikka): from here the people of the land use skills
X('obAsclAsp', 'pindus', 60, 'asp', ['נחש אסקלפיוס', 'Asclepian Snake']);
X('obPlague', 'pindus', 61, 'miasma', ['ענן המגפה', 'Plague Cloud'], { t: '#8aa04a' });
X('obTrikStrix', 'pindus', 61, 'strix', ['סטריקס של טריקה', 'Strix of Trikka'], { night: true, t: '#5a4a6a' });
X('obCorybant', 'pindus', 62, 'maenad', ['קוריבנטית', 'Corybant Dancer'], { sk: ['heal'], t: '#e8a060' });
X('obPindIbex', 'pindus', 62, 'rockRam', ['יעל הפינדוס', 'Pindus Ibex'], { t: '#a8987a' });
X('obTrikHoplite', 'pindus', 63, 'deserter', ['הופליט טריקאי', 'Trikkan Hoplite'], { sk: ['bash'], o: { head: 'crested', cloth: '#2a4a8a', cloth2: '#1a2a5a', crest: '#e8e0c0', shield: 'round', shieldC: '#c8a040', shieldF: '#2a4a8a' } });
X('obPindGigas', 'pindus', 64, 'gegenes', ['גיגאס הפינדוס', 'Pindus Gigas'], { elite: true, sk: ['slam'] });
// ---- Crete 65-70 (Knossos, Chania)
X('obKrikri', 'crete', 65, 'wildGoat', ['קרי־קרי', 'Kri-kri Ibex'], { t: '#a8805a' });
X('obAmphis', 'crete', 66, 'amphisbaena', ['אמפיסביינה', 'Amphisbaena']);
X('obCretanBat', 'crete', 66, 'nykteris', ['עטלף מערות כרתים', 'Cretan Cave Bat'], { night: true, t: '#6a4a3a' });
X('obKouretes', 'crete', 66, 'kouretes', ['רקדן הקורטס', 'Kouretes Dancer'], { sk: ['bash'] });
X('obSnakePriestess', 'crete', 67, 'sandSeer', ['כוהנת הנחשים', 'Minoan Snake Priestess'], { sk: ['heal'], o: { head: 'face', hair: '#1a1210', skin: '#d8a882', cloth: '#c8a040', cloth2: '#2a5a8a', glowC: '#8fe05a', glow: '#8fe05a' } });
X('obIdaean', 'crete', 67, 'kobalos', ['קובלוס אידאי', 'Idaean Kobalos'], { hab: 'cave', t: '#8a7a5a' });
X('obCretanBull', 'crete', 68, 'marathonBull', ['שור כרתי', 'Cretan Bull'], { t: '#f0e8e0' });
X('obMinosBull', 'crete', 70, 'khalkotauros', ['שור מינוס', 'Bull of Minos'], { elite: true });
// ---- the Maze and East Crete 73-79 (the Labyrinth, Zakros)
X('obMazeCentipede', 'maze', 74, 'scolopendra', ['נדל המבוך', 'Maze Centipede'], { t: '#5a2a2a' });
X('obMazeShade', 'maze', 75, 'fetteredShade', ['צל המבוך', 'Shade of the Maze'], { t: '#6a5a8a' });
X('obMazeMourner', 'maze', 75, 'mourner', ['מקוננת המבוך', 'Mourner of the Maze'], { night: true, t: '#8a6a5a' });
X('obAsterionKin', 'maze', 76, 'minotaurKin', ['בן אסטריון', 'Child of Asterion'], { sk: ['charge'] });
X('obCorsair', 'maze', 77, 'banditSlinger', ['שודד ים מזקרוס', 'Zakros Corsair'], { sk: ['volley'], o: { head: 'face', hair: '#1a1a1a', cloth: '#2a4a6a', cloth2: '#1a2a3a', cape: '#5a1a1a' } });
X('obArachneKin', 'maze', 77, 'arachne', ['בת ארכנה', 'Daughter of Arachne'], { hab: 'cave', sk: ['blink'] });
X('obDaedalus', 'maze', 78, 'bronzeAutomaton', ['אוטומט של דדלוס', "Daedalus' Automaton"], { sk: ['bash'], t: '#d8a050' });
X('obZakrosGiant', 'maze', 79, 'screeGolem', ['ענק הנחושת של זקרוס', 'Bronze Giant of Zakros'], { elite: true, sk: ['slam'], t: '#c88a3a' });
// ---- Macedon 75-82 (Dion, Pella)
X('obMacBear', 'macedon', 77, 'arcadianBear', ['דוב מקדוני', 'Macedonian Bear'], { t: '#2a2420' });
X('obDionLion', 'macedon', 78, 'lion', ['אריה מרגלות האולימפוס', 'Foothill Lion'], { t: '#c8a060' });
X('obPeltast', 'macedon', 79, 'roadBandit', ['פלטסט תראקי', 'Thracian Peltast'], { sk: ['volley'], o: { shield: 'pelta', shieldC: '#8a5a2a', weapon: 'javelin', head: 'face', hair: '#c89a5a', cloth: '#3a6a3a', cloth2: '#2a4a2a' } });
X('obPhalangite', 'macedon', 80, 'deserter', ['פלנגיט מקדוני', 'Macedonian Phalangite'], { sk: ['charge', 'bash'], o: { head: 'crested', cloth: '#5a2a5a', cloth2: '#3a1a3a', crest: '#c8a040', shield: 'round', shieldC: '#c8a040', shieldF: '#5a2a5a' } });
X('obThraceLycan', 'macedon', 80, 'lycan', ['איש־זאב תראקי', 'Thracian Werewolf'], { night: true, sk: ['charge'], t: '#7a6a5a' });
X('obCrystal', 'macedon', 81, 'crystalGolem', ['גולם בדולח', 'Crystal Golem'], { hab: 'cave', sk: ['slam'] });
X('obDiomedesMare', 'macedon', 82, 'diomedesMare', ['סוסת דיומדס', 'Mare of Diomedes'], { elite: true });
// ---- Rhodes 86-95
X('obHeliosHawk', 'rhodes', 87, 'cinderHawk', ['נץ הליוס', 'Hawk of Helios'], { t: '#ffd080' });
X('obRhodSlinger', 'rhodes', 89, 'banditSlinger', ['קלע רודי', 'Rhodian Slinger'], { sk: ['volley'], o: { head: 'face', hair: '#5a3a1a', cloth: '#e8d8b0', cloth2: '#c8a060' } });
X('obTelchSorc', 'rhodes', 90, 'telchine', ['מכשף טלכיני', 'Telchine Sorcerer'], { sk: ['blink'], t: '#5a8aa8' });
X('obEmberOozelet', 'rhodes', 90, 'caveOozelet', ['רפשון גחלים', 'Ember Oozelet'], { hab: 'cave', t: '#ff8a4a' });
X('obRhodKouros', 'rhodes', 91, 'kourai', ['קורוס נחושת רודי', 'Bronze Kouros of Rhodes'], { sk: ['bash'], t: '#d8a050' });
X('obSunShade', 'rhodes', 92, 'smokeShade', ['צל שהשמש דחתה', 'Sun-Spurned Shade'], { night: true, t: '#ffa040' });
X('obColossusChild', 'rhodes', 95, 'bronzeAutomaton', ['ילד הקולוסוס', 'Child of the Colossus'], { elite: true, sk: ['slam'], t: '#e0b060' });
// ---- Epirus 100-108 (Dodona)
X('obOracleDove', 'epirus', 100, 'corax', ['יונת דודונה', 'Oracle Dove'], { t: '#f0f0f0', tk: .8 });
X('obBramble', 'epirus', 102, 'brambleLash', ['שוט הקוצים', 'Epirote Bramble']);
X('obToadstool', 'epirus', 103, 'toadstool', ['פטריית האלונים', 'Oak Toadstool']);
X('obDodonaDryad', 'epirus', 104, 'dryad', ['דריאדת דודונה', 'Dryad of Dodona'], { sk: ['heal'] });
X('obAcherusia', 'epirus', 105, 'marshLight', ['אור אכרוסיה', 'Acherusian Light'], { night: true, t: '#9fe8ff' });
X('obEpiTroglo', 'epirus', 105, 'troglodyte', ['טרוגלודיט אפירי', 'Epirote Troglodyte'], { hab: 'cave', sk: ['bash'], t: '#7a8a9a' });
X('obSelloi', 'epirus', 106, 'sandSeer', ['כוהן סלוי', 'Selloi Priest'], { sk: ['heal', 'blink'], o: { cloth: '#6a5a3a', cloth2: '#4a3a2a', head: 'face', hair: '#8a8a8a', glowC: '#cfe8a0' } });
X('obMossborn', 'epirus', 108, 'stoneborn', ['יליד הטחב', 'Mossborn of Dodona'], { elite: true, sk: ['slam'], t: '#7a9a5a' });
// ---- Naxos 108-113
X('obVineMaw', 'naxos', 108, 'marshSnapper', ['לוע הגפן', 'Vine Maw'], { t: '#7a3a6a' });
X('obWineOoze', 'naxos', 109, 'caveOoze', ['רפש היין', 'Wine Ooze'], { t: '#8a2a5a' });
X('obDionSatyr', 'naxos', 110, 'satyr', ['סאטיר של דיוניסוס', 'Satyr of Dionysus'], { sk: ['charge'], t: '#a86a8a' });
X('obNaxMaenad', 'naxos', 110, 'maenad', ['מנאדה נקסית', 'Naxian Maenad'], { sk: ['heal'], t: '#c84a8a' });
X('obPanther', 'naxos', 111, 'pardus', ['פנתר דיוניסוס', 'Panther of Dionysus'], { t: '#2a2a3a' });
X('obAriadne', 'naxos', 111, 'tragicMask', ['רוח אריאדנה', "Ariadne's Wraith"], { night: true, sk: ['blink'], t: '#d8a8c8' });
X('obTyrrhene', 'naxos', 113, 'wrecker', ['קפטן טירני', 'Tyrrhenian Captain'], { elite: true, sk: ['charge', 'bash'], o: { weapon: 'sword', shield: 'round', shieldC: '#5a2a5a', head: 'face', hair: '#1a1a1a', cape: '#5a1a3a' } });
// ---- Kos 113-118
X('obSilkWasp', 'kos', 113, 'aristaeusWasp', ['צרעת המשי של קוס', 'Koan Silkwasp'], { t: '#e8e0f0' });
X('obSporeGhoul', 'kos', 114, 'sporeling', ['גוול הנבגים', 'Spore Ghoul'], { sk: ['heal'], t: '#c8a0c8' });
X('obMeropsHarpy', 'kos', 115, 'harpy', ['הרפיית מרופס', 'Merops Harpy']);
X('obShoreMonitor', 'kos', 116, 'desertMonitor', ['כוח החוף', 'Shore Monitor'], { t: '#5a7a6a' });
X('obKosKer', 'kos', 116, 'keres', ['קר של קוס', 'Ker of Kos'], { night: true, sk: ['blink'], t: '#8a5a7a' });
X('obKosHoplite', 'kos', 117, 'hollowHoplite', ['השריון הריק של קוס', 'Hollow Guard of Kos'], { sk: ['bash'], t: '#a8a8b8' });
X('obPolybotes', 'kos', 118, 'laistrygon', ['זרע פוליבוטס', "Polybotes' Spawn"], { elite: true, sk: ['slam', 'charge'], t: '#8a7a9a' });
// ---- Mykonos 118-123 (the giants' bones)
X('obMykGull', 'mykonos', 118, 'plunderGull', ['שחף מיקונוס', 'Mykonos Gull'], { t: '#d8e0f0' });
X('obRockSiren', 'mykonos', 119, 'siren', ['סירנת הסלעים', 'Rock Siren'], { sk: ['blink'] });
X('obMillGolem', 'mykonos', 120, 'amphoraGolem', ['גולם הטחנה', 'Mill Golem'], { t: '#e8e0d0' });
X('obDelosCrab', 'mykonos', 120, 'karkinos', ['סרטן דלוס', 'Delian Crab'], { t: '#c86a4a' });
X('obGiantBones', 'mykonos', 121, 'skeleton', ['עצמות ענק', "Giant's Bones"], { sk: ['bash', 'slam'], sz: 1.3 });
X('obMykDrowned', 'mykonos', 121, 'vrykolakas', ['טבוע מיקונוס', 'Drowned of Mykonos'], { night: true, sk: ['charge'], t: '#7d958a' });
X('obGiantShade', 'mykonos', 123, 'heroWraith', ['צל הענק', "Giant's Shade"], { elite: true, sk: ['charge', 'blink'], t: '#a8b8d8' });
// ---- the Kastoria Lakes 127-133
X('obBeaver', 'kastoria', 127, 'badger', ['בונה ענק', 'Giant Beaver'], { t: '#6a4a2a', hab: 'wet' });
X('obKastWolf', 'kastoria', 128, 'wolf', ['זאב קסטוריה', 'Kastorian Wolf'], { t: '#5a5a5a' });
X('obLakeCroc', 'kastoria', 129, 'marshCroc', ['תנין האגם', 'Lake Crocodile'], { t: '#4a5a3a' });
X('obTrapper', 'kastoria', 130, 'roadBandit', ['צייד פרוות', 'Fur Trapper'], { sk: ['volley'], o: { weapon: 'bow', shield: null, head: 'hood', body: 'fur', cloth: '#5a4a3a', cloth2: '#3a2a1a', furC: '#6a4a2a', quiver: true } });
X('obKastVryk', 'kastoria', 131, 'vrykolakas', ['ורוקולקס של האגם', 'Lake Vrykolakas'], { night: true, sk: ['blink'], t: '#6a7a9a' });
X('obBrownBear', 'kastoria', 131, 'arcadianBear', ['דוב חום', 'Brown Bear'], { t: '#5a3a22' });
X('obLakeHydra', 'kastoria', 133, 'hydraling', ['הידרת האגם', 'Lake Hydra'], { elite: true, t: '#3a5a6a' });
// ---- the Island of No Return 127-133
X('obEcholing', 'noreturn', 127, 'marshLight', ['הד תועה', 'Echo Wisp'], { t: '#c8d8f0' });
X('obNRMourner', 'noreturn', 128, 'mourner', ['מקוננת האי', 'Isle Mourner'], { t: '#8a9ab0' });
X('obNRHoplite', 'noreturn', 129, 'hollowHoplite', ['הופליט חלול', 'Hollow Hoplite'], { sk: ['bash', 'charge'] });
X('obSquall', 'noreturn', 130, 'harpy', ['הרפיית הסערה', 'Squall Harpy'], { t: '#8a8a9a' });
X('obNRKer', 'noreturn', 130, 'keres', ['קר האי', 'Ker of the Isle'], { night: true, sk: ['blink'], t: '#5a3a5a' });
X('obNRScolo', 'noreturn', 131, 'scolopendra', ['נדל המערות', 'Cave Scolopendra'], { hab: 'cave', t: '#3a3a4a' });
X('obReaper', 'noreturn', 132, 'reaper', ['קוצר הנשמות', 'Soul Reaper'], { sk: ['blink'] });
X('obIsleCyclops', 'noreturn', 133, 'cyclops', ['קיקלופ האי', 'Cyclops of the Isle'], { elite: true, sk: ['slam'], t: '#9a8a7a' });
// ---- Samos 146-154 (Hera's island)
X('obPeacock', 'samos', 146, 'templeGoose', ['טווס הרה', "Hera's Peacock"], { o: { c: '#2a6a9a', l: '#4a9ac8', wc: '#2a8a6a', tail: 'fan', crest: '#2ab8c8' } });
X('obSamLioness', 'samos', 148, 'lion', ['לביאה סאמית', 'Samian Lioness'], { t: '#d8b080' });
X('obTunnelWorm', 'samos', 149, 'sandMaw', ['תולעת המנהרה', "Eupalinos' Tunnel Worm"]);
X('obSamHoplite', 'samos', 150, 'deserter', ['הופליט סאמי', 'Samian Hoplite'], { sk: ['bash', 'charge'], o: { head: 'crested', cloth: '#2a5a8a', cloth2: '#1a3a5a', crest: '#f0f0f0', shield: 'round', shieldC: '#c8a040', shieldF: '#2a5a8a' } });
X('obHeraFury', 'samos', 151, 'frostShade', ['זעם הרה', "Hera's Fury"], { night: true, sk: ['blink'], t: '#e8c060' });
X('obSamCrystal', 'samos', 152, 'crystalGolem', ['גולם האמתיסט', 'Amethyst Golem'], { hab: 'cave', sk: ['slam'], t: '#c8a0ff' });
X('obSamPriestess', 'samos', 152, 'sandSeer', ['כוהנת הרה', 'Priestess of Hera'], { sk: ['heal', 'blink'], o: { head: 'face', hair: '#3a2418', skin: '#d8a882', cloth: '#e8e0d0', cloth2: '#2a5a8a', glowC: '#9fe8ff', glow: '#9fe8ff' } });
X('obNeas', 'samos', 154, 'aurochs', ['ניאס', 'Neas of Samos'], { elite: true, t: '#3a2a2a' });
// ---- Ithaca 156-164 (the Odyssey)
X('obCirceSwine', 'ithaca', 156, 'boar', ['חזיר של קירקה', "Circe's Swine"], { t: '#e8b0a0' });
X('obLotus', 'ithaca', 157, 'lotusBloom', ['פרח הלוטוס', 'Lotus Bloom']);
X('obSuitor', 'ithaca', 158, 'roadBandit', ['מחזר שיכור', 'Drunken Suitor'], { sk: ['bash'], o: { head: 'face', hair: '#3a2a1a', cloth: '#7a2a5a', cloth2: '#4a1a3a', body: 'robe', shieldC: '#7a5a3a' } });
X('obScyllaPup', 'ithaca', 159, 'scyllaPup', ['גור סקילה', 'Scylla Pup']);
X('obAeolus', 'ithaca', 160, 'boread', ['רוח איאולוס', 'Wind of Aeolus'], { sk: ['blink'], t: '#c8e0f0' });
X('obTeiresias', 'ithaca', 160, 'shade', ['צל טירסיאס', "Teiresias' Shade"], { night: true, sk: ['blink', 'heal'], t: '#c8c0e0' });
X('obPolyphKin', 'ithaca', 162, 'cyclops', ['בן משפחת פוליפמוס', "Polyphemus' Kin"], { hab: 'cave', sk: ['slam'] });
X('obLaistrygon', 'ithaca', 164, 'laistrygon', ['לייסטריגוני', 'Laestrygonian'], { elite: true, sk: ['slam', 'charge'] });
// ---- Chios 166-173 (Orion's hunting grounds)
X('obMasticBeetle', 'chios', 166, 'stagBeetle', ['חיפושית המסטיק', 'Mastic Beetle']);
X('obOrionHound', 'chios', 167, 'hound', ['כלב אוריון', "Orion's Hound"], { t: '#8a7a6a' });
X('obMasticDryad', 'chios', 168, 'dryad', ['דריאדת המסטיק', 'Mastic Dryad'], { sk: ['heal', 'blink'], t: '#c8d8a0' });
X('obChiosLamia', 'chios', 169, 'lamia', ['למיה של כיוס', 'Lamia of Chios'], { night: true, sk: ['blink'] });
X('obHuntsman', 'chios', 170, 'deserter', ['צייד של אוריון', "Orion's Huntsman"], { sk: ['volley'], o: { weapon: 'bow', shield: null, head: 'face', hair: '#6a4a2a', body: 'fur', cloth: '#5a6a3a', cloth2: '#3a4a22', furC: '#6a5a3a', quiver: true } });
X('obOrionScorpion', 'chios', 173, 'scorpion', ['עקרב אוריון', "Orion's Scorpion"], { elite: true, t: '#2a1a2a', sz: 1.2 });
// ---- Kerkyra 172-178 (Scheria of the Phaeacians)
X('obCorfuBoar', 'kerkyra', 172, 'boar', ['חזיר קרקירה', 'Corfiot Boar'], { t: '#3a2a1a' });
X('obScheriaLynx', 'kerkyra', 173, 'lynx', ['לינקס שריה', 'Scherian Lynx'], { t: '#c8a070' });
X('obThornTreant', 'kerkyra', 174, 'thornPillar', ['עמוד הקוצים', 'Thorn Treant']);
X('obOarsman', 'kerkyra', 175, 'wrecker', ['חותר פאיאקי', 'Phaeacian Oarsman'], { sk: ['charge'], o: { weapon: 'trident', head: 'face', hair: '#1a1a1a', cloth: '#2a7a8a', cloth2: '#1a4a5a' } });
X('obCorfuEmpusa', 'kerkyra', 176, 'empusa', ['אמפוסה של קרקירה', 'Corfiot Empusa'], { night: true, sk: ['blink'], t: '#c85a5a' });
X('obCorfuGorgon', 'kerkyra', 178, 'gorgonite', ['הגורגונה של קרקירה', 'Gorgon of Corfu'], { elite: true, sk: ['blink'] });
// ---- Lesbos 186-194 (the Amazons of Myrina)
X('obLesLion', 'lesbos', 186, 'lion', ['אריה לסבוס', 'Lion of Lesbos'], { t: '#b8885a' });
X('obLesRam', 'lesbos', 187, 'goldenRam', ['איל מיטילנה', 'Mytilene Ram'], { t: '#d8d0c0' });
X('obAmazon', 'lesbos', 188, 'deserter', ['אמזונה ממירינה', 'Amazon of Myrina'], { sk: ['charge', 'bash'], o: AMAZON });
X('obAmazPriestess', 'lesbos', 189, 'sandSeer', ['כוהנת אמזונה', 'Amazon Priestess'], { sk: ['heal', 'blink'], o: { head: 'face', hair: '#5a2a12', skin: '#d8a882', cloth: '#8a2a3a', cloth2: '#c8a040', glowC: '#ffd04a' } });
X('obAmazArcher', 'lesbos', 190, 'deserter', ['קשתת אמזונה', 'Amazon Archer'], { sk: ['volley'], o: { ...AMAZON, weapon: 'bow', shield: null, quiver: true } });
X('obLesSiren', 'lesbos', 191, 'siren', ['הסירנה השרה', 'Singing Siren'], { night: true, sk: ['blink'], t: '#e0c0f0' });
X('obMyrina', 'lesbos', 194, 'deserter', ['המלכה מירינה', 'Queen Myrina'], { elite: true, sk: ['charge', 'bash', 'slam'], sz: 1.1, o: { ...AMAZON, cape: '#8a1a2a', metal: '#e8c060', shieldC: '#e8c060' } });
// ---- Lemnos 210-220 (Hephaestus' forge)
X('obForgeBeetle', 'lemnos', 210, 'fireBeetle', ['חיפושית הכור', 'Forge Beetle']);
X('obCinderHawk', 'lemnos', 211, 'cinderHawk', ['נץ הגחלים', 'Cinder Hawk']);
X('obCabeiri', 'lemnos', 212, 'ashSmith', ['נפח קבירי', 'Cabeiri Smith'], { sk: ['slam'] });
X('obLavaSpawn', 'lemnos', 213, 'lavaSpawn', ['צאצא הלבה', 'Lava Spawn']);
X('obForgeTick', 'lemnos', 213, 'bloodTick', ['קרצית הגחלים', 'Ember Tick'], { hab: 'cave', t: '#ff6a2a' });
X('obForgeAuto', 'lemnos', 214, 'bronzeAutomaton', ['אוטומט הכור', 'Forge Automaton'], { sk: ['charge', 'bash'], t: '#a86a3a' });
X('obLemSmoke', 'lemnos', 215, 'smokeShade', ['צל העשן', 'Smoke Shade'], { night: true, sk: ['blink'] });
X('obObsColossus', 'lemnos', 220, 'obsidianBrute', ['ענק האובסידיאן', 'Obsidian Colossus'], { elite: true, sk: ['slam', 'charge'] });
// ---- Thera 230-240 (the burning island)
X('obSalamander', 'thera', 230, 'salamander', ['סלמנדרת תרה', 'Theran Salamander']);
X('obEmberFrill', 'thera', 231, 'emberFrill', ['לטאת הגחלים', 'Ember Frill']);
X('obCinderViper', 'thera', 232, 'cinderViper', ['צפע הגחלים', 'Cinder Viper']);
X('obEnceBrood', 'thera', 233, 'enceladusBrood', ['צאצא אנקלדוס', 'Brood of Enceladus']);
X('obAshWraith', 'thera', 234, 'dustWraith', ['רוח האפר', 'Ash Wraith'], { night: true, t: '#5a5050' });
X('obMagmaOoze', 'thera', 235, 'pitchOoze', ['רפש המאגמה', 'Magma Ooze'], { hab: 'cave', t: '#ff6a1a' });
X('obChimera', 'thera', 236, 'chimeraWhelp', ['גור הכימרה', 'Chimera Whelp']);
X('obAtlantean', 'thera', 237, 'hollowHoplite', ['לוחם אטלנטי', 'Atlantean Ghost Warrior'], { sk: ['charge', 'bash', 'blink'], t: '#5ab8c8' });
X('obTyphonSpawn', 'thera', 240, 'typhonling', ['צאצא טיפון', "Typhon's Spawn"], { elite: true });
// ---- the Last Island 250-260 (the Gorgons)
X('obGorAmph', 'gorgon', 250, 'amphisbaena', ['אמפיסביינת האבן', 'Stone Amphisbaena'], { t: '#8a8a7a' });
X('obGorBasilisk', 'gorgon', 251, 'basilisk', ['בזיליסק', 'Basilisk']);
X('obPetrified', 'gorgon', 252, 'stoneSoldier', ['הופליט מאובן', 'Petrified Hoplite'], { sk: ['bash', 'charge'] });
X('obStoneSerpent', 'gorgon', 253, 'serpent', ['נחש עין האבן', 'Stone-Eyed Serpent'], { t: '#7a8a6a' });
X('obGorgonite', 'gorgon', 254, 'gorgonite', ['גורגונית', 'Gorgonite'], { sk: ['blink'] });
X('obGorKer', 'gorgon', 255, 'keres', ['קר של הגורגונות', 'Ker of the Gorgons'], { night: true, sk: ['blink'], t: '#3a5a3a' });
X('obGorSpider', 'gorgon', 255, 'trapdoorSpider', ['עכביש האבן', 'Stone Spider'], { hab: 'cave', t: '#8a8a7a' });
X('obGraeae', 'gorgon', 256, 'sandSeer', ['אחות הגראיות', 'Graeae Hag'], { sk: ['heal', 'blink'], o: { head: 'hood', cloth: '#5a5a5a', cloth2: '#3a3a3a', hunch: true, glowC: '#ff4a4a', glow: '#ff4a4a' } });
X('obStheno', 'gorgon', 260, 'lamia', ['צאצאית סתנו', "Stheno's Brood"], { elite: true, sk: ['blink', 'charge'], t: '#3a6a4a' });
// ---- Mount Olympus 270-280
X('obSnowPardus', 'olympus', 270, 'pardus', ['נמר שלג', 'Snow Leopard'], { t: '#e8e8f0', tk: .8 });
X('obZeusEagle', 'olympus', 271, 'aethon', ['נשר זאוס', 'Eagle of Zeus'], { t: '#c8a040' });
X('obBoread', 'olympus', 272, 'boread', ['בוראד', 'Boread'], { sk: ['blink'] });
X('obFrostMaiden', 'olympus', 273, 'khione', ['עלמת הכפור', "Khione's Frost Maiden"], { sk: ['blink', 'heal'] });
X('obOlyGryphon', 'olympus', 274, 'gryphon', ['גריפון אולימפי', 'Olympian Gryphon']);
X('obOlyFrost', 'olympus', 275, 'frostShade', ['צל הכפור', 'Frost Shade'], { night: true, sk: ['blink'] });
X('obPhlegra', 'olympus', 276, 'gegenes', ['גיגאס מפלגרה', 'Gigas of Phlegra'], { sk: ['slam', 'charge'] });
X('obIceCrystal', 'olympus', 277, 'crystalGolem', ['גולם הקרח', 'Ice Golem'], { hab: 'cave', sk: ['slam'], t: '#c0e0ff' });
X('obBoltCyclops', 'olympus', 280, 'cyclops', ['קיקלופ הברקים', 'Thunderbolt Cyclops'], { elite: true, sk: ['slam', 'charge'] });
// ---- the Garden of the Hesperides 285-295
X('obGoldRam', 'hesperides', 285, 'goldenRam', ['איל הזהב', 'Golden Ram']);
X('obGoldLotus', 'hesperides', 286, 'lotusBloom', ['לוטוס הזהב', 'Golden Lotus'], { t: '#ffd060' });
X('obHesperid', 'hesperides', 288, 'dryad', ['הספרידה', 'Hesperid Nymph'], { sk: ['heal', 'blink'], t: '#ffe0a0' });
X('obGardenGryphon', 'hesperides', 289, 'gryphon', ['גריפון הגן', 'Garden Gryphon'], { t: '#e8b840' });
X('obLadonWhelp', 'hesperides', 290, 'ladonWhelp', ['גור לאדון', 'Ladon Whelp']);
X('obHesShade', 'hesperides', 290, 'khione', ['צל הספרידי', 'Hesperid Shade'], { night: true, sk: ['blink'], t: '#ffd080' });
X('obGoldSpider', 'hesperides', 291, 'arachne', ['אורגת הזהב', 'Golden Weaver'], { hab: 'cave', sk: ['blink'], t: '#e8c060' });
X('obAtlasThrall', 'hesperides', 292, 'laistrygon', ['עבד אטלס', "Atlas' Thrall"], { sk: ['slam', 'charge'], t: '#8a7a6a' });
X('obLadonEldest', 'hesperides', 295, 'ladonWhelp', ['בכור לאדון', "Ladon's Eldest"], { elite: true, t: '#e8b840', sz: 1.15 });
// ---- the Far Isles 100-120 (islands far from any anchor)
X('obIsleGoat', 'isles', 100, 'rockRam', ['עז האיים', 'Isle Goat'], { t: '#d8c8b0' });
X('obIsleCrab', 'isles', 102, 'fiddlerBrute', ['סרטן מערות הים', 'Sea-Cave Crab'], { t: '#a84a3a' });
X('obWreckTurtle', 'isles', 104, 'snapTurtle', ['צב הספינות הטרופות', 'Wreck Turtle'], { t: '#6a7a5a' });
X('obPirate', 'isles', 108, 'wrecker', ['שודד ים', 'Island Pirate'], { sk: ['charge'], o: { weapon: 'sword', shield: 'buckler', shieldC: '#5a3a22', cape: '#3a2a1a' } });
X('obSeaIsopod', 'isles', 110, 'caveIsopod', ['איזופוד מערות הים', 'Sea-Cave Isopod'], { hab: 'cave', t: '#5a7a8a' });
X('obReefSiren', 'isles', 112, 'siren', ['סירנת השונית', 'Reef Siren'], { night: true, sk: ['blink'], t: '#a8c8e0' });
X('obDrownedGuard', 'isles', 116, 'hollowHoplite', ['שומר טבוע', 'Drowned Guard'], { sk: ['bash'], t: '#5a8a8a' });
X('obCetusWhelp', 'isles', 120, 'cetusWhelp', ['גור קטוס', 'Cetus Whelp'], { elite: true });
// ---- the Snow Peaks 150-300 (the high snow and the map's edge, wherever they rise)
X('obIceWolf', 'peaks', 150, 'wolf', ['זאב קרח', 'Ice Wolf'], { t: '#e0e8f0', tk: .8 });
X('obBoneBreaker', 'peaks', 175, 'boneBreaker', ['שובר העצמות', 'Bone-Breaker Vulture']);
X('obSnowBear', 'peaks', 200, 'arcadianBear', ['דוב שלג', 'Snow Bear'], { t: '#f0f0f0', tk: .85 });
X('obAvalanche', 'peaks', 220, 'screeGolem', ['גולם המפולת', 'Avalanche Golem'], { sk: ['slam'], t: '#d0e0f0' });
X('obPeakHarpy', 'peaks', 240, 'harpy', ['הרפיית הפסגות', 'Peak Harpy'], { t: '#c8d8f0' });
X('obBlizzard', 'peaks', 250, 'frostShade', ['רוח הסופה', 'Blizzard Wraith'], { night: true, sk: ['blink'], t: '#a0c0ff' });
X('obFrostGigas', 'peaks', 260, 'gegenes', ['גיגאס הכפור', 'Frost Gigas'], { sk: ['slam', 'charge'], t: '#c0d8f0' });
X('obStormGryphon', 'peaks', 280, 'gryphon', ['גריפון הסערה', 'Storm Gryphon'], { t: '#8a8ab8' });
X('obTitanThrall', 'peaks', 300, 'laistrygon', ['עבד הטיטאנים', "Titans' Thrall"], { elite: true, sk: ['slam', 'charge'], t: '#a8b8d0' });

// ------------------------------------------------------------------ the sea (Roy 29.10: "give sea monsters their own regions by level,
// like land monsters"). The sea bodies (the round-33 sea species, aquatic: water only) were never met online: a spot refused
// them (mobspots.js) and the bestiary's land rows took every spot. Now each sea has its own species at their own fixed level;
// the sea at a spot is the one whose level range is nearest the area level there (seaBandAt), and a spot on the shore (open
// water within 30 m) holds a sea pack in the water about half the time (mobspots.js SEA), the land pack the rest.
export const SEA_BANDS = [
  { id: 'sea_elaia', lv: [1, 12], name: L('מפרץ אליאה', 'Bay of Elaia') },
  { id: 'sea_saronic', lv: [13, 30], name: L('המפרץ הסרוני', 'Saronic Gulf') },
  { id: 'sea_corinth', lv: [31, 50], name: L('מפרץ קורינתוס', 'Gulf of Corinth') },
  { id: 'sea_ionian', lv: [51, 80], name: L('הים היוני', 'Ionian Sea') },
  { id: 'sea_cretan', lv: [81, 120], name: L('הים הכרתי', 'Cretan Sea') },
  { id: 'sea_aegean', lv: [121, 175], name: L('הים האגאי', 'Aegean Sea') },
  { id: 'sea_thracian', lv: [176, 230], name: L('הים התרקי', 'Thracian Sea') },
  { id: 'sea_ocean', lv: [231, 300], name: L('האוקיינוס החיצון', 'The Outer Ocean') },
];
const XS = (id, band, lv, b, n, ext = {}) => X(id, band, lv, b, n, { sea: true, ...ext });
XS('osBayPuffer', 'sea_elaia', 3, 'puffer', ['נפחן המפרץ', 'Bay Puffer']);
XS('osBayJelly', 'sea_elaia', 6, 'medusaJelly', ['מדוזת הנמל', 'Harbour Jelly'], { t: '#c8e0ff' });
XS('osBayRay', 'sea_elaia', 10, 'stingRay', ['טריגון החול', 'Sand Ray']);
XS('osSarSquid', 'sea_saronic', 16, 'reefSquid', ['דיונון סלמיס', 'Salamis Squid']);
XS('osSarKrait', 'sea_saronic', 22, 'seaKrait', ['נחש ים סרוני', 'Saronic Krait']);
XS('osSarAngler', 'sea_saronic', 28, 'lanternAngler', ['דג הפנס של אגינה', 'Aegina Angler']);
XS('osCorPuffer', 'sea_corinth', 34, 'puffer', ['נפחן קוצני', 'Thornback Puffer'], { t: '#a8c860' });
XS('osCorRay', 'sea_corinth', 40, 'stingRay', ['טריגון קירה', 'Kirrha Ray'], { t: '#5a5a7a' });
XS('osCorJelly', 'sea_corinth', 47, 'medusaJelly', ['מדוזת דלפי', 'Delphic Jelly'], { t: '#ffd88a' });
XS('osIonSquid', 'sea_ionian', 56, 'reefSquid', ['דיונון יוני', 'Ionian Squid'], { t: '#8a3a5a' });
XS('osIonKrait', 'sea_ionian', 66, 'seaKrait', ['נחש הים של פילוס', 'Pylian Krait'], { t: '#3a6a5a' });
XS('osIonAngler', 'sea_ionian', 76, 'lanternAngler', ['פנס המעמקים', 'Deep Lantern'], { t: '#2a2a48' });
XS('osCreRay', 'sea_cretan', 86, 'stingRay', ['טריגון מינואי', 'Minoan Ray'], { t: '#8a6a3a' });
XS('osCreJelly', 'sea_cretan', 100, 'medusaJelly', ['מדוזת השור', "Bull's Jelly"], { t: '#ff9a8a' });
XS('osCrePuffer', 'sea_cretan', 115, 'puffer', ['נפחן הארד', 'Bronze Puffer'], { t: '#c89a40' });
XS('osAegSquid', 'sea_aegean', 128, 'reefSquid', ['דיונון האגאי', 'Aegean Squid'], { t: '#4a3a8a' });
XS('osAegKrait', 'sea_aegean', 150, 'seaKrait', ['נחש הים של דלוס', 'Delian Krait'], { t: '#e8e0f0' });
XS('osAegAngler', 'sea_aegean', 170, 'lanternAngler', ['פנס הנריאידות', "Nereids' Lantern"], { t: '#3a8a9a' });
XS('osThrRay', 'sea_thracian', 182, 'stingRay', ['טריגון הסערה', 'Storm Ray'], { t: '#3a4a6a' });
XS('osThrJelly', 'sea_thracian', 205, 'medusaJelly', ['מדוזת הכפור', 'Frost Jelly'], { t: '#a0d0ff' });
XS('osThrPuffer', 'sea_thracian', 226, 'puffer', ['נפחן סמותרקי', 'Samothracian Puffer'], { t: '#8a5aa8' });
XS('osOcnSquid', 'sea_ocean', 240, 'reefSquid', ['דיונון האוקיינוס', 'Ocean Squid'], { t: '#1a2a4a' });
XS('osOcnKrait', 'sea_ocean', 265, 'seaKrait', ['נחש הים של אוקיינוס', "Oceanus' Krait"], { t: '#1a4a6a' });
XS('osOcnAngler', 'sea_ocean', 295, 'lanternAngler', ['פנס האבדון', 'Lantern of the Abyss'], { t: '#5a1a3a' });

export const BY_ID = Object.fromEntries(ROWS.map((r) => [r.id, r]));
export const BAND_BY_ID = Object.fromEntries([...BANDS, ...SEA_BANDS].map((b) => [b.id, b]));
for (const B of [...BANDS, ...SEA_BANDS]) { B.rows = ROWS.filter((r) => r.band === B.id); B.elite = B.rows.find((r) => r.elite)?.id || null; }

// the body's group sizes, by its grouping (a row's pk overrides): [min, max]
const GROUP = { solo: [1, 1], pair: [1, 2], band: [2, 3], pack: [2, 3], herd: [2, 3], swarm: [3, 4] };
export const groupOf = (R, M) => R.pk || (M?.isNew && M.pk ? [M.pk[0], Math.max(M.pk[0], M.pk[1] - 1)] : GROUP[M?.groupingType] || [1, 2]);

// ------------------------------------------------------------------ the table checked
// bodies that cannot be borrowed: their own Enemy class or manager (underfoes.js, isle_foes.js, hamadryad.js, roamers.js), the
// Stone Knights (protected), a boss's limb
export const NO_BODY = new Set(['mimic', 'thirster', 'boneHoplite', 'erinys', 'emberHound', 'lampad', 'hamadryad', 'mormo', 'krakenArm', 'isleDrowned', 'isleSquall', 'isleCyclops', 'isleEcholing', 'heifer']);
// ctx (optional): { ETYPES, META } to check the bodies too. Returns a list of problems ([] when all is well).
export function validate(ctx = {}) {
  const out = [], seen = new Set(), E = ctx.ETYPES, M = ctx.META;
  for (const R of ROWS) {
    if (seen.has(R.id)) out.push(R.id + ': duplicate id'); seen.add(R.id);
    const B = BAND_BY_ID[R.band]; if (!B) { out.push(R.id + ': no band ' + R.band); continue; }
    if (!(R.lv >= B.lv[0] && R.lv <= B.lv[1])) out.push(`${R.id}: level ${R.lv} outside its band ${B.lv}`);
    if (!R.name?.he || !R.name?.en) out.push(R.id + ': name');
    const sk = R.sk || [], feats = sk.filter((s) => SKILLS[s]?.feat);
    for (const s of sk) if (!SKILLS[s]) out.push(R.id + ': unknown skill ' + s);
    if (sk.length && R.lv < SKILL_LV) out.push(`${R.id}: skills under level ${SKILL_LV}`);
    if (feats.length > 1) out.push(R.id + ': more than one feat skill');
    if (E) {
      const T = E[R.b], m = M?.[R.b];
      if (!T || typeof T.make !== 'function') out.push(R.id + ': no body ' + R.b);
      else if (T.boss || T.bossScale || T.mimic || NO_BODY.has(R.b)) out.push(R.id + ': a boss, a managed kind or the Stone Knights as a body');
      if (m && sk.length && (m.humanoidness || 0) < HUM.min) out.push(`${R.id}: skills on a non-humanoid (${R.b} ${m.humanoidness})`);
      if (!!T?.aquatic !== !!R.sea) out.push(R.id + (R.sea ? ': a sea row on a body that is not aquatic' : ': an aquatic body cannot stand on a spot'));
      if (R.o && !ctx.SPEC?.[R.b]) out.push(R.id + ': kit options on a body that is not a kit species');
    }
  }
  for (const B of BANDS) {
    const land = B.rows.filter((r) => r.hab !== 'cave' && !r.elite && !r.night);
    if (land.length < 4 || B.rows.length > 10) out.push(`${B.id}: ${land.length} day species, ${B.rows.length} rows (want 4-8 by day)`);
    if (!B.elite) out.push(B.id + ': no elite');
    if (B.rows.filter((r) => r.elite).length > 1) out.push(B.id + ': more than one elite');
    if (B.rows.some((r) => r.sea)) out.push(B.id + ': a sea row in a land region');
  }
  for (const B of SEA_BANDS) { if (B.rows.length < 2 || B.rows.some((r) => !r.sea || r.elite || r.night || r.hab)) out.push(B.id + ': a sea wants 2+ plain sea rows'); }
  for (let i = 1; i < SEA_BANDS.length; i++) if (SEA_BANDS[i].lv[0] !== SEA_BANDS[i - 1].lv[1] + 1) out.push(SEA_BANDS[i].id + ': the seas\' levels leave a gap or overlap');
  // the same body never shrinks as its level rises
  const byBase = {}; for (const R of ROWS) (byBase[R.b] ||= []).push(R);
  for (const [b, rs] of Object.entries(byBase)) { rs.sort((a, c) => a.lv - c.lv); for (let i = 1; i < rs.length; i++) if (scaleOf(rs[i]) < scaleOf(rs[i - 1]) - 1e-9) out.push(`${rs[i].id}: smaller than ${rs[i - 1].id} at a higher level`); }
  return out;
}
export const scaleOf = (R) => sizeOf(R.lv) * (R.sz || 1);

// ------------------------------------------------------------------ building the bodies
const tints = new Map(); // row id -> WeakMap(material -> its tinted copy): one copy per material per species, shared by every one of them
const _c = new THREE.Color(), _w = new THREE.Color('#ffffff');
function tintMat(R, m) {
  if (!m || !m.color || m.isMeshBasicMaterial || m.userData?.outline) return m;
  let W = tints.get(R.id); if (!W) tints.set(R.id, (W = new WeakMap()));
  let x = W.get(m);
  if (!x) {
    x = m.clone(); x.onBeforeCompile = m.onBeforeCompile; x.customProgramCacheKey = m.customProgramCacheKey; x.userData = { ...m.userData };
    _c.set(R.t); x.color.multiply(_w.clone().lerp(_c, R.tk ?? .55)); W.set(m, x);
  }
  return x;
}
export function tintRig(rig, R) {
  rig.root.traverse((o) => { if (!o.isMesh || o.userData?.outline || o.userData?.fx) return; o.material = Array.isArray(o.material) ? o.material.map((m) => tintMat(R, m)) : tintMat(R, o.material); });
  return rig;
}
// the maker of one row: the body (with its kit options when it is a kit species), tinted, at its size
export function makerOf(R, base, spec, PLANS) {
  const k = scaleOf(R);
  return (mo) => {
    const lead = !!mo?.leader;
    const rig = R.o && spec && PLANS?.[spec.plan] ? PLANS[spec.plan][0](Object.assign({}, spec.o, R.o, { leader: lead })) : base.make(mo);
    if (R.t) tintRig(rig, R);
    rig.s = { ...(rig.s || {}), scale: (rig.s?.scale || 1) * k };
    rig.root.scale.setScalar(rig.s.scale);
    return rig;
  };
}

// register every row as a monster type of its own (ETYPES[row.id]) with its META (AI, drops, leader) and codex entry. Online only
// (install); the wiki builds bodies with makerOf without registering them. Returns validate()'s problems.
export function register({ ETYPES, META, BESTIARY, SPECIES, PLANS, ABIL, FEATS }) {
  for (const S of Object.values(SKILLS)) if (S.abil && ABIL && !ABIL[S.id]) ABIL[S.id] = S.abil;
  const SPEC = Object.fromEntries((SPECIES || []).map((s) => [s.id, s]));
  const bad = validate({ ETYPES, META, SPEC });
  for (const R of ROWS) {
    const B = ETYPES[R.b], M0 = META[R.b]; if (!B || !M0 || ETYPES[R.id]) continue;
    const k = scaleOf(R), hum = M0.humanoidness || 0, hk = humK(hum, R.lv), reach = 1 + (k - 1) * .5;
    const T = Object.assign({}, B, {
      name: R.name, make: makerOf(R, B, SPEC[R.b], PLANS), height: (B.height || 1.8) * k, kbH: B.kbH ?? (B.height || 1.8), radius: +((B.radius || .5) * k).toFixed(3), range: +((B.range || 1.8) * reach).toFixed(2),
      speed: +((B.speed ?? 3.6) * (1 + HUM.speed * hum * hk)).toFixed(2), dmg: +((B.dmg ?? 10) * (1 + HUM.dmg * hum * hk)).toFixed(2),
      fixedLv: R.lv, obBand: R.band, species: R.id, obBody: R.b, // (obBody: what it is built on, for the quests that ask for that kind: quests.js isKind)
    });
    if (B.hy != null) T.hy = B.hy * k;
    const mab = [...(B.mab || [])];
    for (const s of R.sk || []) { const S = SKILLS[s]; if (S?.feat && FEATS?.[S.feat]) T.feat = { ...FEATS[S.feat] }; else if (S?.abil && !mab.includes(S.id)) mab.push(S.id); }
    T.mab = mab; T.skills = (R.sk || []).slice();
    ETYPES[R.id] = T;
    META[R.id] = Object.assign({}, M0, { id: R.id, name: R.name, fixedLv: R.lv, band: R.band, spawn: false, night: !!R.night, elite: !!R.elite, leader: { ...M0.leader }, drops: M0.drops.map((d) => d.slice()), base: R.b,
      levelRange: [R.lv, R.lv], pk: groupOf(R, M0), skills: (R.sk || []).slice() });
    if (BESTIARY) BESTIARY[R.id] = { name: R.name, info: BESTIARY[R.b]?.info || META[R.b]?.info && L(META[R.b].info[0], META[R.b].info[1]) || null, cls: BESTIARY[R.b]?.cls || M0.plan || 'beast', online: true };
  }
  return bad;
}

// ------------------------------------------------------------------ where: the band at a spot, the species it holds
// The anchors (online/levels.js ANCHORS on terrain.js PLACES) and the level map (onlineLevelAt) decide it: the bands of the three
// nearest anchors are the candidates (and a wild band where the land is a snow peak or the map's edge, or an island far from any
// anchor); the one whose level range is nearest the area level wins (the nearest anchor's on a tie).
let OL = null, T = null, anchorList = null, anchorN = -1;
const anchorBand = new Map();
function anchors() {
  const n = Object.keys(OL.ANCHORS).length;
  if (anchorList && n === anchorN) return anchorList;
  anchorN = n; anchorBand.clear();
  for (const B of BANDS) for (const a of B.at) anchorBand.set(a, B);
  anchorList = [];
  for (const [id, lv] of Object.entries(OL.ANCHORS)) {
    const p = T.PLACES[id]; if (!p || p.x == null) continue;
    let B = anchorBand.get(id);
    if (!B) { let bd = Infinity; for (const C of BANDS) { if (C.wild || C.ring) continue; const d = gap(lv, C); if (d < bd) { bd = d; B = C; } } anchorBand.set(id, B); } // (an anchor added later, a jobs hall: the band of its level)
    anchorList.push({ id, x: p.x, z: p.z, lv, B });
  }
  return anchorList;
}
const gap = (L, B) => (L < B.lv[0] ? B.lv[0] - L : L > B.lv[1] ? L - B.lv[1] : 0);
export const ISLE_FAR = 900; // m from the nearest anchor: an island past this off the home land is the Far Isles'
// Roy 07.11 (mobs41: "monsters only up to level 10-12 round the first towns and you arrive at 16+"): the OUTER RINGS round the early
// towns. Beyond RING.cities[town] m of Elaia (800), the Temple (700), Athens or Piraeus (450) the level that picks the band and its species rises as a ramp
// (11, the top of Attica's own band, at the ring's start; +11 per km; to `cap` 22), only ever over what the land already says (never under), fading out
// within `keep` m of any other anchor of level 10+ (the Road of Dead Heroes, Corinth: their own ground stays theirs) and `end` m further out.
// It changes which species a spot holds (the two ring bands above, 12-22), not the area level the rest of the game reads
// (levels.js onlineLevelAt, shops, quests, sea packs) and not how many monsters there are.
export const RING = { cities: { elaia: 800, temple: 700, athenai: 450, piraeus: 450 }, base: 11, ramp: 100, rise: .011, cap: 22, end: 1450, endFade: 300, keep: 350, fade: 250, other: 10 };
// { L, on }: the level a ring makes of `L` at (x, z), and whether the spot is inside a ring (its two bands then stand first among the
// candidates, so over 12-22 they win a tie against the Road of Dead Heroes' and the Isthmus' kinds). A ring starts RING.cities[town]
// metres out of its town (Elaia's is wider: the first fields a new character walks stay as they were) and runs `end` m further.
export function ringAt(x, z, L, A = anchors()) {
  let e = Infinity, dO = Infinity;
  for (const a of A) {
    const d = Math.hypot(x - a.x, z - a.z), f = RING.cities[a.id];
    if (f != null) { if (d - f < e) e = d - f; } else if (a.lv >= RING.other && d < dO) dO = d;
  }
  if (!(e > 0) || e >= RING.end) return { L, on: false };
  const F = Math.min(RING.cap, RING.base + e * RING.rise);
  const k = Math.max(0, Math.min(1, (dO - RING.keep) / RING.fade)) * Math.max(0, Math.min(1, e / RING.ramp)) * Math.max(0, Math.min(1, (RING.end - e) / RING.endFade));
  if (!(k > 0) || L > RING.cap + 3) return { L, on: false }; // (past the top of the rings the land belongs to the next region's own kinds)
  if (!(F > L)) return { L, on: true };
  // (the old start beside Elaia, back when the starting island is off: its own 1-5 ceiling, levels.js startCap, still holds)
  const sp = startIsleOn() ? null : OL.startPoint?.(), cap = sp ? OL.startCap(Math.hypot(x - sp.x, z - sp.z)) : Infinity;
  return { L: Math.max(L, Math.min(Math.round(L + (F - L) * k), Math.round(cap))), on: true };
}
export const ringLevel = (x, z, L, A) => ringAt(x, z, L, A).L;
// an area-level cap set from outside (a function (x, z) -> level, or null)
let areaCap = null;
export const setAreaCap = (f) => { areaCap = f || null; };
// the city profile's level at a spot: the cities' blended level where they reach (the snow peaks and the map's edge still rise from it as levels.js
// has them; the old start hamlet's ceiling still holds when the starting island is off), the old area level L0 where no city reaches
export function cityAt(x, z, L0) {
  const F = CP.monsterField(x, z);
  if (!(F.k > 0)) return { L: L0, on: false };
  let L = F.L;
  const h = T.heightAt(x, z), tp = Math.max(0, Math.min(1, (h - OL.PEAK_H0) / (OL.PEAK_H1 - OL.PEAK_H0))); if (tp > 0) L += (OL.HARD - L) * tp * tp;
  const m = Math.max(Math.abs(x), Math.abs(z)) / T.HALF, te = Math.max(0, Math.min(1, (m - OL.EDGE0) / (OL.EDGE1 - OL.EDGE0))); if (te > 0) L += (OL.HARD - L) * te;
  L = L0 * (1 - F.k) + L * F.k;
  if (!startIsleOn()) { const sp = OL.startPoint?.(); if (sp) L = Math.min(L, OL.startCap(Math.hypot(x - sp.x, z - sp.z))); }
  return { L: Math.max(1, Math.min(300, Math.round(L))), on: F.early && L <= CP.RING_CAP };
}
export function bandAt(x, z, lvl, raw = false) {
  const A = anchors(), L0 = lvl ?? (levelFn ? levelFn(x, z) : OL.onlineLevelAt(x, z));
  if (onIsle(x, z)) return { B: BAND_BY_ID.elaia, L: L0 }; // (the starting island: the Fields of Elaia's own species, startisle.js)
  // Roy 09.11 (lvl51): with the city profile on, the area level of a wild spot is the CITY level (cityprofile.js: the doorstep rule, the rings,
  // the blend toward the next city); a level the caller gives (a boss's, a cave's) is taken as it is, the early bands still stand first inside an early city's land
  const city = CP.lvl51On();
  const R = city ? (lvl == null && !raw ? cityAt(x, z, L0) : { L: L0, on: !raw && CP.ringOn(x, z) }) : lvl == null && !raw ? ringAt(x, z, L0, A) : { L: L0, on: false };
  let L = R.L; // (a level given by the caller, a boss's, is taken as it is)
  if (areaCap && lvl == null && !raw) {
    const c = areaCap(x, z);
    if (c < L) { L = Math.max(1, Math.round(c)); if (L <= BAND_BY_ID.attica.lv[1] && L >= BAND_BY_ID.attica.lv[0]) return { B: BAND_BY_ID.attica, L }; }
  }
  const near = A.map((a) => [Math.hypot(x - a.x, z - a.z), a]).sort((p, q) => p[0] - q[0]).slice(0, 3);
  const cand = []; if (R.on) { if (city) cand.push(BAND_BY_ID.attica); cand.push(BAND_BY_ID.attica_out, BAND_BY_ID.attica_far); } // (inside a ring: its bands first, they win a tie; lvl51: Attica's own 7-11 too, so a spot by Elaia, whose three nearest anchors do not hold it, still draws the doorstep species)
  for (const [, a] of near) if (!cand.includes(a.B)) cand.push(a.B);
  const h = T.heightAt(x, z), m = Math.max(Math.abs(x), Math.abs(z)) / T.HALF;
  if (h > OL.PEAK_H0 || m > OL.EDGE0) cand.push(BAND_BY_ID.peaks);
  if (near.length && near[0][0] > ISLE_FAR && !OL.isHomeLand(x, z)) cand.push(BAND_BY_ID.isles);
  let best = cand[0] || BANDS[0], bg = Infinity;
  for (const B of cand) { const d = gap(L, B); if (d < bg - 1e-9) { bg = d; best = B; } }
  return { B: best, L };
}
const HAB = (biome) => { const b = T.B; return biome === b.BEACH || biome === b.MARSH ? 'wet' : biome === b.FOREST || biome === b.PINE ? 'wood' : 'open'; };
// the weighted list of a band's species for a spot ([type, weight, packMin, packMax], spawner.js format): by its level nearest the
// area level, the ground it favours, day or night
export function listAt(x, z, biome, night, o = {}) {
  const { B, L } = o.band ? { B: o.band, L: o.level } : bandAt(x, z, o.level); // (o.band: a cave names the band it already settled on, ring bands too)
  const c = Math.max(B.lv[0], Math.min(B.lv[1], L)), s = Math.max(2, (B.lv[1] - B.lv[0]) / 3), hab = biome != null ? HAB(biome) : null, out = [];
  const isle = onIsle(x, z); // (the starting island: nothing over its top level, whatever the band holds)
  for (const R of B.rows) {
    if (R.elite || (R.hab === 'cave') !== !!o.cave || (R.night && !night && !o.cave)) continue;
    if (isle && R.lv > ISLE.LV[1]) continue;
    const M = META_REF?.[R.id]; if (!M) continue;
    let w = (M.groupingType === 'solo' ? 1.5 : 2) * Math.exp(-Math.pow((R.lv - c) / s, 2)) + .05;
    if (R.hab && R.hab !== 'cave' && hab) w *= R.hab === hab ? 2.5 : .4;
    if (R.night && night) w *= 1.4;
    const [a, b] = M.pk || [1, 2]; out.push([R.id, w, a, b]);
  }
  return { B, L, list: out };
}
let META_REF = null, levelFn = null;
// spawner.js pick, online: one of the band's species, drawn with the spot's own seeded stream
export function pick(biome, night, x, z, rand = Math.random) {
  const { list } = listAt(x, z, biome, night);
  const tot = list.reduce((s, e) => s + e[1], 0); if (!tot) return null;
  let r = rand() * tot; for (const e of list) { r -= e[1]; if (r <= 0) return e; }
  return list[list.length - 1];
}
export const eliteAt = (x, z) => bandAt(x, z).B.elite;
// the sea at a spot: by the area level, as the land's region is (the sea whose range is nearest it)
export function seaBandAt(x, z, lvl) {
  const L = lvl ?? bandAt(x, z, undefined, true).L; let best = SEA_BANDS[0], bg = Infinity;
  for (const B of SEA_BANDS) { const d = gap(L, B); if (d < bg - 1e-9) { bg = d; best = B; } }
  return { B: best, L };
}
// one of that sea's species for a spot's sea pack ([type, weight, packMin, packMax]), drawn with the spot's own seeded stream
export function seaPick(x, z, rand = Math.random, lvl) {
  const { B, L } = seaBandAt(x, z, lvl), c = Math.max(B.lv[0], Math.min(B.lv[1], L)), s = Math.max(3, (B.lv[1] - B.lv[0]) / 3), list = [];
  const isle = onIsle(x, z); // (the starting island's waters: nothing over its top level)
  for (const R of B.rows) { const M = META_REF?.[R.id]; if (!M || (isle && R.lv > ISLE.LV[1])) continue; const [a, b] = M.pk || [1, 2]; list.push([R.id, Math.exp(-Math.pow((R.lv - c) / s, 2)) + .1, a, b]); }
  const tot = list.reduce((q, e) => q + e[1], 0); if (!tot) return null;
  let r = rand() * tot; for (const e of list) { r -= e[1]; if (r <= 0) return e; }
  return list[list.length - 1];
}
// a cave's own: the band at its mouth (its cave dwellers first), the levels the sign shows, the keeper (the band's elite)
// Roy 09.11 (lvl51): "there is no point in caves for level 3 ... caves should be level 12 and up": with the city profile on, a cave's level is the land's
// at its mouth + CAVE.bonus and never under CAVE.min; its dwellers are the band's species of that level, none under CAVE.min (the story den is the campaign's own)
export const CAVE = { min: 12, bonus: 2 };
export function caveOf(c) {
  const city = CP.lvl51On(), base = bandAt(c.x, c.z);
  const { B, L } = city ? bandAt(c.x, c.z, Math.max(CAVE.min, base.L + CAVE.bonus)) : base;
  const cave = B.rows.filter((r) => r.hab === 'cave').map((r) => r.id), rest = listAt(c.x, c.z, null, true, { cave: false, level: L, band: B }).list.map((e) => e[0]);
  let pool = [...cave, ...rest.filter((id) => !BY_ID[id].night || cave.length < 2)];
  if (city) { const up = pool.filter((id) => BY_ID[id].lv >= CAVE.min); if (up.length) pool = up; }
  const lvs = pool.map((id) => BY_ID[id].lv), kp = B.elite && (!city || BY_ID[B.elite].lv >= CAVE.min) ? B.elite : null;
  return { band: B.id, pool, keeper: kp, min: Math.min(...lvs), max: Math.max(...lvs, kp ? BY_ID[kp].lv : 0), rec: Math.round(lvs.reduce((s, v) => s + v, 0) / lvs.length) };
}
// a boss cave's halls: the species of the band round it nearest the boss's level (its cave dwellers too)
export function bossPool(x, z, lv) {
  const { B } = bandAt(x, z, lv);
  return B.rows.filter((r) => !r.elite).sort((a, b) => Math.abs(a.lv - lv) - Math.abs(b.lv - lv)).slice(0, 5).map((r) => r.id);
}

// ------------------------------------------------------------------ online: register and hook in (main.js, after the level map)
export function install(g, { ETYPES, META, BESTIARY, SPECIES, PLANS, ABIL, FEATS, MD, levels, terrain }) {
  OL = levels; T = terrain; META_REF = META; levelFn = (x, z) => (g.onlineLevels?.level || OL.onlineLevelAt)(x, z);
  const bad = register({ ETYPES, META, BESTIARY, SPECIES, PLANS, ABIL, FEATS });
  if (bad.length) console.warn('[bestiary]', bad.length, 'problems:', bad.slice(0, 8).join('; '));
  MD.setCaveHook?.((c) => caveOf(c));
  g.obest = { pick, eliteAt, bandAt, cityAt, CAVE, ringAt, ringLevel, RING, listAt, caveOf, bossPool, seaBandAt, seaPick, ROWS, BANDS, SEA_BANDS, BY_ID, HUM, SKILLS, SKILL_LV, problems: bad };
  return g.obest;
}
