// BETA ONLINE: CRAFTING, the tables to tune (Roy 27.10: "Items for high levels will of course need to be CRAFTED somehow, and
// the ITEMS for that craft come only from high-level monsters. We need an NPC in every city who does the CRAFT for that. Of
// course crafting very high-level items is only in secret places; in later stages of the game you get hints about where they
// are. Don't hand everything on a silver platter: the game must demand some exploration from the player.").
// ONLINE ONLY: nothing here is read in the campaign (js/online/craft/index.js is imported only when isOnline()).
// Plain data, no imports, so a test (or Roy) can read it anywhere. Everything the craft does comes from these tables:
//   TIERS     the materials: which monster level drops them, how often (their OWN odds: kind 'craft' items never go
//             through the online item-drop multiplier, drops.js / lootFor), and their names
//   RECIPES   what can be crafted: a set of the catalog (catalog.js SETS) at one item level and rarity, every piece of the
//             set (its armour and its weapons) at the same price in materials and drachmas; where (a town's artificer, or a
//             hidden forge); the level she needs (the item's own level)
//   CAT_COST  how much more a big piece takes (full-body armour, two-handers, pairs) in the common material
//   FORGES    the hidden forges and altars (not on the map until found), their riddles, rumours and map pieces
//   HINTS     who drops the torn chart pieces that lead to them, and from what level
const L = (he, en, es) => (es == null ? { he, en } : { he, en, es }); // (es: BETA ONLINE's Spanish)

// ------------------------------------------------------------------ materials
// min: the lowest monster level that drops the tier (its own tier: the highest whose min it reaches). p: the chance per kill
// of a regular monster of one of the tier's common material; core: of its rare core. The multipliers below apply to both.
// A monster also rolls the tier under its own at `lower` of those odds (a level-200 beast now and then leaves Ichor too).
export const TIERS = [
  { id: 1, min: 40, p: .03, core: .002, mat: 'cm_orichalcum', coreId: 'cm_talos', color: '#e0a040', coreColor: '#ffcf6a', shape: 'shard', coreShape: 'orb',
    name: L('שבב אוריכלקום', 'Orichalcum Shard', 'Fragmento de oricalco'), coreName: L('לב הארד של טאלוס', "Talos' Bronze Heart", 'Corazón de bronce de Talos'),
    desc: L('מתכת אדמדמה ונדירה, נמצאת רק אצל מפלצות מרמה 40. האומנית בכל עיר יודעת לעבוד איתה.', 'A rare reddish metal, found only on monsters of level 40 and up. The artificer in every town knows how to work it.', 'Un metal rojizo y raro que solo llevan los monstruos de nivel 40 o más. El artífice de cada ciudad sabe trabajarlo.'),
    coreDesc: L('ליבה של ארד חי שעוד פועמת. מפלצות חזקות מרמה 40 משאירות אותה לעיתים רחוקות.', 'A core of living bronze that still beats. Strong monsters of level 40 and up leave one, rarely.', 'Un núcleo de bronce vivo que aún late. Los monstruos fuertes de nivel 40 o más lo dejan, rara vez.') },
  { id: 2, min: 80, p: .025, core: .0018, mat: 'cm_moonsilver', coreId: 'cm_selene', color: '#c8d8f0', coreColor: '#9ad0ff', shape: 'pile', coreShape: 'orb',
    name: L('אבקת כסף־ירח', 'Moonsilver Dust', 'Polvo de plata lunar'), coreName: L('דמעת סלנה', "Selene's Tear", 'Lágrima de Selene'),
    desc: L('אבקה כסופה שזוהרת בחושך. רק מפלצות מרמה 80 נושאות אותה.', 'A silver dust that glows in the dark. Only monsters of level 80 and up carry it.', 'Un polvo plateado que brilla en la oscuridad. Solo lo llevan los monstruos de nivel 80 o más.'),
    coreDesc: L('טיפה קפואה של אור ירח. נדירה מאוד, ממפלצות מרמה 80.', 'A frozen drop of moonlight. Very rare, from monsters of level 80 and up.', 'Una gota helada de luz de luna. Muy rara, de monstruos de nivel 80 o más.') },
  { id: 3, min: 130, p: .02, core: .0015, mat: 'cm_ichor', coreId: 'cm_phoenix', color: '#ffd84a', coreColor: '#ff7a2a', shape: 'sac', coreShape: 'feather',
    name: L('טיפת איכור', 'Drop of Ichor', 'Gota de icor'), coreName: L('נוצת עוף החול', 'Phoenix Plume', 'Pluma de fénix'),
    desc: L('הדם הזהוב של האלים. זורם רק בעורקי מפלצות מרמה 130.', 'The golden blood of the gods. It runs only in the veins of monsters of level 130 and up.', 'La sangre dorada de los dioses. Solo corre por las venas de los monstruos de nivel 130 o más.'),
    coreDesc: L('נוצה שבוערת ואינה נשרפת. ממפלצות מרמה 130, לעיתים רחוקות מאוד.', 'A feather that burns and is never consumed. From monsters of level 130 and up, very rarely.', 'Una pluma que arde y nunca se consume. De monstruos de nivel 130 o más, muy rara vez.') },
  { id: 4, min: 180, p: .016, core: .0012, mat: 'cm_adamant', coreId: 'cm_titan_ember', color: '#8a94a8', coreColor: '#ff5a2a', shape: 'shard', coreShape: 'orb',
    name: L('רסיס אדמנט', 'Adamant Splinter', 'Astilla de adamante'), coreName: L('גחלת טיטאנית', 'Titan Ember', 'Ascua titánica'),
    desc: L('המתכת שאינה נשברת, ממנה נחשלה החרמש של קרונוס. רק ממפלצות מרמה 180.', 'The unbreakable metal Kronos\' sickle was forged from. Only from monsters of level 180 and up.', 'El metal irrompible con el que se forjó la hoz de Crono. Solo de monstruos de nivel 180 o más.'),
    coreDesc: L('גחלת מהאש שבה נכבלו הטיטאנים. ממפלצות מרמה 180, נדירה מאוד.', 'An ember of the fire the Titans were chained in. From monsters of level 180 and up, very rare.', 'Una brasa del fuego en el que encadenaron a los Titanes. De monstruos de nivel 180 o más, muy rara.') },
  { id: 5, min: 230, p: .012, core: .001, mat: 'cm_void', coreId: 'cm_spark', color: '#6a4aa8', coreColor: '#e8d0ff', shape: 'shard', coreShape: 'orb',
    name: L('זכוכית התהום', 'Void Glass', 'Vidrio del vacío'), coreName: L('ניצוץ קדמון', 'Primordial Spark', 'Chispa primordial'),
    desc: L('זכוכית שחורה מהשוליים של הכאוס. רק ממפלצות מרמה 230.', 'Black glass from the edges of Chaos. Only from monsters of level 230 and up.', 'Vidrio negro de los bordes del Caos. Solo de monstruos de nivel 230 o más.'),
    coreDesc: L('ניצוץ מהרגע שבו העולם נברא. ממפלצות מרמה 230, כמעט אף פעם.', 'A spark of the moment the world was made. From monsters of level 230 and up, almost never.', 'Una chispa del momento en que se hizo el mundo. De monstruos de nivel 230 o más, casi nunca.') },
];
export const DROP = {
  elite: 3, leader: 5, // x the odds for an elite and for a pack leader
  boss: { mat: [2, 4], core: .35 }, // a boss of the tier always leaves 2-4 of the common material, and its core at this chance
  lower: .4, // the tier under the monster's own, at this share of the odds
  extra: .25, // a pack leader's or boss's material: one more at this chance
};

// ------------------------------------------------------------------ recipes
// set: catalog.js SETS id; lvl: the item level (inside the set's window; also the level she needs); g: 1 Epic, 2 Legendary;
// mats: per piece; drachma: the fee per piece; at: 'town' (any artificer) or a FORGES id (only there);
// extra: more catalog bases this recipe also makes (the Chaos set's two signature weapons)
export const RECIPES = [
  { id: 'r_sparta', set: 'sparta', lvl: 50, g: 1, at: 'town', drachma: 3500, mats: { cm_orichalcum: 8, cm_talos: 1 } },
  { id: 'r_dawn', set: 'dawn', lvl: 60, g: 1, at: 'town', drachma: 6000, mats: { cm_orichalcum: 12, cm_talos: 1 } },
  { id: 'r_delphi', set: 'delphi', lvl: 80, g: 1, at: 'town', drachma: 11000, mats: { cm_moonsilver: 8, cm_selene: 1, cm_orichalcum: 6 } },
  { id: 'r_olympian', set: 'olympian', lvl: 95, g: 1, at: 'town', drachma: 16000, mats: { cm_moonsilver: 12, cm_selene: 1, cm_orichalcum: 6 } },
  { id: 'r_tide', set: 'tide', lvl: 115, g: 1, at: 'town', drachma: 24000, mats: { cm_moonsilver: 16, cm_selene: 2 } },
  { id: 'r_artemis', set: 'artemis', lvl: 135, g: 1, at: 'town', drachma: 34000, mats: { cm_ichor: 10, cm_phoenix: 1, cm_moonsilver: 8 } },
  { id: 'r_helios', set: 'helios', lvl: 150, g: 1, at: 'town', drachma: 45000, mats: { cm_ichor: 14, cm_phoenix: 1, cm_moonsilver: 8 } },
  { id: 'r_styx', set: 'styx', lvl: 170, g: 1, at: 'town', drachma: 58000, mats: { cm_ichor: 18, cm_phoenix: 2 } },
  { id: 'r_titans', set: 'titans', lvl: 185, g: 1, at: 'town', drachma: 75000, mats: { cm_adamant: 10, cm_titan_ember: 1, cm_ichor: 10 } },
  // ---- 200 and up: only at the hidden forges (Roy: "crafting very high-level items is only in secret places")
  { id: 'r_athena', set: 'athena', lvl: 200, g: 2, at: 'lemnos', drachma: 110000, mats: { cm_adamant: 16, cm_titan_ember: 2, cm_ichor: 10 } },
  { id: 'r_zeus', set: 'zeus', lvl: 215, g: 2, at: 'lemnos', drachma: 140000, mats: { cm_adamant: 20, cm_titan_ember: 3, cm_phoenix: 1 } },
  { id: 'r_nemesis', set: 'nemesis', lvl: 235, g: 2, at: 'caldera', drachma: 190000, mats: { cm_void: 14, cm_spark: 2, cm_adamant: 10 } },
  { id: 'r_tartarus', set: 'tartarus', lvl: 255, g: 2, at: 'caldera', drachma: 250000, mats: { cm_void: 20, cm_spark: 3, cm_titan_ember: 2 } },
  { id: 'r_chaos', set: 'chaos', lvl: 300, g: 2, at: 'firstfire', drachma: 400000, mats: { cm_void: 30, cm_spark: 5, cm_titan_ember: 3, cm_phoenix: 2 }, extra: ['set_chaos_apeiron', 'set_chaos_ananke'] },
];
// the common material of a big piece costs more (rounded up); the rare cores stay as they are
export const CAT_COST = { body: 1.5, sword2: 1.25, axe2: 1.25, spear2: 1.25, dualSword: 1.25, dualAxe: 1.25 };
// a town's artificer lists a recipe from this many levels before she can make it (a goal to hunt for); beyond that it stays
// unseen. A forge's recipes show only at that forge.
export const SHOW_AHEAD = 20;

// ------------------------------------------------------------------ the hidden forges
// x, z: where it stands (online/levels.js puts the land round each at about its recipes' level, so the way there is guarded);
// hintLvl: from this hero level its chart pieces may drop; rumourLvl: from this level every artificer whispers its rumour.
// riddle: the first chart piece's (and the rumour's) words; pieces 2 and 3 pin "somewhere near here" on the map, the second
// within near[0] metres of it, the third within near[1]; findR: how close she must come to find it.
export const FORGES = [
  { id: 'lemnos', x: 2627, z: -3492, hintLvl: 170, rumourLvl: 185, color: '#ff7a2a', stone: '#6a5a50', kind: 'anvil',
    name: L('הסדן שנפל של הפייסטוס', "Hephaestus' Fallen Anvil"),
    riddle: L('כשזאוס השליך את הצולע מן השמיים, יום שלם הוא נפל, עד שאי של עשן תפס אותו. ממזרח לכפר שקרוי על שמו, מעבר לגבעות הנמוכות, הסדן שלו עדיין לוחש.',
      'When Zeus hurled the lame god from the sky he fell a whole day, until an island of smoke caught him. East of the village that bears his name, past the low hills, his anvil still glows.'),
    rumour: L('מלחים מלמנוס נשבעים שבלילות שקטים שומעים שם פטיש מכה בסדן, ממזרח לכפר, הרחק מכל דרך.', 'Sailors from Lemnos swear that on still nights they hear a hammer on an anvil there, east of the village, far from any road.') },
  { id: 'caldera', x: 2997, z: 1741, hintLvl: 200, rumourLvl: 215, color: '#ff3a1a', stone: '#4a3a3a', kind: 'hearth',
    name: L('האח של הקיקלופים', "The Cyclopes' Hearth"),
    riddle: L('על האי שהים בלע את ליבו, שלושה בעלי עין אחת חישלו ברקים. דרומה ומזרחה מן הנמל, איפה שהאדמה עדיין חמה, האח שלהם לא כבתה.',
      'On the island whose heart the sea swallowed, three one-eyed smiths forged thunderbolts. South and east of the harbour, where the ground is still warm, their hearth never went out.'),
    rumour: L('אומרים שעל תרה יש אדמה שחמה גם בחורף, ושמשם עולה עשן בלי שום בית מתחתיו.', 'They say on Thera there is ground that stays warm through winter, and smoke rises there with no house beneath it.') },
  { id: 'firstfire', x: -1169, z: -4256, hintLvl: 240, rumourLvl: 255, color: '#d0b0ff', stone: '#c8c4bc', kind: 'altar',
    name: L('מזבח האש הראשונה', 'Altar of the First Fire'),
    riddle: L('את האש הראשונה גנב פרומתאוס מהר האלים. על המדרון הדרומי של ההר הגבוה מכולם, מעל לעננים ומתחת לכס, המזבח שלו עדיין בוער באור סגול.',
      'Prometheus stole the first fire from the mountain of the gods. On the southern slope of the highest peak of all, above the clouds and below the throne, his altar still burns with a violet light.'),
    rumour: L('הרועים מתחת לאולימפוס מספרים על אור סגול על המדרון הדרומי, בלילות שבהם אין ירח.', 'The shepherds under Olympus tell of a violet light on the southern slope, on nights with no moon.') },
];
export const FIND_R = 16, NEAR = [420, 130]; // metres (see FORGES)

// ------------------------------------------------------------------ the hints
// a torn chart piece ('forge_chart'): from monsters of level >= minMon, only while she is at least the lowest hintLvl of a forge
// she has not found and has fewer than 3 pieces of; odds per kill like the materials' (elite / leader x DROP), boss: `boss`
export const HINTS = { item: 'forge_chart', minMon: 150, p: .003, boss: .15, pieces: 3,
  name: L('קרע של מפה עתיקה', 'Torn Ancient Chart'),
  desc: L('פיסת קלף שרופה בשוליים, עם קווי דיו דהויים וסימן של סדן. קראי אותה בתיק.', 'A scrap of parchment burnt at the edges, with faded ink lines and the mark of an anvil. Read it in your satchel.') };
export const MATERIAL_IDS = TIERS.flatMap((T) => [T.mat, T.coreId]);
