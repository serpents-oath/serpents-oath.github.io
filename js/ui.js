// Every on-screen widget of The Serpent's Oath: HUD, dialogue, menus, world map, inventory, quests.
// Look (characters-sheet.jpg): aged parchment, dark-brown ink, bronze/gold trims, Greek meander bands,
// skull-and-bat emblems, crisp pixel edges. All ornaments are tiny pixel-art sprites generated below and
// handed to style.css as CSS custom properties (--mz, --emblem, --pi-<icon> ...).
import { t, UI, NAMES } from './i18n.js';
import * as I18N from './i18n.js';
import { input, consume, moveKey } from './input.js';
import { isOnline } from './mode.js';
import { reqWord, reqChip } from './reqword.js'; // Roy 05.12 (campaign only): a level requirement reads as the chapter that opens it
import { QARROW_ART, QARROW_PAL } from './questarrow.js'; // Roy 06.11: the quest arrow on the maps
import { keys as KEYS, actionKey, keyLabel } from './keys.js';
import { audio } from './audio.js';
import { CRIT_BASE, itemOf, itemLevel, fixOfferName } from './weapons.js';
import { GRADES, gradeIndex } from './progress.js';
import { LOW_BOOST_MAX } from './pacing.js';
import { save, localLoad } from './save.js';
import * as CAT from './catalog.js';
import { SKILLS, ITEMS } from './weapons.js';
import { TIERS as POTION_TIERS, LINES as POTION_LINES, LADDER_LIVE as POTION_LADDER, iconName as potionIcon, parseId as parsePotion, lighter as potionLight, darker as potionDark } from './potions.js';
import { applyPotionVars } from './potionart.js'; // potions v1 (Roy 19.11): the draughts' pictures from the package's atlas
import { surroundCanvas, SURR, grainTile } from './mapsurround.js';
import { BRANCHES, branchNodes, nodeOf, nodeState, skillLevel, damageProfile, weaponCat, WEAPON_ADAPT, skillIconFor, catGlyph, AFFINITY_TEXT, affinityFits } from './skilltree.js';
import { makeDraggable, frontmost, raise } from './winmgr.js';
import { DND, DX } from './dragdrop.js'; // Roy 09.11: one drag-and-drop layer for the bar, the keys, the skills and the satchel
import { VIEW_YAW } from './view.js'; // the maps are turned by the camera's yaw (docs/orientation.md)
import { padContinue } from './padui.js'; // Roy 05.11: the dialogue's "A to continue" with the controller's own button
import { WS, speedRating, critRating } from './weaponstats.js'; // Roy 09.11 (weapon stats): plain numbers on the card, never percentages
import { weaponCard, GROUP as WC_GROUP, REACH as WC_REACH } from './weaponcard.js'; // Roy 09.11 (weapon looks): the item card's type line, style title, flavour and off-hand rule
import { pathSeg, segStrip, catDetail, isCatId, catEntry, PX_TXT } from './skillui.js'; // v31: the Path of Ascent's tab and tooltips
import { createPreview } from './preview.js';
import { PVSTILL, campaignStill, campaignStillReset } from './pvstill.js';
import { QTY, qtyHtml, wireQty, clampQty } from './shopqty.js'; // Roy 08.11: the quantity stepper of the shops (buy and sell)
import { glyphNumber, glyphWord, glyphExp, glyphBehind, fits as glyphFits, fitsExp } from './dmgfont.js'; // dmgfont (Roy 19.11): the combat numbers in his bitmap font
import { FLOAT_TEXT_K } from './combattext.js'; // combat57: combat text x1.4; dmg155 (Roy 13.11): the floating numbers x1.15 again (1.61); dmg130 (Roy 18.11): x1.3 more (2.093)
import { lineGap } from './skilllines.js'; // Roy 07.11: a skill's lines stack in a column (floatText o.col)
import { hudOption, applyHudOption, expbarOption, applyExpbar } from './hudopts.js'; // Roy 30.10: the HUD options (?hud=1..8, default 8; hudopts.css)
import { TX as SATX, TAB_NAME as SAT_TAB } from './satchel.js'; // Roy 29.10: the satchel's slots, its rows bought
import { HIDE } from './hideui.js'; // Roy 05.12: Hide all UI
import { OPT167 } from './opt167.js'; // logic167: the minimap's width and the north arrow (?opt167=0: as before)
// round 33: the strings of the new satchel sections, the preview window and the skills window (Hebrew + English)
const L = (he, en) => ({ he, en });
const IX = {
  armor: L('שריון', 'Armor'), use: { he: 'שימוש', en: 'Use', es: 'Usar' }, // Roy 28.10: "replace the Mounts category with ... everything you can use, usually called 'Use'"
  tidy: { he: 'סדר לפי סוג', en: 'Sort by type', es: 'Ordenar por tipo' }, tidyTip: { he: 'לסדר את התיק: לקבץ לפי סוג', en: 'Tidy the satchel: group by type', es: 'Ordenar la bolsa: agrupar por tipo' },
  cat: {
    shield: L('מגן', 'Shield'), sword1: L('חרב ביד אחת', 'One-handed sword'), axe1: L('גרזן ביד אחת', 'One-handed axe'), sword2: L('חרב דו־ידנית', 'Two-handed sword'),
    axe2: L('גרזן דו־ידני', 'Two-handed axe'), spear2: L('חנית דו־ידנית', 'Two-handed spear'), dualSword: L('זוג חרבות', 'Dual swords'), dualAxe: L('זוג גרזנים', 'Dual axes'),
    helmet: L('קסדה', 'Helmet'), body: L('שריון גוף מלא', 'Full-body armor'), boots: L('מגפיים', 'Boots'), wings: L('כנפיים', 'Wings'), amulet: L('קמע', 'Amulet'), mount: L('רכוב', 'Mount'),
    horse: L('סוס', 'Horse'), chicken: L('תרנגול', 'Chicken'), dragon: L('דרקון', 'Dragon'), cape: I18N.CAPE_TEXT.cat, // (v31b: a cape takes the wings' place)
  },
  catShort: {
    shield: L('מגן', 'Shield'), sword1: L('חרב', '1H Sword'), axe1: L('גרזן', '1H Axe'), sword2: L('חרב כבדה', '2H Sword'), axe2: L('גרזן כבד', '2H Axe'),
    spear2: L('חנית', 'Spear'), dualSword: L('חרבות כפולות', 'Dual Swords'), dualAxe: L('גרזנים כפולים', 'Dual Axes'),
    helmet: L('קסדה', 'Helmet'), body: L('שריון', 'Body'), boots: L('מגפיים', 'Boots'), wings: L('כנפיים', 'Wings'), amulet: L('קמע', 'Amulet'), mount: L('רכוב', 'Mount'), cape: I18N.CAPE_TEXT.cat,
  },
  rar: { normal: L('רגיל', 'Normal'), epic: L('אפי', 'Epic'), legendary: L('אגדי', 'Legendary') },
  stat: { power: L('עוצמה', 'Power'), atkSpeed: L('מהירות התקפה', 'Attack Speed'), crit: L('מכה קטלנית', 'Critical Chance'), defense: L('הגנה', 'Defense'), hp: L('חיים', 'Max Health'), move: L('תנועה', 'Movement') },
  standalone: L('פריט עצמאי', 'Standalone'), standaloneNote: L('פריט עצמאי: לא שייך לשום סט, ולא נספר לבונוס של סט.', 'Standalone item: it belongs to no set and never counts toward a set bonus.'),
  search: L('חיפוש', 'Search'), searchPh: L('חיפוש: שם, סט, סוג…', 'Search: name, set, type…'),
  rarity: L('נדירות', 'Rarity'), allRar: L('כל הנדירויות', 'Any rarity'),
  reqLevel: L('רמה נדרשת', 'Required level'), allLvl: L('כל הרמות', 'Any level'), lvlUse: L('עד הרמה שלי', 'Up to my level'),
  set: L('סט', 'Set'), allSets: L('כל הסטים', 'Any set'),
  eqState: L('מצב לבוש', 'Equipped state'), allEq: L('לבוש או לא', 'Worn or not'), eqOn: L('לבוש עכשיו', 'Equipped'), eqOff: L('לא לבוש', 'Not equipped'),
  avState: L('זמינות', 'Availability'), allAv: L('זמין או נעול', 'Available or locked'), avOk: L('זמין', 'Available'), avLocked: L('נעול ברמה', 'Level-locked'),
  reset: L('ניקוי', 'Clear'), category: L('סוג', 'Category'), allCat: L('הכול', 'All'),
  countOf: L('{n} מתוך {m}', '{n} of {m}'), noMatch: L('אין פריטים שמתאימים לחיפוש ולמסננים.', 'No items match the search and filters.'),
  mainHand: L('יד ימין', 'Main hand'), offHand: L('יד שמאל', 'Off-hand'), bothHands: L('שתי הידיים', 'Both hands'),
  slot: { head: L('ראש', 'Head'), body: L('גוף', 'Body'), feet: L('רגליים', 'Feet'), back: I18N.CAPE_TEXT.backSlot, neck: L('צוואר', 'Neck') },
  worn: L('לבוש', 'Worn'), thisOne: L('זה', 'This'), lv: L('רמה', 'Lv'),
  setNow: L('בונוס הסט עכשיו: {p}%', 'Current set-stat bonus: {p}%'), stage: L('שלב {s}', 'stage {s}'),
  setNext: L('הסף הבא: {n}/{m} חלקים, {p}% מבונוס הסט, פסיבי שלב {s}', 'Next threshold: {n}/{m} pieces, {p}% set stats, passive stage {s}'),
  setFull: L('הסט שלם: כל הבונוס והפסיבי בשלב האחרון.', 'Full set: the whole bonus, the passive at its last stage.'), setStats: L('בונוס סט מלא', 'Full set bonus'),
  family: L('משפחה', 'Family'), cmpNote: L('ההשוואה מול: {x}', 'Compared with: {x}'),
  pvTitle: L('תצוגת הדמות', 'Character preview'), pvShow: L('להציג את הדמות', 'Show character preview'), pvHide: L('להסתיר את הדמות', 'Hide character preview'),
  pvDrag: L('גרירה מסובבת את הדמות, לחיצה כפולה מחזירה אותה לחזית', 'Drag to turn her, double-click to face her front again'), pvLeft: L('סיבוב שמאלה', 'Turn left'), pvRight: L('סיבוב ימינה', 'Turn right'), pvFront: L('מלפנים', 'Front'), pvAuto: L('סיבוב', 'Spin'),
  skills: L('כישורים', 'Skills'), skKeyTip: L('המקש שפותח וסוגר את החלון', 'The key that opens and closes this window'),
  inHand: L('ביד', 'In hand'), ultimate: L('כוח עליון', 'Ultimate'),
  state: { learned: L('נלמד', 'Learnt'), ready: L('אפשר ללמוד: חפשי את המורה', 'Ready to learn: find its teacher'), path: L('קודם הכישור שלפניו', 'Learn the skill before it first'), level: L('נעול ברמה', 'Locked by level'), soon: L('בקרוב', 'Coming soon') },
  needLv: L('נעול: נפתח ברמה {n}', 'Locked: opens at level {n}'), lockedW: L('נעול', 'Locked'), needPath: L('קודם צריך ללמוד: {x}', 'First learn: {x}'), // (lockedW: Roy 05.12, the campaign's "Locked: Unlocks after chapter N")
  path: L('דרך', 'Path'), firstNode: L('ראשון בענף', 'First of its branch'), learnAt: L('איפה לומדים', 'Where to learn it'),
  dmgMulti: L('{n} מכות × {p} = {tot} (מבסיס הנשק), אחת כל {i} שנ׳', '{n} hits × {p} = {tot} (of the weapon\'s base), one every {i}s'),
  dmgOne: L('מכה אחת × {p} (מבסיס הנשק)', 'One hit × {p} (of the weapon\'s base)'),
  adapt: L('עובד עם כל נשק. עכשיו: {w}.', 'Works with every weapon. Now: {w}.'), affAny: L('עובד גם עם הנשק הזה', 'works with this weapon too'),
  dblCast: L('לחיצה כפולה על הכישור מטילה אותו מיד.', 'Double-click the skill to cast it right away.'),
  castLocked: L('עוד לא למדת את הכישור הזה.', "You haven't learnt this skill yet."), castBlocked: L('אי אפשר להטיל עכשיו: קודם לסגור את התיק או את המפה.', "Can't cast now: close the satchel or the map first."),
  // the hands (Roy's dual-wield addendum §7): a matched pair, a mastered two-hander, the loadout as a whole
  hands: L('ידיים', 'Hands'),
  owned: L('שלך', 'Owned'), notOwned: L('עוד לא שלך', 'Not owned yet'), ownState: L('בעלות', 'Ownership'), allOwn: L('שלך או לא', 'Owned or not'),
  mWalk: L('הליכה', 'Walk'), mGallop: L('דהרה', 'Gallop'), mSprint: L('ספרינט (Shift)', 'Sprint (Shift)'), mFly: L('עף', 'Flies'), mWater: L('דוהר על המים', 'Gallops on water'), mSource: L('איך משיגים', 'How to get it'),
  pairBoth: L('זוג תואם: להב בכל יד. פריט אחד שתופס את שתי הידיים.', 'A matched pair: one blade in each hand. One item that occupies both hands.'),
  pairNoShield: L('כל עוד הזוג בידייך אי אפשר לשאת מגן.', 'No shield can be carried while this pair is in your hands.'),
  pairStats: L('העוצמה היא מכת שני הלהבים יחד, וכל מכה מתחלפת של ימין ושמאל לוקחת את חלקה. הנתונים של הפריט נספרים פעם אחת.', 'Power is the blow of both blades together; each alternating right and left strike takes its share. The item\'s stats count once.'),
  pairSword: L('חרבות: קצב מהיר, מכות קטנות־בינוניות ורצפים זורמים.', 'Swords: a fast cadence, small-to-medium hits and flowing combos.'),
  pairAxe: L('גרזנים: איטיים מחרבות, מכות כבדות יותר והלם חזק.', 'Axes: slower than swords, heavier hits and a stronger impact.'),
  twoNormal: L('רגיל: בשתי הידיים, בלי מגן.', 'Normal grip: both hands, no shield.'),
  twoMastery: L('שליטה בנשק כבד מרמה {n}: ביד אחת לצד מגן, ב־{p}% מנזק הנשק (עוצמה {v}).', 'Heavy-weapon mastery from level {n}: one hand beside a shield, at {p}% weapon damage (power {v}).'),
  masteryOn: L('יש לך שליטה: עם מגן ביד השנייה הנשק נאחז ביד אחת.', 'You have mastery: with a shield in the other hand it is held one-handed.'),
  masteryOff: L('השליטה נפתחת ברמה {n} (את ברמה {l}).', 'Mastery opens at level {n} (you are level {l}).'),
  reachT: L('טווח {r} מ׳ · קצב {t}', 'Reach {r} m · cadence {t}'),
  shieldWith: L('מתאים לצד נשק ביד אחת, ולצד נשק דו־ידני משליטה (רמה {n}). לא לצד זוג להבים.', 'Fits beside a one-handed weapon, and beside a two-hander from mastery (level {n}). Never beside a matched pair.'),
  shieldUnusable: L('לא ייכנס ליד עם הנשק שבידך עכשיו.', 'Will not fit beside the weapon in your hand now.'),
  loadout: L('הידיים עכשיו ← עם הפריט הזה', 'Your hands now → with this item'),
  ldNow: L('עכשיו', 'Now'), ldNew: L('עם זה', 'With this'),
  ldPower: L('עוצמת מכה (אחרי האחיזה)', 'Hit power (after the grip)'), ldRate: L('קצב התקפה', 'Attack rate'), ldDps: L('נזק בסיס לשנייה', 'Base damage per second'), ldDpsS: L('נזק מתמשך לשנייה', 'Sustained damage per second'),
  ldCrit: { he: 'דירוג קריטי', en: 'Crit rating', es: 'Índice crítico' }, ldDef: L('הגנה מהמגן', 'Defense from the shield'), ldBlock: L('חסימה', 'Block'), ldHp: L('חיים מהמגן', 'Health from the shield'),
  ldNote: L('משווה את כל מה שבידיים: נשק, מגן ואחיזה. נזק בסיס = עוצמה × קצב, לפני כישורים ומכות קטלניות.', 'Compares everything in your hands: weapon, shield and grip. Base damage = power × rate, before skills and critical hits.'),
  ldNoteS: L('משווה את כל מה שבידיים: נשק, מגן ואחיזה. נזק מתמשך = מה שהמכות באמת מנחיתות בשנייה (קצב המכות, ההשהיות והמכות הקטלניות הצפויות), לפני כישורים ושאר הציוד.', 'Compares everything in your hands: weapon, shield and grip. Sustained damage = what your blows really land each second (hit cadence, recovery and expected critical hits), before skills and the rest of your gear.'),
  cfgOne: L('{w} + {s}', '{w} + {s}'), cfgNoShield: L('{w}, בלי מגן', '{w}, no shield'), cfgMastery: L('{w} ביד אחת + {s} (שליטה)', '{w} one-handed + {s} (mastery)'), cfgBare: L('ידיים ריקות', 'Empty hands'),
  dropsShield: L('המגן יוסר: {x}', 'The shield comes off: {x}'),
  // skills with a pair (addendum §6): each skill says how a pair strikes it
  pat: { one: L('עם זוג להבים: מכה אחת (להב אחד מוביל).', 'With a pair: one hit (one blade leads).'),
    alt: L('עם זוג להבים: רצף לסירוגין, ימין ושמאל, {n} מכות; הנזק הכולל לא משתנה.', 'With a pair: an alternating sequence, right then left, {n} hits; the total damage is unchanged.'),
    multi: L('עם זוג להבים: {n} פגיעות רשומות כמו בכל נשק (לא כפול).', 'With a pair: {n} registered hits, as with any weapon (never doubled).'),
    none: L('לא תלוי בנשק: אותו דבר עם זוג להבים.', 'Not weapon-bound: the same with a pair.') },
  tipSkills: L('חלון הכישורים: ארבעה ענפים. לחיצה מציגה כישור, לחיצה כפולה מטילה אותו, BIND שם אותו על מקש.', 'The skills window: four branches. Click shows a skill, double-click casts it, BIND puts it on a key.'),
  // v31b: the satchel drawer (Roy's option 4, "Side Satchel") and its hover card
  satchel: L('תיק', 'Satchel'), keyTip: L('המקש שפותח וסוגר את התיק', 'The key that opens and closes the satchel'),
  critShort: L('קטלנית', 'Crit'), hpShort: L('חיים', 'HP'),
  emptyHint: L('מה שיימצא בדרך יופיע כאן.', 'What you find on the road will turn up here.'), noQuests: L('עוד אין משימות', 'No quests yet'),
  hintDrag: L('גרירה אל VAL כדי ללבוש', 'Drag onto VAL to equip'), hintQuests: L('לחיצה על משימה פותחת אותה', 'Click a quest to read it'),
  nItems: L('{n} פריטים', '{n} items'), nQuests: L('{n} פעילות', '{n} active'),
  sortBy: L('מיון', 'Sort'), sortTip: L('לשנות את סדר הפריטים', 'Change the order of the items'),
  sortName: { type: L('סוג', 'Type'), level: L('רמה', 'Level'), rarity: L('נדירות', 'Rarity') },
  vsWorn: L('מול הלבוש', 'vs. worn'), cmpWith: L('בהשוואה ל־{x}', 'Compared with {x}'),
  tipEquip: L('לחיצה כפולה או גרירה אל VAL: ללבוש', 'Double-click or drag onto VAL to equip'),
  tipOff: L('לחיצה כפולה או גרירה לתיק: להוריד', 'Double-click or drag into the bag to take off'),
  tipMain: L('כדי להחליף: לגרור לכאן נשק אחר', 'To swap: drag another weapon here'),
  tipUse: L('לחיצה כפולה: להשתמש', 'Double-click to use'), tipTrophy: L('אפשר למכור אצל הנפחים', 'The smiths will buy it'),
  tipQuest: L('חפץ משימה: נשאר בתיק עד המסירה', 'Quest item: kept until you hand it over'), tipKeep: L('נשמר בתיק', 'Kept in the satchel'),
  tipDiscard: L('קליק ימני או Delete: להשליך', 'Right-click or Delete to discard'),
  discardQ: L('להשליך את {x}?', 'Discard {x}?'), discard: L('להשליך', 'Discard'), keep: L('להשאיר', 'Keep'),
  restoresHp: L('משיב {p}% מהחיים', 'Restores {p}% health', 'Restaura el {p}% de salud'), restoresMp: L('משיב {p}% מהמאנה', 'Restores {p}% mana', 'Restaura el {p}% de maná'),
  restoresMin: L('(לפחות {n})', '(at least {n})', '(al menos {n})'),
  restoresAddHp: L('‎+{n} חיים', '+{n} HP', '+{n} de salud'), restoresAddMp: L('‎+{n} מאנה', '+{n} MP', '+{n} de maná'), // potions178
  restoresFlatHp: { he: 'משיב {n} חיים (או {p}%, אם זה יותר)', en: 'Restores {n} health (or {p}% if more)', es: 'Restaura {n} de salud (o el {p}% si es más)' }, restoresFlatMp: { he: 'משיבה {n} מאנה (או {p}%, אם זה יותר)', en: 'Restores {n} mana (or {p}% if more)', es: 'Restaura {n} de maná (o el {p}% si es más)' },
  slotEmpty: L('ריק: אפשר לגרור לכאן פריט מהתיק', 'Empty: drag an item here from the bag'),
  // Roy 29.10: dragged out of the satchel onto the world, it is thrown on the ground (main.js onToss, toss.js)
  toss: L('לזרוק', 'Drop'), tossHere: L('לזרוק על הקרקע', 'Drop on the ground'), tossQ: L('לזרוק את {x} על הקרקע?', 'Drop {x} on the ground?'),
  tossHow: L('כמה לזרוק? {x}', 'Drop how many? {x}'), tossAll: L('הכול', 'All'), tossDear: L('פריט {r}! הוא יישאר על הקרקע רק זמן מה.', '{r} item! It lies on the ground only for a while.'),
  tossNo: L('אי אפשר לזרוק', "Can't drop"),
  // coins171 (Roy 14.11): the coins are no square of the bag; the coin by the purse's number asks how many to throw out
  coinTip: { he: 'לזרוק דרכמות על הקרקע', en: 'Drop drachmas on the ground', es: 'Tirar dracmas al suelo' },
  coinT: { he: 'לזרוק דרכמות?', en: 'Drop drachmas?', es: '¿Tirar dracmas?' },
  coinQ: { he: 'יש לך {n} דרכמות. כמה לזרוק על הקרקע?', en: 'You have {n} drachmas. How many to drop on the ground?', es: 'Tienes {n} dracmas. ¿Cuántas tirar al suelo?' },
  coinYes: { he: 'לזרוק', en: 'Drop', es: 'Tirar' }, coinNone: { he: 'אין דרכמות לזרוק.', en: 'No drachmas to drop.', es: 'No hay dracmas que tirar.' },
};

// round 33 INV (Roy: "in the satchel it says V and not VAL"): the hero's name as the character screens show it, in both
// languages (the dialogue's speaker tag is Val too, i18n.js NAMES.V)
const HERO_NAME = L('VAL', 'VAL');
// round 33 INV: the worn slots around her in the preview window (a paper doll): drag to wear or take off, double-click to take off
const PD = {
  hint: L('גררי פריט מהתיק אל המקום שלו (או אל הדמות) כדי ללבוש אותו, ומכאן חזרה לתיק כדי להוריד. לחיצה כפולה מורידה.', 'Drag an item from the satchel onto its slot (or onto her) to wear it, and from here back to the satchel to take it off. Double-click takes it off.'),
  worn: L('מה עלייך', "What she's wearing"),
  keepWeapon: L('נשק תמיד נשאר ביד. כדי להחליף, גררי לכאן נשק אחר מהתיק (או לחיצה כפולה עליו).', 'A weapon always stays in her hand. To swap it, drag another weapon here from the satchel (or double-click it).'),
  wrongSlot: L('הפריט הזה לא נכנס לכאן. המקום שלו: {s}.', "That doesn't go here. Its slot: {s}."),
};
const LANGV = () => I18N.LANG;
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
function h(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const tx = (o) => esc(t(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sfx = (n) => { try { audio.sfxPlay(n); } catch (e) { /* audio not started yet */ } };
const fmt = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const needTx = (n) => (reqWord(n) ? t(reqWord(n)) : fmt(t(UI.needLevel), { n })); // (Roy 05.12: the campaign names the chapter: reqword.js)
export const UI_IX = IX; // BETA ONLINE JOBS (js/online/jobarms.js): the jobs' weapon kinds add their names to IX.cat online
// WEAPONS 200 (Roy 16.11, only with ?weapons200=1: js/weapons200/play.js): its items' own hands lines on an item card (lines(e, level):
// [{ t: {he, en, es}, cls?: 'ok' | 'warn' }] or null for any other item: today's lines, unchanged)
export const UI_HANDS = { lines: null };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RARITIES = ['common', 'rare', 'epic', 'legendary'];
const rar = (r) => (RARITIES.includes(r) ? r : 'common');
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const lum = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); if (!m) return 1;
  const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

// =====================================================================================
// pixel art
// =====================================================================================
const PAL = {
  // round 33 stage 11: the new V palette: ink and shades lean cool violet (pxart.js PAL.lea), lights stay warm
  k: '#1c1018', K: '#3d2428', b: '#5a3828', n: '#8a5a2e', N: '#b47d46',
  B: '#94602e', g: '#d89e3c', G: '#f6d67a', Y: '#fff3be',
  w: '#f1e7cf', s: '#bdae94', S: '#7d6c6a',
  r: '#c8322f', R: '#7c1616', o: '#ff8a2a', y: '#ffd04a',
  u: '#3f7fe0', U: '#a9d0ff', d: '#1d3a7a',
  t: '#7af0dc', T: '#2fc0ac', D: '#0f5249',
  e: '#62c457', E: '#2e7a2a',
  v: '#55657a', V: '#93a7ba',
  p: '#ecdfc0', P: '#c9b68a',
  m: '#8d929c', M: '#d6dae2',
  x: '#8a4fd8', X: '#d9a8ff', z: '#2a1446',
};
const mirror = (rows) => rows.map((r) => r + r.slice(0, -1).split('').reverse().join(''));
const SPR = {
  emblem: mirror([
    'k.............',
    'kk............',
    'kVk........kkk',
    'kVVk......kwww',
    'kVVVkk...kwwww',
    'kvVVVVkkkkwkkw',
    'kvvVVVVVVkwkkw',
    'kvkvvVVVVkswwk',
    'kk.kvvkvk.kwww',
    'k...kk.k...kwk',
    '...........kkk',
  ]),
  meander: [
    'qqqqqqqqqq',
    '..........',
    'qqqqqqqqq.',
    'q.......q.',
    'q.qqqqq.q.',
    'q.q...q.q.',
    'q.q.q.q.q.',
    'q.q.q...q.',
    'q.q.qqqqq.',
    'q.q.......',
    'q.qqqqqqqq',
    '..........',
    'qqqqqqqqqq',
  ],
  rivet: [
    '..kkk..',
    '.kGGgk.',
    'kGYGgBk',
    'kGGgBBk',
    'kgggBBk',
    '.kBBBk.',
    '..kkk..',
  ],
  arrow: [
    'kk..........',
    'kGkk........',
    'kGGGkk......',
    '.kGGGGkk....',
    '.kGGGGGGkk..',
    '..kYGGGGGGBk',
    '.kBgggggBkk.',
    '.kBBBBBkk...',
    'kBBBkk......',
    'kBkk........',
    'kk..........',
  ],
  // the guide's pointer: a gilded Greek spear-point (tip right) on a bronze socket, a bright midrib, lit from above
  goal: [
    '.....kkkk........',
    '....kGGGGkkk.....',
    'kkk.kYGGGGGGkkk..',
    'kBBkkGGGGGGGGGkk.',
    'kgBkkYYYYYYYYYYYk',
    'kBBkkgggggggggkk.',
    'kkk.kBgggggBkkk..',
    '....kBBBBkkk.....',
    '.....kkkk........',
  ],
  compass: [
    '.....k.....',
    '....kGk....',
    '....kGk....',
    '...kGGgk...',
    '.kkkGYgkkk.',
    'kGGGYkYgggk',
    '.kkkgYBkkk.',
    '...kggBk...',
    '....kBk....',
    '....kBk....',
    '.....k.....',
  ],
  bag: [
    '....kkkk....',
    '...kbnnbk...',
    '...kk..kk...',
    '..kkkkkkkk..',
    '.kNNNNNNNNk.',
    'kbnnnnnnnnbk',
    'kbkkkGGkkkbk',
    'kbnnnGgnnnbk',
    'kbnnnnnnnnbk',
    'kbbnnnnnnbbk',
    '.kbbbbbbbbk.',
    '..kkkkkkkk..',
  ],
  pause: [
    '............',
    '.kkkk..kkkk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kGgk..kGgk.',
    '.kgBk..kgBk.',
    '.kkkk..kkkk.',
    '............',
  ],
  close: [
    'kk......kk',
    'kRk....kRk',
    '.kRk..kRk.',
    '..kRkkRk..',
    '...kRRk...',
    '...kRRk...',
    '..kRkkRk..',
    '.kRk..kRk.',
    'kRk....kRk',
    'kk......kk',
  ],
  quest: [
    '..kkkk..',
    '.kYGGgk.',
    '.kGGGgk.',
    '.kGGGgk.',
    '..kGgk..',
    '..kGgk..',
    '..kGgk..',
    '...kk...',
    '..kkkk..',
    '..kGgk..',
    '..kggk..',
    '..kkkk..',
  ],
  // a quest to hand in (Roy 3.11, MapleStory's way: the "!" above is one to take, or a story errand)
  qmark: [
    '..kkkkkk..',
    '.kYGGGGgk.',
    'kYGgkkkGgk',
    'kGgk..kGgk',
    '.kk..kGGgk',
    '....kGGgk.',
    '...kGGgk..',
    '...kGgk...',
    '....kk....',
    '...kkkk...',
    '...kGgk...',
    '...kkkk...',
  ],
  waystone: [
    '....kkkk....',
    '...kMMmmk...',
    '...kMmmmk...',
    '...kMUUmk...',
    '...kMmUmk...',
    '...kMUUmk...',
    '...kMmmmk...',
    '..kMMmmmmk..',
    '..kMmmmmmk..',
    '.kkkkkkkkkk.',
    '.kmmmmmmmmk.',
    '.kkkkkkkkkk.',
  ],
  village: [
    '.....kk.....',
    '....krrk....',
    '...krrrRk...',
    '..krrrrrRk..',
    '.krrrrrrrRk.',
    'kkkkkkkkkkkk',
    '.kwwwwwwwsk.',
    '.kwkkwwwwsk.',
    '.kwkkwkkwsk.',
    '.kwwwwkbwsk.',
    '.kwwwwkbwsk.',
    '.kkkkkkkkkk.',
  ],
  landmark: [
    '.....kk.....',
    '...kkwwkk...',
    '.kkwwwwwwkk.',
    'kkkkkkkkkkkk',
    'kwkkwkkwkkwk',
    'kwkkwkkwkkwk',
    'kwkkwkkwkkwk',
    'kwkkwkkwkkwk',
    'kskkskkskksk',
    'kkkkkkkkkkkk',
    'kwwwwwwwwwsk',
    'kkkkkkkkkkkk',
  ],
  portal: [
    '....kkkk....',
    '..kkxxxxkk..',
    '.kxxXXXXxxk.',
    '.kxXzzzzXxk.',
    'kxXzzttzzXxk',
    'kxXztzzzzXxk',
    'kxXzzzztzXxk',
    'kxXzzttzzXxk',
    '.kxXzzzzXxk.',
    '.kxxXXXXxxk.',
    '..kkxxxxkk..',
    '....kkkk....',
  ],
  ferry: [ // ferry.js: a port's ferry and her captain (a sailing ship on the water)
    '.....kk.....',
    '....kwrk....',
    '...kwwrrk...',
    '..kwwwrrrk..',
    '..kwwwrrrk..',
    '...kkkKkk...',
    '.....kK.....',
    'kk..kkKkk..k',
    'kNkkNNNNNkkN',
    '.kNNNnnnNNk.',
    'uukbbbbbbkuu',
    'UuuukkkkuuuU',
  ],
  dock: [
    '.....kk.....',
    '....kMmk....',
    '....kkkk....',
    '..kkkMmkkk..',
    '..kMMMmmmk..',
    '..kkkMmkkk..',
    'k...kMmk...k',
    'kk..kMmk..kk',
    'kMk.kMmk.kmk',
    '.kMkkMmkkmk.',
    '..kMMMmmmk..',
    '...kkkkkk...',
  ],
  horse: [
    '.......k.k..',
    '......kbkbk.',
    '.....kbnnbKk',
    '....kbnnnnKk',
    '...kbnknnnKk',
    '..kbnnnnnnKk',
    '.kbnnnnnnnKk',
    'kbnnnnnnnnKk',
    'knKnkkbnnnKk',
    'kkkk.kbnnnKk',
    '.....kbnnnKk',
    '.....kkkkkkk',
  ],
  city: [
    '......kk......',
    '.....krRk.....',
    '.kk.krrrRk.kk.',
    'krRkkkkkkkkrRk',
    'kkkkkwwwskkkkk',
    'kwskkwkkskkwsk',
    'kwskkwwwskkwsk',
    'kwskkkkkkkkwsk',
    'kwswwwwwwwwwsk',
    'kwswkwwwwkwwsk',
    'kwswwwkkwwwwsk',
    'kkkkkkkkkkkkkk',
  ],
  cave: [ // a cave mouth in a rock mound, a torch at its side (maps.js cave markers)
    '....kkkk....',
    '..kkmMMmkk..',
    '.kmMMMMMMmk.',
    'kmMMmkkmMmmk',
    'kMMkkkkkkmmk',
    'kMmkkkkkkkmk',
    'kmykkkkkkkmk',
    'kmokkkkkkkmk',
    'kkkkkkkkkkkk',
  ],
  party: [ // map148 (Roy 13.11: "the PQs marked differently from all the other CAVES, an icon of their own"): three companions (lobby.js 'pq' pins)
    '.......TTT.......',
    '......TkkkT......',
    '..TTTTkwwwkTTTT..',
    '.TkkkTkwwwkTkkkT.',
    'TkwwwkTkkkTkwwwkT',
    'TkwwwkkrrrkkwwwkT',
    '.TkkkTkrRrkTkkkT.',
    'TkuuukkrrrkkyyykT',
    'TkudukkrrrkkygykT',
    'TkuuukkkkkkkyyykT',
    'TkuuukTTTTTkyyykT',
    'TkkkkkT...TkkkkkT',
    '.TTTTT.....TTTTT.',
  ],
  hut: [
    '....kk....',
    '...knNk...',
    '..knNNNk..',
    '.knNNNNNk.',
    'kkkkkkkkkk',
    '.kwwwwwsk.',
    '.kwkbwwsk.',
    '.kwkbwwsk.',
    '.kkkkkkkk.',
  ],
  book: [
    '............',
    '.kkkk..kkkk.',
    'kpppPkkPpppk',
    'kpKKpkkpKKpk',
    'kppppkkppppk',
    'kpKKpkkpKKpk',
    'kppppkkppppk',
    'kPPPPkkPPPPk',
    '.kkkkRRkkkk.',
    '.....RR.....',
  ],
  horseshoe: [
    '...kkkkkk...',
    '.kkMMMMMMkk.',
    'kMMmkkkkmMMk',
    'kMmk....kmMk',
    'kMkk....kkMk',
    'kMmk....kmMk',
    'kMkk....kkMk',
    'kMmk....kmMk',
    'kMmk....kmMk',
    'kMMk....kMMk',
    'kkkk....kkkk',
    '............',
  ],
  player: [
    '......kk......',
    '.....kttk.....',
    '.....kttk.....',
    '....kttTTk....',
    '....kttTTk....',
    '...kttTTTTk...',
    '...kttTTTTk...',
    '..kttTTTTTTk..',
    '..kttTTTTTTk..',
    '.kttTTTTTTTTk.',
    '.ktTTTkkTTTTk.',
    'ktTTkk..kkTTTk',
    'kTkk......kkTk',
    'kk..........kk',
  ],
  sun: [
    '....yy....',
    '.y..yy..y.',
    '..yGGGGy..',
    '..GYYYYG..',
    'yyGYYYYGyy',
    'yyGYYYYGyy',
    '..GYYYYG..',
    '..yGGGGy..',
    '.y..yy..y.',
    '....yy....',
  ],
  sun6: ['.yGGy.', 'yGYYGy', 'GYYYYG', 'GYYYYG', 'yGYYGy', '.yGGy.'],
  moon6: ['..MMM.', '.MMm..', 'MMm...', 'MMm...', '.MMm..', '..MMM.'],
  potion: [
    '....kkkk....',
    '....knbk....',
    '....kkkk....',
    '....kwMk....',
    '...kkwMkk...',
    '..kwMMMMMk..',
    '.kwrrrrrrRk.',
    '.krwrrrrrRk.',
    '.krrrrrrrRk.',
    '.kRrrrrrRRk.',
    '..kRRRRRRk..',
    '...kkkkkk...',
  ],
  helm: [
    '....kkkk....',
    '..kkrrrrkk..',
    '.krrRRRRrrk.',
    '.kkkkkkkkkk.',
    '.kMMMMMMMmk.',
    'kMMMMMMMMmmk',
    'kMKKKMMKKKmk',
    'kMKKKMMKKKmk',
    'kMMMkMMkMMmk',
    'kMMMkKKkMmmk',
    '.kMMkKKkMmk.',
    '..kkk..kkk..',
  ],
  amulet: [
    '.k........k.',
    '.nk......kn.',
    '..n......n..',
    '..kn....nk..',
    '...n....n...',
    '...kn..nk...',
    '....kkkk....',
    '...kGGGGk...',
    '..kGgrrgGk..',
    '..kgrRRrgk..',
    '..kgrRRrgk..',
    '..kGgrrgBk..',
    '...kBggBk...',
    '....kkkk....',
  ],
  armor: [
    '.kkk....kkk.',
    'kGggkkkkggGk',
    'kgGGggggGGgk',
    '.kgGGggGGgk.',
    '.kggggggggk.',
    '.kgGgggggBk.',
    '.kggGgBgggk.',
    '.kkkkkkkkkk.',
    'knbnbnbnbnbk',
    'knbnbnbnbnbk',
    'kgkgkgkgkgkk',
    '.k.k.k.k.k..',
  ],
  boots: [
    '..kkkkkk....',
    '..kNnnnk....',
    '..kbbbbk....',
    '..knwnnk....',
    '..knnwnk....',
    '..knwnnk....',
    '..knnwnk....',
    '..knnnnkk...',
    '..knnnnnNkk.',
    '..knnnnnnnNk',
    '..kbbbbbbbbk',
    '..kkkkkkkkkk',
  ],
  axe: [
    'kk...kk...kk',
    'kMk.kggk.kMk',
    'kMMkkggkkMMk',
    'kMMMMggMMMMk',
    'kMMMMggMMMMk',
    'kMMkkggkkMMk',
    'kMk.kbbk.kMk',
    'kk..kbbk..kk',
    '....kbbk....',
    '....kbbk....',
    '....kbbk....',
    '....kkkk....',
  ],
  dual: [
    'kk........kk',
    'kMk......kMk',
    '.kMk....kMk.',
    '..kMk..kMk..',
    '...kMkkMk...',
    '....kMMk....',
    '...kgkkgk...',
    '..kgk..kgk..',
    '.kbk....kbk.',
    'kbk......kbk',
    'kk........kk',
  ],
  lock: [
    '...kkkk...',
    '..kMMMMk..',
    '.kMk..kMk.',
    '.kMk..kMk.',
    'kkkkkkkkkk',
    'kGGGGGGGBk',
    'kGggkkggBk',
    'kGggkkggBk',
    'kGgggkggBk',
    'kGgggkggBk',
    'kBBBBBBBBk',
    'kkkkkkkkkk',
  ],
  check: [
    '........kk',
    '.......kek',
    '......keEk',
    'kk...keEk.',
    'kek.keEk..',
    '.kekeEk...',
    '..keEk....',
    '...kk.....',
  ],
  sword: [
    '.........kkk',
    '........kMMk',
    '.......kMMk.',
    '......kMMk..',
    '.....kMMk...',
    '.kk.kMMk....',
    '.kgkMMk.....',
    '..kgMk......',
    '..kkgk......',
    '.kbk.kk.....',
    'kbk.........',
    'kk..........',
  ],
  bolt: [
    '.....kkkk...',
    '....kYGgk...',
    '...kYGgk....',
    '..kYGgk.....',
    '.kYGGgkkkk..',
    '.kkkkGGGgk..',
    '....kYGgk...',
    '...kYGgk....',
    '..kGgk......',
    '.kGk........',
    '.kk.........',
    '............',
  ],
  scroll: [
    '.kkkkkkkkk..',
    'kPpppppppPk.',
    'kkkkkkkkkkk.',
    '.kpppppppk..',
    '.kpKKKKppk..',
    '.kppppppPk..',
    '.kpKKKKKpk..',
    '.kppppppPk..',
    '.kpKKKppPk..',
    'kkkkkkkkkkk.',
    'kPpppppppPk.',
    '.kkkkkkkkk..',
  ],
  moon: [ // Roy 08.11: the Hall of Wizard's own sign (Hecate's moon and her star), no longer the star the goal and the alchemist wear
    '..kkkkk.....',
    '.kUUUUUk..k.',
    'kUwUUkkk.kYk',
    'kUUUkk....k.',
    'kUUk........',
    'kUUk........',
    'kUUuk.......',
    'kUUUukk....k',
    '.kUUUUuukkkk',
    '..kkUUUUuuk.',
    '....kkkkkk..',
  ],
  star: [
    '.....k.....',
    '....kYk....',
    '....kYk....',
    '...kYGYk...',
    '.kkYGGGYkk.',
    'kYYGGYGGYYk',
    '.kkYGGGYkk.',
    '...kYGYk...',
    '....kYk....',
    '....kYk....',
    '.....k.....',
  ],
  search: [ // round 33: the satchel's search field
    '...kkkk.....',
    '..kGGGGk....',
    '.kGUUUUGk...',
    'kGUUwUUUGk..',
    'kGUwUUUUGk..',
    'kGUUUUUUGk..',
    'kGUUUUUUGk..',
    '.kGUUUUGk...',
    '..kGGGGkkk..',
    '...kkkkkBBk.',
    '.......kBBBk',
    '........kkk.',
  ],
  figure: [ // round 33: V's bust, on the satchel's character-preview button
    '....kkkk....',
    '...kTTTTk...',
    '..kTwwwwTk..',
    '..kTwkwkTk..',
    '..kTwwwwTkk.',
    '...kwwwwkTk.',
    '....kwwk.kTk',
    '..kkKKKKkk.k',
    '.kKKgKKgKKk.',
    'kKKKKKKKKKKk',
    'kKKKKgKKKKKk',
    'kKKKKKKKKKKk',
  ],
  chevrons: [
    'kk....kk....',
    'kGk...kGk...',
    '.kGk...kGk..',
    '..kGk...kGk.',
    '...kGk...kGk',
    '...kgk...kgk',
    '..kgk...kgk.',
    '.kgk...kgk..',
    'kgk...kgk...',
    'kk....kk....',
  ],
  fire: [
    '....k.....',
    '...kok....',
    '...kook...',
    '..kooyok..',
    '..koyyok..',
    '.koyyYyok.',
    'koyYYYYyok',
    'koyYYYYyok',
    '.koyyyyok.',
    '..kkkkkk..',
  ],
  frost: [
    '....u....',
    '.u..u..u.',
    '..u.u.u..',
    '...uUu...',
    'uuuUUUuuu',
    '...uUu...',
    '..u.u.u..',
    '.u..u..u.',
    '....u....',
  ],
  poison: [
    '....kk....',
    '...kEek...',
    '..kEeeek..',
    '..keeeek..',
    '.kEeeeeek.',
    '.keYeeeEk.',
    '.keYeeeEk.',
    '.keeeeEEk.',
    '..kEEEEk..',
    '...kkkk...',
  ],
  shadow: [
    '...kkkk...',
    '.kkzzzzkk.',
    '.kzxxzzzk.',
    'kzxXzzzzzk',
    'kzxzzzzzzk',
    'kzzzzzzzzk',
    'kzzzzzzxzk',
    '.kzzzzxzk.',
    '.kkzzzzkk.',
    '...kkkk...',
  ],
  target: [
    '...kkkkk...',
    '..kGGGGGk..',
    '.kGk.k.kGk.',
    'kGk..k..kGk',
    'kGk.kKk.kGk',
    'kGkkKYKkkGk',
    'kGk.kKk.kGk',
    'kGk..k..kGk',
    '.kGk.k.kGk.',
    '..kGGGGGk..',
    '...kkkkk...',
  ],
  drop: [
    '...kk...',
    '..kUuk..',
    '..kUuk..',
    '.kUuuuk.',
    'kUuuuudk',
    'kuuuuudk',
    '.kudddk.',
    '..kkkk..',
  ],
  diamond: [
    '...k...',
    '..kYk..',
    '.kYGgk.',
    'kYGGgBk',
    '.kgBBk.',
    '..kBk..',
    '...k...',
  ],
  // round 23 (Roy): the wandering trader on the maps: a fat coin purse, its drawstring tied, a gold coin stamped on it
  // specialevents (Roy 19.11): the Golden Goose's mark on the maps: a small goose, side on
  goose: [
    '.......kk...',
    '......kGGk..',
    '......kGkGoo',
    '......kGk...',
    '......kGk...',
    '.kk..kGGk...',
    'kwGkkGGGGk..',
    '.kGGGGGGGk..',
    '..kGgGGgGk..',
    '...kkkkkk...',
    '....o..o....',
    '...oo.oo....',
  ],
  purse: [
    '...kkkk...',
    '..kGgGgk..',
    '...kbbk...',
    '..kNnnNk..',
    '.kNnnnnNk.',
    'kNnnGGnnNk',
    'kNnGYggnNk',
    'kNnnGgnnNk',
    'kbNnnnnNbk',
    '.kbbnnbbk.',
    '..kkkkkk..',
  ],
  // the trades' signs (shops.js): the trader's amphora and the priest's temple with its flame
  amphora: [
    '...kkkkkk...',
    '...kNNNNk...',
    '.kkkkNNkkkk.',
    '.kNkkNNkkNk.',
    '.kNkNNNNkNk.',
    '..kkNNNNkk..',
    '..kNNNNNNk..',
    '..kNkkkkNk..',
    '..kNNNNNnk..',
    '...kNNNnk...',
    '....kNnk....',
    '...kkkkkk...',
  ],
  shrine: [
    '.....kk.....',
    '...kkUUkk...',
    '.kkUUuuUUkk.',
    'kkkkkkkkkkkk',
    'kwwwwwwwwwsk',
    'kkkkkkkkkkkk',
    '.kwk.kk.kwk.',
    '.kwkkyykkwk.',
    '.kwkkookkwk.',
    '.kwk.kk.kwk.',
    'kkkkkkkkkkkk',
    'kwwwwwwwwwsk',
  ],
};

function cnv(w, hh) { const c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d', { willReadFrequently: true }); return c; } // (a CPU canvas: these small sprites are read back as images, toDataURL, and a GPU one makes each read wait on the GPU)
function sprite(rows, pal = {}) {
  const P = { ...PAL, ...pal };
  const w = Math.max(...rows.map((r) => r.length)), hh = rows.length, c = cnv(w, hh), x = c.getContext('2d');
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const col = P[r[i]]; if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } } });
  return c;
}
// round bronze ring (minimap frame, level medallion, clock dome)
function ringSprite(S, { band = 3, fill = null, rivets = 0, inner = null } = {}) {
  const c = cnv(S, S), x = c.getContext('2d'), m = (S - 1) / 2, R = S / 2 - 0.25;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = i - m, dy = j - m, d = Math.hypot(dx, dy);
    let col = null;
    if (d <= R) col = PAL.k;
    if (d <= R - 1) { const lit = (-dx - dy) / (d || 1); col = lit > 0.55 ? '#fbe196' : lit > -0.1 ? '#d89e3c' : lit > -0.65 ? '#a86f34' : '#6b3e2c'; }
    if (d <= R - 1 - band) col = PAL.k;
    if (d <= R - 2 - band) col = typeof fill === 'function' ? fill(dx, dy, d) : fill;
    if (inner && d <= R - 2 - band - inner[0] && d > R - 3 - band - inner[0]) col = inner[1];
    if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
  }
  for (let k = 0; k < rivets; k++) {
    const a = (k / rivets) * Math.PI * 2 + Math.PI / rivets, rr = R - 1 - band / 2;
    const px = Math.round(m + Math.cos(a) * rr - 0.5), py = Math.round(m + Math.sin(a) * rr - 0.5);
    x.fillStyle = PAL.k; x.fillRect(px, py, 2, 2); x.fillStyle = '#fff1b8'; x.fillRect(px, py, 1, 1);
  }
  return c;
}
// Roy 19.11 ("invest a bit more in the level circle, not too extreme: 15% more HD and detailed"): the dock's level
// medallion on a 32 px grid instead of 28 (drawn at 2x, 64 px: the skill squares' height), same bronze and plum: a
// two-step bevel on the rim (lit edge, an engraved groove, a darker inner lip), a 1 px glint where the light falls, eight
// rivets instead of six, and a faint inner ring and sheen on the face. The digits keep their place and fonts.
function medalHD(S = 32) {
  const c = cnv(S, S), x = c.getContext('2d'), m = (S - 1) / 2, R = S / 2 - 0.25;
  const tone = (l) => (l > 1.05 ? '#fff1b8' : l > 0.55 ? '#fbe196' : l > -0.1 ? '#d89e3c' : l > -0.65 ? '#a86f34' : '#6b3e2c');
  const dark = { '#fff1b8': '#fbe196', '#fbe196': '#d89e3c', '#d89e3c': '#a86f34', '#a86f34': '#6b3e2c', '#6b3e2c': '#4a2a22' };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = i - m, dy = j - m, d = Math.hypot(dx, dy), lit = (-dx - dy) / (d || 1);
    let col = null;
    if (d <= R) col = PAL.k;
    if (d <= R - 1) col = tone(lit); // the rim's lit outer edge
    if (d <= R - 2) col = dark[tone(lit)]; // the engraved groove
    if (d <= R - 3) col = tone(lit * 0.75); // the inner lip
    if (d <= R - 4) col = PAL.k;
    if (d <= R - 5) col = d < 8 ? '#3d2428' : '#2c1a1e'; // the face, as today
    if (d <= R - 5 && d > R - 6) col = lit < -0.4 ? '#4a2c2e' : '#24151a'; // a 1 px inner shadow / lip on the face
    if (d <= R - 8 && d > R - 9 && lit > 0.2) col = '#45292c'; // the faint inner ring, lit half
    if (d > 9 && d <= R - 6 && lit > 1.2) col = '#4d2f31'; // sheen
    if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8, rr = R - 2.5;
    const px = Math.round(m + Math.cos(a) * rr - 0.5), py = Math.round(m + Math.sin(a) * rr - 0.5);
    x.fillStyle = PAL.k; x.fillRect(px, py, 2, 2); x.fillStyle = '#fff1b8'; x.fillRect(px, py, 1, 1);
  }
  return c;
}
function clockDisc(S = 24) {
  const c = cnv(S, S), x = c.getContext('2d'), m = (S - 1) / 2, R = S / 2;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dy = j - m; if (Math.hypot(i - m, dy) > R - 0.2) continue;
    const hh = Math.abs(dy) / m;
    x.fillStyle = dy < 0
      ? (hh < 0.14 ? '#f08a4a' : hh < 0.3 ? '#f7c97a' : hh < 0.62 ? '#9fd6f2' : '#74bde8')
      : (hh < 0.14 ? '#6a3f6e' : hh < 0.36 ? '#2c2f66' : '#191d48');
    x.fillRect(i, j, 1, 1);
  }
  x.fillStyle = '#fff1b8'; for (const [i, j] of [[5, 15], [17, 14], [8, 19], [15, 20], [3, 17], [19, 17], [11, 15]]) x.fillRect(i, j, 1, 1);
  x.drawImage(sprite(SPR.sun6), 9, 2); x.drawImage(sprite(SPR.moon6), 9, S - 8);
  return c;
}
function domeSprite() {
  const r = ringSprite(28, { band: 2 }), c = cnv(28, 16), x = c.getContext('2d');
  x.drawImage(r, 0, 0);
  x.fillStyle = PAL.k; x.fillRect(0, 13, 28, 3); x.fillStyle = '#d29a3a'; x.fillRect(1, 14, 26, 1);
  x.fillStyle = PAL.k; x.fillRect(12, 4, 4, 1); x.fillRect(13, 5, 2, 2);
  x.fillStyle = '#f6dc8a'; x.fillRect(13, 4, 2, 1);
  return c;
}
function parchTex(S = 64) {
  const c = cnv(S, S), x = c.getContext('2d'); let seed = 1337;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dot = (i, j, col) => { x.fillStyle = col; x.fillRect(((i % S) + S) % S, ((j % S) + S) % S, 1, 1); };
  for (let b = 0; b < 7; b++) {
    const cx = rnd() * S, cy = rnd() * S, r = 3 + rnd() * 7;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && rnd() < 0.55) dot(Math.round(cx + i), Math.round(cy + j), 'rgba(138,98,98,.07)');
  }
  for (let f = 0; f < 26; f++) {
    const fx = (rnd() * S) | 0, fy = (rnd() * S) | 0, len = (2 + rnd() * 6) | 0, dark = rnd() < 0.6;
    for (let k = 0; k < len; k++) dot(fx + k, fy + (rnd() < 0.2 ? 1 : 0), dark ? 'rgba(104,72,78,.14)' : 'rgba(255,250,232,.44)');
  }
  for (let i = 0; i < S * S; i++) {
    const r = rnd();
    if (r < 0.045) dot(i % S, (i / S) | 0, 'rgba(98,66,72,.16)');
    else if (r < 0.085) dot(i % S, (i / S) | 0, 'rgba(255,252,240,.34)');
  }
  return c;
}

const ART = { size: {}, url: {}, cnv: {}, tex: null };
// the quest marks share the gold of the marks in the world (round 33, marks.js; MapleStory's way since Roy 3.11): '!' a
// quest to take or a story errand, '?' one to hand in, a dim '!' while the quest is above V's level
const QYEL = { Y: '#fff1a0', G: '#ffd23e', g: '#d9711a' }, QDIM = { Y: '#f3eff6', G: '#a69db4', g: '#7d7390', k: '#2c2640' };
function installArt() {
  if (ART.ready) return ART;
  // Silkscreen: crisp pixel digits/labels. Added here when the page did not load it already.
  const hasFont = (n) => [...document.querySelectorAll('link[href*="fonts.googleapis"], style')].some((e) => (e.href || e.textContent || '').includes(n));
  if (!hasFont('Silkscreen')) {
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap'; document.head.appendChild(l);
  }
  const st = document.documentElement.style;
  const set = (name, c) => { const u = c.toDataURL(); ART.cnv[name] = c; ART.url[name] = u; ART.size[name] = [c.width, c.height]; st.setProperty('--' + name, `url("${u}")`); };
  ART.tex = parchTex(); set('tex-parch', ART.tex);
  set('mz', sprite(SPR.meander, { q: '#8d7550' }));
  set('mz-gold', sprite(SPR.meander, { q: '#c9973f' }));
  set('mz-ink', sprite(SPR.meander, { q: '#4a3220' }));
  set('emblem', sprite(SPR.emblem));
  set('rivet', sprite(SPR.rivet));
  set('arrow', sprite(SPR.arrow));
  set('goal', sprite(SPR.goal));
  // the guide's medallion: a small riveted bronze disc holding the gold star the minimap uses for the goal
  { const d = ringSprite(19, { band: 2, rivets: 4, fill: (dx, dy, dd) => (dd < 4 ? '#3d2428' : '#2c1a1e') }), x = d.getContext('2d'); x.drawImage(sprite(SPR.star, { Y: '#ffe08a', G: '#e9a92a' }), 4, 4); set('goal-disc', d); }
  set('mm-ring', ringSprite(104, { band: 4, rivets: 8 })); // drawn at 2x: --mm 208px (phones: 69 -> 138px)
  set('mm-ring-s', ringSprite(69, { band: 3, rivets: 8 }));
  set('medal', ringSprite(24, { band: 2, rivets: 6, fill: (dx, dy, d) => (d < 6 ? '#3d2428' : '#2c1a1e') }));
  set('medal-hud', ringSprite(28, { band: 2, rivets: 6, fill: (dx, dy, d) => (d < 7 ? '#3d2428' : '#2c1a1e') })); // the dock's level medallion, room for the larger digits
  set('medal-hd', medalHD()); // Roy 19.11: the dock's level medallion with the EXP rail (?expbar=3), 64 px
  set('clock-disc', clockDisc());
  set('clock-dome', domeSprite());
  const icons = ['compass', 'bag', 'pause', 'close', 'quest', 'waystone', 'village', 'landmark', 'portal', 'dock', 'ferry', 'horse', 'cave',
    'horseshoe', 'player', 'sun', 'potion', 'lock', 'check', 'sword', 'bolt', 'scroll', 'star', 'moon', 'chevrons', 'fire', 'frost',
    'poison', 'shadow', 'target', 'drop', 'diamond', 'helm', 'amulet', 'armor', 'boots', 'axe', 'dual', 'search', 'figure', 'party'];
  for (const n of icons) set('pi-' + n, sprite(SPR[n]));
  set('pi-city', sprite(SPR.city)); set('pi-hut', sprite(SPR.hut)); set('pi-book', sprite(SPR.book));
  set('pi-home', sprite(SPR.village, { r: '#2fc0ac', R: '#0f5249', b: '#c8322f' }));
  set('pi-potion-mp', sprite(SPR.potion, { r: '#3f7fe0', R: '#1d3a7a', w: '#cfe4ff' }));
  // Roy 1.11: the other nine tiers of each draught (js/potions.js): the same sprite in the tier's own liquid (pi-potion2 .. 10, pi-potion-mp2 .. 10)
  for (const T of POTION_TIERS.slice(1)) for (const k of ['hp', 'mp']) { const c = T[k].color; set('pi-' + potionIcon(T[k].id), sprite(SPR.potion, { r: c, R: potionDark(c, .45), w: potionLight(c, .6) })); }
  for (const X of POTION_LINES) { const c = X.color; set('pi-' + potionIcon(X.id), sprite(SPR.potion, { r: c, R: potionDark(c, .45), w: potionLight(c, .6) })); } // potions178: the new draughts (pi-pot-hp1, pi-pot-hpp25, pi-pot-both3, ...)
  // potions v1 (Roy 19.11): the starting two have names of their own now (pi-pot-hp / pi-pot-mp, the shared pi-potion / pi-potion-mp stay
  // the glyphs), the ladder's draughts when its flag is on; these flask sprites stand in until the atlas is decoded, then every
  // draught's sprite becomes its 36 px picture (potionart.js)
  set('pi-pot-hp', sprite(SPR.potion)); set('pi-pot-mp', sprite(SPR.potion, { r: '#3f7fe0', R: '#1d3a7a', w: '#cfe4ff' }));
  for (const X of POTION_LADDER) { const c = X.color; set('pi-' + potionIcon(X.id), sprite(SPR.potion, { r: c, R: potionDark(c, .45), w: potionLight(c, .6) })); }
  applyPotionVars((name, u) => { ART.url[name] = u; st.setProperty('--' + name, `url("${u}")`); });
  // the quest marks, MapleStory's way (Roy 3.11, 06.11): '!' a quest to take at her level, '?' to hand in, a grey '?' under
  // way; the followed goal that is not a person: the quest arrow ('pi-quest-dim' stays for the crafting hints' pins)
  set('pi-qarrow', sprite(QARROW_ART, QARROW_PAL)); // Roy 06.11: the followed goal that is a place / a thing / a monster: the quest arrow (questarrow.js)
  set('pi-quest', sprite(SPR.quest, QYEL)); set('pi-quest-dim', sprite(SPR.quest, QDIM)); set('pi-qmark', sprite(SPR.qmark, QYEL)); set('pi-qmark-dim', sprite(SPR.qmark, QDIM));
  set('pi-shield', ringSprite(12, { band: 2, fill: (dx, dy, d) => ((dx + 1.2) * (dx + 1.2) + dy * dy < 7 && !((dx - 0.3) * (dx - 0.3) + dy * dy < 4) ? '#d6dae2' : '#33404d') }));
  set('pi-emblem', sprite(SPR.emblem));
  set('pi-gstar', sprite(SPR.star, { Y: '#ffe08a', G: '#e9a92a' }));
  set('pi-amphora', sprite(SPR.amphora, { N: '#d9783e', n: '#9a4524' })); set('pi-shrine', sprite(SPR.shrine));
  // round 23 (Roy): the wandering trader's pin (g.mapPins, kind 'trader'): the purse on a disc of the trader's purple, so it
  // never reads as a town's trader (the amphora) or as V's own satchel
  { const d = ringSprite(18, { band: 2, fill: '#3e1a4e' }), x = d.getContext('2d'); x.drawImage(sprite(SPR.purse), 4, 4); set('pi-merchant', d); }
  // specialevents (Roy 19.11): a special event's pin (g.mapPins, kind 'special': the gold star on a dark red disc) and the
  // Golden Goose's own (kind 'goose': the goose on a deep blue one)
  { const d = ringSprite(19, { band: 2, fill: '#5a1218' }), x = d.getContext('2d'); x.drawImage(sprite(SPR.star, { Y: '#ffe08a', G: '#e9a92a' }), 4, 4); set('pi-special', d); }
  { const d = ringSprite(20, { band: 2, fill: '#1d2f5a' }), x = d.getContext('2d'); x.drawImage(sprite(SPR.goose, { G: '#f2c234', g: '#c98a14', o: '#f08a1c', w: '#f6ecd2' }), 4, 4); set('pi-goose', d); }
  installCursors(st);
  ART.ready = true;
  return ART;
}
// ---- mouse cursors: one pixel-art gold pointer everywhere and its pressed twin. Hand-placed pixels (k ink, G light,
// g metal, B shade, t enamel, Y pin), a hard 1px drop shadow, exported at 2x and 4x (the 1x / 2x of -webkit-image-set, at most 32 css px so Chrome never refuses them near the window edge) and handed to
// style.css as --cur-* custom properties holding complete cursor values with a keyword fallback.
// the pointer is the gold dart that used to mark the way: tip top-left, light wing up, shaded wing down
const CUR_ARROW = [
  'kkk', 'kYGkk', 'kBgGGkk', '.kBgGGGkk', '.kBBgGGGGkk', '..kBBgGGGGGkk', '..kBBBgGGGGGGk', '...kBBBkkkkkk',
  '...kBBBk', '....kBBk', '....kBBk', '.....kBk', '.....kBk', '......k',
];
// v31b (Roy, cursor option 1): over a live monster the dart turns into a steel xiphos with a gold hilt, tip top-left
// (W/L/M the steel, G/g/B the gold guard and pommel, R/r the red grip); over someone to talk to a small parchment speech
// bubble (P/p) sits beside the dart. Drawn from mockups/cursor/opt1 (make_cursors.py), pixel for pixel.
const CUR_SWORD = [
  '.k.k', 'kWkWk', '.kLWWk', 'kMMLWWk', '.kMMLWWk', '..kMMLWWk', '...kMMLWWk...k', '....kMMLWLk.kGk', '.....kMMLWWkGk',
  '......kMMLkGBk', '.......kMkgBk', '........kgBRRk', '.......kBBkrrkk', '......kBkk.kkgGk', '.......k....kBBk', '.............kk',
];
const CUR_TALK = [
  ...CUR_ARROW.slice(0, 8), '...kBBBkPPPPPPk', '....kBBPPPPPPPpk', '....kBBPPkPkPkpk', '.....kBPPPPPPPpk', '.....kBkPPPPppk',
  '......k.kPpkkk', '.......kpkk', '........k',
];
function curSprite(rows, pal, { dx = 0, dy = 0, shadow = true } = {}) {
  // at most 16 art px (32 css px at 1x): Chrome drops a bigger cursor near the window's edge; the shadow is clipped there
  const W = Math.max(...rows.map((r) => r.length)), H = rows.length;
  const c = cnv(Math.min(16, W + 1), Math.min(16, H + 1)), x = c.getContext('2d');
  if (shadow) { x.fillStyle = 'rgba(12,7,3,.45)'; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') x.fillRect(i + 1, j + 1, 1, 1); }); }
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const col = pal[r[i]]; if (col) { x.fillStyle = col; x.fillRect(i + dx, j + dy, 1, 1); } } });
  return c;
}
function installCursors(st) {
  const up = (c, k) => { const o = cnv(c.width * k, c.height * k), x = o.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, o.width, o.height); return o.toDataURL(); };
  const def = (name, c, hx, hy, kw) => {
    const v = `-webkit-image-set(url("${up(c, 2)}") 1x, url("${up(c, 4)}") 2x) ${hx} ${hy}, ${kw}`;
    ART.url['cur-' + name] = v; st.setProperty('--cur-' + name, v);
  };
  const gold = { k: '#1c1018', G: '#fff6d0', g: '#f2c35a', B: '#b07a2a', t: '#7af0dc', Y: '#ffffff' };
  const press = { k: '#1c1018', G: '#d9a441', g: '#a8742c', B: '#5c3b18', t: '#2fc0ac', Y: '#f2cf72' };
  // one gilded pointer everywhere (play, menus, map, shops, title), the same one the dialogue shows; only a press changes it
  const up_ = curSprite(CUR_ARROW, gold), down = curSprite(CUR_ARROW, press, { dx: 1, dy: 1, shadow: false });
  def('arrow', up_, 1, 1, 'default');
  def('hand', up_, 1, 1, 'pointer');
  def('press', down, 1, 1, 'pointer');
  def('grab', up_, 1, 1, 'grab');
  def('grabbing', down, 1, 1, 'grabbing');
  def('aim', up_, 1, 1, 'default');
  def('aim-hot', down, 1, 1, 'default');
  // over a monster (#view.hot-foe) and over someone to talk to (#view.hot-npc), each with its darker pressed twin (hover.js)
  const steel = { W: '#ffffff', L: '#e3e8ee', M: '#aeb8c6', R: '#d42a36', r: '#7e1420' };
  const steelDn = { W: '#b7b7b7', L: '#a3a7ab', M: '#7d848e', R: '#981e26', r: '#5a0e17' };
  const parch = { P: '#f4ead0', p: '#c9b48a' }, parchDn = { P: '#afa896', p: '#908163' };
  def('foe', curSprite(CUR_SWORD, { ...gold, ...steel }), 3, 3, 'default');
  def('foe-hot', curSprite(CUR_SWORD, { ...press, ...steelDn }, { dx: 1, dy: 1, shadow: false }), 3, 3, 'default');
  def('talk', curSprite(CUR_TALK, { ...gold, ...parch }), 1, 1, 'default');
  def('talk-hot', curSprite(CUR_TALK, { ...press, ...parchDn }, { dx: 1, dy: 1, shadow: false }), 1, 1, 'default');
}
// <i> pixel icon at an integer scale
function ico(name, scale = 2, cls = '') {
  const s = ART.size['pi-' + name] || [12, 12];
  return `<i class="pi ${cls}" aria-hidden="true" style="width:${s[0] * scale}px;height:${s[1] * scale}px;background-image:var(--pi-${name})"></i>`;
}
const ELEM_ICON = { fire: 'fire', frost: 'frost', lightning: 'bolt', poison: 'poison', shadow: 'shadow', holy: 'sun' };
// map marker kinds -> sprite. Places (city/town/village/landmark/home/story) are always drawn, even under fog.
const MK_ICON = {
  city: 'city', town: 'village', village: 'hut', landmark: 'landmark', home: 'home', story: 'book', waystone: 'waystone',
  quest: 'qarrow', qoffer: 'quest', qlock: 'quest-dim', qturn: 'qmark', qwait: 'qmark-dim', portal: 'portal', dock: 'dock', ferry: 'ferry', horse: 'horse', player: 'player', next: 'star', cave: 'cave',
  weaponsmith: 'dual', armourer: 'helm', trader: 'amphora', priest: 'shrine', alchemist: 'star', crafter: 'fire', // the town trades (shops.js; crafter: online only, js/online/craft/)
  giant: 'helm', // a roaming colossus where she last saw it (knights.js)
  merchant: 'merchant', // round 23: the wandering trader while he is near (encounters.js sets g.mapPins 'trader'; maps.js turns it into this)
  hall_warrior: 'axe', hall_archer: 'target', hall_rogue: 'shadow', hall_mage: 'moon', chiron: 'horseshoe', // BETA ONLINE JOBS: the four halls and Chiron (js/online/jobplaces.js)
  pq: 'party', // map148 (Roy 13.11): a party quest's entrance, an icon of its own (online/dungeons/lobby.js)
  skills: 'book', potions: 'potion', // village175 (Roy 14.11): a master village's skills and potions sellers (js/online/hallwares.js map pins; its weapons and clothes sellers wear the weaponsmith's and the armourer's)
  tutshop: 'qmark', // a tutorial seller V still has to buy from (npc.tutSign, story.js): the errand ends with her, so the gold '?' (Roy 06.11)
  special: 'special', goose: 'goose', // specialevents (Roy 19.11): a special event where it happens, the Golden Goose (js/online/events/)
};
const TRADE_KINDS = ['weaponsmith', 'armourer', 'trader', 'priest', 'alchemist', 'crafter'];
// the round badge a trade wears over the head (poi.js): its sign's icon on a bronze disc of the trade's colour
const BADGE_FILL = { weaponsmith: '#5a1e12', armourer: '#24461c', trader: '#3e1a4e', priest: '#1d3a7a', alchemist: '#0e5a4a', crafter: '#6a2a0a' };
const badges = {};
export function tradeBadge(role) {
  if (!BADGE_FILL[role]) return null;
  if (badges[role]) return badges[role];
  installArt();
  const c = ringSprite(24, { band: 2, fill: BADGE_FILL[role] }), x = c.getContext('2d'), ic = ART.cnv['pi-' + MK_ICON[role]];
  if (ic) x.drawImage(ic, 6, 6);
  return (badges[role] = c);
}
const MK_SCALE = { city: 3 };
const PLACE_KINDS = ['city', 'town', 'village', 'landmark', 'home', 'story'];
const mkKind = (m) => { const k = m.kind || m.type; return MK_ICON[k] ? k : 'landmark'; };
const mkKnown = (m) => m.known !== false && m.discovered !== false;
// skill requirements (as weapons.js NEEDS): 'shield' = sword or spear with a shield, 'twohand' = two-handed or polearm,
// 'dual' = pair of blades. style is the equipped weapon style, or an array of styles/tags.
const NEEDS_STYLES = { shield: ['blade', 'spear'], twohand: ['twohand', 'polearm'], dual: ['dual'], light: ['blade', 'spear', 'dual'], sword: ['blade'], reach: ['spear', 'polearm'] };
function needsOk(needs, style) {
  if (!needs || style == null) return true;
  const tags = Array.isArray(style) ? style : [style];
  return (Array.isArray(needs) ? needs : [needs]).some((n) => tags.includes(n) || (NEEDS_STYLES[n] || []).some((x) => tags.includes(x)));
}
const NEEDS_ICON = { shield: 'shield', blade: 'shield', spear: 'shield', twohand: 'axe', polearm: 'axe', dual: 'dual', light: 'sword', sword: 'shield', reach: 'axe' };

// icons from the engine may be data URLs, Promises of data URLs, canvases or nothing
const iconCache = new Map();
let iconSeq = 0;
function iconAttr(icon, key, fb) {
  const ick = key != null ? ` data-ick="${esc(key)}"` : ''; // (itemicons: the id it shows, so an icon drawn again later finds it, below)
  if (key != null && iconCache.has(key)) return `style="background-image:url('${iconCache.get(key)}')"${ick}`;
  // pixel-sprite stand-in shown until the rendered icon arrives (or for good if none comes)
  const fbs = fb ? ` style="background-image:var(--pi-${fb})"` : '';
  if (!icon) return fbs + ick;
  if (typeof icon === 'string') { if (key != null) iconCache.set(key, icon); return `style="background-image:url('${icon}')"${ick}`; }
  if (icon instanceof HTMLCanvasElement) { const u = icon.toDataURL(); if (key != null) iconCache.set(key, u); return `style="background-image:url('${u}')"${ick}`; }
  if (typeof icon.then === 'function') {
    const tok = 'ic' + ++iconSeq;
    // oldicons (Roy 19.11, "items still with an old icon, like two white axes"): while the real icon is drawn, the category sprite
    // (a flat white double axe for every two-handed / polearm weapon, a ring for a shield, ...) read as an old item's icon; the cell
    // now shows a quiet round placeholder instead (style.css .tic[data-icpend]); the sprite comes back only if no picture ever comes
    const settle = () => { const els = $$(`[data-ictok="${tok}"]`); for (const el of els) delete el.dataset.icpend; return els; };
    icon.then((u) => {
      const els = settle();
      if (!u) return; if (key != null) iconCache.set(key, u);
      for (const el of els) el.style.backgroundImage = `url('${u}')`;
    }).catch(settle);
    return `data-ictok="${tok}" data-icpend="1"${fbs}${ick}`;
  }
  return fbs + ick;
}
// itemicons (Roy 19.11, "the items' icons are not always visible"): an icon first shown as its stand-in (weapons.js iconFor: asked
// before its item was registered, or its drawing failed) that is drawn properly later replaces the stand-in here and in every
// open window (satchel, shops, tooltips, sale window, craft, trade, bank)
if (typeof document !== 'undefined') document.addEventListener('so:icon', (ev) => {
  const { url, ids } = ev.detail || {}; if (!url) return;
  for (const k of ids || []) {
    iconCache.set(k, url);
    for (const el of $$(`[data-ick="${CSS.escape(k)}"]`)) { delete el.dataset.icpend; el.style.backgroundImage = `url('${url}')`; }
  }
});
// generic sprite for a weapon / gear / item / skill record
const GEAR_FB = { head: 'helm', neck: 'amulet', body: 'armor', feet: 'boots', shield: 'shield', back: 'chevrons', mount: 'horse' };
function fbIcon(o) {
  if (!o) return 'diamond';
  if (o.kind === 'horse') return 'horse'; // a trader's horse for sale (vehicles.js)
  if (o.slot && GEAR_FB[o.slot]) return GEAR_FB[o.slot];
  if (o.style) return o.style === 'dual' ? 'dual' : o.style === 'twohand' || o.style === 'polearm' ? 'axe' : 'sword';
  if (o.mana != null || o.cd != null) return 'bolt';
  const id = String(o.id || '');
  if (parsePotion(id)) return potionIcon(id); // (a tier of the health draught or the nectar: its own colour)
  if (id.startsWith('potion_mp')) return 'potion-mp';
  if (id.startsWith('potion')) return 'potion';
  return 'diamond';
}
function setIconVar(el, icon, prop = '--icon', isCurrent = () => true) {
  const apply = (u) => { if (u && isCurrent()) el.style.setProperty(prop, `url("${u}")`); };
  if (!icon) { el.style.removeProperty(prop); return; }
  if (typeof icon === 'string') apply(icon);
  else if (icon instanceof HTMLCanvasElement) apply(icon.toDataURL());
  else if (typeof icon.then === 'function') { el.style.removeProperty(prop); icon.then(apply).catch(() => {}); }
}
const CB_TEXT = { open: { he: 'עוד 10 מקומות', en: '10 more slots' }, close: { he: 'לסגור את השורה העליונה', en: 'Close the upper row' },
  hintT: { he: 'עוד 10 מקומות לכישורים', en: '10 more skill slots' },
  hint: { he: 'הסרגל שלך מלא! בקצה הימני שלו מסתתר חץ: העבירי עליו את העכבר ולחצי, ותיפתח מעליו שורה של עוד 10 מקומות לכישורים, לשיקויים ולפריטים.', en: 'Your bar is full! A hidden arrow waits at its right end: hover there and click it, and a row of 10 more slots for skills, draughts and items opens above it.' },
  ok: { he: 'הבנתי', en: 'Got it' } }; // (Roy 06.12, campaign: the bar's arrow and its one-time hint)
const EXP_BOOST_NOTE = { he: '+20% EXP עד רמה 10', en: '+20% EXP until level 10', es: '+20% de EXP hasta el nivel 10' }; // Roy 2.11 (pacing.js expBoost): the EXP bar's tooltip says so while it runs; Roy 07.11: 120% (was 150%)
const QLOG_LABEL = { he: 'יומן המשימות', en: 'Quest log', es: 'Diario de misiones' }; // the HUD's quest log button (Roy 30.10, questlog.js)
// anything that may be a {he,en} object, a NAMES key, or plain text
const label = (o) => (o == null ? '' : t(o));

// the one UI (createUI): `tip` is also a module export so a file that never sees `g` can ask for a hint
let uiRef = null;
export const tip = (key, text) => uiRef?.tip?.(key, text) ?? false;

// =====================================================================================
export function createUI(root) {
  installArt();
  const ui = {};
  root.innerHTML = '';

  // ---------------- HUD ----------------
  const skillSlot = (i, k) => `<button class="slot skill empty" data-i="${i}" data-bz="S" data-bi="${i}" tabindex="-1"><span class="ic"></span><span class="cd"></span><kbd class="key">${k}</kbd><span class="mana"></span></button>`;
  const hud = h(`<div id="hud" class="hidden">
    <div class="hud-start">
      <div id="objective"></div>
      <div id="tracker" class="hidden"></div>
    </div>
    <div class="hud-end">
      <div id="minimap" role="button" tabindex="-1">
        <canvas width="188" height="188"></canvas><div class="ring"></div>
        <div class="north"><span>N</span></div>
        <div class="clock hidden"><div class="dome"><div class="disc"></div></div><span class="time"></span></div>
      </div>
      <div class="hudbtns"></div>
    </div>
    <div class="hud-bottom">
      <div class="bar ally hidden"><span class="lab">HP</span><div class="track"><div class="chip"></div><div class="fill"></div></div><span class="who"></span></div>
      <div class="dock">
        <div id="stats" class="plate">
          <div class="lvl"><span class="lv"></span><b class="n">1</b></div>
          <div class="bars">
            <div class="bar hp"><span class="lab">HP</span><div class="track"><div class="chip"></div><div class="fill"></div><span class="num"></span></div></div>
            <div class="bar mp"><span class="lab">MP</span><div class="track"><div class="chip"></div><div class="fill"></div><span class="num"></span></div></div>
            <div class="bar sp"><span class="lab">ST</span><div class="track"><div class="fill"></div></div></div>
            <div class="bar exp"><span class="lab">EXP</span><div class="track"><div class="fill"></div><span class="num"></span></div></div>
          </div>
        </div>
        <div id="skillbar"><div class="skslots">${[[0, 'Q'], [1, 'E'], [2, 'R'], [4, 'X'], [5, 'Z'], [3, 'F']].map(([i, k]) => skillSlot(i, k)).join('')}</div><span class="sep" aria-hidden="true"></span>
          <button class="slot potion php empty" data-p="0" data-bz="P" data-bi="0" tabindex="-1"><span class="ic"></span><kbd class="key">1</kbd><span class="cnt">0</span></button>
          <button class="slot potion pmp empty" data-p="1" data-bz="P" data-bi="1" tabindex="-1"><span class="ic"></span><kbd class="key">2</kbd><span class="cnt">0</span></button>
          <div class="qslots" role="group"><button type="button" class="slot quick qnew" data-bz="N" tabindex="-1" aria-hidden="true"><span class="ic"></span><kbd class="key">+</kbd></button></div>
        </div>
      </div>
    </div>
  </div>`);
  const hudBtn = (id, icon, key) => h(`<button id="${id}" class="hudbtn hidden">${ico(icon)}<kbd class="k">${key}</kbd></button>`);
  const mapBtn = hudBtn('mapbtn', 'compass', 'M');
  const invBtn = hudBtn('invbtn', 'bag', 'I');
  const skBtn = hudBtn('skbtn', 'bolt', 'K'); // round 33: the skills window (K)
  const qlBtn = hudBtn('qlbtn', 'quest', 'U'); // Roy 30.10: the quest log (U; js/questlog.js)
  const pauseBtn = hudBtn('pausebtn', 'pause', 'Esc');
  $('.hudbtns', hud).append(mapBtn, invBtn, skBtn, qlBtn, pauseBtn);
  skBtn.onclick = () => ui.toggleSkills?.();
  qlBtn.onclick = () => ui.onQuestLog?.();
  // round 23: every key cap on the HUD shows the key as the player bound it (keys.js); the skills' come with setSkills
  const keyCaps = () => {
    $('.k', mapBtn).textContent = actionKey('map', true) || '—'; $('.k', invBtn).textContent = actionKey('inventory', true) || '—';
    $('.k', skBtn).textContent = actionKey('skills', true) || '—';
    $('.k', qlBtn).textContent = actionKey('quests', true) || '—';
    $('.k', pauseBtn).textContent = 'Esc';
    $$('.slot.potion .key', hud).forEach((k, i) => { k.textContent = actionKey('potion' + i, true) || '—'; });
  };
  keyCaps(); KEYS.onChange(keyCaps);
  // Roy 30.10: from level 10 the button row folds away under a small gold arrow (by then the keys are known). Folded or
  // open is the character's own, kept in the save (g.flags.hudmin, as the tracker's g.flags.qmin); the keys work either
  // way. The row and the arrow share a wrapper made here, so the HUD's markup above stays as it was.
  const HUDFOLD = { min: { he: 'להסתיר את שורת הכפתורים', en: 'Hide the button row', es: 'Ocultar la fila de botones' },
    show: { he: 'להציג את שורת הכפתורים', en: 'Show the button row', es: 'Mostrar la fila de botones' } };
  const hudRow = h(`<div class="hudrow"></div>`), hudFold = h(`<button type="button" id="hudfold" class="hidden" tabindex="-1" aria-expanded="true"><i aria-hidden="true"></i></button>`);
  { const b = $('.hudbtns', hud); b.replaceWith(hudRow); hudRow.append(b, hudFold); }
  let hudFoldKey = '';
  const hudFoldSync = (force) => {
    const on = (+st.level || 0) >= 10, min = on && !!uiG?.flags?.hudmin, key = `${on}|${min}|${LANGV()}`;
    if (!force && key === hudFoldKey) return; hudFoldKey = key;
    hudFold.classList.toggle('hidden', !on); hudRow.classList.toggle('min', min);
    hudFold.setAttribute('aria-expanded', String(!min));
    const l = t(min ? HUDFOLD.show : HUDFOLD.min); hudFold.setAttribute('aria-label', l); hudFold.title = l;
  };
  hudFold.onmousedown = (e) => e.preventDefault(); // (a click never leaves the focus here: Enter and Space stay the game's)
  hudFold.onclick = (e) => {
    e.stopPropagation(); const g = uiG; hudFold.blur(); if (!g?.flags || hudFold.classList.contains('hidden')) return;
    if (g.flags.hudmin) delete g.flags.hudmin; else g.flags.hudmin = 1;
    hudRow.classList.add('anim'); clearTimeout(hudFold._t); hudFold._t = setTimeout(() => hudRow.classList.remove('anim'), 450);
    hudFoldSync(true); sfx('ui'); g.autosave?.();
  };
  ui.hudFold = hudFold; ui.hudRowMin = () => hudRow.classList.contains('min');

  const floats = h(`<div id="floats" aria-hidden="true"></div>`);
  const banner = h(`<div id="banner"></div>`);
  const feed = h(`<div id="itemfeed"></div>`);
  const live = h(`<div id="sr" class="sr-only" aria-live="polite"></div>`);
  const catcher = h(`<div id="catcher" class="hidden"></div>`);
  const dialog = h(`<div id="dialog" class="frame hidden"><div class="portrait hidden"><canvas width="56" height="56"></canvas></div><div class="name"><span class="rb"></span></div><div class="text"></div><div class="choices"></div><div class="more"></div></div>`);
  const narr = h(`<div id="narr" class="hidden"><div class="nrule"></div><p></p><div class="nrule"></div><div class="skip"></div></div>`);
  const card = h(`<div id="card" class="hidden"><div class="band"><div class="act"></div><div class="mzr"></div><div class="ttl"></div><div class="emb"></div></div></div>`);
  const prompt = h(`<div id="prompt" class="hidden"></div>`);
  const toast = h(`<div id="toast" class="frame hidden"></div>`);
  const objArrow = h(`<div id="objarrow" class="hidden" aria-hidden="true"><i class="disc"></i><i class="tip"></i><span class="d"></span></div>`);
  root.append(hud, floats, objArrow, banner, feed, prompt, toast, catcher, dialog, narr, card, live);
  ui.kit = { root, h, esc, tx, iconAttr, rar, sfx, ico, fbIcon, moveKey, makeDraggable, rewardHtml: (rw) => rewardHtml(rw) }; // (rewardHtml: the quest log, questlog.js) // for fusion.js (round 28) and sellwin.js (27.10)
  Object.assign(ui, { hud, pauseBtn, mapBtn, invBtn, skBtn, qlBtn, dialog, narr, card, prompt, toast, objArrow });
  ui.setHudOption = (n) => applyHudOption(root, n); ui.setHudOption(hudOption()); // (no flag: HUD_DEFAULT, today's HUD)
  ui.setExpbar = (n) => applyExpbar(root, n); ui.setExpbar(expbarOption()); // Roy 19.11: the EXP bar options (?expbar=1..3; no flag: as today)
  ui.portrait = $('.portrait', dialog); ui.portraitCanvas = $('.portrait canvas', dialog);
  ui.speaker = null; ui.talking = false; ui.speakerColor = null;
  ui.sounds = true; // UI plays its own sfx for map/inventory/level-up/items/discoveries/quests
  const play = (n) => { if (ui.sounds) sfx(n); };
  const say = (msg) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30); };

  let portraitOn = null, portraitCol = null;
  ui.showPortrait = (on, color) => {
    on = !!on;
    if (on !== portraitOn) { portraitOn = on; ui.portrait.classList.toggle('hidden', !on); dialog.classList.toggle('has-portrait', on); }
    if (color && color !== portraitCol) { portraitCol = color; ui.portrait.style.setProperty('--glow', color); }
  };

  // static labels follow the language (createUI runs before main.js sets it)
  ui.relabel = () => {
    $('.lvl .lv', hud).textContent = t(UI.lv);
    for (const [b, l] of [[mapBtn, UI.map], [invBtn, UI.inventory], [skBtn, IX.skills], [qlBtn, QLOG_LABEL]]) { b.setAttribute('aria-label', t(l)); b.title = t(l); }
    const PB = isOnline() ? UI.settings : UI.pause; // nopause (Roy 26.10): online the button opens settings that don't pause
    if (!pauseBtn.getAttribute('aria-label')) pauseBtn.setAttribute('aria-label', t(PB));
    pauseBtn.title = t(PB);
    mm.setAttribute('aria-label', t(UI.worldMap)); mm.title = t(UI.worldMap);
    $('.slot.php', hud).setAttribute('aria-label', t(UI.potionHp));
    $('.slot.pmp', hud).setAttribute('aria-label', t(UI.potionMp));
    if (trackerList) renderTracker(trackerList, true);
    if (objTxt) ui.objective(objTxt, true);
    hudFoldSync(true);
  };
  new MutationObserver(() => ui.relabel()).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  ui.showHud = (on) => {
    hud.classList.toggle('hidden', !on);
    for (const b of [pauseBtn, mapBtn, invBtn, skBtn, qlBtn]) b.classList.toggle('hidden', !on);
    if (on) ui.relabel();
  };
  // the dock (stats over skills, bottom centre) steps aside while a scene plays; main.js calls this every frame
  ui.setCutscene = (on) => { hud.classList.toggle('cut', !!on); };
  // its height, so the use prompt (and, on touch, the objective under the stats plate) clear it
  const dockEl = $('.hud-bottom', hud);
  new ResizeObserver(() => root.style.setProperty('--dock', Math.round(dockEl.getBoundingClientRect().height) + 'px')).observe(dockEl); // (on screen: the HUD is scaled by --hudk)

  // ---------------- bars ----------------
  const fills = {};
  for (const k of ['hp', 'mp', 'sp', 'exp', 'ally']) {
    const b = $('.bar.' + k, hud);
    fills[k] = { bar: b, fill: $('.fill', b), chip: $('.chip', b), num: $('.num', b), v: -1 };
    if (k === 'exp') b.addEventListener('click', () => b.classList.toggle('shownum')); // (a tap on touch: the numbers stay until tapped again)
  }
  function setFill(k, f) {
    const F = fills[k]; f = clamp(Number.isFinite(f) ? f : 0, 0, 1);
    if (Math.abs(f - F.v) < 0.0005) return;
    F.fill.style.transform = `scaleX(${f})`;
    if (F.chip) { F.chip.style.transitionDelay = f < F.v ? '.35s' : '0s'; F.chip.style.transitionDuration = f < F.v ? '.5s' : '0s'; F.chip.style.transform = `scaleX(${f})`; }
    F.v = f;
  }
  const stats = $('#stats', hud);
  // stamina: rolls and sprinting drain it; the bar flashes when there isn't enough
  // Roy 03.12 (campsta.js, CAMPAIGN ONLY): skills cost stamina, there is no mana: the MP bar and the mana-potion slot go, the ST bar takes
  // the MP bar's place with its numbers (style.css .campsta); online never calls setCampSta
  let staNum = null, staC = -1, staM = -1;
  ui.setCampSta = (on) => {
    root.classList.toggle('campsta', !!on); stats.classList.toggle('campsta', !!on);
    if (on && !staNum) { staNum = document.createElement('span'); staNum.className = 'num'; $('.track', fills.sp.bar).appendChild(staNum); }
  };
  ui.setStamina = (f, tired, cur, max) => {
    setFill('sp', f); fills.sp.bar.classList.toggle('tired', !!tired);
    if (staNum && cur != null) { const c = Math.floor(cur), m = Math.round(max); if (c !== staC || m !== staM) { staC = c; staM = m; staNum.textContent = c + '/' + m; } } // (the text is made only when a number moved: no per-frame string)
  };
  ui.staminaFlash = () => { const b = fills.sp.bar; b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); };
  const st = { hp: 1, maxHp: 1, mp: 0, maxMp: 0, exp: 0, expNext: 1, level: 1 };
  // V loses life: the HP bar blinks white and jolts (restarted on every new hit, so a flurry keeps it blinking)
  const hpHit = () => { const b = fills.hp.bar; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); };
  let lastHp = null, lastHpF = 1;
  ui.stats = st;
  let statKey = '';
  ui.setStats = (s = {}) => {
    for (const k of Object.keys(st)) if (s[k] != null && Number.isFinite(+s[k])) st[k] = +s[k];
    const key = `${st.hp}|${st.maxHp}|${st.mp}|${st.maxMp}|${st.exp}|${st.expNext}|${st.level}`;
    hudFoldSync(); // (level 10: the row's fold arrow)
    if (key === statKey) return; statKey = key;
    const hpF = st.hp / (st.maxHp || 1);
    if (lastHp != null && st.hp < lastHp - .01) hpHit(); lastHp = st.hp; lastHpF = hpF;
    setFill('hp', hpF); fills.hp.num.textContent = `${Math.max(0, Math.ceil(st.hp))}/${Math.round(st.maxHp)}`;
    setFill('mp', st.mp / (st.maxMp || 1)); fills.mp.num.textContent = st.maxMp ? `${Math.max(0, Math.floor(st.mp))}/${Math.round(st.maxMp)}` : '';
    setFill('exp', st.exp / (st.expNext || 1)); fills.exp.num.textContent = `${Math.floor(st.exp)}/${Math.round(st.expNext)}`; fills.exp.bar.dataset.pct = `${Math.floor(100 * st.exp / (st.expNext || 1))}%`; fills.exp.bar.setAttribute('title', `EXP ${Math.floor(st.exp).toLocaleString()} / ${Math.round(st.expNext).toLocaleString()} (${Math.floor(100 * st.exp / (st.expNext || 1))}%)${st.level <= LOW_BOOST_MAX ? ' · ' + t(EXP_BOOST_NOTE) : ''}`); // Roy 27.10: hover the EXP bar to see how much of how much
    stats.classList.toggle('low', hpF < 0.25 && st.hp > 0);
    stats.classList.toggle('nomp', !st.maxMp);
    const n = $('.lvl .n', stats);
    if (n.textContent !== String(st.level)) {
      const up = +n.textContent < st.level; n.textContent = st.level;
      if (up) { stats.classList.remove('lvpulse'); void stats.offsetWidth; stats.classList.add('lvpulse'); }
    }
  };
  // Roy 05.12 (campaign only, campttk.js): Val has no level: the HUD's level badge and EXP bar are hidden (online: never called)
  ui.setNoLevels = (on) => { ui.noLevels = !!on; $('.lvl', stats)?.classList.toggle('hidden', !!on); fills.exp.bar.classList.toggle('hidden', !!on); };
  ui.setHp = (f) => { if (f < lastHpF - 1e-4) hpHit(); lastHpF = f; setFill('hp', f); stats.classList.toggle('low', f < 0.25 && f > 0); };
  ui.setAlly = (f, who) => {
    const b = fills.ally.bar;
    if (f == null) { b.classList.add('hidden'); return; }
    b.classList.remove('hidden'); setFill('ally', f);
    if (who !== undefined) $('.who', b).textContent = label(NAMES[who]?.n ?? who);
  };
  let objTxt = null; // round 33: kept, so a change of the page language redraws it
  ui.objectiveText = () => objTxt; // Roy 01.12: the quests window's Story section reads it
  ui.objective = (txt, quiet) => {
    const o = $('#objective', hud); objTxt = txt;
    o.innerHTML = txt ? `<b>${tx(UI.objective)}</b>${tx(txt)}` : '';
    o.classList.remove('new'); if (txt && !quiet) { void o.offsetWidth; o.classList.add('new'); }
  };

  // ---------------- quest tracker ----------------
  const TK = {
    goStep: { he: 'לסמן את הדרך למשימה', en: 'Guide me to the quest' },
    goGiver: { he: 'לסמן את הדרך אל נותן המשימה', en: 'Guide me back to the quest giver' },
    giver: (n, pl) => ({ he: `אל ${n?.he ?? n}${pl ? ', ' + (pl.he ?? pl) : ''}`, en: `To ${n?.en ?? n}${pl ? ', ' + (pl.en ?? pl) : ''}` }),
    min: { he: 'למזער את המשימה', en: 'Minimise this quest', es: 'Minimizar esta misión' },
    unmin: { he: 'להציג את המשימה במלואה', en: 'Show this quest in full', es: 'Mostrar esta misión completa' },
    close: { he: 'לסגור את רשימת המשימות', en: 'Close the quest list', es: 'Cerrar la lista de misiones' },
    closed: { he: 'רשימת המשימות נסגרה. "הצג משימות" ביומן המשימות (U) מחזיר אותה.', en: 'Quest list closed. "Show quests" in the quest log (U) brings it back.', es: 'Lista de misiones cerrada. "Mostrar misiones" en el diario (U) la recupera.' },
    headed: (n) => ({ he: `החץ מוביל עכשיו אל <b>${n?.he ?? n ?? ''}</b>`, en: `The arrow now leads to <b>${n?.en ?? n ?? ''}</b>` }),
  };
  const tracker = $('#tracker', hud);
  // the quest list can be dragged anywhere (winmgr.js, by its head); a drag is not a click on the head, and a click on the
  // list's own frame beside the head folds it as the head does
  let tkDragged = false, tkWin = null;
  const tkMoved = () => { for (const k of ['width', 'height', 'maxWidth', 'maxHeight']) tracker.style[k] = ''; if (tracker.classList.contains('dragging')) tkDragged = true; };
  let tkHeadDown = false;
  tracker.addEventListener('pointerdown', (e) => { tkDragged = false; tkHeadDown = !!e.target.closest?.('.tk-head'); }, true);
  tracker.addEventListener('click', (e) => { if (e.target === tracker && tkHeadDown && !tkDragged) tkToggle(); tkHeadDown = false; });
  const tkToggle = () => {
    tkOpen = !tkOpen; try { localStorage.setItem('so_tk', tkOpen ? '1' : '0'); } catch (e) { /* storage blocked */ }
    save({ tkOpen }); sfx('ui'); renderTracker(trackerList, true);
  };
  let trackerList = null, trackerKey = '';
  // every open side quest, newest-tracked first. Tapping a quest points the arrow at its next step; the small
  // button under it points the arrow back at the one who sent V, so she always knows where to collect the reward.
  // round 22 (Roy): the quest panel is a short list of what each quest needs (every step: done ticked, the current one
  // with its count, the ones ahead greyed); folded or open is kept in the save (and this browser), so it stays as she left it
  let tkOpen = !matchMedia('(max-width: 600px), (max-height: 520px)').matches, tkRead = false; // folded on phones until opened
  try { const v = localStorage.getItem('so_tk'); if (v) tkOpen = v === '1'; } catch (e) { /* storage blocked */ }
  // Roy 30.10: the X beside the fold closes the whole list (kept like tkOpen); "Show quests" in the quest log (U) brings it back
  let tkShut = false, tkCount = 0;
  const tkLoad = () => { if (tkRead) return; tkRead = true; const sv = localLoad(), v = sv.tkOpen; if (typeof v === 'boolean') tkOpen = v; tkShut = !!sv.tkShut; };
  ui.trackerShut = () => tkShut;
  ui.showTracker = () => { if (!tkShut) return; tkShut = false; save({ tkShut }); renderTracker(trackerList, true); };
  // Roy 30.10: each quest folds to its title line on its own (the small button beside its title); which are folded is the
  // character's own, kept in the save with the rest of the world (g.flags.qmin, as the waypoint is), and the quest log
  // (questlog.js) folds and unfolds them too
  const qMin = (id) => !!uiG?.flags?.qmin?.[id];
  ui.questMin = qMin;
  ui.setQuestMin = (id, on) => {
    const g = uiG; if (!g?.flags || !id) return false;
    const m = (g.flags.qmin ||= {}); if (on) m[id] = 1; else delete m[id];
    renderTracker(trackerList, true); g.autosave?.(); ui.onQuestMinChange?.(id, !!on); return true;
  };
  const stepHtml = (st) => `<li class="${st.done ? 'ok' : st.cur ? 'cur' : 'next'}${st.started && !st.done ? ' go' : ''}"><i aria-hidden="true"></i><span>${tx(st.text)}</span>${st.progress != null && !st.done ? `<em>${esc(st.progress)}</em>` : ''}</li>`;
  function renderTracker(list, force) {
    if (list?.length) tkLoad();
    const key = JSON.stringify([tkOpen, LANGV(), (list || []).map((q) => [label(q.title), label(q.text), q.progress, !!q.done, !!q.main, !!q.tracked, !!q.toGiver, qMin(q.id), (q.steps || []).map((x) => [label(x.text), x.done, x.cur, !!x.started, x.progress])])]);
    if (!force && key === trackerKey) return; trackerKey = key;
    tkCount = list?.length || 0;
    if (!list || !list.length || tkShut) { tracker.classList.add('hidden'); tracker.innerHTML = ''; return; }
    const first = tracker.classList.contains('hidden');
    tracker.classList.remove('hidden'); tracker.classList.toggle('shut', !tkOpen);
    if (!tkWin) { tkWin = makeDraggable(tracker, { id: 'tracker', handle: tracker, passive: true, onMove: tkMoved }); tkWin.restore(); }
    tracker.innerHTML = `<button class="tk-head" data-drag aria-expanded="${tkOpen}" title="${tx(tkOpen ? UI.minimise : UI.expand)}">${ico('scroll', 1)}<span>${tx(UI.quests)}</span><em>${list.length}</em><i class="tk-fold" aria-hidden="true">${tkOpen ? '–' : '+'}</i></button><button type="button" class="tk-x" aria-label="${esc(tx(TK.close))}" title="${esc(tx(TK.close))}"><i aria-hidden="true">✕</i></button>
      <div class="tk-list">` + list.map((q) => {
      // compact: the followed quest lists all its steps, the others only the step they are on
      const all = q.steps?.length ? q.steps : [{ text: q.text, cur: true, progress: q.progress }], steps = q.tracked || list.length === 1 ? all : all.filter((x) => x.cur);
      const mn = qMin(q.id), cur = all.find((x) => x.cur);
      return `<div class="tk${q.main ? ' main' : ''}${q.done ? ' done' : ''}${q.tracked ? ' on' : ''}${q.ready ? ' ready' : ''}${mn ? ' min' : ''}" data-id="${esc(q.id)}">
        <div class="tk-top"><button class="tk-go" data-id="${esc(q.id)}" aria-pressed="${!!q.tracked && !q.toGiver}" title="${esc(tx(TK.goStep))}">
          <i class="dot" aria-hidden="true"></i><b>${tx(q.title)}</b>${mn && cur?.progress != null ? `<em class="tk-mp">${esc(cur.progress)}</em>` : ''}</button>
          <button type="button" class="tk-min" data-id="${esc(q.id)}" aria-pressed="${mn}" aria-label="${esc(tx(mn ? TK.unmin : TK.min))}" title="${esc(tx(mn ? TK.unmin : TK.min))}"><i aria-hidden="true"></i></button></div>
        ${mn ? '' : `<ul class="tk-steps">${steps.map(stepHtml).join('')}</ul>`}
        ${!mn && q.giver && q.back !== false && q.ready ? /* (Roy 05.11: the giver only once the quest is on its way back) */ `<button class="tk-giver${q.toGiver ? ' on' : ''}" data-id="${esc(q.id)}" aria-pressed="${!!q.toGiver}" title="${esc(tx(TK.goGiver))}">${ico(q.ready ? 'qmark' : 'qmark-dim', 1)}<span>${tx(TK.giver(q.giver, q.giverPlace))}</span></button>` : ''}
      </div>`;
    }).join('') + '</div>';
    $('.tk-head', tracker).onclick = () => { if (tkDragged) { tkDragged = false; return; } tkToggle(); };
    const xb = $('.tk-x', tracker); xb.onmousedown = (e) => e.preventDefault();
    xb.onclick = (e) => { e.stopPropagation(); tkShut = true; save({ tkShut }); sfx('ui'); renderTracker(trackerList, true); ui.toast(t(TK.closed), 3200); };
    for (const b of tracker.querySelectorAll('.tk-min')) {
      b.onmousedown = (e) => e.preventDefault(); // (a click never leaves the focus here: Enter and Space stay the game's)
      b.onclick = (e) => { e.stopPropagation(); if (ui.setQuestMin(b.dataset.id, !qMin(b.dataset.id))) sfx('ui'); b.blur(); };
    }
    for (const b of tracker.querySelectorAll('.tk-go, .tk-giver')) b.onclick = () => {
      const giver = b.classList.contains('tk-giver');
      if (ui.onTrackPick?.(b.dataset.id, giver ? 'giver' : 'step')) { sfx('ui'); if (giver) ui.toast(t(TK.headed(list.find((q) => q.id === b.dataset.id)?.giver)), 2600); }
    };
    if (first) ui.tip('tracker', UI.tips.tracker);
  }
  ui.setTracker = (list) => { trackerList = list; renderTracker(list); };

  // ---------------- minimap + clock ----------------
  const mm = $('#minimap', hud);
  ui.minimapCanvas = $('canvas', mm);
  let mmW = 0, mmRO = null; // logic167: the minimap canvas's CSS width, kept until a ResizeObserver says it changed (?opt167=0: read every draw)
  if (OPT167.on && typeof ResizeObserver !== 'undefined') { mmRO = ui.minimapCanvas; new ResizeObserver(() => { mmW = 0; }).observe(mmRO); }
  ui.minimap = mm;
  ui.showMinimap = (on) => { mm.classList.toggle('hidden', !on); };
  mm.addEventListener('click', () => mapBtn.click());
  const clock = $('.clock', mm), disc = $('.disc', mm), clockTime = $('.time', mm);
  let lastHour = -99;
  ui.setClock = (hour) => {
    if (hour == null) { clock.classList.add('hidden'); return; }
    const hr = ((+hour % 24) + 24) % 24;
    clock.classList.remove('hidden');
    if (Math.abs(hr - lastHour) < 1 / 60) return; lastHour = hr;
    disc.style.transform = `rotate(${((hr - 12) * 15).toFixed(2)}deg)`;
    const hh = Math.floor(hr), mi = Math.floor((hr - hh) * 60);
    clockTime.textContent = `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
    const night = hr < 5.5 || hr >= 19.5;
    mm.classList.toggle('night', night); clock.title = t(night ? UI.night : UI.day);
  };
  // left Ctrl: a small badge by the clock while the x1.5 speed-up is on ('on'), dimmed while a fight holds it at x1 ('held')
  let fastEl = null;
  ui.setFast = (st) => {
    if (!st && !fastEl) return;
    if (!fastEl) { fastEl = h('<div class="fastk" aria-live="polite"><i aria-hidden="true">»</i>x1.5</div>'); mm.appendChild(fastEl); }
    if (fastEl.dataset.st === (st || '')) return;
    fastEl.dataset.st = st || ''; fastEl.hidden = !st; fastEl.classList.toggle('held', st === 'held'); fastEl.title = st ? t(st === 'held' ? UI.fastHeld : UI.fastOn).replace('{k}', actionKey('fast')) : '';
  };
  let northEl = null, northR = null; // logic167: written only when the angle changes (the minimap set the same 0 at every draw)
  ui.setNorth = (rad) => { const n = northEl?.isConnected ? northEl : (northEl = $('.north', mm)); const r = rad || 0; if (OPT167.on && r === northR && n === northEl && n.style.transform) return; northR = r; n.style.transform = `rotate(${r}rad)`; n.style.setProperty('--nr', `${r}rad`); }; // (the letter is counter-turned in css so it stays upright)
  // the first objective is behind her: the guide shows itself beside V aimed at the goal, then arcs into the minimap and
  // settles where the gold star now leads (sx, sy: screen start; ang: the way to the goal, screen radians)
  ui.guideFly = (sx, sy, ang) => new Promise((res) => {
    const c = ui.minimapCanvas, r = c.getBoundingClientRect();
    if (!r.width || mm.classList.contains('hidden') || hud.classList.contains('hidden')) { res(); return; }
    const k = r.width / (c.width || r.width), gp = MMS.goal || [c.width / 2, c.height / 2];
    const dx = r.left + gp[0] * k - sx, dy = r.top + gp[1] * k - sy;
    const el = h(`<div class="guidefly" aria-hidden="true"><i class="disc"></i><i class="tip"></i></div>`);
    el.style.left = sx + 'px'; el.style.top = sy + 'px'; el.style.setProperty('--a', ang + 'rad');
    root.appendChild(el);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // a soft arc: a quadratic curve bowed to one side of the straight line, sampled into keyframes
    const bow = Math.min(140, Math.hypot(dx, dy) * .35), nx = -dy / (Math.hypot(dx, dy) || 1) * bow, ny = dx / (Math.hypot(dx, dy) || 1) * bow;
    const at = (u, sc) => ({ transform: `translate(${(2 * u * (1 - u) * (dx / 2 + nx) + u * u * dx).toFixed(1)}px, ${(2 * u * (1 - u) * (dy / 2 + ny) + u * u * dy).toFixed(1)}px) scale(${sc})` });
    const fly = [.15, .3, .45, .6, .75, .9].map((u, i) => ({ ...at(u, 1 - u * .55), offset: .5 + (i + 1) * .065 }));
    const anim = el.animate(still ? [{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .8 }, { opacity: 0 }] : [
      { transform: 'translate(0px, 0px) scale(.3)', opacity: 0, offset: 0 },
      { transform: 'translate(0px, 0px) scale(1.3)', opacity: 1, offset: .1 },
      { transform: 'translate(0px, 0px) scale(1)', offset: .18 },
      { transform: 'translate(0px, 0px) scale(1)', offset: .5, easing: 'ease-in' },
      ...fly,
      { ...at(1, .4), opacity: 1, offset: .96 },
      { ...at(1, .25), opacity: 0, offset: 1 },
    ], { duration: still ? 1200 : 2400, fill: 'forwards' });
    // as it sets off, the spear-point turns from the goal to the minimap
    if (!still) setTimeout(() => el.style.setProperty('--a', Math.atan2(dy, dx) + 'rad'), 1150);
    anim.onfinish = anim.oncancel = () => {
      el.remove(); mm.classList.remove('ping'); void mm.offsetWidth; mm.classList.add('ping'); sfx('ui');
      setTimeout(() => mm.classList.remove('ping'), 1200); res();
    };
  });
  // the minimap's pins by importance (Roy 3.11): where two would sit on one another, the higher keeps its spot
  const MM_RANK = { qturn: 9, qoffer: 8, tutshop: 8, quest: 7, story: 7, qwait: 6, qlock: 5, giant: 5, merchant: 5, special: 8, goose: 8, waystone: 4, portal: 4, pq: 4, chiron: 3, dock: 3, ferry: 3, horse: 3, cave: 2, city: 2, town: 1, home: 1, village: 1, landmark: 1 };
  const MM_A = [-135, -45, 135, 45, 180, 0, -90, 90].map((d) => (d * Math.PI) / 180);
  const mmRank = (m, kind) => (MM_RANK[kind] ?? 3) + (m.tracked ? 10 : 0);
  // Draws the minimap from the same data as the world map. Cheap enough to call every frame or a few times a second.
  const MMS = { imgSrc: undefined, img: null, fogSrc: undefined, fogVer: undefined, fogC: null, last: null, t0: performance.now() };
  function mmFog(src, ver) {
    if (src === MMS.fogSrc && ver === MMS.fogVer) return;
    MMS.fogSrc = src; MMS.fogVer = ver; MMS.fogC = null;
    toDrawable(src).then((d) => {
      if (MMS.fogSrc !== src || MMS.fogVer !== ver || !d) return;
      const [w, hh] = dimsOf(d); if (!w || !hh) return;
      const c = document.createElement('canvas'); c.width = w; c.height = hh;
      const x = c.getContext('2d'); x.drawImage(d, 0, 0);
      x.globalCompositeOperation = 'source-in'; x.fillStyle = '#d6c69d'; x.fillRect(0, 0, w, hh);
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = x.createPattern(ART.tex, 'repeat'); x.fillRect(0, 0, w, hh);
      MMS.fogC = c; if (MMS.last) ui.updateMinimap(MMS.last);
    });
  }
  // Roy 06.11: the minimap's pins wear the map's hover label too (the mouse only: a tap on the minimap opens the map)
  ui.minimapTipAt = (cx, cy) => { // (client coordinates; tests call it too)
    const c = ui.minimapCanvas, r = c?.getBoundingClientRect(); if (!r?.width || !MMS.hov?.length) { tipPaintOff(); return null; }
    const k = c.width / r.width, px = (cx - r.left) * k, py = (cy - r.top) * k;
    let best = null, bd = (MMS.gap || 12) * 0.8;
    for (const q of MMS.hov) { const d = Math.hypot(q.x - px, q.y - py); if (d < bd) { bd = d; best = q; } }
    if (!best) { tipPaintOff(); return null; }
    const tp = best.m.next && best.m.id === 'guide' ? { head: t(UI.nextDest), sub: '' } : mkTip(best.m, best.kind), s = 7 / k;
    tipPaint({ left: r.left + best.x / k - s, right: r.left + best.x / k + s, top: r.top + best.y / k - s, bottom: r.top + best.y / k + s, width: 2 * s }, tp.head, tp.sub);
    return tp;
  };
  mm.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') ui.minimapTipAt(e.clientX, e.clientY); });
  mm.addEventListener('pointerleave', () => tipPaintOff());
  mm.addEventListener('pointerdown', () => tipPaintOff());
  ui.minimapPins = () => ({ pins: MMS.pins || [], gap: MMS.gap, w: ui.minimapCanvas?.width || 0, beacons: MMS.beacons || [], halls: MMS.halls || [] }); // the pins the minimap drew last, most important first (tests)
  ui.updateMinimap = (o = {}) => {
    MMS.last = o; MMS.goal = null; MMS.hov = [];
    if (o.image !== MMS.imgSrc) {
      const src = o.image; MMS.imgSrc = src; MMS.img = null;
      toDrawable(src).then((d) => { if (MMS.imgSrc === src) { MMS.img = d; if (MMS.last) ui.updateMinimap(MMS.last); } });
    }
    if (o.fog) mmFog(o.fog, o.fogVersion); else { MMS.fogSrc = undefined; MMS.fogC = null; }
    if (mm.classList.contains('hidden') || hud.classList.contains('hidden') || HIDE.on) return; // (Roy 05.12: Hide all UI: nothing to draw)
    const c = ui.minimapCanvas; let W = mmW; // logic167: its width is read (a forced style and layout pass) only after the canvas changed size
    if (!W) { W = Math.max(48, Math.round(c.clientWidth) || 160); if (mmRO === c) mmW = W; }
    if (c.width !== W) { c.width = W; c.height = W; }
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    const b = o.bounds || { x0: 0, z0: 0, x1: 1, z1: 1 };
    const bw = b.x1 - b.x0 || 1, bh = b.z1 - b.z0 || 1;
    const wz = (q) => [q.x ?? b.x0 + (q.u ?? 0.5) * bw, q.z ?? q.y ?? b.z0 + (q.v ?? 0.5) * bh];
    const P = o.player || { x: b.x0 + bw / 2, z: b.z0 + bh / 2 };
    const [px, pz] = wz(P);
    const R = o.radius ?? Math.max(bw, bh) / 8, sc = W / 2 / R, rot = VIEW_YAW; // the map is turned by the (fixed) camera yaw so that map-up = the way W walks; it does not follow camera swings (pins, N marker and arrow are placed through rot, their pictures stay upright)
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#cdbb8e'; x.fillRect(0, 0, W, W);
    x.save(); x.translate(W / 2, W / 2); x.rotate(rot); x.scale(sc, sc); x.translate(-px, -pz);
    if (MMS.img) x.drawImage(MMS.img, b.x0, b.z0, bw, bh);
    if (MMS.fogC) x.drawImage(MMS.fogC, b.x0, b.z0, bw, bh);
    x.restore();
    const cs = Math.cos(rot), sn = Math.sin(rot), rim = W / 2 - 9;
    const tm = (performance.now() - MMS.t0) / 1000;
    const blit = (name, sx, sy, k = 1) => { const im = ART.cnv['pi-' + name]; if (!im) return; const w = im.width * k, hh = im.height * k; x.drawImage(im, Math.round(sx - w / 2), Math.round(sy - hh / 2), w, hh); };
    const list = [...(o.markers || [])].sort((m1, m2) => (m1.next ? 2 : m1.qnext ? 1 : m1.beacon ? .5 : 0) - (m2.next ? 2 : m2.qnext ? 1 : m2.beacon ? .5 : 0));
    MMS.beacons = []; // (tests: the hall beacons drawn, and whether on the rim)
    MMS.halls = []; // (tests: the marked masters' villages drawn as plain pins with their small mark, Roy 19.11)
    // Roy 3.11 ("arrange the icons, many sit on top of each other in the town"): in a town the trades, its waystone, its
    // own sign and the quest marks fall within a few pixels of one another. The plain pins are gathered first; the more
    // important one keeps its spot (a quest to hand in, then one to take, then the waystone and the trades, the town's own
    // sign last) and one that would sit on it steps aside next to it (left off only when there is no room); V's own arrow
    // in the middle keeps its spot too. Then the goal and the followed quest (the list ends with them) are drawn over it.
    const pins = []; let flushed = false;
    const flush = () => {
      flushed = true;
      pins.sort((p1, p2) => p2.r - p1.r);
      const kept = [], gap = W >= 140 ? 12 : 10, me = { sx: W / 2, sy: W / 2 }, lim = W / 2 - 12;
      const hit = (x, y) => (Math.abs(x - me.sx) < gap * .8 && Math.abs(y - me.sy) < gap * .8 ? me : kept.find((k) => Math.abs(k.sx - x) < gap && Math.abs(k.sy - y) < gap));
      for (const q of pins) {
        const h = hit(q.sx, q.sy);
        if (!h) { kept.push(q); continue; }
        // a step aside, round what it would sit on, if there is room inside the rim; else it is left off
        let at = null;
        for (const R of [gap + 1, gap * 1.8]) {
          for (const a of MM_A) { const x = h.sx + Math.cos(a) * R, y = h.sy + Math.sin(a) * R; if (Math.hypot(x - W / 2, y - W / 2) < lim && !hit(x, y)) { at = [x, y]; break; } }
          if (at) break;
        }
        if (at) { q.sx = at[0]; q.sy = at[1]; kept.push(q); }
      }
      MMS.pins = kept.map((q) => ({ kind: q.kind, x: Math.round(q.sx), y: Math.round(q.sy) })); MMS.gap = gap; // (tests: what the minimap shows, and where)
      MMS.hov.push(...kept.map((q) => ({ x: q.sx, y: q.sy, m: q.m, kind: q.kind })));
      // Roy 06.11: a thin line from where a pin that stepped aside really is
      x.strokeStyle = 'rgba(28, 16, 24, .7)'; x.lineWidth = 1;
      for (const q of kept) if (Math.hypot(q.sx - q.ox, q.sy - q.oy) > 2) { x.beginPath(); x.moveTo(q.ox, q.oy); x.lineTo(q.sx, q.sy); x.stroke(); }
      for (let i = kept.length - 1; i >= 0; i--) {
        const q = kept[i]; x.globalAlpha = q.known ? 1 : 0.6; blit(MK_ICON[q.kind], q.sx, q.sy, q.kind === 'city' && W >= 140 ? 1.5 : 1);
        // Roy 19.11: a marked master's village is a village pin like any other, with one small square in the hall's hue at its corner
        if (q.m.hall) { const hx = Math.round(q.sx) + 4, hy = Math.round(q.sy) - 9; x.globalAlpha = 1; x.fillStyle = '#1c1018'; x.fillRect(hx, hy, 6, 6); x.fillStyle = q.m.hue || '#f2cf72'; x.fillRect(hx + 1, hy + 1, 4, 4); MMS.halls.push({ kind: q.kind, x: Math.round(q.sx), y: Math.round(q.sy) }); }
      }
      x.globalAlpha = 1;
    };
    for (const m of list) {
      if (!flushed && (m.next || m.qnext || m.beacon)) flush();
      const kind = mkKind(m), known = mkKnown(m);
      if (!known && !PLACE_KINDS.includes(kind) && !m.next) continue;
      const [mx, mz] = wz(m), dx = (mx - px) * sc, dz = (mz - pz) * sc;
      let sx = dx * cs - dz * sn, sy = dx * sn + dz * cs; const d = Math.hypot(sx, sy);
      if (m.next) {
        // the goal: on the map, the gold star sits on its real spot under a ripple; beyond the map's reach it rides the rim in
        // the guide's bronze medallion, the guide's spear-point aimed out toward it
        const rimG = W / 2 - 26, out = d > rimG, ux = d ? sx / d : 0, uy = d ? sy / d : -1;
        if (out) { sx = ux * rimG; sy = uy * rimG; }
        sx += W / 2; sy += W / 2; MMS.goal = [sx, sy];
        if (out) {
          const tp = ART.cnv.goal, nud = Math.floor(tm * 2.5) % 2;
          if (tp) { x.save(); x.translate(Math.round(sx + ux * (6 + nud)), Math.round(sy + uy * (6 + nud))); x.rotate(Math.atan2(uy, ux)); x.drawImage(tp, 0, -Math.floor(tp.height / 2)); x.restore(); }
          const dc = ART.cnv['goal-disc']; if (dc) x.drawImage(dc, Math.round(sx - dc.width / 2), Math.round(sy - dc.height / 2));
        } else {
          const ph = (tm * 1.2) % 1, rr = 7 + Math.floor(ph * 4) * 2;
          x.globalAlpha = 1 - ph * 0.8; x.strokeStyle = '#f2cf72'; x.lineWidth = 2; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), rr, 0, Math.PI * 2); x.stroke();
          x.globalAlpha = 1; blit('gstar', sx, sy);
        }
        continue;
      }
      if (m.beacon) {
        // a hall beacon (online/jobplaces.js): its own ring in the hall's hue on its spot, or on the rim with a point aimed out at it
        const hue = m.hue || '#f2cf72', rimB = W / 2 - 14, out = d > rimB, ux = d ? sx / d : 0, uy = d ? sy / d : -1;
        if (out) { sx = ux * rimB; sy = uy * rimB; }
        sx += W / 2; sy += W / 2;
        if (out) {
          const px = -uy, py = ux;
          x.fillStyle = '#1c1018'; x.beginPath(); x.moveTo(sx + ux * 17, sy + uy * 17); x.lineTo(sx + ux * 8 + px * 6, sy + uy * 8 + py * 6); x.lineTo(sx + ux * 8 - px * 6, sy + uy * 8 - py * 6); x.closePath(); x.fill();
          x.fillStyle = hue; x.beginPath(); x.moveTo(sx + ux * 14.5, sy + uy * 14.5); x.lineTo(sx + ux * 9 + px * 3.6, sy + uy * 9 + py * 3.6); x.lineTo(sx + ux * 9 - px * 3.6, sy + uy * 9 - py * 3.6); x.closePath(); x.fill();
        } else {
          const ph = (tm * .9) % 1, rr = 10 + Math.floor(ph * 4) * 2;
          x.globalAlpha = 1 - ph * 0.85; x.strokeStyle = hue; x.lineWidth = 2; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), rr, 0, Math.PI * 2); x.stroke();
          x.globalAlpha = 1;
        }
        x.fillStyle = '#1c1018'; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 10.5, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#3d2428'; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 8.5, 0, Math.PI * 2); x.fill();
        x.strokeStyle = hue; x.lineWidth = 2.5; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 9, 0, Math.PI * 2); x.stroke();
        blit(MK_ICON[kind] || 'landmark', sx, sy);
        MMS.hov.push({ x: sx, y: sy, m, kind });
        MMS.beacons.push({ kind, x: Math.round(sx), y: Math.round(sy), rim: out });
        continue;
      }
      if (m.qnext) {
        // round 22 (Roy): the followed quest's own arrow, yellow like its '!': on its spot under a yellow ripple, or riding
        // the rim with a yellow point aimed out at it. It sits beside the story's gold star, never in its place.
        const rimQ = W / 2 - 28, out = d > rimQ, ux = d ? sx / d : 0, uy = d ? sy / d : -1;
        if (out) { sx = ux * rimQ; sy = uy * rimQ; }
        sx += W / 2; sy += W / 2;
        if (out) {
          // a dark medallion ringed in yellow, its point nudging outward toward the quest (as the story's bronze one does)
          const nud = Math.floor(tm * 2.5) % 2, b0 = 10 + nud, px = -uy, py = ux, tri = (r0, r1, w) => { x.beginPath(); x.moveTo(sx + ux * r1, sy + uy * r1); x.lineTo(sx + ux * r0 + px * w, sy + uy * r0 + py * w); x.lineTo(sx + ux * r0 - px * w, sy + uy * r0 - py * w); x.closePath(); x.fill(); };
          x.fillStyle = '#1c1018'; tri(b0 - 2, b0 + 11, 7); x.fillStyle = '#ffe14a'; tri(b0, b0 + 8, 4.2);
          x.fillStyle = '#1c1018'; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 11, 0, Math.PI * 2); x.fill();
          x.fillStyle = '#3d2428'; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 8, 0, Math.PI * 2); x.fill();
          x.strokeStyle = '#ffe14a'; x.lineWidth = 2; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), 9.5, 0, Math.PI * 2); x.stroke();
        } else {
          const ph = (tm * 1.2 + .5) % 1, rr = 6 + Math.floor(ph * 4) * 2;
          x.globalAlpha = 1 - ph * 0.8; x.strokeStyle = '#ffe14a'; x.lineWidth = 2; x.beginPath(); x.arc(Math.round(sx), Math.round(sy), rr, 0, Math.PI * 2); x.stroke();
        }
        x.globalAlpha = 1; blit(MK_ICON[kind] || 'quest', sx, sy); // its own mark: '!' the step, '?' the hand-in
        MMS.hov.push({ x: sx, y: sy, m, kind });
        continue;
      }
      if (d > rim) { if (!(m.active || m.tracked)) continue; sx *= rim / d; sy *= rim / d; }
      sx += W / 2; sy += W / 2;
      pins.push({ kind, known, sx, sy, ox: sx, oy: sy, m, r: mmRank(m, kind) });
    }
    if (!flushed) flush();
    x.globalAlpha = 1;
    const a = P.angle ?? P.yaw ?? P.facing ?? Math.PI, pl = ART.cnv['pi-player'];
    if (pl) { x.save(); x.translate(W / 2, W / 2); x.rotate(Math.PI - a + rot); x.drawImage(pl, -pl.width / 2, -pl.height / 2); x.restore(); }
    ui.setNorth(0); // (Roy 08.11: north is the way W walks, straight up the screen; the maps are turned with the view, the compass N stays up)
  };

  // ---------------- skills + potions ----------------
  // round 30 (Roy: unlimited skill places): the bar holds one button per place it is told to show (ui.setSkills' `bar`), made as needed
  const skillEls = [], skHud = [], skTouch = [{}, {}, {}, {}, {}, {}];
  const skRow = $('#skillbar .skslots', hud);
  const hookSkill = (b, i) => {
    skillEls[i] = b; skHud[i] = skHud[i] || {}; if (i === 3) b.classList.add('ult');
    b.addEventListener('click', () => ui.onSkill?.(i));
    b.addEventListener('mouseenter', () => tipShow(i)); b.addEventListener('mouseleave', tipHide);
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) tipShow(i); }); b.addEventListener('blur', tipHide);
    b.addEventListener('touchstart', () => { clearTimeout(tipHold); tipHold = setTimeout(() => tipShow(i), 450); }, { passive: true });
    for (const ev of ['touchend', 'touchcancel']) b.addEventListener(ev, () => { clearTimeout(tipHold); setTimeout(tipHide, 1400); });
  };
  let barKey = '0,1,2,4,5,3';
  // Roy 06.12, later (CAMPAIGN ONLY, bar2 given: main.js syncHud): the bar is 20 cells, 10 on the HUD's row and 10 on a second row that
  // a small arrow at the row's right end opens, directly above the HUD, in the same look (no HP / ST, no potion part: a potion is a
  // cell like any other). Open or closed is kept in the save (flags.cbarOpen). Online never passes bar2: nothing of it exists there.
  let skRow2 = null, cbArrow = null;
  const cbOpen = () => !!uiG?.flags?.cbarOpen;
  const cbPaint = () => { const o = cbOpen(); skRow.parentNode.classList.toggle('cbopen', o); cbArrow?.setAttribute('aria-expanded', String(o)); if (cbArrow) cbArrow.title = t(o ? CB_TEXT.close : CB_TEXT.open); };
  // Roy 06.12, later: the arrow shows only while the pointer is over its spot (hudopts.css). The first time all 10 cells of the HUD's
  // row hold something, a callout in the game's window style points at it once (the arrow pulsing meanwhile): closed by its button
  // or after 14 s, and kept in the save (flags.cbarHint) so it never comes again; a save already full sees it once on load
  let cbHint = null;
  function cbHintCheck(bar, slots) {
    const f = uiG?.flags; if (cbHint || !f || f.cbarHint || uiG.state !== 'play' || uiG.cutscene) return;
    if (hud.classList.contains('hidden') || hud.classList.contains('cut') || !bar.every((i) => slots[i])) return;
    f.cbarHint = 1; uiG.autosave?.();
    const sb = skRow.parentNode;
    cbHint = h(`<div class="cbhintbox" role="status"><b dir="auto">${esc(t(CB_TEXT.hintT))}</b><p dir="auto">${esc(t(CB_TEXT.hint))}</p><button type="button" class="slab" tabindex="-1">${esc(t(CB_TEXT.ok))}</button></div>`);
    const end = () => { if (!cbHint) return; cbHint.remove(); cbHint = null; sb.classList.remove('cbhint'); };
    cbHint.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); sfx('ui'); end(); });
    sb.appendChild(cbHint); sb.classList.add('cbhint'); sfx('ui');
    setTimeout(end, 14000);
  }
  function layoutBar(bar, bar2) {
    const k = bar.join(',') + (bar2 ? '|' + bar2.join(',') : ''); if (k === barKey) return; barKey = k;
    const all = bar2 ? [...bar, ...bar2] : bar;
    if (tipI >= 0 && !all.includes(tipI)) tipHide();
    if (bar2 && !skRow2) {
      skRow2 = h('<div class="skslots sk2" role="group"></div>'); skRow.parentNode.appendChild(skRow2); skRow.parentNode.classList.add('cells');
      cbArrow = h('<button type="button" class="cbarrow" tabindex="-1" aria-expanded="false"><span aria-hidden="true"></span></button>');
      cbArrow.addEventListener('click', (e) => { e.stopPropagation(); const f = uiG?.flags; if (!f) return; f.cbarOpen = !f.cbarOpen; cbPaint(); cbArrow.blur(); sfx('ui'); uiG.autosave?.(); });
      skRow.parentNode.appendChild(cbArrow);
    }
    for (const row of skRow2 ? [skRow, skRow2] : [skRow]) for (const el of [...row.children]) if (!all.includes(+el.dataset.i)) { el.remove(); skillEls[+el.dataset.i] = null; skHud[+el.dataset.i] = {}; }
    for (const i of bar) { if (!skillEls[i]) hookSkill(h(skillSlot(i, '')), i); skRow.appendChild(skillEls[i]); } // (appendChild moves it into the bar's order)
    if (bar2) for (const i of bar2) { if (!skillEls[i]) hookSkill(h(skillSlot(i, '')), i); skRow2.appendChild(skillEls[i]); }
    if (bar2) cbPaint();
    const n = bar.length; skRow.parentNode.classList.toggle('many', n > 8); skRow.parentNode.classList.toggle('lots', n > 13);
  }
  $$('.slot.potion', hud).forEach((b) => b.addEventListener('click', () => ui.onPotion?.(+b.dataset.p)));
  function applySkill(el, prev, s, touch) {
    const id = s ? s.id ?? s.name ?? '?' : null;
    if (prev.id !== id || prev.icon !== s?.icon) {
      prev.id = id; prev.icon = s?.icon; prev.cd = -1; prev.noMana = null; prev.mana = undefined; prev.wrong = null;
      el.classList.toggle('empty', !s);
      setIconVar(el, s?.icon, '--icon', () => prev.id === id);
      if (s?.iconVar) el.style.setProperty('--icon', s.iconVar); // (Roy 06.12, campaign: an action on a cell shows the action's own picture)
      if (!touch && (s?.thing || prev.thing)) { prev.thing = !!s?.thing; el.classList.toggle('thing', prev.thing); if (s?.thing && !$('.cnt', el)) el.appendChild(h('<span class="cnt" style="display:none"></span>')); }
      if (!touch && el.parentNode?.parentNode?.classList.contains('cells')) el.classList.toggle('ult', !!s?.ult); // (the campaign's cells: the ultimate's look follows what sits there)
      el.setAttribute('aria-label', s ? `${s.key ? s.key + ': ' : ''}${label(s.name)}${s.mana ? ` (${s.mana} ${t(UI.mana)})` : ''}` : t(UI.emptySlot));
      el.removeAttribute('title');
      if (touch && !$('.cd', el)) el.appendChild(h('<span class="cd"></span>'));
    }
    if (!s) return;
    const cd = clamp(+s.cd || 0, 0, 1);
    if (Math.abs(cd - prev.cd) > 0.002 || (cd === 0) !== (prev.cd === 0)) {
      if (prev.cd > 0 && cd === 0) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      prev.cd = cd; el.style.setProperty('--cd', cd.toFixed(3)); el.classList.toggle('cooling', cd > 0);
    }
    const noMana = s.noMana ?? (s.ready === false && cd <= 0);
    if (noMana !== prev.noMana) { prev.noMana = noMana; el.classList.toggle('nomana', !!noMana); }
    if (!!s.recast !== !!prev.recast) { prev.recast = !!s.recast; el.classList.toggle('recast', prev.recast); } // round 31: a double cast's second cast waits
    if (s.mana !== prev.mana) {
      prev.mana = s.mana;
      if (touch) { if (s.mana) el.dataset.mana = s.mana; else delete el.dataset.mana; } else $('.mana', el).textContent = s.mana || '';
    }
    if (s.color !== prev.color) { prev.color = s.color; el.style.setProperty('--sk', s.color || '#d29a3a'); }
    const wrong = !!(s.wrongWeapon ?? !needsOk(s.needs, ui.weaponStyle));
    if (wrong !== prev.wrong || s.needs !== prev.needs) {
      prev.wrong = wrong; prev.needs = s.needs; el.classList.toggle('wrong', wrong);
      if (s.needs) el.dataset.needs = s.needs; else delete el.dataset.needs;
    }
    if (!touch && s.thing && prev.count !== s.count) { prev.count = s.count; const c = $('.cnt', el); if (c) { c.textContent = s.count ?? ''; c.style.display = s.count == null ? 'none' : ''; } } // (how many of the item / draught she carries)
    if (!touch && prev.key !== s.key) { prev.key = s.key; $('.key', el).textContent = s.key || '—'; el.classList.toggle('nokey', !s.key); } // the key as bound (keys.js); none: '—'
  }
  let lastSlots = [];
  // ---- round 28 (Roy): a hover tooltip on the six skill slots (replaces the native title)
  const skTip = h('<div id="sktip" role="tooltip" aria-hidden="true"></div>'); root.appendChild(skTip);
  let tipI = -1, tipHtml = '', tipHold = null;
  const tipBlocked = () => hud.classList.contains('hidden') || hud.classList.contains('cut') || !!root.querySelector('.overlay:not(.hidden), #dialog:not(.hidden), #narr:not(.hidden)');
  function tipHide() { tipI = -1; tipHtml = ''; skTip.classList.remove('on'); skTip.setAttribute('aria-hidden', 'true'); }
  function tipRender() {
    if (tipI < 0) return;
    const el = skillEls[tipI], s = lastSlots[tipI];
    if (!el || tipBlocked()) { tipHide(); return; }
    const k = (s ? s.key : actionKey('skill' + tipI, true)) || '—';
    let html;
    if (!s) html = `<div class="tt-h"><b>${esc(t(UI.emptySlot))}</b><kbd>${esc(k)}</kbd></div><p>${esc(fmt(t(UI.skTipEmpty), { k: actionKey('skills', true) || 'K' }))}</p>`;
    else if (s.thing) html = `<div class="tt-h"><b style="color:${esc(s.color || '#f2cf72')}">${esc(label(s.name))}</b><kbd>${esc(k)}</kbd></div>` + (s.desc ? `<p>${esc(label(s.desc))}</p>` : '') + (s.count != null ? `<div class="tt-n"><span>×${esc(s.count)}</span></div>` : ''); // (Roy 06.12, campaign: an item / action on a cell)
    else {
      const wrong = !!(s.wrongWeapon ?? !needsOk(s.needs, ui.weaponStyle)), n = Array.isArray(s.needs) ? s.needs[0] : s.needs;
      const cdLeft = (s.cd || 0) * (s.cdRing ?? s.cdTotal ?? 0), state = s.lockLvl ? ['bad', reqWord(s.lockLvl) ? t(reqWord(s.lockLvl)) : fmt(t(UI.skTipLockLvl), { n: s.lockLvl })] : wrong ? ['bad', t(UI.wrongWeapon)] : cdLeft > 0 ? ['cool', fmt(t(UI.skTipCool), { n: cdLeft.toFixed(1) })] : s.noMana ? ['bad', t(UI.noMana)] : ['ok', t(UI.skTipReady)];
      html = `<div class="tt-h"><b style="color:${esc(s.color || '#f2cf72')}">${esc(label(s.name))}</b><kbd>${esc(k)}</kbd></div>`
        + (ui.skillProfTag && s.id ? `<div class="tt-prof">${esc(ui.skillProfTag(s.id))}</div>` : '') // (BETA ONLINE, Roy r36: the skill's profession)
        + `<div class="tt-t${n && wrong ? ' bad' : ''}">${esc(s.ult ? t(UI.skTipUlt) : n ? fmt(t(UI.needs), { x: t(UI.needsKind[n]) || n }) : t(UI.skTipAny))}</div>`
        + (s.desc ? `<p>${esc(label(s.desc))}</p>` : '')
        + `<div class="tt-n">${s.mana ? `<span class="m">${esc(s.mana)} ${esc(t(UI.mana))}</span>` : ""}${s.cdTotal > 0 ? `<span>${esc(t(UI.cooldown))} ${esc(+(+s.cdTotal).toFixed(1))}${esc(t(UI.sec))}</span>` : ''}${s.power && !s.ult ? `<span>${esc(t({ he: 'עוצמה', en: 'Power' }))} ×${esc(s.power.toFixed(1))}</span>` : ''}</div>`
        + `<div class="tt-s ${state[0]}">${esc(state[1])}</div>`;
    }
    skTip.style.setProperty('--sk', s?.color || '#d29a3a');
    if (html !== tipHtml) { tipHtml = html; skTip.innerHTML = html; } // (laid out as in English in every language; Hebrew reads RTL in its own lines, style.css)
    skTip.classList.add('on'); skTip.setAttribute('aria-hidden', 'false');
    const r = el.getBoundingClientRect(), w = skTip.offsetWidth, hh = skTip.offsetHeight;
    const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    let y = r.top - hh - 12; if (y < 8) y = r.bottom + 12;
    skTip.style.left = x + 'px'; skTip.style.top = y + 'px';
  }
  function tipShow(i) { tipI = i; tipHtml = ''; tipRender(); }
  $$('.slot.skill', skRow).forEach((b) => hookSkill(b, +b.dataset.i)); // the first six, drawn with the HUD
  addEventListener('keydown', (e) => { if (tipI >= 0 && e.key === 'Escape') tipHide(); });
  // style: the equipped weapon's style ('blade' | 'spear' | 'twohand' | 'polearm' | 'dual') or an array of tags
  ui.weaponStyle = null;
  ui.setWeaponStyle = (style) => { ui.weaponStyle = style ?? null; ui.setSkills(lastSlots); };
  // slots: by place (null: empty); bar: the places the desktop bar shows, in order (main.js barSlots; none given: the first six)
  // round 33 (spec §19): a skill's icon follows the weapon in hand (skilltree.js skillIconFor; null: its own icon fits)
  let barCatKey = null, barCat = 'sword1';
  const adaptIcons = (slots) => {
    const H = uiG?.hero; if (!H) return slots;
    const k = H.weapon + '|' + (H.W?.style || '');
    if (k !== barCatKey) { barCatKey = k; barCat = weaponCat(H, CAT.itemInfo); }
    return slots.map((s) => { if (!s?.id) return s; const u = skillIconFor(s.id, barCat); return u ? { ...s, icon: u } : s; });
  };
  ui.setSkills = (slots = [], bar, bar2) => {
    slots = adaptIcons(slots);
    lastSlots = slots;
    if (bar) layoutBar(bar, bar2);
    if (bar2 && skRow2 && skRow.parentNode.classList.contains('cbopen') !== cbOpen()) cbPaint(); // (a save loaded with the upper row open)
    if (bar2 && skRow2) cbHintCheck(bar, slots);
    if (tipI >= 0) tipRender();
    for (let i = 0; i < skillEls.length; i++) {
      const s = slots[i] || null;
      if (skillEls[i]) { applySkill(skillEls[i], skHud[i], s, false); if (!s) { skHud[i].key = null; const kb = $('.key', skillEls[i]), kt = actionKey('skill' + i, true) || '—'; if (kb.textContent !== kt) kb.textContent = kt; if (skillEls[i].classList.contains('nokey')) skillEls[i].classList.remove('nokey'); } } // (perf164: written only when it changes)
    }
    for (let i = 0; i < 4; i++) { // the touch arc: places 0 1 2 and the ultimate
      const tb = root.querySelector(`#touch .tb.s${i + 1}`);
      if (tb) { if (skTouch[i].el !== tb) skTouch[i] = { el: tb }; applySkill(tb, skTouch[i], slots[i] || null, true); if (i === 3 && tb.classList.contains('hidden') !== !slots[3]) tb.classList.toggle('hidden', !slots[3]); } // ulthide (Roy 19.11): no ULT button on the arc until she has an ultimate
    }
  };
  const potEls = $$('.slot.potion', hud);
  const potCount = [null, null];
  const potId = [null, null];
  // hp / mp: how many of the draught the key will drink; hpId / mpId: which one it is (its own icon, name in the label)
  ui.setPotions = ({ hp, mp, hpId, mpId } = {}) => {
    [[hp, hpId], [mp, mpId]].forEach(([n, pid], i) => {
      if (n == null) return; n = Math.max(0, n | 0);
      const el = potEls[i];
      if (pid !== undefined && (pid || null) !== potId[i]) {
        potId[i] = pid || null;
        const v = pid ? `var(--pi-${potionIcon(pid)})` : '';
        for (const e of [el, root.querySelector(i ? '#touch .tb.p2' : '#touch .tb.p1')]) if (e) { if (v) e.style.setProperty('--pot-ic', v); else e.style.removeProperty('--pot-ic'); }
        const base = t(i ? UI.potionMp : UI.potionHp); el.setAttribute('aria-label', pid && ITEMS[pid] ? `${base}: ${t(ITEMS[pid].name)}` : base); el.title = pid && ITEMS[pid] ? t(ITEMS[pid].name) : '';
      }
      if (potCount[i] !== n) {
        const more = potCount[i] != null && n > potCount[i];
        potCount[i] = n; $('.cnt', el).textContent = n; el.classList.toggle('empty', n === 0);
        if (more) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      }
      if (i === 0) { const tb = root.querySelector('#touch .tb.p1'); if (tb) { tb.dataset.count = n; tb.classList.toggle('empty', n === 0); } }
      if (i === 1) { const tb = root.querySelector('#touch .tb.p2'); if (tb) { tb.dataset.count = n; tb.classList.toggle('empty', n === 0); } }
    });
  };

  // ---------------- the bar's quick slots + drag and drop (Roy 09.11, quickbar.js) ----------------
  // quick slots: an item (a draught, the EXP potion, a scroll) or a default action (roll, sprint, guard ...) put on the bar. They sit after the
  // two potion keys and exist only once something is put there; while something is dragged a "+" slot shows to add one.
  // hudpotions (Roy 19.11, "don't split the potions by kind: every potion together, apart from the skills"): a quick slot holding a
  // potion (any draught, the EXP potion) joins the HP / MP potion keys, in place order; the rest (scrolls, maps, actions) keep the
  // quick group behind its divider. The dock's --qp counts the potions that moved (hudopts.css keeps the plate's size with it).
  const qRow = $('.qslots', hud), qNew = $('.qnew', qRow), qEls = [], qDock = qRow.closest('.dock');
  const qPotion = (q) => q.k === 'i' && ITEMS[q.id]?.kind === 'potion';
  let qKey = '';
  const qLabel = (q) => `${q.key ? q.key + ': ' : ''}${label(q.name)}${q.count != null ? ` ×${q.count}` : ''}`;
  ui.setQuick = (list = []) => {
    const k = JSON.stringify(list.map((q) => [q.i, q.k, q.id, q.key, q.count, typeof q.icon === "string" ? q.icon.length : q.icon ? 1 : 0, LANGV()]));
    if (k === qKey) return; qKey = k;
    const want = new Set(list.map((q) => q.i));
    for (let i = 0; i < qEls.length; i++) if (qEls[i] && !want.has(i)) { qEls[i].remove(); qEls[i] = null; }
    for (const q of list) {
      let el = qEls[q.i];
      if (!el) {
        el = h(`<button type="button" class="slot quick" data-bz="Q" data-bi="${q.i}" tabindex="-1"><span class="ic"></span><kbd class="key"></kbd><span class="cnt"></span><span class="qa"></span></button>`);
        el.addEventListener('click', () => ui.onQuick?.(q.i));
        qEls[q.i] = el;
      }
      if (qPotion(q)) qRow.before(el); else qRow.insertBefore(el, qNew); // (in place order)
      el.dataset.k = q.k; el.dataset.id = q.id; el.classList.toggle('act', q.k === 'a');
      setIconVar(el, q.k === 'i' ? q.icon : null, '--icon');
      if (q.k === 'a') { el.style.setProperty('--icon', q.pi ? `var(--pi-${q.pi})` : 'none'); $('.qa', el).textContent = q.pi ? '' : t(q.short || ''); }
      else $('.qa', el).textContent = '';
      $('.key', el).textContent = q.key ? keyLabel(q.key, true) : '—'; el.classList.toggle('nokey', !q.key);
      const cnt = $('.cnt', el); cnt.textContent = q.count ?? ''; cnt.hidden = q.count == null;
      el.classList.toggle('empty', q.k === 'i' && !q.count);
      el.setAttribute('aria-label', qLabel(q)); el.title = qLabel(q);
    }
    const np = list.filter(qPotion).length;
    qRow.classList.toggle('has', list.length > np); qDock?.style.setProperty('--qp', np);
  };
  // the bar's drop targets and sources: every element with data-bz (the HUD's slots, the skills window's loadout row, the keyboard window's
  // mini bar) is a slot of the zone it names
  const barApi = () => ui.barApi;
  DND.target('[data-bz]', {
    accept: (p, el) => barApi()?.accept(p, el.dataset.bz, +el.dataset.bi || 0) ?? false,
    drop: (p, el) => { const r = barApi()?.drop(p, el.dataset.bz, +el.dataset.bi || 0); if (r && !r.ok && r.why) DND.refuse(el, r.why); else if (r?.ok && !r.noop) { sfx('equip'); ui.onBarDrop?.(r); } },
  });
  const slotPayload = (zone) => (el) => {
    const i = +el.dataset.bi || 0;
    if (zone === 'S') { if (el.classList.contains('empty') || !lastSlots[i]) return null; return { kind: 'slot', zone, i, id: lastSlots[i].id, label: label(lastSlots[i].name), color: lastSlots[i].color }; }
    if (zone === 'P') { if (el.classList.contains('empty')) return null; return { kind: 'slot', zone, i }; }
    if (zone === 'Q') return { kind: 'slot', zone, i, id: el.dataset.id, label: el.title };
    return null;
  };
  DND.source('#skillbar .slot.skill[data-bz]', { payload: slotPayload('S'), off: (p) => barApi()?.off(p) && sfx('ui') });
  DND.source('#skillbar .slot.potion[data-bz]', { payload: slotPayload('P'), off: (p) => barApi()?.off(p) && sfx('ui') });
  DND.source('#skillbar .slot.quick[data-bz="Q"]', { payload: slotPayload('Q'), off: (p) => barApi()?.off(p) && sfx('ui') });
  // the skills window: every learnt skill (the tree, the job tree, the list, the loadout row) drags; the loadout row's places are slots
  DND.source('#skillwin .snode[data-id], #skillwin .ls[data-id]', {
    payload: (el) => {
      if (el.classList.contains('ls')) { return { kind: 'slot', zone: 'S', i: +el.dataset.bi, id: el.dataset.id, label: el.dataset.id }; }
      return { kind: 'skill', id: el.dataset.id, label: el.dataset.id }; // (an unlearnt one drags too: the bar says "Learn the skill first")
    },
    off: (p) => { if (p.kind === 'slot') barApi()?.off(p); },
  });
  // the satchel's cards (ui.js dndDown, which keeps its own toss / equip drags) hand their items to the same targets
  ui.dndPayload = (e) => (e.kind === 'item' ? { kind: 'item', id: e.id, label: label(e.name) } : { kind: 'equip', id: e.id || e.o?.id, label: label(e.name) });
  // the keyboard / pad way: lift a thing, then press a slot (a click on a slot, a key of the keyboard window)
  ui.liftForBar = (p) => DND.pick(p);

  // ---------------- float texts ----------------
  // o.up (round 31, Roy): a skill's damage in ticks rises straight up (no sideways drift), each next number a little higher (o.lift px)
  // Roy 07.11 (skilllines.js, main.js hitLines): o.col {k, i, n, t}: line i of n of one blow on foe t. A blow's lines stack in one
  // column over the foe, each a step above the last (overlapping 10-15% of its height: Roy 19.11), crits styled as crits;
  // the column rises and fades as one, as a number does. Another blow on the same foe while one is still up starts its own
  // column a little beside it (COL_DX), so two never merge.
  const cols = new Map(), COL_DX = [0, 76, -76, 152, -152].map((d) => Math.round(d * FLOAT_TEXT_K)); let colFrame = 0; // (76 px: a five-digit number's width, so two columns never read as one; colFrame: frames drawn, ui.update)
  const column = (x, y, c) => {
    const n = Math.max(1, c.n | 0), gap = (c.gap ?? lineGap(n)) * 1000, i = Math.max(0, c.i | 0); // (c.gap: a damage-over-time's ticks, skillcore.js)
    let C = cols.get(c.k);
    if (!C || !C.el.isConnected) {
      for (const [k, v] of cols) if (!v.el.isConnected) cols.delete(k);
      let j = 0; for (const v of cols.values()) if (v.t === c.t) j++;
      const el = document.createElement('div'), st = document.createElement('div');
      el.className = 'ftcol'; st.className = 'ftstack'; el.appendChild(st);
      el.style.left = (x + COL_DX[j % COL_DX.length]) + 'px'; el.style.top = (y - (j ? 10 : 0)) + 'px';
      st.style.animationDuration = (1100 + (n - 1) * gap) + 'ms'; // (the rise: the whole column, from its first line)
      el.addEventListener('animationend', (ev) => { if (ev.target === el) el.remove(); });
      floats.appendChild(el);
      C = { el, st, t: c.t, timer: 0 }; cols.set(c.k, C);
    }
    // the fade: held while lines are still to come, then a number's life from the last one, so even at a slow frame rate the
    // column never fades before its last line is in. dmgstick (Roy 19.11: "the DMG often stays after the monster dies"): a blow
    // whose last lines never come (its foe felled: Enemy.die -> ui.colEnd, or a line that did not land) used to hang there unfaded
    // for 4 s and then blink out; now it fades out as a number does, at once when its foe dies, else once the lines still owed
    // are overdue (their gaps + 0.7 s, and 30 frames: the lines come on the game's clock, which a slow page stretches)
    const el = C.el, last = i >= n - 1, f0 = colFrame;
    el.style.animationName = 'none'; clearTimeout(C.timer);
    if (last) { colFade(C); return C.st; }
    const drop = () => { if (colFrame - f0 >= 30) colFade(C); else C.timer = setTimeout(drop, 250); };
    C.timer = setTimeout(drop, (n - 1 - i) * gap + 700);
    return C.st;
  };
  // a column's end: the fade a number has (style.css .ftcol ftfade 1.1 s, then animationend removes it), and a timer behind it
  const colFade = (C) => {
    const el = C.el; clearTimeout(C.timer);
    el.style.animationName = 'none'; void el.offsetWidth; el.style.animationName = ''; el.style.animationDuration = '1100ms';
    C.timer = setTimeout(() => el.remove(), 2600);
  };
  // dmgstick: a foe's columns end when it dies (entities.js Enemy.die): the lines it still owed will not come
  ui.colEnd = (t) => { for (const C of cols.values()) if (C.t === t && C.el.isConnected) colFade(C); };
  floats.style.setProperty('--ftk', String(FLOAT_TEXT_K)); // (style.css: every combat number's size and the column's lift)
  ui.floatText = (x, y, text, kind = 'dmg', o) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    while (floats.childElementCount > 46) floats.firstChild.remove();
    let s = typeof text === 'object' && text ? t(text) : text;
    // round 30 (levels to 300): a big number reads short (312k, 3.3M)
    const big = typeof s === 'number' && kind !== 'lvl' && Math.abs(s) >= 1e5;
    if (big) s = Math.abs(s) >= 1e6 ? (s / 1e6).toFixed(Math.abs(s) < 1e7 ? 2 : 1).replace(/\.?0+$/, '') + 'M' : Math.round(s / 1e3) + 'k';
    if (typeof s === 'number' || big) s = kind === 'exp' ? `+${s} EXP` : kind === 'heal' ? `+${s}` : kind === 'lvl' ? `${t(UI.lv)} ${s}` : `${s}`;
    if ((s == null || s === '') && kind === 'miss') s = t(UI.miss);
    const el = document.createElement('span');
    el.className = 'ft ' + kind;
    // dmgfont (Roy 19.11, js/dmgfont.js): her blows' numbers orange, crits red, a blow at the top of its roll (o.max) purple;
    // a monster's blow on her blue, a heal green ('+' and digits); her blow that misses a monster far above her: the orange
    // MISS word (o.word). An EXP gain "+123 EXP": the soft white row (expfont). Everything else (levels, words, "312k") stays text as before
    const gc = kind === 'dmg' || kind === 'crit' ? (o?.max ? 'p' : kind === 'crit' ? 'r' : 'o') : kind === 'hurt' || kind === 'hurt crit' ? 'b' : kind === 'heal' ? 'g' : null;
    if (gc && typeof s === 'string' && glyphFits(s, gc)) glyphNumber(el, s, gc);
    else if (o?.word === 'BEHIND') glyphBehind(el); // behindfont (Roy 19.11, js/dmgfont.js): a blow from behind: the yellow BEHIND word
    else if (kind === 'miss' && o?.word) glyphWord(el, o.word, o.c || 'o'); // (pq1melody: o.c 'n', the red NOPE of a wrong song)
    else if (kind === 'exp' && fitsExp(s)) glyphExp(el, s); // expfont (Roy 19.11, js/dmgfont.js): an EXP gain in the DMG font, smaller, soft white
    else {
      el.textContent = s;
      // round 33 (Roy): a critical blow no longer says so over its number: its colour is enough
      if (kind === 'dmg' && o?.tone) el.classList.add('t' + o.tone); // round 33 (Roy): a darker yellow for a blow above what it should be (entities.js dmgTone)
    }
    if (o?.col) { el.classList.add('ln'); el.style.order = String(o.col.i | 0); column(x, y, o.col).appendChild(el); return; } // (a line: into its column, which owns the rise and the fade)
    el.style.left = x + 'px'; el.style.top = y + 'px';
    if (o?.up) { el.classList.add('up'); el.style.setProperty('--dx', '0px'); if (o.lift) el.style.top = (y - o.lift) + 'px'; }
    else el.style.setProperty('--dx', ((Math.random() - 0.5) * 34).toFixed(1) + 'px');
    el.addEventListener('animationend', () => el.remove());
    floats.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  };

  // ---------------- level up / item get / discovery ----------------
  ui.levelUp = (level, sub) => {
    play('levelup');
    ui.levelUpFx?.(level); // Roy 19.11: the official level-up animation (levelupfx.js) with its "LEVEL UP" over her head, in place of this banner's "LVL UP!" title and its rays
    $$('.levelup', banner).forEach((e) => e.remove());
    const el = h(`<div class="levelup" role="status">
      <div class="lu-medal"><span>${tx(UI.lv)}</span><b>${esc(level)}</b></div>
      <div class="lu-sub">${tx(sub ?? UI.levelUpSub)}</div></div>`);
    banner.appendChild(el);
    say(`${t(UI.levelUp)} ${t(UI.level)} ${level}`);
    setTimeout(() => el.remove(), 3600);
  };
  // sub / ms (Roy 06.12, the campaign's Divine Paths rewards, divine/runtime.js): an own small line in place of "Received · grade", and
  // how long it stays; both optional (no caller passes them online, so the drops there are as they were)
  ui.itemGet = ({ name, icon, rarity = 'common', count = 1, id, sub, ms = 3400 } = {}) => {
    const r = rar(rarity);
    play('item');
    const el = h(`<div class="itemget r-${r}">
      <span class="slotic"><span class="tic" ${iconAttr(icon, id)}></span></span>
      <span class="txt"><small>${sub ? tx(sub) : `${tx(UI.received)}${r !== 'common' ? ` · <em>${tx(gradeTxt(r))}</em>` : ''}`}</small><b>${tx(name)}</b></span>
      ${count > 1 ? `<span class="x">×${esc(count)}</span>` : ''}</div>`);
    if (!icon && !iconCache.has(id)) $('.tic', el).style.backgroundImage = 'var(--pi-star)';
    feed.prepend(el);
    while (feed.childElementCount > 4) feed.lastChild.remove();
    say(`${sub ? t(sub) : t(UI.received)}: ${t(name)}${count > 1 ? ' ×' + count : ''}`);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ms);
  };
  let discQ = Promise.resolve();
  ui.discover = (title, subtitle) => {
    discQ = discQ.then(async () => {
      play('discover');
      const el = h(`<div class="discover" role="status">
        <div class="ds-sub">${tx(subtitle ?? UI.discovered)}</div>
        <div class="ds-rule" aria-hidden="true"></div>
        <div class="ds-title">${tx(title)}</div>
        <div class="ds-rule" aria-hidden="true"></div></div>`);
      banner.appendChild(el); say(t(title));
      await sleep(4300); el.remove();
    });
    return discQ;
  };

  // ---------------- dialogue ----------------
  let typing = null;
  const nameEl = $('.name', dialog), nameRb = $('.rb', nameEl);
  function setSpeaker(who) {
    const info = NAMES[who] || { n: who, c: '#e7ddc4' };
    nameRb.textContent = t(info.n);
    dialog.style.setProperty('--spk', info.c);
    nameEl.classList.toggle('dark', lum(info.c) < 0.5);
    nameEl.classList.toggle('hidden', who === 'none' || !info.n);
    ui.speaker = who; ui.speakerColor = info.c;
  }
  ui.say = (who, line) => new Promise((resolve) => {
    setSpeaker(who); ui.talking = true;
    const txt = $('.text', dialog); const full = t(line); txt.textContent = '';
    $('.choices', dialog).innerHTML = ''; dialog.classList.remove('choice');
    dialog.classList.remove('hidden'); catcher.classList.remove('hidden');
    $('.more', dialog).innerHTML = `<span>${input.padUsed && !input.touch ? esc(padContinue()) : tx(input.touch ? UI.contTouch : UI.contDesk)}</span><span class="arrow">▶</span>`; // (▶ at the right in every language: the layout is English's, Roy 31.10)
    let i = 0; let done = false;
    const step = () => {
      if (i < full.length) {
        i += 1; txt.textContent = full.slice(0, i);
        if (i % 3 === 0 && full[i - 1] !== ' ') audio.sfxPlay('text');
        typing = setTimeout(step, 22);
      } else { done = true; ui.talking = false; dialog.classList.add('done'); }
    };
    dialog.classList.remove('done');
    step();
    const adv = () => {
      if (!done) { clearTimeout(typing); txt.textContent = full; done = true; ui.talking = false; dialog.classList.add('done'); return; }
      ui.speaker = null; ui.talking = false;
      dialog.removeEventListener('click', adv); catcher.removeEventListener('click', adv); ui._adv = null; dialog.classList.add('hidden'); catcher.classList.add('hidden'); resolve();
    };
    dialog.addEventListener('click', adv); catcher.addEventListener('click', adv);
    ui._adv = adv;
  });
  ui.choose = (who, line, options) => new Promise((resolve) => {
    setSpeaker(who); ui.talking = false;
    $('.text', dialog).textContent = t(line);
    const box = $('.choices', dialog); box.innerHTML = '';
    dialog.classList.add('choice', 'done'); dialog.classList.remove('hidden');
    options.forEach((o, idx) => {
      const b = document.createElement('button'); b.type = 'button';
      b.innerHTML = `<i class="bullet" aria-hidden="true"></i><span>${tx(o)}</span>`;
      b.addEventListener('click', (e) => { e.stopPropagation(); audio.sfxPlay('ui'); ui.speaker = null; dialog.classList.add('hidden'); dialog.classList.remove('choice'); ui._adv = null; resolve(idx); });
      box.appendChild(b);
    });
    ui._adv = null;
    setTimeout(() => box.querySelector('button')?.focus(), 30);
  });
  // arrow keys move between choice buttons
  $('.choices', dialog).addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const bs = $$('button', e.currentTarget), i = bs.indexOf(document.activeElement);
    const n = bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]; n?.focus(); e.preventDefault();
  });

  // ---------------- narration ----------------
  ui.narrate = async (lines, opts = {}) => {
    narr.classList.remove('hidden'); narr.style.background = opts.clear ? 'rgba(5,7,16,.35)' : '';
    narr.classList.toggle('clear', !!opts.clear);
    $('.skip', narr).textContent = t(UI.skip);
    const p = $('p', narr);
    for (const [i, line] of lines.entries()) {
      const big = typeof line === 'object' && line.big;
      p.className = big ? 'big' : ''; p.textContent = t(big ? line.text : line);
      narr.classList.toggle('isbig', !!big);
      void p.offsetWidth; p.classList.add('in');
      opts.onLine?.(i); // the story can set something going under a given caption (the prologue's glide down to the yard)
      await new Promise((res) => {
        let ready = false; setTimeout(() => (ready = true), 450);
        const go = () => { if (!ready) return; narr.removeEventListener('click', go); ui._adv = null; res(); };
        narr.addEventListener('click', go); ui._adv = go;
      });
      audio.sfxPlay('ui');
      p.classList.remove('in'); await sleep(350);
    }
    narr.classList.add('hidden');
  };

  ui.card = (act, title) => new Promise((res) => {
    $('.act', card).textContent = t(act); $('.ttl', card).textContent = t(title);
    card.classList.remove('hidden', 'show'); void card.offsetWidth; card.classList.add('show');
    setTimeout(() => { card.classList.add('hidden'); card.classList.remove('show'); res(); }, 3600);
  });

  let toastT = null;
  // ---------------- two kinds of message (round 23, Roy: "general notes, like the combo, under the icons by the map") ----------------
  // The centre parchment (#toast) is for what happens in the world and the story: a scene's words, someone calling out, the
  // wandering trader riding up (Roy likes that one where it is), an ambush, a boss's warning. Everything else is a general
  // note about the game itself (how to fight, quest accepted / updated, can wield, need level, speed on, a cave marked...)
  // and goes to a small column of notes under the map / satchel / pause buttons, out of the play area.
  // ui.toast(html, ms, where): `where` 'centre' or 'note' decides; without it: a line someone says ("<b>Name:</b> ...")
  // is centre, and so is anything from the story and world-event modules below; the rest is a note.
  const CENTRE_SRC = new Set(['story', 'isle', 'encounters', 'flow', 'boss']);
  const SPEAKER = /^\s*<b>[^<]{1,40}:<\/b>/;
  // the module that asked (the first one on the stack that isn't this file or main.js's g.S.toast relay; main.js itself
  // only sends notes): cheap, once a message, and every browser's stack names the script's URL
  const callerSrc = () => { const st = new Error().stack || ''; for (const m of st.matchAll(/\/js\/([\w-]+)\.js/g)) if (m[1] !== 'ui' && m[1] !== 'main') return m[1]; return 'main'; };
  ui.toastWhere = (html, where) => (where === 'centre' || where === 'note' ? where : SPEAKER.test(html) ? 'centre' : CENTRE_SRC.has(callerSrc()) ? 'centre' : 'note');
  ui.toast = (html, ms = 4200, where) => {
    if (!html) return;
    if (ui.toastWhere(String(html), where) === 'note') { ui.note(html, ms); return; }
    toast.innerHTML = html; toast.classList.remove('hidden');
    clearTimeout(toastT); if (ms) toastT = setTimeout(() => toast.classList.add('hidden'), ms);
  };
  ui.hideToast = () => toast.classList.add('hidden');
  // the notes column: newest at the foot, three at most (the oldest steps aside), the same note again only restarts its
  // clock. It never takes clicks, so it can't get in the way of the buttons above it.
  const notes = h(`<div id="notes" aria-live="polite"></div>`);
  root.append(notes);
  const dropNote = (el) => { if (!el || el._out) return; el._out = true; clearTimeout(el._t); el.classList.add('out'); setTimeout(() => el.remove(), 320); };
  ui.note = (html, ms = 4200) => {
    if (!html) return;
    html = String(html);
    let el = [...notes.querySelectorAll('.note')].find((e) => e._html === html && !e._out);
    if (!el) {
      el = h(`<div class="note"><i class="nd" aria-hidden="true"></i><p></p></div>`); el._html = html; $('p', el).innerHTML = html;
      notes.append(el);
      const live = [...notes.querySelectorAll('.note')].filter((e) => !e._out);
      while (live.length > 3) dropNote(live.shift());
    } else { el.classList.remove('pop'); void el.offsetWidth; }
    el.classList.add('pop');
    clearTimeout(el._t); el._t = setTimeout(() => dropNote(el), Math.max(2600, ms || 6000));
    return el;
  };
  ui.hideNotes = () => { for (const e of notes.querySelectorAll('.note')) dropNote(e); };

  // ---------------- first-time explanations (round 22, Roy) ----------------
  // ui.tip(key, L(he, en)): the shortest hint of what something is, the first time it opens; once per key, ever (kept in
  // the save, so it follows her to another device), never while Settings > Explanations is off. One at a time: later
  // ones wait their turn. Returns true when the hint will show.
  const tipEl = h(`<div id="tip" class="frame hidden" role="status" aria-live="polite"><i class="tq" aria-hidden="true"></i><p></p>
    <div class="tb"><button type="button" class="tgot"></button><button type="button" class="tno"></button></div></div>`);
  notes.prepend(tipEl); // round 23: the explanations are general notes too: at the head of the notes column (over a menu: at its foot, style.css)
  let TIPS = null, tipCur = null, tipT = null;
  const tipQ = [];
  const tipState = () => { if (!TIPS) { const sv = localLoad(); TIPS = { off: !!sv.tips?.off, seen: new Set(sv.tips?.seen || []) }; } return TIPS; };
  const tipSave = () => { const S = tipState(); save({ tips: { off: S.off, seen: [...S.seen] } }); };
  const hideTip = () => { clearTimeout(tipT); tipEl.classList.add('hidden'); tipCur = null; };
  function nextTip() {
    hideTip();
    const S = tipState(), n = tipQ.shift(); if (!n || S.off) { tipQ.length = 0; return; }
    tipCur = n; S.seen.add(n.key); tipSave();
    $('p', tipEl).innerHTML = t(n.text);
    $('.tgot', tipEl).textContent = t(UI.tipGot); $('.tno', tipEl).textContent = t(UI.tipNoMore);
    tipEl.classList.remove('hidden'); tipEl.classList.remove('pop'); void tipEl.offsetWidth; tipEl.classList.add('pop');
    say(`${t(UI.tipHint)}: ${$('p', tipEl).textContent}`);
    tipT = setTimeout(nextTip, clamp($('p', tipEl).textContent.length * 85, 7000, 14000));
  }
  $('.tgot', tipEl).onclick = (e) => { e.stopPropagation(); sfx('ui'); nextTip(); };
  $('.tno', tipEl).onclick = (e) => { e.stopPropagation(); sfx('ui'); ui.setTips(false); };
  ui.tip = (key, text) => {
    const S = tipState();
    if (S.off || !key || !text || S.seen.has(key) || tipCur?.key === key || tipQ.some((q) => q.key === key)) return false;
    tipQ.push({ key, text }); if (!tipCur) nextTip();
    return true;
  };
  ui.tipsOn = () => !tipState().off;
  ui.setTips = (on) => { tipState().off = !on; if (!on) { tipQ.length = 0; hideTip(); } tipSave(); };
  ui.tipSeen = (key) => tipState().seen.has(key);
  uiRef = ui;
  let promptTxt = null;
  ui.prompt = (txt, sub = '') => { // (sub: a second line under it, a door's place name)
    const key = txt && sub ? `${txt}\n${sub}` : txt;
    if (key === promptTxt) return; promptTxt = key;
    if (!txt) { prompt.classList.add('hidden'); return; }
    const m = /^\s*\[([^\]]{1,6})\]\s*(.*)$/.exec(txt);
    prompt.innerHTML = (m ? `<kbd>${esc(m[1])}</kbd><span>${esc(m[2])}</span>` : `${ico('diamond', 1)}<span>${esc(txt)}</span>`) + (sub ? `<span class="pr-sub">${esc(sub)}</span>` : '');
    prompt.classList.remove('hidden');
  };

  // advance via keyboard / touch buttons
  // round 33: the game, for the windows that look at it (the preview draws her rig; the skills window her weapon and state)
  let uiG = null;
  ui.attachGame = (g) => { uiG = g; hudFoldSync(true); };
  ui.update = () => {
    colFrame++; // (Roy 07.11: a column of lines waits in frames as well as in time: column)
    if (consume('advance') && ui._adv) ui._adv();
    if (consume('skills')) ui.toggleSkills?.();
    pvFrame?.(); skFrame?.();
  };

  // ---------------- generic menus (pause, how to play, game over) ----------------
  const crest = '<i class="crest" aria-hidden="true"></i>';
  // dragall (Roy 19.11: "all the windows in the game can be moved"): each of these frames is a window (winmgr.js), dragged by its
  // title (a frame with no title: by the frame itself; its buttons, fields and sliders never start a drag). It opens where it
  // always did (or where she last dragged it, within 10 minutes). Not the death screen: it is the whole screen's moment.
  const ovWins = new Map(), OV_FIXED = new Set(['gameover']);
  const ovDrop = (id) => { ovWins.get(id)?.destroy(); ovWins.delete(id); };
  ui.overlay = (id, html) => {
    let o = document.getElementById(id); if (o) o.remove();
    ovDrop(id);
    o = h(`<div id="${id}" class="overlay" role="dialog" aria-modal="true"><div class="frame">${crest}${html}</div></div>`);
    root.appendChild(o);
    if (!OV_FIXED.has(id)) {
      const fr = $('.frame', o), w = makeDraggable(fr, { id: 'ov:' + id, handle: $(':scope > h2', fr) || fr, layer: o, onMove: () => { fr.style.height = ''; } }); // (its height stays free: a settings tab can be taller)
      ovWins.set(id, w); w.restore();
    }
    return o;
  };
  ui.closeOverlay = (id) => { ovDrop(id); document.getElementById(id)?.remove(); };
  // volume sliders (pause menu): master, music, effects; audio.setVolume saves them in this browser
  ui.volumePanel = () => {
    const rows = [['master', UI.volMaster], ['music', UI.volMusic], ['sfx', UI.volSfx]].map(([k, lbl]) => {
      const v = Math.round((audio.getVolume?.(k) ?? 1) * 100);
      return `<label class="volrow"><span class="vl">${tx(lbl)}</span><input type="range" min="0" max="100" step="5" value="${v}" data-k="${k}" style="--v:${v}%" aria-label="${tx(UI.volume)}: ${tx(lbl)}"><output>${v}%</output></label>`;
    }).join('');
    const el = h(`<fieldset class="volbox"><legend>${tx(UI.volume)}</legend>${rows}</fieldset>`);
    el.querySelectorAll('input').forEach((inp) => {
      const out = inp.parentElement.querySelector('output');
      inp.addEventListener('input', () => { const v = +inp.value; inp.style.setProperty('--v', v + '%'); out.textContent = v + '%'; audio.setVolume?.(inp.dataset.k, v / 100); });
      inp.addEventListener('change', () => { if (inp.dataset.k !== 'music') sfx(inp.dataset.k === 'sfx' ? 'hit_blade' : 'ui'); });
      inp.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); }); // arrows move the slider, not V
    });
    // round 22 (Roy): Settings, under the volume: first-time explanations on or off (ui.tip). It rides with the volume
    // panel so the pause menu (main.js) needs no change to show it.
    const set = h(`<fieldset class="volbox setbox"><legend>${tx(UI.settings)}</legend>
      <button type="button" class="slab ghost tipsw"></button><small class="sethelp">${tx(UI.tipsHelp)}</small></fieldset>`);
    const sw = $('.tipsw', set), draw = () => { const on = ui.tipsOn(); sw.textContent = t(on ? UI.tipsOn : UI.tipsOff); sw.setAttribute('aria-pressed', String(on)); };
    sw.onclick = () => { ui.setTips(!ui.tipsOn()); draw(); sfx('ui'); };
    draw();
    const wrap = document.createElement('div'); wrap.className = 'setwrap'; wrap.append(el, set);
    return wrap;
  };
  // cheat codes (pause menu): a slab opens a small box; a code toggles its cheat, the chips show what is on (a click turns one off)
  ui.codesPanel = ({ text: C, list, enter }) => {
    const el = h(`<div class="codes"><button class="slab ghost" type="button" aria-expanded="false">${tx(C.codes)}</button>
      <fieldset class="volbox codebox hidden"><legend>${tx(C.codes)}</legend>
        <form class="coderow"><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" placeholder="${tx(C.enter)}" aria-label="${tx(C.enter)}"><button class="slab" type="submit">${tx(C.ok)}</button></form>
        <div class="chips"></div><p class="codemsg" role="status" aria-live="polite"></p></fieldset></div>`);
    const box = $('.codebox', el), inp = $('input', el), chips = $('.chips', el), msg = $('.codemsg', el), open = el.firstChild;
    const draw = () => {
      const on = list();
      chips.innerHTML = on.length ? on.map((c) => `<button type="button" class="chip" data-code="${esc(c.code)}" title="${esc(t(C.off(c.name, c.code)).replace(/<[^>]+>/g, ''))}"><kbd>${esc(c.code)}</kbd><span>${tx(c.name)}</span><i aria-hidden="true">×</i></button>`).join('') : `<span class="dim">${tx(C.none)}</span>`;
      chips.querySelectorAll('.chip').forEach((b) => { b.onclick = () => use(b.dataset.code); });
    };
    const use = (code) => {
      if (!String(code).trim()) return;
      const r0 = enter(code);
      if (r0 && typeof r0.then === 'function') { inp.disabled = true; r0.then((r) => { inp.disabled = false; done(r); inp.focus({ preventScroll: true }); }); return; } // (online: the server answers first, cheats.js onlineCode)
      done(r0);
    };
    const done = (r) => {
      const m = r.msg ?? (!r.known ? C.unknown : r.on ? C.on(r.name, r.code) : C.off(r.name, r.code)); // (r.msg: a /command's answer, admindrop.js)
      msg.innerHTML = t(m); msg.classList.toggle('bad', !r.known || !!r.bad); msg.classList.toggle('list', /<div/.test(t(m))); if (!r.once) ui.toast(t(m), 2600); else if (r.msg && !r.quiet) ui.toast(t(m), 3200); // a one-off code (MAP) sends its own note
      sfx(r.known ? 'ui' : 'deflect'); inp.value = ''; draw(); msg.scrollIntoView({ block: 'nearest' });
    };
    open.onclick = () => { const on = box.classList.toggle('hidden') === false; open.setAttribute('aria-expanded', String(on)); if (on) { draw(); setTimeout(() => { box.scrollIntoView({ block: 'nearest' }); inp.focus({ preventScroll: true }); }, 20); } };
    $('form', el).onsubmit = (e) => { e.preventDefault(); use(inp.value); };
    inp.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // typed digits are not potions or skills
    draw();
    return el;
  };

  // =====================================================================================
  // world map
  // =====================================================================================
  let map = null;
  ui.mapOpen = false;
  function toDrawable(src) {
    return new Promise((res) => {
      if (!src) return res(null);
      if (typeof src === 'string') { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; return; }
      if (typeof src.then === 'function') return src.then((v) => toDrawable(v).then(res), () => res(null));
      res(src);
    });
  }
  const dimsOf = (d) => [d.naturalWidth || d.videoWidth || d.width || 0, d.naturalHeight || d.videoHeight || d.height || 0];

  ui.openMap = (opts = {}) => {
    if (map) { ui.refreshMap(opts); return; }
    play('map_open');
    const prevFocus = document.activeElement;
    const el = h(`<div id="worldmap" class="overlay mapov" role="dialog" aria-modal="true" aria-label="${tx(UI.worldMap)}">
      <div class="mapframe parch">
        <div class="maphead">
          <h2 class="ribbon"><span>${tx(UI.worldMap)}</span></h2>
          <div class="maptools">
            <button class="mt zout" aria-label="${tx(UI.zoomOut)}" title="${tx(UI.zoomOut)}"><span aria-hidden="true">−</span></button>
            <button class="mt zin" aria-label="${tx(UI.zoomIn)}" title="${tx(UI.zoomIn)}"><span aria-hidden="true">+</span></button>
            <button class="mt ctr" aria-label="${tx(UI.centerMe)}" title="${tx(UI.centerMe)}">${ico('target')}</button>
            <button class="mt leg" aria-label="${tx(UI.legend)}" title="${tx(UI.legend)}" aria-expanded="false">${ico('scroll')}</button>
            <button class="mt x" aria-label="${tx(UI.close)}" title="${tx(UI.close)}">${ico('close')}</button>
          </div>
        </div>
        <div class="mapbody">
          <div class="mapview" tabindex="0" aria-label="${tx(UI.worldMap)}">
            <div class="mapworld"><canvas class="msurr" aria-hidden="true"></canvas><div class="msgrain" aria-hidden="true"></div><canvas class="mimg"></canvas><canvas class="mfog"></canvas></div>
            <div class="mapvig" aria-hidden="true"></div>
            <svg class="mapleads" aria-hidden="true"></svg>
            <div class="mapmarks"></div>
            <button class="nextptr hidden" type="button"><span class="dir" aria-hidden="true"></span>${ico('gstar', 2)}</button>
            <button class="nextban hidden" type="button"></button>
            <div class="mappop hidden"></div>
            <div class="rose" aria-hidden="true"><span class="rarrow" style="--nr:0rad"><svg viewBox="-20 -20 40 40" width="40" height="40"><path d="M0 -17 L6 4 L0 0 L-6 4 Z" fill="#b8321f" stroke="#180d18" stroke-width="2" stroke-linejoin="round"/><circle r="2.2" fill="#e7ddc4" stroke="#180d18" stroke-width="1.5"/></svg></span><b style="--nr:0rad">N</b></div>
            <div class="mapxz" aria-hidden="true"><span class="me"></span><span class="cur"></span></div>
          </div>
          <aside class="legend"><h3>${tx(UI.legend)}</h3><ul></ul></aside>
        </div>
        <p class="maphint${opts.onGround ? ' tp' : ''}">${opts.onGround && opts.groundHint ? esc(opts.groundHint) : tx(input.touch ? UI.mapHintTouch : UI.mapHintDesk)}</p>
      </div></div>`);
    root.appendChild(el);
    const M = map = {
      el, opts: { ...opts }, view: $('.mapview', el), world: $('.mapworld', el), img: $('.mimg', el), fog: $('.mfog', el),
      surr: $('.msurr', el), grain: $('.msgrain', el), marks: $('.mapmarks', el), pop: $('.mappop', el), iw: 1024, ih: 1024, s: 1, ox: 0, oy: 0, minS: 0.1, maxS: 8,
      vw: 1, vh: 1, els: [], playerEl: null, nextEl: null, popFor: null, raf: 0, prevFocus, ready: false,
      ban: $('.nextban', el), ptr: $('.nextptr', el),
    };
    ui.mapOpen = true; el._M = M; // (waypoint.js and partymap.js place their marks through M.at / M.uvAt)
    const { view } = M;
    // the picture is turned by the camera yaw (a fixed 45 degrees), round its centre; ox, oy are the top-left of the turned
    // picture's bounding box. rc/rs: the turn; bbW/bbH: the box at scale 1; at(u, v) -> screen point; uvAt(x, y) -> [u, v]
    const rc = Math.cos(VIEW_YAW), rs = Math.sin(VIEW_YAW);
    const bbW = () => M.iw * Math.abs(rc) + M.ih * Math.abs(rs), bbH = () => M.iw * Math.abs(rs) + M.ih * Math.abs(rc);
    const at = (u, v) => { const lx = (u - 0.5) * M.iw * M.s, ly = (v - 0.5) * M.ih * M.s; return [M.ox + bbW() * M.s / 2 + lx * rc - ly * rs, M.oy + bbH() * M.s / 2 + lx * rs + ly * rc]; };
    const uvAt = (x, y) => { const dx = x - M.ox - bbW() * M.s / 2, dy = y - M.oy - bbH() * M.s / 2, lx = dx * rc + dy * rs, ly = -dx * rs + dy * rc; return [lx / (M.iw * M.s) + 0.5, ly / (M.ih * M.s) + 0.5]; };
    M.at = at; M.uvAt = uvAt;
    const layout = () => {
      const r = view.getBoundingClientRect(); M.vw = r.width || 1; M.vh = r.height || 1;
      const prevMin = M.minS;
      M.minS = Math.min(M.vw / bbW(), M.vh / bbH()); M.maxS = Math.max(M.minS * 10, 4);
      M.zmin = M.minS * (M.view.classList.contains('surr') ? SURR.zoomOut : 1); // Roy 10.11: the surround (mapsurround.js) can be seen below the fit; the map's own pan clamp stays
      if (!M.ready) return;
      M.s = clamp(M.s * (M.minS / (prevMin || M.minS)), M.zmin, M.maxS);
    };
    const clampView = () => {
      const w = bbW() * M.s, hh = bbH() * M.s;
      M.ox = w <= M.vw ? (M.vw - w) / 2 : clamp(M.ox, M.vw - w, 0);
      M.oy = hh <= M.vh ? (M.vh - hh) / 2 : clamp(M.oy, M.vh - hh, 0);
    };
    const apply = () => {
      M.raf = 0;
      M.world.style.transform = `translate(${M.ox + bbW() * M.s / 2}px,${M.oy + bbH() * M.s / 2}px) rotate(${VIEW_YAW}rad) scale(${M.s}) translate(${-M.iw / 2}px,${-M.ih / 2}px)`;
      M.world.style.width = M.iw + 'px'; M.world.style.height = M.ih + 'px';
      for (const e of M.areas || []) { const d = e._r * M.iw * 2; e.style.cssText = `left:${e._u * M.iw}px;top:${e._v * M.ih}px;width:${d}px;height:${d}px;border-width:${Math.max(1.5, 3 / M.s).toFixed(2)}px`; }
      for (const e of M.els) { [e._x, e._y] = at(e._uv[0], e._uv[1]); e.style.transform = `translate(${e._x.toFixed(1)}px,${e._y.toFixed(1)}px)`; }
      view.classList.toggle('far', M.s < M.minS * 1.6);
      view.classList.toggle('near', M.s > M.minS * 4);
      // Roy 06.11: the icons grow as she zooms in (three steps, so the pixels stay even): small far out, full size up close
      const mks = M.s < M.minS * 1.6 ? 0.75 : M.s > M.minS * 4 ? 1 : 0.875;
      if (M.mks !== mks) { M.mks = mks; view.style.setProperty('--mks', mks); }
      if (M.nextEl) {
        const [nx, ny] = at(M.nextEl._uv[0], M.nextEl._uv[1]), pad = -6;
        const off = nx < pad || ny < pad || nx > M.vw - pad || ny > M.vh - pad;
        M.ptr.classList.toggle('hidden', !off);
        if (off) {
          const cx = M.vw / 2, cy = M.vh / 2, a = Math.atan2(ny - cy, nx - cx);
          const k = Math.min((cx - 30) / (Math.abs(Math.cos(a)) || 1e-6), (cy - 30) / (Math.abs(Math.sin(a)) || 1e-6));
          M.ptr.style.transform = `translate(${(cx + Math.cos(a) * k).toFixed(0)}px,${(cy + Math.sin(a) * k).toFixed(0)}px)`;
          M.ptr.firstElementChild.style.transform = `rotate(${a.toFixed(3)}rad)`;
        }
      } else M.ptr.classList.add('hidden');
      mapArrange(M);
      if (M.popFor) placePop();
      mapDeclutter(M);
      if (M.tipFor) mapTipFor(M, M.tipFor);
    };
    const schedule = () => { if (!M.raf) M.raf = requestAnimationFrame(apply); };
    // Roy 07.11: her own world coordinates, and the cursor's under the mouse, in a small readout on the map (numbers only)
    M.xz = { me: $('.mapxz .me', el), cur: $('.mapxz .cur', el) };
    M.showXZ = () => { const q = M.opts.player; M.xz.me.textContent = q && q.x != null ? `${t(UI.mapAtMe)} x ${Math.round(q.x)}  z ${Math.round(q.z)}` : ''; };
    view.addEventListener('pointermove', (e) => {
      const b = M.opts.bounds; if (!b || e.pointerType === 'touch') return;
      const r = view.getBoundingClientRect(), [u, v] = uvAt(e.clientX - r.left, e.clientY - r.top);
      M.xz.cur.textContent = u < 0 || v < 0 || u > 1 || v > 1 ? '' : `${t(UI.mapAtCur)} x ${Math.round(b.x0 + u * (b.x1 - b.x0))}  z ${Math.round(b.z0 + v * (b.z1 - b.z0))}`;
    });
    view.addEventListener('pointerleave', () => { M.xz.cur.textContent = ''; });
    M.showXZ();
    M.apply = apply; M.schedule = schedule; M.layout = layout; M.clampView = clampView;
    const zoomAt = (px, py, f) => {
      const ns = clamp(M.s * f, M.zmin ?? M.minS, M.maxS); if (ns === M.s) return;
      M.ox = px - ((px - M.ox) * ns) / M.s; M.oy = py - ((py - M.oy) * ns) / M.s; M.s = ns; clampView(); schedule();
    };
    M.zoomAt = zoomAt;
    M.centerOn = (uv, s) => {
      if (s) M.s = clamp(s, M.zmin ?? M.minS, M.maxS);
      const [sx, sy] = at(uv[0], uv[1]); M.ox += M.vw / 2 - sx; M.oy += M.vh / 2 - sy; clampView(); schedule();
    };
    el.__centerOn = (mk) => { if (mk?._uv) M.centerOn(mk._uv); }; // (the controller: a place chosen out of sight comes into the middle, gamepad.js)
    // pan / zoom
    const ptrs = new Map(); let drag = null, pinch = null; M.moved = false; M.held = () => ptrs.size > 0; // (held: a finger or the mouse is down on the map)
    view.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY, ox: M.ox, oy: M.oy }; M.moved = false; }
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()]; const r = view.getBoundingClientRect();
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: M.s, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, ox: M.ox, oy: M.oy };
        M.moved = true; for (const id of ptrs.keys()) { try { view.setPointerCapture(id); } catch (err) { /* gone */ } }
      }
    });
    view.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()]; const r = view.getBoundingClientRect();
        const ns = clamp((pinch.s * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d, M.zmin ?? M.minS, M.maxS);
        const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
        const wx = (pinch.mx - pinch.ox) / pinch.s, wy = (pinch.my - pinch.oy) / pinch.s;
        M.s = ns; M.ox = mx - wx * ns; M.oy = my - wy * ns; clampView(); schedule(); return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!M.moved && Math.hypot(dx, dy) > 6) { M.moved = true; try { view.setPointerCapture(e.pointerId); } catch (err) { /* gone */ } view.classList.add('grabbing'); hidePop(); mapTipOff(M); }
      if (M.moved) { M.ox = drag.ox + dx; M.oy = drag.oy + dy; clampView(); schedule(); }
    });
    const up = (e) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (ptrs.size === 1) { const [p] = ptrs.values(); drag = { x: p.x, y: p.y, ox: M.ox, oy: M.oy }; }
      if (!ptrs.size) { drag = null; view.classList.remove('grabbing'); }
    };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('click', (e) => {
      if (M.moved) { e.stopPropagation(); e.preventDefault(); M.moved = false; return; }
      M.popWas = M.popFor;
      if (!e.target.closest('.mk') && !e.target.closest('.mappop')) hidePop();
    }, true);
    // the teleport cheat: a click on open ground (not a marker, popup or button) hands back that world point
    if (opts.onGround) view.classList.add('tp');
    view.addEventListener('click', (e) => {
      if (!M.opts.onGround || M.popWas || e.target.closest('.mk, .mappop, button')) return;
      const r = view.getBoundingClientRect(), b = M.opts.bounds; if (!b) return;
      const [u, v] = uvAt(e.clientX - r.left, e.clientY - r.top);
      if (u < 0 || v < 0 || u > 1 || v > 1) return;
      M.opts.onGround(b.x0 + u * (b.x1 - b.x0), b.z0 + v * (b.z1 - b.z0));
    });
    // Roy 06.11: a small label for the icon under the mouse, or the one the keys / the controller have the focus on (a
    // touch shows the icon's card instead, with the same words at its head)
    const tipTarget = (n) => n?.closest?.('.mk, [data-tip]');
    view.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch' || M.moved && ptrs.size) return;
      const k = tipTarget(e.target); if (k && view.contains(k)) mapTipFor(M, k); else mapTipOff(M);
    });
    view.addEventListener('pointerleave', () => { if (!view.contains(document.activeElement) || !tipTarget(document.activeElement)) mapTipOff(M); });
    view.addEventListener('pointerdown', () => { M.ptrT = performance.now(); }, true);
    view.addEventListener('focusin', (e) => { const k = tipTarget(e.target); if (k && performance.now() - (M.ptrT || 0) > 400) mapTipFor(M, k); }); // (not for the focus a click gives)
    view.addEventListener('focusout', () => mapTipOff(M));
    view.addEventListener('wheel', (e) => {
      e.preventDefault(); e.stopPropagation();
      const r = view.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022));
    }, { passive: false });
    view.addEventListener('keydown', (e) => {
      const k = e.key, step = 60;
      if (/^(up|down|left|right)$/.test(KEYS.actionOf(e.code) || '')) return; // a key that walks V walks her with the map open (main.js); the bare arrows pan
      if (k === 'ArrowLeft') M.ox += step;
      else if (k === 'ArrowRight') M.ox -= step;
      else if (k === 'ArrowUp') M.oy += step;
      else if (k === 'ArrowDown') M.oy -= step;
      else if (k === '+' || k === '=') { zoomAt(M.vw / 2, M.vh / 2, 1.3); e.preventDefault(); return; }
      else if (k === '-' || k === '_') { zoomAt(M.vw / 2, M.vh / 2, 1 / 1.3); e.preventDefault(); return; }
      else if (k === 'c' || k === 'C' || k === '0') { centerPlayer(); return; }
      else return;
      e.preventDefault(); clampView(); schedule();
    });
    $('.zin', el).onclick = () => zoomAt(M.vw / 2, M.vh / 2, 1.4);
    $('.zout', el).onclick = () => zoomAt(M.vw / 2, M.vh / 2, 1 / 1.4);
    const centerPlayer = () => { const p = M.opts.player; if (p) M.centerOn(toUV(p)); };
    const goNext = () => { const e = M.nextEl; if (!e) return; M.centerOn(e._uv); setTimeout(() => { if (map === M) showPop(e._m, e); }, 40); };
    M.ban.onclick = goNext; M.ptr.onclick = goNext;
    $('.ctr', el).onclick = centerPlayer;
    const legBtn = $('.leg', el);
    legBtn.onclick = () => { const on = !el.classList.contains('legend-on'); el.classList.toggle('legend-on', on); legBtn.setAttribute('aria-expanded', String(on)); };
    $('.x', el).onclick = () => ui.closeMap();
    el.addEventListener('pointerdown', (e) => { if (e.target === el) ui.closeMap(); });
    M.onResize = () => { layout(); clampView(); schedule(); };
    window.addEventListener('resize', M.onResize);
    // content
    loadMapImage(M).then(() => {
      if (map !== M) return;
      layout(); M.ready = true;
      const p = M.opts.player;
      M.s = clamp(M.minS * (M.opts.zoom ?? 2.53), M.minS, M.maxS); // Roy: the map opens 15% closer than it used to (2.2)
      M.centerOn(p ? toUV(p) : [0.5, 0.5]);
      apply();
    });
    renderMarkers(M); drawFog(M); renderLegend(M);
    layout(); clampView(); apply();
    setTimeout(() => view.focus({ preventScroll: true }), 30);
    ui.tip('map', UI.tips.map);
  };
  function toUV(p) {
    const b = map?.opts.bounds;
    if (b) return [(p.x - b.x0) / (b.x1 - b.x0 || 1), ((p.z ?? p.y) - b.z0) / (b.z1 - b.z0 || 1)];
    return [p.x ?? p.u ?? 0.5, p.y ?? p.v ?? 0.5];
  }
  async function loadMapImage(M) {
    const d = await toDrawable(M.opts.image);
    const c = M.img;
    if (d) { const [w, hh] = dimsOf(d); M.iw = w || 1024; M.ih = hh || 1024; c.width = M.iw; c.height = M.ih; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(d, 0, 0, M.iw, M.ih); }
    else { c.width = M.iw; c.height = M.ih; const x = c.getContext('2d'); x.fillStyle = '#d8c9a3'; x.fillRect(0, 0, M.iw, M.ih); }
    drawSurround(M, d);
    await drawFog(M);
  }
  // Roy 10.11 (bug C): the sea / land around the map, one cached canvas behind the picture (mapsurround.js); drawn from the map's own border
  function drawSurround(M, d) {
    const c = M.surr, view_ = M.view; if (!c) return;
    const sk = (M.surrKey = (M.surrKey || 0) + 1);
    const gr = M.grain; if (gr) gr.style.display = 'none';
    if (!d) { c.width = 1; c.height = 1; c.style.display = 'none'; return; }
    surroundCanvas(d, M.iw).then((cv) => {
      if (map !== M || sk !== M.surrKey) return;
      c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0);
      const P = Math.round(SURR.pad * M.iw), full = M.iw + 2 * P;
      view_.classList.add('surr'); c.style.cssText = `display:block;left:${-P}px;top:${-P}px;width:${full}px;height:${full}px`;
      // round 75: the map's own pixel grain over the surround, lined up with the map's pixels (mapsurround.js grainTile)
      if (gr) gr.style.cssText = `display:block;left:${-P}px;top:${-P}px;width:${full}px;height:${full}px;background-image:url(${grainTile()});background-position:${P % 16}px ${P % 16}px`;
      M.layout?.(); M.clampView?.(); M.schedule?.();
    }).catch((e) => { c.width = 1; c.height = 1; c.style.display = 'none'; if (gr) gr.style.display = 'none'; console.warn('map surround', e); });
  }
  async function drawFog(M) {
    const c = M.fog, d = await toDrawable(M.opts.fog);
    if (!d) { c.width = 1; c.height = 1; c.style.display = 'none'; return; }
    c.style.display = ''; c.width = M.iw; c.height = M.ih;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, M.iw, M.ih);
    x.drawImage(d, 0, 0, M.iw, M.ih);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#d6c69d'; x.fillRect(0, 0, M.iw, M.ih);
    x.globalCompositeOperation = 'source-atop';
    const pat = x.createPattern(ART.tex, 'repeat'); x.fillStyle = pat;
    x.save(); x.scale(Math.max(1, Math.round(M.iw / 512)), Math.max(1, Math.round(M.iw / 512))); x.fillRect(0, 0, M.iw, M.ih); x.restore();
    x.globalCompositeOperation = 'source-over';
  }
  const mkName = (m, kind) => ((m.label ?? m.name) != null ? t(m.label ?? m.name) : t(UI.mk[kind] || UI.mk.landmark));
  const chapterOf = (m) => {
    const c = m.chapter; if (c == null || c === '') return '';
    return typeof c === 'number' || /^\d+$/.test(String(c)) ? fmt(t(UI.chapterN), { n: c }) : t(c);
  };
  const MK_RANK = { city: 6, town: 5, home: 5, village: 4, landmark: 4, story: 4 };
  function renderMarkers(M) {
    M.marks.innerHTML = ''; M.els = []; M.nextEl = null;
    // Roy 10.11 ("I get to the red mark and nothing is there"): a hunting / gathering goal is an AREA round the mark (quests.js `area`, metres): drawn as a ring
    // in the map's own frame, so it turns and zooms with the picture
    M.world.querySelectorAll('.marea').forEach((n) => n.remove()); M.areas = [];
    { const b = M.opts.bounds; for (const m of M.opts.markers || []) if (m.area > 0 && b && m.x != null) { const e = h('<div class="marea" aria-hidden="true"></div>'); e._u = (m.x - b.x0) / (b.x1 - b.x0 || 1); e._v = (m.z - b.z0) / (b.z1 - b.z0 || 1); e._r = m.area / (b.x1 - b.x0 || 1); M.world.appendChild(e); M.areas.push(e); } }
    const add = (html, m, uv) => { const e = h(html); e._m = m; e._uv = uv; M.marks.appendChild(e); M.els.push(e); return e; };
    // later in the DOM = drawn on top: small pins first, then places, then the next destination
    const rank = (m) => (m.next ? 20 : m.active || m.tracked ? 10 : m.beacon ? 8 : 0) + (MK_RANK[mkKind(m)] || 1);
    const list = [...(M.opts.markers || [])].sort((a, b) => rank(a) - rank(b));
    for (const m of list) {
      const kind = mkKind(m), known = mkKnown(m), place = PLACE_KINDS.includes(kind);
      const name = mkName(m, kind), named = (m.label ?? m.name) != null;
      const cls = ['mk', 't-' + kind, place ? 'place' : '', TRADE_KINDS.includes(kind) ? 'trade' : '', known ? '' : 'unknown', m.next ? 'next' : '', m.active ? 'active' : '', m.tracked ? 'tracked' : '', m.beacon ? 'beacon' : '', m.hall ? 'hall' : ''].filter(Boolean).join(' ');
      const aria = [name, t(UI.mk[kind] || ''), m.next ? (chapterOf(m) || t(UI.nextDest)) : '', known ? '' : t(UI.mk.unexplored)].filter(Boolean).join(', ');
      // a hall beacon (online/jobplaces.js): rings in the hall's hue (--hb), a disc and a pin under its bigger icon
      const hb = m.beacon ? '<span class="ring hb" aria-hidden="true"></span><span class="ring hb r2" aria-hidden="true"></span><span class="hdisc" aria-hidden="true"></span><span class="hpin" aria-hidden="true"></span>' : '';
      const e = add(`<button type="button" class="${cls}" aria-label="${esc(aria)}">
        ${m.next ? '<span class="ring" aria-hidden="true"></span><span class="ring r2" aria-hidden="true"></span>' : ''}${hb}${ico(MK_ICON[kind], m.beacon ? 3 : MK_SCALE[kind] || 2)}${m.hall ? '<span class="hmark" aria-hidden="true"></span>' : '' /* Roy 19.11: a master's village: the plain pin and one small mark in its hue */}
        ${m.next ? `<span class="nstar" aria-hidden="true">${ico('gstar', 2)}</span>` : ''}${m.lvl && !(ui.noLevels && kind === 'qlock') ? `<span class="lvtag">${esc(m.lvl)}</span>` : ''}${named || m.next ? `<span class="lb">${esc(name)}</span>` : ''}</button>`, m, toUV(m.ax != null ? { x: m.ax, z: m.az } : m));
      if (m.ax != null) e.style.cssText = `--i:${m.i | 0};--n:${m.n || 1}`; // a town's trades in a row under its name
      if ((m.beacon || m.hall) && m.hue) e.style.setProperty('--hb', m.hue);
      e.addEventListener('click', (ev) => {
        ev.stopPropagation();
        // the "+N" on an icon that holds others (Roy 06.11): closer in, round it, until they part
        if (ev.target.closest('.cnt') && M.zoomAt) { mapTipOff(M); M.zoomAt(e._x, e._y, 2.2); return; }
        // the teleport (code 20, a staff member's /tp map mode): a click on a town's sign goes to the town itself (Roy 3.11)
        if (M.opts.onGround && place && kind !== 'story') { M.opts.onGround(m.x, m.z, m); return; }
        showPop(m, e);
      });
      if (m.next && !M.nextEl) M.nextEl = e;
    }
    const p = M.opts.player;
    if (p) {
      const a = p.angle ?? p.yaw ?? p.facing ?? Math.PI;
      M.playerEl = add(`<div class="mk t-player" role="img" aria-label="${tx(UI.mk.player)}"><span class="pulse"></span><span class="pa" style="transform:rotate(${(Math.PI - a + VIEW_YAW).toFixed(3)}rad)">${ico('player', 2)}</span></div>`, p, toUV(p));
    }
    // "Chapter 3 · Thebes" banner for the next destination
    const nm = M.nextEl?._m;
    if (nm) {
      const ch = chapterOf(nm) || t(UI.nextDest);
      M.ban.innerHTML = `${ico('gstar', 2)}<span class="nb-ch">${esc(ch)}</span><span class="nb-dot" aria-hidden="true">·</span><span class="nb-nm">${esc(mkName(nm, mkKind(nm)))}</span>`;
      M.ban.setAttribute('aria-label', `${ch} · ${mkName(nm, mkKind(nm))}`);
      M.ptr.setAttribute('aria-label', `${t(UI.nextDest)}: ${mkName(nm, mkKind(nm))}`);
      M.ban.classList.remove('hidden');
    } else M.ban.classList.add('hidden');
    M.schedule?.();
  }
  function renderLegend(M) {
    const ms = M.opts.markers || [];
    const kinds = new Set(ms.map(mkKind));
    if (M.opts.player) kinds.add('player');
    const order = ['player', 'city', 'town', 'village', 'home', 'landmark', 'story', 'tutshop', 'qoffer', 'qturn', 'qwait', 'quest', 'qlock', 'waystone', 'portal', 'pq', 'dock', 'ferry', 'horse', ...TRADE_KINDS, 'merchant', 'special', 'goose'];
    const rows = order.filter((k) => kinds.has(k)).map((k) => `<li>${ico(MK_ICON[k], 2)}<span>${tx(UI.mk[k])}</span></li>`);
    if (ms.some((m) => m.next)) rows.splice(kinds.has('player') ? 1 : 0, 0, `<li class="lg-next">${ico('gstar', 2)}<span>${tx(UI.mk.next)}</span></li>`);
    if (ms.some((m) => !mkKnown(m))) rows.push(`<li class="lg-unknown">${ico('hut', 2)}<span>${tx(UI.mk.unexplored)}</span></li>`);
    for (const m of ms) if (m.beacon) rows.push(`<li class="lg-hall" style="--hb:${esc(m.hue || '')}">${ico(MK_ICON[mkKind(m)], 2)}<span>${esc(t(m.name))}</span></li>`);
    for (const m of ms) if (m.hall) rows.push(`<li class="lg-hmark" style="--hb:${esc(m.hue || '')}"><span class="hmark" aria-hidden="true"></span><span>${esc(t(m.hallName || m.name))}</span></li>`); // (Roy 19.11: the small mark and whose hall it is)
    $('.legend ul', M.el).innerHTML = rows.join('');
  }
  // Roy 06.11 ("see how to arrange the icons better, it's very crowded on the map"; before him, 3.11's step-aside ring):
  // each time the view moves, the icons are laid out on the screen by a clear order of importance: V's own arrow, the goal
  // and a followed quest, then the quests (to hand in, to take, under way), then the places (which never move: their names
  // stay under them), then the travel pins (waystone, portal, the halls...), then the docks and ferries, the caves last.
  // Where one would sit on one already laid out:
  //   * a quest or a travel pin steps aside on a small ring round it, with a thin line back to its true spot;
  //   * a shop or a decoration (dock, ferry, cave...) folds into it: that icon wears a "+N" (its label and card list what
  //     is folded in; a click on the "+N" zooms in), and zooming in far enough parts them by themselves.
  // A town's trades stand in a row under its name once zoomed in (style.css .mk.trade); until then they fold into the town's
  // own sign. Only screen positions change: nothing in the world moves.
  const SPREAD_A = [-135, -45, 180, 0, -90, 135, 45, 90, -112, -68, 158, 22, -158, -22, 112, 68].map((d) => (d * Math.PI) / 180);
  const TIER = { qturn: 80, tutshop: 78, qoffer: 76, quest: 74, qwait: 70, qlock: 66, special: 68, goose: 68, merchant: 56, giant: 55, horse: 54, waystone: 52, portal: 51, pq: 51, hall_warrior: 50, hall_archer: 50, hall_rogue: 50, hall_mage: 50, chiron: 49, ferry: 36, dock: 35, cave: 30 };
  const STEPS = 46; // from this tier up a pin steps aside; below it folds in
  const QUESTISH = (kind, m) => m.next || m.tracked || TIER[kind] >= 66;
  function mapArrange(M) {
    const near = M.view.classList.contains('near'), k = M.mks || 1, byId = new Map(), pins = [];
    for (const e of M.els) { e._fold = null; e._n = 0; e._folds = null; if (e._m?.id != null && e.classList.contains('place')) byId.set(e._m.id, e); } // (a town's waystone has the town's id: the sign only)
    const size = (e, kk) => { const pi = e._pi ?? (e._pi = e.querySelector(':scope > .pi, :scope > .pa > .pi') || false); if (!e._sz && pi && pi.offsetWidth) e._sz = Math.max(pi.offsetWidth, pi.offsetHeight || 0); return (e._sz || 32) * kk; }; // (a tall mark, a quest's '!', keeps its height clear too)
    const trades = [], rows = new Map();
    for (const e of M.els) {
      if (e._x == null) continue;
      e._tx = e._x; e._ty = e._y; // (its true spot: apply puts every icon there first)
      if (e._x < -80 || e._y < -80 || e._x > M.vw + 80 || e._y > M.vh + 80) continue;
      const m = e._m || {};
      if (e === M.playerEl) { pins.push({ e, x: e._x, y: e._y, sz: 30, fixed: true, me: true, r: 1000 }); continue; }
      const kind = mkKind(m);
      if (m.ax != null) { trades.push(e); if (near) { const row = rows.get(m.town) || rows.set(m.town, []).get(m.town); row.push({ e, x: e._x + ((m.i | 0) - ((m.n || 1) - 1) / 2) * 30, y: e._y + 72, sz: 28, fixed: true, trade: true, r: 95 }); } continue; }
      const place = PLACE_KINDS.includes(kind) && kind !== 'story', q = QUESTISH(kind, m);
      if (m.beacon) { pins.push({ e, x: e._x, y: e._y, sz: size(e, Math.max(k, 1)), fixed: true, r: 150 }); continue; }
      pins.push({ e, x: e._x, y: e._y, sz: size(e, q ? Math.max(k, 0.875) : k), fixed: place, r: place ? 100 + (MK_RANK[kind] || 0) : (m.next ? 200 : m.tracked ? 100 : 0) + (TIER[kind] ?? 40) });
    }
    // a town's trade row stands under its sign; where the turned map would put it on another place's sign or on another town's row,
    // the whole row stands above the sign instead (and a pin of it that still sits on something steps aside below)
    const sits = (q, list) => list.some((o) => Math.abs(o.x - q.x) < (o.sz + q.sz) / 2 - 1 && Math.abs(o.y - q.y) < (o.sz + q.sz) / 2 - 1);
    const taken = pins.filter((q) => q.fixed);
    for (const row of rows.values()) {
      if (row.some((q) => sits(q, taken))) { const up = row.map((q) => ({ ...q, y: 2 * q.e._y - q.y })); if (!up.some((q) => sits(q, taken))) row.splice(0, row.length, ...up); }
      taken.push(...row); pins.push(...row);
    }
    const extra = [], halls = pins.filter((q) => q.e._m?.beacon);
    if (halls.length > 1) {
      let span = 0;
      for (const a of halls) for (const b of halls) span = Math.max(span, Math.hypot(a.x - b.x, a.y - b.y));
      if (span < 170) {
        const cx = halls.reduce((n, q) => n + q.x, 0) / halls.length, cy = halls.reduce((n, q) => n + q.y, 0) / halls.length;
        const byY = [...halls].sort((a, b) => a.y - b.y), nr = Math.ceil(halls.length / 2);
        for (let r = 0; r < nr; r++) byY.slice(r * 2, r * 2 + 2).sort((a, b) => a.x - b.x).forEach((q, i, row) => {
          const x = cx + (row.length === 1 ? 0 : i ? 78 : -78), y = cy + (r - (nr - 1) / 2) * 100;
          extra.push([q.x, q.y, x, y]);
          q.x = x; q.y = y; q.e._x = x; q.e._y = y;
          q.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        });
      }
    }
    // not zoomed in: a town's trades fold into its sign
    if (!near) for (const e of trades) { const h = byId.get(e._m.town); if (h && h._x != null) { e._fold = h; h._n++; (h._folds ||= []).push(e); } }
    pins.sort((a, b) => !!b.fixed - !!a.fixed || b.r - a.r); // (what never moves first: her arrow, the places, a town's trades in their row)
    const placed = [], hit = (x, y, sz) => placed.find((q) => Math.abs(q.x - x) < (q.sz + sz) / 2 - 1 && Math.abs(q.y - y) < (q.sz + sz) / 2 - 1);
    const lines = [...extra]; let moved = 0, folded = 0;
    const ring = (p, h) => {
      for (const f of [1, 1.6, 2.3, 3.1, 4]) { // (the last two only matter where a turned map has crowded a town's trade row)
        const R = ((h.sz + p.sz) / 2 + 5) * f;
        for (const a of SPREAD_A) { const x = h.x + Math.cos(a) * R, y = h.y + Math.sin(a) * R; if (!hit(x, y, p.sz)) return [x, y]; }
      }
      return null;
    };
    for (const p of pins) {
      // (a town's trade row keeps its place unless the turned map has put it on another place's sign or another row: then it steps aside too)
      const h = (!p.fixed || p.trade) && hit(p.x, p.y, p.sz);
      if (!h) { placed.push(p); continue; }
      const steps = p.r >= STEPS || h.me || h.e._m?.ax != null, at = steps ? ring(p, h) : null;
      if (at) {
        lines.push([p.x, p.y, at[0], at[1]]);
        p.x = at[0]; p.y = at[1]; p.e._x = p.x; p.e._y = p.y; moved++; placed.push(p);
        p.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
        continue;
      }
      if (h.me || p.trade || h.e._m?.ax != null) { placed.push(p); continue; } // (nothing folds into her arrow or into a shop in its row)
      p.e._fold = h.e; h.e._n++; (h.e._folds ||= []).push(p.e); folded++;
    }
    for (const e of M.els) {
      e.classList.toggle('fold', !!e._fold);
      const n = e._n + (e._folds || []).reduce((s, f) => s + (f._n || 0), 0); // (what was folded into one folded in its turn)
      if (n > 0 || e._cnt) {
        e._cnt ||= e.appendChild(h('<span class="cnt" aria-hidden="true"></span>'));
        e._cnt.textContent = n > 0 ? '+' + n : ''; e._cnt.classList.toggle('hidden', !(n > 0));
      }
    }
    // the thin lines from where a pin that stepped aside really is (a dot) to its icon
    M.leads ||= $('.mapleads', M.el);
    if (M.leads) M.leads.innerHTML = lines.map(([x0, y0, x1, y1]) => `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/><circle cx="${x0.toFixed(1)}" cy="${y0.toFixed(1)}" r="2.5"/>`).join('');
    M.spread = moved; M.folded = folded; // (tests)
    M.icons = placed.map((p) => ({ e: p.e, big: !p.me && (p.fixed || p.r >= 66), b: [p.x - p.sz / 2, p.y - p.sz / 2, p.x + p.sz / 2, p.y + p.sz / 2] })); // (mapDeclutter: names keep off the icons)
  }
  // ---- Roy 06.11: the map icons' hover label (and the focus's: keys, the controller), in the skill bar's tooltip look
  const TIPW = UI.mkTip;
  function mkTip(m, kind) {
    const nm = (m.label ?? m.name) != null ? t(m.label ?? m.name) : '', kl = t(UI.mk[m.tip] || UI.mk[kind] || UI.mk.landmark);
    const sub = []; let head;
    if (m.next) { head = nm || kl; sub.push(chapterOf(m) || t(UI.nextDest)); }
    else if (m.beacon) head = nm || kl;
    else if (TRADE_KINDS.includes(kind)) { head = kl; sub.push(nm); } // "Priest: skills" · Elaia
    else if (/^q/.test(kind) || kind === 'tutshop') { const pre = fmt(t(TIPW.quest), { n: '' }); head = nm && kind !== 'tutshop' && !nm.startsWith(pre) ? pre + nm : nm || kl; /* (a quest to take is named "Quest: ..." already) */ sub.push(kl); if (m.lvl) sub.push(fmt(t(TIPW.lvl), { n: m.lvl })); }
    else if (PLACE_KINDS.includes(kind)) { head = nm || kl; sub.push(kl); }
    else head = nm && nm !== kl ? fmt(t(TIPW.kn), { k: kl, n: nm }) : kl; // "Waystone: Elaia", "Dungeon: ..."
    if (m.sub && !/^q/.test(kind) && kind !== 'tutshop' && !m.next) sub.push(t(m.sub));
    if (!mkKnown(m)) sub.push(t(UI.mk.unexplored));
    return { head, sub: [...new Set(sub.filter(Boolean))].join(' · ') };
  }
  // what is folded into an icon, by kind ("Weaponsmith, Armourer, Cave ×2")
  function foldList(e) {
    const all = [], walk = (x) => { for (const f of x._folds || []) { all.push(f); walk(f); } }; walk(e);
    const c = new Map();
    for (const f of all) { const m = f._m || {}, kind = mkKind(m), w = /^q/.test(kind) && m.name ? mkTip(m, kind).head : t(UI.mk[m.tip] || UI.mk[kind] || UI.mk.landmark); c.set(w, (c.get(w) || 0) + 1); }
    return [...c].map(([w, n]) => (n > 1 ? `${w} ×${n}` : w)).join(', ');
  }
  let mtip = null;
  function mapTipFor(M, el) {
    if (!M || !el?.isConnected || el.classList.contains('fold') || M.popFor && el._m === M.popFor) return mapTipOff(M);
    let head, sub = '', more = '';
    if (el.classList.contains('mk')) {
      const m = el._m || {}; if (el === M.playerEl) head = t(UI.mk.player);
      else { const r = mkTip(m, mkKind(m)); head = r.head; sub = r.sub; const fl = foldList(el); if (fl) more = fmt(t(TIPW.more), { list: fl }) + ' · ' + t(TIPW.zoom); }
    } else { head = el.dataset.tip; sub = el.dataset.tipSub || ''; }
    if (!head) return mapTipOff(M);
    M.tipFor = el;
    tipPaint((el.querySelector(':scope > .pi') || el).getBoundingClientRect(), head, sub, more);
  }
  function tipPaint(r, head, sub = '', more = '') {
    mtip ||= root.appendChild(h('<div id="maptip" role="tooltip" aria-hidden="true"><div class="tt-h"><b dir="auto"></b></div><div class="tt-t" dir="auto"></div><div class="tt-m" dir="auto"></div></div>'));
    const html = head + '\n' + sub + '\n' + more;
    if (mtip._k !== html) { mtip._k = html; $('b', mtip).textContent = head; $('.tt-t', mtip).textContent = sub; $('.tt-m', mtip).textContent = more; mtip.classList.toggle('nosub', !sub); mtip.classList.toggle('nomore', !more); }
    mtip.classList.add('on'); mtip.setAttribute('aria-hidden', 'false');
    const w = mtip.offsetWidth, hh = mtip.offsetHeight;
    const x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    let y = r.top - hh - 8; if (y < 8) y = r.bottom + 8;
    mtip.style.left = Math.round(x) + 'px'; mtip.style.top = Math.round(y) + 'px';
  }
  function tipPaintOff() { if (mtip) { mtip.classList.remove('on'); mtip.setAttribute('aria-hidden', 'true'); } }
  function mapTipOff(M) { if (M) M.tipFor = null; tipPaintOff(); }
  ui.mapTip = () => (mtip && mtip.classList.contains('on') ? { head: $('b', mtip).textContent, sub: $('.tt-t', mtip).textContent, more: $('.tt-m', mtip).textContent } : null); // (tests)
  // round 33 (Roy: map labels hard to read): where names fall on one another, the more important one keeps its name (the
  // next goal or a tracked quest, then cities, towns, villages, then the rest) and the other's name waits for a hover or a
  // closer zoom. Roy 06.11: a name keeps off the icons too: one that would cover another icon goes over its own icon
  // instead (.lbup), or beside it (.lbr, .lbl: right first), and if those cover one as well it waits for a hover (the goal's
  // too: the banner on top names it).
  // A place's name only keeps off the quests and the other places; the goal's name (and a cave's) off every icon.
  // Boxes from the markers' own positions (apply, mapArrange) and each label's size; no icon moves for a name.
  const MAP_RANK = (e) => (e.classList.contains('next') || e.classList.contains('tracked') ? 0 : e.classList.contains('beacon') ? 0.5 : e.classList.contains('t-city') ? 1 : e.classList.contains('t-town') ? 2 : e.classList.contains('place') ? 3 : 4);
  function mapDeclutter(M) {
    const items = [], icons = M.icons || [];
    for (const e of M.els) {
      const lb = e._lb ?? (e._lb = e.querySelector(':scope > .lb') || false); if (!lb || e._x == null) continue;
      if (lb.classList.contains('lbup') || lb.classList.contains('lbr') || lb.classList.contains('lbl')) lb.classList.remove('lbup', 'lbr', 'lbl');
      const w = lb.offsetWidth, hh = lb.offsetHeight; if (!w) { lb.classList.remove('lbx'); continue; }
      if (e._x < -w || e._y < -60 || e._x > M.vw + w || e._y > M.vh + 60) continue;
      const x0 = e._x - w / 2, y0 = e._y + lb.offsetTop - e.offsetHeight / 2, up = e._y - (e.classList.contains('beacon') ? 32 : 18) - hh, sd = e.classList.contains('beacon') ? 34 : Math.round(16 * (M.mks || 1)) + 6, ym = e._y - hh / 2;
      if (lb._sd !== sd) { lb._sd = sd; lb.style.setProperty('--lbo', sd + 'px'); }
      items.push({ e, lb, r: MAP_RANK(e), bs: [[x0, y0, x0 + w, y0 + hh], [x0, up, x0 + w, up + hh], [e._x + sd, ym, e._x + sd + w, ym + hh], [e._x - sd - w, ym, e._x - sd, ym + hh]] });
    }
    items.sort((a, b) => a.r - b.r);
    const kept = [];
    const onLb = ([a0, b0, a1, b1]) => kept.some((k) => a0 < k[2] + 3 && a1 + 3 > k[0] && b0 < k[3] + 1 && b1 + 1 > k[1]);
    const onIcon = ([a0, b0, a1, b1], e, all) => icons.some((q) => q.e !== e && (all || q.big) && (!e._m?.beacon || q.e._m?.beacon) && a0 < q.b[2] && a1 > q.b[0] && b0 < q.b[3] && b1 > q.b[1]);
    for (const it of items) {
      const all = it.r === 0 || it.r === 4; // (a place's name may lie over a cave, a shop or V's arrow in her town; never over a quest or a place)
      let i = it.bs.findIndex((b) => !onLb(b) && !onIcon(b, it.e, all));
      it.lb.classList.toggle('lbx', i < 0); it.lb.classList.toggle('lbup', i === 1); it.lb.classList.toggle('lbr', i === 2); it.lb.classList.toggle('lbl', i === 3);
      if (i >= 0) kept.push(it.bs[i]);
    }
  }
  function placePop() {
    const M = map, e = M.els.find((x) => x._m === M.popFor); if (!e) return hidePop();
    const [ux, uy] = M.at(e._uv[0], e._uv[1]);
    const x = e._x ?? ux, y = e._y ?? uy; // (where it is drawn: mapArrange may have stepped it aside)
    const pw = M.pop.offsetWidth, ph = M.pop.offsetHeight;
    let left = clamp(x - pw / 2, 6, M.vw - pw - 6), top = y - ph - 30;
    if (top < 6) top = y + 28;
    M.pop.style.transform = `translate(${left.toFixed(0)}px,${top.toFixed(0)}px)`;
  }
  function showPop(m, e) {
    const M = map; if (!M) return;
    const kind = mkKind(m), known = mkKnown(m);
    const canTravel = kind === 'waystone' && known && !!M.opts.onPick;
    const ch = m.next ? chapterOf(m) : '';
    const tp = mkTip(m, kind), host = M.els.find((x) => x._m === m), fl = host ? foldList(host) : '';
    mapTipOff(M);
    M.pop.innerHTML = `<div class="pophead">${ico(MK_ICON[kind], 2)}<div><b>${esc(tp.head)}</b><small>${esc(tp.sub || t(UI.mk[kind]))}</small></div></div>
      ${fl ? `<p class="more">${esc(fmt(t(UI.mkTip.more), { list: fl }))}</p><button type="button" class="slab zm">${ico('target', 2)}<span>${tx(UI.zoomIn)}</span></button>` : ''}
      ${m.next ? `<p class="nextline">${ico('gstar', 1)}<span>${esc(ch ? ch + ' · ' + t(UI.nextDest) : t(UI.nextDest))}</span></p>` : ''}
      ${m.text ? `<p>${tx(m.text)}</p>` : ''}${m.sub && /^q/.test(kind) ? `<p>${esc(m.sub)}</p>` : ''}
      ${kind === 'waystone' ? (canTravel ? `<button type="button" class="slab go">${ico('waystone', 2)}<span>${tx(UI.travelTo)}</span>${M.opts.travelCost ? `<span class="coin tcost"><i class="tic" ${iconAttr(M.opts.travelCost.icon, M.opts.travelCost.id, 'diamond')}></i><b>${esc(M.opts.travelCost.n)}</b><span class="sr">${tx(M.opts.travelCost.name)}</span></span>` : '' /* Roy 19.11: fast travel's price, the shops' coin chip */}</button>` : (!known ? `<p class="dim">${tx(UI.notAttuned)}</p>` : ''))
        : !known ? `<p class="dim">${tx(UI.notVisited)}</p>` : ''}`;
    M.pop.classList.remove('hidden'); M.popFor = m; placePop();
    const zm = $('.zm', M.pop);
    if (zm && host) zm.onclick = () => { hidePop(); M.zoomAt?.(host._x, host._y, 2.2); };
    const go = $('.go', M.pop);
    if (go) { go.onclick = () => { play('fast_travel'); M.opts.onPick?.(m.id, m); }; setTimeout(() => go.focus(), 20); }
  }
  function hidePop() { if (!map) return; map.pop.classList.add('hidden'); map.popFor = null; }
  ui.refreshMap = (opts = {}) => {
    const M = map; if (!M) return;
    const imgChanged = opts.image && opts.image !== M.opts.image;
    Object.assign(M.opts, opts);
    if (imgChanged) loadMapImage(M).then(() => { M.layout(); M.clampView(); M.apply(); });
    else if ('fog' in opts) drawFog(M);
    if ('player' in opts) M.showXZ?.();
    if ('markers' in opts || 'player' in opts) { renderMarkers(M); renderLegend(M); if (M.popFor) hidePop(); }
  };
  // nopause (Roy 26.10): the game runs on under the map, so her arrow follows her (main.js, a few times a second). Only the
  // arrow moves: the pins, an open pop-up and the view stay as they are
  ui.mapPlayer = (p) => {
    const M = map, e = M?.playerEl; if (!e || !e.isConnected || !p) return;
    const a = p.angle ?? p.facing ?? Math.PI, was = e._m;
    M.opts.player = p; e._m = p; e._uv = toUV(p);
    if (!was || Math.round(was.x) !== Math.round(p.x) || Math.round(was.z) !== Math.round(p.z)) M.showXZ?.();
    [e._x, e._y] = M.at(e._uv[0], e._uv[1]);
    e.style.transform = `translate(${e._x.toFixed(1)}px,${e._y.toFixed(1)}px)`;
    if (e._a !== a) { e._a = a; const pa = e._pa ?? (e._pa = e.querySelector('.pa')); if (pa) pa.style.transform = `rotate(${(Math.PI - a + VIEW_YAW).toFixed(3)}rad)`; }
  };
  ui.mapLook = (x, y) => {
    const M = map; if (!M || M.held?.()) return false;
    let el = null;
    try { el = document.elementFromPoint(x, y); } catch { return false; }
    return !!el && M.view.contains(el);
  };
  ui.closeMap = () => {
    const M = map; if (!M) return;
    play('map_close');
    window.removeEventListener('resize', M.onResize); cancelAnimationFrame(M.raf);
    mapTipOff(M); M.el.remove(); map = null; ui.mapOpen = false;
    if (M.prevFocus && M.prevFocus.isConnected && M.prevFocus !== document.body) M.prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
  };

  // =====================================================================================
  // inventory
  // =====================================================================================
  let inv = null;
  let eqD = null, eqCb = {}; // round 33 INV: the last satchel data and callbacks, for the preview's worn slots while the satchel is closed
  ui.invOpen = false;
  // BETA ONLINE trade (Roy 31.10): while a trade is open the trade window sets ui.invHook (js/online/trade.js), and the satchel
  // works with it: { dock(el, book) after the satchel opens (it stands beside the trade window), zones() the elements a card may
  // be dropped on (lit while dragging), target(el, e) -> {el, ok} for a card dragged over el, drop(e, target, ev) for one let go
  // there, act(e, ev) -> true when a double-click / Enter / right-click on a card was taken (added to the offer), closed() after the
  // satchel closes }.
  ui.invHook = null;
  // round 33 (Roy's spec §15): the equipment lives in three sections, Weapons (shields among them: a shield is a hand's
  // equipment), Armor (helmet, full-body armor, boots, wings) and Use (Roy 28.10: the mounts and the usable things); Items and Quests. The skills
  // left the satchel for a window of their own (K, ui.openSkills); the 3D character preview is a window of its own too (§16).
  const TABS = [
    { id: 'weapons', icon: 'sword', label: UI.tabWeapons },
    { id: 'gear', icon: 'helm', label: IX.armor },
    { id: 'use', icon: 'potion', label: IX.use }, // Roy 28.10: the Mounts section became Use: the mounts, the potions and everything else she can use
    { id: 'items', icon: 'amphora', label: UI.tabItems },
    // inv156 (Roy 13.11: "the QUEST section can go from the INVENTORY, there is no need for it"): no Quests tab; the quest log (U) stays
  ];
  const TAB_ALIAS = { equipment: 'weapons', weapon: 'weapons', shield: 'weapons', shields: 'weapons', item: 'items', quest: 'quests', armor: 'gear', armour: 'gear', head: 'gear', neck: 'gear', amulets: 'gear', helmets: 'gear', body: 'gear', feet: 'gear', boots: 'gear', back: 'gear', wings: 'gear', mount: 'use', mounts: 'use', horse: 'use', horses: 'use', potion: 'use', potions: 'use', consumable: 'use', consumables: 'use', usable: 'use', scroll: 'use', scrolls: 'use' };
  const copyData = (D = {}) => ({
    ...D,
    weapons: (D.weapons || []).map((w) => ({ ...w })),
    items: (D.items || []).map((w) => ({ ...w })),
    skills: (D.skills || []).map((w) => ({ ...w })),
    quests: (D.quests || []).map((w) => ({ ...w })),
    gear: (D.gear || []).map((w) => ({ ...w })),
    equippedGear: { ...(D.equippedGear || {}) },
    setStatus: (D.setStatus || []).map((s) => ({ ...s })),
    slots: D.slots ? [...D.slots] : null,
    keys: D.keys ? [...D.keys] : null, bindKeys: !!D.bindKeys,
  });
  ui.openInventory = (opts = {}) => {
    if (/^skills?$/.test(opts.tab || '')) { ui.onOpenSkills?.(); return; } // the skills have their own window now (K)
    if (inv) { ui.refreshInventory(opts.data, opts.tab); Object.assign(inv.cb, pickCbs(opts)); return; }
    const to0 = performance.now(); try { openInv0(opts); } finally { perfAdd('open', to0); }
  };
  const openInv0 = (opts) => {
    play('inv_open');
    const prevFocus = document.activeElement;
    // v31b (Roy's choice, option 4 "Side Satchel"): a slim drawer; nopause (Roy 26.10): fixed in the middle of the screen, the
    // world in sight around it and running on (style.css). On top her small figure with the seven worn places, then the five
    // section icons and a tight grid of item icons; everything about an item is on its hover card, over the world.
    const el = h(`<div id="inventory" class="overlay invov" role="dialog" aria-modal="true" aria-labelledby="invttl">
      <aside class="invbook" tabindex="-1">
        <div class="invhead">
          <h2 id="invttl">${tx(IX.satchel)}</h2><span class="who"></span><span class="purse" role="status"></span><kbd class="ikey" title="${tx(IX.keyTip)}"></kbd>
          <button type="button" class="x" aria-label="${tx(UI.close)}" title="${tx(UI.close)}">${ico('close', 2)}</button>
        </div>
        <div class="invstats"></div>
        <div class="tabs" role="tablist" aria-label="${tx(IX.satchel)}">
          ${TABS.map((tb) => `<button type="button" role="tab" class="tab" id="tab-${tb.id}" data-tab="${tb.id}" aria-controls="invpane" aria-selected="false" tabindex="-1" title="${tx(tb.label)}">${ico(tb.icon, 2)}<span class="tl">${tx(tb.label)}</span><small class="tn" dir="ltr"></small></button>`).join('')}
        </div>
        <div class="invpane scrolly" id="invpane" role="tabpanel"></div>
        <div class="invfoot"></div>
        <button type="button" class="pvtg" aria-controls="invside" aria-expanded="false">${ico('figure', 2)}<svg class="pvchev" viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"/></svg></button>
        <section class="invside" id="invside" aria-labelledby="invsidettl"><h3 id="invsidettl">${tx(IX.pvTitle)}</h3><div class="pvslot"></div></section>
      </aside></div>`);
    root.appendChild(el);
    inv = { el, book: $('.invbook', el), pane: $('.invpane', el), tab: TAB_ALIAS[opts.tab] || opts.tab || 'weapons', data: copyData(opts.data), cb: pickCbs(opts), sel: {}, prevFocus, cur: null };
    eqD = inv.data; eqCb = inv.cb;
    if (!TABS.some((x) => x.id === inv.tab)) inv.tab = 'weapons';
    ui.invOpen = true;
    $('.x', el).onclick = () => ui.closeInventory();
    $('.pvtg', el).onclick = () => { sfx('ui'); setSide(!pv.side); };
    inv.book.classList.add('pvinst'); pv.opening = true; setSide(sideSaved(), true); pv.opening = false;
    el.addEventListener('pointerdown', (e) => { if (e.target === el) ui.closeInventory(); }); // a click on the world beside it closes it
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    const tabs = $$('.tab', el);
    tabs.forEach((b) => b.addEventListener('click', () => { if (inv.tab !== b.dataset.tab) { inv.tab = b.dataset.tab; sfx('ui'); renderInv(); } }));
    $('.tabs', el).addEventListener('keydown', (e) => {
      const i = tabs.indexOf(document.activeElement); if (i < 0) return;
      let n = null;
      if (e.key === 'ArrowRight') n = i + 1; else if (e.key === 'ArrowLeft') n = i - 1;
      else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = tabs.length - 1;
      else if (e.key === 'ArrowDown') { const c = $('.bcell[data-k], .qrow', inv.pane); if (c) { e.preventDefault(); c.focus(); } return; }
      if (n == null) return;
      e.preventDefault(); n = (n + tabs.length) % tabs.length; inv.tab = tabs[n].dataset.tab; renderInv(); tabs[n].focus();
    });
    // (Tab is the game's satchel key, so the keys walk the drawer: from the drawer itself an arrow enters its sections, Down its bag)
    inv.book.addEventListener('keydown', (e) => {
      if (e.target !== inv.book || !/^Arrow/.test(e.key)) return;
      e.preventDefault();
      if (e.key === 'ArrowDown') $('.bcell[data-k], .qrow', inv.pane)?.focus(); else $(`.tab[data-tab="${inv.tab}"]`, el)?.focus();
    });
    $('.purse', el).addEventListener('click', (e) => { if (e.target.closest('.pdrop')) coinAsk(); }); // coins171: the coin by the number
    wireGrid();
    renderInv();
    // dragall (Roy 19.11: "all the windows in the game can be moved"): the satchel is a window like the others (winmgr.js),
    // dragged by its head; it opens where it always did (or where she last dragged it, within 10 minutes). Docked beside a shop
    // or the trade window it moves with that window: its head then drags the pair (shopdock.js, trade.js hand it to the host).
    inv.book.style.position = 'fixed'; // (the very place it had in its full-screen backdrop; winmgr keeps its own size)
    const docked = () => el.classList.contains('shopdock') || el.classList.contains('trading');
    inv.win = makeDraggable(inv.book, { id: 'inventory', handle: $('.invhead', el), layer: el, canDrag: () => !docked(),
      onMove: () => { if (!inv) return; const was = inv.moved; inv.moved = true; if (!was || pv.side) sidePlace(); } });
    { let was = false; new MutationObserver(() => { const d = docked(); if (was && !d && inv?.el === el) { inv.moved = false; inv.win.restore(); sidePlace(); } was = d; }).observe(el, { attributes: true, attributeFilter: ['class'] }); }
    ui.invHook?.dock?.(el, inv.book);
    if (!docked()) inv.win.restore();
    requestAnimationFrame(() => { sidePlace(); requestAnimationFrame(() => inv?.book.classList.remove('pvinst')); });
    if (!opts.noFocus) setTimeout(() => inv?.book.focus({ preventScroll: true }), 30); // (the drawer takes the keys: an arrow reaches its sections, no ring drawn until then)
    ui.tip('satchel', UI.tips.satchel); ui.tip('tab_' + inv.tab, UI.tips['tab_' + inv.tab]);
  };
  const pickCbs = (o) => ({ onDiscard: o.onDiscard, onEquip: o.onEquip, onUnequip: o.onUnequip, onEquipGear: o.onEquipGear, onEquipOff: o.onEquipOff, onUse: o.onUse, onAssignSkill: o.onAssignSkill, onBindSkill: o.onBindSkill, onBindItem: o.onBindItem, onKeys: o.onKeys, onTrack: o.onTrack, onToss: o.onToss, tossInfo: o.tossInfo, onBuyRow: o.onBuyRow });
  ui.refreshInventory = (data, tab) => {
    if (data) { eqD = copyData(data); if (inv) inv.data = eqD; }
    if (!inv) return;
    if (tab) inv.tab = TAB_ALIAS[tab] || tab;
    if (!TABS.some((x) => x.id === inv.tab)) inv.tab = 'weapons'; // (inv156: a tab that is no more, such as quests)
    renderInv(true);
  };
  ui.closeInventory = () => {
    if (!inv) return;
    play('inv_close');
    const pf = inv.prevFocus;
    itemTipHide(); cfmClose();
    pvShow(false); // (her figure goes with the drawer, kept for the next opening)
    if (pvR) pvR.state.zoom = 1; // invpreview (Roy 19.11): the zoom always resets when the satchel closes
    removeEventListener('resize', onSideResize);
    inv.win?.destroy(); inv.el.remove(); inv = null; ui.invOpen = false;
    ui.invHook?.closed?.(); // (trading: the trade window's Satchel button shows)
    if (pf && pf.isConnected && pf !== document.body) pf.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
  };
  // the drawer's head (VAL, her level, the satchel's key) and her numbers under her figure
  function renderHead() {
    const D = inv.data, lvl = heroLvl(), S = { ...st, ...(D.stats || {}), ...(D.hero || {}) };
    $('.who', inv.el).innerHTML = `<b>${tx(D.name ?? HERO_NAME)}</b>${ui.noLevels ? '' : `<span>${tx(UI.level)} <span class="num" dir="ltr">${esc(lvl)}</span></span>`}`; // (Roy 05.12: no level in the campaign)
    const k = actionKey('inventory', true), kb = $('.ikey', inv.el); kb.textContent = k || ''; kb.hidden = !k || input.touch;
    // Roy 27.10 (#10): "the INVENTORY needs to show how much money you have": her drachmas, with the coin, in the satchel's head
    { const c = (D.items || []).find((x) => x.id === 'drachma'), n = c?.count || 0, nm = t(L('דרכמות', 'drachmas'));
      $('.purse', inv.el).innerHTML = `${inv.cb.onToss ? `<button type="button" class="pdrop" title="${tx(IX.coinTip)}" aria-label="${tx(IX.coinTip)}">` : ''}<i class="tic" ${iconAttr(c?.icon, 'drachma', 'diamond')} aria-hidden="true"></i>${inv.cb.onToss ? '</button>' : ''}<b dir="ltr">${esc(n.toLocaleString('en-US'))}</b><span class="sr">${esc(nm)}</span>`;
      $('.purse', inv.el).title = `${n} ${nm}`; }
    const { m } = wornMap(), L0 = loadoutOf(m.main, m.shield && !m.shield.both ? m.shield : null, lvl);
    const sum = (k2) => Object.values(m).reduce((s, e) => s + (e && !e.both ? +e.info?.stats?.[k2] || 0 : 0), 0);
    // Roy 09.11 (weapon stats): Attack, Speed and Crit as the plain numbers of the cards (a bow with no arrows worn: its weak own Attack)
    const sumR = (k2) => Object.values(m).reduce((a, e) => a + (e && !e.both ? +e.info?.rated?.[k2] || 0 : 0), 0), mR = m.main?.info?.rated, arrOn = entriesOf('weapons').some((e) => e.cat === 'arrows' && e.eq);
    const atk = mR?.bow ? (arrOn ? mR.combined : mR.alone) : L0.power != null ? Math.round(L0.power) : null;
    $('.invstats', inv.el).innerHTML = [[WS.attack, atk != null ? String(atk) : '—'], [IX.stat.defense, fmtStat('defense', sum('defense'), true)], [WS.speed, String(sumR('speed'))], [WS.crit, String(sumR('crit'))], [IX.hpShort, S.maxHp != null ? String(Math.round(S.maxHp)) : '—']]
      .map(([l, v]) => `<span>${tx(l)}<b dir="ltr">${esc(v)}</b></span>`).join('');
    // each section's icon; the open one says its name, the others how many things are in them
    const cnt = { weapons: () => bagOf('weapons').length, gear: () => bagOf('gear').length, use: () => useBag().length, items: () => itemsBag().length, quests: () => D.quests.filter((q) => !q.done).length };
    for (const b of $$('.tab', inv.el)) $('.tn', b).textContent = b.dataset.tab === inv.tab ? '' : cnt[b.dataset.tab]();
  }
  function renderInv(keepScroll) {
    if (!inv) return;
    const tr0 = performance.now(); try { renderInv0(keepScroll); } finally { perfAdd('inv', tr0); }
  }
  function renderInv0(keepScroll) {
    itemTipHide(); cfmClose();
    const sc = keepScroll ? inv.pane.scrollTop : 0;
    $$('.tab', inv.el).forEach((b) => { const on = b.dataset.tab === inv.tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    inv.pane.setAttribute('aria-labelledby', 'tab-' + inv.tab);
    inv.el.dataset.tab = inv.tab;
    renderHead();
    ({ weapons: () => renderEquip('weapons'), gear: () => renderEquip('gear'), use: renderUse, items: renderItems, quests: renderQuests })[inv.tab]();
    if (ui.tipSeen?.('satchel') && UI.tips['tab_' + inv.tab]) ui.tip('tab_' + inv.tab, UI.tips['tab_' + inv.tab]); // each tab explains itself once
    inv.pane.scrollTop = sc;
    pdRender();
  }
  // an empty bag: the grid's places stay drawn, a quiet line over them
  const emptyBag = (lab = UI.nothing) => `<div class="emptybag"><b>${tx(lab)}</b><small>${tx(IX.emptyHint)}</small></div>`;
  // the bag's empty places: Roy 29.10, the tab's free slots (rows of 8: 48 at first, up to 96 bought), whole rows; a tab
  // without slots (none in the data) keeps four rows at least
  const SAT_ROW = 8;
  const voids = (n) => { const B = curD().bag?.[inv?.tab]; const want = B ? Math.max(n, n + Math.max(0, B.cap - B.used)) : Math.max(SAT_ROW * 4, n); return '<span class="bcell void" aria-hidden="true"></span>'.repeat(Math.ceil(want / SAT_ROW) * SAT_ROW - n); };
  // the tab's foot of slots (Roy 29.10): used / all, and the next row to buy (asked first, in place)
  const satFmt = (s, o) => Object.entries(o).reduce((a, [k, v]) => a.split('{' + k + '}').join(v), t(s));
  function bagRow() {
    const B = curD().bag?.[inv?.tab]; if (!B) return '';
    const full = B.used >= B.cap, num = (x) => Number(x).toLocaleString('en-US');
    return `<div class="ibagrow${full ? ' full' : ''}"><span class="islots" dir="auto">${esc(satFmt(SATX.slots, { n: num(B.used), c: num(B.cap) }))}</span>${B.next != null ? `<button type="button" class="ibuy" data-tab="${inv.tab}">${esc(satFmt(SATX.buy, { p: num(B.next) + ' ₯' }))}</button>` : `<span class="imax">${esc(satFmt(SATX.maxed, { c: num(B.cap) }))}</span>`}</div>`;
  }
  function bindBagRow() {
    const b = $('.ibuy', inv.pane); if (!b) return;
    b.onclick = () => {
      const tab = inv.tab, B = curD().bag?.[tab]; if (!B || B.next == null || !inv.cb.onBuyRow) return;
      cfmClose(); itemTipHide();
      const box = h(`<div class="icfm" role="alertdialog" aria-label="${esc(satFmt(SATX.buy, { p: B.next }))}"><p>${esc(satFmt(SATX.buyQ, { tab: t(SAT_TAB[tab]), p: Number(B.next).toLocaleString('en-US') }))}</p>
        <div class="cb"><button type="button" class="drop">${tx(SATX.buyYes)}</button><button type="button" class="keep">${tx(SATX.buyNo)}</button></div></div>`);
      inv.book.appendChild(box);
      const br = inv.book.getBoundingClientRect(), a = b.getBoundingClientRect();
      box.style.top = Math.round(Math.max(8, Math.min(a.top - box.offsetHeight - 6, br.bottom - box.offsetHeight - 8) - br.top)) + 'px';
      const back = () => { cfmClose(); if (b.isConnected) b.focus({ preventScroll: true }); };
      $('.keep', box).onclick = back;
      $('.drop', box).onclick = async () => { cfmClose(); if (!inv) return; const r = await inv.cb.onBuyRow(tab); if (r?.ok) sfx('ui'); };
      box.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); back(); } });
      $('.drop', box).focus();
    };
  }
  // round 28 (Roy): every item shows its grade (Masterwork / Heroic, in the rarity's colour) and its minimum level (red above the hero's)
  const gradeTxt = (r) => { const G = GRADES[gradeIndex(r)]; return G.en ? { he: G.he, en: G.en } : UI.rarity.common; };
  const minLvTag = (n, lvl) => (n ? `<span class="minlv${lvl != null && n > lvl ? ' low' : ''}">${esc(reqWord(n) ? t(reqWord(n)) : fmt(t(UI.minLevel), { n }))}</span>` : ''); // (Roy 05.12: the campaign names the chapter: reqword.js)
  ui.minLvTag = minLvTag; ui.gradeTxt = gradeTxt;
  // a second click on the same card within a moment = double-click (mouse or a double tap): round 22 (Roy), it wears (or uses) it
  let lastTap = { id: null, t: 0 };

  // ---- gear bonuses (the pieces' own effects: the line list the detail pane shows) ----
  const BONUS_ORDER = ['power', 'guard', 'block', 'hp', 'mp', 'crit', 'lifesteal', 'hpRegen', 'mpRegen', 'exp', 'speed']; // block: round 23, a shield's
  const BONUS_PCT = new Set(['guard', 'power', 'crit', 'exp', 'lifesteal', 'speed', 'block']);
  const BONUS_ICON = { power: 'sword', guard: 'shield', hp: 'potion', mp: 'potion-mp', crit: 'target', lifesteal: 'drop', hpRegen: 'potion', mpRegen: 'drop', exp: 'star', speed: 'chevrons', ice: 'boots', block: 'shield' };
  // {power:.08, hp:20, mpRegen:.5} -> [{k, num:'+8%', html:'<b>+8%</b> power'}]; fractions under 1 on % stats read as percents
  function bonusLines(g, skip) {
    if (g.bonusText) return (Array.isArray(g.bonusText) ? g.bonusText : [g.bonusText]).map((x) => ({ k: 'text', html: tx(x), up: true }));
    const b = g.bonus || {}, keys = [...BONUS_ORDER, ...Object.keys(b).filter((k) => !BONUS_ORDER.includes(k))];
    const out = [];
    for (const k of keys) {
      if (skip?.has(k)) continue;
      const v = +b[k]; if (!v || !Number.isFinite(v)) continue;
      const sign = v > 0 ? '+' : '−', a = Math.abs(v);
      const num = BONUS_PCT.has(k) ? `${sign}${+(a < 1 ? a * 100 : a).toFixed(1)}%` : /Regen$/.test(k) ? `${sign}${+a.toFixed(2)}/s` : `${sign}${Math.round(a)}`;
      const tpl = UI.bonus[k] ? t(UI.bonus[k]) : `{v} ${k}`;
      out.push({ k, up: v > 0, html: esc(tpl).replace('{v}', `<b class="bn" dir="ltr">${num}</b>`) });
    }
    return out;
  }
  const bonusList = (g, cls = '', skip) => { const L = bonusLines(g, skip); return L.length ? `<ul class="bonus ${cls}">${L.map((l) => `<li class="${l.up ? '' : 'neg'}">${ico(BONUS_ICON[l.k] || 'diamond', 1)}<span>${l.html}</span></li>`).join('')}</ul>` : ''; };

  // ---- equipment entries: one per item a section shows, read through the catalog (catalog.js itemInfo) ----
  let shopD = null, shopData = null; // Roy 08.11: while a shop is open its hover cards read the satchel's data (the worn pieces to compare with)
  const curD = () => shopD || inv?.data || eqD || copyData({}); // the satchel's data, or (satchel closed) the worn-slots window's own copy
  const heroLvl = () => { const D = curD(); return D.level ?? D.hero?.level ?? D.stats?.level ?? st.level ?? 1; };
  const RAR3 = ['normal', 'epic', 'legendary'];
  const rarCls = (r3) => (r3 === 'legendary' ? 'legendary' : r3 === 'epic' ? 'epic' : 'common');
  const catInfo = (id) => { try { return CAT.itemInfo(id) || null; } catch (e) { return null; } };
  const SLOT_CAT = { head: 'helmet', body: 'body', feet: 'boots', back: 'wings', neck: 'amulet', shield: 'shield', mount: 'mount' };
  const ARMOR_CATS = ['helmet', 'body', 'boots', 'wings'];
  const CAT_ICON = { helmet: 'helm', body: 'armor', boots: 'boots', wings: 'chevrons', amulet: 'amulet', mount: 'horse', horse: 'horse', chicken: 'horseshoe', dragon: 'fire' };
  const styleCat = (o) => weaponCat({ W: o, weapon: o.id });
  function mkEntry(o, src, eq) {
    const mount = o.slot === 'mount', info = mount ? null : catInfo(o.id);
    let cat = mount ? 'mount' : info?.weaponType || (src === 'weapon' ? styleCat(o) : null);
    if (!cat) cat = ARMOR_CATS.includes(info?.slot) ? info.slot : SLOT_CAT[o.slot] || 'helmet';
    const rarity = mount ? null : info?.rarity || RAR3[gradeIndex(o.rarity)] || 'normal';
    const req = mount ? (o.legacy ? 0 : o.requiredLevel ?? o.minLevel ?? 1) : info?.reqLevel ?? o.ilvl ?? o.minLevel ?? o.level ?? 1;
    const name = info?.name || o.name, setName = info?.setId ? info.setName : null;
    const fam = info?.family ? famName(info.family) : null;
    const hay = [name, setName, IX.cat[cat], info?.cape ? IX.cat.cape : null, info?.flight ? I18N.WING_TEXT.flight : info?.flight === false ? I18N.WING_TEXT.small : null, fam, rarity && IX.rar[rarity], info && !info.setId ? IX.standalone : null, o.species, o.speciesName, mount ? (o.owned === false ? IX.notOwned : IX.owned) : null]
      .filter(Boolean).map((x) => (typeof x === 'string' ? x : `${x.he || ''} ${x.en || ''}`)).join(' ').toLowerCase();
    return { k: src + ':' + o.id, id: o.id, o, src, info, cat, rarity, req, locked: !!o.locked || req > heroLvl(), weak: o.weak || null, eq: !!eq, setId: info?.setId || null, setName, name, hay, species: o.species || null, unowned: mount && o.owned === false };
  }
  const famName = (f) => { const F = CAT.FAMILIES?.[f]; return F?.name || (typeof f === 'string' ? f.replace(/^\w/, (c) => c.toUpperCase()) : f); };
  const gearEqId = (slot, D = curD()) => { const v = D.equippedGear?.[slot]; return (v && typeof v === 'object' ? v.id : v) ?? null; };
  function entriesOf(sec, D = curD()) {
    if (sec === 'weapons') {
      const eqW = D.equipped ?? D.weapons.find((w) => w.equipped)?.id;
      return [...D.weapons.map((w) => mkEntry(w, 'weapon', w.id === eqW)), ...D.gear.filter((g) => g.slot === 'shield').map((g) => mkEntry(g, 'gear', gearEqId('shield', D) === g.id))];
    }
    if (sec === 'mounts') { // all nine (mounts.js, vehicles.js mountCollection), owned or not; an older game: the owned ones
      const L0 = D.mounts?.length ? D.mounts.map((m) => ({ ...m, slot: 'mount' })) : D.gear.filter((g) => g.slot === 'mount');
      return L0.map((g) => mkEntry(g, 'gear', g.owned !== false && (gearEqId('mount', D) === g.id || (!gearEqId('mount', D) && !!g.equipped))));
    }
    return D.gear.filter((g) => g.slot !== 'shield' && g.slot !== 'mount' && g.slot !== 'neck').map((g) => mkEntry(g, 'gear', gearEqId(g.slot, D) === g.id));
  }
  // the entry worn in the same place as e (the one a comparison is made against), or null
  function equippedLike(e, all) {
    if (e.src === 'weapon') return all.find((x) => x.src === 'weapon' && x.eq) || null;
    return all.find((x) => x.src === 'gear' && x.eq && x.o.slot === e.o.slot) || null;
  }
  // ---- live numbers: the catalog's final stats (the ones play uses), compared with what is worn in the same place ----
  const STATS = ['power', 'atkSpeed', 'crit', 'defense', 'hp', 'move'];
  const pctLike = (k, v) => (k === 'crit' || k === 'defense' || k === 'move' || k === 'atkSpeed' || (k === 'power' && Math.abs(v) < 1)); // (atkSpeed: the catalog's bonus, a fraction)
  function fmtStat(k, v, sign = false) {
    if (v == null || !Number.isFinite(+v)) return '—';
    v = +v; const s = sign && v > 0 ? '+' : v < 0 ? '−' : '', a = Math.abs(v);
    if (pctLike(k, v)) { const p = a <= 1.5 ? a * 100 : a; return `${s || (k === 'power' || k === 'move' || k === 'atkSpeed' ? '+' : '')}${+p.toFixed(p < 10 ? 1 : 0)}%`; }
    if (k === 'hp') return `${s || '+'}${Math.round(a)}`;
    return `${s}${+a.toFixed(a < 10 ? 1 : 0)}`;
  }

  // a set: the pieces worn now, the stage reached and the next threshold (catalog.js setStatus, worked out by main.js from what is worn)
  const SET_T = { 5: [0, 0, 25, 50, 75, 100], 6: [0, 0, 20, 40, 60, 80, 100] };
  function setMeta(id) { const S = CAT.SETS; const m = Array.isArray(S) ? S.find((x) => x.id === id) : S?.[id]; return m || null; }


  const HANDLING = {
    shield: L('יד שמאל: מגן לצד נשק ביד אחת (או, מרמה 100, לצד נשק דו־ידני שנלמד לאחיזה ביד אחת).', 'Off-hand: a shield beside a one-handed weapon (or, from level 100, beside a mastered two-handed weapon).'),
    sword1: L('ביד אחת. אפשר מגן ביד השנייה.', 'One-handed. A shield can go in the other hand.'),
    axe1: L('ביד אחת. אפשר מגן ביד השנייה.', 'One-handed. A shield can go in the other hand.'),
    two: L('דו־ידני: תופס את שתי הידיים. מרמה 100 (שליטה) אפשר לאחוז בו ביד אחת עם מגן, ב־85% מנזק הנשק.', 'Two-handed: occupies both hands. From level 100 (mastery) it can be held in one hand beside a shield, at 85% weapon damage.'),
    dual: L('זוג תואם: להב בכל יד, תופס את שתי הידיים. נספר כפריט אחד בתיק וכשני חלקים בסט.', 'A matched pair: one in each hand, occupying both hands. One item in the satchel, two pieces toward its set.'),
  };
  const handlingOf = (e) => e.info?.handling || (e.cat === 'shield' ? HANDLING.shield : /2$/.test(e.cat) ? HANDLING.two : /^dual/.test(e.cat) ? HANDLING.dual : HANDLING[e.cat] || null);
  // ---- the hands (dual-wield addendum §7): a matched pair, a mastered two-hander, a shield; and the whole loadout compared ----
  const MLV = () => CAT.MASTERY_LEVEL ?? 100, MDMG = () => CAT.MASTERY_DMG ?? .85;
  const isTwo = (c) => /2$/.test(c || ''), isPair = (c) => /^dual/.test(c || '');
  const shieldOk = (main, lvl) => (!main ? true : isPair(main.cat) ? false : isTwo(main.cat) ? lvl >= MLV() : true);
  const IMPACT_TXT = { axe2: L('מכות כבדות שמטלטלות את האויב.', 'Heavy blows that stagger.'), spear2: L('טווח ארוך: דקירות ששומרות על מרחק.', 'Long reach: thrusts that keep foes at a distance.'), sword2: L('קשתות רחבות שפוגעות בכמה אויבים.', 'Wide arcs that catch several foes.') };
  // a mount (mounts.js record): how it moves, where it comes from, what it gives
  function mountBlock(e, compact) {
    if (e.cat !== 'mount') return '';
    const o = e.o, M = o.movementConfig || {}, sp = (v) => (v != null ? (+v).toFixed(v < 10 ? 1 : 0) : '—');
    const rows = [[IX.mWalk, M.walk], [IX.mGallop, M.gallop], [IX.mSprint, M.sprint]].filter(([, v]) => v != null)
      .map(([l, v]) => `<div class="strow"><span class="sl">${tx(l)}</span><span class="sv" dir="ltr">${sp(v)} m/s</span></div>`).join('');
    const tags = [o.flying ? IX.mFly : null, M.waterWalk ? IX.mWater : null].filter(Boolean).map((x) => `<li>${tx(x)}</li>`).join('');
    return `${rows ? `<div class="stbl compact">${rows}</div>` : ''}<div class="hands mbox"><span class="hh">${ico('horse', 1)}${tx(o.speciesName || IX.cat.mount)}</span><ul>
      ${tags}${o.bonusText ? `<li>${tx(o.bonusText)}</li>` : ''}${o.source && (!compact || e.unowned) ? `<li><b>${tx(IX.mSource)}:</b> ${tx(o.source)}</li>` : ''}
      ${e.unowned ? `<li class="warn">${tx(IX.notOwned)}</li>` : e.locked ? `<li class="warn">${esc(needTx(e.req))}</li>` : ''}</ul></div>`;
  }
  function handsBlock(e, all, compact) {
    const c = e.cat, I = e.info || {}, lvl = heroLvl(), out = [];
    const wl = UI_HANDS.lines?.(e, lvl); // (WEAPONS 200: its own rules, in place of today's lines)
    if (wl) return `<div class="hands"><span class="hh">${ico(c === 'shield' ? 'shield' : 'sword', 1)}${tx(IX.hands)}</span><ul>${wl.map((l) => `<li>${l.cls ? `<b class="${l.cls}">${tx(l.t)}</b>` : tx(l.t)}</li>`).join('')}</ul></div>`;
    if (isPair(c)) {
      out.push(tx(IX.pairBoth), `<b class="warn">${tx(IX.pairNoShield)}</b>`);
      if (!compact) out.push(tx(IX.pairStats));
      out.push(tx(c === 'dualAxe' ? IX.pairAxe : IX.pairSword));
    } else if (isTwo(c)) {
      const pw = I.stats?.power;
      out.push(tx(IX.twoNormal), esc(fmt(t(IX.twoMastery), { n: MLV(), p: Math.round(MDMG() * 100), v: pw != null ? fmtStat('power', pw * MDMG()) : '—' })));
      out.push(lvl >= MLV() ? `<b class="ok">${tx(IX.masteryOn)}</b>` : esc(fmt(t(IX.masteryOff), { n: MLV(), l: lvl })));
      if (IMPACT_TXT[c]) out.push(tx(IMPACT_TXT[c]));
    } else if (c === 'shield') {
      out.push(esc(fmt(t(IX.shieldWith), { n: MLV() })));
      const m = all?.find((x) => x.src === 'weapon' && x.eq); if (m && !shieldOk(m, lvl)) out.push(`<b class="warn">${tx(IX.shieldUnusable)}</b>`);
    } else { const h = handlingOf(e); if (h) out.push(tx(h)); }
    const reach = I.reach ?? e.o?.reach, tempo = I.tempo;
    if (e.src === 'weapon' && (reach != null || tempo != null)) out.push(`<span dir="ltr">${esc(fmt(t(IX.reachT), { r: reach != null ? (+reach).toFixed(1) : '—', t: tempo != null ? '×' + (+tempo).toFixed(2) : '—' }))}</span>`);
    if (!out.length) return '';
    return `<div class="hands"><span class="hh">${ico(c === 'shield' ? 'shield' : 'sword', 1)}${tx(IX.hands)}</span><ul>${out.map((l) => `<li>${l}</li>`).join('')}</ul></div>`;
  }
  // what the two hands hold together: power after the grip, attack rate (the weapon's own, as play uses it), crit, the shield's share
  function loadoutOf(main, shield, lvl) {
    const ok = !!shield && shieldOk(main, lvl), sh = ok ? shield : null;
    const grip = main && isTwo(main.cat) && sh ? MDMG() : 1;
    const ms = main?.info?.stats || {}, ss = sh?.info?.stats || {};
    const power = ms.power != null ? +ms.power * grip : null;
    const rate = main ? (main.o?.speed ?? (main.info?.tempo != null ? main.info.tempo * (1 + (+ms.atkSpeed || 0)) : null)) : null;
    const block = sh ? (sh.info?.block ?? sh.o?.bonus?.block ?? null) : null;
    const wn = main ? t(main.name) : '', sn = sh ? t(sh.name) : '';
    const cfg = !main ? t(IX.cfgBare) : !sh ? fmt(t(IX.cfgNoShield), { w: wn }) : isTwo(main.cat) ? fmt(t(IX.cfgMastery), { w: wn, s: sn }) : fmt(t(IX.cfgOne), { w: wn, s: sn });
    const LD = main?.info?.loadout, dpsC = LD ? (grip !== 1 ? LD.dpsMastery : LD.dps) ?? null : null; // the catalog's cadence-true figure
    return { power, rate, dpsC, dps: power != null && rate != null ? power * rate : null, crit: (+main?.info?.rated?.crit || 0) + (+sh?.info?.rated?.crit || 0), def: sh ? +ss.defense || 0 : 0, block: block || 0, hp: sh ? +ss.hp || 0 : 0, cfg, dropped: shield && !ok ? shield : null };
  }
  function loadoutCmp(e, all, compact) {
    if (e.eq || !(e.src === 'weapon' || e.cat === 'shield')) return '';
    const lvl = heroLvl(), m0 = all.find((x) => x.src === 'weapon' && x.eq) || null, s0 = all.find((x) => x.cat === 'shield' && x.eq) || null;
    const A = loadoutOf(m0, s0, lvl), B = e.src === 'weapon' ? loadoutOf(e, s0, lvl) : loadoutOf(m0, e, lvl);
    const sus = A.dpsC != null && B.dpsC != null; if (sus) { A.dps = A.dpsC; B.dps = B.dpsC; } // both catalog weapons: compare what combat really deals
    const F = { power: (v) => (v == null ? '—' : (+v).toFixed(v < 100 ? 1 : 0)), rate: (v) => (v == null ? '—' : '×' + (+v).toFixed(2)), dps: (v) => (v == null ? '—' : (+v).toFixed(v < 100 ? 1 : 0)),
      crit: (v) => String(Math.round(v || 0)), def: (v) => fmtStat('defense', v), block: (v) => fmtStat('crit', v), hp: (v) => (v ? '+' + Math.round(v) : '0') };
    const LAB = { power: IX.ldPower, rate: IX.ldRate, dps: sus ? IX.ldDpsS : IX.ldDps, crit: IX.ldCrit, def: IX.ldDef, block: IX.ldBlock, hp: IX.ldHp };
    const rows = Object.keys(F).filter((k) => !(k === 'def' || k === 'block' || k === 'hp') || A[k] || B[k]).map((k) => {
      const a = A[k], b = B[k], d = a != null && b != null ? b - a : 0, eps = k === 'rate' ? .005 : k === 'crit' ? .5 : k === 'def' || k === 'block' ? .0005 : .05;
      const delta = Math.abs(d) > eps ? `<em class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}</em>` : '';
      return `<div class="strow"><span class="sl">${tx(LAB[k])}</span><span class="sc" dir="ltr">${F[k](a)}</span><span class="sa">→</span><span class="sv" dir="ltr">${F[k](b)}</span><span class="sd" dir="ltr">${delta}</span></div>`;
    }).join('');
    return `<div class="ldcmp"><div class="ldh">${tx(IX.loadout)}</div>
      <div class="ldcfg"><span><small>${tx(IX.ldNow)}</small>${esc(A.cfg)}</span><span><small>${tx(IX.ldNew)}</small>${esc(B.cfg)}</span></div>
      <div class="stbl cmp compact">${rows}</div>
      ${B.dropped ? `<p class="warn">${esc(fmt(t(IX.dropsShield), { x: t(B.dropped.name) }))}</p>` : ''}${compact ? '' : `<p class="ldn">${tx(sus ? IX.ldNoteS : IX.ldNote)}</p>`}</div>`;
  }

  // ---- one equipment section (v31b): a tight grid of what is in the bag; what she wears is on her, in the slots above ----
  const SORTS = ['type', 'level', 'rarity'];
  // Roy 28.10: "an option in the inventory to tidy up: a button that sorts by type": the order of each section is kept (this
  // browser); Use and Items start in the order things came (got) until the button groups them
  const SORTBY = { weapons: 'type', gear: 'type', use: 'got', items: 'got' };
  try { const v = JSON.parse(localStorage.getItem('so_invsort') || 'null'); if (v) for (const k in SORTBY) if ((SORTBY[k] === 'got' ? ['got', 'type'] : SORTS).includes(v[k])) SORTBY[k] = v[k]; } catch (e) { /* storage blocked */ }
  const sortSave = () => { try { localStorage.setItem('so_invsort', JSON.stringify(SORTBY)); } catch (e) { /* storage blocked */ } };
  const BAG_WEAPON_ORDER = ['sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe', 'shield']; // (the weapons, then the shields)
  // the bag's order: what she can use first; then by kind (weapons, then shields), the highest level and rarity first; or by
  // level, or by rarity
  function sortBag(L0, sec) {
    const by = sec === 'mounts' ? 'type' : SORTBY[sec] || 'type', cats = sec === 'weapons' ? BAG_WEAPON_ORDER : sec === 'gear' ? ARMOR_CATS : [...new Set(L0.map((e) => e.species))];
    const ci = (e) => { const i = cats.indexOf(sec === 'mounts' ? e.species : e.cat); return i < 0 ? 99 : i; }, ri = (e) => RAR3.indexOf(e.rarity);
    return [...L0].sort((a, b) => (+!!(a.locked || a.unowned) - +!!(b.locked || b.unowned))
      || (by === 'got' ? 0 : by === 'level' ? (b.req - a.req) || (ri(b) - ri(a)) : by === 'rarity' ? (ri(b) - ri(a)) || (b.req - a.req) : (ci(a) - ci(b)) || (b.req - a.req) || (ri(b) - ri(a))));
  }
  const bagOf = (sec) => entriesOf(sec).filter((e) => !e.eq);
  function renderEquip(sec) {
    const all = entriesOf(sec), bag = sortBag(all.filter((e) => !e.eq), sec), lvl = heroLvl();
    inv.cur = { all, byK: new Map(bag.map((e) => [e.k, e])) };
    inv.pane.innerHTML = `<div class="igrid">${bag.map((e) => cellHtml(e, lvl)).join('')}${voids(bag.length)}${bag.length ? '' : emptyBag()}</div>${bagRow()}`;
    bindBagRow(); markSel(); invFoot(bag.length);
  }
  const markSel = () => $$('.bcell[data-k]', inv.pane).forEach((b) => b.classList.toggle('sel', b.dataset.k === inv.sel[inv.tab]));
  // the foot: what a hand does here, the order (equipment), how many
  function invFoot(n) {
    const sec = inv.tab, eqs = sec === 'weapons' || sec === 'gear', bag = sec !== 'quests';
    const f = $('.invfoot', inv.el);
    f.innerHTML = `<span class="fh">${tx(eqs ? IX.hintDrag : sec === 'use' ? IX.tipUse : sec === 'items' ? IX.tipKeep : IX.hintQuests)}</span>
      ${sec === 'use' ? `<button type="button" class="ibind" title="${tx(DX.bindTip)}">${tx(DX.bindBtn)}</button>` : ''}
      ${bag ? `<button type="button" class="itidy" title="${tx(IX.tidyTip)}" aria-pressed="${SORTBY[sec] === 'type'}">${tx(IX.tidy)}</button>` : ''}
      ${eqs && n > 1 ? `<button type="button" class="isort" title="${tx(IX.sortTip)}">${tx(IX.sortBy)}: <b>${tx(IX.sortName[SORTBY[sec]])}</b></button>` : ''}
      <span class="cap">${esc(fmt(t(sec === 'quests' ? IX.nQuests : IX.nItems), { n }))}</span>`;
    const ib = $('.ibind', f); if (ib) ib.onclick = () => { // Roy 09.11: the keyboard / pad way onto the bar: the selected draught goes to the keys window to be put on a key or a slot
      const e = inv.cur?.byK.get(inv.sel[sec]); if (!e || e.kind !== 'item') { sfx('ui'); ui.toast(esc(t(DX.pickFirst)), 2200); return; }
      const p = ui.dndPayload(e), a = ui.barApi?.accept(p, 'N', 0); if (a && !a.ok) { DND.refuse(ib, a.why || DX.refuse); return; }
      sfx('ui'); inv.cb.onBindItem?.(e.id);
    };
    const s = $('.isort', f); if (s) s.onclick = () => { SORTBY[sec] = SORTS[(SORTS.indexOf(SORTBY[sec]) + 1) % SORTS.length]; sortSave(); sfx('ui'); renderInv(); $('.isort', inv.el)?.focus({ preventScroll: true }); };
    const td = $('.itidy', f); if (td) td.onclick = () => { SORTBY[sec] = 'type'; sortSave(); sfx('ui'); renderInv(); $('.itidy', inv.el)?.focus({ preventScroll: true }); };
    // (the keys: Up from the foot's buttons goes back to the bag, Left / Right walk them)
    f.onkeydown = (ev) => {
      const B = $$('button', f), i = B.indexOf(document.activeElement); if (i < 0) return;
      if (ev.key === 'ArrowUp') { ev.preventDefault(); const c = $$('.bcell[data-k]', inv.pane); (c[c.length - 1] || $(`.tab[data-tab="${inv.tab}"]`, inv.el))?.focus(); }
      else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); B[(i + (ev.key === 'ArrowRight' ? 1 : -1) + B.length) % B.length].focus(); }
    };
  }
  // the grid's hands: hover / focus a card, click to pick (a touch shows its card), double-click (Enter) to wear or use, drag
  // onto her, right-click (Delete) a found weapon to throw it away; arrow keys walk the grid
  function wireGrid() {
    const P = inv.pane, ent = (b) => inv?.cur?.byK.get(b.dataset.k) || null, cellOf = (ev) => ev.target.closest?.('.bcell[data-k]');
    P.addEventListener('click', (ev) => {
      const q = ev.target.closest('.qrow');
      if (q) { inv.sel.quests = inv.sel.quests === q.dataset.q ? '' : q.dataset.q; sfx('ui'); renderInv(true); $(`.qrow[data-q="${CSS.escape(q.dataset.q)}"]`, P)?.focus({ preventScroll: true }); return; }
      const tr = ev.target.closest('.qtrack'); if (tr) { trackQuest(tr.dataset.q); return; }
      const b = cellOf(ev), e = b && ent(b); if (!e) return;
      const now = performance.now(), id = inv.tab + ':' + b.dataset.k, dbl = lastTap.id === id && now - lastTap.t < 500;
      lastTap = { id: dbl ? null : id, t: now };
      inv.sel[inv.tab] = b.dataset.k; markSel();
      if (dbl) { actOn(e, b, ev); return; }
      sfx('ui'); itemTipShow(b, e, inv.cur.all);
    });
    P.addEventListener('pointerdown', (ev) => { const b = cellOf(ev), e = b && ent(b); if (e && (e.kind !== 'item' || inv.cb.onToss)) dndDown(ev, b, { from: 'bag', e }); }); // (an item card drags too: only onto the world, to throw it)
    P.addEventListener('mouseover', (ev) => { const b = cellOf(ev); if (b && b !== tipFor && !dnd?.on) itemTipLater(b, ent(b), inv.cur.all); });
    P.addEventListener('mouseout', (ev) => { const b = cellOf(ev); if (b && !b.contains(ev.relatedTarget)) itemTipHide(); });
    P.addEventListener('focusin', (ev) => { const b = cellOf(ev); if (b && b.matches(':focus-visible')) itemTipShow(b, ent(b), inv.cur.all); });
    P.addEventListener('focusout', () => itemTipHide());
    P.addEventListener('scroll', itemTipHide, { passive: true });
    P.addEventListener('contextmenu', (ev) => { ev.preventDefault(); const b = cellOf(ev), e = b && ent(b); if (e && ui.invHook?.act?.(e, ev)) return; if (e && canDiscard(e)) cfmOpen(b, e); });
    P.addEventListener('keydown', (ev) => {
      const b = cellOf(ev); if (!b) return;
      const cells = $$('.bcell[data-k]', P), i = cells.indexOf(b);
      const cols = Math.max(1, getComputedStyle($('.igrid', P)).gridTemplateColumns.split(' ').length);
      let n = null;
      if (ev.key === 'ArrowRight') n = i + 1; else if (ev.key === 'ArrowLeft') n = i - 1;
      else if (ev.key === 'ArrowDown') n = i + cols; else if (ev.key === 'ArrowUp') n = i - cols;
      else if (ev.key === 'Home') n = 0; else if (ev.key === 'End') n = cells.length - 1;
      else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); inv.sel[inv.tab] = b.dataset.k; markSel(); actOn(ent(b), b, ev); return; }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') { const e = ent(b); if (e && canDiscard(e)) { ev.preventDefault(); cfmOpen(b, e); } return; }
      if (n == null) return;
      ev.preventDefault(); if (n >= 0 && n < cells.length) cells[n].focus(); else if (ev.key === 'ArrowDown') $('.invfoot button', inv.el)?.focus();
    });
  }
  // wear (or use) what a card holds; the keyboard's focus stays where it was in the grid
  async function actOn(e, b, ev) {
    if (!e) return;
    if (ui.invHook?.act?.(e, ev)) return; // (trading: into the offer)
    const had = b && document.activeElement === b, i = had ? $$('.bcell[data-k]', inv.pane).indexOf(b) : -1;
    const ok = e.kind === 'item' ? await useItem(e.o) : e.eq ? await unequipSlot(slotOfEntry(e), e) : await equipEntry(e);
    if (ok && had && inv) { const cells = $$('.bcell[data-k]', inv.pane); (cells[i] || cells[cells.length - 1])?.focus({ preventScroll: true }); }
  }
  // a found (forged) weapon can be thrown away so the satchel doesn't overflow; asked once, in place
  const canDiscard = (e) => e.src === 'weapon' && !!e.o.forged && !e.eq;
  function cfmClose() { $('#inventory .icfm')?.remove(); }
  function cfmOpen(b, e) {
    cfmClose(); itemTipHide();
    const box = h(`<div class="icfm" role="alertdialog" aria-label="${tx(IX.discard)}"><p>${esc(fmt(t(IX.discardQ), { x: t(e.name) }))}</p>
      <div class="cb"><button type="button" class="drop">${tx(IX.discard)}</button><button type="button" class="keep">${tx(IX.keep)}</button></div></div>`);
    inv.book.appendChild(box);
    const br = inv.book.getBoundingClientRect(), a = b.getBoundingClientRect();
    box.style.top = Math.round(Math.min(a.bottom + 6, br.bottom - box.offsetHeight - 8) - br.top) + 'px';
    const back = () => { cfmClose(); if (b.isConnected) b.focus({ preventScroll: true }); };
    $('.keep', box).onclick = back;
    $('.drop', box).onclick = () => { cfmClose(); if (!inv || inv.cb.onDiscard?.(e.o.id) === false) return; sfx('ui'); };
    box.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); back(); } });
    $('.keep', box).focus();
  }
  // Roy 29.10: a card let go over the world. A stack (or spare copies) asks how many in a small box in the satchel (all, at
  // first); an Epic-or-better single asks once (toss.js TOSS.valuable); anything else goes at once. What may not be thrown
  // (toss.js tossBlock: quest things, coins, heirlooms, what she wears) is said in a toast by main.js and stays.
  async function tossAsk(b, e) {
    if (!inv?.cb.onToss) return;
    const id = e.o.id, I0 = inv.cb.tossInfo?.(id) || { have: e.kind === 'item' ? e.count : 1 };
    const go = async (n) => { cfmClose(); if (!inv) return; const ok = await inv.cb.onToss(id, n); if (ok) sfx('ui'); };
    if (I0.block || (I0.have <= 1 && !I0.valuable)) { go(1); return; }
    cfmClose(); itemTipHide();
    const N = Math.max(1, I0.have | 0), many = N > 1, name = t(e.name), rr = e.kind === 'item' ? e.o.rarity : e.rarity;
    const box = h(`<div class="icfm itoss" role="alertdialog" aria-label="${tx(IX.toss)}"><p>${esc(fmt(t(many ? IX.tossHow : IX.tossQ), { x: name }))}</p>
      ${I0.valuable ? `<p class="dear">${esc(fmt(t(IX.tossDear), { r: t(IX.rar?.[rr] || { he: rr, en: rr }) }))}</p>` : ''}
      ${many ? `<div class="tn" dir="ltr"><button type="button" class="dec" aria-label="−1">−</button><input type="range" min="1" max="${N}" value="${N}" step="1" aria-label="${tx(IX.toss)}"><output>${N}</output><button type="button" class="inc" aria-label="+1">+</button><button type="button" class="all">${tx(IX.tossAll)}</button></div>` : ''}
      <div class="cb"><button type="button" class="drop">${tx(IX.toss)}</button><button type="button" class="keep">${tx(IX.keep)}</button></div></div>`);
    inv.book.appendChild(box);
    const br = inv.book.getBoundingClientRect(), a = b?.isConnected ? b.getBoundingClientRect() : { bottom: br.top + br.height / 2 };
    box.style.top = Math.round(Math.max(8, Math.min(a.bottom + 6, br.bottom - box.offsetHeight - 8) - br.top)) + 'px';
    const r = $('input', box), out = $('output', box), val = () => (r ? Math.max(1, Math.min(N, +r.value | 0)) : 1);
    const set = (v) => { if (!r) return; r.value = String(Math.max(1, Math.min(N, v))); out.textContent = r.value; };
    if (r) { r.oninput = () => set(+r.value); $('.dec', box).onclick = () => set(val() - 1); $('.inc', box).onclick = () => set(val() + 1); $('.all', box).onclick = () => set(N); }
    const back = () => { cfmClose(); if (b?.isConnected) b.focus({ preventScroll: true }); };
    $('.keep', box).onclick = back;
    $('.drop', box).onclick = () => go(val());
    box.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); back(); } else if (ev.key === 'Enter' && ev.target === r) { ev.preventDefault(); go(val()); } });
    (r || $('.keep', box)).focus();
  }
  // coins171 (Roy 14.11): "clicking the icon next to the number lets you decide how many to throw out": the shops' quantity
  // question (ui.shopAsk) over the satchel, 1..her drachmas; yes throws them through the same toss as a dragged card (toss.js)
  let coinBusy = false;
  async function coinAsk() {
    if (!inv?.cb.onToss || coinBusy || inv.book.querySelector('.shopask')) return;
    cfmClose(); itemTipHide();
    const have = Math.max(0, (inv.cb.tossInfo?.('drachma')?.have ?? (curItems().find((x) => x.id === 'drachma')?.count || 0)) | 0);
    if (have < 1) { sfx('ui'); ui.toast(esc(t(IX.coinNone)), 2600); return; }
    const c = curItems().find((x) => x.id === 'drachma'), num = (x) => Number(x).toLocaleString('en-US');
    coinBusy = true;
    try {
      const a = await ui.shopAsk(inv.book, { title: IX.coinT, text: fmt(t(IX.coinQ), { n: num(have) }), yes: IX.coinYes, focus: 'yes',
        icon: { id: 'drachma', icon: c?.icon, rarity: 'common' }, qty: { max: have, value: 1 } });
      if (!a?.ok || !inv) return;
      const ok = await inv.cb.onToss('drachma', Math.max(1, Math.min(have, a.n | 0))); if (ok) sfx('ui');
    } finally { coinBusy = false; }
  }
  const GEAR_ORDER = ['head', 'body', 'feet', 'back'];
  const CORE_BONUS = new Set(['power', 'crit', 'guard', 'hp', 'speed']); // shown in the stat table already
  // one place in the bag: the item's icon only (v31b, Roy: "show only the items themselves"), with its few marks: how many,
  // the level lock, a new-item dot; everything else is on its hover card
  function cellHtml(e, lvl = heroLvl()) {
    const o = e.o, item = e.kind === 'item', r = item ? itemRar(o) : rarCls(e.rarity), n = item ? e.count : o.copies || 1;
    const lockLv = !item && e.locked && e.req > lvl ? e.req : 0;
    const lab = `${t(e.name)}${n > 1 ? ` ×${n}` : ''}${lockLv ? ` (${needTx(lockLv)})` : e.unowned ? ` (${t(IX.notOwned)})` : ''}`;
    return `<button type="button" class="bcell r-${r}${e.locked || e.unowned ? ' locked' : ''}${e.weak ? ' weak' : ''}${item && n === 0 ? ' zero' : ''}" data-k="${esc(e.k)}" aria-label="${esc(lab)}">
      <span class="tic" ${iconAttr(o.icon, o.id, fbIcon(o))}></span>${n > 1 ? `<span class="n" dir="ltr">${esc(n)}</span>` : ''}${lockLv ? `<span class="lk" dir="ltr">${ico('lock', 1)}${esc(lockLv)}</span>` : ''}${o.isNew && !e.eq ? `<span class="new" aria-hidden="true"></span>` : ''}</button>`;
  }
  // a category's little picture: the weapon drawn by the skill icons' own pixel weapons (skilltree.js), or the armor sprite
  function catIco(c, cls = '') {
    if (CAT_ICON[c]) return ico(CAT_ICON[c], 1, cls);
    const u = catGlyph(c); return u ? `<i class="pi cg ${cls}" aria-hidden="true" style="background-image:url('${u}')"></i>` : ico('sword', 1, cls);
  }

  // ---- the hover card (§17; v31b, Roy: "hover an item and get everything about it, no need for it on the side too"): all the
  // detail pane used to hold, on one card that opens over the world beside the drawer, level with the item, never on the bag ----
  const itip = h('<div id="itemtip" class="tt4" role="tooltip" aria-hidden="true"></div>'); root.appendChild(itip);
  let tipFor = null, tipTimer = 0;
  // Roy 10.11 (bug A): an item she can neither sell nor throw says WHY on its card (dispose.js, via main.js ui.disposeWhy)
  function itemTipHtml(e, all) {
    const html = itemTipHtml0(e, all);
    if (e.eq) return html;
    let w = null; try { w = ui.disposeWhy?.(e.kind === 'item' ? e.o.id : e.id || e.o.id); } catch (x) { w = null; }
    return w ? `${html}<p class="tt-foot warn tt-why">${ico('lock', 1)}<span>${tx(w)}</span></p>` : html;
  }
  function itemTipHtml0(e, all) {
    if (e.kind === 'item') return itemCardHtml(e);
    const o = e.o, lvl = heroLvl(), mount = e.cat === 'mount', r = mount ? 'common' : rarCls(e.rarity), wsec = e.src === 'weapon' || e.cat === 'shield';
    const cur = e.eq ? null : equippedLike(e, all), hand = handlingOf(e);
    const sub = `${mount ? tx(o.speciesName || IX.cat.mount) : `<span class="tt-rar">${tx(IX.rar[e.rarity] || IX.rar.normal)}</span> · ${tx(IX.cat[e.info?.cape ? 'cape' : e.cat] || e.cat)}${e.info?.flight === true ? ` · <span class="tt-fly">${tx(I18N.WING_TEXT.flight)}</span>` : e.info?.flight === false ? ` · ${tx(I18N.WING_TEXT.small)}` : ''}`}${e.req > 1 ? ` · <span class="tt-lv${e.req > lvl ? ' low' : ''}">${reqWord(e.req) ? tx(reqWord(e.req)) : `${tx(IX.lv)} ${esc(e.req)}`}</span>` : ''}`;
    // Roy 09.11 (weapon looks): a weapon's card: the big picture, the name in its rarity's colour, the look's own title, the type line with the job,
    // then the rarity and level; the same card in the satchel, the shops and the sale list
    const WCD = !mount && (e.src === 'weapon' || e.info?.weaponType) && e.id ? weaponCard(e.id, e.cat, IX.cat[e.cat] || { he: e.cat, en: e.cat }, isOnline()) : null;
    const sub2 = `<span class="tt-rar">${tx(IX.rar[e.rarity] || IX.rar.normal)}</span>${e.req > 1 ? ` · <span class="tt-lv${e.req > lvl ? ' low' : ''}">${reqWord(e.req) ? tx(reqWord(e.req)) : `${tx(IX.lv)} ${esc(e.req)}`}</span>` : ''}`;
    const head = WCD ? `<div class="tt-head big r-${r}"><span class="tt-ic tic" ${iconAttr(o.icon, e.id, fbIcon(o))}></span><div class="tt-ti"><b class="tt-nm">${tx(e.name)}</b>${WCD.styleTitle ? `<span class="tt-sty">${tx(WCD.styleTitle)}${WCD.tier ? ` <small>${tx(WCD.tier)}</small>` : ''}</span>` : ''}<span class="tt-sub">${tx(WCD.typeLine)}</span><span class="tt-sub">${sub2}</span></div>${o.copies > 1 ? `<span class="tt-cnt" dir="ltr">×${esc(o.copies)}</span>` : ''}</div>`
      : `<div class="tt-head r-${r}"><span class="tt-ic tic" ${iconAttr(o.icon, e.id, fbIcon(o))}></span><div class="tt-ti"><b class="tt-nm">${tx(e.name)}</b><span class="tt-sub">${sub}</span></div>${o.copies > 1 ? `<span class="tt-cnt" dir="ltr">×${esc(o.copies)}</span>` : ''}</div>`;
    // the numbers: the catalog's final stats, against what is worn in the same place
    const S = e.info?.stats, C = cur?.info?.stats;
    // Roy 09.11 (weapon stats): Attack, Speed and Crit are plain numbers that climb with the item's level (weaponstats.js, catalog.js itemInfo
    // .rated), compared as the same numbers; a bow shows its own weak Attack and the combined one with arrows, an arrow what it adds
    const R = e.info?.rated || null, Rc = cur?.info?.rated || null, nf = (n) => (+n).toLocaleString('en-US');
    const GRP = { power: 'off', atkSpeed: 'off', crit: 'off', defense: 'def', hp: 'def', move: 'util' }, rrow = (lab, v, cv, cls = '') => {
      const x = cv != null ? v - cv : 0, d = x ? `<span class="${x > 0 ? 'up' : 'down'}">${x > 0 ? '▲' : '▼'}${nf(Math.abs(x))}</span>` : '';
      return `<div class="tt-row${cls}"><span class="sl">${tx(lab)}</span><b class="sv" dir="ltr">${nf(v)}</b><i class="sd" dir="ltr">${d}</i></div>`;
    };
    const arrOn = all.some((x) => x.eq && x.cat === 'arrows'), wornBow = all.find((x) => x.eq && x.src === 'weapon' && x.info?.rated?.bow) || null;
    const rowsOf = (k) => {
      if (R && k === 'power' && R.bow) return [rrow(WS.attackAlone, R.alone, Rc?.bow ? Rc.alone : Rc?.attack), rrow(WS.attackWith, R.combined, Rc?.bow ? Rc.combined : Rc?.attack, ' comb')];
      if (R && k === 'power' && R.arrow) { const wb = wornBow?.info?.rated; return [rrow(WS.arrowAttack, wb ? wb.arrowAdds : R.attack, !wb && Rc?.arrow ? Rc.attack : null)]; }
      if (R && k === 'power' && R.attack != null) return [rrow(WS.attack, R.attack, Rc?.bow ? (arrOn ? Rc.combined : Rc.alone) : Rc?.attack)]; // (a worn bow counts as it hits now: with its arrows or without)
      if (R && k === 'atkSpeed' && R.speed != null) return [rrow(WS.speed, R.speed, Rc?.speed)];
      if (R && k === 'crit' && R.crit != null) return [rrow(WS.crit, R.crit, Rc?.crit)];
      let d = '';
      if (C) { const x = (+S[k] || 0) - (+C[k] || 0); if (Math.abs(x) > 1e-6) d = `<span class="${x > 0 ? 'up' : 'down'}">${x > 0 ? '▲' : '▼'}${fmtStat(k, Math.abs(x)).replace(/^\+/, '')}</span>`; }
      return [`<div class="tt-row"><span class="sl">${tx(IX.stat[k])}</span><b class="sv" dir="ltr">${fmtStat(k, S[k])}</b><i class="sd" dir="ltr">${d}</i></div>`];
    };
    const keys = S ? STATS.filter((k) => !(R?.arrow && k === 'defense' && !+S[k]) && (S[k] != null || (C && C[k] != null))) : [], grp = {}; // (an arrow has no defense: no row of "Defense 0%")
    for (const k of keys) (grp[GRP[k]] ||= []).push(...rowsOf(k));
    // the range, a weapon's own number, with its arrow against the worn one
    if (WCD && grp.off && (e.info?.reach != null)) { const rv = +e.info.reach, rc = cur?.info?.reach, x = rc != null ? rv - +rc : 0; grp.off.push(`<div class="tt-row"><span class="sl">${tx(WC_REACH)}</span><b class="sv" dir="ltr">${rv.toFixed(1)} m</b><i class="sd" dir="ltr">${Math.abs(x) > 1e-6 ? `<span class="${x > 0 ? 'up' : 'down'}">${x > 0 ? '▲' : '▼'}${Math.abs(x).toFixed(1)}</span>` : ''}</i></div>`); }
    const rows = ['off', 'def', 'util'].filter((g) => grp[g]).map((g) => `<div class="tt-grp">${tx(WC_GROUP[g])}</div>${grp[g].join('')}`).join('');
    const stats = rows ? `<div class="tt-stats">${C ? `<div class="tt-row hd"><span></span><b></b><i>${tx(IX.vsWorn)}</i></div>` : ''}${rows}</div>` : '';
    // the legend of the plain numbers, and for a bow which arrows the combined Attack counts (the worn ones, the best in the satchel, or any)
    const legend = R && (R.attack != null || R.speed != null || R.crit != null) ? `<p class="tt-leg">${tx(WS.legend)}</p>` : '';
    let bowNote = '';
    if (R?.bow) {
      const arr = all.filter((x) => x.cat === 'arrows' && x.src === 'gear'), wa = arr.find((x) => x.eq), best = [...arr].sort((a, b) => ((a.req > lvl) - (b.req > lvl)) || b.req - a.req)[0];
      const who = wa ? fmt(t(WS.usingWorn), { n: t(wa.name) }) : best ? fmt(t(WS.usingBest), { n: t(best.name) }) : t(WS.usingNone);
      bowNote = `<p class="tt-perk bownote">${ico('target', 1)}<span><b>${tx(WS.need)}</b> <small>${esc(who)}</small></span></p>`;
    } else if (R?.arrow) bowNote = `<p class="tt-perk bownote">${ico('target', 1)}<span>${tx(WS.arrowNote)}</span></p>`;
    // the hands as a whole (a shield worn, or one being looked at): weapon, shield and grip compared
    const sh0 = all.find((x) => x.cat === 'shield' && x.eq);
    const ld = wsec && !e.eq && (sh0 || e.cat === 'shield') ? loadoutCmp(e, all, true) : '';
    const spec = e.src === 'weapon' && !e.info?.familyPassive ? o.specialText ?? (o.special && (o.special.he || o.special.en) ? o.special : null) : null; // (a catalog weapon's special is its family passive, shown above)
    // BETA ONLINE (Roy r36, MapleStory): a job piece's stat requirements, each met (plain) or not (red); the primary first
    const rq = Array.isArray(o.reqs) && o.reqs.length ? `<p class="tt-reqs"><span>${tx(UI.requires)}:</span>${o.reqs.map((x) => `<b class="${x.ok ? 'ok' : 'no'}" dir="ltr">${esc(x.ab)} ${esc(x.need)}</b>`).join('')}</p>` : '';
    const foot = e.locked ? `<p class="tt-foot warn">${ico('lock', 1)}<span>${esc(o.lockWhy && !(e.req > lvl) ? t(o.lockWhy) : e.req ? needTx(e.req) : t(UI.locked))}</span></p>`
      : e.unowned ? `<p class="tt-foot warn">${ico('lock', 1)}<span>${tx(IX.notOwned)}</span></p>`
      : e.weak ? `<p class="tt-foot warn">${ico('lock', 1)}<span>${esc(e.weak)} · 50%</span></p>` // (BETA ONLINE JOBS, spec 3.8: under the job's secondary-stat need)
      : `<p class="tt-foot">${e.eq ? `${ico('check', 1)}<span>${tx(UI.equipped)} · ${tx(slotOfEntry(e) === 'main' ? IX.tipMain : IX.tipOff)}</span>` : `<span>${tx(IX.tipEquip)}</span>`}
        ${o.forged && !e.eq ? `<small>${tx(IX.tipDiscard)}</small>` : ''}${cur ? `<small>${esc(fmt(t(IX.cmpWith), { x: t(cur.name) }))}</small>` : ''}</p>`;
    return `${head}${stats}${legend}${bowNote}${ld}
      ${bonusList(o, 'mini2', mount ? null : CORE_BONUS)}
      ${e.info?.flight != null ? `<p class="tt-perk">${ico(e.info.flight ? 'chevrons' : 'diamond', 1)}<span>${tx(e.info.flight ? I18N.WING_TEXT.flightNote : I18N.WING_TEXT.smallNote)}</span></p>` : ''}${setTip(e)}${famTip(e)}${ffTip(e)}${mountBlock(e, true)}
      ${wsec || UI_HANDS.lines?.(e, lvl) ? handsBlock(e, all, true) : hand && !mount ? `<p class="tt-hand">${ico('shield', 1)}<span>${tx(hand)}</span></p>` : ''}
      ${o.element ? `<p class="tt-perk">${ico(ELEM_ICON[o.element] || 'star', 1)}<span>${tx(UI.elements[o.element] || o.element)}</span></p>` : ''}
      ${spec ? `<p class="tt-perk">${ico('star', 1)}<span><b>${tx(UI.special)}:</b> ${tx(spec)}</span></p>` : ''}
      ${WCD?.off ? `<p class="tt-off">${ico('shield', 1)}<span>${tx(WCD.off)}</span></p>` : ''}
      ${o.desc || e.info?.desc ? `<p class="tt-desc">${tx(e.info?.desc || o.desc)}</p>` : ''}${WCD?.flavor ? `<p class="tt-flav">${tx(WCD.flavor)}</p>` : ''}${rq}${foot}`;
  }
  // a set: its pieces worn, the bonus now, the passive, the next threshold (catalog.js setStatus, worked out by main.js)
  function setTip(e) {
    if (e.cat === 'mount') return '';
    if (!e.setId) return e.info ? `<p class="tt-perk solo">${ico('diamond', 1)}<span>${tx(e.info.cape ? I18N.CAPE_TEXT.note : IX.standaloneNote)}</span></p>` : '';
    const M = setMeta(e.setId), S = (curD().setStatus || []).find((s) => s.setId === e.setId);
    const max = S?.max ?? M?.max ?? M?.maxPieces ?? ((M?.wings || M?.hasWings || (M?.reqLevel ?? M?.requiredLevel ?? 0) >= 150) ? 6 : 5);
    const T = SET_T[max] || SET_T[5], count = S?.count ?? 0, pct = S?.pct ?? T[count] ?? 0, stage = S?.stage ?? Math.max(0, count - 1);
    const nextAt = S ? S.nextAt : count < 2 ? 2 : count < max ? count + 1 : null, nextPct = S ? S.nextPct : nextAt ? T[nextAt] : null;
    const P = S?.passive || M?.passive || null;
    const pips = Array.from({ length: max }, (_, i) => `<i class="${i < count ? 'on' : ''}"></i>`).join('');
    const stat = M?.statProfile || M?.stats || null;
    const statTxt = stat && typeof stat === 'object' ? Object.entries(stat).filter(([, v]) => typeof v === 'number' && v).map(([k, v]) => `${k === 'crit' ? tx(WS.crit) : k === 'atkSpeed' ? tx(WS.speed) : tx(IX.stat[k] || { he: k, en: k })} ${k === 'crit' ? '+' + critRating(v, e.req) : k === 'atkSpeed' ? '+' + speedRating(v, e.req) : fmtStat(k, v, true)}`).join(' · ') : '';
    return `<div class="tt-set">
      <div class="tt-seth"><b>${tx(e.setName || M?.name || e.setId)}</b><span class="pips" aria-hidden="true">${pips}</span><small dir="ltr">${count}/${max}</small></div>
      <p>${esc(fmt(t(IX.setNow), { p: pct }))}${stage ? ` · ${esc(fmt(t(IX.stage), { s: ROMAN[stage] || stage }))}` : ''}</p>
      ${P ? `<p class="tt-pas"><b>${tx(P.name)}:</b> ${tx(P.desc)}</p>` : ''}
      ${nextAt ? `<p class="tt-next">${esc(fmt(t(IX.setNext), { n: nextAt, m: max, p: nextPct ?? '?', s: ROMAN[Math.max(1, nextAt - 1)] }))}</p>` : `<p class="tt-next full">${tx(IX.setFull)}</p>`}
      ${statTxt ? `<p class="tt-sst">${tx(IX.setStats)}: <span dir="ltr">${statTxt}</span></p>` : ''}</div>`;
  }
  // THE FATEFORGE (Roy 19.11, js/fateforge.js): an upgraded piece's +N, its slots, the best it can still reach and what each kind
  // of upgrade adds (spec 7: "show each category's contributed bonus separately"); a plain piece's card is as it was
  function ffTip(e) {
    const F = e.info?.ff; if (!F) return '';
    const L3 = (he, en, es) => ({ he, en, es }), ab = { str: 'STR', dex: 'DEX', int: 'INT', luk: 'LUK' }, parts = [];
    if (F.power) parts.push(`${t(L3('כוח', 'Power', 'Poder'))} +${+F.power.toFixed(2)}%`);
    if (F.def) parts.push(`${t(L3('הגנה', 'Defense', 'Defensa'))} +${+F.def.toFixed(2)}%`);
    if (F.speed) parts.push(`${t(L3('מהירות תנועה', 'Move speed', 'Velocidad'))} +${+F.speed.toFixed(2)}%`);
    for (const [k, v] of Object.entries(F.stats || {})) if (v) parts.push(`${ab[k]} +${v}`);
    return `<div class="tt-set tt-ff"><div class="tt-seth"><b>${tx(L3('כור הגורל', 'Fateforge', 'Forja del Destino'))} <span dir="ltr">+${F.level}</span></b><small dir="ltr">${F.slots}/${F.total}</small></div>
      <p>${tx(L3('חריצים שנשארו', 'Slots left', 'Ranuras restantes'))}: <span dir="ltr">${F.slots}/${F.total}</span> · ${tx(L3('השיא האפשרי', 'Best possible', 'Máximo posible'))}: <span dir="ltr">+${F.max}</span></p>
      ${parts.length ? `<p class="tt-pas" dir="auto">${parts.map((x) => esc(x)).join(' · ')}</p>` : ''}</div>`;
  }
  function famTip(e) {
    const f = e.info?.family; if (!f) return '';
    const P = e.info.familyPassive;
    return `<p class="tt-fam">${P ? `<b>${tx(P.name)}:</b> ${tx(P.desc)} <small>(${tx(IX.family)}: ${tx(famName(f))})</small>` : `${tx(IX.family)}: <b>${tx(famName(f))}</b>`}</p>`;
  }
  // a potion, a map, a quest thing, a trophy
  function itemCardHtml(e) {
    const it = e.o, cnt = it.count ?? 1, R = it.restore, usable = (it.usable ?? it.kind === 'potion') && cnt > 0;
    // potions178 (Roy 15.11): a draught by number says its exact number (+250 HP), a percentage one its percentage (potions.js restoreOf)
    const eff1 = (pct, add, kind) => (add ? fmt(t(kind === 'hp' ? IX.restoresAddHp : IX.restoresAddMp), { n: add }) : fmt(t(kind === 'hp' ? IX.restoresHp : IX.restoresMp), { p: Math.round(pct * 100) }));
    const eff = R ? [R.hpPct || R.hpAdd ? [eff1(R.hpPct, R.hpAdd, 'hp'), 'potion'] : null, R.mpPct || R.mpAdd ? [eff1(R.mpPct, R.mpAdd, 'mp'), 'potion-mp'] : null].filter(Boolean) : [];
    return `<div class="tt-head r-${itemRar(it)}"><span class="tt-ic tic" ${iconAttr(it.icon, it.id, fbIcon(it))}></span><div class="tt-ti"><b class="tt-nm">${tx(it.name)}</b><span class="tt-sub">${it.kind ? tx(UI.kinds[it.kind] || it.kind) : ''}</span></div>${cnt !== 1 ? `<span class="tt-cnt" dir="ltr">×${esc(cnt)}</span>` : ''}</div>
      ${eff.length ? `<div class="tt-eff">${eff.map(([s, i]) => `<span>${ico(i, 1)}${esc(s)}</span>`).join('')}</div>` : ''}
      ${it.desc ? `<p class="tt-desc">${tx(it.desc)}</p>` : ''}
      <p class="tt-foot"><span>${tx(usable ? IX.tipUse : it.kind === 'trophy' ? IX.tipTrophy : it.kind === 'quest' || it.kind === 'key' ? IX.tipQuest : IX.tipKeep)}</span></p>`;
  }
  // an empty worn place: what goes there
  function slotTipShow(el, s) {
    tipFor = el; itip.dir = document.documentElement.dir || 'ltr'; itip.classList.remove('wide'); itip.style.width = '';
    itip.innerHTML = `<div class="tt-head r-common"><span class="tt-ic tic">${catIco(PD_GHOST[s], 'ghost')}</span><div class="tt-ti"><b class="tt-nm">${tx(PD_LAB[s])}</b><span class="tt-sub">${tx(UI.emptySlotGear)}</span></div></div><p class="tt-foot"><span>${tx(IX.slotEmpty)}</span></p>`;
    itip.classList.add('on', 'small'); itip.setAttribute('aria-hidden', 'false');
    placeTip(itip, el.getBoundingClientRect());
  }
  function itemTipLater(el, e, all) { clearTimeout(tipTimer); tipTimer = setTimeout(() => itemTipShow(el, e, all), 160); }
  function itemTipShow(el, e, all) {
    if (!e || !el.isConnected) return;
    const tp0 = performance.now(); try { itemTipShow0(el, e, all); } finally { perfAdd('tip', tp0); }
  }
  function itemTipShow0(el, e, all) {
    clearTimeout(tipTimer);
    tipFor = el; itip.innerHTML = itemTipHtml(e, all || []); itip.dir = document.documentElement.dir || 'ltr';
    itip.classList.remove('small'); itip.classList.add('on'); itip.setAttribute('aria-hidden', 'false');
    itip.classList.remove('wide'); itip.style.width = '';
    if (itip.scrollHeight > innerHeight - 12 && innerWidth >= 680) { // taller than the screen: nothing may be cut off
      // beside the satchel first: one column as wide as the room beside the drawer (the centred drawer leaves too little
      // room for the two-column card, which then had to lie over the bag); two columns only when that is still too tall
      const room = Math.min(TIP_ROOM_MAX, tipRoom(el.getBoundingClientRect()));
      if (room > itip.offsetWidth) itip.style.width = room + 'px';
      if (itip.scrollHeight > innerHeight - 12) { itip.style.width = ''; itip.classList.add('wide'); }
    }
    placeTip(itip, el.getBoundingClientRect());
    for (const x of $$('.hov')) x.classList.remove('hov'); el.classList.add('hov');
  }
  function itemTipHide() { clearTimeout(tipTimer); tipFor = null; itip.classList.remove('on'); itip.setAttribute('aria-hidden', 'true'); for (const x of $$('.hov')) x.classList.remove('hov'); }
  ui.itemTipHide = itemTipHide; ui.placeItemTip = (a) => placeTip(itip, a); // (tests/readability.mjs: beside an item at each screen edge)
  // BETA ONLINE (Roy 29.10: another player's Info and the trade window, online/inspect.js, online/trade.js): the same hover card
  // for a piece someone else wears or offers (src 'weapon' | 'gear' | 'item'), without the foot that tells her own satchel's moves
  ui.itemTipFor = (el, o, src) => { itemTipShow(el, src === 'item' ? itemEntry(o) : mkEntry(o, src, !!o.equipped), []); if (tipFor === el) { itip.querySelector('.tt-foot')?.remove(); placeTip(itip, el.getBoundingClientRect()); } };
  // Roy 08.11 ("hover over items in the shop and see their STATS"): the satchel's own hover card (itemTipHtml), for an offer in a
  // shop's buy list or a row of the sale list: the full stats, against what is worn in the same place; a skill or a horse gets a
  // small card of its own (cost, cooldown, level). f = { kind: 'weapon' | 'gear' | 'item' | 'skill' | 'horse', id, icon, name, desc, min, mana, cd }
  function shopTipEntry(f) {
    if (!shopD && shopData) { try { shopD = shopData() || null; } catch (e) { shopD = null; } }
    const d = f.kind === 'weapon' || f.kind === 'gear' ? itemOf(f.id) : null;
    if (d) {
      const src = f.kind === 'weapon' ? 'weapon' : 'gear', e = mkEntry({ ...d, id: f.id, icon: f.icon || d.icon, copies: 1 }, src, false), D = curD();
      let all = []; try { all = [...entriesOf('weapons', D), ...entriesOf('gear', D)]; } catch (x) { all = []; }
      return { e, all };
    }
    if (f.kind === 'item' && ITEMS[f.id]) return { e: itemEntry({ ...ITEMS[f.id], id: f.id, icon: f.icon || ITEMS[f.id].icon, count: Math.max(1, curD().items?.find?.((x) => x.id === f.id)?.count ?? 1) }), all: [] }; // (the count shows when she carries more than one)
    return null;
  }
  function shopTipShow(el, f) {
    if (!el?.isConnected || !f) return;
    const X = shopTipEntry(f);
    if (X?.e) {
      itemTipShow(el, X.e, X.all);
      if (tipFor === el) { const ft = itip.querySelector('.tt-foot'); if (ft && !ft.classList.contains('warn')) ft.remove(); placeTip(itip, el.getBoundingClientRect()); } // (the satchel's "equip / use" foot is not for a shop)
      return;
    }
    // a skill, a horse, anything else: its head, what it costs to use, what level it asks, its words
    clearTimeout(tipTimer); tipFor = el; itip.dir = document.documentElement.dir || 'ltr'; itip.classList.remove('wide'); itip.style.width = '';
    const rq = f.min > 1 ? reqWord(f.min) : null; // (Roy 05.12, campaign only: the chapter that opens it, never "From level N": reqword.js)
    const rows = [f.mana != null ? [UI.mana, f.mana] : null, f.cd > 0 ? [UI.cooldown, +(+f.cd).toFixed(1) + 's'] : null, f.min > 1 && !rq ? [SHOPTIP.level, f.min] : null].filter(Boolean);
    itip.innerHTML = `<div class="tt-head r-${rar(f.rarity)}"><span class="tt-ic tic" ${iconAttr(f.icon, f.id, fbIcon(f))}></span><div class="tt-ti"><b class="tt-nm">${tx(f.name)}</b><span class="tt-sub">${tx(f.kind === 'skill' ? SHOPTIP.skill : f.kind === 'horse' ? IX.cat.mount : { he: '', en: '' })}</span></div></div>
      ${rows.length ? `<div class="tt-stats">${rows.map(([k, v]) => `<div class="tt-row"><span class="sl">${tx(k)}</span><b class="sv" dir="ltr">${esc(v)}</b><i class="sd"></i></div>`).join('')}</div>` : ''}
      ${rq ? `<p class="tt-desc tt-req">${tx(rq)}</p>` : ''}${f.desc ? `<p class="tt-desc">${tx(f.desc)}</p>` : ''}`;
    itip.classList.remove('small'); itip.classList.add('on'); itip.setAttribute('aria-hidden', 'false');
    placeTip(itip, el.getBoundingClientRect());
    for (const x of $$('.hov')) x.classList.remove('hov'); el.classList.add('hov');
  }
  const SHOPTIP = { skill: { he: 'כישור', en: 'Skill', es: 'Habilidad' }, level: { he: 'מרמה', en: 'From level', es: 'Desde el nivel' } };
  // the shops (openShop, sellwin.js) use it: later(el, f) after a short rest of the pointer, show(el, f) at once (keyboard focus,
  // the controller's Y), hide(); data(fn) tells it where to read the satchel; fresh() after a purchase (what is worn may differ)
  const shown = (el) => tipFor === el && itip.classList.contains('on'); // (already showing this one: the pointer only moved between its parts)
  ui.shopTip = { later: (el, f) => { if (shown(el)) return; clearTimeout(tipTimer); tipTimer = setTimeout(() => shopTipShow(el, f), 160); }, show: (el, f) => { if (!shown(el)) shopTipShow(el, f); }, hide: () => itemTipHide(), calm: () => { if (itip.classList.contains('on')) itemTipHide(); }, data: (fn) => { shopData = fn || null; shopD = null; }, fresh: () => { shopD = null; } };
  // the widest card that fits beside the open drawer, on its wider side (0: no drawer open)
  const TIP_ROOM_MAX = 440;
  function bookRect() {
    if (!inv?.book?.isConnected) return null;
    const book = inv.book.getBoundingClientRect(), side = pv.side && !inv.book.classList.contains('pvover') && $('.invside', inv.el);
    if (!side) return book;
    const r = side.getBoundingClientRect();
    return { left: Math.min(book.left, r.left), right: Math.max(book.right, r.right), top: Math.min(book.top, r.top), bottom: Math.max(book.bottom, r.bottom) };
  }
  // inv156: the room beside the item itself (the card sits next to it now), on its wider side
  function tipRoom(a) {
    const m = 12;
    if (!a) { const book = bookRect(); if (!book) return 0; a = book; }
    return Math.max(0, Math.floor(Math.max(a.left - m - 4, innerWidth - 4 - a.right - m)));
  }
  // inv156 (Roy 13.11: "the ITEMS' info attached to the ITEM you are on, see how it is in MapleStory"): the card sits right
  // next to the hovered square, its top level with the square's top: on its right, or on its left when the right has no room
  // (the same sides in every language: the layout is never mirrored), pushed up only as far as the screen's bottom needs;
  // when neither side has room, under or over the square, and as the last resort wherever it covers the square least
  function placeTip(tip, a) {
    const vw = innerWidth, vh = innerHeight, m = 12, w = tip.offsetWidth, hh = tip.offsetHeight;
    const yAt = (y) => clamp(y, 4, Math.max(4, vh - hh - 4)), xAt = (x) => clamp(x, 4, Math.max(4, vw - w - 4));
    let p = null;
    for (const x of [a.right + m, a.left - w - m]) if (x >= 4 && x + w <= vw - 4) { p = [x, yAt(a.top)]; break; }
    if (!p) for (const y of [a.bottom + m, a.top - hh - m]) if (y >= 4 && y + hh <= vh - 4) { p = [xAt(a.left), y]; break; }
    if (!p) p = (a.left - 4 > vw - 4 - a.right) ? [xAt(a.left - w - m), yAt(a.top)] : [xAt(a.right + m), yAt(a.top)];
    tip.style.left = Math.round(p[0]) + 'px'; tip.style.top = Math.round(p[1]) + 'px';
  }

  // =====================================================================================
  // her figure (§16). v31b (Roy's choice, option 4 "Side Satchel"): a small part of the satchel drawer, at its top, with her
  // seven worn places around her; no window of its own any more. The figure, its canvas and renderer are made on the first
  // opening and kept: each drawer takes them in when it opens and lets them go when it closes (nothing is drawn meanwhile).
  // =====================================================================================
  let pvEl = null, pvR = null, pvT = 0, pvN = 0, pvTurning = false;
  // inv156: what the satchel's work costs, in ms of the main thread (tests/inv156_inventory.mjs reads it): pv the figure's
  // draws, tip the hover cards, inv the satchel's redraws, open its openings
  const invPerf = ui.invPerf = { pv: { n: 0, ms: 0, max: 0 }, tip: { n: 0, ms: 0, max: 0 }, inv: { n: 0, ms: 0, max: 0 }, open: { n: 0, ms: 0, max: 0 } };
  function perfAdd(k, t0) { const d = performance.now() - t0, P = invPerf[k]; P.n++; P.ms += d; if (d > P.max) P.max = d; }
  const pv = { open: false, side: false, opening: false };
  const PV_CSS = [300, 420]; // her canvas in css px (the mock's figure), drawn at half that and shown 2x like the game's pixels
  function pvBuild() {
    if (pvEl) return;
    pvEl = h(`<div id="previewwin" class="pvdoll">
      <div class="pdcol pdl" role="group" aria-label="${tx(PD.worn)}"></div>
      <div class="pvview" data-nodrag title="${tx(IX.pvDrag)}"><canvas aria-label="${tx(IX.pvTitle)}"></canvas></div>
      <div class="pdcol pdr" role="group" aria-label="${tx(PD.worn)}"></div>
    </div>`);
    const view = $('.pvview', pvEl), cv = $('canvas', pvEl);
    // drag on her: she turns (the camera goes round her); a double-click faces her front again; the wheel zooms
    let drag = null;
    view.addEventListener('pointerdown', (e) => { if (e.button !== 0 || !pvR) return; drag = { x: e.clientX, yaw: pvR.state.yaw, id: e.pointerId }; view.setPointerCapture(e.pointerId); view.classList.add('turning'); pvTurning = true; e.preventDefault(); });
    view.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) pvR.state.yaw = drag.yaw + (e.clientX - drag.x) * .012; });
    const up = (e) => { if (drag && e.pointerId === drag.id) { drag = null; view.classList.remove('turning'); pvTurning = false; } };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('dblclick', () => { if (pvR) { pvR.state.yaw = pvR.state.yaw0 || 0; pvR.state.zoom = 1; } });
    // invpreview (Roy 19.11: "let her only ZOOM IN, and always reset when leaving the INVENTORY"): never further out than her
    // own frame (zoom 1); ui.closeInventory puts it back to 1
    view.addEventListener('wheel', (e) => { if (!pvR) return; e.preventDefault(); e.stopPropagation(); pvR.state.zoom = clamp(pvR.state.zoom * (e.deltaY > 0 ? .92 : 1.08), 1, 2.2); }, { passive: false });
    try { pvR = createPreview(cv, { size: PV_CSS, hd: true, steady: true }); } catch (e) { console.warn('preview', e); }
    // the worn slots (round 33 INV): a click shows the piece's card (and its section in the bag), a double-click (or Delete)
    // takes it off, a drag carries it back into the bag; a bag item dropped on its slot (or on her) is worn
    pvEl.addEventListener('click', (ev) => {
      const b = ev.target.closest('.pdslot'); if (!b) return;
      const s = b.dataset.slot, e = pdMap[s], now = performance.now(), dbl = lastTap.id === 'pd:' + s && now - lastTap.t < 500;
      lastTap = { id: dbl ? null : 'pd:' + s, t: now };
      if (!e) return;
      if (dbl) { unequipSlot(s, e); return; }
      sfx('ui'); pdShow(e, s);
    });
    pvEl.addEventListener('keydown', (ev) => {
      const b = ev.target.closest('.pdslot'); if (!b || !(ev.key === 'Delete' || ev.key === 'Backspace')) return;
      ev.preventDefault(); ev.stopPropagation(); const e = pdMap[b.dataset.slot]; if (e) unequipSlot(b.dataset.slot, e);
    });
    pvEl.addEventListener('pointerdown', (ev) => { const b = ev.target.closest('.pdslot'); const e = b && pdMap[b.dataset.slot]; if (e) dndDown(ev, b, { from: 'slot', slot: b.dataset.slot, e }); });
    // the same card as the bag's, beside the drawer; an empty place says what it takes
    const tipOf = (b) => { if (pdMap[b.dataset.slot]) itemTipShow(b, pdMap[b.dataset.slot], pdAll); else slotTipShow(b, b.dataset.slot); };
    pvEl.addEventListener('mouseover', (ev) => { const b = ev.target.closest('.pdslot'); if (b && b !== tipFor && !dnd?.on) { clearTimeout(tipTimer); tipTimer = setTimeout(() => b.isConnected && tipOf(b), 160); } });
    pvEl.addEventListener('mouseout', (ev) => { const b = ev.target.closest('.pdslot'); if (b && !b.contains(ev.relatedTarget)) itemTipHide(); });
    pvEl.addEventListener('focusin', (ev) => { const b = ev.target.closest('.pdslot'); if (b && b.matches(':focus-visible')) tipOf(b); });
    pvEl.addEventListener('focusout', () => itemTipHide());
    pdRender();
  }
  ui.previewOpen = () => pv.open;
  ui.previewFrame = () => pvR?.frameNdc() || null; // (tests: where her bounds fall in the preview canvas, NDC)
  ui.previewState = () => pvR?.state || null; // (pose170 tests: the view's turn and zoom)
  // tradeprev (Roy 20.11: the other trader's figure beside the trade window, online/tradepv.js): her renderer lent for one
  // still of someone else at that picture's size (css px), then handed back as it was: the view's turn and zoom, the
  // canvas's size, and her own picture drawn again at once (so the other window needs no WebGL context of its own).
  // draw(pv) renders and copies the canvas out before it returns. False when there is no renderer.
  ui.previewLend = (css, draw) => {
    try { pvBuild(); } catch (e) { console.warn('preview', e); }
    if (!pvR) return false;
    const S = pvR.state, keep = { yaw: S.yaw, zoom: S.zoom, auto: S.auto, foot: S.foot };
    pvR.setSize(css);
    try { draw(pvR); } catch (e) { console.warn('preview lend', e); }
    Object.assign(S, keep);
    if (pv.open) { pvFit(); pvR.refit(); pvStill?.stillReset?.(); campaignStillReset(); pvN = 1; pvT = 0; pvFrame(); } else pvR.release();
    return true;
  };
  // the drawer opening takes her in (in place of its .pvslot), closing lets her go
  function pvShow(on) {
    pv.open = !!on && !!inv && pv.side;
    if (pv.open) {
      pvBuild();
      const slot = $('.pvslot', inv.el);
      if (slot) { slot.replaceWith(pvEl); if (!pv.opening) setTimeout(() => inv && ui.refreshInventory(), 0); }
      pvT = 0; pvEl.classList.remove('away');
      pdRender(); pvFit(); pvR?.refit(); pvStill?.stillReset?.(); campaignStillReset();
    } else if (pvEl && !inv) pvEl.remove();
  }
  // the figure's side panel beside the drawer: its toggle and whether it is open are remembered (campaign and online apart)
  const sideKey = () => (isOnline() ? 'so_invside_on' : 'so_invside');
  function sideSaved() { try { return localStorage.getItem(sideKey()) === '1'; } catch { return false; } }
  function setSide(on, quiet = false) {
    pv.side = !!on; if (!inv) return;
    const b = $('.pvtg', inv.el), lbl = t(pv.side ? IX.pvHide : IX.pvShow);
    inv.book.classList.toggle('pvon', pv.side);
    if (b) { b.setAttribute('aria-expanded', String(pv.side)); b.title = lbl; b.setAttribute('aria-label', lbl); }
    $('.invside', inv.el)?.toggleAttribute('inert', !pv.side);
    if (!quiet) try { localStorage.setItem(sideKey(), pv.side ? '1' : '0'); } catch {}
    if (!pv.side) { itemTipHide(); if (pvEl?.contains(document.activeElement)) b?.focus({ preventScroll: true }); }
    pvShow(pv.side); sidePlace();
    removeEventListener('resize', onSideResize); addEventListener('resize', onSideResize); // (invpreview: closed too, for the toggle's place)
  }
  ui.invSideOpen = () => !!inv && pv.side;
  ui.setInvSide = (on) => setSide(on);
  const onSideResize = () => { sidePlace(); pvFit(); };
  function pvFit() {
    if (!pv.open || !pvR || !pvEl) return;
    const v = $('.pvview', pvEl), w = v?.clientWidth || 0, hh = v?.clientHeight || 0;
    if (w > 40 && hh > 40 && pvR.setSize([w, hh])) { pvStill?.stillReset?.(); campaignStillReset(); }
  }
  function sidePlace() {
    if (!inv) return;
    const book = inv.book, el = inv.el, side = $('.invside', el); if (!side) return;
    book.classList.remove('pvover', 'pvshift'); book.style.removeProperty('--pvshift'); book.style.removeProperty('--pvtgr');
    // invpreview (Roy 19.11: "the button that opens and closes the PREVIEW must stay where it is, open or closed: not move"):
    // closed, the toggle stands where it stands open (on the panel's outer edge, the drawer centred again under it)
    const r = book.getBoundingClientRect(), w = side.offsetWidth, gap = 8, vw = innerWidth;
    // Roy 06.12 (CAMPAIGN ONLY: "the arrow that opens the PREVIEW stays floating in the air when I close it"): in the campaign the closed toggle
    // goes back with the closed drawer (its own edge, the stylesheet's -15px); online keeps the 19.11 place above
    const shut = (x) => { if (!pv.side && x && isOnline()) book.style.setProperty('--pvtgr', -Math.round(x) + 'px'); };
    if (el.classList.contains('trading') || el.classList.contains('shopdock') || inv.moved) { if (r.right + gap + w > vw - 4) { if (pv.side) book.classList.add('pvover'); } else shut(15 + w + gap); return; } // (dragall: a satchel she moved stays where she put it)
    if (r.width + gap + w <= vw - 8) { const sh = -Math.round((gap + w) / 2); if (!pv.side) return shut(sh + 15 + w + gap); book.style.setProperty('--pvshift', sh + 'px'); book.classList.add('pvshift'); } else if (pv.side) book.classList.add('pvover');
  }
  // drawn from ui.update (the game's one loop) only while the drawer is open: closed, it costs nothing
  function pvFrame() {
    if (!pv.open || !pvEl || !pvR) return;
    const g = uiG, cut = !g || g.state !== 'play' || (g.cutscene && !ui.invOpen);
    pvEl.classList.toggle('away', !!cut); // a cutscene hides her for a while (she comes back after)
    if (cut) return;
    // inv156 (Roy 14.11, "the window stutters"): drawn on every second frame of the game (every frame while she is turned by
    // hand), an even beat, where a 45 ms clock drew on the 2nd or the 3rd frame by turns and the extra draw jolted the frame
    // it fell on at an uneven rhythm
    if (++pvN % 2 && !pvTurning) return;
    const now = performance.now(), dt = Math.min(.1, (now - (pvT || now - 33)) / 1000); pvT = now;
    // her gear changed (here, in a shop, in the story): measure her again
    const H = g.hero, gk = H ? `${H.weapon}|${H.gear?.head}|${H.gear?.body}|${H.gear?.feet}|${H.gear?.back}|${H.gear?.shield}|${g.vehicles?.equipped || ''}|${H.level}` : '';
    if (isOnline()) { // BETA ONLINE (Roy 27.10: "don't show me my character LIVE; a picture is enough"): a still, drawn on a change only (online/stillpic.js)
      if (!pvStill) { pvStill = import('./online/stillpic.js').then((m) => { pvStill = m; }).catch((e) => console.warn('still', e)); return; }
      if (pvStill.then) return;
      const t0 = performance.now(); if (!pvStill.stillFrame(pvR, g, gk)) return; perfAdd('pv', t0);
    } else if (PVSTILL.on) { // pose170 (Roy 14.11: "in the INVENTORY PREVIEW she also stands very strangely"): a figure of her own, standing at ease (pvstill.js)
      const t0 = performance.now(); if (!campaignStill(pvR, g, gk)) return; perfAdd('pv', t0);
    } else {
      if (gk !== pvGearK) { pvGearK = gk; pvR.refit(); }
      const t0 = performance.now(); pvR.render(g.scene, g.player?.rig, dt); perfAdd('pv', t0);
    }
    const fy = Math.round((1 - pvR.state.foot) * 50); if (fy !== pvFootY && Number.isFinite(fy)) { pvFootY = fy; pvEl.style.setProperty('--pvfoot', clamp(fy, 50, 99) + '%'); }
  }

  // =====================================================================================
  // round 33 INV (Roy): what she wears, around her in the preview window (a paper doll). The same two actions as the satchel's
  // detail buttons, so the game's rules (level locks, the hands rule for shields, two-handers and pairs) stay main.js / rpg.js's
  // =====================================================================================
  const PD_L = ['head', 'back', 'body', 'feet'], PD_R = ['main', 'shield', 'mount'];
  const PD_LAB = { head: IX.slot.head, back: I18N.CAPE_TEXT.backSlot, body: IX.slot.body, feet: IX.slot.feet, main: IX.mainHand, shield: IX.offHand, mount: IX.cat.mount };
  const PD_GHOST = { head: 'helmet', back: 'wings', body: 'body', feet: 'boots', main: 'sword1', shield: 'shield', mount: 'mount' };
  let pdMap = {}, pdAll = [], pvGearK = null, pvFootY = null, pvStill = null;
  const slotOfEntry = (e) => (e.src === 'weapon' ? 'main' : e.cat === 'shield' ? 'shield' : e.cat === 'mount' ? 'mount' : e.o.slot);
  const pdAfter = () => { if (inv) renderInv(true); else pdRender(); };
  // put a satchel entry on (weapon in hand, piece of gear, shield, mount); true when it took
  async function equipEntry(e) {
    if (!e) return false;
    if (e.eq) return true;
    if (e.unowned) { ui.toast(tx(IX.notOwned), 2200); return false; }
    if (e.locked) { ui.toast(esc(e.req ? needTx(e.req) : t(UI.locked)), 2500); return false; }
    const o = e.o, cb = inv?.cb || eqCb || {};
    const res = e.src === 'weapon' ? await cb.onEquip?.(o.id, o) : await cb.onEquipGear?.(o.id, o);
    if (res === false) return false;
    play('equip');
    const D = curD();
    if (e.src === 'weapon') { D.equipped = o.id; D.weapons.forEach((x) => { x.equipped = x.id === o.id; }); }
    else { D.equippedGear = { ...(D.equippedGear || {}), [o.slot]: o.id }; D.gear.forEach((x) => { if (x.slot === o.slot) x.equipped = x.id === o.id; }); o.isNew = false; }
    pdAfter(); return true;
  }
  // combat93 (Roy's combat spec 9): a weapon dragged onto the off-hand slot: the second weapon (main.js onEquipOff says why not)
  const OFF_CATS = new Set(['sword1', 'axe1', 'dagger']);
  const offable = (e) => !!e && e.src === 'weapon' && OFF_CATS.has(e.cat);
  async function equipOffEntry(e) {
    if (!e) return false;
    if (e.unowned) { ui.toast(tx(IX.notOwned), 2200); return false; }
    if (e.locked) { ui.toast(esc(e.req ? needTx(e.req) : t(UI.locked)), 2500); return false; }
    const cb = inv?.cb || eqCb || {}; if (!cb.onEquipOff) return false;
    const res = await cb.onEquipOff(e.o.id, e.o); if (res === false) return false;
    play('equip'); const D = curD(); D.offWeapon = e.o.id; D.equippedGear = { ...(D.equippedGear || {}), shield: null }; D.gear.forEach((x) => { if (x.slot === 'shield') x.equipped = false; });
    pdAfter(); return true;
  }
  // take off what a slot holds (body76, Roy 10.11: the weapon too, into the satchel: she is left bare-handed, main.js onUnequip)
  async function unequipSlot(slot, e) {
    if (!e) return false;
    const cb0 = inv?.cb || eqCb || {};
    if (slot === 'main' || e.both) {
      if (!cb0.onUnequip) { ui.toast(tx(PD.keepWeapon), 3200); return false; }
      const r = await cb0.onUnequip(); if (r === false) return false;
      sfx('ui'); const D = curD(); D.equipped = null; D.weapons.forEach((x) => { x.equipped = false; });
      pdAfter(); return true;
    }
    const cb = inv?.cb || eqCb || {};
    if (e.offW) { const r = await cb.onEquipOff?.(null); if (r === false) return false; sfx('ui'); curD().offWeapon = null; pdAfter(); return true; } // combat93: the second weapon back into the satchel
    const res = await cb.onEquipGear?.(null, slot, e.o);
    if (res === false) return false;
    sfx('ui');
    const D = curD();
    D.equippedGear = { ...(D.equippedGear || {}), [slot]: null };
    D.gear.forEach((x) => { if (x.slot === slot) x.equipped = false; });
    if (slot === 'mount') (D.mounts || []).forEach((x) => { x.equipped = false; });
    pdAfter(); return true;
  }
  // what is worn in each slot now (a pair, or a two-hander without a shield it may hold, fills the off-hand too)
  function wornMap() {
    const W = entriesOf('weapons'), G = entriesOf('gear'), Mo = entriesOf('mounts'), lvl = heroLvl();
    const main = W.find((e) => e.src === 'weapon' && e.eq) || null, sh = W.find((e) => e.cat === 'shield' && e.eq) || null;
    const m = { main, shield: sh, mount: Mo.find((e) => e.eq) || null };
    if (main && (isPair(main.cat) || (isTwo(main.cat) && !(sh && shieldOk(main, lvl))))) m.shield = { ...main, both: true };
    { const ow = curD().offWeapon, oe = ow && W.find((e) => e.src === 'weapon' && e.o.id === ow); if (oe) m.shield = { ...oe, offW: true }; } // combat93: a second weapon in the off hand
    for (const s of GEAR_ORDER) m[s] = G.find((e) => e.eq && e.o.slot === s) || null;
    return { m, all: [...W, ...G, ...Mo] };
  }
  function pdRender() {
    if (!pvEl) return;
    const { m, all } = wornMap(); pdMap = m; pdAll = all;
    const cell = (s) => {
      const e = m[s], r = e ? rarCls(e.rarity) : '', lab = t(PD_LAB[s]), nm = e ? (e.both ? t(IX.bothHands) : t(e.name)) : t(UI.emptySlotGear);
      return `<button type="button" class="pdslot${e ? ' filled r-' + r : ' empty'}${e?.both ? ' both' : ''}${e?.weak ? ' weak' : ''}" data-slot="${s}"${e ? ` data-k="${esc(e.k)}"` : ''} aria-label="${esc(lab + ': ' + nm)}">
        <span class="tic" ${e ? iconAttr(e.o.icon, e.id, fbIcon(e.o)) : ''}>${e ? '' : catIco(PD_GHOST[s], 'ghost')}</span>${e?.both ? '<i class="pdboth" aria-hidden="true"></i>' : ''}</button>`;
    };
    $('.pdl', pvEl).innerHTML = PD_L.map(cell).join(''); $('.pdr', pvEl).innerHTML = PD_R.map(cell).join('');
  }
  // a worn slot clicked: its section in the bag (to compare with what is there), and its card
  function pdShow(e, slot) {
    if (!inv) return;
    const sec = e.src === 'weapon' || e.cat === 'shield' ? 'weapons' : e.cat === 'mount' ? 'use' : 'gear';
    if (inv.tab !== sec) { inv.tab = sec; renderInv(); }
    const b = pvEl && $(`.pdslot[data-slot="${slot}"]`, pvEl); if (b) itemTipShow(b, pdMap[slot] || e, pdAll);
  }

  // a language switch mid-game: her panel's words follow (its slots are drawn again)
  new MutationObserver(() => {
    if (!pvEl) return;
    $('.pvview', pvEl).title = t(IX.pvDrag); $('canvas', pvEl).setAttribute('aria-label', t(IX.pvTitle));
    for (const c of $$('.pdcol', pvEl)) c.setAttribute('aria-label', t(PD.worn));
    if (inv) { const ttl = $('#invsidettl', inv.el); if (ttl) ttl.textContent = t(IX.pvTitle); setSide(pv.side, true); }
    pdRender();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  // ---- drag and drop between the satchel's cards and the worn slots (pointer events: mouse, pen, and touch on the slots) ----
  let dnd = null;
  const DND_PX = 6;
  function dndDown(ev, el, info) {
    if (ev.button !== 0 || !info.e || dnd) return;
    if (ev.pointerType === 'touch' && el.closest('.scrolly')) return; // a finger on a card scrolls the list (a double tap wears it)
    dnd = { ...info, el, pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, on: false, ghost: null, over: null };
    addEventListener('pointermove', dndMove, true); addEventListener('pointerup', dndUp, true); addEventListener('pointercancel', dndCancel, true); addEventListener('keydown', dndEsc, true);
  }
  function dndEsc(e) { if (e.key === 'Escape' && dnd) { e.stopPropagation(); e.preventDefault(); dndEnd(); } } // (Roy 09.11: Escape puts a dragged card back)
  function dndTargetAt(x, y) {
    const el = document.elementFromPoint(x, y); if (!el) return null;
    const hk = ui.invHook?.target?.(el, dnd.e); if (hk) return { ...hk, hook: true }; // (trading: over the trade window)
    if (dnd.from === 'bag') {
      const bt = DND.targetAt(x, y, ui.dndPayload(dnd.e)); if (bt) return { el: bt.el, ok: bt.ok, bar: bt, payload: ui.dndPayload(dnd.e) }; // Roy 09.11: onto the bar's slots / the keyboard's keys
      const s = dnd.e.kind !== 'item' && el.closest('#previewwin .pdslot'); if (s) return { el: s, ok: s.dataset.slot === slotOfEntry(dnd.e) || (s.dataset.slot === 'shield' && offable(dnd.e)), slot: s.dataset.slot };
      const v = dnd.e.kind !== 'item' && el.closest('#previewwin'); if (v) return { el: $('.pvview', v), ok: true }; // (anywhere on her figure's panel: its own slot)
      // Roy 29.10: let go over the world (the satchel's own backdrop, or the view under it): thrown on the ground
      if (inv?.cb.onToss && dnd.ghost && (el.id === 'inventory' || el.tagName === 'CANVAS')) { const why = inv.cb.tossInfo?.(dnd.e.o.id)?.block; return { el: dnd.ghost, ok: !why, ground: true, why }; }
      return null;
    }
    const b = el.closest('#inventory .invpane'); return b ? { el: b, ok: true } : null; // a worn piece dropped back into the bag
  }
  function dndMove(ev) {
    if (!dnd || ev.pointerId !== dnd.pid) return;
    if (!dnd.on) {
      if (Math.hypot(ev.clientX - dnd.x0, ev.clientY - dnd.y0) < DND_PX) return;
      dnd.on = true; itemTipHide();
      const ic = $('.tic', dnd.el);
      dnd.ghost = h(`<div class="dndghost r-${rarCls(dnd.e.rarity)}" aria-hidden="true"><span class="tic"></span></div>`);
      if (ic) $('.tic', dnd.ghost).style.backgroundImage = getComputedStyle(ic).backgroundImage;
      root.appendChild(dnd.ghost); raise(dnd.ghost);
      document.documentElement.classList.add('dnd-on'); dnd.el.classList.add('dndsrc'); DND.hoverOff(dnd.pid); // (dragglow68: no :hover look under the pointer)
      if (dnd.from === 'bag') DND.mark(ui.dndPayload(dnd.e)); // (dragglow68, Roy 10.11: no target lights up while dragging; this only tells the listeners)
    }
    ev.preventDefault();
    dnd.ghost.style.translate = `${ev.clientX}px ${ev.clientY}px`; // (inv156: moved by translate, not left / top: the hit test just below no longer lays the page out again on every move)
    const tg = dndTargetAt(ev.clientX, ev.clientY);
    if (dnd.over && dnd.over !== tg?.el) dnd.over.classList.remove('dropover', 'dropno');
    if (tg?.ground) tg.el.classList.add(tg.ok ? 'dropover' : 'dropno'); // (only the ghost's own toss label; no slot or pane is marked, dragglow68)
    if (tg?.ground) dnd.ghost.dataset.l = tg.ok ? t(IX.tossHere) : t(IX.tossNo); // (its label under the ghost, style.css)
    dnd.over = tg?.el || null;
  }
  function dndEnd() {
    removeEventListener('pointermove', dndMove, true); removeEventListener('pointerup', dndUp, true); removeEventListener('pointercancel', dndCancel, true); removeEventListener('keydown', dndEsc, true);
    if (!dnd) return;
    if (dnd.on) {
      dnd.ghost?.remove(); document.documentElement.classList.remove('dnd-on'); dnd.el.classList.remove('dndsrc'); DND.hoverOn(dnd.pid);
      for (const x of $$('.dropok, .dropover, .dropno')) x.classList.remove('dropok', 'dropover', 'dropno');
      DND.unmark();
      // the click that ends a drag is not a click on what was dragged
      const eat = (e) => { e.stopPropagation(); e.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 0);
    }
    dnd = null;
  }
  function dndCancel(ev) { if (dnd && ev.pointerId === dnd.pid) dndEnd(); }
  function dndUp(ev) {
    if (!dnd || ev.pointerId !== dnd.pid) return;
    const D0 = dnd, tg = D0.on ? dndTargetAt(ev.clientX, ev.clientY) : null;
    dndEnd();
    if (!D0.on || !tg) return;
    if (tg.hook) { ui.invHook?.drop?.(D0.e, tg, ev); return; }
    if (tg.bar) { if (tg.ok) DND.dropOn(tg.bar, tg.payload, ev); else DND.refuse(tg.el, tg.bar.why || DX.refuse, { x: ev.clientX, y: ev.clientY }); return; }
    if (tg.ground) { tossAsk(D0.el, D0.e); return; }
    if (D0.from === 'bag') {
      if (!tg.ok) { ui.toast(esc(fmt(t(PD.wrongSlot), { s: t(PD_LAB[slotOfEntry(D0.e)]) })), 2600); return; }
      if (tg.slot === 'shield' && offable(D0.e)) { equipOffEntry(D0.e); return; } // combat93: a weapon onto the off hand
      equipEntry(D0.e);
    } else unequipSlot(D0.slot, D0.e);
  }
  // ---- items (potions, maps, quest things, trophies): the same tight grid, a double-click uses one ----
  const itemRar = (it) => (it.kind === 'quest' || it.kind === 'key' ? 'quest' : rar(it.rarity));
  const itemEntry = (it) => ({ k: 'item:' + it.id, id: it.id, o: it, kind: 'item', src: 'item', name: it.name, count: it.count ?? 1 });
  // Roy 28.10: Use holds what she can use (a potion, a map, a scroll, the torn chart: an item marked usable) and her mounts;
  // Items keeps the rest (quest things, keys, trophies, coins, materials)
  const canUse = (it) => !!(it.usable ?? it.kind === 'potion');
  const curItems = () => curD().items || [];
  // by type: the kinds in this order, then the rarest, the highest tier / level, the name
  const KIND_ORDER = ['potion', 'scroll', 'map', 'craft', 'coin', 'key', 'quest', 'relic', 'trophy'];
  const RANK = { quest: 0, common: 0, normal: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
  const kindI = (o) => { const i = KIND_ORDER.indexOf(o.kind); return i < 0 ? KIND_ORDER.length : i; };
  const itemCmp = (a, b) => (kindI(a.o) - kindI(b.o)) || ((RANK[b.o.rarity] ?? 0) - (RANK[a.o.rarity] ?? 0)) || ((b.o.tier ?? b.o.level ?? 0) - (a.o.tier ?? a.o.level ?? 0)) || String(t(a.name)).localeCompare(String(t(b.name)));
  const sortItems = (L0, sec) => (SORTBY[sec] === 'type' ? [...L0].sort(itemCmp) : L0);
  // coins171 (Roy 14.11: "remove seeing how many coins you have as an ITEM"): the drachmas are only the purse in the head
  const bagItems = () => curItems().filter((it) => it.id !== 'drachma');
  const itemsBag = () => sortItems(bagItems().filter((it) => !canUse(it)).map(itemEntry), 'items');
  // the Use bag: the usable things, then the mounts (by kind: horses, chickens, dragons; the ones she has first)
  const useBag = () => [...sortItems(bagItems().filter(canUse).map(itemEntry), 'use'), ...sortBag(bagOf('mounts'), 'mounts')];
  function renderBag(L0, all) {
    inv.cur = { all, byK: new Map(L0.map((e) => [e.k, e])) };
    inv.pane.innerHTML = `<div class="igrid">${L0.map((e) => cellHtml(e)).join('')}${voids(L0.length)}${L0.length ? '' : emptyBag()}</div>${bagRow()}`;
    bindBagRow(); markSel(); invFoot(L0.length);
  }
  function renderItems() { const L0 = itemsBag(); renderBag(L0, L0); }
  function renderUse() { const L0 = useBag(); renderBag(L0, [...L0.filter((e) => e.kind === 'item'), ...entriesOf('mounts')]); }
  async function useItem(it) {
    const cnt = it.count ?? 1, usable = (it.usable ?? it.kind === 'potion') && cnt > 0;
    if (!usable) { sfx('ui'); return false; }
    const res = await inv.cb.onUse?.(it.id, it);
    if (res === false || !inv) return false;
    it.count = typeof res === 'number' ? res : Math.max(0, cnt - 1);
    renderInv(true); return true;
  }
  // =====================================================================================
  // skills window (Roy's spec §20-22): its own window (K, or the HUD's skills button), not part of the satchel, and it does not
  // pause the game. Four trees (skilltree.js): every skill on one node, the path between them, its level, its state.
  // Binding is the satchel's old way, unchanged: BIND opens the keyboard window holding the skill (desktop), the key
  // buttons put it on a place (touch). New: a double-click on a learnt skill casts it, through the same cast the skill bar
  // uses (main.js castSkillId -> skills.js castSkill), with every rule of a cast; it never binds anything.
  // =====================================================================================
  let sk = null;
  ui.skillsOpen = false;
  const SKB = { branch: BRANCHES[0].id, sel: null, seg: null }; // the branch and the skill last looked at (this session)
  // panels83 (Roy 11.11: "shrink it significantly, keeping the same principle"): the trees' grid, smaller. A node is 2 SKG.half wide,
  // its tile starts SKG.top above its point; a path leaves SKG.below under a node (past its name) and ends SKG.above over the
  // next one. The tile sizes themselves are style.css's (#skillwin compact block)
  const SKG = { cw: 84, rh: 88, half: 38, top: 24, below: 40, above: 26, snake: 30 };
  const skOk = () => uiG && uiG.state === 'play' && !uiG.cutscene && !document.getElementById('pause');
  // opts: { data() -> {level, skills, slots, keys, bar, bindKeys, cds}, onAssignSkill, onBindSkill, onKeys, onCast(id) -> bool }
  ui.openSkills = (opts = {}) => {
    if (sk) { Object.assign(sk.opts, opts); skRefresh(true); sk.win.front(); return; }
    sk = { opts, d: null, sig: '', poll: 0, cast: { id: null, t: 0 } };
    sk.el = h(`<div id="skillwin" class="win skwin parch" role="dialog" aria-labelledby="skttl">
      <div class="whead"><h2 id="skttl" class="ribbon"><span>${tx(IX.skills)}</span></h2><span class="wpn"></span>
        <span class="kk" title="${tx(IX.skKeyTip)}"></span><button type="button" class="mt x" aria-label="${tx(UI.close)}" title="${tx(UI.close)}">${ico('close')}</button></div>
      <div class="skload"></div>
      <div class="sktabs" role="tablist" aria-label="${tx(IX.skills)}"></div>
      <div class="skbody"><div class="sktree scrolly"><div class="tgrid"></div></div><div class="skdet detail scrolly"></div></div>
    </div>`);
    root.appendChild(sk.el);
    sk.win = makeDraggable(sk.el, { id: 'skills', handle: $('.whead', sk.el) });
    if (!sk.win.restore()) sk.win.center();
    ui.skillsOpen = true; play('inv_open');
    $('.x', sk.el).onclick = () => ui.closeSkills();
    const tree = $('.sktree', sk.el);
    // one click looks at a skill; a double-click casts it (dblclick fires once per pair of clicks: never a double cast)
    tree.addEventListener('click', (e) => { const b = e.target.closest('.snode'); if (!b) return; if (SKB.sel !== b.dataset.id) { SKB.sel = b.dataset.id; sfx('ui'); skMarkSel(); skDetail(); } });
    tree.addEventListener('dblclick', (e) => { const b = e.target.closest('.snode'); if (b) { e.preventDefault(); skCast(b.dataset.id, b); } });
    tree.addEventListener('keydown', (e) => { const b = e.target.closest('.snode'); if (b && e.key === 'Enter' && e.shiftKey) { e.preventDefault(); skCast(b.dataset.id, b); } });
    skRefresh(true);
    setTimeout(() => sk && $('.snode.sel, .snode', sk.el)?.focus({ preventScroll: true }), 30);
    ui.tip('skillwin', IX.tipSkills);
  };
  ui.closeSkills = () => {
    if (!sk) return;
    play('inv_close');
    sk.win.destroy(); sk.el.remove(); sk = null; ui.skillsOpen = false;
    document.activeElement?.blur?.();
  };
  ui.toggleSkills = () => { if (sk) ui.closeSkills(); else if (skOk()) ui.onOpenSkills?.(); };
  ui.refreshSkills = () => skRefresh(true);
  function skCast(id, el) {
    const d = sk?.d, s = d?.skills.find((x) => x.id === id); if (!s) return;
    const now = performance.now();
    if (sk.cast.id === id && now - sk.cast.t < 450) return; // a third click right after a double-click is not a second cast
    sk.cast = { id, t: now };
    if (!s.learned) { ui.toast(esc(t(IX.castLocked)), 2200); sfx('ui'); return; }
    if (ui.modal || !skOk()) { ui.toast(esc(t(IX.castBlocked)), 2200); sfx('ui'); return; }
    const ok = sk.opts.onCast?.(id);
    if (ok !== false && el?.isConnected) { el.classList.remove('cast'); void el.offsetWidth; el.classList.add('cast'); }
    setTimeout(() => skRefresh(), 60);
  }
  const skCat = () => weaponCat(uiG?.hero, CAT.itemInfo);
  const skIcon = (s, cat) => { const u = skillIconFor(s.id, cat); return u ? `style="background-image:url('${u}')"` : iconAttr(s.icon, s.id, 'bolt'); };
  const BNAME = Object.fromEntries(BRANCHES.map((b) => [b.id, b]));
  function skKeyOf(d, id) { const i = d.slots ? d.slots.indexOf(id) : -1; return i >= 0 && d.keys ? d.keys[i] || null : null; }
  // the whole window from fresh data when anything it shows has changed (learnt skills, places, keys, level, weapon, language)
  function skRefresh(force) {
    if (!sk) return;
    const d = sk.opts.data?.(); if (!d) return;
    const cat = skCat();
    const sig = [d.level, d.skills.filter((s) => s.learned).map((s) => s.id).join(), (d.slots || []).join(), (d.keys || []).join(), cat, t({ he: 'he', en: 'en' }), d.bindKeys, skTV() ? ui.skillViewSig?.() : ''].join('|');
    sk.d = d; sk.cat = cat;
    if (force || sig !== sk.sig) { sk.sig = sig; skRender(); }
    skCooldowns();
  }
  function skCooldowns() {
    const d = sk?.d; if (!d) return;
    for (const b of $$('.snode', sk.el)) { const s = d.skills.find((x) => x.id === b.dataset.id); const left = d.cds?.[b.dataset.id] || 0; const f = s?.cd ? clamp(left / s.cd, 0, 1) : 0; b.style.setProperty('--cd', f.toFixed(3)); b.classList.toggle('cooling', f > 0); }
  }
  // BETA ONLINE (Roy 31.10): online, the window shows the active job's tree (online/jobtreeui.js sets ui.skillView); never in the campaign
  const skTV = () => (isOnline() && ui.skillView ? ui.skillView : null);
  function skRender() {
    const d = sk.d, cat = sk.cat, A = WEAPON_ADAPT[cat] || WEAPON_ADAPT.sword1;
    const TV = skTV()?.(d) || null; sk.tv = TV;
    if (TV?.extra) for (const x of TV.extra) if (!d.skills.some((s) => s.id === x.id)) d.skills.push(x);
    $('.sktabs', sk.el).hidden = false; $('.sktabs', sk.el).style.display = ''; $('.sktabs', sk.el).classList.remove('jtabs');
    $('.wpn', sk.el).innerHTML = `${catIco(cat)}<span>${tx(IX.inHand)}: <b>${tx(TV && uiG?.hero?.W?.name ? uiG.hero.W.name : A.name)}</b></span>`; // (online: the weapon's own name: a bow or a staff is no sword)
    const kk = actionKey('skills'); $('.kk', sk.el).innerHTML = kk && kk !== '—' ? `<kbd>${esc(kk)}</kbd>` : '';
    // the loadout: the places on the bar and their keys (as the satchel's skills tab showed it)
    const keysArr = d.keys || (input.touch ? ['I', 'II', 'III', 'IV'] : ['Q', 'E', 'R', 'F', 'X', 'Z']);
    const reg = input.touch ? [0, 1, 2] : [0, 1, 2, 4, 5], shown = d.bar && !input.touch ? d.bar : [...reg, 3];
    const bindMode = !!d.bindKeys && !input.touch;
    const byId = (id) => d.skills.find((s) => s.id === id);
    $('.skload', sk.el).innerHTML = `<div class="ls-row">${shown.map((i) => { const k = keysArr[i] || '—', s = byId(d.slots?.[i]);
      return `<div class="ls${s ? '' : ' empty'}${i === 3 ? ' ultp' : ''}" data-bz="S" data-bi="${i}" style="--sk:${esc(s?.color || '#d29a3a')}" ${s ? `data-id="${esc(s.id)}"` : ''}><kbd${k === '—' ? ' class="none"' : ''}>${esc(k)}</kbd><span class="tic" ${s ? skIcon(s, cat) : ''}></span><span class="nm">${s ? tx(s.name) : '—'}</span></div>`; }).join('')}</div>
      ${bindMode ? `<button type="button" class="allkeys" title="${tx(UI.allKeysTip)}">${ico('scroll', 1)}<span>${tx(UI.allKeys)}</span></button>` : ''}`;
    const ak = $('.allkeys', sk.el); if (ak) ak.onclick = () => sk.opts.onKeys?.();
    $$('.skload .ls[data-id]', sk.el).forEach((b) => b.addEventListener('click', () => { const id = b.dataset.id, n = TV ? TV.node(id) : nodeOf(id); if (n) { SKB.branch = n.branch; if (n.seg) SKB.seg = n.seg; } SKB.sel = id; sfx('ui'); skRender(); }));
    // the branch tabs, each with how many of its skills she knows
    if (TV) { // BETA ONLINE (Roy 31.10): the active job's tree (online/jobtreeui.js); no job yet: no tabs, no tree
      if (!TV.branches.some((b) => b.id === SKB.branch)) { const n0 = SKB.sel && TV.node(SKB.sel); SKB.branch = n0 && n0.branch !== 'common' ? n0.branch : TV.branches[0]?.id; }
      $('.sktabs', sk.el).classList.toggle('jtabs', true); $('.sktabs', sk.el).hidden = TV.mode !== 'tree'; $('.sktabs', sk.el).style.display = TV.mode !== 'tree' ? 'none' : '';
      const tabOf = (b) => { const ns = b.nodes.filter((x) => byId(x.id)), n = ns.filter((x) => byId(x.id)?.learned).length;
        return `<button type="button" role="tab" class="tab sktab" data-b="${b.id}" aria-selected="${SKB.branch === b.id}" style="--bc:${b.color}">${ico(b.icon)}<span>${tx(b.name)}</span><small dir="ltr">${n}/${ns.length}</small></button>`; };
      // one row per group (the mage: its foundations, then Hecate's attack schools, then Asclepius' support tree), its label first
      const rowsG = []; for (const b of TV.branches) { const last = rowsG[rowsG.length - 1]; if (last && last.g === (b.group || null)) last.bs.push(b); else rowsG.push({ g: b.group || null, bs: [b] }); }
      $('.sktabs', sk.el).innerHTML = TV.mode !== 'tree' ? '' : rowsG.map((r) => `<div class="jtgrp">${r.g ? `<span class="jtg" style="--bc:${r.bs[0].color}">${esc(TV.groupName(r.g))}</span>` : ''}${r.bs.map(tabOf).join('')}</div>`).join('');
    } else $('.sktabs', sk.el).innerHTML = BRANCHES.map((b) => { const ns = branchNodes(b.id), n = ns.filter((x) => byId(x.id)?.learned).length;
      return `<button type="button" role="tab" class="tab sktab" data-b="${b.id}" aria-selected="${SKB.branch === b.id}" style="--bc:${b.color}">${ico(b.icon)}<span>${tx(b.name)}</span><small dir="ltr">${n}/${ns.length}</small></button>`; }).join('');
    $$('.sktab', sk.el).forEach((b) => b.addEventListener('click', () => { if (SKB.branch !== b.dataset.b) { SKB.branch = b.dataset.b; SKB.sel = null; sfx('ui'); skRender(); } }));
    if (TV) { if (TV.mode === 'list') skRenderList(d, cat, TV, byId); else skRenderJob(d, cat, TV, byId); skDetail(); skCooldowns(); return; }
    // the tree: rows top to bottom (the way she grows), the ultimates on the last row; lines from each skill to what it opens
    const B = BNAME[SKB.branch], isPath = B.id === 'path';
    // v31: the Path of Ascent shows one of its twelve segments at a time (three rows: six skills in a snake, the side skill, the
    // segment's ultimate); the chips on top pick the segment, the one she is in by default
    if (isPath && !SKB.seg) SKB.seg = SKB.sel && catEntry(SKB.sel) ? catEntry(SKB.sel).seg : pathSeg(d.level);
    const nodes = isPath ? branchNodes(B.id).filter((n) => n.seg === SKB.seg && byId(n.id)).map((n) => ({ ...n, row: n.row - 3 * (SKB.seg - 1) })) : branchNodes(B.id).filter((n) => byId(n.id));
    const lastRow = Math.max(0, ...nodes.filter((n) => !n.ult).map((n) => n.row)), rowOf = (n) => (n.ult ? lastRow + 1 : n.row);
    const cols = Math.max(1, ...nodes.map((n) => n.col + 1)), rows = lastRow + 2, CW = SKG.cw, RH = SKG.rh, PX = 10, PY = isPath ? 92 : 44; // (panels83: the compact grid, SKG)
    const pos = (n) => [PX + n.col * CW + CW / 2, PY + rowOf(n) * RH + 28];
    if (!SKB.sel || !nodes.some((n) => n.id === SKB.sel)) SKB.sel = (nodes.find((n) => n.start) || nodes[0])?.id || null;
    const W = PX * 2 + cols * CW, Ht = PY + rows * RH + 6;
    const lines = nodes.flatMap((n) => n.req.map((r) => { const m = nodes.find((x) => x.id === r); if (!m) return ''; const [x1, y1] = pos(m), [x2, y2] = pos(n), on = byId(r)?.learned && byId(n.id)?.learned, my = (y1 + y2) / 2;
      if (y1 === y2) { const s1 = Math.sign(x2 - x1); return `<path class="${on ? 'on' : ''}" d="M${x1 + s1 * SKG.snake} ${y1 - 2} L${x2 - s1 * SKG.snake} ${y2 - 2}"/>`; } // (a snake's step along a row)
      return `<path class="${on ? 'on' : ''}${n.ult ? ' u' : ''}" d="M${x1} ${y1 + SKG.below} C${x1} ${my + 10}, ${x2} ${my + 10}, ${x2} ${y2 - SKG.above}"/>`; })).join('');
    const nodeHtml = (n) => {
      const s = byId(n.id), state = nodeState(n.id, { level: d.gate ?? d.level, skills: d.skills.filter((x) => x.learned).map((x) => x.id) }), key = s.learned ? skKeyOf(d, s.id) : null, [x, y] = pos(n); // (gate: Roy 05.12, the campaign's chapter gate, main.js skillData)
      const ce = catEntry(n.id);
      return `<button type="button" class="snode st-${state}${n.ult ? ' ult' : ''}${ce?.ult ? ' ut-' + ce.ult : ''}${ce?.slot === 'side' ? ' side' : ''}${n.start ? ' start' : ''}${SKB.sel === n.id ? ' sel' : ''}" data-id="${esc(n.id)}" style="left:${x - SKG.half}px;top:${y - SKG.top}px;--sk:${esc(s.color || '#d29a3a')}" aria-label="${tx(s.name)}: ${state === 'level' && reqWord(skillLevel(n.id)) ? `${tx(IX.lockedW)}: ${tx(reqWord(skillLevel(n.id)))}` : tx(IX.state[state])}">
        <span class="sic"><span class="tic" ${skIcon(s, cat)}></span><span class="scd" aria-hidden="true"></span>${state === 'level' || state === 'path' || state === 'soon' ? `<span class="lk">${ico('lock', 1)}</span>` : ''}</span>
        ${key ? `<kbd>${esc(key)}</kbd>` : ''}<span class="slv" dir="${reqChip(skillLevel(n.id)) ? 'auto' : 'ltr'}">${reqChip(skillLevel(n.id)) ? tx(reqChip(skillLevel(n.id))) : `${tx(IX.lv)} ${esc(skillLevel(n.id))}`}</span><span class="snm">${tx(s.name)}</span></button>`;
    };
    $('.tgrid', sk.el).className = 'tgrid'; $('.tgrid', sk.el).style.cssText = `width:${W}px;height:${Ht}px;--bc:${B.color}`;
    $('.tgrid', sk.el).innerHTML = `${isPath ? segStrip(SKB.seg, d.skills.filter((x) => x.learned).map((x) => x.id), tx, esc) : ''}<p class="tblurb">${tx(B.blurb)}</p>
      <div class="ultband" style="top:${PY + (lastRow + 1) * RH + 2}px"><span>${tx(IX.ultimate)}</span></div>
      <svg class="tlines" width="${W}" height="${Ht}" aria-hidden="true">${lines}</svg>${nodes.map(nodeHtml).join('')}`;
    $$('.pseg', sk.el).forEach((b) => b.addEventListener('click', () => { const n = +b.dataset.seg; if (n !== SKB.seg) { SKB.seg = n; SKB.sel = null; sfx('ui'); skRender(); } }));
    skDetail(); skCooldowns();
  }
  // the job tree: one category at a time, a row per tier (its title at the side, hers marked), the nodes centred on their row;
  // no job yet: the skills she holds in a row under the line that says to choose a job
  function skRenderJob(d, cat, TV, byId) {
    const start = TV.mode !== 'tree', B = start ? TV.branches[0] : TV.branches.find((b) => b.id === SKB.branch) || TV.branches[0];
    const nodes = (B?.nodes || []).filter((n) => byId(n.id)), CW = SKG.cw, RH = SKG.rh + 4, LB = start ? 0 : 64, PX = 6, PY = start ? 112 : 30;
    const rows = Math.max(1, ...nodes.map((n) => n.row + 1)), cols = Math.max(start ? 4 : 3, B?.cols || 1, ...nodes.map((n) => n.col + 1));
    const inRow = (r) => nodes.filter((n) => n.row === r).length;
    const pos = (n) => [LB + PX + (n.col + (cols - inRow(n.row)) / 2) * CW + CW / 2, PY + n.row * RH + 30];
    if (!SKB.sel || !nodes.some((n) => n.id === SKB.sel)) SKB.sel = (nodes.find((n) => byId(n.id)?.learned) || nodes.find((n) => TV.state(n.id) === 'ready') || nodes[0])?.id || null;
    const W = LB + PX * 2 + cols * CW, Ht = PY + rows * RH + 8;
    const lines = nodes.flatMap((n) => (n.req || []).map((r) => { const m = nodes.find((x) => x.id === r); if (!m) return ''; const [x1, y1] = pos(m), [x2, y2] = pos(n), on = byId(r)?.learned && byId(n.id)?.learned, my = (y1 + y2) / 2;
      return `<path class="${on ? 'on' : ''}${n.ult ? ' u' : ''}" d="M${x1} ${y1 + SKG.below} C${x1} ${my + 10}, ${x2} ${my + 10}, ${x2} ${y2 - SKG.above}"/>`; })).join('');
    const bands = start || B?.id === 'common' ? '' : Array.from({ length: rows }, (_, r) => `<div class="jtrow${TV.curRow === r ? ' cur' : ''}" style="top:${PY + r * RH - 4}px;height:${RH - 4}px"><span>${esc(TV.rowLabel(r, B))}</span></div>`).join('');
    const nodeHtml = (n) => {
      const s = byId(n.id), state = TV.state(n.id), key = s.learned ? skKeyOf(d, s.id) : null, [x, y] = pos(n);
      return `<button type="button" class="snode st-${TV.cls(state)}${n.ult ? ' ult' : ''}${n.start && !start ? ' start' : ''}${SKB.sel === n.id ? ' sel' : ''}" data-id="${esc(n.id)}" style="left:${x - SKG.half}px;top:${y - SKG.top}px;--sk:${esc(s.color || '#d29a3a')}" aria-label="${tx(s.name)}: ${esc(TV.stateText(n.id))}">
        <span class="sic"><span class="tic" ${skIcon(s, cat)}></span><span class="scd" aria-hidden="true"></span>${/^(level|tier|path|soon)$/.test(state) ? `<span class="lk">${ico('lock', 1)}</span>` : ''}</span>
        ${key ? `<kbd>${esc(key)}</kbd>` : ''}<span class="slv" dir="ltr">${esc(TV.lvText(n.id))}</span><span class="snm">${tx(s.name)}</span></button>`;
    };
    const tg = $('.tgrid', sk.el); tg.className = 'tgrid';
    tg.style.cssText = `width:${start ? Math.max(W, 340) : W}px;height:${Ht}px;--bc:${B?.color || '#d29a3a'}`;
    tg.innerHTML = `${start ? `<div class="jtnone">${TV.msg}</div>` : `<p class="tblurb jtblurb">${tx(B.blurb)}</p>`}${bands}
      <svg class="tlines" width="${W}" height="${Ht}" aria-hidden="true">${lines}</svg>${nodes.map(nodeHtml).join('')}`;
  }
  // STAFF (Roy 2.11, online/jobtreeui.js staffView): every skill in one list, a section per profession (its name, its colour,
  // learnt / all), inside it a run per job (Job I · Hoplite...; the mage's paths under their own label), the skills of no
  // profession last. The nodes flow left to right in every language (the window's layout is never mirrored)
  function skRenderList(d, cat, TV, byId) {
    const all = TV.sections.flatMap((S) => S.runs.flatMap((r) => r.ids)).filter((id) => byId(id));
    if (!SKB.sel || !all.includes(SKB.sel)) SKB.sel = all.find((id) => byId(id)?.learned) || all[0] || null;
    const nodeHtml = (id, S) => {
      const s = byId(id); if (!s) return '';
      const state = TV.state(id), key = s.learned ? skKeyOf(d, id) : null;
      return `<button type="button" class="snode st-${TV.cls(state)}${s.ult ? ' ult' : ''}${SKB.sel === id ? ' sel' : ''}" data-id="${esc(id)}" data-sec="${esc(S.id)}" style="--sk:${esc(s.color || '#d29a3a')}" aria-label="${tx(s.name)}: ${esc(TV.stateText(id))}">
        <span class="sic"><span class="tic" ${skIcon(s, cat)}></span><span class="scd" aria-hidden="true"></span>${state === 'soon' ? `<span class="lk">${ico('lock', 1)}</span>` : ''}</span>
        ${key ? `<kbd>${esc(key)}</kbd>` : ''}<span class="slv" dir="ltr">${esc(TV.lvText(id))}</span><span class="snm">${tx(s.name)}</span></button>`;
    };
    const runHtml = (r, S) => { const ids = r.ids.filter((id) => byId(id)); if (!ids.length) return '';
      return `${r.sub ? `<h4 class="stsub">${esc(r.sub)}</h4>` : ''}<div class="strun" data-run="${esc(r.key)}">${r.head ? `<h5 class="strh"><span>${esc(r.head)}</span><small dir="ltr">${ids.length}</small></h5>` : ''}<div class="stnodes">${ids.map((id) => nodeHtml(id, S)).join('')}</div></div>`; };
    const secHtml = (S) => { const ids = S.runs.flatMap((r) => r.ids).filter((id) => byId(id)); if (!ids.length) return '';
      return `<section class="stsec" data-sec="${esc(S.id)}" style="--bc:${esc(S.color)}"><h3 class="stph">${ico(S.icon)}<b>${tx(S.name)}</b><small dir="ltr">${ids.filter((id) => TV.state(id) === 'learned').length}/${ids.length}</small></h3>
        ${S.blurb && t(S.blurb) ? `<p class="stfnote" style="margin:6px 10px 0">${tx(S.blurb)}</p>` : ''}${S.runs.map((r) => runHtml(r, S)).join('')}</section>`; };
    const tg = $('.tgrid', sk.el);
    tg.className = 'tgrid stf'; tg.style.cssText = '';
    tg.innerHTML = `${TV.note ? `<p class="stfnote">${esc(TV.note)}</p>` : ''}${TV.sections.map(secHtml).join('')}`;
    // (a skill picked elsewhere, the loadout above: brought into view once; a refresh never moves the list)
    const sel = $('.snode.sel', tg); if (sel && sk.listSel !== SKB.sel) { if (sk.listSel !== undefined) sel.scrollIntoView({ block: 'nearest' }); sk.listSel = SKB.sel; }
  }
  function skMarkSel() { $$('.snode', sk.el).forEach((b) => b.classList.toggle('sel', b.dataset.id === SKB.sel)); }
  function skDetail() {
    const d = sk.d, cat = sk.cat, s = d.skills.find((x) => x.id === SKB.sel), det = $('.skdet', sk.el);
    if (!s) { det.innerHTML = ''; return; }
    const TV = sk.tv, n = TV ? TV.node(s.id) : nodeOf(s.id), B = (TV ? TV.branches.find((b) => b.id === n?.branch) || TV.branches[0] : BNAME[n?.branch]) || BRANCHES[0], learned = d.skills.filter((x) => x.learned).map((x) => x.id);
    const state = TV ? TV.state(s.id) : nodeState(s.id, { level: d.gate ?? d.level, skills: learned }), lv = TV ? TV.level(s.id) : skillLevel(s.id), A = WEAPON_ADAPT[cat] || WEAPON_ADAPT.sword1;
    const P = damageProfile(SKILLS[s.id] || s);
    const keysArr = d.keys || (input.touch ? ['I', 'II', 'III', 'IV'] : ['Q', 'E', 'R', 'F', 'X', 'Z']);
    const reg = input.touch ? [0, 1, 2] : [0, 1, 2, 4, 5], bindMode = !!d.bindKeys && !input.touch, locked = !s.learned;
    if (!d.slots) d.slots = [];
    const reqs = (n?.req || []).map((r) => { const m = d.skills.find((x) => x.id === r); return m ? `<span class="rq${m.learned ? ' ok' : ''}">${ico(m.learned ? 'check' : 'lock', 1)}${tx(m.name)}</span>` : ''; }).join('');
    const stTxt = TV ? TV.stateText(s.id) : state === 'learned' ? t(IX.state.learned) : state === 'soon' ? t(PX_TXT.soon) : state === 'level' ? (reqWord(lv) ? `${t(IX.lockedW)}: ${t(reqWord(lv))}` : fmt(t(IX.needLv), { n: lv })) : state === 'path' ? fmt(t(IX.needPath), { x: (n.req || []).filter((r) => !learned.includes(r)).map((r) => t(d.skills.find((x) => x.id === r)?.name || r)).join(', ') }) : t(IX.state.ready);
    const ULT = s.ult ? `<span class="ulttag${s.ultTier ? ' ut-' + s.ultTier : ''}">ULTIMATE${s.ultTier ? ' ' + ['I', 'II', 'III', 'IV', 'V'][s.ultTier - 1] : s.rank ? ' ' + 'I'.repeat(Math.min(3, s.rank)) : ''}</span>` : '';
    const isCat = isCatId(s.id);
    const prof = !isCat && P && P.kind !== 'utility' && P.totalDamage ? (P.kind === 'multi' || P.kind === 'ticks' || P.kind === 'waves'
      ? fmt(t(IX.dmgMulti), { n: P.hitCount, p: P.damagePerHit.toFixed(2), tot: (+P.totalDamage).toFixed(2), i: P.tickInterval ? P.tickInterval.toFixed(2) : '—' })
      : fmt(t(IX.dmgOne), { p: (+P.damagePerHit).toFixed(2) })) : '';
    const aff = s.affinity || SKILLS[s.id]?.affinity;
    const bindHtml = () => {
      if (locked) return '';
      if (bindMode) { const i = d.slots.indexOf(s.id), k = i >= 0 ? keysArr[i] || '—' : '—';
        return `<div class="assign bindas">${ULT}<span class="bindrow"><kbd class="bk${k === '—' ? ' none' : ''}" title="${tx(UI.boundTo)}">${esc(k)}</kbd><button type="button" class="bindb" data-skill="${esc(s.id)}" aria-label="${tx(UI.bindAria)}: ${tx(s.name)}" title="${tx(UI.bindAria)}">${tx(UI.bind)}</button></span></div>`; }
      if (s.ult) return `<div class="assign ultas">${ULT}<button class="key${d.slots[3] === s.id ? ' on' : ''}" data-skill="${esc(s.id)}" data-slot="3" aria-pressed="${d.slots[3] === s.id}" aria-label="${tx(UI.assign)} ${esc(keysArr[3])}">${esc(keysArr[3])}</button></div>`;
      return `<div class="assign" role="group" aria-label="${tx(UI.assign)}">${reg.map((i) => `<button class="key${d.slots[i] === s.id ? ' on' : ''}" data-skill="${esc(s.id)}" data-slot="${i}" aria-pressed="${d.slots[i] === s.id}" aria-label="${tx(UI.assign)} ${esc(keysArr[i])}">${esc(keysArr[i])}</button>`).join('')}</div>`;
    };
    det.innerHTML = `
      <div class="dhead"><span class="bigic" style="--rc:${esc(s.color || '#d29a3a')}"><span class="tic" ${skIcon(s, cat)}></span></span>
        <div><h3 class="nm">${tx(s.name)}</h3><div class="tags">${ui.skillProfTag ? `<span class="proftag">${esc(ui.skillProfTag(s.id))}</span>` : ''}<span style="--bc:${B.color}" class="brtag">${tx(B.name)}</span>${ULT}<span class="minlv${lv > d.level ? ' low' : ''}">${esc(reqWord(lv) ? t(reqWord(lv)) : fmt(t(UI.minLevel), { n: lv }))}</span></div></div></div>
      <p class="sstate st-${TV ? TV.cls(state) : state}">${ico(state === 'learned' ? 'check' : state === 'ready' ? 'star' : 'lock', 1)}<span>${esc(stTxt)}</span></p>
      ${TV ? TV.reqHtml(s.id) : reqs ? `<div class="sreq"><span>${tx(IX.path)}:</span>${reqs}</div>` : n?.start ? `<div class="sreq"><span>${tx(IX.firstNode)}</span></div>` : ''}
      ${s.desc ? `<p class="desc">${tx(s.desc)}</p>` : ''}
      ${isCat ? catDetail(s.id, uiG?.hero, t, fmt, esc, !!s.soon) : ''}
      <span class="meta">${s.mana != null ? `<span class="mana">${ico('drop', 1)}${esc(s.mana)} ${tx(UI.mana)}</span>` : ''}${s.cd > 0 ? `<span>${tx(UI.cooldown)} ${esc(Math.round(s.cd * 10) / 10)}${tx(UI.sec)}</span>` : ''}${s.grade && !s.ult && !isCat ? `<span class="tierp">${tx({ he: 'דרגה', en: 'Grade' })} ${['I', 'II', 'III', 'IV', 'V'][s.grade - 1]}</span>` : ''}</span>
      ${prof ? `<p class="dmgp">${ico('sword', 1)}<span>${esc(prof)}</span></p>` : ''}
      ${TV ? '' : (() => { const dp = (SKILLS[s.id] || s).dualPattern || 'none', on = !!A.dual; return `<p class="dualp${on ? ' on' : ''}">${catIco(on ? cat : 'dualSword')}<span>${esc(fmt(t(IX.pat[dp] || IX.pat.none), { n: P?.hitCount || 1 }))}</span></p>`; })()}
      ${TV ? '' : `<p class="wadapt">${catIco(cat)}<span>${esc(fmt(t(IX.adapt), { w: t(A.name) }))}${aff ? ` <small>${tx(AFFINITY_TEXT[aff] || '')}${affinityFits(SKILLS[s.id] || s, cat) ? '' : ` · ${tx(IX.affAny)}`}</small>` : ''}</span></p>`}
      ${TV ? TV.whereHtml(s.id) : !s.learned && s.note ? `<p class="note">${tx(IX.learnAt)}: ${tx(s.note)}</p>` : ''}
      <div class="skbind">${bindHtml()}${s.learned ? `<p class="hint">${tx(IX.dblCast)}</p>` : ''}</div>`;
    // BIND: the keyboard window, holding this skill (main.js openKeys -> keyboard.js): exactly the satchel's old binding
    $$('.bindb', det).forEach((b) => b.addEventListener('click', () => sk.opts.onBindSkill?.(b.dataset.skill)));
    $$('.assign .key', det).forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.skill, i = +b.dataset.slot;
      if (d.slots[i] === id) return;
      const next = [...d.slots]; const j = next.indexOf(id);
      if (j >= 0) next[j] = next[i];
      next[i] = id;
      const res = await sk.opts.onAssignSkill?.(id, i, keysArr[i], next);
      if (res === false || !sk) return;
      play('equip'); skRefresh(true);
    }));
  }
  function skPoll() { if (!sk) return; const now = performance.now(); if (now - sk.poll < 350) return; sk.poll = now; skRefresh(); }
  // every frame (ui.update): a scene, the pause menu or the death screen puts the window away for a while; it comes back after
  function skFrame() {
    if (!sk) return;
    const g = uiG, away = !g || g.state !== 'play' || !!g.cutscene;
    if (away !== sk.away) { sk.away = away; sk.el.classList.toggle('away', away); }
    if (!away) skPoll();
  }
  // ---- quests ----
  // Roy 01.12: the campaign's Story section on top of the quests: the chapter, what to do now (inv.data.story,
  // story.js view(); none online). The quests below it are as they were.
  function storySection(s) {
    if (!s) return '';
    const now = s.objective || UI.storyOn;
    return `<div class="qstory"><h4 class="qh">${tx(UI.storySec)}</h4><div class="qsbody"><b class="qsch">${ico('star', 1)}<span>${tx(s.name)}</span></b>
      <p class="qsnow"><em>${tx(UI.storyNow)}</em> ${tx(now)}</p>
      ${s.marked ? `<p class="qshint">${tx(UI.storyMark)}</p>` : ''}</div></div>`;
  }
  function renderQuests() {
    const list = inv.data.quests; inv.cur = null;
    const story = storySection(inv.data.story);
    if (!list.length) { inv.pane.innerHTML = `${story}<div class="igrid">${voids(0)}${emptyBag(IX.noQuests)}</div>`; invFoot(0); return; }
    // one quest open at a time, in place (v31b: no side panel); '' = all closed
    if (inv.sel.quests !== '' && !list.some((q) => q.id === inv.sel.quests)) inv.sel.quests = (list.find((q) => q.tracked) || list.find((q) => !q.done) || list[0]).id;
    const act = list.filter((q) => !q.done).sort((a, b) => (b.tracked ? 2 : 0) + (b.main ? 1 : 0) - (a.tracked ? 2 : 0) - (a.main ? 1 : 0));
    const fin = list.filter((q) => q.done);
    const row = (q) => { const open = q.id === inv.sel.quests;
      return `<div class="qitem${open ? ' open' : ''}${q.done ? ' done' : ''}${q.main ? ' main' : ''}${q.tracked ? ' trk' : ''}"><button type="button" class="qrow" data-q="${esc(q.id)}" aria-expanded="${open}">
        ${ico(q.done ? 'check' : q.main ? 'star' : 'quest', 1)}<span class="qtt">${tx(q.title)}</span>${q.tracked ? `<span class="trkb">${tx(UI.tracked)}</span>` : q.progress != null ? `<em>${esc(q.progress)}</em>` : ''}</button>${open ? questDetail(q) : ''}</div>`; };
    inv.pane.innerHTML = `${story}<div class="qlist4">${act.length ? `<h4 class="qh">${tx(UI.active)}</h4>${act.map(row).join('')}` : ''}${fin.length ? `<h4 class="qh">${tx(UI.completed)}</h4>${fin.map(row).join('')}` : ''}</div>`;
    invFoot(act.length);
  }
  function questDetail(q) {
    const giver = q.giver ? (NAMES[q.giver] ? NAMES[q.giver] : { n: q.giver, c: '#d29a3a' }) : null;
    return `<div class="qbody">
      ${giver ? `<div class="giver"><span>${tx(UI.from)}</span><b style="color:${esc(lum(giver.c) < .45 ? '#e8c890' : giver.c)}">${tx(giver.n)}</b></div>` : ''}
      ${q.text ? `<p class="desc">${tx(q.text)}</p>` : ''}
      ${q.steps?.length ? `<ul class="steps">${q.steps.map((s) => `<li class="${s.done ? 'ok' : ''}">${ico(s.done ? 'check' : 'diamond', 1)}<span>${tx(s.text ?? s)}</span></li>`).join('')}</ul>` : ''}
      ${q.progress != null ? `<p class="prog">${esc(q.progress)}</p>` : ''}
      ${q.reward ? `<div class="reward"><b>${tx(UI.reward)}</b>${rewardHtml(q.reward)}</div>` : ''}
      ${!q.done && inv.cb.onTrack ? `<button type="button" class="qtrack" data-q="${esc(q.id)}"${q.tracked ? ' disabled' : ''}>${ico('target', 1)}<span>${tx(q.tracked ? UI.tracked : UI.track)}</span></button>` : ''}</div>`;
  }
  async function trackQuest(id) {
    const list = inv.data.quests, q = list.find((x) => x.id === id); if (!q || q.tracked) return;
    const res = await inv.cb.onTrack?.(q.id, q);
    if (res === false || !inv) return;
    list.forEach((x) => { x.tracked = x.id === q.id; }); sfx('ui');
    renderInv(true);
  }
  function rewardHtml(rw) {
    if (rw == null) return '';
    if (Array.isArray(rw)) return rw.map(rewardHtml).join('');
    if (typeof rw === 'string' || rw.he || rw.en) return `<span class="chip">${tx(rw)}</span>`;
    let s = '';
    if (rw.exp && !ui.noLevels) s += `<span class="chip xp">+${esc(rw.exp)} EXP</span>`; // (Roy 05.12: no EXP in the campaign)
    if (rw.gold) s += `<span class="chip gold">${esc(rw.gold)} ${tx(UI.gold)}</span>`;
    for (const it of rw.items || (rw.item ? [rw.item] : [])) s += `<span class="chip r-${rar(it.rarity)}"><span class="tic" ${iconAttr(it.icon, it.id)}></span>${tx(it.name)}${it.count > 1 ? ' ×' + esc(it.count) : ''}</span>`;
    if (rw.text) s += `<span class="chip">${tx(rw.text)}</span>`;
    return s;
  }

  // =====================================================================================
  // quest offer (accept / decline)
  // =====================================================================================
  ui.questOpen = false;
  // need: the quest's level (round 22, Roy): "recommended level N" on the scroll; with level below it Accept is locked
  // ("come back at level N") and the scroll resolves false
  ui.questOffer = ({ giver, title, text, reward, need, level } = {}) => new Promise((resolve) => {
    ui.closeQuestOffer?.();
    sfx('ui');
    const locked = need != null && level != null && level < need;
    const info = typeof giver === 'string' && NAMES[giver] ? NAMES[giver] : null;
    const gname = info ? t(info.n) : giver ? t(giver) : '';
    const gcol = info?.c || '#d29a3a';
    const el = h(`<div id="questoffer" class="overlay qov" role="dialog" aria-modal="true" aria-labelledby="qottl">
      <div class="qscroll"><div class="rod" aria-hidden="true" data-drag></div>
        <div class="sheet scrolly">
          <div class="kicker" data-drag>${ico(locked ? 'quest-dim' : 'quest', 2)}<span>${tx(UI.newQuest)}</span>${ico(locked ? 'quest-dim' : 'quest', 2)}</div>
          ${gname ? `<div class="giver"><span class="name${lum(gcol) < 0.5 ? ' dark' : ''}" style="--spk:${esc(gcol)}"><span class="rb">${esc(gname)}</span></span></div>` : ''}
          <h2 id="qottl">${tx(title)}</h2>
          <div class="mzr" aria-hidden="true"></div>
          ${text ? `<p class="qtext">${tx(text)}</p>` : ''}
          ${reward ? `<div class="reward"><b>${tx(UI.reward)}</b>${rewardHtml(reward)}</div>` : ''}
          ${need != null ? `<p class="reclv${locked ? ' low' : ''}">${ico(locked ? 'lock' : 'star', 2)}<span>${esc(reqWord(need) ? t(reqWord(need)) : fmt(t(UI.recLevel), { n: need }))}</span></p>` : ''}
          ${locked && !reqWord(need) ? `<p class="qlocked">${esc(fmt(t(UI.questLocked), { n: need }))}</p>` : ''}
          <div class="qbtns">${locked ? `<button class="slab accept" disabled>${ico('lock', 2)}<span>${esc(fmt(t(UI.comeBack), { n: need }))}</span></button><button class="slab ghost decline">${tx(UI.ok)}</button>`
            : `<button class="slab accept">${ico('check', 2)}<span>${tx(UI.accept)}</span></button><button class="slab ghost decline">${tx(UI.decline)}</button>`}</div>
        </div>
        <div class="rod" aria-hidden="true" data-drag></div><div class="seal" aria-hidden="true"></div></div></div>`);
    root.appendChild(el);
    ui.questOpen = true; ui._adv = null;
    const prevFocus = document.activeElement;
    const qWin = makeDraggable($('.qscroll', el), { id: 'questoffer', handle: $('.qscroll', el), layer: el }); qWin.restore(); // round 33: dragged by its rods or its head
    const done = (v) => {
      if (!el.isConnected) return;
      qWin.destroy(); el.remove(); ui.questOpen = false; ui.closeQuestOffer = null;
      if (v) play('quest_accept'); else sfx('ui');
      if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
      resolve(v);
    };
    ui.closeQuestOffer = () => done(false);
    $('.accept', el).onclick = (e) => { e.stopPropagation(); if (!locked) done(true); };
    $('.decline', el).onclick = (e) => { e.stopPropagation(); done(false); };
    ui.tip('questOffer', UI.tips.questOffer);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); done(false); }
      if (!moveKey(e)) e.stopPropagation(); // keep Space/T from also advancing dialogue or swinging (nopause: WASD still walk her)
    });
    setTimeout(() => $(locked ? '.decline' : '.accept', el)?.focus(), 30);
  });

  // ---- town shops: the priest (skills), the weaponsmith (weapons), the armourer (gear) and the trader (anything, for relics).
  // Roy r37: a question asked inside a shop (never window.confirm): over the shop's own window, which waits under a dim veil.
  // host: the shop's overlay element. o = { title, text, yes, no (text objects), icon: { icon, id, rarity, kind } | null,
  // qty: { max, value } | null (a number to choose: -, +, All), focus: 'yes' | 'no' (where the focus starts), price(n): the
  // line under the number (a stack's total) }. Resolves { ok, n }. Escape or "no" -> { ok: false }; Enter on the number -> yes.
  // While it is open the shop's own keys (X, Escape) leave the shop alone (they look for .shopask).
  ui.shopAsk = (host, o = {}) => new Promise((resolve) => {
    host.querySelector('.shopask')?.remove();
    const q = o.qty ? { max: Math.max(1, o.qty.max | 0), n: Math.max(1, Math.min(o.qty.max | 0, (o.qty.value ?? o.qty.max) | 0)) } : null;
    const ic = o.icon ? `<span class="bigic r-${rar(o.icon.rarity)}"><span class="tic" ${iconAttr(o.icon.icon, o.icon.id, fbIcon(o.icon))}></span></span>` : '';
    const box = h(`<div class="shopask" role="alertdialog" aria-modal="true" aria-labelledby="saskT" aria-describedby="saskP"><div class="sabox">
      <div class="sahead">${ic}<h3 id="saskT">${tx(o.title)}</h3></div><p id="saskP" dir="auto">${tx(o.text)}</p>
      ${q ? `<div class="saqty"><button type="button" class="slab ghost qm" aria-label="−1">−</button><input id="saskN" type="number" inputmode="numeric" min="1" max="${esc(q.max)}" value="${esc(q.n)}" aria-label="${esc(t(o.qtyLabel || { he: 'כמה', en: 'How many', es: 'Cuántos' }))}"><button type="button" class="slab ghost qp" aria-label="+1">+</button><button type="button" class="slab ghost qa">${tx(o.allLabel || { he: 'הכול', en: 'All', es: 'Todo' })}</button><span class="saline" aria-live="polite"></span></div>` : ''}
      <div class="sabtns qbtns"><button type="button" class="slab go yes">${tx(o.yes || { he: 'כן', en: 'Yes', es: 'Sí' })}</button><button type="button" class="slab ghost no">${tx(o.no || { he: 'ביטול', en: 'Cancel', es: 'Cancelar' })}</button></div></div></div>`);
    host.appendChild(box);
    const prev = document.activeElement, inp = $('#saskN', box), line = $('.saline', box), t0 = performance.now();
    const early = () => performance.now() - t0 < 450; // (the second click of the double click that opened it lands on nothing in it)
    const setN = (v) => { if (!q) return; q.n = Math.max(1, Math.min(q.max, Math.floor(+v) || 1)); inp.value = q.n; if (line && o.price) line.innerHTML = o.price(q.n); };
    setN(q?.n);
    const fin = (ok) => { if (!box.isConnected) return; box.remove(); window.removeEventListener('keydown', keys, true); if (prev?.isConnected) prev.focus?.({ preventScroll: true }); resolve({ ok, n: q ? q.n : 1 }); };
    const keys = (e) => {
      if (!box.isConnected) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sfx('ui'); fin(false); return; }
      if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); e.stopPropagation(); setN(inp.value); fin(true); return; }
      if (e.key === 'Tab') { const f = [...box.querySelectorAll('button, input')]; const i = f.indexOf(document.activeElement); e.preventDefault(); e.stopPropagation(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length]?.focus(); return; }
      if (box.contains(e.target)) e.stopPropagation(); // (the game's keys stay out of the question)
    };
    window.addEventListener('keydown', keys, true);
    if (inp) { inp.onchange = () => setN(inp.value); $('.qm', box).onclick = (e) => { e.stopPropagation(); if (!early()) setN(q.n - 1); }; $('.qp', box).onclick = (e) => { e.stopPropagation(); if (!early()) setN(q.n + 1); }; $('.qa', box).onclick = (e) => { e.stopPropagation(); if (!early()) setN(q.max); }; }
    $('.yes', box).onclick = (e) => { e.stopPropagation(); if (early()) return; if (inp) setN(inp.value); fin(true); };
    $('.no', box).onclick = (e) => { e.stopPropagation(); if (early()) return; sfx('ui'); fin(false); };
    box.addEventListener('pointerdown', (e) => { if (e.target === box) { e.stopPropagation(); if (early()) return; sfx('ui'); fin(false); } }); // (a click on the veil: no)
    sfx('ui');
    setTimeout(() => { const f = inp || $(o.focus === 'yes' ? '.yes' : '.no', box); f?.focus({ preventScroll: true }); if (inp) inp.select?.(); }, 20);
  });
  // o = { who: speaker key, title, intro, wallet: [{ id, name, icon, n }], offers: [{ key, id, name, desc, icon, rarity, kind,
  //   price: [{ id, n, name, icon }], can, owned, note }], sell: { text, n } | null }. onBuy(key) / onSell() do the trade and
  // return the shop's new state (or false); the scroll redraws from it. Resolves when it closes.
  // onSellWin (Roy 27.10, #11): a "Sell" button that closes the shop with 'sell' (the caller opens the sale window, sellwin.js)
  ui.openShop = (o, { onBuy, onSell, onSellWin, data, refresh } = {}) => new Promise((resolve) => {
    ui.closeShop?.();
    sfx('ui');
    ui.shopTip.data(data); // Roy 08.11: the hover cards read the satchel (the worn pieces) through this
    let S = o;
    const qn = new Map(); // Roy 08.11: the quantity chosen for each offer, kept while the list is redrawn
    const info = NAMES[S.who], gname = info ? t(info.n) : '', gcol = info?.c || '#d29a3a';
    const el = h(`<div id="shop" class="overlay qov shopov" role="dialog" aria-modal="true" aria-labelledby="shopttl">
      <div class="qscroll"><div class="rod" aria-hidden="true"></div>
        <div class="sheet shopsheet"><div class="shead"></div><ul class="offers scrolly"></ul><div class="sfoot qbtns"></div></div>
      <div class="rod" aria-hidden="true"></div></div></div>`);
    root.appendChild(el);
    ui.questOpen = true; ui._adv = null;
    // round 33 (Roy): the head (who, wallet) and the foot (sell all, goodbye) always show; only the list between them scrolls.
    // The scroll is a window like the others (winmgr.js): dragged by its head.
    const sheet = $('.sheet', el), shead = $('.shead', el), offersEl = $('.offers', el), sfoot = $('.sfoot', el), prevFocus = document.activeElement;
    const shopWin = makeDraggable($('.qscroll', el), { id: 'shop', handle: shead, layer: el });
    const price = (p) => p.map((c) => `<span class="coin"><i class="tic" ${iconAttr(c.icon, c.id, 'diamond')}></i><b>${esc(c.n)}</b><span class="sr">${tx(c.name)}</span></span>`).join('');
    const shopTags = (f) => {
      const d = f.kind === 'weapon' || f.kind === 'gear' ? itemOf(f.id) : null, mn = f.min || (d ? itemLevel(d) : 0), r = rar(f.rarity);
      // BETA ONLINE (Roy r36): a skill's profession (online/skillprof.js), red when it is not hers; a job piece's stat requirements
      const pf = f.prof ? `<span class="proftag${f.profBlocked || f.profOther ? ' no' : ''}">${tx(f.prof)}</span>` : ''; // (red: not her profession's; r37: another's is sold after a question)
      const rq = Array.isArray(f.reqs) ? f.reqs.map((x) => `<span class="reqtag${x.ok ? '' : ' no'}" dir="ltr">${esc(x.ab)} ${esc(x.need)}</span>`).join('') : '';
      if (!d && !f.min && !pf) return '';
      return `<span class="tags shoptags">${pf}${d ? `<span class="rar r-${r}">${tx(gradeTxt(r))}</span>` : ''}${minLvTag(mn, S.level)}${rq}</span>`;
    };
    // Roy 08.11: quantity. An offer with qmax > 1 (a draught, any stack: shops.js maxBuy) shows -, a number, +, +10 and Max; the Buy
    // button buys that many. The total under it is the price x the number.
    const qOf = (f) => clampQty(qn.get(f.key) || 1, f.qmax || 1);
    const qTotal = (f) => `<span class="qtl">${tx(QTY.total)}</span> ${price(f.price.map((c) => ({ ...c, n: c.n * qOf(f) })))}`;
    const showTip = (li, now) => { const f = li && S.offers.find((x) => x.key === li.dataset.k); if (!f) return; const fd = { kind: f.kind, id: f.id, icon: f.icon, name: f.name, desc: f.desc, rarity: f.rarity, min: f.min, mana: f.mana, cd: f.cd }; if (now) ui.shopTip.show(li, fd); else ui.shopTip.later(li, fd); };
    // Roy 20.11 (shopstock.js): the rotating stock's own line, over its first offer: what it is and the time until new stock. The
    // time is counted here from the moment the state arrived (S.rot.left ms); at zero the list is read again
    let rotAt = performance.now();
    const rotLeft = () => (S.rot ? Math.max(0, S.rot.left - (performance.now() - rotAt)) : 0);
    const rotTxt = () => { const m = Math.ceil(rotLeft() / 60000), hh = Math.floor(m / 60), mm = m % 60;
      return m <= 1 ? { he: 'מלאי חדש בעוד פחות מדקה', en: 'New stock in less than a minute', es: 'Nuevo surtido en menos de un minuto' }
        : hh ? { he: `מלאי חדש בעוד ${hh} שע׳ ${mm} דק׳`, en: `New stock in ${hh} h ${mm} min`, es: `Nuevo surtido en ${hh} h ${mm} min` }
          : { he: `מלאי חדש בעוד ${mm} דק׳`, en: `New stock in ${mm} min`, es: `Nuevo surtido en ${mm} min` }; };
    const rotLine = () => `<li class="stockline"><b>${tx({ he: 'סחורה מתחלפת', en: 'Passing wares', es: 'Mercancía de paso' })}</b><span class="stockleft">${tx(rotTxt())}</span></li>`;
    const rotTick = setInterval(() => {
      if (!S.rot || !el.isConnected) return;
      if (rotLeft() <= 0 && refresh) { const x = refresh(); if (x) { S = x; rotAt = performance.now(); draw(null, true); } return; }
      const sp = $('.stockleft', offersEl), v = t(rotTxt()); if (sp && sp.textContent !== v) sp.textContent = v;
    }, 1000);
    let lastS = S;
    const draw = (focusKey, keepFocus = false) => {
      if (S !== lastS) { lastS = S; rotAt = performance.now(); } // (a new state: its own time left)
      const rotI = S.rot ? S.offers.findIndex((f) => f.rot != null) : -1;
      for (const f of S.offers || []) fixOfferName(f); // (a row's name is the item's own, as the hover card shows it: weapons.js)
      const top = offersEl.scrollTop;
      shead.innerHTML = `
        <div class="kicker">${ico('bag', 2)}<span>${tx(S.title)}</span>${ico('bag', 2)}</div>
        ${gname ? `<div class="giver"><span class="name${lum(gcol) < 0.5 ? ' dark' : ''}" style="--spk:${esc(gcol)}"><span class="rb">${esc(gname)}</span></span></div>` : ''}
        ${S.intro ? `<p class="qtext">${tx(S.intro)}</p>` : ''}
        <div class="wallet">${S.wallet.map((w) => `<span class="coin"><i class="tic" ${iconAttr(w.icon, w.id, 'diamond')}></i><b>${esc(w.n)}</b><span>${tx(w.name)}</span></span>`).join('')}</div>
        <div class="mzr" aria-hidden="true"></div>`;
      ui.shopTip.hide();
      offersEl.innerHTML = `${S.offers.length ? S.offers.map((f, fi) => `${fi === rotI ? rotLine() : ''}<li class="offer r-${rar(f.rarity)}${f.owned ? ' owned' : ''}" data-k="${esc(f.key)}">
          <span class="bigic r-${rar(f.rarity)}"><span class="tic" ${iconAttr(f.icon, f.id, fbIcon(f))}></span></span>
          <span class="otx"><b class="nm r-${rar(f.rarity)}">${tx(f.name)}</b>${shopTags(f)}${f.desc ? `<small>${tx(f.desc)}</small>` : ''}${f.note ? `<small class="note${f.lowLv ? ' lowlv' : ''}">${tx(f.note)}</small>` : ''}${f.unfit ? `<small class="note unfit">${ico('warn', 1)}<span>${tx(f.unfit)}</span></small>` : ''}</span>
          <span class="obuy"><span class="price">${price(f.price)}</span>
            ${f.qmax > 1 ? `${qtyHtml({ esc, t }, { n: qOf(f), max: f.qmax })}<span class="qtot" aria-live="polite">${qTotal(f)}</span>` : ''}
            <button type="button" class="slab buy" data-k="${esc(f.key)}" ${f.can ? '' : 'disabled'}>${f.owned ? (f.can ? tx({ he: 'לקנות עוד', en: 'Buy another' }) : tx({ he: 'כבר שלך', en: 'Owned' })) : tx({ he: 'לקנות', en: 'Buy' })}</button></span></li>`).join('')
          : `<li class="empty-note"><p>${tx({ he: 'אין כרגע מה להציע לך.', en: 'Nothing to offer you right now.' })}</p></li>`}`;
      offersEl.scrollTop = top;
      sfoot.innerHTML = `${onSellWin ? `<button type="button" class="slab sellwin">${ico('bag', 2)}<span>${tx({ he: 'למכור', en: 'Sell' })}</span></button>` : ''}${S.sell ? `<button type="button" class="slab sell" ${S.sell.n ? '' : 'disabled'}>${ico('star', 2)}<span>${tx(S.sell.text)}</span></button>` : ''}
          <button type="button" class="slab ghost close">${tx({ he: 'להתראות', en: 'Goodbye' })}</button>`;
      // Roy 27.10 (#4): a second copy of something she owns costs the same money and shows nowhere but a "x2" in the satchel, so
      // "Buy another" asks once more before it takes the coins (a double click or a held Enter used to buy it again unseen)
      let armed = null;
      $$('.buy', sheet).forEach((b) => { b.onclick = (e) => {
        e.stopPropagation(); const f = S.offers.find((x) => x.key === b.dataset.k);
        if (f?.owned && armed !== b.dataset.k) { armed = b.dataset.k; b.classList.add('arm'); b.textContent = t({ he: 'בטוח? עוד עותק', en: 'Sure? Another copy' }); sfx('ui'); setTimeout(() => { if (armed === b.dataset.k && b.isConnected) { armed = null; draw(); } }, 8000); return; }
        // Roy r37: another profession's skill is sold after a question of its own (online/skillprof.js profAsk: whose it is, that
        // it works only while that profession is her active job, "Buy it anyway?")
        if (f?.confirm && !b.dataset.asked) {
          ui.shopAsk(el, { ...f.confirm, icon: f, focus: 'no' }).then((a) => { if (!a.ok || !b.isConnected) { if (b.isConnected) b.focus({ preventScroll: true }); return; } b.dataset.asked = '1'; b.click(); });
          return;
        }
        armed = null; const k = b.dataset.k, n = f?.qmax > 1 ? qOf(f) : 1, r = n > 1 ? onBuy?.(k, n) : onBuy?.(k);
        ui.shopTip.fresh();
        const fin = (x) => { if (!sheet.isConnected) return; if (x) { S = x; play('equip'); draw(k); } else { sfx('ui'); draw(k); } };
        if (r && typeof r.then === 'function') { b.disabled = true; r.then(fin, () => fin(null)); } else if (r) { S = r; play('equip'); draw(k); } else sfx('ui'); }; }); // (the skill economy: a skill paid on the server answers later, online/jobshops.js)
      $$('.offer', offersEl).forEach((li) => {
        const f = S.offers.find((x) => x.key === li.dataset.k), box = $('.qty', li); if (!f || !box) return;
        const tot = $('.qtot', li), buy = $('.buy', li);
        for (const c of box.querySelectorAll('button, input')) if (!f.can) c.disabled = true;
        wireQty(box, { get: () => qOf(f), set: (n) => qn.set(f.key, n), max: () => f.qmax, onChange: (n) => { tot.innerHTML = qTotal(f); if (buy && !buy.classList.contains('arm') && !f.owned) buy.textContent = n > 1 ? fmt(t(QTY.buyN), { n }) : t({ he: 'לקנות', en: 'Buy' }); }, onEnter: () => buy?.click() });
        if (qOf(f) > 1 && buy && !f.owned) buy.textContent = fmt(t(QTY.buyN), { n: qOf(f) });
      });
      const sw = $('.sellwin', sheet); if (sw) sw.onclick = (e) => { e.stopPropagation(); done('sell'); };
      const sl = $('.sell', sheet); if (sl) sl.onclick = (e) => { e.stopPropagation(); const r = onSell?.(), fin = (x) => { if (x && sheet.isConnected) { S = x; play('equip'); draw(); } }; if (r && typeof r.then === 'function') r.then(fin, () => {}); else fin(r); };
      $('.close', sheet).onclick = (e) => { e.stopPropagation(); done(); };
      if (!keepFocus) setTimeout(() => ($(`.buy[data-k="${focusKey}"]`, sheet) || $('.close', sheet))?.focus({ preventScroll: true }), 20);
    };
    // a sale made in the sell window beside it (sellwin.js, 'shop:sold') redraws the list in place, the focus where it was
    const onSold = () => { if (refresh && el.isConnected) { const x = refresh(); if (x) { S = x; draw(null, true); } } };
    document.addEventListener('shop:sold', onSold);
    const done = (v) => {
      if (!el.isConnected) return;
      document.removeEventListener('shop:sold', onSold); clearInterval(rotTick);
      if (typeof v === 'string') el.dataset.swap = '1'; // (inv156: on to the sale window: shopdock.js keeps the satchel)
      shopWin.destroy(); el.remove(); ui.questOpen = false; ui.closeShop = null; sfx('ui'); window.removeEventListener('keydown', keyClose, true);
      ui.shopTip.hide(); ui.shopTip.data(null);
      if (prevFocus && prevFocus.isConnected && prevFocus !== document.body) prevFocus.focus?.({ preventScroll: true }); else document.activeElement?.blur?.();
      resolve(typeof v === 'string' ? v : undefined);
    };
    ui.closeShop = () => done();
    // (round 30, Roy: no tip note at the foot of the screen with a shop)
    // X or Escape closes any shop, wherever the focus is (caught before the game's own keys)
    const keyClose = (e) => { if (el.querySelector('.shopask')) return; if ((e.code === 'KeyX' && e.target?.tagName !== 'INPUT') || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } }; // (a question open: its own keys, ui.shopAsk)
    window.addEventListener('keydown', keyClose, true);
    // Roy 08.11: the hover card (and on keyboard focus / the controller's Y): the satchel's own card with the item's stats
    offersEl.addEventListener('mouseover', (ev) => { const li = ev.target.closest('.offer[data-k]'); if (li) showTip(li, false); });
    offersEl.addEventListener('mouseout', (ev) => { const li = ev.target.closest('.offer[data-k]'); if (li && !li.contains(ev.relatedTarget)) ui.shopTip.hide(); });
    offersEl.addEventListener('focusin', (ev) => { const li = ev.target.closest('.offer[data-k]'); if (li && ev.target.matches(':focus-visible')) showTip(li, true); });
    offersEl.addEventListener('focusout', (ev) => { if (!ev.relatedTarget || !ev.relatedTarget.closest?.('.offer[data-k]')) ui.shopTip.hide(); });
    offersEl.addEventListener('scroll', () => ui.shopTip.calm(), { passive: true }); // (a card that is showing goes; one about to show still comes)
    el.addEventListener('keydown', (e) => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); if (e.key === 'Escape' && !el.querySelector('.shopask')) { e.preventDefault(); done(); } if (!moveKey(e)) e.stopPropagation(); }); // (nopause: WASD still walk her; a held Enter does not buy again and again)
    draw();
    shopWin.restore();
  });

  // Escape (main.js pause chain, after the map, the satchel and the scrolls): the frontmost floating window closes first
  ui.closeFrontWin = () => {
    const f = frontmost(); if (!f) return false;
    if (f.id === 'skills' && sk) { ui.closeSkills(); return true; }
    return false;
  };
  // round 33: every window that opens over the game (pause, map, satchel, shops, scrolls, the key window, the death screen) comes up
  // above the floating windows that are already open (they share one stacking order, winmgr.js)
  new MutationObserver((recs) => { for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1 && (n.classList.contains('overlay') || n.classList.contains('kbov')) && !n.style.zIndex) raise(n); }) // (a window's own backdrop is stacked by its window)
    .observe(root, { childList: true });

  ui.relabel();
  Object.defineProperty(ui, 'modal', { get: () => ui.mapOpen || ui.invOpen || ui.questOpen });
  return ui;
}
