// WIZARD, the 56 skills of Roy's "Wizard Skills" document (27.11), ONLINE ONLY: the ONE table with every number.
// Pure data (node, the tests, the SQL generator and the browser read it); the behaviour is ../skills/wiz.js, what outlives a
// cast, the companions and the passives ./runtime.js, the mapping and the reasons docs/skills-rework.md section 12.
// A row is the rogue's format (../rog/rog_data.js) plus `path`: null = job 1, shared by both callings; 'damage' | 'support' =
// the calling she chose at the job-2 advancement (the job hall's existing choice, g.jobs.path 'hecate' | 'asclepius';
// index.js OLD_PATH). spec (Roy's logical id), id (the registry's SKL id: kept where the skill is the same idea, new from
// SKL-271), lvl (minimum unlock level, binding), tier (job 1-5), cat, types (the spec's tags), passive, power (curve.js
// isSignature), name, e (the cast in skillcat.js's format; h.crit = a guaranteed critical blow; budget = the damage of one cast
// on one foe in BEU, criticals counted x CRIT), x (the numbers its own code reads), cdFixed (seconds, read exactly).
// "TBD" marks a value Roy's document leaves open (its balance_tbd): the provisional value and why, tuned on the warrior's, the
// archer's and the rogue's v4 numbers. "PROPOSED" marks the document's own proposed reading of a mechanic, pending Roy's
// confirmation (Documentation/CHANGE_LEDGER.md lists them). Everything not marked is Roy's number.
const N = (he, en, es) => ({ he, en, es });
export const CRIT = 1.75; // (rpg.js CRIT_FROM's default, as ../wa/war_data.js)
// TBD "visible monsters" (Gorgon's Verdict, Canvas of Oblivion): PROPOSED the document's own reading, a bounded world area the
// size of the normal camera's footprint around her, the same for every screen and zoom (never the client's view)
export const VIS_R = 22;
// the classical elements (Beyond the Elements counts every OTHER element): Roy's four. PROPOSED ice is water's, wind is air's,
// a physical blow is no element at all (never counted)
export const CLASSICAL = Object.freeze(['fire', 'water', 'ice', 'earth', 'air', 'wind', 'physical']);

export const WIZ = [
  // ================================================================================================ SHARED, job 1 (10-39)
  { spec: 'WIZ-S-01-01', id: 'SKL-120', path: null, lvl: 10, tier: 1, cat: 'STRIKE', types: ['active', 'projectile'], power: 'intro', name: N('בריח גחלת', 'Emberbolt', 'Saeta de brasa'),
    x: { basic: true }, // the normal attack substitute: Roy's. Single target, low mana: Roy's
    e: { tgt: 'proj', range: 12, speed: 24, cap: 1, los: true, anim: 'fireball', dur: .4, el: 'fire', tags: ['magic', 'fire', 'projectile', 'single'], cost: 6,
      hits: [{ at: .2, beu: 1.2, travel: true }], budget: 1.2, // TBD 1.2 BEU (a job-1 attack under the 1.4-2.0 of a regular skill: it is the spammed one), 12 m, cost 6 (low)
      desc: N('כדור אש קטן אל מפלצת אחת. במקום המכה הרגילה: כשהשרביט ביד, המתקפה הרגילה יורה אותו.', 'A small fireball at one monster. It replaces the normal attack: with a wand in hand, your normal attack fires it.', 'Una pequeña bola de fuego a un monstruo. Sustituye al ataque normal: con una varita en la mano, tu ataque normal la dispara.') } },
  { spec: 'WIZ-S-01-02', id: 'SKL-271', path: null, lvl: 10, tier: 1, cat: 'STRIKE', types: ['active', 'projectile'], power: 'intro', name: N('שלושת האורות', 'Triad of Light', 'Tríada de luz'),
    x: { orbs: 3, form: .9, seek: 12 }, // three spheres in a triangle: Roy's. TBD they gather .9 s in the triangle, then each flies to its own foe (the nearest three within 12 m; one foe: all three on it)
    e: { tgt: 'self', range: 12, cap: 3, los: true, anim: 'cast', dur: .55, el: 'light', tags: ['magic', 'light', 'projectile'], cost: 14,
      hits: [{ at: 1.05, beu: .55, n: 3, every: .06 }], budget: 1.65, // TBD .55 BEU an orb (1.65 on one foe: job 1's range)
      desc: N('שלושה כדורי אור נאספים במשולש מול הדמות ונורים: כל אחד אל מפלצת משלו (מפלצת אחת: שלושתם בה).', 'Three spheres of light gather in a triangle before you and fly: each at a monster of its own (one monster: all three at it).', 'Tres esferas de luz se reúnen en triángulo ante ti y salen: cada una a su propio monstruo (uno solo: las tres a él).') } },
  { spec: 'WIZ-S-01-03', id: 'SKL-272', path: null, lvl: 13, tier: 1, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'basic', name: N('באר האתר', 'Well of Aether', 'Pozo del éter'),
    x: { mpPerLevel: 50 }, // +50 max mana a level: Roy's. PROPOSED every level gained AFTER it is learnt (the server keeps that level, skill_wa_learnt); never the unlock level itself, never twice
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'arcane', tags: ['passive'], cost: 0,
      desc: N('פסיבי: מרגע הלימוד, כל רמה חדשה מוסיפה 50 למאנה המרבית.', 'Passive: from the moment it is learnt, every new level adds 50 max mana.', 'Pasiva: desde que se aprende, cada nivel nuevo añade 50 de maná máximo.') } },
  { spec: 'WIZ-S-01-04', id: 'SKL-273', path: null, lvl: 17, tier: 1, cat: 'SUMMON', types: ['buff', 'summon'], power: 'intermediate', name: N('ינשוף דלפי', 'Owl of Delphi', 'Búho de Delfos'),
    x: { pet: 'owl', dur: 60, every: 1.4, beu: .35, seek: 12, hover: 2.1, speed: 9 }, // one small owl, low damage: Roy's. TBD 60 s, a peck every 1.4 s of .35 BEU, monsters within 12 m of her
    e: { tgt: 'self', anim: 'summon', dur: .6, el: 'light', tags: ['summon', 'magic'], cost: 20, hits: [] }, cdFixed: 30, // TBD 30 s from the cast (a recast replaces the owl)
    desc: N('ינשוף קטן מעופף ליד הדמות 60 שניות ומנקר מפלצות קרובות בנזק נמוך.', 'A small owl flies beside you for 60 s and pecks nearby monsters for low damage.', 'Un pequeño búho vuela a tu lado 60 s y picotea a los monstruos cercanos con poco daño.') },
  { spec: 'WIZ-S-01-05', id: 'SKL-274', path: null, lvl: 23, tier: 1, cat: 'STRIKE', types: ['active', 'chain'], power: 'advanced', name: N('אדוות הקשת', 'Arc Ripple', 'Onda en arco'),
    x: { bounce: 6, hop: .14 }, // up to three monsters: Roy's. TBD it hops to the nearest new foe within 6 m, .14 s a hop
    e: { tgt: 'self', range: 10, cap: 3, los: true, anim: 'wave', dur: .55, el: 'arcane', tags: ['magic', 'chain'], cost: 18,
      hits: [{ at: .25, beu: 1.5 }], budget: 1.5, // TBD 1.5 BEU on each (the core's crowd share on the 2nd and 3rd)
      desc: N('גל קטן של אור קופץ בין עד 3 מפלצות שונות.', 'A small wave of light hops between up to 3 different monsters.', 'Una pequeña onda de luz salta entre hasta 3 monstruos distintos.') } },
  { spec: 'WIZ-S-01-06', id: 'SKL-275', path: null, lvl: 27, tier: 1, cat: 'CONTROL', types: ['active', 'debuff'], power: 'advanced_plus', name: N('שעון החול הדומם', 'Hourglass of Stillness', 'Reloj de la quietud'),
    x: { range: 10, r: 4, dur: 6, slow: .5, every: .25 }, // everyone inside slowed by 50%: Roy's. PROPOSED "everyone": the monsters, her and her party inside it (not limited to foes). TBD 4 m, 6 s, set 10 m ahead
    e: { tgt: 'self', range: 10, radius: 4, anim: 'gaze', dur: .5, el: 'time', tags: ['magic', 'slow', 'zone'], cost: 18, hits: [] }, cdFixed: 20, // TBD 20 s
    desc: N('שעון חול נוצר על הרצפה: כל מי שבתוכו (מפלצות וגם הדמויות) מואט ב-50% למשך 6 שניות.', 'An hourglass forms on the ground: everyone inside it (monsters and characters too) is slowed by 50% for 6 s.', 'Un reloj de arena aparece en el suelo: todos los que estén dentro (monstruos y personajes) van un 50 % más lentos durante 6 s.') },
  { spec: 'WIZ-S-01-07', id: 'SKL-276', path: null, lvl: 33, tier: 1, cat: 'BUFF', types: ['buff', 'defensive'], power: 'expert', name: N('מגן האתר', 'Aether Shield', 'Escudo de éter'),
    x: { share: .6, dur: 60, rate: 1 }, // 60% of the damage to mana for one minute: Roy's. PROPOSED 1 mana a point of damage; with too little mana the rest falls on HP
    e: { tgt: 'self', anim: 'aegis', dur: .5, el: 'arcane', tags: ['buff', 'shield'], cost: 24, hits: [] }, cdFixed: 90, // TBD 90 s from the cast (up 60 of 90)
    desc: N('חיזוק: 60 שניות שבהן 60% מהנזק יורד מהמאנה במקום מהחיים (נקודת מאנה לכל נקודת נזק).', 'Buff: for 60 s, 60% of the damage you take comes off your mana instead of your health (a mana point a damage point).', 'Mejora: durante 60 s, el 60 % del daño que recibes sale del maná en vez de la salud (un punto de maná por punto de daño).') },
  { spec: 'WIZ-S-01-08', id: 'SKL-277', path: null, lvl: 38, tier: 1, cat: 'BUFF', types: ['buff'], power: 'signature', name: N('עליית הלחש', 'Spell Ascendant', 'Hechizo ascendente'),
    x: { mul: 2, hold: 30 }, // the next skill x2, cooldown 30 s: Roy's. PROPOSED the next DAMAGING cast only (one cast, all its blows and ticks; never a basic attack); TBD the charge waits 30 s
    e: { tgt: 'self', anim: 'rise', dur: .45, el: 'arcane', tags: ['buff'], cost: 20, hits: [] }, cdFixed: 30,
    desc: N('חיזוק: הכישור המזיק הבא עושה פי 2 נזק (כל פגיעותיו). הטעינה מחכה עד 30 שניות.', 'Buff: your next damaging skill deals double damage (all of its hits). The charge waits up to 30 s.', 'Mejora: tu siguiente habilidad de daño hace el doble (todos sus golpes). La carga espera hasta 30 s.') },
  // ================================================================================================ DAMAGE, job 2 (40-79)
  { spec: 'WIZ-D-02-01', id: 'SKL-278', path: 'damage', lvl: 40, tier: 2, cat: 'STRIKE', types: ['active', 'projectile'], power: 'intro', name: N('רומח השמש', 'Solar Lance', 'Lanza solar'),
    x: { basic: true, replaces: 'WIZ-S-01-01' }, // a larger, sharper fireball in Emberbolt's place as the normal attack: Roy's. PROPOSED one target and low mana, as Emberbolt
    e: { tgt: 'proj', range: 13, speed: 32, cap: 1, los: true, anim: 'fireball', dur: .4, el: 'fire', tags: ['magic', 'fire', 'projectile', 'single'], cost: 8,
      hits: [{ at: .18, beu: 2, travel: true }], budget: 2, // TBD 2.0 BEU (job 2's spammed attack), 13 m, cost 8
      desc: N('כדור אש גדול וחד כרומח אל מפלצת אחת. מחליף את בריח הגחלת כמתקפה הרגילה.', 'A larger fireball, sharp as a spear, at one monster. It takes Emberbolt\'s place as the normal attack.', 'Una bola de fuego mayor y afilada como una lanza a un monstruo. Ocupa el lugar de la Saeta de brasa como ataque normal.') } },
  { spec: 'WIZ-D-02-02', id: 'SKL-279', path: 'damage', lvl: 46, tier: 2, cat: 'STRIKE', types: ['active', 'lightning'], power: 'basic', name: N('רעם מפוצל', 'Forked Thunder', 'Trueno bifurcado'),
    e: { tgt: 'cone', range: 10, arc: 1.6, cap: 4, los: true, anim: 'thunder', dur: .6, el: 'lightning', tags: ['magic', 'lightning', 'chain'], cost: 26,
      hits: [{ at: .22, beu: 1.2 }, { at: .42, beu: 1.2 }], budget: 2.4, // four monsters, two ticks, blue, purple when empowered: Roy's. TBD 1.2 BEU a tick, 10 m ahead
      desc: N('ברק יוצא ישר מהשרביט אל עד 4 מפלצות: 2 פעימות נזק. כחול, וסגול כשהוא מועצם.', 'Lightning leaps straight from the wand to up to 4 monsters: 2 ticks of damage. Blue, and purple when empowered.', 'Un rayo salta de la varita a hasta 4 monstruos: 2 pulsos de daño. Azul, y morado cuando está potenciado.') } },
  { spec: 'WIZ-D-02-03', id: 'SKL-280', path: 'damage', lvl: 50, tier: 2, cat: 'BUFF', types: ['buff', 'party'], power: 'intermediate', name: N('עליית הכינוס', 'Conclave Ascendant', 'Ascenso del cónclave'),
    x: { mul: 2, hold: 30, r: 15 }, // Spell Ascendant's charge to every party member: Roy's. PROPOSED one charge each, never two (a second charge is refused while one waits); both skills stay castable. TBD 15 m, 30 s
    e: { tgt: 'self', anim: 'rise', dur: .55, el: 'arcane', tags: ['buff', 'party'], cost: 30, hits: [] }, cdFixed: 45, // TBD 45 s
    desc: N('חיזוק לכל החבורה (כולל הדמות): הכישור המזיק הבא של כל אחד עושה פי 2 נזק. טעינה אחת לכל אחד.', 'Buff for the whole party (you too): each one\'s next damaging skill deals double damage. One charge each.', 'Mejora para todo el grupo (tú también): la siguiente habilidad de daño de cada uno hace el doble. Una carga cada uno.') },
  { spec: 'WIZ-D-02-04', id: 'SKL-128', path: 'damage', lvl: 50, tier: 2, cat: 'MOBILITY', types: ['active', 'mobility'], power: 'intermediate', name: N('מעבר מסתורי', 'Arcane Transit', 'Tránsito arcano'),
    e: { tgt: 'dash', move: 6, width: 1, anim: 'dash', dur: .35, el: 'arcane', tags: ['movement', 'mobility'], iframes: .2, cost: 22, cd: 4, hits: [], // forward, no damage: Roy's. The other classes' move: 6 m (Windstep, Shadow Leap); 4 s (decisions.js MOBILITY_CD)
      desc: N('השתגרות ישרה קדימה, 6 מטרים: הגוף מתפרק לניצוצות כחולים ומתחבר מחדש. בלי נזק.', 'A straight teleport forward, 6 m: your body breaks into blue motes and forms again. No damage.', 'Un teletransporte recto hacia delante, 6 m: tu cuerpo se deshace en chispas azules y se recompone. Sin daño.') } },
  { spec: 'WIZ-D-02-05', id: 'SKL-281', path: 'damage', lvl: 55, tier: 2, cat: 'AOE', types: ['active', 'aoe'], power: 'advanced', name: N('מטר כוכבים', 'Astral Shower', 'Lluvia astral'),
    x: { r: 3, every: .35 }, // at the cursor in casting range, three ticks, four monsters: Roy's. TBD 12 m, a 3 m circle, .35 s apart
    e: { tgt: 'point', range: 12, radius: 3, cap: 4, anim: 'thunder', dur: .6, el: 'astral', tags: ['magic', 'aoe', 'astral'], cost: 30,
      hits: [{ at: .55, beu: .85, n: 3, every: .35 }], budget: 2.55, // TBD .85 BEU a tick
      desc: N('כוכבים נופלים במקום הסמן (עד 12 מטרים): 3 פעימות על עד 4 מפלצות.', 'Stars fall at the cursor (up to 12 m): 3 ticks on up to 4 monsters.', 'Caen estrellas en el cursor (hasta 12 m): 3 pulsos sobre hasta 4 monstruos.') } },
  { spec: 'WIZ-D-02-06', id: 'SKL-282', path: 'damage', lvl: 60, tier: 2, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'advanced_plus', name: N('מעבר ליסודות', 'Beyond the Elements', 'Más allá de los elementos'),
    x: { perLevel: .01 }, // +1% a level on every element that is not fire, water, earth or air: Roy's. PROPOSED every level gained AFTER it is learnt; the elements: CLASSICAL above
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'arcane', tags: ['passive'], cost: 0,
      desc: N('פסיבי: מרגע הלימוד, כל רמה חדשה מוסיפה 1% לנזק של כל יסוד מיוחד (לא אש, מים, אדמה או אוויר).', 'Passive: from the moment it is learnt, every new level adds 1% damage to every special element (not fire, water, earth or air).', 'Pasiva: desde que se aprende, cada nivel nuevo añade un 1 % de daño a todo elemento especial (no fuego, agua, tierra ni aire).') } },
  { spec: 'WIZ-D-02-07', id: 'SKL-283', path: 'damage', lvl: 70, tier: 2, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'expert', name: N('הדהוד קטלני', 'Critical Reprise', 'Reprise crítica'),
    x: { once: true }, // a critical attack resets its cooldown: Roy's. PROPOSED the cooldown of the skill that struck the critical, once a cast; never an ultimate's, the hour-long ones or the companions', never from a damage over time
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'arcane', tags: ['passive'], cost: 0,
      desc: N('פסיבי: כישור שפוגע פגיעה קטלנית מתאפס ומוכן שוב (פעם אחת לכל הטלה; לא אולטימייט).', 'Passive: a skill that lands a critical hit is ready again at once (once a cast; never an ultimate).', 'Pasiva: una habilidad que asesta un crítico queda lista de nuevo al instante (una vez por lanzamiento; nunca una definitiva).') } },
  { spec: 'WIZ-D-02-08', id: 'SKL-284', path: 'damage', lvl: 79, tier: 2, cat: 'ULTIMATE', types: ['active', 'ultimate'], power: 'ultimate', name: N('גשם הליוס', 'Rain of Helios', 'Lluvia de Helios'),
    x: { lift: 2.4, r: 6, every: .2 }, // airborne to the end, eight ticks, ten monsters, 30 s: Roy's. TBD 6 m round her, .2 s apart, 2.4 m up
    e: { tgt: 'self', radius: 6, cap: 10, los: false, anim: 'ult', dur: 2.4, el: 'fire', tags: ['magic', 'fire', 'aoe'], cost: 0,
      hits: [{ at: .6, beu: .45, n: 8, every: .2 }], budget: 3.6 }, cdFixed: 30, // TBD .45 BEU a tick (3.6: the job-2 ultimates' 3.2-4)
    desc: N('אולטימייט: הדמות מזנקת ונשארת באוויר ויורה אש אל הקרקע: 8 פעימות על עד 10 מפלצות.', 'Ultimate: you leap and stay in the air, firing down at the ground: 8 ticks on up to 10 monsters.', 'Definitiva: saltas, te quedas en el aire y disparas fuego al suelo: 8 pulsos sobre hasta 10 monstruos.') },
  // ================================================================================================ DAMAGE, job 3 (80-149)
  { spec: 'WIZ-D-03-01', id: 'SKL-285', path: 'damage', lvl: 80, tier: 3, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'intro', name: N('דיוק הכוכבים', 'Astral Precision', 'Precisión astral'),
    x: { perLevel: .001 }, // +0.1 percentage point of critical chance a level: Roy's. PROPOSED every level gained after it is learnt; the game's crit cap holds
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'astral', tags: ['passive'], cost: 0,
      desc: N('פסיבי: מרגע הלימוד, כל רמה חדשה מוסיפה 0.1% לסיכוי לפגיעה קטלנית.', 'Passive: from the moment it is learnt, every new level adds 0.1% critical chance.', 'Pasiva: desde que se aprende, cada nivel nuevo añade un 0,1 % de probabilidad de crítico.') } },
  { spec: 'WIZ-D-03-02', id: 'SKL-286', path: 'damage', lvl: 85, tier: 3, cat: 'CONTROL', types: ['active', 'debuff'], power: 'basic', name: N('שלשלאות טרטרוס', 'Chains of Tartarus', 'Cadenas del Tártaro'),
    x: { r: 9, dur: 5 }, // six monsters locked five seconds: Roy's. PROPOSED a boss is slowed instead (the core's hard-control rule), never locked. TBD 9 m round her
    e: { tgt: 'self', radius: 9, cap: 6, los: true, anim: 'gaze', dur: .55, el: 'shadow', tags: ['magic', 'control'], cost: 34, hits: [] }, cdFixed: 25, // TBD 25 s
    desc: N('שלשלאות כבולות את רגלי עד 6 מפלצות ל-5 שניות: הן לא זזות (בוס רק מואט).', 'Chains lock the feet of up to 6 monsters for 5 s: they cannot move (a boss is only slowed).', 'Unas cadenas atan los pies de hasta 6 monstruos durante 5 s: no pueden moverse (un jefe solo se ralentiza).') },
  { spec: 'WIZ-D-03-03', id: 'SKL-287', path: 'damage', lvl: 90, tier: 3, cat: 'AOE', types: ['active', 'aoe'], power: 'intermediate', name: N('טבעת האוקיינוס', 'Oceanic Ring', 'Anillo oceánico'),
    x: { r: 6, every: .3 }, // 360 degrees, three ticks: Roy's. TBD 6 m, 8 monsters, .3 s apart
    e: { tgt: 'around', radius: 6, cap: 8, los: true, anim: 'wave', dur: .7, el: 'water', tags: ['magic', 'water', 'aoe'], cost: 38,
      hits: [{ at: .3, beu: 1.2, n: 3, every: .3 }], budget: 3.6, // TBD 1.2 BEU a tick
      desc: N('גל מים מתפשט לכל הכיוונים: 3 טבעות, 3 פעימות על עד 8 מפלצות.', 'A wave of water spreads in every direction: 3 rings, 3 ticks on up to 8 monsters.', 'Una ola de agua se extiende en todas direcciones: 3 anillos, 3 pulsos sobre hasta 8 monstruos.') } },
  { spec: 'WIZ-D-03-04', id: 'SKL-288', path: 'damage', lvl: 90, tier: 3, cat: 'CONTROL', types: ['active'], power: 'advanced', name: N('קו הגירוש', 'Line of Exile', 'Línea del destierro'),
    x: { ahead: 1.5, w: 8, depth: 6, push: 5 }, // a line across the front that widens and pushes the monsters before her away: Roy's. TBD 8 m wide, 6 m deep, 5 m of push; PROPOSED no damage (the document gives none); a boss never moved
    e: { tgt: 'self', anim: 'wave', dur: .6, el: 'arcane', tags: ['magic', 'control'], cost: 30, hits: [] }, cdFixed: 15, // TBD 15 s
    desc: N('קו אור נמתח לרוחב מול הדמות, מתרחב ודוחף את המפלצות שלפניה 5 מטרים אחורה.', 'A line of light stretches across in front of you, widens and pushes the monsters before you 5 m back.', 'Una línea de luz se extiende ante ti, se ensancha y empuja 5 m atrás a los monstruos de delante.') },
  { spec: 'WIZ-D-03-05', id: 'SKL-289', path: 'damage', lvl: 100, tier: 3, cat: 'SUMMON', types: ['active', 'summon'], power: 'advanced_plus', name: N('עוף החול של השמש', 'Phoenix of the Sun', 'Fénix del sol'),
    x: { pet: 'phoenix', dur: 180, every: 1.6, beu: .9, seek: 14, hover: 3, speed: 12 }, // a phoenix that attacks on its own around her: Roy's. TBD 3 minutes, a strike every 1.6 s of .9 BEU, 14 m
    e: { tgt: 'self', anim: 'summon', dur: .8, el: 'fire', tags: ['summon', 'fire'], cost: 40, hits: [] }, cdFixed: 45, // TBD 45 s (a recast replaces it)
    desc: N('עוף חול מלווה את הדמות 3 דקות ותוקף לבד מפלצות סביבה.', 'A phoenix flies with you for 3 minutes and attacks monsters around you on its own.', 'Un fénix vuela contigo 3 minutos y ataca solo a los monstruos de alrededor.') },
  { spec: 'WIZ-D-03-06', id: 'SKL-290', path: 'damage', lvl: 120, tier: 3, cat: 'BUFF', types: ['buff'], power: 'expert', name: N('אש השמש המשולשת', 'Triple Sunfire', 'Triple fuego solar'),
    x: { dur: 30, ticks: 3, tickK: .6 }, // the phoenix's strikes stronger, three ticks instead of one: Roy's. PROPOSED a timed buff (it is cast); TBD 30 s, each tick .6 of a strike (1.8x the strike in all)
    e: { tgt: 'self', anim: 'rise', dur: .5, el: 'fire', tags: ['buff', 'summon'], cost: 34, hits: [] }, cdFixed: 60, // TBD 60 s
    desc: N('חיזוק לעוף החול ל-30 שניות: כל מתקפה שלו חזקה יותר ופוגעת 3 פעמים במקום אחת.', 'Buff on the phoenix for 30 s: each of its attacks is stronger and hits 3 times instead of once.', 'Mejora del fénix durante 30 s: cada ataque suyo es más fuerte y golpea 3 veces en vez de una.') },
  { spec: 'WIZ-D-03-07', id: 'SKL-291', path: 'damage', lvl: 140, tier: 3, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'signature', name: N('גחלים חיות', 'Living Embers', 'Brasas vivas'),
    x: { dot: { kind: 'burn', n: 3, every: 1, beu: .12, rule: 'refresh', max: 1 } }, // while the phoenix lives her attacks burn: Roy's. TBD 3 ticks of .12 BEU, refreshed, one burn a foe; PROPOSED the dragon carries it too
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'fire', tags: ['passive'], cost: 0,
      desc: N('פסיבי: כל עוד עוף החול (או הדרקון) חי, המתקפות של הדמות מציתות את המפלצת: נזק אש מתמשך.', 'Passive: while the phoenix (or the dragon) lives, your attacks set the monster burning: fire damage over time.', 'Pasiva: mientras el fénix (o el dragón) vive, tus ataques prenden al monstruo: daño de fuego continuo.') } },
  { spec: 'WIZ-D-03-08', id: 'SKL-292', path: 'damage', lvl: 148, tier: 3, cat: 'ULTIMATE', types: ['active', 'ultimate'], power: 'ultimate', name: N('התעלות עוף החול', 'Phoenix Apotheosis', 'Apoteosis del fénix'),
    x: { r: 7, every: .15, charges: 3, gap: .8, window: 20, lift: 1.4 }, // the phoenix as her mount, twelve ticks, all critical, three casts in a row: Roy's. PROPOSED three casts, then the cooldown (from the third, or 20 s after the first); the dragon may carry her too
    e: { tgt: 'self', radius: 7, cap: 10, los: false, anim: 'ult', dur: 2.3, el: 'fire', tags: ['magic', 'fire', 'aoe'], cost: 0,
      hits: [{ at: .55, beu: .22, n: 12, every: .15, crit: true }], budget: 12 * .22 * CRIT }, cdFixed: 120, // TBD .22 BEU a tick (4.62 with the criticals), 120 s after the third
    desc: N('אולטימייט: עוף החול נכנס מתחת לדמות והם יוצרים להבה עצומה עם ניצוצות סגולים וירוקים: 12 פעימות, כולן קטלניות. אפשר 3 פעמים ברצף.', 'Ultimate: the phoenix comes under you and together you make an immense flame with purple and green sparks: 12 ticks, all critical. Usable 3 times in a row.', 'Definitiva: el fénix se pone bajo ti y juntos crean una llama inmensa con chispas moradas y verdes: 12 pulsos, todos críticos. Se puede usar 3 veces seguidas.') },
  // ================================================================================================ DAMAGE, job 4 (150-199)
  { spec: 'WIZ-D-04-01', id: 'SKL-293', path: 'damage', lvl: 150, tier: 4, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'intro', name: N('טרף כפול', 'Twin Prey', 'Presa doble'),
    x: { n: 2 }, // the companion attacks two monsters at once: Roy's. PROPOSED the dragon too; a lone monster takes one strike, never two
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'fire', tags: ['passive'], cost: 0,
      desc: N('פסיבי: המלווה (עוף החול או הדרקון) תוקף שתי מפלצות בבת אחת.', 'Passive: your companion (the phoenix or the dragon) attacks two monsters at once.', 'Pasiva: tu compañero (el fénix o el dragón) ataca a dos monstruos a la vez.') } },
  { spec: 'WIZ-D-04-02', id: 'SKL-294', path: 'damage', lvl: 155, tier: 4, cat: 'BUFF', types: ['buff', 'defensive'], power: 'basic', name: N('מקדש האבן', 'Stone Sanctuary', 'Santuario de piedra'),
    x: { dur: 5, scale: 1.3, hp: .3, mp: .3 }, // 30% larger, stone, no act, no damage, 30% HP and mana, any action ends it: Roy's. PROPOSED the 30% comes evenly over the 5 s (a part when cut short)
    e: { tgt: 'self', anim: 'aegis', dur: .5, el: 'earth', tags: ['buff', 'defense'], cost: 40, hits: [] }, cdFixed: 60, // TBD 60 s
    desc: N('הדמות גדלה ב-30% והופכת לאבן ל-5 שניות: אין נזק, אין פעולה, ו-30% מהחיים ומהמאנה חוזרים. כל פעולה מפסיקה את זה.', 'You grow 30% and turn to stone for 5 s: no damage, no action, and 30% of your health and mana return. Any action ends it.', 'Creces un 30 % y te vuelves piedra 5 s: ningún daño, ninguna acción, y recuperas el 30 % de salud y maná. Cualquier acción lo termina.') },
  { spec: 'WIZ-D-04-03', id: 'SKL-295', path: 'damage', lvl: 165, tier: 4, cat: 'AOE', types: ['active', 'aoe'], power: 'intermediate', name: N('כתב החורבן', 'Calligraphy of Ruin', 'Caligrafía de la ruina'),
    x: { r: 6.5, draw: .7, every: .16 }, // a line drawn round her, then cast outward: six ticks, eight monsters: Roy's. TBD 6.5 m, the drawing .7 s
    e: { tgt: 'around', radius: 6.5, cap: 8, los: true, anim: 'prophecy', dur: 1.5, el: 'ink', tags: ['magic', 'ink', 'aoe'], cost: 48,
      hits: [{ at: .8, beu: .75, n: 6, every: .16 }], budget: 4.5, // TBD .75 BEU a tick
      desc: N('קו דיו משתולל נמתח סביב הדמות ונזרק החוצה: 6 פעימות על עד 8 מפלצות.', 'A wild line of ink is drawn round you and flung outward: 6 ticks on up to 8 monsters.', 'Una línea de tinta salvaje se traza a tu alrededor y sale despedida: 6 pulsos sobre hasta 8 monstruos.') } },
  { spec: 'WIZ-D-04-04', id: 'SKL-296', path: 'damage', lvl: 175, tier: 4, cat: 'STRIKE', types: ['active', 'basic'], power: 'advanced', name: N('מטח המכחול', 'Brushstroke Barrage', 'Andanada de pincel'),
    x: { basic: true, replaces: 'WIZ-D-02-01' }, // a painted stroke, the normal attack, up to four monsters, spammable, another palette with the special-element strengthening: Roy's. PROPOSED the palette changes while Beyond the Elements is hers (the strengthening Roy names)
    e: { tgt: 'cone', range: 7, arc: 1.3, cap: 4, los: true, anim: 'sweep', dur: .4, el: 'ink', tags: ['magic', 'ink', 'aoe'], cost: 9,
      hits: [{ at: .16, beu: 2.6 }], budget: 2.6, // TBD 2.6 BEU, a 7 m stroke ahead, cost 9
      desc: N('משיכת מכחול צבועה אל עד 4 מפלצות. המתקפה הרגילה; עם "מעבר ליסודות" צבעיה משתנים.', 'A painted brushstroke at up to 4 monsters. Your normal attack; with Beyond the Elements its colours change.', 'Un trazo de pincel pintado contra hasta 4 monstruos. Tu ataque normal; con Más allá de los elementos cambia de color.') } },
  { spec: 'WIZ-D-04-05', id: 'SKL-297', path: 'damage', lvl: 185, tier: 4, cat: 'CONTROL', types: ['active', 'debuff'], power: 'advanced_plus', name: N('גזר דין הגורגונה', "Gorgon's Verdict", 'Veredicto de la gorgona'),
    x: { dur: 5 }, // every visible monster stone for five seconds: Roy's. PROPOSED visible = VIS_R round her; a boss is slowed (the game's own petrify rule), never stoned
    e: { tgt: 'self', radius: VIS_R, anim: 'gaze', dur: .8, el: 'earth', tags: ['magic', 'control'], cost: 50, hits: [] }, cdFixed: 60, // TBD 60 s
    desc: N('נחשים נזרקים לאוויר: כל מפלצת שנראית (עד 22 מטרים) הופכת לאבן ל-5 שניות.', 'Snakes are flung into the air: every visible monster (up to 22 m) turns to stone for 5 s.', 'Lanzas serpientes al aire: todo monstruo visible (hasta 22 m) se vuelve piedra 5 s.') },
  { spec: 'WIZ-D-04-06', id: 'SKL-298', path: 'damage', lvl: 190, tier: 4, cat: 'ULTIMATE', types: ['active', 'ultimate'], power: 'ultimate', name: N('בד השכחה', 'Canvas of Oblivion', 'Lienzo del olvido'),
    x: { per: .01, max: .5, at: 1.1 }, // every visible monster at or under her level dies in one hit; above it 1% less a level, 50% at most: Roy's. PROPOSED the threshold is her level now; a boss is never executed (it takes the blow)
    e: { tgt: 'self', radius: VIS_R, cap: 99, los: false, anim: 'ult', dur: 1.6, el: 'ink', tags: ['magic', 'ink', 'execute'], cost: 0,
      hits: [{ at: 1.1, beu: 6 }], budget: 6 }, cdFixed: 120, // TBD 6 BEU on a monster above her level (before the 1%-a-level cut), 120 s
    desc: N('אולטימייט: בד ציור נפרש מתחת לכל מפלצת שנראית: עד רמת הדמות היא נבלעת ומתה במכה אחת; מעליה, 1% פחות נזק לכל רמה (עד 50%).', 'Ultimate: a canvas opens under every visible monster: up to your level it sinks and dies in one hit; above it, 1% less damage a level (50% at most).', 'Definitiva: un lienzo se abre bajo cada monstruo visible: hasta tu nivel se hunde y muere de un golpe; por encima, un 1 % menos de daño por nivel (50 % como máximo).') },
  // ================================================================================================ DAMAGE, job 5 (200-250)
  { spec: 'WIZ-D-05-01', id: 'SKL-299', path: 'damage', lvl: 200, tier: 5, cat: 'SUMMON', types: ['active', 'summon'], power: 'signature', name: N('דרקון הארבעה', 'Drakon of the Four', 'Drakon de los cuatro'),
    x: { pet: 'dragon', dur: 300, every: 1.5, beu: 1.6, seek: 16, hover: 3.6, speed: 13, colors: ['green', 'yellow', 'red', 'blue'] }, // the phoenix's place, random green / yellow / red / blue, blue lightning, yellow light, red sun, green earth: Roy's. PROPOSED rolled ONCE by the server, equal odds, hers for good. TBD 5 minutes, 1.6 BEU every 1.5 s
    e: { tgt: 'self', anim: 'summon', dur: 1.1, el: 'fire', tags: ['summon'], cost: 60, hits: [] }, cdFixed: 60, // TBD 60 s
    desc: N('דרקון גדול תופס את מקום עוף החול ל-5 דקות. צבעו נקבע פעם אחת: כחול (ברק), צהוב (אור), אדום (שמש) או ירוק (אדמה), ומתקפותיו בהתאם.', 'A large dragon takes the phoenix\'s place for 5 minutes. Its colour is set once: blue (lightning), yellow (light), red (sun) or green (earth), and its attacks follow it.', 'Un gran dragón ocupa el lugar del fénix 5 minutos. Su color se fija una vez: azul (rayo), amarillo (luz), rojo (sol) o verde (tierra), y sus ataques lo siguen.') },
  { spec: 'WIZ-D-05-02', id: 'SKL-300', path: 'damage', lvl: 250, tier: 5, cat: 'SUMMON', types: ['active', 'summon'], power: 'ultimate', name: N('דרקון הליקוי', 'Eclipse Drakon', 'Drakon del eclipse'),
    x: { pet: 'dragon', dur: 300, mul: 2.5 }, // the dragon black with its own colour, the same attacks, much stronger: Roy's. PROPOSED cast: the dragon evolves (or comes evolved) for its 5 minutes; the colour is never rolled again. TBD x2.5
    e: { tgt: 'self', anim: 'summon', dur: 1.3, el: 'void', tags: ['summon'], cost: 70, hits: [] }, cdFixed: 60, // TBD 60 s
    desc: N('הדרקון מתפתח לשחור עם הצבע שלו: אותן מתקפות, מראה אפל ונזק חזק פי 2.5, ל-5 דקות.', 'The dragon evolves to black with its own colour: the same attacks, a dark look and 2.5x the damage, for 5 minutes.', 'El dragón evoluciona a negro con su color: los mismos ataques, un aspecto oscuro y 2,5 veces el daño, durante 5 minutos.') },
  // ================================================================================================ SUPPORT, job 2 (40-79)
  { spec: 'WIZ-H-02-01', id: 'SKL-301', path: 'support', lvl: 40, tier: 2, cat: 'HEAL', types: ['active', 'heal'], power: 'intro', name: N('חסדי הסטיה', 'Mercy of Hestia', 'Merced de Hestia'),
    x: { pct: .05 }, // a self-heal of 5%: Roy's. PROPOSED 5% of her MAX health, never above it
    e: { tgt: 'self', anim: 'heal', dur: .45, el: 'light', tags: ['heal'], cost: 20, hits: [], heal: { pct: .05 } }, cdFixed: 8, // TBD 8 s
    desc: N('ריפוי עצמי: 5% מהחיים המרביים.', 'Self-heal: 5% of your max health.', 'Autocuración: el 5 % de tu salud máxima.') },
  { spec: 'WIZ-H-02-02', id: 'SKL-302', path: 'support', lvl: 46, tier: 2, cat: 'STRIKE', types: ['active', 'chain'], power: 'basic', name: N('קרן הצליין', "Pilgrim's Ray", 'Rayo del peregrino'),
    x: { bounce: 7, hop: .12 }, // light that bounces between up to four monsters: Roy's. TBD 7 m a hop
    e: { tgt: 'self', range: 11, cap: 4, los: true, anim: 'cast', dur: .5, el: 'light', tags: ['magic', 'light', 'chain'], cost: 24,
      hits: [{ at: .22, beu: 2.2 }], budget: 2.2, // TBD 2.2 BEU on each
      desc: N('קרן אור קופצת בין עד 4 מפלצות שונות.', 'A ray of light bounces between up to 4 different monsters.', 'Un rayo de luz rebota entre hasta 4 monstruos distintos.') } },
  { spec: 'WIZ-H-02-03', id: 'SKL-303', path: 'support', lvl: 50, tier: 2, cat: 'STRIKE', types: ['active', 'projectile'], power: 'intermediate', name: N('בריח הזוהר', 'Lucent Bolt', 'Saeta lúcida'),
    x: { basic: true, replaces: 'WIZ-S-01-01' }, // a sharp sphere of light, the normal attack, two ticks: Roy's
    e: { tgt: 'proj', range: 13, speed: 28, cap: 1, los: true, anim: 'fireball', dur: .4, el: 'light', tags: ['magic', 'light', 'projectile', 'single'], cost: 8,
      hits: [{ at: .18, beu: 1, travel: true }, { at: .3, beu: 1, travel: true }], budget: 2, // TBD 1.0 BEU a tick (2.0: Solar Lance's), one monster
      desc: N('כדור אור חד: 2 פעימות על מפלצת אחת. מחליף את בריח הגחלת כמתקפה הרגילה.', 'A sharp sphere of light: 2 ticks on one monster. It takes Emberbolt\'s place as the normal attack.', 'Una esfera de luz afilada: 2 pulsos sobre un monstruo. Ocupa el lugar de la Saeta de brasa como ataque normal.') } },
  { spec: 'WIZ-H-02-04', id: 'SKL-160', path: 'support', lvl: 50, tier: 2, cat: 'MOBILITY', types: ['active', 'mobility'], power: 'intermediate', name: N('מעבר האור', 'Luminous Transit', 'Tránsito luminoso'),
    e: { tgt: 'dash', move: 6, width: 1, anim: 'dash', dur: .35, el: 'light', tags: ['movement', 'mobility'], iframes: .2, cost: 22, cd: 4, hits: [], // forward, as light, no damage: Roy's. 6 m, 4 s: Arcane Transit's
      desc: N('השתגרות ישרה קדימה כאור, 6 מטרים: הדמות נדחסת לפס זהוב ומופיעה מחדש. בלי נזק.', 'A straight teleport forward as light, 6 m: you shrink into a golden streak and appear again. No damage.', 'Un teletransporte recto hacia delante como luz, 6 m: te comprimes en una estela dorada y reapareces. Sin daño.') } },
  { spec: 'WIZ-H-02-05', id: 'SKL-304', path: 'support', lvl: 55, tier: 2, cat: 'AOE', types: ['active', 'aoe'], power: 'advanced', name: N('שורשי גאיה', 'Roots of Gaia', 'Raíces de Gea'),
    x: { r: 3.5, branches: 5, every: .3 }, // branches out of the ground that strike several times: Roy's. TBD 5 branches, 3 ticks, 5 monsters, a 3.5 m circle 10 m ahead
    e: { tgt: 'point', range: 10, radius: 3.5, cap: 5, anim: 'quake', dur: .6, el: 'earth', tags: ['magic', 'earth', 'aoe'], cost: 30,
      hits: [{ at: .45, beu: .8, n: 3, every: .3 }], budget: 2.4, // TBD .8 BEU a tick
      desc: N('ענפים מזנקים מהאדמה ומכים כמה פעמים: 3 פעימות על עד 5 מפלצות.', 'Branches burst from the ground and strike several times: 3 ticks on up to 5 monsters.', 'Unas ramas brotan del suelo y golpean varias veces: 3 pulsos sobre hasta 5 monstruos.') } },
  { spec: 'WIZ-H-02-06', id: 'SKL-305', path: 'support', lvl: 60, tier: 2, cat: 'BUFF', types: ['buff', 'party'], power: 'advanced_plus', name: N('מגן הרעות', 'Aegis of the Fellowship', 'Égida de la hermandad'),
    x: { guard: .2, dur: 30, r: 15 }, // all the party +20% defense: Roy's. PROPOSED 20% of each one's own defense stat (her guard), not 20% less damage. TBD 30 s, 15 m
    e: { tgt: 'self', anim: 'aegis', dur: .5, el: 'light', tags: ['buff', 'party', 'defense'], cost: 30, hits: [] }, cdFixed: 60, // TBD 60 s
    desc: N('חיזוק לכל החבורה: ההגנה של כל אחד עולה ב-20% למשך 30 שניות.', 'Buff for the whole party: everyone\'s defense rises by 20% for 30 s.', 'Mejora para todo el grupo: la defensa de cada uno sube un 20 % durante 30 s.') },
  { spec: 'WIZ-H-02-07', id: 'SKL-306', path: 'support', lvl: 70, tier: 2, cat: 'BUFF', types: ['buff', 'party'], power: 'expert', name: N('חסכון האתר', 'Aether Economy', 'Economía del éter'),
    x: { mana: .8, dur: 60, r: 15 }, // all the party pay 80% of the mana: Roy's. PROPOSED 80% of the normal cost (20% back the moment a skill is cast). TBD 60 s, 15 m
    e: { tgt: 'self', anim: 'rise', dur: .5, el: 'arcane', tags: ['buff', 'party'], cost: 30, hits: [] }, cdFixed: 90, // TBD 90 s
    desc: N('חיזוק לכל החבורה: הכישורים עולים 80% מהמאנה הרגילה למשך 60 שניות.', 'Buff for the whole party: skills cost 80% of their usual mana for 60 s.', 'Mejora para todo el grupo: las habilidades cuestan el 80 % de su maná habitual durante 60 s.') },
  { spec: 'WIZ-H-02-08', id: 'SKL-307', path: 'support', lvl: 79, tier: 2, cat: 'ULTIMATE', types: ['active', 'ultimate'], power: 'ultimate', name: N('מעגל הרחמים', 'Circle of Mercy', 'Círculo de la misericordia'),
    x: { to: .9, r: 18 }, // all the party healed to 90%: Roy's. PROPOSED heal TO 90% (never lower one above it); no one fallen is raised. TBD 18 m
    e: { tgt: 'self', anim: 'ult', dur: 1.2, el: 'light', tags: ['heal', 'party'], cost: 0, hits: [], heal: { to: .9 } }, cdFixed: 90, // TBD 90 s
    desc: N('אולטימייט: מעגל זהוב נפרש וכל החבורה מתרפאת עד 90% מהחיים (מי שמעל לא נפגע).', 'Ultimate: a golden circle unfurls and the whole party heals up to 90% of their health (no one above it is touched).', 'Definitiva: un círculo dorado se despliega y todo el grupo se cura hasta el 90 % de su salud (a quien esté por encima no le pasa nada).') },
  // ================================================================================================ SUPPORT, job 3 (80-149)
  { spec: 'WIZ-H-03-01', id: 'SKL-308', path: 'support', lvl: 80, tier: 3, cat: 'STRIKE', types: ['active', 'projectile'], power: 'intro', name: N('קשת האור של אפולו', "Apollo's Lightbow", 'Arco de luz de Apolo'),
    x: { basic: true, replaces: 'WIZ-H-02-03' }, // the wand held as a bow, a light arrow through up to three monsters, the normal attack, low mana: Roy's (no new weapon)
    e: { tgt: 'line', range: 16, width: 1.2, cap: 3, los: true, anim: 'throw', dur: .45, el: 'light', tags: ['magic', 'light', 'projectile', 'pierce'], cost: 8,
      hits: [{ at: .26, beu: 2.6 }], budget: 2.6, // TBD 2.6 BEU, 16 m
      desc: N('השרביט נאחז כקשת וחץ אור חודר דרך עד 3 מפלצות בשורה. המתקפה הרגילה; מאנה נמוכה.', 'The wand is held like a bow and a light arrow pierces up to 3 monsters in a row. Your normal attack; low mana.', 'Sostienes la varita como un arco y una flecha de luz atraviesa hasta 3 monstruos en fila. Tu ataque normal; poco maná.') } },
  { spec: 'WIZ-H-03-02', id: 'SKL-309', path: 'support', lvl: 85, tier: 3, cat: 'BUFF', types: ['buff', 'zone'], power: 'basic', name: N('עץ ההתחדשות', 'Tree of Renewal', 'Árbol de la renovación'),
    x: { dur: 300, r: 6, regen: .8 }, // a glowing tree, 80% health regeneration near it, five minutes: Roy's. PROPOSED +80% of her existing regeneration, only while she stands near it (her party too). TBD 6 m
    e: { tgt: 'self', anim: 'summon', dur: .7, el: 'earth', tags: ['buff', 'heal', 'zone'], cost: 34, hits: [] }, cdFixed: 300, // TBD 300 s (one tree at a time)
    desc: N('עץ זוהר צומח ל-5 דקות: מי שעומד לידו (עד 6 מטרים) מקבל 80% יותר התחדשות חיים.', 'A glowing tree grows for 5 minutes: anyone standing near it (within 6 m) regenerates health 80% faster.', 'Crece un árbol luminoso durante 5 minutos: quien esté cerca (a 6 m) regenera salud un 80 % más rápido.') },
  { spec: 'WIZ-H-03-03', id: 'SKL-310', path: 'support', lvl: 90, tier: 3, cat: 'MOBILITY', types: ['active', 'party'], power: 'intermediate', name: N('שער הרמס', 'Waygate of Hermes', 'Portal de Hermes'),
    x: { dur: 120, r: 1.3, ahead: 2 }, // a portal for her and the party to the nearest city and back to where it opened, two minutes: Roy's. PROPOSED only in the open world (never a realm, a room or an instance); the return is bound to the opening point
    e: { tgt: 'self', anim: 'summon', dur: .8, el: 'light', tags: ['portal', 'party'], cost: 40, hits: [] }, cdFixed: 300, // TBD 300 s
    desc: N('נפתח שער לעיר הקרובה ושער חזרה לנקודת הפתיחה, לדמות ולחבורה, למשך 2 דקות.', 'A gate opens to the nearest city, and a gate back to where it opened, for you and your party, for 2 minutes.', 'Se abre un portal a la ciudad más cercana, y otro de vuelta al punto de apertura, para ti y tu grupo, durante 2 minutos.') },
  { spec: 'WIZ-H-03-04', id: 'SKL-311', path: 'support', lvl: 90, tier: 3, cat: 'BUFF', types: ['buff', 'defensive'], power: 'advanced', name: N('היפוך האתר', 'Aether Transposition', 'Transposición del éter'),
    x: { share: .8, dur: 30, rate: 1 }, // 80% of the damage to mana: Roy's. PROPOSED it takes the 60% shield's place while it holds (never 60 + 80); 1 mana a point, the rest on HP. TBD 30 s
    e: { tgt: 'self', anim: 'aegis', dur: .5, el: 'arcane', tags: ['buff', 'shield'], cost: 30, hits: [] }, cdFixed: 90, // TBD 90 s
    desc: N('חיזוק: 30 שניות שבהן 80% מהנזק יורד מהמאנה במקום מהחיים (במקום המגן של 60%, לא בנוסף).', 'Buff: for 30 s, 80% of the damage comes off your mana instead of your health (in place of the 60% shield, not added to it).', 'Mejora: durante 30 s, el 80 % del daño sale del maná en vez de la salud (en lugar del escudo del 60 %, no sumado).') },
  { spec: 'WIZ-H-03-05', id: 'SKL-312', path: 'support', lvl: 100, tier: 3, cat: 'BUFF', types: ['buff', 'party'], power: 'advanced_plus', name: N('משא אטלס', 'Burden of Atlas', 'Carga de Atlas'),
    x: { party: .9, self: 1.2, dur: 30, r: 15 }, // the party takes 10% less, she 20% more: Roy's. PROPOSED she takes x1.2 only (not x1.08). TBD 30 s, 15 m
    e: { tgt: 'self', anim: 'aegis', dur: .55, el: 'earth', tags: ['buff', 'party', 'defense'], cost: 34, hits: [] }, cdFixed: 60, // TBD 60 s
    desc: N('30 שניות: כל החבורה סופגת 10% פחות נזק, והדמות סופגת 20% יותר.', 'For 30 s: the whole party takes 10% less damage, and you take 20% more.', 'Durante 30 s: todo el grupo recibe un 10 % menos de daño, y tú un 20 % más.') },
  { spec: 'WIZ-H-03-06', id: 'SKL-313', path: 'support', lvl: 120, tier: 3, cat: 'SUMMON', types: ['active', 'summon'], power: 'expert', name: N('שומר החורש', 'Guardian of the Grove', 'Guardián de la arboleda'),
    x: { pet: 'guardian', dur: 90, every: 1.6, beu: 1.6, guard: 6, scale: 3, speed: 5 }, // a tree creature three times her size that attacks anything coming near her: Roy's. TBD 90 s, 1.6 BEU every 1.6 s on a monster within 6 m of her
    e: { tgt: 'self', anim: 'summon', dur: .9, el: 'earth', tags: ['summon', 'earth'], cost: 44, hits: [] }, cdFixed: 60, // TBD 60 s
    desc: N('יצור עץ גדול פי 3 מהדמות שומר עליה 90 שניות ותוקף כל מפלצת שמתקרבת אליה.', 'A tree creature three times your size guards you for 90 s and strikes any monster that comes near you.', 'Una criatura de árbol tres veces tu tamaño te protege 90 s y golpea a cualquier monstruo que se acerque.') },
  { spec: 'WIZ-H-03-07', id: 'SKL-314', path: 'support', lvl: 140, tier: 3, cat: 'BUFF', types: ['buff', 'summon'], power: 'signature', name: N('מהירות הירק', 'Verdant Swiftness', 'Presteza verde'),
    x: { dur: 20, speed: 1.6 }, // the tree creature faster: Roy's. PROPOSED both its walk and its strikes x1.6. TBD 20 s
    e: { tgt: 'self', anim: 'rise', dur: .45, el: 'earth', tags: ['buff', 'summon'], cost: 30, hits: [] }, cdFixed: 40, // TBD 40 s
    desc: N('חיזוק לשומר החורש ל-20 שניות: הוא זז ותוקף מהר פי 1.6.', 'Buff on the Guardian of the Grove for 20 s: it moves and strikes 1.6x faster.', 'Mejora del Guardián de la arboleda durante 20 s: se mueve y golpea 1,6 veces más rápido.') },
  { spec: 'WIZ-H-03-08', id: 'SKL-315', path: 'support', lvl: 148, tier: 3, cat: 'ULTIMATE', types: ['active', 'ultimate'], power: 'ultimate', name: N('עץ העולם של הרחמים', 'Worldtree of Mercy', 'Árbol del mundo de la misericordia'),
    x: { dur: 12, r: 9, every: 1, pct: .08 }, // a large see-through tree raining light, very high healing: Roy's. TBD 12 s, 9 m, 8% of max health a second (96% in all) on her, the party and the escorted figures in it
    e: { tgt: 'self', anim: 'ult', dur: 1.2, el: 'light', tags: ['heal', 'party', 'zone'], cost: 0, hits: [], heal: { pct: .08 } }, cdFixed: 120, // TBD 120 s
    desc: N('אולטימייט: עץ ענק ושקוף מגשים אור 12 שניות: כל מי שתחתיו (עד 9 מטרים) מתרפא 8% מהחיים בכל שנייה.', 'Ultimate: a huge see-through tree rains light for 12 s: everyone under it (within 9 m) heals 8% of their health every second.', 'Definitiva: un árbol inmenso y transparente llueve luz 12 s: todos bajo él (a 9 m) se curan el 8 % de su salud cada segundo.') },
  // ================================================================================================ SUPPORT, job 4 (150-199)
  { spec: 'WIZ-H-04-01', id: 'SKL-316', path: 'support', lvl: 150, tier: 4, cat: 'BUFF', types: ['buff', 'party'], power: 'intro', name: N('נשימת איאולוס', 'Breath of Aeolus', 'Aliento de Eolo'),
    x: { pct: .3, dur: 6, r: 15 }, // a tornado round the party, 30% mana over time: Roy's. PROPOSED 30% of max mana in all over the time. TBD 6 s, 15 m
    e: { tgt: 'self', anim: 'wave', dur: .55, el: 'wind', tags: ['buff', 'party', 'mana'], cost: 0, hits: [] }, cdFixed: 60, // TBD 60 s, no mana cost (it gives mana)
    desc: N('סופה קטנה עוטפת את כל החבורה ומחזירה 30% מהמאנה המרבית לאורך 6 שניות.', 'A small tornado wraps the whole party and restores 30% of max mana over 6 s.', 'Un pequeño tornado envuelve a todo el grupo y devuelve el 30 % del maná máximo en 6 s.') },
  { spec: 'WIZ-H-04-02', id: 'SKL-317', path: 'support', lvl: 155, tier: 4, cat: 'BUFF', types: ['buff', 'party'], power: 'basic', name: N('ברכת המוזות', 'Blessing of the Muses', 'Bendición de las musas'),
    x: { exp: 1, dur: 900, r: 15 }, // all the party double EXP for 15 minutes, cooldown one hour: Roy's. PROPOSED one EXP boon at a time (the stronger stays: the archer's +5% / +10% never adds to it); the hour is the SERVER's, from the cast. TBD 15 m
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'light', tags: ['buff', 'party', 'exp'], cost: 50, hits: [] }, cdFixed: 3600,
    desc: N('חיזוק לכל החבורה: פי 2 נקודות ניסיון למשך 15 דקות. פעם בשעה.', 'Buff for the whole party: double EXP for 15 minutes. Once an hour.', 'Mejora para todo el grupo: el doble de EXP durante 15 minutos. Una vez por hora.') },
  { spec: 'WIZ-H-04-03', id: 'SKL-318', path: 'support', lvl: 165, tier: 4, cat: 'AOE', types: ['active', 'aoe'], power: 'intermediate', name: N('ירידה שמימית', 'Celestial Descent', 'Descenso celestial'),
    x: { lift: 2.2, r: 7, every: .2 }, // airborne, both hands up, rays of light on the monsters around: eight ticks: Roy's. TBD 7 m, 10 monsters, 2.2 m up
    e: { tgt: 'self', radius: 7, cap: 10, los: false, anim: 'prophecy', dur: 2.3, el: 'light', tags: ['magic', 'light', 'aoe'], cost: 50,
      hits: [{ at: .6, beu: .6, n: 8, every: .2 }], budget: 4.8, // TBD .6 BEU a tick
      desc: N('הדמות מתרוממת, מרימה ידיים, וקרני אור יורדות על המפלצות סביבה: 8 פעימות על עד 10.', 'You rise, raise both hands, and rays of light come down on the monsters around you: 8 ticks on up to 10.', 'Te elevas, alzas las manos y rayos de luz caen sobre los monstruos de alrededor: 8 pulsos sobre hasta 10.') } },
  { spec: 'WIZ-H-04-04', id: 'SKL-319', path: 'support', lvl: 175, tier: 4, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'advanced', name: N('אתר אינסופי', 'Endless Aether', 'Éter infinito'),
    x: { k: 5 }, // mana regeneration x5, in a fight too: Roy's. ONE modifier on all of it (never compounding)
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'arcane', tags: ['passive'], cost: 0,
      desc: N('פסיבי: המאנה מתחדשת פי 5 מהר יותר, גם בקרב.', 'Passive: your mana regenerates 5 times faster, in a fight too.', 'Pasiva: tu maná se regenera 5 veces más rápido, también en combate.') } },
  { spec: 'WIZ-H-04-05', id: 'SKL-320', path: 'support', lvl: 185, tier: 4, cat: 'BUFF', types: ['buff', 'party'], power: 'advanced_plus', name: N('כפרה', 'Absolution', 'Absolución'),
    x: { r: 15 }, // every debuff off the party at once: Roy's. PROPOSED all the ones the game marks as removable (slows, burns, poisons, curses on her); a scripted encounter's own state is no debuff. TBD 15 m
    e: { tgt: 'self', anim: 'heal', dur: .4, el: 'light', tags: ['buff', 'party', 'cleanse'], cost: 36, hits: [] }, cdFixed: 30, // TBD 30 s
    desc: N('מסיר מיד את כל ההחלשות מכל החבורה.', 'Removes every debuff from the whole party at once.', 'Quita al instante todos los perjuicios de todo el grupo.') },
  { spec: 'WIZ-H-04-06', id: 'SKL-321', path: 'support', lvl: 190, tier: 4, cat: 'ULTIMATE', types: ['active', 'ultimate'], power: 'ultimate', name: N('כנפי הישועה', 'Wings of Salvation', 'Alas de la salvación'),
    x: { r: 7, ticks: 8, every: .7, tickBeu: .7, heal: .05, first: .5 }, // huge wings, fast attacks on everything near and healing everyone near at once: Roy's. PROPOSED "everyone near" = her, her party and the escorted figures (never a monster). TBD 7 m, 8 ticks .7 s apart, .7 BEU and 5% of max health a tick
    e: { tgt: 'self', radius: 7, cap: 12, los: false, anim: 'ult', dur: 1.2, el: 'light', tags: ['magic', 'light', 'aoe', 'heal'], cost: 0, hits: [], budget: 8 * .7 }, cdFixed: 120, // TBD 120 s
    desc: N('אולטימייט: כנפיים ענקיות נפרשות מהגב ותוקפות במהירות את כל מה שקרוב (8 פעימות), ובאותו זמן מרפאות את כל מי שקרוב.', 'Ultimate: huge wings spread from your back and strike fast at everything near (8 ticks), healing everyone near at the same time.', 'Definitiva: unas alas inmensas se abren desde tu espalda y golpean rápido todo lo cercano (8 pulsos), curando a la vez a todos los cercanos.') },
  // ================================================================================================ SUPPORT, job 5 (200-250)
  { spec: 'WIZ-H-05-01', id: 'SKL-322', path: 'support', lvl: 200, tier: 5, cat: 'PASSIVE', types: ['passive', 'summon'], passive: true, power: 'signature', name: N('תאומי הליקוי', 'Twins of the Eclipse', 'Gemelos del eclipse'),
    x: { every: 1.2, beu: 1.2, seek: 12, heal: .015, healEvery: 2, hover: 2.4, speed: 11 }, // a black and a white demon beside her, the black attacks, the white heals her: Roy's. PROPOSED they come by themselves while the skill is hers, one of each, beside the owl and the guardian. TBD 1.2 BEU every 1.2 s; 1.5% of max health every 2 s
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'void', tags: ['passive'], cost: 0,
      desc: N('פסיבי: שד שחור ושד לבן עפים ליד הדמות: השחור תוקף כל הזמן, הלבן מרפא אותה כל הזמן.', 'Passive: a black and a white demon fly beside you: the black one keeps attacking, the white one keeps healing you.', 'Pasiva: un demonio negro y uno blanco vuelan a tu lado: el negro ataca sin parar, el blanco te cura sin parar.') } },
  { spec: 'WIZ-H-05-02', id: 'SKL-323', path: 'support', lvl: 250, tier: 5, cat: 'SUMMON', types: ['active', 'summon'], power: 'ultimate', name: N('התגלמות הליקוי', 'Eclipse Incarnate', 'Encarnación del eclipse'),
    x: { dur: 120, after: 300, every: 2, chunk: 12, bossBeu: 3 }, // the two demons merge, light beams that kill everything on the map for two minutes, five minutes' cooldown after it ends: Roy's. PROPOSED the map = every monster of the world she is in on her page (no other world, never a player); a boss is never executed (3 BEU a pulse); a beam every 2 s, 12 monsters a frame; the wait is the SERVER's (420 s from the cast, ended early or not)
    e: { tgt: 'self', anim: 'ult', dur: 1.6, el: 'void', tags: ['magic', 'summon'], cost: 80, hits: [] }, cdFixed: 420, // 120 s + 300 s after its end: Roy's
    desc: N('שני השדים מתמזגים לישות ענקית שיורה קרני אור ומחסלת כל מפלצת במפה למשך 2 דקות. אחר כך 5 דקות המתנה.', 'The two demons merge into a giant being that fires beams of light and destroys every monster on the map for 2 minutes. Then a 5-minute wait.', 'Los dos demonios se funden en un ser gigante que dispara rayos de luz y destruye a todo monstruo del mapa durante 2 minutos. Luego 5 minutos de espera.') },
];
