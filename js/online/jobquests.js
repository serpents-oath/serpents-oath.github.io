// BETA ONLINE JOBS, phase 3 (Roy's jobs spec, SerpentsOath_Jobs.md 14.1, 15.1, 15.6, 15.8): Chiron, the quests of the jobs and
// the three new step kinds (15: "trial, sneak, job"). ONLINE ONLY: jobplaces.js installs it, only online (main.js).
//   q_four_paths   (15.1, level 8, Chiron in Elaia) talk to Chiron · swear a first oath (job) -> Water of Lethe (Roy 3.11: the old
//                  "visit a hall" step is gone: from level 1 the four masters stood together in Elaia's Temple of the Four Paths, jobtour.js; removed from the big map 09.11)
//                  (the server: claim_quest_lethe, once a character), 2 healing draughts, 2 nectars (the mana draught), drachmas
//   q_second_oath  (15.1, level 30, Chiron in the first job's hall) talk to Chiron · pass another hall's trial -> the second job
//   q_oath_<job>   (15.6) the trials: warrior a `trial` (three Spartoi rise by Thebes, in time), archer kill 15 Stymphalian
//                  birds, rogue a `sneak` to the sphinx's lair and a chest (the riddle scroll), mage Tiresias by Thebes, 5
//                  herbs by Kirrha, 2 braziers; each ends back with the hall's master, who gives the oath (J.chiron.secondOath)
//   q_job_<job>_1  (15.2-15.5, level 10, phase 6) the first oath's trials, in place of swearing at once: warrior 12 Marathon
//                  bulls, 5 broken shield pieces, "hold the line" (3 waves by the mound in 4 min); archer 8 deer in the grove,
//                  6 boar tusks round Elaia, 6 swinging gourds in 90 s; rogue 3 keys in Athens and Piraeus, a `sneak` into the
//                  den past the watchdogs, the treasure chest; mage 6 moly by Athena's temple, 3 braziers by Elaia, 10 maenads
//                  by night. Each ends back with the master, who swears her (J.chiron.firstOath; jobt1.js gives the oath's skills)
//   q_arrows_scythian (15.8, full) 15 great feathers round Delphi, 10 Stymphalian birds downed from over 10 m -> Scythian
//                  arrows, and Teucer makes them from then on (jobshops.js). The later arrow quests are stubs (STUB_QUESTS).
// The step kinds: `trial`, `sneak` and `job` are run here like `ext` (quests.js EXTK): where they are (quests.ext[id]) and when
// they end (advanceExt).
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import { L } from '../text.js';
import { t } from '../i18n.js';
import { ITEMS } from '../weapons.js';
import { addQuests, QUESTS } from '../quests.js';
import { namedId } from './jobarms.js';
import { resolve } from '../catalog.js';
import { audio } from '../audio.js';
import { GoalMark } from '../marks.js';
import { PEOPLE } from './jobcast.js';
import { Animal } from '../spawner.js';
import { QuestGlints } from './questglints.js';

export const HALL_OF = { warrior: 'marathon', archer: 'grove', rogue: 'den', mage: 'hecate' };
export const MASTER_OF = { warrior: 'kallimachos', archer: 'atalanta', rogue: 'autolycus', mage: 'circe' };
const JOBS = ['warrior', 'archer', 'rogue', 'mage'];
const back = (job) => ({ k: 'ext', id: 'back', job, text: L(`חזרי ל${{ warrior: 'היפוליטה בשדה מרתון', archer: 'אטלנטה בחורשת ארטמיס', rogue: 'אוטוליקוס במאורה', mage: 'דמנמנאוס במקדש הקטה' }[job]}`, `Go back to ${{ warrior: 'Hippolyta on the Plain of Marathon', archer: "Atalanta in Artemis' Grove", rogue: 'Autolycus in his den', mage: 'Damnameneus at the Temple of Hecate' }[job]}`) });

export const JQ = [
  { id: 'q_four_paths', ext: true, giver: { place: 'elaia', role: 'chiron' }, lvl: 8, noReturn: true, expMul: .6, jobs: true,
    title: L('ארבעת השבילים', 'The Four Paths'),
    offer: L('כירון מחכה בכיכר של אליאה. יש ארבע דרכים, ולכל אחת היכל לא רחוק.', "Chiron waits on Elaia's square. There are four paths, each with a hall not far off."),
    steps: [
      { k: 'ext', id: 'chiron', text: L('דברי עם כירון בכיכר של אליאה', "Talk to Chiron on Elaia's square") },
      { k: 'job', text: L('ברמה 10: לכי להיכל של אחת הדרכים (שדה מרתון, חורשת ארטמיס, מאורת אוטוליקוס או מקדש הקטה), בקשי מהמדריך שם את הניסיון שלו, עברי אותו והישבעי שבועה ראשונה', "At level 10: go to the hall of one path (the Plain of Marathon, Artemis' Grove, the Den of Autolycus or the Temple of Hecate), ask its master for his trial, pass it and swear a first oath") },
    ],
    reward: { items: [['potion_hp', 2], ['potion_mp', 2], ['drachma', 300]] } },
  // ---- 15.2-15.5: the first oath's trials (level 10; ~25 min each)
  { id: 'q_job_war_1', ext: true, giver: { place: 'marathon', role: 'kallimachos' }, lvl: 10, noReturn: true, expMul: .8, jobs: true, first: 'warrior',
    title: L('מגן מרתון', 'Shield of Marathon'),
    offer: L('"כל אחד יכול להחזיק חנית. לוחם מחזיק את הקו."', '"Anyone can hold a spear. A warrior holds the line."'),
    steps: [
      { k: 'kill', type: ['marathonBull'], n: 12, at: 'marathon', r: 420, herd: { type: 'marathonBull', n: 5, lvl: 10, d: [88, 112], a: .9, gap: 7 }, text: L('להביס 12 שורי מרתון: העדר רועה באחו שמחוץ למחנה מרתון (החץ מוביל אליו)', 'Defeat 12 Marathon bulls: the herd grazes in the pasture just outside the Marathon camp (the arrow leads there)', 'Derrota a 12 toros de Maratón: la manada pasta en el prado junto al campamento de Maratón (la flecha te lleva)') },
      { k: 'collect', item: 'hoplon_shard', n: 5, at: 'marathon', r: 300, scatter: [44, 100], text: L('למצוא 5 חלקי מגן שבורים בשדה הקרב שסביב המחנה: כל חלק מנצנץ, והחץ מוביל אל הקרוב ביותר', 'Find 5 broken shield pieces on the old battlefield round the camp: each one glints, and the arrow leads to the nearest', 'Encuentra 5 trozos de escudo rotos en el viejo campo de batalla que rodea el campamento: cada uno brilla, y la flecha lleva al más cercano') },
      { k: 'trial', id: 'line', at: 'marathon', r0: 30, r1: 44, secs: 240, waves: [['myrmex', 4, -1], ['maenad', 3, 0], ['marathonBull', 2, 1]], foe: L('תוקף', 'Raider'),
        start: L('היפוליטה: "הם באים! החזיקי את הקו!"', 'Hippolyta: "Here they come! Hold the line!"'), won: L('הקו החזיק. היפוליטה מרימה את החנית שלה אלייך.', 'The line held. Hippolyta raises her spear to you.'),
        text: L('"החזיקי את הקו": שלושה גלים ליד התל בשדה מרתון, בתוך 4 דקות', '"Hold the line": three waves by the mound on the Plain of Marathon, within 4 minutes') },
      back('warrior'),
    ],
    reward: { items: [['potion_hp', 3], ['drachma', 200]] } },
  { id: 'q_job_arc_1', ext: true, giver: { place: 'grove', role: 'atalanta' }, lvl: 10, noReturn: true, expMul: .8, jobs: true, first: 'archer',
    title: L('ציד בחורשה', 'A Hunt in the Grove'),
    offer: L('"נראה אם את יכולה לעמוד בקצב שלי."', '"Let us see if you can keep up with me."'),
    steps: [
      { k: 'kill', type: ['deer'], n: 8, at: 'grove', r: 280, herd: true, text: L('צודי 8 צבאים באחו שליד חורשת ארטמיס, הכפר של אטלנטה (העדר רועה ממש מחוץ לכפר)', "Hunt 8 deer in the meadow beside Artemis' Grove, Atalanta's village (the herd grazes just outside it)") }, // (Roy 11.11: tickHerd keeps the herd there, slower than her)
      { k: 'collect', item: 'boar_tusk', n: 6, hunt: ['boar'], at: 'grove', r: 280, herd: { type: 'boar', n: 4, lvl: 10, d: [95, 120], a: 5.5, gap: 7, drop: 'boar_tusk' }, text: L('לאסוף 6 ניבי חזיר בר: להקת חזירים נוברת בחורש שמעבר לחורשת ארטמיס (החץ מוביל אליה)', "Collect 6 boar tusks: a sounder of boars roots in the wood on the far side of Artemis' Grove (the arrow leads there)", 'Reúne 6 colmillos de jabalí: una piara hoza en el bosque al otro lado de la Arboleda de Ártemis (la flecha te lleva)') },
      { k: 'ext', id: 'gourds', at: 'grove', r0: 16, r1: 30, n: 6, secs: 90, text: L('פגעי ב־6 הדלעות המתנדנדות בחורשת ארטמיס בתוך 90 שניות', "Hit the 6 swinging gourds in Artemis' Grove within 90 seconds") },
      back('archer'),
    ],
    reward: { items: [['potion_hp', 3], ['drachma', 200]] } },
  { id: 'q_job_rog_1', ext: true, giver: { place: 'den', role: 'autolycus' }, lvl: 10, noReturn: true, expMul: .8, jobs: true, first: 'rogue',
    title: L('שבועת הגנבים', "The Thieves' Oath"),
    offer: L('"כולם רוצים להיות גנבים. מעטים יודעים לא להיתפס."', '"Everyone wants to be a thief. Few know how not to get caught."'),
    steps: [
      { k: 'find', item: 'den_key', at: 'den', r0: 70, r1: 110, msg: L('מפתח ברונזה קטן, עם הסימן של אוטוליקוס.', "A small bronze key, with Autolycus' mark."), text: L('למצוא את המפתח הראשון: אוטוליקוס החביא אותו בסבך שמחוץ לכפר שלו (החץ מוביל אליו, והמפתח מנצנץ)', 'Find the first key: Autolycus hid it in the brush just outside his village (the arrow leads to it, and the key glints)', 'Encuentra la primera llave: Autólico la escondió en la maleza junto a su aldea (la flecha lleva hasta ella, y la llave brilla)') },
      { k: 'find', item: 'den_key', at: 'den', r0: 120, r1: 160, msg: L('המפתח השני, קבור בעפר.', 'The second key, buried in the dirt.', 'La segunda llave, enterrada en la tierra.'), text: L('למצוא את המפתח השני, קצת רחוק יותר מהכפר (החץ מוביל אליו)', 'Find the second key, a little farther out from the village (the arrow leads to it)', 'Encuentra la segunda llave, un poco más lejos de la aldea (la flecha lleva hasta ella)') },
      { k: 'find', item: 'den_key', at: 'den', r0: 165, r1: 198, msg: L('המפתח השלישי. אוטוליקוס החביא אותם טוב.', 'The third key. Autolycus hid them well.'), text: L('למצוא את המפתח השלישי, הרחוק ביותר, עדיין בשדות שסביב הכפר (החץ מוביל אליו)', 'Find the third key, the farthest, still in the fields round the village (the arrow leads to it)', 'Encuentra la tercera llave, la más lejana, aún en los campos que rodean la aldea (la flecha lleva hasta ella)') },
      { k: 'sneak', id: 'den', at: 'den', r0: 7, r1: 11, yard: true, toward: 'athenai', startD: 55, guards: 3, text: L('לכי לסימן ליד הכפר ועברי בשקט בין כלבי השמירה עד התיבה. אם כלב נובח, חזרי לסימן', 'Go to the mark near the village and sneak between the watchdogs to the chest. If a dog barks, go back to the mark.', 'Ve a la marca cerca de la aldea y avanza en silencio entre los perros guardianes hasta el cofre. Si un perro ladra, vuelve a la marca.') },
      { k: 'chest', from: 'prev', r0: 0, r1: 2, yard: true, items: [['drachma', 120]], text: L('פתחי את תיבת האוצר עם המפתחות', 'Open the treasure chest with the keys') },
      back('rogue'),
    ],
    reward: { items: [['potion_hp', 3], ['drachma', 150]] } },
  { id: 'q_job_mag_1', ext: true, giver: { place: 'hecate', role: 'circe' }, lvl: 10, noReturn: true, expMul: .8, jobs: true, first: 'mage',
    title: L('השבועה של הקטה', "Hecate's Oath"),
    offer: L('"מולי. העשב היחיד שמגן מפניי. תביאי לי שישה, ונצחק על זה יחד."', '"Moly. The one herb that guards against me. Bring me six, and we shall laugh about it together."'),
    steps: [
      { k: 'collect', item: 'moly', n: 6, at: 'temple', r: 260, scatter: [45, 105], text: L('לאסוף 6 עשבי מולי סביב מקדש אתנה, הליכה קצרה ממקדש הקטה: כל עשב מנצנץ, והחץ מוביל אל הקרוב ביותר', "Gather 6 moly herbs round Athena's temple, a short walk from the Temple of Hecate: each one glints, and the arrow leads to the nearest", 'Reúne 6 hierbas moly alrededor del templo de Atenea, a un paseo del Templo de Hécate: cada una brilla, y la flecha lleva a la más cercana') },
      { k: 'use', at: 'elaia', r0: 90, r1: 170, shrine: true, label: L('להדליק את המבער', 'Light the brazier'), msg: L('להבה סגולה עולה מהמבער.', 'A violet flame rises from the brazier.'), text: L('הדליקי את המבער הראשון בפרשת דרכים ליד אליאה', 'Light the first brazier at a crossroads by Elaia') },
      { k: 'use', at: 'elaia', r0: 180, r1: 260, shrine: true, label: L('להדליק את המבער', 'Light the brazier'), msg: L('הלהבה השנייה. משהו מקשיב.', 'The second flame. Something is listening.'), text: L('הדליקי את המבער השני בפרשת דרכים רחוקה יותר מאליאה', 'Light the second brazier, at a crossroads farther from Elaia') },
      { k: 'use', at: 'elaia', r0: 270, r1: 360, shrine: true, label: L('להדליק את המבער', 'Light the brazier'), msg: L('שלוש להבות, שלוש דרכים. הקטה רואה אותך.', 'Three flames, three roads. Hecate sees you.'), text: L('הדליקי את המבער השלישי בפרשת הדרכים הרחוקה ביותר מאליאה', 'Light the third brazier, at the farthest crossroads from Elaia') },
      { k: 'kill', type: ['maenad'], n: 10, at: 'hecate', r: 300, herd: { type: 'maenad', n: 4, lvl: 10, d: [90, 115], a: 1.2, gap: 7 }, text: L('להביס 10 מאינדות: הן חוגגות באחו שליד מקדש הקטה, ביום ובלילה (החץ מוביל אליהן)', 'Defeat 10 maenads: they revel in the meadow beside the Temple of Hecate, by day and by night (the arrow leads there)', 'Derrota a 10 ménades: celebran en el prado junto al Templo de Hécate, de día y de noche (la flecha te lleva)') },
      back('mage'),
    ],
    reward: { items: [['potion_mp', 3], ['drachma', 200]] } },
  { id: 'q_second_oath', ext: true, giver: { place: 'elaia', role: 'chiron' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('השבועה השנייה', 'The Second Oath'),
    offer: L('ברמה 30 האלים מאפשרים שבועה שנייה, לדרך נוספת.', 'At level 30 the gods allow a second oath, for another path.'),
    steps: [
      { k: 'ext', id: 'chiron', text: L('דברי עם כירון בכיכר של אליאה', "Talk to Chiron on Elaia's square") },
      { k: 'ext', id: 'oath', text: L('לכי להיכל של מקצוע אחר (לא של המקצוע שלך), בקשי מהמדריך שם את "ניסיון השבועה השנייה" ועברי אותו', 'Go to the hall of a job other than yours, ask its master for "The Second Oath trial" and pass it') },
    ],
    reward: { items: [['potion_hp', 3]] } },
  { id: 'q_oath_warrior', ext: true, giver: { place: 'marathon', role: 'kallimachos' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('ניסיון השבועה: הספרטוי', 'The Oath Trial: the Spartoi'),
    offer: L('שיני הדרקון של קדמוס עוד זרועות באדמה של תבאי. שלושה לוחמים יצמחו מהן. הביסי אותם.', "The dragon's teeth Cadmus sowed still lie in the earth of Thebes. Three warriors will rise from them. Beat them."),
    steps: [
      { k: 'trial', id: 'spartoi', n: 3, at: 'thebai', r0: 130, r1: 230, secs: 150, text: L('בשדה ליד תבאי: הביסי את שלושת הספרטוי בזמן', 'In the field by Thebes: beat the three Spartoi in time') },
      back('warrior'),
    ],
    reward: { items: [['potion_hp', 2]] } },
  { id: 'q_oath_archer', ext: true, giver: { place: 'grove', role: 'atalanta' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('ניסיון השבועה: ציפורי סטימפלוס', 'The Oath Trial: the Stymphalian Birds'),
    offer: L('ציפורי הנחושת של סטימפלוס. חמש־עשרה מהן, והעין שלך תהיה של קשתת.', "The bronze birds of Stymphalos. Fifteen of them, and your eye will be an archer's."),
    steps: [
      { k: 'kill', type: ['stymphalian'], n: 15, at: 'stymphalos', r: 700, text: L('הביסי 15 ציפורי סטימפלוס', 'Down 15 Stymphalian birds') },
      back('archer'),
    ],
    reward: { items: [['potion_hp', 2]] } },
  { id: 'q_oath_rogue', ext: true, giver: { place: 'den', role: 'autolycus' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('ניסיון השבועה: מגילת החידות', 'The Oath Trial: the Scroll of Riddles'),
    offer: L('הספינקס ישנה על מגילת החידות שלה, ליד תבאי. תביאי לי אותה. ואם היא פוקחת עין, חוזרים להתחלה.', 'The sphinx sleeps on her scroll of riddles, near Thebes. Bring it to me. And if she opens an eye, you start again.'),
    steps: [
      { k: 'sneak', id: 'sphinx', at: 'thebai', r0: 160, r1: 260, text: L('התגנבי אל המאורה של הספינקס ליד תבאי בלי שאף מפלצת תבחין בך', "Sneak to the sphinx's lair near Thebes without any monster noticing you") },
      { k: 'chest', from: 'prev', r0: 1, r1: 3, items: [['riddle_scroll', 1]], text: L('גנבי את מגילת החידות מהתיבה', 'Steal the scroll of riddles from the chest') },
      back('rogue'),
    ],
    reward: { items: [['potion_hp', 2]] } },
  { id: 'q_oath_mage', ext: true, giver: { place: 'hecate', role: 'circe' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('ניסיון השבועה: עיני העיוור', "The Oath Trial: the Blind Man's Eyes"),
    offer: L('טירסיאס רואה את מה שאחרים לא. לכי אליו לתבאי, ועשי מה שהוא אומר.', 'Tiresias sees what others cannot. Go to him by Thebes, and do as he says.'),
    steps: [
      { k: 'ext', id: 'tiresias', at: 'thebai', r0: 70, r1: 130, text: L('דברי עם טירסיאס, הנביא העיוור, ליד תבאי', 'Talk to Tiresias, the blind seer, by Thebes') },
      { k: 'collect', item: 'kirrha_herb', n: 5, at: 'kirrha', r: 320, text: L('אספי 5 עשבים ליד קירה', 'Gather 5 herbs near Kirrha') },
      { k: 'use', at: 'thebai', r0: 50, r1: 110, shrine: true, label: L('להדליק את המבער', 'Light the brazier'), msg: L('העשבים בוערים באש סגולה.', 'The herbs burn with a violet flame.'), take: [['kirrha_herb', 2]], text: L('הדליקי את המבער הראשון ליד תבאי', 'Light the first brazier by Thebes') },
      { k: 'use', at: 'thebai', r0: 50, r1: 110, shrine: true, label: L('להדליק את המבער', 'Light the brazier'), msg: L('העשן מתפתל למעלה כמו נחש.', 'The smoke coils upward like a serpent.'), take: [['kirrha_herb', 3]], text: L('הדליקי את המבער השני ליד תבאי', 'Light the second brazier by Thebes') },
      back('mage'),
    ],
    reward: { items: [['potion_mp', 3]] } },
  { id: 'q_arrows_scythian', ext: true, giver: { place: 'grove', role: 'atalanta' }, lvl: 30, noReturn: true, expMul: .6, jobs: true,
    title: L('חצים סקיתיים', 'Scythian Arrows'),
    offer: L('"חיצי ארד טובים לצבאים. לא למה שמחכה לך."', '"Bronze arrows are fine for deer. Not for what waits for you."'),
    steps: [
      { k: 'collect', item: 'great_feather', n: 15, questItem: true, hunt: ['harpy'], at: 'delphoi', r: 800, text: L('אספי 15 נוצות גדולות מעופות סביב דלפי', 'Collect 15 great feathers from birds round Delphi') },
      { k: 'ext', id: 'ranged', n: 10, at: 'stymphalos', text: L('הפילי 10 ציפורי סטימפלוס ליד סטימפלוס, מטווח של יותר מ־10 מ׳', 'Down 10 Stymphalian birds round Stymphalos, from more than 10 m') },
      back('archer'),
    ],
    reward: { items: [['arrows:arc_scythian_arrows', 1]] } },
];
// 15.8: the later arrow quests, written down, not yet playable (they need monsters and places phases 6-7 bring); the shop says so
export const STUB_QUESTS = [
  { id: 'q_arrows_gryphon', lvl: 80, giver: 'teucer', title: L('נוצות הגריפון', 'Gryphon Feathers') },
  { id: 'q_arrows_hydra', lvl: 140, giver: 'teucer', title: L('הדם של ההידרה', "The Hydra's Blood") },
  { id: 'q_arrows_apollo', lvl: 200, giver: 'atalanta', title: L('אש השמש', 'Fire of the Sun') },
];
export const JQ_BY = Object.fromEntries(JQ.map((q) => [q.id, q]));
const FIRST_KEY = { warrior: 'war', archer: 'arc', rogue: 'rog', mage: 'mag' };
const FIRSTS = JQ.filter((q) => q.first);
export const TRIALS = [['q_oath_warrior', 'spartoi'], ['q_job_war_1', 'line']]; // (quest, step id) of every `trial` (exported, phase 7, Roy 28.10: js/online/jobs/* add their own)
export const SNEAKS = [['q_oath_rogue', 'sphinx'], ['q_job_rog_1', 'den']]; // and of every `sneak`

// the quests' own items (the herbs, the scroll, the feathers): quest items, never sold
function addItems() {
  const reg = (id, o) => { ITEMS[id] ||= { id, kind: 'quest', stack: true, ...o }; };
  reg('kirrha_herb', { color: '#7ab84a', name: L('עשב מקירה', 'Herb of Kirrha', 'Hierba de Cirra'), desc: L('עשב מר שגדל בין הסלעים ליד קירה. טירסיאס ביקש חמישה.', 'A bitter herb that grows among the rocks by Kirrha. Tiresias asked for five.', 'Una hierba amarga que crece entre las rocas junto a Cirra. Tiresias pidió cinco.') });
  reg('riddle_scroll', { color: '#e8d8a8', name: L('מגילת החידות', 'Scroll of Riddles', 'Pergamino de los enigmas'), desc: L('החידות של הספינקס. אוטוליקוס רוצה אותה.', "The sphinx's riddles. Autolycus wants it.", 'Los enigmas de la esfinge. Autólico lo quiere.') });
  reg('hoplon_shard', { color: '#c8902a', name: L('חלק של מגן', 'Shield Piece', 'Trozo de escudo'), desc: L('שבר של הופלון ארד מהקרב הגדול. היפוליטה ביקשה חמישה.', 'A shard of a bronze hoplon from the great battle. Hippolyta asked for five.', 'Un fragmento de un hoplon de bronce de la gran batalla. Hipólita pidió cinco.') });
  reg('moly', { color: '#e8f0ff', name: L('מולי', 'Moly', 'Moly'), desc: L('עשב עם שורש שחור ופרח לבן כחלב. מגן מפני כישופים.', 'A herb with a black root and a milk-white flower. It guards against spells.', 'Una hierba de raíz negra y flor blanca como la leche. Protege de los hechizos.') });
  reg('den_key', { color: '#c8a050', name: L('מפתח המאורה', 'Den Key', 'Llave de la guarida'), desc: L('אחד משלושת המפתחות שאוטוליקוס החביא.', 'One of the three keys Autolycus hid.', 'Una de las tres llaves que escondió Autólico.') });
  reg('great_feather', { color: '#f2eee4', name: L('נוצה גדולה', 'Great Feather', 'Pluma grande'), desc: L('נוצת כנף ארוכה וחזקה, טובה לחיצים.', 'A long, strong flight feather, good for arrows.', 'Una pluma de vuelo larga y fuerte, buena para flechas.') });
}

// ------------------------------------------------------------------------------------------- install
// ctx (jobplaces.js): { hall(job) -> {x, z, place, name}, npcPos(key) -> {x, z} | null, placeTiresias(on, at) }
export function installJobQuests(g, ctx) {
  addItems();
  for (const q of JQ) for (const s of q.reward.items || []) if (typeof s[0] === 'string' && s[0].startsWith('arrows:')) { const id = namedId(s[0].slice(7)); s[0] = id && resolve(id) ? id : 'potion_hp'; }
  addQuests(JQ);
  const F = () => (g.flags.jq ||= { herbs: [] }); // this module's own state in the save (g.flags)
  const Q = () => g.quests, act = (id) => !!Q()?.act?.[id], stepOf = (id) => Q()?.extStep(id), done = (id) => !!Q()?.done?.has(id);
  const toast = (x, ms = 4000) => (ctx?.ui || g.ui)?.toast?.(t(x), ms);
  const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };
  let trial = null, sneak = null, herbs = [], sphinx = null, acc = 0, hooked = null;

  // where each step of ours is (the tracker's arrow, the map's goal)
  const where = (q, s) => {
    const J = g.jobs, Qs = Q();
    if (s.id === 'chiron') return ctx.npcPos('chiron') || ctx.elaia();
    if (s.k === 'job') { const p = g.player?.pos; let best = null, bd = Infinity; for (const j of JOBS) { const h = ctx.hall(j); if (!h?.known()) continue; const d = p ? Math.hypot(h.x - p.x, h.z - p.z) : 0; if (d < bd) { bd = d; best = h; } } return best && ctx.npcPos(MASTER_OF[best.job]); }
    if (s.id === 'oath') { for (const j of JOBS) if (act('q_oath_' + j)) return Qs.targetOf(JQ_BY['q_oath_' + j]); const p = g.player?.pos; let best = null, bd = Infinity; for (const j of JOBS) { if (j === J?.active || !ctx.hall(j)?.known()) continue; const h = ctx.hall(j), d = p ? Math.hypot(h.x - p.x, h.z - p.z) : 0; if (d < bd) { bd = d; best = h; } } return best && { x: best.x, z: best.z }; }
    if (s.id === 'back') return ctx.npcPos(MASTER_OF[s.job]) || ctx.hall(s.job);
    if (s.k === 'trial' || s.id === 'tiresias' || s.id === 'gourds') return Qs.spotFor(q, s);
    if (s.k === 'sneak') { const B = Qs.spotFor(q, s); if (!B) return null; return sneak?.go ? B : startOf(B, s); }
    if (s.id === 'ranged') { const p = T.PLACES[s.at]; return p && { x: p.x, z: p.z }; }
    return null;
  };
  // the sneak's start: 70 m from the lair, toward Thebes (the den's: s.startD toward s.toward)
  const startOf = (B, s = {}) => { const c = T.PLACES[s.toward || 'thebai'], dx = c.x - B.x, dz = c.z - B.z, d = Math.hypot(dx, dz) || 1, D = s.startD || 70; return { x: B.x + dx / d * D, z: B.z + dz / d * D }; };

  // g.quests is made after this (main.js startGame): hook it once it is there
  function hook(Qs) {
    if (hooked === Qs) return; hooked = Qs;
    for (const q of JQ) Qs.ext[q.id] = (s) => where(q, s);
    const complete0 = Qs.complete.bind(Qs);
    Qs.complete = (q) => { const r = complete0(q); if (q.id === 'q_four_paths') g.jobs?.claimLethe?.('q_four_paths'); if (q.id === 'q_arrows_scythian') toast(L('טאוקרוס יודע עכשיו להכין לך חיצים סקיתיים.', 'Teucer now knows how to make you Scythian arrows.'), 5000); return r; };
    // the arrow: a pack's site, the nearest scattered find (arrowOf below)
    const target0 = Qs.targetOf.bind(Qs);
    Qs.targetOf = (q) => { const r = JQ_BY[q?.id] && Qs.act[q.id] ? arrowOf(Qs, q) : undefined; return r === undefined ? target0(q) : r; };
    const kill0 = Qs.onKill.bind(Qs);
    Qs.onKill = (e) => {
      kill0(e);
      if (e.questHerd && e.packKey) packKilled(e);
      const p = g.player?.pos;
      if (trial && e.trialFoe === trial.key) { const st = Qs.act[trial.q.id]; if (st) { st.n++; if (trial.foes.every((f) => f.dead)) { if (trial.wave + 1 < trial.waves.length) nextWave(); else endTrial(true); } else g.autosave?.(); } }
      if (stepOf('q_arrows_scythian') === 'ranged' && e.type === 'stymphalian' && p && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > 10) {
        const st = Qs.act.q_arrows_scythian; st.n++; if (st.n >= 10) Qs.advanceExt('q_arrows_scythian', 'ranged'); else { g.autosave?.(); Qs.refreshMarks(); }
      } else if (stepOf('q_arrows_scythian') === 'ranged' && e.type === 'stymphalian') toast(L('קרוב מדי: רק מטווח של יותר מ־10 מ׳ זה נחשב.', 'Too close: it only counts from more than 10 m.'), 2500);
    };
  }

  // ---- trial (15: "waves of monsters in a limited time at a marked place; fail -> the step starts over")
  // s.waves: [[type, n, level offset from hers], ...] one after the other (phase 6, "hold the line"); the Spartoi: one wave of
  // three stone soldiers at 30
  function startTrial(q, s, at) {
    const key = q.id + ':' + (g.time | 0), waves = s.waves || [['stoneSoldier', s.n, null]];
    trial = { q, s, at, key, t: s.secs || 150, foes: [], waves, wave: -1 };
    g.trial = true; Q().act[q.id].n = 0;
    toast(s.start || L('האדמה רועדת. שיני הדרקון נובטות!', "The ground shakes. The dragon's teeth sprout!"), 4500); sfx('discover'); g.shake?.(.5);
    nextWave();
  }
  function nextWave() {
    const T0 = trial; if (!T0) return; T0.wave++; T0.foes = T0.foes.filter((f) => !f.dead);
    const [type, n, dl] = T0.waves[T0.wave], at = T0.at, s = T0.s, lv = dl == null ? 30 : Math.max(1, (g.hero?.level || 10) + dl);
    if (T0.wave > 0) { toast(L(`גל ${T0.wave + 1} מתוך ${T0.waves.length}!`, `Wave ${T0.wave + 1} of ${T0.waves.length}!`), 2500); sfx('bell'); }
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + .4 + T0.wave, x = at.x + Math.sin(a) * 9, z = at.z + Math.cos(a) * 9;
      const e = g.spawnEnemy?.(type, x, z, { level: lv, spawnFx: true }); if (!e) continue;
      e.trialFoe = T0.key; if (type === 'stoneSoldier' && !s.waves) { e.spartos = true; e.name = L('ספרטוס', 'Spartos'); } else if (s.foe) e.name = s.foe;
      if (e.state === 'idle' || e.state === 'lurk') e.state = 'chase';
      T0.foes.push(e);
      g.fx?.spawn?.(new THREE.Vector3(x, g.world.ground(x, z) + .3, z), 24, { colors: ['#6a4a2a', '#a8884a', '#e8d9a0'], speed: 4, life: 1, gravity: 6, size: .2, spread: 1 });
    }
  }
  function endTrial(won, why) {
    if (!trial) return; const { q, s, foes } = trial; trial = null; g.trial = false;
    for (const e of foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    if (won) { toast(s.won || L('הספרטוי חוזרים לאדמה. עברת את הניסיון.', 'The Spartoi sink back into the earth. You passed the trial.'), 5000); sfx('quest_done'); Q().advanceExt(q.id, s.id); }
    else { Q().act[q.id] && (Q().act[q.id].n = 0); if (why !== '') toast(why || L('הניסיון נכשל. חזרי לסימן כדי לנסות שוב.', 'The trial failed. Go back to the mark to try again.'), 5000); Q().refreshMarks(); }
  }
  // ---- sneak (15: "from point to point with no monster noticing; noticed -> back to the start")
  // phase 7 hook (Roy 28.10, the rogue's later tiers): s.guardType / guardName / guardSeen / guardDone change the guards and the lines
  // s.guards (phase 6, the den): watchdogs on the way in, off the straight line, that only see her close; one that gives chase
  // sends her back to the start (the dogs go back to their posts)
  let dogs = [];
  const dropDogs = () => { for (const e of dogs) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); } dogs = []; };
  function tickSneak(q, s, p) {
    const B = Q().spotFor(q, s); if (!B) return;
    sneak ||= { go: false };
    const A = startOf(B, s);
    if (!sneak.go) { if (Math.hypot(p.x - A.x, p.z - A.z) < 6) { sneak.go = true; toast(L('מכאן בשקט. אם מפלצת תבחין בך, חוזרים לכאן.', 'Quietly from here. If a monster notices you, you come back here.'), 5000); sfx('magic'); Q().refreshMarks(); } return; }
    if (s.guards) { // the watchdogs: posts along the way, side to side
      if (!dogs.length || dogs.every((e) => e.dead)) { dropDogs(); for (let i = 0; i < s.guards; i++) { const k = (i + 1) / (s.guards + 1), side = (i % 2 ? 1 : -1) * 6.5, dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1, x = A.x + dx * k - dz / d * side, z = A.z + dz * k + dx / d * side; const e = g.spawnEnemy?.(s.guardType || 'wolf', x, z, { level: Math.max(8, (g.hero?.level || 10) - 1) }); if (!e) continue; e.aggro = 7; e.lairGuard = true; e.watchdog = true; e.noExp = true; e.name = s.guardName || L('כלב שמירה', 'Watchdog'); dogs.push(e); } }
    } else if (!sphinx || sphinx.dead) { const d = Math.hypot(p.x - B.x, p.z - B.z); if (d < 140) { sphinx = g.spawnEnemy?.('sphinx', B.x + 12, B.z + 10, { level: 33, elite: true }); if (sphinx) { sphinx.aggro = 10; sphinx.lairGuard = true; } } } // the sphinx sleeps by her lair (the elite of Boeotia), 16 m off the chest
    for (const e of g.enemies || []) {
      if (e.dead || e.animal || e.state !== 'chase') continue;
      if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > 35) continue;
      sneak.go = false; if (s.guards) dropDogs(); toast(s.guards ? (s.guardSeen || L('כלב שמירה נבח! חזרי לנקודת ההתחלה.', 'A watchdog barked! Back to the starting point.')) : L('ראו אותך! חזרי לנקודת ההתחלה.', 'You were seen! Back to the starting point.'), 4500); sfx('bell'); Q().refreshMarks(); return;
    }
    if (Math.hypot(p.x - B.x, p.z - B.z) < 5) { sneak = null; dropDogs(); toast(s.guards ? (s.guardDone || L('הגעת לחדר האוצר בלי שאף כלב שמע.', 'You reached the treasure room without a dog hearing you.')) : L('הגעת למאורה בלי שאיש ראה.', 'You reached the lair unseen.'), 4000); Q().advanceExt(q.id, s.id); }
  }
  // ---- scattered finds (phase 6: shield pieces on the plain, moly by the temple): a few glinting on the ground while she is near
  // (the spots are fixed per quest step; the ones she picked up are kept in F().sc as a bit mask per item)
  const scat = {}, scatSpots = {};
  function scatterSpots(q, s) {
    const key = q.id + ':' + s.item;
    if (scatSpots[key]) return scatSpots[key];
    const c = T.PLACES[s.at], out = [];
    if (!c) return out;
    for (let k = 0; out.length < s.n && k < 140; k++) {
      const a = k * 2.399 + q.id.length, r = s.scatter[0] + (k * 37 % (s.scatter[1] - s.scatter[0])), x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = T.heightAt(x, z);
      if (h > 1.5 && T.waterAt(x, z, h, T.coastDist(x, z)) == null && T.roadAt(x, z) > 3 && Math.abs(T.heightAt(x + 3, z) - h) < 2 && Math.abs(T.heightAt(x, z + 3) - h) < 2 && !out.some((o) => Math.hypot(o.x - x, o.z - z) < 14)) out.push({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
    }
    return (scatSpots[key] = out);
  }
  // the spots still to find: as many as she still needs, the ones not picked up first
  function scatterLeft(q, s) {
    const all = scatterSpots(q, s), sc = (F().sc ||= {}), need = Math.max(0, s.n - (g.hero?.count(s.item) || 0));
    let mask = sc[s.item] | 0;
    const left = all.map((o, i) => ({ ...o, i })).filter((o) => !((mask >> o.i) & 1));
    for (let i = 0; left.length < need && i < all.length; i++) if ((mask >> i) & 1) { mask &= ~(1 << i); left.push({ ...all[i], i }); }
    if (mask !== (sc[s.item] | 0)) sc[s.item] = mask;
    return need ? left : [];
  }
  function tickScatter(q, s, p, dt) {
    const c = T.PLACES[s.at], S0 = (scat[s.item] ||= { rec: {} }), sc = (F().sc ||= {}), left = scatterLeft(q, s);
    if (!c || !left.length || Math.hypot(p.x - c.x, p.z - c.z) > s.scatter[1] + 120) { S0.rec = {}; return; }
    for (const sp of left) {
      const h = S0.rec[sp.i];
      if (!h) { g.dropLoot?.(s.item, 1, sp.x, sp.z, true); S0.rec[sp.i] = { loot: g.pickups?.[g.pickups.length - 1], fx: 0, n0: g.hero.count(s.item) }; continue; }
      if (!g.pickups?.includes(h.loot)) { if (g.hero.count(s.item) > h.n0) sc[s.item] = (sc[s.item] | 0) | (1 << sp.i); delete S0.rec[sp.i]; continue; }
      h.n0 = g.hero.count(s.item);
      const lp = h.loot.pos || sp;
      glintAt.push({ x: lp.x, z: lp.z });
      if ((h.fx -= dt) <= 0) { h.fx = .8; g.fx?.spawn?.(new THREE.Vector3(lp.x, g.world.ground(lp.x, lp.z) + .6, lp.z), 6, { colors: ['#fff6c0', '#ffffff', '#ffd24a'], speed: 1.4, life: .9, gravity: -1, size: .12, spread: .5 }); }
    }
  }
  // ---- the glints: a soft light on the ground over each find still lying there (questglints.js)
  const glints = new QuestGlints(g); let glintAt = [];
  g.updaters.push({ fn: () => { if (glints.items.length) glints.update(g.time || 0); } });
  // ---- the packs (a step with herd: {type, n, lvl, at, a, d, gap, drop}): a few monsters by a hall, coming back after each kill
  const packs = {}, packSites = {};
  let questById = null, questCount = -1;
  const questOf = (id) => { if (questCount !== QUESTS.length) { questCount = QUESTS.length; questById = new Map(QUESTS.map((q) => [q.id, q])); } return questById.get(id); };
  const hallOf = (id) => g.jobPlaces?.HALLS?.[id] || T.PLACES[id];
  function packSite(q, i, s) {
    const key = q.id + ':' + i;
    if (packSites[key]) return packSites[key];
    const c = hallOf(s.at), H = s.herd;
    if (!c) return null;
    for (let k = 0; k < 36; k++) {
      const a = H.a + k * .35 * (k % 2 ? -1 : 1), r = H.d[0] + (k % 3) * (H.d[1] - H.d[0]) / 2, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = T.heightAt(x, z);
      if (h < 1.6 || T.waterAt(x, z, h, T.coastDist(x, z)) != null || T.coastDist(x, z) < 14 || T.roadAt(x, z) < 12) continue;
      let flat = true;
      for (let j = 0; j < 6 && flat; j++) { const b = j / 6 * Math.PI * 2; if (Math.abs(T.heightAt(x + Math.cos(b) * 8, z + Math.sin(b) * 8) - h) > 2.2) flat = false; }
      if (flat) return (packSites[key] = { x: Math.round(x), z: Math.round(z) });
    }
    return (packSites[key] = { x: Math.round(c.x + Math.sin(H.a) * H.d[0]), z: Math.round(c.z + Math.cos(H.a) * H.d[0]) });
  }
  function tickPack(q, i, s, p) {
    const key = q.id + ':' + i, H = s.herd, at = packSite(q, i, s), P = (packs[key] ||= { list: [], due: [] });
    if (!at) return;
    P.list = P.list.filter((e) => !e.dead && g.enemies.includes(e));
    const d = Math.hypot(p.x - at.x, p.z - at.z), now = g.time || 0;
    if (d > 230) { dropPack(key); return; }
    if (d > 170 || g.cutscene) return;
    P.due = P.due.filter((t0) => t0 > now).slice(0, Math.max(0, H.n - P.list.length));
    for (let k = P.list.length + P.due.length; k < H.n; k++) {
      const a = (P.made = (P.made | 0) + 1) * 2.4, r = 2 + (P.made % 3) * 2.2, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
      const e = g.spawnEnemy?.(H.type, x, z, { level: H.lvl, spawnFx: d < 60 });
      if (!e) break;
      e.questHerd = q.id; e.packKey = key; e.packDrop = H.drop || null; P.list.push(e);
    }
  }
  function packKilled(e) {
    const P = packs[e.packKey], q = JQ_BY[e.questHerd];
    if (!P || !q) return;
    const i = +e.packKey.split(':')[1], s = q.steps[i], H = s?.herd;
    if (!H) return;
    P.due.push((g.time || 0) + (H.gap || 7));
    if (e.packDrop && (g.hero?.count(e.packDrop) || 0) < s.n && !e._remoteKill) g.dropLoot?.(e.packDrop, 1, e.pos.x + .6, e.pos.z + .4);
  }
  function dropPack(key) {
    const P = packs[key];
    if (!P) return;
    for (const e of P.list) if (!e.dead) { e.dead = true; e.dispose?.(); }
    if (P.list.length) g.enemies = g.enemies.filter((e) => !e.dead || !P.list.includes(e));
    delete packs[key];
  }
  // the arrow for our quests' steps: a pack's site (inside it when she is there), the nearest find still lying
  function arrowOf(Qs, q) {
    const s = Qs.step(q) && q.steps[Qs.focusOf(q)], p = g.player?.pos;
    if (!s) return;
    if (s.herd) {
      const at = s.herd === true ? (herdAt ||= herdSpot()) : packSite(q, q.steps.indexOf(s), s);
      if (!at) return undefined;
      return p && Math.hypot(p.x - at.x, p.z - at.z) < 18 ? { x: at.x, z: at.z, inside: true } : { x: at.x, z: at.z };
    }
    if (s.k === 'collect' && s.scatter) {
      const left = scatterLeft(q, s);
      if (!left.length) return;
      let best = left[0], bd = Infinity;
      if (p) for (const o of left) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; best = o; } }
      const lp = scat[s.item]?.rec?.[best.i]?.loot?.pos;
      return lp ? { x: lp.x, z: lp.z } : { x: best.x, z: best.z };
    }
  }
  // ---- the swinging gourds (15.3: "hit the swinging gourds, moving targets, within 90 s"): six on posts round her mark, each a
  // target her arrows, her blade and her spells can hit (g.dummies, like the halls' dummies); all six in time, or start over
  let gourds = null;
  function tickGourds(q, s, p, dt) {
    const at = Q().spotFor(q, s); if (!at) return;
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (!gourds) { if (d > 14 || (g.time || 0) < (F().gourdWait || 0)) return; gourds = makeGourds(at, s); toast(L(`שש דלעות מתנדנדות. ${s.secs} שניות!`, `Six swinging gourds. ${s.secs} seconds!`), 4000); sfx('discover'); return; }
    gourds.t -= dt; const T0 = g.time || 0;
    for (const x of gourds.list) if (!x.hit) { const sw = Math.sin(T0 * x.sp + x.ph) * .55; x.pv.rotation.z = sw; x.pos.x = x.bx + Math.sin(sw) * 1.1 * Math.cos(x.a); x.pos.z = x.bz - Math.sin(sw) * 1.1 * Math.sin(x.a); x.pos.y = x.by - Math.cos(sw) * 1.1; }
    const left = gourds.list.filter((x) => !x.hit).length;
    if (!left) { endGourds(); Q().act[q.id] && (Q().act[q.id].n = s.n); toast(L('כל הדלעות נופצו. אטלנטה מהנהנת.', 'Every gourd is smashed. Atalanta nods.'), 4500); sfx('quest_done'); Q().advanceExt(q.id, 'gourds'); return; }
    if (gourds.t <= 0 || d > 45 || g.player.dead) { endGourds(); F().gourdWait = (g.time || 0) + 3; Q().act[q.id] && (Q().act[q.id].n = 0); toast(L('הזמן עבר. הדלעות חוזרות למקום: נסי שוב.', 'Time is up. The gourds hang again: try once more.'), 4500); Q().refreshMarks(); return; }
    if (Math.ceil(gourds.t) % 30 === 0 && Math.ceil(gourds.t) !== gourds.said) { gourds.said = Math.ceil(gourds.t); toast(L(`נשארו ${gourds.said} שניות`, `${gourds.said} seconds left`), 1800); }
  }
  function makeGourds(at, s) {
    const root = new THREE.Group(), list = [], wood = new THREE.MeshLambertMaterial({ color: '#7a5a3a' }), rope = new THREE.MeshLambertMaterial({ color: '#c9ab6e' });
    for (let i = 0; i < s.n; i++) {
      const a = i / s.n * Math.PI * 2, R = 7 + (i % 2) * 2.5, bx = at.x + Math.sin(a) * R, bz = at.z + Math.cos(a) * R, gy = g.world.ground(bx, bz);
      const post = new THREE.Mesh(new THREE.BoxGeometry(.16, 3, .16), wood); post.position.set(bx - Math.cos(a) * 1.2, gy + 1.5, bz + Math.sin(a) * 1.2); root.add(post);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.4, .12, .12), wood); beam.position.set(bx - Math.cos(a) * .55, gy + 2.95, bz + Math.sin(a) * .55); beam.rotation.y = a + Math.PI / 2; root.add(beam);
      const pv = new THREE.Group(); pv.position.set(bx, gy + 2.95, bz); pv.rotation.y = a + Math.PI / 2; root.add(pv);
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(.03, 1.1, .03), rope); r1.position.y = -.55; pv.add(r1);
      const gd = new THREE.Mesh(new THREE.IcosahedronGeometry(.26, 1), new THREE.MeshLambertMaterial({ color: i % 2 ? '#e5b43a' : '#d8902a' })); gd.position.y = -1.25; gd.scale.set(1, 1.25, 1); pv.add(gd);
      const x = { pv, gd, a, bx, bz, by: gy + 2.95, ph: i * 1.3, sp: 1.3 + (i % 3) * .35, hit: false, dummy: true, gourd: true, radius: .45, level: 1, pos: new THREE.Vector3(bx, gy + 1.7, bz), T: { height: .8 } };
      x.struck = () => popGourd(x); x.damage = () => { popGourd(x); return true; };
      list.push(x); (g.dummies ||= []).push(x);
    }
    g.scene.add(root);
    return { root, list, t: s.secs || 90, said: 0 };
  }
  function popGourd(x) {
    if (x.hit || !gourds) return; x.hit = true; x.dead = true; x.gd.visible = false; g.dummies = (g.dummies || []).filter((d) => d !== x);
    const n = gourds.list.filter((y) => y.hit).length, q = JQ_BY.q_job_arc_1; if (Q().act[q.id]) Q().act[q.id].n = n;
    g.fx?.spawn?.(x.pos.clone(), 18, { colors: ['#e5b43a', '#d8902a', '#fff2b0', '#6a8a2a'], speed: 4, life: .7, gravity: 8, size: .12 });
    sfx('hit', { vol: .7 }); g.floatAt?.(x.pos, `${n}/${gourds.list.length}`, 'exp', .2);
  }
  function endGourds() { if (!gourds) return; gourds.root.removeFromParent(); for (const x of gourds.list) { x.dead = true; } g.dummies = (g.dummies || []).filter((d) => !d.gourd); gourds = null; }
  // ---- the archer's deer (Roy 11.11: "as an archer, killing DEERS was very hard: couldn't find them, some were faster than him"):
  // while the step is open and she is within 260 m of the grove, a herd of 4 grazes in a meadow just outside Atalanta's village
  // (the first open, dry spot 55-75 m from its centre, away from the village's houses), topped up as she hunts them; these deer
  // run at 4.6 m/s (the wild ones 7.5; she runs 5.9) and only bolt when she is within 6 m (the wild ones 10)
  const HERD = 4, HERD_A = { run: 4.6, shy: 6, roam: 9 };
  let herd = [], herdAt = null;
  function herdSpot() {
    const h = g.jobPlaces?.HALLS?.grove || T.PLACES.grove; if (!h) return null;
    for (let k = 0; k < 24; k++) { const a = 2.4 + k * .52, r = 62 + (k % 3) * 7, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r, y = T.heightAt(x, z);
      if (y > 1.5 && T.waterAt(x, z, y, T.coastDist(x, z)) == null && !g.world?.collide?.blocked?.(x, z, 1.5) && !g.townAt?.(x, z, 8)) return { x, z }; }
    return { x: h.x + 60, z: h.z + 20 };
  }
  function tickHerd(q, p) {
    herd = herd.filter((c) => !c.dead && g.critters?.includes(c));
    const h = g.jobPlaces?.HALLS?.grove || T.PLACES.grove; if (!h || Math.hypot(p.x - h.x, p.z - h.z) > 260) return;
    herdAt ||= herdSpot(); if (!herdAt || herd.length >= HERD || !g.critters) return;
    for (let i = herd.length; i < HERD; i++) {
      const a = i * 2.1 + Math.random(), x = herdAt.x + Math.sin(a) * 3, z = herdAt.z + Math.cos(a) * 3;
      try { const c = new Animal(g, 'deer', x, z, { roam: HERD_A.roam }); c.A = { ...c.A, ...HERD_A }; c.questHerd = q.id; g.critters.push(c); herd.push(c); } catch (e) { console.warn('herd', e); return; }
    }
  }
  const dropHerd = () => { for (const c of herd) if (!c.dead) c.dispose?.(); if (g.critters) g.critters = g.critters.filter((c) => !c.dead); herd = []; };

  // ---- the herbs of Kirrha (q_oath_mage): five glinting on the rocks while she is near
  function herbSpots() {
    const c = T.PLACES.kirrha, out = []; if (!c) return out;
    for (let i = 0, k = 0; out.length < 7 && k < 80; k++) { const a = k * 2.399 + .7, r = 70 + (k * 37 % 160); const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = T.heightAt(x, z); if (h > 1.5 && T.waterAt(x, z, h, T.coastDist(x, z)) == null && T.roadAt(x, z) > 4) { out.push({ x, z, i: i++ }); } }
    return out;
  }
  function tickHerbs(p, dt) {
    const H = g.hero, need = 5 - H.count('kirrha_herb'); const c = T.PLACES.kirrha;
    if (!c || need <= 0 || Math.hypot(p.x - c.x, p.z - c.z) > 380) { herbs = herbs.filter((h) => g.pickups?.includes(h.loot)); return; }
    if (!herbs.length || herbs.every((h) => !g.pickups?.includes(h.loot))) {
      herbs = herbSpots().slice(0, need).map((s) => { g.dropLoot?.('kirrha_herb', 1, s.x, s.z, true); return { ...s, loot: g.pickups?.[g.pickups.length - 1], fx: 0 }; });
    }
    for (const h of herbs) if (g.pickups?.includes(h.loot) && (h.fx -= dt) <= 0) { h.fx = .8; const lp = h.loot.pos || h; g.fx?.spawn?.(new THREE.Vector3(lp.x, g.world.ground(lp.x, lp.z) + .6, lp.z), 6, { colors: ['#b8ff8a', '#ffffff', '#7ab84a'], speed: 1.4, life: .9, gravity: -1, size: .12, spread: .5 }); }
  }

  // ---- the sneak's start mark (Roy 07.11, fix41): a sneak step waiting at its start (not begun, or sent back) shows the
  // game's gold "go here" ground mark there, followed or not (the tracker's own mark covers it within 90 m when followed)
  const startMark = new GoalMark();
  const startSpot = () => {
    const Qs = Q(); if (!Qs || !g.hero || g.state !== 'play' || g.world?.realm || g.cutscene) return null;
    const sk = SNEAKS.map(([id, sid]) => (Qs.extStep(id) === sid ? JQ_BY[id] : null)).find(Boolean); if (!sk || sneak?.go) return null;
    const s = Qs.step(sk); if (!s.guards) return null; /* (the den's only: the sphinx's keeps the tracker's mark) */ const B = Qs.spotFor(sk, s); return B ? startOf(B, s) : null;
  };
  g.updaters.push({ fn: (dt) => {
    const A = startSpot(), p = g.player?.pos; let on = !!A;
    if (on && p && Q().tracked && Q().follow && Q().markTarget?.()) { const tg = Q().markTarget(), d = Math.hypot(tg.x - p.x, tg.z - p.z); if (Math.hypot(tg.x - A.x, tg.z - A.z) < 1 && d > 2.4 && d < 90) on = false; }
    if (!on && !A && !startMark.U) return;
    startMark.update(g.scene, on ? A : null, on ? g.world.ground(A.x, A.z) : 0, g.time || 0, dt, 0, false);
    startMark.shown = on;
  } });

  // ---- every quarter of a second
  g.updaters.push({ fn: (dt) => {
    const Qs = Q(); if (!Qs || !g.hero || g.state !== 'play') return;
    hook(Qs);
    acc += dt; if (acc < .25) return; const step = acc; acc = 0;
    { for (const id of Object.keys(Qs.act)) { const st = Qs.act[id]; if (JQ_BY[id] && typeof st?.giver === 'string') { const P = Object.values(PEOPLE).find((x) => x?.n && (x.n.he === st.giver || x.n.en === st.giver)); if (P) st.giver = P.n; } } } // (an older save: the name as it was stored, translated, back to its key)
    const p = g.player?.pos; if (!p || g.world?.realm) return;
    // job: an oath sworn (also when she already had a job when she met Chiron)
    if (Qs.extStep('q_four_paths') === 'job' && g.jobs?.active) Qs.advanceExt('q_four_paths', 'job');
    { const fp = Qs.act.q_four_paths, n = JQ_BY.q_four_paths.steps.length; if (fp && fp.s >= n) fp.s = n - 1; } // (a save from before the "visit a hall" step went: it was the third step, now the second)
    // the trials (the Spartoi; "hold the line")
    const ts = TRIALS.map(([id, sid]) => (Qs.extStep(id) === sid ? JQ_BY[id] : null)).find(Boolean) || null;
    if (ts) {
      const s = Qs.step(ts), at = Qs.spotFor(ts, s);
      if (at && !trial && Math.hypot(p.x - at.x, p.z - at.z) < 14 && !g.cutscene) startTrial(ts, s, at);
      if (trial) {
        trial.t -= step;
        if (g.player.dead) endTrial(false, L('נפלת. הניסיון מתחיל מחדש.', 'You fell. The trial starts over.'));
        else if (Math.hypot(p.x - trial.at.x, p.z - trial.at.z) > 45) endTrial(false, L('יצאת מהזירה. הניסיון נכשל.', 'You left the field. The trial failed.'));
        else if (trial.t <= 0) endTrial(false, L('הזמן עבר. הניסיון נכשל.', 'Time is up. The trial failed.'));
        else if (Math.ceil(trial.t) % 30 === 0 && Math.ceil(trial.t) !== trial.said) { trial.said = Math.ceil(trial.t); toast(L(`נשארו ${trial.said} שניות`, `${trial.said} seconds left`), 1800); }
      }
    } else if (trial) endTrial(false);
    const sk = SNEAKS.map(([id, sid]) => (Qs.extStep(id) === sid ? JQ_BY[id] : null)).find(Boolean);
    if (sk) tickSneak(sk, Qs.step(sk), p); else { sneak = null; if (dogs.length) dropDogs(); }
    glintAt = [];
    // the first oath's own (phase 6): scattered finds, packs, the gourds; a first oath sworn ends the other trials of the first oath
    const packsOn = new Set();
    for (const q of FIRSTS) {
      if (!act(q.id)) continue;
      const open = Qs.openSteps?.(q) || [Qs.act[q.id].s];
      for (const i of (Qs.countSteps?.(q) || open)) {
        const s = q.steps[i];
        if (s?.k === 'collect' && s.scatter && open.includes(i)) tickScatter(q, s, p, step);
        if (s?.herd && s.herd !== true && !Qs.stepMet?.(q, i)) { packsOn.add(q.id + ':' + i); tickPack(q, i, s, p); }
      }
    }
    for (const key of Object.keys(packs)) if (!packsOn.has(key)) dropPack(key);
    // a quest's own find ('find' step) still lying: a glint too
    for (const id of Object.keys(Qs.act)) {
      const q = questOf(id);
      if ((q?.jobs && Qs.step(q))?.k !== 'find') continue;
      const loot = Qs.placed?.get(id + ':' + Qs.act[id].s)?.loot;
      if (loot && g.pickups?.includes(loot) && loot.pos) glintAt.push({ x: loot.pos.x, z: loot.pos.z });
    }
    glints.set(glintAt);
    { const q = JQ_BY.q_job_arc_1; if (act(q.id) && (Qs.openSteps?.(q) || [Qs.act[q.id].s]).includes(0) && !Qs.stepMet?.(q, 0)) tickHerd(q, p); else if (herd.length) dropHerd(); }
    if (Qs.extStep('q_job_arc_1') === 'gourds') tickGourds(JQ_BY.q_job_arc_1, Qs.step(JQ_BY.q_job_arc_1), p, step); else if (gourds) endGourds();
    if (g.jobs?.active) for (const q of FIRSTS) if (act(q.id) && Qs.extStep(q.id) !== 'back') api.drop(q.id);
    if (sphinx && (sphinx.dead || (!act('q_oath_rogue') && Math.hypot(p.x - sphinx.pos.x, p.z - sphinx.pos.z) > 150))) { if (!sphinx.dead) { sphinx.dispose?.(); g.enemies = g.enemies.filter((x) => x !== sphinx); } sphinx = null; }
    if (act('q_oath_mage')) { const s = Qs.step(JQ_BY.q_oath_mage); if (s?.k === 'collect') tickHerbs(p, step); if (s?.id === 'tiresias') ctx.placeTiresias(true, Qs.spotFor(JQ_BY.q_oath_mage, s)); else ctx.placeTiresias(false); } else ctx.placeTiresias(false);
  } });

  // ------------------------------------------------------------------ the API the halls' people call (jobplaces.js)
  const api = {
    act, done, stepOf,
    // the giver's name as its key (L: both languages), translated where it is shown (Roy 29.10: a quest begun in English showed
    // the English name in the Hebrew UI: it was stored already translated)
    begin: (id, who) => Q()?.begin(id, who || null),
    advance: (id, stepId) => Q()?.advanceExt(id, stepId),
    track: (id) => { if (Q()?.track(id)) Q().refreshMarks(); },
    // q_second_oath: the trial a hall gives (the one of a job she does not hold)
    trialOpen: (job) => stepOf('q_second_oath') === 'oath' && g.jobs?.active && g.jobs.active !== job && !g.jobs.second && !JOBS.some((j) => act('q_oath_' + j)),
    trialBack: (job) => stepOf('q_oath_' + job) === 'back',
    // the trial passed and the master has sworn her: the sub-quest and the second oath end
    trialDone: (job) => { if (stepOf('q_oath_' + job) === 'back') Q().advanceExt('q_oath_' + job, 'back'); if (stepOf('q_second_oath') === 'oath') Q().advanceExt('q_second_oath', 'oath'); },
    // the first oath's trials (15.2-15.5): the one of each master, which other is on, back from it, done
    firstOf: (job) => 'q_job_' + FIRST_KEY[job] + '_1',
    firstActive: () => FIRSTS.find((q) => act(q.id))?.id || null,
    firstBack: (job) => stepOf('q_job_' + FIRST_KEY[job] + '_1') === 'back',
    firstDone: (job) => Q()?.advanceExt('q_job_' + FIRST_KEY[job] + '_1', 'back'),
    // a quest left (another master's first trial taken instead, or the oath sworn elsewhere): its step's things go, it can be taken again
    drop: (id) => { const Qs = Q(), q = JQ_BY[id]; if (!Qs?.act[id] || !q) return false; if (trial?.q === q) endTrial(false, ''); if (q.id === 'q_job_arc_1') endGourds(); Qs.leaveStep(q); delete Qs.act[id]; if (Qs.tracked === id) Qs.tracked = null; Qs.refreshMarks(); g.autosave?.(); return true; },
    // (the tests: where a trial or the gourds stand, and their clocks)
    trialState: () => trial && { id: trial.q.id, t: trial.t, wave: trial.wave, waves: trial.waves.length, foes: trial.foes.filter((e) => !e.dead).length },
    trialClock: (t) => { if (trial) trial.t = t; },
    gourdState: () => gourds && { t: gourds.t, left: gourds.list.filter((x) => !x.hit).length },
    gourdClock: (t) => { if (gourds) gourds.t = t; },
    startMarker: () => { const A = startSpot(); return A && { x: A.x, z: A.z, visible: !!startMark.U?.root.visible, inScene: startMark.U?.root.parent === g.scene, at: startMark.U && { x: startMark.U.root.position.x, z: startMark.U.root.position.z } }; },
    sneakState: () => sneak && { go: !!sneak.go, dogs: dogs.filter((e) => !e.dead).length },
    packSite: (id, i) => packSite(JQ_BY[id], i, JQ_BY[id].steps[i]),
    packState: (id, i) => { const P = packs[id + ':' + i]; return P ? { live: P.list.filter((e) => !e.dead).map((e) => ({ type: e.type, level: e.level, x: e.pos.x, z: e.pos.z })), due: P.due.length } : null; },
    herdSite: () => (herdAt ||= herdSpot()),
    herdState: () => herd.filter((e) => !e.dead).length,
    scatterLeft: (id, i) => scatterLeft(JQ_BY[id], JQ_BY[id].steps[i]),
    glints: () => glints.state(),
    flags: F, JQ, JQ_BY, STUB_QUESTS,
  };
  g.jobQuests = api;
  return api;
}
