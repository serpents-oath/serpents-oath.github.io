// ROGUE, the 32 skills of Roy's "Rogue Skills" document (26.11), ONLINE ONLY: the ONE table with every number.
// Pure data (node, the tests, the SQL generator and the browser read it); the behaviour is ../skills/rog.js, what outlives a
// cast and the passives ./runtime.js, the mapping and the reasons docs/skills-rework.md section 11.
// A row is the warrior's and the archer's format (../wa/war_data.js): spec (Roy's logical id), id (the registry's SKL id: kept
// where the skill is the same idea, new from SKL-242), lvl (minimum unlock level, binding), tier (job 1-5), cat (the skill
// window's tab and the price rule), types (the spec's tags), passive (never on the bar, never cast), power (curve.js
// isSignature), name, e (the cast in skillcat.js's format; h.crit = a guaranteed critical blow; budget = the damage of one
// cast on one foe in BEU, criticals counted x CRIT, or x x.critTo where the skill sets its own critical size), x (the numbers
// its own code reads), cdFixed (seconds, read exactly: not skillrules.js's rule).
// "TBD" marks a value Roy's document leaves open (its balance_tbd): the provisional value and why, tuned on the warrior's and
// the archer's v4 numbers. "PROPOSED" marks the document's own proposed reading of a mechanic, pending Roy's confirmation
// (Documentation/CHANGE_LEDGER.md lists them). Everything not marked is Roy's number.
const N = (he, en, es) => ({ he, en, es });
export const CRIT = 1.75; // (rpg.js CRIT_FROM's default, as ../wa/war_data.js)
export const BASE_RANGE = 18; // (the archer's arrow range before any bonus, ../wa/arc_data.js: Returning Fang's reach, Roy's)

export const ROG = [
  // ------------------------------------------------------------------------------------------------ job 1 (10-39)
  { spec: 'ROG-01-01', id: 'SKL-081', lvl: 10, tier: 1, cat: 'STRIKE', types: ['active', 'melee'], power: 'intro', name: N('חיתוך כפול', 'Twin Cut', 'Corte gemelo'),
    e: { tgt: 'melee', range: 2.6, arc: 1.4, cap: 2, los: true, anim: 'flurry', dur: .5, el: 'physical', tags: ['physical', 'melee'], cost: 14, same: true,
      hits: [{ at: .14, beu: .8 }, { at: .3, beu: .8 }], budget: 1.6, // two weapon contacts, two cut sounds: Roy's. TBD .8 + .8 BEU (job 1's 1.4-2.0), 2.6 m, at most 2 foes (a dagger's close reach; the document leaves the cap open)
      desc: N('שני חיתוכים מהירים בפגיון: שתי פגיעות נפרדות, כל אחת עם צליל משלה.', 'Two quick dagger cuts: two separate hits, each with its own sound.', 'Dos cortes rápidos de daga: dos golpes separados, cada uno con su sonido.') } },
  { spec: 'ROG-01-02', id: 'SKL-242', lvl: 10, tier: 1, cat: 'AOE', types: ['active', 'dot', 'aoe'], power: 'intro', name: N('בקבוקון ארס', 'Venom Flask', 'Frasco de veneno'),
    x: { range: 6, r: 2.2, ticks: 4, every: .75, tickBeu: .25, cap: 4 }, // 4 ticks, low damage, a few monsters: Roy's. TBD thrown 6 m ahead, a 2.2 m puddle, a tick every .75 s (3 s), .25 BEU a tick, 4 foes a tick at most
    e: { tgt: 'self', range: 6, radius: 2.2, cap: 4, anim: 'throw', dur: .55, el: 'poison', tags: ['poison', 'aoe', 'dot'], cost: 16, hits: [], budget: 4 * .25,
      desc: N('זורקת שיקוי רעל על הרצפה. מפלצות בשלולית סופגות נזק מתמשך: 4 פעימות קלות.', 'You throw a poison flask on the ground. Monsters in the puddle take damage over time: 4 light ticks.', 'Lanzas un frasco de veneno al suelo. Los monstruos en el charco reciben daño continuo: 4 pulsos leves.') } },
  { spec: 'ROG-01-03', id: 'SKL-243', lvl: 13, tier: 1, cat: 'STRIKE', types: ['active', 'melee', 'lifesteal'], power: 'basic', name: N('יניקת דם', 'Blood Siphon', 'Sifón de sangre'),
    x: { leech: .5, cap: .08 }, // TBD she heals half of the damage the cut really dealt, 8% of her max HP at most a cast ("a reasonable amount")
    e: { tgt: 'melee', range: 2.6, arc: 1.2, cap: 1, los: true, anim: 'smash', dur: .5, el: 'shadow', tags: ['physical', 'single', 'lifesteal'], cost: 16,
      hits: [{ at: .22, beu: 1.1 }], budget: 1.1, // one hit, low: Roy's. TBD 1.1 BEU (under job 1's 1.4-2.0: the heal is its worth)
      desc: N('חיתוך יחיד ולא חזק שגונב חיים מהמפלצת: הדמות מחלימה בחצי מהנזק.', 'One light cut that steals life from the monster: you heal by half the damage dealt.', 'Un corte ligero que roba vida al monstruo: te curas la mitad del daño hecho.') } },
  { spec: 'ROG-01-04', id: 'SKL-083', lvl: 17, tier: 1, cat: 'BUFF', types: ['buff'], power: 'intermediate', name: N('חיפזון', 'Haste', 'Prisa'),
    e: { tgt: 'self', anim: 'rise', dur: .45, el: 'wind', tags: ['buff', 'movement'], cost: 20, cd: 30, // TBD cd 30 written (a blessing reads x.8 = 24 s): up 12 of 24
      buff: { speed: .2, dur: 12, group: 'haste', rank: 1 }, // movement speed by a percent, herself: Roy's. TBD +20% for 12 s (Shadow Haste's 20%, twice as long)
      desc: N('חיזוק: מהירות התנועה עולה ב-20% למשך 12 שניות.', 'Buff: your movement speed rises by 20% for 12 s.', 'Mejora: tu velocidad de movimiento sube un 20 % durante 12 s.') } },
  { spec: 'ROG-01-05', id: 'SKL-244', lvl: 23, tier: 1, cat: 'DEBUFF', types: ['active', 'debuff'], power: 'advanced', name: N('הטעיית ניקס', 'Feint of Nyx', 'Finta de Nix'),
    x: { dur: 8 }, // the struck monster's NEXT attack misses: Roy's. TBD the feint holds 8 s if it does not attack (a boss too: one blow, not a lock)
    e: { tgt: 'melee', range: 2.6, arc: 1.2, cap: 1, los: true, anim: 'sweep', dur: .5, el: 'shadow', tags: ['physical', 'single', 'debuff'], cost: 18,
      hits: [{ at: .2, beu: 1.2 }], budget: 1.2, // TBD 1.2 BEU ("a fairly ordinary blow")
      desc: N('מכה שנראית רגילה, אבל המתקפה הבאה של המפלצת מחטיאה.', 'A blow that looks ordinary, but the monster\'s next attack misses.', 'Un golpe que parece normal, pero el siguiente ataque del monstruo falla.') } },
  { spec: 'ROG-01-06', id: 'SKL-245', lvl: 27, tier: 1, cat: 'DEBUFF', types: ['active', 'debuff'], power: 'advanced_plus', name: N('סימון הטרף', 'Mark of the Quarry', 'Marca de la presa'),
    x: { r: 12, dur: 10, mul: 1.3 }, // a random monster, 10 s, x1.3 of her damage, one mark at a time: Roy's. TBD "eligible" = alive, hostile, in sight within 12 m
    e: { tgt: 'self', radius: 12, anim: 'gaze', dur: .45, el: 'shadow', tags: ['debuff', 'mark'], cost: 16, hits: [] }, cdFixed: 10, // TBD 10 s: a new mark as the old one ends (one at a time)
    desc: N('מפלצת אקראית בסביבה מסומנת ל-10 שניות: הדמות עושה לה פי 1.3 נזק.', 'A random monster nearby is marked for 10 s: you deal it x1.3 damage.', 'Un monstruo cercano al azar queda marcado 10 s: le haces x1,3 de daño.') },
  { spec: 'ROG-01-07', id: 'SKL-246', lvl: 33, tier: 1, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'expert', name: N('קל רגליים', 'Fleet Footed', 'Pies ligeros'),
    x: { perLevel: .001 }, // +0.1 percentage point of movement speed a level: Roy's. PROPOSED every level gained AFTER it is learnt (the server keeps that level, as Titan's Vitality)
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'wind', tags: ['passive'], cost: 0,
      desc: N('פסיבי: מרגע הלימוד, כל רמה חדשה מוסיפה 0.1% למהירות התנועה.', 'Passive: from the moment it is learnt, every new level adds 0.1% movement speed.', 'Pasiva: desde que se aprende, cada nivel nuevo añade un 0,1 % de velocidad de movimiento.') } },
  { spec: 'ROG-01-08', id: 'SKL-247', lvl: 38, tier: 1, cat: 'AOE', types: ['active', 'dot', 'aoe'], power: 'signature', name: N('נשיפת התכלת', 'Azure Breath', 'Aliento azur'),
    e: { tgt: 'cone', range: 5, arc: 1, cap: 3, los: true, anim: 'fireball', dur: .9, el: 'fire', tags: ['fire', 'aoe', 'dot'], cost: 22,
      hits: [{ at: .25, beu: .55, n: 3, every: .25 }], budget: 3 * .55, // blue fire, up to 3 monsters, 3 ticks: Roy's. TBD a 5 m cone ahead, .55 BEU a tick
      desc: N('הדמות יורקת אש כחולה ששורפת עד 3 מפלצות: 3 פעימות נזק.', 'You spit blue fire that burns up to 3 monsters: 3 ticks of damage.', 'Escupes fuego azul que quema hasta a 3 monstruos: 3 pulsos de daño.') } },
  // ------------------------------------------------------------------------------------------------ job 2 (40-79)
  { spec: 'ROG-02-01', id: 'SKL-248', lvl: 40, tier: 2, cat: 'BUFF', types: ['buff', 'defensive'], power: 'intro', name: N('מסך עשן', 'Veil of Smoke', 'Velo de humo'),
    x: { dur: 10, r: 3 }, // 10 s, monsters cannot hit her, a smoke she is seen through: Roy's. TBD the smoke is a 3 m ring that walks with her
    e: { tgt: 'self', anim: 'fog', dur: .6, el: 'shadow', tags: ['buff', 'defense', 'stealth'], cost: 30, hits: [] }, cdFixed: 45, // TBD 45 s from the cast: up 10 of 45
    desc: N('מסך עשן שקוף למחצה סביב הדמות: 10 שניות שבהן מפלצות לא מצליחות לפגוע בה.', 'A see-through smoke screen around you: for 10 s monsters cannot hit you.', 'Una cortina de humo translúcida a tu alrededor: durante 10 s los monstruos no pueden golpearte.') },
  { spec: 'ROG-02-02', id: 'SKL-249', lvl: 46, tier: 2, cat: 'STRIKE', types: ['active', 'melee'], power: 'basic', name: N('חיתוך משולש', 'Triple Sever', 'Triple tajo'),
    e: { tgt: 'melee', range: 2.8, arc: 1.4, cap: 2, los: true, anim: 'flurry', dur: .8, el: 'physical', tags: ['physical', 'melee'], cost: 26, same: true,
      hits: [{ at: .14, beu: .55, crit: true }, { at: .32, beu: .55, crit: true }, { at: .5, beu: .55, crit: true, heavy: true }], budget: 1.65 * CRIT, // 3 ticks, 3 sounds, always critical: Roy's. TBD .55 BEU each (2.89 with the criticals: Twin Verdict's), 2 foes
      desc: N('שלושה חיתוכים מהירים, שלושה צלילים. כל פגיעה קריטית תמיד.', 'Three quick cuts, three sounds. Every hit is always critical.', 'Tres cortes rápidos, tres sonidos. Cada golpe es siempre crítico.') } },
  { spec: 'ROG-02-03', id: 'SKL-250', lvl: 50, tier: 2, cat: 'BUFF', types: ['buff', 'dot'], power: 'intermediate', name: N('להב הצפע', 'Viper Edge', 'Filo de víbora'),
    x: { dur: 30, poison: { kind: 'poison', n: 5, every: 1, beu: .08, rule: 'refresh' } }, // every weapon blow poisons for 5 s, a little: Roy's. TBD 30 s on the blade, 5 ticks of .08 BEU (a new blow restarts them, never stacks)
    e: { tgt: 'self', anim: 'rise', dur: .55, el: 'poison', tags: ['buff', 'poison'], cost: 30, cd: 50, hits: [], // TBD cd 50 written (reads 40 s): up 30 of 40
      desc: N('חיזוק: רעל על הלהב ל-30 שניות. כל מכה בנשק מרעילה את המפלצת: נזק קל במשך 5 שניות.', 'Buff: poison on your blade for 30 s. Every weapon blow poisons the monster: light damage for 5 s.', 'Mejora: veneno en tu hoja durante 30 s. Cada golpe con el arma envenena al monstruo: daño leve durante 5 s.') } },
  { spec: 'ROG-02-04', id: 'SKL-088', lvl: 50, tier: 2, cat: 'MOBILITY', types: ['mobility'], power: 'intermediate', name: N('זינוק הצל', 'Shadow Leap', 'Salto de sombra'),
    e: { tgt: 'dash', move: 6, width: 1.2, cap: 1, anim: 'dash', dur: .45, el: 'shadow', tags: ['movement', 'mobility', 'stealth'], iframes: .35, hits: [], cost: 26, cd: 4, // the existing Shade Slip (skills/b05.js), as it is: Roy's
      desc: N('קפיצה יפה קדימה: היעלמות לתוך הצל והופעה 6 מטרים קדימה. בלי נזק.', 'A clean leap forward: you vanish into shadow and reappear 6 m ahead. No damage.', 'Un salto limpio hacia delante: te desvaneces en la sombra y reapareces 6 m más adelante. Sin daño.') } },
  { spec: 'ROG-02-05', id: 'SKL-251', lvl: 55, tier: 2, cat: 'BUFF', types: ['buff', 'stealth'], power: 'advanced', name: N('צעד סמוי', 'Unseen Step', 'Paso invisible'),
    x: { dur: 15, own: .7 }, // 15 s, no one but her sees her, she sees herself at 70% opacity: Roy's. PROPOSED a look only: the monsters still see her (stealth from monsters is not in the document)
    e: { tgt: 'self', anim: 'fog', dur: .5, el: 'shadow', tags: ['buff', 'stealth'], cost: 28, hits: [] }, cdFixed: 40, // TBD 40 s from the cast
    desc: N('חיזוק: ל-15 שניות אף שחקן אחר לא רואה את הדמות. את רואה אותה שקופה למחצה.', 'Buff: for 15 s no other player can see you. You see yourself half-transparent.', 'Mejora: durante 15 s ningún otro jugador puede verte. Tú te ves semitransparente.') },
  { spec: 'ROG-02-06', id: 'SKL-252', lvl: 60, tier: 2, cat: 'PASSIVE', types: ['passive'], passive: true, power: 'advanced_plus', name: N('גנב המזל', 'Fortune Thief', 'Ladrón de fortuna'),
    x: { coins: 1.3 }, // drachmas x1.3: Roy's. PROPOSED one multiplier on the coins she picks up, after the others (it multiplies, never adds to them)
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'light', tags: ['passive'], cost: 0,
      desc: N('פסיבי: מטבעות שהדמות אוספת שווים פי 1.3.', 'Passive: the drachmas you pick up are worth x1.3.', 'Pasiva: los dracmas que recoges valen x1,3.') } },
  { spec: 'ROG-02-07', id: 'SKL-253', lvl: 70, tier: 2, cat: 'STRIKE', types: ['active', 'projectile'], power: 'expert', name: N('הניב החוזר', 'Returning Fang', 'Colmillo que vuelve'),
    x: { speed: 40 }, // the dagger stays in her hand (a look only), the range of an arrow before its bonus: Roy's. TBD it flies 40 m/s out and back
    e: { tgt: 'line', range: BASE_RANGE, width: 1.2, cap: 1, los: true, anim: 'throw', dur: .55, el: 'physical', tags: ['physical', 'ranged', 'single'], cost: 24,
      hits: [{ at: .2, beu: 2.2 }], budget: 2.2, // TBD 2.2 BEU on the first monster in the line (job 2's single-target 1.7-2.9)
      desc: N('הדמות זורקת את הפגיון אל מפלצת בטווח של חץ, והוא חוזר אל היד.', 'You throw your dagger at a monster within an arrow\'s range, and it returns to your hand.', 'Lanzas tu daga a un monstruo al alcance de una flecha y vuelve a tu mano.') } },
  { spec: 'ROG-02-08', id: 'SKL-254', lvl: 79, tier: 2, cat: 'ULTIMATE', types: ['ultimate', 'active'], power: 'ultimate', name: N('פנטום שמונה הלהבים', 'Eightfold Phantom', 'Fantasma de ocho filos'),
    x: { n: 8, r: 8, first: .3, hop: .16 }, // up to 8 monsters one after another, she vanishes: Roy's. TBD each foe within 8 m once (8 at most), a cut every .16 s; she is untouchable while unseen and comes back where she can stand
    e: { tgt: 'self', radius: 8, cap: 8, anim: 'ult', dur: 1.9, el: 'shadow', tags: ['physical', 'ultimate', 'multi'], ult: true, cost: 0, cd: 90,
      hits: [{ at: .3, beu: 3.2 }], budget: 3.2, // TBD 3.2 BEU on each foe (job 2's ultimates 3.3-3.5)
      desc: N('אולטימייט: הדמות נעלמת וחותכת בין עד 8 מפלצות אחת אחרי השנייה, עם פיצוץ קטן על כל אחת.', 'Ultimate: you vanish and cut between up to 8 monsters one after another, a small burst on each.', 'Definitiva: desapareces y cortas entre hasta 8 monstruos uno tras otro, con un pequeño estallido en cada uno.') } },
  // ------------------------------------------------------------------------------------------------ job 3 (80-149)
  { spec: 'ROG-03-01', id: 'SKL-255', lvl: 80, tier: 3, cat: 'STRIKE', types: ['active', 'melee'], power: 'intro', name: N('חיתוך מחומש', 'Fivefold Rend', 'Desgarro quíntuple'),
    e: { tgt: 'cone', range: 3, arc: 1.5, cap: 3, los: true, anim: 'flurry', dur: 1.15, el: 'physical', tags: ['physical', 'melee'], cost: 36,
      hits: [{ at: .12, beu: .7 }, { at: .28, beu: .7 }, { at: .44, beu: .7 }, { at: .62, beu: .8 }, { at: .86, beu: 1.2, heavy: true }], budget: 4.1, // 5 ticks, 5 cut sounds: Roy's. TBD 4.1 BEU (Fourfold's 4.2), a heavier last cut, 3 foes
      desc: N('חמישה חיתוכים ברצף, חמישה צלילים; האחרון הכבד מכולם.', 'Five cuts in a row, five sounds; the last is the heaviest.', 'Cinco cortes seguidos, cinco sonidos; el último es el más pesado.') } },
  { spec: 'ROG-03-02', id: 'SKL-256', lvl: 85, tier: 3, cat: 'BUFF', types: ['buff', 'party'], power: 'basic', name: N('חיפזון הציד', 'Haste of the Hunt', 'Prisa de la cacería'),
    x: { r: 12 }, // her and the party near her, a percent: Roy's. TBD the party members within 12 m
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'wind', tags: ['buff', 'party', 'movement'], cost: 40, cd: 60, // TBD cd 60 written (reads 48 s): up 20 of 48
      buff: { speed: .25, dur: 20, group: 'haste', rank: 2 }, // TBD +25% for 20 s (Haste's rank 2: the stronger of the two holds)
      desc: N('חיזוק קבוצתי: מהירות התנועה של הדמות ושל חברי הקבוצה לידה עולה ב-25% למשך 20 שניות.', 'Party buff: you and the party members near you move 25% faster for 20 s.', 'Mejora de grupo: tú y los miembros del grupo cercanos os movéis un 25 % más rápido durante 20 s.') } },
  { spec: 'ROG-03-03', id: 'SKL-257', lvl: 90, tier: 3, cat: 'PASSIVE', types: ['passive', 'loot'], passive: true, power: 'intermediate', name: N('שודד הקברים', 'Grave Pilferer', 'Saqueador de tumbas'),
    x: { chance: .01 }, // 1% to steal one more item from a monster she kills, on top of its drops: Roy's. PROPOSED the item is one of that species' own drops (no coin), once a death
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'shadow', tags: ['passive'], cost: 0,
      desc: N('פסיבי: 1% לגנוב חפץ נוסף ממפלצת שהדמות הורגת, מעבר לשלל הרגיל.', 'Passive: a 1% chance to steal one more item from a monster you kill, on top of its normal drops.', 'Pasiva: un 1 % de robar un objeto más a un monstruo que matas, además de su botín normal.') } },
  { spec: 'ROG-03-04', id: 'SKL-258', lvl: 90, tier: 3, cat: 'BUFF', types: ['buff', 'debuff'], power: 'intermediate', name: N('חותם האגף', 'Flank Sigil', 'Sello del flanco'),
    x: { n: 6, r: 10, dur: 12, tol: .9, critTo: 1.25 }, // up to 6 monsters, a circle and an arrow under each; struck from the arrow's side: always critical: Roy's. PROPOSED the critical blow x1.25 of a critical (125%). TBD within 10 m, 12 s, the side = 52 degrees either way of the arrow
    e: { tgt: 'self', radius: 10, cap: 6, anim: 'gaze', dur: .55, el: 'shadow', tags: ['buff', 'debuff', 'mark'], cost: 34, hits: [] }, cdFixed: 30, // TBD 30 s from the cast
    desc: N('חיזוק: עד 6 מפלצות מסומנות בעיגול וחץ. מכה מהצד של החץ היא תמיד קריטית, ועוד 25% על הקריט.', 'Buff: up to 6 monsters are marked with a circle and an arrow. A blow from the arrow\'s side is always critical, with 25% more on the critical.', 'Mejora: hasta 6 monstruos quedan marcados con un círculo y una flecha. Un golpe desde el lado de la flecha siempre es crítico, con un 25 % más.') },
  { spec: 'ROG-03-05', id: 'SKL-259', lvl: 100, tier: 3, cat: 'BUFF', types: ['buff', 'summon'], power: 'advanced', name: N('הד הצל', 'Shadow Echo', 'Eco de sombra'),
    x: { dur: 120, share: .6, delay: .12 }, // a shadow that repeats everything she does, 40% weaker, every hit doubled, 2 minutes: Roy's. PROPOSED it repeats each blow of hers that lands (a weapon blow or a skill's), never a damage over time, a pulse, the shades' blows or its own; TBD .12 s after hers
    e: { tgt: 'self', anim: 'summon', dur: .7, el: 'shadow', tags: ['buff', 'summon'], cost: 40, hits: [] }, cdFixed: 180, // TBD 180 s from the cast: up 120 of 180
    desc: N('חיזוק: צל מחקה כל מכה של הדמות למשך 2 דקות, ב-60% מהנזק. כל פגיעה מוכפלת: חמישה חיתוכים הופכים לעשרה.', 'Buff: a shadow repeats every blow of yours for 2 minutes at 60% damage. Every hit is doubled: five cuts become ten.', 'Mejora: una sombra repite cada golpe tuyo durante 2 minutos al 60 % del daño. Cada golpe se duplica: cinco cortes son diez.') },
  { spec: 'ROG-03-06', id: 'SKL-260', lvl: 120, tier: 3, cat: 'STRIKE', types: ['active', 'melee', 'aoe'], power: 'advanced_plus', name: N('חיתוך הבזק', 'Flash Sever', 'Tajo relámpago'),
    e: { tgt: 'cone', range: 4.2, arc: 2.1, cap: 6, los: true, anim: 'sweep', dur: .6, el: 'light', tags: ['physical', 'melee', 'aoe'], cost: 44,
      hits: [{ at: .24, beu: 3.8, heavy: true }], budget: 3.8, // up to 6 monsters, one very strong tick: Roy's. TBD 3.8 BEU (Black Rift's 3.6 of job 3), 4.2 m, 120 degrees
      desc: N('חיתוך אור מהיר: פגיעה אחת חזקה מאוד בעד 6 מפלצות.', 'A fast cut of light: one very strong hit on up to 6 monsters.', 'Un corte rápido de luz: un golpe muy fuerte a hasta 6 monstruos.') } },
  { spec: 'ROG-03-07', id: 'SKL-261', lvl: 140, tier: 3, cat: 'AOE', types: ['active', 'dot', 'aoe'], power: 'expert', name: N('תופת האמתיסט', 'Amethyst Inferno', 'Infierno de amatista'),
    e: { tgt: 'around', radius: 5, cap: 10, los: true, anim: 'wave', dur: 1.9, el: 'fire', tags: ['fire', 'aoe', 'dot'], cost: 46,
      hits: [{ at: .3, beu: .65, n: 6, every: .3 }], budget: 6 * .65, // fire all around, purple with black sparks, 6 ticks: Roy's. TBD 5 m all round, 10 foes, .65 BEU a tick
      desc: N('הדמות יורקת אש סגולה עם גיצים שחורים לכל הכיוונים: 6 פעימות שריפה.', 'You breathe purple fire with black sparks in every direction: 6 burning ticks.', 'Escupes fuego morado con chispas negras en todas direcciones: 6 pulsos ardientes.') } },
  { spec: 'ROG-03-08', id: 'SKL-262', lvl: 148, tier: 3, cat: 'ULTIMATE', types: ['ultimate', 'buff', 'summon'], power: 'ultimate', name: N('שבעת הצללים', 'Seven Shades', 'Siete sombras'),
    x: { n: 7, dur: 30, every: 1, beu: .3, seek: 10, reach: 2, speed: 8 }, // 7 shadows attack beside her for 30 s: Roy's. TBD a blow each every 1 s of .3 BEU at the nearest foe within 10 m of her: 2.1 BEU a second together (Brothers of the Phalanx: 1.2 for 180 s)
    e: { tgt: 'self', anim: 'summon', dur: 1.1, el: 'shadow', tags: ['summon', 'ultimate'], ult: true, cost: 0, hits: [{ at: .5, beu: 0 }] }, cdFixed: 180, // TBD 180 s from the cast
    desc: N('אולטימייט: 7 צללים נלחמים לצד הדמות למשך 30 שניות.', 'Ultimate: 7 shadows fight beside you for 30 s.', 'Definitiva: 7 sombras luchan a tu lado durante 30 s.') },
  // ------------------------------------------------------------------------------------------------ job 4 (150-199): six
  { spec: 'ROG-04-01', id: 'SKL-263', lvl: 150, tier: 4, cat: 'BUFF', types: ['buff'], power: 'intro', name: N('חיתוך כרונוס', 'Chronos Cut', 'Corte de Cronos'),
    x: { dur: 20, cdr: .5 }, // cooldowns -50%; Black Dome excluded: Roy's. TBD 20 s; PROPOSED a cooldown that STARTS while it holds is halved; Inferno of the Void and itself are excluded too
    e: { tgt: 'self', anim: 'rise', dur: .6, el: 'light', tags: ['buff'], cost: 44, hits: [] }, cdFixed: 90, // TBD 90 s from the cast
    desc: N('חיזוק: למשך 20 שניות זמני ההמתנה של הכישורים קצרים בחצי (לא הכיפה השחורה).', 'Buff: for 20 s your skills\' cooldowns are halved (not Black Dome).', 'Mejora: durante 20 s los tiempos de espera de tus habilidades se reducen a la mitad (no la Cúpula negra).') },
  { spec: 'ROG-04-02', id: 'SKL-264', lvl: 155, tier: 4, cat: 'PASSIVE', types: ['passive', 'loot'], passive: true, power: 'basic', name: N('מחפש החוטים', 'Thread Seeker', 'Buscador de hilos'),
    x: { k: 1.25 }, // a better chance to find Fate Threads: Roy's. TBD x1.25 the chance of every thread tier (the server's roll: 20270102100000_skills_rogue.sql)
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'light', tags: ['passive'], cost: 0,
      desc: N('פסיבי: סיכוי גבוה יותר למצוא חוטי גורל לשדרוגים (פי 1.25).', 'Passive: a better chance to find Fate Threads for upgrades (x1.25).', 'Pasiva: más probabilidad de encontrar Hilos del destino para mejoras (x1,25).') } },
  { spec: 'ROG-04-03', id: 'SKL-265', lvl: 165, tier: 4, cat: 'MOBILITY', types: ['active', 'melee', 'mobility'], power: 'intermediate', name: N('מאחורי הפרגוד', 'Behind the Veil', 'Tras el velo'),
    x: { back: 2.5, backT: .18, vanish: .22, range: 10, critTo: 2 }, // jump back, vanish, appear behind the foe, a crushing blow at 200% critical: Roy's. PROPOSED the critical is x2 of the blow (not x1.75). TBD 2.5 m back, unseen .22 s, a foe within 10 m
    e: { tgt: 'self', range: 10, cap: 1, anim: 'smash', dur: 1, el: 'shadow', tags: ['physical', 'single', 'movement'], cost: 40,
      hits: [{ at: .62, beu: 2.3, crit: true, heavy: true }], budget: 2.3 * 2, // TBD 2.3 BEU x2 = 4.6 (job 4's single-target 4.4-4.7)
      desc: N('קפיצה לאחור, היעלמות והופעה מאחורי המפלצת עם מכת מחץ: קריטית תמיד, פי 2.', 'A jump back, you vanish and appear behind the monster with a crushing blow: always critical, x2.', 'Un salto atrás, desapareces y apareces tras el monstruo con un golpe demoledor: siempre crítico, x2.') } },
  { spec: 'ROG-04-04', id: 'SKL-266', lvl: 175, tier: 4, cat: 'STRIKE', types: ['active', 'melee', 'mobility'], power: 'advanced_plus', name: N('שלושים סכינים', 'Thirty Knives', 'Treinta cuchillos'),
    x: { slide: 7, slideT: .32, ticks: 30, every: .05, tickBeu: .15 }, // she slides right under the foe, 30 knives land on it: 30 ticks, one foe: Roy's. TBD a slide of 7 m at most (it stops at the foe), .15 BEU a knife
    e: { tgt: 'self', range: 7, cap: 1, anim: 'dash', dur: 2, el: 'physical', tags: ['physical', 'single', 'movement'], cost: 40, hits: [], budget: 30 * .15,
      desc: N('החלקה בדיוק אל מתחת למפלצת, ו-30 סכינים נוחתות עליה: 30 פגיעות.', 'A slide right under the monster, and 30 knives land on it: 30 hits.', 'Un deslizamiento justo bajo el monstruo, y 30 cuchillos caen sobre él: 30 golpes.') } },
  { spec: 'ROG-04-05', id: 'SKL-267', lvl: 185, tier: 4, cat: 'AOE', types: ['active', 'aoe'], power: 'expert', name: N('סופת פגיונות', 'Dagger Cyclone', 'Ciclón de dagas'),
    e: { tgt: 'around', radius: 5, cap: 12, los: true, anim: 'whirl', dur: 1.5, el: 'physical', tags: ['physical', 'aoe'], cost: 48,
      hits: [{ at: .2, beu: .75, n: 6, every: .2 }], budget: 6 * .75, // a fast spin, daggers every way (a look), every monster around, 6 ticks: Roy's. TBD 5 m, 12 foes, .75 BEU a tick
      desc: N('סיבוב מהיר שיורה פגיונות לכל עבר: כל המפלצות מסביב נפגעות, 6 פעימות.', 'A fast spin that flings daggers every way: every monster around is hit, 6 ticks.', 'Un giro rápido que lanza dagas en todas direcciones: todos los monstruos alrededor reciben 6 pulsos.') } },
  { spec: 'ROG-04-06', id: 'SKL-268', lvl: 190, tier: 4, cat: 'ULTIMATE', types: ['ultimate', 'buff', 'defensive'], power: 'ultimate', name: N('הכיפה השחורה', 'Black Dome', 'Cúpula negra'),
    x: { r: 14, dur: 15, out: 2.5, hit: .1 }, // her universe: x2.5 damage, a blow lands one time in ten, a high cooldown out of Chronos Cut: Roy's. PROPOSED the dome stands where it is cast (14 m: the screen round her) and holds only while she is in it. TBD 15 s
    e: { tgt: 'self', radius: 14, anim: 'ult', dur: 1.2, el: 'shadow', tags: ['buff', 'ultimate'], ult: true, cost: 0, hits: [] }, cdFixed: 240, // TBD 240 s from the cast (high: Roy's)
    desc: N('אולטימייט: כיפה שחורה סביב כל המסך היא היקום שלך: נזק פי 2.5, ורק מכה אחת מעשר פוגעת בך. 15 שניות.', 'Ultimate: a black dome over the whole screen is your universe: x2.5 damage, and only one blow in ten lands on you. 15 s.', 'Definitiva: una cúpula negra sobre toda la pantalla es tu universo: daño x2,5 y solo uno de cada diez golpes te alcanza. 15 s.') },
  // ------------------------------------------------------------------------------------------------ job 5 (200-250): two
  { spec: 'ROG-05-01', id: 'SKL-269', lvl: 200, tier: 5, cat: 'PASSIVE', types: ['passive', 'defensive'], passive: true, power: 'signature', name: N('הערמה על המוות', 'Cheat Death', 'Engañar a la muerte'),
    x: { cd: 3600, dur: 15, mul: 2, hp: .3 }, // she rises at once with 200% damage for 15 s, an hour's cooldown: Roy's. PROPOSED x2 damage; the hour is the SERVER's (skills_rog_cheat). TBD back with 30% of her HP
    e: { tgt: 'self', anim: 'rise', dur: .1, el: 'shadow', tags: ['passive'], cost: 0,
      desc: N('פסיבי: כשהדמות מתה היא קמה באותה שנייה, עם נזק פי 2 ל-15 שניות. פעם בשעה.', 'Passive: when you die you rise that same second, with x2 damage for 15 s. Once an hour.', 'Pasiva: al morir te levantas en ese mismo segundo, con daño x2 durante 15 s. Una vez por hora.') } },
  { spec: 'ROG-05-02', id: 'SKL-270', lvl: 250, tier: 5, cat: 'BUFF', types: ['active', 'aoe', 'dot', 'buff', 'mobility'], power: 'ultimate', name: N('תופת הריק', 'Inferno of the Void', 'Infierno del vacío'),
    x: { dur: 20, r: 16, pulses: 8, first: 2, every: 2.5, pulseBeu: 2.5, mul: 2, tele: { range: 12, sector: .95, gap: .35, behind: 1.2 } }, // a huge purple arena with black sparks, 6-10 very strong pulses, every step a teleport behind the monster that way, x2 damage, 20 s, 10 minutes: Roy's. PROPOSED the arena stands where it is cast, the ground under it a look only; TBD 16 m, 8 pulses (2 s, then every 2.5 s), a jump to the nearest foe within 12 m and 54 degrees of the step's way, at most one every .35 s; no foe that way, no move
    e: { tgt: 'self', radius: 16, anim: 'ult', dur: 1.3, el: 'fire', tags: ['buff', 'aoe', 'fire', 'movement'], cost: 60, hits: [], budget: 2.5 }, cdFixed: 600, // budget = ONE pulse on one foe (the cap is held on each pulse). 600 s from the cast, out of Chronos Cut: PROPOSED
    desc: N('זירת אש סגולה ענקית סביב הדמות ל-20 שניות: 8 פעימות חזקות מאוד בכל המפלצות בה. כל צעד הוא שיגור אל מאחורי המפלצת שבכיוון, וכל מכה פי 2.', 'A huge arena of purple fire around you for 20 s: 8 very strong pulses on every monster in it. Every step is a teleport behind the monster that way, and every blow deals x2.', 'Una enorme arena de fuego morado a tu alrededor durante 20 s: 8 pulsos muy fuertes a todos los monstruos dentro. Cada paso es un salto tras el monstruo en esa dirección, y cada golpe hace x2.') },
];
