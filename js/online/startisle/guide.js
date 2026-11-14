// BETA ONLINE, the starting island (Roy 05.11, second brief: "the island must be VERY guided ... assume players don't know the
// game and may never have played an MMORPG"): what to do and why, in plain words, every step of the way. Nothing new to look
// at: it speaks through the game's own channels.
//   * ui.tip (ui.js, once per key ever, Settings > Explanations turns them off): what a thing is, the first time it matters:
//     a quest and the quest list, the '!' and '?' over heads, the masters, the marked monsters, levels, the satchel, the
//     skills, the potions, the map (on the island it shows the island alone: Roy 07.11) and the minimap, handing in, the boat, the arrival
//   * the toast: advice that changes with her, never more than one every few seconds: where to go at her level (the island's
//     own areas and their levels), how the monsters of a hunt compare with her, a potion when her health is low
//   * the gold '!' / '?' and the grey '?' over the island's people (Roy 06.11: a pulsing ring under them up to level 3) (Quests.drawSigns via g.questFolk) and the '!' on the minimap (quests.js
//     extOffer), as the townsfolk's
// Only on the island, only once Kleon's lessons are done (online/tutorial.js teaches moving, talking, running, fighting,
// looting and a skill; this goes on from there), and only into g.flags.si (an older character gets nothing).
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { actionKey } from '../../keys.js';
import { ctlMode } from '../../controls.js';
import { input } from '../../input.js';
import { siteOf, isleLevelAt } from '../../startisle.js';
import { FOLK, MASTERS, CHAIN, GIVER, islandQuests } from './content.js';

const key = (id, pad, touch) => { const m = ctlMode(); return m === 'pad' ? pad : input.touch ? touch : actionKey(id); };
const B = (s) => `<b>${s}</b>`;
const inHe = (s) => 'ב' + s.replace(/^ה/, ''); // (Hebrew 'in the ...': the prefix takes the article's place)
// the island's hunting grounds: where each kind of hunt is, by name (the quests' own sites)
export const AREAS = {
  skala: L('השדות סביב סקאלה', 'the fields round Skala', 'los campos alrededor de Skala'),
  east: L('האחו המזרחי', 'the eastern meadows', 'los prados del este'),
  ridge: L('הרכס הצפוני', 'the northern ridge', 'la cresta norte'),
  ruins: L('ההריסות על הכף המזרחי', 'the ruins on the eastern headland', 'las ruinas del cabo oriental'),
  road: L('הדרך למגדל הישן', 'the road to the old tower', 'el camino a la vieja torre'), // (route79: the boars' road, before Lykon)
};
const AREA_OF = { q_si_nets: 'skala', q_si_crows: 'east', q_si_billy: ['east', 'ridge'], q_si_boars: 'road', q_si_tusk: 'ruins' };
export const PACE = { lowHp: .4, lowMp: .2, again: 75, gap: 6 }; // health / mana share that brings the potion advice, s between repeats, s between any two pieces of advice

export const GX = {
  quest: () => L(`זאת ${B('משימה')}. כל המשימות שלך מופיעות ברשימה בפינה הימנית העליונה: השלב שאת בו מודגש, והחץ האדום מעל הסימן הזהוב על הקרקע מראה לאן ללכת. ${B(key('quests', 'Back', 'כפתור המשימות'))} פותח את יומן המשימות עם כל הפרטים.`,
    `This is a ${B('quest')}. All your quests are listed at the top right: the step you are on is lit, and the red arrow over the gold mark on the ground shows where to go. ${B(key('quests', 'Back', 'the quests button'))} opens the quest log with every detail.`,
    `Esto es una ${B('misión')}. Todas tus misiones aparecen arriba a la derecha: el paso en el que estás se resalta, y la flecha roja sobre la marca dorada en el suelo muestra adónde ir. ${B(key('quests', 'Back', 'el botón de misiones'))} abre el diario de misiones con todos los detalles.`),
  signs: () => L(`${B('!')} זהוב מעל ראש של מישהו: יש לו משימה חדשה בשבילך. גשי ולחצי ${B(key('interact', 'X', 'על כפתור הדיבור'))} כדי לדבר. ${B('?')} זהוב: סיימת, ואפשר לקבל ממנו את הפרס. ${B('?')} אפור: המשימה שלו עוד בדרך. ${B('חץ אדום')} מסמן מקום, חפץ או מפלצת של המשימה.`,
    `A gold ${B('!')} over someone's head: they have a new quest for you. Walk up and press ${B(key('interact', 'X', 'the talk button'))} to talk. A gold ${B('?')}: you are done, and they give you the reward. A grey ${B('?')}: their quest is still under way. A ${B('red arrow')} marks a place, a thing or a monster of the quest.`,
    `Un ${B('!')} dorado sobre la cabeza de alguien: tiene una misión nueva para ti. Acércate y pulsa ${B(key('interact', 'X', 'el botón de hablar'))} para hablar. Un ${B('?')} dorado: has terminado y te da la recompensa. Un ${B('?')} gris: su misión sigue en curso. Una ${B('flecha roja')} marca un lugar, un objeto o un monstruo de la misión.`),
  circle: () => L(`במעגל עומדים ארבעה ${B('מדריכים')}, אחד לכל מקצוע: לוחם, קשת, נוכל ומכשפה. דברי עם כל אחד ובחרי "לראות הדגמה" כדי לראות איך הדרך שלו נלחמת. שום דבר לא נבחר עכשיו: את הדרך בוחרים ברמה 10, ביבשה.`,
    `Four ${B('masters')} stand in the Circle, one for each profession: warrior, archer, rogue and mage. Talk to each and choose "Watch a demonstration" to see how their path fights. Nothing is chosen now: you choose a path at level 10, on the mainland.`,
    `En el Círculo hay cuatro ${B('maestros')}, uno por profesión: guerrero, arquero, pícaro y maga. Habla con cada uno y elige "Ver una demostración" para ver cómo lucha su camino. No eliges nada ahora: el camino se elige a nivel 10, en tierra firme.`),
  kill: () => L(`המפלצות שהמשימה מבקשת מסומנות ב${B('חץ אדום')} מעל הראש. רק הן נספרות, ורק בתוך האזור של המשימה. המונה ברשימת המשימות מראה כמה נשארו.`,
    `The monsters the quest asks for wear a ${B('red arrow')} over their heads. Only they count, and only inside the quest's area. The counter in the quest list shows how many are left.`,
    `Los monstruos que pide la misión llevan una ${B('flecha roja')} sobre la cabeza. Solo cuentan ellos, y solo dentro de la zona de la misión. El contador de la lista de misiones muestra cuántos quedan.`),
  handin: (who) => L(`סיימת את השלב! חזרי אל ${B(who.he)}: היא מסומנת ב${B('?')} והחץ מוביל אלייה. כשתדברי איתה תמסרי את המשימה ותקבלי את הפרס.`,
    `Step done! Go back to ${B(who.en)}: the ${B('?')} marks them and the arrow leads there. Talking to them hands the quest in and gives you the reward.`,
    `¡Paso hecho! Vuelve con ${B(who.es || who.en)}: el ${B('?')} lo marca y la flecha lleva hasta allí. Al hablar entregas la misión y recibes la recompensa.`),
  level: () => L(`${B('עלית רמה!')} החיים, המאנה והכוח שלך גדלים. הרמה של כל מפלצת כתובה ליד השם שלה: הכי טוב להילחם במפלצות ברמה שלך, או אחת מעליה.`,
    `${B('Level up!')} Your health, mana and strength grow. Every monster's level is written by its name: monsters at your level, or one above, are the best to fight.`,
    `${B('¡Subes de nivel!')} Tu vida, tu maná y tu fuerza crecen. El nivel de cada monstruo aparece junto a su nombre: lo mejor es luchar contra monstruos de tu nivel, o uno por encima.`),
  potion: () => L(`${B('החיים שלך נמוכים')} (הפס האדום). שתי שיקוי חיים: ${B(key('potion0', 'D-pad ↓', 'כפתור השיקוי'))}. אם אפשר, התרחקי קודם מהקרב. כשאת לא נלחמת, החיים חוזרים לאט גם לבד.`,
    `${B('Your health is low')} (the red bar). Drink a health potion: ${B(key('potion0', 'D-pad ↓', 'the potion button'))}. If you can, step back from the fight first. Out of a fight your health also comes back slowly by itself.`,
    `${B('Tu vida está baja')} (la barra roja). Bebe una poción de vida: ${B(key('potion0', 'cruceta ↓', 'el botón de poción'))}. Si puedes, aléjate antes de la pelea. Fuera de combate la vida también vuelve sola, despacio.`),
  potionAgain: () => L(`חיים נמוכים: שיקוי ב-${B(key('potion0', 'D-pad ↓', 'כפתור השיקוי'))}`, `Health low: a potion on ${B(key('potion0', 'D-pad ↓', 'the potion button'))}`, `Vida baja: una poción con ${B(key('potion0', 'cruceta ↓', 'el botón de poción'))}`),
  mana: () => L(`${B('המאנה נגמרת')} (הפס הכחול): הכישורים עולים מאנה. שיקוי מאנה: ${B(key('potion1', 'D-pad ↑', 'כפתור שיקוי המאנה'))}, או מכות רגילות, שלא עולות כלום.`,
    `${B('Your mana is running out')} (the blue bar): skills cost mana. A mana potion: ${B(key('potion1', 'D-pad ↑', 'the mana potion button'))}, or plain blows, which cost nothing.`,
    `${B('Te queda poco maná')} (la barra azul): las habilidades cuestan maná. Una poción de maná: ${B(key('potion1', 'cruceta ↑', 'el botón de maná'))}, o golpes normales, que no cuestan nada.`),
  bag: () => L(`מה שאת מרימה נכנס ל${B('תיק')}: ${B(key('inventory', 'View', 'כפתור התיק'))}. שם גם מחליפים נשק ובגדים.`,
    `What you pick up goes into your ${B('satchel')}: ${B(key('inventory', 'View', 'the satchel button'))}. That is also where you change weapons and clothes.`,
    `Lo que recoges va a tu ${B('morral')}: ${B(key('inventory', 'View', 'el botón del morral'))}. Ahí también cambias de arma y de ropa.`),
  skills: () => L(`הכישורים שלך: ${B(key('skills', 'Y (החזיקי)', 'כפתור הכישורים'))}. כל כישור עולה מאנה וצריך זמן להיטען שוב. עוד כישורים תלמדי אחרי שתבחרי דרך.`,
    `Your skills: ${B(key('skills', 'Y (hold)', 'the skills button'))}. Each skill costs mana and needs a moment to charge again. You learn more once you choose a path.`,
    `Tus habilidades: ${B(key('skills', 'Y (mantén)', 'el botón de habilidades'))}. Cada habilidad cuesta maná y tarda un momento en recargarse. Aprenderás más cuando elijas camino.`),
  map: () => L(`ה${B('מפה')} (${B(key('map', 'R3', 'כפתור המפה'))}) מראה כאן את פרוטה בלבד: הכפר, סקאלה, מעגל המדריכים והסימנים של המשימות. ב${B('מפה הקטנה')} בפינה הסימן הזהוב הוא היעד שלך, ה-${B('!')} הם אנשים עם משימות. היבשה תופיע כשתפליגי.`,
    `The ${B('map')} (${B(key('map', 'R3', 'the map button'))}) shows Prote alone here: the village, Skala, the Circle of the Masters and the quest marks. On the ${B('minimap')} in the corner the gold mark is your goal, the ${B('!')} are people with quests. The mainland appears once you sail.`,
    `El ${B('mapa')} (${B(key('map', 'R3', 'el botón del mapa'))}) muestra aquí solo Prote: la aldea, Skala, el Círculo de los Maestros y las marcas de las misiones. En el ${B('minimapa')} de la esquina la marca dorada es tu destino, los ${B('!')} son personas con misiones. Tierra firme aparecerá cuando zarpes.`),
  boat: () => L(`המכתב של ליקון הוא ל${B('כירון')}, שמחכה בכיכר של ${B('אליאה')}, ביבשה. כדי להגיע לשם צריך ${B('סירה')}: נאוסיתואוס מחכה במעגן שמתחת למגדל הישן, והחץ מוביל אליו. ההפלגה היא בכיוון אחד: אי אפשר לחזור לפרוטה, אז סיימי קודם מה שאת רוצה כאן.`,
    `Lykon's letter is for ${B('Chiron')}, who waits on ${B("Elaia's")} square, on the mainland. To get there you need the ${B('boat')}: Nausithous waits at the landing below the old tower, and the arrow leads to him. The crossing is one way: you cannot come back to Prote, so finish what you want here first.`,
    `La carta de Licón es para ${B('Quirón')}, que espera en la plaza de ${B('Elaia')}, en tierra firme. Para llegar necesitas la ${B('barca')}: Nausítoo espera en el embarcadero bajo la vieja torre, y la flecha lleva hasta él. El viaje es de ida: no se puede volver a Prote, así que termina antes lo que quieras aquí.`),
  arrive: () => L(`ברוכה הבאה ליבשה! ${B('כירון')} מחכה בכיכר של אליאה, והחץ מוביל אליו. המפה הגדולה עובדת עכשיו: ${B(key('map', 'R3', 'כפתור המפה'))}.`,
    `Welcome to the mainland! ${B('Chiron')} waits on Elaia's square, and the arrow leads to him. The big map works now: ${B(key('map', 'R3', 'the map button'))}.`,
    `¡Bienvenida a tierra firme! ${B('Quirón')} espera en la plaza de Elaia, y la flecha lleva hasta él. El mapa grande ya funciona: ${B(key('map', 'R3', 'el botón del mapa'))}.`),
  // the advice: where to go at her level, and how a hunt compares with her
  recTake: (lv, who) => L(`את ברמה ${lv}: ל${who.he} יש משימה חדשה בשבילך (ה-${B('!')} במפה הקטנה).`, `You are level ${lv}: ${who.en} has a new quest for you (the ${B('!')} on the minimap).`, `Eres nivel ${lv}: ${who.es || who.en} tiene una misión nueva para ti (el ${B('!')} del minimapa).`),
  recArea: (lv, a, lo, hi) => L(`את ברמה ${lv}: ${a.he} (מפלצות ברמה ${lo}–${hi}) הם הצעד הבא הטוב בשבילך.`, `You are level ${lv}: ${a.en} (monsters of level ${lo}–${hi}) are a good next step for you.`, `Eres nivel ${lv}: ${a.es || a.en} (monstruos de nivel ${lo}–${hi}) son un buen siguiente paso para ti.`),
  recWait: (lv, n, a) => L(`את ברמה ${lv}. המשימה הבאה מחכה לרמה ${n}: בינתיים הילחמי ${inHe(a.he)}.`, `You are level ${lv}. The next quest waits for level ${n}: meanwhile, fight in ${a.en}.`, `Eres nivel ${lv}. La próxima misión espera al nivel ${n}: mientras, lucha en ${a.es || a.en}.`),
  recBoat: (lv) => L(`את ברמה ${lv} ומוכנה ליבשה. הסירה מחכה במעגן שמתחת למגדל הישן.`, `You are level ${lv} and ready for the mainland. The boat waits at the landing below the old tower.`, `Eres nivel ${lv} y estás lista para tierra firme. La barca espera en el embarcadero bajo la vieja torre.`),
  hunt: (lv, lo, hi, a) => L(`במשימה הזאת המפלצות ברמה ${lo}–${hi}, ${inHe(a.he)}. את ברמה ${lv}.`, `In this quest the monsters are level ${lo}–${hi}, in ${a.en}. You are level ${lv}.`, `En esta misión los monstruos son de nivel ${lo}–${hi}, en ${a.es || a.en}. Eres nivel ${lv}.`),
  huntHard: L(' הן חזקות ממך: הילחמי באחת בכל פעם, ושמרי שיקויים מוכנים.', ' They are stronger than you: fight one at a time and keep potions ready.', ' Son más fuertes que tú: lucha contra uno cada vez y ten pociones a mano.'),
  huntOk: L(' זה בדיוק בשבילך.', ' Just right for you.', ' Justo para ti.'),
};

// installs the guide on g.startIsle (online/startisle/index.js gives it what it knows of the island's quests and people)
export function installGuide(g, ui, ctx) {
  const { here, step, act, done, nextOf, folk, met, left } = ctx;
  const QS = Object.fromEntries(islandQuests().map((q) => [q.id, q]));
  const tutDone = () => !!g.flags.tutDone;
  const on = () => g.state === 'play' && !g.cutscene && !g.world?.realm && !!g.player && !g.player.dead && here() && tutDone();
  const flags = () => (g.flags.si ||= {});
  let lastAdvice = -1e9, lastPotion = -1e9, lastLvl = g.hero?.level || 1;
  const now = () => performance.now() / 1000;
  const tip = (k, text) => ui?.tip?.('si_' + k, text);
  // the advice (a toast): one every PACE.gap s at most
  const advise = (html, ms = 6500) => { if (now() - lastAdvice < PACE.gap) return false; lastAdvice = now(); g.ui?.toast?.(t(html), ms); (flags().said ||= []).push(Date.now()); flags().said.splice(0, flags().said.length - 8); return true; };
  // a quest's hunting ground: its first open kill step's site, and the levels there
  const huntOf = (id) => {
    const a0 = AREA_OF[id], area = Array.isArray(a0) ? a0[Math.min(a0.length - 1, g.quests?.focusOf?.(QS[id]) ?? 0)] : a0; if (!area) return null; const s = siteOf(area); if (!s) return null; // (a list: one area per hunt of the quest, by the hunt in focus)
    const lv = [0, 6, 12, 18].map((d) => isleLevelAt(s.x + d, s.z + d)); return { area, lo: Math.min(...lv), hi: Math.max(...lv) };
  };
  // where she should go now, at her level
  function recommend() {
    const lv = g.hero?.level || 1;
    if (step('q_si_letter') === 'boat' && !left()) return GX.recBoat(lv);
    for (const who of ['si_phaedra', 'si_lykon']) { const n = nextOf(who); if (typeof n === 'string') return GX.recTake(lv, FOLK[who].n); }
    const cur = CHAIN.find((id) => act(id) && AREA_OF[id]);
    if (cur) { const h = huntOf(cur); if (h) return GX.recArea(lv, AREAS[h.area], h.lo, h.hi); }
    for (const who of ['si_phaedra', 'si_lykon']) { const n = nextOf(who); if (typeof n === 'number') { const prev = CHAIN.filter((id) => done(id) && AREA_OF[id]).pop(); if (prev) return GX.recWait(lv, n, AREAS[[AREA_OF[prev]].flat().pop()]); } }
    return null;
  }
  // a hunt begins: how its monsters compare with her
  function huntAdvice(id) {
    const h = huntOf(id); if (!h) return null; const lv = g.hero?.level || 1;
    const o = GX.hunt(lv, h.lo, h.hi, AREAS[h.area]), x = h.hi > lv + 1 ? GX.huntHard : GX.huntOk;
    return { he: o.he + x.he, en: o.en + x.en, es: (o.es || o.en) + (x.es || x.en) };
  }
  // the gold marks over the island's people (quests.js drawSigns reads g.questFolk), as the townsfolk wear them
  function signOf(p) {
    if (!here() || !tutDone()) return null;
    const k = p.key;
    // Roy 06.11: one mark a person, '?' (a quest's step ends with her: the reward / the next step) > '!' (a new quest at her
    // level: nextOf) > a grey '?' (hers is under way). The masters and the boatman end a step of a quest under way: '?'
    if (k === 'si_boatman') return step('q_si_letter') === 'boat' && !left() ? '?' : null;
    if (k === 'si_riddler') return done('q_si_quiz') ? null : act('q_si_quiz') ? '?' : '!';
    if (k.startsWith('si_') && MASTERS.some((m) => 'si_' + m.key === k)) return step('q_si_masters') === 'masters' && !met()[k.slice(3)] ? '?' : null;
    if (k === 'si_phaedra') {
      if (step('q_si_masters') === 'phaedra' || ['q_si_nets', 'q_si_crows'].some((id) => step(id) === 'phaedra')) return '?';
      if (typeof nextOf(k) === 'string') return '!';
      return ['q_si_nets', 'q_si_crows', 'q_si_billy'].some((id) => act(id) && GIVER[id] === k && step(id) !== 'lykon') ? 'wait' : null;
    }
    if (k === 'si_lykon') {
      if (['q_si_billy', 'q_si_boars', 'q_si_tusk', 'q_si_letter'].some((id) => step(id) === 'lykon')) return '?';
      if (typeof nextOf(k) === 'string') return '!';
      return ['q_si_boars', 'q_si_tusk'].some((id) => act(id)) || step('q_si_letter') === 'fire' ? 'wait' : null;
    }
    return null;
  }
  const signed = [];
  g.questFolk = () => { signed.length = 0; for (const p of folk.list) { p.questSign = p.rig ? signOf(p) : null; if (p.questSign) signed.push(p); } return signed; };
  // the '!' on the minimap and the map for a quest she can take now (quests.js mapMarkers: extOffer)
  const offers = () => {
    const Q = g.quests; if (!Q) return false; const E = (Q.extOffer ||= {});
    for (const id of CHAIN) if (GIVER[id]) E[id] = () => { if (!here() || nextOf(GIVER[id]) !== id) return null; const at = folk.posOf(GIVER[id]); return at && { x: at.x, z: at.z, sub: FOLK[GIVER[id]].n }; };
    E.q_si_quiz = () => { if (!here() || act('q_si_quiz') || done('q_si_quiz')) return null; const at = folk.posOf('si_riddler'); return at && { x: at.x, z: at.z, sub: FOLK.si_riddler.n }; };
    return true;
  };
  // the watch: what has just changed, and what it calls for
  const seen = { steps: {}, lvl: lastLvl, hp: 1, bag: null };
  let acc = 0, wired = false;
  g.updaters.push({ fn: (dt) => {
    if (!wired) wired = offers();
    if ((acc += dt) < .5) return; acc = 0;
    if (!on()) { lastLvl = g.hero?.level || lastLvl; return; }
    const F = flags(), H = g.hero, P = g.player, Q = g.quests;
    // a quest under way, the first time: what a quest is; the '!' and '?' once someone wears one near her
    if (CHAIN.some((id) => act(id))) { tip('quest', GX.quest()); tip('map', GX.map()); }
    if (folk.list.some((p) => p.questSign && p.rig && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 40)) tip('signs', GX.signs());
    if (step('q_si_masters') === 'masters' && Math.hypot(ctx.circle.x - P.pos.x, ctx.circle.z - P.pos.z) < 40) tip('circle', GX.circle());
    // each island quest's step as it changes: a hunt begins (the marked monsters, how strong they are), a step is done (go
    // back), the boat
    for (const id of CHAIN) {
      const st = Q?.act?.[id], cur = st ? `${st.s}:${step(id) || ''}` : null;
      if (cur === seen.steps[id]) continue;
      const was = seen.steps[id]; seen.steps[id] = cur; if (!st) continue;
      const s = QS[id]?.steps?.[st.s];
      if (s?.k === 'kill') { tip('kill', GX.kill()); if (!was || !String(was).startsWith(st.s + ':')) { const a = huntAdvice(id); if (a && !(F.hunt ||= {})[id + st.s]) { F.hunt[id + st.s] = 1; setTimeout(() => advise(a, 8000), 1200); } } }
      if (was != null && s?.k === 'ext' && (s.id === 'phaedra' || s.id === 'lykon') && QS[id]?.steps?.[st.s - 1]?.k === 'kill') tip('handin', GX.handin(FOLK['si_' + s.id].n));
      if (id === 'q_si_letter' && step(id) === 'boat') tip('boat', GX.boat());
    }
    // a level up: what a level is, then where to go now
    if (H.level > lastLvl) { lastLvl = H.level; tip('level', GX.level()); const r = recommend(); if (r) setTimeout(() => advise(r, 8000), 4000); if (H.level >= 3) tip('skills', GX.skills()); }
    // something in the satchel that was not there: the satchel
    const n = H.items ? Object.values(H.items).filter((v) => v > 0).length : null;
    if (seen.bag != null && n != null && n > seen.bag) tip('bag', GX.bag()); if (n != null) seen.bag = n;
    // health low (with a potion to drink): the potions; again, briefly, now and then
    const hp = H.hp / (H.maxHp || 1), hasHp = (H.count?.('potion_hp') || 0) > 0;
    if (hp < PACE.lowHp && hasHp && seen.hp >= PACE.lowHp) {
      if (!tip('potion', GX.potion()) && now() - lastPotion > PACE.again) { lastPotion = now(); lastAdvice = -1e9; advise(GX.potionAgain(), 4000); }
      else lastPotion = now();
    }
    seen.hp = hp;
    if (H.mp / (H.maxMp || 1) < PACE.lowMp && (H.count?.('potion_mp') || 0) > 0 && g.inCombat?.()) tip('mana', GX.mana());
  } });
  // the arrival on the mainland (voyage.js onArrive -> index.js arrived)
  const arrive = () => { lastAdvice = -1e9; setTimeout(() => ui?.tip?.('si_arrive', GX.arrive()), 2500); };
  return { recommend, huntAdvice, signOf, arrive, advise };
}
