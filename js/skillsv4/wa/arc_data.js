// ARCHER, the 32 skills of Roy's "Warrior & Archer Skill Redesign" (25.11), ONLINE ONLY: the ONE table with every number.
// The row format and the meaning of "TBD": ./war_data.js. Behaviour: ../skills/wa_arc.js. An entry tagged 'arrow' needs arrows in
// the quiver (jobs.js skillLock 'arrows'); the bow strike (Bow Rebuff), the moves, the buffs and the two arrowless shots do not.
// RANGE: the bow's own reach (weapons: W.reach), with Farshot Mastery on it, is "the effective arrow range" (prims.js arrowRange):
// every e.range below is a share of the base reach 18 m and is scaled by it when the skill is cast.
import { CRIT } from './war_data.js';
const N = (he, en, es) => ({ he, en, es });
export const BASE_RANGE = 18; // (the bows' reach the ranges below were written for)

export const ARC = [
  // ------------------------------------------------------------------------------------------------ job 1 (10-39)
  { spec: 'ARC-01-01', id: 'SKL-215', lvl: 10, tier: 1, cat: 'STRIKE', types: ['active'], power: 'intro', name: N('דיוק חודר', 'Piercing Precision', 'Precisión perforante'),
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'physical', tags: ['physical', 'arrow', 'single'], cost: 12,
      hits: [{ at: .32, beu: 1, crit: true }], budget: 1 * CRIT, // TBD 1.0 BEU, with the guaranteed critical 1.75 (job 1's top); no piercing, no area
      desc: N('חץ חזק אחד במפלצת אחת. תמיד פגיעה קריטית.', 'One powerful arrow at one monster. Always a critical hit.', 'Una flecha potente a un monstruo. Siempre es crítico.') } },
  { spec: 'ARC-01-02', id: 'SKL-216', lvl: 10, tier: 1, cat: 'STRIKE', types: ['active'], power: 'intro', name: N('חץ שובר שורות', 'Linebreaker Arrow', 'Flecha rompefilas'),
    e: { tgt: 'line', range: 18, width: 1, cap: 3, los: true, anim: 'bowshot', dur: .55, el: 'physical', tags: ['physical', 'arrow', 'pierce'], cost: 13,
      hits: [{ at: .3, beu: 1.3 }], budget: 1.3, // TBD a lane 1 m wide; the nearest three along it, in order
      desc: N('חץ אחד שחודר דרך עד 3 מפלצות שעומדות בשורה.', 'One arrow that pierces up to 3 monsters standing in a line.', 'Una flecha que atraviesa hasta 3 monstruos alineados.') } },
  { spec: 'ARC-01-03', id: 'SKL-045', lvl: 13, tier: 1, cat: 'BUFF', types: ['buff'], power: 'basic', name: N('מיקוד הצייד', "Hunter's Focus", 'Enfoque del cazador'),
    e: { tgt: 'self', anim: 'gaze', dur: .5, el: 'light', tags: ['buff'], cost: 20, cd: 40, // TBD cd 40 written (reads 32 s): up 20 of 32
      buff: { crit: .15, dur: 20, group: 'focus', rank: 1 }, // TBD +15% critical chance for 20 s (Hunter's Eye's share), under the stat's cap; a guaranteed critical is not changed by it
      desc: N('חיזוק: 15% יותר סיכוי לפגיעה קריטית למשך 20 שניות.', 'A buff: 15% more critical hit chance for 20 s.', 'Mejora: 15 % más de probabilidad de crítico durante 20 s.') } },
  { spec: 'ARC-01-04', id: 'SKL-217', lvl: 17, tier: 1, cat: 'STRIKE', types: ['active'], power: 'intermediate', name: N('חץ ניתז', 'Ricochet Arrow', 'Flecha de rebote'),
    x: { total: 4, bounce: 6, nextBeu: .9, hop: .12 }, // 4 monsters in all, the first included: Roy's. TBD each bounce reaches 6 m, never the same monster twice, .9 BEU on the bounced ones
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'physical', tags: ['physical', 'arrow', 'ricochet'], cost: 16,
      hits: [{ at: .3, beu: 1.3 }], budget: 1.3,
      desc: N('חץ אחד שניתז בין מפלצות ופוגע בעד 4 מפלצות בסך הכול.', 'One arrow that bounces between monsters and hits up to 4 in all.', 'Una flecha que rebota entre monstruos y golpea hasta a 4 en total.') } },
  { spec: 'ARC-01-05', id: 'SKL-218', lvl: 23, tier: 1, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'advanced', name: N('אומנות הטווח הרחוק', 'Farshot Mastery', 'Maestría del tiro lejano'),
    x: { perLevel: .05, cap: 1 }, // every level gained AFTER it is learnt: +5% of the original arrow range, added (never compounded), +100% at most. Learnt at 23: +5% at 24, +100% at 43. Nothing at the moment of learning
    e: { tgt: 'self', anim: 'gaze', dur: .1, el: 'wind', tags: ['passive'], cost: 0,
      desc: N('פסיבי: מרגע הלימוד, כל רמה חדשה מוסיפה 5% מטווח החץ המקורי, עד +100%.', 'Passive: from the moment it is learnt, every new level adds 5% of the original arrow range, up to +100%.', 'Pasiva: desde que se aprende, cada nivel nuevo añade un 5 % del alcance original, hasta +100 %.') } },
  { spec: 'ARC-01-06', id: 'SKL-219', lvl: 27, tier: 1, cat: 'CONTROL', types: ['active', 'knockback'], power: 'advanced_plus', name: N('הדיפת הקשת', 'Bow Rebuff', 'Rechazo del arco'),
    x: { push: 4 }, // TBD 4 m back. A boss is never moved; the blow's damage still lands on it (the reading taken: only the knockback "does not work on bosses")
    e: { tgt: 'melee', range: 2.4, arc: 1.3, cap: 1, los: true, anim: 'sweep', dur: .5, el: 'physical', tags: ['physical', 'single', 'melee'], cost: 18,
      hits: [{ at: .2, beu: 1.2 }], budget: 1.2,
      desc: N('מכה במפלצת אחת בקשת עצמה, בלי חץ, שהודפת אותה לאחור. בוסים לא נהדפים.', 'A blow on one monster with the bow itself, no arrow, that knocks it back. Bosses are not knocked back.', 'Un golpe a un monstruo con el propio arco, sin flecha, que lo empuja atrás. Los jefes no son empujados.') } },
  { spec: 'ARC-01-07', id: 'SKL-220', lvl: 33, tier: 1, cat: 'STRIKE', types: ['active'], power: 'expert', name: N('שלוש מתיחות', 'Triple Draw', 'Triple tensado'),
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'bowshot', dur: .7, el: 'physical', tags: ['physical', 'arrow', 'single'], cost: 22,
      hits: [{ at: .26, beu: .62, n: 3, every: .09 }], budget: 1.86, // three arrows, three hits: Roy's. TBD .62 BEU each
      desc: N('3 חצים נורים מהקשת בדיוק לאותה נקודה. שלוש פגיעות.', '3 arrows fired from the bow at exactly the same point. Three hits.', '3 flechas disparadas exactamente al mismo punto. Tres impactos.') } },
  { spec: 'ARC-01-08', id: 'SKL-221', lvl: 38, tier: 1, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'signature', name: N('שלל הזהב', 'Golden Quarry', 'Presa dorada'),
    x: { coins: .1 }, // +10% on drachmas picked up from the ground (a monster's drop), once, as they are collected: never a shop sale, a quest's pay or a thrown purse
    e: { tgt: 'self', anim: 'gaze', dur: .1, el: 'light', tags: ['passive'], cost: 0,
      desc: N('פסיבי: 10% יותר מטבעות ממטבעות שמפלצות מפילות.', 'Passive: 10% more money from the coins monsters drop.', 'Pasiva: 10 % más de dinero de las monedas que sueltan los monstruos.') } },
  // ------------------------------------------------------------------------------------------------ job 2 (40-79)
  { spec: 'ARC-02-01', id: 'SKL-222', lvl: 40, tier: 2, cat: 'STRIKE', types: ['active'], power: 'intro', name: N('מטח הקלשון', 'Trident Volley', 'Salva del tridente'),
    x: { fan: Math.PI / 4, width: 1 }, // exactly 3 arrows, ahead and 45 degrees to each side: Roy's. Each stops in the first monster in its lane (no piercing)
    e: { tgt: 'self', range: 18, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'physical', tags: ['physical', 'arrow'], cost: 24,
      hits: [{ at: .28, beu: 1.7 }], budget: 1.7,
      desc: N('בדיוק 3 חצים: ישר, 45° שמאלה ו-45° ימינה. כל חץ במסלול משלו.', 'Exactly 3 arrows: straight, 45° left and 45° right. Each flies its own lane.', 'Exactamente 3 flechas: recta, 45° a la izquierda y 45° a la derecha. Cada una por su carril.') } },
  { spec: 'ARC-02-02', id: 'SKL-052', lvl: 46, tier: 2, cat: 'STRIKE', types: ['active'], power: 'basic', name: N('ריקושט משושה', 'Sixfold Ricochet', 'Rebote séxtuple'),
    x: { total: 6, bounce: 7, nextBeu: 1.1, hop: .11 }, // 6 monsters in all: Roy's. TBD bounces of 7 m, no repeats
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'wind', tags: ['physical', 'arrow', 'ricochet'], cost: 26,
      hits: [{ at: .3, beu: 1.7 }], budget: 1.7,
      desc: N('חץ ניתז משודרג שפוגע בעד 6 מפלצות בסך הכול.', 'An upgraded bouncing arrow that hits up to 6 monsters in all.', 'Una flecha de rebote mejorada que golpea hasta a 6 monstruos en total.') } },
  { spec: 'ARC-02-03', id: 'SKL-048', lvl: 50, tier: 2, cat: 'MOBILITY', types: ['mobility'], power: 'intermediate', name: N('צעד הרוח', 'Windstep', 'Paso del viento'),
    e: { tgt: 'dash', move: 6, width: 1.2, cap: 0, anim: 'dash', dur: .45, el: 'wind', tags: ['movement', 'mobility'], iframes: .2, cost: 18, cd: 4, hits: [], // TBD a quick 6 m step toward the aim (the direction she moves or faces); 4 s (decisions.js MOBILITY_CD). No damage
      desc: N('צעד התחמקות מהיר של 6 מטרים לכיוון התנועה. תנועה בלבד, בלי נזק.', 'A quick 6 m evasive step in the direction you move. Movement only, no damage.', 'Un rápido paso evasivo de 6 m en la dirección en que te mueves. Solo movimiento, sin daño.') } },
  { spec: 'ARC-02-04', id: 'SKL-223', lvl: 50, tier: 2, cat: 'DEBUFF', types: ['active', 'mobility', 'debuff'], power: 'intermediate', name: N('ירי ההיפוך', 'Reversal Shot', 'Disparo inverso'),
    x: { back: 4, backT: .3, dur: 3, elite: .5 }, // TBD she jumps 4 m back; the struck monster walks the OPPOSITE way to the one it means to for 3 s (an elite 1.5 s, a boss not at all: its script is never bent)
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'wind', tags: ['physical', 'arrow', 'single', 'movement'], cost: 26,
      hits: [{ at: .26, beu: 1.8 }], budget: 1.8,
      desc: N('קפיצה לאחור תוך ירי חץ. המפלצת שנפגעה נעה בכיוון ההפוך מזה שרצתה למשך 3 שניות.', 'A jump backward while firing an arrow. The monster hit moves the opposite way to the one it intends for 3 s.', 'Un salto atrás mientras disparas. El monstruo alcanzado se mueve en sentido contrario al que pretende durante 3 s.') } },
  { spec: 'ARC-02-05', cdFixed: 8, id: 'SKL-224', lvl: 55, tier: 2, cat: 'CONTROL', types: ['active', 'ground'], power: 'advanced', name: N('חץ נפילת הכפור', 'Frostfall Arrow', 'Flecha de escarcha'),
    x: { r: 3.5, dur: 6, slide: .9, grip: .45, fall: .7 }, // TBD a 3.5 m sheet of ice for 6 s; a monster on it keeps 90% of its last motion a second and only 45% of its own steps bite (it slips, never frozen in place); a boss does not slip
    e: { tgt: 'point', range: 14, radius: 3.5, cap: 8, los: false, anim: 'bowshot', dur: .7, el: 'ice', tags: ['arrow', 'aoe', 'control'], cost: 34, cd: 8,
      hits: [{ at: .95, beu: 1.2 }], budget: 1.2, // TBD the landing: 1.2 BEU on at most 8; 8 s, read exactly (cdFixed: one sheet at a time, never the whole field iced)
      desc: N('חץ נורה למעלה, נוחת ויוצר שכבת קרח על הקרקע ל-6 שניות. מפלצות מחליקות עליה.', 'An arrow shot upward lands and lays a sheet of ice on the ground for 6 s. Monsters slip on it.', 'Una flecha disparada al cielo cae y crea una capa de hielo durante 6 s. Los monstruos resbalan en ella.') } },
  { spec: 'ARC-02-06', id: 'SKL-051', lvl: 60, tier: 2, cat: 'AOE', types: ['active'], power: 'advanced_plus', name: N('גשם הצייד', "Hunter's Rain", 'Lluvia del cazador'),
    x: { arrows: 8, r: 8, first: .55, every: .08 }, // 8 arrows that must hit when a monster is there: Roy's. TBD within 8 m of her; the targets are dealt in a shuffled round (fewer than 8 monsters: some are hit again); no monster: the arrows fall on empty ground, no damage
    e: { tgt: 'around', radius: 8, cap: 8, los: false, anim: 'bowshot', dur: 1, el: 'physical', tags: ['physical', 'arrow', 'aoe'], cost: 38,
      hits: [{ at: .55, beu: .5, n: 8, every: .08 }], budget: 4,
      desc: N('8 חצים נורים למעלה ונוחתים סביב הדמות. אם יש מפלצות בטווח, כל חץ פוגע במפלצת.', '8 arrows are fired upward and land around you. If monsters are in range, every arrow hits one.', '8 flechas se disparan al cielo y caen a tu alrededor. Si hay monstruos, cada flecha golpea a uno.') } },
  { spec: 'ARC-02-07', id: 'SKL-225', lvl: 70, tier: 2, cat: 'BUFF', types: ['buff', 'dot'], power: 'expert', name: N('אשפת הגחלים', 'Ember Quiver', 'Carcaj de ascuas'),
    x: { dur: 30, ticks: 4, every: .5, beu: .12, max: 5 }, // 4 ticks, 5 stacks: Roy's. TBD 30 s; a tick every .5 s, .12 BEU a stack; every direct hit of hers (a shot or a skill's blow, never a burn tick) adds a stack up to 5 and restarts the four ticks
    e: { tgt: 'self', anim: 'rise', dur: .55, el: 'fire', tags: ['buff', 'fire'], cost: 36, cd: 60, hits: [], // TBD cd 60 written (reads 48 s)
      desc: N('חיזוק ל-30 שניות: החצים בוערים. כל פגיעה מוסיפה בעירה של 4 פעימות נזק, שמצטברת עד 5 פעמים.', 'A 30 s buff: your arrows burn. Every hit adds a burn of 4 damage ticks, stacking up to 5 times.', 'Mejora de 30 s: tus flechas arden. Cada impacto añade una quemadura de 4 pulsos, acumulable hasta 5 veces.') } },
  { spec: 'ARC-02-08', id: 'SKL-226', lvl: 79, tier: 2, cat: 'ULTIMATE', types: ['ultimate'], power: 'ultimate', name: N('נשר הסערה', 'Eagle of the Tempest', 'Águila de la tempestad'),
    e: { tgt: 'point', range: 12, radius: 5, cap: 10, los: false, tele: true, anim: 'bowshot', dur: 2.2, el: 'wind', tags: ['arrow', 'aoe', 'ultimate'], ult: true, cost: 0, cd: 90,
      hits: [{ at: .9, beu: .55, n: 6, every: .2 }], budget: 3.3, // 10 monsters, 6 ticks: Roy's. TBD a 5 m circle, ticks .2 s apart, 90 s
      desc: N('אולטימייט: חץ ננעץ בקרקע ונשר צולל מהשמיים. פוגע בעד 10 מפלצות, 6 פעימות נזק.', 'Ultimate: an arrow is planted in the ground and an eagle dives from the sky. Hits up to 10 monsters, 6 damage ticks.', 'Definitiva: una flecha se clava y un águila cae del cielo. Golpea hasta a 10 monstruos, 6 pulsos.') } },
  // ------------------------------------------------------------------------------------------------ job 3 (80-149)
  { spec: 'ARC-03-01', id: 'SKL-227', lvl: 80, tier: 3, cat: 'SUMMON', types: ['summon', 'utility'], power: 'intro', name: N('המלקטים הקטנים', 'The Little Gatherers', 'Los pequeños recolectores'),
    x: { n: 2, dur: 60, speed: 9, look: .4, reach: .8 }, // 2 dwarves: Roy's. TBD 60 s; they do not follow her to another map; each looks for a drop every .4 s, reserves it (never two on one) and carries it to her, where the game's own pick-up takes it (ownership, room in the satchel, coins: its rules)
    e: { tgt: 'self', anim: 'summon', dur: .8, el: 'earth', tags: ['summon'], cost: 30, hits: [] }, cdFixed: 90, // TBD 90 s
    desc: N('2 גמדים קטנים אוספים שלל מהקרקע עבור הדמות למשך דקה, ברדיוס של טווח החץ.', '2 small dwarves collect ground loot for you for a minute, within your arrow range.', '2 pequeños enanos recogen botín del suelo para ti durante un minuto, dentro de tu alcance de flecha.') },
  { spec: 'ARC-03-02', id: 'SKL-061', lvl: 85, tier: 3, cat: 'STRIKE', types: ['active'], power: 'basic', name: N('מטח העשרה', 'Deca Volley', 'Salva décuple'),
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'flurry', dur: 1.15, el: 'physical', tags: ['physical', 'arrow', 'single', 'rapid'], cost: 30,
      hits: [{ at: .2, beu: .2, n: 10, every: .075, crit: true }], budget: 2 * CRIT, // 10 arrows, all critical: Roy's. TBD .2 BEU each. An arrow whose target died or left the line of sight is lost (the targeting's own rule)
      desc: N('10 חצים במפלצת אחת. כולם קריטיים תמיד.', '10 arrows at one monster. All are always critical.', '10 flechas a un monstruo. Todas son siempre críticas.') } },
  { spec: 'ARC-03-03', id: 'SKL-228', lvl: 90, tier: 3, cat: 'BUFF', types: ['buff', 'party'], power: 'intermediate', name: N('ברכת פורץ הדרך', "Trailblazer's Boon", 'Don del explorador'),
    x: { exp: .05, dur: 300, r: 14 }, // +5% EXP for 300 s, cooldown 1800 s: Roy's. One EXP blessing at a time, the stronger stays (prims.js expBoon: never 5% + 10%). TBD the party within 14 m when it is cast
    e: { tgt: 'self', anim: 'rise', dur: .7, el: 'light', tags: ['buff', 'party'], cost: 34, hits: [] }, cdFixed: 1800,
    desc: N('חיזוק לפארטי: 5% יותר EXP למשך 5 דקות.', 'A party buff: 5% more EXP for 5 minutes.', 'Mejora de grupo: 5 % más de EXP durante 5 minutos.') },
  { spec: 'ARC-03-04', id: 'SKL-229', lvl: 90, tier: 3, cat: 'DEBUFF', types: ['debuff'], power: 'advanced', name: N('צעיף ההטעיה', 'Veil of Misdirection', 'Velo del desvío'),
    x: { dur: 5, off: 3.2, turn: 1.1 }, // 5 s, bosses too, cooldown 60 s: Roy's. TBD while veiled the monster aims at a point 3.2 m off its target, the point drifting round it (entities.js blind hook): it walks and strikes there; no stun, no silence, its script untouched
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'bowshot', dur: .55, el: 'shadow', tags: ['arrow', 'single', 'debuff'], cost: 30, hits: [{ at: .28, beu: 0 }] }, cdFixed: 60,
    desc: N('חץ החלשה: המפלצת, גם בוס, לא רואה לאן היא תוקפת למשך 5 שניות.', 'A debuff arrow: the monster, even a boss, cannot see where it attacks for 5 s.', 'Una flecha debilitante: el monstruo, incluso un jefe, no ve dónde ataca durante 5 s.') },
  { spec: 'ARC-03-05', id: 'SKL-230', lvl: 100, tier: 3, cat: 'SUMMON', types: ['summon'], power: 'advanced_plus', name: N('אטוס המלווה', 'Aetos Companion', 'Aetos el compañero'),
    x: { dur: 120, every: 1.6, beu: .9, speed: 16, hover: 3.2 }, // 120 s / 300 s, within her effective arrow range: Roy's. TBD a dive every 1.6 s, .9 BEU; it strikes the monster she struck last, else the nearest to her
    e: { tgt: 'self', anim: 'summon', dur: .8, el: 'wind', tags: ['summon'], cost: 40, hits: [{ at: .5, beu: 0 }] }, cdFixed: 300,
    desc: N('נשר מלווה את הדמות באוויר למשך 2 דקות ותוקף מפלצות בטווח החץ.', 'An eagle flies with you for 2 minutes and attacks monsters within your arrow range.', 'Un águila te acompaña durante 2 minutos y ataca a los monstruos dentro de tu alcance de flecha.') },
  { spec: 'ARC-03-06', id: 'SKL-231', lvl: 120, tier: 3, cat: 'BUFF', types: ['buff', 'companion'], power: 'expert', name: N('אטוס המלקט', 'Aetos the Gatherer', 'Aetos el recolector'),
    x: { near: 2.5, within: 1.5 }, // TBD it holds for the eagle now flying, until that eagle leaves (no eagle: refused, nothing spent); a drop that appears within 2.5 m and 1.5 s of a monster the eagle killed is the eagle's to fetch
    e: { tgt: 'self', anim: 'gaze', dur: .5, el: 'wind', tags: ['buff'], cost: 30, cd: 20, hits: [],
      desc: N('חיזוק לנשר המלווה: הוא גם אוסף את השלל של מפלצות שהוא עצמו הרג.', 'A buff for your eagle companion: it also collects the loot of the monsters it kills itself.', 'Mejora para tu águila: también recoge el botín de los monstruos que ella misma mata.') } },
  { spec: 'ARC-03-07', id: 'SKL-232', lvl: 140, tier: 3, cat: 'AOE', types: ['active', 'knockback'], power: 'signature', name: N('עשרים רוחות', 'Twenty Winds', 'Veinte vientos'),
    x: { arrows: 20, per: 3, width: .9, push: 1.2 }, // 20 arrows 18 degrees apart, each through 3 monsters at most, a light knockback: Roy's. TBD lanes .9 m wide, 1.2 m push; a monster wide enough to stand in two lanes takes both arrows
    e: { tgt: 'self', range: 18, cap: 60, los: true, anim: 'whirl', dur: .8, el: 'wind', tags: ['physical', 'arrow', 'aoe'], cost: 44,
      hits: [{ at: .3, beu: 1.7 }], budget: 1.7,
      desc: N('20 חצים לכל הכיוונים. כל חץ טס ישר, חודר עד 3 מפלצות והודף אותן מעט.', '20 arrows in all directions. Each flies straight, pierces up to 3 monsters and knocks them back a little.', '20 flechas en todas direcciones. Cada una vuela recta, atraviesa hasta 3 monstruos y los empuja un poco.') } },
  { spec: 'ARC-03-08', id: 'SKL-233', lvl: 148, tier: 3, cat: 'ULTIMATE', types: ['ultimate'], power: 'ultimate', name: N('שילוש היסודות', 'Triad of the Elements', 'Tríada de los elementos'),
    x: { zones: [['fire', '#ff7a2a'], ['ice', '#7fd0ff'], ['lightning', '#c8a8ff']], dist: 5, r: 3.2, ticks: 8, every: .28, gap: .3, cap: 10 }, // 3 arrows, 3 areas, 8 ticks each: Roy's. TBD fire / frost / lightning, three 3.2 m circles 5 m from her and 120 degrees apart (they never overlap: 8.7 m between centres), ticks .28 s apart
    e: { tgt: 'self', radius: 8.2, cap: 10, los: false, anim: 'ult', dur: 3.2, el: 'fire', tags: ['arrow', 'aoe', 'ultimate'], ult: true, cost: 0, cd: 100,
      hits: [{ at: .6, beu: .44, n: 8, every: .28 }], budget: 3.52,
      desc: N('אולטימייט: קפיצה לאוויר ו-3 חצים של יסודות שונים, כל אחד לאזור אחר סביב הדמות. בכל אזור 8 פעימות נזק.', 'Ultimate: a leap into the air and 3 arrows of different elements, each at a different area around you. 8 damage ticks in each area.', 'Definitiva: un salto y 3 flechas de elementos distintos, cada una a una zona a tu alrededor. 8 pulsos en cada zona.') } },
  // ------------------------------------------------------------------------------------------------ job 4 (150-199): six
  { spec: 'ARC-04-01', id: 'SKL-234', lvl: 150, tier: 4, cat: 'AOE', types: ['active', 'persistent'], power: 'intro', name: N('חורשת ארטמיס', 'Grove of Artemis', 'Arboleda de Artemisa'),
    x: { dur: 20, cd: 20, trees: 6, ring: 4.5, r: 6.5, every: 1, beu: .22, cap: 6 }, // 20 s, and the 20 s cooldown starts when it ENDS (cast again at 40 s at the earliest; cut short: from that moment): Roy's. TBD 6 trees on a 4.5 m ring where she stood; once a second they lash at most 6 monsters within 6.5 m, .22 BEU a lash; they block no path
    e: { tgt: 'self', radius: 6.5, cap: 6, los: false, anim: 'summon', dur: .8, el: 'poison', tags: ['aoe', 'nature'], cost: 52, hits: [{ at: .8, beu: .22, n: 20, every: 1 }], budget: 4.4 }, cdFixed: 40, // (40 s from the cast = the 20 s of the attack + the 20 s cooldown; an attack cut short: 20 s from that moment, wa_arc.js)
    desc: N('עצים צומחים סביב הדמות ותוקפים מפלצות באזור למשך 20 שניות. הטעינה (20 שניות) מתחילה כשההתקפה נגמרת.', 'Trees grow around you and attack monsters in the area for 20 s. The 20 s cooldown starts when the attack ends.', 'Crecen árboles a tu alrededor y atacan a los monstruos durante 20 s. La recarga de 20 s empieza cuando termina.') },
  { spec: 'ARC-04-02', id: 'SKL-235', lvl: 155, tier: 4, cat: 'STRIKE', types: ['active'], power: 'basic', name: N('דין שנים־עשר', 'Twelvefold Judgment', 'Juicio duodécuple'),
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'flurry', dur: 1.25, el: 'light', tags: ['physical', 'arrow', 'single', 'rapid'], cost: 34,
      hits: [{ at: .2, beu: .21, n: 12, every: .07, crit: true }], budget: 2.52 * CRIT, // 12 arrows, all critical: Roy's. TBD .21 BEU each (above Deca Volley)
      desc: N('12 חצים במפלצת אחת. כולם קריטיים תמיד.', '12 arrows at one monster. All are always critical.', '12 flechas a un monstruo. Todas son siempre críticas.') } },
  { spec: 'ARC-04-03', id: 'SKL-236', lvl: 165, tier: 4, cat: 'BUFF', types: ['buff', 'party'], power: 'intermediate', name: N('נתיב ציד הזהב', 'Path of the Golden Hunt', 'Senda de la caza dorada'),
    x: { exp: .1, dur: 300, r: 14 }, // +10% EXP for 300 s, cooldown 2400 s: Roy's. With Trailblazer's Boon: the stronger one only (10%), each keeps its own cooldown
    e: { tgt: 'self', anim: 'rise', dur: .7, el: 'light', tags: ['buff', 'party'], cost: 44, hits: [] }, cdFixed: 2400,
    desc: N('חיזוק לפארטי: 10% יותר EXP למשך 5 דקות. לא מצטבר עם ברכת פורץ הדרך.', 'A party buff: 10% more EXP for 5 minutes. Does not stack with Trailblazer\'s Boon.', 'Mejora de grupo: 10 % más de EXP durante 5 minutos. No se acumula con Don del explorador.') },
  { spec: 'ARC-04-04', cdFixed: 12, id: 'SKL-237', lvl: 175, tier: 4, cat: 'CONTROL', types: ['active', 'control'], power: 'advanced_plus', name: N('שלוש סופות', 'Three Tempests', 'Tres tempestades'),
    x: { n: 3, travel: 7, r: 3, dur: 4, every: 1, beu: .5, pull: 1.6, lift: 6, cap: 8 }, // exactly 3 arrows in random directions: Roy's. TBD 12 s, read exactly (cdFixed); each flies 7 m and turns into a 3 m whirlwind for 4 s: a tick a second (4 ticks, .5 BEU), monsters drawn 1.6 m a tick to its eye (a boss is not moved) and tossed up; the height is a picture only (hits are judged on the ground plane)
    e: { tgt: 'self', radius: 3, cap: 8, los: false, anim: 'bowshot', dur: .7, el: 'wind', tags: ['arrow', 'aoe', 'control'], cost: 46, cd: 12,
      hits: [{ at: .9, beu: .5, n: 4, every: 1 }], budget: 2,
      desc: N('בדיוק 3 חצים לכיוונים אקראיים. כל חץ הופך לטורנדו קטן שמושך מפלצות אליו ומעיף אותן לאוויר.', 'Exactly 3 arrows in random directions. Each becomes a small tornado that pulls monsters in and throws them into the air.', 'Exactamente 3 flechas en direcciones aleatorias. Cada una se vuelve un pequeño tornado que atrae y lanza al aire a los monstruos.') } },
  { spec: 'ARC-04-05', id: 'SKL-238', lvl: 185, tier: 4, cat: 'DEBUFF', types: ['debuff'], power: 'expert', name: N('חוטי הציד', 'Threads of the Hunt', 'Hilos de la caza'),
    x: { vuln: .1, dur: 10, snare: .7, bossSnare: .25 }, // +10% damage taken, a 10 s snare, bosses too, cooldown 30 s: Roy's. TBD the vulnerability lasts the same 10 s and never stacks (a new arrow restarts it); the snare is 70% slower (a boss 25% slower: its own slow rule, never rooted)
    e: { tgt: 'mark', range: 18, cap: 1, los: true, anim: 'bowshot', dur: .6, el: 'light', tags: ['physical', 'arrow', 'single', 'debuff'], cost: 40, hits: [{ at: .28, beu: 1 }], budget: 1 }, cdFixed: 30,
    desc: N('חץ עטוף חומר מסתורי כובל את המטרה, גם בוס: היא סופגת 10% יותר נזק ונלכדת למשך 10 שניות.', 'An arrow wrapped in a strange thread binds the target, even a boss: it takes 10% more damage and is snared for 10 s.', 'Una flecha envuelta en un hilo extraño ata al objetivo, incluso a un jefe: recibe 10 % más de daño y queda atrapado 10 s.') },
  { spec: 'ARC-04-06', id: 'SKL-239', lvl: 190, tier: 4, cat: 'ULTIMATE', types: ['ultimate'], power: 'ultimate', name: N('זעם ארטמיס', "Artemis' Wrath", 'Ira de Artemisa'),
    e: { tgt: 'around', radius: 7, cap: 12, los: false, tele: true, anim: 'ult', dur: 3.4, el: 'light', tags: ['arrow', 'aoe', 'ultimate'], ult: true, cost: 0,
      hits: [{ at: .7, beu: .3, n: 16, every: .16 }], budget: 4.8 }, cdFixed: 60, // exactly 16 ticks, 60 s: Roy's. TBD 7 m around her, at most 12 monsters, ticks .16 s apart
    desc: N('אולטימייט: ארטמיס מופיעה לרגע וממטירה מאות חצים סביב הדמות. 16 פעימות נזק.', 'Ultimate: Artemis appears for a moment and rains hundreds of arrows around you. 16 damage ticks.', 'Definitiva: Artemisa aparece un instante y hace llover cientos de flechas a tu alrededor. 16 pulsos de daño.') },
  // ------------------------------------------------------------------------------------------------ job 5 (200-250): two
  { spec: 'ARC-05-01', id: 'SKL-240', lvl: 200, tier: 5, cat: 'AOE', types: ['active', 'persistent'], power: 'signature', name: N('מיתר הריק', 'Voidstring', 'Cuerda del vacío'),
    x: { r: 5, ticks: 10, every: .4, beu: .46, pull: 1.3, cap: 12 }, // exactly 10 ticks, 30 s: Roy's. TBD a 5 m black hole at the aim (within 12 m) for 4 s, a tick every .4 s, monsters drawn 1.3 m a tick (a boss is not moved), at most 12
    e: { tgt: 'point', range: 12, radius: 5, cap: 12, los: false, anim: 'bowshot', dur: .8, el: 'shadow', tags: ['aoe', 'control'], cost: 50, hits: [{ at: .5, beu: .46, n: 10, every: .4 }], budget: 4.6 }, cdFixed: 30,
    desc: N('ירי בלי חץ: המיתר משחרר חור שחור שמושך מפלצות פנימה. בדיוק 10 פעימות נזק.', 'An arrowless shot: the string releases a black hole that pulls monsters in. Exactly 10 damage ticks.', 'Un disparo sin flecha: la cuerda libera un agujero negro que atrae a los monstruos. Exactamente 10 pulsos.') },
  { spec: 'ARC-05-02', id: 'SKL-241', lvl: 250, tier: 5, cat: 'AOE', types: ['active', 'mythic'], power: 'ultimate', name: N('מפל רעמי השמיים', "Heaven's Thunderfall", 'Tronada celestial'),
    x: { r: 6.5, dur: 6, direct: 12, dEvery: .5, dBeu: .34, dCap: 6, ground: 4, gEvery: .5, gBeu: .3 }, // two channels that both hurt the same monster, the ground one 4 ticks: Roy's. TBD a 6.5 m storm at the aim (within 12 m) for 6 s; DIRECT: 12 volleys half a second apart, each striking at most 6 monsters in it; GROUND: a monster that touches the charged ground takes its own 4 ticks half a second apart, once a cast (stepping out and in again starts nothing new); 45 s (not Voidstring's 30)
    e: { tgt: 'point', range: 12, radius: 6.5, cap: 99, los: false, anim: 'bowshot', dur: 1, el: 'lightning', tags: ['aoe', 'lightning'], cost: 60, hits: [{ at: .7, beu: .34, n: 12, every: .5 }, { at: .8, beu: .3, n: 4, every: .5 }], budget: 12 * .34 + 4 * .3 }, cdFixed: 45,
    desc: N('ירי בלי חץ כלפי מעלה: ענני סערה ממטירים חיצי ברק ומחשמלים את הקרקע. החצים פוגעים בפעימות, והקרקע המחושמלת מוסיפה 4 פעימות משלה.', 'An arrowless shot upward: storm clouds rain lightning arrows and electrify the ground. The arrows hit in ticks, and the charged ground adds 4 ticks of its own.', 'Un disparo sin flecha al cielo: nubes de tormenta llueven flechas de rayo y electrifican el suelo. Las flechas golpean en pulsos y el suelo añade 4 pulsos propios.') },
];
