// Roy 03.12 (campgear, CAMPAIGN ONLY): builds js/campgear/data.js from the design package
// (SerpentsOath_Campaign_Equipment.json, the design source of truth, not a runtime import) and the binding table below.
//   node tools/campgear_data.mjs /mnt/project-files/serpents-oath/spec-1203/SerpentsOath_Campaign_Equipment.json
// What comes from the package: ids, names, family, chapter, reward flag, recommended level, source type, rarity, set bonuses.
// What is bound here (the repository audit, Documentation/CAMPGEAR.md): the Hebrew names, the procedural kit and palette each
// model is built from (gearkit.js / gear_armor.js kits in the item's own colours + its own motif parts), the passive's archetype
// (the package's proposal mapped onto the hooks the game has), and the campaign level (the package's 15-200 remapped).
import { readFileSync, writeFileSync } from 'node:fs';

const SRC = process.argv[2] || '/mnt/project-files/serpents-oath/spec-1203/SerpentsOath_Campaign_Equipment.json';
const D = JSON.parse(readFileSync(SRC, 'utf8'));

// [he name, kit, [main, accent, cloth, glow], motifs, passive trigger, passive effect]
//   triggers: nth (every 3rd landed hit), roll (first hit after a roll), hurt (first hit after she is struck: the package's
//   "guard", she has no guard), heavy (a heavy or finishing blow), first (first hit on a new foe), flank (a hit from behind or
//   the side), same (3rd hit in a row on one foe), alt (every 2nd hit: a pair's alternating hands), crit, low (foe under 35%)
//   effects: strike (a bonus hit), burn, slow, heal, haste, ward (less damage taken a moment), bleed
const WA = {
  W001: ['חנית שבועת הגחלת', 'sparta', ['#b8742e', '#d8402a', '#b02a1e', '#ff8a3a'], ['pennant', 'laurel'], 'roll', 'burn'],
  W002: ['חרב הגאות מזכוכית', 'tide', ['#5ab4d8', '#e0b040', '#e8f4f8', '#9ae8ff'], ['crystal'], 'nth', 'slow'],
  W003: ['להבי ניב האורקל', 'delphi', ['#8a5ac8', '#d8b04a', '#5a3a8a', '#c8a0ff'], ['leaf'], 'roll', 'strike'],
  W004: ['רומח המבוך', 'argive', ['#b8843a', '#c82a24', '#8a1a14', '#ffd070'], ['ribbon', 'meander'], 'heavy', 'strike'],
  W005: ['קופיץ המעבורן', 'styx', ['#4a4058', '#8a5ac8', '#3a2a4a', '#c8a0ff'], ['chain', 'lantern'], 'heavy', 'strike'],
  W006: ['להבי כלב האש', 'cyclops', ['#4a3a34', '#ff6a2a', '#5a1a10', '#ff8a3a'], ['head'], 'same', 'burn'],
  W007: ['חנית קוץ הארינייה', 'nemesis', ['#9a2a2a', '#2f8a3e', '#4a1010', '#ff4a4a'], ['thorn'], 'first', 'bleed'],
  W008: ['להב כתר הסטיקס', 'tartarus', ['#3a3044', '#9a5ad8', '#3a1a4a', '#c88aff'], ['crown'], 'alt', 'strike'],
  W009: ['הלברד גל השיטפון', 'tide', ['#3a8ab0', '#e0b040', '#1a4a6a', '#8ae0ff'], ['halberd', 'head'], 'flank', 'slow'],
  W010: ['חרב השמש של הזקיף', 'helios', ['#f0e8d0', '#e8b840', '#fff6e0', '#fff1a8'], ['disc'], 'hurt', 'strike'],
  W011: ['סכיני הסדק של הרמס', 'artemis', ['#4a8ad8', '#e8e8f0', '#2a4a8a', '#9ad8ff'], ['wing'], 'roll', 'strike'],
  W012: ['חנית־ענק נפילת הכור', 'cyclops', ['#c86a2a', '#ffb040', '#3a2a24', '#ffa040'], ['chain'], 'nth', 'burn'],
  W013: ['להבי קושר הנדרים', 'olympian', ['#f4f0e6', '#e8b840', '#ffffff', '#fff1b0'], ['ribbon'], 'alt', 'ward'],
  W014: ['חרב הקולוסוס של המלחמה', 'sparta', ['#d8a030', '#c82a24', '#a81a14', '#ffd070'], ['head', 'pennant'], 'heavy', 'strike'],
  W015: ['חנית טופר הסערה', 'zeus', ['#3a6ad8', '#e8e8f0', '#2a3a8a', '#9ad8ff'], ['wing'], 'roll', 'strike'],
  W016: ['חנית שוט הרה', 'olympian', ['#e8b840', '#8a3ab0', '#6a2a8a', '#ffe490'], ['ribbon'], 'same', 'slow'],
  W017: ['חרב השובל האדום של ארס', 'sparta', ['#3a2a2a', '#c82a24', '#8a1a14', '#ff4a3a'], ['disc'], 'nth', 'strike'],
  W018: ['להבי נוצת השרשרת', 'athena', ['#f4ecd8', '#e8b840', '#c8c0b0', '#fff1b0'], ['wing', 'chain'], 'flank', 'haste'],
  W019: ['חנית משפט אבי הסערה', 'zeus', ['#3a5ad8', '#f0c040', '#2a3a8a', '#bfe8ff'], ['prongs'], 'heavy', 'strike'],
  W020: ['קוטל האלים של הלהבה האחרונה', 'helios', ['#e8b030', '#3a2a1a', '#ffe0a0', '#fff1a8'], ['disc', 'flame'], 'hurt', 'ward'],
  W021: ['רומח מטע הארד', 'argive', ['#b8843a', '#5a9a3a', '#6a8a3a', '#d8ff8a'], ['laurel'], 'first', 'heal'],
  W022: ['להב סמל נמאה', 'dawn', ['#e0b040', '#8a5a24', '#f0d8a0', '#ffe490'], ['head'], 'heavy', 'strike'],
  W023: ['סכיני רוח הזית', 'delphi', ['#d8b04a', '#6a9a44', '#4a6a2a', '#e8ffb0'], ['leaf'], 'alt', 'haste'],
  W024: ['חנית־ענק ניב השיש', 'athena', ['#ecebe4', '#c8b070', '#b8b6ac', '#fff1b0'], ['head'], 'hurt', 'strike'],
  W025: ['דורי רוח המלח', 'tide', ['#3a7ab0', '#f0e4d0', '#1a4a6a', '#9ae8ff'], ['shell'], 'first', 'slow'],
  W026: ['להבי מראת הגורגונה', 'nemesis', ['#c8ccd8', '#4a8a4a', '#2a4a2a', '#d8ffe0'], ['disc'], 'roll', 'strike'],
  W027: ['חרב שער האריות', 'dawn', ['#e0b040', '#3a6ad8', '#2a4a8a', '#ffe490'], ['ribbon'], 'heavy', 'ward'],
  W028: ['קוצר הרימון', 'sparta', ['#a81a2a', '#e8b840', '#6a1018', '#ff5a6a'], ['gem'], 'same', 'bleed'],
  W029: ['חנית באר הירח', 'artemis', ['#c8cce0', '#8a3ab0', '#4a3a6a', '#d8c0ff'], ['crescent', 'orb'], 'first', 'strike'],
  W030: ['ניבי גפן האפר', 'hunt', ['#5a5048', '#ff7a2a', '#2a2420', '#ff8a3a'], ['thorn'], 'nth', 'burn'],
  W031: ['חרב היקינתון', 'delphi', ['#c0c4d0', '#8a5ac8', '#4a3a6a', '#d8b0ff'], ['flower'], 'heavy', 'heal'],
  W032: ['חנית כבשן הקיקלופ', 'cyclops', ['#8a7a6a', '#ff8a2a', '#4a3a2a', '#ffa040'], ['chain'], 'nth', 'strike'],
  W033: ['חרב בוקעת השונית', 'tide', ['#3ac0b8', '#f0e4d0', '#1a6a6a', '#9affe8'], ['shell'], 'heavy', 'slow'],
  W034: ['פגיוני נשיכת הדפנה', 'delphi', ['#d8b04a', '#3a9a4a', '#2a5a2a', '#c8ff8a'], ['laurel'], 'flank', 'haste'],
  W035: ['חנית המירמידון', 'sparta', ['#b8843a', '#c82a24', '#8a1a14', '#ffd070'], ['pennant'], 'same', 'strike'],
  W036: ['להב מקהלת השחר', 'helios', ['#fff6e0', '#e8b840', '#f4ecd8', '#fff1a8'], ['wing'], 'hurt', 'strike'],
  W037: ['סכיני הזית השחור', 'nemesis', ['#3a3a34', '#8a3ab0', '#1a1a14', '#c88aff'], ['leaf'], 'first', 'bleed'],
  W038: ['חרב שוברת המקדשים', 'titans', ['#a8a090', '#c82a24', '#6a6458', '#ffd070'], ['column'], 'heavy', 'strike'],
  W039: ['חנית שובל הסירנה', 'tide', ['#3ab0c8', '#f0e4d0', '#2a7aa0', '#9affff'], ['shell', 'ribbon'], 'roll', 'strike'],
  W040: ['להבי סליל הגחלים', 'cyclops', ['#3a3430', '#ff6a1a', '#4a2010', '#ff8a3a'], ['head'], 'nth', 'burn'],
  W041: ['חרב אבן השבועה', 'olympian', ['#c8ccd8', '#3a6ad8', '#4a5a8a', '#9ad8ff'], ['disc'], 'hurt', 'ward'],
  W042: ['חנית קוץ הבזיליסק', 'hunt', ['#4a8a3a', '#c8d86a', '#2a4a20', '#c8ff6a'], ['thorn'], 'same', 'slow'],
  W043: ['פגיוני הבזק הצוף', 'artemis', ['#e8a030', '#f0c0d0', '#a86a20', '#ffd890'], ['wing'], 'crit', 'heal'],
  W044: ['חנית־ענק זרם המעמקים', 'tide', ['#2ab0b0', '#e0b040', '#1a5a6a', '#9affe8'], ['prongs'], 'flank', 'strike'],
  W045: ['חרב סריג השמיים', 'olympian', ['#e8eef8', '#3a6ad8', '#c8d8f0', '#cfe8ff'], ['star'], 'heavy', 'strike'],
  W046: ['רומח מגן האובסידיאן', 'tartarus', ['#2a2a34', '#8a3ab0', '#2a1a3a', '#c88aff'], ['gem'], 'hurt', 'ward'],
  W047: ['חרב צלקת השמש', 'helios', ['#e8902a', '#ffd070', '#a85a1a', '#ffc060'], ['flame'], 'heavy', 'burn'],
  W048: ['להבי צעד הלחישה', 'athena', ['#f4ecd8', '#e8b840', '#c8c0b0', '#fff1b0'], ['wing'], 'roll', 'haste'],
  W049: ['חנית שורש הטיטאן', 'titans', ['#6a5a3a', '#4a8a3a', '#3a2a1a', '#a8ff6a'], ['thorn'], 'nth', 'slow'],
  W050: ['חרב האש הלבנה', 'athena', ['#f4f4f0', '#ffd070', '#e0e0d8', '#fffbe0'], ['wing', 'flame'], 'heavy', 'strike'],
  W051: ['סכיני סמל הגריפון', 'zeus', ['#3a6ad8', '#e8b840', '#2a3a8a', '#bfe8ff'], ['head'], 'same', 'strike'],
  W052: ['רומח קציר הכוכבים', 'olympian', ['#e8b840', '#3a4ad8', '#2a2a6a', '#fff1a8'], ['rings', 'star'], 'nth', 'strike'],
  W053: ['להב דפנת האבדון', 'nemesis', ['#3a2a2a', '#a81a2a', '#4a1010', '#ff4a5a'], ['laurel'], 'low', 'strike'],
  W054: ['להבי ניב קצף הים', 'tide', ['#5ad8c8', '#f0f4f0', '#2a8a8a', '#c8fff4'], ['shell'], 'alt', 'strike'],
  W055: ['חנית־ענק גפן הברזל', 'titans', ['#4a4a50', '#5a9a3a', '#6a2a8a', '#b8ff7a'], ['thorn', 'gem'], 'hurt', 'strike'],
  W056: ['חרב להבת הירח', 'artemis', ['#3a4a9a', '#c8d8ff', '#1a2a5a', '#a8c8ff'], ['crescent'], 'roll', 'burn'],
  W057: ['חנית סערת הסדק', 'chaos', ['#5a2a8a', '#e8b840', '#2a1a4a', '#d08aff'], ['rings'], 'nth', 'strike'],
  W058: ['פגיוני צל המלך', 'tartarus', ['#3a2050', '#e8b840', '#2a1034', '#c88aff'], ['crown'], 'flank', 'strike'],
  W059: ['חרב קולוסוס כור האלים', 'cyclops', ['#e8782a', '#ffd070', '#3a2a24', '#ffa040'], ['chain'], 'hurt', 'strike'],
  W060: ['שובר הקץ האליזי', 'helios', ['#fff6e0', '#e8b840', '#f4ecd8', '#fffbe0'], ['laurel'], 'heavy', 'heal'],
};
// sets: [he name, armour kit, [main, accent, cloth, glow]]
const SA = {
  S001: ['מערכת עולי הגחלת', 'sparta', ['#a8642e', '#c82a24', '#8a1a14', '#ff8a3a']], S002: ['מערכת ימאי הגאות', 'tide', ['#3a8ab8', '#f0f4f8', '#e8f0f4', '#9ae8ff']],
  S003: ['מערכת צעיף האורקל', 'delphi', ['#e8e0d0', '#8a5ac8', '#6a4a9a', '#c8a0ff']], S004: ['מערכת סוהר המבוך', 'argive', ['#b8843a', '#e0b040', '#7a5a2a', '#ffd070']],
  S005: ['מערכת דמדומי המעבורן', 'styx', ['#2a2430', '#8a5ac8', '#3a2a4a', '#c8a0ff']], S006: ['מערכת צייד כלב האש', 'cyclops', ['#3a2a24', '#ff6a2a', '#5a1a10', '#ff8a3a']],
  S007: ['מערכת נדר הקוצים', 'hunt', ['#4a7a3a', '#c83a4a', '#2a4a20', '#ff8a9a']], S008: ['מערכת כתר הסטיקס', 'tartarus', ['#3a2050', '#9a5ad8', '#2a1034', '#c88aff']],
  S009: ['מערכת שודד השיטפון', 'tide', ['#2a5a9a', '#e0b040', '#1a3a6a', '#8ae0ff']], S010: ['מערכת זקיף השחר', 'helios', ['#f4ecd8', '#e8b840', '#fff6e0', '#fff1a8']],
  S011: ['מערכת רץ הסדק', 'artemis', ['#3a6ad8', '#e8e8f0', '#2a4a8a', '#9ad8ff']], S012: ['מערכת כבול הכור', 'cyclops', ['#c86a2a', '#ffb040', '#3a2a24', '#ffa040']],
  S013: ['מערכת שומרת הנדר', 'olympian', ['#f4f0e6', '#e8b840', '#ffffff', '#fff1b0']], S014: ['מערכת הופליט המלחמה', 'sparta', ['#b8542a', '#e0b040', '#a81a14', '#ffd070']],
  S015: ['מערכת טופר הסערה', 'zeus', ['#3a5ad8', '#e8e8f0', '#2a3a8a', '#9ad8ff']], S016: ['מערכת נול הרה', 'olympian', ['#8a3ab0', '#e8b840', '#f0e8f4', '#ffe490']],
  S017: ['מערכת ליקוי המלחמה', 'tartarus', ['#2a1a1a', '#c82a24', '#1a1010', '#ff4a3a']], S018: ['מערכת נוצת השרשרת', 'athena', ['#f4ecd8', '#e8b840', '#e0d8c8', '#fff1b0']],
  S019: ['מערכת אבי הסערה', 'zeus', ['#2a4ab8', '#f0c040', '#1a2a7a', '#bfe8ff']], S020: ['מערכת הלהבה האחרונה', 'helios', ['#e8b030', '#2a1a10', '#3a2a1a', '#fff1a8']],
  S021: ['מערכת מטע הארד', 'argive', ['#b8843a', '#5a9a3a', '#6a8a3a', '#d8ff8a']], S022: ['מערכת חלוץ נמאה', 'dawn', ['#e0b040', '#8a5a24', '#c8902a', '#ffe490']],
  S023: ['מערכת רוח הזית', 'delphi', ['#e8e0c8', '#6a9a44', '#c8d8a0', '#e8ffb0']], S024: ['מערכת ניב השיש', 'athena', ['#ecebe4', '#c8b070', '#d8d4c8', '#fff1b0']],
  S025: ['מערכת נוסע רוח המלח', 'tide', ['#3a7ab0', '#f0e4d0', '#2a5a8a', '#9ae8ff']], S026: ['מערכת מראת הגורגונה', 'nemesis', ['#4a6a4a', '#c8ccd8', '#2a4a2a', '#d8ffe0']],
  S027: ['מערכת שער האריות', 'dawn', ['#a81a14', '#e0b040', '#8a1a14', '#ffe490']], S028: ['מערכת חצר הרימון', 'sparta', ['#a81a2a', '#e8b840', '#6a1018', '#ff5a6a']],
  S029: ['מערכת באר הירח', 'artemis', ['#e0dcf0', '#8a3ab0', '#6a4a9a', '#d8c0ff']], S030: ['מערכת ציד גפן האפר', 'hunt', ['#3a3430', '#ff7a2a', '#2a2420', '#ff8a3a']],
  S031: ['מערכת משמר היקינתון', 'argive', ['#b8843a', '#8a5ac8', '#5a3a8a', '#d8b0ff']], S032: ['מערכת כור הקיקלופ', 'cyclops', ['#8a5a2a', '#ff8a2a', '#3a2a1a', '#ffa040']],
  S033: ['מערכת בוקעת השונית', 'tide', ['#3ac0b8', '#f08a6a', '#1a6a6a', '#9affe8']], S034: ['מערכת נשיכת הדפנה', 'delphi', ['#d8b04a', '#3a9a4a', '#2a5a2a', '#c8ff8a']],
  S035: ['מערכת מפקד המירמידונים', 'sparta', ['#b8843a', '#c82a24', '#8a1a14', '#ffd070']], S036: ['מערכת מקהלת השחר', 'helios', ['#fff6e0', '#e8b840', '#f4ecd8', '#fff1a8']],
  S037: ['מערכת הזית השחור', 'nemesis', ['#2a2a24', '#d8b04a', '#1a1a14', '#e8d080']], S038: ['מערכת שוברת המקדשים', 'titans', ['#a8a090', '#c82a24', '#8a1a14', '#ffd070']],
  S039: ['מערכת שובל הסירנה', 'tide', ['#3ab0c8', '#f0e4d0', '#2a7aa0', '#9affff']], S040: ['מערכת סליל הגחלים', 'cyclops', ['#2a2420', '#ff6a1a', '#a81a14', '#ff8a3a']],
  S041: ['מערכת אבן השבועה', 'olympian', ['#c8ccd8', '#3a6ad8', '#4a5a8a', '#9ad8ff']], S042: ['מערכת קוץ הבזיליסק', 'hunt', ['#4a8a3a', '#c8d86a', '#2a4a20', '#c8ff6a']],
  S043: ['מערכת הבזק הצוף', 'artemis', ['#f0a8b8', '#e8a030', '#f4d8c8', '#ffd890']], S044: ['מערכת זרם המעמקים', 'tide', ['#1a3a8a', '#e0b040', '#1a2a6a', '#9affe8']],
  S045: ['מערכת סריג השמיים', 'olympian', ['#e8eef8', '#3a6ad8', '#c8d8f0', '#cfe8ff']], S046: ['מערכת מגן האובסידיאן', 'tartarus', ['#1a1a24', '#8a3ab0', '#2a1a3a', '#c88aff']],
  S047: ['מערכת צלקת השמש', 'helios', ['#e8902a', '#ffd070', '#f0b060', '#ffc060']], S048: ['מערכת צעד הלחישה', 'artemis', ['#5a3a7a', '#e8b840', '#3a2a5a', '#d8b0ff']],
  S049: ['מערכת שורש הטיטאן', 'titans', ['#b8843a', '#4a8a3a', '#3a2a1a', '#a8ff6a']], S050: ['מערכת האש הלבנה', 'athena', ['#f4f4f0', '#ffd070', '#e0e0d8', '#fffbe0']],
  S051: ['מערכת סמל הגריפון', 'zeus', ['#e8e8f0', '#3a6ad8', '#e0b040', '#bfe8ff']], S052: ['מערכת קציר הכוכבים', 'olympian', ['#2a2a6a', '#e8b840', '#1a1a4a', '#fff1a8']],
  S053: ['מערכת דפנת האבדון', 'nemesis', ['#3a1a1a', '#a81a2a', '#2a1010', '#ff4a5a']], S054: ['מערכת ניב קצף הים', 'tide', ['#5ad8c8', '#e0b040', '#c8f4ec', '#c8fff4']],
  S055: ['מערכת גפן הברזל', 'titans', ['#3a5a3a', '#8a3ab0', '#2a3a20', '#b8ff7a']], S056: ['מערכת להבת הירח', 'artemis', ['#1a2a5a', '#8a5ac8', '#2a2a6a', '#a8c8ff']],
  S057: ['מערכת סערת הסדק', 'chaos', ['#5a2a8a', '#c08436', '#2a1a4a', '#d08aff']], S058: ['מערכת צל המלך', 'tartarus', ['#3a2050', '#e8b840', '#2a1034', '#c88aff']],
  S059: ['מערכת כור האלים', 'cyclops', ['#2a2420', '#ff8a2a', '#a81a14', '#ffa040']], S060: ['מערכת הכתר האליזי', 'olympian', ['#fff6e0', '#e8b840', '#f4ecd8', '#fffbe0']],
};

// ---- the level remap. The package's levels (15-200) are linear in the chapter: 15 + 10 (chapter - 1) for the chapter's first
// item, +5 / +10 for the later ones. The campaign's chapters 1-4 hold their wild at fixed levels (progress.js CHAPTER_LEVEL 1, 3, 6,
// 10) and chapters 5-20 follow the hero from level 14 (campaign/chapter.js FLOOR_LV): a bot playing 5-20 straight with the side
// errands goes 14 -> 15 by chapter 9 -> 16 by chapter 20; only the wild and every town quest take her to ~27 (pacing_sim), and the
// skills run on to 36. So a chapter's campaign level is the level a story-only player is sure to have there: chapters 1-4 = 1, 3,
// 6, 10 (+1 for the package's later items of the chapter); 5-12 = 14; 13-20 = 15. This is the item's required level and its
// "recommended" line, never its strength: the strength follows her (campgear.js: attuned to her level, x the item's place on the
// ladder), so a chapter's reward is never out of her reach (the package's "no story reward lockout").
// Roy 04.12 (campttk.js): chapters 5-20 now follow her from the chapter's own floor, floorFor(n) = 10 + one level every three chapters
// (15 at chapter 20; a story-only hero is about 10 after chapter 4, tests/pacing_sim.mjs), so 5-20 require that floor (was 14 / 15:
// a level-11 hero finishing chapter 5 could not hold its reward)
// Roy 05.12 (no levels in the campaign): an item's required level is the hidden power of its chapter (js/campttk.js POWER, copied
// here: this tool reads no game module), so "level >= lvl" is "she reached that chapter": the shops and the rewards open by chapter
const POWER = [1, 3, 5, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26];
const camLevel = (ch) => POWER[ch];

const FAM = { spear: 'spear2', greatsword: 'sword2', dual_blades: 'dualSword' };
const RAR = { chapter_relic: 'legendary', epic: 'epic', rare: 'rare' };
const STAT = { attack_damage_percent: 'atk', stagger_damage_percent: 'stagger', defense_percent: 'def', guard_damage_reduction_percent: 'guardDr',
  movement_speed_percent: 'move', dodge_recovery_speed_percent: 'dodgeRec', hp_regen_percent: 'regen', healing_received_percent: 'healIn',
  crit_chance_percentage_points: 'crit', crit_damage_bonus_percent: 'critDmg', heavy_attack_damage_percent: 'heavy', guard_counter_bonus_percent: 'counter',
  flank_damage_percent: 'flank', low_hp_damage_reduction_percent: 'lowDr', post_dodge_damage_percent: 'postDodge' };
const recs = D.weapons.map((w) => w.recommended_level), rMin = Math.min(...recs), rMax = Math.max(...recs);
const weapons = D.weapons.map((w) => {
  const k = w.art_id, A = WA[k]; if (!A) throw new Error('no binding for ' + k);
  return { id: w.id, art: k, ch: w.chapter, reward: !!w.chapter_reward, rec: w.recommended_level, lvl: camLevel(w.chapter, w.recommended_level), rank: +((w.recommended_level - rMin) / (rMax - rMin)).toFixed(4),
    cat: FAM[w.family], family: w.family, src: w.source.type, rarity: RAR[w.rarity], en: w.name, he: A[0], kit: A[1], pal: A[2], motifs: A[3],
    pas: { on: A[4], fx: A[5], cd: w.passive.suggested_proc_cooldown_seconds, k: w.passive.suggested_bonus_damage_multiplier_of_trigger_hit }, visual: w.visual, text: w.passive.trigger_and_effect };
});
const sets = D.sets.map((s) => {
  const k = s.art_id, A = SA[k]; if (!A) throw new Error('no binding for ' + k);
  // pre-150 sets are three pieces: the package's 4-piece (wings) bonus is not used in the campaign (her level never reaches 150)
  return { id: s.id, art: k, ch: s.chapter, rec: s.recommended_level, lvl: camLevel(s.chapter, s.recommended_level), src: s.source.type, en: s.name, he: A[0], kit: A[1], pal: A[2],
    bonus: s.bonuses.filter((b) => b.pieces <= 3).map((b) => [b.pieces, STAT[b.stat], b.value]), visual: s.visual };
});
const chapters = D.chapters.map((c) => ({ ch: c.chapter, reward: c.reward_weapon_id, extra: c.extra_weapon_ids, sets: c.optional_set_ids }));
for (const c of chapters) { // the package's own checks
  if (weapons.filter((w) => w.ch === c.ch && w.reward).length !== 1) throw new Error('chapter reward ' + c.ch);
  if (sets.filter((s) => s.ch === c.ch).length !== 3) throw new Error('sets ' + c.ch);
}
// ---- Roy 05.12 (side quests, CAMPAIGN ONLY: js/sidequests.js): the named rewards of the optional story quests, NEW records by this
// same pipeline (the 60 + 60 above stay as they are; these never enter a shop, a drop, a chest or a chapter's own pools: src 'side').
// Each is at the place on the ladder of the chapter its quest opens in (the chapter's own reward's recommended level, so the same
// rank) and one rarity under that reward (rare; a post-game side-grade epic), so the story's reward stays the stronger weapon.
//   weapons [id, art, chapter, family, en, he, kit, pal, motifs, trigger, effect, rarity]
//   capes   [id, chapter, en, he, perk, tilt, pal [cloth, lining, rim, accent], pattern, tiers (a Heroes' Trial cape: graded by the tier)]
//   pieces  [id, chapter, slot, en, he, kit, pal, perk]
const SIDE_W = [
  ['CAM_W061', 'W061', 7, 'spear', 'Talos Nail Pike', 'רומח המסמר של טאלוס', 'cyclops', ['#9a6a34', '#d8a040', '#4a3424', '#ffb860'], ['chain', 'column'], 'heavy', 'slow', 'rare'],
  ['CAM_W062', 'W062', 14, 'greatsword', "Philon's Second Sword", 'החרב השנייה של פילון', 'argive', ['#b8b4a8', '#8a5a24', '#5a3a1a', '#ffe0a0'], ['ribbon'], 'hurt', 'strike', 'rare'],
  ['CAM_W063', 'W063', 19, 'spear', 'Spartoi Fang', 'ניב הספרטוי', 'sparta', ['#d8d0b8', '#c82a24', '#4a2a1a', '#ff6a4a'], ['thorn', 'head'], 'low', 'slow', 'rare'],
  ['CAM_W064', 'W064', 20, 'dual_blades', 'First Knives', 'הסכינים הראשונים', 'nemesis', ['#8a8c94', '#3a3430', '#2a2420', '#d8d8e0'], ['meander'], 'alt', 'strike', 'rare'],
  ['CAM_W065', 'W065', 20, 'spear', 'Fennel Torch-Spear', 'חנית לפיד השומר', 'hunt', ['#6a8a3a', '#ff8a2a', '#3a4a20', '#ffb040'], ['leaf', 'flame'], 'nth', 'burn', 'epic'],
];
const SIDE_C = [
  ['CAM_C001', 1, "Roye's Net-Mender Cloak", 'גלימת מתקן הרשתות של Roye', 'hpRegen', { defense: 1.3, crit: .8 }, ['#3a6a8a', '#24465a', '#6e5236', '#c8a060'], 'net', false],
  ['CAM_C002', 3, "Theban Captain's Cloak", 'גלימת הקברניט מתבאי', 'hp', { defense: 1.45, crit: .8 }, ['#8a2020', '#4a1010', '#c8a040', '#e8c860'], 'stripe', false],
  ['CAM_C003', 5, 'Mantle of the North Wind', 'מעטה רוח הצפון', 'speed', { defense: 1.3, atkSpeed: .9 }, ['#b8c8d8', '#6a7a90', '#e8eef4', '#4a6ab0'], 'wave', false],
  ['CAM_C004', 8, 'Gorgon-Scale Mantle', 'מעטה קשקשי הגורגונה', 'crit', { defense: 1.35, atkSpeed: .9 }, ['#3a6a4a', '#1e3a28', '#a8b890', '#d8e8a0'], 'scale', false],
  ['CAM_C005', 14, "Pyrrha's Veil", 'הצעיף של פירה', 'hpRegen', { defense: 1.4, crit: .85 }, ['#c8a878', '#7a6448', '#8a7a68', '#f0e0b8'], 'stones', false],
  ['CAM_C006', 20, 'Rain of Deucalion', 'הגשם של דאוקליון', 'hp', { defense: 1.5, power: 1.05 }, ['#2a3a6a', '#141e3a', '#8ab0d8', '#bfe0ff'], 'rain', false],
  ['CAM_C007', 20, "Mantle of the Unfinished Birds", 'מעטה הציפורים שלא נגמרו', 'crit', { defense: 1.4, crit: .9 }, ['#c89a3a', '#6a4a1a', '#3a2a1a', '#ffe08a'], 'feathers', true],
  ['CAM_C008', 20, 'Cloak of the Reversed Thread', 'גלימת החוט ההפוך', 'hp', { defense: 1.5, crit: .8 }, ['#7a1a24', '#3a0c12', '#d8c8b0', '#ff5a6a'], 'thread', true],
  ['CAM_C009', 20, 'Mantle of the Unturned Head', 'מעטה המבט שלא הסתובב', 'hpRegen', { defense: 1.4, crit: .85 }, ['#4a3a7a', '#241a44', '#c8b8e8', '#d8c0ff'], 'lyre', true],
  ['CAM_C010', 20, 'Cloak of the Heel', 'גלימת העקב', 'power', { defense: 1.45, power: 1.1, crit: .8 }, ['#2a6a7a', '#123a44', '#d8a040', '#9ae8ff'], 'wave', true],
];
const SIDE_P = [
  ['CAM_P001', 16, 'helmet', "Courier's Petasos", 'הפטאסוס של השליח', 'artemis', ['#a8844a', '#e8e8f0', '#6a4a2a', '#9ad8ff'], 'speed'],
];
const sideRec = (ch) => D.weapons.find((w) => w.chapter === ch && w.chapter_reward).recommended_level; // (the chapter's own reward: the same rank)
const sideW = SIDE_W.map(([id, art, ch, fam, en, he, kit, pal, motifs, on, fx, rarity]) => {
  const rec = sideRec(ch);
  return { id, art, ch, reward: false, rec, lvl: camLevel(ch), rank: +((rec - rMin) / (rMax - rMin)).toFixed(4), cat: FAM[fam], family: fam, src: 'side', rarity, en, he, kit, pal, motifs,
    pas: { on, fx, cd: 10, k: .15 } };
});
const setRank = (ch) => { const s = D.sets.find((x) => x.chapter === ch && x.source.type === 'shop'); return +Math.min(1, (s.recommended_level - 20) / 180).toFixed(4); };
const sideC = SIDE_C.map(([id, ch, en, he, perk, tilt, pal, pattern, tiers]) => ({ id, ch, lvl: camLevel(ch), rank: setRank(ch), src: 'side', en, he, perk, tilt, pal, pattern, tiers }));
const sideP = SIDE_P.map(([id, ch, slot, en, he, kit, pal, perk]) => ({ id, ch, lvl: camLevel(ch), rank: setRank(ch), src: 'side', slot, en, he, kit, pal, perk }));
const j = (x) => JSON.stringify(x);
const out = `// GENERATED by tools/campgear_data.mjs from SerpentsOath_Campaign_Equipment.json (Roy 03.12, campgear). Do not edit by hand.
// CAMPAIGN ONLY: pure data, never imported by online code. Ids are the package's (CAM_Wxxx / CAM_Sxxx), stable in saves.
//   W: weapons { id, art, ch (chapter), reward (the chapter's one guaranteed weapon), rec (the package's level), lvl (campaign level:
//      required level), rank (0-1 place on the package's ladder), cat (catalog category: spear2 / sword2 / dualSword), src, rarity,
//      en, he, kit (gearkit.js set kit the model is cut from), pal [main, accent, cloth, glow], motifs, pas {on, fx, cd, k} }
//   S: sets { id, art, ch, rec, lvl, src, en, he, kit (gear_armor.js kit), pal, bonus [[pieces, stat, value]] }
//   CH: chapters { ch, reward, extra, sets }
export const W = ${'[\n' + weapons.map((w) => '  ' + j(w)).join(',\n') + ',\n]'};
export const S = ${'[\n' + sets.map((s) => '  ' + j(s)).join(',\n') + ',\n]'};
export const CH = ${j(chapters)};
// Roy 05.12 (side quests, js/sidequests.js): the side quests' named rewards (src 'side': never in a shop, a drop or a chapter's pools)
//   X.W weapons (the W fields), X.C capes { id, ch, lvl, rank, en, he, perk, tilt, pal [cloth, lining, rim, accent], pattern, tiers },
//   X.P single pieces { id, ch, lvl, rank, slot, en, he, kit, pal, perk }
export const X = {
  W: ${'[\n' + sideW.map((w) => '    ' + j(w)).join(',\n') + ',\n  ]'},
  C: ${'[\n' + sideC.map((w) => '    ' + j(w)).join(',\n') + ',\n  ]'},
  P: ${'[\n' + sideP.map((w) => '    ' + j(w)).join(',\n') + ',\n  ]'},
};
`;
writeFileSync(new URL('../js/campgear/data.js', import.meta.url), out);
console.log('wrote js/campgear/data.js:', weapons.length, 'weapons,', sets.length, 'sets;', sideW.length + sideC.length + sideP.length, 'side-quest records');
