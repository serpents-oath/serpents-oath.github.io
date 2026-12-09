// Weapon stats as PLAIN NUMBERS (Roy 09.11: "for ALL the weapons give them STATS that are comfortable to read, NOT percentages. Only
// plain ordinary numbers that rise the higher the weapon's level is"; "pay attention to the BOW: its power is low, because attacking
// with it without arrows should be really weak, but with arrows it is a combined power and comes out high, like the other jobs").
// Pure data and arithmetic (no imports): node reads it (tests/weapon_stats.mjs), the catalog (itemInfo) and the cards (ui.js) use it.
//
// THE REAL MECHANICS ARE UNTOUCHED. catalog.js itemStats still gives the fractions combat uses (attack speed a fraction added to the
// rate, crit a fraction of chance); only what the cards SHOW is mapped here, one function per stat:
//   Attack   the blow's damage, rounded to a whole number (it was already one: 242). It rises with the item's level (progress.js
//            weaponDmgRef) and with rarity (RARITY_MULT.power).
//   Speed    round(1000 x the attack-speed fraction x ratingK(level)): 84 for a level-1 sword. The fraction itself rises a little
//            with level and with rarity (x1.15 epic, x1.45 legendary); ratingK is the level factor that makes the number climb.
//   Crit     round(1000 x the crit fraction x ratingK(level)): 57 for a level-1 sword. Same shape.
//   Range    metres, a plain number already.
// ratingK(level) = 1 + .05 (level - 1): a step of .05 a level is enough that even the weakest weapon (an axe: speed fraction .04,
// 40 points at level 1, +2 a level) gains at least one whole point every level, so the shown number rises with EVERY level and every
// rarity, never only at a table's rows. docs/weapons/02_STATS_AUDIT.md holds the table at levels 1/10/30/60/100/200/300.
export const RATING_STEP = .05;
export const ratingK = (lvl) => 1 + RATING_STEP * (Math.max(1, +lvl || 1) - 1);
// Roy 10.12 (CAMPAIGN ONLY): "what good is 400 in SPEED? start from low numbers". The campaign shows the Speed and Crit ratings at a
// tenth (setRatingScale, campweapons.js); only the number on the card changes, never the fraction combat uses. Online stays 1.
let RATING_SCALE = 1;
export const setRatingScale = (k) => { RATING_SCALE = k > 0 ? k : 1; };
const rate = (frac, lvl) => (frac == null || !Number.isFinite(+frac) ? null : Math.max(0, Math.round(1000 * RATING_SCALE * Math.max(0, +frac) * ratingK(lvl))));
export const speedRating = rate;
export const critRating = rate;
export const attackNum = (power) => (power == null || !Number.isFinite(+power) ? null : Math.round(+power));

// THE BOW (Roy: low alone, high with arrows). With no arrows the bow is a club (jobarms.js: style 'bowmelee', reach 2.2). Before this
// change that blow was the bow's WHOLE damage in a sword's cadence, i.e. as strong as a sword: nothing weak about it. It is now
// BOW_OWN of that blow (a bow alone: 15% of the combined Attack). With arrows on, the bow's blow is the same number as before, so the
// archer's total with arrows is exactly what it was and equals the other jobs' (a bow's cadence makes its blow about 1.16 x a sword's,
// a greatbow's about 1.9 x: the same damage a second). The arrows carry the other 85%: an arrow's card shows that difference.
export const BOW_OWN = .15;
const r1 = (v) => Math.round(v * 10) / 10;
// ratio = styleRate(bow) / styleRate(blade) at the bow's own speed (catalog.js passes it: this file imports nothing)
export const bowAloneDmg = (dmg, ratio = 1) => r1(dmg * ratio * BOW_OWN);
export const bowAloneRating = (dmg, ratio = 1) => Math.max(1, Math.round(bowAloneDmg(dmg, ratio)));

const L3 = (he, en, es) => ({ he, en, es });
export const WS = {
  attack: L3('התקפה', 'Attack', 'Ataque'),
  attackAlone: L3('התקפה (הקשת לבד)', 'Attack (bow alone)', 'Ataque (solo el arco)'),
  attackWith: L3('עם חצים: התקפה משולבת', 'With arrows: combined Attack', 'Con flechas: Ataque combinado'),
  arrowAttack: L3('התקפה (מתווספת לקשת)', 'Attack (adds to the bow)', 'Ataque (se suma al arco)'),
  speed: L3('מהירות', 'Speed', 'Velocidad'),
  crit: L3('דירוג קריטי', 'Crit rating', 'Índice crítico'),
  range: L3('טווח', 'Range', 'Alcance'),
  legend: L3('מספרים רגילים, לא אחוזים: גבוה יותר תמיד טוב יותר. דירוג קריטי: גבוה יותר טוב יותר.',
    'Plain numbers, not percentages: higher is always better. Crit rating: higher is better.',
    'Números normales, no porcentajes: más alto siempre es mejor. Índice crítico: más alto es mejor.'),
  need: L3('נדרשים חצים לעוצמה מלאה: בלי חצים רק הקשת עצמה מכה (מכה חלשה מקרוב, בלי כישורי קשת).',
    'Arrows required for full power: without arrows only the bow itself strikes (a weak close blow, no bow skills).',
    'Se necesitan flechas para toda la fuerza: sin flechas solo golpea el arco (un golpe cercano débil, sin habilidades de arco).'),
  usingWorn: L3('חצים עכשיו: {n}', 'Arrows worn: {n}', 'Flechas puestas: {n}'),
  usingBest: L3('החצים הטובים בתיק: {n}', 'Best arrows in the satchel: {n}', 'Mejores flechas en la bolsa: {n}'),
  usingNone: L3('אין חצים בתיק: חצי ארד פשוטים מספיקים', 'No arrows in the satchel: plain bronze arrows will do', 'Sin flechas en la bolsa: bastan flechas de bronce'),
  arrowNote: L3('החצים נושאים את רוב העוצמה של הקשת: בלעדיהם הקשת חלשה מאוד.', "Arrows carry most of the bow's power: without them the bow is very weak.",
    'Las flechas llevan casi toda la fuerza del arco: sin ellas el arco es muy débil.'),
};
