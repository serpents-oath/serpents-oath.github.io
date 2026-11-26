// WARRIOR, the 32 skills of Roy's "Warrior & Archer Skill Redesign" (25.11), ONLINE ONLY: the ONE table with every number.
// Pure data (node, the tests, the SQL generator and the browser read it); the behaviour is ../skills/wa_war.js, the shared
// primitives ./prims.js, the mapping and the reasons docs/skills-rework.md section 10.
// A row: spec (Roy's logical id), id (the registry's SKL id: kept where the skill is the same idea, new from SKL-193),
// lvl (minimum unlock level, binding), tier (job 1-5), cat (the skill window's tab and the price rule), types (the spec's
// types), passive (never on the bar, never cast), power (curve.js isSignature), name, e (the cast in skillcat.js's format:
// docs/skills-rework.md section 8; h.crit = a guaranteed critical blow; budget = the damage of one cast on one foe in BEU,
// criticals counted x CRIT), x (the numbers its own code reads), cdFixed (seconds, read exactly: not skillrules.js's rule).
// "TBD" marks a value Roy's document leaves open: the provisional value and why. Everything not marked is Roy's number.
const N = (he, en, es) => ({ he, en, es });
export const CRIT = 1.75; // (rpg.js CRIT_FROM's default: a guaranteed critical blow's weight in a budget)

export const WAR = [
  // ------------------------------------------------------------------------------------------------ job 1 (10-39)
  { spec: 'WAR-01-01', id: 'SKL-001', lvl: 10, tier: 1, cat: 'STRIKE', types: ['active'], power: 'intro', name: N('דקירת ארד', 'Bronze Thrust', 'Estocada de bronce'),
    e: { tgt: 'line', range: 3.4, width: 1.3, cap: 3, los: true, anim: 'charge', dur: .5, el: 'physical', tags: ['physical', 'melee'], cost: 14,
      hits: [{ at: .22, beu: 1.5 }], budget: 1.5, // TBD reach 3.4 m x 1.3 m: Bronze Cut's 2.8 m plus the lunge, still a melee reach; 1.5 BEU: job 1's attacks run 1.4-2.0
      desc: N('דקירה ישר קדימה בנשק שביד. פוגעת בעד 3 מפלצות בשורה צרה.', 'A thrust straight ahead with the weapon in hand. Hits up to 3 monsters in a narrow line.', 'Una estocada recta con el arma en mano. Golpea hasta a 3 monstruos en una línea estrecha.') } },
  { spec: 'WAR-01-02', id: 'SKL-193', lvl: 10, tier: 1, cat: 'STRIKE', types: ['active'], power: 'intro', name: N('פסק הברזל', 'Iron Verdict', 'Veredicto de hierro'),
    e: { tgt: 'melee', range: 2.8, arc: 1.3, cap: 1, los: true, anim: 'smash', dur: .55, el: 'physical', tags: ['physical', 'single'], cost: 16,
      hits: [{ at: .26, beu: 1, crit: true, heavy: true }], budget: 1 * CRIT, // TBD 1.0 BEU: with the guaranteed critical 1.75, job 1's top
      desc: N('מכה חזקה אחת במפלצת אחת. תמיד פגיעה קריטית.', 'One strong blow on one monster. Always a critical hit.', 'Un golpe fuerte a un monstruo. Siempre es crítico.') } },
  { spec: 'WAR-01-03', id: 'SKL-194', lvl: 13, tier: 1, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'basic', name: N('חיוניות הטיטאן', "Titan's Vitality", 'Vitalidad del titán'),
    x: { hpPerLevel: 100 }, // every level gained AFTER it is learnt: +100 max HP (the level it was learnt at is kept by the server)
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'earth', tags: ['passive'], cost: 0,
      desc: N('פסיבי: מרגע הלימוד, כל רמה חדשה מוסיפה 100 נקודות חיים מרביות.', 'Passive: from the moment it is learnt, every new level adds 100 maximum HP.', 'Pasiva: desde que se aprende, cada nivel nuevo añade 100 de vida máxima.') } },
  { spec: 'WAR-01-04', id: 'SKL-004', lvl: 17, tier: 1, cat: 'STRIKE', types: ['active'], power: 'intermediate', name: N('חיתוך הסהר', 'Crescent Slash', 'Tajo creciente'),
    e: { tgt: 'cone', range: 3.2, arc: 2.2, cap: 4, los: true, anim: 'sweep', dur: .5, el: 'physical', tags: ['physical', 'melee', 'aoe'], cost: 17,
      hits: [{ at: .22, beu: 1.3 }], budget: 1.3, // TBD 3.2 m, a 126 degree arc ahead (never a full circle); 1.3 BEU (Copper Arc's 1.4, one more foe)
      desc: N('חיתוך רחב מלפנים. פוגע בעד 4 מפלצות בקשת שמול הדמות.', 'A broad slash ahead. Hits up to 4 monsters in the arc in front of you.', 'Un tajo amplio al frente. Golpea hasta a 4 monstruos en el arco delante de ti.') } },
  { spec: 'WAR-01-05', id: 'SKL-195', lvl: 23, tier: 1, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'advanced', name: N('דם עמיד', 'Enduring Blood', 'Sangre tenaz'),
    x: { regenMul: 3 }, // HP regen x3: one modifier on the regen stat (gear and other blessings' regen), never compounding
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'earth', tags: ['passive'], cost: 0,
      desc: N('פסיבי: התחדשות החיים מוכפלת פי 3.', 'Passive: your HP regeneration is multiplied by 3.', 'Pasiva: tu regeneración de vida se multiplica por 3.') } },
  { spec: 'WAR-01-06', id: 'SKL-005', lvl: 27, tier: 1, cat: 'BUFF', types: ['buff'], power: 'advanced_plus', name: N('אגיס הארד', 'Bronze Aegis', 'Égida de bronce'),
    e: { tgt: 'self', anim: 'aegis', dur: .55, el: 'earth', tags: ['buff'], cost: 30, cd: 50, // TBD cd 50 written (a blessing reads x.8 = 40 s): up 30 of 40
      buff: { guard: .15, dur: 30, group: 'defense', rank: 1 }, // 30 s is Roy's; TBD +15% of the defense stat (Bastion Skin's)
      desc: N('חיזוק הגנה עצמי: 15% פחות נזק למשך 30 שניות.', 'A defensive buff on yourself: 15% less damage taken for 30 s.', 'Mejora defensiva propia: 15 % menos de daño recibido durante 30 s.') } },
  { spec: 'WAR-01-07', id: 'SKL-196', lvl: 33, tier: 1, cat: 'AOE', types: ['active', 'dot'], power: 'expert', name: N('צלקת האדמה', 'Earthscar', 'Cicatriz de la tierra'),
    x: { len: 7, width: 1.8, ticks: 4, every: .5, tickBeu: .3, cap: 6 }, // TBD a 7 x 1.8 m fissure, 4 ticks half a second apart (2 s), at most 6 foes: job 1's 2-tick habit doubled for a skill that IS a damage-over-time
    e: { tgt: 'line', range: 7, width: 1.8, cap: 6, los: true, anim: 'slam', dur: .7, el: 'earth', tags: ['physical', 'aoe', 'dot'], cost: 24,
      hits: [{ at: .32, beu: .8 }], budget: .8 + 4 * .3,
      desc: N('חיתוך אל תוך האדמה פותח בקע ארוך מלפנים. מפלצות שבתוכו סופגות נזק מתמשך: 4 פעימות.', 'A slash into the ground opens a long fissure ahead. Monsters inside it take damage over time: 4 ticks.', 'Un tajo al suelo abre una larga fisura al frente. Los monstruos dentro reciben daño continuo: 4 pulsos.') } },
  { spec: 'WAR-01-08', id: 'SKL-197', lvl: 38, tier: 1, cat: 'MOBILITY', types: ['active', 'mobility'], power: 'signature', name: N('מכת רתע', 'Recoil Strike', 'Golpe de retroceso'),
    x: { back: 4, backT: .28, push: 1.2 }, // TBD she slides 4 m back in .28 s (walls stop her); the struck foes are shoved 1.2 m (a boss not at all)
    e: { tgt: 'cone', range: 2.8, arc: 1.4, cap: 3, los: true, anim: 'smash', dur: .6, el: 'physical', tags: ['physical', 'melee', 'movement'], cost: 22,
      hits: [{ at: .2, beu: 1.7 }], budget: 1.7, // TBD at most 3 foes ahead
      desc: N('מכה בנשק שגם הודפת את הדמות עצמה 4 מטרים לאחור.', 'A weapon blow that also throws your own character 4 m backward.', 'Un golpe de arma que además lanza a tu propio personaje 4 m hacia atrás.') } },
  // ------------------------------------------------------------------------------------------------ job 2 (40-79)
  { spec: 'WAR-02-01', id: 'SKL-198', lvl: 40, tier: 2, cat: 'STRIKE', types: ['active'], power: 'intro', name: N('דקירת הפלנקס', 'Phalanx Pierce', 'Perforación de la falange'),
    e: { tgt: 'line', range: 4.6, width: 1.6, cap: 6, los: true, anim: 'charge', dur: .55, el: 'physical', tags: ['physical', 'melee', 'aoe'], cost: 24,
      hits: [{ at: .24, beu: 2 }], budget: 2, // TBD 4.6 x 1.6 m (Bronze Thrust's reach x1.35: still a lunge, not an arrow's range)
      desc: N('דקירה כבדה קדימה. פוגעת בעד 6 מפלצות.', 'A heavy thrust ahead. Hits up to 6 monsters.', 'Una estocada pesada al frente. Golpea hasta a 6 monstruos.') } },
  { spec: 'WAR-02-02', id: 'SKL-199', lvl: 46, tier: 2, cat: 'STRIKE', types: ['active'], power: 'basic', name: N('פסק כפול', 'Twin Verdict', 'Veredicto gemelo'),
    e: { tgt: 'melee', range: 2.9, arc: 1.3, cap: 1, los: true, anim: 'flurry', dur: .95, el: 'physical', tags: ['physical', 'single'], cost: 26, same: true,
      hits: [{ at: .22, beu: .75, crit: true }, { at: .66, beu: .9, crit: true, heavy: true }], budget: 1.65 * CRIT, // TBD .75 + .9 BEU, both critical: 2.9, job 2's single-target top
      desc: N('מכה, סיבוב גוף ומכה שנייה מלמעלה באותה מפלצת. שתי המכות קריטיות תמיד.', 'A blow, a turn of the body and a second overhead blow on the same monster. Both are always critical.', 'Un golpe, un giro y un segundo golpe desde arriba al mismo monstruo. Ambos son siempre críticos.') } },
  { spec: 'WAR-02-03', id: 'SKL-200', lvl: 50, tier: 2, cat: 'BUFF', types: ['buff'], power: 'intermediate', name: N('להט הקרב', 'Battle Fervor', 'Fervor de batalla'),
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'fire', tags: ['buff'], cost: 30, cd: 90, // TBD cd 90 written (reads 72 s): up 60 of 72
      buff: { power: .2, dur: 60, group: 'offense', rank: 2 }, // 60 s, self only: Roy's; TBD +20% damage (War Breath's share). Group 'offense': one damage blessing at a time, the stronger stays (Phalanx Oath is rank 1)
      desc: N('חיזוק עצמי: 20% יותר נזק למשך 60 שניות.', 'A buff on yourself: 20% more damage for 60 s.', 'Mejora propia: 20 % más de daño durante 60 s.') } },
  { spec: 'WAR-02-04', id: 'SKL-009', lvl: 50, tier: 2, cat: 'MOBILITY', types: ['mobility'], power: 'intermediate', name: N('זינוק האריה', "Lion's Leap", 'Salto del león'),
    e: { tgt: 'leap', move: 8, radius: 1, anim: 'dash', dur: .6, el: 'earth', tags: ['movement', 'mobility'], cost: 24, cd: 4, hits: [], // TBD an 8 m jump toward the aim; 4 s cooldown (decisions.js MOBILITY_CD, the pure moves' rule). No damage
      desc: N('קפיצה של 8 מטרים לכיוון הכוונת. תנועה בלבד, בלי נזק.', 'An 8 m jump toward your aim. Movement only, no damage.', 'Un salto de 8 m hacia donde apuntas. Solo movimiento, sin daño.') } },
  { spec: 'WAR-02-05', id: 'SKL-012', lvl: 55, tier: 2, cat: 'AOE', types: ['active'], power: 'advanced', name: N('ציקלון הפלדה', 'Cyclone of Steel', 'Ciclón de acero'),
    x: { turns: 4, turnT: .25, steps: 8, perFoe: 4 }, // 4 hits a monster at most per cast is Roy's; TBD 4 turns of .25 s, the blade's sweep sampled 8 times a turn (never per frame)
    e: { tgt: 'around', radius: 3.2, cap: 99, los: true, anim: 'whirl', dur: 1.2, el: 'physical', tags: ['physical', 'aoe'], cost: 30,
      hits: [{ at: .16, beu: .6, n: 4, every: .25 }], budget: 2.4, // (the hits row is the budget's; the sweep itself lands them: wa_war.js)
      desc: N('סיבוב רצוף עם הלהב שלוח. הלהב פוגע בכל מפלצת שהוא עובר דרכה, עד 4 פעמים במפלצת.', 'A continuous spin with the blade held out. It strikes every monster it passes through, up to 4 times a monster.', 'Un giro continuo con la hoja extendida. Golpea a cada monstruo que atraviesa, hasta 4 veces por monstruo.') } },
  { spec: 'WAR-02-06', id: 'SKL-201', lvl: 60, tier: 2, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'advanced_plus', name: N('משמר הטיטאן', "Titan's Guard", 'Guardia del titán'),
    x: { bossBlock: .3 }, // 30% to BLOCK a boss's blow: one roll a blow; what a block stops is the guard's own rule (entities.js: the shield's block share, NO_SHIELD without one)
    e: { tgt: 'self', anim: 'aegis', dur: .1, el: 'earth', tags: ['passive'], cost: 0,
      desc: N('פסיבי: 30% סיכוי לחסום מכה של בוס.', 'Passive: a 30% chance to block a boss\'s blow.', 'Pasiva: 30 % de probabilidad de bloquear el golpe de un jefe.') } },
  { spec: 'WAR-02-07', cdFixed: 12, id: 'SKL-202', lvl: 70, tier: 2, cat: 'CONTROL', types: ['active', 'control'], power: 'expert', name: N('משיכת המזל', "Fortune's Pull", 'Tirón de la fortuna'),
    x: { chance: .5, min: 2, max: 6, r: 9, to: 2.5, amt: 9 }, // 50%, 2-6 monsters: Roy's. TBD the count uniform over 2..6; the nearest within 9 m; gathered 2.5 m ahead of her; a boss is never pulled
    e: { tgt: 'self', radius: 9, anim: 'throw', dur: .9, el: 'light', tags: ['control', 'pull'], cost: 28, cd: 12, hits: [], // TBD 12 s, read exactly (cdFixed: a pull every swing would hold a pack for ever)
      desc: N('מטבע מושלך באוויר: 50% סיכוי ש-2 עד 6 מפלצות קרובות יימשכו יחד לנקודה אחת. אפשר גם להיכשל.', 'A coin is flipped: a 50% chance that 2 to 6 nearby monsters are pulled together to one point. It can fail.', 'Se lanza una moneda: 50 % de que entre 2 y 6 monstruos cercanos sean atraídos a un punto. Puede fallar.') } },
  { spec: 'WAR-02-08', id: 'SKL-203', lvl: 79, tier: 2, cat: 'ULTIMATE', types: ['ultimate'], power: 'ultimate', name: N('זעם קו השבר', 'Wrath of the Faultline', 'Ira de la falla'),
    e: { tgt: 'around', radius: 6.5, cap: 12, los: false, tele: true, anim: 'quake', dur: 2.3, el: 'earth', tags: ['physical', 'aoe', 'ultimate'], ult: true, cost: 0, cd: 90,
      hits: [{ at: .55, beu: .7, n: 5, every: .35 }], budget: 3.5, // TBD 5 quake ticks .35 s apart in 6.5 m, at most 12 foes; 3.5 BEU and 90 s (the job-2 ultimate's)
      desc: N('אולטימייט: רעידת אדמה במעגל גדול סביב הדמות. 5 פעימות נזק.', 'Ultimate: an earthquake in a large circle around you. 5 damage ticks.', 'Definitiva: un terremoto en un gran círculo a tu alrededor. 5 pulsos de daño.') } },
  // ------------------------------------------------------------------------------------------------ job 3 (80-149)
  { spec: 'WAR-03-01', id: 'SKL-204', lvl: 80, tier: 3, cat: 'STRIKE', types: ['active'], power: 'intro', name: N('הסתערות מרובעת', 'Fourfold Assault', 'Asalto cuádruple'),
    e: { tgt: 'cone', range: 3.2, arc: 1.6, cap: 3, los: true, anim: 'flurry', dur: 1.1, el: 'physical', tags: ['physical', 'melee'], cost: 36,
      hits: [{ at: .16, beu: .9 }, { at: .38, beu: .9 }, { at: .6, beu: 1 }, { at: .88, beu: 1.4, heavy: true }], budget: 4.2, // four contacts (Roy's reading); TBD at most 3 foes ahead, no guaranteed critical
      desc: N('קומבו של ארבע מכות חרב בזוויות שונות. ארבע פגיעות נזק.', 'A four-part sword combo from different angles. Four damage hits.', 'Un combo de cuatro golpes de espada desde distintos ángulos. Cuatro impactos.') } },
  { spec: 'WAR-03-02', id: 'SKL-205', lvl: 85, tier: 3, cat: 'AOE', types: ['active', 'slow'], power: 'basic', name: N('ביקוע המערבולת', 'Maelstrom Cleave', 'Tajo del maelstrom'),
    x: { turns: 4, turnT: .26, steps: 8, perFoe: 4, slow: .25, slowT: 3 }, // TBD: Cyclone of Steel's own rule (4 hits a monster, no target cap: no new cap set), its circle 4.4 m in place of 3.2; a mild slow, 25% for 3 s
    e: { tgt: 'around', radius: 4.4, cap: 99, los: true, anim: 'whirl', dur: 1.25, el: 'wind', tags: ['physical', 'aoe', 'slow'], cost: 40,
      hits: [{ at: .16, beu: 1, n: 4, every: .26 }], budget: 4,
      desc: N('סחרור גדול ורחב יותר. הלהב פוגע בכל מפלצת שבדרכו ומאט אותה מעט.', 'A larger, wider spin. The blade strikes every monster in its way and slows it a little.', 'Un giro más grande y amplio. La hoja golpea a cada monstruo en su camino y lo ralentiza un poco.') } },
  { spec: 'WAR-03-03', id: 'SKL-021', lvl: 90, tier: 3, cat: 'BUFF', types: ['buff', 'party'], power: 'intermediate', name: N('שבועת הפלנקס', 'Phalanx Oath', 'Juramento de la falange'),
    x: { power: .15, dur: 30, r: 12 }, // TBD +15% damage for 30 s to the party within 12 m (partybuff.js: all allies' damage blessings together 40% at most)
    e: { tgt: 'self', anim: 'rise', dur: .7, el: 'light', tags: ['buff', 'party'], cost: 56, cd: 60, // TBD cd 60 written (reads 48 s)
      buff: { power: .15, dur: 30, group: 'offense', rank: 1 },
      desc: N('חיזוק לכל הפארטי הקרובה: 15% יותר נזק למשך 30 שניות.', 'A buff for the whole party nearby: 15% more damage for 30 s.', 'Mejora para todo el grupo cercano: 15 % más de daño durante 30 s.') } },
  { spec: 'WAR-03-04', id: 'SKL-022', lvl: 90, tier: 3, cat: 'AOE', types: ['active', 'aoe'], power: 'advanced', name: N('ריסוק הקולוסוס', 'Colossus Sundering', 'Quebranto del coloso'),
    x: { ahead: 2.6 }, // TBD the crater's centre 2.6 m ahead, 3.6 m wide
    e: { tgt: 'self', radius: 3.6, cap: 6, los: true, tele: false, anim: 'slam', dur: 1.15, el: 'earth', tags: ['physical', 'aoe'], cost: 57,
      hits: [{ at: .72, beu: 3.9, heavy: true }], budget: 3.9,
      desc: N('הנשק מורם, גדל לממדי ענק ומוטח באדמה: מכתש וסדקים. נזק לעד 6 מפלצות.', 'The weapon is raised, grows huge and crashes down: a crater and cracks. Damages up to 6 monsters.', 'El arma se alza, crece enormemente y cae: un cráter y grietas. Daña hasta a 6 monstruos.') } },
  { spec: 'WAR-03-05', id: 'SKL-206', lvl: 100, tier: 3, cat: 'GUARD', types: ['active', 'defensive'], power: 'advanced_plus', name: N('מקדש הפלדה', 'Sanctuary of Steel', 'Santuario de acero'),
    x: { dur: 5, r: 2.2, every: .1 }, // 5 s, the caster alone: Roy's. TBD a 2.2 m bubble where she planted the sword; she is protected only while inside it; a boss is not moved out (she is still unharmed)
    e: { tgt: 'self', radius: 2.2, anim: 'slam', dur: .6, el: 'light', tags: ['guard'], cost: 44, hits: [] }, cdFixed: 45, // TBD 45 s
    desc: N('החרב ננעצת באדמה ויוצרת בועה אישית ל-5 שניות. מפלצות לא חודרות אליה, ובתוכה הדמות לא סופגת נזק.', 'The sword is planted and makes a personal bubble for 5 s. Monsters cannot enter it, and inside it you take no damage.', 'La espada se clava y crea una burbuja personal durante 5 s. Los monstruos no pueden entrar y dentro no recibes daño.') },
  { spec: 'WAR-03-06', id: 'SKL-018', lvl: 120, tier: 3, cat: 'BUFF', types: ['buff', 'contact'], power: 'expert', name: N('אגיס משושה', 'Sixfold Aegis', 'Égida séxtuple'),
    x: { shields: 6, dur: 60, r: 1.7, spin: 2.4, every: .2, touch: .7, perFoe: .6, beu: .25 }, // 6 shields, 60 s: Roy's. TBD orbit 1.7 m at 2.4 rad/s; the touch sampled 5 times a second; one foe is hurt at most once every .6 s, .25 BEU a touch
    e: { tgt: 'self', anim: 'aegis', dur: .55, el: 'earth', tags: ['buff', 'physical'], cost: 36, cd: 90, hits: [], // TBD cd 90 written (reads 72 s)
      desc: N('חיזוק ל-60 שניות: 6 מגנים קטנים מסתובבים סביב הדמות ופוגעים במפלצות שהם נוגעים בהן.', 'A 60 s buff: 6 small shields orbit you and damage the monsters they touch.', 'Mejora de 60 s: 6 escudos pequeños orbitan a tu alrededor y dañan a los monstruos que tocan.') } },
  { spec: 'WAR-03-07', id: 'SKL-207', lvl: 140, tier: 3, cat: 'STRIKE', types: ['active', 'execute'], power: 'signature', name: N('הבקע השחור', 'Black Rift', 'Grieta negra'),
    x: { execute: .05 }, // below 5% HP (strictly) after the blow: swallowed. Never a boss (skillcore.js tierOf 'boss'); TBD an elite counts as a monster
    e: { tgt: 'cone', range: 4, arc: 2.4, cap: 6, los: true, anim: 'sweep', dur: .6, el: 'shadow', tags: ['physical', 'melee', 'aoe'], cost: 44,
      hits: [{ at: .2, beu: 3.6 }], budget: 3.6, // TBD a 4 m horizontal cut, at most 6 foes
      desc: N('חיתוך אופקי מהיר שקורע בקע שחור באוויר. מפלצת שנשארת מתחת ל-5% חיים נשאבת פנימה ומתה. לא מחסל בוסים.', 'A fast horizontal slash tears a black rift in the air. A monster left under 5% HP is pulled in and dies. Never executes bosses.', 'Un tajo horizontal rápido abre una grieta negra. Un monstruo con menos del 5 % de vida es absorbido y muere. No ejecuta jefes.') } },
  { spec: 'WAR-03-08', id: 'SKL-208', lvl: 148, tier: 3, cat: 'ULTIMATE', types: ['ultimate', 'summon'], power: 'ultimate', name: N('אחי הפלנקס', 'Brothers of the Phalanx', 'Hermanos de la falange'),
    x: { n: 2, dur: 180, share: .7, seek: 9, speed: 6.5, every: 1.2, beu: 1, reach: 2 }, // 2 warriors, 180 s, 70% of her power: Roy's. Power = her attack (weapon blow x power stat): each blow is 1 BEU x .7 of hers, nothing else is copied. TBD a blow every 1.2 s at the nearest foe within 9 m of her
    e: { tgt: 'self', anim: 'summon', dur: 1.2, el: 'light', tags: ['summon', 'ultimate'], ult: true, cost: 0, hits: [{ at: .5, beu: 0 }] }, cdFixed: 300, // 300 s from the cast (the game's convention: a cooldown starts at the cast)
    desc: N('אולטימייט: 2 לוחמים נלחמים לצד הדמות למשך 3 דקות, כל אחד ב-70% מכוח ההתקפה שלה.', 'Ultimate: 2 warriors fight beside you for 3 minutes, each with 70% of your attack power.', 'Definitiva: 2 guerreros luchan a tu lado durante 3 minutos, cada uno con el 70 % de tu poder de ataque.') },
  // ------------------------------------------------------------------------------------------------ job 4 (150-199): six
  { spec: 'WAR-04-01', id: 'SKL-025', lvl: 150, tier: 4, cat: 'BUFF', types: ['buff', 'area'], power: 'intro', name: N('מעוז הגיבורים', 'Bastion of Heroes', 'Bastión de los héroes'),
    x: { dur: 20, r: 6, power: .1, hp: .1, regen: .01, block: .2, every: .5, hold: 1.2 }, // +20 percentage points of block chance (added to the block stat, under its cap): Roy's 20%. TBD 20 s, 6 m; +10% damage, +10% max HP, 1% of max HP a second; the blessing is held only while standing in the ring (re-given every .5 s, gone 1.2 s after leaving), the extra max HP never heals
    e: { tgt: 'self', radius: 6, anim: 'rise', dur: .7, el: 'light', tags: ['buff', 'party'], cost: 60, cd: 60, hits: [], // TBD cd 60 written (reads 48 s)
      desc: N('זירה עגולה על הקרקע ל-20 שניות. הדמות וחברי הפארטי שבתוכה מקבלים התחדשות חיים, כוח, חיים מרביים ו-20% סיכוי חסימה.', 'A round arena on the ground for 20 s. You and the party members inside it gain HP regeneration, power, maximum HP and a 20% block chance.', 'Una arena circular en el suelo durante 20 s. Tú y tu grupo dentro ganáis regeneración, poder, vida máxima y 20 % de bloqueo.') } },
  { spec: 'WAR-04-02', id: 'SKL-209', lvl: 155, tier: 4, cat: 'STRIKE', types: ['active'], power: 'basic', name: N('מתקפת שש הלהבים', 'Hexblade Onslaught', 'Embate de seis filos'),
    e: { tgt: 'cone', range: 3.2, arc: 1.5, cap: 3, los: true, anim: 'flurry', dur: 1.15, el: 'physical', tags: ['physical', 'melee'], cost: 40,
      hits: [{ at: .12, beu: .42, crit: true }, { at: .26, beu: .42, crit: true }, { at: .4, beu: .42, crit: true }, { at: .54, beu: .42, crit: true }, { at: .68, beu: .42, crit: true }, { at: .92, beu: .6, crit: true, heavy: true }], budget: 2.7 * CRIT, // six blows, all critical: Roy's. TBD at most 3 foes ahead
      desc: N('שש מכות חרב מהירות. כל השש קריטיות תמיד.', 'Six fast sword blows. All six are always critical.', 'Seis golpes de espada rápidos. Los seis son siempre críticos.') } },
  { spec: 'WAR-04-03', id: 'SKL-210', lvl: 165, tier: 4, cat: 'BUFF', types: ['buff', 'dot'], power: 'intermediate', name: N('חגורת הגחלים', 'Girdle of Embers', 'Cinturón de ascuas'),
    x: { dur: 30, r: 2.4, every: 1, beu: .18 }, // TBD 30 s, a 2.4 m ring, one light tick a second on every foe it touches (.18 BEU: under half of Crimson Wound's bleed tick)
    e: { tgt: 'self', anim: 'rise', dur: .55, el: 'fire', tags: ['buff', 'fire'], cost: 44, cd: 60, hits: [], // TBD cd 60 written (reads 48 s)
      desc: N('חיזוק ל-30 שניות: טבעת אש סביב המותניים שורפת קלות את המפלצות שנוגעות בה.', 'A 30 s buff: a ring of fire at your waist lightly burns the monsters it touches.', 'Mejora de 30 s: un anillo de fuego en tu cintura quema levemente a los monstruos que toca.') } },
  { spec: 'WAR-04-04', id: 'SKL-028', lvl: 175, tier: 4, cat: 'DEBUFF', types: ['active', 'bleed'], power: 'advanced_plus', name: N('פצע הארגמן', 'Crimson Wound', 'Herida carmesí'),
    e: { tgt: 'melee', range: 2.9, arc: 1.3, cap: 1, los: true, anim: 'sweep', dur: .6, el: 'physical', tags: ['physical', 'single', 'dot'], cost: 32,
      hits: [{ at: .22, beu: 2.2, heavy: true }], dot: { kind: 'bleed', n: 6, every: .5, beu: .4, rule: 'refresh' }, budget: 2.2 + 6 * .4, // TBD the bleed: 6 ticks half a second apart, .4 BEU each (more than twice the Girdle's), a new wound restarts it (no stacking)
      desc: N('מכה חזקה במפלצת אחת שפותחת דימום: 6 פעימות נזק חזקות. טיפת דם מסמנת את המטרה.', 'A strong blow on one monster that opens a bleed: 6 strong damage ticks. A blood drop marks the target.', 'Un golpe fuerte a un monstruo que abre una hemorragia: 6 pulsos fuertes. Una gota de sangre marca al objetivo.') } },
  { spec: 'WAR-04-05', id: 'SKL-214', lvl: 185, tier: 4, cat: 'AOE', types: ['active', 'aoe'], power: 'expert', name: N('קטקליזם הספירלה', 'Spiral Cataclysm', 'Cataclismo espiral'),
    e: { tgt: 'leap', move: 6, radius: 4, cap: 8, los: false, anim: 'whirl', dur: 1.05, el: 'physical', tags: ['physical', 'aoe', 'movement'], cost: 48,
      hits: [{ at: .7, beu: 4.4, phase: 'land', heavy: true }], budget: 4.4, // the old spiral leap's mechanics (skillstd.js leap: Windspiral, skill_011); TBD 6 m, a 4 m landing, at most 8 foes
      desc: N('קפיצה, סחרור ספירלי באוויר ונחיתה שפוגעת בכל מה שמסביב, עם רעד קל של המסך.', 'A jump, a spiral spin in the air and a landing that strikes everything around, with a slight screen shake.', 'Un salto, un giro en espiral en el aire y un aterrizaje que golpea todo alrededor, con un leve temblor.') } },
  { spec: 'WAR-04-06', id: 'SKL-211', lvl: 190, tier: 4, cat: 'ULTIMATE', types: ['ultimate'], power: 'ultimate', name: N('שלטון הלהבים המעופפים', 'Dominion of Flying Blades', 'Dominio de los filos voladores'),
    pct: .5, // one cast takes about half of an on-level standard monster's HP (two casts kill it): Roy's target, through the ordinary scaling (curve.js castPct), no fixed share of max HP
    e: { tgt: 'around', radius: 10, cap: 99, los: false, anim: 'prophecy', dur: 2.5, el: 'physical', tags: ['physical', 'aoe', 'ultimate'], ult: true, cost: 0, cd: 100, // 10 m, every valid monster: Roy's. TBD 100 s
      hits: [{ at: .6, beu: 1, n: 5, every: .35 }], budget: 5, // TBD the blades pass 5 times
      desc: N('אולטימייט: הדמות יושבת, והנשקים עפים לבדם ודוקרים את כל המפלצות ברדיוס 10 מטרים.', 'Ultimate: you sit down while your weapons fly on their own and pierce every monster within 10 m.', 'Definitiva: te sientas mientras tus armas vuelan solas y atraviesan a todos los monstruos a 10 m.') } },
  // ------------------------------------------------------------------------------------------------ job 5 (200-250): two
  { spec: 'WAR-05-01', id: 'SKL-212', lvl: 200, tier: 5, cat: 'BUFF', types: ['transformation', 'buff'], power: 'signature', name: N('התעלות דרקונית', 'Draconic Ascension', 'Ascensión dracónica'),
    x: { form: 'dragon', dur: 120, colors: ['green', 'red', 'blue', 'yellow', 'purple'], speed: .15, power: .25, atkSpeed: .15, guard: .1, hp: .2, cdr: .15 }, // 120 s / 600 s and the five colours: Roy's. TBD the shares (equal odds a colour); cdr: her other skills' cooldowns x.85 while it holds, never its own or Eclipse Dragon's
    e: { tgt: 'self', anim: 'ult', dur: 1.2, el: 'fire', tags: ['buff', 'transformation'], cost: 60, hits: [] }, cdFixed: 600,
    desc: N('שינוי צורה לדרקון ל-2 דקות: מהירות תנועה, כוח, מהירות תקיפה, הגנה וחיים מרביים עולים, וזמני הטעינה מתקצרים. לכל דמות צבע דרקון קבוע משלה.', 'A dragon form for 2 minutes: movement speed, power, attack speed, defense and maximum HP rise, and cooldowns shorten. Every character has its own permanent dragon colour.', 'Forma de dragón durante 2 minutos: suben velocidad, poder, velocidad de ataque, defensa y vida máxima, y se acortan las recargas. Cada personaje tiene su color permanente.') },
  { spec: 'WAR-05-02', id: 'SKL-213', lvl: 250, tier: 5, cat: 'BUFF', types: ['transformation', 'buff'], power: 'ultimate', name: N('דרקון הליקוי', 'Eclipse Dragon', 'Dragón del eclipse'),
    x: { form: 'eclipse', dur: 120, colors: ['black', 'white'], speed: .22, power: .4, atkSpeed: .22, guard: .15, hp: .3, cdr: .25 }, // the same 120 s / 600 s, black or white 50/50: Roy's. TBD stronger shares for every stat; the two forms never run together (a second one is refused), each keeps its own cooldown
    e: { tgt: 'self', anim: 'ult', dur: 1.4, el: 'shadow', tags: ['buff', 'transformation'], cost: 60, hits: [] }, cdFixed: 600,
    desc: N('צורת הדרקון המשודרגת ל-2 דקות, שחור או לבן (קבוע לכל דמות). כל היתרונות של ההתעלות הדרקונית, חזקים יותר.', 'The upgraded dragon form for 2 minutes, black or white (permanent for each character). Every gain of Draconic Ascension, stronger.', 'La forma de dragón mejorada durante 2 minutos, negro o blanco (permanente por personaje). Todas las ventajas de la Ascensión, más fuertes.') },
];
